"use server";

import { revalidatePath } from "next/cache";
import { requireAuthorizedUser } from "@/lib/auth/session";
import { toSafeClientError } from "@/lib/security/errors";
import { getIsoWeekNumber } from "@/lib/utils";
import {
  dailyContextInputSchema,
  quickLogInputSchema,
  quickMealPresetInputSchema,
  removeMealLogInputSchema,
  type DayMode,
  type QuickLogInput,
  type QuickMealPresetKey,
} from "@/lib/validation/schemas";

export interface UpsertDailyModeResult {
  ok: boolean;
  dayMode?: DayMode;
  error?: string;
}

export interface SimpleActionResult {
  ok: boolean;
  error?: string;
  message?: string;
}

const QUICK_MEAL_PRESETS: Record<
  QuickMealPresetKey,
  {
    title: string;
    slot: "breakfast" | "shake";
    est_kcal: number;
    est_protein_g: number;
  }
> = {
  skyr_bowl: {
    title: "Skyr-Bowl (350 g + Beeren + Nüsse)",
    slot: "breakfast",
    est_kcal: 550,
    est_protein_g: 30,
  },
  metabolismus_ruehrei: {
    title: "Metabolismus-Rührei (Eier + Hüttenkäse)",
    slot: "breakfast",
    est_kcal: 410,
    est_protein_g: 38,
  },
  isoclear_whey: {
    title: "ESN Isoclear Whey",
    slot: "shake",
    est_kcal: 95,
    est_protein_g: 25,
  },
};

const WEEKDAY_SESSION_DEFAULTS: Record<
  number,
  { day_label: string; modality: "strength" | "endurance" | "rest"; unit_label: string }
> = {
  0: { day_label: "So", modality: "strength", unit_label: "GK Kraft B (45 Min.)" },
  1: { day_label: "Mo", modality: "endurance", unit_label: "Rad Z2 + Core" },
  2: { day_label: "Di", modality: "strength", unit_label: "GK Kraft A (45 Min.)" },
  3: { day_label: "Mi", modality: "endurance", unit_label: "Rad Sweet Spot" },
  4: { day_label: "Do", modality: "rest", unit_label: "Ruhetag" },
  5: { day_label: "Fr", modality: "endurance", unit_label: "Rad Z2 + Core" },
  6: { day_label: "Sa", modality: "rest", unit_label: "Ruhetag / Familientag" },
};

function formatZodError(
  issues: ReadonlyArray<{ code: string; message: string }>
): string {
  const hasUnknownKey = issues.some(
    (issue) => issue.code === "unrecognized_keys"
  );
  if (hasUnknownKey) {
    return "Ungültige Eingabe: Unbekannte Felder sind nicht erlaubt.";
  }
  return issues[0]?.message ?? "Ungültige Eingabe.";
}

export async function upsertDailyMode(input: {
  date: string;
  day_mode: DayMode;
}): Promise<UpsertDailyModeResult> {
  const { supabase, user } = await requireAuthorizedUser({ skipAutoSeed: true });

  const parsed = dailyContextInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: formatZodError(parsed.error.issues),
    };
  }

  const { error } = await supabase.from("daily_context").upsert(
    {
      user_id: user.id,
      date: parsed.data.date,
      day_mode: parsed.data.day_mode,
      cached_team_funk_json: null,
    },
    { onConflict: "user_id,date" }
  );

  if (error) {
    return {
      ok: false,
      error: toSafeClientError(
        error,
        "Tagesmodus konnte nicht gespeichert werden. Bitte versuche es erneut.",
        "upsertDailyMode"
      ),
    };
  }

  revalidatePath("/heute");
  return { ok: true, dayMode: parsed.data.day_mode };
}

