# Arbeitsstand (laufend gepflegt)

## Aktuell: Version 3.10 (14.11.2026)
- 3.10: Schreibwerkstatt (10 Aufgaben A2/B1, Musterlösungen, `content/pisanie/tasks.py` → `data-pisanie.json`), KI-Korrektur über `ps-chat` mode "write", KI-Gespräch auf B1 für Szlak 3 (`cefr`). **Beim Nutzer:** neue ps-chat-Funktion auf den Server kopieren + Edge-Functions neu starten (docs/KI_GESPRAECH.md → Aktualisieren). Musterlösungen von Magdalena prüfen lassen (Prüfmodus → Pisanie).
- Nächste sinnvolle Schritte (Roadmap Etappe 2–4): Hördialoge je Ort mit Fragen; Fortschrittsanzeige „Weg zu B1“; Szlak 4 erst nach Prüfung von Szlak 3.

## Version 3.9 (14.11.2026)
- Inhalt: 40 Orte (Szlak 1 A1: 16, Szlak 2 A2: 12, Szlak 3 B1: 12 mit Buch „Klucz z Wieliczki“), B1-Probeprüfung, Urkunde je Szlak, Tagesrunde, Serie mit freiem Tag pro Woche. Details: docs/AENDERUNGSPROTOKOLL.md.
- Stimmen: Piper Gosia/Darek (audio/<stimme>/<schlüssel>.mp3); Muttersprachler-Aufnahmen in audio/native/ haben Vorrang (voices.json → native).
- **Aufnahmen Magdalena:** Leselisten docs/aufnahmen/paket1–3 (PDF/HTML). Sprachmemos → Ordner feedback/aufnahmen → `python3 tools/audio_split.py <paket> <unit-id> <datei>` (ordnet auch Wiederholungen über die Satzlänge zu; Probe: tests/audio_split_test.py). Danach audio/native/ + audio/voices.json committen, Andre lädt hoch. Vorher: schriftliche Zustimmung (docs/PRUEFUNG_MAGDALENA.md) und Hinweis im Impressum/Datenschutz.
- Prüfung: Sopot vollständig geprüft (Magdalena), Badge „geprüft“ aus data.json → reviewed (tools/review_apply.py).
- **Beim Nutzer offen:** deploy/supabase_ps_progress_backup.sql und supabase_ps_review_status.sql ausführen (falls noch nicht), Testzeilen in ps_feedback und Test-Konten löschen.
- Git auf Andres PC: ohne Löschrecht bleiben .lock/tmp_obj-Dateien liegen → nach jedem Commit nach _archiv/git_tmp verschieben.

## Aktuell: Version 3.1 (28.10.2026, nachts)
- 3.0 ist live (Andre hat hochladen.bat ausgeführt). GitHub-Check von 3.0 war rot: Tour-Fenster blieb über Spielen liegen → in 3.1 behoben, in frischer Kopie von GitHub zweimal grün getestet.
- KI-Gespräch gebaut (Client + deploy/functions/ps-chat + deploy/supabase_ps_chat.sql + docs/KI_GESPRAECH.md). **Beim Nutzer offen:** SQL ausführen, Groq-Schlüssel holen, Funktion in den Ordner der Edge Functions legen, LLM_*-Variablen setzen, Dienst neu starten. Danach Anbieter in datenschutz.html konkret nennen.
- Prüfmodus-Fehler behoben (lang 'pl' → Tabelle erlaubt nur de/en).
- B1-Vorschlag: docs/ROADMAP_B1.md (Entscheidungen beim Nutzer).
- Hochladen: Die Linux-Umgebung hat keine GitHub-Anmeldung → Commits lokal, Andre lädt per Doppelklick auf hochladen.bat hoch.

