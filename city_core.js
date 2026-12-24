/* =========================================================
   中城夜行 —— 地圖、開車物理、車流、路人、警車、任務(純邏輯,不碰畫面;city.js 負責 3D)
   地圖 assets/tc_map.json 由 tools/tc_map.py 從 OpenStreetMap 編出來(© OpenStreetMap contributors, ODbL)
   座標:公尺,x 往東、z 往南;yaw = 0 朝北,往右轉是正的;靠右行駛
   ========================================================= */
export const VEH = { // m 最高速(公尺/秒)a 加速 g 抓地 L 長 W 寬 wb 軸距
  scooter: { n: '小綿羊', m: 21, a: 8, g: 7.5, L: 1.8, W: 0.7, wb: 1.5, st: 0.62, bike: true, price: 0 },
  hatch: { n: '小掀背', m: 27, a: 7.5, g: 6, L: 3.9, W: 1.75, wb: 2.5, st: 0.56, price: 2500 },
  van: { n: '貨卡麵包車', m: 23, a: 6, g: 5, L: 4.6, W: 1.85, wb: 2.9, st: 0.52, price: 4000 },
  sedan: { n: '四門轎車', m: 30, a: 8.5, g: 6, L: 4.6, W: 1.85, wb: 2.8, st: 0.54, price: 6500 },
  sport: { n: '疾風跑車', m: 41, a: 13, g: 6.4, L: 4.4, W: 1.95, wb: 2.6, st: 0.56, price: 16000 },
  taxi: { n: '計程車', m: 30, a: 8, g: 6, L: 4.6, W: 1.85, wb: 2.8, st: 0.54, price: 8000 },
  bike: { n: '腳踏車', m: 11.5, a: 5, g: 8, L: 1.7, W: 0.6, wb: 1.05, st: 0.6, bike: true, price: 0 },
  heli: { n: '直升機', m: 36, a: 14, g: 3, L: 5, W: 2.4, wb: 3, st: 0.5, fly: true, price: 20000 },
  bus: { n: '公車', m: 17, a: 4, g: 5, L: 10.5, W: 2.5, wb: 5.6, st: 0.5, price: 12000 },
  police: { n: '巡邏車', m: 33, a: 10, g: 6.6, L: 4.6, W: 1.85, wb: 2.8, st: 0.56 },
};
export function rng(a) { return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), hyp = Math.hypot;

export function parseMap(J) {
  const M = { hx: J.hx, hz: J.hz, names: J.names, src: J.src, X: [], Z: [], roads: J.roads, edges: [], out: [], sig: [] };
  for (let i = 0; i < J.nodes.length; i += 2) { M.X.push(J.nodes[i] / 10); M.Z.push(J.nodes[i + 1] / 10); M.out.push([]); }
  const pts = a => { const o = []; for (let i = 0; i < a.length; i += 2) o.push([a[i] / 10, a[i + 1] / 10]); return o; };
  M.b = J.b.map(b => ({ p: pts(b.p), h: b.h, k: b.k, r: b.r })); M.g = J.g.map(g => ({ p: pts(g.p), k: g.k })); M.w = J.w.map(pts);
  // 兩座地標:歌劇院、市政府(外觀在 city.js 另外畫)
  for (const [x, z, k, h] of [[-252, -48, 5, 31], [390, 86, 6, 48]]) { let o = null; M.b.forEach(b => { if (!b.r) return; const cx = b.p.reduce((q, v) => q + v[0], 0) / b.p.length, cz = b.p.reduce((q, v) => q + v[1], 0) / b.p.length, d = hyp(cx - x, cz - z); if (!o || d < o[0]) o = [d, b]; }); if (o[0] < 30) Object.assign(o[1], { k, h }); }
  J.roads.forEach((r, ri) => { for (let i = 1; i < r.n.length; i++) for (const [a, b] of r.o ? [[r.n[i - 1], r.n[i]]] : [[r.n[i - 1], r.n[i]], [r.n[i], r.n[i - 1]]]) { const dx = M.X[b] - M.X[a], dz = M.Z[b] - M.Z[a], len = hyp(dx, dz); if (len < 0.3) continue; const e = { i: M.edges.length, a, b, len, dx: dx / len, dz: dz / len, r, ri, sg: -1 }; M.edges.push(e); M.out[a].push(e); } });
  M.any = M.out.map(a => a.slice()); M.edges.forEach(e => { if (e.r.o) M.any[e.b].push({ b: e.a, len: e.len * 1.5, r: e.r }); }); // 警車、走路可以逆向
  // 空間索引:房子(碰撞)、路(導航、判斷在哪條路上)
  const C = 24, key = (x, z) => Math.floor(x / C) * 4096 + Math.floor(z / C), bg = new Map(), eg = new Map(), put = (g, k, v) => { const a = g.get(k); a ? a.push(v) : g.set(k, [v]); };
  M.b.forEach((b, i) => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; b.p.forEach(([x, z]) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }); Object.assign(b, { x0, x1, z0, z1 }); for (let x = Math.floor((x0 - 3) / C); x <= Math.floor((x1 + 3) / C); x++) for (let z = Math.floor((z0 - 3) / C); z <= Math.floor((z1 + 3) / C); z++) put(bg, x * 4096 + z, i); });
  M.edges.forEach(e => { const n = Math.ceil(e.len / 12), s = new Set(); for (let i = 0; i <= n; i++) s.add(key(M.X[e.a] + e.dx * e.len * i / n, M.Z[e.a] + e.dz * e.len * i / n)); s.forEach(k => put(eg, k, e)); });
  M.near = (x, z, ok) => { let best = null, bd = 1e9; for (let R = 1; R < 9 && !best; R += 2) { const cx = Math.floor(x / C), cz = Math.floor(z / C); for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) { const l = eg.get((cx + i) * 4096 + cz + j); if (l) for (const e of l) { if (ok && !ok(e)) continue; const s = clamp((x - M.X[e.a]) * e.dx + (z - M.Z[e.a]) * e.dz, 0, e.len), d = hyp(M.X[e.a] + e.dx * s - x, M.Z[e.a] + e.dz * s - z); if (d < bd) { bd = d; best = { e, s, d }; } } } } return best; };
  const inP = (p, x, z) => { let k = false; for (let a = 0, c = p.length - 1; a < p.length; c = a++) if ((p[a][1] > z) !== (p[c][1] > z) && x < (p[c][0] - p[a][0]) * (z - p[a][1]) / (p[c][1] - p[a][1]) + p[a][0]) k = !k; return k; };
  M.roof = b => b.h - 0.9; M.at = (x, z) => (bg.get(key(x, z)) || []).map(i => M.b[i]).filter(b => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1 && inP(b.p, x, z));
  M.ramps = []; M.ramp = (x, z) => { let y = 0; for (const q of M.ramps) { const dx = x - q.x, dz = z - q.z; if (Math.abs(dx) + Math.abs(dz) > 9) continue; const f = dx * Math.sin(q.yaw) - dz * Math.cos(q.yaw), l = dx * Math.cos(q.yaw) + dz * Math.sin(q.yaw); if (Math.abs(f) < q.L / 2 && Math.abs(l) < q.W / 2) y = Math.max(y, q.h * (f / q.L + 0.5)); } return y; };
  M.floor = (x, z, y = 0) => { let g = y < 4 ? M.ramp(x, z) : 0; if (y > 2) for (const b of M.at(x, z)) if (M.roof(b) <= y + 0.7) g = Math.max(g, M.roof(b)); return g; };
  M.open = (x, z, R, road = 0) => { for (let d = 0; d < 260; d += 7) for (let a = 0; a < 12; a++) { const u = x + Math.cos(a / 12 * 6.283) * d, v = z + Math.sin(a / 12 * 6.283) * d; if (Math.abs(u) > M.hx - 20 || Math.abs(v) > M.hz - 20 || M.push(u, v, R)) continue; const q = M.near(u, v); if (q && q.d < q.e.r.w / 2 + road) continue; return [u, v]; } return [x, z]; };
  M.push = (x, z, r, y = 0) => { // 圓碰到房子:回傳推出去的位置和法線
    let hit = null;
    for (let it = 0; it < 3; it++) {
      const l = bg.get(key(x, z)); if (!l) break; let any = false;
      for (const i of l) {
        const b = M.b[i]; if (b.h - 0.9 <= y + 0.15) continue; if (x < b.x0 - r || x > b.x1 + r || z < b.z0 - r || z > b.z1 + r) continue;
        let ins = false, bd = 1e9, bx = 0, bz = 0; const p = b.p;
        for (let a = 0, c = p.length - 1; a < p.length; c = a++) { const [x1, z1] = p[c], [x2, z2] = p[a]; if ((z1 > z) !== (z2 > z) && x < (x2 - x1) * (z - z1) / (z2 - z1) + x1) ins = !ins; const ex = x2 - x1, ez = z2 - z1, t = clamp(((x - x1) * ex + (z - z1) * ez) / (ex * ex + ez * ez || 1), 0, 1), qx = x1 + ex * t, qz = z1 + ez * t, d = hyp(x - qx, z - qz); if (d < bd) { bd = d; bx = qx; bz = qz; } }
        if (!ins && bd >= r) continue;
        let nx = (x - bx) / (bd || 1), nz = (z - bz) / (bd || 1); if (ins) { nx = -nx; nz = -nz; }
        x = bx + nx * (r + 0.01); z = bz + nz * (r + 0.01); hit = { x, z, nx, nz }; any = true;
      }
      if (!any) break;
    }
    return hit;
  };
  // 特技坡:人行道和空地上,前後都要夠空曠
  { const q = rng(41); for (let t = 0; t < 6000 && M.ramps.length < 18; t++) { const e = M.edges[Math.floor(q() * M.edges.length)]; if (e.r.c > 3 || e.len < 40) continue; const s = 14 + q() * (e.len - 28), o = e.r.w / 2 + 2.1, x = M.X[e.a] + e.dx * s - e.dz * o, z = M.Z[e.a] + e.dz * s + e.dx * o; if (M.ramps.some(p => hyp(p.x - x, p.z - z) < 190)) continue; let ok = true; for (let k = -22; k <= 34 && ok; k += 3) if (M.push(x + e.dx * k, z + e.dz * k, 1.9)) ok = false; if (ok) M.ramps.push({ x, z, yaw: Math.atan2(e.dx, -e.dz), L: 7, W: 3, h: 1.75 }); } }
  // 夜光貓:一半躲在巷弄,一半在屋頂上
  { const q = rng(77); M.cats = []; for (let t = 0; t < 9000 && M.cats.length < 30; t++) { if (M.cats.length % 2) { const b = M.b[Math.floor(q() * M.b.length)]; if (!b.r || b.h < 14) continue; const x = (b.x0 + b.x1) / 2 + (q() - 0.5) * (b.x1 - b.x0) * 0.5, z = (b.z0 + b.z1) / 2 + (q() - 0.5) * (b.z1 - b.z0) * 0.5; if (inP(b.p, x, z) && !M.cats.some(c => hyp(c[0] - x, c[1] - z) < 120)) M.cats.push([x, z, M.roof(b)]); } else { const x = (q() * 2 - 1) * (M.hx - 40), z = (q() * 2 - 1) * (M.hz - 40), n = M.near(x, z); if (n && n.d > n.e.r.w / 2 + 1 && n.d < 16 && !M.push(x, z, 0.8) && !M.cats.some(c => hyp(c[0] - x, c[1] - z) < 120)) M.cats.push([x, z, 0]); } } }
  // 紅綠燈:靠在一起的號誌算同一個路口,依道路方向分兩個時相
  const cl = []; J.s.forEach(n => { let c = cl.find(c => c.n.some(m => hyp(M.X[m] - M.X[n], M.Z[m] - M.Z[n]) < 34)); if (!c) cl.push(c = { n: [] }); c.n.push(n); });
  cl.forEach((c, i) => { c.x = c.n.reduce((s, n) => s + M.X[n], 0) / c.n.length; c.z = c.n.reduce((s, n) => s + M.Z[n], 0) / c.n.length; c.i = i; c.off = (i * 7.3) % 40; c.ax = null; });
  M.edges.forEach(e => { const c = cl.find(c => c.n.includes(e.b)); if (c && !c.n.includes(e.a)) { if (!c.ax) c.ax = [e.dx, e.dz]; e.sg = c.i; e.ph = Math.abs(e.dx * c.ax[0] + e.dz * c.ax[1]) > 0.7 ? 0 : 1; } });
  M.sig = cl; M.light = (e, t) => { if (e.sg < 0) return 'g'; const k = (t + cl[e.sg].off) % 40, p = k < 20 ? 0 : 1, q = k % 20; return e.ph === p ? (q < 16 ? 'g' : q < 18.5 ? 'y' : 'r') : 'r'; };
  // 最短路線(從路上的位置到目的地)
  M.route = (x, z, tx, tz, drive = true) => {
    const A = M.near(x, z), B = M.near(tx, tz); if (!A || !B) return []; const D = new Map(), from = new Map(), done = new Set(), H = [];
    const up = (d, n) => { H.push([d, n]); let i = H.length - 1; while (i) { const p = (i - 1) >> 1; if (H[p][0] <= H[i][0]) break; [H[p], H[i]] = [H[i], H[p]]; i = p; } }, pop = () => { const t = H[0], l = H.pop(); if (H.length) { H[0] = l; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= H.length) break; if (c + 1 < H.length && H[c + 1][0] < H[c][0]) c++; if (H[i][0] <= H[c][0]) break; [H[i], H[c]] = [H[c], H[i]]; i = c; } } return t; };
    const st = (n, d) => { if (d < (D.get(n) ?? 1e9)) { D.set(n, d); up(d, n); } }; st(A.e.b, A.e.len - A.s); if (!A.e.r.o || !drive || hyp(x - M.X[A.e.a], z - M.Z[A.e.a]) < 9) st(A.e.a, A.s); const same = (A.e.a === B.e.a && A.e.b === B.e.b) || (A.e.a === B.e.b && A.e.b === B.e.a); if ((same || (A.e.r === B.e.r && hyp(tx - x, tz - z) < 60)) && (!A.e.r.o || !drive || (tx - x) * A.e.dx + (tz - z) * A.e.dz > 0)) { const o = [[x, z], [tx, tz]]; o.len = hyp(tx - x, tz - z); return o; }
    while (H.length) { const [d, n] = pop(); if (done.has(n)) continue; done.add(n); if (n === B.e.a || (n === B.e.b && !B.e.r.o)) { const o = [[tx, tz]]; let k = n; while (k != null) { o.push([M.X[k], M.Z[k]]); k = from.get(k); } o.push([x, z]); o.reverse(); o.len = d; return o; } for (const e of (drive ? M.out : M.any)[n]) { const c = d + e.len * [0.85, 0.9, 1, 1.25, 1.9][e.r.c]; if (c < (D.get(e.b) ?? 1e9)) { D.set(e.b, c); from.set(e.b, n); up(c, e.b); } } }
    return drive ? M.route(x, z, tx, tz, false) : []; // 單行道繞不到:退一步用逆向也算的路線
  };
  return M;
}

