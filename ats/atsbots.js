/* Deriv Bots (atsbots.js v1, app 4.39.6)
 * 1) The ATS server's Deriv bots as browser bots on the Deriv Bots page, on the Analyzer's connected account:
 *    Even/Odd, Over/Under, Matches/Differs (shared/digits.js: the same plan as the ATS server), Higher/Lower (ATS Bot rule:
 *    60-tick drift, 5 ticks, barrier priced for the payout %), Rise/Fall (ATS analysis: shared/core.js predict on the candle set of the duration).
 *    The ATS Bot ×160 multiplier stays on the ATS server only.
 * 2) Every bot gets Reverse (trade the opposite side) and Signals: All markets (scan and take the best) / Off (own market, own side every cycle) /
 *    One market (signals of the chosen market only). Choices are remembered per bot on this device.
 *    The page's original Rise/Fall, Even/Odd, Over/Under and Matches/Differs bots get Reverse (and One market) through their own trade socket:
 *    the outgoing proposal is flipped before it leaves; history rows of those trades show the real side and a small R.
 * Tokens stay on this device (same REST → OTP flow as the other bots). */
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
  const nameOf = v => { const h = SYMS().find(x => x.value === v); return h ? h.name : ((root.ATSDigits && root.ATSDigits.SYMBOLS[v]) || v); };
  const scanRow = sym => { try { const nm = nameOf(sym); return (typeof scanResults !== 'undefined' && scanResults || []).find(r => r && (r.name === nm || r.symbol === sym)) || null; } catch (_) { return null; } };

  /* ---------------- 2) the page's original four bots ---------------- */
  const LEG = { rf: 'Rise / Fall', eo: 'Even / Odd', ou: 'Over / Under', md: 'Matches / Differs' };
  const legCfg = b => lget('leg.' + b, { rev: false });
  const botOfCT = ct => /^(CALL|PUT)$/.test(ct) ? 'rf' : /^DIGIT(EVEN|ODD)$/.test(ct) ? 'eo' : /^DIGIT(OVER|UNDER)$/.test(ct) ? 'ou' : /^DIGIT(MATCH|DIFF)$/.test(ct) ? 'md' : null;
  const segVal = (id, attr) => { const b = document.querySelector('#' + id + ' button.active'); return b ? b.dataset[attr] : null; };
  const TRK = (() => { try { return JSON.parse(localStorage.getItem(LS + 'trk') || '{}'); } catch (_) { return {}; } })(); // contract id -> {ct, b, rev}
  const trkSave = () => { const k = Object.keys(TRK); if (k.length > 200) k.slice(0, k.length - 200).forEach(x => delete TRK[x]); try { localStorage.setItem(LS + 'trk', JSON.stringify(TRK)); } catch (_) { } };
  /** One market (side Both) picks the side from the chosen market's own scan; then Reverse flips it. Returns {frame, info} or null (unchanged). */
  function legacyRewrite(m) {
    const ct = m.contract_type, bot = botOfCT(ct); if (!bot) return null;
    const cfg = legCfg(bot), one = bot !== 'md' && segVal(bot + 'SigSeg', 'sig') === 'one';
    if (!cfg.rev && !one) return null;
    const sym = m.underlying_symbol || m.symbol, st = scanRow(sym); let f = Object.assign({}, m), changed = false;
    if (one && segVal(bot + 'SideSeg', 'side') === 'both' && st) {
      if (bot === 'rf' && st.risePct !== st.fallPct) f.contract_type = st.risePct > st.fallPct ? 'CALL' : 'PUT';
      if (bot === 'eo' && st.evenPct !== st.oddPct) f.contract_type = st.evenPct > st.oddPct ? 'DIGITEVEN' : 'DIGITODD';
      if (bot === 'ou' && st.digits) { const od = +(($('ouOverDigit') || {}).value || 4), ud = +(($('ouUnderDigit') || {}).value || 5), n = st.digits.length || 1;
        const ov = st.digits.filter(d => d > od).length / n, un = st.digits.filter(d => d < ud).length / n;
        if (ov !== un) { f.contract_type = ov > un ? 'DIGITOVER' : 'DIGITUNDER'; f.barrier = String(ov > un ? od : ud); } }
      changed = f.contract_type !== m.contract_type || f.barrier !== m.barrier;
    }
    let rev = false;
    if (cfg.rev) { const q = revFrame(f, st); if (q) { f = q; rev = true; changed = true; } }
    return changed ? { frame: f, info: { bot, ct: f.contract_type, b: f.barrier, rev } } : null;
  }
  // Tag sockets the page's inline bots create (stack frame in the page itself, not a .js file) and rewrite their proposals.
  const NWS = root.WebSocket;
  function fromPage() { const L = String(new Error().stack || '').split('\n').slice(1).map(s => s.trim()).filter(s => s && !/atsbots\.js/.test(s) && /:\d+:\d+\)?$/.test(s));
    const top = L.find(s => !/^at new |WebSocket/.test(s)) || L[0]; return !!top && !/\.js(\?[^:)]*)?:\d+:\d+\)?$/.test(top); }
  function hook(w) {
    const pend = {}, props = {}, buys = {};
    const send0 = w.send;
    w.send = function (data) {
      try { const m = JSON.parse(data);
        if (m && m.proposal && m.contract_type) { const r = legacyRewrite(m); if (r) { data = JSON.stringify(r.frame); if (m.req_id != null) pend[m.req_id] = r.info; } }
        else if (m && m.buy && props[m.buy]) { if (m.req_id != null) buys[m.req_id] = props[m.buy]; }
      } catch (_) { }
      return send0.call(this, data);
    };
    w.addEventListener('message', e => { let m; try { m = JSON.parse(e.data); } catch (_) { return; }
      if (m.msg_type === 'proposal' && m.proposal && pend[m.req_id]) { props[m.proposal.id] = pend[m.req_id]; delete pend[m.req_id]; }
      else if (m.msg_type === 'buy' && m.buy) { const i = buys[m.req_id] || (m.echo_req && props[m.echo_req.buy]); if (i) { TRK[m.buy.contract_id] = i; trkSave(); setTimeout(fixRows, 50); } delete buys[m.req_id]; } });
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
  let fixT = 0; const fixSoon = () => { clearTimeout(fixT); fixT = setTimeout(fixRows, 60); };

  function badge(card, on) { if (!card) return; let b = card.querySelector('.atsb-rvb'); if (on && !b) card.insertAdjacentHTML('beforeend', '<span class="atsb-rvb" title="Reverse on">R</span>'); else if (!on && b) b.remove(); }
  function initLegacy() {
    Object.keys(LEG).forEach(b => {
      const seg = $(b + 'SigSeg'), panel = $(b + 'Panel'); if (!seg || !panel || seg.dataset.atsb) return; seg.dataset.atsb = '1';
      const c = legCfg(b);
      if (b !== 'md') { // One market: trades the Market dropdown and reads only its signal (the bot's own "without signal" path + side from that market)
        seg.querySelectorAll('button').forEach(x => { if (x.dataset.sig === 'with') x.textContent = 'All markets'; if (x.dataset.sig === 'without') x.textContent = 'Off'; });
        seg.insertAdjacentHTML('beforeend', '<button type="button" data-sig="one">One market</button>');
        const one = seg.querySelector('[data-sig="one"]');
        seg.addEventListener('click', e => { const t = e.target.closest('button'); if (!t) return; setTimeout(() => { seg.querySelectorAll('button').forEach(z => z.classList.toggle('active', z === t)); const o = legCfg(b); o.sig = t.dataset.sig; lset('leg.' + b, o); }, 0); });
        if (c.sig) { const t = seg.querySelector('[data-sig="' + c.sig + '"]'); if (t) seg.querySelectorAll('button').forEach(z => z.classList.toggle('active', z === t)); }
        void one;
      }
      seg.insertAdjacentHTML('afterend', '<div class="rf-switch-row atsb-row"><span>Reverse <small>' + (b === 'md' ? 'market digit: most ↔ least' : b === 'ou' ? 'Over d ↔ Under 9−d' : 'opposite side') + '</small></span><label class="rf-switch"><input type="checkbox" id="' + b + 'AtsbRev"' + (c.rev ? ' checked' : '') + '><span class="rf-slider"></span></label></div>');
      const card = $(b + 'Card'); badge(card, c.rev);
      $(b + 'AtsbRev').addEventListener('change', e => { const o = legCfg(b); o.rev = e.target.checked; lset('leg.' + b, o); badge(card, o.rev); });
      new MutationObserver(fixSoon).observe(panel, { childList: true, subtree: true });
    });
    fixRows();
  }

  /* ---------------- 1) ATS bots in the browser ---------------- */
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
  const TC = {};
  async function ticks(sym, n) { const c = TC[sym]; if (c && Date.now() - c.at < 2500 && c.prices.length >= n) return c;
    const m = await psend({ ticks_history: sym, count: Math.max(n, 2), end: 'latest', style: 'ticks' }); const h = m.history || {};
    const pip = m.pip_size != null ? +m.pip_size : (root.ATSDigits && root.ATSDigits.PIPS[sym] != null ? root.ATSDigits.PIPS[sym] : 2);
    const o = { at: Date.now(), prices: (h.prices || []).map(Number), pip }; o.digits = o.prices.map(p => Math.round(p * Math.pow(10, pip)) % 10); TC[sym] = o; return o; }
  async function candles(sym, g, n) { const m = await psend({ ticks_history: sym, count: n, end: 'latest', style: 'candles', granularity: g }); return (m.candles || []).map(c => ({ open: +c.open, high: +c.high, low: +c.low, close: +c.close, epoch: +c.epoch })); }
  async function each(list, fn) { const out = []; for (let i = 0; i < list.length; i += 6) out.push(...await Promise.all(list.slice(i, i + 6).map(x => fn(x).catch(() => null)))); return out; }

  const T = { ws: null, id: 1, pend: {}, cur: 'USD' };
  const getToken = () => localStorage.getItem('deriv_access_token');
  async function api(path, opts) { const token = getToken(); if (!token) throw new Error('Connect your account first');
    const res = await fetch('https://api.derivws.com' + path, Object.assign({}, opts, { headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', 'Deriv-App-ID': '34RU3QCnEXwrEcu4GdFMY' } }));
    const d = await res.json().catch(() => ({})); if (!res.ok) throw new Error(d.message || 'API error'); return d; }
  async function tradeOpen() {
    if (T.ws && T.ws.readyState === 1 && T.mode === (isReal() ? 'real' : 'demo')) return;
    const list = (await api('/trading/v1/options/accounts')).data || [];
    const acc = isReal() ? list.find(a => a.account_type === 'real') : (list.find(a => a.account_type === 'demo') || list[0]);
    if (!acc) throw new Error(isReal() ? 'No real account' : 'No account'); T.cur = acc.currency || 'USD';
    const otp = await api('/trading/v1/options/accounts/' + (acc.account_id || acc.loginid) + '/otp', { method: 'POST', body: '{}' });
    const url = otp.url || otp.ws_url || (otp.data && otp.data.url); if (!url) throw new Error('No trade socket');
    if (T.ws) try { T.ws.close(); } catch (_) { }
    await new Promise((res, rej) => { const w = new NWS(url); T.ws = w; const t = setTimeout(() => rej(new Error('Socket timeout')), 10000);
      w.onopen = () => { clearTimeout(t); T.mode = isReal() ? 'real' : 'demo'; res(); };
      w.onclose = () => { Object.values(T.pend).forEach(p => p.rej(new Error('Trade offline'))); T.pend = {}; };
      w.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (_) { return; } const p = T.pend[m.req_id]; if (!p) return; delete T.pend[m.req_id]; m.error ? p.rej(new Error(m.error.message || 'Error')) : p.res(m); }; });
  }
  async function tsend(q) { if (!T.ws || T.ws.readyState !== 1) await tradeOpen();
    return new Promise((res, rej) => { const id = T.id++; T.pend[id] = { res, rej }; T.ws.send(JSON.stringify(Object.assign({}, q, { req_id: id }))); setTimeout(() => { if (T.pend[id]) { delete T.pend[id]; rej(new Error('Timeout')); } }, 15000); }); }

  const BOTS = {
    aeo: { name: 'Even / Odd', icon: 'E/O', type: 'evenodd', sides: [['even', 'Even'], ['odd', 'Odd'], ['both', 'Both']], side: 'both' },
    aou: { name: 'Over / Under', icon: 'O/U', type: 'overunder', sides: [['over', 'Over'], ['under', 'Under'], ['both', 'Both']], side: 'both' },
    amd: { name: 'Matches / Differs', icon: 'M/D', type: 'matchdiff', sides: [['match', 'Matches'], ['differ', 'Differs']], side: 'differ' },
    ahl: { name: 'Higher / Lower', icon: 'H/L', type: 'hl', sides: [['higher', 'Higher'], ['lower', 'Lower'], ['both', 'Both']], side: 'both' },
    arf: { name: 'Rise / Fall', icon: 'R/F', type: 'rf', sides: [['rise', 'Rise'], ['fall', 'Fall'], ['both', 'Both']], side: 'both' }
  };
  const IDS = Object.keys(BOTS);
  const DEF = id => ({ market: '1HZ25V', side: BOTS[id].side, sig: 'all', reverse: false, stake: 0.35, tp: 1, sl: 2, mart: 'Auto', steps: 2, mgOn: true, smart: true,
    dur: id === 'arf' ? 1 : id === 'ahl' ? 5 : 1, payout: 25, over: 4, under: 5, src: 'market', digit: 5, lookback: 100 });
  const SIGS = [['all', 'All markets'], ['off', 'Off'], ['one', 'One market']];

  /* plans: { sym, ct, barrier?, side, why, reversed } | { wait } */
  function digitParams(id, s) { const D = root.ATSDigits, type = BOTS[id].type;
    return Object.assign(D.params ? D.params(type) : Object.assign({}, D.COMMON, D.TYPES[type].defaults), { symbol: s.market, side: s.side, over_digit: +s.over, under_digit: +s.under, digit_src: s.src, digit: +s.digit,
      signal: s.sig !== 'off', scan: s.sig === 'one' ? 'one' : 'all', ticks: Math.min(10, Math.max(1, +s.dur || 1)), lookback: +s.lookback || 100, reverse: !!s.reverse, strategy: 'current' }); }
  /** Same as the ATS server's dgLoop: own market first; All markets adds the rest of the scan list; One market and Off read the own market only. */
  async function planDigits(id, s, k) {
    const D = root.ATSDigits, type = BOTS[id].type, p = digitParams(id, s);
    const syms = s.sig === 'all' ? [p.symbol].concat(D.SCAN.filter(x => x !== p.symbol)) : [p.symbol];
    const scan = (await each(syms, async sym => { const t = await ticks(sym, p.lookback); return D.scanStats(sym, t.digits.slice(-p.lookback), p); })).filter(Boolean);
    let pl = D.plan(type, p, scan, k); pl = D.reverse(type, p, pl);
    if (pl.wait) return { wait: pl.wait };
    return { sym: pl.symbol || p.symbol, ct: pl.contract_type, barrier: pl.barrier, side: pl.side, why: pl.why, reversed: !!pl.reversed, dur: p.ticks, unit: 't', pl, p };
  }
  const drift = xs => { if (xs.length < 3) return null; let path = 0; for (let i = 1; i < xs.length; i++) path += Math.abs(xs[i] - xs[i - 1]); const d = xs[xs.length - 1] - xs[0]; return { d, er: path ? Math.abs(d) / path : 0 }; };
  /** ATS Bot Higher/Lower: 60-tick drift decides the side (up -> Higher, down -> Lower); All markets takes the cleanest drift. */
  async function planHL(s, alt) {
    const D = root.ATSDigits, syms = s.sig === 'all' ? D.SCAN.slice() : [s.market];
    let side = null, sym = s.market, why = '';
    if (s.sig === 'off') { side = s.side === 'both' ? (alt % 2 ? 'LOWER' : 'HIGHER') : s.side.toUpperCase(); why = s.side === 'both' ? 'alternate' : 'fixed side'; }
    else {
      const rows = (await each(syms, async x => { const t = await ticks(x, 61); const z = drift(t.prices.slice(-61)); return z && z.d ? { sym: x, side: z.d > 0 ? 'HIGHER' : 'LOWER', er: z.er } : null; })).filter(Boolean)
        .filter(r => s.side === 'both' || r.side === s.side.toUpperCase());
      if (!rows.length) return { wait: s.side === 'both' ? 'No drift yet' : 'Drift is against ' + s.side };
      const best = rows.reduce((a, b) => b.er > a.er ? b : a); side = best.side; sym = best.sym; why = '60-tick drift ' + (side === 'HIGHER' ? 'up' : 'down') + ' (' + (best.er * 100).toFixed(0) + '% clean) on ' + nameOf(sym);
    }
    let reversed = false; if (s.reverse) { side = side === 'HIGHER' ? 'LOWER' : 'HIGHER'; why += ' · reversed'; reversed = true; }
    return { sym, ct: side, side: side.toLowerCase(), why, reversed, dur: 5, unit: 't' };
  }
  const PRED = {};
  async function predictOn(sym, sec) {
    const E = root.ATSEngine, C = root.V25Core, tfs = E.analysisTFs(sec), key = sym + ':' + tfs['1h'], c = PRED[key];
    if (c && Date.now() - c.at < Math.max(15e3, Math.min(60e3, sec * 250))) return c.pred;
    const got = {}, cs = {}; for (const slot of Object.keys(tfs)) { const g = tfs[slot]; if (!got[g]) got[g] = await candles(sym, g, g === 86400 ? 300 : 1000); cs[slot] = got[g]; }
    const m1 = cs['1m'], last = m1[m1.length - 1]; if (!last) throw new Error('no candles');
    const pred = C.predict({ symbol: sym, candles: cs, price: last.close, epoch: last.epoch }, { signal_type: 'manual', source: 'analyzer' }); pred.tf = E.gLabel(tfs['1h']); PRED[key] = { at: Date.now(), pred }; return pred;
  }
  /** ATS Rise/Fall: the server's analysis (shared/core.js predict on the candle set of the duration). All markets takes the strongest call. */
  async function planRF(s, alt) {
    const D = root.ATSDigits, sec = Math.max(1, Math.round(+s.dur || 1)) * 60;
    let ct = null, sym = s.market, why = '';
    if (s.sig === 'off') { const side = s.side === 'both' ? (alt % 2 ? 'fall' : 'rise') : s.side; ct = side === 'rise' ? 'CALL' : 'PUT'; why = s.side === 'both' ? 'alternate' : 'fixed side'; }
    else {
      const syms = s.sig === 'all' ? D.SCAN.filter(x => !/^JD/.test(x)) : [s.market];
      const rows = (await each(syms, async x => { const p = await predictOn(x, sec); const dir = p.direction === 'buy' ? 'rise' : p.direction === 'sell' ? 'fall' : null; return dir ? { sym: x, dir, conf: +p.confidence || 0, tf: p.tf } : null; })).filter(Boolean)
        .filter(r => s.side === 'both' || r.dir === s.side);
      if (!rows.length) return { wait: 'Analysis neutral' };
      const b = rows.reduce((a, z) => z.conf > a.conf ? z : a); ct = b.dir === 'rise' ? 'CALL' : 'PUT'; sym = b.sym; why = 'analysis ' + (b.dir === 'rise' ? 'Rise' : 'Fall') + ' ' + b.conf + '% on ' + b.tf + ' · ' + nameOf(sym);
    }
    let reversed = false; if (s.reverse) { ct = ct === 'CALL' ? 'PUT' : 'CALL'; why += ' · reversed'; reversed = true; }
    return { sym, ct, side: ct === 'CALL' ? 'rise' : 'fall', why, reversed, dur: Math.round(sec / 60), unit: 'm' };
  }
  const autoF = r => r > 0 ? Math.round((1 + r) / r * 100) / 100 : 2.1;
  function stakeFor(id, s, st, pl) {
    let f = 1;
    if (s.mgOn && st.consec > 0) {
      if (/^auto$/i.test(String(s.mart).trim())) { const D = root.ATSDigits;
        if (id === 'aou' && pl.pl) f = D.martFactor('overunder', Object.assign({}, pl.p, { martingale: true, mg_mode: 'digit' }), pl.pl);
        else if (id === 'amd' && pl.pl) f = D.martFactor('matchdiff', Object.assign({}, pl.p, { martingale: true, mg_mode: 'side' }), pl.pl);
        else f = autoF(st.ratio || (id === 'ahl' ? s.payout / 100 : 0.95)); }
      else f = Math.max(1, +s.mart || 2.1);
    }
    let k = r2(Math.max(0.35, +s.stake || 0.35) * Math.pow(f, st.consec));
    if (s.smart) { const room = r2(+s.sl + st.pl); if (k > room) k = r2(Math.max(0.35, room)); }
    return k;
  }
  async function proposal(id, s, pl, stake) {
    const base = { proposal: 1, amount: stake, basis: 'stake', currency: T.cur, underlying_symbol: pl.sym, contract_type: pl.ct, duration: pl.dur, duration_unit: pl.unit };
    if (id !== 'ahl') { const req = Object.assign({}, base); if (pl.barrier != null) req.barrier = String(pl.barrier); return { req, r: await tsend(req) }; }
    const pip = (TC[pl.sym] && TC[pl.sym].pip) != null ? TC[pl.sym].pip : 2, step = Math.pow(10, -pip);
    const t = TC[pl.sym], xs = t ? t.prices.slice(-61) : []; let sd = 0; for (let i = 5; i < xs.length; i++) sd += Math.abs(xs[i] - xs[i - 5]); sd = xs.length > 6 ? sd / (xs.length - 5) : step * 50;
    let lastReq = null;
    const quoteAt = async off => { const req = Object.assign({}, base, { barrier: (pl.ct === 'HIGHER' ? '-' : '+') + (+off).toFixed(pip) }); lastReq = req;
      try { const r = await tsend(req), pr = r.proposal; return { ratio: (+pr.payout - +pr.ask_price) / +pr.ask_price, prop: { req, r } }; }
      catch (e) { const m = String(e.message || e); if (/close|too near|barrier/i.test(m) && !/return/i.test(m)) return { near: true }; if (/return/i.test(m)) return { ratio: 0 }; throw e; } };
    const f = await root.ADBCore.searchBarrier(quoteAt, { dec: true, target: +s.payout || 25, start: Math.max(step * 2, sd), pip, tol: 2, maxTries: 7 });
    if (!f) throw new Error('No barrier pays ' + s.payout + '% on ' + nameOf(pl.sym));
    pl.barrier = f.prop.req.barrier; void lastReq; return f.prop;
  }

  class Run {
    constructor(id, s) { this.id = id; this.s = s; this.st = { pl: 0, wins: 0, losses: 0, consec: 0, n: 0, ratio: 0 }; this.hist = []; this.running = false; this.open = null; this.alt = 0; this.errs = 0; }
    stop() { this.running = false; }
    async plan() { const id = this.id, s = this.s; if (id === 'ahl') return planHL(s, this.alt++); if (id === 'arf') return planRF(s, this.alt++); return planDigits(id, s, this.st.n); }
    async run() {
      this.running = true;
      while (this.running) {
        try { const r = await this.step(); this.errs = 0; if (r === 'stop') break; }
        catch (e) { this.errs++; ui.ev(this.id, 'error', String(e.message || e)); if (this.errs >= 5) { ui.ev(this.id, 'stop', 'errors'); break; } await sleep(3000); }
      }
      this.running = false; ui.done(this.id);
    }
    async step() {
      const id = this.id, s = this.s, st = this.st;
      const pl = await this.plan(); if (!this.running) return 'stop';
      if (pl.wait) { ui.ev(id, 'wait', pl.wait); await sleep(id === 'arf' ? 5000 : 2000); return; }
      const stake = stakeFor(id, s, st, pl);
      ui.ev(id, 'attempt', ctLabel(pl.ct, pl.barrier) + ' · ' + nameOf(pl.sym) + ' · $' + stake.toFixed(2) + ' — ' + pl.why);
      const q = await proposal(id, s, pl, stake); if (!this.running) return 'stop';
      const pr = q.r.proposal; st.ratio = (+pr.payout - +pr.ask_price) / +pr.ask_price;
      const b = await tsend({ buy: pr.id, price: +pr.ask_price });
      const cid = b.buy.contract_id, row = { id: cid, at: Date.now(), sym: pl.sym, ct: pl.ct, barrier: q.req.barrier != null ? q.req.barrier : pl.barrier, stake: +b.buy.buy_price || stake, pl: null, reversed: pl.reversed, status: 'Open' };
      this.open = row; this.hist.unshift(row); if (this.hist.length > 60) this.hist.pop(); ui.ev(id, 'open', row);
      const t0 = Date.now(); let poc = null;
      while (Date.now() - t0 < 30 * 60e3) { await sleep(1000);
        try { poc = (await tsend({ proposal_open_contract: 1, contract_id: cid })).proposal_open_contract; } catch (_) { continue; }
        if (poc && (poc.is_sold || /^(won|lost|sold)$/.test(poc.status || ''))) break; }
      this.open = null;
      const p = poc ? r2(+poc.profit) : 0; row.pl = p; row.status = p >= 0 ? 'Won' : 'Lost';
      st.pl = r2(st.pl + p); st.n++; if (p >= 0) { st.wins++; st.consec = 0; } else { st.losses++; st.consec++; }
      ui.ev(id, 'settled', row);
      if (st.pl >= +s.tp) { ui.ev(id, 'stop', 'tp'); return 'stop'; }
      if (st.pl <= -s.sl) { ui.ev(id, 'stop', 'sl'); return 'stop'; }
      if (s.mgOn && st.consec > +s.steps) { ui.ev(id, 'stop', 'steps'); return 'stop'; }
    }
  }

  /* ---------------- UI ---------------- */
  const U = {}; const runOf = id => U[id] && U[id].run;
  function seg(id, key, opts, val) { return '<div class="rf-seg atsb-seg" id="' + id + key + '" data-k="' + key + '">' + opts.map(o => '<button type="button" data-v="' + o[0] + '"' + (o[0] === val ? ' class="active"' : '') + '>' + o[1] + '</button>').join('') + '</div>'; }
  const fld = (id, k, label, val, attrs) => '<div class="rf-field"><label>' + label + '</label><input id="' + id + k + '" value="' + esc(val) + '" ' + (attrs || 'type="number" step="0.01"') + '></div>';
  function panelHTML(id) {
    const B = BOTS[id], s = lget(id, DEF(id)), dg = !!root.ATSDigits && /^a(eo|ou|md)$/.test(id);
    const durL = id === 'arf' ? 'Duration (min)' : id === 'ahl' ? 'Target payout %' : 'Ticks';
    const durK = id === 'ahl' ? 'Payout' : 'Dur', durV = id === 'ahl' ? s.payout : s.dur;
    let extra = '';
    if (id === 'aou') extra = '<div class="rf-row">' + fld(id, 'Over', 'Over digit', s.over, 'type="number" min="0" max="8"') + fld(id, 'Under', 'Under digit', s.under, 'type="number" min="1" max="9"') + '</div>';
    if (id === 'amd') extra = '<div class="rf-row"><div class="rf-field"><label>Digit</label><select id="amdSrc"><option value="market"' + (s.src === 'market' ? ' selected' : '') + '>Market digit</option><option value="user"' + (s.src === 'user' ? ' selected' : '') + '>My digit</option><option value="random"' + (s.src === 'random' ? ' selected' : '') + '>Random</option></select></div>' + fld(id, 'Digit', 'My digit', s.digit, 'type="number" min="0" max="9"') + '</div>';
    void dg;
    return '<div class="rf-panel atsb-panel" id="' + id + 'Panel" data-bot="' + id + '">' +
      '<div class="rf-account-mode demo" id="' + id + 'AccountMode">DEMO</div>' +
      '<div class="atsb-sub">ATS bot · same logic as the ATS server, runs here on your connected account</div>' +
      '<h3>Market</h3><div class="rf-field atsb-mb"><select id="' + id + 'Market"></select></div>' +
      '<h3>Trade Type</h3>' + seg(id, 'Side', B.sides, s.side) +
      '<h3>Signals</h3>' + seg(id, 'Sig', SIGS, s.sig) + '<div class="atsb-hint" id="' + id + 'SigHint"></div>' +
      '<div class="rf-switch-row atsb-row"><span>Reverse <small>' + ({ aeo: 'Even ↔ Odd', aou: 'Over d ↔ Under 9−d', amd: 'market digit: most ↔ least', ahl: 'Higher ↔ Lower, barrier sign flips', arf: 'Rise ↔ Fall' }[id]) + '</small></span><label class="rf-switch"><input type="checkbox" id="' + id + 'Rev"' + (s.reverse ? ' checked' : '') + '><span class="rf-slider"></span></label></div>' +
      '<h3>Trade Parameters</h3>' +
      '<div class="rf-row">' + fld(id, 'Stake', 'Stake', s.stake, 'type="number" min="0.35" step="0.01"') + fld(id, 'TP', 'Target Profit', s.tp, 'type="number" min="0.1" step="0.1"') + fld(id, 'SL', 'Stoploss', s.sl, 'type="number" min="0.1" step="0.1"') +
        fld(id, 'Mart', 'Martingale', s.mart, 'type="text" inputmode="decimal"') + '</div>' +
      '<div class="rf-row">' + fld(id, 'Steps', 'Martingale Steps', s.steps, 'type="number" min="0" max="10"') + fld(id, durK, durL, durV, 'type="number" min="1" step="1"') + '</div>' + extra +
      '<div class="rf-switch-row"><span>Martingale</span><label class="rf-switch"><input type="checkbox" id="' + id + 'MgOn"' + (s.mgOn ? ' checked' : '') + '><span class="rf-slider"></span></label></div>' +
      '<div class="rf-switch-row"><span>Smart Martingale</span><label class="rf-switch"><input type="checkbox" id="' + id + 'Smart"' + (s.smart ? ' checked' : '') + '><span class="rf-slider"></span></label></div>' +
      '<div class="rf-btns"><button type="button" class="rf-btn start" id="' + id + 'Start">Start</button><button type="button" class="rf-btn stop" id="' + id + 'Stop" disabled>Stop</button><button type="button" class="rf-btn reset" id="' + id + 'Reset">Reset</button></div>' +
      '<div class="rf-session-bar"><div class="rf-session-pill" id="' + id + 'PillPL"><div class="sp-label">Session P/L</div><div class="sp-val" id="' + id + 'SessPL">$0.00</div></div>' +
        '<div class="rf-session-pill"><div class="sp-label">Wins</div><div class="sp-val" id="' + id + 'SessWins">0</div></div><div class="rf-session-pill"><div class="sp-label">Losses</div><div class="sp-val" id="' + id + 'SessLosses">0</div></div></div>' +
      '<div class="rf-note" id="' + id + 'Note">Ready. Connect your account, then Start.</div>' +
      '<div class="rf-live"><div class="rf-live-label">Live</div><div class="rf-live-status" id="' + id + 'LiveStatus">Idle</div><div class="rf-live-detail" id="' + id + 'LiveDetail">Waiting for signal</div></div>' +
      '<div class="rf-activity"><div class="rf-activity-head">Recent Activity</div><div class="rf-tx-wrap"><div id="' + id + 'Hist" class="rf-tx-list"><div class="rf-tx-empty">No trades yet</div></div></div></div>' +
      '</div>';
  }
  const segOf = (id, k) => { const b = document.querySelector('#' + id + k + ' button.active'); return b ? b.dataset.v : null; };
  function settingsOf(id) {
    const d = DEF(id), v = k => $(id + k), num = (k, dv) => { const e = v(k); const x = e ? +e.value : NaN; return isFinite(x) && e.value !== '' ? x : dv; };
    return { market: v('Market').value || d.market, side: segOf(id, 'Side') || d.side, sig: segOf(id, 'Sig') || 'all', reverse: v('Rev').checked,
      stake: Math.max(0.35, num('Stake', d.stake)), tp: Math.max(0.1, num('TP', d.tp)), sl: Math.max(0.1, num('SL', d.sl)), mart: (v('Mart').value || 'Auto').trim(), steps: Math.max(0, Math.round(num('Steps', d.steps))),
      mgOn: v('MgOn').checked, smart: v('Smart').checked, dur: Math.max(1, Math.round(num('Dur', d.dur))), payout: Math.max(1, num('Payout', d.payout)),
      over: Math.min(8, Math.max(0, Math.round(num('Over', d.over)))), under: Math.min(9, Math.max(1, Math.round(num('Under', d.under)))), src: id === 'amd' ? $('amdSrc').value : d.src, digit: Math.min(9, Math.max(0, Math.round(num('Digit', d.digit)))), lookback: d.lookback };
  }
  function hint(id) { const s = settingsOf(id), h = $(id + 'SigHint'); if (!h) return;
    h.textContent = s.sig === 'all' ? 'Scans every market and takes the best signal' : s.sig === 'one' ? 'Reads and trades only ' + nameOf(s.market) : 'No signal: trades ' + nameOf(s.market) + ' every cycle with the Trade Type side';
    badge($(id + 'Card'), s.reverse); }
  const note = (id, t) => { const e = $(id + 'Note'); if (e) e.textContent = t; };
  const live = (id, st, d, cls) => { const a = $(id + 'LiveStatus'), b = $(id + 'LiveDetail'); if (a) { a.textContent = st; a.className = 'rf-live-status' + (cls ? ' ' + cls : ''); } if (b) b.textContent = d; };
  function render(id) {
    const r = runOf(id), body = $(id + 'Hist'); if (!body) return; const st = r ? r.st : { pl: 0, wins: 0, losses: 0 };
    $(id + 'SessPL').textContent = (st.pl < 0 ? '-$' : '$') + Math.abs(st.pl).toFixed(2); $(id + 'SessWins').textContent = st.wins; $(id + 'SessLosses').textContent = st.losses;
    const pill = $(id + 'PillPL'); if (pill) { pill.classList.toggle('pos', st.pl > 0); pill.classList.toggle('neg', st.pl < 0); }
    const rows = r ? r.hist : []; if (!rows.length) { body.innerHTML = '<div class="rf-tx-empty">No trades yet</div>'; return; }
    body.innerHTML = rows.map(t => { const pl = t.pl == null ? '—' : (t.pl >= 0 ? '+' : '') + t.pl.toFixed(2), cls = t.pl == null ? '' : t.pl >= 0 ? 'pos' : 'neg';
      return '<div class="rf-tx-item"><div><div class="rf-tx-main"><span class="rf-tx-type' + (t.ct === 'CALL' || t.ct === 'HIGHER' ? ' rise' : t.ct === 'PUT' || t.ct === 'LOWER' ? ' fall' : '') + '">' + esc(ctLabel(t.ct, /^(HIGHER|LOWER)$/.test(t.ct) ? null : t.barrier)) + '</span>' + (t.reversed ? '<span class="atsb-r" title="Reversed">R</span>' : '') +
        '<span class="rf-tx-ref">' + String(t.id).slice(-8) + '</span></div><div class="rf-tx-sub">' + esc(nameOf(t.sym)) + (/^(HIGHER|LOWER)$/.test(t.ct) && t.barrier ? ' · ' + esc(t.barrier) : '') + ' · $' + (+t.stake).toFixed(2) + '</div></div>' +
        '<div class="rf-tx-right"><div class="rf-tx-pl ' + cls + '">' + pl + '</div><div class="rf-tx-status ' + (t.status === 'Open' ? 'open' : t.pl >= 0 ? 'won' : 'lost') + '">' + t.status + '</div></div></div>'; }).join('');
  }
  function setRunning(id, on) { $(id + 'Start').disabled = on; $(id + 'Stop').disabled = !on; $(id + 'Panel').querySelectorAll('input,select,.atsb-seg button').forEach(e => { e.disabled = on; }); }
  const ui = {
    ev(id, type, x) {
      if (type === 'wait') live(id, 'Idle', x);
      else if (type === 'attempt') { live(id, 'Attempting', x, 'attempt'); }
      else if (type === 'open') { live(id, ctLabel(x.ct, x.barrier) + ' open', 'Stake $' + (+x.stake).toFixed(2) + (x.reversed ? ' · reversed' : ''), 'open'); render(id); }
      else if (type === 'settled') { live(id, 'Closed', (x.pl >= 0 ? '+' : '') + x.pl.toFixed(2), 'closed'); render(id); }
      else if (type === 'error') note(id, 'Error: ' + x);
      else if (type === 'stop') note(id, x === 'tp' ? 'Target profit reached' : x === 'sl' ? 'Stoploss hit' : x === 'steps' ? 'Martingale steps used up' : 'Stopped after repeated errors');
    },
    done(id) { setRunning(id, false); render(id); }
  };
  function goldConfirm(text) { return new Promise(res => {
    const w = document.createElement('div'); w.className = 'atsb-sheet'; w.innerHTML = '<div class="atsb-sheet-box"><div class="atsb-sheet-t">Real account</div><div class="atsb-sheet-s">' + esc(text) + '</div><div class="atsb-sheet-b"><button type="button" class="atsb-no">Cancel</button><button type="button" class="atsb-yes">Start on Real</button></div></div>';
    document.body.appendChild(w); const end = v => { w.remove(); res(v); }; w.querySelector('.atsb-no').onclick = () => end(false); w.querySelector('.atsb-yes').onclick = () => end(true); w.onclick = e => { if (e.target === w) end(false); }; }); }
  async function start(id) {
    if (!getToken()) return note(id, 'Connect your account first');
    if (runOf(id) && runOf(id).running) return;
    const s = settingsOf(id); lset(id, s);
    if (isReal() && !(await goldConfirm('Start ' + BOTS[id].name + ' with your real money? Stake $' + s.stake.toFixed(2) + (s.reverse ? ' · reversed' : '') + '.'))) return;
    try { note(id, 'Connecting…'); await tradeOpen(); } catch (e) { return note(id, 'Start failed: ' + (e.message || e)); }
    const prev = runOf(id), r = new Run(id, s); if (prev && !U[id].fresh) { r.st = prev.st; r.hist = prev.hist; } U[id].fresh = false; U[id].run = r;
    setRunning(id, true); note(id, 'Running · ' + (s.sig === 'one' ? 'signals of ' + nameOf(s.market) + ' only' : s.sig === 'all' ? 'all-market signals' : 'no signal') + (s.reverse ? ' · reversed' : ''));
    r.run();
  }
  function stop(id) { const r = runOf(id); if (r) r.stop(); note(id, r && r.open ? 'Stopping after the open trade…' : 'Manual stop'); if (!(r && r.open)) setRunning(id, false); }
  function reset(id) { const r = runOf(id); if (r && r.open) return note(id, 'Wait for the open trade to close'); if (r) r.stop(); U[id].run = null; U[id].fresh = true; setRunning(id, false); render(id); live(id, 'Idle', 'Waiting for signal'); note(id, 'Reset. Ready.'); }
  function closeAll(except) { document.querySelectorAll('#viewBots .rf-panel.open').forEach(p => { if (p.id !== except) p.classList.remove('open'); });
    document.querySelectorAll('#viewBots .bot-card .bot-badge').forEach(b => { const c = b.closest('.bot-card'); const p = c && c.id && $(c.id.replace(/Card$/, 'Panel')); if (!p || !p.classList.contains('open')) b.textContent = 'Open'; }); }
  function initATS() {
    const grid = document.querySelector('#viewBots .bot-grid'); if (!grid || $('aeoCard')) return;
    grid.insertAdjacentHTML('beforeend', '<div class="atsb-head">ATS bots</div>');
    let anchor = document.querySelector('#viewBots .rf-panel:last-of-type') || grid;
    const panels = Array.from(document.querySelectorAll('#viewBots .rf-panel')); if (panels.length) anchor = panels[panels.length - 1];
    IDS.forEach(id => {
      const B = BOTS[id];
      grid.insertAdjacentHTML('beforeend', '<div class="bot-card atsb-card ' + id + '" id="' + id + 'Card" style="cursor:pointer"><div class="bot-badge" id="' + id + 'BotBadge">Open</div><div class="bot-icon">' + B.icon + '</div><div class="bot-name">' + B.name + '</div><div class="bot-desc">ATS server logic</div></div>');
      anchor.insertAdjacentHTML('afterend', panelHTML(id)); anchor = $(id + 'Panel'); U[id] = { run: null };
      const mk = $(id + 'Market'), s = lget(id, DEF(id)), D = root.ATSDigits;
      const list = (id === 'arf' ? D.SCAN.filter(x => !/^JD/.test(x)) : D.SCAN).map(x => ({ value: x, name: nameOf(x) }));
      mk.innerHTML = list.map(o => '<option value="' + o.value + '"' + (o.value === s.market ? ' selected' : '') + '>' + esc(o.name) + '</option>').join('');
      const keep = () => { lset(id, settingsOf(id)); hint(id); };
      $(id + 'Panel').querySelectorAll('.atsb-seg').forEach(sg => sg.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.disabled) return; sg.querySelectorAll('button').forEach(z => z.classList.toggle('active', z === b)); keep(); }));
      $(id + 'Panel').querySelectorAll('input,select').forEach(e => e.addEventListener('change', keep));
      $(id + 'Card').addEventListener('click', e => { e.stopPropagation(); const p = $(id + 'Panel'); closeAll(id + 'Panel'); const open = p.classList.toggle('open'); $(id + 'BotBadge').textContent = open ? 'Close' : 'Open'; if (open) setTimeout(() => p.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50); });
      $(id + 'Start').onclick = () => start(id); $(id + 'Stop').onclick = () => stop(id); $(id + 'Reset').onclick = () => reset(id);
      hint(id);
    });
    // the page's other cards close ours
    grid.querySelectorAll('.bot-card:not(.atsb-card)').forEach(c => c.addEventListener('click', () => IDS.forEach(id => { const p = $(id + 'Panel'); if (p) p.classList.remove('open'); const b = $(id + 'BotBadge'); if (b) b.textContent = 'Open'; })));
    const src = $('rfAccountMode'); const sync = () => IDS.forEach(id => { const e = $(id + 'AccountMode'); if (e && src) { e.textContent = src.textContent; e.className = src.className; } });
    if (src) new MutationObserver(sync).observe(src, { attributes: true, childList: true, characterData: true, subtree: true }); sync();
  }
  function css() { if ($('atsbCss')) return; const st = document.createElement('style'); st.id = 'atsbCss';
    st.textContent = '.atsb-head{grid-column:1/-1;font-size:11px;font-weight:800;letter-spacing:.6px;text-transform:uppercase;color:var(--muted);margin:6px 2px -2px}' +
      '.bot-card.atsb-card .bot-icon{color:#38bdf8;background:#0e2230;border-color:#1b3d52}body.theme-light .bot-card.atsb-card .bot-icon{color:#0369a1;background:#f0f9ff;border-color:#bae6fd}' +
      '.atsb-rvb{position:absolute;right:12px;bottom:12px;font-size:10px;font-weight:800;line-height:16px;padding:0 5px;border-radius:5px;border:1px solid currentColor;color:var(--muted)}' +
      '.atsb-r{display:inline-block;margin-left:5px;font-size:10px;font-weight:800;line-height:14px;padding:0 4px;border-radius:4px;border:1px solid currentColor;color:var(--muted);vertical-align:middle}' +
      '.atsb-row small{font-size:10px;font-weight:600;color:var(--muted);margin-left:4px}.atsb-sub{font-size:11px;color:var(--muted);margin:-2px 0 10px}.atsb-mb,.atsb-seg{margin-bottom:12px}' +
      '.atsb-hint{font-size:10px;color:var(--muted);margin:-6px 0 10px}.atsb-seg button{min-height:30px;font-size:12px}.rf-seg button[data-sig="one"].active,.atsb-seg button.active[data-v="one"]{background:rgba(56,189,248,.12);color:#38bdf8}' +
      '.atsb-sheet{position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.45);display:flex;align-items:flex-end;justify-content:center}' +
      '.atsb-sheet-box{width:min(420px,100%);background:var(--card,#121826);color:var(--text);border:1px solid #d4a017;border-radius:16px 16px 0 0;padding:16px}' +
      '.atsb-sheet-t{font-weight:800;color:#d4a017;margin-bottom:6px}.atsb-sheet-s{font-size:13px;margin-bottom:12px}.atsb-sheet-b{display:flex;gap:8px;justify-content:flex-end}' +
      '.atsb-sheet-b button{height:32px;padding:0 14px;border-radius:9px;border:1px solid var(--line2,#2a3346);background:transparent;color:var(--text);font-weight:700}.atsb-sheet-b .atsb-yes{background:#d4a017;border-color:#d4a017;color:#1a1300}';
    document.head.appendChild(st); }
  function load(src, ok) { return new Promise(res => { if (ok()) return res(true); const t = document.createElement('script'); t.src = src; t.onload = () => res(true); t.onerror = () => res(false); document.head.appendChild(t); }); }
  async function boot() {
    css(); try { initLegacy(); } catch (e) { console.warn('atsbots legacy', e); }
    await load('./shared/digits.js?v=1', () => !!root.ATSDigits);
    await Promise.all([load('./shared/core.js?v=1', () => !!root.V25Core), load('./shared/ats-engine.js?v=92', () => !!root.ATSEngine)]);
    if (root.ATSDigits && root.ADBCore) initATS();
  }
  root.ATSBots = { BOTS, revFrame, legacyRewrite, ctLabel, planDigits, planHL, planRF, stakeFor, settingsOf, start, stop, reset, badge, runs: U, TRK };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})(typeof window !== 'undefined' ? window : globalThis);
