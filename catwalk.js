/* 走動:用主人的眼睛在房間裡走。左下搖桿走路、拖曳轉頭、點地板走過去;走近房門會開,直接走進另一間;客廳中間的拉門通往玄關,走到底就出門 */
import { DOORS, EXIT } from './cat3d.js'; import { SEATS } from './catfolk.js';
const DZ = 9.45, R = 0.4, TALL = 3.95, LOW = 1.4, TURN = 0.006, TILT = 0.004; // 每滑一點轉多少; 大門在 z = DZ、身體半徑、站著和蹲下的眼睛高度
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export function makeWalk(C) {
  const { root, host, cam, el, ic, aud } = C, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const W = { on: false, x: 0, z: 0, yaw: 0, pit: 0, h: TALL, low: false, vx: 0, vz: 0, jx: 0, jy: 0, q: [], free: false, aim: null, tr: 0, spin: 0, leg: 0, stuck: 0, door: 0, side: 0, d: DOORS[0], goal: -1, fov: 50, ex: 0, out: 0, gone: false };
  const pad = el('div', 'clpad', '<i></i>'), side = el('div', 'clwks', `<button class="clb" data-a="low" aria-label="蹲下">${ic('down')}<small>蹲下</small></button><button class="clb" data-a="sit" aria-label="坐下">${ic('seat')}<small>坐下</small></button><div class="clsit"><button data-p="chair">${ic('sofa')}<span>坐椅子</span></button><button data-p="floor">${ic('down')}<span>坐地板</span></button></div><button class="clb" data-a="call" aria-label="叫牠過來">${ic('paw')}<small>叫牠</small></button>`), knob = pad.firstChild, keys = {};
  root.append(pad, side);

  /* ---- 大門:永遠往外推;穿過去之後座標轉半圈,就是另一間的門口 ---- */
  const doors = n => DOORS.filter(d => d.r.includes(n)), across = (d, n) => d.r[0] === n ? d.r[1] : d.r[0], leadTo = (n, g) => doors(n).find(d => across(d, n) === g) || doors(n).find(d => across(d, n) === 1) || doors(n)[0]; // 往 g 那一間要走哪扇門
  function door(dt) {
    const n = C.rm(); if (!W.door || !W.d.r.includes(n)) W.d = doors(n).reduce((a, d) => Math.abs(d.x - W.x) < Math.abs(a.x - W.x) ? d : a); const o = across(W.d, n), a = C.room(n), b = C.room(o), d = Math.hypot(W.x - W.d.x, W.z - DZ); if (W.on && !b && d < 5) C.load(o); const nx = W.on && n === 1 && Math.abs(W.x - EXIT[0]) < 1.6, wx = nx && W.z > 5.9 && !W.door ? 1 : 0; if (wx && !W.ex) aud.hit(420, 0.2, 0.16, 0.6); W.ex = wx ? Math.min(1, W.ex + dt * 2) : Math.max(0, W.ex - dt * 2); const o2 = W.on && inEx() && W.z > 9.9; if (o2 && !W.out) aud.hit(260, 0.16, 0.22, 0.7); W.out = o2 ? Math.min(1, W.out + dt * 1.8) : Math.max(0, W.out - dt * 1.5);
    const want = W.on && b && !nx && !W.ex && d < (W.door > 0.1 ? 4.6 : 3.6) ? 1 : 0;
    if (want && !W.door) { W.side = 0; aud.hit(260, 0.16, 0.22, 0.7); } const old = W.door; W.door = want ? Math.min(1, W.door + dt * 1.7) : Math.max(0, W.door - dt * 1.5); if (old && !W.door) aud.hit(150, 0.14, 0.3, 0.7);
    if (a) a.portal(W.door, W.side, false, W.d.x); if (b) b.portal(0, 0, W.door > 0, W.d.x); C.portal(W.door > 0 ? o : -1);
  }
  const inEx = () => C.rm() === 1 && Math.abs(W.x - EXIT[0]) < 1.2; // 在玄關的門口或裡面
  function through() { // 走過門檻:整個人轉半圈,換到另一間的座標
    const n = C.rm(), dx = 2 * W.d.x, sv = [W.x, W.z, W.yaw], flip = () => { W.x = dx - W.x; W.z = 2 * DZ - W.z; W.yaw = wrap(W.yaw + Math.PI); W.vx *= -1; W.vz *= -1; W.q = W.q.map(([x, z]) => [dx - x, 2 * DZ - z]); if (W.aim) W.aim[0] = wrap(W.aim[0] + Math.PI); };
    flip(); W.side = 1 - W.side; W.self = true; const ok = C.cross(across(W.d, n)); W.self = false; if (!ok) { flip(); W.side = 1 - W.side; W.z = Math.min(sv[1], DZ - 0.01); return; } door(0); if (W.goal >= 0) { if (W.goal === C.rm()) W.goal = -1; else toDoor(leadTo(C.rm(), W.goal), W.goal); }
  }

  /* ---- 碰撞和找路 ---- */
  const things = () => [...C.solids().filter(o => o.k !== 'vac'), ...C.boxes().filter(b => b[2] < 4 && b[4] < 9).map(b => ({ x: (b[0] + b[1]) / 2, z: (b[4] + b[5]) / 2, a: (b[1] - b[0]) / 2, b: (b[5] - b[4]) / 2 }))];
  const inDoor = x => W.door > 0.6 && Math.abs(x - W.d.x) < 0.82;
  const lim = (x, z) => { if (z > 8.7 && W.ex > 0.6 && C.rm() === 1 && Math.abs(x - EXIT[0]) < 1.2) return [clamp(x, EXIT[0] - 0.55, EXIT[0] + 0.7), Math.min(z, 12)]; if (z > 8.7 && inDoor(x)) return [clamp(x, W.d.x - 0.76, W.d.x + 0.76), Math.min(z, DZ + 1)]; return [clamp(x, -6.15, 8.55), clamp(z, -4.4, 8.75)]; };
  function free(x, z, L) { for (let n = 0; n < 4; n++) { let hit = false; for (const o of L) { const g = C.gap(o, x, z); if (g < R - 0.005) { const [nx, nz] = C.GN; x += nx * (R - g); z += nz * (R - g); hit = true; } } [x, z] = lim(x, z); if (!hit) break; } return [x, z]; }
  const S = 0.3, NX = 51, NZ = 45, px = i => -6.3 + i % NX * S, pz = i => -4.4 + (i / NX | 0) * S;
  function route(tx, tz) {
    const L = things(), hit = (x, z) => L.some(o => C.gap(o, x, z) < R - 0.03), clear = (a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.12); for (let i = 1; i < n; i++) if (hit(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n)) return false; return true; };
    [tx, tz] = free(tx, tz, L); const me = [W.x, W.z]; if (clear(me, [tx, tz])) return [[tx, tz]];
    const N = NX * NZ, bad = new Uint8Array(N), from = new Int16Array(N).fill(-1), near = (x, z) => { let b = 0, m = 1e9; for (let i = 0; i < N; i++) if (!bad[i]) { const d = Math.hypot(px(i) - x, pz(i) - z); if (d < m) { m = d; b = i; } } return b; }; for (let i = 0; i < N; i++) bad[i] = hit(px(i), pz(i)) ? 1 : 0;
    const a = near(W.x, W.z), b = near(tx, tz), Q = [a]; from[a] = a; for (let h = 0; h < Q.length && from[b] < 0; h++) { const c = Q[h], cx = c % NX, cz = c / NX | 0; for (const [ux, uz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const x = cx + ux, z = cz + uz, e = x + z * NX; if (x < 0 || z < 0 || x >= NX || z >= NZ || bad[e] || from[e] >= 0 || ux && uz && (bad[cx + ux + cz * NX] || bad[cx + z * NX])) continue; from[e] = c; Q.push(e); } }
    if (from[b] < 0) return [[tx, tz]]; const p = [[tx, tz]]; for (let c = b; c !== a; c = from[c]) p.unshift([px(c), pz(c)]);
    const o = []; let at = me; while (p.length) { let k = p.length - 1; while (k > 0 && !clear(at, p[k])) k--; at = p[k]; o.push(at); p.splice(0, k + 1); } return o;
  }
  /* ---- 坐下:椅子或地板。先走到椅子前面,再坐下去;走路、點地板就會站起來 ---- */
  const sitB = side.querySelector('[data-a=sit]'), sitM = side.querySelector('.clsit'), seats = () => SEATS[C.rm()].filter(C.seatFree), nearSeat = () => seats().reduce((a, s) => { const d = Math.hypot(s.x - W.x, s.z - W.z); return !a || d < a[0] ? [d, s] : a; }, null)?.[1], sitUI = () => { sitB.classList.toggle('on', !!W.sit); sitB.lastChild.textContent = W.sit ? '站起來' : '坐下'; };
  function sit(s) { if (W.low) crouch(false); sitM.classList.remove('on'); W.aim = null; W.tr = 0; if (s) { goto(...s.out); W.sit = { ...s, ph: 0 }; } else W.sit = { x: W.x, z: W.z, yaw: W.yaw, h: 0.27, floor: true, ph: 1, t: 0 }; if (W.sit.ph) lookIn(); sitUI(); }
  function lookIn() { const p = C.cat(), s = W.sit, d = p ? Math.hypot(p.x - W.x, p.z - W.z) : 99, y = s.floor ? (d < 5 ? Math.atan2(p.x - W.x, p.z - W.z) : W.yaw) : s.yaw; s.yaw = y; W.aim = [y, d < 5 ? clamp(Math.atan2(p.y + 0.6 - 2.3, d), -0.7, 0) : -0.16, 1.4]; C.sat(s); }
  function stand() { const s = W.sit; if (!s) return; W.sit = null; if (s.out && s.ph) { [W.x, W.z] = free(...s.out, things()); } sitUI(); }
  const goto = (x, z) => { stand(); W.goal = -1; W.q = route(x, z); W.free = false; W.stuck = 0; };
  const toDoor = (d, goal = -1) => { stand(); W.q = [...route(d.x, 7.6), [d.x, DZ + 2.6]]; W.free = false; W.stuck = 0; W.goal = goal; const o = across(d, C.rm()); if (!C.room(o)) C.load(o); }, toRoom = g => { if (g !== C.rm()) toDoor(leadTo(C.rm(), g), g); };

  const toExit = () => { stand(); W.q = [...route(EXIT[0], 7.4), [EXIT[0], 12]]; W.free = false; W.stuck = 0; W.goal = -1; }; // 走進玄關、開大門

  /* ---- 每一格 ---- */
  function step(dt) {
    if (!W.on) { if (W.door) door(dt); return; } let mx = W.jx + (keys.d ? 1 : 0) - (keys.a ? 1 : 0), my = W.jy + (keys.w ? 1 : 0) - (keys.s ? 1 : 0), m = Math.hypot(mx, my); if (m > 1) { mx /= m; my /= m; m = 1; }
    const s = Math.sin(W.yaw), c = Math.cos(W.yaw), v = W.low ? 2 : 3.7; let gx = 0, gz = 0;
    if (W.sit && m > 0.3) stand(); if (W.sit && !W.sit.ph && !W.q.length) { const s = W.sit; if (Math.hypot(s.out[0] - W.x, s.out[1] - W.z) < 1) { s.ph = 1; lookIn(); } else { W.sit = null; sitUI(); } }
    if (m > 0.08) { W.q = []; W.goal = -1; W.aim = null; gx = (s * my - c * mx) * v; gz = (c * my + s * mx) * v; } // 右手邊 = (-cos, sin)
    else if (W.q.length) { const [x, z] = W.q[0], ex = x - W.x, ez = z - W.z, d = Math.hypot(ex, ez), end = W.q.length === 1; if (d < (end ? 0.12 : 0.3)) W.q.shift(); else { const k = v * (end ? clamp(d / 0.9, 0.3, 1) : 1); gx = ex / d * k; gz = ez / d * k; if (!W.free && d > 0.5) W.yaw = wrap(W.yaw + wrap(Math.atan2(ex, ez) - W.yaw) * (1 - Math.exp(-4 * dt))); } }
    W.vx = damp(W.vx, gx, 9, dt); W.vz = damp(W.vz, gz, 9, dt); const ox = W.x, oz = W.z; if (W.sit && W.sit.ph) { W.vx = W.vz = 0; W.x = damp(W.x, W.sit.x, 4, dt); W.z = damp(W.z, W.sit.z, 4, dt); } else [W.x, W.z] = free(W.x + W.vx * dt, W.z + W.vz * dt, things()); const sp = Math.hypot(W.x - ox, W.z - oz) / Math.max(dt, 1e-3);
    if (W.q.length && sp < 0.35) { if ((W.stuck += dt) > (W.z > 7 ? 6 : 0.8)) W.q = []; } else W.stuck = 0; if (inEx()) { if (W.z < 9) W.gone = false; else if (W.z > 11.7 && !W.gone) { W.gone = true; W.q = []; C.leave(); } } else if (W.z > DZ) through();
    if (Math.abs(W.spin) > 0.02) { W.yaw = wrap(W.yaw + W.spin * dt); W.spin = damp(W.spin, 0, 7, dt); } // 放手後順勢再轉一點
    if (W.tr > 0) { W.tr -= dt; if (m > 0.08 || W.q.length) W.tr = 0; else { const p = C.cat() || { x: W.d.x, y: 0, z: 9.2 }, dx = p.x - W.x, dz = p.z - W.z, d = Math.hypot(dx, dz); if (d > 0.5) { W.yaw = wrap(W.yaw + wrap(Math.atan2(dx, dz) - W.yaw) * (1 - Math.exp(-3 * dt))); W.pit = damp(W.pit, clamp(Math.atan2(p.y + 0.6 - W.h, d), -1.1, 0.5), 3, dt); } } } // 叫牠:看著牠走過來
    if (W.aim) { const [y, p] = W.aim; W.yaw = wrap(W.yaw + wrap(y - W.yaw) * (1 - Math.exp(-6 * dt))); W.pit = damp(W.pit, p, 6, dt); if ((W.aim[2] -= dt) < 0) W.aim = null; }
    if (sp > 0.4 && !(W.sit && W.sit.ph)) { const l = W.leg; W.leg += sp * dt / 1.55; if ((l | 0) !== (W.leg | 0) && !W.low) aud.hit(150 + 30 * (W.leg & 1), 0.06, 0.05, 0.8); } W.sp = sp; W.h = damp(W.h, W.sit && W.sit.ph ? W.sit.h + 2.1 : W.low ? LOW : TALL, W.sit ? 4 : 6, dt); door(dt);
  }
  function view(dt, snap) {
    const w = host.clientWidth, h = host.clientHeight, f = w > h ? 56 : 66, bob = still || W.low ? 0 : Math.abs(Math.sin(W.leg * Math.PI)) * 0.045 * clamp((W.sp || 0) / 3, 0, 1); W.fov = snap ? f : damp(W.fov, f, 5, dt); if (Math.abs(cam.fov - W.fov) > 0.01) { cam.fov = W.fov; }
    const k = Math.cos(W.pit); cam.position.set(W.x, W.h + bob, W.z); C.look.set(W.x + Math.sin(W.yaw) * k * 4, W.h + bob + Math.sin(W.pit) * 4, W.z + Math.cos(W.yaw) * k * 4); cam.lookAt(C.look); cam.clearViewOffset(); cam.updateProjectionMatrix();
  }

  /* ---- 手指 ---- */
  let lk = null; const down = e => { lk = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now() }; W.aim = null; W.tr = W.spin = 0; };
  const move = e => { if (!lk || lk.id !== e.pointerId) return; const dx = e.clientX - lk.x, dy = e.clientY - lk.y, now = performance.now(); if (Math.hypot(e.clientX - lk.x0, e.clientY - lk.y0) > 8) W.free = true; W.yaw = wrap(W.yaw + dx * TURN); W.pit = clamp(W.pit + dy * TILT, -1.3, 0.9); lk.v = (lk.v || 0) * 0.5 + 0.5 * dx * TURN / Math.max(0.008, (now - (lk.m || lk.t)) / 1000); lk.m = now; lk.x = e.clientX; lk.y = e.clientY; };
  const up = e => { if (!lk || lk.id !== e.pointerId) return; const tap = e.type === 'pointerup' && performance.now() - lk.t < 320 && Math.hypot(e.clientX - lk.x0, e.clientY - lk.y0) < 10; if (!tap) { if (!still && lk.m && performance.now() - lk.m < 60) W.spin = clamp(lk.v, -5, 5); lk = null; return; } lk = null; sitM.classList.remove('on'); const r = C.aim(e.clientX, e.clientY), o = r.origin, d = r.direction, st = seats().find(s => { const ux = s.x - o.x, uy = s.h + 0.35 - o.y, uz = s.z - o.z, l = ux * d.x + uy * d.y + uz * d.z; return l > 0 && l < 14 && Math.hypot(ux - d.x * l, uy - d.y * l, uz - d.z * l) < 0.62; }); if (st && !(W.sit && W.sit.x === st.x && W.sit.z === st.z)) { C.tap(); return sit(st); } const t = (9.4 - o.z) / d.z; if (t > 0 && o.y + d.y * t > 0.1 && o.y + d.y * t < 5.4) { if (C.rm() === 1 && Math.abs(o.x + d.x * t - EXIT[0]) < EXIT[2]) return toExit(); const q = doors(C.rm()).find(k => Math.abs(o.x + d.x * t - k.x) < 1.25); if (q) return toDoor(q); } if (d.y > -0.03) return; const f = -o.y / d.y, x = o.x + d.x * f, z = o.z + d.z * f; if (f < 22 && x > -6.9 && x < 9.4 && z > -5.2 && z < 9.4) goto(x, z); };
  const toCat = (p, near) => { const dx = p.x - W.x, dz = p.z - W.z, d = Math.hypot(dx, dz) || 1; if (d > near + 0.3) goto(p.x - dx / d * near, p.z - dz / d * near); };
  let pj = -1; const joy = e => { const r = pad.getBoundingClientRect(), R1 = r.width * 0.36; let x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2; const l = Math.hypot(x, y); if (l > R1) { x *= R1 / l; y *= R1 / l; } knob.style.transform = `translate(${x}px,${y}px)`; W.jx = x / R1; W.jy = -y / R1; }, joy0 = () => { pj = -1; W.jx = W.jy = 0; knob.style.transform = ''; };
  pad.onpointerdown = e => { e.preventDefault(); pj = e.pointerId; try { pad.setPointerCapture(pj); } catch (_) { /* 測試用的假事件 */ } joy(e); }; pad.onpointermove = e => { if (e.pointerId === pj) joy(e); }; pad.onpointerup = pad.onpointercancel = pad.onlostpointercapture = e => { if (e.pointerId === pj) joy0(); };
  function crouch(v) { if (v) stand(); W.low = v; const b = side.querySelector('[data-a=low]'); b.classList.toggle('on', v); b.lastChild.textContent = v ? '站起來' : '蹲下'; const p = C.cat() || { x: 99, y: 0, z: 0 }, dx = p.x - W.x, dz = p.z - W.z, d = Math.hypot(dx, dz); if (v && d < 4.5) W.aim = [Math.atan2(dx, dz), clamp(Math.atan2(p.y + 0.5 - LOW, d), -0.9, 0.5), 0.9]; else if (!v) W.aim = [W.yaw, Math.min(W.pit, -0.25), 0.7]; }
  side.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.a === 'low') { C.tap(); crouch(!W.low); } else if (b.dataset.a === 'sit') { C.tap(); if (W.sit) return stand(); const s = nearSeat(), q = sitM.querySelector('[data-p=chair]'); q.disabled = !s; q.lastChild.textContent = s ? '坐' + s.n : '位子有人坐了'; sitM.classList.toggle('on'); } else if (b.dataset.p) { C.tap(); sit(b.dataset.p === 'chair' ? nearSeat() : null); } else { W.aim = null; W.tr = 8; C.call(); } };
  const KEY = { KeyW: 'w', ArrowUp: 'w', KeyS: 's', ArrowDown: 's', KeyA: 'a', ArrowLeft: 'a', KeyD: 'd', ArrowRight: 'd' }, key = e => { const k = KEY[e.code]; if (!k || /INPUT|TEXTAREA/.test(document.activeElement?.tagName)) return; keys[k] = e.type === 'keydown'; e.preventDefault(); }, blur = () => { for (const k in keys) keys[k] = false; joy0(); };

  function start() { // 從現在的鏡頭位置走下去
    const d = C.look.clone().sub(cam.position).normalize(); [W.x, W.z] = free(cam.position.x, cam.position.z, things()); W.yaw = Math.atan2(d.x, d.z); W.pit = clamp(Math.asin(clamp(d.y, -1, 1)), -0.7, 0.2); W.h = clamp(cam.position.y, LOW, 6); W.vx = W.vz = W.sp = W.stuck = 0; W.q = []; W.goal = -1; W.fov = cam.fov; W.low = false; W.sit = null; sitUI(); W.tr = W.spin = 0; W.aim = [W.yaw, -0.3, 0.8]; W.on = true;
    const b = side.querySelector('[data-a=low]'); b.classList.remove('on'); b.lastChild.textContent = '蹲下'; root.classList.add('wk'); ['keydown', 'keyup'].forEach(k => addEventListener(k, key)); addEventListener('blur', blur); doors(C.rm()).forEach(d => { const o = across(d, C.rm()); if (!C.room(o)) C.load(o); });
  }
  function stop() { if (!W.on) return; W.on = false; W.sit = null; sitM.classList.remove('on'); lk = null; blur(); W.q = []; root.classList.remove('wk'); ['keydown', 'keyup'].forEach(k => removeEventListener(k, key)); removeEventListener('blur', blur); W.door = W.ex = W.out = 0; [0, 1, 2].forEach(i => { const g = C.room(i); if (g) g.portal(0, 0, false); }); C.portal(-1); }
  const moved = (from, to) => { if (!W.on || W.self) return; W.sit = null; sitUI(); W.q = []; W.goal = -1; W.d = leadTo(to, from); W.x = W.d.x; W.z = 7.4; W.yaw = Math.PI; W.door = 0; }; // 家人換了房間:跟著站到門口
  return { W, sit, stand, free: (x, z, skip) => free(x, z, [...things().filter(o => o.k !== 'folk'), ...C.folk(skip)]), step, view, down, move, up, start, stop, moved, toRoom, toExit, leadTo, toCat, goto, get on() { return W.on; } };
}
