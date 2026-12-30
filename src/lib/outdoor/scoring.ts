import type { BusyInterval } from "@/lib/calendar/ics-parser";

export interface HourScoreInput {
  minOfDay: number;
  sunriseMin: number;
  sunsetMin: number;
  precipitationMm: number;
  windKmh: number;
  tempC: number;
  hourOfDay: number;
  isCurrentHour: boolean;
  trafficRatio: number;
}

export interface HourScoreBreakdown {
  score: number;
  isDaylightValid: boolean;
  sLight: number;
  sRain: number;
  sWind: number;
  sTemp: number;
  sTraffic: number;
}

export interface ForecastHourInput {
  timeIso: string; // e.g. "2026-12-19T14:00" in Europe/Berlin local time
  epochMs: number;
  precipitationMm: number;
  windKmh: number;
  tempC: number;
}

export interface ForecastDayInput {
  dateIso: string; // "YYYY-MM-DD"
  sunriseIso: string; // "2026-12-19T08:15"
  sunsetIso: string; // "2026-12-19T16:28"
  hours: ForecastHourInput[];
}

export interface HourlyRadarCell {
  hour: number;
  score: number;
  state: "night" | "busy" | "free";
  precipitationMm: number;
  windKmh: number;
  tempC: number;
}

export interface BestRideWindow {
  startLabel: string; // "14:00"
  endLabel: string; // "16:00"
  startHour: number;
  endHour: number;
  avgScore: number;
  avgTempC: number;
  maxRainMm: number;
  maxWindKmh: number;
}

export interface DayRadarDto {
  dateIso: string;
  weekdayShort: string;
  dateLabel: string;
  bestWindow: BestRideWindow | null;
  dayPeakScore: number;
  displayScore: number;
  stars: 1 | 2 | 3 | 4 | 5;
  recommendation: "outdoor" | "indoor_tacx";
  reason: string;
  sunriseLabel: string;
  sunsetLabel: string;
  hourlyStrip: HourlyRadarCell[];
}

/**
 * Exact SPEC.md §3.3 hourly road-bike scoring (0–100 points).
 * Daylight (30%) is a hard K.O. criterion: valid iff sunrise+30m <= minOfDay <= sunset-30m.
 */
export function scoreOutdoorHour(input: HourScoreInput): HourScoreBreakdown {
  const isDaylightValid =
    input.minOfDay >= input.sunriseMin + 30 &&
    input.minOfDay <= input.sunsetMin - 30;

  if (!isDaylightValid) {
    return {
      score: 0,
      isDaylightValid: false,
      sLight: 0,
      sRain: 0,
      sWind: 0,
      sTemp: 0,
      sTraffic: 0,
    };
  }

  const sLight = 30;

  const rain = Math.max(0, input.precipitationMm);
  const sRain = 35 * Math.max(0, 1 - Math.pow(rain / 3, 0.6));

  const wind = Math.max(0, input.windKmh);
  const sWind = 20 * Math.max(0, 1 - Math.max(0, wind - 20) / 20);

  let sTemp: number;
  if (input.tempC >= 10 && input.tempC <= 22) {
    sTemp = 10;
  } else if (input.tempC < 10) {
    sTemp = 10 * Math.max(0, input.tempC / 10);
  } else {
    sTemp = 10 * Math.max(0, 1 - (input.tempC - 22) / 13);
  }

  let sTraffic: number;
  if (input.isCurrentHour) {
    const ratio = Math.min(1, Math.max(0, input.trafficRatio));
    sTraffic = 5 * ratio;
  } else {
    const isRushHour =
      (input.hourOfDay >= 7 && input.hourOfDay <= 9) ||
      (input.hourOfDay >= 16 && input.hourOfDay <= 19);
    sTraffic = isRushHour ? 2.5 : 5;
  }

  const score = Math.min(100, Math.round(sLight + sRain + sWind + sTemp + sTraffic));

  return {
    score,
    isDaylightValid: true,
    sLight,
    sRain,
    sWind,
    sTemp,
    sTraffic,
  };
}

export function scoreToStars(score: number): 1 | 2 | 3 | 4 | 5 {
  if (score >= 85) return 5;
  if (score >= 70) return 4;
  if (score >= 55) return 3;
  if (score >= 40) return 2;
  return 1;
}

export function parseHhmmToMinutes(hhmm: string): number {
  const match = hhmm.match(/(\d{1,2}):(\d{2})/);
  if (!match) return 0;
  const h = Number(match[1]);
  const m = Number(match[2]);
  return Math.max(0, Math.min(24 * 60, h * 60 + m));
}

