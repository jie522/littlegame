# 忙翻天食堂的音樂:譜和編曲寫在這裡,用真人錄音的樂器(cook_band.py)演奏,做成可以無縫循環的
#   assets/cook/m1–m9.mp3(1–8 是八個世界、9 是選關)和 h1–h8.mp3(「忙翻天」時疊上去的鼓和銅管,跟 m 一樣長、要同時播)
# 用法:COOK_INST=<樂器資料夾> python3 tools/cook_music.py [第幾首…];最後會印出每首的長度,要貼到 cook_audio.js 的 MUSIC
import re, sys, random, subprocess, os
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import cook_band as B
from scipy.signal import butter, sosfilt
SR = B.SR; NT = B.PC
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
K, S, SS, H, OH, RD, RM, SH, TB, CB, CL, CR, TL, TH, WB, TR = 36, 38, 40, 42, 46, 51, 37, 70, 54, 56, 39, 49, 45, 50, 76, 81
E8 = [i / 2 for i in range(8)]
SONGS = {}
def song(i, **k): SONGS[i] = k
# 樂器:lead 主旋律、two 第二旋律(B 段主唱、最後一段合奏)、comp 和弦、bass 低音、pad 長音的對旋律、fill 主旋律休息時的回應
# form:A 主題、a 主題換結尾、B 副歌;arr 每一段的熱鬧程度 0–3
song(1, bpm=164, key=0, sw=.62, style='gypsy', lead='clar', two='acc', comp='jgtr', bass='cbass', pad='vla', fill='pizz', form='AaBaBa', arr='112233',
  A=('C6 A7 Dm7 G7 C6 A7 Dm7,G7 G7', 'E5:.5 G5:.5 A5:.5 G5:.5 E5:1 C5:1|C#5:.5 E5:.5 G5:1 E5:1 _:1|D5:.5 F5:.5 A5:.5 F5:.5 D5:1 A4:1|B4:.5 D5:.5 F5:1 D5:1 _:1|E5:.5 G5:.5 A5:.5 G5:.5 C6:1 G5:1|A5:.5 G5:.5 E5:1 C#5:1 _:1|D5:.5 E5:.5 F5:.5 A5:.5 G5:1 F5:1|D5:1.5 B4:.5 G4:1 _:1'), end='D5:.5 E5:.5 F5:.5 D5:.5 B4:1 D5:1|C5:1 _:.5 G4:.5 C5:1 _:1', endc='Dm7,G7 C6',
  B=('F6 Fm6 C6 A7 D7 D7 G7 G7', 'A5:1.5 C6:.5 A5:1 F5:1|G#5:1.5 C6:.5 G#5:1 F5:1|G5:1 E5:.5 G5:.5 C6:2|A5:1 G5:.5 E5:.5 C#5:2|F#5:.5 A5:.5 F#5:.5 D5:.5 F#5:1 A5:1|C6:1 A5:1 F#5:1 D5:1|G5:.5 F#5:.5 G5:.5 A5:.5 B5:1 G5:1|F5:1 D5:1 B4:1 _:1'))
RIFF = 'C5:.5 D#5:.5 E5:.5 G5:1 A5:.5 G5:1'
song(2, bpm=166, key=7, oct=-1, sw=.64, style='rock', lead='sax', two='jgtr', comp='piano', bass='cbass', pad='tbn', fill='hmca', form='ABAB', arr='1223',
  A=('C7 C7 C7 C7 F7 F7 C7 C7 G7 F7 C7 G7', f'{RIFF}|E5:.5 C5:.5 _:3|{RIFF}|C6:1 A5:.5 G5:.5 _:2|F5:.5 G#5:.5 A5:.5 C6:1 A5:.5 F5:1|D#5:.5 F5:.5 _:3|{RIFF}|E5:.5 C5:.5 _:3|D5:1 F5:.5 G5:1 F5:.5 D5:1|C5:1 D#5:.5 F5:1 D#5:.5 C5:1|C5:.5 E5:.5 G5:.5 A5:1 G5:.5 E5:1|G5:1 _:3'),
  B=('C7 F7 C7 C7 F7 F7 C7 A7 Dm7 G7 C7 G7', 'G5:.5 A5:.5 C6:.5 A5:.5 G5:.5 E5:.5 D#5:.5 E5:.5|F5:.5 A5:.5 C6:1 A5:.5 G5:.5 F5:1|G5:.5 A5:.5 C6:.5 A5:.5 G5:.5 E5:.5 D#5:.5 E5:.5|A#5:.5 A5:.5 G5:.5 E5:.5 C5:2|A5:.5 C6:.5 D#6:.5 C6:.5 A5:.5 G#5:.5 F5:1|F5:.5 A5:.5 C6:1 A5:1 _:1|E5:.5 G5:.5 C6:.5 G5:.5 E5:.5 D5:.5 C5:1|C#5:.5 E5:.5 G5:.5 A5:1 G5:.5 E5:1|F5:.5 A5:.5 D6:.5 C6:.5 A5:.5 F5:.5 D5:1|B4:.5 D5:.5 F5:.5 G5:.5 B5:.5 G5:.5 F5:1|E5:.5 G5:.5 C6:.5 G5:.5 E5:.5 D5:.5 C5:1|G5:1 G5:.5 G5:.5 B5:1 _:1'))
