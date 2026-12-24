# 中城夜行的車、人、直升機模型:blender -b -P tools/ct_models.py -- [輸出.bin] [只做哪幾個]
# 車身用「斷面放樣」做出連續曲面,車窗、車燈、門縫用射線投影貼在曲面上;人和機車用 SDF 融合出圓滑外型;最後烘環境遮蔽
# 座標直接用遊戲的:x 右、y 上、-z 前。頂點:位置 int16(1/2000m)、法線 int8、顏色 uint8、材質 m、AO、關節資料
import bpy, sys, json, math, struct, numpy as np
from mathutils import Vector as V, geometry
from mathutils.bvhtree import BVHTree
A = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = A[0] if A else 'assets/ct_models.bin'; ONLY = set(A[1].split(',')) if len(A) > 1 else None
PAINT, GLASS, DARK, HEAD, TAIL, FIX, BLUE, RED, CHROME, SKIN = range(10)
hexc = lambda h: tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))

class Mesh:  # 累積三角形:位置、法線、顏色、材質、關節
    def __init__(s): s.p, s.n, s.c, s.m, s.j, s.f, s.k = [], [], [], [], [], [], 0
    def add(s, v, f, col, m, n=None, j=None):
        v = np.asarray(v, float).reshape(-1, 3); f = np.asarray(f, int).reshape(-1, 3)
        if n is None: n = normals(v, f)
        s.p.append(v); s.n.append(n); s.c.append(np.tile(hexc(col), (len(v), 1))); s.m.append(np.full(len(v), m)); s.j.append(np.zeros((len(v), 4)) if j is None else np.asarray(j, float) if np.ndim(j) == 2 else np.tile(j, (len(v), 1))); s.f.append(f + s.k); s.k += len(v)
    def arr(s): return [np.concatenate(a) for a in (s.p, s.n, s.c, s.m, s.j, s.f)]
def normals(v, f):
    n = np.zeros_like(v); t = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    for i in range(3): np.add.at(n, f[:, i], t)
    return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-9)
def flat(v, f): v = np.asarray(v, float)[np.asarray(f).ravel()]; return v, np.arange(len(v)).reshape(-1, 3)
def tris(q): return [t for a in q for t in ([a[0], a[1], a[2]], [a[0], a[2], a[3]])]
def box(w, h, d, x, y, z, bev=0.012, rx=0, ry=0, rz=0):  # 有倒角的方塊
    import bmesh; b = bmesh.new(); bmesh.ops.create_cube(b, size=1)
    for q in b.verts: q.co = V((q.co.x * w, q.co.y * h, q.co.z * d))
    if bev: bmesh.ops.bevel(b, geom=b.edges[:], offset=min(bev, w * .45, h * .45, d * .45), segments=1, affect='EDGES')
    bmesh.ops.triangulate(b, faces=b.faces[:]); v = np.array([q.co[:] for q in b.verts]); f = np.array([[q.index for q in t.verts] for t in b.faces]); b.free()
    return flat(rot(v, rx, ry, rz) + [x, y, z], f)
def rot(v, rx=0, ry=0, rz=0):
    for a, (i, j) in ((rx, (1, 2)), (ry, (2, 0)), (rz, (0, 1))):
        if a: c, s = math.cos(a), math.sin(a); v = v.copy(); p, q = v[:, i].copy(), v[:, j].copy(); v[:, i] = p * c - q * s; v[:, j] = p * s + q * c
    return v
def lathe(prof, n, axis='x'):  # 旋轉體:prof = [(半徑, 沿軸位置)]
    v = []; m = len(prof)
    for i in range(n):
        a = i / n * math.tau
        for r, h in prof: v.append({'x': (h, r * math.cos(a), r * math.sin(a)), 'y': (r * math.cos(a), h, r * math.sin(a)), 'z': (r * math.cos(a), r * math.sin(a), h)}[axis])
    q = [[i * m + k, i * m + k + 1, (i + 1) % n * m + k + 1, (i + 1) % n * m + k] for i in range(n) for k in range(m - 1)]
    v = np.array(v); f = np.array(tris(q)); f = f[:, ::-1] if axis != 'y' else f; return v, f
def tube(pts, r, n=7):
    pts = [np.array(p, float) for p in pts]; v = []
    for i, p in enumerate(pts):
        d = pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]; d /= np.linalg.norm(d); u = np.cross(d, [0, 1, 0] if abs(d[1]) < .9 else [1, 0, 0]); u /= np.linalg.norm(u); w = np.cross(d, u); R = r[i] if isinstance(r, (list, tuple)) else r
        for k in range(n): a = k / n * math.tau; v.append(p + (u * math.cos(a) + w * math.sin(a)) * R)
    f = tris([[i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k] for i in range(len(pts) - 1) for k in range(n)]); k = len(v); v += [pts[0], pts[-1]]; e = (len(pts) - 1) * n
    f += [[k, (i + 1) % n, i] for i in range(n)] + [[k + 1, e + i, e + (i + 1) % n] for i in range(n)]; return outward(np.array(v), np.array(f))
def outward(v, f):  # 封閉體:體積是負的就翻面
    t = v[f]; return (v, f[:, ::-1]) if np.einsum('ij,ij->i', t[:, 0], np.cross(t[:, 1], t[:, 2])).sum() < 0 else (v, f)

# ---------- 車身 ----------
def curve(pts, x, sm=0.05):  # 折線 → 平滑曲線
    p = np.array(sorted(pts)); xs = np.linspace(p[0, 0] - .4, p[-1, 0] + .4, 900); y = np.interp(xs, p[:, 0], p[:, 1]); w = max(1, int(sm / (xs[1] - xs[0]))); k = np.exp(-np.linspace(-2.2, 2.2, 2 * w + 1) ** 2); y = np.convolve(np.pad(y, w, 'edge'), k / k.sum(), 'valid'); return np.interp(x, xs, y)
