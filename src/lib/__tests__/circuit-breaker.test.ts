import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import {
  checkAiBudgetCircuitBreaker,
  checkEndpointCircuitBreaker,
  recordEndpointAuthFailure,
  resetCircuitBreakersForTests,
} from "@/lib/security/circuit-breaker";
import {
  isSafeAlertWebhookUrl,
  resetAlertDedupeForTests,
} from "@/lib/security/alerting";

interface AuditRow {
  user_id: string | null;
  event_type: string;
  severity: string;
  source: string;
  metadata_json: Record<string, unknown>;
  created_at: string;
}

interface AiRow {
  user_id: string;
  prompt_tokens: number;
  output_tokens: number;
  estimated_cost_eur: number;
  created_at: string;
}

function createFakeSupabase(options?: {
  auditError?: boolean;
  aiError?: boolean;
  initialAudit?: AuditRow[];
  initialAi?: AiRow[];
  nowIso?: () => string;
}) {
  const auditRows: AuditRow[] = [...(options?.initialAudit ?? [])];
  const aiRows: AiRow[] = [...(options?.initialAi ?? [])];

  const client = {
    from(table: string) {
      if (table === "security_audit_logs") {
        return {
          async insert(payload: Omit<AuditRow, "created_at">) {
            auditRows.push({
              ...payload,
              created_at: options?.nowIso?.() ?? new Date().toISOString(),
            });
            return { error: null };
          },
          select() {
            const filters: {
              source?: string;
              eventTypes?: string[];
              gteIso?: string;
            } = {};
            const builder = {
              eq(col: string, val: string) {
                if (col === "source") filters.source = val;
                return builder;
              },
              in(col: string, vals: string[]) {
                if (col === "event_type") filters.eventTypes = vals;
                return builder;
              },
              gte(col: string, val: string) {
                if (col === "created_at") filters.gteIso = val;
                const rows = options?.auditError
                  ? null
                  : auditRows.filter((row) => {
                      if (filters.source && row.source !== filters.source) return false;
                      if (
                        filters.eventTypes &&
                        !filters.eventTypes.includes(row.event_type)
                      ) {
                        return false;
                      }
                      if (
                        filters.gteIso &&
                        new Date(row.created_at).getTime() <
                          new Date(filters.gteIso).getTime()
                      ) {
                        return false;
                      }
                      return true;
                    });
                return Promise.resolve({
                  data: rows,
                  error: options?.auditError
                    ? { code: "08006", message: "db down" }
                    : null,
                });
              },
            };
            return builder;
          },
        };
      }

      if (table === "ai_usage_logs") {
        return {
          select() {
            const filters: { userId?: string; gteIso?: string } = {};
            const builder = {
              eq(col: string, val: string) {
                if (col === "user_id") filters.userId = val;
                return builder;
              },
              gte(col: string, val: string) {
                if (col === "created_at") filters.gteIso = val;
                const rows = options?.aiError
                  ? null
                  : aiRows.filter((row) => {
                      if (filters.userId && row.user_id !== filters.userId) return false;
                      if (
                        filters.gteIso &&
                        new Date(row.created_at).getTime() <
                          new Date(filters.gteIso).getTime()
                      ) {
                        return false;
                      }
                      return true;
                    });
                return Promise.resolve({
                  data: rows,
                  error: options?.aiError
                    ? { code: "08006", message: "db down" }
                    : null,
                });
              },
            };
            return builder;
          },
        };
      }

      throw new Error(`Unexpected table: ${table}`);
    },
  };

  return {
    supabase: client as unknown as SupabaseClient<Database>,
    auditRows,
    aiRows,
  };
}

