import { describe, expect, it } from "vitest";
import {
  buildPlanQrPayload,
  generatePlanQrDataUrl,
  parsePlanQrPayload,
} from "@/lib/coach/qr";
import {
  sanitizeCoachCouncilOutput,
  sanitizeCoachText,
} from "@/lib/coach/sanitize";
import { coachCouncilResponseSchema } from "@/lib/validation/schemas";

describe("Coach QR bridge & XSS sanitizer (M4)", () => {
  it("builds, generates PNG data URL, and parses valid QR payload", async () => {
    const payload = buildPlanQrPayload({
      weekId: "2026-W53",
      planId: "11111111-1111-4111-8111-111111111111",
      sprint: 12,
    });
    const parsed = parsePlanQrPayload(JSON.stringify(payload));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.payload.week_id).toBe("2026-W53");
      expect(parsed.payload.sprint).toBe(12);
    }

    const dataUrl = await generatePlanQrDataUrl(payload);
    expect(dataUrl.startsWith("data:image/png;base64,")).toBe(true);
  });

  it("rejects tampered, malformed, extra-key, and non-UUID QR payloads", () => {
    expect(parsePlanQrPayload("not-json").ok).toBe(false);
    expect(parsePlanQrPayload("").ok).toBe(false);
    expect(
      parsePlanQrPayload(
        JSON.stringify({
          v: 1,
          week_id: "2026-W53",
          plan_id: "11111111-1111-4111-8111-111111111111",
          sprint: 12,
          injected: "evil",
        })
      ).ok
    ).toBe(false);
    expect(
      parsePlanQrPayload(
        JSON.stringify({
          v: 1,
          week_id: "2026-W53",
          plan_id: "../../etc/passwd",
          sprint: 12,
        })
      ).ok
    ).toBe(false);
    expect(
      parsePlanQrPayload(
        JSON.stringify({
          v: 2,
          week_id: "2026-W53",
          plan_id: "11111111-1111-4111-8111-111111111111",
          sprint: 12,
        })
      ).ok
    ).toBe(false);
  });

  it("neutralizes <script>, HTML tags, and javascript:/data: URLs in coach output", () => {
    expect(
      sanitizeCoachText(
        "Fokus auf Schlaf <script>alert(1)</script> und <a href='javascript:alert(2)'>Link</a> javascript:evil() data:text/html,boom"
      )
    ).toBe("Fokus auf Schlaf  und Link [blockiert]:evil() [blockiert]:text/html,boom");

    expect(sanitizeCoachText("A<script>alert(1)</script >B")).toBe("AB");
    expect(sanitizeCoachText("A<scr<script>ipt>alert(1)</script>B")).not.toContain("<script");
    expect(sanitizeCoachText("A<scr<script>ipt>alert(1)</script>B")).not.toContain("<");

    const sampleCouncil = coachCouncilResponseSchema.parse({
      medical_veto: {
        active: true,
        severity: "veto",
        headline: "<b>Veto</b>",
        reason: "Infekt <script>steal()</script>",
        recommendation: "javascript:bad()",
      },
      step1_individual_statements: [
        {
          persona: "lauren",
          coach_name: "Mark Lauren",
          focus_badge: "3s",
          statement: "Gute Arbeit bei Klimmzügen <i>weiter so</i>.",
          key_recommendation: "Saubere Exzentrik halten.",
        },
        {
          persona: "pogacar",
          coach_name: "Tadej Pogačar",
          focus_badge: "Z2",
          statement: "Warm-up unter 95 W halten.",
          key_recommendation: "Z2 sauber fahren.",
        },
        {
          persona: "weigl",
          coach_name: "Dr. Tobias Weigl",
          focus_badge: "Veto",
          statement: "Bei Infekt strikte Pause.",
          key_recommendation: "Schlaf >= 7,5 Std.",
        },
      ],
      step2_council_discussion: [
        { persona: "lauren", coach_name: "Mark Lauren", message: "Pause ist sinnvoll." },
        { persona: "pogacar", coach_name: "Tadej Pogačar", message: "Z2 verschieben." },
        { persona: "weigl", coach_name: "Dr. Tobias Weigl", message: "Herzschutz zuerst." },
      ],
      step3_joint_findings: [
        "Gesundheit geht vor <script>x()</script>",
        "Schlaf stabilisieren",
        "Protein hoch halten",
      ],
      step4_weekly_plan: {
        title: "Erholungswoche",
        guidelines_line: "Ruhetag 2100 kcal | Protein 165 g",
        review_question_bike: "Puls stabil?",
        review_question_strength: "Gelenke ruhig?",
        days: ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map((day_label) => ({
          day_label,
          modality: "rest",
          unit_label: "Ruhetag",
          details_compact: "Lockere Regeneration",
          stoic_day_mantra: "Geduld ist Stärke.",
        })),
      },
    });

    const clean = sanitizeCoachCouncilOutput(sampleCouncil);
    expect(clean.medical_veto.headline).toBe("Veto");
    expect(clean.medical_veto.reason).not.toContain("<script>");
    expect(clean.medical_veto.recommendation).not.toContain("javascript:");
    expect(clean.step3_joint_findings[0]).not.toContain("<script>");
  });
});
