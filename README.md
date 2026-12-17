# Marcus Log

Persönliches Athleten-, Küchen- & Gesundheits-Journal als produktionsreife Cross-Device Web App & Progressive Web App (PWA).

## Architektur & Spezifikation

Alle Anforderungen, das Datenmodell (16 Supabase-Tabellen + RLS), Design-Tokens, Seed-Daten und der 5-Meilenstein-Plan sind in [SPEC.md](./SPEC.md) dokumentiert.

## Meilensteine

1. **Meilenstein 1:** Fundament, 16 Tabellen + RLS, Seed-Daten, Passkey/TOTP-Auth & Multi-Device UI-Shell
2. **Meilenstein 2:** Datenbrücken (Intervals.icu, Apple Health, Kalender), Alltagslogik & Outdoor-Engine (`Heute` & `Plan`)
3. **Meilenstein 3:** `Küche` (Ernährungsplan, Kantinen-Berater, Ad-hoc-Rezeptgenerator, Favoriten & Einkaufsliste inkl. Google-Notizen-Transfer)
4. **Meilenstein 4:** 3er-Beratergremium, Papier-OCR & 1-Seiten-DIN-A4-PDF (`Review & Coach`)
5. **Meilenstein 5:** Nordstern-Trends, Hardening & Autonomer Betrieb
