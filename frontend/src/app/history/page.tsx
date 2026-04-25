"use client";

import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import type { SymbolInfo, Trade, TradeReason } from "@/lib/types";
import { tradeReasons } from "@/lib/types";
import { marketPrice, money, quantity, shortDate, signedMoney } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { ErrorBlock } from "@/components/ErrorBlock";
import { LoadingBlock } from "@/components/LoadingBlock";
import { PageHeader } from "@/components/PageHeader";
import { SimulationStrip } from "@/components/SimulationStrip";

export default function HistoryPage() {
  const [trades, setTrades] = useState<Trade[]>([]);
  const [symbols, setSymbols] = useState<SymbolInfo[]>([]);
  const [symbolFilter, setSymbolFilter] = useState("All");
  const [sideFilter, setSideFilter] = useState<"All" | "BUY" | "SELL">("All");
  const [reasonFilter, setReasonFilter] = useState<"All" | TradeReason>("All");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const { t } = useI18n();

  async function load() {
    try {
      const [tradeData, symbolData] = await Promise.all([api.trades(), api.symbols()]);
      setTrades(tradeData);
      setSymbols(symbolData);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : t("history", "error"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const filteredTrades = useMemo(() => {
    return trades.filter((trade) => {
      const matchesSymbol = symbolFilter === "All" || trade.symbol === symbolFilter;
      const matchesSide = sideFilter === "All" || trade.side === sideFilter;
      const matchesReason = reasonFilter === "All" || trade.reason === reasonFilter;
      return matchesSymbol && matchesSide && matchesReason;
    });
  }, [reasonFilter, sideFilter, symbolFilter, trades]);

  return (
    <div className="space-y-5">
      <PageHeader title={t("history", "title")} subtitle={t("history", "subtitle")} />
      <SimulationStrip />
      {error ? <ErrorBlock message={error} /> : null}

      <section className="grid grid-cols-1 gap-3 rounded-md border border-line bg-panel p-3">
        <label className="text-sm text-slate-400">
          {t("history", "symbol")}
          <select value={symbolFilter} onChange={(event) => setSymbolFilter(event.target.value)} className="mt-2 h-11 w-full rounded-md border border-line bg-ink px-3 font-semibold text-white">
            <option value="All">{t("history", "allSymbols")}</option>
            {symbols.map((item) => (
              <option key={item.symbol} value={item.symbol}>
                {item.symbol}
              </option>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm text-slate-400">
            {t("history", "side")}
            <select value={sideFilter} onChange={(event) => setSideFilter(event.target.value as "All" | "BUY" | "SELL")} className="mt-2 h-11 w-full rounded-md border border-line bg-ink px-3 font-semibold text-white">
              <option value="All">{t("common", "all")}</option>
              <option value="BUY">{t("history", "buy")}</option>
              <option value="SELL">{t("history", "sell")}</option>
            </select>
          </label>
          <label className="text-sm text-slate-400">
            {t("history", "reason")}
            <select value={reasonFilter} onChange={(event) => setReasonFilter(event.target.value as "All" | TradeReason)} className="mt-2 h-11 w-full rounded-md border border-line bg-ink px-3 font-semibold text-white">
              <option value="All">{t("common", "all")}</option>
              {tradeReasons.map((reason) => (
                <option key={reason} value={reason}>
                  {reason}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      {loading ? (
        <LoadingBlock label={t("history", "loading")} />
      ) : (
        <section className="space-y-3">
          {filteredTrades.length === 0 ? (
            <div className="rounded-md border border-line bg-panel p-5 text-sm text-slate-400">
              {t("history", "empty")}
            </div>
          ) : (
            filteredTrades.map((trade) => (
              <article key={trade.id} className="rounded-md border border-line bg-panel p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className={trade.side === "BUY" ? "font-semibold text-mint" : "font-semibold text-danger"}>
                      {trade.side} {trade.symbol}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">{shortDate(trade.created_at)} · {trade.reason}</p>
                  </div>
                  <div className="text-right">
                    <p className="number-tabular font-semibold text-white">{marketPrice(trade.price)}</p>
                    <p className="text-xs text-slate-400">{trade.side === "BUY" ? t("history", "cost") : t("history", "proceeds")} {money(trade.notional_usdt)}</p>
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
                  <div className="rounded-md bg-ink p-3">
                    <p className="text-slate-500">{t("history", "amount")}</p>
                    <p className="number-tabular mt-1 text-slate-100">{quantity(trade.amount)}</p>
                  </div>
                  <div className="rounded-md bg-ink p-3">
                    <p className="text-slate-500">{t("history", "notional")}</p>
                    <p className="number-tabular mt-1 text-slate-100">{money(trade.notional_usdt)}</p>
                  </div>
                  <div className="rounded-md bg-ink p-3">
                    <p className="text-slate-500">{t("history", "fee")}</p>
                    <p className="number-tabular mt-1 text-slate-100">{money(trade.fee_usdt, 6)}</p>
                  </div>
                  <div className="rounded-md bg-ink p-3">
                    <p className="text-slate-500">{t("history", "slippage")}</p>
                    <p className="number-tabular mt-1 text-slate-100">{(trade.slippage_rate * 100).toFixed(3)}%</p>
                  </div>
                </div>
                <p className={trade.realized_pnl >= 0 ? "mt-3 text-sm font-semibold text-mint" : "mt-3 text-sm font-semibold text-danger"}>
                  {t("history", "realizedPnl")} {signedMoney(trade.realized_pnl)}
                </p>
              </article>
            ))
          )}
        </section>
      )}
    </div>
  );
}
