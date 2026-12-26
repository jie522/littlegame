/* 遊戲室裡會動的玩具:球池、跑輪、隧道、跳床、軌道球、毛球。
   怎麼動只看貓的位置和動作,所以一起養的兩支手機看到的都一樣,不用另外傳。位置跟 tools/cat_playroom.py 一致 */
import * as THREE from 'three';
import { toon, V3, clamp, lerp, damp, raw } from './cat3d.js';

export const PIT = [6.6, 1.6], WHEEL = [6.7, 1.82, -3.65], TRAMP = [-5, 3.7], TOWER = [3, 2.3], TUBE = [-2, 1.6, 4.75], CACT = [8.35, 5.75];
export const bridgeY = x => 3.55 - 0.3 * Math.sin(Math.PI * clamp((2.15 - x) / 2.3, 0, 1)); // 吊橋中間往下垂
export const SPOTS = [ // 點哪裡、叫牠去玩什麼
  ['pr_ball', 6.6, 0.5, 1.6, 1.75], ['pr_wheel', 6.7, 1.8, -3.65, 1.6], ['pr_tube', -1.5, 0.7, 4.75, 0.8], ['pr_tube', -0.2, 0.7, 4.75, 0.85], ['pr_tube', 1.1, 0.7, 4.75, 0.8], ['pr_tramp', -5, 0.4, 3.7, 1.1],
  ['pr_track', 3, 0.4, 2.3, 0.65], ['pr_path', 1, 3.7, -4.6, 0.7], ['pr_path', 0, 3.8, -4.6, 0.7], ['pr_path', 2.2, 3.8, -4.6, 0.7], ['pr_path', 4, 2.7, -4.6, 0.7], ['pr_path', -2.2, 4.4, -4.6, 0.7], ['pr_pom', 1.5, 2.3, -4.05, 0.62], ['pr_pom', 0.9, 2.3, -4.05, 0.5], ['pr_cact', 8.35, 1.2, 5.75, 0.9],
  ['pr_loft', 8.32, 5, 8.2, 1], ['pr_loft', 8.3, 4.5, 6.3, 0.9], ['pr_loft', 8.3, 4.5, 4, 0.9], ['pr_loft', 6.55, 2.6, 6.8, 0.7], ['pr_loft', 6.55, 1.2, 8, 0.7], ['pr_dive', 6.7, 4.3, 1.6, 0.55]];

