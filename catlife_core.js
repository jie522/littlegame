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
export const SEA = { spring: '春天', summer: '夏天', autumn: '秋天', winter: '冬天' };
export const WX = { sun: '晴天', cloud: '陰天', rain: '下雨', storm: '雷雨', snow: '下雪' };
// 時間一律用台灣時間(UTC+8),手機設在哪個時區都一樣
export const tw = (t = Date.now()) => { const d = new Date(t + 288e5); return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), h: d.getUTCHours(), i: d.getUTCMinutes(), s: d.getUTCSeconds() }; };
export const twT = (y, m, d) => Date.UTC(y, m, d) - 288e5; // 台灣那一天的 0 點
export const season = (t = Date.now()) => ['winter', 'spring', 'summer', 'autumn'][Math.floor(((tw(t).m + 1) % 12) / 3)];
// 天氣:照東京每個月的樣子。先決定那天是哪一種天,再每 3 小時變一次;同一天同一段時間,每支手機都一樣
// 冬天乾、常常是晴天,1、2 月偶爾下雪;3 月起多雨;6 到 7 月中是梅雨;8 月晴熱、下午有雷雨;9 月到 10 月上旬秋雨和颱風;11 月起又放晴
const TKO = [[0.72, 0.13, 0.08, 0, 0.07], [0.62, 0.18, 0.12, 0, 0.08], [0.5, 0.22, 0.27, 0.01, 0], [0.48, 0.23, 0.27, 0.02, 0], [0.48, 0.24, 0.25, 0.03, 0], [0.22, 0.32, 0.42, 0.04, 0], [0.42, 0.26, 0.22, 0.1, 0], [0.58, 0.18, 0.1, 0.14, 0], [0.34, 0.27, 0.29, 0.1, 0], [0.42, 0.27, 0.28, 0.03, 0], [0.6, 0.21, 0.19, 0, 0], [0.74, 0.14, 0.11, 0, 0.01]], REP = { spring: 3, summer: 7, autumn: 10, winter: 0 };
const RAINY = [0.18, 0.36, 0.45, 0.01, 0];
export function weather(t = Date.now(), sea = season(t)) {
  const d = tw(t), b = Math.floor(d.h / 3), m = sea === season(t) ? d.m : REP[sea], rnd = k => { let h = Math.imul(d.y * 372 + d.m * 31 + d.d, 2654435761) ^ Math.imul(k + 7, 1597334677); h = Math.imul(h ^ (h >>> 15), 2246822519); h = Math.imul(h ^ (h >>> 13), 3266489917); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const q = m === d.m && (m === 6 && d.d < 20 || m === 9 && d.d < 11) ? RAINY : TKO[m]; let r = rnd(50), k = 0; while (k < 4 && (r -= q[k]) >= 0) k++; r = rnd(b);
  if (k === 0) return r < 0.86 ? 'sun' : 'cloud'; if (k === 1) return r < 0.72 ? 'cloud' : 'sun'; if (k === 2) return r < 0.66 ? 'rain' : 'cloud';
  if (k === 3) return m === 8 ? (r < 0.4 ? 'storm' : 'rain') : b > 3 && b < 7 ? (r < 0.7 ? 'storm' : 'rain') : r < 0.65 ? 'sun' : 'cloud'; return r < 0.62 ? 'snow' : 'cloud';
}
export const TASKS = { feed: ['餵牠吃飽一次', 1], water: ['讓牠喝水', 1], pet: ['摸摸牠 40 秒', 40], brush: ['梳毛 15 秒', 15], play: ['陪牠玩,抓到玩具 6 次', 6], photo: ['幫牠拍一張照片', 1], treat: ['給牠吃一個小魚乾', 1], talk: ['跟牠聊天 3 次', 3], trick: ['才藝表演成功 2 次', 2], park: ['到遊樂場玩完一局', 1], visit: ['帶牠去房東家玩', 1], garden: ['照顧小花園 1 次', 1], show: ['參加一場才藝大賽', 1] };
const cl = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
export const dayKey = t => { const d = tw(t); return d.y * 10000 + (d.m + 1) * 100 + d.d; };
export const need = lv => 50 + 45 * lv; // 從 lv 升到 lv + 1 要的親密度
export const has = (S, k) => Object.entries(UNLOCK).some(([l, u]) => u[0] === k && S.lv >= +l);
export const age = S => cl(S.grow / 100, 0, 1);
export const stage = S => S.grow < 35 ? '幼貓' : S.grow < 80 ? '叛逆期' : Date.now() - S.born > 120 * 864e5 ? '老貓' : '成貓';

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
  const low = Math.min(S.food, S.water, S.clean, S.energy), goal = Math.min(S.ill ? 45 : 99, low < 25 ? 30 : low < 45 ? 55 : 72); S.mood = cl(S.mood + Math.sign(goal - S.mood) * Math.min(Math.abs(goal - S.mood), (S.mood > goal ? 0.7 : 1) * m));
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
/* 窗外的流浪貓:一天最多一段,s 是下一段,t 是信任;s = 6 之後就是結局('home' 來當第二隻、'doc' 住在熊醫生那裡) */
export const STRAY = ['窗外的影子', '一個小魚乾', '隔著玻璃', '下雨的晚上', '慢慢眨眼', '打開窗戶'];
export function strayNow(S, now = Date.now()) { // 今天有沒有劇情;沒有回傳 -1
  const y = S.sty; if (y && (y.e || y.s > 5)) return -1; if (!y || !y.s) return S.lv >= 2 && now - S.born > 2 * 864e5 && dayKey(now) !== (y && y.k) ? 0 : -1; return y.k !== dayKey(now) || y.s === 5 && y.w ? y.s : -1;
}
export function strayDone(S, good, coats, now = Date.now()) { const y = S.sty || { s: 0, t: 0, c: coats[0] || 'brown' }; S.sty = { ...y, s: y.s + 1, t: y.t + (good ? 1 : 0), k: dayKey(now) }; return S.sty; }
/* 生病:貓會藏起來不說,要靠玩家發現線索。同一天、同一隻貓算出來一樣,兩支手機一起養也不會各生各的病 */
export const ILL = {
  tummy: { n: '腸胃不舒服', c: { bowl: '聞了聞飯,沒吃就走開', hunch: '縮成一團不想動', heave: '一直乾嘔' }, see: '肚子有點脹脹的', tip: '這幾天飯分成小份,慢慢吃。' },
  cold: { n: '貓感冒', c: { sneeze: '一直打噴嚏', eye: '眼睛水水的、睜不開', hide: '躲在角落睡' }, see: '鼻子塞住了,眼睛水水的', tip: '注意保暖,多喝水。' },
  skin: { n: '皮膚癢癢', c: { itch: '一直抓同一個地方', over: '同一塊毛舔個不停', shake: '一直甩頭' }, see: '有一塊皮膚紅紅的', tip: '先戴上向日葵頭套,才不會一直舔。也要常梳毛。' },
  tooth: { n: '牙齒痛', c: { drop: '吃一口就停下來', paw: '一直用手抓嘴巴', drool: '嘴角流口水' }, see: '後面有一顆牙紅紅的', tip: '這幾天吃軟一點的飯。' },
};
export const DOSE = 4 * 36e5;
export function sick(S, now = Date.now()) { // 每天看一次;剛生病回傳 true
  if (S.ill) { if (S.ill.st === 'sick' && now - S.ill.t > 6 * 864e5) { S.ill = 0; S.hl = now; } return false; }
  const k = dayKey(now); if (S.sd === k) return false; S.sd = k; if (now - S.born < 3 * 864e5 || now - (S.hl || S.born) < 5 * 864e5) return false;
  let h = (k ^ (S.born / 1000 | 0)) >>> 0; const r = () => { h = (Math.imul(h ^ (h >>> 15), 2246822519) + 1013904223) >>> 0; return ((h ^ (h >>> 13)) >>> 0) / 4294967296; }; r(); r();
  if (r() > 0.2) return false; const d = tw(now); S.ill = { k: Object.keys(ILL)[Math.floor(r() * 4)], st: 'sick', t: twT(d.y, d.m, d.d), c: {} }; return true;
}
export function treated(S, now = Date.now()) { if (S.ill) S.ill = { ...S.ill, st: 'med', n: 2, nx: now }; else S.hl = now; S.vt = dayKey(now); }
export function dose(S, now = Date.now()) { const q = S.ill; if (!q || q.st !== 'med' || now < q.nx) return 0; if (q.n <= 1) { S.ill = 0; S.hl = now; return 2; } S.ill = { ...q, n: q.n - 1, nx: now + DOSE }; return 1; } // 2:痊癒
/* 小魚乾商店:買過的東西記在 S.own(「格子:編號」),付得起才扣 */
export const owns = (S, slot, id) => !!(S.own && S.own.includes(slot + ':' + id));
export function buy(S, slot, id, price) { if (owns(S, slot, id) || !(S.fish >= price)) return false; S.fish -= price; (S.own = S.own || []).push(slot + ':' + id); return true; }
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

/* ---------- 習慣圖鑑:[名稱, 分類, 怎麼遇到, 說明] ---------- */
export const HABITS = {
  ll_hi: ['鼻子碰鼻子', '房東家', '去房東家,和狗狗碰鼻子', '狗的鼻子比較濕。先聞過,才算認識'], ll_tag: ['追著狗跑', '房東家', '房東家的「追追跑」', '誰說只有狗會追貓?'], ll_tug: ['拔河', '房東家', '房東家的「拔河」', '四隻腳都用力了,繩子還是往對面跑'], ll_nap: ['狗狗枕頭', '房東家', '和吐司有一顆心以後,一起睡', '大大的、會呼吸的、金色的枕頭'], ll_ride: ['騎著吐司兜風', '房東家', '和吐司有兩顆心以後', '視野很好,而且不用自己走'], ll_story: ['聽房東說故事', '房東家', '點房東,聽故事', '聽不懂也沒關係,聲音很好聽'], ll_lap: ['房東的手', '房東家', '點房東,給房東摸摸', '有一點洗碗精的味道,暖暖的'], ll_key: ['找到鑰匙', '房東家', '點房東,幫忙找鑰匙', '亮晶晶、會響,本來想自己留著'], ll_garden: ['看花開', '房東家', '點房東,一起澆花', '水不可以碰到我,花可以'],
  pr_ball: ['跳進球池', '遊戲室', '點球池,或讓牠自己發現', '噗通一聲,只剩兩隻耳朵。球彈出來也不關牠的事'], pr_wheel: ['跑輪', '遊戲室', '點大跑輪', '跑了很久,還在原地'], pr_tube: ['躲進隧道', '遊戲室', '點地上的彩色隧道', '隧道鼓起來的地方就是牠'], pr_tramp: ['跳床', '遊戲室', '點窗邊的跳床', '一次比一次高,最後假裝沒事坐著'], pr_track: ['追軌道球', '遊戲室', '點三層的軌道球', '看得到、摸得到,就是拿不出來'], pr_pom: ['打毛球', '遊戲室', '點吊橋下面的毛球', '毛球會打回來,所以要再打一次'], pr_path: ['走吊橋', '遊戲室', '點雲朵步道,長大一點才會走', '從長椅一路走到樹頂,最後在上面看你'], pr_cact: ['抓仙人掌', '遊戲室', '點角落的仙人掌', '不會刺,是專門給牠抓的'], pr_loft: ['搬上樓中樓', '遊戲室', '點樓梯或樓上的帳篷', '自己爬樓梯上樓,巡一圈,再鑽進帳篷'], pr_dive: ['從二樓跳水', '遊戲室', '點樓上的紅色跳板', '在跳板上扭了好久的屁股,然後…噗通'],
  f_spring: ['年獸?不,是鞭炮', '節日', '春節佈置好以後', '外面的鞭炮聲讓牠躲起來,一會兒又鑽進紅包袋'], f_lantern: ['追燈影', '節日', '元宵節佈置好以後', '花燈一晃,地上的影子就跑'], f_dragon: ['抱著香包打滾', '節日', '端午節佈置好以後', '粽子的繩子也想咬,要小心收好'], f_ghost: ['盯著空牆角', '節日', '中元節佈置好以後', '那裡明明什麼都沒有,牠卻看得很認真'], f_hween: ['南瓜桶埋伏', '節日', '萬聖節佈置好以後', '桶子裡先露出兩隻耳朵,然後突然跳出來'], f_xmas: ['拆禮物', '節日', '聖誕節佈置好以後', '不管禮物是什麼,牠只要那個盒子'], f_newyear: ['跨年先睡了', '節日', '跨年佈置好以後', '倒數的時候睡著,煙火一響又鑽到你身邊'], f_moon: ['守著烤肉架', '節日', '中秋節佈置好以後', '一動也不動,眼睛只看一個地方'],
  stray: ['窗外的朋友', '社交', '有時候窗外會有誰在看', '一隻住在外面的貓,每天靠近你一點點'],
  lz_flat: ['四腳朝天', '耍廢', '睡覺或沒事做的時候', '肚子整個露出來,表示牠很放心'], lz_pan: ['貓餅', '耍廢', '懶洋洋的時候', '手腳攤平,看起來少了幾根骨頭'], lz_sofa: ['大叔坐', '耍廢', '吃飽沒事的時候', '兩腿伸直,肚子一圈,就差一支遙控器'],
  sl_off: ['突然沒電', '無厘頭', '走著走著就會發生', '倒得很直,幾秒後自己重新開機'], sl_face: ['臉著地', '無厘頭', '平常留意牠', '頭先睡了,屁股還沒'], sl_leg: ['理毛當機', '無厘頭', '理毛的時候', '腿舉到一半忘記要做什麼'], sl_stand: ['站起來張望', '無厘頭', '平常留意牠', '用兩條腿站著,覺得自己高人一等'], sl_moon: ['倒車', '無厘頭', '平常留意牠', '眼睛看著你,身體一直往後退'], sl_crab: ['螃蟹步', '無厘頭', '平常留意牠', '毛炸開、橫著跳,其實只是在玩'], sl_log: ['滾來滾去', '無厘頭', '平常留意牠', '從這邊滾到那邊,再滾回來'],
  carrier: ['看到外出籠就消失', '害怕', '互動裡的「看醫生」', '不管平常多黏人,一看到外出籠就不見了'], clue: ['不舒服會藏起來', '日常', '看牠是不是跟平常不一樣', '貓很會隱藏不舒服。不吃、一直躲、不理毛,都是線索'],
  dress: ['穿上就定格', '好笑', '互動裡的「打扮」', '第一次戴東西會呆住,過一會兒甩甩頭就習慣了'],
  beg: ['敲碗', '吃飯', '肚子餓、碗又空的時候', '越餓、越被寵,敲得越大聲;不理牠,最後會把碗推下碗架'], fake: ['假裝沒吃過', '吃飯', '剛吃飽的時候留意牠', '裝可憐騙第二餐。上當會變胖,也會更愛討'], wait: ['到點就等飯', '吃飯', '常在同一個時間餵牠', '牠記得你幾點餵飯,會先去碗邊等'], sip: ['偷喝你的水', '吃飯', '房間和客廳的小桌上有馬克杯', '自己的水不喝,偏要喝你的。喝光了點杯子可以加水'],
  push: ['把東西推下桌', '任性', '牠跳上小桌的時候', '看著你的眼睛慢慢推。點那個東西可以阻止'], ignore: ['叫了不理', '任性', '多叫牠幾次', '耳朵轉過來,代表有聽到,只是不想理你'], bite: ['摸到翻臉', '任性', '摸太久', '尾巴開始甩就是在說夠了'], read: ['你懂牠', '信任', '尾巴一甩就停手', '看懂預兆及時停手,牠會更信任你'], newbed: ['不睡新窩睡紙箱', '任性', '換一個新的貓窩', '越新的窩越不睡,箱子最好'],
  blink: ['慢慢眨眼', '信任', '牠看著你慢慢眨眼時,跟著眨', '貓的「我信任你」'], knead: ['踩奶', '信任', '摸到牠非常舒服', '安心、滿足的時候,前腳會輪流踩'], belly: ['露肚子陷阱', '信任', '還不熟就摸肚子', '露肚子是信任,不等於可以摸'], gift: ['送禮物', '信任', '熟了以後每天留意', '叼東西來送你,點一下收下'], cold: ['先冷淡再黏人', '信任', '離開很久再回來', '先背對你,過一會兒才靠過來'], mute: ['無聲喵', '信任', '牠在你面前的時候', '嘴巴張開卻沒有聲音,撒嬌必殺技'],
  tm_mouse: ['把老鼠叼回來', '玩具', '玩具 → 電動老鼠,多抓到幾次', '抓到了就要拿給你看。是電動的也一樣驕傲'], tm_fly: ['撲到旋轉蝴蝶', '玩具', '玩具 → 旋轉蝴蝶', '繞了好幾圈才發現,站著等就會自己飛過來'], tm_flop: ['跟跳跳魚打架', '玩具', '玩具 → 跳跳魚', '一碰就跳,一跳就想再碰'], tm_all: ['玩具大師', '玩具', '三個玩具挑戰都拿到三顆星', '你們是最有默契的一隊'],
  wiggle: ['撲擊前扭屁股', '狩獵', '用玩具逗牠', '扭屁股時揮動玩具,會撲得更漂亮'], zoom: ['半夜暴衝', '狩獵', '晚上,而且白天沒玩夠', '先用玩具消耗體力就不會暴衝'], bird: ['對鳥咔咔叫', '狩獵', '白天窗外有鳥', '看得到抓不到時的聲音'], chasetail: ['追尾巴', '狩獵', '還是小貓的時候', '長大就比較少見了'],
  sun: ['追著太陽睡', '日常', '白天', '窗邊的光照到哪裡,牠就躺到哪裡'], hot: ['攤成長條', '日常', '夏天', '天氣熱,把自己攤開散熱'], curl: ['縮成一團', '日常', '冬天', '天氣冷,縮起來保暖'], loaf: ['母雞蹲', '日常', '牠放鬆的時候', '手腳收進身體,想休息一下'], scratch: ['磨爪', '日常', '有跳台的時候', '留下記號,也順便伸展'], stretch: ['伸懶腰', '日常', '剛睡醒', '前低後高,再打一個大哈欠'], st_back: ['後腿往後蹬', '伸懶腰', '走路前,或互動裡的「伸懶腰」', '左腳蹬完換右腳,最後抖一下'], st_arch: ['拱成一座橋', '伸懶腰', '剛站起來,或互動裡的「伸懶腰」', '背拱得高高的,看起來多了一倍的貓'], st_side: ['拉成一長條', '伸懶腰', '躺著的時候,或互動裡的「伸懶腰」', '你永遠不知道一隻貓到底有多長'], st_sky: ['抓一下天空', '伸懶腰', '心情好的時候,或互動裡的「伸懶腰」', '站起來往上伸,差一點就碰到了'], st_belly: ['肚子朝天伸直', '伸懶腰', '很放心的時候,或互動裡的「伸懶腰」', '手腳一起用力伸,然後一起放掉'], st_two: ['懶腰會傳染', '伸懶腰', '養兩隻貓的時候', '一隻伸完,另一隻也忍不住'], st_max: ['伸到最長', '伸懶腰', '牠伸懶腰時,連點牠三下', '再長一點…再長一點…好了!'], high: ['愛高處', '日常', '讓牠爬跳台', '站得高,看得遠,最安心'], howl: ['半夜嚎叫', '日常', '晚上', '你去看牠,牠又一臉沒事'], hairball: ['吐毛球', '日常', '太久沒梳毛', '而且偏偏選在地毯上。點一下清掉'],
  blep: ['舌頭忘了收', '好笑', '看著牠發呆', '可能會忘記好一陣子'], slip: ['跳失敗裝沒事', '好笑', '牠跳沙發的時候', '沒跳上去,立刻舔毛假裝沒發生'], sneeze: ['被噴嚏嚇到', '好笑', '隨時', '自己打的噴嚏,自己嚇一跳'], stare: ['盯著牆角', '好笑', '隨時', '那裡什麼都沒有…吧?'], dream: ['作夢抽動', '好笑', '牠睡著的時候', '可能在夢裡追獵物'], vac: ['怕掃地機器人', '害怕', '打開掃地機器人', '炸毛、逃到高處。嚇過幾次,一聽到聲音就先躲'],
  rain: ['聽雨發呆', '天氣季節', '下雨天', '眼睛跟著雨滴往下走。下雨天牠會比較懶'], thunder: ['躲打雷', '天氣季節', '雷雨的時候', '摸摸牠、陪著牠,很快就不怕了'], snow: ['看雪', '天氣季節', '下雪的時候', '隔著玻璃,想抓那些白白的東西'], quilt: ['鑽被窩', '天氣季節', '冬天', '只露出一顆頭。掀被子牠會抗議'],
  heat: ['烤暖爐', '天氣季節', '冬天', '烤完一面,再翻另一面'], fan: ['吹電風扇', '天氣季節', '夏天', '占住最涼的位子,不讓給你'], petal: ['追花瓣和落葉', '天氣季節', '春天或秋天,天氣好的時候', '窗外飄進來的東西都要抓'],
  tissue: ['抽衛生紙', '新物品', '玩具 → 放物品 → 衛生紙', '抽到沒有為止。點一下可以捲回去'], suitcase: ['躺行李箱', '新物品', '玩具 → 放物品 → 行李箱', '「帶我一起去,不然不准出門」'], washer: ['看洗衣機轉', '新物品', '玩具 → 放物品 → 洗衣機', '頭會跟著衣服一起轉圈圈'],
  fountain: ['玩流動的水', '新物品', '玩具 → 放物品 → 飲水機', '先用手試試看,再喝。會多喝很多水'], tv: ['看電視', '客廳', '在客廳,電視開著的時候', '點電視可以轉台。小魚和小鳥,牠看得最認真'], tvpaw: ['抓電視裡的魚', '客廳', '看電視看到忍不住', '跳上電視櫃,擋住整個畫面'], couch: ['占走你的位子', '客廳', '在客廳待久一點', '沙發中間最軟的地方,永遠是牠的'], xmas: ['拍聖誕樹吊飾', '新物品', '玩具 → 放物品 → 聖誕樹', '吊飾是拿來打的。點掉下來的吊飾可以掛回去']
};
export const GIFTS = { sock: '一隻襪子', bug: '玩具甲蟲', feather: '羽毛', leaf: '落葉', button: '鈕扣', cap: '瓶蓋', ribbon: '緞帶', star: '星星貼紙' };
export function see(S, id) { S.bk = S.bk || {}; const n = S.bk[id] || 0; S.bk[id] = n + 1; return n === 0; } // 第一次看到回傳 true
export const spoil = (S, d) => { S.sp = cl((S.sp ?? 20) + d); }; // 任性值(不顯示):0 很乖、100 被寵壞
export const sp = S => S.sp ?? 20;
export const ate = (S, h = tw().h) => { S.fh = S.fh || {}; S.fh[h] = Math.min(9, (S.fh[h] || 0) + 1); for (const k in S.fh) if (+k !== h && Math.random() < 0.08) S.fh[k] = Math.max(0, S.fh[k] - 1); };
export const mealTime = (S, h = tw().h) => !!S.fh && ((S.fh[h] || 0) >= 3 || (S.fh[(h + 1) % 24] || 0) >= 3);
/* 摸多久會不耐煩(秒):看個性和親密度 */
export const patience = S => ({ proud: 11, gentle: 40, cling: 34, shy: 14, naughty: 15 }[S.trait] || 20) + S.lv * 1.6 - (S.grow >= 35 && S.grow < 80 ? 4 : 0);

/* ---------- 台灣節日:農曆的日期用查表(2027–2030 核對過),之後的年份用曆法算 ---------- */
const FD = { spring: ['2/6', '1/26', '2/13', '2/3'], lantern: ['2/20', '2/9', '2/27', '2/17'], dragon: ['6/9', '5/28', '6/16', '6/5'], moon: ['9/15', '10/3', '9/22', '9/12'], ghost: ['8/16', '9/3', '8/24', '8/13'] }, FX = { hween: [10, 31], xmas: [12, 25], newyear: [12, 31] }, LU = { ghost: [7, 15], spring: [1, 1], lantern: [1, 15], dragon: [5, 5], moon: [8, 15] };
export const FEST = { // r 佈置程度、hol 放不放假;撞期時先比 r、再比 hol
  spring: { n: '春節', r: 3, hol: 1, x: 1, slot: { wall: '春聯和福字', ceil: '紅燈籠', table: '橘子和年糕', corner: '金桔盆栽', win: '窗外的煙火', rug: '大紅地毯', bed: '紅色坐墊' }, tip: ['年糕很黏,貓吃了可能會噎到。橘子的氣味牠也不喜歡。', '鞭炮和煙火的巨響會嚇到貓,記得先關好門窗。'] },
  lantern: { n: '元宵節', r: 3, hol: 0, x: 2, slot: { wall: '燈謎', ceil: '滿天花燈', table: '一碗湯圓', corner: '兔子提燈', win: '窗外的天燈', rug: '暖黃地毯', bed: '橘燈籠窩' }, tip: ['湯圓又黏又圓,貓吃了可能會噎到。', '燈籠裡的蠟燭會燙,要放在貓碰不到的地方。'] },
  dragon: { n: '端午節', r: 3, hol: 1, x: 3, slot: { wall: '香包和艾草', ceil: '彩旗', table: '粽子和雞蛋', corner: '龍舟模型', win: '窗外的龍舟', rug: '竹葉地毯', bed: '粽子睡袋' }, tip: ['粽子常有蔥、蒜和洋蔥,對貓有毒,也太鹹。', '棉繩吞下去可能會塞住腸子,拆完要馬上收好。'] },
  ghost: { n: '中元節', r: 2, hol: 0, x: 8, slot: { wall: '普渡小旗', ceil: '一排燈籠', table: '水果盤', corner: '供桌', win: '窗外的燈籠', rug: '橘黃地毯' }, tip: ['泡麵和餅乾太鹹,葡萄和葡萄乾對貓有毒。', '香和蠟燭很燙,要放在貓碰不到的地方。'] },
  hween: { n: '萬聖節', r: 3, hol: 0, x: 7, slot: { wall: '蜘蛛網', ceil: '蝙蝠吊飾', table: '糖果桶', corner: '南瓜燈', win: '窗外的蝙蝠', rug: '紫色地毯', bed: '南瓜窩' }, tip: ['巧克力對貓有毒,一小塊也不行。', '糖果紙和棒子吞下去很危險,吃完要馬上丟掉。'] },
  xmas: { n: '聖誕節', r: 3, hol: 1, x: 5, slot: { wall: '聖誕襪和花圈', ceil: '彩色燈串', table: '薑餅屋和熱可可', corner: '聖誕樹和禮物', win: '雪花貼紙', rug: '聖誕地毯', bed: '禮物盒窩' }, tip: ['可可和巧克力對貓有毒,薑餅的香料牠也不能吃。', '緞帶和彩帶吞下去可能會塞住腸子;聖誕紅的汁液會刺激口腔和腸胃。'] },
  newyear: { n: '跨年', r: 2, hol: 1, x: 6, slot: { wall: '時鐘和月曆', ceil: '彩帶和彩球', table: '氣泡飲和派對帽', corner: '新年氣球', win: '窗外的煙火', rug: '星空地毯', bed: '金色貓窩' }, tip: ['酒對貓有毒,氣泡飲也不行。', '氣球皮和彩帶很容易被吞下去,玩完要收好。煙火的巨響也會嚇到牠。'] },
  moon: { n: '中秋節', r: 3, hol: 1, x: 4, slot: { wall: '月亮燈', ceil: '星星和雲', table: '月餅和文旦', corner: '烤肉架', win: '窗外的大月亮', rug: '夜空地毯', bed: '月亮貓窩' }, tip: ['月餅太甜太油,巧克力口味對貓還有毒。', '烤肉常有蔥、蒜和洋蔥,對貓有毒;烤肉架也很燙。'] },
};
const day0 = t => { const d = tw(t); return twT(d.y, d.m, d.d); }, DAY = 864e5, dd = (a, b) => Math.round((day0(a) - day0(b)) / DAY);
export function festDay(id, y) { // 那一年的節日是哪一天(台灣時間 0 點)
  if (FX[id]) return twT(y, FX[id][0] - 1, FX[id][1]); const q = FD[id][y - 2027]; if (q) { const [m, d] = q.split('/'); return twT(y, m - 1, +d); }
  try { const f = new Intl.DateTimeFormat('en-u-ca-chinese', { month: 'numeric', day: 'numeric', timeZone: 'Asia/Taipei' }), [m, d] = LU[id]; for (let i = 19; i < 340; i++) { const t = twT(y, 0, 1 + i) + 432e5; if (f.format(t) === `${m}/${d}`) return day0(t); } } catch (e) { /* 沒有農曆資料就不排 */ } return 0;
}
export function festNow(now = Date.now()) { // 今天在哪個節日的期間;沒有就是 null
  const y = tw(now).y, L = []; for (const id in FEST) for (const y1 of id === 'newyear' ? [y, y - 1] : [y]) { const t = festDay(id, y1); if (!t) continue; const d = dd(now, t), [a, b] = id === 'spring' ? [-9, dd(festDay('lantern', y1), t) - 8] : id === 'newyear' ? [-3, 2] : FEST[id].r > 2 ? [-7, 2] : [-3, 1]; if (d >= a && d <= b) L.push({ id, key: id + y1, y: y1, d }); } // 跨年算到 1/2
  L.sort((p, q) => FEST[q.id].r - FEST[p.id].r || FEST[q.id].hol - FEST[p.id].hol || Math.abs(p.d) - Math.abs(q.d)); const o = L[0] || null, n = tw(now); if (o) o.quiet = n.m === 1 && n.d === 28; return o; // 2/28 用安靜版
}
export function festNext(id, now = Date.now()) { const y = tw(now).y; for (const k of [y, y + 1]) { const t = festDay(id, k); if (t && dd(t, now) >= 0) return t; } return 0; }
export function festPhase(id, d) { // 節日裡的每一天
  if (id === 'spring') return d < -2 ? ['快過年了', '家裡開始有年味了'] : d === -2 ? ['小年夜', '今天要大掃除,牠卻一直坐在你要掃的地方'] : d === -1 ? ['除夕', '一起圍爐,牠也有一份'] : d === 0 ? ['初一', '新年快樂!記得拿紅包'] : d === 1 ? ['初二', '今天有客人來'] : d === 2 ? ['初三', '早睡晚起,牠也不想起床'] : ['年還沒過完', '桌上的糖果盒還沒空'];
  if (id === 'newyear' && d >= 0) return d === 0 ? ['跨年夜', '晚上十二點一起倒數,牠可能會先睡著'] : d === 1 ? ['元旦', '新的一年,牠還是一早就來叫你'] : ['一月了', '換上新月曆,裝飾也差不多該收了']; if (id === 'ghost' && d === 0) return ['中元普渡', '桌上的供品先不能吃,牠一直在看'];
  const n = FEST[id].n; return d < 0 ? [`再 ${-d} 天就是${n}`, '家裡越來越有過節的樣子'] : d === 0 ? ['就是今天', `${n}快樂!`] : [`${n}過後`, '再玩一下,就要收拾了'];
}
