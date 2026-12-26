/* 貓咪日常:人物。照角色設定圖做的兩個人(m:黑框眼鏡、帽T、白短褲;w:短鮑伯頭、毛毛上衣、牛仔褲)。
   身體是一圈一圈接起來的,手腳用兩段骨頭算彎曲;只要告訴它要站哪裡、做什麼,自己會走過去 */
import * as THREE from 'three'; import { V3, clamp, lerp, damp, toon, decal, LIT } from './cat3d.js';

export const FOLK = { m: '短髮眼鏡', w: '短鮑伯頭' };
const SK = '#fbd3b0', HAIR = '#3b3634', LINE = '#3a2c26', PI = Math.PI, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const curve = L => x => { let i = 0; while (i < L.length - 2 && x > L[i + 1][0]) i++; const [a, ...p] = L[i], [b, ...q] = L[i + 1], k = ss(a, b, x); return p.map((v, j) => lerp(v, q[j], k)); }; // 照高度查每一圈的大小

/* 一個面:f(u, v) 給點;wu:左右接起來 */
function sheet(nu, nv, f, mat, wu = true) {
  const g = new THREE.BufferGeometry(), w = wu ? nu : nu + 1, p = new Float32Array(w * (nv + 1) * 3), ix = []; for (let j = 0; j <= nv; j++) for (let i = 0; i < w; i++) p.set(f(i / nu, j / nv), (j * w + i) * 3);
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * w + i, b = j * w + (i + 1) % w, c = a + w, d = b + w; ix.push(a, b, c, b, d, c); } g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return new THREE.Mesh(g, mat);
}
const ball = (r, m, x, y, z, k = [1, 1, 1]) => { const q = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 20), m); q.position.set(x, y, z); q.scale.set(...k); return q; };
const pipe = (L, r, m, n = 24, closed = false) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(L.map(p => V3(...p)), closed), n, r, 10, closed), m);
/* 同一組裡同一種顏色的零件併成一塊,手機畫得比較快 */
function fuse(g) {
  const by = new Map(); g.children.forEach(m => { if (m.isMesh && m.frustumCulled && !m.userData.solo) (by.get(m.material) || by.set(m.material, []).get(m.material)).push(m); });
  by.forEach((L, mat) => { if (L.length < 2) return; const p = [], n = [], ix = []; L.forEach(m => { m.updateMatrix(); const q = m.geometry; q.applyMatrix4(m.matrix); const o = p.length / 3; for (const v of q.attributes.position.array) p.push(v); for (const v of q.attributes.normal.array) n.push(v); for (const i of q.index.array) ix.push(i + o); g.remove(m); q.dispose(); });
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); q.setIndex(ix); g.add(new THREE.Mesh(q, mat)); });
}
const loop = (Y, S, z = [0, 1]) => (u, v) => { const y = lerp(Y[0], Y[1], v), [a, b, o = 0] = S(y), t = u * 2 * PI; return [a * Math.sin(t), y, b * Math.cos(t) + o]; };

/* 臉:畫在畫布上,從正面貼到頭上。eye:0 張開、1 閉著、2 笑瞇眼;open:嘴巴張開笑 */
function faceTex(w, eye, open) {
  const c = document.createElement('canvas'), S = 512; c.width = c.height = S; const x = c.getContext('2d'), X = v => (v / 0.7 + 0.5) * S, Y = v => S - v / 0.8 * S, k = S / 0.7; x.fillStyle = SK; x.fillRect(0, 0, S, S); x.lineCap = x.lineJoin = 'round'; x.strokeStyle = LINE;
  const ex = w ? 0.135 : 0.146, ey = w ? 0.33 : 0.4, L = (lw, f) => { x.lineWidth = lw; x.beginPath(); f(); x.stroke(); };
  for (const s of [-1, 1]) {
    const g = x.createRadialGradient(X(s * (w ? 0.18 : 0.19)), Y(ey - 0.095), 2, X(s * (w ? 0.18 : 0.19)), Y(ey - 0.095), 40); g.addColorStop(0, w ? 'rgba(244,140,120,.62)' : 'rgba(244,150,125,.4)'); g.addColorStop(1, 'rgba(244,150,125,0)'); x.fillStyle = g; x.fillRect(0, 0, S, S);
    if (eye === 0) { const r = w ? 0.033 : 0.03, h = w ? 0.05 : 0.044; x.fillStyle = '#fffaf4'; x.beginPath(); x.ellipse(X(s * ex), Y(ey), 0.052 * k, h * 1.02 * k, 0, 0, 7); x.fill(); x.fillStyle = '#4a3227'; x.beginPath(); x.ellipse(X(s * ex), Y(ey - 0.002), r * k, h * 0.92 * k, 0, 0, 7); x.fill(); x.fillStyle = '#241612'; x.beginPath(); x.ellipse(X(s * ex), Y(ey), r * 0.6 * k, h * 0.6 * k, 0, 0, 7); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(X(s * ex + 0.011), Y(ey + 0.019), 6, 0, 7); x.fill(); L(w ? 8 : 6, () => { x.moveTo(X(s * (ex - 0.052)), Y(ey + 0.027)); x.quadraticCurveTo(X(s * ex), Y(ey + 0.07), X(s * (ex + 0.056)), Y(ey + 0.02)); }); if (w) L(5, () => { x.moveTo(X(s * (ex + 0.052)), Y(ey + 0.024)); x.lineTo(X(s * (ex + 0.074)), Y(ey + 0.034)); }); }
    else { const q = eye === 2 ? 1 : -1; L(8, () => { x.moveTo(X(s * (ex - 0.055)), Y(ey - 0.016 * q)); x.quadraticCurveTo(X(s * ex), Y(ey + 0.05 * q), X(s * (ex + 0.055)), Y(ey - 0.016 * q)); }); }
    L(w ? 6 : 13, () => { const b = w ? 0.425 : 0.525; x.moveTo(X(s * (ex - 0.055)), Y(b - 0.004)); x.quadraticCurveTo(X(s * ex), Y(b + 0.03), X(s * (ex + 0.06)), Y(b - 0.008)); });
  }
  x.globalAlpha = 0.6; L(4, () => { const n = w ? 0.232 : 0.262; x.moveTo(X(-0.013), Y(n)); x.quadraticCurveTo(X(0), Y(n - 0.013), X(0.014), Y(n)); }); x.globalAlpha = 1; const my = w ? 0.155 : 0.17, mw = w ? 0.085 : 0.1;
  if (open) { x.fillStyle = '#b8504a'; const lip = () => { x.beginPath(); x.moveTo(X(-mw), Y(my)); x.quadraticCurveTo(X(0), Y(my - 0.018), X(mw), Y(my)); x.quadraticCurveTo(X(0.05), Y(my - 0.085), X(0), Y(my - 0.085)); x.quadraticCurveTo(X(-0.05), Y(my - 0.085), X(-mw), Y(my)); }; lip(); x.fill(); x.save(); x.clip(); x.fillStyle = '#fffaf2'; x.fillRect(0, Y(my + 0.01), S, 0.031 * k); x.fillStyle = '#ee938a'; x.beginPath(); x.ellipse(X(0), Y(my - 0.088), 26, 17, 0, 0, 7); x.fill(); x.restore(); lip(); x.lineWidth = 6; x.stroke(); }
  else L(6, () => { x.moveTo(X(-mw), Y(my)); x.quadraticCurveTo(X(0), Y(my - 0.04), X(mw), Y(my)); }); return c;
}

