// 燈塔守夜人的自動試玩:node tools/nw_sim.js [tune]
//   good  = 會玩的人(懂得合成、光束照對目標、會用聚光)  dark = 只蓋塔、不轉光束  casual = 光束亂照最前面的、反應慢
//   加上 tune 會找出每關的血量倍率(NW_HP):會玩的人剛好能過、會掉一兩顆燈火
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(process.env.NWSRC || path.join(__dirname, '..', 'nightwatch.js'), 'utf8').split('/* ===== 畫面 ===== */')[0];
const N = new Function(src + ';return { NW, NW_TOWERS, NW_FOES, NW_LEVELS, NW_HP, nwCore, nwPos, nwWave };')();
function play(li, kind, hp, maxWave, noise) {
  const S = N.nwCore(li, { hp }), M = S.M, rnd = (a => () => (a = (a * 16807) % 2147483647) / 2147483647)(noise + 11);
  const cov = (i, r) => { let n = 0; M.paths.forEach(P => { for (let s = 0; s < P.len; s += 12) { const [x, y] = N.nwPos(P, s); if (Math.hypot(x - M.pads[i].x, y - M.pads[i].y) < r) n++; } if (N.NW_LEVELS[li < 0 ? 7 : li].foes.includes('fly') && r > 89) { const [x0, y0] = N.nwPos(P, 0); for (let k = 0; k <= 1; k += 0.05) if (Math.hypot(x0 + (M.end.x - x0) * k - M.pads[i].x, y0 + (M.end.y - y0) * k - M.pads[i].y) < r) n += 1.5; } }); return n; };
  const C = {}; for (const k in N.NW_TOWERS) C[k] = M.pads.map((_, i) => cov(i, N.NW_TOWERS[k].r));
  const want = kind === 'casual' ? { bow: 5, fire: 3, ice: 1, bell: 1, net: 1 } : { bow: 5, fire: 4, ice: 2, bell: 4, net: 1.2 };
  function shop() {
    for (let g = 0; g < 40; g++) {
      let done = false; // 先合成(留在覆蓋比較多的那一格)
      for (let a = 0; a < S.tw.length && !done; a++) for (let b = 0; b < S.tw.length && !done; b++) if (S.canMerge(a, b)) { const k = S.tw[a].k; C[k][a] > C[k][b] ? S.drag(b, a) : S.drag(a, b); done = true; }
      if (done) continue;
      const v = {}; for (const k in want) v[k] = 0; S.tw.forEach(t => { if (t) v[t.k] += t.paid / N.NW_TOWERS[t.k].cost; });
      const k = Object.keys(want).sort((x, y) => (v[x] + rnd() * 0.6) / want[x] - (v[y] + rnd() * 0.6) / want[y])[0];
      if (S.oil < N.NW_TOWERS[k].cost) return;
      const free = M.pads.map((_, i) => i).filter(i => !S.tw[i]).sort((a, b) => C[k][b] - C[k][a]);
      if (!free.length) return;
      S.build(free[kind === 'casual' ? Math.floor(rnd() * Math.min(5, free.length)) : 0], k);
    }
  }
  let think = 0, T = 0;
  while (T < 60 * 60) {
    if (S.phase === 'won' || S.phase === 'lost' || S.wave > maxWave) break;
    if (S.phase === 'pick') { const pr = ['bell', 'bow', 'burn', 'wide', 'fire', 'loot', 'rich', 'flash', 'life', 'ice', 'net']; S.pick(kind === 'casual' ? S.picks[Math.floor(rnd() * 3)] : S.picks.slice().sort((a, b) => pr.indexOf(a) - pr.indexOf(b))[0]); continue; }
    if (S.phase === 'prep') { shop(); S.next(); continue; }
    think -= 0.05;
    if (think <= 0) {
      think = kind === 'good' ? 0.35 : 0.9; shop();
      if (kind !== 'dark' && S.en.length) {
        const val = e => { const left = (e.len - e.s) / e.v, f = 1 / (6 + left); return kind === 'casual' ? f : e.k === 'rage' ? -1.4 * f : f * ({ shell: 2.2, boss: 3, snuff: 1.8, dash: 1.3 }[e.k] || 1); };
        let b = null; S.en.forEach(e => { const a = Math.atan2(e.y - M.end.y, e.x - M.end.x); let v = 0; S.en.forEach(q => { let d = Math.atan2(q.y - M.end.y, q.x - M.end.x) - a; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) < S.beamW()) v += val(q); }); if (!b || v > b[0]) b = [v, a]; });
        S.aim = b[1];
        if (S.flash <= 0 && (kind === 'good' ? S.en.some(e => e.len - e.s < 90) : rnd() < 0.05)) S.burst();
      }
    }
    S.step(0.05); S.ev.length = 0; T += 0.05;
  }
  return { win: S.phase === 'won', wave: S.wave, lost: S.max - S.lives, stars: S.stars || 0, T, pads: M.pads.length };
}
const R = (li, kind, hp, n, mw) => { const a = []; for (let i = 0; i < n; i++) a.push(play(li, kind, hp, mw || 99, i * 37 + 1)); return { win: a.filter(x => x.win).length / n, lost: a.reduce((s, x) => s + x.lost, 0) / n, wave: a.reduce((s, x) => s + x.wave, 0) / n, T: a.reduce((s, x) => s + x.T, 0) / n, pads: a[0].pads }; };
const only = process.argv[3] ? process.argv[3].split(',').map(Number) : N.NW_LEVELS.map((_, i) => i);
if (process.argv[2] === 'tune') {
  const goal = [0.2, 0.8, 1.4, 1.8, 2.2, 2.2, 2.6, 2.8, 3, 3.2]; // 會玩的人平均掉幾顆燈火
  only.forEach(li => { let a = 0.4, b = 6; for (let k = 0; k < 9; k++) { const m = (a + b) / 2, r = R(li, 'good', m, 6); r.lost < goal[li] ? a = m : b = m; } console.log(li, a.toFixed(2)); });
} else only.forEach(li => { const f = x => `${Math.round(x.win * 100)}%/掉${x.lost.toFixed(1)}/到${x.wave.toFixed(1)}波`; const g = R(li, 'good', 0, 10); console.log(`第${li + 1}關 石台${g.pads} ${Math.round(g.T)}秒 | 會玩 ${f(g)} | 亂照 ${f(R(li, 'casual', 0, 10))} | 不照 ${f(R(li, 'dark', 0, 10))}`); });
module.exports = { play };
