/* =========================================================
   燈塔守夜人 🕯️(單機塔防,放在「闖關模式」)
   霧獸沿著淺灘走向燈塔:在石台上蓋塔、把同樣的塔拖在一起合成升級,再用手指轉動燈塔的光束照住敵人
   nwCore 是純邏輯(不碰畫面,tools/nw_sim.js 會拿它自動試玩、調難度),nightwatch() 負責畫面和操作
   座標:寬 360 x 高 560,一格 40;路線用格子座標寫,(0,0) 是左上角那一格
   ========================================================= */
const NW = { W: 360, H: 560, G: 40, LIVES: 10, MAXLV: 4, BEAM: 0.2, TURN: 3.4, FLASH: 22, PULSE: 1.6 };
const NW_TOWERS = { // dmg / 射程 / 間隔;每升一級傷害乘 MUL
  bow: { n: '弩箭塔', cost: 50, dmg: 11, r: 96, cd: 0.55, d: '單體,射得快,打得到飛的' },
  fire: { n: '火盆', cost: 80, dmg: 10, r: 60, cd: 0.25, d: '燒周圍所有地面敵人' },
  ice: { n: '冰晶塔', cost: 70, dmg: 5, r: 82, cd: 1, d: '打一小片並減速' },
  bell: { n: '雷鐘', cost: 110, dmg: 19, r: 90, cd: 1.4, d: '閃電連鎖,打一整群' },
  net: { n: '漁網塔', cost: 90, dmg: 9, r: 88, cd: 3, d: '把地面敵人定在原地' },
};
const NW_MUL = [1, 2.35, 5.4, 12.5];
const NW_FOES = { // pts 用來排出怪的份量,也決定掉多少燈油
  mist: { n: '霧仔', hp: 42, v: 33, pts: 1, r: 11, tip: '最普通的霧獸' },
  dash: { n: '疾影', hp: 27, v: 64, pts: 1, r: 9, tip: '跑得很快,用光照住牠' },
  shell: { n: '殼蟹', hp: 92, v: 25, pts: 2.4, r: 13, tip: '殼很硬,只有被光照到時才打得動' },
  fly: { n: '霧鴉', hp: 30, v: 25, pts: 1.8, r: 11, fly: true, tip: '直直飛向燈塔,火盆和漁網打不到。但牠怕光,照著就會燒傷' },
  split: { n: '裂水母', hp: 66, v: 30, pts: 2, r: 13, tip: '打倒後會裂成兩隻小的' },
  snuff: { n: '吹燈鬼', hp: 84, v: 28, pts: 2.6, r: 12, tip: '會吹熄附近的塔。用光照著牠,牠就吹不了' },
  rage: { n: '怒焰', hp: 118, v: 27, pts: 2.8, r: 13, tip: '越照越生氣、跑得越快。千萬別照牠!' },
  boss: { n: '霧鯨', hp: 1500, v: 15, pts: 26, r: 24, tip: '會不停生出霧仔,撞到燈塔就輸了' },
};
const NW_LEVELS = [
  { n: '初夜', w: 7, foes: ['mist', 'dash'], paths: [[[2, -1], [2, 3], [6, 3], [6, 7], [2, 7], [2, 11], [5, 11]]] },
  { n: '硬殼海灣', w: 8, foes: ['mist', 'dash', 'shell'], paths: [[[6, -1], [6, 2], [1, 2], [1, 6], [7, 6], [7, 10], [3, 10]]] },
  { n: '鴉群過境', w: 8, foes: ['mist', 'dash', 'shell', 'fly'], paths: [[[-1, 1], [7, 1], [7, 4], [1, 4], [1, 8], [5, 8], [5, 12]]] },
  { n: '雙流匯口', w: 9, foes: ['mist', 'dash', 'split', 'shell'], paths: [[[1, -1], [1, 4], [4, 4], [4, 7], [1, 7], [1, 11], [5, 11]], [[7, -1], [7, 4], [4, 4], [4, 7], [1, 7], [1, 11], [5, 11]]] },
  { n: '霧鯨初現', w: 9, boss: 1, foes: ['mist', 'dash', 'shell', 'fly', 'split'], paths: [[[4, -1], [4, 2], [1, 2], [1, 5], [7, 5], [7, 8], [2, 8], [2, 11], [6, 11]]] },
  { n: '吹燈之夜', w: 9, foes: ['mist', 'dash', 'shell', 'snuff'], paths: [[[-1, 3], [3, 3], [3, 6], [7, 6], [7, 10], [4, 10]], [[9, 1], [1, 1], [1, 9], [4, 9], [4, 10]]] },
  { n: '漩渦心', w: 10, foes: ['mist', 'dash', 'fly', 'split', 'snuff'], paths: [[[0, -1], [0, 12], [8, 12], [8, 2], [2, 2], [2, 10], [6, 10], [6, 5], [4, 5]]] },
  { n: '怒焰長廊', w: 10, foes: ['mist', 'dash', 'shell', 'rage', 'snuff'], paths: [[[8, -1], [8, 3], [0, 3], [0, 6], [8, 6], [8, 9], [0, 9], [0, 12], [4, 12]]] },
  { n: '腹背受敵', w: 11, foes: ['mist', 'dash', 'shell', 'fly', 'split', 'rage'], paths: [[[1, -1], [1, 3], [7, 3], [7, 7], [4, 7]], [[7, 14], [7, 11], [1, 11], [1, 7], [4, 7]]] },
  { n: '最長的夜', w: 12, boss: 2, foes: ['mist', 'dash', 'shell', 'fly', 'split', 'snuff', 'rage'], paths: [[[4, -1], [4, 1], [0, 1], [0, 5], [8, 5], [8, 9], [4, 9]], [[8, 14], [8, 12], [0, 12], [0, 9], [4, 9]]] },
];
const NW_HP = [3.3, 4.8, 4.7, 4.8, 4.1, 2.4, 4.6, 4.6, 1.5, 1.7, 2.4]; // 每關血量倍率(最後一個是無盡),由 tools/nw_sim.js 試玩後調出來
const NW_BLESS = { // 每 3 波三選一的強化
  bow: ['銳利弩箭', '弩箭塔傷害 +30%'], fire: ['旺盛火盆', '火盆範圍 +22%'], ice: ['刺骨寒霜', '冰晶塔減速更強、更久'], bell: ['連鎖雷鳴', '雷鐘多電 2 隻'], net: ['深海大網', '漁網多定住 0.5 秒'],
  wide: ['寬闊光束', '光束寬度 +35%'], burn: ['灼熱之光', '被光照到的敵人多受 25% 傷害'], flash: ['快速聚光', '聚光冷卻 -30%'], rich: ['漂流油桶', '立刻獲得 110 燈油'], loot: ['拾荒者', '打倒敵人的燈油 +18%'], life: ['添柴', '燈火 +2'],
};