/* 會彎的手腳:A 根、C 末端、pole 關節往哪邊彎 */
const T1 = V3(), T2 = V3(), T3 = V3(), T4 = V3(), T5 = V3(), T6 = V3();
function makeLimb(l1, l2, zones, ns = 20) {
  const g = new THREE.Group(), L = l1 + l2, B = V3(), Zs = zones.map(([a, b, rad, mat, n = 14]) => { const m = sheet(ns, n, () => [0, 0, 0], mat); m.frustumCulled = false; g.add(m); return { a, b, rad, m, n }; }), end = new THREE.Object3D(); g.add(end); const mx = new THREE.Matrix4();
  return { g, end, B, set(A, C, pole) {
    T1.copy(C).sub(A); let d = T1.length() || 1e-3; T1.divideScalar(d); const D1 = clamp(d, Math.abs(l1 - l2) + 0.02, L - 0.004), a = (l1 * l1 - l2 * l2 + D1 * D1) / (2 * D1), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)); T2.copy(pole).addScaledVector(T1, -pole.dot(T1)).normalize(); const E = T3.copy(A).addScaledVector(T1, D1); B.copy(A).addScaledVector(T1, a).addScaledVector(T2, h); const N = T4.crossVectors(T1, T2).normalize(), r = Math.min(l1, l2) * 0.5, d1 = V3().subVectors(B, A).normalize(), d2 = V3().subVectors(E, B).normalize();
    const at = (s, p, t) => { if (s < l1 - r) { p.copy(A).addScaledVector(d1, s); t.copy(d1); } else if (s > l1 + r) { p.copy(B).addScaledVector(d2, s - l1); t.copy(d2); } else { const u = (s - l1 + r) / (2 * r); t.copy(d1).multiplyScalar(1 - u).addScaledVector(d2, u).normalize(); p.copy(B).addScaledVector(d1, -r * (1 - u) * (1 - u)).addScaledVector(d2, r * u * u); } };
    for (const z of Zs) { const P = z.m.geometry.attributes.position, q = P.array; let o = 0; for (let j = 0; j <= z.n; j++) { const v = j / z.n, s = lerp(z.a, z.b, v) * L, R = z.rad(v), [ra, rb = ra] = Array.isArray(R) ? R : [R]; at(s, T5, T6); const yx = T6.y * N.z - T6.z * N.y, yy = T6.z * N.x - T6.x * N.z, yz = T6.x * N.y - T6.y * N.x; for (let i = 0; i < ns; i++) { const t = i / ns * 2 * PI, c = Math.cos(t) * ra, e = Math.sin(t) * rb; q[o++] = T5.x + N.x * c + yx * e; q[o++] = T5.y + N.y * c + yy * e; q[o++] = T5.z + N.z * c + yz * e; } } P.needsUpdate = true; z.m.geometry.computeVertexNormals(); }
    end.position.copy(E); T5.crossVectors(d2, N); mx.makeBasis(N, T5, d2); end.quaternion.setFromRotationMatrix(mx); } };
}

