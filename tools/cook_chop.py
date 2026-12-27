# 胡亂食堂廚師切菜的動作:「4 欄 x 2 列(沒有背面)或 4 欄 x 3 列、純洋紅或純綠背景」→ assets/cook/k_<角色>.webp
# 用法:python3 tools/cook_chop.py <圖> <角色 id> ;做好以後把 id 加進 cook3d.js 的 CUTTER
#   欄:刀舉高、往下、切到底、抬起來;列:正面、側面(朝右)、背面。每格 416 x 384,腳底在 y=372,頭的中心在 x=208,大小跟 cook_sprite.py 做的一樣
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
CW, CH, FOOT = 416, 384, 372
src, cid = sys.argv[1:3]
a = np.asarray(Image.open(src).convert('RGB')).astype(float) / 255; r, g, b = a[..., 0], a[..., 1], a[..., 2]
k = np.clip(g - np.maximum(r, b) if g[5, 5] > r[5, 5] else np.minimum(r, b) - g, 0, 1); al = 1 - np.clip((k - .12) / .6, 0, 1); al = np.where(nd.binary_dilation(k > .75, iterations=9), al, 1); al[al < .12] = 0
solid = (al >= 1) & ~nd.binary_dilation(k > .5, iterations=3); i = nd.distance_transform_edt(~solid, return_distances=False, return_indices=True); rgb = a[i[0], i[1]]
if g[5, 5] > r[5, 5]: rgb[..., 1] = np.minimum(rgb[..., 1], np.maximum(rgb[..., 0], rgb[..., 2]) + .01)  # 去綠邊
H, W = al.shape; R = 3 if W / H < 1.6 else 2; L, n = nd.label(al > .1); sz = nd.sum(np.ones_like(al), L, range(1, n + 1)); sl = nd.find_objects(L); big = [q + 1 for q in np.argsort(sz)[-4 * R:]]
assert sz[big[0] - 1] > sz[big[-1] - 1] * .4, '應該要剛好有 4 x 列數 個分開的人物'
cells = {(int((sl[q - 1][0].start + sl[q - 1][0].stop) / 2 / H * R), int((sl[q - 1][1].start + sl[q - 1][1].stop) / 2 / W * 4)): q for q in big}; assert len(cells) == 4 * R, '人物沒有排整齊'
s = 356 / np.median([sl[q - 1][0].stop - sl[q - 1][0].start for q in big]); out = Image.new('RGBA', (CW * 4, CH * R))
for (row, col), q in cells.items():
    y, x = sl[q - 1]; M = nd.binary_dilation(L[y, x] == q, iterations=2) * al[y, x]; h = M.shape[0]; hat = M[int(h * .02):int(h * (.3 if R == 2 else .2))]; cx = (hat * np.arange(M.shape[1])).sum() / hat.sum()
    im = Image.fromarray((np.dstack([rgb[y, x], M]) * 255).round().astype('uint8'), 'RGBA'); im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS); ox = round(CW / 2 - cx * s)
    assert 0 <= ox and ox + im.width <= CW, '人物太寬'; out.paste(im, (col * CW + ox, row * CH + FOOT - im.height))
out.save(f'assets/cook/k_{cid}.webp', quality=90, method=6, exact=True); print(cid, out.size)
