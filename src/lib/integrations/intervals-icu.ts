import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/types/database";
import { buildAad, decryptSecret } from "@/lib/crypto";
import { logServerError } from "@/lib/security/errors";
import { getBerlinDateIso } from "@/lib/utils";

export interface IntervalsIcuSecretPayload {
  provider: "intervals_icu";
  athleteId: string;
  apiKey: string;
}

interface IntervalsActivity {
  id: string | number;
  start_date_local?: string;
  start_date?: string;
  type?: string;
  moving_time?: number;
  elapsed_time?: number;
  distance?: number;
  icu_training_load?: number;
  icu_intensity?: number;
  icu_weighted_avg_watts?: number;
  icu_average_watts?: number;
  average_heartrate?: number;
  max_heartrate?: number;
  calories?: number;
  name?: string;
}

interface IntervalsWellness {
  id: string; // "YYYY-MM-DD"
  restingHR?: number | null;
  hrv?: number | null;
  sleepSecs?: number | null;
  sleepQuality?: number | null;
  kcalConsumed?: number | null;
  weight?: number | null;
}

interface IntervalsStreamEntry {
  type?: string;
  data?: number[];
}

/**
 * Pure helper to calculate average watts during the first 10 minutes (0–600 s)
 * for Tadej Pogačar's warm-up rule (< 95 W).
 */
export function computeFirst10MinAvgWatts(
  wattsStream: number[] | null | undefined,
  timeStream?: number[] | null
): number | null {
  if (!Array.isArray(wattsStream) || wattsStream.length === 0) return null;

  const samples: number[] = [];
  if (Array.isArray(timeStream) && timeStream.length === wattsStream.length) {
    for (let i = 0; i < wattsStream.length; i++) {
      const t = timeStream[i];
      const w = wattsStream[i];
      if (typeof t === "number" && t >= 0 && t <= 600 && typeof w === "number" && Number.isFinite(w) && w >= 0) {
        samples.push(w);
      }
      if (typeof t === "number" && t > 600) break;
    }
  } else {
    const end = Math.min(600, wattsStream.length);
    for (let i = 0; i < end; i++) {
      const w = wattsStream[i];
      if (typeof w === "number" && Number.isFinite(w) && w >= 0) {
        samples.push(w);
      }
    }
  }

  if (samples.length < 60) return null;
  const sum = samples.reduce((acc, v) => acc + v, 0);
  return Math.round(sum / samples.length);
}

function isCyclingSport(sportType: string): boolean {
  const lower = sportType.toLowerCase();
  return (
    lower.includes("ride") ||
    lower.includes("cycl") ||
    lower.includes("bike") ||
    lower.includes("virtualride")
  );
}

function mapSleepQuality(rawQuality: number | null | undefined): number | null {
  if (typeof rawQuality !== "number" || !Number.isFinite(rawQuality)) return null;
  // Intervals.icu uses 1 (great) .. 4 (poor) or 1..100 depending on source
  if (rawQuality >= 1 && rawQuality <= 4) {
    const mapped = [10, 8, 5, 3][Math.round(rawQuality) - 1] ?? null;
    return mapped;
  }
  if (rawQuality > 4 && rawQuality <= 10) {
    return Math.round(rawQuality);
  }
  if (rawQuality > 10 && rawQuality <= 100) {
    return Math.max(1, Math.min(10, Math.round(rawQuality / 10)));
  }
  return null;
}

function addDaysIso(baseDateIso: string, deltaDays: number): string {
  const [y, m, d] = baseDateIso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays, 12, 0, 0));
  return dt.toISOString().slice(0, 10);
}

export interface IntervalsSyncResult {
  ok: boolean;
  syncedWorkouts: number;
  syncedWellnessDays: number;
  error?: string;
}

/**
 * Syncs workouts (including 10-min warm-up average watts) and wellness metrics
 * from Intervals.icu into `synced_workouts` and `daily_metrics`.
 * Preserves Withings body-composition values from `apple_health_webhook`.
 */
