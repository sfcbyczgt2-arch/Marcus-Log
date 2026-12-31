"use server";

import { revalidatePath } from "next/cache";
import { requireAuthorizedUser } from "@/lib/auth/session";
import { callGeminiStructured } from "@/lib/ai/gemini-gateway";
import {
  COACH_COUNCIL_SYSTEM_INSTRUCTION,
  COACH_FOLLOWUP_SYSTEM_INSTRUCTION,
  PAPER_OCR_SYSTEM_INSTRUCTION,
  buildCoachCouncilUserPrompt,
  buildCoachFollowUpUserPrompt,
  buildPaperOcrUserPrompt,
} from "@/lib/coach/prompts";
import { parsePlanQrPayload } from "@/lib/coach/qr";
import {
  sanitizeCoachCouncilOutput,
  sanitizeCoachFollowUpOutput,
  sanitizePaperOcrOutput,
} from "@/lib/coach/sanitize";
import { logServerError, toSafeClientError } from "@/lib/security/errors";
import {
  buildSafeStoragePath,
  validateUploadedFileBytes,
} from "@/lib/security/upload";
import { MARCUS_USER_SETTINGS_SEED } from "@/lib/seed/marcus-seed-data";
import {
  activateWeeklyPlanInputSchema,
  coachCouncilResponseSchema,
  coachFollowUpInputSchema,
  coachFollowUpResponseSchema,
  paperOcrResponseSchema,
  runCoachCouncilInputSchema,
  type CoachCouncilResponse,
  type CoachFollowUpResponse,
  type PaperOcrResponse,
  type QrPayload,
} from "@/lib/validation/schemas";
import type { Json } from "@/types/database";

const PAPER_SCAN_BUCKET = "paper-scans";

export type ReviewActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; status?: number; error: string };

export interface PaperOcrActionData {
  ocr: PaperOcrResponse;
  matchedQr: QrPayload | null;
  qrWarning: string | null;
}

/**
 * Extracts handwritten entries from an uploaded DIN-A4 paper scan photo.
 * Security: magic-bytes check (JPEG/PNG <= 5 MB), UUID path in private bucket,
 * Gemini Vision via central Security Gateway (AI budget circuit breaker),
 * strict QR validation scoped to `user.id`, immediate raw file deletion in `finally`.
 */
