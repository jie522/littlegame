/* 胡亂食堂:打烊後的小舞台。用每個人的動作分解圖(s_ 走路/轉身/伸手、k_ 切菜)表演:跑進場 → 跳起來轉圈 → 跳舞 → 依稱號表演,沒過關就垂頭喘氣。
   stage(list, o):list = [{ id, act, name, col, sub }];o = { img(key) 小圖網址, dish, aq, tap() } */
const PI = Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = u => 1 - (1 - u) ** 3, FW = 320, KW = 416, FH = 384, FOOT = 12;
const cache = new Map(), pic = u => { if (!u) return null; if (!cache.has(u)) { const i = new Image(); i.src = u; cache.set(u, i); } return cache.get(u); }, ok = i => i && i.complete && i.naturalWidth > 0;
export const preload = (ids, aq) => ids.forEach(id => { pic(`assets/cook/s_${id}.webp${aq}`); pic(`assets/cook/k_${id}.webp${aq}`); });
const TURN = [[0, 1], [1, 1], [2, 1], [1, -1]]; // 轉圈時朝哪一邊:正面、右側、背面、左側
const JUMP = 1.15, DANCE = 1.7, ACT = 2.3;

export function stage(list, o) {
  const el = document.createElement('div'); el.className = `ckstg n${list.length}`; el.innerHTML = `<canvas></canvas><div>${list.map(c => `<span style="--c:${c.col}"><small>${c.name}</small><em></em></span>`).join('')}</div>`;
  const cv = el.firstChild, g = cv.getContext('2d'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches; const born = performance.now(); let t = 0, last = 0, win = -1, tm = 0, W = 0, H = 0, S = 0, ps = [], stop = false;
  const men = list.map((c, i) => ({ ...c, i, s: pic(`assets/cook/s_${c.id}.webp${o.aq}`), k: pic(`assets/cook/k_${c.id}.webp${o.aq}`), side: i < list.length / 2 ? -1 : 1, tap: -9, was: '', n: 0 })), dish = pic(o.dish && o.img('r:' + o.dish)), veg = ['i:to', 'i:le', 'i:on'].map(k => pic(o.img(k)));
  const puff = (x, y, col, q = {}) => { if (ps.length < 90) ps.push({ x, y, vx: q.vx || 0, vy: q.vy || 0, g: q.g || 0, s: q.s || 0.05, T: q.T || 0.5, l: q.T || 0.5, col, k: q.k || 0, r: Math.random() * 6 }); }, R = (a, b) => a + Math.random() * (b - a);
  const dust = (m, x) => { for (let k = 0; k < 7; k++) puff(x + R(-0.16, 0.16), 0.02, '#e2c79c', { vx: R(-0.7, 0.7), vy: R(0.05, 0.35), s: R(0.03, 0.06), T: R(0.3, 0.55) }); };
  /* 跳起來(u 秒):先蹲、騰空轉一圈、落地壓一下再彈回來 */
  function jump(m, p, u, h, spin) {
    if (u < 0.2) { const q = Math.sin(u / 0.2 * PI / 2); p.sy = 1 - 0.17 * q; p.sx = 1 + 0.13 * q; return; }
    if (u < 0.82) { const q = (u - 0.2) / 0.62; p.y = h * 4 * q * (1 - q); p.sy = 1.05 + 0.07 * Math.cos(q * PI * 2); p.sx = 2 - p.sy; const a = spin ? Math.floor(ease(clamp(q * 1.15, 0, 1)) * 4 * spin + 0.5) % 4 : 0; [p.r, p.f] = TURN[a]; p.c = 3; if (a === 2) p.c = 0; return; }
    const q = u - 0.82; once(m, 'land' + Math.floor(t * 1.2), () => { dust(m, m.x); if (win === 3) for (let k = 0; k < 6; k++) puff(m.x + R(-0.2, 0.2), R(0.5, 0.9), ['#ffd23f', '#ff8a5c', '#7ed0ff'][k % 3], { vx: R(-0.9, 0.9), vy: R(0.7, 1.7), g: 2.6, s: R(0.045, 0.075), T: 0.9, k: 1 }); });
    const d = Math.exp(-q * 9) * Math.cos(q * 24); p.sy = 1 - 0.2 * d; p.sx = 1 + 0.15 * d; p.c = 3;
  }
  const once = (m, k, f) => { if (m.was !== k && t - m.n > 0.3) { m.was = k; m.n = t; f(); } };
  const step = (m, p, u, amp) => { const b = u / 0.42, k = Math.floor(b), q = b - k, d = k % 2 ? 1 : -1; p.c = q < 0.75 ? (d > 0 ? 1 : 2) : 0; p.y = 0.05 * Math.sin(q * PI); p.x += -d * amp * Math.cos(q * PI); p.rot = d * 0.07 * Math.sin(q * PI); p.sy = 1 - 0.05 * Math.cos(q * PI * 2); p.sx = 2 - p.sy; };
  const hold = (im, x, y, s, rot = 0) => ({ im, x, y, s, rot });
  const ACTS = {
    chopped(m, p, u) { const k = Math.floor(u * 11), c = k % 4; p.k = 1; p.r = u < ACT / 2 ? 0 : 1; p.f = m.side < 0 ? 1 : -1; p.c = c; p.sy = c === 2 ? 0.965 : 1; p.sx = 2 - p.sy; p.rot = c === 2 ? 0.025 * p.f : 0; if (c === 2) { if (m.was !== 'c' + k) { m.was = 'c' + k; for (let j = 0; j < 4; j++) puff(m.x + (p.r ? 0.22 * p.f : 0.05) + R(-0.08, 0.08), 0.42, ['#8ed24f', '#ff6a4a', '#ffb03c'][j % 3], { vx: R(-0.8, 0.8), vy: R(0.6, 1.5), g: 4, s: R(0.022, 0.04), T: 0.6, k: 2 }); } } },
    serve(m, p, u) { const q = (u % 1.15) / 1.15, up = q > 0.25 ? Math.sin((q - 0.25) / 0.75 * PI) : 0; p.c = 3; p.sy = 1 - 0.08 * Math.sin(clamp(q / 0.25, 0, 1) * PI) + 0.02 * up; p.sx = 2 - p.sy; p.rot = 0.04 * Math.sin(u * 5); p.it = [hold(dish, 0, 0.39 + up * 0.76, 0.32, up * 0.25 * Math.sin(q * 9))]; if (Math.random() < 0.12) puff(m.x + R(-0.08, 0.08), 0.7 + up * 0.62, '#ffffff', { vy: 0.4, s: 0.035, T: 0.6 }); },
    crate(m, p, u) { p.c = 3; p.sy = 1 - 0.03 * Math.abs(Math.sin(u * 8)); p.sx = 2 - p.sy; p.rot = 0.05 * Math.sin(u * 5.4); p.it = veg.map((im, k) => { const q = (u / 1.05 + k / 3) % 1; return hold(im, 0.25 * Math.cos(q * PI), 0.46 + 0.78 * Math.sin(q * PI), 0.2, q * 7); }); },
    dash(m, p, u) { const q = u / ACT * 2 * PI, v = Math.cos(q); p.r = 1; p.f = v > 0 ? 1 : -1; p.c = [1, 0, 2, 0][Math.floor(u * 15) % 4]; p.x += m.w * 0.42 * Math.sin(q); p.y = 0.035 * Math.abs(Math.sin(u * 23)); p.rot = 0.16 * v; if (Math.random() < 0.4) puff(m.x - p.f * 0.18, R(0.02, 0.08), '#e2c79c', { vx: -p.f * 0.7, vy: 0.15, s: R(0.03, 0.05), T: 0.4 }); },
    washed(m, p, u) { step(m, p, u, 0.03); p.c = 3; if (Math.random() < 0.2) puff(m.x + (Math.random() < 0.5 ? -1 : 1) * R(0.17, 0.32), R(0.3, 0.55), '#bfe9ff', { vx: R(-0.15, 0.15), vy: R(0.35, 0.7), s: R(0.03, 0.065), T: 1.1, k: 3 }); },
    out(m, p, u) { p.r = 1; p.f = Math.floor(u / (ACT / 2)) % 2 ? -m.side : m.side; p.c = 3; p.rot = -0.05 * p.f + 0.02 * Math.sin(u * 40); if (Math.random() < 0.6) puff(m.x + p.f * 0.3, 0.5, '#ffffff', { vx: p.f * R(0.9, 1.7), vy: R(-0.2, 0.4), s: R(0.04, 0.08), T: 0.5 }); },
    shoo(m, p, u) { const q = (u % 0.76) / 0.76; p.r = 1; p.f = -m.side; p.c = q < 0.5 ? 3 : 0; p.x += p.f * 0.09 * Math.sin(q * PI); p.y = 0.06 * Math.sin(q * PI); p.rot = p.f * 0.12 * Math.sin(q * PI); },
    fall(m, p, u) { const q = u < 0.3 ? 0 : u < 0.62 ? (u - 0.3) / 0.32 : u < 1.35 ? 1 : u < 1.6 ? 1 - (u - 1.35) / 0.25 : 0; const f = -m.side; if (u < 0.3) { p.r = 1; p.f = f; p.c = 1; p.rot = 0.12 * Math.sin(u * 30); } else if (u < 1.6) { p.r = u < 1.35 ? 1 : 0; p.f = f; p.c = 3; p.rot = f * q * q * PI * 0.48; p.y = 0.16 * q + (u < 0.62 ? 0.25 * Math.sin(q * PI) : 0) ; p.x -= f * 0.3 * q; if (u > 0.62) once(m, 'f', () => dust(m, m.x)); if (u > 0.62 && u < 1.3) p.star = u, p.sf = f; } else jump(m, p, (u - 1.6) + 0.2, 0.12, 0); },
    wave(m, p, u) { const k = Math.floor(u / 0.29) % 2; p.c = k ? 3 : 0; p.rot = 0.09 * Math.sin(u * 5.4); p.y = 0.05 * Math.abs(Math.sin(u * 10.8)); p.sy = 1 - 0.04 * Math.cos(u * 21.6); p.sx = 2 - p.sy; },
  }; ACTS.plate = ACTS.cook = ACTS.serve; ACTS.throw = ACTS.crate;
  function pose(m) {
    const p = { r: 0, c: 0, f: 1, x: m.hx, y: 0, rot: 0, sx: 1, sy: 1 }, d = m.i * 0.13, u = t - d; if (calm) { p.c = win ? 3 : 0; return p; }
    if (u < 0.75) { const q = clamp(u / 0.75, 0, 1), e = 1 - (1 - q) ** 1.6; p.x = m.side < 0 ? -0.4 + (m.hx + 0.4) * e : W / S + 0.4 + (m.hx - W / S - 0.4) * e; p.r = 1; p.f = -m.side; p.c = [1, 0, 2, 0][Math.floor(Math.max(0, u) * 14) % 4]; p.y = 0.035 * Math.abs(Math.sin(u * 22)); p.rot = -m.side * 0.13 * (1 - q); if (q > 0.1 && Math.random() < 0.3) puff(p.x, 0.03, '#e2c79c', { vx: m.side * 0.4, vy: 0.15, s: 0.04, T: 0.35 }); return p; }
    if (u < 1.05) { const q = (u - 0.75) / 0.3; p.r = q < 0.4 ? 1 : 0; p.f = q < 0.4 ? -m.side : 1; p.rot = m.side * 0.14 * Math.sin(q * PI) ; p.sy = 1 - 0.08 * Math.sin(q * PI); once(m, 'in', () => dust(m, m.hx)); return p; }
    if (t - m.tap < JUMP) { jump(m, p, t - m.tap, 0.32, 1); return p; }
    if (win < 0) { p.sy = 1 - 0.025 * Math.cos(u * 9); p.sx = 2 - p.sy; p.rot = 0.03 * Math.sin(u * 4.5); return p; }
    if (!win) { const q = Math.sin(t * 2.6 + m.i); p.sy = 0.955 + 0.022 * q; p.sx = 1.03 - 0.015 * q; p.rot = 0.045 * Math.sin(t * 1.1 + m.i * 2); const k = (t + m.i * 1.3) % 5.2; if (k > 3.6) { p.r = 1; p.f = m.i % 2 ? -1 : 1; p.rot += 0.05 * p.f; } if (Math.random() < 0.035) puff(p.x + (Math.random() < 0.5 ? -0.17 : 0.17), 0.86, '#7cc8ff', { vx: R(-0.15, 0.15), vy: 0.15, g: 1.6, s: 0.032, T: 0.7, k: 4 }); return p; }
    const L = JUMP + ACT + DANCE, v = (t - tm - m.i * (win === 3 ? 0 : 0.16)); if (v < 0) return p; const w = v % L;
    if (w < JUMP) jump(m, p, w, win > 1 ? 0.36 : 0.2, win > 1 ? 1 : 0); else if (w < JUMP + ACT) (ACTS[m.act] || ACTS.wave)(m, p, w - JUMP); else step(m, p, w - JUMP - ACT, 0.05); return p;
  }
  function draw(now) {
    if (stop) return; if (!cv.isConnected && t > 0.2) return void (stop = true); requestAnimationFrame(draw); const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; if (!t && now - born < 1500 && !men.every(m => ok(m.s))) return; t += dt; const cw = cv.clientWidth, ch = cv.clientHeight; if (!cw || !ch) return;
    const dp = Math.min(2.5, devicePixelRatio || 1); if (cv.width !== Math.round(cw * dp) || cv.height !== Math.round(ch * dp)) { cv.width = Math.round(cw * dp); cv.height = Math.round(ch * dp); }
    W = cw; H = ch; S = Math.min(H * 0.7, W / men.length * 1.75); men.forEach(m => { m.w = W / men.length / S; m.hx = (m.i + 0.5) * m.w; }); g.setTransform(dp, 0, 0, dp, 0, 0); g.clearRect(0, 0, W, H); const G = H - 7, P = men.map(m => { const p = pose(m); m.x = p.x; return p; });
    for (const p of P) { const q = 1 / (1 + p.y * 2.2); g.fillStyle = `rgba(90,50,20,${0.24 * q})`; g.beginPath(); g.ellipse(p.x * S, G, S * 0.17 * q, S * 0.034 * q, 0, 0, 7); g.fill(); }
    men.forEach((m, i) => { const p = P[i], im = p.k && ok(m.k) ? m.k : m.s, fw = im === m.k ? KW : FW; if (p.k && im !== m.k) p.c = 3; if (!ok(im)) return; const h = S * FH / 360, w = h * fw / FH; g.save(); g.translate(p.x * S, G - p.y * S); g.rotate(p.rot); g.scale(p.sx * p.f, p.sy); g.drawImage(im, p.c * fw, p.r * FH, fw, FH, -w / 2, -h + FOOT / FH * h, w, h); g.restore();
      for (const q of p.it || []) if (ok(q.im)) { g.save(); g.translate((p.x + q.x) * S, G - (p.y + q.y) * S); g.rotate(q.rot); const z = q.s * S; g.drawImage(q.im, -z / 2, -z / 2, z, z); g.restore(); }
      if (p.star) for (let k = 0; k < 3; k++) { const a = p.star * 7 + k * 2.1; star((p.x + p.sf * 0.72 + 0.16 * Math.cos(a)) * S, G - (0.42 + 0.05 * Math.sin(a)) * S, S * 0.045, '#ffd23f'); } });
    ps = ps.filter(q => (q.l -= dt) > 0); for (const q of ps) { q.vy -= q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; const u = q.l / q.T, x = q.x * S, y = G - Math.max(0, q.y) * S, s = q.s * S; g.globalAlpha = Math.min(1, u * 2); if (!q.k && q.col !== '#ffffff') g.globalAlpha *= 0.55; g.fillStyle = q.col; if (q.k === 1) star(x, y, s, q.col, q.r + u * 5); else if (q.k === 2) { g.save(); g.translate(x, y); g.rotate(q.r + u * 8); g.fillRect(-s / 2, -s / 2, s, s * 0.8); g.restore(); } else { g.beginPath(); g.arc(x, y, q.k ? s : s * (1.5 - u * 0.5), 0, 7); if (q.k === 3) { g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.globalAlpha *= 0.75; g.fill(); g.stroke(); } else g.fill(); } } g.globalAlpha = 1;
  }
  const SC = new Map(); function starPic(col) { // 先畫好一張有亮面、暗面、反光的星星,每個顏色一張
    if (SC.has(col)) return SC.get(col); const c = document.createElement('canvas'); c.width = c.height = 96; const h = c.getContext('2d'), v = (k, R) => { const q = -PI / 2 + k * PI / 5, z = (k % 2 ? 0.52 : 1) * R; return [Math.cos(q) * z, Math.sin(q) * z]; }; h.translate(48, 48); h.lineJoin = 'round'; const path = R => { h.beginPath(); for (let k = 0; k < 10; k++) h.lineTo(...v(k, R)); h.closePath(); };
    path(36); h.strokeStyle = h.fillStyle = col; h.lineWidth = 12; h.stroke(); h.strokeStyle = 'rgba(110,50,10,.35)'; h.lineWidth = 12; h.stroke(); h.strokeStyle = col; h.lineWidth = 8; h.stroke(); h.fill();
    for (let k = 0; k < 10; k++) { const L = Math.cos(-PI / 2 + (k + 0.5) * PI / 5 + (k % 2 ? -0.5 : 0.5) + 2.2); h.fillStyle = L > 0 ? `rgba(255,255,255,${L * 0.5})` : `rgba(120,50,10,${-L * 0.24})`; h.beginPath(); h.moveTo(0, 0); h.lineTo(...v(k, 38)); h.lineTo(...v(k + 1, 38)); h.closePath(); h.fill(); } h.fillStyle = 'rgba(255,255,255,.85)'; h.beginPath(); h.ellipse(-7, -17, 8, 3, -1.1, 0, 7); h.fill(); SC.set(col, c); return c; }
  function star(x, y, r, col, a = 0) { const q = r * 1.25; g.save(); g.translate(x, y); g.rotate(a); g.drawImage(starPic(col), -q, -q, q * 2, q * 2); g.restore(); }
  cv.onpointerdown = e => { const b = cv.getBoundingClientRect(), i = clamp(Math.floor((e.clientX - b.left) / b.width * men.length), 0, men.length - 1), m = men[i]; if (t > 1.6 && t - m.tap > JUMP) { m.tap = t; o.tap && o.tap(); } }; // 點一下,那個人就跳起來轉一圈
  requestAnimationFrame(draw);
  return { el, go(n) { win = n; tm = Math.max(t, 1.05); el.querySelectorAll('em').forEach((e, i) => { e.textContent = n ? list[i].sub || '' : ''; }); }, end() { stop = true; }, get S() { return { t, win, men, pose }; }, skip(v) { t = v; } };
}
