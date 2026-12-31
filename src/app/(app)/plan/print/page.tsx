import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireAuthorizedUser } from "@/lib/auth/session";
import {
  PLANNED_SESSION_PRINT_SELECT,
  WEEKLY_PLAN_PRINT_SELECT,
} from "@/lib/dto";
import { buildPlanQrPayload, generatePlanQrDataUrl } from "@/lib/coach/qr";
import { getIsoWeekNumber } from "@/lib/utils";
import { PrintTriggerButton } from "@/components/plan/PrintTriggerButton";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Wochenplan DIN A4",
};

const FALLBACK_DAYS = [
  { day_label: "Mo", modality: "bike", unit_label: "Rad Z2 + Core (75m+12m)", details_compact: "WU 10m <95 W · Z2 120–134 W · <122 bpm · Plank Taps & Tischrudern" },
  { day_label: "Di", modality: "strength", unit_label: "GK Kraft A (45m)", details_compact: "Klimmzüge 4×9–10 · Trizeps Dips 4×10 · Split Squats +12,5 kg · Plank Pull-Through" },
  { day_label: "Mi", modality: "bike", unit_label: "Rad Sweet Spot (75m)", details_compact: "WU 10m <95 W · 3–4×10m @ 160–175 W · 4m Pause @ 85 W · Start <20:00 Uhr" },
  { day_label: "Do", modality: "rest", unit_label: "Ruhetag", details_compact: "ZNS-Erholung, Dehnung & mindestens 7,5 Std. Schlaf" },
  { day_label: "Fr", modality: "bike", unit_label: "Rad Z2 + Core (75m+12m)", details_compact: "WU 10m <95 W · Z2 120–134 W · Kadenz 85–90 rpm · Hollow Hold & Side Plank" },
  { day_label: "Sa", modality: "rest", unit_label: "Ruhetag / Familie", details_compact: "Familientag · Optional lockerer 40m Spin nur bei 100 % Symptomfreiheit" },
  { day_label: "So", modality: "strength", unit_label: "GK Kraft B + Review", details_compact: "Klimmzüge Pos. 1 · Single-Leg Deadlift +12,5 kg · Dips · Glute Bridge" },
];

