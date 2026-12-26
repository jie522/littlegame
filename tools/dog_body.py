# 貓咪日常的狗:房東家的黃金獵犬和柴犬。跟 cat_body.py 一樣用距離場捏身體,綁在貓的骨架上,動作共用 cat.bin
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
def gold(p):
    ax = p.copy(); ax[..., 0] = np.abs(ax[..., 0]); D = {}
    d = smin(cap(p, (0, .47, -.27), (0, .47, .02), .285, .275), cap(p, (0, .47, .02), (0, .52, .27), .285, .285), .1); d = smin(d, ell(p, (0, .47, .43), (.20, .23, .135)), .14); D['body'] = smin(d, cap(p, (0, .55, .28), (0, .72, .43), .25, .20), .15)
    h = smin(ell(p, (0, .875, .53), (.235, .195, .215)), cap(p, (0, .775, .66), (0, .765, .855), .135, .098), .13); h = smin(h, ell(ax, (.10, .77, .62), (.12, .10, .13)), .07); D['head'] = smin(h, ell(p, (0, .825, .945), (.047, .034, .030)), .018)
    D['ear'] = smin(cap(ax, (.205, .955, .49), (.285, .84, .50), .068, .078, (1.9, 1, 1)), cap(ax, (.285, .84, .50), (.292, .70, .515), .080, .062, (1.9, 1, 1)), .05)
    D['front'] = smin(cap(ax, (.135, .42, .36), (.125, .10, .405), .118, .078), ell(ax, (.124, .056, .44), (.084, .058, .108)), .05)
    D['back'] = smin(smin(ell(ax, (.175, .38, -.21), (.145, .21, .20)), cap(ax, (.15, .30, -.13), (.148, .11, -.19), .10, .076), .08), ell(ax, (.165, .054, -.13), (.082, .055, .12)), .05)
    t = np.full(p.shape[:-1], 9, 'f4'); R = [.066, .078, .094, .108, .108, .084, .05]
    for a, b, r0, r1 in zip(TAIL, TAIL[1:], R, R[1:]): t = np.minimum(t, cap(p, a, b, r0, r1, (1.25, 1, 1)))
    D['tail'] = t; return D, dict(ear=.03, tail=.05)
def shiba(p):
    ax = p.copy(); ax[..., 0] = np.abs(ax[..., 0]); D = {}
    d = smin(cap(p, (0, .47, -.27), (0, .465, .02), .285, .28), cap(p, (0, .465, .02), (0, .52, .27), .28, .27), .1); d = smin(d, ell(p, (0, .49, .41), (.19, .20, .13)), .12); D['body'] = smin(d, cap(p, (0, .55, .28), (0, .70, .43), .25, .22), .14)
    h = smin(ell(p, (0, .865, .54), (.25, .20, .215)), ell(ax, (.165, .765, .56), (.135, .125, .155)), .10); h = smin(h, cap(p, (0, .765, .68), (0, .762, .815), .108, .070), .09); D['head'] = smin(h, ell(p, (0, .803, .882), (.036, .027, .024)), .014)
    D['ear'] = smin(cap(ax, (.150, .985, .50), (.190, 1.115, .505), .082, .024, (1, 1, 1.7)), cap(ax, (.205, .96, .50), (.193, 1.11, .505), .062, .025, (1, 1, 1.7)), .03)
    D['front'] = smin(cap(ax, (.135, .42, .36), (.125, .10, .405), .112, .070), ell(ax, (.122, .053, .435), (.078, .055, .10)), .05)
    D['back'] = smin(smin(ell(ax, (.18, .38, -.2), (.145, .21, .20)), cap(ax, (.15, .30, -.13), (.148, .11, -.19), .10, .070), .08), ell(ax, (.165, .052, -.13), (.076, .053, .115)), .05)
    t = np.full(p.shape[:-1], 9, 'f4'); R = [.070, .080, .092, .098, .094, .078, .05]
    for a, b, r0, r1 in zip(TAIL, TAIL[1:], R, R[1:]): t = np.minimum(t, cap(p, a, b, r0, r1))
    D['tail'] = t; return D, dict(ear=.035, tail=.05)
def make(key, parts):
    def field(p): D, k = parts(p); d = smin(D['body'], D['head'], .06); d = smin(d, D['back'], .06); d = smin(d, D['front'], .05); d = smin(d, D['ear'], k['ear']); return smin(d, D['tail'], k['tail'])
    S = .0175; lo, hi = V3(-.46, -.03, -1.05), V3(.46, 1.25, 1.06); ax = [np.arange(lo[i], hi[i], S, 'f4') for i in range(3)]; Gd = np.stack(np.meshgrid(*ax, indexing='ij'), -1); F = np.concatenate([field(Gd[i:i + 8]) for i in range(0, len(Gd), 8)])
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
        if key == 'g': ramp(s, -P[s, 1], [(-.94, 'head'), (-.84, 'ear' + c)])
        else: ramp(s, P[s, 1], [(.95, 'head'), (1.02, 'ear' + c)])
        s = q('front'); ramp(s, -P[s, 1], [(-.50, 'chest'), (-.38, 'arm' + c), (-.31, 'arm' + c), (-.22, 'fore' + c), (-.13, 'fore' + c), (-.07, 'hand' + c)])
        s = q('back'); ramp(s, -P[s, 1], [(-.56, 'pelvis'), (-.44, 'thigh' + c), (-.34, 'thigh' + c), (-.24, 'shin' + c), (-.17, 'shin' + c), (-.10, 'meta' + c), (-.03, 'foot' + c)])
    s = A('tail'); ramp(s, -P[s, 2], [(.36, 'pelvis'), (.42, 'tail1'), (.52, 'tail2'), (.61, 'tail3'), (.71, 'tail4'), (.80, 'tail5'), (.87, 'tail6')])
    e = np.concatenate([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]]); M = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(len(P),) * 2).tocsr(); M = diags(1 / np.asarray(M.sum(1)).ravel()) @ M; body = np.isin(lab, [K.index('body'), K.index('back')])[:, None]
    for k in range(34): W = np.where(body | (k < 9), .4 * W + .6 * (M @ W), W)
    o = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, o, 1); w = np.round(w / w.sum(1, keepdims=True) * 255).astype('i4'); w[:, 0] += 255 - w.sum(1); o = np.where(w > 0, o, 0); assert len(P) < 65536
    cols(key + 'p', np.round((P - LO) / SP * 65535).astype('u2'), 1); cols(key + 'n', np.round(N * 127).astype('i1'), 1); cols(key + 'j', o.astype('u1')); cols(key + 'w', w.astype('u1')); put(key + 'i', delta(I.ravel().astype('u2'))); print(key, len(P), 'tri', len(I))
make('g', gold); make('s', shiba)
h = json.dumps(HEAD, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); z = gzip.compress(struct.pack('<I', len(h)) + h + b''.join(BL), 9); open(OUT, 'wb').write(z); print('gz', len(z))
