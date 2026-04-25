"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Search } from "lucide-react";
import { api } from "@/lib/api";
import type { Kline, Order, OrderType, Portfolio, PriceResponse, SymbolInfo, TradeReason } from "@/lib/types";
import { marketCategories, tradeReasons } from "@/lib/types";
import { marketPrice, money, quantity, timeOnly } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { ErrorBlock } from "@/components/ErrorBlock";
import { LoadingBlock } from "@/components/LoadingBlock";
import { PageHeader } from "@/components/PageHeader";
import { SimulationStrip } from "@/components/SimulationStrip";
import { TradeChart } from "@/components/TradeChart";
import { useAppStore } from "@/store/appStore";

const intervals = ["1m", "5m", "15m", "1h", "1d"];
const feeRate = 0.001;
const slippageRate = 0.0005;
const orderTypes: OrderType[] = ["MARKET", "LIMIT", "TAKE_PROFIT", "STOP_LOSS"];

function TradePageContent() {
  const params = useSearchParams();
  const selectedSymbol = useAppStore((state) => state.selectedSymbol);
  const setSelectedSymbol = useAppStore((state) => state.setSelectedSymbol);
  const bumpRefresh = useAppStore((state) => state.bumpRefresh);
  const [symbols, setSymbols] = useState<SymbolInfo[]>([]);
  const [symbol, setSymbol] = useState(params.get("symbol") ?? selectedSymbol);
  const [symbolSearch, setSymbolSearch] = useState("");
  const [category, setCategory] = useState<(typeof marketCategories)[number]>("All");
  const [interval, setIntervalValue] = useState("1m");
  const [price, setPrice] = useState<PriceResponse | null>(null);
  const [klines, setKlines] = useState<Kline[]>([]);
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const [openOrders, setOpenOrders] = useState<Order[]>([]);
  const [side, setSide] = useState<"BUY" | "SELL">("BUY");
  const [orderType, setOrderType] = useState<OrderType>("MARKET");
  const [amount, setAmount] = useState("");
  const [limitPrice, setLimitPrice] = useState("");
  const [triggerPrice, setTriggerPrice] = useState("");
  const [reason, setReason] = useState<TradeReason | "">("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const { t } = useI18n();

  const selectedMeta = symbols.find((item) => item.symbol === symbol);
  const holding = useMemo(() => portfolio?.positions.find((item) => item.symbol === symbol)?.amount ?? 0, [portfolio, symbol]);
  const numericAmount = Number(amount);
  const referenceOrderPrice = orderType === "LIMIT" ? Number(limitPrice) : Number(triggerPrice);

  const estimate = useMemo(() => {
    if (!price || !Number.isFinite(numericAmount) || numericAmount <= 0) return null;
    if (side === "BUY") {
      const executionPrice = price.price * (1 + slippageRate);
      const notional = numericAmount / (1 + feeRate);
      const fee = notional * feeRate;
      return { executionPrice, fee, receivedToken: notional / executionPrice, receivedUsdt: 0, notional };
    }
    const executionPrice = price.price * (1 - slippageRate);
    const notional = executionPrice * numericAmount;
    const fee = notional * feeRate;
    return { executionPrice, fee, receivedToken: 0, receivedUsdt: notional - fee, notional };
  }, [numericAmount, price, side]);

  const filteredSymbols = useMemo(() => {
    const query = symbolSearch.trim().toLowerCase();
    return symbols.filter((item) => {
      const matchesCategory = category === "All" || item.category === category;
      const matchesSearch =
        !query ||
        item.symbol.toLowerCase().includes(query) ||
        item.base.toLowerCase().includes(query) ||
        item.name.toLowerCase().includes(query);
      return matchesCategory && matchesSearch;
    });
  }, [category, symbolSearch, symbols]);

  async function loadBase() {
    try {
      const [symbolData, priceData, klineData, portfolioData, orderData] = await Promise.all([
        symbols.length ? Promise.resolve(symbols) : api.symbols(),
        api.prices([symbol]).then((items) => items[0]),
        api.klines(symbol, interval),
        api.portfolio(),
        api.openOrders()
      ]);
      if (!symbols.length) setSymbols(symbolData);
      setPrice(priceData);
      setKlines(klineData);
      setPortfolio(portfolioData);
      setOpenOrders(orderData);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : t("trade", "loadError"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const saved = window.localStorage.getItem("cryptosim.selectedSymbol");
    if (!params.get("symbol") && saved) setSymbol(saved);
  }, [params]);

  useEffect(() => {
    setSelectedSymbol(symbol);
    window.localStorage.setItem("cryptosim.selectedSymbol", symbol);
    setLoading(true);
    loadBase();
    const id = window.setInterval(loadBase, 3000);
    return () => window.clearInterval(id);
  }, [symbol, interval]);

  function validateBeforeConfirm() {
    setSuccess("");
    setError("");
    if (!reason) return setError(t("trade", "selectReasonError"));
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) return setError(t("trade", "amountError"));
    if ((side === "SELL" || orderType === "TAKE_PROFIT" || orderType === "STOP_LOSS") && numericAmount > holding) return setError(t("trade", "sellTooLarge"));
    if (orderType === "LIMIT" && (!Number.isFinite(Number(limitPrice)) || Number(limitPrice) <= 0)) return setError("Enter a valid limit price.");
    if ((orderType === "TAKE_PROFIT" || orderType === "STOP_LOSS") && (!Number.isFinite(Number(triggerPrice)) || Number(triggerPrice) <= 0)) return setError("Enter a valid trigger price.");
    if (orderType === "MARKET" && !estimate) return setError(t("trade", "estimateUnavailable"));
    setConfirmOpen(true);
  }

  async function submitTrade() {
    if (!reason) return;
    setSubmitting(true);
    try {
      if (orderType === "MARKET") {
        const trade = side === "BUY" ? await api.buy(symbol, numericAmount, reason) : await api.sell(symbol, numericAmount, reason);
        setSuccess(`${trade.side === "BUY" ? t("trade", "buyFilled") : t("trade", "sellFilled")} ${marketPrice(trade.price)}.`);
      } else {
        const orderReferencePrice = orderType === "LIMIT" ? Number(limitPrice) : Number(triggerPrice);
        const order = await api.createOrder({
          symbol,
          side,
          type: orderType,
          quantity: side === "BUY" ? numericAmount / orderReferencePrice : numericAmount,
          limit_price: orderType === "LIMIT" ? Number(limitPrice) : null,
          trigger_price: orderType === "TAKE_PROFIT" || orderType === "STOP_LOSS" ? Number(triggerPrice) : null,
          reason
        });
        setSuccess(`${order.type.replace("_", " ")} order ${order.status.toLowerCase()}.`);
      }
      setAmount("");
      setLimitPrice("");
      setTriggerPrice("");
      setConfirmOpen(false);
      bumpRefresh();
      await loadBase();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("trade", "tradeFailed"));
    } finally {
      setSubmitting(false);
    }
  }

  async function cancelOpenOrder(orderId: number) {
    try {
      await api.cancelOrder(orderId);
      await loadBase();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("trade", "tradeFailed"));
    }
  }

  const symbolOpenOrders = openOrders.filter((order) => order.symbol === symbol);

  return (
    <div className="space-y-5">
      <PageHeader title={t("trade", "title")} subtitle={t("trade", "subtitle")} />
      <SimulationStrip />
      {error ? <ErrorBlock message={error} /> : null}
      {success ? (
        <div className="flex items-center gap-2 rounded-md border border-mint/35 bg-mint/10 p-3 text-sm font-semibold text-mint">
          <CheckCircle2 size={18} aria-hidden="true" />
          {success}
        </div>
      ) : null}

      <section className="rounded-md border border-line bg-panel p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm text-slate-400">{t("trade", "selectedMarket")}</p>
            <h2 className="mt-1 text-2xl font-semibold text-white">{symbol}</h2>
            <p className="text-sm text-slate-400">{selectedMeta?.name ?? t("trade", "supportedMarket")}</p>
          </div>
          <div className="text-right">
            <p className="text-sm text-slate-400">{t("trade", "currentPrice")}</p>
            <p className="number-tabular mt-1 text-xl font-semibold text-white">{price ? marketPrice(price.price) : t("common", "loading")}</p>
            {price ? (
              <>
                <p className={price.change24h !== null && price.change24h >= 0 ? "mt-1 text-sm font-semibold text-mint" : "mt-1 text-sm font-semibold text-danger"}>
                  {price.change24h === null ? "—" : `${price.change24h >= 0 ? "+" : ""}${price.change24h.toFixed(2)}%`}
                </p>
                <p className="mt-1 text-xs text-slate-500">{price.source} · {timeOnly(price.last_updated)}</p>
              </>
            ) : null}
          </div>
        </div>

        <div className="mt-4 rounded-md border border-line bg-ink p-3">
          <label className="flex min-h-11 items-center gap-2 rounded-md border border-line bg-panel px-3 text-sm text-slate-300">
            <Search size={17} className="text-slate-500" aria-hidden="true" />
            <input value={symbolSearch} onChange={(event) => setSymbolSearch(event.target.value)} placeholder={t("trade", "searchMarkets")} className="w-full bg-transparent text-white outline-none placeholder:text-slate-500" />
          </label>
          <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
            {marketCategories.map((item) => (
              <button key={item} onClick={() => setCategory(item)} className={`min-h-9 shrink-0 rounded-md border px-3 text-xs font-semibold ${category === item ? "border-mint bg-mint/15 text-mint" : "border-line bg-panel text-slate-300"}`}>
                {item}
              </button>
            ))}
          </div>
          <div className="mt-3 grid max-h-44 grid-cols-2 gap-2 overflow-y-auto">
            {filteredSymbols.map((item) => (
              <button key={item.symbol} onClick={() => { setSymbol(item.symbol); setSymbolSearch(""); }} className={`min-h-12 rounded-md border px-3 text-left ${item.symbol === symbol ? "border-mint bg-mint/15 text-mint" : "border-line bg-panel text-slate-200"}`}>
                <span className="block font-semibold">{item.base}</span>
                <span className="block text-xs text-slate-500">{item.category}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {intervals.map((item) => (
          <button key={item} onClick={() => setIntervalValue(item)} className={`h-10 min-w-14 rounded-md border px-3 font-semibold ${interval === item ? "border-mint bg-mint/15 text-mint" : "border-line bg-panel text-slate-300"}`}>
            {item}
          </button>
        ))}
      </div>
      {loading && klines.length === 0 ? <LoadingBlock label={t("trade", "loadingChart")} /> : <TradeChart data={klines} />}

      <section className="rounded-md border border-line bg-panel p-4">
        <p className="mb-3 text-sm font-semibold text-slate-300">{t("trade", "virtualOrder")}</p>
        <div className="mb-3 grid grid-cols-2 gap-2">
          {orderTypes.map((item) => (
            <button key={item} onClick={() => { setOrderType(item); if (item === "TAKE_PROFIT" || item === "STOP_LOSS") setSide("SELL"); }} className={`min-h-10 rounded-md border px-2 text-xs font-semibold ${orderType === item ? "border-mint bg-mint/15 text-mint" : "border-line bg-ink text-slate-300"}`}>
              {item.replace("_", " ")}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2 rounded-md bg-ink p-1">
          {(["BUY", "SELL"] as const).map((item) => (
            <button key={item} onClick={() => setSide(item)} disabled={(orderType === "TAKE_PROFIT" || orderType === "STOP_LOSS") && item === "BUY"} className={`min-h-11 rounded-md font-semibold disabled:opacity-40 ${side === item ? (item === "BUY" ? "bg-mint text-ink" : "bg-danger text-white") : "text-slate-400"}`}>
              {item === "BUY" ? t("trade", "marketBuy") : t("trade", "marketSell")}
            </button>
          ))}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-md bg-ink p-3">
            <p className="text-slate-500">{t("trade", "virtualBalance")}</p>
            <p className="number-tabular mt-1 font-semibold text-white">{money(portfolio?.cash_usdt ?? 0)}</p>
          </div>
          <div className="rounded-md bg-ink p-3">
            <p className="text-slate-500">{t("trade", "holding")}</p>
            <p className="number-tabular mt-1 font-semibold text-white">{quantity(holding)}</p>
          </div>
        </div>

        <div className="mt-4 space-y-4">
          <label className="block text-sm text-slate-400">
            {side === "BUY" ? t("trade", "usdtAmount") : `${t("trade", "tokenAmount")} · ${t("trade", "holding")} ${quantity(holding)}`}
            <input inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder={side === "BUY" ? "1000" : "0.01"} className="mt-2 h-14 w-full rounded-md border border-line bg-ink px-3 text-lg font-semibold text-white outline-none focus:border-mint" />
          </label>
          {orderType === "LIMIT" ? (
            <label className="block text-sm text-slate-400">
              Limit price
              <input inputMode="decimal" value={limitPrice} onChange={(event) => setLimitPrice(event.target.value)} placeholder={price ? String(price.price) : "0"} className="mt-2 h-14 w-full rounded-md border border-line bg-ink px-3 text-lg font-semibold text-white outline-none focus:border-mint" />
            </label>
          ) : null}
          {orderType === "TAKE_PROFIT" || orderType === "STOP_LOSS" ? (
            <label className="block text-sm text-slate-400">
              Trigger price
              <input inputMode="decimal" value={triggerPrice} onChange={(event) => setTriggerPrice(event.target.value)} placeholder={price ? String(price.price) : "0"} className="mt-2 h-14 w-full rounded-md border border-line bg-ink px-3 text-lg font-semibold text-white outline-none focus:border-mint" />
            </label>
          ) : null}
          <label className="block text-sm text-slate-400">
            {t("trade", "requiredReason")}
            <select value={reason} onChange={(event) => setReason(event.target.value as TradeReason)} className="mt-2 h-14 w-full rounded-md border border-line bg-ink px-3 text-base font-semibold text-white outline-none focus:border-mint">
              <option value="">{t("trade", "selectReason")}</option>
              {tradeReasons.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
          <div className="rounded-md bg-ink p-3">
            <p className="text-slate-500">{t("trade", "estExecution")}</p>
            <p className="number-tabular mt-1 font-semibold text-white">
              {orderType !== "MARKET" && referenceOrderPrice > 0 ? marketPrice(referenceOrderPrice) : estimate ? marketPrice(estimate.executionPrice) : t("trade", "enterAmount")}
            </p>
          </div>
          <div className="rounded-md bg-ink p-3">
            <p className="text-slate-500">{t("trade", "estFee")}</p>
            <p className="number-tabular mt-1 font-semibold text-white">{estimate ? money(estimate.fee, 6) : "-"}</p>
          </div>
          <div className="rounded-md bg-ink p-3">
            <p className="text-slate-500">{t("trade", "slippage")}</p>
            <p className="number-tabular mt-1 font-semibold text-white">0.050%</p>
          </div>
          <div className="rounded-md bg-ink p-3">
            <p className="text-slate-500">{side === "BUY" ? t("trade", "estReceived") : t("trade", "estProceeds")}</p>
            <p className="number-tabular mt-1 font-semibold text-white">{estimate ? (side === "BUY" ? quantity(estimate.receivedToken) : money(estimate.receivedUsdt, 4)) : "-"}</p>
          </div>
        </div>

        <button onClick={validateBeforeConfirm} disabled={submitting} className={`mt-4 flex min-h-14 w-full items-center justify-center rounded-md px-4 text-lg font-semibold disabled:opacity-60 ${side === "BUY" ? "bg-mint text-ink" : "bg-danger text-white"}`}>
          {orderType === "MARKET" ? (side === "BUY" ? t("trade", "simulateBuy") : t("trade", "simulateSell")) : `Place ${orderType.replace("_", " ")} Order`}
        </button>
      </section>

      {confirmOpen ? (
        <section className="rounded-md border border-amber/40 bg-amber/10 p-4">
          <h2 className="text-lg font-semibold text-amber">{t("trade", "confirmTitle")}</h2>
          <div className="mt-3 space-y-2 text-sm text-slate-200">
            <p>Type: {orderType}</p>
            <p>{t("trade", "symbol")}: {symbol}</p>
            <p>{t("trade", "side")}: {side === "BUY" ? t("trade", "simulateBuy") : t("trade", "simulateSell")}</p>
            <p>{t("trade", "amount")}: {side === "BUY" ? money(numericAmount, 4) : quantity(numericAmount)}</p>
            {orderType !== "MARKET" ? <p>Order price: {marketPrice(referenceOrderPrice)}</p> : null}
            {estimate ? <p>{t("trade", "estimatedPrice")}: {marketPrice(estimate.executionPrice)}</p> : null}
            {estimate ? <p>{t("trade", "estimatedFee")}: {money(estimate.fee, 6)}</p> : null}
            <p>{t("trade", "slippage")}: 0.050%</p>
            <p>{t("trade", "reason")}: {reason}</p>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <button onClick={() => setConfirmOpen(false)} className="min-h-12 rounded-md border border-line bg-panel px-4 font-semibold text-slate-100">{t("common", "cancel")}</button>
            <button onClick={submitTrade} disabled={submitting} className="min-h-12 rounded-md bg-mint px-4 font-semibold text-ink disabled:opacity-60">{submitting ? t("common", "submitting") : t("common", "confirm")}</button>
          </div>
        </section>
      ) : null}

      <section className="rounded-md border border-line bg-panel p-4">
        <h2 className="text-lg font-semibold text-white">Open Orders</h2>
        <div className="mt-3 space-y-3">
          {symbolOpenOrders.length === 0 ? (
            <p className="text-sm text-slate-400">No open simulated orders for this market.</p>
          ) : (
            symbolOpenOrders.map((order) => (
              <div key={order.id} className="rounded-md border border-line bg-ink p-3 text-sm">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-white">{order.type.replace("_", " ")} · {order.side}</p>
                    <p className="text-slate-400">
                      Qty {quantity(order.quantity)} · {order.limit_price ? `Limit ${marketPrice(order.limit_price)}` : order.trigger_price ? `Trigger ${marketPrice(order.trigger_price)}` : "Market"}
                    </p>
                  </div>
                  <button onClick={() => cancelOpenOrder(order.id)} className="min-h-9 rounded-md border border-danger/35 px-3 font-semibold text-danger">Cancel</button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}

export default function TradePage() {
  const { t } = useI18n();
  return (
    <Suspense fallback={<LoadingBlock label={t("trade", "loadingScreen")} />}>
      <TradePageContent />
    </Suspense>
  );
}
