/* Polski Szlak – Oberfläche & Spielmodi. Daten: #ps-data (JSON), Logik: PSCore (core.js). */
(function () {
  'use strict';
  var C = window.PSCore;
  /* Rohdaten bleiben unverändert (Duell: gleiche Fragen auf allen Handys); D = Anzeige mit Sprecherform (3.0) */
  var RAW = JSON.parse(document.getElementById('ps-data').textContent);
  var D = RAW, U = RAW.units, ALTG = {}, WALT = {};
  function gwalk(x, g) {
    if (typeof x === 'string') {
      if (x.indexOf('{') < 0 || !C.hasG(x)) return x;
      var a = C.gform(x, g), b = C.gform(x, g === 'f' ? 'm' : 'f');
      ALTG[C.norm(a)] = b;
      x.replace(/\{([^{}|]*)\|([^{}|]*)\}/g, function (m, mm, ff) { var mine = g === 'f' ? ff : mm, other = g === 'f' ? mm : ff; WALT[C.norm(mine)] = other; return m; });
      return a;
    }
    if (Array.isArray(x)) return x.map(function (y) { return gwalk(y, g); });
    if (x && typeof x === 'object') { var o = {}; Object.keys(x).forEach(function (k) { o[k] = gwalk(x[k], g); }); return o; }
    return x;
  }
  /* 3.0: „Dla Polaków“ (600 Fragen) wird erst bei Bedarf geladen (data-polacy.json, offline aus dem Service-Worker-Cache) */
  var POL_URL = 'data-polacy.json', polWait = null;
  /* 3.3: Szlak 2 (A2) und 3 (B1) kommen aus data-szlak.json und werden direkt nach Szlak 1 eingefügt – Fortschritt hängt nur an den IDs */
  var S3_URL = 'data-szlak.json', s3Wait = null;
  /* 3.10: Schreibwerkstatt aus data-pisanie.json */
  var PI_URL = 'data-pisanie.json', piWait = null, piOff = false;
  /* 3.12: Hördialoge Szlak 1/2 aus data-dialogi.json (Orte tragen nur "dl"); DLM wird bei jedem loadData eingesetzt */
  var DL_URL = 'data-dialogi.json', dlWait = null, DLM = null;
  /* 3.16: Kultur-Daten aus data-kultura.json – wird kurz nach dem Start im Hintergrund geholt, spätestens beim ersten Spiel, das sie braucht */
  var CU_URL = 'data-kultura.json', cuWait = null, CU_MODES = ['whoami', 'tf', 'timeline', 'hl', 'pin', 'memo_p', 'memo_y', 'daily', 'duel', 'face'];
  function needCult(cb, quiet) {
    if (RAW.culture || !RAW.cultLazy) return cb();
    if (!cuWait) cuWait = fetch(CU_URL).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(function (j) { RAW.culture = j; delete RAW.cultLazy; loadData(); }, function (e) { cuWait = null; throw e; });
    cuWait.then(cb, function () { if (!quiet) toast(t('lazy_fail')); });
  }
  function needDlg(cb, quiet) {
    if (DLM || !RAW.dlgLazy) return cb();
    if (!dlWait) dlWait = fetch(DL_URL).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(function (j) { DLM = j; loadData(); }, function (e) { dlWait = null; throw e; });
    dlWait.then(cb, function () { if (!quiet) toast(t('lazy_fail')); });
  }
  function needWrite(cb, quiet) {
    if (RAW.write || !RAW.writeLazy) return cb();
    if (!piWait) piWait = fetch(PI_URL).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(function (j) { RAW.write = j; delete RAW.writeLazy; loadData(); }, function (e) { piWait = null; throw e; });
    piWait.then(cb, function () { if (!quiet) toast(t('lazy_fail')); else { piOff = true; cb(); } });
  }
  function addUnits(arr) {
    var u = RAW.units, k = 0, have = {}; while (k < u.length && !u[k].pack) k++;
    u.forEach(function (x) { have[x.id] = 1; });
    RAW.units = u.slice(0, k).concat(arr.filter(function (x) { return x && x.id && !have[x.id]; }), u.slice(k)); delete RAW.unitsLazy;
    loadData(); fixUnlock();
  }
  function needS3(cb) {
    if (!RAW.unitsLazy) { if (cb) cb(); return; }
    if (!s3Wait) s3Wait = fetch(S3_URL).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(addUnits, function (e) { s3Wait = null; throw e; });
    s3Wait.then(function () { if (cb) cb(); }, function () {});
  }
  function needPolacy(cb, quiet) {
    if (RAW.polacy) return cb();
    if (!polWait) polWait = fetch(POL_URL).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(function (j) { RAW.polacy = j; loadData(); }, function (e) { polWait = null; throw e; });
    polWait.then(cb, function () { if (!quiet) toast(t('lazy_fail')); });
  }
  function loadData() { ALTG = {}; WALT = {}; if (DLM) RAW.units.forEach(function (u) { if (DLM[u.id] && !u.listen) u.listen = DLM[u.id]; }); D = gwalk(RAW, S.gender === 'f' ? 'f' : 'm'); U = D.units; }
  /* Antwort prüfen; die andere Sprecherform gilt immer auch als richtig */
  function chk(input, target, opts) {
    var r = C.checkAnswer(input, target, opts); if (r.ok) return r;
    var alts = [ALTG[C.norm(target)], String(target).split(' ').map(function (w) { var k = C.norm(w); return WALT[k] ? w.replace(new RegExp(k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), WALT[k]) : w; }).join(' ')];
    for (var i = 0; i < alts.length; i++) { if (!alts[i] || alts[i] === target) continue; var r2 = C.checkAnswer(input, alts[i], opts); if (r2.ok || (r.kind === 'wrong' && r2.kind !== 'wrong')) return r2; }
    return r;
  }
  var KEY = 'polski_szlak_v1';
  var $app = document.getElementById('app');

  /* ---------- Texte (UI-Sprache = Basissprache) ---------- */
  var TX = {
    de: {
      nav_home: 'Start', nav_practice: 'Üben', nav_album: 'Album', nav_me: 'Ich',
      level: 'Stufe', week: 'Diese Woche', of: 'von', days: 'Tagen', wk_streak: 'Wochen in Folge',
      total_days: 'Lerntage gesamt', mastered: 'Wörter sicher', due: 'fällig', continue: 'Weiter auf dem Szlak',
      review: 'Wiederholen', review_d: 'Was dein Gedächtnis gerade vergisst', daily: 'Tagesrätsel', daily_d: '10 Fragen, heute für dich gleich',
      blitz: 'Blitz 60', blitz_d: 'Eine Minute, so viele wie möglich', cases: 'Fall-Werkstatt', cases_d: 'Die 7 Fälle mit Sätzen statt Tabellen',
      sounds: 'Laut-Detektiv', sounds_d: 'cz, sz, rz, ł, ą … richtig hören', twister: 'Zungenbrecher', twister_d: 'Sprich die Klassiker nach',
      prices: 'Preise hören', prices_d: 'Złoty-Beträge verstehen', duel: 'Familienduell', duel_d: '2–4 Leute an einem Handy',
      face: 'Gegenüber', face_d: '2 Leute, 1 Handy: wer tippt zuerst?', face_rules: 'Legt das Handy flach zwischen euch – jeder hat seine Bildschirmhälfte. Beide sehen dieselbe Frage. Wer zuerst richtig tippt, bekommt den Punkt. Falsch getippt = für diese Frage gesperrt.', face_n: 'Fragen', face_fast: 'war schneller', face_wrong: 'Falsch – gesperrt', face_point: '+1 Punkt!', face_nobody: 'Keiner wusste es', face_win: 'Gewonnen!', face_lose: 'Knapp verloren', face_quit: 'Beenden',
      mistakes: 'Fehlerheft', mistakes_d: 'Deine Stolpersteine gezielt', mywords: 'Meine Wörter', mywords_d: 'Eigene Vokabeln, z. B. aus deinem Beruf',
      lex: 'Wortschatz', lex_d: 'Alle Wörter aus deinen Lektionen nachschlagen', lex_ph: 'Suchen: Polnisch oder Deutsch', lex_seen: 'Schon gelernt', lex_all: 'Alle offenen Städte', lex_count: '{n} Wörter', lex_one: '1 Wort', lex_none: 'Nichts gefunden.', lex_more: 'In allen offenen Städten suchen', lex_empty: 'Noch keine Wörter gelernt. Starte in einer Stadt mit „Neue Wörter“.', lex_mic_pl: 'Polnisch sprechen', lex_mic_x: 'Deutsch sprechen', lex_listen: 'Ich höre zu …',
      learn: 'Neue Wörter', learn_d: 'Hören, sehen, merken', quiz: 'Quiz', quiz_d: 'Gemischte Fragen', listen: 'Hören', listen_d: 'Nur das Ohr zählt',
      type: 'Schreiben', type_d: 'Selbst tippen statt wählen', build: 'Satzbau', build_d: 'Sätze aus Wörtern bauen', cloze: 'Lückensatz', cloze_d: 'Das fehlende Wort finden',
      match: 'Paare', match_d: 'Memory gegen die Uhr', speak: 'Sprechen', speak_d: 'Laut nachsprechen', scene: 'Szene', scene_d: 'Ein echtes Gespräch vor Ort',
      boss: 'Stadtprüfung', boss_d: '12 Fragen, 3 Leben. Schaltet die nächste Stadt frei', locked: 'Noch gesperrt', test_out: 'Abkürzung: Prüfung direkt machen',
      can: 'Danach kannst du', tip: 'Kurz erklärt', words: 'Wortschatz', check: 'Prüfen', next: 'Weiter', skip: 'Überspringen', right: 'Richtig', wrong: 'Nicht ganz',
      solution: 'Lösung', almost_dia: 'Richtig, achte auf die polnischen Buchstaben', almost_typo: 'Fast, ein Tippfehler', listen_again: 'Nochmal hören', slow: 'Langsam',
      done: 'Fertig', score: 'Ergebnis', xp: 'XP', combo: 'Kombo', back: 'Zurück', home: 'Zur Karte', again: 'Nochmal', share: 'Ergebnis kopieren', copied: 'Kopiert',
      postcards: 'Postkarten', krasnale: 'Krasnale', krasnal_found: 'Du hast einen Krasnal gefunden', krasnal_hint: 'Die Bronzezwerge aus Wrocław verstecken sich nach Übungen. Jeder bringt ein neues Wort mit.',
      postcard_new: 'Neue Postkarte', unlocked: 'Neue Stadt freigeschaltet', passed: 'Bestanden', failed: 'Diesmal nicht. Die Fehler kommen in dein Fehlerheft.',
      settings: 'Einstellungen', base_lang: 'Ich lerne Polnisch über', goal: 'Wochenziel (Lerntage)', len: 'Länge einer Runde', short: 'Kurz', medium: 'Mittel', long: 'Lang',
      hardcore: 'Strenger Schreibmodus (Akzente zählen, doppelte XP)', theme: 'Darstellung', auto: 'Automatisch', light: 'Hell', dark: 'Dunkel',
      backup: 'Fortschritt sichern', backup_d: 'Kopiere diesen Text und füge ihn auf einem anderen Gerät wieder ein.', restore: 'Wiederherstellen', restored: 'Fortschritt geladen', bad_backup: 'Der Text ist kein gültiger Spielstand.',
      reset: 'Alles zurücksetzen', reset_q: 'Wirklich alles löschen? Tippe nochmal zum Bestätigen.',
      vs_last: 'Du gegen dich letzte Woche', this_w: 'diese Woche', last_w: 'letzte Woche',
      fresh: 'Neue Woche, frischer Start', fresh_d: 'Letzte Woche: {a} von {g} Lerntagen. Diese Woche zählt neu.', fresh_ok: 'Wochenziel letzte Woche erreicht. Stark.',
      pause_ok: 'Ein Tag Pause bricht hier nichts. Gezählt wird die Woche.',
      no_due: 'Gerade ist nichts fällig. Wir nehmen deine schwächsten Wörter.', empty_mistakes: 'Dein Fehlerheft ist leer.',
      add: 'Hinzufügen', pl: 'Polnisch', meaning: 'Bedeutung', mywords_empty: 'Noch keine eigenen Wörter. Füge Vokabeln hinzu, die du wirklich brauchst.', practice_mine: 'Meine Wörter üben', delete: 'Löschen',
      d2: 'Duell-Code (2 Handys)', d2_d: 'Jeder spielt am eigenen Handy. Gleicher Code = exakt dieselben 20 Fragen, egal wie weit ihr seid.', d2_new: 'Neuen Code erstellen', d2_code: 'Code', d2_bad: 'Code ungültig. Beispiel: KOT-472-1', d2_level: 'Stufe (steckt im Code)',
      d2_check: 'Prüfzeichen', d2_check_d: 'Vergleicht das Prüfzeichen, bevor ihr startet. Nur wenn beide dasselbe sehen, habt ihr dieselben Fragen – sonst bei beiden die App neu laden.', d2_send_code: 'Code teilen', d2_share: 'Ergebnis teilen', d2_time: 'Zeit',
      d2_paste: 'Ergebnis von deinem Gegenüber hier einfügen', d2_compare: 'Vergleichen', d2_win: 'Du gewinnst!', d2_lose: 'Dein Gegenüber gewinnt', d2_other_code: 'Anderer Code – das Ergebnis gehört nicht zu diesem Duell.', d2_other_check: 'Anderes Prüfzeichen – ihr hattet nicht dieselben Fragen. Bitte bei beiden die App neu laden.', d2_unreadable: 'Kein Ergebnis gefunden (z. B. „15/20 · 2:13“).', d2_same: 'Gleiche Fragen bestätigt',
      d2_name: 'Dein Name (für Ergebnis und Rangliste)', d2_me: 'Ich', d2_pol: 'Dla Polaków (Muttersprachler)', d2_learn: 'Lernende', d2_weight: 'Punkte ×',
      d2_mix: 'Gemischt spielen: Dein Gegenüber nimmt denselben Code mit eigener Stufe, z. B. KOT-472-1 gegen KOT-472-P2. Dann gibt es unterschiedliche Fragen, und die richtigen Antworten werden gewichtet: Stufe 1 ×1 · 2 ×1,5 · 3 ×2 · P1 ×2 · P2 ×2,5 · P3 ×3.',
      d2_rec: 'Empfohlen für dich', d2_mixed: 'Gemischtes Duell – unterschiedliche Fragen, Punkte gewichtet', d2_pts: 'Punkte', d2_inp_diff: 'Hinweis: Ihr habt mit unterschiedlicher Antwortart gespielt (W = Schreiben, S = Sprechen, T = Antippen).',
      d2_other_base: 'Anderer Code-Stamm – das Ergebnis gehört nicht zu diesem Duell.',
      rank: 'Rangliste', rank_d: 'Auf diesem Handy gespeichert (wird mit „Fortschritt sichern“ mitgesichert). Es zählen nur Ergebnisse mit gültiger Prüfsumme, jedes Duell nur einmal. Sortiert nach Siegen, dann Punkten.',
      rank_empty: 'Noch keine Duelle eingetragen. Nach einem Duell-Code-Spiel das Ergebnis deines Gegenübers einfügen und vergleichen.', rank_g: 'Spiele', rank_w: 'Siege', rank_d2: 'Unent.', rank_pts: 'Punkte', rank_clear: 'Rangliste löschen', rank_clear_q: 'Rangliste wirklich löschen?',
      rank_added: 'In die Rangliste eingetragen.', rank_dupe: 'Dieses Duell steht schon in der Rangliste.', rank_unsigned: 'Nicht in die Rangliste eingetragen: Das Ergebnis hat keine gültige Prüfsumme (verändert oder alte App-Version).',
      players: 'Spieler', start: 'Los geht’s', turn: 'ist dran', winner: 'gewinnt', tie: 'Unentschieden',
      duel_quiz: 'Wortquiz', pm: 'Państwa-Miasta', pm_d: 'Stadt-Land-Fluss auf Polnisch', pm_letter: 'Buchstabe', pm_pass: 'Gib das Handy an', pm_ready: 'Bereit – Buchstabe zeigen',
      pm_done: 'Fertig', pm_check: 'Auswertung', pm_count: 'Punkte zählen', pm_next_round: 'Nächste Runde', pm_round: 'Runde', pm_examples: 'Möglich wäre',
      pm_valid: 'gilt', pm_invalid: 'gilt nicht', pm_total: 'Gesamt', pm_lookaway: 'Die anderen schauen bitte weg.', pm_mode: 'Spiel',
      pm_rules: 'Zu jedem Buchstaben ein polnisches Wort pro Kategorie. Einzigartig = 10, doppelt = 5, als Einzige/r gültig = 20 Punkte. Unbekannte Wörter kann die Runde per Tipp gelten lassen. Jedes Spiel nimmt 5 zufällige Kategorien.',
      memo_w: 'Wort-Memory', memo_w_d: 'Paare aus allen offenen Städten', memo_p: 'Orte-Memory', memo_p_d: 'Ort und Beschreibung finden', memo_y: 'Jahres-Memory', memo_y_d: 'Jahreszahl und Ereignis verbinden',
      pol: 'Dla Polaków', pol_d: 'Mówisz po polsku? Sprawdź, jak dobrze – ortografia, poprawność, frazeologia i wiedza.',
      pol_intro: 'Strefa dla osób, dla których polski jest językiem ojczystym lub które znają go bardzo dobrze. Wszystko po polsku.',
      pol_lv: 'Twój poziom', pol_lvx: 'jeszcze bez testu', pol_lv0: 'podstawowy', pol_lv1: 'dobry', pol_lv2: 'bardzo dobry', pol_lv3: 'mistrz',
      pol_test: 'Test poziomu', pol_test_d: '18 pytań, po 3 z każdej kategorii – od łatwych do bardzo trudnych.',
      pol_qlv: 'Poziom pytań', pol_mix: 'Mieszanka', pol_mix_d: '10 pytań ze wszystkich kategorii', pol_res_up: 'Gratulacje! Nowy poziom', pol_res: 'Twój wynik testu',
      pol_c_ortografia: 'Ortografia', pol_c_ortografia_d: 'ó/u, rz/ż, ch/h, nie razem czy osobno',
      pol_c_poprawnosc: 'Poprawna polszczyzna', pol_c_poprawnosc_d: 'Typowe błędy: wziąć czy wziąść?',
      pol_c_aspekt: 'Aspekt i czasowniki', pol_c_aspekt_d: 'Dokonany, niedokonany, czasowniki ruchu',
      pol_c_liczebniki: 'Liczebniki', pol_c_liczebniki_d: 'Dwóch, dwie, dwoje – i odmiana',
      pol_c_frazeologia: 'Frazeologia', pol_c_frazeologia_d: 'Idiomy, przysłowia, skrzydlate słowa',
      pol_c_wiedza: 'Wiedza o Polsce', pol_c_wiedza_d: 'Literatura, historia, geografia, kultura',
      inp: 'Antworten durch', inp_write: 'Schreiben', inp_speak: 'Sprechen', inp_tap: 'Antippen', inp_rather: 'Lieber',
      inp_write_d: 'Du tippst die Antwort selbst ein – am meisten Lerneffekt.', inp_speak_d: 'Du sagst die Antwort laut (Mikro). Ohne Mikro: laut sagen, aufdecken, selbst bewerten.', inp_tap_d: 'Du wählst die Antwort aus vier Vorschlägen – nur lesen, nichts schreiben.',
      inp_say: 'Sag die Antwort auf Polnisch', inp_reveal: 'Aufdecken', inp_ok: 'Richtig gesagt', inp_no: 'Falsch gesagt', inp_selfq: 'Laut gesagt? Dann aufdecken und ehrlich bewerten.',
      speak_tap: 'Tippe aufs Mikro und sprich', speak_self: 'Sprich laut nach. Wie lief es?', speak_good: 'Gut', speak_retry: 'Nochmal', you_said: 'Erkannt',
      no_mic: 'Spracherkennung ist hier nicht verfügbar. Sprich laut nach und bewerte dich selbst.',
      tts_missing: 'Dein Gerät hat keine polnische Stimme. Der Text bleibt sichtbar.',
      ob_title: 'Polnisch lernen, Stadt für Stadt.', ob_sub: 'Eine Reise über den Szlak: 36 Orte von A1 bis B1, echte Gespräche, kurze Runden. Ohne Druck, ohne schlechtes Gewissen.',
      ob_why: 'Wofür lernst du?', why_travel: 'Reisen', why_family: 'Familie & Freunde', why_work: 'Arbeit', why_curious: 'Neugier',
      ob_goal: 'An wie vielen Tagen pro Woche willst du üben?', ob_go: 'Los nach Warszawa',
      hear: 'Was hörst du?', choose_meaning: 'Was bedeutet das?', choose_pl: 'Wie sagt man das auf Polnisch?', type_pl: 'Schreib es auf Polnisch', build_pl: 'Bau den Satz', fill: 'Welches Wort fehlt?',
      price_q: 'Welcher Betrag?', sound_q: 'Wie klingt der markierte Teil?', hear_word: 'Welches Wort hörst du?', case_q: 'Welche Form passt?',
      learned_today: 'Das kannst du jetzt sagen', pairs_left: 'Paare übrig', time_left: 'Sekunden',
      week_short: ['Mo','Di','Mi','Do','Fr','Sa','So'], city_progress: 'sicher', all_cities: 'Alle Städte',
      diff: 'Schwierigkeit', diff_easy: 'Leicht', diff_medium: 'Mittel', diff_hard: 'Schwer',
      diff_easy_d: 'Viel Auswahl, Akzente egal, Übersetzungen sichtbar.',
      diff_medium_d: 'Mehr Hören und Schreiben, Diktate, Prüfung ab 70 %. 1,5-fache XP.',
      diff_hard_d: 'Fast alles selbst schreiben, 6 Optionen, Akzente zählen, Übersetzungen versteckt, Prüfung 15 Fragen / 2 Leben / 80 %. Doppelte XP.',
      dictate: 'Schreib, was du hörst', translate_pl: 'Übersetze ins Polnische', show_tr: 'Übersetzung zeigen',
      skip_q: 'Frage überspringen', skip_city: 'Stadt überspringen', skip_city_d: 'Die nächste Stadt wird frei. Die Postkarte gibt es nur mit bestandener Prüfung.',
      skipped_city: 'Übersprungen', skipped_toast: 'Weiter geht\u2019s in', free_roam: 'Freie Reise: alle Städte sofort offen',
      placement: 'Einstufungstest', placement_d: 'Du kannst schon etwas? 3 Fragen pro Stadt (eine zum Antippen, zwei zum Schreiben). Alles, was du sicher kannst, wird übersprungen – du startest dort, wo es hakt.',
      placement_res: 'Dein Start', placement_all: 'Alle Städte sitzen. Freie Reise ist an.',
      ob_diff: 'Wie schwer soll es sein?', ob_place: 'Ich kann schon etwas: Einstufungstest',
      nav_land: 'Polska', land: 'Land und Leute', land_d: 'Geschichte, Bräuche, Menschen und Orte. Jede Runde bringt Wissen, das du auf Reisen und im Gespräch brauchst.',
      facts: 'Polen in Zahlen', whoami: 'Wer bin ich?', whoami_d: 'Berühmte Polinnen und Polen erraten', tf: 'Wahr oder falsch?', tf_d: 'Bräuche, Alltag, Feiertage',
      timeline: 'Zeitstrahl', timeline_d: 'Polens Geschichte in die richtige Reihenfolge', pin: 'Wo liegt das?', pin_d: 'Orte auf der Karte finden',
      hl: 'Höher oder tiefer?', hl_d: 'Städte, Flüsse, Berge vergleichen', literki: 'Literki', literki_d: 'Buchstabensalat: das polnische Wort finden',
      t_true: 'Wahr', t_false: 'Falsch', more_clue: 'Noch ein Hinweis', clue: 'Hinweis', tap_order: 'Tippe die Ereignisse an, das älteste zuerst',
      tap_map: 'Tippe auf die Karte', km_off: 'km daneben', letters_q: 'Welches Wort steckt darin?', order_q: 'Reihenfolge',
      survival: 'Survival', survival_d: 'Wenige Sekunden pro Frage, 3 Leben, so weit du kommst', best: 'Rekord',
      j_5050: '50:50', j_freeze: '+10 s', j_hint: 'Tipp', jokers: 'Joker', jokers_d: 'Jeden Montag gibt es wieder 3 von jedem. 50:50 streicht zwei falsche Antworten, Tipp zeigt Anfangsbuchstaben, +10 s hält die Uhr an.',
      sec: 'Sek.',
      spell: 'Rechtschreibung', spell_d: 'ó oder u? rz oder ż? Die richtige Schreibweise finden', spell_q: 'Wie schreibt man es richtig?',
      rule_ou: 'ó und u klingen gleich. Die Schreibweise muss man sich merken.', rule_rz: 'rz und ż klingen gleich. Tipp: Wechselt das r in verwandten Wörtern (morze → morski), schreibt man rz.',
      rule_ch: 'ch und h klingen heute gleich. ch ist viel häufiger, h steht oft in Lehnwörtern (herbata, hotel).', rule_dia: 'Ohne Akzent ist es ein anderer Laut, manchmal sogar ein anderes Wort.', rule_nasal: 'ą und ę sind eigene Nasallaute und werden nicht als om/en geschrieben.', rule_soft: 'ś/ć/ź sind weich (Zunge vorn), sz/cz/ż hart. Vor Vokal schreibt man si/ci/zi statt ś/ć/ź.', rule_final: 'Am Wortende werden b, d, g, w, z stimmlos gesprochen (chleb klingt wie „chlep“), geschrieben bleibt der Originalbuchstabe.',
      sync: 'Geräte-Abgleich', sync_d: 'Mit einem Konto ist dein Fortschritt auf Handy, Tablet und Laptop gleich. Ohne Konto bleibt alles nur auf diesem Gerät.', sync_email: 'E-Mail', sync_pw: 'Passwort (mind. 8 Zeichen)', sync_login: 'Anmelden', sync_signup: 'Konto anlegen', sync_forgot: 'Passwort vergessen?', sync_as: 'Angemeldet als', sync_now: 'Jetzt abgleichen', sync_last: 'Zuletzt abgeglichen', sync_never: 'noch nicht', sync_busy: 'Gleiche ab …', sync_done: 'Abgeglichen ✓', sync_logout: 'Abmelden', sync_del: 'Meine Daten vom Server löschen', sync_del_q: 'Wirklich löschen? Nochmal tippen', sync_deleted: 'Daten auf dem Server gelöscht. Auf diesem Gerät bleibt alles.', sync_mail_sent: 'Fast fertig: Öffne den Link in der E-Mail. Hast du Polski Szlak als App installiert, melde dich danach in der App selbst an (Ich → Geräte-Abgleich → Anmelden) – dann wird dein Fortschritt aus der App übernommen.', sync_reset_sent: 'Wenn es das Konto gibt, kommt gleich eine E-Mail zum Zurücksetzen.', sync_newpw: 'Neues Passwort', sync_setpw: 'Passwort speichern', sync_pw_saved: 'Neues Passwort gespeichert ✓', sync_shared: 'Ein Konto für alle Apps auf arndt-software.de (z. B. auch GeoQuest).', sync_err_cred: 'E-Mail oder Passwort stimmt nicht.', sync_err_confirm: 'Bitte zuerst den Link in der Bestätigungs-Mail öffnen.', sync_err_exists: 'Für diese E-Mail gibt es schon ein Konto. Bitte anmelden.', sync_err_pw: 'Das Passwort ist zu kurz oder zu einfach.', sync_err_rate: 'Zu viele Versuche. Bitte später nochmal.', sync_err_net: 'Keine Verbindung zum Server. Dein Fortschritt bleibt auf dem Gerät und wird später abgeglichen.', sync_err: 'Das hat nicht geklappt', sync_ob: 'Schon ein Konto? Anmelden und Fortschritt laden', bk_more: 'Ohne Konto: Spielstand als Text übertragen', bk_copy: 'Text kopieren', inst: 'Als App installieren', inst_hint: 'Tipp: Als App installieren', inst_btn: 'Jetzt installieren', inst_d: 'Dann startet Polski Szlak wie eine App vom Startbildschirm, ohne Browserleiste, und läuft offline.', inst_done: 'Polski Szlak läuft schon als App. Gut so!', inst_ios: 'iPhone/iPad: In Safari unten auf das Teilen-Symbol (Viereck mit Pfeil) tippen, dann „Zum Home-Bildschirm“.', inst_other: 'Im Browsermenü (⋮ oder ⋯) „App installieren“ oder „Zum Startbildschirm hinzufügen“ wählen. Am Laptop: Symbol rechts in der Adressleiste.', legal: 'Impressum', privacy: 'Datenschutz',
      about: 'Über die App', about_d: 'Lern-Grundlagen: verteilte Wiederholung, aktives Abrufen, Sätze statt Listen, Wochenziel statt Tagesdruck. Läuft offline. Ohne Konto bleibt alles auf diesem Gerät; mit Konto wird dein Fortschritt zusätzlich zwischen deinen Geräten abgeglichen.', to_start: 'Zur Startseite', next_up: 'Als Nächstes', next_station: 'Nächste Station', go_on: 'Weiter', view_city: 'Stadt ansehen', trip_done: 'Du hast alle Städte geschafft. Gratulacje! Wiederholen hilft jetzt, damit alles sitzt.', step_learn: 'Neue Wörter kennenlernen', step_scene: 'Ein echtes Gespräch vor Ort führen', step_quiz: 'Die neuen Wörter festigen', step_build: 'Eigene Sätze bauen', step_boss: 'Die Stadtprüfung – danach geht die Reise weiter', step_ripen: 'Die Wörter von gestern festigen', step_wait: 'Pause bis morgen – dann die Wörter festigen', ripen: 'Festigen', wait: 'Morgen weiter',
      ripe_title: 'Bereit für die Prüfung?', ripe_d: 'Die Prüfung wird frei, wenn ALLE Wörter dieser Stadt an zwei verschiedenen Tagen gesessen haben. Abstand hilft dem Gedächtnis mehr als Tempo.', ripe_learn: 'Noch {n} neue Wörter kennenlernen, dann geht es ans Festigen.', ripe_wait: 'Für heute ist alles gefestigt. Morgen sind die Wörter wieder dran – dann ist die Prüfung frei.', ripe_ok: 'Die Wörter sitzen. Die Prüfung ist frei.', boss_early_q: 'Die Wörter dieser Stadt sitzen noch nicht an zwei Tagen. Prüfung trotzdem jetzt machen?', wb_title: 'Willkommen zurück!', wb_d: 'Schön, dass du wieder da bist. Pausen gehören dazu, nichts ist verloren. Wir frischen kurz 5 Wörter auf, dann geht die Reise weiter.', wb_go: '5 Wörter auffrischen', wb_later: 'Später', cando: 'Das kann ich schon', cando_empty: 'Nach deiner ersten Stadtprüfung steht hier, was du auf Polnisch schon kannst.', cando_stats: '{w} Wörter sicher · {s} Gespräche geführt · {c} Städte geschafft', cando_next: 'Als Nächstes lernst du', ob_inp: 'Wie möchtest du antworten?', ob_inp_d: 'Kannst du jederzeit unter „Ich“ ändern. Bei jeder Schreibfrage gibt es außerdem „Lieber: …“.', letter: 'Der Brief', letter_start: 'Szymek, ein Krasnal aus Wrocław, hat dir einen Brief auf Polnisch gebracht. Noch kannst du ihn nicht lesen, aber nach jeder Stadt wird ein Satz lesbar.', letter_d: '{n} von {t} Sätzen kannst du schon lesen.', letter_new: 'Neu im Brief', letter_open: 'Brief lesen', letter_locked: 'lesbar nach {c}', letter_done: 'Du hast den ganzen Brief gelesen.', letter_from: 'Ein Brief aus Wrocław', mission: 'Mini-Mission', mission_d: 'Freiwillig und im echten Leben. Hak ab, wenn du es gemacht hast.', mission_done: 'Erledigt', mission_ok: 'Mission erledigt', mission_xp: 'Mission erledigt: +15 XP', hear: 'Echtes Polnisch hören', hear_d: 'Hör ein paar Minuten das Radio dieser Region. Du musst nicht alles verstehen: Melodie und einzelne Wörter reichen.', hear_more: 'Polnisch hören', hear_more_d: 'Echte Stimmen, echtes Tempo. Ausgewählte, frei zugängliche Angebote (externe Seiten).', ext: 'externe Seite', aspect: 'Verb-Aspekt', aspect_d: 'Vollendet oder unvollendet? piję oder wypiję', aspect_q: 'Welche Form passt?', asp_pf: 'vollendet (Ergebnis, einmal, fertig)', asp_ipf: 'unvollendet (Verlauf, Dauer, Gewohnheit)', rep: 'Fehler melden', rep_ph: 'Was stimmt nicht? (ohne persönliche Daten)', rep_send: 'Senden', rep_thanks: 'Danke! Die Meldung ist angekommen.', rep_fail: 'Senden hat nicht geklappt. Der Text ist kopiert, du kannst ihn per Mail schicken:', rep_empty: 'Bitte kurz beschreiben, was nicht stimmt.', rep_d: 'Ein Wort falsch übersetzt, ein Satz komisch? Sag Bescheid. Gesendet werden nur dein Text, die Übung und die App-Version.', share_boss: 'Ich habe die Stadtprüfung in {c} geschafft ({p} %)! Polnisch lernen Stadt für Stadt:', share_lq: 'Ich kann den Brief aus Wrocław auf Polnisch lesen ({p} %)! Polski Szlak:', rec: 'Mich aufnehmen und vergleichen', rec_stop: 'Aufnahme stoppen', offline: 'Offline', net_ok: 'Abgeglichen', net_busy: 'Gleiche ab …', net_err: 'Abgleich gestört', tour_next: 'Weiter', tour_skip: 'Überspringen', tour_done: 'Los geht’s', tour_again: 'Kurze Tour wiederholen', tour1: 'Hier geht deine Reise weiter. Der Knopf führt dich immer zum nächsten sinnvollen Schritt.', tour2: 'Die Karte: 12 Städte, jede mit eigenem Thema. Tippe eine Stadt an, um sie zu öffnen.', tour3: 'Der Brief: Nach jeder Stadt kannst du einen Satz mehr lesen.', tour4: 'Üben: Wiederholung, Tagesrätsel, Fälle, Verb-Aspekt und Spiele.', tour5: 'Ich: Einstellungen, Geräte-Abgleich und was du schon kannst.', lq: 'Brief selbst lesen', lq_d: 'Jetzt ohne Übersetzung: Lies jeden Satz und beantworte die Frage dazu.', lq_start: 'Verständnisfragen starten', lq_best: 'Bestes Ergebnis', lq_pass: 'Du verstehst Anias Brief auf Polnisch!',
      wd_miss: 'nicht erkannt', wd_hint: '{n} Wort/Wörter nicht erkannt (rot). Hör sie dir langsam an und versuch es noch einmal.', g_title: 'Ich spreche als …', g_d: 'Für Formen wie „byłem / byłam“ (ich war) oder „zmęczony / zmęczona“ (müde). Beide Formen gelten beim Antworten immer als richtig.', g_m: 'Mann (byłem)', g_f: 'Frau (byłam)',
      rv_me: 'Polnisch gegenlesen lassen', rv_me_d: 'Kennst du jemanden mit Polnisch als Muttersprache? Schick ihr oder ihm den Prüf-Link: Dort lassen sich alle polnischen Inhalte Stück für Stück mit ✓ oder ✗ prüfen (komplett auf Polnisch). Die Hinweise kommen direkt beim Entwickler an.', rv_me_btn: 'Prüf-Link teilen', rv_me_share: 'Hilfst du mir? Bitte prüf kurz die polnischen Sätze dieser Lern-App (Pomożesz? Sprawdź proszę polskie zdania w tej aplikacji):',
      wr_title: 'Deine Woche', wr_close: 'Schließen', wr_days: 'Lerntage', wr_new: 'neue Wörter', wr_sure: 'neu sicher', wr_more: 'mehr als die Woche davor', wr_less: 'weniger als die Woche davor', wr_goal_ok: 'Wochenziel geschafft – stark!', wr_goal_no: 'Neue Woche, neuer Anfang.', wr_pct: '{p} % deiner Antworten waren richtig.', wr_hard: 'Am kniffligsten', wr_go: 'Diese 3 kurz üben', rem: 'Erinnerung im Kalender', rem_d: 'Keine Push-Nachrichten: Du legst dir selbst einen wiederkehrenden Termin in deinen Kalender. Ändern oder löschen kannst du ihn jederzeit dort.', rem_days: 'Tage', rem_time: 'Uhrzeit', rem_btn: 'Kalender-Termin erstellen', rem_title: 'Polski Szlak – 5 Minuten Polnisch', rem_desc: 'Kurz üben, kein Druck. Do zobaczenia!', rem_none: 'Bitte mindestens einen Tag wählen.', dn: 'Mo,Di,Mi,Do,Fr,Sa,So',
      conj: 'Konjugation', conj_d: '40 wichtige Verben: Gegenwart und Vergangenheit', conj_intro: 'Polnische Verben ändern ihre Endung je nach Person. Die meisten folgen wenigen Mustern (Verbklassen). Wer die Muster kennt, kann auch neue Verben bilden.', conj_tense: 'Zeit', conj_pres: 'Gegenwart', conj_past: 'Vergangenheit', conj_mix: 'Gemischt', conj_cls: 'Verbklasse', conj_all: 'Alle', conj_all_d: 'Alle Verbklassen gemischt.', conj_verbs: 'Verben', conj_list: 'Verbtabellen zum Nachschlagen', conj_q: 'Welche Form passt?', conj_q_past: 'Vergangenheit: welche Form passt?', clsn_am: '-am, -asz', clsn_i: '-ę, -isz', clsn_uje: '-uję', clsn_e: '-ę, -esz', clsn_irr: 'unregelmäßig', cls_am: 'Muster -am: ja czytam, ty czytasz, on czyta, my czytamy, wy czytacie, oni czytają.', cls_i: 'Muster -ę/-isz: ja robię, ty robisz, on robi, my robimy, wy robicie, oni robią (nach cz, sz, rz, ż: -ysz, -y).', cls_uje: 'Verben auf -ować: -ow- wird zu -uj-: pracować → pracuję, pracujesz, pracuje … pracują.', cls_e: 'Muster -ę/-esz: ja piszę, ty piszesz, on pisze, my piszemy, wy piszecie, oni piszą. Oft ändert sich der Stamm (pisać → pisz-).', cls_irr: 'Unregelmäßig – einfach auswendig lernen: jestem, jem, wiem, rozumiem …', conj_past_tip: 'Vergangenheit: Stamm + -łem (Mann) / -łam (Frau) für „ich“, -ł (er), -ła (sie), -li (Männer oder gemischt).',
      themes: 'Nach Thema', themes_d: 'Alles zu Arzt, Essen, Amt … gebündelt', themes_intro: 'Dieselben Lektionen wie auf dem Szlak, nur nach Alltagsthemen sortiert – zum Beispiel alles, was du für einen Arztbesuch brauchst. Dein Fortschritt zählt in beiden Ansichten.', theme_stats: '{n} Wörter · {s} schon gesehen · {m} sicher', theme_learn: 'Neue Wörter', theme_learn_d: 'Die nächsten 6 Wörter aus diesem Thema', theme_quiz: 'Thema üben', theme_quiz_d: 'Gemischte Runde mit deinen Wörtern aus dem Thema', theme_lessons: 'Lektionen in diesem Thema', theme_note: 'Gesperrte Städte kannst du auf ihrer Seite trotzdem öffnen – die Reihenfolge auf dem Szlak bleibt davon unberührt.', pack: 'Themenpaket', open_city: 'Trotzdem öffnen (zum Lernen)', open_city_d: 'Für Themen außer der Reihe: Du kannst hier lernen und üben. Die Stadtprüfung schaltet auf dem Szlak nur die nächste Stadt der Reihe frei.', diary: 'Anias Postkarten', diary_new: 'Neue Postkarte', diary_d: '{n} von {t} Karten lesbar. Jede geschaffte Stadt auf Szlak 2 bringt eine neue.', diary_done: 'Alle Postkarten gelesen – wir sehen uns auf der Śnieżka!', diary_start: 'Ania reist dir voraus. Schaffe die erste Stadt auf Szlak 2, um ihre erste Karte zu lesen.', diary_open: 'Postkarten lesen', diary_from: 'Postkarten von Ania',
      lazy_fail: 'Dieser Bereich wird beim ersten Öffnen geladen. Bitte einmal mit Internet öffnen – danach geht er auch offline.',
      vc: 'Stimme', vc_pick: 'Polnische Stimme', vc_test: 'Stimme testen', vc_d: 'Natürliche oder „verbesserte“ Stimmen klingen deutlich besser. Mehr Stimmen bekommst du in den Einstellungen deines Geräts.', vc_none: 'Auf diesem Gerät ist keine polnische Stimme installiert.', vc_none_toast: 'Keine polnische Stimme gefunden – Tipp unter Ich → Stimme.', vc_ios: 'iPhone/iPad: Einstellungen → Bedienungshilfen → Gesprochene Inhalte → Stimmen → Polnisch → „Zosia (verbessert)“ laden. Danach die App neu öffnen.', vc_and: 'Android: Einstellungen → Bedienungshilfen bzw. System → Sprache → Sprachausgabe → Google-Sprachausgabe → Sprachdaten installieren → Polnisch. Danach die App neu öffnen.', vc_pc: 'Windows: Einstellungen → Zeit und Sprache → Sprache → Polnisch hinzufügen (mit Sprachausgabe). Chrome und Edge bringen oft eigene Online-Stimmen mit.',
      chat: 'KI-Gespräch', chat_d: 'Frei auf Polnisch schreiben oder sprechen – mit Korrektur', chat_city_d: 'Die Szene dieser Stadt frei weiterspielen', chat_free: 'Freies Gespräch (Café-Smalltalk)', chat_free_sc: 'ein lockeres Gespräch in einem Café in Polen', chat_sc: 'Situation', chat_lv: 'Niveau', chat_ph: 'Auf Polnisch antworten … (Enter = senden)', chat_send: 'Senden', chat_talk: 'Antworten vorlesen', chat_used: 'heute {n} von {l}', chat_new: 'Neu anfangen', chat_better: 'Besser', chat_note: 'Deine Nachrichten gehen über unseren Server an einen KI-Dienst (derzeit Groq, USA) und werden nicht gespeichert. Bitte keine persönlichen Daten eingeben. Die KI kann Fehler machen.', chat_login: 'Das KI-Gespräch gibt es mit Konto (kostenlos, Ich → Geräte-Abgleich) – so bleibt es für alle kostenlos und fair begrenzt.', chat_offline: 'Für das KI-Gespräch brauchst du Internet.', chat_soon: 'Das KI-Gespräch wird gerade eingerichtet und ist bald verfügbar.', chat_limit: 'Für heute sind alle KI-Nachrichten verbraucht. Morgen geht es weiter!', chat_err: 'Die KI antwortet gerade nicht. Bitte gleich noch einmal versuchen.',
      vc_auto: 'Automatisch (empfohlen)', vc_apple: 'Auf iPhone/iPad/Mac: Wähl nur Stimmen, die unter Einstellungen → Bedienungshilfen → Gesprochene Inhalte → Stimmen → Polnisch geladen sind – sonst bleibt es stumm.',
      news: 'Was ist neu', news_new: 'Neu in dieser Version', news_all: 'Alle Neuerungen ansehen', news_ver: 'Version',
      boss_locked: 'Die Prüfung öffnet, wenn alle Wörter gefestigt sind ({r} von {n}).',
      learn_first: 'Lerne zuerst ein paar neue Wörter dieser Stadt kennen.',
      inst_mac: 'Mac mit Safari: Menü Ablage → „Zum Dock hinzufügen“. Mac mit Chrome oder Edge: Installieren-Symbol rechts in der Adressleiste. Danach startet Polski Szlak wie ein eigenes Programm.', sync_err_mail: 'Das Konto konnte gerade nicht angelegt werden: Der Server kann keine Bestätigungs-Mail senden. Bitte später noch einmal versuchen – wir kümmern uns darum.',
      bk_title: 'Dein Fortschritt ist sicher', bk_d_local: 'Die App sichert deinen Stand automatisch auf diesem Gerät (die letzten 7 Tage und vor jedem Update). Zurückholen fügt nur hinzu – es geht nie etwas verloren.', bk_d_acc: 'Dein Stand liegt auf diesem Gerät, in automatischen Sicherungen (7 Tage, vor jedem Update) und zusätzlich auf dem Server. Zurückholen fügt nur hinzu – es geht nie etwas verloren.', bk_acc_tip: 'Tipp: Mit einem kostenlosen Konto ist dein Fortschritt auch sicher, wenn das Handy verloren geht.', bk_now: 'Jetzt', bk_words: 'Wörter', bk_cities: 'Städte geschafft', bk_list: 'Automatische Sicherungen', bk_get: 'Zurückholen', bk_get_d: 'Zurückholen führt die Sicherung mit deinem jetzigen Stand zusammen: Es kommt nur dazu, was fehlt.', bk_file: 'Als Datei speichern', bk_load: 'Datei laden', bk_w_auto: 'automatisch', bk_w_update: 'vor Update', bk_w_reset: 'vor Neustart', bk_w_restore: 'vor Zurückholen', bk_w_sync: 'vor erstem Abgleich', save_full: 'Der Speicher des Browsers ist voll. Bitte „Als Datei speichern“ nutzen oder ein Konto anlegen.', rescue_repaired: 'Dein Spielstand war beschädigt und wurde repariert.', rescue_backup: 'Dein Spielstand fehlte oder war beschädigt – die letzte Sicherung wurde geladen.', rescue_lost: 'Dein Spielstand war beschädigt. Das Original ist aufbewahrt – bitte melde dich über „Problem melden“.',
      beta_d: 'Neu – wird gerade von einer Muttersprachlerin geprüft.', rd_tile: 'Kapitel lesen', rd_tile_d: 'Ein Kapitel aus Anias Buch, mit Fragen', rd_new: 'Neues Kapitel', rd_card_d: '{n} von {t} Kapiteln gelesen. Jede Stadt auf Szlak 3 schaltet ein neues Kapitel frei.', rd_open: 'Kapitel {n} lesen', rd_chapter: 'Kapitel', rd_listen: 'Ganzes Kapitel vorlesen', rd_tr: 'Übersetzung zeigen', rd_hint: 'Tipp: Tippe auf einen Satz – er wird vorgelesen und übersetzt.', rd_q: 'Hast du alles verstanden?', rd_perfect: 'Alles verstanden – super!', rd_ok: 'Gut! Lies die Stelle noch einmal nach.', rd_talk: 'Über das Kapitel sprechen',
      ex_title: 'B1-Probeprüfung', ex_tile_d: 'Fünf Teile wie die echte Prüfung – ohne Stress', ex_start_btn: 'Zur B1-Probeprüfung', ex_intro: 'Wie weit bist du auf dem Weg zu B1? Die Probeprüfung hat fünf Teile wie die staatliche Prüfung – nur kürzer, ohne Zeitdruck und mit Rückmeldung sofort. Jedes Mal kommen andere Aufgaben.', ex_p_listen: 'Hören', ex_p_gram: 'Grammatik', ex_p_read: 'Lesen', ex_p_write: 'Schreiben', ex_p_speak: 'Sprechen', ex_pd_listen: '5 Sätze hören und verstehen', ex_pd_gram: '6 Lücken mit der richtigen Form', ex_pd_read: 'ein kurzer Text mit Fragen', ex_pd_write: 'eine kurze Nachricht oder E-Mail', ex_pd_speak: 'eine Minute frei sprechen', ex_note: 'Bestanden: im Schnitt mindestens 60 % und jeder Teil mindestens 50 %. Dauer etwa 15 Minuten.', ex_passed_once: 'schon bestanden', ex_tries: 'Versuche', ex_go: 'Los geht’s', ex_l_ask: 'Hör zu: Was bedeutet der Satz?', ex_g_ask: 'Welche Form passt in die Lücke?', ex_words: 'Wörter',
      ex_w_len: 'mindestens 30 Wörter', ex_w_hi: 'Anrede (z. B. Dzień dobry, Cześć, Szanowni Państwo)', ex_w_ask: 'eine Frage oder Bitte', ex_w_bye: 'Gruß am Ende (z. B. Pozdrawiam)', ex_w_gram: 'Vergangenheit oder Konditional und ein Verbindungswort (bo, ale, że …)', ex_ai_fix: 'Text von der KI korrigieren lassen', ex_ai_login: 'Mit Konto kann die KI deinen Text korrigieren.', ex_ai_sc: 'Bitte korrigiere meinen Text Satz für Satz und erkläre kurz die Fehler.', ex_ai_open: 'Wklej swój tekst, a ja go poprawię.', ex_s_how: 'Sprich laut etwa eine Minute (5–8 Sätze) – allein, mit jemandem oder im KI-Gespräch. Danach schätzt du dich ehrlich ein.', ex_s_ai: 'Mit der KI sprechen', ex_s_rate: 'Wie ist es gelaufen?', ex_s_r1: 'Ich habe eine Minute gesprochen, fast ohne Pausen', ex_s_r2: 'Es ging, mit ein paar Pausen und Lücken', ex_s_r3: 'Schwierig – nur einzelne Sätze',
      ex_result: 'Ergebnis', ex_pass: 'Zdane! Bestanden!', ex_fail: 'Noch nicht ganz – aber du bist auf dem Weg!', ex_pass_d: 'Gratulacje! Das ist eine Probeprüfung der App, kein offizielles Zertifikat – aber ein richtig gutes Zeichen. Probier es ruhig noch einmal mit neuen Aufgaben.', ex_tip_listen: 'Tipp: Hören übst du am besten mit den Szenen und dem Radio-Link der Städte – und mit „Langsam sprechen“ aus.', ex_tip_gram: 'Tipp: Die Grammatik-Lücken kommen aus „Fälle“ und „Aspekt“. Ein paar Runden davon helfen sofort.', ex_tip_read: 'Tipp: Lies die Kapitel aus Anias Buch zuerst ohne Übersetzung.', ex_tip_write: 'Tipp: Achte auf Anrede, Bitte oder Frage, Gruß – und schreib mindestens 30 Wörter.', ex_tip_speak: 'Tipp: Erledige die Sprech-Missionen der Städte – am besten mit echten Menschen.', ex_disclaimer: 'Hinweis: Die echte staatliche Prüfung (certyfikatpolski.pl) ist länger und anders bewertet.',
      vs_src: 'Stimme der App', vs_dev: 'Gerät', vs_d: 'Gosia und Darek sind natürliche polnische Stimmen (kostenlos, offen lizenziert). Sie sprechen alle Wörter, Sätze, Szenen und Buchkapitel. Ohne Netz oder bei freien Antworten spricht dein Gerät.', vs_on_d: 'Alle Wörter, Sätze, Szenen und Kapitel kommen jetzt von dieser Stimme. Was sie nicht kennt (z. B. KI-Antworten) oder offline noch nicht geladen ist, spricht die Gerätestimme.', vs_native: 'Dazu {n} Sätze mit echter Stimme einer Muttersprachlerin aus Kraków – sie haben immer Vorrang.', vs_ios: 'Tipp fürs iPhone: Gosia und Darek sind auch bei stummgeschaltetem Klingelton zu hören. Die Gerätestimme schaltet iOS manchmal mit stumm.', learn_sent: 'Jetzt im Satz – hör zu und lies mit', vs_test: 'Probehören', vs_dev_more: 'Gerätestimme für alles andere:',
      due_city: 'Fällige Wörter wiederholen', due_none_city: 'In dieser Stadt ist heute kein Wort fällig – morgen wieder.', more_review: 'Fällige Wörter wiederholen', more_pre: 'Schon vorlernen: {c}', more_wait: '{c} ist für heute gefestigt – morgen geht es dort weiter. Bis dahin zählt alles hier auch.', more_title: 'Mehr für heute', more_d: 'Alles hier bringt dich weiter: Fällige Wörter machen Wörter „sicher“, neue Wörter der nächsten Stadt kannst du schon vorlernen – sie festigen sich dann parallel.',
      sure_title: 'Wie sicher sind die Wörter?', sure_ok: 'sicher', sure_build: 'im Aufbau', sure_new: 'neu', sure_tomorrow: 'morgen', sure_next: 'Nächste Wiederholung: {d}. Vorher kannst du gern üben – das hilft dem Gedächtnis, gibt aber noch keinen Punkt.', sure_d: 'Sicher (4 Punkte) wird ein Wort, wenn du es an mehreren Tagen mit wachsendem Abstand richtig weißt: nach 1, 2 und 4 Tagen. Einen Punkt gibt es nur, wenn das Wort dran ist – auch nach bestandener Prüfung. Fällige Wörter aus allen Städten findest du unter „Wiederholen“.',
      sync_keep: 'Dein bisheriger Fortschritt auf diesem Gerät bleibt beim Anmelden erhalten und wird mit dem Konto zusammengeführt – es geht nichts verloren.', sync_merged: 'Angemeldet – dein Fortschritt ist im Konto ({x} XP).', sync_app_hint: 'Hier in Safari ist noch kein Fortschritt. Hast du Polski Szlak als App installiert? Dann öffne die App und melde dich dort unter Ich → Geräte-Abgleich mit derselben E-Mail an – dein Fortschritt aus der App wird übernommen.',
      ob_diff_note: 'Die Schwierigkeit ändert, WIE gefragt wird (mehr selbst schreiben, weniger Hilfe) – der Stoff beginnt trotzdem bei den Grundlagen in Warszawa. Kannst du schon etwas, mach den Einstufungstest: Dann überspringst du, was du schon weißt.',
      ripe_go_learn: 'Neue Wörter lernen', ripe_go_boss: 'Zur Stadtprüfung', ripe_go_more: 'Für heute: Mehr auf der Startseite',
      writeall: 'Schreibtraining', writeall_d: 'Alle deine Wörter selbst schreiben – ohne Auswahl',
      autow: 'Diesmal selbst schreiben', autow_tap: 'Lieber antippen', autow_set: 'Ab und zu selbst schreiben (eine Schreibfrage pro Runde)',
      ws_line: '⭐ Diese Woche {n} Wörter neu sicher', ws_last: 'letzte Woche {n}', ws_none: 'Diese Woche noch kein Wort neu sicher – fällige Wörter wiederholen hilft.',
      rev_ok: 'geprüft', rev_d: 'Von einer Muttersprachlerin geprüft ({n}).',
      adm_title: 'Rückmeldungen (nur für dich)', adm_rev: 'Prüfmodus', adm_fix: 'Korrekturvorschläge', adm_now: 'jetzt in der App', adm_reports: '„Fehler melden“', adm_csv: 'Für Claude speichern (CSV)', adm_reload: 'Aktualisieren', adm_d: 'Die CSV-Datei in den Ordner PolskiSzlak/feedback legen – dann baut Claude die Korrekturen ein.',
      sz_done: 'Szlak {r} geschafft!', sz_done_res: 'Auf der Startseite warten deine Urkunde und ein kurzer Check.', sz_cert: 'Urkunde ansehen', sz_check: 'Wiederholungs-Check', sz_check_ok: 'Stark – das sitzt!', sz_check_low: 'Ein paar Wörter wackeln noch – sie kommen jetzt öfter in „Wiederholen“.', sz_print: 'Drucken oder als PDF speichern', sz_cert_h: 'Szlak {r} geschafft', sz_cert_you: 'Du', sz_cert_d: 'hat alle {n} Orte dieser Etappe auf Polnisch gemeistert – mit Szenen, Prüfungen und viel Wiederholung.', sz_cert_note: 'Eine Urkunde der App, kein offizielles Zertifikat – aber ein echter Meilenstein. Deinen Namen trägst du oben ein – er gilt auch fürs Duell.',
      sz_out_1: 'Gratulacje! Du kannst grüßen, bestellen, einkaufen, nach dem Weg fragen und dich vorstellen. Auf Szlak 2 (A2) erzählst du von gestern und morgen, gehst zum Arzt, mietest eine Wohnung – und Ania schickt dir Postkarten. Tipp: Mach vorher den Wiederholungs-Check.', sz_out_2: 'Gratulacje! Du sprichst über Vergangenheit und Zukunft und kommst im Alltag zurecht. Auf Szlak 3 (B1-Einstieg) geht es um Arbeit, Reklamationen, Gefühle und Ämter – und du liest Anias Buch.', sz_out_3: 'Gratulacje! Du hast den Weg zum B1-Einstieg geschafft. Zeit für die B1-Probeprüfung – und für echte Gespräche auf Polnisch.',
      sz_name: 'Name auf der Urkunde',
      city_all_ex: 'Alle Übungen dieser Stadt anzeigen',
      dr_title: 'Tagesrunde · 5 Minuten', dr_go: 'Los', dr_done: 'Tagesrunde erledigt', dr_start: 'Jeden Tag eine kurze Runde – fällige Wörter, Hören, Schreiben, ein Satz.', dr_streak: '{n} Tage in Folge', dr_more: 'Weiter so! Ein Tag Pause pro Woche bricht die Serie nicht.', dr_same: 'Heute schon gezählt – morgen geht es weiter.',
      sz_share: 'Als Bild teilen', sz_share_txt: 'Ich habe Szlak {r} in Polski Szlak geschafft!', sz_saved: 'Bild gespeichert', sz_share_fail: 'Das Bild konnte nicht erstellt werden.',
      pi_title: 'Schreibwerkstatt', pi_tile_d: 'E-Mails, Nachrichten, Meinungen – wie in der B1-Prüfung', pi_intro: 'Echte Texte schreiben: erst selbst, dann mit der Musterlösung vergleichen. Mit Konto korrigiert die KI deinen Text und erklärt jeden Fehler.', pi_points: 'Das gehört hinein:', pi_min: 'Ziel: {n} Wörter', pi_check: 'Fertig – prüfen', pi_last: 'Letzten Text laden', pi_self: 'Deine Prüfung', pi_ai: 'Von der KI korrigieren lassen', pi_ai_d: 'Zählt wie eine Nachricht im KI-Gespräch (Tageslimit).', pi_ai_busy: 'Die KI liest deinen Text …', pi_ai_login: 'Mit Konto (Ich → Geräte-Abgleich) korrigiert die KI deinen Text und erklärt die Fehler.', pi_ai_old: 'Die KI-Korrektur wird gerade eingerichtet – bald verfügbar. Bis dahin: Musterlösung vergleichen.', pi_ai_err: 'Die KI ist gerade nicht erreichbar. Versuch es später noch einmal.', pi_score: 'Bewertung der KI', pi_errs: 'Fehler und Erklärung', pi_noerr: 'Keine Fehler gefunden – stark!', pi_corr: 'Korrigierte Fassung', pi_model: 'Musterlösung', pi_tr: 'Übersetzung', pi_again: 'Neu schreiben', pi_list: 'Alle Aufgaben', pi_best: 'Bestes', pi_listen: 'Vorlesen',
      dl_tile: 'Gespräch hören', dl_tile_d: 'Zwei Stimmen, ein Alltagsgespräch, drei Fragen', dl_intro: 'Hör zu, wie {a} und {b} sprechen – erst ohne Text. Dann beantworte die Fragen. Den Text kannst du jederzeit aufklappen.', dl_play: 'Gespräch anhören', dl_show: 'Text anzeigen', dl_perfect: 'Alles verstanden – super Ohren!', dl_ok: 'Gut! Hör dir die Stelle noch einmal mit Text an.',
      b1_title: 'Weg zu B1', b1_d: 'Alles zusammen: Wörter, Orte, Hören, Lesen, Schreiben, Sprechen und die Probeprüfung. Tippe auf eine Zeile, um dort weiterzumachen.', b1_words: 'Wörter sicher', b1_cities: 'Orte geschafft', b1_listen: 'Hören (Gespräche)', b1_read: 'Lesen (Buchkapitel)', b1_write: 'Schreiben (Werkstatt)', b1_speak: 'Sprechen (Szenen)', b1_exam: 'Probeprüfung (bestes)', b1_later: 'Kommt in Szlak 3 – erst die Orte davor schaffen.', b1_tip_words: 'Tipp: Wiederholen macht Wörter sicher – ein paar Minuten am Tag reichen.', b1_tip_cities: 'Tipp: Die nächste Stadt bringt neue Wörter und Situationen.', b1_tip_listen: 'Tipp: Ein Gespräch hören dauert nur drei Minuten – mit Kopfhörern am besten.', b1_tip_read: 'Tipp: Ein Buchkapitel am Abend trainiert das Lesen nebenbei.', b1_tip_write: 'Tipp: Eine kurze E-Mail in der Schreibwerkstatt bringt am meisten für die Prüfung.', b1_tip_speak: 'Tipp: Szenen laut mitsprechen – oder im KI-Gespräch frei reden.',
      dr_title: 'Rolle übernehmen', dr_d: 'Die App spricht die andere Person, du sprichst deine Sätze ins Mikrofon. Erst nur mit Übersetzung – den polnischen Text kannst du dir zeigen lassen.', dr_as: 'Ich bin {n}', dr_you: 'Du bist {n}', dr_me: 'du', dr_your_turn: 'Du bist dran – sag es auf Polnisch.', dr_show: 'Text zeigen', dr_self: 'Sag den Satz laut und bewerte dich dann selbst.', dr_selfbtn: 'Ohne Mikrofon', dr_again_line: 'Nochmal', dr_great: 'Stark gesprochen!', dr_ok: 'Gut! Übe die markierten Wörter noch einmal.',
      vc_diag: 'Ton-Test mit Diagnose'
    },
    en: {
      nav_home: 'Home', nav_practice: 'Practice', nav_album: 'Album', nav_me: 'Me',
      level: 'Level', week: 'This week', of: 'of', days: 'days', wk_streak: 'weeks in a row',
      total_days: 'Total study days', mastered: 'Words solid', due: 'due', continue: 'Continue on the Szlak',
      review: 'Review', review_d: 'What your memory is about to forget', daily: 'Daily puzzle', daily_d: '10 questions, fixed for today',
      blitz: 'Blitz 60', blitz_d: 'One minute, as many as you can', cases: 'Case workshop', cases_d: 'The 7 cases through sentences, not tables',
      sounds: 'Sound detective', sounds_d: 'Hear cz, sz, rz, ł, ą … properly', twister: 'Tongue twisters', twister_d: 'Say the classics out loud',
      prices: 'Hear prices', prices_d: 'Understand złoty amounts', duel: 'Family duel', duel_d: '2–4 people, one phone',
      face: 'Face-off', face_d: '2 people, 1 phone: who taps first?', face_rules: 'Lay the phone flat between you – each of you has one half of the screen. Both see the same question. The first correct tap wins the point. A wrong tap locks you out of that question.', face_n: 'Questions', face_fast: 'was faster', face_wrong: 'Wrong – locked', face_point: '+1 point!', face_nobody: 'Nobody knew it', face_win: 'You win!', face_lose: 'Close – you lose', face_quit: 'Quit',
      mistakes: 'Mistake book', mistakes_d: 'Target your stumbling blocks', mywords: 'My words', mywords_d: 'Your own vocabulary, e.g. from your job',
      lex: 'Vocabulary', lex_d: 'Look up every word from your lessons', lex_ph: 'Search: Polish or English', lex_seen: 'Already learnt', lex_all: 'All open cities', lex_count: '{n} words', lex_one: '1 word', lex_none: 'Nothing found.', lex_more: 'Search all open cities', lex_empty: 'No words learnt yet. Start in a city with “New words”.', lex_mic_pl: 'Speak Polish', lex_mic_x: 'Speak English', lex_listen: 'Listening …',
      learn: 'New words', learn_d: 'Hear, see, remember', quiz: 'Quiz', quiz_d: 'Mixed questions', listen: 'Listening', listen_d: 'Only your ears count',
      type: 'Writing', type_d: 'Type it yourself', build: 'Sentence builder', build_d: 'Build sentences from words', cloze: 'Fill the gap', cloze_d: 'Find the missing word',
      match: 'Pairs', match_d: 'Memory against the clock', speak: 'Speaking', speak_d: 'Say it out loud', scene: 'Scene', scene_d: 'A real conversation on location',
      boss: 'City test', boss_d: '12 questions, 3 lives. Unlocks the next city', locked: 'Still locked', test_out: 'Shortcut: take the test now',
      can: 'Afterwards you can', tip: 'In short', words: 'Vocabulary', check: 'Check', next: 'Next', skip: 'Skip', right: 'Correct', wrong: 'Not quite',
      solution: 'Answer', almost_dia: 'Correct, mind the Polish letters', almost_typo: 'Almost, one typo', listen_again: 'Hear again', slow: 'Slow',
      done: 'Done', score: 'Result', xp: 'XP', combo: 'Combo', back: 'Back', home: 'Back to map', again: 'Again', share: 'Copy result', copied: 'Copied',
      postcards: 'Postcards', krasnale: 'Krasnale', krasnal_found: 'You found a krasnal', krasnal_hint: 'Wrocław’s bronze dwarfs hide after practice sessions. Each one brings a new word.',
      postcard_new: 'New postcard', unlocked: 'New city unlocked', passed: 'Passed', failed: 'Not this time. Your mistakes go into your mistake book.',
      settings: 'Settings', base_lang: 'I learn Polish via', goal: 'Weekly goal (study days)', len: 'Round length', short: 'Short', medium: 'Medium', long: 'Long',
      hardcore: 'Strict typing (accents count, double XP)', theme: 'Appearance', auto: 'Automatic', light: 'Light', dark: 'Dark',
      backup: 'Back up progress', backup_d: 'Copy this text and paste it on another device.', restore: 'Restore', restored: 'Progress loaded', bad_backup: 'That text isn’t a valid save.',
      reset: 'Reset everything', reset_q: 'Really delete everything? Tap again to confirm.',
      vs_last: 'You vs. you last week', this_w: 'this week', last_w: 'last week',
      fresh: 'New week, fresh start', fresh_d: 'Last week: {a} of {g} study days. This week starts clean.', fresh_ok: 'You hit last week’s goal. Nice.',
      pause_ok: 'A day off breaks nothing here. The week is what counts.',
      no_due: 'Nothing is due right now. We’ll take your weakest words.', empty_mistakes: 'Your mistake book is empty.',
      add: 'Add', pl: 'Polish', meaning: 'Meaning', mywords_empty: 'No words of your own yet. Add vocabulary you actually need.', practice_mine: 'Practise my words', delete: 'Delete',
      d2: 'Duel code (2 phones)', d2_d: 'Each plays on their own phone. Same code = exactly the same 20 questions, whatever your progress.', d2_new: 'Create new code', d2_code: 'Code', d2_bad: 'Invalid code. Example: KOT-472-1', d2_level: 'Level (part of the code)',
      d2_check: 'Check mark', d2_check_d: 'Compare the check mark before you start. Only if both see the same one do you have the same questions – otherwise reload the app on both phones.', d2_send_code: 'Share code', d2_share: 'Share result', d2_time: 'Time',
      d2_paste: 'Paste your opponent’s result here', d2_compare: 'Compare', d2_win: 'You win!', d2_lose: 'Your opponent wins', d2_other_code: 'Different code – that result is not from this duel.', d2_other_check: 'Different check mark – you did not have the same questions. Please reload the app on both phones.', d2_unreadable: 'No result found (e.g. “15/20 · 2:13”).', d2_same: 'Same questions confirmed',
      d2_name: 'Your name (for result and leaderboard)', d2_me: 'Me', d2_pol: 'Dla Polaków (native speakers)', d2_learn: 'Learners', d2_weight: 'Points ×',
      d2_mix: 'Mixed play: your opponent uses the same code with their own level, e.g. KOT-472-1 vs KOT-472-P2. Then you get different questions and correct answers are weighted: level 1 ×1 · 2 ×1.5 · 3 ×2 · P1 ×2 · P2 ×2.5 · P3 ×3.',
      d2_rec: 'Recommended for you', d2_mixed: 'Mixed duel – different questions, weighted points', d2_pts: 'Points', d2_inp_diff: 'Note: you played with different answer modes (W = writing, S = speaking, T = tapping).',
      d2_other_base: 'Different code base – this result does not belong to this duel.',
      rank: 'Leaderboard', rank_d: 'Stored on this phone (included in “Back up progress”). Only results with a valid checksum count, each duel only once. Sorted by wins, then points.',
      rank_empty: 'No duels yet. After a duel-code game, paste your opponent’s result and compare.', rank_g: 'Games', rank_w: 'Wins', rank_d2: 'Draws', rank_pts: 'Points', rank_clear: 'Clear leaderboard', rank_clear_q: 'Really clear the leaderboard?',
      rank_added: 'Added to the leaderboard.', rank_dupe: 'This duel is already on the leaderboard.', rank_unsigned: 'Not added to the leaderboard: the result has no valid checksum (edited or old app version).',
      players: 'Players', start: 'Let’s go', turn: '’s turn', winner: 'wins', tie: 'It’s a tie',
      duel_quiz: 'Word quiz', pm: 'Państwa-Miasta', pm_d: 'Scattergories in Polish', pm_letter: 'Letter', pm_pass: 'Hand the phone to', pm_ready: 'Ready – show the letter',
      pm_done: 'Done', pm_check: 'Review', pm_count: 'Count points', pm_next_round: 'Next round', pm_round: 'Round', pm_examples: 'Possible answers',
      pm_valid: 'counts', pm_invalid: 'doesn’t count', pm_total: 'Total', pm_lookaway: 'Everyone else, please look away.', pm_mode: 'Game',
      pm_rules: 'One Polish word per category for each letter. Unique = 10, shared = 5, only valid answer = 20 points. The group can accept unknown words with a tap. Each game uses 5 random categories.',
      memo_w: 'Word memory', memo_w_d: 'Pairs from all open cities', memo_p: 'Places memory', memo_p_d: 'Match place and description', memo_y: 'Year memory', memo_y_d: 'Match year and event',
      pol: 'Dla Polaków', pol_d: 'Mówisz po polsku? Sprawdź, jak dobrze – ortografia, poprawność, frazeologia i wiedza.',
      pol_intro: 'Strefa dla osób, dla których polski jest językiem ojczystym lub które znają go bardzo dobrze. Wszystko po polsku.',
      pol_lv: 'Twój poziom', pol_lvx: 'jeszcze bez testu', pol_lv0: 'podstawowy', pol_lv1: 'dobry', pol_lv2: 'bardzo dobry', pol_lv3: 'mistrz',
      pol_test: 'Test poziomu', pol_test_d: '18 pytań, po 3 z każdej kategorii – od łatwych do bardzo trudnych.',
      pol_qlv: 'Poziom pytań', pol_mix: 'Mieszanka', pol_mix_d: '10 pytań ze wszystkich kategorii', pol_res_up: 'Gratulacje! Nowy poziom', pol_res: 'Twój wynik testu',
      pol_c_ortografia: 'Ortografia', pol_c_ortografia_d: 'ó/u, rz/ż, ch/h, nie razem czy osobno',
      pol_c_poprawnosc: 'Poprawna polszczyzna', pol_c_poprawnosc_d: 'Typowe błędy: wziąć czy wziąść?',
      pol_c_aspekt: 'Aspekt i czasowniki', pol_c_aspekt_d: 'Dokonany, niedokonany, czasowniki ruchu',
      pol_c_liczebniki: 'Liczebniki', pol_c_liczebniki_d: 'Dwóch, dwie, dwoje – i odmiana',
      pol_c_frazeologia: 'Frazeologia', pol_c_frazeologia_d: 'Idiomy, przysłowia, skrzydlate słowa',
      pol_c_wiedza: 'Wiedza o Polsce', pol_c_wiedza_d: 'Literatura, historia, geografia, kultura',
      inp: 'Answer by', inp_write: 'Typing', inp_speak: 'Speaking', inp_tap: 'Tapping', inp_rather: 'Rather',
      inp_write_d: 'You type the answer yourself – best for learning.', inp_speak_d: 'You say the answer out loud (mic). No mic: say it, reveal, rate yourself.', inp_tap_d: 'You pick the answer from four options – just read, no typing.',
      inp_say: 'Say the answer in Polish', inp_reveal: 'Reveal', inp_ok: 'Said it right', inp_no: 'Got it wrong', inp_selfq: 'Said it out loud? Then reveal and rate yourself honestly.',
      speak_tap: 'Tap the mic and speak', speak_self: 'Say it out loud. How did it go?', speak_good: 'Good', speak_retry: 'Again', you_said: 'Heard',
      no_mic: 'Speech recognition isn’t available here. Say it out loud and rate yourself.',
      tts_missing: 'Your device has no Polish voice. The text stays visible.',
      ob_title: 'Learn Polish, city by city.', ob_sub: 'A journey along the Szlak: 36 places from A1 to B1, real conversations, short rounds. No pressure, no guilt.',
      ob_why: 'Why are you learning?', why_travel: 'Travel', why_family: 'Family & friends', why_work: 'Work', why_curious: 'Curiosity',
      ob_goal: 'How many days a week do you want to practise?', ob_go: 'Off to Warszawa',
      hear: 'What do you hear?', choose_meaning: 'What does it mean?', choose_pl: 'How do you say it in Polish?', type_pl: 'Write it in Polish', build_pl: 'Build the sentence', fill: 'Which word is missing?',
      price_q: 'Which amount?', sound_q: 'How does the marked part sound?', hear_word: 'Which word do you hear?', case_q: 'Which form fits?',
      learned_today: 'You can now say', pairs_left: 'pairs left', time_left: 'seconds',
      week_short: ['Mo','Tu','We','Th','Fr','Sa','Su'], city_progress: 'solid', all_cities: 'All cities',
      diff: 'Difficulty', diff_easy: 'Easy', diff_medium: 'Medium', diff_hard: 'Hard',
      diff_easy_d: 'Lots of choices, accents optional, translations visible.',
      diff_medium_d: 'More listening and writing, dictation, test pass mark 70 %. 1.5× XP.',
      diff_hard_d: 'Write almost everything yourself, 6 options, accents count, translations hidden, test 15 questions / 2 lives / 80 %. Double XP.',
      dictate: 'Write what you hear', translate_pl: 'Translate into Polish', show_tr: 'Show translation',
      skip_q: 'Skip question', skip_city: 'Skip city', skip_city_d: 'Unlocks the next city. The postcard still needs a passed test.',
      skipped_city: 'Skipped', skipped_toast: 'On to', free_roam: 'Free travel: all cities open',
      placement: 'Placement test', placement_d: 'Already know some Polish? 3 questions per city (one to tap, two to type). Everything you know for sure is skipped – you start where it gets tricky.',
      placement_res: 'Your start', placement_all: 'You know all cities. Free travel is on.',
      ob_diff: 'How hard should it be?', ob_place: 'I already know some: placement test',
      nav_land: 'Polska', land: 'Land and people', land_d: 'History, customs, people and places. Every round brings knowledge you need when travelling and talking.',
      facts: 'Poland in numbers', whoami: 'Who am I?', whoami_d: 'Guess famous Poles', tf: 'True or false?', tf_d: 'Customs, everyday life, holidays',
      timeline: 'Timeline', timeline_d: 'Put Polish history in order', pin: 'Where is it?', pin_d: 'Find places on the map',
      hl: 'Higher or lower?', hl_d: 'Compare cities, rivers, mountains', literki: 'Literki', literki_d: 'Letter salad: find the Polish word',
      t_true: 'True', t_false: 'False', more_clue: 'Another clue', clue: 'Clue', tap_order: 'Tap the events, oldest first',
      tap_map: 'Tap the map', km_off: 'km off', letters_q: 'Which word is hidden here?', order_q: 'Order',
      survival: 'Survival', survival_d: 'A few seconds per question, 3 lives, see how far you get', best: 'Record',
      j_5050: '50:50', j_freeze: '+10 s', j_hint: 'Hint', jokers: 'Jokers', jokers_d: 'Every Monday you get 3 of each again. 50:50 removes two wrong answers, Hint shows the first letters, +10 s stops the clock.',
      sec: 'sec',
      spell: 'Spelling', spell_d: 'ó or u? rz or ż? Find the correct spelling', spell_q: 'Which spelling is correct?',
      rule_ou: 'ó and u sound the same. You have to remember the spelling.', rule_rz: 'rz and ż sound the same. Tip: if related words have an r (morze → morski), write rz.',
      rule_ch: 'ch and h sound the same today. ch is much more common; h appears mostly in loanwords (herbata, hotel).', rule_dia: 'Without the accent it is a different sound, sometimes even a different word.', rule_nasal: 'ą and ę are nasal vowels of their own and are not written om/en.', rule_soft: 'ś/ć/ź are soft (tongue forward), sz/cz/ż hard. Before a vowel you write si/ci/zi instead of ś/ć/ź.', rule_final: 'At the end of a word b, d, g, w, z are pronounced voiceless (chleb sounds like "chlep"), but the spelling keeps the original letter.',
      sync: 'Device sync', sync_d: 'With an account your progress is the same on phone, tablet and laptop. Without one, everything stays on this device only.', sync_email: 'Email', sync_pw: 'Password (min. 8 characters)', sync_login: 'Sign in', sync_signup: 'Create account', sync_forgot: 'Forgot password?', sync_as: 'Signed in as', sync_now: 'Sync now', sync_last: 'Last synced', sync_never: 'not yet', sync_busy: 'Syncing …', sync_done: 'Synced ✓', sync_logout: 'Sign out', sync_del: 'Delete my data from the server', sync_del_q: 'Really delete? Tap again', sync_deleted: 'Server data deleted. Everything stays on this device.', sync_mail_sent: 'Almost done: open the link in the email. If you installed Polski Szlak as an app, then sign in inside the app itself (Me → Device sync → Sign in) – your progress from the app will be taken over.', sync_reset_sent: 'If the account exists, a reset email is on its way.', sync_newpw: 'New password', sync_setpw: 'Save password', sync_pw_saved: 'New password saved ✓', sync_shared: 'One account for all apps on arndt-software.de (e.g. GeoQuest too).', sync_err_cred: 'Email or password is wrong.', sync_err_confirm: 'Please open the link in the confirmation email first.', sync_err_exists: 'This email already has an account. Please sign in.', sync_err_pw: 'The password is too short or too simple.', sync_err_rate: 'Too many attempts. Please try again later.', sync_err_net: 'No connection to the server. Your progress stays on this device and will sync later.', sync_err: 'That did not work', sync_ob: 'Already have an account? Sign in and load progress', bk_more: 'Without an account: transfer progress as text', bk_copy: 'Copy text', inst: 'Install as app', inst_hint: 'Tip: install as an app', inst_btn: 'Install now', inst_d: 'Polski Szlak then starts like an app from your home screen, without the browser bar, and works offline.', inst_done: 'Polski Szlak is already running as an app. Nice!', inst_ios: 'iPhone/iPad: in Safari tap the Share icon (square with arrow), then “Add to Home Screen”.', inst_other: 'In the browser menu (⋮ or ⋯) choose “Install app” or “Add to Home screen”. On a laptop: icon on the right of the address bar.', legal: 'Legal notice', privacy: 'Privacy',
      about: 'About', about_d: 'Built on spaced repetition, active recall, sentences instead of lists, and a weekly goal instead of daily pressure. Works offline. Without an account everything stays on this device; with an account your progress is also synced between your devices.', to_start: 'Go to home screen', next_up: 'Up next', next_station: 'Next stop', go_on: 'Continue', view_city: 'View city', trip_done: 'You have completed every city. Gratulacje! Reviewing now helps everything stick.', step_learn: 'Get to know new words', step_scene: 'Have a real conversation on location', step_quiz: 'Practise the new words', step_build: 'Build your own sentences', step_boss: 'The city test – then the journey goes on', step_ripen: "Reinforce yesterday's words", step_wait: 'Pause until tomorrow – then reinforce the words', ripen: 'Reinforce', wait: 'Tomorrow',
      ripe_title: 'Ready for the test?', ripe_d: 'The test opens once ALL words of this city have stuck on two different days. Spacing helps memory more than speed.', ripe_learn: '{n} more new words to meet, then it is time to reinforce.', ripe_wait: 'All done for today. Tomorrow the words come back – then the test opens.', ripe_ok: 'The words have stuck. The test is open.', boss_early_q: "This city's words have not stuck on two days yet. Take the test now anyway?", wb_title: 'Welcome back!', wb_d: 'Great to see you again. Breaks are part of it, nothing is lost. Let us refresh 5 words, then the journey continues.', wb_go: 'Refresh 5 words', wb_later: 'Later', cando: 'What I can already do', cando_empty: 'After your first city test, this shows what you can already do in Polish.', cando_stats: '{w} words mastered · {s} conversations · {c} cities done', cando_next: 'Next you will learn', ob_inp: 'How would you like to answer?', ob_inp_d: 'You can change this any time under “Me”. Every typing question also offers “Rather: …”.', letter: 'The letter', letter_start: 'Szymek, a Krasnal from Wrocław, has brought you a letter in Polish. You can’t read it yet, but after every city one more sentence becomes readable.', letter_d: 'You can already read {n} of {t} sentences.', letter_new: 'New in the letter', letter_open: 'Read the letter', letter_locked: 'readable after {c}', letter_done: 'You have read the whole letter.', letter_from: 'A letter from Wrocław', mission: 'Mini mission', mission_d: 'Optional, in real life. Tick it off when you have done it.', mission_done: 'Done', mission_ok: 'Mission done', mission_xp: 'Mission done: +15 XP', hear: 'Hear real Polish', hear_d: 'Listen to this region\'s radio for a few minutes. You don\'t have to understand everything: the melody and a few words are enough.', hear_more: 'Listen to Polish', hear_more_d: 'Real voices, real speed. Selected, freely available resources (external sites).', ext: 'external site', aspect: 'Verb aspect', aspect_d: 'Perfective or imperfective? piję or wypiję', aspect_q: 'Which form fits?', asp_pf: 'perfective (result, once, finished)', asp_ipf: 'imperfective (in progress, duration, habit)', rep: 'Report a mistake', rep_ph: 'What is wrong? (no personal data)', rep_send: 'Send', rep_thanks: 'Thank you! Your report has arrived.', rep_fail: 'Sending failed. The text has been copied, you can send it by email:', rep_empty: 'Please describe briefly what is wrong.', rep_d: 'A word translated wrongly, an odd sentence? Let us know. Only your text, the exercise and the app version are sent.', share_boss: 'I passed the city test in {c} ({p}%)! Learn Polish city by city:', share_lq: 'I can read the letter from Wrocław in Polish ({p}%)! Polski Szlak:', rec: 'Record myself and compare', rec_stop: 'Stop recording', offline: 'Offline', net_ok: 'Synced', net_busy: 'Syncing …', net_err: 'Sync problem', tour_next: 'Next', tour_skip: 'Skip', tour_done: 'Let’s go', tour_again: 'Repeat the short tour', tour1: 'Your journey continues here. This button always takes you to the next sensible step.', tour2: 'The map: 12 cities, each with its own topic. Tap a city to open it.', tour3: 'The letter: after every city you can read one more sentence.', tour4: 'Practice: review, daily puzzle, cases, verb aspect and games.', tour5: 'Me: settings, device sync and what you can already do.', lq: 'Read the letter yourself', lq_d: 'Now without translation: read each sentence and answer the question.', lq_start: 'Start the questions', lq_best: 'Best result', lq_pass: 'You understand Ania\'s letter in Polish!',
      wd_miss: 'not recognised', wd_hint: '{n} word(s) not recognised (red). Listen to them slowly and try again.', g_title: 'I speak as …', g_d: 'For forms like “byłem / byłam” (I was) or “zmęczony / zmęczona” (tired). Both forms are always accepted as answers.', g_m: 'man (byłem)', g_f: 'woman (byłam)',
      rv_me: 'Have the Polish checked', rv_me_d: 'Do you know a native Polish speaker? Send them the review link: they can check all Polish content piece by piece with ✓ or ✗ (entirely in Polish). Their notes go straight to the developer.', rv_me_btn: 'Share review link', rv_me_share: 'Can you help me? Please check the Polish sentences in this learning app (Pomożesz? Sprawdź proszę polskie zdania w tej aplikacji):',
      wr_title: 'Your week', wr_close: 'Close', wr_days: 'learning days', wr_new: 'new words', wr_sure: 'newly solid', wr_more: 'more than the week before', wr_less: 'less than the week before', wr_goal_ok: 'Weekly goal reached – great!', wr_goal_no: 'New week, fresh start.', wr_pct: '{p}% of your answers were correct.', wr_hard: 'Trickiest', wr_go: 'Practise these 3', rem: 'Calendar reminder', rem_d: 'No push notifications: you add a recurring event to your own calendar. Change or delete it there any time.', rem_days: 'Days', rem_time: 'Time', rem_btn: 'Create calendar event', rem_title: 'Polski Szlak – 5 minutes of Polish', rem_desc: 'Quick practice, no pressure. Do zobaczenia!', rem_none: 'Please choose at least one day.', dn: 'Mon,Tue,Wed,Thu,Fri,Sat,Sun',
      conj: 'Conjugation', conj_d: '40 key verbs: present and past', conj_intro: 'Polish verbs change their ending for each person. Most follow a few patterns (verb classes). Once you know them, you can form new verbs too.', conj_tense: 'Tense', conj_pres: 'Present', conj_past: 'Past', conj_mix: 'Mixed', conj_cls: 'Verb class', conj_all: 'All', conj_all_d: 'All verb classes mixed.', conj_verbs: 'verbs', conj_list: 'Verb tables for reference', conj_q: 'Which form fits?', conj_q_past: 'Past tense: which form fits?', clsn_am: '-am, -asz', clsn_i: '-ę, -isz', clsn_uje: '-uję', clsn_e: '-ę, -esz', clsn_irr: 'irregular', cls_am: 'Pattern -am: ja czytam, ty czytasz, on czyta, my czytamy, wy czytacie, oni czytają.', cls_i: 'Pattern -ę/-isz: ja robię, ty robisz, on robi, my robimy, wy robicie, oni robią (after cz, sz, rz, ż: -ysz, -y).', cls_uje: 'Verbs in -ować: -ow- becomes -uj-: pracować → pracuję, pracujesz, pracuje … pracują.', cls_e: 'Pattern -ę/-esz: ja piszę, ty piszesz, on pisze, my piszemy, wy piszecie, oni piszą. The stem often changes (pisać → pisz-).', cls_irr: 'Irregular – just learn them by heart: jestem, jem, wiem, rozumiem …', conj_past_tip: 'Past tense: stem + -łem (man) / -łam (woman) for “I”, -ł (he), -ła (she), -li (men or mixed group).',
      themes: 'By topic', themes_d: 'Everything for the doctor, food, offices … bundled', themes_intro: 'The same lessons as on the Szlak, sorted by everyday topic – for example everything you need for a visit to the doctor. Your progress counts in both views.', theme_stats: '{n} words · {s} seen · {m} solid', theme_learn: 'New words', theme_learn_d: 'The next 6 words from this topic', theme_quiz: 'Practise topic', theme_quiz_d: 'Mixed round with your words from this topic', theme_lessons: 'Lessons in this topic', theme_note: 'You can still open locked cities on their page – the order on the Szlak stays the same.', pack: 'Topic pack', open_city: 'Open anyway (to learn)', open_city_d: 'For topics out of order: you can learn and practise here. On the Szlak the city test only unlocks the next city in line.', diary: 'Ania’s postcards', diary_new: 'New postcard', diary_d: '{n} of {t} cards readable. Every city you complete on Szlak 2 brings a new one.', diary_done: 'All postcards read – see you on Śnieżka!', diary_start: 'Ania is travelling ahead of you. Complete the first city on Szlak 2 to read her first card.', diary_open: 'Read postcards', diary_from: 'Postcards from Ania',
      lazy_fail: 'This section is loaded the first time you open it. Please open it once while online – after that it works offline too.',
      vc: 'Voice', vc_pick: 'Polish voice', vc_test: 'Test voice', vc_d: 'Natural or “enhanced” voices sound much better. You can add more voices in your device settings.', vc_none: 'No Polish voice is installed on this device.', vc_none_toast: 'No Polish voice found – see Me → Voice for a tip.', vc_ios: 'iPhone/iPad: Settings → Accessibility → Spoken Content → Voices → Polish → download “Zosia (Enhanced)”. Then reopen the app.', vc_and: 'Android: Settings → Accessibility or System → Language → Text-to-speech → Google Speech Services → Install voice data → Polish. Then reopen the app.', vc_pc: 'Windows: Settings → Time & language → Language → add Polish (with text-to-speech). Chrome and Edge often include their own online voices.',
      chat: 'AI conversation', chat_d: 'Write or speak freely in Polish – with corrections', chat_city_d: 'Continue this city’s scene freely', chat_free: 'Free conversation (café small talk)', chat_free_sc: 'a relaxed conversation in a café in Poland', chat_sc: 'Situation', chat_lv: 'Level', chat_ph: 'Answer in Polish … (Enter = send)', chat_send: 'Send', chat_talk: 'Read replies aloud', chat_used: 'today {n} of {l}', chat_new: 'Start over', chat_better: 'Better', chat_note: 'Your messages go via our server to an AI service (currently Groq, USA) and are not stored. Please don’t enter personal data. The AI can make mistakes.', chat_login: 'The AI conversation needs an account (free, Me → Device sync) – that keeps it free and fairly limited for everyone.', chat_offline: 'You need internet for the AI conversation.', chat_soon: 'The AI conversation is being set up and will be available soon.', chat_limit: 'You’ve used all AI messages for today. See you tomorrow!', chat_err: 'The AI isn’t answering right now. Please try again in a moment.',
      vc_auto: 'Automatic (recommended)', vc_apple: 'On iPhone/iPad/Mac: only pick voices downloaded under Settings → Accessibility → Spoken Content → Voices → Polish – otherwise there is no sound.',
      news: 'What’s new', news_new: 'New in this version', news_all: 'See all updates', news_ver: 'Version',
      boss_locked: 'The test opens once all words are consolidated ({r} of {n}).',
      learn_first: 'First get to know a few new words of this city.',
      inst_mac: 'Mac with Safari: File menu → “Add to Dock”. Mac with Chrome or Edge: install icon on the right of the address bar. Polski Szlak then starts like its own app.', sync_err_mail: 'The account couldn’t be created right now: the server can’t send the confirmation email. Please try again later – we’re on it.',
      bk_title: 'Your progress is safe', bk_d_local: 'The app backs up your progress automatically on this device (the last 7 days and before every update). Restoring only adds – nothing is ever lost.', bk_d_acc: 'Your progress is on this device, in automatic backups (7 days, before every update) and also on the server. Restoring only adds – nothing is ever lost.', bk_acc_tip: 'Tip: with a free account your progress is safe even if you lose your phone.', bk_now: 'Now', bk_words: 'words', bk_cities: 'cities done', bk_list: 'Automatic backups', bk_get: 'Restore', bk_get_d: 'Restoring merges the backup with your current progress: only what is missing is added.', bk_file: 'Save as file', bk_load: 'Load file', bk_w_auto: 'automatic', bk_w_update: 'before update', bk_w_reset: 'before reset', bk_w_restore: 'before restore', bk_w_sync: 'before first sync', save_full: 'The browser storage is full. Please use “Save as file” or create an account.', rescue_repaired: 'Your save was damaged and has been repaired.', rescue_backup: 'Your save was missing or damaged – the latest backup was loaded.', rescue_lost: 'Your save was damaged. The original has been kept – please use “Report a problem”.',
      beta_d: 'New – currently being checked by a native speaker.', rd_tile: 'Read a chapter', rd_tile_d: 'A chapter of Ania’s book, with questions', rd_new: 'New chapter', rd_card_d: '{n} of {t} chapters read. Every town on Szlak 3 unlocks a new chapter.', rd_open: 'Read chapter {n}', rd_chapter: 'Chapter', rd_listen: 'Read the whole chapter aloud', rd_tr: 'Show translation', rd_hint: 'Tip: tap a sentence – it is read aloud and translated.', rd_q: 'Did you understand everything?', rd_perfect: 'You understood everything – great!', rd_ok: 'Good! Have another look at that part.', rd_talk: 'Talk about the chapter',
      ex_title: 'B1 practice exam', ex_tile_d: 'Five parts like the real exam – without the stress', ex_start_btn: 'Go to the B1 practice exam', ex_intro: 'How far along are you on the way to B1? The practice exam has five parts like the state exam – just shorter, with no time pressure and instant feedback. You get different tasks every time.', ex_p_listen: 'Listening', ex_p_gram: 'Grammar', ex_p_read: 'Reading', ex_p_write: 'Writing', ex_p_speak: 'Speaking', ex_pd_listen: 'hear and understand 5 sentences', ex_pd_gram: '6 gaps with the right form', ex_pd_read: 'a short text with questions', ex_pd_write: 'a short message or email', ex_pd_speak: 'speak freely for a minute', ex_note: 'Pass: at least 60 % on average and at least 50 % in every part. Takes about 15 minutes.', ex_passed_once: 'already passed', ex_tries: 'attempts', ex_go: 'Let’s go', ex_l_ask: 'Listen: what does the sentence mean?', ex_g_ask: 'Which form fits the gap?', ex_words: 'words',
      ex_w_len: 'at least 30 words', ex_w_hi: 'a greeting (e.g. Dzień dobry, Cześć, Szanowni Państwo)', ex_w_ask: 'a question or request', ex_w_bye: 'a closing (e.g. Pozdrawiam)', ex_w_gram: 'past tense or conditional plus a linking word (bo, ale, że …)', ex_ai_fix: 'Have the AI correct your text', ex_ai_login: 'With an account, the AI can correct your text.', ex_ai_sc: 'Please correct my text sentence by sentence and briefly explain the mistakes.', ex_ai_open: 'Wklej swój tekst, a ja go poprawię.', ex_s_how: 'Speak out loud for about a minute (5–8 sentences) – on your own, with someone or in the AI conversation. Then rate yourself honestly.', ex_s_ai: 'Talk to the AI', ex_s_rate: 'How did it go?', ex_s_r1: 'I spoke for a minute, almost without pauses', ex_s_r2: 'It went OK, with a few pauses and gaps', ex_s_r3: 'Difficult – only single sentences',
      ex_result: 'Result', ex_pass: 'Zdane! Passed!', ex_fail: 'Not quite yet – but you’re on your way!', ex_pass_d: 'Gratulacje! This is the app’s practice exam, not an official certificate – but a really good sign. Feel free to try again with new tasks.', ex_tip_listen: 'Tip: practise listening with the scenes and each town’s radio link – and with “Speak slowly” switched off.', ex_tip_gram: 'Tip: the grammar gaps come from “Cases” and “Aspect”. A few rounds of those help straight away.', ex_tip_read: 'Tip: read the chapters of Ania’s book without the translation first.', ex_tip_write: 'Tip: remember the greeting, a request or question, a closing – and write at least 30 words.', ex_tip_speak: 'Tip: do the towns’ speaking missions – ideally with real people.', ex_disclaimer: 'Note: the real state exam (certyfikatpolski.pl) is longer and marked differently.',
      vs_src: 'App voice', vs_dev: 'Device', vs_d: 'Gosia and Darek are natural Polish voices (free, openly licensed). They speak all words, sentences, scenes and book chapters. Offline or for free answers, your device speaks.', vs_on_d: 'All words, sentences, scenes and chapters now come from this voice. Anything it doesn’t know (e.g. AI replies) or hasn’t loaded offline is spoken by the device voice.', vs_native: 'Plus {n} sentences recorded by a native speaker from Kraków – these always play first.', vs_ios: 'Tip for iPhone: Gosia and Darek can be heard even with the ringer on silent. iOS sometimes mutes the device voice too.', learn_sent: 'Now in a sentence – listen and read along', vs_test: 'Listen', vs_dev_more: 'Device voice for everything else:',
      due_city: 'Review due words', due_none_city: 'No words are due in this city today – back tomorrow.', more_review: 'Review due words', more_pre: 'Get a head start: {c}', more_wait: '{c} is consolidated for today – it continues there tomorrow. Until then, everything here counts too.', more_title: 'More for today', more_d: 'Everything here moves you forward: due words make words “solid”, and you can already learn the next city’s new words – they consolidate in parallel.',
      sure_title: 'How solid are the words?', sure_ok: 'solid', sure_build: 'building', sure_new: 'new', sure_tomorrow: 'tomorrow', sure_next: 'Next review: {d}. Feel free to practise before then – it helps your memory but doesn’t give a point yet.', sure_d: 'A word becomes solid (4 points) when you know it on several days with growing gaps: after 1, 2 and 4 days. You only get a point when the word is due – even after passing the test. Due words from all cities are under “Review”.',
      sync_keep: 'Your existing progress on this device is kept when you sign in and merged with the account – nothing is lost.', sync_merged: 'Signed in – your progress is in your account ({x} XP).', sync_app_hint: 'There is no progress in Safari yet. Did you install Polski Szlak as an app? Then open the app and sign in there under Me → Device sync with the same email – your progress from the app will be taken over.',
      ob_diff_note: 'Difficulty changes HOW you are asked (more typing, less help) – the content still starts with the basics in Warszawa. If you already know some Polish, take the placement test to skip what you know.',
      ripe_go_learn: 'Learn new words', ripe_go_boss: 'Take the city test', ripe_go_more: 'For today: more on the home screen',
      writeall: 'Writing practice', writeall_d: 'Type all your words yourself – no choices given',
      autow: 'This time, type it yourself', autow_tap: 'Rather tap', autow_set: 'Now and then, type it yourself (one typing question per round)',
      ws_line: '⭐ This week {n} words became solid', ws_last: 'last week {n}', ws_none: 'No word became solid this week yet – reviewing due words helps.',
      rev_ok: 'checked', rev_d: 'Checked by a native speaker ({n}).',
      adm_title: 'Feedback (only for you)', adm_rev: 'Review mode', adm_fix: 'Suggested corrections', adm_now: 'now in the app', adm_reports: '“Report a problem”', adm_csv: 'Save for Claude (CSV)', adm_reload: 'Refresh', adm_d: 'Put the CSV file into the PolskiSzlak/feedback folder – then Claude builds in the corrections.',
      sz_done: 'Szlak {r} completed!', sz_done_res: 'Your certificate and a short check are waiting on the home screen.', sz_cert: 'View certificate', sz_check: 'Review check', sz_check_ok: 'Strong – that has stuck!', sz_check_low: 'A few words are still wobbly – they will now come up more often in “Review”.', sz_print: 'Print or save as PDF', sz_cert_h: 'Szlak {r} completed', sz_cert_you: 'You', sz_cert_d: 'mastered all {n} places of this stage in Polish – with scenes, tests and lots of review.', sz_cert_note: 'A certificate from the app, not an official one – but a real milestone. Enter your name above – it is also used for duels.',
      sz_out_1: 'Gratulacje! You can greet, order, shop, ask the way and introduce yourself. On Szlak 2 (A2) you talk about yesterday and tomorrow, go to the doctor, rent a flat – and Ania sends you postcards. Tip: do the review check first.', sz_out_2: 'Gratulacje! You talk about past and future and get by in everyday life. Szlak 3 (B1 entry) is about work, complaints, feelings and offices – and you read Ania’s book.', sz_out_3: 'Gratulacje! You have made it to B1 entry level. Time for the B1 practice exam – and for real conversations in Polish.',
      sz_name: 'Name on the certificate',
      city_all_ex: 'Show all exercises for this city',
      dr_title: 'Daily round · 5 minutes', dr_go: 'Go', dr_done: 'Daily round done', dr_start: 'A short round every day – due words, listening, typing, a sentence.', dr_streak: '{n} days in a row', dr_more: 'Keep it up! One day off per week doesn’t break the streak.', dr_same: 'Already counted today – back tomorrow.',
      sz_share: 'Share as image', sz_share_txt: 'I completed Szlak {r} in Polski Szlak!', sz_saved: 'Image saved', sz_share_fail: 'The image could not be created.',
      pi_title: 'Writing workshop', pi_tile_d: 'Emails, messages, opinions – like in the B1 exam', pi_intro: 'Write real texts: first on your own, then compare with the model answer. With an account, the AI corrects your text and explains every mistake.', pi_points: 'What to include:', pi_min: 'Target: {n} words', pi_check: 'Done – check', pi_last: 'Load last text', pi_self: 'Your check', pi_ai: 'Have the AI correct it', pi_ai_d: 'Counts like one message in the AI chat (daily limit).', pi_ai_busy: 'The AI is reading your text …', pi_ai_login: 'With an account (Me → Device sync), the AI corrects your text and explains the mistakes.', pi_ai_old: 'AI correction is being set up – coming soon. Until then: compare with the model answer.', pi_ai_err: 'The AI can’t be reached right now. Please try again later.', pi_score: 'AI rating', pi_errs: 'Mistakes and explanation', pi_noerr: 'No mistakes found – great!', pi_corr: 'Corrected version', pi_model: 'Model answer', pi_tr: 'Translation', pi_again: 'Write again', pi_list: 'All tasks', pi_best: 'Best', pi_listen: 'Read aloud',
      dl_tile: 'Listen to a conversation', dl_tile_d: 'Two voices, an everyday conversation, three questions', dl_intro: 'Listen to {a} and {b} talking – first without the text. Then answer the questions. You can open the text at any time.', dl_play: 'Play conversation', dl_show: 'Show text', dl_perfect: 'You understood everything – great ears!', dl_ok: 'Good! Listen to that part again with the text.',
      b1_title: 'Road to B1', b1_d: 'Everything together: words, places, listening, reading, writing, speaking and the practice exam. Tap a row to continue there.', b1_words: 'Words solid', b1_cities: 'Places completed', b1_listen: 'Listening (conversations)', b1_read: 'Reading (book chapters)', b1_write: 'Writing (workshop)', b1_speak: 'Speaking (scenes)', b1_exam: 'Practice exam (best)', b1_later: 'Comes in Szlak 3 – complete the places before it first.', b1_tip_words: 'Tip: reviewing makes words solid – a few minutes a day are enough.', b1_tip_cities: 'Tip: the next town brings new words and situations.', b1_tip_listen: 'Tip: a conversation only takes three minutes – best with headphones.', b1_tip_read: 'Tip: a book chapter in the evening trains reading on the side.', b1_tip_write: 'Tip: a short email in the writing workshop helps most for the exam.', b1_tip_speak: 'Tip: say the scenes out loud – or talk freely in the AI chat.',
      dr_title: 'Take a role', dr_d: 'The app speaks the other person, you say your lines into the microphone. First with the translation only – you can show the Polish text.', dr_as: 'I am {n}', dr_you: 'You are {n}', dr_me: 'you', dr_your_turn: 'Your turn – say it in Polish.', dr_show: 'Show text', dr_self: 'Say the sentence out loud, then rate yourself.', dr_selfbtn: 'Without microphone', dr_again_line: 'Again', dr_great: 'Well spoken!', dr_ok: 'Good! Practise the marked words once more.',
      vc_diag: 'Sound test with diagnostics'
    }
  };

  /* ---------- Zustand ---------- */
  function fresh() {
    return { app: 'polski-szlak', v: 1, base: (navigator.language || 'de').slice(0, 2) === 'en' ? 'en' : 'de', onboarded: false, why: '', goal: 4, len: 10,
      xp: 0, cards: {}, active: {}, unlocked: 0, boss: {}, scenes: {}, krasnale: [], mistakes: [], custom: [], weekXp: {}, hardcore: false, slow: false,
      theme: 'auto', instHint: false, ts: 0, daily: {}, seenWeek: '', diff: 'easy', free: false, skipped: {}, jokers: { five0: 3, freeze: 3, hint: 3 }, jokerWeek: '', best: {}, input: 'write', plv: null, plBest: {}, name: '', gender: '', rank: {}, rankSeen: [], done: {}, welcomeDay: '', missions: {}, tour: false, letterQuiz: 0, wlog: {}, wrSeen: '', seenVer: '', rem: { days: ['MO', 'WE', 'FR'], time: '19:00' }, voice: '', vsrc: '', read: {}, exam: {} }; /* PATCH002 PATCH004 */
  }
  var BAK_KEY = 'polski_szlak_bak', RESCUE_KEY = 'polski_szlak_rescue', RESCUE = '', saveFailed = false;
  var S = load();
  loadData();
  fixUnlock();
  try { pickVoice(); } catch (e) {}
  /* 3.2 Sicherung: Ein beschädigter oder fehlender Stand wird NIE stillschweigend durch einen leeren ersetzt.
     Reihenfolge: gespeicherter Stand → reparierter Stand → beste lokale Sicherung. Das Original bleibt unter RESCUE_KEY liegen. */
  function getBaks() { try { var l = JSON.parse(localStorage.getItem(BAK_KEY) || '[]'); return Array.isArray(l) ? l.filter(function (b) { return b && b.d && C.validateSave(b.d); }) : []; } catch (e) { return []; } }
  function putBaks(l) { try { localStorage.setItem(BAK_KEY, JSON.stringify(l)); return true; } catch (e) { return false; } }
  function bestBackup() { var b = null; getBaks().forEach(function (x) { if (!b || C.saveWeight(x.d) > C.saveWeight(b)) b = x.d; }); return b; }
  function hasProgress(o) { return !!(o && (o.xp > 0 || Object.keys(o.cards || {}).length)); }
  function backup(why) {
    if (!hasProgress(S)) return;
    var l = C.addBackup(getBaks(), S, why, Date.now(), today());
    if (!putBaks(l)) putBaks(l.slice(0, 3));
  }
  function load() {
    var raw = null; try { raw = localStorage.getItem(KEY); } catch (e) {}
    if (raw) {
      var o = null; try { o = JSON.parse(raw); } catch (e) {}
      if (o && C.validateSave(o)) return Object.assign(fresh(), o);
      try { if (!localStorage.getItem(RESCUE_KEY)) localStorage.setItem(RESCUE_KEY, raw); } catch (e) {}
      var r = C.repairSave(o), b = bestBackup();
      if (r && (!b || C.saveWeight(r) >= C.saveWeight(b))) { RESCUE = 'repaired'; return Object.assign(fresh(), r); }
      if (b) { RESCUE = 'backup'; return Object.assign(fresh(), r ? C.mergeSave(r, b) : b); }
      RESCUE = 'lost';
    } else { var b2 = bestBackup(); if (b2) { RESCUE = 'backup'; return Object.assign(fresh(), b2); } }
    try { var h = window.claude && window.claude.hot && window.claude.hot.data; if (h && C.validateSave(h)) return Object.assign(fresh(), h); } catch (e) {}
    return fresh();
  }
  function saveLocal() {
    var txt = JSON.stringify(S);
    try { localStorage.setItem(KEY, txt); saveFailed = false; return; } catch (e) {}
    /* Speicher voll: zuerst ältere Sicherungen kürzen, dann nochmal – der aktuelle Stand geht vor */
    putBaks(getBaks().slice(0, 2));
    try { localStorage.setItem(KEY, txt); saveFailed = false; return; } catch (e) {}
    try { localStorage.removeItem(BAK_KEY); localStorage.setItem(KEY, txt); saveFailed = false; return; } catch (e) {}
    if (!saveFailed) { saveFailed = true; try { toast(t('save_full')); } catch (e2) {} }
  }
  function save() { S.ts = Date.now(); saveLocal(); syncSoon(); }
  try { if (window.claude && window.claude.hot) window.claude.hot.snapshot(function () { return S; }); } catch (e) {}

  function diff() { return C.diffCfg(S.diff); }
  /* 3.0: Route = Szlak 1 (r fehlt/1) + Szlak 2 (r = 2), danach Themenpakete (pack = 1, immer offen, nicht auf der Karte) */
  function isPack(i) { return !!(U[i] && U[i].pack); }
  function routeIdx() { var a = []; for (var i = 0; i < U.length; i++) if (!U[i].pack) a.push(i); return a; }
  function lastRoute() { return routeIdx().length - 1; }
  function szlakOf(i) { return (U[i] && U[i].r) || 1; }
  function szlakUnits(r) { return routeIdx().filter(function (i) { return szlakOf(i) === r; }); }
  function isOpen(i) { return S.free || i <= S.unlocked || isPack(i) || !!(S.opened && U[i] && S.opened[U[i].id]); }
  /* Wer alle Städte bis zur Grenze geschafft hat (z. B. vor 3.0 ganz Szlak 1), bekommt die nächste Stadt frei */
  function fixUnlock() { var lr = lastRoute(); while (S.unlocked < lr && U[S.unlocked] && (S.boss[U[S.unlocked].id] || S.skipped[U[S.unlocked].id])) S.unlocked++; }
  /* Dla Polaków: Spieloberfläche komplett Polnisch (polUI an, solange man im Bereich ist) */
  var polUI = false, PLX = { again: 'Jeszcze raz', back: 'Wróć', best: 'Rekord', combo: 'Seria', done: 'Koniec', failed: 'Tym razem się nie udało.', home: 'Wróć', next: 'Dalej', passed: 'Zaliczone', right: 'Dobrze', score: 'Wynik', skip: 'Pomiń', skip_q: 'Pomiń pytanie', solution: 'Odpowiedź', wrong: 'Niestety nie', check: 'Sprawdź', share: 'Kopiuj wynik', copied: 'Skopiowano', start: 'Start', j_hint: 'Podpowiedź', jokers_d: 'Co poniedziałek znowu po 3 sztuki. 50:50 usuwa dwie złe odpowiedzi, +10 s zatrzymuje zegar.' };
  function t(k) { if (polUI && PLX[k] != null) return PLX[k]; var v = TX[S.base][k]; return v == null ? k : v; }
  function L(pair) { return S.base === 'en' ? pair[1] : pair[0]; }
  function meaning(w) { return S.base === 'en' ? w[2] : w[1]; }
  function cityName(u) { return S.base === 'en' ? u.cityEn : u.cityDe; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function today() { return C.dayKey(new Date()); }
  function applyTheme() { if (S.theme === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', S.theme); document.documentElement.lang = S.base; }

  /* ---------- Karten / Wörter ---------- */
  function allWords() {
    var out = [];
    U.forEach(function (u, ui) { u.words.forEach(function (w, i) { if (!isOff(u, i)) out.push({ id: u.id + ':' + i, w: w, u: ui }); }); });
    S.custom.forEach(function (w, i) { out.push({ id: 'my:' + i, w: w, u: -1 }); });
    return out;
  }
  function isOff(u, i) { return !!(u.off && u.off.indexOf(i) >= 0); }
  function wordsOf(ui) { var u = U[ui]; return u.words.map(function (w, i) { return { id: u.id + ':' + i, w: w, u: ui }; }).filter(function (x, i) { return !isOff(u, i); }); }
  function byId(id) { var a = allWords(); for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }
  function masteredCount(list) { return (list || allWords()).filter(function (x) { var c = S.cards[x.id]; return c && c.box >= C.MASTERED_BOX; }).length; }
  function dueList() { var d = today(); return allWords().filter(function (x) { return C.isDue(S.cards[x.id], d); }); }
  function packStarted(i) { return U[i].words.some(function (w, k) { return !!S.cards[U[i].id + ':' + k]; }); }
  function openUnits() { var a = []; for (var i = 0; i < U.length; i++) if (isPack(i) ? packStarted(i) : isOpen(i)) a.push(i); return a; }
  /* Wörter der Stadt, die heute zum Festigen fällig sind (noch nicht an zwei Tagen gesessen) */
  function ripenList(ui) { var d = today(); return wordsOf(ui).filter(function (x) { var c = S.cards[x.id]; return c && c.box < 2 && C.isDue(c, d); }); }
  /* Nächster Schritt einer Stadt; 'ripen' ohne fällige Wörter wird zu 'wait' (morgen geht es weiter) */
  function cityStep(ui) { var s = C.nextStep(S, U[ui].id, U[ui].words.length, U[ui].off); return s === 'ripen' && !ripenList(ui).length ? 'wait' : s; }
  /* 3.1.2: „Weiter“ führt immer zur ersten Stadt ohne bestandene Prüfung – übersprungene Städte zählen nicht als geschafft */
  function nextUnit() { var ri = routeIdx(); for (var k = 0; k < ri.length; k++) { var i = ri[k]; if (isOpen(i) && !S.boss[U[i].id]) return i; } return Math.min(S.unlocked, lastRoute()); }
  function poolOpen() { var p = []; openUnits().forEach(function (ui) { p = p.concat(wordsOf(ui)); }); return p; }

  /* ---------- Sprachausgabe ---------- */
  var voice = null;
  /* 3.0: beste polnische Stimme wählen (natürliche / verbesserte Stimmen bevorzugt), eigene Wahl unter „Ich“ */
  function plVoices() { try { return speechSynthesis.getVoices().filter(function (v) { return /^pl/i.test(v.lang); }); } catch (e) { return []; } }
  /* 3.1.1: Apple (iPhone, iPad, Mac-Safari) listet auch NICHT installierte „verbesserte“ Stimmen – damit bliebe es stumm.
     Dort wählt deshalb das System die Stimme (nur lang = pl-PL), außer man hat unter „Ich“ selbst eine gewählt. Sonst: Online-/Natural-Stimmen bevorzugen. */
  function isApple() { try { var ua = navigator.userAgent; return /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) || (/macintosh/i.test(ua) && !/chrome|chromium|edg|firefox/i.test(ua)); } catch (e) { return false; } }
  function voiceScore(v) { var n = v.name || ''; return (/natural|neural|online/i.test(n) ? 4 : 0) + (/google/i.test(n) ? 2 : 0) + (v['default'] ? 1 : 0); }
  /* 3.1.3: Auf Apple wieder wie bis 2.0 (da ging der Ton): die ERSTE polnische Stimme der Liste – das ist die vom System
     installierte Standardstimme. Eine unter „Ich“ gewählte Stimme gilt auf Apple nur, wenn sie lokal installiert ist. */
  function pickVoice() {
    var vs = plVoices(), mine = S && S.voice && vs.filter(function (v) { return v.name === S.voice && (!isApple() || v.localService !== false); })[0];
    voice = mine || (isApple() ? vs[0] || null : vs.slice().sort(function (a, b) { return voiceScore(b) - voiceScore(a); })[0] || null);
    if (tab === 'me' && document.getElementById('voice')) refreshVoiceBox();
  }
  try { speechSynthesis.onvoiceschanged = pickVoice; } catch (e) {}
  /* Muttersprachler-Aufnahmen (Vorschlag L): data.json "audio" ordnet Text -> Datei unter audio/ zu. Fehlt eine Aufnahme, spricht die Gerätestimme. */
  /* 3.4: kostenlose Piper-Stimmen (Gosia, Darek) als Tondateien audio/<stimme>/<schlüssel>.mp3, Liste in audio/voices.json.
     Reihenfolge: echte Aufnahme (D.audio) → gewählte App-Stimme → Gerätestimme. Fehlt eine Datei oder ist man offline, spricht das Gerät. */
  var curAudio = null, AV_URL = 'audio/voices.json', AV = null, avWait = null, VSRC = { gosia: 'Gosia', darkman: 'Darek' };
  function audioKey(text) { return ('00000000' + C.hash(String(text).replace(/…/g, '').replace(/\s+/g, ' ').trim().toLowerCase()).toString(16)).slice(-8); }
  function needAV(cb) {
    if (AV) { if (cb) cb(); return; }
    if (!avWait) avWait = fetch(AV_URL).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(function (j) { var k = {}, nk = {}; (j.keys || []).forEach(function (x) { k[x] = 1; }); (j.native || []).forEach(function (x) { nk[x] = 1; }); AV = { keys: k, native: nk, voices: j.voices || [] }; }, function (e) { avWait = null; throw e; });
    avWait.then(function () { if (cb) cb(); }, function () {});
  }
  function audioFor(text) {
    var m = D.audio || {}, k = String(text).replace(/…/g, '').trim(); if (m[k] || m[k.toLowerCase()]) return m[k] || m[k.toLowerCase()];
    if (AV && AV.native[audioKey(text)] && S.vnat !== false) return 'audio/native/' + audioKey(text) + '.mp3'; /* 3.9: Muttersprachler-Aufnahme vor App-Stimme */
    if (S.vsrc && VSRC[S.vsrc] && AV && AV.keys[audioKey(text)]) return 'audio/' + S.vsrc + '/' + audioKey(text) + '.mp3';
    return null;
  }
  function stopAll() { try { if (curAudio) { curAudio.onended = null; curAudio.pause(); } speechSynthesis.cancel(); } catch (e) {} }
  function playClip(src, slow, onEnd, onFail) {
    audioPlayback(); stopAll();
    var a = new Audio(src), failed = false; curAudio = a; a.playbackRate = slow ? 0.75 : 1;
    try { a.preservesPitch = true; } catch (e) {}
    var fail = function () { if (failed) return; failed = true; if (curAudio === a) curAudio = null; onFail(); };
    a.onerror = fail; a.onended = function () { if (onEnd) onEnd(); };
    try { var p = a.play(); if (p && p.catch) p.catch(fail); } catch (e) { fail(); }
  }
  /* 3.17: gleiche Ansage nicht doppelt – derselbe Text innerhalb von 1,2 s wird ignoriert (Doppelauslösung) */
  var SAID = {};
  /* Nach richtiger Antwort zur Bestätigung vorsprechen – aber nicht, wenn das Wort die Frage war (Hören) oder gerade erst zu hören war */
  function confirmSay(q) { if (q.hideText && q.say) return; if (saidAgo(q.a) > 45000) speak(q.a); }
  function saidAgo(text) { var k = C.norm(String(text || '')); return SAID[k] ? Date.now() - SAID[k] : Infinity; }
  function speak(text, slow) {
    var k = C.norm(String(text || '')); if (!slow && SAID[k] && Date.now() - SAID[k] < 1200) return; SAID[k] = Date.now();
    var src = audioFor(text), sl = !!(slow || S.slow);
    if (src) return playClip(src, sl, null, function () { ttsSpeak(text, slow); });
    ttsSpeak(text, slow);
  }
  /* Mehrere Sätze nacheinander (Buchkapitel): mit App-Stimme Datei für Datei, sonst in einem Stück mit der Gerätestimme */
  function speakSeq(list) {
    if (!list.every(function (x) { return audioFor(x); })) return speak(list.join(' '));
    var i = 0; (function next() { if (i >= list.length) return; var x = list[i++]; playClip(audioFor(x), !!S.slow, next, function () { ttsSpeak(list.slice(i - 1).join(' ')); }); })();
  }
  var vcWarned = false, ttsLog = [], ttsKeep = [];
  function tlog(m) { ttsLog.push(new Date().toISOString().slice(11, 23) + ' ' + m); if (ttsLog.length > 40) ttsLog.shift(); }
  /* 3.1.3 robuster für Safari/iOS: nur abbrechen, wenn wirklich etwas läuft (cancel() direkt vor speak() verschluckt dort
     manchmal den neuen Satz), Sprachausgabe ggf. fortsetzen (resume), Satz-Objekt festhalten (sonst räumt Safari es weg),
     und wenn nach 1,5 s nichts startet: einmal ohne feste Stimme wiederholen. */
  function ttsSpeak(text, slow, retry) {
    if (typeof speechSynthesis === 'undefined' || typeof SpeechSynthesisUtterance === 'undefined') { tlog('keine Sprachausgabe im Browser'); toast(t('tts_missing')); return; }
    if (!voice && !retry) pickVoice();
    if (!voice && !vcWarned && speechSynthesis.getVoices().length && !plVoices().length) { vcWarned = true; toast(t('vc_none_toast')); }
    audioPlayback(); if (!retry) iosUnlock();
    try {
      /* Lief noch etwas: abbrechen und kurz warten – Safari verschluckt sonst den neuen Satz oder bleibt „hängen“ */
      var busy = speechSynthesis.speaking || speechSynthesis.pending;
      if (busy) speechSynthesis.cancel();
      if (speechSynthesis.paused) speechSynthesis.resume();
      var u = new SpeechSynthesisUtterance(String(text).replace(/…/g, '')), started = false, v0 = retry ? null : voice;
      u.lang = 'pl-PL'; if (v0) u.voice = v0; u.rate = (slow || S.slow) ? 0.7 : 0.95; u.volume = 1; u.pitch = 1;
      u.onstart = function () { started = true; tlog('start' + (v0 ? ' (' + v0.name + ')' : ' (Systemstimme)')); };
      u.onend = function () { tlog('ende'); var i = ttsKeep.indexOf(u); if (i >= 0) ttsKeep.splice(i, 1); };
      u.onerror = function (e) { tlog('fehler: ' + (e && e.error)); if (!started && !retry && e && e.error !== 'interrupted' && e.error !== 'canceled') ttsSpeak(text, slow, true); };
      ttsKeep.push(u); if (ttsKeep.length > 5) ttsKeep.shift();
      tlog('sprich: ' + String(text).slice(0, 30) + (v0 ? ' · Stimme ' + v0.name : ' · ohne feste Stimme'));
      if (busy) setTimeout(function () { speechSynthesis.speak(u); }, 80); else speechSynthesis.speak(u);
      if (!retry) setTimeout(function () { if (!started && !speechSynthesis.speaking) { tlog('nach 1,5 s kein Start – zweiter Versuch'); try { speechSynthesis.cancel(); } catch (e) {} ttsSpeak(text, slow, true); } }, 1500);
    } catch (e) { tlog('ausnahme: ' + e); toast(t('tts_missing')); }
  }
  /* iPhone/iPad: Web-Apps laufen sonst in der Audio-Sitzung „ambient“ – die folgt dem Stumm-Schalter, die Sprachausgabe
     läuft dann (start/ende), ist aber nicht zu hören. „playback“ (Safari 17+) spielt wie ein Video auch bei Stumm-Schalter. */
  function audioPlayback() {
    try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') { navigator.audioSession.type = 'playback'; tlog('Audio-Sitzung: playback'); } } catch (e) { tlog('Audio-Sitzung: ' + e); }
  }
  /* 3.13 iPhone mit Stummschalter: Die Gerätestimme (speechSynthesis) wird von iOS stumm geschaltet, Medien (<audio>) nicht.
     Ein kurzer stiller Ton über ein <audio>-Element – im Fingertipp gestartet – schaltet die Seite in die Medien-Wiedergabe;
     zusammen mit audioSession „playback“ (iOS 16.4+/17) ist die Sprache dann auch bei stummem Klingelton zu hören. */
  var SILENT = 'data:audio/wav;base64,UklGRkQDAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YSADAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==', silentEl = null;
  function iosUnlock(why) {
    if (!isApple()) return;
    try {
      if (!silentEl) { silentEl = new Audio(SILENT); silentEl.setAttribute('playsinline', ''); silentEl.preload = 'auto'; }
      silentEl.currentTime = 0; var p = silentEl.play(); tlog('stiller Ton (' + (why || 'Sprache') + ')');
      if (p && p.catch) p.catch(function (e) { tlog('stiller Ton abgelehnt: ' + (e && e.name)); });
    } catch (e) { tlog('stiller Ton: ' + e); }
  }
  /* Erster Fingertipp entsperrt den Ton – auch für Sätze, die später automatisch (ohne Tipp) gesprochen werden */
  (function () {
    var done = false, h = function () { if (done) return; done = true; audioPlayback(); iosUnlock('erster Tipp'); ['pointerdown', 'touchend', 'keydown'].forEach(function (ev) { document.removeEventListener(ev, h, true); }); };
    ['pointerdown', 'touchend', 'keydown'].forEach(function (ev) { document.addEventListener(ev, h, true); });
    audioPlayback();
  })();
  /* Ton-Test mit Diagnose (Ich → Stimme): zeigt, was der Browser meldet – für Fehlersuche per Bildschirmfoto */
  function ttsDiag() {
    var vs = []; try { vs = speechSynthesis.getVoices(); } catch (e) {}
    var pl = vs.filter(function (v) { return /^pl/i.test(v.lang); });
    return ['App ' + APP_VER + ' · ' + (isApple() ? 'Apple' : 'kein Apple') + (isStandalone() ? ' · als App installiert' : ' · im Browser'),
      navigator.userAgent.replace(/\s*\(KHTML, like Gecko\)/, '').slice(0, 140),
      'Stimmen gesamt: ' + vs.length + ' · polnisch: ' + pl.length,
      pl.map(function (v) { return '  - ' + v.name + ' [' + v.lang + (v.localService ? ', lokal' : ', online') + (v['default'] ? ', Standard' : '') + ']'; }).join('\n') || '  (keine polnische Stimme)',
      'gewählt: ' + (voice ? voice.name : '(keine feste Stimme)') + (S.voice ? ' · eingestellt: ' + S.voice : ''),
      'Audio-Sitzung: ' + (navigator.audioSession ? navigator.audioSession.type + ' / ' + navigator.audioSession.state : '(nicht vorhanden)'),
      'Status: speaking=' + speechSynthesis.speaking + ' pending=' + speechSynthesis.pending + ' paused=' + speechSynthesis.paused,
      '--- Ablauf ---'].concat(ttsLog).join('\n');
  }

  /* ---------- Icons ---------- */
  var I = {
    map: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14M15 6v14"/></svg>',
    dumb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 9v6M7 7v10M17 7v10M20 9v6M7 12h10"/></svg>',
    book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5z"/><path d="M4 19a2 2 0 0 1 2-2h13"/></svg>',
    user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>',
    spk: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/></svg>',
    snail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 18h13a5 5 0 1 0-5-5 2.5 2.5 0 1 0 2.5-2.5"/><path d="M16 18l3-6M19 12l1-3M19 12l-2-2"/></svg>',
    mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
    flag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M5 21V4"/><path d="M5 4h13v5H5"/><path d="M5 9h13v5H5" fill="currentColor" fill-opacity=".35"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>'
  };
  function blaze(tr) { return '<span class="blaze tr-' + tr + '" aria-hidden="true"><i></i><i></i><i></i></span>'; }
  function krasnalSvg() {
    return '<svg viewBox="0 0 56 64" aria-hidden="true"><path d="M28 2 14 26h28z" fill="var(--red)"/><circle cx="28" cy="31" r="9" fill="var(--amber)"/><path d="M18 34c2 10 18 10 20 0-3 6-17 6-20 0z" fill="var(--blaze-white)" stroke="var(--map-edge)"/><rect x="17" y="40" width="22" height="16" rx="5" fill="var(--t-green)"/><rect x="18" y="56" width="8" height="6" rx="2" fill="var(--ink)"/><rect x="30" y="56" width="8" height="6" rx="2" fill="var(--ink)"/></svg>';
  }

  /* ---------- Fortschritt buchen ---------- */
  function markActive() { var d = today(); S.active[d] = (S.active[d] || 0) + 1; }
  function addXp(n) { S.xp += n; var wk = C.weekKey(today()); S.weekXp[wk] = (S.weekXp[wk] || 0) + n; }
  /* Wochenlog für den Wochenrückblick (3.0): n = neue Wörter, m = neu sicher, r/w = richtig/falsch */
  function wlog(f, n) { var wk = C.weekKey(today()); S.wlog = S.wlog || {}; var e = S.wlog[wk] = S.wlog[wk] || {}; e[f] = (e[f] || 0) + (n || 1); }
  function grade(id, ok) {
    if (!id) return;
    var before = S.cards[id]; if (!before) wlog('n');
    S.cards[id] = C.srsUpdate(S.cards[id], ok, today());
    wlog(ok ? 'r' : 'w'); if ((!before || before.box < C.MASTERED_BOX) && S.cards[id].box >= C.MASTERED_BOX) wlog('m');
    if (!ok) { S.mistakes = S.mistakes.filter(function (m) { return m !== id; }); S.mistakes.unshift(id); S.mistakes = S.mistakes.slice(0, 60); }
    else if (S.cards[id].box >= 3) S.mistakes = S.mistakes.filter(function (m) { return m !== id; });
  }

  /* ---------- Toast ---------- */
  var toastT;
  function toast(msg) { var el = document.querySelector('.toast'); if (!el) { el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); } el.textContent = msg; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { el.hidden = true; }, 2200); }
  function copy(text) {
    try { navigator.clipboard.writeText(text).then(function () { toast(t('copied')); }, function () { fallbackCopy(text); }); } catch (e) { fallbackCopy(text); }
  }
  function fallbackCopy(text) { var ta = document.getElementById('copy-fallback'); if (ta) { ta.value = text; ta.hidden = false; ta.select(); } }

  /* ---------- Routing ---------- */
  var tab = 'home', view = null;
  function go(name, arg) { var tb = document.getElementById('tour'); if (tb) { tb.remove(); document.querySelectorAll('.tour-hl').forEach(function (e) { e.classList.remove('tour-hl'); }); } view = null; tab = name; polUI = name === 'polacy'; render(arg); window.scrollTo(0, 0); }

  function shell(inner, showNav) {
    /* Projektbeschreibung unter der App: auf Start- und Übersichtsseiten sichtbar, im Spiel ausgeblendet */
    document.body.classList.toggle('in-play', showNav === false && String(inner).indexOf('<section class="ob">') !== 0);
    /* Spielbildschirm: eine noch offene Einführungs-Tour darf nicht über den Antworten liegen bleiben */
    if (showNav === false) { var tb = document.getElementById('tour'); if (tb) { tb.remove(); document.querySelectorAll('.tour-hl').forEach(function (e) { e.classList.remove('tour-hl'); }); } }
    var lv = C.levelFromXp(S.xp);
    var html = '<header class="top"><div class="top-in"><button type="button" class="brand" id="brand" title="' + esc(t('to_start')) + '" aria-label="Polski Szlak – ' + esc(t('to_start')) + '">' + blaze('red') + 'Polski Szlak</button>' +
      '<span class="chip num" title="' + t('level') + '">' + t('level') + ' ' + lv.level + '</span>' +
      '<span class="chip amber num">' + S.xp + ' ' + t('xp') + '</span>' + netChip() + '</div></header><main id="main">' + inner +
      '<footer class="legal-foot small"><a href="impressum.html">' + esc(t('legal')) + '</a> · <a href="datenschutz.html">' + esc(t('privacy')) + '</a></footer></main>';
    if (showNav !== false) {
      html += '<nav class="nav" aria-label="Navigation"><div class="nav-in">' +
        navBtn('home', I.map, t('nav_home')) + navBtn('practice', I.dumb, t('nav_practice')) + navBtn('land', I.flag, t('nav_land')) + navBtn('album', I.book, t('nav_album')) + navBtn('me', I.user, t('nav_me')) +
        '</div></nav>';
    }
    html += '<textarea id="copy-fallback" hidden aria-label="Copy"></textarea>';
    $app.innerHTML = html;
    $app.querySelectorAll('[data-nav]').forEach(function (b) { b.onclick = function () { go(b.getAttribute('data-nav')); }; });
    document.getElementById('brand').onclick = function () { if (G) { stopTimer(); G = null; } go('home'); };
    bindNet();
  }
  /* Kleine Anzeige im Kopf: offline, oder (mit Konto) Stand des Geräte-Abgleichs */
  function netChip() {
    var off = !navigator.onLine, st = off ? 'off' : (A && A.uid ? (syncBusy ? 'busy' : (syncErr ? 'err' : 'ok')) : '');
    if (!st) return '<span id="net" hidden></span>';
    var lab = t(st === 'off' ? 'offline' : 'net_' + st);
    return '<button type="button" id="net" class="chip net ' + st + '" title="' + esc(lab) + '" aria-label="' + esc(lab) + '"><i aria-hidden="true"></i>' + (st === 'off' ? '<span>' + esc(lab) + '</span>' : '') + '</button>';
  }
  function bindNet() { var n = document.getElementById('net'); if (n && n.tagName === 'BUTTON') n.onclick = function () { if (G) return; go('me'); setTimeout(function () { var y = document.getElementById('sync'); if (y) y.scrollIntoView({ block: 'center' }); }, 50); }; }
  function updateNet() { var n = document.getElementById('net'); if (!n) return; var tmp = document.createElement('div'); tmp.innerHTML = netChip(); n.replaceWith(tmp.firstChild); bindNet(); }
  try { window.addEventListener('online', function () { updateNet(); syncSoon(); }); window.addEventListener('offline', updateNet); } catch (e) {}
  function navBtn(k, ic, label) { return '<button data-nav="' + k + '"' + (tab === k ? ' aria-current="page"' : '') + '>' + ic + '<span>' + esc(label) + '</span></button>'; }

  function render(arg) {
    applyTheme();
    var jw = C.weekKey(today()); if (S.jokerWeek !== jw) { S.jokers = { five0: 3, freeze: 3, hint: 3 }; S.jokerWeek = jw; save(); }
    if (!S.onboarded) return renderOnboarding();
    if (tab === 'home') return renderHome();
    if (RAW.cultLazy && (tab === 'land' || tab === 'duel' || tab === 'face')) return needCult(function () { render(arg); });
    if (tab === 'city') return renderCity(arg);
    if (tab === 'practice') return renderPractice();
    if (tab === 'album') return renderAlbum();
    if (tab === 'me') return renderMe();
    if (tab === 'land') return renderLand();
    if (tab === 'mywords') return renderMyWords();
    if (tab === 'lex') return renderLex();
    if (tab === 'duel') return renderDuelSetup();
    if (tab === 'face') return renderFaceSetup();
    if (tab === 'polacy') return RAW.polacy ? renderPolacy() : needPolacy(function () { renderPolacy(); });
    if (tab === 'letter') return renderLetter(arg);
    if (tab === 'read') return renderRead(arg);
    if (tab === 'dialog') return renderDialog(arg);
    if (tab === 'role') return DR ? renderRole() : go('home');
    if (tab === 'cert') return renderCert(arg);
    if (tab === 'exam') return renderExam();
    if (tab === 'write') return RAW.writeLazy ? needWrite(function () { if (tab === 'write') renderWrite(arg); }) : renderWrite(arg);
    if (tab === 'themes') return renderThemes(arg);
    if (tab === 'chat') return renderChat(arg);
    if (tab === 'news') return renderNews();
    if (tab === 'conj') return renderConj();
  }

  /* ---------- Onboarding ---------- */
  function renderOnboarding() {
    if (obSync) {
      shell('<button class="btn ghost" id="ob-back" style="justify-self:start;padding-left:0">← ' + esc(t('back')) + '</button>' + syncBox(), false);
      document.getElementById('ob-back').onclick = function () { obSync = false; renderOnboarding(); };
      bindSync(); return;
    }
    shell('<section class="ob">' +
      '<div class="stack"><span class="eyebrow">Polski Szlak</span><div class="big">' + esc(t('ob_title')) + '</div><p class="muted">' + esc(t('ob_sub')) + '</p></div>' +
      '<div class="stack"><b>' + esc(TX.de.base_lang) + ' / ' + esc(TX.en.base_lang) + '</b><div class="seg" id="ob-base">' +
        segBtn('de', 'Deutsch', S.base === 'de') + segBtn('en', 'English', S.base === 'en') + '</div></div>' +
      '<div class="stack"><b>' + esc(t('ob_why')) + '</b><div class="seg" id="ob-why">' +
        ['travel', 'family', 'work', 'curious'].map(function (k) { return segBtn(k, t('why_' + k), S.why === k); }).join('') + '</div></div>' +
      '<div class="stack"><b>' + esc(t('ob_goal')) + '</b><div class="seg" id="ob-goal">' +
        [2, 3, 4, 5, 7].map(function (n) { return segBtn(String(n), String(n), S.goal === n); }).join('') + '</div><p class="small muted">' + esc(t('pause_ok')) + '</p></div>' +
      '<div class="stack"><b>' + esc(t('ob_diff')) + '</b><div class="seg" id="ob-diff">' + ['easy', 'medium', 'hard'].map(function (k) { return segBtn(k, t('diff_' + k), S.diff === k); }).join('') + '</div><p class="small muted">' + esc(t('diff_' + S.diff + '_d')) + '</p></div>' +
      '<div class="stack"><b>' + esc(t('ob_inp')) + '</b><div class="seg" id="ob-inp">' + ['write', 'speak', 'tap'].map(function (k) { return segBtn(k, t('inp_' + k), S.input === k); }).join('') + '</div><p class="small muted">' + esc(t('inp_' + S.input + '_d')) + ' ' + esc(t('ob_inp_d')) + '</p></div>' +
      '<div class="stack"><b>' + esc(t('g_title')) + '</b><div class="seg" id="ob-g">' + segBtn('m', t('g_m'), S.gender === 'm') + segBtn('f', t('g_f'), S.gender === 'f') + '</div><p class="small muted">' + esc(t('g_d')) + '</p></div>' +
      (S.diff !== 'easy' ? '<p class="small note-box">' + esc(t('ob_diff_note')) + '</p>' : '') +
      '<button class="btn ' + (S.diff === 'easy' ? 'primary' : '') + ' block" id="ob-go">' + esc(t('ob_go')) + '</button><button class="btn ' + (S.diff !== 'easy' ? 'primary' : '') + ' block" id="ob-place">' + esc(t('ob_place')) + '</button><button class="btn ghost block" id="ob-sync">' + esc(t('sync_ob')) + '</button></section>', false);
    document.getElementById('ob-sync').onclick = function () { obSync = true; renderOnboarding(); };
    bindSeg('ob-base', function (v) { S.base = v; renderOnboarding(); });
    bindSeg('ob-why', function (v) { S.why = v; renderOnboarding(); });
    bindSeg('ob-goal', function (v) { S.goal = +v; renderOnboarding(); });
    bindSeg('ob-diff', function (v) { S.diff = v; renderOnboarding(); });
    bindSeg('ob-inp', function (v) { S.input = v; renderOnboarding(); });
    bindSeg('ob-g', function (v) { S.gender = v; loadData(); renderOnboarding(); });
    document.getElementById('ob-place').onclick = function () { S.seenVer = APP_VER; S.onboarded = true; S.seenWeek = C.weekKey(today()); save(); tab = 'home'; startMode('placement'); };
    document.getElementById('ob-go').onclick = function () { S.seenVer = APP_VER; S.onboarded = true; S.seenWeek = C.weekKey(today()); save(); go('city', 0); };
  }
  function segBtn(v, label, on) { return '<button type="button" data-v="' + esc(v) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(label) + '</button>'; }
  function bindSeg(id, fn) { document.querySelectorAll('#' + id + ' button').forEach(function (b) { b.onclick = function () { fn(b.getAttribute('data-v')); }; }); }

  /* ---------- Karte ---------- */
  function proj(lon, lat) { return C.proj(lon, lat); } /* PATCH003 */
  function mapSvg() {
    var pts = D.outline.map(function (p) { var q = proj(p[0], p[1]); return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' ');
    var idx = szlakUnits(mapR()), route = idx.map(function (i) { return proj(U[i].lon, U[i].lat); });
    var routeAll = route.map(function (q) { return q.join(','); }).join(' ');
    var doneN = idx.filter(function (i) { return i <= S.unlocked; }).length;
    var routeDone = route.slice(0, doneN).map(function (q) { return q.join(','); }).join(' ');
    var nodes = idx.map(function (i, k) {
      var u = U[i], q = route[k], cls = 'node ' + (S.boss[u.id] ? 'done' : (isOpen(i) ? 'open' : 'locked')) + (i === nextUnit() && !S.boss[u.id] ? ' next' : '');
      var lx = q[0] + 16, anchor = 'start';
      if (q[0] > 520 || u.id === 'kat' || u.id === 'tar' || u.id === 'kaz' || u.id === 'wie') { lx = q[0] - 16; anchor = 'end'; }
      return '<g class="' + cls + '" data-city="' + i + '" role="button" tabindex="0" aria-label="' + esc(u.city) + '">' +
        '<circle class="halo" cx="' + q[0] + '" cy="' + q[1] + '" r="24" fill="transparent"/>' +
        '<circle class="dot" cx="' + q[0] + '" cy="' + q[1] + '" r="10"/>' +
        '<text x="' + lx + '" y="' + (q[1] + 7) + '" text-anchor="' + anchor + '">' + esc(u.city) + '</text></g>';
    }).join('');
    return '<svg class="map" viewBox="-10 0 680 650" role="img" aria-label="' + esc(t('all_cities')) + '"><polygon class="land" points="' + pts + '"/>' +
      '<polyline class="route" points="' + routeAll + '"/>' + (doneN > 1 ? '<polyline class="route-done" points="' + routeDone + '"/>' : '') + nodes + '</svg>';
  }

  var mapSel = null;
  var LV = { 1: 'A1', 2: 'A2', 3: 'B1' };
  function mapR() { var r = mapSel || szlakOf(nextUnit()); return szlakUnits(r).length ? r : 1; }
  function mapSeg() {
    var rs = [1, 2, 3].filter(function (r) { return szlakUnits(r).length; });
    return rs.length > 1 ? '<div class="seg map-seg" id="map-r">' + rs.map(function (r) { return segBtn(String(r), 'Szlak ' + r + ' · ' + LV[r], mapR() === r); }).join('') + '</div>' : '';
  }
  function weekRing() {
    var wk = C.weekKey(today()), n = C.daysInWeek(S.active, wk), g = S.goal, r = 38, cx = 46, cy = 46, segs = '';
    for (var i = 0; i < g; i++) {
      var a0 = (i / g) * Math.PI * 2 - Math.PI / 2 + 0.06, a1 = ((i + 1) / g) * Math.PI * 2 - Math.PI / 2 - 0.06;
      var x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0), x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
      var large = (a1 - a0) > Math.PI ? 1 : 0;
      segs += '<path d="M' + x0.toFixed(1) + ' ' + y0.toFixed(1) + ' A' + r + ' ' + r + ' 0 ' + large + ' 1 ' + x1.toFixed(1) + ' ' + y1.toFixed(1) + '" fill="none" stroke-width="9" stroke-linecap="round" stroke="' + (i < n ? 'var(--red)' : 'var(--line)') + '"/>';
    }
    return '<svg class="ring" viewBox="0 0 92 92" role="img" aria-label="' + n + ' ' + t('of') + ' ' + g + '">' + segs +
      '<text x="46" y="52" text-anchor="middle" font-size="22">' + Math.min(n, 99) + '/' + g + '</text></svg>';
  }

  function renderHome() {
    var d = today(), wk = C.weekKey(d), nUnit = nextUnit(), u = U[nUnit];
    var due = dueList().length, ws = C.weekStreak(S.active, S.goal, d);
    var banner = '', gap = C.daysSince(S.active, d), step = cityStep(nUnit);
    if (gap >= 7 && S.welcomeDay !== d && Object.keys(S.cards).length) {
      banner = '<section class="card stack pop welcome" id="wb"><b class="big">' + esc(t('wb_title')) + '</b><p>' + esc(t('wb_d')) + '</p>' +
        '<div class="row"><button class="btn primary" id="wb-go">' + esc(t('wb_go')) + '</button><button class="btn ghost" id="wb-later">' + esc(t('wb_later')) + '</button></div></section>';
      S.welcomeDay = d; S.seenWeek = wk; save();
    } else if (S.seenWeek && S.seenWeek !== wk) {
      var lastN = C.daysInWeek(S.active, C.prevWeek(wk));
      banner = '<div class="banner pop"><strong>' + esc(t('fresh')) + '</strong><span>' + esc(lastN >= S.goal ? t('fresh_ok') : t('fresh_d').replace('{a}', lastN).replace('{g}', S.goal)) + '</span></div>';
      S.seenWeek = wk; save();
    }
    var wr = newsBox() + weekReviewBox(wk);
    /* 3.5: Stadt ist für heute gefestigt → sinnvolle Alternativen, die alle zählen */
    var riX = routeIdx(), pre = riX[riX.indexOf(nUnit) + 1], preOk = step === 'wait' && pre != null && wordsOf(pre).some(function (x) { return !S.cards[x.id]; });
    var alt = step === 'wait' ? (due ? 'review' : preOk ? 'pre' : null) : null;
    var lastXp = S.weekXp[C.prevWeek(wk)] || 0, thisXp = S.weekXp[wk] || 0, mx = Math.max(lastXp, thisXp, 1);
    var html = banner + wr +
      '<section class="card hero"><div class="hero-top">' + weekRing() + '<div class="stack" style="gap:4px;min-width:0"><span class="eyebrow">' + esc(t('week')) + '</span>' +
      '<b class="num">' + ws + ' ' + esc(t('wk_streak')) + '</b><span class="small muted num">' + C.totalDays(S.active) + ' ' + esc(t('total_days')) + ' · ' + masteredCount() + ' ' + esc(t('mastered')) + '</span>' + weekSureLine(wk) + '</div></div>' +
      (alt ? '<button class="btn primary block" id="cta">' + (alt === 'review' ? esc(t('more_review')) + ' · ' + due : blaze(U[pre].trail) + esc(t('more_pre').replace('{c}', U[pre].city))) + '</button><p class="small muted">' + esc(t('more_wait').replace('{c}', u.city)) + '</p>'
        : '<button class="btn primary block" id="cta">' + blaze(u.trail) + esc(t('continue')) + ': ' + esc(u.city) + (step ? ' · ' + esc(t(step)) : '') + '</button>') +
      (step ? '<div class="row small" style="justify-content:space-between"><span class="muted">' + (alt ? '' : esc(t('next_up')) + ': ' + esc(t('step_' + step))) + '</span><button class="btn ghost small" id="cta-city" style="min-height:36px;padding:4px 0">' + esc(t('view_city')) + ' →</button></div>' : '') + '</section>' +
      dayBox() + szlakCelebrate() +
      (step === 'wait' ? moreBox(nUnit, pre, preOk, due, alt) : '') +
      storyCard() +
      '<section class="map-wrap card" style="padding:8px">' + mapSeg() + mapSvg() + '</section>' +
      '<section class="tiles">' + tileBtn('themes', t('themes'), t('themes_d')) +
        tileBtn('review', t('review'), t('review_d'), due ? '<span class="badge num">' + due + ' ' + esc(t('due')) + '</span>' : '') +
        tileBtn('daily', t('daily'), t('daily_d'), S.daily[d] ? '<span class="badge good num">' + S.daily[d].score + '/10</span>' : '') +
      '</section>' +
      '<section class="card stack"><span class="eyebrow">' + esc(t('vs_last')) + '</span>' +
        '<div class="row small"><span style="width:110px">' + esc(t('this_w')) + '</span><div class="bar" style="flex:1"><i style="width:' + (thisXp / mx * 100) + '%"></i></div><b class="num">' + thisXp + '</b></div>' +
        '<div class="row small"><span style="width:110px">' + esc(t('last_w')) + '</span><div class="bar muted" style="flex:1"><i style="width:' + (lastXp / mx * 100) + '%"></i></div><b class="num">' + lastXp + '</b></div>' +
      '</section>';
    shell(html);
    document.getElementById('cta').onclick = function () { if (alt === 'review') startMode('review'); else if (alt === 'pre') startMode('learn', pre); else if (step && isOpen(nUnit)) startMode(step, nUnit); else go('city', nUnit); };
    document.querySelectorAll('[data-more]').forEach(function (b) { b.onclick = function () { var m = b.getAttribute('data-more'), i = b.getAttribute('data-ui'); startMode(m, i == null ? undefined : +i); }; });
    document.querySelectorAll('[data-cert]').forEach(function (b) { b.onclick = function () { go('cert', +b.getAttribute('data-cert')); }; });
    document.querySelectorAll('[data-city-go]').forEach(function (b) { b.onclick = function () { go('city', +b.getAttribute('data-city-go')); }; });
    var szx = document.getElementById('szc-x'); if (szx) szx.onclick = function () { S.szSeen[+szx.getAttribute('data-r')].hide = true; save(); renderHome(); };
    var sze = document.getElementById('szc-exam'); if (sze) sze.onclick = function () { go('exam'); };
    var cc = document.getElementById('cta-city'); if (cc) cc.onclick = function () { go('city', nUnit); };
    var lo = document.getElementById('letter-open'); if (lo) lo.onclick = function () { go('letter', lo.getAttribute('data-story')); };
    var bo = document.getElementById('book-open'); if (bo) bo.onclick = function () { startMode('read', +bo.getAttribute('data-ui')); window.scrollTo(0, 0); };
    var eo = document.getElementById('exam-open'); if (eo) eo.onclick = function () { go('exam'); };
    bindSeg('map-r', function (v) { mapSel = +v; renderHome(); });
    var lold = document.getElementById('letter-old'); if (lold) lold.onclick = function () { go('letter', 'letter'); };
    var wg = document.getElementById('wb-go'); if (wg) wg.onclick = function () { startMode('welcome'); };
    var nwx = document.getElementById('nw-x'); if (nwx) nwx.onclick = function () { S.seenVer = APP_VER; save(); var e = document.getElementById('nw'); if (e) e.remove(); };
    var nwa = document.getElementById('nw-all'); if (nwa) nwa.onclick = function () { S.seenVer = APP_VER; save(); go('news'); };
    var wrx = document.getElementById('wr-x'); if (wrx) wrx.onclick = function () { S.wrSeen = wk; save(); var e = document.getElementById('wr'); if (e) e.remove(); };
    var wrg = document.getElementById('wr-go'); if (wrg) wrg.onclick = function () { S.wrSeen = wk; save(); startMode('wr3'); };
    var wl = document.getElementById('wb-later'); if (wl) wl.onclick = function () { var w = document.getElementById('wb'); if (w) w.remove(); };
    bindTiles();
    if (!S.tour && !banner) setTimeout(function () { if (tab === 'home' && !view && !G) startTour(); }, 400);
    document.querySelectorAll('[data-city]').forEach(function (g) {
      var open = function () { go('city', +g.getAttribute('data-city')); };
      g.onclick = open; g.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } };
    });
  }
  /* Gewichtete Zufallsauswahl ohne Zurücklegen (Efraimidis-Spirakis): höheres Gewicht = öfter dabei, Reihenfolge zufällig */
  function pickWeighted(list, k, wfn) {
    return C.shuffle(list.map(function (x) { return { x: x, k: Math.log(R() || 1e-9) / Math.max(0.01, wfn(x)) }; }).sort(function (a, b) { return b.k - a.k; }).slice(0, k).map(function (o) { return o.x; }), R);
  }
  /* 3.5 Wie werden Wörter „sicher“? Stand der Stadt, heute fällige Wörter, nächster Termin */
  function sureBox(ui, list) {
    var d = today(), sure = 0, build = 0, none = 0, dueN = 0, nextD = null;
    list.forEach(function (x) { var c = S.cards[x.id]; if (!c) { none++; return; } if (c.box >= C.MASTERED_BOX) sure++; else build++; if (C.isDue(c, d)) dueN++; else if (c.box < C.MASTERED_BOX && (!nextD || c.due < nextD)) nextD = c.due; });
    if (!sure && !build) return '';
    var when = nextD ? (nextD === C.addDays(d, 1) ? t('sure_tomorrow') : new Date(nextD + 'T12:00:00').toLocaleDateString(S.base === 'en' ? 'en-GB' : 'de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' })) : '';
    return '<section class="card stack"><span class="eyebrow">' + esc(t('sure_title')) + '</span>' +
      '<div class="row small num" style="flex-wrap:wrap;gap:6px"><span class="badge good">' + sure + ' ' + esc(t('sure_ok')) + '</span><span class="badge">' + build + ' ' + esc(t('sure_build')) + '</span>' + (none ? '<span class="badge">' + none + ' ' + esc(t('sure_new')) + '</span>' : '') + '</div>' +
      (dueN ? '<button class="btn primary" data-mode="due" style="justify-self:start">' + esc(t('due_city')) + ' · ' + dueN + '</button>' : (when && build ? '<p class="small">' + esc(t('sure_next').replace('{d}', when)) + '</p>' : '')) +
      '<p class="small muted">' + esc(t('sure_d')) + '</p></section>';
  }
  /* 3.6.4 Wochen-Hinweis: wie viele Wörter sind diese Woche neu „sicher“ geworden (Wochenlog m) */
  function weekSureLine(wk) {
    var m = ((S.wlog || {})[wk] || {}).m || 0, lm = ((S.wlog || {})[C.prevWeek(wk)] || {}).m || 0;
    if (!Object.keys(S.cards).length) return '';
    return '<span class="small week-sure' + (m ? ' good-t' : ' muted') + '">' + esc(m ? t('ws_line').replace('{n}', m) + (lm ? ' · ' + t('ws_last').replace('{n}', lm) : '') : t('ws_none')) + '</span>';
  }
  /* 3.9 Tagesrunde auf der Startseite: Serie in Tagen, ein Pausentag pro Woche */
  function dayBox() {
    if (!Object.keys(S.cards).length) return '';
    var d = today(), n = C.streakNow(S.streak, d), done = S.streak && S.streak.last === d;
    return '<section class="card row day-box' + (done ? ' done' : '') + '" style="align-items:center;flex-wrap:nowrap"><span class="day-flame" aria-hidden="true">' + (n ? '🔥' : '✨') + '</span>' +
      '<div class="stack grow" style="gap:2px"><b>' + esc(done ? t('dr_done') : t('dr_title')) + '</b><span class="small muted">' + esc(n ? t('dr_streak').replace('{n}', n) : t('dr_start')) + '</span></div>' +
      (done ? '<span class="badge good">✓</span>' : '<button class="btn primary" data-more="dayround">' + esc(t('dr_go')) + '</button>') + '</section>';
  }
  /* 3.8 Abschluss eines Szlak: Feier, Urkunde, Ausblick, Wiederholungs-Check */
  function szlakDone(r) { var us = szlakUnits(r); return us.length > 0 && us.every(function (i) { return S.boss[U[i].id] || S.skipped[U[i].id]; }); }
  function szlakCelebrate() {
    for (var r = 3; r >= 1; r--) {
      if (!szlakDone(r)) continue;
      S.szSeen = S.szSeen || {}; if (S.szSeen[r] && S.szSeen[r].hide) return '';
      if (!S.szSeen[r]) { S.szSeen[r] = { d: today() }; save(); }
      var nx = szlakUnits(r + 1)[0];
      return '<section class="card stack pop sz-done" id="szc"><div class="row" style="justify-content:space-between"><span class="eyebrow">🎉 ' + esc(t('sz_done').replace('{r}', r)) + '</span><button class="icon-btn" id="szc-x" data-r="' + r + '" aria-label="' + esc(t('wr_close')) + '">' + I.x + '</button></div>' +
        '<p>' + esc(t('sz_out_' + r)) + '</p><div class="row" style="flex-wrap:wrap"><button class="btn primary" data-cert="' + r + '">📜 ' + esc(t('sz_cert')) + '</button><button class="btn" data-more="szcheck" data-ui="' + r + '">' + esc(t('sz_check')) + (S.szCheck && S.szCheck[r] ? ' · ' + S.szCheck[r] + ' %' : ' · 20') + '</button>' +
        (nx != null ? '<button class="btn ghost" data-city-go="' + nx + '">' + esc(t('continue')) + ': ' + esc(U[nx].city) + ' →</button>' : '<button class="btn ghost" id="szc-exam">🎓 ' + esc(t('ex_start_btn')) + ' →</button>') + '</div></section>';
    }
    return '';
  }
  /* 3.9 Urkunde als Bild (1080×1350, passt für Messenger und Instagram) – gezeichnet im Browser, nichts geht an einen Server */
  function certPng(r, us, learned, sure, ds) {
    return new Promise(function (res, rej) {
      try {
        var W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H; var x = cv.getContext('2d');
        var font = function (w, sz) { return w + ' ' + sz + 'px "Bricolage Grotesque", "Atkinson Hyperlegible", system-ui, sans-serif'; };
        x.fillStyle = '#faf7f2'; x.fillRect(0, 0, W, H);
        x.strokeStyle = '#c4122f'; x.lineWidth = 10; x.strokeRect(40, 40, W - 80, H - 80); x.lineWidth = 3; x.strokeRect(62, 62, W - 124, H - 124);
        x.fillStyle = '#ffffff'; x.fillRect(64, 64, W - 128, 70); x.fillStyle = '#c4122f'; x.fillRect(64, 134, W - 128, 70);
        x.textAlign = 'center'; x.fillStyle = '#546572'; x.font = font('700', 34); x.fillText('POLSKI SZLAK · CERTYFIKAT', W / 2, 300);
        x.fillStyle = '#14212b'; x.font = font('800', 92); x.fillText(t('sz_cert_h').replace('{r}', r), W / 2, 430);
        x.fillStyle = '#c4122f'; x.font = font('700', 44); x.fillText({ 1: 'A1', 2: 'A2', 3: 'B1' }[r] + ' · ' + U[us[0]].city + ' → ' + U[us[us.length - 1]].city, W / 2, 510);
        x.fillStyle = '#14212b'; x.font = font('800', 84); x.fillText(S.name || t('sz_cert_you'), W / 2, 680);
        x.fillStyle = '#33424d'; x.font = font('400', 36);
        var words = t('sz_cert_d').replace('{n}', us.length).split(' '), line = '', y = 760;
        words.forEach(function (w) { var tl = line ? line + ' ' + w : w; if (x.measureText(tl).width > W - 260) { x.fillText(line, W / 2, y); y += 50; line = w; } else line = tl; }); if (line) x.fillText(line, W / 2, y);
        var st = [[us.length, t('bk_cities')], [learned, t('bk_words')], [sure, t('sure_ok')]];
        st.forEach(function (v, i) { var cx = W / 2 + (i - 1) * 290; x.strokeStyle = '#d3dce2'; x.lineWidth = 3; x.strokeRect(cx - 125, 960, 250, 170); x.fillStyle = '#14212b'; x.font = font('800', 72); x.fillText(String(v[0]), cx, 1055); x.fillStyle = '#546572'; x.font = font('400', 30); x.fillText(v[1], cx, 1105); });
        x.fillStyle = '#546572'; x.font = font('400', 32); x.fillText(ds + ' · polski.arndt-software.de', W / 2, 1220);
        cv.toBlob(function (b) { if (b) res(b); else rej(new Error('png')); }, 'image/png');
      } catch (e) { rej(e); }
    });
  }
  function renderCert(r) {
    r = +r || 1; var us = szlakUnits(r), ws = []; us.forEach(function (i) { ws = ws.concat(wordsOf(i)); });
    var learned = ws.filter(function (x) { return S.cards[x.id]; }).length, sure = masteredCount(ws), d = (S.szSeen && S.szSeen[r] && S.szSeen[r].d) || today();
    var loc = S.base === 'en' ? 'en-GB' : 'de-DE', ds = new Date(d + 'T12:00:00').toLocaleDateString(loc, { day: 'numeric', month: 'long', year: 'numeric' });
    var html = '<button class="btn ghost no-print" id="back" style="justify-self:start;padding-left:0">← ' + esc(t('home')) + '</button>' +
      '<article class="card cert"><div class="cert-in"><span class="eyebrow">Polski Szlak · Certyfikat</span><h1>' + esc(t('sz_cert_h').replace('{r}', r)) + '</h1>' +
      '<p class="cert-lv">' + esc({ 1: 'A1', 2: 'A2', 3: 'B1' }[r] + ' · ' + U[us[0]].city + ' → ' + U[us[us.length - 1]].city) + '</p>' +
      '<p class="cert-name">' + esc(S.name || t('sz_cert_you')) + '</p><p>' + esc(t('sz_cert_d').replace('{n}', us.length)) + '</p>' +
      '<div class="stats3"><div class="stat"><b class="num">' + us.length + '</b><span class="small muted">' + esc(t('bk_cities')) + '</span></div><div class="stat"><b class="num">' + learned + '</b><span class="small muted">' + esc(t('bk_words')) + '</span></div><div class="stat"><b class="num">' + sure + '</b><span class="small muted">' + esc(t('sure_ok')) + '</span></div></div>' +
      '<p class="small muted">' + esc(ds) + '</p><div class="cert-blaze" aria-hidden="true">' + blaze('red') + blaze('blue') + blaze('green') + '</div></div></article>' +
      '<label class="fld no-print">' + esc(t('sz_name')) + '<input type="text" id="cert-name" maxlength="24" autocomplete="name" value="' + esc(S.name || '') + '"></label>' +
      '<div class="row no-print"><button class="btn primary" id="cert-share">📤 ' + esc(t('sz_share')) + '</button><button class="btn" id="cert-print">🖨 ' + esc(t('sz_print')) + '</button><button class="btn" data-more="szcheck" data-ui="' + r + '">' + esc(t('sz_check')) + '</button></div><p class="small muted no-print">' + esc(t('sz_cert_note')) + '</p>';
    shell(html);
    document.getElementById('back').onclick = function () { go('home'); };
    document.getElementById('cert-print').onclick = function () { try { window.print(); } catch (e) {} };
    document.getElementById('cert-name').onchange = function () { S.name = C.duelName(this.value); save(); renderCert(r); };
    document.getElementById('cert-share').onclick = function () {
      certPng(r, us, learned, sure, ds).then(function (blob) {
        var name = 'polski-szlak-szlak-' + r + '.png', file = null;
        try { file = new File([blob], name, { type: 'image/png' }); } catch (e) {}
        if (file && navigator.canShare && navigator.canShare({ files: [file] })) return navigator.share({ files: [file], text: t('sz_share_txt').replace('{r}', r) + ' ' + SITE }).catch(function () {});
        var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000); toast(t('sz_saved'));
      }, function () { toast(t('sz_share_fail')); });
    };
    document.querySelectorAll('[data-more]').forEach(function (b) { b.onclick = function () { startMode(b.getAttribute('data-more'), +b.getAttribute('data-ui')); }; });
  }
  /* 3.5 „Mehr für heute“: wenn die aktuelle Stadt erst morgen weitergeht */
  function moreBox(cu, pre, preOk, due, alt) {
    var b = function (mode, ui, label) { return '<button class="btn" data-more="' + mode + '"' + (ui != null ? ' data-ui="' + ui + '"' : '') + ' style="justify-self:start">' + label + '</button>'; };
    var u = U[cu], items = [];
    if (due && alt !== 'review') items.push(b('review', null, esc(t('more_review')) + ' · ' + due));
    if (preOk && alt !== 'pre') items.push(b('learn', pre, esc(t('more_pre').replace('{c}', U[pre].city))));
    if (u.read && !(S.read && S.read[u.id] != null)) items.push(b('read', cu, '📖 ' + esc(t('rd_tile'))));
    if ((u.listen || u.dl) && !(S.dlg && S.dlg[u.id] != null)) items.push(b('dialog', cu, '🎧 ' + esc(t('dl_tile'))));
    if (!(S.scenes && S.scenes[u.id])) items.push(b('scene', cu, esc(t('scene'))));
    items.push(b('chat', cu, '💬 ' + esc(t('chat'))));
    items.push(b('writeall', null, '✍️ ' + esc(t('writeall'))));
    items.push(b('build', cu, esc(t('build'))));
    return '<section class="card stack"><span class="eyebrow">' + esc(t('more_title')) + '</span><p class="small">' + esc(t('more_d')) + '</p><div class="row" style="flex-wrap:wrap">' + items.join('') + '</div></section>';
  }
  /* Wochenrückblick (3.0): in der neuen Woche einmal oben, bis man ihn schließt. Vergleich mit der Woche davor, die 3 kniffligsten Wörter */
  function weekReviewBox(wk) {
    var pw = C.prevWeek(wk), L0 = (S.wlog || {})[pw];
    if (S.wrSeen === wk || !L0 || !((L0.r || 0) + (L0.w || 0) + (L0.n || 0))) return '';
    var L1 = (S.wlog || {})[C.prevWeek(pw)] || {}, days = C.daysInWeek(S.active, pw), pct = (L0.r || 0) + (L0.w || 0) ? Math.round((L0.r || 0) / ((L0.r || 0) + (L0.w || 0)) * 100) : 0;
    var arrow = function (a, b) { return a > b ? ' <span class="good-t" aria-label="' + esc(t('wr_more')) + '">▲</span>' : (a < b ? ' <span class="muted" aria-label="' + esc(t('wr_less')) + '">▼</span>' : ''); };
    var hard = S.mistakes.map(byId).filter(Boolean).slice(0, 3);
    return '<section class="card stack pop wr" id="wr"><div class="row" style="justify-content:space-between"><span class="eyebrow">' + esc(t('wr_title')) + '</span><button class="icon-btn" id="wr-x" aria-label="' + esc(t('wr_close')) + '">' + I.x + '</button></div>' +
      '<div class="stats3"><div class="stat"><b class="num">' + days + '/' + S.goal + '</b><span class="small muted">' + esc(t('wr_days')) + '</span></div><div class="stat"><b class="num">' + (L0.n || 0) + arrow(L0.n || 0, L1.n || 0) + '</b><span class="small muted">' + esc(t('wr_new')) + '</span></div><div class="stat"><b class="num">' + (L0.m || 0) + arrow(L0.m || 0, L1.m || 0) + '</b><span class="small muted">' + esc(t('wr_sure')) + '</span></div></div>' +
      '<p class="small">' + esc((days >= S.goal ? t('wr_goal_ok') : t('wr_goal_no')) + ' ' + t('wr_pct').replace('{p}', pct)) + '</p>' +
      (hard.length ? '<p class="small"><b>' + esc(t('wr_hard')) + ':</b> ' + hard.map(function (x) { return '<span lang="pl">' + esc(x.w[0]) + '</span>'; }).join(' · ') + '</p><button class="btn primary" id="wr-go" style="justify-self:start">' + esc(t('wr_go')) + '</button>' : '') + '</section>';
  }
  /* Was ist neu (3.1.1): nach einem Update einmal auf der Startseite, alle Versionen unter Ich → Was ist neu */
  function newsItems(n) { return (D.news || []).slice(0, n || 99); }
  function newsHtml(x) { return '<div class="stack" style="gap:4px"><b class="num">' + esc(t('news_ver')) + ' ' + esc(x.v) + ' <span class="small muted">· ' + esc(new Date(x.date + 'T12:00').toLocaleDateString(S.base === 'en' ? 'en-GB' : 'de-DE', { day: 'numeric', month: 'long', year: 'numeric' })) + '</span></b><ul class="news-ul">' + (S.base === 'en' ? x.en : x.de).map(function (l) { return '<li class="small">' + esc(l) + '</li>'; }).join('') + '</ul></div>'; }
  function newsBox() {
    var top = newsItems(1)[0]; if (!top || S.seenVer === APP_VER) return '';   /* neue Nutzer: seenVer wird im Onboarding gesetzt */
    return '<section class="card stack pop news" id="nw"><div class="row" style="justify-content:space-between"><span class="eyebrow">✨ ' + esc(t('news_new')) + '</span><button class="icon-btn" id="nw-x" aria-label="' + esc(t('wr_close')) + '">' + I.x + '</button></div>' + newsHtml(top) +
      '<button class="btn ghost" id="nw-all" style="justify-self:start;padding-left:0">' + esc(t('news_all')) + ' →</button></section>';
  }
  function renderNews() {
    shell('<button class="btn ghost" id="back" style="justify-self:start;padding-left:0">← ' + esc(t('back')) + '</button><h1>' + esc(t('news')) + '</h1><section class="card stack">' + newsItems().map(newsHtml).join('<hr class="news-hr">') + '</section>');
    document.getElementById('back').onclick = function () { go('me'); };
    if (S.seenVer !== APP_VER) { S.seenVer = APP_VER; save(); }
  }
  function tileBtn(k, title, desc, extra) { return '<button class="tile" data-mode="' + k + '"><span class="t">' + esc(title) + '</span><span class="d">' + esc(desc) + '</span>' + (extra || '') + '</button>'; }
  function bindTiles(ui) { document.querySelectorAll('[data-mode]').forEach(function (b) { b.onclick = function () { startMode(b.getAttribute('data-mode'), ui); }; }); }

  /* ---------- Stadt ---------- */
  function renderCity(ui) {
    ui = ui == null ? 0 : ui; var u = U[ui], locked = !isOpen(ui);
    var list = wordsOf(ui), m = masteredCount(list);
    var html = '<section class="city-head"><button class="btn ghost" id="back" style="justify-self:start;padding-left:0">← ' + esc(t('home')) + '</button>' +
      '<div class="row">' + (u.pack ? '<span aria-hidden="true">' + esc(u.ico) + '</span><span class="eyebrow">' + esc(t('pack')) + ' · ' + esc(cityName(u)) + '</span>' : blaze(u.trail) + '<span class="eyebrow">Szlak ' + szlakOf(ui) + ' · ' + (szlakUnits(szlakOf(ui)).indexOf(ui) + 1) + ' / ' + szlakUnits(szlakOf(ui)).length + ' · ' + esc(cityName(u)) + '</span>' + (D.reviewed && D.reviewed[u.id] ? '<span class="badge good" title="' + esc(t('rev_d').replace('{n}', D.reviewed[u.id])) + '">✓ ' + esc(t('rev_ok')) + '</span>' : u.beta ? '<span class="badge" title="' + esc(t('beta_d')) + '">Beta</span>' : '')) + '</div>' +
      '<div class="pl">' + esc(u.city) + '</div><h2>' + esc(L(u.title)) + '</h2>' +
      '<div class="row small muted num"><div class="bar" style="flex:1;max-width:240px"><i style="width:' + (m / list.length * 100) + '%"></i></div>' + m + '/' + list.length + ' ' + esc(t('city_progress')) + (S.boss[u.id] ? ' · <span class="badge good">' + esc(t('passed')) + '</span>' : (S.skipped[u.id] ? ' · <span class="badge">' + esc(t('skipped_city')) + '</span>' : '')) + '</div></section>' +
      '<section class="card stack"><span class="eyebrow">' + esc(t('can')) + '</span><p>' + esc(L(u.can)) + '</p></section>';
    if (locked) {
      html += '<section class="card stack"><b>' + esc(t('locked')) + '</b><button class="btn primary" data-mode="boss">' + esc(t('test_out')) + '</button><button class="btn" id="skip-city">' + esc(t('skip_city')) + '</button><p class="small muted">' + esc(t('skip_city_d')) + '</p>' +
        '<button class="btn ghost" id="open-city" style="justify-self:start">' + esc(t('open_city')) + '</button><p class="small muted">' + esc(t('open_city_d')) + '</p></section>';
    } else {
      var nst = cityStep(ui), rp = C.cityRipe(S, u.id, u.words.length, u.off), ready = S.boss[u.id] || (rp.seen >= rp.n && rp.ripe >= rp.need), nx = function (k) { return k === nst ? '<span class="badge next">' + esc(t('next_up')) + '</span>' : ''; };
      if (!S.boss[u.id]) html += '<section class="card stack ripe"><div class="row" style="justify-content:space-between"><span class="eyebrow">' + esc(t('ripe_title')) + '</span><span class="small num">' + rp.ripe + '/' + rp.need + '</span></div>' +
        '<div class="bar"><i style="width:' + Math.min(100, rp.ripe / rp.need * 100) + '%"></i></div><p class="small muted">' + esc(ready ? t('ripe_ok') : rp.seen < rp.n ? t('ripe_learn').replace('{n}', rp.n - rp.seen) : nst === 'wait' ? t('ripe_wait') : t('ripe_d')) + '</p>' +
        /* 3.5.1: Die Karte zeigt immer einen klaren nächsten Schritt (vorher sah sie nur anklickbar aus) */
        (nst === 'ripen' ? '<button class="btn primary" data-mode="ripen" style="justify-self:start">' + esc(t('ripen')) + ' · ' + ripenList(ui).length + '</button>'
          : ready ? '<button class="btn primary" data-mode="boss" style="justify-self:start">' + esc(t('ripe_go_boss')) + ' →</button>'
          : rp.seen < rp.n ? '<button class="btn primary" data-mode="learn" style="justify-self:start">' + esc(t('ripe_go_learn')) + ' →</button>'
          : nst && nst !== 'wait' && nst !== 'boss' ? '<button class="btn primary" data-mode="' + nst + '" style="justify-self:start">' + esc(t(nst)) + ' →</button>'
          : '<button class="btn" id="ripe-home" style="justify-self:start">' + esc(t('ripe_go_more')) + ' →</button>') + '</section>';
      /* 3.9: In einer ganz neuen Stadt (noch kein Wort gelernt) nicht 13 Kacheln auf einmal – erst der eine klare Schritt oben, die übrigen Übungen aufklappbar */
      var fresh0 = !list.some(function (x) { return S.cards[x.id]; }) && !S.boss[u.id] && !(S.scenes && S.scenes[u.id]) && !(S.read && S.read[u.id] != null);
      html += (fresh0 ? '<details class="card more-tiles"><summary class="small" style="cursor:pointer;font-weight:700">' + esc(t('city_all_ex')) + '</summary>' : '') + '<section class="tiles">' +
        tileBtn('learn', t('learn'), t('learn_d'), nx('learn')) + tileBtn('scene', t('scene'), t('scene_d'), S.scenes[u.id] ? '<span class="badge good">✓</span>' : nx('scene')) +
        (u.listen || u.dl ? tileBtn('dialog', '🎧 ' + t('dl_tile'), t('dl_tile_d'), S.dlg && S.dlg[u.id] != null ? '<span class="badge good num">' + S.dlg[u.id] + '%</span>' : '<span class="badge next">🎧</span>') : '') +
        (u.read ? tileBtn('read', t('rd_tile'), t('rd_tile_d'), S.read && S.read[u.id] != null ? '<span class="badge good num">' + S.read[u.id] + '%</span>' : '<span class="badge next">📖</span>') : '') +
        tileBtn('quiz', t('quiz'), t('quiz_d'), nx('quiz')) + tileBtn('listen', t('listen'), t('listen_d')) +
        tileBtn('type', t('type'), t('type_d')) + tileBtn('build', t('build'), t('build_d'), nx('build')) +
        tileBtn('cloze', t('cloze'), t('cloze_d')) + tileBtn('match', t('match'), t('match_d')) +
        tileBtn('speak', t('speak'), t('speak_d')) + tileBtn('chat', t('chat'), t('chat_city_d'), '<span class="badge">Beta</span>') + tileBtn('boss', t('boss'), t('boss_d'), S.boss[u.id] ? '<span class="badge good num">' + S.boss[u.id] + '%</span>' : ready ? nx('boss') : '<span class="badge num">🔒 ' + rp.ripe + '/' + rp.need + '</span>') +
        '</section>';
      if (!S.boss[u.id] && !u.pack && ui < lastRoute()) html += '<button class="btn ghost" id="skip-city" style="justify-self:start">' + esc(t('skip_city')) + ' →</button>';
      if (fresh0) html += '</details>';
      html += missionBox(u);
    }
    html += '<section class="tip"><span class="eyebrow">' + esc(t('tip')) + '</span><p>' + esc(L(u.tip)) + '</p></section>' + radioBox(u) +
      sureBox(ui, list) +
      '<section class="card"><span class="eyebrow">' + esc(t('words')) + '</span><div class="list">' +
      list.map(function (x) {
        var c = S.cards[x.id], b = c ? c.box : 0, dots = '';
        for (var i = 1; i <= C.MASTERED_BOX; i++) dots += '<i class="' + (b >= i ? 'on' : '') + '"></i>';
        return '<div class="li"><button class="icon-btn" data-say="' + esc(x.w[0]) + '" aria-label="' + esc(t('listen_again')) + '">' + I.spk + '</button>' +
          '<div class="grow"><div class="pl-word">' + esc(x.w[0]) + '</div><div class="small muted">' + esc(meaning(x.w)) + '</div></div><span class="box-dots" aria-hidden="true">' + dots + '</span></div>';
      }).join('') + '</div></section>';
    shell(html);
    document.getElementById('back').onclick = function () { if (cityBack) { var th = cityBack; cityBack = null; go('themes', th); } else go('home'); };
    var oc = document.getElementById('open-city'); if (oc) oc.onclick = function () { S.opened = S.opened || {}; S.opened[u.id] = today(); save(); renderCity(ui); };
    document.querySelectorAll('[data-say]').forEach(function (b) { b.onclick = function () { speak(b.getAttribute('data-say')); }; });
    bindTiles(ui);
    var rh = document.getElementById('ripe-home'); if (rh) rh.onclick = function () { go('home'); };
    var bt = !locked && !ready && document.querySelector('.tiles [data-mode="boss"]');
    if (bt) bt.onclick = function () { toast(t('boss_locked').replace('{r}', rp.ripe).replace('{n}', rp.need)); var rs = document.querySelector('.ripe'); if (rs) rs.scrollIntoView({ block: 'center', behavior: 'smooth' }); };
    var sk = document.getElementById('skip-city'); if (sk) sk.onclick = function () { skipCity(ui); };
    var mi = document.getElementById('mis'); if (mi) mi.onclick = function () {
      if (S.missions[u.id]) return;
      S.missions[u.id] = today(); addXp(15); markActive(); save(); toast(t('mission_xp')); confetti(); renderCity(ui);
    };
  }
  /* Mini-Mission (Vorschlag H): freiwillige Aufgabe im echten Leben, eine pro Stadt */
  function missionBox(u) {
    var m = D.missions && D.missions[u.id]; if (!m) return '';
    var done = S.missions && S.missions[u.id];
    return '<section class="card stack mission"><div class="row" style="justify-content:space-between"><span class="eyebrow">' + esc(t('mission')) + '</span>' + (done ? '<span class="badge good">✓ ' + esc(t('mission_ok')) + '</span>' : '') + '</div>' +
      '<p class="lt-pl" lang="pl">' + esc(m.pl) + '</p><p class="small">' + esc(L(m.d)) + '</p>' +
      (done ? '' : '<p class="small muted">' + esc(t('mission_d')) + '</p><button class="btn" id="mis" style="justify-self:start">✓ ' + esc(t('mission_done')) + ' · +15 XP</button>') + '</section>';
  }
  /* Echtes Polnisch hören (Vorschlag I): Radio der Region, externe Seite */
  function extLink(name, url, cls) { return '<a class="' + (cls || 'btn') + '" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(name) + ' <span aria-hidden="true">↗</span><span class="sr-only"> (' + esc(t('ext')) + ')</span></a>'; }
  function radioBox(u) {
    var r = D.listen && D.listen.radio && D.listen.radio[u.id]; if (!r) return '';
    return '<section class="card stack"><span class="eyebrow">' + esc(t('hear')) + '</span><p class="small">' + esc(t('hear_d')) + '</p>' + extLink(r[0], r[1]).replace('class="btn"', 'class="btn" style="justify-self:start"') + '</section>';
  }
  function skipCity(ui) {
    for (var i = 0; i <= ui; i++) if (!S.boss[U[i].id]) S.skipped[U[i].id] = true;
    var lr = lastRoute(); if (ui < lr) S.unlocked = Math.max(S.unlocked, ui + 1);
    save(); toast(t('skipped_toast') + ' ' + U[Math.min(ui + 1, lr)].city); go('city', Math.min(ui + 1, lr));
  }

  /* ---------- Üben ---------- */
  function renderPractice() {
    var due = dueList().length;
    var html = '<h1>' + esc(t('nav_practice')) + '</h1><section class="tiles">' +
      tileBtn('review', t('review'), t('review_d'), due ? '<span class="badge num">' + due + ' ' + esc(t('due')) + '</span>' : '') +
      tileBtn('lex', t('lex'), t('lex_d'), '<span class="badge num">' + allWords().filter(function (x) { return S.cards[x.id]; }).length + '</span>') +
      tileBtn('writeall', '✍️ ' + t('writeall'), t('writeall_d'), '<span class="badge num">' + allWords().filter(function (x) { return S.cards[x.id]; }).length + '</span>') +
      tileBtn('pisanie', '📝 ' + t('pi_title'), t('pi_tile_d'), S.write && Object.keys(S.write).length ? '<span class="badge num">' + Object.keys(S.write).length + '/' + (RAW.writeN || (D.write || []).length) + '</span>' : '') +
      tileBtn('exam', '🎓 ' + t('ex_title'), t('ex_tile_d'), S.exam && S.exam.best ? '<span class="badge ' + (S.exam.passed ? 'good' : '') + ' num">' + S.exam.best + '%</span>' : '') +
      tileBtn('themes', t('themes'), t('themes_d')) + tileBtn('daily', t('daily'), t('daily_d')) + tileBtn('blitz', t('blitz'), t('blitz_d')) + tileBtn('survival', t('survival'), t('survival_d'), S.best.survival ? '<span class="badge num">' + esc(t('best')) + ' ' + S.best.survival + '</span>' : '') + tileBtn('cases', t('cases'), t('cases_d')) + tileBtn('chat', t('chat'), t('chat_d'), '<span class="badge">Beta</span>') + tileBtn('conj', t('conj'), t('conj_d')) + tileBtn('aspect', t('aspect'), t('aspect_d')) + tileBtn('spell', t('spell'), t('spell_d')) +
      tileBtn('sounds', t('sounds'), t('sounds_d')) + tileBtn('prices', t('prices'), t('prices_d')) +
      tileBtn('twister', t('twister'), t('twister_d')) + tileBtn('memo_w', t('memo_w'), t('memo_w_d')) + tileBtn('duel', t('duel'), t('duel_d')) + tileBtn('face', t('face'), t('face_d')) +
      tileBtn('mistakes', t('mistakes'), t('mistakes_d'), S.mistakes.length ? '<span class="badge num">' + S.mistakes.length + '</span>' : '') +
      tileBtn('mywords', t('mywords'), t('mywords_d'), S.custom.length ? '<span class="badge num">' + S.custom.length + '</span>' : '') +
      '</section>';
    shell(html); bindTiles();
  }

  /* ---------- Land und Leute ---------- */
  function renderLand() {
    var K = D.culture;
    var html = '<h1>' + esc(t('land')) + '</h1><p class="muted">' + esc(t('land_d')) + '</p>' +
      (RAW.polacy || RAW.polacyLazy ? '<button class="card pol-entry" data-mode="polacy" lang="pl"><span class="pol-flag" aria-hidden="true"></span><span class="stack" style="gap:2px;text-align:left"><b>' + esc(t('pol')) + '</b><span class="small muted">' + esc(t('pol_d')) + '</span>' +
        (S.plv != null ? '<span class="small"><b>' + esc(t('pol_lv')) + ':</b> ' + esc(t('pol_lv' + S.plv)) + '</span>' : '') + '</span></button>' : '') +
      '<section class="tiles">' + tileBtn('whoami', t('whoami'), t('whoami_d')) + tileBtn('tf', t('tf'), t('tf_d')) + tileBtn('timeline', t('timeline'), t('timeline_d')) +
      tileBtn('pin', t('pin'), t('pin_d')) + tileBtn('hl', t('hl'), t('hl_d')) + tileBtn('literki', t('literki'), t('literki_d')) +
      tileBtn('memo_p', t('memo_p'), t('memo_p_d')) + tileBtn('memo_y', t('memo_y'), t('memo_y_d')) + '</section>' +
      '<section class="card"><span class="eyebrow">' + esc(t('facts')) + '</span><div class="list">' +
      K.facts.map(function (f) { return '<div class="li"><span class="grow muted small">' + esc(S.base === 'en' ? f[1] : f[0]) + '</span><b class="num" style="text-align:right">' + esc(f[2]) + '</b></div>'; }).join('') + '</div></section>' +
      (D.listen && D.listen.learn ? '<section class="card stack" id="hear-more"><span class="eyebrow">' + esc(t('hear_more')) + '</span><p class="small muted">' + esc(t('hear_more_d')) + '</p><div class="list">' +
        D.listen.learn.map(function (x) { return '<div class="li"><div class="grow">' + extLink(x[0], x[1], 'ext') + '<div class="small muted">' + esc(S.base === 'en' ? x[3] : x[2]) + '</div></div></div>'; }).join('') + '</div></section>' : '');
    shell(html); bindTiles();
  }

  /* ---------- Album ---------- */
  function renderAlbum() {
    var html = '<h1>' + esc(t('nav_album')) + '</h1><section class="stack"><h2>' + esc(t('postcards')) + ' <span class="muted num">' + routeIdx().filter(function (i) { return S.boss[U[i].id]; }).length + '/' + routeIdx().length + '</span></h2><div class="grid2">' +
      routeIdx().map(function (i) {
        var u = U[i], got = !!S.boss[u.id];
        return '<article class="postcard tr-' + u.trail + (got ? '' : ' locked') + '"><div class="pc-top"><div class="row" style="justify-content:space-between;align-items:start"><div><div class="pl">' + esc(u.city) + '</div><div class="small muted">' + esc(L(u.title)) + '</div></div><div class="stamp">' + (got ? 'PL' : (i + 1)) + '</div></div></div>' +
          '<div class="pc-bot">' + (got ? esc(L(u.fact)) : '<span class="muted">' + esc(t('locked')) + '</span>') + '</div></article>';
      }).join('') + '</div></section>' +
      '<section class="stack"><h2>' + esc(t('krasnale')) + ' <span class="muted num">' + S.krasnale.length + '/' + D.krasnale.length + '</span></h2><p class="small muted">' + esc(t('krasnal_hint')) + '</p><div class="grid3">' +
      D.krasnale.map(function (k, i) {
        var got = S.krasnale.indexOf(i) >= 0;
        return '<div class="card krasnal' + (got ? '' : ' locked') + '">' + krasnalSvg() + '<b class="small">' + (got ? esc(k[0]) : '?') + '</b>' + (got ? '<span class="small muted">' + esc(k[1]) + ' = ' + esc(S.base === 'en' ? k[3] : k[2]) + '</span>' : '') + '</div>';
      }).join('') + '</div></section>';
    shell(html);
  }

  /* ---------- Ich / Einstellungen ---------- */
  /* ---------- Der Brief (Rahmengeschichte) ---------- */
  function storyOf(w) { return w === 'diary' ? D.diary : D.letter; }
  function letterLines(w) { var s = storyOf(w); return (s && s.lines) || []; }
  function seenKey(w) { return w === 'diary' ? 'diarySeen' : 'letterSeen'; }
  /* Startseite: der Brief (Szlak 1), ab Szlak 2 Anias Postkarten */
  function storyCard() { var r2 = szlakUnits(2), r3 = szlakUnits(3); if (D.book && r3.length && S.unlocked >= r3[0]) return bookCard(); return letterCard(D.diary && r2.length && S.unlocked >= r2[0] ? 'diary' : 'letter'); }
  /* 3.3 Szlak 3: Anias Buch „Klucz z Wieliczki“ – ein Kapitel pro Stadt (Lesetext + Verständnisfragen) */
  function bookCard() {
    var r3 = szlakUnits(3), rd = S.read || {}, n = r3.filter(function (i) { return rd[U[i].id] != null; }).length;
    var nx = r3.filter(function (i) { return isOpen(i) && rd[U[i].id] == null; })[0];
    return '<section class="card stack letter-card"><div class="row" style="justify-content:space-between"><span class="eyebrow">📖 ' + esc(D.book.title) + '</span>' +
      (nx != null ? '<span class="badge next">' + esc(t('rd_new')) + '</span>' : '<span class="small muted num">' + n + '/' + r3.length + '</span>') + '</div>' +
      '<p class="small">' + esc(n ? t('rd_card_d').replace('{n}', n).replace('{t}', r3.length) : L(D.book.prolog)) + '</p>' +
      '<div class="bar"><i style="width:' + (n / r3.length * 100) + '%"></i></div>' +
      (nx != null ? '<button class="btn" id="book-open" data-ui="' + nx + '" style="justify-self:start">' + esc(t('rd_open').replace('{n}', r3.indexOf(nx) + 1)) + ' →</button>' : '') +
      (n === r3.length ? '<p class="small">' + esc(L(D.book.finale)) + '</p><button class="btn primary" id="exam-open" style="justify-self:start">🎓 ' + esc(t('ex_start_btn')) + ' →</button>' : '') + '</section>';
  }
  var rdShow = false, rdAns = null;
  function renderRead(ui) {
    var u = U[ui]; if (!u || !u.read) return go('home');
    var rd = u.read, r3 = szlakUnits(3), no = r3.indexOf(ui) + 1, best = S.read && S.read[u.id];
    if (!rdAns || rdAns.ui !== ui) rdAns = { ui: ui, pick: {}, done: false, order: rd.q.map(function (q) { return C.shuffle(q.o.map(function (o, k) { return k; }), R); }) };
    var html = '<button class="btn ghost" id="back" style="justify-self:start;padding-left:0">← ' + esc(u.city) + '</button>' +
      '<span class="eyebrow">📖 ' + esc(D.book ? D.book.title : '') + ' · ' + esc(t('rd_chapter')) + ' ' + no + '/' + r3.length + (u.beta && !(D.reviewed && D.reviewed[u.id]) ? ' · Beta' : '') + '</span><h1>' + esc(L(rd.t)) + '</h1>' +
      (no === 1 && D.book ? '<section class="card row letter-szymek" style="align-items:start"><div class="krasnal" style="padding:0">' + krasnalSvg() + '</div><p class="small scene-intro grow">' + esc(L(D.book.prolog)) + '</p></section>' : '') +
      '<div class="row"><button class="btn" id="rd-all">' + I.spk + esc(t('rd_listen')) + '</button><label class="row small"><input type="checkbox" id="rd-tr"' + (rdShow ? ' checked' : '') + '> ' + esc(t('rd_tr')) + '</label></div>' +
      '<article class="card stack book" lang="pl">' + rd.lines.map(function (l, i) {
        return '<div class="rd-line"><p><button class="rd-pl" data-i="' + i + '">' + esc(l.pl) + '</button></p><p class="small muted rd-trl" lang="' + S.base + '"' + (rdShow ? '' : ' hidden') + '>' + esc(L(l.tr)) + '</p></div>';
      }).join('') + '</article><p class="small muted">' + esc(t('rd_hint')) + '</p>' +
      '<section class="card stack"><h2>' + esc(t('rd_q')) + '</h2>' + rd.q.map(function (q, qi) {
        var pk = rdAns.pick[qi];
        return '<fieldset class="rd-q stack"><legend><b lang="pl">' + esc(q.q) + '</b> <span class="small muted">(' + esc(L(q.tr)) + ')</span></legend>' + rdAns.order[qi].map(function (k) {
          var cls = rdAns.done ? (k === q.a ? ' right' : pk === k ? ' wrong' : '') : (pk === k ? ' sel' : '');
          return '<button class="opt' + cls + '" data-q="' + qi + '" data-k="' + k + '" lang="pl"' + (rdAns.done ? ' disabled' : '') + '>' + esc(q.o[k]) + '</button>';
        }).join('') + '</fieldset>';
      }).join('') +
      (rdAns.done ? '<div class="banner pop"><strong class="num">' + rdAns.score + ' %</strong> · ' + esc(rdAns.score === 100 ? t('rd_perfect') : t('rd_ok')) + '</div><div class="row"><button class="btn" id="rd-again">' + esc(t('again')) + '</button><button class="btn primary" id="rd-chat">💬 ' + esc(t('rd_talk')) + '</button></div>'
        : '<button class="btn primary" id="rd-check" style="justify-self:start"' + (Object.keys(rdAns.pick).length < rd.q.length ? ' disabled' : '') + '>' + esc(t('check')) + '</button>') +
      (best != null ? '<p class="small muted num">' + esc(t('best')) + ': ' + best + ' %</p>' : '') + '</section>' +
      (rdAns.done && no === r3.length && D.book ? '<section class="card stack next-box pop"><p>' + esc(L(D.book.finale)) + '</p><button class="btn primary" id="exam-open2" style="justify-self:start">🎓 ' + esc(t('ex_start_btn')) + ' →</button></section>' : '');
    shell(html);
    document.getElementById('back').onclick = function () { rdAns = null; tab = 'city'; render(ui); window.scrollTo(0, 0); };
    document.getElementById('rd-all').onclick = function () { speakSeq(rd.lines.map(function (l) { return l.pl; })); };
    document.getElementById('rd-tr').onchange = function (e) { rdShow = e.target.checked; document.querySelectorAll('.rd-trl').forEach(function (x) { x.hidden = !rdShow; }); };
    document.querySelectorAll('.rd-pl').forEach(function (b) { b.onclick = function () { var i = +b.getAttribute('data-i'); speak(rd.lines[i].pl); var tr = b.parentNode.nextSibling; if (tr) tr.hidden = false; }; });
    document.querySelectorAll('.rd-q .opt').forEach(function (b) { b.onclick = function () { rdAns.pick[+b.getAttribute('data-q')] = +b.getAttribute('data-k'); renderRead(ui); }; });
    var ck = document.getElementById('rd-check'); if (ck) ck.onclick = function () {
      var ok = rd.q.filter(function (q, qi) { return rdAns.pick[qi] === q.a; }).length, sc = Math.round(ok / rd.q.length * 100), first = !(S.read && S.read[u.id] != null);
      rdAns.done = true; rdAns.score = sc; S.read = S.read || {}; S.read[u.id] = Math.max(S.read[u.id] || 0, sc);
      addXp(first ? 10 + ok * 10 : ok * 3); markActive(); save(); renderRead(ui); toast('+' + (first ? 10 + ok * 10 : ok * 3) + ' XP');
    };
    var ag = document.getElementById('rd-again'); if (ag) ag.onclick = function () { rdAns = null; renderRead(ui); };
    var tc = document.getElementById('rd-chat'); if (tc) tc.onclick = function () { rdAns = null; startMode('chat', ui); };
    ['exam-open2'].forEach(function (id) { var b = document.getElementById(id); if (b) b.onclick = function () { go('exam'); }; });
  }

  /* ---------- 3.11 Hördialoge (Słuchanie): Gespräch mit zwei Stimmen, Text erst auf Wunsch, drei Fragen ----------
     Mit Tondateien: weibliche Rollen Gosia, männliche Darek (auch ohne gewählte App-Stimme); sonst Gerätestimme in einem Stück. */
  var dlAns = null, dlShow = false;
  function dlSrc(l, who) { var k = audioKey(l[1]); return AV && AV.keys[k] ? 'audio/' + (who[l[0]][1] === 'f' ? 'gosia' : 'darkman') + '/' + k + '.mp3' : null; }
  function dlPlay(ls, who, from, only, done) {
    var list = ls.slice(from || 0, only ? (from || 0) + 1 : ls.length);
    if (!list.every(function (l) { return dlSrc(l, who); })) return ttsSpeak(list.map(function (l) { return l[1]; }).join(' '));
    var i = 0; (function next() { if (i >= list.length) { markLine(-1); if (done) done(); return; } var l = list[i++]; markLine(ls.indexOf(l)); playClip(dlSrc(l, who), !!S.slow, next, function () { ttsSpeak(list.slice(i - 1).map(function (x) { return x[1]; }).join(' ')); }); })();
    function markLine(n) { document.querySelectorAll('.dl-line').forEach(function (e, j) { e.classList.toggle('on', j === n); }); }
  }
  function renderDialog(ui) {
    var u = U[ui]; if (u && !u.listen && u.dl) return needDlg(function () { renderDialog(ui); });
    if (!u || !u.listen) return go('home');
    var dl = u.listen, who = dl.who, best = S.dlg && S.dlg[u.id];
    needAV();
    if (!dlAns || dlAns.ui !== ui) dlAns = { ui: ui, pick: {}, done: false, order: dl.q.map(function (q) { return C.shuffle(q.o.map(function (o, k) { return k; }), R); }) };
    var html = '<button class="btn ghost" id="back" style="justify-self:start;padding-left:0">← ' + esc(u.city) + '</button>' +
      '<span class="eyebrow">🎧 ' + esc(t('dl_tile')) + (D.reviewed && D.reviewed[u.id + ':dl'] ? ' · ✓ ' + esc(t('rev_ok')) : ' · Beta') + '</span><h1>' + esc(L(dl.t)) + '</h1>' +
      '<p class="small muted">' + esc(t('dl_intro').replace('{a}', who[0][0]).replace('{b}', who[1][0])) + '</p>' +
      '<div class="row"><button class="btn primary" id="dl-all">' + I.spk + esc(t('dl_play')) + '</button><label class="row small"><input type="checkbox" id="dl-slow"' + (S.slow ? ' checked' : '') + '> ' + esc(t('slow')) + '</label></div>' +
      '<section class="card stack"><b>🎙 ' + esc(t('dr_title')) + '</b><p class="small muted">' + esc(t('dr_d')) + '</p><div class="row">' + who.map(function (w, wi) { var b = S.dlgRole && S.dlgRole[u.id + ':' + wi]; return '<button class="btn" data-role="' + wi + '">' + esc(t('dr_as').replace('{n}', w[0])) + (b != null ? ' <span class="badge good num">' + b + '%</span>' : '') + '</button>'; }).join('') + '</div></section>' +
      '<details class="card" id="dl-txt"' + (dlShow || dlAns.done ? ' open' : '') + '><summary style="cursor:pointer;font-weight:700">' + esc(t('dl_show')) + '</summary><div class="stack dl-log" style="margin-top:10px">' + dl.lines.map(function (l, i) {
        return '<div class="dl-line ' + (who[l[0]][1] === 'f' ? 'f' : 'm') + '"><b class="small">' + esc(who[l[0]][0]) + '</b><button class="rd-pl" data-i="' + i + '" lang="pl">' + esc(l[1]) + '</button><span class="small muted">' + esc(S.base === 'en' ? l[3] : l[2]) + '</span></div>';
      }).join('') + '</div></details>' +
      '<section class="card stack"><h2>' + esc(t('rd_q')) + '</h2>' + dl.q.map(function (q, qi) {
        var pk = dlAns.pick[qi];
        return '<fieldset class="rd-q stack"><legend><b lang="pl">' + esc(q.q) + '</b> <span class="small muted">(' + esc(L(q.tr)) + ')</span></legend>' + dlAns.order[qi].map(function (k) {
          var cls = dlAns.done ? (k === q.a ? ' right' : pk === k ? ' wrong' : '') : (pk === k ? ' sel' : '');
          return '<button class="opt' + cls + '" data-q="' + qi + '" data-k="' + k + '" lang="pl"' + (dlAns.done ? ' disabled' : '') + '>' + esc(q.o[k]) + '</button>';
        }).join('') + '</fieldset>';
      }).join('') +
      (dlAns.done ? '<div class="banner pop"><strong class="num">' + dlAns.score + ' %</strong> · ' + esc(dlAns.score === 100 ? t('dl_perfect') : t('dl_ok')) + '</div><div class="row"><button class="btn" id="dl-again">' + esc(t('again')) + '</button><button class="btn primary" id="dl-chat">💬 ' + esc(t('rd_talk')) + '</button></div>'
        : '<button class="btn primary" id="dl-check" style="justify-self:start"' + (Object.keys(dlAns.pick).length < dl.q.length ? ' disabled' : '') + '>' + esc(t('check')) + '</button>') +
      (best != null ? '<p class="small muted num">' + esc(t('best')) + ': ' + best + ' %</p>' : '') + '</section>';
    shell(html);
    document.getElementById('back').onclick = function () { stopAll(); dlAns = null; tab = 'city'; render(ui); window.scrollTo(0, 0); };
    document.getElementById('dl-all').onclick = function () { needAV(function () { dlPlay(dl.lines, who, 0); }); if (!AV) dlPlay(dl.lines, who, 0); };
    document.getElementById('dl-slow').onchange = function (e) { S.slow = e.target.checked; save(); };
    document.getElementById('dl-txt').ontoggle = function (e) { dlShow = e.target.open; };
    document.querySelectorAll('.dl-line .rd-pl').forEach(function (b) { b.onclick = function () { dlPlay(dl.lines, who, +b.getAttribute('data-i'), true); }; });
    document.querySelectorAll('.rd-q .opt').forEach(function (b) { b.onclick = function () { dlAns.pick[+b.getAttribute('data-q')] = +b.getAttribute('data-k'); renderDialog(ui); }; });
    var ck = document.getElementById('dl-check'); if (ck) ck.onclick = function () {
      var ok = dl.q.filter(function (q, qi) { return dlAns.pick[qi] === q.a; }).length, sc = Math.round(ok / dl.q.length * 100), first = !(S.dlg && S.dlg[u.id] != null);
      dlAns.done = true; dlAns.score = sc; S.dlg = S.dlg || {}; S.dlg[u.id] = Math.max(S.dlg[u.id] || 0, sc);
      var xp = first ? 10 + ok * 10 : ok * 3; addXp(xp); markActive(); save(); renderDialog(ui); toast('+' + xp + ' XP');
    };
    var ag = document.getElementById('dl-again'); if (ag) ag.onclick = function () { dlAns = null; renderDialog(ui); };
    var tc = document.getElementById('dl-chat'); if (tc) tc.onclick = function () { stopAll(); dlAns = null; startMode('chat', ui); };
    document.querySelectorAll('[data-role]').forEach(function (b) { b.onclick = function () { stopAll(); DR = { ui: ui, role: +b.getAttribute('data-role'), i: 0, res: {}, show: false }; tab = 'role'; renderRole(); window.scrollTo(0, 0); }; });
  }
  /* ---------- 3.16 Rolle übernehmen: Die App spricht die andere Person, du sprichst deine Zeilen ins Mikrofon ----------
     Bewertung je Zeile über die Spracherkennung (Anteil richtig erkannter Wörter, wie beim Sprechen-Üben); ohne Erkennung: selbst bewerten. */
  var DR = null;
  function renderRole() {
    var u = U[DR.ui]; if (!u || !u.listen) return go('home');
    var dl = u.listen, who = dl.who, me = DR.role, L2 = dl.lines, i = DR.i, done = i >= L2.length;
    var Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
    var html = '<button class="btn ghost" id="back" style="justify-self:start;padding-left:0">← ' + esc(L(dl.t)) + '</button>' +
      '<span class="eyebrow">🎙 ' + esc(t('dr_title')) + ' · <span class="num">' + Math.min(i + 1, L2.length) + '/' + L2.length + '</span></span><h1>' + esc(t('dr_you').replace('{n}', who[me][0])) + '</h1>' +
      '<section class="stack dl-log">' + L2.slice(0, Math.min(i + 1, L2.length)).map(function (l, k) {
        var mine = l[0] === me, r = DR.res[k], cur = k === i && !done;
        var txt = mine && cur && !DR.show && r == null ? '<span class="muted">' + esc(t('dr_your_turn')) + '</span>' : '<span lang="pl">' + esc(l[1]) + '</span>';
        return '<div class="dl-line ' + (who[l[0]][1] === 'f' ? 'f' : 'm') + (cur ? ' on' : '') + '"><b class="small">' + esc(who[l[0]][0]) + (mine ? ' (' + esc(t('dr_me')) + ')' : '') + '</b>' + txt +
          '<span class="small muted">' + esc(S.base === 'en' ? l[3] : l[2]) + '</span>' + (mine && r != null ? '<span class="small num">' + (r >= 70 ? '✓ ' : '○ ') + r + ' %</span>' : '') + (mine && cur && DR.heard ? '<span class="small">' + DR.heard + '</span>' : '') + '</div>';
      }).join('') + '</section>';
    if (done) {
      var ks = Object.keys(DR.res), avg = ks.length ? Math.round(ks.reduce(function (a, k) { return a + DR.res[k]; }, 0) / ks.length) : 0;
      if (!DR.saved) { DR.saved = 1; S.dlgRole = S.dlgRole || {}; var key = u.id + ':' + me, first = S.dlgRole[key] == null; S.dlgRole[key] = Math.max(S.dlgRole[key] || 0, avg); addXp(first ? 20 : 8); markActive(); save(); toast('+' + (first ? 20 : 8) + ' XP'); DR.avg = avg; }
      html += '<div class="banner pop"><strong class="num">' + DR.avg + ' %</strong> · ' + esc(DR.avg >= 70 ? t('dr_great') : t('dr_ok')) + '</div><div class="row"><button class="btn primary" id="dr-other">' + esc(t('dr_as').replace('{n}', who[1 - me][0])) + '</button><button class="btn" id="dr-again">' + esc(t('again')) + '</button></div>';
    } else if (L2[i][0] !== me) {
      html += '<div class="row"><button class="btn" id="dr-replay">' + I.spk + esc(t('listen_again')) + '</button><button class="btn primary" id="dr-next">' + esc(t('next')) + ' →</button></div>';
    } else if (DR.res[i] == null) {
      html += '<div class="stack">' + (Rec && !DR.self ? '<button class="btn primary block" id="dr-mic">' + I.mic + esc(t('inp_say')) + '</button>' : '<p class="small muted">' + esc(t('dr_self')) + '</p>') +
        '<div class="row">' + (DR.show ? '<button class="btn" id="dr-hear">' + I.spk + esc(t('listen_again')) + '</button>' : '<button class="btn ghost" id="dr-show">' + esc(t('dr_show')) + '</button>') +
        (Rec && !DR.self ? '<button class="btn ghost" id="dr-noself">' + esc(t('dr_selfbtn')) + '</button>' : '<button class="btn primary" id="dr-sok">' + esc(t('inp_ok')) + '</button><button class="btn" id="dr-sno">' + esc(t('dr_again_line')) + '</button>') + '</div></div>';
    } else {
      html += '<div class="row"><button class="btn" id="dr-retry">↺ ' + esc(t('dr_again_line')) + '</button><button class="btn primary" id="dr-next">' + esc(t('next')) + ' →</button></div>';
    }
    shell(html);
    var $ = function (id) { return document.getElementById(id); }, b;
    var next = function () { DR.i++; DR.show = false; DR.heard = ''; renderRole(); var lg = document.querySelector('.dl-line.on'); if (lg) lg.scrollIntoView({ block: 'nearest' }); autoPlay(); };
    function autoPlay() { if (DR.i < L2.length && L2[DR.i][0] !== me) { var k = DR.i; dlPlay(L2, who, k, true, function () { if (DR && DR.i === k && tab === 'role') next(); }); } }
    $('back').onclick = function () { stopAll(); DR = null; tab = 'dialog'; renderDialog(u ? U.indexOf(u) : 0); };
    if ((b = $('dr-next'))) b.onclick = function () { stopAll(); next(); };
    if ((b = $('dr-replay'))) b.onclick = function () { dlPlay(L2, who, i, true); };
    if ((b = $('dr-show'))) b.onclick = function () { DR.show = true; renderRole(); };
    if ((b = $('dr-hear'))) b.onclick = function () { dlPlay(L2, who, i, true); };
    if ((b = $('dr-noself'))) b.onclick = function () { DR.self = true; renderRole(); };
    if ((b = $('dr-sok'))) b.onclick = function () { DR.res[i] = 80; DR.show = true; renderRole(); };
    if ((b = $('dr-sno'))) b.onclick = function () { DR.show = true; dlPlay(L2, who, i, true); renderRole(); };
    if ((b = $('dr-retry'))) b.onclick = function () { delete DR.res[i]; DR.heard = ''; renderRole(); };
    if ((b = $('dr-other'))) b.onclick = function () { DR = { ui: DR.ui, role: 1 - me, i: 0, res: {}, show: false }; renderRole(); window.scrollTo(0, 0); };
    if ((b = $('dr-again'))) b.onclick = function () { DR = { ui: DR.ui, role: me, i: 0, res: {}, show: false }; renderRole(); window.scrollTo(0, 0); };
    if ((b = $('dr-mic'))) b.onclick = function () {
      stopAll(); b.disabled = true;
      try {
        var rec = new Rec(); rec.lang = 'pl-PL'; rec.interimResults = false; rec.maxAlternatives = 3;
        rec.onresult = function (e) {
          var alts = []; for (var k = 0; k < e.results[0].length; k++) alts.push(e.results[0][k].transcript);
          var target = L2[i][1], best = 0;
          alts.forEach(function (a) { var d = C.wordDiff(target, a), n = d.filter(function (x) { return x.ok; }).length; best = Math.max(best, Math.round(n / Math.max(1, d.length) * 100)); });
          DR.res[i] = best; DR.heard = wdiffHtml(target, alts, best >= 70); DR.show = true; audioPlayback(); renderRole();
        };
        rec.onerror = function () { audioPlayback(); DR.self = true; renderRole(); };
        rec.onend = function () { audioPlayback(); var m = $('dr-mic'); if (m) m.disabled = false; };
        rec.start();
      } catch (e) { DR.self = true; renderRole(); }
    };
    if (DR.i === 0 && !DR.started) { DR.started = 1; autoPlay(); }
  }

  /* ---------- 3.11 „Weg zu B1“: alle Fertigkeiten auf einen Blick (nur aus vorhandenen Daten, nichts Neues gespeichert) ---------- */
  function b1Stats() {
    if (RAW.unitsLazy) return null;
    var us = U.filter(function (u) { return !u.pack; }), words = 0, sure = 0, cities = 0, sc = 0, scN = 0;
    us.forEach(function (u) { u.words.forEach(function (w, i) { if (isOff(u, i)) return; words++; var c = S.cards[u.id + ':' + i]; if (c && c.box >= C.MASTERED_BOX) sure++; });
      if (S.boss[u.id] || S.skipped[u.id]) cities++; if (u.scene) { scN++; if (S.scenes && S.scenes[u.id]) sc++; } });
    var sum = function (o, keys) { return keys.reduce(function (a, k) { return a + Math.min(100, +(o && o[k]) || 0); }, 0); };
    var lis = us.filter(function (u) { return u.listen || u.dl; }).map(function (u) { return u.id; }), rds = us.filter(function (u) { return u.read; }).map(function (u) { return u.id; });
    var wr = (D.write || []).map(function (w) { return w.id; }), wrN = RAW.writeN || wr.length || 10, wrSum = 0;
    Object.keys(S.write || {}).forEach(function (k) { wrSum += Math.min(100, +S.write[k].best || 0); });
    var rows = [
      ['words', '🧠', sure / Math.max(1, words), sure + ' / ' + words, 'review'],
      ['cities', '🗺', cities / Math.max(1, us.length), cities + ' / ' + us.length, 'home'],
      ['listen', '🎧', sum(S.dlg, lis) / Math.max(1, lis.length * 100), Object.keys(S.dlg || {}).length + ' / ' + lis.length, 'dialog'],
      ['read', '📖', sum(S.read, rds) / Math.max(1, rds.length * 100), Object.keys(S.read || {}).length + ' / ' + rds.length, 'read'],
      ['write', '📝', wrSum / (wrN * 100), Object.keys(S.write || {}).length + ' / ' + wrN, 'write'],
      ['speak', '💬', sc / Math.max(1, scN), sc + ' / ' + scN, 'scene'],
      ['exam', '🎓', ((S.exam && S.exam.best) || 0) / 100, (S.exam && S.exam.best ? S.exam.best + ' %' : '–'), 'exam']];
    var tot = Math.round(rows.reduce(function (a, r) { return a + Math.min(1, r[2]); }, 0) / rows.length * 100);
    return { rows: rows, tot: tot };
  }
  function b1Box() {
    var st = b1Stats(); if (!st) return '';
    return '<section class="card stack b1-box" id="b1"><div class="row" style="justify-content:space-between;align-items:baseline"><h2>' + esc(t('b1_title')) + '</h2><b class="num">' + st.tot + ' %</b></div>' +
      '<p class="small muted">' + esc(t('b1_d')) + '</p>' + st.rows.map(function (r) {
        var p = Math.round(Math.min(1, r[2]) * 100);
        return '<button class="b1-row" data-b1="' + r[4] + '"><span class="row small" style="justify-content:space-between"><span>' + r[1] + ' ' + esc(t('b1_' + r[0])) + '</span><span class="num muted">' + esc(r[3]) + '</span></span><span class="bar"><i style="width:' + p + '%"></i></span></button>';
      }).join('') + '<p class="small muted">' + esc(t('b1_tip_' + st.rows.slice(0, 6).sort(function (a, b) { return a[2] - b[2]; })[0][0])) + '</p></section>';
  }
  function b1Next(kind) {
    var us = routeIdx().filter(function (i) { return i <= S.unlocked || S.free; });
    var pick = function (f) { var c = us.filter(f); return c.length ? c[0] : null; };
    if (kind === 'review') return startMode('review');
    if (kind === 'write') return go('write');
    if (kind === 'exam') return go('exam');
    if (kind === 'dialog') { var d = pick(function (i) { return (U[i].listen || U[i].dl) && !(S.dlg && S.dlg[U[i].id] != null); }); if (d == null) d = pick(function (i) { return U[i].listen || U[i].dl; }); return d != null ? startMode('dialog', d) : toast(t('b1_later')); }
    if (kind === 'read') { var r = pick(function (i) { return U[i].read && !(S.read && S.read[U[i].id] != null); }); if (r == null) r = pick(function (i) { return U[i].read; }); return r != null ? startMode('read', r) : toast(t('b1_later')); }
    if (kind === 'scene') { var s2 = pick(function (i) { return U[i].scene && !(S.scenes && S.scenes[U[i].id]); }); return s2 != null ? startMode('scene', s2) : startMode('chat'); }
    go('home');
  }
  function bindB1() { document.querySelectorAll('[data-b1]').forEach(function (b) { b.onclick = function () { b1Next(b.getAttribute('data-b1')); }; }); }
  function unitById(id) { for (var i = 0; i < U.length; i++) if (U[i].id === id) return U[i]; return null; }
  function letterCard(w) {
    var dy = w === 'diary', lines = letterLines(w), n = C.letterRead(lines, S).filter(Boolean).length, tot = lines.length, isNew = n > (S[seenKey(w)] || 0);
    if (!tot) return '';
    return '<section class="card stack letter-card"><div class="row" style="justify-content:space-between"><span class="eyebrow">✉ ' + esc(t(dy ? 'diary' : 'letter')) + '</span>' +
      (isNew ? '<span class="badge next">' + esc(t(dy ? 'diary_new' : 'letter_new')) + '</span>' : '<span class="small muted num">' + n + '/' + tot + '</span>') + '</div>' +
      '<p class="small">' + esc(n ? (n === tot && !isNew ? t(dy ? 'diary_done' : 'letter_done') : t(dy ? 'diary_d' : 'letter_d').replace('{n}', n).replace('{t}', tot)) : t(dy ? 'diary_start' : 'letter_start')) + '</p>' +
      '<div class="bar"><i style="width:' + (n / tot * 100) + '%"></i></div><button class="btn" id="letter-open" data-story="' + (dy ? 'diary' : 'letter') + '" style="justify-self:start">' + esc(t(dy ? 'diary_open' : 'letter_open')) + ' →</button>' +
      (dy ? '<button class="btn ghost small" id="letter-old" style="justify-self:start;min-height:36px;padding:4px 0">✉ ' + esc(t('letter')) + ' →</button>' : '') + '</section>';
  }
  function letterLineHtml(l, readable, fresh) {
    if (!readable) { var u = unitById(l.u); return '<div class="lt-line locked"><p class="lt-pl" aria-hidden="true">' + esc(l.pl) + '</p><p class="small muted">' + esc(t('letter_locked').replace('{c}', u ? u.city : '')) + '</p></div>'; }
    return '<div class="lt-line' + (fresh ? ' fresh' : '') + '"><div class="row" style="align-items:start"><p class="lt-pl grow" lang="pl">' + esc(l.pl) + '</p><button class="icon-btn" data-say="' + esc(l.pl) + '" aria-label="' + esc(t('listen_again')) + '">' + I.spk + '</button></div><p class="small muted">' + esc(L(l.tr)) + '</p></div>';
  }
  function renderLetter(w) {
    w = w === 'diary' && D.diary ? 'diary' : 'letter';
    var dy = w === 'diary', ST = storyOf(w), lines = letterLines(w), rd = C.letterRead(lines, S), n = rd.filter(Boolean).length, seen = S[seenKey(w)] || 0, all = n === lines.length, k = 0;
    var html = '<button class="btn ghost" id="back" style="justify-self:start;padding-left:0">← ' + esc(t('home')) + '</button><h1>' + esc(t(dy ? 'diary' : 'letter')) + '</h1>' +
      (D.diary ? '<div class="seg" id="story-sw">' + segBtn('letter', t('letter'), !dy) + segBtn('diary', t('diary'), dy) + '</div>' : '') +
      '<section class="card row letter-szymek" style="align-items:start"><div class="krasnal" style="padding:0">' + krasnalSvg() + '</div><p class="small scene-intro grow">' + esc(L(ST.prolog)) + '</p></section>' +
      '<article class="card stack letter" aria-label="' + esc(t(dy ? 'diary_from' : 'letter_from')) + '"><span class="eyebrow">' + esc(t(dy ? 'diary_from' : 'letter_from')) + ' · <span class="num">' + n + '/' + lines.length + '</span></span>' +
      lines.map(function (l, i) { var fresh = rd[i] && ++k > seen; return letterLineHtml(l, rd[i], fresh && seen > 0); }).join('') + '</article>' +
      (all ? '<section class="card stack next-box pop"><span class="eyebrow">' + esc(unitById(lines[lines.length - 1].u).city) + '</span><p>' + esc(L(ST.finale)) + '</p></section>' +
        (!dy && D.letterQuiz ? '<section class="card stack letter-card"><span class="eyebrow">✉ ' + esc(t('lq')) + '</span><p class="small">' + esc(t('lq_d')) + '</p>' + (S.letterQuiz ? '<p class="small muted num">' + esc(t('lq_best')) + ': ' + S.letterQuiz + ' %</p>' : '') +
          '<button class="btn primary" id="lq" style="justify-self:start">' + esc(t('lq_start')) + ' →</button></section>' : '') : '');
    shell(html);
    var lqb = document.getElementById('lq'); if (lqb) lqb.onclick = function () { startMode('letterquiz'); };
    if (n !== seen) { S[seenKey(w)] = n; save(); }
    bindSeg('story-sw', function (v) { renderLetter(v); });
    document.getElementById('back').onclick = function () { go('home'); };
    document.querySelectorAll('[data-say]').forEach(function (b) { b.onclick = function () { speak(b.getAttribute('data-say')); }; });
  }
  /* Nach der ersten bestandenen Stadtprüfung: der neue Satz, dazu Szymeks Ausblick oder das Finale */
  function letterNewBox(uid) {
    var w = 'letter', lines = letterLines(w), i = -1, j;
    for (j = 0; j < lines.length; j++) if (lines[j].u === uid) i = j;
    if (i < 0 && D.diary) { w = 'diary'; lines = letterLines(w); for (j = 0; j < lines.length; j++) if (lines[j].u === uid) i = j; }
    if (i < 0) return '';
    var l = lines[i], all = C.letterRead(lines, S).every(Boolean), dy = w === 'diary';
    return '<div class="card stack letter-card pop" style="text-align:left;width:100%"><span class="eyebrow">✉ ' + esc(t(dy ? 'diary_new' : 'letter_new')) + '</span>' +
      '<p class="lt-pl" lang="pl">' + esc(l.pl) + '</p><p class="small muted">' + esc(L(l.tr)) + '</p>' +
      '<p class="small scene-intro">' + esc(L((all || !l.bridge) ? storyOf(w).finale : l.bridge)) + '</p>' +
      '<button class="btn" id="letter-res" data-story="' + w + '" style="justify-self:start">' + esc(t(dy ? 'diary_open' : 'letter_open')) + ' →</button></div>';
  }

  /* Szymek am Anfang jeder Stadt-Szene: sein Ausblick aus der vorigen Stadt (in Warschau: der Prolog) */
  function szymekBubble(ui) {
    if (!D.letter || isPack(ui)) return '';
    var txt = null, r2 = szlakUnits(2);
    if (ui === 0) txt = D.letter.prolog;
    else if (D.diary && ui === r2[0]) txt = D.diary.prolog;
    else if (D.book && ui === szlakUnits(3)[0]) txt = D.book.prolog;
    else { var pu = U[ui - 1].id; letterLines('letter').concat(letterLines('diary')).forEach(function (l) { if (l.u === pu && l.bridge) txt = l.bridge; }); }
    if (!txt) return '';
    return '<div class="szymek row pop"><div class="krasnal" style="padding:0">' + krasnalSvg() + '</div><p class="small grow">' + (ui ? '<b>Szymek:</b> ' : '') + esc(L(txt)) + '</p></div>';
  }


  /* ---------- 3.3 B1-Probeprüfung: fünf Teile wie die staatliche Prüfung (Hören, Grammatik, Lesen, Schreiben, Sprechen) ----------
     Spielerisch: kein Zeitdruck, sofortige Rückmeldung, jedes Mal andere Aufgaben. Bestanden: im Schnitt ≥ 60 % und jeder Teil ≥ 50 %. */
  var EX = null;
  var EX_WRITE = [
    { pl: 'Napisz e-mail do właściciela mieszkania: od tygodnia nie działa ogrzewanie. Opisz problem i poproś o pomoc.', d: ['E-Mail an den Vermieter: Die Heizung geht seit einer Woche nicht. Problem beschreiben, um Hilfe bitten.', 'Email to your landlord: the heating hasn’t worked for a week. Describe the problem and ask for help.'] },
    { pl: 'Napisz wiadomość do koleżanki: opowiedz, co robiłeś albo robiłaś w weekend, i zaproś ją na kawę.', d: ['Nachricht an eine Freundin: Erzähl vom Wochenende und lade sie auf einen Kaffee ein.', 'Message to a friend: tell her about your weekend and invite her for coffee.'] },
    { pl: 'Napisz krótką opinię o filmie albo książce: o czym jest i czy ci się podobał. Dlaczego?', d: ['Kurze Meinung zu einem Film oder Buch: Worum geht es, hat es dir gefallen, warum?', 'A short opinion on a film or book: what it’s about, whether you liked it, why.'] },
    { pl: 'Napisz e-mail do hotelu: chcesz zarezerwować pokój na dwie noce i masz dwa pytania.', d: ['E-Mail an ein Hotel: Du willst ein Zimmer für zwei Nächte buchen und hast zwei Fragen.', 'Email to a hotel: you want to book a room for two nights and have two questions.'] }];
  var EX_SPEAK = [
    { pl: 'Opowiedz o swojej ostatniej podróży: gdzie byłeś albo byłaś i co się wydarzyło?', d: ['Erzähl von deiner letzten Reise: Wo warst du, was ist passiert?', 'Talk about your last trip: where were you and what happened?'] },
    { pl: 'Jakie jest twoje ulubione miejsce w Polsce albo w twoim kraju? Dlaczego?', d: ['Was ist dein Lieblingsort in Polen oder in deinem Land? Warum?', 'What is your favourite place in Poland or your country? Why?'] },
    { pl: 'Co byś zrobił albo zrobiła, gdybyś miał albo miała rok wolnego?', d: ['Was würdest du tun, wenn du ein Jahr frei hättest?', 'What would you do if you had a year off?'] },
    { pl: 'Czy lepiej mieszkać w mieście czy na wsi? Podaj argumenty.', d: ['Lebt man besser in der Stadt oder auf dem Land? Nenne Argumente.', 'Is it better to live in the city or the countryside? Give reasons.'] }];
  var EX_PARTS = ['listen', 'gram', 'read', 'write', 'speak'];
  function exNew() {
    var pool = []; routeIdx().forEach(function (i) { if (szlakOf(i) >= 2) U[i].sentences.forEach(function (x) { pool.push(x); }); });
    if (pool.length < 10) U.forEach(function (u) { u.sentences.forEach(function (x) { pool.push(x); }); });
    var ls = C.sample(pool, 5, R).map(function (x) {
      var wrong = C.sample(pool.filter(function (y) { return y !== x && L(y.slice(1)) !== L(x.slice(1)); }), 2, R);
      return { pl: x[0], a: L(x.slice(1)), o: C.shuffle([L(x.slice(1))].concat(wrong.map(function (y) { return L(y.slice(1)); })), R) };
    });
    var gr = C.sample(D.cases || [], 4, R).concat(C.sample(D.aspects || [], 2, R)).map(function (c) { return { s: c.s, a: c.a, o: C.shuffle(c.opts.slice(), R), tr: L(c.tr), why: L(c.why) }; });
    var rus = U.map(function (u, i) { return u.read ? i : -1; }).filter(function (i) { return i >= 0; }), ru = rus.length ? rus[Math.floor(R() * rus.length)] : null;
    EX = { step: 0, i: 0, pick: null, sc: {}, ls: ls, gr: gr, ru: ru, rpick: {}, rorder: ru == null ? [] : U[ru].read.q.map(function (q) { return C.shuffle(q.o.map(function (o, k) { return k; }), R); }),
      wt: (function () { var ws = (D.write || []).filter(function (w) { return w.lv === 'B1'; }); return ws.length ? ws[Math.floor(R() * ws.length)] : EX_WRITE[Math.floor(R() * EX_WRITE.length)]; })(), st: EX_SPEAK[Math.floor(R() * EX_SPEAK.length)], txt: '', wres: null };
    if (ru == null) EX.sc.read = null;
  }
  /* Schreiben: einfache, nachvollziehbare Kriterien (Länge, Anrede, Bitte/Frage, Gruß, Zeitformen) */
  function exWriteScore(txt) {
    var tx = String(txt || ''), w = tx.trim().split(/\s+/).filter(Boolean).length, low = tx.toLowerCase();
    var crit = [
      ['ex_w_len', w >= 30],
      ['ex_w_hi', /\b(dzień dobry|szanown|cześć|witaj|hej|droga|drogi|kochana|kochany)/.test(low)],
      ['ex_w_ask', /\?|proszę|czy mógłby|czy mogłaby|czy możesz|chciałbym|chciałabym|zapraszam/.test(low)],
      ['ex_w_bye', /(pozdrawiam|pozdrowienia|z poważaniem|do zobaczenia|całuję|ściskam|trzymaj się|na razie)/.test(low)],
      ['ex_w_gram', /\b\w+(łem|łam|łeś|łaś|ł|ła|ło|liśmy|łyśmy|bym|byś)\b/.test(low) && /\b(bo|ponieważ|ale|więc|dlatego|że|który|która|które|kiedy|jeśli)\b/.test(low)]];
    return { w: w, crit: crit, score: Math.round(crit.filter(function (c) { return c[1]; }).length / crit.length * 100) };
  }
  function exTotal() { var v = EX_PARTS.map(function (k) { return EX.sc[k]; }).filter(function (x) { return x != null; }); return v.length ? Math.round(v.reduce(function (a, b) { return a + b; }, 0) / v.length) : 0; }
  function exPassed() { return exTotal() >= 60 && EX_PARTS.every(function (k) { return EX.sc[k] == null || EX.sc[k] >= 50; }); }
  function renderExam() {
    if (RAW.unitsLazy) return needS3(function () { renderExam(); });
    if (RAW.writeLazy && !EX && !piOff) return needWrite(function () { renderExam(); }, true);
    if (!EX) exNew();
    var html = '<button class="btn ghost" id="back" style="justify-self:start;padding-left:0">← ' + esc(t('back')) + '</button><h1>🎓 ' + esc(t('ex_title')) + '</h1>';
    var prog = '<div class="ex-steps" aria-hidden="true">' + EX_PARTS.map(function (k, i) { return '<span class="' + (i + 1 < EX.step ? 'done' : i + 1 === EX.step ? 'cur' : '') + '">' + esc(t('ex_p_' + k)) + '</span>'; }).join('') + '</div>';
    var step = EX.step, part = EX_PARTS[step - 1];
    if (step === 0) {
      var ex = S.exam || {};
      html += '<section class="card stack"><p>' + esc(t('ex_intro')) + '</p><ul class="small ex-list">' + EX_PARTS.map(function (k) { return '<li><b>' + esc(t('ex_p_' + k)) + '</b> – ' + esc(t('ex_pd_' + k)) + '</li>'; }).join('') + '</ul>' +
        '<p class="small muted">' + esc(t('ex_note')) + '</p>' + (ex.best ? '<p class="small num">' + esc(t('best')) + ': ' + ex.best + ' %' + (ex.passed ? ' · ✓ ' + esc(t('ex_passed_once')) : '') + ' · ' + esc(t('ex_tries')) + ': ' + (ex.n || 0) + '</p>' : '') +
        '<button class="btn primary" id="ex-go" style="justify-self:start">' + esc(t('ex_go')) + ' →</button></section>' + b1Box();
    } else if (part === 'listen' || part === 'gram') {
      var list = part === 'listen' ? EX.ls : EX.gr, q = list[EX.i];
      html += prog + '<section class="card stack"><span class="eyebrow">' + esc(t('ex_p_' + part)) + ' · <span class="num">' + (EX.i + 1) + '/' + list.length + '</span></span>' +
        (part === 'listen' ? '<p>' + esc(t('ex_l_ask')) + '</p><button class="btn" id="ex-say">' + I.spk + esc(t('listen_again')) + '</button>' + (EX.pick != null ? '<p class="lt-pl" lang="pl">' + esc(q.pl) + '</p>' : '')
          : '<p>' + esc(t('ex_g_ask')) + '</p><p class="lt-pl" lang="pl">' + esc(q.s.replace('___', EX.pick != null ? q.a : '___')) + '</p>') +
        '<div class="stack">' + q.o.map(function (o) {
          var cls = EX.pick == null ? '' : (o === q.a ? ' right' : o === EX.pick ? ' wrong' : '');
          return '<button class="opt' + cls + '" data-o="' + esc(o) + '"' + (EX.pick != null ? ' disabled' : '') + (part === 'gram' ? ' lang="pl"' : '') + '>' + esc(o) + '</button>';
        }).join('') + '</div>' +
        (EX.pick != null ? (part === 'gram' ? '<p class="small muted">' + esc(q.tr) + (q.why ? ' · ' + esc(q.why) : '') + '</p>' : '') + '<button class="btn primary" id="ex-next" style="justify-self:start">' + esc(t('next')) + ' →</button>' : '') + '</section>';
    } else if (part === 'read') {
      var u = U[EX.ru], rd = u.read, done = EX.rdone;
      html += prog + '<section class="card stack"><span class="eyebrow">' + esc(t('ex_p_read')) + ' · ' + esc(L(rd.t)) + '</span><article class="stack book" lang="pl">' + rd.lines.map(function (l) { return '<p>' + esc(l.pl) + '</p>'; }).join('') + '</article></section>' +
        '<section class="card stack">' + rd.q.map(function (qq, qi) {
          var pk = EX.rpick[qi];
          return '<fieldset class="rd-q stack"><legend><b lang="pl">' + esc(qq.q) + '</b></legend>' + EX.rorder[qi].map(function (k) {
            var cls = done ? (k === qq.a ? ' right' : pk === k ? ' wrong' : '') : (pk === k ? ' sel' : '');
            return '<button class="opt' + cls + '" data-q="' + qi + '" data-k="' + k + '" lang="pl"' + (done ? ' disabled' : '') + '>' + esc(qq.o[k]) + '</button>';
          }).join('') + '</fieldset>';
        }).join('') + (done ? '<button class="btn primary" id="ex-next" style="justify-self:start">' + esc(t('next')) + ' →</button>' : '<button class="btn primary" id="ex-rcheck" style="justify-self:start"' + (Object.keys(EX.rpick).length < rd.q.length ? ' disabled' : '') + '>' + esc(t('check')) + '</button>') + '</section>';
    } else if (part === 'write') {
      var wr = EX.wres;
      html += prog + '<section class="card stack"><span class="eyebrow">' + esc(t('ex_p_write')) + '</span><p class="lt-pl" lang="pl">' + esc(EX.wt.pl) + '</p><p class="small muted">' + esc(L(EX.wt.d)) + '</p>' +
        '<textarea id="ex-txt" rows="7" lang="pl" maxlength="1500" aria-label="' + esc(t('ex_p_write')) + '"' + (wr ? ' readonly' : '') + '>' + esc(EX.txt) + '</textarea>' + (wr ? '' : plKeys()) +
        '<p class="small muted num" id="ex-wc">' + exWriteScore(EX.txt).w + ' ' + esc(t('ex_words')) + '</p>' +
        (wr ? '<ul class="ex-crit">' + wr.crit.map(function (c) { return '<li class="' + (c[1] ? 'ok' : 'no') + '">' + (c[1] ? '✓ ' : '○ ') + esc(t(c[0])) + '</li>'; }).join('') + '</ul><p class="num"><b>' + wr.score + ' %</b></p>' +
          (EX.ai ? piAiHtml(EX.ai, EX.wt) : A && A.uid ? '<button class="btn" id="ex-ai" style="justify-self:start">💬 ' + esc(t('ex_ai_fix')) + '</button>' : '<p class="small muted">' + esc(t('ex_ai_login')) + '</p>') +
          '<button class="btn primary" id="ex-next" style="justify-self:start">' + esc(t('next')) + ' →</button>'
          : '<button class="btn primary" id="ex-wcheck" style="justify-self:start">' + esc(t('check')) + '</button>') + '</section>';
    } else if (part === 'speak') {
      html += prog + '<section class="card stack"><span class="eyebrow">' + esc(t('ex_p_speak')) + '</span><p class="lt-pl" lang="pl">' + esc(EX.st.pl) + '</p><p class="small muted">' + esc(L(EX.st.d)) + '</p>' +
        '<p class="small">' + esc(t('ex_s_how')) + '</p>' +
        (A && A.uid ? '<button class="btn" id="ex-sai" style="justify-self:start">💬 ' + esc(t('ex_s_ai')) + '</button>' : '') +
        '<p><b>' + esc(t('ex_s_rate')) + '</b></p><div class="stack">' + [['100', 'ex_s_r1'], ['70', 'ex_s_r2'], ['40', 'ex_s_r3']].map(function (r) { return '<button class="opt" data-r="' + r[0] + '">' + esc(t(r[1])) + '</button>'; }).join('') + '</div></section>';
    } else {
      var tot = exTotal(), ok = exPassed();
      html += '<section class="card stack ex-result' + (ok ? ' pass' : '') + ' pop"><div class="row" style="align-items:center"><div class="krasnal" style="padding:0">' + krasnalSvg() + '</div><div class="stack grow" style="gap:4px"><span class="eyebrow">' + esc(t('ex_result')) + '</span><b class="num" style="font-size:2rem">' + tot + ' %</b><b>' + esc(ok ? t('ex_pass') : t('ex_fail')) + '</b></div></div>' +
        EX_PARTS.map(function (k) { var v = EX.sc[k]; return '<div class="stack" style="gap:2px"><div class="row small" style="justify-content:space-between"><span>' + esc(t('ex_p_' + k)) + '</span><span class="num">' + (v == null ? '–' : v + ' %') + '</span></div><div class="bar"><i style="width:' + (v || 0) + '%"></i></div></div>'; }).join('') +
        '<p class="small">' + esc(ok ? t('ex_pass_d') : t('ex_tip_' + EX_PARTS.filter(function (k) { return EX.sc[k] != null; }).sort(function (a, b) { return EX.sc[a] - EX.sc[b]; })[0])) + '</p>' +
        '<p class="small muted">' + esc(t('ex_disclaimer')) + '</p><div class="row"><button class="btn primary" id="ex-again">' + esc(t('again')) + '</button><button class="btn" id="ex-home">' + esc(t('home')) + '</button></div></section>';
    }
    shell(html); bindB1();
    document.getElementById('back').onclick = function () { go('practice'); };
    var b;
    if ((b = document.getElementById('ex-go'))) b.onclick = function () { EX.step = 1; EX.i = 0; EX.pick = null; renderExam(); setTimeout(function () { if (EX.ls[0]) speak(EX.ls[0].pl); }, 300); };
    if ((b = document.getElementById('ex-say'))) b.onclick = function () { speak(EX.ls[EX.i].pl); };
    document.querySelectorAll('[data-o]').forEach(function (x) { x.onclick = function () {
      var list = part === 'listen' ? EX.ls : EX.gr, q = list[EX.i]; EX.pick = x.getAttribute('data-o');
      EX['n_' + part] = (EX['n_' + part] || 0) + (EX.pick === q.a ? 1 : 0); renderExam();
    }; });
    if ((b = document.getElementById('ex-next'))) b.onclick = function () {
      if (part === 'listen' || part === 'gram') {
        var list = part === 'listen' ? EX.ls : EX.gr;
        if (EX.i + 1 < list.length) { EX.i++; EX.pick = null; renderExam(); if (part === 'listen') setTimeout(function () { speak(EX.ls[EX.i].pl); }, 250); return; }
        EX.sc[part] = Math.round((EX['n_' + part] || 0) / list.length * 100);
      }
      EX.step++; EX.i = 0; EX.pick = null;
      if (EX_PARTS[EX.step - 1] === 'read' && EX.ru == null) EX.step++;
      if (EX.step > EX_PARTS.length) exFinish();
      renderExam(); window.scrollTo(0, 0);
    };
    document.querySelectorAll('.rd-q .opt').forEach(function (x) { x.onclick = function () { EX.rpick[+x.getAttribute('data-q')] = +x.getAttribute('data-k'); renderExam(); }; });
    if ((b = document.getElementById('ex-rcheck'))) b.onclick = function () { var q = U[EX.ru].read.q; EX.rdone = true; EX.sc.read = Math.round(q.filter(function (qq, qi) { return EX.rpick[qi] === qq.a; }).length / q.length * 100); renderExam(); };
    var ta = document.getElementById('ex-txt');
    if (ta && !EX.wres) { ta.oninput = function () { EX.txt = ta.value; var wc = document.getElementById('ex-wc'); if (wc) wc.textContent = exWriteScore(ta.value).w + ' ' + t('ex_words'); }; document.querySelectorAll('.pl-keys [data-k]').forEach(function (k) { k.onclick = function () { var p0 = ta.selectionStart || ta.value.length; ta.value = ta.value.slice(0, p0) + k.getAttribute('data-k') + ta.value.slice(ta.selectionEnd || p0); ta.focus(); ta.selectionStart = ta.selectionEnd = p0 + 1; ta.oninput(); }; }); }
    if ((b = document.getElementById('ex-wcheck'))) b.onclick = function () { EX.txt = ta.value; EX.wres = exWriteScore(EX.txt); EX.sc.write = EX.wres.score; renderExam(); };
    if ((b = document.getElementById('ex-ai'))) b.onclick = function () { EX.ai = { busy: true }; renderExam(); piAsk(EX.wt, EX.txt, function (r) { EX.ai = r; if (r.score != null) EX.sc.write = r.score; if (tab === 'exam') renderExam(); }); };
    if ((b = document.getElementById('ex-sai'))) b.onclick = function () { startMode('chat', { txt: 'B1: ' + EX.st.pl, open: EX.st.pl, lv: 'B1' }); };
    document.querySelectorAll('[data-r]').forEach(function (x) { x.onclick = function () { EX.sc.speak = +x.getAttribute('data-r'); EX.step++; exFinish(); renderExam(); window.scrollTo(0, 0); }; });
    if ((b = document.getElementById('ex-again'))) b.onclick = function () { exNew(); renderExam(); window.scrollTo(0, 0); };
    if ((b = document.getElementById('ex-home'))) b.onclick = function () { EX = null; go('home'); };
  }

  /* ---------- 3.10 Schreibwerkstatt (Pisanie): echte Texte wie in der B1-Prüfung ----------
     Selbst schreiben → Inhaltspunkte abhaken → Musterlösung vergleichen. Mit Konto korrigiert die KI (ps-chat, mode "write"):
     korrigierte Fassung, Fehler mit Erklärung, Punkte 0–100. Ohne KI zählt die einfache Prüfung (exWriteScore + Inhaltspunkte). */
  var PI = null;
  function piTask(id) { return (D.write || []).filter(function (w) { return w.id === id; })[0] || null; }
  function piWords(x) { return String(x || '').trim().split(/\s+/).filter(Boolean).length; }
  function piAsk(w, txt, cb) {
    if (!(A && A.uid)) return cb({ err: t('pi_ai_login') });
    if (!navigator.onLine) return cb({ err: t('chat_offline') });
    sbToken().then(function () { return sbFetch('/functions/v1/ps-chat', { method: 'POST', auth: true, body: { mode: 'write', text: String(txt).slice(0, 1500), task: w.pl, points: (w.pts || []).map(function (p) { return p[0]; }).join(' | '), level: 'A2', cefr: w.lv || 'B1', base: S.base, gender: S.gender === 'f' ? 'f' : 'm' } }); })
      .then(function (j) {
        if (!j || j.corrected == null) return cb({ err: t('pi_ai_old') });
        CH.used = j.used || CH.used; CH.limit = j.limit || CH.limit; markActive(); addXp(5); save(); cb(j);
      }, function (e) {
        cb({ err: e && e.status === 429 ? t('chat_limit') : e && e.status === 401 ? t('pi_ai_login') : e && (e.status === 503 || e.status === 400) ? t('pi_ai_old') : e && e.code === 'net' ? t('chat_offline') : t('pi_ai_err') });
      });
  }
  function piAiHtml(r, w) {
    if (r.busy) return '<p class="small muted" role="status">⏳ ' + esc(t('pi_ai_busy')) + '</p>';
    if (r.err) return '<p class="small" role="status" style="color:var(--bad)">' + esc(r.err) + '</p>';
    var pts = (w.pts || []).map(function (p, i) { return r.points && r.points[i] != null ? '<li class="' + (r.points[i] ? 'ok' : 'no') + '">' + (r.points[i] ? '✓ ' : '○ ') + esc(L(p.slice(1))) + '</li>' : ''; }).join('');
    return '<section class="stack pi-ai"><div class="row" style="justify-content:space-between;align-items:center"><b>' + esc(t('pi_score')) + '</b><b class="num" style="font-size:1.5rem">' + r.score + ' %</b></div><div class="bar"><i style="width:' + r.score + '%"></i></div>' +
      (r.praise ? '<p class="small">👍 ' + esc(r.praise) + '</p>' : '') + (pts ? '<ul class="ex-crit">' + pts + '</ul>' : '') +
      '<b>' + esc(t('pi_errs')) + '</b>' + (r.errors && r.errors.length ? '<ul class="pi-errs">' + r.errors.map(function (e) { return '<li><s lang="pl">' + esc(e.wrong) + '</s> → <b lang="pl">' + esc(e.right) + '</b>' + (e.why ? '<br><span class="small muted">' + esc(e.why) + '</span>' : '') + '</li>'; }).join('') + '</ul>' : '<p class="small">' + esc(t('pi_noerr')) + '</p>') +
      '<b>' + esc(t('pi_corr')) + '</b><div class="book pi-text" lang="pl">' + esc(r.corrected).replace(/\n/g, '<br>') + '</div>' +
      (r.tip ? '<p class="small">💡 ' + esc(r.tip) + '</p>' : '') + '</section>';
  }
  function piSave(id, score) {
    var wr = S.write = S.write || {}, o = wr[id] = wr[id] || { n: 0, best: 0 };
    o.n = (o.n | 0) + 1; o.best = Math.max(o.best | 0, score | 0); o.d = today(); o.txt = String(PI.txt).slice(0, 1500); save();
  }
  function renderWrite(id) {
    var html = '<button class="btn ghost" id="back" style="justify-self:start;padding-left:0">← ' + esc(t('back')) + '</button>', ws = D.write || [];
    if (!id || !piTask(id)) {
      PI = null;
      html += '<h1>📝 ' + esc(t('pi_title')) + ' <span class="badge">Beta</span></h1><p class="muted">' + esc(t('pi_intro')) + '</p><section class="stack">' + ws.map(function (w) {
        var o = S.write && S.write[w.id];
        return '<button class="card pi-item" data-pi="' + w.id + '"><div class="row" style="justify-content:space-between;align-items:center;flex-wrap:nowrap"><span class="badge">' + w.lv + '</span>' + (o ? '<span class="badge good num">' + (o.best ? o.best + ' %' : '✓') + '</span>' : '') + '</div><span>' + esc(L(w.d)) + '</span></button>';
      }).join('') + '</section>';
      shell(html);
      document.getElementById('back').onclick = function () { go('practice'); };
      document.querySelectorAll('[data-pi]').forEach(function (b) { b.onclick = function () { go('write', b.getAttribute('data-pi')); }; });
      return;
    }
    var w = piTask(id), prev = S.write && S.write[id];
    if (!PI || PI.id !== id) PI = { id: id, txt: '', done: false, self: {}, ai: null };
    var wc = piWords(PI.txt), loc = PI.done ? exWriteScore(PI.txt) : null;
    html += '<h1>📝 ' + esc(t('pi_title')) + '</h1><section class="card stack"><div class="row" style="gap:8px"><span class="badge">' + w.lv + '</span>' + (prev ? '<span class="small muted num">' + esc(t('pi_best')) + ': ' + (prev.best || 0) + ' % · ' + prev.n + '×</span>' : '') + '</div>' +
      '<p class="lt-pl" lang="pl">' + esc(w.pl) + '</p><p class="small muted">' + esc(L(w.d)) + '</p>' +
      '<b class="small">' + esc(t('pi_points')) + '</b><ul class="small pi-pts' + (PI.done ? ' done' : '') + '">' + w.pts.map(function (p, i) {
        return PI.done ? '<li><label class="pi-chk"><input type="checkbox" data-self="' + i + '"' + (PI.self[i] ? ' checked' : '') + '> <span><span lang="pl">' + esc(p[0]) + '</span> <span class="muted">(' + esc(L(p.slice(1))) + ')</span></span></label></li>' : '<li><span lang="pl">' + esc(p[0]) + '</span> <span class="muted">(' + esc(L(p.slice(1))) + ')</span></li>';
      }).join('') + '</ul>' +
      '<textarea id="pi-txt" rows="9" lang="pl" maxlength="1500" aria-label="' + esc(t('pi_title')) + '"' + (PI.done ? ' readonly' : '') + '>' + esc(PI.txt) + '</textarea>' + (PI.done ? '' : plKeys()) +
      '<p class="small muted num" id="pi-wc">' + wc + ' ' + esc(t('ex_words')) + ' · ' + esc(t('pi_min').replace('{n}', w.min)) + '</p>' +
      (PI.done ? '' : '<div class="row"><button class="btn primary" id="pi-check"' + (wc < 5 ? ' disabled' : '') + '>' + esc(t('pi_check')) + '</button>' + (prev && prev.txt ? '<button class="btn ghost" id="pi-last">' + esc(t('pi_last')) + '</button>' : '') + '</div>') + '</section>';
    if (PI.done) {
      html += '<section class="card stack"><b>' + esc(t('pi_self')) + '</b><ul class="ex-crit">' + loc.crit.filter(function (c) { return c[0] !== 'ex_w_len'; }).map(function (c) { return '<li class="' + (c[1] ? 'ok' : 'no') + '">' + (c[1] ? '✓ ' : '○ ') + esc(t(c[0])) + '</li>'; }).join('') +
        '<li class="' + (wc >= w.min ? 'ok' : 'no') + '">' + (wc >= w.min ? '✓ ' : '○ ') + esc(t('pi_min').replace('{n}', w.min)) + '</li></ul>' +
        (PI.ai ? piAiHtml(PI.ai, w) : A && A.uid ? '<button class="btn primary" id="pi-ai" style="justify-self:start">💬 ' + esc(t('pi_ai')) + '</button><p class="small muted">' + esc(t('pi_ai_d')) + '</p>' : '<p class="small muted">' + esc(t('pi_ai_login')) + '</p>') + '</section>' +
        '<section class="card stack"><details' + (PI.ai && !PI.ai.err && !PI.ai.busy ? '' : ' open') + '><summary style="cursor:pointer;font-weight:700">' + esc(t('pi_model')) + '</summary><div class="stack" style="margin-top:8px"><button class="btn" id="pi-say" style="justify-self:start">' + I.spk + esc(t('pi_listen')) + '</button>' +
        '<div class="book pi-text" lang="pl">' + esc(w.model).replace(/\n/g, '<br>') + '</div><details><summary class="small" style="cursor:pointer">' + esc(t('pi_tr')) + '</summary><p class="small muted">' + esc(L(w.mt)) + '</p></details></div></details></section>' +
        '<div class="row"><button class="btn" id="pi-again">↺ ' + esc(t('pi_again')) + '</button><button class="btn ghost" id="pi-list">' + esc(t('pi_list')) + '</button></div>';
    }
    shell(html);
    document.getElementById('back').onclick = function () { PI = null; go('write'); };
    var ta = document.getElementById('pi-txt'), b;
    if (ta && !PI.done) {
      ta.oninput = function () { PI.txt = ta.value; var n = piWords(ta.value), e = document.getElementById('pi-wc'); if (e) e.textContent = n + ' ' + t('ex_words') + ' · ' + t('pi_min').replace('{n}', w.min); var c = document.getElementById('pi-check'); if (c) c.disabled = n < 5; };
      document.querySelectorAll('.pl-keys [data-k]').forEach(function (k) { k.onclick = function () { var p0 = ta.selectionStart || ta.value.length; ta.value = ta.value.slice(0, p0) + k.getAttribute('data-k') + ta.value.slice(ta.selectionEnd || p0); PI.txt = ta.value; ta.focus(); ta.setSelectionRange(p0 + 1, p0 + 1); }; });
    }
    if ((b = document.getElementById('pi-last'))) b.onclick = function () { PI.txt = prev.txt; renderWrite(id); };
    if ((b = document.getElementById('pi-check'))) b.onclick = function () {
      PI.txt = ta.value; PI.done = true; var sc = exWriteScore(PI.txt).score; markActive(); addXp(10); piSave(id, Math.round(sc * 0.6 + (piWords(PI.txt) >= w.min ? 40 : 20 * piWords(PI.txt) / w.min))); renderWrite(id); window.scrollTo(0, 0);
    };
    document.querySelectorAll('[data-self]').forEach(function (x) { x.onchange = function () { PI.self[+x.getAttribute('data-self')] = x.checked; }; });
    if ((b = document.getElementById('pi-ai'))) b.onclick = function () { PI.ai = { busy: true }; renderWrite(id); piAsk(w, PI.txt, function (r) { if (!PI || PI.id !== id) return; PI.ai = r; if (r.score != null) { var o = S.write[id]; o.best = Math.max(o.best | 0, r.score); o.ai = r.score; save(); } if (tab === 'write') renderWrite(id); }); };
    if ((b = document.getElementById('pi-say'))) b.onclick = function () { speakSeq(w.model.replace(/([.!?])\s+/g, '$1\n').split('\n').filter(Boolean)); };
    if ((b = document.getElementById('pi-again'))) b.onclick = function () { PI = { id: id, txt: '', done: false, self: {}, ai: null }; renderWrite(id); };
    if ((b = document.getElementById('pi-list'))) b.onclick = function () { PI = null; go('write'); };
  }
  function exFinish() {
    if (EX.finished) return; EX.finished = true;
    var tot = exTotal(), ok = exPassed(), ex = S.exam = S.exam || {}, first = ok && !ex.passed;
    ex.n = (ex.n || 0) + 1; ex.best = Math.max(ex.best || 0, tot); ex.last = { d: today(), tot: tot, sc: EX.sc }; if (ok) ex.passed = today();
    addXp(first ? 150 : 40); markActive(); save(); toast('+' + (first ? 150 : 40) + ' XP');
  }
  /* ---------- Fehler melden (Vorschlag J): Text + Übungs-Kontext in public.ps_feedback, sonst per Mail ---------- */
  var APP_VER = '3.17', SITE = 'https://polski.arndt-software.de/', FB_MAIL = 'farndt691@gmail.com';
  function reportHtml(id) {
    return '<details class="report" id="' + id + '"><summary class="small">⚑ ' + esc(t('rep')) + '</summary><div class="stack" style="margin-top:8px">' +
      '<textarea maxlength="1000" rows="3" aria-label="' + esc(t('rep')) + '" placeholder="' + esc(t('rep_ph')) + '"></textarea>' +
      '<button type="button" class="btn" style="justify-self:start">' + esc(t('rep_send')) + '</button><p class="small muted" role="status"></p></div></details>';
  }
  function bindReport(id, ctx) {
    var el = document.getElementById(id); if (!el) return;
    var ta = el.querySelector('textarea'), b = el.querySelector('button'), st = el.querySelector('[role=status]');
    ta.onkeydown = function (e) { e.stopPropagation(); };
    b.onclick = function () {
      var msg = ta.value.trim(); if (!msg) { st.textContent = t('rep_empty'); return; }
      b.disabled = true; st.textContent = t('sync_busy');
      sbFetch('/rest/v1/ps_feedback', { method: 'POST', prefer: 'return=minimal', body: { msg: msg.slice(0, 1000), ctx: String(ctx).slice(0, 500), lang: S.base, ver: APP_VER } })
        .then(function () { st.textContent = t('rep_thanks'); ta.value = ''; b.disabled = false; },
          function () { b.disabled = false; copy(msg + '\n\n[' + ctx + ' · ' + APP_VER + ']'); st.innerHTML = esc(t('rep_fail')) + ' <a href="mailto:' + FB_MAIL + '?subject=Polski%20Szlak%20Feedback">' + FB_MAIL + '</a>'; });
    };
  }

  /* ---------- Teilen (Vorschlag K): Teilen-Menü des Geräts, sonst kopieren ---------- */
  function shareOut(text) {
    if (navigator.share) { navigator.share({ text: text }).catch(function (e) { if (!e || e.name !== 'AbortError') copy(text); }); return; }
    copy(text);
  }

  /* ---------- Konfetti bei Erfolgen (nicht bei „Bewegung reduzieren“) ---------- */
  function confetti() {
    try { if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return; } catch (e) {}
    var box = document.createElement('div'), cols = ['var(--red)', 'var(--amber)', 'var(--t-green)', 'var(--t-blue)', 'var(--t-yellow)'], h = '';
    box.className = 'confetti'; box.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < 46; i++) h += '<i style="left:' + Math.round(Math.random() * 100) + '%;background:' + cols[i % cols.length] + ';animation-delay:' + (Math.random() * 0.5).toFixed(2) + 's;animation-duration:' + (1.6 + Math.random() * 1.2).toFixed(2) + 's;transform:rotate(' + Math.round(Math.random() * 360) + 'deg)"></i>';
    box.innerHTML = h; document.body.appendChild(box);
    setTimeout(function () { if (box.parentNode) box.parentNode.removeChild(box); }, 3200);
  }

  /* ---------- Aufnehmen und vergleichen (zu Vorschlag L): eigene Stimme, danach das Vorbild ---------- */
  function recHtml() { return (window.MediaRecorder && navigator.mediaDevices && navigator.mediaDevices.getUserMedia) ? '<button type="button" class="btn ghost" id="rec" style="justify-self:start">● ' + esc(t('rec')) + '</button>' : ''; }
  function bindRec(text) {
    var b = document.getElementById('rec'); if (!b) return; var mr = null;
    b.onclick = function () {
      if (mr && mr.state === 'recording') { mr.stop(); return; }
      navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
        var chunks = []; mr = new MediaRecorder(stream);
        mr.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
        mr.onstop = function () {
          stream.getTracks().forEach(function (tr) { tr.stop(); });
          b.textContent = '● ' + t('rec');
          var url = URL.createObjectURL(new Blob(chunks, { type: mr.mimeType || 'audio/webm' })), au = new Audio(url);
          au.onended = function () { URL.revokeObjectURL(url); setTimeout(function () { speak(text); }, 300); };
          au.play().catch(function () { speak(text); });
        };
        mr.start(); b.textContent = '■ ' + t('rec_stop');
        setTimeout(function () { if (mr && mr.state === 'recording') mr.stop(); }, 6000);
      }, function () { toast(t('no_mic')); });
    };
  }

  /* ---------- Kurze Einführungs-Tour (einmalig, unter „Ich“ wiederholbar) ---------- */
  function startTour() {
    var steps = [['#cta', 'tour1'], ['.map-wrap', 'tour2'], ['.letter-card', 'tour3'], ['[data-nav="practice"]', 'tour4'], ['[data-nav="me"]', 'tour5']], i = 0;
    var old = document.getElementById('tour'); if (old) old.remove();
    var box = document.createElement('div'); box.id = 'tour'; box.className = 'tour card stack pop'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Tour');
    document.body.appendChild(box);
    function clear() { document.querySelectorAll('.tour-hl').forEach(function (e) { e.classList.remove('tour-hl'); }); }
    function end() { clear(); box.remove(); S.tour = true; save(); }
    function paint() {
      clear();
      var el = document.querySelector(steps[i][0]), last = i === steps.length - 1;
      if (el) { el.classList.add('tour-hl'); try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {} }
      box.innerHTML = '<span class="eyebrow num">' + (i + 1) + ' / ' + steps.length + '</span><p>' + esc(t(steps[i][1])) + '</p><div class="row"><button class="btn primary" id="tour-n">' + esc(last ? t('tour_done') : t('tour_next')) + '</button>' + (last ? '' : '<button class="btn ghost" id="tour-x">' + esc(t('tour_skip')) + '</button>') + '</div>';
      document.getElementById('tour-n').onclick = function () { if (last) end(); else { i++; paint(); } };
      var x = document.getElementById('tour-x'); if (x) x.onclick = end;
      try { document.getElementById('tour-n').focus({ preventScroll: true }); } catch (e) {}
    }
    paint();
  }

  function candoBox() {
    var done = routeIdx().map(function (i) { return U[i]; }).filter(function (u) { return S.boss[u.id]; }), nu = U[nextUnit()], ns = cityStep(nextUnit());
    var stats = t('cando_stats').replace('{w}', masteredCount()).replace('{s}', Object.keys(S.scenes).length).replace('{c}', done.length);
    return '<section class="card stack" id="cando"><h2>' + esc(t('cando')) + '</h2><p class="small muted num">' + esc(stats) + '</p>' +
      (done.length ? '<div class="list">' + done.map(function (u) { return '<div class="li"><span class="badge good">✓</span><div class="grow"><b>' + esc(u.city) + '</b><div class="small">' + esc(L(u.can)) + '</div></div></div>'; }).join('') + '</div>'
        : '<p class="small muted">' + esc(t('cando_empty')) + '</p>') +
      (ns ? '<p class="small"><b>' + esc(t('cando_next')) + ' (' + esc(nu.city) + '):</b> ' + esc(L(nu.can)) + '</p>' : '') + '</section>';
  }
  function voiceBox() {
    var vs = plVoices(), ios = isIOS(), and = /android/i.test(navigator.userAgent);
    return '<section class="card stack" id="voice"><h2>' + esc(t('vc')) + '</h2>' +
      '<div class="stack"><b>' + esc(t('vs_src')) + '</b><div class="seg" id="vs-src">' + segBtn('', t('vs_dev'), !S.vsrc) + segBtn('gosia', 'Gosia ♀', S.vsrc === 'gosia') + segBtn('darkman', 'Darek ♂', S.vsrc === 'darkman') + '</div>' +
      '<p class="small muted">' + esc(S.vsrc ? t('vs_on_d') : t('vs_d')) + '</p>' + (!S.vsrc && isApple() ? '<p class="small">🔕 ' + esc(t('vs_ios')) + '</p>' : '') + (AV && Object.keys(AV.native).length ? '<p class="small">🎙 ' + esc(t('vs_native').replace('{n}', Object.keys(AV.native).length)) + '</p>' : '') + (S.vsrc ? '<button class="btn" id="vs-test" style="justify-self:start">' + I.spk + esc(t('vs_test')) + '</button>' : '') + '</div>' +
      (S.vsrc ? '<p class="small"><b>' + esc(t('vs_dev_more')) + '</b></p>' : '') +
      (vs.length ? '<label class="fld">' + esc(t('vc_pick')) + '<select id="vc-sel"><option value=""' + (!S.voice ? ' selected' : '') + '>' + esc(t('vc_auto')) + '</option>' + vs.map(function (v) { return '<option value="' + esc(v.name) + '"' + (S.voice && S.voice === v.name ? ' selected' : '') + '>' + esc(v.name) + '</option>'; }).join('') + '</select></label>' +
        '<div class="row"><button class="btn" id="vc-test">' + I.spk + esc(t('vc_test')) + '</button><button class="btn ghost" id="vc-diag">' + esc(t('vc_diag')) + '</button></div><pre id="vc-out" class="vc-out" hidden></pre><p class="small muted">' + esc(t('vc_d')) + (isApple() ? ' ' + esc(t('vc_apple')) : '') + '</p>'
        : '<p class="small"><b>' + esc(t('vc_none')) + '</b></p><p class="small muted">' + esc(ios ? t('vc_ios') : and ? t('vc_and') : t('vc_pc')) + '</p><button class="btn ghost" id="vc-diag" style="justify-self:start">' + esc(t('vc_diag')) + '</button><pre id="vc-out" class="vc-out" hidden></pre>') + '</section>';
  }
  var VS_TEST = 'Kiedy mogę zacząć pracę?';
  function refreshVoiceBox() { var el = document.getElementById('voice'); if (!el) return; var tmp = document.createElement('div'); tmp.innerHTML = voiceBox(); el.replaceWith(tmp.firstChild); bindVoice(); }
  function bindVoice() {
    bindSeg('vs-src', function (v) { S.vsrc = v; save(); if (v) needAV(function () { refreshVoiceBox(); speak(VS_TEST); }); refreshVoiceBox(); });
    var vst = document.getElementById('vs-test'); if (vst) vst.onclick = function () { needAV(function () { speak(VS_TEST); }); };
    var sel = document.getElementById('vc-sel'); if (sel) sel.onchange = function () { S.voice = sel.value; save(); pickVoice(); };
    var vt = document.getElementById('vc-test'); if (vt) vt.onclick = function () { ttsSpeak('Dzień dobry! Miło mi cię poznać. Jak się masz?'); };
    var vd = document.getElementById('vc-diag'); if (vd) vd.onclick = function () {
      var out = document.getElementById('vc-out'); out.hidden = false; out.textContent = '…';
      ttsLog = []; ttsSpeak('Dzień dobry!');
      setTimeout(function () { var o = document.getElementById('vc-out'); if (o) { o.hidden = false; o.textContent = ttsDiag(); } }, 2500);
    };
  }
  var REM_DAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
  function remBox() {
    var r = S.rem || { days: [], time: '19:00' }, dn = t('dn').split(',');
    return '<section class="card stack" id="rem"><h2>' + esc(t('rem')) + '</h2><p class="small muted">' + esc(t('rem_d')) + '</p>' +
      '<div class="stack"><b>' + esc(t('rem_days')) + '</b><div class="row" id="rem-days">' + REM_DAYS.map(function (d, i) { return '<button type="button" class="chip" data-d="' + d + '" aria-pressed="' + (r.days.indexOf(d) >= 0) + '">' + esc(dn[i]) + '</button>'; }).join('') + '</div></div>' +
      '<label class="fld" style="max-width:160px">' + esc(t('rem_time')) + '<input type="time" id="rem-time" value="' + esc(r.time) + '"></label>' +
      '<button class="btn" id="rem-go" style="justify-self:start">📅 ' + esc(t('rem_btn')) + '</button></section>';
  }
  function bindRem() {
    var r = S.rem = S.rem || { days: [], time: '19:00' };
    document.querySelectorAll('#rem-days [data-d]').forEach(function (b) { b.onclick = function () { var d = b.getAttribute('data-d'), i = r.days.indexOf(d); if (i >= 0) r.days.splice(i, 1); else r.days.push(d); r.days.sort(function (a, c) { return REM_DAYS.indexOf(a) - REM_DAYS.indexOf(c); }); b.setAttribute('aria-pressed', String(i < 0)); save(); }; });
    document.getElementById('rem-time').onchange = function (e) { r.time = e.target.value || '19:00'; save(); };
    document.getElementById('rem-go').onclick = function () {
      var ics = C.icsReminder(r.days, r.time, t('rem_title'), t('rem_desc'), SITE, new Date());
      if (!ics) { toast(t('rem_none')); return; }
      var a = document.createElement('a'); a.href = 'data:text/calendar;charset=utf-8,' + encodeURIComponent(ics); a.download = 'polski-szlak-erinnerung.ics';
      document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); }, 100);
    };
  }
  var resetArmed = false;
  function renderMe() {
    var lv = C.levelFromXp(S.xp);
    var html = '<h1>' + esc(t('nav_me')) + '</h1>' +
      '<section class="card stack"><div class="row" style="justify-content:space-between"><b>' + esc(t('level')) + ' ' + lv.level + '</b><span class="small muted num">' + lv.into + ' / ' + lv.need + ' ' + t('xp') + '</span></div><div class="bar amber"><i style="width:' + (lv.into / lv.need * 100) + '%"></i></div>' +
      '<div class="stats3"><div class="stat"><b class="num">' + masteredCount() + '</b><span class="small muted">' + esc(t('mastered')) + '</span></div><div class="stat"><b class="num">' + C.totalDays(S.active) + '</b><span class="small muted">' + esc(t('total_days')) + '</span></div><div class="stat"><b class="num">' + C.weekStreak(S.active, S.goal, today()) + '</b><span class="small muted">' + esc(t('wk_streak')) + '</span></div></div></section>' +
      candoBox() + b1Box() + installBox() + syncBox() +
      '<section class="card stack"><h2>' + esc(t('settings')) + '</h2>' +
      '<div class="stack"><b>' + esc(t('base_lang')) + '</b><div class="seg" id="s-base">' + segBtn('de', 'Deutsch', S.base === 'de') + segBtn('en', 'English', S.base === 'en') + '</div></div>' +
      '<div class="stack"><b>' + esc(t('goal')) + '</b><div class="seg" id="s-goal">' + [2, 3, 4, 5, 7].map(function (n) { return segBtn(String(n), String(n), S.goal === n); }).join('') + '</div></div>' +
      '<div class="stack"><b>' + esc(t('diff')) + '</b><div class="seg" id="s-diff">' + ['easy', 'medium', 'hard'].map(function (k) { return segBtn(k, t('diff_' + k), S.diff === k); }).join('') + '</div><p class="small muted">' + esc(t('diff_' + S.diff + '_d')) + '</p></div>' +
      '<div class="stack"><b>' + esc(t('inp')) + '</b><div class="seg" id="s-inp">' + ['write', 'speak', 'tap'].map(function (k) { return segBtn(k, t('inp_' + k), S.input === k); }).join('') + '</div><p class="small muted">' + esc(t('inp_' + S.input + '_d')) + '</p>' + (S.input === 'tap' ? '<label class="row small"><input type="checkbox" id="s-autow"' + (S.autoWrite !== false ? ' checked' : '') + '> ' + esc(t('autow_set')) + '</label>' : '') + '</div>' +
      '<div class="stack"><b>' + esc(t('g_title')) + '</b><div class="seg" id="s-g">' + segBtn('m', t('g_m'), S.gender !== 'f') + segBtn('f', t('g_f'), S.gender === 'f') + '</div><p class="small muted">' + esc(t('g_d')) + '</p></div>' +
      '<label class="row"><input type="checkbox" id="s-free"' + (S.free ? ' checked' : '') + '> ' + esc(t('free_roam')) + '</label>' +
      '<button class="btn" id="s-place" style="justify-self:start">' + esc(t('placement')) + '</button><p class="small muted">' + esc(t('placement_d')) + '</p>' +
      '<div class="stack"><b>' + esc(t('len')) + '</b><div class="seg" id="s-len">' + segBtn('6', t('short'), S.len === 6) + segBtn('10', t('medium'), S.len === 10) + segBtn('15', t('long'), S.len === 15) + '</div></div>' +
      '<div class="stack"><b>' + esc(t('theme')) + '</b><div class="seg" id="s-theme">' + segBtn('auto', t('auto'), S.theme === 'auto') + segBtn('light', t('light'), S.theme === 'light') + segBtn('dark', t('dark'), S.theme === 'dark') + '</div></div>' +
      '<label class="row"><input type="checkbox" id="s-hard"' + (S.hardcore ? ' checked' : '') + '> ' + esc(t('hardcore')) + '</label>' +
      '<label class="row"><input type="checkbox" id="s-slow"' + (S.slow ? ' checked' : '') + '> ' + esc(t('slow')) + ' (TTS)</label></section>' +
      voiceBox() + remBox() +
      '<section class="card stack"><h2>' + esc(t('jokers')) + '</h2><div class="row"><span class="chip num">' + esc(t('j_5050')) + ' ' + S.jokers.five0 + '</span><span class="chip num">' + esc(t('j_hint')) + ' ' + S.jokers.hint + '</span><span class="chip num">' + esc(t('j_freeze')) + ' ' + S.jokers.freeze + '</span></div><p class="small muted">' + esc(t('jokers_d')) + '</p></section>' +
      safeBox() + adminBox() +
      '<section class="card"><details><summary class="small" style="cursor:pointer;font-weight:700">' + esc(t('bk_more')) + '</summary><div class="stack" style="margin-top:10px"><p class="small muted">' + esc(t('backup_d')) + '</p><textarea id="bk" aria-label="' + esc(t('backup')) + '">' + esc(JSON.stringify(S)) + '</textarea>' +
      '<div class="row"><button class="btn" id="bk-copy">' + esc(t('bk_copy')) + '</button><button class="btn" id="bk-restore">' + esc(t('restore')) + '</button></div></div></details></section>' +
      '<section class="card stack"><h2>' + esc(t('news')) + '</h2><p class="small muted">' + esc(t('news_ver')) + ' ' + esc(APP_VER) + '</p><button class="btn" id="news-open" style="justify-self:start">' + esc(t('news_all')) + ' →</button></section>' +
      '<section class="card stack"><h2>' + esc(t('rv_me')) + '</h2><p class="small">' + esc(t('rv_me_d')) + '</p><button class="btn" id="rv-link" style="justify-self:start">' + esc(t('rv_me_btn')) + '</button></section>' +
      '<section class="card stack"><h2>' + esc(t('about')) + '</h2><p class="small">' + esc(t('about_d')) + '</p><p class="small"><a href="impressum.html">' + esc(t('legal')) + '</a> · <a href="datenschutz.html">' + esc(t('privacy')) + '</a></p><button class="btn ghost" id="tour-again" style="justify-self:start;padding-left:0">' + esc(t('tour_again')) + '</button><p class="small muted">' + esc(t('rep_d')) + '</p>' + reportHtml('rep-me') + '<button class="btn" id="reset" style="justify-self:start;color:var(--bad)">' + esc(resetArmed ? t('reset_q') : t('reset')) + '</button></section>';
    shell(html); bindB1();
    bindSeg('s-base', function (v) { S.base = v; save(); renderMe(); });
    bindSeg('s-goal', function (v) { S.goal = +v; save(); renderMe(); });
    bindSeg('s-len', function (v) { S.len = +v; save(); renderMe(); });
    bindSeg('s-theme', function (v) { S.theme = v; save(); renderMe(); });
    bindSync(); bindRem(); bindVoice();
    var ib = document.getElementById('s-inst'); if (ib && ib.tagName === 'BUTTON') ib.onclick = doInstall;
    document.getElementById('s-hard').onchange = function (e) { S.hardcore = e.target.checked; save(); };
    document.getElementById('s-slow').onchange = function (e) { S.slow = e.target.checked; save(); };
    bindSeg('s-diff', function (v) { S.diff = v; save(); renderMe(); });
    var aw = document.getElementById('s-autow'); if (aw) aw.onchange = function (e) { S.autoWrite = e.target.checked; save(); };
    bindSeg('s-inp', function (v) { S.input = v; save(); renderMe(); });
    bindSeg('s-g', function (v) { S.gender = v; loadData(); save(); renderMe(); });
    document.getElementById('s-free').onchange = function (e) { S.free = e.target.checked; save(); };
    document.getElementById('s-place').onclick = function () { startMode('placement'); };
    document.getElementById('bk-copy').onclick = function () { copy(JSON.stringify(S)); };
    document.getElementById('bk-restore').onclick = function () {
      try { var o = JSON.parse(document.getElementById('bk').value); o = C.validateSave(o) ? o : C.repairSave(o); if (!o) throw 0; mergeIn(o); } catch (e) { toast(t('bad_backup')); }
    };
    bindSafe(); bindAdmin();
    bindReport('rep-me', 'Ich / allgemein');
    document.getElementById('news-open').onclick = function () { go('news'); };
    document.getElementById('rv-link').onclick = function () { shareOut(t('rv_me_share') + ' ' + SITE + '?review'); };
    document.getElementById('tour-again').onclick = function () { S.tour = false; save(); go('home'); };
    document.getElementById('reset').onclick = function () { if (!resetArmed) { resetArmed = true; renderMe(); return; } resetArmed = false; backup('reset'); S = fresh(); S.onboarded = false; loadData(); save(); render(); };
  }

  /* ---------- 3.2 Sicherungen (Ich → „Dein Fortschritt ist sicher“) ---------- */
  function mergeIn(o) { backup('restore'); S = Object.assign(fresh(), C.mergeSave(S, o)); S.onboarded = true; loadData(); fixUnlock(); save(); toast(t('restored')); render(); }
  function whyLabel(w) { return t('bk_w_' + w) === 'bk_w_' + w ? w : t('bk_w_' + w); }
  function safeBox() {
    var l = getBaks(), loc = S.base === 'en' ? 'en-GB' : 'de-DE', st = C.saveStats(S);
    return '<section class="card stack" id="safe"><h2>' + esc(t('bk_title')) + '</h2>' +
      '<p class="small">' + esc(A && A.uid ? t('bk_d_acc') : t('bk_d_local')) + '</p>' +
      (A && A.uid ? '' : '<p class="small"><b>' + esc(t('bk_acc_tip')) + '</b></p><button class="btn ghost" id="bk-acc" style="justify-self:start;padding-left:0">' + esc(t('sync_signup')) + ' →</button>') +
      '<p class="small muted num">' + esc(t('bk_now')) + ': ' + st.xp + ' XP · ' + st.words + ' ' + esc(t('bk_words')) + ' · ' + st.cities + ' ' + esc(t('bk_cities')) + '</p>' +
      (l.length ? '<details><summary class="small" style="cursor:pointer;font-weight:700">' + esc(t('bk_list')) + ' (' + l.length + ')</summary><ul class="bk-list">' + l.map(function (b, i) {
        var x = C.saveStats(b.d);
        return '<li><span class="small num">' + esc(new Date(b.t).toLocaleString(loc, { dateStyle: 'short', timeStyle: 'short' })) + ' · ' + esc(whyLabel(b.why)) + '<br>' + x.xp + ' XP · ' + x.words + ' ' + esc(t('bk_words')) + '</span><button class="btn" data-bk="' + i + '">' + esc(t('bk_get')) + '</button></li>';
      }).join('') + '</ul><p class="small muted">' + esc(t('bk_get_d')) + '</p></details>' : '') +
      '<div class="row"><button class="btn" id="bk-file">' + esc(t('bk_file')) + '</button><label class="btn" for="bk-in" style="cursor:pointer">' + esc(t('bk_load')) + '</label><input type="file" id="bk-in" accept="application/json,.json,.txt" hidden></div></section>';
  }
  function bindSafe() {
    var b = document.getElementById('bk-acc'); if (b) b.onclick = function () { var el = document.getElementById('sync'); if (el) el.scrollIntoView({ behavior: 'smooth' }); };
    document.querySelectorAll('[data-bk]').forEach(function (x) { x.onclick = function () { var e = getBaks()[+x.getAttribute('data-bk')]; if (e) mergeIn(e.d); }; });
    document.getElementById('bk-file').onclick = function () {
      var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(S)], { type: 'application/json' }));
      a.download = 'polski-szlak-sicherung-' + today() + '.json'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    };
    document.getElementById('bk-in').onchange = function (e) {
      var f = e.target.files && e.target.files[0]; if (!f) return;
      var r = new FileReader(); r.onload = function () { try { var o = JSON.parse(String(r.result)); o = C.validateSave(o) ? o : C.repairSave(o); if (!o) throw 0; mergeIn(o); } catch (er) { toast(t('bad_backup')); } }; r.readAsText(f);
    };
  }
  /* Start: Sicherung vom Stand der letzten Sitzung, vor jedem Versions-Update, beim Verlassen; Speicher dauerhaft anfordern */
  function startSafety() {
    if (S.appVer && S.appVer !== APP_VER) backup('update'); else backup('auto');
    if (S.appVer !== APP_VER) { S.appVer = APP_VER; saveLocal(); }
    try { if (navigator.storage && navigator.storage.persist && hasProgress(S)) navigator.storage.persisted().then(function (p) { if (!p) navigator.storage.persist(); }); } catch (e) {}
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') backup('auto'); });
    /* Zweiter Tab/zweites Fenster: dessen Fortschritt übernehmen statt ihn beim nächsten Speichern zu überschreiben */
    window.addEventListener('storage', function (e) {
      if (e.key !== KEY || !e.newValue) return;
      try { var o = JSON.parse(e.newValue); if (C.validateSave(o)) { S = Object.assign(fresh(), C.mergeSave(S, o)); loadData(); fixUnlock(); if (!G && !view) render(); } } catch (er) {}
    });
    if (RESCUE) { if (RESCUE !== 'lost') saveLocal(); setTimeout(function () { toast(t('rescue_' + RESCUE)); }, 600); }
  }

  /* ---------- 3.7.1 Rückmeldungen (nur Administratoren): Prüfmodus-Ergebnisse und „Fehler melden“ direkt in der App ----------
     Server: deploy/supabase_ps_admin.sql (RPC ps_feedback_admin prüft ps_admins). Für alle anderen bleibt der Bereich unsichtbar. */
  var ADM = { st: '', rows: null };
  function adminLoad() {
    if (!A || !A.uid || ADM.st === 'busy' || ADM.st === 'no') return;
    ADM.st = 'busy';
    sbToken().then(function () { return sbFetch('/rest/v1/rpc/ps_feedback_admin', { method: 'POST', auth: true, body: {} }); })
      .then(function (rows) { ADM.rows = Array.isArray(rows) ? rows : []; ADM.st = 'ok'; if (tab === 'me') renderMe(); },
        function () { ADM.st = 'no'; });
  }
  function adminBox() {
    if (!A || !A.uid) return '';
    if (ADM.st === '') { setTimeout(adminLoad, 0); return ''; }
    if (ADM.st !== 'ok') return '';
    var rows = ADM.rows, rv = rows.filter(function (r) { return /^review\|/.test(r.ctx || '') && !/^review\|(\?)?(\||$)/.test(r.ctx || ''); });
    var who = {}, bad = [], cur = {};
    try { rvItems().forEach(function (x) { cur[x.k] = x.pl; }); } catch (e) {}
    rv.forEach(function (r) { var n = (r.ctx.split('|')[1] || '').split(' ')[0], m = /^REVIEW ✓ (\d+)/.exec(r.msg); who[n] = who[n] || { ok: 0, bad: 0 }; if (m) who[n].ok += +m[1]; else { who[n].bad++; var k = (/\[([^\]]+)\]/.exec(r.msg) || [])[1]; bad.push({ d: r.created_at, n: n, k: k, msg: r.msg.replace(/^REVIEW ✗ \[[^\]]+\] /, ''), now: cur[k] || '' }); } });
    var rep = rows.filter(function (r) { return !/^review\|/.test(r.ctx || ''); }).slice(0, 20);
    var loc = S.base === 'en' ? 'en-GB' : 'de-DE', dt = function (x) { try { return new Date(x).toLocaleDateString(loc, { day: 'numeric', month: 'numeric' }); } catch (e) { return ''; } };
    return '<section class="card stack" id="adm"><h2>' + esc(t('adm_title')) + '</h2>' +
      '<p class="small">' + esc(t('adm_rev')) + ': ' + (Object.keys(who).length ? Object.keys(who).map(function (n) { return '<b>' + esc(n) + '</b> ✓ ' + who[n].ok + (who[n].bad ? ' · ✗ ' + who[n].bad : ''); }).join(' · ') : '–') + '</p>' +
      (bad.length ? '<details><summary class="small" style="cursor:pointer;font-weight:700">' + esc(t('adm_fix')) + ' (' + bad.length + ')</summary><ul class="small adm-list">' + bad.map(function (x) { return '<li><span class="muted num">' + esc(dt(x.d)) + ' · ' + esc(x.n) + ' · ' + esc(x.k || '') + '</span><br><span lang="pl">' + esc(x.msg) + '</span>' + (x.now ? '<br><span class="muted">' + esc(t('adm_now')) + ': </span><span lang="pl">' + esc(x.now) + '</span>' : '') + '</li>'; }).join('') + '</ul></details>' : '') +
      (rep.length ? '<details><summary class="small" style="cursor:pointer;font-weight:700">' + esc(t('adm_reports')) + ' (' + rep.length + ')</summary><ul class="small adm-list">' + rep.map(function (r) { return '<li><span class="muted num">' + esc(dt(r.created_at)) + ' · ' + esc(r.ctx || '') + ' · ' + esc(r.ver || '') + '</span><br>' + esc(r.msg) + '</li>'; }).join('') + '</ul></details>' : '') +
      '<div class="row"><button class="btn" id="adm-csv">' + esc(t('adm_csv')) + '</button><button class="btn ghost" id="adm-re">↻ ' + esc(t('adm_reload')) + '</button></div><p class="small muted">' + esc(t('adm_d')) + '</p></section>';
  }
  function bindAdmin() {
    var c = document.getElementById('adm-csv'); if (c) c.onclick = function () {
      var q = function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; };
      var csv = 'created_at,msg,ctx,lang,ver\n' + ADM.rows.slice().reverse().map(function (r) { return [r.created_at, r.msg, r.ctx, r.lang, r.ver].map(q).join(','); }).join('\n') + '\n';
      var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'ps_feedback-' + today() + '.csv'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    };
    var r = document.getElementById('adm-re'); if (r) r.onclick = function () { ADM.st = ''; adminLoad(); };
  }

  /* ---------- Geräte-Abgleich über das eigene Supabase (wie GeoQuest, gleiches Konto) ----------
     Freiwillig: ohne Anmeldung verlässt nichts das Gerät. Mit Anmeldung: Spielstand als JSON in public.ps_progress
     (nur eigene Zeile, RLS), beim Start/Wiederkommen/Speichern abgleichen. Zusammenführen statt überschreiben (C.mergeSave). */
  var SB_URL = 'https://supabase.arndt-software.de', SB_KEY = 'eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJpc3MiOiJzdXBhYmFzZSIsImlhdCI6MTc4NDgxMTAwMCwiZXhwIjo0OTQwNDg0NjAwLCJyb2xlIjoiYW5vbiJ9.kMAlX4dS_sXjH6dsLoICMKnwyHFLAAuEwum7zuJh2DQ', AUTH_KEY = 'polski_szlak_auth';
  var A = null; try { A = JSON.parse(localStorage.getItem(AUTH_KEY) || 'null'); } catch (e) {}
  var syncBusy = false, syncTimer = null, syncMsg = '', syncErr = '', syncDelArmed = false, syncRecovery = false, obSync = false;
  function saveAuth() { try { if (A) localStorage.setItem(AUTH_KEY, JSON.stringify(A)); else localStorage.removeItem(AUTH_KEY); } catch (e) {} }
  function sbFetch(path, o) {
    o = o || {}; var h = { apikey: SB_KEY, 'Content-Type': 'application/json' };
    if (o.auth && A) h.Authorization = 'Bearer ' + A.at; if (o.prefer) h.Prefer = o.prefer;
    return fetch(SB_URL + path, { method: o.method || 'GET', headers: h, body: o.body ? JSON.stringify(o.body) : undefined }).then(function (r) {
      return r.text().then(function (txt) {
        var j = null; try { j = txt ? JSON.parse(txt) : null; } catch (e) {}
        if (!r.ok) { var er = new Error((j && (j.msg || j.error_description || j.message || j.error)) || ('HTTP ' + r.status)); er.status = r.status; er.code = j && (j.error_code || j.code || j.error); throw er; }
        return j;
      });
    }, function () { var er = new Error('net'); er.code = 'net'; throw er; });
  }
  function setSession(j) {
    var u = j.user || {};
    A = { at: j.access_token, rt: j.refresh_token, exp: Date.now() + ((+j.expires_in || 3600) - 60) * 1000, email: u.email || (A && A.email) || '', uid: u.id || (A && A.uid) || '', last: A && A.last };
    saveAuth();
  }
  function sbToken() {
    if (!A) return Promise.reject(new Error('auth'));
    if (Date.now() < A.exp) return Promise.resolve();
    return sbFetch('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: A.rt } }).then(setSession, function (e) {
      if (e.status === 400 || e.status === 401) { A = null; saveAuth(); } throw e;
    });
  }
  function syncErrText(e) {
    var c = String((e && e.code) || ''), m = String((e && e.message) || '');
    if (c === 'net' || !navigator.onLine) return t('sync_err_net');
    if (c === 'invalid_credentials' || /invalid login/i.test(m)) return t('sync_err_cred');
    if (c === 'email_not_confirmed' || /not confirmed/i.test(m)) return t('sync_err_confirm');
    if (c === 'user_already_exists' || /already registered/i.test(m)) return t('sync_err_exists');
    if (c === 'weak_password' || (/password/i.test(m) && e.status === 422)) return t('sync_err_pw');
    if ((e && e.status === 429) || /rate limit/i.test(m)) return t('sync_err_rate');
    if ((e && (e.status === 504 || e.status === 500)) || /timed out|sending confirmation|smtp|mail/i.test(m)) return t('sync_err_mail');
    return t('sync_err') + ' (' + m.slice(0, 80) + ')';
  }
  function syncSoon() { if (!A) return; clearTimeout(syncTimer); syncTimer = setTimeout(syncNow, 4000); }
  function syncNow() {
    if (!A || !A.uid || syncBusy) return Promise.resolve();
    if (!navigator.onLine) { syncErr = t('sync_err_net'); refreshSyncBox(); return Promise.resolve(); }
    syncBusy = true; syncErr = ''; refreshSyncBox();
    var before = JSON.stringify(S);
    return sbToken().then(function () { return sbFetch('/rest/v1/ps_progress?select=data&user_id=eq.' + encodeURIComponent(A.uid), { auth: true }); })
      .then(function (rows) {
        var remote = rows && rows[0] && rows[0].data;
        if (remote && C.validateSave(remote)) { if (!A.last) backup('sync'); S = Object.assign(fresh(), C.mergeSave(S, remote)); loadData(); fixUnlock(); saveLocal(); }
        return sbFetch('/rest/v1/ps_progress?on_conflict=user_id', { method: 'POST', auth: true, prefer: 'resolution=merge-duplicates,return=minimal', body: { user_id: A.uid, data: S } });
      })
      .then(function () { A.last = Date.now(); saveAuth(); syncMsg = t('sync_done'); }, function (e) { syncErr = syncErrText(e); })
      .then(function () {
        syncBusy = false;
        if (JSON.stringify(S) !== before && !view) render(); else refreshSyncBox();
      });
  }
  function afterLogin(j) { setSession(j); syncMsg = ''; syncErr = ''; obSync = false; return syncNow().then(function () { if (!syncErr) toast(t('sync_merged').replace('{x}', S.xp)); render(); }); }
  /* iPhone/iPad: Die installierte App und Safari haben getrennte Speicher. Kommt man über den Mail-Link in Safari an
     und dort ist kein Fortschritt, zeigen wir, wie man den Fortschritt aus der App mitnimmt. */
  function appHintNeeded() { return isApple() && !isStandalone() && !hasProgress(S); }
  /* Rückkehr aus Bestätigungs- oder Passwort-Mail: Tokens stehen im #-Teil der Adresse */
  function sbFromHash() {
    var h = location.hash || ''; if (!/[#&](access_token|error)/.test(h)) return;
    var q = {}; h.slice(1).split('&').forEach(function (kv) { var i = kv.indexOf('='); if (i > 0) q[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1).replace(/\+/g, ' ')); });
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    if (q.error || q.error_description) { syncErr = t('sync_err') + ' (' + String(q.error_description || q.error).slice(0, 80) + ')'; if (S.onboarded) tab = 'me'; else obSync = true; return; }
    if (!q.access_token) return;
    A = { at: q.access_token, rt: q.refresh_token, exp: Date.now() + ((+q.expires_in || 3600) - 60) * 1000, email: '', uid: '' };
    syncRecovery = q.type === 'recovery'; if (S.onboarded) tab = 'me';
    sbFetch('/auth/v1/user', { auth: true }).then(function (u) { A.email = u.email || ''; A.uid = u.id || ''; saveAuth(); var hint = appHintNeeded(); return syncNow().then(function () { if (hint && !hasProgress(S)) { syncMsg = t('sync_app_hint'); if (!S.onboarded) obSync = true; } render(); }); },
      function (e) { A = null; saveAuth(); syncErr = syncErrText(e); refreshSyncBox(); });
  }
  function syncBox() {
    var h = '<section class="card stack" id="sync"><h2>' + esc(t('sync')) + '</h2>';
    if (A && A.uid) {
      h += '<p class="small">' + esc(t('sync_as')) + ' <b>' + esc(A.email) + '</b></p>' +
        '<p class="small muted" role="status">' + esc(syncBusy ? t('sync_busy') : syncErr || ((syncMsg ? syncMsg + ' · ' : '') + t('sync_last') + ': ' + (A.last ? new Date(A.last).toLocaleString(S.base === 'en' ? 'en-GB' : 'de-DE', { dateStyle: 'short', timeStyle: 'short' }) : t('sync_never')))) + '</p>' +
        (syncRecovery ? '<label class="fld">' + esc(t('sync_newpw')) + '<input type="password" id="sy-npw" autocomplete="new-password" minlength="8"></label><button class="btn primary" id="sy-setpw" style="justify-self:start">' + esc(t('sync_setpw')) + '</button>' : '') +
        '<div class="row"><button class="btn primary" id="sy-now"' + (syncBusy ? ' disabled' : '') + '>' + esc(t('sync_now')) + '</button><button class="btn" id="sy-out">' + esc(t('sync_logout')) + '</button></div>' +
        '<button class="btn ghost" id="sy-del" style="justify-self:start;color:var(--bad)">' + esc(syncDelArmed ? t('sync_del_q') : t('sync_del')) + '</button>';
    } else {
      h += '<p class="small muted">' + esc(t('sync_d')) + '</p>' +
        '<label class="fld">' + esc(t('sync_email')) + '<input type="email" id="sy-mail" autocomplete="email" inputmode="email"></label>' +
        '<label class="fld">' + esc(t('sync_pw')) + '<input type="password" id="sy-pw" autocomplete="current-password" minlength="8"></label>' +
        '<div class="row"><button class="btn primary" id="sy-in"' + (syncBusy ? ' disabled' : '') + '>' + esc(t('sync_login')) + '</button><button class="btn" id="sy-up"' + (syncBusy ? ' disabled' : '') + '>' + esc(t('sync_signup')) + '</button></div>' +
        '<button class="btn ghost" id="sy-forgot" style="justify-self:start;padding-left:0">' + esc(t('sync_forgot')) + '</button>' +
        (syncErr || syncMsg ? '<p class="small" role="status">' + esc(syncErr || syncMsg) + '</p>' : '') +
        '<p class="small">' + esc(t('sync_keep')) + '</p><p class="small muted">' + esc(t('sync_shared')) + ' <a href="datenschutz.html">' + esc(t('privacy')) + '</a></p>';
    }
    return h + '</section>';
  }
  function refreshSyncBox() {
    updateNet();
    var el = document.getElementById('sync'); if (!el) return;
    var keep = {}; ['sy-mail', 'sy-pw', 'sy-npw'].forEach(function (id) { var i = document.getElementById(id); if (i) keep[id] = i.value; });
    var tmp = document.createElement('div'); tmp.innerHTML = syncBox(); el.replaceWith(tmp.firstChild);
    Object.keys(keep).forEach(function (id) { var i = document.getElementById(id); if (i) i.value = keep[id]; });
    bindSync();
  }
  function bindSync() {
    function $(id) { return document.getElementById(id); }
    function creds() { return { email: ($('sy-mail').value || '').trim(), password: $('sy-pw').value || '' }; }
    function fail(e) { syncBusy = false; syncErr = syncErrText(e); syncMsg = ''; refreshSyncBox(); }
    function busy() { syncBusy = true; syncErr = ''; syncMsg = ''; refreshSyncBox(); }
    var redirect = encodeURIComponent(location.origin + location.pathname);
    if ($('sy-in')) $('sy-in').onclick = function () {
      var c = creds(); if (!c.email || !c.password) return;
      busy(); sbFetch('/auth/v1/token?grant_type=password', { method: 'POST', body: c }).then(function (j) { syncBusy = false; return afterLogin(j); }, fail);
    };
    if ($('sy-up')) $('sy-up').onclick = function () {
      var c = creds(); if (!c.email) return; if (c.password.length < 8) { syncErr = t('sync_err_pw'); refreshSyncBox(); return; }
      busy(); sbFetch('/auth/v1/signup?redirect_to=' + redirect, { method: 'POST', body: c }).then(function (j) {
        syncBusy = false;
        if (j && j.access_token) return afterLogin(j);
        if (j && Array.isArray(j.identities) && !j.identities.length) syncErr = t('sync_err_exists'); else syncMsg = t('sync_mail_sent');
        refreshSyncBox();
      }, fail);
    };
    if ($('sy-forgot')) $('sy-forgot').onclick = function () {
      var c = creds(); if (!c.email) { $('sy-mail').focus(); return; }
      busy(); sbFetch('/auth/v1/recover?redirect_to=' + redirect, { method: 'POST', body: { email: c.email } }).then(function () { syncBusy = false; syncMsg = t('sync_reset_sent'); refreshSyncBox(); }, fail);
    };
    if ($('sy-now')) $('sy-now').onclick = function () { syncNow(); };
    if ($('sy-setpw')) $('sy-setpw').onclick = function () {
      var pw = $('sy-npw').value || ''; if (pw.length < 8) { syncErr = t('sync_err_pw'); refreshSyncBox(); return; }
      sbToken().then(function () { return sbFetch('/auth/v1/user', { method: 'PUT', auth: true, body: { password: pw } }); })
        .then(function () { syncRecovery = false; syncErr = ''; syncMsg = t('sync_pw_saved'); refreshSyncBox(); }, fail);
    };
    if ($('sy-out')) $('sy-out').onclick = function () {
      var at = A && A.at; clearTimeout(syncTimer);
      if (at) fetch(SB_URL + '/auth/v1/logout', { method: 'POST', headers: { apikey: SB_KEY, Authorization: 'Bearer ' + at } }).catch(function () {});
      A = null; saveAuth(); syncMsg = ''; syncErr = ''; syncDelArmed = false; syncRecovery = false; refreshSyncBox();
    };
    if ($('sy-del')) $('sy-del').onclick = function () {
      if (!syncDelArmed) { syncDelArmed = true; refreshSyncBox(); return; }
      syncDelArmed = false;
      sbToken().then(function () { return sbFetch('/rest/v1/ps_progress?user_id=eq.' + encodeURIComponent(A.uid), { method: 'DELETE', auth: true }); })
        .then(function () { var at = A.at; clearTimeout(syncTimer); fetch(SB_URL + '/auth/v1/logout', { method: 'POST', headers: { apikey: SB_KEY, Authorization: 'Bearer ' + at } }).catch(function () {}); A = null; saveAuth(); syncMsg = t('sync_deleted'); refreshSyncBox(); }, fail);
    };
  }
  window.addEventListener('online', function () { syncNow(); });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && A && (!A.last || Date.now() - A.last > 60000)) syncNow(); });

  /* ---------- Als App installieren: einmaliger Hinweis + Bereich unter „Ich“ ---------- */
  var instEvt = null;
  function isStandalone() { try { return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch (e) { return false; } }
  function isIOS() { return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
  function installBox() {
    var body = isStandalone() ? '<p class="small muted">' + esc(t('inst_done')) + '</p>' :
      (instEvt ? '<button class="btn primary" id="s-inst" style="justify-self:start">' + esc(t('inst_btn')) + '</button><p class="small muted">' + esc(t('inst_d')) + '</p>' :
        '<p class="small muted" id="s-inst">' + esc(isIOS() ? t('inst_ios') : (/macintosh/i.test(navigator.userAgent) && !/chrome|chromium|edg|firefox/i.test(navigator.userAgent)) ? t('inst_mac') : t('inst_other')) + '</p><p class="small muted">' + esc(t('inst_d')) + '</p>');
    return '<section class="card stack" id="inst"><h2>' + esc(t('inst')) + '</h2>' + body + '</section>';
  }
  function doInstall() {
    if (!instEvt) { go('me'); var el = document.getElementById('inst'); if (el) el.scrollIntoView(); return; }
    var e = instEvt; e.prompt(); e.userChoice.then(function () { instEvt = null; if (document.getElementById('inst')) renderMe(); }, function () {});
  }
  function refreshInstallBox() { if (document.getElementById('inst')) renderMe(); }
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); instEvt = e; refreshInstallBox(); });
  window.addEventListener('appinstalled', function () { instEvt = null; S.instHint = true; save(); refreshInstallBox(); });
  /* Einmalig 2 Sekunden einblenden, nicht in der installierten App, nicht während der Einstufung beim ersten Start */
  function installHint() {
    if (S.instHint || !S.onboarded || isStandalone() || !hasProgress(S) || G) return;   /* 3.9: erst nach der ersten Runde, nie mitten im Spiel */
    S.instHint = true; save();
    var el = document.createElement('button'); el.className = 'inst-hint'; el.type = 'button';
    el.textContent = '📲 ' + t('inst_hint'); el.onclick = function () { el.remove(); doInstall(); };
    document.body.appendChild(el);
    setTimeout(function () { el.classList.add('out'); setTimeout(function () { el.remove(); }, 400); }, 2000);
  }

  /* ---------- Meine Wörter ---------- */
  function renderMyWords() {
    var html = '<button class="btn ghost" id="back" style="justify-self:start;padding-left:0">← ' + esc(t('back')) + '</button><h1>' + esc(t('mywords')) + '</h1>' +
      '<section class="card stack"><label class="fld">' + esc(t('pl')) + '<input type="text" id="mw-pl" autocomplete="off" lang="pl"></label>' +
      '<label class="fld">' + esc(t('meaning')) + '<input type="text" id="mw-m" autocomplete="off"></label><button class="btn primary" id="mw-add">' + esc(t('add')) + '</button></section>' +
      '<section class="card">' + (S.custom.length ? '<div class="list">' + S.custom.map(function (w, i) {
        return '<div class="li"><button class="icon-btn" data-say="' + esc(w[0]) + '" aria-label="' + esc(t('listen_again')) + '">' + I.spk + '</button><div class="grow"><div class="pl-word">' + esc(w[0]) + '</div><div class="small muted">' + esc(meaning(w)) + '</div></div><button class="icon-btn" data-del="' + i + '" aria-label="' + esc(t('delete')) + '">' + I.x + '</button></div>';
      }).join('') + '</div>' : '<p class="muted">' + esc(t('mywords_empty')) + '</p>') + '</section>' +
      (S.custom.length >= 4 ? '<button class="btn primary block" id="mw-practice">' + esc(t('practice_mine')) + '</button>' : '');
    shell(html);
    document.getElementById('back').onclick = function () { go('practice'); };
    document.getElementById('mw-add').onclick = function () {
      var p = document.getElementById('mw-pl').value.trim(), m = document.getElementById('mw-m').value.trim();
      if (!p || !m) return; S.custom.push([p, m, m]); save(); renderMyWords();
    };
    document.querySelectorAll('[data-say]').forEach(function (b) { b.onclick = function () { speak(b.getAttribute('data-say')); }; });
    document.querySelectorAll('[data-del]').forEach(function (b) { b.onclick = function () { var i = +b.getAttribute('data-del'), n = S.custom.length; S.custom.splice(i, 1); delete S.cards['my:' + i];
      for (var j = i + 1; j < n; j++) { if (S.cards['my:' + j]) S.cards['my:' + (j - 1)] = S.cards['my:' + j]; else delete S.cards['my:' + (j - 1)]; delete S.cards['my:' + j]; } save(); renderMyWords(); }; });
    var pr = document.getElementById('mw-practice'); if (pr) pr.onclick = function () { startMode('mine'); };
  }

  /* ---------- Wortschatz: alle Wörter aus den Lektionen nachschlagen (Suche tippen oder sprechen) ---------- */
  var lexAll = false, lexQ = '';
  function lexSource() {
    return allWords().filter(function (x) { return x.u < 0 || (lexAll ? isOpen(x.u) : !!S.cards[x.id]); });
  }
  function lexMatch(list, query) {
    var q = C.norm(query, true); if (!q) return list;
    var hay = function (x) { return [C.norm(x.w[0], true), C.norm(meaning(x.w), true)]; };
    var hits = list.filter(function (x) { return hay(x).some(function (h) { return h.indexOf(q) >= 0; }); });
    /* Gesprochene Sätze: wenn der ganze Text nichts findet, die einzelnen Wörter suchen */
    var parts = q.split(' ').filter(function (p) { return p.length >= 3; });
    if (!hits.length && parts.length > 1) hits = list.filter(function (x) { return hay(x).some(function (h) { return parts.some(function (p) { return h.indexOf(p) >= 0; }); }); });
    return hits;
  }
  function lexRows(list) {
    var groups = [], cur = null;
    list.forEach(function (x) { if (!cur || cur.u !== x.u) { cur = { u: x.u, items: [] }; groups.push(cur); } cur.items.push(x); });
    return groups.map(function (g) {
      return '<section class="card"><span class="eyebrow">' + esc(g.u < 0 ? t('mywords') : U[g.u].city + ' · ' + cityName(U[g.u])) + '</span><div class="list">' + g.items.map(function (x) {
        var c = S.cards[x.id], b = c ? c.box : 0, dots = '';
        for (var i = 1; i <= C.MASTERED_BOX; i++) dots += '<i class="' + (b >= i ? 'on' : '') + '"></i>';
        return '<div class="li"><button class="icon-btn" data-say="' + esc(x.w[0]) + '" aria-label="' + esc(t('listen_again')) + '">' + I.spk + '</button>' +
          '<div class="grow"><div class="pl-word" lang="pl">' + esc(x.w[0]) + '</div><div class="small muted">' + esc(meaning(x.w)) + '</div></div><span class="box-dots" aria-hidden="true">' + dots + '</span></div>';
      }).join('') + '</div></section>';
    }).join('');
  }
  function renderLex() {
    var Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
    var html = '<button class="btn ghost" id="back" style="justify-self:start;padding-left:0">← ' + esc(t('back')) + '</button><h1>' + esc(t('lex')) + '</h1>' +
      '<section class="card stack"><input type="search" id="lex-q" class="lex-q" autocomplete="off" enterkeyhint="search" placeholder="' + esc(t('lex_ph')) + '" aria-label="' + esc(t('lex_ph')) + '" value="' + esc(lexQ) + '">' +
      (Rec ? '<div class="row"><button class="btn" id="lex-mic-pl" style="flex:1">' + I.mic + esc(t('lex_mic_pl')) + '</button><button class="btn" id="lex-mic-x" style="flex:1">' + I.mic + esc(t('lex_mic_x')) + '</button></div>' : '') +
      '<p id="lex-heard" class="small muted" aria-live="polite"' + (Rec ? '' : ' hidden') + '></p>' +
      '<div class="seg" id="lex-f">' + segBtn('seen', t('lex_seen'), !lexAll) + segBtn('all', t('lex_all'), lexAll) + '</div></section>' +
      '<p class="small muted num" id="lex-n"></p><div class="stack" id="lex-list"></div>';
    shell(html);
    var inp = document.getElementById('lex-q');
    function draw() {
      var src = lexSource(), hits = lexMatch(src, lexQ), box = document.getElementById('lex-list');
      document.getElementById('lex-n').textContent = hits.length === 1 ? t('lex_one') : t('lex_count').replace('{n}', hits.length);
      if (!src.length) box.innerHTML = '<p class="muted">' + esc(t('lex_empty')) + '</p>';
      else if (!hits.length) box.innerHTML = '<p class="muted">' + esc(t('lex_none')) + '</p>' + (!lexAll && lexMatch(allWords().filter(function (x) { return x.u >= 0 && isOpen(x.u); }), lexQ).length ? '<button class="btn" id="lex-more">' + esc(t('lex_more')) + '</button>' : '');
      else box.innerHTML = lexRows(hits);
      box.querySelectorAll('[data-say]').forEach(function (b) { b.onclick = function () { speak(b.getAttribute('data-say')); }; });
      var more = document.getElementById('lex-more'); if (more) more.onclick = function () { lexAll = true; renderLex(); };
    }
    inp.oninput = function () { lexQ = inp.value; draw(); };
    document.getElementById('back').onclick = function () { go('practice'); };
    document.querySelectorAll('#lex-f button').forEach(function (b) { b.onclick = function () { lexAll = b.getAttribute('data-v') === 'all'; renderLex(); }; });
    function listen(lang, btn) {
      var heard = document.getElementById('lex-heard');
      try {
        var rec = new Rec(); rec.lang = lang; rec.interimResults = false; rec.maxAlternatives = 1;
        btn.disabled = true; heard.textContent = t('lex_listen');
        rec.onresult = function (e) { var s = e.results[0][0].transcript || ''; heard.textContent = t('you_said') + ': ' + s; inp.value = lexQ = s; draw(); };
        rec.onerror = function () { heard.textContent = t('no_mic'); };
        rec.onend = function () { btn.disabled = false; if (heard.textContent === t('lex_listen')) heard.textContent = ''; };
        rec.start();
      } catch (e) { btn.disabled = false; heard.textContent = t('no_mic'); }
    }
    if (Rec) {
      var bp = document.getElementById('lex-mic-pl'), bx = document.getElementById('lex-mic-x');
      bp.onclick = function () { listen('pl-PL', bp); };
      bx.onclick = function () { listen(S.base === 'en' ? 'en-GB' : 'de-DE', bx); };
    }
    draw();
  }

  /* ================================================================
     Fragen bauen
     ================================================================ */
  var R = Math.random;
  function distractors(x, pool, n, field) {
    var key = function (y) { return field === 'pl' ? y.w[0] : meaning(y.w); };
    var mine = key(x), seen = {}; seen[C.norm(mine)] = 1;
    var out = [];
    C.shuffle(pool, R).forEach(function (y) { var k = key(y); if (out.length < n && !seen[C.norm(k)]) { seen[C.norm(k)] = 1; out.push(k); } });
    return out;
  }
  function qMC(x, pool, dir) {
    if (dir === 'pl2x') return { type: 'mc', id: x.id, ask: t('choose_meaning'), big: x.w[0], say: x.w[0], a: meaning(x.w), opts: C.shuffle([meaning(x.w)].concat(distractors(x, pool, diff().opts - 1, 'm')), R) };
    return { type: 'mc', id: x.id, ask: t('choose_pl'), big: meaning(x.w), a: x.w[0], say: null, sayAfter: x.w[0], opts: C.shuffle([x.w[0]].concat(distractors(x, pool, diff().opts - 1, 'pl')), R) };
  }
  function qListen(x, pool) { return { type: 'mc', id: x.id, ask: t('hear'), big: '', say: x.w[0], hideText: true, reveal: x.w[0], a: meaning(x.w), opts: C.shuffle([meaning(x.w)].concat(distractors(x, pool, diff().opts - 1, 'm')), R) }; }
  function qDictate(x) { return { type: 'type', id: x.id, ask: t('dictate'), big: '', say: x.w[0], hideText: true, reveal: x.w[0] + ' = ' + meaning(x.w), a: x.w[0] }; }
  function qTranslate(s) { return { type: 'type', id: null, ask: t('translate_pl'), big: L([s[1], s[2]]), a: s[0] }; }
  function qType(x) { return { type: 'type', id: x.id, ask: t('type_pl'), big: meaning(x.w), a: x.w[0] }; }
  function qBuild(s, extra) {
    var tk = C.tokens(s[0]);
    if (!extra && diff().extraTiles) { var others = []; U.forEach(function (u) { u.sentences.forEach(function (x) { if (x[0] !== s[0]) others = others.concat(C.tokens(x[0])); }); }); extra = C.sample(others.filter(function (w) { return tk.indexOf(w) < 0; }), diff().extraTiles, R); }
    var pool = tk.concat(extra || []);
    return { type: 'build', id: null, ask: t('build_pl'), big: L([s[1], s[2]]), a: s[0], tiles: C.shuffle(pool, R) };
  }
  function qCloze(s, unitWords) {
    var tk = C.tokens(s[0]), cand = [];
    tk.forEach(function (w, i) { if (C.norm(w).length >= 3) cand.push(i); });
    var idx = cand[Math.floor(R() * cand.length)], ans = tk[idx].replace(/[.,!?]/g, '');
    var others = C.shuffle(unitWords.map(function (x) { return x.w[0]; }).filter(function (w) { return w.indexOf(' ') < 0 && C.norm(w) !== C.norm(ans); }), R).slice(0, 3);
    var shown = tk.map(function (w, i) { return i === idx ? '___' + (w.match(/[.,!?]+$/) || [''])[0] : w; }).join(' ');
    if (diff().clozeType) return { type: 'type', id: null, ask: t('fill'), sentence: shown, sub: L([s[1], s[2]]), a: ans, sayAfter: s[0], alt: others };
    return { type: 'mc', id: null, ask: t('fill'), sentence: shown, sub: L([s[1], s[2]]), a: ans, sayAfter: s[0], opts: C.shuffle([ans].concat(others), R) };
  }
  /* Verb-Aspekt (Vorschlag M): vollendet / unvollendet im Satz */
  function qAspect(c) { return { type: 'mc', id: null, plOpts: true, ask: t('aspect_q') + ' (' + c.base + ')', sentence: c.s, sub: L(c.tr), a: c.a, opts: C.shuffle(c.opts.slice(), R), explain: t(c.pf ? 'asp_pf' : 'asp_ipf') + ': ' + L(c.why), sayAfter: c.s.replace('___', c.a) }; }
  /* Brief selbst lesen: polnischer Satz ohne Übersetzung, Frage in der Basissprache */
  function qLetter(x) { var l = letterLines('letter')[x.l]; return { type: 'mc', id: null, fixed: true, ask: L(x.q), sentence: l.pl, say: l.pl, a: L(x.o[0]), opts: C.shuffle(x.o.map(L), R), explain: L(l.tr) }; }
  function qCase(c) { if (diff().clozeType) return { type: 'type', id: null, ask: t('case_q') + ' (' + c.base + ')', sentence: c.s, sub: L(c.tr), a: c.a, alt: c.opts, explain: L(c.case) + ': ' + L(c.why), sayAfter: c.s.replace('___', c.a) }; return { type: 'mc', id: null, ask: t('case_q') + ' (' + c.base + ')', sentence: c.s, sub: L(c.tr), a: c.a, opts: C.shuffle(c.opts.slice(), R), explain: L(c.case) + ': ' + L(c.why), sayAfter: c.s.replace('___', c.a) }; }
  function qPrice() {
    var n = 1 + Math.floor(R() * 99), w = C.priceWords(n), opts = [n], guard = 0;
    while (opts.length < 4 && guard++ < 50) { var m = Math.max(1, Math.min(99, n + [-10, -2, -1, 1, 2, 10, 11, -11, 20][Math.floor(R() * 9)])); if (opts.indexOf(m) < 0) opts.push(m); }
    return { type: 'mc', id: null, ask: t('price_q'), big: '', say: w, hideText: true, reveal: w, a: n + ' zł', opts: C.shuffle(opts, R).map(function (o) { return o + ' zł'; }) };
  }
  function qSound(sd) {
    var others = C.shuffle(D.sounds.filter(function (o) { return o.g !== sd.g; }), R).slice(0, 2).map(function (o) { return o[S.base]; });
    return { type: 'mc', id: null, ask: t('sound_q') + ' „' + sd.g + '“', big: sd.ex, say: sd.ex, sub: L(sd.exm), a: sd[S.base], opts: C.shuffle([sd[S.base]].concat(others), R) };
  }
  function qHearWord(pool) {
    var x = pool[Math.floor(R() * pool.length)];
    return { type: 'mc', id: x.id, ask: t('hear_word'), big: '', say: x.w[0], hideText: true, reveal: x.w[0] + ' = ' + meaning(x.w), a: x.w[0], opts: C.shuffle([x.w[0]].concat(distractors(x, pool, 3, 'pl')), R) };
  }
  function qWho(p) {
    var names = D.culture.people.map(function (x) { return x.name; }).filter(function (n) { return n !== p.name; });
    return { type: 'mc', id: null, ask: t('whoami'), clues: p.clues.map(L), shown: 1, a: p.name, opts: C.shuffle([p.name].concat(C.sample(names, Math.max(3, diff().opts - 1), R)), R), sayAfter: p.name };
  }
  function qTF(s) { return { type: 'mc', id: null, ask: t('tf'), big: L([s[1], s[2]]), small: true, a: s[0] ? t('t_true') : t('t_false'), opts: [t('t_true'), t('t_false')], explain: L([s[3], s[4]]), fixed: true }; }
  function qHL(set) {
    var pr = C.hlPair(set.items, R); if (!pr) return null; var hi = pr[0][1] > pr[1][1] ? pr[0] : pr[1];
    return { type: 'mc', id: null, ask: L(set.q), big: '', a: hi[0], opts: [pr[0][0], pr[1][0]], fixed: true, plOpts: true, explain: pr[0][0] + ': ' + pr[0][1].toLocaleString(S.base) + ' · ' + pr[1][0] + ': ' + pr[1][1].toLocaleString(S.base) + ' ' + L(set.unit) };
  }
  function qOrder(evts) { return { type: 'order', id: null, ask: t('tap_order'), items: C.shuffle(evts, R) }; }
  function qPin(pl) { return { type: 'pin', id: null, ask: t('tap_map'), big: pl.name, sub: pl.desc, target: pl }; }
  function qLetters(x) { return { type: 'type', id: x.id, ask: t('letters_q'), big: C.scramble(x.w[0].toUpperCase(), R).split('').join(' '), bigPl: true, sub: meaning(x.w), a: x.w[0] }; }
  function placesAll() { return D.culture.places.map(function (p) { return { name: p[0], desc: L([p[1], p[2]]), lon: p[3], lat: p[4] }; }).concat(routeIdx().map(function (i) { var u = U[i]; return { name: u.city, desc: cityName(u), lon: u.lon, lat: u.lat }; })); }
  function qSpell(x, pool) {
    var word = x.w[0], bad = C.misspell(word, diff().opts - 1, R, pool.map(function (y) { return y.w[0]; }));
    var rules = {}; bad.forEach(function (b) { rules[b.rule] = 1; });
    var why = Object.keys(rules).map(function (k) { return t('rule_' + k); }).join(' ');
    return { type: 'mc', id: x.id, ask: t('spell_q'), big: meaning(x.w), say: S.diff === 'hard' ? null : word, a: word, opts: C.shuffle([word].concat(bad.map(function (b) { return b.w; })), R), plOpts: true, explain: why, sayAfter: word };
  } /* PATCH005 */
  function qSpeak(s) { return { type: 'speak', id: null, ask: t('speak_tap'), big: s[0], sub: L([s[1], s[2]]), a: s[0] }; }

  function mixedFor(list, pool, n) {
    var qs = [], items = C.shuffle(list, R);
    for (var i = 0; i < n; i++) {
      var x = items[i % items.length], k = C.pickKind(S.diff, R());
      if (k === 'pl2x') qs.push(qMC(x, pool, 'pl2x'));
      else if (k === 'x2pl') qs.push(qMC(x, pool, 'x2pl'));
      else if (k === 'listen') qs.push(qListen(x, pool));
      else if (k === 'dictate') qs.push(qDictate(x));
      else qs.push(qType(x));
    }
    return qs;
  }
  function learnSentences(u, pick) {
    var ws = pick.map(function (x) { return C.norm(String(x.w[0]).replace(/[?!.,]/g, '')); }).filter(function (w) { return w.length > 1; });
    var sc = u.sentences.map(function (s2) { var n = C.norm(s2[0]); return { s: s2, hit: ws.filter(function (w) { return n.indexOf(w) >= 0; }).length, len: C.tokens(s2[0]).length }; });
    return C.shuffle(sc, R).sort(function (a, b) { return (b.hit - a.hit) || (a.len - b.len); }).slice(0, 2).map(function (x) { return x.s; });
  }
  function sentencesOf(uis) { var s = []; uis.forEach(function (ui) { s = s.concat(U[ui].sentences); }); return s; }

  /* ================================================================
     Modi starten
     ================================================================ */
  var lastMode = null;
  function startMode(mode, ui) {
    if (RAW.cultLazy && CU_MODES.indexOf(mode) >= 0) return needCult(function () { startMode(mode, ui); });
    lastMode = { m: mode, ui: ui };
    var n = S.len, u = ui != null ? U[ui] : null, list = ui != null ? wordsOf(ui) : null, pool = poolOpen(), qs;
    if (pool.length < 8) pool = pool.concat(wordsOf(Math.min(1, U.length - 1)));
    if (mode === 'learn') {
      var newOnes = list.filter(function (x) { return !S.cards[x.id]; }), pick = (newOnes.length ? newOnes : C.shuffle(list, R)).slice(0, 6);
      qs = pick.map(function (x) { return { type: 'card', id: x.id, big: x.w[0], sub: meaning(x.w), say: x.w[0] }; });
      /* 3.5.1: Schwer = schon beim Kennenlernen selbst schreiben statt nur antippen */
      if (S.diff === 'hard') qs = qs.concat(C.shuffle(pick, R).map(function (x) { return qMC(x, list, 'x2pl'); })).concat(C.shuffle(pick, R).slice(0, 4).map(qType));
      else qs = qs.concat(C.shuffle(pick, R).map(function (x) { return qMC(x, list, 'pl2x'); })).concat(C.shuffle(pick, R).slice(0, 3).map(function (x) { return S.diff === 'medium' ? qListen(x, list) : qMC(x, list, 'x2pl'); }));
      /* 3.13: gleich von Anfang an kurze Sätze – zwei Sätze der Stadt, die die neuen Wörter enthalten: erst ansehen/anhören, dann selbst bauen */
      learnSentences(u, pick).forEach(function (s2) { qs.push({ type: 'card', id: null, ask: t('learn_sent'), big: s2[0], sub: L([s2[1], s2[2]]), say: s2[0], small: true, bigPl: true }); qs.push(qBuild(s2)); });
      return runGame({ title: t('learn'), qs: qs, unit: ui });
    }
    /* 3.1.2: Abfragen nur mit Wörtern, die man schon kennengelernt hat (sonst erst „Neue Wörter“) */
    if (mode === 'quiz' || mode === 'listen' || mode === 'type' || mode === 'match') {
      var known = list.filter(function (x) { return S.cards[x.id]; });
      if (known.length < 4) { toast(t('learn_first')); return startMode('learn', ui); }
      if (mode === 'quiz') return runGame({ title: t('quiz'), qs: mixedFor(known, list, n), unit: ui });
      if (mode === 'listen') return runGame({ title: t('listen'), qs: C.shuffle(known, R).slice(0, n).map(function (x) { return qListen(x, list); }), unit: ui });
      if (mode === 'type') return runGame({ title: t('type'), qs: C.shuffle(known, R).slice(0, n).map(qType), unit: ui });
      return runMatch(known, ui);
    }
    if (mode === 'build') return runGame({ title: t('build'), qs: C.shuffle(u.sentences, R).map(function (s) { return qBuild(s); }), unit: ui });
    if (mode === 'cloze') return runGame({ title: t('cloze'), qs: C.shuffle(u.sentences, R).map(function (s) { return qCloze(s, list); }), unit: ui });
    if (mode === 'speak') return runGame({ title: t('speak'), qs: u.sentences.map(qSpeak), unit: ui });
    if (mode === 'wait') return go('city', ui);
    /* 3.9 Tagesrunde (ca. 5 Minuten): fällige Wörter, eine Hörfrage, eine Schreibfrage, ein Satz zum Bauen */
    if (mode === 'dayround') {
      var dd = today(), known = allWords().filter(function (x) { return S.cards[x.id]; });
      if (known.length < 4) { toast(t('learn_first')); return startMode('learn', nextUnit()); }
      var dueW = known.filter(function (x) { return C.isDue(S.cards[x.id], dd); });
      var base = pickWeighted(dueW.length >= 4 ? dueW : known, 6, function (x) { var c = S.cards[x.id]; return (C.isDue(c, dd) ? 3 : 1) * (C.MASTERED_BOX + 1 - Math.min(c.box | 0, C.MASTERED_BOX)); });
      var qd = mixedFor(base, poolOpen().concat(known), base.length);
      var rest = known.filter(function (x) { return base.indexOf(x) < 0; }), lw = rest.length ? rest[Math.floor(R() * rest.length)] : base[0];
      qd.push(qListen(lw, known));
      var tw = pickWeighted(known, 1, function (x) { return C.MASTERED_BOX + 1 - Math.min(S.cards[x.id].box | 0, C.MASTERED_BOX); })[0], tq = qType(tw); tq.forceWrite = true; qd.push(tq);
      var cu = U[nextUnit()]; if (cu && cu.sentences && cu.sentences.length) qd.push(qBuild(cu.sentences[Math.floor(R() * cu.sentences.length)]));
      return runGame({ title: t('dr_title'), qs: qd, dayround: true });
    }
    /* 3.8 Wiederholungs-Check nach einem Szlak: 20 gemischte Wörter aus allen Städten dieses Szlak */
    if (mode === 'szcheck') {
      var rr = ui || 1, pc = []; szlakUnits(rr).forEach(function (i) { pc = pc.concat(wordsOf(i).filter(function (x) { return S.cards[x.id]; })); });
      if (pc.length < 4) { toast(t('learn_first')); return go('home'); }
      var pk = pickWeighted(pc, Math.min(20, pc.length), function (x) { return C.MASTERED_BOX + 1 - Math.min(S.cards[x.id].box | 0, C.MASTERED_BOX); });
      return runGame({ title: t('sz_check') + ' · Szlak ' + rr, qs: mixedFor(pk, pc, pk.length), szcheck: rr });
    }
    /* 3.6 Schreibtraining: alle bisher gelernten Wörter, ohne Antwortvorgaben. Zuerst fällige, dann knifflige (Fehlerheft), dann wenig gefestigte */
    if (mode === 'writeall') {
      var td = today(), mine = allWords().filter(function (x) { return S.cards[x.id]; });
      if (mine.length < 4) { toast(t('learn_first')); return go('home'); }
      /* 3.6.2: jedes Mal andere Wörter – gewichtete Zufallsauswahl statt fester Rangfolge. Fällige, knifflige und wenig
         gefestigte Wörter kommen öfter dran, die Wörter der letzten Runde seltener. */
      var last = S.wLast || [], weight = function (x) { var c = S.cards[x.id]; return (C.isDue(c, td) ? 3 : 1) * (S.mistakes.indexOf(x.id) >= 0 ? 2 : 1) * (C.MASTERED_BOX + 1 - Math.min(c.box | 0, C.MASTERED_BOX)) * (last.indexOf(x.id) >= 0 ? 0.25 : 1); };
      var wl = pickWeighted(mine, Math.max(n, 10), weight);
      S.wLast = wl.map(function (x) { return x.id; }); save();
      return runGame({ title: t('writeall'), qs: C.shuffle(wl, R).map(function (x) { var q = qType(x); q.forceWrite = true; return q; }) });
    }
    /* 3.5: fällige Wörter einer Stadt – nur diese bringen Wörter Richtung „sicher“ (Wiederholung mit Abstand) */
    if (mode === 'due') {
      var dl = list.filter(function (x) { return C.isDue(S.cards[x.id], today()); });
      if (!dl.length) { toast(t('due_none_city')); return go('city', ui); }
      return runGame({ title: t('due_city') + ' · ' + u.city, qs: mixedFor(C.shuffle(dl, R).slice(0, Math.max(n, 8)), list, Math.min(Math.max(n, 8), dl.length)), unit: ui });
    }
    if (mode === 'ripen') {
      var rl = ripenList(ui); if (!rl.length) { toast(t('ripe_wait')); return go('city', ui); }
      rl = C.shuffle(rl, R).slice(0, Math.max(n, 6));
      return runGame({ title: t('ripen') + ' · ' + u.city, qs: mixedFor(rl, list, Math.min(n, Math.max(rl.length, 4))), unit: ui });
    }
    if (mode === 'scene') return runScene(ui);
    if (mode === 'read') { tab = 'read'; view = null; polUI = false; return renderRead(ui); }
    if (mode === 'dialog') { tab = 'dialog'; view = null; polUI = false; return renderDialog(ui); }
    if (mode === 'boss') {
      var bc = diff().boss, ss = C.shuffle(u.sentences, R);
      qs = mixedFor(list, list, bc.n - 4).concat(ss.slice(0, 2).map(function (s) { return S.diff === 'easy' ? qBuild(s) : qTranslate(s); })).concat(ss.slice(2, 4).map(function (s) { return qCloze(s, list); }));
      return runGame({ title: t('boss') + ' · ' + u.city, qs: C.shuffle(qs, R), unit: ui, boss: true, lives: bc.lives, pass: bc.pass });
    }
    if (mode === 'themes') { tab = 'themes'; return renderThemes(); }
    if (mode === 'exam') { go('exam'); return; }
    if (mode === 'pisanie') { go('write', ui != null && typeof ui === 'string' ? ui : null); return; }
    if (mode === 'chat') { tab = 'chat'; view = null; polUI = false; return renderChat(ui != null ? ui : null); }
    if (mode === 'themelearn' || mode === 'themeq') {
      var th = themeById(curTheme); if (!th) return go('themes');
      var tw = themeWords(th);
      if (mode === 'themelearn') {
        var nw = tw.filter(function (x) { return !S.cards[x.id]; }), tp = (nw.length ? nw : C.shuffle(tw, R)).slice(0, 6);
        qs = tp.map(function (x) { return { type: 'card', id: x.id, big: x.w[0], sub: meaning(x.w), say: x.w[0] }; }).concat(C.shuffle(tp, R).map(function (x) { return qMC(x, tw, 'pl2x'); })).concat(C.shuffle(tp, R).slice(0, 3).map(function (x) { return qMC(x, tw, 'x2pl'); }));
        return runGame({ title: L(th.t), qs: qs, back: 'themes', rerun: function () { curTheme = th.id; startMode('themelearn'); } });
      }
      var ts = tw.filter(function (x) { return S.cards[x.id]; }); if (ts.length < 4) ts = tw;
      return runGame({ title: L(th.t), qs: mixedFor(ts, tw, n), back: 'themes', rerun: function () { curTheme = th.id; startMode('themeq'); } });
    }
    if (mode === 'conj') { tab = 'conj'; return renderConj(); }
    if (mode === 'conjgo') return runGame({ title: t('conj'), qs: conjQs(n), rerun: function () { startMode('conjgo'); }, back: 'conj' });
    if (mode === 'wr3') { var w3 = S.mistakes.map(byId).filter(Boolean).slice(0, 3); if (!w3.length) return go('home'); return runGame({ title: t('wr_title'), qs: mixedFor(w3, pool.concat(w3), 6) }); }
    if (mode === 'welcome') {
      var wsrc = allWords().filter(function (x) { return S.cards[x.id]; }).sort(function (a, b) { return S.cards[a.id].box - S.cards[b.id].box; }).slice(0, 5);
      if (wsrc.length < 2) wsrc = pool.slice(0, 5);
      return runGame({ title: t('wb_title'), qs: mixedFor(wsrc, pool.concat(wsrc), 5) });
    }
    if (mode === 'review' || mode === 'mistakes' || mode === 'mine') {
      var src;
      if (mode === 'review') { src = dueList(); if (!src.length) { toast(t('no_due')); src = allWords().filter(function (x) { return S.cards[x.id]; }).sort(function (a, b) { return S.cards[a.id].box - S.cards[b.id].box; }); if (!src.length) src = pool; } }
      else if (mode === 'mistakes') { src = S.mistakes.map(byId).filter(Boolean); if (!src.length) { toast(t('empty_mistakes')); return; } }
      else { src = S.custom.map(function (w, i) { return { id: 'my:' + i, w: w, u: -1 }; }); }
      /* 3.6.3: nicht mehr immer die ersten (Warszawa zuerst), sondern gewichtet ausgelost: lange überfällige, knifflige und
         wenig gefestigte Wörter öfter, die der letzten Runde seltener */
      var td2 = today(), lastR = S.rLast || [];
      src = pickWeighted(src, Math.max(n, 6), function (x) {
        var c = S.cards[x.id] || {}, over = c.due && c.due < td2 ? Math.min(C.daysSince ? 1 + Math.max(0, (Date.parse(td2) - Date.parse(c.due)) / 864e5) : 2, 8) : 1;
        return over * (S.mistakes.indexOf(x.id) >= 0 ? 2 : 1) * (C.MASTERED_BOX + 1 - Math.min(c.box | 0, C.MASTERED_BOX)) * (lastR.indexOf(x.id) >= 0 ? 0.25 : 1);
      });
      if (mode === 'review') { S.rLast = src.map(function (x) { return x.id; }); save(); }
      return runGame({ title: t(mode === 'mine' ? 'mywords' : mode), qs: mixedFor(src, mode === 'mine' ? src : pool.concat(src), Math.min(n, Math.max(src.length, 4))) });
    }
    if (mode === 'daily') {
      var d = today(), r0 = C.rng('daily-' + d), saved = R; R = r0;
      var src2 = C.sample(pool, 8, r0), sents = sentencesOf(openUnits());
      qs = src2.slice(0, 6).map(function (x, i) { return i % 2 ? qMC(x, pool, 'x2pl') : qListen(x, pool); }).concat(C.sample(sents, 2, r0).map(function (s) { return qBuild(s); }))
        .concat([qTF(D.culture.tf[Math.floor(r0() * D.culture.tf.length)]), qWho(D.culture.people[Math.floor(r0() * D.culture.people.length)])]);
      R = saved;
      return runGame({ title: t('daily'), qs: qs, daily: d });
    }
    if (mode === 'blitz') return runGame({ title: t('blitz'), qs: mixedFor(pool, pool, 80).filter(function (q) { return q.type === 'mc'; }), timer: diff().blitz });
    if (mode === 'spell') { var need = diff().opts - 1, sp = pool.filter(function (x) { return C.spellWorthy(x.w[0]) && C.misspell(x.w[0], need, C.rng(x.w[0])).length >= need; }); return runGame({ title: t('spell'), qs: C.sample(sp, Math.min(n, sp.length), R).map(function (x) { return qSpell(x, pool); }) }); }
    if (mode === 'survival') return runGame({ title: t('survival'), qs: mixedFor(pool, pool, 300).filter(function (q) { return q.type === 'mc'; }), lives: 3, survival: S.diff === 'hard' ? 6 : (S.diff === 'medium' ? 8 : 12) });
    if (mode === 'whoami') return runGame({ title: t('whoami'), qs: C.sample(D.culture.people, Math.min(n, 6), R).map(qWho) });
    if (mode === 'tf') return runGame({ title: t('tf'), qs: C.sample(D.culture.tf, Math.min(n, D.culture.tf.length), R).map(qTF) });
    if (mode === 'timeline') { qs = []; for (var ti = 0; ti < 4; ti++) qs.push(qOrder(C.sample(D.culture.timeline, S.diff === 'hard' ? 5 : 4, R))); return runGame({ title: t('timeline'), qs: qs }); }
    if (mode === 'pin') return runGame({ title: t('pin'), qs: C.sample(placesAll(), Math.min(n, 8), R).map(qPin) });
    if (mode === 'hl') { qs = []; for (var hi2 = 0; hi2 < Math.min(n, 10); hi2++) { var qh = qHL(D.culture.hl[hi2 % D.culture.hl.length]); if (qh) qs.push(qh); } return runGame({ title: t('hl'), qs: qs }); }
    if (mode === 'literki') return runGame({ title: t('literki'), qs: C.sample(pool.filter(function (x) { return x.w[0].indexOf(' ') < 0 && x.w[0].length >= 4 && x.w[0].length <= 10; }), Math.min(n, 8), R).map(qLetters) });
    if (mode === 'placement') {
      qs = [];
      /* 3.1.2: 3 Fragen pro Stadt (1× Auswahl, 2× Schreiben), alle müssen stimmen – zwei bekannte Wörter reichen nicht mehr zum Überspringen */
      routeIdx().forEach(function (i) { var w = C.sample(wordsOf(i), 3, R); [qMC(w[0], wordsOf(i), 'x2pl'), qType(w[1]), qType(w[2])].forEach(function (q) { q.city = i; qs.push(q); }); });
      return runGame({ title: t('placement'), qs: qs, placement: true });
    }
    if (mode === 'aspect') return runGame({ title: t('aspect'), qs: C.shuffle(D.aspects, R).slice(0, Math.min(n, D.aspects.length)).map(qAspect) });
    if (mode === 'letterquiz') return runGame({ title: t('lq'), qs: C.shuffle(D.letterQuiz, R).map(qLetter), letterQuiz: true, back: 'letter' });
    if (mode === 'cases') return runGame({ title: t('cases'), qs: C.shuffle(D.cases, R).slice(0, Math.min(n, D.cases.length)).map(qCase) });
    if (mode === 'sounds') {
      qs = C.shuffle(D.sounds, R).slice(0, 6).map(qSound);
      for (var k = 0; k < 4; k++) qs.push(qHearWord(pool));
      return runGame({ title: t('sounds'), qs: C.shuffle(qs, R) });
    }
    if (mode === 'prices') { qs = []; for (var p = 0; p < n; p++) qs.push(qPrice()); return runGame({ title: t('prices'), qs: qs }); }
    if (mode === 'memo_w' || mode === 'memo_p' || mode === 'memo_y') return runMemo(mode);
    if (mode === 'twister') return runGame({ title: t('twister'), qs: C.sample(D.twisters, Math.min(6, D.twisters.length), R).map(qSpeak) });
    if (mode === 'duel') { tab = 'duel'; return renderDuelSetup(); }
    if (mode === 'face') { tab = 'face'; return renderFaceSetup(); }
    if (mode === 'polacy') return needPolacy(function () { tab = 'polacy'; renderPolacy(); });
    if (mode === 'mywords') { tab = 'mywords'; return renderMyWords(); }
    if (mode === 'lex') { tab = 'lex'; return renderLex(); }
  }

  /* ---------- Nach Thema (3.0): dieselben Lektionen aus Szlak 1, Szlak 2 und den Paketen, nach Alltagsthema gebündelt ---------- */
  var cityBack = null, curTheme = null;
  function themeById(id) { return (D.themes || []).filter(function (x) { return x.id === id; })[0] || null; }
  function themeUnits(th) { return th.u.map(function (id) { for (var i = 0; i < U.length; i++) if (U[i].id === id) return i; return -1; }).filter(function (i) { return i >= 0; }); }
  function themeWords(th) { var a = []; themeUnits(th).forEach(function (i) { a = a.concat(wordsOf(i)); }); return a; }
  function renderThemes(id) {
    var th = id ? themeById(id) : null, html;
    if (!th) {
      html = '<button class="btn ghost" id="back" style="justify-self:start;padding-left:0">← ' + esc(t('home')) + '</button><h1>' + esc(t('themes')) + '</h1><p class="muted">' + esc(t('themes_intro')) + '</p><section class="stack">' +
        (D.themes || []).map(function (x) {
          var ws = themeWords(x), m = masteredCount(ws), seen = ws.filter(function (w) { return S.cards[w.id]; }).length;
          return '<button class="card theme-card" data-th="' + esc(x.id) + '"><span class="theme-ico" aria-hidden="true">' + esc(x.ico) + '</span><span class="stack grow" style="gap:4px;text-align:left"><b>' + esc(L(x.t)) + '</b>' +
            '<span class="small muted">' + esc(themeUnits(x).map(function (i) { return U[i].pack ? cityName(U[i]) : U[i].city; }).join(' · ')) + '</span>' +
            '<span class="bar"><i style="width:' + (ws.length ? seen / ws.length * 100 : 0) + '%"></i></span><span class="small muted num">' + esc(t('theme_stats').replace('{n}', ws.length).replace('{s}', seen).replace('{m}', m)) + '</span></span></button>';
        }).join('') + '</section>';
      shell(html);
      document.getElementById('back').onclick = function () { go('home'); };
      document.querySelectorAll('[data-th]').forEach(function (b) { b.onclick = function () { go('themes', b.getAttribute('data-th')); }; });
      return;
    }
    var ws = themeWords(th), seen = ws.filter(function (w) { return S.cards[w.id]; }).length, fresh = ws.length - seen;
    html = '<button class="btn ghost" id="back" style="justify-self:start;padding-left:0">← ' + esc(t('themes')) + '</button><div class="row"><span class="theme-ico" aria-hidden="true">' + esc(th.ico) + '</span><h1>' + esc(L(th.t)) + '</h1></div>' +
      '<p class="small muted num">' + esc(t('theme_stats').replace('{n}', ws.length).replace('{s}', seen).replace('{m}', masteredCount(ws))) + '</p>' +
      '<section class="tiles">' + tileBtn('themelearn', t('theme_learn'), t('theme_learn_d'), fresh ? '<span class="badge num">' + fresh + '</span>' : '<span class="badge good">✓</span>') + tileBtn('themeq', t('theme_quiz'), t('theme_quiz_d')) + '</section>' +
      '<section class="card"><span class="eyebrow">' + esc(t('theme_lessons')) + '</span><div class="list">' + themeUnits(th).map(function (i) {
        var u = U[i], l = wordsOf(i), m = masteredCount(l), lab = u.pack ? t('pack') : 'Szlak ' + szlakOf(i);
        return '<button class="li linkish theme-lesson" data-tu="' + i + '" style="width:100%"><span aria-hidden="true">' + (u.pack ? esc(u.ico) : blaze(u.trail)) + '</span><span class="grow" style="text-align:left"><b>' + esc(u.pack ? cityName(u) : u.city) + '</b> <span class="small muted">· ' + esc(L(u.title)) + '</span>' +
          '<span class="row small muted num" style="flex-wrap:nowrap"><span class="badge">' + esc(lab) + '</span>' + (isOpen(i) ? '' : '<span class="badge">🔒</span>') + (S.boss[u.id] ? '<span class="badge good">✓</span>' : '') + '<span class="bar" style="flex:1"><i style="width:' + (m / l.length * 100) + '%"></i></span>' + m + '/' + l.length + '</span></span></button>';
      }).join('') + '</div></section><p class="small muted">' + esc(t('theme_note')) + '</p>';
    shell(html);
    document.getElementById('back').onclick = function () { go('themes'); };
    document.querySelectorAll('[data-tu]').forEach(function (b) { b.onclick = function () { cityBack = th.id; var i = +b.getAttribute('data-tu'); tab = 'city'; view = null; polUI = false; render(i); window.scrollTo(0, 0); }; });
    document.querySelectorAll('[data-mode]').forEach(function (b) { b.onclick = function () { curTheme = th.id; startMode(b.getAttribute('data-mode')); }; });
  }

  /* ---------- KI-Gespräch (3.1): Rollenspiel zur Szene einer Stadt, über die eigene Supabase-Funktion ps-chat ----------
     Nur mit Konto (Tageslimit pro Konto) und online. Der KI-Schlüssel liegt auf dem Server, nie in der App. */
  var CH = { ui: null, msgs: [], busy: false, err: '', used: 0, limit: 0, avail: null, talk: true };
  function chatScenario(ui) {
    if (ui && typeof ui === 'object') return { txt: ui.txt, lv: ui.lv || 'A2', open: ui.open };
    if (ui == null || !U[ui]) return { txt: t('chat_free_sc'), lv: szlakOf(nextUnit()) >= 2 ? 'A2' : 'A1', open: 'Cześć! Jak się masz?' };
    var u = U[ui], sc = u.scene;
    return { txt: (u.pack ? cityName(u) : u.city) + ': ' + L(u.title) + (sc ? ' – ' + L(sc.intro) : ''), lv: szlakOf(ui) >= 3 && !u.pack ? 'B1' : u.pack || szlakOf(ui) >= 2 ? 'A2' : 'A1', open: sc ? sc.steps[0].npc[0] : 'Cześć! Jak się masz?' };
  }
  function chatReset(ui) { CH.ui = ui; CH.err = ''; CH.msgs = [{ role: 'assistant', content: chatScenario(ui).open }]; }
  function renderChat(arg) {
    if (arg !== undefined && arg !== CH.ui) chatReset(arg); else if (!CH.msgs.length) chatReset(CH.ui);
    var logged = A && A.uid, html = '<button class="btn ghost" id="back" style="justify-self:start;padding-left:0">← ' + esc(t('back')) + '</button><h1>' + esc(t('chat')) + ' <span class="badge">Beta</span></h1>';
    if (!navigator.onLine) html += '<section class="card"><p>' + esc(t('chat_offline')) + '</p></section>';
    else if (!logged) html += '<section class="card stack"><p>' + esc(t('chat_login')) + '</p><button class="btn primary" id="ch-login" style="justify-self:start">' + esc(t('sync_login')) + ' →</button></section>';
    else if (CH.avail === false) html += '<section class="card"><p>' + esc(t('chat_soon')) + '</p></section>';
    else {
      var sc = chatScenario(CH.ui), opts = '<option value="">' + esc(t('chat_free')) + '</option>' + openUnits().map(function (i) { return '<option value="' + i + '"' + (i === CH.ui ? ' selected' : '') + '>' + esc((U[i].pack ? cityName(U[i]) : U[i].city) + ' – ' + L(U[i].title)) + '</option>'; }).join('');
      html += '<section class="card stack"><label class="fld">' + esc(t('chat_sc')) + '<select id="ch-sc">' + opts + '</select></label><p class="small muted">' + esc(sc.txt) + ' · ' + esc(t('chat_lv')) + ' ' + sc.lv + '</p></section>' +
        '<section class="stack chat-log" id="ch-log" aria-live="polite">' + CH.msgs.map(function (m, i) {
          if (m.role === 'assistant') return '<div class="npc"><div class="row" style="flex-wrap:nowrap;align-items:start"><button class="icon-btn" data-say="' + esc(m.content) + '" aria-label="' + esc(t('listen_again')) + '">' + I.spk + '</button><b lang="pl">' + esc(m.content) + '</b></div></div>';
          return '<div class="me"><b lang="pl">' + esc(m.content) + '</b>' + (m.fix ? '<div class="small chat-fix"><span>' + esc(t('chat_better')) + ':</span> <b lang="pl">' + esc(m.fix) + '</b></div>' : '') + (m.hint ? '<div class="small muted">' + esc(m.hint) + '</div>' : '') + '</div>';
        }).join('') + (CH.busy ? '<div class="npc"><span class="muted">…</span></div>' : '') + '</section>' +
        (CH.err ? '<p class="small" role="status" style="color:var(--bad)">' + esc(CH.err) + '</p>' : '') +
        '<form id="ch-f" class="stack"><textarea id="ch-in" rows="2" maxlength="400" lang="pl" placeholder="' + esc(t('chat_ph')) + '" aria-label="' + esc(t('chat_ph')) + '"></textarea>' + plKeys() +
        '<div class="row"><button class="btn primary" style="flex:1"' + (CH.busy ? ' disabled' : '') + '>' + esc(t('chat_send')) + '</button>' + ((window.SpeechRecognition || window.webkitSpeechRecognition) ? '<button type="button" class="btn" id="ch-mic" aria-label="' + esc(t('inp_say')) + '">' + I.mic + '</button>' : '') + '</div></form>' +
        '<div class="row small muted" style="justify-content:space-between"><label class="row"><input type="checkbox" id="ch-talk"' + (CH.talk ? ' checked' : '') + '> ' + esc(t('chat_talk')) + '</label><span class="num">' + (CH.limit ? esc(t('chat_used').replace('{n}', CH.used).replace('{l}', CH.limit)) : '') + '</span></div>' +
        '<button class="btn ghost" id="ch-new" style="justify-self:start">↺ ' + esc(t('chat_new')) + '</button><p class="small muted">' + esc(t('chat_note')) + '</p>';
    }
    shell(html);
    document.getElementById('back').onclick = function () { if (CH.ui && typeof CH.ui === 'object') go('exam'); else if (CH.ui != null && U[CH.ui] && !U[CH.ui].pack && arg != null) go('city', CH.ui); else go('practice'); };
    var lg = document.getElementById('ch-login'); if (lg) lg.onclick = function () { go('me'); setTimeout(function () { var y = document.getElementById('sync'); if (y) y.scrollIntoView({ block: 'center' }); }, 50); };
    if (logged && navigator.onLine && CH.avail === null) {
      sbToken().then(function () { return sbFetch('/functions/v1/ps-chat', { method: 'POST', auth: true, body: { ping: true } }); }).then(function (j) { CH.avail = !!(j && j.configured); CH.limit = (j && j.limit) || 0; if (tab === 'chat') renderChat(); }, function () { CH.avail = false; if (tab === 'chat') renderChat(); });
    }
    var log = document.getElementById('ch-log'); if (log) log.lastElementChild && log.lastElementChild.scrollIntoView({ block: 'nearest' });
    document.querySelectorAll('[data-say]').forEach(function (b) { b.onclick = function () { speak(b.getAttribute('data-say')); }; });
    var sel = document.getElementById('ch-sc'); if (sel) sel.onchange = function () { chatReset(sel.value === '' ? null : +sel.value); renderChat(); };
    var nw = document.getElementById('ch-new'); if (nw) nw.onclick = function () { chatReset(CH.ui); renderChat(); };
    var tk = document.getElementById('ch-talk'); if (tk) tk.onchange = function () { CH.talk = tk.checked; };
    var inp = document.getElementById('ch-in');
    if (inp) {
      inp.onkeydown = function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); document.getElementById('ch-f').requestSubmit(); } };
      document.querySelectorAll('#ch-f [data-k]').forEach(function (b) { b.onclick = function () { var s = inp.selectionStart || inp.value.length; inp.value = inp.value.slice(0, s) + b.getAttribute('data-k') + inp.value.slice(inp.selectionEnd || s); inp.focus(); inp.setSelectionRange(s + 1, s + 1); }; });
      var mic = document.getElementById('ch-mic'); if (mic) mic.onclick = function () {
        try { var Rec = window.SpeechRecognition || window.webkitSpeechRecognition, rec = new Rec(); rec.lang = 'pl-PL'; rec.interimResults = false; mic.disabled = true;
          rec.onresult = function (e) { inp.value = (inp.value ? inp.value + ' ' : '') + (e.results[0][0].transcript || ''); };
          rec.onend = function () { mic.disabled = false; inp.focus(); }; rec.onerror = function () { mic.disabled = false; toast(t('no_mic')); }; rec.start();
        } catch (e) { toast(t('no_mic')); }
      };
      document.getElementById('ch-f').onsubmit = function (e) { e.preventDefault(); chatSend(inp.value); };
    }
  }
  function chatSend(text) {
    text = String(text || '').trim(); if (!text || CH.busy) return;
    var sc = chatScenario(CH.ui), me = { role: 'user', content: text.slice(0, 400) };
    CH.msgs.push(me); CH.busy = true; CH.err = ''; renderChat();
    var hist = CH.msgs.slice(-12).map(function (m) { return { role: m.role, content: m.content }; });
    sbToken().then(function () { return sbFetch('/functions/v1/ps-chat', { method: 'POST', auth: true, body: { messages: hist, scenario: sc.txt, level: sc.lv === 'B1' ? 'A2' : sc.lv, cefr: sc.lv, base: S.base, gender: S.gender === 'f' ? 'f' : 'm' } }); })
      .then(function (j) {
        CH.busy = false; if (j.fix) me.fix = j.fix; if (j.hint) me.hint = j.hint; CH.used = j.used || CH.used; CH.limit = j.limit || CH.limit;
        if (j.reply) { CH.msgs.push({ role: 'assistant', content: j.reply }); if (CH.talk) speak(j.reply); }
        markActive(); addXp(2); save(); if (tab === 'chat') renderChat();
      }, function (e) {
        CH.busy = false; CH.msgs.pop();
        CH.err = e && e.status === 429 ? t('chat_limit') : e && e.status === 401 ? t('chat_login') : e && e.status === 503 ? t('chat_soon') : (e && e.code === 'net') ? t('chat_offline') : t('chat_err');
        if (tab === 'chat') { renderChat(); var i2 = document.getElementById('ch-in'); if (i2) i2.value = text; }
      });
  }

  /* ---------- Konjugations-Trainer (3.0): 40 Verben, Gegenwart + Vergangenheit, nach Verbklassen ---------- */
  var PRON = ['ja', 'ty', 'on / ona', 'my', 'wy', 'oni / one'], PRON_P = ['ja (m)', 'ja (f)', 'on', 'ona', 'oni'], CLS = ['am', 'i', 'uje', 'e', 'irr'], conjOpen = null;
  function verbsFor(cls) { return (D.verbs || []).filter(function (v) { return !cls || cls === 'all' || v.cls === cls; }); }
  function conjQs(n) {
    var cf = S.conj || { tense: 'mix', cls: 'all' }, vs = verbsFor(cf.cls), qs = [];
    if (!vs.length) vs = D.verbs;
    for (var i = 0; i < n; i++) {
      var v = vs[Math.floor(R() * vs.length)], past = cf.tense === 'past' || (cf.tense === 'mix' && R() < 0.5);
      var forms = past ? v.past : v.pres, pi = Math.floor(R() * forms.length), pron = past ? PRON_P[pi] : PRON[pi], a = forms[pi];
      var ex = t(past ? 'conj_past_tip' : 'cls_' + v.cls);
      var q = { type: diff().clozeType || S.diff === 'medium' ? 'type' : 'mc', id: null, ask: t(past ? 'conj_q_past' : 'conj_q'), big: pron + ' · ' + v.inf, bigPl: true, sub: L([v.de, v.en]), a: a, explain: ex, sayAfter: (pron.split(' ')[0]) + ' ' + a, plOpts: true };
      if (q.type === 'mc') { var others = C.shuffle(forms.filter(function (f) { return f !== a; }), R).slice(0, diff().opts - 1); q.opts = C.shuffle([a].concat(others), R); }
      else q.alt = forms.filter(function (f) { return f !== a; });
      qs.push(q);
    }
    return qs;
  }
  function conjTable(v) {
    return '<div class="conj-tab"><table><caption class="small muted">' + esc(t('conj_pres')) + '</caption>' + v.pres.map(function (f, i) { return '<tr><th scope="row">' + PRON[i] + '</th><td lang="pl"><button class="linkish" data-say="' + esc(PRON[i].split(' ')[0] + ' ' + f) + '">' + esc(f) + '</button></td></tr>'; }).join('') + '</table>' +
      '<table><caption class="small muted">' + esc(t('conj_past')) + '</caption>' + v.past.map(function (f, i) { return '<tr><th scope="row">' + PRON_P[i] + '</th><td lang="pl"><button class="linkish" data-say="' + esc(PRON_P[i].split(' ')[0] + ' ' + f) + '">' + esc(f) + '</button></td></tr>'; }).join('') + '</table></div><p class="small muted">' + esc(t('cls_' + v.cls)) + '</p>';
  }
  function renderConj() {
    var cf = S.conj = S.conj || { tense: 'mix', cls: 'all' };
    var html = '<button class="btn ghost" id="back" style="justify-self:start;padding-left:0">← ' + esc(t('back')) + '</button><h1>' + esc(t('conj')) + '</h1><p class="muted">' + esc(t('conj_intro')) + '</p>' +
      '<section class="card stack"><b>' + esc(t('conj_tense')) + '</b><div class="seg" id="cj-t">' + segBtn('pres', t('conj_pres'), cf.tense === 'pres') + segBtn('past', t('conj_past'), cf.tense === 'past') + segBtn('mix', t('conj_mix'), cf.tense === 'mix') + '</div>' +
      '<b>' + esc(t('conj_cls')) + '</b><div class="seg rv-secs" id="cj-c">' + segBtn('all', t('conj_all'), cf.cls === 'all') + CLS.map(function (c) { return segBtn(c, t('clsn_' + c), cf.cls === c); }).join('') + '</div>' +
      '<p class="small muted">' + esc(cf.cls === 'all' ? t('conj_all_d') : t('cls_' + cf.cls)) + '</p><button class="btn primary" id="cj-go">' + esc(t('start')) + ' · ' + verbsFor(cf.cls).length + ' ' + esc(t('conj_verbs')) + '</button></section>' +
      '<section class="card"><span class="eyebrow">' + esc(t('conj_list')) + '</span><div class="list">' + verbsFor(cf.cls).map(function (v) {
        var open = conjOpen === v.inf;
        return '<div class="li" style="display:block"><button class="row linkish" data-cv="' + esc(v.inf) + '" aria-expanded="' + open + '" style="width:100%;justify-content:space-between"><span><b lang="pl">' + esc(v.inf) + '</b> <span class="small muted">' + esc(L([v.de, v.en])) + '</span></span><span aria-hidden="true">' + (open ? '▾' : '▸') + '</span></button>' + (open ? conjTable(v) : '') + '</div>';
      }).join('') + '</div></section>';
    shell(html);
    document.getElementById('back').onclick = function () { go('practice'); };
    bindSeg('cj-t', function (v) { cf.tense = v; save(); renderConj(); });
    bindSeg('cj-c', function (v) { cf.cls = v; save(); renderConj(); });
    document.getElementById('cj-go').onclick = function () { startMode('conjgo'); };
    document.querySelectorAll('[data-cv]').forEach(function (b) { b.onclick = function () { var k = b.getAttribute('data-cv'); conjOpen = conjOpen === k ? null : k; renderConj(); }; });
    document.querySelectorAll('[data-say]').forEach(function (b) { b.onclick = function () { speak(b.getAttribute('data-say')); }; });
  }

  /* ================================================================
     Spiel-Engine
     ================================================================ */
  var G = null;
  function runGame(cfg) {
    if (!cfg.players) cfg.mode = cfg.mode || lastMode;
    G = { cfg: cfg, i: 0, qs: cfg.qs, combo: 0, best: 0, right: 0, wrong: 0, xp: 0, results: [], lives: cfg.lives || 0, learned: [], start: Date.now(), ended: false, timerId: null, players: cfg.players || null, pi: 0, pscore: cfg.players ? cfg.players.map(function () { return 0; }) : null };
    view = 'game';
    if (cfg.timer) { G.left = cfg.timer; G.timerId = setInterval(function () { G.left--; var el = document.getElementById('timer'); if (el) el.textContent = G.left; if (G.left <= 0) { clearInterval(G.timerId); endGame(); } }, 1000); }
    drawQ();
  }
  function gameTop() {
    var g = G, pct = g.cfg.timer ? (g.left / g.cfg.timer * 100) : (g.i / g.qs.length * 100), lives = '';
    if (g.cfg.lives) { lives = '<span class="lives" aria-label="' + g.lives + '">'; for (var i = 0; i < g.cfg.lives; i++) lives += '<i class="' + (i < g.lives ? '' : 'off') + '"></i>'; lives += '</span>'; }
    return '<div class="game-top"><button class="icon-btn" id="quit" aria-label="' + esc(t('back')) + '">' + I.x + '</button><div class="bar"><i style="width:' + pct + '%"></i></div>' +
      (g.cfg.timer ? '<span class="timer num" id="timer">' + g.left + '</span>' : '') + (g.cfg.survival ? '<span class="timer num" id="qtimer">' + g.cfg.survival + '</span>' : '') + lives + (g.combo > 1 ? '<span class="combo num">×' + g.combo + '</span>' : '') + '</div>' +
      (g.players ? '<div class="banner"><strong>' + esc(g.players[g.pi]) + ' ' + esc(t('turn')) + '</strong></div>' : '');
  }
  function drawQ() {
    if (!G || G.ended) return;
    if (G.i >= G.qs.length) return endGame();
    var q = G.qs[G.i], html = '<section class="game">' + gameTop() + '<div class="prompt"><span class="eyebrow">' + esc(G.cfg.title) + (q.ask ? ' · ' + esc(q.ask) : '') + '</span>';
    if (q.big && !q.hideText) html += '<div class="' + (q.small ? 'sentence' : 'big') + '" lang="' + (q.bigPl ? 'pl' : (q.type === 'type' || q.small || q.type === 'pin' || q.ask === t('choose_pl') ? S.base : 'pl')) + '">' + esc(q.big) + '</div>';
    if (q.clues) html += '<ol class="clues">' + q.clues.slice(0, q.shown).map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('') + '</ol>' + (q.shown < q.clues.length ? '<button class="btn ghost" id="more" style="justify-self:start;padding-left:0">+ ' + esc(t('more_clue')) + '</button>' : '');
    if (q.sentence) html += '<div class="sentence" lang="pl">' + esc(q.sentence).replace('___', '<span class="blank" aria-label="gap">&nbsp;</span>') + '</div>';
    if (q.sub) html += '<div class="muted">' + esc(q.sub) + '</div>';
    if (q.say) html += '<div class="row"><button class="icon-btn" id="say" aria-label="' + esc(t('listen_again')) + '">' + I.spk + '</button><button class="icon-btn" id="say-slow" aria-label="' + esc(t('slow')) + '">' + I.snail + '</button></div>';
    html += '</div><div id="jk" class="row"></div><div id="area"></div><div id="fb"></div></section>';
    shell(html, false);
    document.getElementById('quit').onclick = function () { stopTimer(); var cu = G.cfg.unit; G = null; if (cu != null) go('city', cu); else go(tab === 'city' ? 'home' : tab); };
    if (q.say) { document.getElementById('say').onclick = function () { speak(q.say); }; document.getElementById('say-slow').onclick = function () { speak(q.say, true); }; speak(q.say); }
    var area = document.getElementById('area');
    if (q.type !== 'card' && !G.cfg.timer && !G.players && !G.cfg.boss && !G.cfg.placement && !G.cfg.survival && !G.cfg.duel) {
      var fbEl = document.getElementById('fb'); fbEl.insertAdjacentHTML('afterend', '<button class="btn ghost" id="qskip" style="justify-self:start">' + esc(t('skip_q')) + ' →</button>');
      document.getElementById('qskip').onclick = function () { G.i++; drawQ(); };
    }
    var mb = document.getElementById('more'); if (mb) mb.onclick = function () { q.shown++; drawQ(); };
    renderJokers(q); startQTimer(q);
    if (q.type === 'order') return drawOrder(q, area);
    if (q.type === 'pin') return drawPin(q, area);
    if (q.type === 'card') return drawCard(q, area);
    if (q.type === 'mc') return drawMC(q, area);
    if (q.type === 'type') return drawInput(q, area);
    if (q.type === 'build') return drawBuild(q, area);
    if (q.type === 'speak') return drawSpeak(q, area);
  }
  function stopTimer() { if (G && G.timerId) clearInterval(G.timerId); stopQTimer(); }
  function stopQTimer() { if (G && G.qtId) { clearInterval(G.qtId); G.qtId = null; } }
  function startQTimer(q) {
    if (!G.cfg.survival || q.type !== 'mc') return;
    stopQTimer(); G.qLeft = G.cfg.survival;
    G.qtId = setInterval(function () {
      G.qLeft--; var el = document.getElementById('qtimer'); if (el) el.textContent = Math.max(G.qLeft, 0);
      if (G.qLeft <= 0) { stopQTimer(); var area = document.getElementById('area'); if (!area) return;
        area.querySelectorAll('.opt').forEach(function (bb) { bb.disabled = true; if (C.norm(q.opts[+bb.getAttribute('data-i')]) === C.norm(q.a)) bb.classList.add('right'); });
        answer(q, false, q.a, '\u23F1'); }
    }, 1000);
  }
  function renderJokers(q) {
    var jk = document.getElementById('jk'); if (!jk || G.players || G.cfg.placement || G.cfg.duel || S.xp < 50) return;   /* 3.9: Joker erst nach der ersten Runde, nicht schon beim allerersten Wort */
    var J = S.jokers, h = '';
    if (q.type === 'mc' && q.opts && q.opts.length >= 3 && J.five0 > 0) h += '<button class="chip" id="j5050" title="' + esc(t('jokers_d')) + '">' + esc(t('j_5050')) + ' <span class="num muted">' + J.five0 + '</span></button>';
    if (q.type === 'type' && (S.input || 'write') === 'write' && J.hint > 0) h += '<button class="chip" id="jhint" title="' + esc(t('jokers_d')) + '">' + esc(t('j_hint')) + ' <span class="num muted">' + J.hint + '</span></button>';
    if ((G.cfg.survival || G.cfg.timer) && J.freeze > 0) h += '<button class="chip" id="jfreeze" title="' + esc(t('jokers_d')) + '">' + esc(t('j_freeze')) + ' <span class="num muted">' + J.freeze + '</span></button>';
    jk.innerHTML = h;
    var b1 = document.getElementById('j5050'); if (b1) b1.onclick = function () {
      var wrong = [].slice.call(document.querySelectorAll('#area .opt:not([disabled])')).filter(function (b) { return C.norm(q.opts[+b.getAttribute('data-i')]) !== C.norm(q.a); });
      C.shuffle(wrong, R).slice(0, Math.max(1, Math.floor(wrong.length * 2 / 3))).forEach(function (b) { b.disabled = true; b.style.opacity = '.35'; });
      J.five0--; q.jf = 0.6; b1.remove(); save();
    };
    var b2 = document.getElementById('jhint'); if (b2) b2.onclick = function () {
      var inp = document.getElementById('ans'); var n = Math.max(1, Math.ceil(q.a.length / 4));
      if (inp) { inp.value = q.a.slice(0, n); inp.focus(); }
      J.hint--; q.jf = 0.5; b2.remove(); save();
    };
    var b3 = document.getElementById('jfreeze'); if (b3) b3.onclick = function () {
      if (G.cfg.survival) G.qLeft += 10; else G.left += 10;
      J.freeze--; b3.remove(); save();
    };
  }

  function drawCard(q, area) {
    area.innerHTML = '<button class="btn primary block" id="nx">' + esc(t('next')) + '</button>';
    document.getElementById('nx').onclick = function () { if (q.id && !S.cards[q.id]) { S.cards[q.id] = { box: 0, due: today(), seen: 0, wrong: 0 }; wlog('n'); } G.i++; drawQ(); };
  }
  function drawMC(q, area) {
    area.innerHTML = '<div class="opts">' + q.opts.map(function (o, i) { return '<button class="opt" data-i="' + i + '" lang="' + (looksPl(o, q) ? 'pl' : S.base) + '">' + esc(o) + '</button>'; }).join('') + '</div>';
    area.querySelectorAll('.opt').forEach(function (b) {
      b.onclick = function () {
        var pick = q.opts[+b.getAttribute('data-i')], ok = C.norm(pick) === C.norm(q.a);
        area.querySelectorAll('.opt').forEach(function (bb) { bb.disabled = true; if (C.norm(q.opts[+bb.getAttribute('data-i')]) === C.norm(q.a)) bb.classList.add('right'); });
        if (!ok) b.classList.add('wrong');
        answer(q, ok, ok ? '' : q.a, '', q.clues ? [1, 0.7, 0.4][q.shown - 1] : 1);
      };
    });
  }
  function looksPl(o, q) { if (q.plOpts || q.clues) return true; if (q.fixed) return false; return q.ask === t('choose_pl') || q.ask === t('fill') || q.ask === t('hear_word') || (q.ask || '').indexOf(t('case_q')) === 0; }
  function plKeys() { return '<div class="pl-keys" aria-label="Polish letters">' + ['ą', 'ć', 'ę', 'ł', 'ń', 'ó', 'ś', 'ź', 'ż'].map(function (c) { return '<button type="button" data-k="' + c + '">' + c + '</button>'; }).join('') + '</div>'; }
  /* Antwortart (Einstellung S.input): Schreib-Fragen auch per Sprechen oder Antippen beantworten.
     Antippen-Optionen sind fest aus der Antwort abgeleitet (eigener Zufall) – im Duell-Code auf beiden Handys gleich. */
  function drawInput(q, area) {
    var m = S.input || 'write';
    if (q.forceWrite) { drawType(q, area); return; }   /* 3.6 Schreibtraining: immer selbst schreiben, egal welche Antwortart eingestellt ist */
    /* 3.6.1 „Ab und zu selbst schreiben“: Bei „Antippen“ wird pro Runde eine Schreibfrage zum Eintippen (nicht im Duell, Mehrspieler, Einstufung) */
    if (m === 'tap' && G && !G.cfg.duel && !G.players && !G.cfg.placement && S.autoWrite !== false) {
      if (q.autoW == null) { q.autoW = !G.autoWDone && (G.i || 0) >= 1; if (q.autoW) G.autoWDone = true; }
      if (q.autoW) {
        drawType(q, area);
        area.insertAdjacentHTML('afterbegin', '<p class="small auto-w">✍️ ' + esc(t('autow')) + '</p>');
        area.insertAdjacentHTML('beforeend', '<div class="row small muted inp-switch"><button type="button" class="btn ghost" id="autow-tap">' + esc(t('autow_tap')) + '</button></div>');
        var at = document.getElementById('autow-tap'); if (at) at.onclick = function () { q.autoW = false; area.innerHTML = ''; drawInput(q, area); };
        return;
      }
    }
    if (m === 'tap') drawTapType(q, area); else if (m === 'speak') drawSayType(q, area); else drawType(q, area);
    var other = ['write', 'speak', 'tap'].filter(function (k) { return k !== m; });
    area.insertAdjacentHTML('beforeend', '<div class="row small muted inp-switch">' + esc(t('inp_rather')) + ': ' + other.map(function (k) { return '<button type="button" class="btn ghost" data-inp="' + k + '">' + esc(t('inp_' + k)) + '</button>'; }).join('') + '</div>');
    area.querySelectorAll('[data-inp]').forEach(function (b) { b.onclick = function () { S.input = b.getAttribute('data-inp'); save(); area.innerHTML = ''; drawInput(q, area); }; });
  }
  function tapOpts(q) {
    var r = C.rng('tap|' + q.a), a = C.norm(q.a), seen = {}, out = [], src;
    seen[a] = 1;
    if (q.alt && q.alt.length) src = q.alt;
    else { src = []; U.forEach(function (u, i) { wordsOf(i).forEach(function (x) { src.push(x.w[0]); }); if (q.a.indexOf(' ') >= 0) u.sentences.forEach(function (x) { src.push(x[0]); }); }); }
    var words = q.a.split(' ').length;
    C.shuffle(src, r).sort(function (x, y) { return Math.abs(x.split(' ').length - words) - Math.abs(y.split(' ').length - words); }).forEach(function (o) {
      var k = C.norm(o); if (out.length < 3 && !seen[k]) { seen[k] = 1; out.push(o); }
    });
    return C.shuffle([q.a].concat(out), r);
  }
  function drawTapType(q, area) {
    var opts = tapOpts(q);
    area.innerHTML = '<div class="opts">' + opts.map(function (o, i) { return '<button class="opt" data-i="' + i + '" lang="pl">' + esc(o) + '</button>'; }).join('') + '</div>';
    area.querySelectorAll('.opt').forEach(function (b) {
      b.onclick = function () {
        var ok = C.norm(opts[+b.getAttribute('data-i')]) === C.norm(q.a);
        area.querySelectorAll('button').forEach(function (bb) { bb.disabled = true; if (bb.hasAttribute('data-i') && C.norm(opts[+bb.getAttribute('data-i')]) === C.norm(q.a)) bb.classList.add('right'); });
        if (!ok) b.classList.add('wrong');
        if (ok) confirmSay(q);
        answer(q, ok, ok ? '' : q.a, '', 0.7);
      };
    });
  }
  function drawSayType(q, area) {
    var Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
    function lock() { area.querySelectorAll('button').forEach(function (b) { b.disabled = true; }); }
    function selfRate() {
      area.innerHTML = '<p class="small muted">' + esc(t('inp_selfq')) + '</p><button class="btn primary block" id="srev">' + esc(t('inp_reveal')) + '</button>';
      document.getElementById('srev').onclick = function () {
        area.innerHTML = '<div class="big" lang="pl">' + esc(q.a) + '</div><div class="row"><button class="btn primary" id="sok" style="flex:1">' + esc(t('inp_ok')) + '</button><button class="btn" id="sno" style="flex:1">' + esc(t('inp_no')) + '</button></div>';
        speak(q.a);
        document.getElementById('sok').onclick = function () { lock(); answer(q, true, '', '', 0.8); };
        document.getElementById('sno').onclick = function () { lock(); answer(q, false, q.a); };
      };
    }
    if (!Rec) return selfRate();
    area.innerHTML = '<button class="btn primary block" id="mic">' + I.mic + esc(t('inp_say')) + '</button><p id="heard" class="small muted"></p><button type="button" class="btn ghost" id="sself" style="justify-self:start">' + esc(t('inp_reveal')) + '</button>';
    document.getElementById('sself').onclick = selfRate;
    document.getElementById('mic').onclick = function () {
      try {
        var rec = new Rec(); rec.lang = 'pl-PL'; rec.interimResults = false; rec.maxAlternatives = 3;
        rec.onresult = function (e) {
          var alts = []; for (var i = 0; i < e.results[0].length; i++) alts.push(e.results[0][i].transcript);
          var ok = alts.some(function (a) { var r = chk(a, q.a, {}); return r.ok || C.lev(C.norm(a, true), C.norm(q.a, true)) <= Math.max(1, Math.round(q.a.length * 0.15)); });
          document.getElementById('heard').innerHTML = wdiffHtml(q.a, alts, ok);
          lock(); if (ok) confirmSay(q);
          answer(q, ok, ok ? '' : q.a);
        };
        rec.onerror = function () { selfRate(); };
        rec.start();
      } catch (e) { selfRate(); }
    };
  }
  /* Ausspracherückmeldung je Wort (3.0): erkannte Wörter grün, fehlende rot unterstrichen; beste der Erkennungs-Varianten */
  function wdiffHtml(target, alts, ok) {
    var best = null;
    (alts.length ? alts : ['']).forEach(function (a) { var d = C.wordDiff(target, a), n = d.filter(function (x) { return x.ok; }).length; if (!best || n > best.n) best = { d: d, n: n, a: a }; });
    var miss = best.d.filter(function (x) { return !x.ok; }).length;
    return '<span class="small muted">' + esc(t('you_said')) + ': „' + esc(best.a) + '“</span><span class="wdiff" lang="pl">' + best.d.map(function (x) { return '<span class="wd ' + (x.ok ? 'ok' : 'no') + '">' + esc(x.w) + (x.ok ? '' : '<span class="sr-only"> (' + esc(t('wd_miss')) + ')</span>') + '</span>'; }).join(' ') + '</span>' +
      (!ok && miss ? '<span class="small">' + esc(t('wd_hint').replace('{n}', miss)) + '</span>' : '');
  }
  function drawType(q, area) {
    area.innerHTML = '<form id="tf" class="stack"><input class="answer-in" id="ans" autocomplete="off" autocapitalize="off" spellcheck="false" lang="pl" aria-label="' + esc(t('type_pl')) + '">' + plKeys() +
      '<div class="row"><button class="btn primary" style="flex:1">' + esc(t('check')) + '</button><button type="button" class="btn ghost" id="skip">' + esc(t('skip')) + '</button></div></form>';
    var inp = document.getElementById('ans'); try { inp.focus(); } catch (e) {}
    area.querySelectorAll('[data-k]').forEach(function (b) { b.onclick = function () { var s = inp.selectionStart || inp.value.length; inp.value = inp.value.slice(0, s) + b.getAttribute('data-k') + inp.value.slice(inp.selectionEnd || s); inp.focus(); inp.setSelectionRange(s + 1, s + 1); }; });
    document.getElementById('skip').onclick = function () { lockForm(); answer(q, false, q.a); };
    document.getElementById('tf').onsubmit = function (e) {
      e.preventDefault(); if (!inp.value.trim()) return;
      var r = chk(inp.value, q.a, { hardcore: G && G.cfg.duel ? C.diffCfg(G.cfg.duel.diff).strict : (S.hardcore || diff().strict) }); lockForm();
      var note = r.kind === 'diacritics' ? t('almost_dia') + ': ' + q.a : r.kind === 'typo' ? t('almost_typo') + ': ' + q.a : '';
      answer(q, r.ok, r.ok ? '' : q.a, note, r.kind === 'typo' ? 0.5 : 1);
    };
    function lockForm() { inp.disabled = true; area.querySelectorAll('button').forEach(function (b) { b.disabled = true; }); }
  }
  function drawBuild(q, area) {
    var picked = [];
    function paint() {
      area.innerHTML = '<div class="tiles-build" id="bt" aria-live="polite">' + picked.map(function (ti, k) { return '<button class="wtile" data-out="' + k + '" lang="pl">' + esc(q.tiles[ti]) + '</button>'; }).join('') + '</div>' +
        '<div class="tiles-pool">' + q.tiles.map(function (w, i) { return '<button class="wtile' + (picked.indexOf(i) >= 0 ? ' used' : '') + '" data-in="' + i + '" lang="pl">' + esc(w) + '</button>'; }).join('') + '</div>' +
        '<button class="btn primary block" id="chk"' + (picked.length ? '' : ' disabled') + '>' + esc(t('check')) + '</button>';
      area.querySelectorAll('[data-in]').forEach(function (b) { b.onclick = function () { picked.push(+b.getAttribute('data-in')); paint(); }; });
      area.querySelectorAll('[data-out]').forEach(function (b) { b.onclick = function () { picked.splice(+b.getAttribute('data-out'), 1); paint(); }; });
      document.getElementById('chk').onclick = function () {
        var built = picked.map(function (i) { return q.tiles[i]; }).join(' '), ok = C.sameSentence(built, q.a);
        area.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
        answer(q, ok, ok ? '' : q.a);
        if (ok) confirmSay(q);
      };
    }
    paint();
  }
  function drawOrder(q, area) {
    var picked = [];
    function paint() {
      area.innerHTML = '<div class="opts">' + q.items.map(function (e, i) { var k = picked.indexOf(i); return '<button class="opt" data-ord="' + i + '"' + (k >= 0 ? ' disabled' : '') + '>' + (k >= 0 ? '<span class="num" style="color:var(--red)">' + (k + 1) + '. </span>' : '') + esc(L([e[1], e[2]])) + '</button>'; }).join('') + '</div>';
      area.querySelectorAll('[data-ord]').forEach(function (b) { b.onclick = function () {
        picked.push(+b.getAttribute('data-ord'));
        if (picked.length < q.items.length) return paint();
        paint(); area.querySelectorAll('button').forEach(function (x) { x.disabled = true; });
        var ok = C.orderOk(picked.map(function (i) { return q.items[i][0]; }));
        var sorted = q.items.slice().sort(function (a, b) { return a[0] - b[0]; });
        q.reveal = sorted.map(function (e) { return e[0] + ': ' + L([e[1], e[2]]); }).join(' · ');
        answer(q, ok, '');
      }; });
    }
    paint();
  }
  function drawPin(q, area) {
    var pts = D.outline.map(function (p) { var c = proj(p[0], p[1]); return c[0].toFixed(1) + ',' + c[1].toFixed(1); }).join(' ');
    area.innerHTML = '<div class="card" style="padding:8px"><svg class="map" id="pinmap" viewBox="-10 0 680 650" role="img" aria-label="' + esc(t('tap_map')) + '" style="cursor:crosshair"><polygon class="land" points="' + pts + '"/><g id="pinlayer"></g></svg></div>';
    var svg = document.getElementById('pinmap'), done = false;
    svg.addEventListener('click', function (ev) {
      if (done) return; done = true;
      var pt = svg.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY; var m = svg.getScreenCTM(); var p = m ? pt.matrixTransform(m.inverse()) : { x: 330, y: 320 };
      var ll = C.unproj(p.x, p.y), tg = q.target, d = C.distKm(ll[1], ll[0], tg.lat, tg.lon), tp = proj(tg.lon, tg.lat);
      document.getElementById('pinlayer').innerHTML = '<line x1="' + p.x + '" y1="' + p.y + '" x2="' + tp[0] + '" y2="' + tp[1] + '" stroke="var(--route)" stroke-width="3" stroke-dasharray="4 6"/>' +
        '<circle cx="' + p.x + '" cy="' + p.y + '" r="10" fill="var(--amber)"/><circle cx="' + tp[0] + '" cy="' + tp[1] + '" r="12" fill="var(--red)" stroke="var(--surface)" stroke-width="3"/>';
      var lim = S.diff === 'hard' ? 50 : (S.diff === 'medium' ? 70 : 100), ok = d <= lim;
      answer(q, ok, '', Math.round(d) + ' ' + t('km_off'), ok ? Math.max(0.3, 1 - d / (lim * 1.5)) : 1);
    });
  }
  function drawSpeak(q, area) {
    var Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
    function selfRate(msg) {
      area.innerHTML = (msg ? '<p class="small muted">' + esc(msg) + '</p>' : '') + '<p>' + esc(t('speak_self')) + '</p><div class="row"><button class="btn primary" id="sg" style="flex:1">' + esc(t('speak_good')) + '</button><button class="btn" id="sr" style="flex:1">' + esc(t('speak_retry')) + '</button></div>';
      document.getElementById('sg').onclick = function () { answer(q, true, ''); };
      document.getElementById('sr').onclick = function () { speak(q.a, true); };
    }
    speak(q.a);
    area.insertAdjacentHTML('afterend', recHtml()); bindRec(q.a);
    if (!Rec) return selfRate(t('no_mic'));
    area.innerHTML = '<button class="btn primary block" id="mic">' + I.mic + esc(t('speak_tap')) + '</button><p id="heard" class="small muted"></p>';
    document.getElementById('mic').onclick = function () {
      try {
        var rec = new Rec(); rec.lang = 'pl-PL'; rec.interimResults = false; rec.maxAlternatives = 3;
        rec.onresult = function (e) {
          var alts = []; for (var i = 0; i < e.results[0].length; i++) alts.push(e.results[0][i].transcript);
          var best = alts[0] || '', ok = alts.some(function (a) { var r = chk(a, q.a, {}); return r.ok || C.lev(C.norm(a, true), C.norm(q.a, true)) <= Math.max(2, Math.round(q.a.length * 0.15)); });
          document.getElementById('heard').innerHTML = wdiffHtml(q.a, alts, ok);
          answer(q, ok, ok ? '' : q.a);
        };
        rec.onerror = function () { selfRate(t('no_mic')); };
        rec.start();
      } catch (e) { selfRate(t('no_mic')); }
    };
  }

  function answer(q, ok, solution, note, factor) {
    var g = G; if (!g) return; stopQTimer();
    factor = (factor == null ? 1 : factor) * (q.jf || 1);
    if (ok) { g.combo++; g.best = Math.max(g.best, g.combo); g.right++; } else { g.combo = 0; g.wrong++; if (g.cfg.lives) g.lives--; }
    var xp = Math.round(C.xpFor(ok, g.combo, S.hardcore && !diff().strict && q.type === 'type') * factor * diff().xp);
    g.xp += xp; g.results.push(ok);
    if (g.players) { if (ok) g.pscore[g.pi] += 1; }
    if (q.id && !g.players) grade(q.id, ok);
    if (ok && q.id && g.learned.length < 3) { var x = byId(q.id); if (x) g.learned.push(x.w); }
    if (!ok && q.sayAfter) speak(q.sayAfter);
    if (ok && q.sayAfter && q.type === 'mc' && saidAgo(q.sayAfter) > 45000) speak(q.sayAfter); /* 3.17: nur, wenn das Wort nicht schon kurz vorher zu hören war */
    if (g.cfg.timer) { g.i++; setTimeout(function () { if (G === g) drawQ(); }, ok ? 250 : 900); return; } /* PATCH007 */
    var fb = document.getElementById('fb'), html = '<div class="feedback ' + (ok ? 'ok' : 'no') + ' pop" role="status"><span class="h">' + esc(ok ? t('right') : t('wrong')) + (ok && xp ? ' <span class="num small">+' + xp + ' XP</span>' : '') + '</span>';
    if (note) html += '<span>' + esc(note) + '</span>';
    if (solution) html += '<span>' + esc(t('solution')) + ': <b lang="pl">' + esc(solution) + '</b></span>';
    if (q.reveal) html += '<span lang="pl">' + esc(q.reveal) + '</span>';
    if (q.explain) html += '<span class="small">' + esc(q.explain) + '</span>';
    html += '</div><button class="btn primary block" id="nx" style="margin-top:12px">' + esc(t('next')) + '</button>' + (polUI || g.players ? '' : reportHtml('rep-q'));
    fb.innerHTML = html;
    bindReport('rep-q', g.cfg.title + ' | ' + [q.ask, q.big, q.sentence, q.a].filter(function (v) { return v != null && v !== ''; }).map(String).join(' | ') + (solution ? ' | ' + solution : '') + ' | ' + (ok ? 'ok' : 'falsch'));
    var nx = document.getElementById('nx'); try { nx.focus({ preventScroll: true }); } catch (e) {}
    nx.onclick = function () {
      if (g.cfg.lives && g.lives <= 0) return endGame();
      if (g.cfg.placement && g.results.length >= 4 && g.results.slice(-4).every(function (r) { return !r; })) return endGame();
      if (g.players) g.pi = g.cfg.block ? Math.floor((g.i + 1) / g.cfg.block) % g.players.length : (g.pi + 1) % g.players.length;
      g.i++; drawQ();
    };
  }

  function endGame() {
    var g = G; if (!g || g.ended) return; g.ended = true; stopTimer();
    var total = g.right + g.wrong, pct = total ? Math.round(g.right / total * 100) : 0, extras = '', shareTxt = '', party = false;
    if (!g.players) { addXp(g.xp); if (total >= 3 || g.cfg.timer) markActive(); }
    if (g.cfg.daily) { S.daily[g.cfg.daily] = { score: g.right, results: g.results }; }
    if (g.cfg.dayround && g.i >= g.qs.length - 1) {
      var was = C.streakNow(S.streak, today()); S.streak = C.streakAdd(S.streak, today());
      extras += '<div class="banner pop"><strong>🔥 ' + esc(t('dr_streak').replace('{n}', S.streak.n)) + '</strong><span>' + esc(S.streak.n > was ? t('dr_more') : t('dr_same')) + '</span></div>';
    }
    if (g.cfg.szcheck) { S.szCheck = S.szCheck || {}; S.szCheck[g.cfg.szcheck] = Math.max(S.szCheck[g.cfg.szcheck] || 0, pct); extras += '<div class="banner pop"><strong>' + esc(t('sz_check')) + ': ' + pct + ' %</strong><span>' + esc(pct >= 80 ? t('sz_check_ok') : t('sz_check_low')) + '</span></div>'; }
    if (g.cfg.survival) { S.best = S.best || {}; if (g.right > (S.best.survival || 0)) { S.best.survival = g.right; extras += '<div class="banner pop"><strong>' + esc(t('best')) + ': ' + g.right + '</strong></div>'; } }
    if (g.cfg.boss) {
      var u = U[g.cfg.unit], passed = g.lives > 0 && g.i >= g.qs.length - 1 && pct >= (g.cfg.pass || 60);
      if (passed) {
        var first = !S.boss[u.id];
        S.boss[u.id] = Math.max(S.boss[u.id] || 0, pct);
        if (!isPack(g.cfg.unit) && g.cfg.unit < lastRoute() && (g.cfg.unit === S.unlocked || (S.free && g.cfg.unit > S.unlocked))) { S.unlocked = g.cfg.unit + 1; extras += '<div class="banner pop"><strong>' + esc(t('unlocked')) + ': ' + esc(U[S.unlocked].city) + '</strong></div>'; }
        if (first && !isPack(g.cfg.unit) && szlakDone(szlakOf(g.cfg.unit))) extras += '<div class="banner pop"><strong>🎉 ' + esc(t('sz_done').replace('{r}', szlakOf(g.cfg.unit))) + '</strong><span>' + esc(t('sz_done_res')) + '</span></div>';
        if (first) extras += '<div class="card stack pop"><span class="eyebrow">' + esc(t('postcard_new')) + '</span><b>' + esc(u.city) + '</b><p class="small">' + esc(L(u.fact)) + '</p></div>' + letterNewBox(u.id);
        shareTxt = t('share_boss').replace('{c}', u.city).replace('{p}', pct) + ' ' + SITE; party = true;
        extras += maybeKrasnal(true);
      } else extras += '<p class="muted">' + esc(t('failed')) + '</p>';
    } else if (!g.players && !polUI && total >= 5) extras += maybeKrasnal(false);
    if (g.cfg.unit != null && !g.players && lastMode && lastMode.ui === g.cfg.unit && total >= 1) { var did = U[g.cfg.unit].id; S.done = S.done || {}; S.done[did] = S.done[did] || {}; S.done[did][lastMode.m] = 1; }
    save();
    if (g.cfg.placement) {
      var per = routeIdx().map(function () { return []; });
      g.qs.forEach(function (q, i) { if (i < g.results.length) per[q.city].push(g.results[i]); });
      var st = C.placementStart(per);
      if (st >= per.length) { S.free = true; S.unlocked = lastRoute(); extras += '<div class="banner pop"><strong>' + esc(t('placement_all')) + '</strong></div>'; }
      else { for (var pi2 = 0; pi2 < st; pi2++) if (!S.boss[U[pi2].id]) S.skipped[U[pi2].id] = true; S.unlocked = Math.max(S.unlocked, st); extras += '<div class="banner pop"><strong>' + esc(t('placement_res')) + ': ' + esc(U[st].city) + '</strong><span>' + esc(L(U[st].title)) + '</span></div>'; }
      save();
    }
    if (g.cfg.polTest) {
      var newLv = C.polLevel(g.qs.slice(0, g.results.length).map(function (q, i) { return { lv: q.lvq, ok: g.results[i] }; })), up = S.plv == null || newLv > S.plv;
      S.plv = newLv; save();
      extras += '<div class="banner pop" lang="pl"><strong>' + esc(up && newLv > 0 ? t('pol_res_up') : t('pol_res')) + ': ' + esc(t('pol_lv' + newLv)) + '</strong></div>';
    }
    if (g.cfg.letterQuiz && total) {
      S.letterQuiz = Math.max(S.letterQuiz || 0, pct); save();
      if (pct >= 80) { extras += '<div class="banner pop"><strong>' + esc(t('lq_pass')) + '</strong></div>'; shareTxt = t('share_lq').replace('{p}', pct) + ' ' + SITE; party = true; }
    }
    if (g.cfg.daily) shareTxt = C.shareText(g.cfg.daily, g.results);
    if (!g.players && total >= 5 && pct === 100) party = true;
    if (g.cfg.polKey && total) { S.plBest[g.cfg.polKey] = Math.max(S.plBest[g.cfg.polKey] || 0, pct); save(); }
    var title = g.cfg.boss ? (g.lives > 0 && pct >= (g.cfg.pass || 60) ? t('passed') : t('score')) : t('done');
    var learned = g.learned.length ? '<div class="card stack" style="text-align:left;width:100%"><span class="eyebrow">' + esc(t('learned_today')) + '</span>' + g.learned.map(function (w) { return '<div><b lang="pl">' + esc(w[0]) + '</b> <span class="muted">· ' + esc(meaning(w)) + '</span></div>'; }).join('') + '</div>' : '';
    var duelRes = '';
    if (g.players) {
      var max = Math.max.apply(null, g.pscore), win = g.players.filter(function (p, i) { return g.pscore[i] === max; });
      duelRes = '<div class="card stack" style="width:100%;text-align:left">' + g.players.map(function (p, i) { return '<div class="row" style="justify-content:space-between"><b>' + esc(p) + '</b><span class="num">' + g.pscore[i] + '</span></div>'; }).join('') + '</div><h2>' + esc(win.length > 1 ? t('tie') : win[0] + ' ' + t('winner')) + '</h2>';
    }
    if (g.cfg.duel) { g.ms = Date.now() - g.start; extras = duelResultBox(g) + extras; }
    var outlook = (!g.players && !g.cfg.duel && !polUI) ? outlookBox(g) : '';
    var html = '<section class="result pop"><span class="eyebrow">' + esc(g.cfg.title) + '</span><h1>' + esc(title) + '</h1>' +
      (g.players ? duelRes : '<div class="score num">' + g.right + '/' + total + '</div>') +
      '<div class="stats3"><div class="stat"><b class="num">+' + g.xp + '</b><span class="small muted">' + t('xp') + '</span></div><div class="stat"><b class="num">' + pct + '%</b><span class="small muted">' + esc(t('right')) + '</span></div><div class="stat"><b class="num">×' + g.best + '</b><span class="small muted">' + esc(t('combo')) + '</span></div></div>' +
      extras + learned + outlook +
      (shareTxt && !polUI ? '<button class="btn" id="share">' + esc(t(navigator.share ? 'd2_share' : 'share')) + '</button>' : '') +
      '<div class="row" style="width:100%"><button class="btn" id="again" style="flex:1">' + esc(t('again')) + '</button><button class="btn' + (outlook.indexOf('next-step') >= 0 ? '' : ' primary') + '" id="home" style="flex:1">' + esc(t(g.cfg.back && g.cfg.unit == null ? 'back' : 'home')) + '</button></div></section>';
    shell(html);
    var cfg = g.cfg;
    document.getElementById('home').onclick = function () { G = null; if (cfg.back === 'themes' && cfg.unit == null) return go('themes', curTheme); go(cfg.unit != null ? 'city' : (cfg.back || 'home'), cfg.unit); };
    document.getElementById('again').onclick = function () { G = null; if (cfg.duel) { tab = 'duel'; return renderDuelSetup(); } if (cfg.players) return startDuel(cfg.players); if (cfg.rerun) return cfg.rerun(); var c2 = Object.assign({}, cfg); restart(c2); };
    var sh = document.getElementById('share'); if (sh) sh.onclick = function () { shareOut(shareTxt); };
    if (party) confetti();
    var nxb = document.getElementById('next-step'); if (nxb) nxb.onclick = function () { G = null; var nui = +nxb.getAttribute('data-ui'); if (isOpen(nui)) startMode(nxb.getAttribute('data-step'), nui); else go('city', nui); };
    var lr = document.getElementById('letter-res'); if (lr) lr.onclick = function () { G = null; go('letter', lr.getAttribute('data-story')); };
    if (cfg.duel) bindDuelResult(g);
  }
  /* Ausblick: was als Nächstes kommt – mit dem Szenen-Anfang der nächsten Stadt als kleiner Spannungsbogen */
  function outlookBox(g) {
    var cu = g.cfg.unit, ui = (cu != null && !S.boss[U[cu].id]) ? cu : nextUnit(), u = U[ui], step = cityStep(ui);
    if (!step) return routeIdx().every(function (i) { return S.boss[U[i].id]; }) ? '<div class="card stack next-box" style="text-align:left;width:100%"><span class="eyebrow">' + esc(t('next_up')) + '</span><p>' + esc(t('trip_done')) + '</p></div>' : '';
    var newCity = cu != null && ui !== cu, teaser = (newCity || step === 'scene') && u.scene ? '<p class="small scene-intro">' + esc(L(u.scene.intro)) + '</p>' : '';
    return '<div class="card stack next-box pop" style="text-align:left;width:100%"><span class="eyebrow">' + esc((newCity ? t('next_station') : t('next_up')) + ' · ' + u.city) + '</span>' + teaser +
      '<b>' + esc(t('step_' + step)) + '</b><button class="btn primary" id="next-step" data-ui="' + ui + '" data-step="' + esc(step) + '">' + esc(t('go_on')) + ' →</button></div>';
  }
  function restart(cfg) {
    if (cfg.mode) return startMode(cfg.mode.m, cfg.mode.ui);
    var map = { }; map[t('learn')] = 'learn'; map[t('quiz')] = 'quiz'; map[t('listen')] = 'listen'; map[t('type')] = 'type'; map[t('build')] = 'build'; map[t('cloze')] = 'cloze'; map[t('speak')] = 'speak';
    var m = map[cfg.title]; if (m) return startMode(m, cfg.unit);
    if (cfg.boss) return startMode('boss', cfg.unit);
    if (cfg.daily) return startMode('daily');
    if (cfg.timer) return startMode('blitz');
    var t2 = cfg.title, keys = ['review', 'mistakes', 'cases', 'sounds', 'prices', 'twister'];
    for (var i = 0; i < keys.length; i++) if (t(keys[i]) === t2) return startMode(keys[i]);
    if (t2 === t('mywords')) return startMode('mine');
    go('home');
  }
  function maybeKrasnal(sure) {
    var missing = D.krasnale.map(function (k, i) { return i; }).filter(function (i) { return S.krasnale.indexOf(i) < 0; });
    if (!missing.length) return '';
    if (!sure && R() > 0.3) return '';
    var i = missing[Math.floor(R() * missing.length)], k = D.krasnale[i]; S.krasnale.push(i);
    return '<div class="card krasnal pop" style="width:100%">' + krasnalSvg() + '<span class="eyebrow">' + esc(t('krasnal_found')) + '</span><b lang="pl">' + esc(k[0]) + '</b><span class="small muted"><span lang="pl">' + esc(k[1]) + '</span> = ' + esc(S.base === 'en' ? k[3] : k[2]) + '</span></div>';
  }

  /* ---------- Paare (Memory) ---------- */
  /* Memory-Themen: Paare aus allen offenen Städten, Orten oder Jahreszahlen */
  function runMemo(mode) {
    var back = mode === 'memo_w' ? 'practice' : 'land', pairs;
    if (mode === 'memo_w') pairs = C.shuffle(poolOpen(), R).slice(0, 6).map(function (x) { return { a: x.w[0], b: meaning(x.w), pl: true, id: x.id }; });
    else if (mode === 'memo_p') pairs = C.sample(D.culture.places, 6, R).map(function (x) { return { a: x[0], b: L([x[1], x[2]]), pl: true }; });
    else pairs = C.sample(D.culture.timeline, 6, R).map(function (x) { return { a: String(x[0]), b: L([x[1], x[2]]), pl: false }; });
    runMatch(null, null, { pairs: pairs, title: t(mode), back: back, rerun: function () { runMemo(mode); } });
  }
  function runMatch(list, ui, th) {
    var pick = th ? th.pairs : C.shuffle(list, R).slice(0, 6), cards = [];
    pick.forEach(function (x, i) { cards.push({ k: i, s: 0, txt: th ? x.a : x.w[0], pl: th ? x.pl : true }); cards.push({ k: i, s: 1, txt: th ? x.b : meaning(x.w), pl: false }); });
    cards = C.shuffle(cards, R);
    var sel = null, gone = {}, wrong = 0, start = Date.now();
    var title = th ? th.title : t('match');
    G = { cfg: { title: title, unit: th ? null : ui }, ended: false };
    function paint() {
      var left = pick.length - Object.keys(gone).length / 2;
      shell('<section class="game"><div class="game-top"><button class="icon-btn" id="quit" aria-label="' + esc(t('back')) + '">' + I.x + '</button><div class="bar"><i style="width:' + ((pick.length - left) / pick.length * 100) + '%"></i></div><span class="small num">' + left + ' ' + esc(t('pairs_left')) + '</span></div>' +
        '<div class="match-grid' + (th && !th.pairs[0].pl ? ' long' : '') + '">' + cards.map(function (c, i) { return '<button class="opt' + (gone[i] ? ' gone' : '') + (sel === i ? ' sel' : '') + '" data-c="' + i + '" lang="' + (c.pl ? 'pl' : S.base) + '"' + (gone[i] ? ' disabled' : '') + '>' + esc(c.txt) + '</button>'; }).join('') + '</div></section>', false);
      document.getElementById('quit').onclick = function () { G = null; if (th) go(th.back); else go('city', ui); };
      document.querySelectorAll('[data-c]').forEach(function (b) {
        b.onclick = function () {
          var i = +b.getAttribute('data-c'), c = cards[i];
          if (c.pl) speak(c.txt);
          if (sel === null) { sel = i; return paint(); }
          if (sel === i) { sel = null; return paint(); }
          var a = cards[sel];
          if (a.k === c.k && a.s !== c.s) { gone[sel] = 1; gone[i] = 1; if (pick[c.k].id) grade(pick[c.k].id, true); sel = null; if (Object.keys(gone).length === cards.length) return finish(); return paint(); }
          wrong++; b.classList.add('wrong'); setTimeout(function () { sel = null; paint(); }, 450);
        };
      });
    }
    function finish() {
      var secs = Math.round((Date.now() - start) / 1000), xp = Math.max(20, 80 - secs - wrong * 5);
      G = { cfg: { title: title, unit: th ? null : ui, rerun: th ? th.rerun : function () { runMatch(list, ui); } }, i: 1, qs: [1], right: pick.length, wrong: wrong, xp: xp, best: pick.length, results: [], learned: th ? [] : pick.slice(0, 3).map(function (x) { return x.w; }), ended: false };
      endGame();
    }
    paint();
  }

  /* ---------- Szene ---------- */
  function runScene(ui) {
    var u = U[ui], sc = u.scene, step = 0, log = [], errors = 0;
    G = { cfg: { title: t('scene') }, ended: false };
    function paint(fbHtml) {
      var html = '<section class="game"><div class="game-top"><button class="icon-btn" id="quit" aria-label="' + esc(t('back')) + '">' + I.x + '</button><div class="bar"><i style="width:' + (step / sc.steps.length * 100) + '%"></i></div></div>' +
        '<p class="scene-intro">' + esc(L(sc.intro)) + '</p>' + (step === 0 && !log.length ? szymekBubble(ui) : '') + log.join('');
      if (step < sc.steps.length) {
        var st = sc.steps[step];
        html += '<div class="npc pop"><div class="row" style="flex-wrap:nowrap"><button class="icon-btn" id="say" aria-label="' + esc(t('listen_again')) + '">' + I.spk + '</button><b lang="pl">' + esc(st.npc[0]) + '</b></div>' + (diff().hideTr ? '<button class="btn ghost small" id="show-tr" style="justify-self:start;min-height:36px;padding:4px 0">' + esc(t('show_tr')) + '</button><span class="small muted" id="npc-tr" hidden>' : '<span class="small muted">') + esc(L([st.npc[1], st.npc[2]])) + '</span></div>' +
          '<div class="opts" id="so">' + st.opts.map(function (o, i) { return '<button class="opt" data-o="' + i + '" lang="pl">' + esc(o[0]) + '</button>'; }).join('') + '</div><div id="fb">' + (fbHtml || '') + '</div>';
      } else {
        html += '<div class="banner pop"><strong>' + esc(L(sc.outro)) + '</strong></div><button class="btn primary block" id="fin">' + esc(t('next')) + '</button>';
      }
      html += '</section>';
      shell(html, false);
      document.getElementById('quit').onclick = function () { G = null; go('city', ui); };
      if (step < sc.steps.length) {
        var st2 = sc.steps[step];
        document.getElementById('say').onclick = function () { speak(st2.npc[0]); };
        var stb = document.getElementById('show-tr'); if (stb) stb.onclick = function () { document.getElementById('npc-tr').hidden = false; stb.hidden = true; };
        if (!fbHtml) speak(st2.npc[0]);
        document.querySelectorAll('[data-o]').forEach(function (b) {
          b.onclick = function () {
            var o = st2.opts[+b.getAttribute('data-o')];
            if (o[3]) {
              speak(o[0]);
              log.push('<div class="npc"><b lang="pl">' + esc(st2.npc[0]) + '</b><span class="small muted">' + esc(L([st2.npc[1], st2.npc[2]])) + '</span></div><div class="me"><b lang="pl">' + esc(o[0]) + '</b><div class="small muted">' + esc(L([o[1], o[2]])) + '</div></div>');
              step++; paint();
            } else {
              errors++;
              paint('<div class="feedback no pop" role="status"><span class="h">' + esc(t('wrong')) + '</span><span>' + esc(L([o[1], o[2]])) + '</span><span class="small">' + esc(L(st2.hint)) + '</span></div>');
            }
          };
        });
      } else {
        document.getElementById('fin').onclick = function () {
          S.scenes[u.id] = true;
          G = { cfg: { title: t('scene') + ' · ' + u.city, unit: ui, rerun: function () { runScene(ui); } }, i: sc.steps.length, qs: sc.steps, right: sc.steps.length, wrong: errors, xp: Math.max(20, 60 - errors * 10), best: sc.steps.length, results: [], learned: [], ended: false };
          endGame();
        };
      }
    }
    paint();
  }

  /* ---------- Duell-Code: 2 Handys, gleiche Fragen (Plan aus C.duelPlan) ---------- */
  var duelLevel = null, duelCodeDraft = '';
  var DUEL_LVS = ['1', '2', '3', 'P1', 'P2', 'P3'];
  function duelLvLabel(lv) { return lv.charAt(0) === 'P' ? 'P' + lv.charAt(1) + ' · ' + PLX_LV[+lv.charAt(1) - 1] : t('diff_' + ['easy', 'medium', 'hard'][+lv - 1]); }
  var PLX_LV = ['dobry', 'bardzo dobry', 'mistrz'];
  function duelRecLv() { return S.plv ? 'P' + Math.min(3, Math.max(1, S.plv)) : String(['easy', 'medium', 'hard'].indexOf(S.diff) + 1 || 1); }
  function renderDuelReady(pl) {
    var html = '<button class="btn ghost" id="back" style="justify-self:start;padding-left:0">← ' + esc(t('back')) + '</button>' +
      '<section class="card stack" style="text-align:center"><span class="eyebrow">' + esc(t('d2')) + '</span>' +
      '<div class="score num" lang="pl" style="letter-spacing:.06em">' + esc(pl.code) + '</div>' +
      '<span class="small muted">' + esc(duelLvLabel(pl.lv)) + ' · ' + pl.plan.length + ' × · ' + esc(t('d2_weight')) + String(C.duelWeight(pl.lv)).replace('.', S.base === 'de' ? ',' : '.') + '</span>' +
      '<div><span class="small">' + esc(t('d2_check')) + '</span> <b class="chip num" id="d2chk" style="font-size:1.25rem">' + esc(pl.check) + '</b></div>' +
      '<p class="small muted">' + esc(t('d2_check_d')) + '</p><p class="small muted">' + esc(t('d2_mix')) + '</p>' +
      '<button class="btn" id="d2send">' + esc(t('d2_send_code')) + '</button>' +
      '<button class="btn primary" id="d2play">' + esc(t('start')) + '</button></section>';
    shell(html);
    document.getElementById('back').onclick = function () { renderDuelSetup(); };
    document.getElementById('d2send').onclick = function () { copy('Polski Szlak \u2694 ' + pl.code + ' #' + pl.check); };
    document.getElementById('d2play').onclick = function () { startCodeDuel(pl); };
  }
  function duelQ(it) {
    if (it.k === 'q') { var pq = D.polacy[it.c][it.i]; return { type: 'mc', id: null, ask: '', big: pq.q, bigPl: true, small: true, sentence: pq.s, a: pq.a, opts: it.opts.slice(), plOpts: true, explain: pq.x, lvq: pq.lv }; }
    if (it.k === 'w') {
      var w = U[it.item[0]].words[it.item[1]], id = U[it.item[0]].id + ':' + it.item[1], ow = it.opts.map(function (x) { return U[x[0]].words[x[1]]; });
      if (it.dir === 'pl2x') return { type: 'mc', id: id, ask: t('choose_meaning'), big: w[0], say: w[0], a: meaning(w), opts: ow.map(meaning) };
      return { type: 'mc', id: id, ask: t('choose_pl'), big: meaning(w), a: w[0], say: null, sayAfter: w[0], opts: ow.map(function (x) { return x[0]; }), plOpts: true };
    }
    if (it.k === 'c') {
      var c = D.cases[it.i], q = { id: null, ask: t('case_q') + ' (' + c.base + ')', sentence: c.s, sub: L(c.tr), a: c.a, explain: L(c.case) + ': ' + L(c.why), sayAfter: c.s.replace('___', c.a) };
      if (it.type) q.type = 'type'; else { q.type = 'mc'; q.opts = it.opts.slice(); q.plOpts = true; }
      return q;
    }
    if (it.k === 't') return qTF(D.culture.tf[it.i]);
    if (it.k === 'p') { var pp = D.culture.people[it.i]; return { type: 'mc', id: null, ask: t('whoami'), clues: pp.clues.map(L), shown: 1, a: pp.name, opts: it.opts.slice(), sayAfter: pp.name }; }
    var set = D.culture.hl[it.i], val = {}; set.items.forEach(function (x) { val[x[0]] = x[1]; });
    var a0 = it.pair[0], b0 = it.pair[1];
    return { type: 'mc', id: null, ask: L(set.q), big: '', a: val[a0] > val[b0] ? a0 : b0, opts: [a0, b0], fixed: true, plOpts: true, explain: a0 + ': ' + val[a0].toLocaleString(S.base) + ' · ' + b0 + ': ' + val[b0].toLocaleString(S.base) + ' ' + L(set.unit) };
  }
  function startCodeDuel(pl) {
    runGame({ title: t('d2') + ' · ' + pl.code, qs: pl.plan.map(duelQ), duel: { code: pl.code, check: pl.check, diff: pl.diff, lv: pl.lv, base: pl.base } });
  }
  function duelResultBox(g) {
    var d = g.cfg.duel;
    return '<div class="card stack" style="width:100%;text-align:left">' +
      '<div class="row" style="justify-content:space-between"><span>' + esc(t('d2_code')) + '</span><b class="num" lang="pl">' + esc(d.code) + ' #' + esc(d.check) + '</b></div>' +
      '<div class="row" style="justify-content:space-between"><span>' + esc(t('d2_time')) + '</span><b class="num">' + esc(C.fmtTime(g.ms)) + '</b></div>' +
      '<button class="btn primary" id="d2share">' + esc(t('d2_share')) + '</button>' +
      '<label class="small" for="d2other">' + esc(t('d2_paste')) + '</label><textarea id="d2other" rows="3" placeholder="Polski Szlak \u2694 ' + esc(d.code) + ' #' + esc(d.check) + '&#10;15/20 \u00b7 2:13"></textarea>' +
      '<button class="btn" id="d2cmp">' + esc(t('d2_compare')) + '</button><div id="d2verdict" role="status"></div></div>';
  }
  function bindDuelResult(g) {
    var d = g.cfg.duel, myName = C.duelName(S.name) || t('d2_me'), me = { right: g.right, total: g.results.length, ms: g.ms, lv: d.lv, name: myName };
    var myInp = { write: 'W', speak: 'S', tap: 'T' }[S.input] || '';
    function fmtP(x) { return String(x).replace('.', S.base === 'de' ? ',' : '.'); }
    function line(p) { return esc(p.name || '?') + ' (' + esc(p.lv || '?') + '): ' + p.right + '/' + p.total + (p.ms != null ? ' · ' + esc(C.fmtTime(p.ms)) : ''); }
    document.getElementById('d2share').onclick = function () { copy(C.duelResultText(d.code, d.check, g.results, g.ms, { name: S.name, input: S.input })); };
    document.getElementById('d2cmp').onclick = function () {
      var o = C.duelReadResult(document.getElementById('d2other').value), out = document.getElementById('d2verdict'), msg, mixed = false;
      if (o && !o.lv) o.lv = d.lv;
      if (o && o.code && o.code !== d.code) { mixed = true; var op = C.duelPlan(RAW, o.code); if (o.check && (!op || op.check !== o.check)) o.badCheck = true; }
      if (!o) msg = '<p class="small">' + esc(t('d2_unreadable')) + '</p>';
      else if (o.base && o.base !== d.base) msg = '<p class="small">' + esc(t('d2_other_base')) + '</p>';
      else if (o.badCheck || (!mixed && o.check && o.check !== d.check)) msg = '<p class="small">' + esc(t('d2_other_check')) + '</p>';
      else {
        o.name = o.name || '?';
        var v = C.duelCompare(me, o);
        msg = '<h2>' + esc(v > 0 ? t('d2_win') : (v < 0 ? t('d2_lose') : t('tie'))) + '</h2>' +
          (mixed ? '<p class="small"><b>' + esc(t('d2_mixed')) + '</b></p>' : '') +
          '<p class="small muted num">' + line(me) + (mixed ? ' → ' + fmtP(C.duelScore(me)) + ' ' + esc(t('d2_pts')) : '') + '<br>' + line(o) + (mixed ? ' → ' + fmtP(C.duelScore(o)) + ' ' + esc(t('d2_pts')) : '') + (o.check && !mixed ? '<br>' + esc(t('d2_same')) : '') + '</p>' +
          (o.input && myInp && o.input !== myInp ? '<p class="small muted">' + esc(t('d2_inp_diff')) + '</p>' : '');
        var key = String(C.hash([d.code, g.right, g.ms, o.code, o.name.toLowerCase(), o.right, o.ms].join('|')));
        if (!o.signed) msg += '<p class="small muted">' + esc(t('rank_unsigned')) + '</p>';
        else if (S.rankSeen.indexOf(key) >= 0) msg += '<p class="small muted">' + esc(t('rank_dupe')) + '</p>';
        else {
          C.rankAdd(S.rank, me, v); C.rankAdd(S.rank, o, -v);
          S.rankSeen.push(key); if (S.rankSeen.length > 300) S.rankSeen = S.rankSeen.slice(-300); save();
          msg += '<p class="small">' + esc(t('rank_added')) + '</p>';
        }
      }
      out.innerHTML = msg;
    };
  }

  /* ---------- Lokale Rangliste (S.rank, Logik in C.rankAdd/C.rankList) ---------- */
  function rankBox() {
    var list = C.rankList(S.rank), h = '<section class="card stack"><b>' + esc(t('rank')) + '</b><p class="small muted">' + esc(t('rank_d')) + '</p>';
    if (!list.length) return h + '<p class="small">' + esc(t('rank_empty')) + '</p></section>';
    h += '<table class="small num" style="width:100%;border-collapse:collapse"><thead><tr><th scope="col" style="text-align:left">#</th><th scope="col" style="text-align:left">' + esc(t('players')) + '</th><th scope="col">' + esc(t('rank_g')) + '</th><th scope="col">' + esc(t('rank_w')) + '</th><th scope="col">' + esc(t('rank_d2')) + '</th><th scope="col">' + esc(t('rank_pts')) + '</th></tr></thead><tbody>' +
      list.slice(0, 20).map(function (e, i) { return '<tr><td>' + (i + 1) + '</td><td style="text-align:left">' + esc(e.name) + '</td><td style="text-align:center">' + e.g + '</td><td style="text-align:center">' + e.w + '</td><td style="text-align:center">' + e.d + '</td><td style="text-align:center">' + String(e.pts).replace('.', S.base === 'de' ? ',' : '.') + '</td></tr>'; }).join('') + '</tbody></table>';
    return h + '<button class="btn ghost" id="rankclr">' + esc(t('rank_clear')) + '</button></section>';
  }

  /* ---------- Familienduell ---------- */
  var duelMode = 'quiz';
  function renderDuelSetup() {
    if (!RAW.polacy && RAW.polacyLazy) try { needPolacy(function () {}, true); } catch (e) {}
    if (!duelLevel) duelLevel = duelRecLv();
    if (!S.rank || typeof S.rank !== 'object') S.rank = {};
    if (!Array.isArray(S.rankSeen)) S.rankSeen = [];
    var html = '<button class="btn ghost" id="back" style="justify-self:start;padding-left:0">← ' + esc(t('back')) + '</button><h1>' + esc(t('duel')) + '</h1>' +
      '<section class="card stack"><b>' + esc(t('d2')) + '</b><p class="small muted">' + esc(t('d2_d')) + '</p>' +
      '<label class="small" for="d2name"><b>' + esc(t('d2_name')) + '</b></label><input type="text" id="d2name" maxlength="20" autocomplete="off" value="' + esc(S.name || '') + '">' +
      '<b class="small">' + esc(t('d2_level')) + '</b><span class="small muted">' + esc(t('d2_rec')) + ': ' + esc(duelLvLabel(duelRecLv())) + '</span>' +
      '<span class="small muted">' + esc(t('d2_learn')) + '</span><div class="seg" id="d2lv">' + DUEL_LVS.slice(0, 3).map(function (lv) { return segBtn(lv, duelLvLabel(lv), duelLevel === lv); }).join('') + '</div>' +
      '<span class="small muted" lang="pl">' + esc(t('d2_pol')) + '</span><div class="seg" id="d2lvp" lang="pl">' + DUEL_LVS.slice(3).map(function (lv) { return segBtn(lv, duelLvLabel(lv), duelLevel === lv); }).join('') + '</div>' +
      '<p class="small muted">' + esc(t('d2_mix')) + '</p>' +
      '<button class="btn" id="d2new">' + esc(t('d2_new')) + '</button>' +
      '<label class="small" for="d2code">' + esc(t('d2_code')) + '</label><input type="text" id="d2code" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="KOT-472-1" value="' + esc(duelCodeDraft) + '" style="text-transform:uppercase;letter-spacing:.08em">' +
      '<p class="small" id="d2err" role="alert" hidden></p>' +
      '<button class="btn primary" id="d2go">' + esc(t('start')) + '</button></section>' + rankBox() +
      '<h2>' + esc(t('duel_d')) + '</h2>' +
      '<section class="card stack"><b>' + esc(t('players')) + '</b>' + [0, 1, 2, 3].map(function (i) { return '<input type="text" id="p' + i + '" placeholder="' + esc(t('players')) + ' ' + (i + 1) + '" value="' + (i < 2 ? esc(['Ola', 'Tomek'][i]) : '') + '" aria-label="' + esc(t('players')) + ' ' + (i + 1) + '">'; }).join('') +
      '<b>' + esc(t('pm_mode')) + '</b><div class="seg" id="dmode">' + [['quiz', t('duel_quiz')], ['pm', t('pm')]].map(function (m) { return '<button data-m="' + m[0] + '" aria-pressed="' + (duelMode === m[0]) + '"' + (m[0] === 'pm' ? ' lang="pl"' : '') + '>' + esc(m[1]) + '</button>'; }).join('') + '</div>' +
      '<p class="small muted" id="dmode-d">' + esc(duelMode === 'pm' ? t('pm_d') : t('duel_d')) + '</p>' +
      '<button class="btn primary" id="dgo">' + esc(t('start')) + '</button></section>';
    shell(html);
    document.getElementById('back').onclick = function () { go('practice'); };
    function markLv() { document.querySelectorAll('#d2lv button, #d2lvp button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-v') === duelLevel)); }); }
    function pickLv(v) { duelLevel = v; markLv(); var c0 = C.duelParse(document.getElementById('d2code').value); if (c0) { document.getElementById('d2code').value = c0.base + '-' + v; duelCodeDraft = document.getElementById('d2code').value; } }
    bindSeg('d2lv', pickLv); bindSeg('d2lvp', pickLv);
    document.getElementById('d2name').onchange = function () { S.name = C.duelName(this.value); this.value = S.name; save(); };
    document.getElementById('d2new').onclick = function () { duelCodeDraft = C.duelNewCode(Math.random, duelLevel); document.getElementById('d2code').value = duelCodeDraft; document.getElementById('d2err').hidden = true; };
    document.getElementById('d2code').oninput = function () { duelCodeDraft = this.value; var c1 = C.duelParse(this.value); if (c1 && c1.lv !== duelLevel) { duelLevel = c1.lv; markLv(); } };
    var rc = document.getElementById('rankclr');
    if (rc) rc.onclick = function () { if (!window.confirm(t('rank_clear_q'))) return; S.rank = {}; S.rankSeen = []; save(); renderDuelSetup(); };
    document.getElementById('d2go').onclick = function () {
      S.name = C.duelName(document.getElementById('d2name').value); save();
      var pc0 = C.duelParse(document.getElementById('d2code').value);
      if (pc0 && pc0.pol && !RAW.polacy) { needPolacy(function () { document.getElementById('d2go').click(); }); return; }
      var pl = C.duelPlan(RAW, document.getElementById('d2code').value), er = document.getElementById('d2err');
      if (!pl) { er.textContent = t('d2_bad'); er.hidden = false; return; }
      duelCodeDraft = pl.code; renderDuelReady(pl);
    };
    document.querySelectorAll('#dmode [data-m]').forEach(function (b) {
      b.onclick = function () {
        duelMode = b.getAttribute('data-m');
        document.querySelectorAll('#dmode [data-m]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        document.getElementById('dmode-d').textContent = duelMode === 'pm' ? t('pm_d') : t('duel_d');
      };
    });
    document.getElementById('dgo').onclick = function () {
      var ps = [0, 1, 2, 3].map(function (i) { return document.getElementById('p' + i).value.trim(); }).filter(Boolean);
      if (ps.length < 2) return; if (duelMode === 'pm') startPM(ps); else startDuel(ps);
    };
  }
  function startDuel(ps) {
    /* Alle bekommen DIESELBEN Fragen (gleiche Wörter, gleiche Antwortreihenfolge), nacheinander im Block */
    var pool = poolOpen(), base = [], qs = [], per = 5, pick = C.shuffle(pool, R).slice(0, per);
    pick.forEach(function (x, i) { base.push(i % 2 ? qListen(x, pool) : qMC(x, pool, 'pl2x')); });
    ps.forEach(function () { base.forEach(function (q) { qs.push(JSON.parse(JSON.stringify(q))); }); });
    runGame({ title: t('duel'), qs: qs, players: ps, block: per });
  }

  /* ---------- Dla Polaków: Bereich für Muttersprachler (komplett Polnisch), eigene Einstufung in 3 Stufen ---------- */
  var PCATS = ['ortografia', 'poprawnosc', 'aspekt', 'liczebniki', 'frazeologia', 'wiedza'], polLv = 0;
  function qPol(x) { return { type: 'mc', id: null, ask: '', big: x.q, bigPl: true, small: true, sentence: x.s, a: x.a, opts: C.shuffle([x.a].concat(x.o), R), plOpts: true, explain: x.x, lvq: x.lv }; }
  function polPool(cat, lv) { var out = []; (cat ? [cat] : PCATS).forEach(function (c) { (D.polacy[c] || []).forEach(function (x) { if (!lv || x.lv === lv) out.push(x); }); }); return out; }
  function renderPolacy() {
    polUI = true;
    if (!polLv) polLv = Math.max(1, S.plv || 1);
    var lvTxt = S.plv == null ? t('pol_lvx') : t('pol_lv' + S.plv);
    function best(k) { var b = S.plBest[k + '|' + polLv]; return b != null ? '<span class="badge good num">' + b + '%</span>' : ''; }
    shell('<div lang="pl" class="stack"><button class="btn ghost" id="back" style="justify-self:start;padding-left:0">← ' + esc(t('back')) + '</button><h1>' + esc(t('pol')) + '</h1><p class="muted">' + esc(t('pol_intro')) + '</p>' +
      '<section class="card stack"><div class="row" style="justify-content:space-between"><b>' + esc(t('pol_lv')) + '</b><span class="chip">' + esc(lvTxt) + '</span></div>' +
      '<div class="row" style="gap:6px">' + [1, 2, 3].map(function (n) { return '<i class="pol-star' + (S.plv >= n ? ' on' : '') + '" aria-hidden="true"></i>'; }).join('') + '</div>' +
      '<button class="btn primary" id="ptest">' + esc(t('pol_test')) + '</button><p class="small muted">' + esc(t('pol_test_d')) + '</p></section>' +
      '<section class="stack"><b>' + esc(t('pol_qlv')) + '</b><div class="seg" id="plv">' + [1, 2, 3].map(function (n) { return segBtn(String(n), t('pol_lv' + n), polLv === n); }).join('') + '</div></section>' +
      '<section class="tiles">' + PCATS.map(function (c) { return tileBtn('pol:' + c, t('pol_c_' + c), t('pol_c_' + c + '_d'), best(c)); }).join('') + tileBtn('pol:mix', t('pol_mix'), t('pol_mix_d'), best('mix')) + '</section></div>');
    document.getElementById('back').onclick = function () { go('land'); };
    document.getElementById('ptest').onclick = startPolTest;
    bindSeg('plv', function (v) { polLv = +v; renderPolacy(); });
    document.querySelectorAll('[data-mode^="pol:"]').forEach(function (b) { b.onclick = function () { startPol(b.getAttribute('data-mode').slice(4)); }; });
  }
  function startPol(cat) {
    var lv = polLv, pool = polPool(cat === 'mix' ? null : cat, lv);
    if (!pool.length) pool = polPool(cat === 'mix' ? null : cat, 0);
    runGame({ title: t(cat === 'mix' ? 'pol_mix' : 'pol_c_' + cat) + ' · ' + t('pol_lv' + lv), qs: C.shuffle(pool, R).slice(0, 10).map(qPol), back: 'polacy', polKey: cat + '|' + lv, rerun: function () { startPol(cat); } });
  }
  function startPolTest() {
    var qs = [];
    [1, 2, 3].forEach(function (lv) { C.shuffle(PCATS, R).forEach(function (c) { var p = polPool(c, lv); if (p.length) qs.push(qPol(p[Math.floor(R() * p.length)])); }); });
    runGame({ title: t('pol_test'), qs: qs, back: 'polacy', polTest: true, rerun: startPolTest });
  }

  /* ---------- Gegenüber: 2 Leute, 1 Handy, geteilter Bildschirm (obere Hälfte 180° gedreht) ----------
     Beide sehen in jeder Runde DIESELBE Frage-Instanz (gleiche Antwortreihenfolge). Erster richtiger Tipp = Punkt. */
  var faceNames = ['Ola', 'Tomek'], faceN = 10;
  function renderFaceSetup() {
    shell('<button class="btn ghost" id="back" style="justify-self:start;padding-left:0">← ' + esc(t('back')) + '</button><h1>' + esc(t('face')) + '</h1>' +
      '<section class="card stack"><p class="small">' + esc(t('face_rules')) + '</p>' +
      '<b>' + esc(t('players')) + '</b>' + [0, 1].map(function (i) { return '<input type="text" id="f' + i + '" value="' + esc(faceNames[i]) + '" aria-label="' + esc(t('players')) + ' ' + (i + 1) + '">'; }).join('') +
      '<b>' + esc(t('face_n')) + '</b><div class="seg" id="fn">' + [5, 10, 15].map(function (n) { return segBtn(String(n), String(n), faceN === n); }).join('') + '</div>' +
      '<button class="btn primary" id="fgo">' + esc(t('start')) + '</button></section>');
    document.getElementById('back').onclick = function () { go('practice'); };
    bindSeg('fn', function (v) { faceN = +v; document.querySelectorAll('#fn button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-v') === v)); }); });
    document.getElementById('fgo').onclick = function () {
      faceNames = [0, 1].map(function (i) { return document.getElementById('f' + i).value.trim() || ['Ola', 'Tomek'][i]; });
      startFace();
    };
  }
  function faceQs(n) {
    var pool = poolOpen(), words = C.shuffle(pool, R), cs = C.shuffle(D.cases, R), tf = C.shuffle(D.culture.tf, R), qs = [];
    for (var i = 0; i < n; i++) {
      var k = i % 4, q;
      if (k === 0) q = qMC(words[i % words.length], pool, 'pl2x');
      else if (k === 1) q = qMC(words[i % words.length], pool, 'x2pl');
      else if (k === 2) { var c = cs[i % cs.length]; q = { ask: t('case_q') + ' (' + c.base + ')', big: c.s, sub: L(c.tr), a: c.a, opts: C.shuffle(c.opts.slice(), R), plOpts: true, small: true, sayAfter: c.s.replace('___', c.a) }; }
      else q = qTF(tf[i % tf.length]);
      if (q.opts.length > 4) q.opts = C.shuffle(q.opts.filter(function (o) { return o !== q.a; }).slice(0, 3).concat([q.a]), R);
      qs.push(q);
    }
    return qs;
  }
  function startFace() {
    G = null;
    var F = { qs: faceQs(faceN), i: 0, sc: [0, 0], out: [false, false], done: false, tId: null };
    function half(p, inner) { return '<div class="fhalf' + (p === 0 ? ' flip' : '') + '" data-p="' + p + '">' + inner + '</div>'; }
    function quit() { if (F) clearTimeout(F.tId); F = null; document.removeEventListener('keydown', onKey); go('practice'); }
    function onKey(e) { if (e.key === 'Escape' && F) quit(); }
    document.addEventListener('keydown', onKey);
    function paint() {
      var q = F.qs[F.i], plo = q.plOpts ? ' lang="pl"' : '', plb = q.plOpts || q.ask === t('tf') ? '' : ' lang="pl"';
      var body = function (p) {
        return '<div class="fhead"><b>' + esc(faceNames[p]) + '</b><span class="num fsc">' + F.sc[p] + '</span></div>' +
          '<div class="fask">' + esc(q.ask) + '</div>' +
          '<div class="fbig' + (q.small || String(q.big).length > 34 ? ' sm' : '') + '"' + plb + '>' + esc(q.big) + '</div>' +
          (q.sub ? '<div class="small muted">' + esc(q.sub) + '</div>' : '') +
          '<div class="fopts">' + q.opts.map(function (o, j) { return '<button class="opt" data-o="' + j + '"' + plo + '>' + esc(o) + '</button>'; }).join('') + '</div>' +
          '<div class="fmsg" role="status"></div>';
      };
      $app.innerHTML = '<div class="face">' + half(0, body(0)) +
        '<div class="fbar"><span class="num">' + (F.i + 1) + '/' + F.qs.length + '</span><button class="btn ghost" id="fquit">' + esc(t('face_quit')) + '</button></div>' +
        half(1, body(1)) + '</div>';
      document.getElementById('fquit').onclick = quit;
      $app.querySelectorAll('.fhalf').forEach(function (h) {
        var p = +h.getAttribute('data-p');
        h.querySelectorAll('[data-o]').forEach(function (b) {
          var fire = function (e) { if (e.type === 'pointerdown') e.preventDefault(); answer(p, +b.getAttribute('data-o')); };
          b.addEventListener('pointerdown', fire); b.addEventListener('click', fire);
        });
      });
    }
    function msg(p, txt) { $app.querySelector('.fhalf[data-p="' + p + '"] .fmsg').textContent = txt; }
    function reveal() {
      var q = F.qs[F.i];
      $app.querySelectorAll('.fhalf').forEach(function (h) {
        h.querySelectorAll('[data-o]').forEach(function (b) { b.disabled = true; if (q.opts[+b.getAttribute('data-o')] === q.a) b.classList.add('right'); });
        h.querySelector('.fsc').textContent = F.sc[+h.getAttribute('data-p')];
      });
      if (q.sayAfter || q.say) speak(q.sayAfter || q.say);
      F.tId = setTimeout(function () { if (!F) return; F.i++; F.out = [false, false]; F.done = false; if (F.i >= F.qs.length) end(); else paint(); }, 1800);
    }
    function answer(p, j) {
      if (!F || F.done || F.out[p]) return;
      var q = F.qs[F.i], h = $app.querySelector('.fhalf[data-p="' + p + '"]');
      if (q.opts[j] === q.a) {
        F.done = true; F.sc[p]++; msg(p, t('face_point')); msg(1 - p, faceNames[p] + ' ' + t('face_fast'));
        try { if (navigator.vibrate) navigator.vibrate(40); } catch (e) {}
        reveal();
      } else {
        F.out[p] = true; h.querySelector('[data-o="' + j + '"]').classList.add('wrong');
        h.querySelectorAll('[data-o]').forEach(function (b) { b.disabled = true; });
        msg(p, t('face_wrong'));
        if (F.out[0] && F.out[1]) { F.done = true; msg(0, t('face_nobody')); msg(1, t('face_nobody')); reveal(); }
      }
    }
    function end() {
      document.removeEventListener('keydown', onKey);
      var tie = F.sc[0] === F.sc[1];
      var body = function (p) {
        return '<div class="fend"><h2>' + esc(tie ? t('tie') : F.sc[p] > F.sc[1 - p] ? t('face_win') : t('face_lose')) + '</h2>' +
          '<div class="fscore num">' + F.sc[p] + ' : ' + F.sc[1 - p] + '</div><div class="small muted">' + esc(faceNames[p]) + ' – ' + esc(faceNames[1 - p]) + '</div></div>';
      };
      $app.innerHTML = '<div class="face">' + half(0, body(0)) +
        '<div class="fbar"><button class="btn primary" id="fagain">' + esc(t('again')) + '</button><button class="btn ghost" id="fquit">' + esc(t('face_quit')) + '</button></div>' +
        half(1, body(1)) + '</div>';
      document.getElementById('fagain').onclick = function () { startFace(); };
      document.getElementById('fquit').onclick = function () { F = null; go('practice'); };
      document.getElementById('fagain').focus();
    }
    paint();
  }

  /* ---------- Państwa-Miasta (Stadt-Land-Fluss) ---------- */
  var PM = null;
  function startPM(ps) {
    pmStop();
    PM = { ps: ps, cats: C.shuffle(D.pm.cats, R).slice(0, 5), letters: C.shuffle(D.pm.letters, R).slice(0, 3), round: 0, pi: 0, ans: null, ok: null, tot: ps.map(function () { return 0; }), tId: null };
    pmRound();
  }
  function pmStop() { if (PM && PM.tId) { clearInterval(PM.tId); PM.tId = null; } }
  function pmQuit() { pmStop(); PM = null; go('practice'); }
  function pmTop(extra) {
    return '<div class="game-top"><button class="icon-btn" id="quit" aria-label="' + esc(t('back')) + '">' + I.x + '</button><div class="bar"><i style="width:' + (PM.round / PM.letters.length * 100) + '%"></i></div>' + (extra || '') + '</div>';
  }
  function pmRound() {
    PM.pi = 0;
    PM.ans = PM.ps.map(function () { return PM.cats.map(function () { return ''; }); });
    PM.ok = PM.ps.map(function () { return PM.cats.map(function () { return false; }); });
    pmPass();
  }
  function pmPass() {
    view = 'game';
    shell('<section class="game">' + pmTop() + '<div class="prompt"><span class="eyebrow"><span lang="pl">' + esc(t('pm')) + '</span> · ' + esc(t('pm_round')) + ' ' + (PM.round + 1) + '/' + PM.letters.length + '</span>' +
      '<p class="muted">' + esc(t('pm_pass')) + '</p><div class="big">' + esc(PM.ps[PM.pi]) + '</div><p class="small muted">' + esc(t('pm_lookaway')) + '</p></div>' +
      (PM.round === 0 && PM.pi === 0 ? '<div class="card small">' + esc(t('pm_rules')) + '</div>' : '') +
      '<button class="btn primary block" id="pmgo">' + esc(t('pm_ready')) + '</button></section>', false);
    document.getElementById('quit').onclick = pmQuit;
    document.getElementById('pmgo').onclick = pmPlay;
  }
  function pmPlay() {
    var letter = PM.letters[PM.round], secs = { easy: 90, medium: 60, hard: 45 }[S.diff] || 60, left = secs, done = false;
    shell('<section class="game">' + pmTop('<span class="timer num" id="pmt">' + left + '</span>') +
      '<div class="prompt"><span class="eyebrow">' + esc(PM.ps[PM.pi]) + ' · ' + esc(t('pm_letter')) + '</span><div class="pm-letter" lang="pl">' + esc(letter) + '</div></div>' +
      '<form id="pmf" class="stack" autocomplete="off">' + PM.cats.map(function (c, ci) {
        return '<label class="stack" style="gap:4px"><span class="small"><b lang="pl">' + esc(c.pl) + '</b> <span class="muted">· ' + esc(L([c.de, c.en])) + '</span></span>' +
          '<input type="text" id="pm' + ci + '" lang="pl" autocapitalize="off" spellcheck="false" placeholder="' + esc(letter) + '…"></label>';
      }).join('') + '<button class="btn primary block" type="submit">' + esc(t('pm_done')) + '</button></form></section>', false);
    document.getElementById('quit').onclick = pmQuit;
    function fin() {
      if (done || !PM) return; done = true; pmStop();
      PM.ans[PM.pi] = PM.cats.map(function (c, ci) { var el = document.getElementById('pm' + ci); return el ? el.value.trim() : ''; });
      PM.pi++;
      if (PM.pi < PM.ps.length) pmPass(); else pmReview();
    }
    document.getElementById('pmf').onsubmit = function (e) { e.preventDefault(); fin(); };
    document.getElementById('pm0').focus();
    pmStop();
    PM.tId = setInterval(function () { left--; var el = document.getElementById('pmt'); if (el) el.textContent = Math.max(left, 0); if (left <= 0) fin(); }, 1000);
  }
  function pmReview() {
    var letter = PM.letters[PM.round];
    PM.ans.forEach(function (row, pi) { row.forEach(function (a, ci) { PM.ok[pi][ci] = C.pmKnown(a, letter, PM.cats[ci].words); }); });
    var ex = PM.cats.map(function (c) { return C.shuffle(c.words.filter(function (w) { return C.pmLetterOk(w, letter); }), R).slice(0, 3); });
    function paint() {
      var html = '<section class="game">' + pmTop() + '<div class="prompt"><span class="eyebrow">' + esc(t('pm_check')) + ' · ' + esc(t('pm_letter')) + '</span><div class="pm-letter" lang="pl">' + esc(letter) + '</div></div>';
      PM.cats.forEach(function (c, ci) {
        html += '<div class="card stack"><b><span lang="pl">' + esc(c.pl) + '</span> <span class="muted small">· ' + esc(L([c.de, c.en])) + '</span></b>' +
          PM.ps.map(function (p, pi) {
            var a = PM.ans[pi][ci], ok = PM.ok[pi][ci], canTg = a && C.pmLetterOk(a, letter);
            return '<div class="row" style="justify-content:space-between;flex-wrap:nowrap"><span class="grow"><span class="small muted">' + esc(p) + '</span><br><b lang="pl">' + (a ? esc(a) : '–') + '</b></span>' +
              (canTg ? '<button class="chip pm-tg' + (ok ? ' on' : '') + '" data-p="' + pi + '" data-c="' + ci + '" aria-pressed="' + ok + '">' + esc(ok ? t('pm_valid') : t('pm_invalid')) + '</button>'
                : '<span class="chip">' + esc(t('pm_invalid')) + '</span>') + '</div>';
          }).join('') +
          (ex[ci].length ? '<span class="small muted">' + esc(t('pm_examples')) + ': <span lang="pl">' + esc(ex[ci].join(', ')) + '</span></span>' : '') + '</div>';
      });
      html += '<button class="btn primary block" id="pmc">' + esc(t('pm_count')) + '</button></section>';
      shell(html, false);
      document.getElementById('quit').onclick = pmQuit;
      document.querySelectorAll('.pm-tg').forEach(function (b) {
        b.onclick = function () { var pi = +b.getAttribute('data-p'), ci = +b.getAttribute('data-c'), y = window.scrollY; PM.ok[pi][ci] = !PM.ok[pi][ci]; paint(); window.scrollTo(0, y); };
      });
      document.getElementById('pmc').onclick = pmScoreRound;
    }
    paint(); window.scrollTo(0, 0);
  }
  function pmScoreRound() {
    var pts = PM.ps.map(function () { return 0; });
    PM.cats.forEach(function (c, ci) {
      C.pmScore(PM.ps.map(function (p, pi) { return PM.ans[pi][ci]; }), PM.ps.map(function (p, pi) { return PM.ok[pi][ci]; }))
        .forEach(function (v, pi) { pts[pi] += v; });
    });
    pts.forEach(function (v, pi) { PM.tot[pi] += v; });
    PM.round++;
    var last = PM.round >= PM.letters.length, max = Math.max.apply(null, PM.tot), win = PM.ps.filter(function (p, i) { return PM.tot[i] === max; });
    var rows = PM.ps.map(function (p, i) { return '<div class="row" style="justify-content:space-between"><b>' + esc(p) + '</b><span class="num">+' + pts[i] + ' · <b>' + PM.tot[i] + '</b></span></div>'; }).join('');
    shell('<section class="result pop"><span class="eyebrow" lang="pl">' + esc(t('pm')) + '</span><h1>' + esc(last ? t('done') : t('pm_round') + ' ' + PM.round + '/' + PM.letters.length) + '</h1>' +
      '<div class="card stack" style="width:100%;text-align:left"><span class="eyebrow">' + esc(t('pm_total')) + '</span>' + rows + '</div>' +
      (last ? '<h2>' + esc(win.length > 1 ? t('tie') : win[0] + ' ' + t('winner')) + '</h2><div class="row" style="width:100%"><button class="btn" id="again" style="flex:1">' + esc(t('again')) + '</button><button class="btn primary" id="home" style="flex:1">' + esc(t('home')) + '</button></div>'
        : '<button class="btn primary block" id="pmn">' + esc(t('pm_next_round')) + '</button>') + '</section>', false);
    if (last) {
      var ps = PM.ps; markActive(); save();
      document.getElementById('again').onclick = function () { startPM(ps); };
      document.getElementById('home').onclick = function () { PM = null; go('home'); };
    } else document.getElementById('pmn').onclick = pmRound;
  }

  /* ---------- Start ---------- */
  /* ================================================================
     Prüfmodus für Muttersprachler (3.0): polski.arndt-software.de/?review
     Alle polnischen Inhalte nacheinander: ✓ poprawne / ✗ do poprawy (+ Vorschlag). Ergebnisse gehen in ps_feedback,
     ✓ gesammelt in Paketen, ✗ sofort. Fortschritt bleibt im Browser (localStorage polski_szlak_review).
     ================================================================ */
  var REVIEW = /[?&]review\b/.test(location.search), RVK = 'polski_szlak_review', RV = null, rvSec = 'new', rvCur = null, rvBad = false;
  var RVX = { title: 'Sprawdzanie treści', intro: 'Dziękujemy za pomoc! Sprawdź, czy polskie zdania są poprawne i naturalne, a tłumaczenia pasują. Formy w nawiasach {…|…} pokazujemy jako wersję męską i żeńską.', name: 'Twoje imię (opcjonalnie)', all: 'Wszystko', units_done: 'Sprawdzone w całości', newer: 'Najpierw: Szlak 2, 3 i pakiety', ok: '✓ Poprawne', bad: '✗ Do poprawy', skip: 'Pomiń', how: 'Jak powinno być? Co jest nie tak?', send: 'Wyślij uwagę', done: 'Gotowe! Wszystko w tej części sprawdzone.', prog: 'sprawdzone', sent: 'Wysłano', pend: 'czeka na wysłanie', flush: 'Wyślij teraz', export: 'Wyniki jako tekst (kopia zapasowa)', copy: 'Kopiuj', fail: 'Brak połączenia – wyniki są zapisane i zostaną wysłane później.', back: 'Do aplikacji', listen: 'Odsłuchaj', undo: 'Cofnij ostatnie',
    secs: { rd: 'Książka (Szlak 3)', dl: 'Dialogi', pi: 'Pisanie (wzory)', w: 'Słówka', s: 'Zdania', sc: 'Scenki', l: 'List i pocztówki', m: 'Misje', c: 'Przypadki', a: 'Aspekt', v: 'Czasowniki', t: 'Łamańce językowe', k: 'Krasnale', p: 'Dla Polaków' } };
  /* 3.7 Prüfstand vom Server (alle Prüfer, nur Schlüssel + Vorname): auf jedem Gerät sichtbar, was schon geprüft ist */
  var RVS = null, rvsTried = false;
  function rvDone(k) { return !!(RV.res[k] || (RVS && RVS[k])); }
  function rvLoadServer() {
    if (rvsTried) return; rvsTried = true;
    sbFetch('/rest/v1/rpc/ps_review_status', { method: 'POST', body: {} }).then(function (rows) {
      if (!Array.isArray(rows)) return; RVS = {}; rows.forEach(function (r) { if (r && r.k) RVS[r.k] = { ok: !!r.ok, who: r.who || '' }; }); if (REVIEW) renderReview();
    }, function () {});
  }
  /* Ganze Orte, die vollständig geprüft sind (eigene Ergebnisse + Server), mit Namen der Prüfer */
  function rvUnitsDone(all) {
    var by = {}; all.forEach(function (x) { var m = /^(?:w|s|sc|r|rq):([a-z]{3})/.exec(x.k); if (!m) return; var u = by[m[1]] = by[m[1]] || { n: 0, d: 0, who: {} }; u.n++;
      if (rvDone(x.k)) { u.d++; var w = RV.res[x.k] ? (RV.name || '').split(' ')[0] : (RVS && RVS[x.k] && RVS[x.k].who); if (w) u.who[w] = 1; } });
    return Object.keys(by).filter(function (id) { return by[id].d === by[id].n; }).map(function (id) { var u = unitById(id); return (u ? u.city : id) + ' ✓' + (Object.keys(by[id].who).length ? ' (' + Object.keys(by[id].who).join(', ') + ')' : ''); });
  }
  function rvLoad() { try { RV = JSON.parse(localStorage.getItem(RVK) || 'null'); } catch (e) {} if (!RV || typeof RV !== 'object') RV = { name: '', res: {}, pend: [], hist: [] }; RV.res = RV.res || {}; RV.pend = RV.pend || []; RV.hist = RV.hist || []; }
  function rvSave() { try { localStorage.setItem(RVK, JSON.stringify(RV)); } catch (e) {} }
  function rvShow(s) { return C.hasG(s) ? C.gform(s, 'm') + '  ·  ' + C.gform(s, 'f') : String(s); }
  function rvItems() {
    var it = [], R0 = RAW;
    function add(k, sec, pl, de, en, note) { it.push({ k: k, sec: sec, pl: rvShow(pl), de: de ? rvShow(de) : '', en: en ? rvShow(en) : '', note: note || '', r: rvR }); }
    var rvR = 1;
    R0.units.forEach(function (u) { rvR = u.pack ? 2 : (u.r || 1);
      u.words.forEach(function (w, i) { if (!isOff(u, i)) add('w:' + u.id + ':' + i, 'w', w[0], w[1], w[2], u.city); });
      u.sentences.forEach(function (s, i) { add('s:' + u.id + ':' + i, 's', s[0], s[1], s[2], u.city); });
      if (u.read) {
        u.read.lines.forEach(function (l, i) { add('r:' + u.id + ':' + i, 'rd', l.pl, l.tr[0], l.tr[1], u.city + ' · ' + L(u.read.t)); });
        u.read.q.forEach(function (q, i) { add('rq:' + u.id + ':' + i, 'rd', q.q + '  →  ' + q.o.join(' / '), q.tr[0], q.tr[1], u.city + ' · ✓ ' + q.o[q.a]); });
      }
      if (u.listen) {
        u.listen.lines.forEach(function (l, i) { add('dl:' + u.id + ':' + i, 'dl', l[1], l[2], l[3], u.city + ' · ' + u.listen.who[l[0]][0]); });
        u.listen.q.forEach(function (q, i) { add('dq:' + u.id + ':' + i, 'dl', q.q + '  →  ' + q.o.join(' / '), q.tr[0], q.tr[1], u.city + ' · ✓ ' + q.o[q.a]); });
      }
      if (u.scene) u.scene.steps.forEach(function (st, si) {
        add('sc:' + u.id + ':' + si + ':n', 'sc', st.npc[0], st.npc[1], st.npc[2], u.city + ' · NPC');
        st.opts.forEach(function (o, oi) { add('sc:' + u.id + ':' + si + ':' + oi, 'sc', o[0], o[1], o[2], u.city + (o[3] ? ' · ✓' : ' · (zła odpowiedź – ma być poprawna polszczyzna, ale nie pasuje do sytuacji)')); });
      });
    });
    rvR = 1;
    [['l', R0.letter], ['d', R0.diary]].forEach(function (x) { rvR = x[0] === 'd' ? 2 : 1; if (x[1]) x[1].lines.forEach(function (l, i) { add(x[0] + ':' + i, 'l', l.pl, l.tr[0], l.tr[1]); }); });
    rvR = 2;
    Object.keys(R0.missions || {}).forEach(function (k) { add('m:' + k, 'm', R0.missions[k].pl, R0.missions[k].d[0], R0.missions[k].d[1]); });
    rvR = 3;
    (R0.write || []).forEach(function (w) { add('pi:' + w.id + ':t', 'pi', w.pl, w.d[0], w.d[1], w.lv + ' · zadanie'); w.pts.forEach(function (p, i) { add('pi:' + w.id + ':p' + i, 'pi', p[0], p[1], p[2], w.lv + ' · punkt ' + (i + 1)); }); add('pi:' + w.id + ':m', 'pi', w.model.replace(/\n/g, ' / '), w.mt[0], w.mt[1], w.lv + ' · wzór odpowiedzi'); });
    rvR = 1;
    (R0.cases || []).forEach(function (c, i) { add('c:' + i, 'c', c.s.replace('___', c.a), c.tr[0], c.tr[1], c.base + ' → ' + c.a + ' · ' + c.case[0]); });
    (R0.aspects || []).forEach(function (c, i) { add('a:' + i, 'a', c.s.replace('___', c.a), c.tr[0], c.tr[1], c.base + ' → ' + c.a); });
    (R0.verbs || []).forEach(function (v) { add('v:' + v.inf, 'v', v.inf + ': ' + v.pres.join(', ') + ' | ' + v.past.join(', '), v.de, v.en); });
    (R0.twisters || []).forEach(function (x, i) { add('t:' + i, 't', x[0], x[1], x[2]); });
    (R0.krasnale || []).forEach(function (x, i) { add('k:' + i, 'k', x[0] + ' – ' + x[1], x[2], x[3]); });
    Object.keys(R0.polacy || {}).forEach(function (c) { R0.polacy[c].forEach(function (x, i) { add('p:' + c + ':' + i, 'p', (x.s ? x.s.replace('___', x.a) + '  —  ' : '') + x.q + ' → ' + x.a, '', '', 'Źle: ' + x.o.join(' / ') + (x.x ? ' · ' + x.x : '')); }); });
    return it;
  }
  function rvSend(msg, ctx) { return sbFetch('/rest/v1/ps_feedback', { method: 'POST', prefer: 'return=minimal', body: { msg: String(msg).slice(0, 1000), ctx: String(ctx).slice(0, 500), lang: S.base === 'en' ? 'en' : 'de', ver: APP_VER } }); } /* Tabelle erlaubt nur de/en; „review“ steht im ctx */
  function rvFlush() {
    if (!RV.pend.length) return Promise.resolve();
    var batch = RV.pend.slice(0, 60);
    return rvSend('REVIEW ✓ ' + batch.length + ': ' + batch.join(' '), 'review|' + (RV.name || '?')).then(function () { RV.pend = RV.pend.slice(batch.length); rvSave(); return rvFlush(); });
  }
  function renderReview() {
    if (!RV) rvLoad();
    rvLoadServer();
    var all = rvItems(), secs = {}, list = all.filter(function (x) { secs[x.sec] = secs[x.sec] || { n: 0, d: 0 }; secs[x.sec].n++; if (rvDone(x.k)) secs[x.sec].d++; return rvSec === 'all' || x.sec === rvSec || (rvSec === 'new' && x.r >= 2); });
    var done = list.filter(function (x) { return rvDone(x.k); }).length;
    if (!rvCur || !list.some(function (x) { return x.k === rvCur; }) || rvDone(rvCur)) { var nx = list.filter(function (x) { return !rvDone(x.k); })[0]; rvCur = nx ? nx.k : null; rvBad = false; }
    var cur = list.filter(function (x) { return x.k === rvCur; })[0];
    var tot = all.filter(function (x) { return rvDone(x.k); }).length;
    var html = '<section class="stack" lang="pl"><h1>' + esc(RVX.title) + '</h1><p class="small">' + esc(RVX.intro) + '</p>' +
      '<label class="fld">' + esc(RVX.name) + '<input type="text" id="rv-name" maxlength="30" autocomplete="name" value="' + esc(RV.name) + '"></label>' +
      '<div class="seg rv-secs" id="rv-sec">' + segBtn('new', RVX.newer + ' ' + all.filter(function (x) { return x.r >= 2 && rvDone(x.k); }).length + '/' + all.filter(function (x) { return x.r >= 2; }).length, rvSec === 'new') + segBtn('all', RVX.all + ' ' + tot + '/' + all.length, rvSec === 'all') + Object.keys(secs).map(function (k) { return segBtn(k, RVX.secs[k] + ' ' + secs[k].d + '/' + secs[k].n, rvSec === k); }).join('') + '</div>' +
      '<div class="row small muted num"><div class="bar" style="flex:1"><i style="width:' + (list.length ? done / list.length * 100 : 0) + '%"></i></div>' + done + '/' + list.length + ' ' + esc(RVX.prog) + '</div>';
    var ud = rvUnitsDone(all);
    if (ud.length) html += '<details class="card"><summary class="small" style="cursor:pointer;font-weight:700">' + esc(RVX.units_done) + ' (' + ud.length + ')</summary><p class="small">' + esc(ud.join(' · ')) + '</p></details>';
    if (cur) {
      html += '<article class="card stack rv-card"><span class="eyebrow">' + esc(RVX.secs[cur.sec]) + (cur.note ? ' · ' + esc(cur.note) : '') + ' · <span class="num">' + esc(cur.k) + '</span></span>' +
        '<div class="row" style="align-items:start;flex-wrap:nowrap"><p class="rv-pl grow">' + esc(cur.pl) + '</p><button class="icon-btn" id="rv-say" aria-label="' + esc(RVX.listen) + '">' + I.spk + '</button></div>' +
        (cur.de ? '<p class="small" lang="de">DE: ' + esc(cur.de) + '</p>' : '') + (cur.en ? '<p class="small" lang="en">EN: ' + esc(cur.en) + '</p>' : '') +
        (rvBad ? '<label class="fld">' + esc(RVX.how) + '<textarea id="rv-txt" rows="3" maxlength="800"></textarea></label><div class="row"><button class="btn primary" id="rv-send">' + esc(RVX.send) + '</button><button class="btn ghost" id="rv-cancel">' + esc(RVX.skip) + '</button></div>'
          : '<div class="row"><button class="btn primary" id="rv-ok" style="flex:1">' + esc(RVX.ok) + '</button><button class="btn" id="rv-bad" style="flex:1">' + esc(RVX.bad) + '</button></div><button class="btn ghost" id="rv-skip" style="justify-self:start">' + esc(RVX.skip) + ' →</button>') +
        '<p class="small muted" id="rv-st" role="status"></p></article>';
    } else html += '<div class="banner pop"><strong>' + esc(RVX.done) + '</strong></div>';
    html += '<div class="row">' + (RV.hist.length ? '<button class="btn ghost" id="rv-undo">↶ ' + esc(RVX.undo) + '</button>' : '') + (RV.pend.length ? '<button class="btn" id="rv-flush">' + esc(RVX.flush) + ' (' + RV.pend.length + ' ' + esc(RVX.pend) + ')</button>' : '') + '</div>' +
      '<details class="card"><summary class="small" style="cursor:pointer;font-weight:700">' + esc(RVX.export) + '</summary><textarea id="rv-exp" rows="6" style="width:100%;margin-top:8px">' + esc(Object.keys(RV.res).map(function (k) { return k + ' ' + RV.res[k]; }).join('\n')) + '</textarea><button class="btn" id="rv-copy">' + esc(RVX.copy) + '</button></details>' +
      '<a class="btn ghost" href="./" style="justify-self:start">← ' + esc(RVX.back) + '</a></section>';
    shell(html, false);
    var st = function (m) { var e = document.getElementById('rv-st'); if (e) e.textContent = m; };
    document.getElementById('rv-name').onchange = function (e) { RV.name = e.target.value.trim().slice(0, 30); rvSave(); };
    bindSeg('rv-sec', function (v) { rvSec = v; rvCur = null; renderReview(); });
    var b;
    if ((b = document.getElementById('rv-say'))) b.onclick = function () { ttsSpeak(C.gform(cur.pl.split('  ·  ')[0].split(' → ')[0], 'm')); };
    if ((b = document.getElementById('rv-ok'))) b.onclick = function () { RV.res[cur.k] = 'ok'; RV.pend.push(cur.k); RV.hist.push(cur.k); rvSave(); if (RV.pend.length >= 20) rvFlush().catch(function () {}); renderReview(); };
    if ((b = document.getElementById('rv-bad'))) b.onclick = function () { rvBad = true; renderReview(); setTimeout(function () { var t2 = document.getElementById('rv-txt'); if (t2) t2.focus(); }, 30); };
    if ((b = document.getElementById('rv-skip'))) b.onclick = function () { var idx = list.indexOf(cur), nx = list.slice(idx + 1).concat(list.slice(0, idx)).filter(function (x) { return !rvDone(x.k); })[0]; rvCur = nx ? nx.k : null; renderReview(); };
    if ((b = document.getElementById('rv-cancel'))) b.onclick = function () { rvBad = false; renderReview(); };
    if ((b = document.getElementById('rv-send'))) b.onclick = function () {
      var txt = document.getElementById('rv-txt').value.trim(), item = cur; if (!txt) return;
      b.disabled = true; st('…');
      RV.res[item.k] = 'bad: ' + txt.replace(/\s+/g, ' '); RV.hist.push(item.k); rvSave();
      rvSend('REVIEW ✗ [' + item.k + '] ' + item.pl + ' → ' + txt, 'review|' + (RV.name || '?') + '|' + item.k).then(function () { toast(RVX.sent); rvBad = false; renderReview(); },
        function () { copy('[' + item.k + '] ' + item.pl + ' → ' + txt); toast(RVX.fail); rvBad = false; renderReview(); });
    };
    if ((b = document.getElementById('rv-undo'))) b.onclick = function () { var k = RV.hist.pop(); if (k) { delete RV.res[k]; RV.pend = RV.pend.filter(function (x) { return x !== k; }); rvCur = k; rvBad = false; } rvSave(); renderReview(); };
    if ((b = document.getElementById('rv-flush'))) b.onclick = function () { b.disabled = true; rvFlush().then(function () { toast(RVX.sent); renderReview(); }, function () { toast(RVX.fail); renderReview(); }); };
    if ((b = document.getElementById('rv-copy'))) b.onclick = function () { copy(document.getElementById('rv-exp').value); };
  }
  if (REVIEW) document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden' && RV && RV.pend.length) rvFlush().catch(function () {}); });

  function boot() {
    if (REVIEW) { needS3(function () { renderReview(); }); needWrite(function () { renderReview(); }, true); needDlg(function () { renderReview(); }, true); renderReview(); if (!RAW.polacy && RAW.polacyLazy) needPolacy(function () { renderReview(); }); return; }
    if (isApple() && !S.vsrc && !S.vsrcAuto) { S.vsrc = 'gosia'; S.vsrcAuto = 1; save(); } /* 3.13: iPhone einmalig auf Gosia (Tondatei ignoriert den Stummschalter); eigene Wahl danach bleibt */
    setTimeout(function () { needCult(function () {}, true); }, 4000);
    startSafety(); sbFromHash(); if (S.vsrc) needAV(); else setTimeout(function () { needAV(); }, 3000); /* 3.9: Muttersprachler-Aufnahmen auch ohne App-Stimme */
    /* Erst zeichnen, wenn Szlak 2/3 da sind (aus dem Cache: Millisekunden) – spätestens nach 1,2 s; kommt es später, Startseite neu zeichnen */
    var first = false;
    function go1() { if (first) return; first = true; render(); setTimeout(installHint, 1200); if (A && A.uid) syncNow(); }
    needS3(function () { if (first) { if (!G && tab === 'home') render(); } else go1(); });
    setTimeout(go1, 1200);
  }
  if (window.claude && window.claude.hot && window.claude.hot.ready) window.claude.hot.ready(boot); else boot();

  /* Service Worker nur im eigenen Hosting (nicht in Vorschauen/iframes) */
  try { if ('serviceWorker' in navigator && location.protocol === 'https:' && window.top === window.self && document.documentElement.getAttribute('data-pwa') === '1') navigator.serviceWorker.register('sw.js'); } catch (e) {}

  window.PSApp = { state: function () { return S; }, startMode: startMode, go: go, game: function () { return G; }, data: function () { return D; } };
})();
