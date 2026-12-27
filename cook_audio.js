/* 忙翻天食堂:音樂和音效。沒有音檔——樂器、鼓、切菜聲、油鍋聲都是第一次用到時算出來的,之後像錄音一樣重複播放。
   tools/cook_audio.mjs 可以把任何一首曲子、全部音效輸出成 wav 來聽 */
export const SR = 32000;
const TAU = Math.PI * 2, { sin, exp, min, max, abs, random } = Math, nz = () => random() * 2 - 1;
const mk = (d, f) => { const n = Math.floor(d * SR), o = new Float32Array(n); let p = 0; for (let i = 0; i < n; i++) { o[i] = f(i / SR, i); p = max(p, abs(o[i])); } const e = min(n, 200); for (let i = 0; i < n; i++) o[i] = o[i] / (p || 1) * (i > n - e ? (n - i) / e : 1); return o; };
const flt = () => { let l = 0, b = 0; return (x, f, q, k) => { const g = 2 * sin(Math.PI * min(f, 6500) / SR), h = x - l - b / q; b += g * h; l += g * b; return k === 'l' ? l : k === 'b' ? b : x - l - b / q; }; }; // 可以掃頻的濾波器
const osc = () => { let p = 0; return f => sin(p += TAU * f / SR); }, env = (t, a, d) => min(1, t / a) * exp(-t / d);
const ring = (d, hs) => mk(d, t => hs.reduce((s, [f, a, k]) => s + a * sin(TAU * f * t) * exp(-t / k), 0) * min(1, t * 900));
const loop = (d, f) => { const x = 0.25, a = mk(d + x, f), n = Math.floor(d * SR), m = Math.floor(x * SR), o = a.slice(0, n); for (let i = 0; i < m; i++) { const k = i / m; o[i] = a[i] * Math.sqrt(k) + a[n + i] * Math.sqrt(1 - k); } return o; }; // 頭尾接起來聽不出來
const vowel = (d, pf, fa, fb) => { let p = 0; const A = flt(), B = flt(); return mk(d, t => { p += pf(t / d) / SR; const s = (p % 1) * 2 - 1, e = sin(Math.PI * min(1, t / d) ** 0.7); return (A(s, fa(t / d), 5, 'b') + B(s, fb(t / d), 6, 'b') * 0.7) * e; }); };

