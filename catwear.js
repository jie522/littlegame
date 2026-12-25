/* 貓咪日常:衣服配件。座標是貓「站直不動」時的位置,跟著骨頭走,所以轉頭、坐下、睡覺都會貼著身體 */
import * as THREE from 'three'; import { toon } from './cat3d.js';

const O = (id, n, sw, fish) => ({ id, n, sw, fish });
export const WEAR = {
  hat: { n: '帽子', o: [O('bow', '耳邊蝴蝶結', ['#ee9f9c', '#e0796c']), O('party', '派對帽', ['#f7dd8c', '#a9cfe0'], 4), O('beret', '貝雷帽', ['#c9584f', '#a8443d'], 5), O('straw', '草帽', ['#f0d79a', '#7f9fae'], 6), O('beanie', '毛線帽', ['#7fa8a0', '#fff6ea'], 6), O('flower', '花冠', ['#f3b9b0', '#a5b79e'], 7), O('frog', '青蛙帽', ['#a9c98a', '#ffffff'], 8), O('santa', '聖誕帽', ['#d8584f', '#ffffff'], 8), O('crown', '皇冠', ['#f1c463', '#e0796c'], 12)] },
  eye: { n: '眼鏡', o: [O('round', '圓框眼鏡', ['#6b4a36', '#fbf1e4'], 4), O('sun', '墨鏡', ['#4a4148', '#6b6470'], 6), O('heart', '愛心眼鏡', ['#e0796c', '#f6c1bb'], 7), O('star', '星星眼鏡', ['#f1c463', '#fbe9b4'], 7)] },
  neck: { n: '脖子', o: [O('tie', '領結', ['#5f7f9a', '#46637b']), O('bib', '領巾', ['#e0796c', '#fff6ea'], 4), O('scarf', '圍巾', ['#d99a4e', '#fbf1e4'], 6), O('lei', '花圈', ['#f7dd8c', '#ee9f9c'], 7), O('bell', '大鈴鐺', ['#f1c463', '#c23b36'], 5)] },
  back: { n: '背上', o: [O('pack', '小書包', ['#e0a04c', '#8a5a3a'], 9), O('bee', '蜜蜂翅膀', ['#dcebf2', '#f1c463'], 9), O('angel', '天使翅膀', ['#ffffff', '#f0e2cf'], 10), O('shell', '烏龜殼', ['#8fb07a', '#c9a064'], 10)] },
};

