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
export const LIT = { sunD: { value: V3(-0.55, 0.72, 0.42).normalize() }, shM: { value: null }, shP: { value: new THREE.Matrix4() }, shK: { value: 1 }, time: { value: 0 }, nite: { value: 0 }, dusk: { value: 0 } };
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
  { id: 'ragdoll', n: '布偶貓', sw: ['#f6f1e4', '#b39f90'] },
  { id: 'orange', n: '橘貓', sw: ['#eaa761', '#fefaf1'] },
  { id: 'tabby', n: '虎斑貓', sw: ['#b2aba3', '#7f766f'] },
  { id: 'calico', n: '三花貓', sw: ['#fefaf1', '#eaa761', '#a29787'] },
  { id: 'blue', n: '藍貓', sw: ['#a8b0b9', '#8b94a0'] },
  { id: 'black', n: '黑貓', sw: ['#6e625e', '#5a4f4b'] },
  { id: 'tuxedo', n: '賓士貓', sw: ['#6a5e5a', '#fefaf1'] },
  { id: 'white', n: '白貓', sw: ['#fefaf1', '#f4c4b6'] },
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
    if (coat == 0) { c = vec3(.965, .945, .895); vec3 k = vec3(.70, .625, .565); c = wc(c, k, ov(p.xy, vec2(0., .79), vec2(.165, .15)) * step(.6, p.z) * hd - step(p.z, .6) + w * 1.4); c = mix(c, k, max(max(ear, tail), paw)); }
    else if (coat == 1 || coat == 2 || coat == 6) { c = coat == 1 ? OR : coat == 2 ? vec3(.70, .672, .64) : vec3(.415, .37, .355); vec3 k = coat == 1 ? vec3(.835, .525, .27) : coat == 2 ? vec3(.50, .465, .435) : c * .9; float sp = coat == 2 ? cr(n3(p * vec3(10., 10., 14.)) - .55 - smoothstep(.5, .3, p.y) * .3) * (1. - hd) * (1. - tail) : str;
      c = mix(c, k, max(max(sp * (coat == 6 ? 0. : 1.), mk), max(tail * ts, tip) * (coat == 6 ? 0. : 1.))); c = mix(c, WH, white); if (coat == 6) c = mix(c, WH, tip); }
    else if (coat == 3) { c = WH; vec3 h = p.x < 0. ? OR : GR; c = wc(c, h, cap * hd - (1. - hd)); c = mix(c, h * vec3(.92, .84, .80), mk);
      if (hd < .5) { vec3 q = p + vec3(wa, wb, -wa) * .06; c = wc(c, OR, max(o3(q, vec3(-.25, .64, .20), .17), max(o3(q, vec3(-.27, .43, -.34), .18), o3(q, vec3(.27, .62, .20), .13)))); c = wc(c, GR, max(o3(q, vec3(-.33, .54, .0), .165), o3(q, vec3(.33, .43, -.10), .17))); c = wc(c, OR, max(o3(q, vec3(-.06, .77, -.10), .16), o3(q, vec3(.02, .58, -.55), .17))); c = wc(c, GR, max(o3(q, vec3(.14, .74, -.27), .17), o3(q, vec3(-.12, .78, .16), .08))); }
      c = mix(c, mix(OR, GR, max(ts, tip)), tail); c = mix(c, WH, paw * step(-.42, p.z)); }
    else if (coat == 4) { c = vec3(.66, .69, .725); c = mix(c, c * .88, max(mk, tail * ts * .7)); c = mix(c, vec3(.80, .82, .84), mz); }
    else if (coat == 5) { c = vec3(.43, .385, .37); c = mix(c, c * .88, mk); }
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
      if (id < 254.) c *= mix(vec3(.88, .83, .85), vec3(1.), cr(dot(N, sunD) + .15)); put(c, N, id); }` });
}

/* ---------- 貓 ---------- */
export function makeCat(D, coat) {
  const root = new THREE.Group(), nodes = {}, { h } = D;
  h.bones.forEach(([n, p, t]) => { const b = new THREE.Bone(); b.name = n; b.position.fromArray(t); nodes[n] = b; b.userData.p = p; });
  h.bones.forEach(([n, p]) => (p ? nodes[p] : root).add(nodes[n]));
  const blinkA = new THREE.Object3D(); blinkA.name = 'blinkA'; root.add(blinkA);
  const inv = h.joints.map((_, i) => new THREE.Matrix4().fromArray(D.ibm, i * 16)), jb = h.joints.map(n => nodes[n]), BN = inv.map(() => new THREE.Matrix4());
  const U = { ...LIT, BN: { value: BN }, blink: { value: 0 }, face: { value: new THREE.Vector2() }, faceT: { value: D.face }, gaze: { value: V3(0, 0, 1) }, touch: { value: new THREE.Vector4(0, -9, 0, 0) }, touchV: { value: V3() }, touchR: { value: 0.2 }, coat: { value: 0 }, puff: { value: 0 }, floorY: { value: 0.004 } };
  const attr = (a, n, norm) => new THREE.BufferAttribute(a, n, norm), VS = `uniform float floorY; ${SKIN_GLSL} varying vec3 vN, vW;`; // 骨頭矩陣已經是世界座標

  // 身體:平塗花色、一層淡淡的影子、畫上去的臉
  const sg = new THREE.BufferGeometry(), s = D.skin; sg.setAttribute('position', attr(s.p, 3, true)); sg.setAttribute('normal', attr(s.n, 3, true)); sg.setAttribute('skinIndex', attr(s.j, 4)); sg.setAttribute('skinWeight', attr(s.w, 4, true)); sg.setIndex(attr(s.i, 1));
  const skin = new THREE.Mesh(sg, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: U,
    vertexShader: VS + `uniform vec4 touch; uniform float touchR, puff; varying vec3 vP, vB; void main(){ vec3 P0 = position * ${SPAN.toFixed(1)} + vec3(${LO.toFixed(1)}, ${LOY.toFixed(1)}, ${LO.toFixed(1)}); vP = P0; vB = normal; P0 += normal * puff * (smoothstep(.28, .46, P0.y) * (1. - smoothstep(.58, .68, P0.y)) * smoothstep(-.2, .05, P0.z) + 1.1 * smoothstep(.22, .4, P0.y) * smoothstep(-.52, -.4, P0.z) * (1. - smoothstep(-.2, .05, P0.z))) * (1. - smoothstep(-.15, -.02, dot(P0 - vec3(0., .65, .43), vec3(0., .813, .582)))); /* 坐著時上半身會被拉瘦,補回來 */ mat4 mw = boneMat(); vec4 w = mw * vec4(P0, 1.); vN = normalize(mat3(mw) * normal); float k = exp(-dot(w.xyz - touch.xyz, w.xyz - touch.xyz) / (touchR * touchR)) * touch.w; w.xyz -= vN * k * .03; w.y = max(w.y, floorY); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`, // 手摸的地方會微微陷下去
    fragmentShader: OUT_GLSL + COAT_GLSL + `varying vec3 vP, vB; uniform vec2 face; uniform vec3 gaze; uniform sampler2D faceT;
      vec4 part(vec2 uv, float k, vec2 dx, vec2 dy){ if (uv.x < .004 || uv.x > .996 || uv.y < .004 || uv.y > .996) return vec4(0.); vec2 o = vec2(mod(k, 3.), floor(k / 3. + .01)); return textureGrad(faceT, (uv + o) / 3., dx, dy); }
      void main(){ vec3 p = vP, b = normalize(vB), N = normalize(vN); if (!gl_FrontFacing) N = -N; vec3 c = fur(p, b); float ax = abs(p.x);
        float g = dot(N, sunD) + (n3(p * 7.) - .5) * .2 + .45 * smoothstep(.6, .72, p.z) * smoothstep(.60, .66, p.y); c *= mix(vec3(.885, .83, .825), vec3(1.), cr(g + .16)); // 影子只有一階,帶點粉紅
        { vec2 f = p.z > .1 ? vec2(.122, .035) : vec2(.165, .032); float t = cr(.0045 - abs(abs(ax - f.x) - .024)) * cr(.062 - p.y + n3(p * 30.) * .012) * cr(p.y - .012) * step(.35, b.z) * step(p.z > .1 ? .48 : -.08, p.z); c = mix(c, vec3(.29, .20, .165), t * .85); } // 腳趾
        if (p.z > .5 && b.z > 0. && p.y > .57) { bool dk = coat == 5 || coat == 6; c = mix(c, vec3(.965, .66, .625), (dk ? .35 : .55) * smoothstep(0., .35, ov(vec2(ax, p.y), vec2(.176, .742), vec2(.052, .036)) + (n3(p * 30.) - .5) * .12)); // 腮紅
          // 五官:從表情圖取一格;眼睛和嘴可以來自不同格,眼睛跟著看的方向移一點
          vec2 uv = vec2(p.x / .508 + .5, .5208 - (p.y - .763) / .406), dx = dFdx(uv) / 3., dy = dFdy(uv) / 3., px = vec2((uv.x - .5) * 320., uv.y * 256.); bool m = px.y > 115. && abs(px.x) < 42. + (px.y - 115.) || px.y > 142.;
          float k = m ? face.y : face.x; vec2 q = m ? uv : uv - vec2(gaze.x * .030, -gaze.y * .026); vec4 t = part(q, k, dx, dy); if (dk || coat == 0 && !m) { float r = part(q, k, dx + vec2(.016, 0.), dy + vec2(0., .016)).a; c = mix(c, vec3(.965, .925, .875), smoothstep(.10, .20, r) * (coat == 0 ? 0. : 1.)); } c = mix(c, t.rgb, t.a); }
        put(c, N, 200.); }` })); skin.frustumCulled = false; root.add(skin);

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
    fragmentShader: OUT_GLSL + 'uniform vec3 collarC; void main(){ put(collarC, normalize(vN), 202.); }' })); band.frustumCulled = false; band.visible = false; root.add(band);
  const bot = Math.floor(RN * 0.75), bO = CY.clone().negate();
  const bellAt = v => { const e = ring[bot], P0 = CC.clone().addScaledVector(bO, e.r + 0.026).addScaledVector(CNm, -0.034), t = V3(); v.set(0, 0, 0); let sw = 0; for (let c = 0; c < 4; c++) { const w = e.w[c]; if (w) { v.addScaledVector(t.copy(P0).applyMatrix4(BN[e.j[c]]), w); sw += w; } } return v.divideScalar(sw || 1); };

  // 長大:0 是小貓(頭大、身體短、腳短),1 是成貓;要在動作更新之後呼叫
  let age = 1; const kid = (n, k) => nodes[n].scale.multiplyScalar(lerp(k, 1, age));
  const setAge = a => { age = a; const k = lerp(0.56, 1, a); root.scale.set(k, k * lerp(0.88, 1, a), k); };
  const pose = () => { if (age < 1) { kid('head_skin', 1.16); nodes.head_skin.scale.y /= lerp(0.93, 1, age); ['earL', 'earR'].forEach(n => { kid(n + '_skin', 1.2); nodes[n].position.multiplyScalar(lerp(1.2, 1, age)); }); ['spine1', 'spine2', 'chest'].forEach(n => { nodes[n].position.z *= lerp(0.84, 1, age); }); for (let i = 2; i < 7; i++) nodes['tail' + i].position.multiplyScalar(lerp(0.74, 1, age)); }
    root.updateMatrixWorld(); jb.forEach((b, i) => BN[i].multiplyMatrices(b.matrixWorld, inv[i])); };

  // 鬍鬚:每邊三根短短的墨線(編號 255 = 墨水,描線時直接當成線)
  const wp = [], wq = [], wi = [], HB = V3(0, 0.735, 0.5); [-1, 1].forEach(sd => [[0.753, 0.774], [0.726, 0.71], [0.697, 0.652]].forEach(([y, y1]) => { const a = V3(sd * 0.225, y, 0.70), b = V3(sd * 0.40, y1, 0.665), n = 6; for (let i = 0; i <= n; i++) { const t = i / n, q = a.clone().lerp(b, t); q.y += Math.sin(t * Math.PI) * 0.007; q.z += Math.sin(t * Math.PI) * 0.02; const r = 0.0010 * (1 - t * 0.5), o = wp.length / 3; [[1, 0], [-0.5, 0.87], [-0.5, -0.87]].forEach(([y1, z1]) => { wp.push(q.x, q.y + y1 * r, q.z + z1 * r); wq.push(0, y1, z1); }); if (i < n) for (let k = 0; k < 3; k++) { const k1 = (k + 1) % 3; wi.push(o + k, o + k1, o + 3 + k, o + k1, o + 3 + k1, o + 3 + k); } } }));
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', attr(new Float32Array(wp), 3)); wg.setAttribute('normal', attr(new Float32Array(wq), 3)); wg.setIndex(wi); const wh = new THREE.Mesh(wg, toon('#4a332a', { id: 255 })); wh.frustumCulled = false; wh.position.copy(HB).negate(); nodes.head_skin.add(wh);
  const setCoat = id => { U.coat.value = Math.max(0, COATS.findIndex(c => c.id === id)); }; setCoat(coat);

  // 動作
  const mixer = new THREE.AnimationMixer(root), act = {}; for (const k in D.clips) { act[k] = mixer.clipAction(D.clips[k]); act[k].setEffectiveWeight(0); act[k].play(); }
  // 每格呼叫一次:先把上一格程式改過的骨頭還原(固定不動的軌道 three 不會重寫),再更新動作;之後可以再轉頭、甩尾巴,最後呼叫 pose()
  const all = Object.values(nodes), keep = all.map(n => [n.position.clone(), n.quaternion.clone(), n.scale.clone()]);
  const animate = dt => { all.forEach((n, i) => { n.position.copy(keep[i][0]); n.quaternion.copy(keep[i][1]); n.scale.copy(keep[i][2]); }); mixer.update(dt); all.forEach((n, i) => { keep[i][0].copy(n.position); keep[i][1].copy(n.quaternion); keep[i][2].copy(n.scale); }); U.blink.value = blinkA.position.x; };
  const dispose = () => root.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
  return { root, nodes, band, collarC, bellAt, pose, animate, dispose, joints: h.joints, BN, skin, setAge, U, mixer, act, setCoat };
}

/* ---------- 房間:形狀和材質編號來自 tools/cat_room.py,顏色在這裡 ---------- */
const PAL = { floor: '#efd2b2', wall: '#f9e8d4', wain: '#fdf5ea', ceil: '#fdf3e6', rug: '#f6e2d0', rug2: '#d9a99c', rug3: '#b9c4ae', rug4: '#fbf1e4', sofa: '#b7c4b0', pil1: '#f7dfb8', pil2: '#e9a68a', throw: '#fcf3e8', pipe: '#a2b19b', wood: '#d9a878', dark: '#9a7660', sisal: '#eacba0', plush: '#f8e9da', leaf: '#8fae86', leaf2: '#abc08c', pot: '#dd9070', pot2: '#fbf1e6', soil: '#8a6a5a', curt: '#fbeee0', frame: '#8f6f5e', art1: '#ffffff', art2: '#ffffff', art3: '#ffffff', cream: '#fffaf2', shade: '#fbdca0', brass: '#d8b071', bed: '#a9bac9', bedin: '#fbf1e6', k1: '#dd8a78', k2: '#7f9fae', k3: '#f0cb84', k4: '#a5b79e', k5: '#c9a9b8' };
export const ROOM = { night: LIT.nite, dusk: LIT.dusk, blobY: { value: 0 }, blob: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0.2, 0)) } };
export async function loadRoom(base) {
  const r = await fetch(base + 'cat_room.bin'); if (!r.ok) throw new Error('room ' + r.status);
  const raw0 = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), dv = new DataView(raw0), n = dv.getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(raw0, 4, n))); let q = 4 + n;
  const take = (A, c) => { const o = new A(raw0.slice(q, q + c * A.BYTES_PER_ELEMENT)); q += c * A.BYTES_PER_ELEMENT; return o; }, und = a => { for (let i = 1; i < a.length; i++) a[i] += a[i - 1]; return a; }, V = h.v, mixA = (A, l, m) => { const o = new A(V * m); l.forEach((a, c) => { for (let i = 0; i < V; i++) o[i * m + c] = a[i]; }); return o; };
  const P = [0, 1, 2].map(() => und(take(Uint16Array, V))), N = [0, 1, 2].map(() => take(Int8Array, V)), m = take(Uint8Array, V), id = take(Uint8Array, V), uv = [0, 1].map(() => take(Uint16Array, V)), ix = und(take(Int32Array, h.i));
  const pal = h.m.map(k => raw(PAL[k] || '#ff00ff')), col = new Uint8Array(V * 4), MT = { floor: 1, wall: 2, art1: 3, art2: 3, art3: 3, shade: 4, sisal: 5, rug: 6, rug2: 6, rug3: 6, rug4: 6, leaf: 7, leaf2: 7 }; for (let i = 0; i < V; i++) { const c = pal[m[i]]; col[i * 4] = c.r * 255 + 0.5; col[i * 4 + 1] = c.g * 255 + 0.5; col[i * 4 + 2] = c.b * 255 + 0.5; col[i * 4 + 3] = MT[h.m[m[i]]] || 0; }
  const ge = new THREE.BufferGeometry(), at = (k, a, c, nm) => ge.setAttribute(k, new THREE.BufferAttribute(a, c, nm)); at('position', mixA(Uint16Array, P, 3), 3, true); at('nr', mixA(Int8Array, [...N, new Int8Array(V)], 4), 4, true); at('uv', mixA(Uint16Array, uv, 2), 2, true); at('col', col, 4, false); at('oid', id, 1, false); ge.setIndex(new THREE.BufferAttribute(new Uint32Array(ix.buffer), 1));
  const art = await new Promise((ok, no) => new THREE.TextureLoader().load(base + 'cat_art.webp', t => { t.flipY = false; t.anisotropy = 4; ok(t); }, undefined, no));
  const me = new THREE.Mesh(ge, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { ...LIT, ...ROOM, art: { value: art } },
    vertexShader: 'attribute vec4 nr, col; attribute float oid; varying vec3 vN, vW; varying vec2 vU; flat varying vec4 vC; flat varying float vI; void main(){ vU = uv; vC = vec4(col.rgb / 255., col.w); vI = oid; vN = nr.xyz; vec4 w = modelMatrix * vec4(position * 20. - 10., 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: OUT_GLSL + SHADOW_GLSL + `varying vec2 vU; flat varying vec4 vC; flat varying float vI; uniform sampler2D art; uniform vec4 blob[6]; uniform float blobY, dusk;
      float bx(vec2 p, vec2 c, vec2 h, float r){ vec2 d = abs(p - c) - h + r; return r - length(max(d, 0.)) - min(max(d.x, d.y), 0.); }
      float ln(float x, float w){ return cr(w - abs(x)); }
      float ov(vec2 p, vec2 c, vec2 r){ return 1. - length((p - c) / r); }
      void main(){ vec3 N = normalize(vN), w = vW; if (!gl_FrontFacing) N = -N; vec3 c = vC.rgb; int t = int(vC.w + .5); float wa = n3(w * 3.) - .5, wb = n3(w * 11.) - .5, far = smoothstep(16., 7., distance(cameraPosition, w));
        if (t == 3) c = texture2D(art, vU).rgb;
        bool fl = t == 1 || t == 6 || (N.y > .9 && w.y < .08);
        if (t == 1) { float row = floor(w.z / .92), z = fract(w.z / .92) - .5, x = w.x / 4.4 + h3(vec3(row, 3., 1.)); c *= 1. - .035 * h3(vec3(row, floor(x), 9.)); float l = ln(abs(z) - .5 + wb * .012, .009), k = ln((fract(x) - .5) * 4.4 + wb * .02, .009); // 木地板:手畫的線,有時斷掉
          c = mix(c, vec3(.74, .55, .43), max(l * cr(n3(w * vec3(1.3, 1., 1.3)) - .28), k) * .75 * far); c = mix(c, vec3(.80, .62, .48), .5 * far * ln(sin(w.x * .8 + row * 7.) * .07 + z - .12 + wa * .1, .006) * cr(n3(vec3(w.x * .9, row, 4.)) - .62)); }
        if (t == 2 && N.y < .5) { vec2 u = abs(N.z) > .5 ? w.xy : w.zy; u.x += step(.5, fract(u.y / 2.4)) * .6; vec2 g = (fract(u / 1.2) - .5) * 1.2, ga = vec2(abs(g.x), g.y); float d = max(ov(g, vec2(0., -.03), vec2(.042, .034)), max(ov(ga, vec2(.047, .016), vec2(.016, .02)), ov(ga, vec2(.018, .042), vec2(.016, .021)))); c = mix(c, vec3(.945, .83, .74), .85 * cr(d) * far); } // 壁紙:小腳印
        if (t == 5) c = mix(c, vec3(.80, .62, .43), .8 * ln(fract(w.y * 9. + atan(N.z, N.x) * .16) - .5, .11));
        float lit = dot(N, sunD) + wa * .14; if (t != 1 && t != 3 && t != 2) c *= mix(vec3(.88, .84, .85), vec3(1.), cr(lit + .02)); if (t == 2) c *= abs(N.x) > .5 ? vec3(.965, .945, .945) : vec3(1.);
        if (t == 4) c = mix(c, vec3(1., .93, .72), nite);
        // 窗戶照進來的陽光:一塊斜斜的亮面
        { vec3 L = normalize(mix(vec3(-.55, .52, .24), vec3(-.6, .34, .2), dusk)), hp = w + L * ((-7. - w.x) / L.x); vec2 wd = vec2(hp.z, hp.y) + wb * .05; float s = cr(bx(wd, vec2(.8, 4.9), vec2(1.15, 2.65), .06)) + cr(bx(wd, vec2(3.35, 4.9), vec2(1.15, 2.65), .06)); if (hp.x < w.x && N.y > .3 && w.y < 3.) c = mix(c, min(c * 1.07 + vec3(.05, .035, .0), 1.), min(s, 1.) * (1. - nite) * .9); }
        // 影子:一塊平的灰粉紅
        float s = 0.; if (fl) { vec2 p = w.xz + vec2(wa, wb) * .10 - vec2(.10, .03); s = cr(max(max(max(bx(p, vec2(2.3, -3.75), vec2(3.62, 1.25), .3), bx(p, vec2(-4.7, -3.6), vec2(1.42, 1.15), .3)), max(1.27 - length(p - vec2(-3.2, -1.33)), bx(p, vec2(4.78, 1.74), vec2(.72, .6), .1))), max(max(.62 - length(p - vec2(6., -1.4)), .74 - length(p - vec2(5.98, -3.85))), max(.3 - length(p - vec2(3.32, -.7)), .3 - length(p - vec2(4.22, -.7)))))); }
        for (int i = 0; i < 6; i++) if (blob[i].w > 0. && N.y > .5 && abs(w.y - (i == 0 ? blobY : 0.)) < .25) { vec2 q = (w.xz - blob[i].xy) / blob[i].z; s = max(s, cr(1. - length(q) + wa * .22)); }
        float cs = 1. - cr(shade(w + N * .02, .01, .006) - .5); if (N.y > .3) s = max(s, cs); c *= mix(vec3(1.), vec3(.835, .745, .735), s);
        put(c, N, vI); }` })); me.frustumCulled = false; const g = new THREE.Group(); g.add(me); return g;
}

/* ---------- 描線:看旁邊的點是不是不同的東西、有沒有前後落差或折角,是就上墨 ---------- */
export function makeInk() {
  const rt = new THREE.WebGLRenderTarget(4, 4, { count: 2, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); rt.textures[1].type = THREE.HalfFloatType; rt.textures[1].minFilter = rt.textures[1].magFilter = THREE.NearestFilter; rt.textures.forEach(t => { t.generateMipmaps = false; });
  const S = 256, d = new Uint8Array(S * S * 4), h = (x, y, k) => { let v = Math.imul(x * 374761 + y * 668265 + k * 91227, 1274126177); v = Math.imul(v ^ (v >>> 13), 1103515245); return ((v ^ (v >>> 16)) >>> 0) / 4294967296; }, vn = (x, y, p, k) => { x = x / S * p; y = y / S * p; const X = Math.floor(x), Y = Math.floor(y), f = t => t * t * (3 - 2 * t), a = f(x - X), b = f(y - Y), g = (i, j) => h((X + i) % p, (Y + j) % p, k); return lerp(lerp(g(0, 0), g(1, 0), a), lerp(g(0, 1), g(1, 1), a), b); };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const o = (y * S + x) * 4; d[o] = 255 * (0.45 * h(x, y, 1) + 0.35 * vn(x, y, 128, 2) + 0.2 * vn(x, y, 48, 3)); d[o + 1] = 255 * (0.7 * vn(x, y, 7, 4) + 0.3 * vn(x, y, 17, 5)); d[o + 2] = 255 * (0.7 * vn(x, y, 7, 6) + 0.3 * vn(x, y, 17, 7)); d[o + 3] = 255 * (0.65 * vn(x, y, 9, 8) + 0.35 * vn(x, y, 23, 9)); }
  const nt = new THREE.DataTexture(d, S, S); nt.wrapS = nt.wrapT = THREE.RepeatWrapping; nt.minFilter = nt.magFilter = THREE.LinearFilter; nt.needsUpdate = true;
  const u = { ...LIT, tC: { value: rt.textures[0] }, tG: { value: rt.textures[1] }, tN: { value: nt }, px: { value: 1 }, anc: { value: new THREE.Vector2() }, res: { value: new THREE.Vector2(1, 1) }, wide: { value: 1 } };
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, toneMapped: false, uniforms: u, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `precision highp float; out vec4 o; uniform sampler2D tC, tN; uniform highp sampler2D tG; uniform float px, nite, dusk, wide; uniform vec2 anc, res;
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
        vec4 cl = texture(tC, ft / res); float lit = cl.a; vec3 c = cl.rgb, sky = mix(mix(vec3(.80, .90, .93), vec3(.99, .80, .66), dusk), vec3(.27, .31, .45), nite);
        float br = smoothstep(.70, .66, nA.w), bi = smoothstep(.60, .55, nA.y), brR = smoothstep(.74, .68, nR.w); // 墨水偶爾斷開
        float lC = max(max(smoothstep(.5, 3.2, eC) * br, max(smoothstep(1.5, 4.2, iC) * bi, smoothstep(2.2, 5., iC + iD) * max(br, bi) * step(1., iD))), smoothstep(.5, 3.5, ink)), lR = smoothstep(.5, 3.4, eR) * brR, dz = clamp((1. / max(g.w, .01) - 3.) / 9., 0., 1.);
        vec3 T = mix(mix(vec3(1.), vec3(1., .90, .80), dusk), vec3(.64, .67, .86), nite); T = mix(T, vec3(1.06, .93, .76), lit * nite);
        c = g.z < .5 ? sky : c * T; float gr = texture(tN, f / px / 200.).x - .5, lum = dot(c, vec3(.3, .6, .1)); c += gr * mix(.13, .075, smoothstep(.3, .9, lum)); // 紙和顏料的顆粒
        c = mix(c, vec3(.42, .30, .26) * mix(vec3(1.), T, .7), lR * mix(.95, .5, dz)); c = mix(c, vec3(.285, .195, .16), lC); o = vec4(c, 1.); }` });
  const sc = new THREE.Scene(), cam = new THREE.Camera(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false; sc.add(q);
  return { u, rt, size(w, h, px) { rt.setSize(w, h); u.res.value.set(w, h); u.px.value = px; }, render(R, scene, camera, over) { R.setRenderTarget(rt); R.setClearColor(0, 0); R.clear(); R.render(scene, camera); R.setRenderTarget(null); R.render(sc, cam); const ac = R.autoClear; R.autoClear = false; R.render(over, camera); R.autoClear = ac; }, dispose() { rt.dispose(); nt.dispose(); m.dispose(); q.geometry.dispose(); } };
}

/* ---------- 影子:從太陽的方向把貓(和玩具)畫成深度圖 ---------- */
export function makeShadow(size = 1024) {
  const rt = new THREE.WebGLRenderTarget(size, size, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), cam = new THREE.OrthographicCamera(-1.7, 1.7, 1.7, -1.7, 0.1, 9); LIT.shM.value = rt.texture;
  const pk = `vec4 pk(float z){ vec4 e = fract(vec4(1., 255., 65025., 16581375.) * z); return e - e.yzww * vec4(1./255., 1./255., 1./255., 0.); }`;
  const mk = v => new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: v, fragmentShader: pk + 'void main(){ gl_FragColor = pk(gl_FragCoord.z); }' });
  const skinM = mk(`${SKIN_GLSL} void main(){ vec3 P0 = position * ${SPAN.toFixed(1)} + vec3(${LO.toFixed(1)}, ${LOY.toFixed(1)}, ${LO.toFixed(1)}) ; gl_Position = projectionMatrix * viewMatrix * boneMat() * vec4(P0, 1.); }`);
  const plain = mk('void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }');
  const sc = new THREE.Scene(); sc.matrixAutoUpdate = false; const white = new THREE.Color(1, 1, 1), old = new THREE.Color();
  return { rt, cam, render(R, cat, center, extra = []) {
    cam.position.copy(center).addScaledVector(LIT.sunD.value, 4.5); cam.lookAt(center); cam.updateMatrixWorld(); LIT.shP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    R.getClearColor(old); const oa = R.getClearAlpha(); R.setRenderTarget(rt); R.setClearColor(white, 1); R.clear(); const ac = R.autoClear; R.autoClear = false;
    const one = (m, mat) => { const p = m.parent, o = m.material, au = m.matrixAutoUpdate; m.material = mat; const kids = m.children; m.children = []; sc.children[0] = m; sc.children.length = 1; m.matrixWorldAutoUpdate = false; R.render(sc, cam); m.matrixWorldAutoUpdate = true; m.children = kids; m.material = o; m.parent = p; sc.children.length = 0; };
    skinM.uniforms = cat.U; one(cat.skin, skinM); extra.forEach(m => m.visible && one(m, plain)); R.autoClear = ac; R.setRenderTarget(null); R.setClearColor(old, oa); } };
}
