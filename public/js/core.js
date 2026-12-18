'use strict';
/* ---------- helpers ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const pad = n => String(n).padStart(2, '0');
const dayKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => dayKey(new Date());
const parseDay = k => { const [y, m, d] = String(k).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const startOfDay = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const DAY = 864e5;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const shuffle = a => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
const plural = (n, w, p) => `${n} ${n === 1 ? w : (p || w + 's')}`;
const fmtMin = m => { m = Math.round(m || 0); return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${pad(m % 60)}m`; };
const fmtDate = t => { const d = new Date(t); return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); };
const ago = t => { const s = (Date.now() - t) / 1000; if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + 'm ago'; if (s < 86400) return Math.floor(s / 3600) + 'h ago'; if (s < 604800) return Math.floor(s / 86400) + 'd ago'; return fmtDate(t); };
const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
const ls = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } } };

/* ---------- icons ---------- */
const IC = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  book: '<path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M4 21.5A2.5 2.5 0 0 1 6.5 19H20v3H6.5A2.5 2.5 0 0 1 4 21.5z"/>',
  cards: '<rect x="3" y="7" width="14" height="14" rx="2.5"/><path d="M7 3.5h11.5A2.5 2.5 0 0 1 21 6v11"/>',
  quiz: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.3a2.6 2.6 0 1 1 3.6 2.4c-.7.3-1.1.9-1.1 1.6v.4"/><path d="M12 17.2v.1"/>',
  chat: '<path d="M21 11.5a8.5 8.5 0 0 1-12.3 7.6L3.5 20.5l1.4-4.8A8.5 8.5 0 1 1 21 11.5z"/>',
  note: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>',
  chart: '<path d="M4 20V11M10 20V5M16 20v-6M2 20h20"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
  spark: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>',
  play: '<path d="M7 4.5v15l12.5-7.5z"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  reset: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15"/>',
  edit: '<path d="M4 20h4L20 8l-4-4L4 16z"/>',
  shuffle: '<path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>',
  check: '<path d="M4 12.5l5 5L20 6.5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  flame: '<path d="M12 22c4.2 0 7-2.9 7-6.8 0-4.2-3.2-6.2-4.2-10.2-2 1.7-3 3.9-2.8 6.1-1.4-.8-2.2-2.3-2.3-4.1C6.6 9 5 11.7 5 15.2 5 19.1 7.8 22 12 22z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-5-5"/>',
  menu: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  next: '<path d="M9 5l7 7-7 7"/>',
  down: '<path d="M12 4v11M7 10l5 5 5-5M4 20h16"/>',
  send: '<path d="M4.5 12 20 4.5 15 20l-3.2-6.3z"/><path d="M11.8 13.7 20 4.5"/>',
  stop: '<rect x="6.5" y="6.5" width="11" height="11" rx="2"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  layers: '<path d="M12 3 2 8l10 5 10-5z"/><path d="M2 13l10 5 10-5"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/>',
  flag: '<path d="M5 21V4h12l-2.5 4.5L17 13H5"/>',
  pill: '<path d="M10.6 3.6a5 5 0 0 1 7.1 7.1l-7 7a5 5 0 0 1-7.1-7.1z"/><path d="M7.1 7.1l7.1 7.1"/>',
  medal: '<circle cx="12" cy="15" r="6"/><path d="M8.5 3h7L14 9.5h-4z"/><path d="m12 12.5.9 1.8 2 .3-1.5 1.4.4 2-1.8-1-1.8 1 .4-2-1.5-1.4 2-.3z"/>',
};
const ic = (n, s = 20) => `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n] || ''}</svg>`;


