import { Activity, Calendar, Cpu, ListChecks, Smartphone } from "lucide-react";
import { formatGermanNumber } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface IntegrationsPanelProps {
  googleKeepUrl: string | null;
  monthlyAiCostEur: number;
  monthlyAiTokens: number;
}

export function IntegrationsPanel({
  googleKeepUrl,
  monthlyAiCostEur,
  monthlyAiTokens,
}: IntegrationsPanelProps) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-base">
              <Activity className="h-4 w-4 text-endurance" />
              Intervals.icu (Garmin Tacx &amp; Edge)
            </CardTitle>
            <Badge variant="neutral">Meilenstein 2</Badge>
          </div>
          <CardDescription>
            Automatischer 2×-täglicher Sync für Workouts (inkl. Warm-up-Watt Min
            1–10) und Wellness (Ruhepuls, HRV, Schlaf). Tokens werden vor DB-Ablage
            per AES-256-GCM verschlüsselt.
          </CardDescription>
        </CardHeader>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-base">
              <Calendar className="h-4 w-4 text-endurance" />
              Kalender Read-Only (Free/Busy)
            </CardTitle>
            <Badge variant="neutral">Meilenstein 2</Badge>
          </div>
          <CardDescription>
            Strikte Datenminimierung: Extrahiert ausschließlich belegte
            Zeitintervalle der nächsten 7 Tage. Termintitel &amp; Teilnehmer werden
            niemals gespeichert.
          </CardDescription>
        </CardHeader>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-base">
              <Smartphone className="h-4 w-4 text-health" />
              Apple Health Kurzbefehl (Withings)
            </CardTitle>
            <Badge variant="neutral">Meilenstein 2</Badge>
          </div>
          <CardDescription>
            Geschützter Webhook (`POST /api/webhooks/apple-health`) für Gewicht,
            KFA % und Muskelmasse / FFM.
          </CardDescription>
        </CardHeader>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-base">
              <ListChecks className="h-4 w-4 text-health" />
              Google Notizen Einkaufsliste
            </CardTitle>
            <Badge variant={googleKeepUrl ? "health" : "caution"}>
              {googleKeepUrl ? "URL hinterlegt" : "Noch nicht hinterlegt"}
            </Badge>
          </div>
          <CardDescription>
            {googleKeepUrl
              ? `Verknüpft: ${googleKeepUrl}`
              : "Trage im Tab „Nordstern & Alltag“ deine Google-Notizen-URL ein, um Einkaufslisten mit 1 Klick zu übertragen."}
          </CardDescription>
        </CardHeader>
      </Card>

      <Card className="md:col-span-2">
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Cpu className="h-4 w-4 text-strength" />
              KI-Budget-Schutz (Gemini 2.5 Pro &amp; Flash)
            </CardTitle>
            {monthlyAiCostEur >= 4.5 || monthlyAiTokens >= 1_500_000 ? (
              <Badge variant="caution" className="tabular-nums">
                Pausiert (Circuit Breaker)
              </Badge>
            ) : (
              <Badge variant="health" className="tabular-nums">
                {formatGermanNumber(monthlyAiCostEur, 2)} € / 5,00 €
              </Badge>
            )}
          </div>
          <CardDescription className="tabular-nums">
            Aktueller Monatsverbrauch aus `ai_usage_logs`:{" "}
            {monthlyAiTokens.toLocaleString("de-DE")} Tokens · Auto-Pause
            Circuit Breaker bei 4,50 € / 5,00 € Monats-Cap (150k Tages- / 1,5M
            Monats-Tokens). Restliche Journal-Funktionen laufen bei Pause
            uneingeschränkt weiter.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted">
            <div
              className="h-full rounded-full bg-health transition-all"
              style={{
                width: `${Math.min(100, (monthlyAiCostEur / 5) * 100)}%`,
              }}
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
