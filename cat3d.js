/* =========================================================
   貓咪日常:貓的 3D 模型 —— 讀取、毛髮、眼睛、影子、動作(three.js)
   模型:lin-pycom「布偶貓」(CC BY 4.0,https://github.com/lin-pycom/ragdoll-pet),用 tools/cat_pack.py 重新打包:
   皮膚減面、每根毛改成一筆實例資料(根部、尖端、彎度、法線、顏色、骨頭),載入後打亂順序,畫前面 n 根就是比較省的畫質
   毛的光照是自己寫的:根部暗、尖端亮,高光沿著毛流走,逆光時邊緣會透光;手摸過的地方毛會被撥平
   ========================================================= */
import * as THREE from 'three';
const blank = () => { const t = new THREE.DataTexture(new Uint8Array([90, 90, 90, 255]), 1, 1); t.needsUpdate = true; return t; };
export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));

/* ---------- 光(房間和貓共用同一組 uniform) ---------- */
export const LIT = {
  sunD: { value: V3(-0.55, 0.72, 0.42).normalize() }, sunC: { value: new THREE.Color(1.55, 1.36, 1.1) }, skyC: { value: new THREE.Color(0.62, 0.66, 0.74) }, gndC: { value: new THREE.Color(0.5, 0.4, 0.31) },
  shM: { value: null }, shP: { value: new THREE.Matrix4() }, shK: { value: 1 }, time: { value: 0 }, envT: { value: blank() }, nite: { value: 0 },
};
export const ENV_GLSL = `uniform sampler2D envT; uniform float nite; vec3 envAt(vec3 d, float l){ float v = clamp(acos(clamp(d.y, -1., 1.)) / 3.14159, .02, .98) * .5; vec2 q = vec2(atan(d.z, d.x) / 6.28318 + .5, v); vec3 a = textureLod(envT, q, l).rgb, b = textureLod(envT, q + vec2(0., .5), l).rgb; return mix(a * a, b * b, nite) * 8.; }`; // Blender 從貓的位置拍的環景,上半白天、下半晚上
export const SHADOW_GLSL = `uniform sampler2D shM; uniform mat4 shP; uniform float shK;
  float shOne(vec2 uv, float z){ vec4 c = texture2D(shM, uv); return step(z, dot(c, vec4(1., 1./255., 1./65025., 1./16581375.))); }
  float shade(vec3 wp, float bias, float r){ vec4 p = shP * vec4(wp, 1.); vec3 q = p.xyz * .5 + .5; if (q.x < .01 || q.y < .01 || q.x > .99 || q.y > .99) return 1.; float z = q.z - bias, s = 0.;
    for (int i = 0; i < 8; i++) { float a = float(i) * 2.399, d = r * sqrt((float(i) + .5) / 8.); s += shOne(q.xy + vec2(cos(a), sin(a)) * d, z); } return mix(1., s / 8., shK); }
  float shade3(vec3 wp, float bias, float r){ vec4 p = shP * vec4(wp, 1.); vec3 q = p.xyz * .5 + .5; float z = q.z - bias; return mix(1., (shOne(q.xy + vec2(r, 0.), z) + shOne(q.xy + vec2(-.5, .87) * r, z) + shOne(q.xy + vec2(-.5, -.87) * r, z)) / 3., shK); }`; // 毛很多,每根只取 3 點
const SKIN_GLSL = `uniform mat4 BN[31]; attribute vec4 skinIndex, skinWeight; mat4 boneMat(){ return BN[int(skinIndex.x)] * skinWeight.x + BN[int(skinIndex.y)] * skinWeight.y + BN[int(skinIndex.z)] * skinWeight.z + BN[int(skinIndex.w)] * skinWeight.w; }
  float inset(vec3 p){ return .013 * smoothstep(.1, .3, p.y) * (1. - smoothstep(.4, .52, p.z)); }`; // 身體的皮膚往內縮一點,毛才會整根露出來
const LIGHT_GLSL = `uniform vec3 sunD, sunC, skyC, gndC;
  vec3 furLight(vec3 c, vec3 N, vec3 T, vec3 V, float t, float sh, float ao){ // t:在毛裡的深度(0 根、1 尖),ao:身體自己擋住的光
    float nl = dot(N, sunD), wrap = clamp((nl + .35) / 1.35, 0., 1.); wrap *= wrap; float oc = mix(ao * ao, 1., .12);
    vec3 cs = pow(c, vec3(mix(1.5, 1., mix(t, 1., ao * .4)))); // 越裡面光彈越多次,顏色越飽和
    vec3 amb = mix(gndC * .8, skyC, smoothstep(-1., .9, N.y)) * oc, col = cs * (amb * 1.12 * mix(.66, 1., t) + sunC * .8 * wrap * mix(.14, 1., sh) * mix(.7, 1., t) * mix(.55, 1., ao)); // 窗光:柔一點
    vec3 H = normalize(V + sunD); float th = dot(T, H), s1 = pow(max(1. - th * th, 0.), 60.), th2 = dot(normalize(T + N * .22), H), s2 = pow(max(1. - th2 * th2, 0.), 14.);
    col += sunC * sh * clamp(nl + .3, 0., 1.) * t * (s1 * .045 + s2 * (.13 * c + .014));
    float rim = pow(1. - clamp(dot(N, V), 0., 1.), 3.); col += (c + .012) * rim * t * oc * (skyC * .3 + sunC * 1.1 * sh * pow(clamp(dot(-V, sunD) * .5 + .5, 0., 1.), 2.)); // 逆光時毛邊透光
    return col; }`;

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
  out.skin = { p: join('sp', 3, 1), n: join('sn', 3, 1), c: join('sc', 3, 1), j: join('sj', 4), w: join('sw', 4), i: und(get('si')), ao: get('sao'), b: new Float32Array(h.skin * 3) };
  const bi = und(get('sbi')), bv = join('sb', 3, 1); bi.forEach((k, i) => { for (let c = 0; c < 3; c++) out.skin.b[k * 3 + c] = bv[i * 3 + c] / 32767 * 0.05; });
  // 毛:依亂數重新排列(檔案裡是照位置排的)
  const N = h.fur, perm = new Uint32Array(N); let sd = 12345; const rnd = () => (sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < N; i++) perm[i] = i; for (let i = N - 1; i > 0; i--) { const k = Math.floor(rnd() * (i + 1)), t = perm[i]; perm[i] = perm[k]; perm[k] = t; }
  const sh = (a, n) => { const o = new a.constructor(a.length); for (let i = 0; i < N; i++) { const s = perm[i] * n; for (let c = 0; c < n; c++) o[i * n + c] = a[s + c]; } return o; };
  const fb = new Int8Array(N * 4), z = get('fz'), fbi = und(get('fbi')), fbv = join('fb', 3, 1); for (let i = 0; i < N; i++) fb[i * 4 + 3] = z[i] >> 1; fbi.forEach((k, i) => { for (let c = 0; c < 3; c++) fb[k * 4 + c] = Math.round(fbv[i * 3 + c] / 32767 * 127); });
  const pad = (a, n) => { const m = a.length / n, o = new a.constructor(m * 4); for (let i = 0; i < m; i++) for (let c = 0; c < n; c++) o[i * 4 + c] = a[i * n + c]; return o; };
  out.fur = { p: sh(pad(join('fp', 3, 1), 3), 4), d: sh(pad(join('fd', 3, 1), 3), 4), k: sh(pad(join('fk', 3), 3), 4), n: sh(pad(join('fn', 3, 1), 3), 4), c: sh(pad(join('fc', 3, 1), 3), 4), j: sh(join('fj', 4), 4), w: sh(join('fw', 4), 4), b: sh(fb, 4), ao: sh(get('fao'), 1), N };
  out.wh = { p: join('wp', 3, 1), i: get('wi') };
  out.ibm = get('ibm'); out.furT = await new Promise((ok, no) => new THREE.TextureLoader().load(url.replace('cat.bin', 'cat_fur.webp'), t => { t.flipY = false; t.anisotropy = 4; t.wrapT = THREE.ClampToEdgeWrapping; ok(t); }, undefined, no));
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
const hash3 = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 ^ 912271); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const n3 = (x, y, z) => { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), f = t => t * t * (3 - 2 * t), a = f(x - X), b = f(y - Y), c = f(z - Z), g = (i, j, k) => hash3(X + i, Y + j, Z + k);
  return lerp(lerp(lerp(g(0, 0, 0), g(1, 0, 0), a), lerp(g(0, 1, 0), g(1, 1, 0), a), b), lerp(lerp(g(0, 0, 1), g(1, 0, 1), a), lerp(g(0, 1, 1), g(1, 1, 1), a), b), c); };
