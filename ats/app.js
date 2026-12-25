/* ATS v4.14 app: remote control + dashboard. Bots: ATS Bot (server, demo), Rise and Fall (server), Even/Odd, Over/Under, Matches/Differs (server, demo) and the MT5 bot.
 * Views: Home, Bot detail, MT5, Stats, History, Settings.
 * Forms are built once and only patched while not focused or edited, so the status poll never replaces an input (iPhone keyboard stays open). */
(() => {
'use strict';
const APP_VER = '4.39.16';
(function watchUpdates() {
  if (!('serviceWorker' in navigator)) return;
  const el = () => document.getElementById('updBar');
  let hideT = null, shownSw = null;
  const hide = () => { clearTimeout(hideT); const b = el(); if (b) b.hidden = true; };
  let refreshing = false, applying = false;
  const reloadOnce = () => { if (refreshing) return; refreshing = true; try { location.reload(); } catch (e) { location.href = location.href; } };
  // A new worker took control: reload once. If a field is still focused after Save, wait briefly, then reload anyway so the pill cannot stick.
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (refreshing) return;
    if (typeof formsBusy === 'function' && formsBusy()) {
      const t0 = Date.now();
      const t = setInterval(() => {
        if (refreshing) { clearInterval(t); return; }
        if (!(typeof formsBusy === 'function' && formsBusy()) || Date.now() - t0 > 4000) { clearInterval(t); reloadOnce(); }
      }, 250);
      return;
    }
    reloadOnce();
  });
  const waitingOf = reg => {
    if (!reg) return null;
    if (reg.waiting) return reg.waiting;
    if (reg.installing && reg.installing.state === 'installed' && navigator.serviceWorker.controller) return reg.installing;
    return null;
  };
  const nudge = sw => { if (!sw) return; try { sw.postMessage({ type: 'skipWaiting' }); sw.postMessage('skipWaiting'); } catch (e) { } };
  const show = reg => {
    const b = el(); if (!b) return;
    // v4.39.3: show each waiting worker once, for a few seconds, small and dismissible — never re-shown by a mode switch or a later sync
    const cur = waitingOf(reg); if (cur && cur === shownSw) return; shownSw = cur || shownSw;
    b.innerHTML = 'Update<i class="upd-x" role="button" aria-label="Dismiss">×</i>';
    b.hidden = false; clearTimeout(hideT); hideT = setTimeout(hide, 4500);
    b.onclick = async ev => {
      if (ev) ev.preventDefault();
      if (ev && ev.target && ev.target.closest && ev.target.closest('.upd-x')) { hide(); return; }
      if (applying || refreshing) return;
      let r = reg;
      try { r = await navigator.serviceWorker.getRegistration() || reg; } catch (e) { }
      const sw = waitingOf(r);
      if (!sw) { hide(); return; }
      applying = true;
      nudge(sw);
      // iOS often does not fire controllerchange after skipWaiting; hard-reload once after a short wait.
      setTimeout(() => { if (!refreshing) reloadOnce(); }, 1200);
    };
  };
  const sync = reg => { if (waitingOf(reg) && navigator.serviceWorker.controller) show(reg); else hide(); };
  const track = reg => {
    sync(reg);
    if (waitingOf(reg)) nudge(waitingOf(reg));
    reg.addEventListener('updatefound', () => {
      const inst = reg.installing; if (!inst) return;
      inst.addEventListener('statechange', () => {
        if (inst.state === 'installed' && navigator.serviceWorker.controller) { nudge(reg.waiting || inst); show(reg); }
        else if (inst.state === 'activated' || inst.state === 'redundant') sync(reg);
      });
    });
    const ping = () => reg.update().then(() => sync(reg)).catch(() => { });
    setInterval(ping, 60e3);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) ping(); });
  };
  const start = () => navigator.serviceWorker.register('./sw.js?v=88', { scope: './', updateViaCache: 'none' }).then(track).catch(() => { });
  if (document.readyState === 'complete') start(); else window.addEventListener('load', start);
})();
const R = window.ATSRemote;
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const money = (x, sign) => x == null || isNaN(x) ? '—' : (sign && x > 0 ? '+' : x < 0 ? '−' : '') + '$' + Math.abs(+x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = (x, d = 1) => x == null ? '—' : (x * 100).toFixed(d) + '%';
const cls = x => x > 0 ? 'up' : x < 0 ? 'dn' : '';
const noZone = s => String(s || '').replace(/midnight Bahrain/gi, '00:00').replace(/\bat midnight\b/gi, 'at 00:00').replace(/\buntil midnight\b/gi, 'until 00:00').replace(/\bBahrain\b/gi, '').replace(/\s+-\s+resets at/gi, ' · resets at').replace(/\s{2,}/g, ' ').replace(/\s+·/g, ' ·').trim();
const fmtT = (ep, withDay) => new Intl.DateTimeFormat('en-GB', Object.assign({ timeZone: 'Asia/Bahrain', hour: '2-digit', minute: '2-digit', second: withDay ? undefined : '2-digit', hour12: false }, withDay ? { day: 'numeric', month: 'short' } : {})).format(new Date(ep * 1000));
const hm = ep => fmtT(ep).slice(0, 5);
/** v4.39.5: a signal older than 2 minutes is not live: say so with its date instead of showing an old time as if it were now. */
const sigStale = ep => !ep || Date.now() / 1000 - ep > 120;
const sigAge = ep => !ep ? '' : sigStale(ep) ? 'Not live · ' + fmtT(ep, true) + ' ' + hm(ep) : hm(ep);
/** e.g. 'Running since Wed 25 Nov, 09:29' — no time-zone name. */
function sinceLine(ep) { if (!(+ep > 0)) return ''; const p = {};
  new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bahrain', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(ep * 1000)).forEach(x => { p[x.type] = x.value; });
  return 'Running since ' + p.weekday + ' ' + p.day + ' ' + p.month + ', ' + p.hour + ':' + p.minute; }
const sinceHtml = ep => { const s = sinceLine(ep); return s ? `<p class="muted small">${s}</p>` : ''; };
window.ATSSince = sinceHtml;
const I = {
  play: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none"/></svg>',
  stop: '<svg viewBox="0 0 24 24"><rect x="6.5" y="6.5" width="11" height="11" rx="2" fill="currentColor" stroke="none"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6"/></svg>', down: '<svg viewBox="0 0 24 24"><path d="M12 5v14M6 13l6 6 6-6"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>', x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  swap: '<svg viewBox="0 0 24 24"><path d="M4 8h13l-3-3M20 16H7l3 3"/></svg>', lock: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  alert: '<svg viewBox="0 0 24 24"><path d="M12 3.5l9 16.5H3z"/><path d="M12 10v4.5M12 17.5h.01"/></svg>', info: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>',
  chev: '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
};
const evIcon = l => ({ win: I.check, loss: I.x, error: I.alert, warn: I.swap, lock: I.lock, info: I.info }[l] || I.info);

/* ---------- bots ---------- */
const BOTS = [
  { id: 'daily1', name: 'ATS Bot', mono: 'D1', kind: 'd1' },
  { id: 'atsbot', name: 'Higher/Lower', mono: 'AB', kind: 'ab' },
  { id: 'ats', name: 'Rise and Fall', mono: 'RF', kind: 'rf' },
  { id: 'evenodd', name: 'Even/Odd', mono: 'EO', kind: 'dg' },
  { id: 'overunder', name: 'Over/Under', mono: 'OU', kind: 'dg' },
  { id: 'matchdiff', name: 'Matches/Differs', mono: 'MD', kind: 'dg' },
];
const BOT = Object.fromEntries(BOTS.map(b => [b.id, b]));
const SYMBOLS = [['1HZ10V', 'V10 (1s)'], ['1HZ25V', 'V25 (1s)'], ['1HZ50V', 'V50 (1s)'], ['1HZ75V', 'V75 (1s)'], ['1HZ100V', 'V100 (1s)'], ['R_10', 'V10'], ['R_25', 'V25'], ['R_50', 'V50'], ['R_75', 'V75'], ['R_100', 'V100'], ['JD10', 'Jump 10'], ['JD25', 'Jump 25'], ['JD50', 'Jump 50'], ['JD75', 'Jump 75'], ['RDBULL', 'Bull Market'], ['RDBEAR', 'Bear Market']];
const symShort = s => (SYMBOLS.find(x => x[0] === s) || [s, s])[1];
const sideLabel = (t, b) => ({ CALL: 'Rise', PUT: 'Fall', DIGITEVEN: 'Even', DIGITODD: 'Odd', DIGITOVER: 'Over ' + b, DIGITUNDER: 'Under ' + b, DIGITMATCH: 'Matches ' + b, DIGITDIFF: 'Differs ' + b, MULTUP: 'Up', MULTDOWN: 'Down' }[t] || t);
const rowBot = h => h.bot_id || (h.strategy === 'rf1h' ? 'rf1h' : 'ats');
const isReal = st => !!(st && st.mode === 'real');
const capOn = real => !!(real && +real.lifetime_cap > 0);
/** One shape for every server bot from /api/status. */
/** v4.39.6: a reversed bot says so on its card and page. */
function botOf(st, id) { const x = botOf0(st, id); if (x && x.params && x.params.reverse === true && !/^Reversed/.test(x.contract || '')) x.contract = 'Reversed · ' + x.contract; return x; }
function botOf0(st, id) {
  if (id === 'ats') { const v = st.classic || {}, b = st.bot, p = v.params || {};
    return { id, name: 'Rise and Fall', mono: 'RF', running: b.running, open: b.open, on: !!(b.running || b.open), state: b.state, msg: b.msg, halt: b.halt_reason, day: v.day || {}, ses: v.sessions, params: p, next: v.next,
      step: v.step || 0, recent: v.recent || [], stats: v.stats || {}, pos: v.position, signal: v.signal, skip: v.last_skip, view: v, started_at: b.started_at || v.started_at,
      market: `V25 (1s) · ${p.cycle === 'ticks' ? p.ticks + ' ticks' : (p.cycle || '5m') + ' candles'}`, contract: 'Rise / Fall' }; }
  if (id === 'daily1') { const v = st.daily1; if (!v) return null; const td = v.today || {}, stt = v.stats || {};
    return { id, name: BOT.daily1.name, mono: 'D1', running: !!v.running, open: !!v.trade, on: !!v.on, state: v.state, msg: v.msg, halt: v.halt_reason,
      day: { pnl: +td.pnl || 0, trades: td.trades || 0, wins: td.wins || 0, losses: td.losses || 0, state: v.lock ? 'locked' : 'trading' },
      params: { stake: 1 }, ses: null, next: null, step: 0,
      recent: (v.recent || []).map(r => ({ t: r.t1 || r.t0, type: r.side > 0 ? 'MULTUP' : 'MULTDOWN', stake: 1, profit: r.pnl, status: 'settled', mode: r.mode, bot_id: 'daily1' })),
      stats: { n: stt.trades || 0, wins: stt.wins || 0, losses: stt.losses || 0, winrate: stt.trades ? stt.wins / stt.trades : 0, pnl: stt.pnl || 0 },
      pos: v.trade || null, started_at: v.started_at, market: 'V25 (1s) · ×160', contract: 'Up / Down', d1: v }; }
  const v = (st.bots || {})[id]; if (!v) return null; const p = v.effective || v.params || {};
  if (id === 'atsbot') { const ab = v.ab || { run: {}, today: {} };
    return { id, name: BOT.atsbot.name, mono: 'AB', running: v.running, open: v.open, on: v.on, state: v.state, msg: v.msg, halt: v.halt_reason, day: v.day || {}, ses: v.sessions, params: p, next: v.next, step: v.step || 0,
      recent: v.recent || [], stats: v.stats || {}, pos: v.position, view: v, ab, demo_only: v.demo_only, outcome: ab.outcome || 'idle', started_at: v.started_at || (ab.run && ab.run.started_at), market: p.ses_on ? `${+p.ses_count || 0} sessions · target ${money(+p.target || 0)}` : `target ${money(+p.target || 0)}`, contract: 'Auto trading' }; }
  const contract = id === 'evenodd' ? (p.side === 'both' ? 'Even or Odd' : p.side === 'even' ? 'Even' : 'Odd') : id === 'overunder' ? (p.side === 'both' ? `Over ${p.over_digit} or Under ${p.under_digit}` : p.side === 'over' ? `Over ${p.over_digit}` : `Under ${p.under_digit}`) : (p.side === 'match' ? 'Matches' : 'Differs') + (p.digit_src === 'user' ? ' ' + p.digit : p.digit_src === 'random' ? ' · random digit' : ' · market digit');
  return { id, name: v.name, mono: BOT[id].mono, running: v.running, open: v.open, on: v.on, state: v.state, msg: v.msg, halt: v.halt_reason, day: v.day || {}, ses: v.sessions, params: p, next: v.next, step: v.step || 0,
    recent: v.recent || [], stats: v.stats || {}, pos: v.position, demo_only: v.demo_only, analysis: v.analysis, view: v, mgFactor: v.mg_factor, ratio: v.payout_ratio, started_at: v.started_at,
    market: `${symShort(p.symbol)} · ${p.ticks} tick${+p.ticks === 1 ? '' : 's'}`, contract };
}
const allBots = st => BOTS.map(b => botOf(st, b.id)).filter(Boolean);
function stateChip(x) { if (x.id === 'atsbot') return abChip(x); const ds = x.day && x.day.state;
  return ds === 'locked' && x.on ? ['ok', 'Goal locked'] : ds === 'stopped' && x.on ? ['bad', 'Day stopped'] : x.on ? (x.running ? ['live', 'Running'] : ['warn', 'Stopping']) : x.state === 'halted' ? ['bad', 'Halted'] : ['', 'Stopped']; }

/* ---------- theme ---------- */
const mq = matchMedia('(prefers-color-scheme: dark)');
const themePref = () => { try { return localStorage.getItem('ats.theme2') || 'auto'; } catch (e) { return 'auto'; } };
function applyTheme() { const p = themePref(); const dark = p === 'dark' || (p === 'auto' && mq.matches); document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelectorAll('meta[name=theme-color]').forEach(m => m.setAttribute('content', dark ? '#0a0b0e' : '#f4f5f7')); }
function setTheme(p) { try { localStorage.setItem('ats.theme2', p); } catch (e) { } applyTheme(); document.querySelectorAll('#themeSeg button').forEach(b => b.classList.toggle('on', b.dataset.t === p)); }
mq.addEventListener ? mq.addEventListener('change', applyTheme) : mq.addListener(applyTheme); applyTheme();

/* ---------- toasts ---------- */
let lastEv = null, lastToastKey = '', lastToastAt = 0, toastTimer = null;
function dismissToasts(immediate) { const box = $('toasts'); if (!box) return; clearTimeout(toastTimer); toastTimer = null;
  [...box.children].forEach(el => { if (immediate) { el.remove(); return; } if (el.classList.contains('out')) return; el.classList.add('out'); setTimeout(() => el.remove(), 320); }); }
function toast(o) { if (typeof o === 'string') o = { level: 'info', title: o };
  const box = $('toasts'); if (!box) return; const key = (o.level || 'info') + '|' + (o.title || '') + '|' + (o.text || '');
  if (key === lastToastKey && Date.now() - lastToastAt < 1600) return; lastToastKey = key; lastToastAt = Date.now(); dismissToasts(true);
  const el = document.createElement('div'); el.className = 'toast ' + (o.level || 'info'); el.setAttribute('role', 'status');
  el.innerHTML = `<span class="ti">${evIcon(o.level)}</span><span class="tt"><b>${esc(o.title)}</b>${o.text ? `<small>${esc(o.text)}</small>` : ''}</span>${o.t ? `<time>${hm(o.t)}</time>` : ''}<button type="button" class="toast-x" aria-label="Dismiss">${I.x}</button>`;
  const kill = ev => { if (ev) ev.stopPropagation(); if (el.classList.contains('out')) return; el.classList.add('out'); setTimeout(() => el.remove(), 320); };
  el.onclick = kill; el.querySelector('.toast-x').onclick = kill;
  box.appendChild(el); toastTimer = setTimeout(kill, o.ms || (o.level === 'error' ? 6500 : 4200)); }
const errToast = e => toast({ level: 'error', title: (e && e.message) || String(e) });
function catchUpEvents(st) { const evs = (st && st.events) || []; if (evs.length) lastEv = evs[evs.length - 1].id; }
function pumpEvents(st) { const evs = (st && st.events) || []; const top = evs.length ? evs[evs.length - 1].id : 0;
  if (lastEv == null) { lastEv = top; return; }
  const fresh = evs.filter(e => e.id > lastEv && !e.quiet); if (top > lastEv) lastEv = top; if (!fresh.length) return;
  const evLabel = e => { if (!e || !e.title) return e; let t = e.title; if (e.bot === 'atsbot') t = t.replace(/ATS Bot/g, 'Higher/Lower'); else if (e.bot === 'daily1') t = t.replace(/Daily \$1/g, 'ATS Bot'); return t === e.title ? e : Object.assign({}, e, { title: t }); };
  toast(evLabel([...fresh].reverse().find(e => e.level === 'error' || e.level === 'lock' || e.level === 'warn') || fresh[fresh.length - 1])); }

/* ---------- sheets ---------- */
function sheet(html, onMount) { dismissToasts(true); const w = $('sheetWrap'), s = $('sheet'); s.innerHTML = html; w.hidden = false; $('sheetBg').onclick = closeSheet; if (onMount) onMount(s); }
function closeSheet() { $('sheetWrap').hidden = true; $('sheet').innerHTML = ''; }
function ask({ title, text, ok = 'Continue', danger, real, html }) { return new Promise(res => {
  sheet(`<h2${real ? ' class="real-h"' : ''}>${esc(title)}</h2>${text ? `<p>${esc(text)}</p>` : ''}${html || ''}<div class="btns"><button type="button" class="btn ${real ? 'real' : danger ? 'danger' : 'primary'} block" id="askOk">${esc(ok)}</button><button type="button" class="btn ghost block" id="askNo">Cancel</button></div>`, s => {
    s.querySelector('#askOk').onclick = () => { closeSheet(); res(true); }; s.querySelector('#askNo').onclick = () => { closeSheet(); res(false); }; });
  $('sheetBg').onclick = () => { closeSheet(); res(false); }; }); }
const info = (title, text) => sheet(`<h2>${esc(title)}</h2>${text ? `<p>${esc(text)}</p>` : ''}<div class="btns"><button type="button" class="btn ghost block" id="ok">OK</button></div>`, s => { s.querySelector('#ok').onclick = closeSheet; });

/* ---------- forms: built once, patched only while not focused or edited ---------- */
const FORMS = new Set();
function formsBusy() { for (const f of FORMS) if (f.busy()) return true; return false; }
class FormCtl {
  /** schema: [{ title, fields: [{ k, label, type: 'n'|'i'|'b'|'sel'|'s', unit, opts, show(draft), hint }] }] */
  constructor(el, schema, values, opts = {}) { this.el = el; this.schema = schema; this.opts = opts; this.base = Object.assign({}, values); this.draft = Object.assign({}, values); this.dirty = false; this.disabled = null; this.build(); FORMS.add(this); }
  fields() { return this.schema.flatMap(g => g.fields).filter(f => f.type !== 'note'); }
  rows() { return this.schema.flatMap(g => g.fields); }
  ctl(f) { const v = this.draft[f.k], id = `${this.opts.prefix || 'f'}_${f.k}`;
    if (f.type === 'seg') { const opts = (typeof f.opts === 'function' ? f.opts(this.draft) : f.opts) || []; return `<span class="seg sm fseg" data-seg="${f.k}"><input type="hidden" id="${id}" data-k="${f.k}" value="${esc(v == null ? '' : v)}">${opts.map(o => `<button type="button" data-v="${esc(o[0])}"${String(o[0]) === String(v) ? ' class="on"' : ''}>${esc(o[1])}</button>`).join('')}</span>`; }
    if (f.type === 'b') return `<label class="switch"><input type="checkbox" id="${id}" data-k="${f.k}"${v === true || v === 1 || v === '1' || v === 'true' ? ' checked' : ''}><span></span></label>`;
    if (f.type === 'sel') { const opts = (typeof f.opts === 'function' ? f.opts(this.draft) : f.opts) || []; let html = '', last = null, open = false;
      for (const o of opts) { if (o[2] != null && o[2] !== last) { if (open) html += '</optgroup>'; html += `<optgroup label="${esc(o[2])}">`; last = o[2]; open = true; }
        html += `<option value="${esc(o[0])}"${String(o[0]) === String(v) ? ' selected' : ''}>${esc(o[1])}</option>`; }
      if (open) html += '</optgroup>'; return `<select id="${id}" data-k="${f.k}">${html}</select>`; }
    const num = f.type === 'n' || f.type === 'i';
    return `<span class="inp${num ? '' : ' wide'}">${f.unit === '$' ? '<i>$</i>' : ''}<input id="${id}" type="text" ${num ? `inputmode="${f.type === 'i' ? 'numeric' : 'decimal'}"` : 'autocapitalize="off"'} autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done" data-k="${f.k}" value="${esc(v == null ? '' : v)}">${f.unit && f.unit !== '$' ? `<i>${esc(f.unit)}</i>` : ''}</span>`; }
  build() {
    this.el.innerHTML = this.schema.map(g => `<fieldset class="fgroup"><legend>${esc(g.title)}</legend>${g.fields.map(f => f.type === 'note' ? `<div class="frow" data-row="${f.k}"><p class="muted small" style="margin:0">${esc(f.hint)}</p></div>` : `<div class="frow" data-row="${f.k}"><label for="${this.opts.prefix || 'f'}_${f.k}"><b>${esc(f.label)}</b>${f.hint ? `<small>${esc(f.hint)}</small>` : ''}</label>${this.ctl(f)}</div>`).join('')}</fieldset>`).join('');
    this.el.querySelectorAll('[data-k]').forEach(inp => { const f = this.fields().find(x => x.k === inp.dataset.k);
      const read = () => { const raw = inp.type === 'checkbox' ? inp.checked : inp.value;
        this.draft[f.k] = f.type === 'b' ? !!raw : (f.type === 'n' || f.type === 'i') ? (String(raw).trim() === '' ? '' : +String(raw).replace(',', '.')) : (f.num ? +raw : raw);
        inp.dataset.edited = '1'; if (!this.dirty) { this.dirty = true; } this.applyShow(); if (this.opts.onChange) this.opts.onChange(this, f.k); };
      inp.addEventListener('input', read); inp.addEventListener('change', read);
      if (inp.tagName === 'INPUT' && inp.type === 'text') inp.addEventListener('keydown', e => { if (e.key === 'Enter') inp.blur(); }); });
    this.el.querySelectorAll('.fseg').forEach(sg => sg.addEventListener('click', e => { const b = e.target.closest('button[data-v]'); if (!b || this.disabled) return; const inp = sg.querySelector('input'); inp.value = b.dataset.v; this.syncSeg(); inp.dispatchEvent(new Event('change')); }));
    this.applyShow();
  }
  syncSeg() { this.el.querySelectorAll('.fseg').forEach(sg => { const v = sg.querySelector('input').value; sg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === v)); }); }
  applyShow() { for (const f of this.rows()) if (f.show) { const row = this.el.querySelector(`[data-row="${f.k}"]`); const vis = !!f.show(this.draft); if (row && row.hidden === vis) row.hidden = !vis; } }
  /** New server values: update only inputs that are not focused, and nothing at all while there are unsaved edits. */
  patch(values) { this.base = Object.assign({}, values); if (this.dirty) return;
    const act = document.activeElement; this.draft = Object.assign({}, values);
    this.el.querySelectorAll('[data-k]').forEach(inp => { if (inp === act) return; const v = this.draft[inp.dataset.k];
      if (inp.type === 'checkbox') { const c = v === true || v === 1 || v === '1' || v === 'true'; if (inp.checked !== c) inp.checked = c; }
      else { const s = v == null ? '' : String(v); if (inp.value !== s) inp.value = s; } });
    this.syncSeg(); this.applyShow(); }
  setDisabled(d) { d = !!d; if (this.disabled === d) return; this.disabled = d; this.el.querySelectorAll('[data-k], .fseg button').forEach(i => { i.disabled = d; }); }
  discard() { this.dirty = false; this.el.querySelectorAll('[data-edited]').forEach(i => delete i.dataset.edited); const act = document.activeElement; if (act && this.el.contains(act)) act.blur(); this.patch(this.base); }
  saved(values) { this.dirty = false; this.el.querySelectorAll('[data-edited]').forEach(i => delete i.dataset.edited); this.patch(values); }
  busy() { return this.dirty || (document.activeElement && this.el.contains(document.activeElement)); }
  changes() { const out = {}; for (const f of this.fields()) if (String(this.draft[f.k]) !== String(this.base[f.k])) out[f.k] = this.draft[f.k]; return out; }
  destroy() { FORMS.delete(this); }
}
window.ATSForm = FormCtl;

