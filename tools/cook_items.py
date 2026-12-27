# 忙翻天食堂的食材、料理、設備、材質、場景圖
# 用法:python3 tools/cook_items.py <放原圖的資料夾> ;檔名看下面的 SHEETS / BG,做出 assets/cook/ 的 items.webp、f*.webp(地板)、t*.webp(檯面)、b*.webp(場景)
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd

D, OUT, N, COLS = sys.argv[1] + '/', 'assets/cook/', 200, 10
SHEETS = {  # 每張 4 欄 x 3 列、純洋紅背景;名字的順序要跟 cook3d.js 的 PICS 一樣
    'food1': 'to le cu on mu me ch bu ri no fi sh', 'food2': 'po ck nd eg gr do pz sa fl st cc bo',
    'food3': 'mi te toc lec cuc onc muc mec chc fic shc poc', 'food4': 'ckc grc doc pzc sac stc ccc mecp pocf ckcf shcf ndb',
    'dish1': 'sal1 sal2 sal3 sou1 sou2 sou4 bur1 bur2 bur3 bur4 sus0 sus1', 'dish2': 'sus2 sus3 sus4 fry1 fry2 fry3 fry4 fry5 ram1 ram2 ram3 ram4',
    'dish3': 'dum1 dum2 dum3 piz1 piz2 piz3 cak1 cak2 bob1 bob2 plate dirty', 'gear': 'C P F R M O S T crate x stack dstack'}


def key(im):  # 去掉洋紅色
    a = np.asarray(im.convert('RGB')).astype(float) / 255
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    k = np.clip(np.minimum(r, b) - g, 0, 1)
    al = 1 - np.clip((k - .12) / .6, 0, 1)
    far = nd.binary_dilation(k > .75, iterations=9)  # 只動背景附近的顏色,粉紅色的食物不會被改到
    al = np.where(far, al, 1); al[al < .12] = 0
    solid = (al >= 1) & ~nd.binary_dilation(k > .5, iterations=3)
    i = nd.distance_transform_edt(~solid, return_distances=False, return_indices=True)
    return Image.fromarray((np.dstack([a[i[0], i[1]], al]) * 255).round().astype('uint8'), 'RGBA')


def fit(im):
    al = np.asarray(im)[..., 3]; L, n = nd.label(al > 40); sz = nd.sum(al > 40, L, range(1, n + 1))
    ok = np.isin(L, [i + 1 for i in range(n) if sz[i] > 60]); y, x = np.where(ok)
    im = im.crop((x.min(), y.min(), x.max() + 1, y.max() + 1)); s = 188 / max(im.size)
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    c = Image.new('RGBA', (N, N)); c.paste(im, ((N - im.width) // 2, (N - im.height) // 2)); return c


names, cells = [], []
for f, ns in SHEETS.items():
    im = key(Image.open(D + f + '.jpg')); W, H = im.size
    for i, n in enumerate(ns.split()):
        c = im.crop((i % 4 * W // 4, i // 4 * H // 3, (i % 4 + 1) * W // 4, (i // 4 + 1) * H // 3))
        names.append(n); cells.append(fit(c))
        if n == 'ri':  # 煮好的飯:用米袋裡的那一堆米
            m = Image.new('L', c.size); ImageDraw.Draw(m).ellipse([.33 * c.width, .165 * c.height, .665 * c.width, .335 * c.height], fill=255)
            q = c.copy(); q.putalpha(m.filter(ImageFilter.GaussianBlur(2))); rib = fit(q)
names.append('rib'); cells.append(rib)
rows = -(-len(cells) // COLS); A = Image.new('RGBA', (N * COLS, N * rows))
for i, c in enumerate(cells): A.paste(c, (i % COLS * N, i // COLS * N))
a = np.asarray(A).copy(); i = nd.distance_transform_edt(a[..., 3] < 1, return_distances=False, return_indices=True); a[..., :3] = a[i[0], i[1], :3]
Image.fromarray(a, 'RGBA').save(OUT + 'items.webp', quality=88, method=6, exact=True); print(len(cells), A.size, ' '.join(names))
for f, o, n in (('floor', 'f', 512), ('top', 't', 256)):
    im = Image.open(D + f + '.jpg').convert('RGB'); s = im.width // 4
    for i in range(8):
        x, y = i % 4 * s, i // 4 * s; e = s // 6 if o == 'f' and i == 4 else 2  # 冰木板的邊有白霜,切掉
        c = im.crop((x + e, y + e, x + s - e, y + s - e)).resize((n, n), Image.LANCZOS)
        if o == 't':  # 每格都重複同一張,大片的明暗要抹平,不然看起來像棋盤
            q = np.asarray(c).astype(float); c = Image.fromarray(np.clip(q - nd.gaussian_filter(q, (40, 40, 0)) + q.mean((0, 1)), 0, 255).astype('uint8'))
        c.save(f'{OUT}{o}{i + 1}.webp', quality=82, method=6)
for i in range(8): Image.open(f'{D}bg{i + 1}.jpg').convert('RGB').resize((1600, 900), Image.LANCZOS).save(f'{OUT}b{i + 1}.webp', quality=80, method=6)
