/* Daily $1 (v4.35.0): its own bot, one Multiplier trade a day on V25 (1s). Fixed rules, no settings. Demo (default) or Real.
 * Server: POST /api/daily1/start {mode, confirm} | stop. Live view comes with /api/status (st.daily1). */
(function () {
'use strict';
const A = () => window.ATSApp, R = () => window.ATSRemote, $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (x, s) => A() ? A().money(x, s) : '$' + (+x || 0).toFixed(2);
const toast = o => A() && A().toast(o);
const hm = t => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bahrain', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(t * 1000));
const md = t => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bahrain', day: 'numeric', month: 'short' }).format(new Date(t * 1000));
const px = x => x == null || !isFinite(x) ? '—' : (+x).toFixed(2);
const dur = s => { s = Math.max(0, s | 0); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? `${h}h ${m}m` : `${m}m`; };
let mode = null, busy = false, sig = '', logOpen = false;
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
.d1-st{display:flex;align-items:center;gap:7px;font-size:12.5px;color:var(--tx2);margin:2px 0 10px;min-width:0}.d1-st i{width:7px;height:7px;border-radius:50%;background:var(--tx3);flex:none}.d1-st span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.d1-st.waiting i,.d1-st.trade i{background:var(--up);animation:d1p 1.6s ease-in-out infinite}.d1-st.analyzing i{background:var(--acc);animation:d1p 1.6s ease-in-out infinite}.d1-st.locked i{background:var(--gold)}.d1-st.halted i{background:var(--dn)}
@keyframes d1p{50%{opacity:.35}}
.d1-k{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:1px;background:var(--line);border:1px solid var(--line);border-radius:12px;overflow:hidden}
.d1-k div{background:var(--s2);padding:7px 9px;min-width:0}.d1-k span{display:block;font-size:10.5px;color:var(--tx3);white-space:nowrap}.d1-k b{display:block;font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums}.d1-k b small{font-size:11px;color:var(--tx3);font-weight:500;margin-left:3px}
.d1-z{margin-top:8px;font-size:12px;color:var(--tx2);line-height:1.5;font-variant-numeric:tabular-nums}.d1-z b{color:var(--tx);font-weight:600}
.d1-tr{margin-top:10px;border:1px solid var(--line);border-radius:12px;padding:9px 10px;background:var(--s2)}.d1-tr .d1-tt{display:flex;justify-content:space-between;align-items:baseline;font-size:12.5px}.d1-tr .d1-tt b{font-size:13.5px}
.d1-tr .d1-pl{font-size:18px;font-weight:650;font-variant-numeric:tabular-nums}.d1-tr .d1-ts{display:flex;justify-content:space-between;font-size:11.5px;color:var(--tx3);margin-top:4px;font-variant-numeric:tabular-nums}
.d1-pb{position:relative;height:6px;border-radius:99px;background:var(--s3);margin-top:7px;overflow:hidden}.d1-pb i{position:absolute;top:0;bottom:0;border-radius:99px}.d1-pb em{position:absolute;left:50%;top:-2px;bottom:-2px;width:1px;background:var(--tx3)}
.d1-sec{margin-top:10px;border-top:1px solid var(--line)}.d1-sec>button{width:100%;display:flex;justify-content:space-between;align-items:center;height:36px;padding:0;border:0;background:none;color:var(--tx);font:600 13px var(--font)}.d1-sec>button small{color:var(--tx3);font-weight:500;font-size:11.5px}
.d1-t{width:100%;border-collapse:collapse;font-size:12px;font-variant-numeric:tabular-nums;margin-bottom:8px}.d1-t th{text-align:left;color:var(--tx3);font-weight:500;padding:3px 0}.d1-t td{padding:4px 0;border-top:1px solid var(--line)}.d1-t td:not(:first-child),.d1-t th:not(:first-child){text-align:right}
.d1-log{list-style:none;margin:0 0 6px;padding:0;max-height:220px;overflow:auto}.d1-log li{display:grid;grid-template-columns:58px minmax(0,1fr) auto;gap:8px;align-items:center;padding:6px 0;border-top:1px solid var(--line);font-size:12px}
.d1-log em{font-style:normal;color:var(--tx3);font-variant-numeric:tabular-nums}.d1-log span{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--tx2)}.d1-log span b{color:var(--tx);font-weight:600}.d1-log strong{font-weight:600;font-variant-numeric:tabular-nums;text-align:right}
.d1-note{font-size:11.5px;color:var(--tx3);margin:8px 0 0;line-height:1.45}
`; document.head.appendChild(s); }
const view = () => (R() && R().st && R().st.daily1) || null;
function ensurePage() {
  css(); if ($('v-d1')) return $('v-d1');
  const sec = document.createElement('section'); sec.className = 'view'; sec.id = 'v-d1'; sec.hidden = true;
  sec.innerHTML = `<div class="bot-head"><button type="button" class="back" id="d1Back"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg><span>Bots</span></button></div>
    <div class="d1-wrap"><section class="card d1-card" id="d1Card">
      <div class="d1-h"><span class="d1-ic">${IC}</span><div><b>Daily $1</b><small>V25 (1s) · ×160 · $1 · TP $1 / SL $1</small></div><span class="chip" id="d1Chip">Ready</span></div>
      <div class="d1-bar"><div class="seg" id="d1Mode"><button type="button" data-m="demo">Demo</button><button type="button" data-m="real">Real</button></div><button type="button" class="btn primary d1-run" id="d1Run">Run</button></div>
      <p class="d1-st" id="d1St"><i></i><span></span></p>
      <div class="d1-k"><div><span>Today</span><b id="d1K1">—</b></div><div><span>Regime</span><b id="d1K2">—</b></div><div><span>Window</span><b id="d1K3">07:00–24:00</b></div></div>
      <p class="d1-z" id="d1Z"></p>
      <div id="d1Tr"></div>
      <div class="d1-sec"><button type="button" id="d1LogBtn">Log <small id="d1Sum"></small></button><div id="d1Log" hidden></div></div>
    </section></div>`;
  const host = $('main') || document.body; const ab = $('v-ab'); if (ab && ab.parentNode) ab.parentNode.insertBefore(sec, ab.nextSibling); else host.appendChild(sec);
  $('d1Back').onclick = () => A() && A().go('home');
  $('d1Mode').onclick = e => { const b = e.target.closest('button[data-m]'); if (!b || b.disabled) return; mode = b.dataset.m; sig = ''; paint(); };
  $('d1Run').onclick = () => runStop(false);
  $('d1LogBtn').onclick = () => { logOpen = !logOpen; $('d1Log').hidden = !logOpen; sig = ''; paint(); };
  return sec;
}
async function runStop(fromCard) { const v = view() || {}; if (busy) return; busy = true;
  try { if (v.running) { await R().act('POST', '/api/daily1/stop'); toast({ level: 'info', title: 'Daily $1 stopped', text: v.trade ? 'The open trade keeps its TP / SL' : '' }); return; }
    const acct = R().st && R().st.mode === 'real' ? 'real' : 'demo';
    const m = fromCard ? acct : ((mode === 'real' ? 'real' : 'demo'));
    if (m !== acct) { toast({ level: 'warn', title: m === 'real' ? 'Switch the account to Real first' : 'The account is on Real · switch it to Demo first' }); return; }
    if (m === 'real' && !(await A().ask({ title: 'Run Daily $1 on REAL money?', text: 'One Up/Down ×160 trade a day on Volatility 25 (1s): $1 stake, take profit $1, stop loss $1. A trade can stay open past 00:00 until TP or SL. After it closes it waits until 07:00.', ok: 'Run on Real', real: true }))) return;
    await R().act('POST', '/api/daily1/start', { mode: m, confirm: m === 'real' }); toast({ level: 'win', title: `Daily $1 running · ${m === 'real' ? 'REAL' : 'Demo'}` }); }
  catch (e) { toast({ level: 'error', title: e.message }); } finally { busy = false; paint(); } }
const tbl = (title, m, names) => { const ks = Object.keys(m || {}); if (!ks.length) return ''; return `<table class="d1-t"><tr><th>${title}</th><th>W–L</th><th>Win %</th><th>P/L</th></tr>${ks.sort((a, b) => m[b].trades - m[a].trades).map(k => { const x = m[k]; return `<tr><td>${esc(names[k] || k)}</td><td>${x.wins}–${x.trades - x.wins}</td><td>${Math.round(x.wins / x.trades * 100)}%</td><td class="${x.pnl > 0 ? 'up' : x.pnl < 0 ? 'dn' : ''}">${money(x.pnl, true)}</td></tr>`; }).join('')}</table>`; };
function paint() {
  ensurePage(); const v = view();
  if (!v) { if ($('d1St')) $('d1St').lastChild.textContent = 'Update the server to use Daily $1'; if ($('d1Run')) $('d1Run').disabled = true; return; }
  const on = !!v.on; if (!mode || on) mode = on ? (v.mode === 'real' ? 'real' : 'demo') : (mode === 'real' ? 'real' : (v.mode === 'real' ? 'real' : 'demo'));
  const real = mode === 'real'; $('d1Card').classList.toggle('real', real);
  const chip = $('d1Chip'), cs = v.state === 'trade' ? ['live', 'In trade'] : v.state === 'locked' ? ['ok', 'Locked'] : v.running ? ['live', v.state === 'analyzing' ? 'Analyzing' : 'Running'] : v.state === 'halted' ? ['bad', 'Stopped'] : ['', 'Ready'];
  chip.className = 'chip ' + cs[0]; chip.textContent = cs[1];
  document.querySelectorAll('#d1Mode button').forEach(b => { b.classList.toggle('on', b.dataset.m === mode); b.classList.toggle('real', b.dataset.m === 'real'); b.disabled = on; });
  const run = $('d1Run'); run.textContent = v.running ? 'Stop' : 'Run'; run.className = 'btn d1-run ' + (v.running ? 'ghost' : real ? 'real' : 'primary'); run.disabled = busy || R().busy;
  const td = v.today || {}, lk = v.lock, tr = v.trade;
  let stTxt = v.state === 'trade' ? `In trade · ${tr.side > 0 ? 'Up' : 'Down'} ×160` + (v.running ? '' : ' · bot stopped, trade runs to TP/SL') : v.state === 'locked' ? `Locked till 07:00 · ${lk.result === 'win' ? 'won' : 'lost'} ${money(lk.pnl, true)}` : v.state === 'analyzing' ? 'Analyzing · mapping zones · trades from 07:00' : v.running ? (/^Waiting/.test(v.msg || '') ? v.msg : v.msg || 'Waiting for price at a zone') : v.state === 'halted' ? (v.msg || 'Stopped') : 'Ready · analyzes 00:00–07:00, trades 07:00–24:00';
  const st = $('d1St'); st.className = 'd1-st ' + (v.running || tr ? v.state : v.state === 'halted' ? 'halted' : ''); st.lastChild.textContent = stTxt;
  const k1 = $('d1K1'); k1.innerHTML = td.trades ? `<span class="${td.pnl > 0 ? 'up' : td.pnl < 0 ? 'dn' : ''}">${money(td.pnl, true)}</span><small>${td.wins}–${td.losses}</small>` : '$0.00';
  $('d1K2').innerHTML = td.regime ? `${esc(REG[td.regime] || td.regime)}${td.dir ? `<small>${td.dir > 0 ? '▲' : '▼'}</small>` : ''}` : '—';
  $('d1K3').innerHTML = td.tier >= 3 ? '07:00–24:00<small>fallback</small>' : '07:00–24:00';
  const z = td.zones; $('d1Z').innerHTML = z ? `<b>${z.key}</b> key zones${z.fib && z.fib.length ? ` · Fib ${z.fib.map(f => `${esc(f.k)} <b>${px(f.p)}</b>`).join(' · ')}` : ''}<br>Support <b>${px(z.support)}</b> · Resistance <b>${px(z.resistance)}</b>${z.price != null ? ` · Price <b>${px(z.price)}</b>` : ''}${td.frozen === false ? ' · draft until 07:00' : ''}` : (v.running ? 'Mapping zones…' : 'Zones are mapped from H4, H1, M30 and M15 with Fib 61.8 / 78.6 once the bot runs.');
  if (tr) { const p = tr.pnl, w = p == null ? 0 : Math.max(-1, Math.min(1, p)), up = w >= 0;
    $('d1Tr').innerHTML = `<div class="d1-tr"><div class="d1-tt"><span><b>${tr.side > 0 ? 'Up' : 'Down'} ×160</b> · ${esc(ENT[tr.label] || tr.label || '')}${tr.tier > 1 && tr.label !== 'forced' ? ' · fallback' : ''}</span><span class="d1-pl ${p > 0 ? 'up' : p < 0 ? 'dn' : ''}">${p == null ? '—' : money(p, true)}</span></div>
      <div class="d1-pb"><em></em><i style="left:${up ? 50 : 50 + w * 50}%;width:${Math.abs(w) * 50}%;background:var(--${up ? 'up' : 'dn'})"></i></div>
      <div class="d1-ts"><span>Entry ${px(tr.entry)} · ${tr.t0 ? hm(tr.t0) : ''}</span><span>SL ${px(tr.sl)} · TP ${px(tr.tp)}</span></div><div class="d1-ts"><span>${tr.mode === 'real' ? 'Real' : 'Demo'} · open ${dur((R().st.server_time || Date.now() / 1000) - tr.t0)}</span><span>${px(tr.spot)}</span></div></div>`; }
  else $('d1Tr').innerHTML = '';
  const s = v.stats || {}; $('d1Sum').textContent = s.trades ? `${s.wins}W ${s.losses}L · ${money(s.pnl, true)}` : 'No trades yet';
  if (logOpen) { const k = JSON.stringify([v.recent && v.recent.length, v.recent && v.recent[0] && v.recent[0].t1, v.log && v.log[0] && v.log[0].t, s.trades, mode]); if (k !== sig) { sig = k;
    const rec = (v.recent || []).map(x => `<li><em>${md(x.t1)} ${hm(x.t1)}</em><span><b>${x.side > 0 ? 'Up' : 'Down'}</b> · ${esc(ENT[x.label] || x.label)} · ${esc(REG[x.reg] || x.reg || '')} · ${dur(x.mins * 60)}</span><strong class="${x.pnl > 0 ? 'up' : 'dn'}">${money(x.pnl, true)}</strong></li>`).join('');
    const lg = (v.log || []).slice(0, 8).map(x => `<li><em>${hm(x.t)}</em><span>${esc(x.m)}</span><strong></strong></li>`).join('');
    $('d1Log').innerHTML = (s.trades ? `<table class="d1-t"><tr><th>${mode === 'real' ? 'Real' : 'Demo'}</th><th>Trades</th><th>Win %</th><th>P/L</th></tr><tr><td>${s.wins}W ${s.losses}L · max ${s.max_lose_streak} L in a row</td><td>${s.trades}</td><td>${Math.round(s.wins / s.trades * 100)}%</td><td class="${s.pnl > 0 ? 'up' : s.pnl < 0 ? 'dn' : ''}">${money(s.pnl, true)}</td></tr></table>` + tbl('Regime', s.by_regime, REG) + tbl('Entry', s.by_entry, ENT) + tbl('Window', s.by_tier, { primary: 'Main', fallback: 'Fallback' }) : '')
      + `<ul class="d1-log">${rec}${lg || (rec ? '' : '<li style="display:block;color:var(--tx3)">Nothing yet</li>')}</ul><p class="d1-note">Fixed rules: no settings. One trade at a time. 00:00–07:00 it only analyzes. After a close it waits until 07:00.</p>`; } } }
function cardHtml(x, real) { const v = (x && x.d1) || view() || {}, td = v.today || x.day || {}, on = !!(x && x.on), lk = v.lock, tr = v.trade;
  const cc = v.state === 'trade' ? 'live' : v.state === 'locked' ? 'ok' : on && v.running ? 'live' : v.state === 'halted' ? 'bad' : '';
  const ct = v.state === 'trade' ? 'In trade' : v.state === 'locked' ? 'Locked' : on && v.running ? (v.state === 'analyzing' ? 'Analyzing' : 'Running') : v.state === 'halted' ? 'Stopped' : 'Ready';
  const line = v.state === 'trade' && tr ? `In trade · ${tr.side > 0 ? 'Up' : 'Down'} ×160 · ${tr.pnl == null ? '—' : money(tr.pnl, true)}` : v.state === 'locked' && lk ? `Locked till 07:00 · ${lk.result === 'win' ? 'won' : 'lost'} ${money(lk.pnl, true)}` : on ? (v.msg || 'Running') : 'Ready';
  const wr = td.trades ? Math.round((td.wins || 0) / td.trades * 100) + '%' : '—';
  const I = A() && A().I || {};
  return `<article class="bcard${on ? ' on' : ''}" data-bot="daily1">
    <header class="bc-h"><span class="mono d1-ic" style="width:28px;height:28px;border-radius:8px">${IC}</span><div class="bc-t"><b>Daily $1</b><small>Up / Down · V25 (1s) · ×160</small></div><span class="chip ${cc}">${ct}</span></header>
    <div class="bc-m"><div><span class="eyebrow">Today</span><b class="${(td.pnl||0)>0?'up':(td.pnl||0)<0?'dn':''}">${money(td.pnl || 0, true)}</b></div><div><span class="eyebrow">Trades</span><b>${td.trades || 0}</b></div><div><span class="eyebrow">Win rate</span><b>${wr}</b></div></div>
    <div class="bc-s"><span>${esc(line)}</span></div>
    <footer class="bc-f"><button type="button" class="btn ${on ? 'ghost' : real ? 'real' : 'primary'} sm" data-act="go"${R().busy || (x && x.open && !x.running) ? ' disabled' : ''}>${on ? (v.running ? (I.stop || '') + 'Stop' : 'Stopping…') : (I.play || '') + 'Start'}</button><button type="button" class="btn ghost sm" data-act="open">Open${I.chev || ''}</button></footer>
  </article>`; }
function render() { const el = ensurePage(); el.hidden = false; paint(); }
window.ATSDaily1 = { render, paint, cardHtml, startStop: () => runStop(true), ensurePage };
})();
