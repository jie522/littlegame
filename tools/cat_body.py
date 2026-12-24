# 貓咪日常的貓:圓滾滾的手繪風身體。用距離場把球、膠囊黏成一隻貓,再綁到 lin-pycom/ragdoll-pet(CC BY 4.0)的骨架上,動作直接沿用
# 用法:python tools/cat_body.py ragdoll-cat.glb cat.bin(要 numpy、scikit-image)
import sys, json, struct, gzip, numpy as np
from skimage.measure import marching_cubes
from cat_glb import G
SRC, OUT = sys.argv[1:3]; g = G(SRC); j = g.j; HEAD = {'s': {}}; BL = []; off = 0
def put(n, a):
    global off
    b = a.tobytes(); HEAD['s'][n] = [off, int(a.size), a.dtype.str.strip('<|')]; b += b'\0' * (-len(b) % 4); BL.append(b); off += len(b)
delta = lambda a: np.concatenate([a[:1], (a[1:].astype('i4') - a[:-1].astype('i4')).astype(a.dtype)])
def cols(n, a, d=False):
    for c in range(a.shape[1]): put(f'{n}{c}', delta(a[:, c]) if d else a[:, c].copy())
LO, SP = np.array([-1.3, -.3, -1.3]), 2.6
# ---- 形狀
V3 = lambda *a: np.array(a, 'f4')
def ell(p, c, r): r = V3(*r); q = p - V3(*c); k0 = np.linalg.norm(q / r, axis=-1); k1 = np.linalg.norm(q / (r * r), axis=-1); return k0 * (k0 - 1) / np.maximum(k1, 1e-6)
def cap(p, a, b, ra, rb, sq=(1, 1, 1)): s = V3(*sq); a, b, p = V3(*a) * s, V3(*b) * s, p * s; ab = b - a; t = ((p - a) @ ab / (ab @ ab)).clip(0, 1); return np.linalg.norm(p - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)
def smin(a, b, k): h = np.maximum(k - np.abs(a - b), 0) / k; return np.minimum(a, b) - h * h * k * .25
TAIL = [(0, .50, -.40), (0, .474, -.476), (0, .42, -.569), (0, .366, -.662), (0, .312, -.755), (0, .259, -.848), (0, .235, -.90)]
def parts(p):
    ax = p.copy(); ax[..., 0] = np.abs(ax[..., 0]); D = {}
    b = smin(cap(p, (0, .46, -.26), (0, .455, .02), .325, .325), cap(p, (0, .455, .02), (0, .51, .28), .325, .27), .1); D['body'] = smin(b, cap(p, (0, .52, .27), (0, .66, .44), .262, .225), .14)
    h = smin(ell(p, (0, .835, .55), (.275, .22, .235)), ell(p, (0, .745, .565), (.312, .172, .235)), .12); D['head'] = smin(h, ell(p, (0, .762, .792), (.03, .02, .022)), .03)
    D['ear'] = smin(cap(ax, (.158, .95, .52), (.236, 1.105, .51), .108, .028, (1, 1, 1.7)), cap(ax, (.212, .92, .52), (.236, 1.10, .51), .078, .03, (1, 1, 1.7)), .03)
    D['front'] = smin(cap(ax, (.135, .42, .36), (.125, .10, .405), .115, .068), ell(ax, (.122, .052, .435), (.076, .054, .10)), .05)
    D['back'] = smin(smin(ell(ax, (.19, .38, -.2), (.15, .21, .21)), cap(ax, (.15, .30, -.13), (.148, .11, -.19), .10, .068), .08), ell(ax, (.165, .05, -.13), (.074, .05, .115)), .05)
    t = np.full(p.shape[:-1], 9, 'f4')
    for a, b in zip(TAIL, TAIL[1:]): t = np.minimum(t, cap(p, a, b, .064, .064))
    D['tail'] = t; return D
def field(p):
    D = parts(p); d = smin(D['body'], D['head'], .05); d = smin(d, D['back'], .06); d = smin(d, D['front'], .05); d = smin(d, D['ear'], .035); return smin(d, D['tail'], .05)
S = .0145; lo, hi = V3(-.42, -.03, -1.02), V3(.42, 1.23, .90); ax = [np.arange(lo[i], hi[i], S, 'f4') for i in range(3)]; Gd = np.stack(np.meshgrid(*ax, indexing='ij'), -1); F = np.concatenate([field(Gd[i:i + 8]) for i in range(0, len(Gd), 8)])
P, I, _, _ = marching_cubes(F, 0, spacing=(S,) * 3); P = (P + lo).astype('f4')
grad = lambda p, e=.003: np.stack([field(p + V3(*(e * (c == k) for k in range(3)))) - field(p - V3(*(e * (c == k) for k in range(3)))) for c in range(3)], -1)
for _ in range(3): n = grad(P); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9; P -= (field(P) * .8)[:, None] * n
N = grad(P, .008); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9; P[:, 1] = np.maximum(P[:, 1], .001)
tn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); I = I[:, ::-1] if (tn * N[I[:, 0]]).sum(1).mean() < 0 else I
# 重排頂點(壓縮比較小)
o = np.lexsort((P[:, 2], np.round(P[:, 1] / .03), np.round(P[:, 0] / .06))); mp = np.empty(len(P), int); mp[o] = np.arange(len(P)); P, N, I = P[o], N[o], mp[I]; I = I[np.argsort(I.min(1), kind='stable')]
# ---- 骨頭權重:每個部位只用自己的骨頭,沿著骨頭方向漸變,最後在網格上抹平
jn = j['skins'][0]['joints']; nm = lambda i: j['nodes'][i]['name']; JN = [nm(i) for i in jn]; J = lambda n: JN.index(n + '_skin'); W = np.zeros((len(P), len(JN)))
def ramp(sel, t, stops):  # stops:[(位置, 骨頭)],位置由小到大
    x = np.array([s[0] for s in stops]); k = np.clip(np.searchsorted(x, t) - 1, 0, len(x) - 2); f = ((t - x[k]) / (x[k + 1] - x[k])).clip(0, 1); f = f * f * (3 - 2 * f)
    for a in range(len(x) - 1): m = k == a; i = sel[m]; np.add.at(W, (i, J(stops[a][1])), 1 - f[m]); np.add.at(W, (i, J(stops[a + 1][1])), f[m])
