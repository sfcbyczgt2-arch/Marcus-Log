import { NextResponse, type NextRequest } from "next/server";
import { createIsolatedAdminClient } from "@/lib/supabase/admin";
import {
  checkEndpointCircuitBreaker,
  recordEndpointAuthFailure,
} from "@/lib/security/circuit-breaker";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { timingSafeSha256HexEqual } from "@/lib/security/timing-safe";
import { logServerError } from "@/lib/security/errors";
import { getBerlinDateIso } from "@/lib/utils";
import { appleHealthWebhookSchema } from "@/lib/validation/schemas";

export const dynamic = "force-dynamic";

const WEBHOOK_SOURCE = "webhook:apple-health";
const MAX_BODY_BYTES = 4096;
const MAX_REQUESTS_PER_HOUR = 10;
const HOUR_MS = 60 * 60 * 1000;

interface StoredWebhookHashPayload {
  sha256?: string;
  prefix?: string;
}

function isWithinAllowedDateWindow(dateIso: string, now: Date): boolean {
  const [y, m, d] = dateIso.split("-").map(Number);
  const targetMs = Date.UTC(y, m - 1, d, 12, 0, 0);
  const todayIso = getBerlinDateIso(now);
  const [ty, tm, td] = todayIso.split("-").map(Number);
  const todayMs = Date.UTC(ty, tm - 1, td, 12, 0, 0);
  const diffDays = (targetMs - todayMs) / (24 * 60 * 60 * 1000);
  return Number.isFinite(diffDays) && diffDays >= -7 && diffDays <= 1;
}

function jsonNoStore(
  body: Record<string, unknown>,
  status: number,
  extraHeaders?: Record<string, string>
) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store", ...extraHeaders },
  });
}

/**
 * Apple Health / Withings Shortcut Webhook (SECURITY.md §4 & §7).
 * - Fail-closed if admin client missing or auto-lockout circuit breaker open (503).
 * - Max 4 KB body (413), SHA-256 hash-only token + timingSafeEqual (401).
 * - Rate limit max 10 requests/hour per user (429).
 * - Strictly INSERT-only on `daily_metrics` (no SELECT, UPDATE, UPSERT, or DELETE).
 */
export async function POST(request: NextRequest) {
  let admin: ReturnType<typeof createIsolatedAdminClient>;
  try {
    admin = createIsolatedAdminClient("webhook");
  } catch {
    return jsonNoStore({ error: "Service unavailable" }, 503);
  }

  const cb = await checkEndpointCircuitBreaker({
    supabase: admin,
    source: WEBHOOK_SOURCE,
  });
  if (!cb.allowed) {
    return jsonNoStore(
      { error: "Service temporarily locked" },
      503,
      { "Retry-After": String(cb.retryAfterSec) }
    );
  }

  // Body size check BEFORE reading full payload
  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const declared = Number.parseInt(contentLengthHeader, 10);
    if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
      return jsonNoStore({ error: "Payload too large" }, 413);
    }
  }

  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return jsonNoStore({ error: "Invalid request body" }, 400);
  }

  if (Buffer.byteLength(rawBody, "utf8") > MAX_BODY_BYTES) {
    return jsonNoStore({ error: "Payload too large" }, 413);
  }

  // Bearer token verification against SHA-256 hash stored in encrypted_integrations
  const authHeader = request.headers.get("authorization") ?? "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const providedToken = match?.[1]?.trim() ?? "";

  if (!providedToken) {
    const fail = await recordEndpointAuthFailure({
      supabase: admin,
      source: WEBHOOK_SOURCE,
      eventType: "machine_auth_rejected",
      metadata: { reason: "missing_token" },
    });
    if (fail.tripped) {
      return jsonNoStore(
        { error: "Service temporarily locked" },
        503,
        { "Retry-After": String(fail.retryAfterSec) }
      );
    }
    return jsonNoStore({ error: "Unauthorized" }, 401);
  }

  const { data: webhookConfigs, error: cfgErr } = await admin
    .from("encrypted_integrations")
    .select("user_id, encrypted_payload")
    .eq("provider", "apple_health_webhook")
    .eq("status", "connected");

  if (cfgErr) {
    logServerError("apple_health_load_hash", cfgErr);
    return jsonNoStore({ error: "Service unavailable" }, 503);
  }

  let matchedUserId: string | null = null;
  for (const row of webhookConfigs ?? []) {
    try {
      const parsed = JSON.parse(row.encrypted_payload) as StoredWebhookHashPayload;
      if (
        typeof parsed.sha256 === "string" &&
        timingSafeSha256HexEqual(providedToken, parsed.sha256)
      ) {
        matchedUserId = row.user_id;
      }
    } catch {
      // Ignore malformed config row
    }
  }

  if (!matchedUserId) {
    const fail = await recordEndpointAuthFailure({
      supabase: admin,
      source: WEBHOOK_SOURCE,
      eventType: "machine_auth_rejected",
      metadata: { reason: "invalid_token" },
    });
    if (fail.tripped) {
      return jsonNoStore(
        { error: "Service temporarily locked" },
        503,
        { "Retry-After": String(fail.retryAfterSec) }
      );
    }
    return jsonNoStore({ error: "Unauthorized" }, 401);
  }

  // Per-user rate limit: max 10 requests/hour
  const rate = checkRateLimit({
    key: `webhook:apple-health:${matchedUserId}`,
    limit: MAX_REQUESTS_PER_HOUR,
    windowMs: HOUR_MS,
  });
  if (!rate.allowed) {
    return jsonNoStore(
      { error: "Too many requests" },
      429,
      { "Retry-After": String(rate.retryAfterSec) }
    );
  }

  // Strict JSON & physiological Zod validation
  let rawJson: unknown;
  try {
    rawJson = JSON.parse(rawBody);
  } catch {
    return jsonNoStore({ error: "Ungültiges JSON-Format." }, 400);
  }

  const parsed = appleHealthWebhookSchema.safeParse(rawJson);
  if (!parsed.success) {
    return jsonNoStore(
      { error: "Ungültige Körperwerte oder unbekannte Felder." },
      400
    );
  }

  const now = new Date();
  const metricDate = parsed.data.date ?? getBerlinDateIso(now);
  if (!isWithinAllowedDateWindow(metricDate, now)) {
    return jsonNoStore({ error: "Datum liegt außerhalb des zulässigen Bereichs." }, 400);
  }

  // Strictly INSERT-only on daily_metrics (minimal scope: no read, update, upsert, or delete)
  const { error: insertErr } = await admin.from("daily_metrics").insert({
    user_id: matchedUserId,
    date: metricDate,
    weight_kg: parsed.data.weight_kg ?? null,
    body_fat_pct: parsed.data.body_fat_pct ?? null,
    muscle_mass_kg: parsed.data.muscle_mass_kg ?? null,
    source: "apple_health_webhook",
  });

  if (insertErr) {
    const code = (insertErr as { code?: string }).code ?? "";
    if (code === "23505") {
      return jsonNoStore(
        { ok: false, error: "Für dieses Datum liegt bereits eine Messung vor." },
        409
      );
    }
    logServerError("apple_health_insert_metrics", insertErr);
    return jsonNoStore({ ok: false, error: "Messung konnte nicht gespeichert werden." }, 500);
  }

  // Best-effort last_synced_at update on integration row
  await admin
    .from("encrypted_integrations")
    .update({ last_synced_at: now.toISOString(), error_summary: null })
    .eq("user_id", matchedUserId)
    .eq("provider", "apple_health_webhook");

  return jsonNoStore({ ok: true, date: metricDate }, 201);
}
