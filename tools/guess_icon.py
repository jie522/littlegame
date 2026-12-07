# 猜數字卡片圖示:藍色漸層底 + 三顆 Blender 鍵帽(1、2、3)+ 綠、黃燈號;
# 圖示素材 assets/game_icons.webp 從 4 x 5 加高成 4 x 6,貼在第 21 格(第 1 欄、第 6 列)
# 用法:python3 tools/guess_icon.py <assets 資料夾>(要先有 assets/guess_keys.webp、guess_pegs.webp)
import sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

A = sys.argv[1]
IW, IH, S = 336, 240, 3
w, h = IW * S, IH * S
g = np.zeros((h, w, 3), float)
top, bot = np.array([178, 202, 255]), np.array([82, 120, 226])
for y in range(h):
    g[y, :] = top + (bot - top) * (y / h)
yy, xx = np.mgrid[0:h, 0:w]
glow = np.clip(1 - np.hypot((xx - w / 2) / (w * 0.55), (yy - h * 0.42) / (h * 0.7)), 0, 1)[..., None]
g = g * (1 - glow * 0.6) + np.array([240, 246, 255]) * glow * 0.6
bg = Image.fromarray(g.clip(0, 255).astype('uint8')).convert('RGBA')
d = ImageDraw.Draw(bg)
for (cx, cy, r, col) in [(.08, .2, 18, '#ffffffee'), (.92, .22, 22, '#fff6b0ff'), (.9, .84, 13, '#ffffffcc'), (.1, .82, 15, '#ffffffcc')]:
    cx, cy, r = cx * w, cy * h, r * S
    d.polygon([(cx, cy - r), (cx + r * .3, cy - r * .3), (cx + r, cy), (cx + r * .3, cy + r * .3), (cx, cy + r), (cx - r * .3, cy + r * .3), (cx - r, cy), (cx - r * .3, cy - r * .3)], fill=col)
keys = Image.open(os.path.join(A, 'guess_keys.webp')).convert('RGBA')
kw, kh = keys.width // 6, keys.height // 2
pegs = Image.open(os.path.join(A, 'guess_pegs.webp')).convert('RGBA')
pw, ph = pegs.width // 3, pegs.height


def put(img, size, ang, cx, cy):
    t = img.resize((int(size * S), int(size * S * img.height / img.width)), Image.LANCZOS).rotate(ang, expand=True, resample=Image.BICUBIC)
    sh = Image.new('RGBA', bg.size, (0, 0, 0, 0))
    sh.paste((20, 30, 80, 120), (int(cx * S - t.width / 2 + 3 * S), int(cy * S - t.height / 2 + 7 * S)), t.split()[3])
    bg.alpha_composite(sh.filter(ImageFilter.GaussianBlur(5 * S)))
    bg.alpha_composite(t, (int(cx * S - t.width / 2), int(cy * S - t.height / 2)))


for dgt, ang, cx in [(1, 9, 86), (2, 0, 168), (3, -9, 250)]:
    put(keys.crop((dgt % 6 * kw, dgt // 6 * kh, (dgt % 6 + 1) * kw, (dgt // 6 + 1) * kh)), 86, ang, cx, 104)
for i, x in enumerate([128, 168, 208]):
    put(pegs.crop(((0 if i < 2 else 1) * pw, 0, ((0 if i < 2 else 1) + 1) * pw, ph)), 34, 0, x, 192)
icon = bg.resize((IW, IH), Image.LANCZOS).convert('RGB')
old = Image.open(os.path.join(A, 'game_icons.webp')).convert('RGB')
sheet = Image.new('RGB', (IW * 4, max(old.height, IH * 6)), (255, 255, 255))
sheet.paste(old, (0, 0))
sheet.paste(icon, (0, 5 * IH))
sheet.save(os.path.join(A, 'game_icons.webp'), quality=92, method=6)
print('ok', sheet.size)
