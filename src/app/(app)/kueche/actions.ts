"use server";

import { revalidatePath } from "next/cache";
import { requireAuthorizedUser } from "@/lib/auth/session";
import { callGeminiStructured } from "@/lib/ai/gemini-gateway";
import {
  buildAdhocRecipeUserPrompt,
  buildCanteenUserPrompt,
  buildWeeklyMealPlanUserPrompt,
  ADHOC_RECIPE_SYSTEM_INSTRUCTION,
  CANTEEN_SYSTEM_INSTRUCTION,
  WEEKLY_MEAL_PLAN_SYSTEM_INSTRUCTION,
} from "@/lib/kitchen/prompts";
import { getIsoWeekId } from "@/lib/kitchen/canteen";
import {
  mergeShoppingItems,
  PORTION_MODE_META,
  scaleRecipeIngredients,
} from "@/lib/kitchen/shopping";
import { logServerError, toSafeClientError } from "@/lib/security/errors";
import {
  buildSafeStoragePath,
  validateUploadedFileBytes,
} from "@/lib/security/upload";
import {
  addCustomShoppingItemSchema,
  addRecipeToShoppingListSchema,
  adhocRecipeRequestSchema,
  adhocRecipeResponseSchema,
  canteenAnalysisResponseSchema,
  canteenTextInputSchema,
  clearCheckedShoppingItemsSchema,
  logCanteenMealInputSchema,
  recipeIngredientSchema,
  saveGeneratedRecipeInputSchema,
  shoppingItemSchema,
  toggleRecipeFavoriteInputSchema,
  toggleShoppingItemSchema,
  weeklyMealPlanResponseSchema,
  type AdhocRecipeResponse,
  type CanteenAnalysisResponse,
  type ShoppingItem,
  type WeeklyMealPlanResponse,
} from "@/lib/validation/schemas";
import type { Json } from "@/types/database";

const CANTEEN_BUCKET = "canteen-uploads";

export type KitchenActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; status?: number; error: string };

function parseStoredShoppingItems(raw: unknown): ShoppingItem[] {
  if (!Array.isArray(raw)) return [];
  const parsed: ShoppingItem[] = [];
  for (const entry of raw) {
    const res = shoppingItemSchema.safeParse(entry);
    if (res.success) parsed.push(res.data);
  }
  return parsed;
}

async function getOrCreateActiveShoppingList(
  supabase: Awaited<ReturnType<typeof requireAuthorizedUser>>["supabase"],
  userId: string
): Promise<{ id: string; items: ShoppingItem[] }> {
  const { data: existing, error: fetchError } = await supabase
    .from("shopping_lists")
    .select("id, items_json")
    .eq("user_id", userId)
    .eq("status", "active")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (fetchError) {
    throw fetchError;
  }

  if (existing) {
    return {
      id: existing.id,
      items: parseStoredShoppingItems(existing.items_json),
    };
  }

  const { data: created, error: createError } = await supabase
    .from("shopping_lists")
    .insert({
      user_id: userId,
      title: `Einkaufsliste ${getIsoWeekId()}`,
      status: "active",
      items_json: [],
    })
    .select("id, items_json")
    .single();

  if (createError || !created) {
    throw createError ?? new Error("Einkaufsliste konnte nicht erstellt werden.");
  }

  return { id: created.id, items: [] };
}

