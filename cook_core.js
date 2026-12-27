/* 胡亂食堂:規則(不碰畫面)。房主的手機跑 step,其他人收快照;tools/cook_test.mjs 會讓電腦隊友試玩每一關 */

/* ---------- 食材與料理 ----------
   食材代號 = 兩個字母 + 狀態:c 切好;再接 b 煮、p 煎、f 炸、s 蒸、o 烤。例:'tocb' = 切好、煮過的番茄 */
export const ING = {
  to: { n: '番茄', c: 1 }, le: { n: '生菜', c: 1 }, cu: { n: '小黃瓜', c: 1 }, on: { n: '洋蔥', c: 1 }, mu: { n: '香菇', c: 1 }, me: { n: '牛肉', c: 1 }, ch: { n: '起司', c: 1 }, bu: { n: '漢堡包' },
  ri: { n: '米' }, no: { n: '海苔' }, fi: { n: '鮭魚', c: 1 }, sh: { n: '蝦子', c: 1 }, po: { n: '馬鈴薯', c: 1 }, ck: { n: '雞肉', c: 1 }, nd: { n: '麵條' }, eg: { n: '雞蛋' }, gr: { n: '青蔥', c: 1 },
  do: { n: '餃子皮', c: 1 }, pz: { n: '披薩麵團', c: 1 }, sa: { n: '香腸', c: 1 }, fl: { n: '麵粉' }, st: { n: '草莓', c: 1 }, cc: { n: '巧克力', c: 1 }, bo: { n: '珍珠' }, mi: { n: '牛奶' }, te: { n: '紅茶' },
};
const R = (n, ...t) => ({ n, t });
export const REC = {
  sal1: R('生菜沙拉', 'lec'), sal2: R('番茄沙拉', 'lec', 'toc'), sal3: R('田園沙拉', 'lec', 'toc', 'cuc'),
  sou1: R('番茄湯', 'tocb', 'tocb', 'tocb'), sou2: R('洋蔥湯', 'oncb', 'oncb', 'oncb'), sou3: R('香菇湯', 'mucb', 'mucb', 'mucb'), sou4: R('蔬菜湯', 'tocb', 'oncb', 'mucb'),
  bur1: R('原味漢堡', 'bu', 'mecp'), bur2: R('起司漢堡', 'bu', 'mecp', 'chc'), bur3: R('豪華漢堡', 'bu', 'mecp', 'lec', 'toc'), bur4: R('香菇堡', 'bu', 'mucp', 'lec'),
  sus0: R('生魚片', 'fic'), sus1: R('小黃瓜捲', 'rib', 'no', 'cuc'), sus2: R('鮭魚捲', 'rib', 'no', 'fic'), sus3: R('鮭魚握壽司', 'rib', 'fic'), sus4: R('海鮮丼', 'rib', 'fic', 'shc'),
  fry1: R('薯條', 'pocf'), fry2: R('炸雞', 'ckcf'), fry3: R('炸雞薯條', 'ckcf', 'pocf'), fry4: R('炸蝦', 'shcf', 'shcf'), fry5: R('雞塊沙拉', 'ckcf', 'lec'),
  ram1: R('陽春麵', 'ndb', 'grc'), ram2: R('叉燒拉麵', 'ndb', 'mecp', 'grc'), ram3: R('香菇蛋麵', 'ndb', 'egb', 'mucp'), ram4: R('特製拉麵', 'ndb', 'egb', 'mecp', 'grc'),
  dum1: R('鮮肉蒸餃', 'docs', 'mecs'), dum2: R('蝦餃', 'docs', 'shcs'), dum3: R('香菇素餃', 'docs', 'mucs'),
  piz1: R('瑪格麗特披薩', 'pzco', 'toco', 'chco'), piz2: R('香腸披薩', 'pzco', 'toco', 'chco', 'saco'), piz3: R('香菇披薩', 'pzco', 'toco', 'chco', 'muco'),
  cak1: R('草莓蛋糕', 'flo', 'ego', 'stc'), cak2: R('巧克力蛋糕', 'flo', 'ego', 'ccco'), bob1: R('珍珠奶茶', 'bob', 'te', 'mi'), bob2: R('草莓牛奶', 'stc', 'mi'), bob3: R('草莓珍珠奶', 'bob', 'stc', 'mi'),
};
export const COOKER = { P: { k: 'b', n: '湯鍋', cap: 3 }, F: { k: 'p', n: '平底鍋', cap: 1 }, R: { k: 'f', n: '油炸鍋', cap: 2 }, M: { k: 's', n: '蒸籠', cap: 2 }, O: { k: 'o', n: '烤箱', cap: 4 } };
const HOT = 'bpfso', isCooked = t => t.length > 2 && HOT.includes(t[t.length - 1]);
export const price = r => { let p = 10; REC[r].t.forEach(t => { p += 6 + (t[2] === 'c' ? 4 : 0) + (isCooked(t) ? 4 : 0); }); return p; };

/* ---------- 關卡 ----------
   空白 外面 . 地板 # 牆 - 流理台 C 砧板 P 湯鍋 F 平底鍋 R 油炸鍋 M 蒸籠 O 烤箱 B 盤子 V 出餐口 T 垃圾桶 S 水槽 D 髒盤子 E 滅火器
   a~h 食材箱(照 cr 的順序) @ 出生點 ~ 會掉下去 , 冰 1 2 輪流出現的橋 3 4 輪流關上的門 ^ v < > 輸送帶檯面 u n l r 會動的地板(上下左右) x y 傳送門 = 馬路 */
