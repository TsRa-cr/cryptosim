from decimal import Decimal

from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.auth import get_current_user
from app.database import Base, engine, ensure_schema_compatibility, get_db
from app.leaderboard import get_leaderboard
from app.market import market_client, supported_symbols
from app.models import Order, Position, Trade, User, utc_now
from app.orders import cancel_order, create_order, list_orders, process_open_orders
from app.performance import equity_curve, performance_compare
from app.schemas import (
    AccountResponse,
    BuyRequest,
    ChangePasswordRequest,
    DeleteAccountRequest,
    EquityCurvePoint,
    Kline,
    LeaderboardResponse,
    LoginRequest,
    OrderCreateRequest,
    OrderResponse,
    PerformanceCompareResponse,
    PortfolioResponse,
    PositionResponse,
    PriceResponse,
    RefreshRequest,
    RegisterRequest,
    ReviewStats,
    SellRequest,
    StrategyExecuteRequest,
    StrategyInfo,
    StrategySignal,
    SymbolInfo,
    TradeResponse,
    TokenResponse,
    UpdateProfileRequest,
    UserResponse,
    SYMBOLS,
)
from app.strategies import STRATEGIES, execute_strategy, get_strategy_signal
from app.trading import buy_market, get_or_create_account, realized_pnl_total, realized_pnl_today, reset_account, sell_market
from app.security import create_access_token
from app.users import (
    authenticate_user,
    change_password,
    create_session,
    create_user,
    delete_user_account,
    get_valid_session,
    revoke_all_sessions,
    revoke_session,
    update_user_profile,
    user_response,
)
from app.security import create_refresh_token


SIMULATION_DISCLOSURE = (
    "Simulation only. No real trading, wallet, deposit, withdrawal, custody, brokerage, or financial advice is provided."
)

Base.metadata.create_all(bind=engine)
ensure_schema_compatibility()

settings = get_settings()
app = FastAPI(title=settings.app_name, version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_request: Request, exc: RequestValidationError) -> JSONResponse:
    errors = exc.errors()
    message = errors[0].get("msg", "Invalid request") if errors else "Invalid request"
    return JSONResponse(status_code=400, content={"detail": message})


@app.exception_handler(ValueError)
async def value_error_exception_handler(_request: Request, exc: ValueError) -> JSONResponse:
    return JSONResponse(status_code=400, content={"detail": str(exc) or "Invalid request"})


@app.exception_handler(HTTPException)
async def http_exception_handler(_request: Request, exc: HTTPException) -> JSONResponse:
    return JSONResponse(status_code=exc.status_code, content={"detail": exc.detail})


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok", "mode": "simulation-only"}


def token_response(user: User, refresh_token: str) -> TokenResponse:
    return TokenResponse(
        access_token=create_access_token(user.id),
        refresh_token=refresh_token,
        expires_in=settings.access_token_minutes * 60,
        user=UserResponse(**user_response(user)),
    )


@app.post("/api/auth/register", response_model=TokenResponse)
def auth_register(request: RegisterRequest, http_request: Request, db: Session = Depends(get_db)) -> TokenResponse:
    user = create_user(db, request)
    refresh, _session = create_session(db, user, http_request)
    return token_response(user, refresh)


@app.post("/api/auth/guest", response_model=TokenResponse)
def auth_guest(http_request: Request, db: Session = Depends(get_db)) -> TokenResponse:
    guest_secret = create_refresh_token()
    guest_request = RegisterRequest(
        email=f"guest_{guest_secret[:24].lower()}@guest.cryptosim.local",
        password=guest_secret,
        display_name="Guest Trader",
    )
    user = create_user(db, guest_request, is_guest=True)
    refresh, _session = create_session(db, user, http_request)
    return token_response(user, refresh)


@app.post("/api/auth/login", response_model=TokenResponse)
def auth_login(request: LoginRequest, http_request: Request, db: Session = Depends(get_db)) -> TokenResponse:
    user = authenticate_user(db, request.email, request.password)
    if not user:
        raise HTTPException(status_code=401, detail="Invalid email or password")
    refresh, _session = create_session(db, user, http_request)
    return token_response(user, refresh)


@app.post("/api/auth/refresh", response_model=TokenResponse)
def auth_refresh(request: RefreshRequest, http_request: Request, db: Session = Depends(get_db)) -> TokenResponse:
    session = get_valid_session(db, request.refresh_token)
    user = db.get(User, session.user_id)
    if not user or user.is_deleted or not user.is_active:
        raise HTTPException(status_code=401, detail="Invalid or expired session")
    session.revoked_at = utc_now()
    db.add(session)
    db.commit()
    refresh, _new_session = create_session(db, user, http_request)
    return token_response(user, refresh)


@app.post("/api/auth/logout")
def auth_logout(request: RefreshRequest, db: Session = Depends(get_db)) -> dict[str, str]:
    revoke_session(db, request.refresh_token)
    return {"status": "ok"}


