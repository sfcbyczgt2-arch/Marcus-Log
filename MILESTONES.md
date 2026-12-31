# Marcus Log — Überarbeiteter Projektpfad (Zero-Trust & Zero-Touch SecOps)

Verbindliche Grundlage dieses Plans sind:
- [`SPEC.md`](./SPEC.md) (fachliche & technische Spezifikation)
- [`SECURITY_GLOBAL.md`](./SECURITY_GLOBAL.md) (`Global Zero-Trust Security Architecture & Autonomous SecOps Guardrails`)
- [`SECURITY.md`](./SECURITY.md) (`Security & Zero-Trust Rules – Marcus Log`, **Risikostufe B+**)

Für **jede neue Vertrauensgrenze** ab M2 gilt verbindlich die **4-stufige Definition of Done (Global §7 / Marcus Log §8)**:
1. Unauthentifizierter Zugriff → abgewiesen (`401` / Redirect auf `/login`)
2. Authentifizierter Zugriff ohne Berechtigung / fremde Identität → abgewiesen (`403` / `0` Zeilen)
3. Ungültiger, manipulierter, unbekannter (`unrecognized_keys`) oder übergroßer Input → sauber abgefangen
4. Ausgelöster Circuit Breaker / Anomalie-Szenario → sicherer Fail-Closed-Zustand (`503`)

---

## Abgeschlossene Meilensteine

### Meilenstein 1 — Fundament, 16 Tabellen + RLS, Seed-Daten & Multi-Device UI-Shell *(PR #1)*
- Next.js 16 + Tailwind v4 + shadcn/ui + PWA-Manifest & statischer Service Worker (ohne API-/Daten-Cache)
- 16 Tabellen mit RLS + `WITH CHECK`, private Storage-Buckets, Seed-Daten (Nordstern, Übungskatalog, 8 Rezepte)
- Passkey-/TOTP-Login + Single-User-Allowlist + Security Headers

### Meilenstein 1.5 — Zero-Trust Hardening, Audit-Log, DTOs & CI/RLS-Gate *(PR #2)*
- `SECURITY_GLOBAL.md` + `SECURITY.md` verankert, Migration 4 (`security_audit_logs` + 5 MB / 10 MB Bucket-Limits)
- Pflicht-AAD (`buildAad`), Error-Sanitizer, Rate-Limiter, `timingSafeEqual`, Same-Origin-CORS
- Fail-Closed-Proxy (`getUser()`), globaler Logout (`scope=global`), `.strict()`-Zod-Schemas (`z.number().finite()`), `poweredByHeader: false`
- Explizite RSC-DTOs (`0` Wildcard-Selects), `force-dynamic` auf allen 6 geschützten Routen
- `.github/workflows/ci.yml` (`npm ci`, Static-Gate, TypeScript, ESLint, Vitest, `npm audit`, Build, CodeQL) + PGlite-RLS-Tests

### Meilenstein 1.6 — Autonomer Sicherheitsbetrieb (Zero-Touch SecOps & Circuit Breaker) *(PR #3)*
- **SQL-Migration 5:** `20261219000005_autonomous_secops.sql` (`circuit_breaker_tripped` & `hygiene_cleanup_executed` Event-Typen + `purge_expired_security_audit_logs` mit hartem `>= 30 Tage`-Floor, nur für `service_role`)
- **Two-Tier Circuit Breaker (`src/lib/security/circuit-breaker.ts`):**
  - Webhook-/Cron-Auth-Auto-Lockout (`> 10` Fehlversuche in `1 Std.` → `503`, Audit-Log & Exception-Only-Alert)
  - KI-Budget-Circuit-Breaker (`4,50 €/5,00 €` Cap, `150.000` Tages-Tokens, `1.500.000` Monats-Tokens → `503 Service Paused`, Rest-App läuft weiter)
- **Exception-Only Alerting (`src/lib/security/alerting.ts`):** Deduplizierte kritische Alerts (1h-Cooldown) + SSRF-geprüfter optionaler Webhook
- **Selbstreinigender Hygiene-Cron (`GET /api/cron/security-hygiene` + `vercel.json`):** `verifyCronRequest` (`timingSafeEqual` + Circuit Breaker), löscht verwaiste Roh-Uploads `> 24 Std.` und bereinigt alte Audit-Logs (`>= 30 Tage`)
- **Renovate Auto-Patching (`renovate.json`):** 3 Tage `minimumReleaseAge` für reguläre Updates, sofortiger Rollout für CVEs, Auto-Merge nur bei grüner CI
- **Wöchentliches Security-Audit & Live-Smoke-Test (`.github/workflows/security-audit.yml` + `scripts/live-security-smoke-test.mjs`):** `npm audit`, CodeQL, Live-Header-/Auth-Smoke-Test & Exception-Only GitHub Issue Alerting
- **4-stufige Negativ-Tests** für Migration 5, Circuit Breaker, Cron-Hygiene & Smoke-Verifier

