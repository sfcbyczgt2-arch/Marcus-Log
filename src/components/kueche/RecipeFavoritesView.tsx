"use client";

import * as React from "react";
import {
  Clock,
  Flame,
  Heart,
  Loader2,
  Search,
  ShoppingBasket,
  Users,
} from "lucide-react";
import {
  addRecipeToShoppingListAction,
  toggleRecipeFavoriteAction,
} from "@/app/(app)/kueche/actions";
import type { RecipeFavoriteDto } from "@/lib/dto";
import {
  PORTION_MODE_META,
  scaleRecipeIngredients,
} from "@/lib/kitchen/shopping";
import type {
  PortionMode,
  RecipeIngredient,
  ShoppingItem,
} from "@/lib/validation/schemas";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ShoppingListCard } from "@/components/kueche/ShoppingListCard";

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
  googleKeepListUrl,
  initialShoppingListId,
  initialShoppingItems,
  initialLastExportedAt,
}: {
  recipes: RecipeFavoriteDto[];
  supermarketName: string;
  aisles: string[];
  googleKeepListUrl: string | null;
  initialShoppingListId: string | null;
  initialShoppingItems: ShoppingItem[];
  initialLastExportedAt: string | null;
}) {
  const [query, setQuery] = React.useState("");
  const [filter, setFilter] = React.useState<FilterKey>("all");
  const [selectedId, setSelectedId] = React.useState<string | null>(
    recipes[0]?.id ?? null
  );
  const [portionMode, setPortionMode] =
    React.useState<PortionMode>("single");
  const [favoriteOverrides, setFavoriteOverrides] = React.useState<
    Record<string, boolean>
  >({});
  const [shoppingListId, setShoppingListId] = React.useState<string | null>(
    initialShoppingListId
  );
  const [shoppingItems, setShoppingItems] = React.useState<ShoppingItem[]>(
    initialShoppingItems
  );
  const [addingToList, setAddingToList] = React.useState(false);
  const [listMessage, setListMessage] = React.useState<string | null>(null);
  const [listError, setListError] = React.useState<string | null>(null);

  const localRecipes = React.useMemo(
    () =>
      recipes.map((r) =>
        r.id in favoriteOverrides
          ? { ...r, is_favorite: favoriteOverrides[r.id] }
          : r
      ),
    [recipes, favoriteOverrides]
  );

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return localRecipes.filter((r) => {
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
  }, [localRecipes, query, filter]);

  const activeRecipe =
    filtered.find((r) => r.id === selectedId) ?? filtered[0] ?? null;

  const baseIngredients = React.useMemo(() => {
    if (!activeRecipe || !Array.isArray(activeRecipe.ingredients_json)) {
      return [] as RecipeIngredient[];
    }
    return activeRecipe.ingredients_json as unknown as RecipeIngredient[];
  }, [activeRecipe]);

  const scaledIngredients = React.useMemo(
    () => scaleRecipeIngredients(baseIngredients, portionMode),
    [baseIngredients, portionMode]
  );

  async function handleAddRecipeToList() {
    if (!activeRecipe) return;
    setAddingToList(true);
    setListMessage(null);
    setListError(null);
    try {
      const res = await addRecipeToShoppingListAction({
        recipe_id: activeRecipe.id,
        portion_mode: portionMode,
      });
      if (!res.ok) {
        setListError(res.error);
        return;
      }
      setShoppingListId(res.data.list_id);
      setShoppingItems(res.data.items);
      setListMessage(
        `Zutaten für „${activeRecipe.title}“ (${PORTION_MODE_META[portionMode].label}) ergänzt.`
      );
    } finally {
      setAddingToList(false);
    }
  }

  async function handleToggleFavorite(recipe: RecipeFavoriteDto) {
    const next = !recipe.is_favorite;
    setFavoriteOverrides((prev) => ({ ...prev, [recipe.id]: next }));
    const res = await toggleRecipeFavoriteAction({
      id: recipe.id,
      is_favorite: next,
    });
    if (!res.ok) {
      setFavoriteOverrides((prev) => ({
        ...prev,
        [recipe.id]: recipe.is_favorite,
      }));
      setListError(res.error);
    }
  }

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

      {/* Desktop Split-View: Left List / Right Detail + Shopping List */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="space-y-2.5 xl:col-span-5">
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
                  onClick={() => {
                    setSelectedId(recipe.id);
                    setListMessage(null);
                  }}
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

        <div className="space-y-4 xl:col-span-7">
          {activeRecipe && (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge variant="health">{activeRecipe.cuisine}</Badge>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {activeRecipe.prep_minutes} Min.
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => handleToggleFavorite(activeRecipe)}
                  >
                    <Heart
                      className={cn(
                        "h-4 w-4",
                        activeRecipe.is_favorite &&
                          "fill-rose-500 text-rose-500"
                      )}
                    />
                    {activeRecipe.is_favorite ? "Favorit" : "Merken"}
                  </Button>
                </div>
                <CardTitle className="pt-1 text-lg">
                  {activeRecipe.title}
                </CardTitle>
                <div className="flex flex-wrap gap-3 pt-1 font-mono text-xs tabular-nums text-muted-foreground">
                  <span className="inline-flex items-center gap-1 font-semibold text-foreground">
                    <Flame className="h-3.5 w-3.5 text-strength" />
                    {activeRecipe.est_kcal} kcal
                  </span>
                  <span className="font-semibold text-health">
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
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Portions-Skalierer
                    </h4>
                    <div className="flex flex-wrap gap-1">
                      {(Object.keys(PORTION_MODE_META) as PortionMode[]).map(
                        (mode) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => setPortionMode(mode)}
                            className={cn(
                              "rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors",
                              portionMode === mode
                                ? "border-foreground bg-foreground text-background"
                                : "border-border bg-background text-muted-foreground hover:text-foreground"
                            )}
                          >
                            {PORTION_MODE_META[mode].label}
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  <ul className="divide-y divide-border/70 rounded-xl border border-border bg-background/60">
                    {scaledIngredients.map((ing, idx) => (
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

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Button
                      type="button"
                      size="sm"
                      disabled={addingToList}
                      onClick={handleAddRecipeToList}
                    >
                      {addingToList ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <ShoppingBasket className="h-3.5 w-3.5" />
                      )}
                      Auf Einkaufsliste ({PORTION_MODE_META[portionMode].label})
                    </Button>
                  </div>
                  {listMessage && (
                    <p className="text-xs text-health">{listMessage}</p>
                  )}
                  {listError && (
                    <p className="text-xs text-destructive">{listError}</p>
                  )}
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

          <ShoppingListCard
            listId={shoppingListId}
            items={shoppingItems}
            onItemsChange={(nextId, nextItems) => {
              setShoppingListId(nextId);
              setShoppingItems(nextItems);
            }}
            supermarketName={supermarketName}
            aisles={aisles}
            googleKeepListUrl={googleKeepListUrl}
            lastExportedAt={initialLastExportedAt}
          />
        </div>
      </div>
    </div>
  );
}