song(3, bpm=116, key=2, sw=.5, style='koto', lead='koto', two='flute', comp='mar', bass='cbass', pad='vla', fill='rec', form='AaBa', arr='0123',
  A=('C G F G C Em F G', 'E5:.5 E5:.5 G5:.5 A5:1 G5:.5 E5:1|D5:.5 D5:.5 E5:.5 G5:1 E5:.5 D5:1|C5:.5 D5:.5 E5:.5 G5:1 A5:.5 G5:1|D5:2 _:1 G4:.5 A4:.5|E5:.5 E5:.5 G5:.5 A5:1 C6:.5 A5:1|G5:.5 G5:.5 A5:.5 G5:1 E5:.5 D5:1|C5:.5 D5:.5 E5:.5 G5:1 E5:.5 C5:1|D5:3 _:1'), end='E5:.5 D5:.5 C5:.5 D5:1 E5:.5 G5:1|D5:1 C5:2 _:1', endc='F C',
  B=('Am Em F C Am Em Dm7 G', 'A5:1.5 G5:.5 A5:1 C6:1|B5:1 G5:1 E5:2|F5:.5 G5:.5 A5:1 C6:1 A5:1|G5:3 _:1|A5:1.5 G5:.5 A5:1 C6:1|D6:1 B5:1 G5:2|A5:.5 G5:.5 F5:.5 D5:.5 F5:1 A5:1|G5:2 _:1 G4:.5 A4:.5'))
song(4, bpm=112, key=0, sw=.54, style='funk', lead='sax', two='tpt', comp='ep', bass='fbass', pad='str', fill='clav', form='AaBa', arr='1223', g={'bass': .7},
  A=('Am7 D7 Am7 D7 Fmaj7 G Em7 Am7', 'A4:.5 C5:.5 D5:.5 E5:1 D5:.5 C5:.5 A4:.5|_:.5 F#4:.5 A4:.5 D5:1 C5:.5 A4:1|A4:.5 C5:.5 D5:.5 E5:1 G5:.5 E5:.5 D5:.5|_:.5 F#5:.5 E5:.5 D5:1 C5:.5 D5:1|A5:1 G5:.5 E5:1 C5:.5 E5:1|B5:1 A5:.5 G5:1 D5:.5 G5:1|G5:.5 E5:.5 D5:.5 B4:1 D5:.5 E5:1|A4:1.5 _:1.5 E4:.5 G4:.5'), end='G5:.5 E5:.5 D5:.5 E5:1 G5:.5 B5:1|A5:1.5 _:1.5 E5:.5 G5:.5', endc='Em7 Am7',
  B=('Fmaj7 Em7 Dm7 Cmaj7 Fmaj7 Em7 Dm7 E7', 'C6:1.5 A5:.5 E5:2|B5:1.5 G5:.5 E5:2|A5:1.5 F5:.5 D5:1 F5:1|G5:1 E5:1 C5:2|C6:1.5 A5:.5 E5:1 A5:1|B5:1.5 G5:.5 E5:1 G5:1|F5:.5 E5:.5 D5:.5 F5:.5 A5:1 C6:1|B5:1 G#5:1 E5:1 _:1'))
song(5, bpm=172, key=5, n=3, sw=.5, style='waltz', lead='flute', two='vln', comp='vpizz', bass='cbass', pad='vla', fill='glk', form='AaBaAaBa', arr='01211233',
  A=('C G Am Em F C Dm G', 'E5:1 G5:1 E5:1|D5:1 G5:1 D5:1|C5:1 E5:1 A5:1|G5:2 _:1|A5:1 G5:.5 F5:.5 E5:.5 F5:.5|G5:1 E5:1 C5:1|D5:1 F5:1 A5:1|G5:2 _:1'), end='D5:1 E5:1 D5:1|C5:2 _:1', endc='G7 C',
  B=('F G Em Am F G C G', 'A5:1.5 C6:.5 A5:1|B5:1.5 D6:.5 B5:1|G5:1 B5:1 G5:1|A5:2 E5:1|A5:1 C6:1 F5:1|G5:1 B5:1 D5:1|E5:.5 G5:.5 C6:1 G5:1|D5:2 _:1'))