export function extractHhmmFromIso(iso: string): string {
  const match = iso.match(/T(\d{2}:\d{2})/);
  return match?.[1] ?? "00:00";
}

export function isWithinSleepGuard(
  hourOfDay: number,
  sleepGuardStartHHMM: string,
  sleepGuardEndHHMM: string
): boolean {
  const startH = Math.floor(parseHhmmToMinutes(sleepGuardStartHHMM) / 60) % 24;
  const endH = Math.floor(parseHhmmToMinutes(sleepGuardEndHHMM) / 60) % 24;
  const h = ((hourOfDay % 24) + 24) % 24;

  if (startH === endH) return false;
  if (startH > endH) {
    // Overnight wrap (e.g. 20:00 to 06:00)
    return h >= startH || h < endH;
  }
  return h >= startH && h < endH;
}

function isHourOverlappingBusy(
  hourStartMs: number,
  busyIntervals: BusyInterval[]
): boolean {
  const hourEndMs = hourStartMs + 60 * 60 * 1000;
  return busyIntervals.some(
    (iv) => iv.startMs < hourEndMs && iv.endMs > hourStartMs
  );
}

function formatHourLabel(hour: number): string {
  const normalized = Math.max(0, Math.min(24, hour));
  return `${String(normalized).padStart(2, "0")}:00`;
}

function buildWeekdayLabels(dateIso: string): {
  weekdayShort: string;
  dateLabel: string;
} {
  const [y, m, d] = dateIso.split("-").map(Number);
  const utcDate = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const weekdayShort = new Intl.DateTimeFormat("de-DE", {
    timeZone: "Europe/Berlin",
    weekday: "short",
  })
    .format(utcDate)
    .replace(/\.$/, "");
  const dateLabel = new Intl.DateTimeFormat("de-DE", {
    timeZone: "Europe/Berlin",
    day: "2-digit",
    month: "2-digit",
  }).format(utcDate);
  return { weekdayShort, dateLabel };
}

function summarizeReason(
  bestWindow: BestRideWindow | null,
  dayPeakScore: number,
  threshold: number,
  minRideHours: number,
  hadAnyDaylightFreeSlot: boolean
): string {
  if (!bestWindow) {
    if (!hadAnyDaylightFreeSlot) {
      return `Kein freies ${minRideHours}-Std.-Tageslichtfenster (Kalender oder Schlafschutz belegt) → Tacx Indoor.`;
    }
    return `Kein durchgehendes ${minRideHours}-Std.-Fenster im Tageslicht → Tacx Indoor.`;
  }

  if (bestWindow.avgScore >= threshold) {
    const details: string[] = [];
    if (bestWindow.maxRainMm < 0.1) details.push("trocken");
    else details.push(`bis ${bestWindow.maxRainMm.toFixed(1).replace(".", ",")} mm`);
    details.push(`${Math.round(bestWindow.avgTempC)} °C`);
    details.push(`Wind ≤ ${Math.round(bestWindow.maxWindKmh)} km/h`);
    return `Bestes freies Fenster ${bestWindow.startLabel}–${bestWindow.endLabel}: ${details.join(" · ")}.`;
  }

  if (bestWindow.maxRainMm >= 0.8) {
    return `Regenrisiko (${bestWindow.maxRainMm.toFixed(1).replace(".", ",")} mm/h) im besten Slot → Tacx Indoor empfohlen.`;
  }
  if (bestWindow.maxWindKmh >= 28) {
    return `Starker Wind (bis ${Math.round(bestWindow.maxWindKmh)} km/h) → Tacx Indoor empfohlen.`;
  }
  if (bestWindow.avgTempC < 6) {
    return `Kühl (${Math.round(bestWindow.avgTempC)} °C) · Score ${dayPeakScore}/100 unter Schwelle ${threshold} → Tacx Indoor.`;
  }
  return `Score ${bestWindow.avgScore}/100 unter Schwelle ${threshold} → Tacx Indoor.`;
}

export interface ComputeSevenDayRadarParams {
  days: ForecastDayInput[];
  busyIntervals: BusyInterval[];
  trafficRatio: number;
  minRideHours: number;
  outdoorScoreThreshold: number;
  sleepGuardStart: string;
  sleepGuardEnd: string;
  todayIso: string;
  currentBerlinHour: number;
}

