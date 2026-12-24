# 把 cat_room.py 烘焙的光(降噪後)乘上材質顏色,存成 assets/cat_room_*.webp;形狀存成 assets/cat_room.bin(位置 u16、UV u16、索引 u16,gzip)
# 用法:python tools/cat_room_post.py <烘焙資料夾> <assets>。貼圖存的是 sqrt(亮度 / 4)
import sys, os, json, struct, gzip
import numpy as np, cv2
from PIL import Image
S, A = sys.argv[1:3]
for g in 'abc':
    col = np.load(f'{S}/{g}_col.npy').astype('f4')[..., :3]; n = col.shape[0]
    for t in ('day', 'night'):
        L = np.load(f'{S}/{g}_{t}.npy').astype('f4')[..., :3]; e = np.sqrt(np.clip(L / 8, 0, 1)); q = (e * 255).round().astype('u1')
        d = cv2.fastNlMeansDenoisingColored(q, None, 5 if t == 'day' else 6, 8, 5, 15).astype('f4') / 255; d = cv2.GaussianBlur(d, (0, 0), .8); d = cv2.resize(d, (n, n), interpolation=cv2.INTER_CUBIC).clip(0, 1); o = d * d * 8 * col
        im = Image.fromarray((np.sqrt(np.clip(o / 4, 0, 1)) * 255 + np.random.RandomState(1).rand(n, n, 1) * .9).clip(0, 255).astype('u1')); im.save(f'{A}/cat_room_{g}_{t}.webp', quality=84 if g != 'c' else 92, method=6); print(g, t, n, 'L', L.mean().round(3), 'max', np.percentile(o, 99).round(2), os.path.getsize(f'{A}/cat_room_{g}_{t}.webp'))
sys.path.insert(0, os.path.join(os.path.dirname(__file__))); 
b = open(f'{S}/room.glb', 'rb').read(); k = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + k]); B = b[28 + k:]; CT = {5123: '<u2', 5125: '<u4', 5126: '<f4'}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}
def acc(i): a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; c = NC[a['type']]; return np.frombuffer(B, CT[a['componentType']], a['count'] * c, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, c)
H = {'g': {}}; out = b''
for nd in j['nodes']:
    p = j['meshes'][nd['mesh']]['primitives'][0]; P, U, I = acc(p['attributes']['POSITION']), acc(p['attributes']['TEXCOORD_0']), acc(p['indices']).ravel(); assert len(P) < 65536 and not nd.get('rotation')
    parts = [np.round((P + 10) / 20 * 65535).astype('<u2'), np.round(U.clip(0, 1) * 65535).astype('<u2'), I.astype('<u2')]; H['g'][nd['name'][-1]] = [len(out), len(P), len(I)]
    for q in parts: out += q.tobytes(); out += b'\0' * (-len(out) % 4)
    print(nd['name'], len(P), len(I) // 3)
h = json.dumps(H).encode(); h += b' ' * (-len(h) % 4); open(f'{A}/cat_room.bin', 'wb').write(gzip.compress(struct.pack('<I', len(h)) + h + out, 9)); print('bin', os.path.getsize(f'{A}/cat_room.bin'))