/* ---------- settings schemas ---------- */
const sw = (k, label, hint, show) => ({ k, label, type: 'b', hint, show });
/* v4.39.6: Reverse and Signals on every bot */
const REV_HINT = { evenodd: 'Even ↔ Odd', overunder: 'Over d ↔ Under 9−d', matchdiff: 'Swaps the market digit (most ↔ least)', ats: 'Rise ↔ Fall', atsbot: 'Higher ↔ Lower, barrier flips' };
const revSw = id => sw('reverse', 'Reverse', REV_HINT[id] || 'Opposite side');
const SIG_OPTS = [['all', 'All'], ['off', 'Off'], ['one', 'One market']];
const sigOf = p => !p || !p.signal ? 'off' : p.scan === 'one' ? 'one' : 'all';
const sigVals = p => ({ sig_mode: sigOf(p), reverse: !!(p && p.reverse === true) });
/** Signals segment → the server's signal / scan params (One market reads and trades only the Market below). */
function sigOut(ch) { if (!('sig_mode' in ch)) return ch; const o = Object.assign({}, ch), m = o.sig_mode; delete o.sig_mode; o.signal = m !== 'off'; o.scan = m === 'one' ? 'one' : 'all'; return o; }
const nm = (k, label, unit, hint, show) => ({ k, label, type: 'n', unit, hint, show });
const it = (k, label, unit, hint, show) => ({ k, label, type: 'i', unit, hint, show });
const mgOn = d => !!d.martingale, sesOn = d => !!d.ses_on;
/* v4.28.0: Strategy picker (server shared/strategies.js). 'Current' is each bot's own logic and the default. */
const ST_DEF = { strat: 'current', st_ticks: 1, cf_need: 70, cf_tfs: '1m,5m,15m,1h', cf_core: true, cf_reverse: false, cf_check_s: 15, td_setup: 'zones', td_reverse: false,
  an_markets: 'all', an_ticks: 100, an_min: 55, an_reverse: false, ti_markets: 'all', ti_long: 120, ti_short: 25, ti_trigger: 20, ti_exit: 5, ti_confirm: 0, ti_pick: 'long' };
const ST_NAME = { current: 'Current', confluence: 'Confluence', topdown: 'Top-down', analyzer: 'Analyzer', ticks: 'Imbalance' };
const ST_FOR = { ats: ['current', 'confluence', 'topdown', 'analyzer', 'ticks'], atsbot: ['current', 'confluence', 'topdown', 'analyzer', 'ticks'], evenodd: ['current', 'analyzer', 'ticks'], overunder: ['current', 'analyzer', 'ticks'], matchdiff: ['current', 'analyzer', 'ticks'] };
const stOf = d => d.strat || 'current', stIs = (...a) => d => a.includes(stOf(d));
const stVals = p => { const o = {}; for (const k of Object.keys(ST_DEF)) o[k] = p && p[k] != null ? p[k] : ST_DEF[k]; return o; };
const TD_SETUP_OPTS = [['zones', 'Zones'], ['retest', 'Break & retest'], ['fib', 'Retest + Fib'], ['score', 'Confluence score']];
const MKT_OPTS = [['all', 'All markets'], ['one', 'This market']];
function stratGroup(bot) {
  const one = bot === 'atsbot', md = bot === 'matchdiff', dir = bot === 'ats' || one;
  const f = [{ k: 'strat', label: 'Strategy', type: 'sel', opts: ST_FOR[bot].map(s => [s, ST_NAME[s]]) },
    { k: 'st_n_cf', type: 'note', hint: 'Indicators on every picked timeframe must agree.', show: stIs('confluence') },
    it('cf_need', 'Agreement', '%', '', stIs('confluence')),
    { k: 'cf_tfs', label: 'Timeframes', type: 'sel', opts: [['1m,5m,15m,1h', 'M1 · M5 · M15 · H1'], ['1m,5m,15m', 'M1 · M5 · M15'], ['1m,5m', 'M1 · M5'], ['5m,15m,1h', 'M5 · M15 · H1'], ['15m,1h,4h', 'M15 · H1 · H4']], show: stIs('confluence') },
    sw('cf_core', 'Chart structure', 'Add S/R and trend', stIs('confluence')),
    one ? it('cf_check_s', 'Check every', 's', '', stIs('confluence')) : null,
    sw('cf_reverse', 'Reverse', 'Trade against it', stIs('confluence')),
    { k: 'st_n_td', type: 'note', hint: 'Trades at mapped zones and the 61.8–78.6 pullback with a 1-minute confirmation.', show: stIs('topdown') },
    bot === 'ats' ? null : { k: 'td_setup', label: 'Setup', type: 'sel', opts: TD_SETUP_OPTS, show: stIs('topdown') },
    sw('td_reverse', 'Reverse', 'Trade against the zone', stIs('topdown')),
    { k: 'st_n_an', type: 'note', hint: dir ? 'Takes the market with the most Rise or Fall ticks.' : 'Takes the Analyzer’s best market for this bot.', show: stIs('analyzer') },
    one ? null : { k: 'an_markets', label: 'Markets', type: 'sel', opts: MKT_OPTS, show: stIs('analyzer') },
    it('an_ticks', 'Ticks to scan', '', '', stIs('analyzer')),
    md ? null : nm('an_min', 'Minimum', '%', '', stIs('analyzer')),
    sw('an_reverse', 'Reverse', 'Trade against it', stIs('analyzer')),
    { k: 'st_n_ti', type: 'note', hint: md ? 'Differs on the digit that ran hot, until it cools to the exit gap.' : 'When one side runs ahead by the trigger gap, trades the comeback side until the gap closes to the exit gap, then rescans.', show: stIs('ticks') },
    one ? null : { k: 'ti_markets', label: 'Markets', type: 'sel', opts: MKT_OPTS, show: stIs('ticks') },
    one ? null : { k: 'ti_pick', label: 'Pick by', type: 'sel', opts: [['long', 'Long'], ['short', 'Short']], show: d => stOf(d) === 'ticks' && d.ti_markets !== 'one' },
    it('ti_long', 'Long window', 'ticks', '', stIs('ticks')), it('ti_short', 'Short window', 'ticks', '', stIs('ticks')),
    nm('ti_trigger', 'Trigger gap', 'pts', '', stIs('ticks')), nm('ti_exit', 'Exit gap', 'pts', '', stIs('ticks')),
    it('ti_confirm', 'Comeback ticks', '', '0 is off', stIs('ticks')),
    bot === 'ats' ? it('st_ticks', 'Duration', 'ticks', '', stIs('analyzer', 'ticks')) : null];
  return { title: 'Strategy', fields: f.filter(Boolean) };
}
const RF_DIRS = [['analysis', 'Our analysis'], ['topdown', 'Top-down zones']];
const rfTd = d => stOf(d) === 'topdown' || (stOf(d) === 'current' && d.direction === 'topdown');
const RF_SCHEMA = [
  stratGroup('ats'),
  { title: 'Trade', fields: [revSw('ats'), nm('stake', 'Stake', '$'), { k: 'direction', label: 'Direction', type: 'sel', opts: d => RF_DIRS.concat(RF_DIRS.some(o => o[0] === d.direction) ? [] : [[d.direction, d.direction]]), show: stIs('current') },
    { k: 'cycle', label: 'Candle', type: 'sel', opts: [['1m', '1 minute'], ['5m', '5 minutes'], ['15m', '15 minutes'], ['30m', '30 minutes'], ['1h', '1 hour']], show: d => !['analyzer', 'ticks'].includes(stOf(d)) },
    { k: 'td_setup', label: 'Setup', type: 'sel', opts: TD_SETUP_OPTS, show: rfTd },
    { k: 'td_note', label: 'Top-down zones', type: 'note', hint: 'Trades only when price is at a strong zone edge with a 1-minute confirmation; otherwise it skips. Any minute, contract runs for the candle. Backtest: 15 minutes was best, 55.7% on unseen data (break-even 53.2% at $0.35), about 4 trades a day. Not a proven edge.', show: d => rfTd(d) && (d.td_setup || 'zones') === 'zones' },
    { k: 'td_note2', label: 'Setup', type: 'note', hint: 'H1 break, pullback into the flipped zone, 1-minute rejection. Backtest Jul–Nov: about 50% at every expiry (break-even 53.2%). Not a proven edge.', show: d => rfTd(d) && (d.td_setup === 'retest' || d.td_setup === 'fib') },
    { k: 'td_note3', label: 'Setup', type: 'note', hint: 'Points for zone, flip, break, sweep and candle pattern; trades at 4+ after a 1-minute rejection. Backtest on unseen data: 51.5% at 15 minutes (break-even 53.2%). Not a proven edge.', show: d => rfTd(d) && d.td_setup === 'score' }] },
  { title: 'Martingale', fields: [sw('martingale', 'Martingale', 'Off is a flat stake'), nm('mg_factor', 'Factor', '×', '', mgOn), it('mg_max_steps', 'Steps', '', '', mgOn), sw('mg_reset_win', 'Reset on a win', '', mgOn), sw('smart_mg', 'Smart Martingale', 'Size or skip a recovery so it cannot pass the daily stop', mgOn)] },
  { title: 'Pacing', fields: [sw('patient', 'Patient mode', 'Space trades through the day'), it('warmup_min', 'Warm-up after 00:00', 'min', 'Wait after 00:00 before the first trade', d => d.patient !== false), it('gap_min', 'Gap between trades', 'min', 'Minimum wait after a win', d => d.patient !== false), it('per_hour', 'Max trades per hour', '', 'Then it waits', d => d.patient !== false), it('pause_loss', 'Pause after a loss', 's', 'Wait before the next trade', d => d.patient !== false)] },
  { title: 'Sessions', fields: [sw('ses_on', 'Sessions'), it('ses_count', 'Sessions per day', '', '', sesOn), nm('ses_tp', 'Session target', '$', '', sesOn), nm('ses_sl', 'Session stop', '$', '', sesOn), it('ses_pause', 'Pause between', 's', '', sesOn), sw('ses_sl_ends_day', 'Session stop ends the day', 'On: a session stop locks trading until 00:00. Off: wait the pause and start the next session', sesOn)] },
  { title: 'Daily limits', fields: [nm('day_tp', 'Daily lock', '$'), nm('day_sl', 'Daily stop', '$'), it('max_consec_losses', 'Max losses in a row')] },
];
const MG_MODES = { evenodd: [['fixed', 'Factor'], ['payout', 'From payout']], overunder: [['digit', 'Auto (per digit)'], ['fixed', 'Factor'], ['payout', 'From payout']], matchdiff: [['live', 'Live recovery'], ['side', 'Auto (×1.1 / ×11)'], ['fixed', 'Factor'], ['payout', 'From payout']] };
function dgSchema(id) {
  const side = { evenodd: [['both', 'Both'], ['even', 'Even'], ['odd', 'Odd']], overunder: [['both', 'Both'], ['over', 'Over'], ['under', 'Under']], matchdiff: [['differ', 'Differs'], ['match', 'Matches']] }[id];
  const digits = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => [a + i, String(a + i)]);
  const trade = [{ k: 'symbol', label: 'Market', type: 'sel', opts: SYMBOLS }, { k: 'side', label: 'Trade type', type: 'sel', opts: side }];
  if (id === 'overunder') trade.push({ k: 'over_digit', label: 'Over digit', type: 'sel', num: true, opts: digits(0, 8) }, { k: 'under_digit', label: 'Under digit', type: 'sel', num: true, opts: digits(1, 9) });
  if (id === 'matchdiff') trade.push({ k: 'digit_src', label: 'Digit', type: 'sel', opts: [['market', 'From the market'], ['user', 'My digit'], ['random', 'Random']] }, { k: 'digit', label: 'My digit', type: 'sel', num: true, opts: digits(0, 9), show: d => d.digit_src === 'user' });
  trade.unshift(revSw(id), { k: 'sig_mode', label: 'Signals', type: 'seg', opts: SIG_OPTS, hint: 'One market: reads and trades only the Market below', show: stIs('current') });
  trade.push(it('lookback', 'Ticks to analyze'), it('ticks', 'Duration', 'ticks'), nm('stake', 'Stake', '$'));
  return [
    stratGroup(id),
    { title: 'Trade', fields: trade },
    { title: 'Martingale', fields: [sw('martingale', 'Martingale', 'Off is a flat stake'), { k: 'mg_mode', label: 'Multiplier', type: 'sel', opts: MG_MODES[id], show: mgOn }, nm('mg_factor', 'Factor', '×', '', d => d.martingale && d.mg_mode === 'fixed'), it('mg_max_steps', 'Steps', '', '', mgOn), sw('mg_reset_win', 'Reset on a win', '', mgOn), sw('smart_mg', 'Smart Martingale', 'Size or skip a recovery so it cannot pass the daily stop', mgOn)] },
    { title: 'Pacing', fields: [sw('patient', 'Patient mode', 'Space trades through the day'), it('warmup_min', 'Warm-up after 00:00', 'min', 'Wait after 00:00 before the first trade', d => d.patient !== false), it('gap_min', 'Gap between trades', 'min', 'Minimum wait after a win', d => d.patient !== false), it('per_hour', 'Max trades per hour', '', 'Then it waits', d => d.patient !== false), it('pause_loss', 'Pause after a loss', 's', 'Wait before the next trade', d => d.patient !== false)] },
    { title: 'Sessions', fields: [sw('ses_on', 'Sessions'), it('ses_count', 'Sessions per day', '', '', sesOn), nm('ses_tp', 'Session target', '$', '', sesOn), nm('ses_sl', 'Session stop', '$', '', sesOn), it('ses_pause', 'Pause between', 's', '', sesOn), sw('ses_sl_ends_day', 'Session stop ends the day', 'On: a session stop locks trading until 00:00. Off: wait the pause and start the next session', sesOn)] },
    { title: 'Daily limits', fields: [nm('day_tp', 'Daily lock', '$'), nm('day_sl', 'Daily stop', '$'), it('max_consec_losses', 'Max losses in a row'), nm('gap', 'Gap between trades', 's')] },
  ];
}

