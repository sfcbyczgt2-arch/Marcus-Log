"use client";

import * as React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileUp,
  Loader2,
  Plus,
  Salad,
  Sparkles,
  Utensils,
} from "lucide-react";
import {
  analyzeCanteenTextAction,
  analyzeCanteenUploadAction,
  logCanteenDishToTodayAction,
} from "@/app/(app)/kueche/actions";
import { computeEveningGap } from "@/lib/kitchen/canteen";
import type {
  CanteenAnalysisResponse,
  CanteenDish,
} from "@/lib/validation/schemas";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";

interface CanteenAdvisorViewProps {
  todayIso: string;
  initialAnalysis: CanteenAnalysisResponse | null;
  initialWeekId: string | null;
  dailyKcalTarget: number;
  dailyProteinTargetG: number;
  loggedKcalToday: number;
  loggedProteinTodayG: number;
}

export function CanteenAdvisorView({
  todayIso,
  initialAnalysis,
  initialWeekId,
  dailyKcalTarget,
  dailyProteinTargetG,
  loggedKcalToday,
  loggedProteinTodayG,
}: CanteenAdvisorViewProps) {
  const [analysis, setAnalysis] =
    React.useState<CanteenAnalysisResponse | null>(initialAnalysis);
  const [menuText, setMenuText] = React.useState("");
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [loggedDishName, setLoggedDishName] = React.useState<string | null>(
    null
  );
  const [selectedDishForGap, setSelectedDishForGap] =
    React.useState<CanteenDish | null>(null);

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const firstWinner = React.useMemo(() => {
    const firstDay = analysis?.days[0];
    if (!firstDay) return null;
    return firstDay.dishes.find((d) => d.is_winner) ?? firstDay.dishes[0] ?? null;
  }, [analysis]);

  const gap = React.useMemo(
    () =>
      computeEveningGap({
        dailyKcalTarget,
        dailyProteinTargetG,
        loggedKcal: loggedKcalToday,
        loggedProteinG: loggedProteinTodayG,
        plannedDishKcal: selectedDishForGap?.est_kcal ?? firstWinner?.est_kcal,
        plannedDishProteinG:
          selectedDishForGap?.est_protein_g ?? firstWinner?.est_protein_g,
      }),
    [
      dailyKcalTarget,
      dailyProteinTargetG,
      loggedKcalToday,
      loggedProteinTodayG,
      selectedDishForGap,
      firstWinner,
    ]
  );

  function handlePaste(e: React.ClipboardEvent<HTMLDivElement>) {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) {
          setSelectedFile(file);
          setError(null);
          break;
        }
      }
    }
  }

  async function handleAnalyze() {
    setError(null);
    setLoggedDishName(null);
    setPending(true);
    try {
      if (selectedFile) {
        const formData = new FormData();
        formData.append("file", selectedFile);
        if (menuText.trim()) formData.append("note", menuText.trim());
        const res = await analyzeCanteenUploadAction(formData);
        if (!res.ok) {
          setError(res.error);
          return;
        }
        setAnalysis(res.data);
        setSelectedFile(null);
        setMenuText("");
      } else {
        const res = await analyzeCanteenTextAction({
          menu_text: menuText,
        });
        if (!res.ok) {
          setError(res.error);
          return;
        }
        setAnalysis(res.data);
        setMenuText("");
      }
    } finally {
      setPending(false);
    }
  }

  async function handleLogDish(dish: CanteenDish) {
    setError(null);
    const res = await logCanteenDishToTodayAction({
      date: todayIso,
      title: `Kantine: ${dish.name}`,
      est_kcal: dish.est_kcal,
      est_protein_g: dish.est_protein_g,
      est_carbs_g: dish.est_carbs_g,
      est_fat_g: dish.est_fat_g,
    });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setLoggedDishName(dish.name);
    setSelectedDishForGap(dish);
  }

  return (
    <div className="space-y-5" onPaste={handlePaste}>
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Utensils className="h-4 w-4 text-health" />
              Kantinen-Berater (Büro-Modus)
            </CardTitle>
            {initialWeekId && (
              <Badge variant="neutral">Aktive Woche: {initialWeekId}</Badge>
            )}
          </div>
          <CardDescription>
            Wochen-PDF (max. 10 MB), Tages-Foto/Screenshot (max. 5 MB, auch{" "}
            <kbd className="rounded border border-border px-1 py-0.5 text-[10px]">
              Strg+V
            </kbd>
            ) oder Text eingeben. Rohdateien werden nach der Analyse sofort
            gelöscht.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,image/jpeg,image/png"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null;
                setSelectedFile(file);
                setError(null);
              }}
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
            >
              <FileUp className="h-4 w-4" />
              PDF / Foto wählen
            </Button>
            {selectedFile ? (
              <Badge variant="health">
                {selectedFile.name} (
                {(selectedFile.size / 1024 / 1024).toFixed(2)} MB)
              </Badge>
            ) : (
              <span className="text-xs text-muted-foreground">
                JPEG, PNG (≤ 5 MB) oder PDF (≤ 10 MB) — Magic-Bytes geprüft
              </span>
            )}
          </div>

          <Textarea
            value={menuText}
            onChange={(e) => setMenuText(e.target.value)}
            placeholder="Optional Speiseplan-Text einfügen (z. B. Montag: 1. Hähnchenbrust mit Rosmarinkartoffeln, 2. Käsespätzle, 3. Linsen-Curry …)"
            rows={4}
            maxLength={8000}
          />

          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              disabled={pending || (!selectedFile && menuText.trim().length < 10)}
              onClick={handleAnalyze}
            >
              {pending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              {pending ? "Analysiere mit Gemini …" : "Speiseplan analysieren"}
            </Button>
            {selectedFile && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setSelectedFile(null)}
              >
                Datei entfernen
              </Button>
            )}
          </div>

          {error && (
            <div className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </div>
          )}
          {loggedDishName && (
            <div className="flex items-center gap-2 rounded-xl border border-health/40 bg-health/10 px-3 py-2 text-xs text-foreground">
              <CheckCircle2 className="h-4 w-4 text-health" />
              „{loggedDishName}“ wurde in deinen heutigen Ernährungs-Kompass
              übernommen.
            </div>
          )}
        </CardContent>
      </Card>

      {/* Evening Protein Gap Card */}
      <Card className="border-health/30 bg-surface">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Abend-Lücke (live berechnet)</CardTitle>
          <CardDescription className="text-xs">
            Nach bisher geloggten Mahlzeiten ({loggedKcalToday} kcal ·{" "}
            {loggedProteinTodayG} g P) plus gewähltem Kantinen-Gericht
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-4 font-mono text-sm tabular-nums">
            <span>
              <strong className="text-health">{gap.remainingProteinG} g</strong>{" "}
              Protein offen
            </span>
            <span>
              <strong className="text-foreground">{gap.remainingKcal}</strong>{" "}
              kcal Puffer
            </span>
          </div>
          <p className="text-xs text-muted-foreground">{gap.suggestion}</p>
        </CardContent>
      </Card>

      {analysis && (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">{analysis.summary}</p>
          {analysis.days.map((day, idx) => (
            <Card key={`${day.day_label}-${idx}`}>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-base">{day.day_label}</CardTitle>
                  <Badge variant="health">Gewinner: {day.winner_name}</Badge>
                </div>
                <div className="mt-1 flex items-start gap-2 rounded-lg bg-surface-muted/60 px-3 py-2 text-xs text-muted-foreground">
                  <Salad className="mt-0.5 h-3.5 w-3.5 shrink-0 text-health" />
                  <span>
                    <strong className="text-foreground">Salatbar-Tipp:</strong>{" "}
                    {day.salad_bar_tip}
                  </span>
                </div>
              </CardHeader>
              <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                {day.dishes.map((dish, dIdx) => (
                  <div
                    key={`${dish.name}-${dIdx}`}
                    className={
                      dish.is_winner
                        ? "flex flex-col justify-between rounded-xl border border-health/50 bg-health/5 p-3"
                        : "flex flex-col justify-between rounded-xl border border-border bg-background/60 p-3"
                    }
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold leading-snug">
                          {dish.name}
                        </p>
                        {dish.is_winner && (
                          <Badge variant="health" className="shrink-0">
                            Tipp
                          </Badge>
                        )}
                      </div>
                      {dish.description && (
                        <p className="text-xs text-muted-foreground">
                          {dish.description}
                        </p>
                      )}
                      <div className="flex flex-wrap gap-2 pt-1 font-mono text-[11px] tabular-nums">
                        <span className="font-semibold">
                          ~{dish.est_kcal} kcal
                        </span>
                        <span className="font-semibold text-health">
                          {dish.est_protein_g} g P
                        </span>
                        <span className="text-muted-foreground">
                          {dish.est_carbs_g} g KH
                        </span>
                        <span className="text-muted-foreground">
                          {dish.est_fat_g} g F
                        </span>
                      </div>
                      {dish.macro_trap && (
                        <p className="flex items-start gap-1 text-[11px] text-amber-600 dark:text-amber-400">
                          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                          {dish.macro_trap}
                        </p>
                      )}
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-border/60 pt-2">
                      <Badge variant="neutral" className="text-[10px]">
                        Konfidenz: {dish.confidence}
                      </Badge>
                      <Button
                        type="button"
                        size="sm"
                        variant={dish.is_winner ? "default" : "secondary"}
                        onClick={() => handleLogDish(dish)}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Heute loggen
                      </Button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
