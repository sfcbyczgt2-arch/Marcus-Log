"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireAuthorizedUser } from "@/lib/auth/session";
import { buildAad, encryptSecret } from "@/lib/crypto";
import {
  syncIntervalsIcuForUser,
  type IntervalsIcuSecretPayload,
} from "@/lib/integrations/intervals-icu";
import type { IcloudIcsSecretPayload } from "@/lib/calendar/free-busy";
import { recordSecurityAuditEvent } from "@/lib/security/audit-log";
import { toSafeClientError } from "@/lib/security/errors";
import { checkRateLimit } from "@/lib/security/rate-limit";
import {
  ALLOWED_ICS_DOMAINS,
  normalizeCalendarFeedUrl,
  safeFetchText,
  validateExternalHttpsUrl,
} from "@/lib/security/ssrf";
import { hashBearerTokenSha256 } from "@/lib/security/timing-safe";
import {
  disconnectIntegrationSchema,
  icloudIcsConnectSchema,
  intervalsIcuConnectSchema,
} from "@/lib/validation/schemas";

export interface IntegrationActionResult {
  ok: boolean;
  error?: string;
  message?: string;
}

export interface RotateWebhookTokenResult extends IntegrationActionResult {
  plainTokenOnce?: string;
  prefix?: string;
}

function formatZodError(
  issues: ReadonlyArray<{ code: string; message: string }>
): string {
  const hasUnknownKey = issues.some(
    (issue) => issue.code === "unrecognized_keys"
  );
  if (hasUnknownKey) {
    return "Ungültige Eingabe: Unbekannte Felder sind nicht erlaubt.";
  }
  return issues[0]?.message ?? "Ungültige Eingabe.";
}

export async function saveIntervalsIcuAction(input: {
  athlete_id: string;
  api_key: string;
}): Promise<IntegrationActionResult> {
  const { supabase, user } = await requireAuthorizedUser({ skipAutoSeed: true });

  const parsed = intervalsIcuConnectSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: formatZodError(parsed.error.issues) };
  }

  try {
    const payload: IntervalsIcuSecretPayload = {
      provider: "intervals_icu",
      athleteId: parsed.data.athlete_id,
      apiKey: parsed.data.api_key,
    };
    const encrypted = encryptSecret(
      JSON.stringify(payload),
      buildAad(user.id, "encrypted_integrations", "encrypted_payload")
    );

    const { error } = await supabase.from("encrypted_integrations").upsert(
      {
        user_id: user.id,
        provider: "intervals_icu",
        encrypted_payload: encrypted,
        status: "connected",
        error_summary: null,
      },
      { onConflict: "user_id,provider" }
    );

    if (error) {
      return {
        ok: false,
        error: toSafeClientError(
          error,
          "Intervals.icu-Zugangsdaten konnten nicht gespeichert werden.",
          "saveIntervalsIcuAction"
        ),
      };
    }

    await recordSecurityAuditEvent({
      supabase,
      userId: user.id,
      eventType: "integration_or_secret_changed",
      severity: "info",
      source: "settings:intervals_icu",
      metadata: { action: "connected", provider: "intervals_icu" },
    });

    const syncResult = await syncIntervalsIcuForUser(supabase, user.id, {
      lookbackDays: 7,
    });

    revalidatePath("/einstellungen");
    revalidatePath("/heute");
    revalidatePath("/plan");

    if (!syncResult.ok) {
      return {
        ok: true,
        message:
          "Gespeichert. Der erste Sync meldete einen Hinweis — bitte ID/API-Key prüfen oder später erneut synchronisieren.",
      };
    }

    return {
      ok: true,
      message: `Intervals.icu verbunden (${syncResult.syncedWorkouts} Workouts, ${syncResult.syncedWellnessDays} Wellness-Tage synchronisiert).`,
    };
  } catch (err) {
    return {
      ok: false,
      error: toSafeClientError(
        err,
        "Intervals.icu konnte nicht verschlüsselt gespeichert werden.",
        "saveIntervalsIcuAction"
      ),
    };
  }
}