export const WORLDS = [
  { n: '巷口小吃店', d: '從沙拉和熱湯開始', tip: '先學會切、煮、出餐' },
  { n: '漢堡公路', d: '小心來來往往的車', tip: '馬路上有車,鍋子燒太久會著火' },
  { n: '港邊壽司', d: '浪一來,橋就不見了', tip: '橋會輪流出現,還有貓咪會來偷魚' },
  { n: '夜市炸物', d: '燈光很暗,生意很好', tip: '看得到的範圍變小了,記得互相喊話' },
  { n: '雪山麵館', d: '地板滑溜溜', tip: '冰面會煞不住,提早放開搖桿' },
  { n: '蒸籠工廠', d: '輸送帶和自動門', tip: '東西放上輸送帶就會自己跑' },
  { n: '火山披薩', d: '腳下就是岩漿', tip: '隔著岩漿,把食材丟過去' },
  { n: '星空甜點站', d: '傳送門通到哪裡?', tip: '踩傳送門會到另一個同色的門' },
  /* 下面三個世界混合前面的菜和機關,場景每關不同(關卡的 th = 用哪個世界的場景);need:要幾顆星才開 */
  { n: '美食節', d: '各國料理一起上', tip: '不同世界的菜混在一起,先看清楚食材箱', need: 45 },
  { n: '機關樂園', d: '冰、車、橋、風一起來', tip: '兩種機關一起出現,先看清楚路再衝', need: 75 },
  { n: '大師殿堂', d: '最忙的八間廚房', tip: '分工最重要:有人切、有人煮、有人出餐洗碗', need: 105 },
];
const L = (n, menu, cr, map, o = {}) => ({ n, menu: menu.split(' '), cr: cr.split(' '), map: map.replace(/^\n|\n$/g, '').split('\n'), T: 150, gap: 20, pat: 80, plates: 4, ...o });
export const LEVELS = [
  /* 1 巷口小吃店 */
  L('第一天開店', 'sal1 sal2 sal3', 'le to cu', `
--CC-BBV-
a.......-
-..@.@..-
b.......-
c..@.@..T
----C----`, { T: 120, gap: 16 }),
  L('番茄湯飄香', 'sou1 sal1 sal2', 'to le', `
-CC--PP-B-
a........V
-..@..@..V
b..@..@..-
a........T
-CC--P----`),
  L('中島廚房', 'sal2 sal3 sal1', 'le to cu', `
--a-b-c--B-
-.........-
-.@.C-C.@.V
-...---...V
-.@.C-C.@.-
-.........-
----T------`, { gap: 15 }),
  L('洗碗時間', 'sou1 sou2 sou3 sou4', 'to on mu', `
-CC-PP-PP--
a.........B
b..@...@..c
----..-----
-..@...@..S
-.........S
-CC-T-VV-D-`, { plates: 3 }),
  L('隔著一道牆', 'sou1 sou4 sal2', 'to on mu le', `
-CC-P-PP-B-
a....-....-
b.@..-..@.V
c....-....V
d.@..-..@.-
-....-....-
-CC-T--T---`, { gap: 21 }),
  /* 2 漢堡公路 */
  L('第一塊漢堡肉', 'bur1 bur2 sal1', 'bu me ch le', `
-CC-FF--B-
a........V
d..@..@..V
b........-
c..@..@..E
---F--T---`),
  L('過馬路', 'bur1 bur2 sal1', 'bu me ch le', `
-CC-d-a-b-c-
-..........-
-..@....@..-
============
-..@....@..-
-..........-
-FFF-E-B-VT-`, { cars: [{ y: 3, d: 1, v: 3.2, g: 9 }], gap: 22 }),
  L('雙線道', 'bur2 bur3 bur1', 'bu me ch le to', `
-a-b-c-d-e-
-.@.....@.-
===========
-C.C-C.C-C-
===========
-.@.....@.-
-FFF-EB-VT-`, { cars: [{ y: 2, d: 1, v: 3, g: 10 }, { y: 4, d: -1, v: 3.4, g: 11 }], gap: 25, pat: 95 }),
  L('餐車停兩邊', 'bur1 bur4 bur2', 'bu me mu le ch', `
-CC-e--FFF-
a...=.=...E
b.@.=.=.@.-
c...=.=...B
d.@.=.=.@.V
-...=.=...V
-CC-T-SS-D-`, { vcars: 1, cars: [{ x: 4, d: 1, v: 2.6, g: 9 }, { x: 6, d: -1, v: 2.8, g: 10 }], gap: 24, pat: 95 }),
  L('尖峰時段', 'bur1 bur2 bur3 bur4', 'bu me ch le to mu', `
-a-b-c-d-e-f-
-..@.....@..-
-.CC-CC-CC..-
=============
-..@.....@..-
S.FF-FF-E-..T
S...........-
---D-B-B-VV--`, { cars: [{ y: 3, d: -1, v: 4, g: 8 }], gap: 22, pat: 95, plates: 5 }),
  /* 3 港邊壽司 */
  L('漁船進港', 'sus0 sus3 sus2', 'fi ri no', `
~~~~~~~~~~
-CC--PP-B-
a........V
c..@..@..V
b........-
-..@..@..T
-CC---E---
~~~~~~~~~~`, { cat: 1, gap: 17 }),
  L('兩艘小船', 'sus2 sus1 sus3', 'ri no fi cu', `
-a-c-~~-PP-
-....~~...B
C.@..11..@V
C....~~...V
C.@..22..@-
-....~~...E
-b-d-~~-T--`, { gap: 24, per: 9, pat: 95 }),
  L('浮橋', 'sus1 sus2 sus3', 'ri no fi cu', `
-a-b-c-d-
C...@...C
C...@...C
~~1~~~2~~
~~1~~~2~~
P...@...B
P...@...V
P..E..T.V
---------`, { gap: 25, per: 8, pat: 100, cat: 1 }),
  L('起風了', 'sus3 sus4 sus0', 'ri fi sh', `
~~~~~~~~~~~~
-a--CC--b-c-
-..........-
~..@.--.@..~
~....--....~
~..@.--.@..~
-..........-
-PP-E-B-VVT-
~~~~~~~~~~~~`, { wind: { x: 1.3, y: 0, per: 7 }, gap: 20 }),
  L('滿載而歸', 'sus1 sus2 sus4', 'ri no fi cu sh', `
-a-b-~~~-c-d-
-..@.111.@..e
C....~~~....C
C....~~~....C
-..@.222.@..-
P....~~~....S
P....111....S
-P-ET~~~BVV-D`, { gap: 25, per: 9, pat: 105, cat: 1, plates: 5 }),
  /* 4 夜市炸物 */
  L('第一攤', 'fry1 fry2 fry3', 'po ck', `
-CC-RR--B-
a........V
-..@..@..V
b........-
-..@..@..E
-CC-R-T---`, { dark: 3.4, gap: 17 }),
  L('擺攤一條街', 'fry1 fry2 fry3', 'po ck', `
-a--b--RR--RR-
C............V
C.@..@..@..@.V
C............-
---S-S-D-B-ET-`, { dark: 3.2, gap: 18 }),
  L('人擠人', 'fry3 fry5 fry1', 'po ck le', `
-a-b-c--RR-R-
-...........E
-.@-CC-CC-@.B
-...........-
-.@-------@.V
-...........V
-T--S-S-D----`, { dark: 3, gap: 19 }),
  L('隔壁攤借一下', 'fry4 fry3 fry2', 'sh po ck', `
-a--b-RRR-
-....-...E
C.@..-.@.B
C....3...V
C.@..-.@.V
C....-...-
-c--T-S-TD`, { dark: 3, gap: 25, per: 8, pat: 95 }),
  L('收攤前的大單', 'fry1 fry3 fry4 fry5', 'po ck sh le', `
--a-b-c-d-T-
-..........-
C.@.R-R-.@.V
C...R-R-...V
C.@......@.B
-..........-
-E--S-S--D--`, { dark: 2.8, gap: 18, plates: 5 }),
  /* 5 雪山麵館 */
  L('初雪', 'ram1 sal1 sal2', 'nd gr le to', `
-CC--PP-B-
a,,,,,,,,V
c,,@,,@,,V
b,,,,,,,,-
-,,@,,@,,E
d--P--T---`, { gap: 17 }),
  L('叉燒香', 'ram1 ram2 ram4', 'nd gr me eg', `
-a-b-cdCC--
-,,,,,,,,,-
P,@,,,,,@,V
P,,,---,,,V
P,@,,,,,@,B
-,,,,,,,,,-
-FF-E-T-CC-`, { gap: 23, pat: 95 }),
  L('冰湖', 'ram2 ram1 ram4', 'nd gr me eg', `
-CC-a-b-cdCC-
-,,,,,,,,,,,-
-,@,,~~~,,@,-
P,,,~~~~~,,,V
P,@,,~~~,,@,V
-,,,,,,,,,,,B
-FF-E--T-SSD-`, { gap: 24, pat: 100 }),
  L('暴風雪', 'ram3 ram2 ram1', 'nd gr me eg mu', `
-a-b-c-d-e-
-,,,,,,,,,-
C,@,,-,,@,C
C,,,,-,,,,C
P,@,,-,,@,V
P,,,,,,,,,V
-FF-E-T-B--`, { wind: { x: 1, y: 0, per: 8 }, dark: 4.2, gap: 27, pat: 110 }),
  L('山頂名店', 'ram1 ram2 ram3 ram4', 'nd gr me eg mu', `
-a-b-c-d-e-T-
-,,,,,,,,,,,-
C,@,PPP-,,@,V
C,,,----,,,,V
C,@,FFF-,,@,B
-,,,,,,,,,,,-
-CC-E-SS-D---`, { gap: 25, pat: 110, plates: 5 }),
  /* 6 蒸籠工廠 */
  L('試運轉', 'dum1 dum2 dum3', 'do me sh mu', `
-acb-d>---MM-
-.....>.....B
C.@...>...@.V
C.....>.....V
C.@...>...@.-
-.....>.....E
-----T-----M-`, { gap: 20 }),
  L('兩條生產線', 'dum1 dum3 dum2', 'do me mu sh', `
-a-b-cdCCC-
-.........-
-.@.....@.-
->>>>>>>>v.
-.@.....@..
M.........V
M.........V
-M--T-E-B--`, { gap: 22 }),
  L('自動門', 'dum1 dum2 dum3', 'do me sh mu', `
-a-b-cd#-MMM-
-......3....-
C.@....#..@.B
C......#....V
C.@....#..@.V
-......4....-
-CC-T--#-E-T-`, { gap: 22, per: 6 }),
  L('輸送地板', 'dum1 dum2 dum3', 'do me sh mu', `
-a-b-c-d-CC-
C.rrrrrrrr.-
C.u.@--@.n.-
-.u.----.n.V
-.u.@--@.n.V
M.llllllll.B
M..........-
-MM-E-T-SSD-`, { gap: 21, pat: 90 }),
  L('全自動大混亂', 'dum1 dum2 dum3', 'do me sh mu', `
-a-b-#C#-c-d-
-....3C4....-
-.@..#C#..@.-
-....#C#....-
-..rrrrrrr..-
-.@.......@..
M....SS.....V
M....-D.....V
-MM-E-T---B--`, { gap: 21, per: 7, pat: 95, plates: 5 }),
  /* 7 火山披薩 */
  L('石窯開火', 'piz1 piz2 piz3', 'pz to ch sa mu', `
-adb-ceOO-
C........B
C..@..@..V
C........V
C..@..@..-
-........E
----T--O--`, { gap: 24, pat: 100 }),
  L('岩漿小溪', 'piz1 piz2 piz3', 'pz to ch sa mu', `
-a-b~~~-OO-
C...~~~...B
C.@.111.@.V
C...~~~...V
C.@.222.@.-
C...~~~...E
-ced~~~-OT-`, { gap: 28, per: 10, pat: 115 }),
  L('丟過去!', 'piz1 piz3 piz2', 'pz to ch mu sa', `
-a-b-~-OOO-
C....~....B
C.@..-..@.V
C....~....V
C.@..-..@.-
C....~....E
-ced-~--T--`, { gap: 28, pat: 115 }),
  L('環形火山', 'piz1 piz2 piz3', 'pz to ch sa mu', `
-a-b-c-d-e-
C.........C
C.@.~~~.@.C
C..~~~~~..C
-..~~~~~..-
O.@.~~~.@.V
O.........V
-OO-E-T-SBD`, { gap: 27, pat: 115 }),
  L('火山爆發', 'piz1 piz2 piz3', 'pz to ch sa mu', `
-a-b-~~~-c-d-
-....111....e
C.@..~~~..@.C
C....~~~....C
C....222....C
O.@..~~~..@.V
O....111....V
-OO-E~~~SSBDT`, { gap: 27, per: 9, pat: 120, plates: 5 }),
  /* 8 星空甜點站 */
  L('無重力奶茶', 'bob1 bob2 bob3', 'bo te mi st', `
-a-b-c-d-B-
-.........-
P.@.x.x.@.V
P.........V
P.@.....@.-
C.........-
-CC-E-T----`, { gap: 18 }),
  L('兩座太空艙', 'cak1 bob2 cak2', 'fl eg st mi cc', `
-a-b-   -OO-
C....   ...B
C.@.x   x@.V
C....   ...V
C.@.y   y@.-
-....   ...E
-ced-   -OT-`, { gap: 24, pat: 100 }),
  L('甜點輸送帶', 'cak1 cak2 bob2', 'fl eg st cc mi', `
-a-b-c-deCC-
-..........-
-.@......@.-
->>>>>>>>>v.
-.@......@..
O.........xV
O.x........V
-OO-E-T-B---`, { gap: 25, pat: 105 }),
  L('隕石帶', 'bob1 cak1 cak2', 'bo te mi fl eg st cc', `
-a-b-c~~~d-e-f-
C.....111.....g
C.@...~~~...@.C
C...x.~~~.y...C
P.@...222...@.V
P...y.~~~.x...V
-PP-E-~~~OO-B-T`, { gap: 25, per: 9, pat: 115, plates: 5 }),
  L('宇宙第一主廚', 'bob1 bob2 cak1 cak2', 'bo te mi fl eg st cc', `
-a-b-c-d-e-f-g-
-......3......-
C.@.x..#..x.@.C
C......#......C
P......4......V
P.@.y..#..y.@.V
P......#......B
-OO-E-T#-SS-D--`, { gap: 21, per: 7, pat: 110, plates: 6 }),
];
/* 每個世界再加 3 關,各有特別規則:6 換菜單(時間過一半就換一批菜)、7 三顆心(跑掉 3 位客人就打烊)、8 大胃王(餵飽就提早收工,剩的時間換成錢) */
export const RULES = { swap: ['換菜單', '時間過一半就換一批菜'], heart: ['三顆心', '跑掉 3 位客人就打烊'], star: ['招牌菜', '輪流當招牌菜,當招牌的時候兩倍價錢'], batch: ['團體客', '一次來一整團,全部出完再多 60 元'], boss: ['大胃王', '餵飽他,剩下的每一秒多 4 元'] };
const X = (rule, n, menu, cr, map, o = {}) => { const m2 = rule === 'swap' ? menu.split(' | ').map(q => q.split(' ')) : null; return { ...L(n, menu.replace(' |', ''), cr, map, o), rule, m2 }; };
const EXTRA = [
  /* 1 巷口小吃店 */
  X('swap', '早餐換午餐', 'sal1 sal2 | sou1 sou4', 'le to on mu', `
-a-CC-b-c-
d........B
-..@..@..-
-.--..--.V
-..@..@..V
T........-
-PP-CC-P--`),
  X('heart', '挑剔的客人', 'sal3 sou1 sal2', 'le to cu', `
--a-b-c---
C........V
C.@.--.@.V
-...--...-
C.@.--.@.B
-........T
--PP--P---`),
  X('boss', '街坊大胃王', 'sou4 sal3 sal1', 'to on mu le cu', `
-a-b-c-d-e-
C.........B
C..@...@..-
-...---...V
C..@...@..V
-.........-
-PP-T-PP-B-`, { eat: 9 }),
  /* 2 漢堡公路 */
  X('swap', '白天漢堡晚上沙拉', 'bur1 bur2 | sal2 bur4', 'bu me ch le to mu', `
-a-b-c-d-e-f-
-..@.....@..-
-...........-
=============
-...........V
C..@.....@..V
C...........T
--FFF-E-B-CC-`, { cars: [{ y: 3, d: 1, v: 3.4, g: 9 }], gap: 22, pat: 90 }),
  X('heart', '四線大道', 'bur1 bur2 bur4', 'bu me ch mu le', `
-CC-a-b-CC-
-.@.....@.V
===========
-.........-
===========
-.@.....@.V
c.........d
--FF-E-BeT-`, { cars: [{ y: 2, d: 1, v: 3, g: 10 }, { y: 4, d: -1, v: 3.3, g: 11 }], gap: 25, pat: 110 }),
  X('boss', '卡車司機的胃', 'bur1 bur2 bur3 bur4', 'bu me ch le to mu', `
-a-b-c-d-e-f-
-..@.....@..-
C...........V
C.CC-FF-FF..V
C...........-
=============
-..@.....@..T
---E-S-S-D-B-`, { cars: [{ y: 5, d: -1, v: 3.6, g: 9 }], gap: 22, pat: 95, plates: 5, eat: 8 }),
  /* 3 港邊壽司 */
  X('swap', '潮水交班', 'sus2 sus0 | sus1 sus4', 'ri no fi cu sh', `
~~~~~~~~~~~
-a-b-c-d-e-
C.........V
C.@.~~~.@.V
-...111...-
-...222...-
P.@.~~~.@.B
P.........T
-P-CC-E----`, { gap: 21, per: 8, pat: 95 }),
  X('heart', '搖搖竹筏', 'sus3 sus2 sus0', 'ri fi no', `
-a-b-~~~-CC-
-....111...-
P.@..~~~.@.V
P....~~~...V
C.@..~~~.@.-
C....222...B
-c-E-~~~-T--`, { gap: 24, per: 8, pat: 110 }),
  X('boss', '鯨魚船長', 'sus1 sus2 sus3 sus4', 'ri no fi cu sh', `
~~~~~~~~~~~~~
-a-b-c-d-e-C-
C...........-
C.@..---..@.V
P....---....V
P.@..---..@.B
P...........-
-CC-E-T-SS-D-
~~~~~~~~~~~~~`, { cat: 1, gap: 21, pat: 95, plates: 5, eat: 9 }),
  /* 4 夜市炸物 */
  X('swap', '宵夜輪流賣', 'fry1 fry2 | fry5 fry4', 'po ck le sh', `
-a-b-c-d-CC-
C..........V
C.@.-RR-.@.V
-...-RR-...-
-.@......@.B
-..........-
-E-S-S-D-T--`, { dark: 3.2, gap: 18 }),
  X('heart', '停電的巷子', 'fry3 fry1 fry2', 'po ck', `
-a-CC#CC-b-
-....3....-
R.@..#..@.R
R....#....R
-.@..#..@.V
-....4....V
-B-E-#-T-B-`, { dark: 3, gap: 20, per: 7, pat: 95 }),
  X('boss', '夜市貓王', 'fry1 fry3 fry4 fry5', 'po ck le sh', `
-a-b--c-d--CC-
C............V
C.@..RRRR..@.V
-............-
-.@..RR--..@.B
-............-
-S-S-D-E-T-B--`, { dark: 3.2, gap: 18, plates: 5, eat: 9 }),
  /* 5 雪山麵館 */
  X('swap', '湯麵換沙拉', 'ram1 ram2 | ram4 sal1', 'nd gr me eg le', `
-a-b-c-d-e-
C,,,,,,,,,V
C,@,PPP,@,V
-,,,,,,,,,-
-,@,FF-,@,B
-,,,,,,,,,T
-CC--E--P--`, { gap: 23, pat: 100 }),
  X('heart', '冰裂縫', 'ram1 ram2 ram4', 'nd gr me eg', `
-aCb-~~-CC-
-,,,,11,,,-
P,@,,~~,@,d
P,,,,~~,,,c
V,@,,~~,@,F
V,,,,22,,,F
-T-B-~~-E--`, { gap: 27, per: 8, pat: 125 }),
  X('boss', '雪怪下山', 'ram1 ram2 ram3 ram4', 'nd gr me eg mu', `
-a-b-c-d-e-C-
-,,,,,,,,,,,C
P,@,FF-FF,@,C
P,,,,,,,,,,,V
P,@,PP-CC,@,V
-,,,,,,,,,,,B
-E--SS--D--T-`, { gap: 23, pat: 110, plates: 5, eat: 6 }),
  /* 6 蒸籠工廠 */
  X('swap', '下午改賣湯', 'dum1 dum2 | dum3 sou3', 'do me sh mu', `
-a-b-c-d-CC-
-..........-
C.@......@.V
-.>>>>>>v..V
C.@......@.-
M..........B
M..........-
-MM-PP-E-T--`, { gap: 22, pat: 95 }),
  X('heart', '會動的地板', 'dum1 dum2 dum3', 'do me sh mu', `
-a-b-CC-c-d-
-....rr....-
C.@..--..@.V
C.n..MM..u.V
-.n..MM..u.B
-.@..--..@.-
-....ll....-
-E--M--M-T--`, { gap: 23, pat: 105 }),
  X('boss', '機器人肚子餓', 'dum1 dum2 dum3', 'do me sh mu', `
-a-b-#-c-d-aC-
-....3.......-
C.@..>..--.@.V
C....#..MM...V
-.@..>..MM.@.B
-....4.......-
-MM-E#T-SS-D--`, { gap: 21, per: 6, pat: 95, plates: 5, eat: 7 }),
  /* 7 火山披薩 */
  X('swap', '披薩換濃湯', 'piz1 piz3 | sou1 piz2', 'pz to ch mu sa', `
-a-b-c-d-e-
C.........C
C.@.~~~.@.C
-...~~~...-
O.@.~~~.@.V
O.........V
-OO-PP-EBT-`, { gap: 26, pat: 115 }),
  X('heart', '斷掉的吊橋', 'piz1 piz2 piz3', 'pz to ch sa mu', `
-a-b-~~-OO-
C....11...C
C.@..~~.@.C
-....22...V
O.@..~~.@.V
O....11...B
-T-E-~~ced-`, { gap: 29, per: 9, pat: 140 }),
  X('boss', '火龍來了', 'piz1 piz2 piz3', 'pz to ch sa mu', `
-a-b-c-d-e-C-
C...........C
C.@..OOO..@.C
-...~~~~~...V
-.@..OOO..@.V
C...........B
-C-E-SS-D-T--`, { gap: 25, pat: 115, plates: 5, eat: 7 }),
  /* 8 星空甜點站 */
  X('swap', '奶茶換蛋糕', 'bob1 bob2 | cak1 cak2', 'bo te mi st fl eg cc', `
-a-b-c-d-e-f-
C...........g
C.@.x...y.@.-
P...--O--...V
P.@.y...x.@.V
P...........B
-O-O-CC-E-T--`, { gap: 21, pat: 100 }),
  X('heart', '漂走的太空艙', 'bob1 cak1 bob2', 'bo te mi fl eg st', `
-abc--  -def-B-
C.....  ......V
C.@..x  x..@..V
P.....  ......-
P.@..y  y..@..C
P.....  ......C
-E-T--  -OOO---`, { gap: 26, pat: 125 }),
  X('boss', '外星大胃王', 'bob1 bob2 cak1 cak2', 'bo te mi fl eg st cc', `
-a-b-c-d-e-f-g-
-.............-
C.@.x.-.-.y.@.C
C....OO-OO....C
P.@.y.-.-.x.@.V
P.............V
P.............B
-E-O-SS-D-T----`, { gap: 21, pat: 110, plates: 6, eat: 11 }),
];
/* 三個混合世界:Y(場景, 規則, ...) */
const Y = (th, rule, ...a) => Object.assign(X(rule, ...a), { th });
const MIXED = [
  /* 9 美食節 */
  Y(0, '', '漢堡配熱湯', 'bur1 sou1 sal1', 'bu me to le', `
-CC-a-b-FF-
C.........-
-.@.---.@.V
-...---...V
-.@.....@.B
c.........-
-d-PP-E-T--`),
  Y(1, 'star', '炸雞漢堡店', 'bur2 fry1 fry2', 'bu me ch po ck', `
-a-b-c-d-e-
C.........-
C.@.F-R.@.V
-...F-R...V
C.@.--R.@.-
-.........B
-CC-E---T--`),
  Y(2, 'batch', '海鮮市集', 'sus3 fry4 sus0', 'ri fi sh', `
~~~~~~~~~~~
-a-b-c--CC-
C.........V
P.@..-..@.V
P....-....-
P.@..-..@.B
-.........-
-RR-E-T-CC-`),
  Y(3, '', '夜市大會師', 'fry1 dum1 fry2', 'po do me ck', `
-a-b--c-d-CC-
C...........V
C.@..R-M..@.V
-....R-M....-
-.@..R-M..@.B
-...........-
-CC--E--T----`, { dark: 3.6 }),
  Y(4, 'swap', '冰上披薩', 'piz1 piz2 | ram1 ram2', 'pz to ch sa nd gr me', `
-a-b-c-d-e-f-
C,,,,,,,,,,,g
C,@,OO-PP,@,V
-,,,-----,,,V
C,@,FF-P-,@,B
-,,,,,,,,,,,-
-O-CC--E--T--`, { gap: 25, pat: 110 }),
  Y(5, 'heart', '工廠員工餐', 'bur1 dum1 sou1', 'bu me do to', `
-a-b-c-d-CC-
C..........-
-.@......@.V
-.>>>>>>v..V
C.@......@.B
-..........-
-F-MM-PP-ET-`, { gap: 22, pat: 105 }),
  Y(6, 'star', '熔岩烤肉', 'piz1 bur2 bur3', 'pz to ch bu me le', `
-a-b-c-d-e-f-
C...........C
C.@.~~~~~.@.C
-...........-
O.@.~~~~~.@.V
O...........V
-OO-FFF-E-BT-`, { gap: 25, pat: 110 }),
  Y(7, 'boss', '美食節決賽', 'bob2 cak1 sus3 fry1', 'st mi fl eg ri fi po', `
-a-b-c-d-e-f-g-
C.............C
C.@..PP-OO..@.C
-.............V
-.@..RR-OO..@.V
-.............B
-CC-E--SS-D-T--`, { gap: 20, pat: 100, plates: 5, eat: 10 }),
  /* 10 機關樂園 */
  Y(1, '', '結冰的馬路', 'bur1 bur2 sal1', 'bu me ch le', `
-a-b-CC-c-d-
-,,,,,,,,,,-
-,@,,,,,,@,-
============
-,@,,,,,,@,V
C,,,,,,,,,,V
-FFF-E-B-T--`, { cars: [{ y: 3, d: 1, v: 3, g: 10 }], gap: 23, pat: 95 }),
  Y(7, 'star', '輸送帶與傳送門', 'bob1 bob2 bob3', 'bo te mi st', `
-a-b-c-d-CC-
-..........-
P.@.x..y.@.-
P.>>>>>>v..V
P.@.y..x.@.V
-..........B
-CC-E--T----`, { gap: 18 }),
  Y(2, '', '浮橋加大風', 'sus2 sus3 sus0', 'ri fi no', `
-a-b-~~~-CC-
C....111...-
C.@..~~~.@.V
P....222...V
P.@..~~~.@.-
P....111...B
-c-E-~~~-T--`, { wind: { x: 0, y: 1, per: 8 }, gap: 24, per: 7, pat: 105 }),
  Y(3, 'heart', '夜晚的車陣', 'fry1 fry2 fry3', 'po ck', `
-a-CC--CC-b-
-..........-
-.@......@.-
============
-.@......@.V
R..........V
-RR-E--B-T--`, { dark: 4, cars: [{ y: 3, d: -1, v: 3.2, g: 10 }], gap: 20, pat: 100 }),
  Y(5, 'batch', '旋轉地板', 'dum1 dum2 dum3', 'do me sh mu', `
-a-b-c-d-CC-
C.r.....r..-
C.u.@MM@.n.V
-.u.----.n.V
-.u.@--@.n.B
C.ulllllll.-
-MM--E--T---`, { gap: 21, pat: 95 }),
  Y(4, 'swap', '滑冰過橋', 'ram1 ram2 | sou1 sal1', 'nd gr me to le', `
-a-b-~~-c-d-
C,,,,11,,,,e
C,@,,~~,,@,V
P,,,,22,,,,V
P,@,,~~,,@,C
P,,,,11,,,,C
-CCBE~~-FFT-`, { gap: 25, per: 8, pat: 115 }),
  Y(6, 'star', '岩漿自動門', 'piz1 piz3 piz2', 'pz to ch mu sa', `
-a-b-c#d-e-C-
C.....3.....C
C.@...#...@.C
-.....#.....-
O.@...#...@.V
O.....4.....V
-OO-E-#OO-BT-`, { gap: 27, per: 6, pat: 120 }),
  Y(7, 'boss', '機關大魔王', 'bob1 cak1 bob2', 'bo te mi fl eg st', `
-a-b-c-#-d-e-f-
C......3......C
C.@.x..#..x.@.C
P......#......-
P.@.rrr#lll.@.V
P......4......V
-OO-ET-#-SSDB--`, { gap: 22, per: 6, pat: 105, plates: 6, eat: 9 }),
  /* 11 大師殿堂 */
  Y(0, '', '四大菜系', 'sal3 bur2 sou1 fry1', 'le to cu bu me ch po', `
-a-b-c-d-e-f-g-
C.............C
C.@..FF-RR..@.C
-.............V
-.@..PP-PP..@.V
-.............B
-CC-E--SS-D-T--`, { gap: 18, pat: 85, plates: 5 }),
  Y(1, 'batch', '公路旅行團', 'bur2 bur3 fry1 fry3', 'bu me le to ch po ck', `
-a-b-c-d-e-f-
-..@.....@..g
C...........C
C..FF---RR..C
=============
-..@.....@..V
-...........V
-C-E-SS-D-BT-`, { cars: [{ y: 4, d: 1, v: 3.4, g: 9 }], gap: 22, pat: 100, plates: 5 }),
  Y(2, 'heart', '颱風夜', 'sus1 sus2 sus3 sus4', 'ri no fi cu sh', `
~~~~~~~~~~~~
-a-b-c-d-e--
C..........V
C.@.PP-P.@.V
-...----...-
C.@......@.B
-..........-
-CC-E-T-SSD-`, { wind: { x: 1.2, y: 0, per: 7 }, dark: 4.5, gap: 21, pat: 95, plates: 5 }),
  Y(3, 'swap', '黑暗料理', 'fry3 fry5 | sou4 bur4', 'po ck le to on mu bu', `
-a-b-c-d-e-f-
C...........g
C.@.RR-FF.@.C
-...-----...V
C.@.PP-PP.@.V
-...........B
-E--SS-D-T---`, { dark: 3.2, gap: 20, pat: 95, plates: 5 }),
  Y(4, 'star', '雪山大亂鬥', 'ram2 ram3 ram4', 'nd gr me eg mu', `
-a-b-c-d-e-C-
C,,,,,,,,,,,C
P,@,FF-FF,@,C
P,,,~~~~~,,,V
P,@,PP-CC,@,V
-,,,,,,,,,,,B
-E--SS-D--T--`, { gap: 24, pat: 115, plates: 5 }),
  Y(5, 'batch', '無人工廠', 'dum1 dum2 dum3 sou3', 'do me sh mu', `
-a-b-c-d-CCC-
C...........-
C.@.MM-MM.@.V
-...>>>>>...V
-.@.PP-PP.@.B
-...........-
-E--SS-D--T--`, { gap: 21, pat: 95, plates: 5 }),
  Y(6, 'heart', '火山口', 'piz1 piz2 piz3 bur2', 'pz to ch sa mu bu me', `
-a-b-c-d-e-f-
C...........g
C.@.~~~~~.@.C
-...~~~~~...C
O.@.OO-FF.@.V
O...........V
-OO-E-SSD-BT-`, { gap: 25, pat: 120, plates: 5 }),
  Y(7, 'boss', '廚神之戰', 'bob2 cak1 ram1 fry2', 'st mi fl eg nd gr ck', `
-a-b-c-d-e-f-g-
C.............C
C.@.x.PP-RR.@.C
-......----...V
P.@.OO-OO.x.@.V
-.............B
-CC-E--SS-D-T--`, { gap: 19, pat: 95, plates: 6, eat: 11 }),
];
/* l.w:用哪個場景(圖、音樂);l.g:選關時在第幾個世界
   編號:0~39 原本的關卡、40~47 不打烊、48 今日特餐、49~72 特別關、73~96 混合世界(紀錄都照編號存,所以舊的不能改) */
