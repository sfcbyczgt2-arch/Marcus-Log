/**
 * Privacy-preserving RFC 5545 ICS Free/Busy parser (SPEC.md §3.2).
 * Extracts ONLY `busy` time intervals (`DTSTART`, `DTEND`, `DURATION`, `TRANSP`, `STATUS`, `RRULE`).
 * Event titles (`SUMMARY`), descriptions (`DESCRIPTION`), attendees, organizers, and locations
 * are NEVER stored or returned.
 */

export interface BusyInterval {
  startMs: number;
  endMs: number;
}

const MAX_RRULE_ITERATIONS = 400;
const DEFAULT_EVENT_DURATION_MS = 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const BYDAY_MAP: Record<string, number> = {
  SU: 0,
  MO: 1,
  TU: 2,
  WE: 3,
  TH: 4,
  FR: 5,
  SA: 6,
};

/**
 * Computes the UTC timestamp corresponding to a wall-clock date/time in Europe/Berlin.
 */
function berlinWallTimeToUtcMs(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number
): number {
  const approxUtc = Date.UTC(year, month - 1, day, hour, minute, second);
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

  const parts = formatter.formatToParts(new Date(approxUtc));
  const getNum = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value ?? 0);

  const tzAsUtc = Date.UTC(
    getNum("year"),
    getNum("month") - 1,
    getNum("day"),
    getNum("hour") % 24,
    getNum("minute"),
    getNum("second")
  );
  const offsetMs = tzAsUtc - approxUtc;
  return approxUtc - offsetMs;
}

function parseIcsTimestamp(
  rawValue: string,
  paramsUpper: string
): { ms: number; isDateOnly: boolean } | null {
  const value = rawValue.trim();

  // UTC datetime: YYYYMMDDTHHMMSSZ
  const utcMatch = value.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/);
  if (utcMatch) {
    const [, y, mo, d, h, mi, s] = utcMatch;
    return {
      ms: Date.UTC(
        Number(y),
        Number(mo) - 1,
        Number(d),
        Number(h),
        Number(mi),
        Number(s)
      ),
      isDateOnly: false,
    };
  }

  // Local / TZID datetime: YYYYMMDDTHHMMSS (interpreted in Europe/Berlin)
  const localMatch = value.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})$/);
  if (localMatch) {
    const [, y, mo, d, h, mi, s] = localMatch;
    return {
      ms: berlinWallTimeToUtcMs(
        Number(y),
        Number(mo),
        Number(d),
        Number(h),
        Number(mi),
        Number(s)
      ),
      isDateOnly: false,
    };
  }

  // Date-only: YYYYMMDD
  const dateMatch = value.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (dateMatch || paramsUpper.includes("VALUE=DATE")) {
    if (!dateMatch) return null;
    const [, y, mo, d] = dateMatch;
    return {
      ms: berlinWallTimeToUtcMs(Number(y), Number(mo), Number(d), 0, 0, 0),
      isDateOnly: true,
    };
  }

  return null;
}

function parseIcsDurationMs(rawDuration: string): number | null {
  const match = rawDuration
    .trim()
    .match(/^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i);
  if (!match) return null;

  const sign = match[1] === "-" ? -1 : 1;
  const weeks = Number(match[2] ?? 0);
  const days = Number(match[3] ?? 0);
  const hours = Number(match[4] ?? 0);
  const minutes = Number(match[5] ?? 0);
  const seconds = Number(match[6] ?? 0);

  const totalMs =
    ((weeks * 7 + days) * 24 * 60 * 60 + hours * 3600 + minutes * 60 + seconds) *
    1000;
  return totalMs > 0 && sign > 0 ? totalMs : null;
}

