# Security & Zero-Trust Rules – Marcus Log

**Risikostufe:** B+ (Vernetzte Single-User-PWA mit sensiblen Gesundheits-, Trainings- und Kalenderdaten)
**Stack:** Next.js (App Router) · Vercel · Supabase (PostgreSQL + Storage) · Gemini API · Externe APIs
**Verbindlichkeit:** Gilt für alle Antigravity-Sessions, Subagenten und Meilensteine (M1–M5).

---

## 1. Authentifizierung & Autorisierung (App Router Defense-in-Depth)
- **Keine alleinige Middleware-Sicherheit:** `middleware.ts` ist nur die erste Schicht. **Jede** Server Action (`"use server"`) und **jede** `/api/*`-Route ruft als allererste Zeile `await requireAuthorizedUser()` aus einem `server-only`-Modul auf.
- **Kryptografische Session-Prüfung:** Serverseitig ausschließlich `supabase.auth.getUser()` verwenden – **niemals** nur `getSession()`.
- **Single-User-Allowlist:** Strikter Abgleich gegen `ALLOWED_USER_EMAIL` bzw. `ALLOWED_USER_ID`. Offene Registrierungen bleiben deaktiviert.
- **Session-Hygiene:** Einstellungs-Aktion „Alle Sitzungen abmelden“ (`supabase.auth.signOut({ scope: 'global' })`). Cookies strikt `HttpOnly`, `Secure`, `SameSite=Lax`.
- **Kein privates Caching:** Alle authentifizierten Routen/Server Components mit Nutzerdaten laufen dynamisch (`export const dynamic = 'force-dynamic'` bzw. `noStore()`).

---

## 2. Datenbank, Supabase RLS & PostgreSQL-Fallen
- **RLS überall:** `ENABLE ROW LEVEL SECURITY` ist Pflicht für **alle 16 Tabellen** sowie den privaten **Supabase Storage Bucket**.
- **Explizite `WITH CHECK`-Regeln:** Jede `INSERT`- und `UPDATE`-Policy benötigt neben `USING` zwingend eine `WITH CHECK`-Bedingung auf `auth.uid() = user_id`.
- **Postgres Views & Funktionen absichern:**
  - Views immer mit `WITH (security_invoker = true)` anlegen.
  - Postgres-Funktionen (`RPC`) standardmäßig als `SECURITY INVOKER` erstellen; bei `SECURITY DEFINER` zwingend `SET search_path = public, pg_temp;` setzen und `auth.uid()` explizit prüfen.
- **Service Role Isolation:** `SUPABASE_SERVICE_ROLE_KEY` ist im regulären App-Betrieb **verboten**. Nutzung ausschließlich in isolierten Hintergrund-Jobs (Cron/Webhook) innerhalb von `import "server-only"`.
- **Realtime deaktivieren:** Supabase Realtime bleibt für alle Tabellen deaktiviert, sofern nicht explizit benötigt und per RLS abgesichert.

---

## 3. Kryptografie & Secret-Management
- **AES-256-GCM korrekt umsetzen:**
  - Für **jede** Verschlüsselung zwingend einen frischen 12-Byte-IV (`crypto.randomBytes(12)`) erzeugen. IV-Wiederverwendung ist strikt verboten.
  - Format mit Versionierung speichern (`v1:<iv>:<tag>:<ciphertext>`) für künftige Key-Rotation (`ENCRYPTION_MASTER_KEY`).
  - **AAD (Additional Authenticated Data)** nutzen (z. B. `user_id:table:column`), um Ciphertext-Swapping zu verhindern.
- **Secret-Isolation:** `SUPABASE_SERVICE_ROLE_KEY`, `ENCRYPTION_MASTER_KEY`, `CRON_SECRET`, `TOMTOM_API_KEY`, `GEMINI_API_KEY` niemals in Client-Bundles (`NEXT_PUBLIC_*`), Git, Fehlermeldungen oder Agenten-Logs.
- **RSC-Serialisierungsschutz (DTO-Pflicht):** Niemals `select('*')` von Server Components an Client Components übergeben. Felder explizit selektieren und auf minimale DTOs mappen.

