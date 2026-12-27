# 忙翻天食堂的音效:真的錄音(都是 CC0 公眾領域)疊起來,做成兩個檔案
#   assets/cook/fx.mp3 一次性的聲音、assets/cook/lp.mp3 會循環的聲音和環境音;位置表寫到 cook_sfx.js
#   來源:npm 套件 game-sound-effects、@fastmotion/sfx、media-cut-workbench-sounds-sfx 解開後放在環境變數 COOK_SFX;小旋律用 cook_band.py 的真樂器演奏
import os, sys, json, random, subprocess, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import cook_band as B
from scipy.signal import butter, sosfilt
SR = 44100; D = os.environ.get('COOK_SFX', '/tmp/claude-0/sfx'); R = random.Random(5)
G = D + '/x_game-sound-effects-0.2.6.tgz/package/public/sounds/'; F = D + '/x_fastmotion-sfx-0.7.0.tgz/package/sounds/'; M = D + '/x_media-cut-workbench-sounds-sfx-0.1.0.tgz/package/audio/'
def path(f):
    if f[0].isdigit(): return M + f + '.wav'
    a, b = f.split('/'); a = {'f': 'freesound', 'o': 'opengameart', 'i': 'impact-sounds', 'r': 'rpg-audio', 'u': 'interface-sounds', 'c': 'casino-audio', 'x': 'sci-fi-sounds'}.get(a, a); return G + f'{a}/{b}.mp3' if os.path.exists(G + a) else F + f'{a}/{b}.flac'
_c = {}
def rd(f):
    if f not in _c: _c[f] = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', path(f), '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'], capture_output=True, check=True).stdout, '<f4').copy()
    return _c[f]
def bp(z, lo=0, hi=0):
    if lo: z = sosfilt(butter(2, lo, 'high', fs=SR, output='sos'), z)
    if hi: z = sosfilt(butter(2, hi, fs=SR, output='sos'), z)
    return z
def cut(f, a=None, d=None, rate=1, lo=0, hi=0, dec=0): # a 沒寫:自動找起音;dec:幾秒內收掉
    z = rd(f)
    if a is None: p = np.abs(z).max(); a = max(0, np.argmax(np.abs(z) > p * .06) / SR - .002)
    z = z[int(a * SR):][:int(d * SR) if d else None].copy()
    if rate != 1: z = np.interp(np.arange(0, len(z) - 1, rate), np.arange(len(z)), z)
    z = bp(z, lo, hi); n = len(z); k = min(66, n); z[:k] *= np.linspace(0, 1, k); e = min(int(.02 * SR) if not d else int(min(d * .4, .06) * SR), n); z[-e:] *= np.linspace(1, 0, e)
    if dec: z *= np.exp(-np.arange(n) / SR / dec)
    return z / (np.abs(z).max() or 1)
def lay(*ls): # [(聲音, 音量, 晚幾秒)…]
    n = max(int(q[2] * SR if len(q) > 2 else 0) + len(q[0]) for q in ls); o = np.zeros(n)
    for q in ls: a = int((q[2] if len(q) > 2 else 0) * SR); o[a:a + len(q[0])] += q[0] * q[1]
    return o
def tune(*ns, room=.18): # [(樂器, 音, 開始, 長度, 力道)…]
    n = int((max(q[2] + q[3] for q in ns) + .9) * SR); o = np.zeros((n, 2)); q0 = random.Random(3)
    for i, m, t, d, v in ns: z = B.drums()[m][0][:SR] * (v / 100) if i == 'dr' else B.note(i, m, d, v, q0); a = int(t * SR); z = z[:n - a]; o[a:a + len(z)] += z
    w = B.hall(.9); L = n + len(w); o[:] += room * np.fft.irfft(np.fft.rfft(o, L, axis=0) * np.fft.rfft(w, L, axis=0), L, axis=0)[:n]; z = o.mean(1); e = np.nonzero(np.abs(z) > np.abs(z).max() * .01)[0][-1]; z = z[:e]; z[-900:] *= np.linspace(1, 0, 900); return z
