"use client";

import type { MovingAveragePoint } from "@/lib/trends/metrics";
import { formatGermanNumber } from "@/lib/utils";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface TrendLineChartProps {
  title: string;
  description: string;
  unit: string;
  points: MovingAveragePoint[];
  targetValue?: number;
  targetLabel?: string;
  strokeClassName?: string;
  decimals?: number;
}

export function TrendLineChart({
  title,
  description,
  unit,
  points,
  targetValue,
  targetLabel,
  strokeClassName = "stroke-health",
  decimals = 1,
}: TrendLineChartProps) {
  const width = 420;
  const height = 148;
  const padX = 28;
  const padY = 16;

  const latest = points[points.length - 1] ?? null;

  if (points.length === 0) {
    return (
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">{title}</CardTitle>
          <CardDescription className="text-xs">{description}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex h-[120px] items-center justify-center rounded-xl border border-dashed border-border text-xs text-muted-foreground">
            Noch keine Messwerte in diesem Zeitraum.
          </div>
        </CardContent>
      </Card>
    );
  }

  const values = points.flatMap((p) => [p.raw, p.avg]);
  if (typeof targetValue === "number" && Number.isFinite(targetValue)) {
    values.push(targetValue);
  }

  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const spread = Math.max(0.5, rawMax - rawMin);
  const minVal = rawMin - spread * 0.12;
  const maxVal = rawMax + spread * 0.12;

  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const toX = (idx: number) =>
    points.length === 1
      ? width / 2
      : padX + (idx / (points.length - 1)) * innerW;

  const toY = (val: number) =>
    padY + innerH - ((val - minVal) / (maxVal - minVal)) * innerH;

  const avgPath = points
    .map((p, i) => `${i === 0 ? "M" : "L"}${toX(i).toFixed(1)},${toY(p.avg).toFixed(1)}`)
    .join(" ");

  const targetY =
    typeof targetValue === "number" && Number.isFinite(targetValue)
      ? toY(targetValue)
      : null;

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle className="text-sm">{title}</CardTitle>
            <CardDescription className="text-xs">{description}</CardDescription>
          </div>
          {latest && (
            <div className="text-right font-mono tabular-nums">
              <div className="text-sm font-semibold">
                Ø {formatGermanNumber(latest.avg, decimals)} {unit}
              </div>
              <div className="text-[10px] text-muted-foreground">
                letzter: {formatGermanNumber(latest.raw, decimals)} {unit}
              </div>
            </div>
          )}
        </div>
      </CardHeader>
      <CardContent>
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-[148px] w-full overflow-visible"
          role="img"
          aria-label={title}
        >
          {/* Baseline */}
          <line
            x1={padX}
            y1={height - padY}
            x2={width - padX}
            y2={height - padY}
            className="stroke-border"
            strokeWidth="1"
          />

          {/* Optional Target / Protection line */}
          {targetY !== null && (
            <g>
              <line
                x1={padX}
                y1={targetY}
                x2={width - padX}
                y2={targetY}
                className="stroke-muted-foreground/50"
                strokeWidth="1"
                strokeDasharray="4 4"
              />
              {targetLabel && (
                <text
                  x={width - padX}
                  y={Math.max(10, targetY - 4)}
                  textAnchor="end"
                  className="fill-muted-foreground text-[9px]"
                >
                  {targetLabel}
                </text>
              )}
            </g>
          )}

          {/* Raw data dots */}
          {points.map((p, i) => (
            <circle
              key={`${p.date}-${i}`}
              cx={toX(i)}
              cy={toY(p.raw)}
              r="2.2"
              className="fill-muted-foreground/45"
            />
          ))}

          {/* Moving average line */}
          <path
            d={avgPath}
            fill="none"
            className={strokeClassName}
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Axis date labels */}
          <text
            x={padX}
            y={height - 2}
            className="fill-muted-foreground text-[9px]"
          >
            {points[0].date.slice(5)}
          </text>
          <text
            x={width - padX}
            y={height - 2}
            textAnchor="end"
            className="fill-muted-foreground text-[9px]"
          >
            {points[points.length - 1].date.slice(5)}
          </text>
        </svg>
      </CardContent>
    </Card>
  );
}