/* ---------- navigation ---------- */
let view = 'home', botId = 'ats';
const VIEWS = ['home', 'bot', 'ab', 'd1', 'mt5', 'builder', 'stats', 'history', 'settings', 'users'];
/* v4.30.0 Bot Builder: its page and Blockly load on first open */
let blLoading = null; function loadBotLog() { if (window.ATSBotLog) return Promise.resolve(); if (!blLoading) blLoading = new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = 'botlog.js?v=' + APP_VER; sc.onload = res; sc.onerror = () => { blLoading = null; rej(new Error('Could not load the trade log')); }; document.head.appendChild(sc); }); return blLoading; }
let d1Loading = null; function loadDaily1() { return loadBotLog().then(() => { if (window.ATSDaily1) return; if (!d1Loading) d1Loading = new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = 'daily1.js?v=' + APP_VER; sc.onload = res; sc.onerror = () => { d1Loading = null; rej(new Error('Could not load ATS Bot')); }; document.head.appendChild(sc); }); return d1Loading; }); }
loadBotLog().then(() => loadDaily1()).then(() => { lastCards = ''; if (view === 'home') renderHome(); }).catch(() => { });
let bldLoading = null; function loadBuilder() { if (window.ATSBuilder) return Promise.resolve(); if (!bldLoading) bldLoading = new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = 'builder.js?v=' + APP_VER; sc.onload = res; sc.onerror = () => { bldLoading = null; rej(new Error('Could not load the Bot Builder')); }; document.head.appendChild(sc); }); return bldLoading; }
{ const tb = $('tabbar'), m5 = tb && tb.querySelector('[data-go="mt5"]'); if (tb && !tb.querySelector('[data-go="builder"]')) { const bt = document.createElement('button'); bt.type = 'button'; bt.dataset.go = 'builder'; bt.innerHTML = '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="7" height="6" rx="1.5"/><rect x="13" y="14" width="7" height="6" rx="1.5"/><path d="M7.5 10v4.5a2 2 0 0 0 2 2H13M16.5 14V9.5a2 2 0 0 0-2-2H11"/></svg><span>Builder</span>'; if (m5 && m5.nextSibling) tb.insertBefore(bt, m5.nextSibling); else tb.appendChild(bt); } }
function go(v, arg) { if (v === 'bot' && arg) botId = arg; if (v === 'bot' && botId === 'atsbot') v = 'ab'; else if (v === 'ab') botId = 'atsbot'; if (v === 'bot' && botId === 'daily1') v = 'd1'; else if (v === 'd1') botId = 'daily1'; view = v; if (window.ATSMT5) window.ATSMT5.show(v === 'mt5', v === 'home');
  for (const x of VIEWS) { const el = $('v-' + x); if (el) el.hidden = x !== v; }
  if (v === 'd1') loadDaily1().then(() => { if (view === 'd1') window.ATSDaily1.render(); }).catch(e => toast({ level: 'error', title: e.message }));
  if (v === 'builder') loadBuilder().then(() => { if (view === 'builder') window.ATSBuilder.show(true); }).catch(e => toast({ level: 'bad', title: e.message }));
  const tab = v === 'bot' || v === 'ab' || v === 'd1' ? 'home' : v; document.querySelectorAll('#tabbar button').forEach(b => b.classList.toggle('on', b.dataset.go === tab));
  R.wantHist = v === 'history' ? histBot : v === 'd1' ? 'daily1' : v === 'ab' ? 'atsbot' : v === 'bot' ? botId : R.wantHist;
  if (v === 'history' || v === 'd1' || v === 'ab' || v === 'bot') R.refresh(true).catch(() => { });
  window.scrollTo({ top: 0 }); render(); }
document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => go(b.dataset.go));

/* ---------- header ---------- */
function renderHeader() { if (window.ATSBrowser && R.browser()) { window.ATSBrowser.header(); return; } const st = R.st; const anyOn = st && allBots(st).some(x => x.on);
  const mt5Tab = document.querySelector('#tabbar [data-go=mt5]'); if (mt5Tab) mt5Tab.hidden = false;

  const badge = $('modeBadge'); badge.className = 'badge ' + (!st ? 'off' : isReal(st) ? 'real' : '');
  $('modeTxt').textContent = !st ? (R.hasKey() ? (R.err ? 'OFFLINE' : 'CONNECTING') : 'NOT PAIRED') : isReal(st) ? 'REAL' : 'DEMO';
  $('liveDot').className = 'live-dot' + (anyOn ? ' on' : '');
  const nRun = st ? runningNames(st).length : 0; $('stopTop').hidden = nRun < 1; $('stopTop').disabled = R.busy;
  const bal = st && st.account && st.account.balance; $('acctBal').textContent = bal == null ? '—' : money(bal);
  document.documentElement.classList.toggle('is-real', isReal(st));
  $('realStrip').hidden = !isReal(st);
  if (st && st.real) $('realStripTxt').textContent = 'Real money' + (capOn(st.real) ? ` · cap ${money(st.real.lifetime_cap)} (${money(st.real.room_left)} left)` : '');
  const hm_ = $('heroMode'); hm_.textContent = !st ? (R.err ? 'Offline' : 'Connecting') : isReal(st) ? 'Real' : 'Demo'; hm_.className = 'mode-tag' + (isReal(st) ? ' real' : !st ? ' off' : ''); hm_.hidden = !!st && !isReal(st); }

/* ---------- home ---------- */
const NAME_KEY = 'ats.name';
const isAdmin = () => !!(R.st && R.st.me && R.st.me.role === 'admin');
const isFriend = () => !!(R.st && R.st.me && R.st.me.role && R.st.me.role !== 'admin');
const hasMt5Ui = () => !!(R.st && R.st.me);
function friendify(s) {
  const t = String(s || '');
  if (!t) return '';
  if (/no demo token|deriv-demo\.env|\/opt\/ats\/.secrets\/deriv-demo/i.test(t)) return 'Add your Deriv demo token.';
  if (/no real token|DERIV_REAL|deriv-real/i.test(t)) return 'Add your Deriv real token to use Real.';
  if (/Deriv-App-ID header is required|app id required/i.test(t)) return 'Could not connect to Deriv. Try saving your token again.';
  return t.replace(/\/opt\/ats\/\S+/gi, '').replace(/\.secrets\/\S+/gi, '').replace(/DERIV_[A-Z0-9_]+/g, '').replace(/\s{2,}/g, ' ').trim();
}
function accountName() { const me = R.st && R.st.me; if (me && me.name) return me.name; try { const n = localStorage.getItem(NAME_KEY); if (n) return n; } catch (e) { } return 'Trader'; }
function editName() { const cur = accountName();
  sheet(`<h2>Your name</h2><p>Shown on the welcome screen. Stored only on this device.</p><input class="field" id="nmIn" maxlength="40" autocomplete="off" value="${esc(cur === 'Trader' ? '' : cur)}" placeholder="Name"><div class="btns"><button type="button" class="btn primary block" id="nmOk">Save</button><button type="button" class="btn ghost block" id="nmNo">Cancel</button></div>`, s => {
    const i = s.querySelector('#nmIn'); setTimeout(() => i.focus(), 50);
    const save = () => { const n = i.value.trim(); try { n ? localStorage.setItem(NAME_KEY, n.slice(0, 40)) : localStorage.removeItem(NAME_KEY); } catch (e) { } $('atsName').textContent = accountName(); closeSheet(); };
    s.querySelector('#nmOk').onclick = save; i.onkeydown = e => { if (e.key === 'Enter') save(); }; s.querySelector('#nmNo').onclick = closeSheet; }); }
$('atsNameEdit').onclick = editName;
/** Day bar: stop on the left, lock on the right, fill from $0. */
function dayBar(pnl, stop, lock) { stop = Math.max(0.01, +stop || 1); lock = Math.max(0.01, +lock || 1); const z = stop / (stop + lock) * 100, pn = +pnl || 0;
  const w = pn >= 0 ? Math.min(1, pn / lock) * (100 - z) : Math.min(1, -pn / stop) * z, l = pn >= 0 ? z : z - w;
  return `<div class="dbar" title="Daily stop −$${stop.toFixed(2)} · lock +$${lock.toFixed(2)}"><i class="z" style="left:${z}%"></i><i class="f ${pn >= 0 ? 'p' : 'n'}" style="left:${l}%;width:${w}%"></i></div><div class="dbar-l"><span>−$${stop.toFixed(2)}</span><span>+$${lock.toFixed(2)}</span></div>`; }
function sesDots(ss, ds) { if (!ss || !ss.on || !ss.count) return ''; const log = ss.log || [];
  return `<div class="sdots" title="Sessions">${Array.from({ length: ss.count }, (_, i) => { const lg = log[i]; const c = lg ? (lg.pnl > 0 ? 'w' : 'l') : i + 1 === ss.current && ds === 'trading' ? 'c' : ''; return `<i class="${c}"></i>`; }).join('')}<span>${Math.min(ss.done, ss.count)}/${ss.count}</span></div>`; }
function botLine(x) { if (!x.on) return x.halt ? 'Halted: ' + noZone(x.halt) : x.state === 'halted' ? noZone(x.msg || 'Halted') : 'Ready'; if (x.pos) return `${sideLabel(x.pos.type, x.pos.barrier) || (x.pos.dir === 'up' ? 'Rise' : 'Fall')} open · ${money(x.pos.stake)}`; return noZone(x.msg || 'Watching'); }
function cardHtml(x, real) { if (x.id === 'atsbot') return abCardHtml(x, real); if (x.id === 'daily1') return window.ATSDaily1 ? window.ATSDaily1.cardHtml(x, real) : ''; const [cc, ct] = stateChip(x); const d = x.day || {}; const demoOnly = real && x.id !== 'ats' && x.demo_only !== false; /* v4.39.4: digit bots unlocked on Real for the admin (server says demo_only:false) */
  const wr = d.trades ? Math.round((d.wins || 0) / d.trades * 100) + '%' : '—';
  return `<article class="bcard${x.on ? ' on' : ''}" data-bot="${x.id}">
    <header class="bc-h"><span class="mono">${x.mono}</span><div class="bc-t"><b>${esc(x.name)}</b><small>${esc(x.contract)} · ${esc(x.market)}</small></div><span class="chip ${cc}">${ct}</span></header>
    <div class="bc-m"><div><span class="eyebrow">Today</span><b class="${cls(d.pnl)}">${money(d.pnl || 0, true)}</b></div><div><span class="eyebrow">Trades</span><b>${d.trades || 0}</b></div><div><span class="eyebrow">Win rate</span><b>${wr}</b></div><div><span class="eyebrow">Stake</span><b>${x.next && x.next.stake ? money(x.next.stake) : money(x.params.stake)}</b></div></div>
    ${d.nolimit ? '<p class="muted small nolim">No daily limits on Real</p>' : dayBar(d.pnl, d.stop != null ? d.stop : x.params.day_sl, d.lock != null ? d.lock : x.params.day_tp)}
    <div class="bc-s"><span>${esc(botLine(x))}</span>${sesDots(x.ses, d.state)}</div>
    <footer class="bc-f"><button type="button" class="btn ${x.on ? 'ghost' : real && !demoOnly ? 'real' : 'primary'} sm" data-act="go"${R.busy || (x.open && !x.running) || demoOnly ? ' disabled' : ''}>${x.on ? (x.running ? I.stop + 'Stop' : 'Stopping…') : I.play + 'Start'}</button><button type="button" class="btn ghost sm" data-act="open">Details${I.chev}</button></footer>
  </article>`; }
