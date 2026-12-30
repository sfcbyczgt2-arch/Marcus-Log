import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowUpRight,
  Bike,
  CheckCircle2,
  Clock,
  Dumbbell,
  HeartPulse,
  Moon,
} from "lucide-react";
import { requireAuthorizedUser } from "@/lib/auth/session";
import { getOrCreateTeamFunk } from "@/lib/coach/team-funk";
import {
  DAILY_CONTEXT_HEUTE_SELECT,
  DAILY_METRICS_HEUTE_SELECT,
  MEAL_LOG_HEUTE_SELECT,
  PLANNED_SESSION_HEUTE_SELECT,
  SYNCED_WORKOUT_HEUTE_SELECT,
  USER_SETTINGS_HEUTE_SELECT,
} from "@/lib/dto";
import { resolveHeutePhaseAndOrder } from "@/lib/heute/prioritization";
import { getOutdoorRadarForUser } from "@/lib/outdoor/service";
import {
  formatBerlinDateLabel,
  formatGermanNumber,
  getBerlinDateIso,
  getBerlinHour,
  getIsoWeekNumber,
  getTimeOfDayGreeting,
} from "@/lib/utils";
import { dayModeSchema, type DayMode } from "@/lib/validation/schemas";
import { BikeWindowTodayCard } from "@/components/heute/BikeWindowTodayCard";
import { DayModeSwitcher } from "@/components/heute/DayModeSwitcher";
import { NutritionCompassCard } from "@/components/heute/NutritionCompassCard";
import { QuickLogCard } from "@/components/heute/QuickLogCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Heute",
};

const WEEKDAY_RHYTHM = [
  {
    key: "sunday",
    title: "GK Kraft B (45 Min.)",
    modality: "strength" as const,
    summary:
      "Klimmzüge (Pos. 1, 4×10) · Single-Leg Deadlift (+12,5 kg) · Trizeps Dips · Single-Leg Glute Bridge · 3s Exzentrik",
  },
  {
    key: "monday",
    title: "Rad Z2 + Core (60–75 Min.)",
    modality: "endurance" as const,
    summary:
      "WU 10 Min. < 95 W · Z2 120–134 W · Puls < 122 bpm · 85–90 rpm · Core-Finisher & Cool-Down",
  },
  {
    key: "tuesday",
    title: "GK Kraft A (45 Min.)",
    modality: "strength" as const,
    summary:
      "Klimmzüge (4×9–10) · Trizeps Dips (4×10) · Bulgarian Split Squats (+12,5 kg) · Plank Pull-Through · 3s Exzentrik",
  },
  {
    key: "wednesday",
    title: "Rad Sweet Spot (+ optional Core)",
    modality: "endurance" as const,
    summary:
      "WU 10 Min. < 95 W · 3–4×10 Min. @ 160–175 W · 18:00 Uhr Carbs · Start vor 20:00 Uhr MEZ",
  },
  {
    key: "thursday",
    title: "Ruhetag (oder Backup für Di)",
    modality: "health" as const,
    summary:
      "Aktive Regeneration, Spaziergang, Mobilisation & voller Schlafschutz vor 22:15 Uhr",
  },
  {
    key: "friday",
    title: "Rad Z2 + Core (60–75 Min.)",
    modality: "endurance" as const,
    summary:
      "WU 10 Min. < 95 W · Z2 120–134 W · Puls < 122 bpm · Antagonisten-Finisher (Tischrudern & Planks)",
  },
  {
    key: "saturday",
    title: "Ruhetag (oder lockerer 40m Aero-Booster)",
    modality: "health" as const,
    summary:
      "Familientag im Fokus — optional lockerer Z2-Spin nur bei 100 % Energie & gutem Schlaf",
  },
];

function getBerlinWeekdayIndex(now: Date): number {
  const weekday = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Berlin",
    weekday: "short",
  }).format(now);
  const map: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  return map[weekday] ?? 1;
}

