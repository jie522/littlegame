# 忙翻天食堂的音樂:譜寫在這裡,用 FluidR3_GM 音源(MIT 授權;apt install fluidsynth fluid-soundfont-gm,pip install mido)演奏,
# 做成可以無縫循環的 assets/cook/m1–m9.mp3(1–8 是八個世界、9 是選關)。用法:python3 tools/cook_music.py [第幾首…]
# 最後會印出每首的長度,要貼到 cook_audio.js 的 MUSIC
import re, sys, random, subprocess, tempfile, os
import numpy as np, mido
SR, SF = 44100, '/usr/share/sounds/sf2/FluidR3_GM.sf2'
NT = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
Q = {'': [0, 4, 7], 'm': [0, 3, 7], '6': [0, 4, 7, 9], 'm6': [0, 3, 7, 9], '7': [0, 4, 7, 10], 'm7': [0, 3, 7, 10], 'maj7': [0, 4, 7, 11], 'm7b5': [0, 3, 6, 10]}
def pc(s): return NT[s[0]] + (1 if '#' in s else 0)
def chord(s): m = re.match(r'([A-G]#?)(.*)', s); return pc(m[1]), Q[m[2]]
def line(s):  # "E5:1.5 _:1 | …" → [[(音, 開始, 長度)…]…]
    out = []
    for b in s.split('|'):
        t, o = 0, []
        for w in b.split():
            n, d = w.split(':'); d = float(d)
            if n != '_': o.append((pc(n) + 12 * (int(n[-1]) + 1), t, d))
            t += d
        out.append((o, t))
    return out
K, S, SS, H, OH, RD, RM, SH, TB, CB, CL, CR, TL, TH, WB, TR, CG, CGL = 36, 38, 40, 42, 46, 51, 37, 70, 54, 56, 39, 49, 45, 50, 76, 81, 62, 64
E8 = [i / 2 for i in range(8)]
SONGS = {}
def song(i, **k): SONGS[i] = k
AABA = 'AABZ'
song(1, bpm=172, key=0, sw=.62, lead=[71, 21], comp=24, bass=32, style='gypsy', form=AABA,
  A=('C6 C6 A7 A7 Dm7 G7 C6 G7', 'E5:1 G5:.5 E5:.5 C5:1 E5:1|G5:1.5 A5:.5 G5:1 _:1|E5:1 G5:.5 E5:.5 C#5:1 E5:1|A5:1.5 G5:.5 E5:1 _:1|F5:.5 E5:.5 D5:1 F5:1 A5:1|G5:.5 F5:.5 D5:1 B4:1 D5:1|C5:1 E5:.5 G5:.5 C6:1 G5:1|E5:1 _:1 G4:.5 A4:.5 B4:.5 D5:.5'),
  B=('E7 E7 A7 A7 D7 D7 G7 G7', 'G#5:1.5 F#5:.5 E5:1 B4:1|D5:1 E5:1 G#5:2|A5:1.5 G5:.5 E5:1 C#5:1|E5:1 G5:1 A5:2|F#5:1.5 E5:.5 D5:1 A4:1|C5:1 D5:1 F#5:2|G5:.5 A5:.5 G5:.5 F5:.5 D5:1 B4:1|D5:1 F5:1 G5:1 _:1'), end='C5:1 E5:.5 G5:.5 A5:.5 G5:.5 E5:1|C5:1 _:1 C5:1 _:1')
