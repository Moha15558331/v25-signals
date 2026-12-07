/* Shared monthly P/L calendar + plain-words log (v4.37.0). Used by ATS Bot, the other Deriv bots, and MT5. */
(function () {
'use strict';
const A = () => window.ATSApp;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (x, s) => A() && A().money ? A().money(x, s) : ((s && +x < 0 ? '−' : '') + '$' + Math.abs(+x || 0).toFixed(2));
const hm = t => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bahrain', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(t * 1000));
const md = t => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bahrain', day: 'numeric', month: 'short' }).format(new Date(t * 1000));
const dayKey = t => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bahrain', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t * 1000));
const pad = n => (n < 10 ? '0' : '') + n;
const MN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const CHEV = '<svg class="bl-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 10l5 5 5-5"/></svg>';
const SIDES = { CALL: 'Rise', PUT: 'Fall', DIGITEVEN: 'Even', DIGITODD: 'Odd', DIGITOVER: 'Over', DIGITUNDER: 'Under', DIGITMATCH: 'Matches', DIGITDIFF: 'Differs', MULTUP: 'Buy', MULTDOWN: 'Sell' };
function thisYM() {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bahrain', year: 'numeric', month: '2-digit' }).formatToParts(new Date());
  return { y: +p.find(x => x.type === 'year').value, m: +p.find(x => x.type === 'month').value - 1 };
}
function afterMins(mins) {
  mins = Math.max(0, Math.round(+mins || 0));
  if (mins < 1) return 'under a minute';
  if (mins < 60) return mins + 'm';
  const h = Math.floor(mins / 60), m = mins % 60;
  return m ? h + 'h ' + m + 'm' : h + 'h';
}
function calMoney(n) {
  n = +n || 0;
  const a = Math.abs(n);
  let s = a >= 100 ? a.toFixed(0) : a >= 10 ? a.toFixed(1) : a.toFixed(2);
  s = s.replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
  return (n < 0 ? '−' : '') + '$' + s;
}
function css() {
  if (document.getElementById('blCss')) return;
  const s = document.createElement('style'); s.id = 'blCss'; s.textContent = `
.bl-chev{width:16px;height:16px;flex:none;color:var(--tx3);margin-left:4px;transition:transform .15s ease}
.bl-chev.open{transform:rotate(180deg)}.bl-real .bl-acct{color:var(--gold)}
.bl-cal{margin:8px 0 10px}.bl-cal-h{display:flex;align-items:center;justify-content:center;gap:6px;margin-bottom:6px}
.bl-cal-h b{font-size:13.5px;font-weight:650;min-width:9.2em;text-align:center;letter-spacing:-.01em}
.bl-cal-h button{width:26px;height:26px;border-radius:8px;border:0;background:var(--s3);color:var(--tx);padding:0;font:650 16px/1 var(--font)}
.bl-cal-h button[disabled]{opacity:.22}.bl-real .bl-cal-h button{color:var(--gold)}
.bl-cal-sum{display:flex;justify-content:space-between;align-items:baseline;font-size:12px;margin:0 1px 6px;color:var(--tx2)}
.bl-cal-sum strong{font-weight:650;font-variant-numeric:tabular-nums;font-size:13px}
.bl-cal-wd,.bl-cal-g{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:3px}
.bl-cal-wd{margin-bottom:3px}.bl-cal-wd span{text-align:center;font-size:10px;color:var(--tx3);font-weight:500}
.bl-cal-d{position:relative;height:38px;border-radius:8px;background:var(--s3);padding:3px 3px 2px;border:0;color:var(--tx);text-align:left;min-width:0;font:inherit}
.bl-cal-d .n{display:block;font-size:10px;font-weight:600;line-height:1}
.bl-cal-d .p{display:block;font-size:9px;font-weight:650;font-variant-numeric:tabular-nums;margin-top:2px;white-space:nowrap;letter-spacing:-.03em}
.bl-cal-d .c{position:absolute;right:3px;bottom:2px;font-size:8px;font-weight:500;opacity:.75}
.bl-cal-d.out{opacity:.34;pointer-events:none}
.bl-cal-d.up{background:rgba(34,197,94,.18);background:color-mix(in srgb, var(--up) 20%, var(--s2));color:var(--up)}
.bl-cal-d.dn{background:rgba(239,68,68,.18);background:color-mix(in srgb, var(--dn) 20%, var(--s2));color:var(--dn)}
.bl-cal-d.on{box-shadow:inset 0 0 0 1.5px currentColor}
.bl-det{margin:2px 0 6px}.bl-det-tog{border:0;background:none;padding:0;height:26px;font:500 12px var(--font);color:var(--tx3)}
.bl-det.open .bl-det-tog{color:var(--tx2)}.bl-det-body{margin:2px 0 8px}
.bl-t{width:100%;border-collapse:collapse;font-size:12px;font-variant-numeric:tabular-nums;margin-bottom:8px}
.bl-t th{text-align:left;color:var(--tx3);font-weight:500;padding:3px 0}.bl-t td{padding:4px 0;border-top:1px solid var(--line)}
.bl-t td:not(:first-child),.bl-t th:not(:first-child){text-align:right}
.bl-tl{list-style:none;margin:0 0 4px;padding:0}
.bl-tl li{display:grid;grid-template-columns:42px minmax(0,1fr);gap:8px;padding:7px 0;border-top:1px solid var(--line);font-size:12.5px;line-height:1.4;align-items:start}
.bl-tl time{color:var(--tx3);font-variant-numeric:tabular-nums;padding-top:1px}
.bl-tl span{color:var(--tx2);min-width:0}.bl-tl span b{color:var(--tx);font-weight:650}
.bl-tl li.up span b{color:var(--up)}.bl-tl li.dn span b{color:var(--dn)}
.bl-tl li.mu span,.bl-tl li.nt span{color:var(--tx3)}
.bl-tl li.bl-day{display:flex;align-items:center;justify-content:space-between;grid-template-columns:none;border-top:0;padding:12px 0 2px;font-size:11px;font-weight:650;color:var(--tx3)}
.bl-day-all,.bl-empty button{border:0;background:none;padding:0;font:500 12px var(--font);color:var(--acc)}
.bl-day-all{font-size:11px}.bl-empty{font-size:12.5px;color:var(--tx3);margin:8px 0 4px}
.ab-scroll:has(.bl-cal){max-height:none;overflow:visible}
.bl-log-hd{width:100%;display:flex;align-items:center;gap:8px;height:36px;padding:0;border:0;background:none;color:var(--tx);font:600 13px var(--font);text-align:left}
.bl-log-hd small{margin-left:auto;color:var(--tx3);font-weight:500;font-size:11.5px;font-variant-numeric:tabular-nums}
.bl-log-clr{margin:0 0 6px auto;display:block}
`; document.head.appendChild(s);
}
const ST = {};
function st(id) { return ST[id] || (ST[id] = { logOpen: true, detailsOpen: false, calYM: null, calFilter: null }); }
function norm(x) {
  if (!x) return null;
  const t1 = x.t1 || x.settled_t || x.close_t || ((x.status && x.status !== 'open' && x.profit != null) ? x.t : null) || (x.pnl != null && x.t0 ? x.t1 : null);
  const close = t1 || ((x.profit != null || x.pnl != null) && x.status !== 'open' ? (x.t || x.close_t) : null);
  if (!close && x.status === 'open') return null;
  const t0 = x.t0 || x.purchase_time || x.open_t || x.t || close;
  const tClose = close || t0;
  if (!tClose) return null;
  if (x.status === 'open') return null;
  const pnl = x.pnl != null ? +x.pnl : (x.profit != null ? +x.profit : 0);
  const type = x.type || x.contract_type || '';
  let side = x.side;
  if (side == null) {
    if (x.dir === 'up' || type === 'MULTUP' || type === 'CALL' || type === 'DIGITEVEN' || type === 'DIGITOVER' || type === 'DIGITMATCH') side = 1;
    else if (x.dir === 'down' || type) side = -1;
  }
  let mins = x.mins;
  if (mins == null && t0 && tClose && tClose > t0) mins = Math.round((tClose - t0) / 60);
  return { t0: t0 || tClose, t1: tClose, pnl, result: x.result || (pnl > 0 ? 'win' : 'loss'), side, type, barrier: x.barrier, stake: x.stake, lots: x.lots, mins, mode: x.mode || 'demo', label: x.label, tier: x.tier, cid: x.cid || x.contract_id || x.id, why: x.why };
}
function sideWord(x) {
  if (x.lots != null && x.side != null) return (x.side > 0 ? 'Buy' : 'Sell') + ' ' + x.lots + ' lot';
  const t = x.type;
  if (t && SIDES[t]) return SIDES[t] + (x.barrier != null && /DIGIT(OVER|UNDER|MATCH|DIFF)/.test(t) ? ' ' + x.barrier : '');
  if (x.side > 0) return 'Buy';
  if (x.side < 0) return 'Sell';
  return 'Trade';
}
function phraseDefault(x) {
  const win = x.result === 'win' || +x.pnl > 0;
  const after = x.mins != null && x.mins >= 0 ? ` after ${afterMins(x.mins)}` : '';
  return `<b>${win ? 'Won' : 'Lost'} ${esc(money(Math.abs(x.pnl)))}</b> — ${esc(sideWord(x))}${esc(after)}`;
}
function statsOf(rows) {
  const trades = rows.length, wins = rows.filter(r => r.result === 'win' || r.pnl > 0).length;
  const pnl = rows.reduce((a, r) => a + (+r.pnl || 0), 0);
  return { trades, wins, losses: trades - wins, pnl: Math.round(pnl * 100) / 100 };
}
function totalLine(mode, s) {
  const n = s.trades || 0, pnlCls = (s.pnl || 0) > 0 ? 'up' : (s.pnl || 0) < 0 ? 'dn' : '';
  return `<span class="bl-acct">${mode === 'real' ? 'Real' : 'Demo'}</span> · ${n} trade${n === 1 ? '' : 's'} · ${s.wins || 0} won · <span class="${pnlCls}">${money(s.pnl, true)}</span>`;
}
function monthCells(y, m) {
  const startWd = new Date(y, m, 1).getDay(), dim = new Date(y, m + 1, 0).getDate(), prevDim = new Date(y, m, 0).getDate();
  const cells = [], keyOf = (yy, mm, d) => yy + '-' + pad(mm + 1) + '-' + pad(d);
  for (let i = 0; i < startWd; i++) { const d = prevDim - startWd + 1 + i, mm = m === 0 ? 11 : m - 1, yy = m === 0 ? y - 1 : y; cells.push({ out: true, d, key: keyOf(yy, mm, d) }); }
  for (let d = 1; d <= dim; d++) cells.push({ out: false, d, key: keyOf(y, m, d) });
  while (cells.length % 7) { const d = cells.length - (startWd + dim) + 1, mm = m === 11 ? 0 : m + 1, yy = m === 11 ? y + 1 : y; cells.push({ out: true, d, key: keyOf(yy, mm, d) }); }
  return cells;
}
function dayMap(rows) {
  const map = {};
  for (const x of rows) {
    const k = dayKey(x.t1); const d = map[k] || (map[k] = { pnl: 0, trades: 0 });
    d.pnl += +x.pnl || 0; d.trades++;
  }
  return map;
}
function calHtml(id, rows) {
  const s = st(id); if (!s.calYM) s.calYM = thisYM();
  const { y, m } = s.calYM, now = thisYM(), days = dayMap(rows);
  const atEnd = y > now.y || (y === now.y && m >= now.m);
  const prefix = y + '-' + pad(m + 1);
  let trading = 0, total = 0;
  for (const k in days) if (k.slice(0, 7) === prefix) { trading++; total += days[k].pnl; }
  const cells = monthCells(y, m).map(c => {
    const d = days[c.key];
    const cls = ['bl-cal-d'];
    if (c.out) cls.push('out');
    else if (d && d.trades) cls.push(d.pnl >= 0 ? 'up' : 'dn');
    if (!c.out && s.calFilter === c.key) cls.push('on');
    const pnl = d && d.trades && !c.out ? `<span class="p">${esc(calMoney(d.pnl))}</span>` : '';
    const cnt = d && d.trades && !c.out ? `<span class="c">${d.trades}</span>` : '';
    const attr = c.out ? '' : ` data-bl="calday" data-day="${c.key}"`;
    return `<button type="button" class="${cls.join(' ')}"${attr}><span class="n">${c.d}</span>${pnl}${cnt}</button>`;
  }).join('');
  return `<div class="bl-cal">
    <div class="bl-cal-h"><button type="button" data-bl="calprev" aria-label="Previous month">‹</button><b>${MN[m]} ${y}</b><button type="button" data-bl="calnext" aria-label="Next month"${atEnd ? ' disabled' : ''}>›</button></div>
    <div class="bl-cal-sum"><span>${trading} Trading day${trading === 1 ? '' : 's'}</span><strong class="${total > 0 ? 'up' : total < 0 ? 'dn' : ''}">${esc(money(total, true))}</strong></div>
    <div class="bl-cal-wd">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(w => `<span>${w}</span>`).join('')}</div>
    <div class="bl-cal-g">${cells}</div>
  </div>`;
}
function tbl(title, m, names) {
  const ks = Object.keys(m || {}); if (!ks.length) return '';
  return `<table class="bl-t"><tr><th>${esc(title)}</th><th>W–L</th><th>Win %</th><th>P/L</th></tr>${ks.sort((a, b) => m[b].trades - m[a].trades).map(k => { const x = m[k]; return `<tr><td>${esc((names && names[k]) || k)}</td><td>${x.wins}–${x.trades - x.wins}</td><td>${Math.round(x.wins / x.trades * 100)}%</td><td class="${x.pnl > 0 ? 'up' : x.pnl < 0 ? 'dn' : ''}">${money(x.pnl, true)}</td></tr>`; }).join('')}</table>`;
}
function detailsHtml(id, opts) {
  const s = st(id);
  const btn = `<button type="button" class="bl-det-tog" data-bl="details">Details</button>`;
  if (!s.detailsOpen) return `<div class="bl-det">${btn}</div>`;
  const inner = opts.detailsHtml || (opts.detailsTables || []).map(t => tbl(t.title, t.map, t.names)).join('') || '<p class="bl-empty">No breakdown yet.</p>';
  return `<div class="bl-det open">${btn}<div class="bl-det-body">${inner}</div></div>`;
}
function timelineHtml(id, evs) {
  const s = st(id);
  const filtered = s.calFilter ? evs.filter(e => e.day === s.calFilter) : evs;
  if (!filtered.length) {
    const back = s.calFilter ? ` <button type="button" data-bl="calall">All days</button>` : '';
    return `<p class="bl-empty">${s.calFilter ? 'No activity on this day.' : 'No activity yet.'}${back}</p>`;
  }
  let last = '', html = '<ul class="bl-tl">';
  for (const e of filtered) {
    if (e.day !== last) {
      html += `<li class="bl-day">${esc(e.dayLabel)}${s.calFilter ? '<button type="button" class="bl-day-all" data-bl="calall">All days</button>' : ''}</li>`;
      last = e.day;
    }
    const k = e.kind === 'win' ? 'up' : e.kind === 'loss' ? 'dn' : e.kind === 'note' ? 'nt' : 'mu';
    html += `<li class="${k}"><time>${esc(e.time)}</time><span>${e.text}</span></li>`;
  }
  return html + '</ul>';
}
function eventsFrom(rows, notes, phrase) {
  const evs = [];
  const fn = phrase || phraseDefault;
  const sorted = rows.slice().sort((a, b) => (b.t1 || b.t0) - (a.t1 || a.t0));
  for (const x of sorted) {
    const t = x.t1 || x.t0;
    evs.push({ t, day: dayKey(t), dayLabel: md(t), time: hm(t), kind: (x.result === 'win' || +x.pnl > 0) ? 'win' : 'loss', text: fn(x) });
  }
  for (const n of (notes || [])) {
    evs.push({ t: n.t, day: dayKey(n.t), dayLabel: md(n.t), time: hm(n.t), kind: n.kind || 'note', text: n.text });
  }
  evs.sort((a, b) => b.t - a.t);
  return evs;
}
function byType(rows) {
  const m = {};
  for (const x of rows) {
    const k = sideWord(x);
    const o = m[k] || (m[k] = { trades: 0, wins: 0, pnl: 0 });
    o.trades++; if (x.result === 'win' || x.pnl > 0) o.wins++; o.pnl += +x.pnl || 0;
  }
  for (const k of Object.keys(m)) m[k].pnl = Math.round(m[k].pnl * 100) / 100;
  return m;
}
function body(id, opts) {
  const mode = opts.mode === 'real' ? 'real' : 'demo';
  const rows = (opts.trades || []).map(norm).filter(Boolean).filter(r => (r.mode || 'demo') === mode);
  const notes = opts.notes || [];
  const evs = eventsFrom(rows, notes, opts.phrase);
  const details = opts.detailsHtml || opts.detailsTables ? opts : { detailsTables: rows.length ? [{ title: 'Type', map: byType(rows) }] : [] };
  return calHtml(id, rows) + detailsHtml(id, details) + timelineHtml(id, evs);
}
function shiftCal(id, dir) {
  const s = st(id); if (!s.calYM) s.calYM = thisYM();
  const next = { y: s.calYM.y, m: s.calYM.m + dir };
  if (next.m < 0) { next.m = 11; next.y--; }
  if (next.m > 11) { next.m = 0; next.y++; }
  const now = thisYM();
  if (next.y > now.y || (next.y === now.y && next.m > now.m)) return;
  s.calYM = next;
  if (s.calFilter && s.calFilter.slice(0, 7) !== next.y + '-' + pad(next.m + 1)) s.calFilter = null;
}
function onClick(e, id) {
  const b = e.target.closest('[data-bl]'); if (!b) return false;
  const s = st(id), k = b.dataset.bl;
  if (k === 'details') s.detailsOpen = !s.detailsOpen;
  else if (k === 'calprev') shiftCal(id, -1);
  else if (k === 'calnext') shiftCal(id, 1);
  else if (k === 'calday') s.calFilter = s.calFilter === b.dataset.day ? null : b.dataset.day;
  else if (k === 'calall') s.calFilter = null;
  else if (k === 'toggle') s.logOpen = !s.logOpen;
  else return false;
  return true;
}
function chevron(open) { return CHEV.replace('class="bl-chev"', 'class="bl-chev' + (open ? ' open' : '') + '"'); }
window.ATSBotLog = { css, st, norm, statsOf, totalLine, body, onClick, chevron, phraseDefault, dayKey, afterMins, money, byType };
})();
