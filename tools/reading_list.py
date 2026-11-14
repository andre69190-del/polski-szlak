#!/usr/bin/env python3
"""Erstellt nummerierte Leselisten für Magdalenas Aufnahmen (Pakete 1–3).
   python3 tools/reading_list.py  -> docs/aufnahmen/paketN_*.html + paketN_manifest.json (PDF über Playwright, siehe unten)
   Formen {männlich|weiblich} werden aufgelöst; unterscheiden sie sich, werden beide gelesen."""
import json, re, pathlib, html, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
ROOT = pathlib.Path(__file__).resolve().parent.parent
D = json.loads((ROOT / 'src' / 'data.json').read_text(encoding='utf-8'))
GM = re.compile(r'\{([^{}|]*)\|([^{}|]*)\}')
def norm(t): return re.sub(r'\s+', ' ', str(t).replace('…', '')).strip().lower()
def fnv(s):
    h = 2166136261
    for unit in s.encode('utf-16-le').hex() and [int.from_bytes(s.encode('utf-16-le')[i:i+2], 'little') for i in range(0, len(s.encode('utf-16-le')), 2)]:
        h ^= unit; h = (h * 16777619) & 0xFFFFFFFF
    return '%08x' % h
def forms(t):
    a, b = GM.sub(lambda m: m.group(1), t), GM.sub(lambda m: m.group(2), t)
    return [(a, '')] if a == b else [(a, 'männlich'), (b, 'weiblich')]

def scene_rows(u, n, seen):
    rows = []
    for s in u['scene']['steps']:
        for who, t in [('Gegenüber', s['npc'][0])] + [('Antwort', o[0]) for o in s['opts'] if o[3]]:
            for txt, g in forms(t):
                k = fnv(norm(txt))
                if k in seen: continue
                seen.add(k); n += 1
                rows.append({'n': n, 'who': who, 'form': g, 'text': txt, 'key': k})
    return rows, n

def read_rows(u, n, seen):
    rows = []
    for l in u['read']['lines']:
        for txt, g in forms(l['pl']):
            k = fnv(norm(txt))
            if k in seen: continue
            seen.add(k); n += 1
            rows.append({'n': n, 'who': 'Erzählung', 'form': g, 'text': txt, 'key': k})
    return rows, n

PAKETE = [
    (1, 'Szenen Szlak 1', 'Stadt', lambda u: u.get('r', 1) == 1 and u.get('scene'), scene_rows, lambda u: u['city']),
    (2, 'Buch „Klucz z Wieliczki“ (Szlak 3)', 'Kapitel', lambda u: u.get('read'), read_rows, lambda u: u['read']['t'][0] + ' · ' + u['city']),
    (3, 'Szenen Szlak 2 und 3', 'Stadt', lambda u: u.get('r', 1) in (2, 3) and u.get('scene'), scene_rows, lambda u: u['city']),
]
FILES = {1: 'paket1_szenen_szlak1', 2: 'paket2_buch', 3: 'paket3_szenen_szlak2_3'}
HINT = {2: '<p><b>Erst einsprechen, wenn die Kapitel geprüft sind</b> (Prüfmodus in der App), sonst wird ein Fehler mit aufgenommen. Ruhig und erzählend lesen, wie ein Hörbuch.</p>'}
out = ROOT / 'docs' / 'aufnahmen'; out.mkdir(parents=True, exist_ok=True)
for nr, title, unit, sel, fn, label in PAKETE:
    groups, n, seen = [], 0, set()
    for u in D['units']:
        if not sel(u): continue
        rows, n = fn(u, n, seen)
        if rows: groups.append({'id': u['id'], 'city': label(u), 'rows': rows})
    (out / ('paket%d_manifest.json' % nr)).write_text(json.dumps(groups, ensure_ascii=False, indent=1), encoding='utf-8')
    h = ['<!DOCTYPE html><html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Polski Szlak · Paket %d · Leseliste</title><style>' % nr,
         'body{font:20px/1.5 system-ui,sans-serif;max-width:46em;margin:2em auto;padding:0 1em;color:#14212b}h1{font-size:1.4em}h2{margin-top:2em;color:#c4122f;break-after:avoid}',
         'ol{padding-left:0;list-style:none}li{padding:.45em 0;border-bottom:1px solid #dde3e8;display:flex;gap:.8em}li b{min-width:2.6em;color:#546572;font-weight:600}li span.t{font-size:1.15em}small{color:#546572}.who{font-size:.75em;color:#546572}',
         '.box{background:#f4f1ec;padding:.8em 1em;border-radius:8px}@media print{body{font-size:15pt}h2{break-before:page}h2:first-of-type{break-before:avoid}}</style></head><body>',
         '<h1>Polski Szlak – Paket %d: %s</h1>' % (nr, html.escape(title)),
         '<div class="box">Pro %s eine Aufnahme (Sprachmemos). Zuerst den Namen sagen (z. B. „%s“), <b>2 Sekunden Pause</b>. Dann jeden Satz einmal, danach jeweils <b>2 Sekunden Pause</b>. Versprochen? Pause, „jeszcze raz“, Satz noch einmal ganz. Natürlich und ruhig sprechen. Die Nummern nicht mitsprechen.%s<br><small>%d Sätze in %d Aufnahmen.</small></div>' % (unit, html.escape(groups[0]['city'].split(' · ')[-1]), HINT.get(nr, ''), n, len(groups))]
    for c in groups:
        h.append('<h2>%s <small>(%d Sätze, Nr. %d–%d)</small></h2><ol>' % (html.escape(c['city']), len(c['rows']), c['rows'][0]['n'], c['rows'][-1]['n']))
        for r in c['rows']:
            tag = r['who'] + (' · ' + r['form'] if r['form'] else '')
            h.append('<li><b>%d</b><div><span class="t">%s</span><br><span class="who">%s</span></div></li>' % (r['n'], html.escape(r['text']), tag))
        h.append('</ol>')
    h.append('</body></html>')
    (out / (FILES[nr] + '.html')).write_text('\n'.join(h), encoding='utf-8')
    print('Paket', nr, n, 'Sätze,', len(groups), 'Aufnahmen')
