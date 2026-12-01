# 紙牌接龍卡片圖示:綠色牌桌漸層底 + 一排紅黑交錯往下接的撲克牌(K Q J),貼到 assets/game_icons.webp 的第 20 格(第 4 欄、第 5 列)
# 用法:python3 tools/solitaire_icon.py <assets 資料夾> [粗體字型檔]
import sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

A = sys.argv[1]
FONT = sys.argv[2] if len(sys.argv) > 2 else '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
IW, IH, S = 336, 240, 3
w, h = IW * S, IH * S
g = np.zeros((h, w, 3), float)
top, bot = np.array([150, 214, 170]), np.array([54, 150, 98])
for y in range(h):
    g[y, :] = top + (bot - top) * (y / h)
yy, xx = np.mgrid[0:h, 0:w]
glow = np.clip(1 - np.hypot((xx - w / 2) / (w * 0.55), (yy - h * 0.42) / (h * 0.7)), 0, 1)[..., None]
g = g * (1 - glow * 0.65) + np.array([236, 255, 240]) * glow * 0.65
bg = Image.fromarray(g.clip(0, 255).astype('uint8')).convert('RGBA')
d = ImageDraw.Draw(bg)


def star(cx, cy, r, col):
    d.polygon([(cx, cy - r), (cx + r * .3, cy - r * .3), (cx + r, cy), (cx + r * .3, cy + r * .3), (cx, cy + r), (cx - r * .3, cy + r * .3), (cx - r, cy), (cx - r * .3, cy - r * .3)], fill=col)


for (cx, cy, r, col) in [(.09, .2, 18, '#ffffffee'), (.92, .26, 22, '#fff6b0ff'), (.88, .84, 13, '#ffffffcc'), (.1, .82, 15, '#ffffffcc')]:
    star(cx * w, cy * h, r * S, col)

CW, CH = 84 * S, 118 * S
bold = ImageFont.truetype(FONT, int(30 * S))
big = ImageFont.truetype(FONT, int(54 * S))


def suit(dr, x, y, s, size, col):  # 用字型畫花色符號
    f = ImageFont.truetype(FONT, int(size))
    dr.text((x, y), s, font=f, fill=col, anchor='mm')


def card(label, sym, red, angle, cx, cy):
    c = Image.new('RGBA', (CW + 20 * S, CH + 20 * S), (0, 0, 0, 0))
    dc = ImageDraw.Draw(c)
    x0, y0 = 10 * S, 10 * S
    dc.rounded_rectangle([x0, y0, x0 + CW, y0 + CH], radius=9 * S, fill=(252, 250, 244, 255), outline=(60, 60, 70, 255), width=int(1.6 * S))
    col = (200, 24, 46, 255) if red else (28, 32, 44, 255)
    dc.text((x0 + 16 * S, y0 + 20 * S), label, font=bold, fill=col, anchor='mm')
    suit(dc, x0 + 16 * S, y0 + 46 * S, sym, 24 * S, col)
    suit(dc, x0 + CW / 2 + 6 * S, y0 + CH / 2 + 8 * S, sym, 58 * S, col)
    c = c.rotate(angle, expand=True, resample=Image.BICUBIC)
    sh = Image.new('RGBA', bg.size, (0, 0, 0, 0))
    sh.paste((10, 40, 20, 130), (int(cx * S - c.width / 2 + 3 * S), int(cy * S - c.height / 2 + 7 * S)), c.split()[3])
    return c, sh.filter(ImageFilter.GaussianBlur(5 * S)), (int(cx * S - c.width / 2), int(cy * S - c.height / 2))


# 往下接:紅 K → 黑 Q → 紅 J(從左到右疊開),後面再放一張蓋著的牌背
back = Image.new('RGBA', (CW + 20 * S, CH + 20 * S), (0, 0, 0, 0))
db = ImageDraw.Draw(back)
db.rounded_rectangle([10 * S, 10 * S, 10 * S + CW, 10 * S + CH], radius=9 * S, fill=(176, 28, 52, 255), outline=(250, 250, 250, 255), width=int(3 * S))
db.rounded_rectangle([20 * S, 20 * S, 10 * S + CW - 10 * S, 10 * S + CH - 10 * S], radius=5 * S, outline=(255, 214, 120, 255), width=int(1.6 * S))
back = back.rotate(-14, expand=True, resample=Image.BICUBIC)
sh = Image.new('RGBA', bg.size, (0, 0, 0, 0))
pos = (int(86 * S - back.width / 2), int(108 * S - back.height / 2))
sh.paste((10, 40, 20, 130), (pos[0] + 3 * S, pos[1] + 7 * S), back.split()[3])
bg.alpha_composite(sh.filter(ImageFilter.GaussianBlur(5 * S)))
bg.alpha_composite(back, pos)
for label, sym, red, ang, cx, cy in [('K', '♥', True, -8, 128, 112), ('Q', '♠', False, 2, 178, 112), ('J', '♦', True, 11, 228, 112)]:
    c, sh, pos = card(label, sym, red, ang, cx, cy)
    bg.alpha_composite(sh)
    bg.alpha_composite(c, pos)
icon = bg.resize((IW, IH), Image.LANCZOS).convert('RGB')
sheet = Image.open(os.path.join(A, 'game_icons.webp')).convert('RGB')
sheet.paste(icon, (3 * IW, 4 * IH))
sheet.save(os.path.join(A, 'game_icons.webp'), quality=92, method=6)
print('ok')