function expandRrule(
  baseStartMs: number,
  durationMs: number,
  rruleRaw: string,
  rangeStartMs: number,
  rangeEndMs: number
): BusyInterval[] {
  const rules = new Map<string, string>();
  for (const part of rruleRaw.split(";")) {
    const eq = part.indexOf("=");
    if (eq > 0) {
      rules.set(part.slice(0, eq).trim().toUpperCase(), part.slice(eq + 1).trim().toUpperCase());
    }
  }

  const freq = rules.get("FREQ");
  if (freq !== "DAILY" && freq !== "WEEKLY") {
    return [{ startMs: baseStartMs, endMs: baseStartMs + durationMs }];
  }

  const intervalRaw = Number.parseInt(rules.get("INTERVAL") ?? "1", 10);
  const interval = Number.isFinite(intervalRaw) && intervalRaw > 0 ? intervalRaw : 1;

  const countRaw = rules.has("COUNT")
    ? Number.parseInt(rules.get("COUNT") ?? "", 10)
    : null;
  const maxCount =
    countRaw !== null && Number.isFinite(countRaw) && countRaw > 0
      ? Math.min(countRaw, MAX_RRULE_ITERATIONS)
      : MAX_RRULE_ITERATIONS;

  const untilParsed = rules.has("UNTIL")
    ? parseIcsTimestamp(rules.get("UNTIL") ?? "", "")
    : null;
  const untilMs = untilParsed ? untilParsed.ms : Infinity;
  const effectiveEndMs = Math.min(rangeEndMs, untilMs);

  const results: BusyInterval[] = [];

  if (freq === "DAILY") {
    let emitted = 0;
    let cursorMs = baseStartMs;
    for (let i = 0; i < MAX_RRULE_ITERATIONS; i++) {
      if (cursorMs > effectiveEndMs || emitted >= maxCount) break;
      emitted++;
      if (cursorMs + durationMs > rangeStartMs && cursorMs < rangeEndMs) {
        results.push({ startMs: cursorMs, endMs: cursorMs + durationMs });
      }
      cursorMs += interval * DAY_MS;
    }
    return results;
  }

  // WEEKLY
  const byDayTokens = (rules.get("BYDAY") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s in BYDAY_MAP);

  if (byDayTokens.length === 0) {
    let emitted = 0;
    let cursorMs = baseStartMs;
    for (let i = 0; i < MAX_RRULE_ITERATIONS; i++) {
      if (cursorMs > effectiveEndMs || emitted >= maxCount) break;
      emitted++;
      if (cursorMs + durationMs > rangeStartMs && cursorMs < rangeEndMs) {
        results.push({ startMs: cursorMs, endMs: cursorMs + durationMs });
      }
      cursorMs += interval * 7 * DAY_MS;
    }
    return results;
  }

  const targetWeekdays = new Set(byDayTokens.map((t) => BYDAY_MAP[t]));
  let emitted = 0;
  let dayOffset = 0;
  const baseDateUtc = new Date(baseStartMs);
  const baseWeekday = baseDateUtc.getUTCDay();

  for (let iter = 0; iter < MAX_RRULE_ITERATIONS; iter++) {
    const candidateMs = baseStartMs + dayOffset * DAY_MS;
    if (candidateMs > effectiveEndMs || emitted >= maxCount) break;

    const weekIndex = Math.floor((dayOffset + baseWeekday) / 7);
    const weekday = (baseWeekday + dayOffset) % 7;

    if (weekIndex % interval === 0 && targetWeekdays.has(weekday)) {
      emitted++;
      if (candidateMs + durationMs > rangeStartMs && candidateMs < rangeEndMs) {
        results.push({ startMs: candidateMs, endMs: candidateMs + durationMs });
      }
    }

    dayOffset += 1;
  }

  return results;
}

export function mergeBusyIntervals(intervals: BusyInterval[]): BusyInterval[] {
  const valid = intervals
    .filter((iv) => Number.isFinite(iv.startMs) && Number.isFinite(iv.endMs) && iv.endMs > iv.startMs)
    .sort((a, b) => a.startMs - b.startMs);

  if (valid.length === 0) return [];

  const merged: BusyInterval[] = [{ ...valid[0] }];
  for (let i = 1; i < valid.length; i++) {
    const current = valid[i];
    const last = merged[merged.length - 1];
    if (current.startMs <= last.endMs) {
      last.endMs = Math.max(last.endMs, current.endMs);
    } else {
      merged.push({ ...current });
    }
  }
  return merged;
}

