'use strict';

/* =========================================================
   萌萌派對 — 2~4 人「各自用自己的手機」連線小遊戲合集
   連線:PeerJS (WebRTC 點對點),房主的手機負責主持遊戲
   ========================================================= */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
function el(tag, cls, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
}
const rand = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const pick = a => a[Math.floor(Math.random() * a.length)];
function shuffle(a) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const app = $('#app');

/* ---------- 儲存 ---------- */
const store = {
  get(k, d) {
    try { const v = localStorage.getItem('moe-party-' + k); return v == null ? d : JSON.parse(v); }
    catch (e) { return d; }
  },
  set(k, v) {
    try { localStorage.setItem('moe-party-' + k, JSON.stringify(v)); } catch (e) { /* 無痕模式 */ }
  },
};

/* 13 個角色(每位玩家可以自己選):name 是預設名字、color 是隊伍色、soft 是淡色 */
const CHARS = [
  { id: 'bunny', name: '兔兔', color: '#9b7bff', soft: '#ede6ff' },
  { id: 'bear', name: '熊熊', color: '#c9854a', soft: '#f6e8d8' },
  { id: 'shiba', name: '柴柴', color: '#3fbf78', soft: '#dcf6e6' },
  { id: 'cat', name: '貓貓', color: '#4f8ef7', soft: '#e0ecff' },
  { id: 'sleepy', name: '睏睏貓', color: '#7d8aa3', soft: '#e6eaf2' },
  { id: 'redpanda', name: '小貓熊', color: '#e0572d', soft: '#fde4d9' },
  { id: 'penguin', name: '企鵝', color: '#22b5c7', soft: '#d9f3f6' },
  { id: 'otter', name: '水獺', color: '#e2b21f', soft: '#fbf0c9' },
  { id: 'spongebob', name: '海綿寶寶', color: '#e6b800', soft: '#fff6bf' },
  { id: 'patrick', name: '派大星', color: '#ec6f8d', soft: '#ffe0e8' },
  { id: 'fish', name: '惡魚', color: '#4f8fa8', soft: '#dcecf2' },
  { id: 'squidward', name: '章魚哥', color: '#7a62c9', soft: '#e6e0f8' },
  { id: 'miffy', name: '米菲', color: '#ee7656', soft: '#fde3da' },
];
const loadImg = src => { const i = new Image(); i.src = src; return i; };
const CHAR_IMGS = CHARS.map(c => ({ full: loadImg('assets/chars/' + c.id + '.png'), head: loadImg('assets/chars/head_' + c.id + '.png') }));
/* 走路圖(下樓梯用):每個角色有向左跑、向右跑各一張 */
const WALK_IMGS = CHARS.map(c => ({ l: loadImg('assets/chars/walk_' + c.id + '_l.png'), r: loadImg('assets/chars/walk_' + c.id + '_r.png') }));
const charHTML = c => '<img class="pe" src="assets/chars/head_' + c.id + '.png" alt="">';
const charFull = c => '<img class="pf" src="assets/chars/' + c.id + '.png" alt="">'; // 完整的角色插畫(座位、玩家卡片用,圓框裡會切到上半身)
/* PLAYERS[座位]:目前這個座位的玩家用的角色;emoji 欄位是文字裡用的小頭像(圖片),畫布遊戲用 CHAR_IMG */
const PLAYERS = [0, 1, 2, 3].map(i => ({ slot: i, ch: i, ...CHARS[i], file: CHARS[i].id, emoji: charHTML(CHARS[i]), full: charFull(CHARS[i]) }));
const CHAR_IMG = [0, 1, 2, 3].map(i => CHAR_IMGS[i]);
const dispName = p => { const c = CHARS[p.ch != null ? p.ch : p.slot]; return p.bot ? c.name : (p.name || c.name); };
function applyChars() {
  for (let s = 0; s < 4; s++) {
    const p = NET.players.find(x => x.slot === s);
    const ci = p && p.ch != null ? p.ch : s, c = CHARS[ci];
    PLAYERS[s] = { slot: s, ch: ci, ...c, file: c.id, emoji: charHTML(c), full: charFull(c), name: p ? dispName(p) : c.name };
    CHAR_IMG[s] = CHAR_IMGS[ci];
  }
}
const myChar = () => { const c = store.get('char', 0); return Number.isInteger(c) && c >= 0 && c < CHARS.length ? c : 0; };

/* 手機轉向(橫 ↔ 直)之後:瀏覽器有時會把整頁偷偷捲動或留下位移(iPhone 特別常見),畫面和手指的感應位置就會錯開。
   每次轉向、視窗大小改變時把位移歸零,轉向動畫結束前後各再校正一次 */
function fixViewport() {
  if (window.scrollX || window.scrollY) window.scrollTo(0, 0);
  document.documentElement.scrollTop = document.documentElement.scrollLeft = 0;
  document.body.scrollTop = document.body.scrollLeft = 0;
}
function onViewportChange() {
  fixViewport();
  [120, 400, 900].forEach(ms => setTimeout(fixViewport, ms));
}
// iPhone 不理會「禁止縮放」:兩指捏會把網頁放大,放大之後按鈕就對不準,所以直接擋掉(快點兩下放大已經由 CSS 的 touch-action: manipulation 擋掉)
['gesturestart', 'gesturechange', 'gestureend'].forEach(ev => document.addEventListener(ev, e => e.preventDefault(), { passive: false }));
addEventListener('orientationchange', onViewportChange);
addEventListener('resize', onViewportChange);
if (window.visualViewport) visualViewport.addEventListener('resize', onViewportChange);

const APP_VERSION = '2027.7.7';
const S = { muted: store.get('muted', false) };

/* ---------- 音效 & 震動 ---------- */
let actx = null, iosEl = null;
// iPhone 側邊的靜音鍵會連網頁的聲音一起關掉:告訴系統這是「播放」的聲音就不受影響;遊戲裡按靜音時改回預設,不打斷別的音樂
function soundMode() {
  try {
    if (navigator.audioSession) { navigator.audioSession.type = S.muted ? 'auto' : 'playback'; return; }
    if (!/iP(hone|ad|od)/.test(navigator.userAgent)) return; // 舊的 iOS:放一段無聲的音檔,效果一樣
    if (S.muted) { if (iosEl) iosEl.pause(); return; }
    if (!iosEl) { const n = 8000, b = new Uint8Array(44 + n).fill(128), v = new DataView(b.buffer), w = (o, s) => { for (let i = 0; i < s.length; i++) b[o + i] = s.charCodeAt(i); }; w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true); iosEl = new Audio(URL.createObjectURL(new Blob([b], { type: 'audio/wav' }))); iosEl.loop = true; iosEl.setAttribute('playsinline', ''); }
    if (iosEl.paused) iosEl.play().catch(() => {});
  } catch (e) { /* 不支援就照原本的 */ }
}
function unlockAudio() {
  try {
    soundMode();
    if (actx && actx.state === 'closed') actx = null;
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state !== 'running') actx.resume().catch(() => {}); // 接電話、切到別的 App 回來會變成 interrupted
  } catch (e) { actx = null; }
}
['pointerdown', 'touchend', 'click', 'keydown'].forEach(k => document.addEventListener(k, unlockAudio, { passive: true, capture: true })); // iPhone 只認手指放開的那一下
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (iosEl) iosEl.pause(); } else if (actx) unlockAudio(); });
function beep(freq, dur = 0.12, type = 'sine', vol = 0.15, when = 0) {
  if (S.muted || !actx) return;
  try {
    const t = actx.currentTime + when;
    const o = actx.createOscillator();
    const g = actx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(actx.destination);
    o.start(t);
    o.stop(t + dur);
  } catch (e) { /* ignore */ }
}
const SFX = {
  tap: () => beep(rand(600, 760), 0.05, 'triangle', 0.08),
  tick: () => beep(520, 0.08, 'sine', 0.12),
  go: () => { beep(784, 0.1, 'triangle', 0.2); beep(1046, 0.18, 'triangle', 0.2, 0.08); },
  good: () => { beep(880, 0.1, 'sine', 0.16); beep(1320, 0.16, 'sine', 0.16, 0.08); },
  bad: () => beep(170, 0.25, 'square', 0.07),
  join: () => { beep(660, 0.08, 'sine', 0.12); beep(990, 0.12, 'sine', 0.12, 0.07); },
  win: () => [523, 659, 784, 1046, 1318].forEach((f, i) => beep(f, 0.22, 'triangle', 0.16, i * 0.11)),
};
/* 震動:Android 用 navigator.vibrate;iPhone 的 Safari 不支援它,改用 iOS 17.4 以後「開關(switch)」被切換時會有的觸覺回饋 */
let hapticLab = null;
function iosHaptic() {
  try {
    if (!hapticLab) {
      hapticLab = document.createElement('label');
      hapticLab.setAttribute('aria-hidden', 'true');
      hapticLab.style.cssText = 'position:fixed;left:-120px;top:-120px;width:40px;height:20px;opacity:.01;pointer-events:none';
      const inp = document.createElement('input');
      inp.type = 'checkbox'; inp.setAttribute('switch', ''); inp.tabIndex = -1;
      hapticLab.appendChild(inp);
      document.body.appendChild(hapticLab);
    }
    hapticLab.click();
  } catch (e) { /* ignore */ }
}
function buzz(ms) {
  try {
    if (navigator.vibrate) navigator.vibrate(ms);
    else if (ms) iosHaptic();
  } catch (e) { /* ignore */ }
}
const buzzTurn = () => { buzz(22); SFX.tick(); }; // 輪到你了:微震一下 + 叮一聲(iPhone 的網頁這時候不能震,只能靠聲音提醒)
const buzzOther = () => buzz(10); // 換成對方了:更輕的一下(只是提醒換人,手機不用一直盯著畫面)

/* ---------- 介面圖示 ----------
   ui(名字)   立體圖示:assets/ui_icons.webp(tools/ui_scene.py,6 x 4 拼圖,順序要和這裡一樣)
   gl(名字)   按鈕上的線條圖示(SVG,顏色跟著文字)
   gico(遊戲) 遊戲的插圖:assets/game_icons.webp
   cdHTML(n)  倒數:立體的 3、2、1、GO! */
const UI_ICON = ['robot', 'mount', 'house', 'trophy', 'star', 'medal1', 'medal2', 'medal3', 'rosette', 'dice', 'glass', 'watch', 'popper', 'tier0', 'tier1', 'tier2', 'tier3', 'tier4', 'tier5', 'tier6', 'bus', 'crown', 'replay', 'scroll'];
const ui = n => { const k = UI_ICON.indexOf(n); return `<i class="ui" style="--ix:${k % 6};--iy:${Math.floor(k / 6)}"></i>`; };
const GLYPH = {
  bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.600 10.800c.7.6 1.100 1.300 1.100 2.200h5c0-.9.4-1.600 1.100-2.200A6 6 0 0 0 12 3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  back: '<path d="M15 4.5 7.5 12l7.5 7.5"/>', next: '<path d="M9 4.5 16.5 12 9 19.5"/>', down: '<path d="M4.5 9 12 16.5 19.5 9"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>', plus: '<path d="M12 5v14M5 12h14"/>', pen: '<path d="M5 19l1-4L16.5 4.5l3 3L9 18z"/>',
  share: '<path d="M12 15V3.5M7.5 8 12 3.5 16.5 8M5 12.5V20h14v-7.5"/>', play: '<path d="M7.5 5v14L19 12z" fill="currentColor"/>',
  sound: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/><path d="M15.8 9a4.2 4.2 0 0 1 0 6M18.6 6.4a8 8 0 0 1 0 11.2"/>',
  mute: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c-5 5-5 12 0 17 5-5 5-12 0-17"/>', wait: '<path d="M5 12h.01M12 12h.01M19 12h.01"/>',
};
const gl = n => `<svg class="gl" viewBox="0 0 24 24" aria-hidden="true">${GLYPH[n]}</svg>`;
const gico = g => { const k = GAME_ICON.indexOf(g.id); return `<span class="gico" style="--g:${g.color};--ix:${k % 4};--iy:${Math.floor(k / 4)}"></span>`; };
const cdHTML = n => `<div class="cd3${n > 0 ? '' : ' go'}" role="img" aria-label="${n > 0 ? n : 'GO!'}" style="--n:${n > 0 ? 3 - Math.min(3, n) : 3}"></div>`;

function toast(msg) {
  const t = el('div', 'toast', esc(msg));
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2600);
}

/* ---------- 螢幕常亮 ---------- */
let wake = null;
async function requestWake() {
  try { if ('wakeLock' in navigator) wake = await navigator.wakeLock.request('screen'); } catch (e) { /* ignore */ }
}
function releaseWake() {
  try { if (wake) wake.release(); } catch (e) { /* ignore */ }
  wake = null;
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && NET.role) requestWake();
});

/* ---------- 計時器(換畫面時全部清掉) ---------- */
function makeTimers() {
  const s = {
    alive: true,
    ids: [],
    after(ms, fn) { const id = setTimeout(() => { if (s.alive) fn(); }, ms); s.ids.push(id); return id; },
    every(ms, fn) { const id = setInterval(() => { if (s.alive) fn(); }, ms); s.ids.push(id); return id; },
    stop() { s.alive = false; s.ids.forEach(t => { clearTimeout(t); clearInterval(t); }); },
  };
  return s;
}
let viewT = makeTimers();
function resetView() {
  NET.pickerOpen = false;
  viewT.stop();
  viewT = makeTimers();
  V = null;
  return viewT;
}

/* =========================================================
   連線
   ========================================================= */
const PREFIX = 'moeparty-jie522-';
const PEER_OPTS = {
  debug: 0,
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:global.stun.twilio.com:3478' },
    ],
  },
};

const NET = {
  role: null,        // 'host' | 'client' | null
  peer: null,
  code: null,
  conn: null,        // client → host
  conns: new Map(),  // host: slot → conn
  mySlot: 0,
  players: [],       // [{slot, name, online}]
  stars: [0, 0, 0, 0],
  phase: 'lobby',    // host: lobby | intro | game | results
  solo: false,       // 單人模式(不連線,只有房主 + 電腦)
  level: 1,          // 電腦強度 0 簡單 / 1 普通 / 2 困難
  introG: null,
  game: null,        // host 遊戲進行中的狀態
  hostT: null,
};

const pinfo = slot => {
  const p = NET.players.find(x => x.slot === slot);
  return { ...PLAYERS[slot], name: PLAYERS[slot].name, online: p ? p.online : false, bot: !!(p && p.bot) };
};
const myName = () => (store.get('name', '') || '').trim().slice(0, 8);

function leaveRoom(msg) {
  const old = NET;
  const peer = old.peer, conn = old.conn, conns = [...old.conns.values()];
  if (old.hostT) old.hostT.stop();
  Object.assign(NET, {
    role: null, peer: null, code: null, conn: null, conns: new Map(), mySlot: 0,
    players: [], stars: [0, 0, 0, 0], phase: 'lobby', introG: null, game: null, hostT: null, solo: false,
  });
  releaseWake();
  try { conns.forEach(c => c.close()); if (conn) conn.close(); if (peer) peer.destroy(); } catch (e) { /* ignore */ }
  home();
  if (msg) toast(msg);
}

/* =========================================================
   電腦玩家:由房主手機扮演
   ========================================================= */
const BOT_LEVELS = ['簡單', '普通', '困難'];
const botSkill = () => [{ sk: 0.6, spd: 1.5 }, { sk: 0.8, spd: 1 }, { sk: 0.95, spd: 0.7 }][NET.level];

function addBot() {
  if (NET.players.length >= 4) return;
  const used = new Set(NET.players.map(p => p.slot));
  const slot = [1, 2, 3].find(s => !used.has(s));
  if (slot == null) return;
  const usedCh = new Set(NET.players.map(p => p.ch));
  NET.players.push({ slot, name: '', online: true, bot: true, ch: pick(CHARS.map((_, i) => i).filter(i => !usedCh.has(i))) });
  NET.players.sort((a, b) => a.slot - b.slot);
  NET.stars[slot] = 0;
}
function removeBot() {
  const b = NET.players.filter(p => p.bot).pop();
  if (b) NET.players = NET.players.filter(p => p !== b);
}

function createSolo() {
  resetView();
  Object.assign(NET, { role: 'host', peer: null, code: '單人', solo: true, mySlot: 0, phase: 'lobby', stars: [0, 0, 0, 0] });
  NET.players = [{ slot: 0, name: myName(), online: true, ch: myChar() }];
  addBot();
  requestWake();
  hostToLobby();
}

/* ---- 房主 ---- */
function createRoom(go) { // go:開好房間直接做什麼(不進大廳)
  if (!window.Peer) return toast('連線元件載入失敗,請檢查網路後重新整理');
  showWait('建立房間中…');
  const code = String(rand(1000, 9999));
  const peer = new Peer(PREFIX + code, PEER_OPTS);
  let opened = false;
  Object.assign(NET, { role: 'host', peer, code, mySlot: 0, phase: 'lobby', stars: [0, 0, 0, 0] });
  NET.players = [{ slot: 0, name: myName(), online: true, ch: myChar() }];

  peer.on('open', () => {
    opened = true;
    requestWake();
    if (go) go(); else hostToLobby();
  });
  peer.on('error', err => {
    if (NET.peer !== peer) return;
    if (!opened && err.type === 'unavailable-id') {
      NET.role = null;
      peer.destroy();
      createRoom(go); // 房號撞到了,換一個
    } else if (!opened) {
      leaveRoom('建立房間失敗(' + err.type + '),請再試一次');
    } else {
      console.warn('peer error', err.type);
    }
  });
  peer.on('disconnected', () => {
    // 與配對伺服器斷線(已連上的玩家不受影響),重新連回去才能讓新玩家加入
    if (NET.peer === peer && !peer.destroyed) setTimeout(() => { try { peer.reconnect(); } catch (e) { /* ignore */ } }, 1000);
  });
  peer.on('connection', conn => conn.on('open', () => onClientConn(conn)));
}

function onClientConn(conn) {
  let slot = null;
  conn.on('data', m => {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'hello') {
      if (slot !== null) return;
      const ids = NET.ids = NET.ids || {}, back = m.id ? [1, 2, 3].find(s => ids[s] === m.id && NET.players.some(p => p.slot === s && !p.bot)) : null; // 斷線又回來的人:坐回原來的位置(舊的連線可能還沒發現斷了)
      if (back) { const o = NET.conns.get(back); NET.conns.delete(back); if (o) try { o.close(); } catch (e) { /* ignore */ } }
      const used = new Set(NET.players.filter(p => p.online).map(p => p.slot));
      const swap = !back && NET.phase === 'game' && NET.game && NET.game.logic && NET.game.logic.join && NET.players.find(p => p.bot); // 合作闖關中有朋友來:直接接手電腦隊友
      if (swap) { NET.players = NET.players.filter(p => p !== swap); used.delete(swap.slot); }
      let free = back || (swap ? swap.slot : [1, 2, 3].find(s => !used.has(s)));
      if (free == null) { // 滿了的話,讓真人把電腦的位置換掉
        const b = NET.players.filter(p => p.bot).pop();
        if (b) { NET.players = NET.players.filter(p => p !== b); free = b.slot; }
      }
      if (free == null) {
        conn.send({ t: 'full' });
        setTimeout(() => conn.close(), 600);
        return;
      }
      slot = free;
      NET.conns.set(slot, conn);
      NET.players = NET.players.filter(p => p.slot !== slot);
      const taken = new Set(NET.players.filter(p => p.slot !== slot).map(p => p.ch));
      const want = Number.isInteger(m.ch) && m.ch >= 0 && m.ch < CHARS.length && !taken.has(m.ch) ? m.ch : CHARS.map((_, i) => i).find(i => !taken.has(i));
      NET.players.push({ slot, name: String(m.name || '').trim().slice(0, 8), online: true, ch: want });
      NET.players.sort((a, b) => a.slot - b.slot);
      ids[slot] = m.id; if (!back) NET.stars[slot] = 0;
      conn.send({ t: 'welcome', slot });
      SFX.join();
      if (NET.phase === 'lobby') hostToLobby();
      else {
        hostBroadcast({ t: 'presence', players: NET.players });
        if (NET.phase === 'intro') conn.send({ t: 'intro', g: NET.introG, players: NET.players });
        else if (!(NET.game && !NET.game.done && NET.game.logic && NET.game.logic.join && NET.game.logic.join(slot))) conn.send({ t: 'busy', players: NET.players });
      }
    } else if (slot !== null && m.t === 'pick') {
      hostSetChar(slot, m.ch);
    } else if (slot !== null) {
      hostInput(slot, m);
    }
  });
  conn.on('close', () => {
    if (slot === null || NET.conns.get(slot) !== conn) return;
    NET.conns.delete(slot);
    const p = NET.players.find(x => x.slot === slot);
    if (p) p.online = false;
    if (NET.phase === 'lobby') hostToLobby();
    else {
      hostBroadcast({ t: 'presence', players: NET.players });
      if (NET.game && NET.game.logic && NET.game.logic.presence) NET.game.logic.presence();
    }
  });
}

function hostBroadcast(m) {
  NET.conns.forEach(c => { if (c.open) { try { c.send(m); } catch (e) { /* ignore */ } } });
  queueMicrotask(() => onMsg(m)); // 房主自己的畫面
}
function hostSendTo(slot, m) { // 只傳給一位玩家(例如手牌,別人看不到)
  if (slot === NET.mySlot) { queueMicrotask(() => onMsg(m)); return; }
  const c = NET.conns.get(slot);
  if (c && c.open) { try { c.send(m); } catch (e) { /* ignore */ } }
}
const TURN_GAMES = ['guess', 'chess', 'morris', 'checkers', 'big2', 'seven', 'heart', 'memory', 'xqmj'];
function sendInput(m) {
  if (!navigator.vibrate && TURN_GAMES.includes(NET.curG)) iosHaptic(); // iPhone:自己出手的當下震一下(這時候 iOS 才讓網頁觸發觸覺回饋)
  if (NET.role === 'host') queueMicrotask(() => hostInput(0, m));
  else if (NET.conn && NET.conn.open) { try { NET.conn.send(m); } catch (e) { /* ignore */ } }
}
function hostInput(slot, m) {
  const H = NET.game;
  if (m.t === 'in' && H && !H.done && H.players.includes(slot)) H.logic.input(slot, m);
}

/* 選角色:房主直接改,其他人請房主改(同一個角色只能一個人用) */
function hostSetChar(slot, ci) {
  const p = NET.players.find(x => x.slot === slot);
  if (!p || NET.phase !== 'lobby' || !Number.isInteger(ci) || ci < 0 || ci >= CHARS.length) return;
  if (NET.players.some(x => x.slot !== slot && x.ch === ci)) return hostToLobby(); // 被別人選走了
  p.ch = ci;
  hostToLobby();
}
function pickChar(ci) {
  store.set('char', ci);
  if (NET.role === 'host') hostSetChar(NET.mySlot, ci);
  else if (NET.conn && NET.conn.open) NET.conn.send({ t: 'pick', ch: ci });
}

function pruneOffline() { NET.players = NET.players.filter(p => p.online); }

function hostToLobby() {
  if (NET.hostT) NET.hostT.stop();
  NET.game = null;
  NET.phase = 'lobby';
  pruneOffline();
  hostBroadcast({ t: 'lobby', code: NET.code, players: NET.players, stars: NET.stars });
}
function hostPickGame(id) {
  NET.phase = 'intro';
  NET.introG = id;
  hostBroadcast({ t: 'intro', g: id, players: NET.players });
}

/* ---- 玩家(加入者) ---- */
const MYID = Math.random().toString(36).slice(2, 12); // 這支手機的代號:斷線重連的時候認人
function joinRoom(code, again) {
  code = String(code || '').trim();
  if (!/^\d{4}$/.test(code)) return toast('請輸入 4 位數房號');
  if (!window.Peer) return toast('連線元件載入失敗,請檢查網路後重新整理');
  showWait('連線到房間 ' + code + '…');
  const peer = new Peer(PEER_OPTS);
  Object.assign(NET, { role: 'client', peer, code });
  let ok = false, born = 0;
  const fail = msg => { if (NET.peer === peer) leaveRoom(msg); };
  const timer = setTimeout(() => { if (!ok) fail('連線逾時,請確認房號或換個網路試試'); }, 20000);

  peer.on('open', () => {
    const conn = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' });
    NET.conn = conn;
    conn.on('open', () => {
      ok = true; born = Date.now();
      clearTimeout(timer);
      conn.send({ t: 'hello', name: myName(), ch: myChar(), id: MYID });
      requestWake();
    });
    conn.on('data', m => { if (NET.peer === peer) onMsg(m); });
    conn.on('close', () => { if (NET.peer !== peer) return; fail('和房主的連線中斷了 😢'); if (!again || Date.now() - born > 15000) setTimeout(() => { if (!NET.role) joinRoom(code, true); }, 900); }); // 鎖過螢幕、換網路:自己再連一次
  });
  peer.on('error', err => {
    if (err.type === 'peer-unavailable') { clearTimeout(timer); fail('找不到房間 ' + code + ' 🤔'); }
    else if (!ok) { clearTimeout(timer); fail('連線失敗(' + err.type + ')'); }
  });
}

/* ---- 每台手機共用的訊息處理 ---- */
let V = null;  // 目前遊戲畫面
function onMsg(m) {
  if (!m || !NET.role) return;
  switch (m.t) {
    case 'welcome': NET.mySlot = m.slot; break;
    case 'full': leaveRoom('房間已經滿了(最多 4 人)'); break;
    case 'lobby':
      NET.players = m.players; NET.stars = m.stars; NET.code = m.code; applyChars();
      lobbyView();
      break;
    case 'presence':
      NET.players = m.players; applyChars();
      if (V) V.renderChips();
      else if ($('.intro')) introPlayers();
      break;
    case 'busy': NET.players = m.players; applyChars(); busyView(); break;
    case 'intro': NET.players = m.players; applyChars(); introView(GAME[m.g]); break;
    case 'play': playView(m); break;
    case 'cd': if (V) V.countdown(m.n); break;
    case 'score': if (V) V.setScores(m); break;
    case 'g':
      if (!V) break;
      if (m.e === 'end') { V.onTap = null; V.stage('<div class="big">🎉</div><div>結束囉!</div>'); SFX.go(); }
      else V.on(m);
      break;
    case 'results': NET.stars = m.stars; NET.players = m.pl; applyChars(); resultsView(m); break;
  }
}

/* =========================================================
   遊戲清單:host = 房主手機上跑的邏輯,view = 每台手機的畫面
   ========================================================= */
const GAMES = [
  {
    id: 'reaction', emoji: '⚡', name: '閃電快手', tag: '反應', color: '#ffbf1f', desc: '看到 ⭐ 就拍!',
    rules: ['等畫面出現 ⭐ 時,用最快速度拍下按鈕', '比的是每個人自己手機上的反應毫秒數,網路慢也公平!', '太早拍會出局一回合 🙈', '出現 💣 千萬別拍,拍到扣 1 分!共 5 回合'],
    host: hReaction, view: vReaction,
  },
  {
    id: 'math', emoji: '🧮', name: '算數小天才', tag: '益智', color: '#3fbf78', desc: '搶答算數題!',
    rules: ['每台手機會同時出現一道算式', '選出正確答案,最快答對的人得 1 分', '每題只能答一次,答錯就沒機會囉', '共 10 題,越後面越難:會出現乘除、先乘除後加減、括號!'],
    host: hMath, view: vMath,
  },
  {
    id: 'color', emoji: '🎨', name: '顏色對對碰', tag: '益智+反應', color: '#9b5cff', desc: '字和顏色一樣才拍!',
    rules: ['畫面會出現一個顏色的字,例如「紅」', '只有「字的意思」和「字的顏色」一樣時才拍!', '最快拍對得 1 分,拍錯扣 1 分', '共 12 題,小心別被騙了 😜'],
    host: hColor, view: vColor,
  },
  {
    id: 'memory', emoji: '🃏', name: '萌寵翻翻樂', tag: '益智', color: '#5b9bff', desc: '輪流翻牌找配對',
    rules: ['大家看到同一副牌,輪流翻兩張', '輪到你時手機會震動提醒', '翻到一樣的得 1 分,還能再翻一次', '全部配對完,分數最高的人獲勝!'],
    host: hMemory, view: vMemory, noCountdown: true,
  },
  {
    id: 'chess', emoji: '♟️', name: '暗棋大對決', tag: '益智', color: '#d9773f', desc: '翻棋吃子 2 人對戰',
    rules: ['2 人對戰!房間超過 2 人時抽籤決定誰上場,其他人觀戰', '輪到你時:翻開一顆棋,或把自己的棋走一格', '第一個翻棋的人,翻到什麼顏色就是那一方', '大吃小:帥 > 仕 > 相 > 俥 > 傌 > 炮 > 兵,但兵能吃帥、帥不能吃兵', '炮要隔著一顆棋跳過去吃,吃光對方或讓對方無路可走就贏了!'],
    host: hChess, view: vChess, noCountdown: true,
  },
  {
    id: 'shaft', emoji: '🪜', name: '小朋友下樓梯', tag: '反應', color: '#f2994a', desc: '一直往下跳!',
    rules: ['平台會一直往上升,要往下跳到平台上,別被天花板的尖刺刺到', '在畫面任何地方按住左右滑動就能移動(沒有按鍵),角色會跟著向左或向右跑', '綠色平台回血、尖刺平台扣血;還有輸送帶、彈簧和會碎掉的平台', '血量歸零或掉出畫面就出局', '下到最深樓層的人獲勝!'],
    host: hShaft, view: vShaft,
  },
  {
    id: 'morris', emoji: '⭕', name: '九子棋', tag: '益智', color: '#a0703f', desc: '連成三顆就能吃子',
    rules: ['2 人對戰,每人 9 顆棋;房間超過 2 人時抽籤上場、其他人觀戰', '棋子顏色可以自己選(點自己卡片上的「換色」),先輪流把棋子放到交叉點上', '同一條線連成三顆(成三)就能吃掉對方一顆棋;已經成三的棋受保護,不能吃', '棋子都放完後,沿著線把棋子移到旁邊的空點;只剩 3 顆時可以飛到任何空點!', '對方剩 2 顆或被困住沒路走,你就贏了!', '雙方連續走 20 步都沒有人吃子,或同一個局面出現 3 次,就是平手(飛行階段很容易僵持)'],
    host: hMorris, view: vMorris, noCountdown: true,
  },
  {
    id: 'heart', emoji: '❤️', name: '心臟病', tag: '撲克+反應', color: '#d63a4a', desc: '喊到一樣就快拍!',
    rules: ['2~4 人,一副 52 張撲克牌平均發給大家,牌面朝下', '輪流按「翻牌」翻開自己最上面一張,依序喊 A、2、3…10、J、Q、K,喊完 K 再從 A 開始', '翻出來的牌和喊的一樣 → 大家快拍牌桌(綠色桌布任何地方都可以)!最後拍(或沒拍)的人要把桌上整疊牌收走', '不一樣卻亂拍,也要收走整疊牌 😱', '手上的牌出完就安全過關(不用再翻、也不能再拍),一直玩到最後 —— 最後手上還有牌(牌最多)的人輸!'],
    host: hHeart, view: vHeart, noCountdown: true,
  },
  {
    id: 'bomb', emoji: '💣', name: '轟炸超人', tag: '動作+對戰', color: '#ff7043', desc: '放炸彈炸飛對手!',
    rules: ['2~4 人對戰,手機橫著拿畫面最大!左邊方向盤移動,右邊按鈕放炸彈', '炸彈會往上下左右噴火,炸開木箱可能掉出道具;被火燒到就出局', '道具:💣 多放一顆 · 🔥 火力變長 · 👟 跑更快 · 🛡️ 擋一次爆炸 · 🦶 可以踢炸彈 · 🌋 超級火力 · 💀 詛咒(碰到別人會傳染!)', '80 秒後場地會從外圈開始縮小,快躲到中間!', '每局最後活下來的人得 1 分,先拿 2 分的人獲勝!'],
    host: hBomb, view: vBomb, noCountdown: true,
  },
  {
    id: 'checkers', emoji: '🔮', name: '跳棋', tag: '益智+對戰', color: '#b9783f', desc: '連跳過關,搶先到對面!',
    rules: ['2~4 人,每人 10 顆彈珠放在自己的三角形;手機橫著拿棋盤最大', '輪到你時:點一顆自己的彈珠,再點亮起來的洞', '可以走到旁邊的空洞,或跳過一顆彈珠(誰的都可以);跳過去後還能繼續連跳!', '最先把 10 顆彈珠全部移到「對面」三角形的人獲勝', '每回合 40 秒,時間到會自動幫你走一步'],
    host: hCheckers, view: vCheckers, noCountdown: true,
  },
  {
    id: 'flood', emoji: '🌊', name: '填色大作戰', tag: '益智+競速', color: '#3b82f6', desc: '一樣的棋盤,比誰先填滿!',
    rules: ['大家拿到一模一樣的彩色棋盤,同時開始比賽', '點下面的顏色按鈕,左上角的區域就會變成那個顏色,吞掉相連的同色格子', '在步數限制內把整個棋盤變成同一個顏色就完成了!', '最先完成得 3 分、第二名 2 分、之後 1 分;步數用完或時間到還沒完成就沒分', '共 3 局:14×14、18×18、22×22,可以看到每個人的小棋盤進度'],
    host: hFlood, view: vFlood, noCountdown: true,
  },
  {
    id: 'parking', emoji: '🅿️', name: '停車大對決', tag: '競速+3D', color: '#ff7a1a', desc: '3 局停車比賽,誰停得又快又準!',
    rules: ['大家拿到同一個停車場,倒數完一起出發', '左邊搖桿指向要去的方向(上下左右是畫面上的方向),右邊按「前進」或「倒車」', '把車停進發光的格子,停穩就完成;撞車 +2 秒、撞飛三角錐 +1 秒', '香蕉皮會讓車子轉圈圈;格子越來越窄,慢慢來', '有些關卡會停電、方向盤裝反、或有阿姨來搶車位!', '3 局越來越難,時間最短的拿最多分'],
    host: hParking, view: vParking, noCountdown: true,
  },
  {
    id: 'big2', emoji: '🃏', name: '大老二', tag: '撲克+對戰', color: '#1e7a4a', desc: '打 5 局比誰賺最多,剩幾張就賠多少錢!',
    rules: ['2~4 人,每人起始資金 $1000,打 5 局(有人破產就提前結束),最後錢最多的人贏', '大小:3 最小,接著 4、5…K、A,2 最大;同點數比花色 ♣ < ♦ < ♥ < ♠', '可以出單張、對子、五張牌(順子、葫蘆、鐵支、同花順),要出一樣張數而且比桌上大,不然就按「過」', '五張牌要出「同牌型」才能比大小:順子只能被更大的順子壓、葫蘆只能被更大的葫蘆壓;只有「鐵支」和「同花順」可以壓過任何五張牌(同花順比鐵支大)', '大家都過了,最後出牌的人可以重新自由出牌;拿到 ♣3 的人先出,第一手要包含 ♣3', '每局最先把牌出完的人贏錢:輸家付「底 $50 + 剩下的張數 × $10」,剩 10 張以上 ×2、一張都沒出(全關)×3', '手牌只有自己看得到,不會出可以按「💡 提示」'],
    host: hBig2, view: vBig2, noCountdown: true,
  },
  {
    id: 'seven', emoji: '7️⃣', name: '排七', tag: '撲克+策略', color: '#c8102e', desc: '從 7 開始接龍,蓋牌點數最少的贏',
    rules: ['2~4 人,52 張牌全部發完,手牌只有自己看得到', '拿到 ♠7 的人先出 ♠7;之後每種花色都從 7 開始,往兩邊一張一張接(6、8、5、9…)', '能接就一定要出!一張都接不上,才要選一張「蓋牌」', '全部出完後,把自己蓋的牌點數加起來(A=1…J=11、Q=12、K=13)', '點數最少的人贏,所以大牌最好早點出掉'],
    host: hSeven, view: vSeven, noCountdown: true,
  },
  {
    id: 'schulte', emoji: '🔢', name: '專注力方格', tag: '專注+競速', color: '#7c5cff', desc: '依序點 1、2、3…,比誰最快!',
    rules: ['大家拿到同一張方格,裡面有 1 到最後一個數字,位置全部打亂', '倒數完一起開始,依序從 1 點到最後一個,越快越好', '點錯一次罰 0.5 秒,所以不要亂點!', '3 局,方格大小由房主在開始前選(3×3 到 7×7,三局可以一樣也可以不一樣),每局看你的速度還有等級(S 最厲害)', '每局第 1 名 5 分、第 2 名 3 分…,3 局總分最高的人贏,最後也會列出 3 局的總時間'],
    host: hSchulte, view: vSchulte, opts: schOpts, noCountdown: true,
  },
  {
    id: 'tower', emoji: '🏗️', name: '高樓疊疊樂', tag: '反應+競速', color: '#2f8fe8', desc: '吊車放樓層,完美連擊有加乘!',
    rules: ['大家同時開始,各自在自己的手機上蓋大樓', '吊車會左右擺動,擺到大樓正上方時點一下畫面,把這一層放下去', '每蓋一層 10 分;對得剛剛好是「完美」,而且連續完美有加乘:×2、×3、×4,最多 ×5!', '連續 3 次完美可以回一顆 ❤️;沒對準加乘就歸零', '歪太多會整層掉下去扣一顆 ❤️;3 顆愛心用完就停在那裡', '越高吊車擺得越快、大樓也會晃,100 秒內分數最高的人獲勝!'],
    host: hTower, view: vTower, noCountdown: true,
  },
  {
    id: 'xqmj', emoji: '🀄', name: '象棋麻將', tag: '麻將+策略', color: '#c0392b', desc: '象棋牌打麻將,可吃可碰,一局接一局累積',
    rules: ['2~4 人,32 張象棋牌(紅:帥 仕仕 相相 俥俥 傌傌 炮炮 兵x5;黑同理),每人 4 張,莊家 5 張;一局接一局打,分數累積,打到開局的房主按「結算」為止,總分最高的人贏', '輪到你:摸一張牌,再打出一張;自己摸到湊成「一組 + 一對」就能按「自摸」', '一組 = 同色的 帥仕相、俥傌炮(黑:將士象、車馬砲),或同色的三張兵(卒);一對 = 兩張一模一樣的牌,或「帥 + 將」', '別人打出來的牌:湊成胡牌就能「胡」(放槍);手上有兩張同色的兵(卒)就能「碰」(誰打的都行);能和手上兩張湊成順子就能「吃組」(誰打的都能吃,湊成的那一組亮在桌上)。優先順序:胡 > 碰 > 吃組 > 吃牌', '輪到你之前,上家剛打的牌可以「吃牌」:拿來代替摸牌,不管湊不湊得成組,再打出一張(不能馬上打回同一張),多一個換牌的機會;不想吃就按「不吃,摸牌」(不限時間,可以慢慢想)', '吃組 / 碰之後那一組亮在桌上,手上剩 2 張,打出一張後剩 1 張,等著湊成一對', '想聽牌可以在打牌時按「聽牌」,之後電腦自動幫你摸打、遇到就胡;第一手就聽叫「現聽」', '台數:自摸 2、將帥聽令 2、紅一色 1、黑一色 1、兵卒一家 2、五兵合縱 5、五卒連橫 5、螞蟻雄兵(2 馬 + 3 兵)2、天胡 6、地胡 6、人胡 2、海底 1、聽牌 1、現聽 2', '胡牌得「底 1 + 台數」分;莊家胡牌連莊,否則換下一位當莊;牌山摸完沒人胡就流局(莊家連莊)。每局結束時,開局的房主可以按「結算」結束遊戲'],
    host: hXqmj, view: vXqmj, noCountdown: true,
  },
  {
    id: 'g2048', emoji: '🔶', name: '2048', tag: '益智+競速', color: '#f59b3b', desc: '滑動合併方塊,限時比誰分數高!',
    rules: ['大家同時開始,各自在自己的手機上玩 2048', '在畫面上滑動(電腦用方向鍵),每個方塊只會往那個方向推一格', '推到一樣的數字會合成一個(2+2=4、4+4=8…),合成出來的數字就是你得到的分數;沒有被推到的不會自己合併', '每次移動後會多出一個新方塊;格子塞滿又不能合併就卡死了', '時間由房主選(1 / 2 / 3 / 5 / 10 分鐘,預設 5 分鐘),時間到分數最高的人獲勝!'],
    host: hG2048, view: vG2048, opts: g2048Opts, noCountdown: true,
  },
  {
    id: 'fence', emoji: '🐑', name: '圍籬笆', tag: '益智+競速', color: '#7fb04a', desc: '把點連成圍籬,圍出一個圈!',
    rules: ['大家同時拿到同一道題,比誰先解開!(Slitherlink 數回,《魔鬼的計謀 3》的圍籬謎題)', '在點與點之間畫線,連成「一個」封閉的圈:線不能分岔、不能交叉,也不能有兩個圈', '格子裡的數字 = 那一格四條邊中有線的邊數(0 的四周都沒有線,3 的四條邊有三條有線),沒有數字的格子線數不限', '點一下邊 → 畫線,再點 → X(這裡沒有線),再點 → 清除;按住拖曳可以一次畫很多條,從有線的地方開始拖就是橡皮擦', '數字剛好對會變綠色、畫太多會變紅色;卡住可以按「提示」(指出畫錯的線,或畫出一條確定的線,每次 +30 秒);也可以「放棄」這一局', '共 3 局(難度由房主選),先解開的人得 3 分、第 2 名 2 分、其他 1 分;沒解開(或放棄)沒有分數,總分最高的人獲勝'],
    host: hFence, view: vFence, opts: fenceOpts, noCountdown: true,
  },
  {
    id: 'solitaire', emoji: '♠️', name: '紙牌接龍', tag: '益智+競速', color: '#2f8f5b', desc: '大家同一副牌,比誰先接完!',
    rules: ['經典的克朗代克接龍:大家拿到同一副牌,各自玩,比誰先把牌接完', '目標:把 4 種花色的牌依序 A、2、3…K 放進右上角的基礎區', '牌列(下面 7 列)要「紅黑交錯、點數少 1」往下接,例如黑 7 可以接在紅 8 下面;空的牌列只能放 K', '點備用牌堆(左上角)翻牌,最上面一張可以用;翻完了再點一下會翻回去,次數不限;房主可以選一次翻 1 張或 3 張', '拖曳牌可以移動;點一下牌,會自動放進基礎區或放得下的牌列;牌都翻開了可以按「自動完成」', '「復原」退回上一步、「提示」指出可以走的步驟、「放棄」結束這一局', '時間(房主選 3 / 5 / 10 分鐘)內,先完成的人贏;沒人完成就比誰放進基礎區的牌最多。分數 = 基礎區的張數,完成的人再加 3 / 2 / 1 分'],
    host: hSolitaire, view: vSolitaire, opts: solOpts, noCountdown: true,
  },
  {
    id: 'guess', emoji: '🔐', name: '猜數字', tag: '益智+推理', color: '#3b5bdb', desc: '1A2B 密碼大挑戰,誰最少次猜中?',
    rules: ['房主的手機會藏一組密碼:3 或 4 個「不重複」的數字(0~9,可以是 0 開頭),大家猜同一組', '用鍵盤輸入一組數字,按「猜!」;每次都會告訴你幾 A 幾 B', 'A = 數字對、位置也對(綠燈);B = 數字有、但位置不對(黃燈)。例如密碼 1234,猜 1325 → 1A2B', '「筆記」打開後點數字鍵,可以標記 ✗(一定沒有)或 ✓(一定有),幫你推理', '每局最多猜 10 次、有時間限制;別人只看得到你猜了幾次、幾 A 幾 B,看不到你猜什麼', '共 3 局,用最少次猜中的人得 3 分、第 2 名 2 分、其他猜中的 1 分(次數一樣比快);總分最高的人獲勝'],
    host: hGuess, view: vGuess, opts: guessOpts, noCountdown: true,
  },
  {
    id: 'bubble', emoji: '🫧', name: '泡泡龍對戰', tag: '益智+動作', color: '#2f97ff', desc: '瞄準、反彈、連消,把泡泡丟給對手!',
    rules: ['按住畫面拖曳瞄準,放開就發射;泡泡碰到左右的牆會反彈。3 顆以上同色連在一起就會消掉', '下面沒有東西撐住的泡泡會整串掉下來:一次消越多、掉越多,丟給對手的泡泡就越多', '對手丟來的泡泡(左下角的紅字)會在你「沒消到」的那一發從下面飛上來;趕快消泡泡可以先抵銷', '連續消 3 次、或一次掉 7 顆:送彩虹泡泡(碰到的顏色整片消)或炸彈(炸掉周圍)。灰色石頭要消掉旁邊的泡泡才會碎', '點左下角可以和下一顆交換;點對手的小畫面可以指定要攻擊誰,沒指定就輪流丟', '上面每隔幾秒會多一列,越來越快;8 秒沒發射會自動發射;60 秒後攻擊力變 1.5 倍', '泡泡超過虛線就出局,撐到最後的人贏;一局最多 2 分鐘,時間到比誰剩的泡泡少', '每局的得分 = 你贏過幾個對手;局數由房主選(1 / 3 / 5 局),總分最高的人獲勝'],
    host: hBubble, view: vBubble, opts: bubOpts, noCountdown: true,
  },
  {
    id: 'star', emoji: '🪐', name: '星軌郵差', tag: '反應+動作', color: '#6a5cff', desc: '點一下飛向下一顆星球,把信送到!',
    rules: ['大家同時出發、星圖一樣,各自在自己的手機上送信', '紙飛機會繞著星球轉;點一下畫面,就沿著虛線的方向飛出去', '飛進下一顆星球的軌道圈就送達,得 10 分;對準星球正中央是「正中」,連續正中加乘 ×2、×3…最多 ×5', '一次飛過好幾顆星球,每跳過一顆多 15 分;路上的小星星 +3 分;黃金星球分數加倍', '冰晶星球待太久會碎掉;有的星球會左右移動;小心繞著星球轉的隕石', '飛出畫面或撞到隕石,會回到上一顆星球、連擊歸零;90 秒內分數最高的人獲勝!'],
    host: hStar, view: vStar, noCountdown: true,
  },
  {
    id: 'cook', emoji: '🍳', name: '忙翻天食堂', tag: '合作+動作', color: '#ff9a3c', desc: '一起切菜、下鍋、出餐,別讓廚房亂成一團!',
    rules: ['2~4 人「合作」,大家在同一間廚房;人不夠可以加電腦隊友。手機橫著拿畫面最大', '左邊按住滑動 = 走路;右邊「拿 / 放」拿食材、放檯面、裝盤、出餐,「動作」切菜、洗碗、滅火,拿著食材時會往前丟', '左上角是客人點的菜,照著圖切好、煮好、裝到盤子裡,送到綠色箭頭的出餐口', '照順序出餐小費會加倍;鍋子煮太久會燒焦、甚至著火!', '8 個世界、40 關:馬路、浮橋、冰地、輸送帶、岩漿、傳送門…賺越多錢星星越多'],
    host: hCook, view: vCook, noCountdown: true, coop: true,
  },
];
const GAME = Object.fromEntries(GAMES.map(g => [g.id, g]));

/* ---------- 戰績(只存在這支手機裡):每款遊戲的場次、勝場、平手,加上連勝與最近紀錄 ---------- */
const TIERS = [
  { n: '新手', e: '🌱', w: 0 }, { n: '銅牌', e: '🥉', w: 5 }, { n: '銀牌', e: '🥈', w: 15 }, { n: '金牌', e: '🥇', w: 30 },
  { n: '白金', e: '💠', w: 60 }, { n: '鑽石', e: '💎', w: 100 }, { n: '傳說', e: '👑', w: 200 },
];
const tierOf = w => { let k = 0; TIERS.forEach((t, i) => { if (w >= t.w) k = i; }); return k; };
const emptyStats = () => ({ g: {}, log: [], streak: 0, best: 0 });
const getStats = () => { const x = store.get('stats', null); return x && typeof x === 'object' && x.g ? x : emptyStats(); };
const pct = (w, p) => (p ? Math.round(w / p * 100) + '%' : '—');
function statsTotal(st) {
  const t = { p: 0, w: 0, d: 0 };
  Object.entries(st.g).forEach(([id, x]) => { if (GAME[id]) { t.p += x.p; t.w += x.w; t.d += x.d; } });
  return t;
}
function recordResult(m) {
  if (!m.players.includes(NET.mySlot)) return null; // 觀戰不算
  const win = m.winners.includes(NET.mySlot);
  const r = win && (m.winners.length < m.players.length || m.players.length === 1 || GAME[m.g].coop) ? 'w' : win || !m.winners.length ? 'd' : 'l';
  const st = getStats();
  const x = st.g[m.g] || (st.g[m.g] = { p: 0, w: 0, d: 0 });
  x.p++;
  if (r === 'w') x.w++; else if (r === 'd') x.d++;
  st.streak = r === 'w' ? st.streak + 1 : r === 'l' ? 0 : st.streak;
  st.best = Math.max(st.best, st.streak);
  st.log.unshift({ g: m.g, r, t: Date.now(), m: NET.solo ? 's' : 'r', n: m.players.length - 1,
    o: m.players.filter(s => s !== NET.mySlot).map(s => { const p = pinfo(s); return (p.bot ? '🤖' : '') + p.name; }) });
  st.log.length = Math.min(st.log.length, 20);
  store.set('stats', st);
  return { r, x };
}

/* =========================================================
   畫面:首頁(手遊風格的開始選單)
   ========================================================= */
const ribbon = (text, cls = '') => `<div class="ribbon ${cls}"><span>${text}</span></div>`;

function home() {
  resetView();
  app.innerHTML = '';
  const roomParam = new URLSearchParams(location.search).get('room') || '';
  const h = el('div', 'screen home2'), won = statsTotal(getStats()).w;
  h.innerHTML = `
    <div class="art">${[[13, 25, 0], [88, 23, .9], [52, 5, 1.7], [70, 62, 2.2], [24, 51, 1.3]].map(([x, y, t]) => `<i class="spark" style="left:${x}%;top:${y}%;animation-delay:${t}s"></i>`).join('')}</div>
    <div class="htop">
      <label class="profile"><span class="ava">${charHTML(CHARS[myChar()])}</span>
        <input id="name" maxlength="8" placeholder="輸入你的暱稱" value="${esc(myName())}">${gl('pen')}</label>
      <button class="coin" id="stats" aria-label="我的戰績">${ui('tier' + tierOf(won))}<b>${won}</b><small>戰績</small></button>
      <button class="iconbtn" id="mute" aria-label="音效">${gl(S.muted ? 'mute' : 'sound')}</button>
    </div>
    <div class="hpanel">
      <button class="btn big hero orange" id="create"><span class="bi">${ui('house')}</span><span class="bt">建立房間<small>邀請朋友一起玩</small></span>${gl('next')}</button>
      <div class="hrow2">
        <button class="btn big green" id="solo"><span class="bi">${ui('robot')}</span><span class="bt">單人遊戲<small>對戰電腦</small></span></button>
        <button class="btn big blue" id="busg"><span class="bi">${ui('mount')}</span><span class="bt">闖關模式<small>開放城市・滑翔・塔防</small></span></button>
      </div>
      <div class="joinbox">
        <input class="field" id="code" inputmode="numeric" pattern="[0-9]*" maxlength="4" placeholder="輸入房號" value="${esc(roomParam)}">
        <button class="btn blue" id="join">加入</button>
      </div>
      ${CLOUD_URL ? `<button class="hidea" id="ideas">${gl('bulb')}遊戲建議・留言給我們</button>` : ''}
      <p class="tip">2~4 人各用自己的手機,建議連同一個 Wi-Fi・v${APP_VERSION}</p>
    </div>`;
  app.appendChild(h);

  const nameIn = $('#name', h), codeIn = $('#code', h);
  const saveName = () => store.set('name', nameIn.value.trim().slice(0, 8));
  nameIn.addEventListener('change', saveName);
  $('#create', h).addEventListener('click', () => { saveName(); createRoom(); });
  $('#solo', h).addEventListener('click', () => { saveName(); createSolo(); });
  const pickQ = m => e => {
      const o = e.target.closest('.qopt');
      if (o) { m.remove(); if (o.dataset.q === 'cook') cookPick(); else if (o.dataset.q === 'cookf') { unlockAudio(); saveName(); createRoom(() => { addBot(); hostStartGame(GAME.cook); }); } else if (o.dataset.q === 'cook1') { unlockAudio(); createSolo(); hostStartGame(GAME.cook); } else if (o.dataset.q === 'cl') { unlockAudio(); toast('正在叫貓咪過來…'); import('./catlife.js?t=' + Date.now()).then(M => M.catLife()).catch(e => { console.error(e); if ($('.play-cl')) home(); toast('3D 載入失敗,請檢查網路後再試一次'); }); } else if (o.dataset.q === 'ct') { unlockAudio(); toast('載入台中市區…'); import('./city.js?t=' + Date.now()).then(M => M.cityGame()).catch(e => { console.error(e); toast('3D 載入失敗,請檢查網路後再試一次'); }); } else if (o.dataset.q === 'wr') { unlockAudio(); toast('載入 3D 世界…'); import('./windray.js?t=' + Date.now()).then(M => M.windray()).catch(e => { console.error(e); toast('3D 載入失敗,請檢查網路後再試一次'); }); } else if (o.dataset.q === 'nw') nightwatch(); else if (o.dataset.q === 'bus') busGame(); else if (o.dataset.q === 'tower') towerEndless(); else if (o.dataset.q === 'star') starEndless(); else parkGame(); }
      else if (e.target === m || e.target.closest('.qx')) m.remove();
  };
  const cookPick = () => { // 忙翻天食堂:跟朋友還是自己玩
    const m = el('div', 'qmenu'); m.innerHTML = `<div class="qcard"><button class="iconbtn qx" aria-label="關閉">${gl('close')}</button>${ribbon('忙翻天食堂', 'orange')}
      <button class="qopt" data-q="cookf"><span class="qe">${ui('house')}</span><span><b>和朋友一起闖關</b><small>開房間、傳連結,朋友隨時能加入</small></span>${gl('next')}</button>
      <button class="qopt" data-q="cook1"><span class="qe">${ui('robot')}</span><span><b>自己闖關</b><small>電腦隊友陪你玩</small></span>${gl('next')}</button></div>`;
    m.addEventListener('click', pickQ(m)); app.appendChild(m);
  };
  $('#busg', h).addEventListener('click', () => { // 闖關模式:選要玩哪一個
    saveName();
    const m = el('div', 'qmenu');
    m.innerHTML = `<div class="qcard"><button class="iconbtn qx" aria-label="關閉">${gl('close')}</button>${ribbon('闖關模式', 'blue')}
      <button class="qopt" data-q="cook"><span class="qe">${gico(GAME.cook)}</span><span><b>忙翻天食堂</b><small>和朋友一起闖關・8 個世界 40 關${(store.get('cookStars', []).some(Boolean) ? `・★${store.get('cookStars', []).reduce((a, b) => a + (b || 0), 0)}` : '・電腦隊友陪你玩')}</small></span>${gl('next')}</button>
      <button class="qopt" data-q="ct"><span class="qe ctico"></span><span><b>中城夜行</b><small>3D 開放城市・開車、飛行、滑翔、劇情</small></span>${gl('next')}</button>
      <button class="qopt" data-q="cl"><span class="qe clico"></span><span><b>貓咪日常</b><small>日式動畫風 3D 養貓・摸摸、餵飯、玩耍、看牠長大</small></span>${gl('next')}</button>
      <button class="qopt" data-q="wr"><span class="qe wrico"></span><span><b>風鰩:浮島之歌</b><small>3D 滑翔冒險・3 個區域 + 自由翱翔</small></span>${gl('next')}</button>
      <button class="qopt" data-q="nw"><span class="qe" style="background:url(${nwIcon()}) center/cover"></span><span><b>燈塔守夜人</b><small>有挑戰的塔防・${NW_LEVELS.length} 關 + 無盡${nwStars().some(Boolean) ? `・★${nwStars().reduce((a, b) => a + b, 0)}` : ''}</small></span>${gl('next')}</button>
      <button class="qopt" data-q="bus"><span class="qe" style="background:linear-gradient(#bfe6ff,#7cc4ff)">${ui('bus')}</span><span><b>公車大塞車</b><small>點公車開出停車場、載乘客</small></span>${gl('next')}</button>
      <button class="qopt" data-q="park"><span class="qe">${gico(GAME.parking)}</span><span><b>停車大師</b><small>3D 開車停進格子・${PK_PLAN.length} 關</small></span>${gl('next')}</button>
      <button class="qopt" data-q="tower"><span class="qe">${gico(GAME.tower)}</span><span><b>無限高樓</b><small>一個人一直疊,沒有時間限制${recGet('tower') ? `・最高 ${recGet('tower')} 層` : ''}</small></span>${gl('next')}</button>
      <button class="qopt" data-q="star"><span class="qe">${gico(GAME.star)}</span><span><b>無限星軌</b><small>一直飛到愛心用完${recGet('starEnd') ? `・最高 ${recGet('starEnd')} 分` : ''}</small></span>${gl('next')}</button></div>`;
    m.addEventListener('click', pickQ(m));
    app.appendChild(m);
    SFX.tap();
  });
  $('#join', h).addEventListener('click', () => { saveName(); joinRoom(codeIn.value); });
  codeIn.addEventListener('keydown', e => { if (e.key === 'Enter') { saveName(); joinRoom(codeIn.value); } });
  $('#stats', h).addEventListener('click', () => statsView());
  $('#ideas', h)?.addEventListener('click', () => { saveName(); SFX.tap(); ideasView(); });
  $('#mute', h).addEventListener('click', e => {
    S.muted = !S.muted;
    store.set('muted', S.muted); soundMode();
    e.currentTarget.innerHTML = gl(S.muted ? 'mute' : 'sound');
  });
}

function waitCard(icon, html, btnText) {
  resetView();
  app.innerHTML = '';
  const d = el('div', 'screen wait', `<div class="panel wcard"><div class="spin">${icon}</div><p>${html}</p><button class="btn white sm">${btnText}</button></div>`);
  app.appendChild(d);
  $('button', d).addEventListener('click', () => leaveRoom());
}
function showWait(msg) { waitCard(ui('glass'), esc(msg), '取消'); }

function playerChipsHTML(withStars) {
  return NET.players.map(p => {
    const P = PLAYERS[p.slot];
    const tags = (p.bot ? '<span class="ptag">電腦</span>' : '') + (p.slot === 0 ? '<span class="ptag">房主</span>' : '') + (p.slot === NET.mySlot ? '<span class="ptag me">我</span>' : '');
    return `<div class="pchip${p.online ? '' : ' off'}" style="--c:${P.color};--soft:${P.soft}">
      <span class="pemo pface">${P.emoji}</span><span class="pname">${esc(PLAYERS[p.slot].name)}</span>${tags}
      ${withStars ? `<span class="pstar">${ui('star')}${NET.stars[p.slot] || 0}</span>` : ''}</div>`;
  }).join('');
}

/* ---------- 房間大廳:四個座位 + 關卡選擇 ---------- */
function seatHTML(slot) {
  const isHost = NET.role === 'host';
  const p = NET.players.find(x => x.slot === slot);
  if (!p) {
    return `<div class="seat empty${isHost ? ' can' : ''}" data-slot="${slot}">
      <div class="ava-big">${gl(isHost ? 'plus' : 'wait')}</div><b class="sname">${isHost ? '加電腦' : '等待中'}</b></div>`;
  }
  const P = PLAYERS[slot];
  const tags = (p.bot ? '<span class="ptag">電腦</span>' : '') + (slot === 0 ? '<span class="ptag">房主</span>' : '') + (slot === NET.mySlot ? '<span class="ptag me">我</span>' : '');
  return `<div class="seat${p.online ? '' : ' off'}${slot === NET.mySlot ? ' mine' : ''}" style="--c:${P.color};--soft:${P.soft}">
    ${slot === NET.mySlot ? `<i class="swap">${gl('pen')}</i>` : ''}
    ${isHost && p.bot ? `<button class="kick" data-slot="${slot}" aria-label="移除電腦">${gl('close')}</button>` : ''}
    <div class="sart">${P.full}</div><b class="sname">${esc(PLAYERS[slot].name)}</b>
    <div class="stags">${tags}</div>${NET.stars[slot] ? `<div class="sstar">${ui('star')}${NET.stars[slot]}</div>` : ''}</div>`;
}

/* ---------- 遊戲分類(房主選遊戲:先選分類,再選遊戲) ---------- */
const CATS = [
  { id: 'reaction', emoji: '⚡', name: '反應', color: '#f2b52a', desc: '比誰手最快', bg: '#fff0c2', bd: '#f5c24a', tc: '#7a5200', sc: '#6b4a00', art: '--bs:354.61%;--bx:5.29%;--by:5.26%' },
  { id: 'puzzle', emoji: '🧠', name: '益智', color: '#3fbf78', desc: '動動腦', bg: '#daf6e3', bd: '#59c98a', tc: '#fff', sc: '#1f7a4a', art: '--bs:354.61%;--bx:50.42%;--by:5.26%' },
  { id: 'board', emoji: '♟️', name: '棋類', color: '#3a7bd5', desc: '輪流下棋', bg: '#d9e8ff', bd: '#5b9be8', tc: '#fff', sc: '#1f4f93', art: '--bs:354.61%;--bx:95.68%;--by:5.26%' },
  { id: 'card', emoji: '🃏', name: '撲克牌', color: '#d94f78', desc: '牌桌上見', bg: '#ffdbe6', bd: '#ef7c9c', tc: '#fff', sc: '#a02a50', art: '--bs:354.61%;--bx:5.29%;--by:74.74%' },
  { id: 'action', emoji: '🏁', name: '動作競速', color: '#ff8a1f', desc: '即時對決', bg: '#ffe2c2', bd: '#ffa24d', tc: '#fff', sc: '#a85400', art: '--bs:354.61%;--bx:50.42%;--by:74.74%' },
  { id: 'all', emoji: '🎲', name: '全部遊戲', color: '#7c5cff', desc: '一次看完', bg: '#e4dbff', bd: '#9b84ff', tc: '#fff', sc: '#4d34b8', art: '--bs:354.61%;--bx:95.68%;--by:74.74%' },
];
const GAME_CATS = { // 一個遊戲可以在好幾個分類裡
  reaction: ['reaction'], color: ['reaction'], heart: ['reaction', 'card'], shaft: ['reaction', 'action'], schulte: ['reaction', 'puzzle'],
  math: ['puzzle'], memory: ['puzzle'], flood: ['puzzle'],
  chess: ['board'], morris: ['board'], checkers: ['board'],
  big2: ['card'], seven: ['card'],
  bomb: ['action'], parking: ['action'], tower: ['reaction', 'action'], xqmj: ['card', 'board'], g2048: ['puzzle'], fence: ['puzzle'], solitaire: ['puzzle', 'card'], guess: ['puzzle'],
  bubble: ['puzzle', 'action'], star: ['reaction', 'action'], cook: ['action'],
};
/* 遊戲卡片的圖示:assets/game_icons.webp 是 4 x 6 的素材圖(tools/game_icons.py),順序要和這裡一樣 */
const GAME_ICON = ['reaction', 'math', 'color', 'memory', 'chess', 'shaft', 'morris', 'heart', 'bomb', 'checkers', 'flood', 'parking', 'big2', 'seven', 'schulte', 'tower', 'xqmj', 'g2048', 'fence', 'solitaire', 'guess', 'bubble', 'star', 'cook'];
const inCat = (g, c) => c === 'all' || (GAME_CATS[g.id] || []).includes(c);

/* ---------- 個人最佳紀錄(存在這支手機裡):反應類遊戲要記「最快幾秒」 ---------- */
function recBest(key, val, higher, sub) { // 破紀錄就存起來,回傳 true
  if (!(val > 0)) return false;
  const r = store.get('records', {}), k = sub != null ? key + ':' + sub : key, old = r[k];
  if (old != null && (higher ? val <= old : val >= old)) return false;
  r[k] = val;
  store.set('records', r);
  return true;
}
const recGet = (key, sub) => { const r = store.get('records', {}), v = r[sub != null ? key + ':' + sub : key]; return v == null ? null : v; };
const recSec = ms => (ms / 1000).toFixed(ms < 10000 ? 3 : 2) + ' 秒';
function recList() { // [{g, label, text}]:有紀錄的遊戲
  const out = [], one = (id, label, text) => { const g = GAME[id]; if (g && text) out.push({ g, label, text }); };
  const f = (k, fn) => { const v = recGet(k); return v == null ? null : fn(v); };
  one('reaction', '最快反應', f('reaction', recSec));
  one('color', '最快拍對', f('color', recSec));
  one('heart', '最快拍牌', f('heart', recSec));
  one('shaft', '最深', f('shaft', v => 'B' + v + ' 層'));
  one('tower', '最高', f('tower', v => v + ' 層' + (recGet('towerPts') ? ' · ' + recGet('towerPts') + ' 分' : '')));
  const g48 = G2048_MINS.map(n => [n, n === 2 ? Math.max(recGet('g2048', 2) || 0, recGet('g2048') || 0) || null : recGet('g2048', n)]).filter(x => x[1] != null); // 舊版固定 120 秒,它的紀錄算在 2 分鐘
  if (g48.length) { one('g2048', '最高分', g48.map(([n, v]) => n + ' 分鐘 ' + v + ' 分').join(' · ')); out[out.length - 1].v48 = Object.fromEntries(g48); }
  one('star', '最高分', f('star', v => v + ' 分'));
  one('bubble', '一發最多', f('bubble', v => v + ' 顆'));
  const gss = [3, 4].map(d => [d, recGet('guess', d)]).filter(x => x[1] != null);
  if (gss.length) one('guess', '最少次數', gss.map(([d, v]) => d + ' 位數 ' + v + ' 次').join(' · '));
  const sol = [1, 3].map(d => [d, recGet('solitaire', d)]).filter(x => x[1] != null);
  if (sol.length) { one('solitaire', '最快完成', sol.map(([d, v]) => '一次' + d + '張 ' + slTime(v / 1000)).join(' · ')); out[out.length - 1].vsol = Object.fromEntries(sol); }
  const fnc = [4, 5, 6, 7, 8].map(n => [n, recGet('fence', n)]).filter(x => x[1] != null);
  if (fnc.length) { one('fence', '最快完成', fnc.map(([n, v]) => n + '×' + n + ' ' + recSec(v)).join(' · ')); out[out.length - 1].vfn = Object.fromEntries(fnc); }
  const sch = [3, 4, 5, 6, 7].map(n => [n, recGet('schulte', n)]).filter(x => x[1] != null);
  if (sch.length) one('schulte', '最快完成', sch.map(([n, v]) => n + '×' + n + ' ' + recSec(v)).join(' · '));
  return out;
}
function recChip(g) { // 遊戲卡片上的一行紀錄
  const r = recList().find(x => x.g.id === g.id);
  if (!r) return '';
  const short = g.id === 'schulte' ? (() => { const n = [5, 4, 6, 3, 7].find(x => recGet('schulte', x) != null); return n + '×' + n + ' ' + recSec(recGet('schulte', n)); })() : g.id === 'g2048' ? (() => { const x = [5, 3, 10, 2, 1].map(n => [n, r.v48[n]]).find(a => a[1] != null); return x[0] + ' 分鐘 ' + x[1] + ' 分'; })() : g.id === 'solitaire' ? (() => { const d = [1, 3].find(x => r.vsol[x] != null); return '一次' + d + '張 ' + slTime(r.vsol[d] / 1000); })() : g.id === 'fence' ? (() => { const x = [5, 6, 4, 7, 8].map(n => [n, r.vfn[n]]).find(a => a[1] != null); return x[0] + '×' + x[0] + ' ' + recSec(x[1]); })() : r.text;
  return `<span class="rec">${ui('trophy')}${short}</span>`;
}

function lobbyView() {
  const reopen = NET.pickerOpen;
  resetView();
  app.innerHTML = '';
  const isHost = NET.role === 'host';
  const enough = NET.players.filter(p => p.online).length >= 2;
  const hasBot = NET.players.some(p => p.bot);
  const d = el('div', 'screen lobby');
  d.innerHTML = `
    <div class="lbar">
      <button class="iconbtn" id="leave" aria-label="離開房間">${gl('back')}</button>
      <div class="roomtag">${NET.solo ? ui('robot') + '單人遊戲' : `房號<b>${esc(NET.code)}</b>`}</div>
      ${NET.solo ? '' : `<button class="iconbtn" id="share" aria-label="邀請朋友">${gl('share')}</button>`}
    </div>
    <section class="panel seats">${[0, 1, 2, 3].map(seatHTML).join('')}<p class="seathint">點自己的角色可以更換</p></section>
    ${isHost && hasBot ? `<div class="lvl">電腦強度<div class="seg">${BOT_LEVELS.map((n, i) => `<button class="lv${i === NET.level ? ' on' : ''}" data-l="${i}">${n}</button>`).join('')}</div></div>` : ''}
    ${isHost ? `${NET.cat ? `<div class="chead"><button class="iconbtn cback" aria-label="全部分類">${gl('back')}</button>${ribbon(CATS.find(c => c.id === NET.cat).name, 'blue')}</div>` : ribbon(enough ? '選擇遊戲分類' : '至少 2 人才能開始', 'blue')}
      ${NET.cat ? `<section class="games">${GAMES.filter(g => inCat(g, NET.cat)).map(g => `
        <button class="gcard" data-g="${g.id}" style="--g:${g.color}" ${enough ? '' : 'disabled'}>
          ${gico(g)}<b>${g.name}</b>${recChip(g) || `<span class="tag">${g.tag}</span>`}
        </button>`).join('')}
      </section>` : `<section class="cats">${CATS.map(c => `
        <button class="ccard" data-c="${c.id}" style="--g:${c.color};--bg:${c.bg};--bd:${c.bd};--tc:${c.tc};--sc:${c.sc};${c.art}" ${enough ? '' : 'disabled'}>
          <span class="cart"></span><b class="cname">${c.name}</b><small class="csub">${GAMES.filter(g => inCat(g, c.id)).length} 款・${c.desc}</small>
        </button>`).join('')}
      </section>`}` : `
      <section class="panel waiting"><div class="spin">${ui('dice')}</div><p>等房主選遊戲…</p></section>`}
    ${!NET.solo && NET.players.length < 4 ? '<p class="tip">把房號告訴朋友,或按右上角分享邀請連結</p>' : ''}`;
  app.appendChild(d);

  const sh = $('#share', d);
  if (sh) sh.addEventListener('click', shareRoom);
  $$('.seat.can', d).forEach(s => s.addEventListener('click', () => { addBot(); hostToLobby(); }));
  $$('.seat.mine', d).forEach(s => s.addEventListener('click', openPicker));
  $$('.kick', d).forEach(b => b.addEventListener('click', e => {
    e.stopPropagation();
    NET.players = NET.players.filter(p => !(p.bot && p.slot === +b.dataset.slot));
    hostToLobby();
  }));
  $$('.lv', d).forEach(b => b.addEventListener('click', () => { NET.level = +b.dataset.l; hostToLobby(); }));
  $('#leave', d).addEventListener('click', () => {
    if (!isHost || NET.solo || confirm('你是房主,離開後房間會解散,確定嗎?')) leaveRoom();
  });
  $$('.gcard', d).forEach(b => b.addEventListener('click', () => hostPickGame(b.dataset.g)));
  $$('.ccard', d).forEach(b => b.addEventListener('click', () => { SFX.tap(); NET.cat = b.dataset.c; lobbyView(); }));
  const cb = $('.cback', d);
  if (cb) cb.addEventListener('click', () => { SFX.tap(); NET.cat = null; lobbyView(); });

  if (reopen) openPicker();

  // 內容比螢幕長時,提示「往下滑還有更多遊戲」
  const hint = el('button', 'scrollhint', gl('down') + (NET.cat ? '還有更多遊戲' : '還有更多分類'));
  d.appendChild(hint);
  const upd = () => { hint.classList.toggle('on', isHost && d.scrollHeight - d.scrollTop - d.clientHeight > 24 ); };
  hint.addEventListener('click', () => d.scrollBy({ top: d.clientHeight * 0.7, behavior: 'smooth' }));
  d.addEventListener('scroll', upd);
  setTimeout(upd, 50);
}

/* 選角色面板:8 個角色,被別人選走的會變灰並標示是誰 */
function openPicker() {
  NET.pickerOpen = true;
  const old = $('.sheetbg');
  if (old) old.remove();
  const me = NET.players.find(p => p.slot === NET.mySlot);
  const bg = el('div', 'sheetbg');
  bg.innerHTML = `<div class="sheet"><h3>選擇你的角色</h3><div class="chargrid">${CHARS.map((c, i) => {
    const owner = NET.players.find(p => p.ch === i && p.slot !== NET.mySlot);
    const on = me && me.ch === i;
    return `<button class="cc${on ? ' on' : ''}${owner ? ' taken' : ''}" data-i="${i}" style="--c:${c.color};--soft:${c.soft}" ${owner ? 'disabled' : ''}>
      <span class="ci"><img src="assets/chars/${c.id}.png" alt=""></span><b>${c.name}</b>${owner ? `<i class="by">${esc(PLAYERS[owner.slot].name)}</i>` : on ? '<i class="by me">我</i>' : ''}</button>`;
  }).join('')}</div><button class="btn big green done"><span class="bt">完成</span></button></div>`;
  app.appendChild(bg);
  $$('.cc', bg).forEach(b => b.addEventListener('click', () => { SFX.tap(); pickChar(+b.dataset.i); }));
  const close = () => { NET.pickerOpen = false; bg.remove(); };
  $('.done', bg).addEventListener('click', close);
  bg.addEventListener('pointerdown', e => { if (e.target === bg) close(); });
}

async function shareRoom() {
  const url = location.origin + location.pathname + '?room=' + NET.code;
  const text = `來玩萌萌派對!房號 ${NET.code}`;
  try {
    if (navigator.share) { await navigator.share({ title: '萌萌派對', text, url }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(text + ' ' + url); toast('邀請連結已複製 ✨'); }
  catch (e) { toast('房號:' + NET.code); }
}

function busyView() { waitCard(ui('dice'), '大家正在玩一局<br>下一局就能一起玩囉!', '離開房間'); }

/* ---------- 規則說明 ---------- */
function introView(g) {
  resetView();
  app.innerHTML = '';
  const isHost = NET.role === 'host';
  const d = el('div', 'screen intro');
  d.style.setProperty('--g', g.color);
  d.innerHTML = `
    <div class="icard">
      <div class="ihero">${gico(g)}</div>
      ${ribbon(g.name)}
      <p class="idesc">${g.desc}</p>
      <ol class="rules">${g.rules.map((r, i) => `<li><i>${i + 1}</i><span>${r}</span></li>`).join('')}</ol>
      <div class="players small-chips"></div>
    </div>
    <div class="ibar">${isHost ? `<button class="iconbtn toback" aria-label="換遊戲">${gl('back')}</button><button class="btn big green go"><span class="bi">${gl('play')}</span><span class="bt">開始遊戲</span></button>`
    : `<p class="waittxt"><span class="spin-s">${ui('glass')}</span> 等房主按開始…</p>`}</div>`;
  app.appendChild(d);
  introPlayers();
  if (isHost && g.opts) g.opts(d);
  if (isHost) {
    $('.go', d).addEventListener('click', () => hostStartGame(g));
    $('.toback', d).addEventListener('click', hostToLobby);
  }
}
function introPlayers() {
  const box = $('.intro .players');
  if (box) box.innerHTML = playerChipsHTML(false);
}

/* =========================================================
   遊戲畫面(每台手機):上方計分、中間舞台、下方自己的按鈕區
   ========================================================= */
function exitBtn() {
  const b = el('button', 'exit', '✕');
  let armed = false, t = null;
  b.addEventListener('pointerdown', e => {
    e.preventDefault();
    e.stopPropagation();
    if (armed) {
      clearTimeout(t);
      // 等手指放開再換畫面:一按下就換的話,同一下會點到新畫面同位置的「離開房間」,直接跳回首頁
      let left = false;
      const go = () => { if (left) return; left = true; setTimeout(() => { if (!b.isConnected) return; if (NET.role === 'host') hostToLobby(); else leaveRoom(); }, 60); };
      addEventListener('pointerup', go, { once: true }); addEventListener('pointercancel', go, { once: true });
      return;
    }
    armed = true;
    b.classList.add('armed');
    b.textContent = NET.role === 'host' ? '結束?' : '離開?';
    t = setTimeout(() => { armed = false; b.classList.remove('armed'); b.textContent = '✕'; }, 2000);
  });
  return b;
}

function playView(m) {
  const g = GAME[m.g];
  const T = resetView();
  app.innerHTML = '';
  const me = PLAYERS[NET.mySlot];
  NET.curG = g.id;
  const root = el('div', 'play play-' + g.id);
  setTimeout(() => { root.style.animation = 'none'; root.style.opacity = 1; }, 450); // 進場淡入只要 0.3 秒;3D 載入讓手機忙的時候動畫會卡在半透明(整個畫面霧霧的),時間到就強制拿掉
  root.style.setProperty('--c', me.color);
  root.style.setProperty('--soft', me.soft);
  root.innerHTML = `
    <div class="topbar"><div class="chips"></div></div>
    <div class="stage"><div class="sin"></div></div>
    <div class="pad"></div>`;
  $('.topbar', root).prepend(exitBtn());
  app.appendChild(root);

  const chipsEl = $('.chips', root), sin = $('.sin', root), pad = $('.pad', root);
  const v = {
    g, T, root, pad, me: NET.mySlot,
    players: m.players,
    scores: { ...m.scores },
    onTap: null,
    on: () => {},
    stage(html) { sin.innerHTML = html; },
    send(o) { sendInput({ t: 'in', ...o }); },
    renderChips() {
      chipsEl.innerHTML = v.players.map(s => {
        const p = pinfo(s);
        return `<div class="chip${s === v.me ? ' me' : ''}${p.online ? '' : ' off'}" data-s="${s}" style="--c:${p.color};--soft:${p.soft}">
          <span class="ce">${p.emoji}</span><span class="cn">${s === v.me ? '我' : esc(p.name)}</span><b>${v.scores[s] || 0}</b></div>`;
      }).join('');
    },
    setScores(msg) {
      v.scores = { ...msg.scores };
      v.renderChips();
      if (!msg.pop) return;
      const { slot, v: val } = msg.pop;
      if (slot === v.me) {
        v.pop(val > 0 ? '+' + val : String(val), val < 0);
        if (val > 0) { SFX.good(); buzz(40); v.fx('good'); }
        else { SFX.bad(); buzz(120); v.fx('bad'); }
      }
      const chip = $(`.chip[data-s="${slot}"]`, chipsEl);
      if (chip) chip.classList.add('bump');
    },
    countdown(n) {
      v.stage(cdHTML(n));
      if (n > 0) SFX.tick(); else SFX.go();
    },
    pop(text, neg) {
      const p = el('div', 'pop' + (neg ? ' neg' : ''), text);
      pad.appendChild(p);
      setTimeout(() => p.remove(), 900);
    },
    fx(cls) {
      pad.classList.remove('good', 'bad', 'tapped');
      void pad.offsetWidth; // 重新觸發動畫
      pad.classList.add(cls);
    },
    lit(on) { pad.classList.toggle('lit', on); },
    out(on) { pad.classList.toggle('out', on); },
  };
  pad.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (v.onTap) v.onTap(e);
  });
  V = v;
  v.renderChips();
  g.view(v);
}

/* ---------- 結算 ---------- */
function resultsView(m) {
  resetView();
  app.innerHTML = '';
  const g = GAME[m.g];
  const isHost = NET.role === 'host';
  const sc = m.players.map(s => m.scores[s]);
  const order = m.players.map(s => ({ s, v: m.scores[s] })).sort((a, b) => b.v - a.v);
  const medal = v => ui(['medal1', 'medal2', 'medal3', 'rosette'][sc.filter(x => x > v).length]);
  const iWon = m.winners.includes(NET.mySlot);
  if (iWon) store.set('wins', store.get('wins', 0) + 1);
  const rec = recordResult(m);
  if (rec) cloudSync();
  const tb = statsTotal(getStats()).w - (rec && rec.r === 'w' ? 1 : 0);
  const tierUp = rec && rec.r === 'w' && tierOf(tb + 1) > tierOf(tb) ? TIERS[tierOf(tb + 1)] : null;
  const stand = order.slice().sort((a, b) => m.winners.includes(b.s) - m.winners.includes(a.s)); // 頒獎台:贏家站最高
  const title = g.coop && sc[0] > 0 ? `大家合作,最好的一天賺了 ${sc[0]} 元!` : m.winners.length === 0 ? '這一局沒有贏家'
    : m.winners.length > 1 ? `${m.winners.map(s => PLAYERS[s].emoji).join(' ')} 一起獲勝!`
      : `${PLAYERS[m.winners[0]].emoji} ${esc(pinfo(m.winners[0]).name)} 獲勝!`;

  const d = el('div', 'screen result');
  d.innerHTML = `
    <div class="rtitle3" role="img" aria-label="${iWon ? '勝利' : '遊戲結束'}" style="--n:${!m.winners.length ? 3 : m.winners.length > 1 && iWon && !g.coop ? 2 : iWon ? 0 : 1}"></div>
    <div class="podium"><div class="rays${iWon ? '' : ' dim'}"></div><div class="pbase">${[[50, 79, 138], [26.1, 64.5, 116], [73.9, 54.5, 116]].map(([px, by, h], k) => (stand[k] ? `
      <div class="pwho p${k}" style="--px:${px};--h:calc(${h}px * var(--ps, 1));--by:${by};animation-delay:${[.5, .3, .15][k]}s">${k === 0 && m.winners.length ? ui('crown') : ''}${PLAYERS[stand[k].s].full}</div>` : '')).join('')}</div></div>
    <h1 class="rname1">${title}</h1>
    ${iWon ? `<p class="youwin">${ui('star')}獲得一顆星星</p>` : ''}
    ${tierUp ? `<p class="tierup">${ui('tier' + TIERS.indexOf(tierUp))}升級為${tierUp.n}!</p>` : ''}
    ${rec ? `<p class="myrec">我的${g.name}戰績:${rec.x.w} 勝 / ${rec.x.p} 場 · 勝率 ${pct(rec.x.w, rec.x.p)}</p>` : ''}
    <div class="ranks">${order.map(({ s, v }, k) => {
    const p = pinfo(s);
    return `<div class="rank${s === NET.mySlot ? ' mine' : ''}" style="--c:${p.color};animation-delay:${k * 0.12}s">
        <span class="medal">${medal(v)}</span><span class="remo">${p.emoji}</span><span class="rname">${esc(p.name)}</span>
        <span class="rsc">${v}<small>分</small></span><span class="rstar">${ui('star')}${m.stars[s] || 0}</span>
      </div>`;
  }).join('')}
    </div>
    <div class="rbtns${isHost ? '' : ' guest'}">${isHost ? `
      <button class="btn big blue other"><span class="bi">${ui('dice')}</span><span class="bt">換遊戲</span></button>
      <button class="btn big green again"><span class="bi">${ui('replay')}</span><span class="bt">再玩一次</span></button>` : `
      <p class="waittxt"><span class="spin-s">${ui('glass')}</span> 等房主決定下一局…</p>
      <button class="btn white sm leave">離開房間</button>`}
    </div>`;
  app.appendChild(d);
  if (isHost) {
    $('.again', d).addEventListener('click', () => hostStartGame(g));
    $('.other', d).addEventListener('click', hostToLobby);
  } else {
    $('.leave', d).addEventListener('click', () => leaveRoom());
  }

  SFX.win();
  if (iWon) { confetti(); buzz([60, 60, 120]); }
}

function statsView() {
  resetView();
  app.innerHTML = '';
  const st = getStats(), tot = statsTotal(st), ti = tierOf(tot.w), tier = TIERS[ti], nx = TIERS[ti + 1];
  const lost = tot.p - tot.w - tot.d;
  const rows = GAMES.map(g => ({ g, x: st.g[g.id] || { p: 0, w: 0, d: 0 } }))
    .sort((a, b) => (b.x.p > 0) - (a.x.p > 0) || (b.x.w / (b.x.p || 1)) - (a.x.w / (a.x.p || 1)) || b.x.w - a.x.w);
  const medals = ['medal1', 'medal2', 'medal3'].map(ui);
  const mark = { w: ['勝', 'w'], l: ['敗', 'l'], d: ['平', 'd'] };
  const d = el('div', 'screen stats');
  d.innerHTML = `
    <div class="shdr"><button class="iconbtn shome" aria-label="回首頁">${gl('back')}</button>${ribbon('我的戰績', 'gold')}</div>
    <div class="tiercard">
      <div class="tem">${ui('tier' + ti)}</div>
      <div class="tinfo"><b>${tier.n}</b>
        <div class="tbarx"><i style="width:${nx ? Math.min(100, (tot.w - tier.w) / (nx.w - tier.w) * 100) : 100}%"></i></div>
        <small>${nx ? `再贏 ${nx.w - tot.w} 場升上${nx.n}` : '已經是最高等級!'}</small></div>
      <div class="troad">${TIERS.map((t, i) => `<span class="${i > ti ? 'no' : i === ti ? 'now' : ''}">${ui('tier' + i)}${t.n}</span>`).join('')}</div>
    </div>
    <div class="sgrid">
      <div><b>${tot.p}</b><small>總場次</small></div>
      <div><b>${tot.w}</b><small>勝場</small></div>
      <div><b>${pct(tot.w, tot.p)}</b><small>勝率</small></div>
      <div><b>${st.best}</b><small>最高連勝</small></div>
    </div>
    <p class="ssub">${tot.w} 勝 · ${lost} 敗 · ${tot.d} 平手${st.streak > 1 ? ` · 目前 ${st.streak} 連勝` : ''}</p>
    <h2 class="shead">${ui('trophy')}遊戲排名(依勝率)</h2>
    <div class="glist">${rows.map(({ g, x }, k) => `
      <div class="grow${x.p ? '' : ' none'}">
        <span class="gk">${x.p ? medals[k] || k + 1 : ''}</span>
        <span class="ge">${gico(g)}</span><span class="gn">${g.name}</span>
        <span class="gw">${x.p ? `${x.w}勝 / ${x.p}場` : '還沒玩過'}</span>
        <b class="gp">${pct(x.w, x.p)}</b>
      </div>`).join('')}</div>
    ${recList().length ? `<h2 class="shead">${ui('watch')}我的最佳紀錄</h2><div class="reclist">${recList().map(r => `<div class="recrow"><span class="ge">${gico(r.g)}</span><span class="gn">${r.g.name}</span><small>${r.label}</small><b>${r.text}</b></div>`).join('')}</div>` : ''}
    <h2 class="shead">${ui('scroll')}最近紀錄</h2>
    <div class="llist">${st.log.length ? st.log.slice(0, 10).map(e => {
    const g = GAME[e.g], dt = new Date(e.t);
    return `<div class="lrow"><i class="lm ${mark[e.r][1]}">${mark[e.r][0]}</i>${g ? `<span class="ge">${gico(g)}</span>` : ''}<span>${g ? g.name : esc(e.g)}</span>
        <small>${e.m === 's' ? '對電腦' : e.n ? `${e.n + 1} 人房` : '房間'} · ${dt.getMonth() + 1}/${dt.getDate()}</small></div>`;
  }).join('') : '<p class="lempty">還沒有紀錄,去玩一場吧!</p>'}</div>
    <p class="snote">${CLOUD_URL ? '戰績會同步到雲端,別人也能查到你。' : '戰績只存在這支手機裡;換手機或清除瀏覽器資料就會歸零。'}</p>
    <div class="sbtns">${CLOUD_URL ? `<button class="btn big green cloud"><span class="bi">${gl('globe')}</span><span class="bt">全部玩家排行</span></button>` : ''}<button class="btn big blue back"><span class="bi">${gl('back')}</span><span class="bt">回首頁</span></button>
      ${tot.p ? '<button class="btn white sm reset">清除戰績</button>' : ''}</div>`;
  app.appendChild(d);
  $$('.back, .shome', d).forEach(b => b.addEventListener('click', () => home()));
  const cb = $('.cloud', d);
  if (cb) cb.addEventListener('click', () => cloudView());
  const rs = $('.reset', d);
  if (rs) rs.addEventListener('click', () => { if (confirm('確定要清除所有戰績嗎?')) { store.set('stats', emptyStats()); store.set('wins', 0); store.set('records', {}); statsView(); } });
}

/* ---------- 雲端戰績(選用):把每位玩家的戰績存到 Firebase Realtime Database,任何人都能反查 ----------
   用法:建立一個 Realtime Database,把網址貼到 CLOUD_URL(例如 'https://xxx-default-rtdb.firebaseio.com'),
   規則用 tools/firebase_rules.json(players 是戰績、homes 是貓咪的一起養、ideas 是遊戲建議)。CLOUD_URL 空白時整個功能隱藏,遊戲照常運作。 */
const CLOUD_URL = 'https://little-game-d8f72-default-rtdb.asia-southeast1.firebasedatabase.app';
const myPid = () => { let id = store.get('pid', ''); if (!id) { id = Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4); store.set('pid', id); } return id; };
function cloudSync() {
  if (!CLOUD_URL) return;
  const st = getStats(), tot = statsTotal(st);
  const body = { name: myName() || CHARS[myChar()].name, ch: myChar(), t: Date.now(), p: tot.p, w: tot.w, d: tot.d, best: st.best, g: st.g, log: st.log.slice(0, 20) };
  fetch(CLOUD_URL + '/players/' + myPid() + '.json', { method: 'PUT', body: JSON.stringify(body), keepalive: true }).catch(() => { /* 離線就算了,下一場會再同步 */ });
}
/* 遊戲建議:公開的留言板。規則只准新增,不准改或刪別人的;要刪就到 Firebase 主控台的 ideas 底下刪 */
const IDEA_G = ['貓咪日常', '其他遊戲', '想要新遊戲', '回報問題'];
async function ideasView() {
  resetView(); app.innerHTML = '';
  const d = el('div', 'screen stats ideas'), url = CLOUD_URL + '/ideas'; let g = store.get('ideaG', 0), list = null, err = '', sending = false;
  d.innerHTML = `${ribbon('遊戲建議', 'gold')}
    <div class="ibox"><div class="ichip">${IDEA_G.map((n, i) => `<button data-i="${i}" class="${i === g ? 'on' : ''}">${n}</button>`).join('')}</div>
      <textarea maxlength="200" rows="3" placeholder="想加什麼、哪裡怪怪的,都可以寫" aria-label="建議內容">${esc(store.get('ideaT', ''))}</textarea>
      <div class="isend"><small></small><button class="btn green">送出留言</button></div></div>
    <p class="snote">大家都看得到,請不要寫電話、地址</p>
    <div class="ilist"><p class="lempty">讀取中…</p></div>
    <div class="sbtns"><button class="btn big blue back"><span class="bi">${gl('back')}</span><span class="bt">回首頁</span></button></div>`;
  app.appendChild(d);
  const tx = $('textarea', d), cnt = $('.isend small', d), box = $('.ilist', d), send = $('.isend .btn', d), me = myPid();
  const count = () => { cnt.textContent = `${tx.value.length}/200`; store.set('ideaT', tx.value); }; count(); tx.addEventListener('input', count);
  const why = r => (r.status === 401 || r.status === 403 ? '留言板還沒開通,要先更新 Firebase 的規則' : '連不上雲端,晚點再試試');
  const draw = () => {
    if (!list) { box.innerHTML = `<p class="lempty">${err}</p>`; return; }
    box.innerHTML = list.map(x => { const v = Object.keys(x.v || {}), t = new Date(x.t); return `<div class="irow"><div class="ihead"><b>${esc(x.n)}</b><i>${IDEA_G[x.g] || IDEA_G[1]}</i><small>${t.getMonth() + 1}/${t.getDate()}</small></div><p>${esc(x.x)}</p><button class="ilike ${v.includes(me) ? 'on' : ''}" data-id="${esc(x.id)}">+1 我也想要${v.length ? `・${v.length}` : ''}</button></div>`; }).join('') || '<p class="lempty">還沒有留言,來寫第一個吧!</p>';
  };
  const load = async () => {
    try { const r = await fetch(url + '.json?orderBy=%22%24key%22&limitToLast=80'); if (r.ok) list = Object.entries(await r.json() || {}).map(([id, x]) => ({ ...x, id })).sort((a, b) => b.t - a.t); else { list = null; err = why(r); } } catch (e) { list = null; err = '連不上雲端,晚點再試試'; }
    if (d.isConnected) draw();
  };
  $('.ichip', d).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; g = +b.dataset.i; store.set('ideaG', g); $$('.ichip button', d).forEach(q => q.classList.toggle('on', q === b)); SFX.tap(); });
  send.addEventListener('click', async () => {
    const x = tx.value.trim(); if (sending) return; if (x.length < 2) return toast('先寫一點內容再送出'); if (Date.now() - store.get('ideaL', 0) < 20000) return toast('剛剛才送出一則,等一下再寫');
    sending = true; send.disabled = true; const id = Date.now().toString(36).padStart(9, '0') + Math.random().toString(36).slice(2, 6).padEnd(4, '0'); let bad = '';
    try { const r = await fetch(`${url}/${id}.json`, { method: 'PUT', body: JSON.stringify({ n: (myName() || CHARS[myChar()].name).slice(0, 8), x, g, t: { '.sv': 'timestamp' } }) }); if (!r.ok) bad = why(r); } catch (e) { bad = '連不上雲端,留言先幫你留在這裡'; }
    sending = false; send.disabled = false; if (bad) return toast(bad); store.set('ideaL', Date.now()); tx.value = ''; store.set('ideaT', ''); if (!d.isConnected) return; count(); SFX.good(); toast('收到你的建議了,謝謝!'); load();
  });
  box.addEventListener('click', async e => {
    const b = e.target.closest('.ilike'); if (!b || b.disabled) return; const x = list.find(q => q.id === b.dataset.id), on = !(x.v || {})[me]; b.disabled = true; SFX.tap();
    try { const r = await fetch(`${url}/${x.id}/v/${me}.json`, on ? { method: 'PUT', body: 'true' } : { method: 'DELETE' }); if (!r.ok) throw 0; x.v = { ...x.v }; if (on) x.v[me] = true; else delete x.v[me]; } catch (e) { toast('沒有送出去,晚點再試試'); } if (d.isConnected) draw();
  });
  $('.back', d).addEventListener('click', () => home()); load();
}
async function cloudView(pid) {
  resetView();
  app.innerHTML = '';
  const d = el('div', 'screen stats');
  d.innerHTML = `${ribbon('玩家戰績', 'gold')}<p class="lempty"><span class="spin-s">${ui('glass')}</span> 讀取中…</p>`;
  app.appendChild(d);
  let all = null;
  try { all = await (await fetch(CLOUD_URL + '/players.json')).json() || {}; } catch (e) { /* 下面顯示失敗 */ }
  if (!d.isConnected) return;
  const back = () => `<div class="sbtns"><button class="btn big blue back"><span class="bi">${gl('back')}</span><span class="bt">${pid ? '回排行榜' : '回我的戰績'}</span></button></div>`;
  const bind = () => $('.back', d).addEventListener('click', () => (pid ? cloudView() : statsView()));
  if (!all) { d.innerHTML = `${ribbon('玩家戰績', 'gold')}<p class="lempty">連不上雲端,晚點再試試</p>${back()}`; return bind(); }
  const mark = { w: ['勝', 'w'], l: ['敗', 'l'], d: ['平', 'd'] };
  if (pid && all[pid]) {
    const x = all[pid], c = CHARS[x.ch] || CHARS[0], lost = x.p - x.w - x.d;
    const rows = GAMES.filter(g => x.g && x.g[g.id] && x.g[g.id].p).sort((a, b) => x.g[b.id].w / x.g[b.id].p - x.g[a.id].w / x.g[a.id].p);
    const log = Object.values(x.log || {});
    d.innerHTML = `${ribbon(esc(x.name), 'gold')}
      <div class="tiercard"><div class="tem"><img src="assets/chars/head_${c.id}.png" alt="" style="height:1.1em"></div>
        <div class="tinfo"><b>${ui('tier' + tierOf(x.w))}${TIERS[tierOf(x.w)].n}</b><small>${x.w} 勝 · ${lost} 敗 · ${x.d} 平 · 最高連勝 ${x.best || 0}</small></div></div>
      <div class="sgrid"><div><b>${x.p}</b><small>總場次</small></div><div><b>${x.w}</b><small>勝場</small></div><div><b>${pct(x.w, x.p)}</b><small>勝率</small></div><div><b>${x.best || 0}</b><small>最高連勝</small></div></div>
      <h2 class="shead">${ui('dice')}各遊戲</h2>
      <div class="glist">${rows.map(g => { const y = x.g[g.id]; return `<div class="grow"><span class="ge">${gico(g)}</span><span class="gn">${g.name}</span><span class="gw">${y.w}勝 / ${y.p}場</span><b class="gp">${pct(y.w, y.p)}</b></div>`; }).join('') || '<p class="lempty">還沒有紀錄</p>'}</div>
      <h2 class="shead">${ui('scroll')}最近對戰</h2>
      <div class="llist">${log.map(e => { const g = GAME[e.g], dt = new Date(e.t), o = e.o ? Object.values(e.o) : [];
        return `<div class="lrow"><i class="lm ${(mark[e.r] || mark.d)[1]}">${(mark[e.r] || mark.d)[0]}</i>${g ? `<span class="ge">${gico(g)}</span>` : ''}<span>${g ? g.name : esc(e.g)}${o.length ? ' · 對 ' + o.map(esc).join('、') : ''}</span><small>${dt.getMonth() + 1}/${dt.getDate()}</small></div>`; }).join('') || '<p class="lempty">還沒有紀錄</p>'}</div>
      ${back()}`;
    return bind();
  }
  const list = Object.entries(all).map(([id, x]) => ({ id, ...x })).sort((a, b) => b.w - a.w || b.p - a.p);
  d.innerHTML = `${ribbon('全部玩家', 'gold')}
    <input class="csearch" type="search" maxlength="8" placeholder="輸入名字查詢">
    <div class="glist clist"></div>
    <p class="snote">共 ${list.length} 位玩家 · 點名字看詳細戰績</p>
    <div class="sbtns"><button class="btn big blue back"><span class="bi">${gl('back')}</span><span class="bt">回我的戰績</span></button></div>`;
  const box = $('.clist', d);
  const draw = q => {
    const rs = list.filter(x => !q || String(x.name).includes(q));
    box.innerHTML = rs.map((x, k) => { const c = CHARS[x.ch] || CHARS[0];
      return `<div class="grow" data-id="${x.id}" style="cursor:pointer"><span class="gk">${!q && k < 3 ? ui('medal' + (k + 1)) : k + 1}</span><span class="ge"><img src="assets/chars/head_${c.id}.png" alt="" style="height:1.4em;vertical-align:middle"></span><span class="gn">${esc(x.name)}${x.id === myPid() ? '(我)' : ''}</span><span class="gw">${x.w}勝 / ${x.p}場</span><b class="gp">${pct(x.w, x.p)}</b></div>`; }).join('') || '<p class="lempty">找不到這位玩家</p>';
    $$('.grow', box).forEach(r => r.addEventListener('click', () => cloudView(r.dataset.id)));
  };
  draw('');
  $('.csearch', d).addEventListener('input', e => draw(e.target.value.trim()));
  bind();
}

function confetti() { // 彩色紙片(用 transform 動,手機比較順)
  const cs = ['#ff5d6c', '#ffd23f', '#4fb8ff', '#6fdc7a', '#a884ff', '#ff8fd0'];
  for (let i = 0; i < 46; i++) {
    const c = el('div', 'confetti' + (i % 4 === 0 ? ' r' : ''));
    c.style.cssText = `left:${Math.random() * 100}vw;--cc:${pick(cs)};--dx:${rand(-70, 70)}px;--ax:${(Math.random() * 2 - 1).toFixed(2)};animation-duration:${(2.2 + Math.random() * 2.4).toFixed(2)}s;animation-delay:${(Math.random() * .9).toFixed(2)}s`;
    document.body.appendChild(c);
    setTimeout(() => c.remove(), 5800);
  }
}

/* =========================================================
   房主:開局 / 結算
   ========================================================= */
function hostStartGame(g) {
  pruneOffline();
  if (NET.players.length < 2) { toast('至少要 2 人才能開始喔'); return hostToLobby(); }
  if (NET.hostT) NET.hostT.stop();
  const T = makeTimers();
  NET.hostT = T;
  const players = NET.players.map(p => p.slot);
  const H = { g, s: T, players, scores: {}, done: false, opts: (NET.opts && NET.opts[g.id]) || null }; // opts:房主在介紹畫面選的選項(例如舒爾特方格的大小)
  players.forEach(s => { H.scores[s] = 0; });
  H.bs = {};
  H.bc = m => { hostBroadcast(m); botsHear(H, m); };
  H.to = (slot, m) => { // 私密訊息:真人傳給他自己,電腦直接交給電腦的大腦
    const p = NET.players.find(x => x.slot === slot);
    if (p && p.bot) { const fn = BOTS[H.g.id]; if (fn) fn(H, slot, m, botSkill()); } else hostSendTo(slot, m);
  };
  H.online = s => { const p = NET.players.find(x => x.slot === s); return !!(p && p.online); };
  H.active = () => H.players.filter(H.online);
  H.add = (slot, v) => {
    H.scores[slot] += v;
    hostBroadcast({ t: 'score', scores: H.scores, pop: { slot, v } });
  };
  H.finish = () => {
    if (H.done) return;
    H.done = true;
    hostBroadcast({ t: 'g', e: 'end' });
    T.after(1500, () => hostResults(H));
  };
  H.countdown = cb => {
    let n = 3;
    const tick = () => {
      hostBroadcast({ t: 'cd', n });
      if (n === 0) T.after(600, cb);
      else { n--; T.after(800, tick); }
    };
    tick();
  };

  // 即時遊戲的主迴圈:依真實經過的時間補跑物理,手機卡頓時速度也不會變慢
  H.loop = (ms, fn) => {
    let acc = 0, last = performance.now();
    T.every(ms, () => {
      const now = performance.now();
      acc += Math.min(1500, now - last);
      last = now;
      for (let n = 0; acc >= ms && n < 40; n++) { fn(); acc -= ms; }
    });
  };

  NET.game = H;
  NET.phase = 'game';
  hostBroadcast({ t: 'play', g: g.id, players, scores: H.scores });
  H.logic = g.host(H);
  if (g.noCountdown) T.after(500, H.logic.start);
  else T.after(500, () => H.countdown(H.logic.start));
}

function hostResults(H) {
  const max = Math.max(...H.players.map(s => H.scores[s]));
  const winners = max > 0 ? H.players.filter(s => H.scores[s] === max) : [];
  winners.forEach(s => { NET.stars[s]++; });
  NET.game = null;
  NET.phase = 'results';
  hostBroadcast({ t: 'results', g: H.g.id, players: H.players, scores: H.scores, winners, stars: NET.stars, pl: NET.players });
}

/* =========================================================
   1. 閃電快手 ⚡
   ========================================================= */
function hReaction(H) {
  const R = 5;
  let round = 0, phase = 'idle';
  const out = new Set(), rts = new Map();
  const live = (r, fn) => () => { if (r === round) fn(); };
  const pending = () => H.active().filter(s => !out.has(s) && !rts.has(s));

  function next() {
    round++;
    if (round > R) return H.finish();
    out.clear();
    rts.clear();
    phase = 'wait';
    H.bc({ t: 'g', e: 'wait', round, R });
    const r = round;
    if (Math.random() < 0.45) {
      H.s.after(rand(1200, 2400), live(r, () => {
        if (phase !== 'wait') return;
        phase = 'bomb';
        H.bc({ t: 'g', e: 'bomb' });
        H.s.after(1300, live(r, () => {
          if (phase !== 'bomb') return;
          phase = 'wait';
          H.bc({ t: 'g', e: 'wait', round, R });
          H.s.after(rand(800, 2200), live(r, go));
        }));
      }));
    } else {
      H.s.after(rand(1600, 4000), live(r, go));
    }
  }
  function go() {
    if (phase !== 'wait') return;
    phase = 'go';
    H.bc({ t: 'g', e: 'go' });
    H.s.after(4000, live(round, decide));
  }
  function decide() {
    if (phase !== 'go') return;
    phase = 'done';
    let best = null;
    rts.forEach((rt, s) => { if (!best || rt < best.rt) best = { s, rt }; });
    if (best) H.add(best.s, 1);
    H.bc({ t: 'g', e: 'result', winner: best ? best.s : null, rt: best ? best.rt : 0 });
    H.s.after(2300, next);
  }
  function checkAllOut() {
    if (H.active().every(s => out.has(s))) {
      phase = 'done';
      H.bc({ t: 'g', e: 'allout' });
      H.s.after(1600, next);
    }
  }
  return {
    start: next,
    input(slot, m) {
      if (out.has(slot) || rts.has(slot)) return;
      if (m.e === 'early' && phase === 'wait') { out.add(slot); checkAllOut(); }
      else if (m.e === 'bomb' && phase === 'bomb') { out.add(slot); H.add(slot, -1); checkAllOut(); }
      else if (m.e === 'rt' && phase === 'go') {
        rts.set(slot, Math.max(0, Math.min(9999, +m.rt || 9999)));
        if (!pending().length) decide();
        else if (rts.size === 1) H.s.after(700, live(round, decide)); // 給網路慢一點的人一點時間
      }
    },
    presence() { if (phase === 'go' && rts.size && !pending().length) decide(); },
  };
}

function vReaction(V) {
  let phase = 'idle', round = 0, sent = false, goAt = 0;
  V.pad.innerHTML = '<div class="bigbtn">拍!</div>';
  V.stage('<div class="big">⚡</div><div>準備好了嗎?</div>');
  const waitStage = R => V.stage(`<div class="small">第 ${round} / ${R} 回合</div><div class="big">🙈</div><div class="small">等 ⭐ 出現…</div>`);

  V.onTap = () => {
    if (sent || phase === 'idle' || phase === 'done') return;
    sent = true;
    if (phase === 'wait') {
      V.send({ e: 'early' });
      V.out(true);
      V.pop('太快了!', true);
      SFX.bad();
      buzz(100);
    } else if (phase === 'bomb') {
      V.send({ e: 'bomb' });
      V.out(true);
    } else if (phase === 'go') {
      const rt = Math.round(performance.now() - goAt), best = recBest('reaction', rt);
      V.send({ e: 'rt', rt });
      V.lit(false);
      V.fx('tapped');
      SFX.tap();
      V.stage(`<div class="big">${rt}</div><div class="small">毫秒(${(rt / 1000).toFixed(3)} 秒)${best ? ' · 🏆 新紀錄!' : ''}</div><div class="small">等其他人…</div>`);
      if (best) { SFX.good(); buzz([30, 30, 60]); }
    }
  };
  V.on = m => {
    if (m.e === 'wait') {
      if (m.round !== round) { round = m.round; sent = false; V.out(false); }
      phase = 'wait';
      V.lit(false);
      waitStage(m.R);
    } else if (m.e === 'bomb') {
      phase = 'bomb';
      V.stage('<div class="big pulse">💣</div><div>別拍!!</div>');
      SFX.tick();
    } else if (m.e === 'go') {
      phase = 'go';
      V.stage('<div class="big pulse">⭐</div><div>快拍!</div>');
      goAt = performance.now();
      requestAnimationFrame(() => { goAt = performance.now(); }); // 以畫面真正顯示的時間起算
      if (!sent) { V.lit(true); SFX.go(); }
    } else if (m.e === 'allout') {
      phase = 'done';
      V.stage('<div class="big">😵</div><div>大家都出局了!</div>');
    } else if (m.e === 'result') {
      phase = 'done';
      V.lit(false);
      if (m.winner == null) V.stage('<div class="big">🐢</div><div>大家都太慢啦~</div>');
      else {
        const p = pinfo(m.winner);
        V.stage(`<div class="big">${p.emoji}</div><div>${m.winner === V.me ? '你' : esc(p.name)} 最快!</div><div class="small">${m.rt} 毫秒</div>`);
      }
    }
  };
}

/* =========================================================
   3. 算數小天才 🧮
   ========================================================= */
function genQuestion(r) { // 1~10 題,越後面越難:兩位數加減 → 乘法 → 先乘除後加減 → 括號 → 兩個乘積相減
  let text, ans;
  const t = r <= 2 ? 0 : r <= 4 ? 1 : r <= 6 ? 2 : r <= 8 ? 3 : 4;
  const kind = Math.random() < 0.5;
  if (t === 0) {
    if (kind) { const x = rand(23, 78), y = rand(14, 49); text = `${x} + ${y}`; ans = x + y; }
    else { const x = rand(52, 99), y = rand(17, x - 12); text = `${x} − ${y}`; ans = x - y; }
  } else if (t === 1) {
    if (kind) { const x = rand(6, 12), y = rand(6, 12); text = `${x} × ${y}`; ans = x * y; }
    else { const y = rand(4, 12), q = rand(6, 15); text = `${y * q} ÷ ${y}`; ans = q; }
  } else if (t === 2) {
    if (kind) { const x = rand(8, 40), y = rand(3, 9), w = rand(3, 9); text = `${x} + ${y} × ${w}`; ans = x + y * w; }
    else { const y = rand(3, 9), w = rand(3, 9), x = rand(5, y * w - 1); text = `${y} × ${w} − ${x}`; ans = y * w - x; }
  } else if (t === 3) {
    if (kind) { const x = rand(3, 15), y = rand(3, 15), w = rand(3, 9); text = `(${x} + ${y}) × ${w}`; ans = (x + y) * w; }
    else { const x = rand(12, 29), y = rand(3, 9); text = `${x} × ${y}`; ans = x * y; }
  } else if (kind) {
    const x = rand(4, 12), y = rand(4, 12), w = rand(3, 9), v = rand(3, 9);
    text = `${x} × ${y} − ${w} × ${v}`; ans = x * y - w * v;
    if (ans < 0) { text = `${w} × ${v} − ${x} × ${y}`; ans = -ans; }
  } else {
    const x = rand(6, 15), y = rand(2, 5), w = rand(3, 9), v = rand(2, 9);
    text = `(${x * v} ÷ ${v} + ${y}) × ${w}`; ans = (x + y) * w;
  }
  // 錯誤選項要「看起來很像」:差 1、差 2、差 10,或個位數一樣
  const opts = new Set([ans]);
  const near = [1, -1, 2, -2, 10, -10, 3, -3, 5, -5, 20, -20];
  let guard = 0;
  while (opts.size < 3 && guard++ < 60) {
    const v = ans + (guard < 20 ? pick(near.slice(0, 8)) : pick(near));
    if (v >= 0) opts.add(v);
  }
  while (opts.size < 3) opts.add(ans + opts.size * 7);
  return { text, ans, opts: [...opts] };
}

function hMath(H) {
  const R = 10;
  let round = 0, phase = 'idle', q = null;
  const wrong = new Set(), right = new Map();
  const live = (r, fn) => () => { if (r === round) fn(); };
  const pending = () => H.active().filter(s => !wrong.has(s) && !right.has(s));

  function next() {
    round++;
    if (round > R) return H.finish();
    q = genQuestion(round);
    wrong.clear();
    right.clear();
    phase = 'open';
    H.bc({ t: 'g', e: 'q', round, R, text: q.text, opts: q.opts });
    H.s.after(15000, live(round, () => { if (phase === 'open') decide(); }));
  }
  function decide() {
    if (phase !== 'open') return;
    phase = 'done';
    let best = null;
    right.forEach((rt, s) => { if (!best || rt < best.rt) best = { s, rt }; });
    if (best) H.add(best.s, 1);
    H.bc({ t: 'g', e: 'reveal', text: q.text, ans: q.ans, winner: best ? best.s : null, timeout: !best && pending().length > 0 });
    H.s.after(2200, next);
  }
  return {
    start: next,
    input(slot, m) {
      if (m.e !== 'ans' || phase !== 'open' || m.round !== round || wrong.has(slot) || right.has(slot)) return;
      if (+m.v === q.ans) {
        right.set(slot, Math.max(0, +m.rt || 99999));
        if (right.size === 1) H.s.after(600, live(round, decide));
      } else {
        wrong.add(slot);
      }
      if (!pending().length) decide();
    },
    presence() { if (phase === 'open' && !pending().length) decide(); },
  };
}

function vMath(V) {
  let round = 0, answered = false, shownAt = 0, picked = null;
  V.pad.innerHTML = '<div class="hint">準備好動動腦!🧠</div>';
  V.stage('<div class="big">🧮</div><div>算數小天才</div>');

  V.onTap = e => {
    const b = e.target.closest('.opt');
    if (!b || answered || !round) return;
    answered = true;
    picked = b;
    b.classList.add('picked');
    SFX.tap();
    V.send({ e: 'ans', v: +b.dataset.v, rt: Math.round(performance.now() - shownAt), round });
  };
  V.on = m => {
    if (m.e === 'q') {
      round = m.round;
      answered = false;
      picked = null;
      V.stage(`<div class="small">第 ${m.round} / ${m.R} 題</div><div class="q">${m.text} = ?</div>`);
      V.pad.innerHTML = `<div class="opts">${shuffle(m.opts).map(v => `<button class="opt" data-v="${v}">${v}</button>`).join('')}</div>`;
      shownAt = performance.now();
      requestAnimationFrame(() => { shownAt = performance.now(); });
    } else if (m.e === 'reveal') {
      answered = true;
      $$('.opt', V.pad).forEach(b => { if (+b.dataset.v === m.ans) b.classList.add('right'); });
      if (picked && +picked.dataset.v !== m.ans) { picked.classList.add('wrong'); V.fx('bad'); SFX.bad(); buzz(80); }
      let line;
      if (m.winner == null) line = m.timeout ? '⏰ 時間到!' : '😅 大家都答錯了';
      else line = `${pinfo(m.winner).emoji} ${m.winner === V.me ? '你' : esc(pinfo(m.winner).name)} 最快答對!`;
      V.stage(`<div class="q">${m.text} = <b>${m.ans}</b></div><div>${line}</div>`);
    }
  };
}

/* =========================================================
   4. 顏色對對碰 🎨
   ========================================================= */
const COLORS = [
  { n: '紅', c: '#ff3b5c' },
  { n: '藍', c: '#2f6fff' },
  { n: '綠', c: '#1faa55' },
  { n: '黃', c: '#f2b300' },
  { n: '紫', c: '#9547ff' },
];

function hColor(H) {
  const R = 12;
  let idx = 0, phase = 'idle', cur = null;
  const tapped = new Set(), claims = new Map();

  function next() {
    idx++;
    if (idx > R) return H.finish();
    tapped.clear();
    claims.clear();
    const w = pick(COLORS);
    const match = Math.random() < 0.45;
    const ink = match ? w : pick(COLORS.filter(c => c !== w));
    cur = { match };
    phase = 'show';
    H.bc({ t: 'g', e: 'p', i: idx, R, w: w.n, c: ink.c });
    const r = idx;
    H.s.after(Math.max(1500, 2400 - idx * 70), () => {
      if (r !== idx || phase !== 'show') return;
      if (claims.size) return decide();
      phase = 'gap';
      H.bc({ t: 'g', e: 'miss', match });
      H.s.after(1100, next);
    });
  }
  function decide() {
    if (phase !== 'show') return;
    phase = 'gap';
    let best = null;
    claims.forEach((rt, s) => { if (!best || rt < best.rt) best = { s, rt }; });
    H.add(best.s, 1);
    H.bc({ t: 'g', e: 'hit', slot: best.s });
    H.s.after(1300, next);
  }
  return {
    start: next,
    input(slot, m) {
      if (m.e !== 'tap' || phase !== 'show' || m.i !== idx || tapped.has(slot)) return;
      tapped.add(slot);
      if (cur.match) {
        claims.set(slot, Math.max(0, +m.rt || 99999));
        if (claims.size === 1) { const r = idx; H.s.after(500, () => { if (r === idx) decide(); }); }
      } else {
        H.add(slot, -1);
      }
    },
  };
}

function vColor(V) {
  let idx = 0, tapped = true, shownAt = 0, lastRt = 0;
  V.pad.innerHTML = '<div class="bigbtn">一樣!<br>拍!</div>';
  V.stage('<div class="big">🎨</div><div>字和顏色一樣才拍!</div>');

  V.onTap = () => {
    if (tapped) return;
    tapped = true;
    V.fx('tapped');
    SFX.tap();
    lastRt = Math.round(performance.now() - shownAt);
    V.send({ e: 'tap', i: idx, rt: lastRt });
  };
  V.on = m => {
    if (m.e === 'p') {
      idx = m.i;
      tapped = false;
      V.stage(`<div class="small">${m.i} / ${m.R}</div><div class="word" style="color:${m.c}">${m.w}</div>`);
      shownAt = performance.now();
      requestAnimationFrame(() => { shownAt = performance.now(); });
    } else if (m.e === 'hit') {
      tapped = true;
      const p = pinfo(m.slot);
      const nb = m.slot === V.me && recBest('color', lastRt);
      V.stage(`<div class="big">${p.emoji}</div><div>${m.slot === V.me ? '你' : esc(p.name)} 拍對了!</div>${m.slot === V.me ? `<div class="small">${(lastRt / 1000).toFixed(3)} 秒${nb ? ' · 🏆 新紀錄!' : ''}</div>` : ''}`);
      if (nb) SFX.good();
    } else if (m.e === 'miss') {
      tapped = true;
      V.stage(m.match ? '<div class="big">😮</div><div>是一樣的!沒人拍到~</div>' : '<div class="big">🙅</div><div>不一樣,不能拍喔</div>');
    }
  };
}

/* =========================================================
   5. 萌寵翻翻樂 🃏(輪流制,大家看同一副牌)
   ========================================================= */
// 12 隻寵物用編號 1~12(AI 繪圖,用 tools/memory_stitch.py 做成 assets/pet_cards.webp:5 x 3 格,左上角是卡背,第 2~5 欄是正面)
const PETS = Array.from({ length: 12 }, (_, i) => i + 1);
const petPos = f => `${((f - 1) % 4 + 1) * 25}% ${Math.floor((f - 1) / 4) * 50}%`;

function hMemory(H) {
  const n = H.players.length, pairs = n <= 2 ? 8 : 10;
  const deck = shuffle(shuffle(PETS).slice(0, pairs).flatMap(f => [f, f]));
  const owner = Array(deck.length).fill(null);
  let open = [], turnI = 0, lock = false, matched = 0;

  const board = () => ({
    t: 'g', e: 'board', turn: H.players[turnI],
    cells: deck.map((f, i) => ({ f: owner[i] != null || open.includes(i) ? f : null, m: owner[i] })),
  });
  const advance = () => {
    for (let k = 0; k < n; k++) {
      turnI = (turnI + 1) % n;
      if (H.online(H.players[turnI])) break;
    }
  };
  return {
    start() { H.bc(board()); },
    input(slot, m) {
      if (m.e !== 'flip' || lock || slot !== H.players[turnI]) return;
      const i = +m.i;
      if (!(i >= 0 && i < deck.length) || owner[i] != null || open.includes(i)) return;
      open.push(i);
      H.bc(board());
      if (open.length < 2) return;
      const [a, b] = open;
      if (deck[a] === deck[b]) {
        owner[a] = owner[b] = slot;
        open = [];
        matched++;
        H.add(slot, 1);
        H.bc(board());
        if (matched === pairs) { lock = true; H.s.after(1000, H.finish); }
      } else {
        lock = true;
        H.s.after(1200, () => {
          open = [];
          advance();
          lock = false;
          H.bc(board());
        });
      }
    },
    presence() {
      if (!lock && !H.online(H.players[turnI])) { open = []; advance(); H.bc(board()); }
    },
  };
}

function vMemory(V) {
  let cards = [], myTurn = false, lastTurn = null;
  V.stage('<div>🃏 洗牌中…</div>');

  V.onTap = e => {
    const c = e.target.closest('.card');
    if (!c || !myTurn || c.classList.contains('open')) return;
    SFX.tap();
    V.send({ e: 'flip', i: +c.dataset.i });
  };
  V.on = m => {
    if (m.e !== 'board') return;
    if (!cards.length) {
      const grid = el('div', 'grid');
      grid.style.setProperty('--r', m.cells.length / 4);
      grid.style.setProperty('--h', m.cells.length / 2); // 橫拿:排成兩排
      cards = m.cells.map((_, i) => {
        const c = el('div', 'card', '<div class="in"><div class="face back"></div><div class="face front"><i class="own"></i></div></div>');
        c.dataset.i = i;
        c.style.setProperty('--d', i * 35 + 'ms');
        grid.appendChild(c);
        return c;
      });
      V.pad.innerHTML = '';
      V.pad.appendChild(grid);
    }
    m.cells.forEach((cell, i) => {
      const c = cards[i];
      const wasOpen = c.classList.contains('open');
      if (cell.f) $('.front', c).style.backgroundPosition = petPos(cell.f); // 蓋回去時保留圖案,翻轉動畫才不會變空白
      c.classList.toggle('open', !!cell.f);
      if (cell.m != null && !c.classList.contains('matched')) {
        c.classList.add('matched');
        c.style.setProperty('--mb', PLAYERS[cell.m].color);
        $('.own', c).innerHTML = pinfo(cell.m).emoji;
      }
      if (cell.f && !wasOpen && m.turn !== V.me) SFX.tap();
    });
    myTurn = m.turn === V.me;
    V.root.classList.toggle('myturn', myTurn);
    if (myTurn) V.stage('<div class="turn">輪到你了!翻兩張牌 👇</div>');
    else {
      const p = pinfo(m.turn);
      V.stage(`<div class="turn">輪到 ${p.emoji} ${esc(p.name)}…</div>`);
    }
    if (myTurn && lastTurn !== V.me) buzzTurn(); else if (!myTurn && lastTurn != null && m.turn !== lastTurn) buzzOther();
    lastTurn = m.turn;
  };
}

/* =========================================================
   6. 暗棋大對決 ♟️(2 人回合制,4 x 8 棋盤,直式顯示)
   棋盤格子:{h:1} = 還沒翻開、{c:'r'|'b', k} = 翻開的棋、null = 空格
   ========================================================= */
const CHESS_RANK = { K: 7, A: 6, E: 5, R: 4, N: 3, C: 2, P: 1 };
const CHESS_NAME = {
  r: { K: '帥', A: '仕', E: '相', R: '俥', N: '傌', C: '炮', P: '兵' },
  b: { K: '將', A: '士', E: '象', R: '車', N: '馬', C: '包', P: '卒' },
};
const CHESS_COLS = 4, CHESS_ROWS = 8;
const COLOR_LABEL = { r: '🔴 紅方', b: '⚫ 黑方' };

function chessCan(cells, from, to) {
  const a = cells[from], d = cells[to];
  if (!a || a.h || from === to) return false;
  const fr = Math.floor(from / CHESS_COLS), fc = from % CHESS_COLS;
  const tr = Math.floor(to / CHESS_COLS), tc = to % CHESS_COLS;
  const adj = Math.abs(fr - tr) + Math.abs(fc - tc) === 1;
  if (!d) return adj;
  if (d.h || d.c === a.c) return false;
  if (a.k === 'C') {
    // 炮:同一直線、中間剛好隔一顆棋(翻開或沒翻開都算)才能吃
    if (fr !== tr && fc !== tc) return false;
    const step = fr === tr ? Math.sign(tc - fc) : Math.sign(tr - fr) * CHESS_COLS;
    let between = 0;
    for (let i = from + step; i !== to; i += step) if (cells[i]) between++;
    return between === 1;
  }
  if (!adj) return false;
  if (a.k === 'K' && d.k === 'P') return false;
  if (a.k === 'P' && d.k === 'K') return true;
  return CHESS_RANK[a.k] >= CHESS_RANK[d.k];
}
const chessTargets = (cells, from) => cells.map((_, i) => i).filter(i => chessCan(cells, from, i));
const chessHasAction = (cells, color) =>
  cells.some(x => x && x.h) || cells.some((x, i) => x && !x.h && x.c === color && chessTargets(cells, i).length > 0);

function hChess(H) {
  const fighters = shuffle(H.players).slice(0, 2); // 超過 2 人就抽籤
  const KINDS = ['K', 'A', 'A', 'E', 'E', 'R', 'R', 'N', 'N', 'C', 'C', 'P', 'P', 'P', 'P', 'P'];
  const board = shuffle(['r', 'b'].flatMap(c => KINDS.map(k => ({ c, k, up: false }))));
  const color = {}, dead = { r: [], b: [] };
  let turnI = 0, idle = 0, last = null, over = false;

  const view = () => board.map(p => (!p ? null : p.up ? { c: p.c, k: p.k } : { h: 1 }));
  const left = c => board.filter(p => p && p.c === c).length;
  const bc = () => H.bc({
    t: 'g', e: 'board', cells: view(), turn: fighters[turnI], fighters, color, last,
    left: { r: left('r'), b: left('b') }, dead, idle,
  });
  function end(winner, reason) {
    over = true;
    if (winner != null) H.scores[winner] = 1;
    H.bc({ t: 'score', scores: H.scores });
    H.bc({ t: 'g', e: 'over', winner, reason });
    H.s.after(3000, H.finish);
  }
  function afterAction(slot) {
    const opp = fighters[1 - turnI];
    if (left(color[opp]) === 0) { bc(); return end(slot, '吃光對方的棋子!'); }
    turnI = 1 - turnI;
    if (!chessHasAction(view(), color[opp])) { bc(); return end(slot, '對方沒有棋可以走了!'); }
    bc();
    if (idle >= 50) end(null, '連續 50 步沒有翻棋或吃子,平手!');
  }

  return {
    start() { H.bc({ t: 'g', e: 'intro', fighters }); H.s.after(1800, bc); },
    input(slot, m) {
      if (over || slot !== fighters[turnI]) return;
      if (m.e === 'flip') {
        const i = +m.i, p = board[i];
        if (!p || p.up) return;
        p.up = true;
        if (!color[slot]) { // 第一個翻的棋決定顏色
          color[slot] = p.c;
          color[fighters[1 - turnI]] = p.c === 'r' ? 'b' : 'r';
        }
        idle = 0;
        last = { type: 'flip', to: i, slot };
        afterAction(slot);
      } else if (m.e === 'move') {
        const from = +m.from, to = +m.to;
        if (!(from >= 0 && from < 32 && to >= 0 && to < 32)) return;
        const p = board[from];
        if (!p || !p.up || p.c !== color[slot] || !chessCan(view(), from, to)) return;
        const cap = board[to];
        board[to] = p;
        board[from] = null;
        if (cap) dead[cap.c].push(cap.k);
        idle = cap ? 0 : idle + 1;
        last = { type: cap ? 'cap' : 'move', from, to, slot, cap: cap ? { c: cap.c, k: cap.k } : null };
        afterAction(slot);
      }
    },
    presence() {
      if (over) return;
      const gone = fighters.find(s => !H.online(s));
      if (gone != null) end(fighters.find(s => s !== gone), '對手離開了');
    },
  };
}

/* ---------- 暗棋的電腦:往後算兩步半(我走 / 翻 → 對手最好的回應 → 我能不能吃回來),翻棋照剩下的棋算機率 ----------
   棋子的價值會看場上還剩什麼:能吃掉的敵棋越多越值錢(對手的帥還在,兵就很值錢;炮隔子什麼都能吃) */
const CHESS_KINDS = { K: 1, A: 2, E: 2, R: 2, N: 2, C: 2, P: 5 };
const chessBeats = (a, d) => (a === 'K' && d === 'P' ? false : a === 'P' && d === 'K' ? true : CHESS_RANK[a] >= CHESS_RANK[d]);
function chessGen(cells, color, capsOnly) { // 這一方所有能走的步 [from, to](只看上下左右,炮再加隔一顆的直線吃子)
  const out = [];
  for (let i = 0; i < 32; i++) {
    const a = cells[i];
    if (!a || a.h || a.c !== color) continue;
    const r = Math.floor(i / CHESS_COLS), c = i % CHESS_COLS;
    for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const rr = r + dr, cc = c + dc;
      if (rr < 0 || rr >= CHESS_ROWS || cc < 0 || cc >= CHESS_COLS) continue;
      const t = rr * CHESS_COLS + cc, d = cells[t];
      if (!d) { if (!capsOnly) out.push([i, t]); continue; }
      if (a.k !== 'C' && !d.h && d.c !== color && chessBeats(a.k, d.k)) out.push([i, t]);
    }
    if (a.k === 'C') {
      for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        let rr = r + dr, cc = c + dc, screen = false;
        while (rr >= 0 && rr < CHESS_ROWS && cc >= 0 && cc < CHESS_COLS) {
          const t = rr * CHESS_COLS + cc, d = cells[t];
          if (d) {
            if (!screen) screen = true;
            else { if (!d.h && d.c !== color) out.push([i, t]); break; }
          }
          rr += dr; cc += dc;
        }
      }
    }
  }
  return out;
}
function chessAI(cells, col, dead, level, lastOpp, myLast, idle) {
  const opp = col === 'r' ? 'b' : 'r';
  const alive = c => { const n = { ...CHESS_KINDS }; (dead[c] || []).forEach(k => { n[k]--; }); return n; };
  const pool = { r: alive('r'), b: alive('b') }; // 還沒翻開的棋:活著的減掉已經翻開的
  cells.forEach(x => { if (x && !x.h) pool[x.c][x.k]--; });
  const BASE = { K: 60, A: 30, E: 15, R: 9, N: 6, C: 22, P: 4 };
  const valOf = (c, k, en) => { // en = 敵方各種棋還活著幾顆(固定價值,只有兵和帥會看對方剩什麼)
    if (k === 'P') return BASE.P + (en.K > 0 ? 10 : 0); // 對方的帥(將)還在,兵就能吃它
    if (k === 'K') return BASE.K - 5 * Math.max(0, en.P); // 對方兵越多,帥越危險
    return BASE[k];
  };
  const dist = (a, b) => Math.abs(Math.floor(a / CHESS_COLS) - Math.floor(b / CHESS_COLS)) + Math.abs((a % CHESS_COLS) - (b % CHESS_COLS));
  // 局面分數(站在 col 這一方):活著的棋的價值總和(含沒翻開的)差 + 一點點「強棋靠近打得贏的敵棋」
  function evalPos(cs, pl) { // pl = 還沒翻開的棋(假設翻開了某一顆時要扣掉)
    const n = { r: { ...pl.r }, b: { ...pl.b } }, mine = [], theirs = [];
    cs.forEach((x, i) => { if (x && !x.h) { n[x.c][x.k]++; (x.c === col ? mine : theirs).push(i); } });
    let sc = 0;
    for (const k in n[col]) sc += n[col][k] * valOf(col, k, n[opp]);
    for (const k in n[opp]) sc -= n[opp][k] * valOf(opp, k, n[col]);
    if (n[opp] && Object.values(n[opp]).every(v => v <= 0)) return 9999;
    if (Object.values(n[col]).every(v => v <= 0)) return -9999;
    for (const i of mine) {
      let best = 9;
      for (const j of theirs) if (chessBeats(cs[i].k, cs[j].k)) best = Math.min(best, dist(i, j));
      if (best < 9) sc -= best * 0.5;
    }
    if (theirs.length && theirs.length <= 6) sc -= chessGen(cs, opp, false).length * 0.3; // 殘局:把對方逼到沒路走
    return sc;
  }
  const apply = (cs, f, t) => { const n = cs.slice(); n[t] = n[f]; n[f] = null; return n; };
  // 我方吃回來(只看吃子)
  const quiet = (cs, pl) => { let b = evalPos(cs, pl); for (const [f, t] of chessGen(cs, col, true)) b = Math.max(b, evalPos(apply(cs, f, t), pl)); return b; };
  // 對手的回應:挑讓我最差的那一步(翻棋當作局面不變)
  const leaf = (cs, pl) => (level >= 1 ? quiet(cs, pl) : evalPos(cs, pl));
  const reply = (cs, pl) => {
    let w = leaf(cs, pl);
    for (const [f, t] of chessGen(cs, opp, false)) w = Math.min(w, leaf(apply(cs, f, t), pl));
    return w;
  };
  const cand = [];
  for (const [f, t] of chessGen(cells, col, false)) {
    let sc = reply(apply(cells, f, t), pool);
    if (myLast && myLast.from === t && myLast.to === f) sc -= 3; // 不要走回頭路(來回走會和棋)
    cand.push({ sc, o: { e: 'move', from: f, to: t } });
  }
  const tot = c => Object.values(pool[c]).reduce((a, b) => a + Math.max(0, b), 0), all = tot('r') + tot('b');
  cells.forEach((x, i) => {
    if (!x || !x.h || !all) return;
    let sc = 0;
    for (const c of ['r', 'b']) for (const k in pool[c]) {
      if (pool[c][k] <= 0) continue;
      const cs = cells.slice(); cs[i] = { c, k };
      const pl = { r: { ...pool.r }, b: { ...pool.b } }; pl[c][k]--;
      sc += pool[c][k] / all * reply(cs, pl);
    }
    cand.push({ sc: sc + 0.5 + (idle > 10 ? 4 : 0), o: { e: 'flip', i } }); // 差不多的時候偏好翻棋;很久沒吃子就更想翻(推進局面、避免和棋)
  });
  if (!cand.length) return null;
  cand.forEach(x => { x.sc += Math.random() * (level === 0 ? 25 : level === 1 ? 3 : 0.3); });
  cand.sort((a, b) => b.sc - a.sc);
  return cand[0].o;
}

/* ---------- 暗棋的 3D 畫面:Blender 做的木頭棋盤和棋子(assets/chess.glb),翻棋、走棋、吃子都有動畫 ----------
   three.js 座標:棋盤中心在原點,第 c 欄在 x = c - 1.5、第 r 列在 z = r - 3.5(上面是第 0 列),Y 朝上 */
function chess3D(LD, host) {
  const { THREE, gltf } = LD;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping; // 不壓縮顏色,木頭和紅黑字最鮮明
  const cvs = renderer.domElement;
  cvs.className = 'c3d';
  host.appendChild(cvs);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#fff6e8', '#5a3a22', 0.62));
  const sun = new THREE.DirectionalLight('#fff3dc', 1.75);
  sun.position.set(-3, 9, 4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 7, bottom: -7, near: 1, far: 25 });
  scene.add(sun);
  const fill = new THREE.DirectionalLight('#eef2ff', 0.5); // 右前方的補光,棋子邊緣比較立體
  fill.position.set(5, 4, 8);
  scene.add(fill);
  // 木紋(棋盤用):一條條深淺不一的紋路
  const grain = (base, dark, light) => {
    const c = document.createElement('canvas'), g = c.getContext('2d'), rnd = busRng(base.length * 31 + dark.length);
    c.width = c.height = 512;
    g.fillStyle = base; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 140; i++) {
      const y = rnd() * 512;
      g.strokeStyle = rnd() < 0.55 ? dark : light; g.globalAlpha = 0.12 + rnd() * 0.22; g.lineWidth = 0.8 + rnd() * 3;
      g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= 512; x += 32) g.lineTo(x, y + Math.sin(x / 70 + i) * 3 + Math.sin(x / 23 + i * 2) * 1.2); g.stroke();
    }
    g.globalAlpha = 1;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
    return t;
  };
  const GRAIN = { BoardFrame: grain('#5c3518', '#2e1608', '#8a5530'), BoardWood: grain('#e8c883', '#a87a3c', '#f6dca0'), BoardWoodDk: grain('#c08d4a', '#8a5a26', '#d9a866') };
  // 木頭桌面
  const tcv = document.createElement('canvas');
  tcv.width = 512; tcv.height = 1024;
  { const g = tcv.getContext('2d'), rnd = busRng(77); g.fillStyle = '#6b4226'; g.fillRect(0, 0, 512, 1024);
    for (let i = 0; i < 90; i++) { const x = rnd() * 512; g.strokeStyle = `rgba(${rnd() < 0.5 ? '40,20,8' : '150,95,55'},${0.08 + rnd() * 0.12})`; g.lineWidth = 1 + rnd() * 4; g.beginPath(); g.moveTo(x, 0); for (let y = 0; y <= 1024; y += 64) g.lineTo(x + Math.sin(y / 90 + i) * 6, y); g.stroke(); } }
  const ttex = new THREE.CanvasTexture(tcv);
  ttex.colorSpace = THREE.SRGBColorSpace;
  const table = new THREE.Mesh(new THREE.PlaneGeometry(16, 24), new THREE.MeshStandardMaterial({ map: ttex, roughness: 0.75 }));
  table.rotation.x = -Math.PI / 2;
  table.position.y = -0.33;
  table.receiveShadow = true;
  scene.add(table);
  // 棋盤
  gltf.scene.updateMatrixWorld(true);
  const board = new THREE.Group();
  glbMergeByMat(THREE, gltf.scene.getObjectByName('Board')).forEach(({ mat, geo }) => {
    const tex = GRAIN[mat.name];
    if (tex) { // Blender 的方塊沒有 UV,用俯視的位置當貼圖座標
      const p = geo.attributes.position, uv = new Float32Array(p.count * 2);
      for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) * 0.35; uv[i * 2 + 1] = p.getZ(i) * 0.12 + p.getY(i) * 0.35; }
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      mat = mat.clone(); mat.map = tex; mat.color.set('#ffffff'); mat.roughness = 0.5;
      mat.emissive = new THREE.Color('#ffffff'); mat.emissiveMap = tex; mat.emissiveIntensity = mat.name === 'BoardFrame' ? 0.12 : 0.3; // 棋盤木紋自己也發一點光
    }
    const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.castShadow = mat.name === 'BoardFrame'; board.add(m);
  });
  scene.add(board);
  // 棋子:木頭本體(Blender)+ 上下兩面貼字/花紋
  const bodyParts = glbMergeByMat(THREE, gltf.scene.getObjectByName('Piece'));
  const TOP = 0.028, PH = 0.22, BY = TOP + PH / 2;
  const tex = new Map();
  function faceTex(c, k) { // 正面:象牙色、雙圈、紅/黑字
    const key = c ? c + k : 'back';
    if (tex.has(key)) return tex.get(key);
    const cv = document.createElement('canvas'), g = cv.getContext('2d'), S = 256;
    cv.width = cv.height = S;
    const bg = g.createRadialGradient(S * 0.42, S * 0.38, 10, S / 2, S / 2, S / 2);
    bg.addColorStop(0, c ? '#fffaf0' : '#9a6038'); bg.addColorStop(1, c ? '#f0dcb0' : '#683a1e');
    g.fillStyle = bg; g.fillRect(0, 0, S, S);
    const ink = !c ? '#f2cf80' : c === 'r' ? '#d4101c' : '#0a0a10';
    g.strokeStyle = ink; g.lineWidth = 9; g.beginPath(); g.arc(S / 2, S / 2, S * 0.43, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 3.5; g.beginPath(); g.arc(S / 2, S / 2, S * 0.38, 0, Math.PI * 2); g.stroke();
    if (c) {
      g.font = `900 ${S * 0.5}px "Noto Serif TC", "Songti TC", "PMingLiU", "MingLiU", serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = 'rgba(255,255,255,.55)'; g.fillText(CHESS_NAME[c][k], S / 2 + 2, S / 2 + 6);
      g.fillStyle = ink; g.fillText(CHESS_NAME[c][k], S / 2, S / 2 + 4);
    } else { // 背面:刻花
      g.lineWidth = 5;
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; g.beginPath(); g.ellipse(S / 2 + Math.cos(a) * 30, S / 2 + Math.sin(a) * 30, 26, 11, a, 0, Math.PI * 2); g.stroke(); }
      g.beginPath(); g.arc(S / 2, S / 2, 12, 0, Math.PI * 2); g.fillStyle = ink; g.fill();
    }
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    tex.set(key, t);
    return t;
  }
  const discGeo = new THREE.CircleGeometry(0.355, 48);
  const backMat = new THREE.MeshStandardMaterial({ map: faceTex(null), roughness: 0.45, emissive: '#ffffff', emissiveMap: faceTex(null), emissiveIntensity: 0.3 });
  const blankMat = new THREE.MeshStandardMaterial({ map: faceTex(null), roughness: 0.45, emissive: '#ffffff', emissiveMap: faceTex(null), emissiveIntensity: 0.3 });
  const faceMats = new Map();
  const faceMat = (c, k) => { const key = c + k; if (!faceMats.has(key)) faceMats.set(key, new THREE.MeshStandardMaterial({ map: faceTex(c, k), roughness: 0.4, emissive: '#ffffff', emissiveMap: faceTex(c, k), emissiveIntensity: 0.38 })); return faceMats.get(key); };
  function makePiece() {
    const g = new THREE.Group(), inner = new THREE.Group();
    bodyParts.forEach(({ mat, geo }) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; inner.add(m); });
    inner.position.y = -PH / 2; // 讓棋子繞著自己的中心翻面
    const top = new THREE.Mesh(discGeo, blankMat), bot = new THREE.Mesh(discGeo, backMat);
    top.rotation.x = -Math.PI / 2; top.position.y = PH / 2 + 0.002;
    bot.rotation.x = Math.PI / 2; bot.position.y = -PH / 2 - 0.002;
    g.add(inner, top, bot);
    g.userData = { top, key: null, anim: null, lift: 0 };
    scene.add(g);
    return g;
  }
  const pos = i => new THREE.Vector3((i % CHESS_COLS) - 1.5, BY, Math.floor(i / CHESS_COLS) - 3.5);
  // 提示:選到的棋(金圈)、可以走的空格(綠點)、可以吃的棋(紅圈)、上一步(橘色格子)
  const ringGeo = new THREE.RingGeometry(0.4, 0.47, 48).rotateX(-Math.PI / 2);
  const mk = (geo, color, op) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false })); m.renderOrder = 2; m.visible = false; scene.add(m); return m; };
  const selRing = mk(ringGeo, '#ffd23f', 0.95);
  const dots = [], caps = [], lastSq = [mk(new THREE.PlaneGeometry(0.96, 0.96).rotateX(-Math.PI / 2), '#ff9f43', 0.35), mk(new THREE.PlaneGeometry(0.96, 0.96).rotateX(-Math.PI / 2), '#ff9f43', 0.2)];
  const dotGeo = new THREE.CircleGeometry(0.13, 24).rotateX(-Math.PI / 2);
  const pool = (arr, geo, color, op) => i => arr[i] || (arr[i] = mk(geo, color, op));

  const objs = new Array(32).fill(null), flying = [];
  let lastKey = '', selI = null, w = 0, h = 0, raf = 0;
  const camera = new THREE.PerspectiveCamera(26, 1, 0.5, 100);
  const fitCam = () => { // 斜斜看下去,整個棋盤剛好塞進畫面
    const TILT = 0.4, v = new THREE.Vector3(), corners = [];
    for (const x of [-2.3, 2.3]) for (const z of [-4.36, 4.36]) for (const y of [0, 0.25]) corners.push(new THREE.Vector3(x, y, z));
    let tz = 0, d = 10;
    for (let pass = 0; pass < 6; pass++) {
      let lo = 2, hi = 80;
      for (let k = 0; k < 28; k++) {
        d = (lo + hi) / 2;
        camera.position.set(0, Math.cos(TILT) * d, tz + Math.sin(TILT) * d); camera.lookAt(0, 0, tz); camera.updateMatrixWorld();
        if (corners.every(c => { v.copy(c).project(camera); return Math.abs(v.x) <= 0.99 && Math.abs(v.y) <= 0.985; })) hi = d; else lo = d;
      }
      d = hi;
      camera.position.set(0, Math.cos(TILT) * d, tz + Math.sin(TILT) * d); camera.lookAt(0, 0, tz); camera.updateMatrixWorld();
      let y0 = 9, y1 = -9;
      corners.forEach(c => { v.copy(c).project(camera); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); });
      tz -= (y0 + y1) / 2 * 4.5;
    }
  };
  const fit = () => { // 畫布往左右延伸到整個螢幕寬、往下到螢幕底,棋盤才能放到最大
    const r = host.getBoundingClientRect(), k = r.width / (host.offsetWidth || r.width) || 1; // 外層有縮放動畫時,換算回自己的座標
    const nw = Math.round(document.documentElement.clientWidth / k), nh = Math.round(Math.max(r.height, window.innerHeight - r.top) / k);
    if (!r.width || (nw === w && nh === h)) return;
    w = nw; h = nh;
    Object.assign(cvs.style, { left: -Math.round(r.left / k) + 'px', width: w + 'px', height: h + 'px' });
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    fitCam();
  };
  const ease = u => 1 - Math.pow(1 - Math.min(1, u), 3);
  function frame(now) {
    if (!cvs.isConnected) { renderer.dispose(); renderer.forceContextLoss(); return; }
    fit();
    objs.forEach((o, i) => {
      if (!o) return;
      const ud = o.userData, a = ud.anim, p = pos(i);
      ud.lift += ((selI === i ? 0.18 : 0) - ud.lift) * 0.25;
      if (a) {
        const u = (now - a.t0) / a.dur;
        if (a.type === 'flip') { o.rotation.x = Math.PI * (1 - ease(u)); o.position.set(p.x, BY + Math.sin(Math.min(1, u) * Math.PI) * 0.7, p.z); }
        else { const f = ease(u), A = a.from; o.position.set(A.x + (p.x - A.x) * f, BY + Math.sin(Math.min(1, u) * Math.PI) * 0.45, A.z + (p.z - A.z) * f); }
        if (u >= 1) ud.anim = null;
      } else { o.position.set(p.x, BY + ud.lift, p.z); o.rotation.x = ud.hid ? Math.PI : 0; }
    });
    for (let k = flying.length - 1; k >= 0; k--) { // 被吃掉的棋子飛出棋盤
      const f = flying[k], u = (now - f.t0) / 900;
      if (u > 1) { scene.remove(f.o); flying.splice(k, 1); continue; }
      f.o.position.set(f.x + f.vx * u, BY + 2.2 * u - 2.6 * u * u + 0.3, f.z + f.vz * u);
      f.o.rotation.x += 0.25; f.o.rotation.z += 0.18;
    }
    selRing.position.y = BY + PH / 2 + 0.05 + (selI != null && objs[selI] ? objs[selI].userData.lift : 0);
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(BY + PH / 2)), hit = new THREE.Vector3();
  return {
    sync(st, sel, targets) {
      const now = performance.now(), L = st.last, key = L ? JSON.stringify(L) : '';
      if (key !== lastKey && L) { // 新的一步:做動畫
        if (L.type === 'flip' && objs[L.to] && st.cells[L.to] && !st.cells[L.to].h) {
          const o = objs[L.to], x = st.cells[L.to];
          o.userData.top.material = faceMat(x.c, x.k); o.userData.key = x.c + x.k; o.userData.hid = false;
          o.userData.anim = { type: 'flip', t0: now, dur: 520 };
        } else if ((L.type === 'move' || L.type === 'cap') && objs[L.from]) {
          const o = objs[L.from];
          if (objs[L.to]) { const v = objs[L.to], p = pos(L.to); flying.push({ o: v, t0: now, x: p.x, z: p.z, vx: (p.x >= 0 ? 1 : -1) * 3.2, vz: (Math.random() - 0.5) * 2 }); }
          o.userData.anim = { type: 'move', t0: now, dur: 420, from: pos(L.from) };
          objs[L.to] = o; objs[L.from] = null;
        }
      }
      lastKey = key;
      // 對齊伺服器的棋盤(第一次進來、或漏掉訊息時)
      st.cells.forEach((x, i) => {
        if (!x) { if (objs[i]) { scene.remove(objs[i]); objs[i] = null; } return; }
        if (!objs[i]) { objs[i] = makePiece(); objs[i].position.copy(pos(i)); }
        const ud = objs[i].userData;
        if (x.h) { ud.hid = true; if (!ud.anim) objs[i].rotation.x = Math.PI; }
        else { ud.hid = false; if (ud.key !== x.c + x.k) { ud.top.material = faceMat(x.c, x.k); ud.key = x.c + x.k; } }
      });
      // 提示
      selI = sel;
      selRing.visible = sel != null;
      if (sel != null) { const p = pos(sel); selRing.position.x = p.x; selRing.position.z = p.z; }
      const dotAt = pool(dots, dotGeo, '#2fb36b', 0.9), capAt = pool(caps, ringGeo, '#ee4b4b', 0.95);
      let nd = 0, nc = 0;
      (targets || []).forEach(i => { const p = pos(i); if (st.cells[i]) { const m = capAt(nc++); m.position.set(p.x, BY + PH / 2 + 0.03, p.z); m.visible = true; } else { const m = dotAt(nd++); m.position.set(p.x, TOP + 0.01, p.z); m.visible = true; } });
      for (let i = nd; i < dots.length; i++) dots[i].visible = false;
      for (let i = nc; i < caps.length; i++) caps[i].visible = false;
      [L && L.to, L && L.type !== 'flip' ? L.from : null].forEach((i, k) => { const m = lastSq[k]; m.visible = i != null && i >= 0; if (m.visible) { const p = pos(i); m.position.set(p.x, TOP + 0.004, p.z); } });
    },
    pick(cx, cy) { // 點的位置是哪一格(-1 = 棋盤外)
      const r = cvs.getBoundingClientRect();
      camera.updateMatrixWorld();
      ray.setFromCamera(new THREE.Vector2((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), camera);
      if (!ray.ray.intersectPlane(plane, hit)) return -1;
      const c = Math.floor(hit.x + 2), rr = Math.floor(hit.z + 4);
      return c >= 0 && c < CHESS_COLS && rr >= 0 && rr < CHESS_ROWS ? rr * CHESS_COLS + c : -1;
    },
  };
}

function vChess(V) {
  let st = null, sel = null, targets = [], over = false, lastTurn = null, coverT = null;
  const chipsEl = $('.chips', V.root);
  chipsEl.className = 'cstatus'; // 狀態列藏起來(輪到誰看玩家卡的光框),棋盤才能更大
  const exitB = $('.exit', V.root);
  exitB.classList.add('cexit');
  chipsEl.innerHTML = '<span class="cs">對局準備中…</span>';
  V.renderChips = () => {};
  const boardEl = el('div', 'cboard');
  const cells = Array.from({ length: CHESS_COLS * CHESS_ROWS }, (_, i) => {
    const c = el('div', 'cell');
    c.dataset.i = i;
    boardEl.appendChild(c);
    return c;
  });
  const cover = el('div', 'cover');
  V.pad.innerHTML = '';
  V.pad.appendChild(boardEl);
  V.pad.appendChild(cover);
  V.pad.appendChild(exitB);
  const showCover = (html, ms) => {
    cover.innerHTML = html;
    cover.classList.add('on');
    clearTimeout(coverT);
    if (ms) coverT = setTimeout(() => cover.classList.remove('on'), ms);
  };
  V.stage('<div class="cinfo"></div>');
  showCover('<div class="big">♟️</div><div>擺棋中…</div>');
  let g3 = null; // 3D 棋盤(載入失敗就用平面的)
  glbLoad('assets/chess.glb').then(L => {
    if (!boardEl.isConnected) return;
    g3 = chess3D(L, V.pad);
    V.root.classList.add('c3');
    if (st) render();
  }).catch(e => console.warn('暗棋 3D 載入失敗,改用平面棋盤', e));

  const fighting = () => st && st.fighters.includes(V.me);
  const myTurn = () => st && !over && st.turn === V.me;
  const who = s => (s === V.me ? '你' : esc(pinfo(s).name));

  function renderStage() {
    const order = fighting() ? [V.me, st.fighters.find(s => s !== V.me)] : st.fighters;
    const card = s => {
      const p = pinfo(s), c = st.color[s], oc = c ? (c === 'r' ? 'b' : 'r') : null;
      const ks = oc ? [...st.dead[oc]].sort((x, y) => CHESS_RANK[y] - CHESS_RANK[x]) : []; // 這位玩家吃掉的對方棋子
      const now = st.turn === s && !over;
      return `<div class="pcard${now ? ' now' : ' idle'}" style="--c:${p.color}">${now ? `<em class="pturn">${s === V.me ? '輪到你!' : '思考中…'}</em>` : ''}
        <div class="pav">${p.full}${c ? `<i class="pdot ${c}"></i>` : ''}</div>
        <div class="pinfo"><b>${who(s)}</b><span class="pcnt">${c ? (c === 'r' ? '紅方' : '黑方') + ' · 剩 ' + st.left[c] : '尚未定色'}</span></div>
        <div class="ptro">${ks.length ? ks.map(k => `<i class="gp ${oc}">${CHESS_NAME[oc][k]}</i>`).join('') : '<span class="gnone">吃子紀錄</span>'}</div>
      </div>`;
    };
    V.stage(`<div class="cinfo">${order.map(card).join('')}</div>`);

    let msg;
    if (over) msg = '對局結束';
    else if (myTurn()) msg = sel != null ? '選要走去哪一格' : (st.color[V.me] ? '輪到你!翻棋或走棋' : '輪到你!先翻一顆棋');
    else msg = (fighting() ? '' : '👀 觀戰 · ') + `輪到 ${pinfo(st.turn).emoji} ${who(st.turn)}…`;
    if (!over && st.idle >= 40) msg += ` · 再 ${50 - st.idle} 步平手`;
    chipsEl.innerHTML = `<span class="cs${myTurn() ? ' on' : ''}">${msg}</span>`;
  }
  function render() {
    targets = sel != null && myTurn() ? chessTargets(st.cells, sel) : [];
    const lastFrom = st.last ? st.last.from : -1, lastTo = st.last ? st.last.to : -1;
    cells.forEach((c, i) => {
      const x = st.cells[i];
      const dk = (Math.floor(i / CHESS_COLS) + (i % CHESS_COLS)) % 2;
      c.className = 'cell' + (dk ? ' dk' : '') + (sel === i ? ' sel' : '') + (targets.includes(i) ? ' tgt' : '')
        + (i === lastTo ? ' last' : '') + (i === lastFrom ? ' from' : '')
        + (i === lastTo && st.last.type === 'flip' ? ' flipped' : '');
      c.innerHTML = !x ? '' : x.h ? '<div class="pc hid"><span>❖</span></div>' : `<div class="pc ${x.c}"><span>${CHESS_NAME[x.c][x.k]}</span></div>`;
    });
    V.root.classList.toggle('myturn', myTurn());
    if (g3) g3.sync(st, sel, targets);
    renderStage();
  }

  V.onTap = e => {
    if (!myTurn()) return;
    const c = e.target.closest('.cell'), i = g3 ? g3.pick(e.clientX, e.clientY) : c ? +c.dataset.i : -1;
    if (i < 0) return;
    const x = st.cells[i];
    if (sel != null && targets.includes(i)) {
      V.send({ e: 'move', from: sel, to: i });
      sel = null;
    } else if (x && x.h) {
      sel = null;
      V.send({ e: 'flip', i });
    } else if (x && x.c === st.color[V.me]) {
      sel = sel === i ? null : i;
      SFX.tap();
    } else {
      sel = null;
    }
    render();
  };
  V.on = m => {
    if (m.e === 'intro') {
      const [a, b] = m.fighters.map(s => `<span class="vsp">${pinfo(s).emoji}<b>${who(s)}</b></span>`);
      showCover(`<div class="small">${V.players.length > 2 ? '抽籤結果' : '對戰開始'}</div><div class="vsrow">${a}<span class="vs">VS</span>${b}</div>
        ${m.fighters.includes(V.me) ? '' : '<div class="small">你這局觀戰 👀</div>'}`, 1700);
      SFX.go();
    } else if (m.e === 'board') {
      st = m;
      sel = null;
      cover.classList.remove('on');
      render();
      if (m.last) {
        if (m.last.type === 'cap') {
          if (m.last.slot === V.me) SFX.good(); else if (fighting()) { SFX.bad(); buzz(80); } else SFX.tap();
        } else SFX.tap();
      }
      if (myTurn() && lastTurn !== V.me) buzzTurn(); else if (fighting() && !myTurn() && lastTurn != null && m.turn !== lastTurn) buzzOther();
      if (m.idle >= 40 && m.idle % 3 === 1 && m.last && m.last.type === 'move') toast(`再 ${50 - m.idle} 步沒有翻棋或吃子就平手`);
      lastTurn = m.turn;
    } else if (m.e === 'over') {
      over = true;
      sel = null;
      if (st) render();
      showCover(m.winner == null
        ? `<div class="big">🤝</div><div>${m.reason}</div>`
        : `<div class="winart">${pinfo(m.winner).full}</div><div class="wintitle">🏆 ${who(m.winner)} 獲勝!</div><div class="small">${m.reason}</div>`);
      if (m.winner != null && fighting()) { if (m.winner === V.me) { SFX.win(); confetti(); buzz([40, 40, 80]); } else SFX.bad(); }
    }
  };
}

/* =========================================================
   共用:畫布遊戲的舞台(依比例縮放、倒數蓋板、按住按鈕、鍵盤)
   ========================================================= */
function canvasStage(V, aspect, fill) {
  const sin = $('.sin', V.root), stageEl = $('.stage', V.root);
  sin.innerHTML = '<div class="twrap"><canvas class="tcv"></canvas><div class="tov"></div></div><div class="hud"></div>';
  const wrap = $('.twrap', sin), cv = $('.tcv', sin), ov = $('.tov', sin), hud = $('.hud', sin);
  const C = { cv, ctx: cv.getContext('2d'), ov, hud, sc: 1, ox: 0, oy: 0 };
  C.fit = () => {
    const hudH = getComputedStyle(hud).position === 'absolute' ? 0 : hud.offsetHeight + 4; // 狀態列浮在畫布上時不佔高度
    const w = stageEl.clientWidth - 10, h = stageEl.clientHeight - 10 - hudH;
    if (fill) { // 撐滿整個舞台(畫面比例不同時,背景往兩側延伸)
      wrap.style.width = Math.max(60, Math.floor(w)) + 'px';
      wrap.style.height = Math.max(40, Math.floor(h)) + 'px';
      return;
    }
    let cw = w, ch = w / aspect;
    if (ch > h) { ch = h; cw = h * aspect; }
    wrap.style.width = Math.max(60, Math.floor(cw)) + 'px';
    wrap.style.height = Math.max(40, Math.floor(ch)) + 'px';
  };
  const ro = new ResizeObserver(C.fit);
  ro.observe(stageEl);
  C.fit();
  C.alive = () => { if (cv.isConnected) return true; ro.disconnect(); return false; };
  C.size = worldW => { // 依實際像素調整畫布大小,之後用世界座標畫圖
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const pw = Math.round(cv.clientWidth * dpr), ph = Math.round(cv.clientHeight * dpr);
    if (pw && ph && (cv.width !== pw || cv.height !== ph)) { cv.width = pw; cv.height = ph; }
    C.sc = cv.width / worldW;
    C.ox = C.oy = 0;
    C.ctx.setTransform(C.sc, 0, 0, C.sc, 0, 0);
  };
  C.emoji = (ch, x, y, size, rot) => {
    const ctx = C.ctx;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, x * C.sc + C.ox, y * C.sc + C.oy);
    if (rot) ctx.rotate(rot);
    ctx.font = `${Math.round(size * C.sc)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    ctx.fillStyle = '#000'; // 彩色 emoji 會吃到填色的透明度,先設成不透明
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ch, 0, 0);
    ctx.restore();
  };
  C.char = (slot, x, y, h, head, bottom) => { // 畫角色圖片:(x, y) 是中心,bottom 時 y 是腳底
    const im = CHAR_IMG[slot][head ? 'head' : 'full'];
    if (!im.complete || !im.naturalWidth) return;
    const w = h * im.naturalWidth / im.naturalHeight, ctx = C.ctx;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(im, x * C.sc + C.ox - w * C.sc / 2, y * C.sc + C.oy - (bottom ? h * C.sc : h * C.sc / 2), w * C.sc, h * C.sc);
    ctx.restore();
  };
  C.walk = (slot, face, x, footY, h) => { // 走路圖:腳底中心對準 (x, footY)
    const im = WALK_IMGS[PLAYERS[slot].ch][face];
    if (!im.complete || !im.naturalWidth) return;
    const w = h * im.naturalWidth / im.naturalHeight, ctx = C.ctx;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(im, x * C.sc + C.ox - w * C.sc / 2, footY * C.sc + C.oy - h * C.sc, w * C.sc, h * C.sc);
    ctx.restore();
  };
  C.rr = (x, y, w, h, r) => {
    const ctx = C.ctx;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
    ctx.fill();
  };
  let ovTok = 0;
  C.overlay = (html, ms) => {
    const tok = ++ovTok;
    ov.innerHTML = html;
    ov.classList.add('on');
    if (ms) setTimeout(() => { if (tok === ovTok) ov.classList.remove('on'); }, ms);
  };
  V.countdown = n => {
    C.overlay(cdHTML(n), n > 0 ? 0 : 700);
    if (n > 0) SFX.tick(); else SFX.go();
  };
  return C;
}

function holdBtn(btn, on, off) {
  btn.addEventListener('pointerdown', e => {
    e.preventDefault();
    e.stopPropagation();
    try { btn.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    btn.classList.add('on');
    on();
  });
  const up = () => {
    if (!btn.classList.contains('on')) return;
    btn.classList.remove('on');
    if (off) off();
  };
  btn.addEventListener('pointerup', up);
  btn.addEventListener('pointercancel', up);
}

function keyCtl(cv, map) {
  const h = e => {
    if (!cv.isConnected) { removeEventListener('keydown', h); removeEventListener('keyup', h); return; }
    const f = map[e.key];
    if (!f) return;
    e.preventDefault();
    if (e.repeat) return;
    const fn = e.type === 'keydown' ? f[0] : f[1];
    if (fn) fn();
  };
  addEventListener('keydown', h);
  addEventListener('keyup', h);
}

/* =========================================================
   8. 小朋友下樓梯 🪜(大家在同一個豎井裡往下跳)
   座標:寬 240 x 高 320;平台種類 0 一般 1 尖刺 2 左輸送帶 3 右輸送帶 4 彈簧 5 會碎
   ========================================================= */
const SHAFT = { W: 240, H: 320, PW: 16, PH: 20, LW: 60, LH: 8, TICK: 40 };
/* 素材(tools/shaft_stitch.py):平台 2x4 格,每格 320x150 = 64x30 單位,平台表面在第 7 單位;特效 4 格:愛心、星星、撞擊、煙 */
const SHAFT_PLATS = loadImg('assets/shaft_plats.webp'), SHAFT_BG = loadImg('assets/shaft_bg.webp'), SHAFT_SPIKES = loadImg('assets/shaft_spikes.webp'), SHAFT_FX = loadImg('assets/shaft_fx.webp');

function hShaft(H) {
  const { W, PW, PH, LW, LH } = SHAFT, VH = SHAFT.H, dt = SHAFT.TICK / 1000;
  const r1 = v => Math.round(v * 10) / 10;
  let plats = [], nextId = 1, t = 0, dist = 0, over = false, lastY = 0, fx = [];

  function addPlat(y, type) {
    if (type == null) {
      const r = Math.random();
      type = r < 0.45 ? 0 : r < 0.6 ? 1 : r < 0.7 ? 2 : r < 0.8 ? 3 : r < 0.9 ? 4 : 5;
    }
    plats.push({ id: nextId++, x: rand(0, W - LW), y, w: LW, type, broke: false });
    lastY = y;
  }
  plats.push({ id: nextId++, x: W / 2 - LW, y: 150, w: LW * 2, type: 0, broke: false }); // 起點
  lastY = 150;
  while (lastY < VH + 20) addPlat(lastY + rand(48, 66), Math.random() < 0.7 ? 0 : undefined);

  const ps = H.players.map((s, i) => ({ s, x: W / 2 - LW + 8 + i * 30, y: 150 - PH, vy: 0, hp: 10, alive: true, on: null, drop: 0, stand: 0, ctl: 0 }));
  ps.forEach(p => { p.on = plats[0]; });
  const floorNow = () => Math.floor(dist / 55);

  function kill(p) {
    p.alive = false;
    H.scores[p.s] = floorNow();
    fx.push(['x', r1(p.x + PW / 2), r1(Math.min(VH - 12, Math.max(12, p.y + PH / 2)))]);
  }
  const state = () => ({
    t: 'g', e: 's',
    pl: plats.map(q => [q.id, r1(q.x), r1(q.y), q.type, q.w]),
    ps: ps.map(p => [p.s, r1(p.x), r1(p.y), Math.max(0, p.hp), p.alive ? 1 : 0]),
    fl: floorNow(), fx,
  });
  function end(reason) {
    over = true;
    ps.forEach(p => { if (p.alive) H.scores[p.s] = floorNow(); });
    H.bc({ t: 'score', scores: H.scores });
    H.bc({ t: 'g', e: 'over', reason, fl: floorNow() });
    H.s.after(2800, H.finish);
  }

  function step() {
    if (over) return;
    fx = [];
    t += dt;
    const rise = Math.min(100, 42 + t * 0.7) * dt; // 越來越快
    dist += rise;
    plats.forEach(q => { q.y -= rise; });
    lastY -= rise;
    plats = plats.filter(q => !q.broke && q.y > -LH);
    while (lastY < VH + 20) addPlat(lastY + rand(48, 68));

    for (const p of ps) {
      if (!p.alive) continue;
      if (!H.online(p.s)) { kill(p); continue; }
      let push = 0;
      if (p.on && (p.on.broke || !plats.includes(p.on) || p.x + PW <= p.on.x || p.x >= p.on.x + p.on.w)) p.on = null;
      if (p.on) {
        p.y = p.on.y - PH;
        p.vy = 0;
        if (p.on.type === 2) push = -55;
        else if (p.on.type === 3) push = 55;
        else if (p.on.type === 5 && (p.stand += dt) > 0.35) {
          p.on.broke = true;
          fx.push(['c', r1(p.on.x + p.on.w / 2), r1(p.on.y)]);
          p.on = null;
        }
      } else {
        p.vy = Math.min(380, p.vy + 900 * dt);
        let ny = p.y + p.vy * dt;
        if (p.drop <= 0 && p.vy >= 0) {
          for (const q of plats) {
            if (q.broke || p.x + PW <= q.x + 2 || p.x >= q.x + q.w - 2) continue;
            if (p.y + PH <= q.y + rise + 1 && ny + PH >= q.y) { // 這一步剛好落到平台上
              ny = q.y - PH;
              p.vy = 0;
              p.on = q;
              p.stand = 0;
              if (q.type === 1) { p.hp -= 4; fx.push(['h', r1(p.x + PW / 2), r1(q.y)]); }
              else p.hp = Math.min(10, p.hp + 1);
              if (q.type === 4) { p.vy = -310; p.on = null; fx.push(['s', r1(p.x + PW / 2), r1(q.y)]); }
              break;
            }
          }
        }
        p.y = ny;
      }
      p.x = Math.max(0, Math.min(W - PW, p.x + (p.ctl * 130 + push) * dt));
      if (p.drop > 0) p.drop -= dt;
      if (p.y < 14) { // 撞到天花板的尖刺,會從平台上掉下去
        p.hp -= 4;
        p.y = 16;
        p.vy = 60;
        p.on = null;
        p.drop = 0.35;
        fx.push(['h', r1(p.x + PW / 2), 16]);
      }
      if (p.hp <= 0 || p.y > VH) kill(p);
    }
    H.bc(state());
    if (ps.every(p => !p.alive)) end('大家都掉下去了!');
    else if (t > 180) end('時間到!');
  }

  H.bc(state());
  return {
    start() {
      H.loop(SHAFT.TICK, step);
      H.s.every(1000, () => {
        if (over) return;
        ps.forEach(p => { if (p.alive) H.scores[p.s] = floorNow(); });
        H.bc({ t: 'score', scores: H.scores });
      });
    },
    input(slot, m) {
      const p = ps.find(x => x.s === slot);
      if (p && m.e === 'mv') p.ctl = [-1, 0, 1].includes(m.d) ? m.d : 0;
    },
  };
}

function vShaft(V) {
  const { W, PW, PH, TICK } = SHAFT, VH = SHAFT.H;
  const C = canvasStage(V, W / VH), ctx = C.ctx;
  V.pad.innerHTML = '';
  const held = new Set();
  let dir = 0;
  const upd = () => {
    const d = (held.has(1) ? 1 : 0) - (held.has(-1) ? 1 : 0);
    if (d !== dir) { dir = d; V.send({ e: 'mv', d }); }
  };
  // 沒有實體按鍵:在畫面任何地方按住左右滑動就會移動(虛擬搖桿跟著手指走)
  const hint = el('div', 'shint', '👆 在畫面上左右滑動 = 移動');
  const ring = el('div', 'vring', '<i></i>');
  V.root.appendChild(hint);
  V.root.appendChild(ring);
  let stickId = null, sx0 = 0;
  V.root.addEventListener('pointerdown', e => {
    if (stickId != null || e.target.closest('.exit')) return;
    e.preventDefault();
    try { V.root.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    const r = V.root.getBoundingClientRect();
    stickId = e.pointerId; sx0 = e.clientX;
    ring.style.left = (e.clientX - r.left) + 'px'; ring.style.top = (e.clientY - r.top) + 'px';
    ring.style.setProperty('--dx', '0px');
    ring.classList.add('on');
    V.root.classList.add('used');
  });
  V.root.addEventListener('pointermove', e => {
    if (e.pointerId !== stickId) return;
    if (Math.abs(e.clientX - sx0) > 46) sx0 = e.clientX - Math.sign(e.clientX - sx0) * 46;
    const dx = e.clientX - sx0;
    ring.style.setProperty('--dx', Math.max(-26, Math.min(26, dx * 0.6)) + 'px');
    const d = dx > 8 ? 1 : dx < -8 ? -1 : 0;
    held.clear();
    if (d) held.add(d);
    upd();
  });
  const stickEnd = e => {
    if (e.pointerId !== stickId) return;
    stickId = null;
    ring.classList.remove('on');
    held.clear();
    upd();
  };
  V.root.addEventListener('pointerup', stickEnd);
  V.root.addEventListener('pointercancel', stickEnd);
  const k = d => [() => { held.add(d); upd(); }, () => { held.delete(d); upd(); }];
  keyCtl(C.cv, { ArrowLeft: k(-1), ArrowRight: k(1), a: k(-1), d: k(1) });

  let prev = new Map(), cur = new Map(), prevP = new Map(), st = null, curAt = 0, hudTxt = '';
  let scr = 0, rise = 0; // 背景已經捲了多少、最近一格捲多少
  const faceOf = new Map(), moving = new Map(); // 每位玩家目前面向哪邊、是不是在走
  const fxs = [], squash = new Map(); // squash:哪個彈簧平台剛被踩、什麼時候

  const cell = (k, x, y, w, h) => ctx.drawImage(SHAFT_PLATS, (k % 2) * 320, (k >> 1) * 150, 320, 150, x, y, w, h);
  function drawPlat(id, x, y, w, type, now) {
    if (!imgOk(SHAFT_PLATS)) {
      ctx.fillStyle = ['#5fc46a', '#c7cfde', '#6b7690', '#6b7690', '#ffd23f', '#d9a066'][type]; C.rr(x, y, w, 8, 3);
      return;
    }
    if (w > SHAFT.LW) { // 起點比較寬:左半邊和鏡射的右半邊接起來
      const sw = 72, cut = (w + 4) / 2;
      for (const m of [1, -1]) {
        ctx.save();
        ctx.translate(x + w / 2, 0); ctx.scale(m, 1);
        ctx.drawImage(SHAFT_PLATS, 0, 0, 320 * cut / sw, 150, -cut, y - 7, cut + 0.3, 30);
        ctx.restore();
      }
      return;
    }
    let k = [0, 1, 2, 2, 4, 6][type];
    if (type === 0 && (id * 0.618) % 1 < Math.min(0.6, id / 60)) k = 3; // 越深,越多草皮平台換成水晶
    if (type === 4) { // 被踩的那一下彈簧壓扁
      const age = now - (squash.get(id) || -1e4);
      if (age < 150) { k = 5; y += 3 * (1 - age / 150); }
    }
    if (type === 5 && st.ps.some(q => q[4] && Math.abs(q[2] + PH - y) < 4 && q[1] + PW > x && q[1] < x + w)) x += Math.sin(now / 14) * 0.9; // 有人站在上面:快碎了,一直抖
    cell(k, x - 2, y - 7, 64, 30);
    if (type === 2 || type === 3) { // 輸送帶上會跑的箭頭
      const s = type === 2 ? -1 : 1, off = ((now / 25) % 12) * s;
      ctx.save();
      ctx.beginPath(); ctx.moveTo(x + 8, y); ctx.lineTo(x + w - 8, y); ctx.lineTo(x + w - 3, y + 4.8); ctx.lineTo(x + 3, y + 4.8); ctx.closePath(); ctx.clip();
      ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 1.6; ctx.lineCap = ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = -12; i < w + 12; i += 12) {
        const cx = x + i + off;
        ctx.moveTo(cx - 1.5 * s, y + 0.8); ctx.lineTo(cx + 1.5 * s, y + 2.4); ctx.lineTo(cx - 1.5 * s, y + 4);
      }
      ctx.stroke();
      ctx.restore();
    }
  }
  function drawBg(a) { // 豎井:寬度放大一點,兩側石柱只露出一半;跟著平台慢慢往上捲,越深越暗
    if (!imgOk(SHAFT_BG)) { ctx.fillStyle = '#2b3350'; ctx.fillRect(0, 0, W, VH); return; }
    const w = 288, h = w * SHAFT_BG.naturalHeight / SHAFT_BG.naturalWidth;
    for (let y = -(((scr - rise * (1 - a)) * 0.5) % h); y < VH; y += h) ctx.drawImage(SHAFT_BG, (W - w) / 2, y, w, h + 0.4);
    const dark = Math.min(0.42, (st ? st.fl : 0) / 150);
    if (dark) { ctx.fillStyle = `rgba(16,8,44,${dark})`; ctx.fillRect(0, 0, W, VH); }
  }
  function drawFx(f, age) {
    const p = age / 600;
    ctx.save();
    ctx.globalAlpha = 1 - p * p;
    if (f.k === 'c' && imgOk(SHAFT_PLATS)) { // 木板斷成兩半往下掉
      for (const m of [0, 1]) {
        ctx.save();
        ctx.translate(f.x + (m ? 15 : -15), f.y + 4 + p * p * 60); ctx.rotate((m ? 1 : -1) * p * 0.7);
        ctx.drawImage(SHAFT_PLATS, 320 + m * 160, 450, 160, 150, -16, -11, 32, 30);
        ctx.restore();
      }
    }
    if (imgOk(SHAFT_FX)) {
      const k = { s: 1, h: 2, x: 2, c: 3, u: 0 }[f.k], z = f.k === 'u' ? 11 : (f.k === 'x' ? 40 : 24) * (0.6 + 0.6 * Math.sqrt(p));
      if (f.k === 'x') { ctx.save(); ctx.globalAlpha *= 0.9; ctx.drawImage(SHAFT_FX, 480, 0, 160, 160, f.x - z * 0.7, f.y - z * 0.7, z * 1.4, z * 1.4); ctx.restore(); }
      ctx.drawImage(SHAFT_FX, k * 160, 0, 160, 160, f.x - z / 2, f.y - z / 2 - (f.k === 'u' ? p * 16 : 0), z, z);
    }
    ctx.restore();
  }
  function draw() {
    C.size(W);
    const now = performance.now(), a = st ? Math.min(1, (now - curAt) / TICK) : 1;
    drawBg(a);
    if (!st) return;
    cur.forEach(q => {
      const p = prev.get(q[0]);
      const y = p ? p[2] + (q[2] - p[2]) * a : q[2];
      drawPlat(q[0], q[1], y, q[4], q[3], now);
    });
    [...st.ps].sort((q, r) => (q[0] === V.me) - (r[0] === V.me)).forEach(q => { // 自己最後畫,才不會被別人擋住
      if (!q[4]) return;
      const p = prevP.get(q[0]);
      let x = q[1], y = q[2];
      if (p && Math.abs(p[1] - x) + Math.abs(p[2] - y) < 30) { x = p[1] + (x - p[1]) * a; y = p[2] + (y - p[2]) * a; }
      const P = PLAYERS[q[0]];
      if (q[0] === V.me) { // 自己身後有一圈光
        const g = ctx.createRadialGradient(x + PW / 2, y + PH / 2 - 3, 4, x + PW / 2, y + PH / 2 - 3, 25);
        g.addColorStop(0, 'rgba(255,220,90,.75)'); g.addColorStop(1, 'rgba(255,220,90,0)');
        ctx.fillStyle = g; ctx.fillRect(x + PW / 2 - 25, y + PH / 2 - 28, 50, 50);
      }
      ctx.fillStyle = P.color;
      ctx.beginPath(); ctx.ellipse(x + PW / 2, y + PH + 1.5, 9, 2.4, 0, 0, Math.PI * 2); ctx.fill();
      if (p && Math.abs(q[1] - p[1]) > 0.15) { faceOf.set(q[0], q[1] > p[1] ? 'r' : 'l'); moving.set(q[0], now); }
      const walking = now - (moving.get(q[0]) || 0) < 140;
      const bob = walking && q[2] === (p ? p[2] : q[2]) ? Math.abs(Math.sin(now / 75)) * 1.8 : 0; // 走路時輕輕跳動
      C.walk(q[0], faceOf.get(q[0]) || 'r', x + PW / 2, y + PH + 4 - bob, 35);
    });
    // 天花板尖刺:一張圖左右鏡射接成一整排,尖端在第 15 單位左右
    if (imgOk(SHAFT_SPIKES)) {
      const h = 122 * SHAFT_SPIKES.naturalHeight / SHAFT_SPIKES.naturalWidth;
      const g = ctx.createLinearGradient(0, 8, 0, 34);
      g.addColorStop(0, 'rgba(8,6,28,.5)'); g.addColorStop(1, 'rgba(8,6,28,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 8, W, 26);
      ctx.drawImage(SHAFT_SPIKES, W / 2 - 122, -2, 122.2, h);
      ctx.save(); ctx.translate(W / 2, 0); ctx.scale(-1, 1); ctx.drawImage(SHAFT_SPIKES, -122, -2, 122, h); ctx.restore();
    } else { ctx.fillStyle = '#7d879f'; ctx.fillRect(0, 0, W, 12); }
    for (let i = fxs.length - 1; i >= 0; i--) {
      const age = now - fxs[i].t;
      if (age > 600) fxs.splice(i, 1); else drawFx(fxs[i], age);
    }
  }
  const loop = () => { if (!C.alive()) return; draw(); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);

  function updateHud() {
    const me = st.ps.find(p => p[0] === V.me);
    let txt = `<span class="floor">B${st.fl}</span>`;
    if (me && me[4]) txt += `<span>${PLAYERS[V.me].emoji}<span class="hpbar"><i style="width:${me[3] * 10}%"></i></span></span>`;
    else if (me) txt += '<span class="dead">👻 掉下去了,幫大家加油!</span>';
    const alive = st.ps.filter(p => p[4]).length;
    if (st.ps.length > 1) txt += `<span>存活 ${alive}/${st.ps.length}</span>`;
    if (txt !== hudTxt) { hudTxt = txt; C.hud.innerHTML = txt; }
  }

  let wasAlive = true;
  V.on = m => {
    if (m.e === 's') {
      prev = cur;
      cur = new Map(m.pl.map(q => [q[0], q]));
      prevP = st ? new Map(st.ps.map(p => [p[0], p])) : new Map();
      st = m;
      curAt = performance.now();
      rise = 0;
      for (const [id, q] of cur) { const p = prev.get(id); if (p) { rise = p[2] - q[2]; break; } }
      scr += rise;
      const mp = prevP.get(V.me), mq = m.ps.find(p => p[0] === V.me);
      if (mp && mq && mq[4] && mq[3] > mp[3]) fxs.push({ k: 'u', x: mq[1] + PW / 2 + 11, y: mq[2], t: curAt }); // 自己補到血:冒一顆愛心
      m.fx.forEach(f => {
        fxs.push({ k: f[0], x: f[1], y: f[2], t: performance.now() });
        if (f[0] === 's') { const q = m.pl.find(q => q[3] === 4 && Math.abs(q[2] - f[2]) < 1); if (q) squash.set(q[0], curAt); }
        if (f[0] === 'h') { beep(200, 0.15, 'square', 0.06); }
        else if (f[0] === 's') beep(880, 0.12, 'sine', 0.1);
      });
      const me = m.ps.find(p => p[0] === V.me);
      if (me && wasAlive && !me[4]) { wasAlive = false; SFX.bad(); buzz(200); V.root.classList.add('used'); }
      updateHud();
    } else if (m.e === 'over') {
      const myFl = V.scores[V.me] != null ? V.scores[V.me] : m.fl, nbFl = recBest('shaft', myFl, true);
      C.overlay(`<div class="big">🏁</div><div>${m.reason}</div><div class="small">最深到 B${m.fl}</div>${nbFl ? '<div class="small">🏆 你的新紀錄:B' + myFl + '</div>' : ''}`);
      held.clear(); upd();
    }
  };
}

/* =========================================================
   九子棋 ⭕(2 人回合制:放子 → 走子 → 只剩 3 顆時飛子)
   24 個交叉點,座標是 7 x 7 的格子;成三(同一條線三顆)就吃對方一顆
   ========================================================= */
const NMM_XY = [[0, 0], [3, 0], [6, 0], [1, 1], [3, 1], [5, 1], [2, 2], [3, 2], [4, 2], [0, 3], [1, 3], [2, 3], [4, 3], [5, 3], [6, 3], [2, 4], [3, 4], [4, 4], [1, 5], [3, 5], [5, 5], [0, 6], [3, 6], [6, 6]];
const NMM_ADJ = [[1, 9], [0, 2, 4], [1, 14], [4, 10], [1, 3, 5, 7], [4, 13], [7, 11], [4, 6, 8], [7, 12], [0, 10, 21], [3, 9, 11, 18], [6, 10, 15], [8, 13, 17], [5, 12, 14, 20], [2, 13, 23], [11, 16], [15, 17, 19], [12, 16], [10, 19], [16, 18, 20, 22], [13, 19], [9, 22], [19, 21, 23], [14, 22]];
const NMM_MILLS = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [9, 10, 11], [12, 13, 14], [15, 16, 17], [18, 19, 20], [21, 22, 23], [0, 9, 21], [3, 10, 18], [6, 11, 15], [1, 4, 7], [16, 19, 22], [8, 12, 17], [5, 13, 20], [2, 14, 23]];
/* 九子棋的棋子顏色(玩家可以自己選;兩人不能選同一個) */
const NMM_COLORS = [
  { n: '紅', c: '#e8444f' }, { n: '藍', c: '#3f7de8' }, { n: '綠', c: '#2fb36b' }, { n: '黃', c: '#f2b800' },
  { n: '紫', c: '#8c5be8' }, { n: '橘', c: '#ff8a3d' }, { n: '黑', c: '#34344a' }, { n: '白', c: '#f4f1ea' },
];
const nmmMillsAt = i => NMM_MILLS.filter(m => m.includes(i));
const nmmInMill = (b, i) => b[i] != null && nmmMillsAt(i).some(m => m.every(k => b[k] === b[i]));
// 如果 who 把棋放到 i(i 可以是空的),會不會成三
const nmmMakesMill = (b, i, who) => nmmMillsAt(i).some(m => m.every(k => k === i || b[k] === who));
// 可以被吃的棋:不在「三」裡面的;如果全部都在三裡,就都可以吃
function nmmRemovable(b, owner) {
  const mine = b.map((x, i) => (x === owner ? i : -1)).filter(i => i >= 0);
  const free = mine.filter(i => !nmmInMill(b, i));
  return free.length ? free : mine;
}
function nmmMoves(b, who, fly) {
  const out = [];
  b.forEach((x, f) => {
    if (x !== who) return;
    (fly ? b.map((_, i) => i) : NMM_ADJ[f]).forEach(t => { if (b[t] == null) out.push([f, t]); });
  });
  return out;
}

function hMorris(H) {
  const fighters = shuffle(H.players).slice(0, 2); // 超過 2 人就抽籤
  const b = Array(24).fill(null);
  const hand = {}, lost = {}, colors = {};
  fighters.forEach((s, k) => { hand[s] = 9; lost[s] = 0; colors[s] = k; }); // 預設:先紅後藍,之後各自可以改
  let live = false;
  let turnI = 0, rm = false, last = null, over = false, idle = 0, rep = 1;
  const seen = new Map(); // 走子階段的局面(棋盤 + 輪到誰)出現過幾次:同一局面第 3 次出現就平手
  const cnt = s => b.filter(x => x === s).length;
  const fly = s => hand[s] === 0 && cnt(s) === 3;
  const state = () => ({
    t: 'g', e: 'board', b, turn: fighters[turnI], fighters, hand, lost, colors,
    cnt: Object.fromEntries(fighters.map(s => [s, cnt(s)])), rm, last, idle, rep,
  });
  let wd = 0;
  const bc = () => {
    H.bc(state());
    const my = ++wd; // 看門狗:8 秒沒人動作就重送棋盤,讓電腦或畫面重新接上
    H.s.after(8000, () => { if (my === wd && !over && live) bc(); });
  };
  function end(winner, reason) {
    over = true;
    wd++;
    if (winner != null) H.scores[winner] = 1;
    H.bc({ t: 'score', scores: H.scores });
    H.bc({ t: 'g', e: 'over', winner, reason });
    H.s.after(3000, H.finish);
  }
  const MORRIS_IDLE = 20; // 雙方連續走 20 步都沒有吃子,平手
  function nextTurn() {
    const prev = fighters[turnI];
    turnI = 1 - turnI;
    const s = fighters[turnI];
    if (idle === 0) seen.clear(); // 剛吃過子,以前的局面不可能再出現
    const key = b.map(x => (x == null ? '.' : x)).join('') + turnI + hand[fighters[0]] + hand[fighters[1]];
    rep = (seen.get(key) || 0) + 1;
    seen.set(key, rep);
    bc();
    if (hand[s] === 0 && cnt(s) < 3) return end(prev, '對方只剩 2 顆棋了!');
    if (hand[s] === 0 && !fly(s) && !nmmMoves(b, s, false).length) return end(prev, '對方被困住,沒有棋可以走了!');
    if (rep >= 3) end(null, '同一個局面出現 3 次,平手!');
    else if (idle >= MORRIS_IDLE) end(null, `雙方連續走了 ${MORRIS_IDLE} 步都沒有吃子,平手!`);
  }
  function afterAction(i) {
    const o = fighters[1 - turnI];
    if (nmmInMill(b, i) && nmmRemovable(b, o).length) { // 成三:同一個人接著選要吃哪一顆
      rm = true;
      last.mill = true;
      bc();
    } else nextTurn();
  }

  return {
    start() { H.bc({ t: 'g', e: 'intro', fighters }); H.s.after(1800, () => { live = true; bc(); }); },
    input(slot, m) {
      if (m.e === 'color') { // 換棋子顏色:隨時可以換,但不能和對手同色
        const ci = +m.c;
        if (!over && Number.isInteger(ci) && ci >= 0 && ci < NMM_COLORS.length && fighters.includes(slot) && !fighters.some(s => s !== slot && colors[s] === ci)) {
          colors[slot] = ci;
          if (live) bc();
        }
        return;
      }
      if (over || slot !== fighters[turnI]) return;
      const o = fighters[1 - turnI];
      if (rm) {
        const i = +m.i;
        if (m.e !== 'remove' || !nmmRemovable(b, o).includes(i)) return;
        b[i] = null;
        lost[o]++;
        rm = false;
        idle = 0;
        last = { ...last, rm: i };
        return nextTurn();
      }
      if (hand[slot] > 0) {
        const i = +m.i;
        if (m.e !== 'place' || !(i >= 0 && i < 24) || b[i] != null) return;
        b[i] = slot;
        hand[slot]--;
        last = { type: 'place', to: i, slot };
        return afterAction(i);
      }
      const f = +m.from, t = +m.to;
      if (m.e !== 'move' || b[f] !== slot || !(t >= 0 && t < 24) || b[t] != null) return;
      if (!fly(slot) && !NMM_ADJ[f].includes(t)) return;
      b[f] = null;
      b[t] = slot;
      idle++;
      last = { type: 'move', from: f, to: t, slot };
      afterAction(t);
    },
    presence() {
      if (over) return;
      const gone = fighters.find(s => !H.online(s));
      if (gone != null) end(fighters.find(s => s !== gone), '對手離開了');
    },
  };
}

function vMorris(V) {
  let st = null, sel = null, targets = [], over = false, lastTurn = null, coverT = null;
  const me = V.me;
  const colIdx = s => (st && st.colors && st.colors[s] != null ? st.colors[s] : 0);
  const colorOf = s => NMM_COLORS[colIdx(s)].c;
  const chipsEl = $('.chips', V.root);
  chipsEl.className = 'cstatus'; // 上方只留一條狀態列
  chipsEl.innerHTML = '<span class="cs">對局準備中…</span>';
  V.renderChips = () => {};

  // 棋盤:三個同心正方形 + 四條中線(SVG 畫刻線),24 個交叉點用 HTML 疊在上面
  const P = v => 6 + v * (88 / 6);
  const sq = [0, 1, 2].map(k => `<rect x="${P(k)}" y="${P(k)}" width="${P(6 - k) - P(k)}" height="${P(6 - k) - P(k)}" rx=".6"/>`).join('');
  const mid = `<path d="M${P(3)} ${P(0)}V${P(2)}M${P(3)} ${P(4)}V${P(6)}M${P(0)} ${P(3)}H${P(2)}M${P(4)} ${P(3)}H${P(6)}"/>`;
  const board = el('div', 'mboard');
  board.innerHTML = `<svg viewBox="0 0 100 100" class="mlines"><g class="ln-hi">${sq}${mid}</g><g class="ln">${sq}${mid}</g><g class="mills"></g></svg>`;
  const millsEl = $('.mills', board);
  const pts = NMM_XY.map(([x, y], i) => {
    const p = el('div', 'pt');
    p.dataset.i = i;
    p.style.left = P(x) + '%';
    p.style.top = P(y) + '%';
    board.appendChild(p);
    return p;
  });
  const cover = el('div', 'cover');
  board.appendChild(cover);
  V.pad.innerHTML = '';
  V.pad.appendChild(board);
  const fit = () => {
    if (!board.isConnected) { ro.disconnect(); return; }
    const s = Math.floor(Math.min(V.pad.clientWidth, V.pad.clientHeight));
    board.style.width = board.style.height = Math.max(120, s) + 'px';
  };
  const ro = new ResizeObserver(fit);
  ro.observe(V.pad);
  fit();
  const showCover = (html, ms) => {
    cover.innerHTML = html;
    cover.classList.add('on');
    clearTimeout(coverT);
    if (ms) coverT = setTimeout(() => cover.classList.remove('on'), ms);
  };
  V.stage('<div class="cinfo"></div>');
  showCover('<div class="big">⭕</div><div>擺好棋盤…</div>');

  const fighting = () => st && st.fighters.includes(me);
  const myTurn = () => st && !over && st.turn === me;
  const who = s => (s === me ? '你' : esc(pinfo(s).name));

  function renderStage() {
    const order = fighting() ? [me, st.fighters.find(s => s !== me)] : st.fighters;
    const card = s => {
      const p = pinfo(s), h = st.hand[s];
      const tray = h
        ? Array.from({ length: h }, () => `<i class="hd" style="--pc:${colorOf(s)};--ci:${colIdx(s)}"></i>`).join('') + `<span class="hn">手上 ${h}</span>`
        : `<span class="gnone">${st.cnt[s] === 3 ? '只剩 3 顆:可以飛!' : '棋子都上場了'}</span>`;
      return `<div class="pcard${st.turn === s && !over ? ' now' : ''}" style="--c:${p.color}">
        <div class="pav">${p.full}</div>
        <div class="pinfo"><b>${who(s)}</b><span class="pcnt">場上 ${st.cnt[s]} · 被吃 ${st.lost[s]}</span></div>
        ${s === me && !over ? `<button class="cpick" style="--pc:${colorOf(s)}" aria-label="換棋子顏色"><i></i>換色</button>` : `<i class="cdot" style="--pc:${colorOf(s)}"></i>`}
        <div class="ptro mhand">${tray}</div>
      </div>`;
    };
    V.stage(`<div class="cinfo">${order.map(card).join('')}</div>`);

    let msg;
    if (over) msg = '對局結束';
    else if (myTurn()) {
      if (st.rm) msg = '成三了!點一顆對方的棋吃掉';
      else if (st.hand[me] > 0) msg = `輪到你!放一顆棋(手上 ${st.hand[me]})`;
      else if (st.cnt[me] === 3) msg = sel != null ? '飛到任何一個空位!' : '只剩 3 顆:選一顆棋,可以飛!';
      else msg = sel != null ? '選要走去哪一點' : '輪到你!選一顆棋移動';
    } else {
      msg = (fighting() ? '' : '👀 觀戰 · ') + (st.rm ? `${who(st.turn)} 成三了,正在選要吃哪顆…` : `輪到 ${pinfo(st.turn).emoji} ${who(st.turn)}…`);
    }
    if (!over && st.rep === 2) msg += ' · 同局面再出現 1 次就平手';
    else if (!over && st.idle >= 14) msg += ` · 再 ${20 - st.idle} 步沒吃子就平手`;
    chipsEl.innerHTML = `<span class="cs${myTurn() ? ' on' : ''}">${msg}</span>`;
  }

  function render(isNew) {
    const b = st.b, myT = myTurn();
    const o = st.fighters.find(s => s !== st.turn);
    const removable = st.rm && myT ? nmmRemovable(b, o) : [];
    const fly = st.hand[me] === 0 && st.cnt[me] === 3;
    targets = [];
    if (myT && !st.rm) {
      if (st.hand[me] > 0) targets = b.map((x, i) => (x == null ? i : -1)).filter(i => i >= 0);
      else if (sel != null) targets = nmmMoves(b, me, fly).filter(([f]) => f === sel).map(([, t]) => t);
    }
    const movable = myT && !st.rm && st.hand[me] === 0 ? new Set(nmmMoves(b, me, fly).map(([f]) => f)) : new Set();
    const L = st.last || {};
    pts.forEach((p, i) => {
      const x = b[i];
      p.className = 'pt' + (targets.includes(i) ? ' tgt' : '') + (L.from === i ? ' from' : '') + (L.to === i ? ' last' : '');
      if (x == null) { p.innerHTML = ''; return; }
      const cls = 'mp' + (sel === i ? ' sel' : '') + (removable.includes(i) ? ' rmable' : '')
        + (nmmInMill(b, i) ? ' inmill' : '') + (movable.has(i) ? ' can' : '') + (isNew && L.to === i ? ' fresh' : '');
      p.innerHTML = `<div class="${cls}" style="--pc:${colorOf(x)};--ci:${colIdx(x)}"></div>`;
    });
    // 已經成三的線:金色發光
    const P2 = i => NMM_XY[i].map(P);
    millsEl.innerHTML = NMM_MILLS.filter(m => b[m[0]] != null && m.every(k => b[k] === b[m[0]])).map(m => {
      const [x1, y1] = P2(m[0]), [x2, y2] = P2(m[2]);
      return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" style="stroke:${colorOf(b[m[0]])}"/>`;
    }).join('');
    V.root.classList.toggle('myturn', myT);
    renderStage();
  }

  function openColors() {
    if (!st || over) return;
    const old = $('.sheetbg');
    if (old) old.remove();
    const mine = st.colors[me], opp = st.fighters.find(s => s !== me);
    const bg = el('div', 'sheetbg');
    bg.innerHTML = `<div class="sheet"><h3>選擇你的棋子顏色</h3><div class="swgrid">${NMM_COLORS.map((c, i) => {
      const taken = opp != null && st.colors[opp] === i;
      return `<button class="sw${i === mine ? ' on' : ''}${taken ? ' taken' : ''}" data-i="${i}" style="--sc:${c.c}" ${taken ? 'disabled' : ''}><i></i><b>${c.n}</b>${taken ? '<em>對手</em>' : ''}</button>`;
    }).join('')}</div><button class="btn big green done"><span class="bt">完成</span></button></div>`;
    app.appendChild(bg);
    $$('.sw', bg).forEach(b => b.addEventListener('click', () => {
      const i = +b.dataset.i;
      store.set('nmmColor', i);
      SFX.tap();
      V.send({ e: 'color', c: i });
      bg.remove();
    }));
    $('.done', bg).addEventListener('click', () => bg.remove());
    bg.addEventListener('pointerdown', e => { if (e.target === bg) bg.remove(); });
  }
  $('.stage', V.root).addEventListener('pointerdown', e => {
    if (!e.target.closest('.cpick')) return;
    e.preventDefault();
    e.stopPropagation();
    openColors();
  });

  V.onTap = e => {
    const p = e.target.closest('.pt');
    if (!p || !myTurn()) return;
    const i = +p.dataset.i, b = st.b;
    if (st.rm) {
      if (b[i] == null || b[i] === me) return;
      if (!nmmRemovable(b, me === st.fighters[0] ? st.fighters[1] : st.fighters[0]).includes(i)) { SFX.bad(); toast('這顆已經在「三」裡面,先吃別顆'); return; }
      V.send({ e: 'remove', i });
      return;
    }
    if (st.hand[me] > 0) {
      if (b[i] == null) V.send({ e: 'place', i });
      return;
    }
    if (sel != null && targets.includes(i)) { V.send({ e: 'move', from: sel, to: i }); sel = null; }
    else if (b[i] === me) { sel = sel === i ? null : i; SFX.tap(); }
    else sel = null;
    render(false);
  };
  V.on = m => {
    if (m.e === 'intro') {
      const [a, b] = m.fighters.map(s => `<span class="vsp">${pinfo(s).emoji}<b>${who(s)}</b></span>`);
      showCover(`<div class="small">${V.players.length > 2 ? '抽籤結果' : '對戰開始'}</div><div class="vsrow">${a}<span class="vs">VS</span>${b}</div>
        ${m.fighters.includes(me) ? '<div class="small">點自己卡片上的「換色」可以選棋子顏色 🎨</div>' : '<div class="small">你這局觀戰 👀</div>'}`, 2000);
      SFX.go();
      const pref = store.get('nmmColor', null);
      if (pref != null && m.fighters.includes(me)) V.send({ e: 'color', c: pref });
    } else if (m.e === 'board') {
      const prevLast = st && st.last, same = st && JSON.stringify(st.last) === JSON.stringify(m.last) && st.turn === m.turn && st.rm === m.rm;
      st = m;
      if (!same) sel = null; // 重送的棋盤不要取消玩家已選的棋
      cover.classList.remove('on');
      render(!same);
      const L = m.last;
      if (L && !same) {
        if (m.rm) { if (L.slot === me) { SFX.good(); buzz(40); } else if (fighting()) SFX.bad(); else SFX.tap(); }
        else if (L.rm != null) { beep(220, 0.18, 'triangle', 0.12); if (fighting() && L.slot !== me) buzz(90); }
        else beep(rand(380, 460), 0.07, 'sine', 0.14);
      }
      if (myTurn() && lastTurn !== me) buzzTurn(); else if (!myTurn() && lastTurn != null && m.turn !== lastTurn) buzzOther();
      lastTurn = m.turn;
    } else if (m.e === 'over') {
      over = true;
      sel = null;
      if (st) render(false);
      showCover(m.winner == null
        ? `<div class="big">🤝</div><div>${m.reason}</div>`
        : `<div class="big">🏆</div><div class="vsrow"><span class="vsp">${pinfo(m.winner).emoji}<b>${who(m.winner)} 獲勝!</b></span></div><div class="small">${m.reason}</div>`);
    }
  };
}

/* =========================================================
   心臟病 ❤️(2~4 人撲克牌):輪流翻牌並依序喊 A、2、3…K,
   翻出的牌和喊的數字一樣就要拍!最後拍的人(或亂拍的人)把整疊牌收走,先把手牌出完的人獲勝
   牌的編號 0~51:點數 = id % 13 + 1,花色 = Math.floor(id / 13)(♠ ♥ ♦ ♣)
   ========================================================= */
const HEART_RANK = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const HEART_SUIT = ['♠', '♥', '♦', '♣'];
const HEART_PIPS = { // 2~10 的花色排列位置(%),下半部的花色倒過來
  2: [[50, 16], [50, 84]],
  3: [[50, 16], [50, 50], [50, 84]],
  4: [[27, 16], [73, 16], [27, 84], [73, 84]],
  5: [[27, 16], [73, 16], [50, 50], [27, 84], [73, 84]],
  6: [[27, 16], [73, 16], [27, 50], [73, 50], [27, 84], [73, 84]],
  7: [[27, 16], [73, 16], [50, 33], [27, 50], [73, 50], [27, 84], [73, 84]],
  8: [[27, 16], [73, 16], [50, 33], [27, 50], [73, 50], [50, 67], [27, 84], [73, 84]],
  9: [[27, 16], [73, 16], [27, 39], [73, 39], [50, 50], [27, 61], [73, 61], [27, 84], [73, 84]],
  10: [[27, 16], [73, 16], [50, 28], [27, 39], [73, 39], [27, 61], [73, 61], [50, 72], [27, 84], [73, 84]],
};
const heartRank = c => c % 13 + 1;
function heartCard(c) { // 一張牌的正面
  const r = heartRank(c), su = Math.floor(c / 13), sym = HEART_SUIT[su], lab = HEART_RANK[r];
  let mid;
  if (r === 1) mid = `<span class="hace">${sym}</span>`;
  else if (r > 10) {
    const ch = CHARS[(r * 3 + su * 5) % CHARS.length];
    mid = `<span class="hface"><img src="assets/chars/${ch.id}.png" alt=""><em>${['👑', '🎀', '🎩'][13 - r]}</em></span>`;
  } else mid = `<span class="hpips">${HEART_PIPS[r].map(([x, y]) => `<i style="left:${x}%;top:${y}%"${y > 50 ? ' class="dn"' : ''}>${sym}</i>`).join('')}</span>`;
  return `<span class="hf${su === 1 || su === 2 ? ' red' : ''}"><span class="hcn">${lab}<i>${sym}</i></span>${mid}<span class="hcn br">${lab}<i>${sym}</i></span></span><span class="hb"></span>`;
}

function hHeart(H) {
  const P = shuffle(H.players.slice()); // 隨機決定座位順序
  const hand = {};
  P.forEach(s => { hand[s] = []; });
  shuffle([...Array(52).keys()]).forEach((c, i) => hand[P[i % P.length]].push(c));
  let pile = [], call = 1, turnI = 0, k = 0, phase = 'deal', flips = 0, lastAt = 0, tok = 0;
  const slaps = new Map();
  const safe = new Set(); // 手牌出完的人:安全過關,不用再翻牌也不能再拍
  const elig = () => H.active().filter(s => P.includes(s) && !safe.has(s)); // 還在拍牌的人
  const settle = () => { P.forEach(s => { if (!hand[s].length) safe.add(s); }); return P.filter(s => !safe.has(s)); }; // 回傳還沒出完牌的人
  const counts = () => Object.fromEntries(P.map(s => [s, hand[s].length]));
  const bc = (ev, extra) => H.bc({ t: 'g', e: 'st', ev, order: P, hands: counts(), pile: pile.length, top: pile.slice(-5), call, turn: P[turnI], k, phase, safe: [...safe], ...(extra || {}) });

  function armTurn() { // 太久沒翻牌就自動幫他翻
    const my = ++tok;
    H.s.after(6500, () => { if (my === tok && phase === 'play') flip(P[turnI], true); });
  }
  function nextTurn() {
    for (let n = 0; n < P.length; n++) {
      turnI = (turnI + 1) % P.length;
      if (H.online(P[turnI]) && hand[P[turnI]].length && !safe.has(P[turnI])) return true;
    }
    return false;
  }
  function end(reason, loser) { // 遊戲玩到最後:只剩一個人手上還有牌,他就是輸家,其他人都贏
    phase = 'over';
    tok++;
    const n = P.map(s => hand[s].length);
    if (loser == null && reason === 'long') { const most = Math.max(...n); const ls = P.filter(s => hand[s].length === most); loser = ls.length === 1 ? ls[0] : null; }
    let winners;
    if (loser != null) winners = P.filter(s => s !== loser);
    else { const best = Math.min(...n); winners = P.filter(s => hand[s].length === best); }
    P.forEach(s => { H.scores[s] = winners.includes(s) ? 1 : 0; });
    bc('end', { winners, loser: loser == null ? null : loser, reason });
    H.bc({ t: 'score', scores: H.scores });
    H.s.after(3400, H.finish);
  }
  function flip(s, auto) {
    if (phase !== 'play' || s !== P[turnI] || !hand[s].length) return;
    if (!auto && performance.now() - lastAt < 380) return; // 給大家一點時間看清楚上一張
    lastAt = performance.now();
    const card = hand[s].shift(), said = call;
    pile.push(card);
    k++; flips++;
    call = call % 13 + 1;
    if (heartRank(card) === said) {
      phase = 'match';
      slaps.clear();
      tok++;
      bc('flip', { by: s, card, said, auto: !!auto });
      const my = k;
      H.s.after(2600, () => { if (k === my && phase === 'match') resolve(); });
      return;
    }
    if (!hand[s].length) { // 出完最後一張,而且不是要拍的牌:安全過關
      const alive = settle();
      if (alive.length <= 1) { bc('flip', { by: s, card, said, auto: !!auto }); return end('last', alive[0]); }
    }
    if (flips >= 360) { bc('flip', { by: s, card, said, auto: !!auto }); return end('long'); }
    if (!nextTurn()) return end('alone');
    bc('flip', { by: s, card, said, auto: !!auto });
    armTurn();
  }
  function resolve() {
    const act = H.active();
    const miss = act.filter(s => !safe.has(s) && !slaps.has(s));
    const order = [...slaps].sort((a, b) => a[1] - b[1]).map(x => x[0]);
    if (!order.length) { // 大家都沒發現,就當沒事繼續
      phase = 'play';
      const alive = settle();
      if (alive.length <= 1) return end('last', alive[0]);
      if (!nextTurn()) return end('alone');
      bc('miss');
      return armTurn();
    }
    take(miss.length ? pick(miss) : order[order.length - 1], 'slow', order, miss);
  }
  function take(s, reason, order, miss) {
    const n = pile.length;
    hand[s].push(...pile);
    pile = [];
    call = 1;
    phase = 'take';
    tok++;
    bc('take', { who: s, n, reason, order: order || [], miss: miss || [] });
    H.s.after(2100, () => {
      if (phase !== 'take') return;
      const alive = settle();
      if (alive.length <= 1) return end('last', alive[0]);
      phase = 'play';
      turnI = P.indexOf(s);
      if (!H.online(s) && !nextTurn()) return end('alone');
      bc('turn');
      armTurn();
    });
  }

  return {
    start() {
      bc('deal');
      H.s.after(2200, () => { phase = 'play'; bc('turn'); armTurn(); });
    },
    input(slot, m) {
      if (phase === 'over' || +m.k !== k) return;
      if (m.e === 'flip') flip(slot);
      else if (m.e === 'slap') {
        if (phase === 'match') {
          if (slaps.has(slot) || !P.includes(slot) || safe.has(slot)) return;
          slaps.set(slot, Math.max(0, Math.min(9999, +m.rt || 9999)));
          H.bc({ t: 'g', e: 'hit', who: slot, k, n: slaps.size });
          if (elig().every(s => slaps.has(s))) H.s.after(350, () => { if (phase === 'match' && k === +m.k) resolve(); });
        } else if (phase === 'play' && pile.length && P.includes(slot) && !safe.has(slot)) take(slot, 'wrong', [slot], []);
      }
    },
    presence() {
      if (phase === 'over') return;
      if (H.active().length < 2) return end('alone');
      if (phase === 'match' && elig().every(s => slaps.has(s))) resolve();
      else if (phase === 'play' && !H.online(P[turnI])) { if (!nextTurn()) return end('alone'); bc('turn'); armTurn(); }
    },
  };
}

function vHeart(V) {
  const me = V.me;
  let st = null, slapK = -1, shownAt = 0, over = false, lastEv = null, turnT = null;
  const chipsEl = $('.chips', V.root);
  chipsEl.className = 'cstatus';
  chipsEl.innerHTML = '<span class="cs">洗牌中…</span>';
  V.renderChips = () => {};
  V.stage('<div class="hseats"></div>');

  V.pad.innerHTML = `
    <div class="hx">
      <div class="htable">
        <div class="hcall"><small>喊</small><b>—</b></div>
        <div class="hpile"></div>
        <div class="hhits"></div>
        <div class="hnext"></div>
        <div class="hmsg"></div>
        <div class="htip">🖐️ 拍桌面任何地方</div>
        <div class="cover"></div>
      </div>
      <div class="hctl">
        <button class="hdeck"><span class="hstack"></span><span class="hdl"><b>0</b><small>翻牌</small></span><i class="htime"></i></button>
      </div>
    </div>`;
  const hx = $('.hx', V.pad), table = $('.htable', hx), pileEl = $('.hpile', hx), hitsEl = $('.hhits', hx);
  const callEl = $('.hcall b', hx), nextEl = $('.hnext', hx), msgEl = $('.hmsg', hx), cover = $('.cover', hx);
  const deckEl = $('.hdeck', hx);
  const fit = () => {
    if (!hx.isConnected) { ro.disconnect(); return; }
    const cw = Math.max(54, Math.min(table.clientWidth * 0.42, (table.clientHeight - 90) / 1.4 * 0.8));
    hx.style.setProperty('--cw', Math.round(cw) + 'px');
  };
  const ro = new ResizeObserver(fit);
  ro.observe(V.pad);
  fit();

  const who = s => (s === me ? '你' : esc(pinfo(s).name));
  const myTurn = () => st && st.phase === 'play' && st.turn === me && !over;
  const rot = (c, i) => ((c * 37 + i * 53) % 25) - 12;
  const say = (html, cls) => { msgEl.className = 'hmsg on ' + (cls || ''); msgEl.innerHTML = html; };

  function renderSeats() {
    $('.hseats', V.root).innerHTML = st.order.map(s => {
      const p = pinfo(s), n = st.hands[s];
      return `<div class="hseat${st.turn === s && (st.phase === 'play') ? ' now' : ''}${p.online ? '' : ' off'}${s === me ? ' me' : ''}" data-s="${s}" style="--pc:${p.color}">
        <span class="hav">${p.full}</span><b>${who(s)}</b>
        <span class="hcnt"><i></i><i></i><i></i><em>${(st.safe || []).includes(s) ? '✅' : n}</em></span></div>`;
    }).join('');
  }
  function renderPile(fresh) {
    pileEl.innerHTML = st.top.map((c, i) => {
      const last = i === st.top.length - 1;
      const from = fresh && last ? (fresh === me ? ' fromme' : ' fromop') : '';
      return `<span class="pc${from}" style="--r:${rot(c, st.k - st.top.length + i)}deg;--i:${i}">${heartCard(c)}</span>`;
    }).join('') + (st.pile > 5 ? `<span class="hpn">${st.pile}</span>` : '');
  }
  function renderCtl() {
    const n = st.hands[me] || 0, mine = st.order.includes(me), isSafe = (st.safe || []).includes(me);
    deckEl.classList.toggle('on', myTurn());
    deckEl.classList.toggle('empty', !n);
    $('.hdl b', deckEl).textContent = n;
    $('.hstack', deckEl).innerHTML = '<span class="pc back"><span class="hb"></span></span>'.repeat(Math.min(3, n));
    deckEl.hidden = !mine;
    clearTimeout(turnT);
    const tm = $('.htime', deckEl);
    tm.classList.remove('run');
    if (myTurn()) { void tm.offsetWidth; tm.classList.add('run'); }
    let msg;
    if (over) msg = '這局結束了';
    else if (st.phase === 'deal') msg = '發牌中…';
    else if (st.phase === 'match') msg = '🖐️ 拍!拍!拍!';
    else if (st.phase === 'take') msg = '收牌中…';
    else if (isSafe) msg = '🎉 你的牌出完了,安全過關!看看誰會輸…';
    else if (myTurn()) msg = `輪到你翻牌!這張要喊 <b>${HEART_RANK[st.call]}</b>`;
    else msg = (mine ? '' : '👀 觀戰 · ') + `${pinfo(st.turn).emoji} ${who(st.turn)} 翻牌,喊 <b>${HEART_RANK[st.call]}</b>`;
    chipsEl.innerHTML = `<span class="cs${myTurn() ? ' on' : ''}">${msg}</span>`;
  }

  function slap(e) { // 拍在牌桌上任何地方都算,拍下去的位置留一個手印
    if (!st || over || slapK === st.k || !st.order.includes(me) || (st.safe || []).includes(me) || (st.phase !== 'play' && st.phase !== 'match')) return;
    slapK = st.k;
    const srt = Math.round(performance.now() - shownAt);
    if (st.phase === 'match' && srt > 80 && recBest('heart', srt)) toast(`🏆 新紀錄!拍牌 ${(srt / 1000).toFixed(3)} 秒`);
    V.send({ e: 'slap', k: st.k, rt: srt });
    const r = table.getBoundingClientRect();
    const mark = el('span', 'hprint', '🖐️');
    mark.style.left = (e.clientX - r.left) + 'px';
    mark.style.top = (e.clientY - r.top) + 'px';
    table.appendChild(mark);
    setTimeout(() => mark.remove(), 700);
    table.classList.remove('thump');
    void table.offsetWidth;
    table.classList.add('thump');
    beep(140, 0.09, 'square', 0.12);
    buzz(30);
  }
  V.onTap = e => {
    if (e.target.closest('.hdeck')) {
      if (myTurn() && st.hands[me]) { V.send({ e: 'flip', k: st.k }); deckEl.classList.add('press'); setTimeout(() => deckEl.classList.remove('press'), 120); }
    } else if (e.target.closest('.htable')) slap(e);
  };

  V.on = m => {
    if (m.e === 'hit') {
      if (!st || m.k !== st.k) return;
      const p = pinfo(m.who);
      hitsEl.insertAdjacentHTML('beforeend', `<span class="hh${m.n === 1 ? ' first' : ''}" style="--pc:${p.color};--i:${m.n - 1};--r:${(m.who * 29 % 30) - 15}deg"><i>🖐️</i><span class="hav">${p.emoji}</span><em>${m.n}</em></span>`);
      beep(90 + m.n * 15, 0.12, 'square', 0.1);
      table.classList.remove('thump');
      void table.offsetWidth;
      table.classList.add('thump');
      return;
    }
    if (m.e !== 'st') return;
    const prev = st;
    st = m;
    lastEv = m.ev;
    if (m.ev === 'deal') {
      cover.innerHTML = `<div class="big">🃏</div><div>發牌!每人 ${Math.floor(52 / m.order.length)} 張左右</div><div class="small">翻出來的牌 = 喊的數字,就快拍桌面!</div>`;
      cover.classList.add('on');
      SFX.go();
      setTimeout(() => cover.classList.remove('on'), 2000);
    }
    if (m.ev === 'flip') {
      callEl.textContent = HEART_RANK[m.said];
      callEl.parentElement.classList.remove('pop');
      void callEl.offsetWidth;
      callEl.parentElement.classList.add('pop');
      hitsEl.innerHTML = '';
      msgEl.className = 'hmsg';
      renderPile(m.by);
      beep(1300, 0.03, 'triangle', 0.08);
      beep(700, 0.05, 'triangle', 0.06, 0.03);
      shownAt = performance.now() + 130; // 牌翻過來大約要 0.13 秒
      if (m.auto && m.by === me) toast('時間到,幫你自動翻了一張');
    } else if (m.ev === 'take') {
      const p = pinfo(m.who);
      const why = m.reason === 'wrong' ? `${who(m.who)} 亂拍!` : m.miss.includes(m.who) ? `${who(m.who)} 沒拍到!` : `${who(m.who)} 是最後一名!`;
      say(`<span class="hav">${p.emoji}</span><b>${why}</b><small>收走 ${m.n} 張牌</small>`, m.who === me ? 'bad' : '');
      if (m.reason !== 'wrong') { // 依實際反應速度重新排名,最後一名(或沒拍的人)標出來
        const row = [...m.order.map((s, i) => [s, i + 1]), ...m.miss.map(s => [s, 0])];
        hitsEl.innerHTML = row.map(([s, rk], i) => {
          const q = pinfo(s);
          return `<span class="hh${rk === 1 ? ' first' : ''}${s === m.who ? ' last' : ''}" style="--pc:${q.color};--i:${i};--r:${(s * 29 % 30) - 15}deg"><i>${rk ? '🖐️' : '💤'}</i><span class="hav">${q.emoji}</span><em>${rk || '✕'}</em></span>`;
        }).join('');
      }
      pileEl.classList.add(m.who === me ? 'tome' : 'toop');
      setTimeout(() => { pileEl.classList.remove('tome', 'toop'); pileEl.innerHTML = ''; }, 1250);
      setTimeout(() => { hitsEl.innerHTML = ''; }, 1700);
      if (m.who === me) { SFX.bad(); buzz([80, 60, 120]); V.fx('bad'); } else if (st.order.includes(me)) SFX.good();
      callEl.textContent = '—';
    } else if (m.ev === 'miss') {
      say('<b>大家都沒發現!</b><small>繼續翻牌</small>');
    } else if (m.ev === 'turn') {
      msgEl.className = 'hmsg';
      if (!st.top.length) pileEl.innerHTML = '';
    } else if (m.ev === 'end') {
      over = true;
      const ws = m.winners, ls = m.loser;
      setTimeout(() => {
        cover.innerHTML = ls != null
          ? `<div class="big">${ls === me ? '😭' : '🏆'}</div>
          <div class="vsrow"><span class="vsp">${pinfo(ls).emoji}<b>${who(ls)}</b></span></div>
          <div>${m.reason === 'long' ? '玩太久了!牌最多的人輸了' : '最後手上還有牌,輸了!'}</div>
          <div class="small">${ls === me ? '下次要拍快一點 😱' : '其他人都安全過關 🎉'}</div>`
          : `<div class="big">${ws.includes(me) ? '🏆' : '🃏'}</div>
          <div class="vsrow">${ws.map(s => `<span class="vsp">${pinfo(s).emoji}<b>${who(s)}</b></span>`).join('')}</div>
          <div>${m.reason === 'long' ? '玩太久了!手牌最少的獲勝' : '其他人都離開了'}</div>`;
        cover.classList.add('on');
      }, 900);
      if (ws.includes(me)) SFX.win(); else SFX.bad();
    }
    nextEl.innerHTML = st.phase === 'play' || st.phase === 'match' ? `下一張喊 <b>${HEART_RANK[st.call]}</b>` : '';
    if (m.ev === 'turn' && myTurn() && (!prev || prev.turn !== me || prev.phase !== 'play')) buzzTurn();
    else if (m.ev === 'turn' && !myTurn() && prev && prev.turn !== m.turn) buzzOther();
    renderSeats();
    renderCtl();
  };
}

/* =========================================================
   轟炸超人 💣(2~4 人即時對戰,手機橫著玩):放炸彈炸開木箱撿道具,炸到別人!
   棋盤 15 x 11 格,座標單位是「格」;格子代碼 0 空地 1 石牆 2 木箱,'a'+k 是道具 k
   每局最後存活的人得 1 分,先拿 2 分(或 3 局後分數最高)的人獲勝;80 秒後場地會從外圈開始縮小
   ========================================================= */
const BOMB = { W: 15, H: 11, TICK: 40, FUSE: 2.5, FLAME: 0.55, SD: 80, CAP: 150, R: 3, WIN: 2 };
const BOMB_ITEMS = [
  { k: 'bomb', e: '💣', n: '炸彈 +1', c: '#5c6bc0', w: 27 },
  { k: 'fire', e: '🔥', n: '火力 +1', c: '#f57c00', w: 27 },
  { k: 'speed', e: '👟', n: '速度 +1', c: '#26a69a', w: 18 },
  { k: 'shield', e: '🛡️', n: '防護罩', c: '#42a5f5', w: 8 },
  { k: 'kick', e: '🦶', n: '踢炸彈', c: '#8d6e63', w: 9 },
  { k: 'skull', e: '💀', n: '詛咒!', c: '#6a1b9a', w: 7 },
  { k: 'max', e: '🌋', n: '超級火力', c: '#d32f2f', w: 4 },
];
const BOMB_CURSE = { slow: '🐢 變超慢', fast: '⚡ 停不下來', rev: '🔄 方向顛倒', auto: '💣 一直放炸彈', nob: '🚫 不能放炸彈' };
const BOMB_DX = [0, 0, 1, 0, -1], BOMB_DY = [0, -1, 0, 1, 0]; // 方向:0 停 1 上 2 右 3 下 4 左
const BOMB_SPAWN = [[1, 1], [13, 9], [13, 1], [1, 9]];
/* AI 繪圖,用 tools/bomb_stitch.py 去背裁切。斜俯視,方塊類每張小圖 1 格寬 x 1.5 格高(上面多 0.5 格給牆、木箱的頂)
   bomb_sprites 3 x 2 格(160 x 240):0 石牆、1 外圍城牆、2 木箱、3 炸彈、4 紅炸彈、5 木箱碎片;bomb_items 4 x 2 格(160 x 160):七種道具(順序同 BOMB_ITEMS)、7 幽靈
   bomb_flame:(0,0) 320 x 320 爆炸中心、y 320 火柱中段(6 格循環,多 1 格重複)、y 480 火柱尾端(往右變尖);bomb_floor:整片草地 */
const BOMB_IMG = loadImg('assets/bomb_sprites.webp'), BOMB_FLOOR = loadImg('assets/bomb_floor.webp'), BOMB_ITM = loadImg('assets/bomb_items.webp'), BOMB_FLM = loadImg('assets/bomb_flame.webp');
const bombImgOk = () => [BOMB_IMG, BOMB_ITM, BOMB_FLM].every(i => i.complete && i.naturalWidth > 0);
const bombIco = k => `<i class="bico" style="background-position:${k % 4 / 3 * 100}% ${k > 3 ? 100 : 0}%"></i>`; // 狀態列用的道具小圖

function hBomb(H) {
  const GW = BOMB.W, GH = BOMB.H, dt = BOMB.TICK / 1000;
  const r2 = v => Math.round(v * 100) / 100;
  let round = 0, phase = 'idle', grid = [], hid = [], ps = [], bombs = [], flames = new Map(), t = 0, fx = [];
  let gdirty = true, sdOrder = [], sdI = 0, sdAcc = 0, endAt = 0, nextId = 1, tick = 0;
  const wins = {};
  H.players.forEach(s => { wins[s] = 0; });

  const idx = (c, r) => r * GW + c;
  const bombAt = (c, r) => bombs.find(b => Math.floor(b.x) === c && Math.floor(b.y) === r);
  function newMap() {
    grid = []; hid = [];
    for (let r = 0; r < GH; r++) for (let c = 0; c < GW; c++) {
      grid.push(r === 0 || c === 0 || r === GH - 1 || c === GW - 1 || (r % 2 === 0 && c % 2 === 0) ? 1 : 0);
      hid.push(-1);
    }
    const safe = new Set();
    BOMB_SPAWN.forEach(([c, r]) => {
      safe.add(idx(c, r));
      safe.add(idx(c + (c < 7 ? 1 : -1), r));
      safe.add(idx(c, r + (r < 5 ? 1 : -1)));
    });
    const total = BOMB_ITEMS.reduce((a, b) => a + b.w, 0);
    for (let i = 0; i < grid.length; i++) {
      if (grid[i] || safe.has(i) || Math.random() > 0.74) continue;
      grid[i] = 2;
      if (Math.random() < 0.4) {
        let v = Math.random() * total, k = 0;
        while ((v -= BOMB_ITEMS[k].w) > 0) k++;
        hid[i] = k;
      }
    }
    sdOrder = []; // 場地縮小的順序:從最外圈繞進來
    for (let k = 1; k <= 5; k++) {
      const top = k, bot = GH - 1 - k, lef = k, rig = GW - 1 - k;
      if (top > bot || lef > rig) break;
      const ring = [];
      for (let c = lef; c <= rig; c++) ring.push(idx(c, top));
      for (let r = top + 1; r <= bot; r++) ring.push(idx(rig, r));
      if (bot > top) for (let c = rig - 1; c >= lef; c--) ring.push(idx(c, bot));
      if (rig > lef) for (let r = bot - 1; r > top; r--) ring.push(idx(lef, r));
      ring.forEach(i => { if (grid[i] !== 1 && !sdOrder.includes(i)) sdOrder.push(i); });
    }
    gdirty = true;
  }
  function newRound() {
    round++;
    newMap();
    bombs = []; flames = new Map(); t = 0; sdI = 0; sdAcc = 0; endAt = 0;
    ps = H.players.map((s, i) => {
      const [c, r] = BOMB_SPAWN[H.players.length === 2 ? i : i % 4];
      return { s, x: c + 0.5, y: r + 0.5, alive: H.online(s), dir: 0, mv: false, cap: 1, fire: 2, spd: 3, shield: 0, kick: false, curse: null, curseT: 0, inv: 0 };
    });
  }
  const gridStr = () => grid.map(v => (v >= 10 ? String.fromCharCode(97 + v - 10) : v)).join('');
  const flags = p => (p.shield ? 1 : 0) | (p.curse ? 2 : 0) | (p.kick ? 4 : 0) | (p.inv > 0 ? 8 : 0) | (p.mv ? 16 : 0);
  function send() {
    const m = {
      t: 'g', e: 's', rd: round, R: BOMB.R, tl: Math.max(0, Math.ceil(BOMB.CAP - t)), sd: t >= BOMB.SD ? 1 : 0, ph: phase,
      ps: ps.map(p => [p.s, r2(p.x), r2(p.y), p.alive ? 1 : 0, p.dir, flags(p), p.cap, p.fire, Math.round(p.spd * 10), p.curse || '']),
      bm: bombs.map(b => [b.id, r2(b.x), r2(b.y), Math.round(b.t * 10), b.range, b.own]),
      fl: [...flames].map(([i, f]) => [i, f.k]),
      fx,
    };
    if (gdirty || tick % 25 === 0) { m.gd = gridStr(); gdirty = false; }
    H.bc(m);
    fx = [];
  }

  function free(c, r, p) {
    if (c < 0 || r < 0 || c >= GW || r >= GH) return false;
    const g = grid[idx(c, r)];
    if (g === 1 || g === 2) return false;
    const b = bombAt(c, r);
    return !b || (p && b.pass.has(p.s));
  }
  function tryKick(p, c, r, dx, dy) {
    const b = bombAt(c, r);
    if (b && p.kick && !b.vx && !b.vy && bombFree(c + dx, r + dy, b)) { b.vx = dx; b.vy = dy; fx.push(['k', c, r]); }
  }
  function bombFree(c, r, self) {
    if (c < 0 || r < 0 || c >= GW || r >= GH || grid[idx(c, r)] !== 0) return false;
    if (bombs.some(o => o !== self && Math.floor(o.x) === c && Math.floor(o.y) === r)) return false;
    return !ps.some(p => p.alive && Math.floor(p.x) === c && Math.floor(p.y) === r);
  }
  function move(p, d, dist) { // 沿著格子走;偏離中線時自動對齊(轉角輔助)
    const dx = BOMB_DX[d], dy = BOMB_DY[d];
    const c = Math.floor(p.x), r = Math.floor(p.y);
    if (dx) {
      const off = p.y - (r + 0.5);
      if (Math.abs(off) > 0.001) {
        let tr = r;
        if (!free(c + dx, r, p) && Math.abs(off) > 0.12) { const r2_ = r + Math.sign(off); if (free(c + dx, r2_, p) && free(c, r2_, p)) tr = r2_; }
        const ty = tr + 0.5, s = Math.min(Math.abs(ty - p.y), dist);
        p.y += Math.sign(ty - p.y) * s; dist -= s;
        if (Math.abs(p.y - ty) > 0.001) return;
        p.y = ty;
      }
      if (dist <= 0) return;
      const cc = Math.floor(p.x), rr = Math.floor(p.y);
      let nx = p.x + dx * dist;
      if (dx > 0 && nx > cc + 0.5 && !free(cc + 1, rr, p)) { tryKick(p, cc + 1, rr, 1, 0); nx = Math.max(p.x, cc + 0.5); }
      if (dx < 0 && nx < cc + 0.5 && !free(cc - 1, rr, p)) { tryKick(p, cc - 1, rr, -1, 0); nx = Math.min(p.x, cc + 0.5); }
      p.x = nx;
    } else {
      const off = p.x - (c + 0.5);
      if (Math.abs(off) > 0.001) {
        let tc = c;
        if (!free(c, r + dy, p) && Math.abs(off) > 0.12) { const c2 = c + Math.sign(off); if (free(c2, r + dy, p) && free(c2, r, p)) tc = c2; }
        const tx = tc + 0.5, s = Math.min(Math.abs(tx - p.x), dist);
        p.x += Math.sign(tx - p.x) * s; dist -= s;
        if (Math.abs(p.x - tx) > 0.001) return;
        p.x = tx;
      }
      if (dist <= 0) return;
      const cc = Math.floor(p.x), rr = Math.floor(p.y);
      let ny = p.y + dy * dist;
      if (dy > 0 && ny > rr + 0.5 && !free(cc, rr + 1, p)) { tryKick(p, cc, rr + 1, 0, 1); ny = Math.max(p.y, rr + 0.5); }
      if (dy < 0 && ny < rr + 0.5 && !free(cc, rr - 1, p)) { tryKick(p, cc, rr - 1, 0, -1); ny = Math.min(p.y, rr + 0.5); }
      p.y = ny;
    }
  }
  function place(p) {
    if (!p.alive || p.curse === 'nob' || (phase !== 'play' && phase !== 'ending')) return;
    const c = Math.floor(p.x), r = Math.floor(p.y);
    if (bombAt(c, r) || bombs.filter(b => b.own === p.s).length >= p.cap || grid[idx(c, r)] !== 0) return;
    const pass = new Set(ps.filter(q => q.alive && Math.floor(q.x) === c && Math.floor(q.y) === r).map(q => q.s));
    bombs.push({ id: nextId++, x: c + 0.5, y: r + 0.5, t: BOMB.FUSE, own: p.s, range: p.fire, pass, vx: 0, vy: 0 });
    fx.push(['p', c, r]);
  }
  function explode(b0) {
    const queue = [b0];
    while (queue.length) {
      const b = queue.shift();
      if (!bombs.includes(b)) continue;
      bombs = bombs.filter(o => o !== b);
      const c = Math.floor(b.x), r = Math.floor(b.y);
      const put = (i, k) => { const f = flames.get(i); flames.set(i, { t: BOMB.FLAME, k: f && f.k !== k ? 0 : k }); };
      put(idx(c, r), 0);
      fx.push(['b', c, r]);
      for (let d = 1; d <= 4; d++) {
        for (let k = 1; k <= b.range; k++) {
          const cc = c + BOMB_DX[d] * k, rr = r + BOMB_DY[d] * k, i = idx(cc, rr), g = grid[i];
          if (g === 1) break;
          put(i, d % 2 ? 2 : 1);
          if (g === 2) { grid[i] = hid[i] >= 0 ? 10 + hid[i] : 0; hid[i] = -1; gdirty = true; fx.push(['c', cc, rr]); break; }
          if (g >= 10) { grid[i] = 0; gdirty = true; fx.push(['i', cc, rr]); break; }
          const ob = bombAt(cc, rr);
          if (ob) { ob.t = 0; queue.push(ob); }
        }
      }
    }
  }
  function hurt(p) {
    if (!p.alive || p.inv > 0) return;
    if (p.shield) { p.shield = 0; p.inv = 1.3; fx.push(['sh', r2(p.x), r2(p.y), p.s]); return; }
    p.alive = false; p.dir = 0;
    fx.push(['d', r2(p.x), r2(p.y), p.s]);
  }
  function pickup(p) {
    const i = idx(Math.floor(p.x), Math.floor(p.y)), g = grid[i];
    if (g < 10) return;
    const it = BOMB_ITEMS[g - 10];
    grid[i] = 0; gdirty = true;
    if (it.k === 'bomb') p.cap = Math.min(8, p.cap + 1);
    else if (it.k === 'fire') p.fire = Math.min(8, p.fire + 1);
    else if (it.k === 'max') p.fire = 8;
    else if (it.k === 'speed') p.spd = Math.min(6, p.spd + 0.5);
    else if (it.k === 'shield') p.shield = 1;
    else if (it.k === 'kick') p.kick = true;
    else if (it.k === 'skull') { p.curse = pick(Object.keys(BOMB_CURSE)); p.curseT = 10; }
    fx.push(['g', r2(p.x), r2(p.y), p.s, g - 10, p.curse || '']);
  }

  function step() {
    tick++;
    if (phase !== 'play' && phase !== 'ending') return;
    t += dt;
    // 炸彈:倒數、被踢的滑行、離開自己炸彈的人之後就不能再穿過
    for (const b of bombs) {
      const c = Math.floor(b.x), r = Math.floor(b.y);
      b.pass.forEach(s => { const q = ps.find(p => p.s === s); if (!q || !q.alive || Math.floor(q.x) !== c || Math.floor(q.y) !== r) b.pass.delete(s); });
      if (b.vx || b.vy) {
        const sp = 9 * dt;
        if (b.vx) {
          let nx = b.x + b.vx * sp;
          if (((b.vx > 0 && nx > c + 0.5) || (b.vx < 0 && nx < c + 0.5)) && !bombFree(c + b.vx, r, b)) { nx = c + 0.5; b.vx = 0; }
          b.x = nx;
        } else {
          let ny = b.y + b.vy * sp;
          if (((b.vy > 0 && ny > r + 0.5) || (b.vy < 0 && ny < r + 0.5)) && !bombFree(c, r + b.vy, b)) { ny = r + 0.5; b.vy = 0; }
          b.y = ny;
        }
      }
      b.t -= dt;
    }
    bombs.filter(b => b.t <= 0).forEach(explode);
    flames.forEach((f, i) => { if ((f.t -= dt) <= 0) flames.delete(i); });

    for (const p of ps) {
      if (!p.alive) continue;
      if (!H.online(p.s)) { hurt(p); p.alive = false; continue; }
      if (p.inv > 0) p.inv -= dt;
      if (p.curse && (p.curseT -= dt) <= 0) p.curse = null;
      let d = p.dir;
      if (p.curse === 'rev') d = [0, 3, 4, 1, 2][d];
      if (p.curse === 'fast' && !d) d = p.last || 3;
      if (d) p.last = d;
      const spd = p.curse === 'slow' ? 1.6 : p.curse === 'fast' ? 7.5 : p.spd;
      p.mv = !!d;
      if (d) move(p, d, spd * dt);
      if (p.curse === 'auto') place(p);
      pickup(p);
      if (flames.has(idx(Math.floor(p.x), Math.floor(p.y)))) hurt(p);
    }
    // 詛咒會傳染:碰到別人就把詛咒傳過去
    ps.forEach(p => {
      if (!p.alive || !p.curse) return;
      ps.forEach(q => { if (q !== p && q.alive && !q.curse && Math.abs(q.x - p.x) < 0.6 && Math.abs(q.y - p.y) < 0.6) { q.curse = p.curse; q.curseT = p.curseT; fx.push(['cu', r2(q.x), r2(q.y), q.s]); } });
    });
    // 時間到了:場地從外圈開始縮小
    if (phase === 'play' && t >= BOMB.SD && sdI < sdOrder.length) {
      sdAcc += dt;
      while (sdAcc >= 0.3 && sdI < sdOrder.length) {
        sdAcc -= 0.3;
        const i = sdOrder[sdI++], c = i % GW, r = Math.floor(i / GW);
        grid[i] = 1; hid[i] = -1; gdirty = true;
        bombs = bombs.filter(b => Math.floor(b.x) !== c || Math.floor(b.y) !== r);
        ps.forEach(p => { if (p.alive && Math.floor(p.x) === c && Math.floor(p.y) === r) { p.inv = 0; p.shield = 0; hurt(p); } });
        fx.push(['w', c, r]);
      }
    }
    const alive = ps.filter(p => p.alive);
    if (phase === 'play' && (alive.length <= 1 || t >= BOMB.CAP)) { phase = 'ending'; endAt = t + 1.1; }
    send();
    if (phase === 'ending' && t >= endAt) endRound();
  }
  function endRound() {
    phase = 'rend';
    const alive = ps.filter(p => p.alive);
    const w = alive.length === 1 ? alive[0].s : null;
    if (w != null) { wins[w]++; H.scores[w] = wins[w]; H.bc({ t: 'score', scores: H.scores, pop: { slot: w, v: 1 } }); }
    const done = round >= BOMB.R || H.players.some(s => wins[s] >= BOMB.WIN) || H.active().length < 2;
    H.bc({ t: 'g', e: 'rend', w, rd: round, done: done ? 1 : 0, wins });
    H.s.after(3200, () => {
      if (done) return H.finish();
      startRound();
    });
  }
  function startRound() {
    newRound();
    phase = 'cd';
    send();
    H.countdown(() => { phase = 'play'; });
  }

  return {
    start() {
      H.loop(BOMB.TICK, step);
      startRound();
    },
    input(slot, m) {
      const p = ps.find(x => x.s === slot);
      if (!p) return;
      if (m.e === 'mv') p.dir = [0, 1, 2, 3, 4].includes(m.d) ? m.d : 0;
      else if (m.e === 'bomb') place(p);
    },
    presence() {},
  };
}

function vBomb(V) {
  const GW = BOMB.W, GH = BOMB.H, me = V.me;
  const C = canvasStage(V, GW / GH), ctx = C.ctx;
  V.root.classList.add('bombui');
  V.pad.innerHTML = `
    <div class="bdpad"><i class="u">▲</i><i class="r">▶</i><i class="d">▼</i><i class="l">◀</i><b class="knob"></b></div>
    <div class="bside"><div class="bstats"></div><button class="bbomb"><span></span><small>放炸彈</small></button></div>`;
  const dpad = $('.bdpad', V.pad), knob = $('.knob', dpad), bombBtn = $('.bbomb', V.pad), statsEl = $('.bstats', V.pad);
  // 直的拿手機時提醒轉成橫的
  let rotHidden = false;
  const rot = el('div', 'brot', `<div class="bphone">📱</div><b>把手機轉成橫的,畫面更大!</b><small>如果轉不過來,請先關掉手機的「螢幕方向鎖定」</small>
    <div class="brbtns"><button class="btn green sm bfull">全螢幕橫向</button><button class="btn white sm bskip">直的也能玩</button></div>`);
  V.root.appendChild(rot);
  $('.bskip', rot).addEventListener('pointerdown', e => { e.stopPropagation(); rot.classList.add('hide'); rotHidden = true; });
  $('.bfull', rot).addEventListener('pointerdown', async e => {
    e.stopPropagation();
    try {
      await document.documentElement.requestFullscreen();
      await screen.orientation.lock('landscape');
    } catch (err) { toast('這支手機不支援自動轉向,請直接把手機轉橫'); }
    rot.classList.add('hide');
  });

  // 方向:按住方向盤,依手指相對中心的位置決定上下左右
  let dir = 0;
  const setDir = d => {
    if (d === dir) return;
    dir = d;
    V.send({ e: 'mv', d });
    dpad.dataset.d = d;
  };
  let padId = null;
  const padMove = e => {
    const r = dpad.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const lim = r.width * 0.3, len = Math.hypot(dx, dy), k = len > lim ? lim / len : 1;
    knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    if (len < r.width * 0.1) return setDir(0);
    setDir(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 2 : 4) : (dy > 0 ? 3 : 1));
  };
  dpad.addEventListener('pointerdown', e => {
    e.preventDefault(); e.stopPropagation();
    padId = e.pointerId;
    try { dpad.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    dpad.classList.add('on');
    padMove(e);
  });
  dpad.addEventListener('pointermove', e => { if (e.pointerId === padId) padMove(e); });
  const padEnd = e => {
    if (e.pointerId !== padId) return;
    padId = null;
    dpad.classList.remove('on');
    knob.style.transform = '';
    setDir(0);
  };
  dpad.addEventListener('pointerup', padEnd);
  dpad.addEventListener('pointercancel', padEnd);
  const dropBomb = () => {
    V.send({ e: 'bomb' });
    bombBtn.classList.remove('hit'); void bombBtn.offsetWidth; bombBtn.classList.add('hit');
    buzz(15);
  };
  bombBtn.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); dropBomb(); });
  const keys = [];
  const kd = d => [() => { keys.push(d); setDir(d); }, () => { const i = keys.lastIndexOf(d); if (i >= 0) keys.splice(i, 1); setDir(keys[keys.length - 1] || 0); }];
  keyCtl(C.cv, { ArrowUp: kd(1), ArrowRight: kd(2), ArrowDown: kd(3), ArrowLeft: kd(4), w: kd(1), d: kd(2), s: kd(3), a: kd(4), ' ': [dropBomb, null], Enter: [dropBomb, null] });

  // 隱藏按鍵:戰場放到最大;螢幕左半邊按住滑動 = 方向盤(跟著手指出現),右半邊點一下 = 放炸彈
  const toggle = el('button', 'btoggle');
  const zl = el('div', 'bzone bzl', '👆 左半邊<br>按住滑動 = 移動'), zr = el('div', 'bzone bzr', '👆 右半邊<br>點一下 = 放炸彈');
  const ring = el('div', 'bring', '<b></b>');
  [toggle, zl, zr, ring].forEach(x => V.root.appendChild(x));
  const setHide = h => {
    V.root.classList.toggle('bhide', h);
    requestAnimationFrame(C.fit);
    toggle.innerHTML = h ? '🎮 顯示按鍵' : '🙈 隱藏按鍵';
    store.set('bombHide', h);
    if (h) { V.root.classList.remove('zused'); clearTimeout(setHide.t); setHide.t = setTimeout(() => V.root.classList.add('zused'), 4000); }
  };
  setHide(!!store.get('bombHide', false));
  toggle.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); setHide(!V.root.classList.contains('bhide')); SFX.tap(); });
  let zId = null, zx = 0, zy = 0;
  V.root.addEventListener('pointerdown', e => {
    if (!V.root.classList.contains('bhide') || e.target.closest('.exit, .btoggle, .brot, button')) return;
    e.preventDefault();
    const r = V.root.getBoundingClientRect();
    if (e.clientX - r.left > r.width / 2) { dropBomb(); return; }
    if (zId != null) return;
    zId = e.pointerId; zx = e.clientX; zy = e.clientY;
    try { V.root.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    ring.style.left = (zx - r.left) + 'px'; ring.style.top = (zy - r.top) + 'px';
    $('b', ring).style.transform = '';
    ring.classList.add('on');
  });
  V.root.addEventListener('pointermove', e => {
    if (e.pointerId !== zId) return;
    let dx = e.clientX - zx, dy = e.clientY - zy;
    const len = Math.hypot(dx, dy);
    if (len > 50) { zx = e.clientX - dx / len * 50; zy = e.clientY - dy / len * 50; dx = e.clientX - zx; dy = e.clientY - zy; } // 手指拉太遠時,搖桿中心跟著移過去
    const r = V.root.getBoundingClientRect();
    ring.style.left = (zx - r.left) + 'px'; ring.style.top = (zy - r.top) + 'px';
    const k = Math.min(1, 34 / (Math.hypot(dx, dy) || 1));
    $('b', ring).style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    if (Math.hypot(dx, dy) < 10) return setDir(0);
    setDir(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 2 : 4) : (dy > 0 ? 3 : 1));
  });
  const zEnd = e => {
    if (e.pointerId !== zId) return;
    zId = null;
    ring.classList.remove('on');
    setDir(0);
  };
  V.root.addEventListener('pointerup', zEnd);
  V.root.addEventListener('pointercancel', zEnd);

  let st = null, prevP = new Map(), prevB = new Map(), curAt = 0, grid = '', hudTxt = '', statTxt = '';
  const fxs = [], crumbs = [], flameAt = new Map();
  const deadAt = new Map();

  const bspr = (i, x, y, k) => { // 第 i 張小圖,(x, y) 是這一格的中心,k 是縮放
    k = k || 1;
    ctx.drawImage(BOMB_IMG, (i % 3) * 160, Math.floor(i / 3) * 240, 160, 240, x - 0.5 * k, y - 1 * k, k, 1.5 * k);
  };
  const ispr = (i, x, y, k) => ctx.drawImage(BOMB_ITM, (i % 4) * 160, Math.floor(i / 4) * 160, 160, 160, x - k / 2, y - k / 2, k, k); // 道具,(x, y) 是中心
  function drawCell(c, r, g, now) {
    if (bombImgOk() && (g === '1' || g === '2')) {
      bspr(g === '2' ? 2 : c === 0 || r === 0 || c === GW - 1 || r === GH - 1 ? 1 : 0, c + 0.5, r + 0.5);
      return;
    }
    if (bombImgOk() && g >= 'a') {
      const k = g.charCodeAt(0) - 97, bob = Math.sin(now / 220 + c + r) * 0.04;
      ctx.fillStyle = 'rgba(0,0,0,.2)';
      ctx.beginPath(); ctx.ellipse(c + 0.5, r + 0.82, 0.3, 0.08, 0, 0, Math.PI * 2); ctx.fill();
      ispr(k, c + 0.5, r + 0.42 + bob, 0.86);
      return;
    }
    if (g === '1') {
      const edge = c === 0 || r === 0 || c === GW - 1 || r === GH - 1;
      ctx.fillStyle = edge ? '#4a5470' : '#5d6984';
      C.rr(c + 0.02, r + 0.02, 0.96, 0.96, 0.14);
      ctx.fillStyle = edge ? '#7a86a3' : '#a3afc8';
      C.rr(c + 0.02, r + 0.02, 0.96, 0.8, 0.14);
      ctx.fillStyle = 'rgba(255,255,255,.35)';
      ctx.fillRect(c + 0.14, r + 0.1, 0.5, 0.07);
    } else if (g === '2') {
      ctx.fillStyle = '#9a5a2a';
      C.rr(c + 0.04, r + 0.04, 0.92, 0.92, 0.1);
      ctx.fillStyle = '#e09a55';
      C.rr(c + 0.04, r + 0.04, 0.92, 0.82, 0.1);
      ctx.fillStyle = '#c47a3a';
      ctx.fillRect(c + 0.04, r + 0.3, 0.92, 0.05);
      ctx.fillRect(c + 0.04, r + 0.58, 0.92, 0.05);
      ctx.fillRect(c + 0.48, r + 0.04, 0.05, 0.26);
      ctx.fillRect(c + 0.26, r + 0.35, 0.05, 0.23);
      ctx.fillRect(c + 0.7, r + 0.35, 0.05, 0.23);
      ctx.fillStyle = 'rgba(255,255,255,.3)';
      ctx.fillRect(c + 0.1, r + 0.09, 0.32, 0.05);
    } else if (g >= 'a') {
      const it = BOMB_ITEMS[g.charCodeAt(0) - 97], bob = Math.sin(now / 220 + c + r) * 0.04;
      ctx.fillStyle = 'rgba(0,0,0,.18)';
      ctx.beginPath(); ctx.ellipse(c + 0.5, r + 0.86, 0.3, 0.08, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff';
      C.rr(c + 0.12, r + 0.1 + bob, 0.76, 0.72, 0.18);
      ctx.fillStyle = it.c;
      C.rr(c + 0.17, r + 0.15 + bob, 0.66, 0.62, 0.14);
      C.emoji(it.e, c + 0.5, r + 0.47 + bob, 0.48);
    }
  }
  function drawBomb(x, y, fuse, now) {
    const hurry = fuse < 0.8, pul = 1 + Math.sin(now / (hurry ? 50 : 130)) * (hurry ? 0.1 : 0.05);
    if (bombImgOk()) {
      ctx.fillStyle = 'rgba(0,0,0,.25)';
      ctx.beginPath(); ctx.ellipse(x, y + 0.3, 0.3 * pul, 0.08, 0, 0, Math.PI * 2); ctx.fill();
      bspr(hurry && Math.floor(now / 90) % 2 ? 4 : 3, x, y + 0.08, pul);
      const sp = 0.06 + Math.random() * 0.06, fx = x + 0.24 * pul, fy = y + 0.08 - 0.64 * pul; // 引信的火花
      ctx.save();
      ctx.shadowColor = '#ffb52e'; ctx.shadowBlur = 10;
      ctx.fillStyle = Math.random() < 0.5 ? '#ffd23f' : '#ff7a1a';
      ctx.beginPath(); ctx.arc(fx, fy, sp, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      return;
    }
    const rad = 0.36 * pul;
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    ctx.beginPath(); ctx.ellipse(x, y + 0.34, 0.3, 0.08, 0, 0, Math.PI * 2); ctx.fill();
    const g = ctx.createRadialGradient(x - 0.12, y - 0.12, 0.03, x, y, rad);
    g.addColorStop(0, hurry && Math.floor(now / 90) % 2 ? '#ff6b6b' : '#6a6f80');
    g.addColorStop(1, '#14161f');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y + 0.04, rad, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3a3f52';
    ctx.fillRect(x - 0.07, y - rad - 0.04, 0.14, 0.1);
    ctx.strokeStyle = '#c9a26a'; ctx.lineWidth = 0.05;
    ctx.beginPath(); ctx.moveTo(x, y - rad - 0.03); ctx.quadraticCurveTo(x + 0.12, y - rad - 0.16, x + 0.2, y - rad - 0.12); ctx.stroke();
    const sp = 0.07 + Math.random() * 0.06;
    ctx.fillStyle = Math.random() < 0.5 ? '#ffd23f' : '#ff7a1a';
    ctx.beginPath(); ctx.arc(x + 0.2, y - rad - 0.12, sp, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    ctx.beginPath(); ctx.arc(x - 0.12, y - 0.08, 0.07, 0, Math.PI * 2); ctx.fill();
  }
  function drawFlame(i, k, now) {
    const c = i % GW, r = Math.floor(i / GW);
    if (bombImgOk()) {
      const w = Math.sin(now / 38 + i * 0.7);
      ctx.save();
      ctx.translate(c + 0.5, r + 0.5);
      if (!k) { // 爆炸中心:輕輕縮放、左右翻,看起來一直在燒
        const z = 1.62 + w * 0.09;
        if (Math.floor(now / 90) % 2) ctx.rotate(Math.PI / 4);
        ctx.drawImage(BOMB_FLM, 0, 0, 320, 320, -z / 2, -z / 2, z, z);
      } else { // 火柱:一格一格接起來,最外面那格收成尖的
        const d = k === 1 ? 1 : GW, on = j => flameAt.has(j) && (flameAt.get(j) === k || !flameAt.get(j)), a = on(i - d), b = on(i + d), h = 1.12 + w * 0.08;
        if (k === 2) ctx.rotate(Math.PI / 2);
        if (a !== b) {
          if (b) ctx.scale(-1, 1);
          ctx.drawImage(BOMB_FLM, 0, 480, 160, 160, -0.51, -h / 2, 1.02, h);
        } else {
          const f = (k === 1 ? c : r) + Math.floor(now / 80) * 2.37; // 每 80 毫秒跳到另一段,同一條火柱一起跳,接縫才對得上
          ctx.drawImage(BOMB_FLM, (f % 6) * 160, 320, 160, 160, -0.51, -h / 2, 1.02, h);
        }
      }
      ctx.restore();
      return;
    }
    const fl = 0.9 + Math.sin(now / 40 + i) * 0.08;
    const outer = '#ff6d1f', mid = '#ffb52e', core = '#fff6c2';
    const layer = (col, w) => {
      ctx.fillStyle = col;
      if (k === 1) C.rr(c - 0.02, r + 0.5 - w / 2, 1.04, w, w / 2);
      else if (k === 2) C.rr(c + 0.5 - w / 2, r - 0.02, w, 1.04, w / 2);
      else { ctx.beginPath(); ctx.arc(c + 0.5, r + 0.5, w * 0.62, 0, Math.PI * 2); ctx.fill(); }
    };
    ctx.save();
    ctx.shadowColor = '#ff9a2e'; ctx.shadowBlur = 12;
    layer(outer, 0.86 * fl);
    ctx.restore();
    layer(mid, 0.6 * fl);
    layer(core, 0.3 * fl);
  }
  function drawPlayer(q, x, y, now) {
    const s = q[0], f = q[5], P = PLAYERS[s];
    const bob = f & 16 ? Math.abs(Math.sin(now / 80)) * 0.08 : 0;
    if (f & 8 && Math.floor(now / 80) % 2) return; // 剛被防護罩救一命:閃爍
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    ctx.beginPath(); ctx.ellipse(x, y + 0.36, 0.3, 0.09, 0, 0, Math.PI * 2); ctx.fill();
    if (s === me) {
      ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 0.08;
      ctx.beginPath(); ctx.ellipse(x, y + 0.36, 0.38, 0.13, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.fillStyle = P.color;
    ctx.beginPath(); ctx.arc(x, y + 0.1 - bob, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#1f3864'; ctx.lineWidth = 0.05; ctx.stroke();
    C.char(s, x, y - 0.12 - bob, 0.92, true);
    if (f & 1) {
      ctx.strokeStyle = `rgba(90,180,255,${0.6 + Math.sin(now / 150) * 0.25})`; ctx.lineWidth = 0.07;
      ctx.beginPath(); ctx.arc(x, y - 0.05, 0.55, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(120,200,255,.15)'; ctx.fill();
    }
    if (f & 2) {
      ctx.fillStyle = `rgba(140,40,200,${0.25 + Math.sin(now / 90) * 0.15})`;
      ctx.beginPath(); ctx.arc(x, y - 0.05, 0.55, 0, Math.PI * 2); ctx.fill();
      if (bombImgOk()) ispr(5, x + 0.36, y - 0.5, 0.36); else C.emoji('💀', x + 0.34, y - 0.5, 0.32);
    }
  }
  function draw() {
    C.size(GW);
    const now = performance.now();
    if (BOMB_FLOOR.complete && BOMB_FLOOR.naturalWidth) ctx.drawImage(BOMB_FLOOR, 0, 0, GW, GH);
    else for (let r = 0; r < GH; r++) for (let c = 0; c < GW; c++) {
      ctx.fillStyle = (r + c) % 2 ? '#86d36f' : '#7bc964';
      ctx.fillRect(c, r, 1.01, 1.01);
    }
    if (!st || !grid) return;
    const a = Math.min(1, (now - curAt) / BOMB.TICK);
    const img = bombImgOk();
    for (let i = 0; i < grid.length; i++) {
      const g = grid[i];
      if (g === '1' || g === '2') {
        ctx.fillStyle = 'rgba(0,0,0,.16)';
        if (img) ctx.fillRect(i % GW + 0.08, Math.floor(i / GW) + 0.96, 0.96, 0.12);
        else ctx.fillRect(i % GW + 0.06, Math.floor(i / GW) + 0.9, 0.94, 0.14);
      }
    }
    const later = []; // 有 Blender 圖時:牆、木箱、道具、炸彈、火、角色全部依 y 排好再畫
    for (let i = 0; i < grid.length; i++) if (grid[i] !== '0') {
      const c = i % GW, r = Math.floor(i / GW);
      if (img) later.push([r + 0.5, () => drawCell(c, r, grid[i], now)]);
      else drawCell(c, r, grid[i], now);
    }
    for (let i = crumbs.length - 1; i >= 0; i--) { // 木箱被炸碎的碎片
      const k = crumbs[i], age = (now - k.t) / 450;
      if (age >= 1) { crumbs.splice(i, 1); continue; }
      ctx.globalAlpha = 1 - age;
      if (img) { bspr(5, k.c + 0.5, k.r + 0.5, 0.95 + age * 0.15); ctx.globalAlpha = 1; continue; }
      ctx.fillStyle = '#c47a3a';
      for (let j = 0; j < 5; j++) {
        const ang = j * 1.3 + k.c, d = age * 0.6;
        ctx.fillRect(k.c + 0.5 + Math.cos(ang) * d - 0.08, k.r + 0.5 + Math.sin(ang) * d - 0.08 + age * age * 0.3, 0.16, 0.16);
      }
      ctx.globalAlpha = 1;
    }
    const put = (y, fn) => { if (img) later.push([y, fn]); else fn(); };
    st.bm.forEach(b => {
      const p = prevB.get(b[0]);
      const x = p ? p[1] + (b[1] - p[1]) * a : b[1], y = p ? p[2] + (b[2] - p[2]) * a : b[2];
      put(y, () => drawBomb(x, y, b[3] / 10, now));
    });
    flameAt.clear();
    st.fl.forEach(([i, k]) => flameAt.set(i, k));
    st.fl.forEach(([i, k]) => put(Math.floor(i / GW) + 0.49, () => drawFlame(i, k, now)));
    st.ps.slice().sort((p, q) => p[2] - q[2]).forEach(q => {
      if (!q[3]) return;
      const p = prevP.get(q[0]);
      let x = q[1], y = q[2];
      if (p && Math.abs(p[1] - x) + Math.abs(p[2] - y) < 1.5) { x = p[1] + (x - p[1]) * a; y = p[2] + (y - p[2]) * a; }
      put(y + 0.01, () => drawPlayer(q, x, y, now));
    });
    later.sort((u, v) => u[0] - v[0]).forEach(d => d[1]());
    for (let i = fxs.length - 1; i >= 0; i--) {
      const f = fxs[i], age = now - f.t;
      if (age > f.life) { fxs.splice(i, 1); continue; }
      ctx.save();
      ctx.globalAlpha = 1 - age / f.life;
      if (f.text) {
        ctx.font = `900 ${0.42}px "Fredoka","Chiron GoRound TC",sans-serif`;
        ctx.textAlign = 'center';
        ctx.lineWidth = 0.1; ctx.strokeStyle = '#1f3864'; ctx.fillStyle = '#fff';
        ctx.strokeText(f.text, f.x, f.y - age / 900);
        ctx.fillText(f.text, f.x, f.y - age / 900);
      } else if (f.i != null && img) ispr(f.i, f.x, f.y - age / 700, f.size * 1.1 + age / 2000);
      else C.emoji(f.e, f.x, f.y - age / 700, f.size + age / 2000);
      ctx.restore();
    }
    if (st.sd) { // 場地縮小中:畫面邊緣紅光
      ctx.strokeStyle = `rgba(255,40,60,${0.35 + Math.sin(now / 160) * 0.2})`;
      ctx.lineWidth = 0.18;
      ctx.strokeRect(0.09, 0.09, GW - 0.18, GH - 0.18);
    }
  }
  const loop = () => { if (!C.alive()) return; draw(); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);

  function updateHud() {
    const mm = Math.floor(st.tl / 60), ss = String(st.tl % 60).padStart(2, '0');
    const alive = st.ps.filter(p => p[3]).length;
    const meP = st.ps.find(p => p[0] === me);
    let txt = `<span>第 <b>${st.rd}</b> / ${st.R} 局</span><span>⏱ ${mm}:${ss}</span><span>存活 ${alive}/${st.ps.length}</span>`;
    if (st.sd) txt += '<span class="bwarn">⚠️ 場地縮小中!</span>';
    if (meP && !meP[3]) txt += '<span class="dead">👻 觀戰中</span>';
    if (txt !== hudTxt) { hudTxt = txt; C.hud.innerHTML = txt; }
    let s2 = '';
    if (meP) {
      const f = meP[5];
      s2 = `<span>${bombIco(0)}<b>${meP[6]}</b></span><span>${bombIco(1)}<b>${meP[7]}</b></span><span>${bombIco(2)}<b>${Math.round((meP[8] - 30) / 5) + 1}</b></span>`
        + (f & 1 ? `<span class="on">${bombIco(3)}</span>` : '') + (f & 4 ? `<span class="on">${bombIco(4)}</span>` : '')
        + (meP[9] ? `<span class="cur">${BOMB_CURSE[meP[9]]}</span>` : '');
    }
    if (s2 !== statTxt) { statTxt = s2; statsEl.innerHTML = s2; }
  }

  V.on = m => {
    if (m.e === 's') {
      if (m.gd) {
        if (grid && m.gd.length === grid.length) for (let i = 0; i < grid.length; i++) if (grid[i] === '2' && m.gd[i] !== '2' && m.gd[i] !== '1') crumbs.push({ c: i % GW, r: Math.floor(i / GW), t: performance.now() });
        grid = m.gd;
      }
      prevP = st ? new Map(st.ps.map(p => [p[0], p])) : new Map();
      prevB = st ? new Map(st.bm.map(b => [b[0], b])) : new Map();
      if (st && m.rd !== st.rd) { prevP = new Map(); prevB = new Map(); crumbs.length = 0; }
      st = m;
      curAt = performance.now();
      const now = performance.now();
      m.fx.forEach(f => {
        const k = f[0];
        if (k === 'b') { beep(70, 0.35, 'sawtooth', 0.12); beep(45, 0.4, 'square', 0.08, 0.02); }
        else if (k === 'p') beep(240, 0.06, 'square', 0.05);
        else if (k === 'k') beep(420, 0.08, 'triangle', 0.1);
        else if (k === 'g') {
          const it = BOMB_ITEMS[f[4]];
          fxs.push({ text: f[3] === me && f[5] ? BOMB_CURSE[f[5]] : it.n, x: f[1], y: f[2] - 0.6, t: now, life: 1100 });
          if (f[3] === me) { if (it.k === 'skull') SFX.bad(); else SFX.good(); buzz(25); }
        } else if (k === 'd') {
          fxs.push({ e: '👻', i: 7, x: f[1], y: f[2] - 0.2, size: 0.8, t: now, life: 1400 });
          fxs.push({ e: '💥', x: f[1], y: f[2], size: 1, t: now, life: 500 });
          if (f[3] === me) { SFX.bad(); buzz([120, 60, 200]); }
        } else if (k === 'sh') {
          fxs.push({ e: '🛡️', i: 3, x: f[1], y: f[2] - 0.4, size: 0.7, t: now, life: 800 });
          beep(990, 0.12, 'sine', 0.12);
        } else if (k === 'cu') fxs.push({ e: '💀', i: 5, x: f[1], y: f[2] - 0.5, size: 0.6, t: now, life: 900 });
        else if (k === 'w') beep(150, 0.05, 'square', 0.04);
      });
      updateHud();
    } else if (m.e === 'rend') {
      setDir(0);
      const w = m.w;
      const board = st ? st.ps.map(p => `<span class="vsp">${pinfo(p[0]).emoji}<b>${'⭐'.repeat(m.wins[p[0]] || 0) || '·'}</b></span>`).join('') : '';
      C.overlay(`<div class="big">${w == null ? '🤝' : w === me ? '🏆' : '💥'}</div>
        <div>${w == null ? '同歸於盡,這局平手!' : `${w === me ? '你' : esc(pinfo(w).name)} 贏了第 ${m.rd} 局!`}</div>
        <div class="vsrow">${board}</div><div class="small">${m.done ? '比賽結束!' : '下一局馬上開始…'}</div>`, 3000);
      if (w === me) SFX.win(); else SFX.tick();
    }
  };
}

/* =========================================================
   跳棋(中國跳棋)🔮:2~4 人,121 個洞的六角星棋盤,每人 10 顆彈珠
   每回合走一步到旁邊的空洞,或連續跳過別的彈珠;最先把 10 顆全部移到對面三角形的人獲勝
   座標用立方座標 (q, r, s),q + r + s = 0;畫面上 r 方向是左右,所以橫著看最舒服
   ========================================================= */
const CHK = (() => {
  const cells = [], at = new Map();
  for (let q = -8; q <= 8; q++) for (let r = -8; r <= 8; r++) {
    const s = -q - r;
    const t1 = q <= 4 && r <= 4 && s <= 4, t2 = q >= -4 && r >= -4 && s >= -4;
    if (!(t1 || t2) || Math.abs(s) > 8) continue;
    at.set(q + ',' + r, cells.length);
    cells.push({ q, r, s, x: r * 1.5, y: Math.sqrt(3) * (q + r / 2) });
  }
  const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
  const nb = cells.map(c => DIRS.map(([dq, dr]) => { const j = at.get((c.q + dq) + ',' + (c.r + dr)); return j == null ? -1 : j; }));
  // 六個角的三角形,依順時針排;第 k 個的對面是 (k + 3) % 6
  const TRI = [['s', -1], ['q', 1], ['r', -1], ['s', 1], ['q', -1], ['r', 1]];
  const tri = TRI.map(([ax, sg]) => cells.map((c, i) => (sg * c[ax] >= 5 ? i : -1)).filter(i => i >= 0));
  return { cells, nb, TRI, tri, N: cells.length };
})();
const CHK_HOMES = { 2: [2, 5], 3: [1, 3, 5], 4: [1, 2, 4, 5] };
const chkGoal = k => (k + 3) % 6;
const chkProg = (k, i) => -CHK.TRI[k][1] * CHK.cells[i][CHK.TRI[k][0]]; // 離自己家越遠(越靠近終點)越大:-8 ~ 8
function chkReach(occ, from) { // 從 from 出發能到的所有洞,以及走法(連續跳的每一站)
  const out = new Map();
  CHK.nb[from].forEach(j => { if (j >= 0 && occ[j] < 0) out.set(j, [from, j]); });
  const seen = new Set([from]), q = [[from, [from]]];
  while (q.length) {
    const [i, path] = q.shift();
    for (let d = 0; d < 6; d++) {
      const m = CHK.nb[i][d];
      if (m < 0 || occ[m] < 0) continue;
      const j = CHK.nb[m][d];
      if (j < 0 || occ[j] >= 0 || seen.has(j)) continue;
      seen.add(j);
      const p = path.concat(j);
      if (!out.has(j)) out.set(j, p);
      q.push([j, p]);
    }
  }
  return out;
}
// 電腦(也用在時間到時幫人自動走一步):往終點前進最多、優先移動最後面的彈珠、盡量走中線
function chkBestMove(occ, s, k, noise) {
  const goal = new Set(CHK.tri[chkGoal(k)]);
  const ax = CHK.TRI[k][0], others = ['q', 'r', 's'].filter(a => a !== ax);
  const lat = i => Math.abs(CHK.cells[i][others[0]] - CHK.cells[i][others[1]]);
  const mine = [];
  occ.forEach((o, i) => { if (o === s) mine.push(i); });
  const back = Math.min(...mine.map(i => chkProg(k, i)));
  let best = null;
  for (const f of mine) {
    chkReach(occ, f).forEach((path, t) => {
      const gain = chkProg(k, t) - chkProg(k, f);
      let sc = gain * 10 - (lat(t) - lat(f)) * 1.2;
      if (gain > 0 && chkProg(k, f) === back) sc += 4; // 落後的先走,別留尾巴
      if (goal.has(t) && !goal.has(f)) sc += 6;
      if (goal.has(f) && !goal.has(t)) sc -= 30;
      if (gain < 0) sc -= 8;
      sc += (Math.random() - 0.5) * noise;
      if (!best || sc > best.sc) best = { sc, f, t, path };
    });
  }
  return best;
}

function hCheckers(H) {
  const n = Math.min(4, H.players.length), P = shuffle(H.players.slice()).slice(0, n);
  const homes = {};
  P.forEach((s, i) => { homes[s] = CHK_HOMES[n][i]; });
  const occ = new Array(CHK.N).fill(-1);
  P.forEach(s => CHK.tri[homes[s]].forEach(i => { occ[i] = s; }));
  let turnI = 0, turns = 0, last = null, over = false, tok = 0, moveId = 0;
  const MAX = 70 * n, TURN_MS = 40000;
  const inGoal = s => CHK.tri[chkGoal(homes[s])].filter(i => occ[i] === s).length;
  const pct = s => { let t = 0; occ.forEach((o, i) => { if (o === s) t += (chkProg(homes[s], i) + 8) / 16; }); return Math.round(t * 10); };
  const bc = extra => H.bc({ t: 'g', e: 'st', occ, order: P, homes, turn: P[turnI], last, turns, max: MAX, goal: Object.fromEntries(P.map(s => [s, inGoal(s)])), left: TURN_MS, ...(extra || {}) });
  function arm() {
    const my = ++tok, s = P[turnI];
    H.s.after(TURN_MS, () => { if (my === tok && !over) { const b = chkBestMove(occ, s, homes[s], 2); if (b) apply(s, b.f, b.t, b.path, true); } });
  }
  function end(winner, reason) {
    over = true; tok++;
    P.forEach(s => { H.scores[s] = s === winner ? 100 : Math.min(99, pct(s)); });
    bc({ done: 1, winner, reason });
    H.bc({ t: 'score', scores: H.scores });
    H.s.after(3600, H.finish);
  }
  function next() {
    for (let k = 0; k < P.length; k++) {
      turnI = (turnI + 1) % P.length;
      if (H.online(P[turnI])) { bc(); return arm(); }
    }
    end(null, '大家都離開了');
  }
  function apply(s, f, t, path, auto) {
    occ[f] = -1; occ[t] = s;
    turns++;
    last = { s, path, id: ++moveId, auto: !!auto };
    if (inGoal(s) === 10) return end(s, '10 顆彈珠全部到達終點!');
    if (turns >= MAX) {
      const best = P.slice().sort((a, b) => inGoal(b) - inGoal(a) || pct(b) - pct(a))[0];
      return end(best, '下太久了!比誰最接近終點');
    }
    next();
  }
  return {
    start() { bc({ intro: 1 }); H.s.after(1800, () => { bc(); arm(); }); },
    input(slot, m) {
      if (over || m.e !== 'move' || slot !== P[turnI]) return;
      const f = +m.from, t = +m.to;
      if (!(f >= 0 && f < CHK.N) || occ[f] !== slot) return;
      const path = chkReach(occ, f).get(t);
      if (!path) return;
      tok++;
      apply(slot, f, t, path);
    },
    presence() {
      if (over) return;
      if (P.filter(H.online).length < 2) return end(P.find(H.online), '其他人都離開了');
      if (!H.online(P[turnI])) { tok++; next(); }
    },
  };
}

/* ---------- 跳棋的 3D 畫面:Blender 做的六角星木頭棋盤(assets/checkers.glb)+ 玻璃彈珠,three.js 即時畫 ----------
   洞的位置:three.js 的 (x, 0, -y)(跟 Blender 匯出的棋盤一致);遊戲邏輯(選棋、走棋、連跳動畫)還是用原本的 SVG 那套,
   3D 這邊每一幀把 SVG 裡的狀態(彈珠的位置、選到哪顆、可以走的洞)畫成 3D */
function chk3D(LD, host, RoomEnv, getState) {
  const { THREE, gltf } = LD;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  const cvs = renderer.domElement;
  cvs.className = 'k3d';
  host.appendChild(cvs);
  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnv(), 0.04).texture; // 玻璃彈珠的反光
  scene.environmentIntensity = 0.55;
  scene.add(new THREE.HemisphereLight('#fff3e0', '#3a2414', 0.4));
  const sun = new THREE.DirectionalLight('#fff0d4', 2.3);
  sun.position.set(-8, 22, 12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 5, far: 60 });
  scene.add(sun);
  const fill = new THREE.DirectionalLight('#dfe8ff', 0.5);
  fill.position.set(10, 8, -10);
  scene.add(fill);
  // 木頭桌面
  const tcv = document.createElement('canvas');
  tcv.width = tcv.height = 512;
  { const g = tcv.getContext('2d'), rnd = busRng(91); g.fillStyle = '#6b4226'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 110; i++) { const x = rnd() * 512; g.strokeStyle = `rgba(${rnd() < 0.5 ? '40,20,8' : '150,95,55'},${0.08 + rnd() * 0.12})`; g.lineWidth = 1 + rnd() * 4; g.beginPath(); g.moveTo(x, 0); for (let y = 0; y <= 512; y += 64) g.lineTo(x + Math.sin(y / 90 + i) * 6, y); g.stroke(); } }
  const ttex = new THREE.CanvasTexture(tcv);
  ttex.colorSpace = THREE.SRGBColorSpace; ttex.wrapS = ttex.wrapT = THREE.RepeatWrapping; ttex.repeat.set(4, 4);
  const table = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ map: ttex, roughness: 0.75 }));
  table.rotation.x = -Math.PI / 2; table.position.y = -0.72; table.receiveShadow = true;
  scene.add(table);
  // 棋盤(Blender)
  gltf.scene.updateMatrixWorld(true);
  const board = new THREE.Group();
  glbMergeByMat(THREE, gltf.scene.getObjectByName('Board')).forEach(({ mat, geo }) => {
    const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.castShadow = mat.name === 'BoardFrame' || mat.name === 'HoleRing'; board.add(m);
  });
  scene.add(board);
  const pos = i => new THREE.Vector3(CHK.cells[i].x, 0, -CHK.cells[i].y);
  // 家的三角形、對面終點的三角形:在洞底下鋪一圈玩家顏色
  const discGeo = new THREE.CircleGeometry(0.56, 24).rotateX(-Math.PI / 2);
  let triKey = '', triGroup = new THREE.Group();
  scene.add(triGroup);
  function paintTris(st) {
    const key = st ? JSON.stringify([st.order, st.homes]) : '';
    if (key === triKey) return;
    triKey = key;
    triGroup.clear();
    if (!st) return;
    for (let k = 0; k < 6; k++) {
      const owner = st.order.find(p => st.homes[p] === k), target = st.order.find(p => chkGoal(st.homes[p]) === k), p = owner != null ? owner : target;
      if (p == null) continue;
      const mat = new THREE.MeshBasicMaterial({ color: pinfo(p).color, transparent: true, opacity: owner != null ? 0.62 : 0.34, depthWrite: false });
      CHK.tri[k].forEach(i => { const m = new THREE.Mesh(discGeo, mat); m.position.copy(pos(i)); m.position.y = 0.2; m.renderOrder = 1; triGroup.add(m); });
    }
  }
  // 玻璃彈珠:每個玩家一種材質,一次畫完(InstancedMesh 不好跟著動畫,所以每顆一個 Mesh,最多 40 顆)
  const marbleGeo = new THREE.SphereGeometry(0.6, 32, 20);
  const mats = new Map();
  const marbleMat = col => { if (!mats.has(col)) mats.set(col, new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.08, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.04, emissive: col, emissiveIntensity: 0.18 })); return mats.get(col); };
  const marbles = [];
  const hlRing = new THREE.RingGeometry(0.55, 0.72, 32).rotateX(-Math.PI / 2);
  const mk = (geo, color, op) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false })); m.renderOrder = 3; m.visible = false; scene.add(m); return m; };
  const selRing = mk(hlRing, '#ffd23f', 0.95), destPool = [], lastPool = [];
  const dotGeo = new THREE.CircleGeometry(0.34, 24).rotateX(-Math.PI / 2);

  let w = 0, h = 0, raf = 0;
  const camera = new THREE.PerspectiveCamera(24, 1, 1, 200);
  const fitCam = () => { // 斜斜看下去,整個六角形剛好塞進畫面
    const TILT = 0.5, v = new THREE.Vector3(), corners = [];
    const portrait = camera.aspect < 1.05; // 直的螢幕:鏡頭轉 90 度,六角形的長邊對著螢幕的高度,棋盤才放得大
    const bx = portrait ? 1 : 0, bz = portrait ? 0 : 1; // 鏡頭在棋盤的哪一側
    const put = (tz, d) => { camera.position.set(bx * (tz + Math.sin(TILT) * d), Math.cos(TILT) * d, bz * (tz + Math.sin(TILT) * d)); camera.lookAt(bx * tz, 0, bz * tz); camera.updateMatrixWorld(); };
    for (let k = 0; k < 6; k++) for (const y of [-0.7, 0.4]) corners.push(new THREE.Vector3(Math.cos(Math.PI / 3 * k) * 14.5, y, -Math.sin(Math.PI / 3 * k) * 14.5));
    let tz = 0, d = 40;
    for (let pass = 0; pass < 6; pass++) {
      let lo = 8, hi = 200;
      for (let k = 0; k < 28; k++) {
        d = (lo + hi) / 2;
        put(tz, d);
        if (corners.every(c => { v.copy(c).project(camera); return Math.abs(v.x) <= 0.99 && Math.abs(v.y) <= 0.985; })) hi = d; else lo = d;
      }
      d = hi;
      put(tz, d);
      let y0 = 9, y1 = -9;
      corners.forEach(c => { v.copy(c).project(camera); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); });
      tz -= (y0 + y1) / 2 * 14; // 上下留白平均一點
    }
  };
  const fit = () => {
    const r = host.getBoundingClientRect(), k = r.width / (host.offsetWidth || r.width) || 1;
    const nw = Math.round(r.width / k), nh = Math.round(r.height / k);
    if (!nw || (nw === w && nh === h)) return;
    w = nw; h = nh;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    fitCam();
  };
  const poolAt = (arr, i, geo, color, op) => arr[i] || (arr[i] = mk(geo, color, op));
  function frame(now) {
    if (!cvs.isConnected) { renderer.dispose(); renderer.forceContextLoss(); return; }
    fit();
    const S = getState();
    paintTris(S.st);
    // 彈珠:跟著 SVG 裡彈珠的位置(動畫中也會動)
    let n = 0;
    S.balls.forEach(b => {
      let m = marbles[n];
      if (!m) { m = marbles[n] = new THREE.Mesh(marbleGeo, marbleMat(b.color)); m.castShadow = true; scene.add(m); }
      m.material = marbleMat(b.color);
      m.visible = true;
      const lift = b.sel ? 0.5 + Math.sin(now / 160) * 0.06 : Math.max(0, (b.scale - 1) * 6);
      m.position.set(b.x, 0.6 + 0.12 + lift + 0.06, -b.y);
      n++;
    });
    for (let i = n; i < marbles.length; i++) marbles[i].visible = false;
    selRing.visible = S.sel != null;
    if (S.sel != null) { selRing.position.set(CHK.cells[S.sel].x, 0.24, -CHK.cells[S.sel].y); }
    const pulse = 0.55 + Math.abs(Math.sin(now / 280)) * 0.45;
    S.dests.forEach(([i, jump], k) => { const m = poolAt(destPool, k, dotGeo, '#2fe08a', 1); m.material.color.set(jump ? '#ffd23f' : '#2fe08a'); m.material.opacity = pulse; m.position.set(CHK.cells[i].x, 0.26, -CHK.cells[i].y); m.visible = true; });
    for (let i = S.dests.length; i < destPool.length; i++) destPool[i].visible = false;
    S.lastPath.forEach((i, k) => { const m = poolAt(lastPool, k, hlRing, '#ffffff', 0.55); m.material.color.set(S.lastColor); m.position.set(CHK.cells[i].x, 0.22, -CHK.cells[i].y); m.scale.setScalar(k === 0 || k === S.lastPath.length - 1 ? 1 : 0.6); m.visible = true; });
    for (let i = S.lastPath.length; i < lastPool.length; i++) lastPool[i].visible = false;
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.7), hit = new THREE.Vector3();
  return {
    pick(cx, cy) { // 點的位置是哪個洞(-1 = 沒點到)
      const r = cvs.getBoundingClientRect();
      camera.updateMatrixWorld();
      ray.setFromCamera(new THREE.Vector2((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), camera);
      if (!ray.ray.intersectPlane(plane, hit)) return -1;
      let best = -1, bd = 1.0;
      CHK.cells.forEach((c, i) => { const d = Math.hypot(c.x - hit.x, -c.y - hit.z); if (d < bd) { bd = d; best = i; } });
      return best;
    },
  };
}

function vCheckers(V) {
  const me = V.me;
  let st = null, sel = -1, dests = new Map(), animating = false, over = false, lastId = 0, timerT = null;
  const chipsEl = $('.chips', V.root);
  chipsEl.className = 'cstatus';
  chipsEl.innerHTML = '<span class="cs">擺好彈珠…</span>';
  V.renderChips = () => {};
  V.root.classList.add('chkui');

  const xs = CHK.cells.map(c => c.x), ys = CHK.cells.map(c => c.y);
  const minX = Math.min(...xs) - 1.8, maxX = Math.max(...xs) + 1.8, minY = Math.min(...ys) - 1.5, maxY = Math.max(...ys) + 1.5;
  const SQ3 = Math.sqrt(3);
  // 棋盤外框:六角形,頂點對準六個角
  const hexPts = [0, 1, 2, 3, 4, 5].map(k => { const a = Math.PI / 3 * k; return [Math.cos(a) * 13.7, Math.sin(a) * 13.7]; });
  const edges = [];
  CHK.nb.forEach((ns, i) => ns.forEach(j => { if (j > i) edges.push(`M${CHK.cells[i].x.toFixed(2)} ${CHK.cells[i].y.toFixed(2)}L${CHK.cells[j].x.toFixed(2)} ${CHK.cells[j].y.toFixed(2)}`); }));
  const triPoly = k => { // 三角形的三個角(在三角形裡只有 2 個鄰居的洞),往外撐一點
    const set = new Set(CHK.tri[k]);
    const corners = CHK.tri[k].filter(i => CHK.nb[i].filter(j => set.has(j)).length === 2);
    const cx = corners.reduce((a, i) => a + CHK.cells[i].x, 0) / 3, cy = corners.reduce((a, i) => a + CHK.cells[i].y, 0) / 3;
    return corners.map(i => `${(cx + (CHK.cells[i].x - cx) * 1.5).toFixed(2)},${(cy + (CHK.cells[i].y - cy) * 1.5).toFixed(2)}`).join(' ');
  };

  V.stage('<div class="chseats"></div>');
  V.pad.innerHTML = `
    <div class="chwrap">
      <svg class="chsvg" viewBox="${minX.toFixed(2)} ${minY.toFixed(2)} ${(maxX - minX).toFixed(2)} ${(maxY - minY).toFixed(2)}">
        <defs>
          <radialGradient id="chWood" cx="50%" cy="42%" r="65%"><stop offset="0" stop-color="#d9a56a"/><stop offset=".6" stop-color="#b9783f"/><stop offset="1" stop-color="#7a4a22"/></radialGradient>
          <filter id="chGrain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.035 0.6" numOctaves="2" seed="7"/><feColorMatrix values="0 0 0 0 .35  0 0 0 0 .2  0 0 0 0 .08  0 0 0 .55 0"/><feComposite in2="SourceGraphic" operator="in"/></filter>
          <radialGradient id="chGlass" cx="36%" cy="30%" r="72%"><stop offset="0" stop-color="#fff" stop-opacity=".6"/><stop offset=".32" stop-color="#fff" stop-opacity=".06"/><stop offset=".78" stop-color="#000" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity=".55"/></radialGradient>
          <radialGradient id="chHole" cx="50%" cy="40%" r="60%"><stop offset="0" stop-color="#2b1606"/><stop offset=".75" stop-color="#4a2a10"/><stop offset="1" stop-color="#8a5a2c"/></radialGradient>
          <filter id="chShadow" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx=".12" dy=".22" stdDeviation=".14" flood-color="#000" flood-opacity=".55"/></filter>
          <filter id="chLift" x="-60%" y="-60%" width="220%" height="220%"><feDropShadow dx=".35" dy=".7" stdDeviation=".3" flood-color="#000" flood-opacity=".45"/></filter>
        </defs>
        <polygon class="chrim" points="${hexPts.map(p => p.join(',')).join(' ')}"/>
        <polygon class="chbase" points="${hexPts.map(p => p.join(',')).join(' ')}"/>
        <polygon class="chgrain" points="${hexPts.map(p => p.join(',')).join(' ')}" filter="url(#chGrain)"/>
        <g class="chtris">${[0, 1, 2, 3, 4, 5].map(k => `<polygon data-k="${k}" points="${triPoly(k)}"/>`).join('')}</g>
        <path class="chlines" d="${edges.join('')}"/>
        <g class="chholes">${CHK.cells.map((c, i) => `<circle data-i="${i}" cx="${c.x.toFixed(2)}" cy="${c.y.toFixed(2)}" r=".46"/>`).join('')}</g>
        <path class="chtrail" d=""/>
        <g class="chdests"></g>
        <g class="chballs"></g>
      </svg>
      <div class="cover"></div>
    </div>
    <div class="chinfo"><div class="chturn"></div><div class="chtip">點自己的彈珠,再點亮起來的洞</div></div>`;
  const svg = $('.chsvg', V.pad), ballsG = $('.chballs', svg), destsG = $('.chdests', svg), trail = $('.chtrail', svg), cover = $('.cover', V.pad);
  const turnEl = $('.chturn', V.pad), tipEl = $('.chtip', V.pad);
  const balls = new Map(); // 洞的編號 → 彈珠元素
  let g3 = null; // 3D 棋盤(載入失敗就用 SVG 的)
  const wrapEl = $('.chwrap', V.pad);
  Promise.all([glbLoad('assets/checkers.glb'), import('three/addons/environments/RoomEnvironment.js')]).then(([L, env]) => {
    if (!svg.isConnected) return;
    g3 = chk3D(L, wrapEl, env.RoomEnvironment, () => {
      const out = [];
      balls.forEach((b, i) => {
        const m = /translate\(([-\d.]+) ([-\d.]+)\)(?: scale\(([\d.]+)\))?/.exec(b.getAttribute('transform') || '');
        if (m) out.push({ x: +m[1], y: +m[2], scale: m[3] ? +m[3] : 1, color: pinfo(+b.dataset.s).color, sel: b.classList.contains('sel') });
      });
      return {
        st, balls: out, sel: sel >= 0 ? sel : null,
        dests: sel >= 0 ? [...dests].map(([t, path]) => [t, path.length > 2 || chkJump(path)]) : [],
        lastPath: st && st.last && st.last.path && !animating ? st.last.path : [], lastColor: st && st.last ? pinfo(st.last.s).color : '#fff',
      };
    });
    V.root.classList.add('chk3');
  }).catch(e => console.warn('跳棋 3D 載入失敗,改用平面棋盤', e));

  // 直的拿手機時提醒轉成橫的(也可以直接玩)
  const rot = el('div', 'brot', `<div class="bphone">📱</div><b>把手機轉成橫的,棋盤更大!</b><small>如果轉不過來,請先關掉手機的「螢幕方向鎖定」</small>
    <div class="brbtns"><button class="btn green sm bfull">全螢幕橫向</button><button class="btn white sm bskip">直的也能玩</button></div>`);
  if (store.get('chkPortrait', false)) rot.classList.add('hide');
  V.root.appendChild(rot);
  $('.bskip', rot).addEventListener('pointerdown', e => { e.stopPropagation(); rot.classList.add('hide'); store.set('chkPortrait', true); });
  $('.bfull', rot).addEventListener('pointerdown', async e => {
    e.stopPropagation();
    try { await document.documentElement.requestFullscreen(); await screen.orientation.lock('landscape'); } catch (err) { toast('這支手機不支援自動轉向,請直接把手機轉橫'); }
    rot.classList.add('hide');
  });

  const who = s => (s === me ? '你' : esc(pinfo(s).name));
  const myTurn = () => st && !over && !animating && st.turn === me;
  const ballEl = (s, i) => {
    const c = CHK.cells[i];
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.setAttribute('class', 'chball');
    g.dataset.s = s;
    g.innerHTML = `<circle class="b0" r=".7" style="fill:${pinfo(s).color}"/><circle class="b1" r=".7"/><ellipse class="b2" cx="-.22" cy="-.27" rx=".24" ry=".15"/>`;
    g.setAttribute('transform', `translate(${c.x.toFixed(3)} ${c.y.toFixed(3)})`);
    g.dataset.i = i;
    return g;
  };
  function rebuild() {
    ballsG.innerHTML = '';
    balls.clear();
    st.occ.forEach((s, i) => { if (s >= 0) { const b = ballEl(s, i); ballsG.appendChild(b); balls.set(i, b); } });
  }
  function paintTris() {
    $$('.chtris polygon', svg).forEach(p => {
      const k = +p.dataset.k;
      const owner = st.order.find(s => st.homes[s] === k), target = st.order.find(s => chkGoal(st.homes[s]) === k);
      const s = owner != null ? owner : target;
      p.style.fill = s != null ? pinfo(s).color : '#c99a63';
      p.style.opacity = owner != null ? 0.5 : target != null ? 0.32 : 0.18;
    });
  }
  function renderSeats() {
    $('.chseats', V.root).innerHTML = st.order.map(s => {
      const p = pinfo(s), g = st.goal[s] || 0;
      return `<div class="chseat${st.turn === s && !over ? ' now' : ''}${s === me ? ' me' : ''}${p.online ? '' : ' off'}" style="--pc:${p.color}">
        <span class="chav">${p.emoji}</span><b>${who(s)}</b><i class="chdot"></i>
        <span class="chprog"><i style="width:${g * 10}%"></i></span><small>終點 ${g}/10</small></div>`;
    }).join('');
  }
  function renderStatus() {
    clearInterval(timerT);
    const s = st.turn, upd = () => {
      const left = Math.max(0, Math.ceil((st.deadline - Date.now()) / 1000));
      let msg;
      if (over) msg = '這局結束了';
      else if (myTurn()) msg = sel >= 0 ? '點亮起來的洞移動過去(可以連跳!)' : `輪到你了!選一顆彈珠${left <= 15 ? ` ⏰${left}` : ''}`;
      else msg = (st.order.includes(me) ? '' : '👀 觀戰 · ') + `${pinfo(s).emoji} ${who(s)} 思考中…${left <= 15 ? ` ⏰${left}` : ''}`;
      chipsEl.innerHTML = `<span class="cs${myTurn() ? ' on' : ''}">${msg}</span>`;
    };
    upd();
    if (!over) timerT = setInterval(() => { if (!svg.isConnected) return clearInterval(timerT); upd(); }, 1000);
    turnEl.innerHTML = over ? '' : `<span class="chav big" style="--pc:${pinfo(s).color}">${pinfo(s).emoji}</span><b>${s === me ? '輪到你!' : who(s) + ' 的回合'}</b><small>第 ${Math.floor(st.turns / st.order.length) + 1} 輪</small>`;
    V.root.classList.toggle('myturn', myTurn());
  }
  function showDests() {
    destsG.innerHTML = '';
    $$('.chball', ballsG).forEach(b => b.classList.toggle('sel', +b.dataset.i === sel));
    $$('.chball', ballsG).forEach(b => b.classList.toggle('can', myTurn() && sel < 0 && +b.dataset.s === me && chkReach(st.occ, +b.dataset.i).size > 0));
    if (sel < 0) return;
    dests.forEach((path, t) => {
      const c = CHK.cells[t];
      destsG.insertAdjacentHTML('beforeend', `<g class="chdest${path.length > 2 || chkJump(path) ? ' jump' : ''}" data-i="${t}" transform="translate(${c.x.toFixed(3)} ${c.y.toFixed(3)})"><circle r=".62"/><circle class="in" r=".28"/></g>`);
    });
  }
  const chkJump = path => path.length === 2 && !CHK.nb[path[0]].includes(path[1]);
  function drawTrail(path) {
    trail.setAttribute('d', path ? 'M' + path.map(i => `${CHK.cells[i].x.toFixed(2)} ${CHK.cells[i].y.toFixed(2)}`).join('L') : '');
    trail.style.stroke = path ? pinfo(st.last.s).color : '';
  }
  let finishAnim = null; // 正在跑的動畫:新的一步來了就直接跳到結尾
  function animate(path, done) {
    if (finishAnim) finishAnim();
    const b = balls.get(path[0]);
    if (!b) return done();
    animating = true;
    balls.delete(path[0]);
    b.classList.add('lift');
    ballsG.appendChild(b);
    let k = 1, ended = false;
    const end = () => {
      if (ended) return;
      ended = true; finishAnim = null; clearTimeout(safety);
      const t = path[path.length - 1], c = CHK.cells[t];
      b.setAttribute('transform', `translate(${c.x.toFixed(3)} ${c.y.toFixed(3)})`);
      b.classList.remove('lift'); balls.set(t, b); b.dataset.i = t; animating = false;
      done();
    };
    finishAnim = end;
    // 手機螢幕變暗或切到別的 App 時 requestAnimationFrame 會暫停,用計時器保證動畫一定會結束
    const total = path.slice(1).reduce((t, j, n) => t + (chkJumpStep(path[n], j) ? 260 : 180), 0);
    const safety = setTimeout(end, total + 400);
    const hop = () => {
      if (ended) return;
      if (k >= path.length) return end();
      const a = CHK.cells[path[k - 1]], z = CHK.cells[path[k]], t0 = performance.now(), dur = chkJumpStep(path[k - 1], path[k]) ? 260 : 180;
      const fr = now => {
        if (ended || !svg.isConnected) return;
        const u = Math.min(1, (now - t0) / dur), e = u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2;
        const lift = Math.sin(u * Math.PI) * (dur > 200 ? 0.22 : 0.08);
        b.setAttribute('transform', `translate(${(a.x + (z.x - a.x) * e).toFixed(3)} ${(a.y + (z.y - a.y) * e).toFixed(3)}) scale(${(1 + lift).toFixed(3)})`);
        if (u < 1) requestAnimationFrame(fr);
        else { beep(dur > 200 ? 520 + k * 60 : 440, 0.05, 'triangle', 0.12); k++; hop(); }
      };
      requestAnimationFrame(fr);
    };
    hop();
  }
  const chkJumpStep = (a, b) => !CHK.nb[a].includes(b);

  V.onTap = e => {
    if (!myTurn()) return;
    const pk = g3 ? g3.pick(e.clientX, e.clientY) : -2;
    const d = g3 ? (pk >= 0 && sel >= 0 && dests.has(pk) ? { dataset: { i: pk } } : null) : e.target.closest('.chdest');
    if (d) {
      const t = +d.dataset.i;
      V.send({ e: 'move', from: sel, to: t });
      sel = -1; dests = new Map(); destsG.innerHTML = '';
      SFX.tap();
      return;
    }
    const b = g3 ? null : e.target.closest('.chball, .chholes circle');
    const i = g3 ? pk : b ? +b.dataset.i : -1;
    if (i >= 0 && st.occ[i] === me) {
      sel = sel === i ? -1 : i;
      dests = sel >= 0 ? chkReach(st.occ, sel) : new Map();
      if (sel >= 0 && !dests.size) toast('這顆現在走不動喔');
      SFX.tap();
    } else { sel = -1; dests = new Map(); }
    showDests();
    renderStatus();
  };

  V.on = m => {
    if (m.e !== 'st') return;
    const prev = st;
    st = m;
    st.deadline = Date.now() + (m.left || 0); // 用自己的時鐘倒數,不受各手機時間不同影響
    if (m.intro) {
      paintTris(); rebuild(); renderSeats();
      const mine = m.order.includes(me);
      cover.innerHTML = `<div class="big">🔮</div><div>${mine ? '把你的彈珠全部移到<b>對面</b>的三角形!' : '觀戰中'}</div><div class="small">可以一次連續跳過好幾顆彈珠</div>`;
      cover.classList.add('on');
      SFX.go();
      setTimeout(() => cover.classList.remove('on'), 2200);
      renderStatus();
      return;
    }
    if (!prev || !balls.size) { paintTris(); rebuild(); }
    sel = -1; dests = new Map(); destsG.innerHTML = '';
    const fin = () => {
      if (!st) return;
      if (balls.size !== st.occ.filter(o => o >= 0).length || [...balls].some(([i, b]) => st.occ[i] !== +b.dataset.s)) rebuild();
      drawTrail(st.last && st.last.path);
      renderSeats(); showDests(); renderStatus();
      if (st.turn === me && !over && (!prev || prev.turn !== me)) buzzTurn(); else if (st.turn !== me && !over && prev && prev.turn !== st.turn && st.order.includes(me)) buzzOther();
    };
    if (m.last && m.last.id !== lastId) {
      lastId = m.last.id;
      if (m.last.auto && m.last.s === me) toast('時間到,幫你自動走了一步');
      drawTrail(null);
      animate(m.last.path, fin);
    } else fin();
    renderSeats();
    if (m.done) {
      over = true;
      setTimeout(() => {
        const w = m.winner;
        cover.innerHTML = `<div class="big">${w === me ? '🏆' : '🔮'}</div>
          <div class="vsrow">${w != null ? `<span class="vsp">${pinfo(w).emoji}<b>${who(w)} 獲勝!</b></span>` : ''}</div><div class="small">${esc(m.reason)}</div>`;
        cover.classList.add('on');
        if (w === me) SFX.win(); else SFX.bad();
      }, 1200);
    }
  };
}

/* =========================================================
   填色大作戰 🌊(Flood-It 競速):大家拿到一模一樣的棋盤,
   每一步選一個顏色,把左上角的區域塗成那個顏色、吞掉相連的同色格子;
   在步數限制內把整個棋盤變成同一色,最快完成的人得分最多。3 局,棋盤一局比一局大
   ========================================================= */
const FLOOD = { SIZES: [14, 18, 22], PTS: [3, 2, 1, 1] };
const floodTime = n => 60 + n * 4; // 每局秒數:棋盤越大給越久(14×14 116 秒、22×22 148 秒)
const FLOOD_COLORS = ['#dc4820', '#f0f41c', '#7c9c1c', '#44b0e0', '#605ca8', '#ec70a0'];
const FLOOD_NAMES = ['紅', '黃', '綠', '藍', '紫', '粉'];
// 純黑底、一格一格平面方塊(格子之間只有細細一條縫);剛吞進來的格子會閃白光再縮回來
function floodPaint(ctx, g, n, W, anim, now) {
  const cs = W / n, gap = Math.max(0.6, cs * 0.045);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, W);
  let busy = false;
  for (let i = 0; i < n * n; i++) {
    const x = (i % n) * cs, y = ((i / n) | 0) * cs;
    let sc = 1, flash = 0;
    const t0 = anim && anim.get(i);
    if (t0 != null) {
      const u = (now - t0) / 260;
      if (u < 0) busy = true;
      else if (u < 1) { busy = true; sc = 0.6 + 0.4 * (1 - (1 - u) ** 3); flash = 1 - u; }
      else anim.delete(i);
    }
    const w = (cs - gap) * sc, ox = x + (cs - w) / 2, oy = y + (cs - w) / 2;
    ctx.fillStyle = FLOOD_COLORS[g[i]];
    ctx.fillRect(ox, oy, w, w);
    if (flash) { ctx.fillStyle = `rgba(255,255,255,${flash * 0.55})`; ctx.fillRect(ox, oy, w, w); }
  }
  return busy;
}
function floodRegion(g, n) { // 跟左上角相連、同顏色的格子
  const c0 = g[0], seen = new Uint8Array(n * n), q = [0];
  seen[0] = 1;
  for (let k = 0; k < q.length; k++) {
    const i = q[k], x = i % n, y = (i / n) | 0;
    for (const j of [x > 0 ? i - 1 : -1, x < n - 1 ? i + 1 : -1, y > 0 ? i - n : -1, y < n - 1 ? i + n : -1]) {
      if (j >= 0 && !seen[j] && g[j] === c0) { seen[j] = 1; q.push(j); }
    }
  }
  return q;
}
function floodApply(g, n, c) { // 回傳這一步新吞進來的格子(依距離排好,畫漣漪動畫用)
  const before = new Set(floodRegion(g, n));
  before.forEach(i => { g[i] = c; });
  return floodRegion(g, n).filter(i => !before.has(i));
}
const floodDone = (g, n) => floodRegion(g, n).length === n * n;
function floodGreedy(g0, n) { // 貪心解:每步選吞最多格的顏色(也是電腦的走法、步數限制的基準)
  const g = g0.slice(), seq = [];
  while (!floodDone(g, n) && seq.length < 200) {
    let best = -1, bc = 0;
    for (let c = 0; c < FLOOD_COLORS.length; c++) {
      if (c === g[0]) continue;
      const t = g.slice();
      floodApply(t, n, c);
      const sz = floodRegion(t, n).length;
      if (sz > best) { best = sz; bc = c; }
    }
    floodApply(g, n, bc);
    seq.push(bc);
  }
  return seq;
}

function hFlood(H) {
  let round = 0, phase = 'idle', n = 10, grid = null, limit = 0, t0 = 0, tok = 0;
  const tot = {}, ps = {};
  H.players.forEach(s => { tot[s] = 0; });
  function startRound() {
    round++;
    n = FLOOD.SIZES[round - 1];
    grid = Array.from({ length: n * n }, () => rand(0, FLOOD_COLORS.length - 1));
    limit = floodGreedy(grid, n).length + 1;
    H.players.forEach(s => { ps[s] = { g: grid.slice(), steps: 0, done: 0, fail: false, ms: 0 }; });
    phase = 'cd';
    H.bc({ t: 'g', e: 'prep', rd: round, R: FLOOD.SIZES.length, n });
    H.countdown(() => {
      phase = 'play';
      t0 = Date.now();
      H.bc({ t: 'g', e: 'round', rd: round, R: FLOOD.SIZES.length, n, grid: grid.join(''), limit, T: floodTime(n), order: H.players });
      const my = ++tok;
      H.s.after(floodTime(n) * 1000, () => { if (my === tok && phase === 'play') endRound(); });
    });
  }
  const finishers = () => H.players.filter(s => ps[s].done).sort((a, b) => ps[a].done - ps[b].done);
  function endRound() {
    phase = 'rend'; tok++;
    const fin = finishers(), pts = {};
    fin.forEach((s, k) => { pts[s] = FLOOD.PTS[k] || 1; tot[s] += pts[s]; });
    H.players.forEach(s => { H.scores[s] = tot[s]; });
    H.bc({ t: 'score', scores: H.scores });
    H.bc({ t: 'g', e: 'rend', rd: round, fin, pts, tot, ms: Object.fromEntries(fin.map(s => [s, ps[s].ms])), steps: Object.fromEntries(H.players.map(s => [s, ps[s].steps])), last: round >= FLOOD.SIZES.length });
    H.s.after(4200, () => (round >= FLOOD.SIZES.length ? H.finish() : startRound()));
  }
  const allDone = () => H.active().every(s => ps[s].done || ps[s].fail);
  return {
    start() { startRound(); },
    input(slot, m) {
      const p = ps[slot];
      if (phase !== 'play' || !p || p.done || p.fail || m.e !== 'mv') return;
      const c = +m.c;
      if (!(c >= 0 && c < FLOOD_COLORS.length) || c === p.g[0] || +m.i !== p.steps) return;
      floodApply(p.g, n, c);
      p.steps++;
      const pct = Math.round(floodRegion(p.g, n).length / (n * n) * 100);
      if (pct === 100) { p.done = Date.now(); p.ms = p.done - t0; }
      else if (p.steps >= limit) p.fail = true;
      H.bc({ t: 'g', e: 'mv', s: slot, c, i: p.steps, pct, done: p.done ? finishers().indexOf(slot) + 1 : 0, ms: p.ms, fail: p.fail });
      if (allDone()) H.s.after(900, () => { if (phase === 'play') endRound(); });
    },
    presence() { if (phase === 'play' && allDone()) endRound(); },
  };
}

function vFlood(V) {
  const me = V.me;
  let n = 10, g = null, base = null, limit = 0, steps = 0, live = false, myRank = 0, failed = false, endAt = 0, others = {}, timerT = null;
  const anim = new Map(); // 格子 → 開始放大的時間(漣漪)
  V.stage('<div class="fseats"></div>');
  V.pad.innerHTML = `
    <div class="fwrap">
      <div class="fhead"><span class="fstep">步數 <b>0</b> / <i>-</i></span><span class="ftime">⏱ --</span></div>
      <div class="fboard"><canvas class="fcv"></canvas><div class="cover"></div></div>
      <div class="fpal">${FLOOD_COLORS.map((c, k) => `<button class="fc" data-c="${k}" style="--fc:${c}" aria-label="${FLOOD_NAMES[k]}"></button>`).join('')}</div>
    </div>`;
  const board = $('.fboard', V.pad), cv = $('.fcv', board), ctx = cv.getContext('2d'), cover = $('.cover', board);
  const stepEl = $('.fstep', V.pad), timeEl = $('.ftime', V.pad), palEl = $('.fpal', V.pad);
  const fit = () => {
    if (!board.isConnected) { ro.disconnect(); return; }
    const w = $('.fwrap', V.pad), avail = w.clientHeight - $('.fhead', w).offsetHeight - palEl.offsetHeight - 16;
    const s = Math.max(160, Math.floor(Math.min(w.clientWidth, avail)));
    board.style.width = board.style.height = s + 'px';
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = cv.height = Math.round((cv.clientWidth || s) * dpr);
    draw();
  };
  const ro = new ResizeObserver(fit);
  ro.observe(V.pad);

  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (!g) { ctx.fillStyle = '#1a1930'; ctx.fillRect(0, 0, cv.width, cv.width); return; }
    if (floodPaint(ctx, g, n, cv.width, anim, performance.now())) requestAnimationFrame(draw);
  }
  function drawMini(s) {
    const o = others[s], c = $(`.fseat[data-s="${s}"] canvas`, V.root);
    if (!o || !c) return;
    floodPaint(c.getContext('2d'), o.g, n, c.width, null, 0);
  }
  function renderSeats(order) {
    $('.fseats', V.root).innerHTML = order.map(s => {
      const p = pinfo(s), o = others[s] || {};
      const tag = o.done ? `<em class="fwin">${['🥇', '🥈', '🥉', '🎀'][o.done - 1]}</em>` : o.fail ? '<em class="ffail">💥</em>' : '';
      return `<div class="fseat${s === me ? ' me' : ''}${p.online ? '' : ' off'}" data-s="${s}" style="--pc:${p.color}">
        <canvas width="144" height="144"></canvas>${tag}
        <span class="fnm">${p.emoji}<b>${s === me ? '你' : esc(p.name)}</b></span>
        <span class="fpg"><i style="width:${o.pct || 0}%"></i></span><small>${o.steps || 0} 步 · ${o.pct || 0}%</small></div>`;
    }).join('');
    order.forEach(drawMini);
  }
  function updSeat(s) {
    const seat = $(`.fseat[data-s="${s}"]`, V.root), o = others[s];
    if (!seat || !o) return;
    $('.fpg i', seat).style.width = o.pct + '%';
    $('small', seat).textContent = `${o.steps} 步 · ${o.pct}%`;
    const old = $('em', seat);
    if (old) old.remove();
    if (o.done) seat.insertAdjacentHTML('beforeend', `<em class="fwin">${['🥇', '🥈', '🥉', '🎀'][o.done - 1]}</em>`);
    else if (o.fail) seat.insertAdjacentHTML('beforeend', '<em class="ffail">💥</em>');
    drawMini(s);
  }
  function updHead() {
    $('b', stepEl).textContent = steps;
    $('i', stepEl).textContent = limit || '-';
    stepEl.classList.toggle('warn', limit && limit - steps <= 2 && !myRank);
    palEl.classList.toggle('off', !live);
    $$('.fc', palEl).forEach(b => b.classList.toggle('cur', g && +b.dataset.c === g[0]));
  }
  function pickColor(c) {
    if (!live || !g || c === g[0]) return;
    const added = floodApply(g, n, c);
    const now = performance.now();
    added.forEach((i, k) => anim.set(i, now + Math.min(k, 60) * 12));
    steps++;
    V.send({ e: 'mv', c, i: steps - 1 });
    others[me] = { g: g.slice(), steps, pct: Math.round(floodRegion(g, n).length / (n * n) * 100), done: 0, fail: false };
    updSeat(me);
    beep(330 + c * 70 + Math.min(added.length, 20) * 12, 0.07, 'triangle', 0.1);
    if (floodDone(g, n)) { live = false; SFX.good(); buzz([40, 40, 80]); }
    else if (steps >= limit) { live = false; failed = true; cover.innerHTML = '<div class="big">💥</div><div>步數用完了!</div><div class="small">看看其他人吧</div>'; cover.classList.add('on'); SFX.bad(); }
    updHead();
    draw();
  }
  palEl.addEventListener('pointerdown', e => { const b = e.target.closest('.fc'); if (b) { e.preventDefault(); pickColor(+b.dataset.c); } });

  V.countdown = k => { // 倒數顯示在棋盤上,不要蓋掉上面的對手區
    cover.innerHTML = cdHTML(k);
    cover.classList.add('on');
    if (k > 0) SFX.tick(); else SFX.go();
  };
  V.on = m => {
    if (m.e === 'prep') {
      n = m.n; g = null; live = false; myRank = 0; failed = false; steps = 0; limit = 0;
      cover.innerHTML = `<div class="big">🌊</div><div>第 ${m.rd} / ${m.R} 局 · ${m.n}×${m.n}</div><div class="small">大家拿到一樣的棋盤,看誰最快填滿!</div>`;
      cover.classList.add('on');
      updHead(); draw();
    } else if (m.e === 'round') {
      n = m.n; base = [...m.grid].map(Number); g = base.slice(); limit = m.limit; steps = 0;
      live = m.order.includes(me);
      others = Object.fromEntries(m.order.map(s => [s, { g: base.slice(), steps: 0, pct: Math.round(floodRegion(base, n).length / (n * n) * 100), done: 0, fail: false }]));
      cover.classList.remove('on');
      anim.clear();
      const now = performance.now();
      for (let i = 0; i < n * n; i++) anim.set(i, now + ((i % n) + ((i / n) | 0)) * 22); // 開場:棋盤從左上角一格一格長出來
      endAt = Date.now() + m.T * 1000;
      clearInterval(timerT);
      timerT = setInterval(() => {
        if (!board.isConnected) return clearInterval(timerT);
        const left = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
        timeEl.textContent = '⏱ ' + left;
        timeEl.classList.toggle('warn', left <= 10);
      }, 250);
      renderSeats(m.order);
      fit(); updHead();
      if (!live) toast('觀戰中');
    } else if (m.e === 'mv') {
      const o = others[m.s];
      if (!o) return;
      if (m.s !== me) { floodApply(o.g, n, m.c); o.steps = m.i; o.pct = m.pct; }
      o.done = m.done; o.fail = m.fail;
      if (m.s === me && m.done) {
        myRank = m.done;
        cover.innerHTML = `<div class="big">${['🥇', '🥈', '🥉', '🎀'][m.done - 1]}</div><div>完成!第 ${m.done} 名</div><div class="small">${steps} 步 · ${(m.ms / 1000).toFixed(1)} 秒</div>`;
        setTimeout(() => cover.classList.add('on'), 700);
        if (m.done === 1) SFX.win();
      } else if (m.s !== me && m.done) { beep(990, 0.1, 'sine', 0.1); }
      updSeat(m.s);
      updHead();
    } else if (m.e === 'rend') {
      live = false; clearInterval(timerT); timeEl.textContent = '⏱ 0';
      const rows = Object.keys(m.tot).map(Number).sort((a, b) => m.tot[b] - m.tot[a]).map(s => {
        const k = m.fin.indexOf(s);
        return `<span>${k >= 0 ? ['🥇', '🥈', '🥉', '🎀'][k] : '💤'} ${pinfo(s).emoji} ${s === me ? '你' : esc(pinfo(s).name)} <b>${k >= 0 ? `+${m.pts[s]}` : '+0'}</b><i>共 ${m.tot[s]} 分</i></span>`;
      }).join('');
      cover.innerHTML = `<div class="small">第 ${m.rd} 局結果</div><div class="ffinal">${rows}</div><div class="small">${m.last ? '比賽結束!' : '下一局棋盤更大…'}</div>`;
      cover.classList.add('on');
      updHead();
    }
  };
}

/* =========================================================
   公車大塞車 🚌(單人闖關):停車場塞滿公車,車頂箭頭是它能開出去的方向。
   點公車 → 前面沒擋住就開出停車場、繞到上方的候車格;排隊的乘客會上同顏色的公車,坐滿就開走。
   候車格全部停滿、排頭的乘客又沒有車可以上就輸了;所有乘客都上車就過關。
   關卡用固定種子產生(第 N 關永遠一樣),而且是倒著排出來的,保證一定有解
   ========================================================= */
const BUS_COLORS = ['#e53935', '#1e6fe0', '#fbc02d', '#2eaa4f', '#8e44c8', '#12b5cb', '#ff6fae']; // 紅 藍 黃 綠 紫 青 粉
const busRng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// 停車場的大小(世界座標,單位約等於一台車的寬)
const BUS_LW = 9.6, BUS_LH = 11, BUS_WID = 0.72;
const busLenOf = cap => (cap === 6 ? 2.05 : 1.45); // 4 人座短車、6 人座長車
// 兩個旋轉的長方形有沒有重疊(分離軸定理);中心 (x, y)、角度 a、半長 hl、半寬 hw
function busObbHit(ax, ay, aa, ahl, ahw, bx, by, ba, bhl, bhw) {
  const dx = bx - ax, dy = by - ay;
  for (const u of [aa, aa + Math.PI / 2, ba, ba + Math.PI / 2]) {
    const cu = Math.cos(u), su = Math.sin(u);
    const ra = ahl * Math.abs(Math.cos(aa - u)) + ahw * Math.abs(Math.sin(aa - u));
    const rb = bhl * Math.abs(Math.cos(ba - u)) + bhw * Math.abs(Math.sin(ba - u));
    if (Math.abs(dx * cu + dy * su) > ra + rb) return false;
  }
  return true;
}
const busHit = (p, q, m) => busObbHit(p.x, p.y, p.a, p.len / 2 + (m || 0), BUS_WID / 2 + (m || 0), q.x, q.y, q.a, q.len / 2, BUS_WID / 2);
const busOutside = (x, y, r) => x < -r || y < -r || x > BUS_LW + r || y > BUS_LH + r;
// 公車往 a 方向一直開,會不會撞到 others 裡的車:回傳撞到之前能走的距離,沒撞到就回傳 -1
function busSweep(b, a, others) { const h = busFirstHit(b, a, others); return h ? h.d : -1; }
function busFirstHit(b, a, others) { // 撞到的第一台車與距離,沒撞到回傳 null
  const ca = Math.cos(a), sa = Math.sin(a), r0 = Math.hypot(b.len / 2, BUS_WID / 2), far = BUS_LW + BUS_LH;
  const near = others.filter(o => { // 先用「圓 vs 線段」快速過濾,只留下可能撞到的車
    if (o === b) return false;
    const t = Math.max(0, Math.min(far, (o.x - b.x) * ca + (o.y - b.y) * sa));
    return Math.hypot(b.x + ca * t - o.x, b.y + sa * t - o.y) < r0 + Math.hypot(o.len / 2, BUS_WID / 2);
  });
  const hl = b.len / 2 - 0.02, hw = BUS_WID / 2 - 0.02;
  for (let s = 0.12; s < far; s += 0.12) {
    const x = b.x + ca * s, y = b.y + sa * s;
    if (busOutside(x, y, r0 + 0.1)) return null;
    for (const o of near) if (busObbHit(x, y, a, hl, hw, o.x, o.y, o.a, o.len / 2, BUS_WID / 2)) return { d: Math.max(0, s - 0.12), o };
  }
  return null;
}
// 擺法:跟原版遊戲一樣有各種圖案(幾塊一排一排的、整片斜的、一圈一圈的、螺旋、亂堆)
function busPattern(kind, rnd, longP) {
  const out = [], cx = BUS_LW / 2, cy = BUS_LH / 2, cap = () => (rnd() < longP ? 6 : 4);
  const push = (x, y, axis) => { const c = cap(); out.push({ x, y, a: axis, cap: c, len: busLenOf(c) }); };
  if (kind === 'blocks' || kind === 'tilt') { // 分成幾塊,每一塊裡面的車方向一樣,排成一排一排
    const rot = kind === 'tilt' ? [Math.PI / 6, Math.PI / 4, -Math.PI / 6][Math.floor(rnd() * 3)] : 0;
    const cols = 2 + Math.floor(rnd() * 2), rows = 2 + Math.floor(rnd() * 2), bw = 12 / cols, bh = 13 / rows;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const vert = rnd() < 0.5, x0 = -1.2 + i * bw, y0 = -1 + j * bh;
      if (vert) for (let x = x0 + 0.5; x < x0 + bw - 0.4; x += 0.86) for (let y = y0 + 1.1; y < y0 + bh - 1; y += 2.25) push(x, y, Math.PI / 2);
      else for (let y = y0 + 0.5; y < y0 + bh - 0.4; y += 0.86) for (let x = x0 + 1.1; x < x0 + bw - 1; x += 2.25) push(x, y, 0);
    }
    if (rot) out.forEach(p => { const dx = p.x - cx, dy = p.y - cy; p.x = cx + dx * Math.cos(rot) - dy * Math.sin(rot); p.y = cy + dx * Math.sin(rot) + dy * Math.cos(rot); p.a += rot; });
  } else if (kind === 'rings') { // 一圈一圈的同心圓,車沿著圓排
    const off = rnd() * Math.PI;
    for (let r = 1.25; r < 5.2; r += 1.05) {
      const n = Math.floor(2 * Math.PI * r / 2.15);
      for (let k = 0; k < n; k++) { const t = off + k / n * Math.PI * 2 + r; push(cx + Math.cos(t) * r, cy + Math.sin(t) * r * 1.1, t + Math.PI / 2); }
    }
    push(cx, cy, rnd() * Math.PI);
  } else if (kind === 'spiral') { // 螺旋
    let t = 0.8;
    while (true) {
      const r = 0.55 + 0.33 * t;
      if (r > 5.3) break;
      push(cx + Math.cos(t) * r, cy + Math.sin(t) * r * 1.12, t + Math.PI / 2);
      t += 2.1 / r;
    }
  } else { // 'pile' 亂堆:隨便擺、角度每 15 度一格
    for (let k = 0; k < 900 && out.length < 80; k++) {
      const c = cap(), b = { x: 0.8 + rnd() * (BUS_LW - 1.6), y: 0.8 + rnd() * (BUS_LH - 1.6), a: Math.floor(rnd() * 12) * Math.PI / 12, cap: c, len: busLenOf(c) };
      if (!out.some(o => busHit(b, o, 0.07))) out.push(b);
    }
  }
  return out;
}
function busLevel(L) {
  const rnd = busRng(L * 7919 + 13), ri = n => Math.floor(rnd() * n);
  const nColors = Math.min(BUS_COLORS.length, 2 + Math.floor((L - 1) / 3));
  const want = Math.min(46, 6 + Math.floor((L - 1) * 1.2));
  const longP = Math.min(0.55, 0.2 + L * 0.02);
  const kinds = L <= 3 ? ['blocks'] : ['blocks', 'tilt', 'rings', 'spiral', 'pile', 'blocks', 'pile'];
  let placed = [];
  const pBlock = Math.min(0.92, 0.35 + L * 0.03); // 越後面越常故意讓車子被「先開走的車」擋住
  for (let attempt = 0; attempt < 4 && placed.length < want * 0.75; attempt++) {
    // 1) 依圖案產生位置,留下在停車場裡、而且不互相重疊的
    const cand = busPattern(kinds[ri(kinds.length)], rnd, longP);
    const keep = [];
    cand.forEach(b => {
      const r = Math.hypot(b.len / 2, BUS_WID / 2);
      if (b.x < r * 0.6 || b.y < r * 0.6 || b.x > BUS_LW - r * 0.6 || b.y > BUS_LH - r * 0.6) return;
      if (!keep.some(o => busHit(b, o, 0.06))) keep.push(b);
    });
    // 數量太多就隨機拿掉一些(圖案還是看得出來)
    while (keep.length > want) keep.splice(ri(keep.length), 1);
    // 2) 決定每台車的方向:一直找「現在開得出去」的車把它移走,移走的順序就是保證有解的順序
    const rest = keep.slice(), order = [], gone = [];
    const memo = new Map(); // 「公車+方向」→ 擋住它的車(null 代表一路暢通)
    const inRest = new Set(rest);
    while (rest.length) {
      const opts = [];
      rest.forEach(b => [0, Math.PI].forEach(f => {
        const key = b, k2 = f ? 1 : 0;
        let m = memo.get(key);
        if (!m) { m = [undefined, undefined]; memo.set(key, m); }
        if (m[k2] === undefined || (m[k2] && !inRest.has(m[k2]))) { const h = busFirstHit(b, b.a + f, rest); m[k2] = h ? h.o : null; }
        if (m[k2] === null) opts.push([b, b.a + f, busSweep(b, b.a + f, gone) >= 0 ? 1 : 0]);
      }));
      if (!opts.length) { const dead = rest.splice(ri(rest.length), 1)[0]; inRest.delete(dead); continue; } // 卡死了:拿掉一台車
      const blocked = opts.filter(o => o[2]); // 會被先開走的車擋住 = 一開始開不出去,要先解開
      const pool = blocked.length && rnd() < pBlock ? blocked : opts;
      const [b, a] = pool[ri(pool.length)];
      b.a = ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      order.push(b);
      gone.push({ ...b });
      rest.splice(rest.indexOf(b), 1);
      inRest.delete(b);
    }
    if (order.length > placed.length) placed = order;
  }
  placed.forEach((b, i) => { b.id = i; });
  // 顏色:每種顏色至少一台
  const ids = placed.map((_, i) => i);
  for (let i = ids.length - 1; i > 0; i--) { const j = ri(i + 1); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  ids.forEach((id, k) => { placed[id].c = k < nColors ? k : ri(nColors); });
  // 第 16 關起:有些公車是「?」神秘車,前面被擋住的時候看不到顏色,路一通就會顯示出來
  const hidP = L >= 16 ? Math.min(0.45, (L - 15) * 0.03) : 0;
  placed.forEach(b => { b.hid = rnd() < hidP; });
  // 乘客排隊:照「開出去的順序」,同時最多 win 台車在接客,把它們的乘客混在一起
  const slots = 5, win = Math.min(slots - 1, 1 + Math.ceil(L / 3));
  const rem = new Map(placed.map(b => [b.id, b.cap]));
  const queue = [], open = [];
  let nx = 0;
  const total = placed.reduce((t, b) => t + b.cap, 0);
  while (queue.length < total) {
    while (open.length < win && nx < placed.length) open.push(placed[nx++]);
    const b = open[ri(open.length)];
    queue.push(b.c);
    rem.set(b.id, rem.get(b.id) - 1);
    if (!rem.get(b.id)) open.splice(open.indexOf(b), 1);
  }
  const tier = L <= 5 ? '簡單' : L <= 12 ? '普通' : L <= 25 ? '困難' : L <= 45 ? '超難' : '地獄';
  return { slots, buses: placed, queue, nColors, tier };
}

/* ---------- 乘客角色:用附件的立體小人圖(戴帽子的 T 恤小人),切下來之後把衣服和帽子換成各種公車的顏色 ---------- */
const BUS_HUES = [2, 214, 46, 138, 280, 188, 332]; // 跟 BUS_COLORS 一一對應的色相
const BUS_TONE = [[1, 1], [1, 1], [1.05, 1.22], [1, 1], [1, 1.08], [1, 1.1], [0.9, 1.22]]; // 各顏色的 [飽和度, 亮度] 倍率
const BUS_PEOPLE = { ready: false, sheet: null, base: [], v: [] };
(() => {
  const im = new Image();
  im.onload = () => {
    try { busCutPeople(im); BUS_PEOPLE.ready = true; } catch (e) { /* 失敗就用程式畫的小人 */ }
  };
  im.src = 'assets/people.png';
})();
function busRgb2Hsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  let h = 0, s = 0;
  if (d) {
    s = d / (1 - Math.abs(2 * l - 1));
    h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
  }
  return [h, s, l];
}
function busHsl2Rgb(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}
function busCutPeople(im) {
  const W = im.width, H = im.height, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  x.drawImage(im, 0, 0);
  const src = x.getImageData(0, 0, W, H).data, BG = 235;
  const alpha = new Float32Array(W * H), mask = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    const r = src[i * 4], g = src[i * 4 + 1], b = src[i * 4 + 2], mx = Math.max(r, g, b) / 255, ch = (mx * 255 - Math.min(r, g, b)) / 255;
    alpha[i] = Math.max(0, Math.min(1, Math.max((ch - 0.09) / 0.1, (0.42 - mx) / 0.12)));
    mask[i] = alpha[i] > 0.5 ? 1 : 0;
  }
  // 附件是 8 欄 x 4 排的格子:先找出所有相連的色塊,再依位置歸到各自的格子(一個小人可能被切成頭和身體兩塊)
  const lab = new Int32Array(W * H).fill(-1), comps = [];
  for (let i = 0; i < W * H; i++) {
    if (!mask[i] || lab[i] >= 0) continue;
    const q = [i], id = comps.length;
    lab[i] = id;
    let x0 = W, y0 = H, x1 = 0, y1 = 0;
    for (let k = 0; k < q.length; k++) {
      const p = q[k], px = p % W, py = (p / W) | 0;
      if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = px + dx, ny = py + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const np = ny * W + nx;
        if (mask[np] && lab[np] < 0) { lab[np] = id; q.push(np); }
      }
    }
    comps.push({ n: q.length, x0, y0, x1, y1 });
  }
  const cellW = W / 8, cellH = H / 4, cells = new Map(), cellOf = new Int32Array(comps.length).fill(-1);
  comps.forEach((p, id) => {
    if (p.n < 40) return;
    const cx = (p.x0 + p.x1) / 2, cy = (p.y0 + p.y1) / 2, key = Math.min(3, Math.floor(cy / cellH)) * 8 + Math.min(7, Math.floor(cx / cellW));
    cellOf[id] = key;
    const m = cells.get(key) || { key, x0: W, y0: H, x1: 0, y1: 0, n: 0 };
    m.x0 = Math.min(m.x0, p.x0); m.y0 = Math.min(m.y0, p.y0); m.x1 = Math.max(m.x1, p.x1); m.y1 = Math.max(m.y1, p.y1); m.n += p.n;
    cells.set(key, m);
  });
  const people = [...cells.values()].filter(p => p.n > 800).sort((p, q) => p.key - q.key);
  // 每個小人切成透明背景的小圖(邊緣的灰色底要扣掉,不然會有一圈白邊)
  BUS_PEOPLE.base = people.map(p => {
    const w = p.x1 - p.x0 + 5, h = p.y1 - p.y0 + 5, oc = document.createElement('canvas');
    oc.width = w; oc.height = h;
    const ox = oc.getContext('2d'), out = ox.createImageData(w, h);
    const mine = i => lab[i] >= 0 && cellOf[lab[i]] === p.key;
    const outside = new Uint8Array(w * h), st = [];
    const solid = (xx, yy) => { const sx = p.x0 - 2 + xx, sy = p.y0 - 2 + yy; return sx >= 0 && sy >= 0 && sx < W && sy < H && mine(sy * W + sx); };
    for (let xx = 0; xx < w; xx++) { st.push(xx, (h - 1) * w + xx); }
    for (let yy = 0; yy < h; yy++) { st.push(yy * w, yy * w + w - 1); }
    while (st.length) { // 小人裡面的白色反光不能變成洞:從邊框往內淹,淹不到的就是小人內部
      const q = st.pop();
      if (outside[q]) continue;
      const qx = q % w, qy = (q / w) | 0;
      if (solid(qx, qy)) continue;
      outside[q] = 1;
      if (qx > 0) st.push(q - 1); if (qx < w - 1) st.push(q + 1); if (qy > 0) st.push(q - w); if (qy < h - 1) st.push(q + w);
    }
    for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
      const sx = p.x0 - 2 + xx, sy = p.y0 - 2 + yy;
      if (sx < 0 || sy < 0 || sx >= W || sy >= H) continue;
      const i = sy * W + sx;
      let a = alpha[i];
      if (!outside[yy * w + xx]) a = 1; // 小人裡面(含白色反光)
      else if (a > 0 && !mine(i)) {
        let near = false; // 只保留這個小人旁邊的像素,不要把隔壁的小人帶進來
        for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) { const j = i + dy * W + dx; if (j >= 0 && j < W * H && mine(j)) { near = true; break; } }
        if (!near) a = 0;
      }
      if (a <= 0.02) continue;
      const o = (yy * w + xx) * 4, ea = a < 1 ? a * a : 1; // 邊緣的半透明收緊一點,看起來不會有一圈淡淡的白邊
      for (let k = 0; k < 3; k++) out.data[o + k] = Math.max(0, Math.min(255, (src[i * 4 + k] - (1 - a) * BG) / a));
      out.data[o + 3] = Math.round(ea * 255);
    }
    ox.putImageData(out, 0, 0);
    return oc;
  });
}
// 取得一個小人的圖:衣服和帽子換成公車的顏色,再依 hv(髮色)、sv(膚色)、pv(褲子)微調;做好就記起來
const BUS_HAIR = [null, [null, 0.35, 0.5], [44, 1.1, 2.1], [16, 1.4, 1.5], [null, 0.06, 2.2]]; // 原本的棕、黑、金、紅棕、灰白:[色相, 飽和度倍率, 亮度倍率]
const BUS_SKIN = [null, [24, 1.05, 0.84], [22, 0.85, 0.62], [null, 0.75, 1.06]]; // 原本、小麥色、深棕、白皙
const BUS_PANT = [null, [null, 0.08, 0.8], [42, 0, 1.45], [8, 0, 1.1]]; // 牛仔藍、深灰、卡其、暗紅(色相有給的話,飽和度直接用固定值 0.38/0.45)
BUS_PEOPLE.cache = new Map();
function busPerson(ci, pose, hv, sv, pv) {
  const key = ci + ',' + pose + ',' + hv + ',' + sv + ',' + pv;
  let out = BUS_PEOPLE.cache.get(key);
  if (out) return out;
  const b = BUS_PEOPLE.base[pose], oc = document.createElement('canvas');
  oc.width = b.width; oc.height = b.height;
  const ox = oc.getContext('2d');
  ox.drawImage(b, 0, 0);
  const img = ox.getImageData(0, 0, b.width, b.height), d = img.data, hue = BUS_HUES[ci], tone = BUS_TONE[ci];
  const hair = BUS_HAIR[hv], skin = BUS_SKIN[sv], pant = BUS_PANT[pv];
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const [h, s, l] = busRgb2Hsl(d[i], d[i + 1], d[i + 2]);
    let nh = null, ns = s, nl = l;
    const blue = h > 195 && h < 240, red = h > 345 || h < 10;
    if ((blue || red) && ((l > 0.42 && s > 0.3) || (s > 0.55 && l > 0.25))) { // 帽子和衣服
      nh = hue; ns = Math.min(1, s * tone[0]); nl = Math.min(0.92, l * tone[1]);
    } else if (blue && l < 0.42 && s > 0.12) { // 褲子
      if (pant) { if (pant[0] != null) { nh = pant[0]; ns = pv === 2 ? 0.38 : 0.45; nl = Math.min(0.55, l * pant[2]); } else { ns = s * pant[1]; nl = l * pant[2]; } }
    } else if (h > 5 && h < 45 && l < 0.45 && s > 0.18) { // 頭髮
      if (hair) { if (hair[0] != null) nh = hair[0]; ns = Math.min(0.95, s * hair[1]); nl = Math.min(0.72, l * hair[2]); }
    } else if (h > 5 && h < 45 && l >= 0.5 && s > 0.22) { // 皮膚
      if (skin) { if (skin[0] != null) nh = skin[0]; ns = Math.min(0.95, s * skin[1]); nl = Math.min(0.94, l * skin[2]); }
    }
    if (nh == null && ns === s && nl === l) continue;
    const [r, g, bb] = busHsl2Rgb(nh == null ? h : nh, ns, nl);
    d[i] = r; d[i + 1] = g; d[i + 2] = bb;
  }
  ox.putImageData(img, 0, 0);
  let cur = oc; // 縮小成遊戲裡的大小(一次縮一半比較平滑)
  while (cur.height > 52) {
    const n = document.createElement('canvas');
    n.width = Math.max(1, Math.round(cur.width / 2)); n.height = Math.max(1, Math.round(cur.height / 2));
    const nx = n.getContext('2d');
    nx.imageSmoothingQuality = 'high';
    nx.drawImage(cur, 0, 0, n.width, n.height);
    cur = n;
  }
  BUS_PEOPLE.cache.set(key, cur);
  return cur;
}
// 每個乘客有固定的長相(依編號決定),隊伍移動時不會變來變去:髮色、膚色、褲子、身高(朝向一律是正面)
const BUS_LOOK = new Map();
function busLook(id) {
  let o = BUS_LOOK.get(id);
  if (o) return o;
  const r = busRng(id * 97 + 13), pick = a => a[Math.floor(r() * a.length)];
  const pose = pick([0, 1]); // 大家都面向前方(看著畫面),兩個正面姿勢輪流出現
  o = { pose, flip: false, hv: pick([0, 0, 1, 1, 2, 3, 4]), sv: pick([0, 0, 1, 2, 3]), pv: pick([0, 0, 1, 2, 3]), sz: 0.93 + r() * 0.14 };
  BUS_LOOK.set(id, o);
  return o;
}
/* 3D 模型:three.js 和每個 glb 都只載入一次 */
const GLB = new Map();
function glbLoad(url) {
  if (!GLB.has(url)) {
    const p = (async () => {
      const THREE = await import('three');
      const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
      const gltf = await new GLTFLoader().loadAsync(url);
      return { THREE, gltf };
    })();
    p.catch(() => GLB.delete(url));
    GLB.set(url, p);
  }
  return GLB.get(url);
}
function glbMergeByMat(THREE, root) { // 把模型裡同一種材質的零件合成一個網格(一台公車從三十幾次繪製變九次,手機才跑得動)
  const inv = root.matrixWorld.clone().invert(), groups = {};
  root.traverse(m => {
    if (!m.isMesh) return;
    const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
    (groups[m.material.name] = groups[m.material.name] || { mat: m.material, gs: [] }).gs.push(g);
  });
  return Object.entries(groups).map(([name, { mat, gs }]) => {
    const total = gs.reduce((t, g) => t + g.attributes.position.array.length, 0), pos = new Float32Array(total), nor = new Float32Array(total); // 大模型用 push(...陣列) 會爆堆疊,改成直接填進去
    let o = 0;
    gs.forEach(g => { pos.set(g.attributes.position.array, o); nor.set(g.attributes.normal.array, o); o += g.attributes.position.array.length; });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    return { name, mat, geo };
  });
}
/* ---------- 公車大塞車的 3D 畫面:Blender 做的公車、路燈、樹(assets/bus.glb),用 three.js 即時畫 ----------
   遊戲的世界座標(x 往右、y 往下)對到 three.js 的 X、Z,Y 朝上;整個場地的中心放在原點 */
function busCreate3D(L, stage, B) {
  const { THREE, gltf } = L, { TW, TH } = B;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(1.75, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  const cvs = renderer.domElement;
  cvs.className = 'bg3d';
  stage.prepend(cvs);
  const P = (x, y, h) => new THREE.Vector3(x - TW / 2, h || 0, y - TH / 2);

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#ffffff', '#b8c2d4', 1.25));
  const sun = new THREE.DirectionalLight('#fff6e6', 2.1);
  sun.position.set(-6, 14, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 40 });
  scene.add(sun, sun.target);

  // 地面:條紋草皮、繞著遊戲台的馬路(白色虛線)、人行道、草地上的小花;中間是有厚度的遊戲台
  const M = 0.35, PX = 56; // 遊戲台四周多出來的邊、每單位幾個像素
  const GE = 18, GPX = 22, RW = 1.7, RM = M + 0.3; // 草地往外延伸多少、每單位幾個像素、馬路寬、馬路離遊戲台多遠
  const road = { x: -RM - RW / 2, y: -RM - RW / 2, w: TW + (RM + RW / 2) * 2, h: TH + (RM + RW / 2) * 2 }; // 馬路的中心線
  {
    const gcv = document.createElement('canvas');
    gcv.width = Math.round((TW + GE * 2) * GPX); gcv.height = Math.round((TH + GE * 2) * GPX);
    const g = gcv.getContext('2d'), rr2 = (x, y, w, h, r) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); };
    g.scale(GPX, GPX); g.translate(GE, GE);
    for (let i = 0, x = -GE; x < TW + GE; i++, x += 1.4) { g.fillStyle = i % 2 ? '#a6d78b' : '#b2de98'; g.fillRect(x, -GE, 1.4, TH + GE * 2); }
    const fr = busRng(99);
    for (let i = 0; i < 900; i++) { // 小花
      const x = -GE + fr() * (TW + GE * 2), y = -GE + fr() * (TH + GE * 2);
      if (x > road.x - RW && x < road.x + road.w + RW && y > road.y - RW && y < road.y + road.h + RW) continue;
      g.fillStyle = ['#ff8fb1', '#ffe066', '#ffffff', '#c49bff', '#ffb36b'][i % 5];
      g.beginPath(); g.arc(x, y, 0.05 + fr() * 0.05, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = '#eef1f5'; rr2(road.x - RW / 2 - 0.22, road.y - RW / 2 - 0.22, road.w + RW + 0.44, road.h + RW + 0.44, 1.5); g.fill(); // 人行道
    g.fillStyle = '#d5dbe4'; rr2(road.x - RW / 2 - 0.22, road.y - RW / 2 - 0.08, road.w + RW + 0.44, road.h + RW + 0.3, 1.5); g.fill();
    g.fillStyle = '#5f6a7d'; rr2(road.x - RW / 2, road.y - RW / 2, road.w + RW, road.h + RW, 1.3); g.fill(); // 馬路
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 0.08; g.setLineDash([0.55, 0.45]);
    rr2(road.x, road.y, road.w, road.h, 0.6); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#e8ecf2'; g.fillRect(-RM, -RM, TW + RM * 2, TH + RM * 2); // 遊戲台旁邊的空地
    const tex = new THREE.CanvasTexture(gcv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(TW + GE * 2, TH + GE * 2), new THREE.MeshStandardMaterial({ map: tex, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.3;
    ground.receiveShadow = true;
    scene.add(ground);
    scene.background = new THREE.Color('#a6d78b');
  }
  const boardCv = document.createElement('canvas');
  boardCv.width = Math.round((TW + M * 2) * PX); boardCv.height = Math.round((TH + M * 2) * PX);
  const boardTex = new THREE.CanvasTexture(boardCv);
  boardTex.colorSpace = THREE.SRGBColorSpace;
  boardTex.anisotropy = 4;
  const side = new THREE.MeshStandardMaterial({ color: '#f3f5f8', roughness: 0.8 });
  const board = new THREE.Mesh(new THREE.BoxGeometry(TW + M * 2, 0.3, TH + M * 2), [side, side, new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.95 }), side, side, side]);
  board.position.y = -0.15;
  board.receiveShadow = true;
  scene.add(board);
  let boardKey = '';
  function paintBoard() {
    const key = B.boardKey();
    if (key === boardKey) return;
    boardKey = key;
    const c = boardCv.getContext('2d');
    c.setTransform(PX, 0, 0, PX, M * PX, M * PX);
    B.paintGround(c, -M, -M, TW + M * 2, TH + M * 2);
    boardTex.needsUpdate = true;
  }

  // Blender 的模型
  gltf.scene.updateMatrixWorld(true);
  const mergeByMat = root => glbMergeByMat(THREE, root);
  const merged = new Map();
  const tpl = n => {
    if (!merged.has(n)) { const grp = new THREE.Group(); mergeByMat(gltf.scene.getObjectByName(n)).forEach(({ mat, geo }) => grp.add(new THREE.Mesh(geo, mat))); merged.set(n, grp); }
    return merged.get(n);
  };
  const place = (name, x, y, rot, s, h) => {
    const o = tpl(name).clone(true);
    o.position.copy(P(x, y, h));
    o.rotation.y = rot || 0;
    if (s) o.scale.setScalar(s);
    o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    scene.add(o);
    return o;
  };
  B.lamps.forEach(([x, y]) => place('Lamp', x, y + 0.05, 0, 1));
  // 遊戲台四周的樹和樹叢(固定的亂數,每次都一樣)
  const rnd = busRng(4242);
  const out = RM + RW + 0.6; // 樹種在馬路外面
  for (let i = 0; i < 64; i++) {
    const band = i % 4; // 上、下、左、右
    let x, y;
    if (band < 2) { x = -out - 2 + rnd() * (TW + out * 2 + 4); y = band ? TH + out + rnd() * 6 : -out - rnd() * 6; }
    else { x = band === 2 ? -out - rnd() * 3 : TW + out + rnd() * 3; y = rnd() * TH; }
    place(rnd() < 0.6 ? 'Tree' : 'Bush', x, y, rnd() * 6, 0.9 + rnd() * 0.5, -0.3);
  }
  // 馬路上跑來跑去的小公車
  const roadLen = (road.w + road.h) * 2;
  const roadAt = d => { // 沿著馬路中心線(順時針)走 d 的位置和方向
    d = ((d % roadLen) + roadLen) % roadLen;
    const { x, y, w, h } = road;
    if (d < w) return [x + d, y - 0.4, 0];
    if ((d -= w) < h) return [x + w + 0.4, y + d, Math.PI / 2];
    if ((d -= h) < w) return [x + w - d, y + h + 0.4, Math.PI];
    d -= w; return [x - 0.4, y + h - d, -Math.PI / 2];
  };
  const cars = [0, 1, 2, 3].map(k => {
    const o = tpl('Bus4').clone(true);
    o.scale.setScalar(0.7);
    const m = new THREE.MeshStandardMaterial({ color: ['#ffb300', '#26a69a', '#ef5350', '#5c6bc0'][k], roughness: 0.35 });
    o.traverse(x => { if (x.isMesh) { x.castShadow = true; if (x.material.name === 'BusPaint' || x.material.name === 'BusRoof') x.material = m; } });
    scene.add(o);
    return { o, d: k * roadLen / 4, v: 1.6 + k * 0.25 };
  });
  [[0.1, B.LY - 0.15], [TW - 0.1, B.LY - 0.15]].forEach(([x, y]) => place('Cone', x, y, 0, 1.1));

  // 公車:每種顏色共用材質;「?」車是灰色
  const mats = new Map();
  function busMats(key) {
    if (!mats.has(key)) {
      const col = key === 'hid' ? '#a3a9b5' : BUS_COLORS[key];
      mats.set(key, {
        BusPaint: new THREE.MeshStandardMaterial({ color: col, roughness: 0.35, metalness: 0.05 }),
        BusRoof: new THREE.MeshStandardMaterial({ color: B.shade(col, 0.22), roughness: 0.4 }),
        head: new THREE.MeshStandardMaterial({ color: B.shade(col, 0.45), roughness: 0.5 }),
      });
    }
    return mats.get(key);
  }
  const arrowShape = new THREE.Shape();
  [[0.27, 0], [-0.02, -0.21], [-0.02, -0.08], [-0.26, -0.08], [-0.26, 0.08], [-0.02, 0.08], [-0.02, 0.21]].forEach(([x, y], i) => (i ? arrowShape.lineTo(x - 0.05, y) : arrowShape.moveTo(x - 0.05, y)));
  const arrowGeo = new THREE.ShapeGeometry(arrowShape).rotateX(-Math.PI / 2);
  const arrowMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5, emissive: '#ffffff', emissiveIntensity: 0.25, polygonOffset: true, polygonOffsetFactor: -2 });
  const qCv = document.createElement('canvas');
  qCv.width = qCv.height = 64;
  { const q = qCv.getContext('2d'); q.font = '900 54px Fredoka, sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.lineWidth = 8; q.strokeStyle = '#5a6170'; q.strokeText('?', 32, 35); q.fillStyle = '#fff'; q.fillText('?', 32, 35); }
  const qMat = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(qCv), depthTest: false });
  const seatGeo = new THREE.SphereGeometry(0.095, 14, 10), emptyGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.02, 14);
  const emptyMat = new THREE.MeshStandardMaterial({ color: '#3a4150', roughness: 0.8 });
  let objs = new Map(), objsFor = null;
  function makeBus(b) {
    const o = tpl(b.cap === 6 ? 'Bus6' : 'Bus4').clone(true);
    o.position.set(0, 0, 0);
    o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; if (m.material.name === 'BusPaint' || m.material.name === 'BusRoof') m.userData.paint = m.material.name; } });
    const arrow = new THREE.Mesh(arrowGeo, arrowMat);
    arrow.position.y = 0.652;
    arrow.scale.setScalar(b.len > 1.8 ? 1.1 : 0.95);
    o.add(arrow);
    const q = new THREE.Sprite(qMat);
    q.scale.set(0.5, 0.5, 1);
    q.position.y = 0.95;
    o.add(q);
    const n = b.cap, cols = n / 2, gx = (b.len - 0.55) / cols, seats = [];
    for (let i = 0; i < n; i++) {
      const s = new THREE.Mesh(seatGeo, emptyMat);
      s.position.set(-b.len / 2 + 0.25 + (i % cols) * gx + gx / 2, 0.69, i < cols ? -0.15 : 0.15);
      s.castShadow = true;
      o.add(s);
      seats.push(s);
    }
    o.userData = { arrow, q, seats, key: null };
    scene.add(o);
    return o;
  }
  function syncBus(b, o) {
    const key = b.hid ? 'hid' : b.c, u = o.userData;
    if (u.key !== key) { u.key = key; const m = busMats(key); o.traverse(x => { if (x.userData.paint) x.material = m[x.userData.paint]; }); }
    const sh = b.shake ? Math.sin(performance.now() / 18) * 0.06 * (b.shake / 0.35) : 0;
    const pop = (b.pop ? 1 + b.pop * 0.25 : 1) * (b.reveal ? 1 + b.reveal * 0.25 : 1);
    o.visible = b.st !== 'gone';
    o.position.copy(P(b.px + sh, b.py));
    o.rotation.y = -b.ang;
    o.scale.setScalar(b.scale * pop);
    const parked = b.st === 'lot' || b.st === 'go';
    u.arrow.visible = parked && !b.hid;
    u.q.visible = parked && b.hid;
    u.seats.forEach((s, i) => {
      s.visible = !parked;
      const full = i < b.boarded;
      s.geometry = full ? seatGeo : emptyGeo;
      s.material = full ? busMats(b.c).head : emptyMat;
    });
  }

  // 乘客:Blender 做的 Q 版小人(臉朝鏡頭),用 InstancedMesh 一次畫全部;衣服和帽子是乘客要坐的公車顏色
  const MAXP = 420, cols = a => a.map(c => new THREE.Color(c));
  const SHIRT = cols(BUS_COLORS), SKIN = cols(['#f5d0b0', '#d9a77a', '#8d5a3b', '#fbe3d0']), HAIR = cols(['#5a3a22', '#1d1d1f', '#e0b84a', '#8a3b1e', '#d9d9d9']), PANT = cols(['#3b5b8c', '#3a3f4a', '#b59a6a', '#7a2f2f']);
  const crowd = (() => {
    return mergeByMat(gltf.scene.getObjectByName('Person')).map(({ name, geo }) => {
      const im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: name === 'PEye' ? '#1d2129' : '#ffffff', roughness: name === 'PSkin' ? 0.7 : 0.5 }), MAXP);
      im.castShadow = true;
      im.frustumCulled = false;
      im.count = 0;
      scene.add(im);
      return { im, key: { PShirt: 'c', PCap: 'c', PSkin: 's', PHair: 'h', PPants: 'p' }[name] };
    });
  })();
  const mtx = new THREE.Matrix4(), qt = new THREE.Quaternion(), sv = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  function person(i, x, y, h, c, id, s, rot) {
    if (i >= MAXP) return;
    const lk = busLook(id), k = 1.12 * s * lk.sz;
    qt.setFromAxisAngle(UP, rot || 0);
    mtx.compose(P(x, y, h), qt, sv.set(k, k, k));
    crowd.forEach(({ im, key }) => {
      im.setMatrixAt(i, mtx);
      if (key) im.setColorAt(i, key === 'c' ? SHIRT[c] : key === 's' ? SKIN[lk.sv % 4] : key === 'h' ? HAIR[lk.hv % 5] : PANT[lk.pv % 4]);
    });
  }

  // 鏡頭:斜斜往下看,整個遊戲台剛好塞進畫面
  const camera = new THREE.PerspectiveCamera(20, 1, 0.5, 300);
  const TILT = 0.85; // 跟垂直方向的夾角(弧度)
  let w = 0, h = 0;
  const fitCam = () => {
    const corners = [];
    for (const x of [-TW / 2 - 0.15, TW / 2 + 0.15]) for (const z of [-TH / 2 - 0.15, TH / 2 + 0.15]) for (const y of [0, 0.7]) corners.push(new THREE.Vector3(x, y, z));
    const v = new THREE.Vector3();
    let tz = 0, d = 30;
    for (let pass = 0; pass < 6; pass++) {
      let lo = 5, hi = 250;
      for (let k = 0; k < 30; k++) {
        d = (lo + hi) / 2;
        camera.position.set(0, Math.cos(TILT) * d, tz + Math.sin(TILT) * d);
        camera.lookAt(0, 0, tz);
        camera.updateMatrixWorld();
        const ok = corners.every(c => { v.copy(c).project(camera); return Math.abs(v.x) <= 0.985 && Math.abs(v.y) <= 0.985; });
        if (ok) hi = d; else lo = d;
      }
      d = hi;
      camera.position.set(0, Math.cos(TILT) * d, tz + Math.sin(TILT) * d);
      camera.lookAt(0, 0, tz);
      camera.updateMatrixWorld();
      let y0 = 9, y1 = -9;
      corners.forEach(c => { v.copy(c).project(camera); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); });
      tz -= (y0 + y1) / 2 * TH * 0.5; // 上下留白平均一點
    }
  };
  const fit = () => {
    const r = stage.getBoundingClientRect();
    if (!r.width || (r.width === w && r.height === h)) return;
    w = r.width; h = r.height;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    fitCam();
  };
  const ray = new THREE.Raycaster(), hit = new THREE.Vector3();

  return {
    render(now) {
      fit();
      const G = B.G();
      if (!G) return;
      paintBoard();
      if (objsFor !== G) { objs.forEach(o => scene.remove(o)); objs = new Map(); objsFor = G; G.buses.forEach(b => objs.set(b, makeBus(b))); }
      G.buses.forEach(b => syncBus(b, objs.get(b)));
      // 排隊的人、上車中的人
      let n = 0;
      const vis = Math.min(G.queue.length, B.laneCap);
      for (let i = 0; i < vis; i++) {
        const [x, y] = B.queuePos(i), bob = Math.abs(Math.sin(now / 260 + i * 0.7)) * 0.04;
        person(n++, x, y, bob, G.queue[i], G.qid[i], 1);
      }
      G.walkers.forEach(wk => {
        const u = wk.t, tx = wk.bus.px, ty = wk.bus.py;
        person(n++, wk.fx + (tx - wk.fx) * u, wk.fy + (ty - wk.fy) * u, Math.sin(u * Math.PI) * 0.6 + u * 0.4, wk.c, wk.id, 1 - u * 0.35, Math.atan2(tx - wk.fx, ty - wk.fy));
      });
      crowd.forEach(({ im }) => { im.count = Math.min(n, MAXP); im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; });
      // 馬路上的小公車
      const dt = Math.min(0.05, (now - (this.t || now)) / 1000);
      this.t = now;
      cars.forEach(car => { car.d += car.v * dt; const [x, y, a] = roadAt(car.d); car.o.position.copy(P(x, y, -0.3)); car.o.rotation.y = -a; });
      renderer.render(scene, camera);
    },
    probes(cx, cy) { // 點的位置往下穿過車頂、車身中間、地面三個高度,換成遊戲座標
      const r = cvs.getBoundingClientRect();
      camera.updateMatrixWorld();
      ray.setFromCamera(new THREE.Vector2((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), camera);
      return [0.65, 0.33, 0].map(y => (ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), hit) ? [hit.x + TW / 2, hit.z + TH / 2] : [-99, -99]));
    },
    dispose() { renderer.dispose(); renderer.forceContextLoss(); cvs.remove(); },
  };
}
function busGame() {
  resetView();
  app.innerHTML = '';
  let level = Math.max(1, store.get('busLevel', 1) | 0);
  const realMax = () => Math.max(1, store.get('busMax', 1) | 0);
  const unlocked = () => !!store.get('busKey', false); // 輸入密碼 0522 後可以跳到任何一關
  const maxLv = () => (unlocked() ? 999 : realMax());
  const scr = el('div', 'screen busg');
  setTimeout(() => { scr.style.animation = 'none'; scr.style.opacity = 1; }, 450); // 同上:淡入卡住就會霧霧的
  scr.innerHTML = `
    <div class="bgtop">
      <button class="iconbtn bgback" aria-label="回首頁">✕</button>
      <div class="bglv">第 <b>1</b> 關<i class="bgtier"></i></div>
      <button class="iconbtn bgretry" aria-label="重來">↻</button>
    </div>
    <div class="bgstage"><canvas class="bgcv"></canvas><div class="bgov"></div></div>
    <div class="bgbar"><span class="bgleft" title="還在排隊的乘客">🧍 <b>0</b></span>
      <div class="bgtools"><button class="bgturn" aria-label="轉向"><span>🔄</span><b>2</b><small>轉向</small></button><button class="bgplus" aria-label="加一個候車格"><span>🅿️</span><b>1</b><small>加格</small></button></div></div>`;
  app.appendChild(scr);
  const stage = $('.bgstage', scr), cv = $('.bgcv', scr), ov = $('.bgov', scr);
  let ctx = cv.getContext('2d');
  const leftEl = $('.bgleft b', scr), plusBtn = $('.bgplus', scr), turnBtn = $('.bgturn', scr), lvEl = $('.bglv b', scr), tierEl = $('.bgtier', scr);
  let G = null, sc = 1, ox = 0, oy = 0, raf = 0, last = 0;

  // ---------- 版面(世界座標):上面排隊的人龍、中間候車格、下面停車場 ----------
  const TW = BUS_LW + 1.4, QH = 4.5, SH = 2.4, LX = 0.7, LY = QH + SH + 0.55, TH = LY + BUS_LH + 0.5, SLOTS_MAX = 7;
  function layout() {
    const r = stage.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    sc = Math.min(cv.width / TW, cv.height / TH);
    ox = (cv.width - TW * sc) / 2; oy = (cv.height - TH * sc) / 2;
  }
  const slotX = k => 0.55 + (k + 0.5) * (TW - 1.1) / SLOTS_MAX;
  const slotY = () => QH + SH / 2 + 0.05;
  const ringL = 0.33, ringR = TW - 0.33, ringT = LY - 0.3, ringB = LY + BUS_LH + 0.3;
  const wx = b => LX + b.x, wy = b => LY + b.y; // 停車場座標 → 世界座標

  // 排隊的人龍:倒過來的 U 字形走道,排頭在左下角(靠近候車格)
  const lane = (() => {
    const pts = [], x0 = 1.05, x1 = TW - 1.05, yB = QH - 0.35, yA = 1.55, rx = (x1 - x0) / 2, ry = 1.15, cx = (x0 + x1) / 2;
    for (let y = yB; y > yA; y -= 0.1) pts.push([x0, y]);
    for (let t = Math.PI; t <= Math.PI * 2 + 0.001; t += 0.03) pts.push([cx + Math.cos(t) * rx, yA + Math.sin(t) * ry]);
    for (let y = yA; y <= yB; y += 0.1) pts.push([x1, y]);
    const acc = [0];
    for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    return { pts, acc, len: acc[acc.length - 1] };
  })();
  function laneAt(s) { // 走道上距離起點 s 的位置與方向
    const { pts, acc } = lane;
    let i = 1;
    while (i < acc.length - 1 && acc[i] < s) i++;
    const u = (s - acc[i - 1]) / Math.max(1e-6, acc[i] - acc[i - 1]), [ax, ay] = pts[i - 1], [bx, by] = pts[i];
    return [ax + (bx - ax) * u, ay + (by - ay) * u, Math.atan2(by - ay, bx - ax)];
  }
  const PER_ROW = 3, ROW_GAP = 0.3;
  function queuePos(i) { // 第 i 個排隊的人站在哪裡(走道上三個人並排)
    const row = Math.floor(i / PER_ROW), k = i % PER_ROW, [x, y, a] = laneAt(Math.min(lane.len, 0.15 + row * ROW_GAP));
    const side = (k - 1) * 0.29 + (((i * 37) % 7) - 3) * 0.012;
    return [x - Math.sin(a) * side, y + Math.cos(a) * side];
  }
  const laneCap = Math.floor(lane.len / ROW_GAP) * PER_ROW;

  // ---------- 開始一關 ----------
  function start(L) {
    level = L;
    store.set('busLevel', L);
    const lv = busLevel(L);
    G = { ...lv, level: L, queue: lv.queue.slice(), qid: lv.queue.map((_, i) => L * 1000 + i), state: 'play', walkers: [], slotOf: new Array(SLOTS_MAX).fill(null), plusUsed: false, boardCd: 0.6, endT: 0, turns: 2, turning: false, revealT: 0 };
    G.buses = lv.buses.map(b => ({ ...b, st: 'lot', boarded: 0, incoming: 0, anim: null, shake: 0, px: LX + b.x, py: LY + b.y, ang: b.a, scale: 1 }));
    layout();
    revealFree(false); // 一開始就沒被擋住的神秘車,直接顯示顏色
    lvEl.textContent = L;
    tierEl.textContent = lv.tier;
    tierEl.dataset.t = lv.tier;
    updTools();
    ov.className = 'bgov';
    updBar();
  }
  const updBar = () => { leftEl.textContent = G.queue.length + G.walkers.length; };
  const lotBuses = () => G.buses.filter(o => o.st === 'lot');

  // ---------- 動畫:沿著路徑點開車 ----------
  function drive(b, pts, speed, onEnd, endScale) {
    b.anim = { pts, i: 0, speed, onEnd, endScale: endScale == null ? b.scale : endScale, startScale: b.scale, total: 0, done: 0 };
    let px = b.px, py = b.py;
    pts.forEach(([x, y]) => { b.anim.total += Math.hypot(x - px, y - py); px = x; py = y; });
  }
  const lerpAng = (a, b, t) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * t; };
  function stepAnim(b, dt) {
    const a = b.anim;
    let move = a.speed * dt;
    while (move > 0 && a.i < a.pts.length) {
      const [tx, ty] = a.pts[a.i], dx = tx - b.px, dy = ty - b.py, d = Math.hypot(dx, dy);
      if (d > 0.001 && !a.keepAng) b.ang = lerpAng(b.ang, Math.atan2(dy, dx), Math.min(1, dt * 12));
      if (d <= move) { b.px = tx; b.py = ty; move -= d; a.done += d; a.i++; }
      else { b.px += dx / d * move; b.py += dy / d * move; a.done += move; move = 0; }
    }
    b.scale = a.startScale + (a.endScale - a.startScale) * Math.min(1, a.done / Math.max(0.001, a.total));
    if (a.i >= a.pts.length) { b.anim = null; if (a.onEnd) a.onEnd(); }
  }

  // ---------- 點公車:往箭頭方向直直開;撞到車就彈回來 ----------
  function tap(b) {
    if (G.state !== 'play' || b.st !== 'lot' || b.anim || b.spin) return;
    const hit = busFirstHit(b, b.a, lotBuses());
    const ca = Math.cos(b.a), sa = Math.sin(b.a), x0 = b.px, y0 = b.py;
    if (hit) {
      const d = hit.d + 0.06;
      drive(b, [[x0 + ca * d, y0 + sa * d], [x0, y0]], 12, null);
      b.anim.keepAng = true;
      setTimeout(() => { hit.o.shake = 0.35; beep(140, 0.12, 'square', 0.1); buzz(30); }, d / 12 * 1000);
      return;
    }
    const k = G.slotOf.findIndex((s, i) => i < G.slots && s == null);
    if (k < 0) { b.shake = 0.35; toast('候車格滿了!等公車載滿開走'); beep(180, 0.15, 'square', 0.08); return; }
    G.slotOf[k] = b;
    b.st = 'go';
    b.slot = k;
    if (b.hid) { b.hid = false; b.reveal = 0.6; }
    SFX.tap();
    beep(330, 0.12, 'sawtooth', 0.05);
    // 先直直開出停車場,再沿著停車場外圍繞到上面,開進候車格
    let s = 0;
    while (!busOutside(b.x + ca * s, b.y + sa * s, b.len / 2 + 0.15) && s < 40) s += 0.1;
    const ex = x0 + ca * s, ey = y0 + sa * s, pts = [[ex, ey]];
    const sx = slotX(k), top = [sx, ringT];
    const outT = b.y + sa * s < 0, outB = b.y + sa * s > BUS_LH, outL = b.x + ca * s < 0;
    if (outT) pts.push([Math.max(ringL, Math.min(ringR, ex)), ringT]);
    else if (outB) { const side = ex < TW / 2 ? ringL : ringR; pts.push([ex, ringB], [side, ringB], [side, ringT]); }
    else { const side = outL ? ringL : ringR; pts.push([side, ey], [side, ringT]); }
    pts.push(top, [sx, slotY()]);
    drive(b, pts, 14, () => { b.st = 'slot'; b.ang = -Math.PI / 2; beep(520, 0.08, 'triangle', 0.08); }, 0.86);
  }

  // ---------- 道具:轉向、加一格 ----------
  function updTools() {
    $('b', turnBtn).textContent = G.turns;
    turnBtn.disabled = !G.turns;
    turnBtn.classList.toggle('on', G.turning);
    stage.classList.toggle('turning', G.turning);
    $('b', plusBtn).textContent = G.plusUsed ? 0 : 1;
    plusBtn.disabled = G.plusUsed;
  }
  function turnBus(b) { // 公車調頭:車頭變車尾,往反方向開
    if (G.state !== 'play' || b.st !== 'lot' || b.anim || !G.turns) return;
    G.turns--;
    G.turning = false;
    const from = b.ang;
    b.a = (b.a + Math.PI) % (Math.PI * 2);
    b.spin = { from, to: from + Math.PI, t: 0 };
    SFX.good(); beep(480, 0.08, 'triangle', 0.1);
    updTools();
  }
  function addSlot() {
    if (G.plusUsed || G.slots >= SLOTS_MAX) return false;
    G.plusUsed = true;
    G.slots++;
    updTools();
    SFX.good();
    return true;
  }

  // ---------- 每一幀 ----------
  function revealFree(flash) { // 前面沒有被擋住的「?」公車,翻開顏色
    const lot = lotBuses();
    lot.forEach(b => {
      if (b.hid && !busFirstHit(b, b.a, lot)) { b.hid = false; if (flash) { b.reveal = 0.6; beep(760, 0.08, 'sine', 0.08); } }
    });
  }
  function update(dt) {
    if (G.state === 'play' && (G.revealT += dt) > 0.2) { G.revealT = 0; revealFree(true); }
    G.buses.forEach(b => {
      if (b.spin) { b.spin.t += dt / 0.35; const u = Math.min(1, b.spin.t), e = 1 - (1 - u) ** 3; b.ang = b.spin.from + (b.spin.to - b.spin.from) * e; if (u >= 1) { b.ang = b.a; b.spin = null; } }
      if (b.anim) stepAnim(b, dt);
      else if (b.st === 'slot') b.px += (slotX(b.slot) - b.px) * Math.min(1, dt * 8);
      if (b.shake > 0) b.shake = Math.max(0, b.shake - dt);
      if (b.reveal > 0) b.reveal = Math.max(0, b.reveal - dt);
    });
    // 乘客上車
    G.walkers = G.walkers.filter(w => {
      w.t += dt / 0.32;
      if (w.t < 1) return true;
      w.bus.incoming--; w.bus.boarded++; w.bus.pop = 0.18;
      beep(700 + w.bus.boarded * 40, 0.04, 'sine', 0.05);
      return false;
    });
    G.buses.forEach(b => { if (b.pop > 0) b.pop = Math.max(0, b.pop - dt); });
    updBar();
    if (G.state === 'play' && G.queue.length) {
      G.boardCd -= dt;
      if (G.boardCd <= 0) {
        const c = G.queue[0];
        const bus = G.slotOf.find((b, i) => i < G.slots && b && b.st === 'slot' && b.c === c && b.boarded + b.incoming < b.cap);
        if (bus) {
          const pid = G.qid.shift();
          const [qx, qy] = queuePos(0);
          G.queue.shift();
          bus.incoming++;
          G.walkers.push({ c, bus, t: 0, fx: qx, fy: qy, id: pid });
          G.boardCd = 0.11;
        }
      }
    }
    // 坐滿就開走(往上開走、慢慢變小消失)
    G.buses.forEach(b => {
      if (b.st === 'slot' && b.boarded >= b.cap && !b.incoming) {
        b.st = 'leave';
        G.slotOf[b.slot] = null;
        beep(260, 0.25, 'sawtooth', 0.05); beep(390, 0.2, 'triangle', 0.08, 0.1);
        drive(b, [[b.px, b.py - 0.3], [b.px + (b.slot < SLOTS_MAX / 2 ? -1 : 1) * 2.2, QH - 1.2]], 9, () => { b.st = 'gone'; }, 0.2);
      }
    });
    if (G.state === 'play') {
      if (!G.queue.length && !G.walkers.length && G.buses.every(b => b.st === 'gone')) end(true);
      else if (G.queue.length && !G.walkers.length) {
        const parked = G.slotOf.slice(0, G.slots);
        const stuck = parked.every(b => b && b.st === 'slot') && !parked.some(b => b.c === G.queue[0] && b.boarded + b.incoming < b.cap);
        G.endT = stuck ? G.endT + dt : 0;
        if (G.endT > 0.7) end(false);
      }
    }
  }
  function end(win) {
    G.state = win ? 'win' : 'lose';
    if (win) {
      store.set('busMax', Math.max(realMax(), level + 1));
      SFX.win(); confetti(); buzz([60, 60, 120]);
      ov.innerHTML = `<div class="bgcard"><div class="bgbig">${ui('popper')}</div><h2>第 ${level} 關 過關!</h2><p>開走了 ${G.buses.length} 台公車 · 載了 ${G.buses.reduce((t, b) => t + b.cap, 0)} 位乘客</p>
        <button class="btn big green bgnext"><span class="bi">▶</span><span class="bt">下一關</span></button><button class="btn white sm bgagain">再玩一次</button></div>`;
    } else {
      SFX.bad(); buzz([100, 60, 160]);
      ov.innerHTML = `<div class="bgcard lose"><div class="bgbig">😵</div><h2>候車格塞滿了!</h2><p>排頭的乘客沒有車可以上。想想哪台公車要先開出來</p>
        ${G.plusUsed ? '' : '<button class="btn big blue bgrescue"><span class="bi">🅿️</span><span class="bt">加一個候車格繼續</span></button>'}
        <button class="btn big orange bgagain"><span class="bi">↻</span><span class="bt">重新挑戰</span></button></div>`;
    }
    setTimeout(() => ov.classList.add('on'), win ? 700 : 300);
  }

  // ---------- 畫面 ----------
  const rr = (x, y, w, h, r) => { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); };
  function shade(hex, f) { const v = parseInt(hex.slice(1), 16), ch = k => { const x = (v >> k) & 255; return Math.round(f > 0 ? x + (255 - x) * f : x * (1 + f)); }; return `rgb(${ch(16)},${ch(8)},${ch(0)})`; }
  const blob = (x, y, rx, ry, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); };
  function drawPerson(x, y, c, s, now, k, id) {
    const bob = Math.abs(Math.sin(now / 260 + k * 0.7)) * 0.02;
    blob(x, y + 0.02 * s, 0.12 * s, 0.045 * s, 'rgba(40,50,70,.22)');
    if (BUS_PEOPLE.ready && BUS_PEOPLE.base.length) {
      const lk = busLook(id == null ? k : id), sp = busPerson(c, lk.pose, lk.hv, lk.sv, lk.pv);
      const h = 0.6 * s * lk.sz, w = sp.width / sp.height * h;
      ctx.drawImage(sp, x - w / 2, y + 0.03 * s - h - bob, w, h);
      return;
    }
    const col = BUS_COLORS[c];
    ctx.fillStyle = col; rr(x - 0.09 * s, y - 0.32 * s - bob, 0.18 * s, 0.3 * s, 0.08 * s); ctx.fill();
    blob(x, y - 0.38 * s - bob, 0.08 * s, 0.08 * s, '#ffd9b3');
  }
  function foot(b, lift, grow) { // 公車底面(在 lift 高度):目前的位置、角度、縮放
    const L = b.len + grow * 2, Wd = BUS_WID + grow * 2, sh = b.shake ? Math.sin(performance.now() / 18) * 0.06 * (b.shake / 0.35) : 0;
    ctx.save();
    ctx.translate(b.px + sh, b.py - lift * b.scale);
    ctx.rotate(b.ang);
    ctx.scale(b.scale, b.scale);
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(-L / 2, -Wd / 2, L, Wd, 0.2); else ctx.rect(-L / 2, -Wd / 2, L, Wd);
    return [L, Wd];
  }
  function drawBus(b, now) {
    const col = b.hid ? '#a3a9b5' : BUS_COLORS[b.c], H3 = 0.36, pop = b.pop ? 1 + b.pop * 0.25 : 1;
    if (pop !== 1) { ctx.save(); ctx.translate(b.px, b.py); ctx.scale(pop, pop); ctx.translate(-b.px, -b.py); }
    // 影子(柔和、往右下)
    ctx.save(); ctx.translate(0.08 * b.scale, 0.12 * b.scale); foot(b, 0, 0.06); ctx.fillStyle = 'rgba(40,50,75,.22)'; ctx.fill(); ctx.restore(); ctx.restore();
    // 輪子
    const [L, Wd] = foot(b, 0.01, 0); ctx.fillStyle = '#1c1f26';
    [[-L / 2 + 0.22, -Wd / 2 - 0.03], [L / 2 - 0.4, -Wd / 2 - 0.03], [-L / 2 + 0.22, Wd / 2 - 0.06], [L / 2 - 0.4, Wd / 2 - 0.06]].forEach(([x, y]) => { rr(x, y, 0.18, 0.09, 0.04); ctx.fill(); });
    ctx.restore();
    // 車身側面:下裙 → 車身 → 車窗玻璃 → 上緣
    const N = 9;
    for (let i = 0; i <= N; i++) {
      const f = i / N;
      foot(b, f * H3, 0);
      ctx.fillStyle = f < 0.15 ? shade(col, -0.5) : f < 0.45 ? shade(col, -0.18) : f < 0.85 ? (f < 0.55 ? '#1d2a3c' : '#2c4462') : shade(col, -0.06);
      ctx.fill();
      ctx.restore();
    }
    // 車頂
    foot(b, H3, 0);
    const rg = ctx.createLinearGradient(-L / 2, -Wd / 2, L / 2, Wd / 2);
    rg.addColorStop(0, shade(col, 0.3)); rg.addColorStop(1, shade(col, 0));
    ctx.fillStyle = rg; ctx.fill();
    ctx.strokeStyle = shade(col, -0.25); ctx.lineWidth = 0.035; ctx.stroke();
    if (b.reveal) { ctx.fillStyle = `rgba(255,255,255,${b.reveal})`; ctx.fill(); }
    ctx.fillStyle = '#1d2a3c'; // 前擋風玻璃
    rr(L / 2 - 0.2, -Wd / 2 + 0.07, 0.14, Wd - 0.14, 0.06); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.fillRect(L / 2 - 0.17, -Wd / 2 + 0.11, 0.03, Wd - 0.22);
    ctx.fillStyle = 'rgba(255,255,255,.4)'; // 車頂邊的亮線
    rr(-L / 2 + 0.14, -Wd / 2 + 0.05, L - 0.4, 0.045, 0.02); ctx.fill();
    if (b.st === 'lot' || b.st === 'go') {
      if (b.hid) {
        ctx.fillStyle = '#fff'; ctx.font = '900 0.46px Fredoka, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.save(); ctx.rotate(-b.ang); ctx.fillText('?', 0, 0.02); ctx.restore();
      } else { // 車頂的白色箭頭
        const ax = -0.05, s2 = b.len > 1.8 ? 1.1 : 0.95;
        ctx.save(); ctx.translate(ax, 0); ctx.scale(s2, s2);
        ctx.beginPath(); ctx.moveTo(0.27, 0); ctx.lineTo(-0.02, -0.21); ctx.lineTo(-0.02, -0.08); ctx.lineTo(-0.26, -0.08); ctx.lineTo(-0.26, 0.08); ctx.lineTo(-0.02, 0.08); ctx.lineTo(-0.02, 0.21); ctx.closePath();
        ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.save(); ctx.translate(0.02, 0.03); ctx.fill(); ctx.restore();
        ctx.fillStyle = '#fff'; ctx.fill();
        ctx.restore();
      }
    } else { // 候車中:座位上的人頭
      const n = b.cap, cols = n / 2, gx = (L - 0.55) / cols;
      for (let i = 0; i < n; i++) {
        const sx = -L / 2 + 0.25 + (i % cols) * gx + gx / 2, sy = i < cols ? -0.15 : 0.15;
        if (i < b.boarded) { blob(sx, sy, 0.1, 0.1, shade(col, 0.55)); blob(sx - 0.03, sy - 0.03, 0.04, 0.04, 'rgba(255,255,255,.7)'); }
        else blob(sx, sy, 0.085, 0.085, 'rgba(0,0,0,.2)');
      }
    }
    ctx.restore();
    if (pop !== 1) ctx.restore();
  }
  function drawLamp(x, y) {
    blob(x + 0.05, y + 0.03, 0.12, 0.05, 'rgba(40,50,70,.2)');
    ctx.fillStyle = '#9aa3b2'; rr(x - 0.04, y - 1.05, 0.08, 1.05, 0.03); ctx.fill();
    ctx.fillStyle = '#7d8798'; rr(x - 0.04, y - 1.08, 0.36, 0.07, 0.03); ctx.fill();
    blob(x + 0.3, y - 1.0, 0.09, 0.05, '#fff3c4');
  }
  function drawGround(lamps) { // 地面:人龍的走道(白色寬帶子)、路燈、候車格、停車場
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); lane.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.strokeStyle = '#d4d9e2'; ctx.lineWidth = 1.18; ctx.stroke();
    ctx.strokeStyle = '#f8f9fb'; ctx.lineWidth = 1.02; ctx.stroke();
    if (lamps) { drawLamp(0.4, QH + 0.05); drawLamp(TW - 0.75, QH + 0.05); }
    // 候車格:深灰色的長條,裡面一格一格;還沒開的格子顯示「+」
    ctx.fillStyle = '#c5cbd5'; rr(0.25, QH + 0.12, TW - 0.5, SH, 0.3); ctx.fill();
    ctx.fillStyle = '#5a6170'; rr(0.25, QH + 0.05, TW - 0.5, SH, 0.3); ctx.fill();
    for (let k = 0; k < SLOTS_MAX; k++) {
      const x = slotX(k), w = (TW - 1.1) / SLOTS_MAX - 0.14, y = QH + 0.25, h = SH - 0.4;
      if (k < G.slots) {
        ctx.fillStyle = '#464c58'; rr(x - w / 2, y, w, h, 0.16); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 0.03; ctx.stroke();
      } else {
        ctx.fillStyle = '#525866'; rr(x - w / 2, y, w, h, 0.16); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.1)'; ctx.setLineDash([0.12, 0.09]); ctx.lineWidth = 0.035; ctx.stroke(); ctx.setLineDash([]);
        const canBuy = !G.plusUsed && k === G.slots;
        blob(x, y + h / 2, 0.26, 0.26, canBuy ? '#2eaa4f' : '#6a7180');
        ctx.fillStyle = '#fff'; ctx.font = '900 0.38px Fredoka, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(canBuy ? '+' : '🔒', x, y + h / 2 + 0.02);
      }
    }
    // 停車場的範圍
    ctx.fillStyle = 'rgba(160,170,190,.13)'; rr(LX - 0.25, LY - 0.25, BUS_LW + 0.5, BUS_LH + 0.5, 0.4); ctx.fill();
  }
  function paintGround(c, x, y, w, h) { // 3D 版:把地面畫在遊戲台的貼圖上(不畫路燈,路燈是 3D 模型)
    const keep = ctx;
    ctx = c;
    const g = c.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, '#dde3ec'); g.addColorStop(1, '#d2d9e3');
    c.fillStyle = g; c.fillRect(x, y, w, h);
    c.fillStyle = '#b9c2cf'; rr(LX - 0.3, LY - 0.3, BUS_LW + 0.6, BUS_LH + 0.6, 0.45); c.fill(); // 停車場的柏油
    c.strokeStyle = 'rgba(255,255,255,.28)'; c.lineWidth = 0.03; c.setLineDash([0.18, 0.14]);
    for (let gx = LX + 1.2; gx < LX + BUS_LW; gx += 1.2) { c.beginPath(); c.moveTo(gx, LY - 0.1); c.lineTo(gx, LY + BUS_LH + 0.1); c.stroke(); }
    for (let gy = LY + 1.2; gy < LY + BUS_LH; gy += 1.2) { c.beginPath(); c.moveTo(LX - 0.1, gy); c.lineTo(LX + BUS_LW + 0.1, gy); c.stroke(); }
    c.setLineDash([]);
    c.strokeStyle = '#ffd23f'; c.lineWidth = 0.07; rr(LX - 0.3, LY - 0.3, BUS_LW + 0.6, BUS_LH + 0.6, 0.45); c.stroke(); // 黃色的邊線
    drawGround(false);
    ctx = keep;
  }
  function draw(now) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const bg = ctx.createLinearGradient(0, 0, 0, cv.height);
    bg.addColorStop(0, '#eef1f6'); bg.addColorStop(1, '#e2e6ee');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.setTransform(sc, 0, 0, sc, ox, oy);
    drawGround(true);
    // 排隊的人(後面的先畫,前面的蓋在上面);太多的話顯示「+N」
    const vis = Math.min(G.queue.length, laneCap);
    const ppl = [];
    for (let i = 0; i < vis; i++) ppl.push([i, ...queuePos(i)]);
    ppl.sort((p, q) => p[2] - q[2]).forEach(([i, x, y]) => drawPerson(x, y, G.queue[i], 1, now, i, G.qid[i]));
    if (G.queue.length > vis) { ctx.fillStyle = '#5a6170'; ctx.font = '900 0.36px Fredoka, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(`+${G.queue.length - vis}`, TW - 1.05, QH - 0.05); }
    // 公車:由遠到近畫
    G.buses.filter(b => b.st !== 'gone').sort((p, q) => p.py - q.py).forEach(b => {
      if (b.st === 'leave') { ctx.globalAlpha = Math.max(0, Math.min(1, b.scale * 2 - 0.3)); drawBus(b, now); ctx.globalAlpha = 1; }
      else drawBus(b, now);
    });
    G.walkers.forEach((w, k) => {
      const tx = w.bus.px, ty = w.bus.py - 0.3, u = w.t;
      drawPerson(w.fx + (tx - w.fx) * u, w.fy + (ty - w.fy) * u - Math.sin(u * Math.PI) * 0.35, w.c, 1 - u * 0.35, now, k, w.id);
    });
  }
  let g3 = null; // 3D 畫面(舊手機、沒網路載入失敗就用 2D)
  glbLoad('assets/bus.glb').then(L => {
    if (!cv.isConnected) return;
    g3 = busCreate3D(L, stage, { TW, TH, LY, lamps: [[0.4, QH + 0.05], [TW - 0.75, QH + 0.05]], G: () => G, queuePos, laneCap, shade, paintGround, boardKey: () => (G ? G.slots + ',' + G.plusUsed : '') });
    stage.classList.add('g3');
  }).catch(e => console.warn('公車 3D 畫面載入失敗,改用 2D', e));
  function frame(now) {
    if (!cv.isConnected) { if (g3) g3.dispose(); return; }
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    if (G) { update(dt); if (g3) g3.render(now); else draw(now); }
    raf = requestAnimationFrame(frame);
  }

  // ---------- 操作 ----------
  cv.addEventListener('pointerdown', e => {
    if (!G) return;
    e.preventDefault();
    let probes; // [x, y, 往上偏移]:2D 時車頂畫在上面一點;3D 時是車頂、車身、地面三個高度穿過的位置
    if (g3) probes = g3.probes(e.clientX, e.clientY).map(([px, py]) => [px, py, 0]);
    else {
      const r = cv.getBoundingClientRect(), dpr = cv.width / r.width;
      const px = ((e.clientX - r.left) * dpr - ox) / sc, py = ((e.clientY - r.top) * dpr - oy) / sc;
      probes = [[px, py, 0.36], [px, py, 0.18], [px, py, 0]];
    }
    const [x, y] = probes[2];
    // 點到還沒開的「+」候車格
    if (G.state === 'play' && !G.plusUsed && G.slots < SLOTS_MAX) {
      const sxp = slotX(G.slots);
      if (Math.abs(x - sxp) < 0.6 && y > QH && y < QH + SH) { addSlot(); return; }
    }
    // 公車有高度:車頂畫在上面一點。重疊時以畫在最前面(y 最大)的那台為準
    const inBus = (b, [x, y, lift]) => { const dx = x - b.px, dy = y + lift - b.py, c = Math.cos(-b.ang), s = Math.sin(-b.ang), lx = dx * c - dy * s, ly = dx * s + dy * c; return Math.abs(lx) <= b.len / 2 + 0.06 && Math.abs(ly) <= BUS_WID / 2 + 0.06; };
    const cand = lotBuses().filter(b => probes.some(p => inBus(b, p))).sort((p, q) => q.py - p.py);
    const b = cand[0];
    if (G.turning) {
      if (b) turnBus(b); else { G.turning = false; updTools(); }
      return;
    }
    if (b) tap(b);
  });
  turnBtn.addEventListener('click', () => { if (G && G.state === 'play' && G.turns) { G.turning = !G.turning; updTools(); if (G.turning) toast('點一台公車讓它調頭'); } });
  plusBtn.addEventListener('click', () => { if (G && G.state === 'play') addSlot(); });
  $('.bgback', scr).addEventListener('click', () => { cancelAnimationFrame(raf); home(); });
  $('.bgretry', scr).addEventListener('click', () => { if (G) start(level); });
  ov.addEventListener('click', e => {
    if (e.target.closest('.bgnext')) start(level + 1);
    else if (e.target.closest('.bgagain')) start(level);
    else if (e.target.closest('.bgrescue')) { if (addSlot()) { G.state = 'play'; G.endT = 0; ov.className = 'bgov'; } }
    else if (e.target.closest('.bgprev')) { level = Math.max(1, level - 1); showMenu(); }
    else if (e.target.closest('.bgnextlv')) { level = Math.min(maxLv(), level + 1); showMenu(); }
    else if (e.target.closest('.bggo')) start(level);
    else if (e.target.closest('.bgkey')) askKey();
    else if (e.target.closest('.bgkeyok')) tryKey();
    else if (e.target.closest('.bgjumpgo')) jumpTo();
  });
  ov.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    if (e.target.closest('.bgkeyin')) tryKey();
    else if (e.target.closest('.bgjump')) jumpTo();
  });
  function askKey() { // 跳出密碼輸入
    const b = $('.bgkey', ov);
    if (!b) return;
    b.outerHTML = '<div class="bgkeyrow"><input class="bgkeyin" type="password" inputmode="numeric" maxlength="8" placeholder="密碼" autocomplete="off"><button class="btn green sm bgkeyok">確定</button></div>';
    const inp = $('.bgkeyin', ov);
    if (inp) inp.focus();
  }
  function tryKey() {
    const inp = $('.bgkeyin', ov);
    if (!inp) return;
    if (inp.value.trim() === '0522') { store.set('busKey', true); SFX.win(); toast('🔓 已解鎖跳關!'); showMenu(); }
    else { inp.value = ''; inp.classList.remove('bad'); void inp.offsetWidth; inp.classList.add('bad'); SFX.bad(); buzz(80); }
  }
  function jumpTo() {
    const inp = $('.bgjump', ov);
    level = Math.max(1, Math.min(999, parseInt(inp && inp.value, 10) || 1));
    showMenu();
  }
  $('.bglv', scr).addEventListener('click', () => { if (G && G.state !== 'menu') showMenu(); }); // 點上面的「第 N 關」可以隨時回到選關畫面
  const ro = new ResizeObserver(() => { if (!cv.isConnected) return ro.disconnect(); if (G) layout(); });
  ro.observe(stage);

  function showMenu() { // 選關畫面:可以回去玩已經過的關卡
    level = Math.min(level, maxLv());
    if (!G || G.level !== level) start(level);
    G.state = 'menu';
    lvEl.textContent = level;
    ov.innerHTML = `<div class="bgcard"><div class="bgbig">${ui('bus')}</div><h2>公車大塞車</h2>
      <p>點公車,它會往箭頭的方向開出停車場(被擋住會彈回來),停進上面的候車格;排隊的乘客會坐上<b>同顏色</b>的公車!<br>候車格塞滿、又沒人能上車就輸了</p>
      <div class="bglvsel"><button class="bgprev" ${level <= 1 ? 'disabled' : ''}>‹</button><span>第 <b>${level}</b> 關<i class="bgtier" data-t="${G.tier}">${G.tier}</i></span><button class="bgnextlv" ${level >= maxLv() ? 'disabled' : ''}>›</button></div>
      ${unlocked() ? `<div class="bgjumprow"><input class="bgjump" type="number" inputmode="numeric" min="1" max="999" value="${level}" aria-label="跳到第幾關"><button class="btn white sm bgjumpgo">跳關</button></div>` : ''}
      <button class="btn big green bggo"><span class="bi">▶</span><span class="bt">開始</span></button>
      ${unlocked() ? '<small class="bgkeyst">🔓 已解鎖跳關</small>' : '<button class="bgkey" aria-label="輸入密碼">🔑 輸入密碼</button>'}</div>`;
    ov.classList.add('on');
  }
  showMenu(); // 直接開選關畫面(不要等 requestAnimationFrame,背景分頁時它會暫停)
  raf = requestAnimationFrame(t => { last = t; frame(t); });
}

/* =========================================================
   停車大師 🅿️(闖關 30 關 + 連線對戰「停車大對決」)
   世界座標:x 往右、y 往下,單位公尺;車子的角度 a:車頭朝 (cos a, sin a),往上是 -π/2
   ========================================================= */
const PK = { W: 18, H: 30, L: 4.4, CW: 1.9, WB: 2.7, STEER: 0.6, VF: 6, VR: 3.4 };
const PK_LEN = { Sedan: 4.4, Hatch: 3.8, Van: 4.6 };
// 卡車連結車:車頭(原點在車頭中心)+ 車廂(拖在後面)。車廂的轉軸(第五輪)在車頭後軸上,倒車的時候車廂會折刀
const PK_TRUCK = { CL: 4.2, CW: 2.4, WB: 3.2, STEER: 0.5, HITCH: 1.6, TC: 4.2, TL: 7.2, TW: 2.5, TAXLE: 5.0, MAXJ: 1.25 };
const PK_THEMES = { // 地面、線、外圍
  day: { ground: '#9aa3b1', line: '#ffffff', out: '#a6d78b', name: '白天' },
  school: { ground: '#8f9aa8', line: '#ffffff', out: '#b6e08f', name: '駕訓班' },
  garage: { ground: '#7d838e', line: '#ffd23f', out: '#5c626d', name: '地下室' },
  night: { ground: '#4c5466', line: '#e8ecff', out: '#33405a', name: '夜市' },
  street: { ground: '#868f9d', line: '#ffffff', out: '#cfd6df', name: '街道' },
};
// 100 關:版型、格子寬度(路邊停車是空位長度)、倒車入庫、障礙物和 KUSO 機關
// dark:停電只看得到車燈、inv:方向盤裝反、bananas:香蕉皮、bumps:減速丘、cones:三角錐、gate:格子門口兩個三角錐、st:從側邊出發
// (不放會動的東西,難度靠格子越來越窄)
const PK_PLAN = [
  { k: 'open', sw: 3.55, t: 'school', name: '第一次停車', tip: '搖桿指向要去的方向(上下左右是畫面的方向),再按住「前進」' },
  { k: 'open', sw: 3.19, side: 1, cones: 2, t: 'school', name: '右轉進格', tip: '先往前開,再把搖桿指向右邊' },
  { k: 'row', sw: 2.92, cones: 2, t: 'day', name: '兩台車中間', tip: '車子要整台在白線裡面才算' },
  { k: 'row', sw: 2.79, cones: 4, gate: 1, t: 'day', name: '三角錐陣', tip: '格子門口有三角錐,撞飛會扣時間' },
  { k: 'row', sw: 2.92, rev: 1, t: 'school', name: '倒車入庫', tip: '考駕照!車頭要朝外;搖桿指向格子,按「倒車」往那邊倒進去' },
  { k: 'row', sw: 2.69, bananas: 3, gate: 1, t: 'day', name: '香蕉皮警報', tip: '壓到香蕉皮會轉圈圈 🍌' },
  { k: 'double', sw: 2.74, cones: 3, t: 'day', name: '繞一圈', tip: '格子在花台那排的另一邊,要繞過去' },
  { k: 'row', sw: 2.65, gate: 1, st: 1, t: 'day', name: '直排 窄門 窄格', tip: '格子寬 2.65 公尺(車寬 1.9)', cones: 1 },
  { k: 'parallel', gap: 6.4, cones: 2, bumps: 2, t: 'street', name: '路邊停車', tip: '黃黑條紋是減速丘,開太快會彈起來' },
  { k: 'angled', sw: 2.65, t: 'day', name: '斜格 窄格', tip: '格子寬 2.65 公尺(車寬 1.9)', cones: 1 },
  { k: 'garage', sw: 2.61, cones: 2, t: 'garage', name: '地下停車場', tip: '柱子很硬,不要撞到' },
  { k: 'row', sw: 2.65, cones: 3, t: 'day', name: '直排 窄格', tip: '格子寬 2.65 公尺(車寬 1.9)' },
  { k: 'double', sw: 2.56, bananas: 2, st: 1, t: 'day', name: '雙排 香蕉 窄格', tip: '格子寬 2.56 公尺(車寬 1.9),小心香蕉皮', cones: 1 },
  { k: 'row', sw: 2.52, rev: 1, cones: 5, gate: 1, t: 'school', name: '教練在看', tip: '倒車入庫+三角錐門,教練皺眉中' },
  { k: 'parallel', gap: 6.03, cones: 3, t: 'night', name: '路邊 標準位', tip: '空位長 6.0 公尺(車長 4.4)' },
  { k: 'angled', sw: 2.56, gate: 1, t: 'day', name: '斜格 窄門 窄格', tip: '格子寬 2.56 公尺(車寬 1.9)', cones: 1 },
  { k: 'row', sw: 2.61, dark: 1, cones: 2, t: 'night', name: '停電了!', tip: '整個停車場停電,只看得到車燈照到的地方' },
  { k: 'garage', sw: 2.52, rev: 1, cones: 2, t: 'garage', name: '柱子好多', tip: '倒車停進柱子旁邊' },
  { k: 'double', sw: 2.47, crooked: 1, cones: 3, st: 1, t: 'day', name: '誰停歪了', tip: '旁邊的車都停得歪七扭八…' },
  { k: 'row', sw: 2.56, inv: 1, cones: 2, t: 'school', name: '方向盤裝反了', tip: 'KUSO!這台車左右是相反的' },
  { k: 'parallel', gap: 5.8, bananas: 3, cones: 2, t: 'street', name: '香蕉人行道', tip: '路邊怎麼一堆香蕉皮' },
  { k: 'row', sw: 2.43, gate: 1, st: 1, t: 'day', name: '直排 窄門 超窄格', tip: '格子寬 2.43 公尺(車寬 1.9)', cones: 2 },
  { k: 'double', sw: 2.47, cones: 3, t: 'day', name: '雙排 超窄格', tip: '格子寬 2.47 公尺(車寬 1.9)' },
  { k: 'garage', sw: 2.43, gate: 1, t: 'garage', name: '地下室 窄門 超窄格', tip: '格子寬 2.43 公尺(車寬 1.9)', cones: 1 },
  { k: 'angled', sw: 2.47, bumps: 2, t: 'day', name: '斜格 減速丘 超窄格', tip: '格子寬 2.47 公尺(車寬 1.9),減速丘慢慢過', cones: 1 },
  { k: 'double', sw: 2.4, rev: 1, bananas: 2, cones: 2, t: 'day', name: '倒車大師', tip: '倒車入庫,而且要繞一圈' },
  { k: 'parallel', gap: 5.73, cones: 3, t: 'night', name: '路邊 窄位', tip: '空位長 5.7 公尺(車長 4.4)' },
  { k: 'angled', sw: 2.47, rev: 1, cones: 3, t: 'school', name: '斜格 倒車 超窄格', tip: '格子寬 2.47 公尺(車寬 1.9),倒車入庫' },
  { k: 'garage', sw: 2.43, dark: 1, cones: 2, t: 'garage', name: '地下室停電', tip: '地下室一片黑…靠車燈找格子' },
  { k: 'parallel', gap: 5.58, cones: 4, t: 'night', name: '路邊 窄位', tip: '空位長 5.6 公尺(車長 4.4)' },
  { k: 'row', sw: 2.4, inv: 1, gate: 1, cones: 3, t: 'school', name: '反向駕訓班', tip: '方向盤又裝反了,教練不知道' },
  { k: 'double', sw: 2.38, bumps: 2, st: 1, t: 'day', name: '雙排 香蕉·減速丘 超窄格', tip: '格子寬 2.38 公尺(車寬 1.9),小心香蕉皮,減速丘慢慢過', cones: 2, bananas: 1 },
  { k: 'garage', sw: 2.36, rev: 1, cones: 4, gate: 1, t: 'garage', name: '柱子+三角錐', tip: '地下室工程中' },
  { k: 'angled', sw: 2.43, t: 'day', name: '斜格 超窄格', tip: '格子寬 2.43 公尺(車寬 1.9)', cones: 2 },
  { k: 'double', sw: 2.33, crooked: 1, st: 1, t: 'day', name: '雙排 歪車 針孔格', tip: '格子寬 2.33 公尺(車寬 1.9)', cones: 2 },
  { k: 'parallel', gap: 5.46, bananas: 2, cones: 3, t: 'night', name: '路邊 香蕉 針孔位', tip: '空位長 5.5 公尺(車長 4.4),小心香蕉皮' },
  { k: 'row', sw: 2.33, gate: 1, t: 'day', name: '直排 窄門 針孔格', tip: '格子寬 2.33 公尺(車寬 1.9)', cones: 2 },
  { k: 'garage', sw: 2.33, dark: 1, rev: 1, t: 'garage', name: '停電倒車', tip: '黑漆漆的還要倒車入庫…' },
  { k: 'double', sw: 2.33, cones: 4, t: 'day', name: '雙排 香蕉 針孔格', tip: '格子寬 2.33 公尺(車寬 1.9),小心香蕉皮', bananas: 1 },
  { k: 'row', sw: 2.31, rev: 1, crooked: 1, cones: 6, gate: 1, t: 'school', name: '駕照魔王考', tip: '過了這關直接發駕照' },
  { k: 'angled', sw: 2.36, inv: 1, t: 'day', name: '斜格 反向 超窄格', tip: '格子寬 2.36 公尺(車寬 1.9),方向盤裝反', cones: 1 },
  { k: 'garage', sw: 2.29, bananas: 2, gate: 1, st: 1, t: 'garage', name: '地下室 香蕉·窄門 針孔格', tip: '格子寬 2.29 公尺(車寬 1.9),小心香蕉皮', cones: 1 },
  { k: 'parallel', gap: 5.43, bumps: 3, t: 'street', name: '路邊 減速丘 針孔位', tip: '空位長 5.4 公尺(車長 4.4),減速丘慢慢過', cones: 1 },
  { k: 'double', sw: 2.29, cones: 4, t: 'day', name: '雙排 香蕉 針孔格', tip: '格子寬 2.29 公尺(車寬 1.9),小心香蕉皮', bananas: 1 },
  { k: 'row', sw: 2.29, dark: 1, gate: 1, t: 'night', name: '直排 停電·窄門 針孔格', tip: '格子寬 2.29 公尺(車寬 1.9),停電看車燈', cones: 1 },
  { k: 'garage', sw: 2.27, inv: 1, rev: 1, cones: 3, t: 'garage', name: '反向地下城', tip: '方向盤相反還要倒車入庫,加油' },
  { k: 'double', sw: 2.27, rev: 1, crooked: 1, cones: 4, t: 'day', name: '雙排 倒車·香蕉 針孔格', tip: '格子寬 2.27 公尺(車寬 1.9),倒車入庫,小心香蕉皮', bananas: 1 },
  { k: 'angled', sw: 2.31, bananas: 3, t: 'day', name: '斜格 香蕉 針孔格', tip: '格子寬 2.31 公尺(車寬 1.9),小心香蕉皮', cones: 3 },
  { k: 'parallel', gap: 5.39, bananas: 3, t: 'night', name: '路邊 香蕉 針孔位', tip: '空位長 5.4 公尺(車長 4.4),小心香蕉皮', cones: 2 },
  { k: 'double', sw: 2.25, rev: 1, bananas: 3, cones: 6, t: 'day', name: '雙排 倒車·香蕉 針孔格', tip: '格子寬 2.25 公尺(車寬 1.9),倒車入庫,小心香蕉皮' },
  // ---- 第 51~100 關:單數關開卡車連結車(車頭拖著貨櫃,倒車會折刀),雙數關是更難的轎車 ----
  { k: 'dock', sw: 4.49, truck: 1, t: 'day', name: '第一次開卡車', tip: '卡車後面拖著貨櫃,車身超長!轉彎要轉大一點,停進最長的格子' },
  { k: 'double', sw: 2.24, bumps: 2, cones: 3, t: 'day', name: '雙排 減速丘 針孔格', tip: '格子寬 2.24 公尺(車寬 1.9),減速丘慢慢過' },
  { k: 'dock', sw: 4.15, truck: 1, cones: 2, t: 'day', name: '貨櫃碼頭', tip: '整台車(車頭加車廂)都要停進格子裡才算' },
  { k: 'garage', sw: 2.24, dark: 1, t: 'garage', name: '地下室 停電 針孔格', tip: '格子寬 2.24 公尺(車寬 1.9),停電看車燈', cones: 1 },
  { k: 'tpar', gap: 13.07, truck: 1, cones: 2, t: 'street', name: '路邊停卡車', tip: '卡車也要路邊停車,空位有 14 公尺長' },
  { k: 'angled', sw: 2.25, rev: 1, t: 'day', name: '斜格 倒車 針孔格', tip: '格子寬 2.25 公尺(車寬 1.9),倒車入庫', cones: 1 },
  { k: 'alley', sw: 4.32, truck: 1, t: 'day', name: '轉進小巷', tip: '貨櫃位在左邊,車身長,要先往右拉開再轉進去' },
  { k: 'parallel', gap: 5.31, bananas: 2, cones: 3, t: 'night', name: '路邊 香蕉 針孔位', tip: '空位長 5.3 公尺(車長 4.4),小心香蕉皮' },
  { k: 'dock', sw: 3.98, truck: 1, rev: 1, t: 'school', name: '倒車入庫:卡車版', tip: '貨櫃尾巴朝格子倒進去!倒車時要讓「車廂」對準,車頭會先偏一邊' },
  { k: 'row', sw: 2.24, inv: 1, rev: 1, gate: 1, cones: 4, t: 'school', name: '反向倒車考', tip: '方向盤裝反,還要倒車入庫' },
  { k: 'dock', sw: 3.98, truck: 1, bananas: 2, gate: 1, t: 'day', name: '香蕉滑倒大貨車', tip: '大卡車壓到香蕉皮也會轉圈圈' },
  { k: 'double', sw: 2.22, t: 'day', name: '雙排 香蕉 針孔格', tip: '格子寬 2.22 公尺(車寬 1.9),小心香蕉皮', cones: 3, bananas: 1 },
  { k: 'alley', sw: 3.98, truck: 1, rev: 1, t: 'night', name: '小巷倒貨櫃', tip: '往左邊的貨櫃位倒車,車廂先進去' },
  { k: 'garage', sw: 2.24, inv: 1, bananas: 2, gate: 1, t: 'garage', name: '反向地下道', tip: '左右反了,地上還有香蕉皮' },
  { k: 'tpar', gap: 12.65, truck: 1, t: 'street', name: '卡車路邊 長位', tip: '空位長 12.7 公尺(卡車連車廂 11.2)', cones: 1 },
  { k: 'angled', sw: 2.24, dark: 1, t: 'garage', name: '斜格 停電 針孔格', tip: '格子寬 2.24 公尺(車寬 1.9),停電看車燈', cones: 1 },
  { k: 'dock', sw: 3.81, truck: 1, rev: 1, cones: 3, t: 'school', name: '三角錐碼頭', tip: '倒車入庫,旁邊還有三角錐' },
  { k: 'parallel', gap: 5.28, bumps: 3, t: 'street', name: '路邊 減速丘 針孔位', tip: '空位長 5.3 公尺(車長 4.4),減速丘慢慢過', cones: 1 },
  { k: 'alley', sw: 3.98, truck: 1, cones: 3, t: 'day', name: '小巷 標準位', tip: '貨櫃位寬 3.98 公尺(卡車寬 2.5)' },
  { k: 'double', sw: 2.22, rev: 1, t: 'day', name: '雙排 倒車·香蕉 針孔格', tip: '格子寬 2.22 公尺(車寬 1.9),倒車入庫,小心香蕉皮', cones: 3, bananas: 1 },
  { k: 'dock', sw: 3.81, truck: 1, rev: 1, dark: 1, t: 'night', name: '停電卡車', tip: '黑漆漆的還要倒貨櫃' },
  { k: 'row', sw: 2.22, dark: 1, rev: 1, gate: 1, cones: 5, t: 'night', name: '黑暗倒車考', tip: '停電+倒車+三角錐門' },
  { k: 'tpar', gap: 12.37, truck: 1, bananas: 2, cones: 2, t: 'street', name: '香蕉路邊', tip: '路邊停卡車,路上一堆香蕉皮' },
  { k: 'garage', sw: 2.22, t: 'garage', name: '地下室 香蕉 針孔格', tip: '格子寬 2.22 公尺(車寬 1.9),小心香蕉皮', cones: 3, bananas: 1 },
  { k: 'dock', sw: 3.64, truck: 1, rev: 1, t: 'day', name: '貨櫃碼頭 倒車 窄位', tip: '貨櫃位寬 3.64 公尺(卡車寬 2.5),倒車入庫', cones: 1 },
  { k: 'angled', sw: 2.22, inv: 1, rev: 1, t: 'day', name: '斜格 倒車·反向 針孔格', tip: '格子寬 2.22 公尺(車寬 1.9),倒車入庫,方向盤裝反', cones: 1 },
  { k: 'alley', sw: 4.0, truck: 1, rev: 1, t: 'day', name: '小巷 倒車 窄位', tip: '貨櫃位寬 4.00 公尺(卡車寬 2.5),倒車入庫', cones: 1 },
  { k: 'parallel', gap: 5.24, dark: 1, bananas: 2, t: 'night', name: '路邊 停電·香蕉 針孔位', tip: '空位長 5.2 公尺(車長 4.4),停電看車燈,小心香蕉皮', cones: 1 },
  { k: 'dock', sw: 3.64, truck: 1, rev: 1, inv: 1, t: 'school', name: '方向盤裝反的卡車', tip: 'KUSO!卡車的左右是相反的,還要倒車' },
  { k: 'double', sw: 2.2, rev: 1, bananas: 3, cones: 5, t: 'day', name: '雙排 倒車·香蕉 針孔格', tip: '格子寬 2.20 公尺(車寬 1.9),倒車入庫,小心香蕉皮' },
  { k: 'tpar', gap: 12.8, truck: 1, t: 'street', name: '卡車路邊 短位', tip: '空位長 12.8 公尺(卡車連車廂 11.2)', cones: 1 },
  { k: 'row', sw: 2.2, gate: 1, rev: 1, t: 'day', name: '直排 倒車·香蕉 針孔格', tip: '格子寬 2.20 公尺(車寬 1.9),倒車入庫,小心香蕉皮', cones: 3, bananas: 1 },
  { k: 'alley', sw: 4.2, truck: 1, rev: 1, cones: 1, t: 'night', name: '三角錐小巷', tip: '倒貨櫃,巷子裡散落著三角錐' },
  { k: 'garage', sw: 2.2, dark: 1, inv: 1, rev: 1, t: 'garage', name: '黑暗反向地城', tip: '停電+方向盤裝反+倒車' },
  { k: 'dock', sw: 3.55, truck: 1, rev: 1, bananas: 2, t: 'day', name: '貨櫃碼頭 倒車·香蕉 窄位', tip: '貨櫃位寬 3.55 公尺(卡車寬 2.5),倒車入庫,小心香蕉皮', cones: 1 },
  { k: 'angled', sw: 2.2, t: 'day', name: '斜格 香蕉 針孔格', tip: '格子寬 2.20 公尺(車寬 1.9),小心香蕉皮', cones: 3, bananas: 1 },
  { k: 'tpar', gap: 12.6, truck: 1, dark: 1, t: 'night', name: '卡車路邊 停電 短位', tip: '空位長 12.6 公尺(卡車連車廂 11.2),停電看車燈', cones: 1 },
  { k: 'parallel', gap: 5.2, inv: 1, bumps: 3, t: 'street', name: '路邊 反向·減速丘 針孔位', tip: '空位長 5.2 公尺(車長 4.4),方向盤裝反,減速丘慢慢過', cones: 1 },
  { k: 'dock', sw: 3.47, truck: 1, rev: 1, gate: 1, t: 'day', name: '貨櫃碼頭 倒車·窄門 窄位', tip: '貨櫃位寬 3.47 公尺(卡車寬 2.5),倒車入庫', cones: 1 },
  { k: 'double', sw: 2.2, dark: 1, rev: 1, t: 'night', name: '雙排 倒車·停電 針孔格', tip: '格子寬 2.20 公尺(車寬 1.9),倒車入庫,停電看車燈,小心香蕉皮', cones: 2, bananas: 1 },
  { k: 'alley', sw: 4.0, truck: 1, rev: 1, inv: 1, t: 'day', name: '反向小巷', tip: '卡車倒車入巷,左右還是反的' },
  { k: 'row', sw: 2.2, inv: 1, rev: 1, dark: 1, gate: 1, cones: 6, t: 'night', name: '地獄駕訓班', tip: '教練已經逃走了' },
  { k: 'dock', sw: 3.38, truck: 1, rev: 1, gate: 1, cones: 4, t: 'school', name: '貨櫃魔王考', tip: '倒貨櫃,入口兩邊都是三角錐' },
  { k: 'garage', sw: 2.2, rev: 1, bananas: 3, t: 'garage', name: '地下室 倒車·香蕉 針孔格', tip: '格子寬 2.20 公尺(車寬 1.9),倒車入庫,小心香蕉皮', cones: 2 },
  { k: 'tpar', gap: 12.4, truck: 1, rev: 1, t: 'street', name: '倒車進路邊', tip: '卡車倒車進路邊的空位,最難的路邊停車' },
  { k: 'angled', sw: 2.2, inv: 1, dark: 1, rev: 1, t: 'garage', name: '黑暗反向斜倒', tip: '停電、左右反、斜格子、倒車' },
  { k: 'dock', sw: 3.38, truck: 1, rev: 1, dark: 1, t: 'night', name: '貨櫃碼頭 倒車·停電 窄位', tip: '貨櫃位寬 3.38 公尺(卡車寬 2.5),倒車入庫,停電看車燈', cones: 1 },
  { k: 'parallel', gap: 5.2, rev: 1, dark: 1, t: 'night', name: '路邊 倒車·停電 針孔位', tip: '空位長 5.2 公尺(車長 4.4),倒車入庫,停電看車燈,小心香蕉皮', cones: 2, bananas: 1 },
  { k: 'alley', sw: 4.0, truck: 1, rev: 1, dark: 1, inv: 1, t: 'night', name: '終極拖板車', tip: '停電、方向盤裝反、卡車倒車入巷,祝你好運' },
  { k: 'double', sw: 2.2, rev: 1, dark: 1, inv: 1, bananas: 3, cones: 6, t: 'night', name: '雙排 倒車·停電 針孔格', tip: '格子寬 2.20 公尺(車寬 1.9),倒車入庫,停電看車燈,方向盤裝反,小心香蕉皮' },
];
const PK_SALT = [0,0,0,0,0,0,2,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,2,0,0,0,0,0,0,0,0,2,0,0,0,2,5,0,0,11,0,0,0,1,1,0,0,0,0,0,0,0,7,1,0,1,0,0,51,2,0,0,4,1,0,0,40,0,1,7,26,0,91,20,1,0,25,2,0,0,42,0,0,24,25,0,0,0,60,5]; // 每關的亂數種子(tools/park_levels.js 找不到留路的解法時會自動換)
const PK_PAR = [10,10,11,11,17,11,18,12,14,13,18,11,20,18,16,11,11,22,16,11,18,12,18,20,12,18,15,17,16,15,11,19,19,13,19,17,11,16,18,17,13,25,14,19,11,19,21,13,17,29,12,22,10,17,25,17,32,19,35,18,13,22,56,22,52,14,36,17,60,22,32,20,42,18,35,17,70,19,35,29,26,18,52,17,35,14,40,18,40,21,59,19,37,32,32,16,37,19,52,25]; // 三顆星的秒數(照自動解法算的)
const PK_PATH = ["cccccccccccccccccccccccccccccccccccc","edcccaaaddccdcddedaabddadeeeeeeeeee","cccccdccccccccbcccccdccdcccccdceeeaaabbb","dccceccccccccccccccccccccccccbcccccbccbc","cccccbccccccccccabaacecceeeeeeeeeeeeeffffgfffffgffhj","dccccccccccccdccccccccccccddecccccabbccb","feeeeeeecbabaaaabcbcdcacbccaaaaaabbaaaceeeeeffffffhhij","aaaaaaaaaaccccccccccccccccccbccbcccccccccc","eeeccdcccceecabbccccaacacaaajjifffee","cccccccccccccccccccccccccccababeeeeebeeeg","gdedeeedccccbaabacbbdbbcbcaabbaaaaaaaadceeeeffgffgfgfj","ccccccccccccccccccccccccdcccccceebaebab","aaaajjabaaaabbbddcdcccdecceeeddbeeeeeeebcaabajjjjjjjihfi","dcedeedcbccbbaabcccccaaaabdcbaaaaaajijjjjjijjhjjihhhhh","eecceeceedacaaabcccbbcbccdccccebaaacaajjfffgfe","ccccccccccdcccccccbaaacadeeeeeddcccdedcdc","ccccccccccccccccccccccccdccccceebbaccbc","jaaaaaaacdedcfffeeeccabdcabedbddeedeeddeeeeecaaaajjjjijjighf","aaajjjaacbaacaaeccccecccccdcceedceeeeeaaaaaabdbba","dccccccccccccccdccccccccccccddeecaabcbca","eedccabbcccccdacccaecccaaaaaajijjjjjihhjjjjjhjja","aaaaaaaaaccccccccccccccbccccccccccbcccbccb","jabbababbbcceceeedcedbdcdcdeeeeeedddeddaaaaajjjjjihhhhf","aaaaaaccecccedecececdcccceceedddeedeeedbaaajjjjaijhhighjfh","ccccccccccccccccccccaaaabaebdeeedeeeddcee","feddededddccacaaabcabdbcbcbaaaaaaacaabbceeeeegffffffhji","eedcccdcdccccccccccadccccaaaccccbajjjfggffd","cccccccccccdccccccccccedeeeeeeeeeffffffffgffffffhhh","aaaaaadccdcccdddeeeeccceedadeeeeeeeebaaaajjjjjjihhhf","eeecccccccccccccccccccdcabaaadcbajjigfffe","acccccccccccccccccaaabdcccceeeecccccccdcb","aaaijaaaaaacaacbecdbddedbceeeeeecceeecaaaaajijjjjhhhfh","aaaaabccccdcecdcceceddcadeecddeeedceeecddeeeaaaajjjjjjjijhhhhg","cccbcccccccccccccccccccccaabedbdceeedcbdeff","aaaijaaaaaacaacbecdbddedbceeeceeeeeeecbcaaabjjjjjjjihf","caadddadddeedeeeeeeaccabaaaabadbccajjjjifffef","ccccccccccbaddccccccdccccccceccccccbccb","aaaaaacdeccdeebbcbdedeeeeedceceeeeecdaaaajjijjjjigh","gdedeeeccdecbbbabaacbbbabdcaaaadaaaaaabceeeeefgffffhhhh","cccddbcccccccedcccbcabbacbaaaaaabaaaaajjjijjhjjihhhgh","ccccccccccccdccccccccccccdccabaeeeeccbcedfg","aaaaabeceeeefffgfggffffffghhhhhgjhgfhfhffhffhhhhjjajabcccbcbcb","eeedcccdcceebaadccaaaaccccaajjiigfffe","jaaaaaccaddedbeedeccdcdcdeaeedeeceeeeecbaaaajjjgjjgjhhhg","cccccccccceecccbcbcccccccbccccccbcccccb","feeeeeedbbdaaaabdabdbacbccababbacaaaaaaadcdeeeeefgffghffhi","jaaaaaccddccccedcededbdcdccaddccdeeeeeeeeeeeeedaaaaajjjjjjjhjjjfhg","ccccccccccccdcccccccccccccbabaeeeeedbdcdef","eeecbbacccccccceeeabaaaabbaaajjjjgfgffffffeg","feeedeefffffffgfghhhhhffgfggghfihhighhhhhhhhhigjacccefffffgijijjjhhg","cccccccccccccccedeeccccccbabccaabadccf","jaaaaaaacdedeeeedbecdcbcddcceedeeeeeeeddabaaaajgigjjcjjjhfgi","ccccccccccccccedeeedebaaaccacaabcdeb","eeeeeeeccaccaaabbbbcbebabbabaabbaaaacbeeeeffffhffhhhi","eeeecccceccccbcaaaacbcccaacabbaabaaaaabcceefghghhhihhhhhhhhhhhgfgffefee","cccccccccccccdccccedddcabbaaaabaaaaaaajijhjjjjhjhfgf","ceffeceedeecdcaaaaaabaaaaajfiiffecdcabbbbacjjiaajagaabbbcbbccaaababaeeeeg","eedcccccdaaaaaaabaajjjjjjjjjjjjjigfgffjhijaj","ccajjbbaaabccbddeeeeeefffgeeeeeeeeeeeeeeeeeeeefeeddedeedeecbaabahjijjjjfhhgffhfggffhhfgfhhhhij","bccccccbcccccaaeeeeeeeeeeeefffffgfgiffffhhjfhgfhhhhi","ccedeaaabajcacccdccdccdccdcddeeeccdba","eeffgdeeedbbaccacaaabbccbcbcaccecbcacdaabaaababbbbaaaaaajjaaacccccb","edeeceeefffjjjjjjjjjjijabaabcabbdeeeehfhfiihjjijhijjjijjjaaaajjjjihhgfihjjijjihijjhijjijjihhhhhffgjghijihjhjjjjjajajaijcaihjihhhff","jaaaaaabddbeeeeeececcccccccceeddcdcccdeeeeededeefffefeecccccdcd","eedecdeeeccbabaaabaabaabbabijbaacdccacedeccdeeeffihjjjijjjjhijjbaaacjjijjfhghffffffcffeecegffeaaaijjhfeeffdfdfe","ccccccccccccccccccccccabaabcedbeeeeecccecefgi","edeeceedeaaaaaaajjjihhffffffffgfdffgffeffffffffgfffeeefggffhhhfgffhjjhhhhhhgggfhjjhj","eeccccccccdccccccccccccdcbccccbcaaadcbajjihfgfef","cccabijijjaaaiaaaaaceeeeegfffffffhjjjijjjjjjiabajijjhijijjhjijijijabjjijhhhhhhijjhhhhfgijhijjijajjajaihaijhhhhffeeccbajhih","eeffgdeeedbbabdacaaabbccbaccccccbccedbaaaabaaaaaaaabjjjjjjijjihhg","edeeceeeeeedbaaaaaajijjjjaaaccaaaaaaaaaaaaaaaaajaaaaaaabaacccdeedffffffhiijjhjijjihjjhhhhfghh","dcccccbbaabaaaaajjjijjjjjjjihfgijjjhihjfhgghhhhhhhhhi","acaaedebabaabccccceeeeegfhjhfjhhhjijjjjjijjajjjhjjijjcaacabjijjjhhhhhhhhiiffghhhgjjbjbjaia","aaaaaaadcccdeeeedcbeaedaddcdcdedeeeeddeeeeeeefffeeeccdcccd","cajjbbaabaaadeeeeeeeeffhiihjijjjjihijjjjjjjjjjjijjjcaaajijiijjjjijjhhiijjjhffffhhhhhjfffhh","cccccccccccccdccccccccedeeeeeeeeeffffffffgffffffgig","ccccabijijjjaaaaaadedcdeceeffffhghhjhjijijjjjjjjijjcaaajjijhhjijjjjhhhffjjjjijhajjgfgfhfjjjjjjfheedaajjjhjijcbajijcjihhhhffeeeecbajjjcjabjcccceehfhjjhhh","eeccdcccccccccbbcccccceedccbabaabccccajjjfhhgfdfd","cajjbbaabaaadeeeeeeeeeffhgeeeeeeeefeedeededeeeeeeeeeeeeeeedcaaajjjijjhhhhjhhffggffhfhhhhhhhgfj","aajjibaaabddecceceeeddccdeccccccbeefeedcecceeeeecccccaaajjijajjjhjhhfb","eeeeeeddddcccbaaabababcaaaacccaaaababcacaaaaeeggghgghgihgffihhgfggfefef","dccccceeeacccbdcdddbaabaaaaaaaaaaajjjjijjjjjjhhhihhhg","cccabijijiaabaaaaacbeeeeffggfffhhijijjjjjjijjjjjjjijjbbjjjjjjhhijjhaiihiihiifggijjjhhhhjgajjhffeebabajiiiijjbabjhhhh","aaaabaaccccceeedceecbddeceecddeeeeeecaaabbjjjjjjifhhh","edeeceeecbaaaaaajjjihhffffffffgffcefffgffffffgffffffffgceeefffgfgffjijijjhijhhhhhhhhgffhj","ccccccbccccccdcdccccccdcccaabddeeedcccdddeghi","eedccdeeedeeedbbaacbababaaaabcjjaajaaaaabaaabhjbabdefgffgfjgihgfdeegffefcfefe","eeeccccccdccccccccdccaaaacccaajjijfffdfdg","ccccccajjiijjjgfffffffdeeedeadaaaaacaabbajjhbaabaaaaaajbababaaaaaaaaaaacccddeeefffhihhjhiijjhhhhhhjjhhhjgjhhhhhhh","aajjibaaabddecceceeeddccdeccccccddeeeeeeeeeeccbaaaaaaijjijiihhhg","cccabijijiaabaaaaacbeeeeffefhfffhhjjjjijjjjaajijjijijijjjajjhhiiiijjijhhfjjjijhhhhhhhjjjjijajajbjjjcbjjhhhhgfdfgeb","ccccaacdeeeeeeeeeeeffffffghfhhggfffggffijjhhjhhghhhh","ccedeeegffgjjjijhhjjjjaabcaacbeeeeeeedeeegfeeeeeeeeeeeeeeedeeeeeeeeeeeccbaabjjjihhhijihffhhgfgffhhgfhhhhhhhhh","feeedeefffffffgfjffffffghhhhighfhhhhhhhhffeefffgfeefgffffefffhhhh","eeeccccdbabcabaabaaabbacedecceeeffgfgijjjjjjjijjjjjjijjjjjjaajijjgiijjajaha","ccccccccccccccccccccededcaaaaaaaaaaaacaaajijjjjhhhff","ccajjbbaaabccbddeeeeefffihhjjjjjjijjjjjijjjjjjijjjjjjaajjjjiiaccjhhhhijhhhjhhgfgffgfhfhhji","eeedcedcbcdaaaaaaaaaaaajjjjjjjijjhijajbh","ccccabijijjjaaaaaadeeeeeeefffghhhjjijjjjjjjijjijjjjaajiijjhijhhhjjjjjjhhiiijhihhgihhhhhjijjjajajajjhabjhhhhgiffe","eeffgdeedcebbaadbaaabbccbacccccbcdcccebaaaaaahbbbaaaaaaaajijjjjjghhh"]; // 每關的自動解法(電腦玩家、教練示範用)
const pkWrap = a => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
const PK_UP = -Math.PI / 2, PK_DOWN = Math.PI / 2;

function parkLevel(n) {
  const P = PK_PLAN[n - 1], r = busRng(n * 7919 + PK_SALT[n - 1] * 104729 + 17), W = P.truck ? 20 : PK.W, H = P.truck ? 34 : PK.H;
  const ri = k => Math.floor(r() * k), rr = (a, b) => a + r() * (b - a);
  const L = { n, name: P.name, tip: P.tip, theme: P.t, W, H, start: P.truck ? { x: W / 2, y: H - 9.8, a: PK_UP, ta: PK_UP } : { x: W / 2, y: H - 3.4, a: PK_UP }, truck: !!P.truck, spot: null, obs: [], ducks: [], bananas: [], carts: [], movers: [], bumps: [], slots: [], par: PK_PAR[n - 1], dark: !!P.dark, inv: !!P.inv };
  const kinds = ['Sedan', 'Sedan', 'Hatch', 'Van'];
  const jit = P.crooked ? 0.16 : 0.035, off = P.crooked ? 0.3 : 0.1;
  const car = (x, y, axis, kind) => { // axis:車子沿著的方向(會隨機前後顛倒)
    kind = kind || kinds[ri(kinds.length)];
    const a = axis + (r() < 0.5 ? 0 : Math.PI) + rr(-jit, jit);
    L.obs.push({ k: 'car', kind, x, y, a, hl: PK_LEN[kind] / 2, hw: PK.CW / 2, c: ri(8) });
  };
  const block = (k, x, y, hl, hw, a) => L.obs.push({ k, x, y, a: a || 0, hl, hw });
  const setSpot = (x, y, a, w, l, extra) => { L.spot = { x, y, a, w, l, rev: !!P.rev, ...extra }; };
  // 一排垂直的格子:y0~y0+len,車頭朝 axis;spotAt 是空格的位置(-1 = 這排沒有空格)
  function row(y0, len, x0, x1, sw, spotAt, into) {
    const n = Math.floor((x1 - x0) / sw), xs = x0 + ((x1 - x0) - n * sw) / 2, yc = y0 + len / 2;
    for (let i = 0; i < n; i++) {
      const cx = xs + (i + 0.5) * sw;
      L.slots.push({ x: cx, y: yc, a: into, w: sw, l: len });
      if (i === spotAt) setSpot(cx, yc, into, sw, len);
      else car(cx + rr(-off, off) * Math.max(0, (sw - PK.CW) / 2), yc + rr(-0.15, 0.15), into);
    }
    return n;
  }
  const midIdx = n => 1 + ri(Math.max(1, n - 2));
  if (P.k === 'open') {
    if (P.side) { setSpot(W - 3.2, 9, 0, P.sw, 5.4); L.slots.push({ ...L.spot }); }
    else { setSpot(W / 2, 5, PK_UP, P.sw, 5.4); L.slots.push({ ...L.spot }); }
    for (let y = 3; y < H - 2; y += 4) { block('cone', 0.8, y, 0.32, 0.32); block('cone', W - 0.8, y, 0.32, 0.32); }
  } else if (P.k === 'row') {
    const n = Math.floor((W - 1) / P.sw);
    row(0.5, 5.2, 0.5, W - 0.5, P.sw, midIdx(n), PK_UP);
    // 左右兩邊的花圃
    block('planter', 1.2, 16, 0.7, 3); block('planter', W - 1.2, 16, 0.7, 3);
  } else if (P.k === 'double' || P.k === 'garage') {
    const isl0 = 4.4, isl1 = W - 4.4;
    const n1 = Math.floor((W - 1) / P.sw), n2 = Math.floor((isl1 - isl0) / P.sw);
    const inIsland = r() < 0.6;
    row(0.5, 5.2, 0.5, W - 0.5, P.sw, inIsland ? -1 : midIdx(n1), PK_UP);
    row(12, 5.2, isl0, isl1, P.sw, inIsland ? midIdx(n2) : -1, PK_DOWN);
    row(17.2, 5.2, isl0, isl1, P.sw, -1, PK_UP);
    if (P.k === 'garage') { // 柱子:每兩格一根,在格子的後端
      const add = (y0, x0, x1, n) => { const xs = x0 + ((x1 - x0) - n * P.sw) / 2; for (let i = 0; i <= n; i += 2) block('pillar', xs + i * P.sw, y0, 0.4, 0.4); };
      add(1.0, 0.5, W - 0.5, n1);
      add(17.2, isl0, isl1, n2);
    } else { block('planter', isl0 - 0.6, 17.2, 0.5, 2.2); block('planter', isl1 + 0.6, 17.2, 0.5, 2.2); }
  } else if (P.k === 'angled') {
    const ang = PK_UP + Math.PI / 4, step = P.sw / Math.sin(Math.PI / 4), n = Math.floor((W - 3.5) / step), xs = 1.2 + ((W - 3.5) - n * step) / 2, sp = midIdx(n);
    for (let i = 0; i < n; i++) {
      const cx = xs + (i + 0.5) * step + 1.2, cy = 3.6;
      L.slots.push({ x: cx, y: cy, a: ang, w: P.sw, l: 5.2 });
      if (i === sp) setSpot(cx, cy, ang, P.sw, 5.2);
      else { const kind = kinds[ri(3)]; L.obs.push({ k: 'car', kind, x: cx + rr(-0.1, 0.1), y: cy, a: ang + (r() < 0.3 ? Math.PI : 0) + rr(-jit, jit), hl: PK_LEN[kind] / 2, hw: PK.CW / 2, c: ri(8) }); }
    }
    block('planter', 1.2, 17, 0.7, 3.5); block('planter', W - 1.2, 17, 0.7, 3.5);
  } else if (P.k === 'parallel') {
    // 右邊路邊一排車(車頭朝上),中間留一個空位;左邊也停一排
    const x = W - 1.7, gy = rr(4.5, 13), gap = P.gap;
    L.slots.push({ x, y: gy + gap / 2, a: PK_UP, w: 2.4, l: gap });
    setSpot(x, gy + gap / 2, PK_UP, 2.4, gap, { par: 1 });
    let y = gy - 0.1;
    while (y > 1.2) { const kind = kinds[ri(3)], l = PK_LEN[kind]; if (y - l < 0.3) break; L.obs.push({ k: 'car', kind, x: x + rr(-0.1, 0.1), y: y - l / 2, a: PK_UP + (r() < 0.25 ? Math.PI : 0) + rr(-jit, jit) * 0.5, hl: l / 2, hw: PK.CW / 2, c: ri(8) }); y -= l + rr(0.6, 1.2); }
    y = gy + gap + 0.1;
    while (y < H - 1.2) { const kind = kinds[ri(3)], l = PK_LEN[kind]; if (y + l > H - 0.3) break; L.obs.push({ k: 'car', kind, x: x + rr(-0.1, 0.1), y: y + l / 2, a: PK_UP + (r() < 0.25 ? Math.PI : 0) + rr(-jit, jit) * 0.5, hl: l / 2, hw: PK.CW / 2, c: ri(8) }); y += l + rr(0.6, 1.2); }
    for (let yy = 1.5; yy < H - 4; yy += rr(5.2, 6.4)) { const kind = kinds[ri(3)]; L.obs.push({ k: 'car', kind, x: 1.7, y: yy + PK_LEN[kind] / 2, a: PK_UP + (r() < 0.5 ? Math.PI : 0), hl: PK_LEN[kind] / 2, hw: PK.CW / 2, c: ri(8) }); }
    L.curb = { x0: W - 0.5, x1: 0.5 };
    L.start = { x: W / 2 - 1, y: H - 3.4, a: PK_UP };
  } else if (P.k === 'dock') { // 貨櫃碼頭:上面一排長長的貨櫃位(深 13 公尺),別的位子停滿貨櫃
    const n = Math.floor((W - 1) / P.sw), len = 13.2, y0 = 0.4, xs = 0.5 + ((W - 1) - n * P.sw) / 2, sp = midIdx(n);
    for (let i = 0; i < n; i++) {
      const cx = xs + (i + 0.5) * P.sw;
      L.slots.push({ x: cx, y: y0 + len / 2, a: PK_UP, w: P.sw, l: len });
      if (i === sp) setSpot(cx, y0 + len / 2, PK_UP, P.sw, len);
      else L.obs.push({ k: 'container', x: cx + rr(-0.1, 0.1), y: y0 + len / 2 + rr(-0.4, 0.4), a: PK_UP, hl: 5.6, hw: 1.3, c: ri(6) });
    }
    block('planter', 1.0, 22, 0.7, 3.5); block('planter', W - 1.0, 22, 0.7, 3.5);
  } else if (P.k === 'tpar') { // 卡車路邊停車:右邊路邊有一個很長的空位
    const x = W - 2.3, gap = P.gap, gy = rr(5, H - gap - 12);
    L.slots.push({ x, y: gy + gap / 2, a: PK_UP, w: 3.4, l: gap });
    setSpot(x, gy + gap / 2, PK_UP, 3.4, gap, { par: 1 });
    for (let y = gy - 0.3; y > 0.8; y -= 6.4) L.obs.push({ k: 'container', x, y: y - 3, a: PK_UP, hl: 3 - 0.1, hw: 1.3, c: ri(6) });
    for (let y = gy + gap + 0.3; y < H - 0.8; y += 6.4) { if (y + 6 > H - 0.3) break; L.obs.push({ k: 'container', x, y: y + 3, a: PK_UP, hl: 3 - 0.1, hw: 1.3, c: ri(6) }); }
    for (let y = 5; y < H - 12; y += 7.5) L.obs.push({ k: 'container', x: 1.8, y, a: PK_UP, hl: 3, hw: 1.3, c: ri(6) });
    L.curb = { x0: W - 0.5, x1: 0.5 };
  } else if (P.k === 'alley') { // 小巷:貨櫃位在左邊牆,要轉 90 度開進去(倒車版是車廂先進去)
    const len = 13.2, n = Math.max(3, Math.floor((H - 16) / P.sw)), y0 = 1.5 + rr(0, H - 16 - n * P.sw > 0 ? Math.min(3, H - 16 - n * P.sw) : 0), sp = 1 + ri(Math.max(1, n - 2));
    for (let i = 0; i < n; i++) {
      const cy = y0 + (i + 0.5) * P.sw, cx = 0.4 + len / 2;
      L.slots.push({ x: cx, y: cy, a: Math.PI, w: P.sw, l: len });
      if (i === sp) setSpot(cx, cy, Math.PI, P.sw, len);
      else L.obs.push({ k: 'container', x: cx + rr(-0.4, 0.4), y: cy + rr(-0.1, 0.1), a: Math.PI, hl: 5.6, hw: 1.3, c: ri(6) });
    }
    block('planter', W - 1.0, 12, 0.7, 4);
  }
  if (P.st && !P.truck) L.start = { x: 2.6, y: H - 2.6, a: 0 }; // 從左下角、車頭朝右出發
  // 格子門口兩邊各一個三角錐,要開得很準
  if (P.gate && !L.spot.par) {
    const S = L.spot, bx = S.x - Math.cos(S.a) * (S.l / 2 + 1.2), by = S.y - Math.sin(S.a) * (S.l / 2 + 1.2), nx = -Math.sin(S.a), ny = Math.cos(S.a), d = S.w / 2 + 0.5;
    for (const sg of [-1, 1]) block('cone', bx + nx * d * sg, by + ny * d * sg, 0.32, 0.32);
  }
  // 自由的空地(放三角錐、香蕉皮、鴨子、推車用)
  const free = (x, y, rad, keepStart) => {
    if (x < rad || y < rad || x > W - rad || y > H - rad) return false;
    if (Math.hypot(x - L.start.x, y - L.start.y) < (keepStart || (P.truck ? 12 : 4.5))) return false;
    if (Math.hypot(x - L.spot.x, y - L.spot.y) < 5) return false;
    const sx = L.spot.x + Math.cos(L.spot.a + Math.PI) * 4, sy = L.spot.y + Math.sin(L.spot.a + Math.PI) * 4; // 格子門口
    if (Math.hypot(x - sx, y - sy) < 3.2) return false;
    return !L.obs.some(o => busObbHit(x, y, 0, rad, rad, o.x, o.y, o.a, o.hl + 0.3, o.hw + 0.3)) && !L.bananas.some(b => Math.hypot(b.x - x, b.y - y) < 2.5);
  };
  const place = (rad, fn) => { for (let k = 0; k < 300; k++) { const x = rr(1, W - 1), y = rr(6.5, H - 2); if (free(x, y, rad)) { fn(x, y); return; } } };
  for (let i = 0; i < (P.cones || 0); i++) place(0.6, (x, y) => block('cone', x, y, 0.32, 0.32));
  for (let i = 0; i < (P.bananas || 0); i++) place(0.8, (x, y) => L.bananas.push({ x, y, a: rr(0, 6.28) }));
  // 鴨子、推車:沿著橫向的走道來回
  const lanes = [];
  for (let y = 7; y < H - 5; y += 0.5) { let ok = true; for (let x = 1.5; x < W - 1.5; x += 0.5) if (L.obs.some(o => busObbHit(x, y, 0, 0.4, 0.4, o.x, o.y, o.a, o.hl, o.hw))) { ok = false; break; } if (ok) lanes.push(y); }
  const laneY = () => (lanes.length ? lanes[ri(lanes.length)] : rr(8, 12));
  for (let i = 0; i < (P.ducks || 0); i++) L.ducks.push({ y: laneY(), x0: 1.6, x1: W - 1.6, n: 3 + ri(3), sp: rr(0.9, 1.4) * (1 + n / 22), t: rr(0, 20) });
  for (let i = 0; i < (P.carts || 0); i++) L.carts.push({ y: laneY(), x0: 1.2, x1: W - 1.2, sp: rr(1.4, 2.4) * (1 + n / 30), t: rr(0, 20) });
  // 走道上開來開去的車(要比較寬的走道)
  const wide = lanes.filter(y => { for (let x = 3; x < W - 3; x += 0.5) if (L.obs.some(o => busObbHit(x, y, 0, 2.3, 1.1, o.x, o.y, o.a, o.hl, o.hw))) return false; return true; });
  for (let i = 0; i < (P.movers || 0); i++) L.movers.push({ y: wide.length ? wide[ri(wide.length)] : laneY(), x0: 2.6, x1: W - 2.6, sp: rr(1.3, 2.1), t: rr(0, 20), kind: kinds[ri(3)], c: ri(8) });
  for (let i = 0; i < (P.bumps || 0); i++) { const y = laneY(); if (Math.abs(y - L.start.y) > 2.5 && !L.bumps.some(b => Math.abs(b.y - y) < 2)) L.bumps.push({ y, x0: 1, x1: W - 1 }); }
  if (P.thief) L.thief = Math.ceil(PK_PAR[n - 1] * 2 + 6); // 幾秒後阿姨來搶車位
  return L;
}

/* ---------- 碰撞與判定 ---------- */
function pkBoxes(L, x, y, a, ta) { // 車子佔的方塊(轎車一個;卡車連結車是車頭 + 車廂兩個)
  if (!L.truck) return [{ x, y, a, hl: PK.L / 2, hw: PK.CW / 2 }];
  const T = PK_TRUCK, hx = x - Math.cos(a) * T.HITCH, hy = y - Math.sin(a) * T.HITCH;
  return [{ x, y, a, hl: T.CL / 2, hw: T.CW / 2 }, { x: hx - Math.cos(ta) * T.TC, y: hy - Math.sin(ta) * T.TC, a: ta, hl: T.TL / 2, hw: T.TW / 2 }];
}
function pkHit(L, x, y, a, list, wm, ta) { // 車子在 (x, y, a) 會不會撞到東西或開出場外(離牆 wm 公尺內也算);回傳撞到的東西
  const m = wm == null ? 0.1 : wm, boxes = pkBoxes(L, x, y, a, ta);
  for (const b of boxes) {
    const c = Math.cos(b.a), s = Math.sin(b.a);
    for (const [u, v] of [[b.hl, b.hw], [b.hl, -b.hw], [-b.hl, b.hw], [-b.hl, -b.hw]]) {
      const px = b.x + c * u - s * v, py = b.y + s * u + c * v;
      if (px < m || py < m || px > L.W - m || py > L.H - m) return { k: 'wall' };
    }
  }
  for (const o of list || L.obs) {
    if (o.gone) continue;
    for (const b of boxes) {
      if (Math.abs(o.x - b.x) > o.hl + o.hw + b.hl + b.hw || Math.abs(o.y - b.y) > o.hl + o.hw + b.hl + b.hw) continue;
      if (busObbHit(b.x, b.y, b.a, b.hl, b.hw, o.x, o.y, o.a, o.hl, o.hw)) return o;
    }
  }
  return null;
}
function pkIn(L, x, y, a, slack, ta) { // 停進格子了嗎(整台車的位置 + 方向,卡車連結車的車頭和車廂都要擺正)
  const S = L.spot, c = Math.cos(S.a), s = Math.sin(S.a);
  const tl = S.l / 2 + 0.05 + (slack || 0), tw = S.w / 2 + (slack || 0), tol = 0.15 + (slack || 0);
  for (const b of pkBoxes(L, x, y, a, ta)) {
    const ca = Math.cos(b.a), sa = Math.sin(b.a);
    for (const [u, v] of [[b.hl, b.hw], [b.hl, -b.hw], [-b.hl, b.hw], [-b.hl, -b.hw]]) {
      const px = b.x + ca * u - sa * v - S.x, py = b.y + sa * u + ca * v - S.y;
      if (Math.abs(px * c + py * s) > tl || Math.abs(-px * s + py * c) > tw) return false;
    }
    const da = pkWrap(b.a - S.a);
    if (S.rev ? !(Math.abs(pkWrap(da - Math.PI)) < tol) : !(Math.abs(da) < tol || Math.abs(pkWrap(da - Math.PI)) < tol)) return false;
  }
  return true;
}
function pkMove(x, y, a, d, steer, wb) { // 後輪為準的單車模型:往前(或後)開 d 公尺
  const WB = wb || PK.WB, k = Math.tan(steer) / WB;
  let rx = x - Math.cos(a) * WB / 2, ry = y - Math.sin(a) * WB / 2;
  if (Math.abs(k) < 1e-6) { rx += Math.cos(a) * d; ry += Math.sin(a) * d; }
  else { const na = a + d * k; rx += (Math.sin(na) - Math.sin(a)) / k; ry -= (Math.cos(na) - Math.cos(a)) / k; a = na; }
  return [rx + Math.cos(a) * WB / 2, ry + Math.sin(a) * WB / 2, a];
}
function pkStep(L, st, d, steer) { // 往前(或後)開 d 公尺:[x, y, a, ta];卡車的車廂會跟著車頭轉(倒車時反過來,會折刀)
  if (!L.truck) { const [x, y, a] = pkMove(st[0], st[1], st[2], d, steer); return [x, y, a, a]; }
  const T = PK_TRUCK, [x, y, a] = pkMove(st[0], st[1], st[2], d, steer, T.WB);
  return [x, y, a, st[3] + d / T.TAXLE * Math.sin((st[2] + a) / 2 - st[3])];
}
const pkJack = (L, a, ta) => L.truck && Math.abs(pkWrap(a - ta)) > PK_TRUCK.MAXJ;

/* ---------- 自動停車的解法(A*):驗證每關都停得進去、電腦玩家照著開 ---------- */
// 只有 tools/park_levels.js 會用到(產生上面的 PK_PATH、PK_PAR);遊戲裡直接用存好的解法
function* pkSolveGen(L, maxExp) {
  // 離格子 6.5 公尺以外:障礙物每邊多留 0.4 公尺、牆多留 0.3 公尺,玩家才看得出路;靠近格子才需要開得很準
  const far = (x, y) => Math.hypot(x - L.spot.x, y - L.spot.y) > 6.5;
  const stat = L.obs.map(o => (far(o.x, o.y) ? { ...o, hl: o.hl + 0.4, hw: o.hw + 0.4 } : o)).concat(L.bananas.map(b => ({ x: b.x, y: b.y, a: 0, hl: 0.9, hw: 0.9 })));
  const STEP = 0.6, NA = L.truck ? 48 : 64, RES = L.truck ? 0.45 : 0.3, VST = L.truck ? PK_TRUCK.STEER : PK.STEER;
  const key = (x, y, a, ta) => ((Math.round(x / RES) * 200 + Math.round(y / RES)) * NA + ((Math.round(pkWrap(a) / (Math.PI * 2 / NA)) % NA) + NA) % NA) * 16 + (L.truck ? Math.round(pkWrap(a - ta) / 0.21) + 6 : 0);
  const S = L.spot;
  const hx = (x, y, a, ta) => { if (!L.truck) return Math.hypot(x - S.x, y - S.y); const b = pkBoxes(L, x, y, a, ta); return Math.hypot((b[0].x + b[1].x) / 2 - S.x, (b[0].y + b[1].y) / 2 - S.y); }; // 卡車:用整台車的中點到格子中心
  const heap = [], push = n => { heap.push(n); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p].f <= n.f) break; heap[i] = heap[p]; i = p; } heap[i] = n; };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1].f < heap[c].f) c++; if (heap[c].f >= last.f) break; heap[i] = heap[c]; i = c; } heap[i] = last; } return top; };
  const seen = new Map(), st = L.start;
  const ta0 = st.ta != null ? st.ta : st.a;
  push({ x: st.x, y: st.y, a: st.a, ta: ta0, g: 0, f: hx(st.x, st.y, st.a, ta0) * 1.6, dir: 1, p: null });
  const STEERS = [-1, -0.5, 0, 0.5, 1];
  let exp = 0;
  while (heap.length) {
    const n = pop(), k = key(n.x, n.y, n.a, n.ta);
    if (seen.has(k)) continue;
    seen.set(k, 1);
    if (pkIn(L, n.x, n.y, n.a, -0.05, n.ta)) { const path = []; for (let q = n; q; q = q.p) path.push([q.x, q.y, q.a, q.dir, q.m, q.ta]); return path.reverse(); }
    if (++exp > (maxExp || 260000)) return null;
    if (exp % 4000 === 0) yield exp;
    for (const dir of [1, -1]) for (let si = 0; si < 5; si++) {
      const s = STEERS[si];
      let st2 = [n.x, n.y, n.a, n.ta], ok = true;
      for (let k2 = 0; k2 < 3 && ok; k2++) { st2 = pkStep(L, st2, dir * STEP / 3, s * VST); if (pkJack(L, st2[2], st2[3]) || pkHit(L, st2[0], st2[1], st2[2], stat, far(st2[0], st2[1]) ? 0.3 : 0.1, st2[3])) ok = false; }
      const [x, y, a, ta] = st2;
      if (!ok || seen.has(key(x, y, a, ta))) continue;
      const g = n.g + STEP * (dir < 0 ? 1.3 : 1) + (dir !== n.dir && n.p ? 2.2 : 0) + Math.abs(s) * 0.04;
      push({ x, y, a, ta, g, f: g + hx(x, y, a, ta) * 1.6, dir, p: n, m: (dir > 0 ? 0 : 5) + si });
    }
  }
  return null;
}
function pkSolve(L, maxExp) { const it = pkSolveGen(L, maxExp); let r; do { r = it.next(); } while (!r.done); return r.value; }
function pkPathTime(path, vf, vr, sw) { // 照著路徑開要幾秒(前進 vf、倒車 vr、換檔 sw 秒)
  let t = 0;
  for (let i = 1; i < path.length; i++) { const d = Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]); t += d / (path[i][3] > 0 ? vf : vr); if (i > 1 && path[i][3] !== path[i - 1][3]) t += sw; }
  return t;
}
function pkReplay(L, code) { // 把存好的解法(每個字 = 一步的檔位和方向盤)還原成路徑
  const STEP = 0.6, STEERS = [-1, -0.5, 0, 0.5, 1];
  const VST = L.truck ? PK_TRUCK.STEER : PK.STEER;
  let st = [L.start.x, L.start.y, L.start.a, L.start.ta != null ? L.start.ta : L.start.a];
  const path = [[st[0], st[1], st[2], 1, null, st[3]]];
  for (const ch of code) {
    const m = ch.charCodeAt(0) - 97, dir = m < 5 ? 1 : -1, s = STEERS[m % 5];
    for (let k = 0; k < 3; k++) st = pkStep(L, st, dir * STEP / 3, s * VST);
    path.push([st[0], st[1], st[2], dir, null, st[3]]);
  }
  return path;
}

/* ---------- 停車大師的 3D 畫面(Blender 做的車子、鴨子、香蕉皮、推車、柱子:assets/parking.glb) ---------- */
const PK_CAR_COLORS = ['#e53935', '#1e6fe0', '#f2f3f5', '#2b2f38', '#2eaa4f', '#fbc02d', '#8e44c8', '#9aa3b1'];
function pkView3D(LD, L, host) {
  const { THREE, gltf } = LD, W = L.W, H = L.H, th = PK_THEMES[L.theme], dark = L.theme === 'night' || L.theme === 'garage', off = L.dark, VS = L.truck ? PK_TRUCK.STEER : PK.STEER; // off:停電
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(1.75, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const cvs = renderer.domElement;
  cvs.className = 'pk3d';
  host.prepend(cvs);
  const P = (x, y, h) => new THREE.Vector3(x - W / 2, h || 0, y - H / 2);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(th.out);
  scene.add(new THREE.HemisphereLight('#ffffff', dark ? '#30384a' : '#b8c2d4', off ? 0.07 : dark ? 0.75 : 1.2));
  const sun = new THREE.DirectionalLight(dark ? '#c9d6ff' : '#fff4e0', off ? 0.06 : dark ? 1.1 : 2.1);
  sun.position.set(-10, 24, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 70 });
  scene.add(sun, sun.target);

  // 地面:外圍(草地/人行道/地下室)、停車場、格線、目標格子
  const E = 10, PX = 24, gcv = document.createElement('canvas');
  gcv.width = (W + E * 2) * PX; gcv.height = (H + E * 2) * PX;
  const g = gcv.getContext('2d'), rnd = busRng(L.n * 31 + 7);
  g.scale(PX, PX); g.translate(E, E);
  g.fillStyle = th.out; g.fillRect(-E, -E, W + E * 2, H + E * 2);
  if (L.theme === 'day' || L.theme === 'school') for (let i = 0, x = -E; x < W + E; i++, x += 1.6) { g.fillStyle = i % 2 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.03)'; g.fillRect(x, -E, 1.6, H + E * 2); }
  if (L.theme === 'street') { g.strokeStyle = 'rgba(0,0,0,.08)'; g.lineWidth = 0.04; for (let x = -E; x < W + E; x += 1) { g.beginPath(); g.moveTo(x, -E); g.lineTo(x, H + E); g.stroke(); } for (let y = -E; y < H + E; y += 1) { g.beginPath(); g.moveTo(-E, y); g.lineTo(W + E, y); g.stroke(); } }
  g.fillStyle = th.ground; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 2600; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,.06)' : 'rgba(255,255,255,.05)'; g.fillRect(rnd() * W, rnd() * H, 0.08, 0.08); }
  const inSlot = (s, fn) => { g.save(); g.translate(s.x, s.y); g.rotate(s.a); fn(); g.restore(); };
  g.strokeStyle = th.line; g.lineWidth = 0.12; g.lineCap = 'round';
  L.slots.forEach(s => inSlot(s, () => {
    if (L.spot.par) { g.setLineDash([0.5, 0.35]); g.strokeRect(-s.l / 2, -s.w / 2, s.l, s.w); g.setLineDash([]); return; }
    g.beginPath(); g.moveTo(-s.l / 2, -s.w / 2); g.lineTo(s.l / 2, -s.w / 2); g.lineTo(s.l / 2, s.w / 2); g.lineTo(-s.l / 2, s.w / 2); g.stroke();
  }));
  if (L.curb) { for (let y = 0; y < H; y += 1) { g.fillStyle = (y | 0) % 2 ? '#e53935' : '#ffffff'; g.fillRect(W - 0.32, y, 0.32, 1); } }
  // 減速丘(黃黑斜紋)
  L.bumps.forEach(b => { for (let x = b.x0, i = 0; x < b.x1; x += 0.5, i++) { g.fillStyle = i % 2 ? '#202228' : '#ffc61a'; g.fillRect(x, b.y - 0.3, 0.5, 0.6); } });
  // 障礙物的佔地(深色的框),一看就知道哪裡過不去
  L.obs.forEach(o => {
    if (o.k === 'cone') return;
    g.save(); g.translate(o.x, o.y); g.rotate(o.a);
    g.fillStyle = 'rgba(12,15,24,.38)';
    g.beginPath(); if (g.roundRect) g.roundRect(-o.hl - 0.15, -o.hw - 0.15, (o.hl + 0.15) * 2, (o.hw + 0.15) * 2, 0.3); else g.rect(-o.hl - 0.15, -o.hw - 0.15, (o.hl + 0.15) * 2, (o.hw + 0.15) * 2); g.fill();
    g.restore();
  });
  // 鴨子、推車、開來開去的車會走的路線(黃色虛線)
  g.strokeStyle = 'rgba(255,198,26,.7)'; g.lineWidth = 0.1; g.setLineDash([0.45, 0.3]);
  [...L.ducks, ...L.carts, ...L.movers].forEach(d => { g.beginPath(); g.moveTo(d.x0, d.y); g.lineTo(d.x1, d.y); g.stroke(); });
  g.setLineDash([]);
  // 走道上的箭頭
  g.fillStyle = 'rgba(255,255,255,.35)';
  [[W / 2, H - 9], [W / 2, 9.5]].forEach(([x, y]) => { if (L.obs.some(o => Math.hypot(o.x - x, o.y - y) < 3)) return; g.beginPath(); g.moveTo(x, y - 0.9); g.lineTo(x + 0.55, y - 0.2); g.lineTo(x + 0.2, y - 0.2); g.lineTo(x + 0.2, y + 0.8); g.lineTo(x - 0.2, y + 0.8); g.lineTo(x - 0.2, y - 0.2); g.lineTo(x - 0.55, y - 0.2); g.fill(); });
  // 目標格子
  inSlot(L.spot, () => {
    g.fillStyle = 'rgba(255,214,64,.28)'; g.fillRect(-L.spot.l / 2, -L.spot.w / 2, L.spot.l, L.spot.w);
    g.strokeStyle = '#ffd23f'; g.lineWidth = 0.16; g.setLineDash([]); g.strokeRect(-L.spot.l / 2 + 0.08, -L.spot.w / 2 + 0.08, L.spot.l - 0.16, L.spot.w - 0.16);
  });
  g.save(); g.translate(L.spot.x, L.spot.y);
  g.font = '900 1.5px Fredoka, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(255,255,255,.9)';
  g.fillText('P', 0, L.spot.rev ? -0.45 : 0.05);
  if (L.spot.rev) { g.font = '900 0.62px "Chiron GoRound TC", sans-serif'; g.fillText('倒車入庫', 0, 0.75); }
  g.restore();
  const gtex = new THREE.CanvasTexture(gcv);
  gtex.colorSpace = THREE.SRGBColorSpace;
  gtex.anisotropy = 4;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(W + E * 2, H + E * 2), new THREE.MeshStandardMaterial({ map: gtex, roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  // 目標格子會一閃一閃(停進去變綠色)
  const glowMat = new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.3, depthWrite: false });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(L.spot.l, L.spot.w), glowMat);
  glow.rotation.set(-Math.PI / 2, 0, -L.spot.a);
  glow.position.copy(P(L.spot.x, L.spot.y, 0.02));
  scene.add(glow);
  // 停車場外圍的矮牆(地下室是高牆)
  const wallH = L.theme === 'garage' ? 1.3 : 0.32, wallMat = new THREE.MeshStandardMaterial({ color: L.theme === 'garage' ? '#8d939e' : '#e4e8ee', roughness: 0.85 });
  [[W / 2, -0.2, W + 0.8, 0.4], [W / 2, H + 0.2, W + 0.8, 0.4], [-0.2, H / 2, 0.4, H], [W + 0.2, H / 2, 0.4, H]].forEach(([x, y, w, d]) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, d), wallMat);
    m.position.copy(P(x, y, wallH / 2)); m.castShadow = m.receiveShadow = true; scene.add(m);
  });

  // Blender 的模型(同材質的零件合併,手機才跑得動)
  gltf.scene.updateMatrixWorld(true);
  const tpls = new Map();
  const tpl = n => {
    if (!tpls.has(n)) { const grp = new THREE.Group(); glbMergeByMat(THREE, gltf.scene.getObjectByName(n)).forEach(({ mat, geo }) => grp.add(new THREE.Mesh(geo, mat))); tpls.set(n, grp); }
    return tpls.get(n);
  };
  const paints = PK_CAR_COLORS.map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.25, metalness: 0.15 }));
  function model(name, x, y, a, opt) {
    const o = tpl(name).clone(true);
    o.traverse(m => {
      if (!m.isMesh) return;
      m.castShadow = true; m.receiveShadow = true;
      if (opt && opt.paint && m.material.name === 'CarPaint') m.material = opt.paint;
      if (opt && opt.tail && m.material.name === 'TailLight') m.material = opt.tail;
      if (opt && opt.paint2 && m.material.name === 'TrailerPaint') m.material = opt.paint2;
    });
    o.position.copy(P(x, y, opt && opt.h));
    o.rotation.y = -a;
    scene.add(o);
    return o;
  }
  const obsObj = new Map();
  const CONT = ['#d9442f', '#2f6fd1', '#e8a21f', '#2e9b5a', '#8e5bc8', '#9aa4b2'];
  const ribCv = document.createElement('canvas'); // 貨櫃側面的直條紋
  ribCv.width = 128; ribCv.height = 32;
  { const g = ribCv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 32); for (let i = 0; i < 16; i++) { g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(i * 8 + 5, 0, 3, 32); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(i * 8 + 2, 0, 2, 32); } }
  const ribTex = new THREE.CanvasTexture(ribCv);
  ribTex.colorSpace = THREE.SRGBColorSpace; ribTex.wrapS = THREE.RepeatWrapping; ribTex.repeat.set(2, 1);
  const cMats = {};
  const cMat = c => cMats[c] || (cMats[c] = new THREE.MeshStandardMaterial({ color: CONT[c % CONT.length], map: ribTex, roughness: 0.55, metalness: 0.15 }));
  const ctopMat = new THREE.MeshStandardMaterial({ color: '#8a929e', roughness: 0.7 });
  const cTops = {};
  const cTop = c => cTops[c] || (cTops[c] = new THREE.MeshStandardMaterial({ color: new THREE.Color(CONT[c % CONT.length]).multiplyScalar(0.8), roughness: 0.6, metalness: 0.1 })); // 貨櫃車頂:跟車身同色、深一點
  const hz = document.createElement('canvas'); // 黃黑斜紋(花台、障礙物的側面)
  hz.width = 64; hz.height = 16;
  { const x = hz.getContext('2d'); x.fillStyle = '#ffc61a'; x.fillRect(0, 0, 64, 16); x.fillStyle = '#202228'; for (let i = -16; i < 64; i += 16) { x.beginPath(); x.moveTo(i, 16); x.lineTo(i + 8, 16); x.lineTo(i + 16, 0); x.lineTo(i + 8, 0); x.fill(); } }
  const hzTex = new THREE.CanvasTexture(hz);
  hzTex.colorSpace = THREE.SRGBColorSpace; hzTex.wrapS = THREE.RepeatWrapping; hzTex.repeat.set(3, 1);
  const hazard = new THREE.MeshStandardMaterial({ map: hzTex, roughness: 0.7 }), curbTop = new THREE.MeshStandardMaterial({ color: '#6b4a32', roughness: 1 });
  L.obs.forEach(o => {
    if (o.k === 'car') obsObj.set(o, model(o.kind, o.x, o.y, o.a, { paint: paints[o.c % paints.length] }));
    else if (o.k === 'pillar') obsObj.set(o, model('Pillar', o.x, o.y, 0));
    else if (o.k === 'container') { // 貨櫃:有直條紋的彩色鐵盒子
      const m = new THREE.Mesh(new THREE.BoxGeometry(o.hl * 2, 2.7, o.hw * 2), [0, 1, 2, 3, 4, 5].map(f => (f === 2 ? cTop(o.c) : f === 3 ? ctopMat : cMat(o.c))));
      m.position.copy(P(o.x, o.y, 1.4)); m.rotation.y = -o.a; m.castShadow = m.receiveShadow = true; scene.add(m); obsObj.set(o, m);
    }
    else if (o.k === 'cone') { const m = model('Cone', o.x, o.y, 0); m.scale.setScalar(1.35); obsObj.set(o, m); }
    else if (o.k === 'planter') {
      const m = new THREE.Mesh(new THREE.BoxGeometry(o.hl * 2, 0.75, o.hw * 2), [hazard, hazard, curbTop, hazard, hazard, hazard]); // hl 沿著 x、hw 沿著 y(跟碰撞框一樣)
      m.position.copy(P(o.x, o.y, 0.375)); m.rotation.y = -o.a; m.castShadow = m.receiveShadow = true; scene.add(m);
      const long = Math.max(o.hl, o.hw), ax = o.hl >= o.hw ? 1 : 0; // 樹叢沿著花台比較長的那一邊種
      for (let k = -long + 0.7; k <= long - 0.6; k += 1.2) model('Bush', o.x + (ax ? k : 0), o.y + (ax ? 0 : k), rnd() * 6, { h: 0.7 }).scale.setScalar(0.85);
    }
  });
  const banObj = L.bananas.map(b => { const o = model('Banana', b.x, b.y, b.a, { h: 0.01 }); o.scale.setScalar(1.7); return o; });
  const duckObj = L.ducks.map(d => Array.from({ length: d.n }, (_, i) => { const o = model('Duck', d.x0, d.y, 0); o.scale.setScalar(i ? 1.4 : 1.9); return o; })); // 鴨子放大一點才看得到(鴨媽媽最大)
  const cartObj = L.carts.map(c => model('Cart', c.x0, c.y, 0));
  // 外圍的樹、路燈
  if (L.theme !== 'garage') {
    for (let i = 0; i < 26; i++) {
      const side = i % 4, x = side === 0 ? -2 - rnd() * 6 : side === 1 ? W + 2 + rnd() * 6 : rnd() * W, y = side < 2 ? rnd() * H : (side === 2 ? -2 - rnd() * 6 : H + 2 + rnd() * 6);
      if (L.theme === 'street' && x > W) continue;
      model(rnd() < 0.6 ? 'Tree' : 'Bush', x, y, rnd() * 6).scale.setScalar(0.8 + rnd() * 0.5);
    }
  }
  L.bumps.forEach(b => { const m = new THREE.Mesh(new THREE.BoxGeometry(b.x1 - b.x0, 0.1, 0.6), new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.0, depthWrite: false })); m.position.copy(P((b.x0 + b.x1) / 2, b.y, 0.05)); scene.add(m); });
  const moverObj = L.movers.map(mv => model(mv.kind, -50, -50, 0, { paint: paints[mv.c % paints.length] }));
  let thiefObj = null;
  if (L.thief) { // 阿姨的粉紅廂型車(頭上有名牌)
    thiefObj = model('Van', -50, -50, 0, { paint: new THREE.MeshStandardMaterial({ color: '#ff6fae', roughness: 0.3 }) });
    const c = document.createElement('canvas'), x = c.getContext('2d');
    c.width = 256; c.height = 64;
    x.font = '900 34px "Chiron GoRound TC", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.lineWidth = 8; x.strokeStyle = '#1f2433'; x.strokeText('🛒 搶位阿姨', 128, 34); x.fillStyle = '#ff6fae'; x.fillText('🛒 搶位阿姨', 128, 34);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
    sp.scale.set(3.6, 0.9, 1); sp.position.set(0, 3, 0); sp.renderOrder = 9;
    thiefObj.add(sp);
    thiefObj.visible = false;
  }
  if (dark && !off) { // 夜市、地下室:一盞盞的燈
    const lampMat = new THREE.MeshBasicMaterial({ color: '#fff3c4' }), poleMat = new THREE.MeshStandardMaterial({ color: '#59606d' });
    for (let y = 3; y < H; y += 8) for (const x of [-0.9, W + 0.9]) {
      if (L.theme === 'night') { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 4, 8), poleMat); p.position.copy(P(x, y, 2)); scene.add(p); }
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 10), lampMat); b.position.copy(P(x, y, L.theme === 'night' ? 4.1 : 1.6)); scene.add(b);
      const pl = new THREE.PointLight('#ffe7a8', 18, 14, 1.6); pl.position.copy(P(x, y, 3.5)); scene.add(pl);
    }
  }
  // 玩家的車(跑車)、對手的影子車
  const tailMat = (() => { let m = null; tpl('Sport').traverse(x => { if (x.isMesh && x.material.name === 'TailLight') m = x.material; }); return m.clone(); })();
  let me = null, trailerObj = null;
  const ghosts = new Map();
  const ghostCar = (color, label) => {
    const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.3, transparent: true, opacity: 0.5, depthWrite: false });
    const o = model('Sport', -50, -50, 0, { paint });
    o.traverse(m => { if (m.isMesh && m.material !== paint) { m.material = m.material.clone(); m.material.transparent = true; m.material.opacity = 0.45; m.material.depthWrite = false; } m.castShadow = false; });
    if (label) {
      const c = document.createElement('canvas'), x = c.getContext('2d');
      c.width = 256; c.height = 64;
      x.font = '900 34px "Chiron GoRound TC", Fredoka, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.lineWidth = 8; x.strokeStyle = '#1f2433'; x.strokeText(label, 128, 34); x.fillStyle = color; x.fillText(label, 128, 34);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
      sp.scale.set(3.2, 0.8, 1); sp.position.set(0, 2.4, 0); sp.renderOrder = 9;
      o.add(sp);
    }
    return o;
  };

  // 鏡頭:幾乎從正上方往下看、視角很窄(看起來不會歪),畫面上看到的位置就是車子真的佔的位置
  const camera = new THREE.PerspectiveCamera(15, 1, 1, 600);
  const TILT = 0.15;
  let w = 0, h = 0;
  const fitCam = () => {
    const corners = [], v = new THREE.Vector3();
    for (const x of [-W / 2 - 0.3, W / 2 + 0.3]) for (const z of [-H / 2 - 0.3, H / 2 + 0.3]) for (const y of [0, 1.4]) corners.push(new THREE.Vector3(x, y, z));
    let tz = 0, d = 40;
    for (let pass = 0; pass < 6; pass++) {
      let lo = 5, hi = 600;
      for (let k = 0; k < 30; k++) {
        d = (lo + hi) / 2;
        camera.position.set(0, Math.cos(TILT) * d, tz + Math.sin(TILT) * d); camera.lookAt(0, 0, tz); camera.updateMatrixWorld();
        if (corners.every(c => { v.copy(c).project(camera); return Math.abs(v.x) <= 0.98 && Math.abs(v.y) <= 0.98; })) hi = d; else lo = d;
      }
      d = hi;
      camera.position.set(0, Math.cos(TILT) * d, tz + Math.sin(TILT) * d); camera.lookAt(0, 0, tz); camera.updateMatrixWorld();
      let y0 = 9, y1 = -9;
      corners.forEach(c => { v.copy(c).project(camera); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); });
      tz -= (y0 + y1) / 2 * H * 0.5;
    }
  };
  const fit = () => {
    const r = host.getBoundingClientRect();
    if (!r.width || (r.width === w && r.height === h)) return;
    w = r.width; h = r.height;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    fitCam();
  };
  // 輔助線:照現在的方向盤,畫出車頭(前進)或車尾(倒車)兩個角接下來 5 公尺會經過哪裡
  const GN = 18, guideMat = new THREE.MeshBasicMaterial({ color: '#4ade80', transparent: true, opacity: 0.8, depthWrite: false });
  const guides = [0, 1].map(() => {
    const geo = new THREE.BufferGeometry(), idx = [];
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(GN * 6), 3));
    for (let i = 0; i < GN - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    geo.setIndex(idx);
    const m = new THREE.Mesh(geo, guideMat);
    m.frustumCulled = false; m.renderOrder = 3; m.visible = false;
    scene.add(m);
    return m;
  });
  function drawGuides(car, dir, steer) { // 卡車:前進畫車頭的兩個角、倒車畫車廂尾巴的兩個角
    let st = [car.x, car.y, car.a, car.ta];
    for (let i = 0; i < GN; i++) {
      const bs = pkBoxes(L, st[0], st[1], st[2], st[3]), b = dir > 0 ? bs[0] : bs[bs.length - 1], hl = b.hl * dir, hw = b.hw - 0.05;
      const c = Math.cos(b.a), sn = Math.sin(b.a), nx = -sn * 0.08, ny = c * 0.08;
      guides.forEach((m, k) => {
        const v = k ? hw : -hw, px = b.x + c * hl - sn * v, py = b.y + sn * hl + c * v, p1 = P(px - nx, py - ny, 0.05), p2 = P(px + nx, py + ny, 0.05);
        m.geometry.attributes.position.array.set([p1.x, p1.y, p1.z, p2.x, p2.y, p2.z], i * 6);
      });
      st = pkStep(L, st, dir * 0.3, steer);
    }
    guides.forEach(m => { m.geometry.attributes.position.needsUpdate = true; m.visible = true; });
    guideMat.color.set(dir > 0 ? '#4ade80' : '#ffb020');
  }
  const shakeCam = { t: 0 };
  return {
    shake() { shakeCam.t = 0.3; },
    render(now, S, dt) {
      fit();
      if (S.car && !me) {
        const paintMe = new THREE.MeshStandardMaterial({ color: S.color, roughness: 0.22, metalness: 0.2 });
        me = L.truck ? model('TruckCab', S.car.x, S.car.y, S.car.a, { paint: paintMe }) : model('Sport', S.car.x, S.car.y, S.car.a, { paint: paintMe, tail: tailMat });
        if (L.truck) trailerObj = model('Trailer', S.car.x, S.car.y, S.car.ta, { paint2: new THREE.MeshStandardMaterial({ color: '#f4f5f7', roughness: 0.4 }) });
        if (off) for (const sg of [-1, 1]) { // 停電:只有車燈照得到
          const sl = new THREE.SpotLight('#fff3cf', 260, 30, 0.5, 0.55, 1.4);
          sl.position.set(L.truck ? 2.4 : 2.1, L.truck ? 1.3 : 0.7, sg * (L.truck ? 0.8 : 0.6)); sl.target.position.set(10, 0, sg * 1.2);
          me.add(sl, sl.target);
        }
      }
      if (me) {
        me.visible = !!S.car;
        if (S.car) { me.position.copy(P(S.car.x, S.car.y)); me.rotation.y = -S.car.a; me.rotation.z = S.car.bump || 0; }
        if (trailerObj && S.car) { const tb = pkBoxes(L, S.car.x, S.car.y, S.car.a, S.car.ta)[1]; trailerObj.position.copy(P(tb.x, tb.y)); trailerObj.rotation.y = -S.car.ta; }
        if (!L.truck) tailMat.emissiveIntensity = S.braking ? 3 : 0.6;
        if (S.car && S.guide) drawGuides(S.car, S.guide, S.car.steer * VS); else guides.forEach(m => { m.visible = false; });
      }
      // 對手 / 教練的影子車:平滑地追上最新位置
      S.ghosts.forEach((gh, id) => {
        let o = ghosts.get(id);
        if (!o) { o = ghostCar(gh.color, gh.label); ghosts.set(id, o); o.position.copy(P(gh.x, gh.y)); o.rotation.y = -gh.a; }
        const t = P(gh.x, gh.y);
        o.position.lerp(t, Math.min(1, dt * 10));
        let da = -gh.a - o.rotation.y; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
        o.rotation.y += da * Math.min(1, dt * 10);
        o.visible = gh.on !== false;
      });
      ghosts.forEach((o, id) => { if (!S.ghosts.has(id)) { scene.remove(o); ghosts.delete(id); } });
      // 被撞飛的三角錐、香蕉皮、鴨子、推車
      L.obs.forEach(o => {
        if (o.k !== 'cone' || !o.gone) return;
        const m = obsObj.get(o), f = o.fly;
        if (!m || !f) return;
        const u = (now - f.t0) / 1000;
        if (u > 1.4) { m.visible = false; return; }
        m.position.copy(P(o.x + f.vx * u, o.y + f.vy * u, Math.max(0, 6 * u - 9 * u * u)));
        m.rotation.x += dt * 12; m.rotation.z += dt * 9;
      });
      L.bananas.forEach((b, i) => { banObj[i].visible = !b.gone; });
      S.ducks.forEach((line, i) => line.forEach((d, k) => {
        const o = duckObj[i][k];
        o.position.copy(P(d.x, d.y, Math.abs(Math.sin(now / 120 + k)) * 0.06));
        o.rotation.y = d.dir > 0 ? 0 : Math.PI;
        o.rotation.x = Math.sin(now / 110 + k) * 0.18;
      }));
      S.carts.forEach((c, i) => { const o = cartObj[i]; o.position.copy(P(c.x, c.y)); o.rotation.y = c.dir > 0 ? 0 : Math.PI; });
      S.movers.forEach((mv, i) => { const o = moverObj[i]; o.position.copy(P(mv.x, mv.y)); o.rotation.y = mv.dir > 0 ? 0 : Math.PI; });
      if (thiefObj) { thiefObj.visible = !!S.thief; if (S.thief) { thiefObj.position.copy(P(S.thief.x, S.thief.y)); thiefObj.rotation.y = -S.thief.a; } }
      glowMat.color.set(S.inSpot ? '#4ade80' : '#ffd23f');
      glowMat.opacity = S.inSpot ? 0.35 + S.hold * 0.4 : 0.18 + Math.abs(Math.sin(now / 420)) * 0.22;
      if (shakeCam.t > 0) { shakeCam.t -= dt; camera.position.x = Math.sin(now / 25) * 0.25 * (shakeCam.t / 0.3); } else camera.position.x = 0;
      renderer.render(scene, camera);
    },
    dispose() { renderer.dispose(); renderer.forceContextLoss(); cvs.remove(); },
  };
}

/* ---------- 開車:控制、物理、碰撞、KUSO 事件 ---------- */
const PK_MSG = {
  crash: ['砰!', '保險桿:好痛', '叭叭叭!', '車主正在趕來…', '保險理賠 +1', '駕訓班教練扶額', '這不是碰碰車!'],
  wall: ['撞牆了!', '牆:我招誰惹誰', '咚!'],
  pillar: ['柱子:我不會動喔', '咚!柱子贏了', '柱子好硬'],
  duck: ['呱!呱!呱!', '鴨子:你很沒禮貌', '鴨鴨抗議中', '撞鴨扣分!'],
  cart: ['購物車暴衝!', '是誰沒把推車放回去!', '推車:讓我過'],
  banana: ['滑~~~', '香蕉皮!!', '瑪利歐上身', '轉圈圈~'],
  cone: ['三角錐飛走了~', '全壘打!', '錐錐掰掰'],
  jack: ['折刀了!車頭和車廂打架', '車廂:不要再轉了啦', '拖板車折成 V 字形'],
  mover: ['阿伯:你沒看到我在倒車嗎!', '叭!阿伯生氣了', '讓一下啦少年仔'],
  bump: ['咚咚!', '減速丘!慢一點', '屁股好痛!'],
  inv: ['方向盤裝反了!', '咦?怎麼往右轉', 'KUSO 左右相反車'],
  horn: ['叭~~!', '讓一讓~', '鴨鴨快走', '叭叭!'],
};
function pkSession(LD, L, o) {
  // o: { stage, pad, color, label, spectate, wait, battle, onFinish, onFail, onPose }
  const stage = o.stage, pad = o.pad, VS = L.truck ? PK_TRUCK.STEER : PK.STEER; // VS:最大轉向角(卡車比較小)
  stage.insertAdjacentHTML('beforeend', `<div class="pkhud"><span class="pkt">⏱ 0.0</span><span class="pkc">💥 0</span>${L.thief ? `<span class="pkth">🛒 阿姨 ${L.thief}</span>` : ''}${L.inv ? '<span class="pkinv">↔ 反向</span>' : ''}</div>
    <div class="pkmsg"></div><div class="pkhold"><i></i><span>停穩中…</span></div>`);
  const tEl = $('.pkt', stage), cEl = $('.pkc', stage), thEl = $('.pkth', stage), msgEl = $('.pkmsg', stage), holdEl = $('.pkhold', stage);
  const view = pkView3D(LD, L, stage);
  const S = {
    car: o.spectate ? null : { x: L.start.x, y: L.start.y, a: L.start.a, ta: L.start.ta != null ? L.start.ta : L.start.a, v: 0, steer: 0, bump: 0 },
    color: o.color || '#ffd23f', ghosts: new Map(), ducks: [], carts: [], movers: [], thief: null, inSpot: false, hold: 0, braking: false,
  };
  let steerIn = 0, thr = 0, jdir = null, started = false, t0 = 0, crashes = 0, pen = 0, done = false, cool = 0, spin = null, boost = 0, hornCd = 0, beepT = 0, raf = 0, last = 0, live = !o.spectate && !o.wait;
  L.obs.forEach(x => { delete x.gone; delete x.fly; });
  L.bananas.forEach(b => { delete b.gone; });
  const dph = L.ducks.map(d => d.t * d.sp), cph = L.carts.map(c => c.t * c.sp), mph = L.movers.map(m => m.t * m.sp);
  let bumpCd = 0, failed = false;
  const pingpong = (ph, x0, x1) => { const span = x1 - x0, u = ((ph % (span * 2)) + span * 2) % (span * 2); return u < span ? [x0 + u, 1] : [x1 - (u - span), -1]; };
  const say = (list, col) => {
    msgEl.textContent = typeof list === 'string' ? list : pick(list);
    msgEl.style.color = col || '#fff';
    msgEl.classList.remove('on'); void msgEl.offsetWidth; msgEl.classList.add('on');
  };

  // ---------- 控制:左邊搖桿左右拖轉方向(手指放下的地方就是中心)、右邊按住「前進」「倒車」、中間喇叭 ----------
  if (!o.spectate) {
    pad.innerHTML = `<div class="pkpad">
      <div class="pkjarea"><div class="pkjbase"><span class="pkjl u">▲</span><span class="pkjl d">▼</span><span class="pkjl l">◀</span><span class="pkjl r">▶</span><i class="pkjknob"></i></div>
        <button class="pkhorn" aria-label="喇叭">📯<small>叭</small></button></div>
      <div class="pkpeds"><button class="pkgo"><b>▲</b>前進</button><button class="pkrev"><b>▼</b>倒車</button></div></div>`;
    const area = $('.pkjarea', pad), base = $('.pkjbase', pad), knob = $('.pkjknob', pad), hornB = $('.pkhorn', pad), R = 40;
    let jid = null, jx = 0, jy = 0, pthr = 0;
    const setThr = () => { thr = pthr; if (thr) press(); }; // 前進/倒車只有按鈕管
    area.addEventListener('pointerdown', e => {
      e.preventDefault();
      if (jid != null) return;
      jid = e.pointerId; jx = e.clientX; jy = e.clientY;
      try { area.setPointerCapture(e.pointerId); } catch (_) { /* 模擬的觸控沒辦法捕捉 */ }
      const r = area.getBoundingClientRect();
      base.style.left = (jx - r.left) + 'px'; base.style.top = (e.clientY - r.top) + 'px';
      base.classList.add('on');
      knob.style.transform = '';
    });
    area.addEventListener('pointermove', e => {
      if (e.pointerId !== jid) return;
      let dx = e.clientX - jx, dy = e.clientY - jy;
      const d = Math.hypot(dx, dy);
      if (d > R) { dx *= R / d; dy *= R / d; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      // 搖桿指的是畫面上的方向(上下左右是絕對的);車子會自己轉過去,前進/倒車由按鈕決定
      jdir = Math.hypot(dx, dy) > R * 0.35 ? Math.atan2(dy, L.inv ? -dx : dx) : null;
    });
    const jup = e => { if (e.pointerId !== jid) return; jid = null; jdir = null; base.classList.remove('on'); base.style.left = base.style.top = ''; knob.style.transform = ''; };
    area.addEventListener('pointerup', jup); area.addEventListener('pointercancel', jup);
    const pedal = (b, val) => {
      b.addEventListener('pointerdown', e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (_) { /* 同上 */ } pthr = val; b.classList.add('on'); setThr(); });
      const up = () => { if (pthr === val) pthr = 0; b.classList.remove('on'); setThr(); };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
    };
    pedal($('.pkgo', pad), 1); pedal($('.pkrev', pad), -1);
    hornB.addEventListener('pointerdown', e => { e.preventDefault(); horn(); });
  }
  const keys = new Set();
  const kd = e => {
    if (!stage.isConnected) return;
    const k = e.key;
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'a', 'd', 'w', 's', ' '].includes(k)) e.preventDefault();
    if (k === ' ' || k === 'h') { horn(); return; }
    keys.add(k); keyUpd(); if (thr) press();
  };
  const ku = e => { keys.delete(e.key); keyUpd(); };
  const keyUpd = () => {
    const L1 = keys.has('ArrowLeft') || keys.has('a'), R1 = keys.has('ArrowRight') || keys.has('d');
    if (L1 || R1 || S.kbSteer) { steerIn = (R1 ? 1 : 0) - (L1 ? 1 : 0); S.kbSteer = L1 || R1; }
    const F = keys.has('ArrowUp') || keys.has('w'), B = keys.has('ArrowDown') || keys.has('s');
    if (F || B || S.kbGas) { thr = F ? 1 : B ? -1 : 0; S.kbGas = F || B; }
  };
  if (!o.spectate) { window.addEventListener('keydown', kd); window.addEventListener('keyup', ku); }
  function press() { if (live && !started && !o.battle) { started = true; t0 = performance.now(); if (L.inv) say(PK_MSG.inv, '#c4b5fd'); } }
  function horn() {
    if (!live || hornCd > 0) return;
    hornCd = 0.8; boost = 2;
    beep(415, 0.16, 'square', 0.09); beep(330, 0.2, 'square', 0.08, 0.17);
    say(PK_MSG.horn, '#ffe066');
  }

  // ---------- 每一幀 ----------
  function crash(hit) {
    const kind = PK_MSG[hit.k] && hit.k !== 'car' ? hit.k : 'crash';
    if (cool <= 0) {
      crashes++; pen += kind === 'duck' ? 3 : 2;
      say(PK_MSG[kind], kind === 'duck' ? '#ffe066' : '#ff8a8a');
      view.shake(); buzz(60);
      if (kind === 'duck') { beep(900, 0.06, 'square', 0.08); beep(760, 0.08, 'square', 0.08, 0.09); }
      else { beep(120, 0.18, 'sawtooth', 0.14); beep(80, 0.2, 'square', 0.08, 0.05); }
      cEl.textContent = '💥 ' + crashes;
      cEl.classList.remove('bump'); void cEl.offsetWidth; cEl.classList.add('bump');
    }
    cool = 0.6;
  }
  function step(dt) {
    const c = S.car;
    cool -= dt; hornCd -= dt; boost = Math.max(0, boost - dt);
    // 鴨子、推車移動
    S.ducks = L.ducks.map((d, i) => { dph[i] += dt * d.sp * (boost > 0 ? 3 : 1); return Array.from({ length: d.n }, (_, k) => { const [x, dir] = pingpong(dph[i] - k * 0.62, d.x0, d.x1); return { x, y: d.y, dir }; }); });
    S.carts = L.carts.map((cc, i) => { cph[i] += dt * cc.sp; const [x, dir] = pingpong(cph[i], cc.x0, cc.x1); return { x, y: cc.y, dir }; });
    S.movers = L.movers.map((mv, i) => { mph[i] += dt * mv.sp; const [x, dir] = pingpong(mph[i], mv.x0, mv.x1); return { x, y: mv.y, dir }; });
    // 阿姨搶車位:倒數完就開進格子
    if (L.thief && started && !done) {
      const left = L.thief - (performance.now() - t0) / 1000;
      if (thEl) { thEl.textContent = '🛒 阿姨 ' + Math.max(0, Math.ceil(left)); thEl.classList.toggle('warn', left < 6); }
      if (left <= 0 && !S.thief) {
        S.thief = { u: 0 };
        live = false; failed = true; thr = 0;
        say('阿姨來了!!', '#ff6fae'); beep(415, 0.3, 'square', 0.09); beep(330, 0.4, 'square', 0.08, 0.3);
      }
    }
    if (S.thief) {
      const T = S.thief, Sp = L.spot, d = (1 - Math.min(1, T.u)) * (Sp.l / 2 + 9);
      T.u += dt / 2.2;
      T.x = Sp.x - Math.cos(Sp.a) * d; T.y = Sp.y - Math.sin(Sp.a) * d; T.a = Sp.a;
      if (T.u >= 1.4 && !T.told) { T.told = true; if (o.onFail) o.onFail(); }
    }
    if (!c) return;
    if (!live) { c.v *= Math.max(0, 1 - dt * 6); S.guide = 0; return; }
    let sIn = L.inv ? -steerIn : steerIn; // 鍵盤:左右是相對方向盤
    if (jdir != null && thr) { // 搖桿:車頭(前進)或車尾(倒車)要對準搖桿指的方向;倒車時方向盤的作用是相反的
      if (L.truck && thr < 0) { // 卡車倒車:要讓「車廂」對準方向。車頭先偏到車廂的一邊,車廂才會慢慢轉過去
        const aStar = c.ta - Math.max(-0.9, Math.min(0.9, pkWrap(jdir + Math.PI - c.ta) * 1.6));
        sIn = Math.max(-1, Math.min(1, pkWrap(c.a - aStar) * 2.4));
      } else {
        const err = pkWrap((thr > 0 ? jdir : jdir + Math.PI) - c.a);
        sIn = Math.max(-1, Math.min(1, err * 2.4)) * (thr > 0 ? 1 : -1);
      }
    }
    c.steer += (sIn - c.steer) * Math.min(1, dt * 9);
    S.guide = thr ? Math.sign(thr) : c.v < -0.05 ? -1 : 1;
    S.braking = false;
    if (spin) { c.a += spin.w * dt; c.ta += pkWrap(c.a - c.ta) * Math.min(1, dt * 3); c.v *= Math.max(0, 1 - dt * 1.8); spin.t -= dt; if (spin.t <= 0) spin = null; }
    else if (thr > 0) { if (c.v < 0) { c.v = Math.min(0, c.v + 12 * dt); S.braking = true; } else c.v = Math.min(PK.VF, c.v + 4.2 * dt); }
    else if (thr < 0) { if (c.v > 0) { c.v = Math.max(0, c.v - 12 * dt); S.braking = true; } else c.v = Math.max(-PK.VR, c.v - 3.4 * dt); }
    else { const s = Math.sign(c.v); c.v = s * Math.max(0, Math.abs(c.v) - 7 * dt); S.braking = Math.abs(c.v) > 0.05; }
    if (c.v < -0.1) { S.braking = true; beepT -= dt; if (beepT <= 0) { beepT = 0.5; beep(1250, 0.05, 'sine', 0.035); } } // 倒車嗶嗶
    if (Math.abs(c.v) > 0.001) {
      const [nx, ny, na, nta] = pkStep(L, [c.x, c.y, c.a, c.ta], c.v * dt, spin ? 0 : c.steer * VS);
      const boxes = pkBoxes(L, nx, ny, na, nta);
      const dyn = [];
      S.ducks.forEach(line => line.forEach(d => dyn.push({ k: 'duck', x: d.x, y: d.y, a: 0, hl: 0.42, hw: 0.32 })));
      S.carts.forEach(cc => dyn.push({ k: 'cart', x: cc.x, y: cc.y, a: 0, hl: 0.55, hw: 0.35 }));
      S.movers.forEach((mv, i) => dyn.push({ k: 'mover', x: mv.x, y: mv.y, a: 0, hl: PK_LEN[L.movers[i].kind] / 2, hw: PK.CW / 2 }));
      const hit = pkJack(L, na, nta) ? { k: 'jack' } : pkHit(L, nx, ny, na, undefined, undefined, nta) || dyn.find(d => boxes.some(b => Math.hypot(d.x - b.x, d.y - b.y) < d.hl + b.hl + 2.2 && busObbHit(b.x, b.y, b.a, b.hl, b.hw, d.x, d.y, 0, d.hl, d.hw)));
      if (hit && hit.k === 'cone') { // 三角錐被撞飛(扣 1 秒,車子繼續走)
        hit.gone = true; hit.fly = { t0: performance.now(), vx: Math.cos(c.a) * c.v * 1.4 + (Math.random() - 0.5) * 2, vy: Math.sin(c.a) * c.v * 1.4 + (Math.random() - 0.5) * 2 };
        pen += 1; say(PK_MSG.cone, '#ffb36b'); beep(520, 0.08, 'triangle', 0.1); beep(780, 0.1, 'triangle', 0.08, 0.08);
        c.v *= 0.75; c.x = nx; c.y = ny; c.a = na; c.ta = nta;
      } else if (hit && hit.k === 'jack') { // 折刀了:車頭和車廂夾太緊,不准再往這個方向開(不扣時間)
        c.v = 0;
        if (cool <= 0) { cool = 0.9; say(PK_MSG.jack, '#c4b5fd'); beep(160, 0.15, 'square', 0.08); }
      } else if (hit) { crash(hit); c.v = -c.v * 0.3; c.bump = 0.06; }
      else { c.x = nx; c.y = ny; c.a = na; c.ta = nta; }
    }
    c.bump *= Math.max(0, 1 - dt * 8);
    // 減速丘:開太快會彈起來、變慢
    bumpCd -= dt;
    L.bumps.forEach(b => {
      if (Math.abs(b.y - c.y) > 3 || !busObbHit(c.x, c.y, c.a, PK.L / 2, PK.CW / 2, (b.x0 + b.x1) / 2, b.y, 0, (b.x1 - b.x0) / 2, 0.3)) return;
      if (Math.abs(c.v) > 2.3) { c.v = Math.sign(c.v) * 1.4; c.bump = 0.14; if (bumpCd <= 0) { bumpCd = 1; say(PK_MSG.bump, '#ffc61a'); beep(140, 0.08, 'square', 0.1); beep(140, 0.08, 'square', 0.1, 0.12); buzz(30); } }
      else if (bumpCd <= 0) { bumpCd = 0.5; c.bump = 0.04; }
    });
    // 香蕉皮
    L.bananas.forEach(b => {
      if (b.gone || Math.hypot(b.x - c.x, b.y - c.y) > 2.6) return;
      if (!pkBoxes(L, c.x, c.y, c.a, c.ta).some(bx => busObbHit(bx.x, bx.y, bx.a, bx.hl, bx.hw, b.x, b.y, 0, 0.4, 0.4))) return;
      b.gone = true; spin = { w: (Math.random() < 0.5 ? -1 : 1) * 7, t: 0.6 }; c.v = Math.sign(c.v || 1) * Math.max(2.5, Math.abs(c.v));
      pen += 1; say(PK_MSG.banana, '#ffe14d'); beep(600, 0.4, 'sine', 0.06); beep(300, 0.4, 'sine', 0.05, 0.2);
    });
    // 停好了嗎:位置對、方向對、車子停住 0.8 秒
    S.inSpot = pkIn(L, c.x, c.y, c.a, 0, c.ta) && !spin;
    if (S.inSpot && Math.abs(c.v) < 0.35 && started) S.hold = Math.min(1, S.hold + dt / 0.8); else S.hold = Math.max(0, S.hold - dt * 2);
    holdEl.classList.toggle('on', S.inSpot);
    $('i', holdEl).style.width = Math.round(S.hold * 100) + '%';
    $('span', holdEl).textContent = Math.abs(c.v) < 0.35 ? '停穩中…' : '停進來了,踩煞車!';
    if (S.hold >= 1) finish();
  }
  function finish() {
    if (done) return;
    done = true; live = false; thr = 0;
    const ms = Math.round(performance.now() - t0);
    holdEl.classList.remove('on');
    beep(660, 0.1, 'triangle', 0.1); beep(880, 0.12, 'triangle', 0.1, 0.1); beep(1320, 0.2, 'triangle', 0.1, 0.22);
    if (o.onFinish) o.onFinish({ ms, pen, crashes, total: ms / 1000 + pen });
  }
  let poseT = 0;
  function frame(now) {
    if (!stage.isConnected) { api.destroy(); return; }
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    for (let k = 0, n = Math.ceil(dt / 0.017); k < n; k++) step(dt / n);
    if (started && !done) tEl.textContent = '⏱ ' + ((performance.now() - t0) / 1000 + pen).toFixed(1);
    if (S.car && live && o.onPose && (poseT -= dt) <= 0) { poseT = 0.2; o.onPose(S.car.x, S.car.y, S.car.a); }
    // 教練示範
    if (demo) {
      const u = (now - demo.t0) / 1000;
      let i = 0;
      while (i < demo.tl.length - 1 && demo.tl[i + 1][0] < u) i++;
      const A = demo.tl[i], B = demo.tl[Math.min(i + 1, demo.tl.length - 1)], f = B[0] > A[0] ? Math.min(1, (u - A[0]) / (B[0] - A[0])) : 1;
      let da = B[3] - A[3]; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
      S.ghosts.set('demo', { x: A[1] + (B[1] - A[1]) * f, y: A[2] + (B[2] - A[2]) * f, a: A[3] + da * f, color: '#7cc4ff', label: '教練示範' });
      if (u > demo.tl[demo.tl.length - 1][0] + 1.5) { demo = null; S.ghosts.delete('demo'); }
    }
    view.render(now, S, dt);
    raf = requestAnimationFrame(frame);
  }
  let demo = null;
  raf = requestAnimationFrame(t => { last = t; frame(t); });
  const api = {
    S,
    begin() { live = !o.spectate; started = true; t0 = performance.now(); if (L.inv) say(PK_MSG.inv, '#c4b5fd'); }, // 連線對戰:倒數完一起開始計時
    stop() { live = false; thr = 0; },
    setGhost(id, x, y, a, color, label) { const gh = S.ghosts.get(id); if (gh) Object.assign(gh, { x, y, a }); else S.ghosts.set(id, { x, y, a, color, label }); },
    dropGhost(id) { S.ghosts.delete(id); },
    playDemo() { // 教練開一次給你看(照自動解法)
      const path = pkReplay(L, PK_PATH[L.n - 1]);
      let t = 0;
      const tl = [[0, path[0][0], path[0][1], path[0][2]]];
      for (let i = 1; i < path.length; i++) { t += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]) / (path[i][3] > 0 ? 3.2 : 2); if (i > 1 && path[i][3] !== path[i - 1][3]) t += 0.7; tl.push([t, path[i][0], path[i][1], path[i][2]]); }
      demo = { t0: performance.now() + 300, tl };
    },
    destroy() {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku);
      view.dispose();
    },
  };
  return api;
}

/* ---------- 單人闖關:100 關,有星星、可以選關、密碼 0522 跳關 ---------- */
function pkStars(total, par) { return total <= par ? 3 : total <= par * 1.6 ? 2 : 1; }
function pkComment(st, cr) {
  if (st === 3 && !cr) return pick(['神之停車!駕訓班教練落淚', '完美!可以去考職業停車手', '這技術…你是代客泊車的吧']);
  if (st === 3) return pick(['很快!雖然有點擦撞', '速度滿分,保險公司扣分']);
  if (cr >= 4) return pick(['保險公司已經在路上了…', '你是來停車還是來玩碰碰車', '附近的車主都在哭']);
  if (st === 2) return pick(['不錯喔!再快一點就三顆星', '穩穩的,有停進去就好']);
  return pick(['有停進去就是好車手!', '慢慢來比較快', '至少沒有停到隔壁格']);
}
function parkGame() {
  resetView();
  app.innerHTML = '';
  const stars = () => { const a = store.get('parkStars', []); return Array.isArray(a) ? a : []; };
  const unlocked = () => !!store.get('parkKey', false);
  const NL = PK_PLAN.length;
  const maxLv = () => (unlocked() ? NL : Math.min(NL, Math.max(1, store.get('parkMax', 1) | 0)));
  let level = Math.min(maxLv(), Math.max(1, store.get('parkLevel', 1) | 0)), sess = null, LD = null;
  const scr = el('div', 'screen pkg');
  setTimeout(() => { scr.style.animation = 'none'; scr.style.opacity = 1; }, 450); // 同上:淡入卡住就會霧霧的
  scr.innerHTML = `
    <div class="bgtop">
      <button class="iconbtn pkback" aria-label="回首頁">✕</button>
      <div class="bglv pklv">第 <b>1</b> 關<i class="pkname"></i></div>
      <button class="iconbtn pkdemo" aria-label="教練示範">👻</button>
      <button class="iconbtn pkretry" aria-label="重來">↻</button>
    </div>
    <div class="pkstage"><div class="bgov pkov"></div><div class="pktip"></div></div>
    <div class="pkpadw"></div>`;
  app.appendChild(scr);
  const stage = $('.pkstage', scr), ov = $('.pkov', scr), padW = $('.pkpadw', scr), tipEl = $('.pktip', scr);
  ov.innerHTML = '<div class="bgcard"><div class="bgbig">' + ui('glass') + '</div><h2>停車大師</h2><p>載入 3D 停車場中…</p></div>';
  ov.classList.add('on');
  function start(n, quiet) {
    level = n;
    store.set('parkLevel', n);
    if (sess) sess.destroy();
    $$('.pkhud, .pkmsg, .pkhold', stage).forEach(x => x.remove());
    const L = parkLevel(n);
    $('.pklv b', scr).textContent = n;
    $('.pkname', scr).textContent = L.name;
    ov.className = 'bgov pkov';
    tipEl.innerHTML = `<b>${esc(L.name)}</b>${esc(L.tip)}<small>⭐⭐⭐ ${L.par} 秒內 · 撞車 +2 秒</small>`;
    tipEl.classList.toggle('off', !!quiet);
    if (!quiet) setTimeout(() => tipEl.classList.add('off'), 3800);
    sess = pkSession(LD, L, {
      stage, pad: padW, color: '#ffd23f',
      onFail: () => {
        SFX.bad(); buzz([100, 60, 160]);
        ov.innerHTML = `<div class="bgcard"><div class="bgbig">🛒</div><h2>車位被搶走了!</h2><p class="pkcom">「${pick(['阿姨:少年仔,下次快一點', '阿姨:這格我先看到的', '阿姨已經去逛週年慶了'])}」</p>
          <button class="btn big orange pkagain"><span class="bi">↻</span><span class="bt">再挑戰一次</span></button><div class="pkrow"><button class="btn white sm pkmenu">☰ 選關</button></div></div>`;
        ov.classList.add('on');
      },
      onFinish: r => {
        const st = pkStars(r.total, L.par), arr = stars();
        arr[n - 1] = Math.max(arr[n - 1] || 0, st);
        store.set('parkStars', arr);
        store.set('parkMax', Math.max(store.get('parkMax', 1) | 0, Math.min(NL, n + 1)));
        if (st === 3) { SFX.win(); confetti(); } else SFX.good();
        buzz([60, 60, 120]);
        setTimeout(() => {
          ov.innerHTML = `<div class="bgcard"><div class="pkstars">${[1, 2, 3].map(k => `<span class="${k <= st ? 'on' : ''}" style="animation-delay:${k * 0.18}s">★</span>`).join('')}</div>
            <h2>第 ${n} 關 停好了!</h2><p class="pkres">⏱ <b>${r.total.toFixed(1)}</b> 秒${r.pen ? `<small>(開車 ${(r.ms / 1000).toFixed(1)} + 罰 ${r.pen})</small>` : ''} · 💥 ${r.crashes} 次</p>
            <p class="pkcom">「${pkComment(st, r.crashes)}」</p>
            ${n < NL ? '<button class="btn big green pknext"><span class="bi">▶</span><span class="bt">下一關</span></button>' : `<p class="pkcom">🏆 ${NL} 關全破!你是停車之神!</p>`}
            <div class="pkrow"><button class="btn white sm pkagain">↻ 再一次</button><button class="btn white sm pkmenu">☰ 選關</button></div></div>`;
          ov.classList.add('on');
        }, 700);
      },
    });
  }
  function showMenu() {
    if (sess) sess.stop();
    const s = stars(), mx = maxLv(), total = s.reduce((a, b) => a + (b || 0), 0);
    ov.innerHTML = `<div class="bgcard pkmenuc"><h2>停車大師</h2>
      <p>左邊搖桿指向要去的方向(上下左右是畫面上的方向),右邊按「前進」或「倒車」,把車停進<b>發光的格子</b>!撞車、撞鴨子會扣時間 🦆</p>
      <div class="pkgrid">${Array.from({ length: NL }, (_, i) => { const n = i + 1, lock = n > mx; return `<button class="pkl${lock ? ' lock' : ''}${n === level ? ' cur' : ''}" data-n="${n}" ${lock ? 'disabled' : ''}><b>${lock ? '🔒' : n}</b><small>${lock ? '' : '★'.repeat(s[i] || 0) + '☆'.repeat(3 - (s[i] || 0))}</small></button>`; }).join('')}</div>
      <p class="pktot">⭐ ${total} / ${NL * 3}</p>
      ${unlocked() ? '' : '<button class="btn white sm pkkey">🔑 輸入密碼</button>'}</div>`;
    ov.classList.add('on');
  }
  ov.addEventListener('click', e => {
    const b = e.target.closest('.pkl');
    if (b && !b.disabled) { start(+b.dataset.n); return; }
    if (e.target.closest('.pknext')) start(level + 1);
    else if (e.target.closest('.pkagain')) start(level);
    else if (e.target.closest('.pkmenu')) showMenu();
    else if (e.target.closest('.pkkey')) {
      const k = $('.pkkey', ov);
      k.outerHTML = '<div class="bgkeyrow"><input class="bgkeyin" type="password" inputmode="numeric" maxlength="8" placeholder="密碼" autocomplete="off"><button class="btn green sm pkkeyok">確定</button></div>';
      $('.bgkeyin', ov).focus();
    } else if (e.target.closest('.pkkeyok')) tryKey();
  });
  ov.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.closest('.bgkeyin')) tryKey(); });
  function tryKey() {
    const inp = $('.bgkeyin', ov);
    if (inp && inp.value.trim() === '0522') { store.set('parkKey', true); SFX.win(); toast('🔓 已解鎖全部關卡!'); showMenu(); }
    else if (inp) { inp.value = ''; inp.classList.remove('bad'); void inp.offsetWidth; inp.classList.add('bad'); SFX.bad(); buzz(80); }
  }
  $('.pkback', scr).addEventListener('click', () => { if (sess) sess.destroy(); home(); });
  $('.pkretry', scr).addEventListener('click', () => { if (LD) start(level); });
  $('.pkdemo', scr).addEventListener('click', () => { if (sess) { sess.playDemo(); toast('👻 教練示範一次給你看'); } });
  $('.pklv', scr).addEventListener('click', () => { if (LD) showMenu(); });
  glbLoad('assets/parking.glb').then(L => {
    if (!scr.isConnected) return;
    LD = L;
    start(level, true);
    showMenu();
  }).catch(e => {
    console.warn('停車大師 3D 載入失敗', e);
    ov.innerHTML = '<div class="bgcard"><div class="bgbig">😢</div><h2>3D 載入失敗</h2><p>這支手機或瀏覽器不支援 3D,或是網路斷了。換個瀏覽器再試試!</p><button class="btn big blue pkhome"><span class="bi">◀</span><span class="bt">回首頁</span></button></div>';
    $('.pkhome', ov).addEventListener('click', () => home());
  });
}

/* ---------- 連線對戰:停車大對決(3 局,大家停同一個停車場,最快停好的拿最多分) ---------- */
const PKB = { R: 3, T: 90, PTS: [5, 3, 2, 1] };
function hParking(H) {
  let round = 0, phase = 'idle', tok = 0, t0 = 0;
  const tot = {}, ps = {}, NL = PK_PLAN.length, pickLv = (a, b) => { const ok = []; for (let n = a; n <= b; n++) if (!PK_PLAN[n - 1].truck) ok.push(n); return pick(ok); }, lvs = [pickLv(3, 30), pickLv(31, 70), pickLv(71, NL)]; // 對戰不抽卡車關(卡車的影子車畫不出來)
  H.players.forEach(s => { tot[s] = 0; });
  function startRound() {
    round++;
    const lv = lvs[round - 1];
    H.players.forEach(s => { ps[s] = { done: 0, sc: 0, cr: 0 }; });
    phase = 'cd';
    H.bc({ t: 'g', e: 'prep', rd: round, R: PKB.R, lv });
    H.s.after(2600, () => H.countdown(() => {
      phase = 'play';
      t0 = Date.now();
      H.bc({ t: 'g', e: 'round', rd: round, R: PKB.R, lv, T: PKB.T, order: H.players });
      const my = ++tok;
      H.s.after(PKB.T * 1000, () => { if (my === tok && phase === 'play') endRound(); });
    }));
  }
  const fins = () => H.players.filter(s => ps[s].done).sort((a, b) => ps[a].sc - ps[b].sc);
  function endRound() {
    phase = 'rend'; tok++;
    const fin = fins(), pts = {};
    fin.forEach((s, k) => { pts[s] = PKB.PTS[k] || 1; tot[s] += pts[s]; });
    H.players.forEach(s => { H.scores[s] = tot[s]; });
    H.bc({ t: 'score', scores: H.scores });
    H.bc({ t: 'g', e: 'rend', rd: round, fin, pts, tot, sc: Object.fromEntries(fin.map(s => [s, ps[s].sc])), cr: Object.fromEntries(fin.map(s => [s, ps[s].cr])), last: round >= PKB.R });
    H.s.after(5200, () => (round >= PKB.R ? H.finish() : startRound()));
  }
  const allDone = () => H.active().every(s => ps[s] && ps[s].done);
  return {
    start() { startRound(); },
    input(slot, m) {
      const p = ps[slot];
      if (phase !== 'play' || !p) return;
      if (m.e === 'pos') { H.bc({ t: 'g', e: 'pos', s: slot, x: +m.x || 0, y: +m.y || 0, a: +m.a || 0 }); return; }
      if (m.e === 'done' && !p.done) {
        p.done = Date.now();
        p.cr = Math.max(0, +m.cr || 0);
        p.sc = Math.max(1000, Math.min(p.done - t0 + 500, +m.ms || 0)) + Math.max(0, +m.pen || 0) * 1000;
        const rank = fins().indexOf(slot) + 1;
        H.bc({ t: 'g', e: 'fin', s: slot, sc: p.sc, cr: p.cr, rank });
        if (allDone()) H.s.after(1500, () => { if (phase === 'play') endRound(); });
      }
    },
    presence() { if (phase === 'play' && allDone()) endRound(); },
  };
}
function vParking(V) {
  const me = V.me;
  V.stage('<div class="pkstage"><div class="pkseats"></div><div class="pkcover on"><div class="big">🅿️</div><div>停車大對決</div><div class="small">載入 3D 停車場中…</div></div></div>');
  const stage = $('.pkstage', V.root), cover = $('.pkcover', stage), seats = $('.pkseats', stage);
  let LD = null, sess = null, order = [], st = {}, pending = null, endAt = 0, timer = null;
  glbLoad('assets/parking.glb').then(L => { LD = L; if (pending) { const m = pending; pending = null; V.on(m); } })
    .catch(() => { cover.innerHTML = '<div class="big">😢</div><div>3D 載入失敗</div><div class="small">這支手機不支援 3D,只能看比分了</div>'; });
  const fmt = ms => (ms / 1000).toFixed(1);
  function renderSeats() {
    seats.innerHTML = order.map(s => {
      const p = pinfo(s), o = st[s] || {};
      return `<span class="pkseat${s === me ? ' me' : ''}" style="--pc:${p.color}">${p.emoji}<b>${s === me ? '你' : esc(p.name)}</b>${o.sc ? `<em>${['🥇', '🥈', '🥉', '🎀'][o.rank - 1] || '✅'} ${fmt(o.sc)}s</em>` : '<em>🚗</em>'}</span>`;
    }).join('');
  }
  V.countdown = k => {
    cover.innerHTML = cdHTML(k);
    cover.classList.add('on');
    if (k > 0) SFX.tick(); else SFX.go();
  };
  V.on = m => {
    if (m.e === 'prep' || m.e === 'round') {
      if (!LD) { pending = m; return; }
      const L = parkLevel(m.lv);
      if (m.e === 'prep') {
        if (sess) sess.destroy();
        $$('.pkhud, .pkmsg, .pkhold', stage).forEach(x => x.remove());
        order = H_order(m);
        sess = pkSession(LD, L, { stage, pad: V.pad, color: pinfo(me).color, battle: true, wait: true, onPose: (x, y, a) => V.send({ e: 'pos', x: +x.toFixed(2), y: +y.toFixed(2), a: +a.toFixed(3) }),
          onFail: () => { cover.innerHTML = '<div class="big">🛒</div><div>車位被阿姨搶走了!</div><div class="small">這局沒分…看別人停吧</div>'; cover.classList.add('on'); },
          onFinish: r => { V.send({ e: 'done', ms: r.ms, pen: r.pen, cr: r.crashes }); cover.innerHTML = `<div class="big">🅿️</div><div>停好了!${r.total.toFixed(1)} 秒</div><div class="small">等其他人停好…</div>`; setTimeout(() => cover.classList.add('on'), 600); } });
        cover.innerHTML = `<div class="small">第 ${m.rd} / ${m.R} 局 · 第 ${m.lv} 關</div><div class="big">🅿️</div><div>${esc(L.name)}</div><div class="small">${esc(L.tip)}</div>`;
        cover.classList.add('on');
        st = {};
      } else {
        order = m.order;
        st = {};
        renderSeats();
        cover.classList.remove('on');
        if (m.order.includes(me)) sess.begin(); else toast('觀戰中');
        endAt = Date.now() + m.T * 1000;
        clearInterval(timer);
        timer = setInterval(() => { if (!stage.isConnected) return clearInterval(timer); const left = Math.max(0, Math.ceil((endAt - Date.now()) / 1000)); seats.dataset.t = left; }, 300);
      }
    } else if (m.e === 'pos') {
      if (m.s !== me && sess) sess.setGhost(m.s, m.x, m.y, m.a, pinfo(m.s).color, pinfo(m.s).name);
    } else if (m.e === 'fin') {
      st[m.s] = { sc: m.sc, rank: m.rank, cr: m.cr };
      renderSeats();
      if (m.s !== me) beep(990, 0.1, 'sine', 0.1);
      else if (m.rank === 1) SFX.win();
    } else if (m.e === 'rend') {
      clearInterval(timer);
      if (sess) sess.stop();
      const rows = Object.keys(m.tot).map(Number).sort((a, b) => m.tot[b] - m.tot[a]).map(s => {
        const k = m.fin.indexOf(s);
        return `<span>${k >= 0 ? ['🥇', '🥈', '🥉', '🎀'][k] : '💤'} ${pinfo(s).emoji} ${s === me ? '你' : esc(pinfo(s).name)} ${k >= 0 ? `<small>${fmt(m.sc[s])}s${m.cr[s] ? ` 💥${m.cr[s]}` : ''}</small>` : '<small>沒停好</small>'} <b>${k >= 0 ? `+${m.pts[s]}` : '+0'}</b><i>共 ${m.tot[s]} 分</i></span>`;
      }).join('');
      cover.innerHTML = `<div class="small">第 ${m.rd} 局結果</div><div class="ffinal">${rows}</div><div class="small">${m.last ? '比賽結束!' : '下一局更難…'}</div>`;
      cover.classList.add('on');
    }
  };
  const H_order = m => m.order || order;
}

/* =========================================================
   撲克牌桌共用(大老二 🃏、排七 7️⃣):Blender 算出來的牌桌背景(assets/cardtable.jpg)、牌的畫法、手牌、座位
   牌的編號沿用心臟病:0~51,點數 = id % 13 + 1(A=1…K=13),花色 = Math.floor(id / 13)(♠ ♥ ♦ ♣)
   手牌是私密的:房主用 H.to 只傳給那位玩家
   ========================================================= */
const cdRank = c => c % 13 + 1, cdSuit = c => Math.floor(c / 13);
const cdLabel = c => HEART_RANK[cdRank(c)] + HEART_SUIT[cdSuit(c)];
const cdCard = (c, cls) => `<span class="ck${cls ? ' ' + cls : ''}" data-c="${c}">${heartCard(c)}</span>`;
const cdMini = c => `<span class="cm${cdSuit(c) === 1 || cdSuit(c) === 2 ? ' red' : ''}"><b>${HEART_RANK[cdRank(c)]}</b><i>${HEART_SUIT[cdSuit(c)]}</i></span>`;
// 牌桌畫面:上面是對手的座位,中間是桌面,下面是自己的手牌和按鈕
function cdTable(V, title) {
  V.root.classList.add('cdgame');
  V.stage(`<div class="cdtab"><div class="cdops"></div><div class="cdmid"></div><div class="cdmsg"></div></div>`);
  V.pad.innerHTML = `<div class="cdme"><div class="cdmeinfo"></div><div class="cdhand"></div><div class="cdbtns"></div></div>`;
  const T = { ops: $('.cdops', V.root), mid: $('.cdmid', V.root), msg: $('.cdmsg', V.root), hand: $('.cdhand', V.pad), btns: $('.cdbtns', V.pad), info: $('.cdmeinfo', V.pad) };
  // 手機橫拿(畫面很矮):手牌在右半邊,高度要扣掉上面的資訊和下面的按鈕,不然按鈕會被擠出畫面
  T.short = () => innerWidth > innerHeight && innerHeight < 560;
  T.budget = () => (T.short() ? Math.max(90, V.root.clientHeight - 130) : Infinity);
  T.say = (html, ms) => { T.msg.innerHTML = html; T.msg.classList.remove('on'); void T.msg.offsetWidth; T.msg.classList.add('on'); clearTimeout(T.mt); if (ms) T.mt = setTimeout(() => T.msg.classList.remove('on'), ms); };
  // 對手的座位:頭像、名字、剩幾張(小小的牌背)、狀態
  T.seats = (order, me, counts, turn, tag) => {
    T.ops.innerHTML = order.filter(s => s !== me).map(s => {
      const p = pinfo(s), n = counts[s] || 0;
      return `<div class="cdop${turn === s ? ' now' : ''}${p.online ? '' : ' off'}" style="--c:${p.color}">
        <span class="cdav">${p.emoji}</span><b>${esc(p.name)}</b>
        <span class="cdbacks">${Array.from({ length: Math.min(n, 13) }, (_, i) => `<i style="--k:${i}"></i>`).join('')}</span>
        <em class="cdcnt">${n} 張</em>${tag ? tag(s) : ''}${turn === s ? '<span class="cdthink">思考中…</span>' : ''}</div>`;
    }).join('');
  };
  // 自己的手牌:疊在一起排開,點一下抬起來(選取)
  T.drawHand = (cards, sel, can, bySuit) => {
    const w = T.hand.clientWidth || 340, n = cards.length;
    if (bySuit) { // 排七:一種花色一排(牌已經依花色排好),每張牌都看得到完整的牌角,牌可以做大
      const groups = [0, 1, 2, 3].map(su => cards.filter(c => cdSuit(c) === su)).filter(g => g.length);
      const cw = Math.max(40, Math.min(88, Math.max(72, w * 0.24), (T.budget() - 24) / (1.4 + (groups.length - 1) * 0.518))), rowH = cw * 1.4 * 0.37;
      T.hand.style.setProperty('--cw', cw + 'px');
      T.hand.style.height = cw * 1.4 + (groups.length - 1) * rowH + 24 + 'px';
      T.hand.innerHTML = groups.map((g, r) => {
        const step = g.length > 1 ? Math.min(cw * 0.78, (w - cw - 8) / (g.length - 1)) : 0, x0 = 4;
        return g.map((c, j) => cdCard(c, (sel && sel.has(c) ? 'sel' : '') + (can && !can(c) ? ' dim' : '') + (can && can(c) ? ' ok' : '')).replace('class="ck', `style="left:${x0 + j * step}px;top:${20 + r * rowH}px;z-index:${r * 20 + j + 1}" class="ck`)).join('');
      }).join('');
      return;
    }
    // 牌放大、疊多一點(看露出來的牌角);超過 8 張就排兩排(後排是小的、前排是大的),每張可以更大
    const rows = n > 8 ? 2 : 1, per = Math.ceil(n / rows);
    const cw = Math.max(40, Math.min(rows === 2 ? Math.min(96, Math.max(64, w * 0.26)) : Math.min(88, Math.max(58, w * 0.21)), (T.budget() - 24) / (1.4 + (rows - 1) * 0.728))), rowH = cw * 1.4 * 0.52;
    T.hand.style.setProperty('--cw', cw + 'px');
    T.hand.style.height = cw * 1.4 + (rows - 1) * rowH + 24 + 'px';
    T.hand.innerHTML = cards.map((c, i) => {
      const row = i < per ? 0 : 1, j = row ? i - per : i, m = row ? n - per : per;
      const step = m > 1 ? Math.min(cw * 0.7, (w - cw) / (m - 1)) : 0, x0 = (w - (cw + step * (m - 1))) / 2;
      return cdCard(c, (sel && sel.has(c) ? 'sel' : '') + (can && !can(c) ? ' dim' : '') + (can && can(c) ? ' ok' : '')).replace('class="ck', `style="left:${x0 + j * step}px;top:${20 + row * rowH}px;z-index:${i + 1}" class="ck`);
    }).join('');
  };
  return T;
}

/* =========================================================
   大老二 🃏(2~4 人):把手上的牌最先出完的人贏
   大小:3 < 4 < … < K < A < 2;同點數比花色 ♣ < ♦ < ♥ < ♠(梅花 3 最小、黑桃 2 最大)
   可以出:單張、對子、五張牌(順子、葫蘆、鐵支、同花順);要出一樣張數、而且比桌上大,不然就「過」
   大家都過,最後出牌的人就可以重新自由出牌。拿到梅花 3 的人先出,第一手要包含梅花 3
   ========================================================= */
const B2_TYPE = ['', '順子', '葫蘆', '鐵支', '同花順'];
const b2Rank = c => (c % 13 + 11) % 13; // 3 → 0 … K → 10、A → 11、2 → 12
const b2Pow = c => b2Rank(c) * 4 + [3, 2, 1, 0][cdSuit(c)];
function b2Eval(cards) { // 這組牌是什麼牌型、有多大;不是合法牌型回傳 null
  const n = cards.length;
  if (n === 1) return { n, key: b2Pow(cards[0]), name: '單張' };
  if (n === 2) return cdRank(cards[0]) === cdRank(cards[1]) ? { n, key: Math.max(...cards.map(b2Pow)), name: '對子' } : null;
  if (n !== 5) return null;
  const rs = cards.map(cdRank), cnt = {};
  rs.forEach(r => { cnt[r] = (cnt[r] || 0) + 1; });
  const groups = Object.entries(cnt).map(([r, k]) => [+r, k]).sort((a, b) => b[1] - a[1]);
  if (groups[0][1] === 4) return { n, key: 3000 + b2Rank(groups[0][0] - 1), name: '鐵支' };
  if (groups[0][1] === 3 && groups[1][1] === 2) return { n, key: 2000 + b2Rank(groups[0][0] - 1), name: '葫蘆' };
  if (groups.length !== 5) return null;
  const u = rs.slice().sort((a, b) => a - b);
  let top = 0;
  if (u[4] - u[0] === 4) top = u[4];
  else if (u.join() === '1,10,11,12,13') top = 14; // 10 J Q K A
  if (!top) return null;
  const topCard = cards.find(c => cdRank(c) === (top === 14 ? 1 : top)), flush = cards.every(c => cdSuit(c) === cdSuit(cards[0]));
  return { n, key: (flush ? 4000 : 1000) + top * 4 + [3, 2, 1, 0][cdSuit(topCard)], name: flush ? '同花順' : '順子' };
}
const b2Cls = ev => (ev.n === 5 ? Math.floor(ev.key / 1000) : 0); // 1 順子、2 葫蘆、3 鐵支、4 同花順
const b2Beats = (a, b) => { // 能不能壓過桌上的牌:單張、對子要同張數;五張牌要同牌型,只有鐵支和同花順可以壓過別的牌型
  if (!b) return true;
  if (a.n !== b.n) return false;
  if (a.n < 5) return a.key > b.key;
  const ca = b2Cls(a), cb = b2Cls(b);
  return ca === cb ? a.key > b.key : ca >= 3 && ca > cb;
};
function b2Combos(hand) { // 手上所有可以出的組合(順子每種只挑幾個代表)
  const out = [], byR = {};
  const sorted = hand.slice().sort((a, b) => b2Pow(a) - b2Pow(b));
  sorted.forEach(c => { (byR[cdRank(c)] = byR[cdRank(c)] || []).push(c); });
  const add = cs => { const ev = b2Eval(cs); if (ev) out.push({ cards: cs, ev }); };
  sorted.forEach(c => add([c]));
  Object.values(byR).forEach(g => { for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) add([g[i], g[j]]); });
  for (let st = 1; st <= 10; st++) { // 順子(A2345 … 10JQKA)
    const seq = [0, 1, 2, 3, 4].map(k => ((st - 1 + k) % 13) + 1);
    if (!seq.every(r => byR[r])) continue;
    add(seq.map(r => byR[r][0]));
    add(seq.map((r, k) => (k === 4 ? byR[r][byR[r].length - 1] : byR[r][0])));
    for (let su = 0; su < 4; su++) { const cs = seq.map(r => byR[r].find(c => cdSuit(c) === su)); if (cs.every(c => c != null)) add(cs); }
  }
  const trips = Object.values(byR).filter(g => g.length >= 3), pairs = Object.values(byR).filter(g => g.length >= 2);
  trips.forEach(t => pairs.forEach(p => { if (cdRank(p[0]) !== cdRank(t[0])) add([...t.slice(0, 3), ...p.slice(0, 2)]); }));
  Object.values(byR).filter(g => g.length === 4).forEach(q => { const single = sorted.find(c => cdRank(c) !== cdRank(q[0])); if (single != null) add([...q, single]); });
  return out;
}
function b2Choose(hand, table, must, noise) { // 電腦(也用在時間到幫人出):能出就出最小的那組
  let opts = b2Combos(hand);
  if (must != null) opts = opts.filter(o => o.cards.includes(must));
  if (table) opts = opts.filter(o => b2Beats(o.ev, table.ev));
  if (!opts.length) return null;
  if (!table) { // 自己起頭:有五張的先出(一次丟比較多),再來對子,最後單張
    const pref = n => opts.filter(o => o.ev.n === n).sort((a, b) => a.ev.key - b.ev.key)[0];
    const pick5 = pref(5), pick2 = pref(2), pick1 = pref(1);
    if (pick5 && (pick5.ev.key < 2000 || hand.length <= 7) && Math.random() > noise) return pick5;
    if (pick2 && b2Rank(pick2.cards[0]) < 11 && Math.random() > noise * 0.5) return pick2;
    return pick1 || pick2 || pick5;
  }
  opts.sort((a, b) => a.ev.key - b.ev.key);
  const best = opts[0];
  if (hand.length > 6 && best.ev.n === 1 && b2Rank(best.cards[0]) === 12 && Math.random() < 0.6) return null; // 留著 2
  if (Math.random() < noise * 0.3) return null;
  return best;
}

// 錢:起始 1000、底 50、每張 10;剩 10 張以上 ×2、一張都沒出(全關)×3。輸家付給贏家(最多付到身上的錢全部給完)
const B2_MONEY = { START: 1000, BASE: 50, PER: 10, ROUNDS: 5 };
const b2Mult = (left, init) => (left === init ? 3 : left >= 10 ? 2 : 1);
const b2Pay = (left, init) => (B2_MONEY.BASE + left * B2_MONEY.PER) * b2Mult(left, init);
function hBig2(H) {
  const P = shuffle(H.players.slice()), n = P.length, TURN_MS = 35000, M = B2_MONEY;
  const money = {};
  P.forEach(s => { money[s] = M.START; });
  let round = 0, hands, init, lowCard, turnI, table, passed, first, over = false, tok = 0, last = null;
  const priv = s => H.to(s, { t: 'g', e: 'hand', hand: hands[s] });
  const pub = extra => H.bc({ t: 'g', e: 'st', order: P, round, rounds: M.ROUNDS, money, init, counts: Object.fromEntries(P.map(s => [s, hands[s].length])), turn: P[turnI], table, passed, must: first ? lowCard : null, last, left: TURN_MS, ...(extra || {}) });
  const scoreAll = () => { P.forEach(s => { H.scores[s] = Math.max(0, money[s]); }); H.bc({ t: 'score', scores: H.scores }); };
  function deal() {
    round++;
    const deck = shuffle([...Array(52).keys()]), per = n === 3 ? 17 : 13;
    hands = {};
    P.forEach((s, i) => { hands[s] = deck.slice(i * per, (i + 1) * per); });
    if (n === 3) hands[P[0]].push(deck[51]); // 3 人時剩下的一張給第一位
    init = Object.fromEntries(P.map(s => [s, hands[s].length]));
    const all = P.flatMap(s => hands[s]);
    lowCard = all.find(c => b2Pow(c) === Math.min(...all.map(b2Pow)));
    turnI = P.findIndex(s => hands[s].includes(lowCard));
    table = null; passed = []; first = true; last = null;
    P.forEach(priv); pub({ intro: 1 });
    H.s.after(1800, () => { pub(); arm(); });
  }
  function arm() {
    const my = ++tok, s = P[turnI];
    H.s.after(TURN_MS, () => { if (my !== tok || over) return; const b = b2Choose(hands[s], table, first ? lowCard : null, 0); if (b) play(s, b.cards, true); else if (table) pass(s, true); });
  }
  function next() {
    turnI = (turnI + 1) % n;
    if (table && P[turnI] === table.by) { table = null; passed = []; } // 大家都過了:最後出牌的人重新開始
    pub(); arm();
  }
  function play(s, cards, auto) {
    hands[s] = hands[s].filter(c => !cards.includes(c));
    const ev = b2Eval(cards);
    table = { cards: cards.slice().sort((a, b) => b2Pow(a) - b2Pow(b)), ev, by: s };
    passed = []; first = false;
    last = { s, type: 'play', name: ev.name, auto: !!auto };
    priv(s);
    if (!hands[s].length) return roundEnd(s);
    next();
  }
  function pass(s, auto) { passed.push(s); last = { s, type: 'pass', auto: !!auto }; next(); }
  function roundEnd(w) { // 一局結束:輸家照剩下的張數付錢給贏家
    tok++;
    const pay = {}, left = {};
    let got = 0;
    P.forEach(s => {
      if (s === w) return;
      left[s] = hands[s].length;
      const due = b2Pay(left[s], init[s]), p = Math.min(due, money[s]);
      pay[s] = { due, paid: p, mult: b2Mult(left[s], init[s]) };
      money[s] -= p; got += p;
    });
    money[w] += got;
    scoreAll();
    const broke = P.filter(s => money[s] <= 0), lastRound = round >= M.ROUNDS || broke.length > 0;
    pub({ rend: 1, winner: w, pay, got, lastRound });
    if (lastRound) {
      const top = P.slice().sort((a, b) => money[b] - money[a])[0];
      H.s.after(5200, () => { over = true; pub({ done: 1, winner: top, broke }); H.s.after(4200, H.finish); });
    } else H.s.after(5200, deal);
  }
  return {
    start() { scoreAll(); deal(); },
    input(slot, m) {
      if (over || !hands || slot !== P[turnI] || hands[slot].length === 0) return;
      if (m.e === 'pass') { if (table) { tok++; pass(slot); } return; }
      if (m.e !== 'play' || !Array.isArray(m.cards)) return;
      const cards = [...new Set(m.cards.map(Number))];
      if (!cards.length || !cards.every(c => hands[slot].includes(c))) return;
      const ev = b2Eval(cards);
      if (!ev || (first && !cards.includes(lowCard)) || (table && !b2Beats(ev, table.ev))) return;
      tok++; play(slot, cards);
    },
    presence() {
      if (over) return;
      if (P.filter(H.online).length < 2) { tok++; over = true; const top = P.filter(H.online)[0] != null ? P.filter(H.online)[0] : P[0]; pub({ done: 1, winner: top, broke: [] }); H.s.after(3000, H.finish); return; }
      if (hands && !H.online(P[turnI])) { tok++; const s = P[turnI], b = b2Choose(hands[s], table, first ? lowCard : null, 0); if (b) play(s, b.cards, true); else pass(s, true); }
    },
  };
}
function vBig2(V) {
  const me = V.me, T = cdTable(V);
  let st = null, hand = [], sel = new Set(), bySuit = false, timerT = null;
  T.btns.innerHTML = `<button class="btn white sm cdsort">↕ 排序</button><button class="btn white sm cdhint">💡 提示</button><button class="btn orange sm cdpass">過</button><button class="btn green sm cdplay">出牌</button>`;
  const playB = $('.cdplay', T.btns), passB = $('.cdpass', T.btns);
  const sorted = () => hand.slice().sort((a, b) => (bySuit ? (cdSuit(b) - cdSuit(a)) * 100 + b2Pow(a) - b2Pow(b) : b2Pow(a) - b2Pow(b)));
  const myTurn = () => st && !st.done && !st.rend && st.turn === me;
  const $$ = (n) => '$' + n;
  function canPlay() {
    if (!myTurn()) return false;
    const cs = [...sel], ev = b2Eval(cs);
    return !!ev && (!st.must || cs.includes(st.must)) && (!st.table || b2Beats(ev, st.table.ev));
  }
  function render() {
    T.drawHand(sorted(), sel);
    playB.disabled = !canPlay();
    passB.disabled = !myTurn() || !st.table;
    const ev = b2Eval([...sel]);
    T.info.innerHTML = !st ? '' : st.done || st.rend ? `💰 你有 <b>$${st.money[me]}</b>` : myTurn()
      ? `<b class="cdyou">輪到你!</b>${sel.size ? (ev ? `${ev.name}${st.table && !b2Beats(ev, st.table.ev) ? '<i>(壓不過桌上的牌)</i>' : ''}` : '<i>這不是合法的牌型</i>') : st.must ? '第一手要包含 ♣3' : st.table ? '壓過桌上的牌,或按「過」' : '自由出牌!'}`
      : `等 ${esc(pinfo(st.turn).name)} 出牌…`;
    if (st && !st.done && !st.rend) T.info.insertAdjacentHTML('beforeend', `<small class="cdwallet">💰 $${st.money[me]} · 剩 ${hand.length} 張 = −$${b2Pay(hand.length, st.init[me])}</small>`);
    V.root.classList.toggle('myturn', myTurn());
  }
  function renderTable() {
    T.seats(st.order, me, st.counts, st.done || st.rend ? null : st.turn, s => `<span class="cdmoney">💰 ${st.money[s]}</span><span class="cdstake">${b2Mult(st.counts[s], st.init[s]) > 1 ? '×' + b2Mult(st.counts[s], st.init[s]) + ' ' : ''}輸了 −$${b2Pay(st.counts[s], st.init[s])}</span>${st.passed.includes(s) ? '<span class="cdpassed">過</span>' : ''}`);
    const t = st.table;
    T.mid.innerHTML = t ? `<div class="cdlast"><div class="cdplayed" style="--cw:${t.cards.length > 2 ? 70 : 88}px">${t.cards.map((c, i) => cdCard(c).replace('class="ck', `style="--i:${i};--n:${t.cards.length}" class="ck`)).join('')}</div>
        <div class="cdwho">${pinfo(t.by).emoji} ${t.by === me ? '你' : esc(pinfo(t.by).name)} 出了 <b>${t.ev.name}</b></div></div>`
      : `<div class="cdfree">🃏<b>${st.done ? '' : (st.turn === me ? '你' : esc(pinfo(st.turn).name)) + ' 自由出牌'}</b></div>`;
  }
  T.hand.addEventListener('pointerdown', e => {
    const k = e.target.closest('.ck');
    if (!k) return;
    const c = +k.dataset.c;
    if (sel.has(c)) sel.delete(c); else sel.add(c);
    SFX.tap(); render();
  });
  $('.cdsort', T.btns).addEventListener('pointerdown', () => { bySuit = !bySuit; render(); });
  let hintI = 0;
  $('.cdhint', T.btns).addEventListener('pointerdown', () => { // 依序列出能出的組合
    if (!myTurn()) return;
    let opts = b2Combos(hand);
    if (st.must) opts = opts.filter(o => o.cards.includes(st.must));
    if (st.table) opts = opts.filter(o => b2Beats(o.ev, st.table.ev));
    opts.sort((a, b) => a.ev.n - b.ev.n || a.ev.key - b.ev.key);
    if (!opts.length) { toast('沒有牌可以壓,只能「過」'); return; }
    sel = new Set(opts[hintI++ % opts.length].cards); render();
  });
  passB.addEventListener('pointerdown', () => { if (myTurn() && st.table) { V.send({ e: 'pass' }); sel.clear(); } });
  playB.addEventListener('pointerdown', () => { if (canPlay()) { V.send({ e: 'play', cards: [...sel] }); sel.clear(); SFX.tap(); } });
  V.on = m => {
    if (m.e === 'hand') { hand = m.hand; sel = new Set([...sel].filter(c => hand.includes(c))); if (st) render(); return; }
    if (m.e !== 'st') return;
    const prev = st;
    st = m;
    if (m.intro) T.say(`<div class="big">🃏</div><b>第 ${m.round} / ${m.rounds} 局</b><small>底 $${B2_MONEY.BASE} + 每張 $${B2_MONEY.PER}(剩 10 張以上 ×2、全關 ×3)</small><small>${pinfo(m.turn).emoji} ${m.turn === me ? '你' : esc(pinfo(m.turn).name)} 拿到 ♣3,先出!</small>`, 2400);
    if (m.last && (!prev || JSON.stringify(prev.last) !== JSON.stringify(m.last))) {
      if (m.last.type === 'pass') beep(330, 0.08, 'triangle', 0.06);
      else { beep(520, 0.07, 'triangle', 0.08); if (m.last.name === '鐵支' || m.last.name === '同花順') { T.say(`<b class="boom">${m.last.name}!!</b>`, 1400); buzz([60, 40, 60]); } }
    }
    if (myTurn() && (!prev || prev.turn !== me)) buzzTurn();
    else if (!st.done && !st.rend && !myTurn() && prev && prev.turn !== m.turn && m.order.includes(me)) buzzOther();
    renderTable(); render();
    clearInterval(timerT);
    if (m.rend) { // 一局結束:誰付了多少錢
      const w = m.winner, rows = m.order.filter(x => x !== w).map(x => { const p = m.pay[x]; return `<span>${pinfo(x).emoji} ${x === me ? '你' : esc(pinfo(x).name)} <i>剩 ${m.counts[x]} 張${p.mult > 1 ? ' ×' + p.mult + (m.counts[x] === m.init[x] ? '(全關!)' : '') : ''}</i> <b class="neg">−$${p.paid}</b>${p.paid < p.due ? '<i>(破產)</i>' : ''}</span>`; }).join('');
      T.say(`<div class="big">${w === me ? '🏆' : '🃏'}</div><b>${w === me ? '你' : esc(pinfo(w).name)} 贏了這局 <span class="pos">+$${m.got}</span></b><div class="ffinal">${rows}</div><small>${m.lastRound ? '比賽結束!' : '下一局馬上開始…'}</small>`);
      if (w === me) SFX.win(); else SFX.bad();
      return;
    }
    if (m.done) {
      const rows = m.order.slice().sort((a, b) => m.money[b] - m.money[a]).map((s, k) => `<span>${['🥇', '🥈', '🥉', '🎀'][k]} ${pinfo(s).emoji} ${s === me ? '你' : esc(pinfo(s).name)} <i>${m.money[s] >= B2_MONEY.START ? '+' : '−'}$${Math.abs(m.money[s] - B2_MONEY.START)}</i> <b>$${m.money[s]}</b></span>`).join('');
      T.say(`<div class="big">${m.winner === me ? '🏆' : '🃏'}</div><b>${m.winner === me ? '你' : esc(pinfo(m.winner).name)} 赢了全場!</b><div class="ffinal">${rows}</div>${m.broke.length ? '<small>有人破產了,提前結束</small>' : ''}`);
      if (m.winner === me) SFX.win(); else SFX.bad();
    }
  };
  new ResizeObserver(() => { if (st && T.hand.isConnected) render(); }).observe(T.hand);
}

/* =========================================================
   排七 7️⃣(2~4 人):52 張全部發完,從黑桃 7 開始,每種花色從 7 往兩邊接
   能接就一定要出;一張都接不上就要選一張「蓋牌」(蓋著不能出)。全部出完後,蓋牌的點數加起來(A=1…K=13),點數最少的人贏
   ========================================================= */
const SEV_START = 6; // 黑桃 7
const sevOk = (board, c) => { const b = board[cdSuit(c)], r = cdRank(c); return r === 7 ? !b : !!b && (r === b.lo - 1 || r === b.hi + 1); };
function sevChoose(hand, board, first, noise) { // 電腦:能出就挑「後面還有自己的牌可以接」的;不能出就蓋點數最小的
  if (first) return { e: 'play', c: SEV_START };
  const ok = hand.filter(c => sevOk(board, c));
  if (!ok.length) return { e: 'cover', c: hand.slice().sort((a, b) => cdRank(a) - cdRank(b))[0] };
  const score = c => { // 出了這張之後,同一個方向自己還有幾張可以接(越多越好)、會不會幫到別人
    const su = cdSuit(c), r = cdRank(c);
    const mine = hand.filter(x => cdSuit(x) === su).map(cdRank);
    const dir = r === 7 ? 0 : r < 7 ? -1 : 1;
    const follow = dir === 0 ? mine.filter(x => x !== 7).length : mine.filter(x => (dir < 0 ? x < r : x > r)).length;
    return follow * 3 + (r === 7 ? -2 : 0) + Math.abs(r - 7) * 0.3 + (Math.random() - 0.5) * noise * 10;
  };
  return { e: 'play', c: ok.sort((a, b) => score(b) - score(a))[0] };
}
function hSeven(H) {
  const P = shuffle(H.players.slice()), n = P.length, TURN_MS = 30000;
  const deck = shuffle([...Array(52).keys()]), hands = {}, covered = {};
  P.forEach(s => { hands[s] = []; covered[s] = []; });
  deck.forEach((c, i) => hands[P[i % n]].push(c));
  const board = [null, null, null, null];
  let turnI = P.findIndex(s => hands[s].includes(SEV_START)), first = true, over = false, tok = 0, last = null;
  const pts = s => covered[s].reduce((t, c) => t + cdRank(c), 0);
  const priv = s => H.to(s, { t: 'g', e: 'hand', hand: hands[s], covered: covered[s] });
  const pub = extra => H.bc({ t: 'g', e: 'st', order: P, counts: Object.fromEntries(P.map(s => [s, hands[s].length])), cov: Object.fromEntries(P.map(s => [s, covered[s].length])), board, turn: P[turnI], first, last, left: TURN_MS, ...(extra || {}) });
  function arm() {
    const my = ++tok, s = P[turnI];
    H.s.after(TURN_MS, () => { if (my === tok && !over) act(s, sevChoose(hands[s], board, first, 0), true); });
  }
  function act(s, m, auto) {
    const c = m.c;
    hands[s] = hands[s].filter(x => x !== c);
    if (m.e === 'play') {
      const su = cdSuit(c), r = cdRank(c);
      board[su] = board[su] ? { lo: Math.min(board[su].lo, r), hi: Math.max(board[su].hi, r) } : { lo: 7, hi: 7 };
      last = { s, type: 'play', c, auto: !!auto };
    } else { covered[s].push(c); last = { s, type: 'cover', auto: !!auto }; }
    first = false;
    priv(s);
    if (P.every(p => !hands[p].length)) return end();
    for (let k = 0; k < n; k++) { turnI = (turnI + 1) % n; if (hands[P[turnI]].length) break; }
    pub(); arm();
  }
  function end() {
    over = true; tok++;
    P.forEach(s => { H.scores[s] = Math.max(1, 100 - pts(s)); });
    pub({ done: 1, pts: Object.fromEntries(P.map(s => [s, pts(s)])), covered });
    H.bc({ t: 'score', scores: H.scores });
    H.s.after(4500, H.finish);
  }
  return {
    start() { P.forEach(priv); pub({ intro: 1 }); H.s.after(1800, () => { pub(); arm(); }); },
    input(slot, m) {
      if (over || slot !== P[turnI]) return;
      const c = +m.c;
      if (!hands[slot].includes(c)) return;
      if (m.e === 'play') { if ((first && c !== SEV_START) || !sevOk(board, c)) return; }
      else if (m.e === 'cover') { if (first || hands[slot].some(x => sevOk(board, x))) return; } // 能接就不能蓋
      else return;
      tok++; act(slot, { e: m.e, c });
    },
    presence() {
      if (over) return;
      if (P.filter(H.online).length < 2) { tok++; return end(); }
      if (!H.online(P[turnI])) { tok++; act(P[turnI], sevChoose(hands[P[turnI]], board, first, 0), true); }
    },
  };
}
function vSeven(V) {
  const me = V.me, T = cdTable(V);
  let st = null, hand = [], covered = [], sel = null;
  T.btns.innerHTML = `<span class="cdcov">🙈 蓋牌 <b>0</b> 張 · <b>0</b> 點</span><button class="btn orange sm cdcover">蓋這張</button><button class="btn green sm cdplay">出這張</button>`;
  const playB = $('.cdplay', T.btns), coverB = $('.cdcover', T.btns), covEl = $('.cdcov', T.btns);
  const myTurn = () => st && !st.done && st.turn === me;
  const can = c => (st.first ? c === SEV_START : sevOk(st.board, c));
  const sorted = () => hand.slice().sort((a, b) => cdSuit(a) * 20 + cdRank(a) - cdSuit(b) * 20 - cdRank(b));
  function render() {
    if (!st) return;
    const mustCover = myTurn() && !hand.some(can);
    T.drawHand(sorted(), new Set(sel != null ? [sel] : []), myTurn() ? c => (mustCover ? true : can(c)) : null, true);
    playB.disabled = !myTurn() || sel == null || !can(sel);
    coverB.disabled = !mustCover || sel == null;
    coverB.style.display = mustCover ? '' : 'none';
    playB.style.display = mustCover ? 'none' : '';
    $$('b', covEl)[0].textContent = covered.length;
    $$('b', covEl)[1].textContent = covered.reduce((t, c) => t + cdRank(c), 0);
    covEl.classList.toggle('has', covered.length > 0);
    T.info.innerHTML = st.done ? '' : myTurn() ? `<b class="cdyou">輪到你!</b>${st.first ? '先出 ♠7' : mustCover ? '<i>一張都接不上,選一張蓋起來(點數越小越好)</i>' : '選一張亮起來的牌出'}` : `等 ${esc(pinfo(st.turn).name)} 出牌…`;
    V.root.classList.toggle('myturn', myTurn());
  }
  function renderBoard() {
    T.seats(st.order, me, st.counts, st.done ? null : st.turn, s => (st.cov[s] ? `<span class="svcov${st.last && st.last.s === s && st.last.type === 'cover' ? ' new' : ''}">🙈 蓋了 ${st.cov[s]} 張</span>` : ''));
    const oldBd = $('.svboard', T.mid), oldSl = oldBd ? oldBd.scrollLeft : null;
    T.mid.innerHTML = `<div class="svboard"><div class="svin">${[0, 1, 2, 3].map(su => {
      const b = st.board[su];
      return `<div class="svrow">${Array.from({ length: 13 }, (_, i) => { const r = i + 1, c = su * 13 + i, on = b && r >= b.lo && r <= b.hi, isNew = st.last && st.last.type === 'play' && st.last.c === c;
        return `<span class="svslot${r === 7 ? ' seven' : ''}${isNew ? ' new' : ''}">${on ? cdMini(c) : `<i class="${su === 1 || su === 2 ? 'red' : ''}">${r === 7 ? HEART_SUIT[su] : ''}</i>`}</span>`; }).join('')}</div>`;
    }).join('')}</div></div>${st.last ? `<div class="cdwho${st.last.type === 'cover' ? ' cov' : ''}">${pinfo(st.last.s).emoji} ${st.last.s === me ? '你' : esc(pinfo(st.last.s).name)} ${st.last.type === 'play' ? `出了 <b>${cdLabel(st.last.c)}</b>` : '<b>蓋了一張牌</b> 🙈'}</div>` : ''}`;
    // 牌放大後排不下 13 欄,可以左右滑:一開始對準中間的 7,有人出牌就捲到那張牌
    const bd = $('.svboard', T.mid), sv = $$('.svslot', bd)[6], nw = $('.svslot.new', bd);
    bd.scrollLeft = oldSl ? oldSl : sv.offsetLeft - (bd.clientWidth - sv.offsetWidth) / 2;
    if (nw) { const l = nw.offsetLeft, w = nw.offsetWidth; if (l < bd.scrollLeft + 6 || l + w > bd.scrollLeft + bd.clientWidth - 6) bd.scrollLeft = l - (bd.clientWidth - w) / 2; }
  }
  T.hand.addEventListener('pointerdown', e => {
    const k = e.target.closest('.ck');
    if (!k) return;
    const c = +k.dataset.c;
    sel = sel === c ? null : c;
    SFX.tap(); render();
  });
  playB.addEventListener('pointerdown', () => { if (myTurn() && sel != null && can(sel)) { V.send({ e: 'play', c: sel }); sel = null; } });
  coverB.addEventListener('pointerdown', () => { if (myTurn() && sel != null) { V.send({ e: 'cover', c: sel }); sel = null; } });
  V.on = m => {
    if (m.e === 'hand') { hand = m.hand; covered = m.covered; if (sel != null && !hand.includes(sel)) sel = null; render(); return; }
    if (m.e !== 'st') return;
    const prev = st;
    st = m;
    if (m.intro) T.say(`<div class="big">7️⃣</div><b>排七</b><small>${pinfo(m.turn).emoji} ${m.turn === me ? '你' : esc(pinfo(m.turn).name)} 拿到 ♠7,先出!</small>`, 2200);
    if (m.last && (!prev || JSON.stringify(prev.last) !== JSON.stringify(m.last))) { if (m.last.type === 'cover') beep(220, 0.1, 'sine', 0.06); else beep(520, 0.07, 'triangle', 0.08); }
    if (myTurn() && (!prev || prev.turn !== me)) buzzTurn();
    else if (!st.done && !st.rend && !myTurn() && prev && prev.turn !== m.turn && m.order.includes(me)) buzzOther();
    if (myTurn()) { // 只有一張可以出的時候,幫忙先選好
      const ok = hand.filter(c => (m.first ? c === SEV_START : sevOk(m.board, c)));
      if (ok.length === 1) sel = ok[0];
    }
    renderBoard(); render();
    if (m.done) {
      const rk = m.order.slice().sort((a, b) => m.pts[a] - m.pts[b]);
      const rows = rk.map((s, k) => `<div class="svres${s === me ? ' me' : ''}${k === 0 ? ' win' : ''}">
        <div class="svr1"><em>${['🥇', '🥈', '🥉', '🎀'][k]}</em><span class="svn">${pinfo(s).emoji} ${s === me ? '你' : esc(pinfo(s).name)}</span><b class="svp">${m.pts[s]}<small>點</small></b></div>
        <div class="svr2">${m.covered[s].length ? `<small>蓋了 ${m.covered[s].length} 張:</small>${m.covered[s].slice().sort((a, b) => cdRank(a) - cdRank(b)).map(cdMini).join('')}` : '<small>一張都沒蓋 👏</small>'}</div></div>`).join('');
      const w = rk[0];
      T.say(`<div class="big">${w === me ? '🏆' : '7️⃣'}</div><b class="svtitle">${w === me ? '你贏了!' : `${esc(pinfo(w).name)} 贏了!`}</b><small>蓋牌點數最少的人贏</small><div class="svresl">${rows}</div>`);
      if (w === me) SFX.win(); else SFX.bad();
    }
  };
  new ResizeObserver(() => { if (st && T.hand.isConnected) render(); }).observe(T.hand);
}


/* =========================================================
   專注力方格 🔢(舒爾特方格 Schulte Table):方格裡有 1~N×N 打亂的數字,依序從 1 點到最後一個,越快越好
   大家拿到同一張方格比速度(2~4 人)。3 局越來越大:4×4、5×5、6×6;點錯一次罰 0.5 秒
   第 1 名 5 分、第 2 名 3 分、第 3 名 2 分、第 4 名 1 分
   ========================================================= */
const SCH = { SIZES: [5, 5, 5], PICK: [3, 4, 5, 6, 7], PTS: [5, 3, 2, 1], PEN: 500, S: { 3: 7, 4: 14, 5: 24, 6: 38, 7: 55 } };
const schLimit = n => Math.round(40 + n * n * 2.4); // 每局的時間限制(秒):格子越多給越久
const schSizes = () => { const a = store.get('schSizes', null); return Array.isArray(a) && a.length === 3 && a.every(x => SCH.PICK.includes(x)) ? a : SCH.SIZES.slice(); };
/* 房主在介紹畫面選每一局的方格大小(可以三局一樣,也可以不一樣) */
function schOpts(d) {
  let sizes = schSizes();
  NET.opts = NET.opts || {};
  const save = () => { NET.opts.schulte = { sizes: sizes.slice() }; store.set('schSizes', sizes); };
  save();
  const box = el('div', 'schopt');
  const draw = () => {
    box.innerHTML = `<div class="schopt-t">🔢 方格大小(每局可以不一樣)</div>
      ${sizes.map((n, r) => `<div class="schrow"><b>第 ${r + 1} 局</b><div class="seg">${SCH.PICK.map(x => `<button data-r="${r}" data-n="${x}" class="${x === n ? 'on' : ''}">${x}×${x}</button>`).join('')}</div></div>`).join('')}
      <div class="schpre"><button data-p="same">三局一樣</button><button data-p="up">越來越大</button><button data-p="down">越來越小</button></div>
      <small>${sizes.every(x => x === sizes[0]) ? `三局都是 ${sizes[0]}×${sizes[0]}(${sizes[0] * sizes[0]} 個數字)` : `${sizes.map(x => x + '×' + x).join(' → ')}`}</small>`;
  };
  draw();
  box.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.p) { // 以第 1 局的大小為基準:一樣 / 每局 +1(最多 7)/ 每局 -1(最少 3)
      const s0 = sizes[0], up = Math.min(5, s0), down = Math.max(5, s0);
      sizes = b.dataset.p === 'same' ? [s0, s0, s0] : b.dataset.p === 'up' ? [up, up + 1, up + 2] : [down, down - 1, down - 2];
    } else sizes[+b.dataset.r] = +b.dataset.n;
    save(); draw(); SFX.tap();
  });
  $('.players', d).before(box);
}
const schRank = (ms, size) => { // 等級:S 是專注力很強(5×5 約 24 秒內),依方格大小換算
  const base = SCH.S[size] * 1000;
  return ms <= base ? ['S', '太神啦!'] : ms <= base * 1.4 ? ['A', '很棒!'] : ms <= base * 2 ? ['B', '不錯喔'] : ['C', '繼續加油'];
};
const schTime = ms => { const s = Math.floor(ms / 1000), c = Math.floor(ms % 1000 / 10); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}.${String(c).padStart(2, '0')}`; };

function hSchulte(H) {
  const sizes = (H.opts && H.opts.sizes) || SCH.SIZES, R = sizes.length;
  let round = 0, phase = 'idle', size = 4, N = 16, tok = 0, t0 = 0;
  const tot = {}, ps = {}, sumMs = {};
  H.players.forEach(s => { tot[s] = 0; sumMs[s] = 0; });
  function startRound() {
    round++;
    size = sizes[round - 1]; N = size * size;
    const grid = shuffle(Array.from({ length: N }, (_, i) => i + 1));
    H.players.forEach(s => { ps[s] = { k: 0, miss: 0, done: 0, ms: 0 }; });
    phase = 'cd';
    H.bc({ t: 'g', e: 'prep', rd: round, R, n: size });
    H.countdown(() => {
      phase = 'play';
      t0 = Date.now();
      H.bc({ t: 'g', e: 'round', rd: round, R, n: size, grid, T: schLimit(size), order: H.players });
      const my = ++tok;
      H.s.after(schLimit(size) * 1000, () => { if (my === tok && phase === 'play') endRound(); });
    });
  }
  const finishers = () => H.players.filter(s => ps[s].done).sort((a, b) => ps[a].ms - ps[b].ms);
  function endRound() {
    phase = 'rend'; tok++;
    const fin = finishers(), pts = {};
    fin.forEach((s, k) => { pts[s] = SCH.PTS[k] || 1; tot[s] += pts[s]; });
    H.players.forEach(s => { sumMs[s] += ps[s].done ? ps[s].ms : schLimit(size) * 1000; }); // 沒點完的算時間用完
    H.players.forEach(s => { H.scores[s] = tot[s]; });
    H.bc({ t: 'score', scores: H.scores });
    H.bc({ t: 'g', e: 'rend', rd: round, n: size, fin, pts, tot, ms: Object.fromEntries(fin.map(s => [s, ps[s].ms])), miss: Object.fromEntries(H.players.map(s => [s, ps[s].miss])), found: Object.fromEntries(H.players.map(s => [s, ps[s].k])), N, sumMs: { ...sumMs }, last: round >= R });
    H.s.after(4800, () => (round >= R ? H.finish() : startRound()));
  }
  const allDone = () => H.active().every(s => ps[s] && ps[s].done);
  return {
    start() { startRound(); },
    input(slot, m) {
      const p = ps[slot];
      if (phase !== 'play' || !p || p.done || m.e !== 'p') return;
      if (+m.k !== p.k + 1) return; // 一定要依序,一次一個
      p.k++;
      p.miss = Math.max(0, Math.min(99, +m.miss || 0));
      if (p.k >= N) { p.done = Date.now(); p.ms = Math.max(1000, p.done - t0) + p.miss * SCH.PEN; }
      H.bc({ t: 'g', e: 'p', s: slot, k: p.k, done: p.done ? finishers().indexOf(slot) + 1 : 0, ms: p.ms, miss: p.miss });
      if (allDone()) H.s.after(900, () => { if (phase === 'play') endRound(); });
    },
    presence() { if (phase === 'play' && allDone()) endRound(); },
  };
}

function vSchulte(V) {
  const me = V.me;
  let size = 4, N = 16, grid = [], next = 1, miss = 0, live = false, t0 = 0, endAt = 0, timerT = null, others = {}, order = [], myMs = 0, tiles = [];
  V.stage('<div class="schseats"></div>');
  V.pad.innerHTML = `
    <div class="schwrap">
      <div class="schhead"><span class="schtarget">目前目標 <b>1</b></span><span class="schtime">00:00.00</span></div>
      <div class="schboard"><div class="schgrid"></div><div class="cover"></div></div>
      <div class="schfoot"><span class="schmiss">點錯 <b>0</b> 次(每次 +0.5 秒)</span></div>
    </div>`;
  const wrap = $('.schwrap', V.pad), board = $('.schboard', V.pad), gridEl = $('.schgrid', V.pad), cover = $('.cover', board);
  const targetEl = $('.schtarget b', V.pad), timeEl = $('.schtime', V.pad), missEl = $('.schmiss b', V.pad), seatsEl = $('.schseats', V.root);
  const fit = () => {
    if (!board.isConnected) { ro.disconnect(); return; }
    const avail = wrap.clientHeight - $('.schhead', wrap).offsetHeight - $('.schfoot', wrap).offsetHeight - 14;
    board.style.width = board.style.height = Math.max(180, Math.floor(Math.min(wrap.clientWidth, avail))) + 'px';
  };
  const ro = new ResizeObserver(fit);
  ro.observe(V.pad);
  const who = s => (s === me ? '你' : esc(pinfo(s).name));
  const total = () => N;

  function renderSeats() {
    seatsEl.innerHTML = order.map(s => {
      const p = pinfo(s), o = others[s] || { k: 0 };
      const tag = o.done ? `<em class="fwin">${['🥇', '🥈', '🥉', '🎀'][o.done - 1]}</em>` : '';
      return `<div class="fseat${s === me ? ' me' : ''}${p.online ? '' : ' off'}" data-s="${s}" style="--pc:${p.color}">
        <span class="fnm">${p.emoji}<b>${who(s)}</b></span>${tag}
        <span class="fpg"><i style="width:${Math.round((o.k || 0) / total() * 100)}%"></i></span><small>${o.done ? schTime(o.ms) : (o.k || 0) + ' / ' + total()}</small></div>`;
    }).join('');
  }
  function build() {
    gridEl.style.gridTemplateColumns = `repeat(${size}, 1fr)`;
    gridEl.innerHTML = grid.map(n => `<button class="sch" data-n="${n}" style="font-size:${{ 3: 2.7, 4: 2.1, 5: 1.7, 6: 1.35, 7: 1.1 }[size]}rem"><span>${n}</span></button>`).join('');
    tiles = $$('.sch', gridEl);
  }
  function upd() {
    targetEl.textContent = next > N ? '完成!' : next;
    missEl.textContent = miss;
    $('.schmiss', V.pad).classList.toggle('bad', miss > 0);
  }
  function tap(btn) {
    if (!live || btn.classList.contains('found')) return;
    const n = +btn.dataset.n;
    if (n === next) {
      btn.classList.add('found');
      beep(380 + (next / N) * 520, 0.05, 'triangle', 0.1);
      next++;
      V.send({ e: 'p', k: next - 1, miss });
      others[me] = { ...(others[me] || {}), k: next - 1 };
      upd(); renderSeats();
      if (next > N) { live = false; clearInterval(timerT); SFX.good(); buzz([30, 30, 60]); }
    } else {
      miss++;
      btn.classList.remove('wrong'); void btn.offsetWidth; btn.classList.add('wrong');
      beep(150, 0.12, 'square', 0.1); buzz(35);
      upd();
    }
  }
  gridEl.addEventListener('pointerdown', e => { const b = e.target.closest('.sch'); if (b) { e.preventDefault(); tap(b); } });

  V.countdown = k => { // 倒數顯示在方格上,先把數字蓋住(不能偷看)
    cover.innerHTML = cdHTML(k);
    cover.classList.add('on');
    if (k > 0) SFX.tick(); else SFX.go();
  };
  V.on = m => {
    if (m.e === 'prep') {
      size = m.n; N = size * size; live = false; next = 1; miss = 0; grid = []; gridEl.innerHTML = ''; clearInterval(timerT);
      cover.innerHTML = `<div class="big">🔢</div><div>第 ${m.rd} / ${m.R} 局 · ${size}×${size}</div><div class="small">依序點 1 到 ${N},越快越好!點錯 +0.5 秒</div>`;
      cover.classList.add('on');
      timeEl.textContent = '00:00.00'; upd();
    } else if (m.e === 'round') {
      size = m.n; N = size * size; grid = m.grid; order = m.order; next = 1; miss = 0; others = {};
      order.forEach(s => { others[s] = { k: 0 }; });
      live = order.includes(me);
      build(); fit(); upd(); renderSeats();
      cover.classList.remove('on');
      t0 = performance.now(); endAt = t0 + m.T * 1000;
      clearInterval(timerT);
      timerT = setInterval(() => { if (!board.isConnected) return clearInterval(timerT); if (live) timeEl.textContent = schTime(performance.now() - t0 + miss * SCH.PEN); }, 50);
      if (!live) toast('觀戰中');
    } else if (m.e === 'p') {
      const o = others[m.s] || (others[m.s] = {});
      if (m.s !== me) o.k = m.k;
      o.done = m.done; o.ms = m.ms;
      if (m.s === me && m.done) {
        myMs = m.ms; live = false; clearInterval(timerT); timeEl.textContent = schTime(m.ms);
        const [rk, msg] = schRank(m.ms, size), nbS = recBest('schulte', m.ms, false, size);
        cover.innerHTML = `<div class="big">${['🥇', '🥈', '🥉', '🎀'][m.done - 1]}</div><div>完成!第 ${m.done} 名${nbS ? ' · 🏆 新紀錄!' : ''}</div><div class="schrank" data-r="${rk}">等級 <b>${rk}</b> ${msg}</div><div class="small">${schTime(m.ms)}${m.miss ? `(含點錯罰時 ${(m.miss * SCH.PEN / 1000).toFixed(1)} 秒)` : ''}</div>`;
        setTimeout(() => cover.classList.add('on'), 700);
        if (m.done === 1) SFX.win();
      } else if (m.s !== me && m.done) beep(990, 0.1, 'sine', 0.1);
      renderSeats();
    } else if (m.e === 'rend') {
      live = false; clearInterval(timerT);
      const rows = Object.keys(m.tot).map(Number).sort((a, b) => m.tot[b] - m.tot[a]).map(s => {
        const k = m.fin.indexOf(s);
        return `<span>${k >= 0 ? ['🥇', '🥈', '🥉', '🎀'][k] : '💤'} ${pinfo(s).emoji} ${s === me ? '你' : esc(pinfo(s).name)} <small>${k >= 0 ? schTime(m.ms[s]) : `找到 ${m.found[s]}/${m.N}`}</small> <b>${k >= 0 ? `+${m.pts[s]}` : '+0'}</b><i>共 ${m.tot[s]} 分</i></span>`;
      }).join('');
      cover.innerHTML = `<div class="small">第 ${m.rd} 局結果</div><div class="ffinal">${rows}</div><div class="small">${m.last ? `比賽結束!總時間:${Object.keys(m.sumMs).map(Number).sort((a, b) => m.sumMs[a] - m.sumMs[b]).map(s => `${s === me ? '你' : esc(pinfo(s).name)} ${schTime(m.sumMs[s])}`).join(' · ')}` : '下一局馬上開始…'}</div>`;
      cover.classList.add('on');
    }
  };
}

/* =========================================================
   高樓疊疊樂 🏗️(大家同時開始,各自在手機上蓋大樓,比誰蓋得最高)
   吊車左右擺動,點一下放下一層樓;對得越準越好,歪太多會掉下去扣一顆愛心
   每支手機自己算物理(網路慢也公平),只把「蓋到幾層、剩幾顆愛心」傳給房主
   座標:寬 360;地面 y = 0,往上是負的;第 k 層(0 是一樓大廳)佔 y = -(k+1)*BH ~ -k*BH
   ========================================================= */
const TOWER = { PTS: 10, T: 100, LIVES: 3, W: 360, BW: 104, BH: 60, PERF: 6, OK: 0.62, R: 330, AMP: 118, HOOK: 132 };
const TOWER_COLORS = ['#ea5a5e', '#eceff2', '#2f7fc4', '#fbd257', '#9a68b8', '#f58c33', '#6fbfec', '#f8a6c4']; // 甜點店、花店、水族館、貓咪咖啡、音樂教室、書店、遊戲間、臥室
/* AI 繪圖,用 tools/tower_stitch.py 去背裁切:tower_floors 4 x 3 格,每格 384 x 192 像素 = 128 x 64 單位:0~7 樓層、8 一樓大廳、9 和 10 雲
   tower_hook 吊架(84 x 75.7 單位);tower_bg 1000 x 3356:高空(星空、晚霞)往下接到街景,第 3159 列是大樓站的人行道 */
const TOWER_IMG = loadImg('assets/tower_floors.webp'), TOWER_HOOK = loadImg('assets/tower_hook.webp'), TOWER_BG = loadImg('assets/tower_bg.webp');
const TOWER_SKY = { w: 460, k: 0.46, base: 3159 }; // 背景寬 460 單位(每像素 0.46 單位)
const towerMult = combo => Math.min(5, 1 + combo); // 連續完美的加乘:第 1 次 ×2、第 2 次 ×3…最多 ×5
const towerPeriod = fl => Math.max(1.15, 2.5 - fl * 0.045); // 吊車擺一趟(來回)的秒數,越高越快
function towerRng(a) { // 有種子的亂數:大家拿到一樣的樓層顏色順序
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hTower(H) {
  let phase = 'idle';
  const ps = {};
  H.players.forEach(s => { ps[s] = { fl: 0, pts: 0, lv: TOWER.LIVES, out: false }; });
  const allOut = () => H.active().every(s => ps[s].out);
  function end(reason) {
    if (phase === 'end') return;
    phase = 'end';
    H.players.forEach(s => { H.scores[s] = ps[s].pts; });
    H.bc({ t: 'score', scores: H.scores });
    H.bc({ t: 'g', e: 'over', reason, fl: Object.fromEntries(H.players.map(s => [s, ps[s].fl])), pts: Object.fromEntries(H.players.map(s => [s, ps[s].pts])) });
    H.s.after(4200, H.finish);
  }
  return {
    start() {
      H.bc({ t: 'g', e: 'prep', order: H.players });
      H.s.after(2600, () => H.countdown(() => {
        phase = 'play';
        H.bc({ t: 'g', e: 'go', seed: rand(1, 1e9), T: TOWER.T, order: H.players });
        H.s.after(TOWER.T * 1000 + 400, () => end('time'));
      }));
    },
    input(slot, m) {
      const p = ps[slot];
      if (phase !== 'play' || !p || p.out || m.e !== 'p') return;
      const fl = Math.max(0, Math.min(999, Math.floor(+m.fl) || 0));
      if (fl > p.fl + 1) return; // 一次最多多一層
      const pts = Math.floor(+m.pts) || 0; // 分數:每層最多 10 x 5 分
      if (pts >= p.pts && pts <= p.pts + TOWER.PTS * 5 * (fl - p.fl)) p.pts = pts;
      p.fl = Math.max(p.fl, fl);
      p.lv = Math.max(0, Math.min(TOWER.LIVES, Math.floor(+m.lv) || 0));
      p.out = p.lv <= 0;
      H.scores[slot] = p.pts;
      H.bc({ t: 'score', scores: H.scores });
      H.bc({ t: 'g', e: 'p', s: slot, fl: p.fl, pts: p.pts, lv: p.lv, out: p.out });
      if (allOut()) H.s.after(1500, () => end('all'));
    },
    presence() { if (phase === 'play' && allOut()) end('all'); },
  };
}

/* 無限高樓(闖關模式):一個人一直疊,沒有時間限制,3 顆愛心用完就結束;最高紀錄跟多人的高樓疊疊樂共用 */
function towerEndless() {
  resetView();
  app.innerHTML = '';
  const root = el('div', 'play play-tower');
  setTimeout(() => { root.style.animation = 'none'; root.style.opacity = 1; }, 450);
  root.innerHTML = `
    <div class="topbar"><button class="exit twback" aria-label="回首頁">✕</button><div class="chips"><div class="chip me"><span class="cn">🏆 最高</span><b class="twbest"></b></div></div></div>
    <div class="stage"><div class="sin"></div></div>
    <div class="pad"></div>`;
  app.appendChild(root);
  const best = () => recGet('tower') || 0;
  const showBest = () => { $('.twbest', root).textContent = best() + ' 層'; };
  showBest();
  $('.twback', root).addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); home(); });
  const V = { root, pad: $('.pad', root), me: 0, send() {}, on: () => {} };
  V.endless = (fl, pts) => {
    const nb = recBest('tower', fl, true), nbP = recBest('towerPts', pts, true);
    showBest();
    if (nb || nbP) { SFX.win(); confetti(); }
    const ov = $('.tov', root);
    ov.innerHTML = `<div class="big">${nb || nbP ? '🏆' : '🏚️'}</div><div>愛心用完了!</div>
      <div class="small"><b>${pts}</b> 分${nbP ? '(新紀錄!)' : ` · 最高 ${recGet('towerPts') || 0} 分`}<br>蓋了 <b>${fl}</b> 層${nb ? '(新紀錄!)' : ` · 最高 ${best()} 層`}</div>
      <div class="twbtns"><button class="btn big green twagain"><span class="bi">🔁</span><span class="bt">再蓋一次</span></button></div>`;
    ov.classList.add('on');
    $('.twagain', ov).addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); start(); });
  };
  vTower(V);
  function start() {
    $('.tov', root).classList.remove('on');
    V.on({ e: 'go', seed: rand(1, 1e9), T: 0, order: [0] });
  }
  V.on({ e: 'prep', order: [0] });
  setTimeout(() => { if (root.isConnected) start(); }, 2400);
}

function vTower(V) {
  const { W, BW, BH, R } = TOWER, me = V.me;
  const C = canvasStage(V, 9 / 16, true), ctx = C.ctx;
  V.pad.innerHTML = '';
  const ink = '#1f2a44';
  let live = false, out = false, order = [], endAt = 0, colors = [];
  let blocks = [], hang = null, nextAt = 0, falls = [], parts = [], pops = [];
  let fl = 0, lives = TOWER.LIVES, combo = 0, ph = 0, swT = 0, kickA = 0, kickT = 9, shake = 0, flash = 0;
  let pts = 0, shownPts = 0, ptsPulse = 0, gold = 0, waves = [], bigs = []; // 分數、分數跳動、金色光暈、完美的光環、畫面中間的大字
  let WH = 640, camTop = -(640 - 90), camX = 0, lastSec = -1, now = 0;
  const who = s => (s === me ? '你' : esc(pinfo(s).name));

  const hash = i => { const v = Math.sin(i * 127.1 + 31.7) * 43758.5453; return v - Math.floor(v); };

  // 大樓往左右擺:越高擺越大(擺幅只跟樓層高度有關,蓋新的一層時不會跳一下)
  const swayAmp = k => Math.min(55, 30 * Math.pow(k / 40, 1.5)); // 無限模式會蓋很高,擺幅最多 55
  const sway = k => swayAmp(k) * Math.sin(swT * 1.6) + kickA * Math.sin(kickT * 9) * Math.exp(-kickT * 2.6) * (blocks.length > 1 ? k / (blocks.length - 1) : 0);
  const bx = k => blocks[k].x + sway(k);

  function reset() {
    blocks = [{ x: W / 2, c: -1 }];
    fl = 0; lives = TOWER.LIVES; combo = 0; ph = 0; swT = 0; kickA = 0; kickT = 9;
    pts = 0; shownPts = 0; ptsPulse = 0; gold = 0; waves = []; bigs = [];
    hang = null; nextAt = 0; falls = []; parts = []; pops = []; out = false;
    camX = 0;
  }
  reset();
  const spawn = () => { hang = { c: colors[blocks.length % colors.length], st: 'in', a: 0, x: 0, y: 0, vy: 0, rot: 0 }; };
  const pop = (text, x, y, col) => pops.push({ text, x, y, t: 0, col });
  function burst(x, y, n, col, spd) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = spd * (0.4 + Math.random() * 0.8);
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - spd * 0.3, t: 0, life: 0.5 + Math.random() * 0.4, col, r: 2 + Math.random() * 3 });
    }
  }
  function sparkle(x, y, n) { // 往上飄的金色星星
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4, v = 90 + Math.random() * 170;
      parts.push({ x: x + (Math.random() - 0.5) * BW, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: 0.8 + Math.random() * 0.6, col: Math.random() < 0.3 ? '#fff6c8' : '#ffd23f', r: 4 + Math.random() * 4, star: true, g: 60 });
    }
  }
  const report = () => V.send({ e: 'p', fl, pts, lv: lives });

  function drop() {
    if (!live || !hang || hang.st !== 'swing') return;
    hang.st = 'fall';
    hang.vy = 0;
    beep(520, 0.05, 'triangle', 0.08);
  }
  function land() {
    const n = blocks.length, topX = bx(n - 1), dx = hang.x - topX, ad = Math.abs(dx), topY = -n * BH;
    if (ad < BW * TOWER.OK) {
      const perfect = ad <= TOWER.PERF, X = perfect ? topX : hang.x;
      blocks.push({ x: 0, c: hang.c });
      blocks[n].x = X - swayAmp(n) * Math.sin(swT * 1.6);
      kickA = perfect ? 0 : Math.max(-14, Math.min(14, dx * 0.3)); kickT = 0;
      fl++;
      burst(X - BW / 2, topY, 5, '#ffffffcc', 70);
      burst(X + BW / 2, topY, 5, '#ffffffcc', 70);
      if (perfect) {
        combo++;
        const mu = towerMult(combo), gain = TOWER.PTS * mu;
        pts += gain; ptsPulse = 1;
        flash = 1;
        gold = Math.min(1, 0.4 + combo * 0.15);
        shake = Math.max(shake, 0.1 + Math.min(combo, 5) * 0.03);
        waves.push({ x: X, y: topY - BH / 2, t: 0, w: 1 + Math.min(combo, 5) * 0.25 }, { x: X, y: topY - BH / 2, t: -0.12, w: 0.7 });
        burst(X, topY - BH / 2, 16 + Math.min(combo, 5) * 5, '#ffd84a', 190 + Math.min(combo, 5) * 25);
        sparkle(X, topY - BH, 8 + Math.min(combo, 5) * 4);
        const base = 784 * Math.pow(2, Math.min(combo - 1, 8) / 12); // 連續完美越來越高音
        [1, 1.26, 1.5, 2].slice(0, combo >= 3 ? 4 : 3).forEach((f, i) => beep(base * f, 0.11, 'triangle', 0.1, i * 0.055));
        if (combo >= 3 && combo % 3 === 0 && lives < TOWER.LIVES) { lives++; pop('+❤️', X, topY - BH - 26, '#ff5d73'); }
        bigs.push({ text: mu > 1 ? `完美 ×${mu}` : '完美!', sub: '+' + gain, t: 0, mu });
        buzz(combo >= 3 ? [30, 40, 50] : 30);
      } else {
        if (combo >= 2) pop('連擊中斷', X, topY - BH - 22, '#c9d6ff');
        combo = 0;
        pts += TOWER.PTS; ptsPulse = 0.5;
        beep(170, 0.09, 'square', 0.09);
        pop(ad < BW * 0.25 ? '好! +10' : '+10', X, topY - BH, '#ffffff');
      }
      if (!perfect) buzz(15);
    } else { // 歪太多:翻下去
      combo = 0;
      lives--;
      const edge = ad < BW;
      falls.push({ x: hang.x, y: hang.y, vx: edge ? Math.sign(dx) * (90 + ad) : 0, vy: edge ? -60 : hang.vy, rot: hang.rot, vr: Math.sign(dx) * (edge ? 4.5 : 1.2), c: hang.c });
      shake = 0.4;
      SFX.bad(); buzz(120);
      pop('-❤️', hang.x, hang.y - 10, '#ff5d73');
      if (lives <= 0) {
        out = true; live = false;
        if (V.endless) setTimeout(() => V.endless(fl, pts), 900);
        else setTimeout(() => { if (out) C.overlay(`<div class="big">🏚️</div><div>愛心用完了!</div><div class="small">你蓋了 <b>${fl}</b> 層,等其他人蓋完…</div>`); }, 900);
      }
    }
    hang = null;
    nextAt = now + 0.35;
    report();
  }

  function update(dt) {
    swT += dt; kickT += dt;
    shake = Math.max(0, shake - dt); flash = Math.max(0, flash - dt * 3);
    const n = blocks.length;
    const camT = Math.min(-n * BH - WH * 0.56, -(WH - 90));
    camTop += (camT - camTop) * Math.min(1, dt * 4);
    camX += ((bx(n - 1) - W / 2) * 0.8 - camX) * Math.min(1, dt * 3);
    if (live && !hang && now >= nextAt) spawn();
    if (hang) {
      if (hang.st === 'in' || hang.st === 'swing') {
        ph += dt * Math.PI * 2 / towerPeriod(fl);
        const th = Math.asin(TOWER.AMP / R) * Math.sin(ph), px = W / 2 + camX, py = camTop + Math.min(TOWER.HOOK, WH * 0.56 - 60) - R; // 畫面很矮時吊高一點,才有落下的距離
        if (hang.st === 'in') { hang.a = Math.min(1, hang.a + dt * 3.5); if (hang.a >= 1) hang.st = 'swing'; }
        const lift = (1 - hang.a) * (1 - hang.a) * 220;
        hang.x = px + R * Math.sin(th);
        hang.y = py + R * Math.cos(th) - lift;
        hang.rot = th;
      } else {
        hang.vy += 1900 * dt;
        hang.y += hang.vy * dt;
        hang.rot *= Math.exp(-10 * dt);
        if (hang.y + BH / 2 >= -n * BH) { hang.y = -n * BH - BH / 2; land(); }
      }
    }
    falls.forEach(f => { f.vy += 1500 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.rot += f.vr * dt; });
    falls = falls.filter(f => f.y - camTop < WH + 200);
    parts.forEach(p => { p.t += dt; p.vy += (p.g || 300) * dt; p.x += p.vx * dt; p.y += p.vy * dt; });
    parts = parts.filter(p => p.t < p.life);
    pops.forEach(p => { p.t += dt; });
    pops = pops.filter(p => p.t < 1.1);
    waves.forEach(w => { w.t += dt; }); waves = waves.filter(w => w.t < 0.7);
    bigs.forEach(b => { b.t += dt; }); bigs = bigs.filter(b => b.t < 1.15).slice(-2);
    gold = Math.max(0, gold - dt * 1.1); ptsPulse = Math.max(0, ptsPulse - dt * 3);
    shownPts += (pts - shownPts) * Math.min(1, dt * 9); if (Math.abs(pts - shownPts) < 0.5) shownPts = pts;
    if (live && endAt) {
      const left = Math.ceil((endAt - performance.now()) / 1000);
      if (left !== lastSec) { lastSec = left; if (left <= 5 && left > 0) beep(880, 0.06, 'sine', 0.08); }
      if (left <= 0) { live = false; hang = null; C.overlay(`<div class="big">⏰</div><div>時間到!</div><div class="small"><b>${pts}</b> 分 · 蓋了 <b>${fl}</b> 層</div>`); }
    }
  }

  // ---------- 畫圖 ----------
  const mix = (a, b, t) => {
    const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
    const A = p(a), B = p(b);
    return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`;
  };
  const sprite = (i, x, y) => ctx.drawImage(TOWER_IMG, (i % 4) * 384, Math.floor(i / 4) * 192, 384, 192, x, y, 128, 64);
  function drawBlock(cx, cy, c, rot, glow) { // (cx, cy) 是中心
    ctx.save();
    ctx.translate(cx, cy);
    if (rot) ctx.rotate(rot);
    const x = -BW / 2, y = -BH / 2;
    if (imgOk(TOWER_IMG)) {
      sprite(c < 0 ? 8 : c, -64, y - 2);
      if (glow) { // 完美:金色外框 + 一層金光
        ctx.save();
        ctx.shadowColor = '#ffd23f'; ctx.shadowBlur = 24 * glow;
        ctx.strokeStyle = `rgba(255,214,64,${glow})`; ctx.lineWidth = 4;
        ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x - 3, y - 2, BW + 6, BH + 2, 6); else ctx.rect(x - 3, y - 2, BW + 6, BH + 2); ctx.stroke();
        ctx.restore();
        ctx.fillStyle = `rgba(255,236,150,${glow * 0.55})`; C.rr(x, y, BW, BH, 5);
      }
      ctx.restore();
      return;
    }
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = ink;
    if (c < 0) { // 一樓大廳:灰色石頭 + 門
      ctx.fillStyle = '#b7bfcc';
      C.rr(x - 8, y, BW + 16, BH, 4); ctx.stroke();
      ctx.fillStyle = '#d5dbe4'; ctx.fillRect(x - 6, y + 2, BW + 12, 7);
      ctx.fillStyle = '#5a6578'; C.rr(-13, y + 18, 26, BH - 18, 3);
      ctx.fillStyle = '#9fd2f5'; C.rr(-10, y + 21, 9, BH - 22, 2); C.rr(1, y + 21, 9, BH - 22, 2);
      [-40, 28].forEach(wx => { ctx.fillStyle = '#9fd2f5'; C.rr(wx, y + 16, 14, 16, 2); ctx.lineWidth = 1.5; ctx.stroke(); });
      ctx.restore();
      return;
    }
    ctx.fillStyle = TOWER_COLORS[c];
    C.rr(x, y, BW, BH, 5);
    ctx.fillStyle = 'rgba(0,0,0,.16)'; ctx.fillRect(x + BW - 13, y + 9, 11, BH - 11); // 右邊側面陰影
    ctx.fillStyle = 'rgba(255,255,255,.38)'; ctx.fillRect(x + 2, y + 2, BW - 4, 6); // 屋頂邊
    ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.fillRect(x + 2, y + 8, BW - 4, 2);
    ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, BW, BH, 5); else ctx.rect(x, y, BW, BH); ctx.stroke();
    ctx.lineWidth = 1.5;
    for (let r = 0; r < 2; r++) {
      for (let k = 0; k < 4; k++) {
        const wx = x + 9 + k * 23, wy = y + 14 + r * 17;
        ctx.fillStyle = '#d9f1ff'; ctx.fillRect(wx, wy, 16, 12);
        ctx.fillStyle = '#9fd2f5'; ctx.fillRect(wx, wy + 6, 16, 6);
        ctx.fillStyle = 'rgba(255,255,255,.85)';
        ctx.beginPath(); ctx.moveTo(wx + 2, wy + 9); ctx.lineTo(wx + 8, wy + 2); ctx.lineTo(wx + 11, wy + 2); ctx.lineTo(wx + 4, wy + 10); ctx.fill();
        ctx.strokeRect(wx, wy, 16, 12);
      }
    }
    if (glow) { ctx.fillStyle = `rgba(255,255,255,${glow * 0.75})`; C.rr(x, y, BW, BH, 5); }
    ctx.restore();
  }
  function drawCrane(h) { // 吊在空中的那一層:黃黑相間的吊架、鋼索、吊鉤,繩子一路往上
    ctx.save();
    ctx.translate(h.x, h.y);
    ctx.rotate(h.rot);
    const top = -BH / 2;
    if (imgOk(TOWER_HOOK)) {
      [['#3a3f4f', 3.4], ['#8f98ab', 1.4]].forEach(([c, w]) => { // 鋼索
        ctx.strokeStyle = c; ctx.lineWidth = w;
        ctx.beginPath(); ctx.moveTo(0, top - 71); ctx.lineTo(0, top - 71 - R - 300); ctx.stroke();
      });
      ctx.drawImage(TOWER_HOOK, -42, top - 74.7, 84, 75.7);
      ctx.restore();
      drawBlock(h.x, h.y, h.c, h.rot);
      return;
    }
    ctx.strokeStyle = '#3a3f4f'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, top - 30); ctx.lineTo(0, top - 30 - R - 300); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-BW * 0.34, top - 7); ctx.lineTo(0, top - 30); ctx.lineTo(BW * 0.34, top - 7); ctx.stroke();
    ctx.fillStyle = '#ffc53d'; ctx.strokeStyle = ink; ctx.lineWidth = 2;
    C.rr(-BW * 0.4, top - 9, BW * 0.8, 9, 2);
    ctx.save(); ctx.beginPath(); ctx.rect(-BW * 0.4, top - 9, BW * 0.8, 9); ctx.clip();
    ctx.fillStyle = '#26262e';
    for (let i = -6; i < 6; i++) { ctx.beginPath(); ctx.moveTo(i * 12, top); ctx.lineTo(i * 12 + 6, top); ctx.lineTo(i * 12 + 15, top - 9); ctx.lineTo(i * 12 + 9, top - 9); ctx.fill(); }
    ctx.restore();
    ctx.strokeRect(-BW * 0.4, top - 9, BW * 0.8, 9);
    ctx.fillStyle = '#ffc53d'; ctx.beginPath(); ctx.arc(0, top - 32, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
    drawBlock(h.x, h.y, h.c, h.rot);
  }

  function draw() {
    C.size(W);
    WH = C.cv.height / C.sc;
    // 背景是一整條長圖:剛開始跟著鏡頭一起往下(大樓站在人行道上),離開地面後慢慢捲到晚霞、星空,大約 30 層到頂
    const d = Math.max(0, -(WH - 90) - camTop), SK = TOWER_SKY, top = SK.base * SK.k - (WH - 90);
    const down = Math.min(top, d < 200 ? d : 200 + (d - 200) * 0.42), alt = Math.max(0, Math.min(1, down / top));
    const sh = shake > 0 ? (Math.random() - 0.5) * shake * 16 : 0;
    ctx.save();
    ctx.translate(sh, 0);
    if (imgOk(TOWER_BG)) {
      const near = 1 - 0.75 * Math.max(0, Math.min(1, (d - 150) / 400)), left = W / 2 - camX * near - SK.w / 2; // 越遠的東西左右移動越少
      const sy = Math.max(0, (top - down) / SK.k), sH = Math.min(TOWER_BG.naturalHeight - sy, WH / SK.k);
      for (let i = Math.floor((-10 - left) / SK.w); left + i * SK.w < W + 10; i++) { // 左右不夠寬時,用左右相反的圖接下去
        ctx.save();
        ctx.translate(left + (i + 0.5) * SK.w, 0);
        if (i & 1) ctx.scale(-1, 1);
        ctx.drawImage(TOWER_BG, 0, sy, 1000, sH, -SK.w / 2 - 0.3, 0, SK.w + 0.6, sH * SK.k);
        ctx.restore();
      }
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, WH);
      g.addColorStop(0, mix('#96d3f2', '#1f2450', alt)); g.addColorStop(1, mix('#f6f0dc', '#6d5a9b', alt));
      ctx.fillStyle = g; ctx.fillRect(-10, 0, W + 20, WH);
      ctx.fillStyle = '#97999c'; ctx.fillRect(-10, WH - 90 + d, W + 20, 400);
    }
    if (alt > 0.8) { // 很高的地方:一閃一閃的星星
      for (let i = 0; i < 26; i++) {
        ctx.fillStyle = `rgba(255,255,255,${(alt - 0.8) * 5 * (0.35 + 0.65 * Math.abs(Math.sin(swT * (0.8 + hash(i + 5)) + i)))})`;
        ctx.beginPath(); ctx.arc(hash(i) * W, hash(i + 99) * WH * 0.75, 0.7 + hash(i + 40) * 0.9, 0, Math.PI * 2); ctx.fill();
      }
    }
    // 雲:跟著鏡頭慢慢移動(視差),越高越淡
    const cp = 0.6, c0 = Math.floor((camTop * cp - 80) / 230), c1 = Math.min(0, Math.ceil((camTop * cp + WH + 80) / 230));
    if (imgOk(TOWER_IMG)) for (let i = c0; i <= c1; i++) {
      const cy = i * 230 - camTop * cp, cx = ((hash(i) * (W + 200) + swT * 8 * (0.5 + hash(i + 7))) % (W + 200)) - 100, s = 0.75 + hash(i + 3) * 0.5;
      ctx.globalAlpha = Math.max(0, 0.95 - alt * 0.95);
      ctx.drawImage(TOWER_IMG, i & 1 ? 384 : 768, 384, 384, 192, cx - 64 * s, cy - 40 * s, 128 * s, 64 * s);
    }
    ctx.globalAlpha = 1;
    ctx.translate(-camX, -camTop);
    // 大樓
    const vis0 = Math.max(0, Math.floor(-(camTop + WH) / BH) - 1), vis1 = Math.min(blocks.length - 1, Math.ceil(-camTop / BH) + 1);
    for (let k = vis0; k <= vis1; k++) drawBlock(bx(k), -k * BH - BH / 2, blocks[k].c, 0, k === blocks.length - 1 ? flash : 0);
    falls.forEach(f => drawBlock(f.x, f.y, f.c, f.rot));
    if (hang) {
      if (hang.st === 'fall') { // 掉落中:把鋼索留在原處
        drawBlock(hang.x, hang.y, hang.c, hang.rot);
      } else drawCrane(hang);
    }
    waves.forEach(w => { // 完美的光環:從那一層往外擴散的金色橢圓
      if (w.t < 0) return;
      const k = w.t / 0.7, r = (30 + k * 210) * w.w;
      ctx.globalAlpha = (1 - k) * 0.9;
      ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 7 * (1 - k) + 1;
      ctx.beginPath(); ctx.ellipse(w.x, w.y, r * 1.25, r * 0.5, 0, 0, Math.PI * 2); ctx.stroke();
    });
    ctx.globalAlpha = 1;
    parts.forEach(p => {
      ctx.globalAlpha = 1 - p.t / p.life; ctx.fillStyle = p.col;
      if (p.star) { // 四角星,一邊飄一邊轉
        const r = p.r * (1 - 0.4 * p.t / p.life), a = p.t * 6;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) { const rr = i % 2 ? r * 0.38 : r, aa = a + i * Math.PI / 4; ctx.lineTo(p.x + Math.cos(aa) * rr, p.y + Math.sin(aa) * rr); }
        ctx.closePath(); ctx.fill();
      } else { ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill(); }
    });
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    pops.forEach(p => {
      ctx.globalAlpha = Math.min(1, (1.1 - p.t) * 3);
      ctx.font = '900 24px Fredoka, "Chiron GoRound TC", sans-serif';
      ctx.lineWidth = 5; ctx.strokeStyle = ink; ctx.fillStyle = p.col;
      const y = p.y - p.t * 40;
      ctx.strokeText(p.text, p.x, y); ctx.fillText(p.text, p.x, y);
    });
    ctx.globalAlpha = 1;
    ctx.restore();
    if (gold > 0 && combo >= 2) { // 連續完美:畫面四周泛金光
      const vg = ctx.createRadialGradient(W / 2, WH / 2, Math.min(W, WH) * 0.35, W / 2, WH / 2, Math.max(W, WH) * 0.75);
      vg.addColorStop(0, 'rgba(255,210,63,0)'); vg.addColorStop(1, `rgba(255,190,40,${gold * 0.55})`);
      ctx.fillStyle = vg; ctx.fillRect(0, 0, W, WH);
    }
    bigs.forEach(b => { // 畫面中間的「完美 ×3」:彈出來、停一下、往上淡出
      const t = b.t, sc = t < 0.14 ? 0.3 + t / 0.14 * 1.1 : t < 0.3 ? 1.4 - (t - 0.14) / 0.16 * 0.4 : 1;
      ctx.save();
      ctx.globalAlpha = t > 0.8 ? Math.max(0, 1 - (t - 0.8) / 0.35) : 1;
      ctx.translate(W / 2, WH * 0.3 - Math.max(0, t - 0.6) * 50);
      ctx.scale(sc, sc);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      const cols = [null, ['#fff3a0', '#ffc400'], ['#ffe38a', '#ff9d1a'], ['#ffd0a0', '#ff6a3d'], ['#ffc2e0', '#ff3d8e'], ['#e6c8ff', '#9b5cff']][b.mu];
      const g = ctx.createLinearGradient(0, -24, 0, 22);
      g.addColorStop(0, cols[0]); g.addColorStop(1, cols[1]);
      ctx.font = `900 ${b.mu >= 4 ? 46 : 40}px Fredoka, "Chiron GoRound TC", sans-serif`;
      ctx.shadowColor = cols[1]; ctx.shadowBlur = 18;
      ctx.lineWidth = 9; ctx.strokeStyle = ink; ctx.strokeText(b.text, 0, 0);
      ctx.shadowBlur = 0;
      ctx.fillStyle = g; ctx.fillText(b.text, 0, 0);
      ctx.font = '900 24px Fredoka, sans-serif';
      ctx.lineWidth = 6; ctx.strokeText(b.sub, 0, 38); ctx.fillStyle = '#fff'; ctx.fillText(b.sub, 0, 38);
      ctx.restore();
    });
    ctx.textBaseline = 'alphabetic';
    // 上方的狀態:分數(跳動)、層數、加乘、時間、愛心
    const ps = 1 + ptsPulse * 0.28;
    ctx.save();
    ctx.translate(12, 36); ctx.scale(ps, ps);
    ctx.font = '900 28px Fredoka, "Chiron GoRound TC", sans-serif';
    ctx.lineWidth = 6; ctx.strokeStyle = ink; ctx.fillStyle = ptsPulse > 0.5 ? '#ffe066' : '#fff'; ctx.textAlign = 'left'; ctx.lineJoin = 'round';
    const ptxt = Math.round(shownPts) + ' 分';
    ctx.strokeText(ptxt, 0, 0); ctx.fillText(ptxt, 0, 0);
    ctx.restore();
    ctx.font = '900 16px Fredoka, "Chiron GoRound TC", sans-serif';
    ctx.lineWidth = 4; ctx.strokeStyle = ink; ctx.fillStyle = '#dfe9ff'; ctx.textAlign = 'left';
    ctx.strokeText(fl + ' 層', 13, 58); ctx.fillText(fl + ' 層', 13, 58);
    if (combo > 0) { // 下一層完美會拿到的加乘
      const nm = towerMult(combo + 1), bx0 = 13 + ctx.measureText(fl + ' 層').width + 8, pulse = 1 + 0.08 * Math.sin(now * 10);
      ctx.save();
      ctx.translate(bx0 + 34, 52); ctx.scale(pulse, pulse);
      ctx.fillStyle = combo >= 3 ? '#ff6a3d' : '#ffb400'; ctx.strokeStyle = ink; ctx.lineWidth = 2.5;
      ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(-34, -11, 68, 22, 11); else ctx.rect(-34, -11, 68, 22); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = '900 13px Fredoka, "Chiron GoRound TC", sans-serif';
      ctx.fillText(`下一層 ×${nm}`, 0, 5);
      ctx.restore();
    }
    ctx.font = '900 26px Fredoka, "Chiron GoRound TC", sans-serif';
    ctx.lineWidth = 6; ctx.strokeStyle = ink; ctx.fillStyle = '#fff';
    if (endAt) {
      const left = Math.max(0, Math.ceil((endAt - performance.now()) / 1000));
      ctx.textAlign = 'center'; ctx.font = '900 20px Fredoka, sans-serif';
      ctx.fillStyle = left <= 10 ? '#ff6b6b' : '#fff';
      const tt = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
      ctx.strokeText(tt, W / 2, 32); ctx.fillText(tt, W / 2, 32);
    }
    for (let i = 0; i < TOWER.LIVES; i++) { // 愛心用畫的(有些手機的 emoji 在畫布上會變黑白)
      const hx = W - 24 - (TOWER.LIVES - 1 - i) * 30, hy = 18;
      ctx.beginPath();
      ctx.moveTo(hx, hy + 18);
      ctx.bezierCurveTo(hx - 16, hy + 8, hx - 13, hy - 6, hx, hy + 2);
      ctx.bezierCurveTo(hx + 13, hy - 6, hx + 16, hy + 8, hx, hy + 18);
      ctx.fillStyle = i < lives ? '#ff4d6a' : 'rgba(30,40,70,.55)';
      ctx.lineWidth = 3; ctx.strokeStyle = ink;
      ctx.fill(); ctx.stroke();
      if (i < lives) { ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.arc(hx - 6, hy + 4, 2.5, 0, Math.PI * 2); ctx.fill(); }
    }
  }

  V.root.addEventListener('pointerdown', e => {
    if (e.target.closest('.exit')) return;
    e.preventDefault();
    drop();
  });
  keyCtl(C.cv, { ' ': [drop], Enter: [drop], ArrowDown: [drop] });

  let last = performance.now();
  const loop = () => {
    if (!C.alive()) return;
    const t = performance.now();
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t; now += dt;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  V.on = m => {
    if (m.e === 'prep') {
      order = m.order;
      C.overlay('<div class="big">🏗️</div><div><b>高樓疊疊樂</b></div><div class="small">吊車擺到大樓正上方時,點一下畫面放下去!<br>每層 10 分,「完美」有加乘:連續完美 ×2、×3…最多 ×5<br>連續 3 次完美回一顆 ❤️;歪太多會掉下去扣 ❤️</div>');
    } else if (m.e === 'go') {
      order = m.order;
      const r = towerRng(m.seed);
      colors = [];
      for (let i = 0; i < 600; i++) { let c; do c = Math.floor(r() * TOWER_COLORS.length); while (i && c === colors[i - 1]); colors.push(c); }
      reset();
      live = order.includes(me);
      endAt = m.T ? performance.now() + m.T * 1000 : 0; // 無限模式沒有時間限制
      nextAt = now + 0.2;
      if (!live) C.overlay('<div class="small">👀 觀戰中</div>', 1500);
    } else if (m.e === 'over') {
      live = false; hang = null;
      const P = m.pts || m.fl, rk = Object.keys(m.fl).map(Number).sort((a, b) => P[b] - P[a] || m.fl[b] - m.fl[a]);
      const nb = order.includes(me) && recBest('tower', m.fl[me], true), nbP = order.includes(me) && recBest('towerPts', P[me], true);
      C.overlay(`<div class="big">${m.reason === 'time' ? '⏰' : '🏁'}</div><div>${m.reason === 'time' ? '時間到!' : '大家都蓋完了!'}</div>
        <div class="ffinal">${rk.map((s, k) => `<span>${['🥇', '🥈', '🥉', '🎀'][k] || ''} ${pinfo(s).emoji} ${who(s)} <b>${P[s]} 分</b> · ${m.fl[s]} 層</span>`).join('')}</div>
        ${nbP || nb ? `<div class="small">🏆 你的新紀錄:${nbP ? P[me] + ' 分' : ''}${nbP && nb ? '、' : ''}${nb ? m.fl[me] + ' 層' : ''}</div>` : ''}`);
    }
  };
}

/* =========================================================
   2048 🔶(大家同時開始,各自在手機上滑動合併方塊,限時比誰分數高;時間 1 / 2 / 3 / 5 / 10 分鐘,房主選,預設 5 分鐘)
   每支手機自己玩自己的棋盤(網路慢也公平),新方塊用同一個種子產生;只把「分數、最大方塊、有沒有卡死」傳給房主
   方塊和棋盤是 Blender 算圖(assets/g2048_tiles.webp:4 x 4 格,第 i 格是 2^(i+1);assets/g2048_board.webp),數字由畫布畫上去
   棋盤座標:邊長 B,外框 PAD = .045B、格子間距 GAP = .03B(要和 tools/g2048_scene.py 對得上)
   ========================================================= */
const G2048 = { T: 300, PAD: 0.045, GAP: 0.03 }; // T:預設 5 分鐘;房主可以在介紹畫面改(1 / 2 / 3 / 5 / 10 分鐘)
const G2048_MINS = [1, 2, 3, 5, 10];
function g2048Min() { const m = +store.get('g2048Min', 5); return G2048_MINS.includes(m) ? m : 5; }
function g2048Opts(d) { // 房主在介紹畫面選比賽時間,記在這支手機裡(預設 5 分鐘)
  let min = g2048Min();
  NET.opts = NET.opts || {};
  const save = () => { NET.opts.g2048 = { min }; store.set('g2048Min', min); };
  save();
  const box = el('div', 'schopt');
  const draw = () => {
    box.innerHTML = `<div class="schopt-t">⏱ 比賽時間</div><div class="schrow"><div class="seg">${G2048_MINS.map(x => `<button data-m="${x}" class="${x === min ? 'on' : ''}">${x} 分鐘</button>`).join('')}</div></div>`;
  };
  draw();
  box.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    min = +b.dataset.m; save(); draw(); SFX.tap();
  });
  $('.players', d).before(box);
}
const g2048Dur = sec => (sec % 60 ? sec + ' 秒' : sec / 60 + ' 分鐘');
const G2048_TILES = loadImg('assets/g2048_tiles.webp'), G2048_BOARD = loadImg('assets/g2048_board.webp');

function hG2048(H) {
  const T = ((H.opts && H.opts.min) || 5) * 60; // 比賽秒數
  let phase = 'idle';
  const ps = {};
  H.players.forEach(s => { ps[s] = { sc: 0, mx: 0, out: false }; });
  const allOut = () => H.active().every(s => ps[s].out);
  function end(reason) {
    if (phase === 'end') return;
    phase = 'end';
    H.players.forEach(s => { H.scores[s] = ps[s].sc; });
    H.bc({ t: 'score', scores: H.scores });
    H.bc({ t: 'g', e: 'over', reason, sc: Object.fromEntries(H.players.map(s => [s, ps[s].sc])), mx: Object.fromEntries(H.players.map(s => [s, ps[s].mx])) });
    H.s.after(4200, H.finish);
  }
  return {
    start() {
      H.bc({ t: 'g', e: 'prep', order: H.players, T });
      H.s.after(2600, () => H.countdown(() => {
        phase = 'play';
        H.bc({ t: 'g', e: 'go', seed: rand(1, 1e9), T, order: H.players });
        H.s.after(T * 1000 + 400, () => end('time'));
      }));
    },
    input(slot, m) {
      const p = ps[slot];
      if (phase !== 'play' || !p || m.e !== 'p') return;
      const sc = Math.floor(+m.sc) || 0;
      if (sc < p.sc || sc > 3e6) return;
      p.sc = sc;
      p.mx = Math.max(p.mx, Math.min(1 << 17, Math.floor(+m.mx) || 0));
      p.out = p.out || !!m.out;
      H.scores[slot] = p.sc;
      H.bc({ t: 'score', scores: H.scores });
      H.bc({ t: 'g', e: 'p', s: slot, sc: p.sc, mx: p.mx, out: p.out });
      if (allOut()) H.s.after(1500, () => end('all'));
    },
    presence() { if (phase === 'play' && allOut()) end('all'); },
  };
}

function vG2048(V) {
  const W = 360, B = 340, me = V.me, N = 4;
  const C = canvasStage(V, 9 / 16, true), ctx = C.ctx;
  V.pad.innerHTML = '';
  const ink = '#5a3a1e', FONT = '"Fredoka", "Chiron GoRound TC", sans-serif';
  let live = false, out = false, order = [], endAt = 0, rng = null, total = G2048.T;
  let grid, tiles, ghosts, score, mx, moveT, now = 0, parts = [], pops = [], lastSec = -1, WH = 640, shake = 0;
  const others = {}; // 每個座位:{ sc, mx, out }
  const who = s => (s === me ? '你' : esc(pinfo(s).name));
  const cellPx = () => B * (1 - 2 * G2048.PAD - 3 * G2048.GAP) / 4;
  const cellXY = (r, c) => { // 格子中心(棋盤左上角為原點)
    const cp = cellPx();
    return [B * G2048.PAD + cp / 2 + c * (cp + B * G2048.GAP), B * G2048.PAD + cp / 2 + r * (cp + B * G2048.GAP)];
  };
  const TILE_GLOW = v => ['#fff', '#ffe9b0', '#ffc27a', '#ff9d6a', '#ff8686', '#ff7a9a', '#ffe36a', '#d6f26a', '#7ae0a0', '#6fdcea', '#8fb0ff', '#c29bff', '#ff8be0'][Math.min(12, Math.log2(v) - 1)];

  function reset() {
    grid = Array.from({ length: N }, () => Array(N).fill(null));
    tiles = []; ghosts = []; score = 0; mx = 0; moveT = -9; out = false; parts = []; pops = [];
  }
  reset();
  const emptyCells = () => { const e = []; for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (!grid[r][c]) e.push([r, c]); return e; };
  function spawn(at) {
    const e = emptyCells();
    if (!e.length || !rng) return;
    const [r, c] = e[Math.floor(rng() * e.length)], v = rng() < 0.1 ? 4 : 2;
    const t = { v, r, c, fr: r, fc: c, born: at, pop: -9 };
    grid[r][c] = t; tiles.push(t);
  }
  const canMove = () => {
    if (emptyCells().length) return true;
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const v = grid[r][c].v;
      if ((c + 1 < N && grid[r][c + 1].v === v) || (r + 1 < N && grid[r + 1][c].v === v)) return true;
    }
    return false;
  };

  let repT = 0;
  function report(force) {
    const send = () => { repT = 0; V.send({ e: 'p', sc: score, mx, out: out ? 1 : 0 }); };
    if (force) { clearTimeout(repT); return send(); }
    if (!repT) repT = setTimeout(send, 150);
  }

  function burst(x, y, n, col, spd) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = spd * (0.4 + Math.random() * 0.8);
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: 0.45 + Math.random() * 0.35, col, r: 2 + Math.random() * 3 });
    }
  }

  function move(d) { // 0 上 1 右 2 下 3 左
    if (!live || out) return;
    tiles.forEach(t => { t.fr = t.r; t.fc = t.c; });
    ghosts = [];
    let moved = false, gain = 0;
    const merges = [];
    for (let i = 0; i < N; i++) {
      const cells = [];
      for (let k = 0; k < N; k++) cells.push(d === 3 ? [i, k] : d === 1 ? [i, N - 1 - k] : d === 0 ? [k, i] : [N - 1 - k, i]);
      const nl = Array(N).fill(null), gh = []; // 每一格只推一步:前面是空的就走一格,前面是一樣的數字就合併,不然就留在原地
      cells.forEach(([r, c], k) => {
        const t = grid[r][c];
        if (!t) return;
        const p = k > 0 ? nl[k - 1] : null;
        let to = k;
        if (k > 0 && !p) to = k - 1;
        else if (k > 0 && !p.mg && p.v === t.v) { p.v *= 2; p.mg = true; gain += p.v; gh.push([t, p]); merges.push(p); return; }
        nl[to] = t;
        const [nr, nc] = cells[to];
        if (t.r !== nr || t.c !== nc) moved = true;
        t.r = nr; t.c = nc;
      });
      gh.forEach(([t, into]) => { t.r = into.r; t.c = into.c; t.ghost = true; ghosts.push(t); moved = true; });
    }
    if (!moved) { tiles.forEach(t => { t.mg = false; }); return; }
    tiles = tiles.filter(t => !t.ghost);
    grid = Array.from({ length: N }, () => Array(N).fill(null));
    tiles.forEach(t => { grid[t.r][t.c] = t; });
    moveT = now;
    merges.forEach(t => {
      t.pop = now + 0.1; t.mg = false;
      mx = Math.max(mx, t.v);
      if (t.v >= 128) { const [x, y] = cellXY(t.r, t.c); burst(x, y, Math.min(24, 6 + Math.log2(t.v)), TILE_GLOW(t.v), 150); }
    });
    if (gain) {
      score += gain;
      pops.push({ text: '+' + gain, t: 0 });
      const big = merges.reduce((m, t) => Math.max(m, t.v), 0);
      if (big >= 128) { [660, 880, 1100].forEach((f, i) => beep(f, 0.09, 'triangle', 0.09, i * 0.05)); buzz(25); }
      else beep(380 + Math.min(300, big * 3), 0.05, 'triangle', 0.07);
      if (big === 2048 && mx === 2048) pops.push({ text: '2048!', t: 0, big: true });
    } else beep(250, 0.03, 'sine', 0.04);
    spawn(now + 0.1);
    if (!canMove()) {
      out = true; live = false;
      shake = 0.3;
      setTimeout(() => { if (out) C.overlay(`<div class="big">😵</div><div>沒有可以動的格子了!</div><div class="small">你拿了 <b>${score}</b> 分,等其他人玩完…</div>`); }, 500);
      report(true);
    } else report(false);
  }

  function update(dt) {
    shake = Math.max(0, shake - dt);
    parts.forEach(p => { p.t += dt; p.vy += 260 * dt; p.x += p.vx * dt; p.y += p.vy * dt; });
    parts = parts.filter(p => p.t < p.life);
    pops.forEach(p => { p.t += dt; });
    pops = pops.filter(p => p.t < (p.big ? 1.6 : 0.9));
    if (now - moveT > 0.13) ghosts = [];
    if (live && endAt) {
      const left = Math.ceil((endAt - performance.now()) / 1000);
      if (left !== lastSec) { lastSec = left; if (left <= 5 && left > 0) beep(880, 0.06, 'sine', 0.08); }
      if (left <= 0) {
        live = false;
        report(true);
        C.overlay(`<div class="big">⏰</div><div>時間到!</div><div class="small">你拿了 <b>${score}</b> 分</div>`);
      }
    }
  }

  // ---------- 畫圖 ----------
  const ease = k => 1 - Math.pow(1 - Math.max(0, Math.min(1, k)), 3);
  const back = k => { k = Math.max(0, Math.min(1, k)); const c = 2.2; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
  function drawTile(v, cx, cy, sc) {
    if (sc <= 0.01) return;
    const idx = Math.min(12, Math.log2(v) - 1), cp = cellPx(), size = cp * 256 / 224 * sc;
    if (G2048_TILES.complete && G2048_TILES.naturalWidth) ctx.drawImage(G2048_TILES, (idx % 4) * 256, Math.floor(idx / 4) * 256, 256, 256, cx - size / 2, cy - size / 2, size, size);
    else { ctx.fillStyle = TILE_GLOW(v); C.rr(cx - cp * sc / 2, cy - cp * sc / 2, cp * sc, cp * sc, 10); }
    const s = String(v), fs = (s.length <= 2 ? 36 : s.length === 3 ? 30 : s.length === 4 ? 24 : 19) * sc;
    ctx.font = `900 ${fs}px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (v <= 4) { ctx.fillStyle = '#7a5a3a'; ctx.fillText(s, cx, cy + 2 * sc); }
    else {
      ctx.lineJoin = 'round'; ctx.lineWidth = 4 * sc; ctx.strokeStyle = 'rgba(70,35,10,.38)';
      ctx.strokeText(s, cx, cy + 2 * sc);
      ctx.fillStyle = '#fff'; ctx.fillText(s, cx, cy + 2 * sc);
    }
  }
  const txt = (s, x, y, size, col, align) => {
    ctx.font = `900 ${size}px ${FONT}`; ctx.textAlign = align || 'left'; ctx.textBaseline = 'alphabetic';
    ctx.lineJoin = 'round'; ctx.lineWidth = size * 0.22; ctx.strokeStyle = ink; ctx.fillStyle = col || '#fff';
    ctx.strokeText(s, x, y); ctx.fillText(s, x, y);
  };

  function draw() {
    C.size(W);
    WH = C.cv.height / C.sc;
    const g = ctx.createLinearGradient(0, 0, 0, WH);
    g.addColorStop(0, '#ffe3a8'); g.addColorStop(1, '#ffb878');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, WH);
    ctx.fillStyle = 'rgba(255,255,255,.28)'; // 背景的大圓點
    [[40, 90, 60], [330, 160, 46], [300, WH - 80, 70], [30, WH - 120, 44]].forEach(([x, y, r]) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); });
    // 上方:分數、時間
    txt('分數', 14, 24, 14, '#fff3d6');
    txt(String(score), 14, 62, 40);
    const left = endAt ? Math.max(0, Math.ceil((endAt - performance.now()) / 1000)) : total;
    txt('時間', W - 14, 24, 14, '#fff3d6', 'right');
    txt(Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0'), W - 14, 62, 36, left <= 10 && endAt ? '#ff6b6b' : '#fff', 'right');
    // 每個人的分數
    const list = order.length ? order : [me], cw = (W - 20) / list.length;
    list.forEach((s, i) => {
      const o = s === me ? { sc: score, mx, out } : others[s] || { sc: 0, mx: 0, out: false }, x = 10 + i * cw, y = 78;
      ctx.fillStyle = s === me ? 'rgba(255,255,255,.95)' : 'rgba(255,255,255,.7)';
      C.rr(x + 2, y, cw - 4, 34, 17);
      ctx.strokeStyle = PLAYERS[s].color; ctx.lineWidth = 2.5; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x + 2, y, cw - 4, 34, 17); ctx.stroke();
      ctx.globalAlpha = o.out ? 0.5 : 1;
      C.char(s, x + 19, y + 17, 26, true);
      ctx.font = `900 15px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#4a3320';
      ctx.fillText(String(o.sc), x + 36, y + 18);
      ctx.globalAlpha = 1;
    });
    // 棋盤
    const bx = (W - B) / 2, by = Math.max(124, Math.min(200, (WH - B) / 2 + 20));
    const sh = shake > 0 ? (Math.random() - 0.5) * shake * 16 : 0;
    ctx.save();
    ctx.translate(bx + sh, by);
    ctx.shadowColor = 'rgba(80,40,10,.35)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 6;
    if (G2048_BOARD.complete && G2048_BOARD.naturalWidth) ctx.drawImage(G2048_BOARD, 0, 0, B, B);
    else { ctx.fillStyle = '#7a4f2e'; C.rr(0, 0, B, B, 24); }
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    const place = t => { // 方塊目前的中心位置(滑動中補間)
      const k = ease((now - moveT) / 0.11), [x0, y0] = cellXY(t.fr, t.fc), [x1, y1] = cellXY(t.r, t.c);
      return [x0 + (x1 - x0) * k, y0 + (y1 - y0) * k];
    };
    ghosts.forEach(t => { const [x, y] = place(t); drawTile(t.v, x, y, 1); });
    tiles.forEach(t => {
      if (t.born > now) return;
      const [x, y] = place(t);
      let sc = 1;
      if (now - t.born < 0.2) sc = back((now - t.born) / 0.2);
      if (t.pop > -9 && now >= t.pop && now - t.pop < 0.22) sc = 1 + 0.2 * Math.sin(Math.PI * (now - t.pop) / 0.22);
      drawTile(t.v, x, y, sc);
    });
    parts.forEach(p => { ctx.globalAlpha = 1 - p.t / p.life; ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill(); });
    ctx.globalAlpha = 1;
    ctx.restore();
    // 加分字
    pops.forEach(p => {
      ctx.globalAlpha = Math.min(1, ((p.big ? 1.6 : 0.9) - p.t) * 3);
      if (p.big) txt(p.text, W / 2, by + B / 2 - p.t * 30, 64, '#ffd84a', 'center');
      else txt(p.text, 150, 62 - p.t * 30, 22, '#fff7a8');
    });
    ctx.globalAlpha = 1;
    const hy = by + B + 28; // 提示
    if (live && hy < WH - 6) txt('滑動一次推一格', W / 2, hy, 16, '#fff3d6', 'center');
  }

  // ---------- 操作:滑動手勢 + 鍵盤 ----------
  let sx = 0, sy = 0, down = false; // 一次滑動只算一步:手指放開、再滑一次才會再推一格
  V.root.addEventListener('pointerdown', e => { if (e.target.closest('.exit')) return; e.preventDefault(); down = true; sx = e.clientX; sy = e.clientY; });
  V.root.addEventListener('pointermove', e => {
    if (!down) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    down = false;
    move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0));
  });
  const up = () => { down = false; };
  V.root.addEventListener('pointerup', up);
  V.root.addEventListener('pointercancel', up);
  keyCtl(C.cv, { ArrowUp: [() => move(0)], ArrowRight: [() => move(1)], ArrowDown: [() => move(2)], ArrowLeft: [() => move(3)], w: [() => move(0)], d: [() => move(1)], s: [() => move(2)], a: [() => move(3)] });

  let last = performance.now();
  const loop = () => {
    if (!C.alive()) return;
    const t = performance.now();
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t; now += dt;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  V.on = m => {
    if (m.e === 'prep') {
      order = m.order; total = m.T || G2048.T;
      C.overlay(`<div class="big">🔶</div><div><b>2048</b></div><div class="small">滑動一次,每個方塊往那個方向推一格<br>推到一樣的數字會合成一個,分數就是合成的數字<br>${g2048Dur(m.T || total)}內分數最高的人獲勝!</div>`);
    } else if (m.e === 'go') {
      order = m.order;
      rng = towerRng(m.seed);
      reset();
      spawn(now); spawn(now);
      live = order.includes(me);
      total = m.T;
      endAt = performance.now() + m.T * 1000;
      if (!live) C.overlay('<div class="small">👀 觀戰中</div>', 1500);
    } else if (m.e === 'p') {
      if (m.s !== me) others[m.s] = { sc: m.sc, mx: m.mx, out: m.out };
    } else if (m.e === 'over') {
      live = false; clearTimeout(repT);
      const rk = Object.keys(m.sc).map(Number).sort((a, b) => m.sc[b] - m.sc[a]);
      const nb = order.includes(me) && recBest('g2048', m.sc[me], true, total / 60);
      C.overlay(`<div class="big">${m.reason === 'time' ? '⏰' : '🏁'}</div><div>${m.reason === 'time' ? '時間到!' : '大家都玩完了!'}</div>
        <div class="ffinal">${rk.map((s, k) => `<span>${['🥇', '🥈', '🥉', '🎀'][k] || ''} ${pinfo(s).emoji} ${who(s)} <b>${m.sc[s]} 分</b>${m.mx[s] ? ` · 最大 ${m.mx[s]}` : ''}</span>`).join('')}</div>
        ${nb ? `<div class="small">🏆 你的新紀錄:${m.sc[me]} 分</div>` : ''}`);
    }
  };
}

/* =========================================================
   星軌郵差 🪐(紙飛機繞著星球轉,點一下沿切線飛出去,接到下一顆星球就送達一封信)
   大家同時開始、星圖一樣,各自在手機上玩,只把「分數、送到第幾顆」傳給房主
   座標:寬 360,往上是負的;starCore 是純邏輯(不碰畫面),starView 負責畫
   素材(tools/star_art.py):star_planets.webp 4 x 2 格,每格 256,星球半徑 84,6 是冰晶(會碎)、7 是黃金;star_plane.webp 機頭朝右;star_bg.webp 上下無縫
   ========================================================= */
const STAR = { T: 90, PTS: 10, LIVES: 3, W: 360, SIDE: 34, CRACK: 2.4, BACK: 0.9 };
const STAR_IMG = loadImg('assets/star_planets.webp'), STAR_PLANE = loadImg('assets/star_plane.webp'), STAR_BG = loadImg('assets/star_bg.webp');
const imgOk = i => i.complete && i.naturalWidth > 0;
const starMult = combo => Math.min(5, 1 + combo); // 連續「正中」的加乘:×2、×3…最多 ×5

function starMap(seed) { // 有種子的星圖:要到第幾顆才產生到第幾顆
  const r = towerRng(seed), P = [{ i: 0, x: 180, y: 0, r: 36, R: 64, dir: 1, kind: 'home', skin: 0, amp: 0, w: 0, ph: 0, met: null, stars: [] }];
  return i => {
    while (P.length <= i) {
      const n = P.length, q = P[n - 1], d = Math.min(1, n / 60), rad = 35 - 11 * d + (r() - 0.5) * 8;
      const side = q.x > 180 ? (r() < 0.75 ? -1 : 1) : (r() < 0.75 ? 1 : -1);
      const x = Math.max(82, Math.min(278, q.x + side * (45 + r() * 110))), y = q.y - (158 + r() * 40 + d * 34), k = r();
      const kind = n < 5 ? 'norm' : k < 0.17 ? 'move' : k < 0.32 ? 'ice' : k < 0.41 ? 'gold' : 'norm';
      const p = { i: n, x, y, r: rad, R: rad + 28 - 4 * d, dir: r() < 0.5 ? 1 : -1, kind, skin: kind === 'ice' ? 6 : kind === 'gold' ? 7 : Math.floor(r() * 6), amp: 0, w: 0, ph: r() * 6.28, met: null, stars: [] };
      if (kind === 'move') { p.amp = Math.min(44, x - 60, 300 - x); p.w = 0.9 + d * 0.6; }
      if (n > 9 && kind !== 'move' && r() < 0.12 + d * 0.2) p.met = { w: (r() < 0.5 ? 1 : -1) * (1 + d * 0.6), ph: r() * 6.28 }; // 隕石衛星
      if (r() < 0.7) for (let s = 0; s < 3; s++) { const t = 0.42 + s * 0.08; p.stars.push({ x: q.x + (x - q.x) * t, y: q.y + (y - q.y) * t, got: false }); }
      P.push(p);
    }
    return P[i];
  };
}

function starCore(seed, endless) {
  const at = starMap(seed);
  const S = { at, t: 0, mode: 'orbit', cur: 0, ang: Math.PI / 2, dir: 1, laps: 0, x: 180, y: 64, vx: 0, vy: 0, from: -1, fly: 0, wait: 0, best: 0, sent: 0, pts: 0, combo: 0, lives: STAR.LIVES, over: false, ev: [], seen: new Set([0]) };
  const hard = i => Math.min(1, i / 60);
  S.px = p => p.x + (p.amp ? Math.sin(S.t * p.w + p.ph) * p.amp : 0);
  S.met = p => { const a = S.t * p.met.w + p.met.ph, d = p.R + 15; return [S.px(p) + Math.cos(a) * d, p.y + Math.sin(a) * d]; };
  S.speed = () => 330 + 70 * hard(S.best);
  const place = () => { const p = at(S.cur); S.x = S.px(p) + Math.cos(S.ang) * p.R; S.y = p.y + Math.sin(S.ang) * p.R; };
  S.heading = () => (S.mode === 'fly' ? Math.atan2(S.vy, S.vx) : S.ang + S.dir * Math.PI / 2);
  function die(why) {
    S.mode = 'dead'; S.wait = STAR.BACK; S.combo = 0;
    if (endless) S.lives--;
    S.ev.push({ e: 'die', why, x: S.x, y: S.y });
  }
  S.tap = () => {
    if (S.mode !== 'orbit' || S.over) return false;
    const a = S.heading(), v = S.speed();
    S.vx = Math.cos(a) * v; S.vy = Math.sin(a) * v; S.from = S.cur; S.fly = 0; S.mode = 'fly';
    S.ev.push({ e: 'go', x: S.x, y: S.y });
    return true;
  };
  function land(p, rx, ry) {
    const cr = rx * S.vy - ry * S.vx, off = Math.abs(cr) / (Math.hypot(S.vx, S.vy) * p.R); // off:0 = 對準星球正中央,1 = 剛好擦到邊
    S.mode = 'orbit'; S.cur = p.i; S.ang = Math.atan2(ry, rx); S.dir = Math.abs(cr) < 1 ? p.dir : Math.sign(cr); S.laps = 0;
    const isNew = !S.seen.has(p.i);
    if (!isNew) { S.ev.push({ e: 'land', p }); return; }
    S.seen.add(p.i);
    const skip = Math.max(0, p.i - S.best - 1), hit = off < 0.32;
    S.combo = hit ? S.combo + 1 : 0;
    const m = starMult(S.combo), gain = STAR.PTS * m * (p.kind === 'gold' ? 2 : 1) + skip * 15;
    S.pts += gain; S.sent++; S.best = Math.max(S.best, p.i);
    S.ev.push({ e: 'send', p, gain, m, hit, skip });
  }
  function sub(dt) {
    S.t += dt;
    if (S.mode === 'dead') {
      S.wait -= dt;
      if (S.wait <= 0) {
        if (endless && S.lives <= 0) { S.over = true; return; }
        S.mode = 'orbit'; S.laps = 0; S.ang = Math.PI / 2; S.from = -1; place(); S.ev.push({ e: 'back' });
      }
      return;
    }
    if (S.mode === 'orbit') {
      const p = at(S.cur), w = 2.15 + 0.75 * hard(S.cur);
      S.ang += S.dir * w * dt; S.laps += w * dt / (Math.PI * 2); place();
      if (p.kind === 'ice' && S.laps > STAR.CRACK) { S.ev.push({ e: 'crack', p }); die('ice'); }
      return;
    }
    S.x += S.vx * dt; S.y += S.vy * dt; S.fly += dt;
    if (S.from >= 0) { const p = at(S.from); if (Math.hypot(S.x - S.px(p), S.y - p.y) > p.R + 10) S.from = -1; }
    for (let i = Math.max(0, S.cur - 4); i <= S.cur + 7; i++) {
      const p = at(i), rx = S.x - S.px(p), ry = S.y - p.y;
      if (p.met) { const [mx, my] = S.met(p); if (Math.hypot(S.x - mx, S.y - my) < 14) return die('met'); }
      p.stars.forEach(s => { if (!s.got && Math.hypot(S.x - s.x, S.y - s.y) < 20) { s.got = true; S.pts += 3; S.ev.push({ e: 'star', x: s.x, y: s.y }); } });
      if (i !== S.from && Math.hypot(rx, ry) <= p.R) return land(p, rx, ry);
    }
    if (S.x < -STAR.SIDE || S.x > STAR.W + STAR.SIDE || S.fly > 2.6) die('out');
  }
  S.step = dt => { while (dt > 1e-6 && !S.over) { const h = Math.min(1 / 120, dt); sub(h); dt -= h; } };
  return S;
}

function hStar(H) {
  let phase = 'idle';
  const ps = {};
  H.players.forEach(s => { ps[s] = { pts: 0, i: 0, n: 0 }; });
  function end() {
    if (phase === 'end') return;
    phase = 'end';
    const col = k => Object.fromEntries(H.players.map(s => [s, ps[s][k]]));
    H.scores = Object.assign(H.scores, col('pts'));
    H.bc({ t: 'score', scores: H.scores });
    H.bc({ t: 'g', e: 'over', pts: col('pts'), n: col('n') });
    H.s.after(4600, H.finish);
  }
  return {
    start() {
      H.bc({ t: 'g', e: 'prep', order: H.players });
      H.s.after(3200, () => H.countdown(() => {
        phase = 'play';
        H.bc({ t: 'g', e: 'go', seed: rand(1, 1e9), T: STAR.T, order: H.players });
        H.s.after(STAR.T * 1000 + 700, end);
      }));
    },
    input(slot, m) {
      const p = ps[slot];
      if (phase !== 'play' || !p || m.e !== 'p') return;
      const pts = Math.floor(+m.pts) || 0, i = Math.floor(+m.i) || 0, n = Math.floor(+m.n) || 0;
      if (pts < p.pts || pts > 1e5 || i < 0 || i > 2000 || n < p.n || n > 2000) return;
      Object.assign(p, { pts, i, n });
      H.scores[slot] = pts;
      H.bc({ t: 'score', scores: H.scores });
      H.bc({ t: 'g', e: 'p', s: slot, i });
    },
    presence() {},
  };
}

/* 無限星軌(闖關模式):一個人一直飛,沒有時間限制,3 顆愛心用完結束 */
function starEndless() {
  resetView();
  app.innerHTML = '';
  const root = el('div', 'play play-star');
  setTimeout(() => { root.style.animation = 'none'; root.style.opacity = 1; }, 450);
  root.innerHTML = `
    <div class="topbar"><button class="exit twback" aria-label="回首頁">✕</button><div class="chips"><div class="chip me"><span class="cn">最高</span><b class="twbest"></b></div></div></div>
    <div class="stage"><div class="sin"></div></div>
    <div class="pad"></div>`;
  app.appendChild(root);
  const showBest = () => { $('.twbest', root).textContent = (recGet('starEnd') || 0) + ' 分'; };
  showBest();
  $('.twback', root).addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); home(); });
  const V = { root, pad: $('.pad', root), me: 0, send() {}, on: () => {} };
  const start = () => { $('.tov', root).classList.remove('on'); V.on({ e: 'go', seed: rand(1, 1e9), T: 0, order: [0] }); };
  V.endless = (pts, n) => {
    const nb = recBest('starEnd', pts, true);
    showBest();
    if (nb) { SFX.win(); confetti(); }
    const ov = $('.tov', root);
    ov.innerHTML = `<div class="stend">${nb ? '新紀錄!' : '今晚的信送完了'}</div><div class="stbig">${pts}<small>分</small></div>
      <div class="small">送達 <b>${n}</b> 封信${nb ? '' : ` · 最高 ${recGet('starEnd') || 0} 分`}</div>
      <div class="twbtns"><button class="btn big green twagain"><span class="bt">再飛一次</span></button></div>`;
    ov.classList.add('on');
    $('.twagain', ov).addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); start(); });
  };
  vStar(V);
  V.on({ e: 'prep', order: [0] });
  setTimeout(() => { if (root.isConnected) start(); }, 3000);
}

function vStar(V) {
  const me = V.me, W = STAR.W, C = canvasStage(V, 9 / 16, true), ctx = C.ctx, TAU = Math.PI * 2, FONT = 'Fredoka, "Noto Sans TC", sans-serif';
  V.pad.innerHTML = '';
  let G = null, live = false, order = [], endAt = 0, now = 0, cam = -330, WW = W, WH = 640, zoom = 1;
  let trail = [], parts = [], waves = [], pops = [], big = null, shake = 0, shown = 0, pulse = 0, lastSec = -1, bank = 0, sentAt = {};
  const rivals = {};
  const myCol = () => PLAYERS[me].color;
  const SKIN_GLOW = ['#5ab8ff', '#ff8a3d', '#ffa3c4', '#a98bff', '#8be86a', '#ffb0c0', '#8fe9ff', '#ffd84a'];

  // ---------- 先畫好的背景:夜空漸層、星雲、三層星星(上下可以無縫接起來) ----------
  const layer = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); return c; };
  const rnd = towerRng(20261);
  const soft = (g, x, y, r, col, a) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, col + Math.round(a * 255).toString(16).padStart(2, '0')); q.addColorStop(1, col + '00'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); };
  const nebula = layer(512, 1024, (g, w, h) => {
    const cols = ['#6b3fd6', '#2f6fe0', '#d14f9e', '#1fa3b8', '#8a4be0'];
    for (let i = 0; i < 46; i++) { // 沿著一條彎曲的銀河帶灑柔光,超出上下邊的在另一邊補一次
      const y = rnd() * h, x = w * (0.5 + 0.3 * Math.sin(y / h * TAU)) + (rnd() - 0.5) * 230, r = 60 + rnd() * 130, c = cols[Math.floor(rnd() * 5)], a = 0.07 + rnd() * 0.12;
      [-h, 0, h].forEach(o => soft(g, x, y + o, r, c, a));
    }
  });
  const dots = (n, s0, s1, glow) => layer(512, 1024, (g, w, h) => {
    for (let i = 0; i < n; i++) {
      const x = 6 + rnd() * (w - 12), y = 8 + rnd() * (h - 16), s = s0 + rnd() * (s1 - s0), c = ['#ffffff', '#ffe9c4', '#c9dcff', '#ffd0ea'][Math.floor(rnd() * 4)];
      if (glow && rnd() < 0.3) soft(g, x, y, s * 6, c, 0.4);
      g.fillStyle = c; g.globalAlpha = 0.45 + rnd() * 0.55; g.beginPath(); g.arc(x, y, s, 0, TAU); g.fill(); g.globalAlpha = 1;
    }
  });
  const far = dots(210, 0.4, 1, false), mid = dots(70, 0.8, 1.7, true), near = dots(16, 1.6, 2.6, true);
  const halo = SKIN_GLOW.map(c => layer(128, 128, g => soft(g, 64, 64, 64, c, 0.75)));
  const tile = (im, k, a) => { const w = Math.max(WW, WH / 2), h = w * (im.naturalHeight || im.height) / (im.naturalWidth || im.width); let y = -((cam * k) % h); while (y > 0) y -= h; ctx.globalAlpha = a; for (; y < WH; y += h) ctx.drawImage(im, 0, y, w, h); ctx.globalAlpha = 1; };

  const pop = (text, x, y, col, size) => pops.push({ text, x, y, t: 0, col, size: size || 22 });
  function burst(x, y, n, col, v, star) {
    for (let i = 0; i < n; i++) { const a = Math.random() * TAU, q = v * (0.3 + Math.random() * 0.9); parts.push({ x, y, vx: Math.cos(a) * q, vy: Math.sin(a) * q, t: 0, life: 0.5 + Math.random() * 0.6, col: Array.isArray(col) ? pick(col) : col, r: star ? 3 + Math.random() * 4 : 1.5 + Math.random() * 2.5, star }); }
  }
  const note = k => 392 * Math.pow(2, [0, 2, 4, 7, 9, 12, 14, 16, 19, 21][Math.min(9, k)] / 12); // 五聲音階:連續正中會一路往上爬
  const report = () => V.send({ e: 'p', pts: G.pts, i: G.cur, n: G.sent });

  function handle(v) {
    if (v.e === 'go') { beep(300, 0.12, 'sine', 0.08); beep(520, 0.14, 'sine', 0.06, 0.05); burst(v.x, v.y, 6, '#ffffff', 70); }
    else if (v.e === 'star') { beep(1320, 0.07, 'sine', 0.08); beep(1760, 0.08, 'sine', 0.06, 0.04); burst(v.x, v.y, 7, '#ffe27a', 90, true); pop('+3', v.x, v.y - 8, '#ffe27a', 15); pulse = Math.max(pulse, 0.5); }
    else if (v.e === 'land') beep(330, 0.08, 'triangle', 0.07);
    else if (v.e === 'send') {
      const p = v.p, x = G.px(p), g = SKIN_GLOW[p.skin];
      sentAt[p.i] = now; pulse = 1; bank = 0.35;
      waves.push({ x, y: p.y, t: 0, r: p.R, col: v.hit ? '#ffe27a' : g });
      burst(G.x, G.y, v.hit ? 14 : 7, v.hit ? ['#ffe27a', '#ffffff', g] : g, 130, v.hit);
      pop('+' + v.gain, x, p.y - p.R - 10, v.hit ? '#ffe27a' : '#ffffff', v.hit ? 26 : 20);
      const k = Math.min(9, G.combo);
      [0, 2, 4].slice(0, v.hit ? 3 : 1).forEach((o, i) => beep(note(Math.min(9, k + o)), 0.24, 'triangle', 0.11, i * 0.06));
      if (v.hit) { waves.push({ x, y: p.y, t: -0.12, r: p.R, col: '#ffffff' }); big = { text: v.m > 2 ? `正中 ×${v.m}` : '正中!', t: 0, m: v.m }; }
      if (v.skip) { big = { text: `跳過 ${v.skip} 顆!`, t: 0, m: 5 }; burst(x, p.y, 20, ['#ffe27a', '#ff9ad0', '#8fe9ff'], 200, true); }
      if (p.kind === 'gold') burst(x, p.y, 18, ['#ffd84a', '#fff3b0'], 190, true);
      buzz(v.hit ? 25 : 12);
      report();
    } else if (v.e === 'crack') { burst(G.px(v.p), v.p.y, 26, ['#e8fdff', '#8fe9ff', '#6fd6f5'], 210); beep(1500, 0.2, 'square', 0.05); }
    else if (v.e === 'die') {
      shake = 0.35; burst(v.x, v.y, 16, ['#ffffff', myCol()], 150); buzz(90);
      beep(320, 0.18, 'triangle', 0.1); beep(200, 0.3, 'triangle', 0.1, 0.12);
      const x = Math.max(60, Math.min(W - 60, v.x));
      pop({ out: '飛遠了…', met: '撞到隕石!', ice: '冰碎了!' }[v.why], x, v.y - 14, '#ffb3c0', 20);
    } else if (v.e === 'back') { trail = []; burst(G.x, G.y, 10, myCol(), 80); }
  }

  function update(dt) {
    if (G && live) {
      G.step(dt);
      G.ev.splice(0).forEach(handle);
      if (G.mode !== 'dead') { trail.push([G.x, G.y]); if (trail.length > 34) trail.shift(); } else if (trail.length) trail.shift();
      if (G.over) { live = false; const p = G.pts, n = G.sent; setTimeout(() => { if (C.alive()) V.endless(p, n); }, 300); }
      if (endAt) {
        const left = Math.ceil((endAt - performance.now()) / 1000);
        if (left !== lastSec) { lastSec = left; if (left <= 5 && left > 0) beep(880, 0.06, 'sine', 0.08); }
        if (left <= 0) { live = false; report(); C.overlay(`<div class="stend">時間到</div><div class="stbig">${G.pts}<small>分</small></div><div class="small">送達 <b>${G.sent}</b> 封信</div>`); }
      }
    }
    if (G) {
      const fy = G.mode === 'fly' ? Math.min(G.at(G.cur).y, G.y + 40) : G.at(G.cur).y;
      cam += (fy - WH * 0.68 - cam) * Math.min(1, dt * (G.mode === 'fly' ? 4.5 : 3.2));
      shown += (G.pts - shown) * Math.min(1, dt * 10); if (Math.abs(G.pts - shown) < 0.5) shown = G.pts;
    } else cam -= dt * 14;
    shake = Math.max(0, shake - dt); pulse = Math.max(0, pulse - dt * 3); bank = Math.max(0, bank - dt);
    parts.forEach(p => { p.t += dt; p.vx *= 1 - 1.6 * dt; p.vy *= 1 - 1.6 * dt; p.x += p.vx * dt; p.y += p.vy * dt; }); parts = parts.filter(p => p.t < p.life);
    waves.forEach(w => { w.t += dt; }); waves = waves.filter(w => w.t < 0.8);
    pops.forEach(p => { p.t += dt; }); pops = pops.filter(p => p.t < 1.1);
    if (big && (big.t += dt) > 1) big = null;
  }

  const text = (s, x, y, size, col, align) => { ctx.font = `900 ${size}px ${FONT}`; ctx.textAlign = align || 'left'; ctx.lineJoin = 'round'; ctx.lineWidth = size * 0.2; ctx.strokeStyle = 'rgba(18,14,54,.85)'; ctx.strokeText(s, x, y); ctx.fillStyle = col; ctx.fillText(s, x, y); };
  const star4 = (x, y, r, a) => { ctx.beginPath(); for (let i = 0; i < 8; i++) { const q = i % 2 ? r * 0.36 : r, b = a + i * Math.PI / 4; ctx.lineTo(x + Math.cos(b) * q, y + Math.sin(b) * q); } ctx.closePath(); ctx.fill(); };

  const dyed = {}; // 每種玩家顏色染好一張:尾翼整片上色,越靠近機頭越白
  const planeOf = col => dyed[col] || (dyed[col] = layer(STAR_PLANE.naturalWidth, STAR_PLANE.naturalHeight, (g, w, h) => {
    g.drawImage(STAR_PLANE, 0, 0);
    const q = g.createLinearGradient(0, 0, w * 0.62, 0); q.addColorStop(0, col); q.addColorStop(0.45, col + 'b0'); q.addColorStop(1, col + '00');
    g.globalCompositeOperation = 'multiply'; g.fillStyle = q; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'destination-in'; g.drawImage(STAR_PLANE, 0, 0);
  }));
  function drawPlane(x, y, a, col, s, flat) { // 紙飛機:機頭朝 +x(圖還沒載好時用畫的);剛送達時會側傾一下
    ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.scale(s, s * (1 - (flat ? 0 : bank) * 0.6));
    if (imgOk(STAR_PLANE)) {
      const w = 42, h = w * STAR_PLANE.naturalHeight / STAR_PLANE.naturalWidth;
      ctx.shadowColor = col; ctx.shadowBlur = 16; ctx.drawImage(planeOf(col), -w * 0.52, -h / 2, w, h); ctx.restore();
      return;
    }
    const tri = (c, ...q) => { ctx.fillStyle = c; ctx.beginPath(); q.forEach(([u, v]) => ctx.lineTo(u, v)); ctx.closePath(); ctx.fill(); };
    ctx.shadowColor = col; ctx.shadowBlur = 14;
    tri('#ffffff', [17, 0], [-13, -13], [-7, 0], [-13, 13]);
    ctx.shadowBlur = 0;
    tri('#ffffff', [17, 0], [-13, -13], [-7, -1.5]); tri('#cfd9f5', [17, 0], [-13, 13], [-7, 1.5]);
    tri('#8fa0d0', [17, 0], [-7, -2], [-10, 0], [-7, 2]);
    tri(col, [-13, -13], [-7, -9.8], [-6.2, -5.4], [-9.6, -6.6]); tri(col, [-13, 13], [-7, 9.8], [-6.2, 5.4], [-9.6, 6.6]);
    ctx.restore();
  }

  function drawPlanet(p) {
    const x = G.px(p), on = G.seen.has(p.i), cur = G.cur === p.i && G.mode === 'orbit', bob = Math.sin(now * 1.3 + p.i * 2) * 1.5, y = p.y + bob * (cur ? 0 : 1);
    ctx.globalAlpha = on ? 0.45 : 0.85; ctx.drawImage(halo[p.skin], x - p.R * 1.45, y - p.R * 1.45, p.R * 2.9, p.R * 2.9); ctx.globalAlpha = 1;
    if (p.amp) { ctx.strokeStyle = 'rgba(255,255,255,.16)'; ctx.lineWidth = 2; ctx.setLineDash([2, 7]); ctx.beginPath(); ctx.moveTo(p.x - p.amp, y); ctx.lineTo(p.x + p.amp, y); ctx.stroke(); }
    // 軌道圈:慢慢轉的虛線,送達之後變成實線
    ctx.lineWidth = cur ? 2.4 : 1.8; ctx.strokeStyle = on ? 'rgba(255,255,255,.28)' : p.kind === 'gold' ? 'rgba(255,216,74,.95)' : 'rgba(255,255,255,.62)';
    ctx.setLineDash(on ? [] : [5, 8]); ctx.lineDashOffset = -now * 12 * p.dir;
    ctx.beginPath(); ctx.arc(x, y, p.R, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    if (cur && p.kind === 'ice') { // 冰晶星球:紅色弧線是還能待多久
      const k = Math.max(0, 1 - G.laps / STAR.CRACK);
      ctx.strokeStyle = k < 0.35 ? '#ff6b7d' : '#8fe9ff'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(x, y, p.R + 9, -Math.PI / 2, -Math.PI / 2 + TAU * k); ctx.stroke(); ctx.lineCap = 'butt';
    }
    const jit = cur && p.kind === 'ice' ? Math.max(0, G.laps / STAR.CRACK - 0.5) * 5 : 0, hop = sentAt[p.i] != null ? 1 + 0.16 * Math.exp(-(now - sentAt[p.i]) * 6) * Math.cos((now - sentAt[p.i]) * 22) : 1;
    const s = p.r / 84 * 256 * hop, dx = (Math.random() - 0.5) * jit, dy = (Math.random() - 0.5) * jit;
    if (imgOk(STAR_IMG)) ctx.drawImage(STAR_IMG, p.skin % 4 * 256, Math.floor(p.skin / 4) * 256, 256, 256, x - s / 2 + dx, y - s / 2 + dy, s, s);
    else { ctx.fillStyle = SKIN_GLOW[p.skin]; ctx.beginPath(); ctx.arc(x, y, p.r, 0, TAU); ctx.fill(); }
    if (on && p.i) { // 已送達:星球上蓋一封信
      const k = Math.min(1, (now - (sentAt[p.i] ?? -9)) * 4), w = 19 * (1.6 - 0.6 * k), h = w * 0.7;
      ctx.save(); ctx.translate(x, y); ctx.rotate(-0.12); ctx.globalAlpha = k;
      ctx.fillStyle = '#fffaf0'; ctx.strokeStyle = 'rgba(40,28,90,.8)'; ctx.lineWidth = 1.6; C.rr(-w / 2, -h / 2, w, h, 2.5); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-w / 2, -h / 2 + 1); ctx.lineTo(0, h * 0.1); ctx.lineTo(w / 2, -h / 2 + 1); ctx.stroke();
      ctx.fillStyle = myCol(); ctx.beginPath(); ctx.arc(0, h * 0.08, 2.7, 0, TAU); ctx.fill(); ctx.restore();
    }
    if (p.met) { // 隕石衛星:岩石 + 尾巴
      const a0 = G.t * p.met.w + p.met.ph, d = p.R + 15;
      for (let k = 7; k > 0; k--) { const a = a0 - Math.sign(p.met.w) * k * 0.08; ctx.fillStyle = `rgba(255,140,90,${0.3 * (1 - k / 8)})`; ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 7 - k * 0.6, 0, TAU); ctx.fill(); }
      const mx = x + Math.cos(a0) * d, my = y + Math.sin(a0) * d, q = ctx.createRadialGradient(mx - 3, my - 3, 1, mx, my, 9);
      q.addColorStop(0, '#d9a08c'); q.addColorStop(1, '#5c3340'); ctx.fillStyle = q; ctx.beginPath();
      for (let k = 0; k < 9; k++) { const a = k / 9 * TAU + now, r = 8 + Math.sin(k * 2.7) * 1.4; ctx.lineTo(mx + Math.cos(a) * r, my + Math.sin(a) * r); } ctx.closePath(); ctx.fill();
    }
  }

  function draw() {
    const cw = C.cv.clientWidth || 360, ch = C.cv.clientHeight || 640;
    WW = Math.max(W, 560 * cw / ch); C.size(WW); WH = C.cv.height / C.sc; // 橫拿時把視野拉寬,上下還是看得到下一顆星球
    const h = Math.min(1, Math.max(0, -cam) / 9000), sky = ctx.createLinearGradient(0, 0, 0, WH), hue = 236 + h * 70;
    sky.addColorStop(0, `hsl(${hue},58%,11%)`); sky.addColorStop(0.6, `hsl(${hue + 14},52%,19%)`); sky.addColorStop(1, `hsl(${hue + 40},48%,28%)`);
    ctx.fillStyle = sky;
    if (imgOk(STAR_BG)) { // 夜空圖慢慢往下捲;飛得越高,天色越往洋紅偏
      tile(STAR_BG, 0.14, 1);
      ctx.globalAlpha = h * 0.38; ctx.fillRect(0, 0, WW, WH); ctx.globalAlpha = 1;
    } else { ctx.fillRect(0, 0, WW, WH); tile(nebula, 0.12, 1); }
    tile(far, 0.2, 0.55 + 0.25 * Math.sin(now * 1.7)); tile(mid, 0.36, 0.8);
    ctx.save();
    ctx.translate((WW - W) / 2 + (Math.random() - 0.5) * shake * 18, -cam + (Math.random() - 0.5) * shake * 18);
    if (G) {
      const lo = Math.max(0, Math.min(G.cur, G.best) - 5);
      for (let i = lo; i < lo + 40; i++) { const p = G.at(i); if (p.y + 130 < cam) break; if (p.y - 130 > cam + WH) continue; p.stars.forEach((s, k) => { if (s.got) return; const b = Math.sin(now * 3 + k) * 2; ctx.fillStyle = 'rgba(255,226,122,.25)'; ctx.beginPath(); ctx.arc(s.x, s.y + b, 11, 0, TAU); ctx.fill(); ctx.fillStyle = '#ffe27a'; star4(s.x, s.y + b, 7.5, now * 0.8 + k); }); drawPlanet(p); }
      waves.forEach(w => { if (w.t < 0) return; const k = w.t / 0.8; ctx.globalAlpha = 1 - k; ctx.strokeStyle = w.col; ctx.lineWidth = 6 * (1 - k) + 0.5; ctx.beginPath(); ctx.arc(w.x, w.y, w.r + k * 75, 0, TAU); ctx.stroke(); }); ctx.globalAlpha = 1;
      Object.entries(rivals).forEach(([s, r]) => { // 對手現在在哪顆星球
        const p = G.at(r.i); r.y += (p.y - r.y) * 0.08; if (Math.abs(p.y - cam - WH / 2) > WH) return;
        const a = now * 1.8 + s * 2, x = G.px(p) + Math.cos(a) * (p.R + 2), y = r.y + Math.sin(a) * (p.R + 2);
        ctx.globalAlpha = 0.6; drawPlane(x, y, a + Math.PI / 2, PLAYERS[s].color, 0.62); ctx.globalAlpha = 1;
      });
      if (live && G.mode === 'orbit') { // 瞄準線:現在點下去會往哪裡飛(越遠越淡)
        const a = G.heading(); for (let k = 1; k <= 11; k++) { const d = 14 + k * 13 + (now * 40) % 13; ctx.fillStyle = `rgba(255,255,255,${0.75 * (1 - k / 12)})`; ctx.beginPath(); ctx.arc(G.x + Math.cos(a) * d, G.y + Math.sin(a) * d, 2.3 - k * 0.1, 0, TAU); ctx.fill(); }
      }
      for (let i = 1; i < trail.length; i++) { const k = i / trail.length; ctx.strokeStyle = G.combo >= 2 ? `hsla(${(now * 160 + i * 9) % 360},95%,72%,${k * 0.85})` : myCol() + Math.round(k * 190).toString(16).padStart(2, '0'); ctx.lineWidth = k * (G.combo >= 2 ? 8 : 5.5); ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(...trail[i - 1]); ctx.lineTo(...trail[i]); ctx.stroke(); }
      ctx.lineCap = 'butt';
      if (G.mode !== 'dead') drawPlane(G.x, G.y, G.heading(), myCol(), 1);
    }
    parts.forEach(p => { ctx.globalAlpha = 1 - p.t / p.life; ctx.fillStyle = p.col; if (p.star) star4(p.x, p.y, p.r, p.t * 5); else { ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill(); } });
    pops.forEach(p => { ctx.globalAlpha = Math.min(1, (1.1 - p.t) * 3); text(p.text, p.x, p.y - p.t * 34, p.size * (p.t < 0.12 ? 0.5 + p.t * 5 : 1.1), p.col, 'center'); });
    ctx.globalAlpha = 1; ctx.restore();
    tile(near, 1.25, 0.5);
    const v = ctx.createRadialGradient(WW / 2, WH / 2, WH * 0.35, WW / 2, WH / 2, Math.hypot(WW, WH) * 0.56); v.addColorStop(0, 'rgba(8,6,30,0)'); v.addColorStop(1, 'rgba(8,6,30,.5)'); ctx.fillStyle = v; ctx.fillRect(0, 0, WW, WH);
    if (!G) return;
    // ---------- 上方資訊 ----------
    ctx.save(); ctx.translate(14, 38); ctx.scale(1 + pulse * 0.2, 1 + pulse * 0.2); text(String(Math.round(shown)), 0, 0, 34, pulse > 0.4 ? '#ffe27a' : '#ffffff'); ctx.restore();
    text(`第 ${G.sent} 封`, 15, 60, 15, '#c9d3ff');
    if (G.combo) { ctx.fillStyle = G.combo >= 3 ? '#ff6fae' : '#ffb52e'; C.rr(14, 69, 74, 22, 11); ctx.font = `900 13px ${FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText(`連擊 ×${starMult(G.combo)}`, 51, 84.5); }
    if (endAt) { const left = Math.max(0, Math.ceil((endAt - performance.now()) / 1000)); text(Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0'), WW - 14, 38, 26, left <= 10 ? '#ff8a9a' : '#ffffff', 'right'); }
    else for (let i = 0; i < STAR.LIVES; i++) { ctx.save(); ctx.globalAlpha = i < G.lives ? 1 : 0.22; drawPlane(WW - 26 - i * 34, 28, -0.6, i < G.lives ? myCol() : '#8890b8', 0.72, true); ctx.restore(); }
    if (big) { const t = big.t, s = t < 0.12 ? 0.4 + t * 6 : 1.12 - Math.min(0.12, (t - 0.12)); ctx.save(); ctx.globalAlpha = Math.min(1, (1 - t) * 3.5); ctx.translate(WW / 2, WH * 0.23); ctx.scale(s, s); text(big.text, 0, 0, 40, ['', '#ffffff', '#ffe27a', '#ffb52e', '#ff8ad0', '#9be8ff'][big.m] || '#ffe27a', 'center'); ctx.restore(); }
  }

  const tap = () => { if (live && G) G.tap(); };
  V.root.addEventListener('pointerdown', e => { if (e.target.closest('.exit, button')) return; e.preventDefault(); tap(); });
  keyCtl(C.cv, { ' ': [tap], Enter: [tap], ArrowUp: [tap] });
  let last = performance.now();
  const loop = () => { if (!C.alive()) return; const t = performance.now(), dt = Math.min(0.05, (t - last) / 1000); last = t; now += dt; update(dt); draw(); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);

  const who = s => (s === me ? '你' : esc(pinfo(s).name));
  V.on = m => {
    if (m.e === 'prep') {
      order = m.order;
      C.overlay('<div class="stend">星軌郵差</div><div class="small">紙飛機會繞著星球轉,<b>點一下</b>就沿著虛線飛出去<br>飛進下一顆星球的軌道圈,信就送到了<br>對準星球<b>正中央</b>,分數連續加乘到 ×5</div>');
    } else if (m.e === 'go') {
      order = m.order; G = starCore(m.seed, !!V.endless); live = order.includes(me);
      trail = []; parts = []; waves = []; pops = []; big = null; shown = 0; sentAt = {}; lastSec = -1; cam = -WH * 0.68;
      order.forEach(s => { if (s !== me) rivals[s] = { i: 0, y: 0 }; });
      endAt = m.T ? performance.now() + m.T * 1000 : 0;
      if (!live) C.overlay('<div class="small">觀戰中</div>', 1500);
    } else if (m.e === 'p') { if (rivals[m.s]) rivals[m.s].i = m.i; }
    else if (m.e === 'over') {
      live = false;
      const rk = Object.keys(m.pts).map(Number).sort((a, b) => m.pts[b] - m.pts[a]), nb = order.includes(me) && recBest('star', m.pts[me], true);
      C.overlay(`<div class="stend">送信結束</div>
        <div class="ffinal">${rk.map((s, k) => `<span>${k + 1}. ${pinfo(s).emoji} ${who(s)} <b>${m.pts[s]} 分</b> · ${m.n[s]} 封</span>`).join('')}</div>
        ${nb ? `<div class="small">你的新紀錄:${m.pts[me]} 分</div>` : ''}`);
    }
  };
}

/* =========================================================
   象棋麻將 🀄(2~4 人,32 張象棋牌,一局接一局打,打到有人提議「結算」為止,分數累積)
   牌:紅(帥 仕x2 相x2 俥x2 傌x2 炮x2 兵x5)和黑(將 士x2 象x2 車x2 馬x2 砲x2 卒x5),共 32 張
   每人 4 張(莊家 5 張);輪到你:摸一張、打一張;手上湊成「一組 + 一對」就胡牌
   組:同色的 帥仕相 / 俥傌炮(黑:將士象 / 車馬砲),或同色的三張兵(卒);對:兩張一模一樣的牌,或「帥 + 將」
   別人打出的牌:可以胡(放槍);兵(卒)可以「碰」(任何人打的都行);順子可以「吃」(誰打的都能吃)
   吃 / 碰 之後那一組亮在桌上,手上只剩 2 張,打一張後剩 1 張,等著湊成一對;優先順序 胡 > 碰 > 吃
   台數照「一副牌」的台數表,胡牌得 1 + 台數 分;莊家胡牌連莊,否則換下一位當莊
   ========================================================= */
const XQ_NAMES = [['帥', '仕', '相', '俥', '傌', '炮', '兵'], ['將', '士', '象', '車', '馬', '砲', '卒']];
const XQ_CNT = [1, 2, 2, 2, 2, 2, 5];
const XQ_TILES = []; // id 0..31:先紅後黑,每種依序排
[0, 1].forEach(c => XQ_CNT.forEach((n, k) => { for (let i = 0; i < n; i++) XQ_TILES.push({ c, k }); }));
const XQ_KEYS = Array.from({ length: 14 }, (_, i) => i); // 牌的種類 = 顏色 * 7 + 種類
const xqC = id => XQ_TILES[id].c, xqK = id => XQ_TILES[id].k;
const xqFace = id => xqC(id) * 7 + xqK(id); // 也是 assets/xqmj_tiles.webp 裡的格子編號(14 是牌背)
const xqName = id => XQ_NAMES[xqC(id)][xqK(id)];
const xqTile = (id, cls, css) => { // 一張牌(id 是 null 就是牌背)
  const f = id == null ? 14 : xqFace(id);
  return `<span class="xqt${cls ? ' ' + cls : ''}"${id != null ? ` data-c="${id}"` : ''} style="--tx:${f % 4};--ty:${Math.floor(f / 4)}${css ? ';' + css : ''}"></span>`;
};
function xqIsSet(a, b, c) { // 一組:同色的 帥仕相 / 俥傌炮,或同色的三張兵(卒)
  if (xqC(a) !== xqC(b) || xqC(b) !== xqC(c)) return false;
  const k = [xqK(a), xqK(b), xqK(c)].sort((x, y) => x - y).join('');
  return k === '012' || k === '345' || k === '666';
}
const xqIsPair = (a, b) => xqK(a) === xqK(b) && (xqC(a) === xqC(b) || xqK(a) === 0); // 一對:一模一樣的兩張,或「帥 + 將」
function xqFans(set, pair) { // 牌型本身的台數(不含自摸、天胡這些要看情況的)
  const all = set.concat(pair), f = [], reds = all.filter(i => xqC(i) === 0).length;
  if (all.every(i => xqK(i) === 6 && xqC(i) === 0)) f.push(['五兵合縱', 5]);
  else if (all.every(i => xqK(i) === 6 && xqC(i) === 1)) f.push(['五卒連橫', 5]);
  else if (all.every(i => xqK(i) === 6)) f.push(['兵卒一家', 2]);
  if (xqK(pair[0]) === 0) f.push(['將帥聽令', 2]);
  if (xqK(pair[0]) === 4 && xqK(set[0]) === 6) f.push(['螞蟻雄兵', 2]);
  if (reds === 5) f.push(['紅一色', 1]); else if (reds === 0) f.push(['黑一色', 1]);
  return f;
}
function xqWin(h, melds) { // 能不能胡;能的話回傳台數最高的拆法 { set, pair, fans, tai }。melds:已經吃 / 碰的那一組(最多一組)
  if (melds && melds.length) { // 那一組已經亮出來了,手上剩的 2 張要是一對
    if (h.length !== 2 || !xqIsPair(h[0], h[1])) return null;
    const set = melds[0].tiles.slice(), fans = xqFans(set, h);
    return { set, pair: h.slice(), fans, tai: fans.reduce((t, f) => t + f[1], 0) };
  }
  if (h.length !== 5) return null;
  let best = null;
  for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) for (let k = j + 1; k < 5; k++) {
    if (!xqIsSet(h[i], h[j], h[k])) continue;
    const rest = h.filter((_, x) => x !== i && x !== j && x !== k);
    if (!xqIsPair(rest[0], rest[1])) continue;
    const set = [h[i], h[j], h[k]], fans = xqFans(set, rest), tai = fans.reduce((t, f) => t + f[1], 0);
    if (!best || tai > best.tai) best = { set, pair: rest, fans, tai };
  }
  return best;
}
function xqWaits(h, melds) { // 還差哪幾種牌就能胡(牌的種類編號)
  return XQ_KEYS.filter(key => {
    const id = XQ_TILES.findIndex((t, i) => t.c * 7 + t.k === key && !h.includes(i) && !(melds || []).some(m => m.tiles.includes(i)));
    return id >= 0 && !!xqWin(h.concat(id), melds);
  });
}
function xqClaims(h, c) { // 別人打出 c,手上 h(4 張、還沒吃碰過)能不能碰 / 吃:回傳 { peng: [id, id] | null, chi: [id, id] | null }
  const out = { peng: null, chi: null };
  if (h.length !== 4) return out;
  const k = xqK(c), col = xqC(c);
  if (k === 6) { const same = h.filter(i => xqC(i) === col && xqK(i) === 6); if (same.length >= 2) out.peng = same.slice(0, 2); }
  if (k !== 6) {
    const fam = k <= 2 ? [0, 1, 2] : [3, 4, 5], need = fam.filter(x => x !== k), got = need.map(x => h.find(i => xqC(i) === col && xqK(i) === x));
    if (got.every(i => i != null)) out.chi = got;
  }
  return out;
}
function xqShape(h) { // 還沒聽牌時,手上的牌「搭」得好不好:對子、同一組的兩張都加分
  let sc = 0;
  for (let i = 0; i < h.length; i++) for (let j = i + 1; j < h.length; j++) {
    const a = h[i], b = h[j];
    if (xqIsPair(a, b)) sc += 3;
    else if (xqC(a) === xqC(b) && xqK(a) !== xqK(b) && ((xqK(a) <= 2 && xqK(b) <= 2) || (xqK(a) >= 3 && xqK(a) <= 5 && xqK(b) >= 3 && xqK(b) <= 5))) sc += 2;
    else if (xqC(a) === xqC(b) && xqK(a) === 6 && xqK(b) === 6) sc += 2;
  }
  return sc;
}
function xqPick(h, noise, melds, exclude) { // 要打哪一張:打完聽得越多越好;還沒聽就留搭得好的;exclude = 不能打的那張(吃牌換牌時剛吃進來的)
  if (noise && Math.random() < noise * 0.6) return pick(h.filter(c => c !== exclude));
  let best = null;
  h.forEach((c, i) => {
    if (c === exclude) return;
    const r = h.filter((_, x) => x !== i), sc = xqWaits(r, melds).length * 10 + xqShape(r) + Math.random() * 0.5;
    if (!best || sc > best.sc) best = { sc, c };
  });
  return best.c;
}

function hXqmj(H) {
  const P = H.players.slice(), n = P.length, TURN_MS = 25000, CLAIM_MS = 8000;
  const tot = {}, hands = {}, melds = {}, drawn = {}, ready = {}, discN = {};
  P.forEach(s => { tot[s] = 0; hands[s] = []; melds[s] = []; });
  let rd = 0, dealerI = rand(0, n - 1) - 1, lian = 0, wall = [], disc = [], turnI = 0, phase = 'idle', last = null, tok = 0, ctok = 0, cid = 0, claims = {}, elig = [], resp = {}, drewId = null, over = false, autoFn = null, firstRound = true;
  let takenId = null; // 吃牌換牌:剛吃進來、這一手不能馬上打回去的那張
  if (dealerI < 0) dealerI = n - 1; // 第一局開始時 +1 回到抽到的那位
  const syncScores = () => { P.forEach(s => { H.scores[s] = tot[s]; }); H.bc({ t: 'score', scores: H.scores }); };
  const priv = s => H.to(s, { t: 'g', e: 'hand', hand: hands[s].slice(), drew: s === P[turnI] && phase === 'act' ? drewId : null });
  const pub = () => H.bc({
    t: 'g', e: 'st', rd, lian, dealer: P[dealerI], order: P, counts: Object.fromEntries(P.map(s => [s, hands[s].length])), melds, wall: wall.length,
    turn: P[turnI], phase, disc, last, elig, cid, ready: { ...ready }, dn: { ...discN }, tot: { ...tot },
  });

  function startRound(keepDealer) {
    rd++;
    if (!keepDealer) { dealerI = (dealerI + 1) % n; lian = 0; } else lian++;
    wall = shuffle([...Array(32).keys()]);
    disc = []; last = null; elig = []; resp = {}; claims = {}; drewId = null; takenId = null; phase = 'deal'; firstRound = true;
    P.forEach(s => { hands[s] = []; melds[s] = []; drawn[s] = 0; ready[s] = 0; discN[s] = 0; for (let i = 0; i < 4; i++) hands[s].push(wall.pop()); });
    hands[P[dealerI]].push(wall.pop()); // 莊家多一張,第一手直接打(或直接天胡)
    turnI = dealerI;
    H.bc({ t: 'g', e: 'deal', rd, lian, dealer: P[dealerI], order: P });
    P.forEach(priv);
    const my = ++tok;
    H.s.after(1900, () => { if (my === tok && !over) beginAct(); });
  }
  function beginAct() {
    const s = P[turnI], my = ++tok;
    phase = 'act';
    pub();
    P.forEach(priv);
    autoFn = () => {
      if (my !== tok || over || phase !== 'act') return;
      if (xqWin(hands[s], melds[s])) return doWin(s, null);
      // 聽牌之後不能換牌:沒胡就把剛摸進來的那張打掉(不能動手上聽牌的牌);沒聽牌的(逾時、離線)才挑最不要的打
      discardTile(s, ready[s] && drewId != null && hands[s].includes(drewId) ? drewId : xqPick(hands[s], 0, melds[s], takenId), false);
    };
    if (ready[s] || !H.online(s)) H.s.after(1300, autoFn); else H.s.after(TURN_MS, autoFn);
  }
  function nextTurn() {
    turnI = (turnI + 1) % n;
    const s = P[turnI];
    if (!wall.length) return drawRound();
    drewId = wall.pop();
    hands[s].push(drewId);
    drawn[s]++;
    beginAct();
  }
  function discardTile(s, c, wantReady) {
    const h = hands[s], i = h.indexOf(c);
    if (i < 0) return;
    takenId = null;
    h.splice(i, 1);
    if (wantReady && !ready[s] && xqWaits(h, melds[s]).length) ready[s] = discN[s] === 0 ? 2 : 1; // 第一手就聽 = 現聽(2 台),之後才聽 = 聽牌(1 台)
    discN[s]++;
    disc.push([s, c]);
    last = { s, c };
    drewId = null;
    tok++;
    claims = {};
    const nx = P[(P.indexOf(s) + 1) % n]; // 下家
    P.forEach(o => {
      if (o === s || !H.online(o)) return;
      const win = !!xqWin(hands[o].concat(c), melds[o]);
      const cl = ready[o] || melds[o].length ? { peng: null, chi: null } : xqClaims(hands[o], c); // 聽牌之後不能換牌;已經吃碰過一組就不能再吃碰
      const take = o === nx && !ready[o]; // 吃牌:下家可以拿上家剛打的牌代替摸牌,不管湊不湊得成組,當作換牌的機會(聽牌之後不能換)
      if (win || cl.peng || cl.chi || take) claims[o] = { win, peng: cl.peng, chi: cl.chi, take };
    });
    elig = Object.keys(claims).map(Number);
    resp = {};
    cid++;
    phase = 'claim';
    pub();
    P.forEach(priv);
    const my = ++ctok;
    if (!elig.length) return H.s.after(700, () => { if (my === ctok && phase === 'claim') nextTurn(); });
    elig.forEach(o => H.to(o, { t: 'g', e: 'claim', cid, c, from: s, win: claims[o].win, peng: claims[o].peng, chi: claims[o].chi, take: claims[o].take }));
    elig.filter(o => ready[o]).forEach(o => claimResp(o, 'win')); // 聽牌之後自動胡
    const slow = claims[nx] && (claims[nx].chi || claims[nx].take) && !pinfo(nx).bot; // 下家吃上家的牌(吃組或吃牌換牌):不限 8 秒,等他選「吃」或「摸牌」(最多一個回合的時間)
    if (phase === 'claim') H.s.after(CLAIM_MS, () => {
      if (my !== ctok) return;
      if (!slow || nx in resp || Object.values(resp).some(r => r === 'win' || r === 'peng')) return resolveClaim(); // 有人胡 / 碰就不用等吃
      elig.filter(o => o !== nx && !(o in resp)).forEach(o => { resp[o] = 'pass'; }); // 別人的時間到了就當作過
      H.s.after(TURN_MS - CLAIM_MS, () => { if (my === ctok) resolveClaim(); });
    });
  }
  function claimResp(o, what) {
    if (phase !== 'claim' || !elig.includes(o) || o in resp) return;
    const cl = claims[o];
    resp[o] = what === 'win' && cl.win ? 'win' : what === 'peng' && cl.peng ? 'peng' : what === 'chi' && cl.chi ? 'chi' : what === 'take' && cl.take ? 'take' : 'pass';
    if (elig.every(x => x in resp)) H.s.after(300, resolveClaim);
  }
  function resolveClaim() {
    if (phase !== 'claim' || over) return;
    ctok++;
    const from = P.indexOf(last.s), order = Array.from({ length: n - 1 }, (_, k) => P[(from + 1 + k) % n]); // 從放槍(打牌)的人的下家開始數
    for (const what of ['win', 'peng', 'chi', 'take']) { // 優先順序:胡 > 碰 > 吃組 > 吃牌(換牌);同樣的話離打牌的人最近的先
      const o = order.find(x => resp[x] === what);
      if (o != null) return what === 'win' ? doWin(o, last.s) : what === 'take' ? doTake(o) : doMeld(o, what);
    }
    nextTurn();
  }
  function doTake(o) { // 吃牌(換牌):下家拿上家剛打的牌代替摸牌(不管湊不湊得成組),再打出一張;不能馬上把剛吃進來的那張打回去
    const c = last.c, from = last.s;
    hands[o].push(c);
    disc.pop();
    last = { s: o, c, meld: 'take', from };
    firstRound = false;
    turnI = P.indexOf(o);
    drewId = c; takenId = c;
    elig = []; claims = {};
    tok++; ctok++;
    beginAct();
  }
  function doMeld(o, type) { // 吃 / 碰:把別人剛打的牌拿來,和手上的兩張湊成一組亮出來,然後換自己打一張(不摸牌)
    const c = last.c, use = claims[o][type], from = last.s;
    use.forEach(i => hands[o].splice(hands[o].indexOf(i), 1));
    melds[o].push({ t: type, tiles: [c, ...use].sort((a, b) => xqFace(a) - xqFace(b)), from });
    disc.pop();
    last = { s: o, c, meld: type, from };
    firstRound = false;
    turnI = P.indexOf(o);
    drewId = null;
    elig = []; claims = {};
    tok++; ctok++;
    beginAct();
  }
  function reveal() { return Object.fromEntries(P.map(s => [s, hands[s].slice()])); }
  function doWin(w, from) {
    phase = 'end'; tok++; ctok++;
    const tsumo = from == null, hand = tsumo ? hands[w].slice() : hands[w].concat(last.c), res = xqWin(hand, melds[w]), fans = res.fans.slice();
    const dealer = P[dealerI], isDealer = w === dealer;
    if (tsumo) {
      if (isDealer && drawn[w] === 0 && !melds[w].length) fans.push(['天胡', 6]);
      else if (!isDealer && drawn[w] === 1 && firstRound) fans.push(['地胡', 6]);
      else fans.push(['自摸', 2]);
      if (wall.length === 0) fans.push(['海底', 1]);
    } else if (!isDealer && drawn[w] === 0 && firstRound) fans.push(['人胡', 2]);
    if (ready[w] === 2) fans.push(['現聽', 2]); else if (ready[w] === 1) fans.push(['聽牌', 1]);
    const tai = fans.reduce((t, f) => t + f[1], 0), pts = 1 + tai;
    tot[w] += pts;
    syncScores();
    const hs = reveal();
    hs[w] = hand;
    H.bc({ t: 'g', e: 'win', rd, w, from, tsumo, tile: tsumo ? null : last.c, hand, set: res.set, pair: res.pair, fans, tai, pts, tot: { ...tot }, hands: hs, melds, order: P, dealer, again: isDealer });
    roundEnd(isDealer, 9500);
  }
  function drawRound() {
    phase = 'end'; tok++; ctok++;
    H.bc({ t: 'g', e: 'draw', rd, tot: { ...tot }, hands: reveal(), melds, order: P, dealer: P[dealerI], again: true });
    roundEnd(true, 6500); // 流局:莊家連莊
  }
  function roundEnd(keepDealer, ms) { // 每一局結束:等一下就下一局;房主可以按「結算」結束
    const my = ++tok;
    H.s.after(ms, () => { if (my === tok && !over) startRound(keepDealer); });
  }
  function settle() { over = true; tok++; ctok++; syncScores(); H.bc({ t: 'g', e: 'settled' }); H.s.after(900, H.finish); }

  return {
    start() { startRound(false); },
    input(slot, m) {
      if (over || !m) return;
      if (phase === 'end') {
        if (m.e === 'settle' && slot === NET.mySlot) settle(); // 只有開局的人(房主)可以結算
        return;
      }
      if (phase === 'act' && slot === P[turnI]) {
        if (m.e === 'win') { if (xqWin(hands[slot], melds[slot])) doWin(slot, null); return; }
        if (m.e === 'discard' && !ready[slot]) { const c = +m.c; if (hands[slot].includes(c) && c !== takenId) discardTile(slot, c, !!m.ready); }
      } else if (phase === 'claim') {
        if (['win', 'peng', 'chi', 'take', 'pass'].includes(m.e)) claimResp(slot, m.e);
      }
    },
    presence() {
      if (over) return;
      if (P.filter(H.online).length < 2) { over = true; tok++; ctok++; H.bc({ t: 'g', e: 'abort' }); H.s.after(1500, H.finish); return; }
      if (phase === 'claim') elig.filter(o => !H.online(o)).forEach(o => claimResp(o, 'pass'));
      else if (phase === 'act' && !H.online(P[turnI]) && autoFn) H.s.after(800, autoFn);
    },
  };
}

/* 自摸特效:全畫面金光放射 + 「自摸」大字砸下來 + 金色碎片 + 畫面震動 + 鑼聲;約 2.4 秒後自己消失(不擋操作) */
function zimoFx(root, mine, p) {
  const fx = el('div', 'zmfx' + (mine ? ' mine' : ''));
  const bits = Array.from({ length: mine ? 46 : 28 }, (_, i) => {
    const a = Math.random() * Math.PI * 2, d = 30 + Math.random() * 55;
    return `<i style="--x:${(Math.cos(a) * d).toFixed(1)}vmin;--y:${(Math.sin(a) * d).toFixed(1)}vmin;--r:${Math.round(Math.random() * 720 - 360)}deg;--d:${(0.25 + Math.random() * 0.35).toFixed(2)}s;--c:${['#ffd23f', '#ffb400', '#fff3b0', '#ff7a3d', '#e83b3b'][i % 5]}"></i>`;
  }).join('');
  fx.innerHTML = `<div class="zmflash"></div><div class="zmrays"></div><div class="zmring"></div><div class="zmbits">${bits}</div>
    <div class="zmchar">${p.full}</div>
    <div class="zmword"><span class="zmtxt"><em>自摸</em><b>自摸</b></span><small>${p.emoji} ${mine ? '你' : esc(p.name)}</small></div>`;
  root.appendChild(fx);
  root.classList.remove('zmshake'); void root.offsetWidth; root.classList.add('zmshake');
  beep(98, 0.9, 'sawtooth', 0.12); beep(65, 1.1, 'sine', 0.18); // 低沉的鑼
  [523, 659, 784, 1047, 1319].forEach((f, i) => beep(f, 0.28, 'triangle', 0.1, 0.25 + i * 0.07));
  if (mine) setTimeout(() => confetti(), 350);
  setTimeout(() => { fx.remove(); root.classList.remove('zmshake'); }, 2500);
}

function vXqmj(V) {
  const me = V.me, T = cdTable(V);
  let st = null, hand = [], drew = null, sel = null, replied = false, cl = null, voted = false;
  T.btns.innerHTML = `<button class="btn white sm xqpass">過</button><button class="btn orange sm xqchi">吃</button><button class="btn orange sm xqtake">吃牌</button><button class="btn orange sm xqpeng">碰</button><button class="btn blue sm xqready">聽牌</button><button class="btn green sm xqdiscard">打出這張</button><button class="btn red sm xqwin">胡!</button>`;
  const passB = $('.xqpass', T.btns), chiB = $('.xqchi', T.btns), takeB = $('.xqtake', T.btns), pengB = $('.xqpeng', T.btns), readyB = $('.xqready', T.btns), discB = $('.xqdiscard', T.btns), winB = $('.xqwin', T.btns);
  const who = s => (s === me ? '你' : esc(pinfo(s).name));
  const myMelds = () => (st && st.melds && st.melds[me]) || [];
  const myAct = () => st && st.phase === 'act' && st.turn === me;
  const claimMe = () => st && st.phase === 'claim' && st.elig.includes(me) && !replied && cl && cl.cid === st.cid ? cl : null;
  const idle = () => { [passB, chiB, takeB, pengB, readyB, discB, winB].forEach(b => { b.style.display = 'none'; }); T.info.innerHTML = ''; V.root.classList.remove('myturn'); }; // 局與局之間:按鈕收起來

  function render() {
    if (!st) return;
    const act = myAct(), claim = claimMe(), amReady = st.ready[me] > 0, ms = myMelds(), win = act ? xqWin(hand, ms) : null;
    const tk = act && st.last && st.last.meld === 'take' && st.last.s === me ? st.last.c : null; // 剛吃進來的牌:這一手不能打回去
    if (tk != null && sel === tk) sel = null;
    const w = T.hand.clientWidth || 340, cnt = Math.max(hand.length + (ms.length ? 3 : 0), 4);
    const tw = Math.max(36, Math.min(76, Math.floor((w - 12 - (cnt - 1) * 5) / cnt), Math.floor(T.budget() / 1.35)));
    const base = hand.filter(c => c !== drew).sort((a, b) => xqFace(a) - xqFace(b));
    const list = drew != null && hand.includes(drew) ? [...base, drew] : base;
    T.hand.innerHTML = `<div class="xqhand">${ms.map(m => `<span class="xqmeld">${m.tiles.map(c => xqTile(c, 'flat', `--tw:${tw}px`)).join('')}</span>`).join('')}${list.map(c => xqTile(c, (sel === c ? 'sel ' : '') + (c === drew ? 'drew ' : '') + (c === tk ? 'dim ' : '') + (act && !amReady ? 'tap' : ''), `--tw:${tw}px`)).join('')}</div>`;
    discB.style.display = act && !amReady ? '' : 'none';
    discB.disabled = sel == null;
    const canReady = act && !amReady && sel != null && xqWaits(hand.filter(c => c !== sel), ms).length > 0;
    readyB.style.display = canReady ? '' : 'none';
    readyB.textContent = st.dn[me] === 0 ? '現聽 +2台' : '聽牌 +1台';
    winB.style.display = win || (claim && claim.win) ? '' : 'none';
    winB.textContent = win ? '自摸!' : '胡!'; // 自己摸到的叫「自摸」,別人打出來的才叫「胡」
    winB.classList.toggle('pulse', !!(win || (claim && claim.win)));
    chiB.style.display = claim && claim.chi ? '' : 'none';
    pengB.style.display = claim && claim.peng ? '' : 'none';
    takeB.style.display = claim && claim.take ? '' : 'none';
    if (claim && claim.take) takeB.textContent = '吃牌 ' + xqName(claim.c);
    if (claim && claim.chi) chiB.textContent = '吃組 ' + xqName(claim.c) + claim.chi.map(xqName).join('');
    if (claim && claim.peng) pengB.textContent = '碰 ' + xqName(claim.c) + xqName(claim.c) + xqName(claim.c);
    passB.style.display = claim ? '' : 'none';
    passB.textContent = claim && st.order[(st.order.indexOf(st.last.s) + 1) % st.order.length] === me ? '不吃,摸牌' : '過';
    const dealer = st.dealer === me ? `<em class="xqdlr">莊${st.lian ? ' 連' + st.lian : ''}</em>` : '', rdy = amReady ? `<em class="xqrdy">${st.ready[me] === 2 ? '現聽' : '聽牌'}</em>` : '';
    let msg;
    if (claim) msg = `<b class="cdyou">${who(st.last.s)} 打出 ${xqName(claim.c)},你可以${[claim.win && '胡', claim.peng && '碰', claim.chi && '吃組', claim.take && '吃牌(換牌)'].filter(Boolean).join('、')}!</b>`;
    else if (act) msg = win ? `<b class="cdyou">可以自摸了!${win.fans.map(f => f[0]).join('、') || '平胡'}</b>` : amReady ? '聽牌中:自動摸打…' : `<b class="cdyou">輪到你!</b>${ms.length && st.last && st.last.s === me && st.last.meld ? '吃 / 碰之後,打出一張' : '選一張打出去'}${sel != null && canReady ? '(這樣打就能聽牌)' : ''}`;
    else if (st.phase === 'claim') msg = `${who(st.last.s)} 打出 <b>${xqName(st.last.c)}</b>…`;
    else msg = `等 ${esc(pinfo(st.turn).name)} 出牌…`;
    T.info.innerHTML = `<span class="xqme">${dealer}${rdy}<i>${st.tot[me]} 分</i></span>${msg}`;
    V.root.classList.toggle('myturn', !!(act || claim));
  }
  function renderBoard() {
    T.seats(st.order, me, st.counts, st.phase === 'act' ? st.turn : null, s => `<span class="xqmeta"><i>${st.tot[s]} 分</i>${st.dealer === s ? `<em class="xqdlr">莊${st.lian ? ' 連' + st.lian : ''}</em>` : ''}${st.ready[s] ? `<em class="xqrdy">${st.ready[s] === 2 ? '現聽' : '聽牌'}</em>` : ''}</span>${(st.melds[s] || []).map(m => `<span class="xqmeld on-seat">${m.tiles.map(c => xqTile(c, 'xs flat')).join('')}</span>`).join('')}`);
    const lastTxt = !st.last ? '' : st.last.meld ? `${pinfo(st.last.s).emoji} ${who(st.last.s)} <b class="xqcall">${{ chi: '吃組', peng: '碰', take: '吃牌' }[st.last.meld]}</b> 了 ${xqName(st.last.c)}` : `${pinfo(st.last.s).emoji} ${who(st.last.s)} 打出 <b>${xqName(st.last.c)}</b>`;
    T.mid.innerHTML = `<div class="xqhead">第 <b>${st.rd}</b> 局 · 牌山還有 <b>${st.wall}</b> 張</div>
      <div class="xqpool">${st.disc.length ? st.disc.map(([s, c], i) => xqTile(c, 'sm' + (i === st.disc.length - 1 && !(st.last && st.last.meld) ? ' last' : ''), `--pc:${pinfo(s).color}`)).join('') : '<span class="xqempty">還沒有人打牌</span>'}</div>
      ${lastTxt ? `<div class="cdwho${st.last.meld ? ' cov' : ''}">${lastTxt}</div>` : ''}`;
  }
  T.hand.addEventListener('pointerdown', e => {
    const k = e.target.closest('.xqt');
    if (!k || !k.dataset.c || !myAct() || st.ready[me]) return;
    const c = +k.dataset.c;
    if (st.last && st.last.meld === 'take' && st.last.s === me && c === st.last.c) { toast('剛吃進來的牌不能馬上打回去'); return; }
    sel = sel === c ? null : c;
    SFX.tap(); render();
  });
  const sendDiscard = rdy => {
    if (!myAct() || sel == null) return;
    V.send({ e: 'discard', c: sel, ready: rdy });
    sel = null;
    st = { ...st, phase: 'wait' };
    render();
  };
  const reply = what => { if (claimMe()) { V.send({ e: what }); replied = true; render(); } };
  discB.addEventListener('pointerdown', () => sendDiscard(false));
  readyB.addEventListener('pointerdown', () => sendDiscard(true));
  winB.addEventListener('pointerdown', () => {
    if (myAct() && xqWin(hand, myMelds())) { V.send({ e: 'win' }); st = { ...st, phase: 'wait' }; render(); } else reply('win');
  });
  chiB.addEventListener('pointerdown', () => reply('chi'));
  pengB.addEventListener('pointerdown', () => reply('peng'));
  takeB.addEventListener('pointerdown', () => reply('take'));
  passB.addEventListener('pointerdown', () => reply('pass'));
  T.msg.addEventListener('pointerdown', e => { // 結算面板上的「結算」按鈕(只有房主看得到,按了就結束)
    if (!e.target.closest('.xqsettle') || voted) return;
    voted = true;
    V.send({ e: 'settle' });
    const b = $('.xqsettle', T.msg);
    if (b) { b.disabled = true; b.textContent = '結算中…'; }
  });

  const standings = (tot, order) => `<div class="xqrank">${order.slice().sort((a, b) => tot[b] - tot[a]).map((s, k) => `<span class="${s === me ? 'me' : ''}"><em>${k + 1}</em>${pinfo(s).emoji} ${who(s)}<b>${tot[s]}</b></span>`).join('')}</div>`;
  const miniHands = (m, skip) => `<div class="xqhands">${m.order.filter(s => s !== skip).map(s => `<div><small>${pinfo(s).emoji} ${who(s)}</small><span>${(m.melds[s] || []).map(x => `<span class="xqmeld on-seat">${x.tiles.map(c => xqTile(c, 'xs flat')).join('')}</span>`).join('')}${m.hands[s].map(c => xqTile(c, 'xs')).join('')}</span></div>`).join('')}</div>`;
  const nextBox = (again, dealer) => `<div class="xqnext"><small>${again ? `莊家連莊!` : ''}下一局馬上開始…</small>${NET.role === 'host' ? '<button class="btn orange sm xqsettle">結算(結束遊戲)</button>' : '<small class="xqvote">房主可以按「結算」結束遊戲</small>'}</div>`;
  V.on = m => {
    if (m.e === 'hand') {
      hand = m.hand; drew = m.drew;
      if (sel != null && !hand.includes(sel)) sel = null;
      if (st && st.turn === me && st.phase === 'act' && sel == null && drew != null && !(st.last && st.last.meld === 'take')) sel = drew;
      render();
      return;
    }
    if (m.e === 'claim') { cl = m; if (st) render(); return; }
    if (m.e === 'deal') {
      st = null; sel = null; drew = null; cl = null; voted = false; idle();
      T.say(`<div class="big">🀄</div><b class="xqtitle">第 ${m.rd} 局</b><small>莊家:${pinfo(m.dealer).emoji} ${who(m.dealer)}${m.lian ? ` · 連莊 ${m.lian}` : ''}</small>`, 1800);
      SFX.join();
      return;
    }
    if (m.e === 'st') {
      const prev = st;
      st = m;
      if (!prev || prev.cid !== m.cid) replied = false;
      T.msg.classList.remove('on');
      if (m.last && (!prev || !prev.last || prev.last.c !== m.last.c || prev.disc.length !== m.disc.length || prev.last.meld !== m.last.meld)) beep(m.last.meld ? 700 : m.last.s === me ? 420 : 520, 0.07, 'triangle', 0.09);
      if (m.phase === 'act' && m.turn === me && (!prev || prev.turn !== me || prev.phase !== 'act')) { buzzTurn(); if (sel == null && drew != null && !(m.last && m.last.meld === 'take')) sel = drew; }
      else if (m.phase === 'claim' && m.elig.includes(me) && (!prev || prev.phase !== 'claim')) { buzzTurn(); }
      else if (m.phase === 'act' && m.turn !== me && prev && prev.turn !== m.turn && m.order.includes(me)) buzzOther();
      renderBoard(); render();
      return;
    }
    if (m.e === 'win') {
      st = null; idle();
      if (m.tsumo) zimoFx(V.root, m.w === me, pinfo(m.w));
      T.say(`<div class="winart">${pinfo(m.w).full}</div><b class="xqtitle">${m.tsumo ? (m.w === me ? '你自摸了!' : `${esc(pinfo(m.w).name)} 自摸!`) : m.w === me ? '你胡牌了!' : `${esc(pinfo(m.w).name)} 胡牌!`}</b>
        <small>${m.tsumo ? '自摸' : `${who(m.from)} 放槍`} · 第 ${m.rd} 局</small>
        <div class="xqwinhand">${m.set.map(c => xqTile(c, 'md' + (c === m.tile ? ' hit' : ''))).join('')}<i></i>${m.pair.map(c => xqTile(c, 'md' + (c === m.tile ? ' hit' : ''))).join('')}</div>
        <div class="xqfans">${m.fans.length ? m.fans.map(([n, t]) => `<span><b>${n}</b><i>${t} 台</i></span>`).join('') : '<span><b>平胡</b><i>0 台</i></span>'}</div>
        <div class="xqpts">底 1 + ${m.tai} 台 = <b>+${m.pts}</b> 分</div>
        ${standings(m.tot, m.order)}${miniHands(m, m.w)}${nextBox(m.again)}`);
      if (m.tsumo) { if (m.w === me) buzz([60, 40, 60, 40, 160]); } // 自摸的音效在 zimoFx 裡
      else if (m.w === me) { SFX.win(); confetti(); buzz([40, 40, 80]); } else SFX.bad();
      return;
    }
    if (m.e === 'draw') {
      st = null; idle();
      T.say(`<div class="big">🌫️</div><b class="xqtitle">流局</b><small>牌山摸完了,沒有人胡牌(第 ${m.rd} 局)</small>${standings(m.tot, m.order)}${miniHands(m, null)}${nextBox(true)}`);
      SFX.tick();
      return;
    }
    if (m.e === 'settled') { const v = $('.xqnext', T.msg); if (v) v.innerHTML = '<b>結算中…</b>'; return; }
    if (m.e === 'abort') T.say('<div class="big">👋</div><b class="xqtitle">對手都離開了</b>');
  };
  new ResizeObserver(() => { if (st && T.hand.isConnected) render(); }).observe(T.hand);
}

/* =========================================================
   圍籬笆 🐑(Slitherlink 數回:大家同時開始,拿到同一道題,比誰先把圍籬連成一個封閉的圈)
   點與點之間可以畫線:格子裡的數字 = 那一格四條邊中有線的邊數;線不能分岔、不能交叉,而且只能有一個圈
   題目由房主的手機產生:先隨機長出一個圈,再一個一個拿掉數字,拿掉之後如果還是只有一個解才真的拿掉(所以答案剛好只有一個)
   邊的編號:橫線 h(r,c) = r*n + c(r 是點的列 0..n、c 是欄 0..n-1);直線 v(r,c) = NH + r*(n+1) + c(r 0..n-1、c 0..n)
   ========================================================= */
const SL = {
  PRESETS: [{ n: '簡單', sizes: [4, 5, 5], keep: 0.58 }, { n: '普通', sizes: [5, 6, 7], keep: 0.46 }, { n: '困難', sizes: [6, 7, 8], keep: 0 }], // keep:最少留下幾成的數字(0 = 能拿的都拿掉)
  PTS: [3, 2, 1], PEN: 30, // 第 1 / 2 / 3 名得分,用提示一次加 30 秒
};
const slLimit = n => n * n * 9 + 60; // 每局時間(秒)
const slGeoms = {};
function slGeom(n) {
  if (slGeoms[n]) return slGeoms[n];
  const NH = (n + 1) * n, h = (r, c) => r * n + c, v = (r, c) => NH + r * (n + 1) + c, dot = (r, c) => r * (n + 1) + c;
  const cellE = [], dotE = [], ends = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) cellE.push([h(r, c), h(r + 1, c), v(r, c), v(r, c + 1)]); // 上、下、左、右
  for (let r = 0; r <= n; r++) for (let c = 0; c <= n; c++) {
    const es = [];
    if (c > 0) es.push(h(r, c - 1));
    if (c < n) es.push(h(r, c));
    if (r > 0) es.push(v(r - 1, c));
    if (r < n) es.push(v(r, c));
    dotE.push(es);
  }
  for (let r = 0; r <= n; r++) for (let c = 0; c < n; c++) ends[h(r, c)] = [dot(r, c), dot(r, c + 1)];
  for (let r = 0; r < n; r++) for (let c = 0; c <= n; c++) ends[v(r, c)] = [dot(r, c), dot(r + 1, c)];
  return (slGeoms[n] = { n, NH, NE: NH * 2, h, v, cellE, dotE, ends });
}
function slClosed(g, lines) { // 所有的線是不是剛好連成「一個」封閉的圈(每個點的線數是 0 或 2,而且連在一起)
  const deg = new Array((g.n + 1) * (g.n + 1)).fill(0);
  let total = 0, startE = -1;
  for (let e = 0; e < g.NE; e++) if (lines[e]) { total++; startE = e; deg[g.ends[e][0]]++; deg[g.ends[e][1]]++; }
  if (!total || deg.some(d => d !== 0 && d !== 2)) return false;
  const seen = new Set([startE]);
  let d = g.ends[startE][1], e = startE; // 沿著圈走一圈,看走得到幾條線
  for (let guard = 0; guard <= total; guard++) {
    const nx = g.dotE[d].find(x => lines[x] && x !== e);
    if (nx == null || nx === startE) break;
    seen.add(nx);
    d = g.ends[nx][0] === d ? g.ends[nx][1] : g.ends[nx][0];
    e = nx;
  }
  return seen.size === total;
}
function slCellCount(g, lines, i) { return g.cellE[i].reduce((t, e) => t + (lines[e] ? 1 : 0), 0); }
function slSolved(g, clues, lines) { // 數字全對、而且連成一個圈 = 解開了
  for (let i = 0; i < g.n * g.n; i++) if (clues[i] >= 0 && slCellCount(g, lines, i) !== clues[i]) return false;
  return slClosed(g, lines);
}
function slProp(g, clues, st) { // 推理:數字的線數、每個點的線數只能 0 或 2;推到沒有新的為止。矛盾回傳 false
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i < clues.length; i++) {
      const c = clues[i];
      if (c < 0) continue;
      const es = g.cellE[i];
      let y = 0, u = 0;
      for (const e of es) { if (st[e] === 1) y++; else if (st[e] < 0) u++; }
      if (y > c || y + u < c) return false;
      if (u && (y === c || y + u === c)) { const val = y === c ? 0 : 1; for (const e of es) if (st[e] < 0) st[e] = val; changed = true; }
    }
    for (const es of g.dotE) {
      let y = 0, u = 0;
      for (const e of es) { if (st[e] === 1) y++; else if (st[e] < 0) u++; }
      if (y > 2) return false;
      if (y === 2 && u) { for (const e of es) if (st[e] < 0) st[e] = 0; changed = true; }
      else if (y === 1 && u === 0) return false;
      else if (y === 1 && u === 1) { for (const e of es) if (st[e] < 0) st[e] = 1; changed = true; }
      else if (y === 0 && u === 1) { for (const e of es) if (st[e] < 0) st[e] = 0; changed = true; }
    }
  }
  return true;
}
function slCount(g, clues, limit, budget) { // 這組數字有幾個解(最多數到 limit);搜尋太久回傳 -1
  let nodes = 0, found = 0;
  const rec = st => {
    if (found >= limit || nodes > budget) return;
    nodes++;
    if (!slProp(g, clues, st)) return;
    let pick = -1, best = -1;
    for (let e = 0; e < g.NE; e++) {
      if (st[e] >= 0) continue;
      const sc = g.ends[e].reduce((t, d) => t + (g.dotE[d].some(x => st[x] === 1) ? 1 : 0), 0); // 優先接在已經有線的點上
      if (sc > best) { best = sc; pick = e; }
    }
    if (pick < 0) { if (slClosed(g, Array.from(st, x => x === 1))) found++; return; }
    const a = Int8Array.from(st); a[pick] = 1; rec(a);
    if (found >= limit || nodes > budget) return;
    const b = Int8Array.from(st); b[pick] = 0; rec(b);
  };
  rec(new Int8Array(g.NE).fill(-1));
  return nodes > budget ? -1 : found;
}
function slRegion(n) { // 隨機長出一塊「沒有洞、沒有只靠斜角相連」的區域,它的邊界就是一個圈
  const W = n + 2, cell = (r, c) => (r + 1) * W + (c + 1); // 外面多包一圈,方便檢查
  const ins = new Array(W * W).fill(false), target = Math.round(n * n * (0.45 + Math.random() * 0.15));
  const ok = (r, c) => {
    const i = cell(r, c);
    ins[i] = true;
    let good = true;
    for (const [dr, dc] of [[-1, -1], [-1, 0], [0, -1], [0, 0]]) { // 2x2 不能是斜對角的棋盤花紋
      const a = ins[(r + 1 + dr) * W + c + 1 + dc], b = ins[(r + 1 + dr) * W + c + 2 + dc], c2 = ins[(r + 2 + dr) * W + c + 1 + dc], d = ins[(r + 2 + dr) * W + c + 2 + dc];
      if (a === d && b === c2 && a !== b) good = false;
    }
    if (good) { // 外面(包含外圈)要全部連在一起,否則中間就有洞
      const seen = new Array(W * W).fill(false), q = [0];
      seen[0] = true;
      let cnt = 0;
      while (q.length) {
        const x = q.pop();
        cnt++;
        for (const y of [x - 1, x + 1, x - W, x + W]) {
          if (y < 0 || y >= W * W || seen[y] || ins[y]) continue;
          if ((x % W === 0 && y === x - 1) || (x % W === W - 1 && y === x + 1)) continue;
          seen[y] = true; q.push(y);
        }
      }
      const outside = ins.filter(x => !x).length;
      if (cnt !== outside) good = false;
    }
    if (!good) ins[i] = false;
    return good;
  };
  ok(rand(0, n - 1), rand(0, n - 1));
  let cnt = 1, tries = 0;
  while (cnt < target && tries++ < 4000) {
    const cands = [];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const i = cell(r, c);
      if (!ins[i] && (ins[i - 1] || ins[i + 1] || ins[i - W] || ins[i + W])) cands.push([r, c]);
    }
    if (!cands.length) break;
    const [r, c] = pick(cands);
    if (ok(r, c)) cnt++;
  }
  return (r, c) => r >= 0 && r < n && c >= 0 && c < n && ins[cell(r, c)]; // 這格在不在圈裡面
}
function slMake(n, keep) { // 做一道題:回傳 { cl: 數字字串('.' = 沒有數字), sol: 答案的邊('1' = 有線) }
  const g = slGeom(n);
  let last = null;
  for (let attempt = 0; attempt < 25; attempt++) {
    const inside = slRegion(n), lines = new Array(g.NE).fill(false);
    for (let r = 0; r <= n; r++) for (let c = 0; c < n; c++) lines[g.h(r, c)] = inside(r - 1, c) !== inside(r, c);
    for (let r = 0; r < n; r++) for (let c = 0; c <= n; c++) lines[g.v(r, c)] = inside(r, c - 1) !== inside(r, c);
    const clues = Array.from({ length: n * n }, (_, i) => slCellCount(g, lines, i));
    last = { clues: clues.slice(), lines };
    if (slCount(g, clues, 2, 6000) !== 1) continue; // 數字全留著都不是唯一解就重做
    const minKeep = Math.ceil(n * n * keep);
    let kept = n * n;
    for (const i of shuffle(clues.map((_, k) => k))) {
      if (kept <= minKeep) break;
      const old = clues[i];
      clues[i] = -1; kept--;
      if (slCount(g, clues, 2, 4000) !== 1) { clues[i] = old; kept++; } // 拿掉之後不是唯一解(或太難判斷),就把數字放回去
    }
    return { cl: clues.map(x => (x < 0 ? '.' : String(x))).join(''), sol: lines.map(x => (x ? '1' : '0')).join('') };
  }
  return { cl: last.clues.join(''), sol: last.lines.map(x => (x ? '1' : '0')).join('') };
}
const slParse = cl => Array.from(cl, ch => (ch === '.' ? -1 : +ch));

/* 圍籬笆的素材:Blender 算圖(tools/fence_scene.py);1 格 = 300 像素,欄杆 1.4 x 0.5 格、柱子 / 叉叉 0.5 格、木牌 1 格、小羊 1.4 格 */
const FENCE_IMG = Object.fromEntries(['board', 'rail_h', 'rail_v', 'post', 'x', 'clue', 'sheep'].map(k => [k, loadImg('assets/fence_' + k + '.webp')]));

function fenceOpts(d) { // 房主在說明畫面選難度(三局的棋盤大小),記在這支手機裡
  let pre = +store.get('fencePre', 1);
  if (![0, 1, 2].includes(pre)) pre = 1;
  NET.opts = NET.opts || {};
  const save = () => { NET.opts.fence = { pre }; store.set('fencePre', pre); };
  save();
  const box = el('div', 'schopt');
  const draw = () => {
    const P = SL.PRESETS[pre];
    box.innerHTML = `<div class="schopt-t">🐑 難度(共 ${P.sizes.length} 局)</div><div class="schrow"><div class="seg">${SL.PRESETS.map((p, i) => `<button data-p="${i}" class="${i === pre ? 'on' : ''}">${p.n}</button>`).join('')}</div></div>
      <small>${P.sizes.map(x => x + '×' + x).join(' → ')} · ${P.keep ? '數字比較多,比較好解' : '數字最少,要多推理'}</small>`;
  };
  draw();
  box.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    pre = +b.dataset.p; save(); draw(); SFX.tap();
  });
  $('.players', d).before(box);
}

function hFence(H) {
  const P = SL.PRESETS[H.opts && H.opts.pre != null ? H.opts.pre : 1] || SL.PRESETS[1], sizes = P.sizes, R = sizes.length;
  let round = 0, phase = 'idle', tok = 0, t0 = 0, g = null, clues = [];
  const tot = {}, ps = {};
  H.players.forEach(s => { tot[s] = 0; });
  function startRound() {
    round++;
    const n = sizes[round - 1], pz = slMake(n, P.keep);
    g = slGeom(n); clues = slParse(pz.cl);
    H.players.forEach(s => { ps[s] = { done: 0, ms: 0, hints: 0, quit: false, pct: 0 }; });
    phase = 'cd';
    H.bc({ t: 'g', e: 'prep', rd: round, R, n });
    H.countdown(() => {
      phase = 'play';
      t0 = Date.now();
      H.bc({ t: 'g', e: 'round', rd: round, R, n, cl: pz.cl, sol: pz.sol, T: slLimit(n), order: H.players });
      const my = ++tok;
      H.s.after(slLimit(n) * 1000, () => { if (my === tok && phase === 'play') endRound(); });
    });
  }
  const finishers = () => H.players.filter(s => ps[s].done).sort((a, b) => ps[a].ms - ps[b].ms);
  const allDone = () => H.active().every(s => ps[s].done || ps[s].quit);
  function endRound() {
    phase = 'rend'; tok++;
    const fin = finishers(), pts = {};
    fin.forEach((s, k) => { pts[s] = SL.PTS[k] || 1; tot[s] += pts[s]; });
    H.players.forEach(s => { H.scores[s] = tot[s]; });
    H.bc({ t: 'score', scores: H.scores });
    H.bc({ t: 'g', e: 'rend', rd: round, n: sizes[round - 1], fin, pts, tot, ms: Object.fromEntries(fin.map(s => [s, ps[s].ms])), pct: Object.fromEntries(H.players.map(s => [s, ps[s].pct])), last: round >= R });
    H.s.after(5200, () => (round >= R ? H.finish() : startRound()));
  }
  const soon = () => H.s.after(1100, () => { if (phase === 'play' && allDone()) endRound(); });
  return {
    start() { startRound(); },
    input(slot, m) {
      const p = ps[slot];
      if (phase !== 'play' || !p || p.done || p.quit) return;
      if (m.e === 'p') {
        const pct = Math.max(0, Math.min(99, Math.round(+m.pct) || 0));
        if (pct !== p.pct) { p.pct = pct; H.bc({ t: 'g', e: 'p', s: slot, pct }); }
      } else if (m.e === 'quit') {
        p.quit = true;
        H.bc({ t: 'g', e: 'quit', s: slot });
        if (allDone()) soon();
      } else if (m.e === 'done') { // 送來的答案要檢查過:數字全對、而且是一個圈
        const es = String(m.edges || '');
        if (es.length !== g.NE || !slSolved(g, clues, Array.from(es, x => x === '1'))) return;
        p.done = Date.now(); p.pct = 100;
        p.hints = Math.max(0, Math.min(30, Math.floor(+m.hints) || 0));
        p.ms = Math.max(1000, p.done - t0) + p.hints * SL.PEN * 1000; // 用提示每次加 30 秒
        H.bc({ t: 'g', e: 'fin', s: slot, rank: finishers().indexOf(slot) + 1, ms: p.ms, hints: p.hints });
        if (allDone()) soon();
      }
    },
    presence() { if (phase === 'play' && allDone()) endRound(); },
  };
}

const slTime = sec => { sec = Math.max(0, Math.floor(sec)); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); };

function vFence(V) {
  const me = V.me;
  let n = 5, g = slGeom(5), clues = [], sol = '', st = new Uint8Array(g.NE), live = false, solved = false, order = [], others = {}, t0 = 0, hints = 0, timerT = null, sendT = null;
  let undo = [], redo = [], flash = null, drag = null, rd = 1, R = 3, lastPct = -1, myMs = 0, inside = null;
  V.stage('<div class="schseats"></div>');
  V.pad.innerHTML = `
    <div class="slwrap">
      <div class="slhead"><span class="slround">第 1 局</span><span class="sltime">0:00</span></div>
      <div class="slboard"><canvas></canvas><div class="cover"></div></div>
      <div class="slbtns"><button class="btn white sm slundo">↩ 復原</button><button class="btn white sm slredo">↪ 重做</button><button class="btn white sm slclear">清除</button><button class="btn orange sm slhint">💡 提示</button><button class="btn white sm slquit">放棄</button></div>
    </div>`;
  const wrap = $('.slwrap', V.pad), board = $('.slboard', V.pad), cv = $('canvas', board), ctx = cv.getContext('2d'), cover = $('.cover', board);
  const roundEl = $('.slround', V.pad), timeEl = $('.sltime', V.pad), seatsEl = $('.schseats', V.root);
  const undoB = $('.slundo', V.pad), redoB = $('.slredo', V.pad), clearB = $('.slclear', V.pad), hintB = $('.slhint', V.pad), quitB = $('.slquit', V.pad);
  const who = s => (s === me ? '你' : esc(pinfo(s).name));
  let S = 300, M = 20, CS = 50, dpr = 1;
  const fit = () => {
    if (!board.isConnected) { ro.disconnect(); return; }
    const avail = wrap.clientHeight - $('.slhead', wrap).offsetHeight - $('.slbtns', wrap).offsetHeight - 22;
    const size = Math.max(180, Math.floor(Math.min(wrap.clientWidth, avail)));
    board.style.width = board.style.height = size + 'px';
    dpr = Math.min(2, window.devicePixelRatio || 1);
    S = cv.clientWidth || size - 6;
    cv.width = cv.height = Math.round(S * dpr);
    draw();
  };
  const ro = new ResizeObserver(fit);
  ro.observe(V.pad);
  Object.values(FENCE_IMG).forEach(im => { if (!im.complete) im.addEventListener('load', () => { if (board.isConnected) draw(); }); });

  const lines = () => Array.from(st, x => x === 1);
  const dotXY = d => [M + (d % (g.n + 1)) * CS, M + Math.floor(d / (g.n + 1)) * CS];
  function insideCells() { // 圈裡面的格子:從外面沿著沒有線的邊走不到的格子
    const out = new Array(n * n).fill(false), q = [];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      if ((r === 0 && st[g.h(0, c)] !== 1) || (r === n - 1 && st[g.h(n, c)] !== 1) || (c === 0 && st[g.v(r, 0)] !== 1) || (c === n - 1 && st[g.v(r, n)] !== 1)) { if (!out[r * n + c]) { out[r * n + c] = true; q.push([r, c]); } }
    }
    while (q.length) {
      const [r, c] = q.pop();
      [[r - 1, c, g.h(r, c)], [r + 1, c, g.h(r + 1, c)], [r, c - 1, g.v(r, c)], [r, c + 1, g.v(r, c + 1)]].forEach(([rr, cc, e]) => {
        if (rr < 0 || rr >= n || cc < 0 || cc >= n || out[rr * n + cc] || st[e] === 1) return;
        out[rr * n + cc] = true; q.push([rr, cc]);
      });
    }
    return out.map(x => !x);
  }
  const ok = im => im.complete && im.naturalWidth > 0;
  function draw() {
    if (!S) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, S, S);
    M = S * 0.095; CS = (S - M * 2) / n;
    const ln = lines(), now = performance.now(), I = FENCE_IMG, cx = c => M + c * CS, cy = r => M + r * CS;
    if (ok(I.board)) ctx.drawImage(I.board, 0, 0, S, S);
    else { ctx.fillStyle = '#8fcc58'; ctx.fillRect(0, 0, S, S); } // 素材還沒載入完先用純色
    if (solved && inside) { // 解開了:圈裡面的草地變亮
      ctx.fillStyle = 'rgba(214,255,140,.42)';
      inside.forEach((on, i) => { if (on) ctx.fillRect(cx(i % n) - 0.5, cy(Math.floor(i / n)) - 0.5, CS + 1, CS + 1); });
    }
    // 每個點:地上的一個小洞(有線經過的點,後面會蓋上圍籬柱)
    for (let d = 0; d < (n + 1) * (n + 1); d++) {
      const [x, y] = dotXY(d), r = CS * 0.075;
      ctx.fillStyle = 'rgba(40,24,8,.55)'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,230,.35)'; ctx.beginPath(); ctx.arc(x + r * 0.25, y + r * 0.3, r * 0.95, 0.2, Math.PI * 0.95); ctx.lineWidth = Math.max(1, r * 0.3); ctx.strokeStyle = 'rgba(255,255,230,.35)'; ctx.stroke();
    }
    // 數字木牌 + 數字
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `900 ${Math.round(CS * 0.5)}px Fredoka, "Chiron GoRound TC", sans-serif`;
    for (let i = 0; i < n * n; i++) {
      if (clues[i] < 0) continue;
      const px = cx(i % n + 0.5), py = cy(Math.floor(i / n) + 0.5), cnt = slCellCount(g, ln, i);
      if (ok(I.clue)) ctx.drawImage(I.clue, px - CS * 0.5, py - CS * 0.5, CS, CS);
      ctx.fillStyle = cnt === clues[i] ? '#168a3f' : cnt > clues[i] ? '#d8322e' : '#6b4320';
      ctx.fillText(String(clues[i]), px, py + CS * 0.03);
    }
    // X(這裡沒有線):紅漆的木條
    for (let e = 0; e < g.NE; e++) {
      if (st[e] !== 2) continue;
      const [a, b] = g.ends[e].map(dotXY), x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2;
      if (ok(I.x)) ctx.drawImage(I.x, x - CS * 0.25, y - CS * 0.25, CS * 0.5, CS * 0.5);
      else { ctx.strokeStyle = '#c9553d'; ctx.lineWidth = Math.max(2, CS * 0.06); ctx.beginPath(); ctx.moveTo(x - CS * .1, y - CS * .1); ctx.lineTo(x + CS * .1, y + CS * .1); ctx.moveTo(x + CS * .1, y - CS * .1); ctx.lineTo(x - CS * .1, y + CS * .1); ctx.stroke(); }
    }
    // 木欄杆(橫的 / 直的)
    const bad = flash && now < flash.until ? new Set(flash.es) : null, deg = new Array((n + 1) * (n + 1)).fill(0);
    ctx.lineCap = 'round';
    for (let e = 0; e < g.NE; e++) {
      const isBad = bad && bad.has(e);
      if (st[e] !== 1 && !(isBad && flash.good)) continue;
      const [a, b] = g.ends[e].map(dotXY), x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2, horiz = e < g.NH;
      if (st[e] === 1) { deg[g.ends[e][0]]++; deg[g.ends[e][1]]++; }
      const im = horiz ? I.rail_h : I.rail_v;
      if (ok(im)) { if (horiz) ctx.drawImage(im, x - CS * 0.7, y - CS * 0.25, CS * 1.4, CS * 0.5); else ctx.drawImage(im, x - CS * 0.25, y - CS * 0.7, CS * 0.5, CS * 1.4); }
      else { ctx.strokeStyle = '#8a5226'; ctx.lineWidth = CS * 0.17; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
      if (isBad) { // 提示:畫錯的線染紅、可以畫的線染綠(一下子就消失)
        ctx.save(); ctx.globalAlpha = 0.6; ctx.strokeStyle = flash.good ? '#38e07a' : '#ff2d2d'; ctx.lineWidth = CS * 0.2;
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.restore();
      }
    }
    if (bad && !flash.good) { // 錯的 X 也標紅
      bad.forEach(e => { if (st[e] === 2) { const [a, b] = g.ends[e].map(dotXY), x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2; ctx.save(); ctx.globalAlpha = 0.65; ctx.fillStyle = '#ff2d2d'; ctx.beginPath(); ctx.arc(x, y, CS * 0.2, 0, Math.PI * 2); ctx.fill(); ctx.restore(); } });
    }
    // 圍籬柱:有線經過的點
    for (let d = 0; d < deg.length; d++) {
      if (!deg[d]) continue;
      const [x, y] = dotXY(d);
      if (ok(I.post)) ctx.drawImage(I.post, x - CS * 0.25, y - CS * 0.25, CS * 0.5, CS * 0.5);
      else { ctx.fillStyle = '#6e4320'; ctx.beginPath(); ctx.arc(x, y, CS * 0.1, 0, Math.PI * 2); ctx.fill(); }
    }
    if (solved && inside && ok(I.sheep)) { // 小羊跑出來(固定位置,依序排在圈裡面沒有木牌的格子)
      let k = 0;
      inside.forEach((on, i) => {
        if (!on || clues[i] >= 0 || (i * 7 + 3) % 5 >= 3 || k >= 8) return;
        const px = cx(i % n + 0.5), py = cy(Math.floor(i / n) + 0.5), sz = CS * 1.05;
        ctx.save(); ctx.translate(px, py - CS * 0.05); if (k % 2) ctx.scale(-1, 1);
        ctx.drawImage(I.sheep, -sz / 2, -sz / 2, sz, sz); ctx.restore();
        k++;
      });
    }
  }
  function hit(ev) { // 手指 / 滑鼠最靠近哪一條邊(離太遠就沒有)
    const rect = cv.getBoundingClientRect(), gx = (ev.clientX - rect.left - M) / CS, gy = (ev.clientY - rect.top - M) / CS;
    const rr = Math.round(gy), cc = Math.floor(gx), rc = Math.floor(gy), cr = Math.round(gx);
    const dh = cc >= 0 && cc < n && rr >= 0 && rr <= n ? Math.abs(gy - rr) : 9, dv = rc >= 0 && rc < n && cr >= 0 && cr <= n ? Math.abs(gx - cr) : 9;
    if (Math.min(dh, dv) > 0.36) return null;
    return dh <= dv ? g.h(rr, cc) : g.v(rc, cr);
  }
  const setEdge = (e, val, batch) => { if (st[e] === val) return; batch.push([e, st[e], val]); st[e] = val; };
  const afterChange = () => {
    solved = live && slSolved(g, clues, lines());
    sendPct();
    updBtns();
    if (solved) win(); else draw();
  };
  function pct() { // 畫對的線 - 畫錯的線,佔全部該畫的線的幾成
    let ok = 0, bad = 0, total = 0;
    for (let e = 0; e < g.NE; e++) { if (sol[e] === '1') total++; if (st[e] === 1) { if (sol[e] === '1') ok++; else bad++; } }
    return total ? Math.max(0, Math.min(99, Math.round(100 * (ok - bad) / total))) : 0;
  }
  function sendPct(now) {
    const p = pct();
    if (p === lastPct) return;
    others[me] = { ...(others[me] || {}), pct: p };
    renderSeats();
    clearTimeout(sendT);
    sendT = setTimeout(() => { if (live) { lastPct = p; V.send({ e: 'p', pct: p }); } }, now ? 0 : 700);
  }
  function updBtns() {
    undoB.disabled = !live || !undo.length; redoB.disabled = !live || !redo.length;
    clearB.disabled = !live || !st.some(x => x); hintB.disabled = !live; quitB.disabled = !live;
  }
  function win() {
    live = false; inside = insideCells();
    clearTimeout(timerT);
    V.send({ e: 'done', edges: Array.from(st, x => (x === 1 ? '1' : '0')).join(''), hints });
    SFX.good(); buzz([30, 30, 60]);
    draw();
  }
  const timeNow = () => (performance.now() - t0) / 1000 + hints * SL.PEN;
  const tick = () => { timeEl.textContent = slTime(timeNow()); };
  function doHint() {
    if (!live || solved) return;
    const wrong = [];
    for (let e = 0; e < g.NE; e++) if ((st[e] === 1 && sol[e] === '0') || (st[e] === 2 && sol[e] === '1')) wrong.push(e);
    hints++;
    if (wrong.length) flash = { es: wrong, until: performance.now() + 1800, good: false };
    else {
      const need = [];
      for (let e = 0; e < g.NE; e++) if (sol[e] === '1' && st[e] !== 1) need.push(e);
      if (need.length) { const e = pick(need), batch = []; setEdge(e, 1, batch); undo.push(batch); redo = []; flash = { es: [e], until: performance.now() + 1200, good: true }; }
    }
    toast('提示用了 ' + hints + ' 次(+' + hints * SL.PEN + ' 秒)');
    tick(); afterChange();
    setTimeout(draw, 1850);
  }
  function renderSeats() {
    seatsEl.innerHTML = order.map(s => {
      const p = pinfo(s), o = others[s] || { pct: 0 };
      const tag = o.done ? `<em class="fwin">${['🥇', '🥈', '🥉', '🎀'][o.done - 1]}</em>` : o.quit ? '<em class="fwin">🏳️</em>' : '';
      return `<div class="fseat${s === me ? ' me' : ''}${p.online ? '' : ' off'}" data-s="${s}" style="--pc:${p.color}">
        <span class="fnm">${p.emoji}<b>${who(s)}</b></span>${tag}
        <span class="fpg"><i style="width:${o.done ? 100 : o.pct || 0}%"></i></span><small>${o.done ? slTime(o.ms / 1000) : o.quit ? '放棄' : (o.pct || 0) + '%'}</small></div>`;
    }).join('');
  }
  // 手指 / 滑鼠:點一下 線 → X → 空白;按住拖曳一次畫很多條(從已經有線的邊開始拖 = 橡皮擦);右鍵放 X
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('pointerdown', e => {
    if (!live || solved) return;
    e.preventDefault();
    const ed = hit(e);
    if (e.button === 2) { if (ed != null) { const b = []; setEdge(ed, st[ed] === 2 ? 0 : 2, b); undo.push(b); redo = []; afterChange(); } return; }
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    drag = { id: e.pointerId, first: ed, last: ed, moved: false, erase: ed != null && st[ed] === 1, batch: [] };
  });
  cv.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const ed = hit(e);
    if (ed == null || ed === drag.last) return;
    const apply = x => { if (drag.erase) { if (st[x] === 1) setEdge(x, 0, drag.batch); } else if (st[x] !== 1) setEdge(x, 1, drag.batch); };
    if (!drag.moved && drag.first != null) apply(drag.first);
    drag.moved = true; drag.last = ed;
    apply(ed);
    draw();
  });
  const up = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    if (!d.moved && d.first != null) setEdge(d.first, (st[d.first] + 1) % 3, d.batch);
    if (d.batch.length) { undo.push(d.batch); redo = []; SFX.tap(); }
    afterChange();
  };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);
  const apply = (batch, back) => { batch.forEach(([e, o, nw]) => { st[e] = back ? o : nw; }); afterChange(); };
  undoB.addEventListener('click', () => { if (!live || !undo.length) return; const b = undo.pop(); redo.push(b); apply(b.slice().reverse(), true); });
  redoB.addEventListener('click', () => { if (!live || !redo.length) return; const b = redo.pop(); undo.push(b); apply(b, false); });
  clearB.addEventListener('click', () => { if (!live) return; const b = []; for (let e = 0; e < g.NE; e++) if (st[e]) setEdge(e, 0, b); if (b.length) { undo.push(b); redo = []; afterChange(); } });
  hintB.addEventListener('click', doHint);
  quitB.addEventListener('click', () => { if (!live || !confirm('放棄這一局?這局就沒有分數喔')) return; live = false; clearTimeout(timerT); V.send({ e: 'quit' }); updBtns(); cover.innerHTML = '<div class="big">🏳️</div><div>你放棄了這一局</div><div class="small">等其他人…</div>'; cover.classList.add('on'); });

  V.countdown = k => { // 倒數顯示在棋盤上(先蓋住,不能偷看題目)
    cover.innerHTML = cdHTML(k);
    cover.classList.add('on');
    if (k > 0) SFX.tick(); else SFX.go();
  };
  V.on = m => {
    if (m.e === 'prep') {
      n = m.n; g = slGeom(n); rd = m.rd; R = m.R; live = false; solved = false; inside = null; clues = new Array(n * n).fill(-1); sol = ''; st = new Uint8Array(g.NE); undo = []; redo = []; hints = 0; lastPct = -1;
      clearInterval(timerT);
      roundEl.textContent = `第 ${rd} / ${R} 局 · ${n}×${n}`; timeEl.textContent = '0:00';
      cover.innerHTML = `<div class="big">🐑</div><div>第 ${rd} / ${R} 局 · ${n}×${n}</div><div class="small">把點連成一個封閉的圍籬圈<br>格子裡的數字 = 那一格四條邊有幾條線</div>`;
      cover.classList.add('on');
      updBtns(); draw();
    } else if (m.e === 'round') {
      n = m.n; g = slGeom(n); clues = slParse(m.cl); sol = m.sol; st = new Uint8Array(g.NE); order = m.order; others = {}; undo = []; redo = []; hints = 0; solved = false; inside = null; lastPct = -1;
      order.forEach(s => { others[s] = { pct: 0 }; });
      live = order.includes(me);
      cover.classList.remove('on');
      t0 = performance.now();
      clearInterval(timerT);
      timerT = setInterval(() => { if (!board.isConnected) return clearInterval(timerT); if (live) tick(); }, 500);
      renderSeats(); fit(); updBtns();
      if (!live) toast('觀戰中');
    } else if (m.e === 'p') {
      if (m.s !== me) { (others[m.s] = others[m.s] || {}).pct = m.pct; renderSeats(); }
    } else if (m.e === 'quit') {
      (others[m.s] = others[m.s] || {}).quit = true; renderSeats();
    } else if (m.e === 'fin') {
      const o = others[m.s] || (others[m.s] = {});
      o.done = m.rank; o.ms = m.ms;
      if (m.s === me) {
        myMs = m.ms; live = false; clearInterval(timerT); timeEl.textContent = slTime(m.ms / 1000);
        const nb = recBest('fence', Math.round(m.ms), false, n);
        cover.innerHTML = `<div class="big">🐑</div><div>完成!目前第 ${m.rank} 名${nb ? ' · 🏆 新紀錄!' : ''}</div><div class="small">${slTime(m.ms / 1000)}${m.hints ? `(含提示 ${m.hints} 次 +${m.hints * SL.PEN} 秒)` : ''}</div><div class="small">等其他人…</div>`;
        setTimeout(() => cover.classList.add('on'), 1400); // 先看一下小羊跑出來
        if (m.rank === 1) SFX.win();
      } else if (live) beep(990, 0.1, 'sine', 0.1);
      renderSeats(); updBtns();
    } else if (m.e === 'rend') {
      live = false; clearInterval(timerT); updBtns();
      const rows = Object.keys(m.tot).map(Number).sort((a, b) => m.tot[b] - m.tot[a]).map(s => {
        const k = m.fin.indexOf(s);
        return `<span>${k >= 0 ? ['🥇', '🥈', '🥉', '🎀'][k] : '💤'} ${pinfo(s).emoji} ${who(s)} <small>${k >= 0 ? slTime(m.ms[s] / 1000) : `進度 ${m.pct[s]}%`}</small> <b>${k >= 0 ? `+${m.pts[s]}` : '+0'}</b><i>共 ${m.tot[s]} 分</i></span>`;
      }).join('');
      cover.innerHTML = `<div class="small">第 ${m.rd} 局結果</div><div class="ffinal">${rows}</div><div class="small">${m.last ? '比賽結束!' : '下一局馬上開始…'}</div>`;
      cover.classList.add('on');
    }
  };
  fit();
}

/* =========================================================
   紙牌接龍 🂡(Klondike 克朗代克:大家拿到同一副牌,各自玩,比誰先完成;時間到比誰放進基礎區的牌多)
   牌:0~51,花色 = 牌號 / 13(0 ♠、1 ♥、2 ♦、3 ♣),點數 = 牌號 % 13 + 1(A = 1、K = 13)
   牌陣:7 列,第 i 列 i+1 張,每列最上面一張翻開;備用牌堆 24 張(最上面一張 = 陣列的最後一張)
   牌列裡面往下接「紅黑交錯、點數少 1」,空列只能放 K;基礎區每個花色一堆,A → K 依序放
   備用牌堆翻完了可以把廢牌堆整疊翻回去,次數不限;一次翻 1 張或 3 張(只能用最上面那張)
   ========================================================= */
const SOL = { MINS: [3, 5, 10], BONUS: [3, 2, 1] }; // 時間(分鐘)、第 1 / 2 / 3 個完成的人加的分數
const solRank = c => c % 13 + 1, solSuit = c => Math.floor(c / 13), solRed = c => solSuit(c) === 1 || solSuit(c) === 2;
function solDeal(seed) { // 用種子發牌:大家拿到一模一樣的牌
  const rng = towerRng(seed), deck = [...Array(52).keys()];
  for (let i = 51; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  const tab = [];
  let k = 0;
  for (let col = 0; col < 7; col++) { const cards = []; for (let i = 0; i <= col; i++) cards.push({ c: deck[k++], up: i === col }); tab.push(cards); }
  return { stock: deck.slice(k), waste: [], found: [[], [], [], []], tab };
}
const solCopy = s => JSON.parse(JSON.stringify(s));
const solFoundCount = s => s.found.reduce((t, f) => t + f.length, 0);
const solCanFound = (s, c) => s.found[solSuit(c)].length === solRank(c) - 1;
function solCanTab(s, col, c) { // c 這張牌(連同它上面的牌)能不能放到第 col 列
  const t = s.tab[col];
  if (!t.length) return solRank(c) === 13;
  const top = t[t.length - 1];
  return top.up && solRed(top.c) !== solRed(c) && solRank(top.c) === solRank(c) + 1;
}
function solCards(s, from) { // 這個來源會拿起哪幾張牌(沒辦法拿回 [])
  if (from.k === 'w') return s.waste.length ? [s.waste[s.waste.length - 1]] : [];
  if (from.k === 'f') { const f = s.found[from.su]; return f.length ? [f[f.length - 1]] : []; }
  const t = s.tab[from.col];
  if (from.idx >= t.length || !t[from.idx].up) return [];
  return t.slice(from.idx).map(x => x.c);
}
function solCan(s, from, to) { // from:{k:'w'} / {k:'f',su} / {k:'t',col,idx};to:{k:'f'} / {k:'t',col}
  const cards = solCards(s, from);
  if (!cards.length) return false;
  if (to.k === 'f') return cards.length === 1 && solCanFound(s, cards[0]) && from.k !== 'f';
  if (from.k === 't' && from.col === to.col) return false;
  return solCanTab(s, to.col, cards[0]);
}
function solApply(s, from, to) { // 直接改這個狀態(要復原的話,先自己 solCopy 存起來)
  let cards;
  if (from.k === 'w') cards = [s.waste.pop()];
  else if (from.k === 'f') cards = [s.found[from.su].pop()];
  else { const t = s.tab[from.col]; cards = t.splice(from.idx).map(x => x.c); if (t.length) t[t.length - 1].up = true; }
  if (to.k === 'f') s.found[solSuit(cards[0])].push(cards[0]);
  else s.tab[to.col].push(...cards.map(c => ({ c, up: true })));
}
function solDraw(s, n) { // 翻備用牌堆:一次 n 張;翻完了就把廢牌堆整疊翻回去(次數不限)。回傳有沒有動作
  if (s.stock.length) { for (let i = 0; i < n && s.stock.length; i++) s.waste.push(s.stock.pop()); return true; }
  if (s.waste.length) { s.stock = s.waste.reverse(); s.waste = []; return true; }
  return false;
}
function solAutoReady(s) { return !s.stock.length && !s.waste.length && s.tab.every(t => t.every(x => x.up)); } // 牌都翻開了、沒有備用牌:可以一鍵自動完成
function solAutoStep(s) { // 自動完成的一步:找一張能放進基礎區的牌放進去;沒有回傳 false
  for (let col = 0; col < 7; col++) {
    const t = s.tab[col];
    if (t.length && solCanFound(s, t[t.length - 1].c)) { solApply(s, { k: 't', col, idx: t.length - 1 }, { k: 'f' }); return true; }
  }
  if (s.waste.length && solCanFound(s, s.waste[s.waste.length - 1])) { solApply(s, { k: 'w' }, { k: 'f' }); return true; }
  return false;
}
function solHint(s) { // 提示:先看能不能放進基礎區,再看能翻開蓋著的牌,再看廢牌堆的牌,再看能清空牌列,最後建議翻牌;回傳 {from,to} / {draw:true} / null
  const firstUp = col => s.tab[col].findIndex(x => x.up);
  const tops = [];
  for (let col = 0; col < 7; col++) if (s.tab[col].length) tops.push({ k: 't', col, idx: s.tab[col].length - 1 });
  if (s.waste.length) tops.push({ k: 'w' });
  for (const f of tops) if (solCan(s, f, { k: 'f' })) return { from: f, to: { k: 'f' } };
  for (let col = 0; col < 7; col++) { // 把整串翻開的牌搬走,下面蓋著的牌就能翻開
    const idx = firstUp(col);
    if (idx > 0) for (let to = 0; to < 7; to++) if (solCan(s, { k: 't', col, idx }, { k: 't', col: to })) return { from: { k: 't', col, idx }, to: { k: 't', col: to } };
  }
  if (s.waste.length) for (let to = 0; to < 7; to++) if (solCan(s, { k: 'w' }, { k: 't', col: to })) return { from: { k: 'w' }, to: { k: 't', col: to } };
  for (let col = 0; col < 7; col++) { // 把整列搬到別列,空出一列(K 已經在最底下的不算)
    if (s.tab[col].length && firstUp(col) === 0 && solRank(s.tab[col][0].c) !== 13) {
      for (let to = 0; to < 7; to++) if (s.tab[to].length && solCan(s, { k: 't', col, idx: 0 }, { k: 't', col: to })) return { from: { k: 't', col, idx: 0 }, to: { k: 't', col: to } };
    }
  }
  if (s.stock.length || s.waste.length) return { draw: true };
  return null;
}

function solOpts(d) { // 房主在說明畫面選「一次翻幾張」和比賽時間,記在這支手機裡
  let draw = +store.get('solDraw', 1) === 3 ? 3 : 1, min = +store.get('solMin', 5);
  if (!SOL.MINS.includes(min)) min = 5;
  NET.opts = NET.opts || {};
  const save = () => { NET.opts.solitaire = { draw, min }; store.set('solDraw', draw); store.set('solMin', min); };
  save();
  const box = el('div', 'schopt');
  const paint = () => {
    box.innerHTML = `<div class="schopt-t">♠️ 接龍設定</div>
      <div class="schrow"><b>翻牌</b><div class="seg">${[1, 3].map(x => `<button data-d="${x}" class="${x === draw ? 'on' : ''}">一次 ${x} 張</button>`).join('')}</div></div>
      <div class="schrow"><b>時間</b><div class="seg">${SOL.MINS.map(x => `<button data-m="${x}" class="${x === min ? 'on' : ''}">${x} 分鐘</button>`).join('')}</div></div>
      <small>${draw === 1 ? '一次翻 1 張:比較容易' : '一次翻 3 張:只能用最上面那張,比較難'}</small>`;
  };
  paint();
  box.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.d) draw = +b.dataset.d; else min = +b.dataset.m;
    save(); paint(); SFX.tap();
  });
  $('.players', d).before(box);
}

function hSolitaire(H) {
  const o = H.opts || {}, draw = o.draw === 3 ? 3 : 1, T = (SOL.MINS.includes(o.min) ? o.min : 5) * 60;
  let phase = 'idle', t0 = 0, tok = 0;
  const ps = {};
  H.players.forEach(s => { ps[s] = { f: 0, done: false, ms: 0, quit: false }; });
  const allDone = () => H.active().every(s => ps[s].done || ps[s].quit);
  const fins = () => H.players.filter(s => ps[s].done).sort((a, b) => ps[a].ms - ps[b].ms);
  function end(reason) {
    if (phase === 'end') return;
    phase = 'end'; tok++;
    const fin = fins();
    H.players.forEach(s => { const k = fin.indexOf(s); H.scores[s] = ps[s].f + (k >= 0 ? SOL.BONUS[k] || 1 : 0); }); // 放進基礎區的張數 + 完成的人依先後加分
    const rows = H.players.slice().sort((a, b) => H.scores[b] - H.scores[a] || ps[a].ms - ps[b].ms).map(s => ({ s, f: ps[s].f, done: ps[s].done, ms: ps[s].ms, sc: H.scores[s], quit: ps[s].quit }));
    H.bc({ t: 'score', scores: H.scores });
    H.bc({ t: 'g', e: 'over', reason, rows });
    H.s.after(5200, H.finish);
  }
  return {
    start() {
      H.bc({ t: 'g', e: 'prep', order: H.players, draw, T });
      H.s.after(2200, () => H.countdown(() => {
        phase = 'play';
        t0 = Date.now();
        H.bc({ t: 'g', e: 'go', seed: rand(1, 1e9), draw, T, order: H.players });
        const my = ++tok;
        H.s.after(T * 1000, () => { if (my === tok && phase === 'play') end('time'); });
      }));
    },
    input(slot, m) {
      const p = ps[slot];
      if (phase !== 'play' || !p || p.done || p.quit) return;
      if (m.e === 'p') {
        const f = Math.max(0, Math.min(51, Math.floor(+m.f) || 0));
        if (f === p.f) return;
        p.f = f; H.scores[slot] = f;
        H.bc({ t: 'g', e: 'p', s: slot, f });
        H.bc({ t: 'score', scores: H.scores });
      } else if (m.e === 'quit') {
        p.quit = true;
        H.bc({ t: 'g', e: 'quit', s: slot });
        if (allDone()) H.s.after(900, () => end('all'));
      } else if (m.e === 'done') {
        p.done = true; p.f = 52; p.ms = Math.max(1000, Date.now() - t0);
        H.scores[slot] = 52;
        H.bc({ t: 'g', e: 'fin', s: slot, rank: fins().indexOf(slot) + 1, ms: p.ms, moves: Math.floor(+m.moves) || 0 });
        H.bc({ t: 'score', scores: H.scores });
        if (allDone()) H.s.after(1800, () => end('all'));
      }
    },
    presence() { if (phase === 'play' && allDone()) end('all'); },
  };
}

function vSolitaire(V) {
  const me = V.me;
  let live = false, st = solDeal(1), hist = [], draw = 1, T = 300, t0 = 0, order = [], others = {}, moves = 0, timerT = null, sentF = -1, hintT = null, down = null, dragEls = [], autoT = null;
  V.stage('<div class="schseats"></div>');
  V.pad.innerHTML = `
    <div class="solwrap">
      <div class="solhead"><span class="solinfo">♠ <b>0</b> / 52</span><span class="solmoves">步數 <b>0</b></span><span class="soltime">0:00</span></div>
      <div class="solboard"><div class="solslots"></div><div class="solcards"></div><div class="cover"></div></div>
      <div class="solbtns"><button class="btn white sm solundo">↩ 復原</button><button class="btn orange sm solhint">💡 提示</button><button class="btn green sm solauto">⚡ 自動完成</button><button class="btn white sm solquit">放棄</button></div>
    </div>`;
  const board = $('.solboard', V.pad), slotsEl = $('.solslots', V.pad), cardsEl = $('.solcards', V.pad), cover = $('.cover', board), seatsEl = $('.schseats', V.root);
  const foundEl = $('.solinfo b', V.pad), movesEl = $('.solmoves b', V.pad), timeEl = $('.soltime', V.pad);
  const undoB = $('.solundo', V.pad), hintB = $('.solhint', V.pad), autoB = $('.solauto', V.pad), quitB = $('.solquit', V.pad);
  const who = s => (s === me ? '你' : esc(pinfo(s).name));
  const els = {};
  for (let c = 0; c < 52; c++) { const d = el('div', 'solc dn', heartCard(c)); d.dataset.c = c; cardsEl.appendChild(d); els[c] = d; }
  const slotEls = {
    stock: el('div', 'solslot stock', '<i>↻</i>'),
    found: [0, 1, 2, 3].map(su => el('div', 'solslot found', `<i class="${su === 1 || su === 2 ? 'red' : ''}">${HEART_SUIT[su]}</i>`)),
    tab: Array.from({ length: 7 }, () => el('div', 'solslot tab', '<i>K</i>')),
  };
  slotsEl.append(slotEls.stock, ...slotEls.found, ...slotEls.tab);
  let CW = 46, GAP = 4, X0 = 0, TOPY = 2, TABY = 80, DN = 9, UP = 17;
  const colX = i => X0 + i * (CW + GAP), CH = () => CW * 1.4;

  function layout() { // 依畫面大小算每張牌的大小和位置
    const W = board.clientWidth, H = board.clientHeight;
    if (!W || !H) return;
    GAP = Math.max(3, Math.round(W * 0.012));
    CW = Math.floor((W - GAP * 6 - 6) / 7);
    X0 = Math.round((W - (CW * 7 + GAP * 6)) / 2);
    TOPY = 2; TABY = Math.round(TOPY + CH() + Math.max(8, CW * 0.2));
    DN = CW * 0.27; UP = CW * 0.52; // 先用寬鬆的間距,最長的一列放不下才縮
    const avail = H - TABY - CH() - 4; // 最長的一列也要放得下
    const need = Math.max(...st.tab.map(t => t.reduce((s, x, i) => s + (i === t.length - 1 ? 0 : x.up ? UP : DN), 0)), 0);
    if (need > avail && need > 0) { const k = Math.max(0.45, avail / need); DN *= k; UP *= k; }
    board.style.setProperty('--cw', CW + 'px');
    const place = (e, x, y) => { e.style.width = CW + 'px'; e.style.height = CH() + 'px'; e.style.transform = `translate(${x}px, ${y}px)`; };
    place(slotEls.stock, colX(0), TOPY);
    slotEls.found.forEach((e, su) => place(e, colX(3 + su), TOPY));
    slotEls.tab.forEach((e, i) => place(e, colX(i), TABY));
  }
  function posMap() { // 每張牌現在該放哪裡
    const pos = {};
    st.stock.forEach((c, i) => { pos[c] = { x: colX(0), y: TOPY, z: i, up: false }; });
    const wl = st.waste.length, fan = draw === 3 ? Math.min(3, wl) : 1;
    st.waste.forEach((c, i) => { const k = Math.max(0, i - (wl - fan)); pos[c] = { x: colX(1) + k * CW * 0.3, y: TOPY, z: 100 + i, up: true }; });
    st.found.forEach((f, su) => f.forEach((c, i) => { pos[c] = { x: colX(3 + su), y: TOPY, z: 200 + i, up: true }; }));
    st.tab.forEach((t, col) => { let y = TABY; t.forEach((x, i) => { pos[x.c] = { x: colX(col), y, z: 300 + i, up: x.up }; y += x.up ? UP : DN; }); });
    return pos;
  }
  let pos = {};
  function render() {
    layout();
    pos = posMap();
    for (let c = 0; c < 52; c++) {
      const p = pos[c], e = els[c];
      e.classList.remove('drag');
      e.style.transform = `translate(${p.x}px, ${p.y}px)`;
      e.style.zIndex = p.z;
      e.classList.toggle('dn', !p.up);
    }
    slotEls.stock.classList.toggle('can', !st.stock.length && st.waste.length > 0);
    dragEls = [];
    foundEl.textContent = solFoundCount(st);
    movesEl.textContent = moves;
    undoB.disabled = !live || !hist.length;
    autoB.style.display = live && solAutoReady(st) ? '' : 'none';
    hintB.disabled = !live; quitB.disabled = !live;
  }
  function locate(c) { // 這張牌在哪裡 → from;備用牌堆回傳 'stock';不能拿的回傳 null
    if (st.stock.includes(c)) return 'stock';
    if (st.waste[st.waste.length - 1] === c) return { k: 'w' };
    for (let su = 0; su < 4; su++) if (st.found[su][st.found[su].length - 1] === c) return { k: 'f', su };
    for (let col = 0; col < 7; col++) { const idx = st.tab[col].findIndex(x => x.c === c); if (idx >= 0) return st.tab[col][idx].up ? { k: 't', col, idx } : null; }
    return null;
  }
  const snap = () => { hist.push(solCopy(st)); if (hist.length > 300) hist.shift(); };
  function afterMove(toFound) {
    moves++;
    render();
    if (toFound) beep(380 + solFoundCount(st) * 9, 0.05, 'triangle', 0.1); else SFX.tap();
    sendProgress();
    if (solFoundCount(st) === 52) win();
  }
  function doMove(from, to) {
    if (!live || !solCan(st, from, to)) return false;
    snap(); solApply(st, from, to);
    afterMove(to.k === 'f');
    return true;
  }
  function doDraw() {
    if (!live || (!st.stock.length && !st.waste.length)) return;
    snap(); solDraw(st, draw);
    moves++; render(); SFX.tap();
  }
  function sendProgress() {
    const f = solFoundCount(st);
    if (f === sentF || f >= 52) return;
    sentF = f;
    others[me] = { ...(others[me] || {}), f };
    renderSeats();
    V.send({ e: 'p', f });
  }
  function win() {
    live = false;
    clearInterval(timerT); clearInterval(autoT);
    V.send({ e: 'done', f: 52, moves });
    SFX.win(); confetti(); buzz([30, 30, 60]);
    render();
  }
  function wiggle(c) { const e = els[c]; if (!e) return; e.classList.remove('nope'); void e.offsetWidth; e.classList.add('nope'); buzz(25); }
  function tapMove(from, c) { // 點一下:能放進基礎區就放進去,不然放到第一個放得下的牌列
    if (from.k !== 'f' && solCan(st, from, { k: 'f' })) return doMove(from, { k: 'f' });
    const cards = solCards(st, from);
    const cand = [];
    for (let col = 0; col < 7; col++) {
      if (from.k === 't' && from.col === col) continue;
      if (!solCanTab(st, col, cards[0])) continue;
      if (!st.tab[col].length && from.k === 't' && from.idx === 0) continue; // 整列搬到空列沒有意義
      cand.push(col);
    }
    if (!cand.length) { wiggle(c); return false; }
    const col = cand.find(x => st.tab[x].length) ?? cand[0]; // 優先放在有牌的列上
    return doMove(from, { k: 't', col });
  }
  function hint() {
    if (!live) return;
    const h = solHint(st);
    clearTimeout(hintT);
    Object.values(els).forEach(e => e.classList.remove('hl', 'hlt'));
    $$('.solslot', slotsEl).forEach(e => e.classList.remove('hl', 'hlt'));
    if (!h) { toast('沒有可以走的步驟了,按「復原」或「放棄」'); return; }
    let target;
    if (h.draw) { toast(st.stock.length ? '翻備用牌堆看看' : '把廢牌堆翻回去再試試'); target = slotEls.stock; }
    else {
      solCards(st, h.from).forEach(c => els[c].classList.add('hl'));
      if (h.to.k === 'f') target = slotEls.found[solSuit(solCards(st, h.from)[0])];
      else { const t = st.tab[h.to.col]; target = t.length ? els[t[t.length - 1].c] : slotEls.tab[h.to.col]; }
    }
    target.classList.add('hl', 'hlt');
    hintT = setTimeout(() => { Object.values(els).forEach(e => e.classList.remove('hl', 'hlt')); $$('.solslot', slotsEl).forEach(e => e.classList.remove('hl', 'hlt')); }, 1700);
  }
  function autoComplete() {
    if (!live || !solAutoReady(st)) return;
    snap();
    clearInterval(autoT);
    live = false; // 自動放的時候不能再操作
    autoT = setInterval(() => {
      if (!solAutoStep(st)) { clearInterval(autoT); live = true; render(); if (solFoundCount(st) === 52) win(); return; }
      moves++; render(); beep(380 + solFoundCount(st) * 9, 0.04, 'triangle', 0.08);
      if (solFoundCount(st) === 52) { clearInterval(autoT); live = true; win(); }
    }, 70);
  }

  // 拖曳 / 點一下
  board.addEventListener('pointerdown', e => {
    if (!live || down) return;
    const slot = e.target.closest('.solslot'), card = e.target.closest('.solc');
    const rect = board.getBoundingClientRect(), px = e.clientX - rect.left, py = e.clientY - rect.top;
    // 點在備用牌堆的位置(格子被牌層蓋住,空了的時候也點得到):翻牌 / 把廢牌堆翻回去
    if ((slot && slot.classList.contains('stock')) || (px >= colX(0) - 2 && px <= colX(0) + CW + 2 && py >= TOPY - 2 && py <= TOPY + CH() + 2)) { e.preventDefault(); doDraw(); return; } // 廢牌堆的牌在 colX(1) 以右,不會落在這個範圍裡
    if (!card) return;
    const c = +card.dataset.c, from = locate(c);
    if (from === 'stock') { e.preventDefault(); doDraw(); return; }
    if (!from) return;
    e.preventDefault();
    try { board.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    down = { id: e.pointerId, from, c, sx: e.clientX, sy: e.clientY, moved: false };
  });
  board.addEventListener('pointermove', e => {
    if (!down || e.pointerId !== down.id) return;
    const dx = e.clientX - down.sx, dy = e.clientY - down.sy;
    if (!down.moved) {
      if (Math.hypot(dx, dy) < 7) return;
      down.moved = true;
      dragEls = solCards(st, down.from).map(c => els[c]);
      dragEls.forEach(d => d.classList.add('drag'));
    }
    dragEls.forEach(d => { const p = pos[+d.dataset.c]; d.style.transform = `translate(${p.x + dx}px, ${p.y + dy}px)`; });
  });
  const finish = e => {
    if (!down || e.pointerId !== down.id) return;
    const d = down; down = null;
    if (!d.moved) { tapMove(d.from, d.c); return; }
    const r = board.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
    let to = null;
    if (py < TOPY + CH() + 8 && px > colX(3) - GAP) to = { k: 'f' };
    else if (py >= TOPY + CH() * 0.7) to = { k: 't', col: Math.max(0, Math.min(6, Math.floor((px - X0 + GAP / 2) / (CW + GAP)))) };
    if (to && solCan(st, d.from, to)) doMove(d.from, to);
    else { render(); if (to) wiggle(d.c); }
  };
  board.addEventListener('pointerup', finish);
  board.addEventListener('pointercancel', e => { if (down && e.pointerId === down.id) { down = null; render(); } });
  undoB.addEventListener('click', () => { if (!live || !hist.length) return; st = hist.pop(); moves++; sentF = -1; render(); SFX.tap(); sendProgress(); });
  hintB.addEventListener('click', hint);
  autoB.addEventListener('click', autoComplete);
  quitB.addEventListener('click', () => { if (!live || !confirm('放棄這一局?')) return; live = false; clearInterval(timerT); V.send({ e: 'quit' }); cover.innerHTML = '<div class="big">🏳️</div><div>你放棄了</div><div class="small">等其他人…</div>'; cover.classList.add('on'); render(); });

  const ro = new ResizeObserver(() => { if (!board.isConnected) { ro.disconnect(); return; } render(); });
  ro.observe(board);
  function renderSeats() {
    seatsEl.innerHTML = order.map(s => {
      const p = pinfo(s), o = others[s] || { f: 0 };
      const tag = o.done ? `<em class="fwin">${['🥇', '🥈', '🥉', '🎀'][o.done - 1]}</em>` : o.quit ? '<em class="fwin">🏳️</em>' : '';
      return `<div class="fseat${s === me ? ' me' : ''}${p.online ? '' : ' off'}" data-s="${s}" style="--pc:${p.color}">
        <span class="fnm">${p.emoji}<b>${who(s)}</b></span>${tag}
        <span class="fpg"><i style="width:${Math.round((o.done ? 52 : o.f || 0) / 52 * 100)}%"></i></span><small>${o.done ? slTime(o.ms / 1000) : o.quit ? '放棄' : (o.f || 0) + ' / 52'}</small></div>`;
    }).join('');
  }
  const tick = () => {
    const left = Math.max(0, T - (performance.now() - t0) / 1000);
    timeEl.textContent = slTime(left); timeEl.classList.toggle('low', left <= 30);
  };
  V.countdown = k => {
    cover.innerHTML = cdHTML(k);
    cover.classList.add('on');
    if (k > 0) SFX.tick(); else SFX.go();
  };
  V.on = m => {
    if (m.e === 'prep') {
      draw = m.draw; T = m.T; order = m.order; others = {}; live = false; hist = []; moves = 0; sentF = -1;
      st = solDeal(1); st.tab.forEach(t => t.forEach(x => { x.up = false; }));
      order.forEach(s => { others[s] = { f: 0 }; });
      clearInterval(timerT); clearInterval(autoT);
      timeEl.textContent = slTime(T);
      cover.innerHTML = `<div class="big">♠️</div><div>紙牌接龍</div><div class="small">大家拿到同一副牌,一次翻 ${draw} 張<br>${g2048Dur(T)}內,先完成或放進基礎區最多張的人贏</div>`;
      cover.classList.add('on');
      renderSeats(); render();
    } else if (m.e === 'go') {
      st = solDeal(m.seed); hist = []; moves = 0; sentF = -1; draw = m.draw; T = m.T; order = m.order;
      live = order.includes(me);
      cover.classList.remove('on');
      t0 = performance.now();
      clearInterval(timerT);
      timerT = setInterval(() => { if (!board.isConnected) return clearInterval(timerT); if (live) tick(); }, 500);
      tick(); renderSeats(); render();
      if (!live) toast('觀戰中');
    } else if (m.e === 'p') {
      if (m.s !== me) { (others[m.s] = others[m.s] || {}).f = m.f; renderSeats(); }
    } else if (m.e === 'quit') {
      (others[m.s] = others[m.s] || {}).quit = true; renderSeats();
    } else if (m.e === 'fin') {
      const o = others[m.s] || (others[m.s] = {});
      o.done = m.rank; o.ms = m.ms;
      if (m.s === me) {
        const nb = recBest('solitaire', Math.round(m.ms), false, draw);
        cover.innerHTML = `<div class="big">🎉</div><div>完成!目前第 ${m.rank} 名${nb ? ' · 🏆 新紀錄!' : ''}</div><div class="small">${slTime(m.ms / 1000)} · ${m.moves} 步</div><div class="small">等其他人…</div>`;
        setTimeout(() => cover.classList.add('on'), 1600);
      } else if (live) beep(990, 0.1, 'sine', 0.1);
      renderSeats();
    } else if (m.e === 'over') {
      live = false; clearInterval(timerT); clearInterval(autoT); render();
      const w = m.rows[0];
      const rows = m.rows.map((r, k) => `<span>${['🥇', '🥈', '🥉', '🎀'][k] || ''} ${pinfo(r.s).emoji} ${who(r.s)} <small>${r.done ? '完成 ' + slTime(r.ms / 1000) : r.quit ? '放棄 · ' + r.f + ' 張' : r.f + ' 張'}</small> <b>${r.sc} 分</b></span>`).join('');
      cover.innerHTML = `<div class="winart">${pinfo(w.s).full}</div><div class="wintitle">🏆 ${who(w.s)} 獲勝!</div><div class="ffinal">${rows}</div><div class="small">分數 = 放進基礎區的張數,完成的人再加 3 / 2 / 1 分</div>`;
      cover.classList.add('on');
      if (m.rows.some(r => r.s === me)) { if (w.s === me) { SFX.win(); confetti(); } else SFX.tick(); }
    }
  };
  render();
}

/* =========================================================
   猜數字 🔢(1A2B:房主的手機藏一組數字不重複的密碼,大家同時猜,比誰用最少次猜中)
   每次猜完會告訴你「幾 A 幾 B」:A = 數字對、位置也對;B = 數字對、位置不對
   密碼只放在房主的手機上,猜的數字傳給房主檢查,結果只回給猜的人(別人只看得到你猜了幾次、幾 A 幾 B)
   鍵帽、燈號、紀錄板是 Blender 算圖(tools/guess_scene.py + tools/guess_stitch.py)
   ========================================================= */
const GUESS = { MAXG: 10, PTS: [3, 2, 1], R: 3 }; // 每局最多猜 10 次、第 1 / 2 / 3 名得分、共 3 局
const guessLimit = n => (n === 3 ? 150 : 240); // 每局秒數
function guessAB(secret, g) { // 幾 A 幾 B
  let a = 0, b = 0;
  for (let i = 0; i < g.length; i++) { if (g[i] === secret[i]) a++; else if (secret.includes(g[i])) b++; }
  return [a, b];
}
const guessOk = (g, n) => typeof g === 'string' && g.length === n && /^\d+$/.test(g) && new Set(g).size === n; // n 個數字、不重複
function guessAll(n) { // 所有可能的密碼(4 位數有 5040 組)
  const out = [], rec = (p) => { if (p.length === n) { out.push(p); return; } for (let d = 0; d < 10; d++) if (!p.includes(d)) rec(p + d); };
  rec('');
  return out;
}
// 鍵帽圖:assets/guess_keys.webp 是 6 x 2 格(0~9、空白鍵帽、倒退鍵);燈號 assets/guess_pegs.webp 是 3 格(A、B、空)
const gKey = (d, cls, css) => { const i = d === 'blank' ? 10 : d === 'back' ? 11 : +d; return `<span class="gkey${cls ? ' ' + cls : ''}" data-d="${d}" style="--x:${i % 6};--y:${Math.floor(i / 6)}${css ? ';' + css : ''}"></span>`; };
const gPegs = (a, b, n) => Array.from({ length: n }, (_, i) => `<i class="gpeg" style="--x:${i < a ? 0 : i < a + b ? 1 : 2}"></i>`).join('');

function guessOpts(d) { // 房主在說明畫面選幾位數(記在這支手機裡)
  let n = +store.get('guessN', 4) === 3 ? 3 : 4;
  NET.opts = NET.opts || {};
  const save = () => { NET.opts.guess = { n }; store.set('guessN', n); };
  save();
  const box = el('div', 'schopt');
  const paint = () => {
    box.innerHTML = `<div class="schopt-t">🔢 密碼位數(共 ${GUESS.R} 局)</div><div class="schrow"><div class="seg">${[3, 4].map(x => `<button data-n="${x}" class="${x === n ? 'on' : ''}">${x} 位數</button>`).join('')}</div></div>
      <small>${n === 3 ? '3 位數:比較簡單,適合小朋友' : '4 位數:經典 1A2B'} · 每局 ${g2048Dur(guessLimit(n))}、最多猜 ${GUESS.MAXG} 次</small>`;
  };
  paint();
  box.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; n = +b.dataset.n; save(); paint(); SFX.tap(); });
  $('.players', d).before(box);
}

function hGuess(H) {
  const n = H.opts && H.opts.n === 3 ? 3 : 4, T = guessLimit(n);
  let round = 0, phase = 'idle', tok = 0, t0 = 0, secret = '';
  const tot = {}, ps = {};
  H.players.forEach(s => { tot[s] = 0; });
  function startRound() {
    round++;
    secret = shuffle([...'0123456789']).slice(0, n).join('');
    H.players.forEach(s => { ps[s] = { k: 0, done: false, out: false, ms: 0, last: null }; });
    phase = 'cd';
    H.bc({ t: 'g', e: 'prep', rd: round, R: GUESS.R, n });
    H.countdown(() => {
      phase = 'play'; t0 = Date.now();
      H.bc({ t: 'g', e: 'round', rd: round, R: GUESS.R, n, T, maxg: GUESS.MAXG, order: H.players });
      const my = ++tok;
      H.s.after(T * 1000, () => { if (my === tok && phase === 'play') endRound(); });
    });
  }
  const solvers = () => H.players.filter(s => ps[s].done).sort((a, b) => ps[a].k - ps[b].k || ps[a].ms - ps[b].ms); // 猜的次數少的先,一樣就比快
  const allDone = () => H.active().every(s => ps[s].done || ps[s].out);
  function endRound() {
    phase = 'rend'; tok++;
    const fin = solvers(), pts = {};
    fin.forEach((s, k) => { pts[s] = GUESS.PTS[k] || 1; tot[s] += pts[s]; });
    H.players.forEach(s => { H.scores[s] = tot[s]; });
    H.bc({ t: 'score', scores: H.scores });
    H.bc({ t: 'g', e: 'rend', rd: round, R: GUESS.R, secret, fin, pts, tot: { ...tot }, k: Object.fromEntries(H.players.map(s => [s, ps[s].k])), ms: Object.fromEntries(H.players.map(s => [s, ps[s].ms])), last: round >= GUESS.R });
    H.s.after(6500, () => (round >= GUESS.R ? H.finish() : startRound()));
  }
  const soon = () => H.s.after(1500, () => { if (phase === 'play' && allDone()) endRound(); });
  return {
    start() { startRound(); },
    input(slot, m) {
      const p = ps[slot];
      if (phase !== 'play' || !p || p.done || p.out) return;
      if (m.e === 'quit') { p.out = true; H.bc({ t: 'g', e: 'p', s: slot, k: p.k, last: p.last, out: true }); if (allDone()) soon(); return; }
      if (m.e !== 'g' || !guessOk(m.d, n)) return;
      const [a, b] = guessAB(secret, m.d);
      p.k++; p.last = [a, b];
      if (a === n) { p.done = true; p.ms = Date.now() - t0; } else if (p.k >= GUESS.MAXG) p.out = true;
      H.to(slot, { t: 'g', e: 'res', d: m.d, a, b, k: p.k, rd: round, secret: p.out ? secret : null }); // 結果只給猜的人;次數用完才告訴他答案
      H.bc({ t: 'g', e: 'p', s: slot, k: p.k, last: p.last, done: p.done, out: p.out, ms: p.ms });
      if (allDone()) soon();
    },
    presence() { if (phase === 'play' && allDone()) endRound(); },
  };
}

function vGuess(V) {
  const me = V.me;
  let n = 4, live = false, cur = '', hist = [], notes = {}, noteMode = false, order = [], others = {}, t0 = 0, T = 240, timerT = null, maxg = GUESS.MAXG, waiting = false, rd = 1;
  V.stage('<div class="schseats"></div>');
  V.pad.innerHTML = `
    <div class="gswrap">
      <div class="gshead"><span class="gsround">第 1 局</span><span class="gscount">第 <b>0</b> / ${GUESS.MAXG} 次</span><span class="gstime">0:00</span></div>
      <div class="gsboard"><div class="gslist"></div><div class="cover"></div></div>
      <div class="gsinput"></div>
      <div class="gskeys">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(d => gKey(d, 'key')).join('')}</div>
      <div class="gsrow"><button class="btn white sm gsnote">✏️ 筆記</button>${gKey('back', 'key gsback')}<button class="btn green sm gsgo">猜!</button></div>
    </div>`;
  const listEl = $('.gslist', V.pad), board = $('.gsboard', V.pad), cover = $('.cover', board), inputEl = $('.gsinput', V.pad), keysEl = $('.gskeys', V.pad);
  const roundEl = $('.gsround', V.pad), countEl = $('.gscount b', V.pad), timeEl = $('.gstime', V.pad), seatsEl = $('.schseats', V.root);
  const noteB = $('.gsnote', V.pad), goB = $('.gsgo', V.pad), backK = $('.gsback', V.pad);
  const who = s => (s === me ? '你' : esc(pinfo(s).name));

  function renderInput() {
    inputEl.innerHTML = Array.from({ length: n }, (_, i) => (cur[i] != null ? gKey(cur[i], 'slot on') : gKey('blank', 'slot' + (i === cur.length && live ? ' next' : '')))).join('');
    $$('.key', keysEl).forEach(k => {
      const d = k.dataset.d;
      k.classList.toggle('used', cur.includes(d));
      k.classList.toggle('nx', notes[d] === 1); k.classList.toggle('nk', notes[d] === 2);
    });
    goB.disabled = !live || waiting || cur.length !== n;
    noteB.classList.toggle('on', noteMode);
    noteB.textContent = noteMode ? '✏️ 筆記中' : '✏️ 筆記';
  }
  function renderList() {
    listEl.innerHTML = hist.length ? hist.map((h, i) => `<div class="gsline${h.a === n ? ' win' : ''}"><em>${i + 1}</em><span class="gsdig">${[...h.d].map(d => gKey(d, 'gsmini')).join('')}</span><span class="gspegs">${gPegs(h.a, h.b, n)}</span><b>${h.a}A${h.b}B</b></div>`).join('')
      : `<div class="gsempty">猜一組 ${n} 個不重複的數字<br><span><i class="gpeg" style="--x:0"></i>A = 數字和位置都對</span><span><i class="gpeg" style="--x:1"></i>B = 數字對、位置不對</span></div>`;
    listEl.scrollTop = listEl.scrollHeight;
    countEl.textContent = hist.length;
  }
  function renderSeats() {
    seatsEl.innerHTML = order.map(s => {
      const p = pinfo(s), o = others[s] || { k: 0 };
      const tag = o.done ? '<em class="fwin">🎯</em>' : o.out ? '<em class="fwin">💤</em>' : '';
      return `<div class="fseat${s === me ? ' me' : ''}${p.online ? '' : ' off'}" data-s="${s}" style="--pc:${p.color}">
        <span class="fnm">${p.emoji}<b>${who(s)}</b></span>${tag}
        <span class="fpg"><i style="width:${o.done ? 100 : Math.round((o.last ? o.last[0] : 0) / n * 100)}%"></i></span><small>${o.k ? `${o.k} 次${o.last ? ` · ${o.last[0]}A${o.last[1]}B` : ''}` : '還沒猜'}</small></div>`;
    }).join('');
  }
  const press = k => { k.classList.remove('hit'); void k.offsetWidth; k.classList.add('hit'); };
  keysEl.addEventListener('pointerdown', e => {
    const k = e.target.closest('.key');
    if (!k || !live) return;
    e.preventDefault(); press(k);
    const d = k.dataset.d;
    if (noteMode) { notes[d] = ((notes[d] || 0) + 1) % 3; SFX.tap(); renderInput(); return; } // 筆記:沒有 → ✗(不是)→ ✓(有)→ 沒有
    if (cur.includes(d) || cur.length >= n || waiting) { buzz(20); return; }
    cur += d; beep(500 + cur.length * 90, 0.05, 'triangle', 0.08); renderInput();
  });
  backK.addEventListener('pointerdown', e => { e.preventDefault(); if (!live || !cur.length) return; press(backK); cur = cur.slice(0, -1); SFX.tap(); renderInput(); });
  inputEl.addEventListener('pointerdown', e => { const k = e.target.closest('.slot.on'); if (!k || !live) return; const i = [...inputEl.children].indexOf(k); cur = cur.slice(0, i) + cur.slice(i + 1); SFX.tap(); renderInput(); }); // 點已經填的格子可以拿掉那個數字
  noteB.addEventListener('click', () => { noteMode = !noteMode; SFX.tap(); renderInput(); });
  goB.addEventListener('click', () => { if (!live || waiting || cur.length !== n) return; waiting = true; V.send({ e: 'g', d: cur }); renderInput(); });
  const tick = () => { const left = Math.max(0, T - (performance.now() - t0) / 1000); timeEl.textContent = slTime(left); timeEl.classList.toggle('low', left <= 20); };
  V.countdown = k => { cover.innerHTML = cdHTML(k); cover.classList.add('on'); if (k > 0) SFX.tick(); else SFX.go(); };
  V.on = m => {
    if (m.e === 'prep') {
      n = m.n; rd = m.rd; live = false; cur = ''; hist = []; notes = {}; waiting = false; clearInterval(timerT);
      roundEl.textContent = `第 ${m.rd} / ${m.R} 局 · ${n} 位數`; timeEl.textContent = slTime(guessLimit(n));
      cover.innerHTML = `<div class="big">🔐</div><div>第 ${m.rd} / ${m.R} 局</div><div class="small">密碼是 ${n} 個不重複的數字(0~9)<br>用最少次猜中的人贏!</div>`;
      cover.classList.add('on');
      renderList(); renderInput();
    } else if (m.e === 'round') {
      n = m.n; T = m.T; maxg = m.maxg; order = m.order; others = {}; hist = []; cur = ''; notes = {}; waiting = false;
      order.forEach(s => { others[s] = { k: 0 }; });
      live = order.includes(me);
      cover.classList.remove('on');
      t0 = performance.now(); clearInterval(timerT);
      timerT = setInterval(() => { if (!board.isConnected) return clearInterval(timerT); if (live) tick(); }, 500);
      tick(); renderSeats(); renderList(); renderInput();
      if (!live) toast('觀戰中');
    } else if (m.e === 'res') { // 只有自己會收到:這次猜的結果
      waiting = false; cur = '';
      hist.push({ d: m.d, a: m.a, b: m.b });
      renderList(); renderInput();
      const line = listEl.lastElementChild; if (line) line.classList.add('fresh');
      if (m.a === n) {
        live = false; clearInterval(timerT); renderInput();
        SFX.win(); buzz([30, 30, 80]); confetti();
        const nb = recBest('guess', m.k, false, n);
        setTimeout(() => { cover.innerHTML = `<div class="big">🎯</div><div>猜中了!用了 <b>${m.k}</b> 次${nb ? ' · 🏆 新紀錄!' : ''}</div><div class="gssecret">${[...m.d].map(d => gKey(d, 'gsmid')).join('')}</div><div class="small">等其他人…</div>`; cover.classList.add('on'); }, 900);
      } else {
        beep(m.a ? 640 : m.b ? 520 : 240, 0.09, 'sine', 0.09);
        if (m.secret) { live = false; clearInterval(timerT); renderInput(); SFX.bad(); cover.innerHTML = `<div class="big">💤</div><div>${maxg} 次用完了</div><div class="gssecret">${[...m.secret].map(d => gKey(d, 'gsmid')).join('')}</div><div class="small">答案是這個,等其他人…</div>`; cover.classList.add('on'); }
      }
    } else if (m.e === 'p') {
      others[m.s] = { k: m.k, last: m.last, done: m.done, out: m.out, ms: m.ms };
      renderSeats();
      if (m.s !== me && m.done && live) { beep(990, 0.1, 'sine', 0.1); toast(`${esc(pinfo(m.s).name)} 用 ${m.k} 次猜中了!`); }
    } else if (m.e === 'rend') {
      live = false; clearInterval(timerT); renderInput();
      const rows = Object.keys(m.tot).map(Number).sort((a, b) => m.tot[b] - m.tot[a]).map(s => {
        const k = m.fin.indexOf(s);
        return `<span>${k >= 0 ? ['🥇', '🥈', '🥉', '🎀'][k] || '🎀' : '💤'} ${pinfo(s).emoji} ${who(s)} <small>${k >= 0 ? `${m.k[s]} 次 · ${slTime(m.ms[s] / 1000)}` : m.k[s] ? `猜了 ${m.k[s]} 次` : '沒有猜'}</small> <b>${k >= 0 ? '+' + m.pts[s] : '+0'}</b><i>共 ${m.tot[s]} 分</i></span>`;
      }).join('');
      const w = m.last ? Object.keys(m.tot).map(Number).sort((a, b) => m.tot[b] - m.tot[a])[0] : null;
      cover.innerHTML = `${w != null ? `<div class="winart">${pinfo(w).full}</div>` : ''}<div class="small">第 ${m.rd} 局的密碼</div><div class="gssecret">${[...m.secret].map(d => gKey(d, 'gsmid')).join('')}</div><div class="ffinal">${rows}</div><div class="small">${m.last ? '比賽結束!' : '用最少次猜中的得 3 分 · 下一局馬上開始…'}</div>`;
      cover.classList.add('on');
    }
  };
  renderList(); renderInput();
}

/* =========================================================
   泡泡龍對戰 🫧(大家同時開始,各自在手機上打自己的泡泡,消得多、掉得多就丟泡泡給對手)
   場地座標:泡泡直徑 = 1,寬 8,第 r 列的圓心 y = .5 + r * BUB.H;奇數列(加上 par)往右半格、只有 7 顆
   格子的值:0 空、1~6 顏色、7 石頭;要發射的泡泡還有 8 彩虹、9 炸彈
   BubBoard 是純邏輯(不碰畫面):真人的手機和電腦玩家都用同一套,所以電腦是真的在打一盤
   素材:泡泡、大砲、背景是 AI 畫的原圖,外框是 tools/bubble_scene.py;都用 tools/bubble_stitch.py 裁成 assets/bubble_*.webp
   ========================================================= */
const BUB = {
  W: 8, H: 0.866, ROWS: 11, CY: 10.85, FH: 11.9, FB: 0.5, // ROWS:泡泡超過這麼多列就出局;CY:砲口圓心;FH / FB:場地高、外框厚(同 tools/bubble_scene.py)
  R: 0.86, SPD: 24, INIT: 5, AMAX: 1.38, // R:飛行中的泡泡碰到別顆的距離;AMAX:最大角度(弧度,0 是正上方)
  ROW0: 14, ROWD: 1, ROWMIN: 4, FEVER: 60, LIMIT: 120, // 每隔幾秒從上面多一列:一開始 14 秒,每次快 1 秒,最快 4 秒;60 秒後攻擊 1.5 倍;一局最多 120 秒
  FUSE: 8, RECV: 7, AMAXN: 12, // 幾秒沒發射就自動發射;一次最多收幾顆;一擊最多丟幾顆
};
const BUB_COL = ['', '#f0453f', '#ffc02e', '#3fae3c', '#35a4ee', '#9a52dd', '#ff8fb4', '#8c8c90', '#ffffff', '#3a3a48'];

class BubBoard {
  constructor(seed, colors) {
    this.rng = towerRng(seed); this.colors = colors || 5;
    this.par = 0; this.rows = []; this.pend = 0; this.combo = 0; this.lines = 0; this.out = false;
    this.shots = 0; this.sent = 0; this.best = 0; this.special = 0; this.pops = 0;
    for (let i = 0; i < BUB.INIT; i++) this.addRow();
    this.cur = this.pickColor(); this.next = this.pickColor();
  }
  odd(r) { return (r + this.par) & 1; }
  cols(r) { return this.odd(r) ? 7 : 8; }
  x(r, c) { return c + 0.5 + (this.odd(r) ? 0.5 : 0); }
  y(r) { return 0.5 + r * BUB.H; }
  at(r, c) { return r >= 0 && r < this.rows.length && c >= 0 && c < this.cols(r) ? this.rows[r][c] : 0; }
  count() { return this.rows.reduce((t, a) => t + a.reduce((s, v) => s + (v ? 1 : 0), 0), 0); }
  depth() { let d = this.rows.length; while (d && !this.rows[d - 1].some(v => v)) d--; return d; }
  addRow() { // 上面多一列:亂數每次都抽 16 個,大家(同一個種子)每一列都一模一樣
    this.par ^= 1;
    const n = this.cols(0), row = []; let last = 0;
    for (let i = 0; i < 8; i++) { const a = this.rng(), b = this.rng(); last = last && a < 0.42 ? last : 1 + Math.floor(b * this.colors); if (i < n) row.push(last); }
    this.rows.unshift(row); this.lines++;
    return this.check();
  }
  check() { if (this.depth() > BUB.ROWS) this.out = true; return this.out; }
  present() { const s = new Set(); this.rows.forEach(a => a.forEach(v => { if (v >= 1 && v <= 6) s.add(v); })); return [...s]; }
  pickColor() { const p = this.present(); return p.length ? p[Math.floor(Math.random() * p.length)] : 1 + Math.floor(Math.random() * this.colors); }
  nb(r, c) { // 六個鄰居
    const o = this.odd(r) ? 1 : 0;
    return [[r, c - 1], [r, c + 1], [r - 1, c - 1 + o], [r - 1, c + o], [r + 1, c - 1 + o], [r + 1, c + o]].filter(([a, b]) => a >= 0 && b >= 0 && b < this.cols(a));
  }
  trace(ang, x0, y0, step) { // 模擬飛行:左右牆會反彈,碰到泡泡或天花板就停;回傳 { path, r, c, len }
    let x = x0 == null ? 4 : x0, y = y0 == null ? BUB.CY : y0, dx = Math.sin(ang), dy = -Math.cos(ang), len = 0;
    const path = [[x, y]], st = step || 0.08, bot = this.y(this.rows.length) + 0.5;
    for (let i = 0; i < 900; i++) {
      x += dx * st; y += dy * st; len += st;
      if (x < 0.5) { x = 1 - x; dx = -dx; path.push([0.5, y]); } else if (x > 7.5) { x = 15 - x; dx = -dx; path.push([7.5, y]); }
      if (y <= 0.5) { y = 0.5; break; }
      if (y > bot) continue; // 還沒飛到最下面一列
      const r0 = Math.round((y - 0.5) / BUB.H); let hit = false;
      for (let r = r0 - 1; r <= r0 + 1 && !hit; r++) {
        if (r < 0 || r >= this.rows.length) continue;
        const b = Math.round(x - this.x(r, 0));
        for (let c = b - 1; c <= b + 1; c++) if (this.at(r, c) && Math.hypot(this.x(r, c) - x, this.y(r) - y) < BUB.R) { hit = true; break; }
      }
      if (hit) break;
    }
    let best = null, bd = 9; // 停在最近、而且有東西可以黏的空格
    const r0 = Math.round((y - 0.5) / BUB.H);
    for (let r = Math.max(0, r0 - 2); r <= r0 + 2; r++) for (let c = 0; c < this.cols(r); c++) {
      if (this.at(r, c)) continue;
      const d = Math.hypot(this.x(r, c) - x, this.y(r) - y);
      if (d < bd && (r === 0 || this.nb(r, c).some(([a, b]) => this.at(a, b)))) { bd = d; best = [r, c]; }
    }
    if (!best) return null;
    path.push([this.x(best[0], best[1]), this.y(best[0])]);
    return { path, r: best[0], c: best[1], len };
  }
  put(r, c, v) { while (this.rows.length <= r) this.rows.push(Array(this.cols(this.rows.length)).fill(0)); this.rows[r][c] = v; }
  group(r, c) { // 相連的同色泡泡
    const v = this.at(r, c), seen = new Set([r + ',' + c]), q = [[r, c]];
    for (let i = 0; i < q.length; i++) this.nb(q[i][0], q[i][1]).forEach(([a, b]) => { const k = a + ',' + b; if (!seen.has(k) && this.at(a, b) === v) { seen.add(k); q.push([a, b]); } });
    return q;
  }
  floating() { // 沒有連到天花板的泡泡
    const seen = new Set(), q = [];
    (this.rows[0] || []).forEach((v, c) => { if (v) { seen.add('0,' + c); q.push([0, c]); } });
    for (let i = 0; i < q.length; i++) this.nb(q[i][0], q[i][1]).forEach(([a, b]) => { const k = a + ',' + b; if (this.at(a, b) && !seen.has(k)) { seen.add(k); q.push([a, b]); } });
    const out = [];
    this.rows.forEach((row, r) => row.forEach((v, c) => { if (v && !seen.has(r + ',' + c)) out.push([r, c]); }));
    return out;
  }
  land(r, c, v) { // 泡泡停好之後結算;回傳這一發的結果(畫面拿去做動畫)
    this.put(r, c, v); this.shots++;
    const del = new Map(), add = (a, b) => { const w = this.at(a, b); if (w) del.set(a + ',' + b, [a, b, w]); };
    if (v === 9) { // 炸彈:周圍兩圈
      const x = this.x(r, c), y = this.y(r);
      this.rows.forEach((row, a) => row.forEach((w, b) => { if (w && Math.hypot(this.x(a, b) - x, this.y(a) - y) < 2.1) add(a, b); }));
    } else if (v === 8) { // 彩虹:碰到的每一種顏色,整片一起消
      this.nb(r, c).forEach(([a, b]) => { const w = this.at(a, b); if (w >= 1 && w <= 6) this.group(a, b).forEach(p => add(p[0], p[1])); });
      add(r, c);
    } else { const g = this.group(r, c); if (g.length >= 3) g.forEach(p => add(p[0], p[1])); }
    const nPop = del.size;
    if (nPop && v !== 9) [...del.values()].forEach(([a, b, w]) => { if (w !== 7) this.nb(a, b).forEach(([p, q]) => { if (this.at(p, q) === 7) add(p, q); }); }); // 旁邊的石頭一起碎
    del.forEach(([a, b]) => { this.rows[a][b] = 0; });
    const drop = nPop ? this.floating().map(([a, b]) => [a, b, this.rows[a][b]]) : [];
    drop.forEach(([a, b]) => { this.rows[a][b] = 0; });
    const pop = [...del.values()], res = { pop, drop, combo: 0, atk: 0, clear: false, gift: 0, recv: [], cancel: 0 };
    if (nPop) {
      this.combo++; this.pops += pop.length + drop.length;
      res.combo = this.combo;
      res.clear = this.count() === 0;
      let n = Math.max(0, pop.length - 3) + drop.length;
      n = Math.round(n * 0.6) + Math.min(3, this.combo - 1) + (res.clear ? 8 : 0);
      n = Math.min(BUB.AMAXN, Math.round(n * (this.fever ? 1.5 : 1)));
      this.best = Math.max(this.best, pop.length + drop.length);
      res.cancel = Math.min(this.pend, n); this.pend -= res.cancel; // 先抵銷要掉到自己這邊的
      res.atk = n - res.cancel; this.sent += res.atk;
      if (this.combo % 3 === 0 || drop.length >= 7) { this.special ^= 1; res.gift = this.special ? 8 : 9; } // 連續消 3 次、或一次掉 7 顆:送彩虹 / 炸彈(輪流)
      if (res.clear) for (let i = 0; i < 4; i++) this.addRow();
    } else this.combo = 0;
    this.cur = this.next; this.next = this.pickColor();
    if (res.gift) this.next = res.gift;
    const pr = this.present(); // 場上已經沒有的顏色就換掉
    if (this.cur <= 6 && pr.length && !pr.includes(this.cur)) this.cur = this.pickColor();
    if (!nPop && this.pend) res.recv = this.dump();
    this.check();
    return res;
  }
  dump() { // 對手丟來的泡泡從下面飛上來黏住(這一發沒消到才會來,一次最多 RECV 顆)
    const n = Math.min(this.pend, BUB.RECV), out = [], xs = [0, 1, 2, 3, 4, 5, 6, 7].sort(() => Math.random() - 0.5);
    this.pend -= n;
    for (let i = 0; i < n; i++) {
      const t = this.trace(0, xs[i % 8] * 0.99 + 0.53, Math.max(BUB.CY, this.y(this.rows.length) + 1));
      if (!t) continue;
      const v = Math.random() < 0.18 ? 7 : this.pickColor();
      this.put(t.r, t.c, v); out.push([t.r, t.c, v]);
    }
    return out;
  }
  swap() { const t = this.cur; this.cur = this.next; this.next = t; }
  gap() { return Math.max(BUB.ROWMIN, BUB.ROW0 - (this.lines - BUB.INIT) * BUB.ROWD); } // 下一列還要幾秒
  str() { return this.par + this.rows.slice(0, 13).map((a, r) => a.join('') + (this.cols(r) === 7 ? '-' : '')).join(''); } // 給對手看的縮圖
  aim(v, sk) { // 電腦找角度:把一排角度都試打一次,算能消幾顆、會不會變高
    let best = { s: -1e9, a: 0 };
    const memo = {}; // 同一個落點只算一次
    for (let i = -20; i <= 20; i++) {
      const a = i / 20 * 1.3, t = this.trace(a, 4, BUB.CY, 0.17);
      if (!t) continue;
      const k = t.r * 10 + t.c;
      if (memo[k] == null) {
        this.put(t.r, t.c, v);
        const near = this.nb(t.r, t.c).filter(([p, q]) => this.at(p, q)).length, grp = v <= 6 ? this.group(t.r, t.c) : [[t.r, t.c]], g = v <= 6 ? grp.length : 3 + near * 2;
        if (g >= 3) { // 算會掉幾顆
          const sv = this.rows.map(x => x.slice());
          grp.forEach(([p, q]) => { this.rows[p][q] = 0; });
          memo[k] = 10 + g * 2 + this.floating().length * 3 + t.r * 0.6;
          this.rows = sv;
        } else memo[k] = g * 3 - t.r * 1.1;
        this.rows[t.r][t.c] = 0;
      }
      let s = memo[k];
      s += Math.random() * (1 - sk) * 22 - Math.abs(a) * 0.4;
      if (s > best.s) best = { s, a };
    }
    return best;
  }
}
const BUB_ROUNDS = [1, 3, 5];
function bubOpts(d) { // 房主在介紹畫面選打幾局
  let n = +store.get('bubR', 3); if (!BUB_ROUNDS.includes(n)) n = 3;
  NET.opts = NET.opts || {};
  const save = () => { NET.opts.bubble = { n }; store.set('bubR', n); };
  save();
  const box = el('div', 'schopt');
  const draw = () => { box.innerHTML = `<div class="schopt-t">比賽局數</div><div class="schrow"><div class="seg">${BUB_ROUNDS.map(x => `<button data-n="${x}" class="${x === n ? 'on' : ''}">${x} 局</button>`).join('')}</div></div>`; };
  draw();
  box.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; n = +b.dataset.n; save(); draw(); SFX.tap(); });
  $('.players', d).before(box);
}
const BUB_BALLS = loadImg('assets/bubble_balls.webp'), BUB_BARREL = loadImg('assets/bubble_barrel.webp'), BUB_BASE = loadImg('assets/bubble_base.webp'), BUB_FRAME = loadImg('assets/bubble_frame.webp');

function hBubble(H) {
  const R = (H.opts && BUB_ROUNDS.includes(H.opts.n) && H.opts.n) || 3;
  let round = 0, phase = 'idle', tok = 0, ps = {}, outs = 0;
  const tot = {}, turn = {};
  H.players.forEach(s => { tot[s] = 0; turn[s] = 0; });
  const alive = () => H.active().filter(s => !ps[s].out);
  function startRound() {
    round++; outs = 0;
    H.players.forEach(s => { ps[s] = { out: 0, n: 99 }; });
    phase = 'cd';
    H.bc({ t: 'g', e: 'prep', rd: round, R, order: H.players });
    H.s.after(round === 1 ? 2400 : 1300, () => H.countdown(() => {
      phase = 'play';
      H.bc({ t: 'g', e: 'go', rd: round, R, seed: rand(1, 1e9), colors: Math.min(6, 4 + round), order: H.players });
      const my = ++tok;
      H.s.after(BUB.LIMIT * 1000 + 300, () => { if (my === tok && phase === 'play') endRound('time'); });
      check();
    }));
  }
  function check() { if (phase === 'play' && alive().length <= (H.players.length > 1 ? 1 : 0)) endRound('last'); }
  function endRound(reason) {
    phase = 'rend'; tok++;
    // 名次:活著的在前(時間到就比誰剩的泡泡少),出局的比誰撐得久;得分 = 贏過幾個對手
    const val = s => (ps[s].out ? ps[s].out - 1e6 : H.online(s) ? 1000 - (reason === 'time' ? ps[s].n : 0) : -1e6);
    const pts = {}, rk = [...H.players].sort((a, b) => val(b) - val(a));
    H.players.forEach(s => { pts[s] = H.players.filter(o => val(o) < val(s)).length; tot[s] += pts[s]; H.scores[s] = tot[s]; });
    H.bc({ t: 'score', scores: H.scores });
    H.bc({ t: 'g', e: 'rend', rd: round, R, reason, rk, pts, tot, last: round >= R });
    H.s.after(5000, () => (round >= R ? H.finish() : startRound()));
  }
  return {
    start() { startRound(); },
    input(slot, m) {
      const p = ps[slot];
      if (phase !== 'play' || !p || p.out) return;
      if (m.e === 'st') {
        const b = String(m.b || '');
        if (!/^[01][0-7-]{0,112}$/.test(b)) return;
        p.n = Math.max(0, Math.min(200, Math.floor(+m.n) || 0));
        if (m.o) p.out = ++outs;
        H.bc({ t: 'g', e: 'st', s: slot, b, p: Math.max(0, Math.min(99, Math.floor(+m.p) || 0)), o: !!m.o });
        if (m.o) H.s.after(700, check);
      } else if (m.e === 'atk') {
        const n = Math.max(0, Math.min(BUB.AMAXN, Math.floor(+m.n) || 0)), al = alive().filter(s => s !== slot);
        if (!n || !al.length) return;
        const to = al.includes(m.to) ? m.to : al[turn[slot]++ % al.length]; // 沒有指定對手就輪流丟
        H.bc({ t: 'g', e: 'atk', s: slot, to, n });
      }
    },
    presence() { check(); },
  };
}

function vBubble(V) {
  const me = V.me, C = canvasStage(V, 9 / 16, true), ctx = C.ctx, FONT = '"Fredoka", "Chiron GoRound TC", sans-serif';
  V.pad.innerHTML = '';
  let b = null, live = false, order = [], t0 = 0, rowAt = 0, fuse = 0, ang = 0, aiming = false, cancel = false, queued = null, target = null;
  let ball = null, rise = [], pops = [], drops = [], parts = [], rings = [], orbs = [], floats = [], wob = [], shift = 0, shake = 0, kick = 0, cheer = 0, guide = null, gKey = '', busy = 0, lastSec = 99, rd = 1, RN = 3, warned = false, hurt = 0;
  let W = 360, WH = 640, u = 38, fx = 20, fy = 100, cards = {};
  const opp = {}; // 每個對手:{ b 縮圖字串, p 等著掉下來的, o 出局, hit 被打到的時間 }
  const who = s => (s === me ? '你' : esc(pinfo(s).name)), now = () => performance.now() / 1000;
  const X = x => fx + x * u, Y = y => fy + y * u;

  // ---------- 傳給房主 ----------
  let repT = 0;
  function report(force) {
    const send = () => { clearTimeout(repT); repT = 0; if (b) V.send({ e: 'st', b: b.str(), p: b.pend, n: b.count(), o: b.out ? 1 : 0 }); };
    if (force) send(); else if (!repT) repT = setTimeout(send, 220);
  }
  // ---------- 特效 ----------
  const burst = (x, y, n, col, v) => { for (let i = 0; i < n && parts.length < 260; i++) { const a = Math.random() * 6.28, s = v * (0.4 + Math.random()); parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1, t: 0, life: 0.4 + Math.random() * 0.4, col, r: 0.05 + Math.random() * 0.09 }); } };
  const say = (text, x, y, size, col) => floats.push({ text, x, y, size, col, t: 0 });
  function note(i, vol) { const sc = [523, 587, 659, 784, 880, 1046, 1175, 1318, 1568, 1760]; beep(sc[Math.min(9, i)], 0.12, 'triangle', vol || 0.09, i * 0.035); }

  function fire(a) {
    if (!live || !b) return;
    if (ball || busy > now()) { queued = a; return; }
    const t = b.trace(a);
    if (!t) return;
    ang = a; ball = { v: b.cur, path: t.path, r: t.r, c: t.c, d: 0, x: 4, y: BUB.CY }; kick = 1; fuse = now() + BUB.FUSE;
    let len = 0; ball.seg = t.path.slice(1).map((p, i) => { const l = Math.hypot(p[0] - t.path[i][0], p[1] - t.path[i][1]); len += l; return l; }); ball.len = len;
    beep(300, 0.07, 'triangle', 0.1); beep(520, 0.06, 'sine', 0.07, 0.03); buzz(8);
  }
  function landed() {
    const { r, c, v } = ball; ball = null;
    const lx = b.x(r, c), ly = b.y(r), par = b.par, H0 = (rr, cc) => [cc + 0.5 + ((rr + par) & 1 ? 0.5 : 0), 0.5 + rr * BUB.H];
    b.nb(r, c).forEach(([p, q]) => { if (b.at(p, q)) wob.push({ r: p, c: q, dx: b.x(p, q) - lx, dy: b.y(p) - ly, t: 0 }); });
    const res = b.land(r, c, v), T = now();
    res.pop.forEach(([p, q, w]) => { const [x, y] = H0(p, q); pops.push({ x, y, v: w, t: -Math.hypot(x - lx, y - ly) * 0.045 }); });
    res.drop.forEach(([p, q, w]) => { const [x, y] = H0(p, q); drops.push({ x, y, v: w, vx: (Math.random() - 0.5) * 3, vy: -1.5 - Math.random() * 2.5, t: -0.1 - Math.random() * 0.1, rot: 0, vr: (Math.random() - 0.5) * 8 }); });
    const all = res.pop.length + res.drop.length;
    if (res.pop.length) {
      wob = [];
      for (let i = 0; i < Math.min(10, all); i++) note(i + Math.min(3, res.combo - 1), 0.08);
      if (v === 9) { shake = 0.4; rings.push({ x: lx, y: ly, t: 0, r: 2.4, col: '#ffd25a' }); beep(90, 0.35, 'sawtooth', 0.12); buzz(40); } else buzz(Math.min(40, 8 + all * 3));
      cheer = T + 1;
      const my = Math.min(8.4, ly + 0.2), mx = Math.max(2.5, Math.min(5.5, lx)); // 靠邊時往中間移,字才不會被切到
      if (res.clear) say('全部清空!', 4, 5, 1.25, '#ffe14a');
      else if (all >= 6) say((all >= 14 ? '太神啦!' : all >= 9 ? '超厲害!' : '漂亮!') + ' ' + all + ' 顆', mx, my, 0.8, '#ffe14a');
      if (res.combo >= 2) say('連消 ×' + res.combo, mx, my + 0.95, 0.62, '#ffffff');
      if (res.gift) say(res.gift === 8 ? '獲得彩虹泡泡' : '獲得炸彈', 4, 8.6, 0.6, '#8ff5ff');
      if (res.cancel) say('擋下 ' + res.cancel + ' 顆', 1.7, 9.2, 0.5, '#9dffb0');
      if (res.atk) V.send({ e: 'atk', n: res.atk, to: target });
      busy = T + 0.16;
    } else { beep(190, 0.06, 'sine', 0.09); if (!res.recv.length) busy = T + 0.05; }
    if (res.recv.length) {
      res.recv.forEach(([p, q, w], i) => rise.push({ r: p, c: q, v: w, t: -i * 0.03 }));
      busy = T + 0.55; shake = 0.25; hurt = 0.5; beep(150, 0.25, 'sawtooth', 0.08); buzz(35);
    }
    if (res.clear) shift = 1;
    report(b.out); gKey = '';
    if (b.out) die();
  }
  function addRow() {
    b.addRow(); shift = 1; wob = []; gKey = ''; busy = now() + 0.2; rowAt = now() + b.gap();
    beep(120, 0.12, 'square', 0.05); report(b.out);
    if (b.out) die();
  }
  function die() {
    live = false; aiming = false; queued = null; shake = 0.5;
    b.rows.forEach((row, r) => row.forEach((v, c) => { if (v) drops.push({ x: b.x(r, c), y: b.y(r), v, vx: (Math.random() - 0.5) * 3, vy: -Math.random() * 3, t: -0.25 - (b.rows.length - r) * 0.05, rot: 0, vr: 3 }); }));
    b.rows = []; b.pend = 0; rise = [];
    [400, 320, 250, 180].forEach((f, i) => beep(f, 0.2, 'triangle', 0.12, i * 0.12)); buzz(80);
    C.overlay(`<div class="big">${ui('hourglass')}</div><div>泡泡滿出來了!</div><div class="small">先休息一下,看看誰撐到最後…</div>`, 2200);
  }

  function update(dt) {
    const T = now(), step = (l, f) => l.filter(p => { p.t += dt; return f(p); });
    shake = Math.max(0, shake - dt); kick = Math.max(0, kick - dt * 6); shift = Math.max(0, shift - dt * 5); hurt = Math.max(0, hurt - dt);
    if (ball) {
      ball.d += BUB.SPD * dt;
      let d = ball.d, i = 0;
      while (i < ball.seg.length - 1 && d > ball.seg[i]) { d -= ball.seg[i]; i++; }
      if (ball.i != null && i > ball.i && i < ball.seg.length - 1) beep(700, 0.03, 'sine', 0.05);
      ball.i = i;
      const k = Math.min(1, d / (ball.seg[i] || 1)), a = ball.path[i], e = ball.path[i + 1];
      ball.x = a[0] + (e[0] - a[0]) * k; ball.y = a[1] + (e[1] - a[1]) * k;
      if (Math.random() < 0.7) parts.push({ x: ball.x, y: ball.y, vx: 0, vy: 0, t: 0, life: 0.25, col: BUB_COL[ball.v], r: 0.16 });
      if (ball.d >= ball.len) landed();
    }
    rise = step(rise, p => p.t < 0.3); wob = step(wob, p => p.t < 0.22);
    pops = step(pops, p => { if (p.t >= 0 && !p.b) { p.b = 1; burst(p.x, p.y, 7, BUB_COL[p.v], 3.4); rings.push({ x: p.x, y: p.y, t: 0, r: 0.8, col: BUB_COL[p.v] }); } return p.t < 0.16; });
    drops = step(drops, p => { if (p.t < 0) return true; p.vy += 26 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; if (p.x < 0.5 || p.x > 7.5) { p.vx = -p.vx; p.x = Math.max(0.5, Math.min(7.5, p.x)); } if (p.y > 11.6) { burst(p.x, 11.5, 5, BUB_COL[p.v], 3); return false; } return true; });
    parts = step(parts, p => { p.vy += 7 * dt; p.x += p.vx * dt; p.y += p.vy * dt; return p.t < p.life; });
    rings = step(rings, p => p.t < 0.3); floats = step(floats, p => p.t < 1.25);
    orbs = step(orbs, o => { if (o.t < o.life) return true; if (o.to === me) hurt = Math.max(hurt, 0.25); else if (opp[o.to]) opp[o.to].hit = T; return false; });
    if (!live) return;
    b.fever = T - t0 > BUB.FEVER;
    if (b.fever && !warned) { warned = true; say('最後衝刺!', 4, 4.4, 1.15, '#ff8a5a'); say('攻擊力 1.5 倍', 4, 5.6, 0.6, '#ffffff'); SFX.go(); }
    if (!ball && T > busy) {
      if (T >= rowAt) addRow();
      else if (queued != null) { const q = queued; queued = null; fire(q); }
      else if (T >= fuse) { aiming = false; fire(ang); }
    }
    const left = Math.ceil(BUB.LIMIT - (T - t0));
    if (left !== lastSec) { lastSec = left; if (left <= 5 && left > 0) beep(880, 0.06, 'sine', 0.08); }
    if (left <= 0) { live = false; aiming = false; report(true); }
  }

  // ---------- 畫圖 ----------
  const has = im => im.complete && im.naturalWidth;
  function spr(v, x, y, d, rot, al) { // 一顆泡泡(x, y 是畫布座標,d 是直徑)
    if (al != null) ctx.globalAlpha = al;
    if (has(BUB_BALLS)) {
      const q = BUB_BALLS.naturalWidth / 3, i = v - 1, s = d * 1.1;
      if (rot) { ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.drawImage(BUB_BALLS, (i % 3) * q, Math.floor(i / 3) * q, q, q, -s / 2, -s / 2, s, s); ctx.restore(); }
      else ctx.drawImage(BUB_BALLS, (i % 3) * q, Math.floor(i / 3) * q, q, q, x - s / 2, y - s / 2, s, s);
    } else { ctx.fillStyle = BUB_COL[v]; ctx.beginPath(); ctx.arc(x, y, d / 2, 0, 6.3); ctx.fill(); }
    if (al != null) ctx.globalAlpha = 1;
  }
  const txt = (s, x, y, size, col, align, ol) => {
    ctx.font = `700 ${size}px ${FONT}`; ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round'; ctx.lineWidth = size * 0.26; ctx.strokeStyle = ol || '#1d2f6b'; ctx.fillStyle = col || '#fff';
    ctx.strokeText(s, x, y); ctx.fillText(s, x, y);
  };
  const box = (x, y, w, h, r) => { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); };

  function layout() {
    const cw = C.cv.clientWidth || 360, ch = C.cv.clientHeight || 600, wide = cw > ch * 0.95, n = order.filter(s => s !== me).length;
    W = wide ? 420 * cw / ch : 360; C.size(W); WH = C.cv.height / C.sc;
    const FW = BUB.W + 2 * BUB.FB, FHH = BUB.FH + 2 * BUB.FB, foes = order.filter(s => s !== me);
    cards = {};
    if (wide) {
      u = (WH - 4) / FHH; fx = (W - FW * u) / 2 + BUB.FB * u; fy = 2 + BUB.FB * u;
      const side = Math.min(190, fx - BUB.FB * u - 12), h = Math.min(120, (WH - 80) / Math.max(1, Math.ceil(n / 2)));
      foes.forEach((s, i) => { const L = i % 2 === 0; cards[s] = { x: L ? W / 2 - FW * u / 2 - side - 6 : W / 2 + FW * u / 2 + 6, y: 70 + Math.floor(i / 2) * (h + 6), w: side, h }; });
    } else {
      const top = 70; u = Math.min((W - 2) / FW, (WH - top - 6) / FHH);
      const h = Math.min(136, WH - FHH * u - 8), cwd = Math.min(h * 1.75, (W - 6) / Math.max(1, n)), pad = Math.max(0, (WH - FHH * u - h - 8) / 3); // 長手機多出來的高度平均分開
      fx = (W - FW * u) / 2 + BUB.FB * u; fy = pad * 2 + h + 6 + BUB.FB * u;
      foes.forEach((s, i) => { cards[s] = { x: W / 2 - n * cwd / 2 + i * cwd + 2, y: pad + 1, w: cwd - 4, h }; });
    }
  }
  function card(s, k, T) { // 對手的縮圖卡片
    const o = opp[s] || {}, hit = o.hit ? Math.max(0, 1 - (T - o.hit) / 0.4) : 0, aimed = target === s;
    ctx.save();
    if (hit) ctx.translate((Math.random() - 0.5) * 6 * hit, (Math.random() - 0.5) * 6 * hit);
    ctx.fillStyle = 'rgba(18,48,120,.72)'; box(k.x, k.y, k.w, k.h, 13); ctx.fill();
    ctx.lineWidth = aimed ? 3.5 : 2; ctx.strokeStyle = aimed ? '#ffd23f' : hit ? '#ff8a7a' : 'rgba(255,255,255,.85)'; ctx.stroke();
    const bh = k.h - 8, d = Math.min(bh / 10.2, k.w * 0.56 / 8), bx = k.x + 5, by = k.y + 4 + (bh - d * 10.2) / 2;
    ctx.fillStyle = 'rgba(10,20,70,.55)'; box(bx, by, d * 8, d * 10.2, 4); ctx.fill();
    if (o.b && !o.o) {
      let r = 0, c = 0; const par = +o.b[0];
      for (let i = 1; i < o.b.length; i++) {
        const od = (r + par) & 1, v = +o.b[i];
        if (v && r < 11) { ctx.fillStyle = BUB_COL[v]; ctx.beginPath(); ctx.arc(bx + (c + 0.5 + (od ? 0.5 : 0)) * d, by + (0.5 + r * BUB.H) * d, d * 0.48, 0, 6.3); ctx.fill(); }
        c++; if (c >= 8) { c = 0; r++; }
      }
    }
    const rx = bx + d * 8, cx = rx + (k.x + k.w - rx) / 2, hs = Math.min(k.h * 0.52, k.w * 0.36);
    const im = CHAR_IMG[s].head, hh = Math.min(hs, (k.x + k.w - rx - 6) * (im.naturalHeight || 1) / (im.naturalWidth || 1)); // 寬的角色縮小一點,不要超出卡片
    ctx.globalAlpha = o.o ? 0.45 : 1; C.char(s, cx, k.y + k.h * 0.36, hh, true); ctx.globalAlpha = 1;
    const nm = pinfo(s).name; txt(nm.length > 4 ? nm.slice(0, 4) : nm, cx, k.y + k.h * 0.77, Math.min(12, k.w * 0.115), '#fff');
    if (o.o) txt('出局', bx + d * 4, by + d * 5, d * 2.6, '#ff9d92');
    else if (o.p) txt('+' + o.p, bx + d * 4, by + d * 9, d * 2.4, '#ffdf6a', 'center', '#a02525');
    if (aimed) { ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, k.y + k.h * 0.36, hs * 0.62, 0, 6.3); ctx.stroke(); }
    ctx.restore();
  }

  function draw() {
    layout();
    const T = now(); ctx.clearRect(0, 0, W, WH);
    for (const s in cards) card(+s, cards[s], T);
    ctx.save();
    if (shake) ctx.translate((Math.random() - 0.5) * shake * 16, (Math.random() - 0.5) * shake * 16);
    const F = BUB.FB;
    const pg = ctx.createLinearGradient(0, Y(0), 0, Y(BUB.FH)); // 場地是半透明的,看得到後面的天空島
    pg.addColorStop(0, 'rgba(52,58,150,.62)'); pg.addColorStop(0.6, 'rgba(44,40,128,.66)'); pg.addColorStop(1, 'rgba(46,30,104,.72)');
    ctx.fillStyle = pg; box(X(-0.1), Y(-0.1), (BUB.W + 0.2) * u, (BUB.FH + 0.2) * u, u * 0.3); ctx.fill();
    if (has(BUB_FRAME)) ctx.drawImage(BUB_FRAME, X(-F), Y(-F), (BUB.W + 2 * F) * u, (BUB.FH + 2 * F) * u);
    else { ctx.fillStyle = '#2f4fb0'; box(X(-F), Y(-F), (BUB.W + 2 * F) * u, (BUB.FH + 2 * F) * u, 14); ctx.fill(); }
    ctx.save(); box(X(0), Y(0), BUB.W * u, BUB.FH * u, u * 0.3); ctx.clip();
    const dep = b ? b.depth() : 0, dead = 0.5 + (BUB.ROWS - 1) * BUB.H + 0.5, danger = live && dep >= BUB.ROWS - 2;
    if (danger || hurt) { const g = ctx.createLinearGradient(0, Y(5), 0, Y(11.9)); g.addColorStop(0, 'rgba(255,60,60,0)'); g.addColorStop(1, `rgba(255,60,60,${Math.max(hurt, danger ? 0.3 + 0.15 * Math.sin(T * 8) : 0)})`); ctx.fillStyle = g; ctx.fillRect(X(0), Y(0), 8 * u, 11.9 * u); }
    ctx.setLineDash([u * 0.24, u * 0.2]); ctx.lineWidth = 2.5; ctx.strokeStyle = danger ? '#ff6b5e' : 'rgba(255,255,255,.4)'; // 死亡線
    ctx.beginPath(); ctx.moveTo(X(0.1), Y(dead)); ctx.lineTo(X(7.9), Y(dead)); ctx.stroke(); ctx.setLineDash([]);
    if (b) {
      const off = shift ? -BUB.H * shift * shift : 0, hid = new Set(rise.map(p => p.r + ',' + p.c)), wm = {};
      wob.forEach(w => { wm[w.r + ',' + w.c] = Math.sin(Math.PI * Math.min(1, w.t / 0.22)) * 0.13; });
      const near = live && rowAt - T < 1.6 && shift === 0 ? Math.sin(T * 45) * 0.03 : 0; // 快要多一列時微微震動
      b.rows.forEach((row, r) => row.forEach((v, c) => {
        if (!v || hid.has(r + ',' + c)) return;
        let x = b.x(r, c), y = b.y(r) + off; const w = wm[r + ',' + c];
        if (w) { const q = wob.find(o => o.r === r && o.c === c); x += q.dx * w; y += q.dy * w; }
        spr(v, X(x + near), Y(y), u);
      }));
      rise.forEach(p => { const k = Math.max(0, Math.min(1, p.t / 0.28)), y1 = b.y(p.r); spr(p.v, X(b.x(p.r, p.c)), Y(12.5 + (y1 - 12.5) * (1 - Math.pow(1 - k, 2))), u); });
      // 瞄準線
      if (live && !ball) {
        const key = ang.toFixed(3) + b.shots + ',' + b.lines + b.cur;
        if (key !== gKey) { gKey = key; guide = b.trace(ang); }
        if (guide) {
          const al = aiming && !cancel ? 0.95 : 0.35, P = guide.path; let left = 1.7 - (T * 2.4 % 0.52), first = true;
          ctx.fillStyle = BUB_COL[b.cur];
          for (let i = 0; i < P.length - 1; i++) {
            const dx = P[i + 1][0] - P[i][0], dy = P[i + 1][1] - P[i][1], L = Math.hypot(dx, dy); let d = first ? left : left; first = false;
            for (; d < L; d += 0.52) { const x = X(P[i][0] + dx * d / L), y = Y(P[i][1] + dy * d / L); ctx.globalAlpha = al; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, u * 0.1, 0, 6.3); ctx.fill(); ctx.fillStyle = BUB_COL[b.cur]; ctx.beginPath(); ctx.arc(x, y, u * 0.065, 0, 6.3); ctx.fill(); }
            left = d - L;
          }
          ctx.globalAlpha = 1;
          if (aiming && !cancel) { const gx = X(b.x(guide.r, guide.c)), gy = Y(b.y(guide.r)); spr(b.cur, gx, gy, u * 0.96, 0, 0.45); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(gx, gy, u * 0.47, 0, 6.3); ctx.stroke(); }
        }
      }
    }
    // 大砲、角色、下一顆
    const cx = X(4), cy = Y(BUB.CY), sw = 1.95 * u, hop = T < cheer ? Math.abs(Math.sin(T * 11)) * 0.22 : Math.sin(T * 2.4) * 0.03;
    ctx.fillStyle = 'rgba(8,14,60,.35)'; ctx.beginPath(); ctx.ellipse(X(6.75), Y(11.72), u * 0.62, u * 0.13, 0, 0, 6.3); ctx.fill();
    C.char(me, X(6.75), Y(11.75 - hop), u * 2.05, false, true);
    if (has(BUB_BARREL)) {
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang);
      const s = 2.3 * u; ctx.drawImage(BUB_BARREL, -s / 2, -s / 2 + kick * u * 0.22, s, s); ctx.restore();
    }
    if (b && !ball && live) spr(b.cur, X(4 + Math.sin(ang) * 1.12), Y(BUB.CY - Math.cos(ang) * 1.12), u * Math.min(1, 0.6 + (1 - kick) * 0.4));
    if (has(BUB_BASE)) { const bh = sw * BUB_BASE.naturalHeight / BUB_BASE.naturalWidth; ctx.drawImage(BUB_BASE, cx - sw / 2, Y(11.88) - bh, sw, bh); }
    if (b && live) {
      ctx.fillStyle = 'rgba(255,255,255,.16)'; ctx.beginPath(); ctx.arc(X(1.35), Y(11.02), u * 0.66, 0, 6.3); ctx.fill();
      spr(b.next, X(1.35), Y(11.02), u * 0.86); txt('點我交換', X(1.35), Y(11.66), u * 0.3, '#fff');
      const fl = fuse - T; if (fl < 3 && !ball) txt(String(Math.max(1, Math.ceil(fl))), cx, Y(11.35), u * 0.85, '#ffe14a', 'center', '#a02525');
      if (b.pend) { const j = Math.sin(T * 12) * 0.04; spr(7, X(0.55 + j), Y(10.05), u * 0.7); txt('+' + b.pend, X(1.3 + j), Y(10.07), u * 0.62, '#ffdf6a', 'center', '#a02525'); }
    }
    if (ball) spr(ball.v, X(ball.x), Y(ball.y), u);
    pops.forEach(p => { if (p.t < 0) spr(p.v, X(p.x), Y(p.y), u); else { const k = p.t / 0.16; spr(p.v, X(p.x), Y(p.y), u * (1 + k * 0.45), 0, 1 - k); } });
    drops.forEach(p => spr(p.v, X(p.x), Y(p.y), u, p.rot));
    rings.forEach(p => { const k = p.t / 0.3; ctx.globalAlpha = 1 - k; ctx.strokeStyle = p.col; ctx.lineWidth = u * 0.14 * (1 - k) + 0.5; ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), u * (0.3 + p.r * k), 0, 6.3); ctx.stroke(); });
    parts.forEach(p => { ctx.globalAlpha = 1 - p.t / p.life; ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), u * p.r, 0, 6.3); ctx.fill(); });
    ctx.globalAlpha = 1;
    if (live) { // 上緣的進度條:滿了就多一列
      const k = Math.max(0, Math.min(1, 1 - (rowAt - T) / b.gap()));
      ctx.fillStyle = 'rgba(8,14,60,.5)'; ctx.fillRect(X(0), Y(0), 8 * u, u * 0.13); ctx.fillStyle = k > 0.8 ? '#ff6b5e' : '#ffd23f'; ctx.fillRect(X(0), Y(0), 8 * u * k, u * 0.13);
    }
    ctx.restore();
    floats.forEach(p => { const k = p.t / 1.25, s = p.t < 0.15 ? 0.5 + p.t / 0.15 * 0.6 : p.t < 0.25 ? 1.1 - (p.t - 0.15) : 1; ctx.globalAlpha = Math.min(1, (1 - k) * 3); txt(p.text, X(p.x), Y(p.y - p.t * 0.7), p.size * u * s, p.col); });
    ctx.globalAlpha = 1;
    if (b) { // 時間、局數:掛在外框上緣中間的小牌子
      const left = t0 ? Math.max(0, Math.min(BUB.LIMIT, Math.ceil(BUB.LIMIT - (T - t0)))) : BUB.LIMIT, s = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
      ctx.fillStyle = left <= 10 ? '#e8452f' : '#233a8c'; box(X(4) - u * 1.75, Y(-0.52), u * 3.5, u * 0.56, u * 0.28); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
      ctx.font = `700 ${u * 0.37}px ${FONT}`; ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(`第 ${rd}/${RN} 局  ${s}`, X(4), Y(-0.225));
    }
    ctx.restore();
    orbs.forEach(o => { // 丟出去的泡泡
      const k = Math.max(0, Math.min(1, o.t / o.life)), e = k * k * (3 - 2 * k), at = s => (s === me ? [X(4), Y(9)] : cards[s] ? [cards[s].x + cards[s].w * 0.3, cards[s].y + cards[s].h / 2] : [W / 2, 0]);
      if (o.t < 0) return; const [x0, y0] = at(o.from), [x1, y1] = at(o.to);
      const x = x0 + (x1 - x0) * e + Math.sin(k * Math.PI) * o.w, y = y0 + (y1 - y0) * e;
      ctx.globalAlpha = 0.35; ctx.fillStyle = BUB_COL[o.v]; ctx.beginPath(); ctx.arc(x, y, u * 0.42, 0, 6.3); ctx.fill(); ctx.globalAlpha = 1; spr(o.v, x, y, u * 0.55);
    });
  }

  // ---------- 操作:按住拖曳瞄準、放開發射;點左下角換泡泡;點對手的卡片指定攻擊 ----------
  const pt = e => { const r = C.cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * WH]; };
  const aimAt = (x, y) => { const dx = x - X(4), dy = Y(BUB.CY) - y; cancel = dy < -0.15 * u; if (!cancel) { ang = Math.max(-BUB.AMAX, Math.min(BUB.AMAX, Math.atan2(dx, Math.max(0.01, dy)))); } };
  const doSwap = () => { if (!live || ball) return; b.swap(); gKey = ''; beep(640, 0.05, 'triangle', 0.08); beep(820, 0.05, 'triangle', 0.07, 0.05); };
  let pid = null;
  V.root.addEventListener('pointerdown', e => {
    if (e.target !== C.cv || pid != null) return;
    e.preventDefault();
    const [x, y] = pt(e);
    for (const s in cards) { const k = cards[s]; if (x >= k.x && x <= k.x + k.w && y >= k.y && y <= k.y + k.h) { if (!(opp[s] || {}).o) { target = target === +s ? null : +s; SFX.tap(); } return; } }
    if (!live) return;
    if (x < X(2.5) && x > X(-0.5) && y > Y(10.3)) return doSwap();
    pid = e.pointerId; aiming = true; aimAt(x, y);
  });
  V.root.addEventListener('pointermove', e => { if (e.pointerId === pid && aiming) { const [x, y] = pt(e); aimAt(x, y); } });
  V.root.addEventListener('pointerup', e => { if (e.pointerId !== pid) return; pid = null; if (aiming && !cancel && live) fire(ang); aiming = false; });
  V.root.addEventListener('pointercancel', e => { if (e.pointerId === pid) { pid = null; aiming = false; } });
  const keys = { l: 0, r: 0 };
  keyCtl(C.cv, { ArrowLeft: [() => { keys.l = 1; }, () => { keys.l = 0; }], ArrowRight: [() => { keys.r = 1; }, () => { keys.r = 0; }], ' ': [() => { if (live) fire(ang); }], ArrowUp: [() => { if (live) fire(ang); }], ArrowDown: [doSwap] });

  let last = performance.now();
  const loop = t => {
    if (!C.alive()) { clearTimeout(repT); return; }
    const dt = Math.min(0.05, Math.max(0, (t - last) / 1000)); last = t;
    if (keys.l || keys.r) ang = Math.max(-BUB.AMAX, Math.min(BUB.AMAX, ang + (keys.r - keys.l) * dt * 1.5));
    update(dt); draw();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  V.on = m => {
    if (m.e === 'prep') {
      order = m.order; rd = m.rd; RN = m.R; b = null; live = false; t0 = 0; pops = []; drops = []; rise = []; orbs = []; floats = []; ball = null; queued = null; target = null;
      order.forEach(s => { opp[s] = {}; });
      C.overlay(`<div class="bubicon">${gico(GAME.bubble)}</div><div>第 ${m.rd} / ${m.R} 局</div><div class="small">按住拖曳瞄準,放開發射<br>三顆同色就會消掉,消越多丟給對手越多!</div>`);
    } else if (m.e === 'go') {
      order = m.order; rd = m.rd; RN = m.R; b = new BubBoard(m.seed, m.colors); opp[me] = {};
      order.forEach(s => { opp[s] = { b: b.str(), p: 0 }; });
      live = order.includes(me); ang = 0; ball = null; warned = false; lastSec = 99; gKey = ''; shift = 1; busy = 0; hurt = 0; aiming = false; queued = null;
      t0 = now(); rowAt = t0 + BUB.ROW0; fuse = t0 + BUB.FUSE + 2;
      if (!live) { b.rows = []; C.overlay('<div class="small">觀戰中</div>', 1500); }
    } else if (m.e === 'st') {
      const o = opp[m.s] || (opp[m.s] = {}), was = o.o;
      o.b = m.b; o.p = m.p; o.o = m.o;
      if (m.o && !was && m.s !== me) { say(pinfo(m.s).name + ' 出局!', 4, 6, 0.75, '#ffe14a'); SFX.good(); }
      if (m.o && target === m.s) target = null;
    } else if (m.e === 'atk') {
      const n = Math.min(6, m.n);
      for (let i = 0; i < n; i++) orbs.push({ from: m.s, to: m.to, t: -i * 0.05, life: 0.5, v: 1 + (i + m.s) % 6, w: (Math.random() - 0.5) * 90 });
      if (m.to === me && live) { b.pend += m.n; SFX.tick(); report(); } else if (m.s === me) say('攻擊 ' + m.n, 4, 7.7, 0.6, '#ff9d6a');
    } else if (m.e === 'rend') {
      live = false; aiming = false;
      if (order.includes(me) && b) recBest('bubble', b.best, true);
      const w = m.last ? [...m.rk].sort((a, c) => m.tot[c] - m.tot[a])[0] : m.rk[0];
      C.overlay(`<div class="winart">${pinfo(w).full}</div><div>${m.last ? who(w) + ' 總分最高!' : who(w) + ' 贏得第 ' + m.rd + ' 局!'}</div>
        <div class="ffinal">${m.rk.map((s, k) => `<span>${k + 1}. ${pinfo(s).emoji} ${who(s)} <i>+${m.pts[s]}</i><b>${m.tot[s]} 分</b></span>`).join('')}</div>
        <div class="small">${m.reason === 'time' ? '時間到,剩下泡泡最少的人贏' : '撐到最後的人贏'}${m.last ? '' : ' · 下一局馬上開始'}</div>`);
      if (w === me) SFX.win();
    }
  };
}

/* =========================================================
   24. 忙翻天食堂 🍳(合作做菜;程式在 cook.js、cook_core.js、cook3d.js、cook_stage.js,要玩的時候才載入)
   ========================================================= */
const COOK_Q = '?v=' + APP_VERSION + '&t=' + Date.now(), cookLoad = () => import('./cook.js' + COOK_Q);
const cookEnv = () => ({ NET, PLAYERS, CHARS, pinfo, store, SFX, beep, buzz, esc, el, toast, confetti, cdHTML, bcast: hostBroadcast, sendTo: hostSendTo, lobby: hostToLobby, share: shareRoom, addBot, gl, actx: () => actx, muted: () => S.muted, mute: v => { S.muted = v; store.set('muted', v); soundMode(); }, CK: window.COOK_TEST });
function hCook(H) {
  let L = null; const q = [];
  return {
    start() { cookLoad().then(M => { if (NET.game !== H || H.done) return; L = M.host(H, cookEnv()); if (window.COOK_TEST) window.COOK_TEST.host = L; L.start(); q.forEach(a => L.input(...a)); }).catch(e => { console.error(e); if (NET.game === H) { toast('載入失敗,請檢查網路後再試一次'); hostToLobby(); } }); },
    input(s, m) { if (L) L.input(s, m); else q.push([s, m]); },
    presence() { if (L) L.presence(); },
    join(s) { return !!L && L.join(s); }, // 斷線的人回來、有人中途加入
  };
}
function vCook(V) {
  const q = []; V.on = m => q.push(m);
  cookLoad().then(M => { if (!V.root.isConnected) return; M.view(V, cookEnv()); q.forEach(m => V.on(m)); }).catch(e => { console.error(e); toast('載入失敗,請檢查網路後再試一次'); });
}

/* =========================================================
   電腦玩家的行為:聽到房主的廣播,就像真人一樣送出操作
   ========================================================= */
function botsHear(H, m) {
  const fn = BOTS[H.g.id];
  if (!fn) return;
  H.players.forEach(s => {
    const p = NET.players.find(x => x.slot === s);
    if (p && p.bot) fn(H, s, m, botSkill());
  });
}
function botSend(H, s, o) {
  if (H.logic && !H.done && NET.game === H) H.logic.input(s, { t: 'in', ...o });
}

const BOTS = {
  reaction(H, s, m, k) {
    if (m.t !== 'g') return;
    const st = H.bs[s] || (H.bs[s] = { phase: 'idle', round: 0 });
    const slip = (1 - k.sk) * 0.25;
    if (m.e === 'wait') {
      const first = st.round !== m.round;
      st.round = m.round;
      st.phase = 'wait';
      if (first && Math.random() < slip) {
        const r = m.round;
        H.s.after(rand(600, 1400), () => { if (st.round === r && st.phase === 'wait') botSend(H, s, { e: 'early' }); });
      }
    } else if (m.e === 'bomb') {
      st.phase = 'bomb';
      const r = st.round;
      if (Math.random() < slip) H.s.after(rand(300, 800), () => { if (st.round === r && st.phase === 'bomb') botSend(H, s, { e: 'bomb' }); });
    } else if (m.e === 'go') {
      st.phase = 'go';
      const rt = Math.round(rand(250, 520) * k.spd + Math.random() * 120);
      H.s.after(rt, () => botSend(H, s, { e: 'rt', rt }));
    } else st.phase = 'done';
  },

  math(H, s, m, k) {
    if (m.t !== 'g' || m.e !== 'q') return;
    const ans = Function('"use strict";return (' + m.text.replace(/×/g, '*').replace(/−/g, '-').replace(/÷/g, '/') + ')')();
    const v = Math.random() < k.sk ? ans : pick(m.opts.filter(x => x !== ans));
    const rt = Math.round(rand(2500, 6000) * k.spd + m.round * 350);
    H.s.after(rt, () => botSend(H, s, { e: 'ans', v, rt, round: m.round }));
  },

  color(H, s, m, k) {
    if (m.t !== 'g' || m.e !== 'p') return;
    const match = COLORS.find(c => c.n === m.w).c === m.c;
    if (!(match ? Math.random() < 0.5 + k.sk / 2 : Math.random() < (1 - k.sk) * 0.3)) return;
    const rt = Math.round(rand(450, 1100) * k.spd);
    H.s.after(rt, () => botSend(H, s, { e: 'tap', i: m.i, rt }));
  },

  memory(H, s, m, k) {
    if (m.t !== 'g' || m.e !== 'board') return;
    const st = H.bs[s] || (H.bs[s] = { seen: {} });
    m.cells.forEach((c, i) => {
      if (c.m != null) delete st.seen[i];
      else if (c.f && !(i in st.seen) && Math.random() < k.sk + 0.1) st.seen[i] = c.f; // 偶爾「忘記」
    });
    if (m.turn !== s) return;
    const open = m.cells.map((c, i) => (c.f && c.m == null ? i : -1)).filter(i => i >= 0);
    if (open.length >= 2) return;
    clearTimeout(st.timer);
    st.timer = H.s.after(rand(700, 1300) * k.spd, () => {
      let idx = -1;
      const known = Object.keys(st.seen).map(Number).filter(j => !m.cells[j].f);
      if (open.length === 1) {
        const face = m.cells[open[0]].f;
        const j = known.find(x => st.seen[x] === face);
        if (j != null) idx = j;
      } else {
        const byFace = {};
        known.forEach(j => { (byFace[st.seen[j]] = byFace[st.seen[j]] || []).push(j); });
        const pair = Object.values(byFace).find(a => a.length >= 2);
        if (pair) idx = pair[0];
      }
      if (idx < 0) {
        let c = m.cells.map((x, i) => (!x.f && x.m == null && !(i in st.seen) ? i : -1)).filter(i => i >= 0);
        if (!c.length) c = m.cells.map((x, i) => (!x.f && x.m == null ? i : -1)).filter(i => i >= 0);
        if (!c.length) return;
        idx = pick(c);
      }
      botSend(H, s, { e: 'flip', i: idx });
    });
  },

  chess(H, s, m, k) {
    if (m.t !== 'g' || m.e !== 'board' || m.turn !== s) return;
    H.s.after(rand(700, 1400) * k.spd, () => {
      const cells = m.cells, col = m.color[s];
      const hid = cells.map((x, i) => (x && x.h ? i : -1)).filter(i => i >= 0);
      if (!col) return botSend(H, s, { e: 'flip', i: pick(hid) }); // 第一步:還不知道自己是哪一色,隨便翻
      const st = H.bs[s] || (H.bs[s] = {});
      const o = chessAI(cells, col, m.dead || { r: [], b: [] }, NET.level, m.last && m.last.slot !== s ? m.last : null, st.my, m.idle || 0);
      st.my = o && o.e === 'move' ? o : null;
      if (o) botSend(H, s, o);
    });
  },
};

/* 下樓梯的電腦:找下面安全的平台跳下去,站太高就趕快離開 */
BOTS.shaft = (H, s, m) => {
  if (m.t !== 'g' || m.e !== 's') return;
  const st = H.bs[s] || (H.bs[s] = { t: 0, d: 0 });
  const now = Date.now();
  if (now - st.t < [260, 160, 90][NET.level]) return;
  st.t = now;
  const me = m.ps.find(p => p[0] === s);
  if (!me || !me[4]) return;
  const { PW, PH } = SHAFT;
  const x = me[1], cx = x + PW / 2, foot = me[2] + PH;
  const plats = m.pl.map(q => ({ x: q[1], y: q[2], t: q[3], w: q[4] }));
  const on = plats.find(q => Math.abs(q.y - foot) < 3 && x + PW > q.x && x < q.x + q.w);
  let target = null;
  if (on && on.y > 110 && on.t !== 1 && on.t !== 5) target = on;
  else {
    let best = Infinity;
    plats.forEach(q => {
      if (q === on || q.y <= foot + 4 || q.y > foot + 220) return;
      const sc = (q.y - foot) * 0.4 + Math.abs(q.x + q.w / 2 - cx) + (q.t === 1 ? 400 : 0) + (q.t === 5 ? 60 : 0);
      if (sc < best) { best = sc; target = q; }
    });
  }
  let d = 0;
  if (target) {
    const tc = target.x + target.w / 2;
    if (Math.abs(tc - cx) > 6) d = Math.sign(tc - cx);
    if (target !== on && on && Math.abs(tc - cx) <= 6) d = cx < on.x + on.w / 2 ? -1 : 1; // 目標在正下方:先走到邊緣
  }
  if (Math.random() > botSkill().sk) d = rand(-1, 1);
  if (d !== st.d) { st.d = d; botSend(H, s, { e: 'mv', d }); }
};

/* 九子棋的電腦:能成三就成三、擋住對方快成三的點、吃對方最有威脅的棋 */
BOTS.morris = (H, s, m, k) => {
  if (m.t !== 'g' || m.e !== 'board' || m.turn !== s) return;
  H.s.after(rand(700, 1300) * k.spd, () => {
    const b = m.b, o = m.fighters.find(x => x !== s), sk = k.sk;
    const act = obj => botSend(H, s, obj);
    const noise = () => Math.random() * (1 - sk) * 120;
    const oFly = m.hand[o] === 0 && m.cnt[o] === 3;
    // 對方下一步能不能走到 i(擺子階段或飛子時任何空點都可以)
    const oReach = (bb, i) => m.hand[o] > 0 || oFly || NMM_ADJ[i].some(n => bb[n] === o);
    const best = list => list.sort((x, y) => y.sc - x.sc)[0];
    if (m.rm) {
      const cand = nmmRemovable(b, o).map(i => {
        let sc = noise() + NMM_ADJ[i].filter(n => b[n] == null).length * 3;
        nmmMillsAt(i).forEach(ml => { if (ml.filter(q => b[q] === o).length === 2 && ml.some(q => b[q] == null)) sc += 40; });
        return { i, sc };
      });
      if (cand.length) act({ e: 'remove', i: best(cand).i });
      return;
    }
    const empties = b.map((x, i) => (x == null ? i : -1)).filter(i => i >= 0);
    if (m.hand[s] > 0) {
      const cand = empties.map(i => ({
        i,
        sc: (nmmMakesMill(b, i, s) ? 100 : 0) + (nmmMakesMill(b, i, o) ? 60 : 0) + NMM_ADJ[i].length * 4
          + nmmMillsAt(i).filter(ml => ml.every(q => q === i || b[q] == null || b[q] === s)).length * 6 + noise(),
      }));
      act({ e: 'place', i: best(cand).i });
      return;
    }
    const fly = m.cnt[s] === 3;
    const cand = nmmMoves(b, s, fly).map(([f, t]) => {
      const bb = b.slice(); bb[f] = null;
      let sc = noise();
      if (nmmMakesMill(bb, t, s)) sc += 100;
      if (nmmMakesMill(b, t, o) && oReach(b, t)) sc += 55; // 擋住對方
      bb[t] = s;
      if (nmmMakesMill(bb, f, o) && oReach(bb, f)) sc -= 45; // 走開會讓對方成三
      sc += NMM_ADJ[t].filter(n => bb[n] == null).length * 2;
      return { f, t, sc };
    });
    if (cand.length) { const c = best(cand); act({ e: 'move', from: c.f, to: c.t }); }
  });
};

/* 心臟病的電腦:看到一樣就拍(越強越快、越少漏拍),偶爾會被很像的數字騙到 */
BOTS.heart = (H, s, m, k) => {
  if (m.t !== 'g' || m.e !== 'st' || !m.order.includes(s)) return;
  if (m.ev === 'flip' && m.phase === 'match') {
    if (Math.random() < (1 - k.sk) * 0.2) return;
    const rt = Math.round((rand(320, 680) + rand(0, 220)) * k.spd);
    H.s.after(rt, () => botSend(H, s, { e: 'slap', k: m.k, rt }));
  } else if (m.ev === 'flip' && Math.abs(heartRank(m.card) - m.said) === 1 && Math.random() < (1 - k.sk) * 0.12) {
    H.s.after(rand(350, 700), () => botSend(H, s, { e: 'slap', k: m.k, rt: 500 }));
  }
  if (m.phase === 'play' && m.turn === s && (m.ev === 'flip' || m.ev === 'turn' || m.ev === 'miss')) {
    H.s.after(Math.round(rand(700, 1300) * k.spd), () => botSend(H, s, { e: 'flip', k: m.k }));
  }
};

/* 轟炸超人的電腦:先算出每一格多久後會被炸到;危險就逃到安全的格子,
   安全時去撿道具、炸木箱、靠近對手;放炸彈前一定先確認有路可以逃(越弱越常判斷失誤) */
BOTS.bomb = (H, s, m, k) => {
  if (m.t !== 'g' || m.e !== 's') return;
  const st = H.bs[s] || (H.bs[s] = { t: 0, d: -1, g: '', last: 0, rd: 0 });
  if (m.gd) st.g = m.gd;
  if (m.rd !== st.rd) { st.rd = m.rd; st.d = -1; st.last = 0; }
  const now = Date.now();
  if (now - st.t < [150, 100, 70][NET.level] || m.ph !== 'play' || !st.g) return;
  st.t = now;
  const me = m.ps.find(p => p[0] === s);
  if (!me || !me[3]) return;
  const GW = BOMB.W, GH = BOMB.H, g = st.g;
  const mc = Math.floor(me[1]), mr = Math.floor(me[2]), myI = mr * GW + mc;
  const spd = me[9] === 'slow' ? 1.6 : me[8] / 10;
  const bombCell = new Map(m.bm.map(b => [Math.floor(b[2]) * GW + Math.floor(b[1]), b]));
  const solid = i => g[i] === '1' || g[i] === '2';
  // 每一格多久後會有火焰(秒);連鎖爆炸:被炸到的炸彈會提早爆
  function dangerMap(extra) {
    const dg = new Array(GW * GH).fill(Infinity);
    m.fl.forEach(([i]) => { dg[i] = 0; });
    const bs = m.bm.map(b => ({ i: Math.floor(b[2]) * GW + Math.floor(b[1]), t: b[3] / 10, r: b[4] }));
    if (extra) bs.push(extra);
    bs.sort((a, b) => a.t - b.t);
    for (let pass = 0; pass < 2; pass++) {
      for (const b of bs) {
        const c = b.i % GW, r = Math.floor(b.i / GW);
        b.t = Math.min(b.t, dg[b.i]);
        dg[b.i] = Math.min(dg[b.i], b.t);
        for (let d = 1; d <= 4; d++) {
          for (let q = 1; q <= b.r; q++) {
            const i = (r + BOMB_DY[d] * q) * GW + c + BOMB_DX[d] * q;
            if (g[i] === '1') break;
            dg[i] = Math.min(dg[i], b.t);
            if (g[i] === '2') break;
          }
        }
      }
    }
    return dg;
  }
  // 從我現在的格子往外找路(不能穿過牆、木箱、別的炸彈、正在燒的火)
  function bfs(dg, from) {
    const dist = new Array(GW * GH).fill(-1), prev = new Array(GW * GH).fill(-1), q = [from];
    dist[from] = 0;
    while (q.length) {
      const i = q.shift(), c = i % GW, r = Math.floor(i / GW);
      for (let d = 1; d <= 4; d++) {
        const j = (r + BOMB_DY[d]) * GW + c + BOMB_DX[d];
        if (dist[j] >= 0 || solid(j) || (bombCell.has(j) && j !== from)) continue;
        const arrive = (dist[i] + 1) / spd;
        if (dg[j] <= arrive + 0.35 && dg[j] >= arrive - 0.6) continue; // 走到那裡時剛好在燒
        dist[j] = dist[i] + 1; prev[j] = i; q.push(j);
      }
    }
    return { dist, prev };
  }
  const firstStep = (prev, to, from) => { let i = to; while (prev[i] !== from && prev[i] >= 0) i = prev[i]; return i; };
  const sloppy = Math.random() > k.sk + 0.04;
  const dg = dangerMap();
  let target = -1;

  if (dg[myI] < Infinity && !(sloppy && Math.random() < 0.3)) { // 我站的地方會被炸到:逃!
    const { dist, prev } = bfs(dg, myI);
    let best = Infinity;
    dist.forEach((dd, i) => { if (dd >= 0 && dg[i] === Infinity && dd < best) { best = dd; target = firstStep(prev, i, myI); } });
    if (target < 0) target = myI;
  } else {
    const myBombs = m.bm.filter(b => b[5] === s).length;
    const enemies = m.ps.filter(p => p[0] !== s && p[3]);
    // 要不要在這裡放炸彈?旁邊有木箱,或對手在炸得到的直線上
    let worth = 0;
    for (let d = 1; d <= 4; d++) {
      for (let q = 1; q <= me[7]; q++) {
        const c = mc + BOMB_DX[d] * q, r = mr + BOMB_DY[d] * q, i = r * GW + c;
        if (g[i] === '1') break;
        if (g[i] === '2') { worth += q === 1 ? 2 : 1; break; }
        if (enemies.some(p => Math.floor(p[1]) === c && Math.floor(p[2]) === r)) worth += 4;
      }
    }
    if (worth >= 2 && myBombs < me[6] && me[9] !== 'nob' && !bombCell.has(myI) && now - st.last > 600) {
      const dg2 = dangerMap({ i: myI, t: 2.5, r: me[7] });
      const { dist } = bfs(dg2, myI);
      const canFlee = dist.some((dd, i) => dd > 0 && dg2[i] === Infinity && dd / spd < 2.0);
      if (canFlee || (sloppy && Math.random() < 0.25)) { st.last = now; botSend(H, s, { e: 'bomb' }); return; }
    }
    const { dist, prev } = bfs(dg, myI);
    let best = Infinity, goal = -1;
    dist.forEach((dd, i) => {
      if (dd < 0 || dg[i] < Infinity) return;
      let sc = Infinity;
      if (g[i] === 'f') return; // 詛咒不撿
      if (g[i] >= 'a') sc = dd - 6; // 道具優先
      else {
        const c = i % GW, r = Math.floor(i / GW);
        const nearBox = [1, 2, 3, 4].some(d => g[(r + BOMB_DY[d]) * GW + c + BOMB_DX[d]] === '2');
        const nearFoe = enemies.some(p => Math.abs(Math.floor(p[1]) - c) + Math.abs(Math.floor(p[2]) - r) <= 2);
        if (nearBox) sc = dd + 1;
        if (nearFoe) sc = Math.min(sc, dd + 2);
      }
      if (sc < best) { best = sc; goal = i; }
    });
    if (goal >= 0 && goal !== myI) target = firstStep(prev, goal, myI);
    else target = myI;
  }
  // 朝目標格子的中心走
  const tx = target % GW + 0.5, ty = Math.floor(target / GW) + 0.5, dx = tx - me[1], dy = ty - me[2];
  let d = 0;
  if (Math.abs(dx) > 0.08 || Math.abs(dy) > 0.08) d = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 2 : 4) : (dy > 0 ? 3 : 1);
  if (me[9] === 'rev') d = [0, 3, 4, 1, 2][d];
  if (d !== st.d) { st.d = d; botSend(H, s, { e: 'mv', d }); }
};

/* 跳棋的電腦:用跟「時間到自動走」一樣的評分,越弱隨機性越大 */
BOTS.checkers = (H, s, m, k) => {
  if (m.t !== 'g' || m.e !== 'st' || m.turn !== s || m.done || m.intro) return;
  const st = H.bs[s] || (H.bs[s] = { turns: -1 });
  if (st.turns === m.turns) return;
  st.turns = m.turns;
  const occ = m.occ.slice();
  H.s.after(Math.round(rand(900, 1700) * k.spd), () => {
    const b = chkBestMove(occ, s, m.homes[s], (1 - k.sk) * 40);
    if (b) botSend(H, s, { e: 'move', from: b.f, to: b.t });
  });
};

/* 填色大作戰的電腦:每步選吞最多格的顏色;越弱越常選錯、想越久 */
BOTS.flood = (H, s, m, k) => {
  if (m.t !== 'g' || m.e !== 'round' || !m.order.includes(s)) return;
  const n = m.n, g = [...m.grid].map(Number), rd = m.rd;
  const st = H.bs[s] = { rd };
  let i = 0;
  const step = () => {
    if (H.bs[s] !== st || floodDone(g, n) || i >= m.limit) return;
    let c;
    if (Math.random() < (1 - k.sk) * 0.45) c = pick(FLOOD_COLORS.map((_, k) => k).filter(x => x !== g[0]));
    else c = floodGreedy(g, n)[0];
    floodApply(g, n, c);
    botSend(H, s, { e: 'mv', c, i: i++ });
    H.s.after(Math.round(rand(900, 1900) * k.spd * (0.7 + n / 30)), step);
  };
  H.s.after(Math.round(rand(1200, 2200) * k.spd), step);
};

/* 停車大對決的電腦:照著每關存好的解法開,越強開越快、越少撞車 */
BOTS.parking = (H, s, m, k) => {
  if (m.t !== 'g' || m.e !== 'round' || !m.order.includes(s)) return;
  const fr = (a, b) => a + Math.random() * (b - a);
  const Lv = parkLevel(m.lv), path = pkReplay(Lv, PK_PATH[m.lv - 1]), st = H.bs[s] = { rd: m.rd };
  const vf = 1.8 + k.sk * 1.4, vr = 1.1 + k.sk * 0.8, pause = 1.4 - k.sk * 0.6; // 比人慢一點,手機上才有得拚
  const cr = Math.random() < (1 - k.sk) * 0.9 ? 1 + Math.floor(Math.random() * (1 + (1 - k.sk) * 2.5)) : 0;
  let t = fr(0.6, 1.6) * k.spd;
  const tl = [[t, path[0][0], path[0][1], path[0][2]]];
  for (let i = 1; i < path.length; i++) {
    t += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]) / (path[i][3] > 0 ? vf : vr);
    if (i > 1 && path[i][3] !== path[i - 1][3]) t += pause;
    tl.push([t, path[i][0], path[i][1], path[i][2]]);
  }
  const stretch = 1 + cr * 0.12 + (1 - k.sk) * fr(0.1, 0.4) + fr(0, 0.15), t0 = Date.now(); // 撞車、猶豫都會拖時間
  const tick = () => {
    if (H.bs[s] !== st) return;
    const u = (Date.now() - t0) / 1000 / stretch;
    let i = 0;
    while (i < tl.length - 1 && tl[i + 1][0] < u) i++;
    const A = tl[i], B = tl[Math.min(i + 1, tl.length - 1)], f = B[0] > A[0] ? Math.max(0, Math.min(1, (u - A[0]) / (B[0] - A[0]))) : 1;
    botSend(H, s, { e: 'pos', x: A[1] + (B[1] - A[1]) * f, y: A[2] + (B[2] - A[2]) * f, a: A[3] + (B[3] - A[3]) * f });
    if (u >= t) { if (!Lv.thief || t * stretch < Lv.thief) botSend(H, s, { e: 'done', ms: Math.round(t * stretch * 1000), pen: cr * 2, cr }); }
    else H.s.after(200, tick);
  };
  H.s.after(200, tick);
};

/* 大老二的電腦:能壓就出最小的那組,自己起頭時先丟五張牌或對子;越弱越常亂過 */
BOTS.big2 = (H, s, m, k) => {
  const st = H.bs[s] || (H.bs[s] = { tok: 0, hand: [] });
  if (m.t !== 'g') return;
  if (m.e === 'hand') { st.hand = m.hand; return; }
  if (m.e !== 'st' || m.done || m.rend || m.intro || m.turn !== s) return;
  const id = ++st.tok;
  H.s.after(Math.round(rand(900, 1800) * k.spd), () => {
    if (st.tok !== id) return;
    const b = b2Choose(st.hand, m.table, m.must, (1 - k.sk) * 0.6);
    if (b) botSend(H, s, { e: 'play', cards: b.cards });
    else if (m.table) botSend(H, s, { e: 'pass' });
  });
};
/* 排七的電腦:能接就挑「後面自己還有牌可以接」的那張,接不上就蓋點數最小的 */
BOTS.seven = (H, s, m, k) => {
  const st = H.bs[s] || (H.bs[s] = { tok: 0, hand: [] });
  if (m.t !== 'g') return;
  if (m.e === 'hand') { st.hand = m.hand; return; }
  if (m.e !== 'st' || m.done || m.intro || m.turn !== s) return;
  const id = ++st.tok;
  H.s.after(Math.round(rand(800, 1500) * k.spd), () => { if (st.tok === id) botSend(H, s, sevChoose(st.hand, m.board, m.first, 1 - k.sk)); });
};

/* 專注力方格的電腦:每隔一小段時間「點」下一個數字,越強越快;弱的偶爾會點錯 */
BOTS.schulte = (H, s, m, k) => {
  if (m.t !== 'g' || m.e !== 'round' || !m.order.includes(s)) return;
  const N = m.n * m.n, st = H.bs[s] = { rd: m.rd }, per = rand(850, 1250) * k.spd * (1.3 - k.sk * 0.5) * (1 + m.n * 0.04);
  let t = rand(500, 1200), miss = 0;
  for (let i = 1; i <= N; i++) {
    t += per * (0.8 + Math.random() * 0.45);
    if (Math.random() < (1 - k.sk) * 0.05) miss++;
    const mm = miss;
    H.s.after(Math.round(t), () => { if (H.bs[s] === st) botSend(H, s, { e: 'p', k: i, miss: mm }); });
  }
};

BOTS.tower = (H, s, m, k) => { // 每隔一段時間「蓋好一層」或「掉一層」,越高越容易失手
  if (m.t !== 'g' || m.e !== 'go' || !m.order.includes(s)) return;
  const st = H.bs[s] = { fl: 0, pts: 0, lv: TOWER.LIVES, combo: 0 }, end = Date.now() + m.T * 1000;
  const step = () => {
    if (H.bs[s] !== st || st.lv <= 0 || Date.now() > end) return;
    if (Math.random() < Math.min(0.5, (1 - k.sk) * 0.25 + st.fl * 0.007)) { st.lv--; st.combo = 0; }
    else {
      st.fl++;
      if (Math.random() < 0.1 + k.sk * 0.35) { if (++st.combo % 3 === 0 && st.lv < TOWER.LIVES) st.lv++; st.pts += TOWER.PTS * towerMult(st.combo); } else { st.combo = 0; st.pts += TOWER.PTS; }
    }
    botSend(H, s, { e: 'p', fl: st.fl, pts: st.pts, lv: st.lv });
    H.s.after(Math.round(towerPeriod(st.fl) * 1000 * (0.5 + Math.random() * 0.5) * k.spd + 450), step);
  };
  H.s.after(rand(1200, 2200), step);
};

BOTS.bubble = (H, s, m, k) => { // 電腦真的在打一盤:自己的場地、一樣的上升速度,找角度時依強度加一點失誤
  if (m.t !== 'g') return;
  const st = H.bs[s] || (H.bs[s] = { id: 0, b: null });
  if (m.e === 'atk') { if (m.to === s && st.b) st.b.pend += m.n; return; }
  if (m.e === 'rend') { st.id++; st.b = null; return; }
  if (m.e !== 'go' || !m.order.includes(s)) return;
  const id = ++st.id, b = st.b = new BubBoard(m.seed, m.colors), t0 = performance.now(), sec = () => (performance.now() - t0) / 1000;
  let rowAt = BUB.ROW0;
  const alive = () => st.id === id && !b.out;
  const send = () => botSend(H, s, { e: 'st', b: b.str(), p: b.pend, n: b.count(), o: b.out ? 1 : 0 });
  const rows = () => {
    if (!alive()) return;
    if (sec() >= rowAt) { b.addRow(); rowAt = sec() + b.gap(); send(); }
    H.s.after(300, rows);
  };
  const think = () => {
    if (!alive()) return;
    const A = b.aim(b.cur, k.sk);
    H.s.after(60, () => { // 分兩次算,手機才不會卡一下
      if (!alive()) return;
      const B = b.aim(b.next, k.sk); let a = A;
      if (B.s > A.s + 3) { b.swap(); a = B; }
      const t = b.trace(a.a + (Math.random() - 0.5) * (1 - k.sk) * 0.2);
      if (t) {
        b.fever = sec() > BUB.FEVER;
        const r = b.land(t.r, t.c, b.cur);
        if (r.atk) botSend(H, s, { e: 'atk', n: r.atk });
      } else b.out = true;
      send();
      H.s.after(Math.round(rand(1500, 2800) * k.spd), think);
    });
  };
  H.s.after(300, rows);
  H.s.after(rand(1200, 2200), think);
};

BOTS.g2048 = (H, s, m, k) => { // 每隔一段時間加一次分數,越後面每步分數越高;最大方塊用分數估
  if (m.t !== 'g' || m.e !== 'go' || !m.order.includes(s)) return;
  const st = H.bs[s] = { sc: 0, n: 0 }, end = Date.now() + m.T * 1000;
  const step = () => {
    if (H.bs[s] !== st || Date.now() > end) return;
    st.n++;
    st.sc += Math.round((6 + 40 * (1 - Math.exp(-st.n / 150))) * (0.55 + Math.random() * 0.9) * k.sk); // 越後面每步分數越高,但漸漸趨緩(時間可以選到 10 分鐘)
    let mx = 2; while (mx * 8 <= st.sc) mx *= 2;
    botSend(H, s, { e: 'p', sc: st.sc, mx });
    H.s.after(Math.round(rand(650, 1050) * k.spd), step);
  };
  H.s.after(rand(1000, 1800), step);
};

const xqOuts = (h, melds, vis) => xqWaits(h, melds).reduce((t, key) => t + XQ_TILES.filter((tt, i) => tt.c * 7 + tt.k === key && !vis.has(i)).length, 0); // 還能湊成胡牌的牌,場上還剩幾張沒現身
BOTS.star = (H, s, m, k) => { // 每隔一兩秒送達一顆;越厲害越常「正中」、越少失手
  if (m.t !== 'g' || m.e !== 'go' || !m.order.includes(s)) return;
  const st = H.bs[s] = { i: 0, pts: 0, combo: 0 }, end = Date.now() + m.T * 1000;
  const step = () => {
    if (H.bs[s] !== st || Date.now() > end) return;
    const miss = Math.random() < 0.05 + (1 - k.sk) * 0.4;
    if (miss) st.combo = 0;
    else { st.i++; st.combo = Math.random() < k.sk * 0.55 ? st.combo + 1 : 0; st.pts += STAR.PTS * starMult(st.combo) + (Math.random() < 0.4 ? 3 : 0); botSend(H, s, { e: 'p', pts: st.pts, i: st.i, n: st.i }); }
    H.s.after(Math.round(rand(900, 1900) * Math.sqrt(k.spd)) + (miss ? 1400 : 0), step);
  };
  H.s.after(rand(1200, 2000), step);
};

BOTS.xqmj = (H, s, m, k) => { // 電腦:能胡就胡;不能胡就打「打完聽得最多」的那張,聽牌了有機會宣告聽牌;別人打的牌能讓自己聽得更多就吃 / 碰
  const st = H.bs[s] || (H.bs[s] = { hand: [], tok: 0, disc: [], melds: {} });
  if (m.t !== 'g') return;
  if (m.e === 'hand') { st.hand = m.hand; return; }
  if (m.e === 'deal') { st.tok++; return; }
  if (m.e === 'st') {
    st.disc = m.disc.map(x => x[1]);
    st.melds = m.melds;
    const id = ++st.tok;
    if (m.phase === 'act' && m.turn === s) {
      H.s.after(Math.round(rand(1000, 1900) * k.spd), () => {
        if (st.tok !== id || !st.hand.length) return;
        const ml = m.melds[s] || [];
        if (xqWin(st.hand, ml)) return botSend(H, s, { e: 'win' });
        const tk = m.last && m.last.meld === 'take' && m.last.s === s ? m.last.c : null; // 剛吃牌換牌:不能把同一張打回去
        const c = xqPick(st.hand, 1 - k.sk, ml, tk), rest = st.hand.filter(x => x !== c);
        botSend(H, s, { e: 'discard', c, ready: !m.ready[s] && Math.random() < 0.55 && xqWaits(rest, ml).length > 0 });
      });
    }
    return;
  }
  if (m.e === 'claim') { // 私訊:有什麼可以做(胡 / 碰 / 吃)
    const id = ++st.tok;
    H.s.after(Math.round(rand(600, 1200) * k.spd), () => {
      if (st.tok !== id) return;
      if (m.win) return botSend(H, s, { e: 'win' });
      const h = st.hand, vis = new Set([...h, ...st.disc, m.c]);
      Object.values(st.melds).forEach(l => l.forEach(x => x.tiles.forEach(i => vis.add(i))));
      const cur = xqOuts(h, [], vis);
      let best = null;
      [['peng', m.peng], ['chi', m.chi]].filter(o => o[1]).forEach(([type, use]) => {
        const rest = h.filter(i => !use.includes(i)), mel = [{ tiles: [m.c, ...use] }];
        const outs = Math.max(...rest.map(keep => xqOuts([keep], mel, new Set([...vis, ...use]))));
        if (!best || outs > best.outs) best = { type, outs };
      });
      // 吃牌換牌(只有下家有):拿來換掉手上最沒用的一張,換完聽得更好才吃
      const takeOk = m.take && (() => {
        const h5 = [...h, m.c], ml = st.melds[s] || [];
        let bs = -1;
        h5.forEach((c, i) => { if (c !== m.c) { const r = h5.filter((_, x) => x !== i); bs = Math.max(bs, xqWaits(r, ml).length * 10 + xqShape(r)); } });
        return bs > xqWaits(h, ml).length * 10 + xqShape(h) + 0.5;
      })();
      if (best && (best.outs > cur || (cur === 0 && best.outs > 0 && Math.random() < 0.4 + k.sk * 0.3))) botSend(H, s, { e: best.type });
      else if (takeOk) botSend(H, s, { e: 'take' });
      else botSend(H, s, { e: 'pass' });
    });
  }
};

BOTS.fence = (H, s, m, k) => { // 電腦:過一段時間陸續回報進度,最後把答案交出來;棋盤越大越久,越強越快
  if (m.t !== 'g' || m.e !== 'round' || !m.order.includes(s)) return;
  const st = H.bs[s] = { rd: m.rd }, total = Math.round(m.n * m.n * rand(26, 42) / 10 * k.spd * (1.5 - k.sk * 0.6) * 1000) + rand(4000, 9000);
  for (let i = 1; i < 6; i++) H.s.after(Math.round(total * i / 6), () => { if (H.bs[s] === st) botSend(H, s, { e: 'p', pct: Math.round(95 * i / 6) }); });
  H.s.after(total, () => { if (H.bs[s] === st) botSend(H, s, { e: 'done', edges: m.sol, hints: 0 }); });
};

BOTS.solitaire = (H, s, m, k) => { // 電腦:不真的玩牌,依強度決定「這副牌能不能完成」,再一步一步回報放進基礎區的張數
  if (m.t !== 'g' || m.e !== 'go' || !m.order.includes(s)) return;
  const st = H.bs[s] = { go: 1 }, T = m.T * 1000, win = Math.random() < k.sk - 0.35;
  const finalF = win ? 52 : Math.max(6, Math.round(rand(12, 38) * (0.7 + k.sk * 0.4))), tEnd = Math.round(T * (win ? rand(45, 85) : rand(75, 95)) / 100 * (m.draw === 3 ? 1.1 : 1)), steps = 14;
  for (let i = 1; i <= steps; i++) H.s.after(Math.round(tEnd * i / steps), () => {
    if (H.bs[s] !== st) return;
    if (i === steps && win) botSend(H, s, { e: 'done', f: 52, moves: rand(90, 220) });
    else botSend(H, s, { e: 'p', f: Math.min(51, Math.round(finalF * Math.pow(i / steps, 1.5))) });
  });
};

BOTS.guess = (H, s, m, k) => { // 電腦:真的在解 1A2B(從還可能是答案的組合裡挑一組猜);弱的偶爾亂猜,思考時間依強度
  if (m.t !== 'g') return;
  if (m.e === 'round') {
    if (!m.order.includes(s)) return;
    const st = H.bs[s] = { cand: guessAll(m.n), n: m.n, rd: m.rd, done: false };
    const think = () => Math.round(rand(7000, 14000) * k.spd);
    st.go = () => {
      if (H.bs[s] !== st || st.done) return;
      const pool = Math.random() < (1 - k.sk) * 0.45 ? guessAll(st.n) : st.cand; // 弱的電腦偶爾猜一組「不可能是答案」的
      botSend(H, s, { e: 'g', d: pick(pool) });
    };
    st.think = think;
    H.s.after(rand(3000, 6000), st.go);
    return;
  }
  if (m.e === 'res') { // 自己猜的結果(私訊):把不符合的組合刪掉,再猜下一次
    const st = H.bs[s];
    if (!st || st.rd !== m.rd) return;
    if (m.a === st.n || m.secret) { st.done = true; return; }
    st.cand = st.cand.filter(c => { const [a, b] = guessAB(c, m.d); return a === m.a && b === m.b; });
    H.s.after(st.think(), st.go);
  }
};

/* ---------- 防止雙指縮放 / 長按選單 ---------- */
document.addEventListener('gesturestart', e => e.preventDefault());
document.addEventListener('contextmenu', e => e.preventDefault());

home();
{ // 家人分享的連結(#home=代碼):直接打開貓咪日常並帶入代碼
  const m = /^#home=([A-Z2-9]{10})$/.exec(location.hash);
  if (m) { store.set('catJoin', m[1]); history.replaceState(null, '', location.pathname + location.search); import('./catlife.js').then(M => M.catLife()).catch(e => { console.error(e); if ($('.play-cl')) home(); toast('3D 載入失敗,請檢查網路後再試一次'); }); }
}