export async function extractPaperScanOcrAction(
  formData: FormData
): Promise<ReviewActionResult<PaperOcrActionData>> {
  const { supabase, user } = await requireAuthorizedUser();

  const file = formData.get("file");
  const rawNote = formData.get("note");
  const note = typeof rawNote === "string" ? rawNote.trim().slice(0, 500) : "";

  if (!(file instanceof File)) {
    return {
      ok: false,
      status: 400,
      error: "Bitte ein Foto des ausgefüllten DIN-A4-Blatts auswählen.",
    };
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const validation = validateUploadedFileBytes(bytes, [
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
    category: "paper-scan",
    extension: validation.extension as "jpg" | "png",
  });

  let uploaded = false;
  try {
    const { error: uploadError } = await supabase.storage
      .from(PAPER_SCAN_BUCKET)
      .upload(storagePath, bytes, {
        contentType: validation.mimeType,
        upsert: false,
      });

    if (uploadError) {
      logServerError("paper_scan_upload", uploadError);
      return {
        ok: false,
        status: 500,
        error: "Scan-Foto konnte nicht sicher zwischengespeichert werden.",
      };
    }
    uploaded = true;

    const aiResult = await callGeminiStructured({
      supabase,
      userId: user.id,
      feature: "paper_ocr",
      model: "gemini-2.5-pro",
      systemInstruction: PAPER_OCR_SYSTEM_INSTRUCTION,
      userPrompt: buildPaperOcrUserPrompt(note || undefined),
      media: {
        mimeType: validation.mimeType as "image/jpeg" | "image/png",
        base64Data: Buffer.from(bytes).toString("base64"),
      },
      schema: paperOcrResponseSchema,
      maxOutputTokens: 4096,
      temperature: 0.1,
    });

    if (!aiResult.ok) {
      return {
        ok: false,
        status: aiResult.status,
        error: aiResult.message,
      };
    }

    const sanitized = sanitizePaperOcrOutput(aiResult.data);
    let matchedQr: QrPayload | null = null;
    let qrWarning: string | null = null;

    if (sanitized.detected_qr_text) {
      const qrParsed = parsePlanQrPayload(sanitized.detected_qr_text);
      if (!qrParsed.ok) {
        qrWarning = qrParsed.error;
      } else {
        // IDOR protection: verify plan_id belongs to current authenticated user
        const { data: ownPlan } = await supabase
          .from("weekly_plans")
          .select("id")
          .eq("id", qrParsed.payload.plan_id)
          .eq("user_id", user.id)
          .maybeSingle();

        if (ownPlan) {
          matchedQr = qrParsed.payload;
        } else {
          qrWarning =
            "Der erkannte QR-Code konnte keinem eigenen Wochenplan zugeordnet werden.";
        }
      }
    }

    return {
      ok: true,
      data: {
        ocr: sanitized,
        matchedQr,
        qrWarning,
      },
    };
  } finally {
    // SECURITY.md §5: Immediate deletion of raw scan photo after OCR processing.
    if (uploaded) {
      const { error: cleanupError } = await supabase.storage
        .from(PAPER_SCAN_BUCKET)
        .remove([storagePath]);
      if (cleanupError) {
        logServerError("paper_scan_cleanup", cleanupError);
      }
    }
  }
}

export async function runCoachCouncilAction(
  input: unknown
): Promise<
  ReviewActionResult<{ session_id: string | null; council: CoachCouncilResponse }>
> {
  const { supabase, user } = await requireAuthorizedUser();

  const parsed = runCoachCouncilInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error: parsed.error.issues[0]?.message ?? "Ungültige Review-Eingabe.",
    };
  }

  // Optional IDOR check if a referenced plan_id is supplied
  if (parsed.data.referenced_plan_id) {
    const { data: ownPlan } = await supabase
      .from("weekly_plans")
      .select("id")
      .eq("id", parsed.data.referenced_plan_id)
      .eq("user_id", user.id)
      .maybeSingle();
    if (!ownPlan) {
      return {
        ok: false,
        status: 403,
        error: "Referenzierter Wochenplan gehört nicht zum aktuellen Konto.",
      };
    }
  }

  const sinceIso = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const sinceDate = sinceIso.slice(0, 10);

  const [{ data: settings }, { data: workouts }, { data: metrics }, { data: meals }] =
    await Promise.all([
      supabase
        .from("user_settings")
        .select(
          "coach_start_context, target_weight_kg, min_ffm_kg, current_ftp_w, target_ftp_w, kcal_rest_min, kcal_rest_max, kcal_strength_min, kcal_strength_max, kcal_bike_min, kcal_bike_max, protein_target_min_g, protein_target_max_g"
        )
        .eq("user_id", user.id)
        .maybeSingle(),
      supabase
        .from("synced_workouts")
        .select(
          "sport_type, started_at, duration_sec, avg_watts, normalized_power, avg_hr, tss, warmup_10m_avg_watts"
        )
        .eq("user_id", user.id)
        .gte("started_at", sinceIso)
        .order("started_at", { ascending: false })
        .limit(15),
      supabase
        .from("daily_metrics")
        .select("date, weight_kg, body_fat_pct, muscle_mass_kg, resting_hr, hrv, sleep_hours, sleep_quality")
        .eq("user_id", user.id)
        .gte("date", sinceDate)
        .order("date", { ascending: false })
        .limit(10),
      supabase
        .from("meal_logs")
        .select("date, est_kcal, est_protein_g")
        .eq("user_id", user.id)
        .gte("date", sinceDate),
    ]);

  const weeklySummaryData = JSON.stringify({
    workouts: workouts ?? [],
    metrics: metrics ?? [],
    meal_days_logged: (meals ?? []).length,
    avg_logged_kcal_per_entry:
      meals && meals.length > 0
        ? Math.round(
            meals.reduce((acc, m) => acc + Number(m.est_kcal ?? 0), 0) /
              meals.length
          )
        : 0,
    targets: settings
      ? {
          weight_kg: settings.target_weight_kg,
          min_ffm_kg: settings.min_ffm_kg,
          ftp_w: `${settings.current_ftp_w} -> ${settings.target_ftp_w}`,
          protein_g: `${settings.protein_target_min_g}-${settings.protein_target_max_g}`,
        }
      : null,
  });

  const startContext =
    settings?.coach_start_context ??
    MARCUS_USER_SETTINGS_SEED.coach_start_context ??
    "";

  const aiResult = await callGeminiStructured({
    supabase,
    userId: user.id,
    feature: "coach_council_review",
    model: "gemini-2.5-pro",
    systemInstruction: COACH_COUNCIL_SYSTEM_INSTRUCTION,
    userPrompt: buildCoachCouncilUserPrompt({
      startContext,
      weeklySummaryData,
      symptomStatus: parsed.data.symptom_status,
      weeklyNotes: parsed.data.weekly_notes,
      ocrSummary: parsed.data.ocr_summary,
    }),
    schema: coachCouncilResponseSchema,
    maxOutputTokens: 6144,
    temperature: 0.35,
  });

  if (!aiResult.ok) {
    return {
      ok: false,
      status: aiResult.status,
      error: aiResult.message,
    };
  }

  const sanitized = sanitizeCoachCouncilOutput(aiResult.data);

  // Enforce deterministic medical safety invariant even if the model forgets
  if (
    (parsed.data.symptom_status === "sick" ||
      parsed.data.symptom_status === "mild_symptoms") &&
    !sanitized.medical_veto.active
  ) {
    sanitized.medical_veto = {
      active: true,
      severity: parsed.data.symptom_status === "sick" ? "veto" : "caution",
      headline:
        parsed.data.symptom_status === "sick"
          ? "Medizinisches Veto aktiv (Infekt)"
          : "Vorsichtshinweis aktiv (Restsymptome)",
      reason:
        "Bei Symptomen haben Herz-Kreislauf- und ZNS-Schutz stets Vorrang vor Leistungszielen.",
      recommendation:
        "Keine intensiven Einheiten oder Sweet-Spot-Intervalle. Fokus auf Schlaf, Flüssigkeit und vollständige Ausheilung.",
    };
  }

  const { data: savedSession, error: saveError } = await supabase
    .from("coach_sessions")
    .insert({
      user_id: user.id,
      weekly_plan_id: parsed.data.referenced_plan_id ?? null,
      step1_statements_json:
        sanitized.step1_individual_statements as unknown as NonNullable<Json>,
      step2_discussion_json:
        sanitized.step2_council_discussion as unknown as NonNullable<Json>,
      follow_up_messages_json: [],
    })
    .select("id")
    .single();

  if (saveError) {
    logServerError("coach_session_insert", saveError);
  }

  revalidatePath("/review");
  return {
    ok: true,
    data: {
      session_id: savedSession?.id ?? null,
      council: sanitized,
    },
  };
}

