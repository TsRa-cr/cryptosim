# CryptoSim Pro

CryptoSim Pro is a production-oriented, simulation-only cryptocurrency paper trading web app for education and practice. It uses public market data on the backend and a local simulation engine to let users practice market buys and sells with virtual USDT.

No real trading, wallet connection, deposits, withdrawals, custody, brokerage, payments, subscriptions, KYC, or financial advice are included.

The app now includes real user accounts for saving simulated activity. Account data is used only for authentication, preferences, simulated trades, simulated orders, simulated portfolio state, and leaderboard identity. Users can delete their account from the app.

## Screens

- Dashboard: total equity, virtual cash, realized and unrealized PnL, today’s simulated activity, top positions, recent trades, quick actions.
- Markets: searchable curated market list with category filters, sorting, provider/source status, and trade actions.
- Trade: searchable symbol selector, candlestick chart, intervals, virtual balance, estimated execution, fee, slippage, received amount, required trade reason, and confirmation step.
- Portfolio: searchable virtual positions with average cost, current price, market value, unrealized PnL, and ROI.
- History: mobile trade cards with filters for symbol, side, and reason.
- Review: simulated performance review with win rate, realized/unrealized PnL, best/worst trade, and PnL by reason.
- Leaderboard: Pro Trader Ranking plus Arena modes for 7D Sprint, Accuracy, Meme Hunter, and High Risk.
- Strategies: rule-based Strategy Lab with simulated signals and optional simulated execution.
- Settings: theme, language, legal links, and safer reset controls.
- Login/Register/Account: email/password accounts, guest mode, profile update, password change, logout, logout-all, and account deletion.
- Legal: readable simulation-only and risk disclosures.

## Supported Markets

CryptoSim Pro supports a curated list of major USDT pairs:

`BTCUSDT`, `ETHUSDT`, `BNBUSDT`, `SOLUSDT`, `XRPUSDT`, `ADAUSDT`, `DOGEUSDT`, `AVAXUSDT`, `TRXUSDT`, `DOTUSDT`, `LINKUSDT`, `LTCUSDT`, `BCHUSDT`, `UNIUSDT`, `ATOMUSDT`, `NEARUSDT`, `APTUSDT`, `ARBUSDT`, `OPUSDT`, `POLUSDT`, `ETCUSDT`, `FILUSDT`, `ICPUSDT`, `INJUSDT`, `SUIUSDT`, `SEIUSDT`, `TIAUSDT`, `AAVEUSDT`, `MKRUSDT`, `RUNEUSDT`, `FETUSDT`, `RENDERUSDT`, `WLDUSDT`, `PEPEUSDT`, `SHIBUSDT`, `FLOKIUSDT`, `ORDIUSDT`, `STXUSDT`, `HBARUSDT`, `ALGOUSDT`.

Categories: Major, Layer 1, DeFi, Meme, AI, Scaling, Infrastructure.

## Tech Stack

- Frontend: Next.js, TypeScript, Tailwind CSS, Zustand, TradingView Lightweight Charts
- Backend: FastAPI, SQLite, SQLAlchemy ORM, Pydantic
- Market data: Binance Public API primary, CoinGecko fallback for prices, server-side only

## Compliance Boundary

CryptoSim Pro is intentionally scoped as education and simulation software. It does not facilitate cryptocurrency transactions or transmissions and does not provide regulated exchange, wallet, custody, brokerage, payment, or advisory functionality.

Required disclosure:

> This app is for cryptocurrency simulation and educational purposes only.
> No real trading, wallet, deposit, withdrawal, custody, brokerage, or financial advice is provided.
> Market data may be delayed, inaccurate, or unavailable.
> Virtual trading results do not represent real-world performance.

## Project Structure

```text
cryptosim-pro/
  frontend/
  backend/
  docs/
  README.md
  .gitignore
  .env.example
```

## Environment Variables

Root `.env.example` and `frontend/.env.example` include:

```bash
NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:8000
AUTH_SECRET_KEY=change-me-to-a-long-random-secret
ACCESS_TOKEN_MINUTES=15
REFRESH_TOKEN_DAYS=30
```

Local development defaults to `http://127.0.0.1:8000` if the variable is not set.

For VPS deployment, set `NEXT_PUBLIC_API_BASE_URL` to your public backend URL. For iOS/Capacitor and public production use, the API must be served over HTTPS.

No market data API keys are required.

`AUTH_SECRET_KEY` must be changed before public deployment. Passwords are stored as strong hashes, refresh tokens are stored hashed in SQLite, and protected simulation APIs are scoped to the authenticated user.

## Quick Start

From the project root:

```bash
npm run setup
npm run dev
```

`npm run setup` installs backend Python dependencies and frontend npm dependencies. `npm run dev` starts both services together:

- Backend: http://127.0.0.1:8000
- Frontend: http://localhost:3000

On Windows, you can also double-click `CryptoSim Pro.bat` or `start-dev.bat` from the project root. The browser opens automatically when both services are ready. Press `Ctrl+C` in the terminal to stop both dev servers.

## Backend Setup

The one-command setup above is recommended. Manual backend setup is still available:

