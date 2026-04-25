from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.market import market_client
from app.models import Account, EquitySnapshot, Position, Trade
from app.schemas import LeaderboardEntry, LeaderboardMe, LeaderboardResponse, SYMBOLS
from app.trading import INITIAL_BALANCE, get_or_create_account, quantize_money


MODE_META = {
    "pro": {
        "title": "Pro Trader Ranking",
        "description": "Risk-adjusted simulated ranking based on return, drawdown control, win rate, and stability.",
        "warning": None,
    },
    "sprint_7d": {
        "title": "7D Sprint",
        "description": "Arena ranking for recent 7-day simulated return. Built for short-window practice.",
        "warning": "Arena mode · Short-term simulated performance can be volatile.",
    },
    "accuracy": {
        "title": "Accuracy",
        "description": "Arena ranking for simulated win rate with trade-count safeguards.",
        "warning": "Arena mode · Accuracy alone is not a professional ranking.",
    },
    "meme": {
        "title": "Meme Hunter",
        "description": "Arena ranking for simulated performance on supported meme assets.",
        "warning": "Arena mode · Meme-asset simulation can be highly volatile.",
    },
    "high_risk": {
        "title": "High Risk",
        "description": "Arena ranking for high-return, high-volatility simulated accounts.",
        "warning": "High-risk arena · Big simulated gains may come with severe drawdowns.",
    },
}

MEME_SYMBOLS = {"PEPEUSDT", "SHIBUSDT", "DOGEUSDT", "FLOKIUSDT", "BONKUSDT"}


@dataclass
class AccountStats:
    account_id: int
    display_name: str
    total_equity: float
    starting_balance: float
    total_return_pct: float
    return_7d_pct: float | None
    realized_pnl: float
    unrealized_pnl: float
    max_drawdown_pct: float
    max_drawdown_7d_pct: float
    win_rate_pct: float | None
    trade_count: int
    trade_count_7d: int
    profit_factor: float | None
    stability_score: float
    risk_score: float
    final_score: float
    last_active_at: datetime | None
    meme_return_pct: float
    meme_realized_pnl: float
    meme_trade_count: int
    meme_win_rate_pct: float | None


def safe_float(value: Any, default: float = 0.0) -> float:
    try:
        number = float(value)
    except (TypeError, ValueError, OverflowError):
        return default
    if math.isnan(number) or math.isinf(number):
        return default
    return number


def clamp(value: float, min_value: float, max_value: float) -> float:
    return max(min_value, min(max_value, safe_float(value)))


def _linear(value: float, left_x: float, left_y: float, right_x: float, right_y: float) -> float:
    if right_x == left_x:
        return left_y
    ratio = (value - left_x) / (right_x - left_x)
    return left_y + ratio * (right_y - left_y)


def calculate_return_component(total_return_pct: float) -> float:
    value = safe_float(total_return_pct)
    if value <= -50:
        return 0.0
    if value <= 0:
        return clamp(_linear(value, -50, 0, 0, 40), 0, 40)
    if value <= 20:
        return clamp(_linear(value, 0, 40, 20, 70), 40, 70)
    if value <= 100:
        return clamp(_linear(value, 20, 70, 100, 100), 70, 100)
    return 100.0


def calculate_drawdown_component(max_drawdown_pct: float) -> float:
    value = max(0.0, safe_float(max_drawdown_pct))
    if value <= 2:
        return 100.0
    if value <= 10:
        return clamp(_linear(value, 2, 100, 10, 80), 80, 100)
    if value <= 25:
        return clamp(_linear(value, 10, 80, 25, 50), 50, 80)
    if value <= 60:
        return clamp(_linear(value, 25, 50, 60, 0), 0, 50)
    return 0.0


def calculate_win_rate_component(win_rate_pct: float | None, trade_count: int) -> float:
    if win_rate_pct is None:
        base = 0.0
    else:
        base = clamp(win_rate_pct, 0, 100)
    if trade_count < 5:
        base *= 0.4
    elif trade_count < 10:
        base *= 0.7
    return clamp(base, 0, 100)


