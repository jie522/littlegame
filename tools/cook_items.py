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

CUTS = {'cut1': 'to le cu on', 'cut2': 'mu me ch fi', 'cut3': 'po ck gr sa', 'cut4': 'st do pz cc'}  # 切到一半的食材:一欄一種,三列是切了 1/4、一半、3/4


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


def split(im):  # 砧板圖上的刀拆下來:空砧板(沿著長邊借旁邊的木紋補洞)+ 直立的刀
    k = im.width / 900; P = [(426, 234), (474, 244), (526, 298), (590, 368), (660, 430), (684, 460), (744, 514), (797, 562), (806, 592), (800, 620), (766, 632), (732, 620), (722, 588), (684, 545), (646, 500), (634, 482), (618, 476), (578, 490), (534, 442), (484, 376), (444, 310), (426, 262)]
    m = Image.new('L', im.size); ImageDraw.Draw(m).polygon([(x * k, y * k) for x, y in P], fill=255)
    a = np.asarray(im).astype(float); A = np.array([(100, 460), (540, 240), (805, 400), (360, 650)]) * k  # 左、後、右、前
    M = []; U = [(0, 0), (1, 0), (1, 1), (0, 1)]
    for (u, v), (x, y) in zip(U, A): M += [[u, v, 1, 0, 0, 0, -u * x, -v * x], [0, 0, 0, u, v, 1, -u * y, -v * y]]
    h = np.append(np.linalg.solve(np.array(M), A.reshape(-1)), 1).reshape(3, 3); hi = np.linalg.inv(h)
    big = nd.binary_dilation(np.asarray(m) > 0, iterations=round(13 * k)); y, x = np.where(big); q = hi @ np.stack([x, y, np.ones_like(x)]); q /= q[2]; q[0] -= .37; z = h @ q; z /= z[2]
    fill = np.stack([nd.map_coordinates(a[..., c], [z[1], z[0]], order=1) for c in range(4)], 1); b = a.copy(); b[y, x] = fill
    w = nd.gaussian_filter(big.astype(float), 4 * k)[..., None]; w = np.where(nd.binary_dilation(np.asarray(m) > 0, iterations=round(7 * k))[..., None], 1, np.clip(w * 1.6 - .3, 0, 1)) * big[..., None]; b = b * w + a * (1 - w)
    kn = im.copy(); kn.putalpha(Image.fromarray(np.minimum(np.asarray(im)[..., 3], np.asarray(Image.fromarray((nd.binary_erosion(np.asarray(m) > 0, iterations=round(6 * k)) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(.8)))))); kn = kn.rotate(-43.4, Image.BICUBIC, expand=True)
    return Image.fromarray(b.clip(0, 255).astype('uint8'), 'RGBA'), kn


names, cells = [], []
for f, ns in SHEETS.items():
    im = key(Image.open(D + f + '.jpg')); W, H = im.size
    for i, n in enumerate(ns.split()):
        c = im.crop((i % 4 * W // 4, i // 4 * H // 3, (i % 4 + 1) * W // 4, (i // 4 + 1) * H // 3))
        if n == 'C': c, kn = split(c); kn = fit(kn)
        names.append(n); cells.append(fit(c))
        if n == 'ri':  # 煮好的飯:用米袋裡的那一堆米
            m = Image.new('L', c.size); ImageDraw.Draw(m).ellipse([.33 * c.width, .165 * c.height, .665 * c.width, .335 * c.height], fill=255)
            q = c.copy(); q.putalpha(m.filter(ImageFilter.GaussianBlur(2))); rib = fit(q)
names += ['rib', 'kn']; cells += [rib, kn]
for f, ns in CUTS.items():
    im = key(Image.open(D + f + '.jpg')); W, H = im.size
    for r in range(3):
        for i, n in enumerate(ns.split()): names.append(n + str(r + 1)); cells.append(fit(im.crop((i * W // 4, r * H // 3, (i + 1) * W // 4, (r + 1) * H // 3))))
b = np.asarray(cells[names.index('bob1')]).astype(float); f = b[..., :3]; mx, mn = f.max(2), f.min(2)  # 草莓珍珠奶:把珍珠奶茶的茶色換成草莓粉紅
w = np.clip((mx - mn) / np.maximum(mx, 1) * 4 - .5, 0, 1) * np.clip((mx - 95) / 50, 0, 1); pk = np.stack([np.minimum(255, mx * 1.1 + 14), mx * .62 + 18, mx * .7 + 22], 2)
names.append('bob3'); cells.append(Image.fromarray(np.dstack([f + (pk - f) * w[..., None], b[..., 3]]).clip(0, 255).round().astype('uint8'), 'RGBA'))
b = np.asarray(cells[names.index('sou2')]).astype(float); w = np.clip((b[..., 0] - b[..., 2] - 18) / 40, 0, 1)[..., None]; b[..., :3] = b[..., :3] * (1 - w * (1 - np.array([.80, .66, .56])))  # 香菇湯:洋蔥湯染成咖啡色,放上香菇片
q = Image.fromarray(b.clip(0, 255).round().astype('uint8'), 'RGBA'); s = cells[names.index('muc')].resize((74, 74), Image.LANCZOS); q.alpha_composite(s, (63, 36)); names.append('sou3'); cells.append(q)
cr = np.asarray(cells[names.index('crate')]).astype(float); m = np.clip((np.minimum(cr[..., 0], cr[..., 2]) - cr[..., 1] - 4) / 22, 0, 1)[..., None]; cr[..., :3] += (np.array([74, 42, 26]) - cr[..., :3]) * m  # 木板縫裡殘留的洋紅改成深色
cr = Image.fromarray(cr.round().astype('uint8'), 'RGBA'); cells[names.index('crate')] = cr
fm = Image.new('L', (800, 800)); ImageDraw.Draw(fm).polygon([(0, 268), (45, 280), (95, 305), (300, 415), (342, 440), (385, 418), (760, 215), (800, 210), (800, 800), (0, 800)], fill=255); fm = fm.resize((N, N), Image.LANCZOS)
for n in ' '.join([SHEETS['food1'], SHEETS['food2'], 'mi te']).split():  # 裝滿食材的木箱:食材放在箱子裡面,前面的木板要蓋住它
    c = cr.copy(); f = cells[names.index(n)]; big = n in 'fl ri mi te no'.split()
    for x, y, z in ([(490, 185, 330), (330, 245, 330)] if big else [(475, 165, 270), (610, 215, 260), (300, 240, 270), (450, 280, 285)]):
        q = f.resize((z // 4, z // 4), Image.LANCZOS); c.alpha_composite(Image.merge('RGBA', [Image.new('L', q.size, 30)] * 3 + [q.getchannel('A').point(lambda v: v // 3)]), (x // 4 - z // 8, y // 4 - z // 8 + 5)); c.alpha_composite(q, (x // 4 - z // 8, y // 4 - z // 8))
    a = Image.composite(cr, c, fm); names.append('k' + n); cells.append(a)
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