RIFF = 'C5:.5 D#5:.5 E5:.5 G5:1 A5:.5 G5:1'
song(2, bpm=160, key=7, oct=-1, sw=.64, lead=[66, 0], comp=0, bass=32, style='rock', form='ABA',
  A=('C7 C7 C7 C7 F7 F7 C7 C7 G7 F7 C7 G7', f'{RIFF}|E5:.5 C5:.5 _:3|{RIFF}|C6:1 A5:.5 G5:.5 _:2|F5:.5 G#5:.5 A5:.5 C6:1 A5:.5 F5:1|D#5:.5 F5:.5 _:3|{RIFF}|E5:.5 C5:.5 _:3|D5:1 F5:.5 G5:1 F5:.5 D5:1|C5:1 D#5:.5 F5:1 D#5:.5 C5:1|C5:.5 E5:.5 G5:.5 A5:1 G5:.5 E5:1|G5:1 _:3'),
  B=('C7 F7 C7 C7 F7 F7 C7 A7 Dm7 G7 C7 G7', 'G5:.5 A5:.5 C6:.5 A5:.5 G5:.5 E5:.5 D#5:.5 E5:.5|F5:.5 A5:.5 C6:1 A5:.5 G5:.5 F5:1|G5:.5 A5:.5 C6:.5 A5:.5 G5:.5 E5:.5 D#5:.5 E5:.5|A#5:.5 A5:.5 G5:.5 E5:.5 C5:2|A5:.5 C6:.5 D#6:.5 C6:.5 A5:.5 G#5:.5 F5:1|F5:.5 A5:.5 C6:1 A5:1 _:1|E5:.5 G5:.5 C6:.5 G5:.5 E5:.5 D5:.5 C5:1|C#5:.5 E5:.5 G5:.5 A5:1 G5:.5 E5:1|F5:.5 A5:.5 D6:.5 C6:.5 A5:.5 F5:.5 D5:1|B4:.5 D5:.5 F5:.5 G5:.5 B5:.5 G5:.5 F5:1|E5:.5 G5:.5 C6:.5 G5:.5 E5:.5 D5:.5 C5:1|G5:1 G5:.5 G5:.5 B5:1 _:1'))
song(3, bpm=108, key=2, sw=.5, lead=[77, 107], comp=107, bass=32, pad=48, style='koto', form=AABA,
  A=('C Am F G C Am Dm7 G', 'E5:1 G5:.5 A5:.5 G5:1 E5:1|A5:1.5 G5:.5 E5:2|D5:.5 E5:.5 G5:1 A5:1 C6:1|A5:.5 G5:.5 E5:.5 D5:.5 D5:2|E5:1 G5:.5 A5:.5 C6:1 A5:1|G5:1.5 E5:.5 A5:2|D5:.5 E5:.5 G5:.5 E5:.5 D5:1 C5:1|D5:3 _:1'),
  B=('Am Em F C Am Em F G', 'C6:1.5 A5:.5 E5:1 A5:1|G5:1.5 E5:.5 B4:2|A4:.5 C5:.5 D5:.5 E5:.5 A5:1 G5:1|E5:2 _:2|C6:1.5 D6:.5 C6:1 A5:1|G5:1.5 A5:.5 G5:1 E5:1|D5:.5 E5:.5 A5:.5 G5:.5 E5:1 D5:1|G5:3 _:1'), end='D5:.5 E5:.5 G5:.5 E5:.5 D5:1 A4:1|C5:3 _:1', endc='G C')
song(4, bpm=110, key=0, sw=.5, lead=[59, 4], comp=4, bass=36, gtr=28, style='funk', form=AABA,
  A=('Am7 D7 Am7 D7 Fmaj7 G Am7 E7', '_:.5 E5:.5 G5:.5 A5:.5 _:.5 G5:.5 E5:1|F#5:.75 E5:.25 D5:.5 C5:.5 A4:1 _:1|_:.5 E5:.5 G5:.5 A5:.5 _:.5 C6:.5 A5:1|B5:.75 A5:.25 F#5:.5 D5:.5 E5:1 _:1|C6:1 B5:.5 A5:1 G5:.5 E5:1|D5:.5 G5:1 B5:.5 A5:1 G5:1|A5:1.5 E5:.5 G5:.5 E5:.5 D5:.5 C5:.5|B4:1 D5:.5 E5:.5 G#5:1 _:1'),
  B=('Dm7 G7 Cmaj7 Fmaj7 Bm7b5 E7 Am7 Am7', 'F5:1.5 E5:.5 D5:1 F5:1|B5:1.5 A5:.5 G5:2|E5:1.5 D5:.5 C5:1 E5:1|A5:1.5 G5:.5 E5:2|D5:1 F5:1 A5:1 G#5:.5 A5:.5|B5:1 G#5:1 E5:2|A5:.5 E5:.5 C5:.5 E5:.5 A5:1 _:1|_:2 E5:.5 G5:.5 A5:.5 G5:.5'))
