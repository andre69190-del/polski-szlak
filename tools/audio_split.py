#!/usr/bin/env python3
"""Schneidet Magdalenas Aufnahmen (eine Datei pro Stadt/Kapitel) an den Pausen in einzelne Sätze.
   python3 tools/audio_split.py <paket-nr> <unit-id> <aufnahme.m4a> [--dry]
   Beispiel: python3 tools/audio_split.py 1 waw ~/Sprachmemos/Warszawa.m4a
   Erwartet: Name, Pause, dann die Sätze der Leseliste in Reihenfolge (je ≥ 1,2 s Pause).
   Ergebnis: audio/native/<schlüssel>.mp3 und Eintrag "native" in audio/voices.json.
   Passt die Zahl der Abschnitte nicht (z. B. „jeszcze raz“), wird nichts geschrieben, sondern eine Liste der
   Abschnitte mit Länge ausgegeben; dann mit --map 0,1,2,4,... die zu verwendenden Abschnitte angeben."""
import json, re, sys, subprocess, pathlib, argparse
ROOT = pathlib.Path(__file__).resolve().parent.parent
ap = argparse.ArgumentParser(); ap.add_argument('paket', type=int); ap.add_argument('unit'); ap.add_argument('file')
ap.add_argument('--dry', action='store_true'); ap.add_argument('--map', help='Abschnitt-Nummern für die Sätze, kommagetrennt')
ap.add_argument('--pause', type=float, default=1.2); ap.add_argument('--db', type=float, default=-38)
a = ap.parse_args()
man = json.loads((ROOT / 'docs' / 'aufnahmen' / f'paket{a.paket}_manifest.json').read_text(encoding='utf-8'))
grp = next((g for g in man if g['id'] == a.unit), None)
if not grp: sys.exit('Unbekannte Einheit %s in Paket %d. Möglich: %s' % (a.unit, a.paket, ', '.join(g['id'] for g in man)))
rows = grp['rows']
dur = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', a.file], capture_output=True, text=True, check=True).stdout)
log = subprocess.run(['ffmpeg', '-hide_banner', '-i', a.file, '-af', f'silencedetect=noise={a.db}dB:d={a.pause}', '-f', 'null', '-'], capture_output=True, text=True).stderr
st = [float(x) for x in re.findall(r'silence_start: ([\d.]+)', log)]; en = [float(x) for x in re.findall(r'silence_end: ([\d.]+)', log)]
segs, cur = [], 0.0
for s0, e0 in zip(st, en + [dur] * (len(st) - len(en))):
    if s0 - cur > 0.25: segs.append((cur, s0))
    cur = e0
if dur - cur > 0.25: segs.append((cur, dur))
print(f'{len(segs)} Abschnitte gefunden, erwartet {len(rows) + 1} (Name + {len(rows)} Sätze)')
if a.map: idx = [int(x) for x in a.map.split(',')]
elif len(segs) == len(rows) + 1: idx = list(range(1, len(segs)))
else:
    for i, (s0, e0) in enumerate(segs): print('  %2d  %6.1f–%6.1f s  (%.1f s)' % (i, s0, e0, e0 - s0))
    print('Sätze laut Liste:'); [print('  %3d %s' % (r['n'], r['text'])) for r in rows]
    sys.exit('Bitte mit --map die Abschnitte zuordnen (Name = meist 0).')
if len(idx) != len(rows): sys.exit(f'--map hat {len(idx)} Einträge, es gibt {len(rows)} Sätze.')
out = ROOT / 'audio' / 'native'; out.mkdir(parents=True, exist_ok=True)
for r, i in zip(rows, idx):
    s0, e0 = segs[i]; s0 = max(0, s0 - 0.12); e0 = min(dur, e0 + 0.2)
    print('  %3d  %5.1f s  %s' % (r['n'], e0 - s0, r['text']))
    if a.dry: continue
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-ss', '%.3f' % s0, '-to', '%.3f' % e0, '-i', a.file,
                    '-af', 'highpass=f=70,loudnorm=I=-18:TP=-2,afade=t=in:d=0.03', '-ac', '1', '-ar', '22050', '-b:a', '48k',
                    str(out / (r['key'] + '.mp3'))], check=True)
if not a.dry:
    vp = ROOT / 'audio' / 'voices.json'; v = json.loads(vp.read_text(encoding='utf-8'))
    have = {p.stem for p in out.glob('*.mp3')}; v['native'] = sorted(have)
    vp.write_text(json.dumps(v, separators=(',', ':')), encoding='utf-8'); print('OK', len(have), 'Muttersprachler-Aufnahmen insgesamt')
