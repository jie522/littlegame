/* =========================================================
   風鰩:浮島之歌 —— 3D 畫面、操作、配樂(three.js;邏輯在 windray_core.js)
   全部即時生成,沒有外部模型:浮島網格、草浪、樹、瀑布、雲海、風鰩、風鈴塔都是程式算出來的
   畫質分三級,會看手機跑得動多少自動升降:2 = 光暈 + 影子、1 = 光暈、0 = 都關掉
   ========================================================= */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
const { REGIONS, SEA, rng, fbm, noise, edgeOf, topOf, botOf, makeFlight } = await import('./windray_core.js' + new URL(import.meta.url).search);

const PAL = [
  { top: '#2f74d8', mid: '#8cc4ee', hor: '#ffe0b0', sun: '#fff0c4', glow: '#ffb45e', dir: [-0.62, 0.34, -0.7], sea: '#ffeed6', seaD: '#5f86c8', fog: '#a9cbea', fogS: '#ffc98c', grass: ['#6fae3c', '#b6d458', '#4f8f3c'], rock: ['#b39474', '#7d6656'], leaf: ['#5fa53c', '#8cc24a', '#f0a24a'], amb: ['#bfe0ff', '#8a7a5a'], li: 3.1, am: 1.25, cloud: '#ffffff', cloudD: '#a9bfe6', exp: 0.86, fd: 0.00085, root: 57 },
  { top: '#33256e', mid: '#b0568f', hor: '#ffa07c', sun: '#ffd9a0', glow: '#ff6a5a', dir: [0.7, 0.2, -0.68], sea: '#ffb49c', seaD: '#55327e', fog: '#b87a9e', fogS: '#ffb08a', grass: ['#c25a7c', '#ef9a86', '#8a4a86'], rock: ['#8a6078', '#533e5e'], leaf: ['#e0607a', '#ffa26e', '#a45ab8'], amb: ['#e6a4d0', '#5a3a5e'], li: 2.9, am: 1.15, cloud: '#ffd8cc', cloudD: '#7f5596', exp: 0.98, fd: 0.00105, root: 54 },
  { top: '#02061a', mid: '#0a2248', hor: '#2f7488', sun: '#dcebff', glow: '#3f86b8', dir: [-0.5, 0.5, -0.72], sea: '#7fb0d8', seaD: '#0d1c40', fog: '#1d4468', fogS: '#4f90ac', grass: ['#dbe8f6', '#ffffff', '#9fbcd8'], rock: ['#5c6c8c', '#323d5a'], leaf: ['#5fa8a0', '#d6ecf4', '#3f7a8c'], amb: ['#7fa8dc', '#2a3a5c'], li: 1.75, am: 1.1, cloud: '#a8c4e4', cloudD: '#22375e', exp: 1.25, fd: 0.001, aurora: 1, root: 52 },
];
const C = h => new THREE.Color(h), V3 = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), TAU = Math.PI * 2;

/* ---------- 可以無縫重複的雜訊貼圖(RGBA 四種粗細) ---------- */
let NOISE = null;
function noiseTex() {
  if (NOISE) return NOISE;
  const N = 256, d = new Uint8Array(N * N * 4), r = rng(5);
  for (let c = 0; c < 4; c++) {
    const f = new Float32Array(N * N); let amp = 1, sum = 0;
    for (let o = 0; o < 5; o++) { const g = (4 << Math.min(c, 2)) << o; if (g > 128) break; const G = new Float32Array(g * g).map(r); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x * g / N, v = y * g / N, i = u | 0, j = v | 0, a = u - i, b = v - j, p = a * a * (3 - 2 * a), q = b * b * (3 - 2 * b), I = (i + 1) % g, J = (j + 1) % g; f[y * N + x] += ((G[j * g + i] * (1 - p) + G[j * g + I] * p) * (1 - q) + (G[J * g + i] * (1 - p) + G[J * g + I] * p) * q) * amp; } sum += amp; amp *= 0.5; }
    for (let i = 0; i < N * N; i++) d[i * 4 + c] = clamp((f[i] / sum - 0.5) * 1.7 + 0.5, 0, 1) * 255;
  }
  NOISE = new THREE.DataTexture(d, N, N); NOISE.wrapS = NOISE.wrapT = THREE.RepeatWrapping; NOISE.minFilter = THREE.LinearMipmapLinearFilter; NOISE.magFilter = THREE.LinearFilter; NOISE.generateMipmaps = true; NOISE.needsUpdate = true;
  return NOISE;
}

