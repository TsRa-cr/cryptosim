import os
from collections.abc import Generator
from datetime import datetime, timezone

os.environ["DATABASE_URL"] = "sqlite:///:memory:"

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.main import app
from app.market import market_client


engine = create_engine(
    "sqlite:///:memory:",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
    future=True,
)
TestingSessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False, future=True)


def override_get_db() -> Generator[Session, None, None]:
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


def reset_database() -> None:
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)


app.dependency_overrides[get_db] = override_get_db
client = TestClient(app)


def register_user(email: str = "trader@example.com", password: str = "StrongPass123!", display_name: str = "Test Trader") -> str:
    client.headers.clear()
    response = client.post(
        "/api/auth/register",
        json={"email": email, "password": password, "display_name": display_name},
    )
    assert response.status_code == 200, response.text
    return response.json()["access_token"]


def auth_headers(email: str = "trader@example.com", password: str = "StrongPass123!", display_name: str = "Test Trader") -> dict[str, str]:
    token = register_user(email=email, password=password, display_name=display_name)
    return {"Authorization": f"Bearer {token}"}


def price_payload(symbol: str, price: float = 100.0, source: str = "Test") -> dict:
    now = datetime.now(timezone.utc)
    return {
        "symbol": symbol,
        "price": price,
        "fetched_at": now,
        "last_updated": now,
        "cached": False,
        "source": source,
        "is_stale": False,
    }


async def fake_price(symbol: str) -> dict:
    return price_payload(symbol)


def setup_function() -> None:
    reset_database()
    market_client._price_cache.clear()
    market_client._last_price_cache.clear()
    market_client._klines_cache.clear()
    client.headers.update(auth_headers())


def test_health_endpoint() -> None:
    response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_account_initializes_with_virtual_balance() -> None:
    response = client.get("/api/account")

    assert response.status_code == 200
    payload = response.json()
    assert payload["cash_usdt"] == 100000.0
    assert payload["open_positions"] == 0
    assert "realized_pnl" in payload
    assert "unrealized_pnl" in payload


def test_symbols_endpoint_returns_expanded_list() -> None:
    response = client.get("/api/market/symbols")

    assert response.status_code == 200
    payload = response.json()
    assert len(payload) == 40
    assert {"symbol": "BTCUSDT", "base": "BTC", "quote": "USDT", "name": "Bitcoin", "category": "Major"} in payload
    assert any(item["symbol"] == "ALGOUSDT" for item in payload)


def test_unsupported_symbol_returns_400() -> None:
    response = client.get("/api/market/price/NOTREAL")

    assert response.status_code == 400
    assert response.json()["detail"] == "Unsupported symbol"


def test_invalid_interval_returns_400() -> None:
    response = client.get("/api/market/klines/BTCUSDT?interval=2m")

    assert response.status_code == 400
    assert response.json()["detail"] == "Unsupported interval"


def test_price_endpoint_returns_provider_structure(monkeypatch: pytest.MonkeyPatch) -> None:
    async def provider_prices(symbols: list[str]) -> dict:
        return {symbol: price_payload(symbol, price=123.45, source="Binance") for symbol in symbols}

    monkeypatch.setattr(market_client.primary_provider, "get_24hr_prices", provider_prices)
    response = client.get("/api/market/price/BTCUSDT")

    assert response.status_code == 200
    payload = response.json()
    assert payload["symbol"] == "BTCUSDT"
    assert payload["price"] == 123.45
    assert payload["source"] == "Binance"
    assert "last_updated" in payload
    assert payload["is_stale"] is False


def test_batch_prices_endpoint_returns_multiple_symbols(monkeypatch: pytest.MonkeyPatch) -> None:
    async def provider_prices(symbols: list[str]) -> dict:
        return {symbol: price_payload(symbol, price=100 + index, source="Binance") for index, symbol in enumerate(symbols)}

    monkeypatch.setattr(market_client.primary_provider, "get_24hr_prices", provider_prices)
    response = client.get("/api/market/prices?symbols=BTCUSDT,ETHUSDT")

    assert response.status_code == 200
    payload = response.json()
    assert [item["symbol"] for item in payload] == ["BTCUSDT", "ETHUSDT"]
    assert payload[0]["source"] == "Binance"


