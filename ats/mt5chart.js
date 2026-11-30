/* Deriv Analyzer · MT5 chart (v5.12.4): V25 (1s) candles in an MT5 style, with open-trade boxes (entry / TP / SL / live P/L). */
(() => {
  'use strict';
  if (window.__anMt5Chart) return; window.__anMt5Chart = 1;
  const $ = id => document.getElementById(id);
  const menu = $('appMenu'), anchor = $('viewCharts') || $('viewAi') || $('viewBots'); if (!menu || !anchor) return;
  const WS = 'wss://api.derivws.com/trading/v1/options/ws/public';
  const SYM = '1HZ25V', SYM_NAME = 'V25 (1s)';
  const TFS = [['M1', 60], ['M5', 300], ['M15', 900], ['M30', 1800], ['H1', 3600], ['H4', 14400], ['D1', 86400]];
  const S = { tf: localStorage.getItem('an.mt5.tf') || 'M5', ideas: localStorage.getItem('an.mt5.ideas') === '1', c: [], visible: false, pip: 2, pos: [], deals: [], acc: null, sym: null, err: '', exits: [] };
  const light = () => document.body.classList.contains('theme-light');
  const pal = () => light()
    ? { bg: '#ffffff', grid: '#d8d8d8', axis: '#555555', up: '#00a651', dn: '#e03636', wick: '#1a1a1a', tagBg: '#1a1a1a', tagTx: '#fff', sup: '0,166,81', res: '224,54,54', fib: '#c88700', txt: '#1a1a1a', cdBg: '#ececec', cdTx: '#333', cdHot: '#fff', entry: '#3a3a3a', entryTx: '#fff', tpBg: '0,166,81', slBg: '176,40,40', liveUp: '0,166,81', liveDn: '224,54,54' }
    : { bg: '#0e1621', grid: '#1e2a3d', axis: '#6b7c93', up: '#2ee59d', dn: '#ff5c6c', wick: '#8aa0b8', tagBg: '#f4f7fb', tagTx: '#0b1220', sup: '46,229,157', res: '255,92,108', fib: '#fbbf24', txt: '#e8edf5', cdBg: '#253246', cdTx: '#c9d4e3', cdHot: '#0b1220', entry: '#2a3344', entryTx: '#e8edf5', tpBg: '46,229,157', slBg: '176,50,60', liveUp: '46,229,157', liveDn: '255,92,108' };
  const fx = v => v == null || !isFinite(v) ? '—' : (+v).toFixed(S.pip);
  const money = (v, sign) => { if (v == null || !isFinite(+v)) return '—'; const n = +v, s = n > 0 && sign ? '+' : n < 0 ? '-' : (sign ? '+' : ''); return s + '$' + Math.abs(n).toFixed(2); };
  const r2 = x => Math.round((+x + 1e-9) * 100) / 100;
  const ptsOf = (a, b) => { const pt = (S.sym && +S.sym.point) || Math.pow(10, -S.pip); return Math.round(Math.abs((+a) - (+b)) / pt); };
  const fmtPts = n => !isFinite(n) ? '—' : Math.abs(n) >= 1000 ? Math.round(n).toLocaleString('en-US') : String(Math.round(n));

  let coreP = null;
  const core = () => window.V25Core ? Promise.resolve(window.V25Core) : (coreP = coreP || new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = './shared/core.js'; s.onload = () => res(window.V25Core); s.onerror = () => { coreP = null; rej(new Error('core')); }; document.head.appendChild(s); }));
  function swingFib(candles, C) {
    if (!candles || candles.length < 20 || !C) return null;
    const { hi, lo } = C.pivots(candles, 3, 3);
    let high, low, dir;
    if (hi.length && lo.length) { const lastH = hi[hi.length - 1], lastL = lo[lo.length - 1]; high = lastH.price; low = lastL.price; dir = lastH.i > lastL.i ? 'up' : 'down'; }
    else {
      let hI = 0, lI = 0; for (let i = 1; i < candles.length; i++) { if (+candles[i].high >= +candles[hI].high) hI = i; if (+candles[i].low <= +candles[lI].low) lI = i; }
      high = +candles[hI].high; low = +candles[lI].low; dir = hI > lI ? 'up' : 'down';
    }
    const range = high - low; if (!(range > 0)) return null;
    const retr = r => dir === 'up' ? high - range * r : low + range * r;
    return { dir, high, low, r618: retr(0.618), r786: retr(0.786) };
  }

  const get = k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
  const base = () => (get('ats.server.url') || 'https://ats.2-29-170-227.sslip.io').replace(/\/+$/, '');
  async function api(method, p) {
    const key = get('ats.server.key'); if (!key) throw new Error('Sign in first');
    const r = await fetch(base() + p, { method, cache: 'no-store', headers: { Authorization: 'Bearer ' + key } });
    const d = await r.json().catch(() => null); if (!r.ok || !d || d.ok === false) throw new Error((d && d.error) || ('Server ' + r.status)); return d;
  }

  /* ---------- view ---------- */
  const view = document.createElement('div'); view.className = 'view'; view.id = 'viewMt5Chart'; view.hidden = true;
  view.innerHTML = `
    <div class="page-head"><button type="button" class="menu-btn" id="menuBtnMt5c" aria-label="Open menu">☰</button><h1 class="page-title">MT5 <small id="m5cSym">${SYM_NAME}</small></h1></div>
    <div class="m5c-strip" id="m5cStrip"><span class="m5c-k">Bal <b id="m5cBal">—</b></span><span class="m5c-k">Eq <b id="m5cEq">—</b></span><span class="m5c-k">P/L <b id="m5cPl">—</b></span><span class="m5c-badge" id="m5cBadge"></span></div>
    <div class="m5c-bar"><div class="m5c-tfs" id="m5cTfs">${TFS.map(t => `<button type="button" data-tf="${t[0]}">${t[0]}</button>`).join('')}</div><span class="m5c-px" id="m5cPx">—</span><button type="button" class="m5c-bulb" id="m5cBulb" aria-label="Ideas" title="Ideas"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3z"/></svg></button></div>
    <div class="m5c-wrap" id="m5cWrap"><canvas id="m5cCanvas"></canvas><button type="button" class="m5c-live" id="m5cLive" aria-label="Back to live" hidden><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h13M13 6l6 6-6 6"/></svg></button></div>
    <div class="m5c-idea" id="m5cIdea" hidden></div>`;
  anchor.parentNode.insertBefore(view, anchor.nextSibling);
  const st = document.createElement('style');
  st.textContent = `
#viewMt5Chart .page-title{color:var(--text)!important;display:flex;align-items:baseline;gap:8px}#viewMt5Chart .page-title small{font-size:12px;font-weight:600;color:var(--muted)}
.m5c-strip{display:flex;align-items:center;gap:10px;margin:0 0 8px;padding:7px 10px;border-radius:12px;border:1px solid var(--line);background:var(--bg2);font-variant-numeric:tabular-nums;min-width:0;overflow:hidden}
.m5c-k{font-size:11.5px;color:var(--muted);font-weight:600;white-space:nowrap}.m5c-k b{color:var(--text);font-weight:800;font-size:13px;margin-left:3px}
.m5c-k b.up{color:var(--green)}.m5c-k b.dn{color:var(--red)}
.m5c-badge{margin-left:auto;height:18px;padding:0 7px;border-radius:999px;background:var(--bg3);color:var(--muted);font-size:10px;font-weight:800;letter-spacing:.06em;display:inline-flex;align-items:center}
.m5c-badge.real{background:var(--ap-gold-bg,rgba(251,191,36,.13));color:var(--ap-gold,#fbbf24)}.m5c-badge.off{opacity:.7}
.m5c-bar{display:flex;gap:6px;align-items:center;margin-bottom:8px;min-width:0}
.m5c-tfs{display:flex;gap:4px;align-items:center;flex:1;min-width:0;overflow-x:auto;-webkit-overflow-scrolling:touch;scrollbar-width:none}.m5c-tfs::-webkit-scrollbar{display:none}
.m5c-tfs button{height:26px;padding:0 8px;border-radius:999px;border:1px solid var(--line);background:var(--bg2);color:var(--text2);font-family:inherit;font-size:11.5px;font-weight:700;cursor:pointer;flex:none}
.m5c-tfs button.on{background:var(--green-bg);border-color:var(--green);color:var(--green)}
.m5c-px{font-size:13.5px;font-weight:800;color:var(--text);font-variant-numeric:tabular-nums;flex:none}
.m5c-bulb{flex:none;width:26px;height:26px;border-radius:8px;border:1px solid var(--line);background:var(--bg2);color:var(--muted);display:grid;place-items:center;cursor:pointer}
.m5c-bulb.on{color:var(--ap-gold,#fbbf24);border-color:var(--ap-gold,#fbbf24);background:rgba(251,191,36,.12)}
.m5c-wrap{position:relative;height:min(68vh,560px);background:var(--bg2);border:1px solid var(--line);border-radius:16px;overflow:hidden;touch-action:none}
body.theme-light .m5c-wrap{background:#fff}
body.theme-dark .m5c-wrap{background:#0e1621}
.m5c-wrap canvas{width:100%;height:100%;display:block;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
.m5c-live{position:absolute;right:80px;bottom:28px;width:28px;height:28px;border-radius:50%;border:1px solid var(--line);background:var(--bg3);color:var(--text);display:grid;place-items:center;box-shadow:0 2px 8px rgba(0,0,0,.18);cursor:pointer}.m5c-live[hidden]{display:none}
.m5c-idea{margin-top:10px;background:var(--bg2);border:1px solid var(--line);border-radius:14px;padding:10px 12px}
.m5c-idea .h{font-size:13px;font-weight:700;color:var(--text);margin-bottom:6px}
.m5c-idea .r{display:flex;justify-content:space-between;gap:8px;padding:5px 0;border-top:1px solid var(--line);font-size:12px;color:var(--text2);font-variant-numeric:tabular-nums}.m5c-idea .r:first-of-type{border-top:0}
.m5c-idea .r b{font-weight:700;color:var(--text)}.m5c-idea .s{color:var(--green)}.m5c-idea .x{color:var(--red)}.m5c-idea .g{color:var(--ap-gold,#d97706)}`;
  document.head.appendChild(st);

  const item = document.createElement('button'); item.type = 'button'; item.className = 'app-menu-item'; item.id = 'menuMt5Chart'; item.textContent = 'MT5';
  const after = $('menuCharts') || $('menuTrade') || menu.querySelector('.app-menu-item[data-view="bots"]');
  (after || menu.firstChild).insertAdjacentElement('afterend', item);
  $('menuBtnMt5c').addEventListener('click', () => { if (typeof openMenu === 'function') openMenu(); });
  const prevShow = window.showView;
  function showMt5() {
    try { if (window.DerivShell) window.DerivShell.closeATS(); } catch (e) { }
    if (typeof prevShow === 'function') prevShow('viewMt5Chart');
    view.hidden = false; view.classList.add('active');
    menu.querySelectorAll('.app-menu-item').forEach(b => b.classList.toggle('active', b === item));
    S.visible = true; syncUI(); load(); poll(true);
  }
  window.showView = function (id) { if (id === 'viewMt5Chart') return showMt5(); hide(); return typeof prevShow === 'function' ? prevShow.apply(this, arguments) : undefined; };
  function hide() { view.hidden = true; view.classList.remove('active'); item.classList.remove('active'); S.visible = false; }
  item.addEventListener('click', () => window.showView('viewMt5Chart'));
  menu.querySelectorAll('.app-menu-item[data-view]').forEach(b => b.addEventListener('click', hide));

  function syncUI() {
    document.querySelectorAll('#m5cTfs button').forEach(b => b.classList.toggle('on', b.dataset.tf === S.tf));
    $('m5cBulb').classList.toggle('on', S.ideas); $('m5cIdea').hidden = !S.ideas;
  }
  $('m5cTfs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.tf = b.dataset.tf; localStorage.setItem('an.mt5.tf', S.tf); syncUI(); load(); });
  $('m5cBulb').addEventListener('click', () => { S.ideas = !S.ideas; localStorage.setItem('an.mt5.ideas', S.ideas ? '1' : '0'); syncUI(); analyze(); draw(); });

  /* ---------- positions ---------- */
  function mockPos() {
    const last = S.c[S.c.length - 1], px = last ? last.close : 946500;
    const g = gran(), back = S.c.length > 24 ? S.c[S.c.length - 19] : last;
    const ep = (back && back.epoch) || Math.floor(Date.now() / 1000) - 18 * g;
    const lots = 0.005, open = +(px - 80).toFixed(2), tp = +(open + 200).toFixed(2), sl = +(open - 600).toFixed(2), price = px;
    const usdPer = lots;
    const profit = r2((price - open) * usdPer);
    return {
      ok: true, mock: true,
      symbol: { name: 'Volatility 25 (1s) Index', digits: 2, point: 0.01, contract_size: 1, bid: px, ask: px + 70, tick_value: 0.01, tick_size: 0.01, min_lot: 0.005, usd_per_1_0_move: 0.005 },
      account: { balance: 9954.33, equity: r2(9954.33 + profit), currency: 'USD', demo: true, server: 'Deriv-Demo', floating: profit },
      positions: [{ ticket: 0, type: 'buy', dir: 'up', symbol: 'Volatility 25 (1s) Index', open_time: ep, open, volume: lots, lots, sl, tp, price, profit, tp_usd: 1, sl_usd: 3, comment: 'ATS up 95%' }],
      deals: [], floating: profit
    };
  }
  const useMock = () => { try { return /(?:^|[?&])mt5mock=1(?:&|$)/.test(location.search) || localStorage.getItem('an.mt5.mock') === '1' || window.__mt5chartMock; } catch (e) { return !!window.__mt5chartMock; } };
  async function pullPos() {
    let d;
    if (useMock()) d = mockPos();
    else {
      try { d = await api('GET', '/api/mt5/positions'); S.err = ''; }
      catch (e) {
        S.err = e.message || 'MT5 off';
        // live GET /api/mt5 fallback if the slim route is not up yet
        try {
          const raw = await api('GET', '/api/mt5'); d = shape(raw); S.err = '';
        } catch (e2) { d = null; }
      }
    }
    if (!d) { paintStrip(); return; }
    const next = d.positions || [];
    const now = Date.now();
    const ids = new Set(next.map(p => String(p.ticket)));
    for (const p of S.pos) {
      if (!ids.has(String(p.ticket))) {
        const deal = (d.deals || []).find(x => String(x.ticket) === String(p.ticket));
        S.exits.push({ ticket: p.ticket, dir: p.dir, open: p.open, close: deal ? +deal.close : +p.price, t: deal ? +deal.close_t : Math.floor(now / 1000), until: now + 2200 });
      }
    }
    S.exits = S.exits.filter(x => x.until > now);
    S.pos = next; S.deals = d.deals || []; S.acc = d.account || null; S.sym = d.symbol || S.sym;
    if (S.sym && +S.sym.digits) S.pip = +S.sym.digits;
    paintStrip(); draw();
  }
  function shape(raw) {
    const ea = (raw && raw.ea) || raw || {}, acc = ea.account || {}, sym = ea.symbol || {}, pos = ea.position;
    const positions = [];
    if (pos && (pos.ticket || pos.open)) positions.push({
      ticket: pos.ticket, type: pos.dir === 'up' ? 'buy' : 'sell', dir: pos.dir, symbol: sym.name || '',
      open_time: pos.opened, open: pos.open, volume: pos.lots, lots: pos.lots, sl: pos.sl || 0, tp: pos.tp || 0,
      price: pos.price, profit: pos.profit, tp_usd: pos.tp_usd, sl_usd: pos.sl_usd, comment: pos.comment || ''
    });
    const deals = (ea.trades || []).slice(0, 20).map(x => ({ ticket: x.pos, type: x.dir === 'up' ? 'buy' : 'sell', dir: x.dir, lots: x.lots, open_t: x.open_t, close_t: x.close_t, open: x.open, close: x.close, profit: x.profit, comment: x.comment || '' }));
    const floating = positions.reduce((s, p) => s + (+p.profit || 0), 0);
    return { ok: true, symbol: sym, account: { balance: acc.balance, equity: acc.equity, currency: acc.currency || 'USD', demo: acc.demo !== false && acc.demo !== 'false', server: acc.server, floating }, positions, deals, floating };
  }
  function paintStrip() {
    const a = S.acc, pl = a && a.floating != null ? +a.floating : (S.pos[0] ? +S.pos[0].profit : null);
    $('m5cBal').textContent = a && a.balance != null ? money(a.balance) : '—';
    $('m5cEq').textContent = a && a.equity != null ? money(a.equity) : '—';
    const plEl = $('m5cPl'); plEl.textContent = pl == null ? '—' : money(pl, true);
    plEl.className = pl > 0 ? 'up' : pl < 0 ? 'dn' : '';
    const b = $('m5cBadge');
    if (S.err && !a) { b.textContent = 'OFF'; b.className = 'm5c-badge off'; }
    else if (a && a.demo === false) { b.textContent = 'REAL'; b.className = 'm5c-badge real'; }
    else { b.textContent = 'DEMO'; b.className = 'm5c-badge'; }
    if (S.sym && S.sym.name) $('m5cSym').textContent = /25 \(1s\)/i.test(S.sym.name) ? SYM_NAME : S.sym.name;
  }
  let pollT = 0;
  function poll(now) {
    clearTimeout(pollT);
    if (!S.visible) return;
    const go = async () => { if (!S.visible || document.hidden) { pollT = setTimeout(() => poll(true), 2000); return; } await pullPos(); pollT = setTimeout(() => poll(true), S.pos.length ? 1500 : 2000); };
    if (now) go(); else pollT = setTimeout(go, 200);
  }

  /* ---------- data: candles + live ticks ---------- */
  let ws = null, gen = 0;
  const gran = () => TFS.find(t => t[0] === S.tf)[1];
  function load() {
    if (!S.visible) return; const my = ++gen; S.off = null; S.offR = 0; S.more = false; S.noMore = false; S.c = []; S.idea = null; draw();
    if (ws) try { ws.onclose = null; ws.close(); } catch (e) { }
    const w = ws = new WebSocket(WS);
    w.onopen = () => { w.send(JSON.stringify({ ticks_history: SYM, style: 'candles', granularity: gran(), count: 150, end: 'latest', req_id: 1 })); w.send(JSON.stringify({ ticks: SYM, subscribe: 1, req_id: 2 })); w.send(JSON.stringify({ time: 1, req_id: 3 })); };
    w.onmessage = e => { if (my !== gen) return; let m; try { m = JSON.parse(e.data); } catch (_) { return; }
      if (m.msg_type === 'time' && +m.time > 0) { const o = +m.time - Date.now() / 1000; if (S.off == null || o > S.off) S.off = o; }
      if (m.candles && m.req_id === 4) { prepend(m.candles); }
      else if (m.candles) { S.c = m.candles.map(c => ({ epoch: +c.epoch, open: +c.open, high: +c.high, low: +c.low, close: +c.close })); S.pip = pipOf(m.candles); analyze(); if (useMock()) pullPos(); draw(); }
      else if (m.tick && S.c.length) onTick(+m.tick.epoch, +m.tick.quote, m.tick.pip_size); };
    w.onclose = () => { if (my === gen && S.visible) setTimeout(() => { if (my === gen && S.visible) load(); }, 3000); };
  }
  function prepend(cs) { S.more = false; const first = S.c.length ? S.c[0].epoch : Infinity;
    const add = cs.map(c => ({ epoch: +c.epoch, open: +c.open, high: +c.high, low: +c.low, close: +c.close })).filter(c => c.epoch < first);
    if (!add.length) { S.noMore = true; return; } S.c = add.concat(S.c); analyze(); draw(); }
  function loadMore() { if (S.more || S.noMore || !ws || ws.readyState !== 1 || !S.c.length) return; S.more = true;
    ws.send(JSON.stringify({ ticks_history: SYM, style: 'candles', granularity: gran(), count: 300, end: S.c[0].epoch - 1, req_id: 4 })); setTimeout(() => { S.more = false; }, 8000); }
  function pipOf(cs) { let d = 2; for (const c of cs.slice(-20)) { const s = String(c.close); const i = s.indexOf('.'); if (i >= 0) d = Math.max(d, s.length - i - 1); } return Math.min(d, 5); }
  let lastAn = 0;
  function onTick(ep, q, pip) {
    { const o = ep - Date.now() / 1000; if (S.off == null || o > S.off) S.off = o; }
    if (pip != null && isFinite(+pip)) S.pip = Math.max(0, Math.min(5, Math.round(-Math.log10(+pip)) || S.pip));
    const g = gran(), open = Math.floor(ep / g) * g, last = S.c[S.c.length - 1];
    if (open > last.epoch) { S.c.push({ epoch: open, open: q, high: q, low: q, close: q }); if (S.c.length > 5000) S.c.shift(); if (S.offR > 0) S.offR++; analyze(); }
    else { last.close = q; last.high = Math.max(last.high, q); last.low = Math.min(last.low, q); if (Date.now() - lastAn > 5000) { lastAn = Date.now(); analyze(); } }
    if (S.pos[0]) S.pos[0].price = q;
    draw();
  }

  /* ---------- ideas ---------- */
  function breakRetest(c, lv, A) {
    const out = [], n = c.length, tol = A * 0.3;
    for (const L of lv) { const p = L.price;
      for (let i = Math.max(1, n - 60); i < n - 1; i++) {
        const up = c[i - 1].close < p && c[i].close > p, dn = c[i - 1].close > p && c[i].close < p; if (!up && !dn) continue;
        for (let j = i + 1; j < Math.min(n, i + 15); j++) {
          if (up && c[j].close < p - tol) break; if (dn && c[j].close > p + tol) break;
          if (up && c[j].low <= p + tol && c[j].close > p) { out.push({ i: j, price: p, dir: 'up' }); break; }
          if (dn && c[j].high >= p - tol && c[j].close < p) { out.push({ i: j, price: p, dir: 'down' }); break; }
        } }
    }
    out.sort((a, b) => a.i - b.i); return out.slice(-4);
  }
  function analyze() {
    const C = window.V25Core; if (!C) { core().then(() => { analyze(); draw(); }).catch(() => { }); return; }
    const c = S.c.slice(-150), baseI = S.c.length - c.length; if (c.length < 30) { S.idea = null; renderIdea(); return; }
    const A = (C.atr(c) || []).at(-1), price = c[c.length - 1].close, lv = C.srLevels(c, { max: 6 }) || [];
    const sup = lv.filter(x => x.price <= price).sort((a, b) => b.price - a.price)[0], res = lv.filter(x => x.price > price).sort((a, b) => a.price - b.price)[0];
    const fib = swingFib(c, C), stt = C.structure(c), br = breakRetest(c, lv, A);
    const lb = br[br.length - 1];
    const line = lb && lb.i >= c.length - 6 ? 'Retest of ' + fx(lb.price) + ' held — ' + (lb.dir === 'up' ? 'buyers' : 'sellers') + ' in control.' : 'Mid-range between ' + fx(sup && sup.price) + ' and ' + fx(res && res.price) + '.';
    br.forEach(m => { m.i += baseI; }); S.idea = { A, lv, sup, res, fib, st: stt, br, line }; renderIdea();
  }
  function renderIdea() {
    const el = $('m5cIdea'), I = S.idea; if (!S.ideas) return;
    if (!I) { el.innerHTML = '<div class="h">Loading…</div>'; return; }
    const sh = (I.st && I.st.label || '').replace(/\s*\(.*\)/, '');
    const lb = I.br[I.br.length - 1];
    el.innerHTML = `<div class="h">${I.line}</div>
      <div class="r"><span>Resistance</span><b class="x">${fx(I.res && I.res.price)}${I.res ? ' · ' + I.res.strength : ''}</b></div>
      <div class="r"><span>Support</span><b class="s">${fx(I.sup && I.sup.price)}${I.sup ? ' · ' + I.sup.strength : ''}</b></div>
      ${I.fib ? `<div class="r"><span>Fib 61.8 / 78.6</span><b class="g">${fx(I.fib.r618)} / ${fx(I.fib.r786)}</b></div>` : ''}
      <div class="r"><span>Structure</span><b>${sh || '—'}</b></div>
      ${lb ? `<div class="r"><span>Break &amp; retest</span><b class="${lb.dir === 'up' ? 's' : 'x'}">${lb.dir === 'up' ? '▲' : '▼'} ${fx(lb.price)}</b></div>` : ''}`;
  }

  /* ---------- bar-close countdown (Deriv server time) ---------- */
  const srvNow = () => Date.now() / 1000 + (S.off || 0) + 0.3;
  function left() { const g = gran(); return g - (Math.floor(srvNow()) % g); }
  function fmtLeft(t) { const g = gran(), h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), sc = t % 60, p = n => String(n).padStart(2, '0');
    return g > 3600 ? h + ':' + p(m) + ':' + p(sc) : (g === 3600 && t === 3600 ? '60' : Math.floor(t / 60)) + ':' + p(sc); }
  function fmtTime(ep) {
    const d = new Date((+ep + 3 * 3600) * 1000); // Bahrain clock, no zone label
    const p = n => String(n).padStart(2, '0');
    if (gran() >= 86400) return d.getUTCDate() + ' ' + ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getUTCMonth()];
    return p(d.getUTCHours()) + ':' + p(d.getUTCMinutes());
  }
  setInterval(() => { if (!S.visible || document.hidden || S.off == null) return;
    const g = gran(), now = Math.floor(srvNow()), open = Math.floor(now / g) * g, last = S.c[S.c.length - 1];
    if (last && open > last.epoch) { S.c.push({ epoch: open, open: last.close, high: last.close, low: last.close, close: last.close }); if (S.c.length > 5000) S.c.shift(); if (S.offR > 0) S.offR++; analyze(); }
    S.exits = S.exits.filter(x => x.until > Date.now());
    draw(); }, 1000);

  /* ---------- draw ---------- */
  const cv = $('m5cCanvas'), wrap = $('m5cWrap');
  let raf = 0; function draw() { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; paint(); }); }
  function rr(x, X, Y, W, H, r) { if (x.roundRect) x.roundRect(X, Y, W, H, r); else x.rect(X, Y, W, H); }
  function paint() {
    if (!S.visible) return; const dpr = window.devicePixelRatio || 1, w = wrap.clientWidth, h = wrap.clientHeight; if (!w || !h) return;
    cv.width = Math.floor(w * dpr); cv.height = Math.floor(h * dpr); const x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0);
    const P = pal(); x.fillStyle = P.bg; x.fillRect(0, 0, w, h);
    const pad = { l: 8, r: 72, t: 12, b: 22 }, pw = w - pad.l - pad.r, ph = h - pad.t - pad.b;
    x.font = '600 10.5px system-ui, sans-serif';
    if (S.c.length < 2) { x.fillStyle = P.axis; x.fillText('Loading…', pad.l + 6, pad.t + 18); return; }
    const cw = S.bw, cnt = Math.max(8, Math.floor(pw / cw)), maxR = Math.max(0, S.c.length - 8); S.offR = Math.max(0, Math.min(maxR, S.offR || 0)); S.cnt = cnt;
    const end = S.c.length - Math.round(S.offR), cs = S.c.slice(Math.max(0, end - cnt), end), off = Math.max(0, end - cnt), step = cw;
    if (off < 20) loadMore(); $('m5cLive').hidden = S.offR < 1;
    let lo = Infinity, hi = -Infinity; for (const c of cs) { lo = Math.min(lo, c.low); hi = Math.max(hi, c.high); }
    const I = S.ideas && S.idea; if (I && I.fib) { [I.fib.r618, I.fib.r786].forEach(v => { if (v > lo - (hi - lo) * 0.3 && v < hi + (hi - lo) * 0.3) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }); }
    const tPx = []; for (const p of S.pos) [p.open, p.tp, p.sl, p.price].forEach(v => { if (+v) tPx.push(+v); });
    if (tPx.length) {
      const tLo = Math.min(...tPx), tHi = Math.max(...tPx), tSp = (tHi - tLo) || 1;
      lo = Math.max(Math.min(lo, tLo), tLo - tSp * 0.7);
      hi = Math.min(Math.max(hi, tHi), tHi + tSp * 0.7);
    }
    const sp = (hi - lo) || 1; lo -= sp * 0.10; hi += sp * 0.10;
    if (S.ys && S.ys !== 1) { const mid = (lo + hi) / 2, half = (hi - lo) / 2 * S.ys; lo = mid - half; hi = mid + half; }
    const Y = v => pad.t + (hi - v) / (hi - lo) * ph, X = i => pad.l + (i + 0.5) * step;
    function Xep(ep) {
      if (!S.c.length) return pad.l;
      let i = 0; for (; i < S.c.length; i++) if (S.c[i].epoch > ep) break; i = Math.max(0, i - 1);
      const g = gran(), frac = g ? Math.max(0, Math.min(1.2, (ep - S.c[i].epoch) / g)) : 0;
      return X((i + frac) - off);
    }
    const nowX = Xep(S.c[S.c.length - 1].epoch + gran() * 0.2) + 18;
    // dotted grid + price + time axis
    x.strokeStyle = P.grid; x.lineWidth = 1; x.setLineDash([2, 4]); x.fillStyle = P.axis; x.textAlign = 'left';
    for (let k = 0; k <= 4; k++) { const v = lo + (hi - lo) * k / 4, y = Math.round(Y(v)) + 0.5; x.beginPath(); x.moveTo(pad.l, y); x.lineTo(w - pad.r, y); x.stroke(); x.setLineDash([]); x.fillText(fx(v), w - pad.r + 6, y + 3.5); x.setLineDash([2, 4]); }
    const tStep = Math.max(1, Math.round(cs.length / 5));
    x.textAlign = 'center'; x.font = '600 9.5px system-ui, sans-serif';
    for (let i = 0; i < cs.length; i += tStep) { const cx = X(i), y = h - 6; x.beginPath(); x.moveTo(Math.round(cx) + 0.5, pad.t); x.lineTo(Math.round(cx) + 0.5, pad.t + ph); x.stroke(); x.setLineDash([]); x.fillStyle = P.axis; x.fillText(fmtTime(cs[i].epoch), cx, y); x.setLineDash([2, 4]); x.fillStyle = P.axis; }
    x.setLineDash([]); x.textAlign = 'left'; x.font = '600 10.5px system-ui, sans-serif';
    x.save(); x.beginPath(); x.rect(0, pad.t - 2, w - pad.r, ph + 4); x.clip();
    if (I) {
      const band = Math.max(I.A * 0.15, (hi - lo) * 0.004);
      for (const L of I.lv) { if (L.price < lo || L.price > hi) continue; const rgb = L.price <= cs[cs.length - 1].close ? P.sup : P.res, a = L.strength === 'strong' ? 0.22 : L.strength === 'medium' ? 0.15 : 0.09;
        const y1 = Y(L.price + band), y2 = Y(L.price - band); x.fillStyle = `rgba(${rgb},${a})`; x.fillRect(pad.l, y1, pw, Math.max(2, y2 - y1));
        x.strokeStyle = `rgba(${rgb},.7)`; x.beginPath(); x.moveTo(pad.l, Y(L.price)); x.lineTo(w - pad.r, Y(L.price)); x.stroke(); }
      if (I.fib) { x.strokeStyle = P.fib; x.setLineDash([4, 4]); x.fillStyle = P.fib;
        [['61.8', I.fib.r618], ['78.6', I.fib.r786]].forEach(([t, v]) => { if (v < lo || v > hi) return; const y = Math.round(Y(v)) + 0.5; x.beginPath(); x.moveTo(pad.l, y); x.lineTo(w - pad.r, y); x.stroke(); x.fillText(t, pad.l + 4, y - 4); });
        x.setLineDash([]); }
    }
    // candles — MT5 style (green/red body, thin wick)
    const bw = Math.max(1, Math.min(18, step * 0.72));
    cs.forEach((c, i) => { const up = c.close >= c.open, cx = Math.round(X(i)) + 0.5;
      x.strokeStyle = P.wick; x.lineWidth = 1; x.beginPath(); x.moveTo(cx, Y(c.high)); x.lineTo(cx, Y(c.low)); x.stroke();
      x.fillStyle = x.strokeStyle = up ? P.up : P.dn; x.lineWidth = 1;
      const y1 = Y(Math.max(c.open, c.close)), y2 = Y(Math.min(c.open, c.close)), bh = Math.max(1, y2 - y1);
      x.fillRect(cx - bw / 2, y1, bw, bh);
    });
    if (I) for (const m of I.br) { const i = m.i - off; if (i < 0 || i >= cs.length) continue; const c = cs[i], cx = X(i), upm = m.dir === 'up';
      const y = upm ? Y(c.low) + 12 : Y(c.high) - 12; x.fillStyle = upm ? P.up : P.dn; x.beginPath();
      if (upm) { x.moveTo(cx, y - 6); x.lineTo(cx - 5, y + 3); x.lineTo(cx + 5, y + 3); } else { x.moveTo(cx, y + 6); x.lineTo(cx - 5, y - 3); x.lineTo(cx + 5, y - 3); }
      x.fill(); x.font = '700 9px system-ui, sans-serif'; x.textAlign = 'center'; if (m === I.br[I.br.length - 1]) x.fillText('B&R', Math.min(cx, w - pad.r - 12), upm ? y + 13 : y - 7); x.font = '600 10.5px system-ui, sans-serif'; x.textAlign = 'left'; }

    // open trades (boxes + arrows inside the plot clip)
    const tradeLabels = [];
    for (const p of S.pos) drawTrade(x, p, { Xep, Y, w, h, pad, P, nowX, lo, hi }, tradeLabels);
    const now = Date.now();
    for (const ex of S.exits) {
      const a = Math.max(0, (ex.until - now) / 2200), cx = Xep(ex.t), cy = Y(ex.close);
      x.globalAlpha = a; x.fillStyle = ex.dir === 'up' ? P.up : P.dn; x.beginPath(); x.arc(cx, cy, 4, 0, Math.PI * 2); x.fill();
      x.font = '700 9px system-ui, sans-serif'; x.textAlign = 'center'; x.fillText('x', cx, cy - 7); x.globalAlpha = 1; x.textAlign = 'left';
    }
    x.restore();
    placeLabels(x, tradeLabels, pad, h);

    const lc = S.c[S.c.length - 1].close, ly = Math.max(pad.t + 9, Math.min(pad.t + ph - 9, Y(lc)));
    x.strokeStyle = P.axis; x.setLineDash([2, 3]); x.beginPath(); x.moveTo(pad.l, ly); x.lineTo(w - pad.r, ly); x.stroke(); x.setLineDash([]);
    x.fillStyle = P.tagBg; const tw = pad.r - 4; x.beginPath(); rr(x, w - pad.r + 2, ly - 9, tw, 18, 5); x.fill();
    x.fillStyle = P.tagTx; x.font = '700 10.5px system-ui, sans-serif'; x.fillText(fx(lc), w - pad.r + 6, ly + 4);
    if (S.off != null) { const t = left(), hot = t <= 10, cy = Math.min(h - pad.b - 8, ly + 10);
      x.fillStyle = hot ? P.fib : P.cdBg; x.beginPath(); rr(x, w - pad.r + 2, cy, tw, 16, 5); x.fill();
      x.fillStyle = hot ? P.cdHot : P.cdTx; x.font = '600 10px system-ui, sans-serif'; x.fillText(fmtLeft(t), w - pad.r + 6, cy + 11.5); }
    $('m5cPx').textContent = fx(lc);
  }

  function placeLabels(x, labels, pad, H) {
    if (!labels.length) return;
    x.font = '700 9.5px system-ui, sans-serif';
    labels.forEach(L => { L.w = Math.ceil(x.measureText(L.text).width) + 12; L.h = 16; });
    const minY = pad.t + 2, maxY = H - pad.b - 18;
    labels.sort((a, b) => a.y - b.y);
    for (let i = 0; i < labels.length; i++) {
      if (i) labels[i].y = Math.max(labels[i].y, labels[i - 1].y + 17);
      labels[i].y = Math.min(maxY, Math.max(minY, labels[i].y));
    }
    for (let i = labels.length - 2; i >= 0; i--) {
      if (labels[i].y > labels[i + 1].y - 17) labels[i].y = labels[i + 1].y - 17;
      labels[i].y = Math.max(minY, labels[i].y);
    }
    for (const L of labels) {
      const xx = Math.max(pad.l + 4, L.x - L.w);
      x.fillStyle = L.bg; x.beginPath(); rr(x, xx, L.y, L.w, L.h, 3); x.fill();
      x.fillStyle = L.fg; x.textAlign = 'left'; x.fillText(L.text, xx + 6, L.y + 11.5);
    }
  }
  function drawTrade(x, p, G, labels) {
    const { Xep, Y, w, pad, P, nowX } = G;
    const buy = p.dir === 'up' || p.type === 'buy';
    const entry = +p.open, cur = +(p.price != null ? p.price : (S.c.at(-1) || {}).close), tp = +p.tp || 0, sl = +p.sl || 0;
    const x0 = Xep(+p.open_time || S.c[0].epoch), x1 = Math.max(x0 + 36, Math.min(w - pad.r - 6, nowX));
    const bw = Math.max(20, x1 - x0);
    const ye = Y(entry);
    const hasTp = tp > 0, hasSl = sl > 0;
    if (hasTp) {
      const y1 = ye, y2 = Y(tp), top = Math.min(y1, y2), h = Math.max(2, Math.abs(y2 - y1));
      x.fillStyle = `rgba(${P.tpBg},.16)`; x.fillRect(x0, top, bw, h);
      x.strokeStyle = `rgba(${P.tpBg},.55)`; x.strokeRect(x0 + 0.5, top + 0.5, bw - 1, h - 1);
    }
    if (hasSl) {
      const y1 = ye, y2 = Y(sl), top = Math.min(y1, y2), h = Math.max(2, Math.abs(y2 - y1));
      x.fillStyle = `rgba(${P.slBg},.16)`; x.fillRect(x0, top, bw, h);
      x.strokeStyle = `rgba(${P.slBg},.5)`; x.strokeRect(x0 + 0.5, top + 0.5, bw - 1, h - 1);
    }
    if (cur && cur !== entry) {
      const y1 = ye, y2 = Y(cur), top = Math.min(y1, y2), h = Math.max(2, Math.abs(y2 - y1));
      const win = buy ? cur >= entry : cur <= entry;
      x.fillStyle = win ? `rgba(${P.liveUp},.38)` : `rgba(${P.liveDn},.38)`;
      x.fillRect(x0, top, bw, h);
    }
    x.strokeStyle = P.entry; x.setLineDash([]); x.lineWidth = 1.2; x.beginPath(); x.moveTo(x0, ye); x.lineTo(x0 + bw, ye); x.stroke(); x.lineWidth = 1;
    x.fillStyle = buy ? P.up : P.dn; x.strokeStyle = P.bg; x.lineWidth = 1.5; x.beginPath();
    if (buy) { x.moveTo(x0, ye - 13); x.lineTo(x0 - 8, ye + 3); x.lineTo(x0 + 8, ye + 3); }
    else { x.moveTo(x0, ye + 13); x.lineTo(x0 - 8, ye - 3); x.lineTo(x0 + 8, ye - 3); }
    x.closePath(); x.fill(); x.stroke(); x.lineWidth = 1;
    const lots = p.lots != null ? p.lots : p.volume;
    const rrV = (p.tp_usd > 0 && p.sl_usd > 0) ? (p.tp_usd / p.sl_usd) : (hasTp && hasSl ? Math.abs(tp - entry) / Math.abs(entry - sl) : null);
    const rrTxt = rrV != null && isFinite(rrV) ? ' · RR ' + rrV.toFixed(2) : '';
    const right = x0 + bw - 2;
    const add = (text, y, bg, fg) => labels.push({ text, x: right, y: y - 8, bg, fg });
    add('Price ' + fx(entry) + ' · Lot ' + lots + rrTxt, ye - (buy ? 12 : -12), P.entry, P.entryTx);
    if (hasTp) {
      const tpUsd = p.tp_usd != null ? +p.tp_usd : null;
      add('TP ' + fx(tp) + ' · ' + fmtPts(ptsOf(tp, entry)) + ' pts · ' + money(tpUsd != null ? tpUsd : 0, true), Y(tp), `rgb(${P.tpBg})`, '#fff');
    }
    if (hasSl) {
      const slUsd = p.sl_usd != null ? +p.sl_usd : null;
      add('SL ' + fx(sl) + ' · ' + fmtPts(-ptsOf(sl, entry)) + ' pts · ' + money(slUsd != null ? -Math.abs(slUsd) : 0, true), Y(sl), `rgb(${P.slBg})`, '#fff');
    }
    if (p.profit != null && isFinite(+p.profit)) {
      const win = +p.profit >= 0;
      add(money(p.profit, true), Y(cur || entry) + (win === buy ? -14 : 14), win ? `rgb(${P.liveUp})` : `rgb(${P.liveDn})`, '#fff');
    }
  }

  /* ---------- touch: pinch zoom, drag to pan, double-tap = back to live ---------- */
  S.bw = +localStorage.getItem('an.mt5.bw') || 8;
  const clampBw = v => Math.max(3, Math.min(28, v));
  const G = { p: null };
  const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  function zoomAt(nbw, cx) {
    const r = cv.getBoundingClientRect(), pw = r.width - 80, fromR = Math.max(0, (pw - (cx - r.left - 8)) / S.bw);
    const nb = clampBw(nbw); S.offR = Math.max(0, (S.offR || 0) + fromR - fromR * S.bw / nb); if ((S.offR || 0) < 0.5) S.offR = 0; S.bw = nb; draw();
  }
  S.ys = 1;
  const onAxis = X => { const r = cv.getBoundingClientRect(); return X - r.left > r.width - 72; };
  cv.addEventListener('touchstart', e => {
    const t = e.touches;
    if (t.length === 2) G.p = { mode: 'pinch', d: dist(t), bw: S.bw, cx: (t[0].clientX + t[1].clientX) / 2, offR: S.offR || 0 };
    else if (t.length === 1 && onAxis(t[0].clientX)) G.p = { mode: 'yscale', y: t[0].clientY, ys: S.ys, moved: 0, t0: Date.now(), axis: 1 };
    else if (t.length === 1) G.p = { mode: 'pan', x: t[0].clientX, offR: S.offR || 0, moved: 0, t0: Date.now() };
    e.preventDefault();
  }, { passive: false });
  cv.addEventListener('touchmove', e => { const t = e.touches; if (!G.p) return; e.preventDefault();
    if (G.p.mode === 'pinch' && t.length === 2) { S.offR = G.p.offR; S.bw = G.p.bw; zoomAt(G.p.bw * dist(t) / G.p.d, G.p.cx); }
    else if (G.p.mode === 'yscale' && t.length === 1) { const dy = t[0].clientY - G.p.y; G.p.moved = Math.max(G.p.moved, Math.abs(dy)); S.ys = Math.max(0.15, Math.min(8, G.p.ys * Math.exp(dy / 160))); draw(); }
    else if (G.p.mode === 'pan' && t.length === 1) { const dx = t[0].clientX - G.p.x; G.p.moved = Math.max(G.p.moved, Math.abs(dx)); S.offR = Math.max(0, G.p.offR + dx / S.bw); draw(); }
  }, { passive: false });
  let lastTap = 0;
  cv.addEventListener('touchend', e => { const p = G.p; if (e.touches.length) { if (e.touches.length === 1) G.p = { mode: 'pan', x: e.touches[0].clientX, offR: S.offR || 0, moved: 9, t0: 0 }; return; }
    G.p = null; localStorage.setItem('an.mt5.bw', String(Math.round(S.bw * 10) / 10));
    if (p && (p.mode === 'pan' || p.mode === 'yscale') && p.moved < 6 && Date.now() - p.t0 < 300) { const now = Date.now(); if (now - lastTap < 320) { if (p.axis) { S.ys = 1; draw(); } else toLive(); lastTap = 0; } else lastTap = now; }
    if ((S.offR || 0) < 0.5) S.offR = 0; draw(); });
  cv.addEventListener('wheel', e => { e.preventDefault(); if (e.ctrlKey || Math.abs(e.deltaY) > Math.abs(e.deltaX)) zoomAt(S.bw * (e.deltaY < 0 ? 1.12 : 0.89), e.clientX); else { S.offR = Math.max(0, (S.offR || 0) - e.deltaX / S.bw); draw(); } }, { passive: false });
  let md = null; cv.addEventListener('mousedown', e => { md = { x: e.clientX, y: e.clientY, offR: S.offR || 0, ys: S.ys, axis: onAxis(e.clientX) }; });
  window.addEventListener('mousemove', e => { if (!md) return; if (md.axis) S.ys = Math.max(0.15, Math.min(8, md.ys * Math.exp((e.clientY - md.y) / 160))); else S.offR = Math.max(0, md.offR + (e.clientX - md.x) / S.bw); draw(); });
  window.addEventListener('mouseup', () => { md = null; });
  cv.addEventListener('dblclick', e => { if (onAxis(e.clientX)) { S.ys = 1; draw(); } else toLive(); });
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(n => wrap.addEventListener(n, e => e.preventDefault(), { passive: false }));
  function toLive() { S.offR = 0; S.ys = 1; draw(); }
  $('m5cLive').addEventListener('click', toLive);
  window.addEventListener('resize', draw);
  new MutationObserver(draw).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && S.visible) { if (!ws || ws.readyState > 1) load(); poll(true); } });
  syncUI();

  const VER = '5.12.4', vn = v => String(v || '0').split('.').reduce((a, x) => a * 1000 + (+x || 0), 0);
  const setV = () => { try { const m = document.querySelector('meta[name=app-version]'); if (m && vn(VER) > vn(m.content)) m.content = VER; } catch (e) { } };
  setV(); [1500, 5000, 10000, 15000].forEach(t => setTimeout(setV, t));
  try { const mv = document.querySelector('meta[name=app-version]'); if (mv) new MutationObserver(setV).observe(mv, { attributes: true, attributeFilter: ['content'] }); } catch (e) { }
  window.AnalyzerMt5Chart = { show: showMt5, state: S };
})();