function mt5CardHtml() { const M = window.ATSMT5 && window.ATSMT5.data(); if (!M) return `<article class="bcard" data-bot="mt5"><header class="bc-h"><span class="mono">M5</span><div class="bc-t"><b>MT5</b><small>MT5 CFD</small></div><span class="chip">Loading</span></header><div class="bc-s"><span>Connecting…</span></div><footer class="bc-f"><button type="button" class="btn ghost sm" data-act="open">Details${I.chev}</button></footer></article>`;
  if (!M.ea && (M.configured === false || M.full || !M.running)) {
    const line = M.full ? (M.error || 'This server is full') : M.configured ? (M.error || 'Terminal is not running') : 'Add your MT5 login in Settings';
    return `<article class="bcard" data-bot="mt5"><header class="bc-h"><span class="mono">M5</span><div class="bc-t"><b>MT5</b><small>MT5 CFD</small></div><span class="chip ${M.full ? 'bad' : ''}">${M.full ? 'Server full' : M.configured ? 'Saved' : 'Set up'}</span></header><div class="bc-s"><span>${esc(line)}</span></div><footer class="bc-f"><button type="button" class="btn ghost sm" data-act="open">${M.configured ? 'Details' : 'Set up'}${I.chev}</button></footer></article>`;
  }
  const e = M.ea || {}, t = e.today || {}, set = e.settings || {}, rec = e.recovery || {}, run = M.control === 'run', p = e.position;
  const [ct, cc] = window.ATSMT5.chip(M); const wr = t.trades ? Math.round(t.wins / t.trades * 100) + '%' : '—';
  return `<article class="bcard${run ? ' on' : ''}" data-bot="mt5">
    <header class="bc-h"><span class="mono">M5</span><div class="bc-t"><b>MT5</b><small>${set.reverse ? 'Reversed · ' : ''}${esc(set.lots)} lot · ${esc(String((e.symbol && e.symbol.name) || set.symbol || 'CFD').replace(/^Volatility /, 'V').replace(/ Index$/, ''))}</small></div><span class="chip ${cc}">${esc(ct)}</span></header>
    <div class="bc-m"><div><span class="eyebrow">Today</span><b class="${cls(t.pnl)}">${money(t.pnl || 0, true)}</b></div><div><span class="eyebrow">Trades</span><b>${t.trades || 0}</b></div><div><span class="eyebrow">Win rate</span><b>${wr}</b></div><div><span class="eyebrow">Recovery</span><b>${rec.on ? `${rec.step || 0}/${rec.steps}` : 'Off'}</b></div></div>
    ${dayBar(t.pnl, set.day_sl, set.day_tp)}
    <div class="bc-s"><span>${esc(p ? `${p.dir === 'up' ? 'Buy' : 'Sell'} ${p.lots} open · ${money(p.profit, true)}` : noZone(e.reason || ''))}</span></div>
    <footer class="bc-f"><button type="button" class="btn ${run ? 'ghost' : 'primary'} sm" data-act="go"${window.ATSMT5.busy() ? ' disabled' : ''}>${run ? I.stop + 'Stop' : I.play + 'Start'}</button><button type="button" class="btn ghost sm" data-act="open">Details${I.chev}</button></footer></article>`; }
let lastCards = '';
function renderHome() { if (window.ATSBrowser && R.browser()) { window.ATSBrowser.home(); return; }
  const paired = R.hasKey(); $('pairCard').hidden = paired && !R.authBad; $('homeMain').hidden = !paired || R.authBad;
  $('atsName').textContent = accountName();
  const st = R.st; if (!st) { $('statusTxt').textContent = !paired ? 'Not paired' : R.err ? R.err : 'Connecting…'; $('statusLine').className = 'status-line' + (R.err ? ' err' : ''); return; }
  const bots = allBots(st), real = isReal(st), M = window.ATSMT5 && window.ATSMT5.data();
  const todayAll = bots.reduce((a, x) => a + (+(x.day && x.day.pnl) || 0), 0), trades = bots.reduce((a, x) => a + (+(x.day && x.day.trades) || 0), 0);
  const mt5On = hasMt5Ui() && !!(M && M.control === 'run'); const running = bots.filter(x => x.on).length + (mt5On ? 1 : 0);
  const sum = `<div class="sm"><span class="eyebrow">Balance</span><b>${money(st.account.balance)}</b><small>${real ? 'Real' : 'Demo'} · ${esc(st.account.prefix || '')}</small></div>
    <div class="sm"><span class="eyebrow">Today</span><b class="${cls(todayAll)}">${money(todayAll, true)}</b><small>${trades} trade${trades === 1 ? '' : 's'} · Deriv bots</small></div>
    <div class="sm"><span class="eyebrow">Running</span><b>${running}<em>/7</em></b><small>${M && M.ea && M.ea.today ? 'MT5 ' + money(M.ea.today.pnl || 0, true) : 'bots'}</small></div>`;
  if ($('summary').innerHTML !== sum) $('summary').innerHTML = sum;
  const html = bots.map(x => cardHtml(x, real)).join('') + (hasMt5Ui() ? mt5CardHtml() : '');
  if (html !== lastCards) { lastCards = html; $('bots').innerHTML = html;
    $('bots').querySelectorAll('.bcard').forEach(c => { const id = c.dataset.bot;
      c.querySelector('[data-act=open]').onclick = () => id === 'mt5' ? go('mt5') : go('bot', id);
      const g = c.querySelector('[data-act=go]'); if (g) g.onclick = () => id === 'mt5' ? window.ATSMT5.toggle() : startStop(id); }); }
  $('stopAll').hidden = running < 1; $('stopAll').disabled = R.busy; $('stopAll').innerHTML = I.stop + 'Stop all';
  const rec = bots.flatMap(x => x.recent.map(r => Object.assign({ bot_id: x.id }, r))).filter(h => (h.mode === 'real' ? 'real' : 'demo') === (real ? 'real' : 'demo')).sort((a, b) => b.t - a.t).slice(0, 8); /* v4.39.3: Demo and Real never mix */
  const rh = rec.length ? rec.map(h => tradeRow(h, true)).join('') : '<li class="empty">No trades yet</li>'; if ($('recent').innerHTML !== rh) $('recent').innerHTML = rh;
  const age = R.lastOk ? Math.round((Date.now() - R.lastOk) / 1000) : null;
  $('statusTxt').textContent = R.err ? 'Offline · ' + R.err : `Server v${st.version} · ${st.feed === 'open' ? 'feed live' : 'feed ' + st.feed}${age != null && age > 15 ? ' · ' + age + 's ago' : ''}`;
  $('statusLine').className = 'status-line' + (R.err ? ' err' : ' ok'); }
async function startStop(id) { const st = R.st; if (!st) return; const x = botOf(st, id); if (!x) return;
  if (id === 'daily1') { if (window.ATSDaily1) return window.ATSDaily1.startStop(); return; }
  if (x.on) { try { await R.stop(id); toast({ level: 'info', title: x.name + ' stopping', text: x.open ? 'Waiting for the open trade to settle' : '' }); } catch (e) { errToast(e); } return; }
  if (id === 'ats' && isReal(st)) { if (!(await ask({ title: 'Start on real money?', text: 'Rise and Fall will trade your real balance.', real: true, ok: 'Start' }))) return; }
  if (['evenodd', 'overunder', 'matchdiff'].includes(id) && isReal(st)) { const p = x.params; if (!(await ask({ title: 'Start ' + x.name + ' on real money?', text: 'It trades your real balance: ' + money(p.stake) + ' stake' + (p.martingale !== false ? ', martingale ×' + p.mg_factor + ' after a loss' : '') + '. No daily stop, target lock or loss-streak limit on Real.', real: true, ok: 'Start on Real' }))) return; }
  if (id === 'atsbot' && isReal(st)) { const p = x.params; if (!(await ask({ title: 'Start Higher/Lower on real money?', text: p.ses_on ? `It trades your real balance: ${money(p.stake)} stake, ${p.ses_count} sessions of +${money(p.ses_tp)} / −${money(p.ses_sl)}, daily lock +${money(p.day_tp || p.target)} / stop −${money(p.day_sl)}.` : `It trades your real balance: ${money(p.stake)} stake, ×${p.mg_factor} after a loss, stops for the day at +${money(p.target)} or when the daily loss cap is reached.`, real: true, ok: 'Start on Real' }))) return; }
  try { await R.start(id); } catch (e) { errToast(e); } }
/** Everything running: Deriv bots that are on plus the MT5 EA when it is allowed to trade. */
function runningNames(st) { const M = window.ATSMT5 && window.ATSMT5.data(); return (st ? allBots(st).filter(x => x.on).map(x => x.name) : []).concat(M && M.control === 'run' ? ['MT5'] : []); }
async function stopAllNow() { const st = R.st; if (!st) return; const names = runningNames(st); if (!names.length) return;
  if (!(await ask({ title: 'Stop all bots?', text: names.join(', '), ok: 'Stop all', danger: true }))) return;
  try { const M = window.ATSMT5 && window.ATSMT5.data(); const d = await R.stopAll();
    if ((!d || !d.mt5 || !d.mt5.ok) && M && M.control === 'run') await window.ATSMT5.stop(); else if (window.ATSMT5) window.ATSMT5.load().then(() => render());
    toast({ level: 'info', title: 'All bots stopped' }); } catch (e) { errToast(e); } }
$('stopAll').onclick = stopAllNow; $('stopTop').onclick = stopAllNow;

/* ---------- trade rows ---------- */
function tradeRow(h, showBot) { const t = h.type || h.contract_type, set = h.status === 'settled' || h.status === 'won' || h.status === 'lost' || (h.profit != null && h.status !== 'open');
  const b = BOT[h.bot_id] || BOT.ats; const up = t === 'CALL' || t === 'DIGITOVER' || t === 'DIGITEVEN' || t === 'DIGITMATCH' || t === 'MULTUP';
  const glyph = t === 'CALL' ? I.up : t === 'PUT' ? I.down : t === 'DIGITEVEN' ? 'E' : t === 'DIGITODD' ? 'O' : t === 'DIGITOVER' ? '&gt;' + esc(h.barrier) : t === 'DIGITUNDER' ? '&lt;' + esc(h.barrier) : t === 'DIGITMATCH' ? '=' + esc(h.barrier) : t === 'DIGITDIFF' ? '≠' + esc(h.barrier) : '·';
  const tags = (h.reversed ? '<span class="tag rv" title="Reversed">R</span>' : '') + (h.mode === 'real' ? '<span class="tag real">REAL</span>' : '') + (h.step ? `<span class="tag">step ${h.step}</span>` : '') + (h.capped ? '<span class="tag">capped</span>' : '');
  if (h.bot_id === 'atsbot') { const w = +h.profit > 0; return `<li><span class="t-ico ${!set || w ? 'u' : 'd'}">${!set ? '·' : w ? I.check : I.x}</span><div class="t-main"><b>${!set ? 'Trade open' : w ? 'Won' : 'Lost'}${h.reversed ? '<span class="tag rv" title="Reversed">R</span>' : ''}${h.mode === 'real' ? '<span class="tag real">REAL</span>' : ''}</b><small>${showBot ? esc(BOT.atsbot.name) + ' · ' : ''}${fmtT(h.t)} · ${money(h.stake)}</small></div><div class="amt ${set ? cls(h.profit) : 'muted'}">${set ? money(h.profit, true) : 'Open'}</div></li>`; }
  return `<li><span class="t-ico ${up ? 'u' : 'd'}">${glyph}</span><div class="t-main"><b>${esc(sideLabel(t, h.barrier))}${tags}</b><small>${showBot ? esc(h.bot_id === 'builder' ? (h.why || 'Builder') : b.name) + ' · ' : ''}${fmtT(h.t)} · ${money(h.stake)}</small></div><div class="amt ${set ? cls(h.profit) : 'muted'}">${set ? money(h.profit, true) : 'Open'}</div></li>`; }

/* ---------- bot detail ---------- */
let form = null, formSig = '';
$('botBack').onclick = () => go('home');
$('botGo').onclick = () => startStop(botId);
let botActOpen = true, botClearArm = 0, botExtra = [], botHistMore = false, botHistBefore = 0, lastShownBot = '', botLogInit = false;
function botActToggle(open) { botActOpen = open; $('botActBox').hidden = !open; $('botActBtn').setAttribute('aria-expanded', String(open)); $('botActBtn').classList.toggle('open', open); }
$('botActBtn').onclick = () => botActToggle(!botActOpen);
$('botClear').onclick = async () => { const el = $('botClear');
  if (Date.now() > botClearArm) { botClearArm = Date.now() + 3500; el.classList.add('arm'); el.querySelector('span').textContent = 'Tap again to clear'; setTimeout(() => { if (Date.now() >= botClearArm) { el.classList.remove('arm'); el.querySelector('span').textContent = 'Clear history'; } }, 3600); return; }
  botClearArm = 0; el.classList.remove('arm'); el.querySelector('span').textContent = 'Clear history';
  try { const d = await R.act('POST', '/api/bots/' + botId + '/clear-history'); lastBR = ''; botExtra = []; toast({ level: 'win', title: 'History cleared', text: `${d.removed} trade${d.removed === 1 ? '' : 's'} removed` }); } catch (e) { errToast(e); } };
$('botLive').onclick = e => { if (e.target.closest('#botReset')) botResetClick(); };
async function botResetClick() { try { const d = await R.act('POST', '/api/bots/' + botId + '/reset-day'); toast({ level: 'win', title: 'Day reset', text: d.running ? 'Today’s counters reset · the bot stays on' : 'Demo is ready to start again' }); } catch (e) { errToast(e); } }
async function botLoadMore() { if (!botHistMore || !botHistBefore || R.busy) return; botHistMore = false;
  try { const d = await R.api('GET', '/api/bots/' + botId + '/history?limit=100&before=' + encodeURIComponent(botHistBefore));
    const have = new Set((botExtra.length ? botExtra : (botOf(R.st, botId).recent || [])).map(h => String(h.id || h.contract_id || h.t)));
    const add = (d.rows || []).filter(h => !have.has(String(h.id || h.contract_id || h.t)));
    if (add.length) { const base = botExtra.length ? botExtra : (botOf(R.st, botId).recent || []).slice(); botExtra = base.concat(add); lastBR = ''; renderBot(); }
    botHistBefore = d.next_before || 0; botHistMore = !!d.has_more; } catch (e) { botHistMore = true; } }
$('botScroll').addEventListener('scroll', () => { const el = $('botScroll'); if (el.scrollTop + el.clientHeight >= el.scrollHeight - 48) botLoadMore(); });
function rfFormValues(x) { const p = x.params; return Object.assign(stVals(p), p, { reverse: p.reverse === true }, { cycle: p.cycle === 'ticks' || p.cycle === 'custom' ? '5m' : p.cycle, ses_sl_ends_day: p.ses_sl_ends_day !== false }); }
function mountForm(x) { const sig = x.id; if (form && formSig === sig) return;
  if (form) form.destroy(); formSig = sig; $('botSave').hidden = true;
  const schema = x.id === 'ats' ? RF_SCHEMA : dgSchema(x.id);
  form = new FormCtl($('botForm'), schema, x.id === 'ats' ? rfFormValues(x) : Object.assign(stVals(x.params), x.params, sigVals(x.params), { ses_sl_ends_day: x.params.ses_sl_ends_day !== false }), { prefix: 'b_' + x.id, onChange: f => { $('botSave').hidden = !f.dirty; } }); }
$('botDiscard').onclick = () => { if (!form) return; form.discard(); $('botSave').hidden = true; };
$('botSaveBtn').onclick = async () => { if (!form || !R.st) return; const ch = form.changes();
  if (Object.values(ch).some(v => v === '' || (typeof v === 'number' && isNaN(v)))) { toast({ level: 'error', title: 'Fill in every field with a number' }); return; }
  const btn = $('botSaveBtn'); btn.disabled = true;
  try { if (botId === 'ats') { const cur = botOf(R.st, 'ats').params; await R.saveParams(Object.assign({}, cur, form.draft, { strategy: 'classic' })); }
    else await R.saveBot(botId, sigOut(ch));
    const x = botOf(R.st, botId); form.saved(botId === 'ats' ? rfFormValues(x) : Object.assign(stVals(x.params), x.params, sigVals(x.params), { ses_sl_ends_day: x.params.ses_sl_ends_day !== false })); $('botSave').hidden = true; toast({ level: 'win', title: 'Saved', text: BOT[botId].name }); }
  catch (e) { errToast(e); } btn.disabled = false; };
function analysisHtml(x) {
  if (x.id === 'ats') { const s = x.signal || {}, sk = x.skip;
    return `<section class="card"><div class="card-h"><h3>Signal</h3><span class="muted">${sigAge(s.at)}</span></div>
      <div class="sig"><span class="sig-dir ${s.dir === 'up' ? 'up' : s.dir === 'down' ? 'dn' : ''}">${s.dir === 'up' ? I.up + 'Rise' : s.dir === 'down' ? I.down + 'Fall' : 'Neutral'}</span><b>${s.conf != null ? s.conf + '%' : '—'}</b><small>${s.note ? esc(s.note) : `${esc(s.tf || '')} candles · lean ${esc(s.lean || '—')}`}</small></div>
      ${sk ? `<p class="muted small">Last skip ${hm(sk.at)}: ${esc(sk.why)}</p>` : ''}</section>`; }
  const an = x.analysis; if (!an || !an.a || an.a.even_pct == null) return `<section class="card"><div class="card-h"><h3>Analysis</h3></div><p class="muted">${x.on ? 'Reading the market…' : '—'}</p></section>`;
  return digitPanel(x, an); }
