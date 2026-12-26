# 貓咪日常的狗:房東家的黃金獵犬、柴犬和薩摩耶(照設定圖量的)。跟 cat_body.py 一樣用距離場捏身體,綁在貓的骨架上,動作共用 cat.bin
# 用法:python tools/dog_body.py assets/cat.bin assets/cat_dogs.bin(要 numpy、scipy、scikit-image)
import sys, json, struct, gzip, numpy as np
from skimage.measure import marching_cubes
from scipy.sparse import coo_matrix, diags
SRC, OUT = sys.argv[1:3]; b = gzip.decompress(open(SRC, 'rb').read()); n = struct.unpack('<I', b[:4])[0]; JN = json.loads(b[4:4 + n])['joints']; J = lambda k: JN.index(k + '_skin')
HEAD = {'s': {}}; BL = []; off = 0; LO, SP = np.array([-1.3, -.3, -1.3]), 2.6
def put(n, a):
    global off
    b = a.tobytes(); HEAD['s'][n] = [off, int(a.size), a.dtype.str.strip('<|')]; b += b'\0' * (-len(b) % 4); BL.append(b); off += len(b)
delta = lambda a: np.concatenate([a[:1], (a[1:].astype('i4') - a[:-1].astype('i4')).astype(a.dtype)])
def cols(n, a, d=False):
    for c in range(a.shape[1]): put(f'{n}{c}', delta(a[:, c]) if d else a[:, c].copy())
V3 = lambda *a: np.array(a, 'f4')
def ell(p, c, r): r = V3(*r); q = p - V3(*c); k0 = np.linalg.norm(q / r, axis=-1); k1 = np.linalg.norm(q / (r * r), axis=-1); return k0 * (k0 - 1) / np.maximum(k1, 1e-6)
def cap(p, a, b, ra, rb, sq=(1, 1, 1)): s = V3(*sq); a, b, p = V3(*a) * s, V3(*b) * s, p * s; ab = b - a; t = ((p - a) @ ab / (ab @ ab)).clip(0, 1); return np.linalg.norm(p - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)
def smin(a, b, k): h = np.maximum(k - np.abs(a - b), 0) / k; return np.minimum(a, b) - h * h * k * .25
TAIL = [(0, .50, -.40), (0, .474, -.476), (0, .42, -.569), (0, .366, -.662), (0, .312, -.755), (0, .259, -.848), (0, .235, -.90)]
def tuft(d, ax, L, k=.045):  # 一撮一撮的毛:L 是 (根, 方向, 長, 粗);左右對稱
    for (c, v, l, r) in L:
        c, v = V3(*c), V3(*v); v = v / np.linalg.norm(v); q = ax - c; m = np.abs(q).max(-1) < l + r + .06
        if m.any(): e = d[m]; d[m] = smin(e, cap(ax[m], c - v * r * .5, c + v * l * 1.35, r * 1.15, .006), k)
    return d
def curl(p, c, R, a0, a1, r, sx=1., n=14, off=0.):  # 捲在背上的尾巴:一圈粗粗的,中間深兩邊淺
    P = [(off * k / n, c[1] + R * (1 - .30 * k / n) * np.cos(a0 + (a1 - a0) * k / n), c[0] + R * (1 - .30 * k / n) * np.sin(a0 + (a1 - a0) * k / n)) for k in range(n + 1)]; W = [r(k / n) for k in range(n + 1)]; t = np.full(p.shape[:-1], 9, 'f4')
    for a, b, u, v in zip(P, P[1:], W, W[1:]): t = np.minimum(t, cap(p, a, b, u, v, (sx, 1, 1)))
    return t
# 三隻狗照設定圖(正面、側面、背面)量的:頭頂 1.06、下巴 .68,背 .74,肚子 .27
def legs(ax, k=1., f=1.):
    F = smin(cap(ax, (.128, .46, .33), (.118, .11, .400), .112 * k, .074 * f), ell(ax, (.117, .052, .432), (.079 * f, .054, .100)), .05)
    B = smin(smin(ell(ax, (.150, .44, -.19), (.128 * k, .205, .185)), cap(ax, (.142, .32, -.13), (.140, .11, -.19), .098 * k, .068 * f), .08), ell(ax, (.152, .050, -.13), (.077 * f, .052, .112)), .05); return F, B