export function extractBusyIntervalsFromIcs(
  icsText: string,
  rangeStartMs: number,
  rangeEndMs: number
): BusyInterval[] {
  if (!icsText || !icsText.includes("BEGIN:VEVENT")) return [];

  // RFC 5545 line unfolding
  const unfolded = icsText.replace(/\r?\n[ \t]/g, "");
  const lines = unfolded.split(/\r?\n/);

  const rawIntervals: BusyInterval[] = [];
  let inEvent = false;
  let dtStart: { ms: number; isDateOnly: boolean } | null = null;
  let dtEnd: { ms: number; isDateOnly: boolean } | null = null;
  let durationMs: number | null = null;
  let transp = "OPAQUE";
  let status = "CONFIRMED";
  let rrule: string | null = null;

  const flushEvent = () => {
    if (!dtStart) return;
    if (status === "CANCELLED" || transp === "TRANSPARENT") return;

    let computedDurationMs = durationMs;
    if (computedDurationMs === null) {
      if (dtEnd && dtEnd.ms > dtStart.ms) {
        computedDurationMs = dtEnd.ms - dtStart.ms;
      } else if (dtStart.isDateOnly) {
        computedDurationMs = DAY_MS;
      } else {
        computedDurationMs = DEFAULT_EVENT_DURATION_MS;
      }
    }

    const expanded = rrule
      ? expandRrule(dtStart.ms, computedDurationMs, rrule, rangeStartMs, rangeEndMs)
      : [{ startMs: dtStart.ms, endMs: dtStart.ms + computedDurationMs }];

    for (const iv of expanded) {
      if (iv.endMs <= rangeStartMs || iv.startMs >= rangeEndMs) continue;
      rawIntervals.push({
        startMs: Math.max(rangeStartMs, iv.startMs),
        endMs: Math.min(rangeEndMs, iv.endMs),
      });
    }
  };

  for (const line of lines) {
    const upperLine = line.trim().toUpperCase();
    if (upperLine === "BEGIN:VEVENT") {
      inEvent = true;
      dtStart = null;
      dtEnd = null;
      durationMs = null;
      transp = "OPAQUE";
      status = "CONFIRMED";
      rrule = null;
      continue;
    }

    if (upperLine === "END:VEVENT") {
      if (inEvent) {
        flushEvent();
      }
      inEvent = false;
      continue;
    }

    if (!inEvent) continue;

    const colonIdx = line.indexOf(":");
    if (colonIdx <= 0) continue;

    const rawNameAndParams = line.slice(0, colonIdx);
    const rawValue = line.slice(colonIdx + 1);
    const semiIdx = rawNameAndParams.indexOf(";");
    const propName = (semiIdx >= 0 ? rawNameAndParams.slice(0, semiIdx) : rawNameAndParams)
      .trim()
      .toUpperCase();
    const paramsUpper = semiIdx >= 0 ? rawNameAndParams.slice(semiIdx + 1).toUpperCase() : "";

    // Explicitly ignore SUMMARY, DESCRIPTION, ATTENDEE, ORGANIZER, LOCATION (privacy rule)
    switch (propName) {
      case "DTSTART":
        dtStart = parseIcsTimestamp(rawValue, paramsUpper);
        break;
      case "DTEND":
        dtEnd = parseIcsTimestamp(rawValue, paramsUpper);
        break;
      case "DURATION":
        durationMs = parseIcsDurationMs(rawValue);
        break;
      case "TRANSP":
        transp = rawValue.trim().toUpperCase();
        break;
      case "STATUS":
        status = rawValue.trim().toUpperCase();
        break;
      case "RRULE":
        rrule = rawValue.trim();
        break;
      default:
        break;
    }
  }

  return mergeBusyIntervals(rawIntervals);
}
