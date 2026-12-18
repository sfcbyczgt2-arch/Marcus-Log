import type { Metadata } from "next";
import { requireAuthorizedUser } from "@/lib/auth/session";
import {
  EXERCISE_CATALOG_SELECT,
  USER_SETTINGS_FORM_SELECT,
  toExerciseCatalogDto,
  toUserSettingsFormDto,
} from "@/lib/dto";
import { SettingsTabs } from "@/components/einstellungen/SettingsTabs";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Einstellungen",
};

export default async function EinstellungenPage() {
  const { supabase, user } = await requireAuthorizedUser();

  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);

  const [{ data: settings }, { data: exercises }, { data: aiLogs }] =
    await Promise.all([
      supabase
        .from("user_settings")
        .select(USER_SETTINGS_FORM_SELECT)
        .eq("user_id", user.id)
        .single(),
      supabase
        .from("exercise_catalog")
        .select(EXERCISE_CATALOG_SELECT)
        .eq("user_id", user.id)
        .order("order_index", { ascending: true }),
      supabase
        .from("ai_usage_logs")
        .select("prompt_tokens, output_tokens, estimated_cost_eur")
        .eq("user_id", user.id)
        .gte("created_at", monthStart.toISOString()),
    ]);

  const monthlyAiCostEur = (aiLogs ?? []).reduce(
    (sum, log) => sum + Number(log.estimated_cost_eur ?? 0),
    0
  );
  const monthlyAiTokens = (aiLogs ?? []).reduce(
    (sum, log) =>
      sum + Number(log.prompt_tokens ?? 0) + Number(log.output_tokens ?? 0),
    0
  );

  if (!settings) {
    throw new Error("user_settings konnte nicht geladen werden.");
  }

  return (
    <div className="space-y-6">
      <header className="border-b border-border pb-5">
        <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Profil, System &amp; Sicherheit
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">
          Einstellungen
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Alle Ausgangswerte aus der Spezifikation sind editierbar und werden
          direkt per RLS in Supabase gespeichert.
        </p>
      </header>

      <SettingsTabs
        settings={toUserSettingsFormDto(settings)}
        exercises={(exercises ?? []).map(toExerciseCatalogDto)}
        userEmail={user.email ?? ""}
        monthlyAiCostEur={monthlyAiCostEur}
        monthlyAiTokens={monthlyAiTokens}
      />
    </div>
  );
}
