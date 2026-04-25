export function PageHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <header className="mb-5 pt-1">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-mint">CryptoSim Pro</p>
      <h1 className="mt-1 text-3xl font-semibold tracking-normal text-white">{title}</h1>
      {subtitle ? <p className="mt-2 text-sm leading-6 text-slate-400">{subtitle}</p> : null}
    </header>
  );
}