export async function analyzeCanteenTextAction(
  input: unknown
): Promise<KitchenActionResult<CanteenAnalysisResponse>> {
  const { supabase, user } = await requireAuthorizedUser();

  const parsed = canteenTextInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error:
        parsed.error.issues[0]?.message ?? "Ungültige Kantinen-Eingabe.",
    };
  }

  const aiResult = await callGeminiStructured({
    supabase,
    userId: user.id,
    feature: "canteen_text",
    model: "gemini-2.5-flash",
    systemInstruction: CANTEEN_SYSTEM_INSTRUCTION,
    userPrompt: buildCanteenUserPrompt({
      menuText: parsed.data.menu_text,
      trainingContext: parsed.data.training_context,
      hasMedia: false,
    }),
    schema: canteenAnalysisResponseSchema,
    maxOutputTokens: 3072,
  });

  if (!aiResult.ok) {
    return {
      ok: false,
      status: aiResult.status,
      error: aiResult.message,
    };
  }

  const { error: dbError } = await supabase.from("canteen_menus").insert({
    user_id: user.id,
    week_id: getIsoWeekId(),
    source_type: "text",
    storage_path: null,
    parsed_days_json: aiResult.data as unknown as NonNullable<Json>,
  });

  if (dbError) {
    logServerError("canteen_menu_insert_text", dbError);
    return {
      ok: false,
      status: 500,
      error: toSafeClientError(dbError, "Kantinen-Analyse konnte nicht gespeichert werden."),
    };
  }

  revalidatePath("/kueche");
  return { ok: true, data: aiResult.data };
}

export async function analyzeCanteenUploadAction(
  formData: FormData
): Promise<KitchenActionResult<CanteenAnalysisResponse>> {
  const { supabase, user } = await requireAuthorizedUser();

  const file = formData.get("file");
  const rawNote = formData.get("note");
  const note = typeof rawNote === "string" ? rawNote.trim().slice(0, 2000) : "";

  if (!(file instanceof File)) {
    return {
      ok: false,
      status: 400,
      error: "Bitte ein Kantinen-PDF oder ein Foto auswählen.",
    };
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const validation = validateUploadedFileBytes(bytes, [
    "application/pdf",
    "image/jpeg",
    "image/png",
  ]);
  if (!validation.ok) {
    return {
      ok: false,
      status: 400,
      error: validation.message,
    };
  }

  const storagePath = buildSafeStoragePath({
    userId: user.id,
    category: "canteen",
    extension: validation.extension,
  });

  let uploaded = false;
  try {
    const { error: uploadError } = await supabase.storage
      .from(CANTEEN_BUCKET)
      .upload(storagePath, bytes, {
        contentType: validation.mimeType,
        upsert: false,
      });

    if (uploadError) {
      logServerError("canteen_upload_storage", uploadError);
      return {
        ok: false,
        status: 500,
        error: "Datei konnte nicht sicher zwischengespeichert werden.",
      };
    }
    uploaded = true;

    const isPdf = validation.mimeType === "application/pdf";
    const base64Data = Buffer.from(bytes).toString("base64");

    const aiResult = await callGeminiStructured({
      supabase,
      userId: user.id,
      feature: isPdf ? "canteen_pdf" : "canteen_photo",
      model: isPdf ? "gemini-2.5-pro" : "gemini-2.5-flash",
      systemInstruction: CANTEEN_SYSTEM_INSTRUCTION,
      userPrompt: buildCanteenUserPrompt({
        menuText: note || undefined,
        hasMedia: true,
      }),
      media: {
        mimeType: validation.mimeType,
        base64Data,
      },
      schema: canteenAnalysisResponseSchema,
      maxOutputTokens: isPdf ? 6144 : 3072,
    });

    if (!aiResult.ok) {
      return {
        ok: false,
        status: aiResult.status,
        error: aiResult.message,
      };
    }

    const { error: dbError } = await supabase.from("canteen_menus").insert({
      user_id: user.id,
      week_id: getIsoWeekId(),
      source_type: isPdf ? "weekly_pdf" : "daily_photo",
      storage_path: null,
      parsed_days_json: aiResult.data as unknown as NonNullable<Json>,
    });

    if (dbError) {
      logServerError("canteen_menu_insert_upload", dbError);
      return {
        ok: false,
        status: 500,
        error: toSafeClientError(
          dbError,
          "Kantinen-Analyse konnte nicht gespeichert werden."
        ),
      };
    }

    revalidatePath("/kueche");
    return { ok: true, data: aiResult.data };
  } finally {
    // SECURITY.md §5: Immediate deletion of raw uploaded PDF/photo after processing.
    if (uploaded) {
      const { error: cleanupError } = await supabase.storage
        .from(CANTEEN_BUCKET)
        .remove([storagePath]);
      if (cleanupError) {
        logServerError("canteen_upload_cleanup", cleanupError);
      }
    }
  }
}

export async function logCanteenDishToTodayAction(
  input: unknown
): Promise<KitchenActionResult<{ id: string }>> {
  const { supabase, user } = await requireAuthorizedUser();

  const parsed = logCanteenMealInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error: parsed.error.issues[0]?.message ?? "Ungültige Mahlzeit-Daten.",
    };
  }

  const { data, error } = await supabase
    .from("meal_logs")
    .insert({
      user_id: user.id,
      date: parsed.data.date,
      slot: "lunch",
      source: "canteen",
      title: parsed.data.title,
      est_kcal: parsed.data.est_kcal,
      est_protein_g: parsed.data.est_protein_g,
      est_carbs_g: parsed.data.est_carbs_g ?? null,
      est_fat_g: parsed.data.est_fat_g ?? null,
    })
    .select("id")
    .single();

  if (error || !data) {
    logServerError("log_canteen_meal", error);
    return {
      ok: false,
      status: 500,
      error: toSafeClientError(error, "Gericht konnte nicht übernommen werden."),
    };
  }

  revalidatePath("/kueche");
  revalidatePath("/heute");
  return { ok: true, data: { id: data.id } };
}

