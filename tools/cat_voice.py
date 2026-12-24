"""貓咪日常的聲音:把「貓咪 48 種情境聲音」(檔案標示 CC0/Public Domain,專案擁有者提供)切段、濾掉低頻雜音、統一音量,接成一個 mp3。
用法:python tools/cat_voice.py 貓咪48種情境聲音.mp3 assets/cat_voice.mp3(同時印出 catlife.js 要用的時間表)"""
import json, os, subprocess, sys, tempfile
import numpy as np
from scipy import signal
from scipy.io import wavfile
SR = 44100
# 種類: [(開始, 結束, 高通濾波 Hz, 去底噪, 音量)]
CLIPS = {
    'meow': [(0, 1.08, 330, 1, .2), (13.8, 14.9, 200, 0, .19)], 'soft': [(5.2, 6.14, 330, 1, .15)], 'up': [(9.08, 9.89, 200, 0, .17)],
    'ask': [(2.84, 4.54, 200, 0, .2), (2.84, 3.5, 200, 0, .19), (3.66, 4.54, 200, 0, .19)], 'call': [(10.56, 13.14, 200, 0, .2)],
    'kit': [(6.8, 7.51, 330, 1, .17), (7.75, 8.42, 330, 1, .17), (6.8, 8.42, 330, 1, .17)],
    'trill': [(1.75, 2.17, 180, 0, .16), (20.6, 21.22, 180, 0, .16), (21.5, 21.92, 180, 0, .16)], 'joy': [(20.6, 21.92, 180, 0, .17)], 'chat': [(22.59, 24, 180, 0, .17)],
    'knead': [(29.39, 33.2, 70, 0, .17)], 'dream': [(33.88, 37.41, 80, 0, .11)], 'yawn': [(38.07, 39.18, 120, 0, .15)],
    'huff': [(39.89, 40.48, 150, 0, .19)], 'growl': [(41.14, 42.51, 110, 0, .2)], 'hiss': [(43.2, 44.42, 250, 0, .15), (45.08, 46.17, 250, 0, .15)], 'scream': [(46.87, 47.49, 200, 0, .17)],
    'door': [(15.58, 16.51, 180, 0, .15)], 'night': [(17.17, 19.88, 200, 0, .17), (48.17, 51.3, 200, 0, .15)], 'old': [(52.06, 53.35, 200, 0, .2)], 'siam': [(54.03, 54.96, 200, 0, .21)],
    'home': [(55.71, 57.88, 330, 1, .19)], 'follow': [(58.56, 61.86, 330, 1, .17)], 'rub': [(62.53, 65.14, 110, 0, .16)], 'hugno': [(65.82, 67.76, 330, 1, .18)],
    'bath': [(68.42, 70.4, 200, 0, .18)], 'nail': [(70.98, 72.39, 200, 0, .17)], 'vet': [(73.06, 73.93, 200, 0, .17)], 'car': [(74.63, 77.2, 80, 0, .15)],
    'dawn': [(77.91, 81.3, 200, 0, .19)], 'can': [(81.55, 83.88, 330, 1, .19)], 'yum': [(84.58, 87.18, 60, 0, .15)], 'lick': [(87.87, 90.91, 300, 0, .1)],
    'playt': [(91.58, 93.68, 180, 0, .16)], 'pounce': [(94.36, 96.03, 180, 0, .16)], 'win': [(96.7, 98.42, 330, 1, .18)], 'lost': [(99.1, 102.07, 200, 0, .18)],
    'sdoor': [(102.76, 105.07, 200, 0, .15)], 'thunder': [(105.76, 108.54, 80, 0, .15)], 'guard': [(109.24, 111.31, 90, 0, .16)], 'stand': [(111.98, 116.73, 200, 0, .17)],
    'mother': [(117.47, 120.04, 330, 1, .16)], 'kitmom': [(120.73, 123.32, 330, 1, .17)], 'coo': [(124, 127.18, 60, 0, .14)], 'wake': [(127.88, 128.94, 200, 0, .17)],
}


def level(y, v):
    e = np.sqrt(np.convolve(y * y, np.ones(2205) / 2205, 'same')).max(); return np.tanh(y * v / e * 1.1) / 1.1


def clean(x, a, b, hp, nr, v):
    y = x[max(0, int(a * SR)):int(b * SR)]; y = signal.sosfiltfilt(signal.butter(4, hp, 'hp', fs=SR, output='sos'), y)
    if nr:  # 音高一直在滑的叫聲:每個頻率最安靜的時候就是底噪
        F, T, Z = signal.stft(y, SR, nperseg=1024, noverlap=768); M = np.abs(Z); lv = M.sum(0); n = np.quantile(M[:, lv > lv.max() * .05], .3, axis=1, keepdims=True) * 1.9
        g = np.clip(1 - (n / np.maximum(M, 1e-9)) ** 2, .1, 1); y = signal.istft(Z * signal.convolve2d(g, np.ones((3, 3)) / 9, mode='same', boundary='symm'), SR, nperseg=1024, noverlap=768)[1][:len(y)]
    i, o = int(.012 * SR), int(.06 * SR); y = y.copy(); y[:i] *= np.linspace(0, 1, i); y[-o:] *= np.linspace(1, 0, o) ** 2
    return level(y, v)


def purr(x, a=24.85, b=28.45, m=.45):  # 尾巴疊到開頭,可以一直循環
    y = signal.sosfiltfilt(signal.butter(4, 55, 'hp', fs=SR, output='sos'), x[int(a * SR):int(b * SR)]); m = int(m * SR); k = np.linspace(0, 1, m); L = len(y) - m
    out = y[:L].copy(); out[:m] = out[:m] * np.sqrt(k) + y[L:] * np.sqrt(1 - k); return level(out / np.sqrt((out ** 2).mean()), .2)


def main(src, dst):
    parts, tab, pos, gap = [], {}, 0, np.zeros(int(.1 * SR))
    def add(y):
        nonlocal pos
        parts.extend([gap, y]); s = pos + len(gap); pos = s + len(y); return s / SR
    with tempfile.TemporaryDirectory() as d:
        w = os.path.join(d, 'a.wav'); subprocess.run(['ffmpeg', '-v', 'error', '-i', src, '-vn', '-ac', '1', '-ar', str(SR), w], check=True); x = wavfile.read(w)[1] / 32768
        for k, L in CLIPS.items(): tab[k] = [[round(add(y), 3), round(len(y) / SR, 3)] for y in (clean(x, *c) for c in L)]
        p = purr(x); m = int(.25 * SR); s = add(np.concatenate([p[-m:], p, p[:m]])); tab['purr'] = [round(s + .25, 3), round(len(p) / SR, 3)]
        wavfile.write(w, SR, (np.concatenate(parts + [gap]) * 32767).astype('int16'))
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', w, '-map_metadata', '-1', '-ac', '1', '-b:a', '80k', dst], check=True)
    print(json.dumps(tab, separators=(',', ':')))


main(*sys.argv[1:3])
