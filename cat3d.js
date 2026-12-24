/* =========================================================
   貓咪日常:手繪風的貓和房間(three.js)
   畫法分兩步:先把每個東西平塗上色,同時記下「法線、物件編號、深度」;再依這些資料描墨線、疊紙張顆粒(makeInk)
   貓的身體由 tools/cat_body.py 產生;骨架和動作來自 lin-pycom「布偶貓」(CC BY 4.0,https://github.com/lin-pycom/ragdoll-pet)
   ========================================================= */
import * as THREE from 'three';
export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const raw = (h, c = new THREE.Color()) => c.setStyle(h, THREE.LinearSRGBColorSpace); // 平塗的顏色不做光的換算,寫多少就是多少

/* ---------- 光(房間和貓共用同一組 uniform) ---------- */
export const LIT = { sunD: { value: V3(-0.55, 0.72, 0.42).normalize() }, shM: { value: null }, shP: { value: new THREE.Matrix4() }, shK: { value: 1 }, time: { value: 0 }, nite: { value: 0 }, dusk: { value: 0 }, wx: { value: new THREE.Vector4() }, sea: { value: 1 } }; // wx:雨、雪、雲、閃電;sea:季節 0–3
const SHADOW_GLSL = `uniform sampler2D shM; uniform mat4 shP; uniform float shK;
  float shOne(vec2 uv, float z){ vec4 c = texture2D(shM, uv); return step(z, dot(c, vec4(1., 1./255., 1./65025., 1./16581375.))); }
  float shade(vec3 wp, float bias, float r){ vec4 p = shP * vec4(wp, 1.); vec3 q = p.xyz * .5 + .5; if (q.x < .01 || q.y < .01 || q.x > .99 || q.y > .99) return 1.; float z = q.z - bias, s = 0.;
    for (int i = 0; i < 8; i++) { float a = float(i) * 2.399, d = r * sqrt((float(i) + .5) / 8.); s += shOne(q.xy + vec2(cos(a), sin(a)) * d, z); } return mix(1., s / 8., shK); }`;
const SKIN_GLSL = `uniform mat4 BN[31]; attribute vec4 skinIndex, skinWeight; mat4 boneMat(){ return BN[int(skinIndex.x)] * skinWeight.x + BN[int(skinIndex.y)] * skinWeight.y + BN[int(skinIndex.z)] * skinWeight.z + BN[int(skinIndex.w)] * skinWeight.w; }`;
// 共用:雜訊、清楚的色塊邊、兩張輸出(顏色+檯燈照到多少;法線+物件編號+1/深度)
const OUT_GLSL = `precision highp float; layout(location = 0) out vec4 oC; layout(location = 1) out highp vec4 oG; varying vec3 vN, vW; uniform float nite; uniform vec3 sunD;
  float h3(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); vec2 e = vec2(0., 1.); i += 57.; return mix(mix(mix(h3(i), h3(i + e.yxx), f.x), mix(h3(i + e.xyx), h3(i + e.yyx), f.x), f.y), mix(mix(h3(i + e.xxy), h3(i + e.yxy), f.x), mix(h3(i + e.xyy), h3(i + e.yyy), f.x), f.y), f.z); }
  float cr(float d){ return clamp(d / (fwidth(d) + 1e-5) + .5, 0., 1.); }
  float lamp(vec3 w){ return smoothstep(9.5, 2.5, distance(w, vec3(6., 4.2, -1.4))); }
  void put(vec3 c, vec3 N, float id){ oC = vec4(c, lamp(vW)); vec3 v = normalize(mat3(viewMatrix) * N); oG = vec4(v.xy, id, gl_FragCoord.w); }`;

/* ---------- 讀檔 ---------- */
async function unpack(url) {
  const r = await fetch(url); if (!r.ok) throw new Error('cat ' + r.status);
  const raw = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), n = new DataView(raw).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n)));
  const T = { u1: Uint8Array, i1: Int8Array, u2: Uint16Array, i2: Int16Array, u4: Uint32Array, f4: Float32Array }, get = k => { const [o, c, t] = h.s[k]; return new T[t](raw, 4 + n + o, c); };
  const und = a => { for (let i = 1; i < a.length; i++) a[i] += a[i - 1]; return a; };
  const join = (k, n, d) => { const p = []; for (let i = 0; i < n; i++) p.push(d ? und(get(k + i)) : get(k + i)); const m = p[0].length, o = new p[0].constructor(m * n); for (let i = 0; i < m; i++) for (let c = 0; c < n; c++) o[i * n + c] = p[c][i]; return o; };
  return { h, get, und, join };
}
export async function loadCat(url) {
  const D = await unpack(url), { h, get, und, join } = D, out = { h };
  out.skin = { p: join('sp', 3, 1), n: join('sn', 3, 1), j: join('sj', 4), w: join('sw', 4), i: und(get('si')) }; out.ibm = get('ibm'); out.face = await new Promise((ok, no) => new THREE.TextureLoader().load(url.replace('cat.bin', 'cat_face.webp'), t => { t.flipY = false; t.anisotropy = 4; ok(t); }, undefined, no));
  out.clips = {}; // 動作 → three 的 AnimationClip
  for (const [name, A] of Object.entries(h.anim)) {
    const tr = A.k.map(([bn, ty, n, q]) => { const nc = { r: 4, w: 1 }[ty] || 3, a = get('a' + q), v = new Float32Array(n * nc), z = (ty === 'r' || ty === 'w' ? 1 : 4) / 32767, t = Float32Array.from({ length: n }, (_, i) => n > 1 ? A.t * i / (n - 1) : 0);
      for (let c = 0; c < nc; c++) { let s = 0; for (let i = 0; i < n; i++) { s = (s + a[c * n + i]) << 16 >> 16; v[i * nc + c] = s * z; } }
      if (ty === 'w') { const w = new Float32Array(n * 3); for (let i = 0; i < n; i++) w[i * 3] = v[i]; return new THREE.VectorKeyframeTrack('blinkA.position', t, w); }
      return ty === 'r' ? new THREE.QuaternionKeyframeTrack(bn + '.quaternion', t, v) : new THREE.VectorKeyframeTrack(bn + (ty === 't' ? '.position' : '.scale'), t, v); });
    out.clips[name] = new THREE.AnimationClip(name, A.t, tr);
  }
  return out;
}