export function makeFolk(kind, id0 = 130) {
  const W = kind === 'w', root = new THREE.Group(), body = new THREE.Group(), chest = new THREE.Group(), head = new THREE.Group(); let nid = id0; const T = (c, o) => toon(c, { id: nid++, ...o });
  const skin = T(SK), hair = T(HAIR), cl = W ? '#b9c3b2' : '#deae5c', top = T(cl), slv = [T(cl), T(cl)], cuff = T(W ? '#adb8a6' : '#d29a42'), pant = T(W ? '#6e8aa8' : '#f7f4ec'), white = T('#fdfaf2'), shoe = T(W ? '#eee2c4' : '#b9b6b1'), sole = T(W ? '#fbf7ec' : '#98948f');
  const HIP = W ? 1.86 : 1.84, SH = W ? [0.27, 1.07] : [0.32, 1.12], NK = W ? 1.29 : 1.33, AN = W ? 0.2 : 0.17; root.add(body); body.add(chest); chest.add(head); head.position.set(0, NK + (W ? 0.09 : 0.05), 0.05);

  /* 上半身 */
  const S1 = curve(W ? [[0, 0.37, 0.27], [0.1, 0.37, 0.27], [0.14, 0.41, 0.31], [0.4, 0.425, 0.32], [0.8, 0.405, 0.3], [1.02, 0.375, 0.265], [1.16, 0.3, 0.21], [1.27, 0.19, 0.16], [1.33, 0.165, 0.15]] : [[0, 0.44, 0.31], [0.1, 0.44, 0.31], [0.14, 0.49, 0.35], [0.4, 0.5, 0.36], [0.8, 0.48, 0.335], [1.06, 0.44, 0.29], [1.22, 0.34, 0.23], [1.33, 0.2, 0.18]]), TP = W ? 1.27 : 1.33;
  chest.add(sheet(36, 22, loop([0.1, TP], S1), top), sheet(36, 4, loop([-0.02, 0.1], S1), cuff)); if (W) chest.add(sheet(32, 6, (u, v) => { const t = u * 2 * PI, a = v * 2 * PI; return [(0.175 + 0.036 * Math.cos(a)) * Math.sin(t), 1.28 + 0.045 * Math.sin(a) - 0.035 * Math.cos(t), (0.155 + 0.036 * Math.cos(a)) * Math.cos(t)]; }, cuff));
  else { // 帽子、抽繩、大口袋
    const hd = T('#d8a147'), hd2 = T('#c8913b'); chest.add(sheet(36, 12, (u, v) => { const t = u * 2 * PI, a = v * 2 * PI, f = Math.cos(t), r = 0.085 + 0.035 * (1 - f) / 2, y = 1.29 - 0.12 * ss(0.2, 1, f) + 0.05 * (1 - f) / 2; return [(0.245 + r * Math.cos(a)) * Math.sin(t), y + r * 1.15 * Math.sin(a), (0.215 + r * Math.cos(a)) * f - 0.01]; }, hd), ball(0.3, hd2, 0, 1.13, -0.3, [1.08, 0.86, 0.46]), ...[-1, 1].map(s => pipe([[s * 0.12, 1.12, 0.31], [s * 0.125, 0.98, 0.35], [s * 0.12, 0.76, 0.37]], 0.013, white, 12)), ...[-1, 1].map(s => ball(0.022, white, s * 0.12, 0.75, 0.372, [1, 1.5, 1])));
    const pk = sheet(14, 8, (u, v) => { const y = 0.12 + 0.36 * v, w = lerp(0.62, 0.3, ss(0.25, 1, v)), t = (u * 2 - 1) * w / 0.62 * 0.72, [a, b] = S1(y); return [(a + 0.016) * Math.sin(t), y, (b + 0.016) * Math.cos(t)]; }, cuff, false); chest.add(pk); }
  chest.add(sheet(20, 4, (u, v) => { const t = u * 2 * PI, r = 0.118 + 0.02 * (1 - v); return [r * Math.sin(t), lerp(NK - 0.12, NK + 0.32, v), r * Math.cos(t) + 0.02 * v]; }, skin));

  /* 頭:原點在下巴 */
  const FH = W ? 0.7 : 0.78, FW = curve(W ? [[0, 0.04, 0.09, 0.12], [0.04, 0.135, 0.16, 0.07], [0.13, 0.215, 0.23, 0.02], [0.26, 0.262, 0.258, 0], [0.42, 0.268, 0.255, 0], [0.55, 0.25, 0.24, 0], [0.7, 0.1, 0.1, 0]] : [[0, 0.06, 0.1, 0.12], [0.04, 0.17, 0.18, 0.06], [0.13, 0.26, 0.245, 0.02], [0.28, 0.3, 0.27, 0], [0.46, 0.3, 0.265, 0], [0.62, 0.27, 0.25, 0], [0.78, 0.1, 0.1, 0]]), fc = loop([0, FH], FW), ny = W ? 0.25 : 0.28, fm = sheet(64, 40, (u, v) => { const p = fc(u, v); if (p[2] > 0) p[2] += (W ? 0.028 : 0.036) * Math.exp(-((p[0] / 0.03) ** 2) - ((p[1] - ny - 0.012) / (p[1] > ny ? 0.05 : 0.022)) ** 2); return p; }, null);
  { const p = fm.geometry.attributes.position, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { const f = p.getZ(i) > 0.02; uv[i * 2] = f ? p.getX(i) / 0.7 + 0.5 : p.getX(i) > 0 ? 0.97 : 0.03; uv[i * 2 + 1] = p.getY(i) / 0.8; } fm.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); }
  const FM = [[0, 0], [1, 0], [2, 1], [0, 1]].map(([a, b]) => decal(faceTex(W, a, b), skin.uniforms.id.value, 1)); fm.material = FM[0]; fm.userData.solo = 1; head.add(fm);
  const HT = W ? 0.79 : 0.9, YE = W ? 0.42 : 0.52, jag = (t, n) => Math.abs(((t * n / PI) % 2 + 2) % 2 - 1), HS = (t, v, k = 1) => { // t:從正面算的角度,v:頭頂 0 到髮尾 1
    const a = Math.abs(t), f = Math.cos(t); let y1; if (W) y1 = lerp((t < -0.3 ? 0.44 : 0.5 - 0.09 * ss(-0.1, 0.9, t)) + 0.13 * Math.exp(-(((t + 0.3) / 0.13) ** 2)), 0.0 + 0.02 * f, ss(0.72, 0.98, a)) - 0.035 * jag(t, 9); else y1 = lerp(lerp(0.6 + 0.07 * Math.exp(-(((t - 0.25) / 0.14) ** 2)), 0.4, ss(0.72, 0.95, a)), lerp(0.47, 0.08, ss(1.75, 2.25, a)), ss(1.02, 1.3, a)) - 0.06 * jag(t + 0.1, 11);
    const y = HT - (HT - y1) * v ** 1.75, e = y > YE ? Math.sqrt(Math.max(0, 1 - ((y - YE) / (HT - YE)) ** 2)) : 1 + (W ? 0.16 * ss(YE, 0, y) : -0.36 * ss(0.42, 0, y)), tip = 1 - (W ? 0.1 : 0.05) * ss(0.82, 1, v), lk = 1 + 0.022 * Math.cos(t * (W ? 18 : 22)) * v, r = e * tip * lk * k; return [(W ? 0.345 : 0.345) * r * Math.sin(t), y, (f > 0 ? (W ? 0.31 : 0.33) : (W ? 0.36 : 0.35)) * r * f]; };
  head.add(sheet(110, 26, (u, v) => HS(u * 2 * PI - PI, Math.max(v, 0.004)), hair)); const shine = toon('#69615d', { id: hair.uniforms.id.value }); [-1.15, -0.85, -0.5, 0.35, 0.62, 0.95, 1.3, 2.3, 2.6, -2.4, -2.75].forEach((t, i) => head.add(sheet(2, 5, (u, v) => HS(t + (u - 0.5) * 0.09 * Math.sin(PI * clamp(v, 0.03, 0.97)), 0.47 + (i % 3) * 0.03 + v * 0.13, 1.012), shine, false)));
  const tuft = (t, v0, len, w, lift, sw) => head.add(sheet(8, 9, (u, v) => { const a = u * 2 * PI, p = V3(...HS(t + sw * v, v0 + len * v, 1 + lift * 0.5 * v * v)), q = w * Math.sqrt(1 - v) * (0.7 + 0.6 * v), sd = V3(Math.cos(t), 0, -Math.sin(t)); return [p.x + sd.x * q * Math.sin(a), p.y + q * 0.55 * Math.cos(a), p.z + sd.z * q * Math.sin(a)]; }, hair)); // 翹起來的一撮
  if (!W) { const ear = T('#f7cba6'); [[0.5, 0.12, 0.26, 0.05, 0.3, 0.7], [-0.5, 0.14, 0.24, 0.05, 0.26, -0.8], [1.2, 0.2, 0.3, 0.055, 0.22, 0.4], [-1.3, 0.2, 0.3, 0.055, 0.24, -0.4], [2.4, 0.16, 0.3, 0.05, 0.22, 0.5], [-2.3, 0.2, 0.3, 0.055, 0.2, -0.4], [0.1, 0.04, 0.2, 0.05, 0.2, 1.1], [2, 0.05, 0.2, 0.05, 0.22, 0.8]].forEach(q => tuft(...q));
    for (const s of [-1, 1]) head.add(ball(0.085, ear, s * 0.322, 0.335, -0.01, [0.55, 1.1, 0.75])); // 眼鏡
    const gl = T('#2f2a2a'); for (const s of [-1, 1]) { const L = []; for (let i = 0; i < 28; i++) { const t = i / 28 * 2 * PI, c = Math.cos(t), e = Math.sin(t), q = 1 / (Math.abs(c) ** 4 + Math.abs(e) ** 4) ** 0.25; L.push([s * 0.15 + 0.112 * c * q, 0.4 + 0.074 * e * q, 0.305 - Math.abs(s * 0.15 + 0.112 * c * q) * 0.16]); } head.add(pipe(L, 0.0095, gl, 56, true), pipe([[s * 0.262, 0.43, 0.262], [s * 0.315, 0.43, 0.15], [s * 0.335, 0.41, 0.0]], 0.009, gl, 10)); } head.add(pipe([[-0.036, 0.425, 0.295], [0, 0.432, 0.302], [0.036, 0.425, 0.295]], 0.0095, gl, 6)); }

  /* 骨盆、腿、鞋、手 */
  const PV = curve(W ? [[-0.3, 0.12, 0.1], [-0.2, 0.3, 0.2], [0, 0.37, 0.255], [0.12, 0.35, 0.245]] : [[-0.36, 0.2, 0.12], [-0.22, 0.4, 0.25], [0, 0.44, 0.3], [0.12, 0.42, 0.29]]), pel = sheet(32, 10, loop([-0.3, 0.12], PV), pant); body.add(pel);
  let fit = 0; const legZ = W ? [[0, 0.95, v => { const [r] = R1(v); return r; }, pant, 26], [0.93, 1, () => 0.085, skin, 3]] : [[0, 0.44, v => v > 0.99 ? 0.15 : [lerp(0.245, lerp(0.265, 0.21, fit), v), lerp(0.235, lerp(0.265, 0.2, fit), v)], pant, 16], [0.1, 0.8, v => R2(v)[0], skin, 22], [0.76, 1, v => 0.118 - 0.012 * Math.sin(v * PI), white, 6]], R1 = curve([[0, 0.205], [0.25, 0.205], [0.5, 0.16], [0.62, 0.158], [0.9, 0.128], [1, 0.135]]), R2 = curve([[0, 0.17], [0.4, 0.165], [0.56, 0.145], [0.75, 0.15], [1, 0.112]]);
  const leg = [1, -1].map(() => makeLimb(0.84, 0.84, legZ)), arm = [0, 1].map(i => makeLimb(0.6, 0.6, [[0, 0.92, v => RA(v)[0], slv[i], 28], [0.9, 1.0, () => (W ? 0.098 : 0.108), cuff, 3], [0.95, 1.05, () => 0.055, skin, 3]])), RA = curve(W ? [[0, 0.02], [0.03, 0.09], [0.08, 0.128], [0.18, 0.15], [0.5, 0.145], [0.85, 0.165], [1, 0.1]] : [[0, 0.02], [0.03, 0.1], [0.08, 0.145], [0.18, 0.172], [0.5, 0.168], [0.85, 0.18], [1, 0.11]]);
  leg.forEach(l => body.add(l.g)); arm.forEach(l => root.add(l.g));
  const foot = [1, -1].map(s => { const g = new THREE.Group(), out = v => (W ? 0.108 : 0.122) * Math.sqrt(Math.max(0, 1 - Math.abs(2 * v - 1) ** 3.2)) * (0.86 + 0.22 * v), z = v => lerp(-0.15, W ? 0.4 : 0.44, v); // 腳底在 y = -AN
    g.add(sheet(20, 16, (u, v) => { const t = u * 2 * PI, y = Math.sin(t); return [out(v) * 1.08 * Math.cos(t) + s * 0.02 * v, -AN + 0.032 + 0.032 * Math.sign(y) * Math.abs(y) ** 0.4, z(v)]; }, sole)); const up = W ? v => lerp(0.2, 0.1, ss(0.3, 0.85, v)) : v => 0.135 * Math.sqrt(Math.max(0, 1 - ((v - 0.45) / 0.56) ** 4)); if (W) g.add(sheet(20, 16, (u, v) => { const t = u * PI, y = Math.sin(t); return [out(v) * Math.cos(t) + s * 0.02 * v, -AN + 0.05 + up(v) * y ** 0.7, z(v)]; }, shoe, false), ...[0, 1, 2].map(i => pipe([[-0.06, -AN + 0.215 - i * 0.027, 0.09 + i * 0.05], [0, -AN + 0.235 - i * 0.027, 0.1 + i * 0.05], [0.06, -AN + 0.215 - i * 0.027, 0.09 + i * 0.05]], 0.011, sole, 6)));
    else g.add(ball(0.1, white, 0, -AN + 0.1, 0.1, [0.95, 0.75, 2.3]), sheet(20, 10, (u, v) => { const t = u * PI, q = lerp(0.42, 1, v); return [out(q) * 1.06 * Math.cos(t) + s * 0.02 * q, -AN + 0.05 + 0.15 * Math.sqrt(Math.max(0, 1 - ((q - 0.42) / 0.6) ** 3)) * Math.sin(t) ** 0.7, z(q)]; }, shoe, false)); body.add(g); return g; });
  const hand = [1, -1].map((s, i) => { const g = new THREE.Group(); g.add(ball(0.075, skin, 0, 0, 0.09, [0.62, 1, 1.25])); for (let k = 0; k < 4; k++) g.add(pipe([[0, 0.05 - k * 0.034, 0.14], [s * 0.006, 0.052 - k * 0.035, 0.21], [s * 0.022, 0.05 - k * 0.034, 0.262 - Math.abs(k - 1.3) * 0.014]], 0.021, skin, 6), ball(0.021, skin, s * 0.022, 0.05 - k * 0.034, 0.262 - Math.abs(k - 1.3) * 0.014)); g.add(pipe([[0, 0.05, 0.06], [s * 0.018, 0.1, 0.11], [s * 0.022, 0.108, 0.16]], 0.024, skin, 6), ball(0.024, skin, s * 0.022, 0.108, 0.16)); arm[i].end.add(g); return g; });

  [chest, head, ...hand, ...foot].forEach(fuse);

  /* ---- 動作 ---- */
  const st = { x: 0, z: 0, yaw: 0, tx: 0, tz: 0, ty: 0, pose: 'stand', seat: 0, hand: null, look: null, joy: 0, ph: 0, v: 0, new: 1, blink: 3 }, cur = { hy: HIP, hz: 0, ln: 0, hw: 0, hp: 0 }, F = [V3(0.2, AN, 0), V3(-0.2, AN, 0)], KP = [V3(0, 0, 1), V3(0, 0, 1)], HD = [V3(0.55, 1.9, 0.05), V3(-0.55, 1.9, 0.05)], EP = [V3(0.4, 0, -1), V3(-0.4, 0, -1)], FP = [0, 0], A = V3(), B = V3(), C = V3(), Q = V3(), ax = V3(1, 0, 0);
  function goal(t) { // 每個姿勢:屁股高度、前傾、腳、手
    const sx = W ? 0.17 : 0.215, hx = W ? 0.5 : 0.58, br = Math.sin(t * 1.6) * 0.008, G = { hy: HIP - 0.005 + br * 0.4, hz: 0, ln: 0.02, f: [[sx + 0.02, AN, 0.02], [-sx - 0.02, AN, -0.02]], k: [[0.12, 0, 1], [-0.12, 0, 1]], h: [[hx, HIP - 0.07 + br, 0.1], [-hx, HIP - 0.07 + br, 0.1]], e: [[0.35, 0, -1], [-0.35, 0, -1]], fp: [0, 0], r: 7 };
    if (st.v > 0.25) { const p = st.ph * PI, a = clamp(st.v / 2.6, 0.35, 1), q = [Math.sin(p), Math.sin(p + PI)], u = [Math.cos(p), Math.cos(p + PI)]; G.hy = HIP - 0.05 * a + 0.04 * Math.abs(Math.cos(p)) * a; G.ln = 0.05 * a; q.forEach((s, i) => { G.f[i][2] = s * 0.42 * a; G.f[i][1] = AN + Math.max(0, u[i]) * 0.2 * a; G.fp[i] = u[i] > 0 ? 0.45 * a * u[i] : -0.12 * s * a; G.h[i][2] = 0.08 - s * 0.36 * a; G.h[i][1] = HIP - 0.04 + Math.abs(s) * 0.05; }); G.r = 16; return G; }
    if (st.pose === 'sit') { const y = st.seat + 0.09, an = Math.max(AN, y - 0.98); return { ...G, hy: y, ln: -0.05, f: [[sx + 0.03, an, 0.84], [-sx - 0.03, an, 0.8]], k: [[0.05, 1, 0.5], [-0.05, 1, 0.5]], h: [[0.24, y + 0.2, 0.52], [-0.22, y + 0.2, 0.5]], e: [[0.4, -0.3, -0.6], [-0.4, -0.3, -0.6]], fp: an > AN + 0.05 ? [0.25, 0.3] : [0, 0], r: 5 }; }
    if (st.pose === 'floor') return { ...G, hy: 0.3, ln: 0.1, f: [[-0.26, 0.16, 0.6], [0.24, 0.13, 0.42]], k: [[1, 0.35, 0.25], [-1, 0.35, 0.25]], h: [[0.52, 0.56, 0.5], [-0.52, 0.56, 0.5]], e: [[1, 0.1, -0.5], [-1, 0.1, -0.5]], fp: [0.5, 0.5], side: 1, r: 5 };
    if (st.pose === 'pet' || st.pose === 'feed') { const w = st.pose === 'pet' ? Math.sin(t * 4.2) * 0.1 : 0; if (st.hand) { root.updateMatrixWorld(); Q.copy(st.hand); root.worldToLocal(Q); Q.x = clamp(Q.x, -0.95, 0.4); Q.z = Math.max(Q.z, 0.72); Q.y = clamp(Q.y, 0.15, 1.5); } else Q.set(-0.1, 0.7, 0.9); return { ...G, hy: 0.78, hz: -0.12, ln: 0.5, f: [[0.24, AN, 0.36], [-0.22, AN + 0.12, -0.42]], k: [[0.15, 0.3, 1], [-0.15, -0.6, 1]], h: [[0.3, 0.86, 0.62], [Q.x - 0.02 + w * 0.3, Q.y + 0.14, Q.z - 0.18 + w]], e: [[0.8, 0, -0.6], [-0.8, lerp(0.3, -0.7, ss(0.8, 1.4, Q.y)), -0.4]], fp: [0, 0.9], r: 6 }; }
    if (st.joy > 0) { G.h[1] = [-0.62, HIP + 1.5 + 0.05 * Math.sin(t * 9), 0.25]; G.h[1][0] += 0.1 * Math.sin(t * 9); G.e[1] = [-1, -0.6, 0]; } return G;
  }
  /* 手腳不穿進身體:身體是一圈橢圓,腿是兩截圓柱,頭是一顆球 */
  const TQ = new THREE.Quaternion(), TI = new THREE.Quaternion(), HQ = new THREE.Quaternion(), EU = new THREE.Euler(0, 0, 0, 'YXZ'), O = V3(), HC = V3(), P1 = V3(), P2 = V3(), P3 = V3(), P4 = V3(), nr = V3(), hip = [V3(), V3()], LR = W ? 0.17 : 0.2, EA = [0, 0], tw = [0], HX = [V3(), V3()];
  const seg = (p, a, b, o) => { o.copy(b).sub(a); const k = clamp(nr.copy(p).sub(a).dot(o) / (o.lengthSq() || 1), 0, 1); o.multiplyScalar(k).add(a); return p.distanceTo(o); };
  const ring = (p, m) => { P1.copy(p).sub(O).applyQuaternion(TI); if (P1.y < -0.1 || P1.y > NK + 0.05) return 0; const [a, b] = S1(clamp(P1.y, 0, TP)), e = Math.hypot(P1.x / (a + m), P1.z / (b + m)); return e < 1 ? (1 - e) * (b + m) : 0; };
  const deep = p => { let d = ring(p, 0.09); for (const j of [0, 1]) d += Math.max(0, LR + 0.08 - seg(p, hip[j], leg[j].B, P2)) + Math.max(0, LR + 0.04 - seg(p, leg[j].B, leg[j].end.position, P2)); return d + Math.max(0, 0.42 - p.distanceTo(HC)); };
  function clear(p) { // 手的位置推到身體、大腿和下巴外面
    for (let n = 0; n < 3; n++) { if (ring(p, 0.13) > 0) { const [a, b] = S1(clamp(P1.y, 0, TP)), x = clamp(P1.x / (a + 0.13), -0.95, 0.95); if (P1.z > -0.05) P1.z = (b + 0.14) * Math.sqrt(1 - x * x); else P1.x = Math.sign(P1.x) * (a + 0.14); p.copy(P1).applyQuaternion(TQ).add(O); }
      for (const j of [0, 1]) for (const [a, b] of [[hip[j], leg[j].B], [leg[j].B, leg[j].end.position]]) { const d = seg(p, a, b, P2), m = LR + 0.07; if (d < m) { P3.copy(p).sub(P2); P3.y += 0.12; P3.z += 0.04; p.copy(P2).addScaledVector(P3.normalize(), m); } }
      const d = p.distanceTo(HC); if (d < 0.5) p.addScaledVector(P3.copy(p).sub(HC).normalize(), 0.5 - d); } return p;
  }
  function elbow(i, A, H, pole, dt) { // 手肘在幾個角度裡挑一個不會穿過身體的
    const l = 0.6; P3.copy(H).sub(A); const d = clamp(P3.length(), 0.02, 1.196), u = P3.normalize().clone(), h = Math.sqrt(Math.max(0, l * l - d * d / 4)), a = pole.clone().addScaledVector(u, -pole.dot(u)).normalize(), b = V3().crossVectors(u, a); let best = 0, bc = 1e9;
    for (let n = -5; n <= 5; n++) { const q = n * 0.4; P4.copy(A).addScaledVector(u, d / 2).addScaledVector(a, h * Math.cos(q)).addScaledVector(b, h * Math.sin(q)); let c = Math.abs(q) * 0.05 + Math.abs(q - EA[i]) * 0.04; for (const k of [0.6, 0.8, 1]) c += deep(HX[0].copy(A).lerp(P4, k)); for (const k of [0.25, 0.5, 0.75]) c += deep(HX[0].copy(P4).lerp(H, k)); if (c < bc) { bc = c; best = q; } }
    EA[i] = damp(EA[i], best, 9, dt); return pole.copy(a).multiplyScalar(Math.cos(EA[i])).addScaledVector(b, Math.sin(EA[i]));
  }
  const MB = new THREE.Matrix4(), PX = V3(), PY = V3(), UP = V3(0, 1, 0);
  function palm(i, H, pet) { // 手掌朝下,貼著大腿、膝蓋或貓的背,不往裡面戳
    const e = arm[i].end, z = P3.set(0, 0, 1).applyQuaternion(e.quaternion); let bd = LR + 0.26; P4.copy(UP); let w = pet ? 0.85 : 0; if (!pet) for (const j of [0, 1]) for (const [a, b] of [[hip[j], leg[j].B], [leg[j].B, leg[j].end.position]]) { const d = seg(H, a, b, P2); if (d < bd) { bd = d; w = 1 - ss(LR + 0.14, LR + 0.26, d); P4.copy(H).sub(P2).normalize(); } }
    if (w <= 0) return; const c = z.dot(P4); z.addScaledVector(P4, (pet ? -0.25 : -0.1) - c).normalize(); PX.copy(P4).multiplyScalar(i ? 1 : -1).addScaledVector(z, -z.dot(P4) * (i ? 1 : -1)).normalize(); PY.crossVectors(z, PX); e.quaternion.slerp(HQ.setFromRotationMatrix(MB.makeBasis(PX, PY, z)), w); }

  function step(dt, free) {
    if (!root.visible) return; const t = LIT.time.value, dx = st.tx - st.x, dz = st.tz - st.z, d = Math.hypot(dx, dz), seat = st.pose === 'sit' || st.pose === 'floor'; st.joy -= dt;
    if (st.new || d > 6) { st.x = st.tx; st.z = st.tz; st.yaw = st.ty; st.v = 0; } else if (d > (seat ? 0.02 : 0.1)) { const V = Math.min(3.6, 1.5 + d * 0.9), m = Math.min(d, V * dt); st.x += dx / d * m; st.z += dz / d * m; if (free && d > 1 && !seat) [st.x, st.z] = free(st.x, st.z); st.v = damp(st.v, d < 0.35 ? V * 0.4 : V, 8, dt); if (d > 0.3) st.yaw = wrap(st.yaw + wrap(Math.atan2(dx, dz) - st.yaw) * (1 - Math.exp(-8 * dt))); } else st.v = damp(st.v, 0, 10, dt);
    if (d < 0.3) { st.yaw = wrap(st.yaw + wrap(st.ty - st.yaw) * (1 - Math.exp(-7 * dt))); } st.ph += st.v * dt / 0.95; root.position.set(st.x, 0, st.z); root.rotation.y = st.yaw; root.updateMatrixWorld();
    const G = goal(t), k = st.new ? 1 : 1 - Math.exp(-G.r * dt); st.new = 0; cur.hy = lerp(cur.hy, G.hy, k); cur.hz = lerp(cur.hz, G.hz, k); cur.ln = lerp(cur.ln, G.ln, k); fit = lerp(fit, G.hy < 1.5 ? 1 : 0, k); G.f.forEach((p, i) => { F[i].lerp(A.set(...p), k); KP[i].lerp(A.set(...G.k[i]), k); HD[i].lerp(A.set(...G.h[i]), k); EP[i].lerp(A.set(...G.e[i]), k); FP[i] = lerp(FP[i], G.fp[i], k); });
    pel.position.set(0, cur.hy, cur.hz); pel.rotation.set(cur.ln * 0.5, tw[0], 0); chest.position.set(0, cur.hy, cur.hz); chest.rotation.set(cur.ln, tw[0], 0); O.copy(chest.position); TQ.copy(chest.quaternion); TI.copy(TQ).invert(); HC.set(0, NK + 0.4, 0.08).applyQuaternion(TQ).add(O); const hx = W ? 0.165 : 0.215;
    [1, -1].forEach((s, i) => { A.set(s * hx * Math.cos(tw[0]), cur.hy - 0.02, cur.hz - s * hx * Math.sin(tw[0])); hip[i].copy(A); leg[i].set(A, F[i], KP[i]); const e = leg[i].end.position, g = foot[i]; g.position.copy(e); g.rotation.set(FP[i], s * (G.side ? -1.1 : 0.14), 0); });
    [1, -1].forEach((s, i) => { const H = HX[1]; B.set(s * SH[0], SH[1], 0).applyQuaternion(TQ).add(O); H.copy(HD[i]); const rest = G.r === 16 || G.hy > 1.5 && st.joy <= 0; if (rest) { arm[i].set(B, H, C.copy(EP[i])); return; } clear(H); const l = P3.copy(H).sub(B).length(); if (l > 1.19) H.copy(B).addScaledVector(P3, 1.19 / l); arm[i].set(B, H, elbow(i, B, H, C.copy(EP[i]), dt)); palm(i, H, i === 1 && st.pose === 'pet'); });
    // 看著牠或看著你
    head.getWorldPosition(A); let hy = 0, hp = 0; if (st.look) { C.copy(st.look).sub(A); hy = clamp(wrap(Math.atan2(C.x, C.z) - st.yaw), -1.15, 1.15); hp = clamp(-Math.atan2(C.y - 0.35, Math.hypot(C.x, C.z)), -0.3, 0.5) * (1 - 0.35 * Math.abs(hy)); if (Math.abs(wrap(Math.atan2(C.x, C.z) - st.yaw)) > 2.2) hy = hp = 0; } cur.hw = damp(cur.hw, hy, 4, dt); cur.hp = damp(cur.hp, hp, 4, dt); tw[0] = damp(tw[0], st.v > 0.25 ? 0 : cur.hw * 0.3, 4, dt); head.quaternion.copy(TI).multiply(HQ.setFromEuler(EU.set(cur.hp + cur.ln * 0.25, cur.hw, Math.sin(t * 0.7) * 0.02))); // 身體跟著轉一點,頭保持正的,脖子不會折到
    if ((st.blink -= dt) < 0) st.blink = 2 + Math.random() * 3.5; fm.material = FM[st.joy > 0 || st.pose === 'pet' && t % 7 < 3 ? 2 : st.blink < 0.13 ? 1 : W && t % 11 < 4 ? 3 : 0];
  }
  return { root, st, step, kind, head: v => head.getWorldPosition(v || V3()), dispose() { root.removeFromParent(); root.traverse(o => { if (o.geometry) o.geometry.dispose(); }); FM.forEach(m => { m.uniforms.map.value.dispose(); m.dispose(); }); } };
}

