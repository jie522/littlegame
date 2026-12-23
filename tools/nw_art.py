# 燈塔守夜人的素材:把 AI 產的三張洋紅底原圖(霧獸 4 x 2、燈塔、塔 5 x 1)去背、對位、壓縮
# 用法:python3 tools/nw_art.py <霧獸> <燈塔> <塔> <assets 資料夾>
#   nw_foes.webp   4 x 2 格,每格 200(面向右,外面有一圈淡淡的光,夜裡才看得清楚);順序同 nightwatch.js 的 NW_FOES
#   nw_towers.webp 5 格,每格 152 x 240,石頭底座的中心在 (76, 190);順序同 NW_TOWERS
#   nw_house.webp  燈塔;nw_icon.webp 闖關模式選單的圖示
import sys, os
import numpy as np
from PIL import Image, ImageFilter, ImageDraw
from scipy import ndimage as ndi
FOES, HOUSE, TOWERS, OUT = sys.argv[1:5]


def key(im):
    """洋紅去背:裡面不透明,邊緣照「混到多少洋紅」算透明度再把洋紅扣掉;半透明的煙也留著,只去掉它的洋紅色"""
    a = np.asarray(im.convert('RGB')).astype(float)
    m = np.minimum(a[..., 0], a[..., 2]) - a[..., 1]
    core = ndi.binary_erosion(m < 85, iterations=1)
    lab, n = ndi.label(core); size = ndi.sum(core, lab, range(1, n + 1)); core = np.isin(lab, np.flatnonzero(size > 60) + 1)
    d, (iy, ix) = ndi.distance_transform_edt(~core, return_indices=True)
    mi, near = m[iy, ix], a[iy, ix]
    al = np.clip(1 - (m - mi) / (255 - mi), 0, 1); al[core] = 1
    al *= np.clip((14 - d) / 8, 0, 1)  # 離本體太遠的光暈不要
    al[al < 0.12] = 0
    k = np.maximum(al, 0.05)[..., None]
    col = np.clip((a - (1 - al[..., None]) * np.array([255, 0, 255])) / k, 0, 255)
    w = np.clip((al[..., None] - 0.45) / 0.4, 0, 1); col = col * w + near * (1 - w); col[core] = a[core]
    ex = np.maximum(0, np.minimum(col[..., 0], col[..., 2]) - col[..., 1] - 42)  # 煙和光暈裡剩下的洋紅:壓成淡藍紫
    col[..., 0] -= ex; col[..., 2] -= ex * 0.35; col[..., 1] = np.minimum(255, col[..., 1] + ex * 0.25)
    return Image.fromarray(np.dstack([col, al * 255]).round().astype('uint8'), 'RGBA')


shrink = lambda im, size: im.convert('RGBa').resize(size, Image.LANCZOS).convert('RGBA')
save = lambda im, n: im.save(os.path.join(OUT, n), quality=92, method=6)

f = key(Image.open(FOES)); u = f.width / 2000; foes = Image.new('RGBA', (800, 400), (0, 0, 0, 0))
for i in range(8):
    x, y = i % 4 * 500 * u, i // 4 * 500 * u
    c = f.crop((round(x), round(y), round(x + 500 * u), round(y + 500 * u))); c = c.crop(c.getchannel('A').point(lambda v: 255 * (v > 40)).getbbox())
    s = 176 / max(c.size); c = shrink(c, (round(c.width * s), round(c.height * s)))
    cell = Image.new('RGBA', (200, 200), (0, 0, 0, 0)); cell.paste(c, ((200 - c.width) // 2, (200 - c.height) // 2))
    halo = cell.getchannel('A').filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(5)).point(lambda v: int(v * 0.62))
    lit = Image.new('RGBA', (200, 200), (178, 204, 255, 0)); lit.putalpha(halo); lit.alpha_composite(cell)
    foes.paste(lit, (i % 4 * 200, i // 4 * 200))
save(foes, 'nw_foes.webp')

t = key(Image.open(TOWERS)); u = t.width / 2000; tw = Image.new('RGBA', (760, 240), (0, 0, 0, 0))
for i, cx in enumerate([233, 617, 1000, 1384, 1767]):
    tw.paste(shrink(t.crop([round(v * u) for v in (cx - 190, 270, cx + 190, 870)]), (152, 240)), (i * 152, 0))
save(tw, 'nw_towers.webp')

h = key(Image.open(HOUSE)); u = h.width / 1932; h = h.crop([round(v * u) for v in (365, 150, 1565, 1800)]); h = shrink(h, (240, 330)); save(h, 'nw_house.webp')

ic = Image.new('RGBA', (276, 198)); d = ImageDraw.Draw(ic)
for y in range(198): k = y / 198; d.line([(0, y), (276, y)], fill=(int(20 + 14 * k), int(28 + 66 * k), int(78 + 50 * k), 255))
b = Image.new('RGBA', ic.size, (255, 226, 140, 0)); ImageDraw.Draw(b).polygon([(74, 52), (300, 0), (300, 128)], fill=(255, 226, 140, 150)); ic.alpha_composite(b.filter(ImageFilter.GaussianBlur(3)))
hh = shrink(h, (138, 190)); ic.alpha_composite(hh, (4, 8)); ic.alpha_composite(shrink(foes.crop((0, 0, 200, 200)), (120, 120)).transpose(Image.FLIP_LEFT_RIGHT), (152, 66)); save(ic.convert('RGB'), 'nw_icon.webp')