export async function generateAdhocRecipeAction(
  formData: FormData
): Promise<KitchenActionResult<AdhocRecipeResponse>> {
  const { supabase, user } = await requireAuthorizedUser();

  const rawPrompt = formData.get("prompt");
  const rawChips = formData.get("chips");
  const rawServingsMode = formData.get("servings_mode");
  const file = formData.get("photo");

  let chips: string[] = [];
  if (typeof rawChips === "string" && rawChips.trim().length > 0) {
    try {
      const candidate = JSON.parse(rawChips);
      if (Array.isArray(candidate)) {
        chips = candidate.filter((c): c is string => typeof c === "string");
      }
    } catch {
      return { ok: false, status: 400, error: "Ungültige Kontext-Chips." };
    }
  }

  const parsed = adhocRecipeRequestSchema.safeParse({
    prompt: typeof rawPrompt === "string" ? rawPrompt : "",
    chips,
    servings_mode:
      typeof rawServingsMode === "string" ? rawServingsMode : "single",
  });

  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error: parsed.error.issues[0]?.message ?? "Ungültige Rezept-Anfrage.",
    };
  }

  let media: { mimeType: "image/jpeg" | "image/png"; base64Data: string } | undefined;
  let storagePath: string | null = null;
  let uploaded = false;

  try {
    if (file instanceof File && file.size > 0) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const validation = validateUploadedFileBytes(bytes, [
        "image/jpeg",
        "image/png",
      ]);
      if (!validation.ok) {
        return { ok: false, status: 400, error: validation.message };
      }

      storagePath = buildSafeStoragePath({
        userId: user.id,
        category: "fridge",
        extension: validation.extension as "jpg" | "png",
      });

      const { error: uploadError } = await supabase.storage
        .from(CANTEEN_BUCKET)
        .upload(storagePath, bytes, {
          contentType: validation.mimeType,
          upsert: false,
        });

      if (uploadError) {
        logServerError("fridge_photo_upload", uploadError);
        return {
          ok: false,
          status: 500,
          error: "Foto konnte nicht sicher zwischengespeichert werden.",
        };
      }
      uploaded = true;
      media = {
        mimeType: validation.mimeType as "image/jpeg" | "image/png",
        base64Data: Buffer.from(bytes).toString("base64"),
      };
    }

    const aiResult = await callGeminiStructured({
      supabase,
      userId: user.id,
      feature: media ? "adhoc_recipe_photo" : "adhoc_recipe",
      model: "gemini-2.5-flash",
      systemInstruction: ADHOC_RECIPE_SYSTEM_INSTRUCTION,
      userPrompt: buildAdhocRecipeUserPrompt({
        prompt: parsed.data.prompt,
        chips: parsed.data.chips,
        servingsMode: parsed.data.servings_mode,
        hasPhoto: Boolean(media),
      }),
      media,
      schema: adhocRecipeResponseSchema,
      maxOutputTokens: 3584,
      temperature: 0.45,
    });

    if (!aiResult.ok) {
      return {
        ok: false,
        status: aiResult.status,
        error: aiResult.message,
      };
    }

    return { ok: true, data: aiResult.data };
  } finally {
    if (uploaded && storagePath) {
      const { error: cleanupError } = await supabase.storage
        .from(CANTEEN_BUCKET)
        .remove([storagePath]);
      if (cleanupError) {
        logServerError("fridge_photo_cleanup", cleanupError);
      }
    }
  }
}

