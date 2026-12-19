import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { recordSecurityAuditEvent } from "@/lib/security/audit-log";
import { sendSecurityExceptionAlert } from "@/lib/security/alerting";
import { logServerError } from "@/lib/security/errors";

export const DEFAULT_AUTH_FAILURE_THRESHOLD = 10;
export const DEFAULT_AUTH_WINDOW_MS = 60 * 60 * 1000;
export const DEFAULT_LOCKOUT_MS = 60 * 60 * 1000;

export const DEFAULT_AI_MONTHLY_BUDGET_CAP_EUR = 4.5;
export const HARD_AI_MONTHLY_BUDGET_CEILING_EUR = 5.0;
export const DEFAULT_AI_MONTHLY_TOKEN_CAP = 1_500_000;
export const DEFAULT_AI_DAILY_TOKEN_CAP = 150_000;

const openCircuits = new Map<string, number>();

export function resetCircuitBreakersForTests(): void {
  openCircuits.clear();
}

export interface EndpointCircuitStatus {
  allowed: boolean;
  status: 200 | 503;
  retryAfterSec: number;
  reason?: string;
}

/**
 * Checks whether a machine-auth endpoint (Cron/Webhook) is currently locked out.
 * Combines fast in-memory state with durable `security_audit_logs` backing.
 * Fails CLOSED (503) if the audit store cannot be queried.
 */
export async function checkEndpointCircuitBreaker(params: {
  supabase: SupabaseClient<Database>;
  source: string;
  threshold?: number;
  windowMs?: number;
  lockoutMs?: number;
  nowMs?: number;
}): Promise<EndpointCircuitStatus> {
  const nowMs = params.nowMs ?? Date.now();
  const threshold = params.threshold ?? DEFAULT_AUTH_FAILURE_THRESHOLD;
  const windowMs = params.windowMs ?? DEFAULT_AUTH_WINDOW_MS;
  const lockoutMs = params.lockoutMs ?? DEFAULT_LOCKOUT_MS;

  const cachedLockedUntil = openCircuits.get(params.source);
  if (cachedLockedUntil !== undefined) {
    if (cachedLockedUntil > nowMs) {
      return {
        allowed: false,
        status: 503,
        retryAfterSec: Math.max(1, Math.ceil((cachedLockedUntil - nowMs) / 1000)),
        reason: "circuit_open",
      };
    }
    openCircuits.delete(params.source);
  }

  const cutoffIso = new Date(nowMs - Math.max(windowMs, lockoutMs)).toISOString();

  try {
    const { data, error } = await params.supabase
      .from("security_audit_logs")
      .select("event_type, created_at")
      .eq("source", params.source)
      .in("event_type", [
        "machine_auth_rejected",
        "auth_allowlist_failed",
        "circuit_breaker_tripped",
      ])
      .gte("created_at", cutoffIso);

    if (error) {
      logServerError("circuit_breaker_check", error);
      return {
        allowed: false,
        status: 503,
        retryAfterSec: 60,
        reason: "circuit_check_failed_closed",
      };
    }

    const rows = data ?? [];
    const windowCutoffMs = nowMs - windowMs;
    const lockoutCutoffMs = nowMs - lockoutMs;

    const hasActiveTrip = rows.some(
      (row) =>
        row.event_type === "circuit_breaker_tripped" &&
        new Date(row.created_at).getTime() >= lockoutCutoffMs
    );

    const failureCount = rows.filter(
      (row) =>
        (row.event_type === "machine_auth_rejected" ||
          row.event_type === "auth_allowlist_failed") &&
        new Date(row.created_at).getTime() >= windowCutoffMs
    ).length;

    if (hasActiveTrip || failureCount > threshold) {
      openCircuits.set(params.source, nowMs + lockoutMs);
      return {
        allowed: false,
        status: 503,
        retryAfterSec: Math.max(1, Math.ceil(lockoutMs / 1000)),
        reason: "circuit_open",
      };
    }

    return { allowed: true, status: 200, retryAfterSec: 0 };
  } catch (err) {
    logServerError("circuit_breaker_check", err);
    return {
      allowed: false,
      status: 503,
      retryAfterSec: 60,
      reason: "circuit_check_failed_closed",
    };
  }
}