D = parts(P); K = list(D); lab = np.argmin(np.stack([D[k] for k in K]), 0); A = lambda k: np.where(lab == K.index(k))[0]
s = A('body'); ramp(s, P[s, 2] + .5 * np.maximum(P[s, 1] - .6, 0), [(-.25, 'pelvis'), (-.07, 'spine1'), (.10, 'spine2'), (.28, 'chest'), (.47, 'neck'), (.56, 'head')])
s = A('head'); W[s, J('head')] = 1
for sd, c in ((1, 'L'), (-1, 'R')):
    q = lambda k: (lambda s: s[P[s, 0] * sd > 0])(A(k)); s = q('ear'); ramp(s, P[s, 1], [(.95, 'head'), (1.02, 'ear' + c)])
    s = q('front'); ramp(s, -P[s, 1], [(-.50, 'chest'), (-.38, 'arm' + c), (-.31, 'arm' + c), (-.22, 'fore' + c), (-.13, 'fore' + c), (-.07, 'hand' + c)])
    s = q('back'); ramp(s, -P[s, 1], [(-.56, 'pelvis'), (-.44, 'thigh' + c), (-.34, 'thigh' + c), (-.24, 'shin' + c), (-.17, 'shin' + c), (-.10, 'meta' + c), (-.03, 'foot' + c)])
s = A('tail'); ramp(s, -P[s, 2], [(.36, 'pelvis'), (.42, 'tail1'), (.52, 'tail2'), (.61, 'tail3'), (.71, 'tail4'), (.80, 'tail5'), (.87, 'tail6')])
from scipy.sparse import coo_matrix, diags
e = np.concatenate([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]]); M = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(len(P),) * 2).tocsr(); M = diags(1 / np.asarray(M.sum(1)).ravel()) @ M
body = np.isin(lab, [K.index('body'), K.index('back')])[:, None]
for k in range(34): W = np.where(body | (k < 9), .4 * W + .6 * (M @ W), W)
o = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, o, 1); w = np.round(w / w.sum(1, keepdims=True) * 255).astype('i4'); w[:, 0] += 255 - w.sum(1); o = np.where(w > 0, o, 0); assert len(P) < 65536
HEAD['skin'] = len(P); cols('sp', np.round((P - LO) / SP * 65535).astype('u2'), 1); cols('sn', np.round(N * 127).astype('i1'), 1); cols('sj', o.astype('u1')); cols('sw', w.astype('u1')); put('si', delta(I.ravel().astype('u2'))); print('skin', len(P), 'tri', len(I))
# ---- 骨架和動作
par = {c: i for i, n in enumerate(j['nodes']) for c in n.get('children', [])}; HEAD['joints'] = JN; HEAD['bones'] = [[n['name'], nm(par[i]) if i in par and nm(par[i]) != 'ragdoll_cat' else None, n.get('translation', [0, 0, 0])] for i, n in enumerate(j['nodes']) if n['name'] != 'ragdoll_cat' and 'mesh' not in n]
put('ibm', g.acc(j['skins'][0]['inverseBindMatrices']).astype('f4')); HEAD['anim'] = {}; q = 0
for a in j['animations']:
    A_ = {'t': 0, 'k': []}
    for ch in a['channels']:
        sm = a['samplers'][ch['sampler']]; t = g.acc(sm['input']).ravel(); v = g.acc(sm['output']).astype('f8'); pt = ch['target']['path']; nn = nm(ch['target']['node'])
        if pt == 'weights':
            if nn != 'cat_skin': continue
            nn = 'blink'; v = v.reshape(len(t), -1)
        A_['t'] = max(A_['t'], float(t[-1]))
        if len(t) > 1 and np.ptp(v, axis=0).max() < 1e-4: v = v[:1]; t = t[:1]
        z = 1. if pt in ('rotation', 'weights') else 4.; v = np.round(v / z * 32767).clip(-32767, 32767).astype('i2'); put(f'a{q}', delta(v).T.copy() if len(v) > 1 else v.T.copy()); A_['k'].append([nn, pt[0], len(t), q]); q += 1
    HEAD['anim'][a['name']] = A_
h = json.dumps(HEAD, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); z = gzip.compress(struct.pack('<I', len(h)) + h + b''.join(BL), 9); open(OUT, 'wb').write(z); print('gz', len(z))
