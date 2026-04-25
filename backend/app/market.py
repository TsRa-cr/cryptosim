import asyncio
from datetime import datetime, timezone
from typing import Any

import httpx
from fastapi import HTTPException

from app.config import get_settings
from app.schemas import SYMBOLS, normalize_symbol


VALID_INTERVALS = {"1m", "5m", "15m", "1h", "1d"}


class BinanceProvider:
    def __init__(self, base_url: str) -> None:
        self.base_url = base_url

    async def _get_json(self, path: str, params: dict[str, Any]) -> Any:
        timeout = httpx.Timeout(8.0, connect=5.0)
        async with httpx.AsyncClient(base_url=self.base_url, timeout=timeout) as client:
            response = await client.get(path, params=params)
            response.raise_for_status()
            return response.json()

    async def get_price(self, symbol: str) -> dict[str, Any]:
        payload = await self._get_json("/api/v3/ticker/price", {"symbol": symbol})
        now = datetime.now(timezone.utc)
        return {
            "symbol": symbol,
            "price": float(payload["price"]),
            "change24h": None,
            "volume24h": None,
            "fetched_at": now,
            "last_updated": now,
            "cached": False,
            "source": "Binance",
            "is_stale": False,
        }

    async def get_24hr_prices(self, symbols: list[str]) -> dict[str, dict[str, Any]]:
        payload = await self._get_json("/api/v3/ticker/24hr", {})
        wanted = set(symbols)
        now = datetime.now(timezone.utc)
        results: dict[str, dict[str, Any]] = {}
        for item in payload:
            symbol = item.get("symbol")
            if symbol not in wanted:
                continue
            results[symbol] = {
                "symbol": symbol,
                "price": float(item["lastPrice"]),
                "change24h": float(item.get("priceChangePercent", 0)),
                "volume24h": float(item.get("quoteVolume", 0)),
                "fetched_at": now,
                "last_updated": now,
                "cached": False,
                "source": "Binance",
                "is_stale": False,
            }
        return results

    async def get_klines(self, symbol: str, interval: str, limit: int) -> list[dict[str, Any]]:
        payload = await self._get_json(
            "/api/v3/klines",
            {"symbol": symbol, "interval": interval, "limit": limit},
        )
        return [
            {
                "time": int(item[0] / 1000),
                "open": float(item[1]),
                "high": float(item[2]),
                "low": float(item[3]),
                "close": float(item[4]),
                "volume": float(item[5]),
            }
            for item in payload
        ]


class CoinGeckoProvider:
    def __init__(self) -> None:
        self.base_url = "https://api.coingecko.com"

    async def get_price(self, symbol: str) -> dict[str, Any]:
        coin_id = SYMBOLS[symbol].get("coingecko_id")
        if not coin_id:
            raise httpx.HTTPError("No CoinGecko mapping")
        timeout = httpx.Timeout(8.0, connect=5.0)
        async with httpx.AsyncClient(base_url=self.base_url, timeout=timeout) as client:
            response = await client.get(
                "/api/v3/simple/price",
                params={"ids": coin_id, "vs_currencies": "usd", "include_last_updated_at": "true"},
            )
            response.raise_for_status()
            payload = response.json()
        coin = payload.get(coin_id, {})
        price = coin.get("usd")
        if price is None:
            raise httpx.HTTPError("CoinGecko price unavailable")
        updated = coin.get("last_updated_at")
        last_updated = datetime.fromtimestamp(updated, tz=timezone.utc) if updated else datetime.now(timezone.utc)
        return {
            "symbol": symbol,
            "price": float(price),
            "change24h": None,
            "volume24h": None,
            "fetched_at": datetime.now(timezone.utc),
            "last_updated": last_updated,
            "cached": False,
            "source": "CoinGecko",
            "is_stale": False,
        }


