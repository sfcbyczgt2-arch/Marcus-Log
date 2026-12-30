import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { buildAad, decryptSecret, encryptSecret } from "@/lib/crypto";
import { logServerError } from "@/lib/security/errors";
import { ALLOWED_ICS_DOMAINS, safeFetchText } from "@/lib/security/ssrf";
import {
  extractBusyIntervalsFromIcs,
  mergeBusyIntervals,
  type BusyInterval,
} from "@/lib/calendar/ics-parser";

export interface IcloudIcsSecretPayload {
  provider: "icloud_ics";
  feedUrl: string;
}

export interface GoogleCalendarSecretPayload {
  provider: "google_calendar";
  refreshToken: string;
  accessToken?: string;
  expiresAtMs?: number;
}

export interface MergedFreeBusyResult {
  busyIntervals: BusyInterval[];
  status: "connected" | "not_connected" | "degraded";
  activeProviders: string[];
}

function getIntegrationAad(userId: string): string {
  return buildAad(userId, "encrypted_integrations", "encrypted_payload");
}

async function refreshGoogleAccessToken(
  refreshToken: string
): Promise<{ accessToken: string; expiresAtMs: number } | null> {
  const clientId = (process.env.GOOGLE_CLIENT_ID ?? "").trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET ?? "").trim();
  if (!clientId || !clientSecret) return null;

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  });

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(6000),
  });

  if (!res.ok) return null;
  const data = (await res.json()) as {
    access_token?: string;
    expires_in?: number;
  };

  if (!data.access_token) return null;
  const expiresInMs = Math.max(60, Number(data.expires_in ?? 3600)) * 1000;
  return {
    accessToken: data.access_token,
    expiresAtMs: Date.now() + expiresInMs - 60_000,
  };
}

async function fetchGoogleFreeBusy(
  supabase: SupabaseClient<Database>,
  userId: string,
  encryptedPayload: string,
  rangeStartMs: number,
  rangeEndMs: number
): Promise<BusyInterval[]> {
  const aad = getIntegrationAad(userId);
  const parsed = JSON.parse(
    decryptSecret(encryptedPayload, aad)
  ) as GoogleCalendarSecretPayload;

  if (parsed.provider !== "google_calendar" || !parsed.refreshToken) {
    throw new Error("INVALID_GOOGLE_PAYLOAD");
  }

  let accessToken = parsed.accessToken;
  if (!accessToken || !parsed.expiresAtMs || parsed.expiresAtMs <= Date.now()) {
    const refreshed = await refreshGoogleAccessToken(parsed.refreshToken);
    if (!refreshed) {
      throw new Error("GOOGLE_TOKEN_REFRESH_FAILED");
    }
    accessToken = refreshed.accessToken;

    const updatedEncrypted = encryptSecret(
      JSON.stringify({
        ...parsed,
        accessToken: refreshed.accessToken,
        expiresAtMs: refreshed.expiresAtMs,
      } satisfies GoogleCalendarSecretPayload),
      aad
    );
    await supabase
      .from("encrypted_integrations")
      .update({ encrypted_payload: updatedEncrypted })
      .eq("user_id", userId)
      .eq("provider", "google_calendar");
  }

  const res = await fetch("https://www.googleapis.com/calendar/v3/freeBusy", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      timeMin: new Date(rangeStartMs).toISOString(),
      timeMax: new Date(rangeEndMs).toISOString(),
      timeZone: "Europe/Berlin",
      items: [{ id: "primary" }],
    }),
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(6000),
  });

  if (!res.ok) {
    throw new Error(`GOOGLE_FREEBUSY_HTTP_${res.status}`);
  }

  const json = (await res.json()) as {
    calendars?: {
      primary?: {
        busy?: Array<{ start?: string; end?: string }>;
      };
    };
  };

  const busy = json.calendars?.primary?.busy ?? [];
  return busy
    .map((entry) => ({
      startMs: entry.start ? new Date(entry.start).getTime() : NaN,
      endMs: entry.end ? new Date(entry.end).getTime() : NaN,
    }))
    .filter(
      (iv) =>
        Number.isFinite(iv.startMs) &&
        Number.isFinite(iv.endMs) &&
        iv.endMs > iv.startMs
    );
}

/**
 * Fetches & merges Free/Busy intervals across connected read-only calendars
 * (`icloud_ics` and/or `google_calendar`). Gracefully degrades without throwing
 * so weather scoring keeps working if a calendar provider is temporarily unavailable.
 */
export async function getMergedFreeBusyForNext7Days(
  supabase: SupabaseClient<Database>,
  userId: string,
  now: Date = new Date()
): Promise<MergedFreeBusyResult> {
  const rangeStartMs = now.getTime();
  const rangeEndMs = rangeStartMs + 7 * 24 * 60 * 60 * 1000;

  const { data: integrations, error } = await supabase
    .from("encrypted_integrations")
    .select("provider, encrypted_payload, status")
    .eq("user_id", userId)
    .in("provider", ["icloud_ics", "google_calendar"])
    .eq("status", "connected");

  if (error) {
    logServerError("calendar_load_integrations", error);
    return { busyIntervals: [], status: "degraded", activeProviders: [] };
  }

  if (!integrations || integrations.length === 0) {
    return { busyIntervals: [], status: "not_connected", activeProviders: [] };
  }

  const allBusy: BusyInterval[] = [];
  const activeProviders: string[] = [];
  let hadError = false;

  for (const row of integrations) {
    try {
      if (row.provider === "icloud_ics") {
        const aad = getIntegrationAad(userId);
        const payload = JSON.parse(
          decryptSecret(row.encrypted_payload, aad)
        ) as IcloudIcsSecretPayload;
        if (payload.provider !== "icloud_ics" || !payload.feedUrl) {
          throw new Error("INVALID_ICS_PAYLOAD");
        }
        const icsText = await safeFetchText(payload.feedUrl, {
          allowedDomains: ALLOWED_ICS_DOMAINS,
          maxBytes: 1_048_576,
          timeoutMs: 8000,
        });
        const intervals = extractBusyIntervalsFromIcs(
          icsText,
          rangeStartMs,
          rangeEndMs
        );
        allBusy.push(...intervals);
        activeProviders.push("icloud_ics");
      } else if (row.provider === "google_calendar") {
        const intervals = await fetchGoogleFreeBusy(
          supabase,
          userId,
          row.encrypted_payload,
          rangeStartMs,
          rangeEndMs
        );
        allBusy.push(...intervals);
        activeProviders.push("google_calendar");
      }
    } catch (err) {
      hadError = true;
      logServerError(`calendar_fetch_${row.provider}`, err);
    }
  }

  const status =
    activeProviders.length > 0 && !hadError
      ? "connected"
      : activeProviders.length > 0
        ? "degraded"
        : "degraded";

  return {
    busyIntervals: mergeBusyIntervals(allBusy),
    status,
    activeProviders,
  };
}