def gold(p):
    ax = p.copy(); ax[..., 0] = np.abs(ax[..., 0]); D = {}
    d = smin(cap(p, (0, .515, -.23), (0, .505, .05), .222, .222), cap(p, (0, .505, .05), (0, .53, .27), .222, .245), .1); d = smin(d, ell(p, (0, .50, .40), (.175, .21, .135)), .13); d = smin(d, cap(p, (0, .57, .30), (0, .76, .43), .215, .175), .13)
    D['body'] = tuft(d, ax, [((.05, .40, .50), (.1, -1, .35), .09, .045), ((.12, .47, .47), (.35, -1, .3), .09, .045), ((.0, .33, .46), (0, -1, .15), .07, .045), ((.165, .60, .42), (.6, -1, .1), .075, .042), ((.13, .66, .44), (.7, -.8, .5), .06, .035), ((.17, .70, .33), (.8, -.7, -.3), .06, .035)])
    h = smin(ell(p, (0, .885, .53), (.198, .180, .205)), ell(ax, (.085, .775, .60), (.115, .105, .135)), .09); h = smin(h, cap(p, (0, .782, .68), (0, .778, .835), .112, .084), .10); h = smin(h, ell(p, (0, .715, .74), (.070, .045, .095)), .05); h = smin(h, ell(p, (0, .818, .915), (.046, .036, .030)), .016)
    D['head'] = tuft(h, ax, [((.15, .74, .47), (.9, -.7, -.1), .07, .035), ((.10, .70, .55), (.5, -1, .2), .06, .035)])
    e = smin(cap(ax, (.165, .965, .50), (.258, .90, .505), .050, .078, (1.75, 1, 1)), cap(ax, (.262, .90, .505), (.262, .765, .53), .080, .052, (1.75, 1, 1)), .05); D['ear'] = tuft(e, ax, [((.262, .775, .52), (.1, -1, .1), .04, .034)])
    F, B = legs(ax, 1, 1.03); D['front'] = tuft(F, ax, [((.13, .36, .29), (.1, -1, -.7), .075, .035), ((.125, .26, .32), (.1, -1, -.6), .06, .03)]); D['back'] = tuft(B, ax, [((.15, .46, -.34), (.2, -1, -.6), .08, .045), ((.15, .34, -.29), (.1, -1, -.5), .075, .04)])
    t = np.full(p.shape[:-1], 9, 'f4'); R = [.050, .058, .078, .092, .088, .062, .012]
    for a, b, r0, r1 in zip(TAIL, TAIL[1:], R, R[1:]): t = np.minimum(t, cap(p, a, b, r0, r1, (1.35, 1, 1)))
    D['tail'] = tuft(t, ax, [((0, .36, -.52), (0, -1, -.75), .07, .04), ((0, .28, -.62), (0, -1, -.9), .08, .042), ((0, .21, -.72), (0, -.9, -1), .08, .04)]); return D, dict(ear=.03, tail=.05)
def shiba(p):
    ax = p.copy(); ax[..., 0] = np.abs(ax[..., 0]); D = {}
    d = smin(cap(p, (0, .510, -.22), (0, .500, .05), .215, .218), cap(p, (0, .500, .05), (0, .53, .27), .218, .235), .1); d = smin(d, ell(p, (0, .50, .39), (.170, .20, .130)), .12); d = smin(d, cap(p, (0, .57, .30), (0, .75, .43), .215, .19), .13)
    q = p - V3(0, .655, .425); u = q @ V3(0, .813, .582); fr = np.clip(q[..., 2] * 6 + .2, 0, 1); lo = -.045 - .21 * fr * np.maximum(0, 1 - ax[..., 0] / .20); g = np.clip(np.minimum(u - lo, .05 - u) / .018, 0, 1); d = d - .017 * g  # 唐草領巾:稍微厚一點
    k = np.minimum(ell(p, (.232, .735, .40), (.045, .040, .040)), np.minimum(cap(p, (.24, .745, .39), (.315, .80, .36), .020, .040, (1, 1, 1.5)), cap(p, (.24, .725, .39), (.325, .69, .36), .020, .040, (1, 1, 1.5)))); D['body'] = smin(d, k, .015)
    h = smin(ell(p, (0, .885, .53), (.212, .180, .205)), ell(ax, (.128, .800, .555), (.122, .118, .150)), .09); h = smin(h, cap(p, (0, .775, .67), (0, .782, .800), .108, .066), .09); h = smin(h, ell(p, (0, .725, .68), (.085, .050, .10)), .06); D['head'] = smin(h, ell(p, (0, .820, .868), (.036, .028, .024)), .014)
    D['ear'] = smin(smin(cap(ax, (.112, 1.005, .50), (.172, 1.122, .505), .058, .020, (1, 1, 1.5)), cap(ax, (.182, .955, .50), (.176, 1.12, .505), .056, .021, (1, 1, 1.5)), .035), ell(ax, (.150, 1.02, .50), (.055, .085, .040)), .03)
    F, B = legs(ax, .94, .97); D['front'] = F; D['back'] = B
    t = curl(p, (-.37, .855), .100, 3.5, 9.0, lambda k: .062 + .030 * np.sin(min(1, k * 1.25) * 2.6), 1.1); D['tail'] = tuft(t, ax, [((0, .94, -.44), (0, .6, -1), .04, .035), ((0, .86, -.48), (0, 0, -1), .04, .035)]); return D, dict(ear=.03, tail=.05)
