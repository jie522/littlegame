# 高樓疊疊樂的素材:把 AI 畫的四張原圖(樓層 2x4 綠底、大廳/吊架/雲 2x2 綠底、直式街景、直式高空)去背裁切,輸出 assets/tower_*.webp
# 用法:python3 tools/tower_stitch.py <樓層.jpg> <大廳.jpg> <街景.jpg> <高空.jpg> <assets 資料夾>
#   tower_floors.webp 4x3 格(每格 384 x 192 = 128 x 64 單位):0~7 樓層、8 一樓大廳、9 和 10 雲
#   tower_hook.webp   吊架(金色圓環到橫樑);tower_bg.webp 高空接街景的長條背景
#   同時更新卡片圖示(assets/game_icons.webp 第 16 格)
import sys, os
import numpy as np
from PIL import Image, ImageFilter

FLOORS, PARTS, STREET, SKY, A = sys.argv[1:6]
save = lambda im, n, q=90: im.save(os.path.join(A, n), quality=q, method=6)


def cells(p, nx, ny, solid=0):  # 綠幕去背後逐格裁下來;solid:離外框這麼多像素以內才去背(樓層裡面有綠色盆栽,不能被去掉)
    src = np.array(Image.open(p).convert('RGB')).astype(float); c = src.copy()
    m = np.maximum(c[..., 0], c[..., 2]); al = 1 - np.clip((c[..., 1] - m - 25) / 110, 0, 1)
    c[..., 1] = np.minimum(c[..., 1], m + 4)
    a = np.dstack([c, al * 255])

    def runs(v, n):
        e = np.flatnonzero(np.diff(np.concatenate([[0], (v > 12).astype(int), [0]]))); r = [(x, y) for x, y in zip(e[::2], e[1::2]) if y - x > 40]
        assert len(r) == n, r; return r
    on = al > .6; H = src.shape[0]
    rows = runs(on.sum(1), ny) if solid else [(i * H // ny, (i + 1) * H // ny) for i in range(ny)]
    for y0, y1 in rows:
        for x0, x1 in runs(on[y0:y1].sum(0), nx):
            ys = np.where(on[y0:y1, x0:x1].sum(1) > 4)[0]; t = a[y0 + ys[0]:y0 + ys[-1] + 1, x0:x1].copy()
            if solid:
                s = solid; h, w = t.shape[:2]; t[s:h - s, s:w - s] = np.dstack([src[y0 + ys[0]:y0 + ys[-1] + 1, x0:x1][s:h - s, s:w - s], np.full((h - 2 * s, w - 2 * s), 255.)])
            yield Image.fromarray(t.clip(0, 255).astype('uint8'), 'RGBA')


CW, CH, K = 384, 192, 3  # 每格大小、每單位幾個像素
fl = list(cells(FLOORS, 2, 4, 26)); hall, hook, c1, c2 = cells(PARTS, 2, 2)
print('floor', [f.size for f in fl][:3], 'hall', hall.size, 'hook', hook.size, 'cloud', c1.size, c2.size)
sheet = Image.new('RGBA', (CW * 4, CH * 3))


def put(i, im, w, h, bottom=2):
    t = im.resize((round(w * K), round(h * K)), Image.LANCZOS); sheet.paste(t, (i % 4 * CW + (CW - t.width) // 2, i // 4 * CH + CH - round(bottom * K) - t.height))


for i, f in enumerate(fl): put(i, f, 108, 61.5, 1.25)  # 比 60 單位高一點點,上下兩層的描邊會疊在一起
put(8, hall, 124, 61.5, 1.25)
for i, c in ((9, c1), (10, c2)): put(i, c, 100, 100 * c.height / c.width)
save(sheet, 'tower_floors.webp', 92)
hk = hook.resize((84 * K, round(84 * K * hook.height / hook.width)), Image.LANCZOS); save(hk, 'tower_hook.webp', 92); print('hook units', hk.width / K, hk.height / K)

# ---- 背景:高空在上、街景在下,交界處疊 200 像素慢慢變過去
W, OV = 1000, 200
st, sk = [np.array(im.resize((W, round(im.height * W / im.width)), Image.LANCZOS)).astype(float) for im in (Image.open(STREET).convert('RGB'), Image.open(SKY).convert('RGB'))]
t = np.linspace(0, 1, OV)[:, None, None]; t = t * t * (3 - 2 * t)
bg = np.concatenate([sk[:-OV], sk[-OV:] * (1 - t) + st[:OV] * t, st[OV:]]).clip(0, 255).astype('uint8')
save(Image.fromarray(bg), 'tower_bg.webp', 82); print('bg', bg.shape[1], bg.shape[0], '人行道在', bg.shape[0] - round((2000 - 1778) * W / 1125))

# ---- 卡片圖示
IW, IH, S = 336, 240, 3
b = Image.open(STREET).convert('RGB'); s = IW * S / b.width; b = b.resize((IW * S, round(b.height * s)), Image.LANCZOS); y0 = b.height - IH * S - round(60 * s)
ic = b.crop((0, y0, IW * S, y0 + IH * S)).filter(ImageFilter.GaussianBlur(3)).convert('RGBA')


def icon(im, w, x, y, ang=0):  # (x, y) 是中心
    t = im.resize((round(w * S), round(w * S * im.height / im.width)), Image.LANCZOS)
    if ang: t = t.rotate(ang, expand=True, resample=Image.BICUBIC)
    px, py = round(x * S - t.width / 2), round(y * S - t.height / 2)
    sh = Image.new('RGBA', ic.size); sh.paste((40, 40, 70, 110), (px + S, py + 4 * S), t.split()[3]); ic.alpha_composite(sh.filter(ImageFilter.GaussianBlur(4 * S)))
    l = Image.new('RGBA', ic.size); l.paste(t, (px, py)); ic.alpha_composite(l)


icon(fl[2], 132, 160, 210); icon(fl[3], 132, 168, 136)
icon(hook, 104, 183, -12, -7); icon(fl[0], 132, 176, 62, -7)
p = os.path.join(A, 'game_icons.webp'); g = Image.open(p).convert('RGB'); g.paste(ic.resize((IW, IH), Image.LANCZOS).convert('RGB'), (IW * 3, IH * 3)); g.save(p, quality=93, method=6)