export function makePlay(aud) {
  const g = new THREE.Group(), tint = [], M = (k, id, c = '#ffffff') => { const m = toon(c, { id }); if (k) tint.push([k, m]); return m; }, put = (geo, m, x = 0, y = 0, z = 0, p = g) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.frustumCulled = false; p.add(q); return q; }, R5 = ['rb1', 'rb2', 'rb3', 'rb4', 'rb5'];
  g.tint = f => tint.forEach(([k, m]) => { raw(f(k), m.uniforms.col.value); m.uniforms.c2.value.copy(m.uniforms.col.value); });

  /* ---- 球池:上面一層球會被貓擠開、彈起來 ---- */
  const N = 60, BR = 0.2, ball = [], S0 = new THREE.SphereGeometry(BR, 14, 10), sp = S0.attributes.position.array, sn = S0.attributes.normal.array, si = S0.index.array, sv = sp.length / 3;
  for (let i = 0; i < N; i++) { const r = 1.36 * Math.sqrt((i + 0.5) / N), a = i * 2.39996 + 0.8, x = r * Math.cos(a), z = r * Math.sin(a), y = 0.52 + 0.05 * Math.sin(i * 7.3); ball.push({ x, y, z, hx: x, hy: y, hz: z, vx: 0, vy: 0, vz: 0 }); }
  const heap = R5.map((k, c) => { const L = ball.filter((_, i) => i % 5 === c), p = new Float32Array(L.length * sp.length), n = new Float32Array(p.length), ix = []; L.forEach((_, j) => { n.set(sn, j * sn.length); for (const v of si) ix.push(v + j * sv); }); const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(p, 3)); q.setAttribute('normal', new THREE.BufferAttribute(n, 3)); q.setIndex(ix); put(q, M(k, 191 + c), PIT[0], 0, PIT[1]); return { L, p, q }; });
  const lay = () => heap.forEach(({ L, p, q }) => { L.forEach((b, j) => { let o = j * sp.length; for (let i = 0; i < sp.length; i += 3) { p[o++] = sp[i] + b.x; p[o++] = sp[i + 1] + b.y; p[o++] = sp[i + 2] + b.z; } }); q.attributes.position.needsUpdate = true; }); lay(); let awake = 0;
  function pit(dt, cats) {
    const In = cats.filter(c => Math.hypot(c.x - PIT[0], c.z - PIT[1]) < 1.75 && c.y < 1.1); if (In.length) awake = 2.5; if ((awake -= dt) < 0) return; const n = Math.min(3, Math.ceil(dt / 0.02)), h = dt / n;
    for (let s = 0; s < n; s++) for (const b of ball) {
      b.vx += (b.hx - b.x) * 9 * h; b.vz += (b.hz - b.z) * 9 * h; b.vy += (b.y > b.hy + 0.03 ? -9 : (b.hy - b.y) * 60) * h; const f = Math.exp(-(b.y > b.hy + 0.05 ? 0.6 : 5) * h); b.vx *= f; b.vz *= f; b.vy *= b.y > b.hy + 0.05 ? 1 : f;
      for (const c of In) for (const e of [0.42, 0, -0.36, 0.5]) { const X = c.x - PIT[0] + Math.sin(c.yaw) * e * c.s, Z = c.z - PIT[1] + Math.cos(c.yaw) * e * c.s, hd = e === 0.5, Y = c.y + (hd ? 0.88 : 0.42) * c.s, dx = b.x - X, dy = b.y - Y, dz = b.z - Z, d = Math.hypot(dx, dy * 0.8, dz) || 0.01, R = 0.36 * c.s + BR; if (d < R) { const k = (R - d) / d; b.x += dx * k * 0.6; b.z += dz * k * 0.6; b.vx += dx * k * 5; b.vz += dz * k * 5; b.vy += (c.v > 0.2 || c.a === 'paw' ? 1.4 : 0.3) * (R - d) * 6; } }
      b.x += b.vx * h; b.y = Math.max(0.3, b.y + b.vy * h); b.z += b.vz * h; const r = Math.hypot(b.x, b.z); if (r > 1.38) { const k = 1.38 / r; b.x *= k; b.z *= k; b.vx *= -0.3; b.vz *= -0.3; }
    } lay();
  }
  g.splash = (x, z, k = 1) => { awake = 3; for (const b of ball) { const dx = b.x - (x - PIT[0]), dz = b.z - (z - PIT[1]), d = Math.hypot(dx, dz) || 0.1; if (d < 1.1) { const f = (1.15 - d) * k; b.vy += f * (2.4 + Math.random() * 2.2); b.vx += dx / d * f * 1.3; b.vz += dz / d * f * 1.3; } } };

  /* ---- 跑輪 ---- */
  const wh = new THREE.Group(); wh.position.set(...WHEEL); g.add(wh); let ws = 0; const WR = 1.5;
  put(new THREE.CylinderGeometry(WR, WR, 1, 72, 1, true).rotateX(Math.PI / 2), M('', 196, '#fbeeda'), 0, 0, 0, wh); [[0.5, 'rb1'], [-0.5, 'rb5']].forEach(([z, k]) => put(new THREE.TorusGeometry(WR + 0.02, 0.075, 12, 72), M(k, 197), 0, 0, z, wh));
  { const slat = M('', 198, '#e2bf93'), n = 30; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, q = put(new THREE.BoxGeometry(0.05, 0.03, 0.94), slat, Math.cos(a) * (WR - 0.015), Math.sin(a) * (WR - 0.015), 0, wh); q.rotation.z = a + Math.PI / 2; } for (let i = 0; i < 10; i++) { const s = new THREE.CircleGeometry(WR - 0.01, 8, i * Math.PI / 5, Math.PI / 5); put(s, M(i % 2 ? R5[(i >> 1) % 5] : '', 199, '#fdf5e8'), 0, 0, -0.49, wh); } put(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 36).rotateX(Math.PI / 2), M('rb3', 196), 0, 0, -0.45, wh); }

  /* ---- 隧道:貓走到哪一節,那一節就鼓起來;中間有一個天窗 ---- */
  const TN = 12, TL = (TUBE[1] - TUBE[0]) / TN, seg = []; for (let i = 0; i <= TN; i++) { const o = new THREE.Group(); o.position.set(TUBE[0] + i * TL, 0.72, TUBE[2]); g.add(o); if (i < TN) { const p = [], ix = [], open = i > 4 && i < 8, a0 = open ? 1.25 : 0, a1 = open ? 5.35 : Math.PI * 2, A = 40; for (let u = 0; u <= 4; u++) for (let v = 0; v <= A; v++) { const a = lerp(a0, a1, v / A), r = 0.72 + 0.035 * Math.sin(u / 4 * Math.PI); p.push(u / 4 * TL, r * Math.sin(a + 0.55), r * Math.cos(a + 0.55)); if (u < 4 && v < A) { const q = u * (A + 1) + v; ix.push(q, q + 1, q + A + 1, q + A + 1, q + 1, q + A + 2); } } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.setIndex(ix); q.computeVertexNormals(); put(q, M(R5[i % 5], 200), 0, 0, 0, o); } const e = i === 0 || i === TN; put(new THREE.TorusGeometry(0.73, e ? 0.085 : 0.028, 12, 56).rotateY(Math.PI / 2), M('', e ? 206 : 200, '#fffaf0'), 0, 0, 0, o); seg.push({ o, k: 0 }); }
  function tube(dt, cats, t) { for (const s of seg) { const x = s.o.position.x + TL / 2; let w = 0; for (const c of cats) if (Math.abs(c.z - TUBE[2]) < 0.4 && c.x > TUBE[0] - 0.3 && c.x < TUBE[1] + 0.3) w = Math.max(w, Math.exp(-(((x - c.x) / 0.5) ** 2)) * (1 + (c.v > 0.1 || c.a === 'walk' || c.a === 'run' ? 0.35 * Math.sin(t * 11 + x * 3) : 0.05 * Math.sin(t * 3)))); s.k = damp(s.k, w, 9, dt); const f = 1 + 0.13 * s.k; s.o.scale.set(1, f, f); s.o.position.y = 0.72 * f; } }

  /* ---- 跳床 ---- */
  const RG = 1.0, disc = (r0, r1, k, id, y) => { const q = new THREE.RingGeometry(r0, r1, 48, 8).rotateX(-Math.PI / 2); put(q, M(k, id), TRAMP[0], y, TRAMP[1]); return q; }, mats = [disc(0.001, 0.36, 'rb3', 207, 0.424), disc(0.36, 0.97, 'rb1', 208, 0.42)]; let md = 0, mv = 0, mq = -1;
  function tramp(dt, cats) { let on = 0; for (const c of cats) if (Math.hypot(c.x - TRAMP[0], c.z - TRAMP[1]) < 0.9 && c.y < 0.6) on = Math.max(on, 0.45 - c.y); if (on > 0.001) { md = damp(md, on, 30, dt); mv = 0; } else { mv += (-md * 420 - mv * 9) * dt; md = clamp(md + mv * dt, -0.12, 0.3); } if (Math.abs(md - mq) < 0.001) return; mq = md; for (const q of mats) { const p = q.attributes.position; for (let i = 0; i < p.count; i++) { const r = Math.hypot(p.getX(i), p.getZ(i)) / RG; p.setY(i, -md * (1 - r * r)); } p.needsUpdate = true; } }

  /* ---- 三層軌道球 ---- */
  const orb = [[0.455, 0.175, 'rb1'], [0.345, 0.375, 'rb5'], [0.235, 0.575, 'rb3']].map(([r, y, k], i) => ({ r, y, a: i * 2, w: 0, q: put(new THREE.SphereGeometry(0.082, 18, 12), M(k, 209 + i)) })); let hitT = 0;
  g.trackHit = () => { const o = orb[Math.random() * 3 | 0]; o.w = (Math.random() < 0.5 ? -1 : 1) * (6 + Math.random() * 4); }; g.orb = i => orb[i].q.getWorldPosition(V3());
  function track(dt, cats) { const c = cats.find(c => c.a === 'paw' && c.y < 0.5 && Math.hypot(c.x - TOWER[0], c.z - TOWER[1]) < 1.5); if (c && (hitT -= dt) < 0) { hitT = 0.8 + Math.random() * 0.5; g.trackHit(); } for (const o of orb) { o.w = damp(o.w, 0, 0.9, dt); o.a += o.w * dt; o.q.position.set(TOWER[0] + Math.cos(o.a) * o.r, o.y, TOWER[1] + Math.sin(o.a) * o.r); } }

  /* ---- 吊橋下面掛的毛球 ---- */
  const pom = [[0.95, 'rb2'], [1.45, 'rb5'], [1.95, 'rb1']].map(([x, k], i) => { const o = new THREE.Group(); o.position.set(x, bridgeY(x) - 0.08, -4.1); g.add(o); const L = o.position.y - (2.12 + 0.14 * (i % 2)); put(new THREE.CylinderGeometry(0.012, 0.012, L, 6), M('', 212, '#c9976a'), 0, -L / 2, 0, o); const q = new THREE.IcosahedronGeometry(0.17, 3), p = q.attributes.position; for (let j = 0; j < p.count; j++) { const f = 1 + 0.1 * Math.sin(p.getX(j) * 71) * Math.sin(p.getY(j) * 67) * Math.sin(p.getZ(j) * 73); p.setXYZ(j, p.getX(j) * f, p.getY(j) * f, p.getZ(j) * f); } put(q, M(k, 213 + i), 0, -L, 0, o); return { o, L, a: 0, w: 0, b: 0, v: 0 }; }); let pomT = 0;
  g.pomHit = (i, k = 1) => { pom[i].w += 3.4 * k; pom[i].v += (Math.random() - 0.5) * 2; }; g.pomAt = i => V3(0, -pom[i].L, 0).applyMatrix4(pom[i].o.matrixWorld);
  function poms(dt, cats) { const c = cats.find(c => c.a === 'paw' && c.y > 1 && c.y < 1.6 && c.z < -3 && c.x < 1.1); if (c && (pomT -= dt) < 0) { pomT = 0.75; g.pomHit(0); } pom.forEach((p, i) => { p.w += (-p.a * 11 - p.w * 0.9) * dt; p.v += (-p.b * 11 - p.v * 0.9) * dt; p.a += p.w * dt; p.b += p.v * dt; const n = pom[i + 1]; if (n && p.a * p.L > n.a * n.L + 0.17) { const d = p.w - n.w; if (d > 0) { p.w -= d * 0.9; n.w += d * 0.9; } } p.o.rotation.set(p.b, 0, p.a); }); }

  let t = 0; g.play = (dt, cats) => { // cats:[{ x, y, z, yaw, v, a 動作, ts 動作快慢, s 身體大小 }]
    t += dt; pit(dt, cats); const c = cats.find(c => Math.hypot(c.x - WHEEL[0], c.z - WHEEL[2]) < 0.7 && c.y < 1.2), k = c ? c.a === 'run' ? 2.3 * c.ts : c.a === 'walk' ? 0.62 * c.ts : 0 : 0; ws = damp(ws, c ? k * Math.sign(Math.sin(c.yaw)) : 0, c && k ? 3 : 1.1, dt); wh.rotation.z += ws * dt; g.ws = ws; tube(dt, cats, t); tramp(dt, cats); track(dt, cats); poms(dt, cats);
  };
  return g;
}
