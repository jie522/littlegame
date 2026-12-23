# 轟炸超人的素材:把 AI 畫的四張原圖(道具 4x2 綠底、草地、方塊和炸彈 3x2 綠底、火焰黑底)去背裁切,輸出 assets/bomb_*.webp
# 用法:python3 tools/bomb_stitch.py <道具.jpg> <草地.jpg> <方塊.jpg> <火焰.jpg> <assets 資料夾>
#   bomb_sprites.webp 3x2 格(160 x 240,寬 1 格、高 1.5 格):石牆、外圍城牆、木箱 / 炸彈、紅炸彈、木箱碎片
#   bomb_items.webp   4x2 格(160 x 160):七種道具(順序同 BOMB_ITEMS)、去掉底座的幽靈
#   bomb_flame.webp   上面 320 x 320 爆炸中心;下面兩條 160 高的火柱:中段(6 格,左右接得起來,多 1 格重複)、尾端(1 格,往右變尖)
#   bomb_floor.webp   草地(15 x 11 格,有很淡的格子)
import sys, os
import numpy as np
from collections import deque
from PIL import Image

ITEMS, FLOOR, BLOCKS, FIRE, A = sys.argv[1:6]
U = 160
save = lambda im, n, q=90: im.save(os.path.join(A, n), quality=q, method=6)


def key(p):  # 綠幕去背,順便去掉邊緣的綠色反光
    c = np.array(Image.open(p).convert('RGB')).astype(float)
    m = np.maximum(c[..., 0], c[..., 2]); k = c[..., 1] - m
    al = 1 - np.clip((k - 25) / 110, 0, 1)
    c[..., 1] = np.minimum(c[..., 1], m + 4)
    return Image.fromarray(np.dstack([c, al * 255]).clip(0, 255).astype('uint8'), 'RGBA')


def cells(im, nx, ny, even=True):  # even=False:道具沒有排在等分的格子裡,改用中間的空白來切
    al = np.array(im)[..., 3] > 150

    def runs(v, n, size):
        if even: return [(round(i * size / n), round((i + 1) * size / n)) for i in range(n)]
        e = np.flatnonzero(np.diff(np.concatenate([[0], (v > 20).astype(int), [0]]))); r = [(x, y) for x, y in zip(e[::2], e[1::2]) if y - x > 40]
        assert len(r) == n, r; return r
    for y0, y1 in runs(al.sum(1), ny, im.height):
        for x0, x1 in runs(al[y0:y1].sum(0), nx, im.width):
            m = al[y0:y1, x0:x1]; xs, ys = np.where(m.sum(0) > 6)[0], np.where(m.sum(1) > 6)[0]
            yield im.crop((x0 + xs[0], y0 + ys[0], x0 + xs[-1] + 1, y0 + ys[-1] + 1))


