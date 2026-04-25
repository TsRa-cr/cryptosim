from datetime import datetime, timezone
from decimal import Decimal
from statistics import mean, pstdev

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.market import market_client
from app.models import Position, Trade
from app.schemas import BuyRequest, SellRequest, StrategyExecuteRequest, StrategyInfo, StrategySignal
from app.trading import buy_market, sell_market


STRATEGIES: dict[str, StrategyInfo] = {
    "ma_crossover": StrategyInfo(
        id="ma_crossover",
        name="Moving Average Crossover",
        description="Compares short and long moving averages for simulated trend changes.",
        risk_level="Balanced",
        indicators=["SMA 9", "SMA 21"],
    ),
    "rsi_reversal": StrategyInfo(
        id="rsi_reversal",
        name="RSI Reversal",
        description="Looks for simulated overbought or oversold reversal conditions.",
        risk_level="Controlled",
        indicators=["RSI 14"],
    ),
    "bollinger_reversal": StrategyInfo(
        id="bollinger_reversal",
        name="Bollinger Band Reversal",
        description="Uses bands around recent prices to identify simulated mean reversion.",
        risk_level="Balanced",
        indicators=["SMA 20", "StdDev", "Bands"],
    ),
    "momentum_breakout": StrategyInfo(
        id="momentum_breakout",
        name="Momentum Breakout",
        description="Looks for simulated breakouts above recent price ranges.",
        risk_level="Aggressive",
        indicators=["20-candle high", "Momentum"],
    ),
    "high_risk_scalping": StrategyInfo(
        id="high_risk_scalping",
        name="High Risk Scalping",
        description="Short-window simulated momentum strategy with elevated risk.",
        risk_level="High",
        indicators=["SMA 3", "SMA 8", "Short momentum"],
    ),
}


def _sma(values: list[float], period: int) -> float:
    if len(values) < period:
        return mean(values) if values else 0.0
    return mean(values[-period:])


def _rsi(values: list[float], period: int = 14) -> float:
    if len(values) <= period:
        return 50.0
    gains: list[float] = []
    losses: list[float] = []
    for previous, current in zip(values[-period - 1 : -1], values[-period:]):
        change = current - previous
        gains.append(max(change, 0))
        losses.append(abs(min(change, 0)))
    avg_gain = mean(gains) if gains else 0
    avg_loss = mean(losses) if losses else 0
    if avg_loss == 0:
        return 100.0
    rs = avg_gain / avg_loss
    return 100 - (100 / (1 + rs))


def _signal_payload(strategy: StrategyInfo, symbol: str, signal: str, confidence: float, reason: str) -> StrategySignal:
    return StrategySignal(
        strategy_id=strategy.id,
        strategy_name=strategy.name,
        symbol=symbol,
        signal=signal,  # type: ignore[arg-type]
        confidence=max(0, min(confidence, 100)),
        risk_level=strategy.risk_level,
        reason=reason,
        indicators=strategy.indicators,
        calculated_at=datetime.now(timezone.utc),
        executable=signal in {"BUY", "SELL"},
    )


async def get_strategy_signal(strategy_id: str, symbol: str) -> StrategySignal:
    strategy = STRATEGIES.get(strategy_id)
    if not strategy:
        raise HTTPException(status_code=404, detail="Strategy not found")
    klines = await market_client.get_klines(symbol, "15m", 120)
    closes = [float(item["close"]) for item in klines]
    if len(closes) < 25:
        return _signal_payload(strategy, symbol, "HOLD", 20, "Not enough candle data for a reliable simulated signal.")
    last = closes[-1]

    if strategy_id == "ma_crossover":
        fast = _sma(closes, 9)
        slow = _sma(closes, 21)
        if fast > slow * 1.002:
            return _signal_payload(strategy, symbol, "BUY", 68, "Short moving average is above long moving average.")
        if fast < slow * 0.998:
            return _signal_payload(strategy, symbol, "SELL", 64, "Short moving average is below long moving average.")
        return _signal_payload(strategy, symbol, "HOLD", 45, "Moving averages are close together.")

    if strategy_id == "rsi_reversal":
        rsi = _rsi(closes)
        if rsi < 32:
            return _signal_payload(strategy, symbol, "BUY", 72, f"RSI is oversold at {rsi:.1f}.")
        if rsi > 68:
            return _signal_payload(strategy, symbol, "SELL", 70, f"RSI is overbought at {rsi:.1f}.")
        return _signal_payload(strategy, symbol, "HOLD", 46, f"RSI is neutral at {rsi:.1f}.")

    if strategy_id == "bollinger_reversal":
        window = closes[-20:]
        center = mean(window)
        deviation = pstdev(window) or 0.0001
        lower = center - deviation * 2
        upper = center + deviation * 2
        if last < lower:
            return _signal_payload(strategy, symbol, "BUY", 66, "Price is below the lower Bollinger band.")
        if last > upper:
            return _signal_payload(strategy, symbol, "SELL", 66, "Price is above the upper Bollinger band.")
        return _signal_payload(strategy, symbol, "HOLD", 42, "Price is inside the Bollinger bands.")

    if strategy_id == "momentum_breakout":
        previous_high = max(closes[-21:-1])
        previous_low = min(closes[-21:-1])
        if last > previous_high:
            return _signal_payload(strategy, symbol, "BUY", 74, "Price broke above the recent 20-candle high.")
        if last < previous_low:
            return _signal_payload(strategy, symbol, "SELL", 72, "Price broke below the recent 20-candle low.")
        return _signal_payload(strategy, symbol, "HOLD", 40, "No breakout is active.")

    fast = _sma(closes, 3)
    slow = _sma(closes, 8)
    momentum = (last - closes[-4]) / closes[-4] * 100 if closes[-4] else 0
    if fast > slow and momentum > 0.15:
        return _signal_payload(strategy, symbol, "BUY", 62, "Short-window momentum is positive.")
    if fast < slow and momentum < -0.15:
        return _signal_payload(strategy, symbol, "SELL", 62, "Short-window momentum is negative.")
    return _signal_payload(strategy, symbol, "HOLD", 35, "Short-window signal is mixed.")


async def execute_strategy(db: Session, strategy_id: str, request: StrategyExecuteRequest, user_id: int) -> Trade:
    signal = await get_strategy_signal(strategy_id, request.symbol)
    if signal.signal == "HOLD":
        raise HTTPException(status_code=400, detail="Strategy signal is HOLD; no simulated trade was executed")
    price_payload = await market_client.get_price(request.symbol)
    price = Decimal(str(price_payload["price"]))
    reason = f"Strategy: {signal.strategy_name}"
    if signal.signal == "BUY":
        amount = request.usdt_amount or Decimal("1000")
        return buy_market(db, BuyRequest(symbol=request.symbol, usdt_amount=amount, reason=reason), price, user_id, order_type="MARKET")
    position = db.scalar(select(Position).where(Position.user_id == user_id, Position.symbol == request.symbol))
    if position is None:
        raise HTTPException(status_code=400, detail="No virtual position available for strategy sell signal")
    amount = request.token_amount or (position.amount * Decimal("0.25"))
    return sell_market(db, SellRequest(symbol=request.symbol, token_amount=amount, reason=reason), price, user_id, order_type="MARKET")