function average(values: Array<number | null | undefined>): number | null {
  const valid = values.filter(
    (v): v is number => typeof v === "number" && Number.isFinite(v)
  );
  if (valid.length === 0) return null;
  return valid.reduce((sum, v) => sum + v, 0) / valid.length;
}

export default async function HeutePage() {
  const { supabase, user } = await requireAuthorizedUser();
  const now = new Date();
  const dateIso = getBerlinDateIso(now);
  const dateLabel = formatBerlinDateLabel(now);
  const berlinHour = getBerlinHour(now);
  const { week, weekId } = getIsoWeekNumber(now);
  const { greeting } = getTimeOfDayGreeting(now);

  const sevenDaysAgo = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);
  const sevenDaysAgoIso = getBerlinDateIso(sevenDaysAgo);

  const [
    { data: settings },
    { data: dailyContext },
    { data: recentMetrics },
    { data: todaySession },
    { data: todayWorkouts },
    { data: todayMeals },
    { data: currentPlan },
  ] = await Promise.all([
    supabase
      .from("user_settings")
      .select(USER_SETTINGS_HEUTE_SELECT)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("daily_context")
      .select(DAILY_CONTEXT_HEUTE_SELECT)
      .eq("user_id", user.id)
      .eq("date", dateIso)
      .maybeSingle(),
    supabase
      .from("daily_metrics")
      .select(DAILY_METRICS_HEUTE_SELECT)
      .eq("user_id", user.id)
      .gte("date", sevenDaysAgoIso)
      .order("date", { ascending: false }),
    supabase
      .from("planned_sessions")
      .select(PLANNED_SESSION_HEUTE_SELECT)
      .eq("user_id", user.id)
      .eq("date", dateIso)
      .maybeSingle(),
    supabase
      .from("synced_workouts")
      .select(SYNCED_WORKOUT_HEUTE_SELECT)
      .eq("user_id", user.id)
      .gte("started_at", `${dateIso}T00:00:00Z`)
      .order("started_at", { ascending: false })
      .limit(3),
    supabase
      .from("meal_logs")
      .select(MEAL_LOG_HEUTE_SELECT)
      .eq("user_id", user.id)
      .eq("date", dateIso)
      .order("created_at", { ascending: true }),
    supabase
      .from("weekly_plans")
      .select("sprint_number, status")
      .eq("user_id", user.id)
      .eq("week_id", weekId)
      .maybeSingle(),
  ]);

  const weekdayIdx = getBerlinWeekdayIndex(now);
  const todayPlan = WEEKDAY_RHYTHM[weekdayIdx];
  const tomorrowPlan = WEEKDAY_RHYTHM[(weekdayIdx + 1) % 7];
  const weekdayModes = (settings?.default_weekday_modes_json ?? {}) as Record<
    string,
    unknown
  >;
  const defaultModeParse = dayModeSchema.safeParse(weekdayModes[todayPlan.key]);
  const currentModeParse = dayModeSchema.safeParse(dailyContext?.day_mode);
  const activeDayMode: DayMode = currentModeParse.success
    ? currentModeParse.data
    : defaultModeParse.success
      ? defaultModeParse.data
      : "office";

  const radar = await getOutdoorRadarForUser({
    supabase,
    userId: user.id,
    lat: settings?.location_lat ?? 48.798,
    lon: settings?.location_lon ?? 9.013,
    minRideHours: settings?.min_ride_hours ?? 2,
    outdoorScoreThreshold: settings?.outdoor_score_threshold ?? 70,
    sleepGuardStart: settings?.sleep_guard_start ?? "20:00",
    sleepGuardEnd: settings?.sleep_guard_end ?? "06:30",
    now,
  });

  const latestMetric = recentMetrics?.[0] ?? null;
  const avgWeight7d = average((recentMetrics ?? []).map((m) => m.weight_kg));
  const avgKfa7d = average((recentMetrics ?? []).map((m) => m.body_fat_pct));
  const avgFfm7d = average((recentMetrics ?? []).map((m) => m.muscle_mass_kg));

  const teamFunk = await getOrCreateTeamFunk({
    supabase,
    userId: user.id,
    dateIso,
    dayMode: activeDayMode,
    modality: todayPlan.modality,
    sleepHours: latestMetric?.sleep_hours ?? null,
    restingHr: latestMetric?.resting_hr ?? null,
    todayRadar: radar.today,
    sleepGuardStart: settings?.sleep_guard_start ?? "20:00",
    cachedValue: dailyContext?.cached_team_funk_json,
  });

  const workoutCompletedToday = Boolean(
    todaySession?.completed || (todayWorkouts?.length ?? 0) > 0
  );
  const prioritization = resolveHeutePhaseAndOrder({
    berlinHour,
    workoutCompletedToday,
  });

  const displayName = settings?.display_name ?? "Marcus";
  const stoicMantra =
    dailyContext?.stoic_mantra ??
    "Heute zählt: 3s Exzentrik sauber führen, Start vor 20:00 Uhr & 165 g Protein — der Rest darf leicht bleiben.";

  const kcalRange =
    todayPlan.modality === "endurance"
      ? `${settings?.kcal_bike_min ?? 2400}–${settings?.kcal_bike_max ?? 2500}`
      : todayPlan.modality === "strength"
        ? `${settings?.kcal_strength_min ?? 2200}–${settings?.kcal_strength_max ?? 2300}`
        : `${settings?.kcal_rest_min ?? 2050}–${settings?.kcal_rest_max ?? 2150}`;

  const latestWorkout = todayWorkouts?.[0] ?? null;
  const warmupOk =
    latestWorkout?.warmup_10m_avg_watts !== null &&
    latestWorkout?.warmup_10m_avg_watts !== undefined
      ? latestWorkout.warmup_10m_avg_watts < 95
      : null;

  const sections: Record<string, React.ReactNode> = {
    today_workout: (
      <Card key="today_workout">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge variant={todayPlan.modality}>
              {todayPlan.modality === "endurance" && (
                <>
                  <Bike className="h-3 w-3" /> Ausdauer · Pogačar-Schule
                </>
              )}
              {todayPlan.modality === "strength" && (
                <>
                  <Dumbbell className="h-3 w-3" /> Kraft · Mark Lauren
                </>
              )}
              {todayPlan.modality === "health" && (
                <>
                  <HeartPulse className="h-3 w-3" /> Erholung · Dr. Weigl
                </>
              )}
            </Badge>
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground tabular-nums">
              <Clock className="h-3.5 w-3.5" /> Start vor{" "}
              {settings?.sleep_guard_start ?? "20:00"} Uhr
            </span>
          </div>
          <CardTitle className="pt-2 text-lg">
            {todaySession?.unit_label ?? todayPlan.title}
          </CardTitle>
          <CardDescription>
            {todaySession?.details_compact ?? todayPlan.summary}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 border-t border-border/70 pt-4">
          {latestWorkout ? (
            <div className="rounded-xl border border-border bg-background/60 p-3 text-xs space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-health">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Sync: {latestWorkout.sport_type}
                </span>
                <span className="text-muted-foreground tabular-nums">
                  {latestWorkout.duration_sec
                    ? `${Math.round(latestWorkout.duration_sec / 60)} Min.`
                    : "–"}{" "}
                  · {latestWorkout.avg_hr ? `${Math.round(latestWorkout.avg_hr)} bpm` : "–"}
                  {latestWorkout.normalized_power
                    ? ` · NP ${Math.round(latestWorkout.normalized_power)} W`
                    : ""}
                </span>
              </div>
              {latestWorkout.warmup_10m_avg_watts !== null && (
                <div className="flex items-center justify-between text-[11px] tabular-nums">
                  <span className="text-muted-foreground">
                    Warm-up Min 1–10: {Math.round(latestWorkout.warmup_10m_avg_watts)} W
                  </span>
                  <Badge variant={warmupOk ? "health" : "caution"}>
                    {warmupOk ? "Warm-up < 95 W ✓" : "Warm-up ≥ 95 W !"}
                  </Badge>
                </div>
              )}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              Noch kein synchronisiertes Workout für heute.
            </p>
          )}
          <div className="flex justify-end">
            <Button asChild size="sm" variant="secondary">
              <Link href="/plan">Zum Wochenplan</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    ),
    quick_log: (
      <QuickLogCard
        key="quick_log"
        dateIso={dateIso}
        initialCompleted={todaySession?.completed ?? false}
        initialRpe={todaySession?.rpe ?? null}
        initialNotes={todaySession?.notes ?? null}
        initialComplianceKcal={todaySession?.compliance_kcal ?? false}
        initialComplianceProtein={todaySession?.compliance_protein ?? false}
        initialComplianceNoLeftovers={
          todaySession?.compliance_no_leftovers ?? false
        }
      />
    ),
    quick_log_compact: (
      <QuickLogCard
        key="quick_log_compact"
        dateIso={dateIso}
        compact
        initialCompleted={todaySession?.completed ?? false}
        initialRpe={todaySession?.rpe ?? null}
        initialNotes={todaySession?.notes ?? null}
        initialComplianceKcal={todaySession?.compliance_kcal ?? false}
        initialComplianceProtein={todaySession?.compliance_protein ?? false}
        initialComplianceNoLeftovers={
          todaySession?.compliance_no_leftovers ?? false
        }
      />
    ),
    recovery_and_tomorrow: (
      <Card key="recovery_and_tomorrow">
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Moon className="h-4 w-4 text-health" />
              Erholung &amp; Ausblick Morgen
            </CardTitle>
            <Badge variant={tomorrowPlan.modality}>
              Morgen: {tomorrowPlan.title.split("(")[0].trim()}
            </Badge>
          </div>
          <CardDescription>{tomorrowPlan.summary}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground tabular-nums">
          <span>
            Schlafschutz vor 22:15 Uhr ·{" "}
            {latestMetric?.sleep_hours
              ? `Letzte Nacht ${formatGermanNumber(latestMetric.sleep_hours, 1)} Std.`
              : "Noch kein Schlafwert synchronisiert"}
          </span>
          <Button asChild size="sm" variant="ghost">
            <Link href="/plan">Plan öffnen →</Link>
          </Button>
        </CardContent>
      </Card>
    ),
    nutrition_compass: (
      <NutritionCompassCard
        key="nutrition_compass"
        dateIso={dateIso}
        activeDayMode={activeDayMode}
        kcalRange={kcalRange}
        kcalStrictFloor={settings?.kcal_strict_floor ?? 1950}
        proteinTargetMinG={settings?.protein_target_min_g ?? 165}
        proteinTargetMaxG={settings?.protein_target_max_g ?? 175}
        loggedMeals={(todayMeals ?? []).map((m) => ({
          id: m.id,
          slot: m.slot,
          title: m.title,
          est_kcal: m.est_kcal,
          est_protein_g: m.est_protein_g,
        }))}
      />
    ),
    bike_window: (
      <BikeWindowTodayCard
        key="bike_window"
        locationLabel={settings?.location_label ?? "Leonberg"}
        outdoorScoreThreshold={settings?.outdoor_score_threshold ?? 70}
        minRideHours={settings?.min_ride_hours ?? 2}
        todayRadar={radar.today}
        weatherStatus={radar.weatherStatus}
        calendarStatus={radar.calendarStatus}
        teamFunk={teamFunk}
      />
    ),
    team_funk: (
      <Card key="team_funk">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Team-Funk</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-xs text-muted-foreground">
          <p>
            <strong className="text-strength">Mark:</strong> {teamFunk.mark}
          </p>
          <p>
            <strong className="text-endurance">Tadej:</strong> {teamFunk.tadej}
          </p>
          <p>
            <strong className="text-health">Dr. Weigl:</strong> {teamFunk.weigl}
          </p>
        </CardContent>
      </Card>
    ),
  };

  // Avoid rendering team_funk twice when bike_window is already shown
  const filteredOrder = prioritization.order.filter((key) => {
    if (key === "team_funk" && prioritization.order.includes("bike_window")) {
      return false;
    }
    return true;
  });

  const leftKeys = new Set([
    "today_workout",
    "quick_log",
    "quick_log_compact",
    "recovery_and_tomorrow",
  ]);
  const leftSections = filteredOrder.filter((k) => leftKeys.has(k));
  const rightSections = filteredOrder.filter((k) => !leftKeys.has(k));

  return (
    <div className="space-y-6">
      {/* Header + Day Mode Switcher */}
      <header className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span className="tabular-nums">{dateLabel}</span>
            <span>·</span>
            <span className="font-mono">
              KW {week}
              {currentPlan?.sprint_number
                ? ` · Sprint ${currentPlan.sprint_number}`
                : ""}
            </span>
            {currentPlan?.status === "printed" && (
              <Badge variant="neutral">Papier aktiv</Badge>
            )}
            <Badge variant="neutral" className="ml-1">
              {prioritization.phase === "morning" && "Morgen-Fokus"}
              {prioritization.phase === "afternoon" && "Tages-Fokus"}
              {prioritization.phase === "evening" && "Abend- & Schlafschutz"}
            </Badge>
          </div>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-tight sm:text-3xl">
            {greeting}, {displayName}
          </h1>
        </div>

        <DayModeSwitcher dateIso={dateIso} initialMode={activeDayMode} />
      </header>

      {/* Calm North Star Strip (7-day rolling averages when available) */}
      <Link
        href="/trends"
        className="block rounded-2xl border border-border bg-surface px-4 py-3.5 transition-colors hover:bg-surface-muted/40"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs sm:text-sm tabular-nums">
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground">
                Gewicht {avgWeight7d !== null ? "(7T)" : ""}
              </span>
              <span className="font-semibold">
                {formatGermanNumber(
                  avgWeight7d ?? settings?.baseline_weight_kg ?? 80.8,
                  1
                )}{" "}
                → {formatGermanNumber(settings?.target_weight_kg ?? 78.5, 1)} kg
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground">
                FFM {avgFfm7d !== null ? "(7T)" : ""}
              </span>
              <span className="font-semibold text-health">
                {formatGermanNumber(
                  avgFfm7d ?? settings?.baseline_ffm_kg ?? 66.43,
                  2
                )}{" "}
                kg · Schutz &gt;{" "}
                {formatGermanNumber(settings?.min_ffm_kg ?? 66.5, 1)}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground">
                KFA {avgKfa7d !== null ? "(7T)" : ""}
              </span>
              <span className="font-semibold">
                {formatGermanNumber(
                  avgKfa7d ?? settings?.baseline_kfa_pct ?? 17.8,
                  1
                )}{" "}
                % → {formatGermanNumber(settings?.target_kfa_pct ?? 14.0, 1)} %
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground">FTP</span>
              <span className="font-semibold text-endurance">
                {settings?.current_ftp_w ?? 174} W →{" "}
                {settings?.target_ftp_w ?? 200} W
              </span>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
            Trends <ArrowUpRight className="h-3.5 w-3.5" />
          </span>
        </div>
      </Link>

      {/* Stoic Focus Banner */}
      <div className="rounded-2xl border border-border bg-surface-muted/50 px-5 py-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Tages-Leitsatz
        </p>
        <p className="mt-1 text-sm sm:text-base font-medium leading-relaxed text-foreground">
          „{stoicMantra}“
        </p>
      </div>

      {/* Desktop Adaptive 2-Column Layout */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="space-y-5 xl:col-span-7">
          {leftSections.map((key) => sections[key])}
        </div>
        <div className="space-y-5 xl:col-span-5">
          {rightSections.map((key) => sections[key])}
        </div>
      </div>
    </div>
  );
}
