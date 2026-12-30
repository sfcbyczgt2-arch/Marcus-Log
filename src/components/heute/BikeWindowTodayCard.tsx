import Link from "next/link";
import { Bike, Sparkles } from "lucide-react";
import type { DayRadarDto } from "@/lib/outdoor/scoring";
import type { TeamFunkPayload } from "@/lib/coach/team-funk";
import { formatGermanNumber } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface BikeWindowTodayCardProps {
  locationLabel: string;
  outdoorScoreThreshold: number;
  minRideHours: number;
  todayRadar: DayRadarDto | null;
  weatherStatus: "ok" | "cached" | "degraded";
  calendarStatus: "connected" | "not_connected" | "degraded";
  teamFunk: TeamFunkPayload;
}

function cellColorClass(state: "night" | "busy" | "free", score: number): string {
  if (state === "night") return "bg-surface-muted/60";
  if (state === "busy") return "bg-caution/40";
  if (score >= 70) return "bg-health";
  if (score >= 45) return "bg-caution/70";
  return "bg-veto/50";
}

export function BikeWindowTodayCard({
  locationLabel,
  outdoorScoreThreshold,
  minRideHours,
  todayRadar,
  weatherStatus,
  calendarStatus,
  teamFunk,
}: BikeWindowTodayCardProps) {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Sparkles className="h-4 w-4 text-endurance" />
            Rennrad-Fenster &amp; Team-Funk
          </CardTitle>
          <Badge variant="endurance">{locationLabel}</Badge>
        </div>
        <CardDescription className="tabular-nums">
          Schwelle ≥ {outdoorScoreThreshold} Pkt · Min.-Fenster{" "}
          {formatGermanNumber(minRideHours, 1)} Std.
          {weatherStatus === "degraded" && " · Wetter-Fallback aktiv"}
          {calendarStatus === "connected" && " · Kalender aktiv"}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Today's Recommendation + 24h strip */}
        {todayRadar ? (
          <div className="space-y-2 rounded-xl border border-border bg-background/60 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold">
                <Bike className="h-3.5 w-3.5 text-endurance" />
                {todayRadar.bestWindow
                  ? `${todayRadar.bestWindow.startLabel}–${todayRadar.bestWindow.endLabel} Uhr`
                  : "Kein ideales Outdoor-Fenster"}
              </div>
              <Badge
                variant={
                  todayRadar.recommendation === "outdoor" ? "health" : "neutral"
                }
                className="tabular-nums"
              >
                {todayRadar.recommendation === "outdoor"
                  ? `Outdoor · ${todayRadar.displayScore} Pkt`
                  : `Indoor Tacx · ${todayRadar.displayScore} Pkt`}
              </Badge>
            </div>
            <p className="text-[11px] text-muted-foreground">
              {todayRadar.reason}
            </p>
            <div
              className="grid gap-0.5 pt-1"
              style={{ gridTemplateColumns: "repeat(24, minmax(0, 1fr))" }}
              aria-label="24-Stunden-Fenster-Übersicht"
            >
              {todayRadar.hourlyStrip.map((cell) => (
                <div
                  key={cell.hour}
                  title={`${String(cell.hour).padStart(2, "0")}:00 — ${cell.state === "night" ? "Dunkel" : cell.state === "busy" ? "Kalender belegt" : `${cell.score} Pkt · ${Math.round(cell.tempC)}°C`}`}
                  className={`h-3 rounded-sm ${cellColorClass(cell.state, cell.score)}`}
                />
              ))}
            </div>
            <div className="flex items-center justify-between text-[10px] text-muted-foreground tabular-nums">
              <span>00</span>
              <span>06</span>
              <span>12</span>
              <span>18</span>
              <Link href="/plan" className="font-medium hover:text-foreground">
                7-Tage-Radar →
              </Link>
            </div>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            Live-Wetterdaten stehen momentan nicht zur Verfügung. Im Zweifel
            Indoor Tacx nutzen.
          </p>
        )}

        {/* Team-Funk */}
        <div className="space-y-2 text-xs text-muted-foreground">
          <p>
            <strong className="text-strength">Mark:</strong> {teamFunk.mark}
          </p>
          <p>
            <strong className="text-endurance">Tadej:</strong> {teamFunk.tadej}
          </p>
          <p>
            <strong className="text-health">Dr. Weigl:</strong> {teamFunk.weigl}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