function nwMap(L) { // 把路線換成座標、長度,並在路邊挑出可以蓋塔的石台
  const G = NW.G, paths = L.paths.map(p => {
    const pt = p.map(([c, r]) => [c * G + 20, r * G + 20]), seg = [];
    let len = 0;
    for (let i = 1; i < pt.length; i++) { const d = Math.abs(pt[i][0] - pt[i - 1][0]) + Math.abs(pt[i][1] - pt[i - 1][1]); seg.push({ a: pt[i - 1], b: pt[i], d, s: len }); len += d; }
    return { pt, seg, len };
  });
  const road = new Set(), end = L.paths[0][L.paths[0].length - 1];
  L.paths.forEach(p => { for (let i = 1; i < p.length; i++) { let [c, r] = p[i - 1]; const [c1, r1] = p[i]; for (;;) { road.add(c + ',' + r); if (c === c1 && r === r1) break; c += Math.sign(c1 - c); r += Math.sign(r1 - r); } } });
  const cand = [];
  for (let r = 0; r < 14; r++) for (let c = 0; c < 9; c++) {
    if (road.has(c + ',' + r) || Math.max(Math.abs(c - end[0]), Math.abs(r - end[1])) <= 1) continue;
    let near = 0;
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (road.has((c + x) + ',' + (r + y))) near += Math.abs(x) <= 1 && Math.abs(y) <= 1 ? 2 : 1;
    if (near >= 5) cand.push({ c, r, near });
  }
  cand.sort((a, b) => b.near - a.near || a.r - b.r || a.c - b.c);
  const pads = [];
  cand.forEach(p => { if (pads.length < 15 && pads.every(q => Math.abs(q.c - p.c) + Math.abs(q.r - p.r) >= 2)) pads.push(p); });
  return { paths, road, pads: pads.map(p => ({ x: p.c * G + 20, y: p.r * G + 20 })), end: { x: end[0] * G + 20, y: end[1] * G + 20 }, eye: { x: end[0] * G + 20, y: end[1] * G + 20 - 42 } }; // eye 是燈室:光束從這裡射出去
}
function nwPos(P, s) {
  for (const g of P.seg) if (s <= g.s + g.d) { const k = Math.max(-1, (s - g.s) / g.d); return [g.a[0] + (g.b[0] - g.a[0]) * k, g.a[1] + (g.b[1] - g.a[1]) * k]; }
  return P.pt[P.pt.length - 1];
}
function nwRng(a) { return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function nwWave(li, w) { // 第 li 關(-1 是無盡)第 w 波(1 起算)要出哪些怪:[{ k, at, p }],每次玩都一樣,可以研究對策
  const endless = li < 0, L = endless ? NW_LEVELS[7] : NW_LEVELS[li], r = nwRng((li + 2) * 977 + w * 131), out = [];
  const all = endless ? ['mist', 'dash', 'shell', 'fly', 'split', 'snuff', 'rage'] : L.foes, open = all.slice(0, Math.min(all.length, endless ? 1 + w : 2 + Math.floor((w - 1) * 0.75)));
  const boss = endless ? (w % 10 === 0 ? Math.ceil(w / 10) : 0) : (w === L.w ? L.boss || 0 : 0);
  let budget = (7 + (endless ? 3 : li) * 0.3) * (1 + 0.27 * (w - 1)) * (boss ? 0.55 : 1), t = 0;
  for (let b = 0; b < boss; b++) out.push({ k: 'boss', at: 1 + b * 9, p: b % L.paths.length });
  if (boss) t = 4;
  while (budget > 0.5) { // 一小隊一小隊出:同一種怪、間隔固定,隊與隊中間有空檔
    const k = open.length > 2 && r() < 0.45 ? open[open.length - 1] : open[Math.floor(r() * open.length)], f = NW_FOES[k], n = Math.max(1, Math.min(Math.round(3 + r() * 5 / f.pts), Math.ceil(budget / f.pts))), p = Math.floor(r() * L.paths.length), gap = (k === 'dash' ? 0.42 : 0.8) + r() * 0.3;
    for (let i = 0; i < n; i++) out.push({ k, at: (t += gap), p });
    budget -= n * f.pts; t += 1.3 + r() * 1.6;
  }
  return out.sort((a, b) => a.at - b.at);
}

function nwCore(li, opt) { // opt:{ perks, hp, save }
  opt = opt || {};
  const endless = li < 0, L = endless ? NW_LEVELS[7] : NW_LEVELS[li], M = nwMap(L), pk = opt.perks || {}, hpK = opt.hp || NW_HP[endless ? 10 : li];
  const S = { li, L, M, endless, waves: endless ? Infinity : L.w, t: 0, wave: 0, phase: 'prep', oil: 170 + (endless ? 40 : li * 12) + (pk.oil || 0), max: NW.LIVES + (pk.life || 0), lives: 0, en: [], tw: M.pads.map(() => null), q: [], qt: 0, ang: -Math.PI / 2, aim: -Math.PI / 2, flash: 0, ev: [], bl: {}, picks: null, id: 0, kills: 0 };
  S.lives = S.max;
  const rnd = nwRng((li + 3) * 7919);
  const has = k => S.bl[k] || 0;
  S.beamW = () => NW.BEAM * (1 + 0.35 * has('wide') + (pk.beam || 0));
  S.flashCd = () => NW.FLASH * Math.pow(0.7, has('flash'));
  S.range = t => NW_TOWERS[t.k].r * (1 + 0.05 * (t.lv - 1)) * (t.k === 'fire' ? 1 + 0.22 * has('fire') : 1);
  S.dmg = t => NW_TOWERS[t.k].dmg * NW_MUL[t.lv - 1] * (1 + (pk.dmg || 0)) * (t.k === 'bow' ? 1 + 0.3 * has('bow') : 1);
  S.hpAt = w => hpK * (endless ? Math.pow(1.15, w - 1) : 1 + 0.17 * (w - 1));
  S.sell = t => Math.round(t.paid * 0.7);

  // ---------- 蓋塔、合成、搬家、賣掉 ----------
  S.build = (i, k) => {
    if (S.tw[i] || S.oil < NW_TOWERS[k].cost || S.phase === 'won' || S.phase === 'lost') return false;
    S.oil -= NW_TOWERS[k].cost;
    S.tw[i] = { k, lv: 1, paid: NW_TOWERS[k].cost, cd: 0.3, off: 0, a: -Math.PI / 2, born: S.t };
    S.ev.push({ e: 'build', i });
    return true;
  };
  S.canMerge = (a, b) => a !== b && S.tw[a] && S.tw[b] && S.tw[a].k === S.tw[b].k && S.tw[a].lv === S.tw[b].lv && S.tw[a].lv < NW.MAXLV;
  S.drag = (a, b) => {
    const t = S.tw[a];
    if (!t || a === b) return false;
    if (S.canMerge(a, b)) { const u = S.tw[b]; u.lv++; u.paid += t.paid; u.cd = 0.2; u.off = 0; u.born = S.t; S.tw[a] = null; S.ev.push({ e: 'merge', i: b }); return true; }
    if (!S.tw[b]) { S.tw[b] = t; S.tw[a] = null; if (S.phase === 'wave') t.off = Math.max(t.off, 2); S.ev.push({ e: 'move', i: b }); return true; } // 打到一半搬家要 2 秒才能再開火
    return false;
  };
  S.drop = i => { const t = S.tw[i]; if (!t) return 0; const g = S.sell(t); S.oil += g; S.tw[i] = null; S.ev.push({ e: 'sell', i, g }); return g; };

  // ---------- 波數 ----------
  S.next = () => {
    if (S.phase !== 'prep') return false;
    S.wave++; S.phase = 'wave'; S.q = nwWave(li, S.wave); S.qt = 0;
    S.ev.push({ e: 'wave', w: S.wave });
    return true;
  };
  S.pick = k => {
    if (S.phase !== 'pick' || !S.picks.includes(k)) return;
    S.bl[k] = has(k) + 1; S.picks = null; S.phase = 'prep';
    if (k === 'rich') S.oil += 110;
    if (k === 'life') { S.lives += 2; S.max = Math.max(S.max, S.lives); }
  };
  S.save = () => ({ li, wave: S.wave, oil: S.oil, lives: S.lives, max: S.max, bl: S.bl, picks: S.picks, phase: S.phase, kills: S.kills, tw: S.tw.map(t => t && [t.k, t.lv, t.paid]) });
  if (opt.save) { const v = opt.save; Object.assign(S, { wave: v.wave, oil: v.oil, lives: v.lives, max: v.max, bl: v.bl, picks: v.picks, phase: v.phase, kills: v.kills }); S.tw = M.pads.map((_, i) => { const t = v.tw[i]; return t ? { k: t[0], lv: t[1], paid: t[2], cd: 0.3, off: 0, a: -Math.PI / 2, born: -9 } : null; }); }

  function spawn(k, p, s, small) {
    const f = NW_FOES[k], hp = f.hp * S.hpAt(S.wave) * (small ? 0.38 : k === 'boss' && endless ? 0.5 : 1), P = M.paths[p];
    const e = { id: ++S.id, k, p, s: s || 0, hp, max: hp, v: f.v * (small ? 1.3 : 1), r: f.r * (small ? 0.7 : 1), small, slow: 0, sk: 1, root: 0, safe: 0, stun: 0, tm: 2 + rnd() * 2, lit: false, x: 0, y: 0, hurt: 0 };
    if (f.fly) { const [x, y] = nwPos(P, 0), d = Math.hypot(M.end.x - x, M.end.y - y); e.fx = x; e.fy = y; e.len = d; } else e.len = P.len;
    place(e); S.en.push(e);
    return e;
  }
  function place(e) {
    if (NW_FOES[e.k].fly) { const k = e.s / e.len; e.x = e.fx + (M.end.x - e.fx) * k + Math.sin(e.s / 22 + e.id) * 9; e.y = e.fy + (M.end.y - e.fy) * k; } else [e.x, e.y] = nwPos(M.paths[e.p], e.s);
  }
  function hit(e, d) {
    if (e.hp <= 0) return;
    if (e.lit && e.k !== 'rage') d *= 1.5 + 0.25 * has('burn');
    if (e.k === 'shell' && !e.lit) d *= 0.3;
    e.hp -= d; e.hurt = 0.12;
    if (e.hp > 0) return;
    const g = Math.max(1, Math.round((e.small ? 0.4 : NW_FOES[e.k].pts) * 5 * (1 + 0.18 * has('loot'))));
    S.oil += g; S.kills++;
    S.ev.push({ e: 'die', x: e.x, y: e.y, k: e.k, g, r: e.r });
    if (e.k === 'split' && !e.small) for (const o of [-7, 7]) spawn('split', e.p, Math.max(0, e.s + o), true);
  }
  const inBeam = (e, w) => { let d = Math.atan2(e.y - M.eye.y, e.x - M.eye.x) - S.ang; d = Math.atan2(Math.sin(d), Math.cos(d)); return Math.abs(d) < w + Math.asin(Math.min(0.9, e.r / Math.max(e.r + 1, Math.hypot(e.x - M.eye.x, e.y - M.eye.y)))); };
  S.burst = () => { // 聚光:光束裡的敵人全部定住,並受到最大血量一定比例的傷害
    if (S.flash > 0 || S.phase !== 'wave') return false;
    S.flash = S.flashCd(); S.ev.push({ e: 'flash' });
    S.en.slice().forEach(e => { if (inBeam(e, S.beamW() * 1.6)) { e.stun = e.k === 'boss' ? 0.7 : NW.PULSE; hit(e, e.max * (e.k === 'boss' ? 0.03 : 0.14)); } });
    return true;
  };

  function shoot(t, i) {
    const T = NW_TOWERS[t.k], p = M.pads[i], R = S.range(t), d = S.dmg(t), ground = t.k === 'fire' || t.k === 'net';
    const c = S.en.filter(e => e.hp > 0 && !(ground && NW_FOES[e.k].fly) && Math.hypot(e.x - p.x, e.y - p.y) <= R + e.r * 0.5);
    if (!c.length) return;
    c.sort((a, b) => (a.len - a.s) - (b.len - b.s)); // 先打離燈塔最近的
    const e = t.k === 'net' ? c.find(x => x.root <= 0 && x.safe <= 0) : t.k === 'bow' ? c.find(x => x.k !== 'shell' || x.lit) || c[0] : c[0];
    if (!e) return;
    t.cd = T.cd; t.a = Math.atan2(e.y - p.y, e.x - p.x); t.kick = 0.15;
    if (t.k === 'fire') { c.forEach(x => hit(x, d * T.cd)); S.ev.push({ e: 'fire', i }); return; }
    if (t.k === 'bow') hit(e, d);
    else if (t.k === 'ice') S.en.slice().forEach(x => { if (Math.hypot(x.x - e.x, x.y - e.y) < 34) { x.sk = Math.min(x.slow > 0 ? x.sk : 1, Math.max(0.3, 0.62 - 0.07 * (t.lv - 1) - 0.1 * has('ice'))); x.slow = 1.6 + 0.5 * has('ice'); hit(x, d); } });
    else if (t.k === 'net') S.en.slice().forEach(x => { if (!NW_FOES[x.k].fly && x.safe <= 0 && Math.hypot(x.x - e.x, x.y - e.y) < 26 + 3 * t.lv) { x.root = (0.9 + 0.25 * t.lv + 0.5 * has('net')) * (x.k === 'boss' ? 0.35 : 1); x.safe = x.root + 1.5; hit(x, d); } });
    const pts = [[e.x, e.y]];
    if (t.k === 'bell') {
      let at = e, k = 1; const done = new Set([e.id]); hit(e, d);
      for (let j = 0; j < 1 + t.lv + 2 * has('bell'); j++) { const nx = S.en.filter(x => x.hp > 0 && !done.has(x.id)).map(x => [Math.hypot(x.x - at.x, x.y - at.y), x]).filter(q => q[0] < 62).sort((a, b) => a[0] - b[0])[0]; if (!nx) break; at = nx[1]; done.add(at.id); k *= 0.78; pts.push([at.x, at.y]); hit(at, d * k); }
    }
    S.ev.push({ e: t.k, i, pts, lv: t.lv });
  }

  function sub(dt) {
    S.t += dt;
    let d = Math.atan2(Math.sin(S.aim - S.ang), Math.cos(S.aim - S.ang)); const m = NW.TURN * dt;
    S.ang += Math.max(-m, Math.min(m, d));
    S.tw.forEach(t => { if (t) t.kick = Math.max(0, (t.kick || 0) - dt); });
    if (S.phase !== 'wave') return;
    S.flash = Math.max(0, S.flash - dt); S.qt += dt;
    while (S.q.length && S.q[0].at <= S.qt) { const o = S.q.shift(); spawn(o.k, o.p); }
    const w = S.beamW();
    for (const e of S.en.slice()) {
      if (e.hp <= 0) continue;
      e.lit = e.stun > 0 || inBeam(e, w); e.hurt = Math.max(0, e.hurt - dt);
      e.slow -= dt; e.root -= dt; e.safe -= dt; e.stun -= dt;
      if (e.lit && e.k === 'fly') { hit(e, e.max * 0.13 * dt); if (e.hp <= 0) continue; }
      let v = e.v * (e.slow > 0 ? e.sk : 1);
      if (e.lit) v *= e.k === 'rage' ? 1.75 : e.k === 'boss' ? 0.85 : 0.68;
      if (e.k === 'boss' && e.hp < e.max / 2) v *= 1.35;
      if (e.root > 0 || e.stun > 0) v = 0;
      e.s += v * dt; e.tm -= dt; place(e);
      if (e.k === 'boss' && e.tm <= 0) { e.tm = 5; for (const o of [-14, 14]) spawn('mist', e.p, Math.max(0, e.s + o)); S.ev.push({ e: 'call', x: e.x, y: e.y }); }
      if (e.k === 'snuff' && e.tm <= 0) {
        if (e.lit) e.tm = 0.6;
        else { let b = null; S.tw.forEach((t, i) => { if (!t || t.off > 0) return; const q = Math.hypot(M.pads[i].x - e.x, M.pads[i].y - e.y); if (q < 85 && (!b || q < b[0])) b = [q, t, i]; }); e.tm = b ? 3.4 : 0.4; if (b) { b[1].off = 4; S.ev.push({ e: 'snuff', i: b[2], x: e.x, y: e.y }); } }
      }
      if (e.s >= e.len) { e.hp = 0; e.gone = true; S.lives -= e.k === 'boss' ? 99 : 1; S.ev.push({ e: 'leak', k: e.k }); }
    }
    S.tw.forEach((t, i) => { if (!t) return; if (t.off > 0) { t.off -= dt; return; } t.cd -= dt; if (t.cd <= 0) shoot(t, i); });
    S.en = S.en.filter(e => e.hp > 0);
    if (S.lives <= 0) { S.lives = 0; S.phase = 'lost'; S.ev.push({ e: 'lost' }); return; }
    if (!S.q.length && !S.en.length) {
      if (S.wave >= S.waves) { S.phase = 'won'; S.stars = S.lives >= S.max ? 3 : S.lives >= S.max * 0.6 ? 2 : 1; S.ev.push({ e: 'won' }); return; }
      const g = 30 + 6 * S.wave; S.oil += g; S.flash = 0;
      if (S.wave % 3 === 0) { const all = Object.keys(NW_BLESS).filter(k => !(k in NW_TOWERS) || S.tw.some(t => t && t.k === k)); S.picks = []; while (S.picks.length < 3) { const k = all[Math.floor(rnd() * all.length)]; if (!S.picks.includes(k)) S.picks.push(k); } S.phase = 'pick'; } else S.phase = 'prep';
      S.ev.push({ e: 'clear', g });
    }
  }
  S.step = dt => { while (dt > 1e-6) { const h = Math.min(1 / 60, dt); sub(h); dt -= h; } };
  return S;
}

/* ===== 畫面 ===== */
/* 素材(tools/nw_art.py):霧獸 4 x 2 格、每格 200,面向右;塔 5 格、每格 152 x 240,底座中心在 (76, 190);還沒載好時用程式畫的代替 */
const nwImg = n => { const i = new Image(); i.src = 'assets/nw_' + n + '.webp'; return i; };
const NW_IMG = { foes: nwImg('foes'), towers: nwImg('towers'), house: nwImg('house') }, nwOk = i => i.complete && i.naturalWidth > 0;
const NW_FI = Object.keys(NW_FOES), NW_TI = Object.keys(NW_TOWERS), NW_SIZE = { mist: 3.3, dash: 4.2, shell: 3.5, fly: 3.9, split: 3.2, snuff: 3.7, rage: 3.3, boss: 3.9 };
const NW_COL = { bow: '#ffd27a', fire: '#ff8a3d', ice: '#8fe4ff', bell: '#c9a4ff', net: '#7fe3b5' };
const NW_PERK = [[5, '起始燈油 +40', { oil: 40 }], [11, '光束寬度 +15%', { beam: 0.15 }], [17, '燈火 +2', { life: 2 }], [24, '所有塔傷害 +10%', { dmg: 0.1 }]];
const nwStars = () => { const a = store.get('nwStars', []); return NW_LEVELS.map((_, i) => (Array.isArray(a) && a[i]) || 0); };
const nwPerks = () => { const n = nwStars().reduce((a, b) => a + b, 0), p = {}; NW_PERK.forEach(([k, , v]) => { if (n >= k) Object.assign(p, v); }); return p; };

function nwArt() { // 所有東西都用畫的,座標以 (0, 0) 為中心
  const T = Math.PI * 2, A = {};
  const poly = (g, c, ...q) => { g.fillStyle = c; g.beginPath(); q.forEach(([x, y]) => g.lineTo(x, y)); g.closePath(); g.fill(); };
  const ball = (g, x, y, r, c0, c1) => { const q = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r); q.addColorStop(0, c0); q.addColorStop(1, c1); g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, T); g.fill(); };
  const oval = (g, x, y, a, b, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, 0, 0, T); g.fill(); };
  const line = (g, c, w, ...q) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); q.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
  A.pad = g => { oval(g, 0, 5, 17, 13, 'rgba(4,10,34,.45)'); oval(g, 0, 2, 16, 13, '#56607f'); oval(g, 0, -1, 16, 12.5, '#8b96b5'); oval(g, 0, -1, 12.5, 9.5, '#737ea0'); };
  A.tower = (g, k, lv, a, t, kick) => {
    if (nwOk(NW_IMG.towers)) {
      const s = 0.225 + lv * 0.012, w = 152 * s, h = 240 * s, i = NW_TI.indexOf(k);
      g.save();
      if (k === 'bow' && Math.cos(a) < 0) g.scale(-1, 1); // 弩箭轉向敵人那一邊
      g.translate((k === 'bow' ? -kick * 14 : 0), 2); if (k === 'bell' || k === 'net') g.rotate(Math.sin(t * 26) * kick * 0.35);
      g.drawImage(NW_IMG.towers, i * 152, 0, 152, 240, -w / 2, -h * 190 / 240, w, h);
      if (t > 0 && (k === 'fire' || k === 'ice' || kick > 0)) { g.globalCompositeOperation = 'lighter'; const y = { bow: -26, fire: -36, ice: -36, bell: -22, net: -26 }[k], r = k === 'fire' ? 13 + Math.sin(t * 11) * 2 : k === 'ice' ? 11 + Math.sin(t * 2.4) * 2 : 8 + kick * 60, q = g.createRadialGradient(0, y, 0, 0, y, r); q.addColorStop(0, NW_COL[k] + '80'); q.addColorStop(1, NW_COL[k] + '00'); g.fillStyle = q; g.fillRect(-r, y - r, r * 2, r * 2); }
      g.restore();
      if (lv >= 3) { g.strokeStyle = NW_COL[k]; g.lineWidth = lv === 4 ? 2.4 : 1.6; g.beginPath(); g.ellipse(0, 4, w * 0.44, w * 0.3, 0, 0, T); g.stroke(); }
      for (let i = 0; i < lv; i++) { g.fillStyle = '#ffe27a'; g.strokeStyle = '#3a2708'; g.lineWidth = 1; g.beginPath(); g.arc((i - (lv - 1) / 2) * 6.5, 13, 2.3, 0, T); g.fill(); g.stroke(); }
      return;
    }
    const s = 0.86 + lv * 0.07;
    g.save(); g.scale(s, s);
    ['#5a5148', '#6f6255', '#7d6a55', '#94784c'].slice(lv - 1, lv).forEach(c => { oval(g, 0, 3, 14, 10, 'rgba(0,0,0,.35)'); oval(g, 0, 1, 13.5, 10, c); oval(g, 0, -2, 12, 8.5, '#a8957c'); });
    if (lv >= 3) { g.strokeStyle = NW_COL[k]; g.lineWidth = 1.6; g.beginPath(); g.ellipse(0, -2, 12, 8.5, 0, 0, T); g.stroke(); }
    if (k === 'bow') { g.translate(0, -7); g.rotate(a); const p = kick * 26; g.strokeStyle = '#8a5a30'; g.lineWidth = 3.4; g.beginPath(); g.arc(-3, 0, 12, -1.15, 1.15); g.stroke(); line(g, '#f4ead2', 1, [2, -11], [-6 + p, 0], [2, 11]); line(g, '#6e4524', 4.5, [-10, 0], [8, 0]); line(g, '#ffe9b0', 2, [-6 + p, 0], [12, 0]); poly(g, '#ffd27a', [17, 0], [10, -3.6], [10, 3.6]); }
    else if (k === 'fire') { poly(g, '#3c3440', [-11, -8], [11, -8], [7, 2], [-7, 2]); oval(g, 0, -8, 11, 4, '#241c28'); for (let i = 0; i < 3; i++) { const h = 13 + Math.sin(t * 9 + i * 2) * 3 + lv, x = (i - 1) * 5; g.fillStyle = ['#ff6a2a', '#ffb23d', '#ff7d2e'][i]; g.beginPath(); g.moveTo(x - 5, -8); g.quadraticCurveTo(x - 4, -8 - h * 0.6, x + Math.sin(t * 7 + i) * 2, -8 - h); g.quadraticCurveTo(x + 5, -8 - h * 0.5, x + 5, -8); g.fill(); } oval(g, 0, -10, 3.5, 5, '#fff0b8'); }
    else if (k === 'ice') { const b = Math.sin(t * 2) * 1.2 - 4; poly(g, '#3f9fdc', [0, -24 + b], [8, -10 + b], [0, 2 + b], [-8, -10 + b]); poly(g, '#a9efff', [0, -24 + b], [0, 2 + b], [-8, -10 + b]); poly(g, '#ffffff', [0, -24 + b], [2.5, -12 + b], [-3, -10 + b]); poly(g, '#7fd2f7', [-10, -2], [-13, -12], [-6, -5]); poly(g, '#5bb7ea', [10, -2], [13, -12], [6, -5]); }
    else if (k === 'bell') { line(g, '#6b4a8c', 3, [-10, -1], [-10, -21], [10, -21], [10, -1]); g.save(); g.translate(0, -20); g.rotate(Math.sin(t * 24) * kick * 2.4); g.fillStyle = '#e3b04c'; g.beginPath(); g.moveTo(-8, 15); g.quadraticCurveTo(-6, 1, 0, 1); g.quadraticCurveTo(6, 1, 8, 15); g.fill(); line(g, '#fff0b0', 1.6, [-4, 12], [-2.5, 5]); oval(g, 0, 16, 2.6, 2.4, '#8c6420'); g.restore(); if (kick > 0) ball(g, 0, -10, 16, 'rgba(225,200,255,.8)', 'rgba(170,120,255,0)'); }
    else { line(g, '#7a5533', 3.4, [-9, 0], [-9, -17]); line(g, '#7a5533', 3.4, [9, 0], [9, -17]); g.strokeStyle = '#b5f3d6'; g.lineWidth = 1; for (let i = 0; i <= 4; i++) { const y = -16 + i * 3.3; g.beginPath(); g.moveTo(-9, y); g.quadraticCurveTo(0, y + 6 - kick * 40, 9, y); g.stroke(); const x = -9 + i * 4.5; g.beginPath(); g.moveTo(x, -15); g.lineTo(x, -1); g.stroke(); } ball(g, 0, -19, 4.5, '#ffb27a', '#d8562f'); }
    g.restore();
    for (let i = 0; i < lv; i++) { g.fillStyle = '#ffe27a'; g.strokeStyle = '#3a2708'; g.lineWidth = 1; g.beginPath(); g.arc((i - (lv - 1) / 2) * 6, 11, 2.2, 0, T); g.fill(); g.stroke(); }
  };
  const eyes = (g, x, y, d, r, c) => { g.fillStyle = c; g.shadowColor = c; g.shadowBlur = 6; [-d, d].forEach(o => { g.beginPath(); g.ellipse(x + o, y, r, r * 1.3, 0, 0, T); g.fill(); }); g.shadowBlur = 0; };
  A.foe = (g, k, r, t, e) => {
    if (nwOk(NW_IMG.foes)) {
      const fly = NW_FOES[k].fly, i = NW_FI.indexOf(k), z = r * NW_SIZE[k] * (k === 'rage' && e.lit ? 1.25 : 1), b = Math.sin(t * (fly ? 9 : 5) + e.id), c = Math.cos(e.dir);
      if (Math.abs(c) > 0.3) e.face = c < 0 ? -1 : 1; // 直走的時候維持原本的方向
      oval(g, 0, fly ? r * 2.3 : r * 1.1, r, r * 0.32, 'rgba(0,0,20,.35)');
      g.save(); g.scale(e.face || 1, 1); g.rotate(b * (fly ? 0.12 : 0.05)); g.scale(1 + b * 0.03, 1 - b * 0.03);
      g.drawImage(NW_IMG.foes, i % 4 * 200, Math.floor(i / 4) * 200, 200, 200, -z / 2, -z / 2 - r * 0.25 + b * (fly ? 2.5 : 1), z, z);
      g.restore();
      return;
    }
    const wob = Math.sin(t * 5 + e.id) * 1.2;
    if (!NW_FOES[k].fly) oval(g, 0, r * 0.85, r * 0.9, r * 0.32, 'rgba(0,0,20,.35)');
    const ghost = (c0, c1, h) => { const q = g.createLinearGradient(0, -r * h, 0, r); q.addColorStop(0, c0); q.addColorStop(1, c1); g.fillStyle = q; g.beginPath(); g.moveTo(-r, r * 0.7); g.bezierCurveTo(-r * 1.1, -r * h, r * 1.1, -r * h, r, r * 0.7); for (let i = 0; i < 4; i++) { const x = r - (i + 0.5) * r / 2; g.quadraticCurveTo(x + r * 0.1, r * (i % 2 ? 1.15 : 0.55) + wob, x - r / 4, r * 0.75); } g.fill(); };
    if (k === 'mist') { ghost('#dfe8ff', '#7d8fd0', 1.5); eyes(g, 0, -r * 0.15, r * 0.35, r * 0.15, '#2a2f66'); }
    else if (k === 'dash') { for (let i = 3; i; i--) { g.globalAlpha = 0.22; ball(g, -Math.cos(e.dir) * i * 6, -Math.sin(e.dir) * i * 6, r * (1 - i * 0.14), '#a6fff0', '#2bb8b0'); } g.globalAlpha = 1; ball(g, 0, 0, r, '#d8fff6', '#1f9c9c'); eyes(g, 0, -1, r * 0.36, r * 0.17, '#0b3b48'); }
    else if (k === 'shell') { for (const s of [-1, 1]) { line(g, '#b5533c', 3, [s * r * 0.7, r * 0.3], [s * r * 1.25, r * 0.65 + wob]); line(g, '#b5533c', 3, [s * r * 0.8, 0], [s * r * 1.35, -wob]); ball(g, s * r * 1.05, -r * 0.55, r * 0.34, '#ffab8c', '#b5432e'); } ball(g, 0, 0, r, e.lit ? '#ffd0b0' : '#9aa4c4', e.lit ? '#d35b3c' : '#444d72'); g.strokeStyle = 'rgba(20,20,50,.5)'; g.lineWidth = 1.4; for (const s of [0.45, 0.8]) { g.beginPath(); g.arc(0, r * 0.4, r * s, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); } eyes(g, 0, r * 0.45, r * 0.32, r * 0.13, '#ffe27a'); }
    else if (k === 'fly') { const f = Math.sin(t * 13 + e.id) * 0.6; oval(g, 0, r * 2, r * 0.7, r * 0.22, 'rgba(0,0,20,.25)'); for (const s of [-1, 1]) { g.save(); g.scale(s, 1); g.rotate(f * 0.5); poly(g, '#6a5aa8', [2, 0], [r * 1.7, -r * 0.9], [r * 1.5, -r * 0.1], [r * 1.9, r * 0.25], [r * 0.5, r * 0.5]); g.restore(); } ball(g, 0, 0, r * 0.75, '#a493e6', '#372d6e'); poly(g, '#ffb52e', [-2.6, r * 0.2], [2.6, r * 0.2], [0, r * 0.7]); eyes(g, 0, -r * 0.12, r * 0.3, r * 0.15, '#ffef9a'); }
    else if (k === 'split') { for (let i = -2; i <= 2; i++) line(g, 'rgba(255,170,230,.75)', 2, [i * r * 0.35, r * 0.2], [i * r * 0.35 + Math.sin(t * 5 + i) * 3, r * 1.15]); g.save(); g.beginPath(); g.rect(-r * 2, -r * 2, r * 4, r * 2.35); g.clip(); ball(g, 0, 0, r, '#ffe3f6', '#d558b4'); g.restore(); if (!e.small) line(g, 'rgba(140,30,110,.8)', 1.5, [0, -r], [-2, -r * 0.4], [2, 0], [0, r * 0.3]); eyes(g, 0, -r * 0.05, r * 0.42, r * 0.13, '#5a1650'); }
    else if (k === 'snuff') { ghost('#5f6690', '#23284f', 1.9); poly(g, '#3b4274', [-r * 0.9, -r * 0.5], [r * 0.9, -r * 0.5], [wob * 2, -r * 1.9]); eyes(g, 0, -r * 0.15, r * 0.34, r * 0.15, '#9ff3ff'); oval(g, 0, r * 0.3, r * 0.18, r * (0.14 + 0.12 * Math.abs(Math.sin(t * 3 + e.id))), '#0c1030'); }
    else if (k === 'rage') { const m = e.lit ? 1.35 : 1; for (let i = 0; i < 7; i++) { const a = i / 7 * T + t * 2, h = r * m * (1.3 + 0.2 * Math.sin(t * 11 + i)); poly(g, e.lit ? '#ff3a2a' : '#c43a4a', [Math.cos(a - 0.4) * r * 0.8, Math.sin(a - 0.4) * r * 0.8], [Math.cos(a) * h, Math.sin(a) * h], [Math.cos(a + 0.4) * r * 0.8, Math.sin(a + 0.4) * r * 0.8]); } ball(g, 0, 0, r * 0.9, '#ffc06a', '#a81f34'); line(g, '#3a0713', 2, [-r * 0.55, -r * 0.4], [-r * 0.12, -r * 0.18]); line(g, '#3a0713', 2, [r * 0.55, -r * 0.4], [r * 0.12, -r * 0.18]); eyes(g, 0, 0, r * 0.32, r * 0.13, '#3a0713'); }
    else { g.save(); g.scale(Math.cos(e.dir) < -0.1 ? -1 : 1, 1); poly(g, '#33427f', [-r * 1.1, 0], [-r * 1.9, -r * 0.75 + wob * 2], [-r * 1.6, 0], [-r * 1.9, r * 0.6 + wob * 2]); g.save(); g.scale(1.3, 1); ball(g, 0, 0, r, '#93a9ea', '#26326c'); g.restore(); g.save(); g.beginPath(); g.ellipse(0, 0, r * 1.3, r, 0, 0, T); g.clip(); oval(g, r * 0.2, r * 0.95, r * 1.2, r * 0.5, '#cfdcff'); g.restore(); poly(g, '#2b3870', [-r * 0.2, r * 0.3], [r * 0.3, r * 0.4], [-r * 0.4, r * 1.15 + wob]); oval(g, r * 0.75, -r * 0.12, 3, 4, '#fff2a0'); line(g, 'rgba(210,230,255,.7)', 2.4, [r * 0.1, -r], [r * 0.1 + wob, -r * 1.45]); g.restore(); }
  };
  A.house = (g, t, ang) => { // 燈塔本體(燈室在 (0, 0),石頭島的中心在下面 42)
    if (nwOk(NW_IMG.house)) { const w = 53, h = w * 330 / 240, f = 13 + Math.sin(t * 7) * 1; g.drawImage(NW_IMG.house, -w * 0.497, -h * 0.208, w, h); g.save(); g.globalCompositeOperation = 'lighter'; ball(g, 0, 0, f, 'rgba(255,235,160,.8)', 'rgba(255,190,80,0)'); g.restore(); return; }
    ball(g, 0, 20, 34, '#8c8068', '#3a3a52'); oval(g, 0, 17, 25, 15, '#7d9a62');
    poly(g, '#e9e2d4', [-8, 0], [8, 0], [12, 27], [-12, 27]); poly(g, '#c33f3f', [-9, 7], [9, 7], [10.2, 14], [-10.2, 14]); poly(g, '#c33f3f', [-11, 20], [11, 20], [12, 27], [-12, 27]); poly(g, 'rgba(30,20,60,.25)', [2, 0], [8, 0], [12, 27], [3, 27]);
    oval(g, 0, 0, 11, 4.5, '#39415f'); ball(g, 0, -6, 9, '#fffbe0', '#ffb93d'); line(g, '#39415f', 1.4, [-7, 0], [-7, -11]); line(g, '#39415f', 1.4, [7, 0], [7, -11]); poly(g, '#9c2f35', [-10, -11], [10, -11], [0, -21]); g.fillStyle = '#ffe27a'; g.beginPath(); g.arc(0, -22, 2, 0, T); g.fill();
  };
  return Object.assign(A, { ball, oval, line, poly });
}
const nwIcon = () => 'assets/nw_icon.webp';