LEVELS.forEach((l, i) => { l.i = i; l.w = Math.floor(i / 5); l.no = i % 5 + 1; }); EXTRA.forEach((l, k) => { l.i = 49 + k; l.w = Math.floor(k / 3); l.no = 6 + k % 3; LEVELS.push(l); }); LEVELS.forEach(l => { l.g = l.w; }); MIXED.forEach((l, k) => { l.i = 73 + k; l.w = l.th; l.g = 8 + Math.floor(k / 8); l.no = k % 8 + 1; LEVELS.push(l); }); LEVELS.forEach(l => { l.W = l.map[0].length; l.H = l.map.length; });
/* 兩個電腦隊友(普通)的平均收入,tools/cook_test.mjs --par 量出來的;星星的門檻從這裡算 */
export const PAR = [564, 570, 614, 566, 469, 450, 362, 369, 383, 404, 536, 304, 299, 436, 132, 453, 409, 419, 200, 433, 402, 393, 308, 358, 363, 458, 375, 368, 334, 231, 496, 244, 431, 301, 137, 500, 519, 257, 630, 513, 0, 0, 0, 0, 0, 0, 0, 0, 0, 982, 639, 630, 555, 648, 541, 584, 512, 599, 636, 489, 575, 776, 323, 467, 654, 555, 427, 763, 385, 629, 1183, 1164, 842, 702, 1017, 868, 753, 622, 671, 929, 673, 629, 1585, 376, 687, 722, 285, 476, 803, 549, 524, 564, 624, 581, 637, 513, 744]; // 照編號排,40~48 不用
const TEAM = { 1: 0.6, 2: 1, 3: 1.25, 4: 1.45 };
/* 不打烊:每個世界一間,出一道菜加幾秒,越後面訂單越密、加的時間越少 */
export const ALL = [...LEVELS.slice(0, 40), ...WORLDS.slice(0, 8).map((_, w) => ({ ...LEVELS[w * 5 + 1], i: 40 + w, n: '不打烊', end: 1, T: 80, gap: 17 })), null, ...LEVELS.slice(40)];
export const inWorld = w => LEVELS.filter(l => l.g === w).sort((a, b) => a.no - b.no), nextOf = i => { const l = ALL[i]; if (!l || l.end || i === 48) return -1; return l.no === 8 ? l.g < 7 ? (l.g + 1) * 5 : l.g < WORLDS.length - 1 ? 73 + (l.g - 7) * 8 : -1 : l.no === 5 && l.g < 8 ? 49 + l.w * 3 : i + 1; }; // 下一關
/* 吃飽要幾道菜(看人數)、現在賣哪些菜 */
export const eatN = (lv, n) => Math.round(lv.eat * (TEAM[n] || 1)), LIVES = 3, starNow = G => G.lv.menu[Math.floor(G.t / STAR) % G.lv.menu.length], STAR = 25, menuNow = G => G.lv.m2 ? G.lv.m2[G.t < G.lv.T / 2 ? 0 : 1] : G.lv.menu;
/* 今日特餐:每天挑一關,換兩樣規則;大家的手機都用房主的日期(d = 從 1970 算第幾天) */
export const DAY = 48, MODS = { gold: ['黃金菜單', '每道菜 1.5 倍價錢'], rush: ['客人很急', '耐心少四分之一'], fire: ['火力全開', '鍋子快一倍'], dark: ['停電的一天', '只看得到身邊'], wild: ['狀況連連', '突發狀況多一倍'], many: ['大排長龍', '訂單來得更快'] };
export function today(d) { const q = rng(d * 7919 + 13), src = LEVELS[2 + Math.floor(q() * 38)], hard = ['rush', 'dark', 'wild', 'many'].filter(k => !(k === 'dark' && src.dark)), mods = [q() < 0.6 ? 'gold' : 'fire', hard[Math.floor(q() * hard.length)]], has = k => mods.includes(k); ALL[DAY] = { ...src, i: DAY, day: d, src: src.i, n: src.n, mods, T: 150, pat: src.pat * (has('rush') ? 0.75 : 1), gap: src.gap * (has('many') ? 0.7 : 1), dark: has('dark') ? 3.4 : src.dark }; return ALL[DAY]; }
export const dayNo = (t = Date.now()) => Math.floor((t - new Date(t).getTimezoneOffset() * 6e4) / 864e5);
/* 每關的任務:過關再加上做到這個,就有獎牌 */
const MIS = { sign: ['出 4 份招牌菜', G => (G.sign || 0) > 3], grp: ['3 團客人都滿意', G => (G.grps || 0) > 2], early: ['提早 20 秒餵飽他', G => (G.rest || 0) >= 20], miss: ['不讓客人跑掉', G => !G.miss], burn: ['沒有東西燒焦', G => !G.burns], fever: ['忙翻天時間 2 次', G => G.fevers > 1], tip: ['小費賺到 60 元', G => G.tips >= 60], row: ['連續 5 道照順序出', G => G.best > 4], fall: ['沒有人跌倒', G => !G.falls] };
export function mission(i) { const l = ALL[i]; if (l.end || i === DAY) return null; if (l.rule) { const k = { swap: 'row', heart: 'miss', boss: 'early', star: 'sign', batch: 'grp' }[l.rule]; return { k, t: MIS[k][0], ok: MIS[k][1] }; } const s = l.map.join(''), k = i < 2 ? ['miss', 'row'][i] : ['row', ...(l.cars || /[~12]/.test(s) ? ['fall'] : ['miss']), 'tip', ...(/[PFRMO]/.test(s) ? ['burn'] : []), 'fever'][i * 3 % (4 + (/[PFRMO]/.test(s) ? 1 : 0))]; return { k, t: MIS[k][0], ok: MIS[k][1] }; }
/* 店鋪升級(每項最多 lv 級) */
export const SHOP = { shoe: { n: '防滑好鞋', d: '大家跑得更快', lv: 3 }, knife: { n: '鋒利菜刀', d: '切菜更快', lv: 3 }, pot: { n: '厚底好鍋', d: '煮得更快', lv: 3 }, plate: { n: '備用盤子', d: '多一個盤子', lv: 2 }, tea: { n: '迎賓熱茶', d: '客人更有耐心', lv: 3 } }, COST = [600, 1800, 4000];
export const GIFT = { cash: '紅包', time: '時鐘', tea: '熱茶', fire: '辣椒', pot: '魔法鍋' };
export const goals = (lv, n) => lv === DAY ? goals(ALL[DAY].src, n).map(v => Math.round(v * (ALL[DAY].mods.includes('gold') ? 1.4 : 1) / 10) * 10) : ALL[lv].end ? [500, 1100, 2000] : [0.25, 0.52, 0.8].map(k => Math.max(20, Math.round((PAR[lv] || 200) * k * (TEAM[n] || 1) / 10) * 10));