C, E_, G_, A = 72, 76, 79, 81
hits = [.803, .963, 1.122, 1.951, 2.11, 2.275, 2.599, 3.951, 4.51, 4.679]
FX = {
  # 切菜:真的刀落在砧板上(每一刀不一樣),再依食材疊上脆、肉、麵團的聲音
  'chop': [lay((cut('f/chop_food-7', h - .012, .15), 1), (cut('i/impactWood_medium_00%d' % (k % 5), d=.12, lo=250), .55, .001), (cut('i/impactPlank_medium_00%d' % (k % 5), d=.1, lo=500), .3)) for k, h in enumerate(hits)] + [lay((cut('f/chop_food-%d' % k, d=.2), 1), (cut('i/impactWood_medium_00%d' % (k - 3), d=.12, lo=250), .5, .001)) for k in (4, 5, 6)],
  'cveg': [cut('r/knifeSlice', d=.16, lo=900, dec=.07), cut('r/knifeSlice2', d=.16, lo=900, dec=.07), cut('o/leaves-3', d=.14, lo=1500, dec=.05), cut('o/leaves-1', d=.14, lo=1500, dec=.05)],
  'cmeat': [cut('o/squish-%d' % k, d=.2, hi=5200, dec=.09) for k in (1, 3, 4, 5)], 'csoft': [cut('i/impactSoft_medium_00%d' % k, d=.16, lo=140) for k in range(4)], 'chard': [cut('o/twig_snap-1', d=.12, lo=700, dec=.05), cut('o/twig_snap-2', d=.12, lo=700, dec=.05)],
  # 放下、丟到:木檯面 + 軟軟的食材
  'put': [lay((cut('i/impactPlank_medium_00%d' % k, d=.2, lo=160), .9), (cut('i/impactSoft_medium_00%d' % k, d=.2, lo=150), .8, .003), (cut('i/impactWood_light_00%d' % k, d=.12), .35)) for k in range(5)],
  'land': [lay((cut('i/impactSoft_heavy_00%d' % k, d=.3, lo=130), 1), (cut('i/impactPlank_medium_00%d' % (4 - k), d=.24, lo=180), .9), (cut('o/squish-%d' % (k + 1), d=.18, hi=5000), .28, .02), (cut('i/impactWood_light_00%d' % k, d=.12), .4, .085)) for k in range(4)],
  'pick': [lay((cut('pops/pop-small-' + p), .8), (cut('foley/foley-wood-touch', d=.12, rate=r), .35)) for p, r in (('in', 1), ('out', 1.1), ('bubble', .95))], 'crate': [lay((cut('i/impactWood_light_00%d' % k, d=.16), .8), (cut('foley/foley-wood-slide', d=.22, rate=1 + k * .08), .6), (cut('o/leaves-%d' % (1 if k % 2 else 3), .01, .2, lo=1200), .35, .03)) for k in range(4)],
  'plate': [lay((cut('i/impactPlate_light_00%d' % k, d=.35), .8), (cut('f/porcelain-1', d=.16, rate=1 + k * .05), .5, .004)) for k in range(4)], 'clink': [cut('o/dishes-%d' % k) for k in (2, 3, 4)] + [cut('f/porcelain-4')], 'cup': [cut('17%d-cup-clink' % k, d=.6) for k in (0, 1, 2)],
  # 下鍋
  'sizz': [lay((cut('f/frying_sizzle-2', a, 1.1, lo=500, dec=.38), 1), (cut('i/impactSoft_medium_00%d' % k, d=.15), .4)) for k, a in enumerate((2, 6, 10))], 'plop': [lay((cut('o/splash-4', d=.3), 1), (cut('o/bubbles-%d' % b), .6, .09)) for b in (2, 3, 5)], 'steam': [lay((cut('o/hiss-%d' % k, hi=7000), .7), (cut('i/impactWood_light_00%d' % k, d=.14), .6)) for k in (1, 2)], 'oven': [lay((cut('r/metalLatch'), .8), (cut('r/doorClose_%d' % k, d=.45), .9, .1)) for k in (1, 3)],
  'ding': [tune(('glk', 91, 0, .7, 96), ('glk', 91, .13, .9, 88), room=.1)], 'bell': [cut('o/bell-1', d=1.2) if 0 else cut('everyday-props/props-shop-bell')], 'cash': [lay((cut('102-cash-register'), .8), (cut('r/handleCoins', d=.6), .5, .12)), lay((cut('102-cash-register'), .8), (cut('r/handleCoins2', d=.6), .5, .12))], 'coins': [cut('money/money-coins-pour', d=1.1), cut('r/handleCoins')],
  'serve': [tune(('mar', 72, 0, .3, 92), ('mar', 76, .07, .3, 94), ('mar', 79, .14, .3, 98), ('mar', 84, .21, .5, 104), ('glk', 96, .21, .5, 70))], 'done': [tune(('xyl', 79, 0, .2, 84), ('xyl', 84, .075, .3, 92), room=.08)], 'order': [tune(('mar', 79, 0, .25, 92), ('mar', 84, .13, .4, 92), room=.12)], 'vip': [tune(('glk', 88, 0, .4, 80), ('glk', 91, .1, .4, 84), ('glk', 96, .2, .9, 92), ('harp', 72, .0, .9, 80), ('harp', 76, .05, .9, 80), ('harp', 79, .1, .9, 84), ('harp', 84, .15, .9, 90))],
  'late': [tune(('tbn', 58, 0, .22, 92), ('tbn', 57, .26, .22, 90), ('tbn', 56, .52, .22, 88), ('tbn', 55, .78, .6, 92))], 'warn': [cut('time/time-timer', d=.5)], 'hurry': [lay((cut('o/clock_tick-3'), 1), (cut('o/clock_tick-4'), .8, .16))], 'tick': [cut('o/clock_tick-3'), cut('o/clock_tick-4')],
  'match': [cut('f/matchstick-1', d=.95)], 'blaze': [lay((cut('x/thrusterFire_000', .2, 1.1, hi=4200, dec=.42), .9), (cut('f/matchstick-3', d=.8), .6))], 'puff': [cut('o/hiss-4', hi=6500), cut('o/hiss-3', hi=6500)],
  'fall': [cut('092-slide-whistle')], 'splash': [lay((cut('o/splash-3', d=1.5), 1), (cut('o/bubbles-2'), .3, .5)), lay((cut('o/splash-2'), 1), (cut('o/splash-4'), .7))], 'horn': [lay((cut('o/car_horn-1'), .8), (cut('f/tire_skid-1'), .7, .02))], 'bonk': [lay((cut('i/impactPunch_medium_00%d' % k, d=.3, lo=120), 1), (cut('i/impactWood_heavy_00%d' % k, d=.2, lo=200), .6)) for k in (0, 2)],
  'dash': [cut('whooshes/whoosh-fast-soft'), cut('whooshes/whoosh-fast-medium')], 'throw': [cut('swishes-and-zips/swish-soft'), cut('swishes-and-zips/swish-medium')], 'catch': [lay((cut('i/impactPunch_medium_00%d' % k, d=.16, lo=200), .7), (cut('foley/foley-fabric-touch', d=.14), .5)) for k in (1, 3)], 'warp': [cut('o/portal-2'), cut('o/portal-1')], 'lava': [lay((cut('x/thrusterFire_000', 1, .9, hi=3000, dec=.3), 1), (cut('o/hiss-2', hi=7000), .5, .05))],
  'spark': [cut('shimmers/shimmer-short-sparkle')], 'squeak': [lay((cut('o/dishes-4'), .6), (tune(('glk', 96, 0, .3, 70)), 2.2, .07))], 'wrong': [cut('048-wrong', d=.55)], 'no': [cut('i/impactSoft_medium_004', d=.14, lo=160)], 'trash': [lay((cut('r/metalPot2', d=.6), .8), (cut('i/impactTin_medium_00%d' % k), .8, .02), (cut('plastic', 0) if 0 else cut('o/plastic-1', d=.3), .4, .05)) for k in (0, 3)],
  'meow': [cut('178-cat'), cut('o/cat-1')], 'mrr': [cut('177-cat')], 'hiss': [cut('o/hiss-1', d=.45, hi=8000)], 'pop': [cut('pops/pop-medium-bubble'), cut('pops/pop-small-bubble')], 'say': [cut('pops/pop-medium-out'), cut('pops/pop-medium-in')],
  'stile': [cut('i/footstep_concrete_00%d' % k, d=.16) for k in range(5)], 'swood': [cut('i/footstep_wood_00%d' % k, d=.16) for k in range(5)], 'ssnow': [cut('i/footstep_snow_00%d' % k, d=.22) for k in range(5)], 'tap': [cut('interface/click-tap-medium')], 'claps': [cut('celebration/celebration-applause-small', d=2.6)], 'cheer': [cut('celebration/celebration-applause-big', d=3.6)], 'pops': [cut('celebration/celebration-popper')], 'gong': [cut('179-gong', d=2.2)],
  'cd': [tune(('mar', 67, 0, .3, 96), ('dr', 76, 0, .1, 80), room=.1)], 'go': [tune(('mar', 79, 0, .5, 100), *[('tpt', m, 0, .5, 92) for m in (72, 76, 79)], ('dr', 49, 0, .8, 70), ('dr', 36, 0, .2, 100))], 'star': [tune(('glk', 84, 0, .9, 96), ('chim', 72, 0, .8, 80), ('harp', 84, 0, .8, 80))], 'me': [tune(('mar', 72, 0, .2, 84), ('mar', 76, .07, .2, 88), ('mar', 79, .14, .35, 94), room=.1)], 'gift': [tune(*[('glk', m, i * .06, .5, 82 + i * 3) for i, m in enumerate((84, 88, 91, 96))], *[('harp', m, i * .06, .7, 84) for i, m in enumerate((72, 76, 79, 84))])],
  'fever': [tune(*[('xyl', m, i * .055, .2, 88) for i, m in enumerate((72, 76, 79, 84, 88, 91))], *[('tpt', m, .36, .16, 100) for m in (72, 76, 79)], *[('tpt', m, .54, .7, 104) for m in (72, 76, 79, 84)], ('tbn', 48, .36, .16, 100), ('tbn', 48, .54, .7, 100), *[('dr', 38, .36 + i * .06, .1, 60 + i * 12) for i in range(3)], ('dr', 49, .54, 1, 96), ('dr', 36, .54, .2, 110), ('dr', 54, .54, .2, 80))],
  'win': [tune(*[(i, m + o, t, d, v) for t, d, m, v in ((0, .11, 72, 92), (.14, .11, 72, 88), (.28, .11, 72, 90), (.42, .24, 77, 100), (.7, .11, 76, 92), (.84, .11, 77, 94), (.98, 1.1, 79, 106)) for i, o in (('tpt', 0), ('tpt', -5 if m == 77 else -3 if m in (76, 79) else -5), ('acc', 0))], *[('tuba', m, t, .2, 100) for m, t in ((36, 0), (41, .42), (43, .7), (36, .98))], *[('dr', 38, t, .1, 72) for t in (0, .14, .28, .42, .7, .84)], ('dr', 49, .98, 1, 96), ('dr', 36, .98, .2, 110), *[('glk', m, 1.06 + i * .07, .6, 80) for i, m in enumerate((84, 88, 91, 96))])],
  'lose': [tune(('bsn', 60, 0, .28, 88), ('bsn', 58, .34, .28, 84), ('bsn', 56, .68, .28, 82), ('bsn', 55, 1.02, .8, 84), ('vpizz', 55, 1.02, .4, 70), ('vpizz', 60, 1.02, .4, 70), ('tuba', 36, 1.6, .3, 84))] }
