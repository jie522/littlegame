# 窗外會走的東西:小火車頭、車廂、帆船、小木船 × 32 個方向 × 白天/晚上 → assets/cat_ride.webp(每格 120×80;前 4 列白天、後 4 列晚上)
# 用法:python tools/cat_ride.py <暫存資料夾> <0~7 只畫一列>(可以同時跑),最後 python tools/cat_ride.py <暫存資料夾> join assets
import bpy, sys, os, math, numpy as np
from mathutils import Vector
from PIL import Image
T, M = sys.argv[1], sys.argv[2]; os.makedirs(T, exist_ok=True)
if M == 'join':
    A = Image.new('RGBA', (3840, 640)); [A.paste(Image.open(f'{T}/r{k}_{i}.png').resize((120, 80), Image.LANCZOS), (i * 120, k * 80)) for k in range(8) for i in range(32)]; a = np.asarray(A).astype(np.float32); al = a[..., 3:] / 255; a[..., :3] *= al; Image.fromarray(a.astype(np.uint8), 'RGBA').save(f'{sys.argv[3]}/cat_ride.webp', quality=86, method=6, exact=True); print(os.path.getsize(f'{sys.argv[3]}/cat_ride.webp')); sys.exit()
M = int(M); N = M > 3; M %= 4; bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
def lin(h): return [((c / 255 + .055) / 1.055) ** 2.4 if c > 10 else c / 3294 for c in bytes.fromhex(h[1:])] + [1]
def mat(h, em=0):
    m = bpy.data.materials.new(h); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = lin(h); b.inputs['Roughness'].default_value = .75; b.inputs['Specular IOR Level'].default_value = .2
    if em and N: b.inputs['Emission Color'].default_value = lin('#ffd28a'); b.inputs['Emission Strength'].default_value = em
    return m
def prism(pts, w, m, par, bev=.07, w2=None): # 側面輪廓拉出寬度;w2:上緣的寬度
    zs = [p[1] for p in pts]; z0, z1 = min(zs), max(zs); f = lambda z: (w + ((w2 or w) - w) * (z - z0) / (z1 - z0)) / 2; n = len(pts); V = [(x, s * f(z), z) for s in (-1, 1) for x, z in pts]; F = [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    me = bpy.data.meshes.new('m'); me.from_pydata(V, [], F); o = bpy.data.objects.new('o', me); sc.collection.objects.link(o); me.materials.append(m); o.parent = par
    if bev: b = o.modifiers.new('b', 'BEVEL'); b.width = bev; b.segments = 3
    return o
def cyl(x, y, z, r, d, m, par): bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=d, location=(x, y, z), rotation=(math.pi / 2, 0, 0), vertices=28); o = bpy.context.object; o.data.materials.append(m); o.parent = par
def ball(x, y, z, s, m, par): bpy.ops.mesh.primitive_uv_sphere_add(radius=1, location=(x, y, z)); o = bpy.context.object; o.scale = s; o.data.materials.append(m); o.parent = par
dark, hub, cream, red, glass, lamp, wood, sail, roof = mat('#3b3638'), mat('#bdb5aa'), mat('#f3e8d0'), mat('#c9563f'), mat('#5b7182', 1.5), mat('#fff3cf', 7), mat('#a8764a'), mat('#fbf6ea'), mat('#8d8a86')
e = bpy.data.objects.new('e', None); sc.collection.objects.link(e); w = 1.12; loft = lambda P, m, z0=0: P
def hull(L, B, H, m, par, z=0, t=.0): # 船身:兩頭尖
    n = 14; V, F = [], []
    for i in range(n + 1):
        u = i / n * 2 - 1; b = B / 2 * (1 - abs(u) ** 2.6) ** .8 * (1 if u > 0 or not t else 1) + (.0 if u > 0 or not t else t * min(1, -u * 1.0)); zt = z + H * (1 + .35 * u * u); V += [(u * L / 2, -b, zt), (u * L / 2 * .9, -b * .55, z), (u * L / 2 * .9, b * .55, z), (u * L / 2, b, zt), (u * L / 2 * .96, -b * .82, zt - .07), (u * L / 2 * .96, b * .82, zt - .07)]
    for i in range(n): a, c = i * 6, i * 6 + 6; F += [(a, a + 1, c + 1, c), (a + 1, a + 2, c + 2, c + 1), (a + 2, a + 3, c + 3, c + 2), (a, c, c + 4, a + 4), (a + 3, a + 5, c + 5, c + 3), (a + 4, c + 4, c + 5, a + 5)]
    me = bpy.data.meshes.new('h'); me.from_pydata(V, [], F); o = bpy.data.objects.new('h', me); sc.collection.objects.link(o); me.materials.append(m); o.parent = par; b = o.modifiers.new('s', 'SOLIDIFY'); b.thickness = .05
