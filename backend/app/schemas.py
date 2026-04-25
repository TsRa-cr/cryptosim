from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


SYMBOLS = {
    "BTCUSDT": {"symbol": "BTCUSDT", "base": "BTC", "quote": "USDT", "name": "Bitcoin", "category": "Major", "coingecko_id": "bitcoin"},
    "ETHUSDT": {"symbol": "ETHUSDT", "base": "ETH", "quote": "USDT", "name": "Ethereum", "category": "Major", "coingecko_id": "ethereum"},
    "BNBUSDT": {"symbol": "BNBUSDT", "base": "BNB", "quote": "USDT", "name": "BNB", "category": "Major", "coingecko_id": "binancecoin"},
    "SOLUSDT": {"symbol": "SOLUSDT", "base": "SOL", "quote": "USDT", "name": "Solana", "category": "Layer 1", "coingecko_id": "solana"},
    "XRPUSDT": {"symbol": "XRPUSDT", "base": "XRP", "quote": "USDT", "name": "XRP", "category": "Major", "coingecko_id": "ripple"},
    "ADAUSDT": {"symbol": "ADAUSDT", "base": "ADA", "quote": "USDT", "name": "Cardano", "category": "Layer 1", "coingecko_id": "cardano"},
    "DOGEUSDT": {"symbol": "DOGEUSDT", "base": "DOGE", "quote": "USDT", "name": "Dogecoin", "category": "Meme", "coingecko_id": "dogecoin"},
    "AVAXUSDT": {"symbol": "AVAXUSDT", "base": "AVAX", "quote": "USDT", "name": "Avalanche", "category": "Layer 1", "coingecko_id": "avalanche-2"},
    "TRXUSDT": {"symbol": "TRXUSDT", "base": "TRX", "quote": "USDT", "name": "TRON", "category": "Layer 1", "coingecko_id": "tron"},
    "DOTUSDT": {"symbol": "DOTUSDT", "base": "DOT", "quote": "USDT", "name": "Polkadot", "category": "Layer 1", "coingecko_id": "polkadot"},
    "LINKUSDT": {"symbol": "LINKUSDT", "base": "LINK", "quote": "USDT", "name": "Chainlink", "category": "Infrastructure", "coingecko_id": "chainlink"},
    "LTCUSDT": {"symbol": "LTCUSDT", "base": "LTC", "quote": "USDT", "name": "Litecoin", "category": "Major", "coingecko_id": "litecoin"},
    "BCHUSDT": {"symbol": "BCHUSDT", "base": "BCH", "quote": "USDT", "name": "Bitcoin Cash", "category": "Major", "coingecko_id": "bitcoin-cash"},
    "UNIUSDT": {"symbol": "UNIUSDT", "base": "UNI", "quote": "USDT", "name": "Uniswap", "category": "DeFi", "coingecko_id": "uniswap"},
    "ATOMUSDT": {"symbol": "ATOMUSDT", "base": "ATOM", "quote": "USDT", "name": "Cosmos", "category": "Layer 1", "coingecko_id": "cosmos"},
    "NEARUSDT": {"symbol": "NEARUSDT", "base": "NEAR", "quote": "USDT", "name": "NEAR Protocol", "category": "Layer 1", "coingecko_id": "near"},
    "APTUSDT": {"symbol": "APTUSDT", "base": "APT", "quote": "USDT", "name": "Aptos", "category": "Layer 1", "coingecko_id": "aptos"},
    "ARBUSDT": {"symbol": "ARBUSDT", "base": "ARB", "quote": "USDT", "name": "Arbitrum", "category": "Scaling", "coingecko_id": "arbitrum"},
    "OPUSDT": {"symbol": "OPUSDT", "base": "OP", "quote": "USDT", "name": "Optimism", "category": "Scaling", "coingecko_id": "optimism"},
    "POLUSDT": {"symbol": "POLUSDT", "base": "POL", "quote": "USDT", "name": "Polygon Ecosystem Token", "category": "Scaling", "coingecko_id": "polygon-ecosystem-token"},
    "ETCUSDT": {"symbol": "ETCUSDT", "base": "ETC", "quote": "USDT", "name": "Ethereum Classic", "category": "Layer 1", "coingecko_id": "ethereum-classic"},
    "FILUSDT": {"symbol": "FILUSDT", "base": "FIL", "quote": "USDT", "name": "Filecoin", "category": "Infrastructure", "coingecko_id": "filecoin"},
    "ICPUSDT": {"symbol": "ICPUSDT", "base": "ICP", "quote": "USDT", "name": "Internet Computer", "category": "Infrastructure", "coingecko_id": "internet-computer"},
    "INJUSDT": {"symbol": "INJUSDT", "base": "INJ", "quote": "USDT", "name": "Injective", "category": "DeFi", "coingecko_id": "injective-protocol"},
    "SUIUSDT": {"symbol": "SUIUSDT", "base": "SUI", "quote": "USDT", "name": "Sui", "category": "Layer 1", "coingecko_id": "sui"},
    "SEIUSDT": {"symbol": "SEIUSDT", "base": "SEI", "quote": "USDT", "name": "Sei", "category": "Layer 1", "coingecko_id": "sei-network"},
    "TIAUSDT": {"symbol": "TIAUSDT", "base": "TIA", "quote": "USDT", "name": "Celestia", "category": "Infrastructure", "coingecko_id": "celestia"},
    "AAVEUSDT": {"symbol": "AAVEUSDT", "base": "AAVE", "quote": "USDT", "name": "Aave", "category": "DeFi", "coingecko_id": "aave"},
    "MKRUSDT": {"symbol": "MKRUSDT", "base": "MKR", "quote": "USDT", "name": "Maker", "category": "DeFi", "coingecko_id": "maker"},
    "RUNEUSDT": {"symbol": "RUNEUSDT", "base": "RUNE", "quote": "USDT", "name": "THORChain", "category": "DeFi", "coingecko_id": "thorchain"},
    "FETUSDT": {"symbol": "FETUSDT", "base": "FET", "quote": "USDT", "name": "Fetch.ai", "category": "AI", "coingecko_id": "fetch-ai"},
    "RENDERUSDT": {"symbol": "RENDERUSDT", "base": "RENDER", "quote": "USDT", "name": "Render", "category": "AI", "coingecko_id": "render-token"},
    "WLDUSDT": {"symbol": "WLDUSDT", "base": "WLD", "quote": "USDT", "name": "Worldcoin", "category": "AI", "coingecko_id": "worldcoin-wld"},
    "PEPEUSDT": {"symbol": "PEPEUSDT", "base": "PEPE", "quote": "USDT", "name": "Pepe", "category": "Meme", "coingecko_id": "pepe"},
    "SHIBUSDT": {"symbol": "SHIBUSDT", "base": "SHIB", "quote": "USDT", "name": "Shiba Inu", "category": "Meme", "coingecko_id": "shiba-inu"},
    "FLOKIUSDT": {"symbol": "FLOKIUSDT", "base": "FLOKI", "quote": "USDT", "name": "FLOKI", "category": "Meme", "coingecko_id": "floki"},
    "ORDIUSDT": {"symbol": "ORDIUSDT", "base": "ORDI", "quote": "USDT", "name": "ORDI", "category": "Infrastructure", "coingecko_id": "ordinals"},
    "STXUSDT": {"symbol": "STXUSDT", "base": "STX", "quote": "USDT", "name": "Stacks", "category": "Infrastructure", "coingecko_id": "blockstack"},
    "HBARUSDT": {"symbol": "HBARUSDT", "base": "HBAR", "quote": "USDT", "name": "Hedera", "category": "Infrastructure", "coingecko_id": "hedera-hashgraph"},
    "ALGOUSDT": {"symbol": "ALGOUSDT", "base": "ALGO", "quote": "USDT", "name": "Algorand", "category": "Layer 1", "coingecko_id": "algorand"},
}