/**
 * Records a failed auth attempt on an endpoint and trips the auto-lockout circuit breaker
 * when failures exceed `threshold` within `windowMs`.
 */
export async function recordEndpointAuthFailure(params: {
  supabase: SupabaseClient<Database>;
  source: string;
  userId?: string | null;
  eventType?: "machine_auth_rejected" | "auth_allowlist_failed";
  threshold?: number;
  windowMs?: number;
  lockoutMs?: number;
  nowMs?: number;
  metadata?: Record<string, unknown>;
}): Promise<{ tripped: boolean; failureCount: number; retryAfterSec: number }> {
  const nowMs = params.nowMs ?? Date.now();
  const threshold = params.threshold ?? DEFAULT_AUTH_FAILURE_THRESHOLD;
  const windowMs = params.windowMs ?? DEFAULT_AUTH_WINDOW_MS;
  const lockoutMs = params.lockoutMs ?? DEFAULT_LOCKOUT_MS;
  const retryAfterSec = Math.max(1, Math.ceil(lockoutMs / 1000));

  await recordSecurityAuditEvent({
    supabase: params.supabase,
    userId: params.userId ?? null,
    eventType: params.eventType ?? "machine_auth_rejected",
    severity: "warn",
    source: params.source,
    metadata: params.metadata,
  });

  const cutoffIso = new Date(nowMs - windowMs).toISOString();

  try {
    const { data, error } = await params.supabase
      .from("security_audit_logs")
      .select("event_type, created_at")
      .eq("source", params.source)
      .in("event_type", ["machine_auth_rejected", "auth_allowlist_failed"])
      .gte("created_at", cutoffIso);

    if (error) {
      logServerError("circuit_breaker_count", error);
      openCircuits.set(params.source, nowMs + lockoutMs);
      return { tripped: true, failureCount: threshold + 1, retryAfterSec };
    }

    const failureCount = (data ?? []).length;

    if (failureCount > threshold) {
      openCircuits.set(params.source, nowMs + lockoutMs);

      await recordSecurityAuditEvent({
        supabase: params.supabase,
        userId: null,
        eventType: "circuit_breaker_tripped",
        severity: "critical",
        source: params.source,
        metadata: {
          failureCount,
          windowMinutes: Math.round(windowMs / 60000),
        },
      });

      await sendSecurityExceptionAlert({
        category: "circuit_breaker_auth",
        source: params.source,
        summary:
          "Auto-Lockout Circuit Breaker ausgelöst (> Schwellenwert fehlgeschlagener Auth-Versuche).",
        metadata: { failureCount },
        nowMs,
      });

      return { tripped: true, failureCount, retryAfterSec };
    }

    return { tripped: false, failureCount, retryAfterSec: 0 };
  } catch (err) {
    logServerError("circuit_breaker_count", err);
    openCircuits.set(params.source, nowMs + lockoutMs);
    return { tripped: true, failureCount: threshold + 1, retryAfterSec };
  }
}

export interface AiBudgetCircuitResult {
  allowed: boolean;
  status: 200 | 503;
  reason?: string;
  message?: string;
  dailyTokensUsed: number;
  monthlyTokensUsed: number;
  monthlyCostEur: number;
}

function parsePositiveEnvNumber(raw: string | undefined, fallback: number): number {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return parsed;
}

/**
 * AI Budget Circuit Breaker (SECURITY.md §7).
 * Checks daily/monthly token limits and EUR cost cap (clamped to <= 5.00 EUR/month).
 * Fails CLOSED (503 Service Paused) on exceeded cap or DB error without affecting the rest of the app.
 */