def loft(sp, ns, nr):  # sp: top/belt/bot/w/wr(車頂寬),ends 圓角
    a = sp['a']; t = np.linspace(-1, 1, ns); z = a * np.sign(t) * (1 - (1 - np.abs(t)) ** 1.25); T = curve(sp['top'], z, sp.get('sm', .07)); B = curve(sp['bot'], z, .06); S = np.minimum(curve(sp['belt'], z, .1), T - .012); W = curve(sp['w'], z, .16); R = np.minimum(curve(sp['wr'], z, .14), W * .985)
    ring = []; u = np.linspace(0, 1, nr)
    for i in range(ns):
        w, b, s, tt, r = W[i], B[i], S[i], T[i], R[i]; h = max(0, tt - s); g = min(1, h / .3); rr = r * g + w * .9 * (1 - g)
        c = [(0, b), (w * .7, b), (w * .93, b + .025), (w * .985, b + .12), (w, b + (s - b) * .48), (w * .992, b + (s - b) * .74), (w * .965, s - .035 - .02 * g), (w * .93, s + .004)]
        c += [((w * .93) * (1 - q) + rr * q + .045 * g * math.sin(q * math.pi), s + h * (q ** .92) * .94) for q in (.25, .5, .75, 1)] if 1 else []
        c += [(rr * .93, s + h * .985 + .003), (rr * .62, tt - .006 + .004), (0, tt + .012)]
        c = np.array(c); L = np.r_[0, np.cumsum(np.hypot(*np.diff(c, axis=0).T))]; L /= L[-1]; x, y = np.interp(u, L, c[:, 0]), np.interp(u, L, c[:, 1])
        for _ in range(1): x[1:-1] = x[1:-1] * .5 + (x[:-2] + x[2:]) * .25; y[1:-1] = y[1:-1] * .5 + (y[:-2] + y[2:]) * .25
        ring.append(np.c_[x, y, np.full(nr, z[i])])
    R0 = np.array(ring); half = nr; full = np.concatenate([R0, R0[:, -2:0:-1] * [-1, 1, 1]], 1); m = full.shape[1]
    # 車頭車尾收圓
    caps = []
    for e, sg in ((0, -1), (ns - 1, 1)):
        c = full[e].mean(0); c[0] = 0; caps.append([c + (full[e] - c) * [q, q, 1] + [0, 0, sg * d] for q, d in ((.97, .035), (.86, .062), (.5, .075))])
    P = np.concatenate([np.array(caps[0][::-1]), full, np.array(caps[1])]); n = len(P); v = P.reshape(-1, 3); f = tris([[i * m + k, (i + 1) * m + k, (i + 1) * m + (k + 1) % m, i * m + (k + 1) % m] for i in range(n - 1) for k in range(m)])
    for i, fl in ((0, 0), (n - 1, 1)): v = np.r_[v, [P[i].mean(0)]]; k0 = len(v) - 1; f += [[k0, i * m + (k + 1) % m, i * m + k] for k in range(m)] if fl else [[k0, i * m + k, i * m + (k + 1) % m] for k in range(m)]
    return outward(v, np.array(f))
def obj(v, f):
    me = bpy.data.meshes.new('m'); me.from_pydata([tuple(p) for p in v], [], [tuple(map(int, t)) for t in f]); me.update(); o = bpy.data.objects.new('o', me); bpy.context.collection.objects.link(o); return o
def evalo(o):
    dg = bpy.context.evaluated_depsgraph_get(); e = o.evaluated_get(dg); m = e.to_mesh(); m.calc_loop_triangles(); v = np.array([p.co[:] for p in m.vertices]); f = np.array([t.vertices[:] for t in m.loop_triangles]); e.to_mesh_clear(); return v, f
def cut(v, f, wheels, r, w):  # 挖出輪拱
    o = obj(v, f)
    for x, z in wheels:
        cv, cf = lathe([(0, -.24), (r, -.24), (r, .24), (0, .24)], 28); cv = cv + [x, r - .035, z]; cv, cf = outward(cv, cf); c = obj(cv, cf); m = o.modifiers.new('b', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.object = c; m.solver = 'EXACT'; c.hide_render = True
    return evalo(o)
def decimate(v, f, n):
    if len(f) <= n: return v, f
    o = obj(v, f); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = n / len(f); return evalo(o)
def crease(v, f, ang=.62):  # 角度大的地方斷開法線,避免塗抹感
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); ar = np.linalg.norm(fn, axis=1); fu = fn / (ar[:, None] + 1e-12); by = [[] for _ in v]
    for i, t in enumerate(f):
        for k in t: by[k].append(i)
    P, N, F, ca = [], [], [], math.cos(ang); seen = {}
    for i, t in enumerate(f):
        q = []
        for k in t:
            a = np.array(by[k]); ok = a[fu[a] @ fu[i] > ca]; key = (k, tuple(ok)); 
            if key not in seen: n = fn[ok].sum(0); seen[key] = len(P); P.append(v[k]); N.append(n / (np.linalg.norm(n) + 1e-12))
            q.append(seen[key])
        F.append(q)
    return np.array(P), np.array(N), np.array(F)
def smoothpoly(p, r=.05, n=4):  # 多邊形圓角
    o = []; p = [np.array(q, float) for q in p]
    for i, q in enumerate(p):
        a, b = p[i - 1] - q, p[(i + 1) % len(p)] - q; la, lb = np.linalg.norm(a), np.linalg.norm(b); k = min(r, la * .45, lb * .45); s, e = q + a / la * k, q + b / lb * k
        for t in np.linspace(0, 1, n): o.append(s * (1 - t) ** 2 + q * 2 * t * (1 - t) + e * t * t)
    return o
def patch(M, bvh, poly, org, col, m, step=.12, off=.008, r=.05):  # 2D 多邊形投影到車身上;org(u,v) → (起點, 方向)
    p = smoothpoly(poly, r); q = []
    for i in range(len(p)): a, b = p[i], p[(i + 1) % len(p)]; k = max(1, int(np.linalg.norm(b - a) / step)); q += [a + (b - a) * t / k for t in range(k)]
    P = np.array(q); n = len(P); lo, hi = P.min(0), P.max(0); inn = []
    for x in np.arange(lo[0] + step * .5, hi[0], step):
        for y in np.arange(lo[1] + step * .5, hi[1], step):
            k = False
            for i in range(n):
                a, b = P[i - 1], P[i]
                if (a[1] > y) != (b[1] > y) and x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]: k = not k
            if k and np.hypot(*(P - [x, y]).T).min() > step * .35: inn.append((x, y))
    vs, _, fs, *_ = geometry.delaunay_2d_cdt([V(a) for a in list(map(tuple, P)) + inn], [], [list(range(n))], 1, 1e-5); v, nn, ok = [], [], []
    for a in vs:
        o, d = org(a[0], a[1]); h = list(bvh.ray_cast(V(o), V(d).normalized())); hit = h[0] is not None; h[1] = -h[1] if hit and h[1].dot(V(d)) > 0 else h[1]; ok.append(hit); v.append(np.array(h[0]) + np.array(h[1]) * off if hit else [0, 0, 0]); nn.append(h[1][:] if hit else (0, 1, 0))
    f = [t for t in fs if all(ok[i] for i in t)]
    if not f: return
    v, nn, f = np.array(v), np.array(nn), np.array(f); g = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); fl = np.einsum('ij,ij->i', g, nn[f[:, 0]]) < 0; f[fl] = f[fl][:, ::-1]; ns = normals(v, f); M.add(v, f, col, m, ns)
def line(M, bvh, pts, org, w=.013, col='#0a0b0d', step=.09):  # 門縫
    q = []
    for a, b in zip(pts, pts[1:]): a, b = np.array(a, float), np.array(b, float); k = max(1, int(np.linalg.norm(b - a) / step)); q += [a + (b - a) * t / k for t in range(k)]
    q.append(np.array(pts[-1], float)); v, N = [], []
    for i, p in enumerate(q):
        d = q[min(i + 1, len(q) - 1)] - q[max(0, i - 1)]; d /= np.linalg.norm(d); s = np.array([-d[1], d[0]]) * w / 2
        for g in (p - s, p + s):
            o, e = org(*g); h = list(bvh.ray_cast(V(o), V(e).normalized()))
            if h[0] is None: return
            if h[1].dot(V(e)) > 0: h[1] = -h[1]
            v.append(np.array(h[0]) + np.array(h[1]) * .005); N.append(h[1][:])
    f = np.array(tris([[i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2] for i in range(len(q) - 1)])); v, N = np.array(v), np.array(N); g = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); fl = np.einsum('ij,ij->i', g, N[f[:, 0]]) < 0; f[fl] = f[fl][:, ::-1]; M.add(v, f, col, DARK, N)
