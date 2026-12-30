import { describe, expect, it } from "vitest";
import {
  computeSevenDayRadar,
  isWithinSleepGuard,
  scoreOutdoorHour,
  scoreToStars,
  type ForecastDayInput,
} from "@/lib/outdoor/scoring";

describe("Outdoor Scoring Engine (SPEC §3.3)", () => {
  it("returns 0 when daylight hard K.O. criterion is violated", () => {
    const tooEarly = scoreOutdoorHour({
      minOfDay: 8 * 60 + 15,
      sunriseMin: 8 * 60,
      sunsetMin: 17 * 60,
      precipitationMm: 0,
      windKmh: 5,
      tempC: 18,
      hourOfDay: 8,
      isCurrentHour: false,
      trafficRatio: 1,
    });
    expect(tooEarly.isDaylightValid).toBe(false);
    expect(tooEarly.score).toBe(0);

    const tooLate = scoreOutdoorHour({
      minOfDay: 16 * 60 + 45,
      sunriseMin: 8 * 60,
      sunsetMin: 17 * 60,
      precipitationMm: 0,
      windKmh: 5,
      tempC: 18,
      hourOfDay: 16,
      isCurrentHour: false,
      trafficRatio: 1,
    });
    expect(tooLate.isDaylightValid).toBe(false);
    expect(tooLate.score).toBe(0);
  });

  it("awards 100 points in ideal midday conditions with free traffic", () => {
    const perfect = scoreOutdoorHour({
      minOfDay: 13 * 60,
      sunriseMin: 7 * 60,
      sunsetMin: 19 * 60,
      precipitationMm: 0,
      windKmh: 10,
      tempC: 18,
      hourOfDay: 13,
      isCurrentHour: true,
      trafficRatio: 1,
    });
    expect(perfect.isDaylightValid).toBe(true);
    expect(perfect.score).toBe(100);
    expect(scoreToStars(100)).toBe(5);
  });

  it("penalizes rain, wind > 20 km/h, cold temp, and rush-hour traffic", () => {
    const rough = scoreOutdoorHour({
      minOfDay: 17 * 60,
      sunriseMin: 6 * 60,
      sunsetMin: 21 * 60,
      precipitationMm: 3,
      windKmh: 40,
      tempC: 2,
      hourOfDay: 17,
      isCurrentHour: false,
      trafficRatio: 1,
    });
    expect(rough.isDaylightValid).toBe(true);
    expect(rough.sRain).toBe(0);
    expect(rough.sWind).toBe(0);
    expect(rough.sTemp).toBeCloseTo(2, 1);
    expect(rough.sTraffic).toBeLessThan(5);
    expect(rough.score).toBeLessThan(40);
  });

  it("handles overnight sleep guard wrap-around correctly", () => {
    expect(isWithinSleepGuard(20, "20:00", "06:30")).toBe(true);
    expect(isWithinSleepGuard(2, "20:00", "06:30")).toBe(true);
    expect(isWithinSleepGuard(12, "20:00", "06:30")).toBe(false);
  });

  it("picks the best free 2h window and respects busy calendar intervals", () => {
    const baseDay: ForecastDayInput = {
      dateIso: "2026-06-15",
      sunriseIso: "2026-06-15T05:30",
      sunsetIso: "2026-06-15T21:30",
      hours: Array.from({ length: 24 }, (_, hour) => ({
        timeIso: `2026-06-15T${String(hour).padStart(2, "0")}:00`,
        epochMs: Date.UTC(2026, 5, 15, hour - 2, 0, 0),
        precipitationMm: hour >= 13 && hour <= 15 ? 0 : 2,
        windKmh: 8,
        tempC: 19,
      })),
    };

    const radarFree = computeSevenDayRadar({
      days: [baseDay],
      busyIntervals: [],
      minRideHours: 2,
      outdoorScoreThreshold: 70,
      sleepGuardStart: "20:00",
      sleepGuardEnd: "06:30",
      todayIso: "2026-06-15",
      currentBerlinHour: 8,
      trafficRatio: 1,
    });
    expect(radarFree[0].recommendation).toBe("outdoor");
    expect(radarFree[0].bestWindow).not.toBeNull();
    expect(radarFree[0].displayScore).toBeGreaterThanOrEqual(70);

    const radarBusy = computeSevenDayRadar({
      days: [baseDay],
      busyIntervals: [
        {
          startMs: Date.UTC(2026, 5, 15, 0, 0, 0),
          endMs: Date.UTC(2026, 5, 15, 23, 59, 0),
        },
      ],
      minRideHours: 2,
      outdoorScoreThreshold: 70,
      sleepGuardStart: "20:00",
      sleepGuardEnd: "06:30",
      todayIso: "2026-06-15",
      currentBerlinHour: 8,
      trafficRatio: 1,
    });
    expect(radarBusy[0].recommendation).toBe("indoor_tacx");
    expect(radarBusy[0].bestWindow).toBeNull();
  });
});
