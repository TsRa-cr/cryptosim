"use client";

import { Languages, Moon, Sun } from "lucide-react";
import Link from "next/link";
import { useI18n } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";

export function AppSettingsBar() {
  const { theme, language, setTheme, setLanguage } = useSettings();
  const { t } = useI18n();
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line bg-panel px-3 py-2">
      <div className="flex items-center gap-2 text-xs font-semibold text-slate-400">
        <span>{t("settings", "theme")}</span>
        <div className="flex rounded-md border border-line bg-ink p-1">
          <button
            type="button"
            onClick={() => setTheme("dark")}
            className={`flex min-h-8 items-center gap-1 rounded px-2 ${theme === "dark" ? "bg-panelSoft text-mint" : "text-slate-400"}`}
            aria-pressed={theme === "dark"}
          >
            <Moon size={14} aria-hidden="true" />
            {t("settings", "dark")}
          </button>
          <button
            type="button"
            onClick={() => setTheme("light")}
            className={`flex min-h-8 items-center gap-1 rounded px-2 ${theme === "light" ? "bg-panelSoft text-mint" : "text-slate-400"}`}
            aria-pressed={theme === "light"}
          >
            <Sun size={14} aria-hidden="true" />
            {t("settings", "light")}
          </button>
        </div>
      </div>
      <div className="flex items-center gap-2 text-xs font-semibold text-slate-400">
        <Languages size={15} aria-hidden="true" />
        <span>{t("settings", "language")}</span>
        <div className="flex rounded-md border border-line bg-ink p-1">
          <button
            type="button"
            onClick={() => setLanguage("en")}
            className={`min-h-8 rounded px-2 ${language === "en" ? "bg-panelSoft text-mint" : "text-slate-400"}`}
            aria-pressed={language === "en"}
          >
            {t("settings", "english")}
          </button>
          <button
            type="button"
            onClick={() => setLanguage("zh")}
            className={`min-h-8 rounded px-2 ${language === "zh" ? "bg-panelSoft text-mint" : "text-slate-400"}`}
            aria-pressed={language === "zh"}
          >
            {t("settings", "chinese")}
          </button>
        </div>
      </div>
      <Link href="/settings" className="min-h-8 rounded-md border border-line bg-ink px-3 py-2 text-xs font-semibold text-slate-300">
        Settings
      </Link>
    </div>
  );
}
