"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { LeaderboardCard } from "@/components/LeaderboardCard";
import { LeaderboardSkeleton } from "@/components/LeaderboardSkeleton";
import { LeaderboardTabs } from "@/components/LeaderboardTabs";
import { MyRankCard } from "@/components/MyRankCard";
import { PageHeader } from "@/components/PageHeader";
import { SimulationStrip } from "@/components/SimulationStrip";
import { fetchLeaderboard, type LeaderboardMode, type LeaderboardResponse } from "@/lib/leaderboard";
import type { PerformanceCompare } from "@/lib/types";
import { money, percent, timeOnly } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { api } from "@/lib/api";

export default function LeaderboardPage() {
  const [mode, setMode] = useState<LeaderboardMode>("pro");
  const [data, setData] = useState<LeaderboardResponse | null>(null);
  const [performance, setPerformance] = useState<PerformanceCompare | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const { t } = useI18n();

  async function load(nextMode = mode) {
    setLoading(true);
    try {
      const [response, performanceData] = await Promise.all([fetchLeaderboard(nextMode), api.performanceCompare()]);
      setData(response);
      setPerformance(performanceData);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : t("leaderboard", "unavailable"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load(mode);
  }, [mode]);

  return (
    <div className="space-y-5">
      <PageHeader title={t("leaderboard", "title")} subtitle={t("leaderboard", "subtitle")} />
      <SimulationStrip />

      <section className="rounded-md border border-line bg-panel p-4 text-sm leading-6 text-slate-300">
        <h2 className="text-lg font-semibold text-white">{t("leaderboard", "introTitle")}</h2>
        <p className="mt-2">{t("leaderboard", "introBody")}</p>
      </section>

      <LeaderboardTabs active={mode} onChange={setMode} />

      {error ? (
        <section className="rounded-md border border-danger/40 bg-danger/10 p-4">
          <div className="flex items-center gap-2 text-danger">
            <AlertTriangle size={18} aria-hidden="true" />
            <p className="font-semibold">{t("leaderboard", "unavailable")}</p>
          </div>
          <p className="mt-2 text-sm text-danger/90">{error}</p>
          <button
            onClick={() => load()}
            className="mt-4 flex min-h-11 items-center justify-center gap-2 rounded-md bg-danger px-4 font-semibold text-white"
          >
            <RefreshCw size={17} aria-hidden="true" />
            {t("leaderboard", "retry")}
          </button>
        </section>
      ) : null}

      {loading ? (
        <LeaderboardSkeleton />
      ) : data ? (
        <>
          <MyRankCard me={data.me} />

          <section className="rounded-md border border-line bg-panel p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-white">{data.title}</h2>
                <p className="mt-2 text-sm leading-6 text-slate-300">{data.description}</p>
              </div>
              <p className="shrink-0 text-xs text-slate-500">{timeOnly(data.updated_at)}</p>
            </div>
            {data.warning ? (
              <div className="mt-3 rounded-md border border-amber/35 bg-amber/10 p-3 text-sm font-semibold text-amber">
                {data.warning}
              </div>
            ) : null}
          </section>

          <section className="space-y-3">
            {data.entries.length === 0 ? (
              <div className="rounded-md border border-line bg-panel p-5 text-sm leading-6 text-slate-300">
                {t("leaderboard", "empty")}
              </div>
            ) : (
              data.entries.map((entry) => (
                <LeaderboardCard
                  key={`${entry.account_id}-${entry.rank}`}
                  entry={entry}
                  isMe={entry.account_id === data.me?.rank || entry.display_name === "You"}
                />
              ))
            )}
          </section>

          <section className="rounded-md border border-line bg-panel p-4 text-xs leading-5 text-slate-400">
            {t("leaderboard", "footer")}
          </section>

          {performance ? (
            <section className="rounded-md border border-line bg-panel p-4">
              <h2 className="text-lg font-semibold text-white">Human vs Strategy Performance</h2>
              <div className="mt-3 space-y-3">
                {[performance.manual, performance.strategy, performance.benchmark].map((item) => (
                  <div key={item.label} className="rounded-md bg-ink p-3 text-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-white">{item.label}</p>
                        <p className="text-xs text-slate-500">{item.note}</p>
                      </div>
                      <p className={item.return_pct >= 0 ? "font-semibold text-mint" : "font-semibold text-danger"}>{percent(item.return_pct)}</p>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                      <p>{money(item.total_equity)}</p>
                      <p>{item.trade_count} trades</p>
                      <p>Win {item.win_rate.toFixed(1)}%</p>
                      <p>DD {item.max_drawdown.toFixed(1)}%</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          <div className="grid grid-cols-2 gap-3">
            <Link href="/history" className="min-h-11 rounded-md border border-line bg-panelSoft px-4 py-3 text-center text-sm font-semibold text-slate-100">
              {t("common", "history")}
            </Link>
            <Link href="/legal" className="min-h-11 rounded-md border border-line bg-panelSoft px-4 py-3 text-center text-sm font-semibold text-slate-100">
              {t("common", "legal")}
            </Link>
          </div>
        </>
      ) : null}
    </div>
  );
}
