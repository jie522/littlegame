# 小朋友下樓梯的素材:把 AI 畫的三張原圖(平台 2x4 洋紅底、天花板尖刺和特效 洋紅底、直式豎井)去背裁切,輸出 assets/shaft_*.webp
# 用法:python3 tools/shaft_stitch.py <平台.jpg> <尖刺特效.jpg> <豎井.jpg> <assets 資料夾>
#   shaft_plats.webp 2x4 格(每格 320 x 150 = 64 x 30 單位,平台表面在第 7 單位):草皮、尖刺/輸送帶、水晶/彈簧、壓扁的彈簧/木板、斷掉的木板
#   shaft_spikes.webp 天花板尖刺(122 單位寬,左右鏡射接起來剛好一整排);shaft_fx.webp 愛心、星星、撞擊、煙;shaft_bg.webp 上下可以重複接的豎井
#   同時更新卡片圖示(assets/game_icons.webp 第 6 格)
import sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

PLATS, FX, WALL, A = sys.argv[1:5]
save = lambda im, n, q=90: im.save(os.path.join(A, n), quality=q, method=6)


def unkey(p, keep=None):  # 洋紅幕去背,順便把混進邊緣的洋紅色扣掉;keep(x0,y0,x1,y1):這個範圍裡的東西本身帶紫色,輪廓以內不去背
    im = Image.open(p).convert('RGB'); c = np.array(im).astype(float)
    k = np.clip((np.minimum(c[..., 0], c[..., 2]) - c[..., 1] - 12) / 225, 0, 1)
    if keep:
        x0, y0, x1, y1 = keep
        m = Image.fromarray((k[y0:y1, x0:x1] > .42).astype('uint8') * 255).copy(); ImageDraw.floodfill(m, (0, 0), 128)  # 128 = 從外面連進來的底色
        inside = Image.fromarray((np.array(m) != 128).astype('uint8') * 255).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1))
        k[y0:y1, x0:x1] = 1 - np.array(inside) / 255.
        a = np.dstack([c, (1 - k) * 255]); b = 1 - k
        rgb = np.where((b > .02)[..., None], (c - k[..., None] * [255, 0, 255]) / np.maximum(b, .02)[..., None], 0)
        a[..., :3] = rgb; a[y0:y1, x0:x1, :3] = c[y0:y1, x0:x1]
    else:
        b = 1 - k; a = np.dstack([np.where((b > .02)[..., None], (c - k[..., None] * [255, 0, 255]) / np.maximum(b, .02)[..., None], 0), b * 255])
    a[a[..., 3] < 14] = 0
    return a.clip(0, 255).astype('uint8')


def box(a, x0, y0, x1, y1):  # 範圍裡實際有東西的部分
    on = a[y0:y1, x0:x1, 3] > 60; ys = np.where(on.sum(1) > 3)[0]; xs = np.where(on.sum(0) > 3)[0]
    return x0 + xs[0], y0 + ys[0], x0 + xs[-1] + 1, y0 + ys[-1] + 1