/* ---------- Owlie, the StudyGenius mascot ---------- */
function owl(size = 120, mood = '') {
  const eyes = mood === 'happy'
    ? '<path d="M37 53q7-8 14 0M69 53q7-8 14 0" stroke="#2a1f4d" stroke-width="4" fill="none" stroke-linecap="round"/>'
    : '<g class="owl-eyes"><circle cx="44" cy="54" r="7.5" fill="#2a1f4d"/><circle cx="76" cy="54" r="7.5" fill="#2a1f4d"/><circle cx="46.5" cy="51" r="2.6" fill="#fff"/><circle cx="78.5" cy="51" r="2.6" fill="#fff"/></g>';
  return `<svg class="owl ${mood}" width="${size}" height="${size}" viewBox="0 0 120 120" aria-hidden="true">
  <ellipse cx="60" cy="113" rx="28" ry="4.5" fill="#2a1f4d" opacity=".12"/>
  <path d="M26 38 20 15l21 13zM94 38l6-23-21 13z" fill="#7c3aed"/>
  <path d="M60 20c27 0 42 20 42 47 0 25-18 43-42 43S18 92 18 67c0-27 15-47 42-47z" fill="#9b6dff"/>
  <path d="M19 70q-7 15 7 26 4-13-7-26zM101 70q7 15-7 26-4-13 7-26z" fill="#7c3aed"/>
  <ellipse cx="60" cy="84" rx="24" ry="21" fill="#f1e9ff"/>
  <path d="M49 80q5.5 4.5 11 0 5.5 4.5 11 0M53 89q3.5 3 7 0 3.5 3 7 0" stroke="#cdb8ff" stroke-width="2.2" fill="none" stroke-linecap="round"/>
  <circle cx="44" cy="54" r="15.5" fill="#fff"/><circle cx="76" cy="54" r="15.5" fill="#fff"/>
  ${eyes}
  <ellipse cx="30" cy="70" rx="6.5" ry="4" fill="#ff8fc4" opacity=".85"/><ellipse cx="90" cy="70" rx="6.5" ry="4" fill="#ff8fc4" opacity=".85"/>
  <path d="M55 65h10l-5 7.5z" fill="#ffb547"/>
  <path d="M60 4 32 15.5 60 27l28-11.5z" fill="#2a1f4d"/><path d="M44 20.5v8.5q16 8 32 0v-8.5L60 27z" fill="#3a2d66"/>
  <path d="M86 16v13" stroke="#ffb547" stroke-width="2.4" stroke-linecap="round"/><circle cx="86" cy="31" r="3" fill="#ffb547"/>
  ${size >= 60 ? '<g transform="rotate(-32 98 96)"><rect x="84" y="90" width="28" height="13" rx="6.5" fill="#fff" stroke="#2a1f4d" stroke-width="2.2"/><path d="M98 90h7.5a6.5 6.5 0 0 1 0 13H98z" fill="#ff7ab8" stroke="#2a1f4d" stroke-width="2.2"/></g>' : ''}
</svg>`;
}