TRADE_REASONS = {
    "FOMO",
    "Dip Buy",
    "Technical Signal",
    "Take Profit",
    "Stop Loss",
    "Emotional Trade",
    "Practice",
}

LeaderboardMode = Literal["pro", "sprint_7d", "accuracy", "meme", "high_risk"]


def normalize_symbol(symbol: str) -> str:
    cleaned = symbol.strip().upper()
    if cleaned in SYMBOLS:
        return cleaned
    with_quote = f"{cleaned}USDT"
    if with_quote in SYMBOLS:
        return with_quote
    raise ValueError("Unsupported symbol")


class SymbolInfo(BaseModel):
    symbol: str
    base: str
    quote: str
    name: str
    category: str


class PriceResponse(BaseModel):
    symbol: str
    price: float
    change24h: float | None = None
    volume24h: float | None = None
    fetched_at: datetime
    last_updated: datetime
    cached: bool
    source: str
    is_stale: bool


class Kline(BaseModel):
    time: int
    open: float
    high: float
    low: float
    close: float
    volume: float


class AccountResponse(BaseModel):
    cash_usdt: float
    total_portfolio_value: float
    daily_pnl: float
    realized_pnl: float
    unrealized_pnl: float
    open_positions: int
    disclosure: str


class PositionResponse(BaseModel):
    symbol: str
    name: str
    category: str
    amount: float
    avg_price: float
    current_price: float
    market_value: float
    unrealized_pnl: float
    roi_percent: float
    price_source: str
    price_updated_at: datetime | None


