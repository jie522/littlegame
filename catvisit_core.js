/* 貓咪日常:去房東家玩。和三隻狗的感情、每天的次數、里程碑(tools/cat_visit_test.mjs 會跑) */
export const ACTS = { hi: ['碰鼻子', 4], pet: ['摸摸狗狗', 1], ball: ['丟球', 4], tag: ['追追跑', 5], tug: ['拔河', 5], snack: ['點心時間', 4], nap: ['一起睡', 6], ride: ['騎吐司', 3], story: ['聽故事', 4], lap: ['給房東摸摸', 3], dog: ['摸狗狗', 3], key: ['找鑰匙', 6], water: ['一起澆花', 5] };
export const HEART = [15, 45, 90], MILE = [[2, '小魚乾 +3', 3], [4, '小魚乾 +5', 5], [6, '唐草領巾', 0], [9, '小魚乾 +10', 10]], NEED = { nap: 1, ride: 2 }; // 里程碑:三隻狗加起來幾顆心;NEED:要和吐司幾顆心才能玩
export const ll = S => { const q = S.ll || (S.ll = { f: { g: 0, s: 0, w: 0 }, dy: '', n: {}, v: 0, ms: 0 }); q.f.w = q.f.w || 0; q.f.h = q.f.h || 0; return q; }; // 棉花是後來才搬來的,舊的存檔要補
export const hearts = (S, d) => HEART.filter(v => ll(S).f[d] >= v).length, total = S => hearts(S, 'g') + hearts(S, 's') + hearts(S, 'w');
export function visit(S, day) { const q = ll(S), first = q.dy !== day; if (first) { q.dy = day; q.n = {}; q.v++; S.fish += 2; } return first; } // 每天第一次去:房東送小魚乾
export function bond(S, act, dogs, k = 1) { // 一天裡同一件事做越多次,加得越少;回傳有沒有多一顆心、里程碑
  const q = ll(S), n = q.n[act] = (q.n[act] || 0) + 1, w = ACTS[act][1] * k * (act === 'pet' ? (n <= 8 ? 1 : 0) : n <= 2 ? 1 : n <= 4 ? 0.4 : 0), up = []; for (const d of dogs) { const a = hearts(S, d); q.f[d] = Math.min(100, q.f[d] + w); if (hearts(S, d) > a) up.push(d); }
  let gift = null; const m = MILE[q.ms]; if (m && total(S) >= m[0]) { q.ms++; S.fish += m[2]; gift = m; } return { up, gift };
}
/* 房東:h 是和房東的感情,多一顆心就送小魚乾;st 是每個主角聽到第幾個故事 */
const HFISH = [3, 5, 8]; export function hostBond(S, act, k = 1) { const { up } = bond(S, act, ['h'], k), n = hearts(S, 'h'), q = ll(S); if (!up.length || n <= (q.hg || 0)) return { up: 0, fish: 0 }; q.hg = n; const fish = HFISH[n - 1]; S.fish += fish; return { up: n, fish }; }
export const STORY = {
  g: { n: '吐司', s: [['房東:吐司剛來的時候,只有一條吐司麵包那麼大。', '結果半年後,牠一屁股就把紙箱坐扁了。', '到現在,牠還以為自己坐得進去。'], ['房東:有一次下大雨,吐司叼著雨傘去車站接我。', '不過傘沒打開,我們兩個都淋濕了。', '那天回家喝的熱湯,是我喝過最好喝的。'], ['房東:吐司其實很怕打雷。', '每次打雷,豆皮都會坐到牠旁邊,裝作在看窗外。', '吐司就把頭靠過去,兩隻都不說破。']] },
  s: { n: '豆皮', s: [['房東:豆皮不喜歡散步走到一半就回家。', '牠會整隻趴在路中間,變成一塊豆皮。', '名字就是這樣來的。'], ['房東:豆皮會把喜歡的東西藏在狗屋後面。', '上次我去掃,有球、拖鞋,還有一片葉子。', '那片葉子,是棉花第一天來的時候送牠的。'], ['房東:別看豆皮臭臉,晚上牠會巡房。', '每一隻都聞一下,確定大家都在,才去睡。', '你們來玩的那天,牠多巡了一次門口。']] },
  w: { n: '棉花', s: [['房東:棉花是最晚來的,才搬來不久。', '第一天牠就在雪地裡睡著了。', '我找了好久,原來牠就在我腳邊。'], ['房東:棉花每年換毛兩次。', '去年我用牠的毛做了一個坐墊。', '結果三隻狗搶著睡,最後是我沒得坐。'], ['房東:棉花看到誰都笑。', '有人說薩摩耶天生就長那樣。', '可是我知道,門鈴響的時候,牠笑得特別開。']] },
  h: { n: '房東', s: [['房東:我小時候,家裡也養過一隻三花貓。', '牠每天早上都坐在我的書包上,不讓我去上學。', '所以看到貓,我就會想起那個書包。'], ['房東:這棟房子以前是旅館喔。', '客人走了以後,房間空空的,有點安靜。', '後來有了狗,又有了你們,就不安靜了。'], ['房東:這串鑰匙裡,有一把其實打不開任何門。', '是第一位房客留給我的,他說「這裡像家」。', '等你們長大了,也要記得常回來喔。']] } };
export function nextStory(S, k) { const q = ll(S), n = Math.min(3, hearts(S, 'h') + 1), a = (q.st = q.st || {})[k] || 0, i = a % n; return { i, s: STORY[k].s[i], lock: n < 3 && i === n - 1 }; } // 0 顆心聽第一個,每多一顆心多一個;聽完從頭
export function heard(S, k, i) { const q = ll(S), st = q.st = q.st || {}; st[k] = i + 1; const b = q.sh || 0; q.sh = b | 1 << 'gswh'.indexOf(k) * 3 + i; } export const heardN = S => { let n = 0, b = ll(S).sh || 0; for (; b; b >>= 1) n += b & 1; return n; };
export const can = (S, act) => hearts(S, 'g') >= (NEED[act] || 0);