function getNextMondayIso(now: Date = new Date()): string {
  const utc = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
  const day = utc.getUTCDay();
  const daysUntilMonday = day === 0 ? 1 : (8 - day) % 7 || 7;
  utc.setUTCDate(utc.getUTCDate() + daysUntilMonday);
  return utc.toISOString().slice(0, 10);
}

export async function activateWeeklyPlanAction(
  input: unknown
): Promise<ReviewActionResult<{ plan_id: string }>> {
  const { supabase, user } = await requireAuthorizedUser();

  const parsed = activateWeeklyPlanInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error: parsed.error.issues[0]?.message ?? "Ungültiger Wochenplan.",
    };
  }

  // Upsert weekly_plan scoped strictly to user.id
  const { data: existingPlan } = await supabase
    .from("weekly_plans")
    .select("id")
    .eq("user_id", user.id)
    .eq("week_id", parsed.data.week_id)
    .maybeSingle();

  let planId: string;
  if (existingPlan) {
    const { data: updated, error: updateError } = await supabase
      .from("weekly_plans")
      .update({
        sprint_number: parsed.data.sprint_number,
        title: parsed.data.title,
        guidelines_line: parsed.data.guidelines_line,
        status: "active",
        medical_veto_json: parsed.data.medical_veto as unknown as NonNullable<Json>,
        joint_findings_json:
          parsed.data.joint_findings as unknown as NonNullable<Json>,
        review_questions_json: {
          bike: parsed.data.review_question_bike,
          strength: parsed.data.review_question_strength,
        } as unknown as NonNullable<Json>,
      })
      .eq("id", existingPlan.id)
      .eq("user_id", user.id)
      .select("id")
      .single();

    if (updateError || !updated) {
      return {
        ok: false,
        status: 500,
        error: toSafeClientError(
          updateError,
          "Wochenplan konnte nicht aktualisiert werden."
        ),
      };
    }
    planId = updated.id;
  } else {
    const { data: created, error: createError } = await supabase
      .from("weekly_plans")
      .insert({
        user_id: user.id,
        week_id: parsed.data.week_id,
        sprint_number: parsed.data.sprint_number,
        title: parsed.data.title,
        guidelines_line: parsed.data.guidelines_line,
        status: "active",
        medical_veto_json: parsed.data.medical_veto as unknown as NonNullable<Json>,
        joint_findings_json:
          parsed.data.joint_findings as unknown as NonNullable<Json>,
        review_questions_json: {
          bike: parsed.data.review_question_bike,
          strength: parsed.data.review_question_strength,
        } as unknown as NonNullable<Json>,
      })
      .select("id")
      .single();

    if (createError || !created) {
      return {
        ok: false,
        status: 500,
        error: toSafeClientError(
          createError,
          "Wochenplan konnte nicht gespeichert werden."
        ),
      };
    }
    planId = created.id;
  }

  // Replace planned_sessions for this plan with the newly activated 7 days
  await supabase
    .from("planned_sessions")
    .delete()
    .eq("weekly_plan_id", planId)
    .eq("user_id", user.id);

  const startMonday = new Date(`${getNextMondayIso()}T12:00:00Z`);
  const sessionRows = parsed.data.days.map((day, idx) => {
    const dateObj = new Date(startMonday.getTime() + idx * 86_400_000);
    return {
      user_id: user.id,
      weekly_plan_id: planId,
      date: dateObj.toISOString().slice(0, 10),
      day_label: day.day_label,
      modality: day.modality,
      unit_label: day.unit_label,
      details_compact: day.details_compact,
      stoic_day_mantra: day.stoic_day_mantra || null,
      completed: false,
    };
  });

  const { error: sessionsError } = await supabase
    .from("planned_sessions")
    .insert(sessionRows);

  if (sessionsError) {
    logServerError("planned_sessions_activate", sessionsError);
    return {
      ok: false,
      status: 500,
      error: "Tages-Einheiten konnten nicht aktiviert werden.",
    };
  }

  revalidatePath("/heute");
  revalidatePath("/plan");
  revalidatePath("/plan/print");
  revalidatePath("/review");
  return { ok: true, data: { plan_id: planId } };
}

