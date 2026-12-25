# 貓咪日常的背景音樂:五首原創小曲,樂譜寫在這裡,用 numpy 合成,ffmpeg 轉成 mp3
# 用法:python3 tools/cat_music.py [曲名…]    需要 numpy 和 ffmpeg
# 整首在「環狀」的緩衝區裡算(尾音和殘響會繞回開頭),檔案最後多接一段開頭,循環時接縫聽不出來
import re, subprocess, sys
import numpy as np
SR, PAD, OUT = 44100, 1.0, 'assets/'
NN = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
def midi(n):
    m = re.match(r'([A-G])([#b]?)(\d)', n); return NN[m[1]] + {'#': 1, 'b': -1, '': 0}[m[2]] + 12 * (int(m[3]) + 1)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
env = lambda n, a, d: np.minimum(np.arange(n) / (a * SR), 1) * np.exp(-np.arange(n) / (d * SR))
def fade(x, t=.04):
    k = int(t * SR); x[-k:] *= np.linspace(1, 0, k) ** 2; return x

# ---- 樂器:(midi, 秒數, 力度) → 單聲道波形 ----
def piano(m, d, v):  # 毛氈鋼琴:高的泛音少、消得快
    f, n = hz(m), int((d + 1.6) * SR); t = np.arange(n) / SR; x = np.zeros(n); dec = 2.6 * 2 ** ((60 - m) / 22)
    for k in range(1, 9):
        fk = f * k * np.sqrt(1 + .0004 * k * k)
        if fk > 7000: break
        a = v ** (.6 + .25 * k) / k ** 1.55 * np.exp(-fk / 3800)
        x += a * np.sin(2 * np.pi * fk * t + k) * (.7 * np.exp(-t * k ** .7 / dec * 1.6) + .3 * np.exp(-t * k ** .5 / dec * .5))
    x *= np.minimum(t / .006, 1); r = int(d * SR); x[r:] *= np.exp(-np.arange(n - r) / (.35 * SR)); return fade(x) * .8
def rhodes(m, d, v):
    f, n = hz(m), int((d + .9) * SR); t = np.arange(n) / SR
    x = np.sin(2 * np.pi * f * t + (1.1 * v * np.exp(-t / .5) + .12) * np.sin(2 * np.pi * f * t)) * np.exp(-t / 1.9) + .05 * v * np.sin(2 * np.pi * f * 7 * t) * np.exp(-t / .12)
    x *= np.minimum(t / .008, 1); r = int(d * SR); x[r:] *= np.exp(-np.arange(n - r) / (.16 * SR)); return fade(x) * .55 * v
def box(m, d, v):  # 音樂盒
    f, n = hz(m), int(2.6 * SR); t = np.arange(n) / SR
    x = sum(a * np.sin(2 * np.pi * f * k * t) * np.exp(-t / q) for k, a, q in [(1, 1, .85), (2, .16, .5), (3.01, .13, .28), (6.2, .05, .07)] if f * k < 9000)
    return fade(x * np.minimum(t / .003, 1)) * .5 * v
def kalimba(m, d, v):
    f, n = hz(m), int(2.2 * SR); t = np.arange(n) / SR
    x = np.sin(2 * np.pi * f * t) * np.exp(-t / .7) + .22 * np.sin(2 * np.pi * f * 2 * t) * np.exp(-t / .25) + .07 * np.sin(2 * np.pi * f * 5.8 * t) * np.exp(-t / .05)
    return fade(x * np.minimum(t / .004, 1)) * .55 * v
def pluck(m, d, v):  # 尼龍弦:很多泛音,越高消得越快
    f, n = hz(m), int(1.8 * SR); t = np.arange(n) / SR; x = np.zeros(n)
    for k in range(1, 14):
        if f * k > 6500: break
        x += np.sin(np.pi * k * .23) / k ** 1.25 * np.exp(-f * k / 3500) * np.sin(2 * np.pi * f * k * t) * np.exp(-t * (1.7 + .55 * k) * (f / 260) ** .4)
    return fade(x * np.minimum(t / .004, 1)) * .85 * v
