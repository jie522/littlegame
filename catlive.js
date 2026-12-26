/* 貓咪日常:一起養的即時畫面。同一時間只有一支手機「主演」(算貓要做什麼),把樣子一直傳到 live/代碼,其他手機照著演。
   誰伸手互動誰就接手;主演的人離開,別人自動接上。只有兩支以上同時開著才會傳。
   live/代碼 = { s: 主演傳的畫面(字串), p: { 手機: 還在的時間 } },規則見 tools/firebase_rules.json */
const SKIP = new Set(['roll', 'pf', 'hv', 'tp', 'kn', 'knT', 'nk', 'eatK', 'tc', 'bump', 'irkT', 'v0', 'zw', 'bn', 'jw', 'jl', 'ln', 'lnow', 'stN']);
const q3 = v => Math.round(v * 1000) / 1000, nums = v => Array.isArray(v) && v.length < 6 && v.every(n => typeof n === 'number' && isFinite(n));

/* 貓的狀態裡能傳的部分:數字、開關、文字、短的數字陣列;是 0 的不傳 */
export function packP(P) { const o = {}; for (const k in P) { if (SKIP.has(k)) continue; const v = P[k]; if (typeof v === 'number') { if (isFinite(v) && Math.abs(v) >= 0.0005) o[k] = q3(v); } else if (v === true) o[k] = 1; else if (typeof v === 'string') { if (v) o[k] = v; } else if (nums(v)) o[k] = v.map(q3); } if (P.hop) o.hop = 1; return o; }
export function putP(P, o) { for (const k in P) if (!SKIP.has(k) && !(k in o)) { const t = typeof P[k]; if (t === 'number') P[k] = 0; else if (t === 'boolean') P[k] = false; else if (t === 'string') P[k] = ''; else if (t === 'function' || nums(P[k])) P[k] = null; } for (const k in o) P[k] = o[k]; if (!o.hop) P.hop = null; }

export function makeLive(url, h, cb) {
  const at = p => `${url}/live/${h.code}${p}.json?print=silent`, peers = {}; let es = null, busy = false, off = false, bt = 0, t0 = 0;
  // 用 POST 代替 PUT,瀏覽器就不用每次先問一次能不能寫
  const put = (p, v, keep) => fetch(at(p) + '&x-http-method-override=PUT', { method: 'POST', body: JSON.stringify(v), headers: { 'content-type': 'text/plain' }, keepalive: !!keep, signal: AbortSignal.timeout(6000) });
  const J = s => { try { return JSON.parse(s); } catch (e) { return null; } }, api = { err: '', maxE: 0 };
  const peer = (id, v, first) => { if (id === h.id) return; if (!v) delete peers[id]; else if (!first || Math.abs(Date.now() - v) < 12000) { const n = !peers[id]; peers[id] = performance.now(); if (n) beat(); } };
  const state = (s, first) => { const k = typeof s === 'string' ? J(s) : null; const id = k && (k.i || k.u); if (!id) return; api.maxE = Math.max(api.maxE, k.e || 0); if (first || id === h.id) return; peers[id] = performance.now(); cb(k); };
  const got = first => e => { const m = J(e.data); if (!m) return; const { path, data } = m; if (path === '/') { if (!data) return; const one = first && !t0; t0 = 1; if (data.s) state(data.s, one); for (const k in data.p || {}) peer(k, data.p[k], one); } else if (path === '/s') state(data); else if (path === '/p') { for (const k in data || {}) peer(k, data[k]); } else if (path.startsWith('/p/')) peer(path.slice(3), data); };
  const beat = async () => { if (off) return; clearTimeout(bt); bt = setTimeout(beat, 6000); try { const r = await put('/p/' + h.id, Date.now()); api.err = r.status === 401 || r.status === 403 ? 'rule' : r.ok ? '' : 'net'; if (r.ok && !es && !off) open(); if (api.err === 'rule') { clearTimeout(bt); bt = setTimeout(beat, 60000); } } catch (e) { api.err = 'net'; } };
  const open = () => { if (typeof EventSource === 'undefined') return; es = new EventSource(`${url}/live/${h.code}.json`); t0 = 0; es.addEventListener('put', got(true)); es.addEventListener('patch', got(false)); es.onerror = () => { t0 = 0; if (es && es.readyState === 2) es = null; }; es.addEventListener('cancel', () => { es?.close(); es = null; }); };
  beat();
  return Object.defineProperties(api, Object.getOwnPropertyDescriptors({
    get on() { const t = performance.now(); return Object.keys(peers).filter(k => t - peers[k] < 15000); }, get busy() { return busy; }, get ids() { return api.on; },
    async send(o) { if (busy || off) return; busy = true; const s = JSON.stringify(o); if (s.length > 7800) { busy = false; return; } api.maxE = Math.max(api.maxE, o.e || 0); try { const r = await put('/s', s); if (r.status === 401 || r.status === 403) api.err = 'rule'; } catch (e) { /* 掉一格沒關係,下一格會補上 */ } busy = false; },
    close(last) { if (off) return; off = true; clearTimeout(bt); es?.close(); es = null; if (last && Object.keys(peers).length) put('/s', JSON.stringify(last), true).catch(() => {}); if (api.err !== 'rule') put('/p/' + h.id, 0, true).catch(() => {}); },
  }));
}
