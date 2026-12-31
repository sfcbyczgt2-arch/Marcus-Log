import type { Metadata } from "next";
import { requireAuthorizedUser } from "@/lib/auth/session";
import {
  AI_USAGE_SUMMARY_SELECT,
  CANTEEN_MENU_SELECT,
  MEAL_LOG_HEUTE_SELECT,
  RECIPE_FAVORITE_SELECT,
  SHOPPING_LIST_SELECT,
  USER_SETTINGS_KUECHE_SELECT,
  toRecipeFavoriteDto,
} from "@/lib/dto";
import { DEFAULT_AI_MONTHLY_BUDGET_CAP_EUR } from "@/lib/security/circuit-breaker";
import { EDEKA_MATKOVIC_AISLES } from "@/lib/seed/marcus-seed-data";
import {
  canteenAnalysisResponseSchema,
  shoppingItemSchema,
  type CanteenAnalysisResponse,
  type ShoppingItem,
} from "@/lib/validation/schemas";
import { KitchenTabs } from "@/components/kueche/KitchenTabs";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Küche",
};

function parseShoppingItems(raw: unknown): ShoppingItem[] {
  if (!Array.isArray(raw)) return [];
  const items: ShoppingItem[] = [];
  for (const entry of raw) {
    const res = shoppingItemSchema.safeParse(entry);
    if (res.success) items.push(res.data);
  }
  return items;
}

export default async function KuechePage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const params = await searchParams;
  const { supabase, user } = await requireAuthorizedUser();

  const now = new Date();
  const todayIso = now.toISOString().slice(0, 10);
  const monthStartIso = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0)
  ).toISOString();

  const [
    { data: recipes },
    { data: settings },
    { data: activeList },
    { data: latestCanteen },
    { data: todayMeals },
    { data: aiUsageRows },
  ] = await Promise.all([
    supabase
      .from("recipes")
      .select(RECIPE_FAVORITE_SELECT)
      .eq("user_id", user.id)
      .order("is_favorite", { ascending: false })
      .order("prep_minutes", { ascending: true }),
    supabase
      .from("user_settings")
      .select(USER_SETTINGS_KUECHE_SELECT)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("shopping_lists")
      .select(SHOPPING_LIST_SELECT)
      .eq("user_id", user.id)
      .eq("status", "active")
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("canteen_menus")
      .select(CANTEEN_MENU_SELECT)
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("meal_logs")
      .select(MEAL_LOG_HEUTE_SELECT)
      .eq("user_id", user.id)
      .eq("date", todayIso),
    supabase
      .from("ai_usage_logs")
      .select(AI_USAGE_SUMMARY_SELECT)
      .eq("user_id", user.id)
      .gte("created_at", monthStartIso),
  ]);

  const aisles = Array.isArray(settings?.supermarket_aisle_order_json)
    ? (settings.supermarket_aisle_order_json as string[])
    : [...EDEKA_MATKOVIC_AISLES];

  const shoppingItems = activeList
    ? parseShoppingItems(activeList.items_json)
    : [];

  let canteenAnalysis: CanteenAnalysisResponse | null = null;
  if (latestCanteen?.parsed_days_json) {
    const parsedCanteen = canteenAnalysisResponseSchema.safeParse(
      latestCanteen.parsed_days_json
    );
    if (parsedCanteen.success) {
      canteenAnalysis = parsedCanteen.data;
    }
  }

  let loggedKcalToday = 0;
  let loggedProteinTodayG = 0;
  for (const meal of todayMeals ?? []) {
    loggedKcalToday += Number(meal.est_kcal ?? 0);
    loggedProteinTodayG += Number(meal.est_protein_g ?? 0);
  }

  let monthlyAiCostEur = 0;
  for (const row of aiUsageRows ?? []) {
    monthlyAiCostEur += Number(row.estimated_cost_eur ?? 0);
  }

  const dailyKcalTarget = settings?.kcal_rest_max ?? 2200;
  const dailyProteinTargetG = settings?.protein_target_max_g ?? 170;
  const kcalCorridorText = settings
    ? `${settings.kcal_rest_min}–${settings.kcal_rest_max} (Ruhe) · ${settings.kcal_strength_min}–${settings.kcal_strength_max} (Kraft) · ${settings.kcal_bike_min}–${settings.kcal_bike_max} (Rad)`
    : "2000–2200 (Ruhe) · 2250–2450 (Kraft) · 2450–2800 (Rad)";
  const proteinTargetText = settings
    ? `${settings.protein_target_min_g}–${settings.protein_target_max_g}`
    : "155–180";

  return (
    <div className="space-y-6">
      <header className="border-b border-border pb-5">
        <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Ernährung &amp; Landküche
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">
          Küche &amp; Einkauf
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Entspannte Recomposition ohne Gramm-Wiegestress ·{" "}
          {recipes?.length ?? 0} bewährte Favoriten ·{" "}
          {shoppingItems.filter((i) => !i.checked).length} offene Artikel auf der
          Einkaufsliste.
        </p>
      </header>

      <KitchenTabs
        key={params.tab ?? "favoriten"}
        initialTab={params.tab ?? "favoriten"}
        todayIso={todayIso}
        recipes={(recipes ?? []).map(toRecipeFavoriteDto)}
        supermarketName={
          settings?.supermarket_name ?? "Edeka Matkovic, Höfingen"
        }
        aisles={aisles}
        googleKeepListUrl={settings?.google_keep_list_url ?? null}
        shoppingListId={activeList?.id ?? null}
        shoppingItems={shoppingItems}
        lastExportedAt={activeList?.last_exported_to_keep_at ?? null}
        canteenAnalysis={canteenAnalysis}
        canteenWeekId={latestCanteen?.week_id ?? null}
        dailyKcalTarget={dailyKcalTarget}
        dailyProteinTargetG={dailyProteinTargetG}
        loggedKcalToday={loggedKcalToday}
        loggedProteinTodayG={loggedProteinTodayG}
        kcalCorridorText={kcalCorridorText}
        proteinTargetText={proteinTargetText}
        monthlyAiCostEur={monthlyAiCostEur}
        monthlyAiCapEur={DEFAULT_AI_MONTHLY_BUDGET_CAP_EUR}
      />
    </div>
  );
}
