/* Deriv Analyzer app shell (v4.19): ☰ → "Deriv ATS" opens the full ATS inside the same app
 * (kept alive in a layer, so Analyzer bots and ATS keep running while you switch). */
// Sign-in gate: normally added by the service worker before any Analyzer code; first visit (no worker yet) loads it here.
if (!window.__atsGate) { const g = document.createElement('script'); g.src = './gate.js?v=1'; document.head.appendChild(g); }
(() => {
  const $ = id => document.getElementById(id);
  const menu = $('appMenu'); if (!menu) return;
  const ai = menu.querySelector('.app-menu-item[data-view="ai"]');
  const item = document.createElement('button'); item.type = 'button'; item.className = 'app-menu-item ats-item'; item.id = 'menuAts';
  item.innerHTML = '<span>Deriv ATS</span><small>Auto trading</small>';
  (ai || menu.querySelector('.app-menu-sep')).insertAdjacentElement(ai ? 'afterend' : 'beforebegin', item);
  const layer = document.createElement('div'); layer.className = 'ats-layer'; layer.id = 'atsLayer'; layer.hidden = true;
  layer.innerHTML = '<iframe id="atsFrame" title="Deriv ATS" allow="clipboard-write"></iframe>'; document.body.appendChild(layer);
  const frame = $('atsFrame');
  const probe = document.createElement('div'); probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)'; document.body.appendChild(probe);
  const post = m => { try { frame.contentWindow.postMessage(m, location.origin); } catch (e) { } };
  const insets = () => { const cs = getComputedStyle(probe); post({ type: 'ats:insets', top: parseFloat(cs.paddingTop) || 0, bottom: parseFloat(cs.paddingBottom) || 0 }); };
  function closeMenu() { menu.classList.remove('open'); const bd = $('menuBackdrop'); if (bd) bd.classList.remove('open'); }
  function openATS(go) {
    if (!frame.getAttribute('src')) frame.src = './ats.html' + (go ? '?go=' + encodeURIComponent(go) : '');
    else if (go) post({ type: 'go', go });
    layer.hidden = false; document.body.classList.add('ats-open'); closeMenu();
    menu.querySelectorAll('.app-menu-item').forEach(b => b.classList.toggle('active', b === item));
    try { history.replaceState(null, '', location.pathname + '#ats'); } catch (e) { }
  }
  function closeATS() { if (layer.hidden) return; layer.hidden = true; document.body.classList.remove('ats-open'); item.classList.remove('active');
    try { history.replaceState(null, '', location.pathname); } catch (e) { } }
  item.addEventListener('click', () => openATS());
  menu.querySelectorAll('.app-menu-item[data-view]').forEach(b => b.addEventListener('click', closeATS));
  window.addEventListener('message', e => {
    if (e.origin !== location.origin || e.source !== frame.contentWindow || !e.data) return; const d = e.data;
    if (d.type === 'ats:ready') { insets(); post({ type: 'ats:theme', pref: Theme.pref() }); }
    if (d.type === 'ats:menu') { if (typeof openMenu === 'function') openMenu(); else { menu.classList.add('open'); const bd = $('menuBackdrop'); if (bd) bd.classList.add('open'); } }
    if (d.type === 'ats:theme' && d.pref && d.pref !== Theme.pref()) Theme.set(d.pref, true);
  });
  /* Theme (v5.4): one setting for Analyzer + ATS, key 'ats.theme2' = auto | light | dark.
   * Auto follows the phone live (change event + re-check on resume, iOS PWAs miss events). */
  const Theme = (() => {
    const KEY = 'ats.theme2', paint = window.setAppTheme, mq = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
    const ok = v => v === 'auto' || v === 'light' || v === 'dark';
    const pref = () => { try { const v = localStorage.getItem(KEY); return ok(v) ? v : 'auto'; } catch (e) { return 'auto'; } };
    try { if (!localStorage.getItem('theme.v3')) { localStorage.setItem(KEY, 'auto'); localStorage.setItem('theme.v3', '1'); } } catch (e) { } // older builds saved light/dark over Auto
    const opts = document.querySelector('.theme-options');
    if (opts && !opts.querySelector('[data-theme=auto]')) {
      const st = document.createElement('style');
      st.textContent = '.theme-options{grid-template-columns:repeat(3,1fr)!important;gap:6px!important}.theme-options .theme-opt{padding:8px 6px;font-size:12.5px;border-radius:10px}';
      document.head.appendChild(st);
      const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'theme-opt'; btn.dataset.theme = 'auto'; btn.id = 'themeAutoBtn'; btn.textContent = 'Auto';
      btn.onclick = () => window.setAppTheme('auto'); opts.insertBefore(btn, opts.firstChild);
      const l = opts.querySelector('[data-theme=light]'); if (l) opts.insertBefore(l, btn.nextSibling); // Auto · Light · Dark
    }
    let shown = null;
    function apply(force) {
      const p = pref(), dark = p === 'dark' || (p === 'auto' && (mq ? mq.matches : true)), t = dark ? 'dark' : 'light';
      if (paint && (force || t !== shown)) paint(t);
      shown = t;
      try { localStorage.setItem('da_theme', t); } catch (e) { }
      document.querySelectorAll('meta[name=theme-color]').forEach(m => m.setAttribute('content', dark ? '#0a0e17' : '#eef1f6'));
      document.documentElement.style.colorScheme = t;
      document.querySelectorAll('.theme-opt').forEach(b => b.classList.toggle('active', b.dataset.theme === p));
    }
    function set(p, fromAts) {
      if (!ok(p)) return; try { localStorage.setItem(KEY, p); } catch (e) { }
      apply(true); if (!fromAts) post({ type: 'ats:theme', pref: p });
    }
    window.setAppTheme = p => set(p);
    const recheck = () => { if (!document.hidden) apply(false); };
    if (mq) { if (mq.addEventListener) mq.addEventListener('change', recheck); else if (mq.addListener) mq.addListener(recheck); }
    document.addEventListener('visibilitychange', recheck); window.addEventListener('pageshow', recheck); window.addEventListener('focus', recheck);
    window.addEventListener('storage', e => { if (e.key === KEY) apply(true); }); // picked in ATS Settings
    setInterval(recheck, 2000);
    apply(true);
    return { pref, set };
  })();
  window.addEventListener('resize', insets); window.addEventListener('orientationchange', () => setTimeout(insets, 300));
  // service worker (same script URL as ATS so they share one registration) + alert taps
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js?v=55', { scope: './', updateViaCache: 'none' }).catch(() => { });
    navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.type === 'go') openATS(e.data.go); });
  }
  const q = new URLSearchParams(location.search), go = q.get('go');
  if (go || q.get('ats') || location.hash === '#ats') { try { history.replaceState(null, '', location.pathname); } catch (e) { } openATS(go || ''); }
  window.DerivShell = { openATS, closeATS };
})();