/* ---------- 選關 ---------- */
function nightwatch() {
  resetView(); app.innerHTML = '';
  const st = nwStars(), sum = st.reduce((a, b) => a + b, 0), sv = store.get('nwSave', null), nx = NW_PERK.find(p => sum < p[0]), ok = i => i === 0 || st[i - 1] > 0;
  const d = el('div', 'screen nwsel');
  d.innerHTML = `<div class="nwhead"><button class="iconbtn nwback" aria-label="回首頁">${gl('back')}</button><h1>燈塔守夜人</h1><span class="nwsum">★ ${sum}</span></div>
    <p class="nwlead">${nx ? `再 ${nx[0] - sum} 顆星:${nx[1]}` : '燈塔強化全部解鎖'}</p>
    ${sv ? `<button class="btn big orange nwcont"><span class="bt">接著守夜<small>${sv.li < 0 ? '無盡長夜' : NW_LEVELS[sv.li].n}・第 ${sv.wave} 波打完</small></span></button>` : ''}
    <div class="nwgrid">${NW_LEVELS.map((L, i) => `<button class="nwlv${L.boss ? ' boss' : ''}" data-i="${i}" ${ok(i) ? '' : 'disabled'}><i>${i + 1}</i><b>${L.n}</b><span>${ok(i) ? [1, 2, 3].map(k => `<em class="${st[i] >= k ? 'on' : ''}">★</em>`).join('') : '未解鎖'}</span></button>`).join('')}</div>
    <button class="btn big blue nwend" ${st[4] ? '' : 'disabled'}><span class="bt">無盡長夜<small>${st[4] ? (recGet('nwEnd') ? `最高撐過 ${recGet('nwEnd')} 波` : '看你能撐幾波') : '通過第 5 關解鎖'}</small></span></button>
    <p class="nwperk">${NW_PERK.map(p => `<span class="${sum >= p[0] ? 'on' : ''}">★${p[0]} ${p[1]}</span>`).join('')}</p>`;
  app.appendChild(d);
  $('.nwback', d).addEventListener('click', () => home());
  $$('.nwlv', d).forEach(b => b.addEventListener('click', () => { SFX.tap(); nwPlay(+b.dataset.i); }));
  $('.nwend', d).addEventListener('click', () => { SFX.tap(); nwPlay(-1); });
  if (sv) $('.nwcont', d).addEventListener('click', () => { SFX.tap(); nwPlay(sv.li, sv); });
}