song(5, bpm=148, key=5, n=3, sw=.5, lead=[8, 73], comp=45, bass=32, pad=48, style='waltz', form=AABA + AABA[2:],
  A=('C Em F G C Am Dm G', 'G4:1 C5:1 E5:1|D5:2 B4:1|A4:1 C5:1 F5:1|E5:2 D5:1|E5:1 G5:1 C6:1|B5:1 A5:1 E5:1|F5:1 E5:1 D5:1|G5:2 _:1'),
  B=('F G Em Am Dm G C C7', 'A5:2 F5:1|B5:2 G5:1|G5:1 F#5:.5 G5:.5 B5:1|A5:2 E5:1|F5:1 A5:1 D6:1|C6:1 B5:1 G5:1|C6:2 G5:1|E5:2 _:1'), end='E5:1 D5:1 B4:1|C5:2 _:1', endc='G7 C')
song(6, bpm=134, key=0, sw=.5, lead=[13, 71], comp=45, bass=70, style='march', form=AABA,
  A=('Cm Cm G7 G7 Cm Fm G7 Cm', 'C5:.5 C5:.5 D#5:.5 G5:.5 C5:.5 D#5:.5 G5:1|F#5:.5 G5:.5 F#5:.5 G5:.5 D#5:1 C5:1|B4:.5 B4:.5 D5:.5 G5:.5 B4:.5 D5:.5 G5:1|G#5:.5 G5:.5 F5:.5 D5:.5 B4:1 G4:1|C5:.5 C5:.5 D#5:.5 G5:.5 C6:1 A#5:1|G#5:.5 G5:.5 F5:.5 D#5:.5 G#5:1 F5:1|D5:.5 F5:.5 G#5:.5 G5:.5 F5:.5 D5:.5 B4:1|C5:1 G4:.5 G4:.5 C5:1 _:1'),
  B=('G# D# Fm Cm G# D# D7 G7', 'C6:1.5 G#5:.5 D#5:1 G#5:1|A#5:1.5 G5:.5 D#5:2|G#5:1 F5:1 C5:1 F5:1|G5:1.5 F5:.5 D#5:2|C6:1 C6:.5 A#5:.5 G#5:1 D#5:1|A#5:1 A#5:.5 G#5:.5 G5:1 D#5:1|F#5:1 A5:1 C6:1 A5:1|G5:.5 F5:.5 D5:.5 B4:.5 G4:1 _:1'))
song(7, bpm=396, key=0, n=6, sw=.5, lead=[21, 25], comp=24, bass=32, style='tarantella', form=AABA + AABA[2:],
  A=('Am Am E7 Am Dm Am E7 Am', 'E5:1 E5:1 F5:1 E5:1 D5:1 C5:1|E5:2 A5:1 E5:3|D5:1 D5:1 E5:1 D5:1 C5:1 B4:1|C5:2 E5:1 A4:3|F5:1 F5:1 G5:1 F5:1 E5:1 D5:1|E5:1 F5:1 E5:1 C5:3|B4:1 C5:1 D5:1 E5:1 D5:1 B4:1|A4:3 A4:2 _:1'),
  B=('C G7 C A7 Dm Am E7 Am', 'G5:2 E5:1 G5:2 E5:1|F5:1 E5:1 D5:1 G5:3|E5:1 F5:1 G5:1 C6:2 G5:1|A5:3 E5:3|F5:2 A5:1 D6:2 A5:1|C6:1 B5:1 A5:1 E5:3|G#5:1 A5:1 B5:1 E5:1 F#5:1 G#5:1|A5:3 _:3'))
