import type { Database, Json } from "@/types/database";

type UserSettingsRow = Database["public"]["Tables"]["user_settings"]["Row"];
type ExerciseCatalogRow = Database["public"]["Tables"]["exercise_catalog"]["Row"];
type RecipeRow = Database["public"]["Tables"]["recipes"]["Row"];
type EncryptedIntegrationRow =
  Database["public"]["Tables"]["encrypted_integrations"]["Row"];

/**
 * Explicit column projections for Supabase queries (Zero-Trust §3).
 * Never use wildcard selects or serialize raw DB rows into Client Components.
 */
export const USER_SETTINGS_FORM_SELECT =
  "display_name, timezone, target_weight_kg, min_ffm_kg, target_kfa_pct, current_ftp_w, target_ftp_w, kcal_rest_min, kcal_rest_max, kcal_strict_floor, kcal_strength_min, kcal_strength_max, kcal_bike_min, kcal_bike_max, protein_target_min_g, protein_target_max_g, protein_floor_g, google_keep_list_url, supermarket_name, supermarket_aisle_order_json, location_label, location_lat, location_lon, min_ride_hours, outdoor_score_threshold, sleep_guard_start, sleep_guard_end, medical_orthopedic_notes, equipment_notes, theme_preference" as const;

export const USER_SETTINGS_HEUTE_SELECT =
  "display_name, default_weekday_modes_json, baseline_weight_kg, target_weight_kg, baseline_ffm_kg, min_ffm_kg, baseline_kfa_pct, target_kfa_pct, current_ftp_w, target_ftp_w, kcal_rest_min, kcal_rest_max, kcal_strict_floor, kcal_strength_min, kcal_strength_max, kcal_bike_min, kcal_bike_max, protein_target_min_g, protein_target_max_g, sleep_guard_start, sleep_guard_end, location_label, location_lat, location_lon, outdoor_score_threshold, min_ride_hours" as const;

export const DAILY_CONTEXT_HEUTE_SELECT =
  "day_mode, stoic_mantra, cached_team_funk_json" as const;

export const USER_SETTINGS_TRENDS_SELECT =
  "baseline_weight_kg, target_weight_kg, weight_corridor_min_kg, weight_corridor_max_kg, baseline_ffm_kg, min_ffm_kg, baseline_kfa_pct, target_kfa_pct, current_ftp_w, target_ftp_w, long_term_ftp_min_w, long_term_ftp_max_w" as const;

export const EXERCISE_CATALOG_SELECT =
  "id, category, order_index, name, default_sets, default_reps_or_duration, rest_seconds, current_load_or_level, target_progression, technique_cues" as const;

export const RECIPE_FAVORITE_SELECT =
  "id, title, cuisine, prep_minutes, servings_base, uses_thermomix, family_friendly, low_carb, is_favorite, est_kcal, est_protein_g, est_carbs_g, est_fat_g, ingredients_json, steps_md, family_portion_tip" as const;

export const ENCRYPTED_INTEGRATIONS_STATUS_SELECT =
  "provider, status, last_synced_at, error_summary" as const;

export const DAILY_METRICS_HEUTE_SELECT =
  "date, weight_kg, body_fat_pct, muscle_mass_kg, resting_hr, hrv, sleep_hours, sleep_quality" as const;

export const SYNCED_WORKOUT_HEUTE_SELECT =
  "id, sport_type, started_at, duration_sec, distance_m, avg_hr, max_hr, avg_watts, normalized_power, tss, warmup_10m_avg_watts, calories" as const;

export const MEAL_LOG_HEUTE_SELECT =
  "id, date, slot, source, title, est_kcal, est_protein_g" as const;

export const PLANNED_SESSION_HEUTE_SELECT =
  "id, date, day_label, modality, unit_label, details_compact, completed, rpe, notes, compliance_kcal, compliance_protein, compliance_no_leftovers, linked_workout_id" as const;

export interface UserSettingsFormDto {
  display_name: string;
  timezone: string;
  target_weight_kg: number;
  min_ffm_kg: number;
  target_kfa_pct: number;
  current_ftp_w: number;
  target_ftp_w: number;
  kcal_rest_min: number;
  kcal_rest_max: number;
  kcal_strict_floor: number;
  kcal_strength_min: number;
  kcal_strength_max: number;
  kcal_bike_min: number;
  kcal_bike_max: number;
  protein_target_min_g: number;
  protein_target_max_g: number;
  protein_floor_g: number;
  google_keep_list_url: string | null;
  supermarket_name: string;
  supermarket_aisle_order_json: NonNullable<Json>;
  location_label: string;
  location_lat: number;
  location_lon: number;
  min_ride_hours: number;
  outdoor_score_threshold: number;
  sleep_guard_start: string;
  sleep_guard_end: string;
  medical_orthopedic_notes: string | null;
  equipment_notes: string | null;
  theme_preference: string;
}

export interface ExerciseCatalogDto {
  id: string;
  category: string;
  order_index: number;
  name: string;
  default_sets: number | null;
  default_reps_or_duration: string;
  rest_seconds: number | null;
  current_load_or_level: string | null;
  target_progression: string | null;
  technique_cues: string | null;
}

export interface RecipeFavoriteDto {
  id: string;
  title: string;
  cuisine: string;
  prep_minutes: number;
  servings_base: number;
  uses_thermomix: boolean;
  family_friendly: boolean;
  low_carb: boolean;
  is_favorite: boolean;
  est_kcal: number;
  est_protein_g: number;
  est_carbs_g: number | null;
  est_fat_g: number | null;
  ingredients_json: NonNullable<Json>;
  steps_md: string;
  family_portion_tip: string | null;
}

