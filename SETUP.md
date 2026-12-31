# Marcus Log — Setup, Betrieb & Sicherheits-Runbook (`SETUP.md`)

Verbindliche Referenz für den sicheren Produktivbetrieb (Risikostufe B+). Ergänzt [`SPEC.md`](./SPEC.md), [`SECURITY.md`](./SECURITY.md) und [`MILESTONES.md`](./MILESTONES.md).

---

## 1. Environment Variables (Vercel → Settings → Environment Variables)

> **Wichtig:** Secrets dürfen **niemals** mit `NEXT_PUBLIC_` beginnen und niemals in Git committet werden.

### Pflicht (App-Betrieb & Auth)
| Variable | Beschreibung | Scope |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Projekt-URL aus Supabase → Settings → API | Production & Preview |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public Anon / Publishable Key | Production & Preview |
| `NEXT_PUBLIC_APP_URL` | Produktive HTTPS-URL (z. B. `https://marcus-log.vercel.app`) | Production |
| `ALLOWED_USER_EMAIL` | Exakte E-Mail für Single-User-Allowlist | Production & Preview |
| `ALLOWED_USER_ID` *(optional)* | Supabase Auth User UUID (zusätzliche Härtung) | Production |
| `SUPABASE_SECRET_KEY` | Service Role / Secret Key (nur für isolierte Cron/Webhook/AI-Usage-Log-Jobs) | Production |
| `ENCRYPTION_MASTER_KEY` | 32-Byte-Hex/Base64-Key für AES-256-GCM (`encrypted_integrations`) | Production |
| `CRON_SECRET` | Zufälliger Bearer-Secret (mind. 32 Zeichen) für Vercel Cron-Jobs | Production |

### Fachliche Integrationen (nach Bedarf)
| Variable | Beschreibung |
| :--- | :--- |
| `GEMINI_API_KEY` | Server-Key für Google Gemini API (Kantinen-Berater, Rezepte, OCR, 3er-Gremium) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | OAuth 2.0 (Read-Only `calendar.readonly`), Redirect: `<APP_URL>/api/integrations/google-calendar/callback` |
| `TOMTOM_API_KEY` *(optional)* | TomTom Traffic Flow API für Echtzeit-Verkehrsfaktor (Fallback `1.0`) |
| `SECURITY_ALERT_WEBHOOK_URL` *(optional)* | SSRF-geprüfter HTTPS-Webhook für Exception-Only Alerts |
| `AI_MONTHLY_BUDGET_CAP_EUR` *(optional)* | Default `4.50` (hart gedeckelt bei `5.00 €`/Monat) |

---

## 2. Supabase Checkliste (Datenbank, RLS & Auth)

1. **Migrationen 1–5** in exakt dieser Reihenfolge unter `supabase/migrations/` eingespielt:
   - `20261217000001_initial_schema.sql` (16 Tabellen)
   - `20261217000002_rls_and_privileges.sql` (RLS + `WITH CHECK`, `ai_usage_logs` read-only für `authenticated`)
   - `20261217000003_storage_buckets.sql` (private Buckets `paper-scans` & `canteen-uploads`)
   - `20261219000004_zero_trust_hardening.sql` (`security_audit_logs`, 5 MB / 10 MB Limits)
   - `20261219000005_autonomous_secops.sql` (`circuit_breaker_tripped`, `hygiene_cleanup_executed`, `purge_expired_security_audit_logs` mit `>= 30 Tage`-Floor)
2. **Auth-Einstellungen:**
   - Offene Registrierung („Enable sign ups“) **deaktiviert**.
   - **TOTP MFA** & **Passkeys (WebAuthn)** aktiv; mindestens 1 Passkey auf iPhone/iPad + 1 Backup-TOTP-App.
3. **Storage:** Beide Buckets (`paper-scans`, `canteen-uploads`) stehen auf `public = false`.
4. **Views & RPCs:** Alle Views (falls ergänzt) mit `WITH (security_invoker = true)`; keine `SECURITY DEFINER`-Funktion ohne `SET search_path = public, pg_temp;`.

---

## 3. GitHub Branch Protection & Autonomer Sicherheitsbetrieb

1. **Ruleset „Protect main (Zero-Trust)“:**
   - Pull Request erforderlich
   - Required Status Checks:
     - `Verify (Static, Types, Lint, Tests, Audit, Build)`
     - `CodeQL SAST (JS/TS)`
   - **Empfohlen:** Code Scanning Results (`CodeQL`, Schwelle *High or higher*) als Blocker aktivieren.
