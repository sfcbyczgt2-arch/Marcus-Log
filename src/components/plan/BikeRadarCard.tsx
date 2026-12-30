import { Bike, CloudRain, Star, Wind } from "lucide-react";
import type { DayRadarDto } from "@/lib/outdoor/scoring";
import { formatGermanNumber } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface BikeRadarCardProps {
  locationLabel: string;
  locationLat: number;
  locationLon: number;
  outdoorScoreThreshold: number;
  minRideHours: number;
  days: DayRadarDto[];
  weatherStatus: "ok" | "cached" | "degraded";
  trafficStatus: "live" | "fallback";
  calendarStatus: "connected" | "not_connected" | "degraded";
  plannedByDate: Map<string, { completed: boolean; unitLabel: string }>;
}

function cellColorClass(state: "night" | "busy" | "free", score: number): string {
  if (state === "night") return "bg-surface-muted/50";
  if (state === "busy") return "bg-caution/40";
  if (score >= 70) return "bg-health";
  if (score >= 45) return "bg-caution/70";
  return "bg-veto/50";
}

export function BikeRadarCard({
  locationLabel,
  locationLat,
  locationLon,
  outdoorScoreThreshold,
  minRideHours,
  days,
  weatherStatus,
  trafficStatus,
  calendarStatus,
  plannedByDate,
}: BikeRadarCardProps) {
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2">
            <Bike className="h-4 w-4 text-endurance" />
            7-Tage-Rennrad-Radar
          </CardTitle>
          <div className="flex flex-wrap gap-1.5">
            <Badge
              variant={weatherStatus === "degraded" ? "caution" : "health"}
            >
              {weatherStatus === "ok" && "Wetter Live"}
              {weatherStatus === "cached" && "Wetter Cache"}
              {weatherStatus === "degraded" && "Wetter Fallback"}
            </Badge>
            <Badge variant={calendarStatus === "connected" ? "health" : "neutral"}>
              {calendarStatus === "connected"
                ? "Kalender aktiv"
                : "Ohne Kalender"}
            </Badge>
          </div>
        </div>
        <CardDescription className="tabular-nums">
          {locationLabel} ({formatGermanNumber(locationLat, 3)},{" "}
          {formatGermanNumber(locationLon, 3)}) · Schwelle ≥{" "}
          {outdoorScoreThreshold} Pkt · ≥ {formatGermanNumber(minRideHours, 1)}{" "}
          Std. · Traffic: {trafficStatus === "live" ? "TomTom Live" : "Heuristik"}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2.5">
        {days.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Derzeit keine Open-Meteo-Vorhersage verfügbar. Bitte später erneut
            laden.
          </p>
        ) : (
          days.map((day) => {
            const session = plannedByDate.get(day.dateIso);
            return (
              <div
                key={day.dateIso}
                className="rounded-xl border border-border bg-background/60 p-3 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border bg-surface-muted font-mono text-[11px] font-semibold">
                      {day.weekdayShort}
                    </span>
                    <div>
                      <div className="flex items-center gap-2 text-xs font-semibold">
                        <span className="tabular-nums">{day.dateLabel}</span>
                        {session?.completed && (
                          <Badge variant="health" className="text-[10px]">
                            Erledigt
                          </Badge>
                        )}
                      </div>
                      <div className="text-[11px] text-muted-foreground tabular-nums">
                        {day.bestWindow
                          ? `${day.bestWindow.startLabel}–${day.bestWindow.endLabel} Uhr`
                          : "Kein Fenster"}{" "}
                        · ↑ {day.sunriseLabel} / ↓ {day.sunsetLabel}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div
                      className="flex items-center gap-0.5 text-caution"
                      aria-label={`${day.stars} von 5 Sternen`}
                    >
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={`h-3 w-3 ${s <= day.stars ? "fill-current" : "opacity-25"}`}
                        />
                      ))}
                    </div>
                    <Badge
                      variant={
                        day.recommendation === "outdoor" ? "health" : "neutral"
                      }
                      className="tabular-nums"
                    >
                      {day.recommendation === "outdoor" ? "Outdoor" : "Tacx"} ·{" "}
                      {day.displayScore}
                    </Badge>
                  </div>
                </div>

                {/* 24h mini bar */}
                <div
                  className="grid gap-0.5"
                  style={{ gridTemplateColumns: "repeat(24, minmax(0, 1fr))" }}
                >
                  {day.hourlyStrip.map((cell) => (
                    <div
                      key={cell.hour}
                      title={`${String(cell.hour).padStart(2, "0")}:00 — ${cell.state === "night" ? "Dunkel" : cell.state === "busy" ? "Belegt" : `${cell.score} Pkt · ${Math.round(cell.tempC)}°C`}`}
                      className={`h-2 rounded-sm ${cellColorClass(cell.state, cell.score)}`}
                    />
                  ))}
                </div>

                {day.bestWindow ? (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground tabular-nums">
                    <span>Ø {formatGermanNumber(day.bestWindow.avgTempC, 1)} °C</span>
                    <span className="inline-flex items-center gap-1">
                      <CloudRain className="h-3 w-3" />
                      max {formatGermanNumber(day.bestWindow.maxRainMm, 1)} mm
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Wind className="h-3 w-3" />
                      max {Math.round(day.bestWindow.maxWindKmh)} km/h
                    </span>
                  </div>
                ) : (
                  <p className="text-[11px] text-muted-foreground">
                    {day.reason}
                  </p>
                )}
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}
