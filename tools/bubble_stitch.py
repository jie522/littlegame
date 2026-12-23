# 把 tools/bubble_scene.py 算出來的圖拼成 assets/bubble_*.webp,並做「泡泡龍對戰」的卡片圖示(貼在 assets/game_icons.webp 第 22 格)
# 用法:python3 tools/bubble_stitch.py <算圖資料夾> <assets 資料夾>
import sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

IN, A = sys.argv[1:3]
ld = lambda n: Image.open(os.path.join(IN, n + '.png')).convert('RGBA')
B = [ld('b%02d' % i) for i in range(9)]
q = B[0].width
sheet = Image.new('RGBA', (q * 3, q * 3))
for i, b in enumerate(B): sheet.paste(b, (i % 3 * q, i // 3 * q))
sheet.save(os.path.join(A, 'bubble_balls.webp'), quality=92, method=6)
for n in ('barrel', 'base', 'frame'): ld(n).save(os.path.join(A, 'bubble_%s.webp' % n), quality=90, method=6)

IW, IH, S = 336, 240, 3
w, h = IW * S, IH * S
yy, xx = np.mgrid[0:h, 0:w]
g = np.array([120, 214, 255]) + (np.array([44, 120, 236]) - np.array([120, 214, 255])) * (yy / h)[..., None]
glow = np.clip(1 - np.hypot((xx - w / 2) / (w * .55), (yy - h * .45) / (h * .7)), 0, 1)[..., None]
bg = Image.fromarray((g * (1 - glow * .6) + np.array([238, 250, 255]) * glow * .6).clip(0, 255).astype('uint8')).convert('RGBA')
d = ImageDraw.Draw(bg)
for (cx, cy, r) in [(.08, .2, 18), (.93, .6, 20), (.07, .8, 14)]:
    cx, cy, r = cx * w, cy * h, r * S
    d.polygon([(cx, cy - r), (cx + r * .3, cy - r * .3), (cx + r, cy), (cx + r * .3, cy + r * .3), (cx, cy + r), (cx - r * .3, cy + r * .3), (cx - r, cy), (cx - r * .3, cy - r * .3)], fill='#ffffffee')


def put(img, size, cx, cy, ang=0):
    t = img.resize((int(size * S), int(size * S * img.height / img.width)), Image.LANCZOS)
    if ang: t = t.rotate(ang, expand=True, resample=Image.BICUBIC)
    x, y = int(cx * S - t.width / 2), int(cy * S - t.height / 2)
    sh = Image.new('RGBA', bg.size); sh.paste((10, 30, 90, 110), (x + 2 * S, y + 6 * S), t.split()[3])
    bg.alpha_composite(sh.filter(ImageFilter.GaussianBlur(4 * S)))
    l = Image.new('RGBA', bg.size); l.paste(t, (x, y)); bg.alpha_composite(l)


D = 60
for r, row in enumerate([[3, 0, 1, 4], [5, 1, 2]]):
    for c, i in enumerate(row): put(B[i], D * 1.1, IW / 2 + (c - (len(row) - 1) / 2) * D, 42 + r * D * .87)
put(ld('barrel'), 142, 168, 214, -14); put(B[1], 60, 184, 148)
icon = bg.resize((IW, IH), Image.LANCZOS).convert('RGB')
p = os.path.join(A, 'game_icons.webp')
im = Image.open(p).convert('RGB'); im.paste(icon, (1 * IW, 5 * IH)); im.save(p, quality=93, method=6)
print('ok', im.size)
