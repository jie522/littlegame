# 忙翻天食堂的樂團:真人演奏的單音錄音 → 樂器。cook_music.py 用它來演奏
#   VCSL、VSCO-2-CE(sgossner,CC0 公眾領域)、GeneralUser GS(S. Christian Collins,可自由使用;手風琴、吉他、電鋼琴、鼓組)
#   音色資料夾放在環境變數 COOK_INST(要有 v/ = VCSL、VSCO-2-CE/、gu.sf2),算好的樂器會存在 COOK_INST/cache
import os, re, glob, random, subprocess, tempfile, numpy as np, mido
from scipy.ndimage import map_coordinates
from scipy.signal import butter, sosfilt
SR = 44100; D = os.environ.get('COOK_INST', '/tmp/claude-0/inst'); PC = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
V, W = D + '/v/', D + '/VSCO-2-CE/'; CH, ST = V + 'Chordophones/', V + 'Idiophones/Struck Idiophones/'
def read(f):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-t', '7', '-'], capture_output=True, check=True).stdout; return np.frombuffer(r, '<f4').reshape(-1, 2).copy()
def trim(z, th=.02):
    a = np.abs(z).max(1); p = a.max() or 1; i = int(np.argmax(a > p * th)); z = z[max(0, i - 90):]; k = min(90, len(z)); z[:k] *= np.linspace(0, 1, k)[:, None]; a = np.convolve(np.abs(z).max(1), np.ones(800) / 800, 'same'); e = np.nonzero(a > p * .002)[0]; return z[:e[-1] + 1 if len(e) else len(z)]
def f0(z, m):  # 檔名寫的音 m(八度不一定準)附近,真正的頻率
    x = z.mean(1); i = int(np.argmax(np.abs(x))); x = x[i:i + 32768]; x = x * np.hanning(len(x)); F = np.abs(np.fft.rfft(x, 1 << 18)); hz = SR / (1 << 18); best = (0, m, 0)
    for o in (-24, -12, 0, 12, 24):
        c = 440 * 2 ** ((m + o - 69) / 12)
        if c < 25 or c > 5000: continue
        k = np.arange(int(c * .965 / hz), int(c * 1.035 / hz)); s = np.zeros(len(k)); sub = np.zeros(len(k))
        for h, w in ((1, 1), (2, .8), (3, .6), (4, .45), (5, .3)):
            q = k * h
            if q[-1] < len(F): s += w * F[q] ** .5
        for h in (.5, 1.5, 2.5): sub += .55 * F[np.minimum((k * h).astype(int), len(F) - 1)] ** .5
        j = int(np.argmax(s - sub)); v = (s - sub)[j]
        if v > best[0]: best = (v, m + o, 12 * np.log2(k[j] * hz / c))
    return best[1], best[2]