/* 樂器:b = 錄的那個音(Hz),s = 可以拉長 */
const C4 = 261.63, add = (f, hs, t) => hs.reduce((s, a, i) => s + a * sin(TAU * f * (i + 1) * t), 0);
const INST = {
  mar: { b: C4 * 2, r: () => mk(0.7, t => sin(TAU * C4 * 2 * t) * exp(-t / 0.16) + 0.3 * sin(TAU * C4 * 7.9 * t) * exp(-t / 0.03) + nz() * 0.12 * exp(-t / 0.004)) },
  plk: { b: C4 * 1.0058, r: () => { const n = Math.round(SR / C4), q = Float32Array.from({ length: n }, nz); for (let k = 0; k < 2; k++) for (let i = 0; i < n; i++) q[i] = (q[i] + q[(i + 1) % n]) / 2; return mk(1.3, (t, i) => { const v = q[i % n]; q[i % n] = (v * 0.55 + q[(i + 1) % n] * 0.45) * 0.994; return v; }); } },
  flu: { b: C4 * 2, s: 1, r: () => { let p = 0; const F = flt(); return mk(2, t => { p += C4 * 2 * (1 + 0.006 * sin(TAU * 5.2 * t) * min(1, t * 3)) / SR; return min(1, t / 0.05) * (sin(TAU * p) + 0.28 * sin(TAU * 2 * p) + 0.1 * sin(TAU * 3 * p) + F(nz(), 1800, 2, 'b') * 0.05); }); } },
  bel: { b: C4 * 4, r: () => ring(1.5, [[C4 * 4, 1, 0.45], [C4 * 8.04, 0.4, 0.25], [C4 * 11, 0.35, 0.12], [C4 * 21.6, 0.15, 0.05]]) },
  acc: { b: C4 * 2, s: 1, r: () => mk(2, t => min(1, t / 0.03) * (add(C4 * 2, [1, 0.6, 0.5, 0.25, 0.2, 0.1, 0.08], t) + add(C4 * 2.012, [0.8, 0.5, 0.4, 0.2, 0.1], t)) * (1 + 0.08 * sin(TAU * 5 * t))) },
  brs: { b: C4 * 2, s: 1, r: () => { let p = 0; const F = flt(); return mk(2, t => { p += C4 * 2 * (1 - 0.03 * exp(-t / 0.03) + 0.005 * sin(TAU * 5.5 * t) * min(1, t * 3)) / SR; return F((p % 1) * 2 - 1, 900 + 2400 * exp(-t / 0.12) * min(1, t / 0.03), 1.2, 'l') * min(1, t / 0.02); }); } },
  epi: { b: C4, r: () => mk(1.6, t => sin(TAU * C4 * t + 1.5 * exp(-t / 0.25) * sin(TAU * C4 * 2 * t) + 0.5 * exp(-t / 0.05) * sin(TAU * C4 * 14 * t)) * env(t, 0.004, 0.55)) },
  bas: { b: C4 / 4, s: 1, r: () => mk(1.2, t => env(t, 0.006, 0.5) * (add(C4 / 4, [1, 0.55, 0.28, 0.14, 0.06], t) + 0.5 * exp(-t / 0.03) * add(C4 / 4, [0, 0, 0, 1, 1, 1], t))) },
};
/* 鼓和音效 */
const NOISE = {
  kick: () => { const o = osc(); return mk(0.3, t => o(48 + 110 * exp(-t / 0.03)) * exp(-t / 0.1) + nz() * 0.15 * exp(-t / 0.004)); },
  snr: () => { const F = flt(); return mk(0.22, t => F(nz(), 1900, 0.8, 'b') * exp(-t / 0.06) + 0.5 * sin(TAU * 185 * t) * exp(-t / 0.04)); },
  hat: () => { const F = flt(); return mk(0.07, t => F(nz(), 6400, 0.9, 'h') * exp(-t / 0.018)); },
  shk: () => { const F = flt(); return mk(0.12, t => F(nz(), 5200, 1.4, 'b') * min(1, t / 0.02) * exp(-t / 0.03)); },
  clp: () => { const F = flt(); return mk(0.2, t => F(nz(), 1300, 1.2, 'b') * (exp(-(t % 0.011) / 0.004) * (t < 0.033 ? 1 : 0) + exp(-t / 0.05) * 0.8)); },
  wbk: () => ring(0.12, [[830, 1, 0.022], [1340, 0.5, 0.014]]),
  tmb: () => { const F = flt(); return mk(0.25, t => F(nz(), 6300, 3, 'b') * exp(-t / 0.05) + 0.12 * (sin(TAU * 5400 * t) + sin(TAU * 7150 * t)) * exp(-t / 0.09)); },
  tko: () => { const o = osc(); return mk(0.5, t => o(82 + 40 * exp(-t / 0.04)) * exp(-t / 0.16) + nz() * 0.2 * exp(-t / 0.01)); },
  chop: () => { const F = flt(), G = flt(); return mk(0.13, t => 0.9 * sin(TAU * 210 * t) * exp(-t / 0.018) + 0.5 * sin(TAU * 540 * t) * exp(-t / 0.009) + F(nz(), 2600, 1.3, 'b') * exp(-t / 0.013) + (t > 0.018 ? G(nz(), 4200, 1, 'b') * 0.35 * exp(-(t - 0.018) / 0.02) : 0)); },
  pop: () => { const o = osc(); return mk(0.09, t => o(340 + 5200 * t) * env(t, 0.003, 0.028)); },
  thud: () => { const F = flt(); return mk(0.14, t => sin(TAU * 150 * t) * exp(-t / 0.03) + 0.6 * sin(TAU * 420 * t) * exp(-t / 0.012) + F(nz(), 900, 1, 'l') * 0.7 * exp(-t / 0.015)); },
  crate: () => { const F = flt(); return mk(0.2, t => (F(nz(), 1500 + 900 * sin(t * 60), 1.4, 'b') * 0.8 + 0.6 * sin(TAU * 260 * t) * exp(-t / 0.02)) * env(t, 0.008, 0.055)); },
  clink: () => ring(0.4, [[2180, 1, 0.08], [3470, 0.7, 0.06], [5230, 0.5, 0.04], [6900, 0.25, 0.03]]),
  siz0: () => { const F = flt(); return mk(1, t => F(nz() * (random() < 0.02 ? 3 : 0.8), 4600, 0.8, 'b') * env(t, 0.02, 0.28)); },
  drop: () => { const o = osc(), F = flt(); return mk(0.4, t => o(420 + 900 * (t % 0.13) / 0.13) * exp(-(t % 0.13) / 0.04) * exp(-t / 0.2) + F(nz(), 900, 1, 'b') * 0.5 * exp(-t / 0.05)); },
  ding: () => ring(1.6, [[1568, 1, 0.5], [3150, 0.5, 0.35], [4720, 0.35, 0.2], [8400, 0.2, 0.08]]),
  cash: () => { const F = flt(), b = (t, f) => t < 0 ? 0 : (sin(TAU * f * t) + 0.5 * sin(TAU * f * 1.51 * t) + 0.3 * sin(TAU * f * 2.7 * t)) * exp(-t / 0.16); return mk(0.9, t => F(nz(), 3200, 1, 'b') * (exp(-t / 0.02) + (t > 0.07 ? exp(-(t - 0.07) / 0.03) : 0)) + b(t - 0.09, 2637) * 0.6 + b(t - 0.17, 3520) * 0.6); },
  womp: () => { let p = 0; const F = flt(); return mk(0.75, t => { const k = t < 0.28 ? 0 : 1; p += (k ? 196 - 40 * (t - 0.28) : 247) / SR; return F((p % 1) * 2 - 1, 700 + 700 * abs(sin(t * 11)), 1.5, 'l') * min(1, (k ? t - 0.28 : t) / 0.02) * (k ? exp(-(t - 0.28) / 0.25) : t > 0.24 ? 0 : 1); }); },
  buzz: () => { const F = flt(); return mk(0.32, t => F(sin(TAU * 139 * t) > 0 ? 1 : -1, 900, 1, 'l') * (t % 0.16 < 0.11 ? 1 : 0) * min(1, t * 200)); },
  whoo: () => { const F = flt(); return mk(0.34, t => F(nz(), 500 + 2600 * sin(Math.PI * t / 0.34), 2, 'b') * sin(Math.PI * t / 0.34) ** 1.5); },
  burst: () => { const F = flt(); return mk(0.9, t => F(nz(), 250 + 1500 * exp(-t / 0.25), 1, 'l') * env(t, 0.06, 0.28)); },
  puff: () => { const F = flt(); return mk(0.7, t => F(nz(), 5200 - 4500 * min(1, t), 1, 'b') * env(t, 0.03, 0.2)); },
  slide: () => { const o = osc(); return mk(0.65, t => o((1250 - 1450 * t) * (1 + 0.012 * sin(TAU * 11 * t))) * env(t, 0.02, 0.5)); },
  splash: () => { const F = flt(), o = osc(); return mk(0.9, t => F(nz(), 3200 * exp(-t / 0.2) + 400, 0.9, 'b') * env(t, 0.01, 0.2) + (t > 0.25 ? 0.25 * o(300 + 1600 * (t % 0.1)) * exp(-(t - 0.25) / 0.2) : 0)); },
  honk: () => { const F = flt(), s = f => t => (f * t % 1) * 2 - 1, a = s(370), b = s(466); return mk(0.42, t => F((a(t) + b(t)) / 2, 1700, 1, 'l') * min(1, t * 80) * (t % 0.21 < 0.15 ? 1 : 0)); },
  warp: () => { const a = osc(), b = osc(); return mk(0.8, t => (a(400 + 1700 * t) + 0.6 * b(603 + 2550 * t)) * (0.7 + 0.3 * sin(TAU * 26 * t)) * env(t, 0.03, 0.25)); },
  squeak: () => { const o = osc(); return mk(0.16, t => o(1500 + 900 * sin(t * 40)) * sin(Math.PI * t / 0.16)); },
  lid: () => ring(0.5, [[410, 1, 0.07], [690, 0.8, 0.1], [1130, 0.6, 0.09], [1890, 0.4, 0.06]]),
  meow: () => vowel(0.62, q => 430 + 300 * sin(Math.PI * q ** 0.8), q => 500 + 700 * sin(Math.PI * q), q => 2300 - 700 * q),
  mrr: () => vowel(0.42, q => 640 - 230 * q + 25 * sin(q * 60), q => 900 - 300 * q, q => 1900),
  hiss: () => { const F = flt(); return mk(0.4, t => F(nz(), 4800, 1.5, 'b') * sin(Math.PI * t / 0.4)); },
  step: () => { const F = flt(); return mk(0.06, t => F(nz(), 700, 1.2, 'l') * exp(-t / 0.012) + 0.4 * sin(TAU * 120 * t) * exp(-t / 0.014)); },
};
/* 會一直響的聲音:油鍋、滾水、火、洗碗、滅火器、海浪、風 */
const LOOP = {
  siz: () => { const F = flt(), G = flt(); let e = 0; return loop(2.2, () => { e = random() < 0.0011 ? 1 : e * 0.996; return F(nz(), 4300, 0.8, 'b') * 0.5 + G(nz(), 6000, 1.5, 'b') * e * 1.6; }); },
  boil: () => { const F = flt(), B = []; return loop(2.4, t => { if (random() < 0.0012) B.push([t, 170 + 380 * random(), 0]); let s = 0; for (const b of B) { const u = t - b[0]; if (u > 0.12) continue; b[2] += TAU * (b[1] * (1 + u * 9)) / SR; s += sin(b[2]) * sin(Math.PI * u / 0.12); } return s * 0.6 + F(nz(), 420, 1, 'l') * 0.5; }); },
  fire: () => { const F = flt(), G = flt(); let e = 0; return loop(2.4, t => { e = random() < 0.0007 ? 1 : e * 0.99; return F(nz(), 260 + 90 * sin(TAU * 2.5 * t), 1, 'l') * 1.4 + G(nz(), 2600, 1, 'b') * e; }); },
  wash: () => { const F = flt(), G = flt(); return loop(2, t => F(nz(), 1700 + 700 * sin(TAU * 3 * t), 1.2, 'b') * (0.5 + 0.5 * abs(sin(TAU * 1.5 * t))) + G(nz(), 5000, 1, 'b') * 0.2); },
  ext: () => { const F = flt(); return loop(1.2, () => F(nz(), 5200, 0.7, 'b')); },
  sea: () => { const F = flt(); return loop(8, t => F(nz(), 500 + 900 * sin(Math.PI * t / 4) ** 2, 0.8, 'l') * (0.25 + sin(Math.PI * t / 4) ** 2)); },
  wind: () => { const F = flt(); return loop(8, t => F(nz(), 520 + 220 * sin(TAU * t / 8) + 120 * sin(TAU * t / 2), 5, 'b') * (0.6 + 0.4 * sin(TAU * t / 4))); },
};
const SMP = new Map();
export function sample(k) { let s = SMP.get(k); if (!s) { const i = INST[k], raw = (i ? i.r : NOISE[k] || LOOP[k])(); s = { raw, b: i ? i.b : 0, s: i && i.s, loop: !!LOOP[k], buf: null }; SMP.set(k, s); } return s; }
export const NAMES = { inst: Object.keys(INST), fx: Object.keys(NOISE), loop: Object.keys(LOOP) };