class PortfolioResponse(BaseModel):
    cash_usdt: float
    total_value: float
    positions: list[PositionResponse]


class BuyRequest(BaseModel):
    symbol: str
    usdt_amount: Decimal = Field(gt=Decimal("0"))
    reason: str

    @field_validator("symbol")
    @classmethod
    def validate_symbol(cls, value: str) -> str:
        return normalize_symbol(value)

    @field_validator("reason")
    @classmethod
    def validate_reason(cls, value: str) -> str:
        if value not in TRADE_REASONS and not value.startswith("Strategy:"):
            raise ValueError("Trade reason is required and must be a supported reason")
        return value


class SellRequest(BaseModel):
    symbol: str
    token_amount: Decimal = Field(gt=Decimal("0"))
    reason: str

    @field_validator("symbol")
    @classmethod
    def validate_symbol(cls, value: str) -> str:
        return normalize_symbol(value)

    @field_validator("reason")
    @classmethod
    def validate_reason(cls, value: str) -> str:
        if value not in TRADE_REASONS and not value.startswith("Strategy:"):
            raise ValueError("Trade reason is required and must be a supported reason")
        return value


class TradeResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    symbol: str
    side: Literal["BUY", "SELL"]
    price: float
    amount: float
    notional_usdt: float
    fee_usdt: float
    slippage_rate: float
    reason: str
    order_type: str = "MARKET"
    order_id: int | None = None
    realized_pnl: float
    created_at: datetime


class OrderCreateRequest(BaseModel):
    symbol: str
    side: Literal["BUY", "SELL"]
    type: Literal["MARKET", "LIMIT", "TAKE_PROFIT", "STOP_LOSS"]
    quantity: Decimal = Field(gt=Decimal("0"))
    limit_price: Decimal | None = None
    trigger_price: Decimal | None = None
    reason: str = "Practice"

    @field_validator("symbol")
    @classmethod
    def validate_symbol(cls, value: str) -> str:
        return normalize_symbol(value)

    @field_validator("reason")
    @classmethod
    def validate_reason(cls, value: str) -> str:
        if value in TRADE_REASONS or value.startswith("Strategy:"):
            return value
        raise ValueError("Trade reason is required and must be a supported reason")


class OrderResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    symbol: str
    side: Literal["BUY", "SELL"]
    type: Literal["MARKET", "LIMIT", "TAKE_PROFIT", "STOP_LOSS"]
    status: Literal["OPEN", "FILLED", "CANCELLED", "REJECTED"]
    quantity: float
    limit_price: float | None
    trigger_price: float | None
    filled_price: float | None
    fee: float
    slippage: float
    reason: str
    rejection_reason: str | None
    created_at: datetime
    filled_at: datetime | None
    cancelled_at: datetime | None


class ReasonPnl(BaseModel):
    reason: str
    trade_count: int
    pnl: float


class ReviewStats(BaseModel):
    total_trades: int
    win_rate: float
    realized_pnl: float
    worst_trade: TradeResponse | None
    best_trade: TradeResponse | None
    pnl_by_reason: list[ReasonPnl]
    worst_behavior: str | None
    best_behavior: str | None


class LeaderboardEntry(BaseModel):
    rank: int
    account_id: str | int | None
    display_name: str
    total_equity: float
    starting_balance: float
    total_return_pct: float
    return_7d_pct: float | None
    realized_pnl: float
    unrealized_pnl: float
    max_drawdown_pct: float
    win_rate_pct: float | None
    trade_count: int
    trade_count_7d: int | None
    profit_factor: float | None
    stability_score: float
    risk_score: float
    final_score: float
    mode_score: float
    risk_level: str
    badges: list[str]
    last_active_at: datetime | None


class LeaderboardMe(BaseModel):
    rank: int | None
    total_participants: int
    ahead_of_count: int
    ahead_of_pct: float
    gap_to_next_score: float | None
    gap_to_next_return_pct: float | None
    risk_level: str
    total_return_pct: float
    final_score: float


class LeaderboardResponse(BaseModel):
    mode: str
    title: str
    description: str
    warning: str | None
    updated_at: datetime
    starting_balance: float
    entries: list[LeaderboardEntry]
    me: LeaderboardMe | None


class StrategyInfo(BaseModel):
    id: str
    name: str
    description: str
    risk_level: str
    indicators: list[str]


class StrategySignal(BaseModel):
    strategy_id: str
    strategy_name: str
    symbol: str
    signal: Literal["BUY", "SELL", "HOLD"]
    confidence: float
    risk_level: str
    reason: str
    indicators: list[str]
    calculated_at: datetime
    executable: bool


class StrategyExecuteRequest(BaseModel):
    symbol: str
    usdt_amount: Decimal | None = None
    token_amount: Decimal | None = None

    @field_validator("symbol")
    @classmethod
    def validate_symbol(cls, value: str) -> str:
        return normalize_symbol(value)


class PerformanceStats(BaseModel):
    label: str
    total_equity: float
    return_pct: float
    realized_pnl: float
    unrealized_pnl: float
    win_rate: float
    max_drawdown: float
    trade_count: int
    best_trade: TradeResponse | None
    worst_trade: TradeResponse | None
    note: str | None = None


class PerformanceCompareResponse(BaseModel):
    manual: PerformanceStats
    strategy: PerformanceStats
    benchmark: PerformanceStats
    updated_at: datetime


class EquityCurvePoint(BaseModel):
    time: datetime
    total_equity: float
    source: str


class RegisterRequest(BaseModel):
    email: str
    password: str
    display_name: str | None = None
    username: str | None = None


class LoginRequest(BaseModel):
    email: str
    password: str


class RefreshRequest(BaseModel):
    refresh_token: str


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int
    user: "UserResponse"


class UserResponse(BaseModel):
    id: int
    email: str
    username: str | None
    display_name: str
    avatar_url: str | None
    preferred_language: str
    preferred_theme: str
    is_guest: bool = False
    created_at: datetime
    last_login_at: datetime | None


class UpdateProfileRequest(BaseModel):
    display_name: str | None = None
    username: str | None = None
    avatar_url: str | None = None
    preferred_language: Literal["en", "zh"] | None = None
    preferred_theme: Literal["dark", "light"] | None = None


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str


class DeleteAccountRequest(BaseModel):
    confirmation: str


TokenResponse.model_rebuild()
