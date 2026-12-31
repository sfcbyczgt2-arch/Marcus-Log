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

export const appleHealthWebhookSchema = z
  .object({
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Datum muss YYYY-MM-DD sein")
      .optional(),
    weight_kg: z.number().finite().min(40).max(160).optional(),
    body_fat_pct: z.number().finite().min(3).max(55).optional(),
    muscle_mass_kg: z.number().finite().min(25).max(110).optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.weight_kg !== undefined ||
      data.body_fat_pct !== undefined ||
      data.muscle_mass_kg !== undefined,
    { message: "Mindestens ein Körperwert ist erforderlich." }
  );

export type AppleHealthWebhookInput = z.infer<typeof appleHealthWebhookSchema>;

export const intervalsIcuConnectSchema = z
  .object({
    athlete_id: z
      .string()
      .trim()
      .regex(/^i?\d{1,12}$/, "Ungültige Intervals.icu Athlete-ID (z. B. i12345)."),
    api_key: z.string().trim().min(8, "API-Key ist zu kurz.").max(200),
  })
  .strict();

export const icloudIcsConnectSchema = z
  .object({
    feed_url: z.string().trim().min(10).max(1000),
  })
  .strict();

export const integrationProviderSchema = z.enum([
  "intervals_icu",
  "google_calendar",
  "icloud_ics",
  "apple_health_webhook",
]);

export const disconnectIntegrationSchema = z
  .object({
    provider: integrationProviderSchema,
  })
  .strict();

export const quickLogInputSchema = z
  .object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Datum muss YYYY-MM-DD sein"),
    rpe: z.number().finite().int().min(1).max(10),
    notes: z.string().trim().max(500).optional(),
    compliance_kcal: z.boolean(),
    compliance_protein: z.boolean(),
    compliance_no_leftovers: z.boolean(),
    completed: z.boolean(),
  })
  .strict();

export type QuickLogInput = z.infer<typeof quickLogInputSchema>;

export const quickMealPresetKeySchema = z.enum([
  "skyr_bowl",
  "metabolismus_ruehrei",
  "isoclear_whey",
]);
export type QuickMealPresetKey = z.infer<typeof quickMealPresetKeySchema>;

export const quickMealPresetInputSchema = z
  .object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Datum muss YYYY-MM-DD sein"),
    preset: quickMealPresetKeySchema,
  })
  .strict();

export const removeMealLogInputSchema = z
  .object({
    id: z.string().uuid("Ungültige Mahlzeit-ID."),
  })
  .strict();

// ---------------------------------------------------------------------------
// Milestone 3: Küche (Kantinen-Berater, Ad-hoc-Rezepte, Ernährungsplan, Einkauf)
// ---------------------------------------------------------------------------

export const confidenceLevelSchema = z.enum(["high", "medium", "low"]);
export type ConfidenceLevel = z.infer<typeof confidenceLevelSchema>;

export const recipeCuisineSchema = z.enum([
  "Französisch",
  "Italienisch",
  "Deutsche Landküche",
  "Mediterran",
  "Fitness-Alltag",
]);
export type RecipeCuisine = z.infer<typeof recipeCuisineSchema>;

export const portionModeSchema = z.enum([
  "single",
  "meal_prep_2",
  "family_2_plus_2",
  "guests_4",
]);
export type PortionMode = z.infer<typeof portionModeSchema>;

export const canteenDishSchema = z
  .object({
    name: z.string().trim().min(1).max(160),
    description: z.string().trim().max(320).default(""),
    est_kcal: z.number().finite().int().min(50).max(2500),
    est_protein_g: z.number().finite().int().min(0).max(180),
    est_carbs_g: z.number().finite().int().min(0).max(250),
    est_fat_g: z.number().finite().int().min(0).max(180),
    confidence: confidenceLevelSchema,
    macro_trap: z.string().trim().max(200).nullable().default(null),
    is_winner: z.boolean().default(false),
  })
  .strict();
export type CanteenDish = z.infer<typeof canteenDishSchema>;

export const canteenDaySchema = z
  .object({
    day_label: z.string().trim().min(1).max(40),
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable()
      .default(null),
    winner_name: z.string().trim().min(1).max(160),
    salad_bar_tip: z.string().trim().min(1).max(280),
    coach_note: z.string().trim().max(320).default(""),
    dishes: z.array(canteenDishSchema).min(1).max(8),
  })
  .strict();