export default async function PlanPrintPage() {
  const { supabase, user } = await requireAuthorizedUser();
  const { week, weekId } = getIsoWeekNumber(new Date());

  const [{ data: activePlan }, { data: settings }] = await Promise.all([
    supabase
      .from("weekly_plans")
      .select(WEEKLY_PLAN_PRINT_SELECT)
      .eq("user_id", user.id)
      .eq("status", "active")
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("user_settings")
      .select(
        "kcal_rest_min, kcal_rest_max, kcal_strength_min, kcal_strength_max, kcal_bike_min, kcal_bike_max, protein_target_min_g, protein_target_max_g"
      )
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);

  const { data: sessions } = activePlan
    ? await supabase
        .from("planned_sessions")
        .select(PLANNED_SESSION_PRINT_SELECT)
        .eq("weekly_plan_id", activePlan.id)
        .eq("user_id", user.id)
        .order("date", { ascending: true })
    : { data: null };

  const sprintNumber = activePlan?.sprint_number ?? week;
  const planWeekId = activePlan?.week_id ?? weekId;
  const planId = activePlan?.id ?? "00000000-0000-4000-8000-000000000000";
  const planTitle = activePlan?.title ?? "Recomposition & Basis-Aufbau";

  const guidelines =
    activePlan?.guidelines_line ??
    `Ruhetag: ${settings?.kcal_rest_min ?? 2050}–${settings?.kcal_rest_max ?? 2150} kcal | Krafttag: ${settings?.kcal_strength_min ?? 2200}–${settings?.kcal_strength_max ?? 2300} kcal | Radtag: ${settings?.kcal_bike_min ?? 2400}–${settings?.kcal_bike_max ?? 2500} kcal | Protein: ${settings?.protein_target_min_g ?? 165}–${settings?.protein_target_max_g ?? 175} g/Tag (7/7!) | Rad-WU (Min 1–10) <95 W | Rad-Start <20:00 Uhr MEZ`;

  const reviewQuestions =
    activePlan?.review_questions_json &&
    typeof activePlan.review_questions_json === "object"
      ? (activePlan.review_questions_json as {
          bike?: string;
          strength?: string;
        })
      : {};

  const qrPayload = buildPlanQrPayload({
    weekId: planWeekId,
    planId,
    sprint: sprintNumber,
  });
  const qrDataUrl = await generatePlanQrDataUrl(qrPayload);

  const rows =
    sessions && sessions.length > 0 ? sessions : FALLBACK_DAYS;

  return (
    <div className="mx-auto max-w-[210mm] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link
          href="/plan"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Zurück zum Wochenplan
        </Link>
        <PrintTriggerButton />
      </div>

      {/* Exact 1-Page DIN-A4 Sheet per SPEC.md §5.6 */}
      <article className="rounded-xl border border-border bg-white p-5 text-[#111827] shadow-sm print:m-0 print:rounded-none print:border-0 print:p-[8mm] print:shadow-none">
        {/* Header (2-column: Journal head left, 22x22mm QR right) */}
        <header className="flex items-start justify-between gap-4 border-b-2 border-[#111827] pb-2.5">
          <div className="space-y-1">
            <h1 className="text-[14pt] font-bold leading-tight tracking-tight">
              [M] MARCUS LOG · Sprint {sprintNumber}: {planTitle} ({planWeekId})
            </h1>
            <p className="text-[7.5pt] leading-snug text-[#374151]">
              <strong>Leitlinien:</strong> {guidelines}
            </p>
          </div>
          <div className="shrink-0 text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qrDataUrl}
              alt={`QR-Code ${planWeekId} Sprint ${sprintNumber}`}
              className="h-[22mm] w-[22mm] border border-[#d1d5db] p-0.5"
            />
            <p className="mt-0.5 font-mono text-[6.5pt] text-[#4b5563]">
              {planWeekId} · #{sprintNumber}
            </p>
          </div>
        </header>

        {/* Part 1: 5 columns, 7 rows Mo-So */}
        <section className="mt-3">
          <h2 className="mb-1 text-[8.5pt] font-bold uppercase tracking-wider text-[#111827]">
            Teil 1: Tägliche Exekution &amp; Protokoll
          </h2>
          <table className="w-full border-collapse text-[7.5pt] leading-tight">
            <thead>
              <tr className="bg-[#f3f4f6] text-left">
                <th className="w-[10%] border border-[#9ca3af] px-1.5 py-1 font-bold">
                  Tag
                </th>
                <th className="w-[17%] border border-[#9ca3af] px-1.5 py-1 font-bold">
                  Einheit
                </th>
                <th className="w-[46%] border border-[#9ca3af] px-1.5 py-1 font-bold">
                  Exakter Ablauf, Übungen &amp; Zielwerte
                </th>
                <th className="w-[7%] border border-[#9ca3af] px-1 py-1 text-center font-bold">
                  RPE
                </th>
                <th className="w-[20%] border border-[#9ca3af] px-1.5 py-1 font-bold">
                  Feedback (Werte, Puls, Schlaf)
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, idx) => (
                <tr key={`${row.day_label}-${idx}`} className="align-top">
                  <td className="border border-[#9ca3af] px-1.5 py-2.5 font-bold">
                    {row.day_label}
                    {"date" in row && row.date ? (
                      <div className="font-mono text-[6.5pt] font-normal text-[#4b5563]">
                        {String(row.date).slice(8, 10)}.
                        {String(row.date).slice(5, 7)}.
                      </div>
                    ) : null}
                  </td>
                  <td className="border border-[#9ca3af] px-1.5 py-2.5 font-semibold">
                    {row.unit_label}
                  </td>
                  <td className="border border-[#9ca3af] px-1.5 py-2.5 text-[#1f2937]">
                    {row.details_compact}
                  </td>
                  <td className="border border-[#9ca3af] px-1 py-2.5 text-center font-mono text-[7pt]">
                    {row.modality === "rest" ? "[ -- ]" : "[ __ ]"}
                  </td>
                  <td className="border border-[#9ca3af] px-1.5 py-2.5">
                    <div className="mt-1 border-b border-dotted border-[#9ca3af] pb-2" />
                    <div className="mt-2 border-b border-dotted border-[#9ca3af]" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {/* Part 2: Exact 5 compact lines */}
        <section className="mt-3 space-y-1.5 text-[7.5pt] leading-snug">
          <h2 className="text-[8.5pt] font-bold uppercase tracking-wider text-[#111827]">
            Teil 2: Wöchentliches Sprint Review (Sonntagabend)
          </h2>

          <div className="rounded border border-[#9ca3af] px-2.5 py-1.5">
            <strong>1. Ernährung:</strong> Kalorien-Ziel: [ __ ] / 7 Tage |
            Protein ({settings?.protein_target_min_g ?? 165}–
            {settings?.protein_target_max_g ?? 175} g): [ __ ] / 7 Tage |
            Kinderreste: [ ] 100 % sauber [ ] [ __ ]× rückfällig | Alkohol: [ ]
            0 % [ ] Abgewichen
          </div>

          <div className="rounded border border-[#9ca3af] px-2.5 py-1.5">
            <strong>2. Gesundheit, ZNS &amp; Schlaf:</strong> 100 % symptomfrei:
            [ ] Ja [ ] Nein | Ø Schlafdauer (Ziel ≥7,5h): ____ Std. |
            Schlaf-Qualität (1–10): [ __ ] | Energie: [ ] Stabil [ ] Erschöpft
            [ ] Tief | Ruhepuls: [ ] Gesunken [ ] Stabil [ ] Erhöht
          </div>

          <div className="rounded border border-[#9ca3af] px-2.5 py-1.5">
            <strong>3. Disziplin-Check:</strong> Alle Radeinheiten vor 20:00 Uhr
            MEZ gestartet &amp; Dauer eingehalten?: [ ] Alle [ ] Teilweise [ ]
            Nein
          </div>

          <div className="rounded border border-[#9ca3af] px-2.5 py-1.5">
            <strong>4. Performance-Check:</strong>{" "}
            {reviewQuestions.bike ??
              "Wie fühlten sich Puls/Watt-Effizienz und Warm-up < 95 W an?"}{" "}
            <span className="mt-1 block border-b border-dotted border-[#6b7280] pt-2.5" />
          </div>

          <div className="rounded border border-[#9ca3af] px-2.5 py-1.5">
            <strong>5. Kraft &amp; Orthopädie:</strong>{" "}
            {reviewQuestions.strength ??
              "Klimmzug-/Dip-Spannung, 3s-Exzentrik und Gelenkfeedback (Schulter/Knie/Rücken)?"}{" "}
            <span className="mt-1 block border-b border-dotted border-[#6b7280] pt-2.5" />
          </div>
        </section>

        <footer className="mt-3 border-t border-[#d1d5db] pt-1.5 text-center text-[6.5pt] text-[#4b5563]">
          Sonntagabend: Blatt in Marcus Log (Tab „Review &amp; Coach“)
          abfotografieren – QR-Code ordnet Woche automatisch zu. Garmin- &amp;
          Withings-Daten werden automatisch geladen.
        </footer>
      </article>
    </div>
  );
}
