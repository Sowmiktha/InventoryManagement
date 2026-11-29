import { formatCurrency, type ProfitLossPoint } from "@/lib/format";

const compactCurrency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

type Coordinate = { x: number; y: number };

function smoothPath(coordinates: Coordinate[]): string {
  if (coordinates.length === 0) return "";
  if (coordinates.length === 1) {
    return `M ${coordinates[0].x} ${coordinates[0].y}`;
  }

  let path = `M ${coordinates[0].x} ${coordinates[0].y}`;
  for (let index = 0; index < coordinates.length - 1; index += 1) {
    const previous = coordinates[index - 1] ?? coordinates[index];
    const current = coordinates[index];
    const next = coordinates[index + 1];
    const afterNext = coordinates[index + 2] ?? next;

    const controlOneX = current.x + (next.x - previous.x) / 6;
    const controlOneY = current.y + (next.y - previous.y) / 6;
    const controlTwoX = next.x - (afterNext.x - current.x) / 6;
    const controlTwoY = next.y - (afterNext.y - current.y) / 6;

    path += ` C ${controlOneX} ${controlOneY}, ${controlTwoX} ${controlTwoY}, ${next.x} ${next.y}`;
  }
  return path;
}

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
  const maxAbs = Math.max(1, ...points.map((point) => Math.abs(point.profit)));
  const scale = (plotBottom - plotTop) / 2 / maxAbs;
  const left = 40;
  const right = width - 20;
  const step = points.length > 1 ? (right - left) / (points.length - 1) : 0;

  const coordinates = points.map((point, index) => ({
    x: points.length === 1 ? (left + right) / 2 : left + index * step,
    y: Math.max(
      plotTop,
      Math.min(plotBottom, zeroY - point.profit * scale)
    ),
  }));

  const linePath = smoothPath(coordinates);
  const areaPath =
    coordinates.length === 1
      ? `${linePath} L ${coordinates[0].x} ${zeroY} Z`
      : `${linePath} L ${coordinates[coordinates.length - 1].x} ${zeroY} L ${coordinates[0].x} ${zeroY} Z`;
  const lineColor =
    points[points.length - 1].profit >= 0 ? "#059669" : "#dc2626";
  const hasLoss = points.some((point) => point.profit < 0);

  return (
    <div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-60 w-full"
        role="img"
        aria-label="Profit and loss by period"
      >
        <defs>
          <linearGradient id="profit-loss-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10b981" stopOpacity="0.28" />
            <stop offset="50%" stopColor="#10b981" stopOpacity="0.04" />
            <stop offset="50%" stopColor="#ef4444" stopOpacity="0.04" />
            <stop offset="100%" stopColor="#ef4444" stopOpacity="0.28" />
          </linearGradient>
        </defs>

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

        <path d={areaPath} fill="url(#profit-loss-fill)" />
        <path
          d={linePath}
          fill="none"
          stroke={lineColor}
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {points.map((point, index) => {
          const coordinate = coordinates[index];
          const color = point.profit >= 0 ? "#059669" : "#dc2626";
          const valueY =
            point.profit >= 0 ? coordinate.y - 10 : coordinate.y + 18;

          return (
            <g key={point.key}>
              <title>
                {`${point.label}: ${formatCurrency(point.profit)} profit from ${point.sales} sale${point.sales === 1 ? "" : "s"}`}
              </title>
              <circle
                cx={coordinate.x}
                cy={coordinate.y}
                r="4.5"
                fill={color}
                stroke="#ffffff"
                strokeWidth="2"
              />
              <text
                x={coordinate.x}
                y={valueY}
                textAnchor="middle"
                fontSize="10"
                fill={color}
              >
                {compactCurrency.format(point.profit)}
              </text>
              <text
                x={coordinate.x}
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
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> Profit
        </span>
        {hasLoss && (
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-red-600" /> Loss
          </span>
        )}
      </div>
    </div>
  );
}
