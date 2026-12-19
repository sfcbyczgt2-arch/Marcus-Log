import type { Metadata } from "next";
import { requireAuthorizedUser } from "@/lib/auth/session";
import { RECIPE_FAVORITE_SELECT, toRecipeFavoriteDto } from "@/lib/dto";
import { EDEKA_MATKOVIC_AISLES } from "@/lib/seed/marcus-seed-data";
import { KitchenTabs } from "@/components/kueche/KitchenTabs";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Küche",
};

export default async function KuechePage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const params = await searchParams;
  const { supabase, user } = await requireAuthorizedUser();

  const [{ data: recipes }, { data: settings }] = await Promise.all([
    supabase
      .from("recipes")
      .select(RECIPE_FAVORITE_SELECT)
      .eq("user_id", user.id)
      .order("is_favorite", { ascending: false })
      .order("prep_minutes", { ascending: true }),
    supabase
      .from("user_settings")
      .select("supermarket_name, supermarket_aisle_order_json")
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);

  const aisles = Array.isArray(settings?.supermarket_aisle_order_json)
    ? (settings.supermarket_aisle_order_json as string[])
    : [...EDEKA_MATKOVIC_AISLES];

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
          {recipes?.length ?? 0} bewährte Favoriten aktiv aus Supabase geladen.
        </p>
      </header>

      <KitchenTabs
        key={params.tab ?? "favoriten"}
        initialTab={params.tab ?? "favoriten"}
        recipes={(recipes ?? []).map(toRecipeFavoriteDto)}
        supermarketName={
          settings?.supermarket_name ?? "Edeka Matkovic, Höfingen"
        }
        aisles={aisles}
      />
    </div>
  );
}
