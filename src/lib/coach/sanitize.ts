import type {
  CoachCouncilResponse,
  CoachFollowUpResponse,
  PaperOcrResponse,
} from "@/lib/validation/schemas";

/**
 * Strips `<script>...</script>` blocks and HTML tags using a deterministic state machine
 * (no fragile HTML-filtering regexes), removes any remaining angle brackets, and
 * neutralizes dangerous URL schemes (`javascript:`, `vbscript:`, `data:`).
 */
function stripHtmlTagsDeterministic(input: string): string {
  const lower = input.toLowerCase();
  const out: string[] = [];
  let i = 0;

  while (i < input.length) {
    if (input[i] === "<") {
      // Drop <script ...> ... </script ...> content entirely (even with whitespace in closing tag)
      if (lower.startsWith("<script", i)) {
        const nextChar = lower[i + 7] ?? "";
        if (nextChar === ">" || nextChar === " " || nextChar === "\t" || nextChar === "\n" || nextChar === "/") {
          const openEnd = input.indexOf(">", i + 7);
          if (openEnd === -1) {
            break;
          }
          const closeIdx = lower.indexOf("</script", openEnd + 1);
          if (closeIdx === -1) {
            break;
          }
          // Skip past closing '>' of </script ...>
          const closeEnd = input.indexOf(">", closeIdx + 8);
          i = closeEnd === -1 ? input.length : closeEnd + 1;
          continue;
        }
      }

      // Skip generic <...> tag
      const tagEnd = input.indexOf(">", i + 1);
      if (tagEnd === -1) {
        // Unclosed '<': skip only the '<' itself to avoid leaving raw tag opener
        i += 1;
        continue;
      }
      i = tagEnd + 1;
      continue;
    }

    if (input[i] !== ">") {
      out.push(input[i]);
    }
    i += 1;
  }

  return out.join("");
}

export function sanitizeCoachText(raw: string): string {
  // Run deterministic strip until fixed point to neutralize nested constructions like `<scr<script>ipt>`
  let current = raw;
  for (let pass = 0; pass < 3; pass += 1) {
    const next = stripHtmlTagsDeterministic(current);
    if (next === current) break;
    current = next;
  }

  return current
    .replaceAll("<", "")
    .replaceAll(">", "")
    .replace(/\b(?:javascript|vbscript|data)\s*:/gi, "[blockiert]:")
    .trim();
}

export function sanitizeCoachCouncilOutput(
  output: CoachCouncilResponse
): CoachCouncilResponse {
  return {
    medical_veto: {
      active: output.medical_veto.active,
      severity: output.medical_veto.severity,
      headline: sanitizeCoachText(output.medical_veto.headline),
      reason: sanitizeCoachText(output.medical_veto.reason),
      recommendation: sanitizeCoachText(output.medical_veto.recommendation),
    },
    step1_individual_statements: output.step1_individual_statements.map((s) => ({
      ...s,
      coach_name: sanitizeCoachText(s.coach_name),
      focus_badge: sanitizeCoachText(s.focus_badge),
      statement: sanitizeCoachText(s.statement),
      key_recommendation: sanitizeCoachText(s.key_recommendation),
    })),
    step2_council_discussion: output.step2_council_discussion.map((m) => ({
      ...m,
      coach_name: sanitizeCoachText(m.coach_name),
      message: sanitizeCoachText(m.message),
    })),
    step3_joint_findings: output.step3_joint_findings.map(sanitizeCoachText),
    step4_weekly_plan: {
      title: sanitizeCoachText(output.step4_weekly_plan.title),
      guidelines_line: sanitizeCoachText(
        output.step4_weekly_plan.guidelines_line
      ),
      review_question_bike: sanitizeCoachText(
        output.step4_weekly_plan.review_question_bike
      ),
      review_question_strength: sanitizeCoachText(
        output.step4_weekly_plan.review_question_strength
      ),
      days: output.step4_weekly_plan.days.map((d) => ({
        ...d,
        unit_label: sanitizeCoachText(d.unit_label),
        details_compact: sanitizeCoachText(d.details_compact),
        stoic_day_mantra: sanitizeCoachText(d.stoic_day_mantra),
      })),
    },
  };
}

export function sanitizeCoachFollowUpOutput(
  output: CoachFollowUpResponse
): CoachFollowUpResponse {
  return {
    reply: sanitizeCoachText(output.reply),
    lead_persona: output.lead_persona,
    plan_adjustment_hint: output.plan_adjustment_hint
      ? sanitizeCoachText(output.plan_adjustment_hint)
      : null,
  };
}

export function sanitizePaperOcrOutput(
  output: PaperOcrResponse
): PaperOcrResponse {
  const cleanField = (field: PaperOcrResponse["nutrition_kcal_days"]) => ({
    value: sanitizeCoachText(field.value),
    confidence: field.confidence,
    ...(field.uncertainty_note
      ? { uncertainty_note: sanitizeCoachText(field.uncertainty_note) }
      : {}),
  });

  return {
    detected_qr_text: output.detected_qr_text
      ? sanitizeCoachText(output.detected_qr_text)
      : null,
    days: output.days.map((d) => ({
      day_label: sanitizeCoachText(d.day_label),
      rpe: cleanField(d.rpe),
      feedback: cleanField(d.feedback),
    })),
    nutrition_kcal_days: cleanField(output.nutrition_kcal_days),
    nutrition_protein_days: cleanField(output.nutrition_protein_days),
    nutrition_leftovers: cleanField(output.nutrition_leftovers),
    nutrition_alcohol: cleanField(output.nutrition_alcohol),
    health_symptom_free: cleanField(output.health_symptom_free),
    health_sleep_hours: cleanField(output.health_sleep_hours),
    health_sleep_quality: cleanField(output.health_sleep_quality),
    health_energy: cleanField(output.health_energy),
    health_resting_hr: cleanField(output.health_resting_hr),
    discipline_before_20: cleanField(output.discipline_before_20),
    performance_note: cleanField(output.performance_note),
    strength_ortho_note: cleanField(output.strength_ortho_note),
  };
}