export async function triggerManualSyncAction(): Promise<IntegrationActionResult> {
  const { supabase, user } = await requireAuthorizedUser({ skipAutoSeed: true });

  const limit = checkRateLimit({
    key: `manual-sync:${user.id}`,
    limit: 12,
    windowMs: 60 * 60 * 1000,
  });
  if (!limit.allowed) {
    return {
      ok: false,
      error:
        "Zu viele manuelle Synchronisationen in kurzer Zeit. Bitte versuche es später erneut.",
    };
  }

  const syncResult = await syncIntervalsIcuForUser(supabase, user.id, {
    lookbackDays: 7,
  });

  revalidatePath("/einstellungen");
  revalidatePath("/heute");
  revalidatePath("/plan");

  if (!syncResult.ok) {
    return {
      ok: false,
      error:
        syncResult.error ??
        "Synchronisation mit Intervals.icu war nicht möglich.",
    };
  }

  return {
    ok: true,
    message: `Sync abgeschlossen: ${syncResult.syncedWorkouts} Workouts, ${syncResult.syncedWellnessDays} Wellness-Tage.`,
  };
}

export async function saveIcloudIcsAction(input: {
  feed_url: string;
}): Promise<IntegrationActionResult> {
  const { supabase, user } = await requireAuthorizedUser({ skipAutoSeed: true });

  const parsed = icloudIcsConnectSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: formatZodError(parsed.error.issues) };
  }

  let canonicalFeedUrl: string;
  try {
    const normalized = normalizeCalendarFeedUrl(parsed.data.feed_url);
    const validatedTarget = validateExternalHttpsUrl(
      normalized,
      ALLOWED_ICS_DOMAINS
    );
    canonicalFeedUrl = validatedTarget.canonicalUrl;
  } catch {
    return {
      ok: false,
      error:
        "Nur freigegebene HTTPS-/webcal-Kalender-URLs (iCloud, Google Calendar oder Outlook) sind erlaubt.",
    };
  }

  try {
    const body = await safeFetchText(canonicalFeedUrl, {
      allowedDomains: ALLOWED_ICS_DOMAINS,
      timeoutMs: 8000,
      maxBytes: 1024 * 1024,
    });
    if (!body.includes("BEGIN:VCALENDAR")) {
      return {
        ok: false,
        error:
          "Die URL liefert keinen gültigen iCalendar-Feed (BEGIN:VCALENDAR fehlt).",
      };
    }
  } catch {
    return {
      ok: false,
      error:
        "Der Kalender-Feed konnte nicht sicher abgerufen werden. Bitte URL und Freigabe prüfen.",
    };
  }

  try {
    const payload: IcloudIcsSecretPayload = {
      provider: "icloud_ics",
      feedUrl: canonicalFeedUrl,
    };
    const encrypted = encryptSecret(
      JSON.stringify(payload),
      buildAad(user.id, "encrypted_integrations", "encrypted_payload")
    );

    const { error } = await supabase.from("encrypted_integrations").upsert(
      {
        user_id: user.id,
        provider: "icloud_ics",
        encrypted_payload: encrypted,
        status: "connected",
        last_synced_at: new Date().toISOString(),
        error_summary: null,
      },
      { onConflict: "user_id,provider" }
    );

    if (error) {
      return {
        ok: false,
        error: toSafeClientError(
          error,
          "Kalender-Feed konnte nicht gespeichert werden.",
          "saveIcloudIcsAction"
        ),
      };
    }

    await recordSecurityAuditEvent({
      supabase,
      userId: user.id,
      eventType: "integration_or_secret_changed",
      severity: "info",
      source: "settings:icloud_ics",
      metadata: { action: "connected", provider: "icloud_ics" },
    });

    revalidatePath("/einstellungen");
    revalidatePath("/heute");
    revalidatePath("/plan");

    return {
      ok: true,
      message: "Kalender-Feed (nur Free/Busy) erfolgreich verbunden.",
    };
  } catch (err) {
    return {
      ok: false,
      error: toSafeClientError(
        err,
        "Kalender-Feed konnte nicht verschlüsselt gespeichert werden.",
        "saveIcloudIcsAction"
      ),
    };
  }
}

