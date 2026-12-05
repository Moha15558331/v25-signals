/* Differs Ladder card (v4.31.1): set-and-forget 2-rung ladder shown on the Matches/Differs bot page.
 * Server: GET /api/ladder, POST /api/ladder/settings | start | stop | reset | clear, GET /api/ladder/results. Live view comes with /api/status (st.ladder). */
(function () {
'use strict';
const A = () => window.ATSApp, R = () => window.ATSRemote, $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (x, s) => A() ? A().money(x, s) : '$' + (+x || 0).toFixed(2);
const toast = o => A() && A().toast(o);
const hm = t => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bahrain', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(t * 1000));
const hms = t => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bahrain', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(new Date(t * 1000));
const r2 = x => Math.round((+x + Number.EPSILON) * 100) / 100;
let meta = null, mode = null, setOpen = false, accOpen = false, draft = null, sig = '', busy = false;
const MKS = [['1HZ10V', 'Volatility 10 (1s)'], ['1HZ15V', 'Volatility 15 (1s)'], ['1HZ25V', 'Volatility 25 (1s)'], ['1HZ30V', 'Volatility 30 (1s)'], ['1HZ50V', 'Volatility 50 (1s)'], ['1HZ75V', 'Volatility 75 (1s)'], ['1HZ90V', 'Volatility 90 (1s)'], ['1HZ100V', 'Volatility 100 (1s)'], ['R_10', 'Volatility 10'], ['R_25', 'Volatility 25'], ['R_50', 'Volatility 50'], ['R_75', 'Volatility 75'], ['R_100', 'Volatility 100'], ['JD10', 'Jump 10'], ['JD25', 'Jump 25'], ['JD50', 'Jump 50'], ['JD75', 'Jump 75'], ['JD100', 'Jump 100']];
const mkName = s => (MKS.find(m => m[0] === s) || [s, s])[1];
function chain(p) { const out = []; let s = r2(p.stake); for (let i = 1; i < p.mg_after; i++) out.push(s); out.push(s); for (let l = 2; l <= p.mg_max; l++) { s = r2(s * p.mg_factor); out.push(s); } return out; }
const FIELDS = [
  ['symbol', 'Market', 'sel'], ['stake', 'Stake $', 0.01], ['window_ticks', 'Tick window (rung 1)', 1],
  ['r2_barrier', 'Rung 2 · Over', 1], ['r2_under', 'Streak digits under', 1], ['r2_streak', 'Streak length', 1],
  ['mg_factor', 'Martingale ×', 0.01], ['mg_after', 'Starts after losses', 1], ['mg_max', 'Max level', 1], ['stop_at_max', 'Stop after max level', 'bool'],
  ['win_target', 'Target per window $', 0.01], ['win_min', 'Window minutes', 1], ['sl', 'Stop loss $ (0 = off)', 0.01], ['day_sl', 'Daily stop $ (0 = off)', 0.01], ['gap_s', 'Seconds between trades', 1]];
function css() { if ($('ldCss')) return; const s = document.createElement('style'); s.id = 'ldCss'; s.textContent = `
.ld-card{padding:14px 14px 12px}.ld-card.real{box-shadow:inset 0 0 0 1px var(--gold)}
.ld-h{display:flex;align-items:center;gap:8px;margin-bottom:10px}.ld-h .ld-ic{width:30px;height:30px;border-radius:9px;display:grid;place-items:center;background:var(--acc-bg);color:var(--acc);flex:none}.ld-h .ld-ic svg{width:16px;height:16px}
.ld-h b{font-size:14.5px;font-weight:650;display:block;line-height:1.15}.ld-h small{display:block;font-size:11.5px;color:var(--tx3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ld-h>div{min-width:0;flex:1}
.ld-bar{display:flex;align-items:center;gap:8px;margin-bottom:10px}.ld-bar .seg{padding:2px;flex:none}.ld-bar .seg button{height:28px;padding:0 11px;font-size:12px}.ld-bar .seg button.on.real{color:var(--gold)}
.ld-run{margin-left:auto;height:32px;padding:0 14px;border-radius:10px;font-size:13px}.ld-run.real{background:linear-gradient(180deg,var(--gold),var(--gold2));border-color:var(--gold2);color:#17130a}
.ld-k{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:1px;background:var(--line);border:1px solid var(--line);border-radius:12px;overflow:hidden}
.ld-k div{background:var(--s2);padding:7px 8px;min-width:0}.ld-k span{display:block;font-size:10.5px;color:var(--tx3);white-space:nowrap}.ld-k b{display:block;font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums}.ld-k b small{font-size:11px;color:var(--tx3);font-weight:500;margin-left:3px}
.ld-w{margin:10px 0 6px}.ld-w .ld-wt{display:flex;justify-content:space-between;font-size:12px;color:var(--tx2);margin-bottom:5px;font-variant-numeric:tabular-nums}.ld-w .ld-wt b{color:var(--tx);font-weight:600}
.ld-pb{height:6px;border-radius:99px;background:var(--s3);overflow:hidden}.ld-pb i{display:block;height:100%;border-radius:99px;background:var(--up);transition:width .3s}.ld-pb.dn i{background:var(--dn)}.ld-card.real .ld-pb:not(.dn) i{background:var(--gold)}
.ld-msg{font-size:12px;color:var(--tx2);margin:6px 0 2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ld-log{list-style:none;margin:8px 0 0;padding:0;max-height:210px;overflow:auto}.ld-log li{display:grid;grid-template-columns:52px minmax(0,1fr) auto;gap:8px;align-items:center;padding:6px 0;border-top:1px solid var(--line);font-size:12px}
.ld-log em{font-style:normal;color:var(--tx3);font-variant-numeric:tabular-nums}.ld-log span{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--tx2)}.ld-log span b{color:var(--tx);font-weight:600}.ld-log strong{font-weight:600;font-variant-numeric:tabular-nums;text-align:right}.ld-log strong small{display:block;font-size:10.5px;color:var(--tx3);font-weight:500}
.ld-sec{margin-top:8px;border-top:1px solid var(--line)}.ld-sec>button{width:100%;display:flex;justify-content:space-between;align-items:center;height:36px;padding:0;border:0;background:none;color:var(--tx);font:600 13px var(--font)}.ld-sec>button small{color:var(--tx3);font-weight:500;font-size:11.5px}
.ld-g{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px 10px}.ld-g label{font-size:11px;color:var(--tx2);display:block}.ld-g input,.ld-g select{width:100%;height:32px;border-radius:9px;border:1px solid var(--line2);background:var(--s2);color:var(--tx);padding:0 8px;font:15px var(--font);margin-top:2px;box-sizing:border-box}
.ld-g .ld-tg{display:flex;align-items:center;gap:8px;height:32px;margin-top:2px;font-size:13px;color:var(--tx)}.ld-g .ld-tg input{width:18px;height:18px;margin:0}
.ld-worst{margin:8px 0;font-size:12px;color:var(--tx2);line-height:1.45;font-variant-numeric:tabular-nums}.ld-worst b{color:var(--dn)}
.ld-note{font-size:11.5px;color:var(--tx3);margin:6px 0 8px;line-height:1.4}.ld-f{display:flex;gap:8px;align-items:center;padding-bottom:6px}.ld-f .btn{height:32px;font-size:12.5px}
.ld-tools{display:flex;justify-content:flex-end;margin:4px 0 0}.ld-tools .btn{height:26px;padding:0 10px;font-size:11.5px;border-radius:8px}
.ld-logh{display:flex;justify-content:space-between;align-items:center;margin:8px 0 -2px;min-height:20px}.ld-logh span{font-size:11.5px;color:var(--tx3)}.ld-logh .link{font:500 12px var(--font);padding:0;height:auto;background:none;border:0;color:var(--tx3)}.ld-logh .link:disabled{opacity:.4}
.ld-t{width:100%;border-collapse:collapse;font-size:12px;font-variant-numeric:tabular-nums;margin-bottom:8px}.ld-t th{text-align:left;color:var(--tx3);font-weight:500;padding:4px 0}.ld-t td{padding:4px 0;border-top:1px solid var(--line)}.ld-t td:not(:first-child),.ld-t th:not(:first-child){text-align:right}
`; document.head.appendChild(s); }
const IC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 20V14M10 20V10M15 20V6M20 20V3"/></svg>';
function host() { let h = $('ldHost'); if (h) return h; const live = $('botLive'); if (!live) return null; h = document.createElement('div'); h.id = 'ldHost'; live.parentNode.insertBefore(h, live); return h; }
const view = () => (R() && R().st && R().st.ladder) || null;
function mount(h) { css(); h.innerHTML = `<section class="card ld-card" id="ldCard">
  <div class="ld-h"><span class="ld-ic">${IC}</span><div><b>Differs Ladder</b><small id="ldSub">Set &amp; forget · runs on the server</small></div><span class="chip" id="ldChip">Idle</span></div>
  <div class="ld-bar"><div class="seg" id="ldMode"><button type="button" data-m="paper">Paper</button><button type="button" data-m="demo">Demo</button><button type="button" data-m="real">Real</button></div><button type="button" class="btn primary ld-run" id="ldRun">Run</button></div>
  <div class="ld-k"><div><span>Rung</span><b id="ldK1">—</b></div><div><span>Level</span><b id="ldK2">—</b></div><div><span>Trades</span><b id="ldK3">0</b></div><div><span>Session</span><b id="ldK4">$0.00</b></div></div>
  <div class="ld-w"><div class="ld-wt"><span id="ldWt">Window</span><span id="ldWe"></span></div><div class="ld-pb" id="ldPb"><i style="width:0"></i></div></div>
  <div class="ld-tools"><button type="button" class="btn ghost sm" id="ldReset">Reset</button></div>
  <p class="ld-msg" id="ldMsg"></p>
  <div class="ld-logh"><span>Log</span><button type="button" class="link" id="ldClear">Clear</button></div>
  <ul class="ld-log" id="ldLog"></ul>
  <div class="ld-sec"><button type="button" id="ldSetBtn">Settings <small id="ldSetSum"></small></button><div id="ldSet" hidden></div></div>
  <div class="ld-sec"><button type="button" id="ldAccBtn">Accuracy <small>by rung and hour</small></button><div id="ldAcc" hidden></div></div></section>`;
  $('ldMode').onclick = e => { const b = e.target.closest('button[data-m]'); if (!b || b.disabled) return; mode = b.dataset.m; sig = ''; paint(); };
  $('ldRun').onclick = runStop; $('ldSetBtn').onclick = () => { setOpen = !setOpen; $('ldSet').hidden = !setOpen; if (setOpen) loadMeta(); };
  $('ldAccBtn').onclick = () => { accOpen = !accOpen; $('ldAcc').hidden = !accOpen; if (accOpen) loadAcc(); };
  $('ldReset').onclick = resetLd; $('ldClear').onclick = clearLd; }
async function loadMeta() { try { meta = await R().api('GET', '/api/ladder'); draft = Object.assign({}, meta.params); paintSet(true); } catch (e) { toast({ level: 'bad', title: e.message }); } }
async function loadAcc() { const el = $('ldAcc'); el.innerHTML = '<p class="ld-note">Loading…</p>';
  try { const d = await R().api('GET', '/api/ladder/results?limit=1'); if (!d.total) { el.innerHTML = '<p class="ld-note">No ladder trades yet.</p>'; return; }
    const tb = (title, m, order) => `<table class="ld-t"><tr><th>${title}</th><th>Trades</th><th>Win %</th><th>P/L</th></tr>${order(Object.keys(m)).map(k => `<tr><td>${esc(k)}</td><td>${m[k].trades}</td><td>${m[k].winrate}%</td><td class="${m[k].pnl > 0 ? 'up' : m[k].pnl < 0 ? 'dn' : ''}">${money(m[k].pnl, true)}</td></tr>`).join('')}</table>`;
    el.innerHTML = tb('Rung', d.by_rung, k => k.sort()) + tb('Level', d.by_level, k => k.sort((a, b) => a.slice(1) - b.slice(1))) + tb('Hour', d.by_hour, k => k.sort()) + `<p class="ld-note">${d.total} trades logged (paper and live).</p>`; }
  catch (e) { el.innerHTML = `<p class="ld-note">${esc(e.message)}</p>`; } }
function paintSet(force) { const el = $('ldSet'); if (!el || !meta || !draft) return; const v = view() || {}, on = !!v.on;
  const s2 = JSON.stringify([draft, on]); if (!force && el.dataset.sig === s2) return; el.dataset.sig = s2;
  const fld = ([k, nm, t]) => t === 'sel' ? `<div><label for="ld_${k}">${nm}</label><select id="ld_${k}" ${on ? 'disabled' : ''}>${MKS.map(m => `<option value="${m[0]}" ${draft[k] === m[0] ? 'selected' : ''}>${esc(m[1])}</option>`).join('')}</select></div>`
    : t === 'bool' ? `<div><label>${nm}</label><label class="ld-tg"><input type="checkbox" id="ld_${k}" ${draft[k] ? 'checked' : ''} ${on ? 'disabled' : ''}>${draft[k] ? 'Yes' : 'No'}</label></div>`
    : `<div><label for="ld_${k}">${nm}</label><input id="ld_${k}" type="number" inputmode="decimal" step="${t}" value="${esc(draft[k])}" ${on ? 'disabled' : ''}></div>`;
  const c = chain(draft), w = r2(c.reduce((a, b) => a + b, 0));
  el.innerHTML = `<div class="ld-g">${FIELDS.map(fld).join('')}</div>
    <p class="ld-worst" id="ldWorst">Worst losing run: ${c.map(x => x.toFixed(2)).join(' + ')} = <b>$${w.toFixed(2)}</b> per window</p>
    <p class="ld-note">Rung 1 trades Differs on the least frequent digit of the last ${esc(draft.window_ticks)} ticks. After a loss, rung 2 waits for ${esc(draft.r2_streak)} digits under ${esc(draft.r2_under)} in a row, then trades Over ${esc(draft.r2_barrier)}. A win goes back to rung 1. Each contract is 1 tick.</p>
    <div class="ld-f"><button type="button" class="btn primary sm" id="ldSave" ${on ? 'disabled' : ''}>Save settings</button><button type="button" class="btn ghost sm" id="ldDef" ${on ? 'disabled' : ''}>Defaults</button>${on ? '<span class="ld-note" style="margin:0">Stop the bot to change these.</span>' : ''}</div>`;
  for (const [k, , t] of FIELDS) { const i = $('ld_' + k); if (!i) continue; i.oninput = i.onchange = () => { draft[k] = t === 'bool' ? i.checked : t === 'sel' ? i.value : +i.value; if (t === 'bool') i.parentNode.lastChild.textContent = i.checked ? 'Yes' : 'No';
    const c2 = chain(draft); if (c2.every(isFinite)) $('ldWorst').innerHTML = `Worst losing run: ${c2.map(x => x.toFixed(2)).join(' + ')} = <b>$${r2(c2.reduce((a, b) => a + b, 0)).toFixed(2)}</b> per window`; }; }
  $('ldSave').onclick = async () => { try { const d = await R().api('POST', '/api/ladder/settings', draft); meta.params = d.params; draft = Object.assign({}, d.params); paintSet(true); toast({ level: 'ok', title: 'Ladder settings saved' }); } catch (e) { toast({ level: 'bad', title: e.message }); } };
  $('ldDef').onclick = () => { draft = Object.assign({}, meta.defaults); paintSet(true); toast({ level: 'info', title: 'Defaults loaded · press Save to keep them' }); }; }
async function runStop() { const v = view() || {}; if (busy) return; busy = true;
  try { if (v.on) { await R().act('POST', '/api/ladder/stop'); return; }
    const m = mode || 'paper', acct = R().st && R().st.mode === 'real' ? 'real' : 'demo';
    if (m !== 'paper' && m !== acct) { toast({ level: 'warn', title: m === 'real' ? 'Switch the account to Real first' : 'The account is on Real · switch it to Demo first' }); return; }
    const p = v.p || {}; const w = r2(chain(p).reduce((a, b) => a + b, 0));
    if (m === 'real' && !(await A().ask({ title: 'Run the ladder on REAL money?', text: `It trades 1-tick Differs / Over ${p.r2_barrier} on ${mkName(p.symbol)} from $${(+p.stake).toFixed(2)}. A full losing run costs $${w.toFixed(2)}. Stop loss ${p.sl > 0 ? '$' + (+p.sl).toFixed(2) : 'off'} · daily stop ${p.day_sl > 0 ? '$' + (+p.day_sl).toFixed(2) : 'off'}.`, ok: 'Run on Real', real: true }))) return;
    await R().act('POST', '/api/ladder/start', { mode: m, confirm: m === 'real' }); toast({ level: 'ok', title: `Differs Ladder running · ${m === 'paper' ? 'Paper' : m === 'real' ? 'REAL' : 'Demo'}` }); }
  catch (e) { toast({ level: 'bad', title: e.message }); } finally { busy = false; paint(); } }
async function resetLd() { const v = view() || {}; if (v.on) { toast({ level: 'warn', title: 'Stop Differs Ladder first' }); return; }
  if (!(await A().ask({ title: 'Reset the ladder?', text: 'Session, window and day P/L go back to $0. The rung and martingale start at level 1. The trade log is kept. The Deriv statement is not changed.', ok: 'Reset' }))) return;
  try { await R().act('POST', '/api/ladder/reset'); sig = ''; toast({ level: 'ok', title: 'Ladder counters reset' }); } catch (e) { toast({ level: 'bad', title: e.message }); }
  paint(); if (accOpen) loadAcc(); }
async function clearLd() { const v = view() || {}; if (v.on) { toast({ level: 'warn', title: 'Stop Differs Ladder first' }); return; }
  const m = mode || 'paper'; if (m === 'real') { toast({ level: 'error', title: 'Clear history is only available in Paper or Demo' }); return; }
  if (!(await A().ask({ title: 'Clear history?', text: 'This account’s Differs Ladder trades and accuracy tables are wiped, and the counters reset. This can’t be undone. The Deriv statement is not changed.', ok: 'Clear', danger: true }))) return;
  try { await R().act('POST', '/api/ladder/clear', { mode: m }); sig = ''; toast({ level: 'ok', title: 'Ladder history cleared' }); } catch (e) { toast({ level: 'bad', title: e.message }); }
  paint(); if (accOpen) loadAcc(); }
function paint() {
  const h = $('ldHost'); if (!h || h.hidden) return; if (!$('ldCard')) mount(h); const v = view(); if (!v) return;
  const on = !!v.on, r = v.run || {}, p = v.p || {}; if (!mode || on) mode = on ? v.mode : (mode || 'paper');
  const real = mode === 'real'; $('ldCard').classList.toggle('real', real);
  const w = r.win, idle = on && w && w.hit;
  const chip = $('ldChip'), st = idle ? ['ok', 'Target hit'] : v.running ? ['live', 'Running'] : on ? ['warn', 'Stopping'] : v.status === 'halted' ? ['bad', 'Stopped'] : ['', 'Idle'];
  chip.className = 'chip ' + st[0]; chip.textContent = st[1];
  $('ldSub').textContent = `${mkName(p.symbol)} · $${(+p.stake || 0).toFixed(2)} ×${p.mg_factor} up to L${p.mg_max}`;
  document.querySelectorAll('#ldMode button').forEach(b => { b.classList.toggle('on', b.dataset.m === mode); b.classList.toggle('real', b.dataset.m === 'real'); b.disabled = on; });
  const run = $('ldRun'); run.textContent = on ? (v.running ? 'Stop' : 'Stopping…') : 'Run'; run.className = 'btn ld-run ' + (on ? 'ghost' : real ? 'real' : 'primary'); run.disabled = busy || (on && !v.running);
  const rst = $('ldReset'); if (rst) rst.disabled = on;
  const clr = $('ldClear'); if (clr) { clr.hidden = real; clr.disabled = on; }
  const rg = r.rung || 1, last = (v.recent || [])[0];
  $('ldK1').innerHTML = r.trades != null ? (rg === 1 ? 'R1 <small>Differs</small>' : `R2 <small>Over ${esc(p.r2_barrier)}</small>`) : '—';
  $('ldK2').innerHTML = r.level ? `L${r.level} <small>$${(+r.next_stake).toFixed(2)}</small>` : '—';
  $('ldK3').innerHTML = (r.trades || 0) + (r.trades ? `<small>${r.wins}–${r.losses}</small>` : '');
  const k4 = $('ldK4'), sp = r.pnl || 0; k4.textContent = money(sp, true); k4.className = sp > 0 ? 'up' : sp < 0 ? 'dn' : '';
  const tg = +p.win_target || 0, wp = w ? w.pnl : 0, pct = tg > 0 ? Math.max(0, Math.min(100, wp / tg * 100)) : 0;
  $('ldWt').innerHTML = tg > 0 ? `Window <b>${money(wp, true)}</b> / ${money(tg)}` : `Window <b>${money(wp, true)}</b> · no target`;
  $('ldWe').textContent = (w ? (w.hit ? 'resumes ' : 'ends ') + hm(w.end) : `${p.win_min || 60} min windows`) + ` · day ${money((v.day || {}).pnl || 0, true)}`;
  const pb = $('ldPb'); pb.classList.toggle('dn', wp < 0); pb.firstChild.style.width = (wp < 0 && p.sl > 0 ? Math.min(100, -wp / p.sl * 100) : pct) + '%';
  $('ldMsg').textContent = on ? (v.msg || '') : v.status === 'halted' ? (v.msg || 'Stopped') : r.trades ? `Last run: ${r.trades} trades · ${money(r.pnl, true)}${r.r2 ? ' · rung 2 used ' + r.r2 + '×' : ''}` : 'Paper first: simulated on live ticks with real Deriv payouts.';
  const lg = v.recent || [], s = JSON.stringify([lg.length, last && last.t, last && last.pnl]); if (s !== sig) { sig = s;
    $('ldLog').innerHTML = lg.map(x => `<li><em>${hms(x.t)}</em><span><b>R${x.rung} ${x.type === 'DIGITDIFF' ? 'Differs ' + x.barrier : 'Over ' + x.barrier}</b> · digit ${x.digit == null ? '?' : x.digit} · L${x.level} $${(+x.stake).toFixed(2)}${x.mode === 'paper' ? '' : x.mode === 'real' ? ' · Real' : ' · Demo'}</span><strong class="${x.pnl > 0 ? 'up' : 'dn'}">${money(x.pnl, true)}<small>pays ${money(x.payout)}</small></strong></li>`).join('') || '<li style="display:block;color:var(--tx3)">No trades yet</li>'; }
  $('ldSetSum').textContent = `TP ${money(tg)}/${p.win_min}m · SL ${p.sl > 0 ? money(p.sl) : 'off'} · day ${p.day_sl > 0 ? money(p.day_sl) : 'off'}`;
  if (setOpen) paintSet(); }
function render(botId) { const h = host(); if (!h) return; const show = botId === 'matchdiff'; h.hidden = !show; if (show) paint(); }
window.ATSLadder = { render, paint };
})();
