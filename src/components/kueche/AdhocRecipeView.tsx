"use client";

import * as React from "react";
import {
  BookmarkPlus,
  Camera,
  CheckCircle2,
  ChefHat,
  Clock,
  Flame,
  Loader2,
  Sparkles,
} from "lucide-react";
import {
  generateAdhocRecipeAction,
  saveGeneratedRecipeAction,
} from "@/app/(app)/kueche/actions";
import { PORTION_MODE_META } from "@/lib/kitchen/shopping";
import type {
  AdhocRecipeResponse,
  GeneratedRecipe,
  PortionMode,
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
import { Textarea } from "@/components/ui/textarea";

const CONTEXT_CHIPS = [
  "15 Min. Home-Office",
  "Thermomix",
  "Familie & Kinder 2+2",
  "Französisch",
  "Italienisch",
  "Deutsche Landküche",
  "Low-Carb",
  "High-Protein",
] as const;

export function AdhocRecipeView() {
  const [prompt, setPrompt] = React.useState("");
  const [selectedChips, setSelectedChips] = React.useState<string[]>([
    "15 Min. Home-Office",
    "Thermomix",
  ]);
  const [portionMode, setPortionMode] =
    React.useState<PortionMode>("single");
  const [photo, setPhoto] = React.useState<File | null>(null);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<AdhocRecipeResponse | null>(null);
  const [savedTitles, setSavedTitles] = React.useState<Set<string>>(new Set());

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  function toggleChip(chip: string) {
    setSelectedChips((prev) =>
      prev.includes(chip) ? prev.filter((c) => c !== chip) : [...prev, chip]
    );
  }

  async function handleGenerate() {
    setPending(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append("prompt", prompt);
      formData.append("chips", JSON.stringify(selectedChips));
      formData.append("servings_mode", portionMode);
      if (photo) {
        formData.append("photo", photo);
      }
      const res = await generateAdhocRecipeAction(formData);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setResult(res.data);
      setPhoto(null);
    } finally {
      setPending(false);
    }
  }

  async function handleSaveFavorite(recipe: GeneratedRecipe) {
    setError(null);
    const res = await saveGeneratedRecipeAction({
      title: recipe.title,
      cuisine: recipe.cuisine,
      meal_slot: "dinner",
      prep_minutes: recipe.prep_minutes,
      servings_base: recipe.servings_base,
      uses_thermomix: recipe.uses_thermomix,
      family_friendly: recipe.family_friendly,
      low_carb: recipe.low_carb,
      est_kcal: recipe.est_kcal,
      est_protein_g: recipe.est_protein_g,
      est_carbs_g: recipe.est_carbs_g,
      est_fat_g: recipe.est_fat_g,
      ingredients: recipe.ingredients,
      steps_md: recipe.steps.map((s, i) => `${i + 1}. ${s}`).join("\n"),
      family_portion_tip: recipe.family_portion_tip,
    });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setSavedTitles((prev) => new Set(prev).add(recipe.title));
  }

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ChefHat className="h-4 w-4 text-health" />
            Ad-hoc-Rezeptgenerator
          </CardTitle>
          <CardDescription>
            Beschreibe verfügbare Zutaten oder lade ein Kühlschrank-Foto (JPEG /
            PNG, max. 5 MB) hoch. Die KI beachtet Thermomix, Familien-Portionen
            und deine Protein-Ziele.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {CONTEXT_CHIPS.map((chip) => {
              const active = selectedChips.includes(chip);
              return (
                <button
                  key={chip}
                  type="button"
                  onClick={() => toggleChip(chip)}
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                    active
                      ? "border-health bg-health/15 text-foreground"
                      : "border-border bg-surface text-muted-foreground hover:text-foreground"
                  )}
                >
                  {chip}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(Object.keys(PORTION_MODE_META) as PortionMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setPortionMode(mode)}
                className={cn(
                  "rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors",
                  portionMode === mode
                    ? "border-foreground bg-foreground text-background"
                    : "border-border bg-background text-muted-foreground hover:text-foreground"
                )}
              >
                {PORTION_MODE_META[mode].label}
              </button>
            ))}
          </div>

          <Textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="z. B. Ich habe noch Lachsfilet, Zucchini, körnigen Frischkäse und Zitrone — Lust auf etwas Cremiges ohne Sahne."
            rows={3}
            maxLength={1200}
          />

          <div className="flex flex-wrap items-center gap-3">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null;
                setPhoto(file);
                setError(null);
              }}
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
            >
              <Camera className="h-4 w-4" />
              Kühlschrank-Foto
            </Button>
            {photo && (
              <Badge variant="health">
                {photo.name} ({(photo.size / 1024 / 1024).toFixed(2)} MB)
              </Badge>
            )}
            <Button
              type="button"
              disabled={pending || prompt.trim().length < 3}
              onClick={handleGenerate}
            >
              {pending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              {pending ? "Entwickle Rezepte …" : "Rezepte vorschlagen"}
            </Button>
          </div>

          {error && (
            <p className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </p>
          )}
        </CardContent>
      </Card>

      {result && (
        <div className="space-y-4">
          {result.detected_ingredients.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-muted-foreground">
                Erkannte Zutaten:
              </span>
              {result.detected_ingredients.map((item) => (
                <Badge key={item} variant="neutral">
                  {item}
                </Badge>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {result.recipes.map((recipe) => {
              const saved = savedTitles.has(recipe.title);
              return (
                <Card key={recipe.title}>
                  <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge variant="health">{recipe.cuisine}</Badge>
                      <Badge variant="neutral" className="tabular-nums">
                        <Clock className="h-3 w-3" /> {recipe.prep_minutes} Min.
                      </Badge>
                    </div>
                    <CardTitle className="pt-1 text-base">
                      {recipe.title}
                    </CardTitle>
                    <div className="flex flex-wrap gap-3 font-mono text-xs tabular-nums text-muted-foreground">
                      <span className="inline-flex items-center gap-1 font-semibold text-foreground">
                        <Flame className="h-3.5 w-3.5 text-strength" />
                        {recipe.est_kcal} kcal
                      </span>
                      <span className="font-semibold text-health">
                        {recipe.est_protein_g} g P
                      </span>
                      <span>{recipe.est_carbs_g} g KH</span>
                      <span>{recipe.est_fat_g} g F</span>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3 text-xs">
                    <ul className="divide-y divide-border/70 rounded-xl border border-border bg-background/60">
                      {recipe.ingredients.map((ing, idx) => (
                        <li
                          key={`${ing.name}-${idx}`}
                          className="flex items-center justify-between px-3 py-1.5"
                        >
                          <span className="font-medium">
                            {ing.name}{" "}
                            <span className="text-[10px] text-muted-foreground">
                              ({ing.aisle})
                            </span>
                          </span>
                          <span className="font-mono text-muted-foreground tabular-nums">
                            {ing.amount}
                          </span>
                        </li>
                      ))}
                    </ul>

                    <ol className="list-decimal space-y-1 pl-4 text-sm leading-relaxed">
                      {recipe.steps.map((step, i) => (
                        <li key={i}>{step}</li>
                      ))}
                    </ol>

                    {recipe.family_portion_tip && (
                      <p className="rounded-lg bg-surface-muted/60 p-2.5 text-muted-foreground">
                        <strong className="text-foreground">Familientipp:</strong>{" "}
                        {recipe.family_portion_tip}
                      </p>
                    )}

                    <Button
                      type="button"
                      size="sm"
                      disabled={saved}
                      onClick={() => handleSaveFavorite(recipe)}
                    >
                      {saved ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <BookmarkPlus className="h-3.5 w-3.5" />
                      )}
                      {saved ? "Als Favorit gespeichert" : "Als Favorit speichern"}
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