song(8, bpm=92, key=2, sw=.56, lead=[11, 10], comp=4, bass=33, pad=89, style='lofi', form='ABZ',
  A=('Fmaj7 Em7 Am7 Cmaj7 Fmaj7 G7 Em7 Am7', 'E5:1.5 C5:.5 A4:2|D5:1.5 B4:.5 G4:2|C5:.5 D5:.5 E5:1 G5:1 E5:1|B4:3 _:1|A4:.5 C5:.5 E5:1 A5:1 G5:1|D5:1.5 E5:.5 F5:1 D5:1|E5:1 G5:1 B5:1 A5:1|E5:3 _:1'),
  B=('Dm7 G7 Cmaj7 Am7 Dm7 G7 Cmaj7 C7', 'F5:1.5 E5:.5 D5:1 A5:1|G5:1.5 F5:.5 D5:2|E5:1.5 D5:.5 C5:1 G5:1|E5:3 _:1|F5:1 A5:1 C6:1 A5:1|B5:1.5 A5:.5 G5:2|G5:3 E5:1|A#4:1 C5:1 E5:1 _:1'))
song(9, bpm=126, key=5, sw=.5, lead=[73, 11], comp=24, bass=32, style='bossa', form=AABA,
  A=('Cmaj7 Cmaj7 Dm7 G7 Em7 A7 Dm7 G7', 'G4:1.5 E4:.5 G4:1 A4:1|B4:1.5 G4:.5 _:2|A4:1.5 F4:.5 A4:1 B4:1|C5:1.5 B4:.5 _:2|D5:1 B4:.5 G4:1.5 E4:1|C#5:1 A4:.5 G4:1.5 E4:1|F4:.5 A4:.5 C5:1 E5:1 D5:1|B4:2 _:1 G4:.5 A4:.5'),
  B=('Fmaj7 Fm6 Em7 A7 Dm7 G7 Cmaj7 G7', 'C5:1.5 A4:.5 C5:1 E5:1|D5:1.5 C5:.5 G#4:2|B4:1.5 G4:.5 B4:1 D5:1|C#5:1.5 B4:.5 A4:2|F4:.5 A4:.5 C5:.5 E5:1.5 D5:1|B4:.5 D5:.5 F5:.5 A5:1.5 G5:1|E5:3 _:1|_:2 G4:1 A4:1'), end='F4:.5 A4:.5 B4:1 D5:1 B4:1|C5:2 _:2', endc='G7 Cmaj7')