/** Digit analysis exactly as Mohamed's HTML: signal cards, sequence, streaks, primary bars, digit grid (most green, least red). */
const SYMN = s => (SYMBOLS.find(o => o[0] === s) || [s, s])[1];
function digitPanel(x, an) {
  const a = an.a, p = an.p || x.effective || x.params, id = x.id, f1 = v => (+v || 0).toFixed(1), c = an.cards;
  const mode = id === 'evenodd' ? 'eo' : id === 'overunder' ? 'ou' : 'md';
  const card = (cl, lab, o, txt) => `<div class="sg-card ${cl}"><span>${esc(lab)}</span><b>${o ? esc(o.name) : 'Scanning…'}</b><em>${o ? esc(txt(o)) : '—'}</em></div>`;
  const sig = !c ? '' : mode === 'eo' ? card('a', 'Most Even', c.even, o => f1(o.pct) + '%') + card('b', 'Most Odd', c.odd, o => f1(o.pct) + '%')
    : mode === 'ou' ? card('a', 'Most Over', c.over, o => f1(o.pct) + '%') + card('b', 'Most Under', c.under, o => f1(o.pct) + '%')
    : (p.digit_src === 'user' ? card('a', 'Most D' + p.digit, c.most, o => `D${o.digit} · ${f1(o.pct)}%`) + card('b', 'Least D' + p.digit, c.least, o => `D${o.digit} · ${f1(o.pct)}%`)
      : card('a', 'Most Occurring Digit', c.most, o => `D${o.digit} · ${f1(o.pct)}%`) + card('b', 'Least Occurring Digit', c.least, o => `D${o.digit} · ${f1(o.pct)}%`));
  const seqT = mode === 'eo' ? 'Even / Odd Sequence' : mode === 'ou' ? 'Over / Under Sequence' : 'Digit Sequence';
  const chip = (ch, i, n) => { const cl = mode === 'md' ? (+ch % 2 === 0 ? 'even' : 'odd') : mode === 'eo' ? (ch === 'E' ? 'even' : 'odd') : ch === 'O' ? 'over' : ch === 'U' ? 'under' : 'mid';
    return `<i class="${cl}${i === n - 1 ? ' newest' : ''}">${esc(ch)}</i>`; };
  const seq = (a.seq || []).map((ch, i, arr) => chip(ch, i, arr.length)).join('');
  const st = a.streaks, tt = mode === 'eo' ? ['Even Streaks', 'Odd Streaks'] : ['Over Streaks', 'Under Streaks'];
  const sbox = (cl, t, cur, mx, avg) => `<div class="sk-box ${cl}"><b>${t}</b><div><span><small>Current</small>${cur}</span><span><small>Max</small>${mx}</span><span><small>Avg</small>${avg ? (+avg).toFixed(2) : '0'}</span></div></div>`;
  const streaks = st ? `<div class="sk-grid">${sbox('a', tt[0], st.curA, st.maxA, st.avgA)}${sbox('b', tt[1], st.curB, st.maxB, st.avgB)}</div>` : '';
  const bar = (cl, txt, pc) => `<div class="pb-track"><div class="pb-fill ${cl}" style="width:${f1(pc)}%"><span>${esc(txt)}</span></div></div>`;
  const bars = mode === 'eo' ? bar('a', `Even ${f1(a.even_pct)}% (${a.even})`, a.even_pct) + bar('b', `Odd ${f1(a.odd_pct)}% (${a.odd})`, a.odd_pct)
    : mode === 'ou' ? bar('a', `Over ${a.over_digit} · ${f1(a.over_pct)}% (${a.over})`, a.over_pct) + bar('b', `Under ${a.under_digit} · ${f1(a.under_pct)}% (${a.under})`, a.under_pct) : '';
  const peak = Math.max(...a.freq, 1);
  const grid = a.freq.map((v, d) => `<div class="dg-cell${d === a.most ? ' most' : ''}${d === a.least ? ' least' : ''}"><small>${f1(a.freq_pct[d])}%</small><div class="dg-plot"><i style="height:${Math.max(2, v / peak * 58) * 48 / 58}px"></i></div><b>${d}</b></div>`).join('');
  const stl = sigStale(an.at), next = stl ? '' : an.wait ? esc(an.wait) : an.contract_type ? `${esc(sideLabel(an.contract_type, an.barrier))} on ${esc(SYMN(an.trade_symbol || p.symbol))}` : '';
  return `<section class="card dg-panel"><div class="card-h"><h3>Live Signals</h3><span class="muted">${a.n} ticks · ${esc(SYMN(an.symbol || p.symbol))} · ${sigAge(an.at)}</span></div>
    ${sig ? `<div class="sg-grid">${sig}</div>` : ''}${next ? `<p class="dg-next"><span class="eyebrow">${an.preview && !x.on ? 'Would trade' : 'Next'}</span>${next}</p>` : ''}</section>
    <section class="card dg-panel"><div class="card-h"><h3>${seqT}</h3></div><div class="sq-strip">${seq}</div></section>
    ${streaks ? `<section class="card dg-panel"><div class="card-h"><h3>Streak Analysis</h3></div>${streaks}</section>` : ''}
    ${bars ? `<section class="card dg-panel"><div class="card-h"><h3>${mode === 'eo' ? 'Even / Odd' : 'Over / Under'}</h3></div><div class="pb-list">${bars}</div></section>` : ''}
    <section class="card dg-panel"><div class="card-h"><h3>Digit Statistics</h3></div><div class="dg-grid">${grid}</div>
      <div class="ml-row"><span class="ml most">Most occurring: <b>${a.most}</b></span><span class="ml least">Least occurring: <b>${a.least}</b></span></div></section>`; }
function liveHtml(x) { const d = x.day || {}, ss = x.ses, pos = x.pos;
  const mg = x.params.martingale ? `${x.step || 0}/${x.params.mg_max_steps} · ×${(x.mgFactor || x.params.mg_factor || 0).toFixed ? (+(x.mgFactor || x.params.mg_factor)).toFixed(2) : x.params.mg_factor}` : 'Off';
  return `<section class="card live-card"><div class="lv-top"><div><span class="eyebrow">Today</span><div class="big ${cls(d.pnl)}">${money(d.pnl || 0, true)}</div></div><div class="lv-r"><span class="eyebrow">All time</span><b class="${cls(x.stats.pnl)}">${money(x.stats.pnl || 0, true)}</b><small>${x.stats.n || 0} trades · ${pct(x.stats.winrate, 0)}</small></div></div>
    ${d.nolimit ? '<p class="muted small nolim">No daily limits on Real</p>' : dayBar(d.pnl, d.stop != null ? d.stop : x.params.day_sl, d.lock != null ? d.lock : x.params.day_tp)}
    <div class="kvs"><div><span class="eyebrow">Trades</span><b>${d.trades || 0}</b></div><div><span class="eyebrow">Win rate</span><b>${d.trades ? Math.round(d.wins / d.trades * 100) + '%' : '—'}</b></div><div><span class="eyebrow">Next stake</span><b>${x.next && x.next.stake ? money(x.next.stake) : money(x.params.stake)}</b></div><div><span class="eyebrow">Martingale</span><b>${mg}</b></div></div>
    ${ss && ss.on ? `<div class="ses-row"><span>${d.state !== 'trading' || ss.done >= ss.count ? `${Math.min(ss.done, ss.count)}/${ss.count} sessions` : `Session ${ss.current}/${ss.count} · ${money(ss.pnl, true)}`}${ss.until ? ' · next ' + hm(ss.until) : ''}</span>${sesDots(ss, d.state)}</div>` : ''}
    <p class="lv-msg">${esc(botLine(x))}</p>
    ${sinceHtml(x.started_at)}
    ${!isReal(R.st) && d.can_reset && (d.state === 'locked' || d.state === 'stopped' || d.trades) ? `<button type="button" class="ab-reset" id="botReset"${R.busy ? ' disabled' : ''}>${AB_RESET}<span>Reset day</span></button>` : ''}
    ${pos ? `<div class="pos"><span class="eyebrow">Open contract</span><b>${esc(pos.label || sideLabel(pos.type, pos.barrier) || (pos.dir === 'up' ? 'Rise' : 'Fall'))} · ${money(pos.stake)}</b>${pos.pnl != null ? `<span class="${cls(pos.pnl)}">${money(pos.pnl, true)}</span>` : ''}</div>` : ''}</section>`; }
let lastLive = '', lastAn = '', lastBR = '';
function tradeLogRows(id, recent) {
  const rec = recent || [], hist = ((R.hist && R.histBot === id && R.hist.rows) || []).filter(h => (h.mode === 'real' ? 'real' : 'demo') === (isReal(R.st) ? 'real' : 'demo')), seen = new Set(), out = [];
  const add = h => { const k = String(h.contract_id || h.id || h.cid || ((h.t1 || h.t || '') + ':' + (h.profit != null ? h.profit : h.pnl))); if (k && seen.has(k)) return; if (k) seen.add(k); out.push(h); };
  rec.forEach(add); hist.forEach(add); return out;
}
function paintTradeLog(host, id, rows, mode) {
  const BL = window.ATSBotLog; if (!BL) { loadBotLog().then(() => { if (view === 'ab') renderAB(); else if (view === 'bot') renderBot(); }); return; }
  BL.css();
  const el = host; if (!el) return;
  const card = el.closest('.card'); if (card) card.classList.toggle('bl-real', mode === 'real');
  const html = BL.body('bot:' + id, { mode, trades: rows });
  if (el.dataset.blsig !== html) { el.dataset.blsig = html; el.innerHTML = html; }
  if (!el._blBound) { el._blBound = true; el.addEventListener('click', e => { if (BL.onClick(e, 'bot:' + id)) { el.dataset.blsig = ''; if (view === 'ab') renderAB(); else renderBot(); } }); }
}
function retitleLog(btnId, subId, mode, rows) {
  const BL = window.ATSBotLog, btn = $(btnId);
  const title = btn && btn.querySelector('b'); if (title && title.textContent !== 'Log') title.textContent = 'Log';
  if (btn) { const card = btn.closest('.card'); if (card) card.classList.toggle('bl-real', mode === 'real'); }
  if ($(subId) && BL) {
    const n = (rows || []).map(BL.norm).filter(Boolean).filter(r => (r.mode || 'demo') === mode);
    $(subId).innerHTML = BL.totalLine(mode, BL.statsOf(n));
  }
}
function renderBot() { const st = R.st; if (!st) return; const x = botOf(st, botId); if (!x) { go('home'); return; }
  if (lastShownBot !== botId) { lastShownBot = botId; lastLive = lastAn = lastBR = ''; botExtra = []; botHistMore = false; botHistBefore = 0; botClearArm = 0; }
  const real = isReal(st), demoOnly = real && x.id !== 'ats' && x.demo_only !== false;
  $('botMono').textContent = x.mono; $('botName').textContent = x.name; $('botSub').textContent = `${x.contract} · ${x.market}`;
  const [cc, ct] = stateChip(x); $('botChip').className = 'chip ' + cc; $('botChip').textContent = ct;
  const g = $('botGo'); g.className = 'btn ' + (x.on ? 'ghost' : real && !demoOnly ? 'real' : 'primary'); g.innerHTML = x.on ? (x.running ? I.stop + 'Stop' : 'Stopping…') : I.play + 'Start'; g.disabled = R.busy || (x.open && !x.running) || demoOnly;
  const lv = liveHtml(x); if (lv !== lastLive) { lastLive = lv; $('botLive').innerHTML = lv; }
  const an = analysisHtml(x); if (an !== lastAn) { lastAn = an; $('botAnalysis').innerHTML = an; }
  const list = tradeLogRows(x.id, botExtra.length ? botExtra : (x.recent || []));
  const mode = real ? 'real' : 'demo';
  if (!botLogInit) { botActToggle(true); botLogInit = true; }
  retitleLog('botActBtn', 'botActSub', mode, list);
  if ($('botRecent')) $('botRecent').hidden = true;
  paintTradeLog($('botScroll'), x.id, list, mode);
  if (!botExtra.length && (x.recent || []).length >= 500) { botHistMore = true; botHistBefore = x.recent[x.recent.length - 1].t; }
  $('botClear').hidden = !list.length || x.on; $('botClear').disabled = R.busy;
  mountForm(x); form.patch(x.id === 'ats' ? rfFormValues(x) : Object.assign({}, x.params, sigVals(x.params))); form.setDisabled(x.on);
  $('botFormLock').hidden = !x.on; $('botFormNote').textContent = ''; }

/* ---------- ATS Bot (v4.14): compact dashboard. Never shows what it trades. Follows the account (Demo / Real), locks for the day after its target or stop. ---------- */
const AB_ICON = '<svg viewBox="0 0 24 24"><path d="M13 2.5L4.5 13.5H11l-1 8 8.5-11H12z" fill="currentColor" stroke="none"/></svg>';
const AB_RESET = '<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5"/></svg>';
const abLock = x => (x.ab && x.ab.lock) || null;
function abChip(x) { const o = x.outcome, lk = abLock(x); if (lk) return lk.state === 'target' ? ['ok', 'Target hit'] : ['bad', 'Stopped']; return x.on ? (x.running ? ['live', 'Running'] : ['warn', 'Stopping']) : o === 'target' ? ['ok', 'Target hit'] : o === 'stopped' ? ['bad', 'Stopped'] : o === 'halted' ? ['bad', 'Halted'] : ['', 'Ready']; }
function abStatus(x) { const td = x.ab.today || {}, lk = abLock(x);
  if (lk) return lk.text;
  if (x.on && !x.running) return 'Finishing the last trade…';
  if (x.running) return x.pos ? `Trade open · ${money(x.pos.stake)}` : /^(Analysing|Waiting|Cooling|Warming|Session |Day locked|Day stopped)/.test(x.msg || '') ? x.msg : td.trades ? `Trading · ${td.trades} trade${td.trades === 1 ? '' : 's'} today` : 'Reading the market…';
  if (x.outcome === 'halted') return x.msg || 'Stopped';
  return 'Ready'; }
const abAnalysing = x => !!(x.running && !x.pos && /^(Analysing|Waiting|Cooling|Warming|Session |Day locked|Day stopped)/.test(x.msg || ''));
function abBar(pnl, target) { const t = Math.max(0.01, +target || 1), w = Math.max(0, Math.min(1, (+pnl || 0) / t)) * 100;
  return `<div class="ab-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(w)}"><i style="width:${w.toFixed(1)}%"></i></div>`; }
const abWr = td => td.trades ? Math.round(td.wins / td.trades * 100) + '%' : '—';
function abCardHtml(x, real) { const [cc, ct] = abChip(x), td = x.ab.today || {}, t = +x.params.target || 1, lk = abLock(x), dis = R.busy || (x.open && !x.running) || (!x.on && !!lk), d = x.day || {}, ss = x.ses;
  const bar = ss && ss.on ? dayBar(td.pnl, d.stop != null ? d.stop : x.params.day_sl, d.lock != null ? d.lock : t) : abBar(td.pnl, t);
  return `<article class="bcard ab-card${x.on ? ' on' : ''}" data-bot="atsbot">
    <header class="bc-h"><span class="mono ab-mono">${AB_ICON}</span><div class="bc-t"><b>Higher/Lower</b><small>Auto trading · ${ss && ss.on ? ss.count + ' sessions · ' : ''}target ${money(t)}</small></div><span class="chip ${cc}">${ct}</span></header>
    <div class="bc-m"><div><span class="eyebrow">Today</span><b class="${cls(td.pnl)}">${money(td.pnl || 0, true)}</b></div><div><span class="eyebrow">Wins</span><b>${td.wins || 0}</b></div><div><span class="eyebrow">Losses</span><b>${td.losses || 0}</b></div><div><span class="eyebrow">Win rate</span><b>${abWr(td)}</b></div></div>
    ${bar}
    <div class="bc-s"><span${abAnalysing(x) ? ' class="ab-analysing"' : ''}>${!x.on && lk ? I.lock : ''}${esc(abStatus(x))}</span>${ss && ss.on ? sesDots(ss, d.state) : `<span class="ab-pct">${Math.round((x.ab.progress || 0) * 100)}%</span>`}</div>
    <footer class="bc-f"><button type="button" class="btn ${x.on ? 'ghost' : real ? 'real' : 'primary'} sm" data-act="go"${dis ? ' disabled' : ''}>${x.on ? (x.running ? I.stop + 'Stop' : 'Stopping…') : lk ? I.lock + 'Locked' : I.play + 'Start'}</button><button type="button" class="btn ghost sm" data-act="open">Open${I.chev}</button></footer>
  </article>`; }
