// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { resetCircuitBreakersForTests } from "@/lib/security/circuit-breaker";
import { resetAlertDedupeForTests } from "@/lib/security/alerting";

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
  removedByBucket: new Map<string, string[]>(),
  rpcCalls: [] as Array<{ fn: string; args: Record<string, unknown> }>,
  bucketFiles: new Map<
    string,
    Array<{ name: string; id: string | null; created_at?: string; updated_at?: string }>
  >(),
};

const mockAdmin = {
  from(table: string) {
    if (table !== "security_audit_logs") {
      throw new Error(`Unexpected table: ${table}`);
    }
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
  },
  storage: {
    from(bucket: string) {
      return {
        async list(prefix: string) {
          const key = `${bucket}:${prefix}`;
          return { data: state.bucketFiles.get(key) ?? [], error: null };
        },
        async remove(paths: string[]) {
          state.removedByBucket.set(bucket, paths);
          return { data: paths, error: null };
        },
      };
    },
  },
  async rpc(fn: string, args: Record<string, unknown>) {
    state.rpcCalls.push({ fn, args });
    return { data: 3, error: null };
  },
};

vi.mock("@/lib/supabase/admin", () => ({
  createIsolatedAdminClient: vi.fn(() => mockAdmin),
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(() => ({
    auth: {
      getUser: vi.fn(async () => ({ data: { user: null }, error: null })),
    },
  })),
}));

describe("Security Hygiene Cron & Machine-Auth Proxy", () => {
  beforeEach(() => {
    resetCircuitBreakersForTests();
    resetAlertDedupeForTests();
    state.auditRows = [];
    state.removedByBucket.clear();
    state.rpcCalls = [];
    state.bucketFiles.clear();

    process.env.CRON_SECRET = "super-strong-cron-secret-value";
    process.env.AUDIT_LOG_RETENTION_DAYS = "90";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";
  });

  it("lets machine-auth routes pass through proxy with Cache-Control: no-store", async () => {
    const { proxy } = await import("@/proxy");

    const res = await proxy(
      new NextRequest("http://localhost:3000/api/cron/security-hygiene")
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("location")).toBeNull();
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("fails closed (503) when CRON_SECRET is missing", async () => {
    delete process.env.CRON_SECRET;
    const { GET } = await import("@/app/api/cron/security-hygiene/route");

    const res = await GET(
      new NextRequest("http://localhost:3000/api/cron/security-hygiene")
    );
    expect(res.status).toBe(503);
  });

  it("rejects unauthenticated and wrong bearer tokens (401), then locks out (503) even for valid token after >10 failures", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { GET } = await import("@/app/api/cron/security-hygiene/route");

    // 1. Missing header -> 401
    const unauthRes = await GET(
      new NextRequest("http://localhost:3000/api/cron/security-hygiene")
    );
    expect(unauthRes.status).toBe(401);

    // 2..10 Wrong token -> 401
    for (let i = 2; i <= 10; i++) {
      const badRes = await GET(
        new NextRequest("http://localhost:3000/api/cron/security-hygiene", {
          headers: { authorization: "Bearer wrong-token" },
        })
      );
      expect(badRes.status).toBe(401);
    }

    // 11th failure trips circuit breaker -> 503
    const tripRes = await GET(
      new NextRequest("http://localhost:3000/api/cron/security-hygiene", {
        headers: { authorization: "Bearer wrong-token" },
      })
    );
    expect(tripRes.status).toBe(503);
    expect(tripRes.headers.get("retry-after")).toBeTruthy();

    // 12th request with VALID secret is still locked out -> 503 Fail-Closed
    const lockedValidRes = await GET(
      new NextRequest("http://localhost:3000/api/cron/security-hygiene", {
        headers: { authorization: `Bearer ${process.env.CRON_SECRET}` },
      })
    );
    expect(lockedValidRes.status).toBe(503);
    expect(state.rpcCalls).toHaveLength(0);

    spy.mockRestore();
  });

  it("removes >24h orphaned uploads, keeps fresh files, purges expired audit logs (>=30d), and logs hygiene event", async () => {
    const oldIso = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
    const freshIso = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();

    state.bucketFiles.set("paper-scans:", [{ name: "user-1", id: null }]);
    state.bucketFiles.set("paper-scans:user-1", [
      { name: "old-scan.jpg", id: "f1", created_at: oldIso },
      { name: "fresh-scan.jpg", id: "f2", created_at: freshIso },
    ]);
    state.bucketFiles.set("canteen-uploads:", [
      { name: "old-root.pdf", id: "f3", created_at: oldIso },
    ]);

    process.env.AUDIT_LOG_RETENTION_DAYS = "5"; // below 30d floor -> clamped to 90

    const { GET } = await import("@/app/api/cron/security-hygiene/route");
    const res = await GET(
      new NextRequest("http://localhost:3000/api/cron/security-hygiene", {
        headers: { authorization: `Bearer ${process.env.CRON_SECRET}` },
      })
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ ok: true, deletedUploads: 2, purgedAuditLogs: 3 });

    expect(state.removedByBucket.get("paper-scans")).toEqual([
      "user-1/old-scan.jpg",
    ]);
    expect(state.removedByBucket.get("canteen-uploads")).toEqual([
      "old-root.pdf",
    ]);

    expect(state.rpcCalls).toEqual([
      {
        fn: "purge_expired_security_audit_logs",
        args: { p_retention_days: 90 },
      },
    ]);
    expect(
      state.auditRows.some((r) => r.event_type === "hygiene_cleanup_executed")
    ).toBe(true);
  });
});
