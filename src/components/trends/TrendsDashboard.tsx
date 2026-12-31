"use client";

import * as React from "react";
import Link from "next/link";
import { Archive, Printer, ShieldAlert } from "lucide-react";
import {
  buildWeeklyTssBuckets,
  computeMovingAverage,
  filterPointsByRange,
  type TrendRangeKey,
  type WorkoutForTrend,
} from "@/lib/trends/metrics";
import { cn, formatGermanNumber } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { TrendLineChart } from "@/components/trends/TrendLineChart";

export interface TrendMetricRow {
  date: string;
  weight_kg: number | null;
  muscle_mass_kg: number | null;
  body_fat_pct: number | null;
  sleep_hours: number | null;
  resting_hr: number | null;
}

export interface ArchivePlanRow {
  id: string;
  week_id: string;
  sprint_number: number;
  title: string;
  status: string;
  vetoActive: boolean;
  findings: string[];
}

interface TrendsDashboardProps {
  metrics: TrendMetricRow[];
  workouts: WorkoutForTrend[];
  archivePlans: ArchivePlanRow[];
  targetWeightKg: number;
  minFfmKg: number;
  targetKfaPct: number;
}

const RANGES: Array<{ key: TrendRangeKey; label: string }> = [
  { key: "4W", label: "4W" },
  { key: "12W", label: "12W" },
  { key: "6M", label: "6M" },
  { key: "all", label: "Gesamt" },
];

