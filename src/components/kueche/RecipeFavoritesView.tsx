"use client";

import * as React from "react";
import {
  Clock,
  Flame,
  Search,
  ShoppingBasket,
  Sparkles,
  Users,
} from "lucide-react";
import type { Database } from "@/types/database";
import type { RecipeIngredient } from "@/lib/validation/schemas";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

type RecipeRow = Database["public"]["Tables"]["recipes"]["Row"];

type FilterKey =
  | "all"
  | "thermomix"
  | "family"
  | "low_carb"
  | "Französisch"
  | "Italienisch"
  | "Deutsche Landküche";

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: "all", label: "Alle" },
  { key: "thermomix", label: "Thermomix" },
  { key: "family", label: "Familie 2+2" },
  { key: "low_carb", label: "Low-Carb" },
  { key: "Französisch", label: "Französisch" },
  { key: "Italienisch", label: "Italienisch" },
  { key: "Deutsche Landküche", label: "Landküche" },
];

export function RecipeFavoritesView({
  recipes,
  supermarketName,
  aisles,
}: {
  recipes: RecipeRow[];
  supermarketName: string;
  aisles: string[];
}) {
  const [query, setQuery] = React.useState("");
  const [filter, setFilter] = React.useState<FilterKey>("all");
  const [selectedId, setSelectedId] = React.useState<string | null>(
    recipes[0]?.id ?? null
  );

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return recipes.filter((r) => {
      if (filter === "thermomix" && !r.uses_thermomix) return false;
      if (filter === "family" && !r.family_friendly) return false;
      if (filter === "low_carb" && !r.low_carb) return false;
      if (
        (filter === "Französisch" ||
          filter === "Italienisch" ||
          filter === "Deutsche Landküche") &&
        r.cuisine !== filter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.cuisine.toLowerCase().includes(q) ||
        r.steps_md.toLowerCase().includes(q)
      );
    });
  }, [recipes, query, filter]);

  const activeRecipe =
    filtered.find((r) => r.id === selectedId) ?? filtered[0] ?? null;

  const ingredients = React.useMemo(() => {
    if (!activeRecipe || !Array.isArray(activeRecipe.ingredients_json)) {
      return [] as RecipeIngredient[];
    }
    return activeRecipe.ingredients_json as unknown as RecipeIngredient[];
  }, [activeRecipe]);

  return (
    <div className="space-y-5">
      {/* Search & Filters */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full lg:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Favoriten durchsuchen …"
            className="pl-9"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => {
            const active = filter === f.key;
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => setFilter(f.key)}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                  active
                    ? "border-foreground bg-foreground text-background"
                    : "border-border bg-surface text-muted-foreground hover:bg-surface-muted hover:text-foreground"
                )}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Desktop Split-View: Left List / Right Detail */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="space-y-2.5 xl:col-span-6">
          {filtered.length === 0 ? (
            <Card>
              <CardContent className="p-6 text-center text-sm text-muted-foreground">
                Keine passenden Favoriten für diesen Filter gefunden.
              </CardContent>
            </Card>
          ) : (
            filtered.map((recipe) => {
              const selected = activeRecipe?.id === recipe.id;
              return (
                <button
                  key={recipe.id}
                  type="button"
                  onClick={() => setSelectedId(recipe.id)}
                  className={cn(
                    "w-full rounded-2xl border p-4 text-left transition-colors",
                    selected
                      ? "border-health/50 bg-surface ring-1 ring-health/30"
                      : "border-border bg-surface hover:bg-surface-muted/40"
                  )}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold leading-snug">
                      {recipe.title}
                    </h3>
                    <span className="shrink-0 font-mono text-xs font-semibold text-health tabular-nums">
                      ~{recipe.est_kcal} kcal · {recipe.est_protein_g} g P
                    </span>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <Badge variant="neutral">{recipe.cuisine}</Badge>
                    <Badge variant="neutral" className="tabular-nums">
                      <Clock className="h-3 w-3" /> {recipe.prep_minutes} Min.
                    </Badge>
                    {recipe.uses_thermomix && (
                      <Badge variant="health">Thermomix</Badge>
                    )}
                    {recipe.family_friendly && (
                      <Badge variant="endurance">
                        <Users className="h-3 w-3" /> Familie 2+2
                      </Badge>
                    )}
                    {recipe.low_carb && (
                      <Badge variant="strength">Low-Carb</Badge>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="space-y-4 xl:col-span-6">
          {activeRecipe && (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge variant="health">{activeRecipe.cuisine}</Badge>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    Basis: {activeRecipe.servings_base} Portion ·{" "}
                    {activeRecipe.prep_minutes} Min.
                  </span>
                </div>
                <CardTitle className="pt-1 text-lg">
                  {activeRecipe.title}
                </CardTitle>
                <div className="flex flex-wrap gap-3 pt-1 font-mono text-xs tabular-nums text-muted-foreground">
                  <span className="inline-flex items-center gap-1 text-foreground font-semibold">
                    <Flame className="h-3.5 w-3.5 text-strength" />
                    {activeRecipe.est_kcal} kcal
                  </span>
                  <span className="text-health font-semibold">
                    {activeRecipe.est_protein_g} g Protein
                  </span>
                  {activeRecipe.est_carbs_g !== null && (
                    <span>{activeRecipe.est_carbs_g} g KH</span>
                  )}
                  {activeRecipe.est_fat_g !== null && (
                    <span>{activeRecipe.est_fat_g} g Fett</span>
                  )}
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Zutaten (Laufweg {supermarketName})
                  </h4>
                  <ul className="mt-2 divide-y divide-border/70 rounded-xl border border-border bg-background/60">
                    {ingredients.map((ing, idx) => (
                      <li
                        key={`${ing.name}-${idx}`}
                        className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                      >
                        <div>
                          <span className="font-medium text-foreground">
                            {ing.name}
                          </span>
                          <span className="ml-2 text-[11px] text-muted-foreground">
                            ({ing.aisle})
                          </span>
                        </div>
                        <span className="shrink-0 font-mono text-muted-foreground tabular-nums">
                          {ing.amount}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Zubereitung
                  </h4>
                  <div className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-foreground">
                    {activeRecipe.steps_md}
                  </div>
                </div>

                {activeRecipe.family_portion_tip && (
                  <div className="rounded-xl border border-border bg-surface-muted/50 p-3 text-xs leading-relaxed text-muted-foreground">
                    <strong className="text-foreground">
                      Praxis- &amp; Familientipp:
                    </strong>{" "}
                    {activeRecipe.family_portion_tip}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Edeka Matkovic Aisle Preview */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm">
                <ShoppingBasket className="h-4 w-4 text-health" />
                Einkaufslisten-Sortierung: {supermarketName}
              </CardTitle>
              <CardDescription className="text-xs">
                Abteilungsreihenfolge für Meilenstein 3 (inkl. 1-Klick-Transfer zu
                Google Notizen).
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-1.5">
              {aisles.map((aisle) => (
                <Badge key={aisle} variant="neutral">
                  <Sparkles className="h-3 w-3 text-health" />
                  {aisle}
                </Badge>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
