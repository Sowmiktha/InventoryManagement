import { formatCurrency, type ProfitLossPoint } from "@/lib/format";

const compactCurrency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

export default function ProfitLossChart({
  points,
}: {
  points: ProfitLossPoint[];
}) {
  if (points.length === 0) {
    return <p className="text-sm text-slate-500">No sales in this period.</p>;
  }

  const width = 640;
  const height = 230;
  const plotTop = 24;
  const plotBottom = 178;
  const zeroY = (plotTop + plotBottom) / 2;
  const halfPlot = (plotBottom - plotTop) / 2;
  const maxAbs = Math.max(1, ...points.map((point) => Math.abs(point.profit)));
  const scale = halfPlot / maxAbs;
  const slot = (width - 40) / points.length;
  const barWidth = Math.min(52, Math.max(10, slot * 0.55));
  const hasLoss = points.some((point) => point.profit < 0);

  return (
    <div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-60 w-full"
        role="img"
        aria-label="Profit and loss by period"
      >
        <line
          x1="20"
          x2={width - 20}
          y1={zeroY}
          y2={zeroY}
          stroke="#94a3b8"
          strokeDasharray="5 5"
        />
        <text x="20" y={zeroY - 6} fontSize="10" fill="#64748b">
          Break even
        </text>

        {points.map((point, index) => {
          const x = 20 + index * slot + (slot - barWidth) / 2;
          const barHeight = Math.max(
            point.profit === 0 ? 2 : 3,
            Math.abs(point.profit) * scale
          );
          const y = point.profit >= 0 ? zeroY - barHeight : zeroY;
          const color = point.profit >= 0 ? "#059669" : "#dc2626";
          const valueY = point.profit >= 0 ? y - 6 : y + barHeight + 14;

          return (
            <g key={point.key}>
              <title>
                {`${point.label}: ${formatCurrency(point.profit)} profit from ${point.sales} sale${point.sales === 1 ? "" : "s"}`}
              </title>
              <rect
                x={x}
                y={y}
                width={barWidth}
                height={barHeight}
                rx="3"
                fill={color}
              />
              <text
                x={x + barWidth / 2}
                y={valueY}
                textAnchor="middle"
                fontSize="10"
                fill={color}
              >
                {compactCurrency.format(point.profit)}
              </text>
              <text
                x={x + barWidth / 2}
                y={height - 14}
                textAnchor="middle"
                fontSize="11"
                fill="#64748b"
              >
                {point.label}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-500">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-emerald-600" /> Profit
        </span>
        {hasLoss && (
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-red-600" /> Loss
          </span>
        )}
      </div>
    </div>
  );
}
