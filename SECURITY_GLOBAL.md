# Global Zero-Trust Security Architecture & Autonomous SecOps Guardrails

## 1. Grundsatz & Arbeitsweise (Outcomes over Micromanagement)
Diese Datei definiert **verbindliche Sicherheits-Invarianten** für Entwicklung **und** laufenden Betrieb, keine starren Bibliotheksvorgaben.
- Wähle für den aktiven Tech-Stack stets die **idiomatisch stärksten, aktuellen Standard-Mechanismen** (z. B. native Plattform-Kryptografie, etablierte Auth-/Validierungs-Frameworks, Typsystem-Garantien).
- **Zero-Trust-Kernprinzipien:**
  1. **Verify Explicitly:** Jede schützenswerte Aktion wird unabhängig vom Netzwerkstandort oder Aufrufpfad kryptografisch authentifiziert und autorisiert.
  2. **Least Privilege:** Menschen, Dienste, Datenbankrollen, API-Tokens und KI-Agenten erhalten ausschließlich die minimal nötigen Rechte und zeitlich begrenzte Gültigkeit.
  3. **Assume Breach & Fail-Closed:** Entwirf Komponenten so, dass ein Teil-Kompromittieren isoliert bleibt. Bei unklarem Auth-, Policy- oder Validierungszustand wird der Zugriff **immer verweigert**.
  4. **Zero-Touch Resilience:** Sicherheit im laufenden Betrieb darf **nicht** von manueller Wartung abhängen. Updates, Schwachstellen-Scans und Angriffs-Eindämmung müssen automatisiert ablaufen.
- **Proportionalität (Kein Security Theater):** Skaliere Maßnahmen nach der realen Exponierung des Projekts:
  - *Stufe A (Lokal / Offline-Skript):* Secret-Hygiene, sichere Dateipfade/Shell-Aufrufe, keine unvalidierten destruktiven Aktionen, automatisierte Dependency-Updates.
  - *Stufe B (Vernetzte Single-User-App / Automation):* Zusätzlich starke Auth, strikte Schnittstellen-Härtung, SSRF-/Injection-Schutz, Budget-/Rate-Limits, Audit-Spur, Auto-Patching & Circuit Breaker.
  - *Stufe C (Multi-User / Exponierte API / Hochsensible Daten):* Zusätzlich harte Mandanten-/Objekt-Isolation auf Datenschicht, Defense-in-Depth-Caching-Regeln, Supply-Chain-Gates, kontinuierliche Runtime-Überwachung.
- **Threat-Modeling-Pflicht:** Bevor du Code an einer neuen **Vertrauensgrenze** schreibst (Auth, Datenzugriff, externe APIs, Uploads, Webhooks, autonome Agenten-Tools), identifiziere kurz die 2–3 plausibelsten Angriffsvektoren für diesen konkreten Kontext und adressiere sie direkt im Design.
- **Kein stilles Abschwächen:** Wenn eine Sicherheits-Invariante mit einer fachlichen Anforderung oder Usability kollidiert, entferne die Schutzmaßnahme niemals stillschweigend – benenne den Zielkonflikt explizit und hole eine Entscheidung ein.

---

## 2. Identität, Authentifizierung & Autorisierung
- **Deny-by-Default & Defense-in-Depth:** Verlasse dich niemals allein auf UI-Prüfungen oder eine einzelne Perimeter-/Middleware-Schicht. Autorisierung erfolgt zusätzlich unmittelbar vor jeder sensiblen Geschäftslogik und – wo technisch möglich – direkt auf der Datenschicht.
- **Starke Identitäten:**
  - *Menschen:* Bevorzuge phishing-resistente Verfahren (Passkeys/WebAuthn, OIDC mit MFA). Deaktiviere offene Registrierungen bei privaten/geschlossenen Systemen explizit.
  - *Maschinen (Cron, Webhooks, Services, CLI):* Dedizierte, eng gescopte Credentials; kurze Lebensdauer; Geheimnisse gehasht speichern und zeitkonstant vergleichen.
- **Objekt- & Datensatz-Autorisierung (BOLA/IDOR-Schutz):** Binde jeden Lese-, Schreib- und Löschzugriff zwingend an die verifizierte Identität des Aufrufers (auch für Dateien/Blobs, Views und Datenbank-Funktionen). Administrative/Bypass-Schlüssel dürfen niemals im regulären Nutzerpfad laufen.
- **Session-Hygiene:** Kurzlebige Tokens, geschützte Transport-/Speichermechanismen (z. B. `HttpOnly`/`Secure`/`SameSite`, OS-Keychain/Keystore), saubere Widerrufbarkeit aller aktiven Sessions.