song(6, bpm=132, key=0, sw=.5, style='march', g={'bass': .7}, lead='bsn', two='xyl', comp='vpizz', bass='tuba', pad='tbn', fill='clar', form='AaBaBa', arr='012133',
  A=('Cm Fm G7 Cm Cm Fm G7 Cm', 'C5:.5 _:.5 C5:.5 D#5:.5 G5:.5 _:.5 G5:1|F5:.5 _:.5 F5:.5 G5:.5 D#5:1 C5:1|D5:.5 _:.5 D5:.5 F5:.5 B4:.5 _:.5 B4:1|C5:.5 D5:.5 D#5:.5 D5:.5 C5:1 G4:1|C5:.5 _:.5 C5:.5 D#5:.5 G5:.5 _:.5 C6:1|G#5:.5 _:.5 G#5:.5 G5:.5 F5:1 D#5:1|D5:.5 F5:.5 D5:.5 B4:.5 G4:1 B4:1|C5:1 G4:.5 G4:.5 C5:1 _:1'), low=1,
  B=('G# D# Fm Cm G# D# D7 G7', 'C6:1.5 G#5:.5 D#5:1 G#5:1|A#5:1.5 G5:.5 D#5:2|G#5:1 F5:1 C5:1 F5:1|G5:1.5 F5:.5 D#5:2|C6:1 C6:.5 A#5:.5 G#5:1 D#5:1|A#5:1 A#5:.5 G#5:.5 G5:1 D#5:1|F#5:1 A5:1 C6:1 A5:1|G5:.5 F5:.5 D5:.5 B4:.5 G4:1 _:1'))
song(7, bpm=400, key=0, n=6, sw=.5, style='tarantella', lead='acc', two='vln', comp='mand', bass='cbass', pad='vla', fill='clar', form='AABABA', arr='012233',
  A=('Am Am E7 Am Dm Am E7 Am', 'E5:1 E5:1 F5:1 E5:1 D5:1 C5:1|E5:2 A5:1 E5:3|D5:1 D5:1 E5:1 D5:1 C5:1 B4:1|C5:2 E5:1 A4:3|F5:1 F5:1 G5:1 F5:1 E5:1 D5:1|E5:1 F5:1 E5:1 C5:3|B4:1 C5:1 D5:1 E5:1 D5:1 B4:1|A4:3 A4:2 _:1'),
  B=('C G7 C A7 Dm Am E7 Am', 'G5:2 E5:1 G5:2 E5:1|F5:1 E5:1 D5:1 G5:3|E5:1 F5:1 G5:1 C6:2 G5:1|A5:3 E5:3|F5:2 A5:1 D6:2 A5:1|C6:1 B5:1 A5:1 E5:3|G#5:1 A5:1 B5:1 E5:1 F#5:1 G#5:1|A5:3 _:3'))
song(8, bpm=96, key=2, sw=.57, style='lofi', lead='vib', two='oca', comp='ep', bass='fbass', pad='str', fill='harp', form='AaBa', arr='0123',
  A=('Fmaj7 G7 Em7 Am7 Dm7 G7 Cmaj7 C7', 'A4:.5 C5:.5 E5:1 G5:1.5 E5:.5|D5:.5 F5:.5 B5:1 A5:2|G5:.5 B4:.5 D5:1 G5:1.5 D5:.5|E5:3 _:1|F5:.5 E5:.5 D5:1 A5:1.5 F5:.5|G5:.5 F5:.5 D5:1 B4:2|E5:1 G5:1 B5:1 A5:1|G5:2 _:2'), end='B4:.5 D5:.5 G5:1 E5:1 D5:1|C5:2 _:2', endc='G7 C6',
  B=('Dm7 G7 Cmaj7 Am7 Dm7 G7 Cmaj7 C7', 'F5:1.5 E5:.5 D5:1 A5:1|G5:1.5 F5:.5 D5:2|E5:1.5 D5:.5 C5:1 G5:1|E5:3 _:1|F5:1 A5:1 C6:1 A5:1|B5:1.5 A5:.5 G5:2|G5:3 E5:1|A#4:1 C5:1 E5:1 _:1'))