describe("Two-Tier Circuit Breakers & Exception-Only Alerting (Global §6 & §7 Category 4)", () => {
  beforeEach(() => {
    resetCircuitBreakersForTests();
    resetAlertDedupeForTests();
    delete process.env.SECURITY_ALERT_WEBHOOK_URL;
  });

  it("blocks unsafe SSRF alert webhook URLs and allows HTTPS public URLs", () => {
    expect(isSafeAlertWebhookUrl("https://hooks.slack.com/services/a/b/c")).toBe(true);
    expect(isSafeAlertWebhookUrl("http://hooks.slack.com/services/a/b/c")).toBe(false);
    expect(isSafeAlertWebhookUrl("https://localhost/alert")).toBe(false);
    expect(isSafeAlertWebhookUrl("https://127.0.0.1/alert")).toBe(false);
    expect(isSafeAlertWebhookUrl("https://169.254.169.254/latest/meta-data")).toBe(false);
    expect(isSafeAlertWebhookUrl("https://10.0.0.5/alert")).toBe(false);
    expect(isSafeAlertWebhookUrl("https://192.168.1.1/alert")).toBe(false);
    expect(isSafeAlertWebhookUrl("https://[::1]/alert")).toBe(false);
  });

  it("trips endpoint auto-lockout after >10 auth failures in 1h, deduplicates alerts, and resets after lockout", async () => {
    const baseMs = Date.UTC(2026, 11, 19, 8, 0, 0);
    let currentMs = baseMs;
    const { supabase, auditRows } = createFakeSupabase({
      nowIso: () => new Date(currentMs).toISOString(),
    });
    const alertSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    for (let i = 1; i <= 10; i++) {
      const res = await recordEndpointAuthFailure({
        supabase,
        source: "webhook:apple-health",
        nowMs: currentMs,
      });
      expect(res.tripped).toBe(false);
      expect(res.failureCount).toBe(i);
    }

    const beforeTrip = await checkEndpointCircuitBreaker({
      supabase,
      source: "webhook:apple-health",
      nowMs: currentMs,
    });
    expect(beforeTrip.allowed).toBe(true);
    expect(alertSpy).not.toHaveBeenCalled();

    // 11th failure trips the lockout
    const tripped = await recordEndpointAuthFailure({
      supabase,
      source: "webhook:apple-health",
      nowMs: currentMs,
    });
    expect(tripped.tripped).toBe(true);
    expect(tripped.failureCount).toBe(11);
    expect(auditRows.some((r) => r.event_type === "circuit_breaker_tripped")).toBe(true);
    expect(alertSpy).toHaveBeenCalledTimes(1);

    // Locked out while within 1h lockout window
    const locked = await checkEndpointCircuitBreaker({
      supabase,
      source: "webhook:apple-health",
      nowMs: currentMs + 30_000,
    });
    expect(locked.allowed).toBe(false);
    expect(locked.status).toBe(503);

    // Additional failure during cooldown does NOT spam alerts
    await recordEndpointAuthFailure({
      supabase,
      source: "webhook:apple-health",
      nowMs: currentMs + 60_000,
    });
    expect(alertSpy).toHaveBeenCalledTimes(1);

    // After >1h window has passed, circuit recovers automatically
    currentMs = baseMs + 60 * 60 * 1000 + 120_000;
    const recovered = await checkEndpointCircuitBreaker({
      supabase,
      source: "webhook:apple-health",
      nowMs: currentMs,
    });
    expect(recovered.allowed).toBe(true);
    expect(recovered.status).toBe(200);

    alertSpy.mockRestore();
  });

  it("fails closed (503) when endpoint audit store errors", async () => {
    const { supabase } = createFakeSupabase({ auditError: true });
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});

    const status = await checkEndpointCircuitBreaker({
      supabase,
      source: "cron:security-hygiene",
    });
    expect(status.allowed).toBe(false);
    expect(status.status).toBe(503);
    expect(status.reason).toBe("circuit_check_failed_closed");

    spy.mockRestore();
  });

  it("pauses AI routes (503 Service Paused) when EUR, daily token, or monthly token caps are exceeded", async () => {
    const now = new Date("2026-12-19T08:00:00Z");
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});

    // Under caps -> allowed
    const okCase = createFakeSupabase({
      initialAi: [
        {
          user_id: "u1",
          prompt_tokens: 1000,
          output_tokens: 500,
          estimated_cost_eur: 0.25,
          created_at: now.toISOString(),
        },
      ],
    });
    const okRes = await checkAiBudgetCircuitBreaker({
      supabase: okCase.supabase,
      userId: "u1",
      requestedMaxTokens: 2000,
      now,
    });
    expect(okRes.allowed).toBe(true);
    expect(okRes.status).toBe(200);

    // EUR cap reached (>= 4.50 EUR) -> paused 503
    const eurCase = createFakeSupabase({
      initialAi: [
        {
          user_id: "u1",
          prompt_tokens: 1000,
          output_tokens: 500,
          estimated_cost_eur: 4.5,
          created_at: now.toISOString(),
        },
      ],
    });
    const eurRes = await checkAiBudgetCircuitBreaker({
      supabase: eurCase.supabase,
      userId: "u1",
      now,
    });
    expect(eurRes.allowed).toBe(false);
    expect(eurRes.status).toBe(503);
    expect(eurRes.reason).toBe("ai_budget_exceeded");
    expect(
      eurCase.auditRows.some((r) => r.event_type === "circuit_breaker_tripped")
    ).toBe(true);

    // Daily token cap exceeded -> paused 503
    resetAlertDedupeForTests();
    const dailyCase = createFakeSupabase({
      initialAi: [
        {
          user_id: "u1",
          prompt_tokens: 140_000,
          output_tokens: 5_000,
          estimated_cost_eur: 0.5,
          created_at: now.toISOString(),
        },
      ],
    });
    const dailyRes = await checkAiBudgetCircuitBreaker({
      supabase: dailyCase.supabase,
      userId: "u1",
      requestedMaxTokens: 10_000,
      now,
    });
    expect(dailyRes.allowed).toBe(false);
    expect(dailyRes.status).toBe(503);

    // Monthly token cap exceeded -> paused 503
    resetAlertDedupeForTests();
    const monthlyCase = createFakeSupabase({
      initialAi: [
        {
          user_id: "u1",
          prompt_tokens: 1_495_000,
          output_tokens: 1_000,
          estimated_cost_eur: 1.0,
          created_at: "2026-12-02T10:00:00Z",
        },
      ],
    });
    const monthlyRes = await checkAiBudgetCircuitBreaker({
      supabase: monthlyCase.supabase,
      userId: "u1",
      requestedMaxTokens: 10_000,
      now,
    });
    expect(monthlyRes.allowed).toBe(false);
    expect(monthlyRes.status).toBe(503);

    // DB error -> fail closed 503
    const errCase = createFakeSupabase({ aiError: true });
    const errRes = await checkAiBudgetCircuitBreaker({
      supabase: errCase.supabase,
      userId: "u1",
      now,
    });
    expect(errRes.allowed).toBe(false);
    expect(errRes.status).toBe(503);
    expect(errRes.reason).toBe("ai_budget_check_failed_closed");

    spy.mockRestore();
  });
});