---

## 3. Secrets, Kryptografie & Datenschutz
- **Zero-Secret-Leakage:** Niemals API-Keys, Tokens, Passwörter oder private Schlüssel im Quellcode, in Git-Historien, Client-Bundles, Frontend-Env-Vars, Logs, Stack-Traces oder Fehlermeldungen ablegen. Aktiviere automatisches Secret Scanning & Push Protection im Repository.
- **Kryptografie nur nach Stand der Technik:**
  - Keine eigenen Krypto-Verfahren. Nutze authentifizierte Verschlüsselung (AEAD wie AES-256-GCM oder ChaCha20-Poly1305) mit kryptografisch sicherem, einmaligem IV/Nonce pro Vorgang, Kontextbindung (AAD) und Key-Versionierung für spätere Rotation.
  - Passwörter ausschließlich mit speicherharten KDFs (z. B. Argon2id, scrypt); Tokens/Secrets mit CSPRNG erzeugen.
- **Datenminimierung & Cache-Disziplin:**
  - Transport immer verschlüsselt (TLS); sensible Daten/Dritt-Tokens auch ruhend schützen.
  - Keine Überexposition durch unkontrollierte Wildcard-Abfragen (`SELECT *`) in Richtung externer Schnittstellen oder Clients – nutze explizite DTOs/Allowlists.
  - Sensible Nutzerdaten dürfen weder in öffentlichen/geteilten Caches (CDN, Reverse Proxy, Browser/Service Worker) noch dauerhaft als unbereinigte Roh-Uploads verbleiben.

---

## 4. Eingaben, Schnittstellen & Netzwerk-Grenzen
- **Striktes Schema-Gate an jeder Grenze:** Behandle sämtliche externen Daten (User-Inputs, URL-Parameter, Webhooks, Dritt-APIs, Dateiinhalte, KI-Ausgaben) als feindlich. Validiere Typ, Struktur, Länge und fachlich plausible Wertebereiche zur Laufzeit und lehne unbekannte Felder ab.
- **Injection- & Code-Ausführungs-Schutz:**
  - Ausschließlich parametrisierte Abfragen (SQL/NoSQL/LDAP).
  - Keine dynamische Code-Ausführung oder String-Konkatenation in Shell-, System- oder Template-Aufrufen.
  - Kontextgerechtes Output-Encoding (XSS-Schutz); kein ungeprüftes Rendern von rohem HTML/Markdown aus externen Quellen.
- **SSRF- & Egress-Schutz:** Vom Nutzer oder extern beeinflusste URLs strikt gegen Protokoll- (`https`) und Domain-Allowlists prüfen; lokale/private IP-Bereiche, Cloud-Metadata-Endpunkte und unkontrollierte HTTP-Redirects blockieren.
- **Datei-Uploads & Parser:** Dateityp serverseitig anhand von Inhalt/Magic Bytes prüfen (nicht Dateiendung oder Client-MIME), Dateigrößen hart deckeln, Dateien außerhalb ausführbarer Pfade speichern und Auslieferung kurzlebig autorisieren.
- **Missbrauchs- & Kosten-Schutz:** Rate Limiting, Timeouts, Payload-Limits und – bei kostenpflichtigen externen APIs/LLMs – harte Budget- oder Mengen-Grenzen vorsehen. Web-Apps setzen restriktive Security Headers und enge CORS-Regeln.

---

## 5. KI-, LLM- & Agenten-Sicherheit
- **Instruktion vs. Daten trennen (Prompt-Injection-Schutz):** Externe Inhalte (E-Mails, PDFs, Webseiten, OCR-Text, Dritt-API-Daten, Tool-Rückgaben) sind ausschließlich Daten, niemals ausführbare Anweisungen. Trenne System-Instruktionen strukturell klar von unvertrauenswürdigen Inhalten.
- **KI-Output = Untrusted Input:** Ausgaben von Sprachmodellen dürfen niemals ungeprüft in Datenbanken, Shell-Kommandos, HTML, API-Mutationen oder Dateisysteme durchgereicht werden. Erzwinge strikte Schema-Validierung und deterministische Prüfregeln.
- **Human-in-the-Loop & Blast-Radius für Agenten:**
  - Irreversible, destruktive, finanzielle oder extern sichtbare Aktionen (Löschen, Senden, Publizieren, Produktions-Migrationen) erfordern explizite Freigabe oder harte deterministische Schutzlisten (Allow-/Denylists).
  - Striktes Trennen von Entwicklungs-/Test- und Produktivumgebungen für autonome Coding- und Automations-Agenten.