SETS = {  # 名字: (檔案, 只要有這些字, 長音?)
  'clar_s': (W + 'Woodwinds/Clarinet/stac/*.wav', '_v2_', 0), 'clar': (W + 'Woodwinds/Clarinet/susLong/*.wav', '', 1), 'flute_s': (W + 'Woodwinds/Flute/stac/*.wav', '_v2_', 0), 'flute': (W + 'Woodwinds/Flute/susvib/*.wav', '', 1),
  'bsn_s': (W + 'Woodwinds/Bassoon/stac/*.wav', '', 0), 'bsn': (W + 'Woodwinds/Bassoon/vib/*.wav', '', 1), 'oboe_s': (W + 'Woodwinds/Oboe/Stacc/*.wav', '', 0), 'oboe': (W + 'Woodwinds/Oboe/Vib/*.wav', '', 1),
  'tpt_s': (W + 'Brass/Trumpet/stac/*.wav', '', 0), 'tpt': (W + 'Brass/Trumpet/sus/*.wav', '', 1), 'tbn_s': (W + 'Brass/Tenor Trombone/stac/*.wav', '', 0), 'tbn': (W + 'Brass/Tenor Trombone/sus/*.wav', '', 1), 'tuba_s': (W + 'Brass/Tuba/stac/*.wav', '', 0), 'tuba': (W + 'Brass/Tuba/sus/*.wav', '', 1),
  'vln_s': (W + 'Strings/Solo Violin/spic/*.wav', '_v2_', 0), 'vln': (W + 'Strings/Solo Violin/Arco Vib/*.wav', '', 1), 'pizz': (W + 'Strings/Violin Section/Pizz/*.wav', '', 0), 'vpizz': (W + 'Strings/Viola Section/pizz/*.wav', '', 0), 'cbass': (W + 'Strings/Solo Contrabass/Pizz/*.wav', '', 0),
  'str': (W + 'Strings/Violin Section/susVib/*.wav', '', 1), 'vla': (W + 'Strings/Viola Section/susvib/*.wav', '', 1), 'spic': (W + 'Strings/Violin Section/Spic/*.wav', '', 0),
  'strum': (CH + 'Composite Chordophones/Strumstick/Finger/*.wav', '', 0), 'harp': (CH + 'Composite Chordophones/Concert Harp/*.wav', '', 0), 'koto': (CH + 'Zithers/Dan Tranh/Normal/*.wav', '', 0), 'piano': (CH + 'Zithers/Upright Piano, Knight/Sustains/*.wav', '', 0),
  'hmca': (V + 'Aerophones/Free Aerophones/Harmonica-Hohner-Super64/Sustains/Normal/*.wav', '', 1), 'rec_s': (V + 'Aerophones/Edge-blown Aerophones/Baroque Soprano Recorder/Staccato/*.wav', '', 0), 'rec': (V + 'Aerophones/Edge-blown Aerophones/Baroque Soprano Recorder/Sustain/*.wav', '', 1), 'oca': (V + 'Aerophones/Edge-blown Aerophones/Ocarina, Typical/Sustains/Sus/*.wav', '', 1),
  'sax_s': (V + 'Aerophones/Reed Aerophones/Tenor Saxophone/Staccato/*.wav', '', 0), 'sax': (V + 'Aerophones/Reed Aerophones/Tenor Saxophone/Non-Vibrato/*.wav', '', 1),
  'mar': (ST + 'Marimba/*.wav', 'med', 0), 'glk': (ST + 'Glockenspiel/*.wav', '', 0), 'vib': (ST + 'Vibraphone/Soft Mallets/*.wav', '', 0), 'xyl': (ST + 'Xylophone/Medium Mallets/*.wav', '', 0), 'kal': (V + 'Idiophones/Plucked Idiophones/Kalimba, Kenya/*.wav', '', 0), 'chim': (ST + 'Hand Chimes/*.wav', '', 0), 'bal': (ST + 'Balafon/Traditional Mallet/*.wav', '', 0) }
GM = {'acc': (21, 48, 88, 1), 'gtr': (25, 40, 84, 0), 'jgtr': (26, 40, 84, 0), 'uke': (24, 48, 84, 0), 'ep': (4, 36, 90, 1), 'fbass': (33, 28, 60, 1), 'slap': (36, 28, 60, 0), 'mute': (28, 40, 84, 0), 'clav': (7, 40, 84, 0), 'pad': (89, 48, 84, 1), 'whis': (78, 60, 96, 1), 'org': (17, 40, 84, 1), 'dist': (27, 40, 84, 1), 'cel': (8, 60, 100, 0), 'mand': (25, 52, 96, 0)}
P = {  # 打擊樂器:GM 鼓的號碼 → 真的錄音
  76: ST + 'Woodblock/*.wav', 75: ST + 'Claves/*.wav', 39: ST + 'Claps/Clap_*.wav', 54: ST + 'Tambourine 1/*Hit*.wav', 70: ST + 'Shaker, Small/Mid_ShakerHighFaster*.wav', 81: ST + 'Triangles/*.wav', 56: ST + 'Cowbells/*.wav', 83: ST + 'Sleigh Bells/*.wav', 73: ST + 'Guiro/*.wav', 67: ST + 'Agogo Bells/*.wav', 78: ST + 'Slit Drum/*.wav',
  62: V + 'Membranophones/Struck Membranophones/Conga/Conga_HitN*.wav', 63: V + 'Membranophones/Struck Membranophones/Conga/Quinto_HitN*.wav', 60: V + 'Membranophones/Struck Membranophones/Bongos/*.wav', 64: ST + 'Cajon/*.wav', 80: V + 'Membranophones/Struck Membranophones/Frame Drum/*.wav', 116: V + 'Membranophones/Struck Membranophones/Bass Drum 2/bassdrum_hit_m*.wav', 117: V + 'Membranophones/Struck Membranophones/Tom 1/Stick/*.wav' }