def bass(m, d, v):
    f, n = hz(m), int((d + .25) * SR); t = np.arange(n) / SR
    x = (np.sin(2 * np.pi * f * t) + .3 * np.sin(4 * np.pi * f * t) * np.exp(-t / .4) + .1 * np.sin(6 * np.pi * f * t) * np.exp(-t / .2)) * np.exp(-t / 1.3)
    x *= np.minimum(t / .012, 1); r = int(d * SR); x[r:] *= np.exp(-np.arange(n - r) / (.07 * SR)); return fade(x) * .6 * v
def pad(m, d, v):  # 很慢才浮上來的和聲
    f, n = hz(m), int((d + 1.8) * SR); t = np.arange(n) / SR
    x = sum(a * np.sin(2 * np.pi * f * k * (1 + e) * t + k * 2 + e * 900) for k, a in [(1, 1), (2, .3), (3, .1)] for e in (-.0016, .0013))
    e = np.minimum(t / 1.1, 1) ** 1.5 * np.minimum(np.maximum((d + 1.8 - t) / 1.8, 0), 1) ** 1.5; return x * e * .3 * v
INS = dict(piano=piano, rhodes=rhodes, box=box, kalimba=kalimba, pluck=pluck, bass=bass, pad=pad)

class Song:
    def __init__(s, bpm, beats, seed):
        s.q = 60 / bpm; s.beats = beats; s.n = int(round(beats * s.q * SR)); s.dry = np.zeros((2, s.n)); s.wet = np.zeros((2, s.n)); s.rg = np.random.default_rng(seed); s.log = []
    def add(s, x, beat, pan=0, wet=.3, hum=.006):
        i = int((beat * s.q + s.rg.normal(0, hum)) * SR); ix = (i + np.arange(len(x))) % s.n
        for c, g in enumerate((np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4))): np.add.at(s.dry[c], ix, x * g); np.add.at(s.wet[c], ix, x * g * wet)
    def note(s, ins, m, beat, d, v=.7, **k):
        s.add(INS[ins](m, d * s.q, float(np.clip(v * s.rg.normal(1, .06), .05, 1))), beat, **k)
        if ins != 'pad': s.log.append((beat % s.beats, d, m, ins))
    def tune(s, ins, text, at, v=.7, up=0, swing=0, **k):  # "E5:1.5 G5:.5 r:1 | …"
        b = at
        for w in text.replace('|', ' ').split():
            p, d = w.split(':'); d = float(d)
            if p != 'r': s.note(ins, midi(p) + up, b + (swing if b % 1 == .5 else 0), d, v * (1.06 if b % 2 == 0 else .95), **k)
            b += d
        return b - at
    def shaker(s, beat, v, f=6000):
        n = int(.09 * SR); x = np.diff(s.rg.normal(0, 1, n + 1)); x = np.convolve(x, np.ones(3) / 3, 'same') * env(n, .018, .022); s.add(x * v * .12, beat, pan=.35, wet=.1, hum=.004)
    def done(s, name, room=2.2):
        L = int(room * 3 * SR); t = np.arange(L) / SR; F = np.fft.rfftfreq(s.n, 1 / SR); y = np.zeros_like(s.dry)
        for c in range(2):
            ir = s.rg.normal(0, 1, L) * np.exp(-t * 6.9 / room) * np.minimum(t / .02, 1); w = np.zeros(s.n); np.add.at(w, (np.arange(L) + int(.018 * SR)) % s.n, ir / np.sqrt((ir ** 2).sum()))
            y[c] = np.fft.irfft(np.fft.rfft(s.dry[c]) / (1 + (F / 9000) ** 4) + np.fft.rfft(s.wet[c]) * np.fft.rfft(w) / (1 + (F / 3200) ** 2) * (F / (F + 160)), s.n)
        y = np.tanh(y / np.abs(y).max() * 1.15); y *= 10 ** (-20 / 20) / np.sqrt((y ** 2).mean()); y *= min(1, .89 / np.abs(y).max())
        z = np.concatenate([y, y[:, :int(PAD * SR)]], 1).T
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '80k', f'{OUT}cat_bgm_{name}.mp3'], input=z.astype('<f4').tobytes(), check=True)
        return s.n / SR
