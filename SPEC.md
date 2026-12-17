# PROJEKT-SPEZIFIKATION: Marcus Log (Persönliches Athleten-, Küchen- & Gesundheits-Journal)

## 0. Rolle, Philosophie & Leitprinzip
Agiere als erfahrener **Senior Full-Stack Architect, Product Designer & Security Engineer**. Baue **Marcus Log** — eine produktionsreife, extrem wartungsarme, sichere **Cross-Device Web App & Progressive Web App (PWA)**, die exklusiv für genau einen Menschen (**Marcus**) entworfen wurde.

**Kernphilosophie (oberstes Produkt- und Designprinzip):**
- **System-Unterstützung statt Leistungsdruck:** Sport, Ernährung und Erholung sollen Marcus' Gesamtsystem (Gesundheit, Familie, Job, langfristige Fitness) stärken — ausdrücklich **kein zusätzliches Leistungssystem, das Stress erzeugt**.
- **Langfristiger Nordstern im eigenen Tempo:** Gewicht, Muskelmasse (FFM), Körperfettanteil (KFA) und FTP dienen als ruhige, langfristige Orientierung, auf die Marcus sich kontinuierlich und stressfrei zubewegt — keine aggressiven Streaks, keine roten „Versagt“-Badges, keine Gamification-Hektik, kein grammgenauer MyFitnessPal-Tracking-Stress.
- **Alltags-Intelligenz:** Die App kennt Marcus' echten Alltag zwischen Job (`Büro` mit Kantine / `Home-Office` mit 60-Min.-Fenster & Thermomix), `Familientag` (2 Erwachsene, 2 Kinder) und Training und passt Startscreen, Ernährungsempfehlungen und Coach-Impulse dynamisch an.
- **App & Papier aus einem Guss:** Digitales Journal und gedrucktes 1-Seiten-DIN-A4-Blatt teilen dieselbe ruhige Typografie, Struktur und Klarheit.

**Technische Rahmenbedingungen:**
- **Vollwertige Multi-Device-Nutzung:** Erstklassige **Desktop-Web-App im PC-Browser** (Chrome, Edge, Firefox, Safari — auch am Firmen-PC) **und** installierbare PWA auf **iPhone (Mobile-First)** und **iPad (Split-View)**.
- **Single-User-System mit privaten Konten:** Höchste Sicherheitsstandards (Passkeys inkl. Cross-Device/Windows Hello, Encryption-at-Rest, RLS, CSP, Rate Limiting).
- **Laufende Kosten:** Hosting & DB im Free Tier (0 €/Monat), Google Gemini API strikt optimiert für **≤ 5 €/Monat**.
- **Engineering-Standard:** Strikte TypeScript-Typisierung, saubere Modularisierung, Validierung aller Systemgrenzen mit Zod, automatisierte Tests, automatisiertes Safe-Patching und wöchentliches Security-Monitoring.

---

## 1. Tech-Stack & Architektur

- **Framework:** Next.js (App Router, TypeScript `strict: true`) als vollwertige Responsive Web App + PWA (`manifest.json`, Monogramm-Icons `[M]`, iOS-Meta-Tags `apple-mobile-web-app-capable`, `viewport-fit=cover`, Service Worker für App-Shell-Caching).
- **Styling & UI:** Tailwind CSS + shadcn/ui (Radix Primitives) in einer ruhigen **Apple-Health-inspirierten Editorial-Journal-Ästhetik** mit Hell- & Dunkelmodus.
- **Charts:** Recharts (ruhig, minimalistisch, Fokus auf gleitende mittelfristige Trends statt tägliches Rauschen).
- **Datenbank & Auth:** Supabase (PostgreSQL + Supabase Auth mit **Passkeys/WebAuthn**, Cross-Device QR/Windows Hello & TOTP-MFA-Fallback + striktes Row Level Security).
- **Hosting & Scheduling:** Vercel (Hobby Tier) inkl. Vercel Cron Jobs für Hintergrund-Syncs.
- **KI-Engine:** Google Gemini API (`@google/genai`):
  - `gemini-2.5-pro`: Sonntags-Review im 4-Schritte-Gremiumsmodus, Wochen-Trainings- & Ernährungsplanung, Papier-Handschrift-OCR (Vision) sowie Analyse ganzer Kantinen-Wochen-PDFs (inkl. Makro-Schätzung).
  - `gemini-2.5-flash`: Tages-Briefing („Team-Funk“), Ad-hoc-Rezepte (Text/Sprache/Zutaten-Foto), Tages-Kantinen-Check (Foto/Screenshot), Einkaufslisten-Aggregation & kurze Rückfragen.
- **PDF, QR & Dokumente:** `@react-pdf/renderer` (1-Seiten-DIN-A4-Druck), `qrcode` (QR-Generierung), `jsqr` (QR-Erkennung beim Foto-Upload), natives PDF-/Bild-Handling für Kantinen-Wochenpläne (direkt über Gemini Multimodal Input).
- **Validierung & Sicherheit:** `zod`, AES-256-GCM-Verschlüsselung für gespeicherte Drittanbieter-Tokens, Security-Header in `next.config.ts`.

---

## 2. Identität, Designsystem & Multi-Device UI/UX-Konzept („Marcus Log“)

### 2.1 Visuelle Sprache (Warmes Athleten-Journal + Apple-Health-Klarheit)
- **Markenidentität:** Name **Marcus Log**, minimalistisches Monogramm `[M]`, ruhige persönliche Ansprache (*„Guten Morgen, Marcus“* / *„Guten Tag, Marcus“* / *„Guten Abend, Marcus“*).
- **Look & Feel:** Ruhig, großzügiger Weißraum, abgerundete Karten (`rounded-2xl`), feine Haarlinien statt schwerer Schatten, `tabular-nums` für saubere Messwert-Ausrichtung. Visuelle Einheit zwischen Bildschirm und gedrucktem DIN-A4-Plan.
- **Theme (System-Standard + manueller Umschalter im Header):**
  - *Light Mode (Warmes Papier-Weiß):* Hintergrund `#F7F5F0`, Karten `#FFFFFF`, feine Rahmen `#E6E2D8`, Primärtext `#1C1C1E`, Sekundärtext `#6B6862`.
  - *Dark Mode (Tiefes Graphit):* Hintergrund `#111214`, Karten `#1B1C20`, feine Rahmen `#2C2E34`, Primärtext `#F0EFEA`, Sekundärtext `#98968E`.
- **Gedämpfte, hochwertige semantische Akzentfarben:**
  - Ausdauer / Tadej Pogačar: Ruhiges System-Blau (`#2563EB` / `#60A5FA`)
  - Kraft / Mark Lauren: Warmes Terrakotta-Ocker (`#D97706` / `#F59E0B`)
  - Gesundheit / Dr. Tobias Weigl / Küche / Guter Score: Salbei-/System-Grün (`#2E8B57` / `#4ADE80`)
  - Hinweis / Mittlerer Score / OCR-Prüfung: Warmes Bernstein (`#CA8A04` / `#FACC15`)
  - Medizinisches Veto / Kritisch / Schlechter Score: Gedämpftes Ziegelrot (`#DC2626` / `#F87171`)

### 2.2 Navigation (5 Hauptbereiche)
1. `Heute` — Tageszeit- & alltagsadaptiver Startscreen (schlanke Info zu Training, Ernährungskompass & Radar)
2. `Plan` — Wochen-Trainingsplan, 7-Tage-Rennrad-Radar, schlanke Mahlzeiten-Zeile je Tag & 1-Seiten-DIN-A4-PDF
3. `Küche` — Ganzheitliche Ernährungssteuerung (Wochen-Speiseplan, Kantinen-Berater, Ad-hoc-Rezeptgenerator, Favoriten & Einkaufsliste mit Google-Notizen-Transfer)
4. `Review & Coach` — Sonntags-Assistent, Papier-OCR & 3-köpfiges Beratergremium
5. `Trends` — Langfristiger Nordstern, Gesundheits-/Alltags-Trends & Journal-Archiv
*(Einstellungen & Profil dezent oben rechts im Header bzw. unten in der Desktop-Sidebar.)*