def wheel(M, x, z, r, w, front, lo, rim='#b9c0c8', dish=.02):
    s = 1 if x > 0 else -1; J = (x, r, z, 2 if front else 1); n = 14 if lo else 30; h = w / 2
    def put(v, f, c, m, sm=True):
        v = v * [s, 1, 1]; f = f[:, ::-1] if s < 0 else f; v, f = (v, f) if sm else flat(v, f); M.add(v + [x, r, z], f, c, m, None, J)
    v, f = lathe([(r * .66, h * .86), (r * .72, h), (r * .93, h), (r, h * .72), (r, -h * .72), (r * .93, -h), (r * .6, -h)][::-1], n); put(v, f, '#141518', DARK)
    v, f = lathe([(r * .68, h * .9), (r * .63, h * .82), (r * .6, h * .2)][::-1], n); put(v, f, rim, CHROME); v, f = lathe([(0, h * .1), (r * .62, h * .1)][::-1], n); put(v, f, '#25282d', DARK)
    if not lo:
        v, f = lathe([(0, h * .14), (r * .4, h * .14)][::-1], 18); put(v, f, '#6d737a', CHROME)
        for k in range(10):
            a = k / 10 * math.tau + (k % 2) * .16; v, f = box(.035, r * .56, .042, h * .62, r * .36, 0, .008); v = rot(v, a, 0, 0); put(v, f, rim, CHROME)
        v, f = lathe([(0, h * .86), (r * .1, h * .84), (r * .13, h * .6)][::-1], 12); put(v, f, rim, CHROME)
    else:
        for k in range(5): v, f = box(.03, r * .6, .06, h * .5, r * .34, 0, 0); put(rot(v, k / 5 * math.tau), f, rim, CHROME)