def rod(x, y, z0, z1, r, m): bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=z1 - z0, location=(x, y, (z0 + z1) / 2), vertices=12); o = bpy.context.object; o.data.materials.append(m); o.parent = e
if M < 2:
    x0, x1 = -2.2, 2.2; prism([(x0, .28), (x1, .28), (x1, .78), (x0, .78)], w, red, e, .05); nose = [(x0, .74), (x1 - (.0 if M else .02), .74), (x1 - (.0 if M else .16), 1.42), (x0, 1.42)]; prism(nose, w, cream, e, .05); prism([(x0 + .03, 1.38), (x1 - (.03 if M else .2), 1.38), (x1 - (.1 if M else .34), 1.55), (x0 + .1, 1.55)], w * .96, roof, e, .06, w * .72)
    for i in range(6): a = x0 + .22 + i * .68; prism([(a, .92), (a + .5, .92), (a + .5, 1.26), (a, 1.26)], w * 1.02, glass, e, .0)
    prism([(x0 + .1, .06), (x1 - .1, .06), (x1 - .1, .3), (x0 + .1, .3)], w * .7, dark, e, .02)
    if not M: prism([(x1 - .04, .92), (x1 + .0, .92), (x1 - .11, 1.3), (x1 - .15, 1.3)], w * .8, glass, e, 0); [ball(x1 + .0, s * .36, .6, (.06, .12, .1), lamp, e) for s in (-1, 1)]
elif M == 2:
    hull(2.5, .86, .4, cream, e, -.02); hull(2.54, .88, .12, red, e, -.04); prism([(-.7, .4), (.1, .4), (.0, .66), (-.6, .66)], .5, wood, e, .04); prism([(-.5, .47), (-.1, .47), (-.1, .58), (-.5, .58)], .53, glass, e, 0); rod(.22, 0, .3, 2.25, .035, wood)
    def tri(P, bulge, m):
        n = 8; V, F = [], []; A_, B_, C_ = [Vector(p) for p in P]
        for i in range(n + 1):
            for j in range(n + 1 - i): u, v = i / n, j / n; q = A_ * (1 - u - v) + B_ * u + C_ * v; q.y += bulge * 4 * (u * v + u * (1 - u - v) + v * (1 - u - v)) ; V.append(q)
        ix = lambda i, j: sum(n + 1 - q for q in range(i)) + j
        for i in range(n):
            for j in range(n - i):
                F.append((ix(i, j), ix(i + 1, j), ix(i, j + 1)))
                if j < n - i - 1: F.append((ix(i + 1, j), ix(i + 1, j + 1), ix(i, j + 1)))
        me = bpy.data.meshes.new('t'); me.from_pydata(V, [], F); o = bpy.data.objects.new('t', me); sc.collection.objects.link(o); me.materials.append(m); o.parent = e
    tri([(.17, 0, .72), (-1.15, .1, .72), (.17, 0, 2.2)], .2, sail); tri([(.3, 0, .6), (1.2, 0, .5), (.27, 0, 2.05)], .13, red); ball(.22, 0, 2.28, (.07, .07, .07), lamp, e); ball(-1.0, 0, .62, (.06, .06, .07), lamp, e)
else: # 小木船上坐著一隻貓,掛著燈籠
    fur, ear = mat('#f4efe6'), mat('#d98f4e'); hull(3.3, 1.2, .5, wood, e, -.05); prism([(-.9, .36), (-.55, .36), (-.55, .42), (-.9, .42)], .95, cream, e, .01); prism([(.5, .36), (.8, .36), (.8, .42), (.5, .42)], .95, cream, e, .01)
    ball(-.7, 0, .72, (.3, .27, .36), fur, e); ball(-.62, 0, 1.2, (.25, .27, .24), fur, e); ball(-.68, .08, 1.32, (.17, .16, .14), ear, e)
    for s in (-1, 1): bpy.ops.mesh.primitive_cone_add(radius1=.1, depth=.2, location=(-.62, s * .16, 1.45), vertices=12); o = bpy.context.object; o.data.materials.append(ear); o.parent = e
    ball(-1.05, .1, .5, (.3, .08, .08), ear, e); rod(1.35, 0, .4, 1.5, .03, dark); ball(1.35, 0, 1.36, (.13, .13, .17), lamp, e); [ball(-.36, s * .1, 1.18, (.02, .035, .045), dark, e) for s in (-1, 1)]
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = 4.8; el = math.radians(20); cam.location = Vector((0, -math.cos(el), math.sin(el))) * 20 + Vector((0, 0, .75)); cam.rotation_euler = (math.pi / 2 - el, 0, 0)
s = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); sc.collection.objects.link(s); s.data.energy = .32 if N else 3.1; s.data.angle = .2; s.rotation_euler = (math.radians(38), math.radians(-28), 0); s.data.color = (.55, .7, 1) if N else (1, .95, .86)
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.62, .72, .86, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .1 if N else .75
sc.render.engine = 'CYCLES'; sc.cycles.samples = 16; sc.render.threads_mode = 'FIXED'; sc.render.threads = 1; sc.cycles.use_denoising = False; sc.render.film_transparent = True; sc.render.resolution_x, sc.render.resolution_y = 240, 160; sc.view_settings.view_transform = 'Standard'; sc.render.image_settings.color_mode = 'RGBA'
k0 = M + 4 * N
for i in range(32): e.rotation_euler.z = i * math.pi / 16; sc.render.filepath = f'{T}/r{k0}_{i}.png'; bpy.ops.render.render(write_still=True)
