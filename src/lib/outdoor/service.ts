import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { getMergedFreeBusyForNext7Days } from "@/lib/calendar/free-busy";
import { logServerError } from "@/lib/security/errors";
import { getBerlinDateIso, getBerlinHour } from "@/lib/utils";
import {
  computeSevenDayRadar,
  type DayRadarDto,
  type ForecastDayInput,
} from "@/lib/outdoor/scoring";

export interface OutdoorRadarResult {
  days: DayRadarDto[];
  today: DayRadarDto | null;
  weatherStatus: "ok" | "cached" | "degraded";
  trafficStatus: "live" | "fallback";
  trafficRatio: number;
  calendarStatus: "connected" | "not_connected" | "degraded";
  calendarProviders: string[];
  updatedAtIso: string;
}

interface CachedWeather {
  expiresAtMs: number;
  fetchedAtIso: string;
  days: ForecastDayInput[];
}

const WEATHER_CACHE_TTL_MS = 15 * 60 * 1000;
const MAX_CACHE_ENTRIES = 20;
const weatherCache = new Map<string, CachedWeather>();

interface OpenMeteoResponse {
  hourly?: {
    time?: string[];
    precipitation?: Array<number | null>;
    windspeed_10m?: Array<number | null>;
    temperature_2m?: Array<number | null>;
  };
  daily?: {
    time?: string[];
    sunrise?: string[];
    sunset?: string[];
  };
}

function berlinIsoToEpochMs(isoLocal: string): number {
  const m = isoLocal.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!m) return Date.now();
  const [, y, mo, d, h, mi] = m;
  const approxUtc = Date.UTC(
    Number(y),
    Number(mo) - 1,
    Number(d),
    Number(h),
    Number(mi)
  );
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date(approxUtc));
  const getNum = (t: string) =>
    Number(parts.find((p) => p.type === t)?.value ?? 0);
  const tzAsUtc = Date.UTC(
    getNum("year"),
    getNum("month") - 1,
    getNum("day"),
    getNum("hour") % 24,
    getNum("minute")
  );
  return approxUtc - (tzAsUtc - approxUtc);
}

function groupOpenMeteoDays(payload: OpenMeteoResponse): ForecastDayInput[] {
  const dailyTimes = payload.daily?.time ?? [];
  const sunrises = payload.daily?.sunrise ?? [];
  const sunsets = payload.daily?.sunset ?? [];

  const hourlyTimes = payload.hourly?.time ?? [];
  const rains = payload.hourly?.precipitation ?? [];
  const winds = payload.hourly?.windspeed_10m ?? [];
  const temps = payload.hourly?.temperature_2m ?? [];

  const hoursByDate = new Map<string, ForecastDayInput["hours"]>();
  for (let i = 0; i < hourlyTimes.length; i++) {
    const timeIso = hourlyTimes[i];
    const dateIso = timeIso.slice(0, 10);
    const list = hoursByDate.get(dateIso) ?? [];
    list.push({
      timeIso,
      epochMs: berlinIsoToEpochMs(timeIso),
      precipitationMm: Number(rains[i] ?? 0),
      windKmh: Number(winds[i] ?? 0),
      tempC: Number(temps[i] ?? 12),
    });
    hoursByDate.set(dateIso, list);
  }

  return dailyTimes.slice(0, 7).map((dateIso, idx) => ({
    dateIso,
    sunriseIso: sunrises[idx] ?? `${dateIso}T07:30`,
    sunsetIso: sunsets[idx] ?? `${dateIso}T17:30`,
    hours: hoursByDate.get(dateIso) ?? [],
  }));
}

