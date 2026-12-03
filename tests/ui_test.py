#!/usr/bin/env python3
"""Browser-Test mit Playwright/Chromium (Idee aus ARDOC e2e/app.spec.js und GeoQuest smoke_test.js).

Spielt jeden Modus einmal komplett durch, prüft auf JS-Fehler, horizontales Scrollen am Handy,
Speichern in localStorage, Freischalten per Stadtprüfung und Dark Mode.
Aufruf: python3 tests/ui_test.py [--shots]    (Screenshots nach tests/shots/)
Voraussetzung: pip install playwright && python3 -m playwright install chromium
"""
import os, sys, pathlib, json
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
# Über einen kleinen lokalen Webserver (wie im echten Betrieb): Schriften, Service Worker und Nachladen gehen nicht über file://
import http.server, threading, functools
_srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT)))
_srv.RequestHandlerClass.log_message = lambda *a: None
threading.Thread(target=_srv.serve_forever, daemon=True).start()
URL = 'http://127.0.0.1:%d/index.html' % _srv.server_address[1]
SHOTS = '--shots' in sys.argv
SHOT_DIR = ROOT / 'tests' / 'shots'
fails, oks, OPTQ = [], [], []


def ok(m): oks.append(m); print('  [OK]', m)
def bad(m): fails.append(m); print('  [!!]', m)


def play_through(page, max_steps=150):
    """Klickt sich durch eine Runde (erste Option, falsche Eingaben) bis zum Ergebnis-Bildschirm."""
    for _ in range(max_steps):
        if page.locator('.result').count():
            return True
        if page.locator('#nx').count() and page.locator('#nx').is_visible():
            page.click('#nx'); continue
        if page.locator('[data-c]').count():  # Memory: Brute-Force-Paarsuche
            first = page.locator('[data-c]:not([disabled])').first
            fid = first.get_attribute('data-c'); first.click()
            n = page.locator('[data-c]').count()
            for j in range(n):
                if str(j) == fid: continue
                if page.locator(f'[data-c="{j}"]').is_disabled(): continue
                page.click(f'[data-c="{j}"]')
                if page.locator('.result').count() or page.locator(f'[data-c="{fid}"]').is_disabled(): break
                page.wait_for_timeout(480); page.click(f'[data-c="{fid}"]')
            continue
        if page.locator('.opt:not([disabled])').count():
            # Options-Qualität (aus GeoQuest option_quality_test.js): keine doppelten Optionen, mind. 2
            texts = [t.strip().lower() for t in page.locator('.opts .opt').all_inner_texts()]
            if len(texts) < 2: OPTQ.append(f'nur {len(texts)} Option(en): {texts}')
            if len(set(texts)) != len(texts): OPTQ.append(f'doppelte Option: {texts}')
            page.locator('.opt:not([disabled])').first.click()
            continue
        if page.locator('#ans:not([disabled])').count():
            page.fill('#ans', 'xyz'); page.click('#tf button.primary'); continue
        if page.locator('[data-in]:not(.used)').count():
            page.locator('[data-in]:not(.used)').first.click()
            if page.locator('#chk:not([disabled])').count(): page.click('#chk')
            continue
        if page.locator('#sg').count(): page.click('#sg'); continue
        if page.locator('#fin').count(): page.click('#fin'); continue
        if page.locator('[data-o]').count():
            page.locator('[data-o]').first.click(); continue
        page.wait_for_timeout(100)
    return page.locator('.result').count() > 0


