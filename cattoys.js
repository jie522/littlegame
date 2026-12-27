/* 會自己動的電動玩具:電動小老鼠、旋轉蝴蝶、跳跳魚。
   貓怎麼追、怎麼撲在 catlife.js(chase、got);這裡只管玩具自己的樣子和動作。toy 是大家共用的玩具位置 */
import * as THREE from 'three';
import { toon, V3, clamp, lerp, damp } from './cat3d.js';

export const ETOY = ['mouse', 'fly', 'flop'];
const PI = Math.PI, rnd = (a, b) => a + Math.random() * (b - a), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export function makeToys(sc) {
  const G = () => new THREE.Group(), put = (p, geo, m, x = 0, y = 0, z = 0, k = null, r = null) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); k && q.scale.set(...k); r && q.rotation.set(...r); p.add(q); return q; }, S = r => new THREE.SphereGeometry(r, 28, 20), M = (c, id, o = {}) => toon(c, { id, ...o }), dark = M('#3a2d2b', 216), g = {};

  /* ---- 電動小老鼠(頭朝 +z)---- */
  const mo = g.mouse = G(), mb = G(), fur = M('#a7afb8', 211), pink = M('#eeb0a8', 212), wheel = M('#5d5552', 213); mo.add(mb);
  put(mb, S(0.13), fur, 0, 0.125, -0.02, [0.95, 0.86, 1.4]); put(mb, S(0.085), fur, 0, 0.115, 0.13, [0.95, 0.85, 1.25]); put(mb, S(0.02), pink, 0, 0.115, 0.24);
  const ears = [-1, 1].map(q => { const e = G(); e.position.set(q * 0.075, 0.2, 0.075); put(e, S(0.06), M('#98a1ab', 214), 0, 0.03, 0, [1, 1, 0.35]); put(e, S(0.042), pink, 0, 0.028, 0.014, [1, 1, 0.3]); mb.add(e); put(mb, S(0.0155), dark, q * 0.05, 0.15, 0.2); return e; });
  put(mb, new THREE.CylinderGeometry(0.034, 0.038, 0.03, 24), M('#fbf3e4', 215), 0, 0.236, -0.05); const led = M('#8fd08a', 217), cG = led.uniforms.col.value.clone(), cR = M('#ee6a5f', 217).uniforms.col.value.clone(); put(mb, S(0.02), led, 0, 0.255, -0.05); // 開關上的小燈:沒電會變紅
  const whs = [-1, 1].flatMap(q => [0.08, -0.1].map(z => put(mo, new THREE.CylinderGeometry(0.042, 0.042, 0.03, 20), wheel, q * 0.105, 0.042, z, null, [0, 0, PI / 2])));
  const tail = []; { let p = mb; for (let i = 0; i < 6; i++) { const o = G(); o.position.set(0, i ? 0 : 0.11, i ? -0.062 : -0.19); p.add(o); put(o, new THREE.CapsuleGeometry(0.0135 - i * 0.0012, 0.062, 4, 10), pink, 0, 0, -0.031, null, [PI / 2, 0, 0]); tail.push(o); p = o; } } mo.scale.setScalar(1.2);

  /* ---- 旋轉蝴蝶:圓底座、一根彎彎的鐵絲、會拍翅膀的蝴蝶 ---- */
  const fl = g.fly = G(), R = 0.72, H = 0.72; put(fl, new THREE.CylinderGeometry(0.15, 0.19, 0.07, 40), M('#fbf3e4', 218), 0, 0.035, 0); put(fl, new THREE.CylinderGeometry(0.1, 0.12, 0.05, 36), M('#8fae98', 219), 0, 0.09, 0); const arm = G(), bf = G(), wings = []; arm.rotation.order = 'YZX'; fl.add(arm);
  put(arm, new THREE.TubeGeometry(new THREE.CubicBezierCurve3(V3(0, 0.1, 0), V3(0.02, 0.62, 0), V3(0.3, 0.95, 0), V3(R, H, 0)), 28, 0.008, 6), M('#8a7a6c', 220)); bf.position.set(R, H, 0); arm.add(bf);
  put(bf, new THREE.CapsuleGeometry(0.016, 0.1, 5, 12), M('#6b4a33', 221), 0, 0, 0, null, [PI / 2, 0, 0]); [-1, 1].forEach(q => { const w = G(), P = (s, c, id, y) => { const h = new THREE.Shape(); s.forEach((a, i) => i ? h.bezierCurveTo(...a) : h.moveTo(...a)); const o = put(w, new THREE.ExtrudeGeometry(h, { depth: 0.006, bevelEnabled: false, curveSegments: 14 }).rotateX(PI / 2), M(c, id), 0, y, 0); o.scale.x = q; o.material.side = THREE.DoubleSide; };
    P([[0, 0.015], [0.05, 0.16, 0.2, 0.2, 0.19, 0.1], [0.19, 0.03, 0.08, -0.01, 0, 0.015]], '#f0a05c', 222, 0); P([[0, 0], [0.1, 0, 0.16, -0.06, 0.12, -0.12], [0.08, -0.16, 0.02, -0.08, 0, 0]], '#f3c77a', 223, 0); P([[0.08, 0.1], [0.11, 0.13, 0.15, 0.13, 0.15, 0.1], [0.14, 0.07, 0.1, 0.07, 0.08, 0.1]], '#fdf5ea', 224, 0.006);
    bf.add(w); wings.push([w, q]); put(bf, new THREE.CylinderGeometry(0.004, 0.004, 0.07, 6), dark, q * 0.016, 0.02, 0.09, null, [1.1, 0, -q * 0.4]); }); bf.scale.setScalar(1.25);

  /* ---- 跳跳魚:側躺在地上,碰到就啪啪跳 ---- */
  const fi = g.flop = G(), fb = G(), sk = M('#fdf3e4', 225), kg = M('#ef8d5f', 226), fin = M('#f6c3a2', 227); fi.add(fb); fb.rotation.z = PI / 2; const seg = [G(), G(), G()]; fb.add(seg[1]); seg[0].position.z = 0.07; seg[2].position.z = -0.08; seg[1].add(seg[0], seg[2]);
  put(seg[1], S(0.13), sk, 0, 0, 0, [0.62, 1, 1.25]); put(seg[0], S(0.115), sk, 0, 0, 0.09, [0.62, 0.92, 1.25]); put(seg[2], S(0.1), sk, 0, 0, -0.07, [0.55, 0.85, 1.5]);
  put(seg[1], S(0.1), kg, 0, 0.055, 0.0, [0.83, 0.82, 1.1]); put(seg[0], S(0.07), kg, 0, 0.05, 0.13, [0.95, 0.85, 0.95]); put(seg[2], S(0.06), kg, 0, 0.035, -0.1, [0.92, 0.95, 1.2]); [-1, 1].forEach(q => { put(seg[0], S(0.021), dark, q * 0.055, 0.012, 0.165, [0.6, 1, 1]); put(seg[1], S(0.05), fin, q * 0.082, -0.035, 0.03, [0.25, 0.6, 1.1], [0.5, 0, 0]); });
  const fan = (p, pts, x, y, z) => { const h = new THREE.Shape(); pts.forEach((a, i) => i ? h.quadraticCurveTo(...a) : h.moveTo(...a)); put(p, new THREE.ExtrudeGeometry(h, { depth: 0.012, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2, curveSegments: 10 }).translate(0, 0, -0.006).rotateY(PI / 2), fin, x, y, z); }; // 尾鰭、背鰭(形狀的 x 往 -z)
  fan(seg[2], [[0, 0.02], [0.06, 0.05, 0.16, 0.14], [0.12, 0, 0.16, -0.14], [0.06, -0.05, 0, -0.02]], 0, 0, -0.2); fan(seg[1], [[-0.08, 0], [0, 0.1, 0.11, 0.07], [0.08, 0.03, 0.1, 0], [0, -0.02, -0.08, 0]], 0, 0.11, 0); fi.scale.setScalar(1.25);
  Object.values(g).forEach(o => { o.visible = false; o.traverse(q => { q.frustumCulled = false; }); sc.add(o); });

  /* ---- 動作 ---- */
  let T = 0, aud = null; const s = { yaw: 0, v: 0, want: 0, t: 0, run: 0, pin: 0, safe: 0, flee: 0, pw: 1, bx: 0, bz: 0, a: 0, w: 0, wt: 1, til: 0, b: 0, ph: 0, cat: null }, close = (cats, x, z) => { let b = null, d = 9; cats.forEach(c => { const l = Math.hypot(c.x - x, c.z - z); if (l < d && c.y < 1) { d = l; b = c; } }); return [b, d]; }, squeak = (k = 1) => { aud && aud.beep(rnd(2100, 2700) * k, 0.07, 'triangle', 0.045); aud && aud.beep(rnd(2500, 3100) * k, 0.06, 'triangle', 0.035, 0.09); };
  const away = (c, toy) => Math.atan2(toy.x - c.x, toy.z - c.z) + rnd(-0.7, 0.7);
  function mouse(toy, dt, cats, area) {
    s.safe -= dt; s.flee -= dt; if (s.pin > 0) { s.pin -= dt; s.v = 0; if (s.pin <= 0) { s.safe = s.man ? 3.2 : 1; if (s.pw > 0 && !s.man) { s.want = s.cat ? away(s.cat, toy) : rnd(-3, 3); s.v = s.sp = 2.1; s.run = 1; s.t = 0.9; squeak(1.15); } } return; }
    if (s.pw <= 0) { toy.goal = null; s.v = damp(s.v, 0, 4, dt); } else {
      if (!s.man) s.pw -= dt / 75; if (s.pw <= 0) { s.off = 1; aud && aud.beep(700, 0.35, 'triangle', 0.05); } const [c, d] = close(cats, toy.x, toy.z);
      if (toy.goal) { const dx = toy.goal.x - toy.x, dz = toy.goal.z - toy.z, l = Math.hypot(dx, dz); s.want = Math.atan2(dx, dz); s.run = 1; s.sp = clamp(l * 2.4, 0.8, s.man ? 2.15 * (s.fast || 1) : 2.6); s.t = 0.8; if (l < 0.2 && !toy.held) toy.goal = null; if (l < 0.2) s.sp = 0; }
      else if (s.man) s.run = 0;
      else if (c && d < 1.05 && s.flee < 0) { s.want = away(c, toy); s.run = 1; s.sp = rnd(1.3, 1.9); s.t = rnd(0.4, 0.8); s.flee = rnd(2, 4); if (Math.random() < 0.6) squeak(); }
      else if ((s.t -= dt) < 0) { s.run = s.run ? 0 : 1; if (s.run) { const [x, z] = area(rnd(-4, 5.5), rnd(-0.8, 5)); s.want = Math.atan2(x - toy.x, z - toy.z); s.sp = rnd(0.7, 1.5); s.t = rnd(0.8, 2); if (Math.random() < 0.25) squeak(); } else s.t = rnd(0.5, 1.5); }
      s.v = damp(s.v, s.run ? s.sp : 0, 7, dt);
    }
    const w = wrap(s.want + Math.sin(T * 8) * 0.28 * (toy.goal || s.man ? 0 : 1) - s.yaw); if (s.v > 0.05) s.yaw += clamp(w * 9, -9, 9) * dt; const nx = toy.x + Math.sin(s.yaw) * s.v * dt, nz = toy.z + Math.cos(s.yaw) * s.v * dt, [x, z] = area(nx, nz);
    if (Math.hypot(x - nx, z - nz) > 1e-3 && !toy.goal) { s.want = Math.atan2(0.6 - x, 2 - z) + rnd(-1, 1); if (s.v > 1) aud && aud.hit(420, 0.04, 0.06, 1); } toy.x = x; toy.z = z; toy.y = 0.12;
  }
  function fly(toy, dt, cats, area) {
    if (toy.goal) { [s.bx, s.bz] = area(damp(s.bx, toy.goal.x, 9, dt), damp(s.bz, toy.goal.z, 9, dt)); if (!toy.held && Math.hypot(s.bx - toy.goal.x, s.bz - toy.goal.z) < 0.1) toy.goal = null; } else [s.bx, s.bz] = area(s.bx, s.bz);
    if (s.man) { s.a += s.w * dt; s.til = 0; } else { if ((s.t -= dt) < 0) { s.run = !s.run; s.t = s.run ? rnd(2.5, 5) : rnd(1.2, 2.4); if (s.run && Math.random() < 0.45) s.wt *= -1; } s.w = damp(s.w, s.wt * (s.run ? 1.35 : 0.12), 1.8, dt); s.a += s.w * dt; s.til = damp(s.til, 0.16 * Math.sin(T * 2.3) + (s.pin > 0 ? 0.35 : 0), 5, dt); s.pin -= dt; }
    toy.x = s.bx + Math.cos(s.a) * (R * Math.cos(s.til) - H * Math.sin(s.til)); toy.z = s.bz - Math.sin(s.a) * (R * Math.cos(s.til) - H * Math.sin(s.til)); toy.y = R * Math.sin(s.til) + H * Math.cos(s.til);
  }
  function flop(toy, dt, cats, area) {
    if (s.man) return;
    s.safe -= dt; const [, d] = close(cats, toy.x, toy.z); if (s.b <= 0 && s.safe < 0 && (d < 0.85 || (s.t -= dt) < 0 || toy.goal)) { s.b = toy.goal ? 0.6 : rnd(1.2, 2.4); s.t = rnd(3, 6); s.sp = rnd(-2.5, 2.5); }
    if (s.b > 0) { s.b -= dt; const p0 = s.ph; s.ph += dt * 15; if (Math.floor(p0 / PI) !== Math.floor(s.ph / PI)) aud && aud.hit(rnd(500, 800), 0.05, 0.13, 1); let vx = Math.sin(s.yaw) * 0.3, vz = Math.cos(s.yaw) * 0.3; if (toy.goal) { const dx = toy.goal.x - toy.x, dz = toy.goal.z - toy.z, l = Math.hypot(dx, dz) || 1; vx = dx / l * 1.5; vz = dz / l * 1.5; s.yaw += wrap(Math.atan2(dx, dz) - s.yaw) * Math.min(1, 6 * dt); if (l < 0.18) toy.goal = null; } else s.yaw += s.sp * dt; [toy.x, toy.z] = area(toy.x + vx * dt, toy.z + vz * dt); if (s.b <= 0) { s.ph = 0; s.safe = rnd(0.9, 1.8); } }
    toy.y = 0.07 + (s.b > 0 ? Math.abs(Math.sin(s.ph)) * 0.17 : 0);
  }
  const step = { mouse, fly, flop };
  return {
    s, set aud(a) { aud = a; },
    start(k, toy) { Object.assign(s, { yaw: rnd(-3, 3), v: 0, want: 0, t: 0.6, run: 0, pin: 0, safe: 0.5, flee: 0.5, pw: 1, bx: toy.x, bz: toy.z, a: rnd(0, 6), w: 0, b: 0, ph: 0, til: 0, sp: 0, off: 0, man: 0, fast: 1, cd: 0 }); toy.goal = null; if (k === 'mouse') squeak(); },
    poke(k) { if (k === 'mouse') { const e = s.pw <= 0; s.pw = 1; s.off = 0; s.pin = 0; s.run = 1; s.want = s.yaw + rnd(-1.5, 1.5); s.sp = 2.3; s.t = 1.1; squeak(1.1); return e; } if (k === 'fly') { s.wt = -Math.sign(s.w || 1); s.w = s.wt * 5; s.run = 1; s.t = 3; } else { s.b = 2.4; s.safe = 0; s.sp = rnd(-3, 3); } return false; },
    hit(k, c) { if (k === 'mouse') { if (s.pin > 0 || s.safe > 0) return false; s.pin = 1.1; s.cat = { x: c.x, z: c.z }; squeak(1.25); return true; } if (T < (s.cd || 0)) return false; s.cd = T + 1.8; if (k === 'fly') { s.w = (Math.random() < 0.5 ? -1 : 1) * 5.5; s.wt = Math.sign(s.w); s.pin = 0.3; } else { s.b = rnd(1.4, 2.6); s.sp = rnd(-3, 3); } return true; }, // 被貓拍到
    get dead() { return s.pw <= 0; }, low() { const o = s.off; s.off = 0; return o; }, base: () => [s.bx, s.bz],
    pack: () => [s.bx, s.bz, s.yaw, s.pw > 0 ? 1 : 0, s.pin > 0 ? 1 : 0, s.b > 0 ? 1 : 0].map(v => Math.round(v * 100) / 100),
    take(a) { if (a) { s.bx = a[0]; s.bz = a[1]; s.yaw += wrap(a[2] - s.yaw) * 0.4; s.pw = a[3] ? Math.max(0.3, s.pw) : 0; s.pin = a[4] ? 0.3 : 0; s.b = a[5] ? 0.3 : 0; } }, // 另一支手機在玩:照著它的樣子
    step(k, toy, dt, cats, area, o = {}) { // o.mir 跟著別人演、o.mouth 被貓叼在嘴裡的位置
      T += dt; ETOY.forEach(n => { g[n].visible = n === k; }); if (!g[k]) return; const x0 = toy.x, z0 = toy.z;
      if (o.mir) { if (toy.goal) { toy.x = damp(toy.x, toy.goal.x, 12, dt); toy.y = damp(toy.y, toy.goal.y, 12, dt); toy.z = damp(toy.z, toy.goal.z, 12, dt); } if (s.b > 0) s.ph += dt * 15; } else if (o.mouth) { toy.goal = null; toy.x = o.mouth.x; toy.y = o.mouth.y; toy.z = o.mouth.z; s.yaw = o.yaw + PI / 2; s.v = 0; s.pin = 0.2; } else step[k](toy, dt, cats, area);
      if (k === 'mouse') { const up = toy.y > 0.2, wr = s.pin > 0 && s.pw > 0 ? 1 : 0, sp = Math.hypot(toy.x - x0, toy.z - z0) / Math.max(dt, 1e-3), mv = up ? 0 : clamp(sp, 0, 2.5); mo.position.set(toy.x, up ? toy.y - 0.16 : 0.03, toy.z); mo.rotation.set(0, s.yaw + wr * Math.sin(T * 34) * 0.12, up ? 0.12 * Math.sin(T * 9) : 0); mb.position.y = 0.006 * Math.sin(T * 42) * Math.min(1, mv + wr); whs.forEach(q => { q.rotation.x += mv * dt / 0.05; }); tail.forEach((q, i) => { q.rotation.y = Math.sin(T * (4 + 9 * Math.min(1, mv + wr)) - i * 0.8) * (0.12 + 0.16 * Math.min(1, mv + wr)); q.rotation.x = up ? -0.3 : 0.05; }); ears.forEach((q, i) => { q.rotation.z = (i ? -1 : 1) * (0.1 + 0.08 * Math.sin(T * 13) * wr); }); led.uniforms.col.value.copy(s.pw > 0 && (s.pw > 0.15 || T % 0.6 < 0.3) ? cG : cR); }
      if (k === 'fly') { fl.position.set(s.bx, 0.03, s.bz); if (o.mir) { s.a = Math.atan2(-(toy.z - s.bz), toy.x - s.bx); s.til = 0; } arm.rotation.set(0, s.a, s.til); const v = clamp(Math.abs(s.w), 0, 3); bf.rotation.y = s.w >= 0 ? PI : 0; wings.forEach(([w, q]) => { w.rotation.z = q * (0.35 + 0.65 * Math.sin(T * (9 + 4 * v))); }); }
      if (k === 'flop') { const e = s.b > 0 ? 1 : 0; fi.position.set(toy.x, Math.max(0.03, toy.y - 0.07) + 0.085, toy.z); fi.rotation.set(0, s.yaw, 0); const b = e ? Math.sin(s.ph) * 0.75 : 0.06 * Math.sin(T * 2.4); s.bn = damp(s.bn || 0, b, 30, dt); seg[0].rotation.y = s.bn * 0.8; seg[2].rotation.y = -s.bn; fb.rotation.x = e ? 0.25 * Math.cos(s.ph) : 0; }
    },
  };
}