# ---------- 更有節奏感的一套:重要的動作一聽就知道 ----------
def bell(f0, d, v=1, hit_=.5): # 櫃台鈴、計時器的鈴:真的鈴有好幾個不成整數倍的音,高的先消失
    t = np.arange(int(d * SR)) / SR; z = sum(a * np.sin(2 * np.pi * f0 * r * t + i) * np.exp(-t / (d * k)) for i, (r, a, k) in enumerate(((1, 1, .26), (1.004, .6, .24), (2.01, .32, .12), (2.76, .5, .1), (5.4, .28, .045), (8.93, .12, .02)))); z *= np.minimum(1, t / .0008); z[-900:] *= np.linspace(1, 0, 900); c = cut('u/click_001', d=.03, lo=2500); z[:len(c)] += c * hit_; return v * z / np.abs(z).max()
def beep(f, d, soft=.004): # 圓圓的電子聲(計時器、警報),不刺耳
    t = np.arange(int(d * SR)) / SR; z = np.sin(2 * np.pi * f * t) + .28 * np.sin(4 * np.pi * f * t) + .1 * np.sin(6 * np.pi * f * t); return z / 1.3 * np.minimum(1, t / soft) * np.minimum(1, (d - t) / .012)
def thump(f1, f2, d): # 桌子的低音
    t = np.arange(int(d * SR)) / SR; f = f2 + (f1 - f2) * np.exp(-t / .012); return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / (d * .3)) * np.minimum(1, t / .001)
