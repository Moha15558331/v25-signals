/* Analyzer access gate (v5.5): only people signed in to the ATS server (Mohamed + invited friends) can open the Analyzer.
 * Loaded at the top of the Analyzer page (the service worker adds it), before any Analyzer code runs.
 * Not signed in, or not yet confirmed by the server: nothing renders, no Deriv sockets or token entry, sign-in goes through the ATS. */
(() => {
  if (window.__atsGate) return; window.__atsGate = 1;
  const get = k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
  const del = k => { try { localStorage.removeItem(k); } catch (e) { } };
  const KEY = 'ats.server.key', OK = 'ats.gate.ok', TRUST = 3 * 864e5;
  const url = () => (get('ats.server.url') || 'https://ats.2-29-170-227.sslip.io').replace(/\/+$/, '');
  const key = get(KEY), trusted = !!key && Date.now() - (+get(OK) || 0) < TRUST;
  const signIn = () => { try { sessionStorage.setItem('gate.back', '1'); } catch (e) { } location.replace('./ats.html'); };
  let blocked = false, off = false;
  const setOff = () => { off = true; const g = document.getElementById('atsGate'); if (g) g.classList.add('off'); };
  function block() {
    blocked = true; const d = document.documentElement; d.classList.add('ats-gated');
    const st = document.createElement('style');
    st.textContent = 'html.ats-gated body>*:not(#atsGate){display:none!important}html.ats-gated,html.ats-gated body{background:#0a0e17!important}' +
      '@media(prefers-color-scheme:light){html.ats-gated,html.ats-gated body{background:#eef1f6!important}#atsGate{color:#121826!important}}' +
      '#atsGate{position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;color:#e8edf5;font:600 14px -apple-system,system-ui,sans-serif}' +
      '#atsGate b{font-size:19px;letter-spacing:.2px}#atsGate i{width:22px;height:22px;border-radius:50%;border:2px solid currentColor;border-right-color:transparent;opacity:.55;animation:atsg .8s linear infinite}' +
      '#atsGate button{display:none;padding:9px 18px;border-radius:10px;border:1px solid #2ee59d;background:transparent;color:#2ee59d;font-family:inherit;font-size:13px;font-weight:700}#atsGate.off button{display:block}#atsGate.off i{display:none}' +
      '@keyframes atsg{to{transform:rotate(1turn)}}';
    (document.head || d).appendChild(st);
    // nothing from the Analyzer may reach Deriv while locked
    const Stub = function () { const s = { readyState: 3, send() { }, close() { }, addEventListener() { }, removeEventListener() { } }; return s; };
    Stub.CONNECTING = 0; Stub.OPEN = 1; Stub.CLOSING = 2; Stub.CLOSED = 3; window.WebSocket = Stub;
    const f0 = window.fetch; window.fetch = function (u) { const s = String((u && u.url) || u || ''); if (s.indexOf(url()) !== 0) return Promise.reject(new Error('Locked')); return f0.apply(this, arguments); };
    const show = () => { if (document.getElementById('atsGate')) return; const g = document.createElement('div'); g.id = 'atsGate'; g.innerHTML = '<b>Deriv Analyzer</b><i></i><button type="button">Retry</button>'; g.querySelector('button').onclick = () => location.reload(); if (off) g.classList.add('off'); document.body.appendChild(g); };
    if (document.body) show(); else document.addEventListener('DOMContentLoaded', show);
  }
  if (!key) { block(); signIn(); return; }
  if (!trusted) block();
  async function check() {
    let r; try { r = await fetch(url() + '/api/account', { headers: { Authorization: 'Bearer ' + get(KEY) }, cache: 'no-store' }); }
    catch (e) { if (blocked) setOff(); return; } // offline: stay locked unless recently confirmed
    if (r.status === 401 || r.status === 403) { del(KEY); del(OK); if (!blocked) block(); signIn(); return; }
    if (!r.ok) { if (blocked) setOff(); return; }
    try { localStorage.setItem(OK, String(Date.now())); } catch (e) { }
    if (blocked) location.reload();
  }
  check();
  setInterval(() => { if (!document.hidden) check(); }, 10 * 60e3);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - (+get(OK) || 0) > 60e3) check(); });
  window.addEventListener('storage', e => { if (e.key === KEY && !e.newValue) { del(OK); block(); signIn(); } }); // signed out in the ATS
})();