def build(s):
    R = random.Random(7); n = s.get('n', 4); sw = s['sw']; st = s['style']; ev = []; key = s['key'] - (12 if s['key'] > 6 else 0); bars = []
    for q, sec in enumerate(s['form']):
        P = s['B'] if sec == 'B' else s['A']; ch = P[0].split(); ml = line(P[1])
        if sec == 'Z' and 'end' in s: ml = ml[:-2] + line(s['end']); ch = ch[:-2] + s['endc'].split() if 'endc' in s else ch[:-2] + ['G7', 'C6']
        for i, c in enumerate(ch): assert abs(ml[i][1] - n) < 1e-6, (st, sec, i, ml[i][1]); bars.append((q, sec, i, len(ch), chord(c), ml[i][0]))
    N = len(bars)
    def warp(t): b = int(t); f = t - b; return b + (f / .5 * sw if f < .5 else sw + (f - .5) / .5 * (1 - sw))
    def add(ch, note, t, d, v, hum=.012):
        a, z = warp(t), warp(t + d); ev.append((max(0, a + R.gauss(0, hum) * s['bpm'] / 120), max(.06, z - a), ch, int(note), max(8, min(124, int(v + R.gauss(0, 4))))))
    prev = None
    for b, (q, sec, i, L, (r, iv), mel) in enumerate(bars):
        T = b * n; pas = q; last = i == L - 1; two = sec == 'B'; nx = bars[(b + 1) % N][4][0]; fin = q >= 2 and sec != 'B'
        # 旋律:B 段換樂器;最後一段兩個樂器一起(低三度或八度)
        for note, t, d in mel:
            v = 98 + (6 if t % 2 == 0 else 0) - (8 if d < .5 else 0); o = 12 * s.get('oct', 0); stac = .55 if st in ('march',) and d <= .5 else .92
            add(1 if two else 0, note + key + o, T + t, d * stac, v)
            if fin or (q == 1 and st in ('rock', 'gypsy', 'tarantella')):
                sc = sorted((r + x) % 12 for x in iv); h = note - 3
                while h % 12 not in sc: h -= 1
                add(1, h + key + o, T + t, d * stac, 66)
        # 和弦:往上一個和弦最近的位置排
        pcs = [(r + x) % 12 for x in iv]; best = None
        for lo in range(50, 60):
            v = sorted(lo + (p - lo) % 12 for p in pcs); c = sum(abs(a - z) for a, z in zip(v, prev or [55, 59, 62, 65])) + abs(np.mean(v) - 59) * 1.5
            if best is None or c < best[0]: best = (c, v)
        V = prev = best[1]; V = [x + key for x in V]
        def cp(t, d, v, up=False, ch=2):
            for j, x in enumerate(V[::-1] if up else V): add(ch, x, T + t + j * .018, d, v - j * 2, .006)
        lo = 36 + (r + key - 4) % 12 + 4 - (12 if (r + key - 4) % 12 > 7 else 0); lo = lo if lo >= 28 else lo + 12; nlo = 36 + (nx + key - 4) % 12 + 4 - (12 if (nx + key - 4) % 12 > 7 else 0); f5 = lo + iv[2] if lo + iv[2] < 48 else lo + iv[2] - 12
        D = lambda t, x, v: add(9, x, T + t, .2, v, .005)
        if st == 'gypsy':
            for k in range(4): cp(k, .22 if k % 2 else .4, 78 if k % 2 else 60)
            for k, x in enumerate([lo, f5] if i % 2 == 0 else [lo, nlo + (1 if lo > nlo else -1)]): add(3, x, T + k * 2, 1.4, 98)
            for k in range(4): D(k, SS if 0 else H, 40); D(k + .5, SH, 34) if k % 2 else None
            D(1, RM, 50); D(3, RM, 50)
        elif st == 'rock':
            w = [lo, lo + iv[1], lo + 7, lo + 9]; w = w if i % 2 == 0 else [lo + 10, lo + 9, lo + 7, nlo + (1 if nlo < lo else -1)]
            for k, x in enumerate(w): add(3, x, T + k, .9, 100)
            for t in ([.5, 1.5, 2.5, 3.5] if not two else [0, 1.5, 3]): cp(t, .3, 70)
            for t in E8: D(t, RD if two else H, 62 if t % 1 == 0 else 46)
            D(0, K, 96); D(2, K, 92); D(2.5, K, 60); D(1, S, 92); D(3, S, 96)
            if last: [D(3 + k / 4, [S, S, TH, TL][k], 80 + k * 6) for k in range(4)]
        elif st == 'koto':
            for k, j in enumerate([0, 1, 2, 3, 2, 1, 2, 1]): add(2, (V + [V[0] + 12])[j % (len(V) + 1)] + (12 if j == 3 and len(V) > 3 else 0), T + k * .5, .8, 62 if k % 4 else 74)
            add(3, lo, T, 1.8, 84); add(3, f5, T + 2, 1.6, 74)
            for x in V[:3]: add(4, x, T, 3.9, 34 if not two else 46)
            add(5, 41, T, .8, 84); add(5, 45, T + 2.5, .5, 52); add(5, 45, T + 3, .5, 64)
            if last: [add(5, 43, T + 3 + k / 4, .3, 60 + k * 8) for k in range(4)]
            D(1, WB, 44); D(3, WB, 50); D(3.5, WB, 34)
        elif st == 'funk':
            for t, x in [(0, lo), (.75, lo), (1.5, lo + 12), (2, lo), (2.75, f5), (3.25, lo + 10), (3.5, nlo + (-1 if nlo >= 29 else 1))]: add(3, x, T + t, .3, 98 if t in (0, 2) else 82)
            cp(0, .5, 58); cp(1.75, .3, 66); cp(2.5, .5, 58)
            for k in range(16):
                if k % 4 != 0 and R.random() < .62: [add(4, x + 12, T + k / 4, .1, 50 if k % 2 else 60) for x in V[1:3]]
                D(k / 4, H, [66, 34, 50, 34][k % 4])
            D(3.5, OH, 56); D(0, K, 100); D(.75, K, 70); D(2.5, K, 92); D(1, S, 92); D(3, S, 94); D(1, CL, 60); D(3, CL, 60); D(1.75, S, 28); D(2.25, S, 28)
            if last: [D(3 + k / 4, [TH, TH, TL, S][k], 84) for k in range(4)]
        elif st == 'waltz':
            add(3, lo, T, .9, 88); cp(1, .3, 64); cp(2, .3, 58)
            for x in V[:3]: add(4, x + (12 if two else 0), T, 2.95, 40)
            [D(k, TB, 44 if k else 58) for k in range(3)]; D(1.5, TB, 28); D(2.5, TB, 28); D(0, TR, 40) if i % 4 == 0 else None
            if q >= 1: D(0, K, 52); D(1, RM, 34); D(2, RM, 34)
        elif st == 'march':
            add(3, lo + 12, T, .45, 92); add(3, f5 + 12, T + 2, .45, 86); [cp(t, .2, 70) for t in (1, 3)]; cp(3.5, .2, 48) if i % 2 else None
            [D(t, WB if t % 1 else 77, 46) for t in E8]; D(0, K, 84); D(2, K, 78); D(1, S, 44); D(3, S, 50); D(3.5, S, 32); D(2.5, TR, 26)
            if last: [D(3 + k / 4, S, 50 + k * 12) for k in range(4)]
        elif st == 'tarantella':
            add(3, lo, T, 1.6, 96); add(3, f5, T + 3, 1.6, 88)
            for t in (1, 2, 4, 5): cp(t, .7, 66 if t % 3 == 1 else 56, t % 3 == 2)
            [D(t, TB, 72 if t % 3 == 0 else 42) for t in range(6)]; D(0, K, 84); D(3, K, 74); D(3, CL, 44) if q else None
        elif st == 'lofi':
            cp(0, 1.4, 60); cp(1.5, .5, 46); cp(2.5, 1.2, 54); add(3, lo + (12 if lo < 33 else 0), T, 1.4, 88); add(3, f5, T + 2.5, .9, 74); add(3, lo + 12, T + 1.5, .4, 58)
            for x in V: add(4, x + 12, T, 3.95, 34)
            [D(t, H, 46 if t % 1 == 0 else 32) for t in E8]; D(0, K, 84); D(2.5, K, 74); D(1, RM, 62); D(3, RM, 66); D(3.75, K, 40)
        elif st == 'bossa':
            for t, d in ([(0, .8), (1.5, .4), (3, .8)] if i % 2 == 0 else [(.5, .4), (2, .4), (3.5, .4)]): cp(t, d, 68)
            for t, x, d, v in [(0, lo, 1.4, 92), (1.5, f5, .45, 72), (2, f5, 1.4, 84), (3.5, nlo, .45, 70)]: add(3, x, T + t, d, v)
            [D(k / 4, SH, [50, 26, 38, 28][k % 4]) for k in range(16)]; D(0, K, 58); D(1.5, K, 38); D(2, K, 54); D(3.5, K, 38)
            [D(t, RM, 58) for t in ((0, 1.5, 3) if i % 2 == 0 else (1, 2.5))]
    return ev, N * n * 60 / s['bpm']
