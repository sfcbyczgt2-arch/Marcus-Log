"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bike,
  CheckCircle2,
  Dumbbell,
  FileUp,
  HeartPulse,
  Loader2,
  MessageSquare,
  Printer,
  QrCode,
  Send,
  ShieldAlert,
  Sparkles,
  Utensils,
} from "lucide-react";
import {
  activateWeeklyPlanAction,
  askCoachFollowUpAction,
  extractPaperScanOcrAction,
  runCoachCouncilAction,
} from "@/app/(app)/review/actions";
import type {
  CoachCouncilResponse,
  CoachPersona,
  OcrField,
  PaperOcrResponse,
  QrPayload,
} from "@/lib/validation/schemas";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

interface ReviewWorkspaceProps {
  weekId: string;
  nextSprintNumber: number;
  startContext: string;
  weeklyStats: {
    workoutCount: number;
    metricDays: number;
    mealEntries: number;
    avgSleepHours: number | null;
    latestWeightKg: number | null;
  };
  monthlyAiCostEur: number;
  monthlyAiCapEur: number;
}

function PersonaIcon({ persona }: { persona: CoachPersona }) {
  switch (persona) {
    case "lauren":
      return <Dumbbell className="h-4 w-4 text-strength" />;
    case "pogacar":
      return <Bike className="h-4 w-4 text-endurance" />;
    case "weigl":
      return <HeartPulse className="h-4 w-4 text-health" />;
  }
}

function confidenceClass(confidence: OcrField["confidence"]): string {
  if (confidence === "low") {
    return "border-destructive/60 bg-destructive/10";
  }
  if (confidence === "medium") {
    return "border-amber-500/60 bg-amber-500/10";
  }
  return "border-border bg-background/60";
}

function summarizeOcrForCouncil(ocr: PaperOcrResponse): string {
  const days = ocr.days
    .map((d) => `${d.day_label}: RPE ${d.rpe.value || "-"} | ${d.feedback.value || "-"}`)
    .join("; ");
  return [
    `Tage: ${days}`,
    `Ernährung: kcal ${ocr.nutrition_kcal_days.value}/7, Protein ${ocr.nutrition_protein_days.value}/7, Kinderreste: ${ocr.nutrition_leftovers.value}, Alkohol: ${ocr.nutrition_alcohol.value}`,
    `Gesundheit: Symptomfrei ${ocr.health_symptom_free.value}, Schlaf ${ocr.health_sleep_hours.value}h (Q ${ocr.health_sleep_quality.value}), Energie ${ocr.health_energy.value}, RHR ${ocr.health_resting_hr.value}`,
    `Disziplin <20:00: ${ocr.discipline_before_20.value}`,
    `Performance: ${ocr.performance_note.value}`,
    `Kraft/Ortho: ${ocr.strength_ortho_note.value}`,
  ].join("\n");
}