let id = 0; const M = (g, c, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(g, toon(c, { id: 226 + id++ % 26 })); m.position.set(x, y, z); return m; };
const G = (...k) => { const g = new THREE.Group(); k.flat(9).forEach(m => m && g.add(m)); return g; }, at = (g, x, y, z, rx = 0, ry = 0, rz = 0) => { g.position.set(x, y, z); g.rotation.set(rx, ry, rz); return g; };
const sp = (r, c, x, y, z, k = [1, 1, 1]) => { const m = M(new THREE.SphereGeometry(r, 28, 18), c, x, y, z); m.scale.set(...k); return m; }, cy = (a, b, h, c, x, y, z) => M(new THREE.CylinderGeometry(a, b, h, 36), c, x, y, z), ring = (r, w, c, x, y, z) => { const m = M(new THREE.TorusGeometry(r, w, 12, 40), c, x, y, z); m.rotation.x = Math.PI / 2; return m; };
const dome = (r, c, x, y, z, t = Math.PI / 2) => M(new THREE.SphereGeometry(r, 36, 18, 0, 7, 0, t), c, x, y, z), ext = (s, d, c, x, y, z, b = 0.004) => M(new THREE.ExtrudeGeometry(s, { depth: d, bevelSize: b, bevelThickness: b, bevelSegments: 2, curveSegments: 18 }), c, x, y, z);
const shp = f => { const s = new THREE.Shape(); f(s); return s; };
// 蝴蝶結:兩片膨膨的三角加中間的結
const bow = (k, c, c2) => { const g = G([-1, 1].map(s => { const m = ext(shp(q => { q.moveTo(0, 0.02); q.quadraticCurveTo(0.05, 0.075, 0.115, 0.072); q.quadraticCurveTo(0.132, 0, 0.115, -0.072); q.quadraticCurveTo(0.05, -0.075, 0, -0.02); }), 0.026, c, 0, 0, -0.013, 0.01); m.scale.x = s; return m; }), sp(0.03, c2, 0, 0, 0.012, [0.9, 1.1, 0.9])); g.scale.setScalar(k); return g; };
const flower = (r, c, c2 = '#f7dd8c') => G([0, 1, 2, 3, 4].map(i => { const a = i * 1.2566; return sp(r * 0.55, c, Math.sin(a) * r * 0.62, Math.cos(a) * r * 0.62, 0, [1, 1, 0.5]); }), sp(r * 0.38, c2, 0, 0, r * 0.22));
const heart = k => shp(q => { q.moveTo(0, -0.085 * k); q.bezierCurveTo(-0.13 * k, 0.0, -0.095 * k, 0.1 * k, -0.035 * k, 0.085 * k); q.quadraticCurveTo(-0.008 * k, 0.078 * k, 0, 0.05 * k); q.quadraticCurveTo(0.008 * k, 0.078 * k, 0.035 * k, 0.085 * k); q.bezierCurveTo(0.095 * k, 0.1 * k, 0.13 * k, 0.0, 0, -0.085 * k); });
const star = k => shp(q => { for (let i = 0; i <= 10; i++) { const a = i * Math.PI / 5, r = (i % 2 ? 0.058 : 0.1) * k; q[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r); } });
const hole = (o, i) => { o.holes.push(new THREE.Path(i.getPoints(24).reverse())); return o; };

