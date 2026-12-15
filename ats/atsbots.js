/* Deriv Bots (atsbots.js v3, app 4.39.8): Reverse and Signals on the page's original bots (Rise/Fall, Even/Odd, Over/Under, Matches/Differs).
 *  Reverse: the outgoing proposal is flipped before it leaves (Even<->Odd, Rise<->Fall, Over d<->Under 9-d, Matches/Differs market digit most<->least);
 *           history rows, the status line and the Live card show the side actually bought, with a small R.
 *  One market (Rise/Fall, Even/Odd, Over/Under): the signal comes from the chosen market's own last N ticks ("Ticks to analyze"), read on the public feed
 *           with that market's pip size; the Live Signals cards show that market; Both picks the higher share, a tie waits, it never alternates.
 * Loaded from shell.js (index.html is not edited). */
(function (root) {
  'use strict';
  if (root.__atsBots) return; root.__atsBots = true;
  const $ = id => document.getElementById(id);
  const r2 = x => Math.round((+x + Number.EPSILON) * 100) / 100;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const LS = 'atsb.v1.';
  const lget = (k, d) => { try { return Object.assign({}, d, JSON.parse(localStorage.getItem(LS + k) || '{}')); } catch (_) { return Object.assign({}, d); } };
  const lset = (k, o) => { try { localStorage.setItem(LS + k, JSON.stringify(o)); } catch (_) { } };
  const isReal = () => !!(document.querySelector('.wallet-pill') && document.querySelector('.wallet-pill').classList.contains('real'));

  /* ---------------- Reverse on a raw proposal frame (shared by every bot) ---------------- */
  const PAIR = { CALL: 'PUT', PUT: 'CALL', HIGHER: 'LOWER', LOWER: 'HIGHER', DIGITEVEN: 'DIGITODD', DIGITODD: 'DIGITEVEN', DIGITOVER: 'DIGITUNDER', DIGITUNDER: 'DIGITOVER',
    MULTUP: 'MULTDOWN', MULTDOWN: 'MULTUP', ONETOUCH: 'NOTOUCH', NOTOUCH: 'ONETOUCH', EXPIRYRANGE: 'EXPIRYMISS', EXPIRYMISS: 'EXPIRYRANGE', RANGE: 'UPORDOWN', UPORDOWN: 'RANGE',
    ASIANU: 'ASIAND', ASIAND: 'ASIANU', RESETCALL: 'RESETPUT', RESETPUT: 'RESETCALL' };
  const flipSign = b => { const s = String(b); return s[0] === '+' ? '-' + s.slice(1) : s[0] === '-' ? '+' + s.slice(1) : s; };
  /** Returns the reversed frame, or null when that contract has no sensible reverse (Matches/Differs with a user or random digit). */
  function revFrame(m, stat) {
    const ct = m.contract_type, q = Object.assign({}, m);
    if (ct === 'DIGITMATCH' || ct === 'DIGITDIFF') { // swap the market digit (most <-> least); flipping the contract would change the odds 10% <-> 90%
      if (!stat) return null; const b = +m.barrier;
      if (b === +stat.mostDigit && b !== +stat.leastDigit) q.barrier = String(stat.leastDigit); else if (b === +stat.leastDigit && b !== +stat.mostDigit) q.barrier = String(stat.mostDigit); else return null;
      return q; }
    if (!PAIR[ct]) return null; q.contract_type = PAIR[ct];
    if (ct === 'DIGITOVER' || ct === 'DIGITUNDER') q.barrier = String(9 - (+m.barrier)); // Over 1 -> Under 8 (mirror digit, same odds)
    else if (m.barrier != null && (ct === 'HIGHER' || ct === 'LOWER' || ct === 'CALL' || ct === 'PUT')) q.barrier = flipSign(m.barrier); // Higher -0.5 -> Lower +0.5
    return q;
  }
  const CT_LABEL = { CALL: 'RISE', PUT: 'FALL', HIGHER: 'HIGHER', LOWER: 'LOWER', DIGITEVEN: 'EVEN', DIGITODD: 'ODD', DIGITOVER: 'OVER', DIGITUNDER: 'UNDER', DIGITMATCH: 'MATCHES', DIGITDIFF: 'DIFFERS' };
  const ctLabel = (ct, b) => (CT_LABEL[ct] || ct) + (/^DIGIT(OVER|UNDER|MATCH|DIFF)$/.test(ct) && b != null ? ' ' + b : '');

  /* ---------------- markets ---------------- */
  const SYMS = () => (typeof SCAN_SYMBOLS !== 'undefined' ? SCAN_SYMBOLS : [{ value: '1HZ25V', name: 'Volatility 25 (1s)' }]);
  const nameOf = v => { const h = SYMS().find(x => x.value === v); return h ? h.name : v; };
  const scanRow = sym => { try { const nm = nameOf(sym); return (typeof scanResults !== 'undefined' && scanResults || []).find(r => r && (r.name === nm || r.symbol === sym)) || null; } catch (_) { return null; } };

  /* ---------------- 2) the page's original four bots ---------------- */
  const LEG = { rf: 'Rise / Fall', eo: 'Even / Odd', ou: 'Over / Under', md: 'Matches / Differs' };
  const legCfg = b => lget('leg.' + b, { rev: false });
  const botOfCT = ct => /^(CALL|PUT)$/.test(ct) ? 'rf' : /^DIGIT(EVEN|ODD)$/.test(ct) ? 'eo' : /^DIGIT(OVER|UNDER)$/.test(ct) ? 'ou' : /^DIGIT(MATCH|DIFF)$/.test(ct) ? 'md' : null;
  const segVal = (id, attr) => { const b = document.querySelector('#' + id + ' button.active'); return b ? b.dataset[attr] : null; };
  const TRK = (() => { try { return JSON.parse(localStorage.getItem(LS + 'trk') || '{}'); } catch (_) { return {}; } })(); // contract id -> {ct, b, rev}
  const trkSave = () => { const k = Object.keys(TRK); if (k.length > 200) k.slice(0, k.length - 200).forEach(x => delete TRK[x]); try { localStorage.setItem(LS + 'trk', JSON.stringify(TRK)); } catch (_) { } };
  /** Reverse for the page's original bots. (One market is decided before this, from the chosen market's own ticks: see analyse().) */
  function legacyRewrite(m, pre) {
    const ct = m.contract_type, bot = botOfCT(ct); if (!bot) return null;
    const cfg = legCfg(bot); if (!cfg.rev && !pre) return null;
    const sym = m.underlying_symbol || m.symbol, st = scanRow(sym); let f = Object.assign({}, m), changed = false;
    if (pre && pre.contract_type !== m.contract_type) { f.contract_type = pre.contract_type; changed = true; }
    let rev = false;
    if (cfg.rev) { const q = revFrame(f, st); if (q) { f = q; rev = true; changed = true; } }
    return changed || pre ? { frame: f, info: { bot, ct: f.contract_type, b: f.barrier, rev } } : null;
  }
  /* ---- One market (Rise/Fall, Even/Odd, Over/Under): the signal is the chosen market's own last N ticks ("Ticks to analyze"),
   *      fetched here on the public feed (any market, correct pip size for the last digit), shown on the Live Signals cards,
   *      and used for the side. Both: the higher share wins; a tie (or no data yet) waits. Never alternates. ---- */
  const oneMode = b => { const a = document.querySelector('#' + b + 'SigSeg button.active'); return !!a && a.dataset.sigmode === 'one'; };
  const nTicks = b => Math.max(1, Math.min(1000, parseInt(($(b + 'Ticks') || {}).value, 10) || 100));
  const OA = {}, BUSY = {};
  const rng = (a, z) => a === z ? String(a) : a + '–' + z;
  const dgv = (id, dv) => { const e = $(id); const x = e && e.value !== '' ? +e.value : NaN; return isFinite(x) ? x : dv; };
  const keyOf = b => [($(b + 'Market') || {}).value, nTicks(b), b === 'ou' ? dgv('ouOverDigit', 4) : '', b === 'ou' ? dgv('ouUnderDigit', 5) : ''].join('|');
  async function analyse(b) {
    const sym = ($(b + 'Market') || {}).value, n = nTicks(b), key = keyOf(b); if (!sym) return null;
    const m = await psend({ ticks_history: sym, count: n, end: 'latest', style: 'ticks' }); const h = m.history || {};
    const pip = m.pip_size != null ? +m.pip_size : 2, prices = (h.prices || []).map(Number).slice(-n);
    const digits = prices.map(p => +p.toFixed(pip).slice(-1)), k = prices.length;
    const a = { b, sym, key, n: k, at: Date.now(), name: nameOf(sym), pip, nodata: k < (b === 'rf' ? 2 : 1), x: 0, y: 0, lead: 0, text: '' };
    if (b === 'eo') { const ev = digits.filter(d => d % 2 === 0).length, od = k - ev; a.x = ev / (k || 1) * 100; a.y = od / (k || 1) * 100; a.lead = ev > od ? 1 : ev < od ? -1 : 0; a.text = 'Even ' + ev + ' · Odd ' + od + ' of ' + k + ' ticks'; }
    else if (b === 'ou') { const od = dgv('ouOverDigit', 4), ud = dgv('ouUnderDigit', 5), ow = digits.filter(d => d > od).length, uw = digits.filter(d => d < ud).length, lo = k - ow, lu = k - uw;
      a.x = ow / (k || 1) * 100; a.y = uw / (k || 1) * 100; a.lead = lo < lu ? 1 : lo > lu ? -1 : 0;
      a.text = 'Over ' + od + ' loses on ' + rng(0, od) + ': ' + lo + ' of ' + k + ' · Under ' + ud + ' loses on ' + rng(ud, 9) + ': ' + lu + ' of ' + k; }
    else { let rise = 0, fall = 0; for (let i = 1; i < prices.length; i++) { if (prices[i] > prices[i - 1]) rise++; else if (prices[i] < prices[i - 1]) fall++; } const t = Math.max(1, prices.length - 1);
      a.x = rise / t * 100; a.y = fall / t * 100; a.lead = rise > fall ? 1 : rise < fall ? -1 : 0; a.text = 'Rise ' + rise + ' · Fall ' + fall + ' of ' + (prices.length - 1) + ' moves'; }
    OA[b] = a; setCards(b); return a;
  }
  const CARD = { rf: ['rfMostRiseName', 'rfMostRisePct', 'rfMostFallName', 'rfMostFallPct'], eo: ['eoMostEvenName', 'eoMostEvenPct', 'eoMostOddName', 'eoMostOddPct'], ou: ['ouMostOverName', 'ouMostOverPct', 'ouMostUnderName', 'ouMostUnderPct'] };
  const setT = (id, t) => { const e = $(id); if (e && e.textContent !== t) e.textContent = t; };
  /** Live Signals cards in One market: the chosen market's name and its own percentages. */
  function setCards(b) {
    const c = CARD[b], a = OA[b], nm = nameOf(($(b + 'Market') || {}).value), ok = !!a && !a.nodata && a.key === keyOf(b);
    setT(c[0], nm); setT(c[1], ok ? a.x.toFixed(1) + '%' : '—'); setT(c[2], nm); setT(c[3], ok ? a.y.toFixed(1) + '%' : '—');
  }
  async function refresh(b) { if (BUSY[b] || !oneMode(b)) return; BUSY[b] = 1; try { await analyse(b); } catch (_) { } finally { BUSY[b] = 0; } }
  function fakeErr(w, m, text) { const d = JSON.stringify({ msg_type: 'proposal', req_id: m.req_id, echo_req: m, error: { code: 'ATSWait', message: text } });
    try { w.dispatchEvent(new MessageEvent('message', { data: d })); } catch (_) { if (w.onmessage) w.onmessage({ data: d }); } }
  // Tag sockets the page's inline bots create (stack frame in the page itself, not a .js file) and rewrite their proposals.
  const NWS = root.WebSocket;
  function fromPage() { const L = String(new Error().stack || '').split('\n').slice(1).map(s => s.trim()).filter(s => s && !/atsbots\.js/.test(s) && /:\d+:\d+\)?$/.test(s));
    const top = L.find(s => !/^at new |WebSocket/.test(s)) || L[0]; return !!top && !/\.js(\?[^:)]*)?:\d+:\d+\)?$/.test(top); }
  function hook(w) {
    const pend = {}, props = {}, buys = {};
    const send0 = w.send;
    w.send = function (data) {
      try { const m = JSON.parse(data);
        if (m && m.proposal && (m.contract_type === 'CALL' || m.contract_type === 'PUT') && oneMode('rf') && segVal('rfSideSeg', 'side') === 'both') {
          const self = this, fin = a => {
            if (!a || a.nodata || !a.lead) return fakeErr(self, m, 'Wait — ' + (a && !a.nodata ? a.text + ': no clear lead on ' + a.name : 'no ticks yet for ' + nameOf(m.underlying_symbol)));
            const r = legacyRewrite(m, { contract_type: a.lead > 0 ? 'CALL' : 'PUT' }); if (m.req_id != null) pend[m.req_id] = r.info; setCur('rf', r.info); send0.call(self, JSON.stringify(r.frame)); };
          analyse('rf').then(fin, () => fakeErr(self, m, 'Wait — no ticks yet for ' + nameOf(m.underlying_symbol)));
          return;
        }
        if (m && m.proposal && m.contract_type) { const r = legacyRewrite(m); if (r) { data = JSON.stringify(r.frame); if (m.req_id != null) pend[m.req_id] = r.info; } const bb = botOfCT(m.contract_type); if (bb) setCur(bb, r ? r.info : null); }
        else if (m && m.buy && props[m.buy]) { if (m.req_id != null) buys[m.req_id] = props[m.buy]; }
      } catch (_) { }
      return send0.call(this, data);
    };
    w.addEventListener('message', e => { let m; try { m = JSON.parse(e.data); } catch (_) { return; }
      if (m.msg_type === 'proposal' && m.proposal && pend[m.req_id]) { props[m.proposal.id] = pend[m.req_id]; delete pend[m.req_id]; }
      else if (m.msg_type === 'buy' && m.buy) { const i = buys[m.req_id] || (m.echo_req && props[m.echo_req.buy]); if (i) { TRK[m.buy.contract_id] = i; trkSave(); setTimeout(fixRows, 50); CUR[i.bot] = i; fixLive(i.bot); } delete buys[m.req_id]; } });
  }
  if (NWS && !NWS.__atsb) {
    const W = function (url, proto) { const w = proto === undefined ? new NWS(url) : new NWS(url, proto); try { if (fromPage()) hook(w); } catch (_) { } return w; };
    W.prototype = NWS.prototype; ['CONNECTING', 'OPEN', 'CLOSING', 'CLOSED'].forEach(k => { try { W[k] = NWS[k]; } catch (_) { } }); W.__atsb = true;
    root.WebSocket = W;
  }
  /** History rows of flipped trades: the real side, and R when reversed. */
  function fixRows() {
    const ids = Object.keys(TRK); if (!ids.length) return;
    ['rf', 'eo', 'ou', 'md'].forEach(b => { const p = $(b + 'Panel'); if (!p) return;
      p.querySelectorAll('.rf-tx-item').forEach(it => { const ref = it.querySelector('.rf-tx-ref'), ty = it.querySelector('.rf-tx-type'); if (!ref || !ty || it.dataset.atsb) return;
        const id = ids.find(x => String(x).slice(-8) === ref.textContent.trim()); if (!id) return; const i = TRK[id]; it.dataset.atsb = '1';
        ty.textContent = ctLabel(i.ct, i.b); ty.classList.toggle('rise', i.ct === 'CALL'); ty.classList.toggle('fall', i.ct === 'PUT');
        if (i.rev) ty.insertAdjacentHTML('afterend', '<span class="atsb-r" title="Reversed">R</span>'); }); });
  }
  /* v4.39.8: the bot's own status line and Live card were written with the side it asked for (before Reverse / One market).
   *  CUR[b] = what was really sent for the bot's current (or last) trade; the trade texts are rewritten to that side, with a small R. */
  const CUR = {};
  const SIDE_RE = { rf: /\b(RISE|FALL|CALL|PUT)\b/i, eo: /\b(EVEN|ODD)\b/i, ou: /\b(OVER|UNDER) \d\b/i, md: /\b(MATCH|MATCHES|DIFFER|DIFFERS|DIFF) \d\b/i };
  const TRADE_TXT = /^(Open |Placing |[+-]?\$?\d+(\.\d+)? · )|\bopen$/i;
  function setCur(b, info) { CUR[b] = info && (info.rev || info.ct) ? info : null; fixLive(b); }
  function fixEl(b, el) { const i = CUR[b]; if (!el) return; const t = el.textContent; if (el.dataset.atsbOut === t || !i) return;
    const plain = t.replace(/R$/, ''); if (!TRADE_TXT.test(plain.trim()) || !SIDE_RE[b].test(plain)) return;
    const lab = ctLabel(i.ct, i.b), n = plain.replace(SIDE_RE[b], m => (m === m.toLowerCase() ? lab.toLowerCase() : lab));
    el.textContent = n; if (i.rev) el.insertAdjacentHTML('beforeend', '<span class="atsb-r" title="Reversed">R</span>'); el.dataset.atsbOut = el.textContent; }
  function fixLive(b) { ['Note', 'LiveStatus', 'LiveDetail'].forEach(k => fixEl(b, $(b + k))); }
  let fixT = 0; const fixSoon = () => { clearTimeout(fixT); fixT = setTimeout(fixRows, 60); };

  setInterval(() => ['rf', 'eo', 'ou'].forEach(b => { const p = $(b + 'Panel'), st = $(b + 'Start'); if (oneMode(b) && ((p && p.classList.contains('open')) || (st && st.disabled))) refresh(b); }), 1000);
  function badge(card, on) { if (!card) return; let b = card.querySelector('.atsb-rvb'); if (on && !b) card.insertAdjacentHTML('beforeend', '<span class="atsb-rvb" title="Reverse on">R</span>'); else if (!on && b) b.remove(); }
  function initLegacy() {
    Object.keys(LEG).forEach(b => {
      const seg = $(b + 'SigSeg'), panel = $(b + 'Panel'); if (!seg || !panel || seg.dataset.atsb) return; seg.dataset.atsb = '1';
      const c = legCfg(b);
      if (b !== 'md') { // One market: trades the Market dropdown and reads only its signal (the bot's own "without signal" path + side from that market)
        seg.querySelectorAll('button').forEach(x => { if (x.dataset.sig === 'with') x.textContent = 'All markets'; if (x.dataset.sig === 'without') x.textContent = 'Off'; });
        seg.insertAdjacentHTML('beforeend', '<button type="button" data-sig="' + (b === 'rf' ? 'without' : 'with') + '" data-sigmode="one">One market</button>');
        let wasOne = false;
        const sync1 = () => { const now = oneMode(b); if (now) { setCards(b); refresh(b); } else if (wasOne && typeof renderSignals === 'function') { try { renderSignals(); } catch (_) { } } wasOne = now; };
        seg.addEventListener('click', e => { const t = e.target.closest('button'); if (!t) return; setTimeout(() => { seg.querySelectorAll('button').forEach(z => z.classList.toggle('active', z === t)); const o = legCfg(b); o.sig = t.dataset.sigmode === 'one' ? 'one' : t.dataset.sig; lset('leg.' + b, o); sync1(); }, 0); });
        if (c.sig) { const t = c.sig === 'one' ? seg.querySelector('[data-sigmode="one"]') : seg.querySelector('[data-sig="' + c.sig + '"]:not([data-sigmode])'); if (t) seg.querySelectorAll('button').forEach(z => z.classList.toggle('active', z === t)); }
        setTimeout(sync1, 0);
        const redo = () => { if (oneMode(b)) { setCards(b); refresh(b); } };
        ['Market', 'Ticks'].concat(b === 'ou' ? ['OverDigit', 'UnderDigit'] : []).forEach(k => { const e = $(b + k) || $(b === 'ou' ? 'ou' + k : ''); if (e) ['change', 'input'].forEach(ev => e.addEventListener(ev, redo)); });
        if ($(b + 'Start')) $(b + 'Start').addEventListener('click', () => { if (oneMode(b)) refresh(b); });
        const nm = $(CARD[b][0]), snip = nm && nm.closest('.rf-sig-snip'); if (snip) new MutationObserver(() => { if (oneMode(b)) setCards(b); }).observe(snip, { childList: true, characterData: true, subtree: true });
        const ne = $(b + 'Note'); if (ne) new MutationObserver(() => { if (!oneMode(b)) return; const a = OA[b]; let t = ne.textContent, n = t;
          if (/^Error: Wait — /.test(t)) n = t.slice(7); else if (a && /^(Signal BOTH|Both:)/.test(t) && t.indexOf('▸') < 0) n = t + ' ▸ ' + a.text;
          if (n !== t) ne.textContent = n; }).observe(ne, { childList: true, characterData: true, subtree: true });
      }
      seg.insertAdjacentHTML('afterend', '<div class="rf-switch-row atsb-row"><span>Reverse <small>' + (b === 'md' ? 'market digit: most ↔ least' : b === 'ou' ? 'Over d ↔ Under 9−d' : 'opposite side') + '</small></span><label class="rf-switch"><input type="checkbox" id="' + b + 'AtsbRev"' + (c.rev ? ' checked' : '') + '><span class="rf-slider"></span></label></div>');
      const card = $(b + 'Card'); badge(card, c.rev);
      $(b + 'AtsbRev').addEventListener('change', e => { const o = legCfg(b); o.rev = e.target.checked; lset('leg.' + b, o); badge(card, o.rev); });
      new MutationObserver(fixSoon).observe(panel, { childList: true, subtree: true });
      ['Note', 'LiveStatus', 'LiveDetail'].forEach(k => { const el = $(b + k); if (el) new MutationObserver(() => fixEl(b, el)).observe(el, { childList: true, characterData: true, subtree: true }); });
    });
    fixRows();
  }

  /* ---------------- public market data (any market, for One market) ---------------- */
  const PUB = 'wss://api.derivws.com/trading/v1/options/ws/public';
  const pub = { ws: null, id: 1, pend: {}, opening: null };
  function pubOpen() {
    if (pub.ws && pub.ws.readyState === 1) return Promise.resolve();
    if (pub.opening) return pub.opening;
    pub.opening = new Promise((res, rej) => { const w = new NWS(PUB); pub.ws = w; const t = setTimeout(() => { pub.opening = null; rej(new Error('Market data timeout')); }, 10000);
      w.onopen = () => { clearTimeout(t); pub.opening = null; res(); };
      w.onclose = () => { pub.opening = null; Object.values(pub.pend).forEach(p => p.rej(new Error('Market data offline'))); pub.pend = {}; };
      w.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (_) { return; } const p = pub.pend[m.req_id]; if (!p) return; delete pub.pend[m.req_id]; m.error ? p.rej(new Error(m.error.message || 'Error')) : p.res(m); }; });
    return pub.opening;
  }
  async function psend(q) { await pubOpen(); return new Promise((res, rej) => { const id = pub.id++; pub.pend[id] = { res, rej }; pub.ws.send(JSON.stringify(Object.assign({}, q, { req_id: id }))); setTimeout(() => { if (pub.pend[id]) { delete pub.pend[id]; rej(new Error('Timeout')); } }, 15000); }); }
  function css() { if ($('atsbCss')) return; const st = document.createElement('style'); st.id = 'atsbCss';
    st.textContent = '.atsb-rvb{position:absolute;right:12px;bottom:12px;font-size:10px;font-weight:800;line-height:16px;padding:0 5px;border-radius:5px;border:1px solid currentColor;color:var(--muted)}' +
      '.atsb-r{display:inline-block;margin-left:5px;font-size:10px;font-weight:800;line-height:14px;padding:0 4px;border-radius:4px;border:1px solid currentColor;color:var(--muted);vertical-align:middle}' +
      '.atsb-row small{font-size:10px;font-weight:600;color:var(--muted);margin-left:4px}' +
      '.rf-seg button[data-sigmode="one"].active{background:rgba(56,189,248,.12) !important;color:#38bdf8 !important}';
    document.head.appendChild(st); }
  function boot() { css(); try { initLegacy(); } catch (e) { console.warn('atsbots', e); } }
  root.ATSBots = { revFrame, legacyRewrite, ctLabel, analyse, badge, TRK, CUR };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})(typeof window !== 'undefined' ? window : globalThis);