2. **GitHub Actions Secret für wöchentlichen Live-Smoke-Test:**
   - Repository → Settings → Secrets and variables → Actions → **`PRODUCTION_URL`** auf die reale Vercel-HTTPS-URL setzen.
   - Workflow `.github/workflows/security-audit.yml` prüft damit wöchentlich automatisch Security-Header und Fail-Closed-Status (`401`/`403` auf geschützten API-Routen).
3. **Renovate (`renovate.json`):** 3 Tage `minimumReleaseAge` für reguläre Updates, sofortiger Rollout für CVEs, Auto-Merge nur bei grüner CI.

---

## 4. Key-Rotation- & Incident-Runbook

### A. `CRON_SECRET` rotieren
1. Neuen 32-Byte-Secret erzeugen: `openssl rand -base64 32`.
2. In Vercel → Environment Variables (`CRON_SECRET`) aktualisieren.
3. Neu deployen (Vercel Cron sendet den neuen Wert automatisch).

### B. Apple-Health-Webhook-Token rotieren
1. In **Marcus Log → Einstellungen → Integrationen & KI** neuen Token generieren (alter SHA-256-Hash wird sofort überschrieben).
2. Neuen Token im iOS-Kurzbefehl hinterlegen.

### C. `GEMINI_API_KEY` rotieren / Kosten-Notstopp
1. In Google AI Studio / Cloud Console alten Key widerrufen, neuen erstellen.
2. `GEMINI_API_KEY` in Vercel aktualisieren & redeployen.
3. Bei Budget-Überschreitung pausiert `checkAiBudgetCircuitBreaker()` KI-Routen automatisch (`503 Service Paused`); Rest der App (`Heute`, `Plan`, `Favoriten`, `Einkaufsliste`, `Trends`) läuft uneingeschränkt weiter.

### D. `ENCRYPTION_MASTER_KEY` rotieren
1. Neuen 32-Byte-Key bereitstellen (Verschlüsselung nutzt versioniertes `v1:<iv>:<tag>:<ciphertext>`-Format mit Pflicht-AAD).
2. Nach Rotation einmalig die Integrationen (Intervals.icu, Kalender) in **Einstellungen → Integrationen & KI** neu verbinden.

### E. Circuit Breaker / Auto-Lockout prüfen
- Bei `> 10` fehlgeschlagenen Webhook-/Cron-Auth-Versuchen pro Stunde sperrt der Breaker den Endpunkt für 60 Minuten (`503`).
- Ereignisse stehen append-only in `security_audit_logs` (`event_type = 'circuit_breaker_tripped'`).

---

## 5. Backup- & Restore-Test (Quartalsweise)

1. In Supabase → Database → Backups den letzten Snapshot prüfen.
2. Einmal pro Quartal JSON-Export in **Einstellungen → Sicherheit** ziehen oder `pg_dump` in eine isolierte Test-Instanz laden.
3. Stichprobe: `user_settings`, `recipes`, `weekly_plans` und `daily_metrics` vollständig lesbar und RLS aktiv.

---

## 6. Finale End-to-End Smoke-Checkliste (Desktop & Mobile)

- [ ] `/login` mit Passkey/TOTP anmelden → Redirect auf `/heute`.
- [ ] Unauthentifizierter Aufruf `/api/webhooks/apple-health` → `401` (bzw. `503` ohne Secret-Key).
- [ ] `/heute`: Tagesschalter (`Büro` / `Home-Office` / `Familientag`), Quick-Log & 1-Klick-Mahlzeiten-Preset funktionieren.
- [ ] `/plan` → `/plan/print`: 1-Seiten-DIN-A4-Blatt inkl. QR-Code passt auf eine einzelne Seite.
- [ ] `/kueche`: Favoriten filtern, Portions-Skalierer, Artikel auf Edeka-Liste setzen & Google-Notizen-Transfer testen.
- [ ] `/review`: 7-Tage-Daten-Check sichtbar; Scan-Upload & 3er-Gremium prüfen (bei fehlendem `GEMINI_API_KEY` saubere `503`-Meldung).
- [ ] `/trends`: Zeitraum-Umschalter (`4W` / `12W` / `6M` / `Gesamt`), gleitende SVG-Charts & Journal-Archiv sichtbar.
- [ ] **Einstellungen → Sicherheit:** „Alle Sitzungen abmelden“ funktioniert (`scope: global`).
