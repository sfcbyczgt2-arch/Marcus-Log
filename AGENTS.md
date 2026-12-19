<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Mandatory Zero-Trust Security Rules (`SECURITY_GLOBAL.md` + `SECURITY.md`)

Before planning or writing any code, migrations, Server Actions, API routes, or tests, read **both** [`SECURITY_GLOBAL.md`](./SECURITY_GLOBAL.md) (global invariants + Zero-Touch SecOps) and [`SECURITY.md`](./SECURITY.md) (Marcus Log, Risikostufe B+) in full and enforce every rule:
- **Threat-Modeling-Pflicht (Global §1):** Identify 2–3 concrete attack vectors before writing code at any new trust boundary (Auth, DB, external APIs, Uploads, Webhooks, AI/Agent tools).
- **Kein stilles Abschwächen (Global §1):** Never silently weaken a security invariant when it collides with usability or framework behavior — state the conflict explicitly and ask the user for a decision.
- **Fail-Closed & Striktes Schema-Gate (Global §1, §4):** Fail closed on missing/ambiguous auth or config; reject unknown fields (`.strict()`), enforce strict runtime types (no loose `z.coerce.number()`), length caps, and physiological bounds.
- **App-Specific B+ Rules (`SECURITY.md` §1–§8):** Auth on line 1 (`await requireAuthorizedUser()` / `requireAuthorizedApiUser()`, `supabase.auth.getUser()`, never `getSession()`), RLS + explicit `WITH CHECK` on every table and storage bucket, Service-Role isolation (Cron/Webhook only), AES-256-GCM with mandatory non-empty `aad`, explicit RSC DTOs (zero wildcard selects), sanitized errors, append-only `public.security_audit_logs`, and strict Dev/Prod DB separation.
- **Zero-Touch SecOps & Circuit Breakers (Global §6, `SECURITY.md` §7):** Renovate (`minimumReleaseAge: "3 days"`, immediate CVE rollout, CI-gated auto-merge), weekly scheduled scans + live security smoke-test, Webhook/Cron Auth Auto-Lockout Circuit Breaker (`> 10` failures/1h → `503`), AI Budget Circuit Breaker (`503 Service Paused`), Daily Hygiene Cron (`> 24h` raw uploads & audit retention `>= 30d`), and Exception-Only Alerting.
- **Definition of Done — 4-Category Negative Tests (Global §7, `SECURITY.md` §8):** Automated negative tests for (1) unauthenticated access, (2) unauthorized/cross-user identity (`0` rows / `403`), (3) invalid, manipulated, unknown-field, or oversized inputs, and (4) triggered Circuit Breaker / anomaly scenario → Fail-Closed (`503`).

