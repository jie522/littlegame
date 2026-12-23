# 星軌郵差的素材:把 AI 產的三張原圖(洋紅底紙飛機、洋紅底 4 x 2 星球、直式夜空)去背、對位、壓縮
# 用法:python3 tools/star_art.py <紙飛機> <星球> <夜空> <assets 資料夾>
#   star_planets.webp 4 x 2 格,每格 256,星球本體半徑 84;star_plane.webp 機頭朝右;star_bg.webp 上下可以無縫接起來
import sys, os
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
PLANE, PLANETS, BG, OUT = sys.argv[1:5]


def key(im):
    """洋紅去背:裡面不透明,只有邊緣幾個像素照「混到多少洋紅」算透明度,再把洋紅從顏色裡扣掉(紫色、粉紅色的星球才不會被吃掉)"""
    a = np.asarray(im.convert('RGB')).astype(float)
    m = np.minimum(a[..., 0], a[..., 2]) - a[..., 1]
    core = ndi.binary_erosion(m < 100, iterations=2)
    lab, n = ndi.label(core)
    size = ndi.sum(core, lab, range(1, n + 1)); core = np.isin(lab, [i + 1 for i, s in enumerate(size) if s > 40])
    d, (iy, ix) = ndi.distance_transform_edt(~core, return_indices=True)
    mi, near = m[iy, ix], a[iy, ix]
    al = np.clip(1 - (m - mi) / (255 - mi), 0, 1); al[core] = 1; al[d > 6] = 0
    k = np.maximum(al, 0.05)[..., None]
    col = np.clip((a - (1 - al[..., None]) * np.array([255, 0, 255])) / k, 0, 255)
    w = np.clip((al[..., None] - 0.35) / 0.4, 0, 1); col = col * w + near * (1 - w)  # 很透明的地方直接用旁邊實心處的顏色
    col[core] = a[core]
    return Image.fromarray(np.dstack([col, al * 255]).round().astype('uint8'), 'RGBA')


def shrink(im, size):  # 先乘透明度再縮,邊緣才不會有雜色
    return im.convert('RGBa').resize(size, Image.LANCZOS).convert('RGBA')


p = key(Image.open(PLANETS)); cw = p.width / 4; u = cw / 500
GEO = [(250, 250, 180), (250, 250, 180), (250, 250, 180), (250, 250, 150), (251, 258, 166), (250, 250, 182), (250, 250, 180), (250, 250, 180)]  # 每顆在 500 x 500 格子裡的中心和半徑
sheet = Image.new('RGBA', (1024, 512), (0, 0, 0, 0))
for i, (cx, cy, r) in enumerate(GEO):
    h = 128 * r / 84 * u; x, y = (i % 4) * cw + cx * u, (i // 4) * cw + cy * u
    cell = Image.new('RGBA', (int(cw), int(cw)), (0, 0, 0, 0)); cell.paste(p.crop((int(i % 4 * cw), int(i // 4 * cw), int(i % 4 * cw) + int(cw), int(i // 4 * cw) + int(cw))))
    ox, oy = cx * u - h, cy * u - h
    c = Image.new('RGBA', (round(2 * h),) * 2, (0, 0, 0, 0)); c.paste(cell, (-round(ox), -round(oy)))
    sheet.paste(shrink(c, (256, 256)), (i % 4 * 256, i // 4 * 256))
sheet.save(os.path.join(OUT, 'star_planets.webp'), quality=92, method=6)

q = key(Image.open(PLANE)); q = q.crop(q.getchannel('A').point(lambda v: 255 * (v > 20)).getbbox())
q = shrink(q, (220, round(220 * q.height / q.width))); q.save(os.path.join(OUT, 'star_plane.webp'), quality=94, method=6); print('plane', q.size)

b = np.asarray(Image.open(BG).convert('RGB')).astype(float); H = len(b); ov = int(H * 0.2)
t = np.linspace(0, 1, ov); t = (t * t * (3 - 2 * t))[:, None, None]
o = b[:H - ov].copy(); o[:ov] = b[H - ov:] * (1 - t) + b[:ov] * t  # 尾巴疊到開頭慢慢淡過去,上下就接得起來
g = Image.fromarray(o.round().astype('uint8')); g = g.resize((900, round(900 * g.height / g.width)), Image.LANCZOS)
g.save(os.path.join(OUT, 'star_bg.webp'), quality=84, method=6); print('bg', g.size)