export async function syncIntervalsIcuForUser(
  supabase: SupabaseClient<Database>,
  userId: string,
  options?: { lookbackDays?: number }
): Promise<IntervalsSyncResult> {
  const lookbackDays = Math.max(1, Math.min(30, options?.lookbackDays ?? 14));

  const { data: integration, error: loadErr } = await supabase
    .from("encrypted_integrations")
    .select("encrypted_payload, status")
    .eq("user_id", userId)
    .eq("provider", "intervals_icu")
    .maybeSingle();

  if (loadErr || !integration) {
    return {
      ok: false,
      syncedWorkouts: 0,
      syncedWellnessDays: 0,
      error: "Intervals.icu ist nicht verbunden.",
    };
  }

  let creds: IntervalsIcuSecretPayload;
  try {
    const aad = buildAad(userId, "encrypted_integrations", "encrypted_payload");
    creds = JSON.parse(
      decryptSecret(integration.encrypted_payload, aad)
    ) as IntervalsIcuSecretPayload;
  } catch (err) {
    logServerError("intervals_decrypt_creds", err);
    return {
      ok: false,
      syncedWorkouts: 0,
      syncedWellnessDays: 0,
      error: "Gespeicherte Zugangsdaten konnten nicht entschlüsselt werden.",
    };
  }

  if (
    creds.provider !== "intervals_icu" ||
    !/^i?\d{1,12}$/.test(creds.athleteId) ||
    !creds.apiKey
  ) {
    return {
      ok: false,
      syncedWorkouts: 0,
      syncedWellnessDays: 0,
      error: "Ungültige Intervals.icu Konfiguration.",
    };
  }

  const newestIso = getBerlinDateIso();
  const oldestIso = addDaysIso(newestIso, -lookbackDays);
  const basicAuth = Buffer.from(`API_KEY:${creds.apiKey}`, "utf8").toString("base64");
  const headers = {
    Authorization: `Basic ${basicAuth}`,
    Accept: "application/json",
  };
  const baseUrl = `https://intervals.icu/api/v1/athlete/${creds.athleteId}`;

  try {
    const [activitiesRes, wellnessRes] = await Promise.all([
      fetch(`${baseUrl}/activities?oldest=${oldestIso}&newest=${newestIso}`, {
        method: "GET",
        headers,
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      }),
      fetch(`${baseUrl}/wellness?oldest=${oldestIso}&newest=${newestIso}`, {
        method: "GET",
        headers,
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      }),
    ]);

    if (!activitiesRes.ok || !wellnessRes.ok) {
      const status = !activitiesRes.ok ? activitiesRes.status : wellnessRes.status;
      logServerError("intervals_upstream_http", { status });
      await supabase
        .from("encrypted_integrations")
        .update({
          status: "error",
          error_summary: `Synchronisation fehlgeschlagen (HTTP ${status}).`,
        })
        .eq("user_id", userId)
        .eq("provider", "intervals_icu");

      return {
        ok: false,
        syncedWorkouts: 0,
        syncedWellnessDays: 0,
        error: "Intervals.icu hat die Anfrage abgelehnt. Bitte Athlete-ID und API-Key prüfen.",
      };
    }

    const activities = (await activitiesRes.json()) as IntervalsActivity[];
    const wellnessList = (await wellnessRes.json()) as IntervalsWellness[];

    // Fetch warm-up power stream for up to the 3 most recent cycling rides
    const cyclingSorted = [...(Array.isArray(activities) ? activities : [])]
      .filter((a) => isCyclingSport(String(a.type ?? "")))
      .sort((a, b) =>
        String(b.start_date_local ?? b.start_date ?? "").localeCompare(
          String(a.start_date_local ?? a.start_date ?? "")
        )
      )
      .slice(0, 3);

    const warmupById = new Map<string, number | null>();
    for (const ride of cyclingSorted) {
      const rideId = String(ride.id);
      if (!/^[a-zA-Z0-9_-]{1,64}$/.test(rideId)) continue;
      try {
        const streamRes = await fetch(
          `${baseUrl}/activities/${encodeURIComponent(rideId)}/streams?types=watts,time`,
          {
            method: "GET",
            headers,
            redirect: "error",
            cache: "no-store",
            signal: AbortSignal.timeout(6000),
          }
        );
        if (streamRes.ok) {
          const streams = (await streamRes.json()) as IntervalsStreamEntry[];
          const watts = streams.find((s) => s.type === "watts")?.data;
          const time = streams.find((s) => s.type === "time")?.data;
          warmupById.set(rideId, computeFirst10MinAvgWatts(watts, time));
        }
      } catch {
        // Non-fatal: continue without warm-up stream
      }
    }

    let syncedWorkouts = 0;
    const kcalByDate = new Map<string, number>();

    for (const act of Array.isArray(activities) ? activities : []) {
      const externalId = String(act.id ?? "").trim();
      const startedAtRaw = act.start_date ?? act.start_date_local;
      if (!externalId || !startedAtRaw) continue;

      const startedDateIso = (act.start_date_local ?? startedAtRaw).slice(0, 10);
      if (typeof act.calories === "number" && act.calories > 0) {
        kcalByDate.set(
          startedDateIso,
          (kcalByDate.get(startedDateIso) ?? 0) + Math.round(act.calories)
        );
      }

      const rawSummary = {
        name: typeof act.name === "string" ? act.name.slice(0, 120) : null,
        sport: typeof act.type === "string" ? act.type.slice(0, 40) : null,
        date_local: startedDateIso,
      } satisfies Json;

      const { data: upsertedWorkout, error: wErr } = await supabase
        .from("synced_workouts")
        .upsert(
          {
            user_id: userId,
            external_id: externalId,
            started_at: new Date(startedAtRaw).toISOString(),
            sport_type: String(act.type ?? "Workout").slice(0, 60),
            duration_sec:
              typeof act.moving_time === "number"
                ? Math.round(act.moving_time)
                : typeof act.elapsed_time === "number"
                  ? Math.round(act.elapsed_time)
                  : null,
            distance_m:
              typeof act.distance === "number" ? Number(act.distance.toFixed(2)) : null,
            tss:
              typeof act.icu_training_load === "number"
                ? Number(act.icu_training_load.toFixed(2))
                : null,
            intensity_factor:
              typeof act.icu_intensity === "number"
                ? Number((act.icu_intensity > 2 ? act.icu_intensity / 100 : act.icu_intensity).toFixed(3))
                : null,
            normalized_power:
              typeof act.icu_weighted_avg_watts === "number"
                ? Math.round(act.icu_weighted_avg_watts)
                : null,
            avg_watts:
              typeof act.icu_average_watts === "number"
                ? Math.round(act.icu_average_watts)
                : null,
            warmup_10m_avg_watts: warmupById.get(externalId) ?? null,
            avg_hr:
              typeof act.average_heartrate === "number"
                ? Math.round(act.average_heartrate)
                : null,
            max_hr:
              typeof act.max_heartrate === "number"
                ? Math.round(act.max_heartrate)
                : null,
            calories:
              typeof act.calories === "number" ? Math.round(act.calories) : null,
            raw_summary_json: rawSummary,
          },
          { onConflict: "user_id,external_id" }
        )
        .select("id")
        .single();

      if (!wErr && upsertedWorkout) {
        syncedWorkouts += 1;
        // Link matching planned session for the same local date if unlinked
        await supabase
          .from("planned_sessions")
          .update({
            completed: true,
            linked_workout_id: upsertedWorkout.id,
          })
          .eq("user_id", userId)
          .eq("date", startedDateIso)
          .is("linked_workout_id", null);
      }
    }

    // Merge wellness metrics while preserving Withings body-comp fields
    let syncedWellnessDays = 0;
    const wellnessRows = Array.isArray(wellnessList) ? wellnessList : [];
    const datesToMerge = new Set<string>([
      ...wellnessRows.map((w) => w.id).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)),
      ...kcalByDate.keys(),
    ]);

    if (datesToMerge.size > 0) {
      const { data: existingMetrics } = await supabase
        .from("daily_metrics")
        .select("date, weight_kg, body_fat_pct, muscle_mass_kg, source")
        .eq("user_id", userId)
        .in("date", [...datesToMerge]);

      const existingByDate = new Map(
        (existingMetrics ?? []).map((m) => [m.date, m])
      );
      const wellnessByDate = new Map(wellnessRows.map((w) => [w.id, w]));

      for (const dateIso of datesToMerge) {
        const w = wellnessByDate.get(dateIso);
        const existing = existingByDate.get(dateIso);
        const activeKcal = kcalByDate.get(dateIso);
        const sleepHours =
          w && typeof w.sleepSecs === "number" && w.sleepSecs > 0
            ? Number((w.sleepSecs / 3600).toFixed(2))
            : undefined;
        const sleepQuality = w ? mapSleepQuality(w.sleepQuality) : null;

        const updatePayload: Database["public"]["Tables"]["daily_metrics"]["Insert"] = {
          user_id: userId,
          date: dateIso,
          resting_hr:
            w && typeof w.restingHR === "number" && w.restingHR > 0
              ? Math.round(w.restingHR)
              : null,
          hrv:
            w && typeof w.hrv === "number" && w.hrv > 0
              ? Number(w.hrv.toFixed(2))
              : null,
          sleep_hours: sleepHours ?? null,
          sleep_quality: sleepQuality,
          active_kcal: activeKcal ?? null,
          source: existing?.source ?? "intervals_icu",
        };

        // Keep Apple Health / Withings body composition untouched
        if (existing?.source === "apple_health_webhook") {
          updatePayload.weight_kg = existing.weight_kg;
          updatePayload.body_fat_pct = existing.body_fat_pct;
          updatePayload.muscle_mass_kg = existing.muscle_mass_kg;
        } else if (existing?.weight_kg != null) {
          updatePayload.weight_kg = existing.weight_kg;
          updatePayload.body_fat_pct = existing.body_fat_pct;
          updatePayload.muscle_mass_kg = existing.muscle_mass_kg;
        }

        const { error: mErr } = await supabase
          .from("daily_metrics")
          .upsert(updatePayload, { onConflict: "user_id,date" });

        if (!mErr) {
          syncedWellnessDays += 1;
        }
      }
    }

    await supabase
      .from("encrypted_integrations")
      .update({
        status: "connected",
        last_synced_at: new Date().toISOString(),
        error_summary: null,
      })
      .eq("user_id", userId)
      .eq("provider", "intervals_icu");

    return {
      ok: true,
      syncedWorkouts,
      syncedWellnessDays,
    };
  } catch (err) {
    logServerError("intervals_sync_exception", err);
    return {
      ok: false,
      syncedWorkouts: 0,
      syncedWellnessDays: 0,
      error: "Intervals.icu ist derzeit nicht erreichbar. Später erneut versuchen.",
    };
  }
}
