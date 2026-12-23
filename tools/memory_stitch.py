# 萌寵翻翻樂的素材:把 AI 畫的三張原圖(卡片正反面綠底、12 隻寵物 4x3 綠底、直式背景)去背裁切,
# 輸出 assets/pet_cards.webp(5 x 3 格,每格 240 x 392:第 1 欄最上面是卡背,第 2~5 欄是 12 張正面)、assets/pet_bg.webp,並更新卡片圖示(assets/game_icons.webp 第 4 格)
# 用法:python3 tools/memory_stitch.py <卡片.jpg> <寵物.jpg> <背景.jpg> <assets 資料夾>
import sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

CARD, PETS, BG, A = sys.argv[1:5]
W, H, S = 240, 392, 3  # 一張卡的大小;先放大 S 倍畫再縮小


def key(p):  # 綠幕去背,順便去掉邊緣的綠色反光
    c = np.array(Image.open(p).convert('RGB')).astype(float)
    m = np.maximum(c[..., 0], c[..., 2]); k = c[..., 1] - m
    al = 1 - np.clip((k - 25) / 110, 0, 1)
    c[..., 1] = np.minimum(c[..., 1], m + 4)
    return Image.fromarray(np.dstack([c, al * 255]).clip(0, 255).astype('uint8'), 'RGBA')


def trim(t):
    m = np.array(t)[..., 3] > 150; xs, ys = np.where(m.sum(0) > 6)[0], np.where(m.sum(1) > 6)[0]
    return t.crop((xs[0], ys[0], xs[-1] + 1, ys[-1] + 1))


k = key(CARD); h = k.width // 2
back, front = [trim(k.crop(b)).resize((W * S, H * S), Image.LANCZOS) for b in ((0, 0, h, k.height), (h, 0, k.width, k.height))]

# ---- 12 隻寵物:每隻一個顏色的圓形徽章,身體收在圓裡面,頭和耳朵探出來
COL = ['#8fd3ff', '#ffd166', '#a6e3b8', '#7cc7f5', '#ffc2d4', '#8fdcd0', '#ff9db0', '#9fd8ff', '#ffb37a', '#ffe08a', '#b7a2f5', '#ffd7a0']
pk = key(PETS); q = pk.width / 4
cx, cy, R = W * S // 2, int(H * S * .56), int(W * S * .385)


def circle(r, fill):
    im = Image.new('RGBA', (W * S, H * S)); ImageDraw.Draw(im).ellipse((cx - r, cy - r, cx + r, cy + r), fill=fill); return im


cards = []
for i in range(12):
    t = trim(pk.crop((round(i % 4 * q), round(i // 4 * q), round((i % 4 + 1) * q), round((i // 4 + 1) * q))))
    c = front.copy()
    c.alpha_composite(circle(R + 13, '#d9963a')); c.alpha_composite(circle(R + 8, '#ffe08a')); c.alpha_composite(circle(R, COL[i]))
    glow = circle(int(R * .72), (255, 255, 255, 150)).filter(ImageFilter.GaussianBlur(40)); c.alpha_composite(glow)
    whale = i == 11
    f = min(R * 1.98 / t.width, R * 2.12 / t.height) * (.98 if whale else 1.04)
    t = t.resize((round(t.width * f), round(t.height * f)), Image.LANCZOS)
    x, y = cx - t.width // 2, (cy - t.height // 2 - 10 if whale else cy + R - t.height + 4)
    lay = Image.new('RGBA', c.size); lay.paste(t, (x, y))
    mk = Image.new('L', c.size, 0); d = ImageDraw.Draw(mk); d.rectangle((0, 0, W * S, cy + int(R * .12)), fill=255); d.ellipse((cx - R, cy - R, cx + R, cy + R), fill=255)
    if not whale: lay.putalpha(Image.fromarray((np.array(lay)[..., 3].astype(int) * np.array(mk) // 255).astype('uint8')))
    c.alpha_composite(lay); cards.append(c)

sheet = Image.new('RGBA', (W * 5, H * 3))
sheet.paste(back.resize((W, H), Image.LANCZOS), (0, 0))
for i, c in enumerate(cards): sheet.paste(c.resize((W, H), Image.LANCZOS), ((i % 4 + 1) * W, i // 4 * H))
sheet.save(os.path.join(A, 'pet_cards.webp'), quality=88, method=6)
bg = Image.open(BG).convert('RGB'); bg.resize((900, 1600), Image.LANCZOS).save(os.path.join(A, 'pet_bg.webp'), quality=82, method=6)

# ---- 卡片圖示:樂園背景前面攤開三張卡
IW, IH = 336, 240
s = IW * S / bg.width; ic = bg.resize((IW * S, round(bg.height * s)), Image.LANCZOS); y0 = round(330 * s)
ic = ic.crop((0, y0, IW * S, y0 + IH * S)).filter(ImageFilter.GaussianBlur(4)).convert('RGBA')
for im, x, y, ang in ((back, 74, 134, 13), (cards[1], 262, 134, -13), (cards[0], 168, 122, 0)):
    t = im.resize((int(122 * S), int(122 * S * H / W)), Image.LANCZOS).rotate(ang, expand=True, resample=Image.BICUBIC)
    px, py = x * S - t.width // 2, y * S - t.height // 2
    sh = Image.new('RGBA', ic.size); sh.paste((40, 50, 20, 130), (px + S, py + 5 * S), t.split()[3]); ic.alpha_composite(sh.filter(ImageFilter.GaussianBlur(5 * S)))
    l = Image.new('RGBA', ic.size); l.paste(t, (px, py)); ic.alpha_composite(l)
p = os.path.join(A, 'game_icons.webp'); g = Image.open(p).convert('RGB'); g.paste(ic.resize((IW, IH), Image.LANCZOS).convert('RGB'), (IW * 3, 0)); g.save(p, quality=93, method=6)
print('ok')
