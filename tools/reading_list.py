#!/usr/bin/env python3
"""Erstellt nummerierte Leselisten für Magdalenas Aufnahmen (Paket 1: Szenen Szlak 1).
   python3 tools/reading_list.py  -> docs/aufnahmen/paket1_szenen_szlak1.html + paket1_manifest.json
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

cities, n = [], 0
for u in D['units']:
    if u.get('r', 1) != 1 or not u.get('scene'): continue
    seen, rows = set(), []
    for s in u['scene']['steps']:
        for who, t in [('Gegenüber', s['npc'][0])] + [('Antwort', o[0]) for o in s['opts'] if o[3]]:
            for txt, g in forms(t):
                k = fnv(norm(txt))
                if k in seen: continue
                seen.add(k); n += 1
                rows.append({'n': n, 'who': who, 'form': g, 'text': txt, 'key': k})
    cities.append({'id': u['id'], 'city': u['city'], 'rows': rows})

out = ROOT / 'docs' / 'aufnahmen'; out.mkdir(parents=True, exist_ok=True)
(out / 'paket1_manifest.json').write_text(json.dumps(cities, ensure_ascii=False, indent=1), encoding='utf-8')
h = ['<!DOCTYPE html><html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Polski Szlak · Paket 1 · Leseliste</title><style>',
     'body{font:20px/1.5 system-ui,sans-serif;max-width:46em;margin:2em auto;padding:0 1em;color:#14212b}h1{font-size:1.4em}h2{margin-top:2em;color:#c4122f;page-break-before:auto;break-after:avoid}',
     'ol{padding-left:0;list-style:none}li{padding:.45em 0;border-bottom:1px solid #dde3e8;display:flex;gap:.8em}li b{min-width:2.6em;color:#546572;font-weight:600}li span.t{font-size:1.15em}small{color:#546572}.who{font-size:.75em;color:#546572}',
     '.box{background:#f4f1ec;padding:.8em 1em;border-radius:8px}@media print{body{font-size:15pt}h2{break-before:page}h2:first-of-type{break-before:avoid}}</style></head><body>',
     '<h1>Polski Szlak – Paket 1: Szenen Szlak 1</h1>',
     '<div class="box">Pro Stadt eine Aufnahme (Sprachmemos). Zuerst den Stadtnamen sagen, <b>2 Sekunden Pause</b>. Dann jeden Satz einmal, danach jeweils <b>2 Sekunden Pause</b>. Versprochen? Pause, „jeszcze raz“, Satz noch einmal ganz. Natürlich und ruhig sprechen, wie im echten Gespräch. Die Nummern nicht mitsprechen.<br><small>%d Sätze in %d Städten · Dateiname egal, nur die Stadt sollte erkennbar sein (z. B. „Warszawa“).</small></div>' % (n, len(cities))]
for c in cities:
    h.append('<h2>%s <small>(%d Sätze, Nr. %d–%d)</small></h2><ol>' % (html.escape(c['city']), len(c['rows']), c['rows'][0]['n'], c['rows'][-1]['n']))
    for r in c['rows']:
        tag = r['who'] + (' · ' + r['form'] if r['form'] else '')
        h.append('<li><b>%d</b><div><span class="t">%s</span><br><span class="who">%s</span></div></li>' % (r['n'], html.escape(r['text']), tag))
    h.append('</ol>')
h.append('</body></html>')
(out / 'paket1_szenen_szlak1.html').write_text('\n'.join(h), encoding='utf-8')
print(n, 'Sätze,', len(cities), 'Städte')