/* ---------- 小工具 ---------- */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function rng(a) { return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const minus = (a, b) => { a = a.slice(); for (const x of b) { const i = a.indexOf(x); if (i < 0) return null; a.splice(i, 1); } return a; }; // a 扣掉 b;b 有多的回傳 null
const FLOOR = '.,1234unlrxy=@~', ALWAYS = '.,unlrxy=@'; // 可以走上去的格子;永遠都在的地板
export const isFloor = c => FLOOR.includes(c);
export const SPEED = 3.7, CHOP = 2.6, WASH = 2.2, BURN = 13;
export const cookNeed = (G, n) => (4.5 + 2.6 * n) * G.ck;

/* ---------- 開一關 ---------- */
export function newGame(li, slots, seed = 1, { up = {}, who = [] } = {}) { // up:店鋪等級;who:每個人的廚師 id(專長)
  const lv = ALL[li], W = lv.W, H = lv.H, ch = lv.map.join('').split(''), starts = [];
  ch.forEach((c, i) => { if (c === '@') { starts.push(i); ch[i] = lv.map.some(r => r.includes(',')) ? ',' : '.'; } });
  const G = { li, lv, W, H, ch, ch0: ch.slice(), t: 0, left: lv.T, items: ch.map(() => null), st: ch.map(c => COOKER[c] ? { c: [], p: 0, s: 0 } : c === 'S' ? { d: 0, c: 0, p: 0 } : c === 'B' || c === 'D' ? { n: 0 } : null),
    fire: ch.map(() => 0), orders: [], oid: 1, next: 0, coins: 0, combo: 0, heat: 0, fv: 0, ok: 0, miss: 0, tips: 0, ret: [], fly: [], id: 1, fx: [], dirty: new Set(), R: rng(seed), cat: null, catT: 16, over: false, n: slots.length, cars: lv.cars || [], burns: 0, falls: 0, fevers: 0, gifts: 0, row: 0, best: 0, gift: null, gT: 22, up, burn: BURN * (who.includes('yue') ? 1.6 : 1), ck: (1 - 0.08 * (up.pot || 0)) * (lv.mods && lv.mods.includes('fire') ? 0.5 : 1), gold: lv.mods && lv.mods.includes('gold') ? 1.5 : 1, ev: null, eT: 24, done: {}, fever: FEVER + (who.includes('tan') ? 5 : 0), ice: who.includes('shuang'), kind: who.includes('mei') ? 1.2 : 1 };
  const bs = ch.flatMap((c, i) => c === 'B' ? [i] : []); for (let k = 0; k < lv.plates + (slots.length > 2 ? 1 : 0) + (up.plate || 0); k++) G.st[bs[k % bs.length]].n++;
  G.wild = !!(lv.mods && lv.mods.includes('wild')); G.wash = ch.includes('S'); ch.forEach((c, i) => { if (c === 'E') G.items[i] = { id: G.id++, k: 'x' }; });
  // 第 1、2 位站在左右兩邊:隔開的廚房才會兩邊都有人
  const L0 = starts.slice().sort((a, b) => a % W - b % W), ord = [L0[0], L0[L0.length - 1], ...L0.slice(1, -1)];
  G.ps = slots.map((s, k) => { const i = ord[k % ord.length]; return { s, sk: who[k] || '', x: i % W + 0.5, y: Math.floor(i / W) + 0.5, hx: i % W + 0.5, hy: Math.floor(i / W) + 0.5, vx: 0, vy: 0, ix: 0, iy: 0, a: Math.PI / 2, hold: null, act: 0, at: -1, b: 0, dash: 0, dcd: 0, dead: 0, tp: 0 }; });
  return G;
}

/* ---------- 地板、會動的東西(大家的手機用同一個時間算,不用傳) ---------- */
export const period = G => G.lv.per || 8;
export const phase = (G, t = G.t) => Math.floor(t / period(G)) % 2;
export const phaseLeft = G => period(G) - G.t % period(G);
export function solid(G, i) { // 站得住嗎(橋、水)
  const c = G.ch[i]; if (c === '1') return phase(G) === 0; if (c === '2') return phase(G) === 1; return c !== '~';
}
export function blocked(G, x, y, self = -1) { // 走不進去
  if (x < 0 || y < 0 || x >= G.W || y >= G.H) return true; const i = y * G.W + x, c = G.ch[i];
  if (c === '3') return phase(G) === 0 && i !== self; if (c === '4') return phase(G) === 1 && i !== self; return !isFloor(c);
}
export function carsAt(G, t = G.t) { // 每台車的中心位置
  const out = []; G.cars.forEach((c, k) => { const len = (c.x != null ? G.H : G.W) + 6, n = Math.max(1, Math.floor(len / c.g)), sp = len / n; for (let j = 0; j < n; j++) { let q = (t * c.v + j * sp + k * 3.7) % len; if (c.d < 0) q = len - q; q -= 3; out.push(c.x != null ? { x: c.x + 0.5, y: q, d: c.d, v: 1, k: k * 9 + j } : { x: q, y: c.y + 0.5, d: c.d, v: 0, k: k * 9 + j }); } }); return out;
}
export function windAt(G, t = G.t) { const w = G.lv.wind; if (!w) return [0, 0, 0]; const u = t % w.per, on = u > w.per * 0.55 ? 1 : 0, s = Math.floor(t / w.per) % 2 ? -1 : 1; return [w.x * s * on, w.y * s * on, on ? 0 : u > w.per * 0.55 - 1.4 ? s : 0]; }

/* 突發狀況:第二個世界開始,一關會來兩三次(t 還有幾秒;i 打翻的地板;r 幸運的菜) */
export const EV = { dark: ['停電了!', '只看得到身邊,小心走'], rush: ['旅行團來了!', '出餐多三成的錢'], lucky: ['美食節目來採訪!', '這道菜兩倍價錢'], slip: ['湯打翻了!', '地板滑滑的,提早煞車'], turbo: ['瓦斯加壓!', '鍋子快一倍'] };
export const wet = (G, i) => !!(G.ev && G.ev.k === 'slip' && G.ev.i.includes(i));
function evStep(G, dt) {
  const e = G.ev; if (e) { if ((e.t -= dt) <= 0) { G.ev = null; G.eT = (24 + G.R() * 14) * (G.wild ? 0.5 : 1); } return; }
  if (G.lv.src != null ? G.lv.src < 5 && !G.wild : G.lv.g === 0 && !G.lv.rule) return; if (G.left < 22 || (G.eT -= dt) > 0) return;
  const ks = ['rush', 'lucky', 'slip', ...(G.lv.dark ? [] : ['dark']), ...(G.ch.some(c => COOKER[c]) ? ['turbo'] : [])].filter(k => k !== G.lastE), k = G.lastE = ks[Math.floor(G.R() * ks.length)]; G.ev = { k, t: { dark: 10, rush: 22, lucky: 22, slip: 13, turbo: 15 }[k] };
  if (k === 'lucky') { const m = menuNow(G); G.ev.r = m[Math.floor(G.R() * m.length)]; };
  if (k === 'rush') G.oT = 0, G.more = 2;
  if (k === 'slip') { const f = G.ch.flatMap((c, i) => c === '.' ? [i] : []), a = f[Math.floor(G.R() * f.length)] || 0; G.ev.i = f.filter(i => Math.hypot(i % G.W - a % G.W, Math.floor(i / G.W) - Math.floor(a / G.W)) < 1.9); }
  ev(G, 'ev', k === 'slip' ? G.ev.i[0] || 0 : 0, k, G.ev.r || '');
}

/* 走一步:房主和自己的手機(預測)都用這個 */
export function moveP(G, p, dt) {
  if (p.dead > 0) return; const ci = Math.floor(p.y) * G.W + Math.floor(p.x), c = G.ch[ci], m = Math.hypot(p.ix, p.iy), k = m > 1 ? 1 / m : 1;
  if (m > 0.12) p.a = Math.atan2(p.iy, p.ix);
  let sp = SPEED * (G.fv > 0 ? 1.15 : 1) * (p.sk === 'leo' ? 1.1 : 1) * (1 + 0.04 * (G.up.shoe || 0)), sea = p.sk === 'hai', tx = p.ix * k * sp, ty = p.iy * k * sp; if (p.dcd > 0) p.dcd -= dt; if (p.dash > 0) { p.dash -= dt; tx = Math.cos(p.a) * SPEED * 2.5; ty = Math.sin(p.a) * SPEED * 2.5; }
  const g = 1 - Math.exp(-((c === ',' || wet(G, ci)) && p.dash <= 0 && !sea ? 3.4 : 16) * dt); p.vx += (tx - p.vx) * g; p.vy += (ty - p.vy) * g;
  const w = sea ? [0, 0] : windAt(G); let ox = w[0], oy = w[1]; if (c === 'u') oy -= 1.5; else if (c === 'n') oy += 1.5; else if (c === 'l') ox -= 1.5; else if (c === 'r') ox += 1.5;
  const r = 0.3, sx = (p.vx + ox) * dt, sy = (p.vy + oy) * dt, hit = (x, y) => { for (const [a, b] of [[-r, -r], [r, -r], [-r, r], [r, r]]) if (blocked(G, Math.floor(x + a), Math.floor(y + b), ci)) return true; return false; };
  if (!hit(p.x + sx, p.y)) p.x += sx; else { p.vx = 0; if (sx && !sy) nudge(p, G, 'y', Math.sign(sx), dt, ci); }
  if (!hit(p.x, p.y + sy)) p.y += sy; else { p.vy = 0; if (sy && !sx) nudge(p, G, 'x', Math.sign(sy), dt, ci); }
}
/* 廚師之間不會互相擋住:直接穿過去,窄走道也不會卡住 */
export const open = (G, x, y, ci) => { const r = 0.3; for (const [a, b] of [[-r, -r], [r, -r], [-r, r], [r, r]]) if (blocked(G, Math.floor(x + a), Math.floor(y + b), ci)) return false; return true; }; // 這個位置站得下嗎
function nudge(p, G, ax, s, dt, ci) { // 差一點點就能走進門縫的時候,幫忙對準
  const cx = Math.floor(p.x), cy = Math.floor(p.y), nx = ax === 'y' ? cx + s : cx, ny = ax === 'y' ? cy : cy + s; if (blocked(G, nx, ny, ci)) return; const c = (ax === 'x' ? cx : cy) + 0.5, d = c - p[ax]; p[ax] += clamp(d, -2.4 * dt, 2.4 * dt);
}

/* 面前的那一格(拿、放、切都是對它);沒有回傳 -1 */
export function target(G, p) {
  if (p.dead > 0) return -1; const cx = Math.floor(p.x), cy = Math.floor(p.y), fx = Math.cos(p.a), fy = Math.sin(p.a); let best = -1, bs = 1e9;
  for (let y = cy - 1; y <= cy + 1; y++) for (let x = cx - 1; x <= cx + 1; x++) {
    if (x < 0 || y < 0 || x >= G.W || y >= G.H) continue; const i = y * G.W + x, c = G.ch[i], fl = isFloor(c); if (c === '#' || c === ' ' || (fl && !G.items[i])) continue;
    const ex = clamp(p.x, x, x + 1) - p.x, ey = clamp(p.y, y, y + 1) - p.y, e = Math.hypot(ex, ey), dx = x + 0.5 - p.x, dy = y + 0.5 - p.y, d = Math.hypot(dx, dy) || 1e-3, dot = (dx * fx + dy * fy) / d;
    if (e > 0.62 || (dot < 0.45 && d > 0.55)) continue; const s = d - dot * 1.1 + (fl ? -0.3 : 0); if (s < bs) { bs = s; best = i; }
  } return best;
}

/* ---------- 規則:能不能放在一起 ---------- */
export const fits = (G, c) => G.lv.menu.some(r => minus(REC[r].t, c)); // 盤子上這些東西,還有機會變成菜單上的菜嗎
const cookFits = (G, k, c) => fits(G, c.map(t => t + k));
export const cookable = (G, i, t) => { const K = COOKER[G.ch[i]], s = G.st[i]; return K && !G.fire[i] && s.s < 3 && s.c.length < K.cap && !isCooked(t) && cookFits(G, K.k, [...s.c, t]); };
const top = c => '-CE^v<>'.includes(c); // 檯面上可以放東西
const mk = (G, o) => ({ id: G.id++, ...o }), touch = (G, i) => G.dirty.add(i), ev = (G, k, i, ...a) => G.fx.push([k, i, ...a]);
export const whyNot = (G, i, t) => { // 為什麼不能下鍋
  const K = COOKER[G.ch[i]], s = G.st[i], n = ING[t.slice(0, 2)].n, C = Object.values(COOKER).filter(q => G.lv.map.join('').includes(Object.keys(COOKER).find(k => COOKER[k] === q))), can = (k, t) => cookFits(G, k, [t]);
  if (G.fire[i]) return '著火了,先滅火!'; if (s.s === 3) return '燒焦了,先清掉'; if (isCooked(t)) return '已經煮好了,拿盤子裝';
  if (!can(K.k, t)) { if (t.length === 2 && ING[t].c && can(K.k, t + 'c')) return n + '要先切'; const o = C.find(q => can(q.k, t) || (t.length === 2 && ING[t].c && can(q.k, t + 'c'))); return o ? `${n}要用${o.n}` : `${n}不用煮,${t.length === 2 && ING[t].c ? '切好' : ''}直接裝盤`; }
  return s.c.length >= K.cap ? K.n + '滿了' : `${n}跟鍋裡的不搭`;
};
export const chopped = it => it.k === 'i' && it.t.length === 2 && ING[it.t].c;

/* 爐子(鍋子、烤箱…)可以整座端走:空手按「拿」,放到旁邊的空檯面上;端著的時候不會繼續煮。k:'w' c:哪一種 s:裡面煮到哪 o:原本的位置 */
const stoveTo = (G, i, h) => { G.ch[i] = h.c; G.st[i] = h.s; touch(G, i); };

/* 砧板:一次只有一個人切。誰在切(不算自己);-1 = 沒有人 */
export const chopper = (G, i, p) => G.ps.findIndex(q => q !== p && q.act === 1 && q.at === i && !(q.dead > 0));
/* 真人剛放上去、或正在切的菜,電腦隊友不要碰;人走開或放了 8 秒都沒切,電腦才接手 */
const own = (G, i, p) => { (G.own = G.own || {})[i] = { id: G.items[i].id, p, t: G.t }; };
function reserved(G, i, p) { if (chopper(G, i, p) >= 0) return true; const o = G.own && G.own[i], it = G.items[i]; return !!(o && it && o.id === it.id && o.p !== p && G.t - (o.p.ai ?? -9) > 0.5 && G.t - o.t < 8 && !(o.p.dead > 0) && Math.hypot(o.p.x - i % G.W - 0.5, o.p.y - Math.floor(i / G.W) - 0.5) < 2.4); }

/* 按「拿 / 放」 */
export function grab(G, p, bot) {
  const i = target(G, p); if (i < 0) return p.hold && p.hold.k !== 'w' && dropFloor(G, p); const c = G.ch[i], h = p.hold, it = G.items[i], s = G.st[i], no = () => { ev(G, 'no', i, p.s); return false; }, ok = (k = 'pick') => { touch(G, i); ev(G, k, i, p.s); p.act = 0; return true; };
  if (G.fire[i]) return no();
  if (!h) {
    if (it && chopper(G, i, p) >= 0) return no(); // 別人正在切:不能搶走
    if (it) { p.hold = it; G.items[i] = null; return ok(); }
    if (c >= 'a' && c <= 'h') { p.hold = mk(G, { k: 'i', t: G.lv.cr[c.charCodeAt(0) - 97] }); return ok('crate'); }
    if (c === 'B' && s.n) { s.n--; p.hold = mk(G, { k: 'p', c: [] }); return ok(); }
    if (c === 'D' && s.n) { p.hold = mk(G, { k: 'd', n: s.n }); s.n = 0; return ok(); }
    if (c === 'S' && s.c) { s.c--; p.hold = mk(G, { k: 'p', c: [] }); return ok(); }
    if (COOKER[c] && s.s === 3) { Object.assign(s, { c: [], p: 0, s: 0 }); p.hold = mk(G, { k: 'b' }); return ok(); }
    if (COOKER[c] && !bot) { p.hold = mk(G, { k: 'w', c, s, o: i }); G.ch[i] = '-'; G.st[i] = null; return ok('lift'); }
    return no();
  }
  if (h.k === 'w') { if (c !== '-' || it) return no(); stoveTo(G, i, h); p.hold = null; return ok('set'); }
  if (c === 'T') { if (h.k === 'p') { if (!h.c.length) return no(); h.c = []; } else if (h.k === 'x' || h.k === 'd') return no(); else p.hold = null; return ok('trash'); }
  if (h.k === 'd') { if (c === 'S') { s.d += h.n; p.hold = null; return ok('put'); } if (top(c) && !it) { G.items[i] = h; p.hold = null; return ok('put'); } if (c === 'D') { s.n += h.n; p.hold = null; return ok('put'); } return no(); }
  if (h.k === 'p') {
    if (c === 'V') return serve(G, p, i);
    if (COOKER[c]) { const o = s.c.map(t => t + COOKER[c].k); if (s.s === 2 && fits(G, [...h.c, ...o])) { h.c = [...h.c, ...o].sort(); Object.assign(s, { c: [], p: 0, s: 0 }); return ok('plate'); } return no(); }
    if (c >= 'a' && c <= 'h') { const t = G.lv.cr[c.charCodeAt(0) - 97]; if (fits(G, [...h.c, t])) { h.c = [...h.c, t].sort(); return ok('plate'); } return no(); }
    if (it && it.k === 'i' && fits(G, [...h.c, it.t])) { h.c = [...h.c, it.t].sort(); G.items[i] = null; return ok('plate'); }
    if (it && it.k === 'p' && fits(G, [...h.c, ...it.c])) { h.c = [...h.c, ...it.c].sort(); it.c = []; if (!it.c.length && h.c.length) return ok('plate'); }
    if (c === 'B' && !h.c.length) { s.n++; p.hold = null; return ok('put'); }
  }
  if (h.k === 'i') {
    if (COOKER[c]) { if (cookable(G, i, h.t)) { s.c.push(h.t); if (s.s === 2) s.s = 1; if (!s.s) s.s = 1; p.hold = null; return ok('cook'); } return no(); }
    if (it && it.k === 'p' && fits(G, [...it.c, h.t])) { it.c = [...it.c, h.t].sort(); p.hold = null; return ok('plate'); }
    if (c >= 'a' && c <= 'h' && G.lv.cr[c.charCodeAt(0) - 97] === h.t) { p.hold = null; return ok('put'); }
  }
  if ((top(c) || isFloor(c)) && !it) { G.items[i] = h; p.hold = null; if (c === 'C' && h.k === 'i') own(G, i, p); return ok('put'); }
  if (it && isFloor(c)) return dropFloor(G, p);
  return no();
}
function dropFloor(G, p) { const x = Math.floor(p.x + Math.cos(p.a) * 0.7), y = Math.floor(p.y + Math.sin(p.a) * 0.7); for (const [a, b] of [[x, y], [Math.floor(p.x), Math.floor(p.y)]]) { const i = b * G.W + a; if (!blocked(G, a, b) && ALWAYS.includes(G.ch[i]) && G.ch[i] !== '=' && !G.items[i]) { G.items[i] = p.hold; p.hold = null; touch(G, i); ev(G, 'put', i, p.s); return true; } } return false; }
export const FEVER = 12; // 「忙翻天時間」:照順序出餐四次就有,12 秒內 1.5 倍價錢、跑得更快、切得更快
function serve(G, p, i) {
  const h = p.hold, k = G.orders.findIndex(o => { const m = minus(REC[o.r].t, h.c); return m && !m.length; }); if (k < 0) { ev(G, 'wrong', i, p.s); return false; }
  const o = G.orders.splice(k, 1)[0]; G.combo = k === 0 ? Math.min(4, G.combo + 1) : 1; const tip = Math.round(clamp(o.left / o.pat, 0, 1) * 8) * G.combo * (p.sk === 'nana' ? 2 : 1), v = Math.round((price(o.r) * (o.v ? 2 : 1) + tip) * (G.fv > 0 ? 1.5 : 1) * G.gold * (G.lv.rule === 'star' && starNow(G) === o.r ? (G.sign = (G.sign || 0) + 1, 2) : 1) * (G.ev ? G.ev.k === 'rush' ? 1.3 : G.ev.k === 'lucky' && G.ev.r === o.r ? 2 : 1 : 1)); G.coins += v; G.tips += tip; G.ok++; G.done[o.r] = (G.done[o.r] || 0) + 1; p.hold = null; G.ret.push([G.t + (G.wash ? 6 : 4), 1]); ev(G, 'serve', i, p.s, v, G.combo, o.r); if (G.fv <= 0 && (G.heat += k === 0 ? 0.25 : 0.12) >= 0.99) { G.heat = 0; G.fv = G.fever; G.fevers++; ev(G, 'fever', i, p.s); } G.row = k === 0 ? G.row + 1 : 0; G.best = Math.max(G.best, G.row); if (G.lv.end) { const t = Math.max(4, Math.round(12 - G.ok * 0.2)); G.left = Math.min(120, G.left + t); ev(G, 'more', i, p.s, t); } return true;
}

/* 按「動作」:切、洗、丟;拿滅火器是噴 */
export function action(G, p) {
  const h = p.hold; if (p.dead > 0) return; if (h && h.k === 'x') { p.act = 3; return; } if (h && h.k === 'i') return toss(G, p); if (h) return dash(G, p);
  const i = target(G, p); if (i >= 0 && !G.fire[i]) { const it = G.items[i], s = G.st[i]; if (G.ch[i] === 'C' && it && chopped(it) && chopper(G, i, p) < 0) { p.act = 1; p.at = i; own(G, i, p); return; } if (G.ch[i] === 'S' && s.d) { p.act = 2; p.at = i; return; } } dash(G, p);
}
export function dash(G, p) { if (p.dcd > 0 || p.dead > 0) return; p.dash = 0.2; p.dcd = p.sk === 'leo' ? 0.45 : 0.75; p.act = 0; ev(G, 'dash', Math.floor(p.y) * G.W + Math.floor(p.x), p.s); }
function toss(G, p) { const it = p.hold, fx = Math.cos(p.a), fy = Math.sin(p.a); p.hold = null; G.fly.push({ it, x: p.x + fx * 0.4, y: p.y + fy * 0.4, x0: p.x, y0: p.y, vx: fx * 9, vy: fy * 9, t: 0, T: 0.56, s: p.s }); ev(G, 'throw', Math.floor(p.y) * G.W + Math.floor(p.x), p.s); }
function land(G, f, i) { // 東西落在這一格;放不下就找旁邊
  const tryAt = j => { const c = G.ch[j]; if (j < 0 || c == null || G.fire[j]) return false; if (COOKER[c] && cookable(G, j, f.it.t)) { const s = G.st[j]; s.c.push(f.it.t); s.s = 1; touch(G, j); ev(G, 'cook', j, f.s); return true; }
    const it = G.items[j]; if (it && it.k === 'p' && fits(G, [...it.c, f.it.t])) { it.c = [...it.c, f.it.t].sort(); touch(G, j); ev(G, 'plate', j, f.s); return true; }
    if (!it && (top(c) || (isFloor(c) && ALWAYS.includes(c) && c !== '='))) { G.items[j] = f.it; touch(G, j); ev(G, 'land', j, f.s); return true; } return false; };
  if (tryAt(i)) return; if (G.ch[i] === '~' || ((G.ch[i] === '1' || G.ch[i] === '2') && !solid(G, i))) { ev(G, 'splash', i, f.s); return; }
  const x = i % G.W, y = Math.floor(i / G.W); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) if (x + a >= 0 && x + a < G.W && y + b >= 0 && y + b < G.H && tryAt((y + b) * G.W + x + a)) return; ev(G, 'splash', i, f.s);
}
function lose(G, it) {
  if (it && it.k === 'w') { // 端著爐子跌倒:爐子回到檯面上,裡面的東西沒了
    const n = G.ch.length, free = [it.o, ...Array.from({ length: n }, (_, j) => j).sort((a, b) => Math.abs(a - it.o) - Math.abs(b - it.o))].filter(j => G.ch[j] === '-' && !G.fire[j]), j = free.find(j => !G.items[j]) ?? free[0]; if (j == null) return; const x = G.items[j]; G.items[j] = null; stoveTo(G, j, { c: it.c, s: { c: [], p: 0, s: 0 } }); if (x) lose(G, x); return;
  }
  if (it && (it.k === 'p' || it.k === 'd')) G.ret.push([G.t + 4, it.k === 'd' ? it.n : 1, it.k === 'p']); if (it && it.k === 'x') { const i = G.ch.findIndex((c, j) => c === 'E' && !G.items[j]); const j = i >= 0 ? i : G.ch.findIndex((c, k) => c === '-' && !G.items[k]); if (j >= 0) { G.items[j] = it; touch(G, j); } } }
