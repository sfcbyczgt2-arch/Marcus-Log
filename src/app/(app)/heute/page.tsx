import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowUpRight,
  Bike,
  CheckCircle2,
  Clock,
  Dumbbell,
  HeartPulse,
  Sparkles,
  UtensilsCrossed,
} from "lucide-react";
import { requireAuthorizedUser } from "@/lib/auth/session";
import {
  DAILY_CONTEXT_HEUTE_SELECT,
  USER_SETTINGS_HEUTE_SELECT,
} from "@/lib/dto";
import {
  formatBerlinDateLabel,
  formatGermanNumber,
  getBerlinDateIso,
  getIsoWeekNumber,
  getTimeOfDayGreeting,
} from "@/lib/utils";
import { dayModeSchema, type DayMode } from "@/lib/validation/schemas";
import { DayModeSwitcher } from "@/components/heute/DayModeSwitcher";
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

export default async function HeutePage() {
  const { supabase, user } = await requireAuthorizedUser();
  const now = new Date();
  const dateIso = getBerlinDateIso(now);
  const dateLabel = formatBerlinDateLabel(now);
  const { week } = getIsoWeekNumber(now);
  const { greeting, phase } = getTimeOfDayGreeting(now);

  const [{ data: settings }, { data: dailyContext }] = await Promise.all([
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
  ]);

  const weekdayIdx = getBerlinWeekdayIndex(now);
  const todayPlan = WEEKDAY_RHYTHM[weekdayIdx];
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

  return (
    <div className="space-y-6">
      {/* Header + Day Mode Switcher */}
      <header className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span className="tabular-nums">{dateLabel}</span>
            <span>·</span>
            <span className="font-mono">KW {week}</span>
            <Badge variant="neutral" className="ml-1">
              {phase === "morning" && "Morgen-Fokus"}
              {phase === "afternoon" && "Tages-Fokus"}
              {phase === "evening" && "Abend- & Schlafschutz"}
            </Badge>
          </div>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-tight sm:text-3xl">
            {greeting}, {displayName}
          </h1>
        </div>

        <DayModeSwitcher dateIso={dateIso} initialMode={activeDayMode} />
      </header>

      {/* Calm North Star Strip */}
      <Link
        href="/trends"
        className="block rounded-2xl border border-border bg-surface px-4 py-3.5 transition-colors hover:bg-surface-muted/40"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs sm:text-sm tabular-nums">
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground">Gewicht</span>
              <span className="font-semibold">
                {formatGermanNumber(settings?.baseline_weight_kg ?? 80.8, 1)} →{" "}
                {formatGermanNumber(settings?.target_weight_kg ?? 78.5, 1)} kg
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground">FFM</span>
              <span className="font-semibold text-health">
                {formatGermanNumber(settings?.baseline_ffm_kg ?? 66.43, 2)} kg ·
                Schutz &gt; {formatGermanNumber(settings?.min_ffm_kg ?? 66.5, 1)}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground">KFA</span>
              <span className="font-semibold">
                {formatGermanNumber(settings?.baseline_kfa_pct ?? 17.8, 1)} % →{" "}
                {formatGermanNumber(settings?.target_kfa_pct ?? 14.0, 1)} %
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

      {/* Desktop 2-Column Layout */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Left Column */}
        <div className="space-y-5 xl:col-span-7">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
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
              <CardTitle className="pt-2 text-lg">{todayPlan.title}</CardTitle>
              <CardDescription>{todayPlan.summary}</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-4">
              <p className="text-xs text-muted-foreground">
                Live-Garmin-Sync &amp; aktiver Sprintplan folgen in Meilenstein 2.
              </p>
              <Button asChild size="sm" variant="secondary">
                <Link href="/plan">Zum Wochenplan</Link>
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2 text-base">
                  <CheckCircle2 className="h-4 w-4 text-health" />
                  10-Sekunden-Quick-Log
                </CardTitle>
                <Badge variant="neutral">Ab Meilenstein 2</Badge>
              </div>
              <CardDescription>
                Abends oder nach dem Workout: RPE (1–10), kurze Notiz sowie 3
                ruhige Haken (Kalorien im Ziel, Protein erreicht, Keine
                Kinderreste).
              </CardDescription>
            </CardHeader>
          </Card>
        </div>

        {/* Right Column */}
        <div className="space-y-5 xl:col-span-5">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2 text-base">
                  <UtensilsCrossed className="h-4 w-4 text-health" />
                  Ernährungskompass Heute
                </CardTitle>
                <Badge variant="health">
                  {settings?.protein_target_min_g ?? 165}–
                  {settings?.protein_target_max_g ?? 175} g P
                </Badge>
              </div>
              <CardDescription className="tabular-nums">
                Orientierungsbudget heute: ~{kcalRange} kcal · Untergrenze{" "}
                {settings?.kcal_strict_floor ?? 1950} kcal
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="rounded-xl border border-border bg-background/70 p-3 text-xs leading-relaxed text-muted-foreground">
                {activeDayMode === "office" &&
                  "Büro-Modus aktiv: Kantinen-Berater wählt heute das proteinreichste Gericht + Salatbar-Tipp."}
                {activeDayMode === "home_office" &&
                  "Home-Office-Modus aktiv: 60-Min.-Gesamtfenster · max. 12–15 Min. aktive Kochzeit (Thermomix-Klassiker bereit)."}
                {activeDayMode === "family_day" &&
                  "Familientag-Modus aktiv: Einfache Teller-Teilung am Herd (2+2) und strikt 0 ungetrackte Kinderreste."}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button asChild size="sm" variant="secondary">
                  <Link href="/kueche?tab=favoriten">
                    8 Favoriten öffnen
                  </Link>
                </Button>
                <Button asChild size="sm" variant="ghost">
                  <Link href="/kueche?tab=kantine">Kantine prüfen</Link>
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Sparkles className="h-4 w-4 text-endurance" />
                  Rennrad-Fenster &amp; Team-Funk
                </CardTitle>
                <Badge variant="endurance">
                  {settings?.location_label ?? "Leonberg"}
                </Badge>
              </div>
              <CardDescription className="tabular-nums">
                Outdoor-Schwelle ≥ {settings?.outdoor_score_threshold ?? 70} Pkt
                · Mindestfenster {formatGermanNumber(settings?.min_ride_hours ?? 2, 1)}{" "}
                Std. (Open-Meteo, TomTom &amp; Kalender ab M2).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs text-muted-foreground">
              <p>
                <strong className="text-strength">Mark:</strong> 3s Exzentrik
                sauber führen, Griffkraft bei Klimmzügen auf Platz 1 frisch
                halten.
              </p>
              <p>
                <strong className="text-endurance">Tadej:</strong> Erste 10
                Min. zwingend &lt; 95 W einrollen, Puls unter 122 bpm deckeln.
              </p>
              <p>
                <strong className="text-health">Dr. Weigl:</strong>{" "}
                Schlafschutz ≥ 7,5 Std. vor 22:15 Uhr priorisieren.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
