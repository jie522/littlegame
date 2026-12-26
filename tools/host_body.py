# 貓咪日常的房東:照設定圖(正面站著、揮手、蹲下)捏的,十三根骨頭,動作在 cathost.js 裡算
# 用法:python tools/host_body.py assets/cat_host.bin(要 numpy、scipy、scikit-image)
import sys, json, struct, gzip, numpy as np
from skimage.measure import marching_cubes
from scipy.sparse import coo_matrix, diags
HEAD = {'s': {}}; BL = []; off = 0; LO, SP = np.array([-1.3, -.3, -1.3]), 2.6; V3 = lambda *a: np.array(a, 'f4')
def put(n, a):
    global off
    b = a.tobytes(); HEAD['s'][n] = [off, int(a.size), a.dtype.str.strip('<|')]; b += b'\0' * (-len(b) % 4); BL.append(b); off += len(b)
delta = lambda a: np.concatenate([a[:1], (a[1:].astype('i4') - a[:-1].astype('i4')).astype(a.dtype)])
def cols(n, a, d=False):
    for c in range(a.shape[1]): put(f'{n}{c}', delta(a[:, c]) if d else a[:, c].copy())
def ell(p, c, r): r = V3(*r); q = p - V3(*c); k0 = np.linalg.norm(q / r, axis=-1); k1 = np.linalg.norm(q / (r * r), axis=-1); return k0 * (k0 - 1) / np.maximum(k1, 1e-6)
def cap(p, a, b, ra, rb, sq=(1, 1, 1)): s = V3(*sq); a, b, p = V3(*a) * s, V3(*b) * s, p * s; ab = b - a; t = ((p - a) @ ab / (ab @ ab)).clip(0, 1); return np.linalg.norm(p - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)
def smin(a, b, k): h = np.maximum(k - np.abs(a - b), 0) / k; return np.minimum(a, b) - h * h * k * .25
smax = lambda a, b, k: -smin(-a, -b, k); ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(((x - a) / (b - a)).clip(0, 1)); mix = lambda a, b, t: a + (b - a) * t
def window(p):  # 臉露出來的範圍(髮際線中分偏一邊);cathost.js 裡有一樣的算式
    x, y = p[..., 0], p[..., 1]; hy = 1.150 - .105 * (1 - np.exp(-np.abs(x - .045) / .04)); return np.maximum(np.maximum(np.abs(x) - .136 - .034 * ss(1.035, 1.005, y), y - hy), .035 - .03 * ss(1.035, 1.005, y) - p[..., 2])
