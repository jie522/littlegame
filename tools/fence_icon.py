# 圍籬笆卡片圖示:草地漸層底 + 木頭圍籬圈 + 圈裡的小羊和數字,貼到 assets/game_icons.webp 的第 19 格(第 3 欄、第 5 列)
# 用法:python3 tools/fence_icon.py <assets 資料夾> [粗體字型檔] [彩色 emoji 字型檔]
import sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

A = sys.argv[1]
FONT = sys.argv[2] if len(sys.argv) > 2 else '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
EMOJI = sys.argv[3] if len(sys.argv) > 3 else '/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf'
IW, IH, S = 336, 240, 3
w, h = IW * S, IH * S
g = np.zeros((h, w, 3), float)
top, bot = np.array([232, 248, 190]), np.array([140, 200, 90])
for y in range(h):
    g[y, :] = top + (bot - top) * (y / h)
yy, xx = np.mgrid[0:h, 0:w]
glow = np.clip(1 - np.hypot((xx - w / 2) / (w * 0.55), (yy - h * 0.42) / (h * 0.7)), 0, 1)[..., None]
g = g * (1 - glow * 0.6) + np.array([252, 255, 235]) * glow * 0.6
bg = Image.fromarray(g.clip(0, 255).astype('uint8')).convert('RGBA')
d = ImageDraw.Draw(bg)
def star(cx, cy, r, col):
    d.polygon([(cx, cy - r), (cx + r * .3, cy - r * .3), (cx + r, cy), (cx + r * .3, cy + r * .3), (cx, cy + r), (cx - r * .3, cy + r * .3), (cx - r, cy), (cx - r * .3, cy - r * .3)], fill=col)
for (cx, cy, r, col) in [(.09, .2, 18, '#ffffffee'), (.92, .26, 22, '#fff6b0ff'), (.88, .84, 13, '#ffffffcc'), (.1, .82, 15, '#ffffffcc')]:
    star(cx * w, cy * h, r * S, col)
# 4 x 3 格的棋盤,圍籬走一個 L 形的圈
CS, X0, Y0 = 52 * S, (IW // 2 - 104) * S, (IH // 2 - 78) * S
P = lambda c, r: (X0 + c * CS, Y0 + r * CS)
loop = [(0, 0), (2, 0), (2, 1), (4, 1), (4, 3), (1, 3), (1, 2), (0, 2)]
d.polygon([P(*q) for q in loop], fill=(176, 226, 122, 255))
edges = set()
for i, a in enumerate(loop):
    b = loop[(i + 1) % len(loop)]
    steps = max(abs(a[0] - b[0]), abs(a[1] - b[1]))
    for k in range(steps):
        p = (a[0] + (b[0] - a[0]) // steps * k, a[1] + (b[1] - a[1]) // steps * k)
        q = (p[0] + (b[0] - a[0]) // steps, p[1] + (b[1] - a[1]) // steps)
        edges.add(frozenset([p, q]))
for r in range(4):
    for c in range(5):
        x, y = P(c, r)
        d.ellipse([x - 3 * S, y - 3 * S, x + 3 * S, y + 3 * S], fill=(110, 80, 45, 130))
shadow = Image.new('RGBA', bg.size, (0, 0, 0, 0))
sd = ImageDraw.Draw(shadow)
for e in edges:
    a, b = [P(*q) for q in e]
    sd.line([(a[0], a[1] + 5 * S), (b[0], b[1] + 5 * S)], fill=(60, 40, 10, 120), width=int(13 * S))
bg.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(4 * S)))
d = ImageDraw.Draw(bg)
for e in edges:
    a, b = [P(*q) for q in e]
    d.line([a, b], fill=(110, 67, 32, 255), width=int(13 * S))
    d.ellipse([a[0] - 6.5 * S, a[1] - 6.5 * S, a[0] + 6.5 * S, a[1] + 6.5 * S], fill=(110, 67, 32, 255))
    d.ellipse([b[0] - 6.5 * S, b[1] - 6.5 * S, b[0] + 6.5 * S, b[1] + 6.5 * S], fill=(110, 67, 32, 255))
for e in edges:
    a, b = [P(*q) for q in e]
    d.line([(a[0], a[1] - 2 * S), (b[0], b[1] - 2 * S)], fill=(222, 164, 92, 255), width=int(5 * S))
for r in range(4):
    for c in range(5):
        x, y = P(c, r)
        d.ellipse([x - 5 * S, y - 5 * S, x + 5 * S, y + 5 * S], fill=(74, 47, 23, 255))
        d.ellipse([x - 2.2 * S, y - 3 * S, x + 1 * S, y - 0.4 * S], fill=(160, 120, 80, 255))
# 數字:每格四條邊中有線的邊數(只標幾格)
def cnt(r, c):
    es = [((c, r), (c + 1, r)), ((c, r + 1), (c + 1, r + 1)), ((c, r), (c, r + 1)), ((c + 1, r), (c + 1, r + 1))]
    return sum(frozenset(e) in edges for e in es)
font = ImageFont.truetype(FONT, int(30 * S))
for (r, c) in [(0, 0), (0, 1), (1, 2), (2, 1), (2, 3), (1, 0)]:
    n = cnt(r, c)
    x, y = P(c + .5, r + .5)
    d.text((x, y), str(n), font=font, fill=(255, 255, 255, 255), anchor='mm', stroke_width=int(3.5 * S), stroke_fill=(255, 255, 255, 255))
    d.text((x, y), str(n), font=font, fill=(86, 52, 22, 255), anchor='mm')
# 小羊
try:
    ef = ImageFont.truetype(EMOJI, 109)
    em = Image.new('RGBA', (140, 140), (0, 0, 0, 0))
    ImageDraw.Draw(em).text((70, 70), '🐑', font=ef, embedded_color=True, anchor='mm')
    em = em.crop(em.getbbox()).resize((int(50 * S), int(50 * S)), Image.LANCZOS)
    x, y = P(3.5, 1.5)
    bg.alpha_composite(em, (int(x - em.width / 2), int(y - em.height / 2)))
except Exception as ex:
    print('沒有 emoji 字型,小羊跳過', ex)
icon = bg.resize((IW, IH), Image.LANCZOS).convert('RGB')
sheet = Image.open(os.path.join(A, 'game_icons.webp')).convert('RGB')
sheet.paste(icon, (2 * IW, 4 * IH))
sheet.save(os.path.join(A, 'game_icons.webp'), quality=92, method=6)
print('ok')