### 2.3 Vollwertige PC-Browser-Web-App & Responsive Architektur
Die App darf auf dem PC niemals wie eine hochskalierte Smartphone-Ansicht wirken, sondern muss eine **vollwertige Desktop-Web-App** liefern:
- **Adaptive Breakpoints:**
  - **iPhone (`< 768 px`):** Kompakte Kopfzeile + fixe **Bottom Tab Bar mit 5 Tabs** (inkl. iOS Safe-Area-Padding), einspaltige Karten.
  - **iPad (`768–1279 px`):** Linke kompakte Navigation-Rail/Sidebar + 2-spaltiges Bento-/Split-Layout.
  - **PC-Desktop (`≥ 1280 px`):** Persistente linke Sidebar (`240 px`) mit `[M] Marcus Log`, Nordstern-Kurzstatus und den 5 Bereichen + großzügiges **2- bis 3-spaltiges Arbeitslayout** (max. Breite `1440 px` zentriert, keine überdehnten Textzeilen):
    - In `Heute`: Links Tagesfokus, Einheit & Quick-Log; rechts Ernährungskompass, Rennrad-Fenster & Team-Funk.
    - In `Küche`: Links Kantinen-Berater / Wochen-Speiseplan / Ad-hoc-Generator; rechts Live-Ergebnis, Favoriten & Einkaufsliste im Split-View.
    - In `Review & Coach`: Echte **Side-by-Side-Ansicht** für Papier-Foto-Prüfung (links zoombares Foto, rechts markierte Unleserlichkeiten) sowie 2-spaltige Ansicht für Gremiums-Dialog und gepinnte Konsens-/Plankarte.
- **Desktop-Komfortfunktionen:**
  - **Drag & Drop + Zwischenablage (`Strg/Cmd + V`):** Fotos, Kantinen-Screenshots und Kantinen-Wochen-PDFs lassen sich direkt in die jeweiligen Dropzones ziehen oder direkt aus der Zwischenablage einfügen.
  - **Command Palette (`Strg/Cmd + K`):** Schnellsprung zu Kernaktionen (*„Kantine heute prüfen“*, *„Ad-hoc-Rezept erstellen“*, *„Wochenplan drucken“*, *„Quick-Log öffnen“*, *„Einkaufsliste zu Google Notizen“*).
  - **Browser-Druckvorschau (`Strg/Cmd + P`):** Saubere direkte DIN-A4-Druckvorschau und PDF-Download.
  - **PC-Browser-Kompatibilität:** Vollständig getestet für aktuelle Versionen von **Chrome, Edge, Firefox und Safari** (Desktop + iOS/iPadOS). Keine mobile-only APIs ohne sauberen Desktop-Fallback (z. B. Kamera-Upload → Dateiauswahl/Drag-&-Drop; Web Share API → Clipboard + Direct-Open).

### 2.4 Detail-Spezifikation der 5 Hauptbereiche

#### Tab 1: `Heute` (Tageszeit- & alltagsadaptiver Startscreen — schlank & fokussiert)
1. **Persönlicher Header & Alltags-Tagesschalter:**
   - Begrüßung inkl. Datum & Sprint-Nummer (*„Guten Morgen, Marcus · Di, 15. Okt · Sprint 12“*).
   - **Tagesschalter (Segmented Control):** `Büro` | `Home-Office` | `Familientag` (1 Tipp, pro Tag persistiert in `daily_context`). Passt Ernährungskompass, Kantinen-/Home-Office-Schnellaktion und Team-Funk sofort an.
2. **Ruhige Nordstern-Leiste (kompakt, stressfrei):**
   - Dezente 1-zeilige Orientierungskarte für die 4 langfristigen Richtungsanker (klickbar → `Trends`):
     `Gewicht` (aktuell → `78,5 kg`) · `FFM` (aktuell · Schutz `> 66,5 kg`) · `KFA` (Trend) · `FTP` (`174 W` → `200 W`).
   - *Designregel:* Zeigt ruhige Richtungs- und gleitende Trendwerte, niemals strafende rote Abweichungs-Alarme für normale Tagesschwankungen.
3. **Stoischer Tages-Leitsatz (1 Satz Fokus):**
   - Eine ruhige Leitlinie aus dem aktuellen Sprint (z. B. *„Heute zählt: 3s Exzentrik sauber führen, Start vor 20:00 Uhr & 165 g Protein – der Rest darf leicht bleiben.“*).
4. **Tageszeitabhängige Priorisierung (adaptiv nach Uhrzeit `Europe/Berlin` & Status):**
   - **Morgens (`05:00–12:00`):**
     1. *Schlanker Ernährungskompass Heute* (Tagestyp-Budget + Garmin-Aktivitätskalorien, Protein-Fortschritt `165–175 g` aus locker übernommenen Mahlzeiten, 1-Klick-Sprung zu `Kantine prüfen` bei `Büro` oder `15-Min.-Idee` bei `Home-Office`)
     2. *Team-Funk (Kurzimpuls)* (je 1 kurzer, unterstützender Satz von Mark, Tadej & Dr. Weigl passend zu Schlaf, Tagestyp & Plan)
     3. *Heutige Einheit (Vorschau)* + *Rennrad-Fenster Heute*
   - **Nachmittags & Frühabend (`12:00–20:00`, Einheit noch offen):**
     1. *Heutige Einheit (Hero-Card)* inkl. Ablauf, Zielwerten, ggf. 18:00-Uhr-Carb-Hinweis und 20:00-Uhr-Schlafschutz-Grenze
     2. *Rennrad-Fenster Heute* (bester freier Kalender-Slot, Score `0–100`, stündliche Farbleiste, Wetter-/Verkehrsbegründung)
     3. *Schlanker Ernährungskompass* + *Team-Funk*
   - **Abends (`ab 20:00` oder nach abgeschlossenem/synchronisiertem Workout):**
     1. *Minimalistischer 10-Sekunden-Quick-Log* (direkt aufgeklappt: RPE-Slider `1–10`, 1–2 Zeilen Notiz, 3 Toggles: `Kalorien im Ziel`, `Protein erreicht`, `Keine Kinderreste`, 1-Klick-Speichern)
     2. *Regenerations- & Schlafschutz-Hinweis (Dr. Weigl)*
     3. *Kompakte Vorschau auf morgen*
5. **Papier-Synergie-Badge (dezent):** Status des gedruckten DIN-A4-Wochenplans (`KW 42 · Sprint 12 · QR aktiv`).

#### Tab 2: `Plan` (Wochenplan, Rennrad-Radar & 1-Seiten-DIN-A4-PDF)
1. **Wochenplan (Mo–So):**
   - Ruhige Tageskarten im Journal-Look mit Trainingseinheit, Indoor/Outdoor-Kennzeichnung, Zielwerten, zugeordnetem freien Kalender-Slot, Abhak-Status **und einer schlanken 1-Zeilen-Ernährungsnotiz** (z. B. *„Radtag · 2.450 kcal · 18:00 Carbs · Geplant: Grüne Erbsen-Pasta“* — klickbar → springt direkt zu `Küche`).
2. **7-Tage-Rennrad-Radar:**
   - 7-Tage-Liste (Mo–So) mit Score (`0–100`), Sternen und bestem **freien** Zeitfenster je Tag basierend auf Kalender + Wetter + Verkehr.
3. **1-Seiten-DIN-A4-PDF-Export („Wochenplan drucken“):**
   - Rendert exakt das unter **Abschnitt 5.6** definierte Kompakt-DIN-A4-Layout (1 Seite ohne unnötige Leerzeilen) inkl. eindeutigem **QR-Code** oben rechts.

#### Tab 3: `Küche` (Ganzheitliches Ernährungs- & Rezept-Zentrum)
Klar gegliedert in 4 Sub-Bereiche (Segmented Tabs auf Mobile / Arbeitsbereich mit Split-View am PC):

1. **Ernährungsplan (Woche & Tag — gekoppelt an Sport + Nordstern):**
   - Generiert auf Wunsch einen **wöchentlichen oder mehrtägigen Ernährungsplan** (oder aktualisiert einzelne Tage) automatisch abgestimmt auf:
     - den aktiven Trainingsplan aus `Plan` (Ruhetag vs. Krafttag vs. Radtag inkl. Carb-Timing vor Sweet Spot/FTP-Test),
     - den aktuellen Nordstern-Fortschritt (Gewichts-, FFM- und KFA-Trend der letzten 4 Wochen),
     - Marcus' Alltagsmuster (`Büro` ~3 Tage / `Home-Office` ~2 Tage mit 60-Min.-Fenster & Thermomix / `Familientag` mit 2 Erwachsenen & 2 Kindern),
     - die festen Routinen (6/7 Tage Skyr-Bowl, Tag 7 Rührei, Isoclear Whey an Trainingstagen, Landküche).
   - **Lockerer Budget-Kompass (ohne Tracking-Stress):** Zeigt die heutigen orientierenden Makros (z. B. `~1.420 / 2.250 kcal · ~118 / 170 g Protein`) mit Ein-Klick-Bausteinen (`+ Skyr-Bowl`, `+ Isoclear Whey`, `+ Kantinen-Wahl übernehmen`, `+ Rezept als gegessen markieren`). Kein Wiegen einzelner Gramm-Zutaten erforderlich.

