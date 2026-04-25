"use client";

import type { LeaderboardMode } from "@/lib/leaderboard";
import { leaderboardModes } from "@/lib/leaderboard";
import { useI18n } from "@/lib/i18n";

const labelKeys: Record<LeaderboardMode, string> = {
  pro: "pro",
  sprint_7d: "sprint7d",
  accuracy: "accuracy",
  meme: "meme",
  high_risk: "highRisk"
};

export function LeaderboardTabs({
  active,
  onChange
}: {
  active: LeaderboardMode;
  onChange: (mode: LeaderboardMode) => void;
}) {
  const { t } = useI18n();
  return (
    <div className="flex gap-2 overflow-x-auto pb-1">
      {leaderboardModes.map((item) => (
        <button
          key={item.mode}
          onClick={() => onChange(item.mode)}
          className={`min-h-11 shrink-0 rounded-md border px-3 text-sm font-semibold ${
            active === item.mode ? "border-mint bg-mint/15 text-mint" : "border-line bg-panel text-slate-300"
          }`}
        >
          {t("leaderboard", labelKeys[item.mode])}
        </button>
      ))}
    </div>
  );
}
