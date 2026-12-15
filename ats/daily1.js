/* Daily $1 (v4.37.0): its own bot, one Multiplier trade a day on V25 (1s). Fixed rules, no settings. Demo (default) or Real.
 * Server: POST /api/daily1/start {mode, confirm} | stop. Live view comes with /api/status (st.daily1). */
(function () {
'use strict';
const A = () => window.ATSApp, R = () => window.ATSRemote, $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (x, s) => A() ? A().money(x, s) : ((s && +x < 0 ? '−' : '') + '$' + Math.abs(+x || 0).toFixed(2));
const toast = o => A() && A().toast(o);
const hm = t => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bahrain', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(t * 1000));
const md = t => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bahrain', day: 'numeric', month: 'short' }).format(new Date(t * 1000));
const dayKey = t => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bahrain', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t * 1000));
const px = x => x == null || !isFinite(x) ? '—' : (+x).toFixed(2);
const dur = s => { s = Math.max(0, s | 0); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`; };
const afterMins = mins => { mins = Math.max(0, Math.round(+mins || 0)); if (mins < 1) return 'under a minute'; if (mins < 60) return mins + 'm'; const h = Math.floor(mins / 60), m = mins % 60; return m ? h + 'h ' + m + 'm' : h + 'h'; };
const pad = n => (n < 10 ? '0' : '') + n;
const MN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function thisYM() {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bahrain', year: 'numeric', month: '2-digit' }).formatToParts(new Date());
  return { y: +p.find(x => x.type === 'year').value, m: +p.find(x => x.type === 'month').value - 1 };
}
function calMoney(n) {
  n = +n || 0;
  const a = Math.abs(n);
  let s = a >= 100 ? a.toFixed(0) : a >= 10 ? a.toFixed(1) : a.toFixed(2);
  s = s.replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
  return (n < 0 ? '−' : '') + '$' + s;
}
let mode = null, busy = false, sig = '', logOpen = true, detailsOpen = false;
const REG = { trending: 'Trending', reversing: 'Reversing', consolidating: 'Consolidating' };
const ENT = { 'break-retest': 'Break & retest', pullback: 'Pullback', 'range-bounce': 'Range bounce', 'rejection-reversal': 'Rejection reversal', rejection: 'Rejection', 'nearest-zone': 'Nearest zone', forced: 'Day fallback' };
const IC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 9.5h17M8 3v4M16 3v4M9 15l2 2 4-4"/></svg>';
function css() { if ($('d1Css')) return; const s = document.createElement('style'); s.id = 'd1Css'; s.textContent = `
#v-d1 .d1-wrap{padding:0 16px 24px;max-width:560px;margin:0 auto}
.d1-card{padding:14px 14px 12px}.d1-card.real{box-shadow:inset 0 0 0 1px var(--gold)}
.d1-h{display:flex;align-items:center;gap:9px;margin-bottom:10px}.d1-ic{width:32px;height:32px;border-radius:10px;display:grid;place-items:center;background:var(--acc-bg);color:var(--acc);flex:none}.d1-ic svg{width:17px;height:17px}
.d1-h>div{min-width:0;flex:1}.d1-h b{font-size:15px;font-weight:650;display:block;line-height:1.15}.d1-h small{display:block;font-size:11.5px;color:var(--tx3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.d1-bar{display:flex;align-items:center;gap:8px;margin-bottom:10px}.d1-bar .seg{padding:2px;flex:none}.d1-bar .seg button{height:28px;padding:0 14px;font-size:12px}.d1-bar .seg button.on.real{color:var(--gold)}
.d1-run{margin-left:auto;height:32px;padding:0 16px;border-radius:10px;font-size:13px}.d1-run.real{background:linear-gradient(180deg,var(--gold),var(--gold2));border-color:var(--gold2);color:#17130a}
.d1-st{display:flex;align-items:flex-start;gap:7px;font-size:12.5px;color:var(--tx2);margin:2px 0 10px;min-width:0}.d1-st i{width:7px;height:7px;border-radius:50%;background:var(--tx3);flex:none;margin-top:6px}.d1-st span{min-width:0;line-height:1.4}
.d1-st.waiting i,.d1-st.trade i{background:var(--up);animation:d1p 1.6s ease-in-out infinite}.d1-st.analyzing i{background:var(--acc);animation:d1p 1.6s ease-in-out infinite}.d1-st.locked i{background:var(--gold)}.d1-st.halted i{background:var(--dn)}
@keyframes d1p{50%{opacity:.35}}
.d1-k{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:1px;background:var(--line);border:1px solid var(--line);border-radius:12px;overflow:hidden}
.d1-k div{background:var(--s2);padding:7px 9px;min-width:0}.d1-k span{display:block;font-size:10.5px;color:var(--tx3);white-space:nowrap}.d1-k b{display:block;font-size:12.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums;letter-spacing:-.02em}.d1-k b small{font-size:11px;color:var(--tx3);font-weight:500;margin-left:3px}
.d1-z{margin-top:8px;font-size:12px;color:var(--tx2);line-height:1.5;font-variant-numeric:tabular-nums}.d1-z b{color:var(--tx);font-weight:600}
.d1-tr{margin-top:10px;border:1px solid var(--line);border-radius:12px;padding:9px 10px;background:var(--s2)}.d1-tr .d1-tt{display:flex;justify-content:space-between;align-items:baseline;font-size:12.5px}.d1-tr .d1-tt b{font-size:13.5px}
.d1-tr .d1-pl{font-size:18px;font-weight:650;font-variant-numeric:tabular-nums}.d1-tr .d1-ts{display:flex;justify-content:space-between;font-size:11.5px;color:var(--tx3);margin-top:4px;font-variant-numeric:tabular-nums}
.d1-pb{position:relative;height:6px;border-radius:99px;background:var(--s3);margin-top:7px;overflow:hidden}.d1-pb i{position:absolute;top:0;bottom:0;border-radius:99px}.d1-pb em{position:absolute;left:50%;top:-2px;bottom:-2px;width:1px;background:var(--tx3)}
.d1-sec{margin-top:10px;border-top:1px solid var(--line)}.d1-sec>button{width:100%;display:flex;justify-content:space-between;align-items:center;height:36px;padding:0;border:0;background:none;color:var(--tx);font:600 13px var(--font);gap:8px}.d1-sec>button small{color:var(--tx3);font-weight:500;font-size:11.5px;margin-left:auto;font-variant-numeric:tabular-nums}
.d1-card.real .d1-acct{color:var(--gold)}
.d1-t{width:100%;border-collapse:collapse;font-size:12px;font-variant-numeric:tabular-nums;margin-bottom:8px}.d1-t th{text-align:left;color:var(--tx3);font-weight:500;padding:3px 0}.d1-t td{padding:4px 0;border-top:1px solid var(--line)}.d1-t td:not(:first-child),.d1-t th:not(:first-child){text-align:right}
.d1-cal{margin:6px 0 8px}.d1-cal-h{display:flex;align-items:center;justify-content:center;gap:6px;margin-bottom:6px}
.d1-cal-h b{font-size:13.5px;font-weight:650;min-width:9.2em;text-align:center;letter-spacing:-.01em}
.d1-cal-h button{width:26px;height:26px;border-radius:8px;border:0;background:var(--s3);color:var(--tx);padding:0;font:650 16px/1 var(--font)}
.d1-cal-h button[disabled]{opacity:.22}.d1-card.real .d1-cal-h button{color:var(--gold)}
.d1-cal-sum{display:flex;justify-content:space-between;align-items:baseline;font-size:12px;margin:0 1px 6px;color:var(--tx2)}
.d1-cal-sum strong{font-weight:650;font-variant-numeric:tabular-nums;font-size:13px}
.d1-cal-wd{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:3px;margin-bottom:3px}
.d1-cal-wd span{text-align:center;font-size:10px;color:var(--tx3);font-weight:500}
.d1-cal-g{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:3px}
.d1-cal-d{position:relative;height:38px;border-radius:8px;background:var(--s3);padding:3px 3px 2px;border:0;color:var(--tx);text-align:left;min-width:0;font:inherit}
.d1-cal-d .n{display:block;font-size:10px;font-weight:600;line-height:1}
.d1-cal-d .p{display:block;font-size:9px;font-weight:650;font-variant-numeric:tabular-nums;margin-top:2px;white-space:nowrap;letter-spacing:-.03em}
.d1-cal-d .c{position:absolute;right:3px;bottom:2px;font-size:8px;font-weight:500;opacity:.75}
.d1-cal-d.out{opacity:.34;pointer-events:none}
.d1-cal-d.up{background:rgba(34,197,94,.18);background:color-mix(in srgb, var(--up) 20%, var(--s2));color:var(--up)}
.d1-cal-d.dn{background:rgba(239,68,68,.18);background:color-mix(in srgb, var(--dn) 20%, var(--s2));color:var(--dn)}
.d1-cal-d.on{box-shadow:inset 0 0 0 1.5px currentColor}
.d1-det{margin:2px 0 6px}.d1-det-tog{border:0;background:none;padding:0;height:26px;font:500 12px var(--font);color:var(--tx3)}
.d1-det.open .d1-det-tog{color:var(--tx2)}.d1-det-body{margin:2px 0 8px}
.d1-tl{list-style:none;margin:0 0 4px;padding:0}
.d1-tl li{display:grid;grid-template-columns:42px minmax(0,1fr);gap:8px;padding:7px 0;border-top:1px solid var(--line);font-size:12.5px;line-height:1.4;align-items:start}
.d1-tl time{color:var(--tx3);font-variant-numeric:tabular-nums;padding-top:1px}
.d1-tl span{color:var(--tx2);min-width:0}.d1-tl span b{color:var(--tx);font-weight:650}
.d1-tl li.up span b{color:var(--up)}.d1-tl li.dn span b{color:var(--dn)}
.d1-tl li.mu span,.d1-tl li.nt span{color:var(--tx3)}
.d1-tl li.d1-day{display:flex;align-items:center;justify-content:space-between;grid-template-columns:none;border-top:0;padding:12px 0 2px;font-size:11px;font-weight:650;color:var(--tx3)}
.d1-day-all{border:0;background:none;padding:0;font:500 11px var(--font);color:var(--acc)}
.d1-empty{font-size:12.5px;color:var(--tx3);margin:8px 0 4px}
.d1-empty button{border:0;background:none;padding:0;font:500 12px var(--font);color:var(--acc)}
.d1-note{font-size:11.5px;color:var(--tx3);margin:8px 0 0;line-height:1.45}
`; document.head.appendChild(s); }
const view = () => (R() && R().st && R().st.daily1) || null;
function statusText(v) {
  const tr = v.trade, lk = v.lock, msg = v.msg || '';
  if (v.state === 'trade') return `In a trade · ${tr && tr.side > 0 ? 'Buy' : 'Sell'} $1` + (v.running ? '' : ' · bot stopped, trade still open');
  if (v.state === 'locked' && lk) return `Done for today — ${lk.result === 'win' ? 'won' : 'lost'} $1. Locked until 07:00`;
  if (v.state === 'analyzing') return 'Mapping zones · trades after 07:00';
  if (v.running) return /^Waiting/.test(msg) ? 'Waiting for a setup at a zone' : (msg || 'Waiting for a setup at a zone');
  if (v.state === 'halted') return msg || 'Stopped';
  return 'Ready — maps zones overnight, trades after 07:00';
}
function fmtZone(x) { return Math.round(+x).toLocaleString('en-US'); }
function zonesText(v) {
  const td = v.today || {}, z = td.zones;
  if (!z) return v.running ? 'Mapping zones…' : 'Zones are mapped overnight from H4, H1, M30 and M15.';
  return `${z.key != null ? z.key + ' zones' : 'Zones'}${z.support != null ? ` · support ${fmtZone(z.support)}` : ''}${z.resistance != null ? ` · resistance ${fmtZone(z.resistance)}` : ''}${td.frozen === false ? ' · draft until 07:00' : ''}`;
}
function entryWhy(label, side, tier) {
  const buy = side > 0;
  const late = label === 'forced' || (tier != null && +tier > 1);
  let at = '';
  if (label === 'range-bounce') at = buy ? 'support bounce' : 'resistance bounce';
  else if (label === 'pullback') at = 'a pullback';
  else if (label === 'break-retest') at = 'a break and retest';
  else if (label === 'rejection-reversal' || label === 'rejection') at = 'a rejection';
  else if (label === 'nearest-zone') at = 'the nearest zone';
  const core = at ? `${buy ? 'Bought' : 'Sold'} $1 at ${at}` : `${buy ? 'Bought' : 'Sold'} $1`;
  return late ? core + ' (late-day fallback)' : core;
}
function tradeCloseText(x) {
  const win = x.result === 'win' || (+x.pnl || 0) > 0;
  const verb = x.side > 0 ? 'Buy' : x.side < 0 ? 'Sell' : 'Trade';
  const after = x.mins ? ` after ${afterMins(x.mins)}` : '';
  return `<b>${win ? 'Won' : 'Lost'} $1</b> — ${verb} ${win ? 'hit target' : 'hit stop'}${after}`;
}
function histTrades() {
  const rows = (R() && R().hist && R().histBot === 'daily1' && R().hist.rows) || [];
  const out = [];
  for (const h of rows) {
    if (h.mode && h.mode !== mode) continue;
    if (h.status && h.status !== 'settled') continue;
    const t1 = h.settled_t || h.t;
    if (!t1) continue;
    const pnl = h.profit != null ? +h.profit : (h.pnl != null ? +h.pnl : 0);
    const mins = h.purchase_time && t1 ? Math.round((t1 - h.purchase_time) / 60) : (h.t && t1 && h.t !== t1 ? Math.round((t1 - h.t) / 60) : 0);
    const side = h.contract_type === 'MULTUP' || h.dir === 'up' ? 1 : h.contract_type === 'MULTDOWN' || h.dir === 'down' ? -1 : (h.side || 0);
    out.push({ t0: h.purchase_time || h.t, t1, pnl, result: h.result || (pnl > 0 ? 'win' : 'loss'), side, mins, mode: h.mode, cid: h.contract_id || h.id, label: h.d1 && h.d1.label, tier: h.d1 && h.d1.tier, reg: h.d1 && h.d1.reg });
  }
  return out;
}
function allClosed(v) {
  const out = [], seen = new Set();
  const mark = x => {
    const id = x.cid != null ? 'c' + x.cid : '';
    const tk = 't' + ((x.t1 || x.t0) | 0);
    if ((id && seen.has(id)) || seen.has(tk)) return;
    if (id) seen.add(id); seen.add(tk); out.push(x);
  };
  for (const x of (v.recent || [])) mark(x);
  for (const x of histTrades()) mark(x);
  return out;
}
function dayMap(v) {
  const map = {};
  for (const x of allClosed(v)) {
    const t = x.t1 || x.t0; if (!t) continue;
    const k = dayKey(t);
    const d = map[k] || (map[k] = { pnl: 0, trades: 0 });
    d.pnl += +x.pnl || 0; d.trades++;
  }
  return map;
}
function monthCells(y, m) {
  const startWd = new Date(y, m, 1).getDay();
  const dim = new Date(y, m + 1, 0).getDate();
  const prevDim = new Date(y, m, 0).getDate();
  const cells = [];
  const keyOf = (yy, mm, d) => yy + '-' + pad(mm + 1) + '-' + pad(d);
  for (let i = 0; i < startWd; i++) {
    const d = prevDim - startWd + 1 + i;
    const mm = m === 0 ? 11 : m - 1, yy = m === 0 ? y - 1 : y;
    cells.push({ out: true, d, key: keyOf(yy, mm, d) });
  }
  for (let d = 1; d <= dim; d++) cells.push({ out: false, d, key: keyOf(y, m, d) });
  while (cells.length % 7) {
    const d = cells.length - (startWd + dim) + 1;
    const mm = m === 11 ? 0 : m + 1, yy = m === 11 ? y + 1 : y;
    cells.push({ out: true, d, key: keyOf(yy, mm, d) });
  }
  return cells;
}
function shiftCal(dir) {
  if (!calYM) calYM = thisYM();
  const next = { y: calYM.y, m: calYM.m + dir };
  if (next.m < 0) { next.m = 11; next.y--; }
  if (next.m > 11) { next.m = 0; next.y++; }
  const now = thisYM();
  if (next.y > now.y || (next.y === now.y && next.m > now.m)) return;
  calYM = next;
  if (calFilter && calFilter.slice(0, 7) !== calYM.y + '-' + pad(calYM.m + 1)) calFilter = null;
}
function calHtml(v) {
  if (!calYM) calYM = thisYM();
  const { y, m } = calYM, now = thisYM(), days = dayMap(v);
  const atEnd = y > now.y || (y === now.y && m >= now.m);
  const prefix = y + '-' + pad(m + 1);
  let trading = 0, total = 0;
  for (const k in days) if (k.slice(0, 7) === prefix) { trading++; total += days[k].pnl; }
  const cells = monthCells(y, m).map(c => {
    const d = days[c.key];
    const cls = ['d1-cal-d'];
    if (c.out) cls.push('out');
    else if (d && d.trades) cls.push(d.pnl >= 0 ? 'up' : 'dn');
    if (!c.out && calFilter === c.key) cls.push('on');
    const pnl = d && d.trades && !c.out ? `<span class="p">${esc(calMoney(d.pnl))}</span>` : '';
    const cnt = d && d.trades && !c.out ? `<span class="c">${d.trades}</span>` : '';
    const attr = c.out ? '' : ` data-d1="calday" data-day="${c.key}"`;
    return `<button type="button" class="${cls.join(' ')}"${attr}><span class="n">${c.d}</span>${pnl}${cnt}</button>`;
  }).join('');
  return `<div class="d1-cal">
    <div class="d1-cal-h"><button type="button" data-d1="calprev" aria-label="Previous month">‹</button><b>${MN[m]} ${y}</b><button type="button" data-d1="calnext" aria-label="Next month"${atEnd ? ' disabled' : ''}>›</button></div>
    <div class="d1-cal-sum"><span>${trading} Trading day${trading === 1 ? '' : 's'}</span><strong class="${total > 0 ? 'up' : total < 0 ? 'dn' : ''}">${esc(money(total, true))}</strong></div>
    <div class="d1-cal-wd">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(w => `<span>${w}</span>`).join('')}</div>
    <div class="d1-cal-g">${cells}</div>
  </div>`;
}
function plainLog(v) {
  const evs = [], seenClose = new Set();
  const rec = allClosed(v).slice().sort((a, b) => (b.t1 || b.t0) - (a.t1 || a.t0));
  for (const x of rec) {
    const t = x.t1 || x.t0; if (!t) continue;
    evs.push({ t, day: dayKey(t), dayLabel: md(t), time: hm(t), kind: (x.result === 'win' || (+x.pnl || 0) > 0) ? 'win' : 'loss', text: tradeCloseText(x) });
    seenClose.add(((t) | 0));
    if (x.t0 && (x.label || x.tier != null)) evs.push({ t: x.t0 - 0.2, day: dayKey(x.t0), dayLabel: md(x.t0), time: hm(x.t0), kind: 'open', text: esc(entryWhy(x.label, x.side, x.tier)) });
  }
  for (const x of (v.log || [])) {
    const m = x.m || '', t = x.t;
    if (/Resumed after a server restart/i.test(m)) continue;
    if (/^(Won|Lost)\s/.test(m)) continue;
    if (/×160 \$1/.test(m) && /entry /.test(m)) continue;
    let text = '', kind = 'mu', mm;
    if ((mm = m.match(/^07:00 · \S[^·]*? day(?:\([^)]*\))? · (\d+) zones/))) { text = `Day started — ${mm[1]} zones mapped`; kind = 'note'; }
    else if (/^Started/.test(m)) { text = /REAL/i.test(m) ? 'Started on Real' : 'Started on Demo'; }
    else if (/^Stopped/.test(m)) { text = 'Stopped'; }
    else continue;
    evs.push({ t, day: dayKey(t), dayLabel: md(t), time: hm(t), kind, text: esc(text) });
  }
  evs.sort((a, b) => b.t - a.t);
  return evs;
}
function detailsHtml(v) {
  const s = v.stats || {};
  const btn = `<button type="button" class="d1-det-tog" data-d1="details">Details</button>`;
  if (!detailsOpen) return `<div class="d1-det">${btn}</div>`;
  return `<div class="d1-det open">${btn}<div class="d1-det-body">${s.trades ? tbl('Regime', s.by_regime, REG) + tbl('Entry', s.by_entry, ENT) + tbl('Window', s.by_tier, { primary: 'Main', fallback: 'Fallback' }) : '<p class="d1-empty">No breakdown yet.</p>'}</div></div>`;
}
function timelineHtml(v) {
  const evs = plainLog(v);
  const filtered = calFilter ? evs.filter(e => e.day === calFilter) : evs;
  if (!filtered.length) {
    const back = calFilter ? ` <button type="button" data-d1="calall">All days</button>` : '';
    return `<p class="d1-empty">${calFilter ? 'No activity on this day.' : 'No activity yet.'}${back}</p>`;
  }
  let last = '', html = '<ul class="d1-tl">';
  for (const e of filtered) {
    if (e.day !== last) {
      html += `<li class="d1-day">${esc(e.dayLabel)}${calFilter ? '<button type="button" class="d1-day-all" data-d1="calall">All days</button>' : ''}</li>`;
      last = e.day;
    }
    html += `<li class="${e.kind === 'win' ? 'up' : e.kind === 'loss' ? 'dn' : e.kind === 'note' ? 'nt' : 'mu'}"><time>${esc(e.time)}</time><span>${e.text}</span></li>`;
  }
  return html + '</ul>';
}
function d1LogBody(v) {
  const BL = window.ATSBotLog, s = v.stats || {};
  const trades = allClosed(v);
  const notes = [];
  for (const x of trades) {
    if (x.t0 && (x.label || x.tier != null)) notes.push({ t: x.t0 - 0.2, kind: 'open', text: esc(entryWhy(x.label, x.side, x.tier)) });
  }
  for (const x of (v.log || [])) {
    const m = x.m || '';
    if (/Resumed after a server restart/i.test(m)) continue;
    if (/^(Won|Lost)\s/.test(m)) continue;
    if (/×160 \$1/.test(m) && /entry /.test(m)) continue;
    let text = '', kind = 'mu', mm;
    if ((mm = m.match(/^07:00 · \S[^·]*? day(?:\([^)]*\))? · (\d+) zones/))) { text = `Day started — ${mm[1]} zones mapped`; kind = 'note'; }
    else if (/^Started/.test(m)) { text = /REAL/i.test(m) ? 'Started on Real' : 'Started on Demo'; }
    else if (/^Stopped/.test(m)) { text = 'Stopped'; }
    else continue;
    notes.push({ t: x.t, kind, text: esc(text) });
  }
  const detailsTables = [];
  if (s.by_regime) detailsTables.push({ title: 'Regime', map: s.by_regime, names: REG });
  if (s.by_entry) detailsTables.push({ title: 'Entry', map: s.by_entry, names: ENT });
  if (s.by_tier) detailsTables.push({ title: 'Window', map: s.by_tier, names: { primary: 'Main', fallback: 'Fallback' } });
  return BL.body('daily1', { mode: mode === 'real' ? 'real' : 'demo', trades, notes, phrase: tradeCloseText, detailsTables });
}
function logBody(v) {
  return calHtml(v) + detailsHtml(v) + timelineHtml(v);
}
function totalLine(v) {
  const s = v.stats || {}, n = s.trades || 0;
  const pnlCls = (s.pnl || 0) > 0 ? 'up' : (s.pnl || 0) < 0 ? 'dn' : '';
  return `<span class="d1-acct">${mode === 'real' ? 'Real' : 'Demo'}</span> · ${n} trade${n === 1 ? '' : 's'} · ${s.wins || 0} won · <span class="${pnlCls}">${money(s.pnl, true)}</span>`;
}
function ensurePage() {
  css(); if (window.ATSBotLog) ATSBotLog.css(); if ($('v-d1')) return $('v-d1');
  const sec = document.createElement('section'); sec.className = 'view'; sec.id = 'v-d1'; sec.hidden = true;
  sec.innerHTML = `<div class="bot-head"><button type="button" class="back" id="d1Back"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg><span>Bots</span></button></div>
    <div class="d1-wrap"><section class="card d1-card" id="d1Card">
      <div class="d1-h"><span class="d1-ic">${IC}</span><div><b>ATS Bot</b><small>$1/day · V25 (1s) ×160</small></div><span class="chip" id="d1Chip">Ready</span></div>
      <div class="d1-bar"><div class="seg" id="d1Mode"><button type="button" data-m="demo">Demo</button><button type="button" data-m="real">Real</button></div><button type="button" class="d1-rv" id="d1Rv" title="Reverse: Up ↔ Down" aria-pressed="false">R</button><button type="button" class="btn primary d1-run" id="d1Run">Run</button></div>
      <p class="d1-st" id="d1St"><i></i><span></span></p>
      <div class="d1-k"><div><span>Today</span><b id="d1K1">—</b></div><div><span>Regime</span><b id="d1K2">—</b></div><div><span>Window</span><b id="d1K3">07:00–24:00</b></div></div>
      <p class="d1-z" id="d1Z"></p>
      <div id="d1Tr"></div>
      <div class="d1-sec"><button type="button" id="d1LogBtn" aria-expanded="true">Log <small id="d1Sum"></small><svg id="d1LogChev" class="bl-chev open" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 10l5 5 5-5"/></svg></button><div id="d1Log"></div></div>
    </section></div>`;
  const host = $('main') || document.body; const ab = $('v-ab'); if (ab && ab.parentNode) ab.parentNode.insertBefore(sec, ab.nextSibling); else host.appendChild(sec);
  $('d1Back').onclick = () => A() && A().go('home');
  $('d1Mode').onclick = e => { const b = e.target.closest('button[data-m]'); if (!b || b.disabled) return; mode = b.dataset.m; sig = ''; calFilter = null; paint(); };
  $('d1Run').onclick = () => runStop(false);
  $('d1Rv').onclick = async () => { const v = view() || {}; if (busy) return; busy = true; try { await R().act('POST', '/api/daily1/settings', { reverse: !v.reverse }); toast({ level: 'info', title: !v.reverse ? 'ATS Bot reversed' : 'Reverse off', text: !v.reverse ? 'Each trade takes the opposite side (Up ↔ Down)' : '' }); } catch (e) { toast({ level: 'error', title: e.message }); } finally { busy = false; paint(); } };
  $('d1LogBtn').onclick = () => { logOpen = !logOpen; if (window.ATSBotLog) ATSBotLog.st('daily1').logOpen = logOpen; $('d1Log').hidden = !logOpen; $('d1LogBtn').setAttribute('aria-expanded', String(logOpen)); const ch = $('d1LogChev'); if (ch) ch.classList.toggle('open', logOpen); sig = ''; if (logOpen) askHist(); paint(); };
  $('d1Log').onclick = e => {
    if (window.ATSBotLog && ATSBotLog.onClick(e, 'daily1')) { const s = ATSBotLog.st('daily1'); detailsOpen = s.detailsOpen; sig = ''; paint(); }
  };
  return sec;
}
function askHist() {
  const r = R(); if (!r) return;
  r.wantHist = 'daily1';
  if (r.histBot !== 'daily1' || Date.now() - (r.histAt || 0) > 15000) r.refresh().catch(() => { });
}
async function runStop(fromCard) { const v = view() || {}; if (busy) return; busy = true;
  try { if (v.running) { await R().act('POST', '/api/daily1/stop'); toast({ level: 'info', title: 'ATS Bot stopped', text: v.trade ? 'The open trade keeps its TP / SL' : '' }); return; }
    const acct = R().st && R().st.mode === 'real' ? 'real' : 'demo';
    const m = fromCard ? acct : ((mode === 'real' ? 'real' : 'demo'));
    if (m !== acct) { toast({ level: 'warn', title: m === 'real' ? 'Switch the account to Real first' : 'The account is on Real · switch it to Demo first' }); return; }
    if (m === 'real' && !(await A().ask({ title: 'Run ATS Bot on REAL money?', text: 'One Up/Down ×160 trade a day on Volatility 25 (1s): $1 stake, take profit $1, stop loss $1. A trade can stay open past 00:00 until TP or SL. After it closes it waits until 07:00.', ok: 'Run on Real', real: true }))) return;
    await R().act('POST', '/api/daily1/start', { mode: m, confirm: m === 'real' }); toast({ level: 'win', title: `ATS Bot running · ${m === 'real' ? 'REAL' : 'Demo'}` }); }
  catch (e) { toast({ level: 'error', title: e.message }); } finally { busy = false; paint(); } }
const tbl = (title, m, names) => { const ks = Object.keys(m || {}); if (!ks.length) return ''; return `<table class="d1-t"><tr><th>${title}</th><th>W–L</th><th>Win %</th><th>P/L</th></tr>${ks.sort((a, b) => m[b].trades - m[a].trades).map(k => { const x = m[k]; return `<tr><td>${esc(names[k] || k)}</td><td>${x.wins}–${x.trades - x.wins}</td><td>${Math.round(x.wins / x.trades * 100)}%</td><td class="${x.pnl > 0 ? 'up' : x.pnl < 0 ? 'dn' : ''}">${money(x.pnl, true)}</td></tr>`; }).join('')}</table>`; };
function paint() {
  ensurePage(); const v = view();
  if (!v) { if ($('d1St')) $('d1St').lastChild.textContent = 'Update the server to use ATS Bot'; if ($('d1Run')) $('d1Run').disabled = true; return; }
  const on = !!v.on; if (!mode || on) mode = on ? (v.mode === 'real' ? 'real' : 'demo') : (mode === 'real' ? 'real' : (v.mode === 'real' ? 'real' : 'demo'));
  const real = mode === 'real'; $('d1Card').classList.toggle('real', real); $('d1Card').classList.toggle('bl-real', real);
  const chip = $('d1Chip'), cs = v.state === 'trade' ? ['live', 'In trade'] : v.state === 'locked' ? ['ok', 'Locked'] : v.running ? ['live', v.state === 'analyzing' ? 'Analyzing' : 'Running'] : v.state === 'halted' ? ['bad', 'Stopped'] : ['', 'Ready'];
  chip.className = 'chip ' + cs[0]; chip.textContent = cs[1];
  document.querySelectorAll('#d1Mode button').forEach(b => { b.classList.toggle('on', b.dataset.m === mode); b.classList.toggle('real', b.dataset.m === 'real'); b.disabled = on; });
  const rv = $('d1Rv'); if (rv) { rv.classList.toggle('on', !!v.reverse); rv.setAttribute('aria-pressed', String(!!v.reverse)); rv.disabled = busy || R().busy || !('reverse' in v); }
  const run = $('d1Run'); run.textContent = v.running ? 'Stop' : 'Run'; run.className = 'btn d1-run ' + (v.running ? 'ghost' : real ? 'real' : 'primary'); run.disabled = busy || R().busy;
  const td = v.today || {}, lk = v.lock, tr = v.trade;
  const st = $('d1St'); st.className = 'd1-st ' + (v.running || tr ? v.state : v.state === 'halted' ? 'halted' : ''); st.lastChild.textContent = statusText(v);
  const k1 = $('d1K1'); k1.innerHTML = td.trades ? `<span class="${td.pnl > 0 ? 'up' : td.pnl < 0 ? 'dn' : ''}">${money(td.pnl, true)}</span><small>${td.wins}–${td.losses}</small>` : '$0.00';
  $('d1K2').innerHTML = td.regime ? `${esc({ consolidating: 'Range', trending: 'Trending', reversing: 'Reversing' }[td.regime] || REG[td.regime] || td.regime)}${td.dir ? `<small>${td.dir > 0 ? '▲' : '▼'}</small>` : ''}` : '—';
  $('d1K3').innerHTML = td.tier >= 3 ? '07:00–24:00<small>fallback</small>' : '07:00–24:00';
  $('d1Z').innerHTML = zonesText(v);
  if (tr) { const p = tr.pnl, w = p == null ? 0 : Math.max(-1, Math.min(1, p)), up = w >= 0;
    $('d1Tr').innerHTML = `<div class="d1-tr"><div class="d1-tt"><span><b>${tr.side > 0 ? 'Buy' : 'Sell'} $1</b> · ${esc(entryWhy(tr.label, tr.side, tr.tier).replace(/^(Bought|Sold) \$1\s*/, '').replace(/^at /, '') || ENT[tr.label] || '')}</span><span class="d1-pl ${p > 0 ? 'up' : p < 0 ? 'dn' : ''}">${p == null ? '—' : money(p, true)}</span></div>
      <div class="d1-pb"><em></em><i style="left:${up ? 50 : 50 + w * 50}%;width:${Math.abs(w) * 50}%;background:var(--${up ? 'up' : 'dn'})"></i></div>
      <div class="d1-ts"><span>Entry ${px(tr.entry)} · ${tr.t0 ? hm(tr.t0) : ''}</span><span>SL ${px(tr.sl)} · TP ${px(tr.tp)}</span></div><div class="d1-ts"><span>${tr.mode === 'real' ? 'Real' : 'Demo'} · open ${dur((R().st.server_time || Date.now() / 1000) - tr.t0)}</span><span>${px(tr.spot)}</span></div></div>`; }
  else $('d1Tr').innerHTML = '';
  const BL = window.ATSBotLog;
  if (BL) { BL.css(); const s = BL.st('daily1'); s.logOpen = logOpen; s.detailsOpen = detailsOpen; }
  $('d1Sum').innerHTML = BL ? BL.totalLine(mode === 'real' ? 'real' : 'demo', v.stats || {}) : totalLine(v);
  const ch = $('d1LogChev'); if (ch) ch.classList.toggle('open', logOpen);
  $('d1LogBtn').setAttribute('aria-expanded', String(logOpen));
  $('d1Log').hidden = !logOpen;
  if (logOpen) {
    askHist();
    const histN = (R().hist && R().histBot === 'daily1' && R().hist.rows && R().hist.rows.length) || 0;
    const k = JSON.stringify([v.recent && v.recent.length, v.recent && v.recent[0] && v.recent[0].t1, v.log && v.log[0] && v.log[0].t, (v.stats || {}).trades, mode, detailsOpen, BL && BL.st('daily1').calYM, BL && BL.st('daily1').calFilter, histN]);
    if (k !== sig) { sig = k; $('d1Log').innerHTML = BL ? d1LogBody(v) : logBody(v); }
  }
}
function cardHtml(x, real) { const v = (x && x.d1) || view() || {}, td = v.today || x.day || {}, on = !!(x && x.on), lk = v.lock, tr = v.trade;
  const cc = v.state === 'trade' ? 'live' : v.state === 'locked' ? 'ok' : on && v.running ? 'live' : v.state === 'halted' ? 'bad' : '';
  const ct = v.state === 'trade' ? 'In trade' : v.state === 'locked' ? 'Locked' : on && v.running ? (v.state === 'analyzing' ? 'Analyzing' : 'Running') : v.state === 'halted' ? 'Stopped' : 'Ready';
  const line = v.state === 'trade' && tr ? `In a trade · ${tr.side > 0 ? 'Buy' : 'Sell'} $1 · ${tr.pnl == null ? '—' : money(tr.pnl, true)}` : v.state === 'locked' && lk ? `Done for today — ${lk.result === 'win' ? 'won' : 'lost'} $1` : on ? (statusText(v)) : 'Ready';
  const wr = td.trades ? Math.round((td.wins || 0) / td.trades * 100) + '%' : '—';
  const I = A() && A().I || {};
  return `<article class="bcard${on ? ' on' : ''}" data-bot="daily1">
    <header class="bc-h"><span class="mono d1-ic" style="width:28px;height:28px;border-radius:8px">${IC}</span><div class="bc-t"><b>ATS Bot</b><small>$1/day · V25 (1s) ×160</small></div><span class="chip ${cc}">${ct}</span></header>
    <div class="bc-m"><div><span class="eyebrow">Today</span><b class="${(td.pnl||0)>0?'up':(td.pnl||0)<0?'dn':''}">${money(td.pnl || 0, true)}</b></div><div><span class="eyebrow">Trades</span><b>${td.trades || 0}</b></div><div><span class="eyebrow">Win rate</span><b>${wr}</b></div></div>
    <div class="bc-s"><span>${esc(line)}</span></div>
    <footer class="bc-f"><button type="button" class="btn ${on ? 'ghost' : real ? 'real' : 'primary'} sm" data-act="go"${R().busy || (x && x.open && !x.running) ? ' disabled' : ''}>${on ? (v.running ? (I.stop || '') + 'Stop' : 'Stopping…') : (I.play || '') + 'Start'}</button><button type="button" class="btn ghost sm" data-act="open">Open${I.chev || ''}</button></footer>
  </article>`; }
function render() { const el = ensurePage(); el.hidden = false; paint(); }
window.ATSDaily1 = { render, paint, cardHtml, startStop: () => runStop(true), ensurePage };
})();
