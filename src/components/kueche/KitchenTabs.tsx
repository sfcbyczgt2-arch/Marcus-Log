"use client";

import * as React from "react";
import { BookHeart, CalendarRange, ChefHat, Utensils } from "lucide-react";
import type { RecipeFavoriteDto } from "@/lib/dto";
import type {
  CanteenAnalysisResponse,
  ShoppingItem,
} from "@/lib/validation/schemas";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RecipeFavoritesView } from "@/components/kueche/RecipeFavoritesView";
import { CanteenAdvisorView } from "@/components/kueche/CanteenAdvisorView";
import { AdhocRecipeView } from "@/components/kueche/AdhocRecipeView";
import { MealPlanView } from "@/components/kueche/MealPlanView";

interface KitchenTabsProps {
  initialTab: string;
  todayIso: string;
  recipes: RecipeFavoriteDto[];
  supermarketName: string;
  aisles: string[];
  googleKeepListUrl: string | null;
  shoppingListId: string | null;
  shoppingItems: ShoppingItem[];
  lastExportedAt: string | null;
  canteenAnalysis: CanteenAnalysisResponse | null;
  canteenWeekId: string | null;
  dailyKcalTarget: number;
  dailyProteinTargetG: number;
  loggedKcalToday: number;
  loggedProteinTodayG: number;
  kcalCorridorText: string;
  proteinTargetText: string;
  monthlyAiCostEur: number;
  monthlyAiCapEur: number;
}

export function KitchenTabs({
  initialTab,
  todayIso,
  recipes,
  supermarketName,
  aisles,
  googleKeepListUrl,
  shoppingListId,
  shoppingItems,
  lastExportedAt,
  canteenAnalysis,
  canteenWeekId,
  dailyKcalTarget,
  dailyProteinTargetG,
  loggedKcalToday,
  loggedProteinTodayG,
  kcalCorridorText,
  proteinTargetText,
  monthlyAiCostEur,
  monthlyAiCapEur,
}: KitchenTabsProps) {
  const validTabs = new Set(["plan", "kantine", "adhoc", "favoriten"]);
  const resolvedDefault = validTabs.has(initialTab) ? initialTab : "favoriten";
  const [tab, setTab] = React.useState(resolvedDefault);

  return (
    <Tabs value={tab} onValueChange={setTab}>
      <TabsList className="w-full sm:w-auto">
        <TabsTrigger value="favoriten">
          <BookHeart className="h-3.5 w-3.5" />
          Favoriten ({recipes.length})
        </TabsTrigger>
        <TabsTrigger value="plan">
          <CalendarRange className="h-3.5 w-3.5" />
          Ernährungsplan
        </TabsTrigger>
        <TabsTrigger value="kantine">
          <Utensils className="h-3.5 w-3.5" />
          Kantinen-Berater
        </TabsTrigger>
        <TabsTrigger value="adhoc">
          <ChefHat className="h-3.5 w-3.5" />
          Ad-hoc-Rezept
        </TabsTrigger>
      </TabsList>

      <TabsContent value="favoriten">
        <RecipeFavoritesView
          recipes={recipes}
          supermarketName={supermarketName}
          aisles={aisles}
          googleKeepListUrl={googleKeepListUrl}
          initialShoppingListId={shoppingListId}
          initialShoppingItems={shoppingItems}
          initialLastExportedAt={lastExportedAt}
        />
      </TabsContent>

      <TabsContent value="plan">
        <MealPlanView
          kcalCorridorText={kcalCorridorText}
          proteinTargetText={proteinTargetText}
          monthlyAiCostEur={monthlyAiCostEur}
          monthlyAiCapEur={monthlyAiCapEur}
        />
      </TabsContent>

      <TabsContent value="kantine">
        <CanteenAdvisorView
          todayIso={todayIso}
          initialAnalysis={canteenAnalysis}
          initialWeekId={canteenWeekId}
          dailyKcalTarget={dailyKcalTarget}
          dailyProteinTargetG={dailyProteinTargetG}
          loggedKcalToday={loggedKcalToday}
          loggedProteinTodayG={loggedProteinTodayG}
        />
      </TabsContent>

      <TabsContent value="adhoc">
        <AdhocRecipeView />
      </TabsContent>
    </Tabs>
  );
}
