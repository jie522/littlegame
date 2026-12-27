/* 胡亂食堂:音樂和音效的播放。
   音樂 assets/cook/m*.mp3 是真樂器錄音演奏的(tools/cook_music.py);h*.mp3 一樣長,「忙翻天」和最後 30 秒疊上去。
   音效 fx.mp3、環境音 lp.mp3 是真的錄音疊起來的(tools/cook_sfx.py),位置表在 cook_sfx.js */
const V = '?v=' + new URL(import.meta.url).searchParams.get('v'), { FXT, LPT } = await import('./cook_sfx.js' + V);
const { random } = Math, r1 = v => 1 + (random() - 0.5) * v;
const KNIFE = { me: 'cmeat', ck: 'cmeat', fi: 'cmeat', sh: 'cmeat', sa: 'cmeat', do: 'csoft', pz: 'csoft', ch: 'csoft', mu: 'csoft', cc: 'chard', po: 'chard' };
const POT = { P: [['plop', 1, 0.8]], F: [['sizz', 1, 0.8]], R: [['sizz', 0.86, 0.9], ['plop', 0.9, 0.35]], M: [['steam', 1, 0.7]], O: [['oven', 1, 0.8]] }, FLOOR = ['stile', 'stile', 'swood', 'stile', 'ssnow', 'swood', 'stile', 'swood'];
/* 一次可以疊好幾個 [聲音, 音高倍率, 音量, 晚幾秒];每個聲音有好幾個錄音,不會連續播同一個 */
let beat = 0; const BEAT = [1, 1.08, 0.97, 1.13]; // 切菜有節奏:每四刀一個重音
export const FX = {
  chop: f => { const b = beat++ % 4; return [[b ? 'chop' : 'chop2', BEAT[b] * r1(0.04), b ? 0.85 : 1], [KNIFE[f] || 'cveg', r1(0.16), 0.5, 0.004]]; }, chopped: () => { beat = 0; return [['done', 1, 0.5, 0.03]]; }, pick: () => [['pick', r1(0.12), 0.5]], crate: () => [['crate', r1(0.1), 0.7], ['pick', 1, 0.3, 0.07]], put: k => k === 'p' ? [['plate', r1(0.08), 0.6]] : [['put', r1(0.12), 0.85]], plate: () => [['plate', r1(0.08), 0.6], ['put', 1.3, 0.25, 0.05]], land: () => [['land', r1(0.1), 1]],
  cook: c => POT[c] || POT.P, ding: () => [['ding', 1, 0.6]], serve: c => [['bell', 1, 0.55], ['cash', 1, 0.4, 0.14], ['serve', 2 ** (Math.min((c || 1) - 1, 4) * 2 / 12), 0.6, 0.05]], late: () => [['late', 1.1, 0.5]], order: () => [['order', 1, 0.45]], heart: () => [['heart', 1, 0.7, 0.15]], menu: () => [['page', 1, 0.75]], sign: () => [['sign', 1, 0.4]], group: () => [['group', 1, 0.65]], paid: () => [['cash', 1, 0.5], ['claps', 1, 0.35, 0.1]], full: () => [['full', 1, 0.8], ['claps', 1, 0.4, 1.5]], vip: () => [['vip', 1, 0.6]],
  warn: () => [['warn', 1, 0.45]], hurry: () => [['hurry', 1, 0.5]], fire: () => [['match', 1, 0.5], ['blaze', 1, 0.9, 0.12]], burnt: () => [['puff', 0.7, 0.6], ['late', 1.4, 0.25, 0.1]], out: () => [['puff', 1, 0.6], ['done', 1, 0.5, 0.2]],
  fall: w => [['fall', 1, 0.45], w === 6 ? ['lava', 1, 0.9, 0.5] : w === 7 ? ['warp', 0.7, 0.5, 0.5] : ['splash', 1, 0.8, 0.5]], splash: w => [w === 7 ? ['warp', 0.8, 0.5] : w === 6 ? ['lava', 1.2, 0.8] : ['splash', 1.1, 0.8]], hit: () => [['horn', 1, 0.6], ['bonk', 1, 0.8, 0.05]], dash: () => [['dash', r1(0.12), 0.45]], throw: () => [['throw', r1(0.1), 0.55]], catch: () => [['catch', r1(0.1), 0.7]], warp: () => [['warp', 1, 0.45]], back: () => [['pop', 1, 0.45]],
  washed: () => [['squeak', 1, 0.55]], wrong: () => [['wrong', 1, 0.5]], no: () => [['no', 1, 0.35]], trash: () => [['trash', r1(0.08), 0.6]], ret: () => [['clink', 1, 0.4]], cat: () => [['meow', 1, 0.6]], steal: () => [['mrr', 1, 0.5]], shoo: () => [['hiss', 1, 0.35], ['mrr', 1.3, 0.5, 0.12]], step: w => [[FLOOR[w] || 'stile', r1(0.16), 0.16]],
  lift: () => [['clink', 0.62, 0.45], ['pick', 0.8, 0.4]], set: () => [['land', 0.85, 0.8], ['clink', 0.55, 0.3, 0.03]],
  fever: () => [['fever', 1, 0.8], ['claps', 1, 0.3, 0.5]], giftin: () => [['spark', 1, 0.4]], gift: () => [['gift', 1, 0.6], ['pops', 1, 0.25]], more: () => [['done', 1.2, 0.35, 0.25]], buy: () => [['cash', 1, 0.6], ['coins', 1, 0.4, 0.15]], say: () => [['say', r1(0.3), 0.45]], dish: () => [['star', 1, 0.45, 0.2]],
  tick: n => [n <= 3 ? ['last', n === 1 ? 1.12 : 1, 0.6] : [n % 2 ? 'tock' : 'tick', 1 + (10 - n) * 0.015, 0.45 + (10 - n) * 0.03]], cd: () => [['cd', 1, 0.6]], open: () => [['go', 1, 0.6], ['bell', 1, 0.35]], tap: () => [['tap', 1, 0.45]], pickme: () => [['me', 1, 0.5]], close: () => [['gong', 1, 0.45]], star: n => [['star', 2 ** ((n || 0) * 4 / 12) * 0.8, 0.6], ['cup', 1, 0.2]], win: n => [['win', 1, 0.75], [n > 2 ? 'cheer' : 'claps', 1, 0.45, 0.9]], lose: () => [['lose', 1, 0.6]], tally: () => [['coins', 1, 0.4], ['coins', 1.12, 0.35, 0.7]],
  dark: () => [['wrong', 0.6, 0.5], ['tap', 0.5, 0.6]], chomp: () => [['crate', 1.5, 0.4], ['pop', 0.7, 0.4, 0.09]],
};
const BIG = { serve: 0.75, fever: 0.4, late: 0.7, vip: 0.7, gift: 0.7, menu: 0.5, full: 0.5, group: 0.7 }; // 這些聲音出來的時候,音樂讓一下

