"""貓咪日常的聲音:把 CC0 的真貓錄音切段、去底噪、統一音量,再加一段算出來的呼嚕聲,接成一個 mp3。
用法:python tools/cat_voice.py 錄音資料夾 assets/cat_voice.mp3(同時印出 catlife.js 要用的時間表)
錄音是 ESC-50(github.com/karolpiczak/ESC-50)裡標示 CC0 的片段,原始出處 freesound.org:
214759 peridactyloptrix、256452 philsapphire、110010 / 110011 tuberatanka、149940 Jeanine2012、
169983 missozzy、177614 aminut、120160 Oneirophile、133047 temawas、146972 Zabuhailo"""
import json, os, subprocess, sys, tempfile
import numpy as np
from scipy import signal
from scipy.io import wavfile
SR = 44100
CLIPS = {
    'meow': [('5-214759-B-5', .10, .96), ('5-214759-B-5', 2.40, 3.18), ('5-214759-A-5', 0, .78), ('5-256452-A-5', 0, .84), ('2-110011-A-5', 0, 1.02)],
    'ask': [('4-149940-A-5', .88, 2.04), ('4-149940-A-5', 2.44, 3.32), ('4-149940-A-5', 3.52, 4.16), ('5-169983-A-5', .54, 1.30)],
    'trill': [('2-110010-A-5', 0, .56), ('5-177614-A-5', 1.74, 2.14), ('5-169983-A-5', 2.22, 2.66), ('4-149940-B-5', 3.28, 3.92)],
    'no': [('4-120160-A-5', 1.34, 2.08), ('4-133047-B-5', 2.32, 3.22), ('3-146972-A-5', .12, .80)],
}


def clean(x, a, b):
    x = signal.sosfiltfilt(signal.butter(4, 170, 'hp', fs=SR, output='sos'), x)
    F, T, Z = signal.stft(x, SR, nperseg=1024, noverlap=768); M = np.abs(Z); lv = M.sum(0)
    on = lv > lv.max() * 1e-3; q = M[:, on & (lv <= np.quantile(lv[on], .15))]  # 最安靜的地方當成底噪
    if q.shape[1] > 3:
        n = q.mean(1, keepdims=True) * 2.2; g = np.clip(1 - (n / np.maximum(M, 1e-9)) ** 2, .06, 1); Z = Z * signal.convolve2d(g, np.ones((3, 3)) / 9, mode='same', boundary='symm')
    y = signal.istft(Z, SR, nperseg=1024, noverlap=768)[1][int(a * SR):int(b * SR)].copy()
    i, o = int(.012 * SR), int(.07 * SR); y[:i] *= np.linspace(0, 1, i); y[-o:] *= np.linspace(1, 0, o) ** 2
    e = np.sqrt(np.convolve(y * y, np.ones(2205) / 2205, 'same')).max(); y *= .20 / e
    return np.tanh(y * 1.1) / 1.1


def purr(n=3, ex=1.25, ins=.95):
    """聲帶每秒開合二十幾次,每次像一個短短的「咚」,經過胸腔和喉嚨的共鳴;吐氣低一點、吸氣亮一點。頭尾相接可以一直循環。"""
    r = np.random.default_rng(5); L = int(n * (ex + ins) * SR); out = np.zeros(L); tt = np.arange(int(.11 * SR)) / SR; t = 0.
    while t < n * (ex + ins) - .02:
        k = t % (ex + ins); e = k < ex; u = k / ex if e else (k - ex) / ins; env = np.sin(np.pi * min(1, max(0, u))) ** .45 * (1 if e else .72)
        f = (25.2 if e else 27.6) * (1 + r.normal() * .025); br = 1 if e else 1.35
        p = sum(a * np.exp(-tt * d) * np.sin(6.2832 * h * br * (1 + r.normal() * .02) * tt + ph) for h, a, d, ph in ((88, .55, 38, 0), (176, .9, 52, .4), (315, .75, 75, 1.1), (540, .38, 100, 2.), (910, .15, 150, .7)))
        nz = signal.sosfilt(signal.butter(2, (260 * br, 1500 * br), 'bp', fs=SR, output='sos'), r.normal(size=len(tt))) * np.exp(-tt * 70) * .38
        i = (int(t * SR) + np.arange(len(tt))) % L; np.add.at(out, i, (p + nz) * env * (1 + r.normal() * .1)); t += 1 / f
    return out / np.abs(out).max() * .62


def main(src, dst):
    parts, tab, pos, gap = [], {}, 0, np.zeros(int(.12 * SR))
    def add(y):
        nonlocal pos
        parts.extend([gap, y]); s = pos + len(gap); pos = s + len(y); return s / SR
    for k, L in CLIPS.items():
        for f, a, b in L:
            sr, x = wavfile.read(os.path.join(src, f + '.wav')); assert sr == SR; y = clean(x.astype(float) / 32768, a, b); tab.setdefault(k, []).append([round(add(y), 3), round(len(y) / SR, 3)])
    p = purr(); m = int(.25 * SR); s = add(np.concatenate([p[-m:], p, p[:m]])); tab['purr'] = [round(s + .25, 3), round(len(p) / SR, 3)]  # 前後各多留一點,循環時不會有接縫
    with tempfile.TemporaryDirectory() as d:
        w = os.path.join(d, 'a.wav'); wavfile.write(w, SR, (np.concatenate(parts + [gap]) * 32767).astype('int16'))
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', w, '-map_metadata', '-1', '-ac', '1', '-b:a', '80k', dst], check=True)
    print(json.dumps(tab, separators=(',', ':')))


main(*sys.argv[1:3])
