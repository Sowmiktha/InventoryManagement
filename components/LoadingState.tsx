type Props = {
  label?: string;
  rows?: number;
};

export default function LoadingState({
  label = "Loading...",
  rows = 3,
}: Props) {
  return (
    <div className="loading-state" role="status" aria-live="polite">
      <p className="text-sm text-slate-500">{label}</p>
      <div className="skeleton skeleton-title" aria-hidden="true" />
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={index}
          className={`skeleton skeleton-line ${index === rows - 1 ? "short" : ""}`}
          aria-hidden="true"
        />
      ))}
    </div>
  );
}