/* ---------- 一個區域的整個 3D 世界 ---------- */
function buildScene(ri, S) {
  const P = PAL[ri], W = S.W, scene = new THREE.Scene(), r = rng(W.R.seed + 77), sunDir = V3(...P.dir).normalize();
  const U = { t: { value: 0 }, tN: { value: noiseTex() }, sunD: { value: sunDir }, fogC: { value: C(P.fog) }, fogS: { value: C(P.fogS) }, fogK: { value: P.fd }, sunC: { value: C(P.sun) }, dusk: { value: 0 }, ray: { value: V3(0, 0, 0) }, boost: { value: 0 }, flap: { value: 0 }, bank: { value: 0 } };
  const FOG = `uniform vec3 fogC, fogS, sunD; uniform float fogK, dusk;
    vec3 airFog(vec3 c, vec3 wp){ vec3 v = wp - cameraPosition; float d = length(v), f = 1. - exp(-pow(d * fogK, 1.45)); f = max(f, (1. - smoothstep(${(SEA - 4).toFixed(1)}, ${(SEA + 62).toFixed(1)}, wp.y)) * .85);
      vec3 q = mix(fogC, fogS, pow(max(dot(v / max(d, .01), sunD), 0.), 5.)); return mix(c, q * (1. - dusk * .45), clamp(f, 0., 1.)); }`;
  const SAFE = '\n gl_FragColor.rgb = vec3(gl_FragColor.r > 0. ? min(gl_FragColor.r, 24.) : 0., gl_FragColor.g > 0. ? min(gl_FragColor.g, 24.) : 0., gl_FragColor.b > 0. ? min(gl_FragColor.b, 24.) : 0.); gl_FragColor.a = gl_FragColor.a > 0. ? min(gl_FragColor.a, 1.) : 0.;\n'; // 擋掉無效數值(NaN):只要有一個像素壞掉,光暈就會把它暈成一整片黑
  const END = SAFE + '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
  // 內建材質加上我們的大氣霧、風、細節紋理
  const patch = (m, o = {}) => {
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; uniform float t; uniform vec3 ray; uniform sampler2D tN; ' + (o.vHead || ''))
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (o.vert || ''))
        .replace('#include <project_vertex>', `#include <project_vertex>\n vec4 wP_ = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\n wP_ = instanceMatrix * wP_;\n#endif\n vWP = (modelMatrix * wP_).xyz;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; uniform float t; uniform sampler2D tN; ' + FOG + (o.fHead || ''))
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + (o.frag || ''))
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + (o.emis || ''))
        .replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb = airFog(gl_FragColor.rgb, vWP);' + SAFE + '#include <tonemapping_fragment>');
    };
    m.customProgramCacheKey = () => (o.key || 'base');
    return m;
  };
  const shader = (o) => new THREE.ShaderMaterial(Object.assign({}, o, { uniforms: Object.assign({}, U, o.uniforms || {}) }));

  // ---- 天空:漸層、太陽、星星、極光
  const sky = new THREE.Mesh(new THREE.SphereGeometry(2400, 40, 24), shader({
    side: THREE.BackSide, depthWrite: false, uniforms: { a: { value: C(P.top) }, b: { value: C(P.mid) }, c: { value: C(P.hor) }, g: { value: C(P.glow) }, au: { value: P.aurora || 0 } },
    vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 d; uniform vec3 a, b, c, g, sunC, sunD; uniform float t, dusk, au; uniform sampler2D tN;
      void main(){ vec3 n = normalize(d); float h = max(n.y, 0.), s = max(dot(n, sunD), 0.);
        vec3 k = mix(c, b, smoothstep(0., .26, h)); k = mix(k, a, smoothstep(.14, .78, h));
        k = mix(k, k * vec3(.62, .42, .66) + g * .1, dusk * .8);
        vec2 cu = n.xz / (h + .22); float ci = texture2D(tN, cu * .16 + t * .0009).r * texture2D(tN, cu * .055 - t * .0005).g; k += sunC * smoothstep(.27, .62, ci) * smoothstep(.02, .3, n.y) * .34 * (1. - au * .75);
        k += g * pow(s, 7.) * .3 + sunC * pow(s, 90.) * .4 + sunC * smoothstep(.9988, .9994, s) * 3.;
        float st = step(.9985, fract(sin(dot(floor(n * 420.), vec3(12.9, 78.2, 37.7))) * 43758.5)); k += vec3(.85, .92, 1.) * st * smoothstep(.1, .5, n.y) * max(au, dusk * .5) * (.55 + .45 * sin(t * 2. + n.x * 90.));
        if (au > 0.) { vec2 q = n.xz / (h + .12); for (int i = 0; i < 3; i++) { float f = float(i), w = texture2D(tN, vec2(q.x * .05 + f * .31 + t * .003, f * .27 + t * .002)).r, l = abs(q.y + 1.4 - f * 1.5 + (w - .5) * 6.); float v = exp(-l * 1.6) * (.4 + .6 * texture2D(tN, vec2(q.x * .32 + t * .012, f)).b); k += mix(vec3(.1, 1., .6), vec3(.5, .3, 1.), clamp(h * 1.6 + f * .15, 0., 1.)) * v * smoothstep(.05, .3, n.y) * .5; } }
        gl_FragColor = vec4(clamp(k, 0., 40.), 1.);${END} }` }));
  sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);

  // ---- 雲海:有起伏的大平面,向陽面亮、背陽面暗
  const seaG = new THREE.PlaneGeometry(4200, 4200, 110, 110); seaG.rotateX(-Math.PI / 2);
  const sea = new THREE.Mesh(seaG, shader({
    uniforms: { l: { value: C(P.sea) }, k: { value: C(P.seaD) } },
    vertexShader: `varying vec3 w; uniform sampler2D tN; uniform float t; void main(){ vec4 p = modelMatrix * vec4(position, 1.); float n = texture2D(tN, p.xz * .00062 + t * .0007).r + texture2D(tN, p.xz * .0017 - t * .0011).g * .5; p.y += (n - .75) * 88.; w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: `varying vec3 w; uniform sampler2D tN; uniform float t; uniform vec3 l, k, sunC; ${FOG}
      float H(vec2 p){ return texture2D(tN, p * .0031 + t * .0012).r * .6 + texture2D(tN, p * .0083 - t * .0016).g * .3 + texture2D(tN, p * .024 + t * .002).b * .1; }
      void main(){ float h = H(w.xz), e = H(w.xz + normalize(sunD.xz) * 16.); float s = clamp(.5 + (h - e) * 4.6 + (w.y - ${SEA.toFixed(1)}) * .014, 0., 1.); float m = smoothstep(-.05, 1.12, s * .78 + (h - .5) * .75 + .1); vec3 c = mix(k, l, m); c += sunC * pow(m, 5.) * .22; c *= 1. - dusk * .42;
        vec3 v = w - cameraPosition; float d = length(v); vec3 q = mix(fogC, fogS, pow(max(dot(v / d, sunD), 0.), 5.)) * (1. - dusk * .45); c = mix(c, q, 1. - exp(-pow(d * fogK * .72, 1.7))); gl_FragColor = vec4(c, 1.);${END} }` }));
  sea.position.y = SEA; sea.frustumCulled = false; scene.add(sea);

  // ---- 光
  const hemi = new THREE.HemisphereLight(C(P.amb[0]), C(P.amb[1]), P.am), sun = new THREE.DirectionalLight(C(P.sun), P.li);
  sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -95, right: 95, top: 95, bottom: -95, near: 10, far: 420 }); sun.shadow.bias = -0.0012; sun.shadow.normalBias = 1.2;
  scene.add(hemi, sun, sun.target);

  // ---- 浮島
  const gc = P.grass.map(C), rc = P.rock.map(C), lc = P.leaf.map(C), tmp = new THREE.Color();
  const land = patch(new THREE.MeshLambertMaterial({ vertexColors: true }), { key: 'land' + ri, frag: `{ vec3 q = vWP; float a = texture2D(tN, q.xz * .035).b, b = texture2D(tN, vec2(q.x + q.z, q.y * 1.7) * .03).g, c = texture2D(tN, q.xz * .23 + q.y * .1).a; float str = texture2D(tN, vec2((q.x - q.z) * .004, q.y * .11)).g; float wall = 1. - smoothstep(.2, .62, abs(normalize(cross(dFdx(vWP), dFdy(vWP)) + vec3(0., 1e-7, 0.)).y)); diffuseColor.rgb *= .7 + .34 * a + .24 * b + .2 * (c - .5) + wall * (str - .5) * .75; }` });
  const islands = [];
  W.isl.forEach(I => {
    const NS = Math.round(clamp(I.R * 1.5, 34, 84)), NR = Math.round(clamp(I.R * 0.42, 9, 22)), NB = 15, pos = [], col = [], idx = [], push = (x, y, z, c) => { pos.push(x, y, z); col.push(c.r, c.g, c.b); };
    const paint = (dx, dz, u) => { const n = fbm(dx * 0.05 + 20, dz * 0.05, I.s, 3), h = topOf(I, dx, dz, u) - I.y, sl = Math.abs(topOf(I, dx + 1.4, dz, u) - topOf(I, dx - 1.4, dz, u)) + Math.abs(topOf(I, dx, dz + 1.4, u) - topOf(I, dx, dz - 1.4, u)); tmp.copy(gc[0]).lerp(gc[1], clamp(n * 1.7 - 0.4 + h * 0.012, 0, 1)).lerp(gc[2], clamp(0.9 - n * 2.2, 0, 0.8)); return tmp.lerp(rc[0], clamp((sl - 2.6) * 0.55, 0, 0.9)).lerp(rc[0], u > 0.955 ? 0.55 : 0); };
    push(0, topOf(I, 0, 0, 0), 0, paint(0, 0, 0));
    for (let k = 1; k <= NR; k++) for (let j = 0; j < NS; j++) { const a = j / NS * TAU, u = Math.pow(k / NR, 0.9), d = edgeOf(I, a) * u, x = Math.cos(a) * d, z = Math.sin(a) * d; push(x, topOf(I, x, z, Math.min(u, 0.999)), z, paint(x, z, u)); }
    for (let k = 0; k < NB; k++) for (let j = 0; j < NS; j++) { const a = j / NS * TAU, u = 1 - k / NB, rg = 1 - Math.abs(fbm(Math.cos(a) * 3.2 + 9, Math.sin(a) * 3.2 + k * 0.16, I.s + 31, 3) * 2 - 1), d = edgeOf(I, a) * (u + (k ? (rg - 0.62) * 0.34 * Math.sin(Math.PI * Math.min(1, k / NB + 0.12)) + (k % 3 === 0 ? 0.035 : -0.012) : 0.012)), x = Math.cos(a) * d, z = Math.sin(a) * d, st = noise(k * 2.1 + noise(a * 3, 1, I.s) * 2, 4, I.s + 8); push(x, botOf(I, x, z, Math.min(u, 0.999)) + (k ? 0 : 0.6), z, tmp.copy(rc[0]).lerp(rc[1], clamp(st * 0.75 + k / NB * 0.5 + (0.7 - rg) * 1.1, 0, 1)).multiplyScalar(k % 3 === 0 ? 1.14 : 0.94)); }
    push(0, botOf(I, 0, 0, 0), 0, rc[1]);
    for (let j = 0; j < NS; j++) idx.push(0, 1 + (j + 1) % NS, 1 + j);
    const rows = NR + NB; for (let k = 0; k < rows - 1; k++) for (let j = 0; j < NS; j++) { const a = 1 + k * NS + j, b = 1 + k * NS + (j + 1) % NS, c = a + NS, d = b + NS; idx.push(a, b, c, b, d, c); }
    const last = 1 + rows * NS, o = 1 + (rows - 1) * NS; for (let j = 0; j < NS; j++) idx.push(o + j, o + (j + 1) % NS, last);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, land); m.position.set(I.x, 0, I.z); m.castShadow = m.receiveShadow = true; scene.add(m); islands.push(m);
  });

  // ---- 草、樹:每座島依面積灑,風吹會動;風鰩低空掠過時草會往兩邊倒
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), scl = V3(1, 1, 1), p3 = V3(0, 0, 0);
  const tri = (list) => { const p = [], c = [], n = []; list.forEach(([a, b, d, c0, c1]) => { [a, b, d].forEach((v, i) => { p.push(...v); const q = i === 2 ? c1 : c0; c.push(q.r, q.g, q.b); n.push(0, 1, 0); }); }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); return g; };
  const blades = []; for (let i = 0; i < 7; i++) { const a = i * 2.4, x = Math.cos(a) * 0.75 * (i / 7 + 0.2), z = Math.sin(a) * 0.75 * (i / 7 + 0.2), w = 0.13, h = 0.85 + (i % 3) * 0.38, b = a * 1.7; blades.push([[x - Math.cos(b) * w, 0, z - Math.sin(b) * w], [x + Math.cos(b) * w, 0, z + Math.sin(b) * w], [x + Math.cos(a) * 0.32, h, z + Math.sin(a) * 0.32], C('#8a8a8a'), C('#ffffff')]); }
  const spots = (I, n, u1, u0 = 0) => { const o = []; for (let i = 0; i < n; i++) { const a = r() * TAU, u = u0 + Math.sqrt(r()) * (u1 - u0), d = edgeOf(I, a) * u, x = Math.cos(a) * d, z = Math.sin(a) * d; o.push([x, topOf(I, x, z, u), z, u]); } return o; };
  const inst = (geo, mat, list, shadow) => { const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length)); list.forEach((q, i) => { E.set(q.rx || 0, q.ry || 0, q.rz || 0); Q.setFromEuler(E); M.compose(p3.set(q.x, q.y, q.z), Q, scl.setScalar(q.s)); m.setMatrixAt(i, M); if (q.c) m.setColorAt(i, q.c); }); m.count = list.length; m.castShadow = !!shadow; m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return m; };
  const grass = [], trees = [[], [], []], stones = [];
  W.isl.forEach(I => {
    spots(I, Math.round(I.R * I.R * 0.2), 0.95).forEach(([x, y, z]) => { const n = fbm(x * 0.05 + 20, z * 0.05, I.s, 3); if (n > 0.3) grass.push({ x: I.x + x, y: y - 0.1, z: I.z + z, ry: r() * 6, s: 0.8 + r() * 1.1, c: C('#fff').copy(gc[0]).lerp(gc[1], r()).multiplyScalar(1.15) }); });
    const kind = Math.floor(noise(I.s, 1, 3) * 3);
    spots(I, Math.round(I.R * I.R * 0.0125), 0.84, I.bell ? 0.42 : I.hub ? 0.4 : 0).forEach(([x, y, z]) => { if (fbm(x * 0.03, z * 0.03, I.s + 5, 2) > 0.38) trees[r() < 0.75 ? kind : (kind + 1) % 3].push({ x: I.x + x, y: y - 0.3, z: I.z + z, ry: r() * 6, rz: (r() - 0.5) * 0.12, s: 0.75 + r() * 0.85 }); });
    spots(I, Math.round(I.R * 0.3), 0.97, 0.3).forEach(([x, y, z]) => stones.push({ x: I.x + x, y, z: I.z + z, rx: r() * 6, ry: r() * 6, s: 0.5 + r() * r() * 3.2 }));
  });
  const wind = 'float gz = position.y; float w1 = texture2D(tN, instanceMatrix[3].xz * .006 + t * .06).r - .45; transformed.x += w1 * 1.5 * gz; transformed.z += w1 * .8 * gz; vec3 off = instanceMatrix[3].xyz - ray; float dd = length(off); float pu = (1. - smoothstep(2., 15., dd)) * gz; transformed.xz += normalize(off.xz + .001) * pu * 1.3; transformed.y -= pu * .5;';
  const grassM = inst(tri(blades), patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { key: 'grass', vert: wind }), grass);
  const blob = (x, y, z, s, sy, c, seed) => { const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position, k = []; for (let i = 0; i < p.count; i++) { const f = 0.8 + 0.42 * fbm(p.getX(i) * 1.6 + 9, p.getY(i) * 1.6 + p.getZ(i) * 1.3 + 9, seed, 2), yy = p.getY(i), q = tmp.copy(c).multiplyScalar(0.62 + 0.45 * (yy * 0.5 + 0.5)); p.setXYZ(i, x + p.getX(i) * s * f, y + yy * s * sy * f, z + p.getZ(i) * s * f); k.push(q.r, q.g, q.b); } g.setAttribute('color', new THREE.Float32BufferAttribute(k, 3)); g.deleteAttribute('uv'); g.computeVertexNormals(); return g; };
  const trunk = (h, a, b, c) => { const g = new THREE.CylinderGeometry(a, b, h, 6, 3).toNonIndexed(); g.translate(0, h / 2, 0); const p = g.attributes.position, k = []; for (let i = 0; i < p.count; i++) { const y = p.getY(i) / h; p.setX(i, p.getX(i) + Math.sin(y * 2.2) * h * 0.09); k.push(c.r, c.g, c.b); } g.setAttribute('color', new THREE.Float32BufferAttribute(k, 3)); g.deleteAttribute('uv'); g.computeVertexNormals(); return g; };
  const bark = rc[1].clone().lerp(C('#6b4a34'), 0.5);
  const treeG = [
    mergeGeometries([trunk(4.4, 0.24, 0.46, bark), blob(0.4, 5.6, 0, 2.3, 0.8, lc[0], 1), blob(-1.1, 4.7, 0.7, 1.5, 0.8, lc[1], 2), blob(1.5, 4.9, -0.6, 1.4, 0.8, lc[0], 3)]),
    mergeGeometries([trunk(6.4, 0.2, 0.4, bark), blob(0.6, 3.6, 0, 1.75, 0.42, lc[1], 4), blob(0.6, 5.1, 0, 1.4, 0.45, lc[0], 5), blob(0.55, 6.5, 0, 0.95, 0.6, lc[1], 6)]),
    mergeGeometries([trunk(5.2, 0.18, 0.5, bark), blob(0.5, 6, 0, 2.9, 0.34, lc[2], 7), blob(0.2, 4.4, 0.9, 1.5, 0.36, lc[2], 8)]),
  ];
  const treeMat = patch(new THREE.MeshLambertMaterial({ vertexColors: true }), { key: 'tree', vert: 'float tw = max(position.y - 2., 0.); float w2 = texture2D(tN, instanceMatrix[3].xz * .004 + t * .035).g - .5; transformed.x += w2 * tw * .28 + sin(t * 2.4 + position.y * 2. + instanceMatrix[3].x) * .02 * tw;' });
  const treeMs = treeG.map((g, i) => inst(g, treeMat, trees[i], true));
  const sg = new THREE.IcosahedronGeometry(1, 1); { const p = sg.attributes.position, k = []; for (let i = 0; i < p.count; i++) { const f = 0.75 + 0.5 * noise(p.getX(i) * 2 + 9, p.getY(i) * 2 + p.getZ(i) + 9, 4); p.setXYZ(i, p.getX(i) * f * 1.2, p.getY(i) * f * 0.8, p.getZ(i) * f); k.push(rc[0].r, rc[0].g, rc[0].b); } sg.setAttribute('color', new THREE.Float32BufferAttribute(k, 3)); sg.computeVertexNormals(); }
  inst(sg, land, stones, true);

  // ---- 瀑布:從島邊掉下去,越下面越散
  const falls = W.isl.filter(I => I.R > 30).slice(0, 9).map(I => { const a = r() * TAU, e = edgeOf(I, a), w = 3.5 + r() * 4, h = 75, g = new THREE.PlaneGeometry(w, h, 6, 18); g.translate(0, -h / 2, 0); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = -p.getY(i) / h; p.setX(i, p.getX(i) * (1 + k * 1.6)); p.setZ(i, 3.4 * Math.sqrt(k) + Math.cos(p.getX(i)) * 0.4); } g.rotateY(Math.PI / 2 - a); g.translate(I.x + Math.cos(a) * (e - 0.4), topOf(I, Math.cos(a) * e, Math.sin(a) * e, 0.99) + 0.3, I.z + Math.sin(a) * (e - 0.4)); return g; });
  if (falls.length) scene.add(Object.assign(new THREE.Mesh(mergeGeometries(falls), shader({ transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'varying vec2 u; varying vec3 w; void main(){ u = uv; w = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec2 u; varying vec3 w; uniform sampler2D tN; uniform float t; uniform vec3 sunC; ${FOG} void main(){ float n = texture2D(tN, vec2(u.x * .55, u.y * 1.1 + t * .42)).b * .6 + texture2D(tN, vec2(u.x * 1.3 + .3, u.y * 2.1 + t * .66)).a * .55; float e = smoothstep(0., .22, u.x) * smoothstep(1., .78, u.x); float al = smoothstep(.42 - u.y * .25, .85, n) * e * smoothstep(0., .5, u.y); vec3 c = airFog(mix(vec3(.62, .82, .95), sunC, .45) * (1. - dusk * .4), w); gl_FragColor = vec4(c, al * .85);${END} }` })), { renderOrder: 2, frustumCulled: false }));

  // ---- 雲朵、雷雲:永遠面向鏡頭的柔軟雲團
  const puff = (list, a, b, op) => { const g = new THREE.InstancedBufferGeometry(); g.index = new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 2, 1, 3]), 1); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); g.setAttribute('i', new THREE.InstancedBufferAttribute(new Float32Array(list.flat()), 4)); g.instanceCount = list.length;
    const m = new THREE.Mesh(g, shader({ transparent: true, depthWrite: false, uniforms: { ca: { value: C(a) }, cb: { value: C(b) }, op: { value: op }, fl: { value: 0 }, mv: { value: V3(0, 0, 0) } },
      vertexShader: 'attribute vec4 i; uniform vec3 mv; varying vec2 u; varying vec3 w; varying float s; void main(){ u = position.xy; s = i.w; vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), p = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); w = i.xyz + mv + (r * u.x * 1.35 + p * u.y) * i.w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }',
      fragmentShader: `varying vec2 u; varying vec3 w; varying float s; uniform vec3 ca, cb; uniform float op, t, fl; uniform sampler2D tN; ${FOG} void main(){ float n = texture2D(tN, u * .19 + s * .37 + t * .002).r * .65 + texture2D(tN, u * .46 + s * .71 - t * .003).g * .35; float a = smoothstep(1., .12, length(u) + (n - .5) * 1.15); float l = clamp(.5 + dot(u, normalize((viewMatrix * vec4(sunD, 0.)).xy + .001)) * .42 + (n - .5) * .9, 0., 1.); vec3 c = mix(cb, ca, l) * (1. - dusk * .42) + vec3(.75, .85, 1.) * fl * smoothstep(.3, .8, n) * 2.2; float d = distance(w, cameraPosition); gl_FragColor = vec4(airFog(c, w), a * op * smoothstep(4., 38., d));${END} }` }));
    m.frustumCulled = false; m.renderOrder = 3; scene.add(m); return m; };
  const cl = []; for (let k = 0; k < 46; k++) { const a = r() * TAU, d = 130 + Math.sqrt(r()) * 950, x = Math.cos(a) * d, z = Math.sin(a) * d, y = r() < 0.6 ? SEA + 25 + r() * 60 : 60 + r() * 220, s = 14 + r() * 24; for (let j = 0; j < 6; j++) cl.push([x + (r() - 0.5) * s * 3.4, y + (r() - 0.5) * s * 0.55, z + (r() - 0.5) * s * 2.2, s * (0.6 + r() * 0.7)]); }
  puff(cl, P.cloud, P.cloudD, 0.62);
  const storms = W.storms.map(() => { const l = []; for (let j = 0; j < 11; j++) l.push([(r() - 0.5) * 30, (r() - 0.5) * 16, (r() - 0.5) * 30, 11 + r() * 9]); return puff(l, '#8a84a8', '#1c1a34', 0.85); });

  // ---- 光種、風環、上升氣流
  const seedG = new THREE.InstancedBufferGeometry(); seedG.index = new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 2, 1, 3]), 1); seedG.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3));
  const seedA = new THREE.InstancedBufferAttribute(new Float32Array(W.seeds.length * 4), 4); seedA.setUsage(THREE.DynamicDrawUsage); seedG.setAttribute('i', seedA); seedG.instanceCount = W.seeds.length;
  const seeds = new THREE.Mesh(seedG, shader({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute vec4 i; uniform float t; varying vec2 u; varying float s; void main(){ u = position.xy; s = i.x * 3.1 + i.z; vec4 v = viewMatrix * vec4(i.xyz + vec3(0., sin(t * 2. + s) * .5, 0.), 1.); float z = max(1., -v.z / 90.); v.xy += u * i.w * 2.9 * z; gl_Position = projectionMatrix * v; }', fragmentShader: `varying vec2 u; varying float s; uniform float t; void main(){ float d = length(u), a = atan(u.y, u.x) + t * .7 + s; float core = smoothstep(.16, .05, d) * 1.5, halo = exp(-d * 4.6) * 1.25, ray = pow(abs(cos(a * 2.)), 26.) * exp(-d * 4.2) * 1.5; vec3 c = mix(vec3(1., .58, .12), vec3(1., .82, .3), .5 + .5 * sin(s + t)); gl_FragColor = vec4((c * (halo + ray) + vec3(1., .97, .85) * core) * smoothstep(1., .7, d), 1.);${END} }` }));
  seeds.frustumCulled = false; seeds.renderOrder = 5; scene.add(seeds);
  const syncSeeds = () => { W.seeds.forEach((s, i) => seedA.setXYZW(i, s.x, s.y, s.z, s.got ? 0 : 1)); seedA.needsUpdate = true; };
  const ringG = new THREE.TorusGeometry(9.6, 0.62, 10, 64), rings = W.rings.map(q => { const m = new THREE.Mesh(ringG, shader({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { on: { value: 0 }, gc: { value: C(P.glow) } }, vertexShader: 'varying vec2 u; varying vec3 n; uniform float t, on; void main(){ u = uv; vec3 p = position + normal * (sin(uv.x * 37.7 + t * 5.) * .28 + on * 1.4); n = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }', fragmentShader: `varying vec2 u; varying vec3 n; uniform float t, on; uniform vec3 gc; void main(){ float s = .5 + .5 * sin(u.x * 56. - t * 7. + sin(u.y * 6.28) * 2.); float f = 1. - abs(n.z); gl_FragColor = vec4(mix(vec3(.1, .85, .8), vec3(.75, 1., .95), s * .7) * (.18 + s * .8 + f * .4 + on * 3.), 1.);${END} }` })); m.position.set(q.x, q.y, q.z); m.rotation.y = -q.yaw; m.renderOrder = 4; scene.add(m); return m; });
  { const p = [], k = []; W.drafts.forEach(d => { for (let i = 0; i < 80; i++) { p.push(d.x, -40, d.z); k.push(r() * TAU, 3 + r() * d.r * 0.9, r(), 0.6 + r()); } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('k', new THREE.Float32BufferAttribute(k, 4)); const m = new THREE.Points(g, shader({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute vec4 k; uniform float t; varying float a; void main(){ float h = fract(k.z + t * .075 * k.w); vec3 p = position + vec3(cos(k.x + t * .9 + h * 9.) * k.y, h * 275., sin(k.x + t * .9 + h * 9.) * k.y); a = smoothstep(0., .1, h) * smoothstep(1., .75, h); vec4 v = viewMatrix * vec4(p, 1.); gl_PointSize = clamp(780. / -v.z, 1.5, 15.); gl_Position = projectionMatrix * v; }', fragmentShader: `varying float a; uniform vec3 sunC; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(mix(sunC, vec3(.6, .95, 1.), .5) * a * smoothstep(1., 0., d) * .85, 1.);${END} }` })); m.frustumCulled = false; m.renderOrder = 4; scene.add(m); }

  // ---- 風鈴塔:石拱門 + 大風鈴 + 沖天的光柱
  const stoneM = patch(new THREE.MeshStandardMaterial({ color: C(P.rock[0]).lerp(C('#e8dcc8'), 0.55), roughness: 0.85 }), { key: 'stone', frag: '{ diffuseColor.rgb *= .72 + .5 * texture2D(tN, vec2(vWP.x + vWP.z, vWP.y) * .09).b; }' });
  const archG = (() => { const a = []; const T = new THREE.TorusGeometry(13, 1.7, 9, 36, Math.PI); T.translate(0, 12, 0); a.push(T); for (const s of [-1, 1]) { const c = new THREE.CylinderGeometry(1.7, 2.5, 15, 10); c.translate(s * 13, 4.6, 0); a.push(c); for (const y of [0, 5.5, 11]) { const k = new THREE.CylinderGeometry(2.7, 2.9, 1.1, 10); k.translate(s * 13, y, 0); a.push(k); } } const b = new THREE.CylinderGeometry(19, 21, 2.2, 40); b.translate(0, -1.7, 0); a.push(b); const c = new THREE.CylinderGeometry(9, 9.6, 1, 32); c.translate(0, -0.3, 0); a.push(c); return mergeGeometries(a.map(g => g.toNonIndexed())); })();
  const bellG = new THREE.LatheGeometry([[0, 5.4], [0.7, 5.3], [1.5, 4.7], [2, 3.6], [2.3, 2.2], [2.9, 0.9], [3.7, 0.1], [3.5, -0.2], [2.7, 0.5], [2, 2], [0, 3.6]].map(p => new THREE.Vector2(...p)), 32);
  const bells = W.bells.map(I => {
    const y = I.gy - 12, g = new THREE.Group(); g.position.set(I.x, y, I.z); g.rotation.y = r() * Math.PI;
    const arch = new THREE.Mesh(archG, stoneM); arch.castShadow = arch.receiveShadow = true;
    const mat = patch(new THREE.MeshStandardMaterial({ color: C('#d79a3c'), metalness: 0.75, roughness: 0.32, emissive: C('#ffb84a'), emissiveIntensity: 0.12 }), { key: 'bell' });
    const hang = new THREE.Group(); hang.position.y = 24.6; const bell = new THREE.Mesh(bellG, mat); bell.position.y = -8; bell.castShadow = true; const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 3.4, 6), stoneM); rope.position.y = -1.6; const clap = new THREE.Mesh(new THREE.SphereGeometry(0.85, 14, 10), mat); clap.position.y = -8.6; hang.add(bell, rope, clap);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 5.4, 420, 24, 1, true), shader({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { on: { value: 0 }, bc: { value: C('#ffd890') } }, vertexShader: 'varying vec2 u; varying vec3 n, v; void main(){ u = uv; n = normalize(normalMatrix * normal); vec4 q = modelViewMatrix * vec4(position, 1.); v = normalize(q.xyz); gl_Position = projectionMatrix * q; }', fragmentShader: `varying vec2 u; varying vec3 n, v; uniform float t, on; uniform vec3 bc; uniform sampler2D tN; void main(){ float f = pow(abs(dot(n, v)), 2.2); float s = .55 + .6 * texture2D(tN, vec2(u.x * 2., u.y * 1.4 - t * .05)).b; vec3 c = mix(bc * .5, vec3(.5, 1., .85), on); gl_FragColor = vec4(c * f * s * pow(max(1. - u.y, 0.), 1.7) * (.42 + on * .6), 1.);${END} }` })); beam.position.y = 12 + 210; beam.renderOrder = 4; beam.frustumCulled = false;
    g.add(arch, hang, beam); scene.add(g); return { I, g, hang, mat, beam, sw: 0, on: 0 };
  });

  // ---- 遠處的鳥群
  const birdG = tri([[[0, 0, -0.5], [0, 0, 0.45], [-1.5, 0, 0.1], C('#333'), C('#555')], [[0, 0, 0.45], [0, 0, -0.5], [1.5, 0, 0.1], C('#333'), C('#555')]]);
  const birdL = []; for (let i = 0; i < 44; i++) birdL.push({ x: 0, y: 0, z: 0, s: 1, k: Math.floor(i / 11), o: [(r() - 0.5) * 26, (r() - 0.5) * 9, (r() - 0.5) * 26], c: C(ri === 2 ? '#dfeaff' : '#4a4456') });
  const birds = inst(birdG, patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { key: 'bird', vert: 'transformed.y += abs(position.x) * sin(t * 9. + instanceMatrix[3].x * .4) * .55;' }), birdL); birds.receiveShadow = false;

  // ---- 風鰩本體:翅膀拍動在頂點著色器裡算,身上的光紋隨連擊和衝刺變亮
  const ray = new THREE.Group(), NU = 46, NV = 16, rp = [], ru = [], rs = [], rx = [];
  for (const side of [1, -1]) for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) { const u = i / NU * 2 - 1, s = Math.abs(u), v = j / NV, le = -2.5 + 3.5 * Math.pow(s, 1.55) - 0.35 * Math.exp(-Math.pow((s - 0.17) * 9, 2)), ch = 4.5 * (1 - Math.pow(s, 1.9)) + 0.12 + 0.5 * Math.exp(-s * s * 30), th = 0.78 * Math.pow(1 - s, 1.35) * Math.pow(Math.sin(Math.PI * Math.pow(v, 0.72)), 0.85); rp.push(u * 5, th * (side > 0 ? 1 : 0.5) * side + 0.14 * (1 - s), le + ch * v); ru.push(u, v); rs.push(side); }
  const row = NV + 1, sheet = (NU + 1) * row; for (let q = 0; q < 2; q++) for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = q * sheet + i * row + j, b = a + row; if (q) rx.push(a, b, a + 1, b, b + 1, a + 1); else rx.push(a, a + 1, b, b, a + 1, b + 1); }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(ru, 2)); rg.setAttribute('sd', new THREE.Float32BufferAttribute(rs, 1)); rg.setIndex(rx); rg.computeVertexNormals();
  const FLAP = 'float fs = abs(uv.x); float fy = sin(flap - fs * 2.1) * 1.5 * pow(fs, 1.7) + bank * uv.x * .7 * fs; transformed.y += fy; transformed.x *= 1. - .1 * fs * abs(sin(flap - fs * 2.1)); transformed.y += sin(t * 3. + position.z * 1.1) * .07 * (1. - fs);';
  const rayM = patch(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.42, metalness: 0.05, side: THREE.DoubleSide }), { key: 'ray', vHead: 'attribute float sd; varying vec2 vR; varying float vS; uniform float flap, bank;', vert: FLAP + ' vR = uv; vS = sd;', fHead: 'varying vec2 vR; varying float vS; uniform float boost;',
    frag: `{ float s = abs(vR.x); vec3 up = mix(vec3(.02, .10, .24), vec3(.03, .42, .55), smoothstep(.05, .75, s)); up = mix(up, vec3(1., .55, .2), smoothstep(.7, 1.02, s + (vR.y - .5) * .12)); vec3 lo = mix(vec3(.93, .9, .82), vec3(.35, .75, .8), smoothstep(.2, .95, s)); diffuseColor.rgb = mix(lo, up, step(0., vS)); }`,
    emis: `{ float s = abs(vR.x), v = vR.y; float ln = exp(-pow((v - .34 - s * .2) * 26., 2.)) * smoothstep(.95, .2, s) + exp(-pow((v - .62 - s * .05) * 30., 2.)) * smoothstep(.75, .15, s); vec2 g = vec2(s * 15., v * 9.); float dt = smoothstep(.3, .1, length(fract(g) - .5)) * step(.55, fract(sin(dot(floor(g), vec2(12.9, 78.2))) * 43758.5)) * smoothstep(.08, .3, s) * smoothstep(1., .6, s) * smoothstep(.98, .7, v); float pu = .6 + .4 * sin(t * 3. - s * 9.); float e = smoothstep(.93, 1., s) + smoothstep(.96, 1., v) * .6; vec3 gl = mix(vec3(.25, 1., .85), vec3(1., .72, .3), smoothstep(.35, 1., s)); totalEmissiveRadiance += gl * (ln * pu * 1.5 + dt * pu * 1.3 + e * .5) * (.75 + boost * 2.4) * (.35 + .65 * step(0., vS)); vec3 vd = normalize(cameraPosition - vWP); totalEmissiveRadiance += vec3(.3, .65, .9) * pow(max(0., 1. - abs(dot(vd, normalize(cross(dFdx(vWP), dFdy(vWP)) + vec3(0., 1e-7, 0.))))), 3.) * .35; }` });
  const body = new THREE.Mesh(rg, rayM); body.castShadow = true; body.frustumCulled = false; ray.add(body);
  const eyeM = new THREE.MeshBasicMaterial({ color: C('#fff4c8').multiplyScalar(2.2) }), hornM = patch(new THREE.MeshStandardMaterial({ color: '#0f4a66', roughness: 0.5 }), { key: 'horn' });
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), eyeM); e.position.set(s * 1.02, 0.42, -2.15); ray.add(e); const h = new THREE.Mesh(new THREE.ConeGeometry(0.26, 1.35, 10), hornM); h.scale.z = 0.5; h.position.set(s * 0.72, 0.14, -3.2); h.rotation.set(-Math.PI / 2 + 0.12, 0, s * 0.18); ray.add(h); }
  scene.add(ray);
  // 三條飄帶尾巴 + 翼尖氣流:用歷史位置拉出來的帶子
  const ribbon = (n, w, col, add) => { const g = new THREE.BufferGeometry(), p = new Float32Array(n * 6), a = new Float32Array(n * 2), id = []; for (let i = 0; i < n; i++) { a[i * 2] = a[i * 2 + 1] = i / (n - 1); if (i < n - 1) id.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); } g.setAttribute('position', new THREE.BufferAttribute(p, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('a', new THREE.BufferAttribute(a, 1)); g.setIndex(id);
    const m = new THREE.Mesh(g, shader({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { c: { value: C(col) }, op: { value: 1 } }, vertexShader: 'attribute float a; varying float k; void main(){ k = a; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: `varying float k; uniform vec3 c; uniform float op, t, boost; void main(){ float f = max(1. - k, 0.); gl_FragColor = vec4(c * (.75 + .5 * sin(k * 18. - t * 7.) + boost * 1.2), pow(f, 1.3) * op);${END} }` })); m.frustumCulled = false; m.renderOrder = 6; scene.add(m); return { m, p, g, n, w, h: null }; };
  const tails = [ribbon(40, 0.11, '#ff9a3c'), ribbon(32, 0.06, '#3fe8cc'), ribbon(32, 0.06, '#3fe8cc')], wakes = [ribbon(26, 0.14, '#e8fbff', true), ribbon(26, 0.14, '#e8fbff', true)];
  // 收集、敲鐘時的粒子(固定數量循環使用)
  const NP = 420, pp = new Float32Array(NP * 3), pv = new Float32Array(NP * 3), pl = new Float32Array(NP), pc = new Float32Array(NP * 3); let pi = 0; const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pp, 3)); pg.setAttribute('l', new THREE.BufferAttribute(pl, 1)); pg.setAttribute('c', new THREE.BufferAttribute(pc, 3));
  const pts = new THREE.Points(pg, shader({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute float l; attribute vec3 c; varying float k; varying vec3 q; void main(){ k = l; q = c; vec4 v = viewMatrix * vec4(position, 1.); gl_PointSize = l > 0. ? clamp(420. * l / -v.z, 1., 34.) : 0.; gl_Position = projectionMatrix * v; }', fragmentShader: `varying float k; varying vec3 q; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(q * smoothstep(1., 0., d) * k * 2., 1.);${END} }` })); pts.frustumCulled = false; pts.renderOrder = 7; scene.add(pts);
  const spray = (x, y, z, n, col, v, life = 1) => { const c = C(col); for (let i = 0; i < n; i++) { const a = r() * TAU, b = Math.acos(2 * r() - 1), s = v * (0.35 + r() * 0.8), j = pi++ % NP; pp.set([x, y, z], j * 3); pv.set([Math.sin(b) * Math.cos(a) * s, Math.cos(b) * s, Math.sin(b) * Math.sin(a) * s], j * 3); pl[j] = life * (0.6 + r() * 0.6); pc.set([c.r, c.g, c.b], j * 3); } };
  // 風速線
  const NL = 70, lp = new Float32Array(NL * 6), lk = Array.from({ length: NL }, () => V3((r() - 0.5) * 90, (r() - 0.5) * 60, (r() - 0.5) * 140)), lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(lp, 3).setUsage(THREE.DynamicDrawUsage)); const lm = new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false }), lines = new THREE.LineSegments(lg, lm); lines.frustumCulled = false; lines.renderOrder = 8; scene.add(lines);

  const up = V3(0, 1, 0), v1 = V3(0, 0, 0), v2 = V3(0, 0, 0), v3 = V3(0, 0, 0), fwd = V3(0, 0, -1);
  const trail = (q, head, dt, cam, stiff) => { if (!q.h) q.h = Array.from({ length: q.n }, () => head.clone()); q.h[0].copy(head); const seg = stiff; for (let i = 1; i < q.n; i++) { const a = q.h[i - 1], b = q.h[i]; b.y += Math.sin(U.t.value * 4 - i * 0.55) * 0.012 * i * (seg < 1 ? 1 : 0); v1.subVectors(b, a); const l = v1.length(); if (l > seg) b.copy(a).addScaledVector(v1, seg / l); } for (let i = 0; i < q.n; i++) { const a = q.h[i], b = q.h[Math.min(q.n - 1, i + 1)], c = q.h[Math.max(0, i - 1)]; v1.subVectors(b, c); v2.subVectors(cam.position, a); v3.crossVectors(v1, v2).normalize().multiplyScalar(q.w * (1 - i / q.n * 0.75)); q.p.set([a.x + v3.x, a.y + v3.y, a.z + v3.z, a.x - v3.x, a.y - v3.y, a.z - v3.z], i * 6); } q.g.attributes.position.needsUpdate = true; };
  const w = { scene, U, ray, sun, spray, bells, rings, syncSeeds, P, sky, sea, grassM, treeMs, flapV: 0, glow: 0 };
  w.update = (dt, cam) => {
    U.t.value += dt; const t = U.t.value;
    ray.position.set(S.x, S.y, S.z); ray.rotation.set(S.pitch * 0.9, -S.yaw, -S.roll * 0.85, 'YXZ'); ray.updateMatrixWorld();
    const climb = clamp(S.pitch * 2 + (S.boost ? 1.2 : 0) + 0.35, 0.12, 2); w.flapV += (climb * 4.4 - w.flapV) * Math.min(1, dt * 3); U.flap.value += w.flapV * dt; U.bank.value = S.sx; w.glow += ((S.boost ? 1 : 0) + Math.min(1, S.combo / 14) * 0.6 + (S.near < 7.5 ? 0.35 : 0) - w.glow) * Math.min(1, dt * 5); U.boost.value = w.glow; U.ray.value.copy(ray.position);
    tails.forEach((q, i) => trail(q, v3.set([0, -0.5, 0.5][i], 0.1, 1.9).applyMatrix4(ray.matrixWorld).clone(), dt, cam, i ? 0.4 : 0.42));
    wakes.forEach((q, i) => { q.m.material.uniforms.op.value = clamp((S.v - 40) / 34, 0, 1) * 0.7 + Math.abs(S.sx) * 0.18; const fl = Math.sin(U.flap.value - 2.1) * 1.5; trail(q, v3.set((i ? 1 : -1) * 4.8, fl, 1.1).applyMatrix4(ray.matrixWorld).clone(), dt, cam, 1.5); });
    for (let j = 0; j < NP; j++) if (pl[j] > 0) { pl[j] -= dt * 0.9; for (let k = 0; k < 3; k++) { pp[j * 3 + k] += pv[j * 3 + k] * dt; pv[j * 3 + k] *= 1 - 1.5 * dt; } } pg.attributes.position.needsUpdate = pg.attributes.l.needsUpdate = pg.attributes.c.needsUpdate = true;
    lm.opacity = clamp((S.v - 46) / 60, 0, 0.42); if (lm.opacity > 0.01) { fwd.set(Math.sin(S.yaw) * Math.cos(S.pitch), Math.sin(S.pitch), -Math.cos(S.yaw) * Math.cos(S.pitch)); lk.forEach((q, i) => { v1.subVectors(q, cam.position); if (v1.dot(fwd) < -8 || v1.lengthSq() > 9000) { v2.set((r() - 0.5) * 80, (r() - 0.5) * 60, (r() - 0.5) * 20).addScaledVector(fwd, 65); q.copy(cam.position).add(v2); } const l = S.v * 0.055; lp.set([q.x, q.y, q.z, q.x + fwd.x * l, q.y + fwd.y * l, q.z + fwd.z * l], i * 6); }); lg.attributes.position.needsUpdate = true; }
    bells.forEach(b => { b.on += ((b.I.lit ? 1 : 0) - b.on) * Math.min(1, dt * 1.6); b.sw = Math.max(0, b.sw - dt * 0.16); b.hang.rotation.x = Math.sin(t * 5.2) * (0.04 + b.sw * 0.55); b.mat.emissiveIntensity = 0.12 + b.on * 1.1 + b.sw * 0.8; b.beam.material.uniforms.on.value = b.on; });
    rings.forEach((m, i) => { const q = W.rings[i]; m.rotation.z = t * 0.5; const u = m.material.uniforms.on; u.value = q.cd > 4 ? 1 - (5 - q.cd) : 0; m.visible = !(q.cd > 0 && q.cd < 4); });
    storms.forEach((m, i) => { const q = W.storms[i]; m.material.uniforms.mv.value.set(q.x, q.y, q.z); if (q.zap < 0) { q.zap = 1.5 + r() * 4; q.flash = 0.7; } q.flash = Math.max(0, (q.flash || 0) - dt * 2.4); m.material.uniforms.fl.value = q.flash * (Math.sin(t * 60) > -0.2 ? 1 : 0.2); });
    birdL.forEach((b, i) => { const k = b.k, a = t * 0.055 * (k % 2 ? 1 : -1) + k * 1.6, d = 150 + k * 85, x = Math.cos(a) * d + b.o[0], z = Math.sin(a) * d + b.o[2]; E.set(0, -a + (k % 2 ? Math.PI : 0), 0); Q.setFromEuler(E); M.compose(p3.set(x, 95 + k * 24 + b.o[1] + Math.sin(t + i) * 2, z), Q, scl.setScalar(1.1)); birds.setMatrixAt(i, M); }); birds.instanceMatrix.needsUpdate = true;
    sky.position.copy(cam.position); sea.position.x = Math.round(cam.position.x / 38) * 38; sea.position.z = Math.round(cam.position.z / 38) * 38;
    const du = S.free ? 0 : clamp(1 - S.left / 60, 0, 1) * (S.over === 'win' ? 0 : 1); U.dusk.value += (du - U.dusk.value) * Math.min(1, dt * 0.8); sun.intensity = P.li * (1 - U.dusk.value * 0.5); hemi.intensity = P.am * (1 - U.dusk.value * 0.3);
    sun.target.position.copy(ray.position); sun.position.copy(ray.position).addScaledVector(sunDir, 210);
    syncSeeds();
  };
  w.dispose = () => { scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); if (o.isInstancedMesh) o.dispose(); }); sun.shadow.map && sun.shadow.map.dispose(); };
  return w;
}