def calculate_stability_component(equity_curve: list[float], trade_count: int) -> float:
    # Current stability is estimated from available simulated trade/account data.
    # Future versions should persist richer periodic equity snapshots.
    if trade_count < 2 or len(equity_curve) < 2:
        return 35.0 if trade_count else 0.0
    returns: list[float] = []
    for previous, current in zip(equity_curve, equity_curve[1:]):
        if previous > 0:
            returns.append((current - previous) / previous * 100)
    if not returns:
        return 0.0
    mean_return = sum(returns) / len(returns)
    variance = sum((item - mean_return) ** 2 for item in returns) / len(returns)
    volatility = math.sqrt(variance)
    score = 100 - volatility * 12
    if trade_count < 5:
        score *= 0.7
    return clamp(score, 0, 100)


def calculate_pro_score(stats: AccountStats) -> float:
    score = (
        calculate_return_component(stats.total_return_pct) * 0.40
        + calculate_drawdown_component(stats.max_drawdown_pct) * 0.30
        + calculate_win_rate_component(stats.win_rate_pct, stats.trade_count) * 0.20
        + stats.stability_score * 0.10
    )
    if stats.max_drawdown_pct > 40 and stats.total_return_pct < 30:
        score *= 0.75
    if stats.trade_count < 3:
        score *= 0.6
    if stats.total_return_pct < -30:
        score *= 0.7
    return round(clamp(score, 0, 100), 4)


def calculate_7d_sprint_score(stats: AccountStats) -> float:
    if stats.trade_count_7d < 1 or stats.return_7d_pct is None:
        return 0.0
    score = calculate_return_component(stats.return_7d_pct) * 0.75
    score += clamp(stats.trade_count_7d * 2, 0, 15)
    score -= clamp(stats.max_drawdown_7d_pct, 0, 60) * 0.5
    return round(clamp(score, 0, 100), 4)


def calculate_accuracy_score(stats: AccountStats) -> float:
    win = stats.win_rate_pct or 0.0
    score = clamp(win, 0, 100)
    if stats.profit_factor is not None:
        score += clamp(stats.profit_factor * 5, 0, 15)
    score += clamp(stats.trade_count, 0, 30) * 0.25
    if stats.trade_count < 10:
        score *= 0.55
    return round(clamp(score, 0, 100), 4)


def calculate_meme_hunter_score(stats: AccountStats) -> float:
    if stats.meme_trade_count == 0:
        return 0.0
    score = calculate_return_component(stats.meme_return_pct) * 0.55
    score += clamp(stats.meme_realized_pnl / 100, -20, 25)
    score += calculate_win_rate_component(stats.meme_win_rate_pct, stats.meme_trade_count) * 0.20
    score += clamp(stats.meme_trade_count * 1.5, 0, 15)
    return round(clamp(score, 0, 100), 4)


def calculate_high_risk_score(stats: AccountStats) -> float:
    if stats.trade_count == 0:
        return 0.0
    score = calculate_return_component(stats.total_return_pct) * 0.45
    score += clamp(stats.max_drawdown_pct, 0, 80) * 0.45
    score += clamp(stats.risk_score, 0, 100) * 0.10
    return round(clamp(score, 0, 100), 4)


def generate_badges(stats: AccountStats, mode: str) -> list[str]:
    badges: list[str] = []
    if stats.final_score >= 75:
        badges.append("Top Trader")
    if stats.max_drawdown_pct <= 10 and stats.trade_count >= 3:
        badges.append("Low Drawdown")
    if stats.stability_score >= 70 and stats.trade_count >= 5:
        badges.append("Consistent")
    if (stats.win_rate_pct or 0) >= 65 and stats.trade_count >= 10:
        badges.append("High Accuracy")
    if stats.trade_count >= 20:
        badges.append("Active Trader")
    if mode == "meme" or stats.meme_trade_count >= 3:
        badges.append("Meme Hunter")
    if mode == "high_risk" or stats.max_drawdown_pct >= 35:
        badges.append("High Risk")
    if stats.realized_pnl > 0 and stats.max_drawdown_pct >= 20 and stats.total_return_pct > 0:
        badges.append("Comeback")
    return badges


