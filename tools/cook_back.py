# 忙翻天食堂:背對著切菜的動作。從角色圖(s_*.webp 背面那排的最後一格:背對、右手往前伸)把前臂拆下來,握著刀上下擺
# 用法:python3 tools/cook_back.py  → k_*.webp 變成 4 欄 x 3 列(多出來的第三列是背面);可以重複執行
import re, numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd
CW, CH, S = 416, 384, 3
EL = {'mai': (211, 204), 'hai': (221, 183), 'yue': (224, 196), 'leo': (219, 184), 'nana': (212, 203), 'tan': (209, 194)}  # 手肘(袖口中心)
HAND = {'mai': (233, 189), 'hai': (241, 169), 'yue': (234, 185), 'leo': (233, 173), 'nana': (237, 187), 'tan': (235, 180)}  # 手掌中心
names = re.search(r"const PICS = '([^']*)", open('cook3d.js').read())[1].split(); q = names.index('kn'); it = Image.open('assets/cook/items.webp').convert('RGBA'); kn = it.crop((q % 10 * 200, q // 10 * 200, q % 10 * 200 + 200, q // 10 * 200 + 200)); kn = kn.crop(kn.getbbox())
#   每一格:前臂轉幾度(往上是正的)、刀尖朝哪(0 = 往右,往上是正的)
POSE = [(24, 64), (10, 34), (-8, 8), (4, 22)]
def big(im): return im.resize((im.width * S, im.height * S), Image.LANCZOS)
for n, (ex, ey) in EL.items():
    s = Image.open(f'assets/cook/s_{n}.webp').convert('RGBA').crop((960, 768, 1280, 1152)); a = np.asarray(s).astype(float); hx, hy = HAND[n]; Y, X = np.mgrid[:384, :320]
    u = np.array([hx - ex, hy - ey], float); u /= np.hypot(*u); along = (X - ex) * u[0] + (Y - ey) * u[1]; side = np.abs(-(X - ex) * u[1] + (Y - ey) * u[0])
    skin = np.median(a[hy - 4:hy + 5, hx - 4:hx + 5, :3].reshape(-1, 3), 0); dc = np.abs(a[..., :3] / a[..., :3].sum(2, keepdims=True).clip(1) - skin / skin.sum()).sum(2); m = (a[..., 3] > 0) & (along > -3) & (side < (15 if n == 'nana' else 30)) & ((dc < .13) | (along > 14)) & ((X > 219) | (Y > 185) | (n != 'nana')); L, _ = nd.label(m); m = L == L[hy, hx]
    soft = nd.binary_dilation(m, iterations=1) & (along > -2); arm = a.copy(); arm[..., 3] *= m | (soft & (along > 6)); body = a.copy(); body[..., 3] *= ~(m | (soft & (along > 6)))
    arm, body = (big(Image.fromarray(z.astype('uint8'), 'RGBA')) for z in (arm, body)); dn = Image.new('RGBA', arm.size); r = 8.5 * S; sk = tuple(int(v * .93) for v in skin)
    out = Image.new('RGBA', (CW * 4, CH * 3)); old = Image.open(f'assets/cook/k_{n}.webp').convert('RGBA').crop((0, 0, CW * 4, CH * 2)); out.paste(old, (0, 0)); base = np.degrees(np.arctan2(-u[1], u[0])); R = np.hypot(hx - ex, hy - ey)
    for c, (ra, ka) in enumerate(POSE):
        f = dn.copy(); d = ImageDraw.Draw(f); d.ellipse([ex * S - r, ey * S - r, ex * S + r, ey * S + r], fill=sk + (255,)); th = np.radians(base + ra); px, py = (ex + np.cos(th) * (R + 1)) * S, (ey - np.sin(th) * (R + 1)) * S
        h = 112 * S; k = kn.resize((round(kn.width * h / kn.height), h), Image.LANCZOS); g = Image.new('RGBA', arm.size); g.paste(k, (round(px - k.width / 2), round(py - h * .84)), k); g = g.rotate(ka - 90, Image.BICUBIC, center=(px, py))  # 握在刀柄;刀在手的後面,刀柄尾端露出一點
        f = Image.alpha_composite(Image.alpha_composite(g, f), arm.rotate(ra, Image.BICUBIC, center=(ex * S, ey * S))); f = Image.alpha_composite(f, body); f = f.resize((320, 384), Image.LANCZOS); out.paste(f, (c * CW + 48, CH * 2))
    A = np.asarray(out).copy(); t, i = nd.distance_transform_edt(A[..., 3] < 1, return_indices=True); A[..., :3] = A[i[0], i[1], :3] * (t < 5)[..., None]; Image.fromarray(A, 'RGBA').save(f'assets/cook/k_{n}.webp', quality=90, method=6, exact=True); print(n, out.size)
