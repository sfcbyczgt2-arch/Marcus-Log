// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { hashBearerTokenSha256 } from "@/lib/security/timing-safe";
import { resetCircuitBreakersForTests } from "@/lib/security/circuit-breaker";
import { resetAlertDedupeForTests } from "@/lib/security/alerting";
import { resetRateLimitStoreForTests } from "@/lib/security/rate-limit";
import { getBerlinDateIso } from "@/lib/utils";

const VALID_TOKEN = "ml_ah_test_token_1234567890_abcdefghijklmnopqrstuvwxyz";
const VALID_HASH = hashBearerTokenSha256(VALID_TOKEN);
const TEST_USER_ID = "11111111-1111-4111-8111-111111111111";

interface AuditRow {
  user_id: string | null;
  event_type: string;
  severity: string;
  source: string;
  metadata_json: Record<string, unknown>;
  created_at: string;
}

const state = {
  auditRows: [] as AuditRow[],
  metricsRows: [] as Array<Record<string, unknown>>,
  simulateDuplicate: false,
  integrationRows: [
    {
      user_id: TEST_USER_ID,
      provider: "apple_health_webhook",
      status: "connected",
      encrypted_payload: JSON.stringify({
        sha256: VALID_HASH,
        prefix: VALID_TOKEN.slice(0, 10),
      }),
    },
  ],
};

const mockAdmin = {
  from(table: string) {
    if (table === "security_audit_logs") {
      return {
        async insert(payload: Omit<AuditRow, "created_at">) {
          state.auditRows.push({
            ...payload,
            created_at: new Date().toISOString(),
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
              const rows = state.auditRows.filter((row) => {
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
              return Promise.resolve({ data: rows, error: null });
            },
          };
          return builder;
        },
      };
    }

    if (table === "encrypted_integrations") {
      return {
        select() {
          const builder = {
            eq() {
              return builder;
            },
            then(resolve: (val: unknown) => unknown) {
              return Promise.resolve({
                data: state.integrationRows,
                error: null,
              }).then(resolve);
            },
          };
          return builder;
        },
        update() {
          const builder = {
            eq() {
              return builder;
            },
            then(resolve: (val: unknown) => unknown) {
              return Promise.resolve({ error: null }).then(resolve);
            },
          };
          return builder;
        },
      };
    }

    if (table === "daily_metrics") {
      return {
        async insert(payload: Record<string, unknown>) {
          if (state.simulateDuplicate) {
            return { error: { code: "23505", message: "duplicate key" } };
          }
          state.metricsRows.push(payload);
          return { error: null };
        },
      };
    }

    throw new Error(`Unexpected table: ${table}`);
  },
};

vi.mock("@/lib/supabase/admin", () => ({
  createIsolatedAdminClient: vi.fn(() => mockAdmin),
}));

import { POST } from "@/app/api/webhooks/apple-health/route";

function makeRequest(body: string, headers: Record<string, string> = {}) {
  return new NextRequest("http://localhost:3000/api/webhooks/apple-health", {
    method: "POST",
    body,
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
  });
}

describe("Apple Health Webhook (4-Category Negative DoD + Insert-Only)", () => {
  beforeEach(() => {
    resetCircuitBreakersForTests();
    resetAlertDedupeForTests();
    resetRateLimitStoreForTests();
    state.auditRows = [];
    state.metricsRows = [];
    state.simulateDuplicate = false;
  });

  it("Category 1: rejects unauthenticated and invalid bearer tokens with 401", async () => {
    const missing = await POST(makeRequest(JSON.stringify({ weight_kg: 80.5 })));
    expect(missing.status).toBe(401);

    const wrong = await POST(
      makeRequest(JSON.stringify({ weight_kg: 80.5 }), {
        Authorization: "Bearer wrong_token_value",
      })
    );
    expect(wrong.status).toBe(401);
  });

  it("Category 2/3: rejects oversized (>4KB), unknown-key, and unphysiological payloads", async () => {
    const oversized = JSON.stringify({
      weight_kg: 80.5,
      pad: "x".repeat(4200),
    });
    const r413 = await POST(
      makeRequest(oversized, { Authorization: `Bearer ${VALID_TOKEN}` })
    );
    expect(r413.status).toBe(413);

    const unknownKey = await POST(
      makeRequest(JSON.stringify({ weight_kg: 80.5, user_id: "evil" }), {
        Authorization: `Bearer ${VALID_TOKEN}`,
      })
    );
    expect(unknownKey.status).toBe(400);

    const unphysiological = await POST(
      makeRequest(JSON.stringify({ weight_kg: 500 }), {
        Authorization: `Bearer ${VALID_TOKEN}`,
      })
    );
    expect(unphysiological.status).toBe(400);
  });

  it("accepts valid payload with 201 (insert-only) and returns 409 on duplicate date", async () => {
    const today = getBerlinDateIso(new Date());
    const okRes = await POST(
      makeRequest(
        JSON.stringify({
          date: today,
          weight_kg: 80.4,
          body_fat_pct: 17.5,
          muscle_mass_kg: 66.5,
        }),
        { Authorization: `Bearer ${VALID_TOKEN}` }
      )
    );
    expect(okRes.status).toBe(201);
    expect(state.metricsRows).toHaveLength(1);
    expect(state.metricsRows[0].source).toBe("apple_health_webhook");

    state.simulateDuplicate = true;
    const dupRes = await POST(
      makeRequest(JSON.stringify({ date: today, weight_kg: 80.3 }), {
        Authorization: `Bearer ${VALID_TOKEN}`,
      })
    );
    expect(dupRes.status).toBe(409);
  });

  it("Category 4: trips circuit breaker after >10 auth failures and returns 503 even with valid token", async () => {
    for (let i = 0; i < 11; i++) {
      await POST(
        makeRequest(JSON.stringify({ weight_kg: 80.5 }), {
          Authorization: "Bearer bad_token_" + i,
        })
      );
    }

    const lockedRes = await POST(
      makeRequest(JSON.stringify({ weight_kg: 80.5 }), {
        Authorization: `Bearer ${VALID_TOKEN}`,
      })
    );
    expect(lockedRes.status).toBe(503);
    expect(lockedRes.headers.get("Retry-After")).toBeTruthy();
  });
});
