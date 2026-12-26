/* 貓咪日常:懶洋洋和無厘頭的姿勢。骨頭站直時角度都是 0,這裡寫每根骨頭要轉多少(x 往前後、y 左右、z 側翻)。
   h 是屁股離地的高度;左右腳寫一次,L 和 R 自動鏡射 */
import * as THREE from 'three';
const PI = Math.PI, E = new THREE.Euler(), Q = new THREE.Quaternion(), V = new THREE.Vector3();
const S = {
  // 四腳朝天
  flat: { h: 0.283, r: [0, 0, PI], b: { spine2: [0.06, 0, 0], chest: [0.1, 0, 0], neck: [0.5, 0, 0], head: [0.32, 0, 0.22], tail1: [0.3, 0, 0], tail2: [0.2, 0.3, 0], tail3: [0, 0.3, 0] }, d: { scap: [0, 0, 0.1], arm: [-0.25, 0, 0.45], fore: [-0.75, 0, 0.1], hand: [1.5, 0, 0], thigh: [0.35, 0, 0.75], shin: [0.45, 0, 0], meta: [-0.5, 0, 0], foot: [0.5, 0, 0] }, wob: 1 },
  // 貓餅:肚子貼地,手腳往前後攤開
  pan: { h: 0.355, r: [0, 0, 0], b: { chest: [0.05, 0, 0], neck: [0.3, 0, 0], head: [-0.3, 0, 0], tail1: [0.4, 0, 0] }, d: { scap: [-0.35, 0, 0], arm: [-0.9, 0, 0.35], fore: [-0.35, 0, 0], hand: [0.1, 0, 0], thigh: [1.15, 0, 0.45], shin: [0.75, 0, 0], meta: [-0.55, 0, 0], foot: [1.3, 0, 0] } },
  // 大叔坐:屁股坐著,兩腿往前伸,肚子露出來
  sofa: { h: 0.372, r: [-1.12, 0, 0], b: { spine1: [0.12, 0, 0], spine2: [0.16, 0, 0], chest: [0.16, 0, 0], neck: [0.42, 0, 0], head: [0.3, 0, 0], tail1: [1.5, 0, 0], tail2: [-0.3, 0.3, 0] }, d: { arm: [0.75, 0, 0.35], fore: [-0.75, 0, -0.2], hand: [0.5, 0, 0], thigh: [-0.6, 0, 0.55], shin: [0.1, 0, 0], meta: [0.1, 0, 0], foot: [-0.3, 0, 0] }, wob: 0.4 },
  // 理毛理到一半:一條腿還舉著
  leg: { h: 0.377, r: [-0.95, 0, 0], b: { spine1: [0.15, 0, 0], spine2: [0.2, 0, 0], chest: [0.2, 0, 0], neck: [0.42, 0, 0], head: [0.2, 0, 0], tail1: [1.5, 0, 0], tail2: [-0.3, 0.3, 0], thighR: [-1.25, 0, -0.35], shinR: [-0.45, 0, 0], metaR: [0.5, 0, 0], footR: [0.4, 0, 0] }, d: { arm: [0.6, 0, 0.1], fore: [0.1, 0, 0], hand: [-0.3, 0, 0], thigh: [-0.75, 0, 0.55], shin: [0.1, 0, 0], meta: [0.1, 0, 0], foot: [-0.3, 0, 0] } },
  // 用兩條後腿站起來張望
  stand: { h: 0.514, r: [-1.25, 0, 0], b: { spine1: [0.05, 0, 0], chest: [0.05, 0, 0], neck: [0.6, 0, 0], head: [0.5, 0, 0], tail1: [1.1, 0, 0] }, d: { arm: [0.35, 0, 0.12], fore: [-0.9, 0, 0], hand: [1.5, 0, 0], thigh: [0.95, 0, 0.08], shin: [0.15, 0, 0], meta: [0.15, 0, 0], foot: [0, 0, 0] }, wob: 0.3 },
  // 臉朝下,屁股還翹著
  face: { h: 0.629, r: [0.62, 0, 0], b: { spine2: [0.1, 0, 0], chest: [0, 0, 0], neck: [0.1, 0, 0], head: [0.35, 0, 0], tail1: [1.1, 0, 0], tail2: [0.3, 0, 0] }, d: { arm: [0.75, 0, 0.3], fore: [0.3, 0, 0], hand: [0.4, 0, 0], thigh: [-0.62, 0, 0.12], shin: [0, 0, 0], meta: [0, 0, 0], foot: [0, 0, 0] } },
  // 突然沒電:四條腿直直的倒在旁邊
  off: { h: 0.345, r: [0, 0, PI / 2], b: { neck: [-0.15, 0, 0], head: [0, 0, 0], tail1: [0.4, 0, 0], tail2: [0.3, 0, 0] }, d: { arm: [-0.25, 0, 0], fore: [0.25, 0, 0], hand: [0.2, 0, 0], thigh: [0.2, 0, 0], shin: [0.2, 0, 0], meta: [-0.2, 0, 0], foot: [0.6, 0, 0] } },
  // 滾來滾去:手腳伸直,P.br 是轉了幾度
  log: { h: 0.355, r: [0, 0, 0], b: { neck: [0.45, 0, 0], head: [-0.1, 0, 0], tail1: [0.5, 0, 0] }, d: { scap: [-0.3, 0, 0], arm: [-0.8, 0, 0], fore: [-0.3, 0, 0], hand: [0.4, 0, 0], thigh: [1.2, 0, 0], shin: [0.4, 0, 0], meta: [-0.3, 0, 0], foot: [1.2, 0, 0] } },
};
/* 伸懶腰的姿勢;身體拉長多少另外用 P.len(0–1,比原本多幾倍) */
const HD = m => ({ [`thigh${m}`]: [1.25, 0, 0], [`shin${m}`]: [0.35, 0, 0], [`meta${m}`]: [-0.3, 0, 0], [`foot${m}`]: [1.25, 0, 0] }), bk = m => ({ h: 0.565, r: [0.1, 0, 0], b: { spine2: [-0.08, 0, 0], chest: [-0.1, 0, 0], neck: [-0.35, 0, 0], head: [0.05, 0, 0], tail1: [0.7, 0, 0], tail2: [0.3, 0, 0], ...HD(m) }, d: { arm: [0.32, 0, 0], fore: [-0.18, 0, 0], hand: [-0.1, 0, 0], thigh: [-0.12, 0, 0], shin: [0, 0, 0], meta: [0, 0, 0], foot: [0, 0, 0] } });
Object.assign(S, {
  st_backL: bk('L'), st_backR: bk('R'), // 後腿往後蹬,一次一條
  st_arch: { h: 0.6, r: [-0.52, 0, 0], b: { spine1: [0.34, 0, 0], spine2: [0.42, 0, 0], chest: [0.36, 0, 0], neck: [0.5, 0, 0], head: [0.12, 0, 0], tail1: [1.0, 0, 0], tail2: [0.4, 0, 0], tail3: [0.3, 0, 0] }, d: { arm: [-0.5, 0, 0], fore: [-0.08, 0, 0], hand: [0, 0, 0], thigh: [0.36, 0, 0], shin: [0, 0, 0], meta: [0, 0, 0], foot: [0.1, 0, 0] } }, // 拱成一座橋
  st_side: { h: 0.345, r: [0, 0, PI / 2], b: { spine2: [-0.08, 0, 0], neck: [-0.3, 0, 0], head: [-0.15, 0, 0], tail1: [0.5, 0, 0], tail2: [0.2, 0, 0] }, d: { scap: [-0.35, 0, 0], arm: [-1.15, 0, 0], fore: [-0.2, 0, 0], hand: [0.5, 0, 0], thigh: [1.15, 0, 0], shin: [0.4, 0, 0], meta: [-0.3, 0, 0], foot: [1.15, 0, 0] }, wob: 0.4 }, // 側躺拉成一長條
  st_sky: { h: 0.455, r: [-1.42, 0, 0], b: { spine1: [-0.05, 0, 0], neck: [0.25, 0, 0], head: [0.25, 0, 0], tail1: [1.2, 0, 0] }, d: { scap: [-0.4, 0, 0], arm: [-1.55, 0, 0.12], fore: [-0.15, 0, 0], hand: [0.25, 0, 0], thigh: [1.28, 0, 0.08], shin: [0.1, 0, 0], meta: [0.05, 0, 0], foot: [0, 0, 0] }, wob: 0.3 }, // 站起來往上抓
  st_belly: { h: 0.283, r: [0, 0, PI], b: { spine2: [-0.05, 0, 0], neck: [0.25, 0, 0], head: [0.2, 0, 0.18], tail1: [0.3, 0, 0], tail2: [0.2, 0.3, 0] }, d: { scap: [-0.4, 0, 0.1], arm: [-1.2, 0, 0.62], fore: [-0.15, 0, 0], hand: [0.6, 0, 0], thigh: [1.0, 0, 0.35], shin: [0.4, 0, 0], meta: [-0.3, 0, 0], foot: [1.0, 0, 0] }, wob: 0.6 }, // 肚子朝天,手腳一起伸直
});
const LEN = ['spine1', 'spine2', 'chest'];
export const POSES = S;
const TW = { flat: 1.3, off: 0.6 }; // 扭腰的樣子,睡著才會動
/* N:骨頭;P:貓的狀態(bz 姿勢名、bw 比重、br 額外的側翻);t:時間 */
export function poseCat(N, P, dt, t) {
  P.ln = P.lnow ?? (P.ln || 0) + ((P.len || 0) - (P.ln || 0)) * (1 - Math.exp(-5 * dt)); if (P.ln > 0.002) { for (const n of LEN) N[n].position.multiplyScalar(1 + P.ln); N.pelvis.updateMatrixWorld(true); }
  const want = S[P.bz] ? 1 : 0; if (want && P.bn !== P.bz) { if ((P.zw || 0) > 0.04 && P.bn) { P.zw = Math.max(0, P.zw - dt * 5); } else { P.bn = P.bz; P.zw = P.zw || 0; } } else { const k = P.bz === 'off' ? 11 : 4.5; P.zw = (P.zw || 0) + (want - (P.zw || 0)) * (1 - Math.exp(-k * dt)); if (!want && P.zw < 0.004) { P.zw = 0; P.bn = ''; } }
  const s = S[P.bn], w = P.zw; if (!s || !(w > 0)) return 0; const put = (n, x, y, z) => N[n].quaternion.slerp(Q.setFromEuler(E.set(x, y, z)), w), wb = s.wob || 0;
  N.pelvis.position.lerp(V.set(0, s.h + (P.bn === 'log' ? 0.075 * Math.cos(P.br || 0) : 0) + Math.sin(t * 1.9) * 0.004, -0.25), w); put('pelvis', s.r[0], s.r[1], s.r[2] + (P.br || 0) + (TW[P.bn] ? Math.sin(t * 0.9) * 0.02 * TW[P.bn] : 0));
  for (const n of ['spine1', 'spine2', 'chest', 'neck', 'head']) { const v = s.b[n] || [0, 0, 0]; put(n, v[0] + Math.sin(t * 1.9) * 0.012, v[1], v[2]); if (P.bn === 'stand' && (n === 'neck' || n === 'head')) N[n].quaternion.premultiply(Q.setFromAxisAngle(V.set(0, 0.32, 0.95).normalize(), (P.by || 0) * 0.5 * w)); }
  for (let i = 1; i < 7; i++) { const v = s.b['tail' + i] || [0, 0, 0]; put('tail' + i, v[0], v[1] + (i > 3 ? Math.sin(t * 1.4 - i * 0.6) * 0.14 : 0), v[2]); }
  for (const k in s.d) [['L', 1], ['R', -1]].forEach(([c, m], i) => { const v = s.b[k + c] || [s.d[k][0], s.d[k][1] * m, s.d[k][2] * m], a = wb * (k === 'arm' || k === 'thigh' ? 0.07 : k === 'hand' || k === 'foot' ? 0.16 : 0) * Math.sin(t * 1.3 + i * 2 + (k === 'thigh' ? 1 : 0)); put(k + c, v[0] + a, v[1], v[2]); });
  N.pelvis.updateMatrixWorld(true); return w;
}

