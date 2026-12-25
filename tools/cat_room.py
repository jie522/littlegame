# 貓咪日常的房間:用 Blender(bpy)建客廳。手繪風是平塗加描線,只要形狀,每個頂點記「哪種材質、哪個物件」,顏色在 cat3d.js 的 PAL
# 用法:python tools/cat_room.py <輸出資料夾>  → cat_room.bin、cat_art.webp(牆上三張畫)
# 座標跟遊戲一樣(x 右、y 上、z 朝鏡頭;1 單位約 28 公分),B() 轉成 Blender 的座標
import bpy, bmesh, math, sys, os, random
from mathutils import Vector, Matrix, noise
OUT = sys.argv[1]; FAST = len(sys.argv) > 2 and sys.argv[2] == '1'; os.makedirs(OUT, exist_ok=True); random.seed(4)
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.render.threads_mode = 'FIXED'; sc.render.threads = 3
B = lambda x, y, z: Vector((x, -z, y)); GROUPS = {'a': [], 'b': [], 'c': []}
hexc = lambda h: tuple(((int(h[i:i + 2], 16) / 255 + .055) / 1.055) ** 2.4 if int(h[i:i + 2], 16) > 10 else int(h[i:i + 2], 16) / 255 / 12.92 for i in (1, 3, 5)) + (1,)


def mat(name, c1, c2=None, scale=8, kind='noise', bump=0., stretch=(1, 1, 1), detail=6, emit=0, trans=0):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; N = nt.nodes; L = nt.links; p = N.get('Principled BSDF'); p.inputs['Roughness'].default_value = .8; p.inputs['Specular IOR Level'].default_value = .15
    c2 = c2 or c1; tc = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = stretch; L.new(tc.outputs['Object'], mp.inputs['Vector']); mix = N.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.inputs[6].default_value = hexc(c1); mix.inputs[7].default_value = hexc(c2)
    if kind == 'wave': t = N.new('ShaderNodeTexWave'); t.inputs['Scale'].default_value = scale; t.inputs['Distortion'].default_value = 1.2; fac = t.outputs['Fac']
    elif kind == 'planks':  # 木地板:磚塊紋排木條,每條顏色不同,再疊拉長的木紋
        t = N.new('ShaderNodeTexBrick'); t.offset = .37; t.inputs['Scale'].default_value = 1; t.inputs['Brick Width'].default_value = 4.6; t.inputs['Row Height'].default_value = .52; t.inputs['Mortar Size'].default_value = .006; t.inputs['Color1'].default_value = (0, 0, 0, 1); t.inputs['Color2'].default_value = (1, 1, 1, 1); t.inputs['Mortar'].default_value = (.0, .0, .0, 1); L.new(mp.outputs[0], t.inputs['Vector'])
        n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 2.2; n.inputs['Detail'].default_value = 9; n.inputs['Distortion'].default_value = .6; m2 = N.new('ShaderNodeMapping'); m2.inputs['Scale'].default_value = (.35, 7, 1); L.new(tc.outputs['Object'], m2.inputs['Vector']); sep = N.new('ShaderNodeVectorMath'); sep.operation = 'MULTIPLY_ADD'; L.new(t.outputs['Color'], sep.inputs[0]); sep.inputs[1].default_value = (9, 5, 3); L.new(m2.outputs[0], sep.inputs[2]); L.new(sep.outputs[0], n.inputs['Vector'])
        a = N.new('ShaderNodeMath'); a.operation = 'MULTIPLY_ADD'; L.new(n.outputs['Fac'], a.inputs[0]); a.inputs[1].default_value = 1.5; b = N.new('ShaderNodeMath'); b.operation = 'MULTIPLY_ADD'; sx = N.new('ShaderNodeSeparateColor'); L.new(t.outputs['Color'], sx.inputs[0]); L.new(sx.outputs[0], b.inputs[0]); b.inputs[1].default_value = .42; b.inputs[2].default_value = -.5; L.new(b.outputs[0], a.inputs[2]); L.new(a.outputs[0], mix.inputs[0]); mo = N.new('ShaderNodeMix'); mo.data_type = 'RGBA'; L.new(t.outputs['Fac'], mo.inputs[0]); L.new(mix.outputs[2], mo.inputs[6]); mo.inputs[7].default_value = hexc('#4a2f1c'); L.new(mo.outputs[2], p.inputs['Base Color']); return m
    else: t = N.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = scale; t.inputs['Detail'].default_value = detail; fac = t.outputs['Fac']
    L.new(mp.outputs[0], t.inputs['Vector']); mr = N.new('ShaderNodeMapRange'); mr.inputs[1].default_value = .3; mr.inputs[2].default_value = .7; L.new(fac, mr.inputs[0]); L.new(mr.outputs[0], mix.inputs[0]); L.new(mix.outputs[2], p.inputs['Base Color'])
    if bump: bn = N.new('ShaderNodeBump'); bn.inputs['Strength'].default_value = bump; bn.inputs['Distance'].default_value = .03; L.new(fac, bn.inputs['Height']); L.new(bn.outputs[0], p.inputs['Normal'])
    if emit: p.inputs['Emission Color'].default_value = hexc(c1); p.inputs['Emission Strength'].default_value = emit
    if trans: p.inputs['Transmission Weight'].default_value = 0; p.inputs['Subsurface Weight'].default_value = 0
    return m


