import type { Metadata } from "next";
import { Activity, Bike, Scale, ShieldCheck } from "lucide-react";
import { requireAuthorizedUser } from "@/lib/auth/session";
import { USER_SETTINGS_TRENDS_SELECT } from "@/lib/dto";
import { formatGermanNumber } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Trends",
};

export default async function TrendsPage() {
  const { supabase, user } = await requireAuthorizedUser();

  const { data: settings } = await supabase
    .from("user_settings")
    .select(USER_SETTINGS_TRENDS_SELECT)
    .eq("user_id", user.id)
    .maybeSingle();

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Langfristiger Nordstern im eigenen Tempo
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">
            Trends &amp; Journal-Archiv
          </h1>
        </div>
        <div className="inline-flex items-center gap-1 rounded-xl border border-border bg-surface p-1 text-xs font-medium text-muted-foreground">
          <span className="rounded-lg bg-surface-muted px-2.5 py-1 text-foreground">
            4W
          </span>
          <span className="px-2.5 py-1">12W</span>
          <span className="px-2.5 py-1">6M</span>
          <span className="px-2.5 py-1">Gesamt</span>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between">
              <span>Gewicht</span>
              <Scale className="h-4 w-4 text-muted-foreground" />
            </CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              {formatGermanNumber(settings?.baseline_weight_kg ?? 80.8, 1)} kg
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
              {formatGermanNumber(settings?.baseline_ffm_kg ?? 66.43, 2)} kg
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
              {formatGermanNumber(settings?.baseline_kfa_pct ?? 17.8, 1)} %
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

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Gleitende Verlaufsdiagramme &amp; Journal-Archiv</CardTitle>
            <Badge variant="neutral">Recharts in Meilenstein 5</Badge>
          </div>
          <CardDescription>
            Sobald Intervals.icu-Workouts, Withings-Messungen und
            Sonntags-Reviews einlaufen, erscheinen hier ruhige gleitende
            Durchschnitte ohne tägliches Rauschen.
          </CardDescription>
        </CardHeader>
      </Card>
    </div>
  );
}
