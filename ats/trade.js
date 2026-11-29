/* Deriv Analyzer · manual Trade (v5.11.0): Rise/Fall, Higher/Lower, Over/Under, Even/Odd, Matches/Differs, Multipliers.
 * Same account as the wallet pill (Demo, Sim on Demo, or Real only after the user switches the pill to Real).
 * Demo sockets go through the Sim hook in shell.js: stakes the sim can't cover are blocked, settled P/L is recorded. */
(() => {
  'use strict';
  if (window.__anTrade) return; window.__anTrade = 1;
  const $ = id => document.getElementById(id);
  const menu = $('appMenu'), anchor = $('viewAi') || $('viewBots'); if (!menu || !anchor) return;
  const APP_ID = '34RU3QCnEXwrEcu4GdFMY', API = 'https://api.derivws.com';
  const TYPES = {
    rf: { name: 'Rise/Fall', sides: [['CALL', 'Rise'], ['PUT', 'Fall']], units: { t: [1, 10], s: [15, 3600], m: [1, 1440] }, def: [5, 't'] },
    hl: { name: 'Higher/Lower', sides: [['HIGHER', 'Higher'], ['LOWER', 'Lower']], units: { t: [5, 10], s: [15, 3600], m: [1, 1440] }, def: [5, 't'], barrier: '+0.10' },
    ou: { name: 'Over/Under', sides: [['DIGITOVER', 'Over'], ['DIGITUNDER', 'Under']], units: { t: [1, 10] }, def: [5, 't'], digit: 5 },
    eo: { name: 'Even/Odd', sides: [['DIGITEVEN', 'Even'], ['DIGITODD', 'Odd']], units: { t: [1, 10] }, def: [5, 't'] },
    md: { name: 'Matches/Differs', sides: [['DIGITMATCH', 'Matches'], ['DIGITDIFF', 'Differs']], units: { t: [1, 10] }, def: [5, 't'], digit: 5 },
    mu: { name: 'Multipliers', sides: [['MULTUP', 'Up'], ['MULTDOWN', 'Down']], mult: true, min: 1 }
  };
  const UNIT = { t: 'Ticks', s: 'Sec', m: 'Min' };
  const S = { type: 'rf', stake: 1, dur: 5, unit: 't', barrier: '+0.10', digit: 5, mult: null, mults: {}, tp: '', sl: '', sym: null, props: {}, open: {}, busy: false, confirm: null };
  const r2 = x => Math.round((+x + 1e-9) * 100) / 100;
  const money = x => (x < 0 ? '-' : '') + '$' + Math.abs(+x).toFixed(2);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ---------- account / socket ---------- */
  const pillMode = () => { const p = $('walletPill'); return !p ? 'none' : p.classList.contains('real') ? 'real' : p.classList.contains('demo') ? 'demo' : 'none'; };
  const cur = () => { const a = window._derivAccounts && window._derivAccounts[pillMode()]; return (a && a.currency) || 'USD'; };
  async function api(path, opts) {
    const tok = localStorage.getItem('deriv_access_token'); if (!tok) throw new Error('Connect your account first');
    const r = await fetch(API + path, Object.assign({}, opts, { headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json', 'Deriv-App-ID': APP_ID } }));
    const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.message || 'Account error'); return d;
  }
  const T = { ws: null, mode: null, id: 1, pend: {}, opening: null };
  async function open() {
    const mode = pillMode(); if (mode === 'none') throw new Error('Connect your account first');
    if (T.ws && T.ws.readyState === 1 && T.mode === mode) return;
    if (T.opening && T.opening.mode === mode) return T.opening.p;
    const p = (async () => {
      const list = (await api('/trading/v1/options/accounts')).data || [];
      const acc = list.find(a => a.account_type === mode); if (!acc) throw new Error(mode === 'real' ? 'No real account' : 'No demo account');
      const otp = await api('/trading/v1/options/accounts/' + encodeURIComponent(acc.account_id || acc.loginid) + '/otp', { method: 'POST', body: '{}' });
      const url = otp.url || otp.ws_url || (otp.data && otp.data.url); if (!url) throw new Error('No trade socket');
      const path = new URL(url).pathname; if (mode === 'demo' ? !/\/options\/ws\/demo$/.test(path) : /\/demo$/.test(path)) throw new Error('Account mismatch');
      if (pillMode() !== mode) throw new Error('Account changed');
      if (T.ws) try { T.ws.onclose = null; T.ws.close(); } catch (e) { }
      await new Promise((res, rej) => { const w = new WebSocket(url); const t = setTimeout(() => rej(new Error('Socket timeout')), 10000);
        w.onopen = () => { clearTimeout(t); T.ws = w; T.mode = mode; res(); };
        w.onerror = () => { clearTimeout(t); rej(new Error('Trade offline')); };
        w.onclose = () => { if (T.ws === w) T.ws = null; Object.values(T.pend).forEach(x => x.rej(new Error('Trade offline'))); T.pend = {}; };
        w.onmessage = onMsg; });
      Object.values(S.open).forEach(c => { if (c.mode === mode && !c.done) watch(c); });
    })();
    T.opening = { mode, p }; try { await p; } finally { T.opening = null; }
  }
  function send(q) {
    return open().then(() => new Promise((res, rej) => { const id = T.id++; T.pend[id] = { res, rej };
      T.ws.send(JSON.stringify(Object.assign({}, q, { req_id: id })));
      setTimeout(() => { if (T.pend[id]) { delete T.pend[id]; rej(new Error('Timeout')); } }, 15000); }));
  }
  function onMsg(e) {
    let m; try { m = JSON.parse(e.data); } catch (_) { return; }
    if (m.proposal_open_contract) onPoc(m.proposal_open_contract, m.subscription);
    const p = T.pend[m.req_id]; if (!p) return; delete T.pend[m.req_id];
    m.error ? p.rej(new Error(m.error.message || 'Error')) : p.res(m);
  }

  /* ---------- view ---------- */
  const view = document.createElement('div'); view.className = 'view'; view.id = 'viewTrade'; view.hidden = true;
  view.innerHTML = `
    <div class="page-head"><button type="button" class="menu-btn" id="menuBtnTrade" aria-label="Open menu">☰</button><h1 class="page-title"><span>Deriv</span> Trade</h1></div>
    <div class="tr-card">
      <div class="tr-mkt"><select id="trSym" aria-label="Market"></select><div class="tr-spot"><b id="trSpot">—</b></div></div>
      <div class="tr-types" id="trTypes">${Object.keys(TYPES).map(k => `<button type="button" data-t="${k}">${TYPES[k].name}</button>`).join('')}</div>
      <div class="tr-sec"><label>Stake</label><div class="tr-chips" id="trStakeChips"></div><span class="tr-inp"><i>$</i><input id="trStake" type="text" inputmode="decimal" value="1" aria-label="Stake"></span></div>
      <div class="tr-sec" id="trDurSec"><label>Duration</label><div class="tr-dur"><input id="trDur" type="number" inputmode="numeric" value="5" min="1" aria-label="Duration"><div class="tr-seg" id="trUnit"></div></div></div>
      <div class="tr-sec" id="trBarSec"><label>Barrier</label><span class="tr-inp"><input id="trBar" type="text" inputmode="decimal" value="+0.10" aria-label="Barrier offset"></span></div>
      <div class="tr-sec" id="trDigSec"><label>Digit</label><div class="tr-digits" id="trDigits">${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => `<button type="button" data-d="${d}">${d}</button>`).join('')}</div></div>
      <div class="tr-sec" id="trMulSec"><label>Multiplier</label><div class="tr-chips" id="trMults"></div></div>
      <div class="tr-sec" id="trLimSec"><label>TP / SL</label><div class="tr-lim"><span class="tr-inp"><i>TP</i><input id="trTP" type="text" inputmode="decimal" placeholder="—" aria-label="Take profit"></span><span class="tr-inp"><i>SL</i><input id="trSL" type="text" inputmode="decimal" placeholder="—" aria-label="Stop loss"></span></div></div>
      <div class="tr-buy" id="trBuy"><button type="button" class="tr-b up" data-i="0"><b></b><small></small></button><button type="button" class="tr-b dn" data-i="1"><b></b><small></small></button></div>
      <div class="tr-msg" id="trMsg"></div>
    </div>
    <div id="trOpen"></div>
    <div class="tr-card tr-hist"><div class="tr-h">Recent</div><div id="trHist"></div></div>`;
  anchor.parentNode.insertBefore(view, anchor.nextSibling);
  const st = document.createElement('style');
  st.textContent = `
#viewTrade .page-title{color:var(--text)!important}#viewTrade .page-title span{color:#ff3b5c}
#viewTrade .tr-card{background:var(--bg2);border:1px solid var(--line);border-radius:16px;padding:12px;margin-bottom:10px}
#viewTrade label,#viewTrade .tr-h{display:block;font-size:10.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin:0 0 6px}
.tr-mkt{display:flex;align-items:center;gap:10px;margin-bottom:10px}.tr-mkt select{flex:1;min-width:0;height:36px;border-radius:10px;border:1px solid var(--line);background:var(--bg3);color:var(--text);font:600 13.5px inherit;font-family:inherit;padding:0 8px}
.tr-spot b{font-size:15px;font-variant-numeric:tabular-nums;color:var(--text)}
.tr-types{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;margin:0 -2px 10px;padding:0 2px}.tr-types::-webkit-scrollbar{display:none}
.tr-types button,.tr-chips button,.tr-seg button,.tr-digits button{flex:none;height:30px;padding:0 11px;border-radius:999px;border:1px solid var(--line);background:var(--bg3);color:var(--text2);font-family:inherit;font-size:12.5px;font-weight:700;cursor:pointer}
.tr-types button.on,.tr-chips button.on,.tr-seg button.on,.tr-digits button.on{background:var(--green-bg);border-color:var(--green);color:var(--green)}
.tr-sec{margin-bottom:10px}.tr-sec[hidden]{display:none}.tr-chips{display:inline-flex;gap:6px;margin-right:6px;vertical-align:middle;flex-wrap:wrap}
.tr-inp{display:inline-flex;align-items:center;gap:4px;height:30px;padding:0 10px;border:1px solid var(--line);border-radius:10px;background:var(--bg3);vertical-align:middle}
.tr-inp i{font-style:normal;font-size:11.5px;font-weight:700;color:var(--muted)}.tr-inp input{width:64px;border:0;background:transparent;color:var(--text);font:600 13px inherit;font-family:inherit;outline:none;padding:0}
.tr-dur{display:flex;gap:8px;align-items:center}.tr-dur input{width:58px;height:30px;border:1px solid var(--line);border-radius:10px;background:var(--bg3);color:var(--text);text-align:center;font:600 13px inherit;font-family:inherit}
.tr-seg{display:flex;gap:6px}.tr-digits{display:grid;grid-template-columns:repeat(10,1fr);gap:4px}.tr-digits button{padding:0;height:30px;border-radius:9px}
.tr-lim{display:flex;gap:8px}.tr-lim .tr-inp input{width:56px}
.tr-buy{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:4px}
.tr-b{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;height:52px;border-radius:12px;border:0;color:#fff;font-family:inherit;cursor:pointer}
.tr-b b{font-size:14.5px;font-weight:800}.tr-b small{font-size:11px;font-weight:600;opacity:.85}.tr-b.up{background:#0f9f6e}.tr-b.dn{background:#e11d48}
.tr-b:disabled{opacity:.45}.tr-b.sure{outline:2px solid var(--ap-gold,#fbbf24);outline-offset:2px}
#viewTrade.real .tr-b{box-shadow:inset 0 0 0 2px var(--ap-gold,#fbbf24)}
.tr-msg{min-height:16px;margin-top:8px;font-size:12px;color:var(--muted);text-align:center}.tr-msg.err{color:var(--red)}
.tr-oc{display:grid;grid-template-columns:1fr auto;gap:2px 10px;align-items:center;background:var(--bg2);border:1px solid var(--line);border-radius:14px;padding:10px 12px;margin-bottom:8px}
.tr-oc .n{font-size:13px;font-weight:700;color:var(--text)}.tr-oc .d{font-size:11.5px;color:var(--muted);font-variant-numeric:tabular-nums}
.tr-oc .pl{font-size:15px;font-weight:800;font-variant-numeric:tabular-nums;text-align:right}.tr-oc .pl.up{color:var(--green)}.tr-oc .pl.dn{color:var(--red)}
.tr-oc button{grid-column:2;height:28px;padding:0 14px;border-radius:999px;border:1px solid var(--line);background:var(--bg3);color:var(--text);font-family:inherit;font-size:12px;font-weight:700}
.tr-row{display:flex;justify-content:space-between;gap:8px;padding:7px 0;border-top:1px solid var(--line);font-size:12.5px;color:var(--text2);font-variant-numeric:tabular-nums}.tr-row:first-child{border-top:0}
.tr-row b{font-weight:700}.tr-row .up{color:var(--green)}.tr-row .dn{color:var(--red)}.tr-empty{font-size:12px;color:var(--muted)}`;
  document.head.appendChild(st);

  // menu item after "Deriv Bots"
  const item = document.createElement('button'); item.type = 'button'; item.className = 'app-menu-item'; item.id = 'menuTrade'; item.textContent = 'Trade';
  const after = menu.querySelector('.app-menu-item[data-view="bots"]'); (after || menu.firstChild).insertAdjacentElement('afterend', item);
  $('menuBtnTrade').addEventListener('click', () => { if (typeof openMenu === 'function') openMenu(); });
  const prevShow = window.showView;
  function showTrade() {
    try { if (window.DerivShell) window.DerivShell.closeATS(); } catch (e) { }
    prevShow('viewTrade'); view.hidden = false; view.classList.add('active');
    menu.querySelectorAll('.app-menu-item').forEach(b => b.classList.toggle('active', b === item));
    S.visible = true; sync(); refresh(true);
  }
  window.showView = function (id) { if (id === 'viewTrade') return showTrade(); view.hidden = true; view.classList.remove('active'); item.classList.remove('active'); S.visible = false; return prevShow.apply(this, arguments); };
  item.addEventListener('click', () => window.showView('viewTrade'));
  menu.querySelectorAll('.app-menu-item[data-view]').forEach(b => b.addEventListener('click', () => { view.hidden = true; S.visible = false; item.classList.remove('active'); }));

  /* ---------- form ---------- */
  const symSel = $('trSym'), main = $('market');
  function fillSyms() { if (!main || symSel.options.length) return; symSel.innerHTML = main.innerHTML; symSel.value = main.value; S.sym = symSel.value; }
  fillSyms();
  const setMsg = (t, err) => { const m = $('trMsg'); m.textContent = t || ''; m.classList.toggle('err', !!err); };
  function stakeChips() { const v = TYPES[S.type].mult ? [1, 2, 5] : [0.35, 1, 2]; $('trStakeChips').innerHTML = v.map(x => `<button type="button" data-s="${x}" class="${+S.stake === x ? 'on' : ''}">$${x}</button>`).join(''); }
  function sync() {
    fillSyms(); const T0 = TYPES[S.type];
    view.classList.toggle('real', pillMode() === 'real');
    document.querySelectorAll('#trTypes button').forEach(b => b.classList.toggle('on', b.dataset.t === S.type));
    if (T0.mult && S.stake < 1) S.stake = 1; stakeChips(); if (document.activeElement !== $('trStake')) $('trStake').value = S.stake;
    $('trDurSec').hidden = !!T0.mult; $('trBarSec').hidden = !T0.barrier; $('trDigSec').hidden = T0.digit == null; $('trMulSec').hidden = $('trLimSec').hidden = !T0.mult;
    if (T0.units) { if (!T0.units[S.unit]) { S.unit = T0.def[1]; S.dur = T0.def[0]; } $('trUnit').innerHTML = Object.keys(T0.units).map(u => `<button type="button" data-u="${u}" class="${u === S.unit ? 'on' : ''}">${UNIT[u]}</button>`).join(''); if (document.activeElement !== $('trDur')) $('trDur').value = S.dur; }
    document.querySelectorAll('#trDigits button').forEach(b => b.classList.toggle('on', +b.dataset.d === S.digit));
    if (T0.mult) { const ms = S.mults[S.sym] || []; if (ms.length && ms.indexOf(S.mult) < 0) S.mult = ms[0]; $('trMults').innerHTML = ms.map(x => `<button type="button" data-m="${x}" class="${x === S.mult ? 'on' : ''}">×${x}</button>`).join('') || '<span class="tr-empty">…</span>'; }
    document.querySelectorAll('#trBuy .tr-b').forEach((b, i) => { b.querySelector('b').textContent = T0.sides[i][1]; });
    renderProps();
  }
  const clampDur = () => { const r = TYPES[S.type].units && TYPES[S.type].units[S.unit]; if (r) S.dur = Math.min(r[1], Math.max(r[0], Math.round(+S.dur || r[0]))); };
  $('trTypes').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.type = b.dataset.t; const T0 = TYPES[S.type]; if (T0.def) { S.dur = T0.def[0]; S.unit = T0.def[1]; } if (T0.digit != null && S.type === 'ou' && (S.digit < 1 || S.digit > 8)) S.digit = 5; S.props = {}; sync(); try { b.scrollIntoView({ inline: 'nearest', block: 'nearest' }); } catch (_) { } refresh(true); });
  $('trStakeChips').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.stake = +b.dataset.s; sync(); refresh(true); });
  $('trStake').addEventListener('input', e => { const v = +String(e.target.value).replace(',', '.'); if (v > 0) { S.stake = r2(v); stakeChips(); refresh(); } });
  $('trUnit').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.unit = b.dataset.u; const r = TYPES[S.type].units[S.unit]; S.dur = r[0] === 15 ? 15 : r[0] === 5 ? 5 : S.unit === 'm' ? 1 : 5; sync(); refresh(true); });
  $('trDur').addEventListener('change', e => { S.dur = +e.target.value; clampDur(); e.target.value = S.dur; refresh(true); });
  $('trBar').addEventListener('change', e => { let v = String(e.target.value).trim().replace(',', '.'); if (v && !/^[+-]/.test(v)) v = '+' + v; S.barrier = v || TYPES.hl.barrier; e.target.value = S.barrier; refresh(true); });
  $('trDigits').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.digit = +b.dataset.d; sync(); refresh(true); });
  $('trMults').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.mult = +b.dataset.m; sync(); refresh(true); });
  ['trTP', 'trSL'].forEach(id => $(id).addEventListener('change', e => { const v = +String(e.target.value).replace(',', '.'); e.target.value = v > 0 ? r2(v) : ''; S[id === 'trTP' ? 'tp' : 'sl'] = v > 0 ? r2(v) : ''; refresh(true); }));
  symSel.addEventListener('change', () => { S.sym = symSel.value; S.props = {}; refresh(true); });

  /* ---------- proposals ---------- */
  function req(i) {
    const T0 = TYPES[S.type], q = { proposal: 1, amount: r2(S.stake), basis: 'stake', currency: cur(), contract_type: T0.sides[i][0], underlying_symbol: S.sym };
    if (T0.mult) { q.multiplier = S.mult; const lo = {}; if (+S.tp > 0) lo.take_profit = +S.tp; if (+S.sl > 0) lo.stop_loss = +S.sl; if (Object.keys(lo).length) q.limit_order = lo; }
    else { q.duration = S.dur; q.duration_unit = S.unit; }
    if (T0.barrier) q.barrier = S.barrier; if (T0.digit != null) q.barrier = String(S.digit);
    return q;
  }
  async function loadMults() {
    if (S.mults[S.sym]) return; const r = await send({ contracts_for: S.sym });
    const a = ((r.contracts_for && r.contracts_for.available) || []).find(x => x.contract_type === 'MULTUP');
    S.mults[S.sym] = (a && a.multiplier_range) || []; sync();
  }
  let seq = 0, timer = null;
  function refresh(now) { clearTimeout(timer); timer = setTimeout(propose, now ? 0 : 300); }
  async function propose() {
    if (!S.visible || document.hidden) return; const my = ++seq;
    if (pillMode() === 'none') { S.props = {}; renderProps(); setMsg('Connect your account', true); return; }
    try {
      if (TYPES[S.type].mult) { await loadMults(); if (!S.mult) { setMsg('Multipliers not offered on this market', true); S.props = {}; renderProps(); return; } }
      const out = await Promise.all([0, 1].map(i => send(req(i)).then(r => r.proposal).catch(e => ({ error: e.message }))));
      if (my !== seq) return; S.props = { 0: out[0], 1: out[1] };
      const sp = out.find(p => p && p.spot != null); if (sp) $('trSpot').textContent = sp.spot;
      const err = out.find(p => p && p.error); setMsg(err && out.every(p => p.error) ? err.error : '', !!err && out.every(p => p.error));
      renderProps();
    } catch (e) { if (my === seq) { S.props = {}; renderProps(); setMsg(e.message, true); } }
  }
  function renderProps() {
    const T0 = TYPES[S.type];
    document.querySelectorAll('#trBuy .tr-b').forEach((b, i) => {
      const p = S.props[i], sm = b.querySelector('small');
      if (S.confirm !== i) { b.classList.remove('sure'); b.querySelector('b').textContent = T0.sides[i][1]; }
      if (!p) { sm.textContent = '—'; b.disabled = S.busy; return; }
      if (p.error) { sm.textContent = p.error.length > 28 ? 'Not available' : p.error; b.disabled = true; return; }
      b.disabled = S.busy;
      if (T0.mult) { const so = p.limit_order && p.limit_order.stop_out; sm.textContent = '×' + S.mult + (so ? ' · out ' + so.value : ''); }
      else { const ask = +p.ask_price, pay = +p.payout; sm.textContent = '$' + pay.toFixed(2) + ' · ' + Math.round((pay - ask) / ask * 100) + '%'; }
    });
  }
  setInterval(() => { if (S.visible && !S.busy && !document.hidden) propose(); sync0(); }, 4000);
  let lastMode = pillMode(); function sync0() { const m = pillMode(); if (m !== lastMode) { lastMode = m; S.props = {}; sync(); if (S.visible) refresh(true); } }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && S.visible) refresh(true); });

  /* ---------- buy / open contracts / sell ---------- */
  $('trBuy').addEventListener('click', async e => {
    const b = e.target.closest('.tr-b'); if (!b || b.disabled || S.busy) return; const i = +b.dataset.i, T0 = TYPES[S.type], mode = pillMode();
    if (mode === 'real' && S.confirm !== i) { // Real: one more tap to confirm
      S.confirm = i; b.classList.add('sure'); b.querySelector('b').textContent = 'Confirm ' + T0.sides[i][1];
      clearTimeout(S.cT); S.cT = setTimeout(() => { S.confirm = null; renderProps(); }, 3000); return;
    }
    S.confirm = null; clearTimeout(S.cT);
    if (+S.stake < (T0.min || 0.35)) { setMsg('Minimum stake $' + (T0.min || 0.35), true); return; }
    S.busy = true; renderProps(); setMsg('Buying…');
    try {
      const q = req(i), pr = (await send(q)).proposal;
      if (pillMode() !== mode) throw new Error('Account changed');
      const r = await send({ buy: pr.id, price: +pr.ask_price });
      const c = { id: r.buy.contract_id, mode, name: T0.sides[i][1], type: S.type, sym: S.sym, symName: symSel.options[symSel.selectedIndex] ? symSel.options[symSel.selectedIndex].text : S.sym, stake: +r.buy.buy_price, pl: 0, done: false, sellable: false, t: Date.now() };
      S.open[c.id] = c; renderOpen(); setMsg(''); watch(c);
    } catch (err) { setMsg(err.message, true); }
    S.busy = false; renderProps(); refresh(true);
  });
  function watch(c) { send({ proposal_open_contract: 1, contract_id: c.id, subscribe: 1 }).catch(() => { }); }
  function onPoc(p, sub) {
    const c = S.open[p.contract_id]; if (!c) return; if (sub && sub.id) c.sub = sub.id;
    c.pl = Number(p.profit); if (!isFinite(c.pl)) c.pl = Number(p.bid_price || 0) - c.stake;
    c.spot = p.current_spot_display_value || p.current_spot; c.entry = p.entry_spot_display_value || p.entry_spot;
    c.sellable = !!p.is_valid_to_sell && !p.is_sold;
    const stt = String(p.status || '').toLowerCase();
    c.status = stt;
    if (p.is_sold || stt === 'won' || stt === 'lost' || stt === 'sold') {
      if (!c.done) { c.done = true; if (c.sub) send({ forget: c.sub }).catch(() => { }); addHist({ t: Date.now(), name: c.name, sym: c.symName, stake: c.stake, pl: r2(c.pl), mode: c.mode });
        setTimeout(() => { delete S.open[c.id]; renderOpen(); }, 4000); }
    }
    renderOpen();
  }
  function renderOpen() {
    const list = Object.values(S.open);
    $('trOpen').innerHTML = list.map(c => `<div class="tr-oc" data-id="${c.id}"><div class="n">${esc(c.name)} · ${esc(c.symName)}${c.mode === 'real' ? ' · REAL' : ''}</div>
      <div class="pl ${c.pl >= 0 ? 'up' : 'dn'}">${c.done ? (c.status === 'sold' ? 'Sold ' : c.pl >= 0 ? 'Won ' : 'Lost ') : ''}${money(c.pl)}</div>
      <div class="d">Stake ${money(c.stake)}${c.entry ? ' · ' + esc(c.entry) + ' → ' + esc(c.spot || '') : ''}</div>
      ${c.sellable && !c.done ? `<button type="button" data-sell="${c.id}">Sell</button>` : '<span></span>'}</div>`).join('');
  }
  $('trOpen').addEventListener('click', async e => {
    const b = e.target.closest('[data-sell]'); if (!b) return; b.disabled = true; b.textContent = '…';
    try { await send({ sell: +b.dataset.sell, price: 0 }); } catch (err) { setMsg(err.message, true); b.disabled = false; b.textContent = 'Sell'; }
  });

  /* ---------- history (this device) ---------- */
  const HK = 'an.trade.hist.v1';
  const hist = () => { try { return JSON.parse(localStorage.getItem(HK) || '[]'); } catch (e) { return []; } };
  function addHist(h) { const l = hist(); l.unshift(h); try { localStorage.setItem(HK, JSON.stringify(l.slice(0, 30))); } catch (e) { } renderHist(); }
  function renderHist() {
    const l = hist().slice(0, 10);
    $('trHist').innerHTML = l.length ? l.map(h => `<div class="tr-row"><span><b>${esc(h.name)}</b> · ${esc(h.sym)}${h.mode === 'real' ? ' · REAL' : ''}</span><span class="${h.pl >= 0 ? 'up' : 'dn'}">${money(h.pl)}</span></div>`).join('') : '<div class="tr-empty">No trades yet</div>';
  }
  renderHist(); sync();
  const VER = '5.11.4', vn = v => String(v || '0').split('.').reduce((a, x) => a * 1000 + (+x || 0), 0);
  const setV = () => { try { const m = document.querySelector('meta[name=app-version]'); if (m && vn(VER) > vn(m.content)) m.content = VER; } catch (e) { } }; // only ever raise it
  setV(); [1500, 5000, 10000].forEach(t => setTimeout(setV, t));
  window.AnalyzerTrade = { show: showTrade, state: S };
  // Charts page (v5.11.4) — see charts.js
  if (!window.__anCharts) { const c = document.createElement('script'); c.src = './charts.js?v=2'; document.body.appendChild(c); }
})();
