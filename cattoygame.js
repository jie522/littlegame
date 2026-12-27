/* 玩具挑戰:起司大冒險(開老鼠躲貓撿起司)、蝴蝶節拍(抓準時機叫貓撲)、跳跳魚接力(和貓一起把魚頂在空中)。
   玩具的樣子在 cattoys.js;這裡管規則、分數、貓在遊戲裡怎麼動。計分的門檻用 tools/cat_toy_test.mjs 檢查 */
import * as THREE from 'three';
import { toon, V3, clamp, damp, lerp } from './cat3d.js';

export const TGAME = {
  mouse: { n: '起司大冒險', d: '按住地板,帶著小老鼠撿起司,別被貓抓到', t: 50, h: 3, st: [6, 13, 20], u: '起司', tip: '閃電會加速;貓草會讓貓停下來' },
  fly: { n: '蝴蝶節拍', d: '蝴蝶飛到橘色格子的時候,點一下畫面', t: 40, h: 0, st: [15, 35, 60], u: '分', tip: '連續抓準會加分,蝴蝶也會越轉越快' },
  flop: { n: '跳跳魚接力', d: '魚掉下來的時候點牠,不要讓牠落地', t: 45, h: 3, st: [12, 26, 42], u: '分', tip: '點左邊會往右飛;頂到星星加 3 分' },
};
export const stars = (k, n) => TGAME[k].st.filter(v => n >= v).length;
export const beat = d => { const a = Math.abs(d); return a < 0.2 ? 2 : a < 0.5 ? 1 : 0; }; // 蝴蝶離正中間多遠(弧度)
export const beatPt = (g, combo) => g ? (g === 2 ? 2 : 1) + Math.min(2, combo >> 2) : 0;
const PI = Math.PI, rnd = (a, b) => a + Math.random() * (b - a), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export function makeToyGames(h) { // h:catlife.js 借出來的東西
  const g = new THREE.Group(), M = (c, id) => toon(c, { id }), put = (p, geo, m, x = 0, y = 0, z = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); p.add(q); return q; }, ext = (pts, d) => { const s = new THREE.Shape(); pts.forEach((a, i) => i ? s.lineTo(...a) : s.moveTo(...a)); return new THREE.ExtrudeGeometry(s, { depth: d, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3 }).translate(0, 0, -d / 2); }; g.visible = false; h.sc.add(g);
  const cheese = (c, c2, id) => { const o = new THREE.Group(), hole = M(c2, id + 1); put(o, ext([[-0.17, -0.09], [0.17, -0.09], [0.17, 0.09]], 0.17), M(c, id)); [[0.08, 0, 0.1, 0.034], [0.0, -0.045, 0.1, 0.022], [0.12, -0.055, 0.1, 0.018], [0.1, 0.02, -0.1, 0.03]].forEach(([x, y, z, r]) => { put(o, new THREE.SphereGeometry(r, 18, 12), hole, x, y, z).scale.z = 0.3; }); g.add(o); return o; };
  const bits = [...[0, 1, 2, 3].map(() => ({ k: 'c', o: cheese('#f6cf62', '#dda63c', 228) })), { k: 'g', o: cheese('#ffe58a', '#f29a5c', 230) }, { k: 'z', o: (() => { const o = new THREE.Group(); put(o, ext([[0.03, 0.2], [-0.11, -0.03], [-0.01, -0.03], [-0.04, -0.2], [0.11, 0.05], [0.01, 0.05]], 0.05), M('#8fc6e8', 232)); g.add(o); return o; })() }, { k: 'n', o: (() => { const o = new THREE.Group(), m = M('#8fbf86', 233); [0, 1, 2].forEach(i => { const q = put(o, new THREE.SphereGeometry(0.1, 20, 14), m, Math.sin(i * 2.1) * 0.08, 0, Math.cos(i * 2.1) * 0.08); q.scale.set(0.55, 0.35, 1.2); q.rotation.y = i * 2.1; }); g.add(o); return o; })() }].map(q => ({ ...q, t: 0, w: 0 }));
  const zone = new THREE.Group(); g.add(zone); const arc = (a, r0, r1, c, id, y) => put(zone, new THREE.RingGeometry(r0, r1, 24, 1, PI / 2 - a, a * 2).rotateX(-PI / 2), M(c, id), 0, y, 0); arc(0.5, 0.5, 0.94, '#f7e2a0', 234, 0.036); arc(0.2, 0.5, 0.94, '#f0a05c', 235, 0.04); const spot = put(zone, new THREE.CircleGeometry(0.075, 24).rotateX(-PI / 2), M('#6b4a33', 236), 0, 0.045, 0);
  const star = (() => { const p = []; for (let i = 0; i < 10; i++) { const a = i * PI / 5 + PI / 2, r = i % 2 ? 0.075 : 0.17; p.push([Math.cos(a) * r, Math.sin(a) * r]); } return put(g, ext(p, 0.05), M('#f7d47e', 237)); })();
  g.traverse(q => { q.frustumCulled = false; });

  let on = '', G = null, T = 0; const s = h.EL.s, toy = h.toy, p1 = V3(), ndc = (x, y, z) => p1.set(x, y, z).project(h.cam), hud = document.createElement('div'); hud.className = 'cltg'; h.root.appendChild(hud);
  const draw = () => { if (!G) return; const t = Math.ceil(G.t), k = [G.n, t, G.h, G.combo, G.go].join(); if (k === G.q) return; G.q = k; hud.innerHTML = `<b>${h.ic(on === 'mouse' ? 'cheese' : on)}<span>${G.n}</span></b><i class="${t < 10 ? 'lo' : ''}">${G.go ? t + ' 秒' : '準備…'}</i>${TGAME[on].h ? `<em>${[0, 1, 2].map(i => `<u class="${i < G.h ? '' : 'no'}">${h.ic('hug')}</u>`).join('')}</em>` : `<em>${G.combo > 1 ? `連續 ${G.combo}` : '抓準時機'}</em>`}<button>結束</button>`; hud.querySelector('button').onclick = () => { h.sfx.tap(); stop(); }; };
  const add = (n, x, y, z, m) => { G.n += n; h.puff('star', V3(x, y, z), n > 1 ? 4 : 2); h.buzz(10); m && h.say(m); };
  function stop() { if (!on) return; on = ''; G = null; s.man = 0; g.visible = false; hud.classList.remove('on'); h.root.classList.remove('tgame'); h.cats().forEach(c => { c.gh = null; c.jy = 0; }); toy.goal = null; toy.held = false; if (h.tool() === 'flop') toy.y = 0.1; h.stopped(); }
  function over() { const k = on, n = G.n; stop(); h.done(k, n, stars(k, n)); }
  function hurt() { if (G.end) return; if (--G.h <= 0) { G.end = 1.3; } h.aud.hit(300, 0.12, 0.3, 0.8); }

  /* ---- 起司 ---- */
  function place(q, t) { for (let i = 0; i < 40; i++) { const [x, z] = h.area(rnd(-2.2, 3.4), rnd(-0.4, 4.4)), v = ndc(x, 0.15, z), c = h.cats(); if (Math.abs(v.x) > 0.84 || v.y < -0.66 || v.y > 0.5) continue; if (i < 30 && (Math.hypot(x - toy.x, z - toy.z) < 0.9 || c.some(c => Math.hypot(c.x - x, c.z - z) < 1) || bits.some(b => b !== q && b.t > 0 && Math.hypot(b.x - x, b.z - z) < 0.7))) continue; q.x = x; q.z = z; q.t = t; q.a = 0; return; } q.w = 0.5; }
  const fast = () => G.zap > 0 ? 1.55 : 1;
  function mouse(dt) {
    G.zap -= dt; G.daze -= dt; if (G.go && (G.nap -= dt) < 0) { G.nap = rnd(5, 8); G.daze = Math.max(G.daze, 1.3); } /* 貓偶爾停下來理毛,讓你喘口氣 */ s.fast = fast(); for (const q of bits) {
      if (q.t > 0) { q.t -= dt; q.a += dt; if (Math.hypot(q.x - toy.x, q.z - toy.z) < 0.36 && s.pin <= 0) { q.t = 0; q.w = q.k === 'c' ? rnd(0.3, 1.2) : rnd(9, 14); const P = [q.x, 0.35, q.z]; h.aud.beep(1250, 0.08, 'sine', 0.06); h.aud.beep(1700, 0.1, 'sine', 0.05, 0.07); if (q.k === 'c') add(1, ...P); else if (q.k === 'g') { add(3, ...P); h.hint('金色起司 +3!'); } else if (q.k === 'z') { G.zap = 4; h.puff('star', V3(...P), 3); h.hint('加速!'); } else { G.daze = 3.2; h.hint('貓聞到貓草了,快跑!'); } } } else if ((q.w -= dt) < 0) place(q, q.k === 'c' ? 1e9 : 7);
      q.o.visible = q.t > 0; if (q.t > 0) { q.o.position.set(q.x, 0.2 + 0.03 * Math.sin(T * 3 + q.x * 5), q.z); q.o.rotation.y = T * 1.3 + q.z; q.o.scale.setScalar(Math.min(1, q.a * 5) * (q.t < 2 && T % 0.3 < 0.12 ? 0.8 : 1) * 1.15); } }
  }
  /* ---- 蝴蝶 ---- */
  function fly(dt) {
    if (G.fz > 0) { G.fz -= dt; s.w = 0; if (G.fz <= 0 && Math.random() < 0.35 && G.n > 6) G.dir *= -1; } else s.w = G.dir * G.sp * (1 + (G.n > 14 ? 0.25 * Math.sin(T * 1.9) : 0));
    zone.position.set(s.bx, 0, s.bz); const a = s.a; spot.position.set(Math.cos(a) * 0.72, 0.045, -Math.sin(a) * 0.72);
  }
  function tapFly() { if (!G.go || G.end || G.fz > 0 || G.busy > 0) return; const c = h.main(), k = beat(wrap(s.a - PI / 2)); G.busy = k ? 0.5 : 0.95; c.gh = { k: 0, x0: c.x, z0: c.z, x1: c.x, z1: c.z + (k ? 0.2 : 0.3), h: 0.42 };
    if (k) { G.fz = 0.38; G.combo++; const n = beatPt(k, G.combo - 1); G.sp = Math.min(4.4, G.sp + 0.13); setTimeout(() => { if (on === 'fly') { add(n, toy.x, toy.y, toy.z, k === 2 ? '完美!' : '抓到!'); h.aud.bell(); h.caught(); } }, 170); } else { G.combo = 0; setTimeout(() => on === 'fly' && h.say('撲空了…'), 260); h.aud.hit(500, 0.08, 0.12, 0.8); } }
  /* ---- 魚 ---- */
  function up(f, vx) { f.vy = Math.sqrt(2 * f.g * clamp(2.15 - f.y, 0.45, 1.15)); f.vx = clamp(vx, -0.85, 0.85); f.sp = rnd(-3, 3); s.b = 1; }
  function fish(dt) {
    const f = G.f; f.g = 2.3 + Math.min(2.6, G.el * 0.055); G.cc -= dt; if (f.lie > 0) { if (!G.end) f.lie -= dt; s.b = 1; toy.y = 0.07 + Math.abs(Math.sin(T * 15)) * 0.12; s.ph = T * 15; if (f.lie <= 0 && !G.end) { f.y = 0.15; up(f, (0.6 - f.x) * 0.5); f.vy = Math.sqrt(2 * f.g * 1.75); } return; }
    f.vy -= f.g * dt; f.y += f.vy * dt; f.x += f.vx * dt; const v = ndc(f.x, f.y, f.z).x; if (v > 0.66 && f.vx > 0 || v < -0.66 && f.vx < 0) f.vx *= -1; s.yaw += f.sp * dt; s.b = 1; s.ph += dt * 9;
    if (f.y < 0.1 && f.vy < 0) { f.y = 0.07; f.lie = 1; G.combo = 0; hurt(); h.hint(G.h > 0 ? '落地了,再來一次!' : '魚累了…'); } toy.x = f.x; toy.y = f.y; toy.z = f.z;
    if (G.st.t > 0) { G.st.t -= dt; if (Math.hypot(G.st.x - f.x, G.st.y - f.y) < 0.36) { G.st.t = 0; G.st.w = rnd(2, 4); add(3, G.st.x, G.st.y, f.z, '星星!'); h.aud.bell(); } } else if ((G.st.w -= dt) < 0) { const e = ndc(0.6 + 1, 1, f.z).x > 0.75 ? 0.55 : 1.1; Object.assign(G.st, { t: 9, x: 0.6 + rnd(-e, e), y: rnd(1.25, 1.95) }); }
    star.visible = G.st.t > 0; star.position.set(G.st.x || 0, G.st.y || 0, f.z); star.rotation.y = Math.sin(T * 2.4) * 0.6;
  }
  function tapFish(x, y) { const f = G.f; if (!G.go || G.end || f.lie > 0 || f.vy > 0.9) return; const r = h.rect(), q = ndc(f.x, f.y, f.z), dx = (q.x + 1) / 2 * r.width + r.left - x, dy = (1 - q.y) / 2 * r.height + r.top - y; if (Math.hypot(dx, dy) > 74) return; up(f, dx / 40 + rnd(-0.18, 0.18)); G.combo++; add(1, f.x, f.y, f.z); h.aud.hit(700, 0.06, 0.2, 1); h.aud.beep(620 + Math.min(12, G.combo) * 45, 0.09, 'sine', 0.05); }

  /* ---- 貓:回傳 true 表示這一格由遊戲決定 ---- */
  function hop(P, dt) { const q = P.gh; q.k += dt / 0.42; const k = Math.min(1, q.k); P.x = lerp(q.x0, q.x1, k); P.z = lerp(q.z0, q.z1, k); P.jy = 4 * q.h * k * (1 - k); P.ju = Math.max(0.01, k); P.jv = (1 - 2 * k) * 0.6; h.play('run', 0.7); if (q.f && k > 0.4) { q.f(); q.f = null; } if (k >= 1) { P.gh = null; P.jy = 0; P.ju = 1.01; h.play('paw', 1.6); } }
  function plan(dt) {
    if (!on) return false; const P = h.P(), me = h.mine(), sz = h.sz(); if (P.gh) { hop(P, dt); return true; } const still = a => { P.v = damp(P.v, 0, 9, dt); if (h.turn(a, dt)) h.play('sit'); };
    if (on === 'mouse') { if (!G.go) { still(Math.atan2(toy.x - P.x, toy.z - P.z)); return true; } if (G.daze > 0) { P.wg = P.hop = null; P.wig = 0; P.jy = 0; P.v = damp(P.v, 0, 9, dt); h.play('groom'); return true; } return false; }
    if (!me) { const [x, z] = h.area(2.1, on === 'fly' ? 0.7 : 0.3); if (Math.hypot(x - P.x, z - P.z) > 0.5) h.walk(x, z, dt, false, 0.3); else still(Math.atan2(toy.x - P.x, toy.z - P.z)); return true; }
    if (on === 'fly') { const x = s.bx, z = s.bz - 0.72 - 0.42 * sz; if (G.go) { P.x = damp(P.x, x, 6, dt); P.z = damp(P.z, z, 6, dt); P.v = 0; if (h.turn(0, dt)) h.play('sit'); } else if (Math.hypot(x - P.x, z - P.z) > 0.16) { h.walk(x, z, dt, true, 0.12); G.rdy = 0; } else { if (h.turn(0, dt)) { h.play('sit'); G.rdy = 1; } else G.rdy = 0; P.v = damp(P.v, 0, 9, dt); } return true; }
    const f = G.f, x = f.x, z = f.z - 0.42; if (G.go && G.cc <= 0 && !f.lie && f.vy < 0 && f.y < 1.15 && f.y > 0.35 && Math.abs(f.x - P.x) < 0.6 && Math.abs(z - P.z) < 0.5) { G.cc = rnd(4, 7); P.gh = { k: 0, x0: P.x, z0: P.z, x1: clamp(f.x, P.x - 0.3, P.x + 0.3), z1: P.z, h: 0.34, f: () => { if (on === 'flop' && !(f.lie > 0)) { up(f, rnd(-0.5, 0.5)); add(1, f.x, f.y, f.z, '看我的!'); h.aud.bell(); h.caught(); } } }; return true; }
    const d = Math.hypot(x - P.x, z - P.z); if (d > 0.28) h.walk(x, z, dt, d > 0.9 || !G.go, 0.2); else { P.v = damp(P.v, 0, 9, dt); if (h.turn(0, dt)) h.play('sit'); G.rdy = 1; } return true;
  }
  return {
    get on() { return on; }, get G() { return G; }, stop, plan, stars, bits,
    start(k) { stop(); on = k; G = { t: TGAME[k].t, el: 0, n: 0, h: TGAME[k].h, combo: 0, go: 0, rdy: 0, wait: 0, end: 0, zap: 0, daze: 0, nap: 5, fz: 0, dir: 1, sp: 1.9, busy: 0, cc: 3, st: { t: 0, w: 4 } }; g.visible = true; s.man = 1; s.pin = 0; s.safe = 0; s.pw = 1; s.v = 0; s.til = 0; toy.goal = null; bits.forEach((q, i) => { q.t = 0; q.w = i < 4 ? 0.1 * i : rnd(5, 10) + i; q.o.visible = false; }); zone.visible = k === 'fly'; star.visible = false;
      if (k === 'mouse') [toy.x, toy.z] = h.area(0.6, 3.4); else if (k === 'fly') { [s.bx, s.bz] = h.area(0.6, 2.1); s.a = -PI / 2; } else { const [x, z] = h.area(0.6, 2.0); G.f = { x, y: 0.1, z, vx: 0, vy: 0, g: 2.3, lie: 1e9, sp: 0 }; toy.x = x; toy.z = z; toy.y = 0.1; }
      hud.classList.add('on'); h.root.classList.add('tgame'); h.hint(TGAME[k].d); draw(); },
    step(dt) { // 每一格;貓準備好才開始算時間
      if (!on || h.busy()) return; T += dt; G.wait += dt; G.busy -= dt; if (!G.go) { if (on === 'mouse' ? G.wait > 1.6 : G.rdy && G.wait > 1.2 || G.wait > 9) { G.go = 1; if (G.f) G.f.lie = 0.01; h.sfx.good(); h.hint(TGAME[on].tip); } } else if (G.end) { if ((G.end -= dt) <= 0) return over(); } else { G.el += dt; if ((G.t -= dt) <= 0) { G.t = 0; G.end = 0.8; h.sfx.good(); } }
      if (on === 'mouse') { if (!G.go || G.end) toy.goal = null; mouse(dt); } else if (on === 'fly') fly(dt); else fish(G.go ? dt : 0); draw(); },
    down(x, y) { if (on === 'fly') tapFly(); else if (on === 'flop') tapFish(x, y); return on !== 'mouse'; },
    hit() { if (on !== 'mouse' || G.end || !G.go) return; hurt(); G.daze = Math.max(G.daze, 2.8); h.hint(G.h > 0 ? '被抓到了!趁牠得意,快跑' : '被抓到了…'); }, // 老鼠被貓抓到
    view: () => on === 'mouse' ? [lerp(0.6, toy.x, 0.35), lerp(2, toy.z, 0.35), 7.4] : on === 'fly' ? [s.bx, s.bz - 0.5, 4.6] : [0.6, 1.7, 5.8, 1.15],
  };
}