class MarketDataClient:
    def __init__(self) -> None:
        self.settings = get_settings()
        self.primary_provider = BinanceProvider(self.settings.binance_base_url)
        self.fallback_provider = CoinGeckoProvider()
        self._price_cache: dict[str, tuple[float, dict[str, Any]]] = {}
        self._last_price_cache: dict[str, dict[str, Any]] = {}
        self._klines_cache: dict[str, tuple[float, list[dict[str, Any]]]] = {}
        self._lock = asyncio.Lock()

    async def get_price(self, symbol: str) -> dict[str, Any]:
        prices = await self.get_prices([symbol])
        normalized = normalize_symbol(symbol)
        return prices[normalized]

    async def get_prices(self, symbols: list[str] | None = None) -> dict[str, dict[str, Any]]:
        if symbols:
            try:
                normalized_symbols = [normalize_symbol(symbol) for symbol in symbols]
            except ValueError as exc:
                raise HTTPException(status_code=400, detail="Unsupported symbol") from exc
        else:
            normalized_symbols = list(SYMBOLS.keys())
        normalized_symbols = list(dict.fromkeys(normalized_symbols))
        now = asyncio.get_running_loop().time()
        results: dict[str, dict[str, Any]] = {}

        async with self._lock:
            for symbol in normalized_symbols:
                cached = self._price_cache.get(symbol)
                if cached and cached[0] > now:
                    results[symbol] = {**cached[1], "cached": True, "source": "Cache", "is_stale": False}

        missing = [symbol for symbol in normalized_symbols if symbol not in results]
        if missing:
            try:
                fresh = await self.primary_provider.get_24hr_prices(missing)
            except (httpx.HTTPError, KeyError, ValueError, TypeError) as primary_exc:
                fresh = {}
                async with self._lock:
                    for symbol in missing:
                        cached = self._last_price_cache.get(symbol)
                        if cached:
                            results[symbol] = {**cached, "cached": True, "source": "Cache", "is_stale": True}
                still_missing = [symbol for symbol in missing if symbol not in results]
                for symbol in still_missing:
                    try:
                        fallback = await self.fallback_provider.get_price(symbol)
                        fresh[symbol] = fallback
                    except (httpx.HTTPError, KeyError, ValueError, TypeError):
                        continue
                if not fresh and still_missing:
                    raise HTTPException(
                        status_code=503,
                        detail="Market prices are temporarily unavailable from all providers",
                    ) from primary_exc

            for symbol, data in fresh.items():
                results[symbol] = data
            async with self._lock:
                for symbol, data in fresh.items():
                    self._price_cache[symbol] = (now + self.settings.price_cache_seconds, data)
                    self._last_price_cache[symbol] = data

        unavailable = [symbol for symbol in normalized_symbols if symbol not in results]
        if unavailable:
            raise HTTPException(status_code=503, detail=f"Market prices unavailable for: {', '.join(unavailable)}")
        return {symbol: results[symbol] for symbol in normalized_symbols}

    async def get_price_legacy(self, symbol: str) -> dict[str, Any]:
        try:
            normalized = normalize_symbol(symbol)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail="Unsupported symbol") from exc
        now = asyncio.get_running_loop().time()
        async with self._lock:
            cached = self._price_cache.get(normalized)
            if cached and cached[0] > now:
                return {**cached[1], "cached": True, "source": "Cache", "is_stale": False}

        try:
            data = await self.primary_provider.get_price(normalized)
        except (httpx.HTTPError, KeyError, ValueError, TypeError) as primary_exc:
            async with self._lock:
                cached = self._price_cache.get(normalized)
                if cached:
                    return {**cached[1], "cached": True, "source": "Cache", "is_stale": True}
            try:
                data = await self.fallback_provider.get_price(normalized)
            except (httpx.HTTPError, KeyError, ValueError, TypeError) as fallback_exc:
                raise HTTPException(
                    status_code=503,
                    detail="Market price is temporarily unavailable from all providers",
                ) from fallback_exc or primary_exc

        async with self._lock:
            self._price_cache[normalized] = (now + self.settings.price_cache_seconds, data)
        return data

    async def get_klines(self, symbol: str, interval: str, limit: int = 120) -> list[dict[str, Any]]:
        try:
            normalized = normalize_symbol(symbol)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail="Unsupported symbol") from exc
        if interval not in VALID_INTERVALS:
            raise HTTPException(status_code=400, detail="Unsupported interval")
        safe_limit = max(20, min(limit, 500))
        cache_key = f"{normalized}:{interval}:{safe_limit}"
        now = asyncio.get_running_loop().time()
        async with self._lock:
            cached = self._klines_cache.get(cache_key)
            if cached and cached[0] > now:
                return cached[1]

        try:
            data = await self.primary_provider.get_klines(normalized, interval, safe_limit)
        except (httpx.HTTPError, KeyError, IndexError, TypeError, ValueError) as exc:
            async with self._lock:
                cached = self._klines_cache.get(cache_key)
                if cached:
                    return cached[1]
            raise HTTPException(status_code=503, detail="Market candles are temporarily unavailable") from exc

        async with self._lock:
            self._klines_cache[cache_key] = (now + self.settings.klines_cache_seconds, data)
        return data


market_client = MarketDataClient()


def supported_symbols() -> list[dict[str, str]]:
    return list(SYMBOLS.values())
