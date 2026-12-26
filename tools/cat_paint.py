# 貓咪日常的手繪材質和窗景
# 用法:python tools/cat_paint.py 材質圖.png 秋景.png 冬景.png 輸出資料夾(要 numpy、scipy、opencv、pillow)
# cat_paint.webp:紅=木紋(四片木板)、綠=灰泥牆、藍=麻布,都是「比平均亮多少」(0.5 是一樣亮),可以無縫重複
import sys, numpy as np, cv2
from PIL import Image
T, FA, WI, OUT = sys.argv[1:5]; t = np.asarray(Image.open(T).convert('RGB').resize((2000, 2000))).astype('f4') / 255; N = 1024
def hp(g, s): return g / cv2.GaussianBlur(g, (0, 0), s, borderType=cv2.BORDER_REFLECT)
def seam(a, k=160):  # 邊緣和「搬半張」的自己交叉淡化
    h, w = a.shape; b = np.roll(a, (h // 2, w // 2), (0, 1)); r = lambda n: np.clip(np.minimum(np.arange(n), n - 1 - np.arange(n)) / k, 0, 1); m = np.minimum(r(h)[:, None], r(w)[None]); m = m * m * (3 - 2 * m); return a * m + b * (1 - m)
g = t.mean(2); q = np.float32([[584, 276], [798, 280], [566, 985], [232, 985]]) # 一片木板的四個角(左上、右上、右下、左下)
M = cv2.getPerspectiveTransform(q, np.float32([[0, 0], [0, 255], [1023, 255], [1023, 0]])); st = cv2.warpPerspective(g, M, (1024, 256), flags=cv2.INTER_CUBIC); st = hp(st, 60)
def lng(a, k=200): # 只有長邊要接起來
    b = np.roll(a[:, ::-1], 512, 1); x = np.clip(np.minimum(np.arange(1024), 1023 - np.arange(1024)) / k, 0, 1); x = x * x * (3 - 2 * x); return a * x + b * (1 - x)
wood = np.vstack([lng(np.roll(s, o, 1)) for s, o in [(st, 0), (st[::-1], 333), (st[:, ::-1], 180), (st[::-1, ::-1], 610)]])
wall = seam(hp(cv2.resize(g[60:940, 1060:1940], (N, N)), 90)); lin = seam(hp(cv2.resize(g[1040:1960, 40:960], (N, N)), 90)); wv = seam(hp(cv2.resize(g[1040:1960, 1040:1960], (N, N)), 90))
o = np.dstack([wood, 1 + (wall - 1) * 2.2, lin]) * .5; Image.fromarray((o.clip(0, 1) * 255).round().astype('u1')).save(OUT + '/cat_paint.webp', quality=88)
for f, n in ((FA, 'cat_view2'), (WI, 'cat_view3')): Image.open(f).convert('RGB').resize((1440, 810), Image.LANCZOS).save(f'{OUT}/{n}.webp', quality=82)
# cat_soft.webp:遊戲實際用的乾淨版,把上面的筆觸磨平,只留一點木紋(不要手繪感)
b = o.clip(0, 1) - .5; w = lambda x, sx, sy: cv2.GaussianBlur(np.pad(x, 64, mode='wrap'), (0, 0), sigmaX=sx, sigmaY=sy)[64:-64, 64:-64]
R = np.vstack([cv2.GaussianBlur(np.pad(s, ((8, 8), (64, 64)), mode='wrap'), (0, 0), sigmaX=9, sigmaY=1.6)[8:-8, 64:-64] for s in np.split(b[..., 0], 4)]) * .62
Image.fromarray(((np.dstack([R, w(b[..., 1], 22, 22) * .45, w(b[..., 2], 3, 3) * .16]) + .5).clip(0, 1) * 255).round().astype('u1')).save(OUT + '/cat_soft.webp', quality=90)