# ---- 方塊、炸彈
sheet = Image.new('RGBA', (U * 3, U * 6 // 2))
for i, t in enumerate(cells(key(BLOCKS), 3, 2)):
    print('block', i, t.size)
    w = [160, 160, 156, 124, 124, 156][i]
    h = round(t.height * w / t.width)
    t = t.resize((w, h), Image.LANCZOS)
    sheet.paste(t, (i % 3 * U + (U - w) // 2, i // 3 * 240 + 240 - h - (0 if i < 3 else 28 if i < 5 else 14)))
save(sheet, 'bomb_sprites.webp', 92)

# ---- 道具
sheet = Image.new('RGBA', (U * 4, U * 2))
for i, t in enumerate(cells(key(ITEMS), 4, 2, False)):
    if i == 7:  # 幽靈:從底座內側開始,把粉紅色倒掉
        a = np.array(t); h, w = a.shape[:2]; f = a[..., :3].astype(int)
        pink = (f[..., 0] - f[..., 1] > 45) & (f[..., 0] > 190)
        seen = np.zeros((h, w), bool); q = deque([(h // 8, w // 2)]); seen[h // 8, w // 2] = True
        while q:
            y, x = q.popleft()
            for yy, xx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                if 0 <= yy < h and 0 <= xx < w and not seen[yy, xx] and pink[yy, xx]: seen[yy, xx] = True; q.append((yy, xx))
        keep = ~seen; lab = np.zeros((h, w), bool); q = deque([(h // 2, w // 2)]); lab[h // 2, w // 2] = True
        while q:
            y, x = q.popleft()
            for yy, xx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                if 0 <= yy < h and 0 <= xx < w and not lab[yy, xx] and keep[yy, xx]: lab[yy, xx] = True; q.append((yy, xx))
        a[..., 3] = lab * 255; t = Image.fromarray(a, 'RGBA'); t = t.crop(t.getbbox()); print('ghost', t.size)
    s = 152 / max(t.size); t = t.resize((round(t.width * s), round(t.height * s)), Image.LANCZOS)
    sheet.paste(t, (i % 4 * U + (U - t.width) // 2, i // 4 * U + (U - t.height) // 2))
save(sheet, 'bomb_items.webp', 92)

# ---- 火焰:黑底換成透明(亮度當透明度)
c = np.array(Image.open(FIRE).convert('RGB')).astype(float) / 255
al = np.clip((c.max(2) - .05) / .8, 0, 1)
rgb = c / np.maximum(c.max(2, keepdims=True), .05)
rgb = np.where(al[..., None] > .98, c, rgb)
f = np.dstack([rgb, al])
N = f.shape[0]; k = N / 1932
toimg = lambda a: Image.fromarray((a * 255).clip(0, 255).astype('uint8'), 'RGBA')


def scale(a, size):  # 先乘透明度再縮,邊緣才不會變髒
    p = np.dstack([a[..., :3] * a[..., 3:], a[..., 3]])
    p = np.dstack([np.array(Image.fromarray(p[..., i].astype('float32')).resize(size, Image.LANCZOS)) for i in range(4)]).clip(0, 1)
    p[..., :3] /= np.maximum(p[..., 3:], 1e-3); return p.clip(0, 1)


R = 500 * k; cx, cy = 967 * k, 693 * k
star = scale(f[int(cy - R):int(cy + R), int(cx - R):int(cx + R)], (U * 2, U * 2))
yy, xx = np.mgrid[0:U * 2, 0:U * 2]; d = np.hypot(xx - U + .5, yy - U + .5) / U
star[..., 3] *= np.clip((1 - d) / .12, 0, 1)
hh = 185 * k; y0 = 1573 * k; L = U * 6; fade = 64
beam = scale(f[int(y0 - hh):int(y0 + hh), :], (L + fade, U))
g = np.minimum(np.arange(U), np.arange(U)[::-1])[:, None] / 10; beam[..., 3] *= np.clip(g, 0, 1)
t = np.linspace(0, 1, fade)[None, :, None]; loop = beam[:, :L].copy()
loop[:, :fade] = beam[:, :fade] * t + beam[:, L:] * (1 - t)  # 頭尾疊在一起,循環時看不出接縫
mid = np.concatenate([loop, loop[:, :U]], 1)
tail = np.zeros((U, U, 4)); src = loop[:, U * 2:U * 3]
for x in range(U):  # 往右越來越細
    s = max(.02, (1 - ((x + 1) / U) ** 2.2) ** .75); r = ((np.arange(U) - U / 2) / s + U / 2)
    ok = (r >= 0) & (r <= U - 1); i0 = r.clip(0, U - 1).astype(int); tail[:, x] = src[i0, x] * ok[:, None]
out = np.zeros((U * 4, U * 7, 4)); out[:U * 2, :U * 2] = star; out[U * 2:U * 3] = mid; out[U * 3:, :U] = tail
save(toimg(out), 'bomb_flame.webp', 88)

# ---- 草地
im = Image.open(FLOOR).convert('RGB'); h = round(im.width * 11 / 15); im = im.crop((0, (im.height - h) // 2, im.width, (im.height - h) // 2 + h)).resize((1800, 1320), Image.LANCZOS)
a = np.array(im).astype(float); yy, xx = np.mgrid[0:1320, 0:1800]
a *= np.where((yy // 120 + xx // 120) % 2, .955, 1.0)[..., None]
save(Image.fromarray(a.clip(0, 255).astype('uint8')), 'bomb_floor.webp', 86)