CAR = {
 'sedan': dict(a=2.3, r=.335, wf=-1.42, wb=1.4, tr=.79, top=[(-2.3, .6), (-2.1, .72), (-1.5, .84), (-1.02, .925), (-.92, .95), (-.2, 1.375), (.25, 1.45), (.75, 1.425), (1.55, 1.08), (1.68, 1.06), (2.2, 1.03), (2.3, .9)], belt=[(-2.3, .7), (-1, .9), (.5, .95), (2.3, 1)], bot=[(-2.3, .27), (-1.9, .2), (1.9, .21), (2.3, .3)], w=[(-2.3, .72), (-2.05, .86), (-1.4, .905), (1.5, .915), (2.1, .87), (2.3, .76)], wr=[(-2.3, .8), (-.3, .6), (.4, .635), (1.4, .62), (2.3, .7)],
   win=[[(-.78, .98), (-.18, 1.325), (.2, 1.375), (.2, .985)], [(.27, .985), (.27, 1.38), (.72, 1.36), (1.02, 1.2), (1.02, 1.0)], [(1.09, 1.01), (1.09, 1.17), (1.36, 1.04)]], doors=[[(-.86, .93), (-.9, .5), (-.8, .27)], [(.235, .95), (.235, .3)], [(1.05, .98), (1.05, .72), (.98, .55), (.93, .3)]], ws=[(-.6, .985), (.6, .985), (.5, 1.375), (-.5, 1.375)], rw=[(-.56, 1.1), (.56, 1.1), (.46, 1.37), (-.46, 1.37)]),
 'hatch': dict(a=1.95, r=.32, wf=-1.22, wb=1.26, tr=.74, top=[(-1.95, .62), (-1.78, .78), (-1.3, .9), (-.92, .99), (-.2, 1.44), (.3, 1.53), (1.1, 1.5), (1.55, 1.36), (1.86, 1.02), (1.95, .85)], belt=[(-1.95, .74), (-1, .95), (.5, .99), (1.95, 1.03)], bot=[(-1.95, .28), (-1.6, .21), (1.6, .22), (1.95, .31)], w=[(-1.95, .68), (-1.72, .82), (-1.2, .865), (1.3, .875), (1.75, .84), (1.95, .74)], wr=[(-1.95, .7), (-.3, .58), (.4, .625), (1.5, .6), (1.95, .6)],
   win=[[(-.72, 1.02), (-.16, 1.4), (.24, 1.46), (.24, 1.03)], [(.31, 1.03), (.31, 1.46), (.98, 1.43), (1.12, 1.2), (1.08, 1.05)], [(1.19, 1.07), (1.2, 1.36), (1.42, 1.25), (1.5, 1.09)]], doors=[[(-.8, .97), (-.84, .5), (-.74, .28)], [(.275, .99), (.275, .31)], [(1.15, 1.02), (1.1, .75), (.85, .55), (.8, .31)]], ws=[(-.58, 1.03), (.58, 1.03), (.48, 1.44), (-.48, 1.44)], rw=[(-.54, 1.1), (.54, 1.1), (.44, 1.41), (-.44, 1.41)]),
 'van': dict(a=2.3, r=.33, wf=-1.48, wb=1.42, tr=.79, top=[(-2.3, .72), (-2.2, .95), (-1.82, 1.14), (-1.05, 1.76), (-.6, 1.87), (1.9, 1.87), (2.16, 1.78), (2.28, 1.2), (2.3, .9)], belt=[(-2.3, .85), (-1.7, 1.06), (2.3, 1.1)], bot=[(-2.3, .3), (-1.9, .24), (1.9, .25), (2.3, .33)], w=[(-2.3, .72), (-2.05, .87), (-1.5, .91), (2, .915), (2.3, .85)], wr=[(-2.3, .7), (-1, .68), (0, .75), (2.3, .74)],
   win=[[(-1.55, 1.12), (-.98, 1.64), (-.62, 1.68), (-.62, 1.13)], [(-.53, 1.13), (-.53, 1.69), (.62, 1.69), (.62, 1.13)], [(.71, 1.13), (.71, 1.69), (1.86, 1.66), (1.95, 1.14)]], doors=[[(-1.6, 1.08), (-1.02, .72), (-1, .32)], [(-.575, 1.1), (-.575, .33)], [(.665, 1.1), (.665, .33)], [(-.5, .98), (1.9, .98)]], ws=[(-.64, 1.13), (.64, 1.13), (.55, 1.72), (-.55, 1.72)], rw=[(-.6, 1.2), (.6, 1.2), (.57, 1.7), (-.57, 1.7)]),
 'sport': dict(a=2.22, r=.345, wf=-1.34, wb=1.28, tr=.83, top=[(-2.22, .4), (-2.0, .53), (-1.6, .77), (-1.34, .82), (-1.0, .83), (-.75, .84), (-.05, 1.13), (.3, 1.185), (.7, 1.15), (1.5, .95), (1.95, .93), (2.12, .93), (2.22, .82)], belt=[(-2.22, .5), (-1.4, .78), (-1, .79), (.6, .82), (2.22, .9)], bot=[(-2.22, .17), (-1.8, .13), (1.8, .15), (2.22, .3)], w=[(-2.22, .7), (-1.95, .88), (-1.34, .945), (-.4, .89), (.4, .9), (1.3, .975), (1.9, .93), (2.22, .78)], wr=[(-2.22, .8), (-.3, .5), (.3, .54), (1.4, .5), (2.22, .74)],
   win=[[(-.5, .845), (.02, 1.085), (.42, 1.115), (.42, .86)], [(.49, .865), (.49, 1.1), (.92, .985), (1.1, .9)]], doors=[[(-.72, .78), (-.78, .45), (-.66, .19)], [(.455, .84), (.5, .5), (.3, .19)]], ws=[(-.6, .885), (.6, .885), (.43, 1.13), (-.43, 1.13)], rw=[(-.5, .97), (.5, .97), (.4, 1.115), (-.4, 1.115)]),
 'bus': dict(a=5.25, r=.48, wf=-3.0, wb=2.6, tr=1.05, sm=.05, top=[(-5.25, 2.7), (-5.1, 2.98), (-4.6, 3.05), (4.9, 3.05), (5.25, 2.9)], belt=[(-5.25, 1.2), (5.25, 1.2)], bot=[(-5.25, .32), (5.25, .36)], w=[(-5.25, 1.12), (-4.95, 1.25), (4.95, 1.25), (5.25, 1.18)], wr=[(-5.25, 1.06), (-4.8, 1.17), (4.8, 1.17), (5.25, 1.1)],
   win=[[(-4.3 + i * 1.32, 1.25), (-4.3 + i * 1.32, 2.6), (-3.06 + i * 1.32, 2.6), (-3.06 + i * 1.32, 1.25)] for i in range(7)], doors=[[(-4.36, .4), (-4.36, 2.7), (-3.0, 2.7), (-3.0, 1.2)], [(-5, 1.12), (5, 1.12)]], ws=[(-1.02, 1.12), (1.02, 1.12), (.98, 2.55), (-.98, 2.55)], rw=[(-.85, 1.6), (.85, 1.6), (.82, 2.5), (-.82, 2.5)]),
}
CAR['taxi'] = CAR['police'] = CAR['sedan']
def car(t, lo):
    sp = CAR[t]; M = Mesh(); a, r = sp['a'], sp['r']; big = t == 'bus'; v, f = loft(sp, (22 if lo else 58) + (12 if big and not lo else 0), 13 if lo else 25); W = max(q[1] for q in sp['w']); wh = [(s * (W - .1), z) for s in (-1, 1) for z in (sp['wf'], sp['wb'])]
    full = BVHTree.FromPolygons([tuple(p) for p in v], [tuple(map(int, q)) for q in f])
    if not lo: v, f = cut(v, f, wh, r + (.03 if t == 'sport' else .05), .5)
    b = BVHTree.FromPolygons([tuple(p) for p in v], [tuple(map(int, q)) for q in f]); P, N, F = crease(v, f); M.add(P, F, '#ffffff', PAINT, N)
    st, of = (.3, .02) if lo else (.11, .008); sg = lambda s: (lambda z, y: ((s * 3, y, z), (-s, 0, 0))); fr = lambda x, y: ((x, y, -a - 3), (0, 0, 1)); bk = lambda x, y: ((x, y, a + 3), (0, 0, -1)); up = lambda x, z: ((x, 5, z), (0, -1, 0))
    for s in (-1, 1):
        for w in sp['win']: patch(M, full, w, sg(s), '#0d141c', GLASS, st * .68, of * 1.7, .045)
        if not lo:
            for w in sp['win']: q = smoothpoly(w, .045); line(M, full, q + [q[0]], sg(s), .022, '#17191d')
            for d in sp['doors']: line(M, b, d, sg(s))
    patch(M, full, sp['ws'], fr, '#0d141c', GLASS, st * .68, of * 1.7, .07); patch(M, full, sp['rw'], bk, '#0d141c', GLASS, st * .68, of * 1.7, .07)
    # 車頭車尾:燈、氣壩、車牌
    T = lambda z: float(curve(sp['top'], np.array([z]), .07)[0]); hy, ty = {'sedan': (.62, .84), 'hatch': (.68, .86), 'van': (.8, .95), 'sport': (.5, .75), 'bus': (.72, 1.0)}['sedan' if t in ('taxi', 'police') else t]
    wf = sp['w'][0][1]
    for s in (-1, 1):
        fa = lambda x, y, s=s: ((x + s * 1.2, y, -a - 2), (-s * .6, 0, 1)); ba = lambda x, y, s=s: ((x + s * 1.2, y, a + 2), (-s * .6, 0, -1)); hh = .055 if t != 'bus' else .12; k = wf + .02
        L = [(s * (k - .34), hy - hh * .5), (s * (k + .06), hy - hh * .2), (s * (k + .1), hy + hh * 1.5), (s * (k - .3), hy + hh * .8)]; big2 = [(s * abs(x) + (s * .025 if abs(x) > k - .1 else -s * .025), y + (.022 if y > hy else -.022)) for x, y in L]
        patch(M, full, big2, fa, '#1a1d22', DARK, st * .7, of * .8, .03); patch(M, full, L, fa, '#f4f8ff', HEAD, st * .7, of * 1.8, .03)
        R = [(s * (k - .36), ty - hh * .7), (s * (k + .08), ty - hh), (s * (k + .1), ty + hh * 1.1), (s * (k - .36), ty + hh * .8)] if t != 'bus' else [(s * .92, .85), (s * 1.12, .85), (s * 1.12, 1.35), (s * .92, 1.35)]; patch(M, full, R, ba, '#c0161a', TAIL, st * .7, of * 1.4, .03)
    gy = hy - .1; g = [(-.5, gy - .2), (.5, gy - .2), (.56, gy - .05), (.5, gy + .02), (-.5, gy + .02), (-.56, gy - .05)]
    if t == 'bus': g = [(-.8, .5), (.8, .5), (.8, .62), (-.8, .62)]
    patch(M, full, g, fr, '#0c0d10', DARK, st, of, .03); patch(M, full, [(-.72, .3), (.72, .3), (.66, .39), (-.66, .39)], fr, '#101216', DARK, st, of, .02); patch(M, full, [(-.7, .31), (.7, .31), (.64, .45), (-.64, .45)], bk, '#15171b', DARK, st, of, .02)
    for y, o in ((hy - .19, fr), (ty - .17, bk)): patch(M, full, [(-.19, y - .05), (.19, y - .05), (.19, y + .05), (-.19, y + .05)], o, '#eef0ee', FIX, .3, of * 2.4, .012)
    if not lo:
        for y in (gy - .13, gy - .07): line(M, full, [(-.5, y), (.5, y)], fr, .012, '#5d646c')
        if t != 'bus':
            hz = sp['ws'][0][1]; z0 = {'sedan': -.98, 'hatch': -.97, 'van': -1.85, 'sport': -.86}['sedan' if t in ('taxi', 'police') else t]; line(M, full, [(-.74, z0), (-.7, -a + .3), (.7, -a + .3), (.74, z0)], up); line(M, full, [(-.62, ty - .3), (-.64, ty + .12), (.64, ty + .12), (.62, ty - .3), (-.62, ty - .3)], bk, .012)
        for s in (-1, 1):
            for w in sp['doors'][1:] if t != 'bus' else []: v, f = box(.022, .026, .17, 0, 0, 0, .006); x, y = w[0][0] - .16, sp['win'][0][0][1] - .13; h = full.ray_cast(V((s * 3, y, x)), V((-s, 0, 0))); M.add(v + (np.array(h[0]) + [s * .012, 0, 0]), f, '#ffffff', PAINT)
    # 底盤、後照鏡、輪子
    v, f = box(W * 1.55, .16, a * 1.7, 0, sp['bot'][1][1] + .12, 0, 0); M.add(v, f, '#0b0c0e', DARK)
    mx, my, mz = W * .985, sp['win'][0][0][1] + .05, sp['win'][0][0][0] + .1
    for s in (-1, 1):
        if t == 'bus': v, f = box(.1, .42, .16, s * 1.4, 2.25, -5.2, .03); M.add(v, f, '#1b1d22', DARK); continue
        v, f = box(.17, .115, .1, s * (mx + .06), my, mz, .03, 0, s * .25); M.add(v, f, '#ffffff', PAINT); v, f = box(.13, .08, .02, s * (mx + .06), my, mz + .055, 0, 0, s * .25); M.add(v, f, '#9fb0c0', CHROME)
    for x, z in wh: wheel(M, x, z, r, .22 if not big else .3, z < 0, lo, '#c3c9d0' if t != 'bus' else '#8e959c')
    top = max(q[1] for q in sp['top'])
    if t == 'taxi': v, f = box(.52, .15, .2, 0, top + .1, .3, .03); M.add(v, f, '#ffe27a', HEAD)
    if t == 'police':
        v, f = box(1.1, .05, .26, 0, top + .03, .3, .01); M.add(v, f, '#1b1d22', DARK)
        for s, m, c in ((-1, RED, '#ff2a2a'), (1, BLUE, '#2a5cff')): v, f = box(.5, .1, .24, s * .27, top + .1, .3, .03); M.add(v, f, c, m)
        for s in (-1, 1): patch(M, full, [(-1.5, .62), (1.6, .62), (1.75, .76), (-1.7, .76)], sg(s), '#1d4fa8', FIX, st, of * .7, .02)
    if t == 'sport':
        for s in (-1, 1): v, f = box(.04, .16, .16, s * .62, 1.0, 2.0, .01); M.add(v, f, '#15171b', DARK); v, f = lathe([(.05, 0), (.05, .1), (.035, .1), (.035, 0)], 12, 'z'); M.add(v + [s * .45, .3, 2.2], f, '#c3c9d0', CHROME)
        v, f = box(1.62, .03, .26, 0, 1.1, 2.04, .012, .1); M.add(v, f, '#ffffff', PAINT)
    if t == 'bus':
        patch(M, full, [(-.85, 2.68), (.85, 2.68), (.85, 2.92), (-.85, 2.92)], fr, '#ffb12a', HEAD, .2, of * 1.5, .02); v, f = box(1.7, .22, 2.6, 0, 3.14, 1.4, .06); M.add(v, f, '#e6e9ea', FIX)
        for s in (-1, 1): patch(M, full, [(-5, .8), (5, .8), (5, 1.05), (-4.4, 1.05)], sg(s), '#2aa36b', FIX, st * 2, of * .8, .03)
    return M

