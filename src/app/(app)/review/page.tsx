import type { Metadata } from "next";
import { requireAuthorizedUser } from "@/lib/auth/session";
import { AI_USAGE_SUMMARY_SELECT } from "@/lib/dto";
import { DEFAULT_AI_MONTHLY_BUDGET_CAP_EUR } from "@/lib/security/circuit-breaker";
import { MARCUS_USER_SETTINGS_SEED } from "@/lib/seed/marcus-seed-data";
import { getIsoWeekNumber } from "@/lib/utils";
import { ReviewWorkspace } from "@/components/review/ReviewWorkspace";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Review & Coach",
};

export default async function ReviewPage() {
  const { supabase, user } = await requireAuthorizedUser();

  const now = new Date();
  const { week, weekId } = getIsoWeekNumber(now);
  const sinceIso = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const sinceDate = sinceIso.slice(0, 10);
  const monthStartIso = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0)
  ).toISOString();

  const [
    { data: settings },
    { data: workouts },
    { data: metrics },
    { data: meals },
    { data: aiUsageRows },
  ] = await Promise.all([
    supabase
      .from("user_settings")
      .select("coach_start_context")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("synced_workouts")
      .select("id")
      .eq("user_id", user.id)
      .gte("started_at", sinceIso),
    supabase
      .from("daily_metrics")
      .select("date, weight_kg, sleep_hours")
      .eq("user_id", user.id)
      .gte("date", sinceDate)
      .order("date", { ascending: false }),
    supabase
      .from("meal_logs")
      .select("id")
      .eq("user_id", user.id)
      .gte("date", sinceDate),
    supabase
      .from("ai_usage_logs")
      .select(AI_USAGE_SUMMARY_SELECT)
      .eq("user_id", user.id)
      .gte("created_at", monthStartIso),
  ]);

  const startContext =
    settings?.coach_start_context ??
    MARCUS_USER_SETTINGS_SEED.coach_start_context ??
    "";

  const sleepValues = (metrics ?? [])
    .map((m) => m.sleep_hours)
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  const avgSleepHours =
    sleepValues.length > 0
      ? sleepValues.reduce((a, b) => a + b, 0) / sleepValues.length
      : null;

  const latestWeightRow = (metrics ?? []).find(
    (m) => typeof m.weight_kg === "number" && Number.isFinite(m.weight_kg)
  );

  const monthlyAiCostEur = (aiUsageRows ?? []).reduce(
    (acc, row) => acc + Number(row.estimated_cost_eur ?? 0),
    0
  );

  return (
    <div className="space-y-6">
      <header className="border-b border-border pb-5">
        <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Sonntags-Assistent &amp; 3er-Beratergremium
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">
          Review &amp; Coach
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Side-by-Side-Arbeitsbereich für Papier-OCR, Daten-Check und
          verbindlichen 4-Schritte-Gremiumsbeschluss ({weekId}).
        </p>
      </header>

      <ReviewWorkspace
        weekId={weekId}
        nextSprintNumber={week}
        startContext={startContext}
        weeklyStats={{
          workoutCount: workouts?.length ?? 0,
          metricDays: metrics?.length ?? 0,
          mealEntries: meals?.length ?? 0,
          avgSleepHours,
          latestWeightKg: latestWeightRow?.weight_kg ?? null,
        }}
        monthlyAiCostEur={monthlyAiCostEur}
        monthlyAiCapEur={DEFAULT_AI_MONTHLY_BUDGET_CAP_EUR}
      />
    </div>
  );
}