def test_price_provider_fallback(monkeypatch: pytest.MonkeyPatch) -> None:
    async def primary_failure(symbols: list[str]) -> dict:
        raise httpx.HTTPError("primary unavailable")

    async def fallback_price(symbol: str) -> dict:
        return price_payload(symbol, price=99.0, source="CoinGecko")

    monkeypatch.setattr(market_client.primary_provider, "get_24hr_prices", primary_failure)
    monkeypatch.setattr(market_client.fallback_provider, "get_price", fallback_price)
    response = client.get("/api/market/price/ETHUSDT")

    assert response.status_code == 200
    assert response.json()["source"] == "CoinGecko"


def test_limit_order_create_and_cancel(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(market_client, "get_price", fake_price)

    response = client.post(
        "/api/orders",
        json={"symbol": "BTCUSDT", "side": "BUY", "type": "LIMIT", "quantity": 0.1, "limit_price": 90, "reason": "Practice"},
    )
    assert response.status_code == 200
    order = response.json()
    assert order["status"] == "OPEN"

    cancel = client.post(f"/api/orders/{order['id']}/cancel")
    assert cancel.status_code == 200
    assert cancel.json()["status"] == "CANCELLED"


def test_take_profit_and_stop_loss_orders_create(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(market_client, "get_price", fake_price)
    buy_response = client.post("/api/trade/buy", json={"symbol": "BTCUSDT", "usdt_amount": 1000, "reason": "Practice"})
    amount = buy_response.json()["amount"]

    take_profit = client.post(
        "/api/orders",
        json={"symbol": "BTCUSDT", "side": "SELL", "type": "TAKE_PROFIT", "quantity": amount / 4, "trigger_price": 1000000, "reason": "Take Profit"},
    )
    stop_loss = client.post(
        "/api/orders",
        json={"symbol": "BTCUSDT", "side": "SELL", "type": "STOP_LOSS", "quantity": amount / 4, "trigger_price": 1, "reason": "Stop Loss"},
    )

    assert take_profit.status_code == 200
    assert stop_loss.status_code == 200
    assert take_profit.json()["status"] == "OPEN"
    assert stop_loss.json()["status"] == "OPEN"


def test_strategy_signal(monkeypatch: pytest.MonkeyPatch) -> None:
    async def fake_klines(symbol: str, interval: str, limit: int = 120) -> list[dict]:
        return [
            {"time": index, "open": 100 + index, "high": 101 + index, "low": 99 + index, "close": 100 + index, "volume": 1}
            for index in range(120)
        ]

    monkeypatch.setattr(market_client, "get_klines", fake_klines)
    response = client.get("/api/strategies/ma_crossover/signal?symbol=BTCUSDT")

    assert response.status_code == 200
    payload = response.json()
    assert payload["strategy_id"] == "ma_crossover"
    assert payload["signal"] in {"BUY", "SELL", "HOLD"}


def test_buy_with_valid_amount_succeeds(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(market_client, "get_price", fake_price)

    response = client.post(
        "/api/trade/buy",
        json={"symbol": "BTCUSDT", "usdt_amount": 1000, "reason": "Practice"},
    )

    assert response.status_code == 200
    payload = response.json()
    assert payload["side"] == "BUY"
    assert payload["amount"] > 0
    assert payload["fee_usdt"] > 0


def test_tiny_or_zero_buy_rejected(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(market_client, "get_price", fake_price)

    zero_buy = client.post(
        "/api/trade/buy",
        json={"symbol": "BTCUSDT", "usdt_amount": 0, "reason": "Practice"},
    )
    tiny_buy = client.post(
        "/api/trade/buy",
        json={"symbol": "BTCUSDT", "usdt_amount": 0.000000001, "reason": "Practice"},
    )

    assert zero_buy.status_code == 400
    assert tiny_buy.status_code == 400


def test_sell_without_position_rejected(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(market_client, "get_price", fake_price)

    response = client.post(
        "/api/trade/sell",
        json={"symbol": "BTCUSDT", "token_amount": 1, "reason": "Practice"},
    )

    assert response.status_code == 400
    assert response.json()["detail"] == "Insufficient virtual position"


def test_buy_then_partial_sell(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(market_client, "get_price", fake_price)
    buy_response = client.post(
        "/api/trade/buy",
        json={"symbol": "BTCUSDT", "usdt_amount": 1000, "reason": "Practice"},
    )
    amount = buy_response.json()["amount"]

    sell_response = client.post(
        "/api/trade/sell",
        json={"symbol": "BTCUSDT", "token_amount": amount / 2, "reason": "Take Profit"},
    )
    portfolio_response = client.get("/api/portfolio")

    assert sell_response.status_code == 200
    assert sell_response.json()["side"] == "SELL"
    positions = portfolio_response.json()["positions"]
    assert len(positions) == 1
    assert positions[0]["amount"] > 0


def test_buy_then_full_sell_closes_position(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(market_client, "get_price", fake_price)
    buy_response = client.post(
        "/api/trade/buy",
        json={"symbol": "BTCUSDT", "usdt_amount": 1000, "reason": "Practice"},
    )
    amount = buy_response.json()["amount"]

    sell_response = client.post(
        "/api/trade/sell",
        json={"symbol": "BTCUSDT", "token_amount": amount, "reason": "Take Profit"},
    )
    portfolio_response = client.get("/api/portfolio")

    assert sell_response.status_code == 200
    assert portfolio_response.json()["positions"] == []


def test_trade_history_records_trades(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(market_client, "get_price", fake_price)
    buy_response = client.post(
        "/api/trade/buy",
        json={"symbol": "BTCUSDT", "usdt_amount": 1000, "reason": "Practice"},
    )
    response = client.get("/api/trades")

    assert buy_response.status_code == 200
    assert response.status_code == 200
    payload = response.json()
    assert len(payload) == 1
    assert payload[0]["symbol"] == "BTCUSDT"


def test_review_stats_structure(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(market_client, "get_price", fake_price)
    client.post("/api/trade/buy", json={"symbol": "BTCUSDT", "usdt_amount": 1000, "reason": "Practice"})

    response = client.get("/api/review/stats")

    assert response.status_code == 200
    payload = response.json()
    assert payload["total_trades"] == 1
    assert "win_rate" in payload
    assert "realized_pnl" in payload
    assert isinstance(payload["pnl_by_reason"], list)


def test_reset_clears_data(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(market_client, "get_price", fake_price)
    client.post("/api/trade/buy", json={"symbol": "BTCUSDT", "usdt_amount": 1000, "reason": "Practice"})

    reset_response = client.post("/api/account/reset")
    trades_response = client.get("/api/trades")
    portfolio_response = client.get("/api/portfolio")

    assert reset_response.status_code == 200
    assert reset_response.json()["cash_usdt"] == 100000.0
    assert trades_response.json() == []
    assert portfolio_response.json()["positions"] == []


def assert_finite_numbers(value: object) -> None:
    if isinstance(value, dict):
        for child in value.values():
            assert_finite_numbers(child)
    elif isinstance(value, list):
        for child in value:
            assert_finite_numbers(child)
    elif isinstance(value, (int, float)):
        assert value == value
        assert value not in (float("inf"), float("-inf"))


def test_leaderboard_default_pro_success(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(market_client, "get_price", fake_price)

    response = client.get("/api/leaderboard")

    assert response.status_code == 200
    payload = response.json()
    assert payload["mode"] == "pro"
    assert payload["title"] == "Pro Trader Ranking"


def test_leaderboard_pro_returns_me_and_entries(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(market_client, "get_price", fake_price)

    response = client.get("/api/leaderboard?mode=pro")
    payload = response.json()

    assert response.status_code == 200
    assert payload["me"]["rank"] == 1
    assert len(payload["entries"]) == 1
    assert payload["entries"][0]["rank"] == 1


@pytest.mark.parametrize("mode", ["sprint_7d", "accuracy", "meme", "high_risk"])
def test_leaderboard_arena_modes_success(mode: str, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(market_client, "get_price", fake_price)

    response = client.get(f"/api/leaderboard?mode={mode}")

    assert response.status_code == 200
    assert response.json()["mode"] == mode


def test_leaderboard_invalid_mode_returns_400() -> None:
    response = client.get("/api/leaderboard?mode=not_a_mode")

    assert response.status_code == 400
    assert response.json()["detail"] == "Invalid leaderboard mode"


def test_leaderboard_large_limit_is_clamped(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(market_client, "get_price", fake_price)

    response = client.get("/api/leaderboard?limit=999")

    assert response.status_code == 200
    assert len(response.json()["entries"]) <= 100


def test_leaderboard_no_trades_does_not_crash(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(market_client, "get_price", fake_price)

    response = client.get("/api/leaderboard?mode=pro")

    assert response.status_code == 200
    payload = response.json()
    assert payload["entries"][0]["trade_count"] == 0
    assert payload["entries"][0]["final_score"] >= 0


def test_leaderboard_after_buy_stays_valid(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(market_client, "get_price", fake_price)
    client.post("/api/trade/buy", json={"symbol": "BTCUSDT", "usdt_amount": 1000, "reason": "Practice"})

    response = client.get("/api/leaderboard?mode=pro")
    payload = response.json()

    assert response.status_code == 200
    assert payload["entries"][0]["trade_count"] == 1
    assert payload["entries"][0]["total_equity"] > 0


def test_leaderboard_after_buy_sell_win_rate_and_realized_pnl(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(market_client, "get_price", fake_price)
    buy = client.post("/api/trade/buy", json={"symbol": "BTCUSDT", "usdt_amount": 1000, "reason": "Practice"}).json()
    client.post("/api/trade/sell", json={"symbol": "BTCUSDT", "token_amount": buy["amount"], "reason": "Take Profit"})

    response = client.get("/api/leaderboard?mode=pro")
    entry = response.json()["entries"][0]

    assert response.status_code == 200
    assert entry["trade_count"] == 2
    assert entry["win_rate_pct"] is not None
    assert isinstance(entry["realized_pnl"], float)


def test_leaderboard_reset_clears_snapshot_context(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(market_client, "get_price", fake_price)
    client.post("/api/trade/buy", json={"symbol": "BTCUSDT", "usdt_amount": 1000, "reason": "Practice"})
    client.post("/api/account/reset")

    response = client.get("/api/leaderboard?mode=pro")
    entry = response.json()["entries"][0]

    assert response.status_code == 200
    assert entry["trade_count"] == 0
    assert entry["total_equity"] == 100000.0


def test_leaderboard_scores_are_finite(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(market_client, "get_price", fake_price)
    client.post("/api/trade/buy", json={"symbol": "BTCUSDT", "usdt_amount": 1000, "reason": "Practice"})

    response = client.get("/api/leaderboard?mode=pro")

    assert response.status_code == 200
    assert_finite_numbers(response.json())


def test_high_risk_leaderboard_returns_warning(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(market_client, "get_price", fake_price)

    response = client.get("/api/leaderboard?mode=high_risk")

    assert response.status_code == 200
    assert response.json()["warning"] == "High-risk arena · Big simulated gains may come with severe drawdowns."


def test_meme_leaderboard_only_counts_meme_symbols(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(market_client, "get_price", fake_price)
    client.post("/api/trade/buy", json={"symbol": "BTCUSDT", "usdt_amount": 1000, "reason": "Practice"})
    empty_meme = client.get("/api/leaderboard?mode=meme")
    client.post("/api/trade/buy", json={"symbol": "DOGEUSDT", "usdt_amount": 1000, "reason": "Practice"})
    meme = client.get("/api/leaderboard?mode=meme")

    assert empty_meme.status_code == 200
    assert empty_meme.json()["entries"] == []
    assert meme.status_code == 200
    assert len(meme.json()["entries"]) == 1
    assert "Meme Hunter" in meme.json()["entries"][0]["badges"]