/* ---------- 播放 ----------
   getCtx() 回傳現在的 AudioContext(iPhone 接完電話可能會換一個);mode:2 音樂+音效、1 只有音效、0 全部關掉 */
const MV = 0.5, MUSIC = [70.24390, 69.39759, 66.20690, 68.57143, 66.97674, 87.27273, 43.20000, 80.00000, 62.95082]; // 每首循環多長(秒),tools/cook_music.py 會印出來
export function player(getCtx) {
  let c = null, N = null, song = -1, hot = false, mode = 2, cur = null, dead = false, dk = 1; const got = new Map(), last = {}; let B = {};
  const ramp = (g, v, s = 0.15, at = 0) => { const t = c.currentTime + at; g.cancelScheduledValues(t); g.setTargetAtTime(v, t, s / 3); };
  const file = f => { const x = c; return fetch(`assets/cook/${f}.mp3${V}`).then(r => { if (!r.ok) throw new Error(f + ' ' + r.status); return r.arrayBuffer(); }).then(b => new Promise((ok, no) => x.decodeAudioData(b, ok, no))); };
  /* 音效檔的開頭有一個「喀」的記號:瀏覽器解開 mp3 前面會多幾十毫秒,找到記號就知道從哪裡算 */
  const bank = f => { const x = c; file(f).then(b => { const d = b.getChannelData(0), n = Math.min(d.length, b.sampleRate * 0.24); let p = 0, at = 0; for (let i = 0; i < n; i++) if (Math.abs(d[i]) > p) { p = Math.abs(d[i]); at = i; } if (x === c) B[f] = { b, o: at / b.sampleRate - 0.0004 }; }).catch(e => { console.error('音效', e); setTimeout(() => !dead && x === c && bank(f), 6000); }); };
  function graph() { const q = dead ? null : getCtx(); if (!q || q.state === 'closed') return false; if (q === c && N) return true; c = q; const G = v => { const g = c.createGain(); g.gain.value = v; return g; }, cp = c.createDynamicsCompressor(); cp.threshold.value = -10; cp.ratio.value = 4; cp.attack.value = 0.005; cp.release.value = 0.14; cp.connect(c.destination);
    const rv = c.createConvolver(), SK = c.sampleRate, ir = c.createBuffer(2, Math.floor(SK * 0.7), SK); for (const h of [0, 1]) { const d = ir.getChannelData(h); let l = 0; for (let k = 0; k < d.length; k++) d[k] = l = l * 0.6 + (random() * 2 - 1) * 0.4 * Math.exp(-k / SK / 0.13); } rv.buffer = ir; const wet = G(0.16); rv.connect(wet).connect(cp);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 20000; lp.Q.value = 0.3; N = { cp, lp, mu: G(mode === 2 ? MV * dk : 0), sd: G(1), fx: G(mode ? 1 : 0), loops: {} }; N.sd.connect(N.mu).connect(lp).connect(cp); N.fx.connect(cp); N.fx.connect(rv); cur = null; got.clear(); B = {}; bank('fx'); bank('lp'); return true; }
  function hit(k, rate, vol, t, out) { const q = B.fx, L = FXT[k]; if (!q || !L) return; let i = Math.floor(random() * L.length); if (i === last[k]) i = (i + 1) % L.length; last[k] = i; const n = c.createBufferSource(), g = c.createGain(); n.buffer = q.b; n.playbackRate.value = rate; g.gain.value = vol; n.connect(g); g.connect(out); n.start(t, Math.max(0, q.o + L[i][0]), L[i][1]); }
  function around(k, t) { const q = B.lp, L = LPT[k]; if (!q || !L) return null; const n = c.createBufferSource(), g = c.createGain(); n.buffer = q.b; n.loop = true; n.loopStart = q.o + L[0]; n.loopEnd = n.loopStart + L[1]; g.gain.value = 0; n.connect(g); g.connect(N.fx); n.start(t, n.loopStart + random() * L[1] * 0.9); return { n, g }; }
  /* 曲子要用到才下載,只留最近兩首;檔案頭尾多錄了一點,從中間循環就聽不出接縫 */
  const load = f => { let q = got.get(f); if (!q) { got.set(f, q = {}); q.p = file(f).then(b => { q.b = b; }).catch(e => { console.error('音樂', e); setTimeout(() => got.get(f) === q && got.delete(f), 8000); }); for (const k of got.keys()) if (got.size > 3 && k !== f && k.slice(1) !== f.slice(1)) got.delete(k); } return q; };
  const quit = s => { if (!cur) return; const q = cur; cur = null; for (const x of [q, q.h]) if (x) { ramp(x.g.gain, 0, s); x.n.stop(c.currentTime + s * 2); } };
  function spin(b, s, at, off) { const n = c.createBufferSource(), g = c.createGain(); n.buffer = b; n.loop = true; n.loopStart = 0.2; n.loopEnd = Math.min(b.duration, 0.2 + MUSIC[s]); g.gain.value = 0; n.connect(g).connect(N.sd); n.start(at, off); return { n, g }; }
  function pump() { if (!graph() || c.state !== 'running') return; const on = mode === 2 && song >= 0 && !document.hidden; if (cur && (!on || cur.s !== song)) quit(0.5); if (!on) return;
    if (!cur) { const q = load('m' + (song + 1)); if (!q.b) return; cur = { s: song, ...spin(q.b, song, c.currentTime, 0.2), t: c.currentTime, pos: 0, r: 1, v: 0 }; ramp(cur.g.gain, 1, 0.3); }
    const now = c.currentTime; cur.pos = (cur.pos + (now - cur.t) * cur.r) % MUSIC[song]; cur.t = now; // 現在播到第幾秒(換速度也算得準)
    if (song < 8 && !cur.h) { const h = load('h' + (song + 1)); if (h.b) { cur.h = spin(h.b, song, now + 0.05, 0.2 + (cur.pos + 0.05 * cur.r) % MUSIC[song]); cur.h.n.playbackRate.value = cur.r; } }
    const r = hot ? 1.06 : 1; if (cur.r !== r) { cur.r = r; for (const x of [cur, cur.h]) if (x) x.n.playbackRate.value = r; } const v = hot ? 1 : 0; if (cur.h && cur.v !== v) { cur.v = v; ramp(cur.h.g.gain, v, v ? 0.25 : 1.2); } }
  const err = e => { if (window.COOK_TEST) console.error('聲音', e); }, safe = f => { try { return f(); } catch (e) { err(e); } }, timer = setInterval(() => safe(pump), 100);
  return {
    song(n, h) { hot = !!h; song = n; },
    /* 聲音 k、細節 a(食材、鍋子、連續幾道…)、音量 v、左右 pan(−1~1) */
    fx(k, a, v = 1, pan = 0) { safe(() => { if (!mode || !FX[k] || !graph() || c.state !== 'running') return; let out = N.fx; if (pan && c.createStereoPanner) { out = c.createStereoPanner(); out.pan.value = Math.max(-0.7, Math.min(0.7, pan)); out.connect(N.fx); } for (const [s, r, g, w = 0] of FX[k](a)) hit(s, r, g * v, c.currentTime + w, out); if (BIG[k]) { ramp(N.sd.gain, BIG[k], 0.06); N.sd.gain.setTargetAtTime(1, c.currentTime + (k === 'fever' ? 0.9 : 0.35), 0.25); } }); },
    /* 每種循環聲現在要多大聲,例 { siz: 0.3 } */
    loops(o) { safe(() => { if (!graph() || c.state !== 'running') return; for (const k of new Set([...Object.keys(o), ...Object.keys(N.loops)])) { const v = mode && !document.hidden ? o[k] || 0 : 0; let q = N.loops[k]; if (!q) { if (!v || !(q = around(k, c.currentTime))) continue; N.loops[k] = q; q.v = 0; } if (q.v !== v) { q.v = v; ramp(q.g.gain, v, 0.3); } if (!v && !q.end) q.end = c.currentTime + 1.5; else if (v) q.end = 0; if (q.end && c.currentTime > q.end) { q.n.stop(); delete N.loops[k]; } } }); },
    mode(m) { mode = m; if (N && c) { ramp(N.mu.gain, m === 2 ? MV * dk : 0); ramp(N.fx.gain, m ? 1 : 0); } },
    /* 倒數、結算的時候音樂小聲一點,也悶一點(像隔著門聽) */
    duck(v) { dk = v; if (N && c && mode === 2) { ramp(N.mu.gain, MV * v, 0.4); ramp(N.lp.frequency, v < 0.6 ? 1400 : 20000, 0.5); } },
    stop() { dead = true; clearInterval(timer); if (N && c) safe(() => { quit(0.2); ramp(N.fx.gain, 0, 0.2); const n = N; setTimeout(() => { Object.values(n.loops).forEach(q => q.n.stop()); n.cp.disconnect(); }, 700); }); },
    get info() { return { song, at: cur ? cur.s : -1, hot, mode, state: c && c.state, loops: N ? Object.keys(N.loops) : [], bank: Object.fromEntries(Object.entries(B).map(([k, q]) => [k, +q.o.toFixed(4)])), layer: !!(cur && cur.h) }; },
  };
}