async function fetchOpenMeteoWithRetry(
  lat: number,
  lon: number
): Promise<{
  days: ForecastDayInput[];
  status: "ok" | "cached" | "degraded";
  fetchedAtIso: string;
}> {
  const cacheKey = `${lat.toFixed(2)}:${lon.toFixed(2)}`;
  const cached = weatherCache.get(cacheKey);
  const nowMs = Date.now();

  if (cached && cached.expiresAtMs > nowMs) {
    return {
      days: cached.days,
      status: "cached",
      fetchedAtIso: cached.fetchedAtIso,
    };
  }

  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(lat));
  url.searchParams.set("longitude", String(lon));
  url.searchParams.set("hourly", "precipitation,windspeed_10m,temperature_2m");
  url.searchParams.set("daily", "sunrise,sunset");
  url.searchParams.set("timezone", "Europe/Berlin");
  url.searchParams.set("forecast_days", "7");

  let lastError: unknown = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url.toString(), {
        method: "GET",
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(5000),
      });

      if (!res.ok) {
        throw new Error(`OPEN_METEO_HTTP_${res.status}`);
      }

      const json = (await res.json()) as OpenMeteoResponse;
      const days = groupOpenMeteoDays(json);
      const fetchedAtIso = new Date().toISOString();

      if (weatherCache.size >= MAX_CACHE_ENTRIES) {
        const oldestKey = weatherCache.keys().next().value;
        if (oldestKey) weatherCache.delete(oldestKey);
      }

      weatherCache.set(cacheKey, {
        expiresAtMs: Date.now() + WEATHER_CACHE_TTL_MS,
        fetchedAtIso,
        days,
      });

      return { days, status: "ok", fetchedAtIso };
    } catch (err) {
      lastError = err;
    }
  }

  logServerError("open_meteo_fetch_failed", lastError);
  if (cached) {
    return {
      days: cached.days,
      status: "cached",
      fetchedAtIso: cached.fetchedAtIso,
    };
  }

  return {
    days: [],
    status: "degraded",
    fetchedAtIso: new Date().toISOString(),
  };
}

async function fetchTomTomTrafficRatio(
  lat: number,
  lon: number
): Promise<{ ratio: number; status: "live" | "fallback" }> {
  const apiKey = (process.env.TOMTOM_API_KEY ?? "").trim();
  if (!apiKey) {
    return { ratio: 1.0, status: "fallback" };
  }

  try {
    const url = new URL(
      "https://api.tomtom.com/traffic/services/4/flowSegmentData/absolute/10/json"
    );
    url.searchParams.set("point", `${lat},${lon}`);
    url.searchParams.set("key", apiKey);

    const res = await fetch(url.toString(), {
      method: "GET",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(3000),
    });

    if (!res.ok) {
      return { ratio: 1.0, status: "fallback" };
    }

    const json = (await res.json()) as {
      flowSegmentData?: { currentSpeed?: number; freeFlowSpeed?: number };
    };
    const current = Number(json.flowSegmentData?.currentSpeed ?? 0);
    const freeFlow = Number(json.flowSegmentData?.freeFlowSpeed ?? 0);
    if (!Number.isFinite(current) || !Number.isFinite(freeFlow) || freeFlow <= 0) {
      return { ratio: 1.0, status: "fallback" };
    }

    return {
      ratio: Math.min(1.0, Math.max(0, current / freeFlow)),
      status: "live",
    };
  } catch (err) {
    logServerError("tomtom_fetch_failed", err);
    return { ratio: 1.0, status: "fallback" };
  }
}

export async function getOutdoorRadarForUser(params: {
  supabase: SupabaseClient<Database>;
  userId: string;
  lat: number;
  lon: number;
  minRideHours: number;
  outdoorScoreThreshold: number;
  sleepGuardStart: string;
  sleepGuardEnd: string;
  now?: Date;
}): Promise<OutdoorRadarResult> {
  const now = params.now ?? new Date();
  const [weather, traffic, calendar] = await Promise.all([
    fetchOpenMeteoWithRetry(params.lat, params.lon),
    fetchTomTomTrafficRatio(params.lat, params.lon),
    getMergedFreeBusyForNext7Days(params.supabase, params.userId, now),
  ]);

  const todayIso = getBerlinDateIso(now);
  const currentBerlinHour = getBerlinHour(now);

  const days =
    weather.days.length > 0
      ? computeSevenDayRadar({
          days: weather.days,
          busyIntervals: calendar.busyIntervals,
          trafficRatio: traffic.ratio,
          minRideHours: params.minRideHours,
          outdoorScoreThreshold: params.outdoorScoreThreshold,
          sleepGuardStart: params.sleepGuardStart,
          sleepGuardEnd: params.sleepGuardEnd,
          todayIso,
          currentBerlinHour,
        })
      : [];

  return {
    days,
    today: days.find((d) => d.dateIso === todayIso) ?? days[0] ?? null,
    weatherStatus: weather.status,
    trafficStatus: traffic.status,
    trafficRatio: traffic.ratio,
    calendarStatus: calendar.status,
    calendarProviders: calendar.activeProviders,
    updatedAtIso: weather.fetchedAtIso,
  };
}