export async function saveQuickLogAction(
  input: QuickLogInput
): Promise<SimpleActionResult> {
  const { supabase, user } = await requireAuthorizedUser({ skipAutoSeed: true });

  const parsed = quickLogInputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: formatZodError(parsed.error.issues) };
  }

  const dateObj = new Date(`${parsed.data.date}T12:00:00Z`);
  const { week, weekId } = getIsoWeekNumber(dateObj);

  const { data: existingPlan, error: planLookupError } = await supabase
    .from("weekly_plans")
    .select("id")
    .eq("user_id", user.id)
    .eq("week_id", weekId)
    .maybeSingle();

  if (planLookupError) {
    return {
      ok: false,
      error: toSafeClientError(
        planLookupError,
        "Wochenplan konnte nicht geladen werden.",
        "saveQuickLogAction:planLookup"
      ),
    };
  }

  let weeklyPlanId = existingPlan?.id ?? null;
  if (!weeklyPlanId) {
    const { data: insertedPlan, error: insertPlanError } = await supabase
      .from("weekly_plans")
      .insert({
        user_id: user.id,
        week_id: weekId,
        sprint_number: week,
        title: `Woche ${week} (${weekId})`,
        status: "active",
      })
      .select("id")
      .single();

    if (insertPlanError || !insertedPlan) {
      return {
        ok: false,
        error: toSafeClientError(
          insertPlanError ?? new Error("weekly_plan insert failed"),
          "Wochenplan konnte nicht angelegt werden.",
          "saveQuickLogAction:planInsert"
        ),
      };
    }
    weeklyPlanId = insertedPlan.id;
  }

  const { data: existingSession, error: sessionLookupError } = await supabase
    .from("planned_sessions")
    .select("id")
    .eq("user_id", user.id)
    .eq("date", parsed.data.date)
    .maybeSingle();

  if (sessionLookupError) {
    return {
      ok: false,
      error: toSafeClientError(
        sessionLookupError,
        "Tageseintrag konnte nicht geladen werden.",
        "saveQuickLogAction:sessionLookup"
      ),
    };
  }

  if (existingSession?.id) {
    const { error: updateError } = await supabase
      .from("planned_sessions")
      .update({
        completed: parsed.data.completed,
        rpe: parsed.data.rpe,
        notes: parsed.data.notes ?? null,
        compliance_kcal: parsed.data.compliance_kcal,
        compliance_protein: parsed.data.compliance_protein,
        compliance_no_leftovers: parsed.data.compliance_no_leftovers,
      })
      .eq("id", existingSession.id)
      .eq("user_id", user.id);

    if (updateError) {
      return {
        ok: false,
        error: toSafeClientError(
          updateError,
          "Quick-Log konnte nicht aktualisiert werden.",
          "saveQuickLogAction:sessionUpdate"
        ),
      };
    }
  } else {
    const weekday = dateObj.getUTCDay();
    const def = WEEKDAY_SESSION_DEFAULTS[weekday] ?? WEEKDAY_SESSION_DEFAULTS[1];

    const { error: insertError } = await supabase
      .from("planned_sessions")
      .insert({
        user_id: user.id,
        weekly_plan_id: weeklyPlanId,
        date: parsed.data.date,
        day_label: def.day_label,
        modality: def.modality,
        unit_label: def.unit_label,
        completed: parsed.data.completed,
        rpe: parsed.data.rpe,
        notes: parsed.data.notes ?? null,
        compliance_kcal: parsed.data.compliance_kcal,
        compliance_protein: parsed.data.compliance_protein,
        compliance_no_leftovers: parsed.data.compliance_no_leftovers,
      });

    if (insertError) {
      return {
        ok: false,
        error: toSafeClientError(
          insertError,
          "Quick-Log konnte nicht gespeichert werden.",
          "saveQuickLogAction:sessionInsert"
        ),
      };
    }
  }

  revalidatePath("/heute");
  revalidatePath("/plan");
  return { ok: true, message: "Quick-Log gespeichert." };
}

export async function logQuickMealPresetAction(input: {
  date: string;
  preset: QuickMealPresetKey;
}): Promise<SimpleActionResult> {
  const { supabase, user } = await requireAuthorizedUser({ skipAutoSeed: true });

  const parsed = quickMealPresetInputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: formatZodError(parsed.error.issues) };
  }

  const preset = QUICK_MEAL_PRESETS[parsed.data.preset];
  const { error } = await supabase.from("meal_logs").insert({
    user_id: user.id,
    date: parsed.data.date,
    slot: preset.slot,
    source: "quick_preset",
    title: preset.title,
    est_kcal: preset.est_kcal,
    est_protein_g: preset.est_protein_g,
  });

  if (error) {
    return {
      ok: false,
      error: toSafeClientError(
        error,
        "Mahlzeit konnte nicht geloggt werden.",
        "logQuickMealPresetAction"
      ),
    };
  }

  revalidatePath("/heute");
  return { ok: true, message: `${preset.title} geloggt.` };
}

export async function removeQuickMealLogAction(input: {
  id: string;
}): Promise<SimpleActionResult> {
  const { supabase, user } = await requireAuthorizedUser({ skipAutoSeed: true });

  const parsed = removeMealLogInputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: formatZodError(parsed.error.issues) };
  }

  const { error } = await supabase
    .from("meal_logs")
    .delete()
    .eq("id", parsed.data.id)
    .eq("user_id", user.id);

  if (error) {
    return {
      ok: false,
      error: toSafeClientError(
        error,
        "Eintrag konnte nicht entfernt werden.",
        "removeQuickMealLogAction"
      ),
    };
  }

  revalidatePath("/heute");
  return { ok: true, message: "Eintrag entfernt." };
}
