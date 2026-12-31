import { describe, expect, it } from "vitest";
import {
  buildWeeklyTssBuckets,
  computeMovingAverage,
  filterPointsByRange,
} from "@/lib/trends/metrics";

describe("Trends metrics helpers (M5)", () => {
  it("computes trailing moving average and handles empty/non-finite inputs", () => {
    expect(computeMovingAverage([])).toEqual([]);

    const result = computeMovingAverage(
      [
        { date: "2026-12-02", value: 80 },
        { date: "2026-12-01", value: 82 },
        { date: "2026-12-03", value: 78 },
        { date: "2026-12-04", value: Number.NaN },
      ],
      2
    );

    expect(result).toEqual([
      { date: "2026-12-01", raw: 82, avg: 82 },
      { date: "2026-12-02", raw: 80, avg: 81 },
      { date: "2026-12-03", raw: 78, avg: 79 },
    ]);
  });

  it("filters points cleanly by 4W / 12W / 6M / all ranges", () => {
    const now = new Date("2026-12-31T12:00:00Z");
    const points = [
      { date: "2026-01-10", value: 83 },
      { date: "2026-09-01", value: 81 },
      { date: "2026-12-20", value: 79.5 },
    ];

    expect(filterPointsByRange(points, "4W", now)).toHaveLength(1);
    expect(filterPointsByRange(points, "6M", now)).toHaveLength(2);
    expect(filterPointsByRange(points, "all", now)).toHaveLength(3);
  });

  it("aggregates weekly TSS and aerobic efficiency (avg_watts / avg_hr)", () => {
    const buckets = buildWeeklyTssBuckets([
      {
        started_at: "2026-12-21T17:00:00Z", // Monday
        tss: 60,
        avg_watts: 150,
        avg_hr: 120,
      },
      {
        started_at: "2026-12-23T17:00:00Z", // Wednesday same week
        tss: 45,
        avg_watts: 160,
        avg_hr: 128,
      },
      {
        started_at: "2026-12-29T17:00:00Z", // Next week
        tss: 80,
        avg_watts: 165,
        avg_hr: 132,
      },
    ]);

    expect(buckets).toHaveLength(2);
    expect(buckets[0]).toEqual({
      weekStart: "2026-12-21",
      tss: 105,
      count: 2,
      avgEfficiency: 1.25,
    });
    expect(buckets[1]).toEqual({
      weekStart: "2026-12-28",
      tss: 80,
      count: 1,
      avgEfficiency: 1.25,
    });
  });
});