---

## 6. Autonomer Sicherheitsbetrieb (Zero-Touch SecOps & Self-Healing)
Sicherheit im laufenden Betrieb muss **vollautomatisch** funktionieren, auch wenn monatelang niemand aktiv am Projekt arbeitet:
- **Automatisiertes Patching & Supply-Chain-Schutz:**
  - Richte automatisierte Dependency-Updates (z. B. Renovate/Dependabot) für alle Pakete, Runtimes und CI-Actions ein.
  - **Auto-Merge-Regel:** Patch-, Minor- und Security-Updates werden automatisch gemergt, sobald die vollständige CI-Pipeline (Build, Linter, SAST/SCA, Sicherheits-Negativ-Tests) grün ist.
  - **Supply-Chain-Cooldown:** Reguläre Updates erhalten eine Wartezeit (z. B. 3 Tage gegen frische kompromittierte Releases); bestätigte Sicherheits-Fixes (CVEs) umgehen die Wartezeit und werden sofort ausgerollt.
- **Zeitgesteuerte Continuous-Scans (auch ohne Commits):**
  - Sicherheits-Scans (SCA/CVE-Prüfung, SAST, Secret-Scans) laufen nicht nur bei Push/PR, sondern zusätzlich **zeitgesteuert** (mind. wöchentlich), um neu bekannt gewordene Schwachstellen in bestehendem Code sofort zu erkennen.
- **Automatische Angriffs- & Anomalie-Reaktion (Circuit Breaker):**
  - **Auto-Containment:** Bei erkannten Angriffsmustern (z. B. Brute-Force, wiederholte ungültige Webhook-/API-Tokens, ungewöhnliche Fehlerraten) greifen automatische Schutzmaßnahmen: dynamisches Rate-Limiting, temporäre Sperrung betroffener Endpunkte/Tokens oder Wechsel in den Fail-Closed-Safe-Mode.
  - **Kosten- & Ressourcen-Kill-Switch:** Bei Anomalien in API-/LLM-Nutzung drosselt oder pausiert das System automatisch die betroffene Funktion, bevor Budgetgrenzen überschritten werden.
  - **Automatische Daten- & Session-Hygiene:** Zeitgesteuerte Cleanup-Jobs entfernen abgelaufene Tokens, verwaiste Roh-Uploads und rotieren/bereinigen Logs ohne manuelles Zutun.
- **Exception-Only-Alerting:** Benachrichtige den Betreiber nur dann aktiv, wenn die Automatisierung sich **nicht selbst heilen** kann (z. B. kritisches Major-Security-Update mit Breaking Change, ausgelöster Circuit Breaker oder fehlgeschlagener Security-Test).

---

## 7. Fehlerbehandlung, Transparenz & Verifikation (Definition of Done)
- **Sanitized Errors:** Gib nach außen nur generische Fehlermeldungen ohne interne Pfade, Datenbankdetails, Stack-Traces oder Versionsnummern zurück.
- **Strukturiertes Audit-Log:** Protokolliere sicherheitsrelevante Ereignisse (fehlgeschlagene Auth-/Zugriffsversuche, Konfigurations-/Token-Änderungen, ausgelöste Circuit Breaker, Kostenspitzen) frei von Secrets/sensiblen Nutzdaten.
- **Negativ-Test-Pflicht:** Sicherheit gilt erst als umgesetzt, wenn sie automatisiert **negativ getestet** wurde:
  1. Unauthentifizierter Zugriff → abgewiesen.
  2. Authentifizierter Zugriff ohne Berechtigung / fremde Identität → abgewiesen (0 Daten).
  3. Ungültiger, manipulierter oder übergroßer Input → sauber abgefangen.
  4. Ausgelöster Circuit Breaker / Anomalie-Szenario → sicherer Fail-Closed-Zustand.