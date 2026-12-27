# 背對切菜的圖裡刀子被身體擋住的角色(莓莓):拿「刀舉高」那格的前臂和刀,繞著手肘往下轉,補第 2、3 格
# 用法:先跑 cook_chop.py,再跑 python3 tools/cook_swing.py
import numpy as np
from PIL import Image, ImageDraw
CW, CH, S = 416, 384, 3; EX, EY, X0 = 272, 224, 270 # 手肘;前臂和刀在這條線右下方
p = 'assets/cook/k_mei.webp'; o = Image.open(p).convert('RGBA'); f = o.crop((0, CH * 2, CW, CH * 3)); a = np.asarray(f); Y, X = np.mgrid[:CH, :CW]; m = (X >= X0) & ((Y > 180) | (X > 288)) & (Y > 110) & (Y < 268)
arm, body = a.copy(), a.copy(); arm[..., 3] *= m; body[..., 3] *= ~m; big = lambda z: Image.fromarray(z, 'RGBA').resize((CW * S, CH * S), Image.LANCZOS); arm, body = big(arm), big(body); sl = tuple(int(v) for v in np.median(a[EY - 5:EY + 5, EX - 9:EX - 2, :3].reshape(-1, 3), 0))
for c, d in ((1, 34), (2, 62)):
    g = Image.new('RGBA', arm.size); r = 11 * S; ImageDraw.Draw(g).ellipse([EX * S - r, EY * S - r, EX * S + r, EY * S + r], fill=sl + (255,)); g = Image.alpha_composite(Image.alpha_composite(g, arm.rotate(-d, Image.BICUBIC, center=(EX * S, EY * S))), body); o.paste(g.resize((CW, CH), Image.LANCZOS), (c * CW, CH * 2))
o.save(p, quality=90, method=6, exact=True)
