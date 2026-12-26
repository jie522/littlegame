/* 貓咪日常:背景音樂。五首都是原創小曲(tools/cat_music.py 合成);要播才下載,一次只放一首在記憶體裡。設定記在自己的手機 */
export const BGM = [['auto', '看時間換'], ['sun', '午後陽光'], ['rain', '窗邊的雨'], ['yarn', '毛線球'], ['moon', '月光搖籃曲'], ['nap', '打瞌睡'], ['off', '關掉']];
const LEN = { sun: 68.571429, rain: 58.181818, yarn: 73.846154, moon: 68.571429, nap: 64 }, SKIP = 0.4, VOL = { s: 0.13, m: 0.26, l: 0.46 };
export function makeBgm({ ctx, get, set, muted, scene }) {
  const cf = { t: 'auto', v: 'm', ...get() }; let cur = null, load = '', wait = 0, fail = 0, last = '', dead = false, gen = 0;
  const vol = () => muted() ? 0 : VOL[cf.v] || VOL.m;
  const choose = () => { if (cf.t === 'off' || !(cf.t === 'auto' || LEN[cf.t])) return ''; if (cf.t !== 'auto') return cf.t; const L = { night: ['moon', 'nap'], rain: ['rain', 'nap'], dusk: ['nap', 'rain', 'sun'], day: ['sun', 'yarn', 'nap'] }[scene()] || ['sun']; if (cur && L.includes(cur.id) && ctx().currentTime < cur.end) return cur.id; const M = L.filter(q => q !== last); return M[Math.floor(Math.random() * M.length)] || L[0]; };
  function drop(t = 1.6) { const q = cur; if (!q) return; cur = null; last = q.id; const now = q.c.currentTime; try { q.g.gain.cancelScheduledValues(now); q.g.gain.setTargetAtTime(0, now, t / 4); q.s.stop(now + t + 0.1); } catch (e) { /* 聲音已經關掉了 */ } q.s.onended = () => { q.s.disconnect(); q.g.disconnect(); q.s.buffer = null; }; }
  async function start(id, c) {
    load = id; const n = ++gen; try { const r = await fetch(`assets/cat_bgm_${id}.mp3`); if (!r.ok) throw new Error(r.status); const a = await r.arrayBuffer(); if (dead || n !== gen) return; const b = await new Promise((y, x) => { c.decodeAudioData(a, y, x); }); if (dead || n !== gen || c !== ctx()) return;
      const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.loop = true; s.loopStart = SKIP; s.loopEnd = SKIP + LEN[id]; g.gain.value = 0; s.connect(g).connect(c.destination); s.start(0, 0.03); g.gain.setTargetAtTime(vol(), c.currentTime, 0.9); cur = { id, c, s, g, v: vol(), end: c.currentTime + LEN[id] * 2 }; fail = 0;
    } catch (e) { fail++; wait = Math.min(120, 8 * 2 ** fail); } finally { if (n === gen) load = ''; }
  }
  return {
    cf, get now() { return cur ? cur.id : ''; }, get err() { return fail; },
    put(k, v) { cf[k] = v; set({ ...cf }); wait = 0; fail = 0; if (k === 't') { gen++; load = ''; if (cur && v !== 'auto' && v !== cur.id) drop(0.8); } this.tick(9); },
    tick(dt) { const c = ctx(); if (dead || !c) return; if (cur && cur.c !== c) cur = null; if (cur && Math.abs(cur.v - vol()) > 1e-4) { cur.v = vol(); cur.g.gain.setTargetAtTime(cur.v, c.currentTime, 0.15); } wait -= dt; if (load || wait > 0) return; if (muted() && !cur) return; const id = choose(); if (cur && cur.id === id) return; if (cur) { drop(); wait = 1.8; return; } if (id) start(id, c); },
    pause() { gen++; load = ''; drop(0.2); wait = 0; }, stop() { dead = true; gen++; drop(0.5); },
  };
}
