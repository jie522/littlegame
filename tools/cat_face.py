# 貓咪日常的表情:從 3×3 的表情圖把五官(眼睛、眉毛、鼻子、嘴)取下來,底下的花紋和腮紅不要 → 透明底的 assets/cat_face.webp
# 用法:python tools/cat_face.py 表情圖.jpg cat_face.webp(要 numpy、scipy、opencv、pillow)。九格的臉位置、大小要一樣;取中位數當「沒有五官的臉」,再比哪裡不同
import sys, numpy as np, cv2
from PIL import Image
from scipy import ndimage as nd
SRC, OUT = sys.argv[1:3]; im = np.asarray(Image.open(SRC).convert('RGB').resize((2000, 2000))).astype('f4') / 255
CX, NY, DX, DY = 373, 435, 626.5, 613.5; X0, X1, Y0, Y1 = -192, 192, -160, 170  # 第一格的中心(鼻子)、間距、每格取多大
g = im.mean(2); ref = None; cells = []
for r in range(3):
    for c in range(3):
        cx, cy = CX + DX * c, NY + DY * r; b = [int(round(cy + Y0)) - 12, int(round(cy + Y1)) + 12, int(round(cx + X0)) - 12, int(round(cx + X1)) + 12]; q = im[b[0]:b[1], b[2]:b[3]]
        if ref is None: ref = q[12:-12, 12:-12]
        s = cv2.matchTemplate(q, ref, cv2.TM_SQDIFF); y, x = np.unravel_index(s.argmin(), s.shape); print(r, c, 'shift', x - 12, y - 12); cells.append(q[y:y + ref.shape[0], x:x + ref.shape[1]])
C = np.stack(cells); H, W = ref.shape[:2]; yy, xx = np.mgrid[0:H, 0:W]; xx = xx + X0; yy = yy + Y0
dark = C.mean(3) < .5; w = (~dark)[..., None].astype('f4'); base = np.median(np.where(dark[..., None], (C * w).sum(0) / np.maximum(w.sum(0), 1), C), 0)  # 去掉墨線再取中位數,就是沒有五官的臉
base = nd.median_filter(base, (15, 15, 1)); out = np.zeros((3 * 320, 3 * 400, 4), 'u1')
for k, q in enumerate(C):
    d = np.abs(q - base).max(2); hard = d > .20; hard &= (np.abs(xx) < 150) & (yy < 118); ln = dark[k] & hard; ok = nd.binary_dilation(ln, iterations=2) | nd.binary_fill_holes(nd.binary_closing(ln, iterations=5)); hard &= ok; lab, n = nd.label(nd.binary_dilation(hard, iterations=2)); keep = np.zeros_like(hard)
    for i in range(1, n + 1):
        m = (lab == i) & hard
        if m.sum() > 45: keep |= m
    fill = nd.binary_fill_holes(nd.binary_closing(keep, iterations=4)); a = np.clip((d - .07) / .22, 0, 1) * nd.binary_dilation(keep, iterations=3); a = a * nd.gaussian_filter(nd.binary_dilation(ok, iterations=1).astype('f4'), .6); a = np.maximum(a, nd.gaussian_filter(nd.binary_erosion(fill, iterations=1).astype('f4'), .7))
    rgb = q.copy(); un = a > .02; rgb[un] = np.clip((q[un] - base[un] * (1 - a[un, None])) / a[un, None], 0, 1); idx = nd.distance_transform_edt(a < .5, return_distances=False, return_indices=True); rgb = np.where((a < .5)[..., None], rgb[idx[0], idx[1]], rgb)
    t = np.dstack([rgb, a]); t = cv2.resize(t, (400, 344), interpolation=cv2.INTER_LANCZOS4)[:320]; ty, tx = np.mgrid[0:320, 0:400]; tx = np.abs(tx - 200); t[((tx < 46) & (ty < 143)) | ((tx > 68) & (ty > 146)), 3] = 0  # 額頭的花紋、鬍鬚、項圈由 3D 模型畫
    r, c = divmod(k, 3); out[r * 320:r * 320 + 320, c * 400:c * 400 + 400] = (t.clip(0, 1) * 255).round().astype('u1')
Image.fromarray(out).save(OUT, quality=92, alpha_quality=95, exact=True)
