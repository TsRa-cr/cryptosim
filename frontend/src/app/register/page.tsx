"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { PageHeader } from "@/components/PageHeader";
import { SimulationStrip } from "@/components/SimulationStrip";
import { useI18n } from "@/lib/i18n";

export default function RegisterPage() {
  const router = useRouter();
  const { register } = useAuth();
  const { t } = useI18n();
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await register(email, password, displayName);
      router.replace("/");
    } catch (err) {
      const message = err instanceof Error ? err.message : t("auth", "networkError");
      setError(message === "Not Found" ? "Auth API not found. Restart the backend so the new account endpoints are loaded." : message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader title={t("auth", "registerTitle")} subtitle={t("auth", "registerSubtitle")} />
      <SimulationStrip />
      <form onSubmit={submit} className="space-y-4 rounded-md border border-line bg-panel p-4">
        <label className="block text-sm font-semibold text-slate-300">
          {t("auth", "displayName")}
          <input
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            className="mt-2 h-12 w-full rounded-md border border-line bg-ink px-3 text-white outline-none focus:border-mint"
          />
        </label>
        <label className="block text-sm font-semibold text-slate-300">
          {t("auth", "email")}
          <input
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="mt-2 h-12 w-full rounded-md border border-line bg-ink px-3 text-white outline-none focus:border-mint"
          />
        </label>
        <label className="block text-sm font-semibold text-slate-300">
          {t("auth", "password")}
          <input
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="mt-2 h-12 w-full rounded-md border border-line bg-ink px-3 text-white outline-none focus:border-mint"
          />
        </label>
        {error ? <p className="rounded-md border border-danger/35 bg-danger/10 p-3 text-sm text-danger">{error}</p> : null}
        <button disabled={submitting} className="min-h-12 w-full rounded-md bg-mint px-4 font-semibold text-[#06100d] disabled:opacity-60">
          {submitting ? t("common", "submitting") : t("auth", "submitRegister")}
        </button>
      </form>
      <p className="text-center text-sm text-slate-400">
        {t("auth", "hasAccount")}{" "}
        <Link href="/login" className="font-semibold text-mint">
          {t("auth", "signIn")}
        </Link>
      </p>
    </div>
  );
}
