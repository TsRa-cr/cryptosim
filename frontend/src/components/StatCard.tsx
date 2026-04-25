import type { ReactNode } from "react";

export function StatCard({
  label,
  value,
  tone = "neutral",
  icon
}: {
  label: string;
  value: string;
  tone?: "neutral" | "positive" | "negative" | "warning";
  icon?: ReactNode;
}) {
  const toneClass =
    tone === "positive"
      ? "text-mint"
      : tone === "negative"
        ? "text-danger"
        : tone === "warning"
          ? "text-amber"
          : "text-white";
  return (
    <section className="rounded-md border border-line bg-panel p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-slate-400">{label}</p>
        <div className="text-slate-500">{icon}</div>
      </div>
      <p className={`number-tabular mt-3 text-2xl font-semibold ${toneClass}`}>{value}</p>
    </section>
  );
}
