/* 貓咪日常:一起養。兩支以上的手機用同一組家庭代碼,養同一隻貓。
   資料放在 Firebase Realtime Database 的 homes/代碼,用 REST 讀寫(規則見 tools/firebase_rules.json)。
   每次同步都是三方合併:上次同步的樣子(base)、這支手機、雲端;兩邊同時做的事都會留下來。 */
import { need } from './catlife_core.js';

export const LOCAL = ['q', 'vo', 'ph', 'rm']; // 每支手機自己的設定,照片也不上傳
const MAXD = ['food', 'water', 'clean', 'energy', 'mood', 'bowlF', 'bowlW', 'sp', 'grow'], SUM = ['fish'], obj = v => v && typeof v === 'object' && !Array.isArray(v), num = v => typeof v === 'number' && isFinite(v), cl = (v, a, b) => Math.max(a, Math.min(b, v)), r3 = v => Math.round(v * 1000) / 1000;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const total = (l, e) => { let t = e || 0; for (let i = 1; i < l; i++) t += need(i); return t; }, unTotal = t => { let lv = 1; while (lv < 10 && t >= need(lv)) t -= need(lv++); return [lv, Math.min(t, need(10))]; };
const count = (b, l, r) => { const o = {}; for (const k of new Set([...Object.keys(l || {}), ...Object.keys(r || {})])) { const B = b?.[k] || 0; o[k] = Math.max(0, r3((r?.[k] || 0) + (l?.[k] || 0) - B)); } return o; };
const plain = (b, l, r) => { if (same(l, r)) return r; if (obj(l) && obj(r)) { const o = {}; for (const k of new Set([...Object.keys(r), ...Object.keys(l)])) { const v = plain(b?.[k], l[k], r[k]); if (v !== undefined) o[k] = v; } return o; } return same(l, b) ? r : l; };
/* 狀態值:兩邊都在下降(一起開著)只算比較多的那次;兩邊都餵,也只算一次;一升一降就相加 */
const stat = (b, l, r, hi = 100) => { if (!num(b)) return num(r) ? r : l; const d = l - b, e = r - b, k = d * e > 0 ? (Math.abs(d) > Math.abs(e) ? d : e) : d + e; return r3(cl(b + k, 0, hi)); };
function day(b, l, r) { if (!l || !r) return l || r; if (l.k !== r.k) return l.k > r.k ? l : r; const B = b && b.k === l.k ? b : {}; return { ...r, n: count(B.n, l.n, r.n), love: count(B.love, l.love, r.love), got: { ...r.got, ...l.got }, grow: r3((r.grow || 0) + (l.grow || 0) - (B.grow || 0)), ...(l.pl || r.pl ? { pl: Math.max(l.pl || 0, r.pl || 0) } : {}), ...(l.nip || r.nip ? { nip: Math.max(l.nip || 0, r.nip || 0) } : {}) }; }
function one(b, l, r) {
  const o = {}, B = b || {};
  for (const k of new Set([...Object.keys(r), ...Object.keys(l)])) {
    const x = l[k], y = r[k]; if (x === undefined && B[k] === undefined) { o[k] = y; continue; } if (y === undefined && B[k] === undefined) { o[k] = x; continue; }
    if (MAXD.includes(k) && num(x) && num(y)) o[k] = stat(B[k], x, y); else if (k === 'wt' && num(x) && num(y)) o[k] = stat(B[k] ?? 0, x, y, 1);
    else if (SUM.includes(k)) o[k] = Math.max(0, (y || 0) + (x || 0) - (B[k] || 0)); else if (k === 'last' || k === 'days') o[k] = Math.max(x || 0, y || 0);
    else if (k === 'own') o[k] = [...new Set([...(y || []), ...(x || [])])]; else if (k === 'bk' || k === 'gf' || k === 'tr') o[k] = count(B[k], x, y); else if (k === 'day') o[k] = day(B[k], x, y);
    else if (k !== 'lv' && k !== 'exp') { const v = plain(B[k], x, y); if (v !== undefined) o[k] = v; }
  }
  if (num(l.atT) && num(r.atT)) { const q = l.atT > r.atT ? l : r; o.at = q.at; o.atT = q.atT; } // 貓在哪個房間:看誰最後看到
  if (num(l.lv) && num(r.lv)) { const t = total(r.lv, r.exp) + total(l.lv, l.exp) - (num(B.lv) ? total(B.lv, B.exp) : total(l.lv, l.exp)); [o.lv, o.exp] = unTotal(Math.max(0, t)); o.exp = r3(o.exp); }
  return o;
}
export function merge(b, l, r) { // {c: [每隻貓], s: 共用的}
  if (!r) return l; if (!l) return r; const c = []; for (let i = 0; i < Math.max(l.c.length, r.c.length); i++) { const x = l.c[i], y = r.c[i], z = b?.c?.[i]; c.push(!x ? y : !y ? x : x.born === y.born ? one(z && z.born === x.born ? z : null, x, y) : y); }
  return { c, s: one(b?.s, l.s, r.s) };
}
export function pack(cats, share) { const c = [], s = {}; cats.forEach((m, i) => { const o = {}; for (const k in m) { if (LOCAL.includes(k) || m[k] === undefined) continue; if (share.includes(k)) { if (!i) s[k] = m[k]; } else o[k] = m[k]; } c.push(o); }); return JSON.parse(JSON.stringify({ c, s }, (k, v) => num(v) && !Number.isInteger(v) ? r3(v) : v)); }

