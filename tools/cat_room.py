# 貓咪日常的房間:用 Blender(bpy)建客廳,白天、晚上各算一次光,跟材質顏色乘在一起存成貼圖
# 用法:python tools/cat_room.py <輸出資料夾> [快速預覽=1]  → room.glb(只有形狀和 UV)、room_<a|b|c>_<day|night>.png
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
    'floor': (('#b98a5c', '#7d5433'), dict(kind='planks')), 'wall': (('#e9e0d2', '#e3d8c8'), dict(scale=3)), 'wain': (('#f4eee4',), {}), 'ceil': (('#f7f3ec',), {}),
    'rug': (('#c3ad8a', '#a18a66'), dict(scale=26, bump=.8)), 'rug2': (('#9c5f50', '#844c3f'), dict(scale=26, bump=.8)), 'rug3': (('#5f7d73', '#4d695f'), dict(scale=26, bump=.8)),
    'sofa': (('#86a093', '#5f786c'), dict(scale=34, bump=.6)), 'pil1': (('#e7c9a4', '#dcb98d'), dict(scale=50, bump=.4)), 'pil2': (('#d98a6c', '#c97758'), dict(scale=50, bump=.4)), 'throw': (('#f3ece0', '#dccfb9'), dict(kind='wave', scale=6, bump=.6)),
    'wood': (('#a9774a', '#835733'), dict(scale=5, stretch=(1, 9, 9))), 'dark': (('#5b4230', '#46301f'), dict(scale=5, stretch=(1, 9, 9))), 'sisal': (('#d8bd8d', '#b08f5c'), dict(kind='wave', scale=11, stretch=(.05, .05, 1), bump=1)), 'plush': (('#efe6d8', '#ddd0bd'), dict(scale=40, bump=.9)),
    'leaf': (('#4f8a4c', '#2f6236'), dict(scale=2)), 'leaf2': (('#86a95c', '#567f3d'), dict(scale=2)), 'pot': (('#c9705096'[:7], '#b35f42'), dict(scale=4)), 'pot2': (('#f2ede6', '#e4dcd2'), dict(scale=3)), 'soil': (('#4a3527', '#35251a'), dict(scale=30)),
    'curt': (('#f3ead9', '#eadfca'), dict(scale=30)), 'frame': (('#3e3027',), {}), 'art1': (('#e3a083', '#f3e2c8'), dict(scale=.8, detail=1)), 'art2': (('#6f93a3', '#f0e6d2'), dict(scale=.9, detail=1)), 'art3': (('#d9b25f', '#8aa58f'), dict(scale=.7, detail=1)), 'cream': (('#f6f0e6',), {}),
    'shade': (('#ffe3b5',), dict(emit=0)), 'brass': (('#b48b4a',), {}), 'bed': (('#8ba3b8', '#7690a8'), dict(scale=44, bump=.8)), 'bedin': (('#f7f1e7', '#e6dccb'), dict(scale=30, bump=1)), 'out': (('#bcd9f2',), {}), 'k1': (('#c65b4b',), {}), 'k2': (('#3f6b7c',), {}), 'k3': (('#e6c06a',), {}), 'k4': (('#6f8f63',), {}), 'k5': (('#efe5d5',), {}), 'metal': (('#d9d5cf',), {}),
}.items()}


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
    bpy.ops.object.shade_smooth_by_angle(angle=.7); return add(o, m, g)


def grid(fn, nu, nv, m, g, smooth=True, flip=False):  # 參數曲面(flip:正面朝另一邊)
    me = bpy.data.meshes.new('g'); vs = [B(*fn(i / nu, j / nv)) for j in range(nv + 1) for i in range(nu + 1)]; me.from_pydata(vs, [], [(j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i) for j in range(nv) for i in range(nu)]); o = bpy.data.objects.new('g', me); sc.collection.objects.link(o)
    if flip: me.flip_normals()
    if smooth: me.shade_smooth()
    return add(o, m, g)