function faint(G, p, k) { lose(G, p.hold); p.hold = null; p.act = 0; p.dead = k === 'fall' ? 2 : 2.4; p.vx = p.vy = 0; G.falls++; ev(G, k, clamp(Math.floor(p.y), 0, G.H - 1) * G.W + clamp(Math.floor(p.x), 0, G.W - 1), p.s); }

/* 團體客:一次來一整團,出完(沒有人跑掉)多 60 元,再來下一團 */
function groups(G) {
  if (G.orders.length || G.t < (G.oT || 0)) return; if (G.gn && !G.wait) { G.wait = 1; G.oT = G.t + 1.2; if (G.miss === G.gm) { G.coins += 60; G.grps = (G.grps || 0) + 1; ev(G, 'group', 0, 60); } return; }
  G.wait = 0; G.gn = (G.gn || 0) + 1; G.gm = G.miss; const m = G.lv.menu, n = { 1: 3, 2: 3, 3: 4, 4: 5 }[G.n] || 4, a = Math.floor(G.R() * m.length); for (let k = 0; k < n; k++) { const pat = G.lv.pat * (1 + 0.25 * k) * (1 + 0.08 * (G.up.tea || 0)) * G.kind; G.orders.push({ id: G.oid++, r: m[(a + k) % m.length], left: pat, pat, v: 0 }); } ev(G, 'order', 0, G.orders[0].r);
}

