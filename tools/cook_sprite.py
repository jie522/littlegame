# 胡亂食堂的人物圖:把「4 欄 x 3 列、純綠或純洋紅背景」的動作圖去背、對齊,做成 assets/cook/s_<角色>.webp,另外切出立繪 c_(站)和 v_(開心)
# 用法:python3 tools/cook_sprite.py <圖> <角色 id> ;做好以後把 id 加進 cook.js 的 CHEFS
#   欄:站、走 1、走 2、伸手;列:正面、側面(朝右)、背面。每格 320 x 384(左右留給尾巴),腳底在 y=372,頭的中心在 x=160
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

CW, CH, FOOT = 320, 384, 372
src, cid = sys.argv[1:3]
a = np.asarray(Image.open(src).convert('RGB')).astype(float) / 255
r, g, b = a[..., 0], a[..., 1], a[..., 2]
if g[5, 5] > r[5, 5]:  # 綠背景
    m = np.maximum(r, b); al = 1 - np.clip((g - m - .05) / .6, 0, 1); rgb = np.dstack([r, np.minimum(g, m + .02), b])
else:  # 洋紅背景(身上有綠色的角色)
    k = np.clip(np.minimum(r, b) - g, 0, 1); al = 1 - np.clip((k - .12) / .6, 0, 1); al = np.where(nd.binary_dilation(k > .75, iterations=9), al, 1); e = np.maximum(np.minimum(r, b) - g - .3, 0); rgb = np.dstack([r - e, g, b - e])
al[al < .15] = 0; al[al > .93] = 1
solid = nd.binary_erosion(al >= 1, iterations=2)  # 邊緣的顏色用裡面最近的點,才不會有綠邊或黑邊
i = nd.distance_transform_edt(~solid, return_distances=False, return_indices=True)
rgb = np.where(solid[..., None], rgb, rgb[i[0], i[1]])
L, n = nd.label(al > .1)
sz = nd.sum(np.ones_like(al), L, range(1, n + 1))
big = [k + 1 for k in np.argsort(sz)[-12:]]
assert len(big) == 12 and sz[big[0] - 1] > sz[big[-1] - 1] * .4, '應該要剛好有 12 個分開的人物'
H, W = al.shape
sl = nd.find_objects(L)
cells = {}
for k in big:
    y, x = sl[k - 1]
    cells[(int((y.start + y.stop) / 2 / H * 3), int((x.start + x.stop) / 2 / W * 4))] = (k, y, x)
assert len(cells) == 12, '12 個人物沒有排成 4 x 3'
s = 356 / np.median([y.stop - y.start for _, y, _ in cells.values()])
out = Image.new('RGBA', (CW * 4, CH * 3))
for (row, col), (k, y, x) in cells.items():
    M = nd.binary_dilation(L[y, x] == k, iterations=2) * al[y, x]
    h = M.shape[0]
    head = M[int(h * .3):int(h * .6)]  # 用頭來對齊左右,走路時身體才不會跳
    cx = (head * np.arange(M.shape[1])).sum() / head.sum()
    im = Image.fromarray((np.dstack([rgb[y, x], M]) * 255).round().astype('uint8'), 'RGBA')
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    ox, oy = round(CW / 2 - cx * s), FOOT - im.height
    assert oy >= 0, '人物太高'
    if ox < 0 or ox + im.width > CW: print('注意:', cid, '第', row + 1, '列第', col + 1, '格太寬,超出', max(-ox, ox + im.width - CW), 'px')
    c = Image.new('RGBA', (CW, CH)); c.paste(im, (ox, oy)); out.paste(c, (col * CW, row * CH))
out.save(f'assets/cook/s_{cid}.webp', quality=90, method=6, exact=True)
print(cid, out.size, round(s, 3))
for n, col in (('c', 0), ('v', 3)): out.crop((col * CW + 40, 0, col * CW + 280, CH)).save(f'assets/cook/{n}_{cid}.webp', quality=88, method=6)
