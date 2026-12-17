"use client";

import * as React from "react";
import { BookHeart, CalendarRange, ChefHat, Utensils } from "lucide-react";
import type { Database } from "@/types/database";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { RecipeFavoritesView } from "@/components/kueche/RecipeFavoritesView";

type RecipeRow = Database["public"]["Tables"]["recipes"]["Row"];

interface KitchenTabsProps {
  initialTab: string;
  recipes: RecipeRow[];
  supermarketName: string;
  aisles: string[];
}

export function KitchenTabs({
  initialTab,
  recipes,
  supermarketName,
  aisles,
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
        />
      </TabsContent>

      <TabsContent value="plan">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Wochen-Ernährungsplan (Sport + Nordstern)</CardTitle>
              <Badge variant="health">Meilenstein 3</Badge>
            </div>
            <CardDescription>
              Koppelt aktiven Trainingsplan (Ruhetag vs. Krafttag vs. Radtag
              inkl. 18:00-Uhr-Carb-Timing), 4-Wochen-Nordstern-Trend,
              Alltagsmodus und feste Routinen (Skyr-Bowl, Rührei, Isoclear Whey).
            </CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            Die vollständige KI-Ernährungsplan-Generierung &amp; der lockere
            Tages-Kompass werden in Meilenstein 3 freigeschaltet.
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="kantine">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Kantinen-Berater (Büro-Modus)</CardTitle>
              <Badge variant="health">Meilenstein 3</Badge>
            </div>
            <CardDescription>
              Wochen-PDF-Upload (Drag &amp; Drop / ohne Nährwertangaben →
              fundierte Makro-Schätzung per Gemini), Tages-Foto/Screenshot (`Strg+V`),
              Gewinner-Wahl, Salatbar-Tipp und Abend-Proteinlücke.
            </CardDescription>
          </CardHeader>
        </Card>
      </TabsContent>

      <TabsContent value="adhoc">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Ad-hoc-Rezeptgenerator</CardTitle>
              <Badge variant="health">Meilenstein 3</Badge>
            </div>
            <CardDescription>
              Freitext / Spracheingabe, Kühlschrank-/Zutaten-Foto (Gemini Vision)
              und schnelle Kontext-Chips (`15 Min. Home-Office`, `Thermomix`,
              `Familie &amp; Kinder 2+2`, `Französisch`, `Italienisch`,
              `Deutsche Landküche`).
            </CardDescription>
          </CardHeader>
        </Card>
      </TabsContent>
    </Tabs>
  );
}
