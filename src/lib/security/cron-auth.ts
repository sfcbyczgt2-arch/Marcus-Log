import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { createIsolatedAdminClient } from "@/lib/supabase/admin";
import { timingSafeSecretEqual } from "@/lib/security/timing-safe";
import {
  checkEndpointCircuitBreaker,
  recordEndpointAuthFailure,
} from "@/lib/security/circuit-breaker";

export type CronAuthResult =
  | { ok: true; admin: SupabaseClient<Database> }
  | { ok: false; response: NextResponse };

/**
 * Fail-closed machine authentication guard for Vercel Cron routes.
 * 1. Rejects with 503 if CRON_SECRET or admin client is missing.
 * 2. Enforces auto-lockout Circuit Breaker (503) before validating credentials.
 * 3. Validates `Authorization: Bearer <CRON_SECRET>` using constant-time SHA-256 comparison.
 * 4. Logs failures and trips lockout after >10 failures in 1 hour.
 */
export async function verifyCronRequest(
  request: NextRequest,
  source: string,
  options?: {
    adminClient?: SupabaseClient<Database>;
    nowMs?: number;
  }
): Promise<CronAuthResult> {
  const cronSecret = (process.env.CRON_SECRET ?? "").trim();
  if (!cronSecret) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Service unavailable" },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      ),
    };
  }

  let admin: SupabaseClient<Database>;
  try {
    admin = options?.adminClient ?? createIsolatedAdminClient("cron");
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Service unavailable" },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      ),
    };
  }

  const cb = await checkEndpointCircuitBreaker({
    supabase: admin,
    source,
    nowMs: options?.nowMs,
  });

  if (!cb.allowed) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Service temporarily locked" },
        {
          status: 503,
          headers: {
            "Cache-Control": "no-store",
            "Retry-After": String(cb.retryAfterSec),
          },
        }
      ),
    };
  }

  const authHeader = request.headers.get("authorization") ?? "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const providedToken = match?.[1]?.trim() ?? "";

  if (!providedToken || !timingSafeSecretEqual(providedToken, cronSecret)) {
    const failure = await recordEndpointAuthFailure({
      supabase: admin,
      source,
      eventType: "machine_auth_rejected",
      nowMs: options?.nowMs,
      metadata: { reason: providedToken ? "invalid_token" : "missing_token" },
    });

    if (failure.tripped) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: "Service temporarily locked" },
          {
            status: 503,
            headers: {
              "Cache-Control": "no-store",
              "Retry-After": String(failure.retryAfterSec),
            },
          }
        ),
      };
    }

    return {
      ok: false,
      response: NextResponse.json(
        { error: "Unauthorized" },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      ),
    };
  }

  return { ok: true, admin };
}
