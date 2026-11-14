#!/usr/bin/env python3
"""Probe für tools/audio_split.py ohne echte Aufnahme: baut eine „Sprachmemo“ aus den Darek-Dateien
   (andere Stimme als der Vergleich Gosia), mit Raumrauschen, unterschiedlichem Tempo, abgebrochenem Satz und „jeszcze raz“.
   python3 tests/audio_split_test.py"""
import json, subprocess, pathlib, tempfile, random, shutil, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent
man = json.loads((ROOT / 'docs' / 'aufnahmen' / 'paket1_manifest.json').read_text(encoding='utf-8'))
random.seed(7); fails = 0
def run(*a): return subprocess.run(list(a), capture_output=True, text=True)
def wav(src, dst, tempo=1.0, cut=None):
    af = 'atempo=%.3f' % tempo + (',atrim=0:%.3f' % cut if cut else '')
    run('ffmpeg', '-loglevel', 'error', '-y', '-i', str(src), '-af', af, '-ac', '1', '-ar', '44100', str(dst))
def dur(f): return float(run('ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(f)).stdout)
tmp = pathlib.Path(tempfile.mkdtemp()); proj = tmp / 'proj'
(proj / 'tools').mkdir(parents=True); shutil.copy(ROOT / 'tools' / 'audio_split.py', proj / 'tools')
shutil.copytree(ROOT / 'docs' / 'aufnahmen', proj / 'docs' / 'aufnahmen'); (proj / 'audio').mkdir()
(proj / 'audio' / 'gosia').symlink_to(ROOT / 'audio' / 'gosia')
(proj / 'audio' / 'voices.json').write_text('{"v":1,"voices":["gosia","darkman"],"keys":[]}')
DK = ROOT / 'audio' / 'darkman'
for case, g in [('sauber', man[0]), ('mit Wiederholung', man[8]), ('zwei Wiederholungen', man[3])]:
    tempo = random.choice([0.85, 0.95, 1.1]); parts, want = [], []
    name = tmp / 'name.wav'; wav(DK / (man[5]['rows'][-1]['key'] + '.mp3'), name, tempo, cut=0.7); parts.append(name)
    retakes = {'sauber': [], 'mit Wiederholung': [2], 'zwei Wiederholungen': [1, len(g['rows']) - 2]}[case]
    for i, r in enumerate(g['rows']):
        f = tmp / ('s%d.wav' % i); wav(DK / (r['key'] + '.mp3'), f, tempo)
        if i in retakes:
            c = tmp / ('c%d.wav' % i); wav(DK / (r['key'] + '.mp3'), c, tempo, cut=dur(f) * 0.4)
            jr = tmp / 'jr.wav'; wav(DK / (man[0]['rows'][3]['key'] + '.mp3'), jr, 1.0, cut=0.6)
            parts += [c, jr]
        want.append(len(parts)); parts.append(f)
    lst = tmp / 'l.txt'; sil = tmp / 'sil.wav'
    run('ffmpeg', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono', '-t', '2.0', str(sil))
    lst.write_text(''.join("file '%s'\nfile '%s'\n" % (p, sil) for p in parts))
    rec = tmp / 'rec.wav'; run('ffmpeg', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', str(lst), str(rec))
    noisy = tmp / 'rec.m4a'
    run('ffmpeg', '-loglevel', 'error', '-y', '-i', str(rec), '-f', 'lavfi', '-i', 'anoisesrc=c=pink:a=0.003', '-filter_complex', 'amix=inputs=2:duration=first:normalize=0', '-c:a', 'aac', str(noisy))
    out = run(sys.executable, str(proj / 'tools' / 'audio_split.py'), '1', g['id'], str(noisy), '--dry')
    got = next((json.loads(l[4:]) for l in out.stdout.splitlines() if l.startswith('MAP ')), None)
    good = got == want
    fails += not good
    print('  [%s] %s (%s, Tempo ×%.2f): %d Sätze%s' % ('OK' if good else '!!', g['city'], case, 1 / tempo, len(g['rows']), '' if good else '\n' + out.stdout[-1500:] + out.stderr[-800:] + '\nerwartet %s' % want))
shutil.rmtree(tmp, ignore_errors=True)
print('PASS' if not fails else 'FAIL'); sys.exit(1 if fails else 0)