def _risk_level(stats: AccountStats) -> str:
    if stats.max_drawdown_pct >= 45 or stats.risk_score >= 75:
        return "Aggressive"
    if stats.max_drawdown_pct <= 12 and stats.stability_score >= 55:
        return "Controlled"
    return "Balanced"


def _max_drawdown(values: list[float]) -> float:
    if not values:
        return 0.0
    peak = values[0]
    max_drawdown = 0.0
    for value in values:
        peak = max(peak, value)
        if peak > 0:
            max_drawdown = max(max_drawdown, (peak - value) / peak * 100)
    return clamp(max_drawdown, 0, 100)


async def _current_positions_value(db: Session, user_id: int) -> tuple[float, float]:
    positions = db.scalars(select(Position).where(Position.user_id == user_id).order_by(Position.symbol)).all()
    total_value = Decimal("0")
    total_cost = Decimal("0")
    for position in positions:
        total_cost += position.avg_price * position.amount
        try:
            price_payload = await market_client.get_price(position.symbol)
            price = Decimal(str(price_payload["price"]))
        except Exception:
            price = position.avg_price
        total_value += price * position.amount
    return safe_float(total_value), safe_float(total_value - total_cost)


def _profit_factor(sell_trades: list[Trade]) -> float | None:
    wins = sum(max(safe_float(trade.realized_pnl), 0.0) for trade in sell_trades)
    losses = abs(sum(min(safe_float(trade.realized_pnl), 0.0) for trade in sell_trades))
    if wins == 0 and losses == 0:
        return None
    if losses == 0:
        return 999.0
    return round(clamp(wins / losses, 0, 999), 4)


def _equity_curve_from_snapshots(snapshots: list[EquitySnapshot], current_equity: float) -> list[float]:
    values = [safe_float(INITIAL_BALANCE)]
    values.extend(safe_float(snapshot.total_equity, safe_float(INITIAL_BALANCE)) for snapshot in snapshots)
    if not values or abs(values[-1] - current_equity) > 0.01:
        values.append(current_equity)
    return values


def _risk_score(max_drawdown_pct: float, total_return_pct: float, trade_count: int) -> float:
    score = max_drawdown_pct * 1.15
    if total_return_pct > 50:
        score += 15
    if trade_count < 3:
        score += 10
    return clamp(score, 0, 100)


def _meme_stats(trades: list[Trade]) -> tuple[float, float, int, float | None]:
    supported_meme_symbols = {
        symbol for symbol, info in SYMBOLS.items() if info.get("category") == "Meme"
    } | {symbol for symbol in MEME_SYMBOLS if symbol in SYMBOLS}
    meme_trades = [trade for trade in trades if trade.symbol in supported_meme_symbols]
    meme_sells = [trade for trade in meme_trades if trade.side == "SELL"]
    realized = sum(safe_float(trade.realized_pnl) for trade in meme_sells)
    buy_notional = sum(safe_float(trade.notional_usdt) + safe_float(trade.fee_usdt) for trade in meme_trades if trade.side == "BUY")
    return_pct = realized / buy_notional * 100 if buy_notional > 0 else 0.0
    win_rate = None
    if meme_sells:
        win_rate = len([trade for trade in meme_sells if safe_float(trade.realized_pnl) > 0]) / len(meme_sells) * 100
    return safe_float(return_pct), safe_float(realized), len(meme_trades), win_rate


