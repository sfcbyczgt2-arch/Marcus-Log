import type { Metadata } from "next";
import { Activity, Bike, Scale, ShieldCheck } from "lucide-react";
import { requireAuthorizedUser } from "@/lib/auth/session";
import { USER_SETTINGS_TRENDS_SELECT } from "@/lib/dto";
import { formatGermanNumber } from "@/lib/utils";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  TrendsDashboard,
  type ArchivePlanRow,
} from "@/components/trends/TrendsDashboard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Trends",
};

export default async function TrendsPage() {
  const { supabase, user } = await requireAuthorizedUser();

  const [
    { data: settings },
    { data: metrics },
    { data: workouts },
    { data: plans },
  ] = await Promise.all([
    supabase
      .from("user_settings")
      .select(USER_SETTINGS_TRENDS_SELECT)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("daily_metrics")
      .select("date, weight_kg, muscle_mass_kg, body_fat_pct, sleep_hours, resting_hr")
      .eq("user_id", user.id)
      .order("date", { ascending: true })
      .limit(365),
    supabase
      .from("synced_workouts")
      .select("started_at, tss, avg_watts, avg_hr")
      .eq("user_id", user.id)
      .order("started_at", { ascending: true })
      .limit(365),
    supabase
      .from("weekly_plans")
      .select("id, week_id, sprint_number, title, status, medical_veto_json, joint_findings_json")
      .eq("user_id", user.id)
      .order("week_id", { ascending: false })
      .limit(24),
  ]);

  const latestWeight =
    [...(metrics ?? [])]
      .reverse()
      .find((m) => typeof m.weight_kg === "number")?.weight_kg ??
    settings?.baseline_weight_kg ??
    80.8;
  const latestFfm =
    [...(metrics ?? [])]
      .reverse()
      .find((m) => typeof m.muscle_mass_kg === "number")?.muscle_mass_kg ??
    settings?.baseline_ffm_kg ??
    66.43;
  const latestKfa =
    [...(metrics ?? [])]
      .reverse()
      .find((m) => typeof m.body_fat_pct === "number")?.body_fat_pct ??
    settings?.baseline_kfa_pct ??
    17.8;

  const archivePlans: ArchivePlanRow[] = (plans ?? []).map((p) => {
    const veto =
      p.medical_veto_json && typeof p.medical_veto_json === "object"
        ? (p.medical_veto_json as { active?: unknown })
        : {};
    const findings = Array.isArray(p.joint_findings_json)
      ? p.joint_findings_json.filter((f): f is string => typeof f === "string")
      : [];
    return {
      id: p.id,
      week_id: p.week_id,
      sprint_number: p.sprint_number,
      title: p.title,
      status: p.status,
      vetoActive: veto.active === true,
      findings,
    };
  });

  return (
    <div className="space-y-6">
      <header className="border-b border-border pb-5">
        <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Langfristiger Nordstern im eigenen Tempo
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">
          Trends &amp; Journal-Archiv
        </h1>
      </header>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Gewicht</span>
              <Scale className="h-4 w-4 text-muted-foreground" />
            </CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              {formatGermanNumber(latestWeight, 1)} kg
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground tabular-nums">
            Etappenziel{" "}
            <strong className="text-foreground">
              {formatGermanNumber(settings?.target_weight_kg ?? 78.5, 1)} kg
            </strong>{" "}
            · Korridor {formatGermanNumber(settings?.weight_corridor_min_kg ?? 75.0, 1)}–
            {formatGermanNumber(settings?.weight_corridor_max_kg ?? 78.5, 1)} kg
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Muskelmasse (FFM)</span>
              <ShieldCheck className="h-4 w-4 text-health" />
            </CardDescription>
            <CardTitle className="text-2xl text-health tabular-nums">
              {formatGermanNumber(latestFfm, 2)} kg
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground tabular-nums">
            Strikte Schutzlinie{" "}
            <strong className="text-health">
              &gt; {formatGermanNumber(settings?.min_ffm_kg ?? 66.5, 1)} kg
            </strong>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Körperfettanteil (KFA)</span>
              <Activity className="h-4 w-4 text-muted-foreground" />
            </CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              {formatGermanNumber(latestKfa, 1)} %
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground tabular-nums">
            Richtung{" "}
            <strong className="text-foreground">
              {formatGermanNumber(settings?.target_kfa_pct ?? 14.0, 1)} %
            </strong>{" "}
            (langfristig 12–15 %)
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Radsport FTP</span>
              <Bike className="h-4 w-4 text-endurance" />
            </CardDescription>
            <CardTitle className="text-2xl text-endurance tabular-nums">
              {settings?.current_ftp_w ?? 174} W
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground tabular-nums">
            Etappenziel{" "}
            <strong className="text-endurance">
              {settings?.target_ftp_w ?? 200} W
            </strong>{" "}
            · Langfristig {settings?.long_term_ftp_min_w ?? 220}–
            {settings?.long_term_ftp_max_w ?? 230} W
          </CardContent>
        </Card>
      </div>

      <TrendsDashboard
        metrics={metrics ?? []}
        workouts={workouts ?? []}
        archivePlans={archivePlans}
        targetWeightKg={settings?.target_weight_kg ?? 78.5}
        minFfmKg={settings?.min_ffm_kg ?? 66.5}
        targetKfaPct={settings?.target_kfa_pct ?? 14.0}
      />
    </div>
  );
}
