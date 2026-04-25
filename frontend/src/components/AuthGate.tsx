"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { ShieldCheck } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { SimulationStrip } from "@/components/SimulationStrip";
import { getAccessToken, getRefreshToken } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";

const publicRoutes = ["/login", "/register", "/legal"];

function isPublicRoute(pathname: string) {
  return publicRoutes.some((route) => pathname === route || pathname.startsWith(`${route}/`));
}

export function AuthGate({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { user, loading, continueAsGuest, refreshUser } = useAuth();
  const { t } = useI18n();
  const hasStoredToken = Boolean(getAccessToken() || getRefreshToken());
  const [guestError, setGuestError] = useState<string | null>(null);

  useEffect(() => {
    if (!isPublicRoute(pathname) && !loading && !user && hasStoredToken) {
      void refreshUser();
    }
  }, [hasStoredToken, loading, pathname, refreshUser, user]);

  if (isPublicRoute(pathname)) return <>{children}</>;

  if (loading || (!user && hasStoredToken)) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <div className="rounded-md border border-line bg-panel p-5 text-sm text-slate-300">{t("common", "loading")}</div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="space-y-5 pt-4">
        <SimulationStrip />
        <section className="rounded-md border border-line bg-panel p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-md bg-mint/15 text-mint">
              <ShieldCheck size={22} aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-white">{t("auth", "welcomeTitle")}</h1>
              <p className="mt-1 text-sm text-slate-300">{t("auth", "welcomeSubtitle")}</p>
            </div>
          </div>
          <div className="mt-5 grid gap-3">
            <button
              onClick={() => {
                setGuestError(null);
                void continueAsGuest().catch((error) => {
                  setGuestError(error instanceof Error ? error.message : t("common", "errorGeneric"));
                });
              }}
              className="min-h-12 rounded-md bg-mint px-4 font-semibold text-[#06100d]"
            >
              {t("auth", "continueGuest")}
            </button>
            {guestError ? (
              <p className="rounded-md border border-danger/35 bg-danger/10 p-3 text-sm text-danger">
                {guestError === "Not Found"
                  ? "Auth API not found. Restart the backend so the new account endpoints are loaded."
                  : guestError}
              </p>
            ) : null}
            <Link href="/register" className="flex min-h-12 items-center justify-center rounded-md border border-line bg-panelSoft px-4 font-semibold text-white">
              {t("auth", "createAccount")}
            </Link>
            <Link href="/login" className="flex min-h-12 items-center justify-center rounded-md border border-line px-4 font-semibold text-slate-200">
              {t("auth", "signIn")}
            </Link>
          </div>
          <p className="mt-4 text-xs leading-5 text-slate-400">{t("auth", "guestNote")}</p>
        </section>
      </div>
    );
  }

  return <>{children}</>;
}
