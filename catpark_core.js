/* 貓咪日常:遊樂場和夢遊冒險的規則(不碰畫面,node tools/cat_park_test.mjs 會測)
   S.pk 是兩隻貓、兩支手機共用的:s 每款最多幾顆星、b 最高分、dy 哪一天拿過獎勵、ms 領到第幾個里程碑、dr 夢裡帶回來的東西 */
import { dayKey } from './catlife_core.js';

export const PARK = { // n 名稱、t 一句話玩法、u 分數單位、g 三顆星各要幾分
  catch: { n: '接小魚乾', t: '左右拖曳帶牠跑,小黃瓜要躲開', u: '分', g: [12, 24, 38] },
  hop: { n: '跳跳毛線球', t: '點一下跳過去,空中可以再跳一次', u: '分', g: [10, 25, 45] },
  boxes: { n: '紙箱捉迷藏', t: '牠從哪個紙箱探頭,就點哪個', u: '次', g: [8, 14, 20] },
  cups: { n: '小魚乾在哪', t: '盯緊杯子,猜小魚乾在哪一個', u: '關', g: [3, 6, 9] },
  long: { n: '長長貓', t: '按住讓牠伸長,搭到對面再放開', u: '分', g: [6, 14, 26] },
  echo: { n: '跟著喵', t: '記住牠叫的順序,照著按一遍', u: '個', g: [4, 6, 9] },
};
export const IDS = Object.keys(PARK), MILE = [[5, '小魚乾 +5', 5], [10, '小魚乾 +8', 8], [15, '冠軍獎牌', 0], [18, '小魚乾 +10', 10]];
const num = v => (typeof v === 'number' && isFinite(v) ? v : 0);
export const pk = S => { const q = S.pk || {}; return { s: { ...q.s }, b: { ...q.b }, dy: { ...q.dy }, ms: num(q.ms), dr: { ...q.dr } }; };
export const starsOf = (id, n) => PARK[id].g.filter(g => n >= g).length;
export const total = S => { const q = pk(S); return IDS.reduce((a, k) => a + num(q.s[k]), 0); };
export const daily = (now = Date.now()) => { let h = Math.imul(dayKey(now), 2654435761) >>> 0; h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0; return IDS[(h >>> 7) % IDS.length]; }; // 今日挑戰:同一天每支手機都一樣
/* 玩完一局:每款每天第一次拿到星星 +1;今日挑戰再加「星星數」;每顆新的星星 +1 */
export function finish(S, id, score, now = Date.now()) {
  const q = pk(S), k = dayKey(now), n = starsOf(id, score), old = num(q.s[id]), rec = score > num(q.b[id]); let fish = 0; const L = [];
  if (n && q.dy[id] !== k) { q.dy[id] = k; fish++; if (daily(now) === id) { fish += n; L.push('今日挑戰完成'); } }
  if (n > old) { fish += n - old; q.s[id] = n; } if (rec) q.b[id] = score; S.pk = q;
  const t = total(S); let medal = false; while (q.ms < MILE.length && t >= MILE[q.ms][0]) { fish += MILE[q.ms][2]; if (q.ms === 2) medal = true; L.push(`${MILE[q.ms][0]} 顆星禮物:${MILE[q.ms][1]}`); q.ms++; }
  S.fish = num(S.fish) + fish; return { n, fish, rec: rec && old + num(score) > 0, medal, L };
}