# ---------- SDF:人、機車 ----------
class S:  # 距離場的小工具
    def __init__(s, fn, lo, hi): s.fn, s.lo, s.hi = fn, np.array(lo, float), np.array(hi, float)
def L2(p): return np.sqrt((p * p).sum(-1))
def cap(a, b, ra, rb=None):
    a, b = np.array(a, float), np.array(b, float); rb = ra if rb is None else rb
    def g(p): d = b - a; t = np.clip(((p - a) @ d) / (d @ d), 0, 1); return L2(p - a - t[..., None] * d) - (ra + (rb - ra) * t)
    return S(g, np.minimum(a, b) - max(ra, rb), np.maximum(a, b) + max(ra, rb))
def ell(c, r): c, r = np.array(c, float), np.array(r, float); return S(lambda p: (lambda k0, k1: k0 * (k0 - 1) / (k1 + 1e-9))(L2((p - c) / r), L2((p - c) / r ** 2)), c - r, c + r)
def rb(c, h, r, rx=0):
    c, h = np.array(c, float), np.array(h, float) - r; e = np.linalg.norm(h + r)
    def g(p): q = p - c; q = np.stack([q[..., 0], q[..., 1] * math.cos(rx) + q[..., 2] * math.sin(rx), -q[..., 1] * math.sin(rx) + q[..., 2] * math.cos(rx)], -1); d = np.abs(q) - h; return L2(np.maximum(d, 0)) + np.minimum(d.max(-1), 0) - r
    return S(g, c - e, c + e)
def un(k, *s):
    def g(p):
        d = s[0].fn(p)
        for q in s[1:]: e = q.fn(p); h = np.clip(.5 + .5 * (e - d) / k, 0, 1); d = e + (d - e) * h - k * h * (1 - h)
        return d
    return S(g, np.min([q.lo for q in s], 0), np.max([q.hi for q in s], 0))
