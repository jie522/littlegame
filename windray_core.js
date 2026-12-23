/* =========================================================
   風鰩:浮島之歌 —— 世界生成、飛行物理、任務規則(純邏輯,不碰畫面)
   windray.js 負責 3D 畫面;tools/wr_sim.js 用自動駕駛試飛,檢查每個區域飛不飛得完
   座標:公尺,Y 朝上;yaw = 0 朝 -Z,往右轉是正的;pitch 往上是正的
   ========================================================= */
export const REGIONS = [
  { id: 'dawn', n: '晨曦群島', d: '微風、綠草、金色的早晨', seed: 4127, time: 115, bonus: 22, need: [12, 14, 16, 18, 20], storms: 0, fill: 18, star: [45, 85] },
  { id: 'coral', n: '珊瑚霞谷', d: '島群密集,小心雷雲', seed: 9041, time: 105, bonus: 21, need: [14, 16, 18, 20, 22], storms: 6, fill: 24, star: [35, 72] },
  { id: 'aurora', n: '極光雪嶺', d: '最高、最遠,夜色將盡', seed: 2718, time: 120, bonus: 23, need: [16, 18, 20, 22, 24], storms: 9, fill: 26, star: [30, 68] },
];
export const SEA = -110, LIMIT = 780, CEIL = 330;

export function rng(a) { return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const h2 = (x, y, s) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177); n = Math.imul(n ^ (n >>> 13), 1103515245); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
export function noise(x, y, s) { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (h2(i, j, s) * (1 - a) + h2(i + 1, j, s) * a) * (1 - b) + (h2(i, j + 1, s) * (1 - a) + h2(i + 1, j + 1, s) * a) * b; }
export function fbm(x, y, s, o = 4) { let v = 0, a = 0.5, t = 0; for (let i = 0; i < o; i++) { v += noise(x, y, s + i * 17) * a; t += a; a *= 0.5; x = x * 2.03 + 7.1; y = y * 2.03 + 3.7; } return v / t; }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k, smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------- 浮島的形狀:畫面的網格和碰撞用同一組公式 ----------
export const edgeOf = (I, a) => I.R * (0.78 + 0.34 * fbm(Math.cos(a) * 1.4 + 5, Math.sin(a) * 1.4 + 5, I.s, 3));
export function topOf(I, dx, dz, u) { // u:離中心多遠(0 中心、1 邊緣)
  const hill = Math.pow(fbm(dx * I.f + 9, dz * I.f + 9, I.s + 50, 4), 1.6) * I.h * 1.9, core = I.bell ? smooth(0.22, 0.6, u) : 1;
  return I.y + hill * core * (1 - u * u * u) + 1.6 * (1 - u * u);
}
export function botOf(I, dx, dz, u) { return I.y - 1.2 - I.dep * Math.pow(Math.max(0, 1 - Math.pow(u, 1.5)), 0.85) * (0.55 + 0.9 * fbm(dx * 0.05 + 3, dz * 0.05 + 3, I.s + 90, 4)); }