export function TrendsDashboard({
  metrics,
  workouts,
  archivePlans,
  targetWeightKg,
  minFfmKg,
  targetKfaPct,
}: TrendsDashboardProps) {
  const [range, setRange] = React.useState<TrendRangeKey>("4W");

  const weightSeries = React.useMemo(() => {
    const raw = metrics
      .filter((m): m is TrendMetricRow & { weight_kg: number } =>
        typeof m.weight_kg === "number"
      )
      .map((m) => ({ date: m.date, value: m.weight_kg }));
    return computeMovingAverage(filterPointsByRange(raw, range), 7);
  }, [metrics, range]);

  const ffmSeries = React.useMemo(() => {
    const raw = metrics
      .filter((m): m is TrendMetricRow & { muscle_mass_kg: number } =>
        typeof m.muscle_mass_kg === "number"
      )
      .map((m) => ({ date: m.date, value: m.muscle_mass_kg }));
    return computeMovingAverage(filterPointsByRange(raw, range), 7);
  }, [metrics, range]);

  const kfaSeries = React.useMemo(() => {
    const raw = metrics
      .filter((m): m is TrendMetricRow & { body_fat_pct: number } =>
        typeof m.body_fat_pct === "number"
      )
      .map((m) => ({ date: m.date, value: m.body_fat_pct }));
    return computeMovingAverage(filterPointsByRange(raw, range), 7);
  }, [metrics, range]);

  const sleepSeries = React.useMemo(() => {
    const raw = metrics
      .filter((m): m is TrendMetricRow & { sleep_hours: number } =>
        typeof m.sleep_hours === "number"
      )
      .map((m) => ({ date: m.date, value: m.sleep_hours }));
    return computeMovingAverage(filterPointsByRange(raw, range), 7);
  }, [metrics, range]);

  const rhrSeries = React.useMemo(() => {
    const raw = metrics
      .filter((m): m is TrendMetricRow & { resting_hr: number } =>
        typeof m.resting_hr === "number"
      )
      .map((m) => ({ date: m.date, value: m.resting_hr }));
    return computeMovingAverage(filterPointsByRange(raw, range), 7);
  }, [metrics, range]);

  const weeklyTssSeries = React.useMemo(() => {
    const buckets = buildWeeklyTssBuckets(workouts).map((b) => ({
      date: b.weekStart,
      value: b.tss,
    }));
    return computeMovingAverage(filterPointsByRange(buckets, range), 4);
  }, [workouts, range]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          Gleitende Durchschnitte (7 Beobachtungen bzw. 4 Wochen bei TSS) —
          ruhiger Blick statt täglichem Rauschen.
        </p>
        <div className="inline-flex items-center gap-1 rounded-xl border border-border bg-surface p-1 text-xs font-medium">
          {RANGES.map((r) => (
            <button
              key={r.key}
              type="button"
              onClick={() => setRange(r.key)}
              className={cn(
                "rounded-lg px-2.5 py-1 transition-colors",
                range === r.key
                  ? "bg-surface-muted text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <TrendLineChart
          title="Gewicht (7T-Trend)"
          description="Ruhiger Weg Richtung Recomposition-Etappenziel"
          unit="kg"
          points={weightSeries}
          targetValue={targetWeightKg}
          targetLabel={`Ziel ${formatGermanNumber(targetWeightKg, 1)} kg`}
          strokeClassName="stroke-foreground"
          decimals={1}
        />

        <TrendLineChart
          title="Muskelmasse / FFM (Schutzlinie)"
          description="Muss beim Abnehmen oberhalb der Schutzlinie bleiben"
          unit="kg"
          points={ffmSeries}
          targetValue={minFfmKg}
          targetLabel={`Schutz ${formatGermanNumber(minFfmKg, 1)} kg`}
          strokeClassName="stroke-health"
          decimals={2}
        />

        <TrendLineChart
          title="Körperfettanteil (KFA)"
          description="Langfristig entspannt Richtung 12–15 %"
          unit="%"
          points={kfaSeries}
          targetValue={targetKfaPct}
          targetLabel={`Ziel ${formatGermanNumber(targetKfaPct, 1)} %`}
          strokeClassName="stroke-strength"
          decimals={1}
        />

        <TrendLineChart
          title="Schlafdauer"
          description="Zielkorridor ≥ 7,5 Stunden für ZNS & Immunsystem"
          unit="h"
          points={sleepSeries}
          targetValue={7.5}
          targetLabel="Ziel 7,5 h"
          strokeClassName="stroke-health"
          decimals={1}
        />

        <TrendLineChart
          title="Ruhepuls (RHR)"
          description="Frühindikator für Erholung und Infekte"
          unit="bpm"
          points={rhrSeries}
          strokeClassName="stroke-endurance"
          decimals={0}
        />

        <TrendLineChart
          title="Wöchentliche Trainingslast (TSS)"
          description="Polarisierter Aufbau ohne Überlastung"
          unit="TSS"
          points={weeklyTssSeries}
          strokeClassName="stroke-endurance"
          decimals={0}
        />
      </div>

      {/* Journal Archive */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Archive className="h-4 w-4 text-health" />
              Journal-Archiv (vergangene &amp; aktive Sprints)
            </CardTitle>
            <Button asChild variant="secondary" size="sm">
              <Link href="/plan/print">
                <Printer className="h-3.5 w-3.5" />
                Aktuelles DIN-A4-Blatt
              </Link>
            </Button>
          </div>
          <CardDescription>
            Chronologische Übersicht deiner Wochenpläne, Gremiums-Befunde und
            Medizin-Vetos.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {archivePlans.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
              Noch keine archivierten Sprints vorhanden. Nach dem ersten
              Sonntags-Review in „Review &amp; Coach“ erscheinen deine Pläne
              hier.
            </div>
          ) : (
            <div className="space-y-3">
              {archivePlans.map((plan) => (
                <div
                  key={plan.id}
                  className="rounded-xl border border-border bg-background/60 p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold">
                        {plan.week_id} · #{plan.sprint_number}
                      </span>
                      <span className="text-sm font-semibold">{plan.title}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {plan.vetoActive && (
                        <Badge variant="caution">
                          <ShieldAlert className="h-3 w-3" /> Veto
                        </Badge>
                      )}
                      <Badge
                        variant={
                          plan.status === "active" ? "health" : "neutral"
                        }
                      >
                        {plan.status}
                      </Badge>
                    </div>
                  </div>
                  {plan.findings.length > 0 && (
                    <ul className="mt-2 list-disc space-y-0.5 pl-4 text-xs text-muted-foreground">
                      {plan.findings.slice(0, 3).map((f, i) => (
                        <li key={i}>{f}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