/* 可以坐的位子:x, z, 面向, 坐墊高, 名字, 站起來的地方 */
const TT = -2.034, seatAt = (x, z, yaw, h, n, d = 1.5) => ({ x, z, yaw, h, n, out: [x + Math.sin(yaw) * d, z + Math.cos(yaw) * d] });
export const SEATS = [
  [seatAt(3.55, -3.4, 0, 1.44, '沙發'), seatAt(1.2, -3.4, 0, 1.44, '沙發'), seatAt(8.05 + 0.3 * Math.sin(-1.75), 5.3 + 0.3 * Math.cos(-1.75), -1.75, 1.4, '單人沙發', 1.8)],
  [seatAt(7.55, 3.33, -PI / 2, 1.44, '沙發'), seatAt(7.55, 1.87, -PI / 2, 1.44, '沙發'), seatAt(7.65 + 0.45 * Math.sin(TT), 6.35 + 0.45 * Math.cos(TT), TT, 1.42, '單人椅', 1.4)],
  [seatAt(3.4, -3.35, 0, 1.24, '長椅'), seatAt(1.35, -3.35, 0, 1.24, '長椅'), seatAt(-2.3, 8.15, PI, 0.98, '懶骨頭', 1.6)],
];
const BIG = { m: 1.12, w: 1.09 }, POSE = ['stand', 'sit', 'floor', 'pet', 'feed'], r2 = v => Math.round(v * 20) / 20;