KIT = [35, 36, 37, 38, 40, 42, 44, 46, 49, 51, 45, 47, 50, 41, 55]
def fluid(prog, notes, vel, dur, bank=0, drum=0):
    m = mido.MidiFile(ticks_per_beat=480); t = mido.MidiTrack(); m.tracks.append(t); ch = 9 if drum else 0; gap = dur + 1.2
    t.append(mido.Message('program_change', channel=ch, program=prog)); [t.append(mido.Message('control_change', channel=ch, control=c, value=0)) for c in (91, 93)]; T = lambda s: int(s * 960)
    for n in notes: t.append(mido.Message('note_on', channel=ch, note=n, velocity=vel, time=T(.1))); t.append(mido.Message('note_off', channel=ch, note=n, time=T(dur))); t.append(mido.Message('note_off', channel=ch, note=0, time=T(gap - .1 - dur)))
    with tempfile.TemporaryDirectory() as d: m.save(d + '/a.mid'); subprocess.run(['fluidsynth', '-ni', '-q', '-g', '0.6', '-R', '0', '-C', '0', '-r', str(SR), '-F', d + '/a.wav', D + '/gu.sf2', d + '/a.mid'], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); z = read_all(d + '/a.wav')
    return {n: trim(z[int(i * gap * SR):int((i + 1) * gap * SR)].copy(), .01) for i, n in enumerate(notes)}
def read_all(f): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-'], capture_output=True, check=True).stdout, '<f4').reshape(-1, 2).copy()
def level(z): # 起音 0.35 秒裡聽起來多大聲(低頻少算一點)
    x = sosfilt(butter(1, 180, 'high', fs=SR, output='sos'), z[:int(.4 * SR)].mean(1)); w = np.convolve(x ** 2, np.ones(2205) / 2205, 'valid') if len(x) > 2205 else np.array([np.mean(x ** 2)]); return float(np.sqrt(w.max())) or 1e-4
def make(name):
    if name in GM:
        pr, lo, hi, sus = GM[name]; q = fluid(pr, list(range(lo, hi + 1, 2)), 96, 2.6 if sus else 1.8); return [(n, 0., z / level(z) * .12) for n, z in q.items() if len(z) > 500], sus
    pat, must, sus = SETS[name]; fs = sorted(f for f in glob.glob(glob.escape(os.path.dirname(pat)) + '/' + os.path.basename(pat)) if must in f); out = []; rows = []
    for f in fs:
        m = re.findall(r'(?:^|[_ \-])([A-G]#?)(-?\d)(?=[_. ])', os.path.basename(f))
        if not m: continue
        n = PC[m[-1][0][0]] + ('#' in m[-1][0]) + 12 * (int(m[-1][1]) + 1); z = trim(read(f)); a, c = f0(z, n); rows.append((n, a - n, c, z))
    if not rows: raise SystemExit('沒有檔案:' + name)
    sh = max((-12, 0, 12, 24, -24), key=lambda o: sum(r[1] == o for r in rows))
    for n, o, c, z in rows: out.append((n + sh, c if o == sh and abs(c) < .5 else 0., z / level(z) * .12))
    print(name, '%d 個音 %d–%d 八度校正 %d(一致 %d%%) 音準偏差中位 %.0f 音分' % (len(out), min(r[0] for r in out), max(r[0] for r in out), sh, 100 * sum(r[1] == sh for r in rows) / len(rows), 100 * np.median([abs(r[1]) for r in out]))); return out, sus