/* ---------- 地點和劇情 ---------- */
export const PLACE = { home: ['阿樂的租屋處', -640, 180], opera: ['歌劇院前', -290, 30], hall: ['市府廣場', 370, 60], mall: ['惠來商圈', 90, -170], autumn: ['秋紅谷旁', -330, -560], chaoma: ['朝馬路口', -470, -790], daye: ['大業路口', 200, 640], market: ['黎明市場', -690, 640], river: ['潮洋溪畔', -120, -110], north: ['青海路口', 520, -520], tower: ['市政路高塔', -60, 420], east: ['大墩十七街', 780, 420] };
const go = (p, txt, o = {}) => Object.assign({ k: 'go', p, txt }, o);
export const STORY = [
  { id: 's1', t: '第一單', who: '阿珠老闆娘', at: 'opera', pay: 300, say: ['阿樂,新來的齁?這袋麵線趁熱送到市府廣場。', '客人很準時,你也要。騎車小心,紅燈不要闖!'], st: [go('opera', '到店門口取餐', { stop: 1 }), go('hall', '把麵線送到市府廣場', { stop: 1, slack: 1.7 })], end: '客人說麵線還在冒煙,給了好評。' },
  { id: 's2', t: '別把湯灑了', who: '阿珠老闆娘', at: 'hall', pay: 450, say: ['這鍋是我熬八小時的牛肉湯。', '急轉、急煞、撞到,湯都會灑出來。剩太少客人不收喔。'], st: [go('hall', '去市府廣場拿湯鍋', { stop: 1 }), go('market', '穩穩地送到黎明市場', { stop: 1, slack: 2, soup: 1 })], end: '「一滴都沒少?你以後專送湯好了。」' },
  { id: 's3', t: '末班車', who: '林奶奶', at: 'chaoma', pay: 600, say: ['少年仔,我錯過末班公車了,孫女今天生日……', '可以載我去大墩那邊嗎?慢慢開就好。'], st: [go('chaoma', '開四輪的車去接林奶奶', { stop: 1, car: 1 }), go('east', '送林奶奶到大墩十七街', { stop: 1, car: 1, slack: 1.9, soup: 1 })], end: '林奶奶塞給你一顆橘子和一個紅包袋(裡面是發票)。' },
  { id: 's4', t: '夜跑俱樂部', who: '小圓', at: 'mall', pay: 900, say: ['聽說你是這區最快的外送員?', '七個檢查點,繞七期一圈。贏了我請你喝飲料。'], st: ['mall', 'river', 'opera', 'tower', 'daye', 'hall', 'mall'].map((p, i) => go(p, i ? `通過檢查點 ${i} / 6` : '到惠來商圈的起點', { slack: i ? 1.5 : 0, ring: 1 })), end: '小圓:「好啦你贏了。珍奶半糖對吧?」' },
  { id: 's5', t: '脫韁的餐車', who: '阿珠老闆娘', at: 'river', pay: 1000, say: ['糟了!我的餐車手煞車沒拉好,被拖車整台拖走了!', '司機沒發現!快追上去,貼近他按喇叭!'], st: [go('river', '到潮洋溪畔', {}), { k: 'catch', txt: '追上白色拖車,貼近它 3 秒' }, go('market', '帶老闆娘的好消息回黎明市場', { stop: 1 })], end: '「餐車救回來了!滷蛋終身免費!」' },
  { id: 's6', t: '罰單風暴', who: '小圓', at: 'north', pay: 1300, say: ['我把你的車牌報去參加「全區最難攔的外送員」挑戰。', '……對,警察局主辦的。演習開始了,快跑!'], st: [go('north', '到青海路口', {}), { k: 'lose', txt: '甩掉巡邏車' }, go('home', '安靜地回家', { stop: 1 })], end: '隔天收到一張獎狀,和三張真的罰單。' },
  { id: 's7', t: '停電夜', who: '林奶奶', at: 'east', pay: 1500, say: ['社區停電了,三戶人家的醫療設備要備用電池。', '拜託你,一戶都不能晚。'], st: [go('east', '去大墩十七街拿電池', { stop: 1 }), go('north', '第一戶:青海路口', { stop: 1, slack: 1.4 }), go('autumn', '第二戶:秋紅谷旁', { stop: 1, slack: 1.4 }), go('tower', '第三戶:市政路高塔', { stop: 1, slack: 1.4 })], end: '燈一戶一戶亮回來,林奶奶在陽台對你揮手。' },
  { id: 's8', t: '天亮以前', who: '阿珠老闆娘', at: 'market', pay: 3000, say: ['今晚是我開店三十年。老客人都在歌劇院前等。', '湯、蛋糕、還有你。一起到,天亮以前。'], st: [go('market', '到黎明市場裝貨', { stop: 1, car: 1 }), go('mall', '到惠來商圈拿蛋糕', { stop: 1, car: 1, slack: 1.5, soup: 1 }), go('opera', '趕到歌劇院前', { stop: 1, car: 1, slack: 1.4, soup: 1 })], end: '全部的人一起舉杯。阿樂,這座城市的夜晚有你真好。' },
];
const ODD = ['蔥油餅加蛋', '一大袋宵夜', '忘在公司的筆電', '生日蛋糕', '熱薑茶', '貓飼料十公斤', '演唱會螢光棒', '修好的吉他'];