song(9, bpm=122, key=5, sw=.56, style='happy', lead='rec', two='acc', comp='uke', bass='cbass', pad='vla', fill='glk', form='AaBa', arr='1223',
  A=('C G Am F C G F,G C', 'E5:1 C5:.5 E5:.5 G5:1 _:1|D5:1 B4:.5 D5:.5 G5:1 _:1|C5:1 A4:.5 C5:.5 E5:.5 D5:.5 C5:1|A4:.5 C5:.5 F5:1 E5:.5 D5:.5 C5:1|E5:1 C5:.5 E5:.5 G5:1 C6:1|B5:1 G5:.5 B5:.5 D5:1 _:1|A4:.5 C5:.5 F5:.5 A5:.5 G5:1 D5:1|C5:2 _:2'),
  B=('Am Em F C F C D7 G7', 'C6:1 B5:.5 A5:.5 E5:2|B5:1 A5:.5 G5:.5 E5:2|A5:.5 A5:.5 G5:.5 F5:.5 A5:1 F5:1|G5:.5 E5:.5 C5:1 _:2|A5:1 F5:.5 A5:.5 C6:1 A5:1|G5:1 E5:.5 G5:.5 C6:1 G5:1|F#5:.5 A5:.5 F#5:.5 D5:.5 F#5:1 A5:1|G5:1 F5:1 D5:1 B4:1'))

