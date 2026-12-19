import { describe, expect, it } from "vitest";
import {
  evaluateProtectedEndpointStatus,
  evaluateSecurityHeaders,
} from "@/lib/security/smoke-verifier";

const VALID_HEADERS = {
  "content-security-policy":
    "default-src 'self'; script-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'",
  "strict-transport-security": "max-age=63072000; includeSubDomains; preload",
  "x-frame-options": "DENY",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
};

describe("Live security smoke-test verifier", () => {
  it("passes on hardened production headers", () => {
    expect(evaluateSecurityHeaders(VALID_HEADERS)).toEqual({
      ok: true,
      failures: [],
    });
  });

  it("rejects unsafe-eval, missing HSTS, wrong X-Frame-Options, or exposed X-Powered-By", () => {
    const res = evaluateSecurityHeaders({
      ...VALID_HEADERS,
      "content-security-policy":
        "default-src 'self' 'unsafe-eval'; frame-ancestors 'none'; object-src 'none'",
      "strict-transport-security": "",
      "x-frame-options": "SAMEORIGIN",
      "x-powered-by": "Next.js",
    });
    expect(res.ok).toBe(false);
    expect(res.failures.length).toBeGreaterThanOrEqual(4);
  });

  it("validates fail-closed unauthenticated endpoint statuses", () => {
    expect(evaluateProtectedEndpointStatus("/api/cron/security-hygiene", 401).ok).toBe(true);
    expect(evaluateProtectedEndpointStatus("/api/cron/security-hygiene", 503).ok).toBe(true);
    expect(evaluateProtectedEndpointStatus("/api/anything", 403).ok).toBe(true);
    expect(evaluateProtectedEndpointStatus("/api/anything", 200).ok).toBe(false);

    expect(evaluateProtectedEndpointStatus("/heute", 307, "/login").ok).toBe(true);
    expect(evaluateProtectedEndpointStatus("/heute", 200, null).ok).toBe(false);
    expect(evaluateProtectedEndpointStatus("/heute", 307, "/other").ok).toBe(false);
  });
});