/* ---------- 每一格 ---------- */
export function step(G, dt) {
  if (G.over) return; G.t += dt; G.left -= dt; const N = G.ps;
  for (const p of N) {
    if (p.dead > 0) { p.dead -= dt; if (p.dead <= 0) { p.dead = 0; p.x = p.hx; p.y = p.hy; ev(G, 'back', Math.floor(p.y) * G.W + Math.floor(p.x), p.s); } continue; }
    if (p.act && (Math.hypot(p.ix, p.iy) > 0.35 && p.act < 3)) p.act = 0; moveP(G, p, dt); if (p.tp > 0) p.tp -= dt;
    const ci = Math.floor(p.y) * G.W + Math.floor(p.x), c = G.ch[ci]; if (!solid(G, ci) && p.dash <= 0) { faint(G, p, 'fall'); continue; }
    if ((c === 'x' || c === 'y') && p.tp <= 0 && Math.hypot(p.x % 1 - 0.5, p.y % 1 - 0.5) < 0.34) { const o = G.ch.findIndex((q, j) => q === c && j !== ci); if (o >= 0) { p.x = o % G.W + 0.5; p.y = Math.floor(o / G.W) + 0.5; p.tp = 1.3; ev(G, 'warp', o, p.s, ci); } }
    if (p.act === 1) { const it = G.items[p.at]; if (!it || !chopped(it) || target(G, p) !== p.at) p.act = 0; else { own(G, p.at, p); it.p = (it.p || 0) + dt / CHOP * (G.fv > 0 ? 1.4 : 1) * (p.sk === 'mai' ? 1.35 : 1) * (1 + 0.12 * (G.up.knife || 0)); touch(G, p.at); if (it.p >= 1) { it.t += 'c'; delete it.p; p.act = 0; ev(G, 'chopped', p.at, p.s); } } }
    else if (p.act === 2) { const s = G.st[p.at]; if (!s || !s.d || target(G, p) !== p.at) p.act = 0; else { s.p += dt / WASH * (p.sk === 'hai' ? 1.6 : 1); touch(G, p.at); if (s.p >= 1) { s.p = 0; s.d--; s.c++; ev(G, 'washed', p.at, p.s); if (!s.d) p.act = 0; } } }
    else if (p.act === 3) { if (!p.b || !p.hold || p.hold.k !== 'x') p.act = 0; else for (let i = 0; i < G.fire.length; i++) if (G.fire[i]) { const dx = i % G.W + 0.5 - p.x, dy = Math.floor(i / G.W) + 0.5 - p.y, d = Math.hypot(dx, dy); if (d < 2.6 && (dx * Math.cos(p.a) + dy * Math.sin(p.a)) / d > 0.6) { G.fire[i] -= dt * (p.sk === 'shuang' ? 2.4 : 1.1); touch(G, i); if (G.fire[i] <= 0) { G.fire[i] = 0; ev(G, 'out', i, p.s); } } } }
  }
  if (G.cars.length) for (const c of carsAt(G)) for (const p of N) if (p.dead <= 0 && Math.abs(p.x - c.x) < (c.v ? 0.62 : 1.05) && Math.abs(p.y - c.y) < (c.v ? 1.05 : 0.62)) faint(G, p, 'hit');
  for (const f of G.fly.slice()) { f.t += dt; f.x += f.vx * dt; f.y += f.vy * dt; const x = Math.floor(f.x), y = Math.floor(f.y), out = x < 0 || y < 0 || x >= G.W || y >= G.H, i = y * G.W + x, end = () => { G.fly.splice(G.fly.indexOf(f), 1); };
    const q = N.find(p => p.s !== f.s && !p.hold && p.dead <= 0 && Math.hypot(p.x - f.x, p.y - f.y) < 0.55); if (q) { q.hold = f.it; q.act = 0; end(); ev(G, 'catch', Math.floor(q.y) * G.W + Math.floor(q.x), q.s); continue; }
    const px = Math.floor(f.x - f.vx * dt), py = Math.floor(f.y - f.vy * dt); if (out || G.ch[i] === '#') { end(); land(G, f, clamp(py, 0, G.H - 1) * G.W + clamp(px, 0, G.W - 1)); continue; }
    if (f.t > 0.13 && !isFloor(G.ch[i]) && (Math.floor(f.x0) !== x || Math.floor(f.y0) !== y)) { const it = G.items[i], c = G.ch[i]; if ((top(c) && (!it || it.k === 'p')) || (COOKER[c] && cookable(G, i, f.it.t))) { end(); land(G, f, i); continue; } } if (f.t >= f.T) { end(); land(G, f, i); } }
  for (let i = 0; i < G.ch.length; i++) { const K = COOKER[G.ch[i]]; if (!K) continue; const s = G.st[i]; if (s.s !== 1 && s.s !== 2) continue; if (G.fire[i]) continue; s.p += dt * (s.s === 1 && G.ev && G.ev.k === 'turbo' ? 2 : 1); const nd = cookNeed(G, s.c.length); if (s.s === 1 && s.p >= nd) { s.s = 2; s.p = nd; touch(G, i); ev(G, 'ding', i); } else if (s.s === 2 && s.p >= nd + G.burn) { s.s = 3; G.burns++; touch(G, i); if (G.ch.includes('E')) { G.fire[i] = 1; ev(G, 'fire', i); } else ev(G, 'burnt', i); } }
  G.fT = (G.fT || 0) + dt; if (G.fT > 7 && !G.ice) { G.fT = 0; const f = G.fire.flatMap((v, i) => v ? [i] : []); if (f.length && f.length < 7) { const i = f[Math.floor(G.R() * f.length)], o = [i - 1, i + 1, i - G.W, i + G.W].filter(j => j >= 0 && j < G.ch.length && Math.abs(j % G.W - i % G.W) < 2 && !G.fire[j] && ('-C'.includes(G.ch[j]) || COOKER[G.ch[j]])); if (o.length) { const j = o[Math.floor(G.R() * o.length)]; G.fire[j] = 1; if (G.items[j] && G.items[j].k === 'i') G.items[j] = mk(G, { k: 'b' }); touch(G, j); ev(G, 'fire', j); } } }
  G.bT = (G.bT || 0) + dt; if (G.bT > 0.75) { G.bT = 0; const mv = []; G.ch.forEach((c, i) => { const d = { '^': -G.W, v: G.W, '<': -1, '>': 1 }[c]; if (!d || !G.items[i] || N.some(p => p.act && p.at === i)) return; const j = i + d; if (j < 0 || j >= G.ch.length || (Math.abs(d) === 1 && Math.floor(j / G.W) !== Math.floor(i / G.W))) return; mv.push([i, j]); }); // 輸送帶
    let go = true; while (go) { go = false; for (const m of mv.slice()) { const [i, j] = m; if (!G.items[j] && (top(G.ch[j]) || isFloor(G.ch[j])) && !G.fire[j]) { G.items[j] = G.items[i]; G.items[i] = null; G.items[j].mv = i; touch(G, i); touch(G, j); mv.splice(mv.indexOf(m), 1); go = true; } } } }
  for (const r of G.ret.slice()) if (G.t >= r[0]) { G.ret.splice(G.ret.indexOf(r), 1); const k = G.wash && !r[2] ? 'D' : 'B', js = G.ch.flatMap((c, i) => c === k ? [i] : []).sort((a, b) => G.st[a].n - G.st[b].n); G.st[js[0]].n += r[1]; touch(G, js[0]); ev(G, 'ret', js[0]); }
  /* 訂單(偶爾有貴客:兩倍價錢,但是比較急) */
  if (G.fv > 0) G.fv = Math.max(0, G.fv - dt);
  for (const o of G.orders.slice()) { o.left -= dt; if (o.left <= 0) { G.orders.splice(G.orders.indexOf(o), 1); G.miss++; G.combo = 0; G.row = 0; if (G.lv.end) G.left = Math.max(0, G.left - 5); G.heat = Math.max(0, G.heat - 0.25); G.coins = Math.max(0, G.coins - 10); ev(G, 'late', 0, o.r); } }
  if (G.lv.m2 && !G.sw && G.t >= G.lv.T / 2) { G.sw = 1; ev(G, 'menu', 0); }
  if (G.lv.rule === 'batch') groups(G); else {
  const few = (G.orders.length < (G.lv.rule === 'boss' ? 4 : 3) || (G.more > 0 && G.orders.length < 5)) && G.t >= (G.oT || 0); // 隨時有 3 張在排,而且盡量是不同的菜
  if (few || (G.t >= G.next && G.orders.length < 5)) { if (G.orders.length >= 3 && G.more > 0) G.more--; G.oT = G.t + 0.8; const m = menuNow(G), cn = r => G.orders.filter(o => o.r === r).length, lo = Math.min(...m.map(cn)), c = m.filter(r => cn(r) === lo && (m.length < 3 || r !== G.lastR)), q = c.length ? c : m, r = G.lastR = q[Math.floor(G.R() * q.length)]; const vip = G.oid > 3 && !G.orders.some(o => o.v) && G.R() < 0.17, pat = G.lv.pat * (1 + 0.22 * Math.min(2, G.orders.length)) * (vip ? 0.7 : 1) * (1 + 0.08 * (G.up.tea || 0)) * G.kind; G.orders.push({ id: G.oid++, r, left: pat, pat, v: vip ? 1 : 0 }); G.next = G.t + (G.lv.gap * (G.lv.end ? Math.max(0.5, 1 - G.ok * 0.015) : 1) * ({ 1: 1.4, 2: 1, 3: 0.8, 4: 0.68 }[G.n] || 1)); ev(G, vip ? 'vip' : 'order', 0, r); } }
  evStep(G, dt); giftStep(G, dt); if (G.lv.cat) catStep(G, dt);
  if (G.lv.rule === 'boss' && G.ok >= eatN(G.lv, G.n)) { G.rest = Math.ceil(G.left); G.coins += G.rest * 4; G.over = true; ev(G, 'full', 0); } // 吃飽了
  if (G.lv.rule === 'heart' && G.miss >= LIVES) { G.over = true; ev(G, 'heart', 0); }
  if (G.left <= 0) { G.left = 0; G.over = true; }
}
/* 驚喜禮物:掉在走得到的空地上,十秒內走過去就能撿。先關掉,要再打開就改成 true */
const GIFTS = false;
function giftStep(G, dt) {
  if (!GIFTS) return;
  const g = G.gift; if (g) { const p = G.ps.find(p => p.dead <= 0 && Math.hypot(p.x - g.i % G.W - 0.5, p.y - Math.floor(g.i / G.W) - 0.5) < 0.6); if (p) { G.gift = null; G.gifts++; gain(G, g, p); } else if ((g.t -= dt) <= 0) G.gift = null; if (!G.gift) G.gT = 17 + G.R() * 9; return; }
  if (G.li < 2 || G.left < 12 || (G.gT -= dt) > 0) return; const { r } = regions(G), a = G.ps.filter(p => p.dead <= 0), p = a[Math.floor(G.R() * a.length)]; G.gT = 2; if (!p) return; const me = r[Math.floor(p.y) * G.W + Math.floor(p.x)], c = G.ch.flatMap((c, i) => '.,'.includes(c) && r[i] === me && !G.items[i] && G.ps.every(q => Math.hypot(q.x - i % G.W - 0.5, q.y - Math.floor(i / G.W) - 0.5) > 1.7) ? [i] : []); if (!c.length) return;
  const k = ['cash', 'time', 'tea', 'fire', ...(G.ch.some((c, i) => COOKER[c] && G.st[i].s === 1) ? ['pot', 'pot'] : [])]; G.gift = { i: c[Math.floor(G.R() * c.length)], k: k[Math.floor(G.R() * k.length)], t: 10 }; ev(G, 'giftin', G.gift.i);
}
function gain(G, { i, k }, p) {
  if (k === 'cash') G.coins += 50; else if (k === 'time') G.left += 10; else if (k === 'tea') G.orders.forEach(o => { o.left = o.pat; }); else if (k === 'fire') { if (G.fv <= 0) { G.fevers++; ev(G, 'fever', i, p.s); } G.fv = G.fever; G.heat = 0; }
  else G.ch.forEach((c, j) => { const s = G.st[j]; if (COOKER[c] && s.s === 1 && !G.fire[j]) { s.s = 2; s.p = cookNeed(G, s.c.length); touch(G, j); ev(G, 'ding', j); } }); ev(G, 'gift', i, p.s, k);
}
function catStep(G, dt) { // 偷魚的貓:會叼走檯面上放太久的食材;走近牠就會嚇跑
  const K = G.cat; if (!K) { if ((G.catT -= dt) > 0) return; const c = G.items.flatMap((it, i) => it && it.k === 'i' && '-C'.includes(G.ch[i]) && !G.ps.some(p => p.act && p.at === i) ? [i] : []); if (!c.length) { G.catT = 3; return; } const i = c[Math.floor(G.R() * c.length)]; G.cat = { x: i % G.W < G.W / 2 ? -2 : G.W + 2, y: Math.floor(i / G.W) + 0.5, i, h: null, go: 1 }; ev(G, 'cat', i); return; }
  const sc = G.ps.find(p => p.dead <= 0 && Math.hypot(p.x - K.x, p.y - K.y) < 1.15); if (K.go === 1 && sc) { K.go = 2; ev(G, 'shoo', clamp(Math.floor(K.y), 0, G.H - 1) * G.W + clamp(Math.floor(K.x), 0, G.W - 1), sc.s); }
  const hx = K.x0 != null ? K.x0 : (K.x0 = K.x), tx = K.go === 1 ? K.i % G.W + 0.5 : hx, ty = K.go === 1 ? Math.floor(K.i / G.W) + 0.5 : K.y, d = Math.hypot(tx - K.x, ty - K.y), v = (K.go === 1 ? 1.5 : 3.6) * dt; if (d > v) { K.x += (tx - K.x) / d * v; K.y += (ty - K.y) / d * v; return; }
  if (K.go === 1) { const it = G.items[K.i]; if (it && it.k === 'i') { K.h = it; G.items[K.i] = null; touch(G, K.i); ev(G, 'steal', K.i); } K.go = 2; } else { G.cat = null; G.catT = 20 + G.R() * 12; }
}