# ---- 房間外殼(左牆有大窗戶)
X0, X1, Z0, Z1, HT = -7., 7., -5.2, 6.4, 9.2; WZ0, WZ1, WY0, WY1 = -.4, 4.6, 2.2, 7.6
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
for r0, r1, m, y in ((0, 2.35, 'rug', .035), (2.35, 2.62, 'rug2', .035), (2.62, 2.95, 'rug', .035), (2.95, 3.1, 'rug3', .035), (3.1, 3.3, 'rug', .035)): grid(lambda u, v, a=r0, b=r1, y=y: ((a + (b - a) * v) * math.cos(u * 6.28319), y + (0 if v < 1 or b < 3.3 else -.034), .2 - (a + (b - a) * v) * math.sin(u * 6.28319)), 72, 6, m, 'a', flip=True)
# ---- 沙發(靠後牆,偏右)
sx, sz = 2.3, -3.85; box(sx, .72, sz, 6.6, .8, 2.1, 'sofa', bev=.14, seg=4); box(sx, 1.95, sz - .85, 6.6, 1.9, .6, 'sofa', bev=.2, seg=4)
for s in (-1, 1): box(sx + s * 3.15, 1.15, sz + .05, .62, 1.75, 2.2, 'sofa', bev=.22, seg=4); box(sx + s * 1.42, 1.28, sz + .22, 2.76, .52, 1.75, 'sofa', bev=.17, seg=4); box(sx + s * 1.42, 2.15, sz - .48, 2.7, 1.45, .5, 'sofa', bev=.2, seg=4)
for x in (-3, 3):
    for z in (-.8, .8): cyl(sx + x, .17, sz + z, .09, .34, 'dark', r2=.07)
o = box(sx - 2.25, 2.12, sz + .12, 1.15, 1.15, .62, 'pil1', bev=0, sub=13, puff=1.0); o.rotation_euler = (-.32, .12, .16); o = box(sx + 2.3, 2.1, sz + .14, 1.1, 1.1, .62, 'pil2', bev=0, sub=13, puff=1.0); o.rotation_euler = (-.3, -.1, -.2)
grid(lambda u, v: (sx + .55 + 1.35 * u + .04 * math.sin(v * 9), (1.585 + .012 * math.sin(u * 21 + v * 6)) if v < .62 else 1.585 - max(0, (v - .62)) * 2.6 + .01 * math.sin(u * 21), sz - .2 + (1.33 * min(1, v / .62)) + (.03 + .025 * math.sin(u * 21) if v > .6 else 0)), 30, 26, 'throw', 'b', flip=True)
# ---- 貓跳台(左後)
cx, czz = -4.7, -3.7; box(cx, .1, czz, 2.5, .2, 2.0, 'plush', bev=.08, seg=3); cyl(cx - .7, 1.65, czz - .4, .2, 2.9, 'sisal'); cyl(cx + .75, 2.45, czz - .4, .2, 4.5, 'sisal'); cyl(cx + .7, .95, czz + .55, .17, 1.5, 'sisal')
box(cx - .55, 3.18, czz - .3, 1.5, .18, 1.5, 'plush', bev=.08, seg=3); box(cx + .75, 4.78, czz - .3, 1.55, .18, 1.55, 'plush', bev=.08, seg=3); box(cx + .72, 1.78, czz + .5, 1.15, .16, 1.1, 'plush', bev=.07, seg=3)
bpy.ops.mesh.primitive_torus_add(major_radius=.66, minor_radius=.15, major_segments=36, minor_segments=12, location=B(cx + .75, 4.95, czz - .3)); bpy.context.object.data.shade_smooth(); add(bpy.context.object, 'plush', 'b')
# ---- 層板、書、畫、植物
box(-1.35, 5.1, Z0 + .42, 3.3, .13, .8, 'wood', bev=.02); xx = -2.8
for i in range(13): w = random.uniform(.1, .19); h = random.uniform(.62, .95); box(xx + w / 2, 5.17 + h / 2, Z0 + .4, w * .94, h, .56, random.choice(['k1', 'k2', 'k3', 'k4', 'k5']), bev=.012, seg=1); xx += w + .004
for x, y, w, h, a in ((1.0, 5.6, 1.35, 1.8, 'art1'), (2.75, 5.95, 1.5, 1.2, 'art2'), (4.4, 5.5, 1.25, 1.65, 'art3')): box(x, y, Z0 + .07, w, h, .1, 'frame', bev=.015); box(x, y, Z0 + .12, w - .14, h - .14, .03, 'cream', bev=0); box(x, y, Z0 + .135, w - .5, h - .55, .03, a, bev=0)