const sst = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const L3 = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
export const COATS = [ // eye:眼睛顏色
  { id: 'ragdoll', n: '布偶貓', eye: ['#5f8fb0', '#1f4260'], sw: ['#f7f3ee', '#75655f'] },
  { id: 'orange', n: '橘貓', eye: ['#e8b04a', '#8f5a18'], sw: ['#eda257', '#c26a24'] },
  { id: 'tabby', n: '虎斑貓', eye: ['#c8cf6a', '#6d7a2a'], sw: ['#a5907a', '#4c4038'] },
  { id: 'calico', n: '三花貓', eye: ['#d9b350', '#7e6220'], sw: ['#f6f1ea', '#d2793a', '#35302f'] },
  { id: 'blue', n: '藍貓', eye: ['#f0b24a', '#a5651a'], sw: ['#8d95a3', '#6b7382'] },
  { id: 'black', n: '黑貓', eye: ['#d8cc52', '#7f7a22'], sw: ['#3a3536', '#1b191b'] },
  { id: 'tuxedo', n: '賓士貓', eye: ['#a9d077', '#4f7a34'], sw: ['#2b282a', '#f5f1ec'] },
  { id: 'white', n: '白貓', eye: ['#9fbcd6', '#40658e'], sw: ['#fbf8f4', '#efe6dd'] },
];
function coatFn(id) {
  const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)], W = L3('#fbf7f1');
  // 虎斑條紋:身體是一圈一圈的,腿和尾巴是橫紋,額頭是直紋;w 是扭曲的雜訊
  const stripes = (x, y, z) => { const w = n3(x * 5, y * 5, z * 5) - 0.5, ax = Math.abs(x); let s;
    if (z > 0.42 && y > 0.6) s = y > 0.83 ? sst(0.1, 0.75, Math.sin((ax + w * 0.035) * 62)) * sst(0.8, 0.88, y) : sst(0.35, 0.9, Math.sin((y * 1.2 + z * 0.8 - ax + w * 0.1) * 40)) * sst(0.09, 0.17, ax);
    else if (z < -0.42) s = sst(0, 0.7, Math.sin((z * 0.8 + y * 0.4 + w * 0.04) * 34)); // 尾巴
    else if (y < 0.36) s = sst(0.2, 0.85, Math.sin((y + w * 0.06) * 46)) * 0.8;
    else s = Math.max(sst(0.05, 0.75, Math.sin((z + w * 0.16 + (y - 0.6) * 0.14) * 30)) * sst(0.36, 0.5, y), sst(0.05, 0.015, ax) * sst(0.7, 0.76, y));
    return s; };
  const belly = (x, y, z, k) => z < -0.4 - 0.25 * (y - 0.4) ? 0 : clamp(sst(0.42, 0.28, y + (n3(x * 6, y * 6, z * 6) - 0.5) * 0.12) * (z > 0.42 ? 0 : 0.8) + sst(0.05, 0.3, z) * sst(0.62, 0.5, y) + (z > 0.52 ? sst(0.79, 0.72, y) * sst(0.15, 0.09, Math.abs(x)) : 0), 0, 1) * k;
  const paws = y => sst(0.13, 0.08, y);
  return {
    ragdoll: (x, y, z) => { // 照真的布偶貓:灰棕色面罩、額頭白色倒 V、深色耳朵和尾巴、背上淡淡的米灰
      const w = (n3(x * 9, y * 9, z * 9) - 0.5), w2 = n3(x * 26, y * 26, z * 26) - 0.5, ax = Math.abs(x) + w * 0.012 + w2 * 0.008; const tp = L3('#7d6e69'), dk = L3('#463d3c'), W = L3('#efe8e1');
      if (z < -0.42) return mix(tp, L3('#5a4e4b'), sst(-0.45, -0.7, z)); let c = mix(W, L3('#c4ae9e'), sst(0.4, 0.64, y + w * 0.14) * sst(0.36, 0.1, z + w * 0.12) * 0.72);
      if (z > 0.36 && y > 0.6) { const b = y > 0.81 ? lerp(0.036, 0.006, clamp((y - 0.81) / 0.125, 0, 1)) : lerp(0.13, 0.036, sst(0.725, 0.8, y)); let m = sst(b - 0.006, b + 0.026, ax + w2 * 0.014) * sst(0.66, 0.755, y + ax * 0.22 + w * 0.05); if (y > 0.94) m = Math.max(m, sst(0.94, 0.965, y)); m *= sst(0.36, 0.48, z) * 0.55 + 0.45;
        c = mix(c, mix(tp, L3('#978780'), sst(0.13, 0.22, ax) * sst(0.86, 0.74, y)), m); c = mix(c, dk, sst(0.925, 0.985, y) * sst(0.075, 0.11, ax) * 0.92); }
      return c; },
    orange: (x, y, z) => mix(mix(L3('#e9a25c'), L3('#b9601f'), stripes(x, y, z) * 0.85), L3('#fbe6cc'), belly(x, y, z, 0.85)),
    tabby: (x, y, z) => mix(mix(L3('#a08a74'), L3('#33291f'), stripes(x, y, z) * 0.92), L3('#e2d3c0'), belly(x, y, z, 0.7)),
    calico: (x, y, z) => { const a = n3(x * 3.1 + 7, y * 2.8, z * 2.9 + 3), b = n3(x * 3 + 31, y * 3, z * 2.6 + 11), lo = sst(0.42, 0.56, y); let c = W; const o = sst(0.47, 0.53, a) * lo, k = sst(0.52, 0.57, b) * lo; c = mix(c, L3('#d67f3c'), o); c = mix(c, L3('#2a2524'), z < -0.45 ? 0.95 : k); return mix(c, W, z > 0.55 && y < 0.8 ? sst(0.08, 0.03, Math.abs(x + 0.01)) : 0); },
    blue: (x, y, z) => mix(L3('#7e8797'), L3('#a3abb8'), 0.35 + 0.3 * n3(x * 7, y * 7, z * 7) + belly(x, y, z, 0.25)),
    black: (x, y, z) => mix(L3('#1d1a1c'), L3('#383133'), n3(x * 6, y * 6, z * 6)),
    tuxedo: (x, y, z) => { const w = (n3(x * 8, y * 8, z * 8) - 0.5) * 0.05, ax = Math.abs(x) + w; let k = Math.max(z < -0.45 ? 0 : paws(y - 0.04 + w), z > 0.12 ? sst(0.6, 0.5, y) * sst(0.24, 0.15, ax) * (y > 0.3 ? 1 : 0) : 0, y > 0.3 && y < 0.42 && z < 0.2 && z > -0.35 ? sst(0.13, 0.07, ax) : 0); if (z > 0.5) k = Math.max(k, sst(0.79, 0.74, y) * sst(0.13, 0.09, ax), sst(0.035, 0.012, ax) * sst(0.97, 0.86, y)); return mix(L3('#211e20'), W, k); },
    white: () => W,
  }[id];
}
function recolor(P, st, C, stC, id) { // C:原本的顏色(平方根編碼);粉紅色的鼻子、肉墊、眼線保留原色
  const f = coatFn(id), o = new Uint8Array(C); if (!f) return o; const n = P.length / st, dk = { black: 0.42, blue: 0.6, tuxedo: 0.8, tabby: 0.86 }[id] || 1;
  for (let i = 0; i < n; i++) {
    const r = C[i * stC] / 255, g = C[i * stC + 1] / 255, b = C[i * stC + 2] / 255, lum = (r + g + b) / 3, pink = r - g;
    const x = P[i * st] / 65535 * SPAN + LO, y = P[i * st + 1] / 65535 * SPAN + LOY, z = P[i * st + 2] / 65535 * SPAN + LO;
    const nearEye = z > 0.6 ? Math.hypot(Math.abs(x) - 0.071, y - 0.81) : 1; if (nearEye < 0.05 && lum < 0.45) continue; // 眼線
    if (pink > 0.13 && (z > 0.55 || y < 0.1)) { if (dk < 1) for (let k = 0; k < 3; k++) o[i * stC + k] = C[i * stC + k] * dk; continue; } // 鼻子、肉墊(深色貓的比較深)
    const c = f(x, y, z), v = 0.94 + 0.12 * hash3(i, 7, 3); for (let k = 0; k < 3; k++) o[i * stC + k] = clamp(Math.sqrt(c[k] * v) * 255, 0, 255);
  }
  return o;
}