/* 紀錄:誰做了什麼 */
export const DID = { feed: '餵了飯', water: '加了水', treat: '給了小魚乾', pet: '摸了摸牠', brush: '幫牠梳毛', play: '陪牠玩', dream: '陪牠做了一個夢', garden: '照顧了小花園', visit: '帶牠去房東家玩', show: '帶牠參加才藝大賽', hug: '抱了牠', talk: '跟牠聊天', trick: '教牠才藝', dress: '幫牠打扮', deco: '重新佈置了房間', buy: '買了新東西', photo: '拍了照片', item: '放了新物品', adopt: '帶了新的貓回家', clue: '發現牠不太對勁', vet: '帶牠去看醫生', med: '餵牠吃藥', stray: '去窗邊看流浪貓', make: '建立了這個家', join: '加入了這個家' };
const AB = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const newCode = () => { const a = new Uint32Array(10); crypto.getRandomValues(a); return [...a].map(v => AB[v % AB.length]).join(''); };
export const cleanCode = s => { const c = String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return c.length === 10 && [...c].every(q => AB.includes(q)) ? c : ''; };
export const showCode = c => c.slice(0, 5) + '-' + c.slice(5);

let chain = Promise.resolve(), host = null, es = null;
export function makeHome(url, store) {
  const get = () => store.get('catHome', null), put = v => store.set('catHome', v), at = c => `${url}/homes/${c}.json`, J = (s, d) => { try { return JSON.parse(s) ?? d; } catch (e) { return d; } };
  const fail = k => Object.assign(new Error(k), { k });
  async function read(code) { let r; try { r = await fetch(at(code), { headers: { 'X-Firebase-ETag': 'true' }, cache: 'no-store', signal: AbortSignal.timeout(9000) }); } catch (e) { throw fail('net'); } if (r.status === 401 || r.status === 403) throw fail('rule'); if (!r.ok) throw fail('net'); const v = await r.json(); return { tag: r.headers.get('ETag'), v: v && { d: J(v.d, null), log: J(v.log, []), on: J(v.on, {}), rev: v.rev || 0 } }; }
  async function write(code, tag, v) { const b = JSON.stringify({ d: JSON.stringify(v.d), log: JSON.stringify(v.log), on: JSON.stringify(v.on), rev: v.rev, t: Date.now() }); let r; try { r = await fetch(at(code), { method: 'PUT', body: b, headers: { 'if-match': tag }, keepalive: b.length < 60000, signal: AbortSignal.timeout(9000) }); } catch (e) { throw fail('net'); } if (r.status === 412) return false; if (r.status === 401 || r.status === 403) { const n = await read(code); if (n.v && n.v.rev >= v.rev) return false; throw fail('rule'); } if (!r.ok) throw fail('net'); return true; }
  const here = (h, on) => { const t = Date.now(), o = {}; for (const k in on) if (t - on[k].t < 864e5 * 3) o[k] = on[k]; o[h.id] = { n: h.name, t }; return o; };
  const logs = (a, b) => { const m = new Map(); [...a, ...b].forEach(q => m.set(q.i + q.t + q.k, q)); return [...m.values()].sort((x, y) => x.t - y.t).slice(-40); };
  async function sync1(force) { // 讀雲端、合併、需要時寫回;回傳 { news: 別人做的事, h }
    const h0 = get(); if (!h0) return null;
    for (let i = 0; i < 5; i++) {
      const { tag, v } = await read(h0.code); if (!v || !v.d) throw fail('gone'); const snap = host.get(), m = merge(h0.base, snap, v.d), out = get().out || [], push = force || out.length > 0; let rev = v.rev, log = logs(v.log, out), on = v.on;
      if (push) { rev++; on = here(h0, on); if (!await write(h0.code, tag, { d: m, log, on, rev })) { await new Promise(r => setTimeout(r, 120 + Math.random() * 400)); continue; } }
      const h = get(); if (!h || h.code !== h0.code) return null; const news = log.filter(q => q.i !== h.id && q.t > (h.seen || 0)); put({ ...h, base: push ? m : v.d, rev, log, on, out: (h.out || []).filter(q => !(push && out.some(z => z.t === q.t && z.k === q.k))), seen: Math.max(h.seen || 0, ...news.map(q => q.t)), ok: Date.now() });
      host.set(merge(snap, host.get(), m)); return { news, h: get() };
    } throw fail('busy');
  }
  const api = {
    get st() { return get(); }, host(h) { host = h; },
    sync(force) { const p = chain.then(() => sync1(force)); chain = p.catch(() => {}); return p; },
    note(k, c = '') { const h = get(); if (!h) return false; const t = Date.now(); h.log = h.log || []; h.out = h.out || []; if ([...h.log, ...h.out].some(q => q.i === h.id && q.k === k && q.c === c && t - q.t < 6e5)) return false; h.out.push({ i: h.id, n: h.name, k, c, t }); put(h); return true; },
    async make(name, state) { for (let i = 0; i < 4; i++) { const code = newCode(), { tag, v } = await read(code); if (v) continue; const id = newCode().slice(0, 6), h = { code, name, id, base: state, rev: 1, log: [{ i: id, n: name, k: 'make', c: '', t: Date.now() }], on: {}, out: [], seen: Date.now() }; h.on = here(h, {}); if (await write(code, tag, { d: state, log: h.log, on: h.on, rev: 1 })) { put(h); return h; } } throw fail('busy'); },
    async peek(code) { const { v } = await read(code); return v && v.d ? v : null; },
    join(code, name, v) { const h = { code, name, id: newCode().slice(0, 6), base: v.d, rev: v.rev, log: v.log, on: v.on, out: [], seen: Date.now() }; put(h); api.note('join'); return h; },
    leave() { api.close(); put(null); }, rename(n) { const h = get(); if (h && n) { h.name = n; put(h); } },
    others() { const h = get(), t = Date.now(); return h ? Object.entries(h.on || {}).filter(([k, q]) => k !== h.id && t - q.t < 1e5).map(([, q]) => q.n) : []; },
    open(cb) { api.close(); const h = get(); if (!h || typeof EventSource === 'undefined') return; es = new EventSource(`${url}/homes/${h.code}/rev.json`); es.addEventListener('put', e => { const v = J(e.data, {}).data; if (v && v !== get()?.rev) cb(); }); es.addEventListener('cancel', () => api.close()); }, close() { if (es) { es.close(); es = null; } },
  }; return api;
}
