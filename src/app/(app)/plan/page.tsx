import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, CheckCircle2, Printer } from "lucide-react";
import { requireAuthorizedUser } from "@/lib/auth/session";
import { PLANNED_SESSION_HEUTE_SELECT } from "@/lib/dto";
import { getOutdoorRadarForUser } from "@/lib/outdoor/service";
import { getBerlinDateIso, getIsoWeekNumber } from "@/lib/utils";
import { BikeRadarCard } from "@/components/plan/BikeRadarCard";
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
  title: "Plan",
};

const STANDARD_WEEK = [
  {
    day: "Mo",
    title: "Rad Z2 + Core",
    duration: "60–75 Min. + 12 Min.",
    accent: "endurance" as const,
    details: "WU 10m < 95 W · Z2 120–134 W · < 122 bpm · Plank Taps & Tischrudern",
    nutrition: "Radtag · 2.400–2.500 kcal · 165–175 g Protein · Skyr-Bowl + Isoclear",
  },
  {
    day: "Di",
    title: "GK Kraft A",
    duration: "45 Min.",
    accent: "strength" as const,
    details: "Klimmzüge (4×9–10) · Trizeps Dips (4×10) · Split Squats (+12,5 kg) · Plank Pull-Through",
    nutrition: "Krafttag · 2.200–2.300 kcal · Home-Office-Pasta in 12–15 Min.",
  },
  {
    day: "Mi",
    title: "Rad Sweet Spot (+ optional Core)",
    duration: "60–75 Min.",
    accent: "endurance" as const,
    details: "WU 10m < 95 W · 3–4×10m @ 160–175 W · 4m Pause @ 85 W · Start < 20:00 Uhr",
    nutrition: "Radtag · 2.400–2.500 kcal · 18:00 Uhr komplexe Carbs vor Sweet Spot",
  },
  {
    day: "Do",
    title: "Ruhetag (oder Backup für Di)",
    duration: "Erholung",
    accent: "health" as const,
    details: "ZNS-Erholung, Dehnung & mindestens 7,5 Std. Schlaf",
    nutrition: "Ruhetag · 2.050–2.150 kcal · Low-Carb-Abend (Bistro-Rührei / Seelachs)",
  },
  {
    day: "Fr",
    title: "Rad Z2 + Core",
    duration: "60–75 Min. + 12 Min.",
    accent: "endurance" as const,
    details: "WU 10m < 95 W · Z2 120–134 W · Kadenz 85–90 rpm · Hollow Hold & Side Plank",
    nutrition: "Radtag · 2.400–2.500 kcal · Erbsen-Edamame-Pasta im 60-Min.-Fenster",
  },
  {
    day: "Sa",
    title: "Ruhetag (oder lockerer 40m Aero-Booster)",
    duration: "Familientag",
    accent: "health" as const,
    details: "Familienfokus · Optional lockerer Spin nur bei 100 % Symptomfreiheit",
    nutrition: "Familientag · 2.050–2.150 kcal · Teller-Teilung 2+2 · 0 Kinderreste",
  },
  {
    day: "So",
    title: "GK Kraft B + Sonntags-Review",
    duration: "45 Min.",
    accent: "strength" as const,
    details: "Klimmzüge (Pos. 1!) · Single-Leg Deadlift (+12,5 kg) · Dips · Single-Leg Glute Bridge",
    nutrition: "Krafttag · 2.200–2.300 kcal · Schwäbischer Senf-Rostbraten (Spätzle für Familie)",
  },
];

export default async function PlanPage() {
  const { supabase, user } = await requireAuthorizedUser();
  const now = new Date();
  const { week, weekId } = getIsoWeekNumber(now);
  const todayIso = getBerlinDateIso(now);
  const sevenDaysLaterIso = getBerlinDateIso(
    new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000)
  );

  const [{ data: settings }, { data: plannedSessions }] = await Promise.all([
    supabase
      .from("user_settings")
      .select(
        "location_label, location_lat, location_lon, min_ride_hours, outdoor_score_threshold, sleep_guard_start, sleep_guard_end"
      )
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("planned_sessions")
      .select(PLANNED_SESSION_HEUTE_SELECT)
      .eq("user_id", user.id)
      .gte("date", todayIso)
      .lte("date", sevenDaysLaterIso),
  ]);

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

  const plannedByDate = new Map<
    string,
    { completed: boolean; unitLabel: string }
  >();
  const plannedByDayLabel = new Map<string, boolean>();
  for (const s of plannedSessions ?? []) {
    plannedByDate.set(s.date, {
      completed: s.completed,
      unitLabel: s.unit_label,
    });
    if (s.completed) {
      plannedByDayLabel.set(s.day_label, true);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 border-b border-border pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground font-mono">
            <span>{weekId}</span>
            <span>·</span>
            <span>KW {week}</span>
          </div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">
            Wochenplan &amp; Rennrad-Radar
          </h1>
        </div>

        <Button
          variant="secondary"
          disabled
          title="PDF-Export folgt in Meilenstein 4"
        >
          <Printer className="h-4 w-4" />
          Wochenplan drucken (DIN A4 · M4)
        </Button>
      </header>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Left: Weekly Rhythm */}
        <section className="space-y-3 xl:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              Standard-Wochenrhythmus (Mo–So)
            </h2>
            <Badge variant="neutral">Vorlage §5.3</Badge>
          </div>

          <div className="space-y-2.5">
            {STANDARD_WEEK.map((day) => {
              const isCompleted = plannedByDayLabel.get(day.day) ?? false;
              return (
                <Card key={day.day} className="overflow-hidden">
                  <CardContent className="p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface-muted font-mono text-xs font-semibold">
                          {day.day}
                        </span>
                        <div>
                          <div className="flex items-center gap-2 text-sm font-semibold">
                            <span>{day.title}</span>
                            {isCompleted && (
                              <CheckCircle2 className="h-4 w-4 text-health" />
                            )}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {day.details}
                          </div>
                        </div>
                      </div>
                      <Badge variant={day.accent} className="tabular-nums">
                        {day.duration}
                      </Badge>
                    </div>
                    <div className="mt-3 border-t border-border/60 pt-2.5">
                      <Link
                        href="/kueche"
                        className="text-xs text-muted-foreground transition-colors hover:text-foreground"
                      >
                        {day.nutrition}
                      </Link>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>

        {/* Right: Live 7-Day Bike Radar */}
        <aside className="space-y-4 xl:col-span-5">
          <BikeRadarCard
            locationLabel={settings?.location_label ?? "Leonberg, Deutschland"}
            locationLat={settings?.location_lat ?? 48.798}
            locationLon={settings?.location_lon ?? 9.013}
            outdoorScoreThreshold={settings?.outdoor_score_threshold ?? 70}
            minRideHours={settings?.min_ride_hours ?? 2}
            days={radar.days}
            weatherStatus={radar.weatherStatus}
            trafficStatus={radar.trafficStatus}
            calendarStatus={radar.calendarStatus}
            plannedByDate={plannedByDate}
          />

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <CalendarDays className="h-4 w-4 text-health" />
                DIN-A4-Blatt &amp; QR-Brücke
              </CardTitle>
              <CardDescription>
                Kompaktes 1-Seiten-Journal mit Teil 1 (Mo–So Protokoll) &amp;
                Teil 2 (5-Zeilen-Sonntags-Review) sowie QR-Code oben rechts
                folgt in Meilenstein 4.
              </CardDescription>
            </CardHeader>
          </Card>
        </aside>
      </div>
    </div>
  );
}