const AB_SCHEMA = [
  stratGroup('atsbot'),
  { title: 'Parameters', fields: [
    revSw('atsbot'),
    nm('stake', 'Stake', '$', 'First trade of every chain'),
    nm('payout_pct', 'Payout', '%', 'Profit per win; the recovery stake is sized from live prices'),
    nm('target', 'Daily target', '$', 'Locks for the day when today is up this much'),
    nm('day_sl', 'Daily stop', '$', 'The day ends when net daily P/L is down this much', sesOn),
    it('max_consec_losses', 'Stop after', 'losses', 'Losses in a row that count as one stop'),
    it('max_stops', 'Stops per day', '', 'Stop events that lock the day', d => !d.ses_on),
    sw('martingale', 'Martingale', 'Off is a flat stake'),
    sw('smart_mg', 'Smart Martingale', 'Size or skip a recovery so it cannot pass the daily stop', d => d.martingale !== false),
    it('cooloff_min', 'Cool-off after a stop', 'min', 'Wait before trading again', d => !d.ses_on),
    it('pause_win', 'Pause after win', 's', 'Wait, then a fresh read'),
    it('pause_loss', 'Pause after loss', 's', 'Wait before the recovery trade'),
    sw('patient', 'Patient mode', 'Space trades through the day'),
    it('warmup_min', 'Warm-up after 00:00', 'min', 'Wait after 00:00 before the first trade', d => d.patient !== false),
    it('gap_min', 'Gap between trades', 'min', 'Minimum wait after a win', d => d.patient !== false),
    it('per_hour', 'Max trades per hour', '', 'Then it waits', d => d.patient !== false)] },
  { title: 'Sessions', fields: [sw('ses_on', 'Sessions'), it('ses_count', 'Sessions per day', '', '', sesOn), nm('ses_tp', 'Session target', '$', '', sesOn), nm('ses_sl', 'Session stop', '$', '', sesOn), it('ses_pause', 'Pause between', 's', '', sesOn), sw('ses_sl_ends_day', 'Session stop ends the day', 'On: a session stop locks trading until 00:00. Off: wait the pause and start the next session', sesOn)] }];
let abForm = null, abOpen = false, lastAbHero = '', lastAbRec = '';
const abVals = p => Object.assign(stVals(p), { reverse: p.reverse === true, stake: p.stake, payout_pct: p.payout_pct != null ? p.payout_pct : 25, target: p.target, max_consec_losses: p.max_consec_losses, martingale: p.martingale !== false, smart_mg: p.smart_mg !== false, pause_win: p.pause_win != null ? p.pause_win : 5, pause_loss: p.pause_loss != null ? p.pause_loss : 30, patient: p.patient !== false, warmup_min: p.warmup_min != null ? p.warmup_min : 10, gap_min: p.gap_min != null ? p.gap_min : 3, per_hour: p.per_hour != null ? p.per_hour : 6, cooloff_min: p.cooloff_min != null ? p.cooloff_min : 60, max_stops: p.max_stops != null ? p.max_stops : 1,
  ses_on: !!p.ses_on, ses_count: p.ses_count != null ? p.ses_count : 20, ses_tp: p.ses_tp != null ? p.ses_tp : 1, ses_sl: p.ses_sl != null ? p.ses_sl : 2.1, ses_pause: p.ses_pause != null ? p.ses_pause : 900, day_sl: +p.day_sl > 0 && +p.day_sl < 1e6 ? +p.day_sl : +(p.ses_sl != null ? p.ses_sl : 2.1), ses_sl_ends_day: p.ses_sl_ends_day === true });
let abRec = null; // v4.17: recovery sized by the server from live quotes (stakes, factor, worst)
function abWorst(d) { const s = +d.stake, pct = +d.payout_pct, n = Math.round(+d.max_consec_losses), k = Math.max(1, Math.round(+d.max_stops || 1)); if (!(s > 0 && pct > 0 && n >= 1 && n <= 20)) return '';
  const r = abRec, same = r && r.stakes && r.stakes[0] === s && r.stakes.length === n;
  let ch = same ? r.stakes.slice() : null;
  if (!ch) { const prof = Math.ceil(s * (1 + pct / 100) * 100 - 1e-6) / 100 - s, ratio = r && r.ratio ? r.ratio : 0.27; ch = [s]; let loss = s;
    for (let i = 1; i < n; i++) { const st = Math.ceil((loss + prof) / ratio * 100) / 100; ch.push(st); loss += st; } }
  const chain = ch.reduce((a, b) => a + b, 0), ap = same ? '' : '≈ ';
  const rec = n > 1 ? `Recovery ${ap}${money(ch[1])} (×${(ch[1] / s).toFixed(2)}) · ` : '';
  if (d.ses_on) { const sl = +d.ses_sl || chain, cnt = Math.max(1, Math.round(+d.ses_count || 1)), day = +d.day_sl > 0 && +d.day_sl < 1e6 ? +d.day_sl : sl;
    return `${rec}session stop −${money(sl)} · ${cnt} session${cnt === 1 ? '' : 's'} · daily stop −${money(day)}`; }
  const worst = Math.round(chain * k * 100) / 100;
  return `${rec}worst case for one day −${ap}${money(worst)}${k > 1 ? ' · ' + k + ' stops' : ''}`; }
function abMountForm(x) { if (abForm) return; $('abSave').hidden = true;
  abForm = new FormCtl($('abForm'), AB_SCHEMA, abVals(x.params), { prefix: 'ab', onChange: f => { $('abSave').hidden = !f.dirty; $('abWorst').textContent = abWorst(f.draft); } });
  $('abWorst').textContent = abWorst(abVals(x.params)); }
function abToggle(open) { abOpen = open; $('abParamsBox').hidden = !open; $('abParamsBtn').setAttribute('aria-expanded', String(open)); $('abParamsBtn').classList.toggle('open', open); }
$('abParamsBtn').onclick = () => abToggle(!abOpen);
let abActOpen = true, abLogInit = false; // v4.37.0: Log open by default
function abActToggle(open) { abActOpen = open; $('abActBox').hidden = !open; $('abActBtn').setAttribute('aria-expanded', String(open)); $('abActBtn').classList.toggle('open', open); }
$('abActBtn').onclick = () => abActToggle(!abActOpen);
/* v4.18: ATS Bot's own Clear history (this account only). Tap twice to confirm. Today's P/L and the daily lock stay (server side). */
let abClearArm = 0;
$('abClear').onclick = async () => { const el = $('abClear');
  if (Date.now() > abClearArm) { abClearArm = Date.now() + 3500; el.classList.add('arm'); el.querySelector('span').textContent = 'Tap again to clear'; setTimeout(() => { if (Date.now() >= abClearArm) { el.classList.remove('arm'); el.querySelector('span').textContent = 'Clear history'; } }, 3600); return; }
  abClearArm = 0; el.classList.remove('arm'); el.querySelector('span').textContent = 'Clear history';
  try { const d = await R.act('POST', '/api/atsbot/clear-history'); lastAbRec = ''; toast({ level: 'win', title: 'History cleared', text: `${d.removed} Higher/Lower trade${d.removed === 1 ? '' : 's'} removed` }); } catch (e) { errToast(e); } };
$('abBack').onclick = () => go('home');
$('abBody').onclick = e => { if (e.target.closest('#abGo')) abGoClick(); else if (e.target.closest('#abReset')) abResetClick(); };
/* v4.16: demo only (the server refuses on real): clears today's demo lock and restarts the day counter; trades stay in Activity. */
async function abResetClick() { try { const d = await R.act('POST', '/api/atsbot/reset-day'); toast({ level: 'win', title: 'Day reset', text: d.running ? 'Today’s counters reset · the bot stays on' : 'Demo is ready to start again' }); } catch (e) { errToast(e); } }
async function abGoClick() { const st = R.st; if (!st) return; const x = botOf(st, 'atsbot'); if (!x) return;
  if (!x.on && abLock(x)) { info('Higher/Lower is locked for today', abLock(x).text); return; }
  if (!x.on && abForm && abForm.dirty) { toast({ level: 'warn', title: 'Save or discard your parameter changes first' }); abToggle(true); return; }
  await startStop('atsbot'); }
$('abDiscard').onclick = () => { if (!abForm) return; abForm.discard(); $('abSave').hidden = true; $('abWorst').textContent = abWorst(abForm.draft); };
$('abSaveBtn').onclick = async () => { if (!abForm || !R.st) return; const ch = abForm.changes();
  if (Object.values(ch).some(v => v === '' || (typeof v === 'number' && isNaN(v)))) { toast({ level: 'error', title: 'Fill in every field with a number' }); return; }
  const btn = $('abSaveBtn'); btn.disabled = true;
  try { await R.saveBot('atsbot', ch); const x = botOf(R.st, 'atsbot'); abForm.saved(abVals(x.params)); $('abSave').hidden = true; $('abWorst').textContent = abWorst(abVals(x.params)); toast({ level: 'win', title: 'Saved', text: 'Higher/Lower parameters' }); }
  catch (e) { errToast(e); } btn.disabled = false; };
function renderAB() { const st = R.st; if (!st) return; const x = botOf(st, 'atsbot'); if (!x) { go('home'); return; }
  const real = isReal(st), td = x.ab.today || {}, t = +x.params.target || 1, [cc, ct] = abChip(x), lv = Math.round((x.ab.progress || 0) * 100), lk = abLock(x);
  const locked = !x.on && !!lk, dis = R.busy || (x.open && !x.running) || locked, d = x.day || {}, ss = x.ses;
  const btn = x.on ? (x.running ? I.stop + '<span>Stop</span>' : '<span>Stopping…</span>') : locked ? I.lock + '<span>Locked</span>' : I.play + '<span>Start</span>';
  const bar = ss && ss.on ? dayBar(td.pnl, d.stop != null ? d.stop : x.params.day_sl, d.lock != null ? d.lock : t) : abBar(td.pnl, t);
  const ses = ss && ss.on ? `<div class="ses-row"><span>${d.state !== 'trading' || ss.done >= ss.count ? `${Math.min(ss.done, ss.count)}/${ss.count} sessions` : `Session ${ss.current}/${ss.count} · ${money(ss.pnl, true)}`}${ss.until ? ' · next ' + hm(ss.until) : ''}</span>${sesDots(ss, d.state)}</div>` : '';
  const hero = `<section class="card ab-hero${x.on ? ' is-on' : ''}${real ? ' is-real' : ''}">
      <div class="ab-top"><span class="ab-logo">${AB_ICON}</span><div class="ab-id"><b>Higher/Lower</b><small>Auto trading · ${real ? 'Real' : 'Demo'}</small></div><span class="chip ${cc}">${ct}</span></div>
      <div class="ab-row"><div><span class="eyebrow">Today</span><b class="ab-pnl ${cls(td.pnl)}">${money(td.pnl || 0, true)}</b></div><div class="lv-r"><span class="eyebrow">All time</span><b class="${cls(x.stats.pnl)}">${money((x.stats && x.stats.pnl) || 0, true)}</b><small>${(x.stats && x.stats.n) || 0} trades · ${pct(x.stats && x.stats.winrate, 0)}</small></div></div>
      ${bar}${ses}
      <div class="ab-lv"><span>${lv}% of target</span><span>${money(Math.max(0, t - (+td.pnl || 0)))} to go</span></div>
      <div class="ab-stats"><div><span class="eyebrow">Wins</span><b class="up">${td.wins || 0}</b></div><div><span class="eyebrow">Losses</span><b class="${td.losses ? 'dn' : ''}">${td.losses || 0}</b></div><div><span class="eyebrow">Win rate</span><b>${abWr(td)}</b></div><div><span class="eyebrow">Trades</span><b>${td.trades || 0}</b></div></div>
      <div class="ab-act"><div class="ab-st"><p class="ab-msg${locked ? ' locked' : ''}${abAnalysing(x) ? ' analysing' : ''}">${locked ? I.lock : ''}<span>${esc(abStatus(x))}</span></p>${sinceHtml(x.started_at)}${!real && x.ab.can_reset && (lk || td.trades) ? `<button type="button" class="ab-reset" id="abReset"${R.busy ? ' disabled' : ''}>${AB_RESET}<span>Reset day</span></button>` : ''}</div>
        <button type="button" class="ab-go${x.on ? ' on' : ''}${real ? ' real' : ''}" id="abGo"${dis ? ' disabled' : ''} aria-label="${x.on ? 'Stop' : 'Start'} Higher/Lower">${btn}</button></div>
    </section>`;
  if (hero !== lastAbHero) { lastAbHero = hero; $('abBody').innerHTML = hero; }
  const mode = real ? 'real' : 'demo';
  const list = tradeLogRows('atsbot', x.recent || []);
  if (!abLogInit) { abActToggle(true); abLogInit = true; }
  retitleLog('abActBtn', 'abActSub', mode, list);
  if ($('abRecent')) $('abRecent').hidden = true;
  paintTradeLog($('abScroll'), 'atsbot', list, mode);
  $('abClear').hidden = !list.length || x.on; $('abClear').disabled = R.busy;
  abRec = x.ab.recovery || abRec; abMountForm(x); abForm.patch(abVals(x.params)); abForm.setDisabled(x.on); $('abLock').hidden = !x.on; if (!abForm.dirty) $('abWorst').textContent = abWorst(abVals(x.params)); }

/* ---------- stats ---------- */
let statsBot = 'all', histBot = 'all';
function chips(el, cur, onPick) { const opts = [['all', 'All']].concat(BOTS.map(b => [b.id, b.name]), [['builder', 'Builder']]);
  const html = opts.map(([k, n]) => `<button type="button" class="chip-btn${k === cur ? ' on' : ''}" data-k="${k}">${esc(n)}</button>`).join('');
  if (el.innerHTML !== html) { el.innerHTML = html; el.querySelectorAll('button').forEach(b => b.onclick = () => onPick(b.dataset.k)); } }
function meter(v, be) { const w = v == null ? 0 : Math.max(0, Math.min(100, v * 100)); const ok = v != null && be != null && v >= be;
  return `<div class="meter"><i class="${v == null ? '' : ok ? 'ok' : 'bad'}" style="width:${w}%"></i>${be != null ? `<em style="left:${be * 100}%"></em>` : ''}</div>`; }
function sesCard(x) { const ss = x.ses; if (!ss || !ss.on) return ''; const end = e => e === 'tp' ? 'Target' : e === 'sl' ? 'Stop' : 'Day limit';
  return `<section class="card"><div class="card-h"><h3>${esc(x.name)} · sessions today</h3><span class="muted">${Math.min(ss.done, ss.count)}/${ss.count}</span></div>${(ss.log || []).length ? ss.log.map(s => `<div class="row"><div class="l"><b>Session ${s.n}</b><small>${s.trades} trades · ${end(s.end)} · ${hm(s.t)}</small></div><div class="r ${cls(s.pnl)}">${money(s.pnl, true)}</div></div>`).join('') : '<p class="empty">No sessions finished yet</p>'}</section>`; }
function renderStats() { if (window.ATSBrowser && R.browser()) { window.ATSBrowser.stats(); return; } const st = R.st, el = $('statsBody'); chips($('statsChips'), statsBot, k => { statsBot = k; renderStats(); });
  if (!st) { el.innerHTML = '<div class="card"><p class="muted">Connect your server first.</p></div>'; return; }
  const bx = st.builder, bots = allBots(st).concat(bx && ((bx.stats && bx.stats.n) || bx.on) ? [{ id: 'builder', name: 'Builder', stats: bx.stats || {}, day: { trades: (bx.today || {}).trades || 0, pnl: (bx.today || {}).pnl || 0 } }] : []), pick = statsBot === 'all' ? bots : bots.filter(x => x.id === statsBot);
  const agg = pick.reduce((a, x) => { a.n += x.stats.n || 0; a.w += x.stats.wins || 0; a.l += x.stats.losses || 0; a.p += +x.stats.pnl || 0; a.dn += x.day.trades || 0; a.dp += +x.day.pnl || 0; return a; }, { n: 0, w: 0, l: 0, p: 0, dn: 0, dp: 0 });
  const wr = agg.n ? agg.w / agg.n : null;
  const be = statsBot === 'ats' || statsBot === 'all' ? 0.51 : (() => { const r = pick[0] && pick[0].ratio; return r ? 1 / (1 + r) : null; })();
  const html = `<div class="st-grid">
      <div class="st"><span class="eyebrow">Win rate</span><div class="st-num">${pct(wr)}</div>${meter(wr, be)}<small>${agg.n} trades${be ? ' · breakeven ' + pct(be, 0) : ''}</small></div>
      <div class="st"><span class="eyebrow">P/L</span><div class="st-num ${cls(agg.p)}">${money(agg.p, true)}</div><small>all trades</small></div>
      <div class="st"><span class="eyebrow">Today</span><div class="st-num ${cls(agg.dp)}">${money(agg.dp, true)}</div><small>${agg.dn} trades</small></div>
      <div class="st"><span class="eyebrow">Wins / losses</span><div class="st-num">${agg.w}–${agg.l}</div><small>${pick.length === 1 ? esc(pick[0].name) : 'all bots'}</small></div></div>
    <section class="card"><div class="card-h"><h3>By bot</h3></div>${bots.map(x => `<div class="row"><div class="l"><b>${esc(x.name)}</b><small>${x.stats.n || 0} trades · ${x.stats.wins || 0}–${x.stats.losses || 0}</small></div><div class="mtr">${meter(x.stats.winrate, x.id === 'ats' ? 0.51 : x.ratio ? 1 / (1 + x.ratio) : null)}</div><div class="r">${pct(x.stats.winrate, 0)}<small class="${cls(x.stats.pnl)}">${money(x.stats.pnl || 0, true)}</small></div></div>`).join('')}</section>
    ${pick.map(sesCard).join('')}
    ${(() => { const lt = st.real || {}; return statsBot === 'all' || statsBot === 'ats' ? `<section class="card"><div class="card-h"><h3>Real money</h3></div><div class="row"><div class="l"><b>Real P/L</b><small>${lt.lifetime_trades || 0} real trades</small></div><div class="r ${cls(lt.lifetime_pnl)}">${money(lt.lifetime_pnl || 0, true)}</div></div></section>` : ''; })()}`;
  if (el.innerHTML !== html) el.innerHTML = html; }

