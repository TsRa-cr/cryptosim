from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.leaderboard import safe_float
from app.models import Account, EquitySnapshot, Trade
from app.schemas import EquityCurvePoint, PerformanceCompareResponse, PerformanceStats
from app.trading import INITIAL_BALANCE, get_or_create_account


def _max_drawdown(values: list[float]) -> float:
    if not values:
        return 0.0
    peak = values[0]
    max_drawdown = 0.0
    for value in values:
        peak = max(peak, value)
        if peak > 0:
            max_drawdown = max(max_drawdown, (peak - value) / peak * 100)
    return round(max_drawdown, 4)


def _stats_for_trades(label: str, trades: list[Trade], account: Account, total_unrealized: float, note: str | None = None) -> PerformanceStats:
    sells = [trade for trade in trades if trade.side == "SELL"]
    wins = [trade for trade in sells if safe_float(trade.realized_pnl) > 0]
    realized = sum(safe_float(trade.realized_pnl) for trade in trades)
    best = max(sells, key=lambda trade: safe_float(trade.realized_pnl), default=None)
    worst = min(sells, key=lambda trade: safe_float(trade.realized_pnl), default=None)
    total_equity = safe_float(INITIAL_BALANCE) + realized + total_unrealized
    return PerformanceStats(
        label=label,
        total_equity=round(total_equity, 4),
        return_pct=round((total_equity - safe_float(INITIAL_BALANCE)) / safe_float(INITIAL_BALANCE) * 100, 4),
        realized_pnl=round(realized, 4),
        unrealized_pnl=round(total_unrealized, 4),
        win_rate=round(len(wins) / len(sells) * 100, 4) if sells else 0.0,
        max_drawdown=0.0,
        trade_count=len(trades),
        best_trade=best,
        worst_trade=worst,
        note=note,
    )


def performance_compare(db: Session, unrealized_pnl: Decimal, user_id: int) -> PerformanceCompareResponse:
    account = get_or_create_account(db, user_id)
    trades = list(db.scalars(select(Trade).where(Trade.user_id == user_id).order_by(Trade.created_at)).all())
    manual_trades = [trade for trade in trades if not trade.reason.startswith("Strategy:")]
    strategy_trades = [trade for trade in trades if trade.reason.startswith("Strategy:")]
    snapshots = list(db.scalars(select(EquitySnapshot).where(EquitySnapshot.user_id == user_id).order_by(EquitySnapshot.created_at)).all())
    curve = [safe_float(INITIAL_BALANCE)] + [safe_float(snapshot.total_equity) for snapshot in snapshots]
    if curve and account:
        curve.append(max(safe_float(INITIAL_BALANCE) + sum(safe_float(trade.realized_pnl) for trade in trades) + safe_float(unrealized_pnl), 0))
    max_drawdown = _max_drawdown(curve)
    manual = _stats_for_trades("Your Manual Trading", manual_trades, account, safe_float(unrealized_pnl), "Uses the current shared simulated account.")
    strategy = _stats_for_trades("Strategy Engine", strategy_trades, account, 0.0, "Strategy metrics use trades whose reason starts with Strategy:.")
    benchmark_equity = safe_float(INITIAL_BALANCE) * 1.012
    benchmark = PerformanceStats(
        label="Simulated Benchmark",
        total_equity=round(benchmark_equity, 4),
        return_pct=1.2,
        realized_pnl=1200.0,
        unrealized_pnl=0.0,
        win_rate=52.0,
        max_drawdown=8.5,
        trade_count=24,
        best_trade=None,
        worst_trade=None,
        note="Seed simulated benchmark for comparison only. Not a real user.",
    )
    manual.max_drawdown = max_drawdown
    strategy.max_drawdown = max_drawdown if strategy.trade_count else 0.0
    return PerformanceCompareResponse(manual=manual, strategy=strategy, benchmark=benchmark, updated_at=datetime.now(timezone.utc))


def equity_curve(db: Session, user_id: int) -> list[EquityCurvePoint]:
    snapshots = list(db.scalars(select(EquitySnapshot).where(EquitySnapshot.user_id == user_id).order_by(EquitySnapshot.created_at)).all())
    points = [EquityCurvePoint(time=datetime.now(timezone.utc), total_equity=float(INITIAL_BALANCE), source="initial")]
    points.extend(
        EquityCurvePoint(time=snapshot.created_at, total_equity=safe_float(snapshot.total_equity), source="snapshot")
        for snapshot in snapshots
    )
    return points
