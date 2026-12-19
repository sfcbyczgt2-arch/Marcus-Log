import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/types/database";
import { logServerError } from "@/lib/security/errors";
import {
  MARCUS_EXERCISE_CATALOG_SEED,
  MARCUS_RECIPES_SEED,
  MARCUS_USER_SETTINGS_SEED,
} from "./marcus-seed-data";

export interface SeedResult {
  seededSettings: boolean;
  seededExercises: number;
  seededRecipes: number;
}

/**
 * Idempotently seeds `user_settings`, `exercise_catalog` (20 exercises),
 * and `recipes` (8 favorite classics) for the given user.
 * Safe to call repeatedly without duplicating or overwriting user edits.
 */
export async function seedUserData(
  supabase: SupabaseClient<Database>,
  userId: string
): Promise<SeedResult> {
  const { error: settingsError } = await supabase
    .from("user_settings")
    .upsert(
      {
        user_id: userId,
        ...MARCUS_USER_SETTINGS_SEED,
      },
      { onConflict: "user_id", ignoreDuplicates: true }
    );

  if (settingsError) {
    logServerError("seed_user_settings", settingsError);
    throw new Error("Initialisierung von user_settings fehlgeschlagen.");
  }

  const exerciseRows = MARCUS_EXERCISE_CATALOG_SEED.map((item) => ({
    user_id: userId,
    ...item,
  }));

  const { error: exerciseError } = await supabase
    .from("exercise_catalog")
    .upsert(exerciseRows, {
      onConflict: "user_id,category,name",
      ignoreDuplicates: true,
    });

  if (exerciseError) {
    logServerError("seed_exercise_catalog", exerciseError);
    throw new Error("Initialisierung von exercise_catalog fehlgeschlagen.");
  }

  const recipeRows = MARCUS_RECIPES_SEED.map((recipe) => ({
    user_id: userId,
    ...recipe,
    ingredients_json: recipe.ingredients_json as unknown as NonNullable<Json>,
  }));

  const { error: recipeError } = await supabase
    .from("recipes")
    .upsert(recipeRows, {
      onConflict: "user_id,slug",
      ignoreDuplicates: true,
    });

  if (recipeError) {
    logServerError("seed_recipes", recipeError);
    throw new Error("Initialisierung von recipes fehlgeschlagen.");
  }

  return {
    seededSettings: true,
    seededExercises: exerciseRows.length,
    seededRecipes: recipeRows.length,
  };
}

/**
 * Fast-path check executed on authenticated server routes:
 * if `user_settings` has not been created yet, runs `seedUserData` once.
 */
export async function ensureUserSeeded(
  supabase: SupabaseClient<Database>,
  userId: string
): Promise<void> {
  const { data: existingSettings, error } = await supabase
    .from("user_settings")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    logServerError("ensure_user_seeded", error);
    throw new Error("Initialisierung der Nutzerdaten fehlgeschlagen.");
  }

  if (!existingSettings) {
    await seedUserData(supabase, userId);
  }
}