export function ReviewWorkspace({
  weekId,
  nextSprintNumber,
  startContext,
  weeklyStats,
  monthlyAiCostEur,
  monthlyAiCapEur,
}: ReviewWorkspaceProps) {
  const [scanFile, setScanFile] = React.useState<File | null>(null);
  const [scanPending, setScanPending] = React.useState(false);
  const [ocrResult, setOcrResult] = React.useState<PaperOcrResponse | null>(null);
  const [matchedQr, setMatchedQr] = React.useState<QrPayload | null>(null);
  const [qrWarning, setQrWarning] = React.useState<string | null>(null);

  const [symptomStatus, setSymptomStatus] = React.useState<
    "symptom_free" | "mild_symptoms" | "sick"
  >("symptom_free");
  const [weeklyNotes, setWeeklyNotes] = React.useState("");

  const [councilPending, setCouncilPending] = React.useState(false);
  const [council, setCouncil] = React.useState<CoachCouncilResponse | null>(null);
  const [sessionId, setSessionId] = React.useState<string | null>(null);

  const [activatePending, setActivatePending] = React.useState(false);
  const [activatedPlanId, setActivatedPlanId] = React.useState<string | null>(null);

  const [chatQuestion, setChatQuestion] = React.useState("");
  const [chatPending, setChatPending] = React.useState(false);
  const [chatHistory, setChatHistory] = React.useState<
    Array<{ role: "user" | "coach"; persona?: CoachPersona; text: string; hint?: string | null }>
  >([]);

  const [error, setError] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  async function handleExtractOcr() {
    if (!scanFile) return;
    setScanPending(true);
    setError(null);
    setQrWarning(null);
    try {
      const formData = new FormData();
      formData.append("file", scanFile);
      const res = await extractPaperScanOcrAction(formData);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setOcrResult(res.data.ocr);
      setMatchedQr(res.data.matchedQr);
      setQrWarning(res.data.qrWarning);
      setScanFile(null);
    } finally {
      setScanPending(false);
    }
  }

  async function handleRunCouncil() {
    setCouncilPending(true);
    setError(null);
    setActivatedPlanId(null);
    try {
      const res = await runCoachCouncilAction({
        weekly_notes: weeklyNotes,
        symptom_status: symptomStatus,
        ocr_summary: ocrResult ? summarizeOcrForCouncil(ocrResult) : undefined,
        referenced_plan_id: matchedQr?.plan_id ?? null,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setCouncil(res.data.council);
      setSessionId(res.data.session_id);
    } finally {
      setCouncilPending(false);
    }
  }

  async function handleActivatePlan() {
    if (!council) return;
    setActivatePending(true);
    setError(null);
    try {
      const res = await activateWeeklyPlanAction({
        week_id: weekId,
        sprint_number: nextSprintNumber,
        title: council.step4_weekly_plan.title,
        guidelines_line: council.step4_weekly_plan.guidelines_line,
        review_question_bike: council.step4_weekly_plan.review_question_bike,
        review_question_strength:
          council.step4_weekly_plan.review_question_strength,
        medical_veto: council.medical_veto,
        joint_findings: council.step3_joint_findings,
        days: council.step4_weekly_plan.days,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setActivatedPlanId(res.data.plan_id);
    } finally {
      setActivatePending(false);
    }
  }

  async function handleAskFollowUp(e: React.FormEvent) {
    e.preventDefault();
    const q = chatQuestion.trim();
    if (q.length < 3) return;
    setChatPending(true);
    setError(null);
    try {
      const res = await askCoachFollowUpAction({
        session_id: sessionId,
        question: q,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setChatHistory((prev) => [
        ...prev,
        { role: "user", text: q },
        {
          role: "coach",
          persona: res.data.lead_persona,
          text: res.data.reply,
          hint: res.data.plan_adjustment_hint,
        },
      ]);
      setChatQuestion("");
    } finally {
      setChatPending(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Step A: Compact 7-day data check */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Card className="p-3">
          <p className="text-[11px] text-muted-foreground">Workouts (7T)</p>
          <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums">
            {weeklyStats.workoutCount}
          </p>
        </Card>
        <Card className="p-3">
          <p className="text-[11px] text-muted-foreground">Mess-Tage</p>
          <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums">
            {weeklyStats.metricDays}
          </p>
        </Card>
        <Card className="p-3">
          <p className="text-[11px] text-muted-foreground">Ø Schlaf</p>
          <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums">
            {weeklyStats.avgSleepHours !== null
              ? `${weeklyStats.avgSleepHours.toFixed(1)} h`
              : "—"}
          </p>
        </Card>
        <Card className="p-3">
          <p className="text-[11px] text-muted-foreground">Gewicht</p>
          <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums">
            {weeklyStats.latestWeightKg !== null
              ? `${weeklyStats.latestWeightKg.toFixed(1)} kg`
              : "—"}
          </p>
        </Card>
        <Card className="col-span-2 p-3 sm:col-span-1">
          <p className="text-[11px] text-muted-foreground">KI-Budget</p>
          <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums">
            {monthlyAiCostEur.toFixed(2)} / {monthlyAiCapEur.toFixed(2)} €
          </p>
        </Card>
      </div>

      {error && (
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs text-destructive">
          {error}
        </div>
      )}

      {/* Side-by-Side: Left OCR + Input / Right Council */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-5">
          {/* Paper Scan Upload & QR Verification */}
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <FileUp className="h-4 w-4 text-caution" />
                  Papier-Scan &amp; QR-Prüfung
                </CardTitle>
                <Badge variant="caution">JPEG / PNG ≤ 5 MB</Badge>
              </div>
              <CardDescription>
                Foto des ausgefüllten DIN-A4-Blatts hochladen. Unleserliche
                Felder (low/medium) werden markiert; Rohfoto wird nach dem Scan
                sofort gelöscht.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png"
                  className="hidden"
                  onChange={(e) => {
                    setScanFile(e.target.files?.[0] ?? null);
                    setError(null);
                  }}
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <QrCode className="h-4 w-4" />
                  Scan-Foto wählen
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={!scanFile || scanPending}
                  onClick={handleExtractOcr}
                >
                  {scanPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  {scanPending ? "Lese Handschrift …" : "OCR starten"}
                </Button>
              </div>

              {scanFile && (
                <p className="text-xs text-muted-foreground">
                  Gewählt: <strong>{scanFile.name}</strong> (
                  {(scanFile.size / 1024 / 1024).toFixed(2)} MB)
                </p>
              )}

              {matchedQr && (
                <div className="flex items-center gap-2 rounded-lg border border-health/40 bg-health/10 px-3 py-2 text-xs">
                  <CheckCircle2 className="h-4 w-4 text-health" />
                  QR zugeordnet: {matchedQr.week_id} · Sprint #
                  {matchedQr.sprint}
                </div>
              )}

              {qrWarning && (
                <div className="flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs">
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                  {qrWarning}
                </div>
              )}

              {ocrResult && (
                <div className="space-y-2 rounded-xl border border-border p-3 text-xs">
                  <p className="font-semibold">
                    OCR-Prüfansicht (amber/rot = bitte kurz prüfen)
                  </p>
                  {ocrResult.days.map((day, idx) => (
                    <div
                      key={`${day.day_label}-${idx}`}
                      className="grid grid-cols-12 gap-1.5"
                    >
                      <span className="col-span-2 flex items-center font-mono font-semibold">
                        {day.day_label}
                      </span>
                      <Input
                        value={day.rpe.value}
                        onChange={(e) => {
                          const val = e.target.value;
                          setOcrResult((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  days: prev.days.map((d, i) =>
                                    i === idx
                                      ? {
                                          ...d,
                                          rpe: { value: val, confidence: "high" },
                                        }
                                      : d
                                  ),
                                }
                              : prev
                          );
                        }}
                        placeholder="RPE"
                        className={cn(
                          "col-span-3 h-8 px-2 text-xs",
                          confidenceClass(day.rpe.confidence)
                        )}
                      />
                      <Input
                        value={day.feedback.value}
                        onChange={(e) => {
                          const val = e.target.value;
                          setOcrResult((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  days: prev.days.map((d, i) =>
                                    i === idx
                                      ? {
                                          ...d,
                                          feedback: {
                                            value: val,
                                            confidence: "high",
                                          },
                                        }
                                      : d
                                  ),
                                }
                              : prev
                          );
                        }}
                        placeholder="Feedback"
                        className={cn(
                          "col-span-7 h-8 px-2 text-xs",
                          confidenceClass(day.feedback.confidence)
                        )}
                      />
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Hybrid Manual Input & Start Council */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Wochen-Check &amp; Gremium starten
              </CardTitle>
              <CardDescription>
                Gesundheitsstatus &amp; Notizen für den 4-Schritte-Beschluss.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { key: "symptom_free", label: "100 % symptomfrei" },
                    { key: "mild_symptoms", label: "Restsymptome" },
                    { key: "sick", label: "Infekt (Veto)" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setSymptomStatus(opt.key)}
                    className={cn(
                      "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                      symptomStatus === opt.key
                        ? opt.key === "sick"
                          ? "border-destructive bg-destructive text-white"
                          : opt.key === "mild_symptoms"
                            ? "border-amber-500 bg-amber-500 text-white"
                            : "border-health bg-health text-background"
                        : "border-border bg-surface text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <Textarea
                value={weeklyNotes}
                onChange={(e) => setWeeklyNotes(e.target.value)}
                placeholder="Kurze Notizen: Wie war die Woche? Schlaf, Beine, Klimmzüge, Büro-/Familientage …"
                rows={4}
                maxLength={3000}
              />

              <Button
                type="button"
                className="w-full"
                disabled={councilPending}
                onClick={handleRunCouncil}
              >
                {councilPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                {councilPending
                  ? "3er-Gremium berät …"
                  : "4-Schritte-Review starten"}
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">
                Start-Kontext (§5.5)
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs leading-relaxed text-muted-foreground">
              {startContext}
            </CardContent>
          </Card>
        </div>

        {/* Right: 4-Step Council Output */}
        <div className="space-y-4 lg:col-span-7">
          {!council ? (
            <div className="grid grid-cols-1 gap-4">
              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Dumbbell className="h-4 w-4 text-strength" />
                      Mark Lauren · Biomechanik &amp; Kraft
                    </CardTitle>
                    <Badge variant="strength">3s Exzentrik</Badge>
                  </div>
                  <CardDescription>
                    Muskelschutz, Klimmzüge auf Position 1, Rumpfstabilität und
                    realistische Alltagsdisziplin.
                  </CardDescription>
                </CardHeader>
              </Card>
              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Bike className="h-4 w-4 text-endurance" />
                      Tadej Pogačar / Pogačar-Schule · Ausdauer
                    </CardTitle>
                    <Badge variant="endurance">Polarisierung</Badge>
                  </div>
                  <CardDescription>
                    Warm-up &lt; 95 W, Z2-Disziplin (&lt; 122 bpm), Sweet Spot,
                    Kadenz &amp; Outdoor-/Tacx-Steuerung.
                  </CardDescription>
                </CardHeader>
              </Card>
              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <HeartPulse className="h-4 w-4 text-health" />
                      Dr. Tobias Weigl · Medizin, Ernährung &amp; Schlaf
                    </CardTitle>
                    <Badge variant="health">Veto-Recht</Badge>
                  </div>
                  <CardDescription>
                    Entzündungshemmende Landküche, Schlafarchitektur (≥ 7,5
                    Std.) und verbindliches Veto bei Infekt oder ZNS-Überlast.
                  </CardDescription>
                </CardHeader>
              </Card>
            </div>
          ) : (
            <>
              {/* Medical Veto Banner */}
              {council.medical_veto.active && (
                <Card
                  className={cn(
                    "border-2",
                    council.medical_veto.severity === "veto"
                      ? "border-destructive bg-destructive/10"
                      : "border-amber-500 bg-amber-500/10"
                  )}
                >
                  <CardHeader className="pb-2">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <ShieldAlert className="h-5 w-5 text-destructive" />
                      {council.medical_veto.headline}
                    </CardTitle>
                    <CardDescription className="text-foreground">
                      {council.medical_veto.reason}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="text-xs font-medium">
                    {council.medical_veto.recommendation}
                  </CardContent>
                </Card>
              )}

              {/* Step 1: Individual Statements */}
              <div className="grid grid-cols-1 gap-3">
                {council.step1_individual_statements.map((stmt) => (
                  <Card key={stmt.persona}>
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between">
                        <CardTitle className="flex items-center gap-2 text-sm">
                          <PersonaIcon persona={stmt.persona} />
                          {stmt.coach_name}
                        </CardTitle>
                        <Badge variant="neutral">{stmt.focus_badge}</Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-1.5 text-xs leading-relaxed">
                      <p>{stmt.statement}</p>
                      <p className="rounded-lg bg-surface-muted/60 px-2.5 py-1.5 font-medium text-foreground">
                        Kernempfehlung: {stmt.key_recommendation}
                      </p>
                    </CardContent>
                  </Card>
                ))}
              </div>

              {/* Step 2: Council Discussion */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <MessageSquare className="h-4 w-4 text-muted-foreground" />
                    Bereich 2 · Gremiums-Diskussion
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-xs">
                  {council.step2_council_discussion.map((msg, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-border bg-background/60 p-2.5"
                    >
                      <span className="inline-flex items-center gap-1.5 font-semibold">
                        <PersonaIcon persona={msg.persona} />
                        {msg.coach_name}:
                      </span>{" "}
                      <span className="text-muted-foreground">{msg.message}</span>
                    </div>
                  ))}
                </CardContent>
              </Card>

              {/* Step 3: Pinned Joint Findings */}
              <Card className="border-health/40">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">
                    Bereich 3 · Gemeinsamer Befund
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <ul className="list-disc space-y-1 pl-4 text-xs leading-relaxed">
                    {council.step3_joint_findings.map((finding, idx) => (
                      <li key={idx}>{finding}</li>
                    ))}
                  </ul>
                </CardContent>
              </Card>

              {/* Step 4: Pinned Next Week Plan */}
              <Card className="border-foreground/25">
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">
                    Bereich 4 · {council.step4_weekly_plan.title}
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {council.step4_weekly_plan.guidelines_line}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="space-y-1.5 text-xs">
                    {council.step4_weekly_plan.days.map((day) => (
                      <div
                        key={day.day_label}
                        className="flex flex-col gap-0.5 rounded-lg border border-border bg-background/60 px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div>
                          <strong className="font-mono">{day.day_label}:</strong>{" "}
                          <span className="font-medium">{day.unit_label}</span>{" "}
                          <span className="text-muted-foreground">
                            — {day.details_compact}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Button
                      type="button"
                      disabled={activatePending}
                      onClick={handleActivatePlan}
                    >
                      {activatePending ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4" />
                      )}
                      Wochenplan aktivieren &amp; speichern
                    </Button>
                    <Button asChild variant="secondary" size="sm">
                      <Link href="/plan/print">
                        <Printer className="h-3.5 w-3.5" />
                        DIN-A4-PDF drucken
                      </Link>
                    </Button>
                    <Button asChild variant="secondary" size="sm">
                      <Link href="/kueche?tab=plan">
                        <Utensils className="h-3.5 w-3.5" />
                        Speiseplan in Küche
                      </Link>
                    </Button>
                  </div>

                  {activatedPlanId && (
                    <p className="rounded-lg border border-health/40 bg-health/10 px-3 py-2 text-xs">
                      Wochenplan aktiviert! Er ist jetzt in „Heute“, „Plan“ und
                      im DIN-A4-Druckblatt hinterlegt.
                    </p>
                  )}
                </CardContent>
              </Card>
            </>
          )}

          {/* Free Follow-up Chat */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">
                Nachfrage-Chat an das Gremium
              </CardTitle>
              <CardDescription className="text-xs">
                Kurze Rückfragen für spontane Alltags- oder Trainingsanpassungen.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {chatHistory.length > 0 && (
                <div className="space-y-2 text-xs">
                  {chatHistory.map((msg, i) => (
                    <div
                      key={i}
                      className={cn(
                        "rounded-xl border p-2.5",
                        msg.role === "user"
                          ? "ml-6 border-border bg-surface-muted/60"
                          : "mr-6 border-health/30 bg-health/5"
                      )}
                    >
                      {msg.role === "coach" && msg.persona && (
                        <span className="mr-1.5 inline-flex items-center gap-1 font-semibold">
                          <PersonaIcon persona={msg.persona} />
                        </span>
                      )}
                      <span>{msg.text}</span>
                      {msg.hint && (
                        <p className="mt-1 text-[11px] font-medium text-health">
                          Anpassung: {msg.hint}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={handleAskFollowUp} className="flex gap-2">
                <Input
                  value={chatQuestion}
                  onChange={(e) => setChatQuestion(e.target.value)}
                  placeholder="z. B. Ich habe heute nur 35 Minuten — was streichen?"
                  maxLength={800}
                />
                <Button
                  type="submit"
                  size="sm"
                  disabled={chatPending || chatQuestion.trim().length < 3}
                >
                  {chatPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