export type CanteenDay = z.infer<typeof canteenDaySchema>;

export const canteenAnalysisResponseSchema = z
  .object({
    summary: z.string().trim().min(1).max(400),
    days: z.array(canteenDaySchema).min(1).max(7),
  })
  .strict();
export type CanteenAnalysisResponse = z.infer<
  typeof canteenAnalysisResponseSchema
>;

export const canteenTextInputSchema = z
  .object({
    menu_text: z.string().trim().min(10, "Bitte mindestens ein Gericht eingeben.").max(8000),
    training_context: z.string().trim().max(300).optional(),
  })
  .strict();

export const logCanteenMealInputSchema = z
  .object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Datum muss YYYY-MM-DD sein"),
    title: z.string().trim().min(1).max(160),
    est_kcal: z.number().finite().int().min(50).max(2500),
    est_protein_g: z.number().finite().int().min(0).max(180),
    est_carbs_g: z.number().finite().int().min(0).max(250).nullable().optional(),
    est_fat_g: z.number().finite().int().min(0).max(180).nullable().optional(),
  })
  .strict();

export const adhocRecipeRequestSchema = z
  .object({
    prompt: z.string().trim().min(3, "Bitte kurz Zutaten oder Wunsch eingeben.").max(1200),
    chips: z.array(z.string().trim().min(1).max(40)).max(8).default([]),
    servings_mode: portionModeSchema.default("single"),
  })
  .strict();
export type AdhocRecipeRequest = z.infer<typeof adhocRecipeRequestSchema>;

export const generatedRecipeSchema = z
  .object({
    title: z.string().trim().min(2).max(120),
    cuisine: z.string().trim().min(2).max(60),
    prep_minutes: z.number().finite().int().min(5).max(180),
    uses_thermomix: z.boolean(),
    family_friendly: z.boolean(),
    low_carb: z.boolean(),
    servings_base: z.number().finite().int().min(1).max(8).default(1),
    est_kcal: z.number().finite().int().min(100).max(2200),
    est_protein_g: z.number().finite().int().min(5).max(160),
    est_carbs_g: z.number().finite().int().min(0).max(250),
    est_fat_g: z.number().finite().int().min(0).max(150),
    ingredients: z.array(recipeIngredientSchema).min(2).max(24),
    steps: z.array(z.string().trim().min(2).max(400)).min(2).max(12),
    family_portion_tip: z.string().trim().max(320).nullable().default(null),
    coach_note: z.string().trim().max(260).nullable().default(null),
  })
  .strict();
export type GeneratedRecipe = z.infer<typeof generatedRecipeSchema>;

export const adhocRecipeResponseSchema = z
  .object({
    detected_ingredients: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
    recipes: z.array(generatedRecipeSchema).min(1).max(3),
  })
  .strict();
export type AdhocRecipeResponse = z.infer<typeof adhocRecipeResponseSchema>;

export const saveGeneratedRecipeInputSchema = z
  .object({
    title: z.string().trim().min(2).max(120),
    cuisine: z.string().trim().min(2).max(60),
    meal_slot: z.enum(["breakfast", "lunch", "dinner", "snack"]).default("dinner"),
    prep_minutes: z.number().finite().int().min(5).max(180),
    servings_base: z.number().finite().int().min(1).max(8).default(1),
    uses_thermomix: z.boolean(),
    family_friendly: z.boolean(),
    low_carb: z.boolean(),
    est_kcal: z.number().finite().int().min(100).max(2200),
    est_protein_g: z.number().finite().int().min(5).max(160),
    est_carbs_g: z.number().finite().int().min(0).max(250).nullable().optional(),
    est_fat_g: z.number().finite().int().min(0).max(150).nullable().optional(),
    ingredients: z.array(recipeIngredientSchema).min(1).max(24),
    steps_md: z.string().trim().min(5).max(4000),
    family_portion_tip: z.string().trim().max(320).nullable().optional(),
  })
  .strict();

export const toggleRecipeFavoriteInputSchema = z
  .object({
    id: z.string().uuid("Ungültige Rezept-ID."),
    is_favorite: z.boolean(),
  })
  .strict();