export function makeWorld(ri) {
  const R = REGIONS[ri], r = rng(R.seed), isl = [];
  const add = o => { const I = Object.assign({ s: Math.floor(r() * 9000), f: 0.022 + r() * 0.016, dep: o.R * (0.9 + r() * 0.7) }, o); isl.push(I); return I; };
  add({ x: 0, z: 0, y: 30, R: 50, h: 9, hub: true });
  const a0 = r() * 6.28, bells = [];
  for (let k = 0; k < 5; k++) { const a = a0 + k * 2.15 + (r() - 0.5) * 0.4, d = 230 + k * (52 + ri * 9) + r() * 30; bells.push(add({ x: Math.cos(a) * d, z: Math.sin(a) * d, y: 14 + r() * (90 + ri * 34), R: 46 + r() * 12, h: 13 + ri * 5, bell: true, k })); }
  for (let t = 0, n = 0; t < 900 && n < R.fill; t++) {
    const a = r() * 6.28, d = 95 + Math.sqrt(r()) * 470, o = { x: Math.cos(a) * d, z: Math.sin(a) * d, y: -14 + r() * (150 + ri * 40), R: 15 + Math.pow(r(), 1.6) * 34, h: 5 + r() * (14 + ri * 10) };
    if (isl.every(I => Math.hypot(I.x - o.x, I.z - o.z) > (I.R + o.R) * 1.12 + 20)) { add(o); n++; }
  }
  const W = { ri, R, isl, bells, seeds: [], rings: [], drafts: [], storms: [] };
  W.at = (x, z) => { for (const I of isl) { const dx = x - I.x, dz = z - I.z, d = Math.hypot(dx, dz); if (d > I.R * 1.13) continue; const u = d / edgeOf(I, Math.atan2(dz, dx)); if (u < 1) return { I, u, dx, dz, d, top: topOf(I, dx, dz, u), bot: botOf(I, dx, dz, u) }; } return null; };
  bells.forEach(I => { I.gy = topOf(I, 0, 0, 0) + 12; }); // 風鈴塔拱門的中心高度
  const seed = (x, y, z) => { const g = W.at(x, z); if (g && y < g.top + 5 && y > g.bot - 5) y = g.top + 5; W.seeds.push({ x, y, z, got: false }); };
  // 光種:一路從出發的島牽到每座風鈴塔
  let A = isl[0], ay = topOf(A, 0, 0, 0) + 18;
  bells.forEach(B => {
    const mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2, dx = B.x - A.x, dz = B.z - A.z, L = Math.hypot(dx, dz), side = (r() < 0.5 ? -1 : 1) * Math.min(80, L * 0.22), cx = mx - dz / L * side, cz = mz + dx / L * side, cy = Math.max(ay, B.gy) + 14 + r() * 18, n = 17;
    const P = t => { const q = 1 - t; return [q * q * A.x + 2 * q * t * cx + t * t * B.x, q * q * ay + 2 * q * t * cy + t * t * B.gy, q * q * A.z + 2 * q * t * cz + t * t * B.z]; };
    for (let i = 0; i < n; i++) seed(...P(0.14 + 0.72 * i / (n - 1)));
    for (const t of [0.3, 0.72]) { let [x, y, z] = P(t); const q = P(t + 0.02), g = W.at(x, z); if (g && y < g.top + 14) y = g.top + 14; W.rings.push({ x, y, z, yaw: Math.atan2(q[0] - x, -(q[2] - z)), cd: 0 }); }
    A = B; ay = B.gy + 6;
  });
  // 貼地光種:沿著草地低飛才吃得到
  isl.filter(I => !I.bell && !I.hub && I.R > 20).slice(0, 10).forEach(I => { const a = r() * 6.28; for (let i = 0; i < 8; i++) { const s = (i - 3.5) * I.R * 0.17, g = W.at(I.x + Math.cos(a) * s, I.z + Math.sin(a) * s); if (g) W.seeds.push({ x: I.x + Math.cos(a) * s, y: g.top + 3.6, z: I.z + Math.sin(a) * s, got: false, low: true }); } });
  // 上升氣流:繞著它會有一串往上的光種
  for (let t = 0; t < 400 && W.drafts.length < 8; t++) { const a = r() * 6.28, d = 110 + r() * 400, x = Math.cos(a) * d, z = Math.sin(a) * d; if (isl.some(I => Math.hypot(I.x - x, I.z - z) < I.R * 1.15 + 16) || W.drafts.some(q => Math.hypot(q.x - x, q.z - z) < 130)) continue; W.drafts.push({ x, z, r: 17 }); if (W.drafts.length % 2) for (let i = 0; i < 9; i++) W.seeds.push({ x: x + Math.cos(i * 0.7) * 10, y: 20 + i * 13, z: z + Math.sin(i * 0.7) * 10, got: false }); }
  for (let i = 0; i < R.storms; i++) W.storms.push({ a: r() * 6.28, d: 170 + r() * 330, y: 40 + r() * 130, w: (r() < 0.5 ? -1 : 1) * (0.03 + r() * 0.03), r: 24, x: 0, z: 0, zap: r() * 3 });
  return W;
}

