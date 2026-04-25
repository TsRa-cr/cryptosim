export function LoadingBlock({ label = "Loading" }: { label?: string }) {
  return (
    <div className="rounded-md border border-line bg-panel p-5 text-center text-sm text-slate-400">
      {label}
    </div>
  );
}