export function computeSevenDayRadar(
  params: ComputeSevenDayRadarParams
): DayRadarDto[] {
  const windowHours = Math.max(1, Math.min(8, Math.ceil(params.minRideHours)));

  return params.days.slice(0, 7).map((day) => {
    const sunriseLabel = extractHhmmFromIso(day.sunriseIso);
    const sunsetLabel = extractHhmmFromIso(day.sunsetIso);
    const sunriseMin = parseHhmmToMinutes(sunriseLabel);
    const sunsetMin = parseHhmmToMinutes(sunsetLabel);
    const isToday = day.dateIso === params.todayIso;

    const hourlyStrip: HourlyRadarCell[] = day.hours.map((h) => {
      const hourOfDay = Number(h.timeIso.match(/T(\d{2}):/)?.[1] ?? 0);
      const minOfDay = hourOfDay * 60 + 30; // evaluate midpoint of hour
      const isCurrentHour = isToday && hourOfDay === params.currentBerlinHour;

      const breakdown = scoreOutdoorHour({
        minOfDay,
        sunriseMin,
        sunsetMin,
        precipitationMm: h.precipitationMm,
        windKmh: h.windKmh,
        tempC: h.tempC,
        hourOfDay,
        isCurrentHour,
        trafficRatio: params.trafficRatio,
      });

      const inSleepGuard = isWithinSleepGuard(
        hourOfDay,
        params.sleepGuardStart,
        params.sleepGuardEnd
      );
      const isBusyCalendar = isHourOverlappingBusy(h.epochMs, params.busyIntervals);

      let state: "night" | "busy" | "free";
      if (!breakdown.isDaylightValid || inSleepGuard) {
        state = "night";
      } else if (isBusyCalendar) {
        state = "busy";
      } else {
        state = "free";
      }

      return {
        hour: hourOfDay,
        score: breakdown.isDaylightValid ? breakdown.score : 0,
        state,
        precipitationMm: h.precipitationMm,
        windKmh: h.windKmh,
        tempC: h.tempC,
      };
    });

    const findBestWindow = (minStartHour: number): BestRideWindow | null => {
      let best: BestRideWindow | null = null;
      for (let i = 0; i <= hourlyStrip.length - windowHours; i++) {
        const slice = hourlyStrip.slice(i, i + windowHours);
        if (slice[0].hour < minStartHour) continue;
        if (slice.some((cell) => cell.state !== "free")) continue;

        const avgScore = Math.round(
          slice.reduce((sum, cell) => sum + cell.score, 0) / slice.length
        );
        const avgTempC =
          slice.reduce((sum, cell) => sum + cell.tempC, 0) / slice.length;
        const maxRainMm = Math.max(...slice.map((cell) => cell.precipitationMm));
        const maxWindKmh = Math.max(...slice.map((cell) => cell.windKmh));

        if (!best || avgScore > best.avgScore) {
          best = {
            startLabel: formatHourLabel(slice[0].hour),
            endLabel: formatHourLabel(slice[slice.length - 1].hour + 1),
            startHour: slice[0].hour,
            endHour: slice[slice.length - 1].hour + 1,
            avgScore,
            avgTempC,
            maxRainMm,
            maxWindKmh,
          };
        }
      }
      return best;
    };

    const hadAnyDaylightFreeSlot = hourlyStrip.some((c) => c.state === "free");
    const dayPeakScore = hourlyStrip.reduce(
      (max, c) => (c.score > max ? c.score : max),
      0
    );

    // For today prefer remaining hours; if none remain (after sunset), show full-day summary
    let bestWindow = isToday
      ? findBestWindow(params.currentBerlinHour)
      : findBestWindow(0);
    if (isToday && !bestWindow) {
      bestWindow = findBestWindow(0);
    }

    const displayScore = bestWindow ? bestWindow.avgScore : 0;
    const recommendation: "outdoor" | "indoor_tacx" =
      bestWindow && bestWindow.avgScore >= params.outdoorScoreThreshold
        ? "outdoor"
        : "indoor_tacx";

    const { weekdayShort, dateLabel } = buildWeekdayLabels(day.dateIso);

    return {
      dateIso: day.dateIso,
      weekdayShort,
      dateLabel,
      bestWindow,
      dayPeakScore,
      displayScore,
      stars: scoreToStars(displayScore),
      recommendation,
      reason: summarizeReason(
        bestWindow,
        dayPeakScore,
        params.outdoorScoreThreshold,
        params.minRideHours,
        hadAnyDaylightFreeSlot
      ),
      sunriseLabel,
      sunsetLabel,
      hourlyStrip,
    };
  });
}