## Version 3.0 (28.10.2026)
- Auftrag (27.10.): alle Vorschläge umsetzen (Aufräumen, GitHub-Checks, Sprecherform, Aussprache je Wort, Prüfmodus, Konjugation, Themenpakete, Stimmen, Wochenrückblick, Kalender, Nachladen, Szlak 2). KI-Gespräch: erst nach Live-Gang, morgen. Ziel des Nutzers: **B1** → Vorschlag für den weiteren Weg kommt als docs/ROADMAP_B1.md.
- Nutzerwunsch Themen: Orte mit Alltagsthemen (z. B. Arzt) UND alternative Ansicht „Nach Thema“ → umgesetzt als zweite Ansicht auf dieselben Lektionen (keine Kopien).
- KI-Recherche: Handy-KI (Gemini Nano/Prompt API) nur Desktop-Chrome, kein Polnisch → nein. Gemini-Gratisstufe für EU-Nutzer nicht erlaubt; Mistral gratis nur Firmen + Training. Plan: anbieterneutrale Supabase-Edge-Function (OpenAI-kompatibel: Groq gratis zum Start, später Gemini Flash-Lite/Ministral für ca. 0,1–0,4 Cent pro Gespräch), Tageslimit pro Konto, nur mit Anmeldung.
- Supabase: Tabellen ps_progress und ps_feedback existieren (anon-Abfrage → 42501 permission denied = Tabelle da, RLS greift).
- Arbeitsweise: Arbeitskopie in der Cloud (/mnt/user-data/outputs/PolskiSzlak), Inhalte als Python-Module (Scratchpad content/s2a.py, s2b.py, packs.py, extras.py, verbs.py) eingemischt; danach in den Projektordner zurückgeschrieben.
- Reihenfolge der Einheiten in data.json: Szlak 1 (12) → Szlak 2 (12, "r": 2) → Pakete ("pack": 1). content_check prüft das.
- Offen: KI-Gespräch (morgen), B1-Roadmap, polnische Inhalte von Szlak 2 gegenlesen lassen (Prüfmodus!), optional GitHub-Secrets für „nur bei Grün veröffentlichen“.


> Wird während jeder Session fortgeschrieben, damit bei einer Kontext-Komprimierung nichts verloren geht.
> Neue Session: zuerst diese Datei + docs/CLAUDE_SESSION_STARTER.md lesen.

## Verlauf: Version 1.3 (18.10.2026)

### Aufträge des Nutzers (wörtlich zusammengefasst)
1. „Zu wenige Fragen überall, z. B. die Fälle. Gehe auf 100 Fragen, wo möglich; auch Memory oder weitere Kategorien.“
2. 1-gegen-1 wie bei GeoQuest → gewählt: **Variante B „Duell-Code“** (jeder am eigenen Handy, gleicher Code = gleiche Fragen, kein Server, App bleibt offline).
3. **WICHTIG:** „Es müssen die gleichen Fragen sein – damit gab es bei GeoQuest lange Probleme.“
4. „Schreibe immer alles auf, damit bei einer Komprimierung nichts verloren geht“ → diese Datei.
6. **Danach (wenn alles live ist):** Variante A als NEUES Spiel bauen = geteilter Bildschirm an EINEM Handy
   (Handy liegt zwischen zwei Leuten, obere Hälfte 180° gedreht, gleiche Frage für beide, wer zuerst richtig tippt, bekommt den Punkt).
