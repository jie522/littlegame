# 泡泡龍對戰的素材:把 AI 畫的三張原圖(泡泡 3x3 白底、大砲綠底、直式背景)去背裁切,加上 tools/bubble_scene.py 算的外框,
# 輸出 assets/bubble_*.webp,並做卡片圖示(貼在 assets/game_icons.webp 第 22 格)
# 用法:python3 tools/bubble_stitch.py <泡泡.jpg> <大砲.jpg> <背景.jpg> <frame.png> <assets 資料夾>
import sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

BALLS, CANNON, BG, FRAME, A = sys.argv[1:6]
Q, D = 176, 160  # 每格大小、泡泡直徑(game.js 的 spr() 用這個比例畫)

# ---- 泡泡:找出每顆球的外接框,用圓形遮罩裁下來(縮進一點點,不留白邊)
im = Image.open(BALLS).convert('RGB'); a = np.array(im).astype(int); H, W = a.shape[:2]
ink = a.min(2) < 200
B = []
for i in range(9):
    x0, y0 = i % 3 * W // 3, i // 3 * H // 3
    m = ink[y0:y0 + H // 3, x0:x0 + W // 3]
    xs, ys = np.where(m.sum(0) > 12)[0], np.where(m.sum(1) > 12)[0]
    cx, cy = x0 + (xs[0] + xs[-1] + 1) / 2, y0 + (ys[0] + ys[-1] + 1) / 2
    r = (xs[-1] - xs[0] + ys[-1] - ys[0] + 2) / 4 - 2.5
    print('ball', i, round(cx), round(cy), round(r, 1))
    n = 640; c = im.transform((n, n), Image.AFFINE, (2 * r / n, 0, cx - r, 0, 2 * r / n, cy - r), Image.BICUBIC)
    c = Image.fromarray((np.array(c).astype(float) * 1.0).clip(0, 255).astype('uint8')).convert('RGBA')
    mk = Image.new('L', (n, n)); ImageDraw.Draw(mk).ellipse((1, 1, n - 2, n - 2), fill=255); c.putalpha(mk)
    cell = Image.new('RGBA', (Q, Q)); cell.paste(c.resize((D, D), Image.LANCZOS), ((Q - D) // 2,) * 2); B.append(cell)
sheet = Image.new('RGBA', (Q * 3, Q * 3))
for i, b in enumerate(B): sheet.paste(b, (i % 3 * Q, i // 3 * Q))
sheet.save(os.path.join(A, 'bubble_balls.webp'), quality=92, method=6)

# ---- 大砲:綠幕去背(順便去掉邊緣的綠色反光)
c = np.array(Image.open(CANNON).convert('RGB')).astype(float)
k = c[..., 1] - np.maximum(c[..., 0], c[..., 2])
al = 1 - np.clip((k - 30) / 130, 0, 1)
c[..., 1] = np.minimum(c[..., 1], np.maximum(c[..., 0], c[..., 2]) + 6)
rgba = Image.fromarray(np.dstack([c, al * 255]).clip(0, 255).astype('uint8'), 'RGBA')
half = rgba.width // 2


def crop(im):
    m = np.array(im)[..., 3] > 128; xs, ys = np.where(m.sum(0) > 4)[0], np.where(m.sum(1) > 4)[0]
    return im.crop((xs[0] - 2, ys[0] - 2, xs[-1] + 3, ys[-1] + 3))


barrel, base = crop(rgba.crop((0, 0, half, rgba.height))), crop(rgba.crop((half, 0, rgba.width, rgba.height)))
print('barrel', barrel.size, 'base', base.size)
barrel = barrel.resize((round(barrel.width * 360 / barrel.height), 360), Image.LANCZOS)
sq = Image.new('RGBA', (400, 400)); sq.paste(barrel, (200 - barrel.width // 2, 20)); sq.save(os.path.join(A, 'bubble_barrel.webp'), quality=92, method=6)  # 旋轉中心在正中央
base.resize((420, round(base.height * 420 / base.width)), Image.LANCZOS).save(os.path.join(A, 'bubble_base.webp'), quality=92, method=6)

# ---- 背景、外框(外框中間挖空,露出背景;半透明的底由畫布畫)
bg = Image.open(BG).convert('RGB'); bg.resize((900, round(bg.height * 900 / bg.width)), Image.LANCZOS).save(os.path.join(A, 'bubble_bg.webp'), quality=84, method=6)
f = Image.open(FRAME).convert('RGBA'); u = f.width / 9
hole = Image.new('L', (f.width * 4, f.height * 4), 255); e = .5 * u * 4
ImageDraw.Draw(hole).rounded_rectangle((e, e, hole.width - e, hole.height - e), radius=.26 * u * 4, fill=0)
fa = np.array(f); fa[..., 3] = (fa[..., 3].astype(float) * np.array(hole.resize(f.size, Image.LANCZOS)) / 255).astype('uint8')
Image.fromarray(fa, 'RGBA').save(os.path.join(A, 'bubble_frame.webp'), quality=90, method=6)

# ---- 卡片圖示:背景取天空島那一段,疊上泡泡和大砲
IW, IH, S = 336, 240, 3
w, h = IW * S, IH * S
s = w / bg.width; card = bg.resize((w, round(bg.height * s)), Image.LANCZOS).crop((0, round(60 * s), w, round(60 * s) + h)).filter(ImageFilter.GaussianBlur(3)).convert('RGBA')


def put(img, size, cx, cy, ang=0):
    t = img.resize((int(size * S), int(size * S * img.height / img.width)), Image.LANCZOS)
    if ang: t = t.rotate(ang, expand=True, resample=Image.BICUBIC)
    x, y = int(cx * S - t.width / 2), int(cy * S - t.height / 2)
    sh = Image.new('RGBA', card.size); sh.paste((40, 20, 90, 120), (x + 2 * S, y + 5 * S), t.split()[3]); card.alpha_composite(sh.filter(ImageFilter.GaussianBlur(4 * S)))
    l = Image.new('RGBA', card.size); l.paste(t, (x, y)); card.alpha_composite(l)


d = 66
for r, row in enumerate([[3, 0, 1, 4], [5, 1, 2]]):
    for j, i in enumerate(row): put(B[i], d * 1.1, IW / 2 + (j - (len(row) - 1) / 2) * d, 40 + r * d * .87)
put(sq, 150, 168, 214, -14); put(B[1], 66, 187, 142)
p = os.path.join(A, 'game_icons.webp')
g = Image.open(p).convert('RGB'); g.paste(card.resize((IW, IH), Image.LANCZOS).convert('RGB'), (IW, 5 * IH)); g.save(p, quality=93, method=6)
print('ok', g.size)