// 帽子的原點在頭頂正中間(兩隻耳朵中間)
const HAT = {
  bow: () => at(bow(1.05, '#ee9f9c', '#e0796c'), 0.17, 0.035, 0.09, -0.35, 0.25, -0.35),
  party: () => at(G(M(new THREE.ConeGeometry(0.115, 0.27, 36), '#f7dd8c', 0, 0.12, 0), [[0, 0.03, 0.105, '#ee9f9c'], [0.075, 0.09, 0.05, '#a9cfe0'], [-0.06, 0.1, 0.06, '#e0796c'], [0.015, 0.15, 0.052, '#a5c79a'], [-0.09, 0.02, 0.055, '#a9cfe0']].map(([x, y, z, c]) => sp(0.022, c, x, y, z)), sp(0.042, '#ffffff', 0, 0.27, 0), ring(0.114, 0.014, '#ee9f9c', 0, -0.012, 0)), 0, 0.012, 0, -0.12, 0, -0.1),
  beret: () => at(G(sp(0.2, '#c9584f', 0.02, 0.05, 0, [1.06, 0.4, 1]), ring(0.135, 0.02, '#a8443d', 0, 0, 0), cy(0.01, 0.014, 0.05, '#a8443d', 0.02, 0.145, 0)), 0.015, 0.02, 0, -0.18, 0, -0.17),
  straw: () => at(G(cy(0.235, 0.25, 0.018, '#f0d79a', 0, 0, 0), dome(0.135, '#f0d79a', 0, 0.045, 0), cy(0.135, 0.14, 0.06, '#f0d79a', 0, 0.025, 0), cy(0.143, 0.146, 0.034, '#7f9fae', 0, 0.027, 0), at(bow(0.5, '#7f9fae', '#5f7f8e'), 0.105, 0.03, 0.11, 0, 0.75, 0)), 0, 0.03, 0.01, -0.14, 0, -0.05),
  beanie: () => at(G((m => { m.scale.set(1, 1.02, 0.98); return m; })(dome(0.205, '#7fa8a0', 0, 0, 0)), ring(0.2, 0.034, '#fff6ea', 0, 0.004, 0), sp(0.062, '#fff6ea', 0, 0.235, -0.01)), 0, -0.055, -0.035, -0.25, 0, 0),
  flower: () => { const L = []; for (let i = 0; i < 13; i++) { const a = i / 13 * 6.283, x = Math.cos(a) * 0.185, z = Math.sin(a) * 0.17; if (i % 2 === 0) L.push(sp(0.028, '#a5b79e', x, 0.01, z, [1.3, 0.7, 1.3])); else L.push(at(flower(0.05, ['#f3b9b0', '#fffaf2', '#ee9f9c'][(i >> 1) % 3]), x, 0.022, z, -0.35, Math.PI / 2 - a, 0)); } return at(G(ring(0.18, 0.012, '#8fa585', 0, 0, 0), L), 0, 0.005, 0.02, 0.12, 0, 0); },
  frog: () => at(G((m => { m.scale.set(1, 0.92, 1); return m; })(dome(0.215, '#a9c98a', 0, 0, 0)), ring(0.21, 0.02, '#93b574', 0, 0, 0), [-1, 1].map(s => [sp(0.066, '#a9c98a', s * 0.095, 0.185, 0.07), sp(0.046, '#ffffff', s * 0.1, 0.193, 0.105), sp(0.025, '#3a2d2b', s * 0.1, 0.193, 0.137), sp(0.024, '#f3b6a8', s * 0.12, 0.085, 0.158, [1.2, 0.7, 0.5])])), 0, -0.05, -0.02, -0.2, 0, 0),
  santa: () => { const c = new THREE.CatmullRomCurve3([[0, 0, 0], [0.01, 0.12, -0.02], [0.08, 0.2, -0.03], [0.17, 0.17, -0.01], [0.21, 0.09, 0.02]].map(p => new THREE.Vector3(...p))), g = new THREE.TubeGeometry(c, 24, 1, 20), p = g.attributes.position; for (let i = 0; i <= 24; i++) { const o = c.getPointAt(i / 24), r = 0.155 * Math.pow(1 - i / 24, 0.8) + 0.02; for (let j = 0; j <= 20; j++) { const k = i * 21 + j; p.setXYZ(k, o.x + (p.getX(k) - o.x) * r, o.y + (p.getY(k) - o.y) * r, o.z + (p.getZ(k) - o.z) * r); } } g.computeVertexNormals(); return at(G(M(g, '#d8584f'), ring(0.155, 0.036, '#ffffff', 0, 0, 0), sp(0.048, '#ffffff', 0.215, 0.07, 0.02)), 0, 0.0, 0, -0.16, 0, 0); },
  crown: () => at(G(M(new THREE.CylinderGeometry(0.125, 0.112, 0.07, 40, 1, true), '#f1c463', 0, 0.02, 0), ring(0.114, 0.013, '#dba945', 0, -0.012, 0), [0, 1, 2, 3, 4, 5, 6].map(i => { const a = i / 7 * 6.283, x = Math.sin(a) * 0.122, z = Math.cos(a) * 0.122; return [(m => { m.scale.z = 0.4; m.rotation.y = a; return m; })(M(new THREE.ConeGeometry(0.052, 0.085, 4), '#f1c463', x, 0.085, z)), sp(0.017, '#fff3cf', x, 0.13, z), sp(0.017, i % 2 ? '#a9cfe0' : '#e0796c', x * 0.98, 0.022, z * 0.98)]; })), 0, 0.035, 0.0, -0.1, 0, -0.08),
};
// 眼鏡:兩片鏡框、鼻梁、鏡腳
const glass = (one, c, w = 0.02) => G([-1, 1].map(s => [at(one(s), s * 0.118, 0.806, 0.822, 0, s * 0.2, 0), (m => { m.lookAt(s * 0.34, 0.83, 0.55); return m; })(M(new THREE.BoxGeometry(w * 0.7, w * 0.7, 0.24).translate(0, 0, 0.12), c, s * 0.205, 0.822, 0.795))]), (m => { m.rotation.z = Math.PI / 2; return m; })(M(new THREE.CylinderGeometry(w * 0.42, w * 0.42, 0.06, 12), c, 0, 0.815, 0.846)));
const EYE = {
  round: () => glass(() => M(new THREE.TorusGeometry(0.088, 0.0095, 12, 48), '#6b4a36'), '#6b4a36'),
  sun: () => glass(s => G(ext(shp(q => { q.moveTo(-0.09, 0.05); q.quadraticCurveTo(0, 0.066, 0.09, 0.05); q.quadraticCurveTo(0.095, -0.06, 0.01, -0.072); q.quadraticCurveTo(-0.085, -0.06, -0.09, 0.05); }), 0.012, '#4a4148', 0, 0, -0.006, 0.006), at(M(new THREE.PlaneGeometry(0.012, 0.055), '#cfc7d2'), -0.035, 0.01, 0.0135, 0, 0, -0.5), at(M(new THREE.PlaneGeometry(0.007, 0.04), '#cfc7d2'), -0.012, 0.014, 0.0135, 0, 0, -0.5)), '#4a4148'),
  heart: () => glass(() => ext(hole(heart(1.12), heart(0.86)), 0.012, '#e0796c', 0, 0, -0.006), '#e0796c'),
  star: () => glass(() => ext(hole(star(1.15), star(0.82)), 0.012, '#f1c463', 0, 0, -0.006), '#dba945'),
};
// 脖子前面的東西:x 往旁邊、y 往上(順著脖子)、z 往外
const NECK = {
  tie: () => at(bow(1.02, '#5f7f9a', '#46637b'), 0, -0.01, 0.035, 0.1, 0, 0),
  bib: () => { const g = new THREE.PlaneGeometry(1, 1, 24, 14), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = 0.5 - p.getY(i), w = 0.2 * (1 - Math.pow(v, 1.25)) + 0.006, x = p.getX(i) * 2 * w; p.setXYZ(i, x, -0.005 - v * 0.2, 0.034 + 0.03 * Math.sin(v * 2.6) - x * x * 2.3 + 0.004 * Math.sin(x * 60) * v); } g.computeVertexNormals(); return G(M(g, '#e0796c'), [[-0.09, 0.045], [0, 0.06], [0.09, 0.045], [-0.045, 0.105], [0.045, 0.105], [0, 0.155]].map(([x, d]) => sp(0.013, '#fff6ea', x, -0.005 - d, 0.036 + 0.03 * Math.sin(d * 13) - x * x * 2.3, [1, 1, 0.35]))); },
  scarf: () => G(sp(0.05, '#d99a4e', 0.07, -0.01, 0.035, [1, 1, 0.75]), [[0.055, 0.2, 0.05], [0.085, 0.16, 0.3]].map(([x, h, r]) => at(G(ext(shp(q => { q.moveTo(-0.032, 0); q.lineTo(0.032, 0); q.lineTo(0.044, -h); q.lineTo(-0.044, -h); }), 0.012, '#d99a4e', 0, 0, 0, 0.007), [0.55, 0.85].map(k => M(new THREE.BoxGeometry(0.094, 0.02, 0.031), '#fbf1e4', 0, -h * k, 0.006))), x, -0.02, 0.04, -0.28, 0, r))),
  bell: () => G(sp(0.066, '#f1c463', 0, -0.05, 0.045), at(M(new THREE.TorusGeometry(0.066, 0.0085, 10, 36), '#dba945'), 0, -0.05, 0.045, 1.2, 0, 0), sp(0.012, '#6b4a36', 0, -0.082, 0.098)),
};
// 皮膚癢癢時的向日葵頭套(商店沒有賣)
const PETAL = () => { const g = G((m => { m.scale.set(1, 1, 0.4); return m; })(M(new THREE.TorusGeometry(0.29, 0.06, 14, 48), '#c08a4f')), Array.from({ length: 16 }, (_, i) => { const a = i / 16 * 6.283; const m = sp(0.1, i % 2 ? '#f3c65f' : '#f7d67e', Math.cos(a) * 0.4, Math.sin(a) * 0.4, 0.02, [1.35, 0.66, 0.22]); m.rotation.z = a; return m; })); g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0.62, 0.78).normalize()); g.position.set(0, 0.69, 0.47); return g; };
// 背上的東西:原點在肩膀後面一點的背脊
const BACK = {
  pack: () => at(G((() => { const m = M(new THREE.BoxGeometry(0.25, 0.15, 0.24, 6, 4, 6), '#e0a04c', 0, 0.06, 0), p = m.geometry.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const q = v.clone(); q.x /= 0.125; q.y /= 0.075; q.z /= 0.12; const l = Math.pow(q.x ** 6 + q.y ** 6 + q.z ** 6, 1 / 6); v.multiplyScalar(1 / Math.max(l, 0.001)); p.setXYZ(i, v.x, v.y, v.z); } m.geometry.computeVertexNormals(); return m; })(), sp(0.085, '#ecb566', 0, 0.115, -0.02, [1.1, 0.5, 1]), cy(0.02, 0.02, 0.02, '#8a5a3a', 0, 0.16, -0.02), [-1, 1].map(s => at(M(new THREE.TorusGeometry(0.085, 0.012, 10, 26, 3.1), '#8a5a3a'), s * 0.09, -0.02, 0.1, 0, 1.571, 0))), 0, -0.005, -0.08, 0.06, 0, 0),
  bee: () => G([-1, 1].map(s => [[0.2, 0.12, 0.85, 0.02], [0.14, 0.085, 0.2, -0.05]].map(([a, b, r, z]) => { const m = sp(1, '#dcebf2', 0, 0, 0, [a, b, 0.012]); m.geometry.translate(1, 0, 0); return at(G(m), s * 0.02, 0.03, z, 0.5, s > 0 ? 0.3 : Math.PI - 0.3, r); })), sp(0.04, '#f1c463', 0, 0.025, -0.01, [1, 0.7, 1.4])),
  angel: () => G([-1, 1].map(s => { const w = ext(shp(q => { q.moveTo(0, -0.02); q.bezierCurveTo(0.03, 0.14, 0.13, 0.24, 0.3, 0.25); q.quadraticCurveTo(0.33, 0.19, 0.27, 0.15); q.quadraticCurveTo(0.29, 0.1, 0.215, 0.075); q.quadraticCurveTo(0.225, 0.025, 0.15, 0.015); q.quadraticCurveTo(0.14, -0.045, 0, -0.045); }), 0.016, '#fffdf8', 0, 0, -0.008, 0.008), f = ext(shp(q => { q.moveTo(0.03, 0.0); q.bezierCurveTo(0.06, 0.1, 0.12, 0.16, 0.2, 0.18); q.quadraticCurveTo(0.17, 0.09, 0.03, 0.0); }), 0.03, '#f0e2cf', 0, 0, -0.015, 0.003); const g = at(G(w, f), s * 0.025, 0.02, 0, 0.5, s > 0 ? 0.3 : Math.PI - 0.3, 0.12); g.scale.setScalar(1.3); return g; })),
  shell: () => at(G((m => { m.scale.set(1, 0.72, 1.2); return m; })(dome(0.235, '#8fb07a', 0, 0, 0)), (m => { m.scale.set(1, 1.2, 1); return m; })(ring(0.232, 0.026, '#c9a064', 0, 0.004, 0)), [[0, 0, 0.075], [0, 0.62, 0.055], [1.05, 0.62, 0.055], [2.09, 0.62, 0.055], [3.14, 0.62, 0.055], [4.19, 0.62, 0.055], [5.24, 0.62, 0.055]].map(([a, t, r]) => { const n = new THREE.Vector3(Math.sin(a) * Math.sin(t), Math.cos(t), Math.cos(a) * Math.sin(t)), m = M(new THREE.CylinderGeometry(r, r * 1.1, 0.016, 6), '#b4cb97', n.x * 0.235, n.y * 0.17, n.z * 0.282); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(n.x, n.y / 0.72 / 0.72, n.z / 1.44).normalize()); return m; })), 0, -0.075, -0.1, 0, 0, 0),
};