/* ---------- 毛色:用原本的花紋(深色的臉、耳朵、尾巴)加上位置,算出別種貓 ---------- */
const LO = -1.3, SPAN = 2.6, LOY = -0.3;
export const COATS = [
  { id: 'ragdoll', n: '重點色', sw: ['#f6f1e4', '#b39f90'] },
  { id: 'orange', n: '橘白', sw: ['#eaa761', '#fefaf1'] },
  { id: 'tabby', n: '灰虎斑', sw: ['#b2aba3', '#7f766f'] },
  { id: 'calico', n: '三花', sw: ['#fefaf1', '#eaa761', '#a29787'] },
  { id: 'blue', n: '藍灰', sw: ['#a8b0b9', '#8b94a0'] },
  { id: 'black', n: '黑色', sw: ['#6e625e', '#5a4f4b'] },
  { id: 'tuxedo', n: '賓士', sw: ['#6a5e5a', '#fefaf1'] },
  { id: 'white', n: '白色', sw: ['#fefaf1', '#f4c4b6'] },
  { id: 'cream', n: '奶油', sw: ['#f3d6ae', '#fbeedb'] },
  { id: 'brown', n: '棕虎斑', sw: ['#bd9268', '#7c5a40'] },
  { id: 'tortie', n: '玳瑁', sw: ['#6a5750', '#d9945a'] },
  { id: 'cow', n: '乳牛', sw: ['#fefaf1', '#5f5450'] },
  { id: 'silver', n: '銀漸層', sw: ['#e9e7e0', '#aeb0b0'] },
  { id: 'siam', n: '暹羅色', sw: ['#f4e6cf', '#7a5d4e'] },
];
/* 品種:同一副骨架,改頭、耳朵、腳、尾巴的比例和毛的蓬鬆度。leg 腳短多少、fluff 蓬鬆、head/ear 大小、tail 尾巴長度、fold 摺耳 */
export const BREEDS = [
  { id: 'mix', n: '米克斯', d: '健康活潑的混種貓' },
  { id: 'british', n: '英國短毛', d: '圓臉、小耳朵、胖嘟嘟', head: [1.09, 1, 1.02], ear: 0.84, fluff: 0.017 },
  { id: 'fold', n: '摺耳貓', d: '耳朵往前垂', head: [1.05, 1, 1.02], ear: 0.9, fold: 1, fluff: 0.008 },
  { id: 'munch', n: '曼赤肯', d: '小短腿跑很快', leg: 0.105 },
  { id: 'long', n: '長毛貓', d: '蓬鬆的毛和大尾巴', fluff: 0.03, jag: 1, ear: 0.94, tw: 1.75 },
  { id: 'siamese', n: '暹羅貓', d: '瘦長、大耳朵', head: [0.94, 1, 1], ear: 1.24, fluff: -0.017, tw: 0.8 },
  { id: 'bob', n: '短尾貓', d: '圓圓的兔子尾巴', tail: 0.3, tw: 1.5 },
];
// 花色:直接用原始姿勢的位置算;色塊像水彩,邊緣帶手抖、顏色略深
const COAT_GLSL = `uniform int coat; const vec3 WH = vec3(.996, .98, .945), PK = vec3(.957, .71, .655), OR = vec3(.918, .655, .38), GR = vec3(.635, .592, .53);
  float ov(vec2 p, vec2 c, vec2 r){ return 1. - length((p - c) / r); } float o3(vec3 p, vec3 c, float r){ return 1. - length((p - c) / r); }
  vec3 wc(vec3 c, vec3 k, float d){ return mix(c, k * (1. - .09 * (1. - smoothstep(0., .16, d))), cr(d)); }
  vec3 fur(vec3 p, vec3 n){ float wa = n3(p * 9.) - .5, wb = n3(p * 26. + 7.) - .5, w = wa * .10 + wb * .05, ax = abs(p.x), hd = step(.24, p.z) * step(.57 + .72 * max(0., .56 - p.z), p.y), tl = -p.z - .45 + w * .3, tail = cr(tl), paw = cr(.10 - p.y + w * .5);
    float cap = ov(vec2(ax, p.y), vec2(.205, .985), vec2(.186, .182)) + w * 1.1, ear = cr(p.y - .985 + ax * .12 + w * .4) * hd, mz = cr(ov(p.xy, vec2(0., .72), vec2(.17, .115)) + w) * step(.6, p.z);
    float chest = cr(.19 - ax + (.56 - p.y) * .25 + w) * step(.2, p.z) * (1. - hd), belly = cr(.30 - p.y + w) * (1. - hd) * step(-.45, p.z), hw = hd * (1. - cr(cap)) * cr(p.z - .5 + w), white = max(max(hw, chest), max(belly, paw * step(-.42, p.z)));
    float str = cr(sin(p.z * 30. + wa * 5.) - .3 - smoothstep(.62, .3, p.y) * 1.5 + wb * 1.2) * (1. - hd) * (1. - tail), ts = cr(sin(p.z * 44.) + .05 + wb), tip = cr(-p.z - .81 + w * .4), mk = cr(ov(vec2(ax, p.y), vec2(.075, 1.0), vec2(.026, .075)) + w * 1.5) * cr(cap) * step(.5, p.z);
    vec3 c;
    if (coat == 0) { c = vec3(.965, .945, .895); vec3 k = vec3(.70, .625, .565); c = wc(c, k, ov(p.xy, vec2(0., .79), vec2(.165, .15)) * step(.6, p.z) * hd - step(p.z, .6) - step(hd, .5) + w * 1.4); c = mix(c, k, max(max(ear, tail), paw)); }
    else if (coat == 1 || coat == 2 || coat == 6 || coat == 9) { c = coat == 1 ? OR : coat == 9 ? vec3(.755, .59, .425) : coat == 2 ? vec3(.70, .672, .64) : vec3(.415, .37, .355); vec3 k = coat == 1 ? vec3(.835, .525, .27) : coat == 9 ? vec3(.50, .365, .27) : coat == 2 ? vec3(.50, .465, .435) : c * .9; float sp = coat == 2 ? cr(n3(p * vec3(10., 10., 14.)) - .55 - smoothstep(.5, .3, p.y) * .3) * (1. - hd) * (1. - tail) : str;
      c = mix(c, k, max(max(sp * (coat == 6 ? 0. : 1.), mk), max(tail * ts, tip) * (coat == 6 ? 0. : 1.))); c = mix(c, WH, white); if (coat == 6) c = mix(c, WH, tip); }
    else if (coat == 3) { c = WH; vec3 h = p.x < 0. ? OR : GR; c = wc(c, h, cap * hd - (1. - hd)); c = mix(c, h * vec3(.92, .84, .80), mk);
      if (hd < .5) { vec3 q = p + vec3(wa, wb, -wa) * .06; c = wc(c, OR, max(o3(q, vec3(-.25, .64, .20), .17), max(o3(q, vec3(-.27, .43, -.34), .18), o3(q, vec3(.27, .62, .20), .13)))); c = wc(c, GR, max(o3(q, vec3(-.33, .54, .0), .165), o3(q, vec3(.33, .43, -.10), .17))); c = wc(c, OR, max(o3(q, vec3(-.06, .77, -.10), .16), o3(q, vec3(.02, .58, -.55), .17))); c = wc(c, GR, max(o3(q, vec3(.14, .74, -.27), .17), o3(q, vec3(-.12, .78, .16), .08))); }
      c = mix(c, mix(OR, GR, max(ts, tip)), tail); c = mix(c, WH, paw * step(-.42, p.z)); }
    else if (coat == 4) { c = vec3(.66, .69, .725); c = mix(c, c * .88, max(mk, tail * ts * .7)); c = mix(c, vec3(.80, .82, .84), mz); }
    else if (coat == 5) { c = vec3(.43, .385, .37); c = mix(c, c * .88, mk); }
    else if (coat == 8) { c = vec3(.955, .845, .69); c = mix(c, vec3(.905, .745, .56), max(mk, tail * ts * .8) * .8); c = mix(c, vec3(.985, .94, .87), max(mz, max(chest, belly))); }
    else if (coat == 10) { c = vec3(.425, .355, .33); float q = n3(p * vec3(6.5, 6., 5.5) + 3.) + w * .5; c = wc(c, vec3(.86, .59, .36), (q - .56) * 2.); c = wc(c, vec3(.955, .86, .73), (n3(p * 7. + 21.) + w * .4 - .74) * 2.); }
    else if (coat == 11) { c = WH; vec3 k = vec3(.385, .34, .325), q = p + vec3(wa, wb, -wa) * .06; c = wc(c, k, cap * hd - (1. - hd)); if (hd < .5) c = wc(c, k, max(max(o3(q, vec3(-.27, .62, .05), .19), o3(q, vec3(.29, .47, -.28), .2)), max(o3(q, vec3(.05, .76, -.12), .17), o3(q, vec3(-.2, .5, -.5), .16)))); c = mix(c, k, tail); c = mix(c, WH, paw * step(-.42, p.z)); }
    else if (coat == 12) { c = vec3(.925, .915, .885); c = wc(c, vec3(.735, .742, .74), (p.y - .62 + w) * 1.4 * (1. - hd) - hd); c = mix(c, vec3(.60, .605, .605), max(mk, tail * ts * .75)); c = mix(c, WH, max(mz, max(chest, belly))); }
    else if (coat == 13) { c = vec3(.965, .91, .82); vec3 k = vec3(.475, .36, .305); c = mix(c, k, smoothstep(-.12, .42, ov(p.xy, vec2(0., .775), vec2(.215, .19)) + w * .8) * step(.55, p.z) * hd); c = mix(c, k, max(max(ear, tail), paw)); }
    else c = WH;
    float dp = 1. - min(c.r, min(c.g, c.b)); c *= 1. + ((n3(p * 6.) - .5) * .16 + (n3(p * 19.) - .5) * .09) * smoothstep(.1, .35, dp); // 水彩的濃淡
    float ie = ov(vec2(ax - (p.y - 1.) * .10, p.y), vec2(.206, .985), vec2(.062 * smoothstep(1.13, .98, p.y) + .008, .125)); c = mix(c, coat == 5 || coat == 6 ? vec3(.80, .60, .565) : PK, cr(ie) * cr(p.y - .845 - .21 * sqrt(max(1. - ax * ax / .0757, 0.))) * cr(n.z - .3) * step(.48, p.z)); return c; }`;