/* Sim balance in the Analyzer (v5.4): the same per-user demo sim as the ATS (server /api/sim).
 * Demo only. The wallet shows the sim, Analyzer demo buys must fit it, settled demo trades count toward it. */
(() => {
  const $ = id => document.getElementById(id);
  const get = k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
  const base = () => (get('ats.server.url') || 'https://ats.2-29-170-227.sslip.io').replace(/\/+$/, '');
  const S = { sim: null, mode: 'demo', at: 0 };
  async function api(method, p, body) {
    const key = get('ats.server.linked') === '1' ? get('ats.server.key') : ''; if (!key) throw new Error('No server key');
    const r = await fetch(base() + p, { method, cache: 'no-store', headers: Object.assign({ Authorization: 'Bearer ' + key }, body ? { 'Content-Type': 'application/json' } : {}), body: body ? JSON.stringify(body) : undefined });
    const d = await r.json().catch(() => null); if (!r.ok || !d || d.ok === false) throw new Error((d && d.error) || ('Server ' + r.status)); return d;
  }
  const take = d => { if (d && d.sim) { S.sim = d.sim; S.at = Date.now(); } if (d && d.mode) S.mode = d.mode; if (d && d.status && d.status.mode) S.mode = d.status.mode; paint(); ui(); };
  const active = () => !!(S.sim && S.sim.on && +S.sim.start > 0 && S.mode !== 'real' && S.sim.balance != null);
  const demoWallet = () => { const p = $('walletPill'); return !!(p && p.classList.contains('demo')); };
  const fmt = n => Number(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  let wasOn = false;
  function paint() {
    const on = active() && demoWallet(), pill = $('walletPill');
    if (on) {
      const b = pill && pill.querySelector('.wallet-bal'), m = pill && pill.querySelector('.wallet-mode'), w = $('wBalance');
      const cur = (b && (b.dataset.cur || (b.textContent.trim().split(/\s+/)[1]))) || 'USD';
      if (b) { b.dataset.cur = cur; const t = fmt(S.sim.balance) + ' ' + cur; if (b.textContent !== t) b.textContent = t; }
      if (m && m.textContent !== 'sim') m.textContent = 'sim';
      if (w && w.textContent !== fmt(S.sim.balance)) w.textContent = fmt(S.sim.balance);
    } else if (wasOn && typeof window.refreshDerivBalance === 'function') window.refreshDerivBalance(); // back to the Deriv demo balance
    wasOn = on;
  }
  async function refresh() { if (get('ats.server.linked') !== '1' || !get('ats.server.key') || document.hidden) return; try { take(await api('GET', '/api/sim')); } catch (e) { } }
  const mo = new MutationObserver(() => { if (active()) paint(); });
  const watch = () => { ['walletPill', 'wBalance'].forEach(id => { const el = $(id); if (el && !el.__simW) { el.__simW = 1; mo.observe(el, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class'] }); } }); };

  /* Analyzer demo trade sockets (…/options/ws/demo): block buys the sim cannot cover, report settled P/L. */
  const isDemo = ws => { try { return /\/options\/ws\/demo$/.test(new URL(ws.url).pathname); } catch (e) { return false; } };
  const sent = new Set(); let queue = []; try { queue = JSON.parse(get('sim.q') || '[]') || []; } catch (e) { }
  const saveQ = () => { try { localStorage.setItem('sim.q', JSON.stringify(queue.slice(-200))); } catch (e) { } };
  async function flush() {
    while (queue.length && get('ats.server.linked') === '1' && get('ats.server.key')) {
      const t = queue[0]; try { take(await api('POST', '/api/sim/trade', t)); } catch (e) { if (/Bad trade/.test(e.message)) { queue.shift(); saveQ(); continue; } setTimeout(flush, 15000); return; }
      queue.shift(); saveQ();
    }
  }
  function onMsg(ev) {
    let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
    const c = m && m.proposal_open_contract; if (!c || !c.contract_id) return;
    const st = String(c.status || '').toLowerCase(); if (!(c.is_sold || st === 'won' || st === 'lost' || st === 'sold')) return;
    const id = 'an-' + c.contract_id; if (sent.has(id)) return; sent.add(id);
    let pl = Number(c.profit); if (!Number.isFinite(pl)) pl = Number(c.sell_price || 0) - Number(c.buy_price || 0);
    if (!Number.isFinite(pl) || !get('ats.server.key')) return;
    queue.push({ id, profit: Math.round(pl * 100) / 100, stake: +c.buy_price || 0, bot: 'analyzer' }); saveQ(); flush();
  }
  // sim spent: stop every running Analyzer bot (same as the ATS)
  function stopAll() { ['rf', 'eo', 'ou', 'md', 'hl', 'tn', 'ei', 'sg', 'as', 'ru'].forEach(id => { const b = $(id + 'Stop'); if (b && !b.disabled) try { b.click(); } catch (e) { } }); }
  const WS = window.WebSocket, send0 = WS && WS.prototype.send;
  if (send0) WS.prototype.send = function (data) {
    if (isDemo(this)) {
      if (!this.__sim) { this.__sim = 1; this.addEventListener('message', onMsg); }
      let m = null; if (typeof data === 'string' && data.indexOf('"buy"') >= 0) { try { m = JSON.parse(data); } catch (e) { } }
      if (m && m.buy != null && active()) {
        const stake = +m.price || 0, bal = +S.sim.balance, spent = S.sim.busted || bal < 0.35;
        if (spent || bal + 1e-9 < stake) {
          const msg = spent ? 'Sim balance spent' : 'Sim balance too small for this stake', ws = this;
          if (spent) setTimeout(stopAll, 0);
          setTimeout(() => ws.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ msg_type: 'buy', req_id: m.req_id, echo_req: m, error: { code: 'SimBalance', message: msg } }) })), 0);
          return;
        }
      }
    }
    return send0.call(this, data);
  };

  /* Menu control (same server setting as ATS Settings › Sim balance). */
  const footer = document.querySelector('.app-menu-footer'); let box = null;
  if (footer) {
    const st = document.createElement('style');
    st.textContent = '.sim-panel{padding:8px 4px 2px}.sim-panel .theme-panel-title{display:flex;align-items:center;justify-content:space-between}' +
      '.sim-sw{position:relative;width:34px;height:20px;flex:none}.sim-sw input{position:absolute;inset:0;opacity:0;margin:0;z-index:1;cursor:pointer}' +
      '.sim-sw span{position:absolute;inset:0;border-radius:99px;background:var(--bg4);border:1px solid var(--line2);transition:background .2s}' +
      '.sim-sw span:after{content:"";position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;background:#fff;transition:transform .2s}' +
      '.sim-sw input:checked+span{background:var(--green);border-color:var(--green)}.sim-sw input:checked+span:after{transform:translateX(14px)}' +
      '.sim-row{display:grid;grid-template-columns:1fr 1fr 1.25fr 1fr;gap:6px;padding:0 4px}.sim-row button,.sim-row input{min-width:0;padding:8px 4px;border-radius:10px;border:1px solid var(--line);background:var(--bg3);color:var(--text2);font-family:inherit;font-size:12.5px;font-weight:700;text-align:center}' +
      '.sim-row input{outline:none}.sim-row input::placeholder{color:var(--muted);font-weight:600}.sim-row .on{background:var(--green-bg);border-color:var(--green);color:var(--green)}.sim-row .rs{color:var(--muted)}.sim-row .rs.sure{color:var(--red);border-color:var(--red)}';
    document.head.appendChild(st);
    box = document.createElement('div'); box.className = 'sim-panel'; box.hidden = true;
    box.innerHTML = '<div class="theme-panel-title"><span>Sim balance</span><label class="sim-sw"><input type="checkbox" id="simOnA" aria-label="Sim balance"><span></span></label></div>' +
      '<div class="sim-row" id="simRowA"><button type="button" data-v="10">$10</button><button type="button" data-v="50">$50</button><input id="simInA" type="text" inputmode="decimal" placeholder="$" aria-label="Sim amount"><button type="button" class="rs" id="simRsA">Reset</button></div>';
    footer.insertBefore(box, footer.firstChild);
    const set = async body => { try { take(await api('POST', '/api/sim', body)); } catch (e) { ui(); } };
    $('simOnA').onchange = e => set({ on: e.target.checked, start: e.target.checked ? ((S.sim && +S.sim.start) || 10) : undefined });
    box.querySelectorAll('[data-v]').forEach(b => b.onclick = () => set({ on: true, start: +b.dataset.v }));
    $('simInA').onchange = e => { const v = +String(e.target.value).replace(/[$,\s]/g, '').replace(',', '.'); if (v >= 0.35 && v <= 10000) set({ on: true, start: v }); else ui(); };
    let sure = 0; $('simRsA').onclick = async e => {
      const b = e.currentTarget; if (!sure) { sure = setTimeout(() => { sure = 0; b.classList.remove('sure'); b.textContent = 'Reset'; }, 3000); b.classList.add('sure'); b.textContent = 'Sure?'; return; }
      clearTimeout(sure); sure = 0; b.classList.remove('sure'); b.textContent = 'Reset'; try { take(await api('POST', '/api/sim/reset')); } catch (err) { }
    };
  }
  function ui() {
    if (!box) return; const show = get('ats.server.linked') === '1' && !!get('ats.server.key') && !!S.sim && S.mode !== 'real'; box.hidden = !show; if (!show) return;
    const on = !!S.sim.on, start = +S.sim.start || 0; $('simOnA').checked = on; $('simRowA').hidden = !on;
    box.querySelectorAll('[data-v]').forEach(b => b.classList.toggle('on', on && +b.dataset.v === start));
    const inp = $('simInA'), custom = on && start && start !== 10 && start !== 50;
    if (document.activeElement !== inp) inp.value = custom ? '$' + start : ''; inp.classList.toggle('on', !!custom);
  }

  watch(); setTimeout(watch, 1500); refresh(); flush();
  setInterval(() => { watch(); if (Date.now() - S.at > (S.sim && S.sim.on ? 8000 : 30000) - 500) refresh(); }, 2000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { refresh(); flush(); } });
  window.addEventListener('online', () => { refresh(); flush(); });
  document.addEventListener('click', e => { if (e.target.closest('#wBtnDemo,#wBtnReal')) setTimeout(paint, 50); }, true);
  window.AnalyzerSim = { refresh, state: S };
})();