export async function askCoachFollowUpAction(
  input: unknown
): Promise<ReviewActionResult<CoachFollowUpResponse>> {
  const { supabase, user } = await requireAuthorizedUser();

  const parsed = coachFollowUpInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error: parsed.error.issues[0]?.message ?? "Ungültige Nachfrage.",
    };
  }

  let planContext = "";
  const { data: activePlan } = await supabase
    .from("weekly_plans")
    .select("title, guidelines_line")
    .eq("user_id", user.id)
    .eq("status", "active")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (activePlan) {
    planContext = `${activePlan.title} | ${activePlan.guidelines_line ?? ""}`;
  }

  const aiResult = await callGeminiStructured({
    supabase,
    userId: user.id,
    feature: "coach_followup",
    model: "gemini-2.5-flash",
    systemInstruction: COACH_FOLLOWUP_SYSTEM_INSTRUCTION,
    userPrompt: buildCoachFollowUpUserPrompt({
      question: parsed.data.question,
      planContext: planContext || undefined,
    }),
    schema: coachFollowUpResponseSchema,
    maxOutputTokens: 1024,
    temperature: 0.35,
  });

  if (!aiResult.ok) {
    return {
      ok: false,
      status: aiResult.status,
      error: aiResult.message,
    };
  }

  const sanitized = sanitizeCoachFollowUpOutput(aiResult.data);

  if (parsed.data.session_id) {
    const { data: session } = await supabase
      .from("coach_sessions")
      .select("id, follow_up_messages_json")
      .eq("id", parsed.data.session_id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (session) {
      const existing = Array.isArray(session.follow_up_messages_json)
        ? session.follow_up_messages_json
        : [];
      const nextMessages = [
        ...existing,
        { role: "user", text: parsed.data.question },
        {
          role: "coach",
          persona: sanitized.lead_persona,
          text: sanitized.reply,
        },
      ].slice(-20);

      await supabase
        .from("coach_sessions")
        .update({
          follow_up_messages_json: nextMessages as unknown as NonNullable<Json>,
        })
        .eq("id", session.id)
        .eq("user_id", user.id);
    }
  }

  return { ok: true, data: sanitized };
}
