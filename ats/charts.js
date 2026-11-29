/* Deriv Analyzer · Charts (v5.12.1): full candlestick page (pinch zoom anywhere incl. price axis, drag pan, axis drag = price scale, double-tap to live / auto-fit) with a bar-close countdown, with an optional ideas overlay
 * (auto S/R zones from shared/core.js, swing Fib 61.8/78.6, break-and-retest markers, idea card). */
(() => {
  'use strict';
  if (window.__anCharts) return; window.__anCharts = 1;
  const $ = id => document.getElementById(id);
  const menu = $('appMenu'), anchor = $('viewAi') || $('viewBots'); if (!menu || !anchor) return;
  const WS = 'wss://api.derivws.com/trading/v1/options/ws/public';
  const TFS = [['1m', 60], ['5m', 300], ['15m', 900], ['1h', 3600], ['4h', 14400], ['1D', 86400]];
  const S = { sym: null, tf: localStorage.getItem('an.charts.tf') || '5m', ideas: localStorage.getItem('an.charts.ideas') !== '0', c: [], visible: false, pip: 2 };
  const light = () => document.body.classList.contains('theme-light');
  const pal = () => light()
    ? { grid: '#e2e8f0', axis: '#64748b', up: '#0f9f6e', dn: '#e11d48', tagBg: '#0f172a', tagTx: '#fff', sup: '15,159,110', res: '225,29,72', fib: '#d97706', txt: '#0f172a', cdBg: '#e2e8f0', cdTx: '#334155', cdHot: '#fff' }
    : { grid: '#1e2a3d', axis: '#6b7c93', up: '#2ee59d', dn: '#ff5c6c', tagBg: '#f4f7fb', tagTx: '#0b1220', sup: '46,229,157', res: '255,92,108', fib: '#fbbf24', txt: '#e8edf5', cdBg: '#253246', cdTx: '#c9d4e3', cdHot: '#0b1220' };
  const fx = v => v == null || !isFinite(v) ? '—' : (+v).toFixed(S.pip);

  /* core.js (same S/R engine as Deriv AI) */
  let coreP = null;
  const core = () => window.V25Core ? Promise.resolve(window.V25Core) : (coreP = coreP || new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = './shared/core.js'; s.onload = () => res(window.V25Core); s.onerror = () => { coreP = null; rej(new Error('core')); }; document.head.appendChild(s); }));

  /* ---------- view ---------- */
  const view = document.createElement('div'); view.className = 'view'; view.id = 'viewCharts'; view.hidden = true;
  view.innerHTML = `
    <div class="page-head"><button type="button" class="menu-btn" id="menuBtnCharts" aria-label="Open menu">☰</button><h1 class="page-title"><span>Deriv</span> Charts</h1></div>
    <div class="ch-bar"><select id="chSym" aria-label="Market"></select><button type="button" class="ch-bulb" id="chBulb" aria-label="Ideas" title="Ideas"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3z"/></svg></button></div>
    <div class="ch-tfs" id="chTfs">${TFS.map(t => `<button type="button" data-tf="${t[0]}">${t[0]}</button>`).join('')}<span class="ch-px" id="chPx">—</span></div>
    <div class="ch-wrap" id="chWrap"><canvas id="chCanvas"></canvas><button type="button" class="ch-live" id="chLive" aria-label="Back to live" hidden><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h13M13 6l6 6-6 6"/></svg></button></div>
    <div class="ch-idea" id="chIdea" hidden></div>`;
  anchor.parentNode.insertBefore(view, anchor.nextSibling);
  const st = document.createElement('style');
  st.textContent = `
#viewCharts .page-title{color:var(--text)!important}#viewCharts .page-title span{color:#ff3b5c}
.ch-bar{display:flex;gap:8px;align-items:center;margin-bottom:8px}.ch-bar select{flex:1;min-width:0;height:36px;border-radius:10px;border:1px solid var(--line);background:var(--bg2);color:var(--text);font:600 13.5px inherit;font-family:inherit;padding:0 8px}
.ch-bulb{flex:none;width:36px;height:36px;border-radius:10px;border:1px solid var(--line);background:var(--bg2);color:var(--muted);display:grid;place-items:center;cursor:pointer}
.ch-bulb.on{color:var(--ap-gold,#fbbf24);border-color:var(--ap-gold,#fbbf24);background:rgba(251,191,36,.12)}
.ch-tfs{display:flex;gap:5px;align-items:center;margin-bottom:8px}.ch-tfs button{height:28px;padding:0 9px;border-radius:999px;border:1px solid var(--line);background:var(--bg2);color:var(--text2);font-family:inherit;font-size:12px;font-weight:700;cursor:pointer}
.ch-tfs button.on{background:var(--green-bg);border-color:var(--green);color:var(--green)}.ch-px{margin-left:auto;font-size:14px;font-weight:800;color:var(--text);font-variant-numeric:tabular-nums}
.ch-wrap{position:relative;height:min(58vh,440px);background:var(--bg2);border:1px solid var(--line);border-radius:16px;overflow:hidden}.ch-wrap canvas{width:100%;height:100%;display:block;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}.ch-wrap{touch-action:none}
.ch-live{position:absolute;right:72px;bottom:28px;width:28px;height:28px;border-radius:50%;border:1px solid var(--line);background:var(--bg3);color:var(--text);display:grid;place-items:center;box-shadow:0 2px 8px rgba(0,0,0,.18);cursor:pointer}.ch-live[hidden]{display:none}
.ch-idea{margin-top:10px;background:var(--bg2);border:1px solid var(--line);border-radius:14px;padding:10px 12px}
.ch-idea .h{font-size:13px;font-weight:700;color:var(--text);margin-bottom:6px}
.ch-idea .r{display:flex;justify-content:space-between;gap:8px;padding:5px 0;border-top:1px solid var(--line);font-size:12px;color:var(--text2);font-variant-numeric:tabular-nums}.ch-idea .r:first-of-type{border-top:0}
.ch-idea .r b{font-weight:700;color:var(--text)}.ch-idea .s{color:var(--green)}.ch-idea .x{color:var(--red)}.ch-idea .g{color:var(--ap-gold,#d97706)}`;
  document.head.appendChild(st);

  const item = document.createElement('button'); item.type = 'button'; item.className = 'app-menu-item'; item.id = 'menuCharts'; item.textContent = 'Charts';
  const after = $('menuTrade') || menu.querySelector('.app-menu-item[data-view="bots"]'); (after || menu.firstChild).insertAdjacentElement('afterend', item);
  $('menuBtnCharts').addEventListener('click', () => { if (typeof openMenu === 'function') openMenu(); });
  const prevShow = window.showView;
  function showCharts() {
    try { if (window.DerivShell) window.DerivShell.closeATS(); } catch (e) { }
    prevShow('viewCharts'); view.hidden = false; view.classList.add('active');
    menu.querySelectorAll('.app-menu-item').forEach(b => b.classList.toggle('active', b === item));
    S.visible = true; fillSyms(); syncUI(); load();
  }
  window.showView = function (id) { if (id === 'viewCharts') return showCharts(); hide(); return prevShow.apply(this, arguments); };
  function hide() { view.hidden = true; view.classList.remove('active'); item.classList.remove('active'); S.visible = false; }
  item.addEventListener('click', () => window.showView('viewCharts'));
  menu.querySelectorAll('.app-menu-item[data-view]').forEach(b => b.addEventListener('click', hide));

  const symSel = $('chSym');
  function fillSyms() { const m = $('market'); if (!m || symSel.options.length) return; symSel.innerHTML = m.innerHTML; symSel.value = m.value; S.sym = symSel.value; }
  function syncUI() {
    document.querySelectorAll('#chTfs button').forEach(b => b.classList.toggle('on', b.dataset.tf === S.tf));
    $('chBulb').classList.toggle('on', S.ideas); $('chIdea').hidden = !S.ideas;
  }
  symSel.addEventListener('change', () => { S.sym = symSel.value; load(); });
  $('chTfs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.tf = b.dataset.tf; localStorage.setItem('an.charts.tf', S.tf); syncUI(); load(); });
  $('chBulb').addEventListener('click', () => { S.ideas = !S.ideas; localStorage.setItem('an.charts.ideas', S.ideas ? '1' : '0'); syncUI(); analyze(); draw(); });

  /* ---------- data: candles + live ticks ---------- */
  let ws = null, gen = 0;
  const gran = () => TFS.find(t => t[0] === S.tf)[1];
  function load() {
    if (!S.visible || !S.sym) return; const my = ++gen; S.off = null; S.offR = 0; S.more = false; S.noMore = false; S.c = []; S.idea = null; draw();
    if (ws) try { ws.onclose = null; ws.close(); } catch (e) { }
    const w = ws = new WebSocket(WS);
    w.onopen = () => { w.send(JSON.stringify({ ticks_history: S.sym, style: 'candles', granularity: gran(), count: 150, end: 'latest', req_id: 1 })); w.send(JSON.stringify({ ticks: S.sym, subscribe: 1, req_id: 2 })); w.send(JSON.stringify({ time: 1, req_id: 3 })); };
    w.onmessage = e => { if (my !== gen) return; let m; try { m = JSON.parse(e.data); } catch (_) { return; }
      if (m.msg_type === 'time' && +m.time > 0) { const o = +m.time - Date.now() / 1000; if (S.off == null || o > S.off) S.off = o; }
      if (m.candles && m.req_id === 4) { prepend(m.candles); }
      else if (m.candles) { S.c = m.candles.map(c => ({ epoch: +c.epoch, open: +c.open, high: +c.high, low: +c.low, close: +c.close })); S.pip = pipOf(m.candles); analyze(); draw(); }
      else if (m.tick && S.c.length) onTick(+m.tick.epoch, +m.tick.quote, m.tick.pip_size); };
    w.onclose = () => { if (my === gen && S.visible) setTimeout(() => { if (my === gen && S.visible) load(); }, 3000); };
  }
  function prepend(cs) { S.more = false; const first = S.c.length ? S.c[0].epoch : Infinity;
    const add = cs.map(c => ({ epoch: +c.epoch, open: +c.open, high: +c.high, low: +c.low, close: +c.close })).filter(c => c.epoch < first);
    if (!add.length) { S.noMore = true; return; } S.c = add.concat(S.c); analyze(); draw(); }
  function loadMore() { if (S.more || S.noMore || !ws || ws.readyState !== 1 || !S.c.length) return; S.more = true;
    ws.send(JSON.stringify({ ticks_history: S.sym, style: 'candles', granularity: gran(), count: 300, end: S.c[0].epoch - 1, req_id: 4 })); setTimeout(() => { S.more = false; }, 8000); }
  function pipOf(cs) { let d = 2; for (const c of cs.slice(-20)) { const s = String(c.close); const i = s.indexOf('.'); if (i >= 0) d = Math.max(d, s.length - i - 1); } return Math.min(d, 5); }
  let lastAn = 0;
  function onTick(ep, q, pip) {
    { const o = ep - Date.now() / 1000; if (S.off == null || o > S.off) S.off = o; } // tick epochs can only lag, never lead
    if (pip != null && isFinite(+pip)) S.pip = Math.max(0, Math.min(5, Math.round(-Math.log10(+pip)) || S.pip));
    const g = gran(), open = Math.floor(ep / g) * g, last = S.c[S.c.length - 1];
    if (open > last.epoch) { S.c.push({ epoch: open, open: q, high: q, low: q, close: q }); if (S.c.length > 5000) S.c.shift(); if (S.offR > 0) S.offR++; analyze(); }
    else { last.close = q; last.high = Math.max(last.high, q); last.low = Math.min(last.low, q); if (Date.now() - lastAn > 5000) { lastAn = Date.now(); analyze(); } }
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
    const c = S.c.slice(-150), base = S.c.length - c.length; if (c.length < 30) { S.idea = null; renderIdea(); return; }
    const A = (C.atr(c) || []).at(-1), price = c[c.length - 1].close, lv = C.srLevels(c, { max: 6 }) || [];
    const sup = lv.filter(x => x.price <= price).sort((a, b) => b.price - a.price)[0], res = lv.filter(x => x.price > price).sort((a, b) => a.price - b.price)[0];
    const AI = window.DerivAI, fib = AI && AI.swingFib ? AI.swingFib(c, C) : null, st = C.structure(c), br = breakRetest(c, lv, A);
    const brief = { label: S.tf, structure: st && st.label, vote: st && st.vote, sup, res, atr: A, price, skip: false };
    let line = AI && AI.actionLine ? AI.actionLine([brief]) : '';
    if (!line) { const lb = br[br.length - 1]; line = lb && lb.i >= c.length - 6 ? 'Retest of ' + fx(lb.price) + ' held — ' + (lb.dir === 'up' ? 'buyers' : 'sellers') + ' in control.' : 'Mid-range between ' + fx(sup && sup.price) + ' and ' + fx(res && res.price) + '. Wait for a zone.'; }
    br.forEach(m => { m.i += base; }); S.idea = { A, lv, sup, res, fib, st, br, line: fixLine(line, AI, [sup, res]) };
    renderIdea();
  }
  function fixLine(t, AI, lvs) { if (AI && AI.px) for (const L of lvs) if (L) t = t.split(AI.px(L.price)).join(fx(L.price)); return t; }
  function renderIdea() {
    const el = $('chIdea'), I = S.idea; if (!S.ideas) return;
    if (!I) { el.innerHTML = '<div class="h">Loading…</div>'; return; }
    const sh = AI => (I.st && I.st.label || '').replace(/\s*\(.*\)/, '');
    const lb = I.br[I.br.length - 1];
    el.innerHTML = `<div class="h">${I.line}</div>
      <div class="r"><span>Resistance</span><b class="x">${fx(I.res && I.res.price)}${I.res ? ' · ' + I.res.strength : ''}</b></div>
      <div class="r"><span>Support</span><b class="s">${fx(I.sup && I.sup.price)}${I.sup ? ' · ' + I.sup.strength : ''}</b></div>
      ${I.fib ? `<div class="r"><span>Fib 61.8 / 78.6</span><b class="g">${fx(I.fib.r618)} / ${fx(I.fib.r786)}</b></div>` : ''}
      <div class="r"><span>Structure</span><b>${sh() || '—'}</b></div>
      ${lb ? `<div class="r"><span>Break &amp; retest</span><b class="${lb.dir === 'up' ? 's' : 'x'}">${lb.dir === 'up' ? '▲' : '▼'} ${fx(lb.price)}</b></div>` : ''}`;
  }

  /* ---------- bar-close countdown (Deriv server time) ---------- */
  const srvNow = () => Date.now() / 1000 + (S.off || 0) + 0.3; // server epochs are whole seconds: offset is a lower bound
  function left() { const g = gran(); return g - (Math.floor(srvNow()) % g); }
  function fmtLeft(t) { const g = gran(), h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), sc = t % 60, p = n => String(n).padStart(2, '0');
    return g > 3600 ? h + ':' + p(m) + ':' + p(sc) : (g === 3600 && t === 3600 ? '60' : Math.floor(t / 60)) + ':' + p(sc); }
  setInterval(() => { if (!S.visible || document.hidden || S.off == null) return;
    const g = gran(), now = Math.floor(srvNow()), open = Math.floor(now / g) * g, last = S.c[S.c.length - 1];
    if (last && open > last.epoch) { S.c.push({ epoch: open, open: last.close, high: last.close, low: last.close, close: last.close }); if (S.c.length > 5000) S.c.shift(); if (S.offR > 0) S.offR++; analyze(); }
    draw(); }, 1000);

  /* ---------- draw ---------- */
  const cv = $('chCanvas'), wrap = $('chWrap');
  let raf = 0; function draw() { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; paint(); }); }
  function paint() {
    if (!S.visible) return; const dpr = window.devicePixelRatio || 1, w = wrap.clientWidth, h = wrap.clientHeight; if (!w || !h) return;
    cv.width = Math.floor(w * dpr); cv.height = Math.floor(h * dpr); const x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, w, h);
    const P = pal(), pad = { l: 8, r: 64, t: 12, b: 20 }, pw = w - pad.l - pad.r, ph = h - pad.t - pad.b;
    x.font = '600 10.5px system-ui, sans-serif';
    if (S.c.length < 2) { x.fillStyle = P.axis; x.fillText('Loading…', pad.l + 6, pad.t + 18); return; }
    const cw = S.bw, cnt = Math.max(8, Math.floor(pw / cw)), maxR = Math.max(0, S.c.length - 8); S.offR = Math.max(0, Math.min(maxR, S.offR || 0)); S.cnt = cnt;
    const end = S.c.length - Math.round(S.offR), cs = S.c.slice(Math.max(0, end - cnt), end), off = Math.max(0, end - cnt), step = cw;
    if (off < 20) loadMore(); $('chLive').hidden = S.offR < 1;
    let lo = Infinity, hi = -Infinity; for (const c of cs) { lo = Math.min(lo, c.low); hi = Math.max(hi, c.high); }
    const I = S.ideas && S.idea; if (I && I.fib) { [I.fib.r618, I.fib.r786].forEach(v => { if (v > lo - (hi - lo) * 0.3 && v < hi + (hi - lo) * 0.3) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }); }
    const sp = (hi - lo) || 1; lo -= sp * 0.06; hi += sp * 0.06;
    if (S.ys && S.ys !== 1) { const mid = (lo + hi) / 2, half = (hi - lo) / 2 * S.ys; lo = mid - half; hi = mid + half; } // price-axis scale
    const lead = 0, Y = v => pad.t + (hi - v) / (hi - lo) * ph, X = i => pad.l + lead + (i + 0.5) * step;
    // grid + axis
    x.strokeStyle = P.grid; x.lineWidth = 1; x.fillStyle = P.axis; x.textAlign = 'left';
    for (let k = 0; k <= 4; k++) { const v = lo + (hi - lo) * k / 4, y = Math.round(Y(v)) + 0.5; x.beginPath(); x.moveTo(pad.l, y); x.lineTo(w - pad.r, y); x.stroke(); x.fillText(fx(v), w - pad.r + 6, y + 3.5); }
    x.save(); x.beginPath(); x.rect(0, pad.t - 2, w - pad.r, ph + 4); x.clip(); // keep candles inside the plot when the price scale is stretched
    // ideas: zones + fib
    if (I) {
      const band = Math.max(I.A * 0.15, (hi - lo) * 0.004);
      for (const L of I.lv) { if (L.price < lo || L.price > hi) continue; const rgb = L.price <= cs[cs.length - 1].close ? P.sup : P.res, a = L.strength === 'strong' ? 0.22 : L.strength === 'medium' ? 0.15 : 0.09;
        const y1 = Y(L.price + band), y2 = Y(L.price - band); x.fillStyle = `rgba(${rgb},${a})`; x.fillRect(pad.l, y1, pw, Math.max(2, y2 - y1));
        x.strokeStyle = `rgba(${rgb},.7)`; x.setLineDash([]); x.beginPath(); x.moveTo(pad.l, Y(L.price)); x.lineTo(w - pad.r, Y(L.price)); x.stroke(); }
      if (I.fib) { x.strokeStyle = P.fib; x.setLineDash([4, 4]); x.fillStyle = P.fib;
        [['61.8', I.fib.r618], ['78.6', I.fib.r786]].forEach(([t, v]) => { if (v < lo || v > hi) return; const y = Math.round(Y(v)) + 0.5; x.beginPath(); x.moveTo(pad.l, y); x.lineTo(w - pad.r, y); x.stroke(); x.fillText(t, pad.l + 4, y - 4); });
        x.setLineDash([]); }
    }
    // candles
    const bw = Math.max(1, Math.min(18, step * 0.72));
    cs.forEach((c, i) => { const up = c.close >= c.open, cx = Math.round(X(i)) + 0.5; x.strokeStyle = x.fillStyle = up ? P.up : P.dn;
      x.beginPath(); x.moveTo(cx, Y(c.high)); x.lineTo(cx, Y(c.low)); x.stroke();
      const y1 = Y(Math.max(c.open, c.close)), y2 = Y(Math.min(c.open, c.close)); x.fillRect(cx - bw / 2, y1, bw, Math.max(1, y2 - y1)); });
    // break & retest markers
    if (I) for (const m of I.br) { const i = m.i - off; if (i < 0 || i >= cs.length) continue; const c = cs[i], cx = X(i), upm = m.dir === 'up';
      const y = upm ? Y(c.low) + 12 : Y(c.high) - 12; x.fillStyle = upm ? P.up : P.dn; x.beginPath();
      if (upm) { x.moveTo(cx, y - 6); x.lineTo(cx - 5, y + 3); x.lineTo(cx + 5, y + 3); } else { x.moveTo(cx, y + 6); x.lineTo(cx - 5, y - 3); x.lineTo(cx + 5, y - 3); }
      x.fill(); x.font = '700 9px system-ui, sans-serif'; x.textAlign = 'center'; if (m === I.br[I.br.length - 1]) x.fillText('B&R', Math.min(cx, w - pad.r - 12), upm ? y + 13 : y - 7); x.font = '600 10.5px system-ui, sans-serif'; x.textAlign = 'left'; }
    x.restore();
    // last price tag
    const lc = S.c[S.c.length - 1].close, ly = Math.max(pad.t + 9, Math.min(pad.t + ph - 9, Y(lc))); x.strokeStyle = P.axis; x.setLineDash([2, 3]); x.beginPath(); x.moveTo(pad.l, ly); x.lineTo(w - pad.r, ly); x.stroke(); x.setLineDash([]);
    x.fillStyle = P.tagBg; const tw = pad.r - 4; x.beginPath(); x.roundRect ? x.roundRect(w - pad.r + 2, ly - 9, tw, 18, 5) : x.rect(w - pad.r + 2, ly - 9, tw, 18); x.fill();
    x.fillStyle = P.tagTx; x.font = '700 10.5px system-ui, sans-serif'; x.fillText(fx(lc), w - pad.r + 6, ly + 4);
    if (S.off != null) { const t = left(), hot = t <= 10, cy = Math.min(h - pad.b - 8, ly + 10); // countdown tag under the price tag
      x.fillStyle = hot ? P.fib : P.cdBg; x.beginPath(); x.roundRect ? x.roundRect(w - pad.r + 2, cy, tw, 16, 5) : x.rect(w - pad.r + 2, cy, tw, 16); x.fill();
      x.fillStyle = hot ? P.cdHot : P.cdTx; x.font = '600 10px system-ui, sans-serif'; x.fillText(fmtLeft(t), w - pad.r + 6, cy + 11.5); S.cd = fmtLeft(t); }
    $('chPx').textContent = fx(lc);
  }
  /* ---------- touch: pinch zoom, drag to pan, double-tap = back to live ---------- */
  S.bw = +localStorage.getItem('an.charts.bw') || 8;
  const clampBw = v => Math.max(3, Math.min(28, v));
  const G = { p: null };
  const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  function zoomAt(nbw, cx) { // keep the candle under cx fixed
    const r = cv.getBoundingClientRect(), pw = r.width - 72, fromR = Math.max(0, (pw - (cx - r.left - 8)) / S.bw); // candles between cx and right edge
    const nb = clampBw(nbw); S.offR = Math.max(0, (S.offR || 0) + fromR - fromR * S.bw / nb); if ((S.offR || 0) < 0.5) S.offR = 0; S.bw = nb; draw(); }
  S.ys = 1;
  const onAxis = X => { const r = cv.getBoundingClientRect(); return X - r.left > r.width - 64; };
  cv.addEventListener('touchstart', e => {
    const t = e.touches;
    if (t.length === 2) G.p = { mode: 'pinch', d: dist(t), bw: S.bw, cx: (t[0].clientX + t[1].clientX) / 2, offR: S.offR || 0 }; // also on the price axis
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
    G.p = null; localStorage.setItem('an.charts.bw', String(Math.round(S.bw * 10) / 10));
    if (p && (p.mode === 'pan' || p.mode === 'yscale') && p.moved < 6 && Date.now() - p.t0 < 300) { const now = Date.now(); if (now - lastTap < 320) { if (p.axis) { S.ys = 1; draw(); } else toLive(); lastTap = 0; } else lastTap = now; }
    if ((S.offR || 0) < 0.5) S.offR = 0; draw(); });
  cv.addEventListener('wheel', e => { e.preventDefault(); if (e.ctrlKey || Math.abs(e.deltaY) > Math.abs(e.deltaX)) zoomAt(S.bw * (e.deltaY < 0 ? 1.12 : 0.89), e.clientX); else { S.offR = Math.max(0, (S.offR || 0) - e.deltaX / S.bw); draw(); } }, { passive: false });
  let md = null; cv.addEventListener('mousedown', e => { md = { x: e.clientX, y: e.clientY, offR: S.offR || 0, ys: S.ys, axis: onAxis(e.clientX) }; });
  window.addEventListener('mousemove', e => { if (!md) return; if (md.axis) S.ys = Math.max(0.15, Math.min(8, md.ys * Math.exp((e.clientY - md.y) / 160))); else S.offR = Math.max(0, md.offR + (e.clientX - md.x) / S.bw); draw(); });
  window.addEventListener('mouseup', () => { md = null; });
  cv.addEventListener('dblclick', e => { if (onAxis(e.clientX)) { S.ys = 1; draw(); } else toLive(); });
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(n => wrap.addEventListener(n, e => e.preventDefault(), { passive: false })); // iOS: never zoom the page
  function toLive() { S.offR = 0; S.ys = 1; draw(); }
  $('chLive').addEventListener('click', toLive);
  window.addEventListener('resize', draw);
  new MutationObserver(draw).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && S.visible && (!ws || ws.readyState > 1)) load(); });
  syncUI();
  window.AnalyzerCharts = { show: showCharts, state: S };
})();
