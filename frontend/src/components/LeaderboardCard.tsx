import type { LeaderboardEntry } from "@/lib/leaderboard";
import { money, percent, shortDate } from "@/lib/format";
import { useI18n } from "@/lib/i18n";

function nullablePercent(value: number | null): string {
  return value === null ? "—" : percent(value);
}

function rankTone(rank: number): string {
  if (rank === 1) return "border-amber/50 bg-amber/10";
  if (rank === 2) return "border-slate-300/35 bg-slate-300/10";
  if (rank === 3) return "border-mint/35 bg-mint/10";
  return "border-line bg-panel";
}

export function LeaderboardCard({ entry, isMe }: { entry: LeaderboardEntry; isMe: boolean }) {
  const { t } = useI18n();
  return (
    <article className={`rounded-md border p-4 ${isMe ? "ring-1 ring-mint" : ""} ${rankTone(entry.rank)}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-md bg-ink text-lg font-semibold text-white">
              #{entry.rank}
            </span>
            <div>
              <h2 className="font-semibold text-white">{entry.display_name}{isMe ? " · You" : ""}</h2>
              <p className="text-xs text-slate-400">{t("leaderboard", "riskLevel")}: {entry.risk_level}</p>
            </div>
          </div>
        </div>
        <div className="text-right">
          <p className="number-tabular text-xl font-semibold text-white">{entry.mode_score.toFixed(1)}</p>
          <p className="text-xs text-slate-400">{t("leaderboard", "modeScore")}</p>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-md bg-ink p-3">
          <p className="text-slate-500">{t("leaderboard", "totalReturn")}</p>
          <p className={entry.total_return_pct >= 0 ? "number-tabular mt-1 font-semibold text-mint" : "number-tabular mt-1 font-semibold text-danger"}>
            {percent(entry.total_return_pct)}
          </p>
        </div>
        <div className="rounded-md bg-ink p-3">
          <p className="text-slate-500">{t("leaderboard", "return7d")}</p>
          <p className="number-tabular mt-1 font-semibold text-slate-100">{nullablePercent(entry.return_7d_pct)}</p>
        </div>
        <div className="rounded-md bg-ink p-3">
          <p className="text-slate-500">{t("leaderboard", "equity")}</p>
          <p className="number-tabular mt-1 font-semibold text-slate-100">{money(entry.total_equity)}</p>
        </div>
        <div className="rounded-md bg-ink p-3">
          <p className="text-slate-500">{t("leaderboard", "maxDrawdown")}</p>
          <p className="number-tabular mt-1 font-semibold text-slate-100">{entry.max_drawdown_pct.toFixed(2)}%</p>
        </div>
        <div className="rounded-md bg-ink p-3">
          <p className="text-slate-500">{t("leaderboard", "winRate")}</p>
          <p className="number-tabular mt-1 font-semibold text-slate-100">{nullablePercent(entry.win_rate_pct)}</p>
        </div>
        <div className="rounded-md bg-ink p-3">
          <p className="text-slate-500">{t("leaderboard", "trades")}</p>
          <p className="number-tabular mt-1 font-semibold text-slate-100">{entry.trade_count}</p>
        </div>
        <div className="rounded-md bg-ink p-3">
          <p className="text-slate-500">{t("leaderboard", "stability")}</p>
          <p className="number-tabular mt-1 font-semibold text-slate-100">{entry.stability_score.toFixed(1)}</p>
        </div>
        <div className="rounded-md bg-ink p-3">
          <p className="text-slate-500">{t("leaderboard", "proScore")}</p>
          <p className="number-tabular mt-1 font-semibold text-slate-100">{entry.final_score.toFixed(1)}</p>
        </div>
      </div>

      {entry.badges.length ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {entry.badges.map((badge) => (
            <span key={badge} className="rounded bg-panelSoft px-2 py-1 text-xs font-semibold text-slate-300">
              {badge}
            </span>
          ))}
        </div>
      ) : null}
      <p className="mt-3 text-xs text-slate-500">
        {t("leaderboard", "lastActive")}: {entry.last_active_at ? shortDate(entry.last_active_at) : "—"}
      </p>
    </article>
  );
}