export function makeFlight(ri, free) {
  const W = makeWorld(ri), R = W.R, b0 = W.bells[0];
  const S = { W, free, t: 0, left: R.time, x: 0, y: W.isl[0].y + 34, z: 0, yaw: Math.atan2(b0.x, -b0.z), pitch: 0, roll: 0, v: 30, wx: 0, wy: 0, wz: 0, sx: 0, sy: 0, en: 1, boost: false, seeds: 0, total: 0, lit: 0, combo: 0, ct: 0, skim: 0, safe: 0, near: 99, over: null, end: 0, best: 0, ev: [], hint: 0 };
  S.need = () => (S.lit < 5 ? R.need[S.lit] : 0);
  S.gate = I => ({ x: I.x, y: I.gy, z: I.z });
  S.target = () => { // 指引:光種夠了指向最近的風鈴塔,不夠就指向最近、最順路的光種
    if (S.lit >= 5) return null;
    const fx = Math.sin(S.yaw), fz = -Math.cos(S.yaw), cost = (x, y, z) => { const dx = x - S.x, dy = y - S.y, dz = z - S.z, d = Math.hypot(dx, dy, dz) || 1; return d * (1.35 - 0.35 * (dx * fx + dz * fz) / d) + Math.abs(dy) * 0.7; };
    let best = null, bc = 1e9; const full = S.seeds >= S.need();
    if (full) W.bells.forEach(I => { if (I.lit) return; const c = cost(I.x, I.gy, I.z); if (c < bc) { bc = c; best = { x: I.x, y: I.gy, z: I.z, bell: true }; } });
    else W.seeds.forEach(s => { if (s.got) return; const c = cost(s.x, s.y, s.z); if (c < bc) { bc = c; best = { x: s.x, y: s.y, z: s.z }; } });
    return best;
  };
  const lose = n => { const k = Math.min(S.seeds, n); S.seeds -= k; return k; };

  S.step = (dt, inp) => {
    if (S.over) { S.end += dt; inp = { x: 0, y: 0.05, boost: false }; }
    S.t += dt; S.safe -= dt; S.hint -= dt;
    if (!free && !S.over) { S.left -= dt; if (S.left <= 0) { S.left = 0; S.over = 'dusk'; S.ev.push({ e: 'dusk' }); } }
    S.sx += (clamp(inp.x, -1, 1) - S.sx) * Math.min(1, dt * 7); S.sy += (clamp(inp.y, -1, 1) - S.sy) * Math.min(1, dt * 7);
    S.yaw += S.sx * (2 - 0.0105 * S.v) * dt;
    S.roll += (S.sx * 0.95 - S.roll) * Math.min(1, dt * 4.5);
    const stall = smooth(20, 13, S.v), want = lerp(S.sy * 0.95 - 0.02, -0.35, stall);
    S.pitch += (want - S.pitch) * Math.min(1, dt * 2.9);
    // 能量:往下衝變快、往上爬變慢;衝刺消耗風能
    S.boost = !!inp.boost && S.en > 0.02 && !S.over;
    let a = -12.5 * Math.sin(S.pitch) - (S.v > 34 ? (S.v - 34) * 0.3 : (S.v - 34) * 0.62);
    if (S.boost) { a += 26; S.en = Math.max(0, S.en - 0.3 * dt); } else S.en = Math.min(1, S.en + 0.045 * dt);
    S.v = clamp(S.v + a * dt, 11, 92);
    const cp = Math.cos(S.pitch);
    S.wx *= Math.exp(-1.6 * dt); S.wy *= Math.exp(-1.1 * dt); S.wz *= Math.exp(-1.6 * dt);
    S.x += (Math.sin(S.yaw) * cp * S.v + S.wx) * dt; S.y += (Math.sin(S.pitch) * S.v + S.wy) * dt; S.z += (-Math.cos(S.yaw) * cp * S.v + S.wz) * dt;
    // 上升氣流
    S.draft = 0;
    for (const d of W.drafts) { const q = Math.hypot(S.x - d.x, S.z - d.z); if (q < d.r && S.y < 235) { S.draft = 1 - q / d.r * 0.5; S.wy += 40 * S.draft * dt; S.en = Math.min(1, S.en + 0.1 * dt); } }
    // 邊界:雲海把你托起來、太高會被壓下來、太遠會被風推回去
    if (S.y < SEA + 14) { S.wy += 60 * dt * (1 + (SEA + 14 - S.y) * 0.2); S.v = Math.max(18, S.v - 10 * dt); if (S.hint < 0) { S.hint = 3; S.ev.push({ e: 'sea' }); } S.y = Math.max(S.y, SEA + 3); }
    if (S.y > CEIL) S.wy -= 30 * dt;
    const far = Math.hypot(S.x, S.z); if (far > LIMIT) { const k = (far - LIMIT) * 0.9 * dt; S.wx -= S.x / far * k * 6; S.wz -= S.z / far * k * 6; if (S.hint < 0) { S.hint = 4; S.ev.push({ e: 'far' }); } }
    // 浮島:貼地低飛蓄能、撞到側面會彈開
    const g = W.at(S.x, S.z); S.near = 99;
    if (g) {
      const over = S.y - g.top;
      if (over >= -5.5 && over < 9) {
        if (over < 2.4) { S.y += (g.top + 2.4 - S.y) * Math.min(1, dt * 14); S.pitch = Math.max(S.pitch, 0.03); if (over < -1.5) S.v = Math.max(20, S.v - 14 * dt); }
        S.near = Math.max(0, S.y - g.top);
        if (S.near < 7.5) { S.skim += dt; S.en = Math.min(1, S.en + 0.34 * dt); S.v = Math.min(92, S.v + 3 * dt); } else S.skim = 0;
      } else if (over < 0 && S.y > g.bot - 2.5) {
        S.skim = 0;
        if (S.y < g.bot + 5) { S.y = g.bot - 2.6; S.pitch = Math.min(S.pitch, -0.12); S.wy = Math.min(S.wy, -6); }
        else {
          const nx = g.dx / (g.d || 1), nz = g.dz / (g.d || 1), e = edgeOf(g.I, Math.atan2(g.dz, g.dx)) + 2.5, vx = Math.sin(S.yaw), vz = -Math.cos(S.yaw), k = vx * nx + vz * nz;
          S.x = g.I.x + nx * e; S.z = g.I.z + nz * e;
          if (k < 0) { let ox = vx - 1.6 * k * nx, oz = vz - 1.6 * k * nz; S.yaw = Math.atan2(ox, -oz); }
          S.wx += nx * 16; S.wz += nz * 16; S.wy += 7;
          if (S.safe < 0) { S.safe = 1.2; S.v *= 0.55; S.combo = 0; S.ev.push({ e: 'hit', n: lose(4) }); }
        }
      } else S.skim = 0;
    } else S.skim = 0;
    // 光種(有一點磁力)、風環、雷雲、風鈴塔
    S.ct -= dt; if (S.ct <= 0) S.combo = 0;
    for (let i = 0; i < W.seeds.length; i++) {
      const s = W.seeds[i]; if (s.got) continue;
      const dx = S.x - s.x, dy = S.y - s.y, dz = S.z - s.z, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < 260 && !S.over) { const k = Math.min(1, dt * 7); s.x += dx * k; s.y += dy * k; s.z += dz * k; if (d2 < 26) { s.got = true; S.seeds++; S.total++; S.combo++; S.ct = 2.4; S.best = Math.max(S.best, S.combo); S.en = Math.min(1, S.en + 0.03); S.ev.push({ e: 'seed', i, c: S.combo, x: s.x, y: s.y, z: s.z, full: S.seeds === S.need() }); } }
    }
    for (const q of W.rings) { q.cd -= dt; if (q.cd < 0 && Math.hypot(S.x - q.x, S.y - q.y, S.z - q.z) < 10.5) { q.cd = 5; S.v = Math.min(92, Math.max(S.v + 20, 58)); S.en = Math.min(1, S.en + 0.35); S.ev.push({ e: 'ring', x: q.x, y: q.y, z: q.z }); } }
    for (const q of W.storms) { q.a += q.w * dt; q.x = Math.cos(q.a) * q.d; q.z = Math.sin(q.a) * q.d; q.zap -= dt; if (Math.hypot(S.x - q.x, (S.y - q.y) * 1.3, S.z - q.z) < q.r && S.safe < 0 && !S.over) { S.safe = 2.2; q.flash = 1; S.v *= 0.6; S.wy -= 12; S.combo = 0; S.ev.push({ e: 'zap', n: lose(6) }); } }
    if (!S.over) for (const I of W.bells) {
      if (I.lit || Math.hypot(S.x - I.x, S.y - I.gy, S.z - I.z) > 12.5) continue;
      if (S.seeds >= S.need()) { S.seeds -= S.need(); I.lit = true; S.lit++; S.en = 1; S.v = Math.max(S.v, 56); if (!free) S.left += R.bonus; S.ev.push({ e: 'bell', I, k: S.lit }); if (S.lit === 5) { S.over = 'win'; S.stars = free ? 0 : 1 + (S.left >= R.star[0]) + (S.left >= R.star[1]); S.ev.push({ e: 'win' }); } } else if (S.hint < 0) { S.hint = 2.5; S.ev.push({ e: 'need', n: S.need() - S.seeds }); }
    }
  };
  return S;
}