export function toUserSettingsFormDto(
  row: Pick<UserSettingsRow, keyof UserSettingsFormDto>
): UserSettingsFormDto {
  return {
    display_name: row.display_name,
    timezone: row.timezone,
    target_weight_kg: row.target_weight_kg,
    min_ffm_kg: row.min_ffm_kg,
    target_kfa_pct: row.target_kfa_pct,
    current_ftp_w: row.current_ftp_w,
    target_ftp_w: row.target_ftp_w,
    kcal_rest_min: row.kcal_rest_min,
    kcal_rest_max: row.kcal_rest_max,
    kcal_strict_floor: row.kcal_strict_floor,
    kcal_strength_min: row.kcal_strength_min,
    kcal_strength_max: row.kcal_strength_max,
    kcal_bike_min: row.kcal_bike_min,
    kcal_bike_max: row.kcal_bike_max,
    protein_target_min_g: row.protein_target_min_g,
    protein_target_max_g: row.protein_target_max_g,
    protein_floor_g: row.protein_floor_g,
    google_keep_list_url: row.google_keep_list_url,
    supermarket_name: row.supermarket_name,
    supermarket_aisle_order_json: row.supermarket_aisle_order_json,
    location_label: row.location_label,
    location_lat: row.location_lat,
    location_lon: row.location_lon,
    min_ride_hours: row.min_ride_hours,
    outdoor_score_threshold: row.outdoor_score_threshold,
    sleep_guard_start: row.sleep_guard_start,
    sleep_guard_end: row.sleep_guard_end,
    medical_orthopedic_notes: row.medical_orthopedic_notes,
    equipment_notes: row.equipment_notes,
    theme_preference: row.theme_preference,
  };
}

export function toExerciseCatalogDto(
  row: Pick<ExerciseCatalogRow, keyof ExerciseCatalogDto>
): ExerciseCatalogDto {
  return {
    id: row.id,
    category: row.category,
    order_index: row.order_index,
    name: row.name,
    default_sets: row.default_sets,
    default_reps_or_duration: row.default_reps_or_duration,
    rest_seconds: row.rest_seconds,
    current_load_or_level: row.current_load_or_level,
    target_progression: row.target_progression,
    technique_cues: row.technique_cues,
  };
}

export function toRecipeFavoriteDto(
  row: Pick<RecipeRow, keyof RecipeFavoriteDto>
): RecipeFavoriteDto {
  return {
    id: row.id,
    title: row.title,
    cuisine: row.cuisine,
    prep_minutes: row.prep_minutes,
    servings_base: row.servings_base,
    uses_thermomix: row.uses_thermomix,
    family_friendly: row.family_friendly,
    low_carb: row.low_carb,
    is_favorite: row.is_favorite,
    est_kcal: row.est_kcal,
    est_protein_g: row.est_protein_g,
    est_carbs_g: row.est_carbs_g,
    est_fat_g: row.est_fat_g,
    ingredients_json: row.ingredients_json,
    steps_md: row.steps_md,
    family_portion_tip: row.family_portion_tip,
  };
}

export interface IntegrationStatusDto {
  provider: string;
  status: string;
  last_synced_at: string | null;
  error_summary: string | null;
}

export function toIntegrationStatusDto(
  row: Pick<EncryptedIntegrationRow, keyof IntegrationStatusDto>
): IntegrationStatusDto {
  return {
    provider: row.provider,
    status: row.status,
    last_synced_at: row.last_synced_at,
    error_summary: row.error_summary,
  };
}

export const USER_SETTINGS_KUECHE_SELECT =
  "supermarket_name, supermarket_aisle_order_json, google_keep_list_url, kcal_rest_min, kcal_rest_max, kcal_strength_min, kcal_strength_max, kcal_bike_min, kcal_bike_max, protein_target_min_g, protein_target_max_g, default_weekday_modes_json" as const;

export const CANTEEN_MENU_SELECT =
  "id, week_id, source_type, parsed_days_json, created_at" as const;

export const SHOPPING_LIST_SELECT =
  "id, title, status, items_json, last_exported_to_keep_at, updated_at" as const;

export const AI_USAGE_SUMMARY_SELECT =
  "prompt_tokens, output_tokens, estimated_cost_eur, created_at" as const;

export interface CanteenMenuDto {
  id: string;
  week_id: string;
  source_type: string;
  parsed_days_json: NonNullable<Json>;
  created_at: string;
}

export interface ShoppingListDto {
  id: string;
  title: string;
  status: string;
  items_json: NonNullable<Json>;
  last_exported_to_keep_at: string | null;
  updated_at: string;
}

export function toCanteenMenuDto(
  row: Pick<
    Database["public"]["Tables"]["canteen_menus"]["Row"],
    keyof CanteenMenuDto
  >
): CanteenMenuDto {
  return {
    id: row.id,
    week_id: row.week_id,
    source_type: row.source_type,
    parsed_days_json: row.parsed_days_json,
    created_at: row.created_at,
  };
}

export function toShoppingListDto(
  row: Pick<
    Database["public"]["Tables"]["shopping_lists"]["Row"],
    keyof ShoppingListDto
  >
): ShoppingListDto {
  return {
    id: row.id,
    title: row.title,
    status: row.status,
    items_json: row.items_json,
    last_exported_to_keep_at: row.last_exported_to_keep_at,
    updated_at: row.updated_at,
  };
}

export const WEEKLY_PLAN_PRINT_SELECT =
  "id, sprint_number, week_id, title, guidelines_line, status, medical_veto_json, joint_findings_json, review_questions_json" as const;

export const COACH_SESSION_SELECT =
  "id, weekly_plan_id, step1_statements_json, step2_discussion_json, follow_up_messages_json, updated_at" as const;

export const PLANNED_SESSION_PRINT_SELECT =
  "date, day_label, modality, unit_label, details_compact, stoic_day_mantra" as const;