@app.post("/api/auth/logout-all")
def auth_logout_all(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> dict[str, str]:
    revoke_all_sessions(db, current_user.id)
    return {"status": "ok"}


@app.get("/api/users/me", response_model=UserResponse)
def users_me(current_user: User = Depends(get_current_user)) -> UserResponse:
    return UserResponse(**user_response(current_user))


@app.patch("/api/users/me", response_model=UserResponse)
def users_update_me(request: UpdateProfileRequest, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> UserResponse:
    return UserResponse(**user_response(update_user_profile(db, current_user, request)))


@app.post("/api/users/change-password")
def users_change_password(request: ChangePasswordRequest, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> dict[str, str]:
    change_password(db, current_user, request.current_password, request.new_password)
    return {"status": "ok"}


@app.delete("/api/users/me")
def users_delete_me(request: DeleteAccountRequest, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> dict[str, str]:
    if request.confirmation != "DELETE":
        raise HTTPException(status_code=400, detail="Confirmation must be DELETE")
    delete_user_account(db, current_user)
    return {"status": "deleted"}


@app.get("/api/market/symbols", response_model=list[SymbolInfo])
def market_symbols() -> list[dict[str, str]]:
    return supported_symbols()


@app.get("/api/market/price/{symbol}", response_model=PriceResponse)
async def market_price(symbol: str, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> dict:
    await process_open_orders(db, [symbol], current_user.id)
    return await market_client.get_price(symbol)


@app.get("/api/market/prices", response_model=list[PriceResponse])
async def market_prices(symbols: str | None = Query(None), db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> list[dict]:
    requested = [item.strip() for item in symbols.split(",") if item.strip()] if symbols else None
    prices = await market_client.get_prices(requested)
    await process_open_orders(db, list(prices.keys()), current_user.id)
    return list(prices.values())


@app.get("/api/market/klines/{symbol}", response_model=list[Kline])
async def market_klines(
    symbol: str,
    interval: str = Query("1m"),
    limit: int = Query(120, ge=20, le=500),
) -> list[dict]:
    return await market_client.get_klines(symbol, interval, limit)


async def build_portfolio(db: Session, user_id: int) -> PortfolioResponse:
    await process_open_orders(db, user_id=user_id)
    account = get_or_create_account(db, user_id)
    positions = db.scalars(select(Position).where(Position.user_id == user_id).order_by(Position.symbol)).all()
    items: list[PositionResponse] = []
    total_positions_value = Decimal("0")
    for position in positions:
        price_payload = await market_client.get_price(position.symbol)
        current_price = Decimal(str(price_payload["price"]))
        market_value = current_price * position.amount
        unrealized_pnl = (current_price - position.avg_price) * position.amount
        cost_basis = position.avg_price * position.amount
        roi = (unrealized_pnl / cost_basis * Decimal("100")) if cost_basis > 0 else Decimal("0")
        total_positions_value += market_value
        items.append(
            PositionResponse(
                symbol=position.symbol,
                name=SYMBOLS[position.symbol]["name"],
                category=SYMBOLS[position.symbol]["category"],
                amount=float(position.amount),
                avg_price=float(position.avg_price),
                current_price=float(current_price),
                market_value=float(market_value),
                unrealized_pnl=float(unrealized_pnl),
                roi_percent=float(roi),
                price_source=price_payload.get("source", "Unknown"),
                price_updated_at=price_payload.get("last_updated"),
            )
        )
    return PortfolioResponse(
        cash_usdt=float(account.cash_usdt),
        total_value=float(account.cash_usdt + total_positions_value),
        positions=items,
    )


@app.get("/api/account", response_model=AccountResponse)
async def account_summary(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> AccountResponse:
    portfolio = await build_portfolio(db, current_user.id)
    open_positions = len(portfolio.positions)
    unrealized = sum(Decimal(str(item.unrealized_pnl)) for item in portfolio.positions)
    realized = realized_pnl_total(db, current_user.id)
    daily_pnl = realized_pnl_today(db, current_user.id) + unrealized
    return AccountResponse(
        cash_usdt=portfolio.cash_usdt,
        total_portfolio_value=portfolio.total_value,
        daily_pnl=float(daily_pnl),
        realized_pnl=float(realized),
        unrealized_pnl=float(unrealized),
        open_positions=open_positions,
        disclosure=SIMULATION_DISCLOSURE,
    )


@app.get("/api/portfolio", response_model=PortfolioResponse)
async def portfolio(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> PortfolioResponse:
    return await build_portfolio(db, current_user.id)


@app.post("/api/trade/buy", response_model=TradeResponse)
async def trade_buy(request: BuyRequest, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> Trade:
    price_payload = await market_client.get_price(request.symbol)
    return buy_market(db, request, Decimal(str(price_payload["price"])), current_user.id)


@app.post("/api/trade/sell", response_model=TradeResponse)
async def trade_sell(request: SellRequest, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> Trade:
    price_payload = await market_client.get_price(request.symbol)
    return sell_market(db, request, Decimal(str(price_payload["price"])), current_user.id)


@app.get("/api/orders", response_model=list[OrderResponse])
async def orders(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> list[Order]:
    await process_open_orders(db, user_id=current_user.id)
    return list_orders(db, current_user.id)


@app.get("/api/orders/open", response_model=list[OrderResponse])
async def open_orders(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> list[Order]:
    await process_open_orders(db, user_id=current_user.id)
    return list_orders(db, current_user.id, status="OPEN")


@app.get("/api/orders/history", response_model=list[OrderResponse])
async def order_history(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> list[Order]:
    await process_open_orders(db, user_id=current_user.id)
    return [order for order in list_orders(db, current_user.id) if order.status != "OPEN"]


@app.post("/api/orders", response_model=OrderResponse)
async def post_order(request: OrderCreateRequest, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> Order:
    return await create_order(db, request, current_user.id)


@app.post("/api/orders/{order_id}/cancel", response_model=OrderResponse)
def post_cancel_order(order_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> Order:
    return cancel_order(db, order_id, current_user.id)


@app.get("/api/trades", response_model=list[TradeResponse])
def trade_history(
    limit: int = Query(100, ge=1, le=500),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[Trade]:
    return list(db.scalars(select(Trade).where(Trade.user_id == current_user.id).order_by(desc(Trade.created_at)).limit(limit)).all())


@app.get("/api/review/stats", response_model=ReviewStats)
def review_stats(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> ReviewStats:
    trades = list(db.scalars(select(Trade).where(Trade.user_id == current_user.id).order_by(desc(Trade.created_at))).all())
    sell_trades = [trade for trade in trades if trade.side == "SELL"]
    total_trades = len(trades)
    wins = [trade for trade in sell_trades if trade.realized_pnl > 0]
    win_rate = (len(wins) / len(sell_trades) * 100) if sell_trades else 0.0
    worst_trade = min(sell_trades, key=lambda trade: trade.realized_pnl, default=None)
    best_trade = max(sell_trades, key=lambda trade: trade.realized_pnl, default=None)
    realized = realized_pnl_total(db, current_user.id)

    grouped = db.execute(
        select(Trade.reason, func.count(Trade.id), func.coalesce(func.sum(Trade.realized_pnl), 0))
        .where(Trade.user_id == current_user.id)
        .group_by(Trade.reason)
        .order_by(func.coalesce(func.sum(Trade.realized_pnl), 0))
    ).all()
    pnl_by_reason = [{"reason": reason, "trade_count": count, "pnl": float(pnl)} for reason, count, pnl in grouped]
    worst_behavior = pnl_by_reason[0]["reason"] if pnl_by_reason and pnl_by_reason[0]["pnl"] < 0 else None
    best_reason = max(pnl_by_reason, key=lambda item: item["pnl"], default=None)
    best_behavior = best_reason["reason"] if best_reason and best_reason["pnl"] > 0 else None
    return ReviewStats(
        total_trades=total_trades,
        win_rate=win_rate,
        realized_pnl=float(realized),
        worst_trade=worst_trade,
        best_trade=best_trade,
        pnl_by_reason=pnl_by_reason,
        worst_behavior=worst_behavior,
        best_behavior=best_behavior,
    )


@app.get("/api/leaderboard", response_model=LeaderboardResponse)
async def leaderboard(
    mode: str = Query("pro"),
    limit: int = Query(50, ge=1),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> LeaderboardResponse:
    if mode not in {"pro", "sprint_7d", "accuracy", "meme", "high_risk"}:
        raise ValueError("Invalid leaderboard mode")
    return await get_leaderboard(db=db, user_id=current_user.id, display_name=current_user.display_name, mode=mode, limit=limit, offset=offset)


@app.get("/api/strategies", response_model=list[StrategyInfo])
def strategies() -> list[StrategyInfo]:
    return list(STRATEGIES.values())


@app.get("/api/strategies/{strategy_id}/signal", response_model=StrategySignal)
async def strategy_signal(strategy_id: str, symbol: str = Query("BTCUSDT")) -> StrategySignal:
    return await get_strategy_signal(strategy_id, symbol)


@app.post("/api/strategies/{strategy_id}/execute", response_model=TradeResponse)
async def strategy_execute(strategy_id: str, request: StrategyExecuteRequest, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> Trade:
    return await execute_strategy(db, strategy_id, request, current_user.id)


@app.get("/api/performance/compare", response_model=PerformanceCompareResponse)
async def performance(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> PerformanceCompareResponse:
    portfolio = await build_portfolio(db, current_user.id)
    unrealized = sum(Decimal(str(item.unrealized_pnl)) for item in portfolio.positions)
    return performance_compare(db, unrealized, current_user.id)


@app.get("/api/performance/equity-curve", response_model=list[EquityCurvePoint])
def performance_equity_curve(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> list[EquityCurvePoint]:
    return equity_curve(db, current_user.id)


@app.post("/api/account/reset", response_model=AccountResponse)
async def account_reset(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> AccountResponse:
    reset_account(db, current_user.id)
    return await account_summary(db, current_user)
