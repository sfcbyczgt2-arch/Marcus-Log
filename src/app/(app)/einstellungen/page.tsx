import type { Metadata } from "next";
import { requireAuthorizedUser } from "@/lib/auth/session";
import {
  ENCRYPTED_INTEGRATIONS_STATUS_SELECT,
  EXERCISE_CATALOG_SELECT,
  USER_SETTINGS_FORM_SELECT,
  toExerciseCatalogDto,
  toIntegrationStatusDto,
  toUserSettingsFormDto,
} from "@/lib/dto";
import { SettingsTabs } from "@/components/einstellungen/SettingsTabs";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Einstellungen",
};

type SettingsSearchParams = Promise<{
  tab?: string;
  cal_connected?: string;
  cal_error?: string;
}>;

const VALID_TABS = new Set([
  "nordstern",
  "uebungen",
  "sicherheit",
  "integrationen",
]);

export default async function EinstellungenPage({
  searchParams,
}: {
  searchParams: SettingsSearchParams;
}) {
  const { supabase, user } = await requireAuthorizedUser();
  const params = await searchParams;

  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);

  const [
    { data: settings },
    { data: exercises },
    { data: aiLogs },
    { data: integrations },
  ] = await Promise.all([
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
    supabase
      .from("encrypted_integrations")
      .select(ENCRYPTED_INTEGRATIONS_STATUS_SELECT)
      .eq("user_id", user.id),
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

  const googleOauthConfigured = Boolean(
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
  );
  const appBaseUrl =
    process.env.NEXT_PUBLIC_APP_URL ??
    (process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : "https://marcus-log.vercel.app");

  const defaultTab =
    params.tab && VALID_TABS.has(params.tab)
      ? (params.tab as
          | "nordstern"
          | "uebungen"
          | "sicherheit"
          | "integrationen")
      : "nordstern";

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
        integrations={(integrations ?? []).map(toIntegrationStatusDto)}
        googleOauthConfigured={googleOauthConfigured}
        appBaseUrl={appBaseUrl}
        defaultTab={defaultTab}
        calConnected={params.cal_connected === "1"}
        calError={params.cal_error ? "error" : null}
      />
    </div>
  );
}