/* ---------- 小東西用的平塗材質 ---------- */
export function toon(c, o = {}) {
  return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { ...LIT, col: { value: raw(c) }, c2: { value: raw(o.c2 || c) }, id: { value: o.id || 210 }, pat: { value: o.pat || 0 } },
    vertexShader: 'uniform float id; varying vec3 vN, vW, vO; void main(){ vec4 q = vec4(position, 1.); vec3 n = normal; vO = position; mat4 m = modelMatrix; \n#ifdef USE_INSTANCING\n m = modelMatrix * instanceMatrix; \n#endif\n vec4 w = m * q; vW = w.xyz; vN = mat3(m) * n; if (id > 254. && dot(n, n) > .5) w.xyz += normalize(vN) * .0007 * distance(cameraPosition, w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: OUT_GLSL + `varying vec3 vO; uniform vec3 col, c2; uniform float id; uniform int pat; void main(){ vec3 N = normalize(vN + 1e-5); if (!gl_FrontFacing) N = -N; vec3 c = col;
      if (pat == 1) { vec3 p = normalize(vO); float a = atan(p.y, p.x) * 3., k = p.z > .1 ? dot(p, vec3(.7, .7, 0.)) : p.x > 0. ? dot(p, vec3(0., .6, .8)) : dot(p, vec3(-.3, .8, -.5)); c = mix(c, c2, cr(abs(fract(k * 4.5 + .2 * p.y) - .5) - .40)); } // 毛線
      if (pat == 2) c = mix(c, c2, cr(.012 - abs(vO.x))); // 羽毛的梗
      if (pat == 9) { vec2 q = abs(fract(vO.xz * 3.2) - .5); c = mix(c, c2, .55 * step(q.x, .13) + .45 * step(q.y, .13)); } // 被子的格紋
      if (id < 254.) c *= mix(vec3(.88, .83, .85), vec3(1.), cr(dot(N, sunD) + .15)); put(c, N, id); }` });
}

/* ---------- 貓 ---------- */
export function makeCat(D, coat, sid = 200) { // sid:描線用的編號,兩隻貓要不一樣
  const root = new THREE.Group(), nodes = {}, { h } = D;
  h.bones.forEach(([n, p, t]) => { const b = new THREE.Bone(); b.name = n; b.position.fromArray(t); nodes[n] = b; b.userData.p = p; });
  h.bones.forEach(([n, p]) => (p ? nodes[p] : root).add(nodes[n]));
  const blinkA = new THREE.Object3D(); blinkA.name = 'blinkA'; root.add(blinkA);
  const inv = h.joints.map((_, i) => new THREE.Matrix4().fromArray(D.ibm, i * 16)), jb = h.joints.map(n => nodes[n]), BN = inv.map(() => new THREE.Matrix4());
  const U = { ...LIT, BN: { value: BN }, blink: { value: 0 }, face: { value: new THREE.Vector2() }, faceT: { value: D.face }, gaze: { value: V3(0, 0, 1) }, touch: { value: new THREE.Vector4(0, -9, 0, 0) }, touchV: { value: V3() }, touchR: { value: 0.2 }, coat: { value: 0 }, puff: { value: 0 }, fluff: { value: new THREE.Vector3(0, 0, 1) }, floorY: { value: 0.004 } };
  const attr = (a, n, norm) => new THREE.BufferAttribute(a, n, norm), VS = `uniform float floorY; ${SKIN_GLSL} varying vec3 vN, vW;`; // 骨頭矩陣已經是世界座標

  // 身體:平塗花色、一層淡淡的影子、畫上去的臉
  const sg = new THREE.BufferGeometry(), s = D.skin; sg.setAttribute('position', attr(s.p, 3, true)); sg.setAttribute('normal', attr(s.n, 3, true)); sg.setAttribute('skinIndex', attr(s.j, 4)); sg.setAttribute('skinWeight', attr(s.w, 4, true)); sg.setIndex(attr(s.i, 1));
  const skin = new THREE.Mesh(sg, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: U,
    vertexShader: VS + `uniform vec4 touch; uniform float touchR, puff; uniform vec3 fluff; varying vec3 vP, vB; void main(){ vec3 P0 = position * ${SPAN.toFixed(1)} + vec3(${LO.toFixed(1)}, ${LOY.toFixed(1)}, ${LO.toFixed(1)}); vP = P0; vB = normal; { float hd = smoothstep(.52, .60, P0.y) * smoothstep(.36, .5, P0.z), tl = smoothstep(-.47, -.6, P0.z), k = fluff.x * smoothstep(.1, .3, P0.y) * (1. - hd) * (1. - tl); k += fluff.y * .016 * sin(P0.x * 71. + P0.y * 43.) * sin(P0.z * 57. - P0.y * 31.) * (1. - hd) * smoothstep(.08, .25, P0.y); k *= 1. - smoothstep(-.17, -.03, dot(P0 - vec3(0., .65, .43), vec3(0., .813, .582))); P0 += normal * (k + (fluff.z - 1.) * .05 * tl); } P0 += normal * puff * (smoothstep(.28, .46, P0.y) * (1. - smoothstep(.58, .68, P0.y)) * smoothstep(-.2, .05, P0.z) + 1.1 * smoothstep(.22, .4, P0.y) * smoothstep(-.52, -.4, P0.z) * (1. - smoothstep(-.2, .05, P0.z))) * (1. - smoothstep(-.15, -.02, dot(P0 - vec3(0., .65, .43), vec3(0., .813, .582)))); /* 坐著時上半身會被拉瘦,補回來 */ mat4 mw = boneMat(); vec4 w = mw * vec4(P0, 1.); vN = normalize(mat3(mw) * normal); float k = exp(-dot(w.xyz - touch.xyz, w.xyz - touch.xyz) / (touchR * touchR)) * touch.w; w.xyz -= vN * k * .03; w.y = max(w.y, floorY); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`, // 手摸的地方會微微陷下去
    fragmentShader: OUT_GLSL + COAT_GLSL + `varying vec3 vP, vB; uniform vec2 face; uniform vec3 gaze; uniform sampler2D faceT;
      vec4 part(vec2 uv, float k, vec2 dx, vec2 dy){ if (uv.x < .004 || uv.x > .996 || uv.y < .004 || uv.y > .996) return vec4(0.); vec2 o = vec2(mod(k, 3.), floor(k / 3. + .01)); return textureGrad(faceT, (uv + o) / 3., dx, dy); }
      void main(){ vec3 p = vP, b = normalize(vB), N = normalize(vN); if (!gl_FrontFacing) N = -N; vec3 c = fur(p, b); float ax = abs(p.x);
        float g = dot(N, sunD) + (n3(p * 7.) - .5) * .2 + .45 * smoothstep(.6, .72, p.z) * smoothstep(.60, .66, p.y); c *= mix(vec3(.885, .83, .825), vec3(1.), cr(g + .16)); // 影子只有一階,帶點粉紅
        { vec2 f = p.z > .1 ? vec2(.122, .035) : vec2(.165, .032); float t = cr(.0045 - abs(abs(ax - f.x) - .024)) * cr(.062 - p.y + n3(p * 30.) * .012) * cr(p.y - .012) * step(.35, b.z) * step(p.z > .1 ? .48 : -.08, p.z); c = mix(c, vec3(.29, .20, .165), t * .85); } // 腳趾
        if (p.z > .5 && b.z > 0. && p.y > .57) { bool dk = coat == 5 || coat == 6 || coat == 10 || coat == 11 || coat == 13; c = mix(c, vec3(.965, .66, .625), (dk ? .35 : .55) * smoothstep(0., .35, ov(vec2(ax, p.y), vec2(.176, .742), vec2(.052, .036)) + (n3(p * 30.) - .5) * .12)); // 腮紅
          // 五官:從表情圖取一格;眼睛和嘴可以來自不同格,眼睛跟著看的方向移一點
          vec2 uv = vec2(p.x / .508 + .5, .5208 - (p.y - .763) / .406), dx = dFdx(uv) / 3., dy = dFdy(uv) / 3., px = vec2((uv.x - .5) * 320., uv.y * 256.); bool m = px.y > 115. && abs(px.x) < 42. + (px.y - 115.) || px.y > 142.;
          float k = m ? face.y : face.x; vec2 q = m ? uv : uv - vec2(gaze.x * .030, -gaze.y * .026); vec4 t = part(q, k, dx, dy); if (dk || coat == 0 && !m) { float r = part(q, k, dx + vec2(.016, 0.), dy + vec2(0., .016)).a; c = mix(c, vec3(.965, .925, .875), smoothstep(.10, .20, r) * (coat == 0 ? 0. : 1.)); } c = mix(c, t.rgb, t.a); }
        put(c, N, ${sid}.); }` })); skin.frustumCulled = false; root.add(skin);

  // 項圈:沿著脖子的斷面找出皮膚表面,做成貼著皮膚的帶子(用皮膚的骨頭權重,會跟著身體變形);鈴鐺掛在最前面
  const CC = V3(0, 0.65, 0.43), CX = V3(1, 0, 0), CNm = V3(0, 0.813, 0.582), CY = V3().crossVectors(CNm, CX), RN = 72, ring = Array.from({ length: RN }, () => ({ r: 0, i: 0 })), pv = V3(), collarC = { value: new THREE.Color('#c23b36') };
  for (let i = 0; i < s.p.length / 3; i++) { pv.set(s.p[i * 3] / 65535 * SPAN + LO, s.p[i * 3 + 1] / 65535 * SPAN + LOY, s.p[i * 3 + 2] / 65535 * SPAN + LO).sub(CC); if (Math.abs(pv.dot(CNm)) > 0.022) continue; const x = pv.dot(CX), y = pv.dot(CY), d = Math.hypot(x, y); if (d > 0.33) continue; const a = Math.floor((Math.atan2(y, x) / 6.28319 + 1) * RN) % RN; if (d > ring[a].r) { ring[a].r = d; ring[a].i = i; } }
  for (let k = 0; k < RN * 2; k++) { const a = k % RN; if (!ring[a].r) { const b = ring[(a + RN - 1) % RN]; ring[a].r = b.r; ring[a].i = b.i; } } for (let q = 0; q < 14; q++) { const o = ring.map(e => e.r); ring.forEach((e, a) => { e.r = (o[(a + RN - 1) % RN] + o[a] * 2 + o[(a + 1) % RN]) / 4; }); }
  { // 骨頭權重也沿著圈圈抹平,彎脖子時才不會有折角
    let W = ring.map(e => { const o = new Float32Array(BN.length); for (let c = 0; c < 4; c++) o[s.j[e.i * 4 + c]] += s.w[e.i * 4 + c] / 255; return o; }); for (let q = 0; q < 40; q++) W = W.map((w, a) => { const l = W[(a + RN - 1) % RN], g = W[(a + 1) % RN]; return w.map((v, i) => (l[i] + v * 2 + g[i]) / 4); });
    ring.forEach((e, a) => { const o = [...W[a].keys()].sort((x, y) => W[a][y] - W[a][x]).slice(0, 4), t = o.reduce((q, i) => q + W[a][i], 0); e.j = o; e.w = o.map(i => W[a][i] / t); }); }
  const cd = []; const cg = new THREE.BufferGeometry(), cp = [], cn = [], cj = [], cw = [], ci = [], TB = 16; ring.forEach((e, a) => { const an = (a + 0.5) / RN * 6.28319, out = CX.clone().multiplyScalar(Math.cos(an)).addScaledVector(CY, Math.sin(an)); for (let k = 0; k < TB; k++) { const b = k / TB * 6.28319, n = out.clone().multiplyScalar(Math.cos(b)).addScaledVector(CNm, Math.sin(b)), q = CC.clone().addScaledVector(out, e.r + 0.006 + Math.cos(b) * 0.009).addScaledVector(CNm, Math.sin(b) * 0.021); cp.push(q.x, q.y, q.z); cn.push(n.x, n.y, n.z); for (let c = 0; c < 4; c++) { cj.push(e.j[c]); cw.push(e.w[c]); } cd.push(a, Math.sin(b), Math.cos(b)); const a1 = (a + 1) % RN, k1 = (k + 1) % TB; ci.push(a * TB + k, a1 * TB + k, a1 * TB + k1, a * TB + k, a1 * TB + k1, a * TB + k1); } });
  cg.setAttribute('position', attr(new Float32Array(cp), 3)); cg.setAttribute('normal', attr(new Float32Array(cn), 3)); cg.setAttribute('skinIndex', attr(new Uint8Array(cj), 4)); cg.setAttribute('skinWeight', attr(new Float32Array(cw), 4)); cg.setAttribute('cd', attr(new Float32Array(cd), 3)); cg.setIndex(ci);
  const band = new THREE.Mesh(cg, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { ...U, collarC }, vertexShader: VS + 'void main(){ mat4 mw = boneMat(); vec4 w = mw * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(mw) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: OUT_GLSL + 'uniform vec3 collarC; void main(){ put(collarC, normalize(vN), ' + (sid + 2) + '.); }' })); band.frustumCulled = false; band.visible = false; root.add(band);
  const bot = Math.floor(RN * 0.75), bO = CY.clone().negate();
  const bellAt = v => { const e = ring[bot], P0 = CC.clone().addScaledVector(bO, e.r + 0.026).addScaledVector(CNm, -0.034), t = V3(); v.set(0, 0, 0); let sw = 0; for (let c = 0; c < 4; c++) { const w = e.w[c]; if (w) { v.addScaledVector(t.copy(P0).applyMatrix4(BN[e.j[c]]), w); sw += w; } } return v.divideScalar(sw || 1); };

  // 長大:0 是小貓(頭大、身體短、腳短),1 是成貓;要在動作更新之後呼叫
  let age = 1; const kid = (n, k) => nodes[n].scale.multiplyScalar(lerp(k, 1, age));
  const setAge = a => { age = a; const k = lerp(0.56, 1, a); root.scale.set(k, k * lerp(0.88, 1, a), k); };
  let br = BREEDS[0], sq = 0; const setBreed = id => { br = BREEDS.find(b => b.id === id) || BREEDS[0]; U.fluff.value.set(br.fluff || 0, br.jag || 0, br.tw || 1); };
  const shape = () => { const k = nodes.head_skin.scale; if (br.head) { k.x *= br.head[0]; k.y *= br.head[1]; k.z *= br.head[2]; } ['earL', 'earR'].forEach(n => { const q = nodes[n + '_skin']; if (br.ear) q.scale.multiplyScalar(br.ear); if (br.fold) { nodes[n].rotateX(1.05); q.scale.y *= 0.72; } }); if (br.tail) for (let i = 2; i < 7; i++) nodes['tail' + i].position.multiplyScalar(br.tail); };
  // 短腿:每根骨頭照高度往下移,腳掌不動
  const squat = () => { const d = (br.leg || 0) * root.scale.y * (1 - sq); if (d < 0.001) return; const y0 = root.position.y, h = 0.3 * root.scale.y, v = V3(); jb.forEach((b, i) => { v.setFromMatrixPosition(b.matrixWorld); const t = clamp((v.y - y0) / h, 0, 1), e = BN[i].elements; e[13] -= d * t * t * (3 - 2 * t); }); };
  const pose = (flat = 0) => { sq = flat; shape(); if (age < 1) { kid('head_skin', 1.16); nodes.head_skin.scale.y /= lerp(0.93, 1, age); ['earL', 'earR'].forEach(n => { kid(n + '_skin', 1.2); nodes[n].position.multiplyScalar(lerp(1.2, 1, age)); }); ['spine1', 'spine2', 'chest'].forEach(n => { nodes[n].position.z *= lerp(0.84, 1, age); }); for (let i = 2; i < 7; i++) nodes['tail' + i].position.multiplyScalar(lerp(0.74, 1, age)); }
    root.updateMatrixWorld(); jb.forEach((b, i) => BN[i].multiplyMatrices(b.matrixWorld, inv[i])); squat(); wh.matrixWorld.multiplyMatrices(BN[HI], whM); };

  // 鬍鬚:每邊三根短短的墨線(編號 255 = 墨水,描線時直接當成線)
  const wp = [], wq = [], wi = [], HB = V3(0, 0.735, 0.5); [-1, 1].forEach(sd => [[0.753, 0.774], [0.726, 0.71], [0.697, 0.652]].forEach(([y, y1]) => { const a = V3(sd * 0.225, y, 0.70), b = V3(sd * 0.40, y1, 0.665), n = 6; for (let i = 0; i <= n; i++) { const t = i / n, q = a.clone().lerp(b, t); q.y += Math.sin(t * Math.PI) * 0.007; q.z += Math.sin(t * Math.PI) * 0.02; const r = 0.0010 * (1 - t * 0.5), o = wp.length / 3; [[1, 0], [-0.5, 0.87], [-0.5, -0.87]].forEach(([y1, z1]) => { wp.push(q.x, q.y + y1 * r, q.z + z1 * r); wq.push(0, y1, z1); }); if (i < n) for (let k = 0; k < 3; k++) { const k1 = (k + 1) % 3; wi.push(o + k, o + k1, o + 3 + k, o + k1, o + 3 + k1, o + 3 + k); } } }));
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', attr(new Float32Array(wp), 3)); wg.setAttribute('normal', attr(new Float32Array(wq), 3)); wg.setIndex(wi); const wh = new THREE.Mesh(wg, toon('#4a332a', { id: 255 })); wh.frustumCulled = false; wh.matrixAutoUpdate = wh.matrixWorldAutoUpdate = false; root.add(wh); const HI = h.joints.indexOf('head_skin'), whM = new THREE.Matrix4().copy(inv[HI]).invert().multiply(new THREE.Matrix4().makeTranslation(-HB.x, -HB.y, -HB.z));
  const setCoat = id => { U.coat.value = Math.max(0, COATS.findIndex(c => c.id === id)); }; setCoat(coat);

  // 動作
  const mixer = new THREE.AnimationMixer(root), act = {}; for (const k in D.clips) { act[k] = mixer.clipAction(D.clips[k]); act[k].setEffectiveWeight(0); act[k].play(); }
  // 每格呼叫一次:先把上一格程式改過的骨頭還原(固定不動的軌道 three 不會重寫),再更新動作;之後可以再轉頭、甩尾巴,最後呼叫 pose()
  const all = Object.values(nodes), keep = all.map(n => [n.position.clone(), n.quaternion.clone(), n.scale.clone()]);
  const animate = dt => { all.forEach((n, i) => { n.position.copy(keep[i][0]); n.quaternion.copy(keep[i][1]); n.scale.copy(keep[i][2]); }); mixer.update(dt); all.forEach((n, i) => { keep[i][0].copy(n.position); keep[i][1].copy(n.quaternion); keep[i][2].copy(n.scale); }); U.blink.value = blinkA.position.x; };
  const dispose = () => root.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
  return { root, nodes, band, collarC, bellAt, pose, animate, dispose, joints: h.joints, BN, skin, setAge, U, mixer, act, setCoat, setBreed };
}

/* ---------- 房間:形狀和材質編號來自 tools/cat_room.py,顏色在這裡 ---------- */
const PAL = { floor: '#efd2b2', wall: '#f9e8d4', wain: '#fdf5ea', ceil: '#fdf3e6', rug: '#f6e2d0', rug2: '#d9a99c', rug3: '#b9c4ae', rug4: '#fbf1e4', sofa: '#b7c4b0', pil1: '#f7dfb8', pil2: '#e9a68a', throw: '#fcf3e8', pipe: '#a2b19b', wood: '#d9a878', dark: '#9a7660', sisal: '#eacba0', plush: '#f8e9da', leaf: '#8fae86', leaf2: '#abc08c', pot: '#dd9070', pot2: '#fbf1e6', soil: '#8a6a5a', curt: '#fbeee0', frame: '#8f6f5e', art1: '#ffffff', art2: '#ffffff', art3: '#ffffff', cream: '#fffaf2', shade: '#fbdca0', brass: '#d8b071', bed: '#a9bac9', bedin: '#fbf1e6', k1: '#dd8a78', k2: '#7f9fae', k3: '#f0cb84', k4: '#a5b79e', k5: '#c9a9b8' };
const O = (id, n, sw, c, o = {}) => ({ id, n, sw, c, ...o });
export const DECOR = { // 每一格:n 名稱、at 看的位置 [x, y, z, 距離, 角度];選項的 lv 是要幾級親密度才有
  wall: { n: '牆壁', at: [1.6, 3.7, -4.8, 7.5, 0.05], o: [O('paw', '腳印', ['#f9e8d4', '#f1d4bd'], {}, { k: '#f1d4bd' }), O('stripe', '薄荷直條', ['#e6eedd', '#d2e0c8'], { wall: '#e6eedd' }, { p: 1, k: '#d3e1c9' }), O('dot', '粉紅圓點', ['#fbe0da', '#fff6ee'], { wall: '#fbe0da' }, { p: 2, k: '#fff4ec' }), O('star', '晚安星星', ['#c4cfe0', '#f8e7b4'], { wall: '#c4cfe0', wain: '#eef0f3' }, { p: 3, k: '#f8e8b8', lv: 3 }), O('check', '鵝黃格紋', ['#fbeec3', '#f3d98f'], { wall: '#fbf0cb' }, { p: 4, k: '#f3d997', lv: 4 }), O('plain', '霧藍素色', ['#cfdedf', '#cfdedf'], { wall: '#d2e0e1' }, { p: 9, k: '#ffffff' })] },
  floor: { n: '地板', at: [0.2, 0.5, 0.2, 7, 0.1], o: [O('oak', '蜂蜜木', ['#efd2b2', '#d9b28e'], {}), O('walnut', '胡桃木', ['#c39a78', '#9d7657'], { floor: '#c79f7d' }), O('white', '白橡木', ['#f3e8d8', '#ddcbb4'], { floor: '#f3e7d6' }), O('tile', '格子磁磚', ['#f6efe4', '#d3d3cb'], { floor: '#f6efe4' }, { p: 2, lv: 2 }), O('mint', '薄荷磁磚', ['#dcebe0', '#b9cfc0'], { floor: '#dfece2' }, { p: 2, lv: 4 })] },
  rug: { n: '地毯', at: [0, 0.4, 0.3, 6.5, 0.1], o: [O('cream', '奶茶', ['#fbf1e4', '#d9a99c'], {}), O('sky', '天空藍', ['#e9f1f4', '#9dbccb'], { rug: '#cfe0e7', rug2: '#8fb0c2', rug3: '#f3d9a4', rug4: '#f0f5f5' }), O('berry', '莓果', ['#fbe6e4', '#d98b93'], { rug: '#f0c4c2', rug2: '#cf828c', rug3: '#fff3ea', rug4: '#fbe9e6' }), O('forest', '森林', ['#eef0dd', '#8aa57f'], { rug: '#b9caa8', rug2: '#86a07b', rug3: '#e9c98c', rug4: '#f1f2e0' }), O('night', '星夜', ['#9aa5c4', '#f4d889'], { rug: '#8f9bbd', rug2: '#f1d68b', rug3: '#c3cbe0', rug4: '#a9b3cf' }, { lv: 5 })] },
  sofa: { n: '沙發', at: [2.1, 1.6, -3.4, 6.8, 0.1], o: [O('sage', '鼠尾草綠', ['#b7c4b0', '#f7dfb8'], {}), O('peach', '蜜桃', ['#f0b9a2', '#fdf0dc'], { sofa: '#efbba5', pipe: '#d99a83', pil1: '#fdf0dc', pil2: '#a9c0b0' }), O('denim', '牛仔藍', ['#8ea9c0', '#f4d58e'], { sofa: '#93adc3', pipe: '#7590a8', pil1: '#f4d58e', pil2: '#f6ece0' }), O('milk', '奶油白', ['#f6ead8', '#d8a87c'], { sofa: '#f6ead8', pipe: '#dcc7aa', pil1: '#d9ab82', pil2: '#b7c4b0', throw: '#eec9b8' }), O('plum', '葡萄紫', ['#b9a3c4', '#f8dfe0'], { sofa: '#bba7c6', pipe: '#9d87aa', pil1: '#f8dfe0', pil2: '#f2d48f' }, { lv: 4 })] },
  curt: { n: '窗簾', at: [-6, 4.2, 2, 6.6, 1.1], o: [O('ivory', '象牙白', ['#fbeee0', '#fbeee0'], {}), O('butter', '奶油黃', ['#f8dd9c', '#f8dd9c'], { curt: '#f8dfa3' }), O('rose', '玫瑰粉', ['#f1bdb6', '#f1bdb6'], { curt: '#f2c3bc' }), O('sea', '海水藍', ['#a9c6d2', '#a9c6d2'], { curt: '#b0cbd6' }), O('leafy', '嫩葉綠', ['#bfd0aa', '#bfd0aa'], { curt: '#c4d4b0' })] },
  bed: { n: '貓窩', at: [-3.2, 0.7, -1.35, 5, -0.05], o: [O('blue', '藍甜甜圈', ['#a9bac9', '#fbf1e6'], {}), O('straw', '草莓', ['#ec9f9a', '#fff3ea'], { bed: '#ec9f9a', bedin: '#fff3ea' }), O('avo', '酪梨', ['#8fae7c', '#eedd9f'], { bed: '#93b080', bedin: '#eedfa6' }), O('tent', '小帳篷', ['#fbf1e4', '#dd9070'], { bed: '#f0dcc0', bedin: '#fffaf0' }, { m: 'tent', lv: 2 }), O('tentb', '星空帳篷', ['#8f9bbd', '#f4d889'], { bed: '#c3cbe0', bedin: '#f3ecd8' }, { m: 'tentb', lv: 6 })] },
  tree: { n: '跳台', at: [-4.4, 2.6, -3.5, 8, 0.1], o: [O('plush', '絨布跳台', ['#f8e9da', '#eacba0'], {}), O('gray', '灰藍跳台', ['#b9c6cf', '#e6d2b0'], { plush: '#bccad3', sisal: '#e8d4b2' }), O('mush', '蘑菇跳台', ['#e0796c', '#fff6ea'], {}, { m: 'mush', hide: 'tree', lv: 3 }), O('cact', '仙人掌跳台', ['#8fb58a', '#f3b6b4'], {}, { m: 'cact', hide: 'tree', lv: 5 })] },
  lamp: { n: '燈', at: [5.4, 3, -1.8, 7, -0.2], o: [O('floor', '落地燈', ['#fbdca0', '#d8b071'], {}), O('moon', '月亮燈', ['#fbe7a9', '#c9cfe0'], {}, { m: 'moon', hide: 'lamp', lv: 2 }), O('lantern', '紙燈籠', ['#fdf3df', '#c98a6a'], {}, { m: 'lantern', hide: 'lamp', lv: 4 })] },
  art: { n: '牆飾', at: [3, 5.3, -4.8, 6.5, 0.05], o: [O('paint', '掛畫', ['#8f6f5e', '#f7dfb8'], {}), O('photo', '我的相片', ['#8f6f5e', '#a9c6d2'], { frame: '#c99b74' }, { photo: 1 }), O('flags', '三角旗', ['#dd8a78', '#f0cb84'], {}, { m: 'flags', hide: 'art' }), O('stars', '星星吊飾', ['#f4d889', '#fff6e0'], {}, { m: 'stars', hide: 'art', lv: 3 })] },
  nook: { n: '擺飾', at: [-1.95, 1.3, -3.3, 6, 0], o: [O('none', '不放', ['#fdf5ea', '#fdf5ea'], {}), O('tank', '小魚缸', ['#bfe0e8', '#ee9a6a'], {}, { m: 'tank' }), O('xmas', '聖誕樹', ['#7fa37c', '#e0796c'], {}, { m: 'xmas' }), O('cactus', '仙人掌', ['#8fb58a', '#dd9070'], {}, { m: 'cactus' }), O('snow', '雪人', ['#fffaf2', '#dd8a78'], {}, { m: 'snow', lv: 3 })] },
};
/* 換上去的家具:用簡單的形狀拼,描線會自己畫出輪廓。編號接在房間後面(191–199 給燈以外的都循環用) */
const MODEL = (() => {
  let id = 0; const mesh = (g, c, x, y, z, o) => { const m = new THREE.Mesh(g, toon(c, { id: 226 + id++ % 26, ...o })); m.position.set(x, y, z); return m; }, G = (...k) => { const g = new THREE.Group(); k.flat(9).forEach(m => m && g.add(m)); return g; };
  const cy = (r, r2, h, c, x, y, z) => mesh(new THREE.CylinderGeometry(r, r2, h, 40), c, x, y, z), sp = (r, c, x, y, z, k = [1, 1, 1]) => { const m = mesh(new THREE.SphereGeometry(r, 32, 22), c, x, y, z); m.scale.set(...k); return m; }, la = (pts, c, x, y, z) => mesh(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 48), c, x, y, z);
  const cap = (r, c, x, y, z) => [la([[0, 0], [r * 0.55, -0.02], [r, -0.1], [r * 1.02, -0.2], [r * 0.9, -0.27], [r * 0.3, -0.24], [0, -0.24]], c, x, y, z), [0.3, 1.7, 2.9, 4.1, 5.2].map((a, i) => sp(0.1 + (i % 2) * 0.04, '#fff6ea', x + Math.cos(a) * r * 0.78, y - 0.035, z + Math.sin(a) * r * 0.78, [1, 0.35, 1]))];
  const star = (r, c, x, y, z) => { const s = new THREE.Shape(); for (let i = 0; i <= 10; i++) { const a = i * Math.PI / 5, q = i % 2 ? r * 0.5 : r; s[i ? 'lineTo' : 'moveTo'](Math.sin(a) * q, Math.cos(a) * q); } return mesh(new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 }), c, x, y, z); };
  const tent = (a, b, st) => () => { const H = 2.7, R = 1.42, op = 0.62, x = -3.2, z = -1.35, cone = mesh(new THREE.CylinderGeometry(0.1, R, H, 48, 1, true, op, 6.2832 - op * 2), a, x, H / 2 + 0.03, z), fl = [-1, 1].map(s => { const g = new THREE.BufferGeometry(), A = s * op, B = s * (op + 0.55), at = (an, t, k = 1) => { const r = lerp(R, 0.1, t) * k; return [Math.sin(an) * r, t * H, Math.cos(an) * r]; }; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([at(A, 0.33, 1.04), at(B, 0.05, 1.07), at(A * 0.6, 0.86, 1.05), at(B, 0.05, 1.07), at(B, 0.45, 1.07), at(A * 0.6, 0.86, 1.05)].flat()), 3)); g.computeVertexNormals(); return mesh(g, b, x, 0.03, z); }), po = [0.7, 2.2, 3.9, 5.5].map(t => { const m = cy(0.03, 0.03, 0.6, '#c99b74', x + Math.sin(t) * 0.09, H + 0.2, z + Math.cos(t) * 0.09); m.rotation.set(Math.cos(t) * 0.45, 0, -Math.sin(t) * 0.45); return m; }); return G(cone, fl, po, st && [0.95, 1.5, -1, -1.6].map((t, i) => { const y = [1.1, 0.6, 0.75, 1.25][i], r = lerp(R, 0.1, y / H) + 0.02, m = star(0.13, '#f4d889', x + Math.sin(t) * r, y, z + Math.cos(t) * r); m.rotation.y = t; return m; })); };
  const pr = [[-3.98, 1.86, -3.2, 0.72], [-5.25, 3.27, -4, 0.86], [-3.95, 4.87, -4, 0.86]];
  return {
    tent: tent('#fbf1e4', '#dd9070'), tentb: tent('#93a0c2', '#c3cbe0', 1),
    mush: () => G(cy(1.45, 1.5, 0.16, '#a9bf93', -4.6, 0.1, -3.7), pr.map(([x, y, z, r], i) => [cap(r, ['#e0796c', '#efb56f', '#d98f9f'][i], x, y, z), la([[0.3, 0], [0.22, y * 0.4], [0.2, y - 0.2]], '#fdf3e4', x, 0.1, z)])),
    cact: () => G(cy(1.45, 1.5, 0.16, '#e6c9a0', -4.6, 0.1, -3.7), pr.map(([x, y, z, r], i) => [cy(r, r * 0.96, 0.18, '#fdf3e4', x, y - 0.09, z), cy(0.24, 0.27, y - 0.2, '#8fb58a', x, (y - 0.2) / 2 + 0.1, z), i && [sp(0.17, '#8fb58a', x + 0.42, y * 0.55, z + 0.05, [1, 1.7, 1]), cy(0.09, 0.09, 0.36, '#8fb58a', x + 0.28, y * 0.5, z + 0.04).rotateZ(1.57)], sp(0.1, '#f3b6b4', x + 0.2, y * 0.62, z + 0.2)])),
    moon: () => { const s = new THREE.Shape(); s.absarc(0, 0, 0.85, 0.6, 5.68, false); s.absarc(0.52, 0, 0.56, 5.35, 0.93, true); const m = mesh(new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 3, curveSegments: 40 }), '#fbe7a9', 5.95, 4.3, -1.5, { nl: 1 }); m.rotation.set(0, -0.35, 0.35); return G(m, cy(0.5, 0.55, 0.1, '#c9b8a6', 6, 0.05, -1.4), cy(0.04, 0.04, 3.5, '#c9b8a6', 6, 1.8, -1.45), star(0.14, '#fff3cf', 6.15, 4.35, -1.3)); },
    lantern: () => G(cy(0.5, 0.55, 0.1, '#a87a5c', 6, 0.05, -1.4), cy(0.04, 0.04, 5.2, '#a87a5c', 6, 2.6, -1.4), [4.95, 3.7].map((y, i) => [mesh(new THREE.SphereGeometry(0.62 - i * 0.14, 36, 24), '#fdf0d2', 5.5 - i * 0.05, y, -1.1, { nl: 1 }), cy(0.2, 0.2, 0.08, '#a87a5c', 5.5 - i * 0.05, y + 0.6 - i * 0.13, -1.1), cy(0.2, 0.2, 0.08, '#a87a5c', 5.5 - i * 0.05, y - 0.6 + i * 0.13, -1.1)]), cy(0.03, 0.03, 0.6, '#a87a5c', 5.75, 5.2, -1.25).rotateZ(1.2)),
    flags: () => { const g = []; for (let i = 0; i < 9; i++) { const t = i / 8, x = 0.7 + t * 4.7, y = 6.7 - Math.sin(t * Math.PI) * 0.55, s = new THREE.Shape(); s.moveTo(-0.23, 0); s.lineTo(0.23, 0); s.lineTo(0, -0.52); g.push(mesh(new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false }), ['#dd8a78', '#f0cb84', '#a5b79e', '#7f9fae', '#c9a9b8'][i % 5], x, y, -4.86)); } return G(g); },
    stars: () => G([[1.1, 5.5, 0.26], [1.9, 4.9, 0.18], [2.7, 5.7, 0.3], [3.5, 5, 0.2], [4.2, 5.6, 0.26], [4.95, 5, 0.18]].map(([x, y, r], i) => [star(r, i % 2 ? '#fff3cf' : '#f4d889', x, y, -4.84), cy(0.012, 0.012, 7.4 - y - r, '#c9b8a6', x, (7.4 + y + r) / 2, -4.82)])),
    tank: () => G(mesh(new THREE.BoxGeometry(1.1, 0.75, 0.7), '#d9a878', -1.95, 0.4, -3.4), la([[0, 0], [0.3, 0], [0.47, 0.18], [0.5, 0.38], [0.4, 0.62], [0.36, 0.66]], '#cfe7ec', -1.95, 0.78, -3.4), la([[0.33, 0], [0.4, 0.05], [0.4, 0.07]], '#fffaf2', -1.95, 1.4, -3.4), sp(0.09, '#ee9a6a', -2.03, 1.13, -2.93, [1.5, 1, 0.35]), sp(0.055, '#ee9a6a', -1.86, 1.13, -2.92, [0.7, 1.3, 0.3]), sp(0.07, '#8fb58a', -1.68, 0.97, -2.98, [0.5, 2.2, 0.4])),
    xmas: () => G(cy(0.12, 0.14, 0.4, '#a87a5c', -1.95, 0.2, -3.35), [[0.82, 0.95, 0.75], [0.66, 0.85, 1.25], [0.48, 0.75, 1.75]].map(([r, h, y]) => mesh(new THREE.ConeGeometry(r, h, 40), '#86a983', -1.95, y, -3.35)), star(0.18, '#f4d889', -1.95, 2.28, -3.38), [[0.25, 0.58, 0.66], [-0.4, 0.62, 0.55], [-0.12, 1.08, 0.55], [0.32, 1.12, 0.43], [0.05, 1.6, 0.41], [-0.22, 1.58, 0.34]].map(([x, y, z], i) => sp(0.075, ['#e0796c', '#f0cb84', '#f3b6b4'][i % 3], -1.95 + x, y, -3.35 + z))),
    cactus: () => G(cy(0.42, 0.32, 0.55, '#dd9070', -1.95, 0.3, -3.35), cy(0.46, 0.46, 0.1, '#e8a58a', -1.95, 0.58, -3.35), sp(0.3, '#8fb58a', -1.95, 1.25, -3.35, [1, 2.4, 1]), sp(0.14, '#8fb58a', -1.5, 1.45, -3.33, [1, 1.9, 1]), sp(0.13, '#8fb58a', -2.38, 1.2, -3.33, [1, 1.7, 1]), cy(0.08, 0.08, 0.35, '#8fb58a', -1.68, 1.25, -3.33).rotateZ(1.2), cy(0.08, 0.08, 0.35, '#8fb58a', -2.22, 1.03, -3.33).rotateZ(-1.2), sp(0.11, '#f3b6b4', -1.95, 1.99, -3.33, [1.2, 0.8, 1.2])),
    snow: () => G(sp(0.55, '#fffaf2', -1.95, 0.5, -3.35), sp(0.38, '#fffaf2', -1.95, 1.22, -3.35), cy(0.27, 0.27, 0.32, '#8f6f5e', -1.95, 1.72, -3.35), cy(0.42, 0.42, 0.05, '#8f6f5e', -1.95, 1.56, -3.35), mesh(new THREE.TorusGeometry(0.3, 0.075, 14, 36), '#dd8a78', -1.95, 0.95, -3.35).rotateX(1.57), [-0.12, 0.12].map(x => sp(0.035, '#4a332a', -1.95 + x, 1.3, -3.0)), mesh(new THREE.ConeGeometry(0.05, 0.26, 16), '#ee9a6a', -1.95, 1.2, -2.86).rotateX(1.57), [0.55, 0.35].map(y => sp(0.04, '#4a332a', -1.95, y + 0.05, -2.82))),
  };
})();
export const ROOM = { night: LIT.nite, dusk: LIT.dusk, blobY: { value: 0 }, blob: { value: Array.from({ length: 9 }, () => new THREE.Vector4(0, 0, 0.2, 0)) } };
export async function loadRoom(base) {
  const r = await fetch(base + 'cat_room.bin'); if (!r.ok) throw new Error('room ' + r.status);
  const raw0 = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), dv = new DataView(raw0), n = dv.getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(raw0, 4, n))); let q = 4 + n;
  const take = (A, c) => { const o = new A(raw0.slice(q, q + c * A.BYTES_PER_ELEMENT)); q += c * A.BYTES_PER_ELEMENT; return o; }, und = a => { for (let i = 1; i < a.length; i++) a[i] += a[i - 1]; return a; }, V = h.v, mixA = (A, l, m) => { const o = new A(V * m); l.forEach((a, c) => { for (let i = 0; i < V; i++) o[i * m + c] = a[i]; }); return o; };
  const P = [0, 1, 2].map(() => und(take(Uint16Array, V))), N = [0, 1, 2].map(() => take(Int8Array, V)), m = take(Uint8Array, V), id = take(Uint8Array, V), uv = [0, 1].map(() => take(Uint16Array, V)), ix = und(take(Int32Array, h.i));
  const pal = h.m.map(k => raw(PAL[k] || '#ff00ff')), col = new Uint8Array(V * 4), MT = { floor: 1, wall: 2, art1: 3, art2: 3, art3: 3, shade: 4, sisal: 5, rug: 6, rug2: 6, rug3: 6, rug4: 6, leaf: 7, leaf2: 7 }; for (let i = 0; i < V; i++) { const c = pal[m[i]]; col[i * 4] = c.r * 255 + 0.5; col[i * 4 + 1] = c.g * 255 + 0.5; col[i * 4 + 2] = c.b * 255 + 0.5; col[i * 4 + 3] = MT[h.m[m[i]]] || 0; }
  const ge = new THREE.BufferGeometry(), at = (k, a, c, nm) => ge.setAttribute(k, new THREE.BufferAttribute(a, c, nm)); at('position', mixA(Uint16Array, P, 3), 3, true); at('nr', mixA(Int8Array, [...N, new Int8Array(V)], 4), 4, true); at('uv', mixA(Uint16Array, uv, 2), 2, true); at('col', col, 4, false); at('oid', id, 1, false); ge.setIndex(new THREE.BufferAttribute(new Uint32Array(ix.buffer), 1));
  const art = await new Promise((ok, no) => new THREE.TextureLoader().load(base + 'cat_art.webp', t => { t.flipY = false; t.anisotropy = 4; ok(t); }, undefined, no));
  const AT = { value: art }, WP = { value: 0 }, FP = { value: 0 }, WC = { value: raw('#f1d4bd') };
  const me = new THREE.Mesh(ge, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { ...LIT, ...ROOM, art: AT, wallP: WP, floorP: FP, wallC: WC },
    vertexShader: 'attribute vec4 nr, col; attribute float oid; varying vec3 vN, vW; varying vec2 vU; flat varying vec4 vC; flat varying float vI; void main(){ vU = uv; vC = vec4(col.rgb / 255., col.w); vI = oid; vN = nr.xyz; vec4 w = modelMatrix * vec4(position * 20. - 10., 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: OUT_GLSL + SHADOW_GLSL + `varying vec2 vU; flat varying vec4 vC; flat varying float vI; uniform sampler2D art; uniform vec4 blob[9]; uniform float wallP, floorP; uniform vec3 wallC; uniform float blobY, dusk; uniform vec4 wx;
      float bx(vec2 p, vec2 c, vec2 h, float r){ vec2 d = abs(p - c) - h + r; return r - length(max(d, 0.)) - min(max(d.x, d.y), 0.); }
      float ln(float x, float w){ return cr(w - abs(x)); }
      float ov(vec2 p, vec2 c, vec2 r){ return 1. - length((p - c) / r); }
      void main(){ vec3 N = normalize(vN), w = vW; if (!gl_FrontFacing) N = -N; vec3 c = vC.rgb; int t = int(vC.w + .5); float wa = n3(w * 3.) - .5, wb = n3(w * 11.) - .5, far = smoothstep(16., 7., distance(cameraPosition, w));
        if (t == 3) c = texture2D(art, vU).rgb;
        bool fl = t == 1 || t == 6 || (N.y > .9 && w.y < .08);
        if (t == 1 && floorP > 1.5) { vec2 g = w.xz / 1.1, f = fract(g) - .5; c = mix(c, wallP < -1. ? c : c * vec3(.86, .87, .86), step(.5, fract((floor(g.x) + floor(g.y)) * .5))); c = mix(c, c * .78, .7 * far * max(ln(abs(f.x) - .5 + wb * .01, .008), ln(abs(f.y) - .5 + wb * .01, .008))); } // 磁磚
        else if (t == 1) { float row = floor(w.z / .92), z = fract(w.z / .92) - .5, x = w.x / 4.4 + h3(vec3(row, 3., 1.)); c *= 1. - .035 * h3(vec3(row, floor(x), 9.)); float l = ln(abs(z) - .5 + wb * .012, .009), k = ln((fract(x) - .5) * 4.4 + wb * .02, .009); // 木地板:手畫的線,有時斷掉
          c = mix(c, c * vec3(.79, .66, .61), max(l * cr(n3(w * vec3(1.3, 1., 1.3)) - .28), k) * .75 * far); c = mix(c, c * vec3(.85, .75, .68), .5 * far * ln(sin(w.x * .8 + row * 7.) * .07 + z - .12 + wa * .1, .006) * cr(n3(vec3(w.x * .9, row, 4.)) - .62)); }
        if (t == 2 && N.y < .5) { vec2 u = abs(N.z) > .5 ? w.xy : w.zy, u0 = u; float pd = 0.; u.x += step(.5, fract(u.y / 2.4)) * .6; vec2 g = (fract(u / 1.2) - .5) * 1.2, ga = vec2(abs(g.x), g.y); float d = max(ov(g, vec2(0., -.03), vec2(.042, .034)), max(ov(ga, vec2(.047, .016), vec2(.016, .02)), ov(ga, vec2(.018, .042), vec2(.016, .021)))); if (wallP < .5) pd = cr(d); else if (wallP < 1.5) pd = cr(.2 - abs(fract(u0.x / .8) - .5) + wb * .01) * .75; // 直條
          else if (wallP < 2.5) { vec2 q = u0 / .62; q.x += .5 * step(.5, fract(q.y * .5)); q = fract(q) - .5; pd = cr(.12 - length(q) + wb * .02); } // 圓點
          else if (wallP < 3.5) { vec2 q = g; float a = atan(q.x, q.y), r = length(q); pd = cr(.075 + .03 * cos(a * 5.) - r); } // 星星
          else if (wallP < 4.5) { vec2 q = abs(fract(u0 / .9) - .5); pd = max(cr(.12 - q.x), cr(.12 - q.y)) * .55; } // 格紋
          c = mix(c, wallC, .85 * pd * far); } // 壁紙:小腳印
        if (t == 5) c = mix(c, vec3(.80, .62, .43), .8 * ln(fract(w.y * 9. + atan(N.z, N.x) * .16) - .5, .11));
        float lit = dot(N, sunD) + wa * .14; if (t != 1 && t != 3 && t != 2) c *= mix(vec3(.88, .84, .85), vec3(1.), cr(lit + .02)); if (t == 2) c *= abs(N.x) > .5 ? vec3(.965, .945, .945) : vec3(1.);
        if (t == 4) c = mix(c, vec3(1., .93, .72), nite);
        // 窗戶照進來的陽光:一塊斜斜的亮面
        { vec3 L = normalize(mix(vec3(-.55, .52, .24), vec3(-.6, .34, .2), dusk)), hp = w + L * ((-7. - w.x) / L.x); vec2 wd = vec2(hp.z, hp.y) + wb * .05; float s = cr(bx(wd, vec2(.8, 4.9), vec2(1.15, 2.65), .06)) + cr(bx(wd, vec2(3.35, 4.9), vec2(1.15, 2.65), .06)); if (hp.x < w.x && N.y > .3 && w.y < 3.) c = mix(c, min(c * 1.07 + vec3(.05, .035, .0), 1.), min(s, 1.) * (1. - nite) * (1. - wx.z) * .9); }
        // 影子:一塊平的灰粉紅
        float s = 0.; if (fl) { vec2 p = w.xz + vec2(wa, wb) * .10 - vec2(.10, .03); s = cr(max(max(max(bx(p, vec2(2.3, -3.75), vec2(3.62, 1.25), .3), bx(p, vec2(-4.7, -3.6), vec2(1.42, 1.15), .3)), max(1.27 - length(p - vec2(-3.2, -1.33)), bx(p, vec2(4.78, 1.74), vec2(.72, .6), .1))), max(max(.62 - length(p - vec2(6., -1.4)), .74 - length(p - vec2(5.98, -3.85))), max(.3 - length(p - vec2(3.32, -.7)), .3 - length(p - vec2(4.22, -.7)))))); }
        for (int i = 0; i < 9; i++) if (blob[i].w > 0. && N.y > .5 && abs(w.y - (i == 0 ? blobY : 0.)) < .25) { vec2 q = (w.xz - blob[i].xy) / blob[i].z; s = max(s, cr(1. - length(q) + wa * .22)); }
        float cs = 1. - cr(shade(w + N * .02, .01, .006) - .5); if (N.y > .3) s = max(s, cs); c *= mix(vec3(1.), vec3(.835, .745, .735), s);
        put(c, N, vI); }` })); me.frustumCulled = false; const g = new THREE.Group(); g.add(me);
  /* 佈置:換顏色、換花樣、把原本的家具藏起來改放別款 */
  const pos = i => [0, 1, 2].map(c => P[c][i] / 65535 * 20 - 10), grp = new Uint8Array(V), GN = ['', 'tree', 'lamp', 'art']; for (let i = 0; i < V; i++) { const k = h.m[m[i]], [x, y, z] = pos(i); grp[i] = (k === 'plush' || k === 'sisal') && x < -3 ? 1 : ['dark', 'brass', 'shade'].includes(k) && Math.hypot(x - 6, z + 1.4) < 0.9 ? 2 : k.startsWith('art') || (k === 'frame' || k === 'cream') && y > 4 && z < -4 && x > 0.5 ? 3 : 0; }
  const full = ge.index.array.slice(), ext = {}; let hideK = '', ph = null;
  g.decor = (d, photos) => {
    const o = {}, hide = [0, 0, 0, 0]; for (const k in DECOR) { const q = DECOR[k].o.find(v => v.id === d[k]) || DECOR[k].o[0]; Object.assign(o, q.c); if (k === 'wall') { WP.value = q.p || 0; raw(q.k, WC.value); } if (k === 'floor') FP.value = q.p || 0;
      if (q.hide) hide[GN.indexOf(q.hide)] = 1; const id = q.m || ''; if ((ext[k]?.id || '') !== id) { if (ext[k]) { g.remove(ext[k].g); ext[k].g.traverse(v => { v.geometry?.dispose(); v.material?.dispose(); }); } ext[k] = id ? { id, g: MODEL[id]() } : null; if (id) g.add(ext[k].g); } if (k === 'nook') ROOM.blob.value[6].set(-1.95, -3.35, 0.62, id ? 1 : 0); if (k === 'art') { const use = q.photo && photos && photos.length ? photos : null; if (use !== ph) { ph = use; if (AT.value !== art) { AT.value.dispose(); AT.value = art; } if (use) frames(use); } } }
    const pl = h.m.map(k => raw(o[k] || PAL[k] || '#ff00ff')), ca = ge.attributes.col; for (let i = 0; i < V; i++) { const c = pl[m[i]]; ca.array[i * 4] = c.r * 255 + 0.5; ca.array[i * 4 + 1] = c.g * 255 + 0.5; ca.array[i * 4 + 2] = c.b * 255 + 0.5; } ca.needsUpdate = true;
    const hk = hide.join(''); if (hk !== hideK) { hideK = hk; const a = ge.index.array; let n = 0; for (let i = 0; i < full.length; i += 3) if (!hide[grp[full[i]]]) { a[n++] = full[i]; a[n++] = full[i + 1]; a[n++] = full[i + 2]; } ge.setDrawRange(0, n); ge.index.needsUpdate = true; }
  };
  // 相片牆:把玩家拍的照片放進三個畫框
  const frames = async list => { const im = await Promise.all([0, 1, 2].map(i => new Promise(ok => { const a = new Image(); a.onload = () => ok(a); a.onerror = () => ok(null); a.src = list[i % list.length]; }))); if (ph !== list) return; const c = document.createElement('canvas'); c.width = 796; c.height = 376; const x = c.getContext('2d'); x.fillStyle = '#f6e6d2'; x.fillRect(0, 0, 796, 376); [[0, 256, 376], [256, 300, 196], [556, 240, 340]].forEach(([X, w, H], i) => { const a = im[i]; if (!a) return; const k = Math.max(w / a.width, H / a.height), sw = w / k, sh = H / k; x.drawImage(a, (a.width - sw) / 2, (a.height - sh) / 2, sw, sh, X, 0, w, H); }); const t = new THREE.CanvasTexture(c); t.flipY = false; t.anisotropy = 4; AT.value = t; };
  return g;
}

/* ---------- 描線:看旁邊的點是不是不同的東西、有沒有前後落差或折角,是就上墨 ---------- */
export function makeInk() {
  const rt = new THREE.WebGLRenderTarget(4, 4, { count: 2, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); rt.textures[1].type = THREE.HalfFloatType; rt.textures[1].minFilter = rt.textures[1].magFilter = THREE.NearestFilter; rt.textures.forEach(t => { t.generateMipmaps = false; });
  const S = 256, d = new Uint8Array(S * S * 4), h = (x, y, k) => { let v = Math.imul(x * 374761 + y * 668265 + k * 91227, 1274126177); v = Math.imul(v ^ (v >>> 13), 1103515245); return ((v ^ (v >>> 16)) >>> 0) / 4294967296; }, vn = (x, y, p, k) => { x = x / S * p; y = y / S * p; const X = Math.floor(x), Y = Math.floor(y), f = t => t * t * (3 - 2 * t), a = f(x - X), b = f(y - Y), g = (i, j) => h((X + i) % p, (Y + j) % p, k); return lerp(lerp(g(0, 0), g(1, 0), a), lerp(g(0, 1), g(1, 1), a), b); };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const o = (y * S + x) * 4; d[o] = 255 * (0.45 * h(x, y, 1) + 0.35 * vn(x, y, 128, 2) + 0.2 * vn(x, y, 48, 3)); d[o + 1] = 255 * (0.7 * vn(x, y, 7, 4) + 0.3 * vn(x, y, 17, 5)); d[o + 2] = 255 * (0.7 * vn(x, y, 7, 6) + 0.3 * vn(x, y, 17, 7)); d[o + 3] = 255 * (0.65 * vn(x, y, 9, 8) + 0.35 * vn(x, y, 23, 9)); }
  const nt = new THREE.DataTexture(d, S, S); nt.wrapS = nt.wrapT = THREE.RepeatWrapping; nt.minFilter = nt.magFilter = THREE.LinearFilter; nt.needsUpdate = true;
  const u = { ...LIT, tC: { value: rt.textures[0] }, tG: { value: rt.textures[1] }, tN: { value: nt }, px: { value: 1 }, anc: { value: new THREE.Vector2() }, res: { value: new THREE.Vector2(1, 1) }, wide: { value: 1 }, cI: { value: new THREE.Matrix4() }, cP: { value: new THREE.Vector3() } };
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, toneMapped: false, uniforms: u, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `precision highp float; out vec4 o; uniform sampler2D tC, tN; uniform highp sampler2D tG; uniform float px, nite, dusk, wide, time, sea; uniform vec2 anc, res; uniform vec4 wx; uniform mat4 cI; uniform vec3 cP;
      float hh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float bl(vec2 p, vec2 c, float r){ return r - length(p - c); }
      vec2 pl(vec3 d, float X){ return cP.zy + d.zy * ((X - cP.x) / d.x); } // 視線打到窗外 X 這一面的哪裡
      float puffs(vec2 p){ float a = max(max(bl(p, vec2(0.), 1.5), bl(p, vec2(1.7, -.25), 1.15)), max(bl(p, vec2(-1.6, -.35), 1.), bl(p, vec2(.7, .75), 1.05))); return min(a, p.y + .75); }
      float rainL(vec2 p, float w, float v, float dens){ p.x += p.y * .13; float k = floor(p.x / w), h = hh(vec2(k, 3.)); p.y += time * v + h * 17.; float j = floor(p.y / 1.5), r = hh(vec2(k, j)); return step(r, dens) * smoothstep(.10, .04, abs(fract(p.x / w) - .3 - r * .4)) * smoothstep(0., .06, fract(p.y / 1.5)) * smoothstep(.38, .30, fract(p.y / 1.5)); }
      vec2 flake(vec2 p, float w, float v, float dens, float sz){ p.y += time * v; vec2 g = floor(p / w); float r = hh(g), q = hh(g + 9.); vec2 f = fract(p / w) - .5 - vec2(sin(time * (.7 + r) + r * 40.) * .22, (q - .5) * .4); float a = time * (r - .5) * 3. + r * 6.; f = mat2(cos(a), -sin(a), sin(a), cos(a)) * f; return vec2(step(r, dens) * smoothstep(sz, sz * .7, length(f * vec2(1., sea == 3. ? 1. : 1.9))), q); }
      vec3 view(vec2 uv){ // 窗外:天空、雲、遠山、樹、雨雪花瓣
        vec3 s = mix(mix(vec3(.80, .90, .93), vec3(.99, .80, .66), dusk), vec3(.27, .31, .45), nite); vec4 hp = cI * vec4(uv * 2. - 1., 1., 1.); vec3 d = normalize(hp.xyz / hp.w - cP); float day = 1. - nite, cd = wx.z; s = mix(s, mix(vec3(.70, .74, .78), vec3(.22, .24, .33), nite), cd * .85); if (d.x > -.03) return s;
        vec2 p = pl(d, -30.); vec3 cw = mix(mix(vec3(.97, .965, .95), vec3(1., .90, .82), dusk), vec3(.36, .40, .54), nite); cw = mix(cw, mix(vec3(.80, .82, .85), vec3(.30, .32, .42), nite), cd); float t = time * .12;
        for (int i = 0; i < 5; i++) { float f = float(i), x = mod(f * 7.3 + t * (1. + .3 * f), 36.) - 14.; vec2 q = (p - vec2(x, 11. + 3.4 * sin(f * 2.4))) / (1.1 + .35 * sin(f * 5.)); float e = puffs(q + .06 * sin(q.yx * 6. + f)); if (cd < .5 && i > 2) break; s = mix(s, cw * (1. - .07 * step(q.y, -.25)), smoothstep(0., .08, e)); }
        vec3 lt = mix(vec3(1.), vec3(.44, .48, .66), nite) * mix(vec3(1.), vec3(1., .88, .78), dusk) * mix(1., .84, cd);
        p = pl(d, -22.); float hy = 5.1 + sin(p.x * .34 + 1.) * .8 + sin(p.x * .9) * .25 + sin(p.x * 3.1) * .05; vec3 hc = sea < .5 ? vec3(.74, .84, .70) : sea < 1.5 ? vec3(.60, .77, .62) : sea < 2.5 ? vec3(.87, .76, .55) : vec3(.88, .91, .93); s = mix(s, hc * lt, smoothstep(0., .06, hy - p.y)); s = mix(s, s * .72, smoothstep(.05, .02, abs(hy - p.y)) * .5);
        vec3 a = sea < .5 ? vec3(.97, .77, .80) : sea < 1.5 ? vec3(.49, .70, .48) : sea < 2.5 ? vec3(.92, .63, .37) : vec3(.95, .97, .98), b = a * (sea == 3. ? vec3(.86, .89, .94) : vec3(.88, .84, .84));
        for (int k = 0; k < 2; k++) { float f = float(k); p = pl(d, -11. - f * 3.) - vec2(f < .5 ? 1.25 : 4.9, 4.55 + f * .5); p += .05 * vec2(sin(p.y * 7. + f * 3.) + .5 * sin(p.y * 15.), sin(p.x * 8. + 1.) + .5 * sin(p.x * 17. + f)); p.x += sin(time * .8 + f * 2. + p.y) * .025 * (1. + cd); float tr = min(.13 + .04 * abs(p.y + 1.) - abs(p.x + .05 * p.y), .4 - p.y); s = mix(s, vec3(.60, .46, .38) * lt, smoothstep(0., .03, tr));
          float cr = max(max(max(bl(p, vec2(0., .75), .85), bl(p, vec2(-.78, .3), .62)), max(bl(p, vec2(.8, .35), .66), bl(p, vec2(.38, 1.25), .6))), bl(p, vec2(-.42, 1.15), .58)); vec2 q = p + vec2(-.16, .2); float sh = max(max(bl(q, vec2(0., .75), .72), bl(q, vec2(-.78, .3), .45)), max(bl(q, vec2(.8, .35), .5), bl(q, vec2(.38, 1.25), .45))); s = mix(s, mix(a, b, smoothstep(.0, .05, sh)) * lt, smoothstep(0., .035, cr)); s = mix(s, vec3(.42, .30, .26) * lt, smoothstep(.026, .012, abs(cr - .02)) * .6); }
        if (wx.x > .02) { float r = max(rainL(pl(d, -9.), .17, 9., .55 * wx.x), .7 * rainL(pl(d, -13.), .21, 11., .7 * wx.x)); s = mix(s, mix(vec3(.95, .97, .99), vec3(.62, .68, .82), nite), r * .75); p = pl(d, -7.); vec2 g = floor(p / .34); float h = hh(g); vec2 f = fract(p / .34) - .5 - vec2(h - .5, hh(g + 3.) - .5) * .5; f.y *= .75; float dr = step(h, .3 * wx.x) * smoothstep(.085, .06, length(f)); s = mix(s, mix(vec3(.93, .96, .98), vec3(.55, .61, .76), nite), dr * .85); }
        if (wx.y > .02) { float r = max(max(flake(pl(d, -8.), .42, .55, .7 * wx.y, .13).x, flake(pl(d, -10.), .4, .7, .7 * wx.y, .12).x), flake(pl(d, -14.), .42, .8, .8 * wx.y, .11).x); s = mix(s, mix(vec3(1.), vec3(.78, .82, .93), nite), r); }
        else if (wx.x < .3 && (sea < .5 || sea == 2.)) { vec2 r = flake(pl(d, -8.5), .95, .42, .5, .075); s = mix(s, mix(a, sea == 2. ? vec3(.82, .42, .30) : vec3(.99, .87, .88), r.y) * lt, r.x); }
        return s; }
      bool cat(float i){ return i > 199.5 && i < 254.; }
      vec3 nz(vec2 n){ return vec3(n, sqrt(max(1. - dot(n, n), 0.))); }
      void main(){ vec2 f = gl_FragCoord.xy, a = (f - anc) / px; vec4 nA = texture(tN, a / 420.), nR = texture(tN, f / px / 420.);
        vec2 ft = f + (nA.yz - .5) * 5. * px; vec4 g = texture(tG, ft / res), gs = g; // 整張圖輕輕扭一下,線才像手畫的
        float R1 = px * mix(.70, 1.30, nA.w) * wide, R2 = px * mix(.45, .95, nR.w) * wide, eC = 0., iC = 0., iD = 0., eR = 0., ink = g.z > 254. ? 6. : 0.; vec3 n0 = nz(g.xy);
        for (int i = 0; i < 6; i++) { float an = float(i) * .5236 + .13; vec2 dv = vec2(cos(an), sin(an)); vec4 p = texture(tG, (ft + dv * R1) / res), q = texture(tG, (ft - dv * R1) / res);
          ink += step(254., p.z) + step(254., q.z); bool cp = cat(p.z), cq = cat(q.z), cg = cat(g.z);
          if (p.z < 254. && abs(p.z - g.z) > .5 && (cp || cg)) eC += 1.; if (q.z < 254. && abs(q.z - g.z) > .5 && (cq || cg)) eC += 1.;
          if (cg && p.z == g.z && q.z == g.z) { if (abs(p.w + q.w - 2. * g.w) > g.w * .022) iD += 2.; else if (dot(nz(p.xy), nz(q.xy)) < .1) iC += 2.; }
          if (!cg) { p = texture(tG, (ft + dv * R2) / res); q = texture(tG, (ft - dv * R2) / res); if (p.z < 199. && q.z < 199.) { if (abs(p.z - g.z) > .5) eR += 1.; if (abs(q.z - g.z) > .5) eR += 1.; if (p.z == g.z && q.z == g.z && (abs(p.w + q.w - 2. * g.w) > g.w * .03 || dot(nz(p.xy), nz(q.xy)) < .55)) eR += 2.; } } }
        if (iC + iD > 0.) { float far = 0.; for (int i = 0; i < 4; i++) { float an = float(i) * .7854; vec2 dv = vec2(cos(an), sin(an)) * px * 5.; vec4 p = texture(tG, (ft + dv) / res), q = texture(tG, (ft - dv) / res); if (abs(p.w - q.w) > g.w * .03 || dot(nz(p.xy), nz(q.xy)) < .5 || p.z != q.z) far += 1.; } if (far < 1.) iC = iD = 0.; } // 皮膚摺起來的小破點不描
        vec4 cl = texture(tC, ft / res); float lit = cl.a; vec3 c = cl.rgb;
        float br = smoothstep(.70, .66, nA.w), bi = smoothstep(.60, .55, nA.y), brR = smoothstep(.74, .68, nR.w); // 墨水偶爾斷開
        float lC = max(max(smoothstep(.5, 3.2, eC) * br, max(smoothstep(1.5, 4.2, iC) * bi, smoothstep(2.2, 5., iC + iD) * max(br, bi) * step(1., iD))), smoothstep(.5, 3.5, ink)), lR = smoothstep(.5, 3.4, eR) * brR, dz = clamp((1. / max(g.w, .01) - 3.) / 9., 0., 1.);
        vec3 T = mix(mix(vec3(1.), vec3(1., .90, .80), dusk), vec3(.64, .67, .86), nite); T = mix(T, T * vec3(.88, .905, .94), wx.z * (1. - nite)); T = mix(T, vec3(1.06, .93, .76), lit * nite);
        c = g.z < .5 ? view(ft / res) : c * T; c = mix(c, vec3(.93, .94, 1.), wx.w * (g.z < .5 ? .8 : .28)); float gr = texture(tN, f / px / 200.).x - .5, lum = dot(c, vec3(.3, .6, .1)); c += gr * mix(.13, .075, smoothstep(.3, .9, lum)); // 紙和顏料的顆粒
        c = mix(c, vec3(.42, .30, .26) * mix(vec3(1.), T, .7), lR * mix(.95, .5, dz)); c = mix(c, vec3(.285, .195, .16), lC); o = vec4(c, 1.); }` });
  const sc = new THREE.Scene(), cam = new THREE.Camera(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false; sc.add(q);
  return { u, rt, size(w, h, px) { rt.setSize(w, h); u.res.value.set(w, h); u.px.value = px; }, render(R, scene, camera, over) { u.cI.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse); u.cP.value.setFromMatrixPosition(camera.matrixWorld); R.setRenderTarget(rt); R.setClearColor(0, 0); R.clear(); R.render(scene, camera); R.setRenderTarget(null); R.render(sc, cam); const ac = R.autoClear; R.autoClear = false; R.render(over, camera); R.autoClear = ac; }, dispose() { rt.dispose(); nt.dispose(); m.dispose(); q.geometry.dispose(); } };
}

/* ---------- 影子:從太陽的方向把貓(和玩具)畫成深度圖 ---------- */
export function makeShadow(size = 1024) {
  const rt = new THREE.WebGLRenderTarget(size, size, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), cam = new THREE.OrthographicCamera(-1.7, 1.7, 1.7, -1.7, 0.1, 9); LIT.shM.value = rt.texture;
  const pk = `vec4 pk(float z){ vec4 e = fract(vec4(1., 255., 65025., 16581375.) * z); return e - e.yzww * vec4(1./255., 1./255., 1./255., 0.); }`;
  const mk = v => new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: v, fragmentShader: pk + 'void main(){ gl_FragColor = pk(gl_FragCoord.z); }' });
  const skinM = [0, 1].map(() => mk(`${SKIN_GLSL} uniform vec3 fluff; void main(){ vec3 P0 = position * ${SPAN.toFixed(1)} + vec3(${LO.toFixed(1)}, ${LOY.toFixed(1)}, ${LO.toFixed(1)}); { float hd = smoothstep(.52, .60, P0.y) * smoothstep(.36, .5, P0.z), tl = smoothstep(-.47, -.6, P0.z), k = fluff.x * smoothstep(.1, .3, P0.y) * (1. - hd) * (1. - tl); k += fluff.y * .016 * sin(P0.x * 71. + P0.y * 43.) * sin(P0.z * 57. - P0.y * 31.) * (1. - hd) * smoothstep(.08, .25, P0.y); k *= 1. - smoothstep(-.17, -.03, dot(P0 - vec3(0., .65, .43), vec3(0., .813, .582))); P0 += normal * (k + (fluff.z - 1.) * .05 * tl); } gl_Position = projectionMatrix * viewMatrix * boneMat() * vec4(P0, 1.); }`));
  const plain = mk('void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }');
  const sc = new THREE.Scene(); sc.matrixAutoUpdate = false; const white = new THREE.Color(1, 1, 1), old = new THREE.Color();
  return { rt, cam, render(R, cats, center, extra = []) {
    cam.position.copy(center).addScaledVector(LIT.sunD.value, 4.5); cam.lookAt(center); cam.updateMatrixWorld(); LIT.shP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    R.getClearColor(old); const oa = R.getClearAlpha(); R.setRenderTarget(rt); R.setClearColor(white, 1); R.clear(); const ac = R.autoClear; R.autoClear = false;
    const one = (m, mat) => { const p = m.parent, o = m.material, au = m.matrixAutoUpdate; m.material = mat; const kids = m.children; m.children = []; sc.children[0] = m; sc.children.length = 1; m.matrixWorldAutoUpdate = false; R.render(sc, cam); m.matrixWorldAutoUpdate = true; m.children = kids; m.material = o; m.parent = p; sc.children.length = 0; };
    cats.forEach((c, i) => { skinM[i].uniforms = c.U; one(c.skin, skinM[i]); }); extra.forEach(m => m.visible && one(m, plain)); R.autoClear = ac; R.setRenderTarget(null); R.setClearColor(old, oa); } };
}