---

## 4. Maschinen-Identitäten (Cron & Webhooks)
- **Vercel Cron-Jobs:** Jede Cron-Route prüft `Authorization: Bearer <CRON_SECRET>` zeitkonstant (`crypto.timingSafeEqual`). Bei Fehlschlag: `401` + Audit-Log.
- **iOS-Kurzbefehl-Webhook (Apple Health / Withings):**
  - Dedizierter Bearer-Token, in der DB ausschließlich als **SHA-256-Hash** gespeichert und zeitkonstant verglichen (inkl. Rotationsmöglichkeit in den Einstellungen).
  - **Minimaler Scope:** Technisch ausschließlich `INSERT` für Körperwerte – kein Lesen, kein Ändern, kein Löschen.
  - **Payload- & Rate-Schutz:** Max. 4 KB Body, striktes Zod-Schema mit physiologischen Grenzwerten (Gewicht, KFA, Muskelmasse), Rate Limit (max. 10 Requests/Stunde).

---

## 5. Netzwerk, SSRF, Datei-Uploads & PWA-Sicherheit
- **SSRF-Schutz & DNS-Pinning:** Nutzerkonfigurierte externe URLs (iCloud-/Google-/Outlook-ICS-Feeds, Google-Notizen) dürfen **niemals** als unveränderter String an `fetch()` übergeben werden. Verbindlich gelten: (1) kanonische Host-Allowlist-Map (keine breiten Wildcards wie `*.googleusercontent.com`), (2) strikte Provider-Pfadpräfix- und Segment-Validierung (kein `..`, keine Query-/Fragment-Manipulation), (3) **DNS-Pinning** via `node:https` mit eigenem `lookup`-Callback auf die vorab validierte öffentliche IP inkl. TLS-SNI (eliminiert TOCTOU/DNS-Rebinding), sowie (4) harte Ablehnung von HTTP-Redirects, Timeout und Streaming-Größenlimit.
- **Headers & CORS:** `Content-Security-Policy` (ohne `unsafe-eval`), `Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`. CORS strikt auf die Produktions-Domain.
- **Datei-Uploads (Papier-OCR & Kantinen-PDF):**
  - Serverseitige **Magic-Bytes-Prüfung** (JPEG/PNG/PDF), Max. 5 MB (Fotos) / 10 MB (PDFs).
  - Auslieferung nur über kurzlebige **Signed URLs (max. 60 Sek.)** mit `Content-Disposition: attachment`.
  - **Datenminimierung:** Roh-Fotos/PDFs nach bestätigtem Import sofort löschen.
- **PWA / Service Worker:** Niemals authentifizierte API-Antworten, Supabase-Daten oder Gesundheitswerte im Browser-Cache (`CacheStorage`/`IndexedDB`) speichern. Nur statische Public-Assets cachen.

---

## 6. KI-Sicherheit (Gemini als „Untrusted Input/Output“)
- **Prompt-Injection-Isolation:** System-Prompts (Coach-Personas) strikt von externen Daten (OCR-Text, PDF-Text, Aktivitätsnotizen) per Delimiter trennen.
- **Kein direkter DB-Write:** Jede Gemini-Antwort zwingend gegen ein striktes Zod-Schema validieren; OCR-/PDF-Extraktionen erfordern zusätzlich manuelle Freigabe in der Prüfmaske.
- **XSS-Schutz:** KI-generiertes Markdown niemals über `dangerouslySetInnerHTML` rendern.

---