def build(s):
    R = random.Random(7); n = s.get('n', 4); sw = s['sw']; st = s['style']; ev = []; key = s['key'] - (12 if s['key'] > 6 else 0); bars = []
    for q, sec in enumerate(s['form']):
        P = s['B'] if sec == 'B' else s['A']; ch = P[0].split(); ml = line(P[1])
        if sec == 'a' and 'end' in s: ml = ml[:-2] + line(s['end']); ch = ch[:-2] + s['endc'].split()
        assert len(ch) == len(ml), (st, sec, len(ch), len(ml))
        for i, c in enumerate(ch): assert abs(ml[i][1] - n) < 1e-6, (st, sec, i, ml[i][1]); cc = [chord(x) for x in c.split(',')]; bars.append((q, sec, i, len(ch), cc[0], cc[-1], ml[i][0], int(s['arr'][q])))
    N = len(bars)
    def warp(t): b = int(t); f = t - b; return b + (f / .5 * sw if f < .5 else sw + (f - .5) / .5 * (1 - sw))
    def add(tr, note, t, d, v, hum=.010, late=0):
        a, z = warp(t), warp(t + d); k = 60 / s['bpm']; ev.append((max(0, a * k + max(-.022, min(.022, R.gauss(late, hum)))), max(.05, (z - a) * k), tr, int(note), max(12, min(122, v + R.gauss(0, 4)))))
    prev = None; gt = None
    for b, (q, sec, i, L, c1, c2, mel, hot) in enumerate(bars):
        T = b * n; (r, iv) = c1; last = i == L - 1; two = sec == 'B'; nx = bars[(b + 1) % N][4][0]; o = 12 * s.get('oct', 0); full = hot >= 3; sw8 = b % 8
        lead, sec2 = ('two', 'lead') if two else ('lead', 'two')
        # 旋律:一句四小節有起伏,句尾收小;第 3 級兩個樂器一起(低三度)
        for j, (note, t, d) in enumerate(mel):
            ph = [0, 4, 8, 2][i % 4]; v = 92 + ph + (6 if t % 2 == 0 else 0) - (8 if d < .5 else 0); stac = .5 if st == 'march' and d <= .5 else .94; oo = o - (12 if s.get('low') and not two and not full else 0)
            add(lead, note + key + oo, T + t, d * stac, v)
            if d >= 1 and st in ('gypsy', 'tarantella', 'happy') and not two and R.random() < .3: add(lead, note + key + oo + (1 if st == 'gypsy' else 2), T + t - .12 if t else T + t, .1, v - 26) # 裝飾音
            if full or (hot == 2 and st in ('rock', 'tarantella')):
                rr, ii = c2 if t >= n / 2 else c1; sc = sorted((rr + x) % 12 for x in ii); h = note - 3
                while h % 12 not in sc: h -= 1
                add(sec2, h + key + o, T + t, d * stac, 70)
        # 對旋律:三音、七音慢慢走;主旋律休息就回一句
        if hot >= 1 or st in ('waltz', 'lofi'):
            for k, (rr, ii) in enumerate([c1, c2] if c1 != c2 else [c1]):
                c = [rr + ii[1], rr + ii[-1]]; c = [x % 12 + 48 + o2 for x in c for o2 in (0, 12)]; g = min(c, key=lambda x: abs(x - (gt or 58)) + (.6 if x == gt else 0)); gt = g if 50 <= g <= 67 else 57 + (g - 57) % 12 - 0; add('pad', gt + key, T + k * n / 2, (n / 2 if c1 != c2 else n) * .97, 56 + hot * 5)
                if hot >= 2: h = min((x % 12 + 60 for x in [rr + v for v in ii]), key=lambda x: abs(x - gt - 7)); add('pad', h + key, T + k * n / 2, (n / 2 if c1 != c2 else n) * .97, 50 + hot * 4)
        end = max([t + d for _, t, d in mel] or [0]); gap = n - end
        if gap >= 1 and hot >= 1:
            rr, ii = c2; ar = [rr % 12 + 72 + x for x in (ii if i % 2 == 0 else ii[::-1])] + [rr % 12 + 84]; cnt = min(4, int(gap * 2)); [add('fill', x + key - (12 if x + key > 91 else 0), T + end + k * .5, .45, 74 + k * 3) for k, x in enumerate(ar[:cnt])]
        # 和弦:往上一個和弦最近的位置排
        def voice(c):
            nonlocal prev; pcs = [(c[0] + x) % 12 for x in c[1]]; best = None
            for lo in range(50, 60):
                v = sorted(lo + (p - lo) % 12 for p in pcs); k = sum(abs(a - z) for a, z in zip(v, prev or [55, 59, 62, 65])) + abs(np.mean(v) - 59) * 1.5
                if best is None or k < best[0]: best = (k, v)
            prev = best[1]; return [x + key for x in prev]
        V = voice(c1); V2 = voice(c2) if c1 != c2 else V
        def cp(t, d, v, up=False, tr='comp'):
            w = V2 if t >= n / 2 else V
            for j, x in enumerate(w[::-1] if up else w): add(tr, x, T + t + j * .016, d, v - j * 2, .004)
        def low(x): z = 36 + (x + key - 4) % 12 + 4 - (12 if (x + key - 4) % 12 > 7 else 0); return z if z >= 28 else z + 12
        lo = low(r); lo2 = low(c2[0]); nlo = low(nx); f5 = lo + iv[2] if lo + iv[2] < 48 else lo + iv[2] - 12
        if c1 != c2: f5 = lo2
        D = lambda t, x, v: add('dr', x, T + t, .2, v, .004)
        br = full and last and (b + 1) % 16 == 0 # 段落最後的過門
        if q and i == 0 and hot >= 2 and st not in ('waltz', 'lofi', 'koto'): D(0, CR, 62)
        if st == 'gypsy':
            for k in range(4): cp(k, .2 if k % 2 else .42, 84 if k % 2 else 58)
            if hot >= 2: cp(1.5, .12, 48); cp(3.5, .12, 52)
            if hot < 2 or two: [add('bass', x, T + k * 2, 1.5, 98) for k, x in enumerate([lo, f5])]
            else: [add('bass', x, T + k, .92, 96 - k % 2 * 8) for k, x in enumerate([lo, lo + iv[1], f5, nlo + (1 if lo2 > nlo else -1)])]
            D(1, RM, 58); D(3, RM, 60)
            if hot >= 1: [D(k + .5, SH, 40) for k in range(4)]; [D(k, H, 34) for k in (1, 3)]
            if hot >= 2: [D(t, SS, 34 + (t % 2 == 1) * 14) for t in (0, 1, 1.5, 2, 3, 3.5)]; D(0, K, 66); D(2, K, 60)
            if full: D(1, TB, 60); D(3, TB, 62)
            if last: [D(3 + k / 4, WB, 60 + k * 10) for k in (0, 2, 3)]
        elif st == 'rock':
            w = [lo, lo + iv[1], lo + 7, lo + 9]; w = w if i % 2 == 0 else [lo + 10, lo + 9, lo + 7, nlo + (1 if nlo < lo else -1)]
            for k, x in enumerate(w): add('bass', x, T + k, .92, 100)
            for t in ([.5, 1.5, 2.5, 3.5] if not two else [0, 1.5, 3]): cp(t, .28, 76)
            for t in E8: D(t, RD if two else H, 62 if t % 1 == 0 else 46)
            D(0, K, 96); D(2, K, 90); D(2.5, K, 58) if hot > 1 else None; D(1, S, 88); D(3, S, 94)
            if hot >= 2: D(1, CL, 66); D(3, CL, 70)
            if last or i == 3: [D(3 + k / 4, [S, S, TH, TL][k], 78 + k * 6) for k in range(4)]
        elif st == 'koto':
            for k, j in enumerate([0, 1, 2, 3, 2, 1, 2, 1]): w = V2 if k >= 4 else V; add('comp', (w + [w[0] + 12])[j % (len(w) + 1)] + 12, T + k * .5, .45, 60 if k % 4 else 74)
            add('bass', lo, T, 1.4, 88); add('bass', f5, T + 1.5, .45, 66); add('bass', f5 if c1 != c2 else lo, T + 2, 1.6, 80)
            if hot >= 1: D(0, 116, 84); D(2.5, 117, 52); D(3, 117, 62); D(1, WB, 46); D(3, WB, 52); D(3.5, WB, 36)
            if hot >= 2: [D(t, SH, 44 if t % 1 else 30) for t in E8]; D(1, CL, 52); D(3, CL, 56); D(1.5, 116, 56)
            if full: [D(t, 117, 46 + (t % 1 == 0) * 14) for t in (0, .5, 1, 1.5, 2, 2.5, 3, 3.5)]
            if last and hot: [D(3 + k / 4, 117, 62 + k * 9) for k in range(4)]
            if i == 0: D(0, TR, 48)
        elif st == 'funk':
            for t, x in [(0, lo), (.75, lo), (1.5, lo + 12), (2, lo2), (2.75, f5), (3.25, lo2 + 10), (3.5, nlo + (-1 if nlo >= 29 else 1))]: add('bass', x, T + t, .3, 100 if t in (0, 2) else 84)
            cp(0, .5, 62); cp(1.75, .3, 70); cp(2.5, .5, 62)
            for k in range(16): D(k / 4, H, [64, 32, 50, 34][k % 4])
            if hot >= 2: [[add('gtr', x + 12, T + k / 4, .09, 56 if k % 2 else 66) for x in V[1:3]] for k in range(16) if k in (2, 3, 6, 7, 10, 13, 14)]
            D(3.5, OH, 54); D(0, K, 100); D(.75, K, 66); D(2.5, K, 90); D(1, S, 90); D(3, S, 92); D(1, CL, 64); D(3, CL, 64); D(1.75, S, 26); D(2.25, S, 26)
            if hot >= 1: [D(t, 62 if t < 2 else 63, 58) for t in (.5, 1.5, 2.75, 3.25)]
            if last: [D(3 + k / 4, [TH, TH, TL, S][k], 82) for k in range(4)]
        elif st == 'waltz':
            add('bass', lo, T, 1.2, 90); cp(1, .4, 72); cp(2, .4, 64); D(0, TR, 40) if i % 4 == 0 else None
            if hot >= 1: [D(k, 83, 52 if k == 0 else 38) for k in range(3)]
            if hot >= 2: D(1, RM, 40); D(2, RM, 42); D(0, K, 58); [add('fill', x + 12, T + 1 + k * .5, .4, 50) for k, x in enumerate(V[:3])] if gap < 1 else None
            if full: D(1, SS, 34); D(2, SS, 40); D(2.5, SS, 28)
        elif st == 'march':
            add('bass', lo, T, .5, 96); add('bass', f5, T + 2, .5, 90); [cp(t, .2, 78) for t in (1, 3)]; cp(3.5, .2, 54) if i % 2 else None
            [D(t, WB, 58 if t % 1 else 40) for t in E8]; D(0, 78, 66); D(2, 78, 58)
            if hot >= 1: D(0, K, 84); D(2, K, 78); D(1, SS, 50); D(3, SS, 54); D(3.5, SS, 34); D(1.5, 73, 40) if i % 2 else None
            if hot >= 2: [D(t, SS, 28 + (t % 1 == 0) * 10) for t in (0, .5, 1.5, 2, 2.5)]; D(1, 67, 46); D(3, 67, 50)
            if last and hot: [D(3 + k / 4, SS, 48 + k * 12) for k in range(4)]
        elif st == 'tarantella':
            add('bass', lo, T, 1.6, 98); add('bass', f5, T + 3, 1.6, 90)
            for t in (1, 2, 4, 5): cp(t, .7, 72 if t % 3 == 1 else 60, t % 3 == 2)
            [D(t, TB, 70 if t % 3 == 0 else 38) for t in range(6)] if hot else None
            if hot >= 1: D(0, 80, 74); D(3, 80, 62)
            if hot >= 2: D(0, K, 80); D(3, K, 72); D(3, CL, 56); [D(t, SS, 32) for t in (2, 5)]
            if full: [add('pad', x + 12, T + 3, .6, 58) for x in V[:2]]
        elif st == 'lofi':
            cp(0, 1.4, 62); cp(1.5, .5, 46); cp(2.5, 1.2, 56); add('bass', lo, T, 1.4, 90); add('bass', f5, T + 2.5, .9, 76); add('bass', lo + 12, T + 1.5, .4, 58)
            if hot >= 1: [D(t, H, 46 if t % 1 == 0 else 32) for t in E8]; D(0, K, 84); D(2.5, K, 74); D(1, RM, 64); D(3, RM, 66); D(3.75, K, 40)
            if hot >= 2: [D(t, SH, 30 + (t % 1 > 0) * 12) for t in E8]; D(1, CL, 44); D(3, CL, 48)
            if gap < 1 and i % 2 == 1: [add('fill', x + 12, T + k * .25, 1.2, 44 + k * 3) for k, x in enumerate(V + [V[0] + 12])]
            if i == 0: D(0, TR, 40)
        elif st == 'happy':
            for t, d, v, u in [(0, .45, 74, 0), (1, .3, 84, 0), (1.5, .3, 60, 1), (2.5, .3, 62, 1), (3, .3, 84, 0), (3.5, .3, 58, 1)]: cp(t, d, v, bool(u))
            add('bass', lo, T, 1.3, 94); add('bass', f5, T + 2, .9, 86); add('bass', nlo + (2 if nlo <= lo2 else -2), T + 3.5, .4, 66) if hot > 1 else None
            [D(k / 2, SH, 32 + k % 2 * 14) for k in range(8)]; D(0, K, 74); D(2, K, 68); D(1, CL, 62); D(3, CL, 66)
            if hot >= 2: D(1, TB, 50); D(3, TB, 54); D(2.5, K, 50); [D(t, WB, 42) for t in (1.5, 3.5)]
            if last: [D(3 + k / 4, WB, 56 + k * 8) for k in range(4)]
    # 忙翻天的時候疊上去的:拍手、鈴鼓、鼓點、銅管和弦、急促的弦樂
    hv = []; ev, mainev = hv, ev
    if s['style'] != 'happy':
        for b, (q, sec, i, L, c1, c2, mel, hot) in enumerate(bars):
            T = b * n; D = lambda t, x, v: add('dr', x, T + t, .2, v, .003); step = n / 4 if n == 4 else 1; beats = range(n)
            for t in beats:
                rr, ii = c2 if t >= n / 2 else c1; c = [(rr + x + key) % 12 + 60 for x in ii[:3]]; big = (t % 3 == 0) if n == 6 else t == 0
                for h in ((0, .5) if n != 6 else (0,)): add('hs', sorted(c)[(int(t * 2 + h * 2)) % 3] + (12 if n == 6 else 0), T + t + h, .22, 82 if h == 0 else 66)
                D(t, TB, 72 if (t % 2 if n == 4 else big) else 48); D(t + .5, TB, 44) if n != 6 else None
                if (n == 4 and t % 2) or (n == 6 and t == 3) or (n == 3 and t): D(t, CL, 86); D(t, S, 70)
                if big or (n == 4 and t == 2): D(t, K, 92); D(t, 116, 74)
            if n == 4: D(3.5, K, 70); D(3.75, SS, 50); D(1.75, SS, 40)
            if i % 2 == 0: [add('hb', (c1[0] + x + key) % 12 + 55, T + t, .2, 88) for x in c1[1][:3] for t in ((0, 1.5) if n == 4 else (0,))]
            if i % 4 == 3 and n == 4: [D(3 + k / 4, [S, S, TH, TL][k], 84 + k * 5) for k in range(4)]
    return mainev, hv, N * n * 60 / s['bpm']
