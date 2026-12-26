# 窗外馬路上的小車:三款 × 16 個方向 → assets/cat_cars.webp(每格 120×80,橫的是方向)
# 用法:python tools/cat_cars.py <暫存資料夾> assets
import bpy, sys, os, math, numpy as np
from mathutils import Vector
from PIL import Image
T, D = sys.argv[1], sys.argv[2]; os.makedirs(T, exist_ok=True); bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
def lin(h): return [((c / 255 + .055) / 1.055) ** 2.4 if c > 10 else c / 3294 for c in bytes.fromhex(h[1:])] + [1]
def mat(h, em=0):
    m = bpy.data.materials.new(h); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = lin(h); b.inputs['Roughness'].default_value = .75; b.inputs['Specular IOR Level'].default_value = .2; return m
def prism(pts, w, m, par, bev=.07, w2=None): # 側面輪廓拉出寬度;w2:上緣的寬度
    zs = [p[1] for p in pts]; z0, z1 = min(zs), max(zs); f = lambda z: (w + ((w2 or w) - w) * (z - z0) / (z1 - z0)) / 2; n = len(pts); V = [(x, s * f(z), z) for s in (-1, 1) for x, z in pts]; F = [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    me = bpy.data.meshes.new('m'); me.from_pydata(V, [], F); o = bpy.data.objects.new('o', me); sc.collection.objects.link(o); me.materials.append(m); o.parent = par
    if bev: b = o.modifiers.new('b', 'BEVEL'); b.width = bev; b.segments = 3
    return o
def cyl(x, y, z, r, d, m, par): bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=d, location=(x, y, z), rotation=(math.pi / 2, 0, 0), vertices=28); o = bpy.context.object; o.data.materials.append(m); o.parent = par
def ball(x, y, z, s, m, par): bpy.ops.mesh.primitive_uv_sphere_add(radius=1, location=(x, y, z)); o = bpy.context.object; o.scale = s; o.data.materials.append(m); o.parent = par
tire, hub, glass, lamp, red, dark = mat('#2f2a2c'), mat('#cfc8bd'), mat('#4f6472'), mat('#fff3cf'), mat('#c9402f'), mat('#4a4244'); E = []
def car(col, roof, body, cab, win, wheels, w=1.7):
    e = bpy.data.objects.new('e', None); sc.collection.objects.link(e); E.append(e); c, r = mat(col), mat(roof); prism(body, w, c, e, .1); prism(cab, w * .95, r, e, .09, w * .84)
    for q in win: prism(q, w * .965, glass, e, .015, w * .87) # 側窗
    x0, x1 = min(p[0] for p in body), max(p[0] for p in body); cx0, cx1 = min(p[0] for p in cab), max(p[0] for p in cab)
    for x in wheels:
        for s in (-1, 1): cyl(x, s * (w / 2 - .06), .33, .33, .2, tire, e); cyl(x, s * (w / 2 + .03), .33, .17, .06, hub, e)
    for s in (-1, 1): ball(x1 - .02, s * w * .34, .72, (.07, .16, .13), lamp, e); ball(x0 + .02, s * w * .38, .75, (.06, .1, .14), red, e)
    prism([(x1 - .12, .32), (x1 + .06, .32), (x1 + .06, .46), (x1 - .12, .46)], w * .96, hub, e, .03); prism([(x0 - .06, .32), (x0 + .12, .32), (x0 + .12, .46), (x0 - .06, .46)], w * .96, hub, e, .03); return e
def pane(e, a, b, w): prism([a, b, (b[0] + .05, b[1]), (a[0] + .05, a[1])], w, glass, e, 0) # 前後擋風玻璃
e = car('#d9654f', '#f3e6d2', [(-1.8, .3), (1.8, .3), (1.86, .72), (1.72, .92), (.9, 1.0), (-1.72, 1.02), (-1.84, .7)], [(-1.55, .95), (.95, .95), (.42, 1.52), (-1.2, 1.55)], [[(-1.28, 1.04), (-.42, 1.04), (-.42, 1.44), (-1.1, 1.44)], [(-.3, 1.04), (.7, 1.04), (.34, 1.42), (-.3, 1.43)]], (-1.12, 1.15)); pane(e, (.92, 1.02), (.47, 1.46), 1.36); pane(e, (-1.6, 1.04), (-1.27, 1.46), 1.36)
e = car('#7fa9ba', '#f5efe2', [(-1.7, .3), (1.6, .3), (1.72, .7), (1.66, 1.0), (-1.7, 1.0)], [(-1.68, .95), (1.62, .95), (1.3, 1.78), (-1.6, 1.8)], [[(-1.45, 1.1), (-.62, 1.1), (-.62, 1.6), (-1.4, 1.6)], [(-.5, 1.1), (.4, 1.1), (.4, 1.6), (-.5, 1.6)], [(.52, 1.1), (1.38, 1.1), (1.18, 1.6), (.52, 1.6)]], (-1.05, 1.02)); pane(e, (1.6, 1.08), (1.35, 1.66), 1.34); pane(e, (-1.72, 1.1), (-1.66, 1.62), 1.3)
e = car('#ecdcb6', '#ecdcb6', [(-1.9, .34), (1.75, .34), (1.84, .75), (1.78, 1.0), (-1.9, .96)], [(.42, .95), (1.74, .95), (1.42, 1.74), (.5, 1.74)], [[(.62, 1.08), (1.5, 1.08), (1.28, 1.58), (.62, 1.58)]], (-1.12, 1.15)); pane(e, (1.72, 1.06), (1.46, 1.62), 1.36)
prism([(-1.86, .98), (.3, .98), (.3, 1.25), (-1.86, 1.25)], 1.66, mat('#7f9a73'), e, .03); [ball(-1.45 + .5 * i, (-.35, .3)[i % 2], 1.3, (.36, .4, .28), mat(('#c99a5b', '#b7ab6a', '#d08a4c', '#a9a35f')[i]), e) for i in range(4)] # 小貨車載著農作物
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = 4.8; el = math.radians(20); cam.location = Vector((0, -math.cos(el), math.sin(el))) * 20 + Vector((0, 0, .75)); cam.rotation_euler = (math.pi / 2 - el, 0, 0)
s = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); sc.collection.objects.link(s); s.data.energy = 3.1; s.data.angle = .2; s.rotation_euler = (math.radians(38), math.radians(-28), 0); s.data.color = (1, .95, .86)
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.62, .72, .86, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .75
sc.render.engine = 'CYCLES'; sc.cycles.samples = 20; sc.cycles.use_denoising = False; sc.render.film_transparent = True; sc.render.resolution_x, sc.render.resolution_y = 240, 160; sc.view_settings.view_transform = 'Standard'; sc.render.image_settings.color_mode = 'RGBA'
A = Image.new('RGBA', (120 * 16, 240))
for k, e in enumerate(E):
    for q in E:
        for o in q.children: o.hide_render = q is not e
    for i in range(16): e.rotation_euler.z = i * math.pi / 8; sc.render.filepath = f'{T}/c{k}_{i}.png'; bpy.ops.render.render(write_still=True); A.paste(Image.open(sc.render.filepath).resize((120, 80), Image.LANCZOS), (i * 120, k * 80))
a = np.asarray(A).astype(np.float32); al = a[..., 3:] / 255; a[..., :3] *= al; Image.fromarray(a.astype(np.uint8), 'RGBA').save(f'{D}/cat_cars.webp', quality=88, method=6, exact=True); print(os.path.getsize(f'{D}/cat_cars.webp'))