5. Danach alles im WLAN online: `serve_local.bat` ausführen (http://192.168.178.52:8788).
7. „Prüfe, ob wirklich die gleichen Fragen da sind – das Familienduell (vor Variante B) hatte unterschiedliche Fragen. Arbeite parallel.“
8. „Erweitere alles, wo sinnvoll, auf 100 Fragen.“
9. (nach Live) „Nicht unbedingt alles selber schreiben, sondern hauptsächlich sprechen oder lesen – als Option, z. B. beim Einstufungstest oder bei den Fragen.“ → Einstellung **Antwortart**: Schreiben / Sprechen / Antippen.
10. „Extra Kategorie für Leute aus Polen, die Polnisch können, zum Prüfen – als Schwierigkeit oder Einstufung Muttersprachler? Dann fehlen überall Fragen und Kategorien.“ → Konzept vorschlagen, Nutzer entscheidet.
11. „Gibt es eine Rangliste, die immer gespeichert wird? Wie vermeidet man, dass es unfair ist?“ → **GENEHMIGT (18.10.): bauen, NACHDEM Dla Polaków live ist.**
12. „Unterschiedliche Schwierigkeitsstufen sollen gegeneinander spielen können (dann andere Fragen, Spieler müssen das wissen). Einstufungstest vorher? Vorschläge?“ → **GENEHMIGT (18.10.): „Gemischtes Duell“ mit Gewichtung bauen, nach Dla Polaków.**
13. „Schreibe danach ein Dokument, wie alles live geht und von überall auf dem Handy abrufbar ist. Updates automatisch live, aktueller Stand der Spieler darf nicht verloren gehen.“ → **docs/LIVE_GEHEN.md geschrieben** (Coolify + Git-Push-Auto-Deploy bzw. GitHub Pages/Netlify; SW network-first; localStorage-Schlüssel nie ändern, Domain nicht wechseln, neue Felder in fresh()). Projekt ist noch KEIN Git-Repo → git init nötig, sobald Nutzer veröffentlichen will (Push/Hosting = Nutzer bestätigt).
14. „polski.arndt-software.de passt, soll auch als App offline funktionieren, schreibe alles, was gemacht werden muss.“ → LIVE_GEHEN.md Abschnitt 2 konkret (GitHub, Cloudflare, Coolify, Installieren, Offline-Test, Impressum/Datenschutz). PNG-Icons erzeugt (scratchpad/make_icons.py: icon-192/512, icon-maskable-512, apple-touch-icon 180) → manifest, build.py (apple-Tags), Dockerfile COPY, sw ASSETS. Checks + 30 Tests grün.
    Antwort an Nutzer: WLAN (http) = KEIN Offline (SW nur bei https registriert). Offline erst über polski.arndt-software.de.

### Design Rangliste + Gemischtes Duell (genehmigt, noch zu bauen)
- Rangliste LOKAL (kein Server, Safety-Check verbietet Netz): jedes Duell-Code-Ergebnis (eigenes + eingefügtes Gegner-Ergebnis) wird pro Spielername gespeichert (Siege, Punkte, Spiele, je Stufe). Teil des Backups (S-Objekt).
- Fairness: gleicher Code = gleiche Fragen, Stufe im Code, Prüfzeichen-Vergleich; Ergebnistext enthält Stufe + Antwortart (Antippen ≠ Schreiben) + Prüfsumme über Code+Ergebnis (bearbeitete Ergebnisse fallen auf); kein Joker/Überspringen; Zeit = Tie-Break; Rangliste getrennt/gewichtet nach Stufe.
- Gemischtes Duell: jeder Spieler wählt eigene Stufe → gleicher Seed, aber Fragen je Stufe verschieden; Startbildschirm zeigt klar „Gemischtes Duell: A Stufe x, B Stufe y – unterschiedliche Fragen“ + Prüfzeichen je Stufe. Gewichtung lv1 ×1, lv2 ×1,5, lv3 ×2. Empfohlene Stufe aus eigener Einstufung (Lerner) bzw. S.plv (Dla Polaków), änderbar. Optional Dla-Polaków-Stufen im Duell (Muttersprachler vs Lerner).

### Design Duell-Code (gegen das GeoQuest-Problem „verschiedene Fragen“)
- Code-Format `WORT-123-S` (S = Stufe 1/2/3). Die Stufe steckt im Code, nicht in den Einstellungen des Handys.
- Fragen hängen **nur** vom Code + Inhalt ab, nicht vom Lernfortschritt (alle Städte als Pool, feste Datenreihenfolge),
  nicht von der Basissprache (Ablenker werden über Wort-IDs gewählt, nicht über übersetzten Text), nicht von Math.random.
- Ein eigener Zufallsgenerator `C.rng('duel|' + code)`; das globale R wird während des Baus ersetzt.
- **Prüfzeichen** (4 Zeichen, Hash über die sprachunabhängige Fragen-Signatur) wird vor dem Start angezeigt:
  beide vergleichen es → bei Abweichung (z. B. andere App-Version) sieht man das sofort.
- Kein Überspringen, kein Joker. Ergebnis: Punkte + Zeit + Teiltext; Gegner-Ergebnis einfügen → Sieger (Zeit als Tie-Break).
- Core-Funktionen: `duelNewCode`, `duelParse`, `duelResultText`, `duelReadResult` (+ Tests auf Determinismus).

### Bekannter Altfehler (gefunden, mitbeheben)
- Tagesrätsel nutzt `poolOpen()` (freigeschaltete Städte) → zwei Personen bekommen an einem Tag verschiedene Fragen.
  Fix: Tagesrätsel ebenfalls auf festen Pool (alle Städte, nur Stadt 1–3?) bzw. gleiche Logik wie Duell.

### Fortschritt
- [x] Duell-Code FERTIG + getestet (29 Node-Tests grün; Browser: Prüfzeichen KOT-472-2 = 7T1A wie in Node, Vergleich/anderer Code/anderes Prüfzeichen ok, keine Konsolenfehler)
- [x] Fälle → 108 (92 neu via scratchpad/cases_add.py, alle 7 Fälle)
- [x] Inhalte (scratchpad/culture_add.py): Wahr/Falsch 18→110, Personen 12→30, Zeitleiste 17→40, Orte 16→40, Höher/Tiefer 3→6 Sets, Zungenbrecher 4→19 (Runde zieht 6), Laute 17→24
- [x] Memory-Themen: memo_w (Üben, alle offenen Städte), memo_p (Orte), memo_y (Jahreszahlen) – runMatch(list,ui,th) verallgemeinert via runMemo(mode)
- [x] PM: +Zawód, Roślina, Rzecz w domu (8 Kategorien), pro Spiel 5 zufällige (PM.cats)
- [x] Familienduell-FIX: startDuel zieht 5 Fragen EINMAL, jeder Spieler bekommt identische Kopien (gleiche Antwortreihenfolge) im Block nacheinander (cfg.block, Spielerwechsel nach 5). Browser: Anna/Ben exakt gleiche Fragen.
- [x] Build + alle Checks + 29 Tests grün (nach Duell-Fix)
- [x] Inhalte auf 100 – PARALLEL-Sessions schreiben nach content_neu/ (NICHT src/), danach hier einmischen + prüfen:
  - saetze.json (5 neue Sätze je Stadt → 108), zeit_orte.json (Zeitleiste +60, Orte +60 mit lon/lat), personen.json (+70 → 100)
  - bewusst NICHT auf 100: Laute (Alphabet begrenzt), Wörter pro Stadt (Lehrplan), Krasnale, Fakten-Tabelle
- [x] Eingemischt + geprüft: Sätze 108, Zeitleiste 100, Orte 100, Personen 100 (Backup scratchpad/data_before_merge100.json). Alle Checks + 29 Tests grün.
- [x] Duell-Code-Prüfung (Parallel-Session): bestanden – 180 Pläne deterministisch, Math.random 0×, DE/EN gleich, Browser 2 Profile gleiches Prüfzeichen 504P (KOT-472-2 nach Inhaltsausbau neu, alte 7T1A ungültig, normal)
- [x] Tagesrätsel: bewusst persönlich („heute für dich gleich“) – kein Fehler, nicht geändert
- [x] Änderungsprotokoll 1.3, Doku-Zahlen
- [x] Live im WLAN: http://192.168.178.52:8788 (Server-Tab läuft, liefert v1-3 + startFace)
- [x] Variante A = neues Spiel „Gegenüber“ (Kachel `face` in Üben): renderFaceSetup/faceQs/startFace, Overlay `.face` (obere Hälfte .flip 180°), pointerdown+click (Mehrfach-Touch), falsch = gesperrt, erster Richtiger = Punkt, beide falsch = Auflösung; Mix Wort pl→x, x→pl, Fälle, Wahr/Falsch, max 4 Optionen; 5/10/15 Fragen. Browser-Test 375×812 ok (10 Runden, gleiche Frage oben/unten, Nochmal/Beenden).
- [x] check_features: Memory-Themen, Familienduell gleiche Fragen, Gegenüber
- [x] sw.js CACHE v1-3
- [x] Auftrag 9 Antwortart: S.input write|speak|tap, drawInput → drawType/drawSayType/drawTapType, tapOpts(q) mit C.rng('tap|'+a) (q.alt bei Lücke/Fall), Umschalter .inp-switch, Hint-Joker nur bei Schreiben. Browser ok (Einstufung Antippen + Sprechen/Aufdecken). sw v1-4. Backup scratchpad/app_before_input.js
- [ ] Auftrag 10 Muttersprachler: Nutzer hat entschieden (18.10.): **eigener Bereich „Dla Polaków“ mit eigener Einstufung, Kategorien je ~100 Fragen, parallel arbeiten.**
  - Datenformat content_neu/polacy_<kat>.json: `[{"q": Frage (pl), "s": optional Satz mit ___, "a": richtig, "o": [3 falsche], "lv": 1|2|3, "x": kurze Erklärung (pl)}]`
  - lv: 1 = dobry, 2 = bardzo dobry, 3 = mistrz (je ~1/3)
  - Kategorien-IDs: ortografia, poprawnosc, aspekt, liczebniki, frazeologia, wiedza
  - Sessions: polacy-orto-popr (ortografia+poprawnosc), polacy-asp-licz (aspekt+liczebniki), polacy-fraz-wiedza (frazeologia+wiedza) → schreiben NUR content_neu/
  - [x] UI gebaut (scratchpad/polacy_ui.py, Backup app_before_polacy.js/core_before_polacy.js): Karte oben im Polska-Tab, renderPolacy (Stufe, Sterne, Test, Stufenwahl, 6 Kategorien + Mieszanka, Bestwerte S.plBest), startPolTest (18 = 6 Kat × 3 Stufen), C.polLevel (≥2/3 je Stufe, kumulativ, Test #30), S.plv. Einmischen: python -I scratchpad/polacy_merge.py <projekt>
  - Ich baue: Bereich in app.js (Tab/Kachel), Einstufung (je Kategorie 3 Fragen pro Stufe), Spiel pro Kategorie, Mix, Duell-Code-Stufe?, Daten in data.json "polacy"
- [x] Auftrag 10 LIVE (1.4, SW v1-5): 600 Fragen eingemischt (je Kat. 100, ~34/33/33; Backup scratchpad/data_before_polacy.json), Stichprobe ok. PLX/polUI: Spielbildschirme im Bereich polnisch (t() überschreibt), kein Krasnal im Bereich. perf-Budget 600 KB. Browser: Test 18 → bardzo dobry, Kategorie/Mix/mistrz, Bestwerte, Wróć ok, keine Konsolenfehler.
- [x] Auftrag 11+12 **LIVE als 1.5 (18.10.)**: Rangliste + gemischtes Duell. core.js: duelParse mit P1–P3 + base, duelPlan für P (data.polacy, 20 Fragen, k:'q'), duelWeight/duelScore, duelSign (Prüfsumme ~XXXX über code|check|name|right|total|secs|input), duelResultText(…, extra{name,input}), duelReadResult (+name,input,lv,base,signed; abwärtskompatibel), duelCompare gewichtet bei verschiedenen Stufen, rankAdd/rankList. app.js: S.name/S.rank/S.rankSeen in fresh(), Setup mit Name + 2 Stufen-Reihen (#d2lv, #d2lvp) + Empfehlung (duelRecLv) + rankBox(), duelQ k:'q', bindDuelResult: Stamm-/Prüfzeichen-Check (andere Stufe per duelPlan nachgerechnet), gewichtete Anzeige, Eintrag nur bei signed + Dedupe-Key. 32 Tests, alle Checks grün, Browser-Test ok (echt/gefälscht/doppelt/fremder Stamm/falsches Prüfzeichen). SW v1-6. Patch-Skripte: scratchpad/rank_core.py, rank_app.py; Backups core_before_rank.js, app_before_rank.js.

### Konzept Muttersprachler (Vorschlag)
- KEINE Schwierigkeitsstufe (die Städte-Route ist für Muttersprachler zu leicht), sondern eigener Bereich „Dla Polaków / Für Muttersprachler“ mit eigener Einstufung (Poziom: dobry / bardzo dobry / mistrz).
- Komplett auf Polnisch (UI-Texte pl), eigene Kategorien je ~100 Fragen: Ortografia (ó/u, rz/ż, ch/h, nie razem/osobno, wielka litera), Poprawna polszczyzna (häufige Fehler: wziąść→wziąć, poszłem→poszedłem, w każdym bądź razie), Aspekt & Verben, Zahlwörter (dwóch/dwie/dwoje, Deklination), Frazeologia/Przysłowia, Wiedza o Polsce (Geschichte, Literatur, Geografie für Profis).
- Spielformen wiederverwenden (MC, Wahr/Falsch, Lücke, Duell-Code mit Stufe M).

### Technische Notizen
- Patch-Skripte in den Scratchpad schreiben (Heredocs mit ’ brechen), `rep(a,b)` mit assert count==1.
- Safety-Check verbietet Schlüssel wie `*_secret`, `token` usw. und jeden Netzwerkzugriff.
- Checks: `node checks/check_syntax.mjs`, `node checks/i18n_check.mjs`, `python -I checks/*_check.py`, `bash checks/check_features.sh`, `node --test tests/core.test.js`.

## 19.10.2026 – GitHub
- [x] Git-Repo lokal angelegt (.gitignore: backup_v1.0/, content_neu/, *.zip, .claude/), öffentliches Repo https://github.com/andre69190-del/polski-szlak, `main` gepusht.
- [x] DNS: polski.arndt-software.de löst über Wildcard schon auf 159.195.159.150 auf (wie geoquest) – kein Cloudflare-Schritt nötig.
- [x] (19.10. live, Let's-Encrypt-Zertifikat ab 12:44 UTC) Coolify-Ressource anlegen (Nutzer): Repo polski-szlak, Build Pack Dockerfile, Port 80, Domain https://polski.arndt-software.de, Auto Deploy an. Danach Handy-Install + Flugmodus-Test.
- [x] Homepage-Karte (homepage/index.html, Farbe --pol #d22f45, 🇵🇱) gepusht (homepage 4151bc9).

## 19.10.2026 – Version 1.6 (Install-Hinweis, Impressum, Datenschutz)
- [x] Live: polski.arndt-software.de (Let's Encrypt), Homepage-Karte online.
- [x] LIVE. Auto-Deploy: manueller GitHub-Webhook (Coolify → Webhooks → Manual Git Webhooks, URL …/webhooks/source/github/events/manual, Secret nur beim Nutzer) am 19.10. eingerichtet. Install-Hinweis einmalig 2 s + Bereich „Ich → Als App installieren“; Impressum/Datenschutz als eigene Seiten. Im Browser getestet, alle Checks + 32 Tests grün.
- [ ] Offen/Idee: Google Fonts selbst hosten (dann entfällt der Google-Absatz im Datenschutz).
- [ ] Frage des Nutzers: Anmeldung/Sync zwischen Geräten. GeoQuest nutzt selbst gehostetes Supabase (https://supabase.arndt-software.de): signInAnonymously beim Start, später optional E-Mail+Passwort (updateUser), Tabellen mit RLS. Vorschlag: genauso – Tabelle ps_progress(user_id, data jsonb, updated_at) mit RLS user_id = auth.uid(), offline-first, Zusammenführen statt Überschreiben. Entschieden: gebaut in 1.7 (siehe unten).

## 19.10.2026 – Version 1.7 (Geräte-Abgleich über Supabase)
- [x] Auftrag: „Bitte jetzt den Geräte-Abgleich über Supabase wie bei GeoQuest bauen.“
- [x] Bauweise: kein supabase-js, nur fetch auf die REST-/Auth-Endpunkte (klein, offline-fest). Anmeldung in localStorage `polski_szlak_auth` {at, rt, exp, email, uid, last}. Tabelle `ps_progress` (SQL in deploy/), Upsert per `on_conflict=user_id`. Kein anonymes Konto (anders als GeoQuest): ohne Anmeldung bleibt alles lokal.
- [x] `C.mergeSave` + Test, `save()` setzt `S.ts` und stößt den Abgleich nach 4 s an; Start/online/sichtbar gleichen ab.
- [x] UI unter Ich + Onboarding-Knopf, Text-Export zugeklappt. Datenschutz ergänzt. sw.js v1-8 + Supabase-Bypass. safety_check: fetch nur an SB_URL, Schlüssel muss role=anon sein.
- [x] Lokal getestet mit nachgebautem Server (Login → Abruf → Zusammenführen → Hochladen, Löschen + Abmelden). Echte Konten hat Claude nicht angelegt.
- [ ] **Nutzer:** `deploy/supabase_ps_progress.sql` im Supabase Studio → SQL Editor ausführen.
- [ ] **Nutzer:** In Coolify beim Supabase-Dienst `https://polski.arndt-software.de` zur Redirect-Liste hinzufügen (Variable `ADDITIONAL_REDIRECT_URLS` bzw. `GOTRUE_URI_ALLOW_LIST`, kommagetrennt), Auth neu starten. Sonst landen Bestätigungs-Links bei der Standard-Seite (GeoQuest).
- [ ] **Nutzer:** Konto anlegen, Mail bestätigen, auf Handy + Laptop anmelden und testen.
- [ ] Danach prüft Claude per anon-Abfrage, dass die Tabelle da ist (vorher: PGRST205).
- Frage des Nutzers (19.10.): „Wie komme ich zurück zur Startseite?“ → untere Leiste „Szlak“. „Nur reden oder lesen, nicht schreiben?“ → gibt es seit 1.3: Ich → Einstellungen → Antwortart (Sprechen / Antippen), plus „Lieber: …“ unter jeder Schreibfrage. Angebot: Antwortart auch beim ersten Start abfragen.

## 19.10.2026: Recherche Motivation / „Wollen“ / Navigation / ARDOC+GeoQuest

- Der Nutzer fragte, was fehlt, wie das „spannende Buch“-Gefühl in die App kommt, wie man zur Startseite zurückkommt und was ARDOC/GeoQuest noch bieten. Danach fragte er nach weiteren Vorschlägen.
- Ergebnis: **`docs/MOTIVATION_UND_VORSCHLAEGE.md`** mit Studien und Quellen, Ist-Stand, Rahmengeschichte „Der Brief“, Navigation und den Vorschlägen A–N.
- Kernbefund: Die Szenen pro Stadt stehen jeweils für sich. Es fehlen ein roter Faden, ein Lesezeichen („Weiter“), ein Ausblick am Rundenende und erlebbares Können.
- Kleiner Fehler: `about_d` sagt „speichert nur auf diesem Gerät“. Das ist seit 1.7 nicht mehr ganz richtig.
- (Stand vor Paket 1) Noch nichts gebaut. Empfehlung: zuerst Paket 1 (A, B, D, E, F, G und `about_d`), dann Paket 2 (C „Der Brief“).
- Offen beim Nutzer: Registrierung und Login auf Handy und Laptop testen (Geräte-Abgleich 1.7).

## 19.10.2026: Version 1.8 (Paket 1 gebaut)

- [x] Auftrag: „Bitte Paket 1 bauen: Navigation, Weiter-Knopf, Ausblick am Rundenende, Willkommen zurück, Das kann ich schon, Antwortart beim ersten Start und about_d-Korrektur.“
- [x] Logo = Knopf zur Startseite (`#brand`, beendet laufendes Spiel), Leiste „Start“. Home-CTA über `C.nextStep(S, uid)` (Reihenfolge learn → scene → quiz → build → boss, gespeichert in `S.done[uid][modus]`), Badge „Als Nächstes“ auf der Stadtseite.
- [x] `outlookBox(g)` im Ergebnis (nicht bei Duell/Polnisch-UI), `#next-step`. Willkommen-zurück `#wb` bei `C.daysSince(S.active, heute) >= 7`, einmal pro Tag (`S.welcomeDay`), Modus `welcome`. `candoBox()` im Tab Ich. Onboarding-Segment `#ob-inp`. `about_d` korrigiert.
- [x] Im Browser getestet (Onboarding, Badge, Ausblick → Szene startet, Logo → Start, CTA, Ich-Kasten, Willkommen-Banner mit simuliertem alten Datum, Handybreite 375 px ohne Querscrollen). Alle Checks grün, 35 Tests.
- [x] Paket 2 „Der Brief“ → Version 1.9.
- [ ] Offen beim Nutzer weiterhin: Registrierung/Login auf Handy und Laptop testen.
- Hinweis: Beim Testen hat Claude versehentlich im Coolify-Tab des eingebauten Browsers localStorage/Cache geleert (Seite war schon /login). Ggf. dort neu anmelden.

## 19.10.2026: Version 1.9 (Paket 2 „Der Brief“ gebaut)

- [x] Auftrag: „ja, mache 2“ (Vorschlag C aus MOTIVATION_UND_VORSCHLAEGE.md).
- [x] data.json: Block `letter` am Ende (prolog, finale, 12 lines {u, pl, tr, bridge}); Briefschreiberin Ania aus Wrocław, Begleiter Krasnal Szymek (Briefträger), Finale: Wrocław Główny, Bahnsteig 3, Schild „Cześć! To ty?“.
- [x] core.js `letterRead(lines, S)` (lesbar = boss bestanden oder Stadt übersprungen), `S.letterSeen` (max beim Merge). app.js: `letterCard()` auf Home, Tab `letter` → `renderLetter()`, `letterNewBox(uid)` im Ergebnis der ersten bestandenen Stadtprüfung. CSS `.letter*`, `.lt-*`. content_check prüft den Brief, check_features hat zwei neue Einträge.
- [x] Im Browser getestet: echte Warschau-Prüfung bestanden → „Neu im Brief“ + Ausblick; Home-Abzeichen; Briefseite 1/12 mit 11 verschwommenen Sätzen; alle Städte → Finale; 375 px ohne Querscrollen. Alle Checks grün, 36 Tests. Cache v1-10.
- [ ] Empfohlen: polnische Briefsätze von Muttersprachler/in gegenlesen lassen.
- [x] H, I, J, K, L (Technik), M, N → Version 2.0.
- [ ] Offen beim Nutzer weiterhin: Registrierung/Login auf Handy und Laptop testen.

## 20.10.2026: Version 2.0 (alle Vorschläge + Brief-Abschluss)

- [x] Auftrag: „setze alle Vorschläge um, auch den Brief“ (H, I, J, K, L, M, N + Konfetti, Offline-Anzeige, Tour, Szymek in Szenen, Brief-Quiz). Ausgelassen wie besprochen: Kinder-Modus, „Für dich“.
- [x] data.json: `missions`, `listen` (radio je Stadt, learn), `aspects` (16), `letterQuiz` (10, o[0] = richtig), `audio` ({} – Text → Datei).
- [x] app.js: missionBox/radioBox (Stadt), extLink, qAspect/qLetter + Modi `aspect`/`letterquiz`, reportHtml/bindReport (ps_feedback, Fallback Mail ohne Text in der URL), shareOut, confetti, recHtml/bindRec, startTour (S.tour), netChip/updateNet, szymekBubble, audioFor in speak(). APP_VER 2.0.
- [x] SEO in shell.html, robots.txt, sitemap.xml, Dockerfile kopiert beide + `audio/`. Datenschutz ergänzt.
- [x] Browser-Test: Tour 5 Schritte, Mission +15 XP, Aspekt-Übung, Fehler melden (Fallback, weil Tabelle fehlt), Szymek-Blasen, Brief-Quiz 10/10 mit Teilen, Hörliste, 375 px ohne Querscrollen (Offline-Chip auf Handy nur als Punkt). Spielstand wiederhergestellt.
- [ ] **Beim Nutzer:** `deploy/supabase_ps_feedback.sql` im Supabase Studio ausführen (sonst geht „Fehler melden“ nur per Mail).
- [ ] Empfohlen: Muttersprachler-Aufnahmen besorgen (Anleitung docs/AUDIO_AUFNAHMEN.md); Brief, Missionen und Aspekt-Sätze gegenlesen lassen.
- [ ] Offen beim Nutzer weiterhin: Registrierung/Login auf Handy und Laptop testen.