def ch(t): return [midi(n) for n in t.split()]

def sun():  # 午後陽光:電鋼琴、撥弦,慢慢搖
    s = Song(84, 96, 1); A = ['C3 E3 G3 B3', 'A2 E3 G3 C4', 'D3 F3 A3 C4', 'G2 D3 F3 C4', 'E3 G3 B3 D4', 'A2 E3 G3 C4', 'D3 F3 A3 C4', 'G2 D3 F3 B3']; B = ['F2 E3 A3 C4', 'E3 G3 B3 D4', 'D3 F3 A3 C4', 'C3 E3 G3 B3', 'F2 E3 A3 C4', 'E3 G3 B3 D4', 'D3 F3 A3 C4', 'G2 D3 F3 B3']
    a = 'E5:1.5 G5:.5 B4:1 r:1 | C5:1 E5:1 A4:2 | F5:1.5 E5:.5 D5:1 A4:1 | D5:2 C5:1 r:1 | G5:1.5 E5:.5 D5:1 B4:1 | C5:1 A4:1 E5:2 | '
    mel = a + 'F5:1 E5:.5 D5:.5 A4:1 C5:1 | B4:2.5 r:1.5 | ' + a + 'F5:1 A5:1 F5:.5 E5:.5 D5:1 | D5:3 r:1 | A5:2 G5:.5 E5:.5 C5:1 | B4:1 D5:1 G5:2 | F5:1 A4:1 D5:1 F5:1 | E5:3 r:1 | A5:1.5 C6:.5 A5:1 G5:1 | G5:1 E5:1 D5:1 B4:1 | D5:1 F5:1 A5:1 F5:1 | G5:2 D5:1 r:1'
    s.tune('piano', mel, 0, .62, swing=.1, pan=.08, wet=.4)
    for i, c in enumerate(A + A + B):
        c, b = ch(c), i * 4
        for j, m in enumerate(c[1:]): s.note('rhodes', m, b + .02 * j, 1.8, .5, pan=-.25, wet=.25); s.note('rhodes', m, b + 2.6, 1.2, .36, pan=-.25, wet=.25)
        s.note('bass', c[0] if c[0] < 45 else c[0] - 12, b, 1.6, .6, wet=.03); s.note('bass', (c[0] if c[0] < 45 else c[0] - 12), b + 2.6, 1.1, .42, wet=.03)
        if i >= 8:
            for j, k in enumerate([1, 2, 3, 2]): s.note('pluck', c[k] + 12, b + j + .6, .5, .26, pan=.45, wet=.3)
        for q in (1, 3): s.shaker(b + q, .5)
        for q in (.6, 2.6): s.shaker(b + q, .2)
    return s
def rain():  # 窗邊的雨:鋼琴獨奏
    s = Song(66, 64, 2); C = ['A2 E3 G3 C4', 'F2 C3 E3 A3', 'C3 G3 B3 E4', 'E2 B2 G3 D4', 'A2 E3 G3 C4', 'F2 C3 E3 A3', 'D3 A3 C4 F4', 'E2 B2 A3 D4', 'F2 C3 A3 E4', 'G2 D3 B3 D4', 'E2 B2 G3 D4', 'A2 E3 G3 C4', 'D3 A3 C4 F4', 'G2 D3 B3 D4', 'C3 G3 B3 E4', 'E2 B2 A3 D4']
    s.tune('piano', 'E5:3 B4:1 | C5:2 A4:1 E5:1 | G5:2 E5:2 | D5:1.5 B4:.5 G4:2 | E5:2 C5:1 B4:1 | A4:2 C5:1 E5:1 | F5:2 E5:1 D5:1 | B4:4 | A5:2 G5:1 E5:1 | D5:2 B4:2 | G5:2 E5:1 D5:1 | C5:3 r:1 | F5:1.5 E5:.5 D5:1 A4:1 | B4:1 D5:1 G5:2 | E5:3 r:1 | B4:2 D5:1 B4:1', 0, .66, pan=.1, wet=.55)
    for i, c in enumerate(C):
        c = ch(c)
        for j, k in enumerate([0, 1, 2, 3, 2, 1, 2, 1]): s.note('piano', c[k], i * 4 + j / 2, 1.6 if j else 3.4, .46 if j == 0 else .3, pan=-.2, wet=.45, hum=.01)
        for m in c[1:]: s.note('pad', m, i * 4, 4, .16, wet=.6, pan=.2)
    return s
