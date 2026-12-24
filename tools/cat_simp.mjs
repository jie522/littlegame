// 皮膚減面:simp.mjs <in.bin> <nv> <ni> <target tris> <out.bin>
import fs from 'fs'; import { createRequire } from 'module'; import { pathToFileURL } from 'url'; import path from 'path';
const { MeshoptSimplifier: M } = await import(pathToFileURL(createRequire(path.resolve('x.js')).resolve('meshoptimizer')).href); // 套件裝在工作資料夾
await M.ready; const [, , fi, nv, ni, tt, fo] = process.argv; const b = fs.readFileSync(fi), ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
const pos = new Float32Array(ab, 0, nv * 3), at = new Float32Array(ab, nv * 12, nv * 7), idx = new Uint32Array(ab, nv * 40, +ni);
const [r, err] = M.simplifyWithAttributes(idx, pos, 3, at, 7, [.5, .5, .5, .6, .6, .6, 3], null, tt * 3, 0.03, ['LockBorder']);
console.log('tris', ni / 3, '->', r.length / 3, 'err', err); fs.writeFileSync(fo, Buffer.from(r.buffer, r.byteOffset, r.byteLength));