/* ---------- 一局遊戲 ---------- */
export const SHOP = [['drink', '巷口手搖飲', -250, 60], ['drink', '晚風冰果室', 420, 90], ['drink', '市場口豆花', -650, 600], ['wear', '不打烊服飾', 130, -140], ['wear', '大業衣櫃', 230, 610], ['tune', '夜行改車', -30, 450], ['tune', '朝馬車體', -440, -760], ['tune', '青海車坊', 540, -490]];
export const RACE = [{ id: 'r1', t: '七期環線賽', p: ['mall', 'hall', 'daye', 'tower', 'opera', 'mall'], v: 'sport' }, { id: 'r2', t: '巷弄小綿羊盃', p: ['opera', 'river', 'mall', 'hall', 'river', 'opera'], v: 'scooter' }, { id: 'r3', t: '全城大縱走', p: ['chaoma', 'north', 'hall', 'east', 'daye', 'market', 'home'], v: 'sport' }, { id: 'r4', t: '天空競速', p: ['hall', 'mall', 'autumn', 'opera', 'tower', 'daye', 'hall'], v: 'heli', y: [40, 90, 60, 120, 75, 45, 40] }];
export function makeCity(M, save, seed = 7) {
  const r = rng(seed), P = {}; for (const k in PLACE) { const [n, x, z] = PLACE[k], q = M.near(x, z, e => e.r.c < 4), o = q.e.r.w / 2 - 1.2; P[k] = { k, n, x: M.X[q.e.a] + q.e.dx * q.s - q.e.dz * o, z: M.Z[q.e.a] + q.e.dz * q.s + q.e.dx * o, yaw: Math.atan2(q.e.dx, -q.e.dz) }; }
  const S = Object.assign({ money: 200, ch: 0, own: ['scooter', 'bike'], done: 0, stars: 0, cats: [], best: {}, look: { coat: 0, hel: 0 }, paint: {}, tune: {}, nocop: false, wx: 'auto', pos: null }, save || {}, { M, P, t: 0, clock: 19.5, heat: 0, chase: false, cars: [], tf: [], peds: [], cops: [], job: null, offers: [], ev: [], cool: 0, busted: 0, near: null, rain: 0, rainTo: 0, nos: 1, fast: 0, at: null }); for (const k of ['scooter', 'bike']) if (!S.own.includes(k)) S.own = [...S.own, k];
  const h = P.home; S.me = { x: P.opera.x + 6, z: P.opera.z + 5, yaw: h.yaw, v: 0, veh: null, run: 0, anim: 0, y: 0, vy: 0, air: 0, chute: false };
  const mk = (type, x, z, yaw, o = {}) => Object.assign({ type, d: VEH[type], x, z, yaw, vx: 0, vz: 0, v: 0, vl: 0, steer: 0, slip: 0, lean: 0, col: Math.floor(r() * 8) }, o);
  { const O = P.opera; let b = null; for (const e of M.edges) { if (e.r.c > 3 || e.len < 16) continue; const s2 = e.len / 2, o = e.r.w / 2 - 1.2, x = M.X[e.a] + e.dx * s2 - e.dz * o, z = M.Z[e.a] + e.dz * s2 + e.dx * o, d = hyp(x - O.x, z - O.z); if (d > 60 && (!b || Math.abs(d - 80) < b[0])) b = [Math.abs(d - 80), x, z, Math.atan2(e.dx, -e.dz)]; } // 起點:離第一個接單點大約 80 公尺的路邊
    S.cars.push(mk('scooter', b[1], b[2], b[3], { mine: true, col: 1 })); S.me.yaw = b[3]; S.me.x = b[1] + Math.cos(b[3]) * 1.9 - Math.sin(b[3]) * 3.4; S.me.z = b[2] + Math.sin(b[3]) * 1.9 + Math.cos(b[3]) * 3.4; const q = M.push(S.me.x, S.me.z, 0.6); if (q) { S.me.x = q.x; S.me.z = q.z; } }
  S.shops = SHOP.map(([k, n, x, z]) => { const q = M.near(x, z, e => e.r.c < 4 && e.len > 12), s2 = clamp(q.s, 4, q.e.len - 4), o = q.e.r.w / 2 + 1.6; return { k, n, x: M.X[q.e.a] + q.e.dx * s2 - q.e.dz * o, z: M.Z[q.e.a] + q.e.dz * s2 + q.e.dx * o }; });
  for (const [a, b] of [[P.hall.x + 30, P.hall.z + 60], [P.autumn.x + 60, P.autumn.z], [P.daye.x, P.daye.z + 40]]) { const [x, z] = M.open(a, b, 7, 5); S.cars.push(mk('heli', x, z, 0, { pub: true, pad: true, y: 0 })); }
  { const t = M.b.filter(b => b.r).sort((a, b) => b.h - a.h)[0], x = (t.x0 + t.x1) / 2, z = (t.z0 + t.z1) / 2; S.cars.push(mk('heli', x, z, 0, { pub: true, pad: true, y: M.roof(t) })); }
  { const o = P.opera, q = M.open(o.x + 14, o.z + 10, 1.4, 1); S.cars.push(mk('bike', q[0], q[1], 1, { pub: true, y: 0 })); }
  // 路邊的「隨借車」:開放式共享車,走近就能開
  for (let i = 0; i < 46; i++) { const e = M.edges[Math.floor(r() * M.edges.length)]; if (e.r.c > 3 || e.len < 14 || e.sg >= 0) continue; const s = 6 + r() * (e.len - 12), o = e.r.w / 2 - 1.15; S.cars.push(mk(['hatch', 'sport', 'sedan', 'van', 'scooter', 'bike', 'scooter'][Math.floor(r() * 7)], M.X[e.a] + e.dx * s - e.dz * o, M.Z[e.a] + e.dz * s + e.dx * o, Math.atan2(e.dx, -e.dz), { pub: true })); }

  // ---------- 開車 ----------
  const probe = c => (c.d.bike ? [0] : c.d.L > 8 ? [-3.8, -1.3, 1.3, 3.8] : [-c.d.L * 0.29, c.d.L * 0.29]);
  function drive(c, i, dt) {
    const gy = M.ramp(c.x, c.z); c.y = c.y || 0;
    if (c.y > gy + 0.06 || c.air > 0) { // 騰空:照拋物線飛
      c.vy = (c.vy || 0) - 15 * dt; c.y += c.vy * dt; c.air = (c.air || 0) + dt; c.x += c.vx * dt; c.z += c.vz * dt; c.yaw += i.x * 0.9 * dt; c.pitch = (c.pitch || 0) + (Math.atan2(c.vy, Math.max(4, hyp(c.vx, c.vz))) * 0.7 - (c.pitch || 0)) * Math.min(1, dt * 4); const g2 = M.ramp(c.x, c.z); if (c.y <= g2) { c.y = g2; const im = -c.vy; c.vy = 0; if (c === S.me.veh && c.air > 0.55) S.ev.push({ e: 'air', t: c.air, im }); c.air = 0; } const q = M.push(c.x, c.z, c.d.W / 2 + 0.12, c.y); if (q) { c.x = q.x; c.z = q.z; const k = c.vx * q.nx + c.vz * q.nz; if (k < 0) { c.vx -= q.nx * k * 1.3; c.vz -= q.nz * k * 1.3; } } return 0;
    }
    const fx = Math.sin(c.yaw), fz = -Math.cos(c.yaw); let vf = c.vx * fx + c.vz * fz, vl = -c.vx * fz + c.vz * fx; const off = c.off ? 0.62 : 1, up = (i.boost ? 1.28 : 1) * (1 + 0.07 * (c.lv || 0)), D = i.boost || c.lv || S.rain > 0.1 ? { ...c.d, m: c.d.m * up, a: c.d.a * (i.boost ? 2 : 1) * (1 + 0.12 * (c.lv || 0)), g: c.d.g * (1 - 0.22 * S.rain) } : c.d;
    if (i.gas > 0) vf += D.a * i.gas * Math.max(0, 1 - Math.pow(Math.max(0, vf) / (D.m * off), 2)) * dt; if (i.brake > 0) vf -= (vf > 0.4 ? 17 : vf > -6 ? 5 : 0) * i.brake * dt; if (i.hand) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 9 * dt);
    vf -= Math.sign(vf) * Math.min(Math.abs(vf), (0.7 + vf * vf * 0.0035 + (i.gas ? 0 : 1.6)) * dt); if (Math.abs(vf) > D.m * off) vf -= Math.sign(vf) * 9 * dt;
    c.steer += (i.x * D.st / (1 + Math.abs(vf) * 0.052) - c.steer) * Math.min(1, dt * 9);
    const w = vf * Math.tan(c.steer) / D.wb * (i.hand ? 1.35 : 1), g = D.g * (i.hand ? 0.22 : Math.abs(vl) > 4 ? 0.62 : 1); c.yaw += clamp(w, -2.6, 2.6) * dt; vl *= Math.exp(-g * dt);
    const nx = Math.sin(c.yaw), nz = -Math.cos(c.yaw), keep = 1 - Math.min(1, g * dt * 0.9); // 車頭轉了,原本的速度有一部分還留在舊方向 → 甩尾
    const tx = nx * vf - fz * vl, tz = nz * vf + fx * vl, ox = fx * vf - fz * vl, oz = fz * vf + fx * vl; const ax = c.vx, az = c.vz; c.vx = tx + (ox - tx) * keep * 0.55; c.vz = tz + (oz - tz) * keep * 0.55;
    c.acc = hyp(c.vx - ax, c.vz - az) / dt; c.x += c.vx * dt; c.z += c.vz * dt; c.v = c.vx * nx + c.vz * nz; c.vl = -c.vx * nz + c.vz * nx; c.slip = Math.abs(c.vl); c.lean += (clamp(w * vf * 0.075, -0.75, 0.75) - c.lean) * Math.min(1, dt * 8);
    { const g2 = M.ramp(c.x, c.z); if (g2 > c.y + 0.7) { c.x -= c.vx * dt * 1.5; c.z -= c.vz * dt * 1.5; c.vx *= -0.25; c.vz *= -0.25; } else if (g2 < c.y - 0.12) { c.vy = Math.max(0, c.rise || 0); c.y += 0.08; } else { c.rise = (c.rise || 0) + ((g2 - c.y) / dt - (c.rise || 0)) * 0.5; c.pitch = (c.pitch || 0) + ((g2 > 0.02 ? Math.atan2(1.75, 7) * Math.sign(c.v || 1) * (c.rise < -0.5 ? -1 : 1) : 0) - (c.pitch || 0)) * Math.min(1, dt * 12); c.y = g2; } }
    let imp = 0;
    for (const o of probe(c)) { const px = c.x + nx * o, pz = c.z + nz * o, q = M.push(px, pz, D.W / 2 + 0.12); if (!q) continue; c.x += q.x - px; c.z += q.z - pz; const k = c.vx * q.nx + c.vz * q.nz; if (k < 0) { imp = Math.max(imp, -k); c.vx -= q.nx * k * 1.35; c.vz -= q.nz * k * 1.35; c.vx *= 0.93; c.vz *= 0.93; if (o) c.yaw += clamp((nx * q.nz - nz * q.nx) * Math.sign(o) * -k * 0.02, -0.06, 0.06); } }
    for (const [a, v, b] of [['x', 'vx', M.hx - 6], ['z', 'vz', M.hz - 6]]) if (Math.abs(c[a]) > b) { c[a] = Math.sign(c[a]) * b; if (c[v] * c[a] > 0) { imp = Math.max(imp, Math.abs(c[v]) * 0.5); c[v] *= -0.3; } }
    return imp;
  }
  function bump(a, b, fb) { // 兩台車:用前後兩個圓近似
    let imp = 0; if (Math.abs((a.y || 0) - (b.y || 0)) > 1.6 || Math.abs(a.x - b.x) > 9 || Math.abs(a.z - b.z) > 9) return 0;
    for (const p of probe(a)) for (const q of probe(b)) { const ax = a.x + Math.sin(a.yaw) * p, az = a.z - Math.cos(a.yaw) * p, bx = b.x + Math.sin(b.yaw) * q, bz = b.z - Math.cos(b.yaw) * q, dx = ax - bx, dz = az - bz, d = hyp(dx, dz) || 0.01, R = (a.d.W + b.d.W) * 0.52; if (d >= R) continue; const nx = dx / d, nz = dz / d, k = (a.vx - (b.vx || 0)) * nx + (a.vz - (b.vz || 0)) * nz; a.x += nx * (R - d) * 0.7; a.z += nz * (R - d) * 0.7; if (k < 0) { imp = Math.max(imp, -k); a.vx -= nx * k * 0.85; a.vz -= nz * k * 0.85; fb && fb(-nx * -k * 0.6, -nz * -k * 0.6, R - d, nx, nz); } }
    return imp;
  }

  // ---------- 直升機:搖桿往哪推就往哪飛,放開就停在空中 ----------
  function fly(c, i, dt) {
    const f0 = M.floor(c.x, c.z, c.y), g = c.y - f0 < 0.05, m = Math.min(1, hyp(i.x, i.y)), a = (i.cam || 0) + Math.atan2(i.x, i.y), sp = g ? 0 : m * c.d.m * (i.boost ? 1.4 : 1), tx = Math.sin(a) * sp, tz = -Math.cos(a) * sp, k = Math.min(1, dt * 1.3); const ox = c.vx, oz = c.vz; c.vx += (tx - c.vx) * k; c.vz += (tz - c.vz) * k; c.spin = Math.min(1, (c.spin || 0) + dt * 0.7);
    const vy = ((i.up ? 1 : 0) - (i.down ? 1 : 0)) * 13 * (c.spin > 0.85 ? 1 : 0); c.vy = (c.vy || 0) + (vy - (c.vy || 0)) * Math.min(1, dt * 2.4); c.y = clamp(c.y + c.vy * dt, f0, 290); if (c.y <= f0) c.vy = Math.max(0, c.vy);
    if (m > 0.15 && !g) c.yaw += clamp(wrap(a - c.yaw), -1, 1) * Math.min(1, dt * 2.6); c.x = clamp(c.x + c.vx * dt, -M.hx + 6, M.hx - 6); c.z = clamp(c.z + c.vz * dt, -M.hz + 6, M.hz - 6);
    const fx = Math.sin(c.yaw), fz = -Math.cos(c.yaw), acx = (c.vx - ox) / dt, acz = (c.vz - oz) / dt; c.v = c.vx * fx + c.vz * fz; c.vl = -c.vx * fz + c.vz * fx; c.pitch = (c.pitch || 0) + (clamp(-(c.v * 0.009 + (acx * fx + acz * fz) * 0.012), -0.42, 0.42) - (c.pitch || 0)) * Math.min(1, dt * 4); c.lean += (clamp(c.vl * 0.02 + wrap(a - c.yaw) * m * 0.3, -0.5, 0.5) - c.lean) * Math.min(1, dt * 3); c.slip = 0; c.acc = 0;
    const q = M.push(c.x, c.z, 2.3, c.y); let imp = 0; if (q) { const kk = c.vx * q.nx + c.vz * q.nz; imp = Math.max(0, -kk); c.x = q.x; c.z = q.z; if (kk < 0) { c.vx -= q.nx * kk * 1.4; c.vz -= q.nz * kk * 1.4; } } return imp;
  }
  // ---------- 車流:沿著車道開、會跟車、會等紅燈 ----------
  const lane = (e, l) => (e.r.o ? (l + 0.5 - e.r.l / 2) * 3.3 : (l + 0.5) * Math.min(3.3, e.r.w / 2 / e.r.l)), KIND = ['sedan', 'sedan', 'hatch', 'hatch', 'taxi', 'van', 'scooter', 'scooter', 'scooter', 'bus'];
  function spawnT() { for (let k = 0; k < 14; k++) { const e = M.edges[Math.floor(r() * M.edges.length)]; if (e.r.c > 3 || e.len < 10) continue; const s = r() * e.len, x = M.X[e.a] + e.dx * s, z = M.Z[e.a] + e.dz * s, d = hyp(x - S.me.x, z - S.me.z); if (d < 95 || d > 330 || S.tf.some(c => hyp(c.x - x, c.z - z) < 14)) continue; let type = KIND[Math.floor(r() * KIND.length)]; if (type === 'bus' && e.r.c > 1) type = 'hatch'; const l = Math.floor(r() * e.r.l), o = lane(e, l); return mk(type, x - e.dz * o, z + e.dx * o, Math.atan2(e.dx, -e.dz), { e, s, l, v: 6, want: [14, 13, 11, 8.5, 6][e.r.c] * (0.85 + r() * 0.3), nx: null, stop: 0, kx: 0, kz: 0, out: 0 }); } return null; }
  function traffic(dt) {
    const by = new Map(); S.tf.forEach(c => { const a = by.get(c.e.i); a ? a.push(c) : by.set(c.e.i, [c]); });
    const me = S.me, pv = me.veh;
    for (const c of S.tf) {
      if (c.out > 0) { c.out -= dt; c.x += c.kx * dt; c.z += c.kz * dt; c.yaw += c.kr * dt; c.kx *= 1 - 2.2 * dt; c.kz *= 1 - 2.2 * dt; c.kr *= 1 - 2.5 * dt; c.v = 0; const q = M.push(c.x, c.z, 1); if (q) { c.x = q.x; c.z = q.z; } continue; }
      if (!c.nx) { const o = M.out[c.e.b].filter(e => e.b !== c.e.a && e.r.c < 4), p = o.length ? o : M.out[c.e.b]; c.nx = p.length ? p.reduce((b, e) => { const w = (r() + 0.35) * [1.6, 1.4, 1, 0.55, 0.1][e.r.c] * (1.2 + e.dx * c.e.dx + e.dz * c.e.dz); return !b || w > b[0] ? [w, e] : b; }, null)[1] : null; if (!c.nx) { c.dead = true; continue; } }
      let gap = 1e9; const left = c.e.len - c.s, hl = c.d.L / 2;
      for (const o of by.get(c.e.i)) if (o !== c && o.s > c.s && (o.l === c.l || o.out > 0)) gap = Math.min(gap, o.s - c.s - hl - o.d.L / 2);
      if (left < 26) for (const o of by.get(c.nx.i) || []) gap = Math.min(gap, left + o.s - hl - o.d.L / 2);
      const li = M.light(c.e, S.t), halt = left - 9 - hl; if (li !== 'g' && halt > -3 && (li === 'r' || halt > c.v * 1.4)) gap = Math.min(gap, Math.max(0, halt) + 1.6);
      const fx = Math.sin(c.yaw), fz = -Math.cos(c.yaw), see = (x, z, w) => { const dx = x - c.x, dz = z - c.z, f = dx * fx + dz * fz, s = Math.abs(-dx * fz + dz * fx); if (f > 0 && f < 24 && s < w) gap = Math.min(gap, f - hl - 1.6); };
      if (me.y < 3) see(me.x, me.z, pv ? 1.9 : 1.6); if (!pv) S.cars.forEach(q => q.pub || see(q.x, q.z, 1.5));
      const turn = c.nx.dx * c.e.dx + c.nx.dz * c.e.dz, vmax = left < 20 && turn < 0.8 ? 4.5 : c.want, goal = Math.min(vmax, Math.max(0, (gap - 1.6) * 0.75));
      c.v += clamp(goal - c.v, -11 * dt, c.d.a * 0.55 * dt); c.br = goal < c.v - 0.3 || c.v < 0.3; c.stop = c.v < 0.4 ? c.stop + dt : 0; c.s += c.v * dt;
      if (c.s >= c.e.len) { c.s -= c.e.len; c.e = c.nx; c.nx = null; c.l = Math.min(c.l, c.e.r.l - 1); c.want = [14, 13, 11, 8.5, 6][c.e.r.c] * (0.85 + r() * 0.3); }
      const o = lane(c.e, c.l), tx = M.X[c.e.a] + c.e.dx * c.s - c.e.dz * o, tz = M.Z[c.e.a] + c.e.dz * c.s + c.e.dx * o, k = Math.min(1, dt * (3.2 + c.v * 0.32)); const ox = c.x, oz = c.z; c.x += (tx - c.x) * k; c.z += (tz - c.z) * k; c.vx = (c.x - ox) / dt; c.vz = (c.z - oz) / dt;
      const m = hyp(c.vx, c.vz), ty = m > 1.2 ? Math.atan2(c.vx, -c.vz) : c.yaw, dy = wrap(ty - c.yaw); c.yaw += clamp(dy * Math.min(1, dt * 7), -3 * dt, 3 * dt); c.steer = clamp(dy, -0.5, 0.5); c.lean = clamp(dy * 1.5, -0.4, 0.4);
    }
    S.tf = S.tf.filter(c => !c.dead && hyp(c.x - me.x, c.z - me.z) < 360 && !(c.stop > 45 && hyp(c.x - me.x, c.z - me.z) > 60)); for (let i = 0; i < 2 && S.tf.length < (S.maxT || 46); i++) { const c = spawnT(); if (c) S.tf.push(c); }
    if (pv) for (const c of S.tf) { const im = bump(pv, c, (x, z) => { if (c.d.L < 8) { c.out = 5; c.kx = x; c.kz = z; c.kr = (r() - 0.5) * Math.min(4, hyp(x, z) * 0.35); } }); if (im > 3) crash(im, 14); }
  }
  // ---------- 路人:走在人行道,車子靠近會跳開(撞不到) ----------
  function people(dt) {
    const me = S.me, pv = me.y < 2 ? me.veh : null, sp = pv ? hyp(pv.vx, pv.vz) : 0;
    while (S.peds.length < (S.maxP || 44)) { let ok = false; for (let k = 0; k < 10 && !ok; k++) { const e = M.edges[Math.floor(r() * M.edges.length)]; if (e.r.c > 3 || e.len < 8) continue; const s = r() * e.len, x = M.X[e.a] + e.dx * s, z = M.Z[e.a] + e.dz * s, d = hyp(x - me.x, z - me.z); if (d > 170 || (d < 45 && S.t > 1)) continue; const sd = e.r.o ? (r() < 0.5 ? 1 : -1) : 1, o = (e.r.w / 2 + (e.r.c === 3 ? 0.9 : 1.8)) * sd; S.peds.push({ e, s, o, x: x - e.dz * o, z: z + e.dx * o, v: (r() < 0.12 ? 2.6 : 1) + r() * 0.5, dir: r() < 0.5 ? 1 : -1, yaw: 0, an: r() * 9, jump: 0, jx: 0, jz: 0, c: Math.floor(r() * 1e6) }); ok = true; } if (!ok) break; }
    S.peds = S.peds.filter(p => hyp(p.x - me.x, p.z - me.z) < 200);
    for (const p of S.peds) {
      if (p.jump > 0) { p.jump -= dt; if (p.jump > 0.9) { p.x += p.jx * dt; p.z += p.jz * dt; const q = M.push(p.x, p.z, 0.35); if (q) { p.x = q.x; p.z = q.z; } } p.an += dt * 9; continue; }
      p.s += p.v * p.dir * dt; if (p.s < 1 || p.s > p.e.len - 1) { const n = p.dir > 0 ? p.e.b : p.e.a, o = M.out[n].filter(e => e.r.c < 4 && e !== p.e); if (o.length && r() < 0.7) { p.e = o[Math.floor(r() * o.length)]; p.s = 1.2; p.dir = 1; p.o = Math.sign(p.o) * (p.e.r.w / 2 + (p.e.r.c === 3 ? 0.9 : 1.8)); } else { p.dir *= -1; p.s = clamp(p.s, 1.1, Math.max(1.2, p.e.len - 1.1)); } }
      const tx = M.X[p.e.a] + p.e.dx * p.s - p.e.dz * p.o, tz = M.Z[p.e.a] + p.e.dz * p.s + p.e.dx * p.o, dx = tx - p.x, dz = tz - p.z, d = hyp(dx, dz), m = Math.min(d, p.v * 1.5 * dt); if (d > 0.01) { p.x += dx / d * m; p.z += dz / d * m; p.yaw += wrap(Math.atan2(dx, -dz) - p.yaw) * Math.min(1, dt * 6); } p.an += dt * p.v * 3.4;
      if (sp > 3.5) { const rx = p.x - pv.x, rz = p.z - pv.z, q = hyp(rx, rz); if (q < 3.2 + sp * 0.36) { const ux = pv.vx / sp, uz = pv.vz / sp, f = rx * ux + rz * uz, s = -rx * uz + rz * ux; if (f > -1 && Math.abs(s) < pv.d.W / 2 + 1.5) { const g = s >= 0 ? 1 : -1; p.jump = 1.5; p.jx = -uz * g * 6.5; p.jz = ux * g * 6.5; p.yaw = Math.atan2(p.jx, -p.jz); S.ev.push({ e: 'dodge', x: p.x, z: p.z }); heat(7); } } }
    }
  }
  const heat = n => { if (S.cool > 0 || S.nocop) return; S.heat = Math.min(100, S.heat + n); };
  function crash(im, n) { if (S.safe > 0) return; S.safe = 0.5; S.ev.push({ e: 'crash', im }); if (n && im > 5) heat(n); if (S.job && S.job.soup != null) S.job.soup = Math.max(0, S.job.soup - Math.min(22, im * 1.3)); }

  // ---------- 警車:違規值超過 40 開始追;離遠了會慢慢解除,停在旁邊會被開單 ----------
  function police(dt) {
    const me = S.me, tv = me.veh ? hyp(me.veh.vx, me.veh.vz) : 0; if (!S.chase && S.heat >= 40 && !(S.job && S.job.calm)) { S.chase = true; S.ev.push({ e: 'chase' }); }
    if (!S.chase) { S.heat = Math.max(0, S.heat - 1.3 * dt); S.cops = S.cops.filter(c => hyp(c.x - me.x, c.z - me.z) < 160); }
    const want = S.chase ? (S.heat > 85 ? 3 : S.heat > 62 ? 2 : 1) : 0;
    if (S.cops.length < want && (S.copT = (S.copT || 0) - dt) <= 0) { for (let k = 0; k < 30; k++) { const e = M.edges[Math.floor(r() * M.edges.length)], x = M.X[e.b], z = M.Z[e.b], d = hyp(x - me.x, z - me.z); if (e.r.c < 4 && d > 90 && d < 190) { S.cops.push(mk('police', x, z, Math.atan2(e.dx, -e.dz), { rt: [], rk: 0 })); S.copT = 4; break; } } }
    let close = 1e9;
    for (const c of S.cops) {
      const dx = me.x - c.x, dz = me.z - c.z, d = hyp(dx, dz); close = Math.min(close, d);
      if (!S.chase) { drive(c, { x: 0, gas: 0, brake: 1 }, dt); continue; }
      c.rk -= dt; if (c.rk <= 0) { c.rk = 1.4; c.rt = d > 34 ? M.route(c.x, c.z, me.x, me.z, false).slice(1) : []; }
      while (c.rt.length > 1 && hyp(c.rt[0][0] - c.x, c.rt[0][1] - c.z) < 9) c.rt.shift();
      const [tx, tz] = c.rt.length ? c.rt[0] : [me.x, me.z], a = wrap(Math.atan2(tx - c.x, -(tz - c.z)) - c.yaw), tt = hyp(tx - c.x, tz - c.z), vt = c.rt.length ? (Math.abs(a) > 0.5 ? 7 : clamp(7 + tt * 0.42, 8, 15 + S.heat * 0.03)) : clamp(tv + (d - 5) * 0.5, 0, 25); c.stk = Math.abs(c.v) < 1 && d > 10 ? (c.stk || 0) + dt : 0;
      if (c.stk > 1.6) c.back = 1.1; c.back = Math.max(0, (c.back || 0) - dt); drive(c, c.back > 0 ? { x: -Math.sign(a), gas: 0, brake: 1 } : { x: clamp(a * 2, -1, 1), gas: c.v < vt ? 1 : 0, brake: c.v > vt + 3 ? 1 : 0 }, dt);
      if (me.veh) { const im = bump(me.veh, c, (x, z) => { c.vx += x; c.vz += z; }); if (im > 4) crash(im, 4); } S.cops.forEach(o => o !== c && bump(c, o));
    }
    if (S.chase) {
      if (close > 48 || me.y > 12) S.heat = Math.max(0, S.heat - 9 * dt); else if (close > 20) S.heat = Math.max(0, S.heat - 0.8 * dt);
      if (S.heat <= 4 && S.t > 0) { S.chase = false; S.heat = 0; S.cool = 3; S.ev.push({ e: 'lost' }); }
      S.busted = close < 8.5 && tv < 2.6 && me.y < 2.5 ? S.busted + dt : Math.max(0, S.busted - dt * 2);
      if (S.busted > 3) { const f = Math.min(S.money, 200 + Math.round(S.heat) * 6); S.money -= f; S.heat = 0; S.chase = false; S.busted = 0; S.cool = 8; S.ev.push({ e: 'fine', f }); if (S.job && S.job.st.some(s => s.k === 'lose')) failJob('被攔下來了'); }
    } else S.busted = 0;
  }

  // ---------- 任務 ----------
  const lenOf = p => { let l = 0; for (let i = 1; i < p.length; i++) l += hyp(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return l; };
  function offers() { S.offers = []; if (S.ch < STORY.length) { const j = STORY[S.ch]; S.offers.push({ story: true, j, x: P[j.at].x, z: P[j.at].z }); } const ks = Object.keys(P); while (S.offers.length < (S.ch < STORY.length ? 3 : 4)) { const a = ks[Math.floor(r() * ks.length)], b = ks[Math.floor(r() * ks.length)]; if (a === b || S.offers.some(o => o.j.at === a) || hyp(P[a].x - P[b].x, P[a].z - P[b].z) < 350) continue; const it = ODD[Math.floor(r() * ODD.length)], d = hyp(P[a].x - P[b].x, P[a].z - P[b].z), soup = r() < 0.35 ? 1 : 0; S.offers.push({ j: { id: 'odd', t: '外送:' + it, who: '夜貓外送', at: a, pay: Math.round(d * 0.32 / 10) * 10 + soup * 80, say: [`${P[b].n}的客人在等「${it}」。`, soup ? '這單怕晃,開穩一點有加成。' : '越快送到,小費越多。'], st: [go(a, '到' + P[a].n + '取貨', { stop: 1 }), go(b, '送到' + P[b].n, { stop: 1, slack: 1.35, soup })], end: '訂單完成!' }, x: P[a].x, z: P[a].z }); } }
  S.accept = o => { S.job = { j: o.j, st: o.j.st, i: -1, soup: null, left: null, calm: false, score: 1 }; S.offers = []; S.ev.push({ e: 'job', j: o.j }); nextStage(); };
  function nextStage() {
    const J = S.job; J.i++; const s = J.st[J.i];
    if (!s && J.j.race) { const R = J.j.race, g = R.gold, md = J.t < g ? 3 : J.t < g * 1.25 ? 2 : J.t < g * 1.6 ? 1 : 0, rec = !S.best[R.id] || J.t < S.best[R.id]; if (rec) S.best = { ...S.best, [R.id]: Math.round(J.t * 100) / 100 }; const pay = [100, 400, 800, 1500][md]; S.money += pay; S.job = null; S.ev.push({ e: 'race', j: J.j, t: J.t, md, rec, pay }); offers(); return; }
    if (!s && J.j.loop) { const pay = J.j.pay + Math.round(J.j.pay * (J.tip || 0) * 0.5), n = J.j.n + 1; S.money += pay; S.done++; S.job = null; S.ev.push({ e: 'fare', pay, n, k: J.j.loop }); S.work(J.j.loop, n); return; }
    if (!s) { const tip = Math.round(J.j.pay * (J.soup != null ? J.soup / 100 : J.tip || 0) * 0.5), stars = J.soup != null ? (J.soup > 75 ? 3 : J.soup > 45 ? 2 : 1) : J.tip > 0.4 ? 3 : J.tip > 0.15 ? 2 : J.tip != null ? 1 : 3; S.money += J.j.pay + tip; S.done++; S.stars += stars; const story = J.j.id !== 'odd'; if (story) S.ch++; S.job = null; S.ev.push({ e: 'done', j: J.j, tip, stars, story }); offers(); return; }
    if (s.k === 'go') { const p = P[s.p]; J.x = p.x; J.z = p.z; J.y = s.y; if (J.j.race && J.i === 1) J.t = 0; S.route = M.route(S.me.x, S.me.z, p.x, p.z); if (s.slack) { J.max = J.left = lenOf(S.route) / 11.5 * s.slack + (s.ring ? 18 : 14); } else J.left = null; if (s.soup) J.soup = J.soup ?? 100; }
    else if (s.k === 'catch') { let b = null; M.edges.forEach(e => { const d = hyp(M.X[e.a] - S.me.x, M.Z[e.a] - S.me.z); if (e.r.c < 3 && e.len > 20 && d > 70 && d < 190 && (!b || Math.abs(d - 110) < b[0])) b = [Math.abs(d - 110), e]; }); const e = b[1]; J.car = mk('van', M.X[e.a], M.Z[e.a], Math.atan2(e.dx, -e.dz), { e, s: 0, l: 0, v: 7, want: 9.5, nx: null, stop: 0, kx: 0, kz: 0, out: 0, col: 0, star: true }); S.tf.push(J.car); J.hold = 0; J.left = J.max = 130; }
    else if (s.k === 'lose') { S.heat = 88; S.chase = true; S.copT = 0; S.cool = 0; J.left = null; S.ev.push({ e: 'chase' }); J.x = null; }
    S.ev.push({ e: 'stage', s });
  }
  function failJob(why) { const j = S.job; S.job = null; S.ev.push({ e: 'fail', why, j: j.j }); offers(); }
  S.quit = () => S.job && failJob('取消了');
  // 開計程車、公車:一趟接一趟,直到自己收工
  S.work = (k, n = 0) => {
    const ks = Object.keys(P).sort((a, b) => hyp(P[a].x - S.me.x, P[a].z - S.me.z) - hyp(P[b].x - S.me.x, P[b].z - S.me.z)), nm = ['加班的工程師', '趕飛機的情侶', '迷路的觀光客', '下課的學生', '剛看完戲的阿姨', '抱著貓的先生'][Math.floor(r() * 6)]; let j;
    if (k === 'taxi') { const a = ks[Math.floor(r() * 3)], f = ks.filter(q => hyp(P[a].x - P[q].x, P[a].z - P[q].z) > 380), b = f[Math.floor(r() * f.length)], d = hyp(P[a].x - P[b].x, P[a].z - P[b].z); j = { id: 'loop', loop: k, n, t: '計程車', who: nm, pay: Math.round(d * 0.45 / 10) * 10, st: [go(a, `去${P[a].n}載${nm}`, { stop: 1, car: 1 }), go(b, `載到${P[b].n}`, { stop: 1, car: 1, slack: 1.6 })], end: '' }; }
    else { const o = ks.slice().sort(() => r() - 0.5).slice(0, 3); j = { id: 'loop', loop: k, n, t: '公車', who: '乘客', pay: 700, st: o.map((p, i) => go(p, `第 ${i + 1} 站:${P[p].n}`, { stop: 1, car: 1 })), end: '' }; }
    S.job = { j, st: j.st, i: -1, soup: null, left: null, score: 1 }; S.offers = []; S.ev.push({ e: 'job', j }); nextStage();
  };
  S.race = id => { const R = RACE.find(q => q.id === id); let L = 0; for (let i = 1; i < R.p.length; i++) L += R.y ? hyp(P[R.p[i]].x - P[R.p[i - 1]].x, P[R.p[i]].z - P[R.p[i - 1]].z) : lenOf(M.route(P[R.p[i - 1]].x, P[R.p[i - 1]].z, P[R.p[i]].x, P[R.p[i]].z)); const gold = Math.round(L / (R.y ? 24 : R.v === 'scooter' ? 13 : 17)), j = { id: 'race', race: { ...R, gold }, t: R.t, who: '夜跑俱樂部', pay: 0, st: R.p.map((p, i) => go(p, i ? `檢查點 ${i} / ${R.p.length - 1}` : '到起點:' + P[p].n, { ring: 1, y: R.y ? R.y[i] : undefined })), end: '' }; S.job = { j, st: j.st, i: -1, soup: null, left: null, score: 1 }; S.offers = []; S.ev.push({ e: 'job', j }); nextStage(); };
  function jobs(dt) {
    const me = S.me, sp = me.veh ? hyp(me.veh.vx, me.veh.vz) : me.v, J = S.job;
    S.near = null; if (!J) { for (const o of S.offers) if (me.y < 3 && hyp(o.x - me.x, o.z - me.z) < 9 && sp < 4) S.near = o; return; }
    if (J.t != null) J.t += dt;
    const s = J.st[J.i]; if (J.left != null) { J.left -= dt; if (J.left <= 0) return failJob(s.k === 'catch' ? '跟丟了' : '超過時間了'); }
    if (J.soup != null && me.veh && s.soup) { const a = Math.min(26, me.veh.acc || 0); J.shake = (J.shake || 0) + (a - (J.shake || 0)) * Math.min(1, dt * 6); if (J.shake > 12) J.soup = Math.max(0, J.soup - (J.shake - 12) * 0.7 * dt); if (J.soup <= 8) return failJob('湯灑光了'); }
    if (s.k === 'go') { const d = hyp(J.x - me.x, J.z - me.z), okv = !s.car || (me.veh && !me.veh.d.bike); J.needCar = s.car && !okv; if (d < (s.y ? 22 : s.ring ? 13 : 9) && (s.y ? Math.abs(me.y - s.y) < 22 : me.y < 5) && okv && (!s.stop || sp < 1.8)) { if (J.left != null) J.tip = Math.min(J.tip ?? 1, J.left / J.max); S.ev.push({ e: 'reach', s }); nextStage(); } }
    else if (s.k === 'catch') { const c = J.car; J.x = c.x; J.z = c.z; c.stop = 0; if (!S.tf.includes(c)) return failJob('跟丟了'); if (c.out > 1.5) c.out = 1.5; J.hold = hyp(c.x - me.x, c.z - me.z) < 14 ? J.hold + dt : Math.max(0, J.hold - dt * 0.6); if (J.hold > 3) { c.want = 0; c.star = false; nextStage(); } }
    else if (s.k === 'lose' && !S.chase) nextStage();
  }

  // ---------- 上下車、走路 ----------
  S.canEnter = () => { let b = null; if (S.me.air) return null; for (const c of [...S.cars, ...S.tf, ...S.cops]) { if (Math.abs((c.y || 0) - S.me.y) > 2 || c.star || Math.abs(c.v) > 5) continue; const d = hyp(c.x - S.me.x, c.z - S.me.z) - (c.d.L > 4.8 ? c.d.L / 2 - 1.6 : 0); if (d < 4.2 && (!b || d < b[0])) b = [d, c]; } return b && b[1]; };
  S.toggle = () => {
    const me = S.me; if (me.veh) { const c = me.veh; if (hyp(c.vx, c.vz) > 5 || (c.y || 0) - M.floor(c.x, c.z, c.y || 0) > 0.4) return false; c.vx = c.vz = c.v = 0; me.y = c.y || 0; me.vy = 0; me.air = 0; me.chute = false; for (const sd of [-1, 1]) { const x = c.x + Math.cos(c.yaw) * sd * (c.d.W / 2 + 0.8), z = c.z + Math.sin(c.yaw) * sd * (c.d.W / 2 + 0.8), q = M.push(x, z, 0.4, me.y); if (!q || hyp(q.x - x, q.z - z) < 0.8 || sd > 0) { me.x = q ? q.x : x; me.z = q ? q.z : z; break; } } me.yaw = c.yaw; me.veh = null; me.v = 0; S.ev.push({ e: 'exit' }); return true; }
    const c = S.canEnter(); if (!c) return false;
    if (S.tf.includes(c) || S.cops.includes(c)) { // 路上的車也能借:駕駛會下車揮手抗議,違規值上升
      const cop = S.cops.includes(c); S.tf = S.tf.filter(q => q !== c); S.cops = S.cops.filter(q => q !== c); Object.assign(c, { vx: 0, vz: 0, v: 0, vl: 0, pub: true, took: true, y: 0, out: 0 }); S.cars.push(c); const q = M.near(c.x, c.z), k = c.d.W / 2 + 1; S.peds.push({ e: q.e, s: q.s, o: q.e.r.w / 2 + 1.2, x: c.x - Math.cos(c.yaw) * k, z: c.z - Math.sin(c.yaw) * k, v: 1.2, dir: 1, yaw: c.yaw, an: 0, jump: 1.6, jx: -Math.cos(c.yaw) * 2, jz: -Math.sin(c.yaw) * 2, c: Math.floor(r() * 1e6) }); heat(cop ? 45 : 16); S.ev.push({ e: 'took', c, cop });
    }
    c.lv = c.mine ? S.tune[c.type] || 0 : 0; me.veh = c; me.chute = false; S.ev.push({ e: 'enter', c }); return true;
  };
  // 大樓:在門口可以搭電梯上頂樓,頂樓可以搭下來(也可以直接跳,會開滑翔傘)
  S.door = () => { const me = S.me; if (me.veh || me.air) return null; if (me.y > 4) { const b = M.at(me.x, me.z).find(b => Math.abs(M.roof(b) - me.y) < 1); return b ? { b, down: true } : null; } let o = null; for (const [dx, dz] of [[0, 0], [2.6, 0], [-2.6, 0], [0, 2.6], [0, -2.6]]) for (const b of M.at(me.x + dx, me.z + dz)) if (b.h >= 14) o = o || { b, down: false }; return o; };
  S.lift = () => { const d = S.door(), me = S.me; if (!d) return false; if (d.down) { const q = S.lob && S.lob.b === d.b ? S.lob : M.push(me.x, me.z, 0.7, 0) || me; me.x = q.x; me.z = q.z; me.y = 0; } else { S.lob = { b: d.b, x: me.x, z: me.z }; const cx = (d.b.x0 + d.b.x1) / 2, cz = (d.b.z0 + d.b.z1) / 2; let k = false; for (let t = 0.06; t <= 1 && !k; t += 0.04) { const x = me.x + (cx - me.x) * t, z = me.z + (cz - me.z) * t; if (inPoly(d.b.p, x, z)) { const t2 = Math.min(1, t + 0.09); const x2 = me.x + (cx - me.x) * t2, z2 = me.z + (cz - me.z) * t2; [me.x, me.z] = inPoly(d.b.p, x2, z2) ? [x2, z2] : [x, z]; k = true; } } if (!k) { me.x = d.b.p[0][0] * 0.9 + cx * 0.1; me.z = d.b.p[0][1] * 0.9 + cz * 0.1; } me.yaw = wrap(Math.atan2(S.lob.x - cx, -(S.lob.z - cz))); me.y = M.roof(d.b); } me.vy = 0; me.v = 0; S.ev.push({ e: 'lift', up: !d.down, h: Math.round(me.y) }); return true; };
  S.warp = (x, z) => { if (S.job) return false; const me = S.me; if (me.veh) { me.veh.vx = me.veh.vz = 0; me.veh = null; } const q = M.near(x, z, e => e.r.c < 4), o = q.e.r.w / 2 + 1; me.x = M.X[q.e.a] + q.e.dx * q.s - q.e.dz * o; me.z = M.Z[q.e.a] + q.e.dz * q.s + q.e.dx * o; me.y = me.vy = me.air = 0; me.chute = false; const p = M.push(me.x, me.z, 0.5); if (p) { me.x = p.x; me.z = p.z; } S.tf = []; S.peds = []; S.pin = null; S.route = []; return true; };
  const inPoly = (p, x, z) => { let k = false; for (let a = 0, c = p.length - 1; a < p.length; c = a++) if ((p[a][1] > z) !== (p[c][1] > z) && x < (p[c][0] - p[a][0]) * (z - p[a][1]) / (p[c][1] - p[a][1]) + p[a][0]) k = !k; return k; };
  function foot(i, dt) {
    const me = S.me; let g = M.floor(me.x, me.z, me.y); const jump = i.jump && !me.jh; me.jh = !!i.jump;
    if (me.chute) { // 滑翔傘:左右轉向,往前推俯衝加速,往後拉減速
      me.yaw += i.x * 1.5 * dt; me.roll = (me.roll || 0) + (i.x * 0.5 - (me.roll || 0)) * Math.min(1, dt * 3); const v = 11 + i.y * (i.y > 0 ? 9 : 5), sk = i.y > 0 ? 2.2 + i.y * 6 : 2.2 + i.y * 0.8; me.v += (v - me.v) * Math.min(1, dt * 1.6); me.vy += (-sk - me.vy) * Math.min(1, dt * 2.5); if (jump) me.chute = false;
    } else {
      const m = Math.min(1, hyp(i.x, i.y)), sp = m * (i.run || m > 0.92 ? 6.6 : 2.6) * (S.fast > 0 ? 1.6 : 1); me.v += (sp - me.v) * Math.min(1, dt * (me.air ? 1.5 : 9)); if (m > 0.08) { const a = (i.cam || 0) + Math.atan2(i.x, i.y); me.yaw += wrap(a - me.yaw) * Math.min(1, dt * (me.air ? 3 : 11)); }
      if (jump) { if (!me.air) { me.vy = 5.6; me.air = 0.001; } else if (me.y - g > 7) { me.chute = true; S.ev.push({ e: 'chute' }); } } if (me.air) { me.vy -= 14 * dt; if (me.vy < -15) { me.chute = true; S.ev.push({ e: 'chute' }); } }
    }
    me.x = clamp(me.x + Math.sin(me.yaw) * me.v * dt, -M.hx + 4, M.hx - 4); me.z = clamp(me.z - Math.cos(me.yaw) * me.v * dt, -M.hz + 4, M.hz - 4); const q = M.push(me.x, me.z, 0.42, me.y); if (q) { me.x = q.x; me.z = q.z; if (me.chute) me.yaw = wrap(Math.atan2(q.nx, -q.nz)); } g = M.floor(me.x, me.z, me.y);
    if (me.air) { me.y += me.vy * dt; me.air += dt; if (me.y <= g) { me.y = g; if (me.air > 1.2 || me.chute) S.ev.push({ e: 'land', t: me.air }); me.vy = me.air = 0; me.chute = false; me.roll = 0; } } else if (g < me.y - 0.5) me.air = 0.001; else me.y = g; me.anim += me.v * dt; S.road = -1;
    if (me.y < 2) for (const c of [...S.cars, ...S.tf]) { if (Math.abs(c.x - me.x) + Math.abs(c.z - me.z) > 14 || Math.abs(c.y || 0) > 1) continue; const s = Math.sin(c.yaw), k = -Math.cos(c.yaw), dx = me.x - c.x, dz = me.z - c.z, f = dx * s + dz * k, l = -dx * k + dz * s, a = c.d.L / 2 + 0.35, b = c.d.W / 2 + 0.35; if (Math.abs(f) < a && Math.abs(l) < b) { const n = (l < 0 ? -1 : 1) * (b - Math.abs(l)); me.x -= k * n; me.z += s * n; } }
  }
  function extras(dt, i) { // 天氣、氮氣、特技、貓、店家
    const me = S.me, c = me.veh; S.wt = (S.wt ?? 90 + r() * 120) - dt; if (S.wt < 0) { S.wt = 120 + r() * 200; S.auto = r() < 0.42 ? 0.5 + r() * 0.5 : 0; } S.rainTo = S.wx === 'rain' ? 1 : S.wx === 'clear' ? 0 : S.auto || 0; S.rain += clamp(S.rainTo - S.rain, -0.12 * dt, 0.12 * dt); S.fast = Math.max(0, S.fast - dt);
    if (i.boost && c && !c.d.fly) S.nos = Math.max(0, S.nos - dt * 0.34); else S.nos = Math.min(1, S.nos + dt * 0.07); if (c && !c.d.fly) { if (c.slip > 3.2 && Math.abs(c.v) > 7 && !c.air) { S.dr = (S.dr || 0) + dt; S.nos = Math.min(1, S.nos + dt * 0.25); } else if (S.dr > 0) { if ((S.dq = (S.dq || 0) + dt) > 0.4) { if (S.dr > 1) S.ev.push({ e: 'drift', t: S.dr }); S.dr = S.dq = 0; } } }
    M.cats.forEach((q, k) => { if (!S.cats.includes(k) && Math.abs(q[2] - me.y) < 3 && hyp(q[0] - me.x, q[1] - me.z) < 2.6) { S.cats = [...S.cats, k]; S.money += 150; S.ev.push({ e: 'cat', n: S.cats.length }); if (S.cats.length === M.cats.length) { S.money += 20000; S.ev.push({ e: 'catall' }); } } });
    S.at = null; if (me.y < 3 && me.v < 4) { for (const q of S.shops) if (hyp(q.x - me.x, q.z - me.z) < 7) S.at = q; if (hyp(P.home.x - me.x, P.home.z - me.z) < 7) S.at = { k: 'home', n: '阿樂的租屋處' }; }
  }
  S.call = type => {
    if (type === 'heli') { const [x, z] = M.open(S.me.x, S.me.z, 4.5, 1); S.cars = S.cars.filter(c => !(c.mine && c !== S.me.veh)); const c = mk('heli', x, z, S.me.yaw, { mine: true, col: S.paint.heli ?? 2, y: 0 }); S.cars.push(c); return c; } // 用手機叫自己的車:停到旁邊的路上
    const q = M.near(S.me.x, S.me.z, e => e.r.c < 4), o = q.e.r.w / 2 - 1.2; S.cars = S.cars.filter(c => !(c.mine && c !== S.me.veh)); const c = mk(type, M.X[q.e.a] + q.e.dx * q.s - q.e.dz * o, M.Z[q.e.a] + q.e.dz * q.s + q.e.dx * o, Math.atan2(q.e.dx, -q.e.dz), { mine: true, y: 0, col: S.paint[type] ?? { scooter: 1, hatch: 3, van: 0, sedan: 6, sport: 2, bike: 1, taxi: 8, bus: 0 }[type] ?? 0 }); S.cars.push(c); return c; };
  S.buy = t => { if (S.own.includes(t) || S.money < VEH[t].price) return false; S.money -= VEH[t].price; S.own = [...S.own, t]; return true; };
  S.reset = () => { const c = S.me.veh; if (!c) return; const q = M.near(c.x, c.z, e => e.r.c < 4); Object.assign(c, { x: M.X[q.e.a] + q.e.dx * q.s, z: M.Z[q.e.a] + q.e.dz * q.s, yaw: Math.atan2(q.e.dx, -q.e.dz), vx: 0, vz: 0, v: 0 }); };
  const inG = (x, z) => M.g.some(g => { let k = false; const p = g.p; for (let a = 0, c = p.length - 1; a < p.length; c = a++) if ((p[a][1] > z) !== (p[c][1] > z) && x < (p[c][0] - p[a][0]) * (z - p[a][1]) / (p[c][1] - p[a][1]) + p[a][0]) k = !k; return k; });

  let gt = 0, rt = 0; offers();
  if (S.pos && !S.warp0) { S.me.x = S.pos[0]; S.me.z = S.pos[1]; const q = M.push(S.me.x, S.me.z, 0.6); if (q) { S.me.x = q.x; S.me.z = q.z; } }
  S.step = (dt, i) => {
    if (i.boost && (S.nos <= 0.02 || !S.me.veh)) i = { ...i, boost: 0 };
    S.t += dt; S.clock = (S.clock + dt / 45) % 24; S.safe = (S.safe || 0) - dt; S.cool -= dt; const me = S.me;
    if (me.veh) {
      const c = me.veh, im = c.d.fly ? fly(c, i, dt) : drive(c, i, dt); if (im > 3) crash(im, 0); me.y = c.y || 0; me.x = c.x; me.z = c.z; me.yaw = c.yaw; me.v = Math.abs(c.v); if ((gt -= dt) < 0) { gt = 0.3; c.off = inG(c.x, c.z); }
      const q = M.near(c.x, c.z); S.road = q.d < q.e.r.w / 2 + 6 ? q.e.r.t : -1; // 闖紅燈:越過停止線、開向路口中心
      const vv = hyp(c.vx, c.vz); if (vv > 5 && me.y < 2) { let e = q.e; if (e.dx * c.vx + e.dz * c.vz < 0 && !e.r.o) e = M.out[e.b].find(o => o.b === e.a) || e; if (e.sg >= 0 && e.dx * c.vx + e.dz * c.vz > vv * 0.6) { const l = e.len - ((c.x - M.X[e.a]) * e.dx + (c.z - M.Z[e.a]) * e.dz), k = e.sg + ':' + Math.floor((S.t + M.sig[e.sg].off) / 20); if (l < 7 && l > 1 && M.light(e, S.t) === 'r' && S.lastRed !== k) { S.lastRed = k; S.ev.push({ e: 'red' }); heat(12); } } }
      S.cars.forEach(o => { if (o !== c) { const f = bump(c, o); if (f > 3) crash(f, 0); } });
    } else {
      foot(i, dt);
    }
    extras(dt, i); traffic(dt); people(dt); police(dt); jobs(dt);
    if ((rt -= dt) < 0) { rt = 1.2; const J = S.job; S.route = J && J.x != null ? M.route(me.x, me.z, J.x, J.z) : S.pin ? M.route(me.x, me.z, S.pin[0], S.pin[1]) : []; if (S.pin && hyp(S.pin[0] - me.x, S.pin[1] - me.z) < 14) S.pin = null; }
  };
  S.data = () => ({ money: S.money, ch: S.ch, own: S.own, done: S.done, stars: S.stars, cats: S.cats, best: S.best, look: S.look, paint: S.paint, tune: S.tune, nocop: S.nocop, wx: S.wx, pos: [Math.round(S.me.x), Math.round(S.me.z)] });
  return S;
}