def sub(k, a, b): return S(lambda p: (lambda d, e: (lambda h: d + (-e - d) * h + k * h * (1 - h))(np.clip(.5 - .5 * (d + e) / k, 0, 1)))(a.fn(p), b.fn(p)), a.lo, a.hi)
def below(a, y, s=1, ax=1): return S(lambda p: np.maximum(a.fn(p), s * (p[..., ax] - y)), a.lo, a.hi)
def shell(a, t): return S(lambda p: np.abs(a.fn(p)) - t, a.lo - t, a.hi + t)
def both(s): return lambda f: un(1e-4, f(-1), f(1)) if s else f(1)
def mesh(s, h, n):  # surface nets + 減面
    lo, hi = s.lo - h * 2.5, s.hi + h * 2.5; N = np.ceil((hi - lo) / h).astype(int) + 1; g = np.stack(np.meshgrid(*[lo[i] + np.arange(N[i]) * h for i in range(3)], indexing='ij'), -1); d = s.fn(g); sg = d < 0; cnt = np.zeros(tuple(N - 1)); pos = np.zeros(tuple(N - 1) + (3,)); base = np.stack(np.meshgrid(*[np.arange(k - 1) for k in N], indexing='ij'), -1)
    C = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]; at = lambda A, c: A[tuple(slice(c[i], N[i] - 1 + c[i]) for i in range(3))]
    for a in C:
        for ax in range(3):
            if a[ax]: continue
            b = tuple(a[i] + (i == ax) for i in range(3)); da, db = at(d, a), at(d, b); x = (da < 0) != (db < 0); t = np.where(x, da / np.where(x, da - db, 1), 0); q = np.zeros(pos.shape); q += a; q[..., ax] += t; pos += q * x[..., None]; cnt += x
    act = cnt > 0; idx = -np.ones(act.shape, int); idx[act] = np.arange(act.sum()); v = lo + (base[act] + pos[act] / cnt[act][:, None]) * h; F = []
    for ax in range(3):
        u, w = [(1, 2), (2, 0), (0, 1)][ax]; A0 = [slice(1, N[i] - 1) for i in range(3)]; A0[ax] = slice(0, N[ax] - 1); B = list(A0); B[ax] = slice(1, N[ax]); x = sg[tuple(A0)] != sg[tuple(B)]; I = np.argwhere(x); I[:, u] += 1; I[:, w] += 1; o = lambda du, dw: idx[tuple((I - np.eye(3, dtype=int)[u] * du - np.eye(3, dtype=int)[w] * dw).T)]; q = np.stack([o(1, 1), o(0, 1), o(0, 0), o(1, 0)], 1); fl = ~sg[tuple(A0)][x]; q[fl] = q[fl][:, ::-1]; F.append(q)
    f = np.array(tris(np.concatenate(F))); f = f[(f >= 0).all(1)]; v, f = decimate(v, f, n); e = .004; nn = np.stack([s.fn(v + np.eye(3)[i] * e) - s.fn(v - np.eye(3)[i] * e) for i in range(3)], -1); return (*outward(v, f), nn / (np.linalg.norm(nn, axis=1, keepdims=True) + 1e-9))
def person(kind, lo):  # 站姿,手垂在兩側;關節資料 j = (0 身 1 左腿 2 右腿 3 左手 4 右手, 上段權重, 下段權重, 0)
    M = Mesh(); k = .35 if lo else 1; h = .02 if lo else .0105; HIP, KNEE, SH, EL = .9, .5, 1.36, 1.1; X = {1: -.098, 2: .098}; AX = {3: -.215, 4: .215}; ss = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1))
    def leg(i): return lambda v: np.c_[np.full(len(v), i), ss((HIP + .06 - v[:, 1]) / .12), ss((KNEE + .05 - v[:, 1]) / .1), np.zeros(len(v))]
    def arm(i): return lambda v: np.c_[np.full(len(v), i), ss((np.abs(v[:, 0]) - .13) / .07), ss((EL + .045 - v[:, 1]) / .09), np.zeros(len(v))]
    HD = [True]  # 頭部零件統一放大一點、往下收,比例比較可愛
    def put(s, col, m, n, J=None, hh=1):
        v, f, nn = mesh(s, h * hh, max(24, int(n * k))); v = (v - [0, 1.5, 0]) * 1.24 + [0, 1.462, 0] if HD[0] else v; M.add(v, f, col, m, nn, J(v) if J else None)
    girl, ale = kind == 'girl', kind == 'ale'; pants, coat = {'ale': '#27324a', 'boy': '#2b3040', 'girl': '#3a3f58'}[kind], '#ffffff'
    # 頭:臉、耳、鼻
    put(un(.025, ell((0, 1.645, -.005), (.079, .105, .092)), ell((0, 1.598, -.028), (.058, .062, .062)), ell((0, 1.622, -.098), (.011, .018, .016)), ell((-.081, 1.632, .008), (.012, .024, .016)), ell((.081, 1.632, .008), (.012, .024, .016)), cap((0, 1.55, .012), (0, 1.45, .02), .04, .046)), '#e8b48c', SKIN, 620)
    for s in (-1, 1):
        put(ell((s * .031, 1.647, -.088), (.0125, .0105, .008)), '#1c1a1e', FIX, 40, None, .5); put(cap((s * .018, 1.672, -.092), (s * .046, 1.673, -.084), .0042), '#2a201c', FIX, 30, None, .5)
    put(cap((-.015, 1.584, -.087), (.015, 1.584, -.087), .0045), '#b5655a', FIX, 30, None, .5)
    if ale:
        hel = sub(.012, shell(ell((0, 1.672, .008), (.127, .135, .142)), .011), rb((0, 1.6, -.16), (.1, .078, .12), .03)); put(below(hel, 1.565, -1), '#ff7a1c', FIX, 900); put(below(below(shell(ell((0, 1.672, .004), (.14, .146, .158)), .0085), 1.705, -1), -.075, 1, 2), '#141a22', GLASS, 260); put(cap((-.115, 1.6, -.0), (0, 1.545, -.05), .008), '#23262b', DARK, 40, None, .7); put(cap((.115, 1.6, -.0), (0, 1.545, -.05), .008), '#23262b', DARK, 40, None, .7); put(rb((0, 1.79, .01), (.018, .012, .11), .008, -.0), '#fff3e2', FIX, 40)
    elif girl: put(un(.03, sub(.02, ell((0, 1.672, .012), (.098, .108, .112)), rb((0, 1.6, -.13), (.066, .085, .075), .03)), cap((0, 1.62, .07), (0, 1.38, .095), .07, .045), cap((-.082, 1.64, .02), (-.082, 1.46, .02), .026, .012), cap((.082, 1.64, .02), (.082, 1.46, .02), .026, .012)), '#3a2620', 10, 760)
    else: put(un(.02, sub(.015, ell((0, 1.68, .012), (.094, .1, .108)), rb((0, 1.59, -.12), (.07, .098, .09), .03)), ell((.02, 1.75, -.05), (.06, .03, .05))), '#241c1a', 10, 420)
    # 上衣
    HD[0] = False
    body = un(.05, cap((0, 1.28, .005), (0, 1.0, .0), .132, .118), cap((-.135, 1.368, .004), (.135, 1.368, .004), .066), ell((0, 1.27, -.012), (.168, .13, .118)), ell((0, .96, .0), (.166, .1, .122) if not girl else (.14, .1, .112)))
    if ale: body = un(.04, body, ell((0, .89, .005), (.182, .12, .14)), ell((0, 1.44, .04), (.105, .055, .085)))
    put(below(body, .85 if ale else .985 if girl else .925, -1), coat, PAINT, 900)
    if ale:
        put(cap((0, 1.45, -.112), (0, .9, -.135), .007), '#e9eef2', FIX, 50, None, .7)
        for y in (1.12,): put(S(lambda p: np.maximum(body.fn(p) - .004, np.abs(p[..., 1] - y) - .02), body.lo, body.hi), '#eaf6c8', CHROME, 260)
        put(rb((0, 1.23, .255), (.2, .2, .135), .03), '#ffb52e', FIX, 260); put(rb((0, 1.425, .255), (.207, .016, .142), .012), '#2b2e36', FIX, 90); put(rb((0, 1.24, .391), (.13, .07, .004), .003), '#fff6e0', FIX, 40, None, .6)
        for s in (-1, 1): put(cap((s * .11, 1.43, .06), (s * .125, 1.2, -.115), .017), '#2b2e36', FIX, 80)
    if not girl: put(ell((0, .9, 0), (.152, .1, .112)), pants, 9, 160)
    for i in (1, 2):
        x = X[i]; put(un(.03, cap((x, .9 if not girl else .76, 0), (x, .52, -.006), .083 if not girl else .07, .062), cap((x, .52, -.006), (x, .12, .012), .06, .045)), pants if not girl else '#e8b48c', 9 if not girl else SKIN, 420, leg(i)); put(below(un(.03, ell((x, .05, -.05), (.05, .056, .135)), cap((x, .1, .015), (x, .06, .025), .05, .052)), .004, -1), '#e8e4da' if not ale else '#d8dde2', FIX, 200, leg(i)); put(rb((x, .014, -.04), (.052, .014, .132), .011), '#3a3d44', DARK, 60, leg(i))
    if girl: put(below(un(.02, cap((0, 1.0, 0), (0, .62, 0), .118, .225)), .64, -1), pants, 9, 300)
    for i in (3, 4):
        x = AX[i]; s = np.sign(x); put(un(.025, cap((x * .84, SH - .004, .002), (x * 1.1, EL, .006), .063, .05), cap((x * 1.1, EL, .006), (x * 1.17, .875, -.02), .05, .04)), coat, PAINT, 340, arm(i)); put(un(.012, ell((x * 1.19, .815, -.03), (.024, .05, .038)), cap((x * 1.18, .835, -.055), (x * 1.16, .79, -.07), .011)), '#2b2e36' if ale else '#e8b48c', FIX if ale else SKIN, 140, arm(i))
    return M