/* Header account pill (v5.6.1): same pill as the ATS header (style.css .acct-pill/.badge/.live-dot/.acct-bal + theme.css colours).
 * The old wallet button stays hidden underneath and still owns the state and the tap (account / sim panel). */
(() => {
  const old = document.getElementById('walletPill'), wrap = document.getElementById('walletWrap'); if (!old || !wrap) return;
  try { const m = document.querySelector('meta[name=app-version]'); if (m) m.content = '5.7.0'; } catch (e) { }
  const st = document.createElement('style');
  st.textContent =
    'body.theme-dark{--ap-s1:#121826;--ap-s3:#1a2435;--ap-line2:#2a3a50;--ap-tx:#e8edf5;--ap-tx2:#a9b6c8;--ap-tx3:#7a8ba3;--ap-up:#2ee59d;--ap-up-bg:rgba(46,229,157,.12);--ap-gold:#fbbf24;--ap-gold-bg:rgba(251,191,36,.13)}' +
    'body.theme-light{--ap-s1:#ffffff;--ap-s3:#e8edf5;--ap-line2:#c5cedd;--ap-tx:#121826;--ap-tx2:#475569;--ap-tx3:#64748b;--ap-up:#0f9f6e;--ap-up-bg:rgba(15,159,110,.09);--ap-gold:#d97706;--ap-gold-bg:rgba(217,119,6,.1)}' +
    '#walletPill{display:none!important}' +
    '.an-pill{display:flex;align-items:center;gap:8px;height:34px;padding:0 10px 0 6px;border:1px solid var(--ap-line2);border-radius:999px;background:var(--ap-s1);color:var(--ap-tx);min-width:0;margin:0;cursor:pointer;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-tap-highlight-color:transparent;box-shadow:none}' +
    '.an-pill:active{transform:scale(.98)}' +
    '.an-pill .badge{display:inline-flex;align-items:center;gap:6px;height:22px;padding:0 8px;border-radius:999px;background:var(--ap-s3);font-size:10.5px;font-weight:700;letter-spacing:.07em;color:var(--ap-tx2);line-height:1}' +
    '.an-pill .badge.real{background:var(--ap-gold-bg);color:var(--ap-gold)}.an-pill .badge.off{color:var(--ap-tx3)}' +
    '.an-pill .live-dot{width:6px;height:6px;border-radius:50%;background:var(--ap-tx3);flex:none}' +
    '.an-pill .live-dot.on{background:var(--ap-up);box-shadow:0 0 0 3px var(--ap-up-bg);animation:anpulse 2s infinite}' +
    '@keyframes anpulse{50%{box-shadow:0 0 0 5px transparent}}' +
    '.an-pill .acct-bal{font-weight:600;font-variant-numeric:tabular-nums;font-size:13.5px;white-space:nowrap;color:var(--ap-tx)}' +
    '.an-pill .chev{width:14px;height:14px;color:var(--ap-tx3);fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round;flex:none}' +
    '.an-pill.connect .acct-bal{display:none}';
  document.head.appendChild(st);
  const pill = document.createElement('button'); pill.type = 'button'; pill.className = 'an-pill'; pill.id = 'anPill'; pill.setAttribute('aria-label', 'Account');
  pill.innerHTML = '<span class="badge"><i class="live-dot"></i><span class="an-mode"></span></span><span class="acct-bal"></span><svg class="chev" viewBox="0 0 24 24"><path d="M7 10l5 5 5-5"/></svg>';
  wrap.insertBefore(pill, old);
  pill.addEventListener('click', e => { e.stopPropagation(); old.click(); }); // outside #walletWrap on home: don't let the page click close the panel
  const badge = pill.querySelector('.badge'), dot = pill.querySelector('.live-dot'), mode = pill.querySelector('.an-mode'), bal = pill.querySelector('.acct-bal');
  function render() {
    const real = old.classList.contains('real'), demo = old.classList.contains('demo'), conn = !real && !demo;
    pill.classList.toggle('connect', conn);
    badge.className = 'badge' + (real ? ' real' : conn ? ' off' : '');
    dot.className = 'live-dot' + (conn ? '' : ' on');
    mode.textContent = conn ? ((old.textContent || '').trim() || 'Connect').replace('…', '').toUpperCase() : real ? 'REAL' : 'DEMO';
    const b = old.querySelector('.wallet-bal'); const t = b ? b.textContent.trim() : '';
    const mm = t.match(/^([\d.,]+)\s*([A-Za-z]*)$/); bal.textContent = !mm ? '—' : (!mm[2] || mm[2] === 'USD') ? '$' + mm[1] : mm[1] + ' ' + mm[2];
  }
  new MutationObserver(render).observe(old, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class'] });
  render();
  // Home: the pill lives in the header's right column, under Live (in the page flow, so it never covers the price row).
  // Other pages: back in the floating wallet corner.
  const top = document.querySelector('#viewHome .header-top') || document.querySelector('.header-top'), live = top && top.querySelector('.status');
  let col = null;
  if (top && live) { col = document.createElement('div'); col.className = 'an-right'; top.insertBefore(col, live); col.appendChild(live); }
  const st2 = document.createElement('style');
  st2.textContent = '.header-top{flex-wrap:nowrap!important;align-items:flex-start}.header-top>.brand{flex:1 1 0!important;min-width:0!important}' +
    '.an-right{display:flex;flex-direction:column;align-items:flex-end;gap:8px;flex:none;margin-left:auto;min-width:0}' +
    '.an-right .status{margin-left:0!important;max-width:none!important;padding:2px 0!important}.an-right .an-pill{flex:none}';
  document.head.appendChild(st2);
  function move() {
    const home = col && wrap.classList.contains('on-home');
    if (home && pill.parentNode !== col) col.appendChild(pill);
    else if (!home && pill.parentNode !== wrap) wrap.insertBefore(pill, old);
  }
  move(); setTimeout(move, 300);
  new MutationObserver(move).observe(wrap, { attributes: true, attributeFilter: ['class'] });
})();


// Technicals fixes (v5.12.3): pivots, gauges, tick volume on forex — see technicals.js
(() => { const t = document.createElement('script'); t.src = './technicals.js?v=2'; document.body.appendChild(t); })();

// Deriv AI (v5.11.3): Gemini chat, alerts, local fallback — see ai.js
if (!window.__atsAI) { const a = document.createElement('script'); a.src = './ai.js?v=12'; document.body.appendChild(a); }
// Manual trade + Charts (v5.12.2) — see trade.js, charts.js
(() => { const t = document.createElement('script'); t.src = './trade.js?v=7'; document.body.appendChild(t); })();
// Bot Builder in the browser (v4.38.1): same editor as the ATS Builder, runs on the Analyzer wallet account — see local-builder.js
if (!window.__anBuilder) { const b = document.createElement('script'); b.src = './local-builder.js?v=4.38.1'; document.body.appendChild(b); }
// Deriv Bots (v4.39.6): the ATS server's bots in the browser + Reverse and Signals (All / Off / One market) on every bot — see atsbots.js
if (!window.__atsBots) { const t = document.createElement('script'); t.src = './atsbots.js?v=2'; document.body.appendChild(t); }

// MT5 chart moved to the ATS MT5 details page (mt5.js + mt5chart.js). Drop any leftover Analyzer menu item.
(() => { const i = document.getElementById('menuMt5Chart'); if (i) i.remove(); const v = document.getElementById('viewMt5Chart'); if (v) v.remove(); })();