export async function saveGeneratedRecipeAction(
  input: unknown
): Promise<KitchenActionResult<{ id: string }>> {
  const { supabase, user } = await requireAuthorizedUser();

  const parsed = saveGeneratedRecipeInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error: parsed.error.issues[0]?.message ?? "Ungültiges Rezeptformat.",
    };
  }

  const { data, error } = await supabase
    .from("recipes")
    .insert({
      user_id: user.id,
      title: parsed.data.title,
      cuisine: parsed.data.cuisine,
      meal_slot: parsed.data.meal_slot,
      prep_minutes: parsed.data.prep_minutes,
      servings_base: parsed.data.servings_base,
      uses_thermomix: parsed.data.uses_thermomix,
      family_friendly: parsed.data.family_friendly,
      low_carb: parsed.data.low_carb,
      is_favorite: true,
      est_kcal: parsed.data.est_kcal,
      est_protein_g: parsed.data.est_protein_g,
      est_carbs_g: parsed.data.est_carbs_g ?? null,
      est_fat_g: parsed.data.est_fat_g ?? null,
      ingredients_json: parsed.data.ingredients as unknown as NonNullable<Json>,
      steps_md: parsed.data.steps_md,
      family_portion_tip: parsed.data.family_portion_tip ?? null,
    })
    .select("id")
    .single();

  if (error || !data) {
    logServerError("save_generated_recipe", error);
    return {
      ok: false,
      status: 500,
      error: toSafeClientError(error, "Rezept konnte nicht gespeichert werden."),
    };
  }

  revalidatePath("/kueche");
  return { ok: true, data: { id: data.id } };
}

export async function toggleRecipeFavoriteAction(
  input: unknown
): Promise<KitchenActionResult<{ id: string; is_favorite: boolean }>> {
  const { supabase, user } = await requireAuthorizedUser();

  const parsed = toggleRecipeFavoriteInputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, status: 400, error: "Ungültige Favoriten-Anfrage." };
  }

  const { error } = await supabase
    .from("recipes")
    .update({ is_favorite: parsed.data.is_favorite })
    .eq("id", parsed.data.id)
    .eq("user_id", user.id);

  if (error) {
    logServerError("toggle_recipe_favorite", error);
    return {
      ok: false,
      status: 500,
      error: toSafeClientError(error, "Favorit konnte nicht aktualisiert werden."),
    };
  }

  revalidatePath("/kueche");
  return {
    ok: true,
    data: { id: parsed.data.id, is_favorite: parsed.data.is_favorite },
  };
}