def samo(p):
    ax = p.copy(); ax[..., 0] = np.abs(ax[..., 0]); D = {}
    d = smin(cap(p, (0, .515, -.23), (0, .500, .05), .238, .242), cap(p, (0, .500, .05), (0, .53, .27), .242, .268), .1); d = smin(d, ell(p, (0, .50, .41), (.205, .235, .145)), .13); d = smin(d, cap(p, (0, .57, .30), (0, .76, .43), .250, .225), .13)
    D['body'] = tuft(d, ax, [((.06, .37, .52), (.15, -1, .3), .09, .055), ((.15, .43, .47), (.45, -1, .2), .09, .055), ((0, .31, .47), (0, -1, .1), .07, .05), ((.205, .60, .42), (.9, -1, .1), .08, .05), ((.22, .52, .30), (.7, -1, -.3), .07, .05), ((.22, .69, .38), (1, -.7, 0), .07, .045)])
    h = smin(ell(p, (0, .885, .52), (.215, .180, .205)), ell(ax, (.135, .795, .53), (.128, .130, .150)), .09); h = smin(h, cap(p, (0, .775, .67), (0, .780, .815), .112, .070), .10); h = smin(h, ell(p, (0, .722, .68), (.085, .050, .10)), .06); h = smin(h, ell(p, (0, .820, .888), (.037, .031, .026)), .014)
    D['head'] = tuft(h, ax, [((.225, .87, .50), (1, -.35, -.1), .055, .038), ((.240, .79, .50), (1, -.7, -.1), .06, .04), ((.205, .715, .50), (.8, -1, 0), .06, .04), ((.13, .675, .54), (.4, -1, .1), .055, .04), ((.045, .665, .58), (.1, -1, .1), .045, .035), ((.19, .96, .48), (1, .2, -.2), .035, .03), ((.045, 1.055, .53), (.3, 1, 0), .022, .025)])
    D['ear'] = smin(smin(cap(ax, (.090, 1.015, .50), (.136, 1.105, .505), .056, .032, (1, 1, 1.5)), cap(ax, (.165, .980, .50), (.146, 1.10, .505), .054, .032, (1, 1, 1.5)), .035), ell(ax, (.130, 1.03, .50), (.055, .080, .042)), .03)
    F, B = legs(ax, 1.14, 1.12); D['front'] = tuft(F, ax, [((.14, .37, .28), (.2, -1, -.6), .075, .045), ((.13, .26, .32), (.15, -1, -.5), .06, .038), ((.20, .34, .36), (.7, -1, 0), .05, .035)]); D['back'] = tuft(B, ax, [((.16, .48, -.35), (.2, -1, -.6), .08, .055), ((.16, .36, -.30), (.15, -1, -.5), .075, .05), ((.26, .42, -.18), (.8, -1, 0), .05, .04), ((.21, .30, -.14), (.6, -1, 0), .05, .035)])
    t = curl(p, (-.33, .885), .120, 3.5, 8.3, lambda k: .070 + .055 * np.sin(min(1, k * 1.2) * 2.6), 1.1, off=.05); D['tail'] = tuft(t, ax, [((0, .99, -.48), (.2, .8, -.9), .06, .05), ((0, .92, -.54), (.2, .1, -1), .06, .05), ((0, .83, -.52), (.2, -.6, -1), .06, .05), ((0, 1.03, -.36), (.2, 1, -.5), .055, .05), ((.05, .82, -.22), (.4, -.8, .6), .06, .05), ((.05, .92, -.19), (.4, 0, 1), .05, .05)]); return D, dict(ear=.03, tail=.05)