/* ---------- 守夜 ---------- */
function nwPlay(li, save) {
  resetView(); app.innerHTML = '';
  const S = nwCore(li, { perks: nwPerks(), save }), M = S.M, A = nwArt(), W = NW.W, H = NW.H, T = Math.PI * 2, FONT = 'Fredoka, "Noto Sans TC", sans-serif';
  const root = el('div', 'play play-nw');
  setTimeout(() => { root.style.animation = 'none'; root.style.opacity = 1; }, 450);
  root.innerHTML = `<div class="topbar"><button class="exit nwx" aria-label="回選關">✕</button><div class="nwstat"><span class="hp">燈火 <b></b></span><span class="oil">燈油 <b></b></span><span class="wv">第 <b></b> 波</span></div></div>
    <div class="stage"><div class="sin"></div></div>
    <div class="pad"><div class="nwinfo"></div><div class="nwshop"></div><div class="nwact"><button class="nwb flash"><b>聚光</b><i></i></button><button class="nwb go"></button><button class="nwb spd">1×</button></div></div>`;
  app.appendChild(root);
  const V = { root, me: 0 }, C = canvasStage(V, W / H), ctx = C.ctx, info = $('.nwinfo', root), shop = $('.nwshop', root), goB = $('.go', root), fB = $('.flash', root), spB = $('.spd', root);
  let now = 0, sel = null, arm = null, paused = false, speed = 1, drag = null, aiming = null, parts = [], fx = [], pops = [], shake = 0, dead = false, tipT = 0, tipTxt = '', white = 0;
  const seen = new Set(store.get('nwSeen', []));
  const keep = () => { if (S.phase === 'prep' || S.phase === 'pick') { if (S.wave > 0) store.set('nwSave', S.save()); } else if (S.phase === 'won' || S.phase === 'lost') store.set('nwSave', null); };

  // ---------- 先畫好的海面、淺灘、礁石 ----------
  const bg = document.createElement('canvas'); bg.width = W * 2; bg.height = H * 2;
  { const g = bg.getContext('2d'), r = nwRng(li * 31 + 5); g.scale(2, 2);
    const q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, '#1d4d74'); q.addColorStop(0.5, '#1f6680'); q.addColorStop(1, '#1b4a72'); g.fillStyle = q; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 46; i++) { const x = r() * W, y = r() * H, s = 30 + r() * 60; A.ball(g, x, y, s, r() < 0.5 ? 'rgba(90,190,200,.14)' : 'rgba(10,30,80,.16)', 'rgba(0,0,0,0)'); }
    for (let i = 0; i < 130; i++) { const x = r() * W, y = r() * H, w = 5 + r() * 10; g.strokeStyle = `rgba(200,240,255,${0.06 + r() * 0.12})`; g.lineWidth = 1.3; g.beginPath(); g.arc(x, y, w, 3.6, 5.6); g.stroke(); }
    const road = (w, c, dash) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.setLineDash(dash || []); M.paths.forEach(P => { g.beginPath(); P.pt.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }); g.setLineDash([]); };
    road(43, 'rgba(180,240,240,.16)'); road(37, 'rgba(210,250,245,.3)'); road(32, '#7f7a66'); road(28, '#b5a87f'); road(22, '#c4b78c');
    M.paths.forEach(P => { for (let s = 0; s < P.len; s += 9) { const [x, y] = nwPos(P, s); for (let k = 0; k < 3; k++) { g.fillStyle = ['rgba(90,80,60,.35)', 'rgba(255,245,210,.4)', 'rgba(70,110,110,.3)'][k]; g.beginPath(); g.ellipse(x + (r() - 0.5) * 26, y + (r() - 0.5) * 26, 0.8 + r() * 1.8, 0.7 + r(), r() * 3, 0, T); g.fill(); } } });
    for (let i = 0; i < 26; i++) { const c = Math.floor(r() * 9), w = Math.floor(r() * 14), x = c * 40 + 20 + (r() - 0.5) * 14, y = w * 40 + 20 + (r() - 0.5) * 14; if (M.road.has(c + ',' + w) || M.pads.some(p => Math.hypot(p.x - x, p.y - y) < 34) || Math.hypot(M.end.x - x, M.end.y - y) < 62) continue; const s = 5 + r() * 8; A.oval(g, x, y + s * 0.5, s * 1.5, s * 0.6, 'rgba(210,245,250,.28)'); A.ball(g, x, y, s, '#8b95ad', '#343d5c'); A.ball(g, x + s, y + 3, s * 0.6, '#7b86a2', '#2f3754'); }
    M.pads.forEach(p => { g.save(); g.translate(p.x, p.y); A.oval(g, 0, 5, 21, 15, 'rgba(200,245,250,.25)'); A.pad(g); g.restore(); });
  }
  const dark = document.createElement('canvas'); dark.width = W; dark.height = H;
  const glow = document.createElement('canvas'); glow.width = glow.height = 128; { const g = glow.getContext('2d'), q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, 'rgba(0,0,0,.95)'); q.addColorStop(0.5, 'rgba(0,0,0,.6)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); }

  // ---------- 下方面板 ----------
  Object.entries(NW_TOWERS).forEach(([k, t]) => { const b = el('button', 'nwt', `<i style="--i:${NW_TI.indexOf(k)}"></i><b>${t.n}</b><small>${t.cost}</small>`); b.dataset.k = k; shop.appendChild(b); });
  const build = (i, k) => { if (S.build(i, k)) { sel = null; return true; } SFX.bad(); say('燈油不夠,先打倒幾隻霧獸'); return false; };
  shop.addEventListener('pointerdown', e => { const b = e.target.closest('.nwt'); if (!b) return; e.preventDefault(); const k = b.dataset.k; if (sel != null && !S.tw[sel]) build(sel, k); else { arm = arm === k ? null : k; sel = null; SFX.tap(); } ui2(); });
  const say = t => { tipTxt = t; tipT = 3.2; };
  let last2 = '';
  function ui2() {
    const pr = S.phase === 'prep', nw = pr ? nwWave(li, S.wave + 1) : null, cn = {}; if (nw) nw.forEach(o => { cn[o.k] = (cn[o.k] || 0) + 1; });
    const t = sel != null ? S.tw[sel] : null;
    const key = [S.lives, S.oil, S.wave, S.phase, sel, arm, paused, speed, t && t.lv, Math.ceil(S.flash), tipT > 0 ? tipTxt : ''].join('|');
    if (key === last2) return; last2 = key;
    $('.hp b', root).textContent = S.lives; $('.oil b', root).textContent = S.oil; $('.wv b', root).textContent = S.endless ? Math.max(1, S.wave) : `${Math.max(1, S.wave)}/${S.waves}`;
    $$('.nwt', shop).forEach(b => { b.classList.toggle('poor', S.oil < NW_TOWERS[b.dataset.k].cost); b.classList.toggle('on', arm === b.dataset.k); });
    if (t) info.innerHTML = `<span><b>${NW_TOWERS[t.k].n} ${t.lv} 級</b> ${t.lv < NW.MAXLV ? '拖到另一座同級的塔上就會合成' : '已經是最高級'}</span><button class="nwsell">賣掉 +${S.sell(t)}</button>`;
    else if (tipT > 0) info.textContent = tipTxt;
    else if (sel != null) info.innerHTML = '<span>選一種塔蓋在這裡</span>';
    else if (arm) info.innerHTML = `<span><b>${NW_TOWERS[arm].n}</b> ${NW_TOWERS[arm].d}。點石台蓋下去</span>`;
    else if (pr) info.innerHTML = `<span>第 ${S.wave + 1} 波:${Object.entries(cn).map(([k, n]) => `${NW_FOES[k].n}×${n}`).join('、')}</span>`;
    else info.innerHTML = '<span>按住海面拖曳,轉動燈塔的光束</span>';
    goB.textContent = pr ? '開始這一波' : paused ? '繼續' : '暫停'; goB.classList.toggle('hot', pr || paused);
    spB.textContent = speed + '×'; fB.classList.toggle('rdy', S.phase === 'wave' && S.flash <= 0); $('i', fB).textContent = S.flash > 0 ? Math.ceil(S.flash) + ' 秒' : S.phase === 'wave' ? '可以用了' : '';
  }
  info.addEventListener('pointerdown', e => { if (e.target.closest('.nwsell')) { e.preventDefault(); S.drop(sel); sel = null; } });
  const meet = () => { const k = nwWave(li, S.wave).map(o => o.k).find(x => !seen.has(x)); if (k) { seen.add(k); store.set('nwSeen', [...seen]); say(`${NW_FOES[k].n}:${NW_FOES[k].tip}`); tipT = 7; } };
  goB.addEventListener('pointerdown', e => { e.preventDefault(); if (S.phase === 'prep') { keep(); S.next(); paused = false; arm = null; sel = null; meet(); } else if (S.phase === 'wave') { paused = !paused; SFX.tap(); } });
  spB.addEventListener('pointerdown', e => { e.preventDefault(); speed = speed === 1 ? 2 : speed === 2 ? 3 : 1; SFX.tap(); });
  fB.addEventListener('pointerdown', e => { e.preventDefault(); if (!paused) S.burst(); });
  $('.nwx', root).addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); nightwatch(); });
  keyCtl(C.cv, { ' ': [() => S.burst()], Enter: [() => { if (S.phase === 'prep') { keep(); S.next(); meet(); } }], p: [() => { paused = !paused; }] });

  // ---------- 棋盤上的手勢:點石台、拖塔、按住拖曳轉光束 ----------
  const at = e => { const r = C.cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]; };
  const padAt = (x, y, r) => { let b = -1, d = r; M.pads.forEach((p, i) => { const q = Math.hypot(p.x - x, p.y - y); if (q < d) { d = q; b = i; } }); return b; };
  const turn = (x, y) => { S.aim = Math.atan2(y - M.eye.y, x - M.eye.x); };
  C.cv.addEventListener('pointerdown', e => {
    e.preventDefault(); try { C.cv.setPointerCapture(e.pointerId); } catch (err) { /* 合成的事件沒有 pointerId */ }
    const [x, y] = at(e), i = padAt(x, y, 21);
    if (i >= 0 && S.tw[i]) drag = { i, x, y, x0: x, y0: y, on: false };
    else if (i >= 0) aiming = { pad: i, x0: x, y0: y };
    else { sel = null; aiming = { pad: -1 }; turn(x, y); }
  });
  C.cv.addEventListener('pointermove', e => {
    const [x, y] = at(e);
    if (drag) { drag.x = x; drag.y = y; if (Math.hypot(x - drag.x0, y - drag.y0) > 9) drag.on = true; }
    else if (aiming) { if (aiming.pad >= 0 && Math.hypot(x - aiming.x0, y - aiming.y0) > 12) aiming.pad = -1; if (aiming.pad < 0) turn(x, y); }
  });
  const up = e => {
    if (drag) { const d = drag; drag = null; if (!d.on) { sel = sel === d.i ? null : d.i; arm = null; SFX.tap(); } else { const j = padAt(d.x, d.y, 27); if (j >= 0 && j !== d.i && !S.drag(d.i, j)) { SFX.bad(); say(S.tw[d.i].k === S.tw[j].k && S.tw[j].lv === NW.MAXLV ? '已經是最高級了' : '要同一種、同一級的塔才能合成'); } sel = null; } }
    else if (aiming && aiming.pad >= 0 && e.type === 'pointerup') { const i = aiming.pad; if (arm) { build(i, arm); if (S.oil < NW_TOWERS[arm].cost) arm = null; } else { sel = sel === i ? null : i; SFX.tap(); } }
    aiming = null;
  };
  C.cv.addEventListener('pointerup', up); C.cv.addEventListener('pointercancel', up);

  // ---------- 事件 → 聲音和特效 ----------
  const lastS = {}; const snd = (k, gap, fn) => { if (now - (lastS[k] || -9) > gap) { lastS[k] = now; fn(); } };
  const spark = (x, y, n, col, v) => { for (let i = 0; i < n && parts.length < 220; i++) { const a = Math.random() * T, q = v * (0.3 + Math.random()); parts.push({ x, y, vx: Math.cos(a) * q, vy: Math.sin(a) * q, t: 0, life: 0.3 + Math.random() * 0.4, col, r: 1.2 + Math.random() * 2.2 }); } };
  function on(v) {
    const p = v.i != null ? M.pads[v.i] : null;
    if (v.e === 'build') { spark(p.x, p.y, 10, '#ffe9b0', 70); beep(300, 0.07, 'triangle', 0.12); beep(450, 0.1, 'triangle', 0.1, 0.06); }
    else if (v.e === 'merge') { const lv = S.tw[v.i].lv; spark(p.x, p.y, 22, NW_COL[S.tw[v.i].k], 130); fx.push({ k: 'ring', x: p.x, y: p.y, t: 0, life: 0.5, col: NW_COL[S.tw[v.i].k] }); pops.push({ s: lv + ' 級!', x: p.x, y: p.y - 24, t: 0, col: '#ffe27a' }); [0, 4, 7].forEach((n, i) => beep(440 * Math.pow(2, (n + lv * 2) / 12), 0.12, 'triangle', 0.12, i * 0.06)); buzz(20); }
    else if (v.e === 'move') { beep(260, 0.07, 'triangle', 0.1); spark(p.x, p.y, 6, '#ffffff', 50); }
    else if (v.e === 'sell') { pops.push({ s: '+' + v.g, x: p.x, y: p.y - 10, t: 0, col: '#ffd27a' }); beep(700, 0.06, 'sine', 0.1); }
    else if (v.e === 'bow') { fx.push({ k: 'shot', x: p.x, y: p.y - 7, to: v.pts[0], t: 0, life: 0.09, lv: v.lv }); snd('bow', 0.07, () => beep(620, 0.03, 'triangle', 0.035)); }
    else if (v.e === 'ice') { fx.push({ k: 'ice', x: v.pts[0][0], y: v.pts[0][1], t: 0, life: 0.35 }); snd('ice', 0.12, () => beep(1500, 0.07, 'sine', 0.035)); }
    else if (v.e === 'bell') { fx.push({ k: 'zap', pts: [[p.x, p.y - 14], ...v.pts], t: 0, life: 0.22 }); snd('bell', 0.15, () => { beep(880, 0.3, 'sine', 0.06); beep(1760, 0.18, 'sine', 0.03); }); }
    else if (v.e === 'net') { fx.push({ k: 'net', x: v.pts[0][0], y: v.pts[0][1], t: 0, life: 0.9, r: 26 + 3 * v.lv }); snd('net', 0.2, () => beep(210, 0.1, 'triangle', 0.08)); }
    else if (v.e === 'die') { spark(v.x, v.y, v.k === 'boss' ? 60 : 8, { mist: '#cfdcff', dash: '#a6fff0', shell: '#ffab8c', fly: '#a493e6', split: '#ffb0e4', snuff: '#9ff3ff', rage: '#ff9a5a', boss: '#dfe8ff' }[v.k], v.k === 'boss' ? 240 : 90); if (pops.length < 24) pops.push({ s: '+' + v.g, x: v.x, y: v.y - 8, t: 0, col: '#ffd27a', sm: 1 }); snd('die', 0.05, () => beep(240 + Math.random() * 90, 0.08, 'square', 0.03)); if (v.k === 'boss') { shake = 0.7; white = 0.6; SFX.win(); buzz([60, 40, 120]); } }
    else if (v.e === 'snuff') { fx.push({ k: 'zap', pts: [[v.x, v.y], [p.x, p.y]], t: 0, life: 0.3, dark: 1 }); beep(180, 0.25, 'sine', 0.09); }
    else if (v.e === 'leak') { shake = 0.4; pops.push({ s: v.k === 'boss' ? '燈塔倒了…' : '燈火 -1', x: M.end.x, y: M.end.y - 72, t: 0, col: '#ff8a8a' }); beep(120, 0.3, 'square', 0.08); buzz(90); }
    else if (v.e === 'flash') { white = 0.85; shake = 0.15; beep(1200, 0.35, 'sine', 0.12); beep(600, 0.4, 'triangle', 0.1); buzz(40); }
    else if (v.e === 'call') { fx.push({ k: 'ring', x: v.x, y: v.y, t: 0, life: 0.6, col: '#cfe0ff' }); beep(90, 0.5, 'sine', 0.14); }
    else if (v.e === 'wave') { fx.push({ k: 'title', s: S.endless ? `第 ${v.w} 波` : v.w === S.waves ? '最後一波!' : `第 ${v.w} 波`, t: 0, life: 1.5 }); SFX.go(); }
    else if (v.e === 'clear') { pops.push({ s: `守住了 +${v.g}`, x: W / 2, y: H * 0.45, t: 0, col: '#ffe27a' }); SFX.good(); speed === 3 && (speed = 2); keep(); if (S.phase === 'pick') setTimeout(pickView, 700); }
    else if (v.e === 'won' || v.e === 'lost') { keep(); setTimeout(() => endView(v.e === 'won'), v.e === 'won' ? 1100 : 900); }
    if (['build', 'merge', 'move', 'sell'].includes(v.e)) keep();
  }
  function pickView() {
    if (!C.alive() || S.phase !== 'pick') return;
    C.overlay(`<div class="nwt1">選一個強化</div>${S.picks.map(k => `<button class="nwpick" data-k="${k}"><b>${NW_BLESS[k][0]}</b><small>${NW_BLESS[k][1]}</small></button>`).join('')}`);
    $$('.nwpick', C.ov).forEach(b => b.addEventListener('click', () => { S.pick(b.dataset.k); C.ov.classList.remove('on'); SFX.join(); keep(); }));
  }
  function endView(win) {
    if (!C.alive()) return;
    let nb = false; const done = win ? S.wave : S.wave - 1;
    if (S.endless) nb = recBest('nwEnd', done, true);
    else if (win) { const a = nwStars(); nb = S.stars > a[li]; a[li] = Math.max(a[li], S.stars); store.set('nwStars', a); }
    if (win || nb) { SFX.win(); confetti(); } else SFX.bad();
    C.overlay(`<div class="nwt1">${win ? '天亮了!' : S.endless ? '長夜漫漫…' : '燈火熄了…'}</div>
      ${win ? `<div class="nwst">${[1, 2, 3].map(k => `<em class="${S.stars >= k ? 'on' : ''}">★</em>`).join('')}</div>` : ''}
      <div class="small">${S.endless ? `撐過 <b>${done}</b> 波${nb ? ',新紀錄!' : ''}` : win ? `剩下 <b>${S.lives}</b> / ${S.max} 燈火${S.stars < 3 ? ',一隻都不放過就有三顆星' : ''}` : `守到第 <b>${S.wave}</b> / ${S.waves} 波`} · 打倒 ${S.kills} 隻</div>
      ${win && li < NW_LEVELS.length - 1 ? '<button class="btn green nwnext"><span class="bt">下一關</span></button>' : ''}<button class="btn ${win ? 'blue' : 'green'} nwre"><span class="bt">再守一次</span></button><button class="btn white sm nwout"><span class="bt">選關</span></button>`);
    const h = (q, f) => { const b = $(q, C.ov); if (b) b.addEventListener('click', f); };
    h('.nwnext', () => nwPlay(li + 1)); h('.nwre', () => nwPlay(li)); h('.nwout', nightwatch);
  }

  // ---------- 畫圖 ----------
  const txt = (s, x, y, z, c) => { ctx.font = `900 ${z}px ${FONT}`; ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.lineWidth = z * 0.22; ctx.strokeStyle = 'rgba(10,14,44,.9)'; ctx.strokeText(s, x, y); ctx.fillStyle = c; ctx.fillText(s, x, y); };
  const cone = (g, w, far) => { g.beginPath(); g.moveTo(M.eye.x, M.eye.y); g.arc(M.eye.x, M.eye.y, far, S.ang - w, S.ang + w); g.closePath(); };
  function draw() {
    C.size(W);
    ctx.save(); if (shake > 0) ctx.translate((Math.random() - 0.5) * shake * 14, (Math.random() - 0.5) * shake * 14);
    ctx.drawImage(bg, 0, 0, W, H);
    ctx.lineWidth = 1.4; for (let i = 0; i < 16; i++) { const x = (i * 97 + now * 5) % (W + 40) - 20, y = (i * 173) % H + Math.sin(now * 0.8 + i) * 4; ctx.strokeStyle = `rgba(220,248,255,${0.1 + 0.08 * Math.sin(now * 1.3 + i)})`; ctx.beginPath(); ctx.arc(x, y, 9, 3.7, 5.5); ctx.stroke(); }
    if (S.phase === 'prep') M.paths.forEach(P => { for (let s = (now * 38) % 46; s < P.len; s += 46) { const [x, y] = nwPos(P, s), [u, v] = nwPos(P, s + 4); ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(v - y, u - x)); ctx.strokeStyle = 'rgba(255,250,220,.75)'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-3, -5); ctx.lineTo(3, 0); ctx.lineTo(-3, 5); ctx.stroke(); ctx.restore(); } });
    const hot = drag && drag.on ? padAt(drag.x, drag.y, 27) : -1;
    M.pads.forEach((p, i) => {
      const can = drag && drag.on ? (i === drag.i ? 0 : S.canMerge(drag.i, i) ? 2 : S.tw[i] ? 0 : 1) : !S.tw[i] && (arm || sel === i) ? 1 : 0;
      if (can) { ctx.strokeStyle = can === 2 ? '#ffe27a' : 'rgba(255,255,255,.85)'; ctx.lineWidth = hot === i ? 4 : 2.2; ctx.beginPath(); ctx.ellipse(p.x, p.y, 19 + Math.sin(now * 6) * 1.5, 15 + Math.sin(now * 6) * 1.2, 0, 0, T); ctx.stroke(); }
    });
    const who = sel != null && S.tw[sel] ? sel : drag && drag.on ? drag.i : -1; // 射程圈
    if (who >= 0 && S.tw[who]) { const p = who === sel ? M.pads[who] : hot >= 0 ? M.pads[hot] : drag, t = S.tw[who]; ctx.fillStyle = NW_COL[t.k] + '26'; ctx.strokeStyle = NW_COL[t.k]; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(p.x, p.y, S.range(t), 0, T); ctx.fill(); ctx.stroke(); }
    else if (sel != null && arm == null) { ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.setLineDash([4, 6]); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(M.pads[sel].x, M.pads[sel].y, 90, 0, T); ctx.stroke(); ctx.setLineDash([]); }
    // 塔、怪、燈塔依前後順序畫
    const L = [];
    M.pads.forEach((p, i) => { const t = S.tw[i]; if (t && !(drag && drag.on && drag.i === i)) L.push([p.y, () => { const b = Math.min(1, (S.t - t.born) * 6 + (paused || S.phase !== 'wave' ? now - (t.seen = t.seen ?? now) : 0) * 6), s = b < 1 ? 0.5 + b * 0.5 : 1; ctx.save(); ctx.translate(p.x, p.y - 2); ctx.scale(s, s); if (t.off > 0) ctx.globalAlpha = 0.55; A.tower(ctx, t.k, t.lv, t.a, t.off > 0 ? 0 : now, t.kick || 0); ctx.globalAlpha = 1; if (t.off > 0) txt('熄', 0, -10, 13, '#a9c4ff'); ctx.restore(); }]); });
    S.en.forEach(e => L.push([e.y + (NW_FOES[e.k].fly ? 40 : 0), () => { const dx = e.x - (e.px ?? e.x), dy = e.y - (e.py ?? e.y); if (Math.abs(dx) + Math.abs(dy) > 0.02) e.dir = Math.atan2(dy, dx); e.dir = e.dir || 0; e.px = e.x; e.py = e.y; ctx.save(); ctx.translate(e.x, e.y); if (e.hurt > 0) ctx.scale(1.08, 0.94); A.foe(ctx, e.k, e.r, e.root > 0 || e.stun > 0 ? 0 : now, e); if (e.slow > 0) { ctx.globalAlpha = 0.35; A.oval(ctx, 0, 0, e.r * 1.1, e.r * 1.1, '#8fe4ff'); ctx.globalAlpha = 1; } if (e.root > 0) { ctx.strokeStyle = '#b5f3d6'; ctx.lineWidth = 1.4; for (let k = -1; k <= 1; k++) { ctx.beginPath(); ctx.ellipse(0, 0, e.r * 1.15, e.r * 0.5, k, 0, T); ctx.stroke(); } } ctx.restore(); }]));
    L.push([M.end.y + 12, () => { ctx.save(); ctx.translate(M.eye.x, M.eye.y); A.house(ctx, now, S.ang); ctx.restore(); }]);
    L.sort((a, b) => a[0] - b[0]).forEach(q => q[1]());
    // 夜色:整片壓暗,光束、燈塔、塔的周圍挖亮
    const g = dark.getContext('2d'), w = S.beamW(); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, H); g.fillStyle = `rgba(7,11,42,${S.phase === 'won' ? 0.08 : 0.44})`; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'destination-out';
    for (const [k, a] of [[1.35, 0.35], [1, 0.6], [0.6, 0.6]]) { g.fillStyle = `rgba(0,0,0,${a})`; cone(g, w * k, 700); g.fill(); }
    g.drawImage(glow, M.end.x - 85, M.end.y - 105, 170, 170); M.pads.forEach((p, i) => { if (S.tw[i] && !(S.tw[i].off > 0)) { const r = 46 + S.tw[i].lv * 6; g.globalAlpha = 0.75; g.drawImage(glow, p.x - r, p.y - r - 4, r * 2, r * 2); g.globalAlpha = 1; } });
    ctx.drawImage(dark, 0, 0, W, H);
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; const q = ctx.createRadialGradient(M.eye.x, M.eye.y, 6, M.eye.x, M.eye.y, 420); q.addColorStop(0, 'rgba(255,226,140,.62)'); q.addColorStop(0.35, 'rgba(255,214,120,.26)'); q.addColorStop(1, 'rgba(255,205,110,.1)'); ctx.fillStyle = q; cone(ctx, w, 700); ctx.fill(); cone(ctx, w * 0.55, 700); ctx.globalAlpha = 0.5; ctx.fill(); ctx.restore();
    S.en.forEach(e => { if (e.hp >= e.max && e.k !== 'boss') return; const bw = e.k === 'boss' ? 58 : 20, y = e.y - e.r - (e.k === 'boss' ? 16 : 8); ctx.fillStyle = 'rgba(8,10,34,.8)'; ctx.fillRect(e.x - bw / 2 - 1, y - 1, bw + 2, 5); ctx.fillStyle = e.lit ? '#ffd84a' : '#ff7d7d'; ctx.fillRect(e.x - bw / 2, y, bw * Math.max(0, e.hp / e.max), 3); });
    fx.forEach(f => {
      const k = f.t / f.life;
      if (f.k === 'shot') { const x = f.x + (f.to[0] - f.x) * k, y = f.y + (f.to[1] - f.y) * k, a = Math.atan2(f.to[1] - f.y, f.to[0] - f.x); A.line(ctx, '#fff0c0', 1.6 + f.lv * 0.5, [x, y], [x - Math.cos(a) * 11, y - Math.sin(a) * 11]); }
      else if (f.k === 'ice') { ctx.globalAlpha = 1 - k; ctx.strokeStyle = '#c4f3ff'; ctx.lineWidth = 2.4; for (let i = 0; i < 6; i++) { const a = i * T / 6; ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.x + Math.cos(a) * 32 * k, f.y + Math.sin(a) * 32 * k); ctx.stroke(); } ctx.globalAlpha = 1; }
      else if (f.k === 'zap') { ctx.globalAlpha = 1 - k; for (const [c, lw] of f.dark ? [['#4a5590', 5], ['#9ff3ff', 1.5]] : [['#a970ff', 5], ['#f6ecff', 1.8]]) { ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.beginPath(); f.pts.forEach(([x, y], i) => { if (!i) return ctx.moveTo(x, y); const [u, v] = f.pts[i - 1]; for (let j = 1; j < 4; j++) ctx.lineTo(u + (x - u) * j / 4 + (Math.random() - 0.5) * 9, v + (y - v) * j / 4 + (Math.random() - 0.5) * 9); ctx.lineTo(x, y); }); ctx.stroke(); } ctx.globalAlpha = 1; }
      else if (f.k === 'net') { const s = f.r * Math.min(1, k * 5); ctx.globalAlpha = Math.min(1, (1 - k) * 2); ctx.strokeStyle = '#b5f3d6'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(f.x, f.y, s, 0, T); for (let i = -2; i <= 2; i++) { const o = i * s / 2.6, h = Math.sqrt(s * s - o * o); ctx.moveTo(f.x + o, f.y - h); ctx.lineTo(f.x + o, f.y + h); ctx.moveTo(f.x - h, f.y + o); ctx.lineTo(f.x + h, f.y + o); } ctx.stroke(); ctx.globalAlpha = 1; }
      else if (f.k === 'ring') { ctx.globalAlpha = 1 - k; ctx.strokeStyle = f.col; ctx.lineWidth = 5 * (1 - k) + 0.5; ctx.beginPath(); ctx.arc(f.x, f.y, 14 + k * 44, 0, T); ctx.stroke(); ctx.globalAlpha = 1; }
    });
    parts.forEach(p => { ctx.globalAlpha = 1 - p.t / p.life; ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, T); ctx.fill(); }); ctx.globalAlpha = 1;
    pops.forEach(p => { ctx.globalAlpha = Math.min(1, (1 - p.t) * 3); txt(p.s, p.x, p.y - p.t * 24, p.sm ? 11 : 17, p.col); }); ctx.globalAlpha = 1;
    if (drag && drag.on && S.tw[drag.i]) { const t = S.tw[drag.i]; ctx.save(); ctx.translate(drag.x, drag.y - 14); ctx.scale(1.2, 1.2); A.tower(ctx, t.k, t.lv, t.a, now, 0); ctx.restore(); }
    fx.forEach(f => { if (f.k !== 'title') return; const k = f.t / f.life, s = k < 0.12 ? 0.5 + k * 4.2 : 1; ctx.save(); ctx.globalAlpha = Math.min(1, (1 - k) * 4); ctx.translate(W / 2, H * 0.4); ctx.scale(s, s); txt(f.s, 0, 0, 38, '#ffe9b0'); ctx.restore(); });
    if (white > 0) { ctx.globalAlpha = white * 0.6; ctx.fillStyle = '#fff3cf'; cone(ctx, w * 1.6, 800); ctx.fill(); ctx.globalAlpha = 1; }
    if (paused) { ctx.fillStyle = 'rgba(8,12,40,.18)'; ctx.fillRect(0, 0, W, H); txt('暫停中,可以慢慢蓋塔', W / 2, 30, 17, '#ffffff'); }
    ctx.restore();
  }
  let last = performance.now();
  const loop = () => {
    if (!C.alive()) return;
    const t = performance.now(), dt = Math.min(0.05, (t - last) / 1000); last = t; now += dt;
    if (!paused) { S.step(dt * (S.phase === 'wave' ? speed : 1)); if (S.phase === 'wave' && S.tw.some(q => q && q.k === 'fire' && q.kick > 0)) snd('fire', 0.5, () => beep(90 + Math.random() * 30, 0.1, 'sawtooth', 0.02)); }
    S.ev.splice(0).forEach(on);
    shake = Math.max(0, shake - dt); white = Math.max(0, white - dt * 1.8); tipT = Math.max(0, tipT - dt);
    parts.forEach(p => { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.94; p.vy *= 0.94; }); parts = parts.filter(p => p.t < p.life);
    fx.forEach(f => { f.t += dt; }); fx = fx.filter(f => f.t < f.life); pops.forEach(p => { p.t += dt; }); pops = pops.filter(p => p.t < 1);
    ui2(); draw(); requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  document.addEventListener('visibilitychange', function v() { if (!C.alive()) return document.removeEventListener('visibilitychange', v); if (document.hidden && S.phase === 'wave') paused = true; });
  if (S.phase === 'pick') pickView();
  else if (li === 0 && !save && !nwStars()[0]) { C.overlay('<div class="nwt1">守住燈塔</div><div class="small">1. 點石台,再選一種塔蓋下去<br>2. 按住海面拖曳,轉動<b>光束</b>。被照到的霧獸走得慢、傷得重<br>3. 把<b>同樣的塔拖在一起</b>就會合成升級<br>4. 危急時按「聚光」,光束裡的敵人全部定住</div><button class="btn green nwok"><span class="bt">開始守夜</span></button>'); $('.nwok', C.ov).addEventListener('click', () => { C.ov.classList.remove('on'); SFX.tap(); }); }
  if (window.NWTEST) window.NWTEST.S = S;
}
