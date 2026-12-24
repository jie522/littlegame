# 把 cat_room.py 烘焙的光降噪(Blender 內附的 OpenImageDenoise)、乘上材質顏色,存成 assets/cat_room_*.webp;形狀存成 assets/cat_room.bin
# 用法:python tools/cat_room_post.py <烘焙資料夾> <assets>。貼圖存的是 sqrt(亮度 / 4)(晚上 / 1.6,暗部才夠細);bin:位置 u16、烘焙 UV u16、細節 UV i16(/512)、法線 i8+貼圖編號、材質(凹凸、光滑、絨毛)u8、索引 u16,gzip
import sys, os, json, struct, gzip, ctypes as C, glob
import numpy as np, cv2, bpy
from PIL import Image
S, A = sys.argv[1:3]
D = C.CDLL(next(f for d in sys.path for f in glob.glob(os.path.join(d, 'bpy', 'lib', 'libOpenImageDenoise.so*')))); vp = C.c_void_p
for f, r, a in (('oidnNewDevice', vp, [C.c_int]), ('oidnCommitDevice', None, [vp]), ('oidnNewFilter', vp, [vp, C.c_char_p]), ('oidnSetSharedFilterImage', None, [vp, C.c_char_p, vp, C.c_int] + [C.c_size_t] * 5), ('oidnSetFilterBool', None, [vp, C.c_char_p, C.c_bool]), ('oidnCommitFilter', None, [vp]), ('oidnExecuteFilter', None, [vp]), ('oidnGetDeviceError', C.c_int, [vp, C.POINTER(C.c_char_p)])): q = getattr(D, f); q.restype = r; q.argtypes = a
dev = D.oidnNewDevice(1); D.oidnCommitDevice(dev)
def denoise(L):  # 降噪,留住影子的邊
    L = np.ascontiguousarray(L, 'f4').copy(); o = np.zeros_like(L); h, w = L.shape[:2]; f = D.oidnNewFilter(dev, b'RT'); D.oidnSetFilterBool(f, b'hdr', True)
    for n, a in ((b'color', L), (b'output', o)): D.oidnSetSharedFilterImage(f, n, a.ctypes.data, 3, w, h, 0, 0, 0)
    D.oidnCommitFilter(f); D.oidnExecuteFilter(f); e = C.c_char_p(); assert D.oidnGetDeviceError(dev, C.byref(e)) == 0, e.value; return o
if __name__ == '__main__':
    for g in 'abc':
        col = np.load(f'{S}/{g}_col.npy').astype('f4')[..., :3]; n = col.shape[0]
        for t in ('day', 'night'):
            if not os.path.exists(f'{S}/{g}_{t}.npy'): continue
            d = denoise(np.load(f'{S}/{g}_{t}.npy').astype('f4')[..., :3]); d = np.sqrt(d.clip(0, 8)); d = cv2.resize(d, (n, n), interpolation=cv2.INTER_CUBIC).clip(0); o = d * d * col
            im = Image.fromarray((np.sqrt(np.clip(o / (4 if t == 'day' else 1.6), 0, 1)) * 255 + np.random.RandomState(1).rand(n, n, 1) * .9).clip(0, 255).astype('u1')); im.save(f'{A}/cat_room_{g}_{t}.webp', quality=90 if t == 'day' else 94, method=6); print(g, t, n, 'max', np.percentile(o, 99).round(2), os.path.getsize(f'{A}/cat_room_{g}_{t}.webp'))
    P_ = [denoise(np.load(f'{S}/pano_{t}.npy').astype('f4')[..., :3]) for t in ('day', 'night') if os.path.exists(f'{S}/pano_{t}.npy')]
    if len(P_) == 2: Image.fromarray((np.sqrt(np.clip(np.concatenate(P_, 0) / 8, 0, 1)) * 255).round().astype('u1')).save(f'{A}/cat_env.webp', quality=88, method=6)  # 上半白天、下半晚上;sqrt(亮度 / 8)
    Z = np.load(f'{S}/room.npz'); H = {'g': {}}; out = b''
    for g in 'abc':
        P, N, U, Dv, M, I = (Z[f'{g}_{k}'] for k in 'PNUDMI'); tl = I.reshape(-1, 3)
        q = [np.round((P + 10) / 20 * 65535).clip(0, 65535).astype('<u2'), np.round(U.clip(0, 1) * 65535).astype('<u2'), np.round(Dv.clip(-63, 63) * 512).astype('<i2'), np.concatenate([np.round(N * 127).astype('i1'), M[:, :1].astype('i1')], 1), np.concatenate([np.round(M[:, 1:].clip(0, 1) * 255), np.zeros((len(M), 1))], 1).astype('u1')]
        key = np.concatenate([a.reshape(len(P), -1).view('u1').reshape(len(P), -1) for a in map(np.ascontiguousarray, q)], 1); _, fi, inv = np.unique(key.view([('', key.dtype)] * key.shape[1]).ravel(), return_index=True, return_inverse=True); T = inv.ravel()[I].reshape(-1, 3); T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])]
        od = np.full(len(fi), -1); k = 0; lst = []  # 照三角形用到的順序重排頂點,比較好壓縮
        for v in T.ravel():
            if od[v] < 0: od[v] = k; k += 1; lst.append(v)
        T = od[T].ravel(); sel = fi[lst]; assert k < 65536, k; H['g'][g] = [len(out), k, len(T)]
        for a in [a[sel] for a in q] + [T.astype('<u2')]: out += a.tobytes(); out += b'\0' * (-len(out) % 4)
        print(g, 'v', k, 'tri', len(T) // 3)
    h = json.dumps(H).encode(); h += b' ' * (-len(h) % 4); open(f'{A}/cat_room.bin', 'wb').write(gzip.compress(struct.pack('<I', len(h)) + h + out, 9)); print('bin', os.path.getsize(f'{A}/cat_room.bin'))
