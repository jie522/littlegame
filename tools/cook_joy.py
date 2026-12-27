# 開心的大圖(純綠或純洋紅背景、一個人)→ assets/cook/v_<角色>.webp;用法:python3 tools/cook_joy.py <圖> <角色 id>
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
a = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(float) / 255; r, g, b = a[..., 0], a[..., 1], a[..., 2]
k = np.clip(g - np.maximum(r, b) if g[5, 5] > r[5, 5] else np.minimum(r, b) - g, 0, 1); al = 1 - np.clip((k - .12) / .6, 0, 1); al = np.where(nd.binary_dilation(k > .75, iterations=9), al, 1); al[al < .12] = 0
solid = (al >= 1) & ~nd.binary_dilation(k > .5, iterations=2); i = nd.distance_transform_edt(~solid, return_distances=False, return_indices=True); rgb = a[i[0], i[1]]
if g[5, 5] > r[5, 5]: rgb[..., 1] = np.minimum(rgb[..., 1], np.maximum(rgb[..., 0], rgb[..., 2]) + .01)  # 去綠邊
L, n = nd.label(al > .1); al *= L == 1 + np.argmax(nd.sum(al, L, range(1, n + 1))); y, x = np.where(al > .1)
im = Image.fromarray((np.dstack([rgb, al]) * 255).round().astype('uint8'), 'RGBA').crop((x.min(), y.min(), x.max() + 1, y.max() + 1)); s = min(236 / im.width, 366 / im.height); im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
o = Image.new('RGBA', (240, 384)); o.paste(im, ((240 - im.width) // 2, 374 - im.height)); o.save(f'assets/cook/v_{sys.argv[2]}.webp', quality=90, method=6)
