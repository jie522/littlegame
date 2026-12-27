// 玩具挑戰的計分門檻:node tools/cat_toy_test.mjs(three.js 不在本機,所以只讀前面的規則)
import fs from 'node:fs';
const src = fs.readFileSync(new URL('../cattoygame.js', import.meta.url), 'utf8').split('const PI')[0].replace(/^import.*$/gm, ''), { TGAME, stars, beat, beatPt } = await import('data:text/javascript,' + encodeURIComponent(src));
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗', m); } };
for (const [k, g] of Object.entries(TGAME)) { ok(g.st.length === 3 && g.st[0] > 0 && g.st[0] < g.st[1] && g.st[1] < g.st[2], k + ' 門檻要由小到大'); ok(stars(k, 0) === 0 && stars(k, g.st[0]) === 1 && stars(k, g.st[2] - 1) === 2 && stars(k, 999) === 3, k + ' 星星算錯'); ok(g.t >= 30 && g.t <= 60, k + ' 時間'); }
ok(beat(0) === 2 && beat(-0.19) === 2 && beat(0.3) === 1 && beat(-0.6) === 0 && beat(3) === 0, '蝴蝶的判定'); ok(beatPt(0, 9) === 0 && beatPt(1, 0) === 1 && beatPt(2, 0) === 2 && beatPt(2, 8) === 4 && beatPt(2, 99) === 4, '蝴蝶的分數');
console.log(bad ? bad + ' 個問題' : '全部通過'); process.exit(bad ? 1 : 0);
