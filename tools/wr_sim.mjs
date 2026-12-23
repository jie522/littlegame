// 風鰩的自動試飛:node tools/wr_sim.mjs   good = 會衝刺、會閃島;casual = 不衝刺、轉彎慢半拍
import { REGIONS, makeFlight } from '../windray_core.js';
function fly(ri, good) {
  const S = makeFlight(ri), dt = 1 / 60, L = { hit: 0, zap: 0, ring: 0 }; let ix = 0, iy = 0, tg = null, tk = 0, T = 0, stuck = 0, last = 0;
  while (S.end < 1 && T < 600) {
    if ((tk -= dt) <= 0 || !tg) { tk = good ? 0.15 : 0.45; tg = S.target(); }
    if (tg) {
      const dx = tg.x - S.x, dz = tg.z - S.z, h = Math.hypot(dx, dz); let dy = Math.atan2(dx, -dz) - S.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      let wp = Math.atan2(tg.y - S.y, Math.max(8, h));
      if (h < 30 && Math.abs(dy) > 1.1) dy = 0; // 太近轉不過去:先飛開再繞回來
      for (const a of [14, 28, 45, 65]) { if (a > h) break; const g = S.W.at(S.x + Math.sin(S.yaw) * a, S.z - Math.cos(S.yaw) * a), y = S.y + Math.sin(S.pitch) * a; if (g && y < g.top + 3 && y > g.bot - 6) { wp = S.y > (g.top + g.bot) / 2 ? Math.max(wp, 0.75) : Math.min(wp, -0.6); break; } }
      for (const q of S.W.storms) if (good && Math.hypot(q.x - S.x, q.y - S.y, q.z - S.z) < 60) wp += S.y > q.y ? 0.4 : -0.4;
      ix = Math.max(-1, Math.min(1, dy * 2.2)); iy = Math.max(-1, Math.min(1, wp / 0.95));
    }
    S.step(dt, { x: ix, y: iy, boost: good && S.en > 0.25 && Math.abs(ix) < 0.4 && tg && Math.hypot(tg.x - S.x, tg.z - S.z) > 90 }); T += dt;
    S.ev.splice(0).forEach(e => { if (e.e in L) L[e.e]++; }); if (S.total + S.lit * 9 > last) { last = S.total + S.lit * 9; stuck = 0; } else stuck = Math.max(stuck, stuck + dt);
    if (!isFinite(S.x + S.y + S.z + S.v)) return 'NaN!';
  }
  return `${S.over} 敲${S.lit}/5 剩${S.left.toFixed(0)}秒 飛${T.toFixed(0)}秒 光種${S.total}/${S.W.seeds.length} 撞${L.hit} 雷${L.zap} 環${L.ring}`;
}
REGIONS.forEach((R, i) => { const w = makeFlight(i).W; console.log(`${R.n}:島${w.isl.length} 環${w.rings.length} 氣流${w.drafts.length}\n  熟練 ${fly(i, true)}\n  普通 ${fly(i, false)}`); });
