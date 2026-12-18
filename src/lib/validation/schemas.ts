import { z } from "zod";

export const dayModeSchema = z.enum(["office", "home_office", "family_day"]);
export type DayMode = z.infer<typeof dayModeSchema>;

export const themePreferenceSchema = z.enum(["system", "light", "dark"]);
export type ThemePreference = z.infer<typeof themePreferenceSchema>;

export const exerciseCategorySchema = z.enum([
  "strength_a",
  "strength_b",
  "core_finisher",
  "cooldown",
  "alternative",
]);
export type ExerciseCategory = z.infer<typeof exerciseCategorySchema>;

export const edekaAisleSchema = z.enum([
  "1. Obst & Gemüse",
  "2. Fleisch & Fisch (Frischetheke)",
  "3. Kühlung / Molki",
  "4. Tiefkühlkost (TK)",
  "5. Nudeln, Konserven & Trockensortiment",
  "6. Vorrat prüfen",
]);
export type EdekaAisle = z.infer<typeof edekaAisleSchema>;

export const recipeIngredientSchema = z
  .object({
    name: z.string().min(1).max(120),
    amount: z.string().min(1).max(60),
    aisle: edekaAisleSchema,
    optional: z.boolean().optional(),
  })
  .strict();
export type RecipeIngredient = z.infer<typeof recipeIngredientSchema>;

export const dailyContextInputSchema = z
  .object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Datum muss YYYY-MM-DD sein"),
    day_mode: dayModeSchema,
  })
  .strict();

export const googleKeepUrlSchema = z
  .string()
  .trim()
  .refine(
    (val) => {
      if (val === "") return true;
      try {
        const url = new URL(val);
        return url.protocol === "https:" && url.hostname === "keep.google.com";
      } catch {
        return false;
      }
    },
    {
      message:
        "Bitte eine gültige Google-Notizen-HTTPS-URL (z. B. https://keep.google.com/#LIST/...) eingeben.",
    }
  );

export const userSettingsUpdateSchema = z
  .object({
    display_name: z.string().trim().min(1).max(60),
    timezone: z.string().trim().min(3).max(60),
    target_weight_kg: z.number().finite().min(45).max(150),
    min_ffm_kg: z.number().finite().min(35).max(120),
    target_kfa_pct: z.number().finite().min(5).max(40),
    current_ftp_w: z.number().finite().int().min(80).max(500),
    target_ftp_w: z.number().finite().int().min(80).max(550),
    kcal_rest_min: z.number().finite().int().min(1400).max(4000),
    kcal_rest_max: z.number().finite().int().min(1400).max(4200),
    kcal_strict_floor: z.number().finite().int().min(1400).max(3500),
    kcal_strength_min: z.number().finite().int().min(1500).max(4500),
    kcal_strength_max: z.number().finite().int().min(1500).max(4800),
    kcal_bike_min: z.number().finite().int().min(1600).max(5000),
    kcal_bike_max: z.number().finite().int().min(1600).max(5500),
    protein_target_min_g: z.number().finite().int().min(80).max(300),
    protein_target_max_g: z.number().finite().int().min(80).max(320),
    protein_floor_g: z.number().finite().int().min(80).max(280),
    google_keep_list_url: googleKeepUrlSchema.nullable().optional(),
    supermarket_name: z.string().trim().min(2).max(120),
    supermarket_aisle_order_json: z
      .array(z.string().trim().min(2).max(80))
      .min(1)
      .max(12),
    location_label: z.string().trim().min(2).max(120),
    location_lat: z.number().finite().min(-90).max(90),
    location_lon: z.number().finite().min(-180).max(180),
    min_ride_hours: z.number().finite().min(0.5).max(8),
    outdoor_score_threshold: z.number().finite().int().min(0).max(100),
    sleep_guard_start: z.string().regex(/^\d{2}:\d{2}$/, "Format HH:MM"),
    sleep_guard_end: z.string().regex(/^\d{2}:\d{2}$/, "Format HH:MM"),
    medical_orthopedic_notes: z.string().max(2000).nullable().optional(),
    equipment_notes: z.string().max(1000).nullable().optional(),
    theme_preference: themePreferenceSchema,
  })
  .strict()
  .refine((data) => data.kcal_rest_min <= data.kcal_rest_max, {
    message: "Ruhetag Min-Kalorien dürfen Max nicht überschreiten.",
    path: ["kcal_rest_min"],
  })
  .refine((data) => data.kcal_strength_min <= data.kcal_strength_max, {
    message: "Krafttag Min-Kalorien dürfen Max nicht überschreiten.",
    path: ["kcal_strength_min"],
  })
  .refine((data) => data.kcal_bike_min <= data.kcal_bike_max, {
    message: "Radtag Min-Kalorien dürfen Max nicht überschreiten.",
    path: ["kcal_bike_min"],
  })
  .refine((data) => data.protein_target_min_g <= data.protein_target_max_g, {
    message: "Protein-Minimum darf Ziel-Maximum nicht überschreiten.",
    path: ["protein_target_min_g"],
  });

export type UserSettingsUpdateInput = z.infer<typeof userSettingsUpdateSchema>;

export const healthResponseSchema = z
  .object({
    status: z.enum(["ok", "degraded"]),
    database: z.enum(["reachable", "degraded"]),
    timestamp: z.string(),
  })
  .strict();
