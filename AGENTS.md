<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Mandatory Zero-Trust Security Rules (`SECURITY.md`)

Before planning or writing any code, migrations, Server Actions, API routes, or tests, read [`SECURITY.md`](./SECURITY.md) in full and enforce every rule:
- **Auth First (§1):** Every Server Action (`"use server"`) and protected `/api/*` route must call `await requireAuthorizedUser()` / `await requireAuthorizedApiUser()` as its **very first line** (before input parsing), using `supabase.auth.getUser()` (never `getSession()`).
- **DB & Service-Role Isolation (§2, §7):** RLS with explicit `WITH CHECK` is mandatory on every table and storage bucket. Never use `SUPABASE_SERVICE_ROLE_KEY` / `SUPABASE_SECRET_KEY` in regular app flows (isolated Cron/Webhook background jobs only). Never run migrations or destructive SQL directly from an agent session against the production database.
- **Crypto & DTOs (§3):** `encryptSecret` / `decryptSecret` require a non-empty `aad` (`user_id:table:column`). Never use `.select("*")` in Server Components or serialize raw DB rows into Client Components; project explicit columns into minimal DTOs.
- **Safe Errors & Audit Log (§7):** Never return raw Postgres/Supabase `error.message` or stack traces to clients. Log the 4 security events into `public.security_audit_logs`.