def parts(p):
    ax = p.copy(); ax[..., 0] = np.abs(ax[..., 0]); x, y, z = ax[..., 0], p[..., 1], p[..., 2]; D = {}
    f = smin(ell(p, (0, 1.02, .0), (.155, .165, .150)), ell(p, (0, .935, .030), (.140, .078, .122)), .07); f = smin(f, cap(p, (0, .90, -.01), (0, .79, -.02), .070, .078), .03); f = smin(f, ell(p, (0, .978, .155), (.026, .021, .024)), .018); f = smin(f, ell(ax, (.095, .965, .095), (.045, .035, .040)), .03)
    f = smin(f, ell(ax, (.150, .985, .012), (.020, .036, .022)), .012); D['face'] = f
    h = smin(ell(p, (0, 1.085, -.018), (.180, .162, .168)), ell(p, (0, 1.0, -.055), (.180, .110, .125)), .05); C = [(.165, 1.075, .035, .050), (.182, 1.015, -.01, .046), (.170, .955, -.025, .042), (.140, .925, -.06, .040), (.185, 1.04, -.07, .046), (.165, .965, -.09, .044), (.10, .925, -.115, .042), (.04, .915, -.135, .042), (.14, 1.02, -.135, .048), (.05, 1.0, -.165, .048), (.11, 1.10, -.140, .055), (.10, 1.195, .03, .052), (.145, 1.14, .05, .050), (.02, 1.205, .06, .050)]
    for a, b, c, r in C: h = smin(h, ell(ax, (a, b, c), (r, r, r)), .018)
    for a, b in [((.205, 1.03, -.02), (.247, 1.045, -.01)), ((.185, .955, -.03), (.225, .940, -.02)), ((.15, .92, -.07), (.180, .885, -.07)), ((.05, .90, -.14), (.06, .872, -.155))]: h = smin(h, cap(ax, a, b, .026, .005), .02)
    h = smax(h, -(window(p) - .004), .012); h = smax(h, -(ell(ax, (.158, .982, .035), (.030, .048, .055)) - .004), .01); D['hair'] = h
    w = mix(.205, .178, ss(.42, .70, y)); t = smin(ell(p, (0, .60, .005), (.182, .235, .130)), cap(ax, (.03, .765, -.01), (.135, .765, -.01), .072, .058), .06); D['torso'] = smin(t, ell(p, (0, .47, -.02), (.188, .135, .138)), .05)
    # 圍裙:前面一大片,下襬往外張
    rx, rz = mix(.224, .184, ss(.27, .62, y)), mix(.170, .150, ss(.27, .62, y)); a = (np.sqrt((p[..., 0] / rx) ** 2 + (z / rz) ** 2 + 1e-9) - 1) * np.minimum(rx, rz); hw = mix(.190, .118, ss(.60, .757, y)); a = smax(a, np.maximum(y - .757, .272 + .10 * x - y), .012); a = smax(a, np.where(y > .60, x - hw, -9), .01); D['apron'] = smax(a, -.030 - z + .10 * np.maximum(0, y - .6), .012)
    st = cap(ax, (.112, .745, .118), (.112, .835, .058), .015, .015, (1, 1, 1)); st = np.minimum(st, cap(ax, (.112, .835, .058), (.108, .838, -.045), .015, .015)); st = np.minimum(st, cap(ax, (.108, .838, -.045), (.030, .56, -.134), .015, .015)); st = smin(st, smin(ell(ax, (.050, .565, -.150), (.046, .030, .020)), smin(ell(p, (0, .56, -.150), (.018, .018, .020)), cap(ax, (.012, .55, -.150), (.045, .455, -.168), .010, .017), .01), .01), .005); D['strap'] = st
    s0, s1, e1, wr = (.140, .785, -.01), (.222, .690, -.005), (.262, .640, 0), (.306, .556, .008); D['sleeve'] = smax(cap(ax, s0, (.235, .665, -.004), .064, .072), (ax - V3(*s1)) @ V3(.62, -.78, 0) - .012, .012)
    m = smin(cap(ax, (.19, .72, -.005), e1, .050, .049), cap(ax, e1, wr, .049, .034), .02); m = smin(m, ell((ax - V3(.326, .520, .010)) @ np.array([[.87, .48, 0], [-.48, .87, 0], [0, 0, 1]], 'f4').T, (0, 0, 0), (.034, .042, .021)), .02)
    for a, b in [((.320, .495, .012), (.318, .440, .020)), ((.335, .492, .012), (.340, .432, .018)), ((.350, .498, .012), (.363, .440, .016)), ((.360, .510, .012), (.383, .458, .014)), ((.335, .540, .018), (.382, .540, .032))]: m = smin(m, cap(ax, a, b, .0145, .0125), .006)
    D['arm'] = m
    D['pants'] = smax(smin(smin(cap(ax, (.080, .40, -.01), (.088, .235, 0), .090, .082), cap(ax, (.088, .235, 0), (.088, .10, 0), .082, .066), .03), ell(p, (0, .40, -.03), (.165, .080, .120)), .04), .108 - y, .010)
    D['ankle'] = smin(cap(ax, (.088, .20, -.005), (.088, .06, -.005), .044, .040), ell(ax, (.094, .042, .055), (.046, .030, .085)), .03)
    for k in range(5): D['ankle'] = smin(D['ankle'], ell(ax, (.058 + k * .0185, .036, .134 - k * .006 - (k == 0) * .002), (.012 + (k == 0) * .004, .014, .016)), .006)
    q = np.abs(ax - V3(.094, .011, .050)) - V3(.030, .001, .072); sole = np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - .024; sole = np.maximum(sole, y - .024); D['shoe'] = np.minimum(sole, smax(smax(ell(ax, (.094, .036, .055), (.059, .044, .095)), z - .102, .006), .022 - z, .006)); return D
def field(p):
    D = parts(p); d = None
    for k, v in D.items(): d = v if d is None else smin(d, v, dict(apron=.006, strap=.004, shoe=.004, hair=.006, sleeve=.03).get(k, .012))
    return d
