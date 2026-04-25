"use client";

import { useI18n } from "@/lib/i18n";

export function SimulationStrip() {
  const { t } = useI18n();
  return (
    <div className="rounded-md border border-line bg-panelSoft px-3 py-2 text-center text-xs font-semibold text-slate-300">
      {t("common", "simulation")}
    </div>
  );
}
