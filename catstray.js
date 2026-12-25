/* 貓咪日常:窗外的流浪貓。六段劇情,一天一段;這裡是牠自己的動作和窗台上的小東西,劇情的按鈕在 catlife.js */
import * as THREE from 'three'; import { makeCat, LIT, V3, damp, clamp, toon } from './cat3d.js';

const M = (g, c, x, y, z, id) => { const m = new THREE.Mesh(g, toon(c, { id })); m.position.set(x, y, z); return m; };
export const SILL = 2.17, OUT = -6.98, IN = -6.28, SZ = 2.66;
export function makeStray(D, sc, coat) {
  const cat = makeCat(D, coat, 252), P = { x: OUT, y: SILL, z: SZ, yaw: 1.45, an: 'sit', fc: [0, 0], look: null, tail: 0, eat: 0, hide: 0, tilt: 0, puff: 0 }, W = {}, U = cat.U, N = cat.nodes, q = new THREE.Quaternion(), ax = V3(), hd = V3(), st = { y: 0, p: 0, r: 0, e: 0, h: 0 };
  for (const k in cat.act) W[k] = 0; W.sit = 1; cat.setAge(0.5); cat.band.visible = false; sc.add(cat.root); U.floorY.value = -9;
  const things = new THREE.Group(); sc.add(things);
  const fish = new THREE.Group(); { const b = M(new THREE.SphereGeometry(0.12, 24, 16), '#9db9cb', 0, 0, 0, 246); b.scale.set(0.5, 0.42, 1.25); const t = M(new THREE.ConeGeometry(0.08, 0.12, 16), '#7f9fb4', 0, 0, -0.18, 247); t.rotation.x = Math.PI / 2; t.scale.z = 0.4; fish.add(b, t); } fish.position.set(OUT + 0.42, SILL + 0.07, SZ + 0.05); fish.rotation.y = 0.5;
  const box = new THREE.Group(); { const c = '#d3a679', c2 = '#b98a5f'; box.add(M(new THREE.BoxGeometry(0.95, 0.05, 1.1), c2, 0, 0.02, 0, 243), M(new THREE.BoxGeometry(0.05, 0.34, 1.1), c, 0.46, 0.17, 0, 244), M(new THREE.BoxGeometry(0.05, 0.95, 1.1), c2, -0.46, 0.47, 0, 245), M(new THREE.BoxGeometry(0.95, 0.95, 0.05), c, 0, 0.47, 0.55, 246), M(new THREE.BoxGeometry(0.95, 0.95, 0.05), c, 0, 0.47, -0.55, 247), M(new THREE.BoxGeometry(1.05, 0.05, 1.2), c, 0, 0.96, 0, 248)); const t = M(new THREE.TorusGeometry(0.3, 0.09, 14, 36), '#eeb4a8', 0, 0.1, 0, 249); t.rotation.x = Math.PI / 2; t.scale.set(1.1, 1.25, 1); box.add(t); } box.position.set(OUT, SILL, SZ);
  things.add(fish, box); fish.visible = box.visible = false;
  const rot = (n, a, x, y, z) => { const b = N[n], p = b.parent.getWorldQuaternion(new THREE.Quaternion()), w = b.getWorldQuaternion(new THREE.Quaternion()); q.setFromAxisAngle(ax.set(x, y, z).normalize(), a); b.quaternion.copy(p.invert().multiply(q.clone().multiply(w))); b.updateMatrixWorld(true); }, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  function step(dt, eye) {
    cat.root.visible = P.hide < 0.98; if (!cat.root.visible) return; const t = LIT.time.value; let sum = 0; for (const k in W) { W[k] = damp(W[k], k === P.an ? 1 : 0, 5, dt); if (W[k] < 0.002) W[k] = 0; sum += W[k]; } for (const k in W) cat.act[k].setEffectiveWeight(W[k] / sum); cat.animate(dt);
    const r = cat.root; r.position.set(P.x - P.hide * 0.5, P.y - P.hide * 1.5, P.z); r.rotation.y = P.yaw; r.updateMatrixWorld(true); N.head.getWorldPosition(hd); const g = P.look ? P.look() : eye, dx = g.x - hd.x, dy = g.y - hd.y, dz = g.z - hd.z, on = ['sleep', 'groom'].includes(P.an) ? 0 : 1;
    st.e = damp(st.e, P.eat, 5, dt); st.y = damp(st.y, clamp(wrap(Math.atan2(dx, dz) - P.yaw), -1, 1) * on * (1 - st.e), 4, dt); st.p = damp(st.p, (clamp(Math.atan2(dy, Math.hypot(dx, dz)), -0.5, 0.5) * 0.8 * (1 - st.e) - st.e * (0.95 + 0.1 * Math.sin(t * 9))) * on, 4, dt); st.r = damp(st.r, P.tilt, 4, dt);
    const c = Math.cos(P.yaw), s = Math.sin(P.yaw); for (const [n, k] of [['neck', 0.45], ['head', 0.55]]) { rot(n, st.y * k, 0, 1, 0); rot(n, -st.p * k, c, 0, -s); rot(n, st.r * k, s, 0, c); }
    for (let i = 2; i < 7; i++) rot('tail' + i, Math.sin(t * (P.tail ? 6 : 1.6) - i * 0.7) * (P.tail ? 0.2 : 0.07), 0, 1, 0); ['earL', 'earR'].forEach((n, i) => { if (P.puff > 0.02) N[n].rotateZ((i ? 1 : -1) * P.puff * 0.75); });
    const f = [...P.fc]; if (U.blink.value > 0.62 && f[0] !== 1) f[0] = 2; if (P.eat > 0.5) { f[0] = 1; f[1] = Math.sin(t * 9) > 0 ? 6 : 0; } U.face.value.set(f[0], f[1]); U.blink.value = Math.max(U.blink.value, 0.25); U.gaze.value.set(0, 0, 1); U.puff.value = 0.062 * (W.sit || 0) / sum; cat.pose(clamp((W.sleep || 0) + (W.lie || 0), 0, 1));
  }
  return { cat, P, step, fish, box, setCoat: cat.setCoat, setAge: cat.setAge, show(v) { P.hide = v ? 0 : 1; cat.root.visible = !!v; if (!v) fish.visible = box.visible = false; }, head: () => N.head.getWorldPosition(V3()), dispose() { cat.dispose(); sc.remove(cat.root, things); } };
}
