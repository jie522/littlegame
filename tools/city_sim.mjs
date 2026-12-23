// 中城夜行的自動試玩:node tools/city_sim.mjs [章節,章節] [車流組合]   會照導航開車,把 8 章劇情跑一遍,檢查時間、車流、警車
import fs from 'node:fs'; import { parseMap, makeCity, STORY } from '../city_core.js';
const M = parseMap(JSON.parse(fs.readFileSync(new URL('../assets/tc_map.json', import.meta.url), 'utf8')));
const only = process.argv[2] ? process.argv[2].split(',').map(Number) : STORY.map((_, i) => i), wr = a => Math.atan2(Math.sin(a), Math.cos(a));
console.log(`路段 ${M.edges.length} 房子 ${M.b.length} 路口 ${M.sig.length}`);
for (const ch of only) {
  const S = makeCity(M, { ch }, 7 + ch + (+process.argv[3] || 0) * 31), L = {}, dt = 1 / 30; let T = 0, stuck = 0, back = 0, wall = Date.now(), type = STORY[ch].st.some(s => s.car) ? 'hatch' : 'scooter';
  const o = S.offers.find(o => o.story); const c = S.call(type); Object.assign(S.me, { veh: c }); Object.assign(c, { x: S.P[STORY[ch].at].x + 0, z: S.P[STORY[ch].at].z, yaw: S.P[STORY[ch].at].yaw }); S.accept(o);
  while (S.job && T < 700 && Date.now() - wall < 14000) {
    const J = S.job, s = J.st[J.i], rt = (S.route || []).slice(1); let tx = J.x ?? S.me.x + Math.sin(T / 9) * 400, tz = J.z ?? S.me.z + Math.cos(T / 9) * 400; if (s.k === 'lose' && (!S.pin || Math.random() < 0.002)) { const e = M.edges[Math.floor(Math.random() * M.edges.length)]; S.pin = [M.X[e.a], M.Z[e.a]]; }
    while (rt.length > 1 && Math.hypot(rt[0][0] - c.x, rt[0][1] - c.z) < 7) rt.shift(); if (rt.length) [tx, tz] = rt[0];
    const a = wr(Math.atan2(tx - c.x, -(tz - c.z)) - c.yaw), d = Math.hypot(tx - c.x, tz - c.z), end = J.x != null ? Math.hypot(J.x - c.x, J.z - c.z) : 99, soft = s.soup ? 0.7 : 1; let v = Math.abs(a) > 1.1 ? 2.6 : Math.abs(a) > 0.45 ? 5.5 : Math.min(17 * soft, 6 + d * 0.42); if (s.stop && end < 26) v = Math.min(v, Math.max(0, (end - 5) * 0.55)); if (s.k === 'catch') v = Math.max(v, 8); const fx = Math.sin(c.yaw), fz = -Math.cos(c.yaw); let dodge = 0; if (s.k !== 'lose') for (const q of [...S.tf, ...S.cars]) { if (q === c || (q === J.car && end < 12)) continue; const dx = q.x - c.x, dz = q.z - c.z, f = dx * fx + dz * fz, l = -dx * fz + dz * fx; if (f > 0 && f < 9 + c.v * 0.9 && Math.abs(l) < 1.9) { if (q.v < 3 || c.v > q.v + 4) dodge = l > 0 ? -0.35 : 0.35; v = Math.min(v, Math.max(2.5, (q.v || 0) + (f - 5) * 0.5)); } }
    stuck = Math.abs(c.v) < 0.6 && end > 9 ? stuck + dt : 0; if (stuck > 2.5) { back = 1.2; stuck = 0; L.stuck = (L.stuck || 0) + 1; if (L.stuck % 4 === 0) S.reset(); } back -= dt;
    S.step(dt, back > 0 ? { x: a > 0 ? -1 : 1, gas: 0, brake: 1 } : { x: Math.max(-1, Math.min(1, a * 2.2 + dodge)), gas: c.v < v ? soft : 0, brake: c.v > v + 1.5 ? 0.6 : 0 }); T += dt; S.ev.splice(0).forEach(e => { L[e.e] = (L[e.e] || 0) + 1; if (e.e === 'fail') L.why = e.why + '@' + (J.i) + ' 還差' + Math.round(end) + 'm'; if (e.e === 'done') L.star = e.stars; });
    if (!isFinite(c.x + c.z + c.yaw)) { L.NaN = 1; break; }
  }
  const mv = S.tf.filter(c => c.v > 1).length; console.log(`第${ch + 1}章 ${STORY[ch].t}:${L.done ? '過關 ' + L.star + '星' : '沒過 ' + (L.why || '逾時')} ${T.toFixed(0)}秒 | 車流${S.tf.length}(動${mv}) 撞${L.crash || 0} 紅燈${L.red || 0} 追${L.chase || 0} 罰${L.fine || 0} 卡${L.stuck || 0}${L.NaN ? ' NaN!' : ''} | 每步${((Date.now() - wall) / (T / dt)).toFixed(2)}ms`);
}
