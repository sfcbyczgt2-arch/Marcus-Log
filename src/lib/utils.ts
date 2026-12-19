import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getBerlinDateIso(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

export function getBerlinHour(now: Date = new Date()): number {
  const hourStr = new Intl.DateTimeFormat("de-DE", {
    timeZone: "Europe/Berlin",
    hour: "2-digit",
    hour12: false,
  }).format(now);
  const parsed = Number.parseInt(hourStr, 10);
  return Number.isNaN(parsed) ? 12 : parsed % 24;
}

export function getTimeOfDayGreeting(now: Date = new Date()): {
  greeting: string;
  phase: "morning" | "afternoon" | "evening";
} {
  const hour = getBerlinHour(now);
  if (hour >= 5 && hour < 12) {
    return { greeting: "Guten Morgen", phase: "morning" };
  }
  if (hour >= 12 && hour < 20) {
    return { greeting: "Guten Tag", phase: "afternoon" };
  }
  return { greeting: "Guten Abend", phase: "evening" };
}

export function formatBerlinDateLabel(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("de-DE", {
    timeZone: "Europe/Berlin",
    weekday: "short",
    day: "2-digit",
    month: "short",
  }).format(now);
}

export function getIsoWeekNumber(date: Date = new Date()): {
  year: number;
  week: number;
  weekId: string;
} {
  const berlinIso = getBerlinDateIso(date);
  const [y, m, d] = berlinIso.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(
    ((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7
  );
  const year = utc.getUTCFullYear();
  return {
    year,
    week: weekNo,
    weekId: `${year}-W${String(weekNo).padStart(2, "0")}`,
  };
}

export function formatGermanNumber(
  value: number | null | undefined,
  decimals = 1
): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "–";
  return new Intl.NumberFormat("de-DE", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}