S = .0115; lo, hi = V3(-.42, -.03, -.24), V3(.42, 1.29, .24); AX = [np.arange(lo[i], hi[i], S, 'f4') for i in range(3)]; Gd = np.stack(np.meshgrid(*AX, indexing='ij'), -1); F = np.concatenate([field(Gd[i:i + 8]) for i in range(0, len(Gd), 8)])
P, I, _, _ = marching_cubes(F, 0, spacing=(S,) * 3); P = (P + lo).astype('f4'); grad = lambda p, e=.002: np.stack([field(p + V3(*(e * (c == k) for k in range(3)))) - field(p - V3(*(e * (c == k) for k in range(3)))) for c in range(3)], -1)
for _ in range(3): N = grad(P); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9; P -= (field(P) * .7)[:, None] * N
N = grad(P, .005); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9; P[:, 1] = np.maximum(P[:, 1], .001); tn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); I = I[:, ::-1] if (tn * N[I[:, 0]]).sum(1).mean() < 0 else I
o = np.lexsort((P[:, 2], np.round(P[:, 1] / .025), np.round(P[:, 0] / .05))); mp = np.empty(len(P), int); mp[o] = np.arange(len(P)); P, N, I = P[o], N[o], mp[I]; I = I[np.argsort(I.min(1), kind='stable')]
JN = ['root', 'torso', 'head', 'armL', 'foreL', 'armR', 'foreR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR']; J = JN.index; W = np.zeros((len(P), len(JN)))
D = parts(P); K = list(D); lab = np.argmin(np.stack([D[k] for k in K]), 0); A = lambda *k: np.isin(lab, [K.index(i) for i in k]); x, y, z = P.T; X = np.abs(x); L = x > 0
def add(m, j, w): W[m, J(j)] += w[m]
m = A('hair'); add(m, 'head', np.ones(len(P))); m = A('face'); t = ss(.80, .87, y); add(m, 'head', t); add(m, 'torso', 1 - t); m = A('torso', 'strap'); t = ss(.42, .58, y); add(m, 'torso', t); add(m, 'root', 1 - t)
m = A('apron'); t = ss(.44, .60, y); u = ss(.47, .31, y) * .92; l = ss(-.07, .07, x); add(m, 'torso', t * (1 - u)); add(m, 'root', (1 - t) * (1 - u)); add(m, 'thighL', u * l); add(m, 'thighR', u * (1 - l))
el = (np.stack([X, y, z], 1) - V3(.262, .640, 0)) @ V3(.465, -.885, 0)
for c, s in (('L', L), ('R', ~L)):
    m = A('sleeve', 'arm') & s; a = ss(.125, .185, X - .35 * (y - .78)); f = ss(-.028, .028, el); add(m, 'torso', 1 - a); add(m, 'arm' + c, a * (1 - f)); add(m, 'fore' + c, a * f)
    m = A('pants', 'ankle', 'shoe') & s; a = ss(.44, .36, y); b = ss(.275, .195, y); g = np.where(A('shoe'), 1, ss(.11, .07, y)); add(m, 'root', 1 - a); add(m, 'thigh' + c, a * (1 - b)); add(m, 'shin' + c, a * b * (1 - g)); add(m, 'foot' + c, a * b * g)
e = np.concatenate([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]]); M = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(len(P),) * 2).tocsr(); M = diags(1 / np.asarray(M.sum(1)).ravel()) @ M; fix = A('hair', 'shoe')[:, None]
for k in range(10): W = np.where(fix, W, .5 * W + .5 * (M @ W))
o = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, o, 1); w = np.round(w / w.sum(1, keepdims=True) * 255).astype('i4'); w[:, 0] += 255 - w.sum(1); o = np.where(w > 0, o, 0); assert len(P) < 65536
cols('p', np.round((P - LO) / SP * 65535).astype('u2'), 1); cols('n', np.round(N * 127).astype('i1'), 1); cols('j', o.astype('u1')); cols('w', w.astype('u1')); put('i', delta(I.ravel().astype('u2'))); print(len(P), 'tri', len(I))
h = json.dumps(HEAD, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); q = gzip.compress(struct.pack('<I', len(h)) + h + b''.join(BL), 9); open(sys.argv[1], 'wb').write(q); print('gz', len(q))