/* ---------- history ---------- */
function histRows() { const rows = (R.hist && R.hist.rows) || [], md = isReal(R.st) ? 'real' : 'demo'; /* v4.39.3: Demo and Real never mix */ return rows.filter(h => (h.mode === 'real' ? 'real' : 'demo') === md && rowBot(h) !== 'rf1h' && (histBot === 'all' || rowBot(h) === histBot)).slice().reverse(); }
function renderHistory() { if (window.ATSBrowser && R.browser()) { window.ATSBrowser.history(); return; } chips($('histChips'), histBot, k => { histBot = k; R.wantHist = k; $('histList').innerHTML = '<li class="empty">Loading…</li>'; R.refresh(true).catch(() => { }); renderHistory(); });
  if (R.histBot !== histBot) { if (!R.hist || R.histBot !== histBot) { $('histList').innerHTML = '<li class="empty">Loading…</li>'; return; } }
  const rows = histRows();
  const html = rows.length ? rows.slice(0, 300).map(h => tradeRow({ t: h.t, bot_id: rowBot(h), step: h.step, type: h.contract_type, barrier: h.barrier, stake: h.stake, profit: h.profit, status: h.status, mode: h.mode, capped: h.capped }, histBot === 'all')).join('') : '<li class="empty">No trades here yet</li>';
  if ($('histList').innerHTML !== html) $('histList').innerHTML = html; }
