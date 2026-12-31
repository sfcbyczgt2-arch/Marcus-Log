export type TrendRangeKey = "4W" | "12W" | "6M" | "all";

export interface TrendPoint {
  date: string; // YYYY-MM-DD
  value: number;
}

export interface MovingAveragePoint {
  date: string;
  raw: number;
  avg: number;
}

const RANGE_DAYS: Record<Exclude<TrendRangeKey, "all">, number> = {
  "4W": 28,
  "12W": 84,
  "6M": 182,
};

export function filterPointsByRange(
  points: readonly TrendPoint[],
  range: TrendRangeKey,
  now: Date = new Date()
): TrendPoint[] {
  const sorted = [...points]
    .filter((p) => Number.isFinite(p.value))
    .sort((a, b) => a.date.localeCompare(b.date));

  if (range === "all") return sorted;

  const cutoffMs = now.getTime() - RANGE_DAYS[range] * 86_400_000;
  const cutoffIso = new Date(cutoffMs).toISOString().slice(0, 10);
  return sorted.filter((p) => p.date >= cutoffIso);
}

/**
 * Computes a trailing moving average over the last `windowSize` observations
 * (calm Apple-Health-style trend line without daily noise).
 */
export function computeMovingAverage(
  points: readonly TrendPoint[],
  windowSize = 7
): MovingAveragePoint[] {
  const safeWindow = Math.max(1, Math.floor(windowSize));
  const sorted = [...points]
    .filter((p) => Number.isFinite(p.value))
    .sort((a, b) => a.date.localeCompare(b.date));

  const out: MovingAveragePoint[] = [];
  for (let i = 0; i < sorted.length; i += 1) {
    const start = Math.max(0, i - safeWindow + 1);
    const slice = sorted.slice(start, i + 1);
    const sum = slice.reduce((acc, item) => acc + item.value, 0);
    out.push({
      date: sorted[i].date,
      raw: sorted[i].value,
      avg: Number((sum / slice.length).toFixed(2)),
    });
  }
  return out;
}

export interface WorkoutForTrend {
  started_at: string;
  tss: number | null;
  avg_watts: number | null;
  avg_hr: number | null;
}

export interface WeeklyTssBucket {
  weekStart: string;
  tss: number;
  count: number;
  avgEfficiency: number | null; // avg_watts / avg_hr
}

function getMondayIso(dateIso: string): string {
  const dt = new Date(`${dateIso.slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return dateIso.slice(0, 10);
  const day = dt.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  dt.setUTCDate(dt.getUTCDate() + diff);
  return dt.toISOString().slice(0, 10);
}

export function buildWeeklyTssBuckets(
  workouts: readonly WorkoutForTrend[]
): WeeklyTssBucket[] {
  const map = new Map<
    string,
    { tss: number; count: number; effSum: number; effCount: number }
  >();

  for (const w of workouts) {
    const key = getMondayIso(w.started_at);
    const bucket = map.get(key) ?? {
      tss: 0,
      count: 0,
      effSum: 0,
      effCount: 0,
    };
    bucket.count += 1;
    if (typeof w.tss === "number" && Number.isFinite(w.tss)) {
      bucket.tss += w.tss;
    }
    if (
      typeof w.avg_watts === "number" &&
      typeof w.avg_hr === "number" &&
      Number.isFinite(w.avg_watts) &&
      Number.isFinite(w.avg_hr) &&
      w.avg_hr > 40
    ) {
      bucket.effSum += w.avg_watts / w.avg_hr;
      bucket.effCount += 1;
    }
    map.set(key, bucket);
  }

  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([weekStart, b]) => ({
      weekStart,
      tss: Math.round(b.tss),
      count: b.count,
      avgEfficiency:
        b.effCount > 0 ? Number((b.effSum / b.effCount).toFixed(2)) : null,
    }));
}
