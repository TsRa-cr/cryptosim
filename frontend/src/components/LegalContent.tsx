"use client";

import { PageHeader } from "@/components/PageHeader";
import { useI18n } from "@/lib/i18n";

export function LegalContent() {
  const { t, tArray } = useI18n();
  return (
    <div className="space-y-5">
      <PageHeader title={t("legal", "title")} subtitle={t("legal", "subtitle")} />
      <section className="rounded-md border border-amber/35 bg-amber/10 p-4 text-amber">
        <h2 className="text-lg font-semibold">{t("legal", "disclosureTitle")}</h2>
        <p className="mt-3 leading-6">{t("legal", "disclosure")}</p>
      </section>
      <section className="rounded-md border border-line bg-panel p-4 text-sm leading-6 text-slate-300">
        <h2 className="text-lg font-semibold text-white">{t("legal", "productBoundary")}</h2>
        <p className="mt-3">{t("legal", "productBoundaryBody")}</p>
        <div className="mt-4 space-y-2">
          {tArray("legal", "boundaries").map((item) => (
            <div key={item} className="rounded-md bg-ink px-3 py-2 font-semibold text-slate-200">
              {item}
            </div>
          ))}
        </div>
      </section>
      <section className="rounded-md border border-line bg-panel p-4 text-sm leading-6 text-slate-300">
        <h2 className="text-lg font-semibold text-white">{t("legal", "marketData")}</h2>
        <p className="mt-3">{t("legal", "marketDataBody")}</p>
      </section>
      <section className="rounded-md border border-line bg-panel p-4 text-sm leading-6 text-slate-300">
        <h2 className="text-lg font-semibold text-white">{t("legal", "riskNotice")}</h2>
        <p className="mt-3">{t("legal", "riskNoticeBody")}</p>
      </section>
    </div>
  );
}
