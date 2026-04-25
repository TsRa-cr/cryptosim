"use client";

import Link from "next/link";
import { useState } from "react";
import { RefreshCcw } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { PageHeader } from "@/components/PageHeader";
import { SimulationStrip } from "@/components/SimulationStrip";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";

export default function SettingsPage() {
  const { user } = useAuth();
  const { theme, language, setTheme, setLanguage } = useSettings();
  const { t } = useI18n();
  const [resetConfirmation, setResetConfirmation] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function reset() {
    if (resetConfirmation !== "RESET") return;
    try {
      await api.reset();
      setMessage(t("auth", "saved"));
      setError(null);
      setResetConfirmation("");
    } catch (err) {
      setError(err instanceof Error ? err.message : t("dashboard", "resetFailed"));
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader title={t("settingsPage", "title")} subtitle={t("settingsPage", "subtitle")} />
      <SimulationStrip />
      {message ? <p className="rounded-md border border-mint/35 bg-mint/10 p-3 text-sm text-mint">{message}</p> : null}
      {error ? <p className="rounded-md border border-danger/35 bg-danger/10 p-3 text-sm text-danger">{error}</p> : null}

      <section className="rounded-md border border-line bg-panel p-4">
        <h2 className="text-lg font-semibold text-white">{t("auth", "account")}</h2>
        <p className="mt-2 text-sm text-slate-300">
          {user?.display_name ?? "CryptoSim Trader"} {user?.is_guest ? "· Guest" : ""}
        </p>
        <Link href="/account" className="mt-3 flex min-h-12 items-center justify-center rounded-md border border-line bg-panelSoft px-4 font-semibold text-white">
          {t("auth", "account")}
        </Link>
      </section>

      <section className="rounded-md border border-line bg-panel p-4">
        <h2 className="text-lg font-semibold text-white">{t("settings", "theme")}</h2>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button onClick={() => setTheme("dark")} className={`min-h-12 rounded-md border font-semibold ${theme === "dark" ? "border-mint bg-mint/15 text-mint" : "border-line bg-ink text-slate-300"}`}>{t("settings", "dark")}</button>
          <button onClick={() => setTheme("light")} className={`min-h-12 rounded-md border font-semibold ${theme === "light" ? "border-mint bg-mint/15 text-mint" : "border-line bg-ink text-slate-300"}`}>{t("settings", "light")}</button>
        </div>
      </section>

      <section className="rounded-md border border-line bg-panel p-4">
        <h2 className="text-lg font-semibold text-white">{t("settings", "language")}</h2>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button onClick={() => setLanguage("en")} className={`min-h-12 rounded-md border font-semibold ${language === "en" ? "border-mint bg-mint/15 text-mint" : "border-line bg-ink text-slate-300"}`}>English</button>
          <button onClick={() => setLanguage("zh")} className={`min-h-12 rounded-md border font-semibold ${language === "zh" ? "border-mint bg-mint/15 text-mint" : "border-line bg-ink text-slate-300"}`}>{t("settings", "chinese")}</button>
        </div>
      </section>

      <section className="rounded-md border border-line bg-panel p-4 text-sm leading-6 text-slate-300">
        <h2 className="text-lg font-semibold text-white">App Info</h2>
        <p className="mt-2">{t("settingsPage", "appInfo")}</p>
        <Link href="/legal" className="mt-3 inline-flex font-semibold text-mint">{t("settingsPage", "legal")}</Link>
      </section>

      <section className="rounded-md border border-danger/35 bg-danger/10 p-4">
        <h2 className="text-lg font-semibold text-danger">{t("settingsPage", "danger")}</h2>
        <p className="mt-2 text-sm leading-6 text-danger/90">{t("settingsPage", "resetHelp")}</p>
        <input
          value={resetConfirmation}
          onChange={(event) => setResetConfirmation(event.target.value)}
          placeholder="Type RESET"
          className="mt-4 h-12 w-full rounded-md border border-danger/35 bg-ink px-3 text-white outline-none focus:border-danger"
        />
        <button onClick={reset} disabled={resetConfirmation !== "RESET"} className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-md bg-danger px-4 font-semibold text-white disabled:opacity-60">
          <RefreshCcw size={18} aria-hidden="true" />
          {t("settingsPage", "reset")}
        </button>
      </section>
    </div>
  );
}