M = {k: mat(k, *v[0], **v[1]) for k, v in {
    'floor': (('#b98a5c', '#7d5433'), dict(kind='planks')), 'wall': (('#e6dfd3', '#e2dacd'), dict(scale=3)), 'wain': (('#f4efe6',), {}), 'ceil': (('#f7f3ec',), {}),
    'rug': (('#d3c8b4', '#c4b7a0'), dict(scale=9)), 'rug2': (('#b0705f', '#a26353'), dict(scale=12)), 'rug3': (('#64857a', '#587a6e'), dict(scale=12)), 'rug4': (('#e6dece', '#dbd1be'), dict(scale=9)),
    'sofa': (('#8ba698', '#7f9b8d'), dict(scale=5)), 'pil1': (('#ead0ae', '#e2c49e'), dict(scale=6)), 'pil2': (('#d58a6d', '#ca7b5d'), dict(scale=6)), 'throw': (('#f1e9dc', '#e8dece'), dict(scale=5)), 'pipe': (('#6d897b',), {}),
    'wood': (('#b07d4f', '#8f6039'), dict(scale=5, stretch=(1, 9, 9))), 'dark': (('#5b4230', '#46301f'), dict(scale=5, stretch=(1, 9, 9))), 'sisal': (('#dcc398', '#cdb183'), dict(scale=8)), 'plush': (('#efe7da', '#e5dac9'), dict(scale=9)),
    'leaf': (('#4f8a4c', '#2f6236'), dict(scale=2)), 'leaf2': (('#86a95c', '#567f3d'), dict(scale=2)), 'pot': (('#c97050', '#b35f42'), dict(scale=4)), 'pot2': (('#f2ede6', '#e4dcd2'), dict(scale=3)), 'soil': (('#4a3527', '#35251a'), dict(scale=30)),
    'curt': (('#f1e8d8', '#ebe0ce'), dict(scale=6)), 'frame': (('#3e3027',), {}), 'art1': (('#e3a083', '#f3e2c8'), dict(scale=.8, detail=1)), 'art2': (('#6f93a3', '#f0e6d2'), dict(scale=.9, detail=1)), 'art3': (('#d9b25f', '#8aa58f'), dict(scale=.7, detail=1)), 'cream': (('#f6f0e6',), {}),
    'shade': (('#ffe3b5',), dict(emit=0)), 'brass': (('#b48b4a',), {}), 'bed': (('#8ba3b8', '#7f98ae'), dict(scale=7)), 'bedin': (('#f5eee3', '#ebe1d1'), dict(scale=9)), 'k1': (('#c65b4b',), {}), 'k2': (('#3f6b7c',), {}), 'k3': (('#e6c06a',), {}), 'k4': (('#6f8f63',), {}), 'k5': (('#efe5d5',), {}),
}.items()}


def paint(name, w, h, bg, shapes):  # 牆上的畫:用色塊拼的(橢圓、多邊形、線)
    from PIL import Image as PI, ImageDraw as PD
    import numpy as np
    k = 4; im = PI.new('RGB', (w * k, h * k), bg); d = PD.Draw(im)
    for t, c, *a in shapes:
        q = [v * k * (w if i % 2 == 0 else h) for i, v in enumerate(a[0])]
        if t == 'o': d.ellipse(q, fill=c)
        elif t == 'p': d.polygon(q, fill=c)
        else: d.line(q, fill=c, width=int(a[1] * k), joint='curve')
    a = np.asarray(im.resize((w, h), PI.LANCZOS)).astype('f4') / 255; a = np.concatenate([a, np.ones((h, w, 1), 'f4')], 2)[::-1]; bi = bpy.data.images.new(name, w, h); bi.pixels.foreach_set(a.ravel()); bi.update(); bi.pack()
    nt = M[name].node_tree; t = nt.nodes.new('ShaderNodeTexImage'); t.image = bi; tc = nt.nodes.new('ShaderNodeUVMap'); tc.uv_map = 'D'; nt.links.new(tc.outputs[0], t.inputs[0]); nt.links.new(t.outputs[0], nt.nodes['Principled BSDF'].inputs['Base Color'])


hill = lambda y0, a, f, p: [v for i in range(41) for v in (i / 40, y0 + a * math.sin(i / 40 * f + p))] + [1, 1, 0, 1]
paint('art1', 256, 376, '#f3e6d0', [('o', '#e08a5f', (.3, .16, .74, .46)), ('p', '#d9b48a', hill(.52, .05, 5, 0)), ('p', '#a9b79b', hill(.64, .06, 6, 2)), ('p', '#5f7d73', hill(.79, .05, 5, 4)), ('l', '#f3e6d0', (.1, .9, .3, .87, .55, .91, .8, .88), 3)])
paint('art2', 300, 196, '#e9e4da', [('p', '#4a4540', (.36, 1, .35, .62, .38, .46, .38, .2, .455, .33, .545, .33, .62, .2, .62, .46, .65, .62, .64, 1)), ('o', '#4a4540', (.31, .55, .69, 1.4)), ('o', '#e6c06a', (.42, .42, .47, .5)), ('o', '#e6c06a', (.53, .42, .58, .5)), ('o', '#d98a6c', (.485, .53, .515, .565)), ('o', '#d58a6d', (.76, .1, .92, .345))])
paint('art3', 240, 340, '#efe7d8', [('l', '#5f7d73', (.5, .95, .52, .7, .49, .45, .5, .2), 5)] + [('p', c, (.5, y, .5 + sg * .16, y - .13, .5 + sg * .36, y - .13, .5 + sg * .27, y - .01)) for y, sg, c in ((.84, 1, '#7f9a78'), (.76, -1, '#5f7d73'), (.66, 1, '#5f7d73'), (.57, -1, '#8fa886'), (.48, 1, '#7f9a78'), (.39, -1, '#5f7d73'), (.31, 1, '#8fa886'))])