## 7. Autonomer Sicherheitsbetrieb (Zero-Touch SecOps)
Marcus Log muss sich im Dauerbetrieb selbst aktuell halten, Schwachstellen erkennen und Angriffe eigenständig eindämmen:
- **Vollautomatisches Patching (Renovate + CI-Gate):**
  - Renovate Bot aktualisiert npm-Pakete, Next.js und GitHub Actions automatisch.
  - **Auto-Merge:** `patch`-, `minor`- und Security-Updates werden automatisch gemergt und über Vercel produktiv deployed, sobald Branch Protection + CI grün sind (TypeScript, Lint, `npm audit --audit-level=high`, CodeQL, RLS-/Auth-Negativ-Tests).
  - **Supply-Chain-Schutz:** 3 Tage `minimumReleaseAge` für reguläre Updates; sofortiger Rollout ohne Wartezeit bei bestätigten Sicherheits-CVEs.
- **Zeitgesteuerte Sicherheits-Audits (auch ohne Commits):**
  - Wöchentlicher Scheduled GitHub Action Workflow prüft `npm audit`, CodeQL sowie einen automatisierten **Live-Security-Smoke-Test** gegen die Produktions-URL (prüft Security Headers und verifiziert, dass geschützte `/api/*`-Routen ohne Auth weiterhin `401/403` liefern).
  - GitHub Secret Scanning + Push Protection sind dauerhaft aktiv.
- **Automatische Angriffs-Reaktion (Circuit Breaker):**
  - **Webhook- & Auth-Auto-Lockout:** Überschreitet ein Endpunkt (z. B. Apple-Health-Webhook oder Cron-Route) den Schwellenwert fehlgeschlagener Auth-Versuche (z. B. >10 in 1 Stunde), sperrt der Circuit Breaker den betroffenen Endpunkt automatisch (Status `429/503`), loggt das Ereignis in `security_audit_logs` und sendet eine sofortige Warnung.
  - **KI-Budget-Circuit-Breaker:** Harte tägliche/monatliche Token-Limits im Code + 5-€-Google-Cloud-Budget-Cap. Bei Überschreitung pausieren KI-Routen automatisch (`503 Service Paused`), während der Rest der App uneingeschränkt weiterläuft.
- **Selbstreinigende Daten-Hygiene (Cron):**
  - Täglicher Vercel-Cron entfernt automatisch verwaiste Roh-Uploads im Storage Bucket (>24 Stunden alt) und bereinigt alte Audit-Log-Einträge nach Aufbewahrungsfrist.
- **Exception-Only-Alerting:** Aktive Benachrichtigung nur bei: (1) ausgelöstem Circuit Breaker, (2) fehlgeschlagenem wöchentlichem Security-Scan / Live-Smoke-Test, (3) kritischem Major-Security-Update, das nicht automatisch gemergt werden konnte.

---

## 8. Fehlerbehandlung, Audit-Log & Verifikation
- **Sanitized Errors:** Keine rohen Postgres-, Supabase- oder Stack-Trace-Fehler an den Client.
- **Audit-Log (`security_audit_logs`):** Append-only-Tabelle mit RLS für: (1) fehlgeschlagene Logins/Allowlist-Verstöße, (2) abgelehnte Cron-/Webhook-Anfragen, (3) Änderungen an Integrationen/Tokens, (4) ausgelöste Circuit Breaker & Gemini-Token-Spitzen.
- **Dev/Prod-Trennung & Pflicht-Tests:** Agenten migrieren niemals direkt auf Produktivdaten. In CI ausschließlich `npm ci`. Automatisierte Negativ-Tests belegen für alle 16 Tabellen, den Storage-Bucket, Server Actions, API-Routen und Circuit Breaker das strikte Fail-Closed-Verhalten.
- **Verbindliches PR- & CodeQL-Abnahme-Gate:** Kein PR gilt als fertig oder mergebar, solange nicht **alle** GitHub-Checks — explizit inklusive des asynchronen GitHub-Advanced-Security-Checks **`CodeQL` (`0 Alerts`)** zusätzlich zum Upload-Job `CodeQL SAST (JS/TS)` — vollständig abgewartet und grün (`pass`) verifiziert wurden.