def seq(*ls): return lay(*ls)
_o = {k: FX[k] for k in ('chop', 'put', 'land', 'done', 'dash', 'pick')}
FX.update({
  # 切菜:刀鋒的「嚓」+ 砧板的「叩」+ 桌子的低音,短又脆;chop2 是重音
  'chop': [lay((z, .9), (cut('r/knifeSlice' + ('2' if k % 2 else ''), d=.05, lo=3200, dec=.02), .5), (thump(260, 150, .07), .45, .001)) for k, z in enumerate(_o['chop'][:8])],
  'chop2': [lay((z, 1), (cut('r/drawKnife%d' % (1 + k % 2), d=.09, lo=3600, dec=.03), .5), (cut('o/wood_chop-%d' % (k + 1), d=.14, lo=200, dec=.05), .6, .001), (thump(230, 110, .11), .7, .001)) for k, z in enumerate(_o['chop'][8:12])],
  'done': [lay((cut('r/drawKnife2', d=.28, lo=2500, dec=.1), .5), (tune(('xyl', 84, 0, .16, 90), ('xyl', 91, .07, .3, 100), room=.08), 2.2, .03))],
  'put': [lay((z, 1), (thump(210, 120, .08), .55, .001)) for z in _o['put']], 'land': [lay((z, 1), (thump(190, 85, .13), .8, .001)) for z in _o['land']],
  'pick': [lay((z, 1), (thump(420, 760, .05), .35)) for z in _o['pick']], 'dash': [lay((z, 1), (cut('i/footstep_wood_00%d' % k, d=.1, lo=300), .5), (cut('i/footstep_wood_00%d' % (k + 1), d=.1, lo=300), .35, .07)) for k, z in enumerate(_o['dash'])],
  # 出餐鈴「叮!」、煮好了「叮叮」、快燒焦「嗶嗶」
  'bell': [bell(2093, 1.3)], 'ding': [seq((bell(2637, .5), .8), (bell(3136, .9), 1, .12))], 'warn': [seq((beep(1480, .07), 1), (beep(1480, .07), 1, .12))],
  # 來單:收據機「喀喀喀」再兩個音;最後十秒:滴、答,最後三秒是長音
  'order': [lay((cut('112-receipt', .02, .36, lo=500), .8), (tune(('mar', 79, 0, .25, 96), ('mar', 84, .1, .4, 100), room=.1), 1.9, .2))], 'tick': [lay((cut('o/clock_tick-3'), 1), (beep(1046, .05), .35))], 'tock': [lay((cut('o/clock_tick-4'), 1), (beep(784, .05), .35))], 'last': [lay((beep(1318, .2), .8), (cut('o/clock_tick-3'), .8))],
  'late': [tune(('tbn', 58, 0, .2, 96), ('tbn', 55, .24, .5, 98), ('bsn', 43, .24, .5, 80))],
  # 特別規則:掉一顆心、換菜單、招牌換人、團體客進門、大胃王吃飽
  'heart': [lay((cut('o/heartbeat-1', d=.4, hi=900), 1), (tune(('mar', 72, 0, .25, 96), ('mar', 67, .16, .25, 92), ('mar', 60, .32, .5, 90)), 1.6, .1))], 'page': [lay((cut('o/page_turn-1'), 1), (cut('o/page_turn-3'), .8, .22), (tune(*[('harp', m, i * .045, .5, 84) for i, m in enumerate((72, 76, 79, 84, 88, 91))]), 1.7, .2), (bell(2093, .9), .35, .52))], 'sign': [tune(('glk', 84, 0, .3, 86), ('glk', 88, .08, .3, 90), ('glk', 91, .16, .7, 96), room=.12)],
  'group': [lay((cut('everyday-props/props-shop-bell', d=1), .9), (cut('o/crowd-1', 3, 1.5, lo=250, dec=.7), .8, .12), (cut('i/footstep_wood_001', d=.14), .5, .3), (cut('i/footstep_wood_003', d=.14), .5, .45), (cut('i/footstep_wood_002', d=.14), .4, .58))], 'full': [lay((cut('o/eat-2'), .8), (cut('f/burp-2', d=.9, hi=4500), 1, .75), (tune(('tuba', 48, 0, .2, 100), ('tuba', 43, .2, .2, 100), ('tuba', 36, .4, .5, 104)), 1.4, 1.35))],
})
VO = {'last': 1.1, 'chop2': 1.1, 'chop': .95, 'put': .9, 'land': 1, 'step': .5}
def loud(z): # 聽起來的大小:短窗、人耳比較敏感的 500–6000Hz
    x = bp(z, 400, 7000); w = np.convolve(x ** 2, np.ones(1764) / 1764, 'same'); return float(np.sqrt(w.max())) or 1e-3
