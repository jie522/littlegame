/* 貓咪日常:去房東家玩。和三隻狗的感情、每天的次數、里程碑(tools/cat_visit_test.mjs 會跑) */
export const ACTS = { hi: ['碰鼻子', 4], pet: ['摸摸狗狗', 1], ball: ['丟球', 4], tag: ['追追跑', 5], tug: ['拔河', 5], snack: ['點心時間', 4], nap: ['一起睡', 6], ride: ['騎吐司', 3] };
export const HEART = [15, 45, 90], MILE = [[2, '小魚乾 +3', 3], [4, '小魚乾 +5', 5], [6, '唐草領巾', 0], [9, '小魚乾 +10', 10]], NEED = { nap: 1, ride: 2 }; // 里程碑:三隻狗加起來幾顆心;NEED:要和吐司幾顆心才能玩
export const ll = S => { const q = S.ll || (S.ll = { f: { g: 0, s: 0, w: 0 }, dy: '', n: {}, v: 0, ms: 0 }); q.f.w = q.f.w || 0; return q; }; // 棉花是後來才搬來的,舊的存檔要補
export const hearts = (S, d) => HEART.filter(v => ll(S).f[d] >= v).length, total = S => hearts(S, 'g') + hearts(S, 's') + hearts(S, 'w');
export function visit(S, day) { const q = ll(S), first = q.dy !== day; if (first) { q.dy = day; q.n = {}; q.v++; S.fish += 2; } return first; } // 每天第一次去:房東送小魚乾
export function bond(S, act, dogs, k = 1) { // 一天裡同一件事做越多次,加得越少;回傳有沒有多一顆心、里程碑
  const q = ll(S), n = q.n[act] = (q.n[act] || 0) + 1, w = ACTS[act][1] * k * (act === 'pet' ? (n <= 8 ? 1 : 0) : n <= 2 ? 1 : n <= 4 ? 0.4 : 0), up = []; for (const d of dogs) { const a = hearts(S, d); q.f[d] = Math.min(100, q.f[d] + w); if (hearts(S, d) > a) up.push(d); }
  let gift = null; const m = MILE[q.ms]; if (m && total(S) >= m[0]) { q.ms++; S.fish += m[2]; gift = m; } return { up, gift };
}
export const can = (S, act) => hearts(S, 'g') >= (NEED[act] || 0);