/* ---------- 配樂:每次都不一樣的即時演奏(和弦墊底 + 五聲音階撥弦),敲響越多塔就越豐富;還有風聲 ---------- */
function makeAudio(ri) {
  unlockAudio(); if (!actx) return { set() {}, stop() {}, chime() {}, bell() {} };
  const A = actx, out = A.createGain(), verb = A.createConvolver(), wet = A.createGain(); out.gain.value = 0; wet.gain.value = 0.5; out.connect(A.destination); verb.connect(wet); wet.connect(out);
  const n = A.sampleRate * 2.6, ir = A.createBuffer(2, n, A.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.8); } verb.buffer = ir;
  const wb = A.createBuffer(1, A.sampleRate * 3, A.sampleRate), wd = wb.getChannelData(0); for (let i = 0; i < wd.length; i++) wd[i] = Math.random() * 2 - 1; const ws = A.createBufferSource(), wf = A.createBiquadFilter(), wg = A.createGain(); ws.buffer = wb; ws.loop = true; wf.type = 'bandpass'; wf.Q.value = 0.7; wg.gain.value = 0; ws.connect(wf); wf.connect(wg); wg.connect(out); ws.start();
  const root = PAL[ri].root, hz = m => 440 * Math.pow(2, (m - 69) / 12), PROG = [[[0, 7, 12, 16], [9, 16, 21, 24], [5, 12, 17, 21], [7, 14, 19, 23]], [[0, 7, 12, 15], [8, 15, 20, 24], [3, 10, 15, 19], [10, 17, 22, 26]], [[0, 7, 14, 15], [8, 12, 19, 24], [5, 12, 15, 20], [7, 14, 17, 22]]][ri], PEN = ri ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9];
  const tone = (m, at, len, vol, type, cut) => { const o = A.createOscillator(), f = A.createBiquadFilter(), g = A.createGain(); o.type = type; o.frequency.value = hz(m); o.detune.value = (Math.random() - 0.5) * 9; f.type = 'lowpass'; f.frequency.value = cut; g.gain.setValueAtTime(0.0001, at); return [o, f, g, () => { o.connect(f); f.connect(g); g.connect(out); g.connect(verb); o.start(at); o.stop(at + len + 0.1); o.onended = () => g.disconnect(); }]; };
  const pad = (m, at, len, vol) => { const [, , g, go] = tone(m, at, len, vol, 'triangle', 900); g.gain.linearRampToValueAtTime(vol, at + len * 0.35); g.gain.linearRampToValueAtTime(0.0001, at + len); go(); };
  const pluck = (m, at, vol, len = 1.7) => { const [, , g, go] = tone(m, at, len, vol, 'sine', 4200); g.gain.linearRampToValueAtTime(vol, at + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, at + len); go(); };
  let beat = 0, next = A.currentTime + 0.2, lay = 0, note = 2, alive = true;
  const tick = setInterval(() => { if (!alive) return; out.gain.setTargetAtTime(S_muted() ? 0 : 0.9, A.currentTime, 0.2); while (next < A.currentTime + 0.35) { const ch = PROG[Math.floor(beat / 16) % 4], q = beat % 16; if (q === 0) { ch.forEach((m, i) => pad(root + m, next, 6.6, i ? 0.028 : 0.05)); pad(root - 12 + ch[0], next, 6.4, 0.075); } if (Math.random() < [0.3, 0.42, 0.52, 0.62, 0.72, 0.85][lay] && (q % 2 === 0 || lay > 2)) { note = clamp(note + Math.floor(Math.random() * 5) - 2, 0, 9); pluck(root + 12 + PEN[note % 5] + 12 * Math.floor(note / 5), next, 0.045 + Math.random() * 0.025); } if (lay > 1 && q % 8 === 4) pluck(root + ch[1], next, 0.05, 2.4); if (lay > 3 && q % 4 === 2) pluck(root + 24 + ch[(q >> 2) % 4], next, 0.022, 1); beat++; next += 0.4; } }, 110);
  return {
    set(v, near, l, on) { lay = l; const t = A.currentTime; wg.gain.setTargetAtTime(on ? clamp((v - 14) / 80, 0, 1) * 0.16 + (near < 7.5 ? 0.05 : 0) : 0.015, t, 0.15); wf.frequency.setTargetAtTime(260 + v * 13, t, 0.2); },
    chime(c) { pluck(root + 24 + PEN[Math.min(c - 1, 14) % 5] + 12 * Math.floor(Math.min(c - 1, 14) / 5), A.currentTime, 0.11, 0.9); },
    bell(k) { const t = A.currentTime; [0, 7, 12, 16 - (ri ? 1 : 0), 19, 24].forEach((m, i) => pluck(root + m + (k > 4 ? 12 : 0), t + i * 0.07, 0.14, 5)); pluck(root - 12, t, 0.22, 6); },
    stop() { alive = false; clearInterval(tick); out.gain.setTargetAtTime(0, A.currentTime, 0.25); setTimeout(() => { ws.stop(); out.disconnect(); }, 1200); },
  };
}
const S_muted = () => S.muted; // game.js 的全域設定