async def _build_current_account_stats(db: Session, user_id: int, display_name: str = "You") -> AccountStats:
    account = get_or_create_account(db, user_id)
    trades = list(db.scalars(select(Trade).where(Trade.user_id == user_id).order_by(Trade.created_at)).all())
    sell_trades = [trade for trade in trades if trade.side == "SELL"]
    now = datetime.now(timezone.utc)
    seven_days_ago = now - timedelta(days=7)
    trades_7d = [trade for trade in trades if trade.created_at.replace(tzinfo=timezone.utc) >= seven_days_ago]
    snapshots = list(db.scalars(select(EquitySnapshot).where(EquitySnapshot.user_id == user_id).order_by(EquitySnapshot.created_at)).all())
    snapshots_7d = [snapshot for snapshot in snapshots if snapshot.created_at.replace(tzinfo=timezone.utc) >= seven_days_ago]

    positions_value, unrealized_pnl = await _current_positions_value(db, user_id)
    total_equity = safe_float(account.cash_usdt) + positions_value
    total_return_pct = (total_equity - safe_float(INITIAL_BALANCE)) / safe_float(INITIAL_BALANCE) * 100
    realized_pnl = sum(safe_float(trade.realized_pnl) for trade in trades)
    win_rate = None
    if sell_trades:
        win_rate = len([trade for trade in sell_trades if safe_float(trade.realized_pnl) > 0]) / len(sell_trades) * 100

    equity_curve = _equity_curve_from_snapshots(snapshots, total_equity)
    max_drawdown = _max_drawdown(equity_curve)
    curve_7d = [safe_float(snapshot.total_equity) for snapshot in snapshots_7d]
    if curve_7d and abs(curve_7d[-1] - total_equity) > 0.01:
        curve_7d.append(total_equity)
    max_drawdown_7d = _max_drawdown(curve_7d)
    return_7d = None
    if trades_7d:
        start = curve_7d[0] if curve_7d else safe_float(INITIAL_BALANCE)
        return_7d = (total_equity - start) / start * 100 if start > 0 else 0.0

    meme_return, meme_realized, meme_trade_count, meme_win_rate = _meme_stats(trades)
    stability = calculate_stability_component(equity_curve, len(trades))
    risk = _risk_score(max_drawdown, total_return_pct, len(trades))
    stats = AccountStats(
        account_id=account.id,
        display_name=display_name,
        total_equity=safe_float(total_equity),
        starting_balance=safe_float(INITIAL_BALANCE),
        total_return_pct=safe_float(total_return_pct),
        return_7d_pct=safe_float(return_7d) if return_7d is not None else None,
        realized_pnl=safe_float(realized_pnl),
        unrealized_pnl=safe_float(unrealized_pnl),
        max_drawdown_pct=safe_float(max_drawdown),
        max_drawdown_7d_pct=safe_float(max_drawdown_7d),
        win_rate_pct=safe_float(win_rate) if win_rate is not None else None,
        trade_count=len(trades),
        trade_count_7d=len(trades_7d),
        profit_factor=_profit_factor(sell_trades),
        stability_score=stability,
        risk_score=risk,
        final_score=0.0,
        last_active_at=trades[-1].created_at if trades else None,
        meme_return_pct=meme_return,
        meme_realized_pnl=meme_realized,
        meme_trade_count=meme_trade_count,
        meme_win_rate_pct=meme_win_rate,
    )
    stats.final_score = calculate_pro_score(stats)
    return stats


def _mode_score(stats: AccountStats, mode: str) -> float:
    if mode == "pro":
        return stats.final_score
    if mode == "sprint_7d":
        return calculate_7d_sprint_score(stats)
    if mode == "accuracy":
        return calculate_accuracy_score(stats)
    if mode == "meme":
        return calculate_meme_hunter_score(stats)
    if mode == "high_risk":
        return calculate_high_risk_score(stats)
    raise ValueError("Invalid leaderboard mode")


def _qualifies(stats: AccountStats, mode: str) -> bool:
    if mode == "sprint_7d":
        return stats.trade_count_7d >= 1
    if mode == "meme":
        return stats.meme_trade_count >= 1
    return True


