/* 忙翻天食堂:檢查每一關的地圖,再讓電腦隊友真的玩一遍。node tools/cook_test.mjs [--par] */
import * as K from '../cook_core.js';
const par = process.argv.includes('--par'), only = process.argv.find(a => /^\d+$/.test(a)), bad = [], say = (l, m) => bad.push(`${l.w + 1}-${l.i % 5 + 1} ${l.n}:${m}`);
export function play(li, n, sk = 1, seed = 7) { const G = K.newGame(li, [0, 1, 2, 3].slice(0, n), seed); G.bots = G.ps.map(() => ({})); let falls = 0; while (!G.over) { G.ps.forEach((p, i) => K.bot(G, p, G.bots[i], sk)); K.step(G, 1 / 30); for (const f of G.fx) if (f[0] === 'fall' || f[0] === 'hit') falls++; const m = JSON.stringify(K.snap(G)); G.size = Math.max(G.size || 0, m.length); G.sum = (G.sum || 0) + m.length; } return { c: G.coins, ok: G.ok, miss: G.miss, falls, burns: G.burns, size: G.size, G }; }
const out = [];
for (const l of K.LEVELS) { if (only && +only !== l.i + 1) continue;
  if (l.map.some(r => r.length !== l.W)) { say(l, '每一列不一樣長 ' + l.map.map(r => r.length)); continue; }
  const s = l.map.join(''), need = new Set(l.menu.flatMap(r => K.REC[r].t)); if ((s.match(/@/g) || []).length < 4) say(l, '出生點不夠'); for (const c of 'BVT') if (!s.includes(c)) say(l, '少了 ' + c); if (s.includes('S') !== s.includes('D')) say(l, '水槽和髒盤子要一起');
  for (const t of need) { const k = l.cr.indexOf(t.slice(0, 2)); if (k < 0 || !s.includes('abcdefgh'[k])) say(l, '沒有食材 ' + t); const h = t.slice(-1), ck = t.length > 2 && Object.entries(K.COOKER).find(([, v]) => v.k === h && !(t.length === 3 && h === 'c')); if (ck && !s.includes(ck[0])) say(l, '沒有 ' + ck[1].n); }
  l.cr.forEach((c, k) => { if (![...need].some(t => t.startsWith(c))) say(l, '多餘的食材 ' + c); if (!s.includes('abcdefgh'[k])) say(l, '地圖沒有食材箱 ' + c); }); for (const c of 'xy') { const n = s.split(c).length - 1; if (n && n !== 2) say(l, '傳送門要成對'); }
  const row = [2, 3, 4].map(n => { const a = [1, 2, 3].map(q => play(l.i, n, 1, q * 11)); return { c: Math.round(a.reduce((x, y) => x + y.c, 0) / 3), ok: a.map(x => x.ok).join('/'), miss: a.map(x => x.miss).join('/'), f: a.map(x => x.falls).join('/'), b: a.map(x => x.burns).join('/'), size: Math.max(...a.map(x => x.size)) }; });
  out[l.i] = row[0].c; console.log(`${l.w + 1}-${l.i % 5 + 1} ${l.n.padEnd(8, ' ')}`, row.map((x, k) => `${k + 2}人 ${x.c}元 出${x.ok} 漏${x.miss} 跌${x.f} 焦${x.b}`).join(' | ')); if (!par && row.some((x, k) => x.c < K.goals(l.i, k + 2)[1])) say(l, '電腦隊友拿不到兩顆星'); if (Math.max(...row.map(x => x.size)) > 6000) say(l, '快照太大'); }
if (par) console.log('PAR = [' + out.join(', ') + ']'); console.log(bad.length ? bad.join('\n') : '全部通過'); process.exitCode = bad.length ? 1 : 0;