/* ---------- 夢遊冒險:睡著的牠在夢裡遇到事情,你幫牠選。每場 5 段、3 顆心;拿到的夢光越多,帶回來的東西越稀有 ---------- */
// 選項:[文字, 擅長的個性, 成功的話, 失敗的話, 基本成功率]。越冒險的成功率越低,但是夢光 +2
const o = (t, tr, y, n, p = 0.72) => ({ t, tr: tr.split(' '), y, n, p, g: p < 0.6 ? 2 : 1 });
export const DREAM = {
  sea: { n: '小魚乾雲海', d: '雲是軟的,天上游著小魚乾', c: ['#8fb8cf', '#f3d7b6'], tr: [['cloudfish', '會飄的小魚乾'], ['shell', '有海聲的貝殼'], ['whale', '鯨魚雲的眼淚']], e: [
    ['一大群小魚乾從頭頂游過去。', [o('慢慢靠近', 'gentle shy', '牠們沒發現,游到你鼻子前面。', '牠們嚇了一跳,全都游走了。'), o('整隻飛撲過去', 'wild naughty', '抱住最大的一條,一起飛了起來!', '撲空了,一頭栽進雲裡。', 0.5)]],
    ['雲上有一個洞,底下傳來海浪聲。', [o('把頭伸進去看', 'curious', '洞裡有一顆亮亮的夢光。', '被一道浪噴濕了臉。'), o('對著洞喵一聲', 'chatty cling', '洞也喵了一聲,還送上夢光。', '沒有回應,有點寂寞。')]],
    ['一朵鯨魚雲擋在路中間,睡得很熟。', [o('在牠背上睡一下', 'lazy gentle', '醒來時,牠已經載你過了一座海。', '睡過頭了,差點滾下去。'), o('抓抓牠的下巴', 'cling curious', '鯨魚打了個噴嚏,噴出滿天夢光!', '牠翻了個身,把你彈得老遠。', 0.5)]],
    ['一隻飛魚說:「通過要付點心。」', [o('分牠半條小魚乾', 'gentle shy', '牠很感動,把夢光送給你。', '牠一口吃完,還說沒吃飽。'), o('假裝沒聽到,直接走', 'proud foodie', '你的氣勢太強,牠自動讓開了。', '被牠用尾巴拍了一下。')]],
    ['雲開始融化,變成棉花糖。', [o('一邊吃一邊跑', 'foodie wild', '吃出一條路,還吃到夢光!', '吃太多,跑不動了。', 0.52), o('踩著雲的邊邊走', 'proud shy', '一步也沒踩空,真優雅。', '踩到最軟的地方,陷下去了。')]],
  ] },
  yarn: { n: '毛線森林', d: '每棵樹都是一團毛線,風一吹就鬆開', c: ['#93ab86', '#e9c3a2'], tr: [['needle', '森林的棒針'], ['mitten', '樹洞裡的手套'], ['knot', '永遠解不開的結']], e: [
    ['路被一大團打結的毛線擋住。', [o('找出線頭,慢慢解', 'gentle shy', '線一拉就開,裡面藏著夢光。', '越解越亂,你也被纏住了。'), o('直接滾過去', 'wild naughty', '滾成一顆貓毛線球,一路滾到底!', '卡在中間,只剩尾巴在外面。', 0.5)]],
    ['一隻毛線貓頭鷹問:「什麼東西越睡越多?」', [o('夢!', 'curious chatty', '「答對了。」牠給你一顆夢光。', '「嗯……今天的答案不是這個。」'), o('假裝睡著', 'lazy proud', '「這才是最好的答案。」牠點點頭。', '牠等了很久,自己先睡著了。')]],
    ['有一條線一直往前滾,好像要帶你去哪裡。', [o('跟著它走', 'curious cling', '線的盡頭是一個溫暖的樹洞。', '繞了一大圈,又回到原點。'), o('咬住線頭用力拉', 'naughty foodie', '整棵樹鬆開,掉下好多夢光!', '線把你拉走了!', 0.5)]],
    ['樹上傳來小小的哭聲。', [o('爬上去看看', 'wild curious', '是一顆下不來的夢光,你把它叼了下來。', '爬上去以後,換你下不來了。'), o('在樹下陪它說話', 'gentle chatty cling', '它不哭了,自己飄下來找你。', '它哭得更大聲了。')]],
    ['地上有一個剛織好的貓窩。', [o('進去轉三圈', 'lazy foodie', '大小剛剛好,口袋裡還有夢光。', '轉太多圈,頭好暈。'), o('先聞一聞再說', 'shy proud', '你發現窩底下藏著夢光。', '毛線跑進鼻子裡,哈啾!')]],
  ] },
  box: { n: '巨大紙箱城', d: '紙箱疊得比月亮高,每個箱子都有門鈴', c: ['#c49a6c', '#f2dfbd'], tr: [['stamp', '紙箱城的郵票'], ['tape', '會唱歌的膠帶'], ['key', '市長的紙鑰匙']], e: [
    ['守門的紙箱說:「太大隻的不能進去。」', [o('吸一口氣擠進去', 'wild foodie', '貓果然是液體。你流進去了。', '卡住了。後面開始排隊。'), o('在門口坐下來等', 'proud lazy', '牠看你這麼有耐心,就讓你進去了。', '等到換班,新的守門員更嚴格。')]],
    ['有三個一模一樣的箱子,其中一個在發抖。', [o('打開發抖的那個', 'curious gentle', '裡面是一顆怕黑的夢光。', '裡面是吸塵器!'), o('三個一起推倒', 'naughty wild', '嘩啦!每個箱子裡都有夢光!', '倒下來的箱子把你蓋住了。', 0.5)]],
    ['市長辦公室在徵求「最會坐箱子的貓」。', [o('表演母雞蹲', 'lazy shy', '全場安靜三秒,然後起立鼓掌。', '坐到一半睡著了,被抬出去。'), o('發表演講', 'chatty proud', '「喵。」講得太好了,大家都哭了。', '講太久,觀眾都走光了。')]],
    ['電梯只有一個按鈕,上面畫著「?」。', [o('按下去', 'curious naughty', '電梯衝上屋頂,滿地都是夢光!', '電梯往下掉了三層。', 0.52), o('走樓梯', 'gentle shy', '每一階都是小紙箱,走到第十階撿到夢光。', '樓梯沒有盡頭,腳好痠。')]],
    ['有人在街上賣「只裝過一次東西的箱子」。', [o('當場試坐', 'foodie lazy cling', '一坐進去就不想出來。老闆送你夢光。', '箱底破了,掉到樓下。'), o('跟老闆殺價', 'chatty proud', '你盯著他看,他越賣越便宜。', '老闆也是貓,盯得比你還久。')]],
  ] },
  moon: { n: '月亮屋頂', d: '屋頂連著屋頂,一直連到月亮上', c: ['#5b6590', '#d9c7a0'], tr: [['tile', '發亮的瓦片'], ['bell', '月亮的鈴鐺'], ['dust', '一小瓶月光']], e: [
    ['兩片屋頂中間有一條好寬的縫。', [o('扭一扭屁股,跳!', 'wild naughty', '漂亮!落地時踩出一地夢光。', '差一點點……掛在屋簷上了。', 0.52), o('找別的路繞過去', 'shy gentle', '繞路時遇見一片開花的屋頂。', '繞著繞著,忘記要去哪裡了。')]],
    ['月亮上有一隻貓,正低頭看著你。', [o('慢慢眨眼', 'gentle cling shy', '牠也慢慢眨眼,夢光從月亮上落下來。', '牠轉過頭去,有點害羞。'), o('大聲打招呼', 'chatty wild', '回音傳遍整座城市,夢光都亮了。', '太大聲了,有人把窗戶關上。')]],
    ['一顆星星卡在煙囪裡。', [o('用尾巴把它勾出來', 'curious proud', '星星飛走前,分了你一點光。', '尾巴也卡住了。'), o('對煙囪打個噴嚏', 'naughty foodie', '砰!星星和夢光一起噴出來!', '噴出來的是一身黑灰。', 0.5)]],
    ['屋頂上在開貓咪會議,主席問你的意見。', [o('提議散會去睡覺', 'lazy proud', '全票通過,大家都很感謝你。', '主席說:「這題上次討論過了。」'), o('報告今天發生的事', 'chatty cling', '大家聽得好專心,送你夢光當禮物。', '講到一半,忘了重點。')]],
    ['通往月亮的梯子少了幾階。', [o('用力往上跳', 'wild curious', '月亮伸手接住你!', '梯子晃了晃,把你放回屋頂。', 0.5), o('等月亮自己靠過來', 'lazy gentle', '等了一會兒,月亮真的低下來了。', '月亮說,它今天也很累。')]],
  ] },
};
export const WORLDS = Object.keys(DREAM), TREASURE = WORLDS.reduce((a, w) => a + DREAM[w].tr.length, 0);
export const got = S => { const d = pk(S).dr; return WORLDS.reduce((a, w) => a + DREAM[w].tr.filter(t => d[t[0]]).length, 0); };
export const chance = (S, c) => Math.min(0.95, c.p + (c.tr.includes(S.trait) ? 0.22 : 0) + (S.mood > 70 ? 0.05 : 0) + S.lv * 0.005);
export function dreamStart(w, r = Math.random) { const e = DREAM[w].e.map((q, i) => [r(), i]).sort((a, b) => a[0] - b[0]).map(q => q[1]); return { w, e, i: 0, hp: 3, li: 0 }; }
export function dreamPick(S, D, j, r = Math.random) { const c = DREAM[D.w].e[D.e[D.i]][1][j], ok = r() < chance(S, c); if (ok) D.li += c.g; else D.hp--; D.i++; return { ok, g: ok ? c.g : 0, txt: ok ? c.y : c.n, over: D.hp <= 0 || D.i >= D.e.length }; }
/* 醒來:夢光 3、5、6 分別對應三樣東西;被嚇醒(沒有心了)就少一級。一天可以帶一次東西回來 */
export const dreamt = (S, now = Date.now()) => pk(S).dy.dream === dayKey(now);
export function dreamEnd(S, D, now = Date.now()) {
  const q = pk(S), lv = (D.li >= 6 ? 3 : D.li >= 5 ? 2 : D.li >= 3 ? 1 : 0) - (D.hp <= 0 ? 1 : 0), k = dayKey(now); if (q.dy.dream === k) return { lv, again: true, fish: 0 };
  q.dy.dream = k; let id = null, name = '', isNew = false, fish = 1; if (lv > 0) { const T = DREAM[D.w].tr; let i = lv - 1; while (i > 0 && q.dr[T[i][0]] && T.slice(0, i).some(t => !q.dr[t[0]])) i--; [id, name] = T[i]; isNew = !q.dr[id]; q.dr[id] = 1; fish = isNew ? 3 : 2; }
  const b = got(S); S.pk = q; S.fish = num(S.fish) + fish; const a = got(S); return { lv, id, name, isNew, fish, cap: b < TREASURE && a === TREASURE };
}
