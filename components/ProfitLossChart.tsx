import {
  formatCurrency,
  type ProfitLossPoint,
  type TrendMode,
} from "@/lib/format";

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
  mode = "profit",
}: {
  points: ProfitLossPoint[];
  mode?: TrendMode;
}) {
  if (points.length === 0) {
    return <p className="text-sm text-slate-500">No sales in this period.</p>;
  }

  const width = 640;
  const height = 230;
  const plotTop = 38;
  const plotBottom = 170;
  const values = points.map((point) =>
    mode === "profit" ? point.profit : point.revenue
  );
  const rawMin = Math.min(0, ...values);
  const rawMax = Math.max(0, ...values);
  const spread = rawMax - rawMin || 1;
  const low = rawMin - spread * 0.12;
  const high = rawMax + spread * 0.12;
  const yFor = (value: number) =>
    Math.max(
      plotTop,
      Math.min(
        plotBottom,
        plotBottom - ((value - low) / (high - low)) * (plotBottom - plotTop)
      )
    );
  const baselineY = yFor(0);
  const left = 40;
  const right = width - 20;
  const step = points.length > 1 ? (right - left) / (points.length - 1) : 0;

  const coordinates = points.map((point, index) => ({
    x: points.length === 1 ? (left + right) / 2 : left + index * step,
    y: yFor(values[index]),
  }));

  const linePath = smoothPath(coordinates);
  const areaPath =
    coordinates.length === 1
      ? `${linePath} L ${coordinates[0].x} ${baselineY} Z`
      : `${linePath} L ${coordinates[coordinates.length - 1].x} ${baselineY} L ${coordinates[0].x} ${baselineY} Z`;
  const lastValue = values[values.length - 1];
  const accent =
    mode === "sales" ? "#4f46e5" : lastValue >= 0 ? "#059669" : "#dc2626";
  const fill = mode === "sales" ? "#6366f1" : lastValue >= 0 ? "#10b981" : "#ef4444";
  const hasLoss = mode === "profit" && values.some((value) => value < 0);
  const hasChange = points.some((point) => point.change !== 0);

  return (
    <div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-60 w-full"
        role="img"
        aria-label={
          mode === "profit"
            ? "Profit trend by period with increases and decreases"
            : "Net sales trend by period with increases and decreases"
        }
      >
        <defs>
          <linearGradient id="trend-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={fill} stopOpacity="0.26" />
            <stop offset="100%" stopColor={fill} stopOpacity="0.03" />
          </linearGradient>
        </defs>

        <line
          x1="20"
          x2={width - 20}
          y1={baselineY}
          y2={baselineY}
          stroke="#94a3b8"
          strokeDasharray="5 5"
        />
        <text x="20" y={baselineY - 6} fontSize="10" fill="#64748b">
          {mode === "profit" ? "Break even" : "No sales"}
        </text>

        <path d={areaPath} fill="url(#trend-fill)" />
        <path
          d={linePath}
          fill="none"
          stroke={accent}
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {points.map((point, index) => {
          const coordinate = coordinates[index];
          const value = values[index];
          const markerColor =
            mode === "sales" ? "#4f46e5" : value >= 0 ? "#059669" : "#dc2626";
          const above = value >= 0;
          const valueY = above ? coordinate.y - 11 : coordinate.y + 18;
          const changeColor =
            point.change > 0 ? "#059669" : point.change < 0 ? "#dc2626" : "#64748b";
          const changeText =
            point.change > 0
              ? `▲ ${compactCurrency.format(point.change)}`
              : point.change < 0
                ? `▼ ${compactCurrency.format(Math.abs(point.change))}`
                : "";

          return (
            <g key={point.key}>
              <title>
                {`${point.label}: ${formatCurrency(value)} ${
                  mode === "profit" ? "profit" : "net sales"
                }${point.change !== 0 ? ` (${point.change > 0 ? "up" : "down"} ${formatCurrency(Math.abs(point.change))} vs previous)` : ""}`}
              </title>
              <circle
                cx={coordinate.x}
                cy={coordinate.y}
                r="4.5"
                fill={markerColor}
                stroke="#ffffff"
                strokeWidth="2"
              />
              <text
                x={coordinate.x}
                y={valueY}
                textAnchor="middle"
                fontSize="10"
                fill={markerColor}
              >
                {compactCurrency.format(value)}
              </text>
              {changeText && (
                <text
                  x={coordinate.x}
                  y={above ? valueY - 12 : valueY + 12}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="600"
                  fill={changeColor}
                >
                  {changeText}
                </text>
              )}
              <text
                x={coordinate.x}
                y={height - 12}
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
          <span
            className="h-2.5 w-2.5 rounded-full"
            style={{ backgroundColor: accent }}
          />
          {mode === "profit" ? "Profit" : "Net sales"}
        </span>
        {hasLoss && (
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-red-600" /> Loss
          </span>
        )}
        {hasChange && (
          <span className="flex items-center gap-2">
            <span className="font-medium text-emerald-700">▲ Increase</span>
            <span className="font-medium text-red-700">▼ Decrease</span>
            <span>vs previous period</span>
          </span>
        )}
      </div>
    </div>
  );
}
