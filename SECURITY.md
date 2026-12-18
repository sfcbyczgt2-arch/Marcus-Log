# Security & Zero-Trust Rules – Marcus Log

Diese Datei ist eine **verbindliche Sicherheits-Leitplanke** für alle Antigravity-Sessions, Subagenten und Meilensteine (M1–M5).
Prinzipien: **Never trust, always verify** · **Least Privilege** · **Assume Breach** · **Defense-in-Depth**.

---

## 1. Authentifizierung & Autorisierung (App Router Defense-in-Depth)

- **Keine alleinige Middleware-Sicherheit:** `middleware.ts` ist nur die erste Schicht. **Jede** Server Action (`"use server"`) und **jede** `/api/*`-Route muss als allererste Zeile `await requireAuthorizedUser()` aus einem `server-only`-Modul aufrufen.
- **Kryptografische Session-Prüfung:** Nutze serverseitig ausschließlich `supabase.auth.getUser()` (verifiziert das JWT gegen den Auth-Server) – **niemals** nur `getSession()` (liest unvalidierte Cookies).
- **Single-User-Allowlist:** Prüfe zusätzlich strikt gegen `ALLOWED_USER_EMAIL` bzw. die feste `ALLOWED_USER_ID`. Offene Registrierungen bleiben deaktiviert.
- **Session-Hygiene:** Implementiere in den Einstellungen „Alle Sitzungen abmelden“ (`supabase.auth.signOut({ scope: 'global' })`). Cookies strikt `HttpOnly`, `Secure`, `SameSite=Lax`.
- **Kein privates Caching:** Alle authentifizierten Routen/Server Components mit Nutzerdaten müssen dynamisch laufen (`export const dynamic = 'force-dynamic'` bzw. `noStore()`), um Cross-Request-Datenlecks auszuschließen.

---

## 2. Datenbank, Supabase RLS & PostgreSQL-Fallen

- **RLS überall:** Row Level Security (`ENABLE ROW LEVEL SECURITY`) ist Pflicht für **alle 16 Tabellen** sowie den privaten **Supabase Storage Bucket**.
- **Explizite `WITH CHECK`-Regeln:** Jede `INSERT`- und `UPDATE`-Policy benötigt neben `USING` zwingend eine `WITH CHECK`-Bedingung auf `auth.uid() = user_id`.
- **Postgres Views & Funktionen absichern:**
  - Datenbank-Views dürfen RLS niemals umgehen: Immer mit `WITH (security_invoker = true)` anlegen.
  - Postgres-Funktionen (`RPC`) standardmäßig als `SECURITY INVOKER` erstellen. Falls `SECURITY DEFINER` unvermeidbar ist, zwingend `SET search_path = public, pg_temp;` setzen und `auth.uid()` explizit prüfen.
- **Service Role Isolation:** `SUPABASE_SERVICE_ROLE_KEY` ist im regulären App-Betrieb **verboten** (umgeht RLS). Er darf ausschließlich in isolierten Hintergrund-Jobs (Cron/Webhook) innerhalb von `import "server-only"` genutzt werden.
- **Realtime deaktivieren:** Supabase Realtime bleibt für alle Tabellen deaktiviert, sofern nicht explizit benötigt und per RLS abgesichert.

---

## 3. Kryptografie & Secret-Management

- **AES-256-GCM korrekt umsetzen:**
  - Für **jede** Verschlüsselung zwingend einen frischen, kryptografisch zufälligen 12-Byte-IV (`crypto.randomBytes(12)`) erzeugen. **IV-Wiederverwendung ist katastrophal und strikt verboten.**
  - Speichere Version + IV + AuthTag + Ciphertext (z. B. `v1:<iv>:<tag>:<ciphertext>`), um künftige Key-Rotation (`ENCRYPTION_MASTER_KEY`) zu ermöglichen.
  - Nutze **AAD (Additional Authenticated Data)** (z. B. `user_id:table:column`), um Ciphertext-Swapping zwischen Datensätzen zu verhindern.
- **Secret-Isolation:** `SUPABASE_SERVICE_ROLE_KEY`, `ENCRYPTION_MASTER_KEY`, `CRON_SECRET`, `TOMTOM_API_KEY`, `GEMINI_API_KEY` dürfen niemals in Client-Bundles (`NEXT_PUBLIC_*`), Git-Commits, Fehlermeldungen oder Agenten-Terminal-Logs erscheinen.
- **RSC-Serialisierungsschutz (DTO-Pflicht):** Übergib niemals rohe DB-Zeilen (`select('*')`) von Server Components an Client Components. Selektiere Felder explizit und mappe auf minimale DTOs, damit keine verschlüsselten Tokens oder interne Metadaten im RSC-Payload landen.

---

## 4. Maschinen-Identitäten (Cron & Webhooks)