/* ---------- 曲子 ----------
   一格 = 八分音符;「-」延長、「.」休息。段落 = A(4 小節)、A 換結尾、B(4 小節)、A 換結尾,第二遍換樂器、加副旋律 */
const T = (bpm, sw, inst, comp, bass, dr, A, end, B, o = {}) => ({ bpm, sw, inst, comp, bass, dr, A, end, B, n: 8, ...o });
export const SONGS = [
  /* 1 巷口小吃店 */ T(122, 0.12, ['mar', 'flu', 'plk'], 'x.xxx.xx', 'r..r5...', { kick: 'x.......x.......', shk: 'x.x.x.x.x.x.x.x.', wbk: '......x.....x...', snr: '....x.......x...' }, 'C:e5 - g5 e5 c5 - d5 e5|Am:a4 - c5 d5 e5 - - .|F:f5 - e5 d5 c5 - a4 c5|G:d5 - e5 d5 b4 g4 - .', 'G/C:d5 e5 d5 b4 c5 - - .', 'F:a5 - g5 f5 a5 - - .|C:g5 - e5 c5 g4 - c5 e5|Dm:f5 - e5 d5 f5 - a5 -|G:g5 - f5 d5 b4 - g4 -'),
  /* 2 漢堡公路 */ T(152, 0.3, ['brs', 'acc', 'plk'], '..x...x.', 'r.3.5.6.', { kick: 'x.......x.......', snr: '....x.......x...', hat: 'x...x.x.x...x.x.' }, 'G:d5 . b4 d5 - e5 d5 b4|C:e5 . c5 e5 - g5 e5 c5|G:d5 . b4 g4 - a4 b4 d5|D7:c5 - a4 f#4 a4 - - .', 'D7/G:c5 b4 a4 f#4 g4 - g4 .', 'C:g5 - g5 e5 - c5 e5 g5|G:d5 - d5 b4 - g4 b4 d5|A7:c#5 - e5 g5 - e5 c#5 a4|D7:f#5 - e5 d5 c5 b4 a4 .'),
  /* 3 港邊壽司 */ T(116, 0, ['plk', 'flu', 'plk'], 'x...x.x.', 'r...5...', { tko: 'x.....x.x.......', wbk: '....x.......x.x.', shk: 'x.x.x.x.x.x.x.x.' }, 'D5:a5 - a#5 a5 g5 - d#5 d5|G5:g5 - a5 - d6 - - .|Gm:d6 - a#5 d6 a5 - g5 a5|D5:a#5 a5 g5 d#5 d5 - - .', 'D5:a#5 a5 g5 d#5 d5 - d6 .', 'Gm:d5 - g5 - a5 g5 d5 -|D#:d#5 - d5 a#4 g4 - a#4 -|Gm:d5 - g5 - a#5 a5 g5 -|D5:a5 - g5 d#5 d5 - - .'),
  /* 4 夜市炸物 */ T(126, 0.08, ['epi', 'brs', 'epi'], '..x..x.x', 'r.or..5o', { kick: 'x.....x.x.......', clp: '....x.......x...', hat: 'x.xxx.x.x.xxx.x.' }, 'Am7:a4 c5 . d5 . e5 d5 c5|Am7:a4 . g4 a4 - . . .|Fmaj7:a4 c5 . d5 . e5 g5 e5|E7:g#4 . b4 d5 - c5 b4 .', 'E7/Am7:b4 . g#4 b4 a4 - . .', 'Dm7:f5 - d5 . f5 - a5 -|Am7:e5 - c5 . e5 - g5 -|Dm7:f5 e5 d5 . c5 - d5 -|E7:e5 - g#5 - b5 - - .'),
  /* 5 雪山麵館 */ T(112, 0.1, ['bel', 'flu', 'epi'], 'x..x..x.', 'r...5...', { kick: 'x.......x.......', tmb: 'x.x.x.x.x.x.x.x.', snr: '............x...' }, 'F:c5 - f5 g5 a5 - g5 f5|C:g5 - e5 c5 - - - .|Dm:d5 - f5 g5 a5 - g5 f5|A#:d5 - f5 - d5 - - .', 'C7/F:g5 - e5 g5 f5 - - .', 'A#:a#5 - a5 f5 d5 - f5 -|F:a5 - g5 f5 c5 - f5 -|Gm:a#5 - a5 g5 a#5 - d6 -|C7:c6 - a#5 g5 e5 - - .'),
  /* 6 蒸籠工廠 */ T(138, 0, ['mar', 'acc', 'mar'], '..x...x.', 'r...5...', { kick: 'x...x...x...x...', wbk: 'x.x...x.x.x...x.', hat: '..x...x...x...x.', snr: '....x.......x.xx' }, 'Cm:c5 c5 d#5 c5 g4 - c5 -|G7:d5 d5 f5 d5 g4 - d5 -|Cm:d#5 d#5 g5 d#5 c5 - d#5 -|G7:f5 d#5 d5 b4 g4 - - .', 'G7/Cm:f5 d5 b4 d5 c5 - c5 .', 'G#:g#5 - g5 d#5 c5 - d#5 -|D#:g5 - f5 d#5 a#4 - d#5 -|Fm:g#5 - g5 f5 c5 - f5 -|G7:g5 - f5 d5 b4 - g4 .'),
  /* 7 火山披薩(塔朗泰拉舞曲,一小節六格) */ T(196, 0, ['acc', 'mar', 'plk'], '.xx.xx', 'r..5..', { kick: 'x.....x.....', tmb: 'x.x.x.x.x.x.', clp: '......x.....' }, 'Am:e5 d#5 e5 a5 - e5|Am:c5 b4 c5 e5 - c5|E7:b4 a4 b4 d5 - b4|Am:c5 b4 a4 a4 - .', 'E7/Am:b4 g#4 b4 a4 - .', 'Dm:f5 e5 f5 a5 - f5|Am:e5 d5 e5 a5 - e5|E7:d5 c5 b4 g#4 - b4|E7:e5 - - e5 f#5 g#5', { n: 6 }),
  /* 8 星空甜點站 */ T(108, 0, ['bel', 'epi', 'epi'], 'x.xx.xx.', 'r..r..5.', { kick: 'x.........x.....', shk: 'x.x.x.x.x.x.x.x.', clp: '........x.......' }, 'Dmaj7:f#5 - a5 - c#6 - b5 a5|Bm7:f#5 - d5 - - - e5 f#5|Gmaj7:g5 - b5 - a5 - g5 f#5|A7:e5 - - c#5 a4 - - .', 'A7/D:e5 - c#5 e5 d5 - - .', 'Gmaj7:b5 - a5 g5 d5 - g5 -|F#m7:a5 - g5 f#5 c#5 - f#5 -|Em7:g5 - f#5 e5 b4 - e5 -|A7:a5 - g5 e5 c#5 - - .'),
  /* 選關:早晨的廚房 */ T(116, 0.28, ['acc', 'mar', 'plk'], 'x..xx..x', 'r.5.r.5.', { kick: 'x.......x.......', hat: '....x..x....x..x', shk: 'x...x...x...x...' }, 'C6:g5 - e5 g5 - a5 g5 e5|A7:c#5 - e5 g5 - - - .|Dm7:f5 - d5 f5 - g5 f5 d5|G7:b4 - d5 f5 e5 d5 b4 .', 'G7/C6:b4 d5 f5 b4 c5 - - .', 'F:a5 - f5 a5 - c6 a5 f5|C:g5 - e5 g5 - c6 g5 e5|D7:f#5 - a5 f#5 - d5 c5 a4|G7:b4 d5 g5 b5 a5 g5 f5 .'),
];
const NT = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }, note = s => { const m = /^([a-g])(#?)(\d)$/.exec(s); return 12 * (+m[3] + 1) + NT[m[1]] + (m[2] ? 1 : 0); }, hz = m => 440 * 2 ** ((m - 69) / 12);
const QUAL = { '': [0, 4, 7], m: [0, 3, 7], 5: [0, 7, 12], 6: [0, 4, 7, 9], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11] }, chord = s => { const m = /^([A-G]#?)(.*)$/.exec(s); return { r: NT[m[1][0].toLowerCase()] + (m[1][1] ? 1 : 0), q: QUAL[m[2]] }; };
function bars(S) { if (S.bars) return S.bars; const p = s => s.split('|').map(b => { const [c, m] = b.split(':'); return { c: c.split('/').map(chord), m: m.split(' ') }; }), A = p(S.A), e = p(S.end), B = p(S.B), a2 = [...A.slice(0, 3), ...e]; return S.bars = [...A, ...a2, ...B, ...a2]; }
/* 第 i 格要響的音:[樂器, Hz(鼓是 0), 晚多少格, 長幾格, 音量, 左右] */
export function step(S, i, hot) {
  const B = bars(S), N = S.n, b = Math.floor(i / N), k = i % N, sec = Math.floor(b / 4) % 8, pass = sec >> 2, bar = B[b % 16], o = [], sw = k % 2 ? S.sw : 0, c = bar.c[Math.floor(k * bar.c.length / N)], big = pass || sec === 2;
  const m = bar.m[k]; if (m !== '-' && m !== '.') { let d = 1; while (bar.m[k + d] === '-') d++; const f = note(m), L = S.inst[pass]; o.push([L, hz(f), sw, d * 0.92, 0.5 * (k % (N / 2) ? 0.85 : 1), 0.05]); if (sec === 2 || sec === 7) o.push([S.inst[2], hz(f - (f % 12 === c.r ? 5 : 12)), sw, d * 0.8, 0.17, -0.3]); if (big && d > 1 && N === 8) o.push(['bel', hz(f + 12), sw + 1, 1, 0.05, 0.4]); }
  if (S.comp[k] === 'x') { const v = c.q.map(q => { let n = 55 + (c.r + q - 55 % 12 + 24) % 12; return n; }).sort((x, y) => x - y); v.forEach((n, j) => o.push([S.inst[2] === 'mar' ? 'epi' : S.inst[2], hz(n), sw + j * 0.035, 1.1, 0.13, -0.25 + j * 0.14])); }
  const w = S.bass[k]; if (w !== '.') { const q = w === '5' ? 7 : w === '3' ? c.q[1] : w === '6' ? 9 : w === 'o' ? 12 : 0; let n = 36 + (c.r + 8) % 12 - 8 + q; if (n < 31) n += 12; o.push(['bas', hz(n), sw, 1.3, 0.42, 0]); }
  const fill = b % 4 === 3 && k >= N - 2; for (const d in S.dr) for (const h of [0, 1]) if (S.dr[d][k * 2 + h] === 'x' && !(sec === 0 && (d === 'snr' || d === 'clp'))) o.push([d, 0, h ? 0.5 : sw, 1, DV[d] * (h ? 0.6 : 1), DP[d] || 0]); if (fill && b % 8 === 7) o.push([S.dr.tko ? 'tko' : 'snr', 0, 0, 1, 0.16, 0], [S.dr.tko ? 'tko' : 'snr', 0, 0.5, 1, 0.22, 0]);
  if (hot) o.push(['hat', 0, 0.5, 1, 0.1, 0.3], ...(k % 2 ? [] : [['kick', 0, 0, 1, 0.3, 0]])); return o;
}
const DV = { kick: 0.42, snr: 0.2, hat: 0.09, shk: 0.09, clp: 0.2, wbk: 0.13, tmb: 0.08, tko: 0.45 }, DP = { hat: 0.3, shk: -0.3, wbk: 0.35, tmb: 0.25 };
/* 音效:一次可以疊好幾個 [聲音, 音高倍率, 音量, 晚幾秒] */
const r1 = v => 1 + (random() - 0.5) * v;
export const FX = {
  chop: () => [['chop', r1(0.16), 0.55]], chopped: () => [['chop', 0.9, 0.5], ['mar', 1.5, 0.35, 0.04], ['mar', 2, 0.35, 0.11]], pick: () => [['pop', r1(0.1), 0.4]], crate: () => [['crate', r1(0.1), 0.5], ['pop', 1.1, 0.3, 0.05]], put: () => [['thud', r1(0.1), 0.5]], plate: () => [['clink', 1, 0.3], ['clink', 1.18, 0.3, 0.09], ['pop', 1.3, 0.25, 0.05]],
  cook: () => [['drop', 1, 0.4], ['siz0', 1, 0.45, 0.05]], ding: () => [['ding', 1, 0.4], ['ding', 1, 0.3, 0.16]], serve: c => [['ding', 1.2, 0.45], ['cash', 1, 0.5, 0.08], ...[1, 1.26, 1.5, 2].map((q, i) => ['mar', q * 2 ** (min(c || 1, 6) / 12), 0.35, 0.1 + i * 0.07])], late: () => [['womp', 1, 0.45]], order: () => [['mar', 1.5, 0.4], ['mar', 2, 0.4, 0.12]],
  fire: () => [['burst', 1, 0.8], ['buzz', 1.5, 0.2, 0.1]], burnt: () => [['puff', 0.6, 0.5], ['womp', 0.8, 0.25, 0.05]], out: () => [['puff', 1, 0.5], ['mar', 1.5, 0.3, 0.15], ['mar', 2, 0.3, 0.23]], fall: () => [['slide', 1, 0.4]], splash: () => [['splash', 1, 0.7]], hit: () => [['honk', 1, 0.4], ['thud', 0.6, 0.8]], dash: () => [['whoo', 1.1, 0.4]], throw: () => [['whoo', 1.6, 0.35], ['pop', 1.3, 0.2]], catch: () => [['pop', 1.4, 0.4], ['thud', 1.3, 0.25]], land: () => [['thud', 1.1, 0.45]], warp: () => [['warp', 1, 0.35]],
  washed: () => [['squeak', 1, 0.2], ['clink', 1.1, 0.35, 0.1]], wrong: () => [['buzz', 1, 0.35]], no: () => [['thud', 0.8, 0.25]], trash: () => [['lid', 1, 0.4], ['thud', 0.8, 0.4, 0.04]], cat: () => [['meow', 1, 0.55]], steal: () => [['mrr', 1.1, 0.5]], shoo: () => [['hiss', 1, 0.3], ['meow', 1.35, 0.5, 0.1]], ret: () => [['clink', 0.9, 0.25]], back: () => [['pop', 0.8, 0.35], ['pop', 1.2, 0.35, 0.08]], step: () => [['step', r1(0.3), 0.13]],
  fever: () => [1, 1.26, 1.5, 2, 2.52, 3].map((q, i) => ['bel', q * 0.75, 0.35, i * 0.06]).concat([1, 1.26, 1.5].map(q => ['brs', q, 0.22, 0.36, 0.6]), [['kick', 1, 0.6, 0.36], ['tmb', 1, 0.3, 0.36], ['burst', 1.6, 0.3]]), vip: () => [['ding', 1.5, 0.3], ['bel', 1, 0.35, 0.1], ['bel', 1.335, 0.35, 0.2], ['bel', 1.682, 0.35, 0.3]], say: () => [['pop', r1(0.4), 0.45], ['pop', 1.6 * r1(0.3), 0.35, 0.07]],
  tick: () => [['wbk', 1, 0.5]], cd: () => [['mar', 1, 0.6]], open: () => [['ding', 1, 0.45], ['mar', 2, 0.6], ['mar', 1.5, 0.5]], tap: () => [['pop', 1.2, 0.35]], pickme: () => [['mar', 1, 0.4], ['mar', 1.26, 0.4, 0.07], ['mar', 1.5, 0.4, 0.14]], close: () => [['ding', 0.8, 0.4], ['ding', 0.8, 0.35, 0.3]],
  star: n => [['bel', 2 ** ((n || 0) * 4 / 12) * 0.75, 0.5], ['clink', 1.2, 0.2]], win: () => [[1, 0], [1, 0.13], [1, 0.26], [1.335, 0.39], [1.498, 0.65], [1.682, 0.78], [2, 0.91]].flatMap(([q, t], i) => [['brs', q * 0.75, 0.24, t, i === 6 ? 0.9 : 0.15], ['mar', q * 0.75, 0.4, t], ['snr', 1, 0.15, t]]).concat([['tmb', 1, 0.3, 0.91], ['kick', 1, 0.5, 0.91]]), lose: () => [['acc', 0.75, 0.2, 0, 0.25], ['acc', 0.707, 0.2, 0.3, 0.25], ['acc', 0.667, 0.2, 0.6, 0.7]],
};

/* ---------- 播放 ----------
   getCtx() 回傳現在的 AudioContext(iPhone 接完電話可能會換一個);mode:2 音樂+音效、1 只有音效、0 全部關掉 */
export function player(getCtx) {
  let c = null, N = null, song = -1, hot = false, mode = 2, i = 0, at = 0, timer = 0, dead = false;
  const ramp = (g, v, s = 0.15) => { const t = c.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(v, t, s / 3); };
  function graph() { const q = dead ? null : getCtx(); if (!q || q.state === 'closed') return false; if (q === c && N) return true; c = q; const G = v => { const g = c.createGain(); g.gain.value = v; return g; }, cp = c.createDynamicsCompressor(); cp.threshold.value = -14; cp.ratio.value = 5; cp.attack.value = 0.004; cp.release.value = 0.16; cp.connect(c.destination);
    const rv = c.createConvolver(), SK = c.sampleRate, ir = c.createBuffer(2, Math.floor(SK * 1.1), SK); for (const h of [0, 1]) { const d = ir.getChannelData(h); let l = 0; for (let k = 0; k < d.length; k++) d[k] = l = l * 0.6 + nz() * 0.4 * exp(-k / SK / 0.22); } rv.buffer = ir; const wet = G(0.22); rv.connect(wet).connect(cp);
    N = { cp, rv, mu: G(mode === 2 ? 0.62 : 0), fx: G(mode ? 0.95 : 0), th: null, loops: {} }; N.mu.connect(cp); N.mu.connect(rv); N.fx.connect(cp); N.fx.connect(rv); at = 0; return true; }
  function hit(k, rate, vol, t, out, dur, pan) { const s = sample(k); if (!s.buf || s.ctx !== c) { s.buf = c.createBuffer(1, s.raw.length, SR); s.buf.copyToChannel(s.raw, 0); s.ctx = c; } const n = c.createBufferSource(), g = c.createGain(); n.buffer = s.buf; n.playbackRate.value = rate; g.gain.setValueAtTime(vol, t); n.connect(g); if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p).connect(out); } else g.connect(out); if (s.loop) { n.loop = true; n.start(t); return { n, g }; } if (dur && s.s) { g.gain.setValueAtTime(vol, t + dur); g.gain.linearRampToValueAtTime(0, t + dur + 0.06); n.start(t); n.stop(t + dur + 0.07); } else n.start(t); }
  function pump() { if (!graph() || c.state !== 'running' || document.hidden || mode < 2 || song < 0) { at = 0; return; } const S = SONGS[song]; if (!N.th) { N.th = c.createGain(); N.th.connect(N.mu); } if (at < c.currentTime - 0.05) at = c.currentTime + 0.06; const e = 30 / S.bpm / (hot ? 1.18 : 1); while (at < c.currentTime + 0.32) { for (const [k, f, d, l, v, p] of step(S, i, hot)) hit(k, f ? f / sample(k).b : 1, v, at + d * e, N.th, l * e, p); at += e; i++; } }
  timer = setInterval(() => { try { pump(); } catch (e) { if (window.COOK_TEST) console.error("聲音", e); } }, 70);
  return {
    song(n, h) { hot = !!h; if (n === song) return; song = n; i = 0; at = 0; if (N && N.th && c) { const t = N.th; ramp(t.gain, 0, 0.25); setTimeout(() => t.disconnect(), 900); N.th = null; } },
    fx(k, a, v = 1) { try { if (!mode || !FX[k] || !graph() || c.state !== 'running') return; for (const [s, r, g, w = 0, d = 0] of FX[k](a)) hit(s, r, g * v, c.currentTime + w, N.fx, d || 0.25, 0); } catch (e) { if (window.COOK_TEST) console.error("聲音", e); } },
    /* 每種循環聲現在要多大聲,例 { siz: 0.3 } */
    loops(o) { try { if (!graph() || c.state !== 'running') return; for (const k of new Set([...Object.keys(o), ...Object.keys(N.loops)])) { const v = mode ? o[k] || 0 : 0; let q = N.loops[k]; if (!q) { if (!v) continue; q = N.loops[k] = hit(k, 1, 0, c.currentTime, N.fx, 0, 0); q.v = 0; } if (q.v !== v) { q.v = v; ramp(q.g.gain, v, 0.25); } if (!v && !q.end) q.end = c.currentTime + 1.5; else if (v) q.end = 0; if (q.end && c.currentTime > q.end) { q.n.stop(); delete N.loops[k]; } } } catch (e) { if (window.COOK_TEST) console.error("聲音", e); } },
    mode(m) { mode = m; if (N && c) { ramp(N.mu.gain, m === 2 ? 0.62 : 0); ramp(N.fx.gain, m ? 0.95 : 0); } },
    /* 倒數、結算的時候音樂小聲一點 */
    duck(v) { if (N && c && mode === 2) ramp(N.mu.gain, 0.62 * v, 0.4); },
    stop() { dead = true; clearInterval(timer); if (N && c) { try { ramp(N.mu.gain, 0, 0.2); ramp(N.fx.gain, 0, 0.2); const n = N; setTimeout(() => { Object.values(n.loops).forEach(q => q.n.stop()); n.cp.disconnect(); }, 700); } catch (e) { if (window.COOK_TEST) console.error("聲音", e); } } },
    get info() { return { song, i, hot, mode, state: c && c.state, loops: N ? Object.keys(N.loops) : [] }; },
  };
}
