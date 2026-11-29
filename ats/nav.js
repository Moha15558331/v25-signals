/* Deriv ATS ↔ Deriv Analyzer bridge (v4.19). Adds the ☰ menu to the ATS header; inside the
 * app shell it opens the shared menu, opened on its own it goes back to the Analyzer. */
(() => {
  const inShell = window.parent !== window && (() => { try { return window.parent.location.origin === location.origin; } catch (e) { return false; } })();
  const up = m => { try { window.parent.postMessage(m, location.origin); } catch (e) { } };
  const root = document.documentElement; root.classList.add(inShell ? 'in-shell' : 'no-shell');
  const brand = document.querySelector('.top-inner .brand');
  if (brand) {
    const b = brand.querySelector('b'); if (b) b.innerHTML = 'Deriv <i>ATS</i>';
    const m = document.createElement('button'); m.type = 'button'; m.className = 'shell-menu'; m.setAttribute('aria-label', 'Menu');
    m.innerHTML = '<svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
    m.onclick = () => { if (inShell) up({ type: 'ats:menu' }); else location.href = './index.html'; };
    brand.parentNode.insertBefore(m, brand);
  }
  /* Theme (v4.25): Auto keeps following the phone after resume (iOS PWAs miss change events);
   * the setting key 'ats.theme2' is shared with the Analyzer, so only the choice is passed, never the colour. */
  const KEY = 'ats.theme2', mq = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
  const pref = () => { try { const v = localStorage.getItem(KEY); return v === 'light' || v === 'dark' ? v : 'auto'; } catch (e) { return 'auto'; } };
  const want = () => { const p = pref(); return p === 'dark' || (p === 'auto' && (mq ? mq.matches : true)) ? 'dark' : 'light'; };
  const recheck = () => { if (!document.hidden && window.ATSApp && root.dataset.theme !== want()) window.ATSApp.setTheme(pref()); };
  if (mq) { if (mq.addEventListener) mq.addEventListener('change', recheck); else if (mq.addListener) mq.addListener(recheck); }
  document.addEventListener('visibilitychange', recheck); window.addEventListener('pageshow', recheck); window.addEventListener('focus', recheck);
  window.addEventListener('storage', e => { if (e.key === KEY && window.ATSApp) window.ATSApp.setTheme(pref()); });
  setInterval(recheck, 2000);
  // came here to sign in for the Analyzer: go back once signed in
  if (!inShell) { const back = setInterval(() => { let k = '', f = ''; try { k = localStorage.getItem('ats.server.key') || ''; f = sessionStorage.getItem('gate.back') || ''; } catch (e) { }
    if (!f) return clearInterval(back); if (k) { clearInterval(back); try { sessionStorage.removeItem('gate.back'); } catch (e) { } location.replace('./index.html'); } }, 800); }
  if (!inShell) return;
  let lastPref = pref();
  new MutationObserver(() => { const p = pref(); if (p !== lastPref) { lastPref = p; up({ type: 'ats:theme', pref: p }); } }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  window.addEventListener('message', e => {
    if (e.origin !== location.origin || !e.data) return; const d = e.data;
    if (d.type === 'ats:insets') { root.style.setProperty('--sat', (d.top || 0) + 'px'); root.style.setProperty('--sab', (d.bottom || 0) + 'px'); }
    if (d.type === 'ats:theme' && d.pref && window.ATSApp) { lastPref = d.pref; window.ATSApp.setTheme(d.pref); }
    if (d.type === 'go' && d.go && window.ATSApp) { const [v, a] = String(d.go).split(':'); window.ATSApp.go(v, a); }
  });
  up({ type: 'ats:ready' });
})();
