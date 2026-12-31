"use client";

import * as React from "react";
import { CalendarRange, Loader2, Sparkles } from "lucide-react";
import { generateWeeklyMealPlanAction } from "@/app/(app)/kueche/actions";
import type { WeeklyMealPlanResponse } from "@/lib/validation/schemas";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface MealPlanViewProps {
  kcalCorridorText: string;
  proteinTargetText: string;
  monthlyAiCostEur: number;
  monthlyAiCapEur: number;
}

export function MealPlanView({
  kcalCorridorText,
  proteinTargetText,
  monthlyAiCostEur,
  monthlyAiCapEur,
}: MealPlanViewProps) {
  const [plan, setPlan] = React.useState<WeeklyMealPlanResponse | null>(null);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleGenerate() {
    setPending(true);
    setError(null);
    try {
      const res = await generateWeeklyMealPlanAction();
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setPlan(res.data);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarRange className="h-4 w-4 text-health" />
              Wochen-Ernährungsplan (Sport + Nordstern)
            </CardTitle>
            <Badge variant="neutral" className="font-mono tabular-nums">
              KI-Budget: {monthlyAiCostEur.toFixed(2)} € /{" "}
              {monthlyAiCapEur.toFixed(2)} €
            </Badge>
          </div>
          <CardDescription>
            Korridore: {kcalCorridorText} · Protein: {proteinTargetText} g/Tag ·
            Feste Routinen (Skyr-Bowl, Rührei, Isoclear Whey) &amp;
            18:00-Uhr-Carb-Timing an Radtagen.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <Button type="button" disabled={pending} onClick={handleGenerate}>
            {pending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            {pending
              ? "Erstelle 7-Tage-Plan …"
              : "Wochen-Speiseplan mit Gemini erzeugen"}
          </Button>

          {error && (
            <p className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </p>
          )}
        </CardContent>
      </Card>

      {plan && (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            <strong className="text-foreground">Wochenfokus:</strong>{" "}
            {plan.week_focus}
          </p>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {plan.days.map((day) => (
              <Card key={day.day_label}>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-sm">{day.day_label}</CardTitle>
                    <Badge
                      variant={
                        day.day_type === "Radtag"
                          ? "endurance"
                          : day.day_type === "Krafttag"
                            ? "strength"
                            : "neutral"
                      }
                    >
                      {day.day_type}
                    </Badge>
                  </div>
                  <CardDescription className="font-mono text-xs tabular-nums">
                    ~{day.kcal_target} kcal · {day.protein_target_g} g Protein
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2 text-xs">
                  <p>
                    <strong className="text-foreground">Frühstück:</strong>{" "}
                    {day.breakfast}
                  </p>
                  <p>
                    <strong className="text-foreground">Mittag:</strong>{" "}
                    {day.lunch}
                  </p>
                  <p>
                    <strong className="text-foreground">Abend:</strong>{" "}
                    {day.dinner}
                  </p>
                  {day.snack_or_timing && (
                    <p className="rounded-lg bg-surface-muted/60 px-2.5 py-1.5 text-muted-foreground">
                      {day.snack_or_timing}
                    </p>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