/* ---------- 傳給大家的快照 ---------- */
const enc = it => !it ? 0 : it.k === 'i' ? [it.id, 'i', it.t, +(it.p || 0).toFixed(2), it.mv == null ? -1 : it.mv] : it.k === 'p' ? [it.id, 'p', it.c.join(',')] : it.k === 'w' ? [it.id, 'w', it.c, it.s.c.join(','), r2(it.s.p), it.s.s] : [it.id, it.k, it.n || 0];
export const dec = e => !e ? null : e[1] === 'i' ? { id: e[0], k: 'i', t: e[2], p: e[3], mv: e[4] } : e[1] === 'p' ? { id: e[0], k: 'p', c: e[2] ? e[2].split(',') : [] } : e[1] === 'w' ? { id: e[0], k: 'w', c: e[2], s: { c: e[3] ? e[3].split(',') : [], p: e[4], s: e[5] } } : { id: e[0], k: e[1], n: e[2] };
const r2 = v => Math.round(v * 100) / 100;
export function snap(G, full) {
  const js = full ? G.ch.map((_, i) => i).filter(i => G.items[i] || G.st[i] || G.fire[i] || G.ch[i] !== G.ch0[i]) : [...G.dirty]; G.dirty.clear();
  const m = { t: r2(G.t), l: r2(G.left), c: G.coins, k: G.combo, p: G.ps.map(p => [p.s, r2(p.x), r2(p.y), r2(p.a), enc(p.hold), p.act, p.dead > 0 ? 1 : 0, r2(p.vx), r2(p.vy), p.at]), o: G.orders.map(o => [o.id, o.r, Math.round(o.left), o.pat, o.v]), h: r2(G.heat), v: r2(G.fv), x: js.map(i => [i, enc(G.items[i]), G.st[i], r2(G.fire[i]), ...(G.ch[i] === '-' || COOKER[G.ch[i]] ? [G.ch[i]] : [])]), f: G.fx };
  if (G.fly.length) m.y = G.fly.map(f => [f.it.id, enc(f.it), r2(f.x), r2(f.y), r2(f.t / f.T)]); if (G.cat) m.q = [r2(G.cat.x), r2(G.cat.y), G.cat.go, enc(G.cat.h)]; if (G.gift) m.g = [G.gift.i, r2(G.gift.t)]; if (G.lv.rule) m.n = [G.ok, G.miss]; if (G.ev) m.e = { ...G.ev, t: r2(G.ev.t) }; G.fx = []; return m;
}
export function apply(G, m) { // 收到快照:更新檯面、訂單(人的位置由畫面自己內插)
  G.t = m.t; G.left = m.l; G.coins = m.c; G.combo = m.k; G.orders = m.o.map(o => ({ id: o[0], r: o[1], left: o[2], pat: o[3], v: o[4] })); G.heat = m.h; G.fv = m.v; G.gift = m.g ? { i: m.g[0], t: m.g[1] } : null; G.ev = m.e || null; if (m.n) [G.ok, G.miss] = m.n; m.x.forEach(([i, it, s, f, c]) => { G.items[i] = dec(it); if (c) G.ch[i] = c; if (s || c) G.st[i] = s; G.fire[i] = f; });
}

/* =========================================================
   電腦隊友:看整間廚房還缺什麼,挑一件沒人在做的事
   ========================================================= */
