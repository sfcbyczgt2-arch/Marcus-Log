# Marcus Log

Persönliches Athleten-, Küchen- & Gesundheits-Journal als produktionsreife Cross-Device Web App & Progressive Web App (PWA).

## Architektur, Sicherheit & Spezifikation

- Fachliche & technische Spezifikation: [SPEC.md](./SPEC.md)
- Globale Sicherheits-Invarianten & Zero-Touch SecOps: [SECURITY_GLOBAL.md](./SECURITY_GLOBAL.md)
- Projekt-Sicherheitsregeln (Risikostufe B+): [SECURITY.md](./SECURITY.md)
- Überarbeiteter Projektpfad inkl. Threat-Models & Negativ-Test-DoD: [MILESTONES.md](./MILESTONES.md)

## Meilensteine

1. **Meilenstein 1:** Fundament, 16 Tabellen + RLS, Seed-Daten, Passkey/TOTP-Auth & Multi-Device UI-Shell
2. **Meilenstein 1.5:** Zero-Trust Hardening, Audit-Log (`security_audit_logs`), RSC-DTOs, Fail-Closed-Proxy & CI/CodeQL + PGlite-RLS-Gate
3. **Meilenstein 1.6:** Autonomer Sicherheitsbetrieb (Zero-Touch SecOps, Circuit Breaker, täglicher Hygiene-Cron, Renovate & wöchentliches Audit + Live-Smoke-Test)
4. **Meilenstein 2:** Datenbrücken (Intervals.icu, Apple Health, Kalender), Alltagslogik & Outdoor-Engine (`Heute` & `Plan`)
5. **Meilenstein 3:** `Küche` (Ernährungsplan, Kantinen-Berater, Ad-hoc-Rezeptgenerator, Favoriten & Einkaufsliste inkl. Google-Notizen-Transfer)
6. **Meilenstein 4:** 3er-Beratergremium, Papier-OCR & 1-Seiten-DIN-A4-PDF (`Review & Coach`)
7. **Meilenstein 5:** Nordstern-Trends, Produktions-Abnahme & Betriebshandbuch (`SETUP.md`)
