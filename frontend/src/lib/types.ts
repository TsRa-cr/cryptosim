export type SymbolInfo = {
  symbol: string;
  base: string;
  quote: string;
  name: string;
  category: MarketCategory;
};

export type PriceResponse = {
  symbol: string;
  price: number;
  change24h: number | null;
  volume24h: number | null;
  fetched_at: string;
  last_updated: string;
  cached: boolean;
  source: "Binance" | "Cache" | "CoinGecko" | string;
  is_stale: boolean;
};

export type Kline = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};

export type Account = {
  cash_usdt: number;
  total_portfolio_value: number;
  daily_pnl: number;
  realized_pnl: number;
  unrealized_pnl: number;
  open_positions: number;
  disclosure: string;
};

export type Position = {
  symbol: string;
  name: string;
  category: MarketCategory;
  amount: number;
  avg_price: number;
  current_price: number;
  market_value: number;
  unrealized_pnl: number;
  roi_percent: number;
  price_source: string;
  price_updated_at: string | null;
};

export type Portfolio = {
  cash_usdt: number;
  total_value: number;
  positions: Position[];
};

export type Trade = {
  id: number;
  symbol: string;
  side: "BUY" | "SELL";
  price: number;
  amount: number;
  notional_usdt: number;
  fee_usdt: number;
  slippage_rate: number;
  reason: TradeReason;
  order_type: OrderType;
  order_id: number | null;
  realized_pnl: number;
  created_at: string;
};

export type ReasonPnl = {
  reason: string;
  trade_count: number;
  pnl: number;
};

export type ReviewStats = {
  total_trades: number;
  win_rate: number;
  realized_pnl: number;
  worst_trade: Trade | null;
  best_trade: Trade | null;
  pnl_by_reason: ReasonPnl[];
  worst_behavior: string | null;
  best_behavior: string | null;
};

export const marketCategories = [
  "All",
  "Major",
  "Layer 1",
  "DeFi",
  "Meme",
  "AI",
  "Scaling",
  "Infrastructure"
] as const;

export type MarketCategory = Exclude<(typeof marketCategories)[number], "All">;

export const tradeReasons = [
  "FOMO",
  "Dip Buy",
  "Technical Signal",
  "Take Profit",
  "Stop Loss",
  "Emotional Trade",
  "Practice"
] as const;

export type TradeReason = (typeof tradeReasons)[number];

export type OrderType = "MARKET" | "LIMIT" | "TAKE_PROFIT" | "STOP_LOSS";
export type OrderStatus = "OPEN" | "FILLED" | "CANCELLED" | "REJECTED";

export type Order = {
  id: number;
  symbol: string;
  side: "BUY" | "SELL";
  type: OrderType;
  status: OrderStatus;
  quantity: number;
  limit_price: number | null;
  trigger_price: number | null;
  filled_price: number | null;
  fee: number;
  slippage: number;
  reason: string;
  rejection_reason: string | null;
  created_at: string;
  filled_at: string | null;
  cancelled_at: string | null;
};

export type StrategyInfo = {
  id: string;
  name: string;
  description: string;
  risk_level: string;
  indicators: string[];
};

export type StrategySignal = {
  strategy_id: string;
  strategy_name: string;
  symbol: string;
  signal: "BUY" | "SELL" | "HOLD";
  confidence: number;
  risk_level: string;
  reason: string;
  indicators: string[];
  calculated_at: string;
  executable: boolean;
};

export type PerformanceStats = {
  label: string;
  total_equity: number;
  return_pct: number;
  realized_pnl: number;
  unrealized_pnl: number;
  win_rate: number;
  max_drawdown: number;
  trade_count: number;
  best_trade: Trade | null;
  worst_trade: Trade | null;
  note: string | null;
};

export type PerformanceCompare = {
  manual: PerformanceStats;
  strategy: PerformanceStats;
  benchmark: PerformanceStats;
  updated_at: string;
};

export type User = {
  id: number;
  email: string;
  username: string | null;
  display_name: string;
  avatar_url: string | null;
  preferred_language: "en" | "zh";
  preferred_theme: "dark" | "light";
  is_guest: boolean;
  created_at: string;
  last_login_at: string | null;
};

export type TokenResponse = {
  access_token: string;
  refresh_token: string;
  token_type: "bearer";
  expires_in: number;
  user: User;
};