def duv(o, fn):  # 細節貼圖的 UV:fn(頂點, 面中心) → (u, v),單位是房間的長度
    u = o.data.uv_layers.get('D') or o.data.uv_layers.new(name='D')
    for f in o.data.polygons:
        for li in f.loop_indices: u.data[li].uv = fn(o.data.vertices[o.data.loops[li].vertex_index].co, f.center)


def wrap(a, c): return a + 6.28319 * round((c - a) / 6.28319)


def around(o, r, m):  # 圓柱:繞一圈
    def f(v, c):
        if abs(c.x) + abs(c.y) < r * .5: return v.x, v.y
        a = wrap(math.atan2(v.y, v.x), math.atan2(c.y, c.x)); return a * r, v.z
    duv(o, f)


def ring(o, R1, r):  # 甜甜圈
    def f(v, c):
        a = wrap(math.atan2(v.y, v.x), math.atan2(c.y, c.x)); g = lambda q: math.atan2(q.z, math.hypot(q.x, q.y) - R1); return a * R1, wrap(g(v), g(c)) * r
    duv(o, f)


def add(me_ob, m, g):
    me_ob.data.materials.clear(); me_ob.data.materials.append(M[m]); GROUPS[g].append(me_ob); return me_ob


def box(x, y, z, w, h, d, m, g='b', bev=.03, seg=2, rot=0, sub=0, puff=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=B(x, y, z), rotation=(0, 0, rot)); o = bpy.context.object; o.scale = (w, d, h); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if sub:
        bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=sub, use_grid_fill=True)
        for v in bm.verts:  # 鼓起來的抱枕
            n = Vector((v.co.x / (w / 2), v.co.y / (d / 2), v.co.z / (h / 2))); mn = min(range(3), key=lambda i: (w, d, h)[i]); k = 1; 
            for i in range(3):
                if i != mn: k *= max(0, 1 - abs(n[i]) ** 2.6)
            v.co[mn] *= .06 + puff * k ** .5
            for i in range(3):
                if i != mn: j = 3 - mn - i; v.co[i] *= 1 - .1 * (1 - n[j] ** 2)  # 邊往內凹,四個角尖尖的
        bm.to_mesh(o.data); bm.free()
    if bev: b = o.modifiers.new('b', 'BEVEL'); b.width = min(bev, min(w, h, d) * .45); b.segments = seg; b.limit_method = 'ANGLE'; bpy.ops.object.modifier_apply(modifier='b')
    bpy.ops.object.shade_smooth_by_angle(angle=3 if sub else .9); return add(o, m, g)


def cyl(x, y, z, r, h, m, g='b', r2=None, v=24, bev=.015):
    bpy.ops.mesh.primitive_cone_add(vertices=v, radius1=r, radius2=r if r2 is None else r2, depth=h, location=B(x, y, z)); o = bpy.context.object
    if bev: b = o.modifiers.new('b', 'BEVEL'); b.width = min(bev, h * .3); b.segments = 2; b.limit_method = 'ANGLE'; bpy.ops.object.modifier_apply(modifier='b')
    bpy.ops.object.shade_smooth_by_angle(angle=.7); around(o, max(r, r2 or 0), m); return add(o, m, g)


def grid(fn, nu, nv, m, g, smooth=True, flip=False):  # 參數曲面(flip:正面朝另一邊)
    me = bpy.data.meshes.new('g'); vs = [B(*fn(i / nu, j / nv)) for j in range(nv + 1) for i in range(nu + 1)]; me.from_pydata(vs, [], [(j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i) for j in range(nv) for i in range(nu)]); o = bpy.data.objects.new('g', me); sc.collection.objects.link(o)
    if flip: me.flip_normals()
    if smooth: me.shade_smooth()
    return add(o, m, g)


def cushion(x, y, z, w, h, d, m, thin, rot=(0, 0, 0), r=.2, bulge=.12, n=16, pipe=True, seed=0):  # 坐墊:圓角方塊,中間鼓起來,邊上有滾邊(thin:0 左右、1 上下、2 前後,是薄的那個方向)
    H = (w / 2, h / 2, d / 2)
    def f(q):  # q 在 -1..1 的方塊表面 → 坐墊表面
        rr = min(r, H[thin] * .95); inn = [max(-(H[i] - rr), min(H[i] - rr, q[i] * H[i])) for i in range(3)]; e = Vector([q[i] * H[i] - inn[i] for i in range(3)]); e = e.normalized() * rr if e.length > 1e-6 else e; p = [inn[i] + e[i] for i in range(3)]
        k = 1
        for i in range(3):
            if i != thin: k *= max(0, 1 - q[i] ** 2) ** .6
        p[thin] += math.copysign(1, q[thin]) * bulge * k * min(1, abs(q[thin]) * 1.2)
        nn = noise.noise(Vector((p[0] * 2.1 + seed * 7, p[1] * 2.1, p[2] * 2.1))) * .022 + noise.noise(Vector((p[0] * 5 + seed, p[1] * 5, p[2] * 5))) * .007; p = [p[i] * (1 + nn / H[i]) for i in range(3)]; return p
    vs, fs = [], []
    for ax in range(3):
        for sg in (-1, 1):
            b = len(vs); a1, a2 = (ax + 1) % 3, (ax + 2) % 3
            for i in range(n + 1):
                for k in range(n + 1): q = [0, 0, 0]; q[ax] = sg; q[a1] = math.sin((i / n - .5) * math.pi) * .35 + (2 * i / n - 1) * .65; q[a2] = math.sin((k / n - .5) * math.pi) * .35 + (2 * k / n - 1) * .65; vs.append(B(*f(q)))
            for i in range(n):
                for k in range(n): c = (b + i * (n + 1) + k, b + (i + 1) * (n + 1) + k, b + (i + 1) * (n + 1) + k + 1, b + i * (n + 1) + k + 1); fs.append(c if sg > 0 else c[::-1])
    me = bpy.data.meshes.new('c'); me.from_pydata(vs, [], fs); bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); bm.to_mesh(me); bm.free(); me.shade_smooth(); o = bpy.data.objects.new('c', me); sc.collection.objects.link(o); o.location = B(x, y, z); o.rotation_euler = rot; add(o, m, 'b')
    if pipe:
        for sg in (-1, 1):
            P = []; K = 14
            for e in range(4):
                for i in range(K): t = 2 * i / K - 1; q = [0, 0, 0]; a1, a2 = (thin + 1) % 3, (thin + 2) % 3; q[thin] = sg; q[a1], q[a2] = ((t, -1), (1, t), (-t, 1), (-1, -t))[e]; P.append(B(*f(q)))
            tube(P, .021, 'pipe', o.location, rot)
    return o