export async function rotateAppleHealthWebhookTokenAction(): Promise<RotateWebhookTokenResult> {
  const { supabase, user } = await requireAuthorizedUser({ skipAutoSeed: true });

  const limit = checkRateLimit({
    key: `rotate-ah-token:${user.id}`,
    limit: 10,
    windowMs: 60 * 60 * 1000,
  });
  if (!limit.allowed) {
    return {
      ok: false,
      error: "Zu viele Token-Rotationen. Bitte später erneut versuchen.",
    };
  }

  try {
    const plainToken = `ml_ah_${randomBytes(32).toString("base64url")}`;
    const sha256 = hashBearerTokenSha256(plainToken);
    const prefix = plainToken.slice(0, 10);

    // Store only the SHA-256 hash and non-sensitive prefix; plaintext is returned once.
    const storedHashPayload = JSON.stringify({ sha256, prefix });

    const { error } = await supabase.from("encrypted_integrations").upsert(
      {
        user_id: user.id,
        provider: "apple_health_webhook",
        encrypted_payload: storedHashPayload,
        status: "connected",
        error_summary: null,
      },
      { onConflict: "user_id,provider" }
    );

    if (error) {
      return {
        ok: false,
        error: toSafeClientError(
          error,
          "Webhook-Token konnte nicht gespeichert werden.",
          "rotateAppleHealthWebhookTokenAction"
        ),
      };
    }

    await recordSecurityAuditEvent({
      supabase,
      userId: user.id,
      eventType: "integration_or_secret_changed",
      severity: "info",
      source: "settings:apple_health_webhook",
      metadata: {
        action: "token_rotated",
        provider: "apple_health_webhook",
        prefix,
      },
    });

    revalidatePath("/einstellungen");
    return {
      ok: true,
      plainTokenOnce: plainToken,
      prefix,
      message:
        "Neues Webhook-Token erzeugt. Bitte sofort kopieren — es wird nur einmal angezeigt.",
    };
  } catch (err) {
    return {
      ok: false,
      error: toSafeClientError(
        err,
        "Webhook-Token konnte nicht erstellt werden.",
        "rotateAppleHealthWebhookTokenAction"
      ),
    };
  }
}

export async function disconnectIntegrationAction(input: {
  provider:
    | "intervals_icu"
    | "google_calendar"
    | "icloud_ics"
    | "apple_health_webhook";
}): Promise<IntegrationActionResult> {
  const { supabase, user } = await requireAuthorizedUser({ skipAutoSeed: true });

  const parsed = disconnectIntegrationSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: formatZodError(parsed.error.issues) };
  }

  const { error } = await supabase
    .from("encrypted_integrations")
    .delete()
    .eq("user_id", user.id)
    .eq("provider", parsed.data.provider);

  if (error) {
    return {
      ok: false,
      error: toSafeClientError(
        error,
        "Integration konnte nicht getrennt werden.",
        "disconnectIntegrationAction"
      ),
    };
  }

  await recordSecurityAuditEvent({
    supabase,
    userId: user.id,
    eventType: "integration_or_secret_changed",
    severity: "info",
    source: `settings:${parsed.data.provider}`,
    metadata: { action: "disconnected", provider: parsed.data.provider },
  });

  revalidatePath("/einstellungen");
  revalidatePath("/heute");
  revalidatePath("/plan");

  return { ok: true, message: "Verbindung getrennt." };
}
