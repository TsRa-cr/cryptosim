import type {
  Account,
  Kline,
  Order,
  OrderType,
  PerformanceCompare,
  Portfolio,
  PriceResponse,
  ReviewStats,
  StrategyInfo,
  StrategySignal,
  SymbolInfo,
  TokenResponse,
  Trade,
  TradeReason,
  User
} from "@/lib/types";
import { API_BASE_URLS } from "@/lib/config";
import { clearAuthTokens, getAccessToken, getRefreshToken, refreshAccessToken } from "@/lib/auth";

async function request<T>(path: string, init?: RequestInit, retry = true): Promise<T> {
  const token = getAccessToken();
  let response: Response | null = null;
  let networkError: unknown = null;
  for (const baseUrl of API_BASE_URLS) {
    try {
      response = await fetch(`${baseUrl}${path}`, {
        ...init,
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(init?.headers ?? {})
        },
        cache: "no-store"
      });
      if (response.status !== 404 || API_BASE_URLS.length === 1) break;
    } catch (error) {
      networkError = error;
      response = null;
    }
  }
  if (!response) {
    throw networkError instanceof Error ? networkError : new Error("Unable to reach API server");
  }
  if (response.status === 401 && retry) {
    const refreshed = await refreshAccessToken();
    if (refreshed) return request<T>(path, init, false);
    clearAuthTokens();
  }
  if (!response.ok) {
    let message = `Request failed with ${response.status}`;
    try {
      const payload = (await response.json()) as { detail?: string | Array<{ msg: string }> };
      if (typeof payload.detail === "string") message = payload.detail;
      if (Array.isArray(payload.detail)) message = payload.detail.map((item) => item.msg).join(", ");
    } catch {
      // Keep the HTTP fallback.
    }
    throw new Error(message);
  }
  return response.json() as Promise<T>;
}

export const api = {
  register: (payload: { email: string; password: string; display_name?: string; username?: string }) =>
    request<TokenResponse>("/api/auth/register", { method: "POST", body: JSON.stringify(payload) }),
  login: (payload: { email: string; password: string }) =>
    request<TokenResponse>("/api/auth/login", { method: "POST", body: JSON.stringify(payload) }),
  guest: () => request<TokenResponse>("/api/auth/guest", { method: "POST" }),
  refresh: (refreshToken: string) =>
    request<TokenResponse>("/api/auth/refresh", { method: "POST", body: JSON.stringify({ refresh_token: refreshToken }) }),
  logout: () => {
    const refreshToken = getRefreshToken();
    return refreshToken
      ? request<{ status: string }>("/api/auth/logout", { method: "POST", body: JSON.stringify({ refresh_token: refreshToken }) }, false)
      : Promise.resolve({ status: "ok" });
  },
  logoutAll: () => request<{ status: string }>("/api/auth/logout-all", { method: "POST" }),
  me: () => request<User>("/api/users/me"),
  updateMe: (payload: Partial<Pick<User, "username" | "display_name" | "avatar_url" | "preferred_language" | "preferred_theme">>) =>
    request<User>("/api/users/me", { method: "PATCH", body: JSON.stringify(payload) }),
  changePassword: (payload: { current_password: string; new_password: string }) =>
    request<{ status: string }>("/api/users/change-password", { method: "POST", body: JSON.stringify(payload) }),
  deleteMe: (confirmation: string) =>
    request<{ status: string }>("/api/users/me", { method: "DELETE", body: JSON.stringify({ confirmation }) }),
  symbols: () => request<SymbolInfo[]>("/api/market/symbols"),
  price: (symbol: string) => request<PriceResponse>(`/api/market/price/${symbol}`),
  prices: (symbols?: string[]) =>
    request<PriceResponse[]>(`/api/market/prices${symbols?.length ? `?symbols=${symbols.join(",")}` : ""}`),
  klines: (symbol: string, interval: string) =>
    request<Kline[]>(`/api/market/klines/${symbol}?interval=${interval}&limit=120`),
  account: () => request<Account>("/api/account"),
  portfolio: () => request<Portfolio>("/api/portfolio"),
  trades: () => request<Trade[]>("/api/trades?limit=250"),
  review: () => request<ReviewStats>("/api/review/stats"),
  buy: (symbol: string, usdtAmount: number, reason: TradeReason) =>
    request<Trade>("/api/trade/buy", {
      method: "POST",
      body: JSON.stringify({ symbol, usdt_amount: usdtAmount, reason })
    }),
  sell: (symbol: string, tokenAmount: number, reason: TradeReason) =>
    request<Trade>("/api/trade/sell", {
      method: "POST",
      body: JSON.stringify({ symbol, token_amount: tokenAmount, reason })
    }),
  orders: () => request<Order[]>("/api/orders"),
  openOrders: () => request<Order[]>("/api/orders/open"),
  orderHistory: () => request<Order[]>("/api/orders/history"),
  createOrder: (payload: {
    symbol: string;
    side: "BUY" | "SELL";
    type: OrderType;
    quantity: number;
    limit_price?: number | null;
    trigger_price?: number | null;
    reason: string;
  }) =>
    request<Order>("/api/orders", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  cancelOrder: (id: number) => request<Order>(`/api/orders/${id}/cancel`, { method: "POST" }),
  strategies: () => request<StrategyInfo[]>("/api/strategies"),
  strategySignal: (strategyId: string, symbol: string) =>
    request<StrategySignal>(`/api/strategies/${strategyId}/signal?symbol=${symbol}`),
  executeStrategy: (strategyId: string, symbol: string, usdtAmount = 1000) =>
    request<Trade>(`/api/strategies/${strategyId}/execute`, {
      method: "POST",
      body: JSON.stringify({ symbol, usdt_amount: usdtAmount })
    }),
  performanceCompare: () => request<PerformanceCompare>("/api/performance/compare"),
  reset: () => request<Account>("/api/account/reset", { method: "POST" })
};