2. **Kantinen-Berater (`Büro`-Modus):**
   - **Input-Wege:**
     - **Wochen-PDF-Upload** (Drag & Drop am PC oder Dateiauswahl am iPhone/iPad) — der Kantinenplan liegt typischerweise **ohne Nährwertangaben** vor. Gemini liest alle Wochentage (Mo–Fr) und Gerichte aus und **schätzt fundiert Kalorien, Protein, Kohlenhydrate, Fett & Verarbeitungsgrad** je Gericht.
     - **Foto / Screenshot / Copy-Paste** (Tages- oder Wochenplan) über Kamera, Datei oder `Strg+V`.
   - **Bewertung & Empfehlung (abgestimmt auf heutigen Sport & Ziel):**
     - Kürt für jeden Tag (oder sofort für heute) den **klaren Gewinner** (z. B. maximaler Protein-Anker an Ruhe-/Krafttagen, komplexe Carbs vor Sweet Spot/FTP-Test) inkl. kurzer Begründung aus Sicht von Dr. Weigl & Mark Lauren.
     - Gibt konkrete **Salatbar- & Suppen-Theken-Ergänzungen** (z. B. *„Großer Blattsalat + max. 1 EL Olivenöl, Rahmsauce/Croutons weglassen“*) sowie klare Absagen an Kalorien-/Fettfallen.
     - Zeigt automatisch die **Abend-Lücke** (*„Nach Frühstück + Kantine fehlen noch ca. 55 g Protein bei ~800 kcal Puffer → z. B. Thunfisch-Rührei oder Skyr-Schale“*).
     - **1-Klick-Button:** `Für heute übernehmen` (bucht die geschätzten Werte locker in den Tages-Kompass).

3. **Ad-hoc-Rezeptgenerator (Zutaten, Foto & Lust):**
   - **Eingabe (beides kombinierbar):**
     - **Freitext oder Spracheingabe** (Web Speech API / iOS-Diktierfunktion): z. B. *„Habe Rinderhüfte, TK-Erbsen und Lust auf etwas Französisches“*.
     - **Kühlschrank- / Zutaten-Foto-Upload:** Foto von verfügbaren Zutaten hochladen → Gemini Vision erkennt die Zutaten und schlägt 2–3 passende Gerichte vor.
     - **Schnelle Kontext-Chips (klickbar):** `15 Min. Home-Office`, `Thermomix`, `Familie & Kinder (2+2)`, `Kalt & Schnell`, `Low-Carb Abend`, `Rad-Carb-Loading`, `Französisch`, `Italienisch`, `Deutsche Landküche`.
   - **Ergebnis-Karte:** Passt Mengen und Makros automatisch an Marcus' heutigen Ziel- und Sportstatus an (inkl. separater Familien-Portionierung am Herd, falls `Familie & Kinder` aktiv ist).
   - **Direkt-Aktionen:** `Als Favorit speichern`, `Zutaten auf Einkaufsliste`, `Heute gegessen (Kompass)`.