PAN = {'lead': -.08, 'two': .22, 'comp': -.42, 'bass': 0, 'pad': .4, 'gtr': .55, 'fill': .5, 'dr': 0, 'hs': -.35, 'hb': .35}; WET = {'lead': .2, 'two': .22, 'comp': .14, 'bass': .04, 'pad': .36, 'gtr': .1, 'fill': .3, 'dr': .1, 'hs': .2, 'hb': .22}
GAIN = {'lead': 1.0, 'two': .95, 'comp': .62, 'bass': .85, 'pad': .22, 'gtr': .5, 'fill': 1.0, 'dr': 1.15, 'hs': .5, 'hb': .4}
DP = {42: .3, 46: .3, 51: .35, 70: .4, 54: -.4, 76: -.35, 39: .1, 81: .5, 83: -.3, 50: .3, 45: -.3, 67: .45, 73: -.5, 62: -.3, 63: .3}; DG = {36: 1.25, 116: 1.1, 117: .8, 42: .4, 46: .45, 51: .42, 49: .5, 70: .42, 54: .5, 83: .4, 81: .4, 39: .62, 76: .6, 78: .6, 37: .7, 38: .8, 40: .6, 73: .45, 67: .4, 80: .9}
LV = {}
def mix(s, ev, n):  # 每個音放進一圈剛好 n 個取樣的環裡:尾音繞回開頭,循環沒有接縫
    R = random.Random(11); buses = {}; I = {**{k: s.get(k) for k in ('lead', 'two', 'comp', 'bass', 'pad', 'fill')}, 'gtr': 'mute', 'hs': 'spic', 'hb': 'tpt'}; last = {}
    for t, d, tr, m, v in ev:
        if tr == 'dr': qs = B.drums()[m]; k = R.randrange(len(qs)); k = (k + 1) % len(qs) if last.get(m) == k else k; last[m] = k; z = qs[k][:SR * 2] * (v / 100) ** 1.4 * DG.get(m, .7); p = DP.get(m, 0); z = z * np.linspace(1, 0, len(z))[:, None] ** .5
        else: z = B.note(I[tr], m, d, v, R); p = PAN[tr]
        z = z * [min(1, 1 - p), min(1, 1 + p)]; bus = buses.setdefault(tr, np.zeros((n, 2))); a = int(t * SR) % n; z = z[:n]; e = min(len(z), n - a); bus[a:a + e] += z[:e]
        if e < len(z): bus[:len(z) - e] += z[e:]
    LV.clear(); dry = np.zeros((n, 2)); wet = np.zeros((n, 2)); hp = {'bass': 45, 'dr': 40, 'comp': 170, 'pad': 190, 'gtr': 300, 'fill': 300, 'lead': 160, 'two': 160, 'hs': 260, 'hb': 220}
    for tr, z in buses.items():
        z = np.concatenate([z[-8192:], z]); z = sosfilt(butter(2, hp[tr], 'high', fs=SR, output='sos'), z, axis=0)
        if tr == 'bass': z = z + .5 * np.tanh(sosfilt(butter(2, [180, 1400], 'band', fs=SR, output='sos'), z, axis=0) * 9) / 5 # 手機喇叭聽得到低音的線條
        z = z[8192:] * GAIN[tr] * s.get('g', {}).get(tr, 1); dry += z; LV[tr] = z;  wet += z * WET[tr]
    ir = B.hall(1.5 if s['style'] in ('lofi', 'waltz') else 1.0); N2 = n; F = np.fft.rfft(wet, axis=0) * np.fft.rfft(np.vstack([ir[:N2], np.zeros((max(0, N2 - len(ir)), 2))]), axis=0); return dry + np.fft.irfft(F, N2, axis=0) * .9