def yarn():  # 毛線球:輕輕跳的撥弦和鐵琴
    s = Song(104, 128, 3); A = ['G2 B3 D4 G4', 'E2 B3 E4 G4', 'C3 C4 E4 G4', 'D3 A3 D4 F#4', 'G2 B3 D4 G4', 'E2 B3 E4 G4', 'D3 A3 C4 F#4', 'G2 B3 D4 G4']; B = ['C3 C4 E4 G4', 'G2 B3 D4 G4', 'A2 C4 E4 A4', 'E2 B3 E4 G4', 'C3 C4 E4 G4', 'B2 B3 D4 G4', 'A2 C4 E4 G4', 'D3 A3 C4 F#4']
    a = 'B4:.5 D5:.5 G5:1 D5:1 r:1 | E5:.5 G5:.5 B5:1 G5:1 r:1 | C5:.5 E5:.5 G5:1 E5:.5 D5:.5 C5:1 | D5:1 A4:1 D5:1 r:1 | B4:.5 D5:.5 G5:1 D5:1 r:1 | E5:.5 G5:.5 B5:1 A5:.5 G5:.5 E5:1 | D5:.5 E5:.5 F#5:1 A5:.5 F#5:.5 D5:1 | G5:2 r:2 | '
    b = 'E5:1.5 G5:.5 C6:1 G5:1 | B5:1.5 A5:.5 G5:1 D5:1 | C5:1 E5:1 A5:1 G5:1 | G5:2 E5:1 r:1 | E5:.5 G5:.5 E5:.5 G5:.5 C6:2 | B5:1 G5:1 D5:2 | C5:1 E5:1 G5:1 E5:1 | F#5:1 A5:1 D5:1 r:1 | '
    s.tune('kalimba', a, 0, .7, pan=.12, wet=.35); s.tune('pluck', a, 32, .7, pan=.12, wet=.35); s.tune('box', a, 32, .16, up=12, pan=-.3, wet=.5); s.tune('kalimba', b, 64, .7, pan=.12, wet=.35); s.tune('kalimba', a, 96, .66, pan=.12, wet=.35); s.tune('box', a, 96, .16, up=12, pan=-.3, wet=.5)
    for i, c in enumerate(A + A + B + A):
        c, t = ch(c), i * 4; s.note('bass', c[0], t, .7, .55, wet=.05); s.note('bass', c[0] + (7 if c[0] < 43 else -5), t + 2, .6, .42, wet=.05)
        for j, k in enumerate([1, 2, 3, 2]):
            s.note('pluck', c[k], t + j + .5, .5, .4, pan=-.35, wet=.25)
        for q in range(4): s.shaker(t + q + .5, .34); s.shaker(t + q, .16)
    return s
