/* Deriv Analyzer · manual Trade (v5.12.2): Rise/Fall, Higher/Lower, Over/Under, Even/Odd, Matches/Differs, Multipliers.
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
    const r = await fetch(API + path, Object.assign({}, opts, { headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json', 'Deriv-App-ID': (window.derivAppId ? window.derivAppId() : APP_ID) } }));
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
    <div class="tr-card tr-chart"><div class="tr-tb"><div class="tr-tf" id="trTf"><button type="button" data-g="0">Tick</button><button type="button" data-g="60">1m</button><button type="button" data-g="300">5m</button><button type="button" data-g="900">15m</button><button type="button" data-g="3600">1h</button></div><button type="button" class="tr-ema" id="trEma" aria-label="EMA 20 and 50">EMA</button></div><div class="tr-cw"><canvas id="trChart"></canvas></div></div>
    <div class="tr-card">
      <div class="tr-mkt"><select id="trSym" aria-label="Market"></select><div class="tr-spot"><b id="trSpot">—</b></div></div>
      <div class="tr-types" id="trTypes">${Object.keys(TYPES).map(k => `<button type="button" data-t="${k}">${TYPES[k].name}</button>`).join('')}</div>
      <div class="tr-an"><div class="tr-anh"><span id="trAnT">Last 50 ticks</span><div class="tr-n" id="trN"><button type="button" data-n="25">25</button><button type="button" data-n="50">50</button><button type="button" data-n="100">100</button></div></div><div id="trAn"></div></div>
      <div class="tr-sec"><label>Stake</label><div class="tr-chips" id="trStakeChips"></div><span class="tr-inp"><i>$</i><input id="trStake" type="text" inputmode="decimal" value="1" aria-label="Stake"></span></div>
      <div class="tr-sec" id="trDurSec"><label>Duration</label><div class="tr-dur"><input id="trDur" type="number" inputmode="numeric" value="5" min="1" aria-label="Duration"><div class="tr-seg" id="trUnit"></div></div></div>
      <div class="tr-sec" id="trBarSec"><label>Barrier</label><span class="tr-inp tr-barw"><button type="button" class="tr-pm" id="trBarSign" aria-label="Flip barrier sign">±</button><input id="trBar" type="text" inputmode="decimal" value="+0.10" aria-label="Barrier offset"></span></div>
      <div class="tr-sec" id="trDigSec"><label>Digit</label><div class="tr-digits" id="trDigits">${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => `<button type="button" data-d="${d}">${d}</button>`).join('')}</div></div>
      <div class="tr-sec" id="trMulSec"><label>Multiplier</label><div class="tr-chips" id="trMults"></div></div>
      <div class="tr-sec" id="trLimSec"><label>TP / SL</label><div class="tr-lim"><span class="tr-inp"><i>TP</i><input id="trTP" type="text" inputmode="decimal" placeholder="—" aria-label="Take profit"></span><span class="tr-inp"><i>SL</i><input id="trSL" type="text" inputmode="decimal" placeholder="—" aria-label="Stop loss"></span></div></div>
      <div class="tr-buy" id="trBuy"><button type="button" class="tr-b up" data-i="0"><b></b><small></small></button><button type="button" class="tr-b dn" data-i="1"><b></b><small></small></button></div>
      <div class="tr-msg" id="trMsg"></div>
    </div>
    <div id="trOpen"></div>
    <div class="tr-card tr-hist"><div class="tr-hh"><span class="tr-h">Recent</span><button type="button" class="tr-clr" id="trClr">Clear</button></div><div class="tr-hl" id="trHist"></div></div>`;
  anchor.parentNode.insertBefore(view, anchor.nextSibling);
  const st = document.createElement('style');
  st.textContent = `
#viewTrade .page-title{color:var(--text)!important}
#viewTrade .tr-card.tr-chart{padding:0;overflow:hidden}.tr-tb{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:6px 8px 0}.tr-tf{display:flex;gap:3px}.tr-tf button,.tr-ema{height:21px;min-width:0;padding:0 8px;border-radius:999px;border:1px solid var(--line);background:transparent;color:var(--muted);font:700 10.5px inherit;font-family:inherit;cursor:pointer}.tr-tf button.on,.tr-ema.on{border-color:var(--green);color:var(--green);background:var(--green-bg)}.tr-ema[hidden]{display:none}.tr-cw{height:176px;position:relative}.tr-cw canvas{width:100%;height:100%;display:block;touch-action:pan-y;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
.tr-an{background:var(--bg3);border:1px solid var(--line);border-radius:12px;padding:8px 10px;margin:-2px 0 10px}
.tr-anh{display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;font-size:10.5px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--muted)}
.tr-n{display:flex;gap:4px}.tr-n button{height:22px;padding:0 8px;border-radius:999px;border:1px solid var(--line);background:transparent;color:var(--text2);font:700 11px inherit;font-family:inherit}.tr-n button.on{border-color:var(--green);color:var(--green);background:var(--green-bg)}
.tr-split{display:flex;justify-content:space-between;font-size:12.5px;font-weight:800;font-variant-numeric:tabular-nums;margin-bottom:4px}.tr-split .u{color:var(--green)}.tr-split .d{color:var(--red)}.tr-split small{font-weight:600;color:var(--muted);margin-left:3px}
.tr-bar{display:flex;height:6px;border-radius:99px;overflow:hidden;background:var(--line)}.tr-bar i{display:block;background:var(--green)}.tr-bar b{display:block;flex:1;background:var(--red)}
.tr-dots{display:flex;justify-content:space-between;align-items:center;gap:2px;margin-top:8px;flex-wrap:nowrap;overflow:hidden;height:12px}.tr-dots i{flex:0 0 12px;width:12px;height:12px;border-radius:50%;box-sizing:border-box;display:flex;align-items:center;justify-content:center;font-family:inherit;font-size:7px;font-weight:800;line-height:12px;font-style:normal;letter-spacing:0;color:#fff;overflow:visible;-webkit-font-smoothing:antialiased;padding:0;margin:0}.tr-dots .u{background:var(--green)}.tr-dots .d{background:var(--red)}.tr-dots .z{background:var(--muted);opacity:.6}
.tr-dg{display:grid;grid-template-columns:repeat(10,1fr);gap:3px;align-items:end;height:58px}.tr-dg div{display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;font-variant-numeric:tabular-nums}
.tr-dg span{width:100%;border-radius:4px 4px 2px 2px;background:var(--line2,var(--line));min-height:2px}.tr-dg em{font-style:normal;font-size:9px;color:var(--muted);margin-top:2px}.tr-dg b{font-size:11px;color:var(--text2)}
.tr-dg .sel span{background:var(--ap-gold,#fbbf24)}.tr-dg .sel b{color:var(--ap-gold,#d97706)}.tr-dg .hi span{background:var(--green)}.tr-dg .lo span{background:var(--red)}.tr-dg .ov span{opacity:.55}
.tr-ms{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}.tr-ms div{font-size:10px;color:var(--muted);font-weight:700;text-transform:uppercase;letter-spacing:.04em}.tr-ms b{display:block;font-size:13px;color:var(--text);letter-spacing:0;text-transform:none;font-variant-numeric:tabular-nums;margin-top:2px}.tr-ms .u{color:var(--green)}.tr-ms .d{color:var(--red)}
.tr-hh{display:flex;align-items:center;justify-content:space-between;margin-bottom:4px}.tr-hh .tr-h{margin:0}
.tr-clr{height:24px;padding:0 10px;border-radius:999px;border:1px solid var(--line);background:var(--bg3);color:var(--muted);font:700 11px inherit;font-family:inherit}.tr-clr.sure{border-color:var(--red);color:var(--red)}
.tr-hl{max-height:232px;overflow-y:auto;scroll-behavior:smooth;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;margin-right:-4px;padding-right:4px}
.tr-hr{display:grid;grid-template-columns:auto 1fr auto;gap:2px 10px;align-items:center;padding:7px 0;border-top:1px solid var(--line);font-variant-numeric:tabular-nums}.tr-hr:first-child{border-top:0}
.tr-hr .tm{font-size:11px;color:var(--muted)}.tr-hr .ct{font-size:12.5px;color:var(--text);font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tr-hr .ct small{font-weight:500;color:var(--muted)}
.tr-hr .pl{font-size:13px;font-weight:800;text-align:right}.tr-hr .sub{grid-column:2;font-size:11px;color:var(--muted)}.tr-hr .rs{font-size:11px;font-weight:700;text-align:right}.up{color:var(--green)}.dn{color:var(--red)}#viewTrade .page-title span{color:#ff3b5c}
#viewTrade .tr-card{background:var(--bg2);border:1px solid var(--line);border-radius:16px;padding:12px;margin-bottom:10px}
#viewTrade label,#viewTrade .tr-h{display:block;font-size:10.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin:0 0 6px}
.tr-mkt{display:flex;align-items:center;gap:10px;margin-bottom:10px}.tr-mkt select{flex:1;min-width:0;height:36px;border-radius:10px;border:1px solid var(--line);background:var(--bg3);color:var(--text);font:600 13.5px inherit;font-family:inherit;padding:0 8px}
.tr-spot b{font-size:15px;font-variant-numeric:tabular-nums;color:var(--text)}
.tr-types{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;margin:0 -2px 10px;padding:0 2px}.tr-types::-webkit-scrollbar{display:none}
.tr-types button,.tr-chips button,.tr-seg button,.tr-digits button{flex:none;height:30px;padding:0 11px;border-radius:999px;border:1px solid var(--line);background:var(--bg3);color:var(--text2);font-family:inherit;font-size:12.5px;font-weight:700;cursor:pointer}
.tr-types button.on,.tr-chips button.on,.tr-seg button.on,.tr-digits button.on{background:var(--green-bg);border-color:var(--green);color:var(--green)}
.tr-sec{margin-bottom:10px}.tr-sec[hidden]{display:none}.tr-chips{display:inline-flex;gap:6px;margin-right:6px;vertical-align:middle;flex-wrap:wrap}
.tr-inp{display:inline-flex;align-items:center;gap:4px;height:30px;padding:0 10px;border:1px solid var(--line);border-radius:10px;background:var(--bg3);vertical-align:middle}
.tr-barw{padding:0 8px 0 4px;gap:6px}.tr-pm{flex:none;width:24px;height:22px;padding:0;border-radius:7px;border:1px solid var(--line);background:var(--bg2);color:var(--text);font:800 13px inherit;font-family:inherit;line-height:20px;cursor:pointer;touch-action:manipulation}.tr-pm:active{background:var(--green-bg);border-color:var(--green);color:var(--green)}.tr-inp.tr-barw input{width:62px;text-align:left}.tr-inp i{font-style:normal;font-size:11.5px;font-weight:700;color:var(--muted)}.tr-inp input{width:64px;border:0;background:transparent;color:var(--text);font:600 13px inherit;font-family:inherit;outline:none;padding:0}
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
    S.visible = true; sync(); refresh(true); tickOpen();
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
  const sideName = (i, d) => { const T0 = TYPES[S.type], base = T0.sides[i][1]; return T0.digit != null && d != null && d !== '' ? base + ' ' + d : base; };
  function sync() {
    fillSyms(); const T0 = TYPES[S.type];
    view.classList.toggle('real', pillMode() === 'real');
    document.querySelectorAll('#trTypes button').forEach(b => b.classList.toggle('on', b.dataset.t === S.type));
    if (T0.mult && S.stake < 1) S.stake = 1; stakeChips(); if (document.activeElement !== $('trStake')) $('trStake').value = S.stake;
    $('trDurSec').hidden = !!T0.mult; $('trBarSec').hidden = !T0.barrier; $('trDigSec').hidden = T0.digit == null; $('trMulSec').hidden = $('trLimSec').hidden = !T0.mult;
    if (T0.units) { if (!T0.units[S.unit]) { S.unit = T0.def[1]; S.dur = T0.def[0]; } $('trUnit').innerHTML = Object.keys(T0.units).map(u => `<button type="button" data-u="${u}" class="${u === S.unit ? 'on' : ''}">${UNIT[u]}</button>`).join(''); if (document.activeElement !== $('trDur')) $('trDur').value = S.dur; }
    document.querySelectorAll('#trDigits button').forEach(b => b.classList.toggle('on', +b.dataset.d === S.digit));
    if (T0.mult) { const ms = S.mults[S.sym] || []; if (ms.length && ms.indexOf(S.mult) < 0) S.mult = ms[0]; $('trMults').innerHTML = ms.map(x => `<button type="button" data-m="${x}" class="${x === S.mult ? 'on' : ''}">×${x}</button>`).join('') || '<span class="tr-empty">…</span>'; }
    document.querySelectorAll('#trBuy .tr-b').forEach((b, i) => { b.querySelector('b').textContent = sideName(i, S.digit); });
    renderProps(); try { paintAll(); } catch (_) { }
  }
  const clampDur = () => { const r = TYPES[S.type].units && TYPES[S.type].units[S.unit]; if (r) S.dur = Math.min(r[1], Math.max(r[0], Math.round(+S.dur || r[0]))); };
  $('trTypes').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.type = b.dataset.t; const T0 = TYPES[S.type]; if (T0.def) { S.dur = T0.def[0]; S.unit = T0.def[1]; } if (T0.digit != null && S.type === 'ou' && (S.digit < 1 || S.digit > 8)) S.digit = 5; S.props = {}; sync(); try { b.scrollIntoView({ inline: 'nearest', block: 'nearest' }); } catch (_) { } refresh(true); });
  $('trStakeChips').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.stake = +b.dataset.s; sync(); refresh(true); });
  $('trStake').addEventListener('input', e => { const v = +String(e.target.value).replace(',', '.'); if (v > 0) { S.stake = r2(v); stakeChips(); refresh(); } });
  $('trUnit').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.unit = b.dataset.u; const r = TYPES[S.type].units[S.unit]; S.dur = r[0] === 15 ? 15 : r[0] === 5 ? 5 : S.unit === 'm' ? 1 : 5; sync(); refresh(true); });
  $('trDur').addEventListener('change', e => { S.dur = +e.target.value; clampDur(); e.target.value = S.dur; refresh(true); });
  const normBar = raw => { let v = String(raw == null ? '' : raw).replace(/[\u2212\u2012\u2013\u2014\u2015\uFE58\uFE63\uFF0D]/g, '-').replace(/,/g, '.').replace(/\s+/g, ''); if (!v) return ''; const neg = v[0] === '-'; v = v.replace(/[+-]/g, ''); return v ? (neg ? '-' : '+') + v : ''; };
  const setBar = v => { S.barrier = normBar(v) || TYPES.hl.barrier; $('trBar').value = S.barrier; refresh(true); };
  $('trBar').addEventListener('change', e => setBar(e.target.value));
  $('trBar').addEventListener('input', e => { if (/[-\u2212\u2012\u2013\u2014\uFF0D]/.test(e.target.value) && /\d/.test(e.target.value)) { const n = normBar(e.target.value); if (n && n !== S.barrier) { S.barrier = n; refresh(true); } } });
  $('trBar').addEventListener('blur', e => { e.target.value = S.barrier; });
  $('trBarSign').addEventListener('click', () => { const n = normBar($('trBar').value) || S.barrier || TYPES.hl.barrier; setBar(n[0] === '-' ? '+' + n.slice(1) : '-' + n.slice(1)); });
  $('trDigits').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.digit = +b.dataset.d; sync(); refresh(true); });
  $('trMults').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.mult = +b.dataset.m; sync(); refresh(true); });
  ['trTP', 'trSL'].forEach(id => $(id).addEventListener('change', e => { const v = +String(e.target.value).replace(',', '.'); e.target.value = v > 0 ? r2(v) : ''; S[id === 'trTP' ? 'tp' : 'sl'] = v > 0 ? r2(v) : ''; refresh(true); }));
  symSel.addEventListener('change', () => { S.sym = symSel.value; S.props = {}; refresh(true); tickOpen(); });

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
      if (S.confirm !== i) { b.classList.remove('sure'); b.querySelector('b').textContent = sideName(i, S.digit); }
      if (!p) { sm.textContent = '—'; b.disabled = S.busy; return; }
      if (p.error) { sm.textContent = p.error.length > 28 ? 'Not available' : p.error; b.disabled = true; return; }
      b.disabled = S.busy;
      if (T0.mult) { const so = p.limit_order && p.limit_order.stop_out; sm.textContent = '×' + S.mult + (so ? ' · out ' + so.value : ''); }
      else { const ask = +p.ask_price, pay = +p.payout; sm.textContent = '$' + pay.toFixed(2) + ' · ' + Math.round((pay - ask) / ask * 100) + '%'; }
    });
  }
  setInterval(() => { if (S.visible && !S.busy && !document.hidden) propose(); sync0(); }, 4000);
  let lastMode = pillMode(); function sync0() { const m = pillMode(); if (m !== lastMode) { lastMode = m; S.props = {}; sync(); if (S.visible) refresh(true); } }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && S.visible) { refresh(true); tickOpen(); } });

  /* ---------- buy / open contracts / sell ---------- */
  $('trBuy').addEventListener('click', async e => {
    const b = e.target.closest('.tr-b'); if (!b || b.disabled || S.busy) return; const i = +b.dataset.i, T0 = TYPES[S.type], mode = pillMode();
    if (mode === 'real' && S.confirm !== i) { // Real: one more tap to confirm
      S.confirm = i; b.classList.add('sure'); b.querySelector('b').textContent = 'Confirm ' + sideName(i, S.digit);
      clearTimeout(S.cT); S.cT = setTimeout(() => { S.confirm = null; renderProps(); }, 3000); return;
    }
    S.confirm = null; clearTimeout(S.cT);
    if (+S.stake < (T0.min || 0.35)) { setMsg('Minimum stake $' + (T0.min || 0.35), true); return; }
    S.busy = true; renderProps(); setMsg('Buying…');
    try {
      const q = req(i), pr = (await send(q)).proposal;
      if (pillMode() !== mode) throw new Error('Account changed');
      const r = await send({ buy: pr.id, price: +pr.ask_price });
      const c = { id: r.buy.contract_id, mode, name: sideName(i, q.barrier != null ? q.barrier : S.digit), type: S.type, sym: S.sym, symName: symSel.options[symSel.selectedIndex] ? symSel.options[symSel.selectedIndex].text : S.sym, stake: +r.buy.buy_price, pl: 0, done: false, sellable: false, t: Date.now() };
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
      if (!c.done) { c.done = true; if (c.sub) send({ forget: c.sub }).catch(() => { }); addHist({ t: Date.now(), name: c.name, kind: TYPES[c.type] ? TYPES[c.type].name : '', sym: c.symName, stake: c.stake, pl: r2(c.pl), res: c.status === 'sold' ? 'Sold' : c.pl >= 0 ? 'Won' : 'Lost', mode: c.mode });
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
  function addHist(h) { const l = hist(); l.unshift(h); try { localStorage.setItem(HK, JSON.stringify(l.slice(0, 100))); } catch (e) { } renderHist(); }
  const hm = t => { const d = new Date(t), p = n => String(n).padStart(2, '0'); return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds()); };
  function renderHist() {
    const l = hist(), el = $('trHist'); $('trClr').hidden = !l.length;
    el.innerHTML = l.length ? l.map(h => { const res = h.res || (h.pl >= 0 ? 'Won' : 'Lost'), cl = h.pl >= 0 ? 'up' : 'dn';
      return `<div class="tr-hr"><span class="tm">${hm(h.t)}</span><span class="ct">${esc(h.name)} <small>· ${esc(h.sym)}${h.mode === 'real' ? ' · REAL' : ''}</small></span><span class="pl ${cl}">${h.pl >= 0 ? '+' : ''}${money(h.pl)}</span>
        <span></span><span class="sub">${h.kind ? esc(h.kind) + ' · ' : ''}Stake ${money(h.stake)}</span><span class="rs ${cl}">${res}</span></div>`; }).join('') : '<div class="tr-empty">No trades yet</div>';
    el.scrollTop = 0;
  }
  $('trClr').addEventListener('click', e => { const b = e.currentTarget;
    if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Clear all?'; clearTimeout(b._t); b._t = setTimeout(() => { b.classList.remove('sure'); b.textContent = 'Clear'; }, 3000); return; }
    clearTimeout(b._t); b.classList.remove('sure'); b.textContent = 'Clear'; try { localStorage.removeItem(HK); } catch (_) { } renderHist(); });

  /* ---------- live ticks: mini chart + analyzer (same digit rule as Home: last digit of the quote at pip size) ---------- */
  const TK = { ws: null, gen: 0, q: [], pip: 2, sym: null };
  S.n = +localStorage.getItem('an.trade.n') || 50;
  function tickOpen() {
    if (!S.visible || !S.sym) return; if (TK.ws && TK.sym === S.sym && TK.ws.readyState <= 1) return;
    const my = ++TK.gen; TK.sym = S.sym; TK.q = []; CD.c = []; CD.sub = null; paintAll();
    if (TK.ws) try { TK.ws.onclose = null; TK.ws.close(); } catch (e) { }
    const w = TK.ws = new WebSocket('wss://api.derivws.com/trading/v1/options/ws/public');
    w.onopen = () => { w.send(JSON.stringify({ ticks_history: S.sym, style: 'ticks', count: 200, end: 'latest', req_id: 1 })); w.send(JSON.stringify({ ticks: S.sym, subscribe: 1, req_id: 2 })); CD.sub = null; candleReq(); };
    w.onmessage = e => { if (my !== TK.gen) return; let m; try { m = JSON.parse(e.data); } catch (_) { return; }
      if (candleMsg(m)) return;
      if (m.pip_size != null) TK.pip = +m.pip_size;
      if (m.history && m.history.prices) { TK.q = m.history.prices.map((p, i) => ({ t: +m.history.times[i], q: +p })); paintAll(); }
      else if (m.tick) { if (m.tick.pip_size != null) TK.pip = +m.tick.pip_size; const t = +m.tick.epoch; if (!TK.q.length || t > TK.q[TK.q.length - 1].t) { TK.q.push({ t, q: +m.tick.quote }); if (TK.q.length > 400) TK.q.shift(); paintAll(); } } };
    w.onclose = () => { if (my === TK.gen) { TK.ws = null; setTimeout(() => { if (my === TK.gen && S.visible) tickOpen(); }, 3000); } };
  }

  /* ---------- candles (v5.13.0): same public socket, ticks_history style:candles + subscribe, follows the picked market ---------- */
  const CD = { g: +localStorage.getItem('an.trade.tf'), c: [], req: 0, sub: null, ema: localStorage.getItem('an.trade.ema') === '1', vc: 0, rid: 100 };
  if (![0, 60, 300, 900, 3600].includes(CD.g) || localStorage.getItem('an.trade.tf') == null) CD.g = 60;
  const emaSeries = (c, n) => { const o = new Array(c.length).fill(null); if (c.length < n) return o; const k = 2 / (n + 1); let e = 0; for (let i = 0; i < n; i++) e += c[i].c; e /= n; o[n - 1] = e; for (let i = n; i < c.length; i++) { e = c[i].c * k + e * (1 - k); o[i] = e; } return o; };
  function candleReq() {
    const w = TK.ws; if (!w || w.readyState !== 1 || !S.sym) return;
    if (CD.sub) { try { w.send(JSON.stringify({ forget: CD.sub })); } catch (e) { } CD.sub = null; }
    CD.c = []; CD.req = 0; if (!CD.g) { paintAll(); return; }
    CD.req = ++CD.rid; CD.sym = S.sym;
    w.send(JSON.stringify({ ticks_history: S.sym, style: 'candles', granularity: CD.g, count: 120, end: 'latest', subscribe: 1, req_id: CD.req })); paintAll();
  }
  function candleMsg(m) {
    if (m.msg_type === 'candles' || m.ohlc) {
      const id = (m.subscription && m.subscription.id) || (m.ohlc && m.ohlc.id);
      if (m.req_id !== CD.req) { if (id && id !== CD.sub && m.msg_type === 'candles' && TK.ws) try { TK.ws.send(JSON.stringify({ forget: id })); } catch (e) { } return true; }
      if (m.msg_type === 'candles' && m.candles) { if (id) CD.sub = id; if (m.pip_size != null) TK.pip = +m.pip_size; CD.c = m.candles.map(k => ({ t: +k.epoch, o: +k.open, h: +k.high, l: +k.low, c: +k.close })); paintAll(); }
      else if (m.ohlc) { const k = m.ohlc; if (id) CD.sub = id; if (+k.granularity !== CD.g) return true; if (k.pip_size != null) TK.pip = +k.pip_size; const o = { t: +k.open_time, o: +k.open, h: +k.high, l: +k.low, c: +k.close }, l = CD.c[CD.c.length - 1];
        if (l && l.t === o.t) CD.c[CD.c.length - 1] = o; else if (!l || o.t > l.t) { CD.c.push(o); if (CD.c.length > 300) CD.c.shift(); } paintAll(); }
      return true;
    }
    return false;
  }
  const syncTb = () => { document.querySelectorAll('#trTf button').forEach(b => b.classList.toggle('on', +b.dataset.g === CD.g)); const e = $('trEma'); e.hidden = !CD.g; e.classList.toggle('on', CD.ema); };
  $('trTf').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; CD.g = +b.dataset.g; localStorage.setItem('an.trade.tf', CD.g); CD.vc = 0; syncTb(); candleReq(); });
  $('trEma').addEventListener('click', () => { CD.ema = !CD.ema; localStorage.setItem('an.trade.ema', CD.ema ? '1' : '0'); syncTb(); paintAll(); });
  syncTb();
  function paintCandles(x, w, h, P) {
    const vis = Math.max(15, Math.min(120, CD.vc || 60)), all = CD.c, a0 = Math.max(0, all.length - vis), cs = all.slice(a0); x.font = '600 10px system-ui, sans-serif';
    if (cs.length < 2) { x.fillStyle = P.axis; x.fillText('Loading candles…', 10, 20); return; }
    const last = cs[cs.length - 1], TF = '700 10.5px system-ui, sans-serif'; let lo = Infinity, hi = -Infinity; for (const k of cs) { lo = Math.min(lo, k.l); hi = Math.max(hi, k.h); }
    x.font = TF; const tw = Math.ceil(Math.max(x.measureText(hi.toFixed(TK.pip)).width, x.measureText(lo.toFixed(TK.pip)).width, x.measureText(last.c.toFixed(TK.pip)).width)) + 14;
    const gut = tw + 12, pad = { l: 8, r: gut, t: 10, b: 10 }, pw = w - pad.l - pad.r - 4, ph = h - pad.t - pad.b, sl = pw / cs.length;
    const sp = (hi - lo) || Math.abs(hi) * 1e-5 || 1; lo -= sp * 0.08; hi += sp * 0.08;
    const X = i => pad.l + (i + 0.5) * sl, Y = v => pad.t + (hi - v) / (hi - lo) * ph, gx = w - gut + 6, bw = Math.max(1, Math.min(14, Math.round(sl * 0.68)));
    x.strokeStyle = P.grid; x.lineWidth = 1; x.fillStyle = P.axis; x.font = '600 10px system-ui, sans-serif';
    for (let q = 0; q <= 2; q++) { const v = lo + (hi - lo) * (0.2 + q * 0.3), y = Math.round(Y(v)) + 0.5; x.beginPath(); x.moveTo(pad.l, y); x.lineTo(w - gut, y); x.stroke(); if (Math.abs(y - Y(last.c)) > 16) x.fillText(v.toFixed(TK.pip), gx + 7, y + 3.5); }
    x.save(); x.beginPath(); x.rect(0, 0, w - gut, h); x.clip();
    cs.forEach((k, i) => { const up = k.c >= k.o, cx = Math.round(X(i)) + 0.5, yo = Y(k.o), yc = Y(k.c); x.strokeStyle = x.fillStyle = up ? P.up : P.dn; x.lineWidth = 1;
      x.beginPath(); x.moveTo(cx, Y(k.h)); x.lineTo(cx, Y(k.l)); x.stroke(); x.fillRect(Math.round(cx - bw / 2), Math.min(yo, yc), bw, Math.max(1, Math.abs(yc - yo))); });
    if (CD.ema) [[20, P.e1], [50, P.e2]].forEach(([n, col]) => { const e = emaSeries(all, n).slice(a0); x.beginPath(); let st = false; e.forEach((v, i) => { if (v == null) return; st ? x.lineTo(X(i), Y(v)) : x.moveTo(X(i), Y(v)); st = true; }); x.strokeStyle = col; x.lineWidth = 1.2; x.lineJoin = 'round'; x.stroke(); });
    const ly = Y(last.c), up = last.c >= last.o;
    x.strokeStyle = up ? P.up : P.dn; x.globalAlpha = .7; x.setLineDash([2, 3]); x.beginPath(); x.moveTo(X(cs.length - 1), Math.round(ly) + 0.5); x.lineTo(w - gut, Math.round(ly) + 0.5); x.stroke(); x.setLineDash([]); x.globalAlpha = 1; x.restore();
    const ty = Math.max(4, Math.min(h - 22, ly - 9));
    x.fillStyle = up ? P.up : P.dn; x.beginPath(); x.roundRect ? x.roundRect(gx, ty, tw, 18, 5) : x.rect(gx, ty, tw, 18); x.fill();
    x.fillStyle = P.cand; x.font = TF; x.fillText(last.c.toFixed(TK.pip), gx + 7, ty + 13);
    $('trSpot').textContent = last.c.toFixed(TK.pip);
  }
  const digit = q => { const s = Number(q).toFixed(TK.pip); return +s.charAt(s.length - 1); };
  let pr = 0; function paintAll() { if (pr) return; pr = requestAnimationFrame(() => { pr = 0; if (!S.visible) return; paintChart(); renderAn(); }); }
  function paintChart() {
    const cv = $('trChart'), wr = cv.parentNode, dpr = window.devicePixelRatio || 1, w = wr.clientWidth, h = wr.clientHeight; if (!w || !h) return;
    cv.width = Math.floor(w * dpr); cv.height = Math.floor(h * dpr); const x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, w, h);
    const L = document.body.classList.contains('theme-light'), P = L ? { grid: '#e2e8f0', axis: '#64748b', line: '#0f172a', up: '#0f9f6e', dn: '#e11d48', tag: '#0f172a', tagT: '#fff', fill: '15,23,42', cand: '#fff', e1: '#0284c7', e2: '#7c3aed' } : { grid: '#1e2a3d', axis: '#6b7c93', line: '#f4f7fb', up: '#2ee59d', dn: '#ff5c6c', tag: '#f4f7fb', tagT: '#0b1220', fill: '244,247,251', cand: '#04140d', e1: '#38bdf8', e2: '#a78bfa' };
    if (CD.g) return paintCandles(x, w, h, P);
    const pts = TK.q.slice(-(TK.vt || Math.max(S.n, 50))); x.font = '600 10px system-ui, sans-serif';
    if (pts.length < 2) { x.fillStyle = P.axis; x.fillText('Waiting for ticks…', 10, 20); return; }
    // fixed right gutter sized to the widest price text, so the live tag never clips; 12% headroom top and bottom
    const a = pts[pts.length - 1], b = pts[pts.length - 2], TF = '700 10.5px system-ui, sans-serif';
    let lo = Infinity, hi = -Infinity; for (const p of pts) { lo = Math.min(lo, p.q); hi = Math.max(hi, p.q); }
    x.font = TF; const tw = Math.ceil(Math.max(x.measureText(hi.toFixed(TK.pip)).width, x.measureText(lo.toFixed(TK.pip)).width, x.measureText(a.q.toFixed(TK.pip)).width)) + 14;
    const gut = tw + 12, pad = { l: 10, r: gut, t: 14, b: 14 }, pw = w - pad.l - pad.r - 6, ph = h - pad.t - pad.b;
    const sp = (hi - lo) || Math.abs(hi) * 1e-5 || 1; lo -= sp * 0.12; hi += sp * 0.12;
    const X = i => pad.l + i / (pts.length - 1) * pw, Y = v => pad.t + (hi - v) / (hi - lo) * ph, gx = w - gut + 6; // gx: left edge of the tag / labels
    x.strokeStyle = P.grid; x.lineWidth = 1; x.fillStyle = P.axis; x.font = '600 10px system-ui, sans-serif';
    for (let k = 0; k <= 2; k++) { const v = lo + (hi - lo) * (0.2 + k * 0.3), y = Math.round(Y(v)) + 0.5; x.beginPath(); x.moveTo(pad.l, y); x.lineTo(w - gut, y); x.stroke(); if (Math.abs(y - Y(a.q)) > 16) x.fillText(v.toFixed(TK.pip), gx + 7, y + 3.5); } // skip a label the live tag would cover
    x.save(); x.beginPath(); x.rect(0, 0, w - gut, h); x.clip();
    const g = x.createLinearGradient(0, pad.t, 0, h); g.addColorStop(0, `rgba(${P.fill},.16)`); g.addColorStop(1, `rgba(${P.fill},0)`);
    x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(X(i), Y(p.q)) : x.moveTo(X(i), Y(p.q))); x.lineTo(X(pts.length - 1), h); x.lineTo(X(0), h); x.closePath(); x.fillStyle = g; x.fill();
    x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(X(i), Y(p.q)) : x.moveTo(X(i), Y(p.q))); x.strokeStyle = P.line; x.lineWidth = 1.5; x.lineJoin = 'round'; x.stroke();
    const ly = Y(a.q), lx = X(pts.length - 1);
    x.strokeStyle = P.axis; x.globalAlpha = .5; x.setLineDash([2, 3]); x.beginPath(); x.moveTo(lx, Math.round(ly) + 0.5); x.lineTo(w - gut, Math.round(ly) + 0.5); x.stroke(); x.setLineDash([]); x.globalAlpha = 1;
    x.fillStyle = a.q >= b.q ? P.up : P.dn; x.beginPath(); x.arc(lx, ly, 3.2, 0, 7); x.fill(); x.restore();
    const ty = Math.max(4, Math.min(h - 22, ly - 9));
    x.fillStyle = P.tag; x.beginPath(); x.roundRect ? x.roundRect(gx, ty, tw, 18, 5) : x.rect(gx, ty, tw, 18); x.fill();
    x.fillStyle = P.tagT; x.font = TF; x.fillText(a.q.toFixed(TK.pip), gx + 7, ty + 13);
    $('trSpot').textContent = a.q.toFixed(TK.pip);
  }
  const pct = (k, n) => n ? Math.round(k / n * 100) : 0;
  function renderAn() {
    const el = $('trAn'), q = TK.q.slice(-(S.n + 1)), n = Math.max(0, q.length - 1), t = S.type;
    document.querySelectorAll('#trN button').forEach(b => b.classList.toggle('on', +b.dataset.n === S.n));
    $('trAnT').textContent = 'Last ' + S.n + ' ticks';
    if (n < 5) { el.innerHTML = '<div class="tr-empty">…</div>'; return; }
    const ds = q.slice(1).map(p => digit(p.q)), mv = q.slice(1).map((p, i) => Math.sign(p.q - q[i].q));
    const split = (a, b, la, lb, pa, pb) => `<div class="tr-split"><span class="u">${la} ${pa}%<small>${a}</small></span><span class="d"><small>${b}</small>${lb} ${pb}%</span></div><div class="tr-bar"><i style="width:${pa}%"></i><b></b></div>`;
    if (t === 'rf' || t === 'hl') {
      const u = mv.filter(v => v > 0).length, d = mv.filter(v => v < 0).length;
      el.innerHTML = split(u, d, t === 'rf' ? 'Rise' : 'Up', t === 'rf' ? 'Fall' : 'Down', pct(u, u + d), u + d ? 100 - pct(u, u + d) : 0)
        + `<div class="tr-dots">${mv.slice(-20).map(v => `<i class="${v > 0 ? 'u' : v < 0 ? 'd' : 'z'}"></i>`).join('')}</div>`;
    } else if (t === 'eo') {
      const e = ds.filter(v => v % 2 === 0).length, o = n - e;
      el.innerHTML = split(e, o, 'Even', 'Odd', pct(e, n), 100 - pct(e, n)) + `<div class="tr-dots">${ds.slice(-20).map(v => `<i class="${v % 2 ? 'd' : 'u'}">${v % 2 ? 'O' : 'E'}</i>`).join('')}</div>`;
    } else if (t === 'ou' || t === 'md') {
      const f = Array(10).fill(0); ds.forEach(v => f[v]++); const mx = Math.max(...f), mn = Math.min(...f), sel = S.digit;
      const bars = `<div class="tr-dg">${f.map((c, d) => { const cls = d === sel ? 'sel' : t === 'md' && c === mx ? 'hi' : t === 'md' && c === mn ? 'lo' : t === 'ou' && d === sel ? 'sel' : '';
        return `<div class="${cls}"><span style="height:${mx ? Math.max(4, c / mx * 34) : 2}px"></span><em>${pct(c, n)}%</em><b>${d}</b></div>`; }).join('')}</div>`;
      if (t === 'ou') { const ov = ds.filter(v => v > sel).length, un = ds.filter(v => v < sel).length; el.innerHTML = split(ov, un, 'Over ' + sel, 'Under ' + sel, pct(ov, n), pct(un, n)).replace('<div class="tr-bar"><i style', '<div class="tr-bar" style="margin-bottom:8px"><i style') + bars; }
      else { const most = f.indexOf(mx), least = f.indexOf(mn); el.innerHTML = `<div class="tr-split"><span class="u">Most ${most} · ${pct(mx, n)}%</span><span style="color:var(--ap-gold,#d97706)">${sel} · ${pct(f[sel], n)}%</span><span class="d">Least ${least} · ${pct(mn, n)}%</span></div>` + bars; }
    } else {
      const chg = q[q.length - 1].q - q[0].q, up = mv.filter(v => v > 0).length, abs = q.slice(1).reduce((s0, p, i) => s0 + Math.abs(p.q - q[i].q), 0) / n;
      const eff = abs ? Math.abs(chg) / (abs * n) : 0, trend = eff < 0.15 ? 'Choppy' : chg > 0 ? 'Up' : 'Down';
      el.innerHTML = `<div class="tr-ms"><div>Trend<b class="${trend === 'Up' ? 'u' : trend === 'Down' ? 'd' : ''}">${trend}</b></div><div>Change<b class="${chg >= 0 ? 'u' : 'd'}">${chg >= 0 ? '+' : ''}${(chg / q[0].q * 100).toFixed(3)}%</b></div><div>Avg move<b>${abs.toFixed(TK.pip)}</b></div></div>`
        + `<div class="tr-dots">${mv.slice(-20).map(v => `<i class="${v > 0 ? 'u' : v < 0 ? 'd' : 'z'}"></i>`).join('')}</div>`;
    }
  }
  $('trN').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.n = +b.dataset.n; localStorage.setItem('an.trade.n', S.n); paintAll(); });
  { // mini chart: pinch (plot or price axis) = fewer/more ticks; double-tap = reset
    const cv = $('trChart'), dd = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY); let pz = null, lt = 0;
    cv.addEventListener('touchstart', e => { if (e.touches.length === 2) { pz = { d: dd(e.touches), vt: CD.g ? (CD.vc || 60) : (TK.vt || Math.max(S.n, 50)) }; e.preventDefault(); } }, { passive: false });
    cv.addEventListener('touchmove', e => { if (pz && e.touches.length === 2) { e.preventDefault(); const v = Math.round(pz.vt * pz.d / dd(e.touches)); if (CD.g) CD.vc = Math.max(15, Math.min(120, v)); else TK.vt = Math.max(15, Math.min(400, v)); paintAll(); } }, { passive: false });
    cv.addEventListener('touchend', e => { if (pz) { if (!e.touches.length) pz = null; return; } if (e.changedTouches.length === 1 && !e.touches.length) { const n = Date.now(); if (n - lt < 320) { TK.vt = 0; CD.vc = 0; paintAll(); lt = 0; } else lt = n; } });
    cv.addEventListener('dblclick', () => { TK.vt = 0; CD.vc = 0; paintAll(); });
    ['gesturestart', 'gesturechange', 'gestureend'].forEach(n => cv.parentNode.addEventListener(n, e => e.preventDefault(), { passive: false }));
  }
  window.addEventListener('resize', paintAll);
  new MutationObserver(paintAll).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  renderHist(); sync();
  const VER = '5.13.1', vn = v => String(v || '0').split('.').reduce((a, x) => a * 1000 + (+x || 0), 0);
  const setV = () => { try { const m = document.querySelector('meta[name=app-version]'); if (m && vn(VER) > vn(m.content)) m.content = VER; } catch (e) { } }; // only ever raise it
  setV(); [1500, 5000, 10000, 15000].forEach(t => setTimeout(setV, t));
  try { const mv = document.querySelector('meta[name=app-version]'); if (mv) new MutationObserver(setV).observe(mv, { attributes: true, attributeFilter: ['content'] }); } catch (e) { }
  window.AnalyzerTrade = { show: showTrade, state: S };
  // Charts page (v5.12.12) — see charts.js
  if (!window.__anCharts) { const c = document.createElement('script'); c.src = './charts.js?v=9'; document.body.appendChild(c); }
})();