def _entry_from_stats(stats: AccountStats, rank: int, mode: str) -> LeaderboardEntry:
    mode_score = _mode_score(stats, mode)
    return LeaderboardEntry(
        rank=rank,
        account_id=stats.account_id,
        display_name=stats.display_name,
        total_equity=round(safe_float(stats.total_equity), 4),
        starting_balance=round(safe_float(stats.starting_balance), 4),
        total_return_pct=round(safe_float(stats.total_return_pct), 4),
        return_7d_pct=round(safe_float(stats.return_7d_pct), 4) if stats.return_7d_pct is not None else None,
        realized_pnl=round(safe_float(stats.realized_pnl), 4),
        unrealized_pnl=round(safe_float(stats.unrealized_pnl), 4),
        max_drawdown_pct=round(safe_float(stats.max_drawdown_pct), 4),
        win_rate_pct=round(safe_float(stats.win_rate_pct), 4) if stats.win_rate_pct is not None else None,
        trade_count=stats.trade_count,
        trade_count_7d=stats.trade_count_7d,
        profit_factor=round(safe_float(stats.profit_factor), 4) if stats.profit_factor is not None else None,
        stability_score=round(safe_float(stats.stability_score), 4),
        risk_score=round(safe_float(stats.risk_score), 4),
        final_score=round(safe_float(stats.final_score), 4),
        mode_score=round(safe_float(mode_score), 4),
        risk_level=_risk_level(stats),
        badges=generate_badges(stats, mode),
        last_active_at=stats.last_active_at,
    )


def calculate_user_rank_context(entries: list[LeaderboardEntry], current_user: AccountStats) -> LeaderboardMe:
    current_entry = next((entry for entry in entries if entry.account_id == current_user.account_id), None)
    total = len(entries)
    if not current_entry:
        return LeaderboardMe(
            rank=None,
            total_participants=total,
            ahead_of_count=0,
            ahead_of_pct=0.0,
            gap_to_next_score=None,
            gap_to_next_return_pct=None,
            risk_level=_risk_level(current_user),
            total_return_pct=round(safe_float(current_user.total_return_pct), 4),
            final_score=round(safe_float(current_user.final_score), 4),
        )
    ahead_of_count = max(total - current_entry.rank, 0)
    ahead_of_pct = ahead_of_count / total * 100 if total else 0.0
    previous = entries[current_entry.rank - 2] if current_entry.rank > 1 and len(entries) >= current_entry.rank - 1 else None
    return LeaderboardMe(
        rank=current_entry.rank,
        total_participants=total,
        ahead_of_count=ahead_of_count,
        ahead_of_pct=round(safe_float(ahead_of_pct), 4),
        gap_to_next_score=round(max(previous.mode_score - current_entry.mode_score, 0), 4) if previous else None,
        gap_to_next_return_pct=round(max(previous.total_return_pct - current_entry.total_return_pct, 0), 4) if previous else None,
        risk_level=current_entry.risk_level,
        total_return_pct=current_entry.total_return_pct,
        final_score=current_entry.final_score,
    )


async def get_leaderboard(db: Session, user_id: int, display_name: str = "You", mode: str = "pro", limit: int = 50, offset: int = 0) -> LeaderboardResponse:
    if mode not in MODE_META:
        raise ValueError("Invalid leaderboard mode")
    safe_limit = int(clamp(limit, 1, 100))
    safe_offset = max(int(offset), 0)
    current_stats = await _build_current_account_stats(db, user_id, display_name)
    stats_list = [current_stats]
    entries = [
        _entry_from_stats(stats, rank=0, mode=mode)
        for stats in stats_list
        if _qualifies(stats, mode)
    ]
    entries.sort(key=lambda entry: (entry.mode_score, entry.trade_count, entry.total_return_pct), reverse=True)
    ranked_entries = [
        entry.model_copy(update={"rank": index + 1})
        for index, entry in enumerate(entries)
    ]
    page_entries = ranked_entries[safe_offset : safe_offset + safe_limit]
    meta = MODE_META[mode]
    return LeaderboardResponse(
        mode=mode,
        title=meta["title"],
        description=meta["description"],
        warning=meta["warning"],
        updated_at=datetime.now(timezone.utc),
        starting_balance=safe_float(INITIAL_BALANCE),
        entries=page_entries,
        me=calculate_user_rank_context(ranked_entries, current_stats),
    )
