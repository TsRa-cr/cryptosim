"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { api } from "@/lib/api";
import type { Order, Portfolio, Position } from "@/lib/types";
import { marketPrice, money, percent, quantity, signedMoney, timeOnly } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { ErrorBlock } from "@/components/ErrorBlock";
import { LoadingBlock } from "@/components/LoadingBlock";
import { PageHeader } from "@/components/PageHeader";
import { SimulationStrip } from "@/components/SimulationStrip";
import { StatCard } from "@/components/StatCard";

export default function PortfolioPage() {
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const [openOrders, setOpenOrders] = useState<Order[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const { t } = useI18n();

  async function load() {
    try {
      const [portfolioData, orderData] = await Promise.all([api.portfolio(), api.openOrders()]);
      setPortfolio(portfolioData);
      setOpenOrders(orderData);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : t("portfolio", "error"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    const id = window.setInterval(load, 10000);
    return () => window.clearInterval(id);
  }, []);

  const positions = useMemo(() => {
    const query = search.trim().toLowerCase();
    return (portfolio?.positions ?? [])
      .filter((position) => position.amount > 0)
      .filter(
        (position) =>
          !query ||
          position.symbol.toLowerCase().includes(query) ||
          position.name.toLowerCase().includes(query) ||
          position.category.toLowerCase().includes(query)
      );
  }, [portfolio, search]);

  const unrealized = positions.reduce((sum, position) => sum + position.unrealized_pnl, 0);

  async function createProtectiveOrder(position: Position, type: "TAKE_PROFIT" | "STOP_LOSS") {
    const value = window.prompt(type === "TAKE_PROFIT" ? "Take profit trigger price" : "Stop loss trigger price");
    const trigger = Number(value);
    if (!Number.isFinite(trigger) || trigger <= 0) return;
    try {
      await api.createOrder({
        symbol: position.symbol,
        side: "SELL",
        type,
        quantity: position.amount,
        trigger_price: trigger,
        reason: type === "TAKE_PROFIT" ? "Take Profit" : "Stop Loss"
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("portfolio", "error"));
    }
  }

  function riskState(symbol: string) {
    const related = openOrders.filter((order) => order.symbol === symbol);
    const hasTp = related.some((order) => order.type === "TAKE_PROFIT");
    const hasSl = related.some((order) => order.type === "STOP_LOSS");
    if (hasTp && hasSl) return "Take profit and stop loss set";
    if (hasTp) return "Take profit set";
    if (hasSl) return "Stop loss set";
    return "Unprotected";
  }

  return (
    <div className="space-y-5">
      <PageHeader title={t("portfolio", "title")} subtitle={t("portfolio", "subtitle")} />
      <SimulationStrip />
      {error ? <ErrorBlock message={error} /> : null}
      {loading && !portfolio ? (
        <LoadingBlock label={t("portfolio", "loading")} />
      ) : portfolio ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            <StatCard label={t("portfolio", "totalValue")} value={money(portfolio.total_value)} />
            <StatCard label={t("portfolio", "virtualCash")} value={money(portfolio.cash_usdt)} />
            <StatCard label={t("portfolio", "positions")} value={String(positions.length)} />
            <StatCard label={t("portfolio", "unrealizedPnl")} value={signedMoney(unrealized)} tone={unrealized >= 0 ? "positive" : "negative"} />
          </div>

          <label className="flex min-h-12 items-center gap-2 rounded-md border border-line bg-panel px-3 text-sm text-slate-300">
            <Search size={18} className="text-slate-500" aria-hidden="true" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t("portfolio", "searchPlaceholder")}
              className="w-full bg-transparent text-base text-white outline-none placeholder:text-slate-500"
            />
          </label>

          <section className="space-y-3">
            {positions.length === 0 ? (
              <div className="rounded-md border border-line bg-panel p-5 text-sm text-slate-400">
                {t("portfolio", "empty")} <Link href="/trade" className="font-semibold text-mint">{t("portfolio", "startPractice")}</Link>
              </div>
            ) : (
              positions.map((position) => (
                <article key={position.symbol} className="rounded-md border border-line bg-panel p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-xl font-semibold text-white">{position.symbol}</h2>
                        <span className="rounded bg-panelSoft px-2 py-1 text-xs font-semibold text-slate-300">{position.category}</span>
                      </div>
                      <p className="mt-1 text-sm text-slate-400">{position.name}</p>
                      <p className="text-sm text-slate-400">{t("portfolio", "amount")} {quantity(position.amount)}</p>
                      <p className="mt-1 text-xs font-semibold text-amber">{riskState(position.symbol)}</p>
                    </div>
                    <div className="text-right">
                      <p className="number-tabular font-semibold text-white">{money(position.market_value)}</p>
                      <p className={position.unrealized_pnl >= 0 ? "text-sm text-mint" : "text-sm text-danger"}>
                        {signedMoney(position.unrealized_pnl)}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
                    <div className="rounded-md bg-ink p-3">
                      <p className="text-slate-500">{t("portfolio", "averageCost")}</p>
                      <p className="number-tabular mt-1 font-semibold text-slate-100">{marketPrice(position.avg_price)}</p>
                    </div>
                    <div className="rounded-md bg-ink p-3">
                      <p className="text-slate-500">{t("portfolio", "currentPrice")}</p>
                      <p className="number-tabular mt-1 font-semibold text-slate-100">{marketPrice(position.current_price)}</p>
                    </div>
                    <div className="rounded-md bg-ink p-3">
                      <p className="text-slate-500">{t("portfolio", "roi")}</p>
                      <p className={position.roi_percent >= 0 ? "number-tabular mt-1 font-semibold text-mint" : "number-tabular mt-1 font-semibold text-danger"}>
                        {percent(position.roi_percent)}
                      </p>
                    </div>
                    <div className="rounded-md bg-ink p-3">
                      <p className="text-slate-500">{t("portfolio", "priceSource")}</p>
                      <p className="mt-1 font-semibold text-slate-100">
                        {position.price_source}
                        {position.price_updated_at ? ` · ${timeOnly(position.price_updated_at)}` : ""}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <button onClick={() => createProtectiveOrder(position, "TAKE_PROFIT")} className="min-h-10 rounded-md border border-mint/35 px-3 text-sm font-semibold text-mint">
                      Set Take Profit
                    </button>
                    <button onClick={() => createProtectiveOrder(position, "STOP_LOSS")} className="min-h-10 rounded-md border border-danger/35 px-3 text-sm font-semibold text-danger">
                      Set Stop Loss
                    </button>
                  </div>
                  {openOrders.filter((order) => order.symbol === position.symbol).length ? (
                    <div className="mt-3 rounded-md bg-ink p-3 text-xs text-slate-400">
                      {openOrders.filter((order) => order.symbol === position.symbol).map((order) => (
                        <p key={order.id}>{order.type.replace("_", " ")} · {order.trigger_price ? marketPrice(order.trigger_price) : order.limit_price ? marketPrice(order.limit_price) : "Market"}</p>
                      ))}
                    </div>
                  ) : null}
                </article>
              ))
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
