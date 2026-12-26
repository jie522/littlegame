// 房東家的規則:node tools/cat_visit_test.mjs
import * as V from '../catvisit_core.js'; let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗', m); } };
{ const S = { fish: 0 }; ok(V.visit(S, 'a') && S.fish === 2 && !V.visit(S, 'a') && S.fish === 2 && V.visit(S, 'b'), '每天第一次'); }
{ const S = { fish: 0 }; ok(!V.can(S, 'nap') && !V.can(S, 'ride') && V.can(S, 'tag'), '一開始不能睡、不能騎'); let d = 0; const g = []; while (V.total(S) < 6 && d < 60) { V.visit(S, 'd' + d++); for (const a of ['hi', 'ball', 'tag', 'snack']) { const r = V.bond(S, a, ['g', 's']); if (r.gift) g.push(r.gift[1]); } } console.log('每天玩四樣,', d, '天和兩隻都三顆心'); ok(d >= 4 && d <= 12, '太快或太慢'); ok(g.length === 3 && S.ll.ms === 3, '里程碑各拿一次'); ok(V.can(S, 'ride'), '可以騎'); }
{ const S = { fish: 0 }; V.visit(S, 'a'); for (let i = 0; i < 200; i++) { V.bond(S, 'pet', ['g']); V.bond(S, 'tug', ['s']); } ok(V.hearts(S, 'g') === 0 && S.ll.f.s < 45, '一天刷不滿'); }
console.log(bad ? bad + ' 個錯' : '全部通過'); process.exit(bad ? 1 : 0);
