from datetime import datetime, time, timezone
from decimal import Decimal, ROUND_DOWN

from fastapi import HTTPException
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.models import Account, EquitySnapshot, Order, Position, Trade, utc_now
from app.schemas import BuyRequest, SellRequest


INITIAL_BALANCE = Decimal("100000")
FEE_RATE = Decimal("0.001")
SLIPPAGE_RATE = Decimal("0.0005")
ZERO = Decimal("0")
MIN_POSITION_AMOUNT = Decimal("0.00000001")
TOKEN_QUANTUM = Decimal("0.0000000001")


def quantize_money(value: Decimal) -> Decimal:
    return value.quantize(Decimal("0.00000001"), rounding=ROUND_DOWN)


def get_or_create_account(db: Session, user_id: int) -> Account:
    account = db.scalar(select(Account).where(Account.user_id == user_id))
    if account is None:
        account = Account(user_id=user_id, cash_usdt=INITIAL_BALANCE)
        db.add(account)
        db.commit()
        db.refresh(account)
    return account


def reset_account(db: Session, user_id: int) -> Account:
    db.execute(delete(Trade).where(Trade.user_id == user_id))
    db.execute(delete(Order).where(Order.user_id == user_id))
    db.execute(delete(Position).where(Position.user_id == user_id))
    db.execute(delete(EquitySnapshot).where(EquitySnapshot.user_id == user_id))
    account = get_or_create_account(db, user_id)
    account.cash_usdt = INITIAL_BALANCE
    account.updated_at = utc_now()
    db.add(account)
    db.commit()
    db.refresh(account)
    return account


def record_equity_snapshot(db: Session, account: Account, market_prices: dict[str, Decimal]) -> None:
    positions = db.scalars(select(Position).where(Position.user_id == account.user_id).order_by(Position.symbol)).all()
    positions_value = ZERO
    for position in positions:
        price = market_prices.get(position.symbol, position.avg_price)
        positions_value += price * position.amount
    snapshot = EquitySnapshot(
        account_id=account.id,
        user_id=account.user_id,
        total_equity=quantize_money(account.cash_usdt + positions_value),
        cash_balance=account.cash_usdt,
        positions_value=quantize_money(positions_value),
    )
    db.add(snapshot)


def buy_market(db: Session, request: BuyRequest, market_price: Decimal, user_id: int, order_type: str = "MARKET", order_id: int | None = None) -> Trade:
    account = get_or_create_account(db, user_id)
    spend_budget = quantize_money(request.usdt_amount)
    if spend_budget <= ZERO:
        raise HTTPException(status_code=400, detail="Buy amount must be greater than zero")
    if account.cash_usdt < spend_budget:
        raise HTTPException(status_code=400, detail="Insufficient virtual USDT balance")

    execution_price = quantize_money(market_price * (Decimal("1") + SLIPPAGE_RATE))
    notional = quantize_money(spend_budget / (Decimal("1") + FEE_RATE))
    fee = quantize_money(notional * FEE_RATE)
    amount = (notional / execution_price).quantize(TOKEN_QUANTUM, rounding=ROUND_DOWN)
    if amount <= ZERO:
        raise HTTPException(status_code=400, detail="Buy amount is too small")

    total_cost = quantize_money(notional + fee)
    avg_price_with_fee = quantize_money(total_cost / amount)
    position = db.scalar(select(Position).where(Position.user_id == user_id, Position.symbol == request.symbol))
    if position is None:
        position = Position(user_id=user_id, symbol=request.symbol, amount=amount, avg_price=avg_price_with_fee)
        db.add(position)
    else:
        total_amount = position.amount + amount
        weighted_cost = (position.amount * position.avg_price) + total_cost
        position.amount = total_amount
        position.avg_price = quantize_money(weighted_cost / total_amount)
        position.updated_at = utc_now()

    account.cash_usdt = quantize_money(account.cash_usdt - notional - fee)
    account.updated_at = utc_now()
    trade = Trade(
        symbol=request.symbol,
        user_id=user_id,
        side="BUY",
        price=execution_price,
        amount=amount,
        notional_usdt=notional,
        fee_usdt=fee,
        slippage_rate=SLIPPAGE_RATE,
        reason=request.reason,
        order_type=order_type,
        order_id=order_id,
        realized_pnl=ZERO,
    )
    db.add(trade)
    record_equity_snapshot(db, account, {request.symbol: market_price})
    db.commit()
    db.refresh(trade)
    return trade


def sell_market(db: Session, request: SellRequest, market_price: Decimal, user_id: int, order_type: str = "MARKET", order_id: int | None = None) -> Trade:
    account = get_or_create_account(db, user_id)
    sell_amount = request.token_amount.quantize(TOKEN_QUANTUM, rounding=ROUND_DOWN)
    if sell_amount <= ZERO:
        raise HTTPException(status_code=400, detail="Sell amount is too small")
    position = db.scalar(select(Position).where(Position.user_id == user_id, Position.symbol == request.symbol))
    if position is None or position.amount < sell_amount:
        raise HTTPException(status_code=400, detail="Insufficient virtual position")

    execution_price = quantize_money(market_price * (Decimal("1") - SLIPPAGE_RATE))
    notional = quantize_money(execution_price * sell_amount)
    fee = quantize_money(notional * FEE_RATE)
    proceeds = quantize_money(notional - fee)
    realized_pnl = quantize_money(proceeds - (position.avg_price * sell_amount))

    position.amount = (position.amount - sell_amount).quantize(TOKEN_QUANTUM, rounding=ROUND_DOWN)
    position.updated_at = utc_now()
    if position.amount <= MIN_POSITION_AMOUNT:
        db.delete(position)

    account.cash_usdt = quantize_money(account.cash_usdt + proceeds)
    account.updated_at = utc_now()
    trade = Trade(
        symbol=request.symbol,
        user_id=user_id,
        side="SELL",
        price=execution_price,
        amount=sell_amount,
        notional_usdt=notional,
        fee_usdt=fee,
        slippage_rate=SLIPPAGE_RATE,
        reason=request.reason,
        order_type=order_type,
        order_id=order_id,
        realized_pnl=realized_pnl,
    )
    db.add(trade)
    record_equity_snapshot(db, account, {request.symbol: market_price})
    db.commit()
    db.refresh(trade)
    return trade


def realized_pnl_today(db: Session, user_id: int) -> Decimal:
    start = datetime.combine(datetime.now(timezone.utc).date(), time.min, tzinfo=timezone.utc)
    value = db.scalar(select(func.coalesce(func.sum(Trade.realized_pnl), 0)).where(Trade.user_id == user_id, Trade.created_at >= start))
    return Decimal(value or 0)


def realized_pnl_total(db: Session, user_id: int) -> Decimal:
    value = db.scalar(select(func.coalesce(func.sum(Trade.realized_pnl), 0)).where(Trade.user_id == user_id))
    return Decimal(value or 0)