export async function checkAiBudgetCircuitBreaker(params: {
  supabase: SupabaseClient<Database>;
  userId: string;
  requestedMaxTokens?: number;
  monthlyBudgetCapEur?: number;
  monthlyTokenCap?: number;
  dailyTokenCap?: number;
  now?: Date;
}): Promise<AiBudgetCircuitResult> {
  const now = params.now ?? new Date();
  const requestedMaxTokens = Math.max(0, Math.floor(params.requestedMaxTokens ?? 0));

  const envBudgetCap = parsePositiveEnvNumber(
    process.env.AI_MONTHLY_BUDGET_CAP_EUR,
    DEFAULT_AI_MONTHLY_BUDGET_CAP_EUR
  );
  const rawBudgetCap = params.monthlyBudgetCapEur ?? envBudgetCap;
  const monthlyBudgetCapEur = Math.min(
    HARD_AI_MONTHLY_BUDGET_CEILING_EUR,
    Math.max(0.01, rawBudgetCap)
  );

  const monthlyTokenCap = Math.floor(
    params.monthlyTokenCap ??
      parsePositiveEnvNumber(
        process.env.AI_MONTHLY_TOKEN_CAP,
        DEFAULT_AI_MONTHLY_TOKEN_CAP
      )
  );

  const dailyTokenCap = Math.floor(
    params.dailyTokenCap ??
      parsePositiveEnvNumber(
        process.env.AI_DAILY_TOKEN_CAP,
        DEFAULT_AI_DAILY_TOKEN_CAP
      )
  );

  const monthStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0)
  );
  const dayStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0)
  );

  try {
    const { data, error } = await params.supabase
      .from("ai_usage_logs")
      .select("prompt_tokens, output_tokens, estimated_cost_eur, created_at")
      .eq("user_id", params.userId)
      .gte("created_at", monthStart.toISOString());

    if (error) {
      logServerError("ai_budget_circuit_check", error);
      return {
        allowed: false,
        status: 503,
        reason: "ai_budget_check_failed_closed",
        message:
          "KI-Funktionen sind vorübergehend pausiert (Budget-Prüfung nicht verfügbar).",
        dailyTokensUsed: 0,
        monthlyTokensUsed: 0,
        monthlyCostEur: 0,
      };
    }

    let monthlyCostEur = 0;
    let monthlyTokensUsed = 0;
    let dailyTokensUsed = 0;
    const dayStartMs = dayStart.getTime();

    for (const row of data ?? []) {
      const tokens = Number(row.prompt_tokens ?? 0) + Number(row.output_tokens ?? 0);
      monthlyTokensUsed += tokens;
      monthlyCostEur += Number(row.estimated_cost_eur ?? 0);

      if (new Date(row.created_at).getTime() >= dayStartMs) {
        dailyTokensUsed += tokens;
      }
    }

    const exceededBudget = monthlyCostEur >= monthlyBudgetCapEur;
    const exceededMonthlyTokens =
      monthlyTokensUsed + requestedMaxTokens > monthlyTokenCap;
    const exceededDailyTokens =
      dailyTokensUsed + requestedMaxTokens > dailyTokenCap;

    if (exceededBudget || exceededMonthlyTokens || exceededDailyTokens) {
      await recordSecurityAuditEvent({
        supabase: params.supabase,
        userId: params.userId,
        eventType: "circuit_breaker_tripped",
        severity: "critical",
        source: "ai_budget",
        metadata: {
          monthlyCostEur: Number(monthlyCostEur.toFixed(4)),
          monthlyTokensUsed,
          dailyTokensUsed,
        },
      });

      await sendSecurityExceptionAlert({
        category: "circuit_breaker_ai_budget",
        source: "ai_budget",
        summary:
          "KI-Budget-Circuit-Breaker ausgelöst — KI-Routen pausiert (503 Service Paused).",
        metadata: {
          monthlyCostEur: Number(monthlyCostEur.toFixed(4)),
          monthlyTokensUsed,
          dailyTokensUsed,
        },
        nowMs: now.getTime(),
      });

      return {
        allowed: false,
        status: 503,
        reason: "ai_budget_exceeded",
        message:
          "KI-Funktionen sind zum Schutz des Monatsbudgets vorübergehend pausiert (503 Service Paused). Alle übrigen Journal-Funktionen laufen uneingeschränkt weiter.",
        dailyTokensUsed,
        monthlyTokensUsed,
        monthlyCostEur,
      };
    }

    return {
      allowed: true,
      status: 200,
      dailyTokensUsed,
      monthlyTokensUsed,
      monthlyCostEur,
    };
  } catch (err) {
    logServerError("ai_budget_circuit_check", err);
    return {
      allowed: false,
      status: 503,
      reason: "ai_budget_check_failed_closed",
      message:
        "KI-Funktionen sind vorübergehend pausiert (Budget-Prüfung nicht verfügbar).",
      dailyTokensUsed: 0,
      monthlyTokensUsed: 0,
      monthlyCostEur: 0,
    };
  }
}
