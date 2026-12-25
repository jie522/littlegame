// 貓咪日常的數值測試:node tools/cat_sim.mjs   一天來兩次、每次做一輪照顧,看幾天升級、長大
import * as K from '../catlife_core.js';
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗', m); } };
for (const [nm, k] of [['認真', 1], ['隨便', 0.35]]) {
  let t = new Date(2026, 0, 5, 9).getTime(); const S = K.adopt('咪咪', 'ragdoll', t, () => 0.3), L = [];
  for (let d = 0; d < 30; d++) for (const h of [9, 20]) {
    t = new Date(2026, 0, 5 + d, h).getTime(); K.away(S, t); for (const [s] of K.STATS) ok(S[s] >= 5 && S[s] <= 100 && isFinite(S[s]), `${s}=${S[s]}`);
    if (S.food < 80) { S.bowlF = 100; while (K.eat(S, 'food', 0.1)); K.love(S, 'feed', 8); K.did(S, 'feed'); } if (S.water < 85) { S.bowlW = 100; while (K.eat(S, 'water', 0.1)); K.love(S, 'water', 4); K.did(S, 'water'); }
    for (let i = 0; i < 40 * k; i++) { K.tick(S, 1); K.love(S, 'pet', 0.5); K.did(S, 'pet'); } for (let i = 0; i < 16 * k; i++) { K.love(S, 'brush', 0.6); K.did(S, 'brush'); S.clean = Math.min(100, S.clean + 2.5); }
    for (let i = 0; i < 9 * k; i++) { K.tick(S, 8, { run: 1 }); K.love(S, 'play', 2.5); K.did(S, 'play'); } if (S.fish > 0) { S.fish--; K.love(S, 'treat', 6); K.did(S, 'treat'); } K.did(S, 'photo');
    for (const q of S.day.t) K.claim(S, q);
    if (h === 20 && [0, 1, 2, 4, 6, 9, 13, 20, 29].includes(d)) L.push(`第${d + 1}天 Lv${S.lv} ${K.stage(S)}${S.grow | 0}`);
  }
  console.log(nm, L.join(' | '), '魚乾', S.fish);
}
const S = K.adopt('a', 'orange', 0, () => 0.99); K.away(S, 1e12); for (const [s] of K.STATS) ok(S[s] >= 12, '離開很久 ' + s + S[s]); ok(K.like(S, 'belly') < 0, 'belly'); S.lv = 10; ok(K.has(S, 'gold') && K.love(S, 'pet', 999) === 0, 'lv10');
{ const q = K.adopt('b', 'orange', 0, () => 0.5); q.fish = 10; ok(!K.buy(q, 'bed', 'shark', 12) && q.fish === 10, '魚乾不夠還是買到'); ok(K.buy(q, 'nook', 'bear', 10) && q.fish === 0 && K.owns(q, 'nook', 'bear'), '買不到'); q.fish = 99; ok(!K.buy(q, 'nook', 'bear', 10) && q.fish === 99, '重複扣款'); }
{ let n = 0, d = 0; for (let i = 0; i < 60; i++) { const t0 = 1.7e12 + i * 7.7e6, a = K.adopt('病', 'orange', t0, () => 0.5), b = K.adopt('病', 'orange', t0, () => 0.5); for (let q = 0; q < 60; q++) { const t = t0 + q * 864e5 + 36e5; const x = K.sick(a, t), y = K.sick(b, t + 5e6); if (K.dayKey(t) === K.dayKey(t + 5e6)) ok(x === y, '兩支手機算的不一樣'); d++; if (x) { n++; ok(q >= 3, '太早生病'); K.treated(a, t); K.treated(b, t); ok(K.dose(a, t) === 1 && K.dose(a, t + 1) === 0 && K.dose(a, t + K.DOSE) === 2 && !a.ill, '吃藥'); b.ill = 0; b.hl = a.hl; } } } ok(n / 60 > 3 && n / 60 < 9, '生病次數 ' + n / 60); console.log('60 天平均生病', (n / 60).toFixed(1), '次'); }
{ const t0 = 1.75e12, a = K.adopt('窗', 'orange', t0); a.lv = 2; ok(K.strayNow(a, t0 + 864e5) === -1, '流浪貓太早來'); let n = 0; for (let d = 3; d < 20; d++) { const t = t0 + d * 864e5, s = K.strayNow(a, t); if (s < 0) continue; ok(s === n, '劇情順序'); K.strayDone(a, true, ['brown'], t); ok(K.strayNow(a, t + 1e3) === -1, '一天只有一段'); n++; } ok(n === 6 && a.sty.t === 6 && a.sty.c === 'brown', '六段劇情 ' + n); }
{ // 節日:2027–2030 的日期、期間、撞期
  const T = (y, m, d) => new Date(y, m - 1, d, 12).getTime(), at = (y, m, d) => K.festNow(T(y, m, d))?.id || ''; ok(at(2027, 1, 27) === '' && at(2027, 1, 28) === 'spring' && at(2027, 2, 12) === 'spring' && at(2027, 2, 13) === 'lantern' && at(2027, 2, 22) === 'lantern' && at(2027, 2, 23) === '', '春節和元宵的期間'); ok(at(2027, 6, 2) === 'dragon' && at(2027, 6, 11) === 'dragon' && at(2027, 6, 12) === '' && at(2027, 9, 15) === 'moon', '端午中秋');
  for (let y = 2027; y < 2036; y++) for (const id in K.FEST) { const t = K.festDay(id, y); ok(t > 0 && new Date(t).getFullYear() === y, `${y} ${id} 沒有日期`); const n = K.festNow(t + 432e5); ok(n && n.id === id && n.d === 0, `${y} ${id} 當天不對`); }
  ok(at(2026, 12, 25) === 'xmas' && at(2026, 12, 27) === 'xmas' && at(2026, 12, 28) === 'newyear' && at(2027, 1, 2) === 'newyear' && at(2027, 1, 3) === '', '聖誕接跨年'); ok(K.festNow(T(2027, 1, 1)).key === 'newyear2026' && K.festNow(T(2026, 12, 31)).key === 'newyear2026', '跨年前後要算同一次'); ok(at(2027, 8, 12) === '' && at(2027, 8, 13) === 'ghost' && at(2027, 8, 18) === '' && at(2027, 10, 24) === 'hween', '中元和萬聖');
  ok(K.festNow(T(2029, 2, 28))?.quiet === true, '和平紀念日要安靜'); ok(K.festNext('moon', T(2027, 9, 16)) === new Date(2028, 9, 3).getTime(), '下一次中秋');
}
console.log(bad ? bad + ' 個錯' : '全部通過'); process.exit(bad ? 1 : 0);