def loop(f, a, d, lo=0, hi=0, x=.6, add=None): # 頭尾交叉淡接,接起來聽不出來
    z = bp(rd(f)[int(max(0, a - .1) * SR):], lo, hi)[int(min(a, .1) * SR):]; n, m = int(d * SR), int(x * SR); assert len(z) >= n + m, (f, len(z) / SR); o = z[:n].copy(); k = np.linspace(0, 1, m); o[:m] = z[:m] * np.sqrt(k) + z[n:n + m] * np.sqrt(1 - k); o /= np.sqrt((o ** 2).mean())
    for g, v in add or []: g = np.resize(g, n) if len(g) >= n else g; o += v * g[:n] / np.sqrt((g ** 2).mean())
    return o / np.sqrt((o ** 2).mean())
def sprinkle(n, cs, v, seed=1): # 隨機灑一些聲音(海鷗、碗盤),繞圈
    q = random.Random(seed); o = np.zeros(int(n * SR)); [np.add.at(o, (np.arange(len(c)) + int(t * SR)) % len(o), c * v) for c, t in ((q.choice(cs), i * n / v0 + q.random() * n / v0 * .6) for v0 in (max(2, int(n / 2.4)),) for i in range(v0))]; return o
def loops():
    L = {'siz': loop('f/frying_sizzle-2', 1, 5, 300), 'deep': loop('f/frying_sizzle-1', 2, 5, 250), 'boil': loop('o/bubbles-1', .05, 3.2, 180, 5000), 'vap': loop('o/cooking-4', 1.2, 4, 400, 6500), 'bake': loop('f/fridge-2', 2, 4, 150, 2600), 'fire': loop('o/campfire-1', 1, 7, 120), 'wash': loop('o/water_flow-3', .2, 5, 300) , 'ext': loop('o/spray-2', .3, 1, 600, 9000, .3) }
    a = np.zeros(int(2.4 * SR)); [np.add.at(a, np.arange(int(.13 * SR)) + int(t * SR), beep(f, .13)) for t, f in ((.1, 988), (.3, 1318), (.5, 988), (.7, 1318))]; L['alarm'] = a  # 著火:兩個音的警報,響一下停一下
    L['wash'] = L['wash'] + sprinkle(5, [cut('o/dishes-2'), cut('f/porcelain-1'), cut('o/dishes-3')], .9, 4)
    L['a0'] = loop('o/forest-1', 2, 11, 500); L['a1'] = loop('f/traffic-2', 1, 11, 160); L['a2'] = loop('o/ocean_wave-1', 0, 2.6, 120) if 0 else None
    w = np.zeros(int(12 * SR)); 
    for i, k in enumerate((1, 4, 3, 2)): z = bp(rd(f'o/ocean_wave-{k}'), 120); m = int(.5 * SR); z = z.copy(); z[:m] *= np.linspace(0, 1, m); z[-m:] *= np.linspace(1, 0, m); np.add.at(w, (np.arange(len(z)) + int(i * 3 * SR)) % len(w), z / np.sqrt((z ** 2).mean()))
    L['a2'] = w + .1 * bp(np.random.default_rng(1).standard_normal(len(w)), 200, 2000) + sprinkle(12, [cut('o/seagull-2'), cut('o/seagull-4'), cut('o/seagull-5')], 1.1, 6) * (np.sin(np.arange(len(w)) / len(w) * np.pi * 2) > 0)
    c = loop('o/crowd-1', .5, 12, 200); k = loop('o/crickets-2', .5, 12, 1500); L['a3'] = c + .35 * k; L['a4'] = loop('o/wind-4', .5, 13, 150); L['a5'] = loop('f/generator-1', .2, 5, 200, 3500) + sprinkle(5, [cut('r/metalClick'), cut('mechanical/mechanical-ratchet-light', d=.5)], .8, 3); L['a6'] = loop('o/campfire-1', 1, 7, 120, 3500); L['a7'] = loop('x/spaceEngineLow_000', .2, 4, 160, 2400) if 0 else loop('o/wind-4', 2, 10, 500, 1500); L['a8'] = loop('o/crowd-1', .5, 12, 200)
    return {k: v / np.sqrt((bp(v, 300, 7000) ** 2).mean()) * .11 for k, v in L.items()}