/* 一起養時,同一間房看得到彼此。C 是遊戲給的東西:sc、over、walk、rm、cam、cat()(眼前的貓)、touch()(正在摸哪裡)、doors、store、ids()、say */
export function makeCrew(C) {
  const M = new Map(), me = { x: 0, z: 0, yaw: 0, pose: 'stand', seat: 0, hand: null }, T = V3(); let last = '', lt = -1e9, pt = 0, ax = 99, az = 99, moveT = 0; const act = { k: '', t: 0, x: 0, z: 0 };
  const kind = () => C.store.get('clfolk', '') || C.guess(), side = () => kind() === 'w' ? 1 : -1;

  /* 我在哪裡、在做什麼 */
  function self(dt) {
    const c = C.cat(), h = C.touch(), W = C.walk.W; if (h) { pt = 1.4; me.hand = [h.x, h.y, h.z]; } else pt -= dt; act.t -= dt;
    if (C.walk.on) { me.x = W.x; me.z = W.z; me.yaw = W.yaw; me.pose = W.sit && W.sit.ph ? (W.sit.floor ? 'floor' : 'sit') : pt > 0 && W.low ? 'pet' : 'stand'; me.seat = W.sit && !W.sit.floor ? W.sit.h : 0; if (me.pose === 'stand' && W.low) { me.pose = 'pet'; if (pt <= 0) me.hand = null; } ax = 99; return; }
    // 沒在走動:坐在貓斜後方的地上陪牠,別支手機的畫面才看得到
    const p = c || { x: 0.6, y: 0, z: 1.2 }, a = Math.atan2(C.cam.position.x - p.x, C.cam.position.z - p.z), to = (d, q) => C.walk.free(p.x + Math.sin(a + q) * d, p.z + Math.cos(a + q) * d); me.seat = 0;
    if (act.t > 0) { [me.x, me.z] = C.walk.free(act.x, act.z); me.yaw = act.yaw; me.pose = act.k; me.hand = null; ax = 99; return; }
    const far = Math.hypot(p.x - ax, p.z - az); if (pt > 0 && c) { if (far > 0.5 || me.pose !== 'pet') { [me.x, me.z] = to(1.4, side() * 2.25); ax = p.x; az = p.z; } me.pose = c.y > 1 ? 'stand' : 'pet'; }
    else { moveT = far > 2 || me.pose === 'pet' || me.pose === 'feed' ? moveT + dt : 0; if (ax > 90 || moveT > 0.8) { [me.x, me.z] = to(1.8, side() * 2.62); ax = p.x; az = p.z; moveT = 0; me.pose = p.y > 1 ? 'stand' : 'floor'; } }
    me.yaw = Math.atan2(p.x - me.x, p.z - me.z);
  }
  const pack = () => { const h = me.hand || [0, 0, 0]; return [kind() === 'w' ? 1 : 0, r2(me.x), r2(me.z), r2(me.yaw), POSE.indexOf(me.pose), r2(me.seat), me.hand && me.pose === 'pet' ? 1 : 0, ...h.map(r2)]; };

  /* 名字牌 */
  function tag(n) { const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d'); x.font = '700 30px system-ui, sans-serif'; const w = Math.min(230, x.measureText(n).width + 36); x.fillStyle = 'rgba(255,250,242,.9)'; x.beginPath(); x.roundRect(128 - w / 2, 8, w, 46, 23); x.fill(); x.fillStyle = '#5a4336'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(n, 128, 32, 220); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, depthTest: false })); s.scale.set(1.5, 0.375, 1); C.over.add(s); return s; }
  const drop = (id, q) => { if (q.f) { C.sc.remove(q.f.root); q.f.dispose(); } if (q.s) { C.over.remove(q.s); q.s.material.map.dispose(); q.s.material.dispose(); } M.delete(id); };

  function got(id, n, room, v) { // 收到家人的樣子
    if (!Array.isArray(v) || v.length < 10 || !v.every(q => typeof q === 'number' && isFinite(q))) return; let q = M.get(id); const k = v[0] ? 'w' : 'm'; if (q && q.k !== k) { drop(id, q); q = null; }
    if (!q) { q = { k, n: String(n || '家人').slice(0, 8), r: -1, slot: [0, 1, 2].find(i => ![...M.values()].some(o => o.slot === i)) ?? 0 }; M.set(id, q); } const here = room === C.rm(), was = q.r; q.v = v; q.t = performance.now(); q.r = room;
    if (here && was !== room) { q.out = 0; q.in = 1; q.from = was; } else if (!here && was === C.rm() && q.f && q.f.root.visible) { q.out = 3.5; q.f.st.tx = C.door(C.rm(), room); q.f.st.tz = 9.3; q.f.st.ty = 0; q.f.st.pose = 'stand'; }
  }
  function moved() { M.forEach(q => { q.out = 0; q.in = q.r === C.rm() ? 2 : 0; if (q.f) q.f.root.visible = false; }); ax = 99; act.t = 0; } // 我換房間了

  function step(dt, busy) {
    self(dt); const now = performance.now(), cat = C.cat(); M.forEach((q, id) => {
      if (now - q.t > 9000) { if (q.f && q.f.root.visible) C.say(`${q.n}先離開了`); return drop(id, q); } const show = !busy && (q.r === C.rm() || q.out > 0); if (!show) { if (q.f) q.f.root.visible = false; if (q.s) q.s.visible = false; return; }
      if (!q.f) { q.f = makeFolk(q.k, 130 + q.slot * 26); q.f.root.scale.setScalar(BIG[q.k]); C.sc.add(q.f.root); q.s = tag(q.n); q.f.root.visible = false; } const f = q.f, s = f.st, v = q.v;
      if (q.out > 0) { if ((q.out -= dt) <= 0 || Math.hypot(s.tx - s.x, s.tz - s.z) < 0.3) { q.out = 0; f.root.visible = q.s.visible = false; return; } }
      else { s.tx = v[1]; s.tz = v[2]; s.ty = v[3]; s.pose = POSE[v[4]] || 'stand'; if (cat && cat.y < 0.6 && (v[4] === 3 || v[4] === 4)) { const a = s.tx - cat.x, b = s.tz - cat.z, l = Math.hypot(a, b); if (l > 0.05 && l < 1.35) { s.tx = cat.x + a / l * 1.35; s.tz = cat.z + b / l * 1.35; [s.tx, s.tz] = C.walk.free(s.tx, s.tz, id); } } s.seat = v[5] / BIG[q.k]; s.hand = v[6] ? (s.hand || V3()).set(v[7], v[8], v[9]) : null; if (!f.root.visible) { s.new = 1; f.root.visible = true; if (q.in === 1) { if (q.from >= 0) { s.x = C.door(C.rm(), q.from); s.z = 9.2; s.yaw = PI; s.new = 0; } C.say(q.from >= 0 ? `${q.n}過來了` : `${q.n}也在這裡`); } s.joy = 2.6; q.in = 0; } }
      const d = Math.hypot(s.tx - s.x, s.tz - s.z); q.sl = d > 0.8 && d >= (q.d0 ?? 99) - dt * 0.5 ? (q.sl || 0) + dt : 0; q.d0 = d; // 卡住就直接穿過去
      s.look = s.joy > 0 || LIT.time.value % 13 < 3.5 ? C.cam.position : cat && (s.pose !== 'stand' || Math.hypot(cat.x - s.x, cat.z - s.z) < 3) ? T.set(cat.x, cat.y + 0.6, cat.z) : null;
      f.step(dt, q.sl > 1 ? null : (x, z) => C.walk.free(x, z, id)); f.head(q.s.position); q.s.position.y += 0.98 * BIG[q.k]; const near = f.root.position.distanceTo(C.cam.position); q.s.visible = C.walk.on && near > 2.2; q.s.scale.set(1.15, 0.2875, 1).multiplyScalar(Math.min(1.6, 0.5 + near * 0.08));
      if (Math.hypot(C.cam.position.x - s.x, C.cam.position.z - s.z) < 0.85) f.root.visible = false, q.hid = 1; else if (q.hid) { q.hid = 0; f.root.visible = true; }
    });
  }
  return { step, got, moved, pack, kind, me, M,
    set(k) { C.store.set('clfolk', k); last = ''; },
    act(k, x, z, yaw, t = 2.6) { Object.assign(act, { k, x, z, yaw, t }); },
    wants(now) { const s = JSON.stringify([C.rm(), pack()]); if (s === last ? now - lt < 2500 : now - lt < 170) return false; last = s; lt = now; return true; }, // 該不該傳出去
    meshes(p) { const L = []; M.forEach(q => { if (q.f && q.f.root.visible && Math.hypot(q.f.st.x - p.x, q.f.st.z - p.z) < 3.4) q.f.root.traverse(o => { if (o.isMesh) L.push(o); }); }); return L; },
    solids(skip) { const L = []; M.forEach((q, id) => { if (id !== skip && q.f && q.f.root.visible && q.f.st.pose !== 'sit') L.push({ x: q.f.st.x, z: q.f.st.z, r: q.f.st.pose === 'floor' ? 0.62 : 0.34, h: 3, k: 'folk' }); }); return L; },
    by: p => [...M.values()].some(q => q.f && q.f.root.visible && q.v[4] !== 1 && Math.hypot(q.v[1] - p.x, q.v[2] - p.z) < 2.6),
    free: (o) => ![...M.values()].some(q => q.r === C.rm() && q.v[4] === 1 && Math.hypot(q.v[1] - o.x, q.v[2] - o.z) < 0.7), dispose() { M.forEach((q, id) => drop(id, q)); } };
}
