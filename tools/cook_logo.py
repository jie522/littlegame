# 遊戲標題字(純綠背景)→ assets/cook/logo.webp;用法:python3 tools/cook_logo.py <圖>
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
a = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(float) / 255; r, g, b = a[..., 0], a[..., 1], a[..., 2]
k = np.clip(g - np.maximum(r, b), 0, 1); al = 1 - np.clip((k - .06) / .8, 0, 1); al[al < .06] = 0
rgb = a.copy(); q = al[..., None].clip(.06); rgb = np.where(al[..., None] < 1, (a - np.array([.05, .97, .02]) * (1 - q)) / q, a).clip(0, 1); rgb[..., 1] = np.minimum(rgb[..., 1], np.maximum(rgb[..., 0], rgb[..., 2]) + .01)  # 扣掉背景的綠:邊緣和半透明的熱氣都乾淨
Y, X = np.mgrid[:al.shape[0], :al.shape[1]]; st = (X > .71 * al.shape[1]) & (Y < .396 * al.shape[0]); v = rgb.max(2); rgb[st] = (.9 + .1 * v[st])[:, None]  # 熱氣是白的
al *= nd.binary_opening(al > .06, iterations=1); y, x = np.where(al > .1); im = Image.fromarray((np.dstack([rgb, al]) * 255).round().astype('uint8'), 'RGBA').crop((x.min(), y.min(), x.max() + 1, y.max() + 1))
w = 960; im.resize((w, round(im.height * w / im.width)), Image.LANCZOS).save('assets/cook/logo.webp', quality=90, method=6); print(im.size)
