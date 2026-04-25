from test_api import client, fake_price, market_client, reset_database


def setup_function() -> None:
    reset_database()
    client.headers.clear()
    market_client._price_cache.clear()
    market_client._last_price_cache.clear()
    market_client._klines_cache.clear()


def register(email: str) -> dict[str, str]:
    response = client.post(
        "/api/auth/register",
        json={"email": email, "password": "StrongPass123!", "display_name": email.split("@")[0]},
    )
    assert response.status_code == 200
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def test_user_a_trade_is_not_visible_to_user_b(monkeypatch) -> None:
    monkeypatch.setattr(market_client, "get_price", fake_price)
    user_a = register("a@example.com")
    user_b = register("b@example.com")

    buy = client.post(
        "/api/trade/buy",
        headers=user_a,
        json={"symbol": "BTCUSDT", "usdt_amount": 1000, "reason": "Practice"},
    )
    a_trades = client.get("/api/trades", headers=user_a)
    b_trades = client.get("/api/trades", headers=user_b)
    b_portfolio = client.get("/api/portfolio", headers=user_b)

    assert buy.status_code == 200
    assert len(a_trades.json()) == 1
    assert b_trades.json() == []
    assert b_portfolio.json()["positions"] == []


def test_user_b_cannot_cancel_user_a_order(monkeypatch) -> None:
    monkeypatch.setattr(market_client, "get_price", fake_price)
    user_a = register("a@example.com")
    user_b = register("b@example.com")

    order = client.post(
        "/api/orders",
        headers=user_a,
        json={"symbol": "BTCUSDT", "side": "BUY", "type": "LIMIT", "quantity": 0.1, "limit_price": 90, "reason": "Practice"},
    )
    cancel = client.post(f"/api/orders/{order.json()['id']}/cancel", headers=user_b)
    owner_orders = client.get("/api/orders/open", headers=user_a)

    assert order.status_code == 200
    assert cancel.status_code == 404
    assert len(owner_orders.json()) == 1
    assert owner_orders.json()[0]["status"] == "OPEN"


def test_user_b_reset_does_not_affect_user_a(monkeypatch) -> None:
    monkeypatch.setattr(market_client, "get_price", fake_price)
    user_a = register("a@example.com")
    user_b = register("b@example.com")

    client.post(
        "/api/trade/buy",
        headers=user_a,
        json={"symbol": "BTCUSDT", "usdt_amount": 1000, "reason": "Practice"},
    )
    reset_b = client.post("/api/account/reset", headers=user_b)
    a_trades = client.get("/api/trades", headers=user_a)
    a_portfolio = client.get("/api/portfolio", headers=user_a)

    assert reset_b.status_code == 200
    assert len(a_trades.json()) == 1
    assert len(a_portfolio.json()["positions"]) == 1


def test_strategy_execution_is_user_scoped(monkeypatch) -> None:
    monkeypatch.setattr(market_client, "get_price", fake_price)

    async def fake_signal(strategy_id: str, symbol: str):
        from app.schemas import StrategySignal
        from datetime import datetime, timezone

        return StrategySignal(
            strategy_id=strategy_id,
            strategy_name="Moving Average Crossover",
            symbol=symbol,
            signal="BUY",
            confidence=75,
            risk_level="Moderate",
            reason="Test signal",
            indicators=["test"],
            calculated_at=datetime.now(timezone.utc),
            executable=True,
        )

    import app.strategies as strategies_module

    monkeypatch.setattr(strategies_module, "get_strategy_signal", fake_signal)
    user_a = register("a@example.com")
    user_b = register("b@example.com")

    execute = client.post(
        "/api/strategies/ma_crossover/execute",
        headers=user_a,
        json={"symbol": "BTCUSDT", "usdt_amount": 500},
    )
    b_trades = client.get("/api/trades", headers=user_b)

    assert execute.status_code == 200
    assert b_trades.json() == []