def pack(parts, f, br, wrap): # 開頭放一個「喀」的記號:每種瀏覽器解開 mp3 會差幾十毫秒,用它對齊
    pre = np.zeros(int(.25 * SR)); pre[int(.1 * SR):int(.1 * SR) + 40] = .95; out = [pre]; T = {}; t = len(pre)
    for k, z in parts:
        p = int(.09 * SR); a = np.concatenate([z[-p:], z, z[:p]]) if wrap else np.concatenate([np.zeros(p // 3), z, np.zeros(p)]); o = p if wrap else p // 3; T.setdefault(k, []).append([round((t + o) / SR - .1, 5), round(len(z) / SR, 5)]); out.append(a); t += len(a)
    x = np.concatenate(out); x = np.clip(x, -.98, .98); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', br, f], input=x.astype('<f4').tobytes(), check=True); return T, len(x) / SR
if __name__ == '__main__':
    P = []
    for k, vs in FX.items():
        for z in vs: z = z / loud(z) * .2 * VO.get(k, 1); m = np.abs(z).max(); z = np.tanh(z / .9) * .9 if m > .9 else z; P.append((k, z))
    T, a = pack(P, 'assets/cook/fx.mp3', '80k', 0); Lp = loops(); TL, b = pack([(k, np.clip(z, -.95, .95)) for k, z in Lp.items()], 'assets/cook/lp.mp3', '64k', 1)
    open('cook_sfx.js', 'w').write('/* tools/cook_sfx.py 產生的:每個聲音在 fx.mp3、lp.mp3 裡的 [開始秒數(從記號算), 長度];一個名字有好幾個錄音,輪流播 */\nexport const FXT = ' + json.dumps(T, separators=(',', ':')) + ';\nexport const LPT = ' + json.dumps({k: v[0] for k, v in TL.items()}, separators=(',', ':')) + ';\n')
    print('一次性 %d 種 %d 個 %.1f 秒;循環 %d 種 %.1f 秒' % (len(FX), len(P), a, len(Lp), b)); [print(k, '最大 %.2f 長 %.2f' % (np.abs(z).max(), len(z) / SR), end=' | ') for k, z in P[::2]]
