"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AlertTriangle, TrendingUp, Trophy } from "lucide-react";
import { api } from "@/lib/api";
import type { Account, ReviewStats } from "@/lib/types";
import { money, shortDate, signedMoney } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { ErrorBlock } from "@/components/ErrorBlock";
import { LoadingBlock } from "@/components/LoadingBlock";
import { PageHeader } from "@/components/PageHeader";
import { SimulationStrip } from "@/components/SimulationStrip";
import { StatCard } from "@/components/StatCard";

export default function ReviewPage() {
  const [stats, setStats] = useState<ReviewStats | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const { t } = useI18n();

  async function load() {
    try {
      const [reviewData, accountData] = await Promise.all([api.review(), api.account()]);
      setStats(reviewData);
      setAccount(accountData);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : t("review", "error"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="space-y-5">
      <PageHeader title={t("review", "title")} subtitle={t("review", "subtitle")} />
      <SimulationStrip />
      {error ? <ErrorBlock message={error} /> : null}
      {loading || !stats || !account ? (
        <LoadingBlock label={t("review", "loading")} />
      ) : stats.total_trades === 0 ? (
        <section className="rounded-md border border-line bg-panel p-5 text-sm leading-6 text-slate-300">
          <h2 className="text-lg font-semibold text-white">{t("review", "emptyTitle")}</h2>
          <p className="mt-2">{t("review", "emptyBody")}</p>
          <Link href="/trade" className="mt-4 block min-h-12 rounded-md bg-mint px-4 py-3 text-center font-semibold text-ink">
            {t("review", "startTrade")}
          </Link>
        </section>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <StatCard label={t("review", "totalTrades")} value={String(stats.total_trades)} icon={<Trophy size={18} />} />
            <StatCard label={t("review", "winRate")} value={`${stats.win_rate.toFixed(1)}%`} tone={stats.win_rate >= 50 ? "positive" : "warning"} />
            <StatCard label={t("review", "realizedPnl")} value={signedMoney(stats.realized_pnl)} tone={stats.realized_pnl >= 0 ? "positive" : "negative"} />
            <StatCard label={t("review", "unrealizedPnl")} value={signedMoney(account.unrealized_pnl)} tone={account.unrealized_pnl >= 0 ? "positive" : "negative"} />
          </div>

          <section className="rounded-md border border-line bg-panel p-4 text-sm leading-6 text-slate-300">
            <h2 className="text-lg font-semibold text-white">{t("review", "learningSummary")}</h2>
            <p className="mt-2">
              {t("review", "summaryPrefix")} {stats.total_trades} {t("review", "tradeWord")} {t("review", "with")} {money(stats.realized_pnl)} {t("review", "realizedPnl")}. {t("review", "summarySuffix")}
            </p>
          </section>

          <section className="grid grid-cols-1 gap-3">
            <article className="rounded-md border border-line bg-panel p-4">
              <div className="flex items-center gap-2">
                <TrendingUp size={18} className="text-mint" aria-hidden="true" />
                <h2 className="text-lg font-semibold">{t("review", "bestTrade")}</h2>
              </div>
              {stats.best_trade ? (
                <div className="mt-3 flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-white">{stats.best_trade.side} {stats.best_trade.symbol}</p>
                    <p className="text-xs text-slate-400">{shortDate(stats.best_trade.created_at)} · {stats.best_trade.reason}</p>
                  </div>
                  <p className="number-tabular font-semibold text-mint">{signedMoney(stats.best_trade.realized_pnl)}</p>
                </div>
              ) : (
                <p className="mt-3 text-sm text-slate-400">{t("review", "closeForStats")}</p>
              )}
            </article>

            <article className="rounded-md border border-line bg-panel p-4">
              <div className="flex items-center gap-2">
                <AlertTriangle size={18} className="text-amber" aria-hidden="true" />
                <h2 className="text-lg font-semibold">{t("review", "worstTrade")}</h2>
              </div>
              {stats.worst_trade ? (
                <div className="mt-3 flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-white">{stats.worst_trade.side} {stats.worst_trade.symbol}</p>
                    <p className="text-xs text-slate-400">{shortDate(stats.worst_trade.created_at)} · {stats.worst_trade.reason}</p>
                  </div>
                  <p className="number-tabular font-semibold text-danger">{signedMoney(stats.worst_trade.realized_pnl)}</p>
                </div>
              ) : (
                <p className="mt-3 text-sm text-slate-400">{t("review", "noClosed")}</p>
              )}
            </article>
          </section>

          <section className="rounded-md border border-line bg-panel p-4">
            <h2 className="text-lg font-semibold">{t("review", "behaviorPatterns")}</h2>
            <p className="mt-2 text-sm leading-6 text-slate-300">
              {stats.best_behavior ? `${stats.best_behavior} ${t("review", "bestBehaviorPattern")}` : t("review", "noProfitablePattern")}{" "}
              {stats.worst_behavior ? `${stats.worst_behavior} ${t("review", "worstBehaviorPattern")}` : t("review", "noHarmfulPattern")}
            </p>
          </section>

          <section className="rounded-md border border-line bg-panel p-4">
            <h2 className="text-lg font-semibold">{t("review", "pnlByReason")}</h2>
            <div className="mt-3 space-y-3">
              {stats.pnl_by_reason.map((item) => (
                <div key={item.reason} className="border-t border-line pt-3">
                  <div className="flex items-center justify-between gap-3">
                    <p className="font-semibold text-white">{item.reason}</p>
                    <p className={item.pnl >= 0 ? "number-tabular font-semibold text-mint" : "number-tabular font-semibold text-danger"}>
                      {signedMoney(item.pnl)}
                    </p>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">{item.trade_count} {t("review", "tradeWord")}</p>
                </div>
              ))}
            </div>
          </section>

          <Link href="/history" className="block min-h-12 rounded-md border border-line bg-panelSoft px-4 py-3 text-center font-semibold text-slate-100">
            {t("review", "viewHistory")}
          </Link>
        </>
      )}
    </div>
  );
}