with sync_playwright() as p:
    b = p.chromium.launch()
    # Tests dürfen nie echte Daten auf den Server schreiben (Feedback, Prüfmodus, Abgleich, KI):
    # jeder Browser-Kontext beantwortet Supabase-Aufrufe selbst. Einzelne Seiten können eigene Antworten festlegen (z. B. KI-Test).
    _new_ctx = b.new_context
    def _safe_ctx(*a, **k):
        c = _new_ctx(*a, **k)
        c.route('https://supabase.arndt-software.de/**', lambda r: r.fulfill(status=201, content_type='application/json', body='[]'))
        return c
    b.new_context = _safe_ctx
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, locale='de-DE')
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'fonts.g' not in m.text and 'ERR_' not in m.text else None)
    # Headless hat kein Mikrofon: Spracherkennung abschalten -> Selbstbewertung wird getestet
    page.add_init_script("window.SpeechRecognition = undefined; window.webkitSpeechRecognition = undefined;")
    page.goto(URL)
    page.wait_for_selector('#ob-go')
    ok('Onboarding sichtbar')
    if SHOTS: SHOT_DIR.mkdir(exist_ok=True); page.screenshot(path=str(SHOT_DIR / '01_onboarding.png'), full_page=True)
    page.click('#ob-why [data-v="travel"]'); page.click('#ob-goal [data-v="3"]'); page.click('#ob-go')
    page.wait_for_selector('.city-head')
    ok('Nach Onboarding: Stadt Warszawa')

    modes = ['learn', 'scene', 'quiz', 'listen', 'type', 'build', 'cloze', 'match', 'speak']
    for m in modes:
        page.evaluate(f"() => window.PSApp.startMode('{m}', 0)")
        done = play_through(page)
        (ok if done else bad)(f'Stadtmodus {m} durchgespielt')
        page.evaluate("() => window.PSApp.go('home')")

    for m in ['review', 'daily', 'cases', 'sounds', 'prices', 'twister', 'mistakes']:
        page.evaluate(f"() => window.PSApp.startMode('{m}')")
        if m == 'mistakes' and not page.locator('.game, .result').count():
            ok('Fehlerheft leer -> Hinweis'); continue
        done = play_through(page)
        (ok if done else bad)(f'Übungsmodus {m} durchgespielt')
        page.evaluate("() => window.PSApp.go('home')")

    page.evaluate("() => window.PSApp.startMode('blitz')")
    page.wait_for_timeout(1500)
    page.evaluate("() => { for (let i=0;i<3;i++){ const o=document.querySelector('.opt:not([disabled])'); if(o) o.click(); } }")
    ok('Blitz startet mit Timer') if page.locator('#timer').count() else bad('Blitz ohne Timer')
    page.click('#quit')

    # Familienduell
    page.evaluate("() => window.PSApp.go('practice')")
    page.click('[data-mode="duel"]'); page.click('#dgo')
    done = play_through(page)
    (ok if done and page.locator('.result h2').count() else bad)('Familienduell mit Sieger/Unentschieden')
    page.evaluate("() => window.PSApp.go('home')")

    # Meine Wörter
    page.evaluate("() => window.PSApp.go('practice')"); page.click('[data-mode="mywords"]')
    for pl, de in [('kręgosłup', 'Wirbelsäule'), ('mięsień', 'Muskel'), ('staw', 'Gelenk'), ('rozciąganie', 'Dehnen')]:
        page.fill('#mw-pl', pl); page.fill('#mw-m', de); page.click('#mw-add')
    n = page.locator('[data-del]').count()
    (ok if n == 4 else bad)(f'Eigene Wörter angelegt ({n})')
    page.click('#mw-practice'); (ok if play_through(page) else bad)('Eigene Wörter geübt')

    # XSS-Schutz: Spielername mit HTML
    page.evaluate("() => window.PSApp.go('practice')"); page.click('[data-mode="duel"]')
    page.fill('#p0', '<img src=x onerror="window.__xss=1">'); page.click('#dgo')
    page.wait_for_timeout(200)
    (bad if page.evaluate("() => window.__xss === 1") else ok)('Spielername wird escaped (kein XSS)')
    page.click('#quit')

    # Stadtprüfung: Durchlauf bis zum Ergebnis, danach Freischalt-Darstellung auf der Karte
    page.evaluate("() => window.PSApp.startMode('boss', 0)")
    done = play_through(page)
    (ok if done else bad)('Stadtprüfung läuft bis zum Ergebnis')
    page.evaluate("""() => { const s = window.PSApp.state(); s.boss = {waw: 90}; s.unlocked = 1; }""")
    page.evaluate("() => window.PSApp.go('home')")
    (ok if page.locator('.node.done').count() == 1 and page.locator('.node.next').count() == 1 else bad)('Karte zeigt erledigte und nächste Stadt')

    # Speichern
    saved = page.evaluate("() => localStorage.getItem('polski_szlak_v1') !== null")
    (ok if saved else bad)('Fortschritt in localStorage gespeichert')
    page.reload(); page.wait_for_selector('.map')
    xp = page.evaluate("() => window.PSApp.state().xp")
    (ok if xp > 0 else bad)(f'Fortschritt nach Neuladen erhalten ({xp} XP)')

    # Horizontal-Scroll am Handy auf allen Hauptseiten
    for t in ['home', 'practice', 'album', 'me']:
        page.evaluate(f"() => window.PSApp.go('{t}')")
        w = page.evaluate("() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
        (ok if w <= 0 else bad)(f'Kein horizontales Scrollen auf {t} (390px)')
        if SHOTS: page.screenshot(path=str(SHOT_DIR / f'02_{t}.png'), full_page=True)
    page.evaluate("() => window.PSApp.go('city', 0)")
    if SHOTS: page.screenshot(path=str(SHOT_DIR / '03_city.png'), full_page=True)
    page.evaluate("() => window.PSApp.startMode('build', 0)")
    if SHOTS: page.screenshot(path=str(SHOT_DIR / '04_build.png'))
    page.click('#quit')
    page.evaluate("() => window.PSApp.startMode('scene', 0)")
    page.locator('[data-o]').first.click()
    if SHOTS: page.screenshot(path=str(SHOT_DIR / '05_scene.png'), full_page=True)
    page.click('#quit')

    # Englisch als Basissprache
    page.evaluate("() => { window.PSApp.state().base='en'; window.PSApp.go('home'); }")
    (ok if 'Continue on the Szlak' in page.inner_text('#cta') else bad)('Englische Oberfläche')

    # Dark Mode
    page.emulate_media(color_scheme='dark'); page.evaluate("() => window.PSApp.go('home')")
    bg = page.evaluate("() => getComputedStyle(document.body).backgroundColor")
    (ok if bg == 'rgb(15, 21, 26)' else bad)(f'Dark Mode Hintergrund ({bg})')
    if SHOTS: page.screenshot(path=str(SHOT_DIR / '06_home_dark.png'), full_page=True)

    # Regression: offene Einführungs-Tour darf nicht über einem Spiel liegen bleiben
    page.evaluate("() => { window.PSApp.state().tour = false; window.PSApp.go('home'); }"); page.wait_for_timeout(700)
    page.evaluate("() => window.PSApp.startMode('match', 0)"); page.wait_for_timeout(100)
    (ok if not page.locator('#tour').count() else bad)('Tour verschwindet, sobald ein Spiel startet')
    page.click('#quit'); page.evaluate("() => { window.PSApp.state().tour = true; }")

    # ---------- 3.0 ----------
    page.emulate_media(color_scheme='light')
    page.evaluate("() => { window.PSApp.state().base='de'; window.PSApp.go('home'); }")
    page.click('[data-mode="themes"]'); page.wait_for_selector('[data-th]')
    (ok if page.locator('[data-th]').count() >= 8 else bad)('Nach Thema: Themenliste')
    page.click('[data-th="arzt"]'); page.wait_for_selector('[data-tu]')
    (ok if page.locator('[data-tu]').count() == 5 else bad)('Thema Arzt: 5 Lektionen (Wrocław, Giżycko, Elbląg, Praxis, Notfall)')
    page.click('[data-mode="themelearn"]'); (ok if play_through(page) else bad)('Thema: neue Wörter')
    page.click('#home'); page.wait_for_selector('[data-tu]'); (ok if page.locator('h1').inner_text().startswith('Arzt') else bad)('Zurück landet im Thema')
    page.click('[data-mode="themeq"]'); (ok if play_through(page) else bad)('Thema üben')
    page.evaluate("() => window.PSApp.go('themes', 'arzt')"); page.wait_for_selector('[data-tu]')
    page.locator('[data-tu]').nth(1).click(); page.wait_for_selector('.city-head')
    (ok if 'szlak 2' in page.inner_text('.city-head').lower() else bad)('Giżycko zeigt Szlak 2')
    if page.locator('#open-city').count():
        page.click('#open-city'); page.wait_for_selector('.ripe [data-mode="learn"]'); ok('Gesperrte Stadt per „Trotzdem öffnen“ lernbar')
    else: bad('„Trotzdem öffnen“ fehlt')
    page.click('#back'); page.wait_for_selector('[data-tu]'); ok('Zurück von der Stadt ins Thema')
    page.locator('[data-tu]').nth(2).click(); page.wait_for_selector('.city-head')
    (ok if 'themenpaket' in page.inner_text('.city-head').lower() else bad)('Paket Praxis-Polnisch offen')
    for m in ['learn', 'scene', 'quiz', 'build', 'boss']:
        page.evaluate(f"() => window.PSApp.startMode('{m}', 24)")
        (ok if play_through(page) else bad)(f'Paket-Modus {m}')
    (ok if page.evaluate("() => window.PSApp.state().unlocked") < 12 else bad)('Paket-Prüfung schaltet keine Stadt frei')
    # Szlak 2: Freischalten, Karte, Postkarten
    page.evaluate("() => { const s = window.PSApp.state(); for (const id of ['waw','lod','poz','szc','gda','tor','bia','lub','kra','zak','kat','wro']) s.boss[id] = 80; s.unlocked = 11; localStorage.setItem('polski_szlak_v1', JSON.stringify(s)); }")
    page.reload(); page.wait_for_selector('.map')
    (ok if page.evaluate("() => window.PSApp.state().unlocked") == 12 else bad)('Nach ganz Szlak 1 ist Sopot frei (Altstand-Migration)')
    (ok if 'Sopot' in page.inner_text('#cta') else bad)('Weiter-Knopf zeigt Sopot')
    (ok if page.locator('#map-r').count() and page.locator('.map .node').count() == 12 else bad)('Karte: Szlak-Umschalter, 12 Orte')
    (ok if 'Postkarten' in page.inner_text('.letter-card') else bad)('Startseite zeigt Anias Postkarten')
    page.evaluate("() => window.PSApp.startMode('scene', 12)"); (ok if play_through(page) else bad)('Szene Sopot')
    page.evaluate("() => { const s = window.PSApp.state(); s.boss.sop = 90; s.unlocked = 13; window.PSApp.go('letter', 'diary'); }")
    (ok if page.locator('.lt-line:not(.locked)').count() == 1 else bad)('Erste Postkarte lesbar')
    # Sprecherform
    page.evaluate("() => window.PSApp.go('me')"); page.click('#s-g [data-v="f"]')
    page.evaluate("() => window.PSApp.go('city', 12)")
    txt = page.inner_text('main')
    (ok if 'byłam' in txt and '{' not in txt else bad)('Sprecherform weiblich: byłam, keine Klammern')
    page.evaluate("() => window.PSApp.go('me')"); page.click('#s-g [data-v="m"]')
    page.evaluate("() => window.PSApp.go('city', 12)"); (ok if 'byłem' in page.inner_text('main') else bad)('Sprecherform männlich: byłem')
    # Konjugation
    page.evaluate("() => window.PSApp.go('practice')"); page.click('[data-mode="conj"]'); page.wait_for_selector('#cj-go')
    page.locator('[data-cv]').first.click(); (ok if page.locator('.conj-tab').count() else bad)('Verbtabelle klappt auf')
    page.click('#cj-go'); (ok if play_through(page) else bad)('Konjugations-Runde')
    # Wochenrückblick + Kalender
    page.evaluate("() => { const s = window.PSApp.state(); const f = x => x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0'); const d = new Date(); d.setDate(d.getDate() - 7); const k = f(d); d.setDate(d.getDate() - (d.getDay()+6)%7); s.wlog = {}; s.wlog[f(d)] = { n: 12, m: 3, r: 40, w: 10 }; s.active[k] = 1; s.wrSeen = ''; s.welcomeDay = f(new Date()); window.PSApp.go('home'); }")
    (ok if page.locator('#wr').count() else bad)('Wochenrückblick sichtbar')
    if page.locator('#wr-x').count(): page.click('#wr-x')
    (ok if not page.locator('#wr').count() else bad)('Wochenrückblick schließbar')
    page.evaluate("() => window.PSApp.go('me')")
    with page.expect_download() as dl: page.click('#rem-go')
    (ok if dl.value.suggested_filename.endswith('.ics') else bad)('Kalender-Datei (.ics) wird erzeugt')
    (ok if page.locator('#voice').count() else bad)('Stimmen-Bereich unter Ich')
    # Dla Polaków wird nachgeladen
    page.evaluate("() => window.PSApp.go('land')"); page.click('.pol-entry'); page.wait_for_timeout(800)
    (ok if page.evaluate("() => location.href") and page.locator('main').count() and 'Dla Polaków' in page.inner_text('main') else bad)('Dla Polaków nachgeladen')
    for t2 in ['home', 'themes', 'me']:
        page.evaluate(f"() => window.PSApp.go('{t2}')")
        w = page.evaluate("() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
        (ok if w <= 0 else bad)(f'Kein horizontales Scrollen auf {t2} (390px, 3.0)')
        if SHOTS: page.screenshot(path=str(SHOT_DIR / f'30_{t2}.png'), full_page=True)
    # Prüfmodus für Muttersprachler
    rv = ctx.new_page(); rv.on('pageerror', lambda e: errors.append(str(e)))
    rv.goto(URL + '?review'); rv.wait_for_selector('.rv-card')
    (ok if 'Sprawdzanie' in rv.inner_text('h1') else bad)('Prüfmodus öffnet (polnisch)')
    k1 = rv.inner_text('.rv-card .eyebrow'); rv.click('#rv-ok'); rv.wait_for_timeout(100)
    (ok if rv.inner_text('.rv-card .eyebrow') != k1 else bad)('✓ springt zum nächsten Eintrag')
    rv.click('#rv-bad'); rv.fill('#rv-txt', 'Test'); rv.click('#rv-send'); rv.wait_for_timeout(1500)
    st = rv.evaluate("() => JSON.parse(localStorage.getItem('polski_szlak_review'))")
    (ok if st and len(st['res']) == 2 else bad)('Prüfergebnisse gespeichert (2)')
    rv.click('#rv-undo'); st = rv.evaluate("() => JSON.parse(localStorage.getItem('polski_szlak_review'))")
    (ok if len(st['res']) == 1 else bad)('Rückgängig im Prüfmodus')
    rv.close()

    # 3.1.2: übersprungene Stadt bleibt Ziel des Weiter-Knopfs, Prüfung erst nach Festigen
    page.evaluate("() => { const s = window.PSApp.state(); s._bk = JSON.stringify({b: s.boss, k: s.skipped, u: s.unlocked}); s.boss = {}; s.skipped = { waw: true, lod: true }; s.unlocked = 3; window.PSApp.go('home'); }")
    (ok if 'Warszawa' in page.inner_text('#cta') else bad)('Weiter führt zur übersprungenen Stadt Warszawa')
    page.evaluate("() => window.PSApp.go('city', 2)"); (ok if page.locator('details.more-tiles').count() == 1 else bad)('Neue Stadt: übrige Übungen eingeklappt'); page.evaluate("() => document.querySelectorAll('details.more-tiles').forEach(d => d.open = true)"); page.locator('.tiles [data-mode="boss"]').click(); page.wait_for_timeout(200)
    (ok if not page.locator('.game').count() else bad)('Stadtprüfung vor dem Festigen gesperrt')
    page.evaluate("() => { const s = window.PSApp.state(); const o = JSON.parse(s._bk); s.boss = o.b; s.skipped = o.k; s.unlocked = o.u; delete s._bk; }")

    # Was ist neu
    page.evaluate("() => { window.PSApp.state().seenVer = ''; window.PSApp.go('home'); }")
    (ok if page.locator('#nw').count() else bad)('Update-Hinweis auf der Startseite')
    page.click('#nw-all'); page.wait_for_selector('.news-ul')
    (ok if page.locator('.news-ul').count() >= 5 else bad)('Seite „Was ist neu“ mit allen Versionen')
    page.evaluate("() => window.PSApp.go('home')"); (ok if not page.locator('#nw').count() else bad)('Update-Hinweis nur einmal')

    # ---------- 3.1 KI-Gespräch (Server nachgebaut) ----------
    import json as _json
    WRQ = []
    def _sb(route):
        u = route.request.url
        if '/functions/v1/ps-chat' in u:
            b = _json.loads(route.request.post_data or '{}')
            if b.get('ping'): return route.fulfill(status=200, content_type='application/json', body='{"ok":true,"configured":true,"limit":40}')
            if b.get('mode') == 'write':
                WRQ.append(b)
                if 'ALT' in b.get('text', ''): return route.fulfill(status=400, content_type='application/json', body='{"error":"no_message"}')
                return route.fulfill(status=200, content_type='application/json', body=_json.dumps({'corrected': 'Szanowny Panie,\nod tygodnia nie działa ogrzewanie.', 'errors': [{'wrong': 'nie dziala', 'right': 'nie działa', 'why': 'Polnisches ł'}], 'points': [True, False, True], 'score': 72, 'praise': 'Klare Bitte.', 'tip': 'Übe Höflichkeitsformen.', 'used': 4, 'limit': 40}))
            last = b['messages'][-1]['content']
            return route.fulfill(status=200, content_type='application/json', body=_json.dumps({'reply': 'Super! A co pijesz?', 'fix': 'Poproszę kawę.' if 'kawe' in last else '', 'hint': 'kawę (Akkusativ)', 'used': 3, 'limit': 40}))
        if '/rest/v1/ps_progress' in u: return route.fulfill(status=200, content_type='application/json', body='[]')
        return route.fulfill(status=200, content_type='application/json', body='{}')
    ch = ctx.new_page(); ch.on('pageerror', lambda e: errors.append(str(e)))
    ch.route('https://supabase.arndt-software.de/**', _sb)
    ch.goto(URL); ch.wait_for_selector('#app')
    ch.evaluate("() => { localStorage.setItem('polski_szlak_auth', JSON.stringify({ at: 'x', rt: 'y', exp: Date.now() + 3600000, email: 'test@example.org', uid: '00000000-0000-0000-0000-000000000001' })); }")
    ch.reload(); ch.wait_for_selector('.map')
    ch.evaluate("() => window.PSApp.startMode('chat', 0)"); ch.wait_for_selector('#ch-in')
    (ok if ch.locator('.chat-log .npc').count() == 1 else bad)('KI-Gespräch startet mit dem ersten Satz der Szene')
    ch.fill('#ch-in', 'Poprosze kawe'); ch.click('#ch-f button.primary'); ch.wait_for_selector('.chat-fix')
    (ok if 'A co pijesz' in ch.inner_text('.chat-log') and 'Poproszę kawę.' in ch.inner_text('.chat-fix') else bad)('KI-Antwort und Korrektur werden angezeigt')
    (ok if 'heute 3 von 40' in ch.inner_text('main') else bad)('Tageszähler sichtbar')
    w = ch.evaluate("() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
    (ok if w <= 0 else bad)('KI-Gespräch ohne horizontales Scrollen')
    if SHOTS: ch.screenshot(path=str(SHOT_DIR / '31_chat.png'), full_page=True)
    # 3.10 Schreibwerkstatt mit KI-Korrektur
    ch.evaluate("() => window.PSApp.go('practice')"); ch.click('[data-mode="pisanie"]'); ch.wait_for_selector('[data-pi]')
    (ok if ch.locator('[data-pi]').count() >= 10 else bad)('Schreibwerkstatt: Liste mit 10 Aufgaben')
    ch.click('[data-pi="ogrz"]'); ch.wait_for_selector('#pi-txt')
    ch.fill('#pi-txt', 'Dzień dobry, od tygodnia nie dziala ogrzewanie. Proszę o pomoc. Pozdrawiam'); ch.click('#pi-check'); ch.wait_for_selector('#pi-ai')
    (ok if ch.locator('.pi-text').count() and 'Szanowny Panie' in ch.inner_text('main') else bad)('Nach dem Prüfen: eigene Prüfung und Musterlösung')
    ch.click('#pi-ai'); ch.wait_for_selector('.pi-errs')
    tx = ch.inner_text('main')
    (ok if '72 %' in tx and 'nie działa' in tx and 'Polnisches ł' in tx else bad)('KI-Korrektur: Bewertung, Fehler mit Erklärung, korrigierte Fassung')
    (ok if WRQ and WRQ[-1].get('cefr') == 'B1' and 'dziala' in WRQ[-1].get('text', '') and WRQ[-1].get('points') else bad)('KI-Anfrage enthält Text, Niveau B1 und Inhaltspunkte')
    st = ch.evaluate("() => window.PSApp.state().write.ogrz")
    (ok if st and st['best'] == 72 and st['n'] == 1 and 'ogrzewanie' in st['txt'] else bad)('Ergebnis wird gespeichert: %s' % {k: st[k] for k in ('best', 'n')} if st else st)
    w = ch.evaluate("() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
    (ok if w <= 0 else bad)('Schreibwerkstatt ohne horizontales Scrollen')
    if SHOTS: ch.screenshot(path=str(SHOT_DIR / '60_pisanie.png'), full_page=True)
    ch.click('#pi-again'); ch.fill('#pi-txt', 'ALT Funktion noch nicht aktualisiert, Test.'); ch.click('#pi-check'); ch.click('#pi-ai'); ch.wait_for_selector('.pi-ai, [role=status]')
    ch.wait_for_function("() => /eingerichtet|being set up/.test(document.querySelector('main').innerText)")
    ok('Alte Server-Funktion: freundlicher Hinweis statt Fehler')
    ch.evaluate("() => { localStorage.removeItem('polski_szlak_auth'); }"); ch.reload(); ch.wait_for_selector('.map')
    ch.evaluate("() => window.PSApp.go('write', 'hotel')"); ch.wait_for_selector('#pi-txt')
    ch.fill('#pi-txt', 'Dzień dobry, chciałbym zarezerwować pokój na dwie noce. Czy jest parking? Pozdrawiam'); ch.click('#pi-check'); ch.wait_for_selector('.pi-text')
    (ok if not ch.locator('#pi-ai').count() and 'Konto' in ch.inner_text('main') else bad)('Ohne Konto: eigene Prüfung + Musterlösung, Hinweis auf KI mit Konto')
    ch.evaluate("() => window.PSApp.startMode('chat')"); ch.wait_for_selector('#ch-login')
    ok('Ohne Konto: Hinweis zur Anmeldung')
    ch.close()

    # ---------- 3.2 Lernstände sind sicher ----------
    sx = b.new_context(); sp = sx.new_page(); sp.on('pageerror', lambda e: errors.append(str(e)))
    sp.goto(URL); sp.wait_for_selector('#app')
    # a) alter Spielstand (Felder wie in 1.x/2.0, ohne neue Schlüssel) lädt vollständig
    OLD = '{"app":"polski-szlak","v":1,"base":"de","onboarded":true,"xp":412,"cards":{"waw:0":{"box":4,"seen":9,"due":"2026-01-01"},"waw:1":{"box":2,"seen":3,"due":"2026-01-01"}},"unlocked":2,"boss":{"waw":85,"lod":72},"scenes":{"waw":true},"krasnale":[1,2]}'
    sp.evaluate("(o) => { localStorage.clear(); localStorage.setItem('polski_szlak_v1', o); }", OLD); sp.reload(); sp.wait_for_selector('.map')
    st = sp.evaluate("() => { const s = window.PSApp.state(); return [s.xp, s.cards['waw:0'].box, s.boss.lod, s.unlocked, s.appVer]; }")
    (ok if st[:4] == [412, 4, 72, 2] and st[4] else bad)('Alter Spielstand (2.0) lädt vollständig: %s' % st)
    bk = sp.evaluate("() => JSON.parse(localStorage.getItem('polski_szlak_bak') || '[]').map(b => [b.why, b.d.xp])")
    (ok if bk and bk[0] == ['auto', 412] else bad)('Beim Start wird automatisch gesichert: %s' % bk)
    # b) Versions-Update → Sicherung „vor Update“
    sp.evaluate("() => { const s = JSON.parse(localStorage.getItem('polski_szlak_v1')); s.appVer = '3.1.4'; localStorage.setItem('polski_szlak_v1', JSON.stringify(s)); }"); sp.reload(); sp.wait_for_selector('.map')
    bk = sp.evaluate("() => JSON.parse(localStorage.getItem('polski_szlak_bak')).map(b => b.why)")
    (ok if 'update' in bk else bad)('Vor einem Update wird gesichert: %s' % bk)
    # c) kaputter Text im Speicher → letzte Sicherung wird geladen, Original aufbewahrt
    sp.evaluate("() => localStorage.setItem('polski_szlak_v1', '{kaputt')"); sp.reload(); sp.wait_for_selector('.map')
    st = sp.evaluate("() => [window.PSApp.state().xp, localStorage.getItem('polski_szlak_rescue'), JSON.parse(localStorage.getItem('polski_szlak_v1')).xp]")
    (ok if st == [412, '{kaputt', 412] else bad)('Beschädigter Stand: Sicherung geladen, Original aufbewahrt: %s' % st)
    # d) reparierbarer Stand (xp kaputt) → Karten bleiben
    sp.evaluate("() => { localStorage.removeItem('polski_szlak_bak'); localStorage.removeItem('polski_szlak_rescue'); localStorage.setItem('polski_szlak_v1', JSON.stringify({ app: 'polski-szlak', onboarded: true, xp: 'NaN', cards: { 'waw:0': { box: 3, seen: 5 } }, boss: { waw: 80 } })); }")
    sp.reload(); sp.wait_for_selector('.map')
    st = sp.evaluate("() => { const s = window.PSApp.state(); return [s.cards['waw:0'].box, s.boss.waw]; }")
    (ok if st[0] >= 3 and st[1] >= 80 else bad)('Reparierbarer Stand behält Karten und Prüfungen: %s' % st)
    # e) Neustart sichert vorher; Zurückholen fügt nur hinzu
    sp.evaluate("(o) => { localStorage.clear(); localStorage.setItem('polski_szlak_v1', o); }", OLD); sp.reload(); sp.wait_for_selector('.map')
    sp.evaluate("() => window.PSApp.go('me')"); sp.wait_for_selector('#safe')
    (ok if '412 XP' in sp.inner_text('#safe') else bad)('Ich: Abschnitt „Dein Fortschritt ist sicher“ zeigt den Stand')
    sp.click('#reset'); sp.click('#reset'); sp.wait_for_selector('#app')
    st = sp.evaluate("() => [window.PSApp.state().xp, JSON.parse(localStorage.getItem('polski_szlak_bak')).some(b => b.why === 'reset' && b.d.xp === 412)]")
    (ok if st == [0, True] else bad)('Neustart: vorher gesichert: %s' % st)
    sp.click('#ob-why [data-v="travel"]'); sp.click('#ob-goal [data-v="3"]'); sp.click('#ob-go'); sp.wait_for_timeout(500)
    if SHOTS: sp.screenshot(path=str(SHOT_DIR / '40_after_reset.png'), full_page=True)
    sp.evaluate("() => window.PSApp.go('me')"); sp.wait_for_selector('#safe')
    sp.click('#safe summary'); sp.locator('#safe [data-bk]').first.click(); sp.wait_for_timeout(300)
    st = sp.evaluate("() => { const s = window.PSApp.state(); return [s.xp, s.boss.lod, s.cards['waw:0'].box]; }")
    (ok if st == [412, 72, 4] else bad)('Zurückholen bringt alles wieder: %s' % st)
    # f) Datei speichern / laden
    with sp.expect_download() as dl: sp.click('#bk-file')
    import json as _j2, tempfile as _tf; path = _tf.mktemp(suffix='.json'); dl.value.save_as(path); d = _j2.load(open(path, encoding='utf-8'))
    (ok if d.get('xp') == 412 else bad)('Sicherung als Datei')
    sx.close(); sx = b.new_context(); sp = sx.new_page(); sp.on('pageerror', lambda e: errors.append(str(e))); sp.goto(URL); sp.wait_for_selector('#ob-go')
    sp.click('#ob-why [data-v="travel"]'); sp.click('#ob-goal [data-v="3"]'); sp.click('#ob-go'); sp.wait_for_timeout(500)
    sp.evaluate("() => window.PSApp.go('me')"); sp.wait_for_selector('#bk-in', state='attached'); sp.set_input_files('#bk-in', path); sp.wait_for_timeout(400)
    (ok if sp.evaluate("() => window.PSApp.state().xp") == 412 else bad)('Sicherungs-Datei laden')
    # g) eigene Wörter: Löschen verschiebt den Fortschritt der anderen nicht
    sp.evaluate("() => { const s = window.PSApp.state(); s.custom = [['a','A','A'],['b','B','B'],['c','C','C']]; s.cards['my:0'] = {box:1,seen:1}; s.cards['my:1'] = {box:2,seen:2}; s.cards['my:2'] = {box:5,seen:5}; localStorage.setItem('polski_szlak_v1', JSON.stringify(s)); }")
    sp.reload(); sp.wait_for_selector('#app'); sp.evaluate("() => window.PSApp.go('mywords')"); sp.wait_for_timeout(300)
    if sp.locator('[data-del="0"]').count():
        sp.click('[data-del="0"]')
        st = sp.evaluate("() => { const s = window.PSApp.state(); return [s.custom.map(w => w[0]).join(''), s.cards['my:0'] && s.cards['my:0'].box, s.cards['my:1'] && s.cards['my:1'].box, !!s.cards['my:2']]; }")
        (ok if st == ['bc', 2, 5, False] else bad)('Eigenes Wort löschen: Fortschritt der anderen bleibt richtig zugeordnet: %s' % st)
    else: bad('Eigene Wörter: Löschen-Knopf nicht gefunden')
    sx.close()

    # ---------- 3.3 Szlak 3 „Die Bücher“ und B1-Probeprüfung ----------
    tx = b.new_context(); tp = tx.new_page(); tp.on('pageerror', lambda e: errors.append(str(e)))
    tp.goto(URL); tp.wait_for_selector('#app')
    # Lernende am Ende von Szlak 2 (Spielstand von 3.2): nach dem Laden geht es in Jelenia Góra weiter, nichts geht verloren
    R2 = ['waw','lod','poz','szc','gda','tor','bia','lub','kra','zak','kat','wro','sop','mal','giz','ols','plo','cze','san','bie','prz','tar','opo','kar']
    tp.evaluate("(ids) => { const s = { app: 'polski-szlak', v: 1, base: 'de', onboarded: true, tour: true, xp: 5000, cards: { 'kar:3': { box: 4, seen: 7 } }, unlocked: 23, boss: {}, appVer: '3.2', seenVer: '3.3' }; ids.forEach(i => s.boss[i] = 80); localStorage.setItem('polski_szlak_v1', JSON.stringify(s)); }", R2)
    tp.reload(); tp.wait_for_selector('.map')
    st = tp.evaluate("() => { const s = window.PSApp.state(), D = window.PSApp.data(); return [D.units.length, D.units.findIndex(u => u.id === 'jel'), D.units.findIndex(u => u.id === 'kar'), D.units.findIndex(u => u.pack), s.unlocked, s.xp, s.cards['kar:3'].box]; }")
    (ok if st == [40, 24, 23, 36, 24, 5000, 4] else bad)('Szlak 3 nachgeladen, Reihenfolge stimmt, Stand von 3.2 bleibt, Jelenia Góra frei: %s' % st)
    (ok if tp.locator('#map-r button').count() == 3 and 'B1' in tp.inner_text('#map-r') else bad)('Karte: Szlak 1 · 2 · 3 (B1)')
    (ok if tp.locator('#book-open').count() == 1 and 'Klucz z Wieliczki' in tp.inner_text('main') else bad)('Startseite: Anias Buch mit Kapitel 1')
    tp.click('#book-open'); tp.wait_for_selector('.rd-pl')
    (ok if tp.locator('.rd-pl').count() == 9 and tp.locator('.rd-trl:not([hidden])').count() == 0 else bad)('Kapitel 1: 9 Sätze, Übersetzung zunächst verborgen')
    tp.click('#rd-tr'); (ok if tp.locator('.rd-trl:not([hidden])').count() == 9 else bad)('Übersetzung einblendbar')
    for qi in range(3):
        tp.evaluate("(qi) => { const u = window.PSApp.data().units.find(x => x.id === 'jel'); const a = u.read.q[qi].a; document.querySelector('.rd-q .opt[data-q=\"' + qi + '\"][data-k=\"' + a + '\"]').click(); }", qi)
    tp.click('#rd-check'); tp.wait_for_selector('.banner')
    st = tp.evaluate("() => [window.PSApp.state().read.jel, window.PSApp.state().xp]")
    (ok if st[0] == 100 and st[1] == 5040 else bad)('Verständnisfragen: 100 %%, +40 XP: %s' % st)
    tp.click('#back'); tp.wait_for_selector('.city-head')
    (ok if 'Beta' in tp.inner_text('.city-head') and tp.locator('[data-mode="read"] .badge').inner_text() == '100%' else bad)('Stadt: Beta-Hinweis und Kapitel-Ergebnis')
    # 3.11 Hördialog: zwei Stimmen nach Rolle, Text zunächst zu, Fragen
    tp.click('[data-mode="dialog"]'); tp.wait_for_selector('.dl-line', state='attached')
    (ok if tp.locator('.dl-line').count() == 8 and not tp.evaluate("() => document.getElementById('dl-txt').open") else bad)('Hördialog: 8 Zeilen, Text zunächst eingeklappt')
    tp.evaluate("() => { window.__pl = []; HTMLMediaElement.prototype.play = function () { window.__pl.push(this.src); setTimeout(() => this.onended && this.onended(), 5); return Promise.resolve(); }; }")
    tp.wait_for_timeout(400); tp.click('#dl-all'); tp.wait_for_timeout(600)
    pl = tp.evaluate("() => window.__pl")
    (ok if len(pl) == 8 and '/audio/gosia/' in pl[0] and '/audio/darkman/' in pl[1] else bad)('Gespräch mit zwei Stimmen (Agata = Gosia, Marek = Darek): %s' % [x.split('/audio/')[-1][:8] for x in pl[:2]])
    for qi in range(3):
        tp.evaluate("(qi) => { const u = window.PSApp.data().units.find(x => x.id === 'jel'); const a = u.listen.q[qi].a; document.querySelector('.rd-q .opt[data-q=\"' + qi + '\"][data-k=\"' + a + '\"]').click(); }", qi)
    tp.click('#dl-check'); tp.wait_for_selector('.banner')
    (ok if tp.evaluate("() => window.PSApp.state().dlg.jel") == 100 and tp.evaluate("() => document.getElementById('dl-txt').open") else bad)('Hördialog: 100 %, danach Text offen')
    tp.evaluate("() => window.PSApp.go('me')"); tp.wait_for_selector('#b1')
    b1 = tp.inner_text('#b1')
    (ok if 'Weg zu B1' in b1 and '1 / 36' in b1 and '24 / 36' in b1 else bad)('Ich: „Weg zu B1“ mit Hören 1/36 und 24/36 Orten: %s' % b1.replace(chr(10), ' | ')[:200])
    tp.click('#b1 [data-b1="write"]'); tp.wait_for_selector('[data-pi]')
    ok('B1-Übersicht: Zeile führt zur Schreibwerkstatt')
    # Spielstand mitten in Szlak 2: Szlak 3 bleibt zu
    tp.evaluate("() => { const s = window.PSApp.state(); s.unlocked = 15; s.boss = { waw: 80 }; localStorage.setItem('polski_szlak_v1', JSON.stringify(s)); }"); tp.reload(); tp.wait_for_selector('.map')
    (ok if tp.evaluate("() => window.PSApp.state().unlocked") == 15 and tp.locator('#book-open').count() == 0 else bad)('Mitten in Szlak 2: Szlak 3 noch zu, kein Buch')
    # B1-Probeprüfung komplett durchspielen
    tp.evaluate("() => window.PSApp.go('exam')"); tp.wait_for_selector('#ex-go'); tp.click('#ex-go')
    for _ in range(11):
        tp.wait_for_selector('[data-o]'); tp.locator('[data-o]').first.click(); tp.click('#ex-next')
    tp.wait_for_selector('.rd-q')
    for qi in range(3): tp.locator('.rd-q .opt[data-q="%d"]' % qi).first.click()
    tp.click('#ex-rcheck'); tp.click('#ex-next'); tp.wait_for_selector('#ex-txt')
    tp.fill('#ex-txt', 'Dzień dobry, od tygodnia nie działa ogrzewanie w moim mieszkaniu i jest bardzo zimno. Wczoraj dzwoniłem do hydraulika, ale nie odebrał. Czy mógłby Pan przysłać kogoś jutro rano, bo pracuję po południu? Pozdrawiam serdecznie, Andre')
    tp.click('#ex-wcheck'); tp.wait_for_selector('.ex-crit')
    (ok if tp.locator('.ex-crit li.ok').count() == 5 else bad)('Schreiben: alle 5 Kriterien erkannt')
    tp.click('#ex-next'); tp.wait_for_selector('[data-r]'); tp.click('[data-r="100"]'); tp.wait_for_selector('.ex-result')
    st = tp.evaluate("() => { const e = window.PSApp.state().exam; return [e.n, e.best > 0, Object.keys(e.last.sc).length]; }")
    (ok if st == [1, True, 5] else bad)('B1-Probeprüfung: fünf Teile, Ergebnis gespeichert: %s' % st)
    w = tp.evaluate("() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
    (ok if w <= 0 else bad)('Probeprüfung ohne horizontales Scrollen')
    if SHOTS: tp.screenshot(path=str(SHOT_DIR / '50_exam_result.png'), full_page=True)
    # Prüfmodus enthält die Buchkapitel
    tp.goto(URL + '?review'); tp.wait_for_selector('#rv-sec')
    tp.wait_for_function("() => document.querySelector('#rv-sec') && /Książka/.test(document.querySelector('#rv-sec').innerText)")
    ok('Prüfmodus: Abschnitt „Książka (Szlak 3)“')
    tp.wait_for_function("() => /Dialogi/.test(document.querySelector('#rv-sec').innerText) && /Pisanie/.test(document.querySelector('#rv-sec').innerText)")
    ok('Prüfmodus: Abschnitte „Dialogi“ und „Pisanie“')
    tx.close()

    # ---------- 3.4 App-Stimmen Gosia / Darek (Tondateien) ----------
    vx = b.new_context(); vp = vx.new_page(); vp.on('pageerror', lambda e: errors.append(str(e)))
    vp.add_init_script("""window.__played = []; HTMLMediaElement.prototype.play = function () { window.__played.push(this.src); setTimeout(() => this.onended && this.onended(), 5); return Promise.resolve(); };
      window.__tts = []; try { const o = window.speechSynthesis; o.speak = (u) => window.__tts.push(u.text); } catch (e) {}""")
    vp.goto(URL); vp.wait_for_selector('#ob-go')
    vp.click('#ob-why [data-v="travel"]'); vp.click('#ob-goal [data-v="3"]'); vp.click('#ob-go'); vp.wait_for_timeout(400)
    vp.evaluate("() => window.PSApp.go('me')"); vp.wait_for_selector('#vs-src')
    vp.click('#vs-src [data-v="gosia"]'); vp.wait_for_timeout(500)
    pl = vp.evaluate("() => window.__played")
    (ok if pl and '/audio/gosia/' in pl[-1] else bad)('Stimme Gosia gewählt: Probehören spielt Tondatei: %s' % (pl[-1:] if pl else pl))
    vp.evaluate("() => window.PSApp.go('city', 0)"); vp.wait_for_selector('.li [data-say]')
    vp.locator('.li [data-say]').first.click(); vp.wait_for_timeout(200)
    pl = vp.evaluate("() => window.__played")
    import urllib.request
    code = urllib.request.urlopen(pl[-1]).status if pl else 0
    (ok if pl and '/audio/gosia/' in pl[-1] and code == 200 else bad)('Wort aus Warszawa: Datei vorhanden und abgespielt (%s)' % code)
    vp.evaluate("() => { const s = window.PSApp.state(); s.vsrc = 'darkman'; }")
    vp.locator('.li [data-say]').nth(1).click(); vp.wait_for_timeout(200)
    (ok if '/audio/darkman/' in vp.evaluate("() => window.__played")[-1] else bad)('Stimme Darek: Datei aus audio/darkman')
    vx.close()
    # 3.9 Muttersprachler-Aufnahme hat Vorrang – auch ohne gewählte App-Stimme
    nx = b.new_context(); np_ = nx.new_page(); np_.on('pageerror', lambda e: errors.append(str(e)))
    np_.add_init_script("window.__played = []; HTMLMediaElement.prototype.play = function () { window.__played.push(this.src); setTimeout(() => this.onended && this.onended(), 5); return Promise.resolve(); };")
    np_.goto(URL); np_.wait_for_selector('#ob-go')
    np_.click('#ob-why [data-v="travel"]'); np_.click('#ob-goal [data-v="3"]'); np_.click('#ob-go'); np_.wait_for_timeout(300)
    np_.evaluate("() => window.PSApp.go('city', 0)"); np_.wait_for_selector('.li [data-say]')
    txt = np_.locator('.li [data-say]').first.get_attribute('data-say')
    import re as _re; re = _re
    def _fnv(t):
        t = _re.sub(r'\s+', ' ', t.replace('…', '')).strip().lower(); h = 2166136261; bb = t.encode('utf-16-le')
        for i in range(0, len(bb), 2): h ^= int.from_bytes(bb[i:i + 2], 'little'); h = (h * 16777619) & 0xFFFFFFFF
        return '%08x' % h
    nk = _fnv(txt)
    np_.route('**/audio/voices.json', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps({'v': 1, 'voices': ['gosia', 'darkman'], 'keys': [], 'native': [nk]})))
    np_.reload(); np_.wait_for_timeout(3600)
    np_.evaluate("() => window.PSApp.go('city', 0)"); np_.wait_for_selector('.li [data-say]')
    np_.locator('.li [data-say]').first.click(); np_.wait_for_timeout(200)
    pl = np_.evaluate("() => window.__played")
    (ok if pl and pl[-1].endswith('/audio/native/' + nk + '.mp3') else bad)('Muttersprachler-Aufnahme vor Gerätestimme: %s' % pl[-1:])
    np_.evaluate("() => window.PSApp.go('me')"); np_.wait_for_selector('#vs-src')
    (ok if re.search('echter Stimme|native speaker from Krak', np_.inner_text('#voice')) else bad)('Einstellungen nennen die Muttersprachler-Aufnahmen')
    nx.close()

    # ---------- 3.13 iPhone mit Stummschalter + Sätze schon in der ersten Runde ----------
    ix = b.new_context(user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1', viewport={'width': 390, 'height': 844}, has_touch=True)
    ip = ix.new_page(); ip.on('pageerror', lambda e: errors.append(str(e)))
    ip.add_init_script("""window.__pl = []; HTMLMediaElement.prototype.play = function () { window.__pl.push(this.src.slice(0, 22)); setTimeout(() => this.onended && this.onended(), 5); return Promise.resolve(); };
      navigator.audioSession = { type: 'auto', state: 'inactive' }; window.__tts = []; try { speechSynthesis.speak = (u) => window.__tts.push(u.text); } catch (e) {}""")
    ip.goto(URL); ip.wait_for_selector('#ob-go')
    st = ip.evaluate("() => [navigator.audioSession.type, window.PSApp.state().vsrc]")
    (ok if st == ['playback', 'gosia'] else bad)('iPhone: Audio-Sitzung „playback“ und Stimme Gosia als Standard: %s' % st)
    ip.click('#ob-why [data-v="travel"]')
    (ok if 'data:audio/wav;base64,' in ip.evaluate("() => window.__pl") else bad)('iPhone: erster Tipp spielt stillen Ton (entsperrt Ton trotz Stummschalter)')
    ip.evaluate("() => { const s = window.PSApp.state(); s.vsrc = ''; }")
    ip.evaluate("() => { window.__pl = []; window.PSApp.startMode('learn', 0); }"); ip.wait_for_timeout(600)
    pl = ip.evaluate("() => window.__pl")
    (ok if any(x.startswith('data:audio/wav') for x in pl) else bad)('Gerätestimme auf dem iPhone: vor dem Sprechen stiller Ton: %s' % pl[:2])
    qs = ip.evaluate("() => window.PSApp.game().qs.map(q => q.type + (q.small ? ':satz' : ''))")
    (ok if qs.count('card:satz') == 2 and qs.count('build') == 2 and qs[-1] == 'build' else bad)('Erste Lernrunde endet mit 2 Sätzen (ansehen + bauen): %s' % qs[-4:])
    ix.close()

    # ---------- 3.17 Kein dreifaches Vorsprechen: nach richtiger Antwort nur, wenn das Wort nicht gerade erst zu hören war ----------
    sx = b.new_context(locale='de-DE'); sp = sx.new_page(); sp.on('pageerror', lambda e: errors.append(str(e)))
    sp.add_init_script("""window.__said = []; HTMLMediaElement.prototype.play = function () { setTimeout(() => this.onended && this.onended(), 5); return Promise.resolve(); };
      speechSynthesis.speak = function (u) { window.__said.push(u.text); setTimeout(() => { u.onstart && u.onstart(); u.onend && u.onend(); }, 5); };""")
    sp.goto(URL); sp.wait_for_selector('#ob-go'); sp.click('#ob-why [data-v="travel"]'); sp.click('#ob-goal [data-v="3"]'); sp.click('#ob-go'); sp.wait_for_selector('.city-head')
    sp.evaluate("() => { const s = window.PSApp.state(); s.diff = 'easy'; s.vsrc = ''; window.PSApp.startMode('learn', 0); }")
    for _ in range(40):
        g = sp.evaluate("() => { const g = window.PSApp.game(); if (!g) return null; const q = g.qs[g.i]; return q ? { type: q.type, a: q.a } : null; }")
        if not g or g['type'] not in ('card', 'mc'): break
        sp.wait_for_timeout(350)
        if g['type'] == 'card': sp.click('#nx')
        else:
            sp.evaluate("(a) => { for (const b of document.querySelectorAll('.opt')) if (b.textContent.trim() === a) { b.click(); return; } }", g['a']); sp.wait_for_timeout(350)
            if sp.locator('#next').count(): sp.click('#next')
    said = sp.evaluate("() => window.__said")
    from collections import Counter as _Cn
    mx = max(_Cn([x for x in said if len(x) < 20]).values()) if said else 0
    (ok if said and mx <= 2 else bad)('Lernrunde: jedes Wort höchstens 2× vorgesprochen (Karte + „Was bedeutet das?“): max %d' % mx)
    sx.close()

    # ---------- 3.12 Hördialog in Szlak 1 (nachgeladen aus data-dialogi.json) ----------
    dx = b.new_context(); dp = dx.new_page(); dp.on('pageerror', lambda e: errors.append(str(e)))
    dp.add_init_script("window.__pl = []; HTMLMediaElement.prototype.play = function () { window.__pl.push(this.src); setTimeout(() => this.onended && this.onended(), 5); return Promise.resolve(); };")
    dp.goto(URL); dp.wait_for_selector('#ob-go'); dp.click('#ob-why [data-v="travel"]'); dp.click('#ob-goal [data-v="3"]'); dp.click('#ob-go'); dp.wait_for_selector('.city-head')
    (ok if dp.evaluate("() => !window.PSApp.data().units[0].listen && window.PSApp.data().units[0].dl === 1") else bad)('Szlak 1: Dialog noch nicht geladen (nur Merkmal)')
    dp.locator('details.more-tiles summary').click(); dp.click('[data-mode="dialog"]'); dp.wait_for_selector('.dl-line', state='attached')
    (ok if dp.locator('.dl-line').count() == 6 and dp.inner_text('h1') in ('Im Hotel', 'At the hotel') and 'beta' in dp.inner_text('main').lower() else bad)('Warszawa: Dialog „Im Hotel“ nachgeladen, 6 Zeilen, Beta: %s' % [dp.locator('.dl-line').count(), dp.inner_text('h1'), 'Beta' in dp.inner_text('main')])
    dp.wait_for_timeout(400); dp.click('#dl-all'); dp.wait_for_timeout(500)
    pl = dp.evaluate("() => window.__pl")
    (ok if len(pl) == 6 and '/audio/darkman/' in pl[0] and '/audio/gosia/' in pl[1] else bad)('Rezeptionist = Darek, Touristin = Gosia')
    # 3.16 Rolle übernehmen (Spracherkennung nachgebaut: erkennt genau den Zielsatz)
    dp.evaluate("""() => { window.webkitSpeechRecognition = function () { const me = this; this.start = () => setTimeout(() => {
        const cur = document.querySelector('.dl-line.on'); const u = window.PSApp.data().units[0].listen; const i = [...document.querySelectorAll('.dl-line')].indexOf(cur);
        const txt = u.lines[i][1]; const r = [{ transcript: txt }]; me.onresult && me.onresult({ results: [r] }); me.onend && me.onend(); }, 10); }; window.SpeechRecognition = window.webkitSpeechRecognition; }""")
    dp.click('[data-role="1"]'); dp.wait_for_selector('#dr-mic')
    for _ in range(12):
        if dp.locator('.banner').count(): break
        if dp.locator('#dr-mic').count(): dp.click('#dr-mic'); dp.wait_for_selector('#dr-next')
        if dp.locator('#dr-next').count(): dp.click('#dr-next')
        dp.wait_for_timeout(150)
    st = dp.evaluate("() => window.PSApp.state().dlgRole")
    (ok if dp.locator('.banner').count() and st and st.get('waw:1') == 100 else bad)('Rolle übernehmen: Touristin gesprochen, 100 %% gespeichert: %s' % st)
    dx.close()

    # ---------- 3.5 Weiterlernen statt warten, „sicher“ erklärt ----------
    wx = b.new_context(); wp = wx.new_page(); wp.on('pageerror', lambda e: errors.append(str(e)))
    wp.goto(URL); wp.wait_for_selector('#app')
    wp.evaluate("""() => { const tm = new Date(Date.now() + 86400000), pad = n => String(n).padStart(2, '0'), d = tm.getFullYear() + '-' + pad(tm.getMonth() + 1) + '-' + pad(tm.getDate());
      const s = { app: 'polski-szlak', v: 1, base: 'de', onboarded: true, tour: true, xp: 300, cards: {}, unlocked: 0, boss: {}, scenes: { waw: true }, done: { waw: { learn: 1, quiz: 1, build: 1 } }, appVer: '3.5', seenVer: '3.5' };
      for (let i = 0; i < 18; i++) s.cards['waw:' + i] = { box: 1, seen: 2, due: d };
      localStorage.setItem('polski_szlak_v1', JSON.stringify(s)); }""")
    wp.reload(); wp.wait_for_selector('.map')
    cta = wp.inner_text('#cta')
    (ok if 'Łódź' in cta and 'vorlernen' in cta and 'mehr für heute' in wp.inner_text('main').lower() else bad)('Stadt für heute gefestigt: Hauptknopf schlägt Vorlernen vor, „Mehr für heute“: %s' % cta)
    wp.click('#cta'); wp.wait_for_timeout(300)
    (ok if wp.evaluate("() => { const g = window.PSApp.game(); return g && g.cfg && window.PSApp.data().units[g.cfg.unit].id; }") == 'lod' else bad)('Vorlernen startet „Neue Wörter“ der nächsten Stadt')
    # bestandene Stadt mit Wörtern im Aufbau, davon einige heute fällig
    wp.evaluate("""() => { const s = window.PSApp.state(), d = new Date(), pad = n => String(n).padStart(2, '0'), td = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
      s.boss.waw = 90; s.unlocked = 1; for (let i = 0; i < 18; i++) s.cards['waw:' + i] = { box: i < 10 ? 4 : 2, seen: 6, due: i >= 15 ? td : '2099-01-01' };
      localStorage.setItem('polski_szlak_v1', JSON.stringify(s)); }""")
    wp.reload(); wp.wait_for_selector('.map'); wp.evaluate("() => window.PSApp.go('city', 0)"); wp.wait_for_selector('.city-head')
    txt = wp.inner_text('main')
    (ok if '10 sicher' in txt and '8 im Aufbau' in txt and wp.locator('[data-mode="due"]').count() == 1 else bad)('Stadt: „Wie sicher sind die Wörter?“ mit 10 sicher, 8 im Aufbau, Knopf für fällige')
    wp.click('[data-mode="due"]'); wp.wait_for_timeout(300)
    (ok if wp.evaluate("() => !!window.PSApp.game()") else bad)('Fällige Wörter der Stadt wiederholen startet')
    wp.evaluate("() => window.PSApp.go('me')"); wp.wait_for_selector('#sync')
    (ok if 'bleibt beim Anmelden erhalten' in wp.inner_text('#sync') else bad)('Konto-Bereich: Fortschritt bleibt beim Anmelden erhalten')
    wx.close()

    # 3.5.1: Karte „Bereit für die Prüfung?“ hat einen Knopf
    rx = b.new_context(); rp = rx.new_page(); rp.goto(URL); rp.wait_for_selector('#ob-go'); rp.click('#ob-go'); rp.wait_for_selector('.ripe')
    (ok if rp.locator('.ripe [data-mode="learn"]').count() == 1 else bad)('Neue Stadt: Karte „Bereit für die Prüfung?“ mit Knopf „Neue Wörter lernen“')
    rp.click('.ripe [data-mode="learn"]'); rp.wait_for_timeout(300)
    (ok if rp.evaluate("() => !!window.PSApp.game()") else bad)('Knopf startet „Neue Wörter“')
    rx.close()

    # 3.6 Schreibtraining: auch bei „Antippen“ immer Eingabefeld
    zx = b.new_context(); zp = zx.new_page(); zp.goto(URL); zp.wait_for_selector('#app')
    zp.evaluate("() => { const s = { app: 'polski-szlak', v: 1, base: 'de', onboarded: true, tour: true, xp: 50, input: 'tap', cards: {}, unlocked: 0, boss: {}, appVer: '3.6', seenVer: '3.6' }; for (let i = 0; i < 8; i++) s.cards['waw:' + i] = { box: 1, seen: 1, due: '2000-01-01' }; localStorage.setItem('polski_szlak_v1', JSON.stringify(s)); }")
    zp.reload(); zp.wait_for_selector('.map'); zp.evaluate("() => window.PSApp.go('practice')"); zp.wait_for_selector('[data-mode="writeall"]')
    zp.click('[data-mode="writeall"]'); zp.wait_for_timeout(400)
    st = zp.evaluate("() => [!!document.querySelector('main input[type=text], main input:not([type]), main textarea'), document.querySelectorAll('[data-inp]').length, window.PSApp.game() && window.PSApp.game().qs.length]")
    (ok if st[0] and st[1] == 0 and st[2] == 8 else bad)('Schreibtraining: Eingabefeld trotz „Antippen“, alle 8 gelernten Wörter: %s' % st)
    sets = zp.evaluate("async () => { const out = []; for (let k = 0; k < 2; k++) { window.PSApp.go('practice'); await new Promise(r => setTimeout(r, 100)); const s = window.PSApp.state(); for (let i = 8; i < 18; i++) s.cards['waw:' + i] = { box: 1, seen: 1, due: '2000-01-01' }; for (let i = 0; i < 18; i++) s.cards['lod:' + i] = { box: 2, seen: 1, due: '2099-01-01' }; window.PSApp.startMode('writeall'); await new Promise(r => setTimeout(r, 100)); out.push(window.PSApp.game().qs.map(q => q.id).sort().join(',')); } return out; }")
    (ok if sets[0] != sets[1] else bad)('Schreibtraining: zwei Runden bringen unterschiedliche Wörter')
    rv = zp.evaluate("async () => { const s = window.PSApp.state(); for (let i = 0; i < 18; i++) { s.cards['waw:' + i] = { box: 1, seen: 1, due: '2000-01-01' }; s.cards['lod:' + i] = { box: 1, seen: 1, due: '2000-01-01' }; } const out = []; for (let k = 0; k < 3; k++) { window.PSApp.startMode('review'); await new Promise(r => setTimeout(r, 100)); out.push(window.PSApp.game().qs.map(q => q.id).join(',')); } return out; }")
    (ok if len(set(rv)) > 1 and any('lod:' in x for x in rv) else bad)('Wiederholen: Runden unterschiedlich, nicht nur Warszawa')
    zp.evaluate("() => { const s = window.PSApp.state(), d = new Date(), day = (d.getDay() + 6) % 7; d.setDate(d.getDate() - day); const pad = n => String(n).padStart(2, '0'), wk = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); s.wlog = {}; s.wlog[wk] = { m: 23 }; localStorage.setItem('polski_szlak_v1', JSON.stringify(s)); }")
    zp.reload(); zp.wait_for_selector('.map')
    (ok if '23 Wörter neu sicher' in zp.inner_text('.hero') else bad)('Startseite: „Diese Woche 23 Wörter neu sicher“')
    zx.close()

    # 3.6.1 Ab und zu selbst schreiben (Antippen)
    ax = b.new_context(); ap = ax.new_page(); ap.goto(URL); ap.wait_for_selector('#app')
    ap.evaluate("() => { const s = { app: 'polski-szlak', v: 1, base: 'de', onboarded: true, tour: true, xp: 50, input: 'tap', diff: 'hard', cards: {}, unlocked: 0, boss: {}, appVer: '3.6.1', seenVer: '3.6.1' }; for (let i = 0; i < 18; i++) s.cards['waw:' + i] = { box: 1, seen: 1, due: '2099-01-01' }; localStorage.setItem('polski_szlak_v1', JSON.stringify(s)); }")
    ap.reload(); ap.wait_for_selector('.map')
    ap.evaluate("() => window.PSApp.startMode('type', 0)"); ap.wait_for_timeout(300)
    q1 = ap.locator('.auto-w').count()
    ap.locator('main .opt').first.click(); ap.wait_for_timeout(200); ap.locator('#next, button:has-text("Weiter")').first.click(); ap.wait_for_timeout(300)
    q2 = ap.locator('.auto-w').count(); inp = ap.locator('main input').count()
    (ok if q1 == 0 and q2 == 1 and inp >= 1 else bad)('Antippen: Frage 1 antippen, Frage 2 „Diesmal selbst schreiben“ mit Eingabefeld: %s' % [q1, q2, inp])
    ap.click('#autow-tap'); ap.wait_for_timeout(200)
    (ok if ap.locator('.auto-w').count() == 0 and ap.locator('main .opt').count() >= 2 else bad)('„Lieber antippen“ wechselt zurück')
    ax.close()

    # 3.7 Prüfstand: „geprüft“-Badge und Server-Stand im Prüfmodus
    qx = b.new_context(); qp = qx.new_page()
    qp.route('https://supabase.arndt-software.de/rest/v1/rpc/ps_review_status', lambda r: r.fulfill(status=200, content_type='application/json', body='[{"k":"r:jel:0","ok":true,"who":"Magdalena"},{"k":"w:waw:0","ok":true,"who":"Magdalena"}]'))
    qp.goto(URL); qp.wait_for_selector('#ob-go'); qp.click('#ob-go'); qp.wait_for_selector('.city-head')
    qp.evaluate("() => window.PSApp.go('city', window.PSApp.data().units.findIndex(u => u.id === 'sop'))"); qp.wait_for_function("() => /Sopot/.test(document.querySelector('.city-head').innerText)")
    hd = qp.inner_text('.city-head').lower(); (ok if ('geprüft' in hd or 'checked' in hd) and 'beta' not in hd else bad)('Sopot: „✓ geprüft“: %s' % hd[:120])
    qp.goto(URL + '?review'); qp.wait_for_selector('#rv-sec'); qp.wait_for_timeout(500)
    qp.click('#rv-sec [data-v="rd"]'); qp.wait_for_timeout(200)
    (ok if '1/144' in qp.inner_text('#rv-sec') else bad)('Prüfmodus zählt Server-Stand mit: %s' % qp.inner_text('#rv-sec')[:80])
    qx.close()

    # 3.7.1 Rückmeldungen nur für Administratoren
    import json as _j3
    rows = [{'created_at': '2026-11-03T08:00:00Z', 'msg': 'REVIEW ✓ 20: w:sop:0 w:sop:1', 'ctx': 'review|Magdalena Arndt', 'lang': 'de', 'ver': '3.7'},
            {'created_at': '2026-11-03T08:05:00Z', 'msg': 'REVIEW ✗ [w:jel:1] ogłoszenie → lepiej: anons', 'ctx': 'review|Magdalena Arndt|w:jel:1', 'lang': 'de', 'ver': '3.7'},
            {'created_at': '2026-11-03T08:06:00Z', 'msg': 'REVIEW ✗ [w:waw:1] dzień dobry → Test', 'ctx': 'review|?|w:waw:1', 'lang': 'de', 'ver': '3.6'},
            {'created_at': '2026-11-03T08:07:00Z', 'msg': 'Tippfehler bei kawa', 'ctx': 'Quiz · Warszawa', 'lang': 'de', 'ver': '3.7'}]
    for admin in (True, False):
        mx = b.new_context(); mp = mx.new_page()
        mp.route('https://supabase.arndt-software.de/rest/v1/rpc/ps_feedback_admin', (lambda r: r.fulfill(status=200, content_type='application/json', body=_j3.dumps(rows))) if admin else (lambda r: r.fulfill(status=403, content_type='application/json', body='{"code":"42501","message":"nicht berechtigt"}')))
        mp.goto(URL); mp.wait_for_selector('#app')
        mp.evaluate("() => { localStorage.setItem('polski_szlak_v1', JSON.stringify({ app: 'polski-szlak', v: 1, base: 'de', onboarded: true, tour: true, xp: 1, cards: {}, appVer: '3.7.1', seenVer: '3.7.1' })); localStorage.setItem('polski_szlak_auth', JSON.stringify({ at: 'x', rt: 'y', exp: Date.now() + 3600000, email: 'a@b.de', uid: '00000000-0000-0000-0000-00000000000a', last: Date.now() })); }")
        mp.reload(); mp.wait_for_selector('.map'); mp.evaluate("() => window.PSApp.go('me')"); mp.wait_for_timeout(600)
        if admin:
            txt = mp.inner_text('#adm') if mp.locator('#adm').count() else ''
            (ok if 'Magdalena' in txt and '✓ 20' in txt and 'Korrekturvorschläge (1)' in txt and '(1)' in txt else bad)('Admin: Rückmeldungen mit Prüfstand, 1 Korrektur, Testzeilen ausgeblendet')
            with mp.expect_download() as dl: mp.click('#adm-csv')
            (ok if dl.value.suggested_filename.startswith('ps_feedback-') else bad)('Admin: CSV für Claude')
        else:
            (ok if mp.locator('#adm').count() == 0 else bad)('Kein Admin: Bereich unsichtbar')
        mx.close()

    # 3.8 Szlak 1 geschafft: Feier, Urkunde, Wiederholungs-Check
    cx2 = b.new_context(); cp = cx2.new_page(); cp.goto(URL); cp.wait_for_selector('#app')
    cp.evaluate("() => { const ids = ['waw','lod','poz','szc','gda','tor','bia','lub','kra','zak','kat','wro'], s = { app: 'polski-szlak', v: 1, base: 'de', onboarded: true, tour: true, xp: 900, cards: {}, unlocked: 12, boss: {}, appVer: '3.8', seenVer: '3.8' }; ids.forEach(i => { s.boss[i] = 80; for (let k = 0; k < 18; k++) s.cards[i + ':' + k] = { box: 4, seen: 5, due: '2099-01-01' }; }); localStorage.setItem('polski_szlak_v1', JSON.stringify(s)); }")
    cp.reload(); cp.wait_for_selector('.map')
    (ok if cp.locator('#szc').count() == 1 and 'Sopot' in cp.inner_text('#szc') else bad)('Startseite: „Szlak 1 geschafft“ mit Weiter nach Sopot')
    cp.click('[data-cert="1"]'); cp.wait_for_selector('.cert')
    (ok if 'Szlak 1 geschafft' in cp.inner_text('.cert') and '12' in cp.inner_text('.cert') else bad)('Urkunde Szlak 1')
    cp.fill('#cert-name', 'Lena'); cp.dispatch_event('#cert-name', 'change'); cp.wait_for_timeout(200)
    (ok if 'Lena' in cp.inner_text('.cert') else bad)('Name auf der Urkunde')
    with cp.expect_download() as dl: cp.click('#cert-share')
    import tempfile as _tf2; pth = _tf2.mktemp(suffix='.png'); dl.value.save_as(pth); hdr = open(pth, 'rb').read(24)
    (ok if hdr[:8] == b'\x89PNG\r\n\x1a\n' and int.from_bytes(hdr[16:20], 'big') == 1080 else bad)('Urkunde als Bild (PNG 1080 px)')
    cp.click('.no-print [data-more="szcheck"]'); cp.wait_for_timeout(300)
    (ok if cp.evaluate("() => { const g = window.PSApp.game(); return g && g.qs.length; }") == 20 else bad)('Wiederholungs-Check: 20 Fragen')
    cx2.close()

    # 3.9 Tagesrunde mit Serie
    dx = b.new_context(); dp = dx.new_page(); dp.on('pageerror', lambda e: errors.append(str(e))); dp.goto(URL); dp.wait_for_selector('#app')
    dp.evaluate("() => { const s = { app: 'polski-szlak', v: 1, base: 'de', onboarded: true, tour: true, xp: 300, cards: {}, unlocked: 1, boss: { waw: 80 }, appVer: '3.9', seenVer: '3.9' }; for (let i = 0; i < 18; i++) s.cards['waw:' + i] = { box: 2, seen: 3, due: '2000-01-01' }; localStorage.setItem('polski_szlak_v1', JSON.stringify(s)); }")
    dp.reload(); dp.wait_for_selector('.day-box')
    dp.click('.day-box [data-more="dayround"]'); dp.wait_for_timeout(300)
    nq = dp.evaluate("() => window.PSApp.game() && window.PSApp.game().qs.length")
    (ok if nq and 8 <= nq <= 10 else bad)('Tagesrunde: etwa 9 Fragen (%s)' % nq)
    (ok if play_through(dp) and '1 Tage in Folge' in dp.inner_text('.result') else bad)('Tagesrunde: Serie startet mit 1')
    dp.evaluate("() => window.PSApp.go('home')"); dp.wait_for_selector('.day-box')
    (ok if 'erledigt' in dp.inner_text('.day-box') else bad)('Startseite: Tagesrunde erledigt')
    dx.close()

    (ok if not OPTQ else bad)('Antwortoptionen eindeutig in allen Modi' + ('' if not OPTQ else ': ' + ' | '.join(OPTQ[:3])))
    real = [e for e in errors if 'speechSynthesis' not in e and 'supabase' not in e and 'Failed to load resource' not in e and 'CORS' not in e]
    (ok if not real else bad)('Keine JS-Fehler' + ('' if not real else ': ' + ' | '.join(real[:3])))
    b.close()

print(f'\n{len(oks)} OK, {len(fails)} Fehler')
print('PASS' if not fails else 'FAIL')
sys.exit(1 if fails else 0)
