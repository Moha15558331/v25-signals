/* Browser Mode for Deriv ATS (v4.39.14): when no server is connected, the ATS pages work from this device only.
 * Home sends you to the browser bots (Deriv Bots, Bot Builder, Trade in the Analyzer), Stats and History read the local
 * trade log kept by gate.js ('ats.local.hist.v1') plus the Builder and manual Trade history on this device, Settings holds the
 * Deriv token (localStorage only) and an optional "Connect server". MT5, Run on server and push alerts need a server. */
(() => {
  'use strict';
  const R = window.ATSRemote; if (!R) return;
  const $ = id => document.getElementById(id);
  const get = k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
  const set = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch (e) { } };
  const json = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (x, sign) => x == null || isNaN(x) ? '—' : (sign && x > 0 ? '+' : x < 0 ? '−' : '') + '$' + Math.abs(+x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const cls = x => x > 0 ? 'pos' : x < 0 ? 'neg' : '';
  const hm = t => { const d = new Date(t * 1000), p = n => String(n).padStart(2, '0'); return p(d.getDate()) + '/' + p(d.getMonth() + 1) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()); };
  const dayOf = t => { const d = new Date(t * 1000); return d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate(); };
  const NOTE = 'Requires server — unavailable in Browser Mode';
  const browser = () => !R.hasKey();

  const SIDE = { CALL: 'Rise', PUT: 'Fall', CALLE: 'Rise', PUTE: 'Fall', DIGITEVEN: 'Even', DIGITODD: 'Odd', DIGITOVER: 'Over', DIGITUNDER: 'Under', DIGITMATCH: 'Matches', DIGITDIFF: 'Differs',
    HIGHER: 'Higher', LOWER: 'Lower', ONETOUCH: 'Touch', NOTOUCH: 'No Touch', EXPIRYRANGE: 'Ends In', EXPIRYMISS: 'Ends Out', RANGE: 'Stays In', UPORDOWN: 'Goes Out', ASIANU: 'Asian Up', ASIAND: 'Asian Down',
    RESETCALL: 'Reset Call', RESETPUT: 'Reset Put', MULTUP: 'Multiplier Up', MULTDOWN: 'Multiplier Down' };
  const side = h => { const t = String(h.contract_type || '').toUpperCase(); let s = SIDE[t] || h.name || t || 'Trade';
    if (h.barrier && /^(DIGITOVER|DIGITUNDER|DIGITMATCH|DIGITDIFF|HIGHER|LOWER)$/.test(t)) s += ' ' + h.barrier; return s; };

  /* ---------- local trade log ---------- */
  function rows() {
    const out = [], ids = new Set();
    for (const h of json('ats.local.hist.v1', [])) { if (!h || h.contract_id == null) continue; ids.add(String(h.contract_id)); out.push(Object.assign({ bot: 'browser' }, h)); }
    for (const h of json('an.builder.hist', [])) { if (!h || h.status === 'open' || h.profit == null) continue; const id = String(h.contract_id); if (ids.has(id)) { const r = out.find(x => String(x.contract_id) === id); if (r) r.bot = 'builder'; continue; }
      ids.add(id); out.push({ t: +h.settled_t || +h.t, contract_id: h.contract_id, symbol: h.symbol, contract_type: h.contract_type, barrier: h.barrier, stake: h.stake, profit: +h.profit, status: +h.profit >= 0 ? 'won' : 'lost', mode: h.mode || 'demo', bot: 'builder' }); }
    for (const h of json('an.trade.hist.v1', [])) { if (!h) continue; const t = Math.floor((+h.t || 0) / 1000);
      // manual trades are also caught by the contract log: skip if a logged row matches closely
      if (out.some(x => Math.abs((+x.t || 0) - t) <= 3 && Math.abs((+x.profit || 0) - (+h.pl || 0)) < 0.005)) continue;
      out.push({ t, contract_id: 'm' + h.t, symbol: h.sym || '', name: h.name || h.kind, stake: h.stake, profit: +h.pl || 0, status: h.res === 'Sold' ? ((+h.pl || 0) >= 0 ? 'won' : 'lost') : String(h.res || '').toLowerCase(), mode: h.mode || 'demo', bot: 'trade' }); }
    return out.sort((a, b) => (+b.t || 0) - (+a.t || 0));
  }
  let filter = 'demo';
  const byMode = list => list.filter(h => (h.mode === 'real' ? 'real' : 'demo') === filter);

  function rowHtml(h) {
    const p = +h.profit || 0, won = p >= 0;
    return '<li class="trade"><div class="t-main"><b>' + esc(side(h)) + (h.bot === 'builder' ? ' <small class="muted">Builder</small>' : h.bot === 'trade' ? ' <small class="muted">Manual</small>' : '') + '</b><small>' + esc(hm(+h.t || 0)) + (h.symbol ? ' · ' + esc(h.symbol) : '') + ' · ' + money(h.stake) + ' · ' + (h.mode === 'real' ? 'Real' : 'Demo') + '</small></div>' +
      '<div class="t-pl ' + cls(p) + '">' + money(p, true) + '<small>' + (won ? 'Won' : 'Lost') + '</small></div></li>';
  }
  function chipsHtml() {
    return '<div class="chips bm-chips"><button type="button" class="chip' + (filter === 'all' ? ' on' : '') + '" data-bm="demo">Demo</button><button type="button" class="chip' + (filter === 'real' ? ' on' : '') + '" data-bm="real">Real</button></div>';
  }
  function bindChips(el) { el.querySelectorAll('[data-bm]').forEach(b => b.onclick = () => { filter = b.dataset.bm; paint(); }); }

  /* ---------- pages ---------- */
  function home() {
    $('pairCard').hidden = true; $('homeMain').hidden = false;
    let n = 'Trader'; try { n = localStorage.getItem('ats.name') || 'Trader'; } catch (e) { }
    $('atsName').textContent = n;
    const all = rows(), today = dayOf(Date.now() / 1000), td = all.filter(h => dayOf(+h.t || 0) === today);
    const tp = td.reduce((a, h) => a + (+h.profit || 0), 0), pl = all.reduce((a, h) => a + (+h.profit || 0), 0);
    const tok = !!get('deriv_access_token');
    const sum = '<div class="sm"><span class="eyebrow">Mode</span><b>Browser</b><small>runs on this device</small></div>' +
      '<div class="sm"><span class="eyebrow">Today</span><b class="' + cls(tp) + '">' + money(tp, true) + '</b><small>' + td.length + ' trade' + (td.length === 1 ? '' : 's') + '</small></div>' +
      '<div class="sm"><span class="eyebrow">All trades</span><b class="' + cls(pl) + '">' + money(pl, true) + '</b><small>' + all.length + ' logged</small></div>';
    if ($('summary').innerHTML !== sum) $('summary').innerHTML = sum;
    const html = '<article class="card bm-card"><div class="card-h"><h3>Browser Mode</h3><span class="chip">' + (tok ? 'Deriv token saved' : 'No Deriv token yet') + '</span></div>' +
      '<p class="muted small">Charts, the live analyzer, Deriv Bots, the Bot Builder and manual Trade run in this browser. Open them from the ☰ menu.</p>' +
      '<div class="row"><div class="l"><b>Deriv Bots · Bot Builder · Trade</b><small>Demo by default. Real only if you switch the wallet to Real yourself.</small></div></div>' +
      '<div class="row"><div class="l"><b>Run on server · MT5 · Push alerts</b><small>' + NOTE + '</small></div></div>' +
      (tok ? '' : '<div class="row"><div class="l"><b>Deriv token</b><small>Add it in the wallet at the top of the Analyzer, or in Settings.</small></div><button type="button" class="link" data-go="settings">Settings</button></div>') +
      '</article>';
    if ($('bots').innerHTML !== html) { $('bots').innerHTML = html; const s = $('bots').querySelector('[data-go]'); if (s) s.onclick = () => window.ATSApp.go('settings'); }
    $('stopAll').hidden = true;
    const rec = all.slice(0, 8), rh = rec.length ? rec.map(rowHtml).join('') : '<li class="empty">No trades yet</li>';
    if ($('recent').innerHTML !== rh) $('recent').innerHTML = rh;
    $('statusTxt').textContent = 'Browser Mode · trades saved on this device'; $('statusLine').className = 'status-line ok';
  }
  function header() {
    const badge = $('modeBadge'); badge.className = 'badge';
    $('modeTxt').textContent = 'BROWSER'; $('liveDot').className = 'live-dot'; $('stopTop').hidden = true;
    $('acctBal').textContent = get('deriv_access_token') ? 'Token ✓' : 'No token';
    document.documentElement.classList.remove('is-real'); $('realStrip').hidden = true;
    const h = $('heroMode'); h.textContent = 'Browser'; h.className = 'mode-tag'; h.hidden = false;
  }
  function stats() {
    const el = $('statsBody'), ce = $('statsChips'); ce.innerHTML = '';
    const list = byMode(rows()), n = list.length, w = list.filter(h => (+h.profit || 0) >= 0).length, l = n - w;
    const p = list.reduce((a, h) => a + (+h.profit || 0), 0), today = dayOf(Date.now() / 1000), td = list.filter(h => dayOf(+h.t || 0) === today), dp = td.reduce((a, h) => a + (+h.profit || 0), 0);
    const wr = n ? w / n : null, pct = wr == null ? '—' : Math.round(wr * 100) + '%';
    const grp = [['browser', 'Deriv Bots · Trade'], ['builder', 'Builder'], ['trade', 'Manual Trade']].map(([k, name]) => { const g = list.filter(h => h.bot === k); return { name, n: g.length, w: g.filter(h => (+h.profit || 0) >= 0).length, p: g.reduce((a, h) => a + (+h.profit || 0), 0) }; }).filter(g => g.n);
    const real = list.filter(h => h.mode === 'real'), rp = real.reduce((a, h) => a + (+h.profit || 0), 0);
    el.innerHTML = chipsHtml() + '<div class="st-grid">' +
      '<div class="st"><span class="eyebrow">Win rate</span><div class="st-num">' + pct + '</div><small>' + n + ' trades</small></div>' +
      '<div class="st"><span class="eyebrow">P/L</span><div class="st-num ' + cls(p) + '">' + money(p, true) + '</div><small>all trades</small></div>' +
      '<div class="st"><span class="eyebrow">Today</span><div class="st-num ' + cls(dp) + '">' + money(dp, true) + '</div><small>' + td.length + ' trades</small></div>' +
      '<div class="st"><span class="eyebrow">Wins / losses</span><div class="st-num">' + w + '–' + l + '</div><small>' + (filter === 'real' ? 'Real' : 'Demo') + '</small></div></div>' +
      (grp.length ? '<section class="card"><div class="card-h"><h3>By source</h3></div>' + grp.map(g => '<div class="row"><div class="l"><b>' + esc(g.name) + '</b><small>' + g.n + ' trades · ' + g.w + '–' + (g.n - g.w) + '</small></div><div class="r">' + Math.round(g.w / g.n * 100) + '%<small class="' + cls(g.p) + '">' + money(g.p, true) + '</small></div></div>').join('') + '</section>' : '') +
      (filter === 'real' ? '<section class="card"><div class="card-h"><h3>Real money</h3></div><div class="row"><div class="l"><b>Real P/L</b><small>' + real.length + ' real trades</small></div><div class="r ' + cls(rp) + '">' + money(rp, true) + '</div></div></section>' : '') +
      '<p class="muted small center">Browser Mode · trades made in this browser on this device</p>';
    bindChips(el);
  }
  function history() {
    $('histChips').innerHTML = chipsHtml(); bindChips($('histChips'));
    const list = byMode(rows());
    const html = list.length ? list.slice(0, 300).map(rowHtml).join('') : '<li class="empty">No trades here yet</li>';
    if ($('histList').innerHTML !== html) $('histList').innerHTML = html;
  }
  let setSig = '';
  function settings(force) {
    const el = $('setBody'), tok = !!get('deriv_access_token'), n = rows().length;
    const sig = [tok, n, force ? Date.now() : 0].join('|'); if (sig === setSig && el.querySelector('.bm-set')) return; setSig = sig;
    const pref = (() => { try { const v = localStorage.getItem('ats.theme2'); return v === 'light' || v === 'dark' ? v : 'auto'; } catch (e) { return 'auto'; } })();
    el.innerHTML = '<div class="bm-set"></div>' +
      '<section class="card"><div class="card-h"><h3>Mode</h3><span class="chip">Browser Mode</span></div><p class="muted small">Everything runs in this browser. No server is needed.</p></section>' +
      '<section class="card"><div class="card-h"><h3>Deriv token</h3></div>' +
      '<p class="muted small">Optional. Charts and the analyzer work without it. Add your <b>Demo</b> token to let bots and Trade place demo trades. Saved only on this device.</p>' +
      '<div class="row"><div class="l"><b>' + (tok ? 'Token saved' : 'No token saved') + '</b><small>' + (tok ? 'Used by the Analyzer wallet, bots and Trade' : 'Paste a Deriv API token') + '</small></div>' + (tok ? '<button type="button" class="link dn" id="bmTokDel">Remove</button>' : '') + '</div>' +
      '<input type="password" id="bmTok" class="field" placeholder="' + (tok ? 'Token saved · paste to replace' : 'Deriv API token (Demo)') + '" autocomplete="off" spellcheck="false">' +
      '<button type="button" class="btn primary block" id="bmTokSave">Save token</button><p class="err-txt" id="bmTokErr"></p></section>' +
      '<section class="card"><div class="card-h"><h3>Appearance</h3></div><div class="seg" id="bmTheme">' + ['auto', 'light', 'dark'].map(t => '<button type="button" data-t="' + t + '" class="' + (pref === t ? 'on' : '') + '">' + (t === 'auto' ? 'Automatic' : t[0].toUpperCase() + t.slice(1)) + '</button>').join('') + '</div></section>' +
      '<section class="card"><div class="card-h"><h3>Local history</h3></div><div class="row"><div class="l"><b>' + n + ' trades saved on this device</b><small>Shown in Stats and History</small></div><button type="button" class="link dn" id="bmClear"' + (n ? '' : ' disabled') + '>Clear</button></div></section>' +
      '<section class="card"><div class="card-h"><h3>Server</h3></div>' +
      '<div class="row"><div class="l"><b>24/7 server bots · MT5 · Push alerts</b><small>' + NOTE + '</small></div></div>' +
      '<details class="bm-conn"><summary>Connect server (optional)</summary>' +
      '<p class="muted small">Only if you set up your own ATS server again.</p>' +
      '<input type="text" id="bmUrl" class="field" placeholder="Server address (https://…)" autocomplete="off" autocapitalize="off" spellcheck="false" value="' + esc(get('ats.server.url')) + '">' +
      '<input type="password" id="bmPw" class="field" placeholder="Server password or key" autocomplete="off" spellcheck="false">' +
      '<button type="button" class="btn ghost block" id="bmConn">Connect</button><p class="err-txt" id="bmErr"></p></details></section>' +
      '<p class="muted small center">ATS app v' + esc((window.ATSApp && window.ATSApp.ver) || '') + ' · Browser Mode</p>';
    const q = id => el.querySelector('#' + id);
    q('bmTokSave').onclick = () => { const v = (q('bmTok').value || '').trim(); if (!v) { q('bmTokErr').textContent = 'Paste a token first'; return; } set('deriv_access_token', v); q('bmTok').value = ''; setSig = ''; settings(); window.ATSApp.toast({ level: 'win', title: 'Token saved on this device' }); };
    if (q('bmTokDel')) q('bmTokDel').onclick = async () => { if (!(await window.ATSApp.ask({ title: 'Remove token?', text: 'Bots and Trade will need a token again.', ok: 'Remove', danger: true }))) return; set('deriv_access_token', ''); setSig = ''; settings(); };
    el.querySelectorAll('#bmTheme button').forEach(b => b.onclick = () => { window.ATSApp.setTheme(b.dataset.t); setSig = ''; settings(); });
    q('bmClear').onclick = async () => { if (!(await window.ATSApp.ask({ title: 'Clear local history?', text: 'Stats and History on this device start again from zero.', ok: 'Clear', danger: true }))) return;
      ['ats.local.hist.v1', 'an.builder.hist', 'an.trade.hist.v1'].forEach(k => set(k, '')); setSig = ''; settings(); };
    q('bmConn').onclick = async () => {
      const u = (q('bmUrl').value || '').trim().replace(/\/+$/, ''), pw = (q('bmPw').value || '').trim(), err = q('bmErr'); err.textContent = '';
      if (!/^https:\/\/[^\s/]+/.test(u)) { err.textContent = 'Enter the server address, starting with https://'; return; }
      if (!pw) { err.textContent = 'Enter the server password or key'; return; }
      set('ats.server.url', u); q('bmConn').disabled = true;
      try {
        try { await R.login(pw, ''); } catch (e) { if (e.status === 401 || /Pairing|password/i.test(e.message)) { R.setKey(pw); try { await R.api('GET', '/api/status'); R.link(); } catch (e2) { R.setKey(''); throw e2; } } else throw e; }
        q('bmPw').value = ''; location.reload();
      } catch (e) { err.textContent = e.message || 'Could not connect'; q('bmConn').disabled = false; }
    };
  }
  function mt5() { const box = $('mt5Body'); if (!box) return; const html = '<section class="card"><div class="card-h"><h3>MT5</h3></div><p class="muted" style="padding:0 16px 16px">' + NOTE + '. The MT5 bot needs the server bridge.</p></section>'; if (box.innerHTML !== html) box.innerHTML = html; }
  const PAGE = { bot: 'This bot runs on the server', ab: 'This bot runs on the server', d1: 'This bot runs on the server', builder: 'The ATS Builder saves and runs bots on the server · use Bot Builder in the Analyzer menu instead', users: 'Users' };
  function serverOnly(id, title) { title = PAGE[id] || title; const v = $('v-' + id); if (!v) return; let n = v.querySelector('.bm-note'); if (!n) { n = document.createElement('div'); n.className = 'card bm-note'; v.appendChild(n); }
    n.innerHTML = '<p class="muted">' + esc(title) + ': ' + NOTE + '.</p>'; Array.from(v.children).forEach(c => { if (c !== n) c.style.display = 'none'; }); }

  let lastView = '';
  function paint() {
    if (!browser()) return;
    header();
    const v = (document.querySelector('.view:not([hidden])') || {}).id || '';
    if (v !== lastView) { lastView = v; if (v === 'v-settings') setSig = ''; }
    document.querySelectorAll('.bm-note').forEach(n => { if (n.parentNode.id !== v) { Array.from(n.parentNode.children).forEach(c => { if (c !== n) c.style.display = ''; }); n.remove(); } });
    if (v === 'v-home') home(); else if (v === 'v-stats') stats(); else if (v === 'v-history') history(); else if (v === 'v-settings') settings();
    else if (v === 'v-mt5') mt5(); else if (v === 'v-bot' || v === 'v-ab' || v === 'v-d1' || v === 'v-builder' || v === 'v-users') serverOnly(v.slice(2), 'This page');
  }
  setInterval(() => { if (browser()) { const v = (document.querySelector('.view:not([hidden])') || {}).id || ''; if (v !== lastView && /^v-(bot|ab|d1|builder|users|mt5)$/.test(v)) paint(); } }, 700);
  window.ATSBrowser = { paint, browser, rows, home, header, stats, history, settings, mt5, serverOnly };
  window.addEventListener('ats:localhist', () => { if (browser()) { setSig = ''; paint(); } });
  window.addEventListener('storage', e => { if (browser() && e.key && /hist|deriv_access_token/.test(e.key)) { setSig = ''; paint(); } });
})();