VOL = {'gypsy': (104, 82, 74, 100), 'rock': (100, 92, 74, 100), 'koto': (108, 96, 80, 92), 'funk': (100, 96, 80, 104), 'waltz': (112, 92, 84, 88), 'march': (104, 92, 92, 88), 'tarantella': (98, 100, 84, 100), 'lofi': (110, 104, 88, 104), 'bossa': (108, 100, 88, 100)}
def render(i):
    s = SONGS[i]; ev, L = build(s); m = mido.MidiFile(ticks_per_beat=960); t = mido.MidiTrack(); m.tracks.append(t); t.append(mido.MetaMessage('set_tempo', tempo=mido.bpm2tempo(120)))
    pr = {0: s['lead'][0], 1: s['lead'][1], 2: s['comp'], 3: s['bass'], 4: s.get('pad', s.get('gtr', 48)), 5: 116}; vo = VOL[s['style']]; ms = []
    for c, p in pr.items(): ms += [(0, 0, mido.Message('program_change', channel=c, program=p)), (0, 0, mido.Message('control_change', channel=c, control=7, value=[vo[0], vo[1], vo[2], vo[3], 78, 92][c])), (0, 0, mido.Message('control_change', channel=c, control=10, value=[64, 74, 44, 64, 90, 58][c])), (0, 0, mido.Message('control_change', channel=c, control=91, value=[52, 52, 40, 12, 70, 46][c]))]
    ms.append((0, 0, mido.Message('control_change', channel=9, control=7, value=84)))
    for rep in range(2):
        for a, d, c, n, v in ev: x = rep * L + a * 60 / s['bpm']; ms += [(x, 2, mido.Message('note_on', channel=c, note=n, velocity=v)), (x + d * 60 / s['bpm'], 1, mido.Message('note_off', channel=c, note=n))]
    ms.sort(key=lambda q: (q[0], q[1])); now = 0
    for x, _, q in ms: k = round(x * 1920); q.time = max(0, k - now); now = max(now, k); t.append(q)
    with tempfile.TemporaryDirectory() as d:
        m.save(d + '/a.mid'); subprocess.run(['fluidsynth', '-ni', '-q', '-g', '0.5', '-r', str(SR), '-R', '1', '-C', '0', '-o', 'synth.reverb.room-size=0.45', '-o', 'synth.reverb.level=0.5', '-F', d + '/a.wav', SF, d + '/a.mid'], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        z = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', d + '/a.wav', '-f', 'f32le', '-ac', '2', '-'], capture_output=True, check=True).stdout, '<f4').reshape(-1, 2)
    a = int((L - .15) * SR); z = z[a:a + int((L + .4) * SR)]; rms = np.sqrt((z ** 2).mean()); z = np.tanh(z / rms * .13 * 1.05) / 1.05  # 只取第二遍:開頭就有上一遍的餘音,接起來聽不出來
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '88k', f'assets/cook/m{i}.mp3'], input=z.astype('<f4').tobytes(), check=True); return L, np.abs(z).max(), len(ev)
if __name__ == '__main__':
    from concurrent.futures import ThreadPoolExecutor
    ids = [int(x) for x in sys.argv[1:]] or sorted(SONGS)
    with ThreadPoolExecutor(4) as ex: o = list(ex.map(render, ids))
    for i, q in zip(ids, o): print(i, SONGS[i]['style'], '長度 %.4f 最大 %.2f 音符 %d' % q)
    print('MUSIC = [' + ', '.join('%.5f' % q[0] for q in o) + ']')
