"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { PageHeader } from "@/components/PageHeader";
import { SimulationStrip } from "@/components/SimulationStrip";
import { api } from "@/lib/api";
import { clearAuthTokens } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";

export default function AccountPage() {
  const router = useRouter();
  const { user, refreshUser, logout, logoutAll } = useAuth();
  const { t } = useI18n();
  const [displayName, setDisplayName] = useState(user?.display_name ?? "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function saveProfile() {
    setSubmitting(true);
    setError(null);
    try {
      await api.updateMe({ display_name: displayName });
      await refreshUser();
      setMessage(t("auth", "saved"));
    } catch (err) {
      setError(err instanceof Error ? err.message : t("common", "errorGeneric"));
    } finally {
      setSubmitting(false);
    }
  }

  async function submitPassword() {
    setSubmitting(true);
    setError(null);
    try {
      await api.changePassword({ current_password: currentPassword, new_password: newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setMessage(t("auth", "saved"));
      await logout();
      router.push("/login");
    } catch (err) {
      setError(err instanceof Error ? err.message : t("common", "errorGeneric"));
    } finally {
      setSubmitting(false);
    }
  }

  async function deleteAccount() {
    setSubmitting(true);
    setError(null);
    try {
      await api.deleteMe(deleteConfirmation);
      clearAuthTokens();
      router.push("/login");
    } catch (err) {
      setError(err instanceof Error ? err.message : t("common", "errorGeneric"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader title={t("auth", "account")} subtitle={user?.is_guest ? t("auth", "continueGuest") : user?.email ?? ""} />
      <SimulationStrip />
      {message ? <p className="rounded-md border border-mint/35 bg-mint/10 p-3 text-sm text-mint">{message}</p> : null}
      {error ? <p className="rounded-md border border-danger/35 bg-danger/10 p-3 text-sm text-danger">{error}</p> : null}

      <section className="space-y-3 rounded-md border border-line bg-panel p-4">
        <h2 className="text-lg font-semibold text-white">{t("auth", "profile")}</h2>
        <label className="block text-sm font-semibold text-slate-300">
          {t("auth", "displayName")}
          <input value={displayName} onChange={(event) => setDisplayName(event.target.value)} className="mt-2 h-12 w-full rounded-md border border-line bg-ink px-3 text-white outline-none focus:border-mint" />
        </label>
        <button onClick={saveProfile} disabled={submitting} className="min-h-12 w-full rounded-md bg-mint px-4 font-semibold text-[#06100d] disabled:opacity-60">
          {t("auth", "saveProfile")}
        </button>
      </section>

      {!user?.is_guest ? (
        <section className="space-y-3 rounded-md border border-line bg-panel p-4">
          <h2 className="text-lg font-semibold text-white">{t("auth", "changePassword")}</h2>
          <input type="password" placeholder={t("auth", "currentPassword")} value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} className="h-12 w-full rounded-md border border-line bg-ink px-3 text-white outline-none focus:border-mint" />
          <input type="password" placeholder={t("auth", "newPassword")} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} className="h-12 w-full rounded-md border border-line bg-ink px-3 text-white outline-none focus:border-mint" />
          <button onClick={submitPassword} disabled={submitting || !currentPassword || !newPassword} className="min-h-12 w-full rounded-md border border-line bg-panelSoft px-4 font-semibold text-white disabled:opacity-60">
            {t("auth", "changePassword")}
          </button>
        </section>
      ) : null}

      <section className="space-y-3 rounded-md border border-line bg-panel p-4">
        <button onClick={() => void logout()} className="min-h-12 w-full rounded-md border border-line bg-panelSoft px-4 font-semibold text-white">
          {t("auth", "logout")}
        </button>
        <button onClick={() => void logoutAll()} className="min-h-12 w-full rounded-md border border-line px-4 font-semibold text-slate-200">
          {t("auth", "logoutAll")}
        </button>
      </section>

      <section className="space-y-3 rounded-md border border-danger/35 bg-danger/10 p-4">
        <h2 className="text-lg font-semibold text-danger">{t("auth", "deleteAccount")}</h2>
        <p className="text-sm leading-6 text-danger/90">{t("auth", "deleteHelp")}</p>
        <input value={deleteConfirmation} onChange={(event) => setDeleteConfirmation(event.target.value)} placeholder={t("auth", "deleteConfirmLabel")} className="h-12 w-full rounded-md border border-danger/35 bg-ink px-3 text-white outline-none focus:border-danger" />
        <button onClick={deleteAccount} disabled={submitting || deleteConfirmation !== "DELETE"} className="min-h-12 w-full rounded-md bg-danger px-4 font-semibold text-white disabled:opacity-60">
          {t("auth", "deleteAccount")}
        </button>
      </section>
    </div>
  );
}