function regions(G) { // 走得到的區域(橋、自動門、傳送門都算通)
  if (G.rg) return G.rg; const n = G.ch.length, r = Array(n).fill(-1); let k = 0; const nb = i => { const x = i % G.W, y = Math.floor(i / G.W), o = []; if (x) o.push(i - 1); if (x < G.W - 1) o.push(i + 1); if (y) o.push(i - G.W); if (y < G.H - 1) o.push(i + G.W); if (G.ch[i] === 'x' || G.ch[i] === 'y') { const j = G.ch.findIndex((c, q) => c === G.ch[i] && q !== i); if (j >= 0) o.push(j); } return o; }, ok = i => isFloor(G.ch[i]) && G.ch[i] !== '~';
  for (let i = 0; i < n; i++) { if (r[i] >= 0 || !ok(i)) continue; const q = [i]; r[i] = k; while (q.length) for (const j of nb(q.pop())) if (r[j] < 0 && ok(j)) { r[j] = k; q.push(j); } k++; }
  const side = i => { const x = i % G.W, y = Math.floor(i / G.W), o = []; if (x) o.push(i - 1); if (x < G.W - 1) o.push(i + 1); if (y) o.push(i - G.W); if (y < G.H - 1) o.push(i + G.W); return o.filter(ok); };
  const adj = G.ch.map((c, i) => ok(i) ? new Set([r[i]]) : new Set(side(i).map(j => r[j]))); return (G.rg = { r, adj, nb, ok, side, k });
}
function field(G, i0) { // 從 i0 走到每一格要幾步
  const { nb, ok } = regions(G), d = Array(G.ch.length).fill(1e9), fr = Array(G.ch.length).fill(-1); d[i0] = 0; const q = [i0]; for (let h = 0; h < q.length; h++) for (const j of nb(q[h])) if (d[j] > 1e8 && ok(j) && !(G.ch[j] === '=' && G.ch[q[h]] === '=' && Math.abs(j - q[h]) === (G.cars[0]?.x != null ? G.W : 1))) { d[j] = d[q[h]] + 1; fr[j] = q[h]; q.push(j); } return { d, fr };
}
function plan(G) { // 每張訂單:分配盤子、鍋子、食材,剩下的就是要做的事
  if (G.pl && G.pl.t === G.t) return G.pl; const J = [], loose = [], plates = [], cook = []; G.items.forEach((it, i) => { if (!it || G.fire[i]) return; if (it.k === 'i') loose.push({ it, i }); else if (it.k === 'p') plates.push({ it, i }); }); G.ps.forEach(p => { if (p.hold && p.hold.k === 'i') loose.unshift({ it: p.hold, i: -1, p }); else if (p.hold && p.hold.k === 'p') plates.unshift({ it: p.hold, i: -1, p }); });
  G.ch.forEach((c, i) => { if (COOKER[c] && !G.fire[i] && G.st[i].s < 3) cook.push({ i, k: COOKER[c].k, s: G.st[i] }); }); const of = new Map();
  const want = (t, d, oi) => { let a = d.keep && loose.find(l => !l.u && l.i >= 0 && l.it.t === t) || loose.find(l => !l.u && l.it.t === t); if (a) { a.u = 1; const j = { k: 'carry', t, d, oi, a, key: 'i' + a.it.id }; of.set(a.it.id, j); J.push(j); return a; } if (t[2] === 'c') { a = loose.find(l => !l.u && l.it.t === t.slice(0, 2)); if (a) { a.u = 1; const j = { k: 'chop', t, d, oi, a, key: 'i' + a.it.id }; of.set(a.it.id, j); J.push(j); return null; } } J.push({ k: 'fetch', t, d, oi, key: 'f' + oi + t + J.length }); return null; };
  G.orders.slice(0, Math.max(3, G.n + 1)).forEach((o, oi) => {
    const T = REC[o.r].t; let P = null, bs = -1; for (const q of plates) { if (q.u || !minus(T, q.it.c)) continue; const s = q.it.c.length * 2 + (q.p ? 1 : 0); if (s > bs) { bs = s; P = q; } } if (P) P.u = 1;
    const need = P ? minus(T, P.it.c) : T.slice(), g = []; let wait = 0;
    for (const k of new Set(need.filter(isCooked).map(t => t[t.length - 1]))) { let rest = need.filter(t => isCooked(t) && t[t.length - 1] === k).map(t => t.slice(0, -1)); while (rest.length) { let c = null, b = -1; for (const q of cook) { if (q.u || q.k !== k) continue; if (!minus(rest, q.s.c)) continue; const s = q.s.c.length; if (s > b) { b = s; c = q; } } if (!c) { wait = 99; break; } c.u = 1; const cap = COOKER[G.ch[c.i]].cap, mine = [...c.s.c], add = minus(rest, c.s.c).slice(0, cap - mine.length); rest = minus(rest, [...mine, ...add]); g.push({ i: c.i, c: 1 }); if (add.length) { wait = 99; add.forEach(t => want(t, { i: c.i }, oi)); } else wait = Math.max(wait, c.s.s === 2 ? 0 : cookNeed(c.s.c.length) - c.s.p); } }
    for (const t of need) { if (isCooked(t)) continue; if (t.length === 2) { g.push({ cr: t }); continue; } const a = want(t, { keep: 1 }, oi); if (a && a.i >= 0) g.push({ i: a.i }); else wait = 99; }
    const j = { k: 'plate', P, g, wait, oi, o, key: P ? 'i' + P.it.id : 'p' + oi }; J.push(j); if (P) of.set(P.it.id, j);
  });
  return (G.pl = { t: G.t, J, of, plates, loose });
}
export function bot(G, p, M, sk = 1) { // M:這隻電腦的記憶;sk 0 簡單 1 普通 2 困難
  M.w = (M.w || 0) - 0; const dt = M.t == null ? 0 : G.t - M.t; M.t = p.ai = G.t; p.ix = p.iy = 0; if (p.dead > 0) { M.job = null; M.path = null; return; } if (M.rest > 0) { M.rest -= dt; return; } if (p.act === 1 || p.act === 2) return; if (p.act === 3 && !G.fire.some(Boolean)) { p.b = 0; p.act = 0; }
  const { r, adj, side, ok } = regions(G), here = Math.floor(p.y) * G.W + Math.floor(p.x), me = r[here] >= 0 ? r[here] : M.r || 0; M.r = me; const F = M.fi === here && M.F ? M.F : (M.fi = here, M.F = field(G, here));
  const can = i => adj[i].has(me), dist = i => ok(i) ? F.d[i] : Math.min(...side(i).map(j => F.d[j]), 1e9), near = a => { let b = -1, s = 1e8; for (const i of a) { const d = dist(i); if (d < s) { s = d; b = i; } } return b; }, all = f => { const o = []; for (let i = 0; i < G.ch.length; i++) if (f(G.ch[i], i)) o.push(i); return o; };
  const free = all((c, i) => c === '-' && !G.items[i] && !G.fire[i]), boards = all((c, i) => c === 'C' && !G.items[i] && !G.fire[i]), crate = t => all(c => c >= 'a' && c <= 'h' && G.lv.cr[c.charCodeAt(0) - 97] === t), V = all(c => c === 'V');
  const pass = to => { const rs = new Set(to.flatMap(i => [...adj[i]])), a = [...free, ...all((c, i) => '^v<>'.includes(c) && !G.items[i])].filter(i => can(i)); const b = a.filter(i => [...adj[i]].some(x => rs.has(x)) && !adj[i].has(-1)); return near(b.length ? b : []); }, go = (a) => { const c = a.filter(can); if (c.length) return near(c); return a.length ? pass(a) : -1; };
  const sharp = regions(G).k > 1, put = () => { if (sharp) { const a = free.filter(i => can(i) && adj[i].size > 1); if (a.length) return near(a); } let i = near(free.filter(can)); if (i < 0) i = near(boards.filter(can)); return i; };
  const others = new Set((G.bots || []).filter(m => m !== M && m.job).map(m => m.job)), PL = plan(G), fires = all((c, i) => G.fire[i]); let to = -1, btn = 'a', key = null; const h = p.hold;
  const nextOf = (j, c) => { for (const g of j.g) if (g.i != null && g.c && G.st[g.i].s === 2) return [g.i]; for (const g of j.g) if (g.i != null && !g.c && G.items[g.i]) return [g.i]; for (const g of j.g) if (g.cr) return crate(g.cr); if (!j.g.length) return V; return null; };
  if (h) {
    if (h.k === 'b') to = go(all(c => c === 'T'));
    else if (h.k === 'd') to = go(all(c => c === 'S'));
    else if (h.k === 'w') to = near(free.filter(can));
    else if (h.k === 'x') { if (fires.length) { const f = near(fires.filter(can)); if (f >= 0) { to = f; btn = 'spray'; } } if (to < 0) { p.b = 0; const e = all((c, i) => c === 'E' && !G.items[i] && !G.fire[i]).filter(can); to = e.length ? near(e) : put(); } }
    else if (h.k === 'i') { const j = PL.of.get(h.id); if (!j) to = free.filter(can).length > 3 && ING[h.t.slice(0, 2)].c ? put() : go(all(c => c === 'T')); else if (j.k === 'chop') { to = go(boards); if (to < 0) to = put(); } else if (j.d.i != null) { to = can(j.d.i) ? j.d.i : pass([j.d.i]); if (to < 0) to = put(); } else { const q = PL.J.find(q => q.k === 'plate' && q.oi === j.oi); to = q && q.P && q.P.i >= 0 && can(q.P.i) ? q.P.i : put(); } }
    else if (h.k === 'p') { const j = PL.of.get(h.id); if (!j) to = h.c.length && free.filter(can).length < 4 ? go(all(c => c === 'T')) : (!h.c.length && near(all(c => c === 'B').filter(can)) >= 0 ? near(all(c => c === 'B').filter(can)) : put()); else { const n = nextOf(j); if (n) { to = go(n); if (to < 0) to = put(); } else if (j.wait < 5) { const g = j.g.find(g => g.c); if (g && can(g.i)) { to = g.i; btn = 'wait'; } else to = put(); } else to = put(); } }
  } else {
    let bs = 1e9; const c1 = (i, b, s, k) => { if (i < 0 || !can(i) || others.has(k)) return; const v = s + dist(i) * 0.45; if (v < bs) { bs = v; to = i; btn = b; key = k; } };
    if (fires.length) all((c, i) => G.items[i] && G.items[i].k === 'x').forEach(i => c1(i, 'a', -60, 'x')); all((c, i) => COOKER[c] && G.st[i].s === 3 && !G.fire[i]).forEach(i => c1(i, 'a', -5, 'b' + i));
    const clean = all(c => c === 'B').reduce((n, i) => n + G.st[i].n, 0) + all(c => c === 'S').reduce((n, i) => n + G.st[i].c, 0), wp = clean < 1 ? -14 : clean < 2 ? 2 : 14;
    all((c, i) => c === 'S' && G.st[i].d > 0).forEach(i => c1(i, 'b', wp, 's' + i)); all((c, i) => c === 'D' && G.st[i].n > 0).forEach(i => { if (go(all(c => c === 'S')) >= 0) c1(i, 'a', wp + 1, 'd' + i); }); G.items.forEach((it, i) => { if (it && it.k === 'd' && all(c => c === 'S').some(can)) c1(i, 'a', wp, 'i' + it.id); if (it && it.k === 'b' && all(c => c === 'T').some(can)) c1(i, 'a', 12, 'i' + it.id); });
    let fb = boards.length - G.ps.filter(q => q !== p && q.hold && q.hold.k === 'i' && chopped(q.hold)).length;
    for (const j of PL.J) { const b = j.oi * 9;
      if (j.k === 'plate') { if (j.wait > 4 && !j.g.some(g => g.c && G.st[g.i].s === 2 && G.st[g.i].p > cookNeed(G, G.st[g.i].c.length) + 2)) continue; const n = nextOf(j) || (j.g.find(g => g.c) ? [j.g.find(g => g.c).i] : null); if (!n) continue; if (j.P) { if (j.P.i >= 0 && n.some(can)) c1(j.P.i, 'a', b - 12, j.key); } else if (go(n) >= 0) for (const i of all((c, i) => (c === 'B' && G.st[i].n) || (c === 'S' && G.st[i].c))) c1(i, 'a', b - 8, j.key); continue; }
      if (j.k === 'chop') { if (j.a.i < 0 || (G.ch[j.a.i] === 'C' && reserved(G, j.a.i, p))) continue; if (G.ch[j.a.i] === 'C') c1(j.a.i, 'b', b - 6, j.key); else if (boards.some(can) && fb > 0) c1(j.a.i, 'a', b - 4, j.key); continue; }
      if (j.k === 'carry') { if (j.a.i < 0 || chopper(G, j.a.i, p) >= 0) continue; if (j.d.i != null) { if (can(j.d.i)) c1(j.a.i, 'a', b - 7, j.key); else if (!([...adj[j.a.i]].some(x => adj[j.d.i].has(x))) && pass([j.d.i]) >= 0) c1(j.a.i, 'a', b - 5, j.key); } else { if (G.ch[j.a.i] === 'C' && boards.length < 1) c1(j.a.i, 'a', b + 3, j.key); else if (sharp && !adj[j.a.i].has(r[side(V[0])[0]]) && pass(V) >= 0) c1(j.a.i, 'a', b, j.key); } continue; }
      const raw = j.t.slice(0, 2), nx = j.t[2] === 'c' ? boards : j.d.i != null ? [j.d.i] : V; if (j.t[2] === 'c' && fb < 1) continue; if (go(nx) < 0) continue; crate(raw).forEach(i => c1(i, 'a', b, j.key)); }
    M.job = key;
  }
  if (h) M.job = null; if (to < 0) { M.idle = (M.idle || 0) + dt; return; }
  /* 走過去、面向它、按下去 */
  if (btn === 'spray') { const dx = to % G.W + 0.5 - p.x, dy = Math.floor(to / G.W) + 0.5 - p.y, d = Math.hypot(dx, dy); if (d < 1.9) { p.a = Math.atan2(dy, dx); p.b = 1; p.act = 3; return; } p.b = 0; p.act = 0; }
  M.st = M.to === to ? (M.st || 0) + dt : 0; M.to = to; if (M.st > 9) { M.st = 0; M.rest = 0.4 + G.R(); M.job = null; return; }
  const gw = j => F.d[j] + (G.ch[j] === '=' ? 40 : '1234'.includes(G.ch[j]) ? 12 : 0), goal = ok(to) ? to : side(to).filter(j => F.d[j] < 1e8).sort((a, b) => gw(a) - gw(b))[0]; if (goal == null) return; const cx = here % G.W + 0.5, cy = Math.floor(here / G.W) + 0.5;
  if (here === goal || F.d[goal] === 0) { const dx = cx - p.x, dy = cy - p.y, d = Math.hypot(dx, dy), tx = to % G.W + 0.5 - p.x, ty = Math.floor(to / G.W) + 0.5 - p.y; if (d > 0.24) { const s = Math.min(1, d * 3); p.ix = dx / d * s; p.iy = dy / d * s; return; } p.a = Math.atan2(ty, tx); if (btn === 'wait') return; if (Math.hypot(p.vx, p.vy) > 1.2 && G.ch[here] !== ',') return; if (target(G, p) !== to) { p.ix = tx * 0.3; p.iy = ty * 0.3; return; }
    const d0 = p.hold, r0 = btn === 'b' ? (action(G, p), p.act > 0) : grab(G, p, true); M.rest = r0 ? [0.55, 0.22, 0.08][sk] : 0.5; if (!r0) M.bad = (M.bad || 0) + 1; M.st = 0; return; }
  let q = goal; while (F.fr[q] !== here && F.fr[q] >= 0) q = F.fr[q]; const c = G.ch[q], c0 = G.ch[here];
  if ((c === '1' || c === '2') && c0 !== c) { let n = 0; for (let j = goal; j !== here && j >= 0; j = F.fr[j]) if (G.ch[j] === c) n++; if (!solid(G, q) || phaseLeft(G) < 0.45 + n * 0.32) { hold0(); return; } } if ((c === '3' || c === '4') && blocked(G, q % G.W, Math.floor(q / G.W))) { hold0(); return; }
  if (c === '=' && c0 !== '=') { const X = q % G.W + 0.5, Y = Math.floor(q / G.W) + 0.5; for (let u = 0; u < 0.95; u += 0.1) if (carsAt(G, G.t + u).some(k => k.v ? Math.abs(k.x - X) < 0.9 && Math.abs(k.y - Y) < 1.45 : Math.abs(k.y - Y) < 0.9 && Math.abs(k.x - X) < 1.45)) { hold0(); return; } }
  function hold0() { const dx = cx - p.x, dy = cy - p.y, d = Math.hypot(dx, dy); if (d > 0.1) { p.ix = dx * 2; p.iy = dy * 2; } M.st = Math.max(0, M.st - dt); }
  if ((c === 'x' || c === 'y') && c0 === c && Math.abs(q - here) > 1 && Math.abs(q - here) !== G.W) { if (p.tp > 0) return; p.ix = (cx - p.x) * 3; p.iy = (cy - p.y) * 3; return; }
  const qx = q % G.W + 0.5 - p.x, qy = Math.floor(q / G.W) + 0.5 - p.y, d = Math.hypot(qx, qy) || 1, s = c0 === ',' ? 0.85 : 1; p.ix = qx / d * s; p.iy = qy / d * s;
}
