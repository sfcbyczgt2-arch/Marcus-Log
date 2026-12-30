import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/types/database";
import type { DayMode } from "@/lib/validation/schemas";
import type { DayRadarDto } from "@/lib/outdoor/scoring";
import { logServerError } from "@/lib/security/errors";

export interface TeamFunkPayload {
  date: string;
  day_mode: DayMode;
  mark: string;
  tadej: string;
  weigl: string;
  generated_at: string;
}

function isValidCachedTeamFunk(
  value: Json | null | undefined,
  expectedDate: string,
  expectedMode: DayMode
): value is TeamFunkPayload & { [key: string]: Json | undefined } {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return (
    record.date === expectedDate &&
    record.day_mode === expectedMode &&
    typeof record.mark === "string" &&
    typeof record.tadej === "string" &&
    typeof record.weigl === "string" &&
    typeof record.generated_at === "string"
  );
}

export function synthesizeTeamFunk(params: {
  dateIso: string;
  dayMode: DayMode;
  modality: "strength" | "endurance" | "health";
  sleepHours: number | null;
  restingHr: number | null;
  todayRadar: DayRadarDto | null;
  sleepGuardStart: string;
}): TeamFunkPayload {
  const {
    dateIso,
    dayMode,
    modality,
    sleepHours,
    restingHr,
    todayRadar,
    sleepGuardStart,
  } = params;

  const mark =
    modality === "strength"
      ? dayMode === "home_office"
        ? "Klimmzüge auf Position 1 mit voller Griffkraft, 3s Exzentrik sauber führen. Home-Office-Pausen kurz für Mobilität nutzen."
        : "Heute gilt Qualität vor Tempo: 3s Exzentrik sauber halten, keine Ausweichbewegung im unteren Rücken."
      : "Core-Spannung sauber halten und auf ruhige Atmung achten — die nächste Krafteinheit dankt es dir.";

  let tadej: string;
  if (modality === "endurance") {
    if (todayRadar?.recommendation === "outdoor" && todayRadar.bestWindow) {
      tadej = `Outdoor-Fenster ${todayRadar.bestWindow.startLabel}–${todayRadar.bestWindow.endLabel} Uhr (${todayRadar.displayScore} Pkt). Erste 10 Min. zwingend < 95 W einrollen.`;
    } else {
      tadej =
        todayRadar?.recommendation === "indoor_tacx"
          ? `Heute Indoor Tacx empfohlen (${todayRadar.reason}). Erste 10 Min. < 95 W einrollen, Puls unter 122 bpm deckeln.`
          : "Erste 10 Min. zwingend < 95 W einrollen, danach ruhig im Zielbereich bleiben (Start vor " +
            sleepGuardStart +
            " Uhr).";
    }
  } else {
    tadej =
      todayRadar?.recommendation === "outdoor" && todayRadar.bestWindow
        ? `Rennrad-Bonusfenster heute: ${todayRadar.bestWindow.startLabel}–${todayRadar.bestWindow.endLabel} Uhr (${todayRadar.displayScore} Pkt) — nur locker, kein Druck.`
        : "Heute Beine frisch halten und auf den nächsten Qualitäts-Block sparen.";
  }

  let weigl: string;
  if (sleepHours !== null && sleepHours < 6.5) {
    weigl = `Nur ${sleepHours.toFixed(1).replace(".", ",")} Std. Schlaf — Intensität heute deckeln, Protein-Anker sichern und vor ${sleepGuardStart} Uhr runterfahren.`;
  } else if (restingHr !== null && restingHr >= 62) {
    weigl = `Ruhepuls leicht erhöht (${restingHr} bpm). Locker starten, ausreichend trinken und Schlafschutz priorisieren.`;
  } else if (dayMode === "family_day") {
    weigl =
      "Familientag im Fokus: 2+2-Tellerteilung, 0 ungetrackte Kinderreste und abends ruhig vor 22:15 Uhr zur Ruhe kommen.";
  } else {
    weigl =
      "Schlafschutz ≥ 7,5 Std. vor 22:15 Uhr sichern, Protein gleichmäßig über den Tag verteilen und ausreichend hydrieren.";
  }

  return {
    date: dateIso,
    day_mode: dayMode,
    mark,
    tadej,
    weigl,
    generated_at: new Date().toISOString(),
  };
}

export async function getOrCreateTeamFunk(params: {
  supabase: SupabaseClient<Database>;
  userId: string;
  dateIso: string;
  dayMode: DayMode;
  modality: "strength" | "endurance" | "health";
  sleepHours: number | null;
  restingHr: number | null;
  todayRadar: DayRadarDto | null;
  sleepGuardStart: string;
  cachedValue: Json | null | undefined;
}): Promise<TeamFunkPayload> {
  if (
    isValidCachedTeamFunk(params.cachedValue, params.dateIso, params.dayMode)
  ) {
    return params.cachedValue;
  }

  const synthesized = synthesizeTeamFunk({
    dateIso: params.dateIso,
    dayMode: params.dayMode,
    modality: params.modality,
    sleepHours: params.sleepHours,
    restingHr: params.restingHr,
    todayRadar: params.todayRadar,
    sleepGuardStart: params.sleepGuardStart,
  });

  try {
    await params.supabase.from("daily_context").upsert(
      {
        user_id: params.userId,
        date: params.dateIso,
        day_mode: params.dayMode,
        cached_team_funk_json: synthesized as unknown as Json,
      },
      { onConflict: "user_id,date" }
    );
  } catch (err) {
    logServerError("team_funk_cache_upsert", err);
  }

  return synthesized;
}
