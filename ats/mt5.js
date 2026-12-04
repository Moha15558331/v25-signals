/* ATS MT5 tab: dashboard, Demo/Real account switch, loss recovery and live-editable inputs for ATS_V25.
 * Data: GET /api/mt5. Controls: POST /api/mt5/control, /close, /settings, /account, /day/reset, /history/clear.
 * The form is built once (window.ATSForm) and only patched while not focused or edited, so polling never closes the keyboard. */
(() => {
'use strict';
const $ = id => document.getElementById(id);
const A = () => window.ATSApp, R = () => window.ATSRemote;
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const money = (x, sign) => x == null || isNaN(x) ? '—' : (sign && x > 0 ? '+' : x < 0 ? '−' : '') + '$' + Math.abs(+x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const cls = x => x > 0 ? 'up' : x < 0 ? 'dn' : '';
const noZone = s => String(s || '').replace(/midnight Bahrain/gi, '00:00').replace(/\bat midnight\b/gi, 'at 00:00').replace(/\buntil midnight\b/gi, 'until 00:00').replace(/\bBahrain\b/gi, '').replace(/\s+-\s+resets at/gi, ' · resets at').replace(/\s{2,}/g, ' ').replace(/\s+·/g, ' ·').trim();
const tm = ep => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bahrain', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(ep * 1000));
const dur = s => s < 60 ? Math.max(1, Math.round(s)) + 's' : s < 3600 ? Math.round(s / 60) + 'm' : Math.floor(s / 3600) + 'h ' + Math.round(s % 3600 / 60) + 'm';
const UP = '<svg viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6"/></svg>', DN = '<svg viewBox="0 0 24 24"><path d="M12 5v14M6 13l6 6 6-6"/></svg>';
const STATE = { in_trade: ['In a trade', 'live'], watching: ['Watching', 'live'], pause: ['Between sessions', 'warn'], locked: ['Day locked', 'ok'], stopped: ['Day stopped', 'bad'],
  halted: ['Halted', 'bad'], off: ['Stopped', ''], algo_off: ['Algo off', 'bad'], connecting: ['Connecting', 'warn'], refused: ['Refused', 'bad'], starting: ['Starting', 'warn'] };
const f = (k, label, type, unit, hint, show) => ({ k, label, type, unit, hint, show });
const recOn = d => !!d.rec_on, sesOn = d => !!d.sessions_on;
const SCHEMA = [
  { title: 'Trade', fields: [f('lots', 'Lot size', 'n'), f('tp_usd', 'Take profit', 'n', '$'), f('sl_usd', 'Stop loss', 'n', '$'), f('reverse', 'Reverse signals', 'b'), f('max_minutes', 'Max trade time', 'i', 'min'), f('deviation', 'Max slippage', 'i', 'pts')] },
  { title: 'Loss recovery', fields: [f('rec_on', 'Recovery', 'b'), f('rec_factor', 'Factor', 'n', '×', '', recOn), f('rec_steps', 'Max steps', 'i', '', '', recOn), f('rec_max_lot', 'Max lot', 'n', '', '', recOn), f('rec_reset_win', 'Reset on any win', 'b', '', '', recOn)] },
  { title: 'Signal', fields: [f('conf', 'Agreement', 'i', '%'), f('min_score', 'Min score', 'n'), f('check_sec', 'Check every', 'i', 's')] },
  { title: 'Sessions', fields: [f('sessions_on', 'Sessions', 'b'), f('sessions', 'Sessions per day', 'i', '', '', sesOn), f('ses_tp', 'Session target', 'n', '$', '', sesOn), f('ses_sl', 'Session stop', 'n', '$', 'A session stop locks the bot for the rest of the day', sesOn), f('ses_pause', 'Pause between', 'i', 's', '', sesOn)] },
  { title: 'Daily limits', fields: [f('day_tp', 'Daily lock', 'n', '$'), f('day_sl', 'Daily stop', 'n', '$'), f('max_losses', 'Loss-streak halt', 'i'), f('smart_cap', 'Cut SL to room left', 'b')] },
  { title: 'EA', fields: [f('magic', 'Magic number', 'i'), f('tz_offset', 'Day-reset offset', 'i', 's')] },
];
const M = { d: null, err: null, at: 0, busy: false, tab: false, home: true, t: null, form: null, built: false, last: {} };
async function load() { const r = R(); if (!r || !r.hasKey()) { M.err = 'Connect your server on Home first'; return; }
  try { M.d = await r.api('GET', '/api/mt5'); M.err = null; M.at = Date.now(); } catch (e) { M.err = e.message; } }
function after() { if (M.tab) render(); else if (A()) A().renderHome(); }
function loop() { clearTimeout(M.t); if (!M.tab && !M.home) return;
  (async () => { if (!document.hidden) { await load(); after(); } const pos = M.d && M.d.ea && M.d.ea.position; M.t = setTimeout(loop, M.tab ? (pos ? 2000 : 4000) : 8000); })(); }
function show(tab, home) { const was = M.tab || M.home; M.tab = !!tab; M.home = !!home; if (M.tab) render(); if (M.tab || M.home) { if (!was || M.tab) loop(); } else clearTimeout(M.t); }
async function act(path, body, okMsg) { const r = R(); M.busy = true; after();
  try { M.d = await r.api('POST', path, body); if (okMsg) A().toast({ level: 'win', title: okMsg }); } catch (e) { A().toast({ level: 'error', title: e.message }); }
  M.busy = false; await load(); after(); }
async function toggle() { const running = M.d && M.d.control === 'run';
  if (running) { if (await A().ask({ title: 'Stop the MT5 bot?', text: 'It stops opening new trades. An open trade keeps its stop loss and take profit.', ok: 'Stop', danger: true })) await act('/api/mt5/control', { state: 'stop' }, 'MT5 bot stopped'); }
  else { const ac = (M.d && M.d.account) || {}; if (ac.mode === 'real' && !(await A().ask({ title: 'Start MT5 on real money?', text: `Account ${(ac.real || {}).login || ''}.`, real: true, ok: 'Start' }))) return;
    await act('/api/mt5/control', { state: 'run' }, 'MT5 bot started'); } }
const stop = () => act('/api/mt5/control', { state: 'stop' }, null);
async function switchAcct(mode) { const ac = (M.d && M.d.account) || {}; if (ac.switching || (mode === 'real') === (ac.mode === 'real')) return;
  if (M.d && M.d.ea && M.d.ea.position) { A().toast({ level: 'error', title: 'Close or wait for the open trade first' }); return; }
  const r = ac.real || {}, dm = ac.demo || {};
  const ok = mode === 'real' ? await A().ask({ title: 'Switch MT5 to Real?', text: `Real account ${r.login || ''} · ${r.server || ''}. The bot stops; start it when you are ready.`, real: true, ok: 'Switch to Real' })
    : await A().ask({ title: 'Switch MT5 to Demo?', text: `Demo account ${dm.login || ''}. The bot stops; start it when you are ready.`, ok: 'Switch to Demo' });
  if (!ok) return;
  await act('/api/mt5/account', mode === 'real' ? { mode: 'real', confirm: true } : { mode: 'demo' }, mode === 'real' ? 'Switching MT5 to Real' : 'Switching MT5 to Demo'); }
async function closeNow() { if (await A().ask({ title: 'Close the MT5 trade now?', text: 'It closes at the current price, win or lose.', ok: 'Close now', danger: true })) act('/api/mt5/close', {}, 'Close sent'); }
const isDemo = () => { const a = M.d && M.d.ea && M.d.ea.account; return !!(a && a.demo); };
async function resetToday() { if (!isDemo()) { A().toast({ level: 'error', title: 'Reset is only available on demo' }); return; }
  if (await A().ask({ title: 'Reset today?', text: 'Today’s P/L, sessions, recovery step and lock/stop flags start over. History is kept. The Deriv statement is not changed.', ok: 'Reset' })) act('/api/mt5/day/reset', {}, 'Today reset'); }
async function clearHist() { if (!isDemo()) { A().toast({ level: 'error', title: 'Clear history is only available on demo' }); return; }
  const run = M.d && M.d.control === 'run', open = M.d && M.d.ea && M.d.ea.position;
  if (run || open) { A().toast({ level: 'error', title: open ? 'Close or wait for the open trade first' : 'Stop the MT5 bot first' }); return; }
  if (await A().ask({ title: 'Clear history?', text: 'MT5 trades disappear from this app and today’s P/L is reset. The Deriv statement is not changed.', ok: 'Clear', danger: true })) act('/api/mt5/history/clear', {}, 'History cleared'); }
async function save() { const fm = M.form; if (!fm) return;
  if (Object.values(fm.changes()).some(v => v === '' || (typeof v === 'number' && isNaN(v)))) { A().toast({ level: 'error', title: 'Fill in every field' }); return; }
  M.busy = true; $('m5SaveBtn').disabled = true;
  try { M.d = await R().api('POST', '/api/mt5/settings', Object.assign({}, fm.draft)); fm.saved((M.d.ea && M.d.ea.settings) || fm.draft); $('m5Save').hidden = true;
    A().toast({ level: 'win', title: 'MT5 settings saved', text: 'The EA applies them live' });
    const err = M.d && M.d.ea && M.d.ea.last_order && M.d.ea.last_order.error; if (err) A().toast({ level: 'error', title: 'Broker / EA', text: err }); }
  catch (e) { A().toast({ level: 'error', title: e.message }); }
  M.busy = false; $('m5SaveBtn').disabled = false; await load(); render(); }
function chip(d) { const e = d.ea || {}; return !d.running ? (d.service !== 'active' ? ['Terminal down', 'bad'] : !d.fresh ? ['No heartbeat', 'bad'] : STATE[e.state] || [e.state, '']) : d.control !== 'run' && e.state !== 'in_trade' ? ['Stopped', ''] : STATE[e.state] || [e.state || '—', '']; }
function build(box) { box.innerHTML = `<div id="m5Err"></div><div class="mt5-grid"><div class="bot-col"><div id="m5Acc"></div><div id="m5Hero"></div><div id="m5Pos"></div><div id="m5Rec"></div><div id="m5Sig"></div><div id="m5Tr"></div></div>
  <div class="bot-col"><div id="m5Mkt"></div><div id="m5Sim"></div><section class="card form-card"><div class="card-h"><h3>EA settings</h3><span class="muted" id="m5Acct"></span></div><form id="m5Form" autocomplete="off" onsubmit="return false"></form>
  <div class="save-row" id="m5Save" hidden><button type="button" class="btn ghost" id="m5Discard">Discard</button><button type="button" class="btn primary" id="m5SaveBtn">Save</button></div>
  <div class="row-btns"><button type="button" class="btn ghost sm" id="m5Reset">Reset today</button></div></section></div></div>`;
  $('m5Discard').onclick = () => { M.form.discard(); $('m5Save').hidden = true; }; $('m5SaveBtn').onclick = save; $('m5Reset').onclick = resetToday;
  box.addEventListener('click', ev => { const b = ev.target.closest('button'); if (!b) return; if (b.id === 'mt5Toggle') toggle(); else if (b.id === 'mt5Close') closeNow(); else if (b.id === 'mt5ClearHist') clearHist(); else if (b.id === 'mt5ResetTop') resetToday(); else if (b.dataset.acct) switchAcct(b.dataset.acct); });
  M.built = true; M.last = {}; M.mkBuilt = false; }
function put(id, html) { if (M.last[id] !== html) { M.last[id] = html; $(id).innerHTML = html; } }
function render() { const box = $('mt5Body'); if (!box || !M.tab) return;
  if (!M.d) { M.built = false; box.innerHTML = `<div class="card"><p class="muted">${esc(M.err || 'Loading…')}</p></div>`; return; }
  if (!M.d.ea && (M.d.configured === false || M.d.full || !M.d.running)) {
    M.built = false;
    const line = M.d.full ? (M.d.error || 'This server is full') : M.d.configured ? (M.d.error || 'Terminal is not running yet') : 'Save your MT5 server, login and password in Settings first.';
    box.innerHTML = `<section class="card"><div class="card-h"><h3>MT5</h3></div><p class="muted" style="padding:0 16px 16px">${esc(line)}</p>
      <div style="padding:0 16px 16px"><button type="button" class="btn primary block" id="mt5ToSettings">Settings</button></div></section>`;
    const b = $('mt5ToSettings'); if (b && window.ATSApp) b.onclick = () => window.ATSApp.go('settings');
    return;
  }
  if (!M.built || !$('m5Form')) build(box);
  const d = M.d, e = d.ea || {}, a = e.account || {}, s = e.symbol || {}, t = e.today || {}, ss = e.session || {}, p = e.position, g = e.signal || {}, set = e.settings || {}, rec = e.recovery || null;
  const [stTxt, stCls] = chip(d), run = d.control === 'run';
  const stop_ = +set.day_sl || 4, lock = +set.day_tp || 3.5, z = stop_ / (stop_ + lock) * 100, pn = +t.pnl || 0;
  const fw = pn >= 0 ? Math.min(1, pn / lock) * (100 - z) : Math.min(1, -pn / stop_) * z, fl = pn >= 0 ? z : z - fw;
  const lo = e.last_order || {};
  put('m5Err', (lo.error ? `<div class="notice bad" role="alert"><span>${esc(lo.error)}</span></div>` : '') + (M.err ? `<div class="notice bad"><span>${esc(M.err)}</span></div>` : ''));
  const dots = set.sessions_on ? `<div class="sdots">${Array.from({ length: ss.count || 0 }, (_, i) => { const lg = (ss.done || [])[i]; const c = lg ? (lg.pnl > 0 ? 'w' : 'l') : i + 1 === ss.n && t.day_state === 'trading' ? 'c' : ''; return `<i class="${c}"></i>`; }).join('')}<span>${(ss.done || []).length}/${ss.count || 0}</span></div>` : '';
  const st = d.stats || {};
  put('m5Hero', `<section class="card live-card"><div class="lv-top"><div><span class="eyebrow">Today</span><div class="big ${cls(t.pnl)}">${money(t.pnl || 0, true)}</div></div><div class="lv-r"><span class="eyebrow">All time</span><b class="${cls(st.pnl)}">${money(st.pnl || 0, true)}</b><small>${st.n || 0} trades · ${st.n ? Math.round((st.winrate || 0) * 100) + '%' : '—'}</small></div></div>
    <div class="ab-lv"><span class="chip ${stCls}">${esc(stTxt)}</span><span class="muted small">${(a.login || a.server) ? ((a.demo === false) ? 'Real' : 'Demo') : '—'} · ${esc(a.login || a.server || '')}</span></div>
    <div class="dbar"><i class="z" style="left:${z}%"></i><i class="f ${pn >= 0 ? 'p' : 'n'}" style="left:${fl}%;width:${fw}%"></i></div><div class="dbar-l"><span>−$${stop_.toFixed(2)}</span><span>+$${lock.toFixed(2)}</span></div>
    <div class="kvs"><div><span class="eyebrow">Trades</span><b>${t.trades || 0}</b></div><div><span class="eyebrow">Win rate</span><b>${t.trades ? Math.round(t.wins / t.trades * 100) + '%' : '—'}</b></div><div><span class="eyebrow">${set.sessions_on ? `Session ${ss.n || 1}/${ss.count || '—'}` : 'Loss streak'}</span><b class="${set.sessions_on ? cls(ss.pnl) : ''}">${set.sessions_on ? money(ss.pnl, true) : (t.loss_streak || 0) + '/' + (set.max_losses || '—')}</b></div><div><span class="eyebrow">Equity</span><b>${a.equity != null ? '$' + Math.round(a.equity).toLocaleString('en-US') : '—'}</b></div></div>
    ${dots}<p class="lv-msg">${esc(noZone(e.reason || ''))}</p>
    ${(window.ATSSince || (() => ''))(d.started_at)}
    <button type="button" class="btn ${run ? 'ghost' : 'primary'} block" id="mt5Toggle"${M.busy || e.state === 'refused' ? ' disabled' : ''}>${run ? 'Stop MT5 bot' : 'Start MT5 bot'}</button></section>`);
  const ac = d.account || {}, real = ac.mode === 'real', sw_ = !!ac.switching;
  const slot = (real ? ac.real : ac.demo) || {};
  const accLabel = (slot.login && slot.server) ? (slot.login + ' · ' + slot.server) : (slot.login || slot.server || a.server || '');
  const msim = d.mt5_sim || {};
  const simPill = (msim.on && msim.balance != null) ? `<span class="acct-pill"><span class="badge">SIM</span><span class="acct-bal">${money(msim.balance)}</span></span>` : `<span class="muted">${sw_ ? 'Switching…' : esc(accLabel)}</span>`;
  const accPill = `<div class="acct-pill" style="margin-top:10px;width:max-content;margin-left:0"><span class="badge${real ? ' real' : ''}">${real ? 'REAL' : 'DEMO'}</span><span class="acct-bal">${a.balance != null ? money(a.balance) : '—'}</span></div>`;
  put('m5Acc', `<section class="card acct-card${real ? ' is-real' : ''}"><div class="card-h"><h3>Account</h3>${simPill}</div>
    <div class="seg acct"><button type="button" data-acct="demo" class="${real ? '' : 'on'}"${sw_ || M.busy ? ' disabled' : ''}>Demo</button><button type="button" data-acct="real" class="${real ? 'on real' : ''}"${sw_ || M.busy || !ac.real_available ? ' disabled' : ''}>Real</button></div>
    ${accPill}${sw_ || !(msim.on && msim.balance != null) ? '' : (accLabel ? `<p class="muted small">${esc(accLabel)}</p>` : '')}</section>`);
  put('m5Pos', p ? `<section class="card"><div class="card-h"><h3>Open trade</h3><span class="chip ${p.dir === 'up' ? 'ok' : 'bad'}">${p.dir === 'up' ? 'Buy' : 'Sell'} ${esc(p.lots)} lot</span></div>
      <div class="big ${cls(p.profit)}">${money(p.profit, true)}</div><p class="muted small">${esc(p.comment || '')} · opened ${tm(p.opened)} · ${dur(Date.now() / 1000 - p.opened)}</p>
      <div class="kv"><span>Entry → now</span><b>${(+p.open).toFixed(2)} → ${(+p.price).toFixed(2)}</b></div><div class="kv"><span>Take profit / stop loss</span><b><span class="up">${money(p.tp_usd, true)}</span> / <span class="dn">${money(-p.sl_usd)}</span></b></div>
      <button type="button" class="btn danger block" id="mt5Close"${M.busy ? ' disabled' : ''}>Close now</button></section>` : '');
  put('m5Rec', !rec ? `<section class="card"><div class="card-h"><h3>Loss recovery</h3></div><p class="muted">—</p></section>` :
    `<section class="card rec-card${rec.on ? ' on' : ''}"><div class="card-h"><h3>Loss recovery</h3><span class="chip ${rec.on ? (rec.step ? 'warn' : 'live') : ''}">${rec.on ? (rec.step ? `Step ${rec.step}/${rec.steps}` : 'Armed') : 'Off'}</span></div>
      <div class="steps">${Array.from({ length: (rec.steps || 0) + 1 }, (_, i) => `<i class="${i < rec.step ? 'done' : i === rec.step ? 'cur' : ''}"><b>${i ? '×' + (Math.pow(rec.factor, i)).toFixed(i > 2 ? 1 : 2).replace(/\.?0+$/, '') : 'Base'}</b></i>`).join('')}</div>
      <div class="kvs"><div><span class="eyebrow">Next lot</span><b>${esc(rec.next_lots != null ? rec.next_lots : set.lots)}</b></div><div><span class="eyebrow">Chain P/L</span><b class="${cls(rec.chain_pnl)}">${money(rec.chain_pnl || 0, true)}</b></div><div><span class="eyebrow">Next TP / SL</span><b>${rec.next_tp_usd != null ? `${money(rec.next_tp_usd)} / ${money(rec.next_sl_usd)}` : '—'}</b></div><div><span class="eyebrow">Chains lost</span><b>${rec.busts || 0}</b></div></div>
</section>`);
  put('m5Sig', `<section class="card"><div class="card-h"><h3>Signal</h3><span class="muted">${g.t ? 'checked ' + tm(g.t) : ''}</span></div>${g.error != null ? `<p class="muted">${esc(g.error || 'Waiting for the first check')}</p>` :
    `<div class="sig"><span class="sig-dir ${g.lean === 'up' ? 'up' : g.lean === 'down' ? 'dn' : ''}">${g.lean === 'up' ? UP + 'Up' : g.lean === 'down' ? DN + 'Down' : 'Flat'}</span><b>${g.agree != null ? g.agree + '%' : '—'}</b><small>needs ${g.need}% · ${g.up} up / ${g.down} down${set.reverse ? ' · entries reversed' : ''}</small></div>
    <div class="tfs">${['m1', 'm5', 'm15', 'h1'].map(k => `<span class="${cls(g.tf && g.tf[k])}">${k.toUpperCase()}<b>${g.tf && g.tf[k] != null ? (g.tf[k] > 0 ? '+' : '') + (+g.tf[k]).toFixed(2) : '—'}</b></span>`).join('')}<span class="${cls(g.core)}">Core<b>${g.core != null ? (g.core > 0 ? '+' : '') + (+g.core).toFixed(2) : '—'}</b></span></div>`}</section>`);
  const tr = (e.trades || []).slice(0, 12).map(x => `<li><span class="t-ico ${x.dir === 'up' ? 'u' : 'd'}">${x.dir === 'up' ? UP : DN}</span><div class="t-main"><b>${x.dir === 'up' ? 'Buy' : 'Sell'} ${esc(x.lots)}${/\br[1-9]/.test(x.comment || '') ? `<span class="tag">${esc((x.comment.match(/\br([1-9]\d*)/) || [])[0])}</span>` : ''}</b><small>${tm(x.open_t)} · ${dur(x.close_t - x.open_t)}</small></div><div class="amt ${cls(x.profit)}">${money(x.profit, true)}</div></li>`).join('');
  put('m5Tr', `<section class="card"><div class="card-h"><h3>Recent trades</h3>${a.demo ? '<button type="button" class="link" id="mt5ClearHist">Clear</button>' : ''}</div><ul class="trades">${tr || '<li class="empty">No trades yet</li>'}</ul></section>`);
  if (!M.form) M.form = new window.ATSForm($('m5Form'), SCHEMA, set, { prefix: 'm5', onChange: fm => { $('m5Save').hidden = !fm.dirty; } });
  else M.form.patch(set);
  const symRow = document.querySelector('#m5Form [data-row="symbol"]'); if (symRow) symRow.remove();
  M.form.setDisabled(M.busy && false);
  const acct = `${esc(a.server || '')} · ${d.age_s != null ? 'heartbeat ' + d.age_s + 's' : ''}`; if ($('m5Acct').textContent !== acct) $('m5Acct').textContent = acct;
  $('m5Reset').hidden = !a.demo;
  renderMt5Sim(d); renderMkt(d); }
/* v4.29: Market & lot card. Market list from GET /api/mt5/symbols (EA 1.4+), $ stop loss / take profit and Auto lot (lot_mode).
 * Preview: the EA's own per-market calc (ea.auto.markets) when it matches the draft, otherwise the same formula on the symbol specs (≈). */
const symShort = n => String(n || '').replace(/^Volatility /, 'V').replace(/ Index$/, '');
async function loadSyms(force) { if (!force && M.syms && Date.now() - M.symAt < 600000) return; M.symAt = Date.now();
  try { const r = await R().api('GET', '/api/mt5/symbols'); if (r && Array.isArray(r.symbols) && r.symbols.length) { M.syms = r.symbols; M.mkBuilt = false; if (M.tab) render(); } } catch (e) { } }
function mkCss() { if ($('m5MkCss')) return; const st = document.createElement('style'); st.id = 'm5MkCss';
  st.textContent = '.mk{padding:0 16px 14px;display:grid;gap:8px}.mk-r{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:13px}.mk-r>span,.mk-2 span{color:var(--muted,#8a8f98);font-size:12px}'
    + '.mk select,.mk input[type=text]{font:inherit;font-size:13px;padding:5px 8px;border-radius:8px;border:1px solid var(--line,rgba(127,127,127,.25));background:transparent;color:inherit;min-width:0}'
    + '.mk select{max-width:62%}.mk-2{display:grid;grid-template-columns:1fr 1fr;gap:8px}.mk-2 label{display:grid;gap:3px}.mk-2 input{width:100%;box-sizing:border-box}'
    + '.mk-pv{margin:0;font-size:12px;line-height:1.4;color:var(--muted,#8a8f98)}.mk-pv b{color:var(--text,inherit);font-weight:600}.mk-pv.bad{color:var(--dn,#e5484d)}.mk .save-row{margin:0}';
  document.head.appendChild(st); }
function mkCalc(sp, mode, lots, slUsd, tpUsd, spread) { // mirrors AutoCalc in ATS_V25 1.4.1
  const pt = +sp.point || 0.01, pu1 = +sp.tick_size > 0 ? +sp.tick_value / +sp.tick_size : 0, stop = (+sp.stops_level || 0) * pt, spr = +spread || 0;
  if (!(pu1 > 0)) return { err: 'No price data for this market yet' };
  const mS = (stop + spr) * 1.1 + 5 * pt, mT = Math.max(stop - spr, 0) * 1.1 + 5 * pt, mn = +sp.min_lot || 0, st = +sp.lot_step || 0, mx = +sp.max_lot || 1e9;
  if (!(slUsd > 0) || !(tpUsd > 0)) return { err: 'Set a stop loss and take profit above $0' };
  if (mode !== 'auto') { const L = Math.max(mn, +lots || mn), dS = slUsd / (pu1 * L), dT = tpUsd / (pu1 * L);
    return { lots: L, sl: dS / pt, tp: dT / pt, slU: slUsd, tpU: tpUsd, bad: dS < mS || dT < mT ? `Below the broker minimum stop (${Math.round(mS / pt)} pts) at this lot · use Auto lot` : '' }; }
  let L = Math.min(slUsd / (pu1 * mS), mT > 0 ? tpUsd / (pu1 * mT) : 1e18); if (st > 0) L = Math.floor(L / st + 1e-9) * st; L = Math.min(mx, L);
  if (L < mn - 1e-12) { const atMin = Math.max(mS, slUsd / (pu1 * mn)) * pu1 * mn; if (atMin > slUsd * 1.5 + 1e-9) return { err: `Min lot ${mn} needs a $${atMin.toFixed(2)} stop here · raise the stop loss` }; L = mn; }
  const pu = pu1 * L, dS = Math.max(mS, slUsd / pu), dT = Math.max(mT, tpUsd / pu); return { lots: L, sl: dS / pt, tp: dT / pt, slU: dS * pu, tpU: dT * pu };
}
function mkRead() { const n = x => { const v = +String(x || '').replace(',', '.'); return isFinite(v) ? v : NaN; };
  return { symbol: $('m5MkSym').value, lot_mode: $('m5MkAuto').checked ? 'auto' : 'fixed', sl_usd: n($('m5MkSL').value), tp_usd: n($('m5MkTP').value) }; }
function mkPreview() { const d = M.d || {}, e = d.ea || {}, set = e.settings || {}, v = mkRead(), pv = $('m5MkPv'); if (!pv) return;
  const syms = M.syms || [], sp = syms.find(x => x.name === v.symbol) || (e.symbol && e.symbol.name === v.symbol ? e.symbol : null);
  const exact = ((e.auto && e.auto.markets) || []).find(x => x.symbol === v.symbol);
  let r;
  if (exact && v.lot_mode === 'auto' && set.lot_mode === 'auto' && +set.sl_usd === v.sl_usd && +set.tp_usd === v.tp_usd) r = exact.ok ? { lots: exact.lots, sl: exact.sl_points, tp: exact.tp_points, slU: exact.sl_usd, tpU: exact.tp_usd } : { err: exact.skip };
  else if (sp) { r = mkCalc(sp, v.lot_mode, set.lots, v.sl_usd, v.tp_usd, e.symbol && e.symbol.name === v.symbol ? e.symbol.spread_price : 0); r.est = !(e.symbol && e.symbol.name === v.symbol); }
  else r = { err: 'Specs load once the EA lists this market' };
  const html = r.err ? esc(r.err) : `${r.est ? '≈ ' : ''}Lot <b>${+(+r.lots).toFixed(3)}</b> · SL <b>${Math.round(r.sl)}</b> pts ${money(r.slU)} · TP <b>${Math.round(r.tp)}</b> pts ${money(r.tpU)}${r.bad ? ' · ' + esc(r.bad) : ''}`;
  pv.className = 'mk-pv' + (r.err || r.bad ? ' bad' : ''); if (pv.innerHTML !== html) pv.innerHTML = html; }
function renderMkt(d) { const box = $('m5Mkt'); if (!box) return; const e = d.ea || {}, set = e.settings || {};
  if (!('lot_mode' in set)) { if (box.innerHTML) box.innerHTML = ''; return; } // EA older than 1.4.1
  mkCss(); loadSyms();
  if (!M.mkBuilt) { const cur = set.symbol || (e.symbol && e.symbol.name) || '', list = (M.syms || []).map(x => x.name); if (cur && !list.includes(cur)) list.unshift(cur);
    const groups = {}; for (const n of list) { const sp = (M.syms || []).find(x => x.name === n); const g = sp && sp.path ? String(sp.path).split(/[\\/]/)[0] : 'Markets'; (groups[g] = groups[g] || []).push(n); }
    const opts = Object.keys(groups).map(g => `<optgroup label="${esc(g)}">${groups[g].map(n => `<option value="${esc(n)}">${esc(symShort(n))}</option>`).join('')}</optgroup>`).join('');
    box.innerHTML = `<section class="card"><div class="card-h"><h3>Market &amp; lot</h3><span class="muted">EA ${esc(e.version || '')}</span></div><div class="mk">
      <label class="mk-r"><span>Market</span><select id="m5MkSym">${opts}</select></label>
      <label class="mk-r"><span>Auto lot</span><input type="checkbox" id="m5MkAuto"></label>
      <div class="mk-2"><label><span>Stop loss $</span><input type="text" inputmode="decimal" id="m5MkSL"></label><label><span>Take profit $</span><input type="text" inputmode="decimal" id="m5MkTP"></label></div>
      <p class="mk-pv" id="m5MkPv"></p>
      <div class="save-row" id="m5MkSave" hidden><button type="button" class="btn ghost sm" id="m5MkUndo">Discard</button><button type="button" class="btn primary sm" id="m5MkOk">Save</button></div></div></section>`;
    M.mkBuilt = true; M.mkDirty = false;
    const dirty = () => { M.mkDirty = true; $('m5MkSave').hidden = false; mkPreview(); };
    ['m5MkSym', 'm5MkAuto'].forEach(id => $(id).onchange = dirty); ['m5MkSL', 'm5MkTP'].forEach(id => $(id).oninput = dirty);
    $('m5MkUndo').onclick = () => { M.mkDirty = false; $('m5MkSave').hidden = true; mkFill(true); };
    $('m5MkOk').onclick = mkSave; mkFill(true); }
  else mkFill(false);
  mkPreview(); }
function mkFill(force) { if (M.mkDirty && !force) return; const set = (M.d && M.d.ea && M.d.ea.settings) || {}, act = document.activeElement;
  const put_ = (id, v, prop = 'value') => { const el = $(id); if (el && el !== act && el[prop] !== v) el[prop] = v; };
  put_('m5MkSym', String(set.symbol || '')); put_('m5MkAuto', set.lot_mode === 'auto', 'checked'); put_('m5MkSL', String(+set.sl_usd)); put_('m5MkTP', String(+set.tp_usd)); }
async function mkSave() { const v = mkRead(); if (!(v.sl_usd > 0) || !(v.tp_usd > 0) || !v.symbol) { A().toast({ level: 'error', title: 'Set a market, stop loss and take profit' }); return; }
  const cur = (M.d && M.d.ea && M.d.ea.settings) || {}, fm = M.form; $('m5MkOk').disabled = true;
  try { M.d = await R().api('POST', '/api/mt5/settings', Object.assign({}, cur, v)); M.mkDirty = false; $('m5MkSave').hidden = true;
    if (fm && !fm.dirty) fm.saved((M.d.ea && M.d.ea.settings) || Object.assign({}, fm.draft, v));
    A().toast({ level: 'win', title: 'MT5 market saved', text: `${symShort(v.symbol)} · ${v.lot_mode === 'auto' ? 'Auto lot' : 'Fixed lot'}` }); render();
  } catch (e) { A().toast({ level: 'error', title: e.message }); }
  const b = $('m5MkOk'); if (b) b.disabled = false; }
function mt5SimFocused() {
  const box = $('m5Sim'); if (!box) return false;
  const el = document.activeElement;
  return !!(el && box.contains(el) && (el.tagName === 'INPUT' || el.isContentEditable));
}
function renderMt5Sim(d) {
  const box = $('m5Sim'); if (!box) return;
  if (mt5SimFocused()) return;
  const msim = (d && d.mt5_sim) || {};
  const real = !!(d && d.account && d.account.mode === 'real');
  const sig = [real, !!msim.on, +msim.start || 0].join('|');
  if (box.dataset.sig === sig) return;
  box.dataset.sig = sig;
  if (real) { box.innerHTML = ''; return; }
  const start = +msim.start || 0;
  const custom = start !== 10 && start !== 50;
  box.innerHTML = `<section class="card"><div class="card-h"><h3>MT5 sim</h3></div>
    <div class="row"><div class="l"><b>MT5 sim</b></div><label class="switch"><input type="checkbox" id="m5SimOn"${msim.on ? ' checked' : ''}><span></span></label></div>
    ${msim.on ? `<div class="row"><div class="l"><b>Start</b></div><div class="seg" id="m5SimAmt">${[10, 50].map(v => `<button type="button" data-mtsim="${v}" class="${start === v ? 'on' : ''}">$${v}</button>`).join('')}<button type="button" data-mtsim="custom" class="${custom ? 'on' : ''}">Custom</button></div></div>
    ${custom ? `<div class="row"><div class="l"><b>Amount</b></div><span class="inp"><i>$</i><input type="text" inputmode="decimal" id="m5SimIn" value="${esc(msim.start)}"></span></div>` : ''}
    <div class="row"><div class="l"><b>Reset sim</b></div><button type="button" class="link" id="m5SimReset">Reset</button></div>` : ''}</section>`;
  bindMt5Sim(msim);
}
function bindMt5Sim(msim) {
  const r = R(), app = A(), done = () => { const box = $('m5Sim'); if (box) box.dataset.sig = ''; if (M.d && r && r.st && r.st.mt5_sim) M.d.mt5_sim = r.st.mt5_sim; render(); };
  const on = $('m5SimOn');
  if (on) on.onchange = async () => { try { await r.simMt5Set({ on: on.checked, start: on.checked ? (msim.start || 10) : msim.start }); app.toast({ level: 'info', title: on.checked ? 'MT5 sim on' : 'MT5 sim off' }); } catch (e) { app.toast({ level: 'error', title: e.message }); } done(); };
  const amt = $('m5SimAmt');
  if (amt) amt.querySelectorAll('button').forEach(b => b.onclick = async () => {
    try {
      if (b.dataset.mtsim === 'custom') await r.simMt5Set({ on: true, start: (+msim.start === 10 || +msim.start === 50 || !+msim.start) ? 25 : +msim.start });
      else await r.simMt5Set({ on: true, start: +b.dataset.mtsim });
    } catch (e) { app.toast({ level: 'error', title: e.message }); }
    done();
  });
  const inp = $('m5SimIn');
  if (inp) inp.onchange = async () => { const v = +String(inp.value).replace(',', '.'); if (!(v >= 0.35 && v <= 10000)) { done(); return; } try { await r.simMt5Set({ on: true, start: v }); } catch (e) { app.toast({ level: 'error', title: e.message }); } done(); };
  const rst = $('m5SimReset');
  if (rst) rst.onclick = async () => { if (!(await app.ask({ title: 'Reset MT5 sim?', text: 'The MT5 sim goes back to the start amount. The ATS sim and the Deriv demo are not changed.', ok: 'Reset' }))) return; try { await r.simMt5Reset(); app.toast({ level: 'info', title: 'MT5 sim reset' }); } catch (e) { app.toast({ level: 'error', title: e.message }); } done(); };
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && (M.tab || M.home)) loop(); });
async function saveSymbol(name) {
  const raw = String(name || '').trim();
  if (!raw) { A().toast({ level: 'error', title: 'Fill in every field' }); return false; }
  const r = R(); if (!r || !r.hasKey()) { A().toast({ level: 'error', title: 'Connect your server on Home first' }); return false; }
  const fm = M.form;
  const cur = (M.d && M.d.ea && M.d.ea.settings) || (fm && fm.base) || {};
  const body = Object.assign({}, cur, { symbol: raw });
  try {
    M.d = await r.api('POST', '/api/mt5/settings', body);
    if (fm && !fm.dirty) fm.saved(Object.assign({}, fm.draft, (M.d.ea && M.d.ea.settings) || body));
    else if (fm && fm.base) fm.base.symbol = raw;
    A().toast({ level: 'win', title: 'MT5 settings saved', text: 'The EA applies them live' });
    const err = M.d && M.d.ea && M.d.ea.last_order && M.d.ea.last_order.error; if (err) A().toast({ level: 'error', title: 'Broker / EA', text: err });
    return true;
  } catch (e) { A().toast({ level: 'error', title: e.message }); return false; }
}
window.ATSMT5 = { show, render, load, data: () => M.d, chip, toggle, stop, busy: () => M.busy, form: () => M.form, saveSymbol, symShort };
loop();
})();

// MT5 chart (v5.12.7) — opens on this details page; see mt5chart.js
if (!window.__anMt5Chart) { const s = document.createElement('script'); s.src = './mt5chart.js?v=5'; document.body.appendChild(s); }
