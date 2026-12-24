# 把 ct_models.py 分批輸出的 .bin 合成一個:去掉重複頂點。py tools/ct_pack.py 資料夾 輸出
import sys, glob, json, struct, numpy as np
head, blob, SKIP = {}, b'', {'p_ale_lo', 'bike_lo'}
for p in sorted(glob.glob(sys.argv[1] + '/*.bin')):
    b = open(p, 'rb').read(); n = struct.unpack('<I', b[:4])[0]; H = json.loads(b[4:4 + n])
    for k, q in H.items():
        if k in SKIP: continue
        o = 4 + n + q['o']; V = q['v']; raw = np.frombuffer(b, 'u1', V * 28, o); P = raw[:V * 8].reshape(V, 8); N = raw[V * 8:V * 12].reshape(V, 4); C = raw[V * 12:V * 16].reshape(V, 4); J = raw[V * 16:V * 24].reshape(V, 8); T = raw[V * 24:V * 28].reshape(V, 4); I = np.frombuffer(b, '<u2', q['i'], o + V * 28)
        A = np.concatenate([P, N, C, J, T], 1); Q = A.copy(); Q[:, 8:11] = (Q[:, 8:11].view('i1') // 6).view('u1'); Q[:, 15] //= 12; _, first, inv = np.unique(Q, axis=0, return_index=True, return_inverse=True); I2 = inv.ravel()[I].reshape(-1, 3); I2 = I2[(I2[:, 0] != I2[:, 1]) & (I2[:, 1] != I2[:, 2]) & (I2[:, 0] != I2[:, 2])]; A = A[first]; W = len(A)
        ix = I2.astype('<u2').tobytes(); ix += b'\0' * (-len(ix) % 4); head[k] = dict(v=W, i=int(I2.size), o=len(blob)); blob += A[:, :8].tobytes() + A[:, 8:12].tobytes() + A[:, 12:16].tobytes() + A[:, 16:24].tobytes() + A[:, 24:28].tobytes() + ix; print(k, V, '->', W, I2.size // 3)
h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); __import__('gzip').open(sys.argv[2], 'wb', 9).write(struct.pack('<I', len(h)) + h + blob); print('KB', len(blob) // 1024)