/* 一隻貓一份。cat 是 makeCat 的結果;set(穿什麼);step(dt, 暫時拿掉的位置) 要在 cat.pose() 之後呼叫 */
export function makeWear(cat) {
  const root = new THREE.Group(), on = {}, J = n => cat.joints.indexOf(n + '_skin'), MB = new THREE.Matrix4(); root.matrixAutoUpdate = false;
  const kill = g => g.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }), AT = { hat: ['head', 0, 1.05, 0.54], eye: ['head', 0, 0, 0], back: ['chest', 0, 0.795, 0.03] };
  const drop = k => { const w = on[k]; if (!w) return; w.L.forEach(l => { root.remove(l.g); kill(l.g); }); if (w.belt) { cat.root.remove(w.belt); w.belt.geometry.dispose(); w.belt.material.dispose(); } delete on[k]; };
  const piece = (inner, bone, ra) => { const g = new THREE.Group(); g.matrixAutoUpdate = false; g.add(inner); root.add(g); return { g, inner, bone, ra }; };
  const set = w => { for (const k in WEAR) { const v = w && w[k] || ''; if ((on[k]?.id || '') === v) continue; drop(k); if (!v || v !== 'petal' && !WEAR[k].o.some(o => o.id === v)) continue; const e = on[k] = { id: v, L: [], s: 0 };
    if (k !== 'neck') { const [b, x, y, z] = AT[k], q = G((k === 'hat' ? HAT : k === 'eye' ? EYE : BACK)[v]()); q.position.set(x, y, z); e.L.push(piece(q, J(b))); continue; }
    if (v === 'petal') { e.L.push(piece(G(PETAL()), J('head'))); continue; }
    if (v === 'lei') { for (let i = 0; i < 12; i++) { const a = i * 6, q = G(flower(0.058, ['#f7dd8c', '#ee9f9c', '#fffaf2', '#a9cfe0'][i % 4], i % 4 ? '#f7dd8c' : '#e0796c')); cat.ringAt(a, 0.022, q); e.L.push(piece(q, -1, a)); } e.belt = cat.belt(0.008, 0.012, 0.014, '#8fa585', 251); }
    else { const q = G(NECK[v]()); cat.ringAt(54, 0, q); e.L.push(piece(q, -1, 54)); if (v !== 'tie') e.belt = v === 'scarf' ? cat.belt(0.018, 0.024, 0.044, '#d99a4e', 251) : v === 'bib' ? cat.belt(0.012, 0.012, 0.026, '#e0796c', 251) : cat.belt(0.008, 0.011, 0.024, '#c23b36', 251); }
    if (e.belt) cat.root.add(e.belt); } };
  const step = (dt, off = {}) => { for (const k in on) { const e = on[k]; e.s += ((off[k] ? 0 : 1) - e.s) * Math.min(1, dt * 9); const s = e.s, v = s > 0.03; e.L.forEach(l => { l.g.visible = v; if (!v) return; if (l.bone >= 0) l.g.matrix.copy(cat.BN[l.bone]); else cat.ringM(l.ra, l.g.matrix); l.inner.scale.setScalar(s); l.g.matrixWorldNeedsUpdate = true; }); } };
  return { root, set, step, on, dispose: () => { for (const k in on) drop(k); } };
}