/* ---------- markdown (escape first, then add a few tags) ---------- */
function md(src) {
  const lines = String(src || '').replace(/\r/g, '').split('\n');
  let out = '', list = null, inCode = false, code = '', para = [];
  const inline = t => esc(t).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*\w])\*([^*\n]+)\*(?!\w)/g, '$1<em>$2</em>');
  const flushP = () => { if (para.length) { out += '<p>' + para.map(inline).join('<br>') + '</p>'; para = []; } };
  const closeL = () => { if (list) { out += `</${list}>`; list = null; } };
  for (const l of lines) {
    if (/^\s*```/.test(l)) { if (inCode) { out += '<pre><code>' + esc(code.replace(/\n$/, '')) + '</code></pre>'; code = ''; inCode = false; } else { flushP(); closeL(); inCode = true; } continue; }
    if (inCode) { code += l + '\n'; continue; }
    let m;
    if ((m = l.match(/^(#{1,6})\s+(.*)/))) { flushP(); closeL(); const n = m[1].length <= 2 ? 3 : 4; out += `<h${n}>${inline(m[2])}</h${n}>`; continue; }
    if ((m = l.match(/^\s*[-*•]\s+(.*)/))) { flushP(); if (list !== 'ul') { closeL(); out += '<ul>'; list = 'ul'; } out += '<li>' + inline(m[1]) + '</li>'; continue; }
    if ((m = l.match(/^\s*\d+[.)]\s+(.*)/))) { flushP(); if (list !== 'ol') { closeL(); out += '<ol>'; list = 'ol'; } out += '<li>' + inline(m[1]) + '</li>'; continue; }
    if (/^\s*(---|\*\*\*)\s*$/.test(l)) { flushP(); closeL(); continue; }
    if (!l.trim()) { flushP(); closeL(); continue; }
    closeL(); para.push(l);
  }
  if (inCode && code) out += '<pre><code>' + esc(code) + '</code></pre>';
  flushP(); closeL();
  return out;
}

/* ---------- answer checking ---------- */
const norm = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\b(the|a|an)\b/g, ' ').replace(/\s+/g, ' ').trim();
function lev(a, b) {
  if (a === b) return 0; if (!a.length) return b.length; if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}
function isClose(given, answer) {
  const g = norm(given); if (!g) return false;
  return String(answer || '').split(/\s*(?:\/|;|\bor\b)\s*/i).concat([answer]).some(alt => {
    const a = norm(alt); if (!a) return false;
    if (g === a) return true;
    if (1 - lev(g, a) / Math.max(a.length, g.length) >= 0.8) return true;
    return a.length > 14 && a.includes(g) && g.length >= a.length * 0.6;
  });
}

/* ---------- state ---------- */
const DEFAULTS = { k: 'settings', id: 'settings', name: '', theme: 'system', goalMin: 30, newPerDay: 20, work: 25, short: 5, long: 15, longEvery: 4, examName: '', examDate: '', examSubs: [], goals: [] };
const S = { docs: new Map(), mode: 'loading', user: null, config: null, ai: 'wait', imgAI: false, loaded: false };
const all = k => [...S.docs.values()].filter(d => d.k === k);
const getDoc = id => S.docs.get(id);
const settings = () => ({ ...DEFAULTS, ...(getDoc('settings') || {}) });
const subjects = () => all('sub').sort((a, b) => a.name.localeCompare(b.name));
const subName = id => getDoc(id)?.name || 'General';
const subColor = id => getDoc(id)?.color || '#8b5cf6';
const notes = () => all('note').sort((a, b) => (b.updated || 0) - (a.updated || 0));
const decks = () => all('deck').sort((a, b) => (b.updated || b.created || 0) - (a.updated || a.created || 0));
const quizzes = () => all('quiz').sort((a, b) => (b.date || 0) - (a.date || 0));
const chats = () => all('chat').sort((a, b) => (b.updated || 0) - (a.updated || 0));
const acts = () => all('act').sort((a, b) => a.day < b.day ? -1 : 1);
const displayName = () => (S.user?.name || '').trim();

/* ---------- server API ---------- */
class ApiError extends Error { constructor(status, body) { super(body?.message || 'Request failed'); this.status = status; this.code = body?.code || (status >= 500 ? 'server_error' : 'error'); this.field = body?.field; } }
async function api(path, { method = 'GET', body, signal } = {}) {
  let r;
  const payload = body === undefined ? undefined : JSON.stringify(body);
  try { r = await fetch('/api' + path, { method, signal, credentials: 'same-origin', keepalive: method !== 'GET' && !!payload && payload.length < 60000, headers: { 'Content-Type': 'application/json', 'X-SG': '1' }, body: payload }); }
  catch (e) { if (e?.name === 'AbortError') throw e; throw new ApiError(0, { code: 'offline', message: 'Can’t reach StudyGenius. Check your internet connection.' }); }
  let data = null; try { data = await r.json(); } catch { }
  if (!r.ok) { if (r.status === 401 && !path.startsWith('/auth/')) sessionEnded(); throw new ApiError(r.status, data); }
  return data;
}
function sessionEnded() { if (S.mode !== 'api') return; S.mode = 'ended'; toast('Your session ended. Please log in again.'); setTimeout(() => location.reload(), 1200); }

/* ---------- saving: each item is written to your account on the server ---------- */
let backend = null;
const queue = new Map();
function put(doc) { if (doc.k !== 'act') doc.updated = Date.now(); S.docs.set(doc.id, doc); persist(doc.id); scheduleRender(); return doc; }
function putQuiet(doc) { S.docs.set(doc.id, doc); persist(doc.id); }
function remove(id) { S.docs.delete(id); persist(id); scheduleRender(); }
function persist(id) {
  const q = queue.get(id) || { busy: false, pending: false }; q.pending = true; queue.set(id, q);
  paintSync();
  if (backend && !q.busy) flush(id);
}
let inflight = 0; const waiters = [];
const slot = () => inflight < 4 ? (inflight++, Promise.resolve()) : new Promise(r => waiters.push(r));
const release = () => { const w = waiters.shift(); if (w) w(); else inflight--; };
async function flush(id) {
  const q = queue.get(id); q.busy = true;
  await slot();
  try { await flushLoop(id, q); } finally { release(); }
  q.busy = false; if (q.pending) flush(id); else queue.delete(id);
  paintSync();
}
async function flushLoop(id, q) {
  while (q.pending) {
    q.pending = false;
    const d = S.docs.get(id);
    for (let attempt = 0; attempt < 3; attempt++) {
      try { d ? await backend.set(id, d) : await backend.del(id); break; }
      catch (e) {
        if ((e?.code === 'offline' || e?.status >= 500 || e?.status === 429) && attempt < 2) { await new Promise(r => setTimeout(r, 1200 * (attempt + 1) + Math.random() * 600)); continue; }
        if (e?.code === 'offline' || e?.status >= 500 || e?.status === 429) failed.add(id);
        writeError(e); break;
      }
    }
  }
}
const failed = new Set();
function retryFailed() { const ids = [...failed]; failed.clear(); ids.forEach(persist); }
addEventListener('online', () => { if (failed.size) { toast('Back online. Saving your changes…'); retryFailed(); } });
setInterval(() => { if (failed.size && navigator.onLine !== false) retryFailed(); }, 30000);
let lastWriteErr = 0;
function writeError(e) {
  if (e?.status === 401 || Date.now() - lastWriteErr < 4000) return; lastWriteErr = Date.now();
  const c = e?.code;
  toast(c === 'quota_exceeded' ? 'Your storage is full. Delete some old notes or decks to save more.' : c === 'too_large' ? 'This item is too large to save. Try splitting it.' : c === 'offline' ? 'You seem to be offline. Your changes will save when you reconnect.' : 'Could not save just now. Try again in a moment.');
}
const pendingIds = () => new Set([...queue.entries()].filter(([, q]) => q.busy || q.pending).map(([k]) => k).concat([...failed]));
function paintSync() { const el = $('#syncdot'); if (!el) return; const n = pendingIds().size; const off = failed.size && ![...queue.values()].some(q => q.busy); el.className = 'sync ' + (off ? 'off' : n ? 'busy' : 'ok'); el.title = off ? 'Some changes are not saved yet' : n ? 'Saving…' : 'All changes saved'; el.querySelector('span').textContent = off ? 'Not saved yet' : n ? 'Saving…' : 'Saved'; }
addEventListener('beforeunload', e => { if (pendingIds().size) { e.preventDefault(); e.returnValue = ''; } });

let lastFetch = 0;
async function loadDocs(first) {
  const { docs } = await api('/docs');
  const pend = pendingIds();
  const next = new Map();
  for (const d of docs || []) if (d && d.id) next.set(d.id, d);
  for (const k of pend) { if (S.docs.has(k)) next.set(k, S.docs.get(k)); else next.delete(k); }
  S.docs = next; lastFetch = Date.now(); S.loaded = true;
  applyTheme();
  if (first) render(true); else scheduleRender(true);
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && S.mode === 'api' && Date.now() - lastFetch > 45000 && !R.sub?.session) loadDocs(false).catch(() => { });
});

/* ---------- activity log (one doc per day) ---------- */
function logAct(add) {
  const id = 'act_' + today();
  const d = { k: 'act', id, day: today(), min: 0, cards: 0, quiz: 0, ok: 0, tot: 0, pomo: 0, asks: 0, ...(getDoc(id) || {}) };
  for (const [k, v] of Object.entries(add)) d[k] = Math.round(((d[k] || 0) + v) * 100) / 100;
  d.updated = Date.now();
  S.docs.set(id, d); persist(id);
}
function sessionMinutes(start) { return clamp(Math.round((Date.now() - start) / 60000), 0, 60); }

/* ---------- AI (Google Gemini, through this site's server) ---------- */
function aiReady() { return S.ai === 'ready'; }
async function shrinkImage(file) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  const url = c.toDataURL('image/jpeg', 0.85);
  return { mime: 'image/jpeg', data: url.slice(url.indexOf(',') + 1) };
}
async function ask(input, opts = {}, asJson = false) {
  if (!aiReady()) throw { code: 'no_ai' };
  const body = { input, system: opts.system || '', json: !!asJson, stream: !!opts.onText && !asJson };
  if (opts.images) body.images = await Promise.all([...opts.images].slice(0, 5).map(shrinkImage));
  if (!body.stream) {
    try { const r = await api('/ai', { method: 'POST', body, signal: opts.signal }); return asJson ? r.value : { text: r.text, truncated: !!r.truncated }; }
    catch (e) { if (e?.name === 'AbortError') throw { code: 'cancelled' }; throw { code: e.code, message: e.message }; }
  }
  let r, text = '';
  try { r = await fetch('/api/ai', { method: 'POST', signal: opts.signal, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-SG': '1' }, body: JSON.stringify(body) }); }
  catch (e) { throw { code: e?.name === 'AbortError' ? 'cancelled' : 'offline' }; }
  if (!r.ok) { let d = null; try { d = await r.json(); } catch { } if (r.status === 401) sessionEnded(); throw { code: d?.code || 'upstream_error', message: d?.message }; }
  const reader = r.body.getReader(); const dec = new TextDecoder(); let buf = '', truncated = false;
  try {
    for (; ;) {
      const { value, done } = await reader.read(); if (done) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 2);
        if (!line.startsWith('data:')) continue;
        const ev = JSON.parse(line.slice(5));
        if (ev.delta) { text += ev.delta; opts.onText({ text, delta: ev.delta }); }
        if (ev.error) throw { code: ev.error.code, message: ev.error.message, text: text || undefined };
        if (ev.done) truncated = !!ev.truncated;
      }
    }
  } catch (e) { if (e?.name === 'AbortError') throw { code: 'cancelled', text: text || undefined }; if (e?.code) throw e; throw { code: 'upstream_error', text: text || undefined }; }
  if (!text.trim()) throw { code: 'empty_completion' };
  return { text, truncated };
}
function aiErr(e) {
  const c = e?.code;
  return ({
    no_ai: 'AI is off because this site is running in demo mode. The offline tools still work.',
    rate_limited: 'Too many AI requests at once. Wait a moment and try again.',
    usage_limit: e?.message || 'You have used today’s AI requests. It resets tomorrow.',
    prompt_too_large: 'That material is too long. Try a shorter part of it.',
    refused: 'The AI declined this request. Try rewording it.',
    invalid_json: 'The AI reply came back in the wrong shape. Tap try again.',
    empty_completion: 'The AI returned nothing. Try again with a little more material.',
    image_rejected: 'That photo could not be used. Try a JPEG or PNG.',
    ai_config: 'The AI key on the server is not working. The site owner needs to check GEMINI_API_KEY.',
    offline: 'Can’t reach StudyGenius. Check your internet connection.',
    cancelled: 'Stopped.',
  })[c] || 'The AI could not finish just now. Try again in a moment.';
}
function paintAI() {
  const b = $('#aichip'); if (!b) return;
  const st = S.ai === 'wait' ? ['', 'Connecting…'] : aiReady() ? ['ready', 'AI ready'] : ['off', 'Demo mode'];
  b.className = 'aichip ' + st[0]; b.querySelector('span').textContent = st[1];
}

/* ---------- UI plumbing ---------- */
function toast(msg) { const t = document.createElement('div'); t.textContent = msg; $('#toast').append(t); setTimeout(() => t.remove(), 3600); }
function setBanner(msg, kind = '') { const b = $('#banner'); b.textContent = msg; b.dataset.kind = kind; }
let modalResolve = null;
let modalReturn = null;
function openModal(html, onOpen) {
  const m = $('#modal'); if (!m.classList.contains('on')) modalReturn = document.activeElement; m.innerHTML = `<div class="dlg">${html}</div>`; m.classList.add('on');
  onOpen?.(m); setTimeout(() => m.querySelector('[autofocus]')?.focus(), 30);
}
function closeModal(v) { $('#modal').classList.remove('on'); $('#modal').innerHTML = ''; try { modalReturn?.isConnected && modalReturn.focus({ preventScroll: true }); } catch { } modalReturn = null; if (modalResolve) { const r = modalResolve; modalResolve = null; r(v); } }
function confirmBox(title, text, ok = 'Delete', danger = true) {
  return new Promise(res => {
    openModal(`<h2>${esc(title)}</h2><p class="muted">${esc(text)}</p><div class="row" style="justify-content:flex-end"><button class="btn ghost" data-act="modalno">Cancel</button><button class="btn ${danger ? 'danger' : ''}" data-act="modalyes" autofocus>${esc(ok)}</button></div>`);
    modalResolve = res;
  });
}
function applyTheme() { const t = S.loaded ? settings().theme : ls.get('sg-theme', 'system'); if (t === 'light' || t === 'dark') document.documentElement.dataset.sg = t; else delete document.documentElement.dataset.sg; if (S.loaded) ls.set('sg-theme', t); }

/* ---------- router ---------- */
const TABS = [
  ['home', 'Home', 'home'], ['subjects', 'My Subjects', 'book'], ['flashcards', 'Flashcards', 'cards'], ['quizzes', 'Quizzes', 'quiz'],
  ['tutor', 'AI Tutor', 'chat'], ['notes', 'Notes', 'note'], ['progress', 'Progress', 'chart'], ['settings', 'Settings', 'gear'],
];
const BNAV = [['home', 'Home', 'home'], ['flashcards', 'Cards', 'cards'], ['quizzes', 'Quizzes', 'quiz'], ['tutor', 'Tutor', 'chat']];
const R = { tab: 'home', sub: null };
const VIEWS = {};
function go(tab, sub = null) {
  endSession();
  R.tab = TABS.some(t => t[0] === tab) ? tab : 'home'; R.sub = sub;
  if (location.hash.slice(1) !== R.tab) { try { history.pushState(null, '', '#' + R.tab); } catch { location.hash = R.tab; } }
  $('#more').classList.remove('on');
  render(true);
}
function setSub(sub) { endSession(); R.sub = sub; render(true); }
addEventListener('hashchange', () => { const h = location.hash.slice(1); if (h && h !== R.tab && TABS.some(t => t[0] === h)) { endSession(); R.tab = h; R.sub = null; render(true); } });

function paintNav() {
  $('#snav').innerHTML = TABS.map(([k, l, i]) => `<button class="nav ${R.tab === k ? 'on' : ''}" data-act="go" data-tab="${k}">${ic(i)}${l}</button>`).join('');
  $('#bnav').innerHTML = BNAV.map(([k, l, i]) => `<button class="${R.tab === k ? 'on' : ''}" data-act="go" data-tab="${k}">${ic(i, 22)}${l}</button>`).join('') +
    `<button class="${['subjects', 'notes', 'progress', 'settings'].includes(R.tab) ? 'on' : ''}" data-act="more">${ic('menu', 22)}More</button>`;
  $('#moresheet').innerHTML = TABS.map(([k, l, i]) => `<button class="nav ${R.tab === k ? 'on' : ''}" data-act="go" data-tab="${k}">${ic(i)}${l}</button>`).join('');
  const n = displayName();
  $('#sfoot').innerHTML = `<button class="me" data-act="go" data-tab="settings"><span class="avatar">${esc((n || 'S')[0].toUpperCase())}</span><span class="grow" style="min-width:0"><b>${esc(n || 'Student')}</b><small>${esc(S.user?.email || '')}</small></span></button><span class="sync ok" id="syncdot"><i></i><span>Saved</span></span>`;
  paintSync();
}

let rq = 0;
function scheduleRender(fromData) {
  if (fromData && R.sub?.session) { paintNav(); return; }
  if (rq) return;
  rq = requestAnimationFrame(() => { rq = 0; render(false); });
}
let pendingRender = false;
function render(force) {
  const view = $('#view');
  const a = document.activeElement;
  if (!force && a && view.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'checkbox') { pendingRender = true; return; }
  pendingRender = false;
  paintNav(); paintAI();
  const t = TABS.find(x => x[0] === R.tab);
  $('#ttl').textContent = t ? t[1] : 'StudyGenius';
  document.title = (P.running ? fmtClock(P.left()) + ' · ' : '') + 'StudyGenius';
  if (!S.loaded) { return; }
  const keepScroll = !force ? view.scrollTop : 0;
  let html;
  try { html = R.sub?.session ? sessionView() : (VIEWS[R.tab] || VIEWS.home)(); }
  catch (e) { console.error(e); html = `<div class="wrap"><div class="card empty"><h3>Something went wrong on this page</h3><p>${esc(e.message || e)}</p><button class="btn" data-act="go" data-tab="home">Back to Home</button></div></div>`; }
  view.innerHTML = html;
  view.scrollTop = keepScroll;
  AFTER.splice(0).forEach(f => { try { f(); } catch (e) { console.error(e); } });
  if (force) view.focus({ preventScroll: true });
}
const AFTER = [];
document.addEventListener('focusout', () => setTimeout(() => { if (pendingRender && !$('#view').contains(document.activeElement)) render(false); }, 120));

/* ---------- events ---------- */
const ACT = {};
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  if (el.id === 'more' && e.target !== el) return;
  const f = ACT[el.dataset.act]; if (!f) return;
  e.preventDefault(); f(el.dataset, el, e);
});
const CHANGE = {};
document.addEventListener('change', e => { const f = CHANGE[e.target.dataset.ch]; if (f) f(e.target, e); });
const INPUT = {};
document.addEventListener('input', e => { const f = INPUT[e.target.dataset.in]; if (f) f(e.target, e); });
const KEYS = [];
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && $('#modal').classList.contains('on')) { closeModal(false); return; }
  if ($('#modal').classList.contains('on')) return;
  for (const f of KEYS) if (f(e)) { e.preventDefault(); return; }
});
document.addEventListener('submit', e => e.preventDefault());

Object.assign(ACT, {
  go: d => go(d.tab),
  more: () => $('#more').classList.add('on'),
  closemore: (d, el, e) => { if (e.target === el) el.classList.remove('on'); },
  modalno: () => closeModal(false),
  modalyes: () => closeModal(true),
  closemodal: () => closeModal(false),
  aiinfo: () => openModal(`<div class="row" style="gap:14px">${owl(64, aiReady() ? 'happy' : '')}<h2>${aiReady() ? 'AI is ready' : S.ai === 'wait' ? 'Connecting to AI' : 'Demo mode: AI is off'}</h2></div>
    <p class="muted">${aiReady()
      ? `StudyGenius uses Google Gemini${S.config?.model ? ` (${esc(S.config.model)})` : ''} to make flashcards and quizzes, summarize notes, write reviewers and power the AI Tutor.`
      : 'This site has no Gemini API key yet, so AI features are switched off. Everything else works, and these offline tools are clearly labelled: flashcards from “Term: definition” lines, Smart Study, and quizzes built from your flashcards. The site owner can turn AI on in Settings → AI by adding a Gemini API key.'}</p>
    <p class="muted small">Your study data is saved privately to your StudyGenius account.</p>
    <div class="row" style="justify-content:flex-end"><button class="btn" data-act="closemodal" autofocus>Got it</button></div>`),
});

/* ---------- boot ---------- */
async function boot() {
  applyTheme();
  let me = null;
  try { S.config = await api('/config'); } catch { S.config = { ai: false }; }
  S.ai = S.config.ai ? 'ready' : 'off'; S.imgAI = !!S.config.images;
  try { me = (await api('/auth/me')).user; } catch (e) { if (e.code === 'offline') { showAuth('Can’t reach StudyGenius right now. Check your connection and reload.'); return; } }
  if (!me) { showAuth(); return; }
  await enterApp(me);
}
async function enterApp(user) {
  S.user = user; S.mode = 'api';
  backend = { set: (k, d) => api('/docs/' + encodeURIComponent(k), { method: 'PUT', body: d }), del: k => api('/docs/' + encodeURIComponent(k), { method: 'DELETE' }) };
  $('#splash')?.remove(); $('#auth').hidden = true; $('#auth').innerHTML = ''; $('#app').hidden = false;
  $('#view').innerHTML = '<div class="wrap"><div class="empty"><span class="spin big"></span><p>Opening your study space…</p></div></div>';
  paintNav(); paintAI();
  if (!S.config.ai) setBanner('Demo mode: AI features are off because no Gemini API key is set. Offline tools still work.', 'demo');
  try { await loadDocs(true); }
  catch (e) { S.loaded = true; setBanner('Could not load your study data. Check your connection and reload the page.'); render(true); }
}
