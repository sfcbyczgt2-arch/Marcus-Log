"use server";

import { revalidatePath } from "next/cache";
import { requireAuthorizedUser } from "@/lib/auth/session";
import { recordSecurityAuditEvent } from "@/lib/security/audit-log";
import { toSafeClientError } from "@/lib/security/errors";
import {
  userSettingsUpdateSchema,
  type UserSettingsUpdateInput,
} from "@/lib/validation/schemas";

export interface UpdateUserSettingsResult {
  ok: boolean;
  error?: string;
}

export async function updateUserSettingsAction(
  input: UserSettingsUpdateInput
): Promise<UpdateUserSettingsResult> {
  const { supabase, user } = await requireAuthorizedUser({ skipAutoSeed: true });

  const parsed = userSettingsUpdateSchema.safeParse(input);
  if (!parsed.success) {
    const hasUnknownKey = parsed.error.issues.some(
      (issue) => issue.code === "unrecognized_keys"
    );
    return {
      ok: false,
      error: hasUnknownKey
        ? "Ungültige Eingabe: Unbekannte Felder sind nicht erlaubt."
        : parsed.error.issues[0]?.message ?? "Ungültige Eingaben.",
    };
  }

  const data = parsed.data;
  const nextKeepUrl =
    data.google_keep_list_url && data.google_keep_list_url.trim() !== ""
      ? data.google_keep_list_url.trim()
      : null;

  const { data: currentRow } = await supabase
    .from("user_settings")
    .select("google_keep_list_url")
    .eq("user_id", user.id)
    .maybeSingle();

  const previousKeepUrl = currentRow?.google_keep_list_url ?? null;

  const { error } = await supabase
    .from("user_settings")
    .update({
      display_name: data.display_name,
      timezone: data.timezone,
      target_weight_kg: data.target_weight_kg,
      min_ffm_kg: data.min_ffm_kg,
      target_kfa_pct: data.target_kfa_pct,
      current_ftp_w: data.current_ftp_w,
      target_ftp_w: data.target_ftp_w,
      kcal_rest_min: data.kcal_rest_min,
      kcal_rest_max: data.kcal_rest_max,
      kcal_strict_floor: data.kcal_strict_floor,
      kcal_strength_min: data.kcal_strength_min,
      kcal_strength_max: data.kcal_strength_max,
      kcal_bike_min: data.kcal_bike_min,
      kcal_bike_max: data.kcal_bike_max,
      protein_target_min_g: data.protein_target_min_g,
      protein_target_max_g: data.protein_target_max_g,
      protein_floor_g: data.protein_floor_g,
      google_keep_list_url: nextKeepUrl,
      supermarket_name: data.supermarket_name,
      supermarket_aisle_order_json: data.supermarket_aisle_order_json,
      location_label: data.location_label,
      location_lat: data.location_lat,
      location_lon: data.location_lon,
      min_ride_hours: data.min_ride_hours,
      outdoor_score_threshold: data.outdoor_score_threshold,
      sleep_guard_start: data.sleep_guard_start,
      sleep_guard_end: data.sleep_guard_end,
      medical_orthopedic_notes: data.medical_orthopedic_notes ?? null,
      equipment_notes: data.equipment_notes ?? null,
      theme_preference: data.theme_preference,
    })
    .eq("user_id", user.id);

  if (error) {
    return {
      ok: false,
      error: toSafeClientError(
        error,
        "Einstellungen konnten nicht gespeichert werden. Bitte versuche es erneut.",
        "updateUserSettingsAction"
      ),
    };
  }

  if (previousKeepUrl !== nextKeepUrl) {
    await recordSecurityAuditEvent({
      supabase,
      userId: user.id,
      eventType: "integration_or_secret_changed",
      severity: "info",
      source: "settings_action",
      metadata: { field: "google_keep_list_url" },
    });
  }

  revalidatePath("/einstellungen");
  revalidatePath("/heute");
  revalidatePath("/plan");
  revalidatePath("/kueche");
  revalidatePath("/trends");

  return { ok: true };
}
