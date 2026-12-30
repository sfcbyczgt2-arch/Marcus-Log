# Projekt-Regeln: Marcus Log

## 1. Architektur & Scope
- Single-User Progressive Web App (PWA) auf Next.js (TypeScript), Supabase (Auth, PostgreSQL, RLS) und Vercel.
- Kernfunktion: 3-köpfiges KI-Beratergremium (Mark Lauren, Tadej Pogačar, Dr. Tobias Weigl) mit 4-Schritte-Gremienlogik für Training, Ernährung und Gesundheit.
- Sicherheitsmodell: Zero-Trust, AES-256-GCM-Verschlüsselung, Passkey-Authentifizierung, autonomer Zero-Touch-SecOps-Betrieb (GitHub Actions, Renovate).

## 2. Laufzeit-KI & Kosten-Guardrail (Budget: max. 5 €/Monat)
- Alle Laufzeit-Modelle zwingend über Environment-Variablen konfigurieren (kein Hardcoding):
  - `MODEL_DAILY=gemini-2.5-flash` (Thinking-Level: `low` / `minimal`)
  - `MODEL_OCR=gemini-2.5-flash` (Thinking-Level: `low`)
  - `MODEL_COMPACTION=gemini-2.5-flash-lite` (Fallback: `gemini-2.5-flash`)
  - `MODEL_REVIEW=gemini-helium` (Batch-API für nächtliches Sonntags-Review & Wochenplanung)
- Bei jedem API-Call explizites `thinkingLevel` / `thinkingBudget` setzen, um Output-Token-Ausreißer auszuschließen.

## 3. Tier-B Security- & Architektur-Grenzen (Eskalation auf Neon High / Claude Sonnet 5.5)
Löse die globale `[MODEL-CHECK]`-Stop-Regel zwingend aus bei Änderungen an:
- Kryptografie (AES-256-GCM, Key-Handling, Client-/Server-Entschlüsselung)
- Passkey-/WebAuthn-Authentifizierung und Session-Handling
- Supabase-RLS-Policies und Datenbank-Migrationen (`supabase/migrations/`)
- CI/CD-SecOps-Workflows, CSP-Headern und Security-Policies
- Kernlogik der 4-Schritte-Gremien-Orchestrierung

## 4. Repo- & Kontext-Hygiene
- Dateien strikt modular halten (Richtwert: max. 300 Zeilen pro Code-Datei).
- System-Prompts für Lauren, Pogačar und Weigl getrennt in eigenen Dateien unter `prompts/` pflegen.
- Niemals einlesen oder in den Kontext kopieren: `.env*`, Keys/Secrets, `package-lock.json`, `pnpm-lock.yaml`, `.next/`, `supabase/.temp/`, große Bild-/Test-Fixtures.