export async function addRecipeToShoppingListAction(
  input: unknown
): Promise<KitchenActionResult<{ list_id: string; items: ShoppingItem[] }>> {
  const { supabase, user } = await requireAuthorizedUser();

  const parsed = addRecipeToShoppingListSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error: parsed.error.issues[0]?.message ?? "Ungültige Einkaufslisten-Anfrage.",
    };
  }

  const { data: recipe, error: recipeError } = await supabase
    .from("recipes")
    .select("id, title, ingredients_json")
    .eq("id", parsed.data.recipe_id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (recipeError || !recipe) {
    return { ok: false, status: 404, error: "Rezept nicht gefunden." };
  }

  const rawIngredients = Array.isArray(recipe.ingredients_json)
    ? recipe.ingredients_json
    : [];
  const validIngredients = rawIngredients
    .map((entry) => recipeIngredientSchema.safeParse(entry))
    .filter((res) => res.success)
    .map((res) => res.data);

  if (validIngredients.length === 0) {
    return { ok: false, status: 400, error: "Rezept enthält keine gültigen Zutaten." };
  }

  try {
    const scaled = scaleRecipeIngredients(
      validIngredients,
      parsed.data.portion_mode
    );
    const list = await getOrCreateActiveShoppingList(supabase, user.id);
    const sourceLabel = `${recipe.title.slice(0, 40)} (${PORTION_MODE_META[parsed.data.portion_mode].label})`;
    const merged = mergeShoppingItems(
      list.items,
      scaled.map((ing) => ({
        name: ing.name,
        amount: ing.amount,
        aisle: ing.aisle,
        source_label: sourceLabel,
      }))
    );

    const { error: updateError } = await supabase
      .from("shopping_lists")
      .update({ items_json: merged as unknown as NonNullable<Json> })
      .eq("id", list.id)
      .eq("user_id", user.id);

    if (updateError) {
      logServerError("shopping_list_add_recipe", updateError);
      return {
        ok: false,
        status: 500,
        error: "Einkaufsliste konnte nicht aktualisiert werden.",
      };
    }

    revalidatePath("/kueche");
    return { ok: true, data: { list_id: list.id, items: merged } };
  } catch (err) {
    logServerError("shopping_list_add_recipe", err);
    return {
      ok: false,
      status: 500,
      error: "Einkaufsliste konnte nicht aktualisiert werden.",
    };
  }
}

export async function addCustomShoppingItemAction(
  input: unknown
): Promise<KitchenActionResult<{ list_id: string; items: ShoppingItem[] }>> {
  const { supabase, user } = await requireAuthorizedUser();

  const parsed = addCustomShoppingItemSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error: parsed.error.issues[0]?.message ?? "Ungültiger Artikel.",
    };
  }

  try {
    const list = await getOrCreateActiveShoppingList(supabase, user.id);
    const merged = mergeShoppingItems(list.items, [
      {
        name: parsed.data.name,
        amount: parsed.data.amount,
        aisle: parsed.data.aisle,
        source_label: "Manuell",
      },
    ]);

    const { error: updateError } = await supabase
      .from("shopping_lists")
      .update({ items_json: merged as unknown as NonNullable<Json> })
      .eq("id", list.id)
      .eq("user_id", user.id);

    if (updateError) {
      logServerError("shopping_list_add_custom", updateError);
      return { ok: false, status: 500, error: "Artikel konnte nicht hinzugefügt werden." };
    }

    revalidatePath("/kueche");
    return { ok: true, data: { list_id: list.id, items: merged } };
  } catch (err) {
    logServerError("shopping_list_add_custom", err);
    return { ok: false, status: 500, error: "Artikel konnte nicht hinzugefügt werden." };
  }
}

export async function toggleShoppingItemAction(
  input: unknown
): Promise<KitchenActionResult<{ items: ShoppingItem[] }>> {
  const { supabase, user } = await requireAuthorizedUser();

  const parsed = toggleShoppingItemSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, status: 400, error: "Ungültige Artikel-Anfrage." };
  }

  const { data: list, error: fetchError } = await supabase
    .from("shopping_lists")
    .select("id, items_json")
    .eq("id", parsed.data.list_id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (fetchError || !list) {
    return { ok: false, status: 404, error: "Einkaufsliste nicht gefunden." };
  }

  const items = parseStoredShoppingItems(list.items_json).map((item) =>
    item.id === parsed.data.item_id
      ? { ...item, checked: parsed.data.checked }
      : item
  );

  const { error: updateError } = await supabase
    .from("shopping_lists")
    .update({ items_json: items as unknown as NonNullable<Json> })
    .eq("id", list.id)
    .eq("user_id", user.id);

  if (updateError) {
    logServerError("shopping_list_toggle", updateError);
    return { ok: false, status: 500, error: "Status konnte nicht gespeichert werden." };
  }

  revalidatePath("/kueche");
  return { ok: true, data: { items } };
}