/* 跳躍:-1~0 蹲低蓄力、0~1 在空中(後腳蹬直 → 收腿 → 前腳往前伸)、1~2 前腳先著地再緩衝。P.ju 是進度,P.jv 是身體要抬頭或低頭多少 */
const JK = [ //  時間 高度 俯仰 腰   脖子  上臂  前臂  手   大腿  小腿  腳掌  腳趾
  [-1, 0.55, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [-0.35, 0.4, -0.04, 0.08, -0.12, 0.5, -0.95, 0.45, -0.62, 1.05, -0.85, 0.42],
  [0, 0.47, -0.3, 0, -0.05, -0.1, -0.7, 0.5, 0.25, 0.3, -0.2, 0.1],
  [0.18, 0.57, 0, -0.1, 0, -0.75, -0.6, 0.9, 1.0, -0.15, 0.3, 0.75],
  [0.5, 0.56, 0, 0.1, 0.05, -0.75, -0.65, 0.8, -0.15, 0.85, -0.5, 0.6],
  [0.85, 0.56, 0, 0.02, -0.1, -0.7, 0.15, 0.1, -0.5, 0.95, -0.6, 0.4],
  [1, 0.52, 0.3, 0.06, -0.2, -0.3, 0.05, -0.05, -0.7, 0.95, -0.55, 0.3],
  [1.35, 0.4, 0.1, 0.12, -0.12, 0.45, -0.85, 0.4, -0.65, 1.05, -0.8, 0.4],
  [2, 0.55, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
];
export function jumpCat(N, P, dt) {
  if (P.ju > 1) { P.ju += dt / 0.3; if (P.ju >= 2) P.ju = 0; } P.jw = (P.jw || 0) + ((P.ju ? 1 : 0) - (P.jw || 0)) * (1 - Math.exp(-(P.ju ? 20 : 9) * dt)); if (P.ju) P.jl = P.ju; if (P.jw < 0.004) { P.jw = 0; return; }
  const u = P.jl || 0; let i = 0; while (i < JK.length - 2 && u > JK[i + 1][0]) i++; const a = JK[i], b = JK[i + 1]; let k = Math.min(1, Math.max(0, (u - a[0]) / (b[0] - a[0]))); k = k * k * (3 - 2 * k); const v = a.map((q, j) => q + (b[j] - q) * k), w = P.jw * (u > 1.35 ? 1 - (u - 1.35) / 0.65 : 1), air = u > 0 && u < 1 ? Math.min(1, u * 6, (1 - u) * 6) : 0, put = (n, x, z = 0) => N[n].quaternion.slerp(Q.setFromEuler(E.set(x, 0, z)), w);
  N.pelvis.position.lerp(V.set(0, v[1], -0.25), w); put('pelvis', v[2] - (P.jv || 0) * air); for (const n of ['spine1', 'spine2', 'chest']) put(n, v[3]); put('neck', v[4] + (P.jv || 0) * 0.45 * air); put('head', v[4] + (P.jv || 0) * 0.35 * air); put('tail1', 0.35 + 0.3 * air); put('tail2', 0.15); put('tail3', -0.1);
  [['L', 0], ['R', 1]].forEach(([c, j]) => { const o = j ? 0.09 * air : 0; put('scap' + c, 0); put('arm' + c, v[5] + o); put('fore' + c, v[6]); put('hand' + c, v[7]); put('thigh' + c, v[8] - o); put('shin' + c, v[9]); put('meta' + c, v[10]); put('foot' + c, v[11]); }); N.pelvis.updateMatrixWorld(true);
}