/* ---------- 遊戲畫面:選區域 → 飛行 → 結算 ---------- */
export function windray() {
  resetView(); app.innerHTML = '';
  const root = el('div', 'play play-wr'), $q = s => root.querySelector(s);
  root.innerHTML = `<div class="wrc"></div><div class="wrvig"></div>
    <div class="wrhud"><button class="wrx" aria-label="離開">✕</button><div class="wrsun"><i></i><b></b></div><div class="wrbells">${'<i></i>'.repeat(5)}</div></div>
    <div class="wrseed"><b>0</b><small></small></div><div class="wrdir"><i></i><b></b></div><div class="wrmsg"></div><div class="wrcombo"></div>
    <div class="wrstick"><i></i></div><button class="wrboost"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44"/><circle class="e" cx="50" cy="50" r="44"/></svg><b>衝刺</b></button><div class="wrui"></div>`;
  app.appendChild(root);
  let renderer; try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); } catch (e) { $q('.wrui').innerHTML = '<div class="wrcard"><h2>這台裝置沒辦法顯示 3D</h2><button class="btn blue wrhome">回首頁</button></div>'; $q('.wrhome').onclick = () => home(); return; }
  const host = $q('.wrc'), ui = $q('.wrui'), cam = new THREE.PerspectiveCamera(68, 1, 0.5, 3200); host.appendChild(renderer.domElement);
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  let q = clamp(store.get('wrQ', 2), 0, 2), comp = null, bloom = null, W = null, F = null, ri = 0, mode = 'menu', aud = null, paused = false, last = performance.now(), acc = 0, cnt = 0, warm = 0, orbit = 0, shake = 0, fov = 68, msgT = 0;
  const camP = V3(0, 60, 80), look = V3(0, 0, 0), v = V3(0, 0, 0), stars = () => { const a = store.get('wrStars', []); return REGIONS.map((_, i) => (Array.isArray(a) && a[i]) || 0); };

  function size() {
    const w = host.clientWidth || 1, h = host.clientHeight || 1, dpr = Math.min(window.devicePixelRatio || 1, [1, 1.4, 1.9][q]);
    renderer.setPixelRatio(dpr); renderer.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix();
    renderer.shadowMap.enabled = q === 2; if (W) { W.sun.castShadow = q === 2; W.scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); W.grassM.count = Math.round(W.grassM.instanceMatrix.count * [0.35, 0.65, 1][q]); }
    if (comp) { comp.dispose(); comp = null; }
    if (q > 0 && W) { comp = new EffectComposer(renderer, new THREE.WebGLRenderTarget(w * dpr, h * dpr, { type: THREE.HalfFloatType, samples: q === 2 ? 4 : 2 })); comp.setPixelRatio(dpr); comp.setSize(w, h); comp.addPass(new RenderPass(W.scene, cam)); bloom = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), [0.3, 0.42, 0.5][ri], 0.6, 0.94); comp.addPass(bloom); comp.addPass(new OutputPass()); }
    acc = cnt = 0; warm = 0;
  }
  const ro = new ResizeObserver(() => { if (alive()) size(); }); ro.observe(host);
  const alive = () => root.isConnected;
  async function load(i, free) { ri = i; if (W) W.dispose(); F = makeFlight(i, free); W = buildScene(i, F); renderer.toneMappingExposure = PAL[i].exp; size(); try { await renderer.compileAsync(W.scene, cam); } catch (e) { /* 舊瀏覽器:第一格才編譯 */ } }
  let gone = false; function bye() { if (gone) return; gone = true; ro.disconnect(); if (aud) aud.stop(); if (comp) comp.dispose(); if (W) W.dispose(); renderer.dispose(); renderer.forceContextLoss(); }
  const say = (t, s = 2.4) => { const m = $q('.wrmsg'); m.innerHTML = t; m.classList.add('on'); msgT = s; };

  // ---------- 選單、結算 ----------
  function menu() {
    mode = 'menu'; root.classList.remove('fly'); const st = stars();
    ui.innerHTML = `<div class="wrtitle"><small>3D 滑翔冒險</small><h1>風鰩</h1><p>浮島之歌</p></div><div class="wrlist">${REGIONS.map((R, i) => { const ok = i === 0 || st[i - 1] > 0; return `<button class="wrreg r${i}" data-i="${i}" ${ok ? '' : 'disabled'}><b>${R.n}</b><small>${ok ? R.d : '先完成前一個區域'}</small><span>${ok ? [1, 2, 3].map(k => `<em class="${st[i] >= k ? 'on' : ''}">★</em>`).join('') : '未解鎖'}</span></button>`; }).join('')}<div class="wrrow"><button class="wrfree">自由翱翔</button><button class="wrset">${store.get('wrInv', false) ? '上下:反向' : '上下:一般'}</button><button class="wrback">回首頁</button></div></div>`;
    ui.querySelectorAll('.wrreg').forEach(b => b.onclick = () => begin(+b.dataset.i, false)); ui.querySelector('.wrback').onclick = () => home();
    ui.querySelector('.wrfree').onclick = () => begin(Math.max(0, st.reduce((a, s, i) => (s ? Math.min(2, i + 1) : a), 0)), true);
    ui.querySelector('.wrset').onclick = e => { const n = !store.get('wrInv', false); store.set('wrInv', n); e.target.textContent = n ? '上下:反向' : '上下:一般'; };
  }
  function begin(i, free) {
    if (aud) aud.stop(); aud = makeAudio(i); SFX.go();
    ui.innerHTML = '<div class="wrload">風正在聚集…</div>';
    mode = 'load'; setTimeout(async () => { if (!alive()) return; await load(i, free); if (!alive()) return bye(); if (comp) comp.render(); ui.innerHTML = ''; mode = 'fly'; paused = false; root.classList.add('fly'); root.classList.toggle('free', !!free); camP.set(F.x - Math.sin(F.yaw) * 30, F.y + 14, F.z + Math.cos(F.yaw) * 30); look.set(F.x, F.y, F.z); last = performance.now();
      say(free ? '沒有時間限制,慢慢飛' : i === 0 && !stars()[0] ? '按住畫面拖曳來轉向、升降<br>收集光種,飛進發光的拱門敲響風鈴' : `<b>${REGIONS[i].n}</b><br>日落前敲響五座風鈴塔`, 6); }, 60);
  }
  function finish() {
    mode = 'end'; root.classList.remove('fly'); const win = F.over === 'win'; let nb = false;
    if (win && !F.free) { const a = stars(); a[ri] = Math.max(a[ri], F.stars); store.set('wrStars', a); nb = recBest('windray', Math.round(F.left), true, ri); }
    if (win) { SFX.win(); confetti(); }
    ui.innerHTML = `<div class="wrcard"><h2>${win ? '風鈴都醒了' : '太陽下山了'}</h2>${win && !F.free ? `<div class="wrst">${[1, 2, 3].map(k => `<em class="${F.stars >= k ? 'on' : ''}">★</em>`).join('')}</div>` : ''}<p>${win ? (F.free ? '五座風鈴塔都敲響了' : `離日落還有 <b>${Math.round(F.left)}</b> 秒${nb ? ',新紀錄!' : `・最佳 ${recGet('windray', ri)} 秒`}`) : `敲響了 <b>${F.lit}</b> / 5 座風鈴塔`}<br>光種 <b>${F.total}</b> 顆・最長連擊 <b>${F.best}</b></p>${win && !F.free && ri < 2 ? '<button class="btn green wrn">下一個區域</button>' : ''}<button class="btn ${win ? 'blue' : 'green'} wra">再飛一次</button><button class="btn white sm wrm">選區域</button></div>`;
    const h = (s, f) => { const b = ui.querySelector(s); if (b) b.onclick = f; }; h('.wrn', () => begin(ri + 1, false)); h('.wra', () => begin(ri, F.free)); h('.wrm', () => { if (aud) { aud.stop(); aud = null; } menu(); });
  }

  // ---------- 操作:按住畫面任何地方拖曳 = 搖桿;右下角衝刺;鍵盤也可以 ----------
  const inp = { x: 0, y: 0, boost: false }, K = {}, stick = $q('.wrstick'), knob = $q('.wrstick i'), bb = $q('.wrboost'); let sid = null, ox = 0, oy = 0, bid = null;
  root.addEventListener('pointerdown', e => { if (mode !== 'fly' || e.target.closest('button')) return; e.preventDefault(); if (sid != null) { bid = e.pointerId; inp.boost = true; return; } sid = e.pointerId; ox = e.clientX; oy = e.clientY; const r = root.getBoundingClientRect(); stick.style.left = ox - r.left + 'px'; stick.style.top = oy - r.top + 'px'; stick.classList.add('on'); knob.style.transform = ''; });
  root.addEventListener('pointermove', e => { if (e.pointerId !== sid) return; let dx = e.clientX - ox, dy = e.clientY - oy; const l = Math.hypot(dx, dy), m = 58; if (l > m) { dx *= m / l; dy *= m / l; } knob.style.transform = `translate(${dx}px, ${dy}px)`; const c = a => Math.sign(a) * Math.pow(Math.abs(a), 1.35); inp.x = c(dx / m); inp.y = c(-dy / m) * (store.get('wrInv', false) ? -1 : 1); });
  const up = e => { if (e.pointerId === sid) { sid = null; inp.x = inp.y = 0; stick.classList.remove('on'); } if (e.pointerId === bid) { bid = null; inp.boost = false; } }; root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up);
  bb.addEventListener('pointerdown', e => { e.preventDefault(); bid = e.pointerId; inp.boost = true; }); bb.addEventListener('pointerleave', e => { if (e.pointerId === bid) { bid = null; inp.boost = false; } });
  const key = e => { if (!alive()) { removeEventListener('keydown', key); removeEventListener('keyup', key); return; } const k = { ArrowLeft: 'l', a: 'l', ArrowRight: 'r', d: 'r', ArrowUp: 'u', w: 'u', ArrowDown: 'd', s: 'd', ' ': 'b', Shift: 'b' }[e.key]; if (!k || mode !== 'fly') return; e.preventDefault(); K[k] = e.type === 'keydown'; inp.x = (K.r ? 1 : 0) - (K.l ? 1 : 0); inp.y = ((K.u ? 1 : 0) - (K.d ? 1 : 0)) * (store.get('wrInv', false) ? -1 : 1); inp.boost = !!K.b; }; addEventListener('keydown', key); addEventListener('keyup', key);
  $q('.wrx').onclick = () => { if (mode === 'fly') { mode = 'pause'; root.classList.remove('fly'); ui.innerHTML = '<div class="wrcard"><h2>停在風中</h2><button class="btn green wrgo">繼續飛</button><button class="btn blue wra">重新開始</button><button class="btn white sm wrm">選區域</button></div>'; ui.querySelector('.wrgo').onclick = () => { ui.innerHTML = ''; mode = 'fly'; root.classList.add('fly'); last = performance.now(); }; ui.querySelector('.wra').onclick = () => begin(ri, F.free); ui.querySelector('.wrm').onclick = () => { if (aud) { aud.stop(); aud = null; } menu(); }; } };
  document.addEventListener('visibilitychange', function h() { if (!alive()) return document.removeEventListener('visibilitychange', h); if (document.hidden && mode === 'fly') $q('.wrx').onclick(); });

  // ---------- 事件 ----------
  function on(e) {
    if (e.e === 'seed') { aud && aud.chime(e.c); W.spray(e.x, e.y, e.z, 9, e.c > 8 ? '#7fffe0' : '#ffd27a', 11, 0.8); if (e.c % 5 === 0) { const c = $q('.wrcombo'); c.textContent = `連擊 ${e.c}`; c.classList.remove('on'); void c.offsetWidth; c.classList.add('on'); } if (e.full) { say('光種夠了!飛進發光的拱門', 3.2); SFX.good(); } buzz(8); }
    else if (e.e === 'ring') { W.spray(e.x, e.y, e.z, 40, '#e8fbff', 26); SFX.join(); fov = Math.max(fov, 84); buzz(20); }
    else if (e.e === 'bell') { const b = W.bells.find(x => x.I === e.I); b.sw = 1; W.spray(e.I.x, e.I.gy + 5, e.I.z, 130, '#ffd890', 34, 1.8); W.spray(e.I.x, e.I.gy, e.I.z, 60, '#7fffe0', 22, 1.6); aud && aud.bell(e.k); shake = 0.7; say(e.k < 5 ? `<b>第 ${e.k} 座風鈴醒了</b>${F.free ? '' : `<br>日落延後 ${REGIONS[ri].bonus} 秒`}` : '<b>五座風鈴都醒了!</b>', 3); buzz([40, 50, 90]); }
    else if (e.e === 'hit') { shake = 0.8; SFX.bad(); buzz(80); if (e.n) say(`撞到了,掉了 ${e.n} 顆光種`); }
    else if (e.e === 'zap') { shake = 1; W.spray(F.x, F.y, F.z, 40, '#bcd0ff', 24); beep(70, 0.6, 'sawtooth', 0.12); buzz([60, 30, 60]); say(e.n ? `被雷雲電到,掉了 ${e.n} 顆光種` : '小心雷雲!'); }
    else if (e.e === 'need') say(`還差 <b>${e.n}</b> 顆光種才敲得響`);
    else if (e.e === 'sea') say('雲海把你托了起來'); else if (e.e === 'far') say('風把你推回群島');
    else if (e.e === 'dusk' || e.e === 'win') setTimeout(() => { if (alive() && mode === 'fly') finish(); }, e.e === 'win' ? 3600 : 1800);
  }
  const eR = 2 * Math.PI * 44, H = { sun: $q('.wrsun i'), sunT: $q('.wrsun b'), seed: $q('.wrseed b'), need: $q('.wrseed small'), dir: $q('.wrdir'), dirT: $q('.wrdir b'), en: $q('.wrboost .e'), bells: root.querySelectorAll('.wrbells i') }; H.en.style.strokeDasharray = eR;
  function hud() {
    const n = F.need(); H.seed.textContent = F.seeds; H.need.textContent = n ? '/ ' + n : ''; H.seed.parentNode.classList.toggle('full', n > 0 && F.seeds >= n);
    H.sun.style.width = clamp(F.left / (REGIONS[ri].time + 40), 0, 1) * 100 + '%'; H.sunT.textContent = F.free ? '∞' : Math.ceil(F.left); H.sun.parentNode.classList.toggle('low', !F.free && F.left < 20);
    H.en.style.strokeDashoffset = eR * (1 - F.en); H.bells.forEach((b, i) => b.classList.toggle('on', i < F.lit)); bb.classList.toggle('on', F.boost);
    const t = F.target(); H.dir.style.display = t ? '' : 'none';
    if (t) { v.set(t.x, t.y, t.z).project(cam); const back = v.z > 1, w = root.clientWidth, h = root.clientHeight; let x = v.x * (back ? -1 : 1), y = -v.y * (back ? -1 : 1); const m = Math.max(Math.abs(x) / 0.84, Math.abs(y) / 0.62, back ? 1.01 : 0), off = m > 1; if (off) { x /= m; y /= m; } H.dir.style.transform = `translate(${(x * 0.5 + 0.5) * w}px, ${(y * 0.5 + 0.5) * h}px)`; H.dir.classList.toggle('off', off); H.dir.classList.toggle('bell', !!t.bell); H.dir.firstChild.style.transform = off ? `rotate(${Math.atan2(y * h, x * w)}rad)` : ''; H.dirT.textContent = Math.round(Math.hypot(t.x - F.x, t.y - F.y, t.z - F.z)) + 'm'; }
  }

  // ---------- 主迴圈 ----------
  function frame() {
    if (!alive()) return bye();
    requestAnimationFrame(frame);
    const now = performance.now(), raw = (now - last) / 1000, dt = Math.min(0.05, raw); last = now; if (!W || mode === 'load') return;
    if (mode === 'fly') {
      for (let left = dt; left > 1e-5; left -= 1 / 90) F.step(Math.min(left, 1 / 90), inp);
      F.ev.splice(0).forEach(on);
      const f = F, cp = Math.cos(f.pitch), sp = clamp((f.v - 30) / 60, 0, 1), dist = 13.5 + sp * 5, win = f.over === 'win';
      if (win) { orbit += dt * 0.6; camP.lerp(v.set(f.x + Math.sin(f.yaw + orbit) * 21, f.y + 8, f.z + Math.cos(f.yaw + orbit) * 21), Math.min(1, dt * 1.8)); }
      else camP.lerp(v.set(f.x - Math.sin(f.yaw) * cp * dist, f.y - Math.sin(f.pitch) * dist * 0.75 + 4.3, f.z + Math.cos(f.yaw) * cp * dist), 1 - Math.exp(-dt * (6 + sp * 5)));
      const g = f.W.at(camP.x, camP.z); if (g && camP.y < g.top + 1.6 && camP.y > g.bot) camP.y = g.top + 1.6;
      look.lerp(v.set(f.x + Math.sin(f.yaw) * cp * 14, f.y + Math.sin(f.pitch) * 14 + 0.8, f.z - Math.cos(f.yaw) * cp * 14), 1 - Math.exp(-dt * 9));
      cam.position.copy(camP); if (shake > 0) { cam.position.x += (Math.random() - 0.5) * shake; cam.position.y += (Math.random() - 0.5) * shake; shake = Math.max(0, shake - dt * 1.6); }
      cam.up.set(Math.sin(f.roll * 0.28) * Math.cos(f.yaw), Math.cos(f.roll * 0.28), Math.sin(f.roll * 0.28) * Math.sin(f.yaw)); cam.lookAt(look);
      fov += (64 + sp * 20 + (f.boost ? 7 : 0) - fov) * Math.min(1, dt * 3); hud(); if (aud) aud.set(f.v, f.near, f.lit, true); $q('.wrvig').style.opacity = clamp(sp * 0.5 + (f.boost ? 0.35 : 0) + (F.left < 20 && !F.free ? 0.4 : 0), 0, 0.9);
    } else if (mode === 'pause') { /* 停格 */ }
    else { // 選單和結算:鏡頭繞著飛行中的風鰩慢慢轉
      orbit += dt * 0.12; const t = now / 1000; F.y = F.W.isl[0].y + 40 + Math.sin(t * 0.5) * 3; F.yaw += dt * 0.12; F.x = Math.sin(t * 0.09) * 26; F.z = Math.cos(t * 0.09) * 26; F.roll = 0.25; F.sx = 0.25; F.pitch = Math.sin(t * 0.5) * 0.08; F.v = 30; F.boost = false;
      cam.up.set(0, 1, 0); cam.position.set(F.x + Math.sin(orbit + 2.4) * 17, F.y + 2.5, F.z + Math.cos(orbit + 2.4) * 17); cam.lookAt(F.x, F.y + (cam.aspect < 1 ? -4.5 : 0), F.z); camP.copy(cam.position); fov = 62; if (aud) aud.set(20, 99, F.lit, false);
    }
    if (msgT > 0 && (msgT -= dt) <= 0) $q('.wrmsg').classList.remove('on');
    if (cam.aspect < 1) cam.fov = fov + 8; else cam.fov = fov; cam.updateProjectionMatrix();
    if (mode !== 'pause') W.update(dt, cam);
    if (comp) comp.render(); else renderer.render(W.scene, cam);
    // 自動畫質:前 2 秒不算(在編譯著色器),之後每 80 格看平均時間;分頁被瀏覽器降速的時候不算
    warm += raw; if (warm > 2 && raw < 0.1 && document.visibilityState === 'visible') { acc += raw; if (++cnt >= 80) { const ms = acc / cnt * 1000; acc = cnt = 0; if (ms > 25 && q > 0 && !window.WRTEST) { q--; store.set('wrQ', q); size(); } } }
  }
  ui.innerHTML = '<div class="wrload">風正在聚集…</div>';
  setTimeout(async () => { if (!alive()) return; await load(0, true); if (!alive()) return bye(); menu(); last = performance.now(); frame(); }, 60);
  if (window.WRTEST) Object.assign(window.WRTEST, { st: () => ({ F, W, mode, q, comp }), setQ(n) { q = n; size(); }, inp, renderer, begin, cam });
}