K, CW, CH, TOP = 5, 64, 30, 7
a = unkey(PLATS, (1000, 600, 2000, 960)); H = a.shape[0]; f = H / 1932
surf = [226, 240, 668, 668, 1090, 1138, 1588, 1588]  # 原圖裡「平台表面」的高度(以 1932 為準)
split = [0, 520, 960, 1470, 1932]
sheet = Image.new('RGBA', (CW * K * 2, CH * K * 4)); P = []
for i in range(8):
    r, q = i // 2, i % 2
    x0, y0, x1, y1 = box(a, q * H // 2, round(split[r] * f), (q + 1) * H // 2, round(split[r + 1] * f))
    im = Image.fromarray(a[y0:y1, x0:x1], 'RGBA'); P.append(im)
    if i == 2: im = Image.merge('RGBA', [c.point(lambda v: min(255, round(v * 1.4 + 8))) for c in im.split()[:3]] + [im.split()[3]])  # 輸送帶太暗,在深色牆壁前面看不清楚
    sx = 62 * K / im.width; sy = sx * .86  # 稍微壓扁,不要擋到下面的人
    t = im.resize((62 * K, round(im.height * sy)), Image.LANCZOS)
    y = round(TOP * K - (surf[i] * f - y0) * sy); print(i, im.size, '上', y / K, '下', (y + t.height) / K)
    sheet.paste(t, (q * CW * K + K, r * CH * K + y))
save(sheet, 'shaft_plats.webp', 92)

a = unkey(FX); f = a.shape[0] / 1932
x0, y0, x1, y1 = box(a, 0, 0, a.shape[1], round(900 * f))
sp = Image.fromarray(a[y0:y1, round(110 * f):round(1823 * f)], 'RGBA'); sp = sp.resize((122 * K, round(sp.height * 122 * K / sp.width)), Image.LANCZOS)
save(sp, 'shaft_spikes.webp', 92); print('spikes', sp.width / K, sp.height / K)
fx = Image.new('RGBA', (640, 160)); q = a.shape[1] / 4; F = []
for i in range(4):
    x0, y0, x1, y1 = box(a, round(max(0, (i * 448 + 85) * f)), round(1100 * f), round((i * 448 + 85 + 442) * f), round(1700 * f)); im = Image.fromarray(a[y0:y1, x0:x1], 'RGBA'); F.append(im)
    im.thumbnail((156, 156), Image.LANCZOS); fx.paste(im, (i * 160 + (160 - im.width) // 2, (160 - im.height) // 2))
save(fx, 'shaft_fx.webp', 92)

W, OV = 900, 150  # 背景:最下面 OV 像素慢慢變成最上面的樣子,就能一直往下接
b0 = Image.open(WALL).convert('RGB'); b = np.array(b0.resize((W, round(b0.height * W / b0.width)), Image.LANCZOS)).astype(float)
t = np.linspace(0, 1, OV)[:, None, None]; t = t * t * (3 - 2 * t)
bg = np.concatenate([b[-OV:] * (1 - t) + b[:OV] * t, b[OV:-OV]])
bg = (bg * 1.32 + 6).clip(0, 255)  # 原圖偏暗,提亮一點,灰色的平台才看得清楚
bg = bg.astype('uint8')
save(Image.fromarray(bg), 'shaft_bg.webp', 84); print('bg', bg.shape)

# ---- 卡片圖示
IW, IH, S = 336, 240, 3
ic = Image.fromarray(bg).resize((IW * S, round(bg.shape[0] * IW * S / W)), Image.LANCZOS).crop((0, 560, IW * S, 560 + IH * S))
ic = ic.point(lambda v: min(255, round(v * 1.15 + 6))).convert('RGBA')


def icon(im, w, x, y, ang=0):  # (x, y) 是中心
    t = im.resize((round(w * S), round(w * S * im.height / im.width)), Image.LANCZOS)
    if ang: t = t.rotate(ang, expand=True, resample=Image.BICUBIC)
    px, py = round(x * S - t.width / 2), round(y * S - t.height / 2)
    sh = Image.new('RGBA', ic.size); sh.paste((8, 8, 30, 130), (px + S, py + 4 * S), t.split()[3]); ic.alpha_composite(sh.filter(ImageFilter.GaussianBlur(4 * S)))
    l = Image.new('RGBA', ic.size); l.paste(t, (px, py)); ic.alpha_composite(l)


icon(sp, 348, 168, 14); icon(P[4], 138, 92, 204); icon(P[0], 150, 232, 150)
icon(Image.open(os.path.join(A, 'chars', 'walk_bunny_l.png')).convert('RGBA'), 84, 222, 92)
p = os.path.join(A, 'game_icons.webp'); g = Image.open(p).convert('RGB'); g.paste(ic.resize((IW, IH), Image.LANCZOS).convert('RGB'), (IW, IH)); g.save(p, quality=93, method=6)