export const shoppingItemSchema = z
  .object({
    id: z.string().trim().min(1).max(80),
    name: z.string().trim().min(1).max(120),
    amount: z.string().trim().min(1).max(80),
    aisle: edekaAisleSchema,
    checked: z.boolean(),
    source_label: z.string().trim().max(120).optional(),
  })
  .strict();
export type ShoppingItem = z.infer<typeof shoppingItemSchema>;

export const addRecipeToShoppingListSchema = z
  .object({
    recipe_id: z.string().uuid("Ungültige Rezept-ID."),
    portion_mode: portionModeSchema.default("single"),
  })
  .strict();

export const addCustomShoppingItemSchema = z
  .object({
    name: z.string().trim().min(1, "Bitte Artikelnamen eingeben.").max(120),
    amount: z.string().trim().min(1).max(60).default("1x"),
    aisle: edekaAisleSchema.default("1. Obst & Gemüse"),
  })
  .strict();

export const toggleShoppingItemSchema = z
  .object({
    list_id: z.string().uuid("Ungültige Listen-ID."),
    item_id: z.string().trim().min(1).max(80),
    checked: z.boolean(),
  })
  .strict();

export const clearCheckedShoppingItemsSchema = z
  .object({
    list_id: z.string().uuid("Ungültige Listen-ID."),
  })
  .strict();

export const mealPlanDaySchema = z
  .object({
    day_label: z.string().trim().min(1).max(30),
    day_type: z.enum(["Ruhetag", "Krafttag", "Radtag"]),
    kcal_target: z.number().finite().int().min(1400).max(4500),
    protein_target_g: z.number().finite().int().min(100).max(280),
    breakfast: z.string().trim().min(1).max(180),
    lunch: z.string().trim().min(1).max(220),
    dinner: z.string().trim().min(1).max(220),
    snack_or_timing: z.string().trim().max(220).default(""),
  })
  .strict();
export type MealPlanDay = z.infer<typeof mealPlanDaySchema>;

export const weeklyMealPlanResponseSchema = z
  .object({
    week_focus: z.string().trim().min(1).max(280),
    days: z.array(mealPlanDaySchema).min(5).max(7),
  })
  .strict();
export type WeeklyMealPlanResponse = z.infer<
  typeof weeklyMealPlanResponseSchema
>;

// ---------------------------------------------------------------------------
// Milestone 4: Review & Coach (QR-Code, Paper OCR, 3er-Beratergremium)
// ---------------------------------------------------------------------------

export const qrPayloadSchema = z
  .object({
    v: z.literal(1),
    week_id: z.string().regex(/^\d{4}-W\d{2}$/, "Ungültige week_id im QR-Code."),
    plan_id: z.string().uuid("Ungültige plan_id im QR-Code."),
    sprint: z.number().finite().int().min(1).max(999),
  })
  .strict();
export type QrPayload = z.infer<typeof qrPayloadSchema>;

export const ocrFieldSchema = z
  .object({
    value: z.string().trim().max(300),
    confidence: confidenceLevelSchema,
    uncertainty_note: z.string().trim().max(180).optional(),
  })
  .strict();
export type OcrField = z.infer<typeof ocrFieldSchema>;

export const ocrDayRowSchema = z
  .object({
    day_label: z.string().trim().min(1).max(16),
    rpe: ocrFieldSchema,
    feedback: ocrFieldSchema,
  })
  .strict();
export type OcrDayRow = z.infer<typeof ocrDayRowSchema>;

export const paperOcrResponseSchema = z
  .object({
    detected_qr_text: z.string().trim().max(300).nullable().default(null),
    days: z.array(ocrDayRowSchema).min(1).max(7),
    nutrition_kcal_days: ocrFieldSchema,
    nutrition_protein_days: ocrFieldSchema,
    nutrition_leftovers: ocrFieldSchema,
    nutrition_alcohol: ocrFieldSchema,
    health_symptom_free: ocrFieldSchema,
    health_sleep_hours: ocrFieldSchema,
    health_sleep_quality: ocrFieldSchema,
    health_energy: ocrFieldSchema,
    health_resting_hr: ocrFieldSchema,
    discipline_before_20: ocrFieldSchema,
    performance_note: ocrFieldSchema,
    strength_ortho_note: ocrFieldSchema,
  })
  .strict();