def scooter(lo):
    M = Mesh(); k = .3 if lo else 1; h = .022 if lo else .0125
    def put(s, col, m, n, hh=1): v, f, nn = mesh(s, h * hh, max(24, int(n * k))); M.add(v, f, col, m, nn)
    put(un(.05, rb((0, .66, -.52), (.17, .28, .055), .05, -.3), ell((0, .52, -.62), (.12, .17, .15)), rb((0, .36, -.2), (.15, .045, .33), .04)), '#ffffff', PAINT, 900)  # 前盾 + 踏板
    put(un(.07, ell((0, .56, .42), (.165, .2, .4)), ell((0, .62, .72), (.14, .12, .3)), rb((0, .5, .2), (.14, .17, .08), .06)), '#ffffff', PAINT, 900)
    put(rb((0, .417, -.2), (.125, .012, .26), .01), '#1c1e22', DARK, 60); put(un(.05, ell((0, .775, .28), (.14, .055, .25)), ell((0, .8, .62), (.125, .055, .22))), '#23201f', DARK, 420)
    put(un(.05, ell((0, .985, -.5), (.15, .095, .12)), cap((0, .9, -.52), (0, .7, -.56), .06, .07)), '#ffffff', PAINT, 520); put(ell((0, .985, -.605), (.082, .062, .035)), '#f6faff', HEAD, 160); put(ell((0, .985, -.592), (.097, .075, .035)), '#c3c9d0', CHROME, 120)
    for s in (-1, 1):
        put(ell((s * .12, .7, -.6), (.035, .025, .03)), '#ffb12a', FIX, 60); v, f = tube([(s * .1, 1.0, -.47), (s * .24, 1.03, -.45), (s * .33, 1.01, -.4)], .016); M.add(v, f, '#c3c9d0', CHROME); v, f = tube([(s * .27, 1.025, -.44), (s * .355, 1.0, -.385)], .023); M.add(v, f, '#17181b', DARK); v, f = tube([(s * .24, 1.03, -.45), (s * .29, 1.2, -.44)], .007, 5); M.add(v, f, '#c3c9d0', CHROME); put(ell((s * .3, 1.24, -.44), (.062, .042, .016)), '#2a2d32', DARK, 80); v, f = lathe([(0, 0), (.045, 0)], 14, 'z'); M.add(v * [1.2, .8, 1] + [s * .3, 1.24, -.422], f, '#a9bccc', CHROME); v, f = tube([(s * .08, .42, -.62), (s * .085, .25, -.67)], .024); M.add(v, f, '#c3c9d0', CHROME)
    put(un(.03, ell((0, .43, -.68), (.085, .09, .2))), '#ffffff', PAINT, 260); put(ell((0, .66, 1.0), (.085, .05, .035)), '#d01a1a', TAIL, 100); v, f = box(.2, .13, .012, 0, .47, .97, .004, -.25); M.add(v, f, '#f2f4f2', FIX); put(rb((0, .3, .35), (.09, .1, .22), .05), '#3a3d42', DARK, 160); v, f = tube([(.13, .3, .3), (.15, .28, .6), (.15, .33, .92)], [.03, .045, .05], 9); M.add(v, f, '#8d949b', CHROME); v, f = tube([(-.12, .9, .82), (-.12, .86, .98), (.12, .86, .98), (.12, .9, .82)], .012, 5); M.add(v, f, '#c3c9d0', CHROME)
    for z, fr in ((-.68, 1), (.6, 0)): two(M, z, .245, .1, fr, lo)
    return M
def two(M, z, r, w, front, lo, rim='#b9c0c8'):
    J = (0, r, z, 2 if front else 1); n = 14 if lo else 28; h = w / 2; v, f = lathe([(r * .7, h * .7), (r * .86, h), (r, h * .45), (r, -h * .45), (r * .86, -h), (r * .7, -h * .7)][::-1], n); M.add(v + [0, r, z], f, '#141518', DARK, None, J)
    if w > .06: v, f = lathe([(0, h * .5), (r * .3, h * .4), (r * .72, h * .7), (r * .72, -h * .7), (r * .3, -h * .4), (0, -h * .5)][::-1], n); M.add(v + [0, r, z], f, rim, CHROME, None, J)
    for k in range(6 if w > .06 else 9): v, f = box(w * .8 if w > .06 else .008, r * 1.4, .03 if w > .06 else .006, 0, 0, 0, 0); M.add(rot(v, k / (6 if w > .06 else 9) * math.pi) + [0, r, z], f, rim if w <= .06 else '#80878e', CHROME, None, J)
def bike(lo):
    M = Mesh(); r = .33; two(M, -.55, r, .045, 1, lo); two(M, .5, r, .045, 0, lo); P = dict(bb=(0, .3, .05), st=(0, .86, .2), hd=(0, .84, -.36), hb=(0, .62, -.42), rr=(0, r, .5), ff=(0, r, -.55))
    for a, b, w in (('bb', 'st', .018), ('bb', 'hb', .024), ('hd', 'st', .02), ('bb', 'rr', .012), ('st', 'rr', .01), ('hd', 'hb', .022), ('hb', 'ff', .015)): v, f = tube([P[a], P[b]], w, 6 if lo else 9); M.add(v, f, '#ffffff', PAINT)
    v, f = tube([(-.28, 1.0, -.3), (-.1, 1.02, -.42), (.1, 1.02, -.42), (.28, 1.0, -.3)], .014); M.add(v, f, '#22252a', DARK); v, f = tube([(0, .84, -.36), (0, 1.02, -.41)], .015); M.add(v, f, '#c3c9d0', CHROME); v, f = box(.17, .06, .27, 0, .92, .22, .025); M.add(v, f, '#22201f', DARK); v, f = box(.3, .2, .24, 0, .86, -.6, .02); M.add(v, f, '#5b626b', DARK); v, f = lathe([(.09, .0), (.09, .012), (0, .012)], 16); M.add(v + [.05, .3, .05], f, '#8d949b', CHROME); v, f = box(.07, .05, .02, 0, .7, .45, .008); M.add(v, f, '#d01a1a', TAIL); v, f = box(.06, .06, .05, 0, .72, -.7, .01); M.add(v, f, '#f6faff', HEAD); return M