---

### Meilenstein 2 — Datenbrücken, Maschinen-Identitäten & Outdoor-Engine (`Heute` & `Plan`) *(PR #4)*
- **SSRF-Schutz & Read-Only-Kalender (`src/lib/security/ssrf.ts`, `src/lib/calendar/ics-parser.ts`, `src/lib/calendar/free-busy.ts`):** HTTPS-/Allowlist-Check, IPv4/IPv6/DNS-Rebinding-Schutz (`redirect: "error"`, 1 MB Limit), striktes Free/Busy-Parsing (keine Termintitel/Teilnehmer), Google Calendar OAuth PKCE S256
- **Outdoor-Engine (`src/lib/outdoor/scoring.ts`, `src/lib/outdoor/service.ts`):** Exakte SPEC §3.3 Formel (Licht-KO, Regen, Wind, Temp, Traffic), Open-Meteo (15-Min.-Cache), TomTom-Traffic-Fallback, 20:00-Uhr-Schlafschutz
- **Intervals.icu-Sync & Cron (`src/lib/integrations/intervals-icu.ts`, `GET /api/cron/daily-sync` + `vercel.json`):** `verifyCronRequest()`, Workouts (inkl. Warm-up-Watt Min 1–10 `< 95 W`), Wellness-Sync ohne Überschreiben der Withings-Körperwerte
- **Insert-Only Apple-Health-Webhook (`POST /api/webhooks/apple-health`):** SHA-256-Hash-Token (`timingSafeEqual`), Circuit Breaker (`503` Auto-Lockout), max. `4 KB` (`413`), `.strict()` Zod-Schema (`400`), Rate Limit `10/Std.` (`429`), rein `INSERT` (`201`/`409`)
- **UI & Alltag (`Einstellungen`, `Heute`, `Plan`):** Interaktives `IntegrationsPanel` + GPS-Standort-Button, adaptiver `Heute`-Modus (Morning/Afternoon/Evening), Team-Funk-Synthese (gecached), 10s-Quick-Log, 1-Klick-Mahlzeiten-Presets, Live-7-Tage-Rennrad-Radar
- **4-stufige Negativ-Tests** für SSRF/ICS, Outdoor-Scoring, Apple-Health-Webhook (`401`/`400`/`413`/`409`/`503`) & Intervals/Heute-Grenzen

### Meilenstein 3 — `Küche` (Ernährung, sichere Datei-Uploads & Google-Notizen) *(PR #6)*
- **Gemini Security Gateway (`src/lib/ai/gemini-gateway.ts`):** Fest codierte Gemini-Endpunkte (`gemini-2.5-flash` / `gemini-2.5-pro`), `x-goog-api-key`-Header, Prompt-Injection-Delimiter (`<untrusted_data>` inkl. Tag-Neutralisierung), Per-User Rate Limit, **`checkAiBudgetCircuitBreaker()`** (`503 Service Paused`, Rest-App läuft weiter), strikte Zod-`.strict()`-Validierung und serverseitiges Append-Only-Logging (`ai_usage_logs`).
- **Upload-Sicherheit (`src/lib/security/upload.ts`):** Serverseitige Magic-Bytes-Prüfung (nur echtes JPEG/PNG/PDF), harte Limits (`<= 5 MB` Foto / `<= 10 MB` PDF), zufällige UUID-Pfade (`<userId>/<category>/<uuid>.<ext>`), Signed-URL-Cap (`<= 60 Sek.`) und **sofortiges Löschen** verarbeiteter Rohdateien im `finally`-Block.
- **Fachliches Modul (`Küche & Einkauf`):**
  - **Kantinen-Berater (`CanteenAdvisorView`):** Wochen-PDF/Foto (`Strg+V`)/Text-Analyse, Makro-Schätzung + Konfidenz, Tages-Gewinner, Salatbar-Tipp, Makro-Fallen, Live-Abend-Proteinlücke und 1-Klick-Übernahme in `meal_logs`.
  - **Ad-hoc-Rezeptgenerator (`AdhocRecipeView`):** Freitext, Kontext-Chips, Portionsmodus, optionales Kühlschrank-Foto und „Als Favorit speichern“.
  - **Wochen-Ernährungsplan (`MealPlanView`):** KI-7-Tage-Plan gekoppelt an Trainings-/Alltagsmodi und Kalorien-/Protein-Korridore inkl. Budget-Anzeige.
  - **Favoriten & Edeka-Matkovic-Einkaufsliste (`RecipeFavoritesView`, `ShoppingListCard`):** Portions-Skalierer (`1x`, `2x Meal-Prep`, `Familie 2+2`, `Gäste 4×`), automatisches Zusammenfassen doppelter Zutaten, Sortierung nach Edeka-Laufweg und **1-Klick-Transfer zu Google Notizen** (PC Clipboard ohne Aufzählungszeichen + Direct-Open; Mobile Web Share API).
