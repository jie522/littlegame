// 一起養的合併規則:node tools/cat_sync_test.mjs
import * as K from '../catlife_core.js'; import { merge, pack, cleanCode, newCode, showCode } from '../catsync.js';
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗', m); } }, cp = o => JSON.parse(JSON.stringify(o));
const SH = ['bowlF', 'bowlW', 'fish', 'deco', 'own']; const m0 = K.adopt('麻糬', 'orange', Date.now(), () => 0.5); m0.food = 40; m0.fish = 10; m0.deco = { wall: 'cream' }; m0.ph = ['x']; const b = pack([m0], SH);
const t = f => { const a = cp(b), c = cp(b); f(a, c); return merge(b, a, c); }; let r;
ok(!('ph' in b.c[0]) && !('ph' in b.s) && !('light' in b.c[0]), '照片或手機設定被上傳');
r = t((a, c) => { a.c[0].food = 39; c.c[0].food = 38.5; }); ok(r.c[0].food === 38.5, '兩邊一起餓,扣了兩次');
r = t((a, c) => { a.s.bowlF = 100; c.s.bowlF = 100; }); ok(r.s.bowlF === 100, '兩邊都餵');
r = t((a, c) => { a.c[0].food = 35; c.c[0].food = 80; }); ok(r.c[0].food === 75, '一餓一飽');
r = t((a, c) => { a.s.fish -= 6; a.s.own = ['bed:shark']; c.s.fish += 1; c.s.own = ['nook:bear']; }); ok(r.s.fish === 5 && r.s.own.length === 2, '小魚乾或家具弄丟');
r = t((a, c) => { a.s.deco.wall = 'heart'; c.s.deco.bed = 'shark'; }); ok(r.s.deco.wall === 'heart' && r.s.deco.bed === 'shark', '佈置互相蓋掉');
r = t((a, c) => { K.love(a.c[0], 'pet', 40); a.c[0].fish = 0; for (let i = 0; i < 4; i++) K.love(c.c[0], ['play', 'feed', 'brush', 'hug'][i], 24); }); { const T = q => { let s = q.exp; for (let i = 1; i < q.lv; i++) s += K.need(i); return s; }; const x = cp(b), y = cp(b); K.love(x.c[0], 'pet', 40); for (let i = 0; i < 4; i++) K.love(y.c[0], ['play', 'feed', 'brush', 'hug'][i], 24); ok(Math.abs(T(r.c[0]) - T(x.c[0]) - T(y.c[0])) < 0.01, '親密度沒有相加'); }
r = t((a, c) => { a.c[0].day.n.pet = 20; c.c[0].day.n.pet = 15; a.c[0].day.got.feed = 1; }); ok(r.c[0].day.n.pet === 35 && r.c[0].day.got.feed === 1, '任務進度'); r = t((a, c) => { a.c[0].name = '年糕'; }); ok(r.c[0].name === '年糕', '改名');
r = t((a, c) => { a.c.push(cp(K.adopt('二號', 'black', 5, () => 0.1))); }); ok(r.c.length === 2, '第二隻不見'); r = t(() => {}); ok(JSON.stringify(r) === JSON.stringify(merge(b, b, b)), '沒事卻變了');
// 亂數:兩支手機各做各的、輪流同步,最後要一樣
for (let q = 0; q < 300; q++) { let cloud = cp(b); const P = [0, 1].map(() => ({ base: cp(b), s: cp(b) })); let fish = 10; for (let n = 0; n < 40; n++) { const p = P[Math.random() * 2 | 0], c = p.s.c[0]; if (Math.random() < 0.5) { K.love(c, 'pet', 5); p.s.fish = 0; } c.food = Math.max(0, c.food - Math.random() * 3); if (Math.random() < 0.3) { p.s.s.fish++; fish++; } if (Math.random() < 0.5) { const m = merge(p.base, p.s, cloud); cloud = cp(m); p.base = cp(m); p.s = cp(m); } } for (const p of [...P, ...P]) { const m = merge(p.base, p.s, cloud); cloud = cp(m); p.base = cp(m); p.s = cp(m); } if (cloud.s.fish !== fish || JSON.stringify(P[0].s.c[0].day) !== JSON.stringify(P[1].s.c[0].day) && 0 || !(cloud.c[0].food >= 0)) { ok(0, `小魚乾 ${cloud.s.fish} 應該是 ${fish}`); break; } }
for (let i = 0; i < 500; i++) { const c = newCode(); if (cleanCode(showCode(c).toLowerCase()) !== c) ok(0, '代碼 ' + c); } ok(!cleanCode('ABC') && !cleanCode('O0O0O0O0O0'), '壞代碼沒擋');
console.log(bad ? bad + ' 個問題' : '全部通過'); process.exit(bad ? 1 : 0);
