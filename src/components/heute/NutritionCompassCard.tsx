"use client";

import * as React from "react";
import Link from "next/link";
import { Plus, Trash2, UtensilsCrossed } from "lucide-react";
import {
  logQuickMealPresetAction,
  removeQuickMealLogAction,
} from "@/app/(app)/heute/actions";
import type { DayMode, QuickMealPresetKey } from "@/lib/validation/schemas";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export interface MealLogItemDto {
  id: string;
  slot: string;
  title: string;
  est_kcal: number;
  est_protein_g: number;
}

interface NutritionCompassCardProps {
  dateIso: string;
  activeDayMode: DayMode;
  kcalRange: string;
  kcalStrictFloor: number;
  proteinTargetMinG: number;
  proteinTargetMaxG: number;
  loggedMeals: MealLogItemDto[];
}

const PRESET_BUTTONS: Array<{
  key: QuickMealPresetKey;
  label: string;
  meta: string;
}> = [
  { key: "skyr_bowl", label: "Skyr-Bowl", meta: "550 kcal · 30 g P" },
  {
    key: "metabolismus_ruehrei",
    label: "Metabolismus-Rührei",
    meta: "410 kcal · 38 g P",
  },
  {
    key: "isoclear_whey",
    label: "ESN Isoclear",
    meta: "95 kcal · 25 g P",
  },
];

export function NutritionCompassCard({
  dateIso,
  activeDayMode,
  kcalRange,
  kcalStrictFloor,
  proteinTargetMinG,
  proteinTargetMaxG,
  loggedMeals,
}: NutritionCompassCardProps) {
  const [isPending, startTransition] = React.useTransition();
  const [error, setError] = React.useState<string | null>(null);

  const totalKcal = loggedMeals.reduce((sum, m) => sum + (m.est_kcal ?? 0), 0);
  const totalProtein = loggedMeals.reduce(
    (sum, m) => sum + (m.est_protein_g ?? 0),
    0
  );

  function handleAddPreset(preset: QuickMealPresetKey) {
    setError(null);
    startTransition(async () => {
      const res = await logQuickMealPresetAction({ date: dateIso, preset });
      if (!res.ok) {
        setError(res.error ?? "Mahlzeit konnte nicht geloggt werden.");
      }
    });
  }

  function handleRemove(id: string) {
    setError(null);
    startTransition(async () => {
      const res = await removeQuickMealLogAction({ id });
      if (!res.ok) {
        setError(res.error ?? "Eintrag konnte nicht entfernt werden.");
      }
    });
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <UtensilsCrossed className="h-4 w-4 text-health" />
            Ernährungskompass Heute
          </CardTitle>
          <Badge variant="health" className="tabular-nums">
            {proteinTargetMinG}–{proteinTargetMaxG} g P
          </Badge>
        </div>
        <CardDescription className="tabular-nums">
          Orientierungsbudget: ~{kcalRange} kcal · Untergrenze {kcalStrictFloor}{" "}
          kcal
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="rounded-xl border border-border bg-background/70 p-3 text-xs leading-relaxed text-muted-foreground">
          {activeDayMode === "office" &&
            "Büro-Modus aktiv: Kantinen-Berater wählt heute das proteinreichste Gericht + Salatbar-Tipp."}
          {activeDayMode === "home_office" &&
            "Home-Office-Modus aktiv: 60-Min.-Gesamtfenster · max. 12–15 Min. aktive Kochzeit (Thermomix-Klassiker bereit)."}
          {activeDayMode === "family_day" &&
            "Familientag-Modus aktiv: Einfache Teller-Teilung am Herd (2+2) und strikt 0 ungetrackte Kinderreste."}
        </div>

        {/* 1-Klick Routinen */}
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            1-Klick-Routinen
          </p>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
            {PRESET_BUTTONS.map((btn) => (
              <Button
                key={btn.key}
                type="button"
                variant="secondary"
                size="sm"
                disabled={isPending}
                onClick={() => handleAddPreset(btn.key)}
                className="h-auto flex-col items-start gap-0.5 px-2.5 py-2 text-left"
              >
                <span className="inline-flex items-center gap-1 text-xs font-semibold">
                  <Plus className="h-3 w-3" />
                  {btn.label}
                </span>
                <span className="text-[10px] text-muted-foreground tabular-nums">
                  {btn.meta}
                </span>
              </Button>
            ))}
          </div>
        </div>

        {error && <p className="text-xs text-veto">{error}</p>}

        {/* Logged Meals Summary */}
        {loggedMeals.length > 0 && (
          <div className="space-y-2 rounded-xl border border-border bg-background/50 p-3">
            <div className="flex items-center justify-between text-xs font-semibold tabular-nums">
              <span>Heute geloggt</span>
              <span className="text-health">
                {totalKcal} kcal · {totalProtein} g P
              </span>
            </div>
            <ul className="space-y-1.5">
              {loggedMeals.map((meal) => (
                <li
                  key={meal.id}
                  className="flex items-center justify-between gap-2 text-xs text-muted-foreground"
                >
                  <span className="truncate">{meal.title}</span>
                  <div className="flex shrink-0 items-center gap-2 tabular-nums">
                    <span>
                      {meal.est_kcal} / {meal.est_protein_g} g
                    </span>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleRemove(meal.id)}
                      className="rounded p-0.5 text-muted-foreground hover:bg-surface-muted hover:text-veto"
                      title="Entfernen"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex flex-wrap gap-2 pt-1">
          <Button asChild size="sm" variant="secondary">
            <Link href="/kueche?tab=favoriten">8 Favoriten öffnen</Link>
          </Button>
          <Button asChild size="sm" variant="ghost">
            <Link href="/kueche?tab=kantine">Kantine prüfen</Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