- **4-stufige Negativ-Tests:** `upload-security.test.ts`, `gemini-gateway.test.ts`, `kitchen-logic.test.ts` & `kitchen-actions-auth.test.ts` (Unauth, `USER_B`, gefälschte Magic Bytes, Unknown-Keys, AI-Budget-Circuit-Breaker `503`).
- **Dependency-Security:** `npm audit fix` (0 Vulnerabilities inkl. Behebung der neuen `ws`-High-Advisories).

### Meilenstein 4 — 3er-Beratergremium, Papier-OCR & 1-Seiten-DIN-A4-PDF (`Review & Coach`) *(PR #7)*
- **QR-Brücke & XSS-Sanitizer (`src/lib/coach/qr.ts`, `src/lib/coach/sanitize.ts`):** Strenges `.strict()`-QR-Schema (`v:1`, `week_id`, UUID `plan_id`, `sprint`), serverseitiger PNG-QR-Code (`22×22 mm`), IDOR-Prüfung gegen `user.id`, Neutralisierung von `<script>`, HTML-Tags und `javascript:`/`data:`-Links in KI-Ausgaben.
- **1-Seiten-DIN-A4-PDF (`src/app/(app)/plan/print/page.tsx`):** Exaktes `SPEC.md` §5.6-Layout (2-spaltiger Kopf + QR, Teil 1: 5-Spalten Mo–So-Tabelle mit RPE-Boxen & Schreibzeilen, Teil 2: 5-Zeilen-Sonntags-Review, 1-Zeilen-Footer) inkl. aktivem Druck-Button auf `/plan`.
- **Papier-OCR & 3er-Beratergremium (`src/app/(app)/review/actions.ts`, `ReviewWorkspace.tsx`):**
  - Magic-Bytes-geprüfter Scan-Upload (`JPEG/PNG ≤ 5 MB`) mit sofortigem Löschen des Rohfotos im `finally`-Block.
  - Side-by-Side-Prüfansicht mit Hervorhebung unsicherer Felder (`low`/`medium` Confidence).
  - 4-Schritte-Gremium (Mark Lauren, Tadej Pogačar, Dr. Tobias Weigl inkl. deterministischem Medizinischem Veto bei Infekt/Restsymptomen) + Nachfrage-Chat + 1-Klick-Aktivierung in `weekly_plans`/`planned_sessions`.
- **4-stufige Negativ-Tests:** `coach-qr-and-sanitize.test.ts` & `coach-actions-auth.test.ts` (Unauth, `USER_B`, IDOR auf fremde `plan_id`, gefälschte Magic Bytes, Unknown-Keys, XSS/`javascript:`-Neutralisierung).

### Meilenstein 5 — Nordstern-Trends, Produktions-Abnahme & Runbook *(PR #8)*
- **Trends & Journal-Archiv (`src/app/(app)/trends/page.tsx`, `TrendsDashboard.tsx`, `TrendLineChart.tsx`):** Reine SVG-Verlaufsdiagramme ohne neue npm-Abhängigkeiten (`4W` / `12W` / `6M` / `Gesamt`), gleitende Durchschnitte für Gewicht, FFM-Schutzlinie, KFA, Schlafdauer, Ruhepuls und wöchentliche TSS sowie chronologisches Journal-Archiv aller `weekly_plans` (inkl. Veto-Badge).
- **Statistik-Logik (`src/lib/trends/metrics.ts`):** Trailing Moving Average, Range-Filter, wöchentliche TSS- & Watt/Puls-Effizienz-Aggregation inkl. Unit-Tests (`trends-metrics.test.ts`).
- **Betriebs- & Sicherheits-Runbook (`SETUP.md`):** Vollständige Checkliste für Vercel-Env-Vars, Supabase RLS/Auth/Storage, Branch Protection, Key-Rotation, Backup/Restore-Test, `PRODUCTION_URL`-Smoke-Test und finale E2E-Abnahme.

---

Alle geplanten Meilensteine (**M1, M1.5, M1.6, M2, M3, M4, M5**) sind abgeschlossen.
