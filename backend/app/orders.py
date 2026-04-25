from decimal import Decimal

from fastapi import HTTPException
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.market import market_client
from app.models import Order, Position, utc_now
from app.schemas import BuyRequest, OrderCreateRequest, SellRequest
from app.trading import FEE_RATE, SLIPPAGE_RATE, buy_market, get_or_create_account, sell_market


OPEN = "OPEN"
FILLED = "FILLED"
CANCELLED = "CANCELLED"
REJECTED = "REJECTED"


def _positive_price(value: Decimal | None, label: str) -> Decimal:
    if value is None or value <= 0:
        raise HTTPException(status_code=400, detail=f"{label} must be greater than zero")
    return value


def _open_buy_reserved(db: Session, user_id: int) -> Decimal:
    orders = db.scalars(select(Order).where(Order.user_id == user_id, Order.status == OPEN, Order.side == "BUY")).all()
    total = Decimal("0")
    for order in orders:
        price = order.limit_price or order.trigger_price
        if price:
            total += order.quantity * price * (Decimal("1") + FEE_RATE)
    return total


def _open_sell_reserved(db: Session, user_id: int, symbol: str) -> Decimal:
    orders = db.scalars(select(Order).where(Order.user_id == user_id, Order.status == OPEN, Order.side == "SELL", Order.symbol == symbol)).all()
    return sum((order.quantity for order in orders), Decimal("0"))


def _validate_order(db: Session, request: OrderCreateRequest, user_id: int) -> None:
    account = get_or_create_account(db, user_id)
    if request.type == "MARKET":
        return
    if request.type == "LIMIT":
        limit_price = _positive_price(request.limit_price, "Limit price")
        if request.side == "BUY":
            required = request.quantity * limit_price * (Decimal("1") + FEE_RATE)
            if account.cash_usdt < _open_buy_reserved(db, user_id) + required:
                raise HTTPException(status_code=400, detail="Insufficient virtual USDT for open buy orders")
        else:
            position = db.scalar(select(Position).where(Position.user_id == user_id, Position.symbol == request.symbol))
            if position is None or position.amount < _open_sell_reserved(db, user_id, request.symbol) + request.quantity:
                raise HTTPException(status_code=400, detail="Insufficient virtual position for open sell orders")
        return
    if request.type in {"TAKE_PROFIT", "STOP_LOSS"}:
        if request.side != "SELL":
            raise HTTPException(status_code=400, detail=f"{request.type} orders are supported for existing positions only")
        _positive_price(request.trigger_price, "Trigger price")
        position = db.scalar(select(Position).where(Position.user_id == user_id, Position.symbol == request.symbol))
        if position is None or position.amount < _open_sell_reserved(db, user_id, request.symbol) + request.quantity:
            raise HTTPException(status_code=400, detail="Insufficient virtual position for protective orders")
        return
    raise HTTPException(status_code=400, detail="Unsupported order type")


def _should_fill(order: Order, market_price: Decimal) -> bool:
    if order.status != OPEN:
        return False
    if order.type == "MARKET":
        return True
    if order.type == "LIMIT":
        if order.limit_price is None:
            return False
        return market_price <= order.limit_price if order.side == "BUY" else market_price >= order.limit_price
    if order.type == "TAKE_PROFIT":
        return order.trigger_price is not None and market_price >= order.trigger_price
    if order.type == "STOP_LOSS":
        return order.trigger_price is not None and market_price <= order.trigger_price
    return False


def _mark_rejected(db: Session, order: Order, reason: str) -> None:
    order.status = REJECTED
    order.rejection_reason = reason
    db.add(order)
    db.commit()
    db.refresh(order)


def fill_order(db: Session, order: Order, market_price: Decimal) -> Order:
    if order.status != OPEN:
        return order
    try:
        if order.side == "BUY":
            trade = buy_market(
                db,
                BuyRequest(symbol=order.symbol, usdt_amount=order.quantity * market_price, reason=order.reason),
                market_price,
                order.user_id or 0,
                order_type=order.type,
                order_id=order.id,
            )
        else:
            trade = sell_market(
                db,
                SellRequest(symbol=order.symbol, token_amount=order.quantity, reason=order.reason),
                market_price,
                order.user_id or 0,
                order_type=order.type,
                order_id=order.id,
            )
        order.status = FILLED
        order.filled_price = trade.price
        order.fee = trade.fee_usdt
        order.slippage = SLIPPAGE_RATE
        order.filled_at = utc_now()
        db.add(order)
        db.commit()
        db.refresh(order)
        return order
    except HTTPException as exc:
        _mark_rejected(db, order, str(exc.detail))
        return order


async def create_order(db: Session, request: OrderCreateRequest, user_id: int) -> Order:
    _validate_order(db, request, user_id)
    order = Order(
        user_id=user_id,
        symbol=request.symbol,
        side=request.side,
        type=request.type,
        status=OPEN,
        quantity=request.quantity,
        limit_price=request.limit_price,
        trigger_price=request.trigger_price,
        reason=request.reason,
    )
    db.add(order)
    db.commit()
    db.refresh(order)
    if order.type == "MARKET":
        payload = await market_client.get_price(order.symbol)
        return fill_order(db, order, Decimal(str(payload["price"])))
    await process_open_orders(db, [order.symbol])
    return db.get(Order, order.id) or order


async def process_open_orders(db: Session, symbols: list[str] | None = None, user_id: int | None = None) -> list[Order]:
    query = select(Order).where(Order.status == OPEN).order_by(Order.created_at)
    if user_id is not None:
        query = query.where(Order.user_id == user_id)
    if symbols:
        query = query.where(Order.symbol.in_(symbols))
    orders = list(db.scalars(query).all())
    if not orders:
        return []
    prices = await market_client.get_prices([order.symbol for order in orders])
    processed: list[Order] = []
    for order in orders:
        payload = prices.get(order.symbol)
        if not payload:
            continue
        market_price = Decimal(str(payload["price"]))
        if _should_fill(order, market_price):
            processed.append(fill_order(db, order, market_price))
    return processed


def cancel_order(db: Session, order_id: int, user_id: int) -> Order:
    order = db.get(Order, order_id)
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")
    if order.user_id != user_id:
        raise HTTPException(status_code=404, detail="Order not found")
    if order.status != OPEN:
        raise HTTPException(status_code=400, detail="Only open orders can be cancelled")
    order.status = CANCELLED
    order.cancelled_at = utc_now()
    db.add(order)
    db.commit()
    db.refresh(order)
    return order


def list_orders(db: Session, user_id: int, status: str | None = None, limit: int = 200) -> list[Order]:
    query = select(Order).where(Order.user_id == user_id).order_by(desc(Order.created_at)).limit(limit)
    if status:
        query = select(Order).where(Order.user_id == user_id, Order.status == status).order_by(desc(Order.created_at)).limit(limit)
    return list(db.scalars(query).all())