/* ---------- 一隻貓 ---------- */
export function makeCat(D, coat) {
  const root = new THREE.Group(), nodes = {}, { h } = D;
  h.bones.forEach(([n, p, t]) => { const b = new THREE.Bone(); b.name = n; b.position.fromArray(t); nodes[n] = b; b.userData.p = p; });
  h.bones.forEach(([n, p]) => (p ? nodes[p] : root).add(nodes[n]));
  const blinkA = new THREE.Object3D(); blinkA.name = 'blinkA'; root.add(blinkA);
  const inv = h.joints.map((_, i) => new THREE.Matrix4().fromArray(D.ibm, i * 16)), jb = h.joints.map(n => nodes[n]), BN = inv.map(() => new THREE.Matrix4());
  const U = { ...LIT, BN: { value: BN }, blink: { value: 0 }, touch: { value: new THREE.Vector4(0, -9, 0, 0) }, touchV: { value: V3() }, touchR: { value: 0.2 }, wid: { value: 1 }, wet: { value: 0 }, furL: { value: 1 }, collar: { value: 0 }, floorY: { value: 0.004 } };
  const NJ = h.joints.length, VS = `#include <common>
    uniform float blink, floorY; ${SKIN_GLSL} `; // 骨頭矩陣直接用 uniform 傳(比貼圖快),而且已經是世界座標
  const attr = (a, n, norm) => new THREE.BufferAttribute(a, n, norm), iattr = (a, n, norm) => new THREE.InstancedBufferAttribute(a, n, norm);

  // 皮膚
  const sg = new THREE.BufferGeometry(), s = D.skin; sg.setAttribute('position', attr(s.p, 3, true)); sg.setAttribute('normal', attr(s.n, 3, true)); const sCol = attr(recolor(s.p, 3, s.c, 3, coat), 3, true); sg.setAttribute('acol', sCol); sg.setAttribute('skinIndex', attr(s.j, 4)); sg.setAttribute('skinWeight', attr(s.w, 4, true)); sg.setAttribute('aao', attr(s.ao, 1, true)); sg.setAttribute('ablink', attr(s.b, 3)); sg.setIndex(attr(s.i, 1));
  const DEQ = `vec3 P0 = position * ${SPAN.toFixed(1)} + vec3(${LO.toFixed(1)}, ${LOY.toFixed(1)}, ${LO.toFixed(1)});`;
  const SKV = `mat4 mw = boneMat();`;
  const skinMat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, /* 坐下時皮膚會互相穿插,只畫正面會看穿 */ uniforms: U, vertexShader: VS + `attribute vec3 acol, ablink; attribute float aao; varying vec3 vC, vN, vW; varying float vI, vA; void main(){ ${DEQ} vI = inset(P0) / .013; P0 += ablink * blink - normal * inset(P0); ${SKV} vec4 w = mw * vec4(P0, 1.); w.y = max(w.y, floorY); vW = w.xyz; vN = normalize(mat3(mw) * normal); vA = aao; vC = acol * acol; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vC, vN, vW; varying float vI, vA; ${SHADOW_GLSL} ${LIGHT_GLSL} void main(){ vec3 N = normalize(vN), V = normalize(cameraPosition - vW); float sh = shade(vW + N * .05, .012, .012), A = vA; if (!gl_FrontFacing) { N = -N; sh = .8; A = .9; } // 接縫裂開看到內側時,用一樣的光
      vec3 T = normalize(cross(N, vec3(.3, 1., .2))); vec3 c = furLight(vC * mix(1., .86, vI), N, T, V, mix(.62, .5, vI), sh, A); gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const skin = new THREE.Mesh(sg, skinMat); skin.frustumCulled = false; root.add(skin);

  // 項圈:沿著脖子的斷面找出皮膚表面,做成貼著皮膚的帶子(用皮膚的骨頭權重,會跟著身體變形);鈴鐺掛在最前面
  const CC = V3(0, 0.65, 0.43), CX = V3(1, 0, 0), CNm = V3(0, 0.813, 0.582), CY = V3().crossVectors(CNm, CX), RN = 72, ring = Array.from({ length: RN }, () => ({ r: 0, i: 0 })), pv = V3(), collarC = { value: new THREE.Color('#c23b36') };
  for (let i = 0; i < s.p.length / 3; i++) { pv.set(s.p[i * 3] / 65535 * SPAN + LO, s.p[i * 3 + 1] / 65535 * SPAN + LOY, s.p[i * 3 + 2] / 65535 * SPAN + LO).sub(CC); if (Math.abs(pv.dot(CNm)) > 0.022) continue; const x = pv.dot(CX), y = pv.dot(CY), d = Math.hypot(x, y); if (d > 0.33) continue; const a = Math.floor((Math.atan2(y, x) / 6.28319 + 1) * RN) % RN; if (d > ring[a].r) { ring[a].r = d; ring[a].i = i; } }
  for (let k = 0; k < RN * 2; k++) { const a = k % RN; if (!ring[a].r) { const b = ring[(a + RN - 1) % RN]; ring[a].r = b.r; ring[a].i = b.i; } } for (let q = 0; q < 14; q++) { const o = ring.map(e => e.r); ring.forEach((e, a) => { e.r = (o[(a + RN - 1) % RN] + o[a] * 2 + o[(a + 1) % RN]) / 4; }); }
  { // 骨頭權重也沿著圈圈抹平,彎脖子時才不會有折角
    let W = ring.map(e => { const o = new Float32Array(BN.length); for (let c = 0; c < 4; c++) o[s.j[e.i * 4 + c]] += s.w[e.i * 4 + c] / 255; return o; }); for (let q = 0; q < 40; q++) W = W.map((w, a) => { const l = W[(a + RN - 1) % RN], g = W[(a + 1) % RN]; return w.map((v, i) => (l[i] + v * 2 + g[i]) / 4); });
    ring.forEach((e, a) => { const o = [...W[a].keys()].sort((x, y) => W[a][y] - W[a][x]).slice(0, 4), t = o.reduce((q, i) => q + W[a][i], 0); e.j = o; e.w = o.map(i => W[a][i] / t); }); }
  const cd = []; const cg = new THREE.BufferGeometry(), cp = [], cn = [], cj = [], cw = [], ci = [], TB = 16; ring.forEach((e, a) => { const an = (a + 0.5) / RN * 6.28319, out = CX.clone().multiplyScalar(Math.cos(an)).addScaledVector(CY, Math.sin(an)); for (let k = 0; k < TB; k++) { const b = k / TB * 6.28319, n = out.clone().multiplyScalar(Math.cos(b)).addScaledVector(CNm, Math.sin(b)), q = CC.clone().addScaledVector(out, e.r + 0.006 + Math.cos(b) * 0.009).addScaledVector(CNm, Math.sin(b) * 0.021); cp.push(q.x, q.y, q.z); cn.push(n.x, n.y, n.z); for (let c = 0; c < 4; c++) { cj.push(e.j[c]); cw.push(e.w[c]); } cd.push(a, Math.sin(b), Math.cos(b)); const a1 = (a + 1) % RN, k1 = (k + 1) % TB; ci.push(a * TB + k, a1 * TB + k, a1 * TB + k1, a * TB + k, a1 * TB + k1, a * TB + k1); } });
  cg.setAttribute('position', attr(new Float32Array(cp), 3)); cg.setAttribute('normal', attr(new Float32Array(cn), 3)); cg.setAttribute('skinIndex', attr(new Uint8Array(cj), 4)); cg.setAttribute('skinWeight', attr(new Float32Array(cw), 4)); cg.setAttribute('cd', attr(new Float32Array(cd), 3)); cg.setIndex(ci);
  const band = new THREE.Mesh(cg, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...U, collarC }, vertexShader: VS + `attribute vec3 cd; varying vec3 vN, vW, vD; void main(){ vD = cd; ${SKV} vec4 w = mw * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(mw) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vN, vW, vD; uniform vec3 collarC, skyC, gndC, sunC, sunD; ${SHADOW_GLSL} float hh(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(hh(i), hh(i + vec2(1., 0.)), f.x), mix(hh(i + vec2(0., 1.)), hh(i + 1.), f.x), f.y); }
      void main(){ // 皮革:細皺紋、邊緣深一點、兩道車線
      vec3 N = normalize(vN), V = normalize(cameraPosition - vW); if (dot(N, V) < 0.) N = -N; float on = step(.0, vD.z), g = ns(vec2(vD.x * 2.2, vD.y * 7.)) * .6 + ns(vec2(vD.x * 5., vD.y * 15.)) * .4, d = abs(abs(vD.y) - .66), st = on * smoothstep(.1, .05, d) * smoothstep(.36, .3, abs(fract(vD.x * .9) - .5)), gr = on * smoothstep(.2, .1, d);
      N = normalize(N + (vec3(dFdx(g), dFdy(g), 0.) * -1.2)); vec3 b = collarC * (.72 + .4 * g) * mix(1., .72, gr) * mix(1., .7, smoothstep(.8, 1., abs(vD.y))); b = mix(b, vec3(.86, .8, .68), st);
      float s = shade(vW + N * .05, .012, .012), sp = pow(max(dot(N, normalize(sunD + V)), 0.), 22.); vec3 c = b * (mix(gndC, skyC, N.y * .5 + .5) + sunC * max(dot(N, sunD), 0.) * s * .8) + (sunC * s * .5 + skyC * .3) * sp * .14; gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` })); band.frustumCulled = false; band.visible = false; root.add(band);
  const bot = Math.floor(RN * 0.75), bO = CY.clone().negate();
  const bellAt = v => { const e = ring[bot], P0 = CC.clone().addScaledVector(bO, e.r + 0.026).addScaledVector(CNm, -0.034), t = V3(); v.set(0, 0, 0); let sw = 0; for (let c = 0; c < 4; c++) { const w = e.w[c]; if (w) { v.addScaledVector(t.copy(P0).applyMatrix4(BN[e.j[c]]), w); sw += w; } } return v.divideScalar(sw || 1); };

  // 毛:一筆資料是一片永遠朝向鏡頭的毛束(4 段),貼 Blender 算的毛束圖,每束有十幾根細毛
  const f = D.fur, fg = new THREE.InstancedBufferGeometry(); const ST = [], SI = []; [0, 0.36, 0.7, 1].forEach((t, k) => { ST.push(t, -1, 0, t, 1, 0); if (k) SI.push(...[0, 1, 2, 2, 1, 3].map(i => i + k * 2 - 2)); });
  fg.setAttribute('position', attr(new Float32Array(ST), 3)); fg.setIndex(SI);
  fg.setAttribute('ip', iattr(f.p, 4, true)); fg.setAttribute('id', iattr(f.d, 4, true)); fg.setAttribute('ik', iattr(f.k, 4, true)); fg.setAttribute('inn', iattr(f.n, 4, true)); const fCol = iattr(recolor(f.p, 4, f.c, 4, coat), 4, true); fg.setAttribute('ic', fCol); fg.setAttribute('skinIndex', iattr(f.j, 4)); fg.setAttribute('skinWeight', iattr(f.w, 4, true)); fg.setAttribute('iao', iattr(f.ao, 1, true)); fg.setAttribute('ib', iattr(f.b, 4, true));
  const furMat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, /* 透明度只拿來做邊緣柔化,不能寫進畫布(會跟網頁底色混在一起發亮) */ uniforms: { ...U, furT: { value: D.furT }, halo: { value: 0 } }, vertexShader: VS + `attribute vec4 ip, id, ik, inn, ic, ib; attribute float iao; uniform vec4 touch; uniform vec3 touchV; uniform float touchR, wid, time, wet, furL, collar, halo; varying vec3 vC, vN, vT, vW, vS3; varying vec2 vU; varying float vt, vS, vR, vA; ${SHADOW_GLSL}
      void main(){ vec3 R = ip.xyz * ${SPAN.toFixed(1)} + vec3(${LO.toFixed(1)}, ${LOY.toFixed(1)}, ${LO.toFixed(1)}), d = id.xyz * .25;  float len = length(d), t = position.x; R += ib.xyz * .05 * blink;
        vec3 cc = d * .5 + ik.xyz * len; vec3 q = 2. * t * (1. - t) * cc + t * t * d, tg = 2. * (1. - 2. * t) * cc + 2. * t * d;
        ${SKV} vec3 rw = (mw * vec4(R, 1.)).xyz, r0 = rw, N = normalize(mat3(mw) * inn.xyz), o = mat3(mw) * q * furL, T = mat3(mw) * tg, T0 = mat3(mw) * d; float l = length(mat3(mw) * d) * furL;
        float rnd = fract(sin(dot(ip.xyz, vec3(917.3, 311.7, 553.1))) * 43758.5), j1 = fract(rnd * 57.3) - .5, longH = smoothstep(.022, .05, len);
        vec3 bt = normalize(cross(N, T0 + N * .001)); o *= mix(1.25, 1.12, longH) * (.86 + .3 * rnd) * (1. + halo * (.12 + .5 * fract(rnd * 71.3)) * step(R.y, .9)); o += N * l * halo * .12 * t; o += (bt * j1 * .2 + N * (.03 + .08 * fract(rnd * 19.1))) * l * t * t;
        { float up = dot(o, N), need = (.13 + .1 * rnd) * l; o += N * max(0., need - up) * t; rw += N * .004 * max(0., need - up) / l; } // 毛至少要翹離皮膚一點,關節彎起來才不會埋進去
        float dt = length(rw - touch.xyz), k = touch.w * exp(-dt * dt / (touchR * touchR)); // 手摸到的地方:毛順著手的方向倒、貼近皮膚
        vec3 push = (touchV * 1.1 - N * .75) * l * k * t * t; push += vec3(sin(time * 1.3 + rw.z * 5. + rnd), 0., cos(time * 1.1 + rw.x * 6.)) * l * .025 * t * t; push -= N * l * .5 * wet * t;
        if (collar > 0.) { vec3 cq = R - vec3(0., .65, .43); float cs = dot(cq, vec3(0., .813, .582)), cu = step(length(cq), .34); o *= 1. - cu * (.9 * smoothstep(.045, .02, abs(cs)) + .5 * smoothstep(.16, .045, cs) * step(.045, cs)); } // 項圈壓住的毛
        o += push; T += push * 2. / max(t, .2); o *= l / max(l, mix(l, length(o), t));
        vec3 w = rw + o; w.y = max(w.y, floorY + .012 * (1. - t)); vec3 V = normalize(cameraPosition - w); T = normalize(T + N * 1e-4); vec3 sd = cross(T, V); float sl = length(sd); sd /= max(sl, .05);
        float hw = mix(.0019, clamp(len * .08, .0026, .0046), longH) * wid * l / max(len, 1e-4) * (1. - .3 * halo); w += sd * position.y * hw * mix(1., .55, t); // 半寬
        float ci = floor(fract(rnd * 91.7) * 4.) + (1. - longH > fract(rnd * 7.7) ? 4. : 0.); float sp = mix(.13, .17, longH); vU = vec2((ci + mix(.13 + sp, .87 - sp, fract(rnd * 233.1)) + position.y * sp * (rnd > .5 ? 1. : -1.)) / 8., t * .985); // 每片只取毛束裡的 3 到 4 根,縮小後才不會糊成一塊
        vC = ic.rgb * ic.rgb; vR = mix(.5 + (rnd - .5) * .35, rnd, longH); vA = iao; vN = normalize(N + (fract(rnd * vec3(7.13, 13.7, 31.9)) - .5) * mix(.15, .3, longH)); vS3 = sd * position.y; vT = T; vt = t; vW = w; if (dot(N, normalize(cameraPosition - r0)) < -.25) { gl_Position = vec4(2., 2., 2., 1.); vS = 1.; return; } // 背對鏡頭的毛看不到,不畫(要用根部判斷,整根一起;每個點各自判斷會拉出長線)
        vS = shade3(rw + N * .06, .012, .011); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
    fragmentShader: `varying vec3 vC, vN, vT, vW, vS3; varying vec2 vU; varying float vt, vS, vR, vA; uniform sampler2D furT; uniform float halo; ${LIGHT_GLSL} void main(){ vec3 m = texture2D(furT, vU).rgb; float a = clamp((m.b - .38) / max(fwidth(m.b), .22) + .5, 0., 1.); a *= smoothstep(1., .93, vt) * smoothstep(.0, .1, vt - .22 * m.r); if (a < .06) discard;
      vec3 V = normalize(cameraPosition - vW); float st = m.r + vR * .7; vec3 c = vC * (.82 + .22 * m.r + .08 * vR); vec3 N = vN / max(length(vN), 1e-3) + vS3 * .35, T = vT + vS3 * (m.r - .5) * .5; N /= max(length(N), 1e-3); T /= max(length(T), 1e-3); // 不用 normalize:剛好抵消成 0 會變黑點
      float dep = smoothstep(-.45, .75, vt) * mix(.78, 1.08, m.g); c = furLight(c, N, T, V, clamp(dep, 0., 1.), vS, vA); gl_FragColor = vec4(c, a * (1. - halo * .62) * (1. - halo * .6 * vt));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const fur = new THREE.Mesh(fg, furMat); fur.frustumCulled = false; root.add(fur);
  // 絨毛層:同一批毛抽一部分,拉長、半透明再畫一次,輪廓才會朦朧蓬鬆
  const hg = new THREE.InstancedBufferGeometry(); for (const k in fg.attributes) hg.setAttribute(k, fg.attributes[k]); hg.setIndex(fg.index); const hm = new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { ...furMat.uniforms, halo: { value: 1 } }, vertexShader: furMat.vertexShader, fragmentShader: furMat.fragmentShader });
  const fluff = new THREE.Mesh(hg, hm); fluff.frustumCulled = false; fluff.renderOrder = 2; root.add(fluff);
  const setFur = n => { n = Math.min(n, f.N); fg.instanceCount = n; hg.instanceCount = Math.round(n * 0.4); U.wid.value = Math.pow(150000 / n, 0.5); };
  // 長大:0 是小貓(頭大、身體短、腳短),1 是成貓;要在動作更新之後呼叫
  let age = 1; const kid = (n, k) => nodes[n].scale.multiplyScalar(lerp(k, 1, age));
  const setAge = a => { age = a; const k = lerp(0.54, 1, a); root.scale.set(k, k * lerp(0.84, 1, a), k); U.furL.value = lerp(0.74, 1, a); };
  const pose = () => { if (age < 1) { kid('head_skin', 1.42); nodes.head_skin.scale.y /= lerp(0.86, 1, age); kid('neck_skin', 1.04); ['earL', 'earR'].forEach(n => { kid(n + '_skin', 1.5); nodes[n].position.multiplyScalar(lerp(1.42, 1, age)); }); ['spine1', 'spine2', 'chest'].forEach(n => { nodes[n].position.z *= lerp(0.84, 1, age); }); for (let i = 2; i < 7; i++) nodes['tail' + i].position.multiplyScalar(lerp(0.74, 1, age)); }
    root.updateMatrixWorld(); jb.forEach((b, i) => BN[i].multiplyMatrices(b.matrixWorld, inv[i])); };

  // 鬍鬚
  const wg = new THREE.BufferGeometry(); { // 鬍鬚:原本的偏短,每根(9 圈 × 3 點)從根部往外拉長,尾端自然下彎
    const q = D.wh.p, o = new Float32Array(q.length), at = (i, c) => q[i * 3 + c] / 65535 * SPAN + (c === 1 ? LOY : LO); for (let i = 0; i < q.length / 27 / 3; i++) { const cen = k => [0, 1, 2].map(c => (at(i * 27 + k * 3, c) + at(i * 27 + k * 3 + 1, c) + at(i * 27 + k * 3 + 2, c)) / 3), r0 = cen(0), brow = r0[1] > 0.8, gl = (brow ? 1.35 : 1.55) + 0.35 * hash3(i, 3, 5);
      for (let k = 0; k < 9; k++) { const m = cen(k), t = k / 8; for (let j = 0; j < 3; j++) for (let c = 0; c < 3; c++) { const v = i * 27 + k * 3 + j; o[v * 3 + c] = r0[c] + (m[c] - r0[c]) * gl + (at(v, c) - m[c]) * 0.8 - (c === 1 && !brow ? t * t * 0.055 : 0); } } }
    wg.setAttribute('position', attr(o, 3)); } wg.setIndex(attr(D.wh.i, 1)); const wm = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...LIT }, vertexShader: `void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`, fragmentShader: `uniform vec3 skyC, sunC; void main(){ gl_FragColor = vec4((skyC + sunC * .3) * .95, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }), wh = new THREE.Mesh(wg, wm); wh.frustumCulled = false; const HB = V3(0, 0.735, 0.5); wh.position.copy(HB).negate(); nodes.head_skin.add(wh);

  // 眼睛:虹膜有凹陷的視差、直的瞳孔,會看向目標、光線暗時瞳孔變大
  const EU = { ...LIT, c1: { value: new THREE.Color() }, c2: { value: new THREE.Color() }, gaze: { value: V3(0, 0, 1) }, pup: { value: 0.5 }, side: { value: 1 } };
  const eyes = [-1, 1].map(sd => { const u = { ...EU, side: { value: sd } }, m = new THREE.Mesh(new THREE.SphereGeometry(0.0342, 40, 28), new THREE.ShaderMaterial({ uniforms: u, vertexShader: `varying vec3 vO, vN, vW, vE; void main(){ vO = normalize(position); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vE = transpose(mat3(modelMatrix)) * normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vO, vN, vW, vE; uniform vec3 c1, c2, gaze, skyC, sunC, sunD; uniform float pup, side; ${ENV_GLSL}
      float h1(float n){ return fract(sin(n * 91.7) * 4375.5); } float ring(float a, float r){ float x = a * 26.; float i = floor(x), f = fract(x); return mix(h1(i), h1(i + 1.), f * f * (3. - 2. * f)); }
      void main(){ vec3 G = normalize(gaze + vec3(side * .1, .015, 0.)), Rr = normalize(cross(vec3(0., 1., 0.), G)), Up = cross(G, Rr), n = normalize(vO), e = normalize(vE);
        vec3 rf = refract(-e, n, .75); vec3 p = n + rf * .16; vec2 uv = vec2(dot(p, Rr), dot(p, Up)); float r = length(uv) / .8, a = atan(uv.y, uv.x);
        float pw = mix(.08, .66, pup), ph = mix(.52, .68, pup); float pd = length(uv / vec2(pw, ph) / .8);
        float st = ring(a / 6.283 + .5, r) * .5 + ring(a / 3.1416 + 2.5, r) * .5;
        vec3 ir = mix(c1, c2, smoothstep(.15, .95, r + (st - .5) * .35)); ir *= .72 + .5 * st; ir = mix(ir, c1 * 1.1, exp(-pow((pd - 1.12) * 3.4, 2.)) * .45); ir *= mix(.2, .9, smoothstep(.45, -.6, uv.y)); // 下半部比較亮:光穿過眼角膜
        vec3 col = mix(vec3(.006, .005, .007), ir, smoothstep(.94, 1.06, pd)); col = mix(col, vec3(.012, .01, .012), smoothstep(.8, .98, r)); 
        vec3 N = normalize(vN), V = normalize(cameraPosition - vW); col *= skyC * .95 + sunC * (.35 + .4 * clamp(dot(N, sunD), 0., 1.)); col *= mix(.3, 1., smoothstep(.55, -.15, n.y)); // 上眼皮的影子
        vec3 Rf = reflect(-V, N); float fr = .03 + .45 * pow(1. - clamp(dot(N, V), 0., 1.), 4.); vec3 ev = min(envAt(Rf, .6), vec3(3.5)); col += ev * smoothstep(.5, 2., dot(ev, vec3(.33))) * fr; // 房間的倒影
        vec3 L1 = normalize(vec3(-.45, .62, .65)); float w1 = smoothstep(.955, .968, dot(Rf, L1)); col += (skyC * 1.3 + .25) * w1 * .7; col += (skyC + .1) * smoothstep(.986, .992, dot(Rf, normalize(vec3(.5, .1, .86)))) * .3;
        gl_FragColor = vec4(col, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); m.position.set(sd * 0.071, 0.8097, 0.693).sub(HB); nodes.head_skin.add(m); return m; });
  const setCoat = id => { sCol.array.set(recolor(s.p, 3, s.c, 3, id)); sCol.needsUpdate = true; fCol.array.set(recolor(f.p, 4, f.c, 4, id)); fCol.needsUpdate = true; const c = COATS.find(c => c.id === id) || COATS[0]; EU.c1.value.set(c.eye[0]); EU.c2.value.set(c.eye[1]); }; { const c = COATS.find(c => c.id === coat) || COATS[0]; EU.c1.value.set(c.eye[0]); EU.c2.value.set(c.eye[1]); }

  // 動作
  const mixer = new THREE.AnimationMixer(root), act = {}; for (const k in D.clips) { act[k] = mixer.clipAction(D.clips[k]); act[k].setEffectiveWeight(0); act[k].play(); }
  // 每格呼叫一次:先把上一格程式改過的骨頭還原(固定不動的軌道 three 不會重寫),再更新動作;之後可以再轉頭、甩尾巴,最後呼叫 pose()
  const all = Object.values(nodes), keep = all.map(n => [n.position.clone(), n.quaternion.clone(), n.scale.clone()]);
  const animate = dt => { all.forEach((n, i) => { n.position.copy(keep[i][0]); n.quaternion.copy(keep[i][1]); n.scale.copy(keep[i][2]); }); mixer.update(dt); all.forEach((n, i) => { keep[i][0].copy(n.position); keep[i][1].copy(n.quaternion); keep[i][2].copy(n.scale); }); U.blink.value = blinkA.position.x; };
  const dispose = () => root.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
  return { root, nodes, band, collarC, bellAt, pose, animate, dispose, joints: h.joints, BN, skin, fur, eyes, setAge, U, EU, mixer, act, blinkA, setFur, setCoat };
}

/* ---------- 房間:Blender 建模,白天和晚上的光各烘焙一張貼圖,畫的時候混合;地板另外加貓的影子和窗戶的反光 ---------- */
export const ROOM = { dofT: { value: null }, dofK: { value: 0 }, detK: { value: 1 }, focus: { value: 4 }, night: LIT.nite, dusk: { value: 0 }, blobY: { value: 0 }, blob: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0.2, 0)) }, expo: { value: 1 } };
export async function loadRoom(base) {
  const raw = await new Response((await fetch(base + 'cat_room.bin')).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), n = new DataView(raw).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n)));
  const TL = new THREE.TextureLoader(), tex = u => new Promise((ok, no) => TL.load(base + u, t => { t.flipY = false; t.anisotropy = 4; ok(t); }, undefined, no)), grp = new THREE.Group();
  const [det, env] = await Promise.all([tex('cat_detail.webp'), tex('cat_env.webp')]); env.wrapS = THREE.RepeatWrapping; LIT.envT.value = env; // 布料細節:8 張直排的圖 → 貼圖陣列(各自有縮小版,不會互相滲色)
  const px = (im, w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, w, h); return x.getImageData(0, 0, w, h).data; };
  const da = new THREE.DataArrayTexture(new Uint8Array(px(det.image, 512, 4096).buffer), 512, 512, 8); da.wrapS = da.wrapT = THREE.RepeatWrapping; da.minFilter = THREE.LinearMipmapLinearFilter; da.magFilter = THREE.LinearFilter; da.generateMipmaps = true; da.anisotropy = 4; da.needsUpdate = true; det.dispose();
  { const w = 512, h = 256, d = px(env.image, w, h * 2), mk = k => { const o = new Uint16Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 4; c++) o[((h - 1 - y) * w + x) * 4 + c] = THREE.DataUtils.toHalfFloat(c === 3 ? 1 : (d[((y + k * h) * w + x) * 4 + c] / 255) ** 2 * 8); const t = new THREE.DataTexture(o, w, h, THREE.RGBAFormat, THREE.HalfFloatType); t.mapping = THREE.EquirectangularReflectionMapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }; grp.userData.env = [mk(0), mk(1)]; }
  await Promise.all(Object.entries(h.g).map(async ([g, [o, nv, ni]]) => {
    const [d, k] = await Promise.all([tex(`cat_room_${g}_day.webp`), tex(`cat_room_${g}_night.webp`)]), ge = new THREE.BufferGeometry(); let q = 4 + n + o; const al = b => { const r = q; q += b; q += (4 - (q - 4 - n) % 4) % 4; return r; }, B = (A, b, c, N) => new THREE.BufferAttribute(new A(raw, al(nv * c * b), nv * c), c, N);
    ge.setAttribute('position', B(Uint16Array, 2, 3, true)); ge.setAttribute('uv', B(Uint16Array, 2, 2, true)); ge.setAttribute('duv', B(Int16Array, 2, 2, false)); ge.setAttribute('nl', B(Int8Array, 1, 4, false)); ge.setAttribute('mt', B(Uint8Array, 1, 4, true)); ge.setIndex(new THREE.BufferAttribute(new Uint16Array(raw, al(ni * 2), ni), 1));
    const m = new THREE.Mesh(ge, new THREE.ShaderMaterial({ side: g === 'c' ? THREE.FrontSide : THREE.DoubleSide, defines: { [{ a: 'FLOOR', b: 'PROPS', c: 'WALLS' }[g]]: 1 }, uniforms: { ...LIT, ...ROOM, td: { value: d }, tn: { value: k }, det: { value: da } },
      vertexShader: 'attribute vec2 duv; attribute vec4 nl, mt; varying vec2 vU, vD; varying vec3 vW, vN, vM; flat varying float vL; void main(){ vU = uv; vD = duv / 512.; vN = nl.xyz / 127.; vL = nl.w; vM = mt.xyz; vec4 w = modelMatrix * vec4(position * 20. - 10., 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `precision highp sampler2DArray; varying vec2 vU, vD; varying vec3 vW, vN, vM; flat varying float vL; uniform sampler2D td, tn, dofT; uniform sampler2DArray det; uniform float dusk, expo, dofK, detK, focus; uniform vec4 blob[6]; uniform float blobY; uniform vec3 skyC, sunC, sunD; ${SHADOW_GLSL} ${ENV_GLSL}
        #define night nite
        const float MB[8] = float[8](.54, .60, .62, .44, .72, .82, .58, .80); // 每張細節圖的平均亮度
        vec3 win(vec3 R, float soft){ if (R.x > -.02) return vec3(0.); vec3 hp = vW + R * ((-7. - vW.x) / R.x); vec2 e = smoothstep(vec2(-.4 - soft, 2.2 - soft), vec2(-.4 + soft, 2.2 + soft), hp.zy) * (1. - smoothstep(vec2(4.6 - soft, 7.6 - soft), vec2(4.6 + soft, 7.6 + soft), hp.zy)); // 左邊的窗戶(中間有窗框)
          e.x *= 1. - .8 * (1. - smoothstep(0., .07 + soft * .5, abs(hp.z - 2.1))) * step(soft, .5); return e.x * e.y * mix(vec3(2.6, 2.8, 3.1) * mix(vec3(1.), vec3(1.15, .62, .36), dusk), vec3(.06, .1, .22), night); }
        void main(){ vec3 a = texture2D(td, vU).rgb, b = texture2D(tn, vU).rgb; a *= a * 4.; b *= b * 1.6; float lum = dot(a, vec3(.3, .6, .1)); a *= mix(vec3(1.), vec3(1.05, .74, .52), dusk);
          vec3 c = mix(a, b, night), V = cameraPosition - vW; float dist = length(V); V /= dist; vec3 N0 = normalize(vN); if (dot(N0, V) < 0. && !gl_FrontFacing) N0 = -N0;
          // 細節:法線從螢幕上的變化率換到世界方向,看它比原本的面多朝向光多少,把烘焙好的光調亮或調暗
          vec3 d = texture(det, vec3(vD, vL)).rgb; vec2 t = (d.rg * 2. - 1.) * vec2(1., -1.) * vM.x * detK; vec3 p1 = dFdx(vW), p2 = dFdy(vW); vec2 u1 = dFdx(vD), u2 = dFdy(vD); vec3 q2 = cross(p2, N0), q1 = cross(N0, p1), T = q2 * u1.x + q1 * u2.x, Bt = q2 * u1.y + q1 * u2.y; float im = inversesqrt(max(max(dot(T, T), dot(Bt, Bt)), 1e-12)); vec3 n = normalize(N0 + (T * t.x + Bt * t.y) * im * 1.1);
          vec3 L = normalize(mix(vec3(-7., 5.6, 2.1), vec3(5.6, 5.4, -1.), night) - vW + vec3(0., 1.2, 0.)); c *= clamp(1. + .85 * (dot(n, L) - dot(N0, L)), .4, 1.6) * mix(1., d.b / MB[int(vL + .5)], vM.x * .8 * detK);
          float nv = clamp(dot(N0, V), 0., 1.), fz = vM.z * pow(1. - nv, 2.5); c += c * fz * .9; // 布的細毛在邊緣發亮
          #ifdef FLOOR
            float s = shade(vW, .004, .009), lit = mix(smoothstep(.35, 1.1, lum), .35, night); c *= mix(mix(.9, .36, lit), 1., s);
            float o = 1.; for (int i = 0; i < 6; i++) { vec2 q = (vW.xz - blob[i].xy) / blob[i].z; o *= 1. - blob[i].w * exp(-dot(q, q)) * (i == 0 ? exp(-blobY * 3.) : 1.); } c *= o;
            vec3 nf = normalize(mix(N0, n, .22)), R = reflect(-V, nf); c += win(R, .45) * vM.y * (.05 + .75 * pow(1. - max(dot(nf, V), 0.), 4.)) * o;
          #endif
          #ifdef PROPS
            float s = shade(vW, .012, .009); c *= mix(.62, 1., s); vec2 q = (vW.xz - blob[0].xy) / blob[0].z; float dy = (vW.y - blobY) / .12; c *= 1. - blob[0].w * exp(-dot(q, q) - dy * dy);
            if (vM.y > .02) { vec3 nf = normalize(mix(N0, n, .6)), R = reflect(-V, nf); float f = .05 + .95 * pow(1. - max(dot(nf, V), 0.), 5.); c = mix(c, vec3(0.), vM.y * .12); c += min(envAt(R, 3.2 - vM.y * 1.5), vec3(3.)) * vM.y * mix(f * .8, .45, step(.85, vM.y)) * mix(vec3(1.), c * 2.2 + .15, step(.85, vM.y)); }
          #endif
          c *= expo;
          float cz = dofK * smoothstep(focus + .9, focus + 6., dist); if (cz > .01) { vec2 sz = vec2(textureSize(dofT, 0)), uv = gl_FragCoord.xy / (sz * 2.); float rr = cz * .017, lod = max(0., log2(rr * sz.y * .42)); vec3 h = textureLod(dofT, uv, lod).rgb; for (int i = 0; i < 9; i++) { float an = float(i) * 2.39996 + .5, rd = rr * sqrt((float(i) + .6) / 9.); h += textureLod(dofT, uv + vec2(cos(an) * sz.y / sz.x, sin(an)) * rd, lod).rgb; } c = mix(c, h / 10., smoothstep(.0, .22, cz)); } // 背景失焦:從縮小的房間圖取一圈
          gl_FragColor = vec4(c, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` })); m.name = g; m.frustumCulled = false; grp.add(m); }));
  return grp;
}

/* ---------- 影子:從太陽的方向把貓(和玩具)畫成深度圖 ---------- */
export function makeShadow(size = 1024) {
  const rt = new THREE.WebGLRenderTarget(size, size, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), cam = new THREE.OrthographicCamera(-1.7, 1.7, 1.7, -1.7, 0.1, 9); LIT.shM.value = rt.texture;
  const pk = `vec4 pk(float z){ vec4 e = fract(vec4(1., 255., 65025., 16581375.) * z); return e - e.yzww * vec4(1./255., 1./255., 1./255., 0.); }`;
  const mk = v => new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: v, fragmentShader: pk + 'void main(){ gl_FragColor = pk(gl_FragCoord.z); }' });
  const skinM = mk(`uniform mat4 dummy; ${SKIN_GLSL} void main(){ vec3 P0 = position * ${SPAN.toFixed(1)} + vec3(${LO.toFixed(1)}, ${LOY.toFixed(1)}, ${LO.toFixed(1)}) + normal * .012; gl_Position = projectionMatrix * viewMatrix * boneMat() * vec4(P0, 1.); }`.replace('uniform mat4 dummy; ', ''));
  const plain = mk('void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }');
  const sc = new THREE.Scene(); sc.matrixAutoUpdate = false; const white = new THREE.Color(1, 1, 1), old = new THREE.Color();
  return { rt, cam, render(R, cat, center, extra = []) {
    cam.position.copy(center).addScaledVector(LIT.sunD.value, 4.5); cam.lookAt(center); cam.updateMatrixWorld(); LIT.shP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    R.getClearColor(old); const oa = R.getClearAlpha(); R.setRenderTarget(rt); R.setClearColor(white, 1); R.clear(); const ac = R.autoClear; R.autoClear = false;
    const one = (m, mat) => { const p = m.parent, o = m.material, au = m.matrixAutoUpdate; m.material = mat; const kids = m.children; m.children = []; sc.children[0] = m; sc.children.length = 1; m.matrixWorldAutoUpdate = false; R.render(sc, cam); m.matrixWorldAutoUpdate = true; m.children = kids; m.material = o; m.parent = p; sc.children.length = 0; };
    skinM.uniforms = cat.U; one(cat.skin, skinM); extra.forEach(m => m.visible && one(m, plain)); R.autoClear = ac; R.setRenderTarget(null); R.setClearColor(old, oa); } };
}