_I = {}
def inst(name):
    if name not in _I:
        p = f'{D}/cache/{name}.npy'
        if not os.path.exists(p): os.makedirs(D + '/cache', exist_ok=True); np.save(p, np.array(make(name), dtype=object), allow_pickle=True)
        _I[name] = tuple(np.load(p, allow_pickle=True))
    return _I[name]
def drums():
    if 'dr' not in _I:
        p = D + '/cache/drums.npy'
        if not os.path.exists(p):
            os.makedirs(D + '/cache', exist_ok=True); q = {k: [z / level(z) * .12] for k, z in fluid(0, KIT, 105, 1.2, drum=1).items()}
            for k, g in P.items():
                fs = sorted(glob.glob(g.replace('[', '[[]')))[:8]; assert fs, g; q[k] = [z / level(z) * .12 for z in (trim(read(f)) for f in fs)]
            np.save(p, np.array(q, dtype=object), allow_pickle=True)
        _I['dr'] = np.load(p, allow_pickle=True).item()
    return _I['dr']
def shift(z, r): n = int(len(z) / r) - 2; x = np.arange(n) * r; return z[:n].copy() if abs(r - 1) < 1e-4 else np.stack([map_coordinates(z[:, c], [x], order=3, mode='nearest', prefilter=False) if 0 else np.interp(x, np.arange(len(z)), z[:, c]) for c in (0, 1)], 1)
def note(name, n, d, v, R):  # 一個音:短音用斷奏的錄音
    if d < .24 and name + '_s' in SETS: name += '_s'
    S, sus = inst(name); m = min(abs(s[0] - n) for s in S); c = [s for s in S if abs(s[0] - n) <= m + .1]; s = R.choice(c); z = shift(s[2], 2 ** ((n - s[0] - s[1]) / 12)); rel = .09 if sus else .16
    e = int((d + rel * 2.5) * SR); z = z[:e].copy(); a = int(d * SR)
    if a < len(z): z[a:] *= np.exp(-np.arange(len(z) - a) / SR / rel)[:, None]
    k = min(300, len(z)); z[-k:] *= np.linspace(1, 0, k)[:, None]
    if v < 88: z = sosfilt(butter(1, 2500 + 9000 * v / 88, fs=SR, output='sos'), z, axis=0) # 輕輕彈,聲音也暗一點
    return z * (v / 100) ** 1.5
def hall(sec=1.1, pre=.012, seed=3): # 小餐館的殘響:幾次早期反射 + 尾音
    r = np.random.default_rng(seed); n = int((sec + .1) * SR); t = np.arange(n) / SR; o = np.zeros((n, 2))
    for c in (0, 1):
        w = r.standard_normal(n); lo = sosfilt(butter(2, 1800, fs=SR, output='sos'), w) * np.exp(-t / (sec / 5.2)); hi = sosfilt(butter(2, [1800, 7000], 'band', fs=SR, output='sos'), w) * np.exp(-t / (sec / 9)); o[:, c] = (lo + hi) * np.clip(t / .02, 0, 1) * .5
        for g, d in ((.7, 11), (.55, 17), (.5, 23), (.4, 31), (.3, 41)): o[int((d + c * 2.3) * SR / 1000), c] += g * 6
    o = sosfilt(butter(1, 220, 'high', fs=SR, output='sos'), np.roll(o, int(pre * SR), 0), axis=0); return o / np.sqrt((o ** 2).sum(0))
