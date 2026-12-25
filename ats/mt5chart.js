/* Deriv Analyzer · MT5 (v5.3.8): the MT5-style chart from the public Deriv feed (symbol picker, sliding M1–MN bar, ideas card),
 * opened from the Analyzer ☰ menu → MT5. Browser only: no server bridge. */
(() => {
  'use strict';
  if (window.__anMt5Chart) return; window.__anMt5Chart = 1;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const menu = $('appMenu'), anchor = $('viewAi') || $('viewBots');
  if (!menu || !anchor) return;

  const WS = 'wss://api.derivws.com/trading/v1/options/ws/public';
  const TFS = [['M1', 60], ['M5', 300], ['M15', 900], ['M30', 1800], ['H1', 3600], ['H4', 14400], ['D1', 86400], ['W1', 604800], ['MN', 2592000]];
  const MARKETS = [
    ['Volatility 10 (1s) Index', '1HZ10V', 'Constant Volatility of 10% with a tick every 1 second'],
    ['Volatility 15 (1s) Index', '1HZ15V', 'Constant Volatility of 15% with a tick every 1 second'],
    ['Volatility 25 (1s) Index', '1HZ25V', 'Constant Volatility of 25% with a tick every 1 second'],
    ['Volatility 30 (1s) Index', '1HZ30V', 'Constant Volatility of 30% with a tick every 1 second'],
    ['Volatility 50 (1s) Index', '1HZ50V', 'Constant Volatility of 50% with a tick every 1 second'],
    ['Volatility 75 (1s) Index', '1HZ75V', 'Constant Volatility of 75% with a tick every 1 second'],
    ['Volatility 90 (1s) Index', '1HZ90V', 'Constant Volatility of 90% with a tick every 1 second'],
    ['Volatility 100 (1s) Index', '1HZ100V', 'Constant Volatility of 100% with a tick every 1 second'],
    ['Volatility 250 (1s) Index', '1HZ250V', 'Constant Volatility of 250% with a tick every 1 second'],
    ['Volatility 10 Index', 'R_10', 'Constant Volatility of 10%'],
    ['Volatility 25 Index', 'R_25', 'Constant Volatility of 25%'],
    ['Volatility 50 Index', 'R_50', 'Constant Volatility of 50%'],
    ['Volatility 75 Index', 'R_75', 'Constant Volatility of 75%'],
    ['Volatility 100 Index', 'R_100', 'Constant Volatility of 100%'],
    ['Jump 10 Index', 'JD10', 'Jumps of 10 with a tick every 1 second'],
    ['Jump 25 Index', 'JD25', 'Jumps of 25 with a tick every 1 second'],
    ['Jump 50 Index', 'JD50', 'Jumps of 50 with a tick every 1 second'],
    ['Jump 75 Index', 'JD75', 'Jumps of 75 with a tick every 1 second'],
    ['Jump 100 Index', 'JD100', 'Jumps of 100 with a tick every 1 second'],
    ['Crash 300 Index', 'CRASH300N', 'Crash 300 Index'],
    ['Crash 500 Index', 'CRASH500N', 'Crash 500 Index'],
    ['Crash 1000 Index', 'CRASH1000N', 'Crash 1000 Index'],
    ['Boom 300 Index', 'BOOM300N', 'Boom 300 Index'],
    ['Boom 500 Index', 'BOOM500N', 'Boom 500 Index'],
    ['Boom 1000 Index', 'BOOM1000N', 'Boom 1000 Index']
  ];
  const nz = s => String(s || '').toLowerCase().replace(/volatility/g, 'v').replace(/index/g, '').replace(/[^a-z0-9]+/g, '');
  function resolve(raw) {
    const q = String(raw || '').trim(); if (!q) return MARKETS[2];
    const n = nz(q), u = q.toUpperCase().replace(/\s+/g, '');
    let hit = MARKETS.find(m => m[1] === u || nz(m[0]) === n || m[1].toLowerCase() === q.toLowerCase());
    if (!hit) hit = MARKETS.find(m => nz(m[0]).includes(n) || n.includes(nz(m[0])) || m[1].toLowerCase() === n);
    return hit || [q, /^[A-Z0-9_]+$/.test(u) ? u : '1HZ25V', q];
  }
  const savedSym = (() => { try { return localStorage.getItem('an.mt5.sym') || ''; } catch (e) { return ''; } })();
  const S0 = savedSym ? resolve(savedSym) : MARKETS[2];
  const S = { mt5Name: S0[0], deriv: S0[1], sub: S0[2], tf: localStorage.getItem('an.mt5.tf') || 'M5', ideas: localStorage.getItem('an.mt5.ideas') === '1', c: [], visible: false, pip: 2, pos: [], deals: [], acc: null, sym: null, err: '', exits: [], pick: false };
  const G = { p: null, md: null, vx: 0, pts: [], held: 0, reload: 0, resized: 0 };
  const light = () => (document.documentElement.dataset.theme || (document.body.classList.contains('theme-dark') ? 'dark' : 'light')) !== 'dark';
  const pal = () => light()
    ? { bg: '#ffffff', grid: '#ececec', axis: '#8a8a8a', up: '#26a69a', dn: '#ef5350', tag: '#26a69a', tagTx: '#fff', sup: '38,166,154', res: '239,83,80', fib: '#c88700', txt: '#222', tp: '46,180,110', sl: '229,57,53', entry: '#616161' }
    : { bg: '#000000', grid: '#1a1a1a', axis: '#8e8e8e', up: '#26a69a', dn: '#ef5350', tag: '#26a69a', tagTx: '#fff', sup: '38,166,154', res: '239,83,80', fib: '#fbbf24', txt: '#e0e0e0', tp: '46,180,110', sl: '229,57,53', entry: '#9e9e9e' };
  const fx = v => v == null || !isFinite(v) ? '—' : (+v).toFixed(S.pip > 2 ? Math.min(S.pip, 5) : 2);
  const money = (v, sign) => { if (v == null || !isFinite(+v)) return '—'; const n = +v, s = n > 0 && sign ? '+' : n < 0 ? '−' : (sign ? '+' : ''); return s + '$' + Math.abs(n).toFixed(2); };
  const r2 = x => Math.round((+x + 1e-9) * 100) / 100;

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

  /* ---------- Analyzer view + ☰ menu item ---------- */
  const view = document.createElement('div'); view.className = 'view'; view.id = 'viewMt5'; view.hidden = true;
  view.innerHTML = '<div class="page-head"><button type="button" class="menu-btn" id="menuBtnMt5" aria-label="Open menu">☰</button><h1 class="page-title"><span>Deriv</span> MT5</h1></div><div id="m5cHost"></div>';
  anchor.parentNode.insertBefore(view, anchor.nextSibling);
  const page = view;
  const host = $('m5cHost');
  host.innerHTML = `
    <div class="m5c-frame">
    <div class="m5c-tfslot" id="m5cTfSlot">
      <div class="m5c-tfmain">
        <div class="m5c-tools"><button type="button" class="m5c-tftop" id="m5cTfTop" aria-label="Timeframe">M5</button></div>
        <div class="m5c-tfrow" id="m5cTfRow"><button type="button" data-tf="M1">M1</button><button type="button" data-tf="M5">M5</button><button type="button" data-tf="M15">M15</button><button type="button" data-tf="M30">M30</button><button type="button" data-tf="H1">H1</button><button type="button" data-tf="H4">H4</button><button type="button" data-tf="D1">D1</button><button type="button" data-tf="W1">W1</button><button type="button" data-tf="MN">MN</button></div>
      </div>
      <button type="button" class="m5c-bulb" id="m5cBulb" aria-label="Ideas" title="Ideas"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3z"/></svg></button>
    </div>
    <div class="m5c-wrap" id="m5cWrap">
      <canvas id="m5cCanvas"></canvas>
      <div class="m5c-head" id="m5cHead">
        <button type="button" class="m5c-sym" id="m5cSymBtn" aria-label="Market"><span id="m5cSymName">Volatility 25 (1s) Index</span> <i>▾</i> <b id="m5cTfLab">M5</b></button>
        <div class="m5c-sub" id="m5cSub">Constant Volatility of 25% with a tick every 1 second</div>
      </div>
      <button type="button" class="m5c-live" id="m5cLive" aria-label="Back to live" hidden><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h13M13 6l6 6-6 6"/></svg></button>
      <div class="m5c-pop" id="m5cPop" hidden></div>
      <div class="m5c-ask" id="m5cAsk" hidden></div>
    </div>
    </div>
    <div class="m5c-idea" id="m5cIdea" hidden></div>`;
  const st = document.createElement('style');
  st.textContent = `
body.mt5-full{padding:0!important;margin:0;overflow:hidden}
body.mt5-full .container{max-width:none;width:100%;margin:0;padding:0}
#viewMt5{display:flex;flex-direction:column;height:100vh;height:100dvh;margin:0;padding:env(safe-area-inset-top,0px) 0 env(safe-area-inset-bottom,0px);box-sizing:border-box;overflow:hidden;background:var(--bg,#0a0e17)}
body.theme-light #viewMt5{background:var(--bg,#eef1f6)}
#viewMt5[hidden]{display:none!important}
#viewMt5 .page-head{flex:none;margin:0;padding:4px 128px 4px 10px;min-height:48px;box-sizing:border-box}
#viewMt5 .page-title{margin:0;color:var(--text)!important;font-size:20px}
#viewMt5 .page-title span{color:#ff3b5c}
#m5cHost{margin:0 6px 6px;position:relative;display:flex;flex-direction:column;flex:1;min-height:280px}
.m5c-frame{flex:1;min-height:0;display:flex;flex-direction:column;background:var(--s1,var(--bg2,var(--bg)));border:1px solid var(--line);border-radius:12px;overflow:hidden;padding:0 7px 7px;box-sizing:border-box}
.m5c-tfslot{flex:none;display:flex;align-items:center;height:40px;background:transparent;overflow:hidden}
.m5c-tfmain{flex:1;min-width:0;position:relative;height:40px;overflow:hidden}
.m5c-tools{height:40px;display:flex;align-items:center;padding:0 4px 0 8px;background:transparent;position:relative;z-index:2}
.m5c-tftop{border:0;background:none;padding:0;margin:0;font:400 18px/1 system-ui,-apple-system,sans-serif;color:var(--tx,var(--text,#e8edf5));cursor:pointer}
.m5c-tfrow{position:absolute;left:0;right:0;top:0;height:40px;z-index:7;display:flex;align-items:center;justify-content:space-around;padding:0 4px;background:var(--s1,var(--bg2,var(--bg)));transform:translateY(-110%);transition:transform .22s ease;pointer-events:none}
.m5c-tfrow.open{transform:translateY(0);pointer-events:auto}
.m5c-tfrow button{border:0;background:none;padding:6px 1px;font:400 16px/1 system-ui,-apple-system,sans-serif;color:var(--tx,var(--text,#e8edf5));cursor:pointer;min-width:0}
.m5c-tfrow button.on{color:#1a5cd6;font-weight:500}
html[data-theme=light] .m5c-tfrow button.on,body.theme-light .m5c-tfrow button.on{color:#1a5cd6}
html[data-theme=dark] .m5c-tfrow button.on,body.theme-dark .m5c-tfrow button.on{color:#2b6bff}
.m5c-wrap{position:relative;flex:1;min-height:0;height:auto;background:#fff;overflow:hidden;touch-action:none;border:0;border-radius:8px}
html[data-theme=dark] .m5c-wrap,body.theme-dark .m5c-wrap{background:#000}
.m5c-wrap canvas{width:100%;height:100%;display:block;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
.m5c-head{position:absolute;left:8px;top:6px;z-index:3;max-width:70%;pointer-events:none;text-align:left}
.m5c-sym{pointer-events:auto;border:0;background:none;padding:0;margin:0;color:#757575;font:600 11.5px/1.25 system-ui,-apple-system,sans-serif;display:flex;align-items:center;gap:4px;cursor:pointer;text-align:left}
html[data-theme=dark] .m5c-sym,body.theme-dark .m5c-sym{color:#9e9e9e}
.m5c-sym i{font-style:normal;font-size:9px;opacity:.8}.m5c-sym b{font-weight:700;color:inherit;margin-left:2px}
.m5c-sub{margin-top:1px;font:400 10px/1.3 system-ui,-apple-system,sans-serif;color:#9e9e9e;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.m5c-bulb{flex:none;position:relative;top:auto;right:auto;z-index:8;width:40px;height:40px;border:0;background:none;color:var(--tx2,var(--muted,#9e9e9e));display:grid;place-items:center;cursor:pointer;padding:0}
.m5c-bulb.on{color:#1a5cd6}
html[data-theme=light] .m5c-bulb.on,body.theme-light .m5c-bulb.on{color:#1a5cd6}
html[data-theme=dark] .m5c-bulb.on,body.theme-dark .m5c-bulb.on{color:#2b6bff}
.m5c-live{position:absolute;right:78px;bottom:26px;z-index:3;width:26px;height:26px;border-radius:50%;border:1px solid var(--line,rgba(0,0,0,.12));background:rgba(255,255,255,.9);color:#333;display:grid;place-items:center;cursor:pointer}
html[data-theme=dark] .m5c-live,body.theme-dark .m5c-live{background:rgba(20,20,20,.9);color:#eee;border-color:#333}
.m5c-live[hidden],.m5c-pop[hidden]{display:none}
.m5c-pop{position:absolute;left:0;top:34px;z-index:5;max-height:min(62vh,420px);overflow:auto;min-width:248px;background:#fff;border:1px solid #e0e0e0;border-radius:2px;box-shadow:0 8px 28px rgba(0,0,0,.28);padding:8px 0}
html[data-theme=dark] .m5c-pop,body.theme-dark .m5c-pop{background:#000;border-color:#222;box-shadow:0 8px 28px rgba(0,0,0,.55)}
.m5c-pop button{display:block;width:100%;text-align:left;border:0;background:none;padding:11px 16px;border-radius:0;font:400 15px/1.3 system-ui,-apple-system,sans-serif;color:#1a5cd6;cursor:pointer}
html[data-theme=dark] .m5c-pop button,body.theme-dark .m5c-pop button{color:#2b6bff}
.m5c-pop button.on{background:transparent;color:#1a5cd6;font-weight:600}
html[data-theme=dark] .m5c-pop button.on,body.theme-dark .m5c-pop button.on{color:#4d86ff}
.m5c-pop.tf{min-width:72px;padding:4px}
.m5c-pop.tf button{color:var(--tx,#333);font:600 13px system-ui;padding:8px 12px}
html[data-theme=dark] .m5c-pop.tf button,body.theme-dark .m5c-pop.tf button{color:#eee}
.m5c-pop.tf button.on{color:#26a69a}
.m5c-ask{position:absolute;left:8px;top:36px;z-index:6;width:min(280px,calc(100% - 16px));background:#fff;color:#222;border:1px solid #e0e0e0;border-radius:8px;padding:10px 12px;box-shadow:0 8px 24px rgba(0,0,0,.22);font:400 12.5px/1.4 system-ui}
html[data-theme=dark] .m5c-ask,body.theme-dark .m5c-ask{background:#111;color:#eee;border-color:#333}
.m5c-ask p{margin:0 0 10px}
.m5c-ask .row{display:flex;gap:8px;justify-content:flex-end}
.m5c-ask button{border:0;background:none;font:600 12.5px system-ui;padding:4px 8px;cursor:pointer;color:#1a5cd6}
.m5c-ask button.yes{color:#26a69a}
.m5c-ask[hidden]{display:none}
.m5c-idea{flex:none;position:relative;left:auto;right:auto;bottom:auto;z-index:auto;margin:8px 0 0;max-height:min(28vh,200px);overflow:auto;background:var(--s1,var(--bg2,var(--bg)));border:1px solid var(--line);border-radius:12px;padding:8px 12px;box-sizing:border-box;-webkit-overflow-scrolling:touch}
.m5c-idea[hidden]{display:none!important}
.m5c-idea .h{font-size:12.5px;font-weight:700;color:var(--tx,var(--text));margin:0 0 4px;line-height:1.35}
.m5c-idea .r{display:flex;justify-content:space-between;gap:8px;padding:4px 0;border-top:1px solid var(--line);font-size:11.5px;color:var(--tx2,var(--text2),var(--muted,#7a8ba3));font-variant-numeric:tabular-nums;line-height:1.3}
.m5c-idea .r b{font-weight:700;color:var(--tx,var(--text))}
.m5c-idea .s{color:var(--up,var(--green,#26a69a))}.m5c-idea .x{color:var(--dn,var(--red,#ef5350))}.m5c-idea .g{color:var(--gold,var(--ap-gold,#d97706))}
html.is-real .m5c-idea .h,html.is-real .m5c-idea .g{color:var(--gold,#fbbf24)}`;
  document.head.appendChild(st);

  function setMarket(raw, userPick) {
    const m = resolve(raw); S.mt5Name = m[0]; S.deriv = m[1]; S.sub = m[2]; if (userPick) S.pick = true;
    $('m5cSymName').textContent = S.mt5Name;
    $('m5cSub').textContent = S.sub;
  }
  function configuredSymbol() {
    if (savedSym && !window.ATSMT5) return savedSym;
    const d = window.ATSMT5 && window.ATSMT5.data && window.ATSMT5.data();
    const ea = d && d.ea || {};
    const inp = $('m5_symbol');
    return (inp && inp.value && inp.value.trim()) || (ea.settings && ea.settings.symbol) || (ea.symbol && ea.symbol.name) || S.mt5Name;
  }
  function followConfig() {
    if (S.pick) return;
    const raw = configuredSymbol(), next = resolve(raw);
    if (next[1] !== S.deriv) { setMarket(raw, false); if (S.visible) load(); }
    else setMarket(raw, false);
  }
  setMarket(configuredSymbol(), false);

  function syncUI() {
    $('m5cTfLab').textContent = S.tf;
    const top = $('m5cTfTop'); if (top) top.textContent = S.tf;
    document.querySelectorAll('#m5cTfRow button').forEach(b => b.classList.toggle('on', b.dataset.tf === S.tf));
    $('m5cBulb').classList.toggle('on', S.ideas); $('m5cIdea').hidden = !S.ideas;
  }
  function marketList() {
    const d = window.ATSMT5 && window.ATSMT5.data && window.ATSMT5.data();
    const extra = (d && (d.symbols || d.markets || (d.ea && (d.ea.symbols || d.ea.markets)))) || [];
    const out = [], seen = new Set();
    const add = raw => {
      const name = typeof raw === 'string' ? raw : (raw && (raw.name || raw.symbol || raw[0]));
      if (!name) return; const m = resolve(name); if (seen.has(m[1])) return; seen.add(m[1]); out.push(m);
    };
    extra.forEach(add); MARKETS.forEach(m => add(m[0]));
    const rank = n => /^Volatility/i.test(n) ? 0 : /^Jump/i.test(n) ? 1 : /^Crash|^Boom/i.test(n) ? 2 : 3;
    out.sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0]));
    return out;
  }
  function hasOpenPos() {
    if (S.pos && S.pos.length) return true;
    const d = window.ATSMT5 && window.ATSMT5.data && window.ATSMT5.data();
    return !!(d && d.ea && d.ea.position);
  }
  const pop = $('m5cPop'), askEl = $('m5cAsk');
  function closePop() { pop.hidden = true; pop.className = 'm5c-pop'; pop.innerHTML = ''; }
  function closeAsk() { if (!askEl) return; askEl.hidden = true; askEl.innerHTML = ''; }
  function tinyConfirm(text) {
    return new Promise(res => {
      closePop();
      askEl.innerHTML = `<p>${esc(text)}</p><div class="row"><button type="button" data-no>Cancel</button><button type="button" class="yes" data-yes>Switch</button></div>`;
      askEl.hidden = false;
      const done = ok => { closeAsk(); res(ok); };
      askEl.querySelector('[data-yes]').onclick = () => done(true);
      askEl.querySelector('[data-no]').onclick = () => done(false);
    });
  }
  async function pickSymbol(name) {
    const m = resolve(name);
    if (m[1] === S.deriv && m[0] === S.mt5Name) { closePop(); return; }
    if (hasOpenPos()) {
      const ok = await tinyConfirm('A trade is open on ' + S.mt5Name + '. Switch the EA to ' + m[0] + '?');
      if (!ok) return;
    }
    closePop();
    setMarket(m[0], true);
    try { localStorage.setItem('an.mt5.sym', S.mt5Name); } catch (e) { }
    load();
    const M = window.ATSMT5;
    if (M && M.saveSymbol) { const ok = await M.saveSymbol(S.mt5Name); if (ok) S.pick = false; }
  }
  const tfRow = $('m5cTfRow');
  function closeTf() { if (tfRow) tfRow.classList.remove('open'); }
  function openTf() { closePop(); closeAsk(); if (tfRow) { syncUI(); tfRow.classList.add('open'); } }
  function toggleTf(e) { if (e) e.stopPropagation(); if (tfRow && tfRow.classList.contains('open')) closeTf(); else openTf(); }
  $('m5cSymBtn').addEventListener('click', e => {
    e.stopPropagation(); closeAsk();
    if (e.target.closest('b')) return toggleTf(e);
    closeTf();
    if (!pop.hidden && pop.dataset.kind === 'sym') return closePop();
    pop.dataset.kind = 'sym'; pop.hidden = false;
    pop.className = 'm5c-pop';
    pop.innerHTML = marketList().map(m => `<button type="button" data-sym="${m[0]}" class="${m[1] === S.deriv ? 'on' : ''}">${m[0]}</button>`).join('');
  });
  pop.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.sym) pickSymbol(b.dataset.sym);
  });
  $('m5cTfTop').addEventListener('click', toggleTf);
  tfRow.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || !b.dataset.tf) return;
    e.stopPropagation();
    S.tf = b.dataset.tf; localStorage.setItem('an.mt5.tf', S.tf); syncUI(); closeTf(); load();
  });
  document.addEventListener('click', e => { if (!e.target.closest('#m5cPop,#m5cSymBtn,#m5cAsk,#m5cTfRow,#m5cTfTop')) { closePop(); closeAsk(); closeTf(); } });
  $('m5cBulb').addEventListener('click', () => { S.ideas = !S.ideas; localStorage.setItem('an.mt5.ideas', S.ideas ? '1' : '0'); syncUI(); analyze(); requestAnimationFrame(() => draw()); });

  /* ---------- positions ---------- */
  function mockPos() {
    const last = S.c[S.c.length - 1], px = last ? last.close : 946500;
    const g = gran(), back = S.c.length > 24 ? S.c[S.c.length - 19] : last;
    const ep = (back && back.epoch) || Math.floor(Date.now() / 1000) - 18 * g;
    const lots = 0.005, open = +(px - 80).toFixed(2), tp = +(open + 200).toFixed(2), sl = +(open - 600).toFixed(2), price = px;
    const profit = r2((price - open) * lots);
    return {
      ok: true, mock: true,
      symbol: { name: S.mt5Name, digits: 2, point: 0.01 },
      account: { balance: 9954.33, equity: r2(9954.33 + profit), currency: 'USD', demo: true, floating: profit },
      positions: [{ ticket: 0, type: 'buy', dir: 'up', symbol: S.mt5Name, open_time: ep, open, volume: lots, lots, sl, tp, price, profit, tp_usd: 1, sl_usd: 3 }],
      deals: [], floating: profit
    };
  }
  const useMock = () => { try { return /(?:^|[?&])mt5mock=1(?:&|$)/.test(location.search) || localStorage.getItem('an.mt5.mock') === '1' || window.__mt5chartMock; } catch (e) { return !!window.__mt5chartMock; } };
  function shape(raw) {
    const ea = (raw && raw.ea) || raw || {}, acc = ea.account || {}, sym = ea.symbol || {}, pos = ea.position;
    const positions = [];
    if (pos && (pos.ticket || pos.open)) positions.push({
      ticket: pos.ticket, type: pos.dir === 'up' ? 'buy' : 'sell', dir: pos.dir, symbol: sym.name || '',
      open_time: pos.opened, open: pos.open, volume: pos.lots, lots: pos.lots, sl: pos.sl || 0, tp: pos.tp || 0,
      price: pos.price, profit: pos.profit, tp_usd: pos.tp_usd, sl_usd: pos.sl_usd
    });
    const deals = (ea.trades || []).slice(0, 20).map(x => ({ ticket: x.pos, type: x.dir === 'up' ? 'buy' : 'sell', dir: x.dir, lots: x.lots, open_t: x.open_t, close_t: x.close_t, open: x.open, close: x.close, profit: x.profit }));
    const floating = positions.reduce((s, p) => s + (+p.profit || 0), 0);
    return { ok: true, symbol: sym, account: { balance: acc.balance, equity: acc.equity, currency: acc.currency || 'USD', demo: acc.demo !== false && acc.demo !== 'false', floating }, positions, deals, floating };
  }
  function take(d) {
    if (!d) return;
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
    if (S.sym && S.sym.name && !S.pick) setMarket(S.sym.name, false);
    draw();
  }
  async function pullPos() {
    if (useMock()) { take(mockPos()); return; }
    const live = window.ATSMT5 && window.ATSMT5.data && window.ATSMT5.data();
    if (live && (live.ea || live.ok)) { take(shape(live)); return; }
    try {
      /* browser only: no MT5 server bridge */
    } catch (e) { S.err = e.message || ''; }
  }
  let pollT = 0;
  function poll(now) {
    clearTimeout(pollT);
    if (!S.visible) return;
    const go = async () => { if (!S.visible || document.hidden) { pollT = setTimeout(() => poll(true), 2000); return; } followConfig(); await pullPos(); pollT = setTimeout(() => poll(true), S.pos.length ? 1500 : 2000); };
    if (now) go(); else pollT = setTimeout(go, 200);
  }

  /* ---------- data ---------- */
  let ws = null, gen = 0;
  const tfSec = () => (TFS.find(t => t[0] === S.tf) || TFS[1])[1];
  const gran = () => { const s = tfSec(); return s > 86400 ? 86400 : s; };
  const histCount = more => (S.tf === 'W1' || S.tf === 'MN') ? (more ? 1500 : 2000) : (more ? 300 : 200);
  function bucketStart(ep, tf) {
    tf = tf || S.tf;
    if (tf === 'W1') { const d = new Date(ep * 1000), mon = (d.getUTCDay() + 6) % 7; return Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - mon) / 1000); }
    if (tf === 'MN') { const d = new Date(ep * 1000); return Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000); }
    const s = tfSec(); return Math.floor(ep / s) * s;
  }
  function nextBucket(ep) {
    if (S.tf === 'MN') { const d = new Date(ep * 1000); return Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) / 1000); }
    if (S.tf === 'W1') return bucketStart(ep, 'W1') + 604800;
    const g = gran(); return Math.floor(ep / g) * g + g;
  }
  function aggregate(rows) {
    const tf = S.tf;
    const mapped = rows.map(c => ({ epoch: +c.epoch, open: +c.open, high: +c.high, low: +c.low, close: +c.close }));
    if (tf !== 'W1' && tf !== 'MN') return mapped;
    const map = new Map();
    for (const c of mapped) {
      const k = bucketStart(c.epoch, tf);
      let o = map.get(k);
      if (!o) map.set(k, { epoch: k, open: c.open, high: c.high, low: c.low, close: c.close });
      else { o.high = Math.max(o.high, c.high); o.low = Math.min(o.low, c.low); o.close = c.close; }
    }
    return [...map.values()].sort((a, b) => a.epoch - b.epoch);
  }
  function load() {
    if (!S.visible) return; if (G.p || G.held) { G.reload = 1; return; } const my = ++gen; S.off = null; S.offR = 0; S.more = false; S.noMore = false; S.c = []; S.idea = null; S.ylo = S.yhi = null; S._snapY = 1; draw();
    if (ws) try { ws.onclose = null; ws.close(); } catch (e) { }
    const w = ws = new WebSocket(WS);
    w.onopen = () => { w.send(JSON.stringify({ ticks_history: S.deriv, style: 'candles', granularity: gran(), count: histCount(false), end: 'latest', req_id: 1 })); w.send(JSON.stringify({ ticks: S.deriv, subscribe: 1, req_id: 2 })); w.send(JSON.stringify({ time: 1, req_id: 3 })); };
    w.onmessage = e => { if (my !== gen) return; let m; try { m = JSON.parse(e.data); } catch (_) { return; }
      if (m.msg_type === 'time' && +m.time > 0) { const o = +m.time - Date.now() / 1000; if (S.off == null || o > S.off) S.off = o; }
      if (m.candles && m.req_id === 4) { prepend(m.candles); }
      else if (m.candles) { S.c = aggregate(m.candles); S.pip = pipOf(m.candles); analyze(); if (useMock()) pullPos(); draw(); }
      else if (m.tick && S.c.length) onTick(+m.tick.epoch, +m.tick.quote, m.tick.pip_size); };
    w.onclose = () => { if (my === gen && S.visible) setTimeout(() => { if (my === gen && S.visible) { if (G.p || G.held) G.reload = 1; else load(); } }, 3000); };
  }
  function prepend(cs) { S.more = false; const first = S.c.length ? S.c[0].epoch : Infinity;
    const add = aggregate(cs).filter(c => c.epoch < first);
    if (!add.length) { S.noMore = true; return; } S.c = add.concat(S.c); analyze(); draw(); /* offR is from the right edge, so a left prepend does not jump the view */ }
  function loadMore() { if (S.more || S.noMore || !ws || ws.readyState !== 1 || !S.c.length || G.p || G.held) return; S.more = true;
    ws.send(JSON.stringify({ ticks_history: S.deriv, style: 'candles', granularity: gran(), count: histCount(true), end: S.c[0].epoch - 1, req_id: 4 })); setTimeout(() => { S.more = false; }, 8000); }
  function pipOf(cs) { let d = 2; for (const c of cs.slice(-20)) { const s = String(c.close); const i = s.indexOf('.'); if (i >= 0) d = Math.max(d, s.length - i - 1); } return Math.min(d, 5); }
  let lastAn = 0;
  function onTick(ep, q, pip) {
    { const o = ep - Date.now() / 1000; if (S.off == null || o > S.off) S.off = o; }
    if (pip != null && isFinite(+pip)) S.pip = Math.max(0, Math.min(5, Math.round(-Math.log10(+pip)) || S.pip));
    const open = bucketStart(ep), last = S.c[S.c.length - 1];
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

  /* ---------- countdown (Deriv server time) ---------- */
  const srvNow = () => Date.now() / 1000 + (S.off || 0) + 0.3;
  function left() { return Math.max(0, nextBucket(srvNow()) - srvNow()); }
  function fmtLeft(t) {
    const p = n => String(n).padStart(2, '0');
    const d = Math.floor(t / 86400), h = Math.floor((t % 86400) / 3600), m = Math.floor((t % 3600) / 60), sc = Math.floor(t % 60);
    if (d > 0) return d + 'd ' + p(h) + ':' + p(m);
    if (tfSec() > 3600) return h + ':' + p(m) + ':' + p(sc);
    return p(m) + ':' + p(sc);
  }
  function fmtTime(ep) {
    const d = new Date((+ep + 3 * 3600) * 1000);
    const p = n => String(n).padStart(2, '0');
    const mon = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getUTCMonth()];
    if (tfSec() >= 604800) return mon + ' ' + d.getUTCFullYear();
    if (tfSec() >= 86400) return d.getUTCDate() + ' ' + mon;
    return d.getUTCDate() + ' ' + mon + ' ' + p(d.getUTCHours()) + ':' + p(d.getUTCMinutes());
  }
  setInterval(() => { if (!S.visible || document.hidden || S.off == null) return;
    const now = srvNow(), open = bucketStart(now), last = S.c[S.c.length - 1];
    if (last && open > last.epoch) { S.c.push({ epoch: open, open: last.close, high: last.close, low: last.close, close: last.close }); if (S.c.length > 5000) S.c.shift(); if (S.offR > 0) S.offR++; analyze(); }
    S.exits = S.exits.filter(x => x.until > Date.now());
    draw(); }, 1000);

  /* ---------- draw ---------- */
  const cv = $('m5cCanvas'), wrap = $('m5cWrap');
  let cvsW = 0, cvsH = 0, cvsDpr = 0, ctx = null;
  function sizeCanvas() {
    const dpr = window.devicePixelRatio || 1, w = wrap.clientWidth, h = wrap.clientHeight;
    if (!w || !h) return null;
    if (w !== cvsW || h !== cvsH || dpr !== cvsDpr || !ctx) {
      cv.width = Math.floor(w * dpr); cv.height = Math.floor(h * dpr);
      cv.style.width = w + 'px'; cv.style.height = h + 'px';
      ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cvsW = w; cvsH = h; cvsDpr = dpr; G.resized = (G.resized || 0) + 1;
    }
    return { x: ctx, w, h, dpr };
  }
  let raf = 0;
  function draw() { if (raf) return; raf = requestAnimationFrame(tick); }
  function tick() {
    raf = 0;
    if (!G.p && !G.md && G.vx) {
      const maxR = Math.max(0, S.c.length - 8);
      S.offR = Math.max(0, Math.min(maxR, (S.offR || 0) + G.vx));
      G.vx *= 0.92;
      if (Math.abs(G.vx) < 0.002 || S.offR <= 0 || S.offR >= maxR) { G.vx = 0; if ((S.offR || 0) < 0.02) S.offR = 0; }
    }
    paint();
    if (G.vx || S._yNeed) draw();
  }
  function flingFromPts() {
    const pts = G.pts; if (!pts || pts.length < 2) return 0;
    const b = pts[pts.length - 1]; let i = pts.length - 2;
    while (i > 0 && b.t - pts[i].t < 80) i--;
    const a = pts[i], dt = b.t - a.t;
    if (dt < 16 || dt > 240) return 0;
    const v = ((b.x - a.x) / dt) * 16.67 / (S.bw || 1);
    return Math.abs(v) > 0.04 ? v : 0;
  }
  function notePt(x) { const t = performance.now(); G.pts.push({ t, x }); if (G.pts.length > 8) G.pts.shift(); }
  function rr(x, X, Y, W, H, r) { if (x.roundRect) x.roundRect(X, Y, W, H, r); else x.rect(X, Y, W, H); }
  function niceTicks(lo, hi, n) {
    const sp = hi - lo || 1, raw = sp / n, pow = Math.pow(10, Math.floor(Math.log10(raw))), err = raw / pow;
    const step = (err >= 7.5 ? 10 : err >= 3 ? 5 : err >= 1.5 ? 2 : 1) * pow;
    const a = Math.ceil(lo / step) * step, out = [];
    for (let v = a; v <= hi + step * 0.01; v = +(v + step).toFixed(10)) out.push(v);
    return out;
  }
  function paint() {
    if (!S.visible) return;
    const sz = sizeCanvas(); if (!sz) return; const { x, w, h } = sz;
    const P = pal(); x.fillStyle = P.bg; x.fillRect(0, 0, w, h);
    const pad = { l: 4, r: 68, t: 38, b: 22 }, pw = w - pad.l - pad.r, ph = h - pad.t - pad.b;
    if (S.c.length < 2) { x.fillStyle = P.axis; x.font = '400 11px system-ui, sans-serif'; x.fillText('Loading…', pad.l + 8, pad.t + 20); S._yNeed = 0; return; }
    if (!S.bw) S.bw = Math.max(2, Math.min(22, pw / 90));
    const cw = S.bw, cnt = Math.max(12, pw / cw), maxR = Math.max(0, S.c.length - 8); S.offR = Math.max(0, Math.min(maxR, S.offR || 0));
    const endFrac = S.c.length - S.offR, startFrac = endFrac - cnt, step = cw;
    const i0 = Math.max(0, Math.floor(startFrac)), i1 = Math.min(S.c.length, Math.ceil(endFrac));
    const cs = S.c.slice(i0, i1), off = i0;
    if (startFrac < 20) loadMore(); $('m5cLive').hidden = S.offR < 0.15;
    let lo = Infinity, hi = -Infinity; for (const c of cs) { lo = Math.min(lo, c.low); hi = Math.max(hi, c.high); }
    const I = S.ideas && S.idea; if (I && I.fib) { [I.fib.r618, I.fib.r786].forEach(v => { if (v > lo - (hi - lo) * 0.3 && v < hi + (hi - lo) * 0.3) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }); }
    // Fit every visible candle plus entry/TP/SL, then ~8% pad. Do not crop the swing to the trade.
    for (const p of S.pos) [p.open, p.tp, p.sl].forEach(v => { if (+v) { lo = Math.min(lo, +v); hi = Math.max(hi, +v); } });
    const sp = (hi - lo) || 1; lo -= sp * 0.08; hi += sp * 0.08;
    if (S.ylo == null || S.yhi == null || S._snapY) { S.ylo = lo; S.yhi = hi; S._snapY = 0; }
    else { const k = 0.22; S.ylo += (lo - S.ylo) * k; S.yhi += (hi - S.yhi) * k; }
    S._yNeed = Math.abs(S.ylo - lo) + Math.abs(S.yhi - hi) > (hi - lo) * 0.001;
    lo = S.ylo; hi = S.yhi;
    if (S.ys && S.ys !== 1) { const mid = (lo + hi) / 2, half = (hi - lo) / 2 * S.ys; lo = mid - half; hi = mid + half; }
    const Y = v => pad.t + (hi - v) / (hi - lo) * ph, X = i => pad.l + (i0 + i - startFrac + 0.5) * step;
    function Xep(ep) {
      if (!S.c.length) return pad.l;
      let i = 0; for (; i < S.c.length; i++) if (S.c[i].epoch > ep) break; i = Math.max(0, i - 1);
      const g = gran(), frac = g ? Math.max(0, Math.min(1.2, (ep - S.c[i].epoch) / g)) : 0;
      return X((i + frac) - off);
    }
    const nowX = Xep(S.c[S.c.length - 1].epoch + gran() * 0.15) + 10;
    // fine dotted grid + plain price scale
    x.strokeStyle = P.grid; x.lineWidth = 1; x.setLineDash([1, 3]); x.fillStyle = P.axis; x.font = '400 10px system-ui, sans-serif'; x.textAlign = 'left';
    const ticks = niceTicks(lo, hi, 10);
    let lastLy = -99; const seen = new Set();
    for (const v of ticks) {
      const y = Math.round(Y(v)) + 0.5, lab = fx(v);
      if (y < pad.t + 6 || y > pad.t + ph - 2 || seen.has(lab) || Math.abs(y - lastLy) < 12) continue;
      seen.add(lab); lastLy = y;
      x.beginPath(); x.moveTo(pad.l, y); x.lineTo(w - pad.r, y); x.stroke();
      x.setLineDash([]); x.fillStyle = P.axis; x.fillText(lab, w - pad.r + 6, y + 3); x.setLineDash([1, 3]);
    }
    const tStep = Math.max(1, Math.round(cs.length / 4));
    x.font = '400 9.5px system-ui, sans-serif';
    for (let i = 0; i < cs.length; i += tStep) {
      const cx = Math.round(X(i)) + 0.5, tx = X(i);
      if (tx < 36 || tx > w - pad.r - 8) continue;
      x.beginPath(); x.moveTo(cx, pad.t); x.lineTo(cx, pad.t + ph); x.stroke();
      x.setLineDash([]); x.fillStyle = P.axis; x.textAlign = 'center'; x.fillText(fmtTime(cs[i].epoch), tx, h - 6); x.setLineDash([1, 3]);
    }
    x.setLineDash([]);
    // latest-bar triangle
    const lx = X(cs.length - 1);
    x.fillStyle = P.axis; x.beginPath(); x.moveTo(lx, h - 18); x.lineTo(lx - 4, h - 12); x.lineTo(lx + 4, h - 12); x.fill();

    x.save(); x.beginPath(); x.rect(pad.l, pad.t, pw, ph); x.clip();
    if (I) {
      const band = Math.max(I.A * 0.15, (hi - lo) * 0.004);
      for (const L of I.lv) { if (L.price < lo || L.price > hi) continue; const rgb = L.price <= cs[cs.length - 1].close ? P.sup : P.res, a = L.strength === 'strong' ? 0.18 : L.strength === 'medium' ? 0.12 : 0.07;
        const y1 = Y(L.price + band), y2 = Y(L.price - band); x.fillStyle = `rgba(${rgb},${a})`; x.fillRect(pad.l, y1, pw, Math.max(2, y2 - y1));
        x.strokeStyle = `rgba(${rgb},.65)`; x.beginPath(); x.moveTo(pad.l, Y(L.price)); x.lineTo(w - pad.r, Y(L.price)); x.stroke(); }
      if (I.fib) { x.strokeStyle = P.fib; x.setLineDash([4, 4]); x.fillStyle = P.fib; x.font = '400 9px system-ui, sans-serif'; x.textAlign = 'left';
        [['61.8', I.fib.r618], ['78.6', I.fib.r786]].forEach(([t, v]) => { if (v < lo || v > hi) return; const y = Math.round(Y(v)) + 0.5; x.beginPath(); x.moveTo(pad.l, y); x.lineTo(w - pad.r, y); x.stroke(); x.fillText(t, pad.l + 4, y - 3); });
        x.setLineDash([]); }
    }
    // thin teal / salmon candles
    const bw = Math.max(0.8, Math.min(10, step * 0.55));
    cs.forEach((c, i) => {
      const up = c.close >= c.open, cx = X(i), col = up ? P.up : P.dn;
      x.strokeStyle = col; x.lineWidth = 1; x.beginPath(); x.moveTo(cx, Y(c.high)); x.lineTo(cx, Y(c.low)); x.stroke();
      x.fillStyle = col;
      const y1 = Y(Math.max(c.open, c.close)), y2 = Y(Math.min(c.open, c.close)), bh = Math.max(1, y2 - y1);
      x.fillRect(cx - bw / 2, y1, bw, bh);
    });
    if (I) for (const m of I.br) { const i = m.i - off; if (i < 0 || i >= cs.length) continue; const c = cs[i], cx = X(i), upm = m.dir === 'up';
      const y = upm ? Y(c.low) + 10 : Y(c.high) - 10; x.fillStyle = upm ? P.up : P.dn; x.beginPath();
      if (upm) { x.moveTo(cx, y - 5); x.lineTo(cx - 4, y + 2); x.lineTo(cx + 4, y + 2); } else { x.moveTo(cx, y + 5); x.lineTo(cx - 4, y - 2); x.lineTo(cx + 4, y - 2); }
      x.fill(); }

    const tradeLabels = [];
    for (const p of S.pos) drawTrade(x, p, { Xep, Y, w, pad, P, nowX }, tradeLabels);
    const now = Date.now();
    for (const ex of S.exits) {
      const a = Math.max(0, (ex.until - now) / 2200), cx = Xep(ex.t), cy = Y(ex.close);
      x.globalAlpha = a; x.fillStyle = ex.dir === 'up' ? P.up : P.dn; x.beginPath(); x.arc(cx, cy, 3, 0, Math.PI * 2); x.fill(); x.globalAlpha = 1;
    }
    x.restore();
    placeLabels(x, tradeLabels, pad, h);

    // dashed teal current-price line + tag with countdown underneath
    const lc = S.c[S.c.length - 1].close, ly = Math.max(pad.t + 16, Math.min(pad.t + ph - 16, Y(lc)));
    x.strokeStyle = P.tag; x.setLineDash([4, 3]); x.lineWidth = 1; x.beginPath(); x.moveTo(pad.l, ly); x.lineTo(w - pad.r, ly); x.stroke(); x.setLineDash([]); x.lineWidth = 1;
    const tw = pad.r, hasCd = S.off != null, th = hasCd ? 30 : 16;
    let ty = ly - (hasCd ? 10 : 8); ty = Math.max(pad.t - 2, Math.min(h - pad.b - th - 2, ty));
    x.fillStyle = P.tag; x.beginPath(); rr(x, w - pad.r, ty, tw, th, 0); x.fill();
    x.fillStyle = P.tagTx; x.font = '600 10.5px system-ui, sans-serif'; x.textAlign = 'left'; x.fillText(fx(lc), w - pad.r + 5, ty + 12);
    if (hasCd) { x.font = '500 9.5px system-ui, sans-serif'; x.fillText(fmtLeft(left()), w - pad.r + 5, ty + 24); }
    if (S._trace) { const idx = (S._traceIdx != null) ? S._traceIdx : Math.min(S.c.length - 1, Math.max(0, Math.floor(endFrac - 1))); S._trace.push({ t: performance.now(), offR: S.offR, bw: S.bw, startFrac, endFrac, xFixed: X(idx - i0), idx, ylo: lo, yhi: hi, n: S.c.length, resized: G.resized || 0 }); }
  }

  function placeLabels(x, labels, pad, H) {
    if (!labels.length) return;
    x.font = '600 9.5px system-ui, sans-serif';
    labels.forEach(L => { L.w = Math.ceil(x.measureText(L.text).width) + 10; L.h = 15; });
    const minY = pad.t + 2, maxY = H - pad.b - 17;
    labels.sort((a, b) => (a.pri || 0) - (b.pri || 0) || a.y - b.y);
    // hide the lowest-priority label if it would sit on another
    const kept = [];
    for (const L of labels) {
      L.y = Math.min(maxY, Math.max(minY, L.y));
      const hit = kept.some(k => Math.abs(k.y - L.y) < 15);
      if (hit && (L.pri || 0) >= 1) continue; // hide lot / live P/L if they would overlap TP/SL
      if (hit) L.y = (kept[kept.length - 1].y + 16);
      if (L.y > maxY) continue;
      kept.push(L);
    }
    kept.sort((a, b) => a.y - b.y);
    for (let i = 1; i < kept.length; i++) if (kept[i].y < kept[i - 1].y + 16) kept[i].y = kept[i - 1].y + 16;
    for (const L of kept) {
      if (L.y > maxY) continue;
      const xx = Math.max(pad.l + 4, Math.min(L.x, (wrap.clientWidth - pad.r - 10)) - L.w);
      x.fillStyle = L.bg; x.beginPath(); rr(x, xx, L.y, L.w, L.h, 3); x.fill();
      x.fillStyle = L.fg; x.textAlign = 'left'; x.fillText(L.text, xx + 5, L.y + 11);
    }
  }
  function drawTrade(x, p, G, labels) {
    const { Xep, Y, w, pad, P, nowX } = G;
    const buy = p.dir === 'up' || p.type === 'buy';
    const entry = +p.open, cur = +(p.price != null ? p.price : (S.c.at(-1) || {}).close), tp = +p.tp || 0, sl = +p.sl || 0;
    const x0 = Xep(+p.open_time || S.c[0].epoch), x1 = Math.max(x0 + 28, Math.min(w - pad.r - 4, nowX));
    const bw = Math.max(16, x1 - x0), ye = Y(entry), hasTp = tp > 0, hasSl = sl > 0;
    if (hasTp) {
      const top = Math.min(ye, Y(tp)), h = Math.max(2, Math.abs(Y(tp) - ye));
      x.fillStyle = `rgba(${P.tp},.13)`; x.fillRect(x0, top, bw, h);
      x.strokeStyle = `rgba(${P.tp},.85)`; x.lineWidth = 1; x.strokeRect(x0 + 0.5, top + 0.5, bw - 1, h - 1);
    }
    if (hasSl) {
      const top = Math.min(ye, Y(sl)), h = Math.max(2, Math.abs(Y(sl) - ye));
      x.fillStyle = `rgba(${P.sl},.13)`; x.fillRect(x0, top, bw, h);
      x.strokeStyle = `rgba(${P.sl},.85)`; x.lineWidth = 1; x.strokeRect(x0 + 0.5, top + 0.5, bw - 1, h - 1);
    }
    if (cur && cur !== entry) {
      const top = Math.min(ye, Y(cur)), h = Math.max(1, Math.abs(Y(cur) - ye));
      const win = buy ? cur >= entry : cur <= entry;
      x.fillStyle = win ? `rgba(${P.tp},.16)` : `rgba(${P.sl},.16)`;
      x.fillRect(x0, top, bw, h);
    }
    x.strokeStyle = P.entry; x.lineWidth = 1; x.beginPath(); x.moveTo(x0, ye); x.lineTo(x0 + bw, ye); x.stroke();
    x.fillStyle = buy ? P.up : P.dn; x.beginPath();
    if (buy) { x.moveTo(x0, ye - 7); x.lineTo(x0 - 5, ye + 2); x.lineTo(x0 + 5, ye + 2); }
    else { x.moveTo(x0, ye + 7); x.lineTo(x0 - 5, ye - 2); x.lineTo(x0 + 5, ye - 2); }
    x.closePath(); x.fill();
    const lots = p.lots != null ? p.lots : p.volume;
    const right = x0 + bw - 2;
    const add = (text, y, bg, fg, pri, xx) => labels.push({ text, x: xx != null ? xx : right, y: y - 7, bg, fg, pri: pri || 0 });
    // Keep the lot tag on the entry, well left of the current-price tag.
    add('Lot ' + lots, ye - (buy ? 10 : -10), P.entry, '#fff', 1, x0 + Math.max(40, Math.min(bw * 0.45, bw - 8)));
    if (hasTp) add('TP ' + fx(tp) + ' · ' + money(p.tp_usd != null ? p.tp_usd : 0, true), Y(tp), `rgb(${P.tp})`, '#fff', 0);
    if (hasSl) add('SL ' + fx(sl) + ' · ' + money(p.sl_usd != null ? -Math.abs(p.sl_usd) : 0, true), Y(sl), `rgb(${P.sl})`, '#fff', 0);
    if (p.profit != null && isFinite(+p.profit)) {
      const win = +p.profit >= 0;
      add(money(p.profit, true), Y(cur || entry), win ? `rgb(${P.tp})` : `rgb(${P.sl})`, '#fff', 2);
    }
  }

  /* ---------- gestures ---------- */
  S.bw = +localStorage.getItem('an.mt5.bw') || 0;
  const clampBw = v => Math.max(2, Math.min(22, v));
  const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  function zoomAt(nbw, cx, fromBw, fromOff) {
    const r = cv.getBoundingClientRect(), pw = r.width - 72;
    const bw0 = fromBw != null ? fromBw : S.bw, off0 = fromOff != null ? fromOff : (S.offR || 0);
    const fromR = Math.max(0, (pw - (cx - r.left - 4)) / bw0);
    const nb = clampBw(nbw); S.offR = Math.max(0, off0 + fromR - fromR * bw0 / nb); S.bw = nb; draw();
  }
  S.ys = 1;
  const onAxis = X => { const r = cv.getBoundingClientRect(); return X - r.left > r.width - 68; };
  cv.addEventListener('touchstart', e => {
    const t = e.touches; G.held = 1; G.vx = 0; G.pts = [];
    if (t.length === 2) G.p = { mode: 'pinch', d: dist(t), bw: S.bw, offR: S.offR || 0 };
    else if (t.length === 1 && onAxis(t[0].clientX)) G.p = { mode: 'yscale', y: t[0].clientY, ys: S.ys, moved: 0, t0: Date.now(), axis: 1 };
    else if (t.length === 1) { G.p = { mode: 'pan', x: t[0].clientX, offR: S.offR || 0, moved: 0, t0: Date.now() }; notePt(t[0].clientX); }
    e.preventDefault();
  }, { passive: false });
  cv.addEventListener('touchmove', e => { const t = e.touches; if (!G.p) return; e.preventDefault();
    if (G.p.mode === 'pinch' && t.length === 2) { const cx = (t[0].clientX + t[1].clientX) / 2; zoomAt(G.p.bw * dist(t) / G.p.d, cx, G.p.bw, G.p.offR); }
    else if (G.p.mode === 'yscale' && t.length === 1) { const dy = t[0].clientY - G.p.y; G.p.moved = Math.max(G.p.moved, Math.abs(dy)); S.ys = Math.max(0.15, Math.min(8, G.p.ys * Math.exp(dy / 160))); draw(); }
    else if (G.p.mode === 'pan' && t.length === 1) { const dx = t[0].clientX - G.p.x; G.p.moved = Math.max(G.p.moved, Math.abs(dx)); S.offR = Math.max(0, G.p.offR + dx / S.bw); notePt(t[0].clientX); draw(); }
  }, { passive: false });
  let lastTap = 0;
  cv.addEventListener('touchend', e => { const p = G.p; if (e.touches.length) { if (e.touches.length === 1) { G.p = { mode: 'pan', x: e.touches[0].clientX, offR: S.offR || 0, moved: 9, t0: 0 }; G.pts = []; notePt(e.touches[0].clientX); } return; }
    G.p = null; G.held = 0; localStorage.setItem('an.mt5.bw', String(Math.round(S.bw * 10) / 10));
    if (p && (p.mode === 'pan' || p.mode === 'yscale') && p.moved < 6 && Date.now() - p.t0 < 300) { const now = Date.now(); if (now - lastTap < 320) { if (p.axis) { S.ys = 1; S._snapY = 1; G.vx = 0; draw(); } else toLive(); lastTap = 0; } else lastTap = now; }
    else if (p && p.mode === 'pan') G.vx = flingFromPts();
    if (G.reload) { G.reload = 0; load(); }
    draw(); });
  cv.addEventListener('wheel', e => { e.preventDefault(); if (e.ctrlKey || Math.abs(e.deltaY) > Math.abs(e.deltaX)) zoomAt(S.bw * (e.deltaY < 0 ? 1.12 : 0.89), e.clientX); else { S.offR = Math.max(0, (S.offR || 0) - e.deltaX / S.bw); draw(); } }, { passive: false });
  let md = null; cv.addEventListener('mousedown', e => { md = { x: e.clientX, y: e.clientY, offR: S.offR || 0, ys: S.ys, axis: onAxis(e.clientX) }; G.md = md; G.held = 1; G.vx = 0; G.pts = []; notePt(e.clientX); });
  window.addEventListener('mousemove', e => { if (!md) return; if (md.axis) S.ys = Math.max(0.15, Math.min(8, md.ys * Math.exp((e.clientY - md.y) / 160))); else { S.offR = Math.max(0, md.offR + (e.clientX - md.x) / S.bw); notePt(e.clientX); } draw(); });
  window.addEventListener('mouseup', () => { if (md && !md.axis) G.vx = flingFromPts(); md = null; G.md = null; G.held = 0; if (G.reload) { G.reload = 0; load(); } draw(); });
  cv.addEventListener('dblclick', e => { if (onAxis(e.clientX)) { S.ys = 1; S._snapY = 1; draw(); } else toLive(); });
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(n => wrap.addEventListener(n, e => e.preventDefault(), { passive: false }));
  function toLive() { S.offR = 0; S.ys = 1; G.vx = 0; S._snapY = 1; draw(); }
  $('m5cLive').addEventListener('click', toLive);
  window.addEventListener('resize', draw);
  window.addEventListener('orientationchange', () => setTimeout(draw, 80));
  new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
  new MutationObserver(draw).observe(document.body, { attributes: true, attributeFilter: ['class'] });

  function start() { if (S.visible) { draw(); return; } S.visible = true; host.hidden = false; syncUI(); followConfig(); load(); poll(true); }
  function stop() { S.visible = false; /* keep host in the page but idle */ if (ws) try { ws.close(); } catch (e) { } clearTimeout(pollT); }
  /* menu + view switching, same pattern as Charts */
  const item = document.createElement('button'); item.type = 'button'; item.className = 'app-menu-item'; item.id = 'menuMt5'; item.textContent = 'MT5';
  const place = () => { const after = $('menuCharts') || $('menuTrade') || menu.querySelector('.app-menu-item[data-view="bots"]'); if (after && item.previousElementSibling !== after) after.insertAdjacentElement('afterend', item); else if (!item.parentNode) menu.querySelector('.app-menu-sep').insertAdjacentElement('beforebegin', item); };
  place(); setTimeout(place, 800); setTimeout(place, 2500);
  $('menuBtnMt5').addEventListener('click', () => { if (typeof openMenu === 'function') openMenu(); else { menu.classList.add('open'); const bd = $('menuBackdrop'); if (bd) bd.classList.add('open'); } });
  const prevShow = window.showView;
  function showMt5() {
    if (typeof prevShow === 'function') { try { prevShow('viewMt5'); } catch (e) { } }
    ['viewHome', 'viewBots', 'viewTechnicals', 'viewAi', 'viewTrade', 'viewCharts', 'viewBuilder'].forEach(id => { const el = $(id); if (el) { el.hidden = true; el.classList.remove('active'); } });
    document.body.classList.remove('charts-full');
    view.hidden = false; view.classList.add('active');
    menu.querySelectorAll('.app-menu-item').forEach(b => b.classList.toggle('active', b === item));
    menu.classList.remove('open'); const bd = $('menuBackdrop'); if (bd) bd.classList.remove('open');
    document.body.classList.add('mt5-full');
    start();
    requestAnimationFrame(() => draw());
    window.scrollTo({ top: 0 });
  }
  if (typeof prevShow === 'function') window.showView = function (id) { if (id === 'viewMt5') return showMt5(); hide(); return prevShow.apply(this, arguments); };
  function hide() { if (!S.visible && view.hidden) return; document.body.classList.remove('mt5-full'); view.hidden = true; view.classList.remove('active'); item.classList.remove('active'); stop(); closePop(); closeAsk(); closeTf(); }
  item.addEventListener('click', () => showMt5());
  menu.addEventListener('click', e => { const b = e.target.closest('.app-menu-item'); if (b && b !== item) hide(); });
  // other views opened from inside a page (e.g. a bot card) also hide MT5
  new MutationObserver(() => { if (S.visible && ['viewHome', 'viewBots', 'viewTechnicals', 'viewAi', 'viewTrade', 'viewCharts', 'viewBuilder'].some(id => { const el = $(id); return el && !el.hidden; })) hide(); })
    .observe(document.querySelector('.container') || document.body, { attributes: true, subtree: true, attributeFilter: ['hidden'] });

  document.addEventListener('visibilitychange', () => { if (!document.hidden && S.visible) { if (!ws || ws.readyState > 1) load(); poll(true); } });
  syncUI();

  const VER = '5.12.12', vn = v => String(v || '0').split('.').reduce((a, x) => a * 1000 + (+x || 0), 0);
  const setV = () => { try { const m = document.querySelector('meta[name=app-version]'); if (m && vn(VER) > vn(m.content)) m.content = VER; } catch (e) { } };
  setV(); [1500, 5000, 10000].forEach(t => setTimeout(setV, t));
  window.AnalyzerMt5Chart = { show: start, hide: stop, state: S, setMarket, draw, zoomAt, G, prepend };
})();