def make(key, parts):
    def field(p): D, k = parts(p); d = smin(D['body'], D['head'], .06); d = smin(d, D['back'], .06); d = smin(d, D['front'], .05); d = smin(d, D['ear'], k['ear']); return smin(d, D['tail'], k['tail'])
    S = .0155; lo, hi = V3(-.46, -.03, -1.05), V3(.46, 1.25, 1.06); ax = [np.arange(lo[i], hi[i], S, 'f4') for i in range(3)]; Gd = np.stack(np.meshgrid(*ax, indexing='ij'), -1); F = np.concatenate([field(Gd[i:i + 8]) for i in range(0, len(Gd), 8)])
    P, I, _, _ = marching_cubes(F, 0, spacing=(S,) * 3); P = (P + lo).astype('f4'); grad = lambda p, e=.003: np.stack([field(p + V3(*(e * (c == k) for k in range(3)))) - field(p - V3(*(e * (c == k) for k in range(3)))) for c in range(3)], -1)
    for _ in range(3): N = grad(P); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9; P -= (field(P) * .8)[:, None] * N
    N = grad(P, .008); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9; P[:, 1] = np.maximum(P[:, 1], .001); tn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); I = I[:, ::-1] if (tn * N[I[:, 0]]).sum(1).mean() < 0 else I
    o = np.lexsort((P[:, 2], np.round(P[:, 1] / .03), np.round(P[:, 0] / .06))); mp = np.empty(len(P), int); mp[o] = np.arange(len(P)); P, N, I = P[o], N[o], mp[I]; I = I[np.argsort(I.min(1), kind='stable')]; W = np.zeros((len(P), len(JN)))
    def ramp(sel, t, stops):
        x = np.array([s[0] for s in stops]); k = np.clip(np.searchsorted(x, t) - 1, 0, len(x) - 2); f = ((t - x[k]) / (x[k + 1] - x[k])).clip(0, 1); f = f * f * (3 - 2 * f)
        for a in range(len(x) - 1): m = k == a; i = sel[m]; np.add.at(W, (i, J(stops[a][1])), 1 - f[m]); np.add.at(W, (i, J(stops[a + 1][1])), f[m])
    D, _ = parts(P); K = list(D); lab = np.argmin(np.stack([D[k] for k in K]), 0); A = lambda k: np.where(lab == K.index(k))[0]
    s = A('body'); ramp(s, P[s, 2] + .5 * np.maximum(P[s, 1] - .6, 0), [(-.25, 'pelvis'), (-.07, 'spine1'), (.10, 'spine2'), (.28, 'chest'), (.47, 'neck'), (.60, 'head')]); s = A('head'); W[s, J('head')] = 1
    for sd, c in ((1, 'L'), (-1, 'R')):
        q = lambda k: (lambda s: s[P[s, 0] * sd > 0])(A(k)); s = q('ear')
        if key == 'g': ramp(s, -P[s, 1], [(-.98, 'head'), (-.88, 'ear' + c)])
        else: ramp(s, P[s, 1], [(1.0, 'head'), (1.07, 'ear' + c)])
        s = q('front'); ramp(s, -P[s, 1], [(-.50, 'chest'), (-.38, 'arm' + c), (-.31, 'arm' + c), (-.22, 'fore' + c), (-.13, 'fore' + c), (-.07, 'hand' + c)])
        s = q('back'); ramp(s, -P[s, 1], [(-.56, 'pelvis'), (-.44, 'thigh' + c), (-.34, 'thigh' + c), (-.24, 'shin' + c), (-.17, 'shin' + c), (-.10, 'meta' + c), (-.03, 'foot' + c)])
    s = A('tail')
    if key != 'g': k = ((P[s, 1] - .66) / .10).clip(0, 1); np.add.at(W, (s, J('pelvis')), 1 - k); np.add.at(W, (s, J('tail1')), k)  # 捲尾巴:整圈跟著尾巴根轉
    else: ramp(s, -P[s, 2], [(.36, 'pelvis'), (.42, 'tail1'), (.52, 'tail2'), (.61, 'tail3'), (.71, 'tail4'), (.80, 'tail5'), (.87, 'tail6')])
    e = np.concatenate([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]]); M = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(len(P),) * 2).tocsr(); M = diags(1 / np.asarray(M.sum(1)).ravel()) @ M; body = np.isin(lab, [K.index('body'), K.index('back')])[:, None]
    for k in range(34): W = np.where(body | (k < 9), .4 * W + .6 * (M @ W), W)
    o = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, o, 1); w = np.round(w / w.sum(1, keepdims=True) * 255).astype('i4'); w[:, 0] += 255 - w.sum(1); o = np.where(w > 0, o, 0); assert len(P) < 65536
    cols(key + 'p', np.round((P - LO) / SP * 65535).astype('u2'), 1); cols(key + 'n', np.round(N * 127).astype('i1'), 1); cols(key + 'j', o.astype('u1')); cols(key + 'w', w.astype('u1')); put(key + 'i', delta(I.ravel().astype('u2'))); print(key, len(P), 'tri', len(I))
make('g', gold); make('s', shiba); make('w', samo)
h = json.dumps(HEAD, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); z = gzip.compress(struct.pack('<I', len(h)) + h + b''.join(BL), 9); open(OUT, 'wb').write(z); print('gz', len(z))