def heli(lo):
    M = Mesh(); k = .3 if lo else 1; h = .06 if lo else .038
    def put(s, col, m, n, hh=1): v, f, nn = mesh(s, h * hh, max(30, int(n * k))); M.add(v, f, col, m, nn)
    hull = un(.25, ell((0, 1.45, -.5), (.82, .82, 1.55)), ell((0, 1.6, .7), (.62, .62, 1.1)), cap((0, 1.75, 1.2), (0, 2.0, 4.6), .34, .11)); put(hull, '#ffffff', PAINT, 2600); g = S(lambda p: np.maximum(np.maximum(np.maximum(hull.fn(p) - .035, -hull.fn(p) - .03), 1.25 - p[..., 1] - np.minimum(0, p[..., 2] + .95) * .28), np.maximum(p[..., 2] - .42, np.maximum(np.where(np.abs(p[..., 2] + .42) < .045, 1, -1) * .03, np.where((np.abs(p[..., 0]) < .03) & (p[..., 2] < -.9), 1, -1) * .03))), hull.lo, hull.hi); g = S(lambda p, q=g: np.maximum(q.fn(p), p[..., 1] - 2.02), g.lo, g.hi); put(g, '#0d141c', GLASS, 2000, .62)
    put(rb((0, 2.35, .25), (.34, .2, .62), .14), '#ffffff', PAINT, 300); put(un(.03, rb((0, 2.35, 4.5), (.035, .52, .22), .03, .35), rb((0, 1.98, 4.2), (.62, .025, .16), .02)), '#ffffff', PAINT, 400)
    for s in (-1, 1):
        v, f = tube([(s * .95, .22, -1.55), (s * .95, .08, -1.25), (s * .95, .08, 1.2)], .045); M.add(v, f, '#c3c9d0', CHROME)
        for z in (-.8, .7): v, f = tube([(s * .95, .1, z), (s * .55, .85, z)], .03); M.add(v, f, '#c3c9d0', CHROME)
    v, f = tube([(0, 2.4, .25), (0, 2.85, .25)], .06); M.add(v, f, '#8d949b', CHROME); J = (0, 2.86, .25, 3)
    for a in range(3): v, f = box(4.6, .03, .22, 2.35, 0, 0, .01); M.add(rot(v, 0, a / 3 * math.tau) + [0, 2.86, .25], f, '#2a2d32', DARK, None, J)
    v, f = lathe([(0, .1), (.14, .06), (.17, -.08), (0, -.08)], 14, 'y'); M.add(v + [0, 2.86, .25], f, '#8d949b', CHROME, None, J)
    for a in range(4): v, f = box(.02, .5, .08, 0, .27, 0, 0); M.add(rot(v, a / 4 * math.tau) + [.12, 2.35, 4.62], f, '#2a2d32', DARK, None, (.12, 2.35, 4.62, 4))
    put(ell((0, .75, -1.35), (.12, .1, .12)), '#f6faff', HEAD, 90, .6); put(ell((0, 2.9, 4.62), (.06, .06, .06)), '#ff2a2a', RED, 60, .6); return M

# ---------- 烘 AO、打包 ----------
rnd = np.random.default_rng(5); H = rnd.normal(size=(900, 3)); H /= np.linalg.norm(H, axis=1, keepdims=True)
def bake(M, ground=True, rays=36, R=1.1):
    p, n, c, m, j, f = M.arr(); still = (j[:, 3] == 0); b = BVHTree.FromPolygons([tuple(q) for q in p], [tuple(map(int, t)) for t in f]); ao = np.ones(len(p)); cache = {}
    for i in range(len(p)):
        key = tuple(np.round(np.r_[p[i] * 60, n[i] * 3]).astype(int))
        if key in cache: ao[i] = cache[key]; continue
        d = H[(i * 37) % 860:][:rays]; d = np.where((d @ n[i])[:, None] < 0, -d, d); o = V(p[i] + n[i] * .012); s = 0; tot = 0
        for q in d:
            w = q @ n[i]; tot += w; h = b.ray_cast(o, V(q), R); t = h[3] if h[0] is not None else 9
            if ground and q[1] < -.02: t = min(t, max(0, o.y) / -q[1])
            s += w * min(1, (t / R) ** .7)
        ao[i] = cache[key] = s / max(tot, 1e-6) if tot == tot else .6
    return p, n, c, m, j, f, ao
MODELS = {**{t: (lambda lo, t=t: car(t, lo)) for t in CAR}, 'scooter': scooter, 'bike': bike, 'heli': heli, **{'p_' + q: (lambda lo, q=q: person(q, lo)) for q in ('ale', 'boy', 'girl')}}
head, blob = {}, b''
for name, fn in MODELS.items():
    if ONLY and name not in ONLY: continue
    for lo in (False, True):
        for o in list(bpy.data.objects): bpy.data.objects.remove(o)
        for q in list(bpy.data.meshes): bpy.data.meshes.remove(q)
        p, n, c, m, j, f, ao = bake(fn(lo), name != 'heli', 14 if lo else 30); person_ = name.startswith('p_'); V0 = len(p)
        parts = [np.round(p * 2000 if name not in ('bus', 'heli') else p * 2000).clip(-32767, 32767).astype('<i2'), np.zeros((V0, 1), '<i2')]; pos = np.concatenate(parts, 1).tobytes(); nor = np.c_[np.round(n * 127), np.zeros(V0)].astype('i1').tobytes(); col = np.c_[c, np.round(ao * 255)].astype('u1').tobytes(); jj = (j * [1, 1, 1, 1] if person_ else j); jt = np.round(np.c_[jj[:, 0], jj[:, 1] * 255, jj[:, 2] * 255, m] if person_ else np.c_[jj * [1000, 1000, 1000, 1], ]).astype('<i2').tobytes(); mt = np.c_[m, np.zeros((V0, 3))].astype('u1').tobytes(); ix = f.astype('<u2' if V0 < 65536 else '<u4').tobytes(); ix += b'\0' * (-len(ix) % 4)
        head[name + ('_lo' if lo else '')] = dict(v=V0, i=int(f.size), o=len(blob)); blob += pos + nor + col + jt + mt + ix; print('MODEL', name, 'lo' if lo else 'hi', V0, len(f), 'AO %.2f' % ao.mean(), flush=True)
h = json.dumps(head).encode(); h += b' ' * (-len(h) % 4); open(OUT, 'wb').write(struct.pack('<I', len(h)) + h + blob); print('SIZE', len(blob))
