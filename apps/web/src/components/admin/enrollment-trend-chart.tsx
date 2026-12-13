export function EnrollmentTrendChart({
  points,
}: {
  points: { month: string; count: number }[];
}) {
  const max = Math.max(1, ...points.map((p) => p.count));

  return (
    <div className="flex h-48 items-end gap-3">
      {points.map((point) => {
        const height = `${Math.round((point.count / max) * 100)}%`;
        return (
          <div key={point.month} className="flex flex-1 flex-col items-center gap-2">
            <div className="flex h-36 w-full items-end justify-center">
              <div
                className="w-full max-w-12 rounded-t-md bg-gradient-to-t from-primary/80 to-secondary/70 transition-all"
                style={{ height }}
                title={`${point.count} enrollments`}
              />
            </div>
            <span className="text-xs text-muted-foreground">{point.month.slice(5)}</span>
          </div>
        );
      })}
    </div>
  );
}