```bash
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

The API creates `backend/cryptosim.db` automatically. Each new real or guest user receives an isolated simulated account seeded with `100,000` virtual USDT.

## Frontend Setup

The one-command setup above is recommended. Manual frontend setup is still available:

```bash
cd frontend
npm install --include=dev
npm run dev
```

Open http://localhost:3000.

## Tests

```bash
cd backend
.\.venv\Scripts\Activate.ps1
pytest
```

```bash
cd frontend
npm run build
```

## API Endpoints

- `GET /api/health`
- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/guest`
- `POST /api/auth/refresh`
- `POST /api/auth/logout`
- `POST /api/auth/logout-all`
- `GET /api/users/me`
- `PATCH /api/users/me`
- `POST /api/users/change-password`
- `DELETE /api/users/me`
- `GET /api/market/symbols`
- `GET /api/market/price/{symbol}`
- `GET /api/market/prices?symbols=BTCUSDT,ETHUSDT`
- `GET /api/market/klines/{symbol}?interval=1m|5m|15m|1h|1d`
- `GET /api/account`
- `GET /api/portfolio`
- `POST /api/trade/buy`
- `POST /api/trade/sell`
- `GET /api/orders`
- `GET /api/orders/open`
- `GET /api/orders/history`
- `POST /api/orders`
- `POST /api/orders/{id}/cancel`
- `GET /api/trades`
- `GET /api/review/stats`
- `GET /api/leaderboard?mode=pro|sprint_7d|accuracy|meme|high_risk`
- `GET /api/strategies`
- `GET /api/strategies/{strategy_id}/signal?symbol=BTCUSDT`
- `POST /api/strategies/{strategy_id}/execute`
- `GET /api/performance/compare`
- `GET /api/performance/equity-curve`
- `POST /api/account/reset`

Example leaderboard request:

```bash
curl "http://127.0.0.1:8000/api/leaderboard?mode=pro&limit=50"
```

Protected endpoints require an `Authorization: Bearer <access_token>` header. The frontend handles access-token refresh automatically. Guest mode creates a clearly marked temporary simulated account on the backend; it is still simulation-only and can be deleted.

Frontend token storage note: the current web build stores access and refresh tokens in `localStorage` through `frontend/src/lib/auth.ts` so it works with the existing API architecture and PWA packaging. For a hardened public deployment, prefer moving refresh tokens to secure, httpOnly, same-site cookies behind HTTPS.

## User Accounts and Data Isolation

- Register/login uses normalized email plus password.
- Passwords are never stored in plaintext.
- Refresh tokens are hashed in the database and can be revoked per session or all sessions.
- `Account`, `Position`, `Trade`, `Order`, and `EquitySnapshot` records are scoped by `user_id`.
- User A cannot see, cancel, reset, or trade against User B's simulated data.
- Account deletion soft-deletes the user, revokes sessions, and removes user-owned simulated account data.
- Local guest mode is implemented as a backend guest account so trading APIs remain consistently scoped.

## Leaderboard System

CryptoSim Pro includes a professional simulation leaderboard and entertainment arena modes.

Pro Trader Ranking is not a simple return leaderboard. The score is:

```text
final_score =
  return_component * 0.40
  + drawdown_component * 0.30
  + win_rate_component * 0.20
  + stability_component * 0.10
```

The system penalizes high drawdown, very low trade count, and large account losses. Arena modes include 7D Sprint, Accuracy, Meme Hunter, and High Risk. High Risk is explicitly not a professional ranking.

See `docs/LEADERBOARD_SYSTEM.md` for details.

## Trading Engine

- Initial virtual balance: `100,000 USDT`
- Fee: `0.1%`
- Slippage: `0.05%`
- Buy execution price: `market_price * (1 + slippage)`
- Sell execution price: `market_price * (1 - slippage)`
- Market, limit, take-profit, and stop-loss simulated order types are supported.
- Open simulated orders can be cancelled before fill.
- Protective orders are simulated only and do not connect to any exchange.
- Buy fees are included in average cost.
- Realized PnL accounts for fee-inclusive cost basis and sell fees.
- Multiple buys update weighted average cost.
- Partial sells preserve remaining average cost.
- Full sells close positions safely.

## Market Data

- Frontend never calls Binance or CoinGecko directly.
- Binance is the primary price and kline provider.
- Batch market prices use Binance `/api/v3/ticker/24hr`.
- CoinGecko is a no-key fallback for price only.
- Price cache: 3 seconds.
- Kline cache: 30 seconds.
- If provider calls fail and cache exists, cached data is returned.
- If all providers fail and no cache exists, the API returns a readable HTTP 503.

## PWA Install

CryptoSim Pro includes a web manifest, app icons, service worker, and offline fallback. For local testing, run `npm run dev`. For real mobile installation, deploy over HTTPS.

On iPhone Safari:

1. Open the deployed HTTPS site.
2. Tap Share.
3. Tap Add to Home Screen.

On Android Chrome:

1. Open the deployed HTTPS site.
2. Use the browser install prompt or Add to Home Screen.

See `docs/APP_PACKAGING.md` for packaging notes.

## Production Deployment Notes

- Use HTTPS for the backend before public deployment.
- Configure CORS for the production frontend origin.
- Use environment variables instead of hardcoded production URLs.
- SQLite is suitable for local or small deployment. PostgreSQL is recommended later for multi-user production scale.
- Keep server logs and privacy policy aligned with the deployed environment.

## iOS Wrapping Notes

See `docs/CAPACITOR_IOS_PLAN.md`.

Before App Store submission:

- Test on a physical iPhone.
- Use an HTTPS API URL.
- Provide a privacy policy URL.
- Include reviewer notes from `docs/APP_STORE_REVIEW_NOTES.md`.
- Preserve simulation-only disclosures.

## Known Limitations

- Simulation only.
- No real trading.
- No financial advice.
- Public market data providers may be unavailable, delayed, inaccurate, or stale.
- User accounts are implemented for simulated data only; there is no KYC, payment, wallet, or real financial account integration.
- SQLite is not ideal for large multi-user production deployments.
- Production/iOS requires an HTTPS backend.
- A final privacy policy URL is required before App Store submission.

## Disclaimer

CryptoSim Pro is for cryptocurrency simulation and educational purposes only. No real trading, wallet, deposit, withdrawal, custody, brokerage, or financial advice is provided. Virtual trading results do not represent real-world performance.
