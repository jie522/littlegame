/* 貓咪日常:小花園和才藝大賽的規則(不碰畫面,node tools/cat_hobby_test.mjs 會測)
   S.gd 是共用的:p 三個花盆、al 種成功過的次數、fix 哪一天把土填回去;S.sw 也是共用的:lg 晉級到第幾場、tp 拿過的獎盃、dy 哪一天領過參加獎、hi 最高分 */
import { dayKey, stars, skill } from './catlife_core.js';
const H = 36e5, num = v => (typeof v === 'number' && isFinite(v) ? v : 0), cl = (v, a, b) => Math.max(a, Math.min(b, v)), hash = (...a) => { let h = 2166136261; for (const v of a) { h = Math.imul(h ^ v, 16777619); h = Math.imul(h ^ (h >>> 13), 3266489917); } return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/* ---------- 小花園:只種對貓安全的植物。土是濕的時候才會長,乾了就停下來等你,不會枯死 ---------- */
export const PLANTS = { // n 名稱、h 要長幾小時、c 種子幾個小魚乾、y 收成幾個、lv 要幾級、t 收成時牠的反應
  grass: { n: '貓草', h: 2, c: 1, y: 2, lv: 1, t: '牠馬上咬了一口,毛都順了' }, nip: { n: '貓薄荷', h: 5, c: 1, y: 3, lv: 1, t: '牠聞了一下,開始在地上打滾' }, sun: { n: '向日葵', h: 9, c: 2, y: 5, lv: 2, t: '牠跟著花盤一起轉頭' }, berry: { n: '草莓', h: 14, c: 2, y: 6, lv: 3, t: '牠只對葉子有興趣' },
  gerb: { n: '非洲菊', h: 20, c: 3, y: 8, lv: 4, t: '牠用鼻子碰了碰花瓣' }, rose: { n: '玫瑰', h: 26, c: 3, y: 9, lv: 5, t: '牠叼著一朵走過來,說是送你的' }, blue: { n: '藍莓', h: 34, c: 4, y: 11, lv: 6, t: '牠把掉下來的一顆當球玩' }, pump: { n: '小南瓜', h: 46, c: 5, y: 15, lv: 7, t: '牠坐到南瓜上,說這是新椅子' },
};
export const PK = Object.keys(PLANTS), WET = 12 * H, POTS = 3;
export const gd = S => { const q = S.gd || {}; return { p: { ...q.p }, al: { ...q.al }, fix: { ...q.fix } }; };
export function pot(S, i, now = Date.now()) { // 現在這盆的樣子:長了多少(0–1)、還濕多久(小時)、有沒有被挖
  const q = S.gd?.p?.[i]; if (!q || !PLANTS[q.k]) return null; const g = num(q.g) + Math.max(0, Math.min(now, num(q.w)) - num(q.t)) / H, need = PLANTS[q.k].h, r = cl(g / need, 0, 1), wet = Math.max(0, (num(q.w) - now) / H);
  return { k: q.k, g, r, wet, ripe: r >= 1, left: Math.max(0, need - g), dug: r < 1 && now - num(q.b) > 3 * H && hash(dayKey(now), i, 7) < 0.3 && S.gd.fix?.[i] !== dayKey(now) };
}
export function plant(S, i, k, now = Date.now()) { const q = gd(S), a = PLANTS[k]; if (q.p[i] || !a || S.lv < a.lv || S.fish < a.c) return false; S.fish -= a.c; q.p[i] = { k, g: 0, t: now, w: now + WET, b: now }; S.gd = q; return true; }
export function water(S, i, now = Date.now()) { const o = pot(S, i, now); if (!o || o.ripe || o.wet > 8) return false; const q = gd(S); q.p[i] = { ...q.p[i], g: o.g, t: now, w: now + WET }; S.gd = q; return true; }
export function refill(S, i, now = Date.now()) { const o = pot(S, i, now); if (!o || !o.dug) return false; const q = gd(S); q.p[i] = { ...q.p[i], g: o.g + 1, t: now }; q.fix[i] = dayKey(now); S.gd = q; return true; } // 填回去:多長一小時
export function harvest(S, i, now = Date.now()) { const o = pot(S, i, now); if (!o || !o.ripe) return null; const q = gd(S), first = !q.al[o.k]; q.p[i] = 0; q.al[o.k] = num(q.al[o.k]) + 1; S.gd = q; const fish = PLANTS[o.k].y + (first ? 2 : 0); S.fish += fish; return { k: o.k, first, fish, all: first && PK.every(k => q.al[k]) }; }
export const gardenDo = (S, now = Date.now()) => [0, 1, 2].filter(i => { const o = pot(S, i, now); return o && (o.ripe || o.dug || !o.wet); }).length; // 幾盆要照顧

/* ---------- 才藝大賽:五場,第一名才能晉級。分數 = 時機 + 才藝熟練度 + 評審喜好 + 打扮 + 心情 ---------- */
export const MOVES = { five: '揮手', spin: '轉圈圈', roll: '翻肚肚', bang: '裝倒', leap: '跳高高' };
export const LEAGUE = [ // n 名稱、g 三個對手大概幾分、sp 指針速度、f 第一次拿冠軍的小魚乾、r 對手
  { n: '巷口才藝會', g: [62, 78, 92], sp: 0.8, f: 4, r: ['早餐店的胖胖', '三樓的雪球', '水溝蓋阿黑'] }, { n: '社區貓咪日', g: [80, 98, 112], sp: 0.95, f: 6, r: ['管理員的橘子', '會開門的豆花', '里長家的虎斑'] },
  { n: '城市才藝賽', g: [96, 114, 128], sp: 1.1, f: 8, r: ['咖啡店店長', '書店的逗號', '舞蹈教室的扭扭'] }, { n: '全國總決賽', g: [110, 126, 140], sp: 1.25, f: 10, r: ['冠軍常客金寶', '高山貓雲朵', '海邊的船長'] }, { n: '世界貓咪盃', g: [122, 138, 150], sp: 1.4, f: 15, r: ['巴黎的香頌', '紐約的披薩', '神秘的月亮貓'] },
];
export const SLOT = { hat: '帽子', eye: '眼鏡', neck: '脖子的配件', back: '背上的配件' };
export const sw = S => { const q = S.sw || {}; return { lg: cl(num(q.lg), 0, 4), tp: { ...q.tp }, dy: num(q.dy), hi: { ...q.hi } }; };
export const judge = (lg, now = Date.now()) => { const k = dayKey(now), m = Object.keys(MOVES), s = Object.keys(SLOT); return { m: m[Math.floor(hash(k, lg, 1) * m.length)], s: s[Math.floor(hash(k, lg, 2) * s.length)] }; }; // 評審今天喜歡什麼
export const mStars = (S, k) => (k === 'leap' ? (S.lv >= 8 ? 3 : S.lv >= 5 ? 2 : 1) : stars(S, k));
export const zone = (S, k) => 0.07 + 0.02 * mStars(S, k); // 「完美」那一段有多寬(從中間往兩邊算,整條是 0–1)
export const rate = (S, k, x) => { const d = Math.abs(x - 0.5), z = zone(S, k); return d <= z ? 2 : d <= z * 2.4 ? 1 : 0; };
export function moveScore(S, k, x, J, used) { const r = rate(S, k, x); let p = [8, 20, 30][r] + mStars(S, k) * 4; if (r && J.m === k) p += 8; if (used.includes(k)) p = Math.round(p * 0.6); return { r, p, dup: used.includes(k) }; }
export const dressed = (S, J) => (S.wear && S.wear[J.s] ? 10 : 0), moodPt = S => Math.round(cl(S.mood, 0, 100) / 10);
export function showEnd(S, lg, pts, J, now = Date.now(), r = Math.random) {
  const L = LEAGUE[lg], q = sw(S), k = dayKey(now), me = pts + dressed(S, J) + moodPt(S), T = [{ n: S.name, p: me, me: 1 }, ...L.r.map((n, i) => ({ n, p: L.g[i] + Math.floor(r() * 7) - 3 }))].sort((a, b) => b.p - a.p || (a.me ? -1 : 1)), at = T.findIndex(t => t.me) + 1; let fish = 0; const N = [];
  if (q.dy !== k) { q.dy = k; fish += at === 1 ? 3 : at === 2 ? 2 : 1; } const first = at === 1 && !q.tp[lg]; if (first) { q.tp[lg] = 1; fish += L.f; if (lg < 4) { q.lg = Math.max(q.lg, lg + 1); N.push(`可以參加「${LEAGUE[lg + 1].n}」了`); } }
  q.hi[lg] = Math.max(num(q.hi[lg]), me); S.sw = q; S.fish += fish; return { T, at, me, fish, first, N, champ: first && lg === 4 };
}
export const practise = (S, k) => { if (k !== 'leap') (S.tr = S.tr || {})[k] = skill(S, k) + 1; }; // 上台也算練習
