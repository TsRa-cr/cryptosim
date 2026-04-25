export function LeaderboardSkeleton() {
  return (
    <div className="space-y-3">
      <div className="h-36 animate-pulse rounded-md border border-line bg-panel" />
      {Array.from({ length: 4 }).map((_, index) => (
        <div key={index} className="h-56 animate-pulse rounded-md border border-line bg-panel" />
      ))}
    </div>
  );
}