def press(z, th=.2, ratio=2.6): # 讓整首的大小聲穩一點
    e = np.sqrt(np.convolve(np.concatenate([z[-4410:], z, z[:4410]]).mean(1) ** 2, np.ones(4410) / 4410, 'same'))[4410:-4410] + 1e-6; g = np.minimum(1, (th / e) ** (1 - 1 / ratio)); g = np.convolve(np.concatenate([g[-2000:], g, g[:2000]]), np.ones(2001) / 2001, 'same')[2000:-2000]; return z * g[:, None]
def save(z, f, n, br, ch=2):
    q = np.concatenate([z[-int(.2 * SR):], z, z[:int(.45 * SR)]]); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-ac', str(ch), '-b:a', br, f], input=q.astype('<f4').tobytes(), check=True)
def render(i, out='assets/cook'):
    s = SONGS[i]; ev, hv, L = build(s); n = round(L * SR); z = mix(s, ev, n); rms = np.sqrt((z ** 2).mean()); z = press(z / rms * .15); z = np.tanh(z / np.sqrt((z ** 2).mean()) * .15 * 1.1) / 1.1; save(z, f'{out}/m{i}.mp3', n, '96k')
    if hv: h = mix(s, hv, n); h = np.tanh(h / np.sqrt((h ** 2).mean()) * .075 * 1.2) / 1.2; save(h, f'{out}/h{i}.mp3', n, '56k', 1)
    return L, np.abs(z).max(), len(ev), len(hv)
if __name__ == '__main__':
    out = os.environ.get('OUT', 'assets/cook')
    for i in [int(x) for x in sys.argv[1:]] or sorted(SONGS): q = render(i, out); print(i, SONGS[i]['style'], '長度 %.5f 最大 %.2f 音符 %d + %d' % q, flush=True)
