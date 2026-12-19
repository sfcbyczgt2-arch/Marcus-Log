#!/usr/bin/env node
/**
 * Live Security Smoke-Test (SECURITY.md §7)
 * Verifies production security headers, absence of X-Powered-By,
 * and fail-closed unauthenticated responses on protected API & page routes.
 *
 * Usage: node scripts/live-security-smoke-test.mjs <BASE_URL>
 */

const rawBase = (process.argv[2] ?? process.env.PRODUCTION_URL ?? "").trim();
if (!rawBase) {
  console.error("Usage: node scripts/live-security-smoke-test.mjs <BASE_URL>");
  process.exit(1);
}

const baseUrl = rawBase.replace(/\/+$/, "");

function checkHeaders(headers) {
  const failures = [];
  const csp = headers.get("content-security-policy");
  if (!csp) {
    failures.push("Missing Content-Security-Policy");
  } else {
    const lower = csp.toLowerCase();
    if (lower.includes("unsafe-eval")) failures.push("CSP contains unsafe-eval");
    if (!lower.includes("frame-ancestors 'none'"))
      failures.push("CSP missing frame-ancestors 'none'");
    if (!lower.includes("object-src 'none'"))
      failures.push("CSP missing object-src 'none'");
  }

  const hsts = headers.get("strict-transport-security");
  if (!hsts || !hsts.toLowerCase().includes("max-age=")) {
    failures.push("Missing or invalid Strict-Transport-Security");
  }

  if ((headers.get("x-frame-options") ?? "").toUpperCase() !== "DENY") {
    failures.push(`Expected X-Frame-Options: DENY, got "${headers.get("x-frame-options") ?? ""}"`);
  }

  if ((headers.get("x-content-type-options") ?? "").toLowerCase() !== "nosniff") {
    failures.push(
      `Expected X-Content-Type-Options: nosniff, got "${headers.get("x-content-type-options") ?? ""}"`
    );
  }

  if (
    (headers.get("referrer-policy") ?? "").toLowerCase() !==
    "strict-origin-when-cross-origin"
  ) {
    failures.push(
      `Expected Referrer-Policy: strict-origin-when-cross-origin, got "${headers.get("referrer-policy") ?? ""}"`
    );
  }

  if (headers.get("x-powered-by")) {
    failures.push(`X-Powered-By must be absent, got "${headers.get("x-powered-by")}"`);
  }

  return failures;
}

async function run() {
  const failures = [];

  // 1. Security Headers on /login
  const loginRes = await fetch(`${baseUrl}/login`, {
    redirect: "manual",
    signal: AbortSignal.timeout(10000),
  });
  for (const f of checkHeaders(loginRes.headers)) {
    failures.push(`/login: ${f}`);
  }
  console.log(`CHECK /login -> status ${loginRes.status}`);

  // 2. Unauthenticated protected page /heute must redirect to /login
  const heuteRes = await fetch(`${baseUrl}/heute`, {
    redirect: "manual",
    signal: AbortSignal.timeout(10000),
  });
  const heuteLoc = heuteRes.headers.get("location") ?? "";
  if (!(heuteRes.status >= 300 && heuteRes.status < 400 && heuteLoc.includes("/login"))) {
    failures.push(`/heute expected 3xx redirect to /login, got ${heuteRes.status} (${heuteLoc})`);
  }
  console.log(`CHECK /heute -> status ${heuteRes.status} location=${heuteLoc}`);

  // 3. Unauthenticated machine cron route must fail closed (401/403/503)
  const cronRes = await fetch(`${baseUrl}/api/cron/security-hygiene`, {
    redirect: "manual",
    signal: AbortSignal.timeout(10000),
  });
  if (![401, 403, 503].includes(cronRes.status)) {
    failures.push(`/api/cron/security-hygiene expected 401/403/503, got ${cronRes.status}`);
  }
  console.log(`CHECK /api/cron/security-hygiene -> status ${cronRes.status}`);

  // 4. Unauthenticated unknown API route must fail closed (401/403/503)
  const apiRes = await fetch(`${baseUrl}/api/unauthorized-probe`, {
    redirect: "manual",
    signal: AbortSignal.timeout(10000),
  });
  if (![401, 403, 503].includes(apiRes.status)) {
    failures.push(`/api/unauthorized-probe expected 401/403/503, got ${apiRes.status}`);
  }
  console.log(`CHECK /api/unauthorized-probe -> status ${apiRes.status}`);

  if (failures.length > 0) {
    console.error("LIVE SECURITY SMOKE TEST FAILED:");
    for (const err of failures) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  console.log("LIVE SECURITY SMOKE TEST PASSED.");
}

run().catch((err) => {
  console.error("LIVE SECURITY SMOKE TEST ERROR:", err instanceof Error ? err.message : err);
  process.exit(1);
});