def plant(x, y, z, s, n, m, pm, tall=1.):
    cyl(x, y + .32 * s, z, .3 * s, .64 * s, pm, r2=.4 * s); cyl(x, y + .635 * s, z, .36 * s, .02, 'soil', bev=0)
    for i in range(n):
        a = i * 2.4 + random.random(); up = random.uniform(.55, 1.25) * tall; ln = random.uniform(.75, 1.1) * s; rr = random.uniform(.35, .9); hx, hz = math.cos(a), math.sin(a); top = (x + hx * rr * .55 * s, y + (.64 + up) * s, z + hz * rr * .55 * s)
        grid(lambda u, v, t=top: (x + (t[0] - x) * v ** 1.6 + (u - .5) * .035 * s, y + .62 * s + (t[1] - y - .62 * s) * v, z + (t[2] - z) * v ** 1.6), 1, 5, m, 'b')
        def leaf(u, v, t=top, hx=hx, hz=hz, ln=ln):
            w = math.sin(math.pi * min(1, v * 1.02) ** .72) * .3 * ln * (u - .5) * 2; c = v * ln; dr = -.55 * v * v * ln + .16 * abs(u - .5) * ln; return (t[0] + hx * c * .86 - hz * w, t[1] + .22 * c + dr, t[2] + hz * c * .86 + hx * w)
        grid(leaf, 4, 8, m, 'b')


plant(5.95, 0, -3.9, 1.75, 13, 'leaf', 'pot2', 1.15); plant(.0, 5.17, Z0 + .42, .52, 9, 'leaf2', 'pot'); plant(-6.35, 2.2, 1.0, .55, 8, 'leaf2', 'pot'); plant(-6.35, 2.2, 3.4, .5, 7, 'leaf', 'pot2')
# ---- 落地燈
lx, lz = 6.0, -1.4; cyl(lx, .05, lz, .5, .1, 'dark'); cyl(lx, 2.6, lz, .045, 5.1, 'brass'); cyl(lx, 5.45, lz, .72, .95, 'shade', r2=.5, bev=0, v=36)
# ---- 貓窩(左邊)、餐墊(右邊)
bx, bz = -3.2, -1.35; cyl(bx, .1, bz, .92, .16, 'bed', v=40, bev=.05)
bpy.ops.mesh.primitive_torus_add(major_radius=.88, minor_radius=.25, major_segments=48, minor_segments=16, location=B(bx, .26, bz)); o = bpy.context.object; o.scale.z = .95; o.data.shade_smooth(); add(o, 'bed', 'b')
grid(lambda u, v: (bx + .82 * v * math.cos(u * 6.28319), .19 + .05 * (1 - v * v) + .012 * math.sin(u * 40) * v, bz - .82 * v * math.sin(u * 6.28319)), 40, 8, 'bedin', 'b', flip=True)
box(3.75, .025, -1.0, 2.1, .05, 1.15, 'k4', 'a', bev=.02)
box(4.75, .35, 1.7, 1.2, .7, .95, 'wood', bev=.04)  # 玩具箱(空心用深色蓋住)
box(4.75, .69, 1.7, 1.02, .05, .77, 'soil', bev=0)

# ---- 合併、展 UV、烘焙
for g, L in GROUPS.items():
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in L]; bpy.context.view_layer.objects.active = L[0]; bpy.ops.object.transform_apply(location=False, rotation=False, scale=False); bpy.ops.object.join(); o = bpy.context.object; o.name = 'room_' + g; GROUPS[g] = o
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); 
    for u in list(o.data.uv_layers): o.data.uv_layers.remove(u)
    o.data.uv_layers.new(name='UV'); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.0025, area_weight=.2, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT'); print(g, len(o.data.polygons))
bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in GROUPS.values()]; bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'room.glb'), use_selection=True, export_materials='NONE', export_normals=False, export_yup=True)

w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sc.collection.objects.link(sun); d = -B(-.55, .72, .42).normalized(); sun.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler(); sun.data.angle = .035
al = bpy.data.objects.new('al', bpy.data.lights.new('al', 'AREA')); sc.collection.objects.link(al); al.data.shape = 'RECTANGLE'; al.data.size = WZ1 - WZ0; al.data.size_y = WY1 - WY0; al.location = B(X0 - .3, cy, cz); al.rotation_euler = Vector((1, 0, 0)).to_track_quat('-Z', 'Z').to_euler()
fl = bpy.data.objects.new('fl', bpy.data.lights.new('fl', 'AREA')); sc.collection.objects.link(fl); fl.data.size = 9; fl.location = B(0, 7.8, 6.2); fl.rotation_euler = (B(0, 1, -3) - B(0, 7.8, 6.2)).to_track_quat('-Z', 'Y').to_euler()  # 鏡頭這一側(看不到的)補光
lp = bpy.data.objects.new('lp', bpy.data.lights.new('lp', 'POINT')); sc.collection.objects.link(lp); lp.location = B(lx, 5.35, lz); lp.data.shadow_soft_size = .3
lp2 = bpy.data.objects.new('lp2', bpy.data.lights.new('lp2', 'POINT')); sc.collection.objects.link(lp2); lp2.location = B(-1.4, 6.6, -4.2); lp2.data.shadow_soft_size = .5
SZ = {'a': 1024, 'b': 1408, 'c': 896}; sc.cycles.use_denoising = False; sc.render.bake.margin = 6; sc.cycles.max_bounces = 8; sc.cycles.diffuse_bounces = 6


def bake(o, name, size, kind, spp):
    im = bpy.data.images.new(name, size, size, float_buffer=True, alpha=True); im.colorspace_settings.name = 'Linear Rec.709'
    for s in o.material_slots:
        n = s.material.node_tree.nodes; t = n.get('BK') or n.new('ShaderNodeTexImage'); t.name = 'BK'; t.image = im; n.active = t
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; sc.cycles.samples = spp
    if kind == 'col': bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR'})
    else: bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'})
    import numpy as np; a = np.empty(size * size * 4, 'f4'); im.pixels.foreach_get(a); np.save(os.path.join(OUT, name + '.npy'), a.reshape(size, size, 4)[::-1].astype('f2')); bpy.data.images.remove(im); print('baked', name, flush=True)


which = sys.argv[3] if len(sys.argv) > 3 else 'col,day,night'
Q = .25 if FAST else 1
if 'col' in which:
    for g, o in GROUPS.items(): bake(o, f'{g}_col', int(SZ[g] * 2 * (Q if Q == 1 else .5)), 'col', 4)
for t in ('day', 'night'):
    if t not in which: continue
    day = t == 'day'; bg.inputs[0].default_value = hexc('#bcd8f5') if day else hexc('#3a4f86'); bg.inputs[1].default_value = 1.1 if day else .12
    sun.data.energy = 9 if day else .0; sun.data.color = hexc('#ffe9c6')[:3]; al.data.energy = 620 if day else 150; al.data.color = hexc('#dcebff')[:3] if day else hexc('#7f9fe6')[:3]; fl.data.energy = 420 if day else 260; fl.data.color = hexc('#fff3e2')[:3] if day else hexc('#ffe0bd')[:3]
    lp.data.energy = 0 if day else 2600; lp.data.color = hexc('#ffd3a0')[:3]; lp2.data.energy = 0 if day else 420; lp2.data.color = hexc('#ffd9b0')[:3]
    for g, o in GROUPS.items(): bake(o, f'{g}_{t}', int(SZ[g] * Q), 'light', 40 if FAST else 110)
