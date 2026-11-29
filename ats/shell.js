/* Deriv Analyzer app shell (v4.19): ☰ → "Deriv ATS" opens the full ATS inside the same app
 * (kept alive in a layer, so Analyzer bots and ATS keep running while you switch). */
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