export async function clearCheckedShoppingItemsAction(
  input: unknown
): Promise<KitchenActionResult<{ items: ShoppingItem[] }>> {
  const { supabase, user } = await requireAuthorizedUser();

  const parsed = clearCheckedShoppingItemsSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, status: 400, error: "Ungültige Listen-ID." };
  }

  const { data: list, error: fetchError } = await supabase
    .from("shopping_lists")
    .select("id, items_json")
    .eq("id", parsed.data.list_id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (fetchError || !list) {
    return { ok: false, status: 404, error: "Einkaufsliste nicht gefunden." };
  }

  const remaining = parseStoredShoppingItems(list.items_json).filter(
    (item) => !item.checked
  );

  const { error: updateError } = await supabase
    .from("shopping_lists")
    .update({ items_json: remaining as unknown as NonNullable<Json> })
    .eq("id", list.id)
    .eq("user_id", user.id);

  if (updateError) {
    logServerError("shopping_list_clear", updateError);
    return { ok: false, status: 500, error: "Liste konnte nicht bereinigt werden." };
  }

  revalidatePath("/kueche");
  return { ok: true, data: { items: remaining } };
}

export async function markShoppingListExportedToKeepAction(
  input: unknown
): Promise<KitchenActionResult<{ exported_at: string }>> {
  const { supabase, user } = await requireAuthorizedUser();

  const parsed = clearCheckedShoppingItemsSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, status: 400, error: "Ungültige Listen-ID." };
  }

  const nowIso = new Date().toISOString();
  const { error } = await supabase
    .from("shopping_lists")
    .update({ last_exported_to_keep_at: nowIso })
    .eq("id", parsed.data.list_id)
    .eq("user_id", user.id);

  if (error) {
    logServerError("shopping_list_mark_keep", error);
    return { ok: false, status: 500, error: "Export-Zeitpunkt konnte nicht gespeichert werden." };
  }

  revalidatePath("/kueche");
  return { ok: true, data: { exported_at: nowIso } };
}

export async function generateWeeklyMealPlanAction(): Promise<
  KitchenActionResult<WeeklyMealPlanResponse>
> {
  const { supabase, user } = await requireAuthorizedUser();

  const [{ data: settings }, { data: favorites }] = await Promise.all([
    supabase
      .from("user_settings")
      .select(
        "kcal_rest_min, kcal_rest_max, kcal_strength_min, kcal_strength_max, kcal_bike_min, kcal_bike_max, protein_target_min_g, protein_target_max_g, default_weekday_modes_json"
      )
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("recipes")
      .select("title")
      .eq("user_id", user.id)
      .eq("is_favorite", true)
      .limit(12),
  ]);

  const kcalRest = settings
    ? `${settings.kcal_rest_min}–${settings.kcal_rest_max}`
    : "2000–2200";
  const kcalStrength = settings
    ? `${settings.kcal_strength_min}–${settings.kcal_strength_max}`
    : "2250–2450";
  const kcalBike = settings
    ? `${settings.kcal_bike_min}–${settings.kcal_bike_max}`
    : "2450–2800";
  const proteinTarget = settings
    ? `${settings.protein_target_min_g}–${settings.protein_target_max_g}`
    : "155–180";

  const weekdayModesSummary = settings?.default_weekday_modes_json
    ? JSON.stringify(settings.default_weekday_modes_json)
    : "Mo-Mi Büro, Do-Fr Home-Office, Sa-So Familientag";

  const favoriteTitles = (favorites ?? []).map((r) => r.title);

  const aiResult = await callGeminiStructured({
    supabase,
    userId: user.id,
    feature: "weekly_meal_plan",
    model: "gemini-2.5-flash",
    systemInstruction: WEEKLY_MEAL_PLAN_SYSTEM_INSTRUCTION,
    userPrompt: buildWeeklyMealPlanUserPrompt({
      kcalRest,
      kcalStrength,
      kcalBike,
      proteinTarget,
      weekdayModesSummary,
      favoriteTitles,
    }),
    schema: weeklyMealPlanResponseSchema,
    maxOutputTokens: 3072,
    temperature: 0.35,
  });

  if (!aiResult.ok) {
    return {
      ok: false,
      status: aiResult.status,
      error: aiResult.message,
    };
  }

  return { ok: true, data: aiResult.data };
}
