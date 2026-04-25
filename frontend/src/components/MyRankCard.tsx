import type { LeaderboardMe } from "@/lib/leaderboard";
import { percent } from "@/lib/format";
import { useI18n } from "@/lib/i18n";

export function MyRankCard({ me }: { me: LeaderboardMe | null }) {
  const { t } = useI18n();
  if (!me) {
    return (
      <section className="rounded-md border border-line bg-panel p-4 text-sm text-slate-400">
        {t("leaderboard", "rankingUnavailable")}
      </section>
    );
  }

  const ranked = me.rank !== null;
  return (
    <section className="rounded-md border border-mint/30 bg-mint/10 p-4">
      <p className="text-sm font-semibold text-mint">{t("leaderboard", "myRanking")}</p>
      <h2 className="mt-2 text-2xl font-semibold text-white">
        {ranked ? `#${me.rank} ${t("leaderboard", "of")} ${me.total_participants}` : t("leaderboard", "notRanked")}
      </h2>
      <div className="mt-3 space-y-2 text-sm leading-5 text-slate-300">
        {ranked ? (
          <>
            <p>{t("leaderboard", "aheadOf")} {me.ahead_of_count} {t("leaderboard", "simulatedTraders")}.</p>
            <p>{t("leaderboard", "aheadOf")} {me.ahead_of_pct.toFixed(1)}% {t("leaderboard", "rankedParticipants")}.</p>
          </>
        ) : (
          <p>{t("leaderboard", "qualifyingTrades")}</p>
        )}
        <p>
          {t("leaderboard", "gap")}:{" "}
          {me.gap_to_next_return_pct === null && me.gap_to_next_score === null
            ? "—"
            : `+${(me.gap_to_next_return_pct ?? 0).toFixed(2)}% ${t("leaderboard", "returnOr")} +${(me.gap_to_next_score ?? 0).toFixed(1)} ${t("leaderboard", "scoreUnit")}`}
        </p>
        <p>{t("leaderboard", "currentReturn")}: {percent(me.total_return_pct)}</p>
        <p>{t("leaderboard", "currentScore")}: {me.final_score.toFixed(1)}</p>
        <p className="font-semibold text-white">{t("leaderboard", "riskLevel")}: {me.risk_level}</p>
      </div>
    </section>
  );
}
