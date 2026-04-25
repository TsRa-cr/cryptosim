"use client";

import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { useI18n } from "@/lib/i18n";

export function ComplianceBanner() {
  const { t } = useI18n();
  return (
    <div className="rounded-md border border-amber/35 bg-amber/10 p-3 text-sm text-amber">
      <div className="flex items-start gap-2">
        <ShieldAlert className="mt-0.5 shrink-0" size={18} aria-hidden="true" />
        <div className="space-y-1">
          <p className="font-semibold text-amber">{t("compliance", "title")}</p>
          <p className="leading-5 text-amber/90">
            {t("compliance", "body")}
          </p>
          <Link href="/legal" className="inline-flex font-semibold text-amber underline underline-offset-4">
            {t("compliance", "link")}
          </Link>
        </div>
      </div>
    </div>
  );
}
