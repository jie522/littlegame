/* =========================================================
   貓咪日常:養成的規則(不碰畫面,可以用 node tools/cat_sim.mjs 測)
   五個狀態 0–100:飽足、水分、清潔、精神、心情;離開時會慢慢下降,但有下限(不會生病也不會離開)
   親密度 1–10 級,每級解鎖東西;照顧牠會長大:幼貓 → 少年貓 → 成貓
   ========================================================= */
export const STATS = [['food', '飽足'], ['water', '水分'], ['clean', '清潔'], ['energy', '精神'], ['mood', '心情']];
export const LV = ['初次見面', '有點好奇', '慢慢熟悉', '好朋友', '很信任你', '形影不離', '最喜歡你', '家人', '心靈相通', '一輩子的家人'];
export const UNLOCK = { 2: ['ball', '玩具:毛線球'], 3: ['hug', '可以抱抱了'], 4: ['laser', '玩具:雷射筆'], 5: ['belly', '願意讓你摸肚子'], 6: ['shake', '學會握手'], 7: ['red', '紅色鈴鐺項圈'], 8: ['blue', '藍色鈴鐺項圈'], 9: ['green', '綠色鈴鐺項圈'], 10: ['gold', '金色鈴鐺項圈'] };
export const COLLAR = { red: '#c23b36', blue: '#2f64a8', green: '#2f8a5c', gold: '#d9a63a' };
export const TRAITS = { cling: ['黏人', '喜歡待在你旁邊'], wild: ['活潑', '一看到玩具就衝'], lazy: ['愛睡', '隨時都能睡著'], foodie: ['貪吃', '聽到飯碗聲就來'], proud: ['傲嬌', '假裝不在意,其實很在意'], shy: ['害羞', '一開始離你遠遠的,熟了就很黏'], chatty: ['話多', '什麼事都要跟你說'], curious: ['好奇', '常常湊過來看你在做什麼'], gentle: ['溫柔', '脾氣好,很容易呼嚕'], naughty: ['調皮', '會突然暴衝,教才藝要多點耐心'] };
export const TASKS = { feed: ['餵牠吃飽一次', 1], water: ['讓牠喝水', 1], pet: ['摸摸牠 40 秒', 40], brush: ['梳毛 15 秒', 15], play: ['陪牠玩,抓到玩具 6 次', 6], photo: ['幫牠拍一張照片', 1], treat: ['給牠吃一個小魚乾', 1], talk: ['跟牠聊天 3 次', 3], trick: ['才藝表演成功 2 次', 2] };
const cl = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
export const dayKey = t => { const d = new Date(t); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
export const need = lv => 50 + 45 * lv; // 從 lv 升到 lv + 1 要的親密度
export const has = (S, k) => Object.entries(UNLOCK).some(([l, u]) => u[0] === k && S.lv >= +l);
export const age = S => cl(S.grow / 100, 0, 1);
export const stage = S => S.grow < 35 ? '幼貓' : S.grow < 80 ? '少年貓' : '成貓';

export function adopt(name, coat, now = Date.now(), r = Math.random) {
  const tk = Object.keys(TRAITS); const S = { v: 1, name, coat, trait: tk[Math.floor(r() * tk.length)], born: now, last: now, food: 55, water: 60, clean: 70, energy: 85, mood: 60, bowlF: 0, bowlW: 40, lv: 1, exp: 0, grow: 0, fish: 3, collar: '', light: 'auto', q: -1, day: null, days: 0 };
  newDay(S, now); return S;
}
export function newDay(S, now) { // 每天三個小任務(照日期決定)
  const k = dayKey(now); if (S.day && S.day.k === k) return false;
  const ks = Object.keys(TASKS), out = []; let h = k * 2654435761 >>> 0; while (out.length < 3) { h = (Math.imul(h, 1664525) + 1013904223) >>> 0; const t = ks[(h >>> 8) % ks.length]; if (!out.includes(t)) out.push(t); }
  S.day = { k, t: out, n: {}, got: {}, love: {}, grow: 0 }; S.days++; return true;
}
export function away(S, now = Date.now()) { // 回來時:算離開多久;會自己喝水、睡覺
  const h = cl((now - S.last) / 3.6e6, 0, 24 * 60); S.last = now; const lo = (k, d, f) => { if (S[k] > f) S[k] = Math.max(f, S[k] - d * h); };
  const eat = Math.min(S.bowlF, h * 5); S.bowlF -= eat; S.food = cl(S.food + eat * 0.6); const dr = Math.min(S.bowlW, h * 6); S.bowlW -= dr; S.water = cl(S.water + dr * 0.6);
  lo('food', 3.6, 12); lo('water', 4, 15); lo('clean', 1.1, 20); lo('mood', 1.5, 30); S.energy = cl(S.energy + h * 14); const nd = newDay(S, now); return { h, nd };
}
export function tick(S, dt, o = {}) { // 在一起的時候:每秒的變化(o.sleep 睡覺、o.run 在跑)
  const m = dt / 60, dn = (k, d, f) => { if (S[k] > f) S[k] = Math.max(f, S[k] - d * m); };
  dn('food', o.run ? 1.6 : 0.5, 8); dn('water', o.run ? 2 : 0.6, 8); dn('clean', o.run ? 0.7 : 0.15, 12); if (o.sleep) S.energy = cl(S.energy + 14 * m); else dn('energy', o.run ? 9 : 0.5, 6);
  const low = Math.min(S.food, S.water, S.clean, S.energy), goal = low < 25 ? 30 : low < 45 ? 55 : 72; S.mood = cl(S.mood + Math.sign(goal - S.mood) * Math.min(Math.abs(goal - S.mood), (S.mood > goal ? 0.7 : 1) * m));
}
/* 親密度:每種照顧每天有上限,超過之後只剩兩成。回傳升到的級數(沒升級是 0) */
const CAP = { pet: 45, feed: 24, water: 12, brush: 24, play: 45, treat: 24, hug: 15, shake: 10, talk: 10, trick: 24, task: 999 };
export function love(S, kind, n) {
  const d = S.day.love, a = d[kind] || 0, cap = CAP[kind] || 20, full = cl(cap - a, 0, n); d[kind] = a + n; let g = full + (n - full) * 0.2; g *= S.mood > 70 ? 1.15 : 1; S.exp += g;
  const gr = Math.min(g * 0.16, 15 - S.day.grow); if (gr > 0 && S.grow < 100) { S.day.grow += gr; S.grow = Math.min(100, S.grow + gr); }
  let up = 0; while (S.lv < 10 && S.exp >= need(S.lv)) { S.exp -= need(S.lv); S.lv++; S.fish += 2; up = S.lv; } if (S.lv >= 10) S.exp = Math.min(S.exp, need(10)); return up;
}
export function did(S, k, n = 1) { // 今日任務;剛好完成時回傳 true
  const d = S.day; if (!d.t.includes(k)) return false; const a = d.n[k] || 0, g = TASKS[k][1]; d.n[k] = Math.min(g, a + n); return a < g && d.n[k] >= g;
}
export function claim(S, k) { const d = S.day; if (d.got[k] || (d.n[k] || 0) < TASKS[k][1]) return null; d.got[k] = 1; S.fish++; const all = d.t.every(t => d.got[t]); if (all) S.fish += 2; return { all, up: love(S, 'task', 14) }; }
export const claimable = S => S.day.t.filter(k => !S.day.got[k] && (S.day.n[k] || 0) >= TASKS[k][1]).length;
/* 吃、喝:每秒從碗裡拿一些;回傳還要不要繼續 */
export function eat(S, k, dt) { const b = k === 'food' ? 'bowlF' : 'bowlW', d = Math.min(S[b], dt * 9); S[b] -= d; S[k] = cl(S[k] + d * 0.62); return S[b] > 0.5 && S[k] < 99; }
/* 摸哪裡喜不喜歡:1 很喜歡、0.5 可以、負的是不喜歡 */
export const like = (S, z) => ({ head: 1, cheek: 1.1, chin: 1.25, ear: 0.7, chest: 0.6, back: 0.8, belly: S.lv >= 5 ? 0.9 : -1, leg: S.lv >= 6 ? 0.3 : -0.4, tail: S.lv >= 8 ? 0.2 : -0.7 }[z] || 0);
export const mind = S => S.food < 28 ? 'hungry' : S.water < 28 ? 'thirsty' : S.energy < 22 ? 'sleepy' : S.clean < 30 ? 'dirty' : S.mood < 40 ? 'bored' : S.mood > 80 ? 'happy' : 'ok';
/* 才藝:越練越會。n 是熟練度,回傳這次有沒有成功 */
export const TRICKS = { five: '擊掌', spin: '轉圈圈', roll: '翻肚肚', bang: '砰!裝倒' };
export const skill = (S, k) => (S.tr && S.tr[k]) || 0;
export const stars = (S, k) => { const n = skill(S, k); return n >= 16 ? 3 : n >= 8 ? 2 : n >= 3 ? 1 : 0; };
export function trick(S, k, r = Math.random) { const n = skill(S, k), ok = r() < Math.min(0.96, 0.45 + n * 0.04 - (S.trait === 'naughty' ? 0.12 : 0)); (S.tr = S.tr || {})[k] = n + (ok ? 2 : 1); return ok; }
