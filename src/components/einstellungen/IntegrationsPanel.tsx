"use client";

import * as React from "react";
import {
  Activity,
  Calendar,
  Check,
  Copy,
  Cpu,
  KeyRound,
  ListChecks,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  Unplug,
} from "lucide-react";
import type { IntegrationStatusDto } from "@/lib/dto";
import { formatGermanNumber } from "@/lib/utils";
import {
  disconnectIntegrationAction,
  rotateAppleHealthWebhookTokenAction,
  saveIcloudIcsAction,
  saveIntervalsIcuAction,
  triggerManualSyncAction,
} from "@/app/(app)/einstellungen/integration-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface IntegrationsPanelProps {
  googleKeepUrl: string | null;
  monthlyAiCostEur: number;
  monthlyAiTokens: number;
  integrations: IntegrationStatusDto[];
  googleOauthConfigured: boolean;
  appBaseUrl: string;
  calConnected?: boolean;
  calError?: string | null;
}

function formatSyncTimestamp(iso: string | null): string {
  if (!iso) return "Noch nie synchronisiert";
  try {
    return new Intl.DateTimeFormat("de-DE", {
      timeZone: "Europe/Berlin",
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return "Unbekannt";
  }
}

function statusBadgeVariant(
  status: string | undefined
): "health" | "caution" | "neutral" {
  if (status === "connected") return "health";
  if (status === "error") return "caution";
  return "neutral";
}

function statusLabel(status: string | undefined): string {
  if (status === "connected") return "Verbunden";
  if (status === "error") return "Fehler";
  return "Nicht verbunden";
}

export function IntegrationsPanel({
  googleKeepUrl,
  monthlyAiCostEur,
  monthlyAiTokens,
  integrations,
  googleOauthConfigured,
  appBaseUrl,
  calConnected,
  calError,
}: IntegrationsPanelProps) {
  const byProvider = React.useMemo(() => {
    const map = new Map<string, IntegrationStatusDto>();
    for (const item of integrations) {
      map.set(item.provider, item);
    }
    return map;
  }, [integrations]);

  const intervals = byProvider.get("intervals_icu");
  const googleCal = byProvider.get("google_calendar");
  const icloudIcs = byProvider.get("icloud_ics");
  const appleHealth = byProvider.get("apple_health_webhook");

  const [isPending, startTransition] = React.useTransition();
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(() => {
    if (calConnected) {
      return {
        type: "success",
        text: "Google Calendar (nur Free/Busy) wurde erfolgreich verbunden.",
      };
    }
    if (calError) {
      return {
        type: "error",
        text: "Google Calendar konnte nicht verbunden werden. Bitte versuche es erneut.",
      };
    }
    return null;
  });

  const [athleteId, setAthleteId] = React.useState("");
  const [apiKey, setApiKey] = React.useState("");
  const [icsUrl, setIcsUrl] = React.useState("");
  const [plainTokenOnce, setPlainTokenOnce] = React.useState<string | null>(
    null
  );
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null);

  const webhookUrl = `${appBaseUrl.replace(/\/$/, "")}/api/webhooks/apple-health`;

  function handleCopy(value: string, key: string) {
    if (typeof navigator === "undefined" || !navigator.clipboard) return;
    navigator.clipboard.writeText(value).then(() => {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    });
  }

  function handleConnectIntervals(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await saveIntervalsIcuAction({
        athlete_id: athleteId,
        api_key: apiKey,
      });
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: res.error ?? "Verbindung fehlgeschlagen.",
        });
        return;
      }
      setApiKey("");
      setFeedback({
        type: "success",
        text: res.message ?? "Intervals.icu gespeichert.",
      });
    });
  }

  function handleManualSync() {
    setFeedback(null);
    startTransition(async () => {
      const res = await triggerManualSyncAction();
      setFeedback({
        type: res.ok ? "success" : "error",
        text: res.ok
          ? (res.message ?? "Sync abgeschlossen.")
          : (res.error ?? "Sync fehlgeschlagen."),
      });
    });
  }

  function handleConnectIcs(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await saveIcloudIcsAction({ feed_url: icsUrl });
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: res.error ?? "Kalender-Feed konnte nicht verbunden werden.",
        });
        return;
      }
      setIcsUrl("");
      setFeedback({
        type: "success",
        text: res.message ?? "Kalender-Feed verbunden.",
      });
    });
  }

  function handleRotateToken() {
    setFeedback(null);
    startTransition(async () => {
      const res = await rotateAppleHealthWebhookTokenAction();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: res.error ?? "Token konnte nicht erstellt werden.",
        });
        return;
      }
      setPlainTokenOnce(res.plainTokenOnce ?? null);
      setFeedback({
        type: "success",
        text:
          res.message ??
          "Neues Webhook-Token erzeugt. Bitte jetzt sicher kopieren.",
      });
    });
  }

  function handleDisconnect(
    provider:
      | "intervals_icu"
      | "google_calendar"
      | "icloud_ics"
      | "apple_health_webhook"
  ) {
    setFeedback(null);
    startTransition(async () => {
      const res = await disconnectIntegrationAction({ provider });
      if (provider === "apple_health_webhook" && res.ok) {
        setPlainTokenOnce(null);
      }
      setFeedback({
        type: res.ok ? "success" : "error",
        text: res.ok
          ? (res.message ?? "Verbindung getrennt.")
          : (res.error ?? "Konnte Verbindung nicht trennen."),
      });
    });
  }

  return (
    <div className="space-y-4">
      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={
            feedback.type === "error"
              ? "flex items-center gap-2 rounded-xl border border-veto/30 bg-veto/10 p-3.5 text-sm text-veto"
              : "flex items-center gap-2 rounded-xl border border-health/30 bg-health/10 p-3.5 text-sm text-health"
          }
        >
          {feedback.type === "error" ? (
            <ShieldAlert className="h-4 w-4 shrink-0" />
          ) : (
            <Check className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Intervals.icu */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <Activity className="h-4 w-4 text-endurance" />
                Intervals.icu (Garmin Tacx &amp; Edge)
              </CardTitle>
              <Badge variant={statusBadgeVariant(intervals?.status)}>
                {statusLabel(intervals?.status)}
              </Badge>
            </div>
            <CardDescription>
              Täglicher Sync für Workouts (inkl. Warm-up-Watt Min 1–10) und
              Wellness. Tokens werden mit AES-256-GCM + AAD verschlüsselt.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {intervals?.status && (
              <div className="rounded-xl border border-border bg-background/60 px-3 py-2 text-xs text-muted-foreground tabular-nums">
                Letzter Sync: {formatSyncTimestamp(intervals.last_synced_at)}
                {intervals.error_summary && (
                  <p className="mt-1 text-veto">{intervals.error_summary}</p>
                )}
              </div>
            )}

            <form onSubmit={handleConnectIntervals} className="space-y-2.5">
              <div className="space-y-1">
                <Label htmlFor="intervals_athlete_id">Athlete-ID</Label>
                <Input
                  id="intervals_athlete_id"
                  placeholder="z. B. i12345"
                  value={athleteId}
                  onChange={(e) => setAthleteId(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="intervals_api_key">API-Key</Label>
                <Input
                  id="intervals_api_key"
                  type="password"
                  placeholder="Wird verschlüsselt gespeichert"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  required
                />
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <Button type="submit" size="sm" disabled={isPending}>
                  {intervals?.status === "connected"
                    ? "Zugangsdaten aktualisieren"
                    : "Verbinden"}
                </Button>
                {intervals?.status === "connected" && (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={isPending}
                      onClick={handleManualSync}
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Jetzt syncen
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={isPending}
                      onClick={() => handleDisconnect("intervals_icu")}
                    >
                      <Unplug className="h-3.5 w-3.5" />
                      Trennen
                    </Button>
                  </>
                )}
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Calendar Read-Only */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <Calendar className="h-4 w-4 text-endurance" />
                Kalender Read-Only (Free/Busy)
              </CardTitle>
              <Badge
                variant={
                  googleCal?.status === "connected" ||
                  icloudIcs?.status === "connected"
                    ? "health"
                    : "neutral"
                }
              >
                {googleCal?.status === "connected" ||
                icloudIcs?.status === "connected"
                  ? "Aktiv"
                  : "Nicht verbunden"}
              </Badge>
            </div>
            <CardDescription>
              Strikte Datenminimierung: Extrahiert ausschließlich belegte
              Zeitintervalle der nächsten 7 Tage. Termintitel &amp; Teilnehmer
              werden niemals gespeichert.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Google Calendar OAuth */}
            <div className="rounded-xl border border-border bg-background/60 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold">Google Calendar</span>
                <Badge variant={statusBadgeVariant(googleCal?.status)}>
                  {statusLabel(googleCal?.status)}
                </Badge>
              </div>
              {googleOauthConfigured ? (
                <div className="flex flex-wrap gap-2">
                  <Button asChild size="sm" variant="secondary">
                    <a href="/api/integrations/google-calendar/start">
                      {googleCal?.status === "connected"
                        ? "Erneut verbinden"
                        : "Mit Google verbinden"}
                    </a>
                  </Button>
                  {googleCal?.status === "connected" && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={isPending}
                      onClick={() => handleDisconnect("google_calendar")}
                    >
                      <Unplug className="h-3.5 w-3.5" />
                      Trennen
                    </Button>
                  )}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  OAuth-Client-ID/Secret (`GOOGLE_CLIENT_ID`,{" "}
                  `GOOGLE_CLIENT_SECRET`) noch nicht auf dem Server hinterlegt.
                </p>
              )}
            </div>

            {/* iCloud / ICS Feed */}
            <form onSubmit={handleConnectIcs} className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="icloud_ics_url">iCloud / ICS-Feed (HTTPS)</Label>
                <Badge variant={statusBadgeVariant(icloudIcs?.status)}>
                  {statusLabel(icloudIcs?.status)}
                </Badge>
              </div>
              <Input
                id="icloud_ics_url"
                type="url"
                placeholder="webcal://p123-caldav.icloud.com/..."
                value={icsUrl}
                onChange={(e) => setIcsUrl(e.target.value)}
                required
              />
              <div className="flex flex-wrap gap-2">
                <Button type="submit" size="sm" disabled={isPending}>
                  {icloudIcs?.status === "connected"
                    ? "Feed aktualisieren"
                    : "ICS-Feed verbinden"}
                </Button>
                {icloudIcs?.status === "connected" && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={isPending}
                    onClick={() => handleDisconnect("icloud_ics")}
                  >
                    <Unplug className="h-3.5 w-3.5" />
                    Trennen
                  </Button>
                )}
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Apple Health Webhook */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <Smartphone className="h-4 w-4 text-health" />
                Apple Health Kurzbefehl (Withings)
              </CardTitle>
              <Badge variant={statusBadgeVariant(appleHealth?.status)}>
                {statusLabel(appleHealth?.status)}
              </Badge>
            </div>
            <CardDescription>
              Geschützter Insert-Only-Webhook (max. 4 KB, 10 Req./Std.,
              Circuit-Breaker-Schutz). Es wird nur der SHA-256-Hash des Tokens
              gespeichert.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1">
              <Label>Webhook-URL (POST)</Label>
              <div className="flex items-center gap-2">
                <Input value={webhookUrl} readOnly className="font-mono text-xs" />
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => handleCopy(webhookUrl, "url")}
                  title="URL kopieren"
                >
                  {copiedKey === "url" ? (
                    <Check className="h-3.5 w-3.5 text-health" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </Button>
              </div>
            </div>

            {plainTokenOnce && (
              <div className="rounded-xl border border-caution/40 bg-caution/10 p-3 space-y-2">
                <p className="text-xs font-semibold text-foreground">
                  Einmaliges Bearer-Token (sofort kopieren):
                </p>
                <div className="flex items-center gap-2">
                  <Input
                    value={plainTokenOnce}
                    readOnly
                    className="font-mono text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => handleCopy(plainTokenOnce, "token")}
                  >
                    {copiedKey === "token" ? (
                      <Check className="h-3.5 w-3.5 text-health" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </Button>
                </div>
                <pre className="overflow-x-auto rounded-lg border border-border bg-background/80 p-2 text-[11px] font-mono text-muted-foreground">
{`Authorization: Bearer ${plainTokenOnce}
Content-Type: application/json
{"weight_kg": 80.4, "body_fat_pct": 17.5, "muscle_mass_kg": 66.5}`}
                </pre>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                disabled={isPending}
                onClick={handleRotateToken}
              >
                <KeyRound className="h-3.5 w-3.5" />
                {appleHealth?.status === "connected"
                  ? "Token rotieren"
                  : "Token erzeugen"}
              </Button>
              {appleHealth?.status === "connected" && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={isPending}
                  onClick={() => handleDisconnect("apple_health_webhook")}
                >
                  <Unplug className="h-3.5 w-3.5" />
                  Deaktivieren
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Google Keep */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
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

        {/* AI Budget Circuit Breaker */}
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
    </div>
  );
}
