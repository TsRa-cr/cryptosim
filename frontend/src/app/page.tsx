"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { BarChart3, LineChart, Wallet, WalletCards } from "lucide-react";
import { api } from "@/lib/api";
import type { Account, Portfolio, Trade } from "@/lib/types";
import { marketPrice, money, quantity, shortDate, signedMoney } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { ComplianceBanner } from "@/components/ComplianceBanner";
import { ErrorBlock } from "@/components/ErrorBlock";
import { LoadingBlock } from "@/components/LoadingBlock";
import { PageHeader } from "@/components/PageHeader";
import { SimulationStrip } from "@/components/SimulationStrip";
import { StatCard } from "@/components/StatCard";

export default function DashboardPage() {
  const [account, setAccount] = useState<Account | null>(null);
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const { t } = useI18n();

  async function load() {
    try {
      const [accountData, portfolioData, tradeData] = await Promise.all([api.account(), api.portfolio(), api.trades()]);
      setAccount(accountData);
      setPortfolio(portfolioData);
      setTrades(tradeData);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : t("dashboard", "error"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    const id = window.setInterval(load, 10000);
    return () => window.clearInterval(id);
  }, []);

  const todayTrades = useMemo(() => {
    const today = new Date().toDateString();
    return trades.filter((trade) => new Date(trade.created_at).toDateString() === today);
  }, [trades]);

  const topPositions = [...(portfolio?.positions ?? [])].sort((a, b) => b.market_value - a.market_value).slice(0, 3);

  return (
    <div className="space-y-5">
      <PageHeader title={t("dashboard", "title")} subtitle={t("dashboard", "subtitle")} />
      <SimulationStrip />
      <ComplianceBanner />
      {error ? <ErrorBlock message={error} /> : null}
      {loading && !account ? (
        <LoadingBlock label={t("dashboard", "loading")} />
      ) : account ? (
        <>
          <section className="rounded-md border border-line bg-panel p-5">
            <p className="text-sm font-semibold text-slate-400">{t("dashboard", "totalEquity")}</p>
            <p className="number-tabular mt-2 text-4xl font-semibold text-white">{money(account.total_portfolio_value)}</p>
            <p className="mt-2 text-sm text-slate-400">{t("common", "virtualOnly")}</p>
          </section>

          <div className="grid grid-cols-2 gap-3">
            <StatCard label={t("dashboard", "virtualCash")} value={money(account.cash_usdt)} icon={<Wallet size={18} />} />
            <StatCard label={t("dashboard", "openPositions")} value={String(account.open_positions)} icon={<WalletCards size={18} />} />
            <StatCard
              label={t("dashboard", "unrealizedPnl")}
              value={signedMoney(account.unrealized_pnl)}
              tone={account.unrealized_pnl >= 0 ? "positive" : "negative"}
            />
            <StatCard
              label={t("dashboard", "realizedPnl")}
              value={signedMoney(account.realized_pnl)}
              tone={account.realized_pnl >= 0 ? "positive" : "negative"}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            {[
              { href: "/trade", label: t("dashboard", "trade"), icon: LineChart },
              { href: "/markets", label: t("dashboard", "markets"), icon: BarChart3 },
              { href: "/portfolio", label: t("dashboard", "portfolio"), icon: WalletCards },
              { href: "/review", label: t("dashboard", "review"), icon: BarChart3 }
            ].map((item) => {
              const Icon = item.icon;
              return (
                <Link key={item.href} href={item.href} className="flex min-h-12 items-center justify-center gap-2 rounded-md bg-panelSoft px-4 font-semibold text-white">
                  <Icon size={18} aria-hidden="true" />
                  {item.label}
                </Link>
              );
            })}
          </div>

          <section className="rounded-md border border-line bg-panel p-4">
            <h2 className="text-lg font-semibold text-white">{t("dashboard", "todaysActivity")}</h2>
            <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-md bg-ink p-3">
                <p className="text-slate-500">{t("dashboard", "trades")}</p>
                <p className="number-tabular mt-1 text-xl font-semibold text-white">{todayTrades.length}</p>
              </div>
              <div className="rounded-md bg-ink p-3">
                <p className="text-slate-500">{t("dashboard", "dailyPnl")}</p>
                <p className={account.daily_pnl >= 0 ? "number-tabular mt-1 text-xl font-semibold text-mint" : "number-tabular mt-1 text-xl font-semibold text-danger"}>
                  {signedMoney(account.daily_pnl)}
                </p>
              </div>
            </div>
          </section>

          <section className="rounded-md border border-line bg-panel p-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">{t("dashboard", "topPositions")}</h2>
              <Link href="/portfolio" className="text-sm font-semibold text-mint">{t("dashboard", "portfolio")}</Link>
            </div>
            <div className="mt-3 space-y-3">
              {topPositions.length === 0 ? (
                <p className="text-sm text-slate-400">{t("dashboard", "noPositions")}</p>
              ) : (
                topPositions.map((position) => (
                  <div key={position.symbol} className="flex items-center justify-between gap-3 border-t border-line pt-3">
                    <div>
                      <p className="font-semibold text-white">{position.symbol}</p>
                      <p className="text-xs text-slate-400">{quantity(position.amount)} · {position.category}</p>
                    </div>
                    <div className="text-right">
                      <p className="number-tabular font-semibold text-white">{money(position.market_value)}</p>
                      <p className={position.unrealized_pnl >= 0 ? "text-xs text-mint" : "text-xs text-danger"}>{signedMoney(position.unrealized_pnl)}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="rounded-md border border-line bg-panel p-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">{t("dashboard", "recentTrades")}</h2>
              <Link href="/history" className="text-sm font-semibold text-mint">{t("common", "history")}</Link>
            </div>
            <div className="mt-3 space-y-3">
              {trades.length === 0 ? (
                <p className="text-sm text-slate-400">{t("dashboard", "noTrades")}</p>
              ) : (
                trades.slice(0, 4).map((trade) => (
                  <div key={trade.id} className="flex items-center justify-between gap-3 border-t border-line pt-3">
                    <div>
                      <p className="font-semibold text-white">{trade.side} {trade.symbol}</p>
                      <p className="text-xs text-slate-400">{shortDate(trade.created_at)} · {trade.reason}</p>
                    </div>
                    <p className="number-tabular text-sm text-slate-200">{marketPrice(trade.price)}</p>
                  </div>
                ))
              )}
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}