def tube(P, r, m, loc=(0, 0, 0), rot=(0, 0, 0), cyc=True, g='b'):
    cu = bpy.data.curves.new('t', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 1; sp = cu.splines.new('POLY'); sp.points.add(len(P) - 1); sp.use_cyclic_u = cyc
    for i, v in enumerate(P): sp.points[i].co = (*v, 1)
    o = bpy.data.objects.new('t', cu); sc.collection.objects.link(o); dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o); me.shade_smooth(); o = bpy.data.objects.new('t', me); sc.collection.objects.link(o); o.location = loc; o.rotation_euler = rot; return add(o, m, g)


def bake_cloth(o, frames):  # 跑布料模擬,留下最後的形狀
    c = [m for m in o.modifiers if m.type == 'CLOTH'][0]; c.point_cache.frame_end = frames; sc.frame_end = frames
    for f in range(1, frames + 1): sc.frame_set(f)
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = me; sc.frame_set(1); me.shade_smooth(); return o


def pillow(x, y, z, s, m, rot, n=30, press=2.2):  # 抱枕:兩片布縫起來灌氣,自己長出皺摺
    bm = bmesh.new(); V = {}
    for sg in (-1, 1):
        for i in range(n + 1):
            for k in range(n + 1):
                ed = i in (0, n) or k in (0, n); key = (i, k, 0 if ed else sg)
                if key not in V: a, b = 2 * i / n - 1, 2 * k / n - 1; V[key] = bm.verts.new((a * s / 2 * (1 - .05 * (1 - b * b)), sg * .03 * (0 if ed else 1), b * s / 2 * (1 - .05 * (1 - a * a))))
    g = lambda i, k, sg: V[(i, k, 0 if i in (0, n) or k in (0, n) else sg)]
    for sg in (-1, 1):
        for i in range(n):
            for k in range(n): q = [g(i, k, sg), g(i + 1, k, sg), g(i + 1, k + 1, sg), g(i, k + 1, sg)]; bm.faces.new(q if sg < 0 else q[::-1])
    rim = [(i, 0) for i in range(n)] + [(n, i) for i in range(n)] + [(n - i, n) for i in range(n)] + [(0, n - i) for i in range(n)]; bm.verts.index_update(); ri = [g(i, k, 1).index for i, k in rim]; me = bpy.data.meshes.new('p'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('p', me); sc.collection.objects.link(o)
    c = o.modifiers.new('c', 'CLOTH'); st = c.settings; st.quality = 7; st.mass = .25; st.tension_stiffness = 5; st.compression_stiffness = 1.5; st.shear_stiffness = .8; st.bending_stiffness = .6; st.use_pressure = True; st.uniform_pressure_force = press; st.shrink_min = 0; st.effector_weights.gravity = 0; st.air_damping = 3; c.collision_settings.use_collision = False
    bake_cloth(o, 34); o.location = B(x, y, z); o.rotation_euler = rot; P = [o.data.vertices[i].co.copy() for i in ri]; duv(o, lambda v, c: (v.x, v.z)); add(o, m, 'b'); tube(P, .017, m, o.location, rot); return o


# ---- 房間外殼(左牆有大窗戶)
X0, X1, Z0, Z1, HT = -7., 9.4, -5.2, 9.4, 9.2; WZ0, WZ1, WY0, WY1 = -.4, 4.6, 2.2, 7.6
grid(lambda u, v: (X0 + (X1 - X0) * u, 0, Z1 + (Z0 - Z1) * v), 4, 4, 'floor', 'a', False)
wl = lambda f, m='wall': grid(f, 4, 4, m, 'c', False)
wl(lambda u, v: (X0 + (X1 - X0) * u, HT * v, Z0)); wl(lambda u, v: (X1, HT * v, Z0 + (Z1 - Z0) * u)); wl(lambda u, v: (X0 + (X1 - X0) * u, HT, Z0 + (Z1 - Z0) * v), 'ceil')
for (a, b, c, d) in ((Z1, WZ1, 0, HT), (WZ0, Z0, 0, HT), (WZ1, WZ0, 0, WY0), (WZ1, WZ0, WY1, HT)): wl(lambda u, v, a=a, b=b, c=c, d=d: (X0, c + (d - c) * v, a + (b - a) * u))
box((X0 + X1) / 2, .2, Z0 + .05, X1 - X0, .4, .1, 'wain', 'c'); box(X0 + .05, .2, (Z0 + Z1) / 2, .1, .4, Z1 - Z0, 'wain', 'c'); box(X1 - .05, .2, (Z0 + Z1) / 2, .1, .4, Z1 - Z0, 'wain', 'c')
fr = lambda y, z, h, d: box(X0 - .02, y, z, .22, h, d, 'wain', 'c')
cy, cz = (WY0 + WY1) / 2, (WZ0 + WZ1) / 2; fr(WY0, cz, .16, WZ1 - WZ0 + .3); fr(WY1, cz, .16, WZ1 - WZ0 + .3); fr(cy, WZ0, WY1 - WY0, .16); fr(cy, WZ1, WY1 - WY0, .16); fr(cy, cz, WY1 - WY0, .1); fr(cy + .9, cz, .08, WZ1 - WZ0); box(X0 + .28, WY0 - .06, cz, .6, .1, WZ1 - WZ0 + .7, 'wain', 'c')
for z0, z1 in ((WZ0 - 1.15, WZ0 + .25), (WZ1 - .25, WZ1 + 1.15)): grid(lambda u, v, a=z0, b=z1: (X0 + .42 + .13 * math.sin(u * 34) * (.6 + .4 * v), .12 + v * 8.1, a + (b - a) * u), 90, 6, 'curt', 'b')
box(X0 + .42, 8.25, cz, .1, .1, 8, 'brass', 'b')
# ---- 地毯:圓的,三圈顏色,有一點厚度
for r0, r1, m in ((0, .9, 'rug4'), (.9, 1.0, 'rug3'), (1.0, 2.35, 'rug'), (2.35, 2.62, 'rug2'), (2.62, 2.95, 'rug4'), (2.95, 3.1, 'rug3'), (3.1, 3.3, 'rug')): o = grid(lambda u, v, a=r0, b=r1: ((a + (b - a) * v) * math.cos(u * 6.28319), .035 - (.034 if v == 1 and b == 3.3 else 0), .2 - (a + (b - a) * v) * math.sin(u * 6.28319)), 96, 6, m, 'a', flip=True)
# ---- 沙發(靠後牆,偏右)
sx, sz = 2.3, -3.85; box(sx, .72, sz, 6.6, .8, 2.1, 'sofa', bev=.14, seg=4); box(sx, 1.95, sz - .85, 6.6, 1.9, .6, 'sofa', bev=.2, seg=4)
for s in (-1, 1): cushion(sx + s * 3.15, 1.15, sz + .05, .66, 1.75, 2.2, 'sofa', 0, r=.24, bulge=.035, n=14, seed=s); cushion(sx + s * 1.42, 1.28, sz + .22, 2.8, .54, 1.8, 'sofa', 1, r=.17, bulge=.075, n=18, seed=2 + s); cushion(sx + s * 1.42, 2.2, sz - .46, 2.76, 1.45, .5, 'sofa', 2, r=.2, bulge=.13, n=18, rot=(-.1, 0, 0), seed=5 + s)
for x in (-3, 3):
    for z in (-.8, .8): cyl(sx + x, .17, sz + z, .09, .34, 'dark', r2=.07)
pillow(sx - 2.2, 2.2, sz + .12, 1.3, 'pil1', (-.34, .1, .2)); pillow(sx + 2.25, 2.18, sz + .14, 1.22, 'pil2', (-.32, -.12, -.24))


def blanket():  # 毯子:布料落到坐墊上,前面垂下來
    cols = []
    for bx_ in ((sx + 1.42, 1.26, sz + .22, 2.84, .72, 1.86), (sx, .72, sz, 6.64, .84, 2.14)):
        bpy.ops.mesh.primitive_cube_add(size=1, location=B(*bx_[:3])); q = bpy.context.object; q.scale = (bx_[3], bx_[5], bx_[4]); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); b = q.modifiers.new('b', 'BEVEL'); b.width = .14; b.segments = 4; bpy.ops.object.modifier_apply(modifier='b'); q.modifiers.new('c', 'COLLISION'); q.collision.thickness_outer = .012; q.collision.cloth_friction = 40; cols.append(q)
    nu, nv = 40, 60; W, L_ = 1.45, 2.25; vs = [B(sx + .5 + W * (i / nu) * .88 + .02 * math.sin(k * .5), 1.74 + .06 * math.sin(i / nu * 22 + .8 * math.sin(k / nv * 4)), sz - .28 + L_ * k / nv) for k in range(nv + 1) for i in range(nu + 1)]
    me = bpy.data.meshes.new('t'); me.from_pydata(vs, [], [(k * (nu + 1) + i, (k + 1) * (nu + 1) + i, (k + 1) * (nu + 1) + i + 1, k * (nu + 1) + i + 1) for k in range(nv) for i in range(nu)]); o = bpy.data.objects.new('t', me); sc.collection.objects.link(o)
    vg = o.vertex_groups.new(name='pin'); vg.add([i for i in range(nu + 1)], 1, 'REPLACE'); c = o.modifiers.new('c', 'CLOTH'); st = c.settings; st.quality = 8; st.mass = .35; st.tension_stiffness = st.compression_stiffness = 12; st.shear_stiffness = 3; st.bending_stiffness = .25; st.air_damping = 2; c.collision_settings.collision_quality = 4; c.collision_settings.distance_min = .015; c.collision_settings.use_self_collision = True; c.collision_settings.self_distance_min = .012
    bake_cloth(o, 60); [bpy.data.objects.remove(q) for q in cols]; u = o.data.uv_layers.new(name='D')
    for f in o.data.polygons:
        for li in f.loop_indices: vi = o.data.loops[li].vertex_index; u.data[li].uv = (vi % (nu + 1) / nu * W, vi // (nu + 1) / nv * L_)
    ys = [v.co.z for v in o.data.vertices]; print('throw y', min(ys), max(ys), 'z', max(-v.co.y for v in o.data.vertices)); add(o, 'throw', 'b')
    for k0 in range(0, nu + 1, 2):  # 流蘇
        v = o.data.vertices[nv * (nu + 1) + k0].co; tube([v, v + Vector((random.uniform(-.01, .01), -.006, -.06)), v + Vector((random.uniform(-.02, .02), -.004, -.15))], .011, 'throw', cyc=False)


blanket()
# ---- 貓跳台(左後)
cx, czz = -4.7, -3.7; box(cx, .1, czz, 2.5, .2, 2.0, 'plush', bev=.08, seg=3); cyl(cx - .7, 1.65, czz - .4, .2, 2.9, 'sisal'); cyl(cx + .75, 2.45, czz - .4, .2, 4.5, 'sisal'); cyl(cx + .7, .95, czz + .55, .17, 1.5, 'sisal')
box(cx - .55, 3.18, czz - .3, 1.5, .18, 1.5, 'plush', bev=.08, seg=3); box(cx + .75, 4.78, czz - .3, 1.55, .18, 1.55, 'plush', bev=.08, seg=3); box(cx + .72, 1.78, czz + .5, 1.15, .16, 1.1, 'plush', bev=.07, seg=3)
bpy.ops.mesh.primitive_torus_add(major_radius=.66, minor_radius=.15, major_segments=36, minor_segments=12, location=B(cx + .75, 4.95, czz - .3)); bpy.context.object.data.shade_smooth(); ring(bpy.context.object, .66, .15); add(bpy.context.object, 'plush', 'b')
# ---- 層板、書、畫、植物
box(-1.35, 5.1, Z0 + .42, 3.3, .13, .8, 'wood', bev=.02); xx = -2.8
for i in range(13): w = random.uniform(.1, .19); h = random.uniform(.62, .95); box(xx + w / 2, 5.17 + h / 2, Z0 + .4, w * .94, h, .56, random.choice(['k1', 'k2', 'k3', 'k4', 'k5']), bev=.012, seg=1); xx += w + .004
for x, y, w, h, a in ((1.35, 5.6, 1.35, 1.8, 'art1'), (3.1, 5.95, 1.5, 1.2, 'art2'), (4.75, 5.5, 1.25, 1.65, 'art3')): box(x, y, Z0 + .07, w, h, .1, 'frame', bev=.015); box(x, y, Z0 + .12, w - .14, h - .14, .03, 'cream', bev=0); duv(box(x, y, Z0 + .135, w - .5, h - .55, .03, a, bev=0), lambda v, c, w=w - .5, h=h - .55: (v.x / w + .5, v.z / h + .5))


def plant(x, y, z, s, n, m, pm, tall=1.):
    cyl(x, y + .32 * s, z, .3 * s, .64 * s, pm, r2=.4 * s); cyl(x, y + .635 * s, z, .36 * s, .02, 'soil', bev=0)
    for i in range(n):
        a = i * 2.4 + random.random(); up = random.uniform(.55, 1.25) * tall; ln = random.uniform(.75, 1.1) * s; rr = random.uniform(.35, .9); hx, hz = math.cos(a), math.sin(a); top = (x + hx * rr * .55 * s, y + (.64 + up) * s, z + hz * rr * .55 * s)
        grid(lambda u, v, t=top: (x + (t[0] - x) * v ** 1.6 + (u - .5) * .035 * s, y + .62 * s + (t[1] - y - .62 * s) * v, z + (t[2] - z) * v ** 1.6), 1, 5, m, 'b')
        def leaf(u, v, t=top, hx=hx, hz=hz, ln=ln):
            w = math.sin(math.pi * min(1, v * 1.02) ** .72) * .3 * ln * (u - .5) * 2; c = v * ln; dr = -.55 * v * v * ln + .16 * abs(u - .5) * ln; return (t[0] + hx * c * .86 - hz * w, t[1] + .22 * c + dr, t[2] + hz * c * .86 + hx * w)
        o = grid(leaf, 6, 10, m, 'b'); u = o.data.uv_layers.new(name='D')
        for f in o.data.polygons:
            for li in f.loop_indices: vi = o.data.loops[li].vertex_index; u.data[li].uv = (vi % 7 / 6, vi // 7 / 10 * 1.0)


plant(5.95, 0, -3.9, 1.75, 13, 'leaf', 'pot2', 1.15); plant(.0, 5.17, Z0 + .42, .52, 9, 'leaf2', 'pot'); plant(-6.35, 2.2, 1.0, .55, 8, 'leaf2', 'pot'); plant(-6.35, 2.2, 3.4, .5, 7, 'leaf', 'pot2')
# ---- 落地燈
lx, lz = 6.0, -1.4; cyl(lx, .05, lz, .5, .1, 'dark'); cyl(lx, 2.6, lz, .045, 5.1, 'brass'); cyl(lx, 5.45, lz, .72, .95, 'shade', r2=.5, bev=0, v=36)
# ---- 貓窩(左邊)、餐墊(右邊)
bx, bz = -3.2, -1.35; cyl(bx, .1, bz, .92, .16, 'bed', v=40, bev=.05)
bpy.ops.mesh.primitive_torus_add(major_radius=.88, minor_radius=.25, major_segments=96, minor_segments=20, location=B(bx, .26, bz)); o = bpy.context.object; ring(o, .88, .25)
for v in o.data.vertices:  # 一節一節鼓起來,接縫處往內縮,再加一點皺
    a = math.atan2(v.co.y, v.co.x); c = Vector((math.cos(a) * .88, math.sin(a) * .88, 0)); k = abs(math.sin(a * 5)); v.co = c + (v.co - c) * (.86 + .2 * k ** .45 + .05 * noise.noise(v.co * 5)); v.co.z *= .95
o.data.shade_smooth(); add(o, 'bed', 'b')
grid(lambda u, v: (bx + .82 * v * math.cos(u * 6.28319), .2 + .09 * (1 - v * v) + .03 * noise.noise(Vector((v * math.cos(u * 6.28319) * 2.6, v * math.sin(u * 6.28319) * 2.6, 3))), bz - .82 * v * math.sin(u * 6.28319)), 48, 14, 'bedin', 'b', flip=True)
box(3.75, .025, -1.0, 2.1, .05, 1.15, 'k4', 'a', bev=.02)
box(4.75, .35, 1.7, 1.2, .7, .95, 'wood', bev=.04)  # 玩具箱(空心用深色蓋住)
box(4.75, .69, 1.7, 1.02, .05, .77, 'soil', bev=0)

# ---- 右邊和前面的新空間:矮書櫃、掛畫、單人沙發、小地毯、鞋櫃、門墊、盆栽
wx, wz = 8.8, 1.6; box(wx, .1, wz, 1.0, .2, 3.6, 'dark', bev=.02); box(wx, 1.92, wz, 1.12, .12, 3.8, 'wood', bev=.03); box(wx + .46, 1.03, wz, .08, 1.7, 3.6, 'wood', bev=.01); box(wx, 1.03, wz, .98, .08, 3.6, 'wood', bev=.01); box(wx, .24, wz, .98, .08, 3.6, 'wood', bev=.01)
for z in (-1.78, -.6, .6, 1.78): box(wx, 1.05, wz + z, 1.0, 1.7, .09, 'wood', bev=.015)
for i, yy in enumerate((.28, 1.07)):
    for k in range(3):
        zz = wz - 1.7 + k * 1.19 + (.05 if k else 0)
        if (i + k) % 3 == 1: cyl(wx - .05, yy + .3, zz + .5, .3, .6, 'pot2' if k else 'pot'); continue
        for j in range(random.randint(5, 7)): t = random.uniform(.1, .16); h = random.uniform(.48, .66); box(wx - .08, yy + h / 2, zz + t / 2, .6, h, t * .93, random.choice(['k1', 'k2', 'k3', 'k4', 'k5']), bev=.01, seg=1); zz += t + .004
plant(wx - .28, 1.98, wz - 1.25, .5, 9, 'leaf2', 'pot'); cyl(wx - .05, 2.16, wz + .1, .2, .36, 'k2', r2=.13); box(wx - .05, 2.05, wz + 1.2, .6, .14, .84, 'k1', bev=.01); box(wx - .05, 2.18, wz + 1.16, .56, .12, .76, 'k5', bev=.01); box(wx - .05, 2.3, wz + 1.2, .5, .12, .7, 'k4', bev=.01)
box(X1 - .07, 5., wz - .75, .1, 1.7, 1.35, 'wood', bev=.015); box(X1 - .12, 5., wz - .75, .03, 1.46, 1.11, 'k5', bev=0); box(X1 - .14, 4.7, wz - .75, .02, .5, .8, 'k4', bev=.01); box(X1 - .14, 5.25, wz - .55, .02, .34, .34, 'k3', bev=.01)
box(X1 - .07, 5.2, wz + .95, .1, 1.2, 1.5, 'wood', bev=.015); box(X1 - .12, 5.2, wz + .95, .03, .96, 1.26, 'k5', bev=0); box(X1 - .14, 5.05, wz + .95, .02, .3, 1.0, 'k2', bev=.01)
ax, az, ar = 8.05, 5.3, -1.75; ca, sa = math.cos(ar), math.sin(ar)
def seat(dx, y, dz, w, h, d, m, thin, **k): o = cushion(0, 0, 0, w, h, d, m, thin, n=9, **k); o.rotation_euler = (o.rotation_euler[0], o.rotation_euler[1], ar); o.location = B(ax + dx * ca + dz * sa, y, az - dx * sa + dz * ca)
seat(0, .62, 0, 1.75, .8, 1.75, 'bed', 1, r=.2, bulge=.02, pipe=False); seat(0, 1.18, .12, 1.4, .42, 1.55, 'bed', 1, r=.17, bulge=.08, pipe=False); seat(0, 1.75, -.72, 1.9, 2.1, .5, 'bed', 2, r=.24, bulge=.08, pipe=False)
for q in (-1, 1): seat(q * .92, 1.05, .05, .42, 1.2, 1.8, 'bed', 0, r=.2, bulge=.03, pipe=False)
for q in (-1, 1):
    for r in (-1, 1): cyl(ax + q * .75 * ca + r * .72 * sa, .13, az - q * .75 * sa + r * .72 * ca, .07, .26, 'dark', r2=.06)
def rug_o(cx_, cz_, rx, rz, L):
    for r0, r1, m in L: grid(lambda u, v, a=r0, b=r1: (cx_ + rx * (a + (b - a) * v) * math.cos(u * 6.28319), .03 - (.029 if v == 1 and b == 1 else 0), cz_ - rz * (a + (b - a) * v) * math.sin(u * 6.28319)), 64, 3, m, 'a')
rug_o(4.95, 5.1, 1.85, 1.6, ((0, .72, 'rug4'), (.72, .84, 'rug3'), (.84, 1, 'rug')))
sx_, sz_ = -5.0, 8.85; box(sx_, .62, sz_, 2.9, 1.24, .95, 'wood', bev=.04); box(sx_, 1.3, sz_, 3.05, .12, 1.05, 'cream', bev=.03)
for q in (-.71, .71): box(sx_ + q, .64, sz_ - .49, 1.32, 1.0, .04, 'cream', bev=.015); cyl(sx_ + q * .25, .7, sz_ - .53, .05, .05, 'brass')
plant(sx_ - .85, 1.36, sz_ - .2, .5, 8, 'leaf', 'pot2'); cyl(sx_ + .7, 1.45, sz_, .34, .18, 'k3', r2=.4)
box(-1.7, .03, 8.35, 2.3, .06, 1.15, 'sisal', 'a', bev=.02); plant(8.55, 0, 8.55, .55, 9, 'leaf', 'pot2', 1.1)

# ---- 匯出:每個物件一個編號(描線靠它分辨物件),同樣的頂點合併
import numpy as np, json, struct, gzip
from PIL import Image
NM = list(M); GI = {}; P, Nn, A, UV, IX = [], [], [], [], []; base = 0; nid = 1; ART = {'art1': (0, 256, 376), 'art2': (256, 300, 196), 'art3': (556, 240, 340)}
bpy.context.view_layer.update()
for g, L in GROUPS.items():
    for o in L:
        mn = o.data.materials[0].name; me = o.data; me.calc_loop_triangles(); nl = len(me.loops); mw = np.array(o.matrix_world); vi = np.empty(nl, 'i4'); me.loops.foreach_get('vertex_index', vi); co = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', co); no = np.empty(nl * 3, 'f4'); me.corner_normals.foreach_get('vector', no)
        co = (co.reshape(-1, 3) @ mw[:3, :3].T + mw[:3, 3])[vi]; no = no.reshape(-1, 3) @ np.linalg.inv(mw[:3, :3]); no /= np.linalg.norm(no, axis=1, keepdims=True) + 1e-9; yup = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1); co, no = yup(co), yup(no); T = np.empty(len(me.loop_triangles) * 3, 'i4'); me.loop_triangles.foreach_get('loops', T)
        k = mn if mn.startswith('rug') else 0; k = 'rug' if k else k
        if k: i_ = GI.setdefault(k, nid); nid = max(nid, i_ + 1)
        else: i_ = nid; nid = nid % 190 + 1
        uv = np.zeros((nl, 2), 'f4')
        if mn in ART: x0, w_, h_ = ART[mn]; d = np.empty(nl * 2, 'f4'); me.uv_layers['D'].data.foreach_get('uv', d); d = d.reshape(-1, 2).clip(0, 1); uv = np.stack([(x0 + d[:, 0] * w_) / 796, (1 - d[:, 1]) * h_ / 376], 1)
        q = np.concatenate([np.round((co + 10) / 20 * 65535), np.round(no * 127), np.full((nl, 1), NM.index(mn)), np.full((nl, 1), i_), np.round(uv * 65535)], 1).astype('i4'); u, iv = np.unique(q, axis=0, return_inverse=True); iv = iv.ravel()[T].reshape(-1, 3); iv = iv[(iv[:, 0] != iv[:, 1]) & (iv[:, 1] != iv[:, 2]) & (iv[:, 0] != iv[:, 2])]
        P.append(u); IX.append(iv + base); base += len(u)
V = np.concatenate(P); I = np.concatenate(IX).ravel().astype('u4'); dl = lambda a: np.concatenate([a[:1], np.diff(a.astype('i8'))])
secs = [dl(V[:, c]).astype('<i4').astype('<u2').tobytes() for c in range(3)] + [V[:, 3 + c].astype('i1').tobytes() for c in range(3)] + [V[:, 6].astype('u1').tobytes(), V[:, 7].astype('u1').tobytes()] + [V[:, 8 + c].astype('<u2').tobytes() for c in range(2)] + [dl(I).astype('<i4').tobytes()]
h = json.dumps({'v': len(V), 'i': len(I), 'm': NM}).encode(); z = gzip.compress(struct.pack('<I', len(h)) + h + b''.join(secs), 9); open(os.path.join(OUT, 'cat_room.bin'), 'wb').write(z); print('verts', len(V), 'tris', len(I) // 3, 'ids', nid, 'gz', len(z))
at = Image.new('RGB', (796, 376), '#f6e6d2')
for n, (x0, w_, h_) in ART.items(): b = bpy.data.images[n]; a = np.empty(w_ * h_ * 4, 'f4'); b.pixels.foreach_get(a); at.paste(Image.fromarray((a.reshape(h_, w_, 4)[::-1, :, :3] * 255).round().astype('u1')), (x0, 0))
at.save(os.path.join(OUT, 'cat_art.webp'), quality=88)