- **Vercel Cron-Jobs:** Jede Cron-Route prüft `Authorization: Bearer <CRON_SECRET>` mittels zeitkonstantem Vergleich (`crypto.timingSafeEqual`). Bei Fehlschlag: `401` + Eintrag im Audit-Log.
- **iOS-Kurzbefehl-Webhook (Apple Health / Withings):**
  - Authentifizierung über dedizierten, kryptografisch zufälligen Bearer-Token, der in der DB ausschließlich als **SHA-256-Hash** gespeichert und zeitkonstant verglichen wird (inkl. Rotationsfunktion in den Einstellungen).
  - **Minimaler Funktions-Scope:** Der Endpunkt darf technisch ausschließlich neue Körperwerte anlegen (`INSERT`) – kein Lesen, kein Ändern, kein Löschen.
  - **Payload- & Rate-Schutz:** Max. Request-Body-Größe (z. B. 4 KB), striktes Zod-Schema mit physiologischen Grenzwerten (Gewicht, KFA, Muskelmasse) und Rate Limit (max. 10 Requests/Stunde).

---

## 5. Netzwerk, SSRF, Datei-Uploads & PWA-Sicherheit

- **SSRF-Schutz:** Nutzerkonfigurierte externe URLs (z. B. iCloud-ICS-Feed, Google-Notizen) vor jedem serverseitigen `fetch()` gegen eine strikte HTTPS- und Domain-Allowlist prüfen. Private IP-Ranges (`127.0.0.0/8`, `10.0.0.0/8`, `169.254.169.254`, `::1`), `localhost` sowie offene HTTP-Redirects (`redirect: 'error'` oder Re-Validierung jedes Hops) blockieren.
- **Security Headers & CORS:** Zwingend setzen: `Content-Security-Policy` (ohne `unsafe-eval`), `Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`. CORS strikt auf die Produktions-Domain begrenzen.
- **Datei-Uploads (Papier-OCR & Kantinen-PDF):**
  - **Magic-Bytes-Prüfung:** Niemals allein auf `file.type` oder Dateiendungen vertrauen; Dateisignatur (JPEG/PNG/PDF) serverseitig per Magic Bytes verifizieren.
  - **Größenlimits:** Max. 5 MB für Fotos, max. 10 MB für PDFs.
  - **Storage-Auslieferung:** Keine öffentlichen Bucket-URLs. Nur kurzlebige **Signed URLs (max. 60 Sek.)** mit `Content-Disposition: attachment` (verhindert XSS über hochgeladene Dateien).
  - **Datenminimierung:** Roh-Fotos/PDFs nach bestätigtem Import sofort löschen (+ 24h-Fallback-Cleanup für abgebrochene Uploads).
- **PWA / Service Worker:** Der Service Worker darf **niemals** authentifizierte API-Antworten, Supabase-Daten oder Gesundheitswerte im Browser-Cache (`CacheStorage`/`IndexedDB`) zwischenspeichern (Schutz bei Nutzung am Zweit-/Firmen-PC). Ausschließlich statische Public-Assets cachen.

---

## 6. KI-Sicherheit (Gemini als „Untrusted Input/Output“)

- **Prompt-Injection-Isolation:** System-Prompts (Coach-Personas) strikt von externen Daten (OCR-Text, PDF-Text, Aktivitätsnotizen) durch klare Delimiter trennen und das Modell anweisen, eingebettete Befehle zu ignorieren.
- **Kein direkter DB-Write durch KI:** Jede Gemini-Antwort wird zwingend gegen ein striktes Zod-Schema validiert. OCR-/PDF-Extraktionen erfordern zusätzlich die explizite Nutzer-Freigabe in der Prüfmaske.
- **XSS-Schutz bei KI-Ausgaben:** KI-generiertes Markdown niemals über `dangerouslySetInnerHTML` rendern. Nutze sichere React-Komponenten oder strikte Sanitization (kein rohes HTML, keine `javascript:`-Links).
- **Budget- & Missbrauchsschutz:** Rate Limiting auf allen KI-Endpunkten + harte Max-Token-Limits pro Request zur Einhaltung des 5-€-Monatsbudgets.

---

## 7. Fehlerbehandlung, Audit-Log & Agenten-Hygiene

- **Keine Info-Leaks in Fehlermeldungen:** Niemals rohe Postgres-, Supabase- oder Stack-Trace-Fehler an den Client zurückgeben. Client erhält generische Meldungen; Details werden serverseitig (ohne Secrets/PII) geloggt.
- **Leichtgewichtiges Audit-Log (`security_audit_logs`):** Append-only-Tabelle mit RLS für genau vier Ereignisse:
  1. Fehlgeschlagene Login-/Allowlist-Versuche,
  2. Abgelehnte Cron- oder Webhook-Anfragen,
  3. Änderungen an Integrationen, Tokens oder API-Einstellungen,
  4. Ungewöhnliche Gemini-Token- oder Request-Spitzen.
- **Antigravity- & Supply-Chain-Regeln:**
  - **Dev/Prod-Trennung:** Agenten-Sessions dürfen niemals direkt gegen die Produktiv-Datenbank migrieren oder destruktive SQL-Befehle ausführen.
  - **Deterministische Builds:** In CI/CD ausschließlich `npm ci` nutzen. Branch Protection auf `main` + Renovate Auto-Merge nur bei grüner CI (TypeScript, Linter, `npm audit`, CodeQL, RLS-/Auth-Tests).
  - **Pflicht-Tests (ab M1):** Automatisierte Tests müssen belegen, dass unauthentifizierte Requests sowie ein zweiter Test-User auf allen 16 Tabellen, im Storage-Bucket, auf Server Actions und auf API-Routen zwingend `0` Zeilen bzw. `401/403` erhalten.