export type PaperOcrResponse = z.infer<typeof paperOcrResponseSchema>;

export const coachPersonaSchema = z.enum(["lauren", "pogacar", "weigl"]);
export type CoachPersona = z.infer<typeof coachPersonaSchema>;

export const medicalVetoSchema = z
  .object({
    active: z.boolean(),
    severity: z.enum(["none", "caution", "veto"]),
    headline: z.string().trim().max(160),
    reason: z.string().trim().max(500),
    recommendation: z.string().trim().max(400),
  })
  .strict();
export type MedicalVeto = z.infer<typeof medicalVetoSchema>;

export const coachStatementSchema = z
  .object({
    persona: coachPersonaSchema,
    coach_name: z.string().trim().min(2).max(60),
    focus_badge: z.string().trim().min(2).max(40),
    statement: z.string().trim().min(10).max(900),
    key_recommendation: z.string().trim().min(4).max(260),
  })
  .strict();
export type CoachStatement = z.infer<typeof coachStatementSchema>;

export const councilDiscussionMessageSchema = z
  .object({
    persona: coachPersonaSchema,
    coach_name: z.string().trim().min(2).max(60),
    message: z.string().trim().min(4).max(500),
  })
  .strict();
export type CouncilDiscussionMessage = z.infer<
  typeof councilDiscussionMessageSchema
>;

export const plannedDayOutputSchema = z
  .object({
    day_label: z.enum(["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"]),
    modality: z.enum(["bike", "strength", "rest", "mobility"]),
    unit_label: z.string().trim().min(2).max(80),
    details_compact: z.string().trim().min(4).max(320),
    stoic_day_mantra: z.string().trim().max(160).default(""),
  })
  .strict();
export type PlannedDayOutput = z.infer<typeof plannedDayOutputSchema>;

export const coachCouncilResponseSchema = z
  .object({
    medical_veto: medicalVetoSchema,
    step1_individual_statements: z.array(coachStatementSchema).length(3),
    step2_council_discussion: z
      .array(councilDiscussionMessageSchema)
      .min(3)
      .max(8),
    step3_joint_findings: z.array(z.string().trim().min(4).max(260)).min(3).max(5),
    step4_weekly_plan: z
      .object({
        title: z.string().trim().min(3).max(120),
        guidelines_line: z.string().trim().min(10).max(320),
        review_question_bike: z.string().trim().min(5).max(160),
        review_question_strength: z.string().trim().min(5).max(160),
        days: z.array(plannedDayOutputSchema).length(7),
      })
      .strict(),
  })
  .strict();
export type CoachCouncilResponse = z.infer<typeof coachCouncilResponseSchema>;

export const runCoachCouncilInputSchema = z
  .object({
    weekly_notes: z.string().trim().max(3000).default(""),
    symptom_status: z.enum(["symptom_free", "mild_symptoms", "sick"]).default("symptom_free"),
    ocr_summary: z.string().trim().max(4000).optional(),
    referenced_plan_id: z.string().uuid().nullable().optional(),
  })
  .strict();

export const activateWeeklyPlanInputSchema = z
  .object({
    week_id: z.string().regex(/^\d{4}-W\d{2}$/, "Ungültige week_id."),
    sprint_number: z.number().finite().int().min(1).max(999),
    title: z.string().trim().min(3).max(120),
    guidelines_line: z.string().trim().min(10).max(320),
    review_question_bike: z.string().trim().min(5).max(160),
    review_question_strength: z.string().trim().min(5).max(160),
    medical_veto: medicalVetoSchema,
    joint_findings: z.array(z.string().trim().min(2).max(260)).min(1).max(6),
    days: z.array(plannedDayOutputSchema).length(7),
  })
  .strict();

export const coachFollowUpInputSchema = z
  .object({
    session_id: z.string().uuid().nullable().optional(),
    question: z.string().trim().min(3, "Bitte eine kurze Frage eingeben.").max(800),
  })
  .strict();

export const coachFollowUpResponseSchema = z
  .object({
    reply: z.string().trim().min(4).max(1200),
    lead_persona: coachPersonaSchema,
    plan_adjustment_hint: z.string().trim().max(260).nullable().default(null),
  })
  .strict();
export type CoachFollowUpResponse = z.infer<typeof coachFollowUpResponseSchema>;