4. **Favoriten-Bibliothek & Einkaufsliste (inkl. Google-Notizen-Transfer):**
   - **Persönliche Favoriten-Sammlung:** Durchsuch- und filterbare Sammlung aller gespeicherten Rezepte (vorbefüllt mit Marcus' bewährten Klassikern aus Abschnitt 5.4), inkl. dynamischem **Portions-Skalierer** (`1 Portion`, `2 Portionen + Meal-Prep`, `Familie 2+2`, `Gäste`).
   - **Abhakbare Einkaufsliste (Laufweg Edeka Matkovic, Höfingen):**
     - Sammelt Zutaten aus ausgewählten Rezepten oder dem Wochen-Speiseplan, fasst doppelte Zutaten intelligent zusammen und gruppiert sie automatisch nach den Abteilungen (`Obst & Gemüse`, `Fleisch & Fisch`, `Kühlung / Molki`, `Tiefkühlkost`, `Nudeln, Konserven & Trockensortiment`, `Vorrat prüfen`).
   - **Transfer-Aktion „An Google Notizen senden“:**
     - Da Google die Keep-REST-API für private Google-Konten sperrt, implementiert die App einen zuverlässigen, plattformoptimierten **1-Klick-Transfer** (konfigurierbare Direkt-URL zu Marcus' bestehender Einkaufsliste in den Einstellungen, z. B. `https://keep.google.com/#LIST/<note-id>`):
       - **Auf iPhone/iPad:** Button nutzt primär die **native Web Share API (`navigator.share`)** zum direkten Teilen in die Google-Notizen-App **plus** optionalen **iOS-Kurzbefehl-Deep-Link** und 1-Klick-Zwischenablage.
       - **Auf PC-Browser:** Button **`Für Google Notizen kopieren & Liste öffnen`** kopiert alle nicht-abgehakten Artikel als saubere, zeilengetrennte Liste (ohne störende Aufzählungszeichen, sodass Google Notizen beim Einfügen automatisch einzelne abhakbare Checkboxen erzeugt) in die Zwischenablage und öffnet direkt die hinterlegte Google-Notizen-Einkaufsliste im neuen Tab.

#### Tab 4: `Review & Coach` (Sonntags-Workflow, Papier-OCR & 3-köpfiges Beratergremium)
1. **Geführter Sonntags-Review-Flow:**
   - **Schritt A – Daten-Check:** Automatischer Abruf der Wochen-Zusammenfassung aus Intervals.icu (Garmin Tacx/Edge Workouts & Wellness), Apple-Health-Webhook (Withings-Körperwerte), den digitalen Quick-Logs/Tagesschaltern (`Büro`/`Home-Office`/`Familientag`), dem lockeren Küchen-Kompass sowie den 7-Tage-Wetter-/Verkehrs-Scores und freien Kalender-Slots der Folgewoche.
   - **Schritt B – Hybrid-Input & Papier-Upload:** Nutzung bereits digital geloggter Daten *und/oder* **Foto-Upload des ausgefüllten Papierplans** (Kamera direkt auf iPhone/iPad oder Drag-&-Drop am PC).
   - **Schritt C – Kurze Prüfmaske bei Papier-Upload (Fokus auf Unleserlichkeiten):**
     - QR-Code wird automatisch dekodiert → exakte Zuordnung zu `week_id` und `plan_id`.
     - Gemini Vision extrahiert alle handschriftlichen Felder aus Teil 1 & Teil 2 inkl. `confidence` (`high` | `medium` | `low`).
     - Felder mit `low`/`medium` Confidence werden prominent bernstein-/rot-markiert mit direktem Zoom-Ausschnitt des Fotos daneben (am PC Side-by-Side), damit Marcus Unleserlichkeiten in wenigen Sekunden korrigieren kann.
2. **Verbindlicher 4-Schritte-Ausgabe-Flow des 3er-Gremiums:**
   - **Medizinisches Veto-Banner (falls aktiv):** Klares, ruhiges Schutz-Banner von Dr. Weigl bei Infekt, Restsymptomen, Herz-Kreislauf-Warnsignal oder akuter ZNS-Erschöpfung.
   - **Bereich 1 — Individuelle Stellungnahmen:** 3 unterscheidbare Coach-Karten (**Mark Lauren**, **Tadej Pogačar**, **Dr. Tobias Weigl**).
   - **Bereich 2 — Gremiums-Diskussion & gegenseitiges Challengen:** Echter, pointierter Dialog als Gruppenchat über reale Zielkonflikte (Leistungshunger vs. Schlafschutz vs. Familien-Alltag vs. Muskelschutz).
   - **Bereich 3 — Gemeinsamer Befund der vergangenen Woche (Gepinnte Konsens-Karte):** Eindeutige, widerspruchsfreie Gesamtaussage (3–5 präzise Kernpunkte).
   - **Bereich 4 — Verbindlicher Plan für die kommende Woche (Gepinnte Aktions-Karte):** Umsetzbarer Wochenplan Mo–So (inkl. Indoor-/Outdoor-Entscheidungen, Parametern, Ernährungs-, Schlaf- & Gesundheits-Leitlinien).
     - Ein-Klick-Button: **`Wochenplan aktivieren & speichern`** (übernimmt den Plan in `Heute` und `Plan`, schaltet den DIN-A4-PDF-Export frei und bietet direkt `Passenden Wochen-Speiseplan in Küche erzeugen`).
3. **Freier Nachfrage- & Alltags-Chat:** Schnelle Rückfragen an das Gremium mit konsistenter Plan-Aktualisierung.

#### Tab 5: `Trends` (Langfristiger Nordstern & Journal-Archiv)
- Ruhige, Apple-Health-inspirierte Verlaufsdiagramme (`4W` / `12W` / `6M` / `Gesamt`) mit Fokus auf **gleitende Durchschnitte**:
  - **Nordstern Körper:** Gewicht (Richtung `78,5 kg`), Muskelmasse / FFM (Schutzlinie `66,5 kg`), KFA %.
  - **Nordstern Ausdauer:** FTP-Entwicklung (`174 W` → `200 W`), Ø Watt vs. Ø Puls (aerobe Effizienz), wöchentliche TSS.
  - **Kraft & Biomechanik:** Progression der Schlüsselübungen & RPE-Trend.
  - **Gesundheit, Schlaf, Küche & Alltag:** Schlafdauer/-qualität, Ruhepuls/HRV, „vor 20:00 Uhr“-Startdisziplin, Protein-/Ernährungs-Trefferquote, Korrelation mit `Büro` / `Home-Office` / `Familientag`.
  - **Journal-Archiv:** Chronologische Übersicht aller vergangenen Sprints (Befunde, Pläne & Scans).

#### Profil / Einstellungen
- **Integrationen:** Intervals.icu (Athlete-ID & API-Key / OAuth), Kalender Read-Only (Google OAuth `calendar.readonly` und/oder privater iCloud-ICS-Link), Apple Health Kurzbefehl (Webhook-URL + Bearer-Token + Kurzanleitung für Withings-Daten), **Google Notizen Einkaufslisten-URL** (für 1-Klick-Transfer).
- **Standort & Rennrad-Parameter:** Default Leonberg (`48.798, 9.013`) + GPS-Button, `minRideHours` (`2`), Outdoor-Score-Schwelle (`≥ 70`).
- **Nordstern, Küche, Alltag & Basisdaten:** Editierbare Ziele, Tages-Kalorienbudgets, Protein-Anker, Frühstücks-/Supplement-Defaults, Supermarkt-Abteilungsreihenfolge (Edeka Matkovic Höfingen), Übungskatalog & medizinische/orthopädische Hinweise.
- **Sicherheit & Betrieb:** Passkey-Verwaltung (iPhone, iPad, PC/Windows Hello), TOTP-Recovery, aktiver KI-Verbrauch / Monatskosten (`≤ 5 €`), manueller JSON-Datenexport.

---

## 3. Datenschnittstellen, Outdoor-Engine & KI-Orchestrierung

### 3.1 Intervals.icu (Garmin-Drehscheibe) & Apple Health Webhook (Withings)
- Automatischer Sync via Vercel Cron (2× täglich) + manueller „Jetzt synchronisieren“-Button.
- **Intervals.icu** (direkt mit Garmin Connect gekoppelt): Aktivitäten (Tacx & Edge Explore 2: Datum, reale Startzeit MEZ/MESZ, Sportart, Dauer, Distanz, TSS, IF, NP, Ø Watt, Warm-up-Watt Min 1–10, Ø/Max Puls, Zonen, Aktivitätskalorien, Laps) + Garmin-Wellness (Ruhepuls, HRV, Schlaf).
- **Apple Health Webhook (`POST /api/webhooks/apple-health`):** Geschützt durch gehashten Bearer-Token für einen iOS-Kurzbefehl zur zuverlässigen Übertragung von Withings-Messungen (Gewicht, KFA %, Muskelmasse/FFM).

### 3.2 Kalender Read-Only (Strikte Datenminimierung)
- Google Calendar (`https://www.googleapis.com/auth/calendar.readonly`) und/oder iCloud/ICS-Feed.
- **Datenschutz:** Extrahiert **ausschließlich `busy`/`free`-Zeitintervalle** der nächsten 7 Tage. Termintitel, Beschreibungen und Teilnehmer werden verworfen und **niemals** gespeichert oder an die KI gesendet.
- Konfigurierbare Schlafschutz-Sperrzeit (Seed: `20:00–06:00`).

### 3.3 Outdoor-Rennrad-Scoring-Engine (Stufe 2 – Aktive KI-Steuerung)
Implementiere serverseitig die exakte Scoring-Logik aus dem bestehenden Widget und verschneide sie mit freien Kalender-Slots:
- **Quellen:**
  - **Open-Meteo API** (kostenlos, kein Key): `https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}&hourly=precipitation,windspeed_10m,temperature_2m&daily=sunrise,sunset&timezone=auto&forecast_days=7` (Retry: 3 Versuche).
  - **TomTom Traffic Flow API** (Key ausschließlich in `process.env.TOMTOM_API_KEY`): `https://api.tomtom.com/traffic/services/4/flowSegmentData/absolute/10/json?point={lat},{lon}&key={KEY}`. Berechne `trafficRatio = Math.min(1.0, currentSpeed / freeFlowSpeed)`, Fallback `1.0`.
- **Stündliches Scoring (0–100 Punkte):**
  1. **Tageslicht (30 %, K.O.-Kriterium):** Gültig nur wenn `minOfDay >= sunrise + 30 min` und `minOfDay <= sunset - 30 min`. Sonst `score = 0`. Innerhalb: `sLight = 30`.
  2. **Regen (35 %, progressiver Malus):** `sRain = 35 * Math.max(0, 1 - Math.pow(rain / 3, 0.6))`
  3. **Wind (20 %, linear ab 20 km/h, 0 ab 40 km/h):** `sWind = 20 * Math.max(0, 1 - Math.max(0, wind - 20) / 20)`
  4. **Temperatur (10 %, Optimum 10–22 °C):** `10 <= temp <= 22` → `10`; `temp < 10` → `10 * Math.max(0, temp / 10)`; `temp > 22` → `10 * Math.max(0, 1 - (temp - 22) / 13)`.
  5. **Verkehr (5 %):** Aktuelle Stunde `5 * trafficRatio`; zukünftige Stunden Heuristik: Stoßzeit `(7..9 oder 16..19)` → `2.5`, sonst `5`.
  - Gesamtscore: `Math.min(100, Math.round(sLight + sRain + sWind + sTemp + sTraffic))`
- **Kalender-Verschneidung (Stufe 2):** Bestes zusammenhängendes Fenster `>= minRideHours` (Standard `2h`) vollständig innerhalb freier Kalender-Slots je Tag → strukturierte Übergabe an das Beratergremium (Outdoor bei Score `≥ 70`, sonst Tacx Indoor).

### 3.4 KI-Orchestrierung: 3er-Beratergremium & Küchen-Intelligenz (Budget ≤ 5 €/Monat)
- **Die drei fest verankerten Personas:**
  1. **Mark Lauren (Biomechanik, funktionelle Kraft & Alltagsdisziplin):** Direkt, klar, lösungsorientiert. Fokus auf Muskelschutz, 3s-Exzentrik, Rumpfstabilität, Ausgleich radspezifischer Verkürzungen und realistische Alltagsdisziplin.
  2. **Tadej Pogačar / Pogačar-Schule (Ausdauer, Zellphysiologie & Radsport):** Datengetrieben, präzise. Fokus auf Polarisierung (Z2-Disziplin, Warm-up < 95 W, gezielter Sweet Spot), Watt/Puls-Effizienz, Kadenz, TSS/IF, nachhaltige FTP-Entwicklung & Outdoor-/Indoor-Steuerung.
  3. **Dr. Tobias Weigl / DoktorWeigl (Evidenzbasierte Medizin, Ernährung, Schlaf & Gesundheit):** Ruhig, empathisch, streng evidenzbasiert, erklärt stets kurz das physiologische *Warum*. Fokus auf entzündungshemmende vollwertige Landküche, Blutzuckerstabilität, Darmgesundheit/Ballaststoffe, Mikronährstoffe, Schlafarchitektur, Stressregulation, Gelenk-/Immunprävention sowie Check-up-Hinweise. **Verbindliches MEDIZINISCHES VETO** bei Infekten, Restsymptomen, Herz-Kreislauf-Warnsignalen (Myokarditis-Schutz) oder akuter ZNS-Überlastung.
- **Strict Structured Outputs (JSON Schema / Zod):**
  - **Sonntags-Review (`gemini-2.5-pro`):** `medical_veto`, `step1_individual_statements` (exakt 3 Personas), `step2_council_discussion` (echter Zielkonflikt-Dialog), `step3_joint_findings`, `step4_weekly_plan` (inkl. `stoic_day_mantra` & `review_prompts`).
  - **Kantinen-Analyse (`gemini-2.5-pro` für Wochen-PDF / `gemini-2.5-flash` für Tages-Foto):** Extrahiert alle Gerichte, schätzt fehlende Makros (`kcal`, `protein_g`, `carbs_g`, `fat_g`, `confidence`), bestimmt den Tages-Gewinner passend zum heutigen Trainingsplan, nennt konkrete Salatbar-Ergänzungen, markiert Makro-Fallen und berechnet die Abend-Protein-Lücke.
  - **Ad-hoc-Rezept & Wochen-Speiseplan (`gemini-2.5-flash` / `pro`):** Liefert strukturiertes Rezept-JSON (`title`, `cuisine`, `prep_minutes`, `uses_thermomix`, `servings_mode`, `macros_marcus`, `ingredients_with_aisle`, `steps`, `family_portion_tip`, `coach_note`).
  - **Papier-OCR (`gemini-2.5-pro`):** Je Feld `{ value, confidence: "high" | "medium" | "low", uncertainty_note?: string }`.
  - **Tages-Briefing („Team-Funk“, `gemini-2.5-flash`):** Einmal täglich bzw. bei Tagesschalter-Wechsel generiert und in `daily_context` gecacht.
- **Kosten-Guardrail:** Logge Input-/Output-Tokens jedes Gemini-Calls in `ai_usage_logs`, zeige geschätzte Monatskosten in den Einstellungen und erzwinge ein serverseitiges Soft-/Hard-Limit (Warnung bei 4 €, Blockade bei 5 €).

---

## 4. Datenbank-Schema (Supabase PostgreSQL + RLS)

Erstelle SQL-Migrationen mit striktem **Row Level Security** auf jeder Tabelle (`auth.uid() = user_id`) sowie ein idempotentes Seed-Skript mit allen Initialdaten aus **Abschnitt 5**:
1. `user_settings`: `user_id` (PK), `display_name` (`Marcus`), Nordstern-Ziele (`target_weight_kg`, `min_ffm_kg`, `target_ftp_w`, `current_ftp_w`, `target_kfa_pct`), Ernährungs-Defaults, kulinarische Präferenzen, `google_keep_list_url`, `supermarket_aisle_order_json`, Standort-Koordinaten, `min_ride_hours`, `outdoor_score_threshold`, Standard-Wochentags-Kontexte, orthopädische & medizinische Hinweise, Theme-Präferenz.
2. `exercise_catalog`: `id`, `user_id`, `name`, `category` (`strength_a` | `strength_b` | `core_finisher` | `cooldown` | `alternative`), `order_index`, `default_sets`, `default_reps_or_duration`, `rest_seconds`, `current_load_or_level`, `target_progression`, `technique_cues`.
3. `daily_context`: `id`, `user_id`, `date` (unique per user), `day_mode` (`office` | `home_office` | `family_day`), `cached_team_funk_json`, `stoic_mantra`, `updated_at`.
4. `encrypted_integrations`: `id`, `user_id`, `provider` (`intervals_icu` | `google_calendar` | `icloud_ics` | `apple_health_webhook`), `encrypted_payload` (AES-256-GCM Ciphertext + IV + AuthTag), `last_synced_at`, `status`.
5. `daily_metrics`: `id`, `user_id`, `date` (unique per user), `weight_kg`, `body_fat_pct`, `muscle_mass_kg`, `hrv`, `resting_hr`, `sleep_hours`, `sleep_quality`, `active_kcal`, `source`.
6. `synced_workouts`: `id`, `user_id`, `external_id` (unique), `started_at`, `sport_type`, `duration_sec`, `distance_m`, `tss`, `intensity_factor`, `normalized_power`, `avg_watts`, `warmup_10m_avg_watts`, `avg_hr`, `max_hr`, `calories`, `raw_summary_json`.
7. `weekly_plans`: `id`, `user_id`, `sprint_number`, `week_id` (z. B. `2026-W51`, unique per user), `title`, `guidelines_line`, `status` (`draft` | `active` | `completed`), `medical_veto_json`, `joint_findings_json`, `nutrition_sleep_health_json`, `review_questions_json`, `printed_at`, `created_at`.
8. `planned_sessions`: `id`, `weekly_plan_id`, `user_id`, `date`, `day_label`, `modality`, `unit_label`, `details_compact`, `stoic_day_mantra`, `garmin_params_json`, `recommended_slot_json`, `completed`, `rpe`, `notes`, `compliance_kcal`, `compliance_protein`, `compliance_no_leftovers`, `linked_workout_id`.
9. `coach_sessions`: `id`, `weekly_plan_id`, `user_id`, `step1_statements_json`, `step2_discussion_json`, `follow_up_messages_json`, `created_at`.
10. `paper_scans`: `id`, `user_id`, `week_id`, `storage_path` (privater Bucket), `ocr_result_json`, `verified_at`.
11. `recipes`: `id`, `user_id`, `title`, `cuisine`, `meal_slot` (`breakfast` | `lunch` | `dinner` | `snack`), `prep_minutes`, `uses_thermomix`, `family_friendly`, `low_carb`, `servings_base`, `est_kcal`, `est_protein_g`, `est_carbs_g`, `est_fat_g`, `ingredients_json`, `steps_md`, `family_portion_tip`, `is_favorite`, `tags_json`, `created_at`.
12. `nutrition_plans`: `id`, `user_id`, `week_id`, `weekly_plan_id`, `days_json` (geplante Mahlzeiten je Tag abgestimmt auf Sport & Nordstern), `created_at`.
13. `canteen_menus`: `id`, `user_id`, `week_id`, `valid_from`, `valid_to`, `source_type` (`weekly_pdf` | `daily_photo` | `text`), `storage_path`, `parsed_days_json` (Gerichte inkl. KI-Makro-Schätzungen, Gewinner & Salatbar-Empfehlung), `created_at`.
14. `meal_logs`: `id`, `user_id`, `date`, `slot` (`breakfast` | `lunch` | `dinner` | `shake` | `snack`), `title`, `source` (`quick_preset` | `canteen` | `recipe` | `custom`), `recipe_id`, `est_kcal`, `est_protein_g`, `est_carbs_g`, `est_fat_g`, `created_at`.
15. `shopping_lists`: `id`, `user_id`, `title`, `status` (`active` | `archived`), `items_json` (Array `{ id, name, quantity, aisle, checked, source_recipe }`), `last_exported_to_keep_at`, `created_at`.
16. `ai_usage_logs`: `id`, `user_id`, `model`, `prompt_tokens`, `output_tokens`, `estimated_cost_eur`, `created_at`.

---

## 5. Initiale Seed-Daten (Marcus' Profil, Nordstern, Übungen, Küche & DIN-A4-Layout)

Initialisiere `user_settings`, `exercise_catalog`, `recipes` und die KI-System-Kontexte standardmäßig mit diesen exakten Ausgangsdaten (alle Werte später editierbar):

### 5.1 Athleten-Basis, langfristiger Nordstern & Rad-Leitlinien
- **Athlet:** `Marcus` | **Standort (Default Outdoor-Engine):** Leonberg, Deutschland (`lat: 48.798`, `lon: 9.013`, Zeitzone `Europe/Berlin`).
- **Langfristiger Nordstern (Richtung im eigenen Tempo, ohne Stress-Druck):**
  - **Gewicht:** Baseline ca. `80,5–81,2 kg` → Etappenziel `78,5 kg` (langfristiger Korridor `75,0–78,5 kg`).
  - **Muskelmasse (FFM):** Baseline ca. `66,43 kg` → **strikter Muskelschutz `> 66,5 kg`**.
  - **Körperfettanteil (KFA):** Baseline ca. `17,5–18,2 %` → kontinuierliche, gesunde Reduktion (langfristig `12–15 %`).
  - **FTP:** Aktuell `174 W` → Etappenziel `200 W` (langfristiger Korridor `220–230 W` im Einklang mit Familie, Job & Gesundheit).
- **Hardware:** Garmin Tacx Smart-Trainer (Indoor), Garmin Edge Explore 2 (Outdoor), Withings Waage (über Apple Health).
- **Zonen & verbindliche Rad-Regeln (Tadej Pogačar / Pogačar-Schule):**
  - **Warm-up-Schutzregel:** Erste **10 Minuten zwingend `< 95 W`** (verhindert vorzeitigen Glykolyse-Trigger und Blutzucker-Drop/Hungerast).
  - **Zone 2 / Z2+:** Aktuell `120–134 W` (Z2 locker `120–126 W`, Z2+ `124–134 W`), strikter Puls-Deckel `< 120–122 bpm`, Kadenz `85–90 rpm`, Dauer typisch `60–75 Min.`.
  - **Sweet Spot:** `3×10 Min.` bis `4×10 Min. @ 160–175 W` (~88–95 % FTP), `4 Min.` aktive Pause @ `85 W`, Kadenz `88–92+ rpm`.
  - **Schlafschutz-Anker:** Realer Rad-Start unter der Woche **vor 20:00 Uhr MEZ** (Schlafziel `≥ 7,5 Std.`, Schlafqualität `≥ 7/10`, Schlafenszeit vor `22:00–22:15 Uhr`).
  - **Go/No-Go-Regel (Dr. Weigl Veto):** Intensives Training (Sweet Spot / FTP-Test) ausschließlich bei 100 % Symptomfreiheit und stabiler Alltagsenergie.

### 5.2 Basis-Kalorien, Ernährung, Alltags-Routinen & Gesundheit (Dr. Tobias Weigl)
- **Aktuelle Tagesbudgets (gesunde Recomposition ohne Extrem-Diät):**
  - **Ruhetag:** `2.050–2.150 kcal` *(konfigurierbare strenge Defizit-Untergrenze `1.950 kcal` für dynamische Berechnung `Basis + Garmin-Aktivitätskalorien`)*.
  - **Krafttag:** `2.200–2.300 kcal`.
  - **Radtag:** `2.400–2.500 kcal`.
- **Protein-Anker (7/7 Tage):** `165–175 g/Tag` (absolutes Minimum `160 g/Tag`).
- **Feste Routinen & Quick-Presets für den Tages-Kompass:**
  - **Frühstück (6 von 7 Tagen):** `Skyr-Bowl` — 200 g Skyr (0–2 % Fett, mit Sprudelwasser/Milch cremig aufgeschlagen) + Haferflocken + Banane + Beeren + Nüsse + 1 EL Leinöl (`~550 kcal | ~30 g Protein`).
  - **Frühstück (Tag 7 / Ruhetag):** `Metabolismus-Rührei` — 3–4 Eier + wechselndes Gemüse (Champignons, Tomate, Paprika, Zucchini, Zwiebeln), optional mit körnigem Frischkäse & Dijon-Senf (`~340–480 kcal | ~28–50 g Protein`).
  - **Training-Shake:** `ESN Isoclear Whey` — 1 Portion (`30 g`) = `~82–105 kcal | 25 g Protein | 0 g Fett | 0 g Zucker` (1–2 Portionen an Trainingstagen).
- **Alltags-Rahmenbedingungen:**
  - **Büro (~3 Tage/Woche):** Kantine mit 3 Hauptgerichten + Salat- & Suppentheke; Wochenplan als PDF ohne Nährwerte oder Tages-Foto.
  - **Home-Office (~2 Tage/Woche):** Exakt **60 Minuten Gesamtfenster** (Küche laufen, kochen, essen, aufräumen, Espresso, Pause) → **max. 12–15 Min. aktive Kochzeit**; **Thermomix** vorhanden (Paralleltaktik & cremige Hüttenkäse-Emulsionen auf Stufe 8 als gesunder Sahne-Ersatz).
  - **Familie & Wochenende:** 2 Erwachsene + 2 Kinder; einfache Teller-Teilung am Herd; strikte **Kinderreste-Regel** (`0` ungetrackte Tellerreste).
  - **Stamm-Supermarkt (Einkaufslisten-Sortierung):** **Edeka Matkovic, Höfingen** — Abteilungsreihenfolge: `1. Obst & Gemüse`, `2. Fleisch & Fisch (Frischetheke)`, `3. Kühlung / Molki`, `4. Tiefkühlkost (TK)`, `5. Nudeln, Konserven & Trockensortiment`, `6. Vorrat prüfen`.
- **Kulinarik & Dr.-Weigl-Leitplanken:**
  - **Französische, italienische und deutsche Landküche** mit hochwertigen, frischen, möglichst unverarbeiteten Zutaten (Rummo / La Molisana Vollkorn-Pasta, körniger Frischkäse Magerstufe, Skyr, Rinderhüfte, Seelachs, Hähnchen/Pute, Linsen, TK-Erbsen/Edamame, Dijon-Senf, gutes Olivenöl).
  - **Carb-Timing vor Sweet Spot / FTP-Test:** `90–120 Min.` vor Belastung (ca. 18:00 Uhr) komplexe Kohlenhydrate.
  - **Stress-Fasten-Schutz:** Bei Arbeits-Notfällen keine Nulldiät → 60-Sekunden-Notfall-Anker (Skyr/Whey + Beeren/Hafer).
  - **Alkohol:** Standard `0 %`; bei Anlässen bewusste Grenze + 1:1 Wasser.

### 5.3 Exakter Übungskatalog & Equipment (Mark Lauren / Hypertrophie)
- **Equipment:** 2× Kurzhanteln (bis `12,5 kg` genutzt), Klimmzugstange, Dip-Möglichkeit, stabiler Esstisch (Tischrudern), stabiler Stuhl (Split Squats).
- **Standard-Wochenrhythmus:** Mo Rad Z2 + Core | Di GK Kraft A | Mi Rad Sweet Spot (+ optional Core) | Do Ruhetag (oder Backup für Di) | Fr Rad Z2 + Core | Sa Ruhetag (oder lockerer 40m Aero-Booster) | So GK Kraft B.
- **Technik-Grundregeln:** Strikte **3 Sekunden Exzentrik**, Abbruch bei technischem Versagen, stabile **Fuß-Dreipunktbelastung** beim Single-Leg Deadlift.
- **GK Kraft A (45 Min. – 4 Sätze, 120s Pause Klimmzüge, 90s sonst):**
  1. `Klimmzüge` — Aktuell: `4×9–10` | Ziel: `4×10` sauber bestätigen (frisch auf Platz 1).
  2. `Trizeps Dips` — Aktuell: `4×10` | Ziel: `4×10` → Progression `4×11`.
  3. `Bulgarian Split Squats` — `+12,5 kg Kurzhantel, 4×10–12/Seite` (3s Exzentrik, Stuhl).
  4. `Plank Pull-Through` (Anti-Rotation) — `4×45–60s`.
- **GK Kraft B (45 Min. – 4 Sätze, 120s Pause Klimmzüge, 90s sonst):**
  1. `Klimmzüge` — **Zwingend Position 1** (vor Deadlifts gegen Griffkraft-Vorermüdung): Ziel `4×10`.
  2. `Single-Leg Deadlift` — `+12,5 kg Kurzhantel, 4×10–12/Seite` (3s Exzentrik, Fußgelenk stabil).
  3. `Trizeps Dips` — Aktuell: `4×10` | Ziel: `4×11`.
  4. `Single-Leg Glute Bridge` — `4×10–12/Seite` (2–3s halten oben).
- **Core- & Antagonisten-Finisher nach Rad-Einheiten (8–12 Min., 2–3 Runden):** `Plank Taps` (45s), `Tischrudern gestreckt` (45s), `Hollow Hold` / `Schwimmer` (45s), `Side Plank` (45s).
- **Pflicht-Cool-Down (5 Min.):** Couch Stretch, Hamstrings-Stretch, Brustöffnung an der Wand, Bauchatmung (4s ein / 8s aus).
- **Erweiterter Block-Katalog:** `Tür-Ziehen (Let Me Ins)`, `T-Liegestütze`, `Schwimmer`, `Plank statisch`; Modi: `Leiter (1-2-3-4-3-2-1)`, `45/15`, `Stufenleiter (1–5)`, `AMRAP 20 Min.`, `Tabata-Cluster`.

### 5.4 Seed-Favoriten für `recipes` (Marcus' bewährte Klassiker)
Lege diese 8 erprobten Rezepte direkt als initiale Favoriten in der `recipes`-Tabelle an:
1. **Cremige Tomaten-Hüttenkäse-Pasta** *(Italienisch · 12 Min. · Thermomix · ~600 kcal | 45 g P)* — Rummo Pasta + pürierter körniger Frischkäse, passierte Tomaten, Parmesan.
2. **Grüne Erbsen-Edamame-Zitronen-Pasta** *(Italienisch · 12 Min. · Thermomix/One-Pot · ~660 kcal | 53 g P)* — Rummo Pasta, TK-Erbsen, TK-Edamame, Hüttenkäse, Bio-Zitrone, Basilikum, Kürbiskerne.
3. **Poulet à la Moutarde / Hähnchen-Champignon-Pasta (Lean)** *(Französisch · 15 Min. · Thermomix · Familie 2+2 · ~750 kcal | 82 g P)* — Hähnchenbrust, trocken geröstete Champignons, Hüttenkäse-Dijon-Senf-Emulsion, Babyspinat, Rummo Pasta.
4. **Französisches Bistro-Rührei mit Dijon-Frischkäse & Pilzen** *(Französisch · 10 Min. · Low-Carb · ~475 kcal | 50 g P)* — 3–4 Eier, 150 g körniger Frischkäse, Dijon-Senf, 200 g Champignons, Schnittlauch.
5. **Bretonischer Seelachs mit Senf-Kräuter-Kruste & Protein-Rahmspinat** *(Französisch · 20 Min. · Familie 2+2 · Low-Carb · ~410 kcal | 68 g P)* — 250 g Seelachsfilet, Skyr-Senf-Haube, TK-Blattspinat pur mit Hüttenkäse.
6. **Schwäbischer Senf-Rostbraten mit gedämpften Zwiebeln** *(Deutsch · Familie 2+2 · Low-Carb · ~440 kcal | 56 g P)* — 250 g magerer Rinder-Rostbraten, Senf-Rub, Rinderfond, grüne Bohnen/Wirsing (Spätzle für Familie).
7. **Französische Linsen-Thunfisch-Bowl mit Dijon-Dressing** *(Französisch · 5 Min. · Kalt · ~485 kcal | 64 g P)* — Puy-Linsen, Thunfisch im eigenen Saft, körniger Frischkäse, Gurke/Tomate, Dijon-Vinaigrette.
8. **Skyr-Beeren-Schale / Thunfisch-Ei-Rohkost-Teller** *(Abend-Protein-Anker · 5 Min. · ~330–515 kcal | 48–52 g P)* — Schnelle Lückenschlüsse fürs Tages-Proteinziel.

### 5.5 Initialer Start-Kontext für das Beratergremium
- Aktuelle Phase nach 10-Wochen-Aufbau & Erkältungspause: Fokus auf nachhaltige ZNS- und Schlafstabilität (`≥ 7,5 Std.`, reale Startzeit `< 20:00 Uhr MEZ`), Bestätigung von `4×10` Klimmzügen/Dips, ruhiges Fortschreiten Richtung Nordstern (`78,5 kg` bei `FFM > 66,5 kg` & `FTP 200 W`) — Gesundheit und Familiensystem haben stets Vorrang vor kurzfristigem Leistungsdruck.

### 5.6 Exaktes Feld-Layout des DIN-A4-Papier-Ausdrucks (PDF-Generator + OCR-Vorlage)
Das generierte PDF (`Tab: Plan → Wochenplan drucken`) teilt die ruhige Journal-Typografie von **Marcus Log**, muss **extrem kompakt ohne unnötige Leerzeilen auf 1 DIN-A4-Seite** passen und exakt folgende Struktur abbilden (zugleich striktes Zielschema für den Gemini-Vision-OCR-Parser):

1. **Kopfzeile (2-spaltig: links Journal-Kopf, rechts QR-Code `22×22 mm`):**
   - **Titelzeile (fett):** `[M] MARCUS LOG · Sprint {sprint_number}: {title} ({date_range})`
   - **Kompakte Leitlinien-Zeile:** `Leitlinien: Ruhetag: {kcal_rest} kcal | Krafttag: {kcal_strength} kcal | Radtag: {kcal_bike} kcal | Protein: {protein_target} g/Tag (7/7 Tage!) | Rad-WU (Min 1–10) zwingend <95 W | Rad-Start vor 20:00 Uhr MEZ | {weekly_special_rules}`
   - **QR-Code (oben rechts):** Kodiert `{"v":1,"week_id":"YYYY-Www","plan_id":"<uuid>","sprint":12}` mit kleinem Klartext-Label `KW {week} · #{sprint}` darunter.
2. **Teil 1: Tägliche Exekution & Protokoll (exakt 5 Spalten, 7 Zeilen Mo–So):**
   | Spalte | Breite (ca.) | Inhalt / Handschrift-Element |
   | :--- | :--- | :--- |
   | `Tag` | 11 % | Fett: `Mo TT.MM.` bis `So TT.MM.` |
   | `Einheit` | 16 % | Fett: Typ & Dauer (z. B. `Rad Z2+ (75m) + Core (12m)`, `GK Kraft A (45m)`, `Ruhetag`) |
   | `Exakter Ablauf, Übungen & Zielwerte` | 46 % | Kompakter Fließtext ohne unnötige Zeilenumbrüche inkl. Watt-/Puls-/Kadenz-Zielen, Übungen mit Sätzen/Wdh./Gewicht, Outdoor-Slot-Zeitfenster (falls Outdoor) und ggf. Carb-Timing |
   | `RPE` | 7 % | Zentriertes Handschrift-Kästchen `[ __ ]` (bei Ruhetag `[ -- ]`) |
   | `Feedback (Werte, Puls, Schlaf)` | 20 % | Saubere, gut beschreibbare Schreibzeilen (`________________________`) für handschriftliche Notizen |
3. **Teil 2: Wöchentliches Sprint Review (Sonntagabend, TT.MM.) — exakt 5 kompakte Zeilen mit Checkboxen `[ ]` und Eintragsfeldern `[ __ ]`:**
   - **1. Ernährung:** `Kalorien-Ziel: [ __ ] / 7 Tage | Protein (165–175 g): [ __ ] / 7 Tage | Kinderreste: [ ] 100 % sauber [ ] [ __ ]x rückfällig | Alkohol: [ ] 0 % [ ] Abgewichen`
   - **2. Gesundheit, ZNS & Schlaf:** `100 % symptomfrei: [ ] Ja [ ] Nein | Ø Schlafdauer (Ziel ≥7,5h): ____ Std. | Schlaf-Qualität (1–10, Ziel ≥7): [ __ ] | Energie: [ ] Stabil [ ] Erschöpft [ ] Tief | Ruhepuls: [ ] Gesunken [ ] Stabil [ ] Erhöht`
   - **3. Disziplin-Check:** `Alle Radeinheiten vor 20:00 Uhr MEZ gestartet & Dauer eingehalten?: [ ] Alle [ ] Teilweise [ ] Nein`
   - **4. Performance-Check (`{dynamische Wochen-Schlüsselfrage Rad}`):** `________________________________________________`
   - **5. Kraft & Orthopädie (`{dynamische Wochen-Schlüsselfrage Kraft/Gelenke}`):** `________________________________________________`
   - **Footer (1 Zeile klein):** `Sonntagabend: Blatt in Marcus Log (Tab „Review & Coach“) abfotografieren – QR-Code ordnet Woche automatisch zu. Garmin- & Withings-Daten werden automatisch geladen.`

---

## 6. Security, Senior-Dev-Standards & Autonomer Betrieb

### 6.1 Authentifizierung & Zugriffskontrolle (iPhone, iPad & PC)
- **Passkeys (WebAuthn):** Face ID / Touch ID auf iPhone & iPad sowie **Windows Hello** bzw. **Cross-Device QR-Passkey** am PC-Browser (mit dem iPhone scannen, sofort angemeldet) + **TOTP-MFA** als robuster Fallback (insbesondere falls ein Firmen-PC Bluetooth/USB-Passkeys einschränkt).
- **Hard Single-User Allowlist:** Öffentliche Registrierung deaktivieren. Middleware und API-Routen prüfen strikt gegen `process.env.ALLOWED_USER_EMAIL` / `ALLOWED_USER_ID` — jeder andere Account wird serverseitig mit `403 Forbidden` abgewiesen.
- **Session-Sicherheit:** `HttpOnly`, `Secure`, `SameSite=Lax` Cookies; automatische Token-Rotation.

### 6.2 Application Security & Defense-in-Depth
- **Secret-Management:** Alle API-Keys (`GEMINI_API_KEY`, `TOMTOM_API_KEY`, `ENCRYPTION_MASTER_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) liegen ausschließlich in Server-Env-Vars, niemals mit `NEXT_PUBLIC_`.
- **Token-Verschlüsselung:** Alle in der DB abgelegten OAuth-/API-Tokens werden vor dem Schreiben mit `AES-256-GCM` verschlüsselt.
- **Security Headers (`next.config.ts`):** Strikte `Content-Security-Policy` (CSP), `Strict-Transport-Security` (HSTS), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`.
- **Input/Output-Schutz:** Jede API-Route validiert Payloads mit Zod; Upload-Limits & MIME-Prüfung für Fotos/PDFs; Schutz vor Prompt Injection durch strikte Trennung von System-Prompts und User-/OCR-/PDF-Daten sowie strikte JSON-Schema-Validierung der KI-Antworten.
- **Rate Limiting:** Schutz aller KI-, Sync- und Webhook-Endpunkte vor Missbrauch/Loops.
- **Privacy-by-Design:** Keine PII, Tokens oder Gesundheitswerte in Server-Logs; hochgeladene Fotos & Kantinen-PDFs liegen in privaten Storage-Buckets mit kurzlebigen Signed URLs (und optionalem Auto-Cleanup).

### 6.3 Stabiler Betrieb, Auto-Patching & Threat Intelligence
Richte das Repository direkt mit folgenden Produktions-Workflows ein:
1. **CI-Quality-Gate (`.github/workflows/ci.yml`):** Läuft bei jedem PR und Push:
   - `npm run typecheck` (TypeScript)
   - `npm run lint` (ESLint)
   - `npm run test` (Vitest Unit-Tests für Scoring-Engine, Kalender-Verschneidung, Ernährungsrechner, Einkaufslisten-Aggregation, Tageszeit-Priorisierung, Encryption, Zod-Schemas)
   - `npm audit --audit-level=high`
   - GitHub **CodeQL** Static Application Security Testing (SAST).
2. **Automatisches Safe-Patching (`renovate.json`):**
   - Prüft täglich alle npm-Dependencies & GitHub Actions gegen CVE-/OSV-Datenbanken.
   - **Auto-Merge ausschließlich für Patch- und Minor-Updates (insbesondere Security-Fixes)** nach 100 % grünem CI-Lauf → Vercel deployt automatisch mit Zero-Downtime.
   - **Major-/Breaking-Updates** öffnen einen dokumentierten PR ohne Auto-Merge (Stabilitätsschutz).
3. **Automatische Cyber-Security Web-Recherche (`.github/workflows/security-intel.yml`):**
   - Wöchentlicher Cron-Workflow (und manuell auslösbar): Prüft OSV / CISA KEV und nutzt die **Gemini API mit Google Search Grounding** gezielt für den konkreten Stack (`Next.js`, `React`, `Supabase`, `Vercel`, `WebAuthn`). Bei High/Critical-Treffern wird automatisch ein priorisiertes GitHub-Issue angelegt.
4. **Health-Check & Resilienz:**
   - `/api/health` Endpoint prüft DB-Erreichbarkeit und App-Status (ohne sensible Details preiszugeben).
   - Graceful Degradation: Fällt TomTom aus → Traffic-Fallback `1.0`; fällt Kalender aus → Wetter-Scoring läuft weiter; fällt Open-Meteo aus → Retry + Cache-Fallback.

---

## 7. Schrittweiser Umsetzungsplan für Antigravity (5 Meilensteine)

Arbeite das Projekt strukturiert in 5 Meilensteinen ab und verifiziere jeden Meilenstein mit Tests und Build-Check (`npm run build`), bevor du zum nächsten übergehst:

1. **Meilenstein 1 – Fundament, Multi-Device-Auth, Seed-Daten & Marcus-Log UI-Shell:**
   - Next.js + Tailwind + shadcn/ui + PWA-Setup (`manifest.json`, `[M]`-Icons, iOS Safe Areas, warmes Papier-Weiß / tiefes Graphit Light/Dark-Theme).
   - Vollwertiges Responsive Layout: 5-Tab Bottom-Bar (iPhone), Sidebar + Split-View (iPad & PC-Desktop `≥ 1280 px`), Command Palette (`Strg/Cmd + K`).
   - Supabase Schema (alle 16 Tabellen) + RLS-Migrationen + AES-256-GCM Helper + Seed-Skript mit allen Initialdaten aus Abschnitt 5 (`user_settings`, `exercise_catalog`, 8 Seed-`recipes`).
   - Passkey-Login (Face ID / Windows Hello / Cross-Device QR) + TOTP-Fallback + Single-User-Allowlist + Security Headers.
2. **Meilenstein 2 – Datenbrücken, Alltagslogik & Outdoor-Engine (`Heute` & `Plan`):**
   - Portierung & Unit-Testing der Open-Meteo + TomTom Scoring-Engine (Default Leonberg).
   - Read-Only Kalender-Integration (Google OAuth + ICS-Parser, nur Free/Busy) + Verschneidung mit Scoring-Engine.
   - Intervals.icu Sync + Apple Health Webhook (Withings) + Vercel Cron Setup.
   - Vollständige Umsetzung von Tab `Heute` (tageszeitabhängige Priorisierung, Tagesschalter `Büro`/`Home-Office`/`Familientag`, Nordstern-Leiste, 10-Sekunden-Quick-Log, schlanker Ernährungskompass, gecachter Team-Funk) und 7-Tage-Rennrad-Radar in Tab `Plan`.
3. **Meilenstein 3 – `Küche` (Ganzheitliches Ernährungs-Modul & Google-Notizen-Transfer):**
   - Wochen-Ernährungsplan-Generator (gekoppelt an aktiven Trainingsplan + Nordstern-Fortschritt + Alltag).
   - Kantinen-Berater: Drag-&-Drop / Foto / Screenshot / **Wochen-PDF-Upload (ohne Nährwerte → KI-Makro-Schätzung)** + Tages-Gewinner + Salatbar-Tipp + 1-Klick-Übernahme in den Tages-Kompass.
   - Ad-hoc-Rezeptgenerator: Freitext/Spracheingabe + Kontext-Chips + **Kühlschrank-/Zutaten-Foto-Upload (Gemini Vision)** + Familien-Portionierung.
   - Favoriten-Bibliothek (inkl. Portions-Skalierer) + abhakbare Einkaufsliste (Laufweg Edeka Matkovic Höfingen) + **1-Klick-Transfer zu Google Notizen** (Mobile Web Share / iOS Shortcut + PC Clipboard-Checklist-Format & Direct-Open zur Einkaufslisten-URL).
4. **Meilenstein 4 – 3er-Beratergremium, Papier-OCR & Exaktes 1-Seiten-DIN-A4-PDF (`Review & Coach`):**
   - 1-Seiten-DIN-A4-PDF-Generator im Marcus-Log-Journal-Stil exakt nach Abschnitt 5.6 inkl. QR-Code (`week_id`, `plan_id`, `sprint`) & Browser-Druckvorschau (`Strg/Cmd + P`).
   - Foto-Upload (Kamera / Drag-&-Drop) + QR-Decoder + Gemini Vision OCR exakt gemappt auf Teil 1 & Teil 2 + Side-by-Side-Prüfansicht mit Hervorhebung unleserlicher Felder (`low`/`medium` Confidence).
   - Gemini 3er-Gremiums-Engine (**Mark Lauren**, **Tadej Pogačar**, **Dr. Tobias Weigl** inkl. Medizinischem Veto & verbindlichem 4-Schritte-Ablauf) + Nachfrage-Chat + Token-/Budget-Tracking (`≤ 5 €`).
5. **Meilenstein 5 – Nordstern-Trends, Hardening & Autonomer Betrieb:**
   - Tab `Trends` mit ruhigen Apple-Health-Charts (Gewicht, FFM-Schutzlinie, KFA, FTP/Puls, Kraft-Progression, Schlaf/Küche/Alltag) & Journal-Archiv.
   - Rate Limiting, End-to-End Smoke-Tests (Mobile & Desktop-Browser), `/api/health`.
   - Einrichtung von `renovate.json`, `.github/workflows/ci.yml` (inkl. CodeQL) und `.github/workflows/security-intel.yml`.
   - Kompakte `SETUP.md` mit allen Umgebungsvariablen und Einmal-Schritten (Supabase, Vercel, Google Cloud 5-€-Budget-Cap, Intervals.icu, Apple-Health-Kurzbefehl, Google-Notizen-Listen-URL, Passkey-Registrierung für iPhone/iPad/PC).