def moon():  # 月光搖籃曲:三拍子音樂盒
    s = Song(84, 96, 4); A = ['F2 C4 F4 A4', 'D3 A3 D4 F4', 'Bb2 Bb3 D4 F4', 'C3 G3 C4 E4', 'F2 C4 F4 A4', 'D3 A3 D4 F4', 'G2 Bb3 D4 F4', 'C3 G3 Bb3 E4']; A2 = A[:6] + ['C3 G3 Bb3 E4', 'F2 A3 C4 F4']; B = ['Bb2 Bb3 D4 F4', 'F2 A3 C4 F4', 'G2 Bb3 D4 G4', 'D3 A3 D4 F4', 'Bb2 Bb3 D4 F4', 'A2 A3 C4 F4', 'G2 Bb3 D4 F4', 'C3 G3 Bb3 E4']
    a = 'A4:2 C5:1 | F5:2 D5:1 | D5:1 C5:1 Bb4:1 | G4:3 | A4:2 C5:1 | F5:1 A5:1 F5:1 | '
    s.tune('box', a + 'G5:1 F5:1 D5:1 | E5:3 | ' + a + 'G5:1 E5:1 C5:1 | F5:3 | D5:2 F5:1 | C5:2 A4:1 | Bb4:1 D5:1 G5:1 | F5:3 | D5:1 F5:1 Bb5:1 | A5:2 F5:1 | G5:1 F5:1 D5:1 | E5:2 C5:1 | ' + a + 'G5:1 E5:1 C5:1 | F5:3', 0, .72, up=12, pan=.1, wet=.55)
    for i, c in enumerate(A + A2 + B + A2):
        c, t = ch(c), i * 3; s.note('piano', c[0], t, 2.8, .4, pan=-.1, wet=.35)
        for j, k in ((1, 2), (2, 3)): s.note('piano', c[k], t + j, 1.2, .26, pan=-.2, wet=.45)
        for m in c[1:]: s.note('pad', m, t, 3, .2, wet=.6)
    return s
def nap():  # 打瞌睡:和聲慢慢飄,偶爾滴一顆拇指琴
    s = Song(60, 64, 5); C = ['D2 A3 C#4 F#4', 'D2 A3 D4 F#4', 'G2 B3 D4 F#4', 'G2 B3 D4 A4', 'B2 A3 D4 F#4', 'B2 B3 D4 F#4', 'G2 B3 D4 F#4', 'A2 A3 D4 E4'] * 2; sc = [midi(n) for n in 'A4 B4 D5 E5 F#5 A5 B5 D6'.split()]; p = 3
    for i, c in enumerate(C):
        c, t = ch(c), i * 4; pc = {m % 12 for m in c}
        for j, m in enumerate(c[1:]): s.note('pad', m, t, 4, .5, wet=.7, pan=(-.4, 0, .4)[j])
        s.note('bass', c[0] + 12, t, 3.4, .3, wet=.15); s.note('rhodes', c[2], t + .05, 3, .28, pan=-.3, wet=.5); s.note('rhodes', c[3], t + .1, 3, .28, pan=.3, wet=.5)
        for q in ((0, 1.5, 3), (1, 2, 2.5), (0, 1, 2.5), (.5, 2))[i % 4]:
            o = [k for k in range(len(sc)) if 0 < abs(k - p) <= 2 and (sc[k] % 12 in pc or q % 1) and not any(sc[k] - m in (1, 13) for m in c)]; p = int(s.rg.choice(o)); s.note('kalimba', sc[p], t + q, 1, .5, pan=float(s.rg.uniform(-.5, .5)), wet=.7)
    return s
SONGS = dict(sun=sun, rain=rain, yarn=yarn, moon=moon, nap=nap)
if __name__ == '__main__':
    for k in sys.argv[1:] or SONGS:
        s = SONGS[k](); L = s.done(k, 3.4 if k in ('nap', 'rain', 'moon') else 1.8); bad = []
        mel = [q for q in s.log if q[3] != 'bass' and q[2] >= 69]; low = [q for q in s.log if q[2] < 69]
        for b, d, m, i in mel:  # 檢查刺耳的半音撞音(同時響、差 1 或 13 個半音)
            for b2, d2, m2, i2 in low:
                if min(b + d, b2 + d2) - max(b, b2) > .45 and abs(m - m2) in (1, 13): bad.append((round(b, 1), m, m2))
        print(k, 'loop', round(L, 4), '撞音', bad)