$('exportBtn').onclick = () => { const rows = (window.ATSBrowser && R.browser()) ? window.ATSBrowser.rows().slice().reverse() : histRows().slice().reverse(); const cols = ['t', 'contract_id', 'bot', 'mode', 'symbol', 'contract_type', 'barrier', 'step', 'stake', 'payout', 'entry_spot', 'exit_spot', 'profit', 'status', 'why'];
  const csv = [cols.join(',')].concat(rows.map(r => cols.map(c => { const v = c === 't' ? new Date(r.t * 1000).toISOString() : c === 'bot' ? rowBot(r) : r[c]; return v == null ? '' : /[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : v; }).join(','))).join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = `ats-history-${histBot}.csv`; a.click(); };

/* ---------- settings ---------- */
let gForm = null, setSig = '';

function mt5SettingsHtml(st) {
  const c = (st && st.mt5c) || {}, admin = st.me && st.me.role === 'admin';
  const saved = !!(st.me && st.me.flags && st.me.flags.mt5) || !!c.configured;
  if (admin) return `<section class="card"><div class="card-h"><h3>MT5 connection</h3></div>
      <div class="row"><div class="l"><b>Already on the server</b><small>Your terminal and EA stay on this machine</small></div><button type="button" class="link" id="openMt5">Open</button></div></section>`;
  return `<section class="card" id="mt5ConnCard"><div class="card-h"><h3>MT5 connection</h3></div>
      <p class="muted">Your own MetaTrader 5 login. Saved encrypted on the server and never shown again.</p>
      ${saved ? '<div class="row"><div class="l"><b>Login saved</b><small>Password is stored encrypted and is never shown</small></div></div>' : ''}
      ${c.full ? `<div class="notice bad"><span>${esc(c.error || 'This server is full')}</span></div>` : ''}
      <input type="text" id="mt5Server" class="field" placeholder="Server (for example Deriv-Demo)" autocomplete="off" spellcheck="false">
      <input type="text" id="mt5Login" class="field" placeholder="Login number" inputmode="numeric" autocomplete="off">
      <input type="password" id="mt5Password" class="field" placeholder="${saved ? 'Password saved · paste to replace' : 'Password'}" autocomplete="new-password">
      <button type="button" class="btn primary block" id="mt5SaveConn">Save MT5 login</button>
      <p class="err-txt" id="mt5ConnErr"></p></section>`;
}
function mt5SimSettingsHtml(msim) {
  msim = msim || {};
  const start = +msim.start || 0;
  const custom = start !== 10 && start !== 50;
  return `<section class="card"><div class="card-h"><h3>MT5 sim</h3></div>
      <div class="row"><div class="l"><b>MT5 sim</b></div><label class="switch"><input type="checkbox" id="mt5SimOn"${msim.on ? ' checked' : ''}><span></span></label></div>
      ${msim.on ? `<div class="row"><div class="l"><b>Start</b></div><div class="seg" id="mt5SimAmt">${[10, 50].map(v => `<button type="button" data-mtsim="${v}" class="${start === v ? 'on' : ''}">$${v}</button>`).join('')}<button type="button" data-mtsim="custom" class="${custom ? 'on' : ''}">Custom</button></div></div>
      ${custom ? `<div class="row"><div class="l"><b>Amount</b></div><span class="inp"><i>$</i><input type="text" inputmode="decimal" id="mt5SimIn" value="${esc(msim.start)}"></span></div>` : ''}
      <div class="row"><div class="l"><b>Reset sim</b></div><button type="button" class="link" id="mt5SimReset">Reset</button></div>` : ''}</section>`;
}
function bindMt5SimSettings(q, msim) {
  if (q('mt5SimOn')) q('mt5SimOn').onchange = async () => { try { await R.simMt5Set({ on: q('mt5SimOn').checked, start: q('mt5SimOn').checked ? (msim.start || 10) : msim.start }); toast({ level: 'info', title: q('mt5SimOn').checked ? 'MT5 sim on' : 'MT5 sim off' }); } catch (e) { errToast(e); } setSig = ''; renderSettings(); };
  if (q('mt5SimAmt')) q('mt5SimAmt').querySelectorAll('button').forEach(b => b.onclick = async () => {
    if (b.dataset.mtsim === 'custom') { try { await R.simMt5Set({ on: true, start: (+msim.start === 10 || +msim.start === 50 || !+msim.start) ? 25 : +msim.start }); } catch (e) { errToast(e); } setSig = ''; renderSettings(); return; }
    try { await R.simMt5Set({ on: true, start: +b.dataset.mtsim }); } catch (e) { errToast(e); } setSig = ''; renderSettings();
  });
  if (q('mt5SimIn')) q('mt5SimIn').onchange = async () => { const v = +String(q('mt5SimIn').value).replace(',', '.'); if (!(v >= 0.35 && v <= 10000)) { setSig = ''; renderSettings(); return; } try { await R.simMt5Set({ on: true, start: v }); } catch (e) { errToast(e); } setSig = ''; renderSettings(); };
  if (q('mt5SimReset')) q('mt5SimReset').onclick = async () => { if (!(await ask({ title: 'Reset MT5 sim?', text: 'The MT5 sim goes back to the start amount. The ATS sim and the Deriv demo are not changed.', ok: 'Reset' }))) return; try { await R.simMt5Reset(); toast({ level: 'info', title: 'MT5 sim reset' }); } catch (e) { errToast(e); } setSig = ''; renderSettings(); };
}

function renderSettings() { if (window.ATSBrowser && R.browser()) { window.ATSBrowser.settings(); return; } const st = R.st, el = $('setBody');
  if (!st) { if (setSig !== 'none') { setSig = 'none'; if (gForm) { gForm.destroy(); gForm = null; } el.innerHTML = '<div class="card"><p class="muted">Connect your server first.</p></div>'; } return; }
  const real = st.real, rl = isReal(st), pref = themePref(), anyOn = allBots(st).some(x => x.on);
  const sim = st.sim || {}, msim = st.mt5_sim || {}; const sig = [rl, capOn(real), anyOn, pref, !!sim.on, +sim.start || 0, !!msim.on, +msim.start || 0, st.me && st.me.role, st.me && st.me.flags && st.me.flags.demo, st.me && st.me.flags && st.me.flags.real, st.me && st.me.flags && st.me.flags.mt5, st.mt5c && st.mt5c.full, st.mt5c && st.mt5c.configured].join('|');
  if (sig !== setSig) { setSig = sig; if (gForm) { gForm.destroy(); gForm = null; }
    el.innerHTML = `
    <section class="card"><div class="card-h"><h3>Bots</h3></div>${BOTS.map(b => `<button type="button" class="row link-row" data-bot="${b.id}"><div class="l"><b>${esc(b.name)}</b><small data-sub="${b.id}"></small></div>${I.chev}</button>`).join('')}<button type="button" class="row link-row" data-go2="mt5"><div class="l"><b>MT5</b><small>Expert advisor</small></div>${I.chev}</button></section>
    <section class="card"><div class="card-h"><h3>Account</h3></div><div class="row"><div class="l"><b>${rl ? 'Real account' : 'Demo account'}</b><small id="setAcct"></small></div><button type="button" class="link" id="openAcct">Switch</button></div></section>
    ${rl ? '' : `<section class="card"><div class="card-h"><h3>ATS sim</h3></div>
      <div class="row"><div class="l"><b>ATS sim</b></div><label class="switch"><input type="checkbox" id="simOn"${sim.on ? ' checked' : ''}><span></span></label></div>
      ${sim.on ? `<div class="row"><div class="l"><b>Start</b></div><div class="seg" id="simAmt">${[10, 50].map(v => `<button type="button" data-sim="${v}" class="${+sim.start === v ? 'on' : ''}">$${v}</button>`).join('')}<button type="button" data-sim="custom" class="${+sim.start !== 10 && +sim.start !== 50 ? 'on' : ''}">Custom</button></div></div>
      ${+sim.start !== 10 && +sim.start !== 50 ? `<div class="row"><div class="l"><b>Amount</b></div><span class="inp"><i>$</i><input type="text" inputmode="decimal" id="simIn" value="${esc(sim.start)}"></span></div>` : ''}
      <div class="row"><div class="l"><b>Reset sim</b></div><button type="button" class="link" id="simReset">Reset</button></div>` : ''}</section>`}
    <section class="card"><div class="card-h"><h3>Real money</h3></div>
      <div class="row"><div class="l"><b>Lifetime loss cap</b><small id="capTxt"></small></div><label class="switch"><input type="checkbox" id="capOn"${capOn(real) ? ' checked' : ''}><span></span></label></div>
      ${capOn(real) ? `<div class="row"><div class="l"><b>Cap amount</b></div><span class="inp"><i>$</i><input type="text" inputmode="decimal" id="capIn" value="${esc(real.lifetime_cap)}"></span></div>` : ''}</section>
    ${rl || (isFriend() && !(st.me.flags && st.me.flags.demo)) ? '' : `<section class="card"><div class="card-h"><h3>Demo tools</h3></div>
      <div class="row"><div class="l"><b>Reset today</b></div><button type="button" class="link" id="resetTodaySet">Reset</button></div>
      <div class="row"><div class="l"><b>Reset demo balance</b></div><button type="button" class="link" id="resetDemo">Reset</button></div>
      <div class="row"><div class="l"><b>Clear history</b>${anyOn ? '<small>Stop all bots first</small>' : ''}</div><button type="button" class="link dn" id="clearHist"${anyOn ? ' disabled' : ''}>Clear</button></div></section>`}
    <div id="notifSlot"></div>
    <section class="card"><div class="card-h"><h3>Appearance</h3></div><div class="seg" id="themeSeg">${['auto', 'light', 'dark'].map(t => `<button type="button" data-t="${t}" class="${pref === t ? 'on' : ''}">${t === 'auto' ? 'Automatic' : t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</div></section>
    ${st.me && st.me.role === 'admin' ? `<section class="card"><div class="card-h"><h3>Users</h3></div><button type="button" class="row link-row" id="openUsers"><div class="l"><b>Invite friends</b><small>Invite-only accounts, each with their own bots</small></div>${I.chev}</button></section>` : ''}
    <section class="card"><div class="card-h"><h3>Deriv connection</h3></div>
      ${st.me && st.me.role === 'admin' ? `<div class="row"><div class="l"><b>${st.me.flags && st.me.flags.demo ? 'Demo connected' : 'Demo'}</b><small>${st.me.flags && st.me.flags.real ? 'Real token is on the server' : 'Tokens stay on the server'}</small></div></div>` : `<p class="muted">Add your Deriv token. It is saved encrypted and never shown to anyone else.</p>
      <div class="row"><div class="l"><b>Demo token</b><small>${st.me && st.me.flags && st.me.flags.demo ? 'Connected' : 'Add your Deriv demo token'}</small></div></div>
      <input type="password" id="tokDemo" class="field" placeholder="${st.me && st.me.flags && st.me.flags.demo ? 'Token saved · paste to replace' : 'Demo API token'}" autocomplete="off" spellcheck="false">
      <button type="button" class="link" id="tokAdv" style="margin:4px 0 8px">Advanced</button>
      <div id="tokAdvBox" hidden>
        <div class="row"><div class="l"><b>App ID</b><small>Optional override. Leave blank to use the server default.</small></div></div>
        <input type="text" id="tokApp" class="field" placeholder="App ID (optional)" autocomplete="off" spellcheck="false">
      </div>
      <div class="row"><div class="l"><b>Real token</b><small>${st.me && st.me.flags && st.me.flags.real ? 'Connected · you flip Real yourself' : 'Optional. Real stays off until you flip it'}</small></div></div>
      <input type="password" id="tokReal" class="field" placeholder="${st.me && st.me.flags && st.me.flags.real ? 'Token saved · paste to replace' : 'Real API token'}" autocomplete="off" spellcheck="false">
      <button type="button" class="btn primary block" id="tokSave">Save tokens</button>
      <p class="err-txt" id="tokErr"></p>`}
    </section>
    ${mt5SettingsHtml(st)}
    ${rl ? '' : mt5SimSettingsHtml(msim)}
    <section class="card"><div class="card-h"><h3>Server</h3></div><div class="row"><div class="l"><b>Signed in</b><small>${esc((st.me && st.me.name) || R.url().replace('https://', ''))}</small></div><button type="button" class="link dn" id="forgetKey">Sign out</button></div></section>
    <p class="muted small center">ATS app v${APP_VER}</p>`;
    const q = id => el.querySelector('#' + id); if (window.ATSPush) window.ATSPush.mount(q('notifSlot'));
    el.querySelectorAll('[data-bot]').forEach(b => b.onclick = () => go('bot', b.dataset.bot)); const g2 = el.querySelector('[data-go2]'); if (g2) g2.onclick = () => go('mt5');
    el.querySelectorAll('#themeSeg button').forEach(b => b.onclick = () => setTheme(b.dataset.t));
    q('openAcct').onclick = openAccount;
    if (q('resetDemo')) q('resetDemo').onclick = resetDemo; if (q('resetTodaySet')) q('resetTodaySet').onclick = resetToday; if (q('clearHist')) q('clearHist').onclick = clearHistory;
    if (q('simOn')) q('simOn').onchange = async () => { try { await R.simSet({ on: q('simOn').checked, start: q('simOn').checked ? (sim.start || 10) : sim.start }); toast({ level: 'info', title: q('simOn').checked ? 'Sim balance on' : 'Sim balance off' }); } catch (e) { errToast(e); } setSig = ''; renderSettings(); };
    if (q('simAmt')) q('simAmt').querySelectorAll('button').forEach(b => b.onclick = async () => {
      if (b.dataset.sim === 'custom') { try { await R.simSet({ on: true, start: (+sim.start === 10 || +sim.start === 50 || !+sim.start) ? 25 : +sim.start }); } catch (e) { errToast(e); } setSig = ''; renderSettings(); return; }
      try { await R.simSet({ on: true, start: +b.dataset.sim }); } catch (e) { errToast(e); } setSig = ''; renderSettings();
    });
    if (q('simIn')) q('simIn').onchange = async () => { const v = +String(q('simIn').value).replace(',', '.'); if (!(v >= 0.35 && v <= 10000)) { setSig = ''; renderSettings(); return; } try { await R.simSet({ on: true, start: v }); } catch (e) { errToast(e); } setSig = ''; renderSettings(); };
    if (q('simReset')) q('simReset').onclick = async () => { if (!(await ask({ title: 'Reset ATS sim?', text: 'The ATS sim goes back to the start amount. The MT5 sim and the Deriv demo are not changed.', ok: 'Reset' }))) return; try { await R.simReset(); toast({ level: 'info', title: 'ATS sim reset' }); } catch (e) { errToast(e); } setSig = ''; renderSettings(); };
    bindMt5SimSettings(q, msim);
    q('capOn').onchange = async () => { try { await R.realCap(q('capOn').checked ? 10 : 0, false); toast({ level: 'info', title: q('capOn').checked ? 'Lifetime cap on' : 'Lifetime cap off' }); } catch (e) { errToast(e); } setSig = ''; renderSettings(); };
    if (q('capIn')) q('capIn').onchange = async () => { const v = +String(q('capIn').value).replace(',', '.'); if (!(v >= 1)) { setSig = ''; renderSettings(); return; } const up = v > +real.lifetime_cap;
      if (up && !(await ask({ title: 'Raise the lifetime cap?', text: `Allow up to ${money(v)} of total real losses.`, ok: 'Raise' }))) { setSig = ''; renderSettings(); return; }
      R.realCap(v, up).then(() => toast({ level: 'info', title: 'Lifetime cap set', text: money(v) }), errToast); };
    q('forgetKey').onclick = async () => { if (await ask({ title: 'Sign out?', text: 'You will need your password to sign in again on this device.', ok: 'Sign out', danger: true })) { R.forget(); go('home'); } };
    if (q('openUsers')) q('openUsers').onclick = () => go('users');
    if (q('openMt5')) q('openMt5').onclick = () => go('mt5');
    if (q('mt5SaveConn')) q('mt5SaveConn').onclick = async () => {
      const err = q('mt5ConnErr'); if (err) err.textContent = '';
      const server = (q('mt5Server').value || '').trim(), login = (q('mt5Login').value || '').trim(), password = (q('mt5Password').value || '').trim();
      if (!server || !login || !password) { if (err) err.textContent = 'Enter the server, login and password'; return; }
      try {
        const d = await R.saveMt5({ login, server, password });
        q('mt5Server').value = ''; q('mt5Login').value = ''; q('mt5Password').value = '';
        toast({ level: d.full ? 'info' : 'win', title: d.full ? 'Login saved' : 'MT5 login saved', text: d.full ? (d.error || '') : (d.started ? 'Your terminal is starting' : '') });
        setSig = ''; renderSettings();
      } catch (e) { if (err) err.textContent = e.message; }
    };
    if (q('tokAdv') && q('tokAdvBox')) q('tokAdv').onclick = () => { const box = q('tokAdvBox'); box.hidden = !box.hidden; };
    if (q('tokSave')) q('tokSave').onclick = async () => {
      const err = q('tokErr'); err.textContent = '';
      const demo = (q('tokDemo').value || '').trim(), real = (q('tokReal').value || '').trim(), app = (q('tokApp').value || '').trim();
      if (!demo && !real) { err.textContent = 'Paste a Deriv token first'; return; }
      try { await R.saveTokens({ demo_token: demo || undefined, real_token: real || undefined, app_id: app || undefined }); q('tokDemo').value = ''; q('tokReal').value = ''; toast({ level: 'win', title: 'Tokens saved' }); setSig = ''; renderSettings(); }
      catch (e) { err.textContent = friendify(e.message); }
    };
  }
  for (const b of BOTS) { const x = botOf(st, b.id), s = el.querySelector(`[data-sub="${b.id}"]`); if (x && s) { const t = `${x.on ? 'Running' : 'Stopped'} · ${x.contract} · stake ${money(x.params.stake)}`; if (s.textContent !== t) s.textContent = t; } }
  const t1 = `${esc(st.account.prefix || '')} · balance ${money(st.account.balance)}`; if ($('setAcct').textContent !== t1) $('setAcct').textContent = t1;
  $('capTxt').textContent = capOn(real) ? `${money(real.lifetime_lost)} lost · ${money(real.room_left)} left` : 'Off'; }

/* ---------- account sheet ---------- */
function openAccount() { const st = R.st; if (!st) return; const real = st.real, a = st.account, rl = isReal(st);
  const friend = isFriend(), flags = (st.me && st.me.flags) || {};
  const needDemo = friend && !flags.demo;
  const rawErr = a.error && !a.verified ? a.error : '';
  const err = friend ? (needDemo ? 'Add your Deriv demo token to see your balance.' : friendify(rawErr)) : rawErr;
  const realNotice = friend ? '' : (!real.available ? real.reason : '');
  const tokenForm = friend ? `<p class="muted">Add your Deriv token. Saved encrypted and never shown again.</p>
    <input type="password" id="shTokDemo" class="field" placeholder="${flags.demo ? 'Demo token saved · paste to replace' : 'Demo API token'}" autocomplete="off" spellcheck="false">
    <input type="password" id="shTokReal" class="field" placeholder="${flags.real ? 'Real token saved · paste to replace' : 'Real API token (optional)'}" autocomplete="off" spellcheck="false">
    <button type="button" class="btn primary block" id="shTokSave">Save tokens</button>
    <p class="err-txt" id="shTokErr"></p>` : '';
  const demoTools = !rl && !needDemo ? `<button type="button" class="btn block" id="shDay">Reset today</button><button type="button" class="btn ghost block" id="shReset">Reset demo balance</button>` : '';
  sheet(`<span class="eyebrow">${rl ? 'Real account' : 'Demo account'}</span><div class="bal${rl ? ' gold' : ''}">${money(a.balance)}</div><p class="muted">${esc(a.prefix || '')}${a.verified ? ' · verified' : ''}</p>
    <div class="seg acct"><button type="button" data-m="demo" class="${rl ? '' : 'on'}">Demo</button><button type="button" data-m="real" class="${rl ? 'on real' : ''}"${!real.available && !rl ? ' disabled' : ''}>Real</button></div>
    ${realNotice ? `<div class="notice bad">${I.alert}<span>${esc(realNotice)}</span></div>` : ''}${err ? `<div class="notice${friend && needDemo ? '' : ' bad'}">${friend && needDemo ? '' : I.alert}<span>${esc(err)}</span></div>` : ''}
    ${tokenForm}
    <div class="btns">${demoTools}<button type="button" class="btn ghost block" id="shClose">Done</button></div>`, box => {
    box.querySelector('#shClose').onclick = closeSheet;
    const rb = box.querySelector('#shReset'); if (rb) rb.onclick = () => { closeSheet(); resetDemo(); }; const db = box.querySelector('#shDay'); if (db) db.onclick = () => { closeSheet(); resetToday(); };
    box.querySelectorAll('.seg.acct button').forEach(b => b.onclick = () => { if (b.disabled) return; const m = b.dataset.m; if ((m === 'real') === rl) return; if (m === 'real') enableReal(); else { closeSheet(); disableReal(); } });
    const ts = box.querySelector('#shTokSave');
    if (ts) ts.onclick = async () => {
      const errEl = box.querySelector('#shTokErr'); errEl.textContent = '';
      const demo = (box.querySelector('#shTokDemo').value || '').trim(), realT = (box.querySelector('#shTokReal').value || '').trim();
      if (!demo && !realT) { errEl.textContent = 'Paste a Deriv token first'; return; }
      try { await R.saveTokens({ demo_token: demo || undefined, real_token: realT || undefined }); toast({ level: 'win', title: 'Tokens saved' }); closeSheet(); }
      catch (e) { errEl.textContent = friendify(e.message); }
    };
  }); }
$('acctPill').onclick = () => { if (!R.st) { if (!R.hasKey()) go('home'); return; } openAccount(); };
async function enableReal() { const st = R.st, real = st.real;
  if (!real.available) { info('Real mode isn’t available', isFriend() ? (friendify(real.reason) || 'Add your Deriv real token to use Real.') : real.reason); return; }
  if (allBots(st).some(x => x.on)) { info('Stop all bots first', 'Switch modes while nothing is running.'); return; }
  if (!(await ask({ title: 'Switch to Real money?', text: 'Rise and Fall will trade your real balance.', real: true, ok: 'Switch' }))) return;
  try { await R.realOn(); catchUpEvents(R.st); toast({ level: 'warn', title: 'Real money mode on' }); } catch (e) { errToast(e); } }
async function disableReal() { try { await R.realOff(); catchUpEvents(R.st); toast({ level: 'info', title: 'Back on demo' }); } catch (e) { errToast(e); } }
async function resetDemo() { if (!(await ask({ title: 'Reset demo balance?', text: 'Demo balance returns to the default. Real money is not touched.', ok: 'Reset' }))) return;
  try { const d = await R.resetDemo(); catchUpEvents(R.st); toast({ level: 'win', title: 'Demo balance reset', text: d.balance != null ? money(d.balance) : '' }); } catch (e) { errToast(e); } }
async function resetToday() { const st = R.st; if (!st) return; if (isReal(st)) { info('Can’t reset today on real', 'Switch to demo first.'); return; }
  if (!(await ask({ title: 'Reset today?', text: 'Today’s P/L goes back to $0 for every Deriv bot. History is kept.', ok: 'Reset' }))) return;
  try { await R.resetToday(); catchUpEvents(R.st); toast({ level: 'info', title: 'Today reset' }); } catch (e) { errToast(e); } }
async function clearHistory() { const st = R.st; if (!st) return; if (isReal(st)) { info('Can’t clear history on real', 'Switch to demo first.'); return; }
  if (allBots(st).some(x => x.on)) { info('Stop all bots first'); return; }
  if (!(await ask({ title: 'Clear history?', text: 'Demo trades and stats are wiped. This can’t be undone.', ok: 'Clear', danger: true }))) return;
  try { await R.clearHistory(); catchUpEvents(R.st); toast({ level: 'info', title: 'History cleared' }); } catch (e) { errToast(e); } }

/* ---------- sign-in + invite ---------- */
async function afterAuth() { R.authBad = false; $('pairInput').value = ''; const n = $('loginName'); if (n) n.value = ''; toast({ level: 'win', title: 'Signed in' }); await R.refresh(true); R.kick(); }
$('pairBtn').onclick = async () => { const k = ($('pairInput').value || '').trim(), name = (($('loginName') && $('loginName').value) || '').trim(); $('pairErr').textContent = '';
  try { if (/^[A-Za-z0-9]{4}-?[A-Za-z0-9]{4}$/.test(k) && !name) await R.pair(k); else if (!k) throw new Error('Enter your password'); else { try { await R.login(k, name); } catch (e) { if (e.status === 401 && k.length >= 32 && !name) { R.setKey(k); await R.api('GET', '/api/status'); } else throw e; } }
    await afterAuth(); }
  catch (e) { if (e.status === 401) R.forget(); $('pairErr').textContent = e.message; } };
$('pairInput').addEventListener('keydown', e => { if (e.key === 'Enter') $('pairBtn').click(); });
if ($('loginName')) $('loginName').addEventListener('keydown', e => { if (e.key === 'Enter') $('pairInput').focus(); });

(function inviteFlow() {
  const box = $('inviteBox'), login = $('loginBox'); if (!box) return;
  const params = new URLSearchParams(location.search);
  const code = params.get('invite') || '';
  if (!code) return;
  const showErr = m => { $('inviteErr').textContent = m || ''; };
  login.hidden = true; box.hidden = false;
  R.invitePeek(code).then(d => { $('inviteBlurb').textContent = 'Hi, ' + d.name + '. Set a password only you will know.'; }).catch(() => { showErr('This invite is wrong or has expired.'); });
  $('inviteBtn').onclick = async () => {
    showErr(''); const a = ($('invitePw').value || ''), b = ($('invitePw2').value || '');
    if (a.length < 8) return showErr('Use a password of at least 8 characters');
    if (a !== b) return showErr('The two passwords do not match');
    try { await R.signup(code, a); $('invitePw').value = ''; $('invitePw2').value = ''; history.replaceState({}, '', location.pathname + location.hash); login.hidden = false; box.hidden = true; await afterAuth(); }
    catch (e) { showErr(e.message); }
  };
  $('invitePw2').addEventListener('keydown', e => { if (e.key === 'Enter') $('inviteBtn').click(); });
})();

function renderUsers() {
  const el = $('usersList'); if (!el) return;
  const st = R.st;
  if (!st || !st.me || st.me.role !== 'admin') { el.innerHTML = '<div class="row"><div class="l"><b>Admin only</b></div></div>'; return; }
  if (!R.users) { R.adminUsers().then(d => { R.users = d.users; R.defaults = d.defaults; renderUsers(); }).catch(errToast); el.innerHTML = '<p class="muted" style="padding:12px">Loading…</p>'; return; }
  const note = $('defaultsNote');
  if (note) {
    const def = R.defaults;
    if (def && def.exists && def.at) note.textContent = 'Last saved as the default · ' + new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bahrain', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(def.at * 1000));
    else note.textContent = 'New friends start with the built-in defaults until you share yours.';
  }
  const fmtSeen = t => { if (!t) return 'Never'; const s = Math.max(0, Math.floor(Date.now() / 1000) - t); if (s < 60) return 'Just now'; if (s < 3600) return Math.floor(s / 60) + ' min ago'; if (s < 86400) return Math.floor(s / 3600) + 'h ago'; return fmtT(t, true); };
  el.innerHTML = R.users.map(u => `<div class="row"><div class="l"><b>${esc(u.name)}${u.role === 'admin' ? ' · Admin' : ''}${u.disabled ? ' · Disabled' : ''}</b><small>${u.connected ? 'Connected' : 'Not connected'} · Last seen ${fmtSeen(u.last_seen)}</small></div>${u.role === 'admin' ? '' : `<button type="button" class="btn ${u.disabled ? 'ghost' : 'danger'} sm" data-uid="${esc(u.id)}" data-off="${u.disabled ? '0' : '1'}">${u.disabled ? 'Enable' : 'Disable'}</button>`}</div>`).join('') || '<p class="muted" style="padding:12px">No users yet</p>';
  el.querySelectorAll('[data-uid]').forEach(b => b.onclick = async () => {
    try { const d = await R.adminDisable(b.dataset.uid, b.dataset.off === '1'); R.users = d.users; if (d.defaults) R.defaults = d.defaults; renderUsers(); toast({ level: 'info', title: b.dataset.off === '1' ? 'Account disabled' : 'Account enabled' }); }
    catch (e) { errToast(e); }
  });
}
if ($('usersBack')) $('usersBack').onclick = () => go('settings');
if ($('inviteMake')) $('inviteMake').onclick = async () => {
  $('usersErr').textContent = ''; $('inviteOut').hidden = true;
  const name = ($('inviteName').value || '').trim();
  if (!name) { $('usersErr').textContent = 'Enter their name'; return; }
  try {
    const d = await R.adminInvite(name);
    $('inviteOutName').textContent = 'Invite for ' + d.name + ' · they set their own password';
    $('inviteOutUrl').value = d.url; $('inviteOut').hidden = false;
    $('inviteName').value = '';
    R.users = null; renderUsers();
  } catch (e) { $('usersErr').textContent = e.message; }
};
if ($('defaultsPush')) $('defaultsPush').onclick = async () => {
  if (!(await ask({ title: 'Use your settings for everyone?', text: 'Your current bot settings become the default for new friends, and are copied to everyone who already has an account. They can still change their own afterwards. Account type and tokens are not changed.', ok: 'Use my settings' }))) return;
  try {
    const d = await R.act('POST', '/api/admin/user-defaults', { push: true });
    R.defaults = { exists: true, at: d.summary && d.summary.at, summary: d.summary };
    const rows = d.pushed || [];
    const n = rows.filter(x => x.ok).length;
    const fail = rows.find(x => !x.ok);
    toast({ level: fail ? 'warn' : 'win', title: fail ? 'Saved, but one update failed' : 'Settings shared', text: rows.length ? `Default saved · updated ${n} friend${n === 1 ? '' : 's'}` : 'Saved as the default for new friends' });
    R.users = null; renderUsers();
  } catch (e) { errToast(e); }
};
if ($('inviteCopy')) $('inviteCopy').onclick = async () => {
  const url = $('inviteOutUrl').value;
  try { await navigator.clipboard.writeText(url); toast({ level: 'win', title: 'Link copied' }); } catch (e) { $('inviteOutUrl').select(); toast({ level: 'info', title: 'Copy the link from the box' }); }
};


/* ---------- render loop ---------- */
function render() { if (view === 'users') renderUsers(); renderHeader();
  if (view === 'mt5') { if (window.ATSMT5) window.ATSMT5.render(); } else if (view === 'home') renderHome(); else if (view === 'bot') renderBot(); else if (view === 'ab') renderAB(); else if (view === 'd1' && window.ATSDaily1) window.ATSDaily1.render(); else if (view === 'stats') renderStats(); else if (view === 'history') renderHistory(); else if (view === 'settings') renderSettings(); else if (view === 'builder' && window.ATSBuilder) window.ATSBuilder.render(); }
R.on(() => { pumpEvents(R.st); render(); });
window.ATSApp = { go, toast, render, setTheme, openAccount, ask, info, money, esc, I, Form: FormCtl, ver: APP_VER, loadBotLog, renderHome: () => { if (view === 'home') renderHome(); } };
function goTo(g) { const [v, a] = String(g || 'home').split(':'); if (['home', 'bot', 'ab', 'd1', 'mt5', 'builder', 'stats', 'history', 'settings', 'users'].includes(v)) go(v, a); else go('home'); }
{ let g0 = null; try { g0 = new URLSearchParams(location.search).get('go'); if (g0) history.replaceState(null, '', location.pathname); } catch (e) { } goTo(g0 || 'home'); }
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.type === 'go') goTo(e.data.go); });
R.kick();
})();
