# 胡亂食堂的車子、機關、材質圖
# 用法:python3 tools/cook_props.py <資料夾> ;裡面要有 cars.jpg(2 x 2)、props.jpg(3 x 2)、tiles.jpg(2 x 2),做出 assets/cook/props.webp 和 belt / lava / lake / plank.webp
import sys
import numpy as np
from PIL import Image, ImageFilter, ImageDraw
from scipy import ndimage as nd
D, OUT, N = sys.argv[1] + '/', 'assets/cook/', 384
src = open('tools/cook_items.py').read(); ns = {'np': np, 'Image': Image, 'nd': nd}; exec(src[src.index('def key'):src.index('def fit')], ns); key = ns['key']
def cells(f, c, r):
    im = Image.open(D + f).convert('RGB'); w, h = im.width // c, im.height // r; return [im.crop((i % c * w, i // c * h, i % c * w + w, i // c * h + h)) for i in range(c * r)]
def trim(im): a = np.asarray(im)[..., 3] > 60; L, n = nd.label(a); k = 1 + np.argmax(nd.sum(a, L, range(1, n + 1))); y, x = np.where(L == k); return im.crop((x.min(), y.min(), x.max() + 1, y.max() + 1))
def cell(im, w, foot=None): # 寬 w,放進 N x N;foot:底部對齊
    h = round(im.height * w / im.width); im = im.resize((round(w), h), Image.LANCZOS); o = Image.new('RGBA', (N, N)); o.paste(im, ((N - im.width) // 2, (foot - h) if foot else (N - h) // 2)); return o
def persp(im, q, n): # 梯形(左上、右上、右下、左下)拉成正方形
    M = []; B = []
    for (x, y), (u, v) in zip(((0, 0), (n, 0), (n, n), (0, n)), q): M += [[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]]; B += [u, v]
    return im.transform((n, n), Image.PERSPECTIVE, np.linalg.solve(np.array(M, float), np.array(B, float)), Image.BICUBIC)
out = []
cars = cells('cars.jpg', 2, 2); k = cars[0].width / 966
for i, (box) in enumerate([(676, 618, 818, 678), (720, 590, 778, 628), (735, 556, 795, 588), None]): # 抹掉車頭的標誌:用上下的車身顏色補
    if not box: continue
    b = [round(v * k) for v in box]; x0, y0, x1, y1 = b; a = np.asarray(cars[i]).astype(float).copy(); t = np.linspace(0, 1, y1 - y0)[:, None, None]; q = a[y0 - 3:y0].mean(0) * (1 - t) + a[y1:y1 + 3].mean(0) * t
    m = np.zeros((y1 - y0, x1 - x0)); m[4:-4, 4:-4] = 1; m = nd.gaussian_filter(m, 3)[..., None]; a[y0:y1, x0:x1] = a[y0:y1, x0:x1] * (1 - m) + q[:, x0:x1] * m; cars[i] = Image.fromarray(a.clip(0, 255).astype('uint8'))
for c in cars: # 斜斜的車身往上扳一點,在橫的馬路上才不會像在打滑
    im = trim(key(c)); s = .2; h = round(im.width * s); im = im.transform((im.width, im.height + h), Image.AFFINE, (1, 0, 0, s, 1, -h), Image.BICUBIC); out.append(cell(trim(im), 372, N - 8))
p = cells('props.jpg', 3, 2); v = trim(key(p[0])); v = v.crop((0, 0, v.width, round(v.height * .885))); v = v.resize((v.width, round(v.height * 1.22)), Image.LANCZOS)
d = trim(key(p[1])); d = d.resize((d.width, round(d.height * 1.2)), Image.LANCZOS); e = trim(key(p[2]))
out += [cell(v, 380), cell(d, 372), cell(e, 236, N - 6)]
g = trim(key(p[5])); W, H = g.size; g = persp(g, ((.075 * W, .015 * H), (.925 * W, .015 * H), (.99 * W, .945 * H), (.01 * W, .945 * H)), N); a = np.asarray(g).copy(); a[..., 3] = 255; g = Image.fromarray(a); out.append(g)
swirl = []
for q in (p[3], p[4]):
    im = trim(key(q)); r = im.resize((376, 376), Image.LANCZOS); o = Image.new('RGBA', (N, N)); o.paste(r, (4, 4)); out.append(o)
    w, h = im.size; c = im.crop((round(w * .143), round(h * .095), round(w * .857), round(h * .755))).resize((376, 376), Image.LANCZOS); m = Image.new('L', (376 * 4,) * 2); ImageDraw.Draw(m).ellipse((8, 8, 376 * 4 - 8, 376 * 4 - 8), fill=255); m = m.resize((376, 376), Image.LANCZOS); c.putalpha(m); o = Image.new('RGBA', (N, N)); o.paste(c, (4, 4)); swirl.append(o)
out += swirl
b = np.asarray(g.convert('HSV')).astype(int); m = (b[..., 1] > 110) & (b[..., 0] > 20) & (b[..., 0] < 50); b[..., 0] = np.where(m, b[..., 0] + 108, b[..., 0]); g2 = Image.fromarray(b.astype('uint8'), 'HSV').convert('RGBA'); out.append(g2) # 第二種門:藍色
A = Image.new('RGBA', (N * 5, N * 3)); assert len(out) == 13
for i, c in enumerate(out): A.paste(c, (i % 5 * N, i // 5 * N))
a = np.asarray(A).copy(); i = nd.distance_transform_edt(a[..., 3] < 1, return_distances=False, return_indices=True); a[..., :3] = a[i[0], i[1], :3]; Image.fromarray(a, 'RGBA').save(OUT + 'props.webp', quality=88, method=6, exact=True)
t = cells('tiles.jpg', 2, 2); n = t[0].width; k = n / 966
b = np.asarray(t[0].convert('L')).astype(float); x0, w = round(163 * k), round(640 * k); y0 = round(160 * k); L = min(range(round(600 * k), round(690 * k)), key=lambda L: np.abs(b[y0:y0 + 40, x0:x0 + w] - b[y0 + L:y0 + L + 40, x0:x0 + w]).mean()) # 輸送帶:上下剛好接得起來的長度
t[0].crop((x0, y0, x0 + w, y0 + L)).resize((512, 512), Image.LANCZOS).save(OUT + 'belt.webp', quality=84, method=6)
t[1].resize((512, 512), Image.LANCZOS).save(OUT + 'lava.webp', quality=84, method=6)
t[2].crop((round(n * .14),) * 2 + (round(n * .86),) * 2).resize((512, 512), Image.LANCZOS).save(OUT + 'lake.webp', quality=84, method=6)
t[3].resize((512, 512), Image.LANCZOS).save(OUT + 'plank.webp', quality=84, method=6); print(A.size, L)
