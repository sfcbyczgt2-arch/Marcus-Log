import type { Metadata } from "next";
import Link from "next/link";
import { Bike, CalendarDays, Printer } from "lucide-react";
import { requireAuthorizedUser } from "@/lib/auth/session";
import { formatGermanNumber, getIsoWeekNumber } from "@/lib/utils";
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
  const { week, weekId } = getIsoWeekNumber(new Date());

  const { data: settings } = await supabase
    .from("user_settings")
    .select(
      "location_label, location_lat, location_lon, min_ride_hours, outdoor_score_threshold"
    )
    .eq("user_id", user.id)
    .maybeSingle();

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

        <Button variant="secondary" disabled title="PDF-Export folgt in Meilenstein 4">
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
            {STANDARD_WEEK.map((day) => (
              <Card key={day.day} className="overflow-hidden">
                <CardContent className="p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface-muted font-mono text-xs font-semibold">
                        {day.day}
                      </span>
                      <div>
                        <div className="text-sm font-semibold">{day.title}</div>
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
            ))}
          </div>
        </section>

        {/* Right: 7-Day Bike Radar */}
        <aside className="space-y-4 xl:col-span-5">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <Bike className="h-4 w-4 text-endurance" />
                  7-Tage-Rennrad-Radar
                </CardTitle>
                <Badge variant="endurance">Meilenstein 2</Badge>
              </div>
              <CardDescription className="tabular-nums">
                Standort: {settings?.location_label ?? "Leonberg, Deutschland"} (
                {formatGermanNumber(settings?.location_lat ?? 48.798, 3)},{" "}
                {formatGermanNumber(settings?.location_lon ?? 9.013, 3)})
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs text-muted-foreground leading-relaxed">
              <div className="rounded-xl border border-border bg-background/70 p-3.5 space-y-1.5 tabular-nums">
                <div className="flex justify-between">
                  <span>Outdoor-Schwelle</span>
                  <strong className="text-foreground">
                    ≥ {settings?.outdoor_score_threshold ?? 70} / 100
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span>Mindest-Zeitfenster</span>
                  <strong className="text-foreground">
                    ≥ {formatGermanNumber(settings?.min_ride_hours ?? 2, 1)} Std.
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span>Gewichtung</span>
                  <strong className="text-foreground">
                    Licht 30 · Regen 35 · Wind 20 · Temp 10 · Verkehr 5
                  </strong>
                </div>
              </div>
              <p>
                In Meilenstein 2 verschneidet die Engine Open-Meteo (7 Tage),
                TomTom Traffic Flow und deine freien Google/iCloud-Kalenderslots
                für automatische Outdoor-/Tacx-Empfehlungen.
              </p>
            </CardContent>
          </Card>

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
