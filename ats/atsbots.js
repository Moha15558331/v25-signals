/* Deriv Bots (atsbots.js v5, app 4.39.10): Reverse and Signals on the page's original bots (Rise/Fall, Even/Odd, Over/Under, Matches/Differs).
 *  Reverse: the outgoing proposal is flipped before it leaves (Even<->Odd, Rise<->Fall, Over d -> Under d+1, Under d -> Over d-1, Matches <-> Differs on the same digit);
 *           Over/Under and Matches/Differs martingale stakes are recomputed for the contract actually bought;
 *           history rows, the status line and the Live card show the side actually bought, with a small R.
 *  One market (Rise/Fall, Even/Odd, Over/Under): the signal comes from the chosen market's own last N ticks ("Ticks to analyze"), read on the public feed
 *           with that market's pip size; the Live Signals cards show that market; Both picks the higher share, a tie waits, it never alternates.
 *  Run on server (all 10 bots): a small switch in each bot; when it is on, Start / Stop / Reset go to the ATS server, which runs the same bot
 *           with the same settings on its own (it keeps trading with the app closed); P/L, Live, notes and history come from the server.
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
    if (ct === 'DIGITMATCH' || ct === 'DIGITDIFF') { q.contract_type = ct === 'DIGITMATCH' ? 'DIGITDIFF' : 'DIGITMATCH'; return q; } // v4.39.13: Matches <-> Differs, same digit
    if (!PAIR[ct]) return null; q.contract_type = PAIR[ct];
    if (ct === 'DIGITOVER' || ct === 'DIGITUNDER') q.barrier = String(ct === 'DIGITOVER' ? (+m.barrier) + 1 : (+m.barrier) - 1); // v4.39.13: Over d -> Under d+1, Under d -> Over d-1 (true opposite: same winning digits, other side)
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
  /* v4.39.13: Over/Under and Matches/Differs martingale depends on the contract (OU Auto table per side+digit, MD 1.1x Matches / 11x Differs).
   *  The bot sized the stake for the side it asked for; when Reverse changes the contract, size it again for the contract actually bought. */
  const OU_MART = { DIGITOVER: { 0: 12, 1: 5.3, 2: 3.5, 3: 2.6, 4: 2.1, 5: 1.7, 6: 1.4, 7: 1.3, 8: 1.2 }, DIGITUNDER: { 1: 1.2, 2: 1.3, 3: 1.4, 4: 1.7, 5: 2.1, 6: 2.6, 7: 3.5, 8: 5.3, 9: 12 } };
  function consecOf(b) { const h = $(b + 'Hist'); if (!h) return 0; let n = 0;
    for (const it of h.querySelectorAll('.rf-tx-item')) { const st = it.querySelector('.rf-tx-st'); if (!st || st.classList.contains('open')) continue; if (st.classList.contains('lost')) n++; else break; }
    return n; }
  function restake(bot, m, f) {
    if (bot !== 'ou' && bot !== 'md') return;
    const consec = consecOf(bot); if (!consec) return;
    const base = Math.max(0.35, +($(bot + 'Stake') || {}).value || (bot === 'ou' ? 0.35 : 0.35));
    let mult;
    if (bot === 'md') mult = f.contract_type === 'DIGITMATCH' ? 1.1 : 11;
    else { const mv = String(($('ouMart') || {}).value || '').trim(); mult = /^\d+(\.\d+)?$/.test(mv) ? parseFloat(mv) : ((OU_MART[f.contract_type] || {})[+f.barrier] || 2.1); }
    let stake = base * Math.pow(mult, consec);
    if (($(bot + 'Smart') || {}).checked) { const pl = parseFloat(String(($(bot + 'SessPL') || {}).textContent || '0').replace(/[^0-9.\-]/g, '')) || 0;
      const sl = Math.max(0.1, +($(bot + 'SL') || {}).value || 1); const rem = sl - Math.abs(Math.min(0, pl)); if (stake > rem) stake = Math.max(base, rem); }
    f.amount = Math.round(stake * 100) / 100;
  }
  /** Reverse for the page's original bots. (One market is decided before this, from the chosen market's own ticks: see analyse().) */
  function legacyRewrite(m, pre) {
    const ct = m.contract_type, bot = botOfCT(ct); if (!bot) return null;
    const cfg = legCfg(bot); if (!cfg.rev && !pre) return null;
    const sym = m.underlying_symbol || m.symbol, st = scanRow(sym); let f = Object.assign({}, m), changed = false;
    if (pre && pre.contract_type !== m.contract_type) { f.contract_type = pre.contract_type; changed = true; }
    let rev = false;
    if (cfg.rev) { const q = revFrame(f, st); if (q) { f = q; rev = true; changed = true; try { restake(bot, m, f); } catch (_) { } } }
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
  function fixEl(b, el) { const i = CUR[b]; if (!el || srvOn(b)) return; const t = el.textContent; if (el.dataset.atsbOut === t || !i) return;
    const plain = t.replace(/R$/, ''); if (!TRADE_TXT.test(plain.trim()) || !SIDE_RE[b].test(plain)) return;
    const lab = ctLabel(i.ct, i.b), n = plain.replace(SIDE_RE[b], m => (m === m.toLowerCase() ? lab.toLowerCase() : lab));
    el.textContent = n; if (i.rev) el.insertAdjacentHTML('beforeend', '<span class="atsb-r" title="Reversed">R</span>'); el.dataset.atsbOut = el.textContent; }
  function fixLive(b) { ['Note', 'LiveStatus', 'LiveDetail'].forEach(k => fixEl(b, $(b + k))); }
  let fixT = 0; const fixSoon = () => { clearTimeout(fixT); fixT = setTimeout(fixRows, 60); };

  setInterval(() => ['rf', 'eo', 'ou'].forEach(b => { const p = $(b + 'Panel'), st = $(b + 'Start'); if (oneMode(b) && ((p && p.classList.contains('open')) || (st && st.disabled))) { const x = LG.b[($(b + 'Market') || {}).value]; if (p && p.classList.contains('open') && x && x.seeded) { lgOne(b); return; } refresh(b); } }), 1000);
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
      seg.insertAdjacentHTML('afterend', '<div class="rf-switch-row atsb-row"><span>Reverse <small>' + (b === 'md' ? 'Matches ↔ Differs, same digit' : b === 'ou' ? 'Over d → Under d+1' : 'opposite side') + '</small></span><label class="rf-switch"><input type="checkbox" id="' + b + 'AtsbRev"' + (c.rev ? ' checked' : '') + '><span class="rf-slider"></span></label></div>');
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
      w.onclose = () => { pub.opening = null; Object.values(pub.pend).forEach(p => p.rej(new Error('Market data offline'))); pub.pend = {}; Object.keys(LG.b).forEach(k => { LG.b[k].sub = null; LG.b[k].seeded = false; }); setTimeout(() => { try { lgSync(); } catch (_) { } }, 3000); };
      w.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (_) { return; } if (m.msg_type === 'tick' && m.tick) { try { lgTick(m.tick); } catch (_) { } return; }
        const p = pub.pend[m.req_id]; if (!p) return; delete pub.pend[m.req_id]; m.error ? p.rej(new Error(m.error.message || 'Error')) : p.res(m); }; });
    return pub.opening;
  }
  async function psend(q) { await pubOpen(); return new Promise((res, rej) => { const id = pub.id++; pub.pend[id] = { res, rej }; pub.ws.send(JSON.stringify(Object.assign({}, q, { req_id: id }))); setTimeout(() => { if (pub.pend[id]) { delete pub.pend[id]; rej(new Error('Timeout')); } }, 15000); }); }

  /* v4.39.12: Live Signals of the original bots (Rise/Fall, Even/Odd, Over/Under, Matches/Differs) in real time.
   *  The One market public socket also carries one tick subscription per market the open bot's cards need (One market: the chosen market;
   *  All markets / Off: every scanned market). Each market keeps its last 1000 ticks (seeded once from history) and the cards are redrawn
   *  on every new tick. Same figures as before: One market = analyse()'s own counts; All markets = the page scanner's statsFromPrices. */
  const LG = { b: {}, busy: {}, paintT: 0 };
  const LEGB = ['rf', 'eo', 'ou', 'md'];
  const legOpen = b => { const p = $(b + 'Panel'); return !!p && p.classList.contains('open'); };
  const sampleN = () => { try { return typeof getSampleSize === 'function' ? getSampleSize() : 100; } catch (_) { return 100; } };
  function lgTick(t) { const sym = t.symbol; let x = LG.b[sym]; if (!x) { if (!LG.busy[sym]) return; x = LG.b[sym] = { prices: [], times: [], seeded: false }; } const ep = +t.epoch;
    if (!x.seeded) { x.prices.push(+t.quote); x.times.push(ep); return; }
    if (x.times.length && ep <= x.times[x.times.length - 1]) return;
    x.prices.push(+t.quote); x.times.push(ep); if (x.prices.length > 1100) { x.prices.splice(0, 100); x.times.splice(0, 100); }
    lgPaintSoon(); }
  function lgPaintSoon() { if (LG.paintT) return; LG.paintT = setTimeout(() => { LG.paintT = 0; LEGB.forEach(b => { try { lgPaint(b); } catch (_) { } }); }, 40); }
  async function lgSeed(sym) { if (LG.busy[sym]) return; LG.busy[sym] = 1;
    try { const h = await psend({ ticks_history: sym, count: 1000, end: 'latest', style: 'ticks', subscribe: 1 });
      const hp = ((h.history && h.history.prices) || []).map(Number), ht = ((h.history && h.history.times) || []).map(Number);
      const x = LG.b[sym] || (LG.b[sym] = { prices: [], times: [] }), lastT = ht.length ? ht[ht.length - 1] : 0, kp = [], kt = [];
      for (let i = 0; i < x.times.length; i++) if (x.times[i] > lastT) { kp.push(x.prices[i]); kt.push(x.times[i]); }
      x.prices = hp.concat(kp); x.times = ht.concat(kt); x.pip = h.pip_size != null ? +h.pip_size : 2; x.sub = h.subscription && h.subscription.id; x.seeded = true; lgPaintSoon();
    } catch (_) { } finally { LG.busy[sym] = 0; } }
  function lgSync() { if (document.hidden) return; const want = {};
    LEGB.forEach(b => { if (!legOpen(b)) return; if (b !== 'md' && oneMode(b)) { const m = ($(b + 'Market') || {}).value; if (m) want[m] = 1; } else SYMS().forEach(x => { want[x.value] = 1; }); });
    Object.keys(want).forEach(sym => { const x = LG.b[sym]; if (!x || !x.seeded) { if (!x) LG.b[sym] = { prices: [], times: [], seeded: false }; lgSeed(sym); } });
    Object.keys(LG.b).forEach(sym => { const x = LG.b[sym]; if (!want[sym] && x.sub) { try { pub.ws.send(JSON.stringify({ forget: x.sub })); } catch (_) { } x.sub = null; x.seeded = false; } }); }
  const digitExcluded = v => { try { return typeof isDigitExcluded === 'function' ? isDigitExcluded(v) : false; } catch (_) { return false; } };
  /** All-markets rows, same stats as the page scanner (statsFromPrices) on each market's last N ticks. */
  function lgRows() { const n = sampleN(), out = [];
    for (const m of SYMS()) { const x = LG.b[m.value]; if (!x || !x.seeded) return null; const prices = x.prices.slice(-n); if (prices.length < 2) continue;
      const digits = prices.map(q => +q.toFixed(x.pip).slice(-1)), k = digits.length;
      let even = 0; digits.forEach(d => { if (d % 2 === 0) even++; });
      let rise = 0, fall = 0, eq = 0; for (let i = 1; i < k; i++) { if (prices[i] > prices[i - 1]) rise++; else if (prices[i] < prices[i - 1]) fall++; else eq++; }
      const tot = rise + fall + eq || 1, freq = Array(10).fill(0); digits.forEach(d => freq[d]++); let mostD = 0, leastD = 0;
      for (let d = 1; d <= 9; d++) { if (freq[d] > freq[mostD]) mostD = d; if (freq[d] < freq[leastD]) leastD = d; }
      const od = dgv('ouOverDigit', 4), ud = dgv('ouUnderDigit', 5);
      out.push({ sym: m.value, name: m.name, digits, evenPct: even / k * 100, oddPct: (k - even) / k * 100, risePct: rise / tot * 100, fallPct: fall / tot * 100,
        overBot: digits.filter(d => d > od).length / k * 100, underBot: digits.filter(d => d < ud).length / k * 100, mostDigit: mostD, mostPct: freq[mostD] / k * 100, leastDigit: leastD, leastPct: freq[leastD] / k * 100 }); }
    return out; }
  const LG_CARDS = { md: ['mdMostMatchName', 'mdMostMatchPct', 'mdMostDifferName', 'mdMostDifferPct'] };
  function lgAll(b) { const rows = lgRows(); if (!rows || !rows.length) return; const best = (l, f) => l.length ? l.reduce((a, z) => f(z) > f(a) ? z : a) : null;
    const dig = rows.filter(r => !digitExcluded(r.sym)); let A, B;
    if (b === 'rf') { const r = best(rows, z => z.risePct), f = best(rows, z => z.fallPct); A = [r.name, r.risePct.toFixed(1) + '%']; B = [f.name, f.fallPct.toFixed(1) + '%']; }
    else if (b === 'eo') { const e = best(dig, z => z.evenPct), o = best(dig, z => z.oddPct); if (!e || !o) return; A = [e.name, e.evenPct.toFixed(1) + '%']; B = [o.name, o.oddPct.toFixed(1) + '%']; }
    else if (b === 'ou') { const e = best(dig, z => z.overBot), o = best(dig, z => z.underBot); if (!e || !o) return; A = [e.name, e.overBot.toFixed(1) + '%']; B = [o.name, o.underBot.toFixed(1) + '%']; }
    else { if (!dig.length) return; const c = LG_CARDS.md;
      const predOn = !!($('mdPredSwitch') || {}).checked;
      if (predOn) { const pd = dgv('mdDigit', 5), pc = z => z.digits.filter(d => d === pd).length / z.digits.length * 100; const m = dig.reduce((a, z) => pc(z) > pc(a) ? z : a), l = dig.reduce((a, z) => pc(z) < pc(a) ? z : a);
        A = [m.name, 'D' + pd + ' · ' + pc(m).toFixed(1) + '%']; B = [l.name, 'D' + pd + ' · ' + pc(l).toFixed(1) + '%']; }
      else { const m = best(dig, z => z.mostPct), l = dig.reduce((a, z) => z.leastPct < a.leastPct ? z : a); A = [m.name, 'D' + m.mostDigit + ' · ' + m.mostPct.toFixed(1) + '%']; B = [l.name, 'D' + l.leastDigit + ' · ' + l.leastPct.toFixed(1) + '%']; }
      setT(c[0], A[0]); setT(c[1], A[1]); setT(c[2], B[0]); setT(c[3], B[1]); return; }
    const c = CARD[b]; setT(c[0], A[0]); setT(c[1], A[1]); setT(c[2], B[0]); setT(c[3], B[1]); }
  /** One market: the chosen market's own last N ticks, counted exactly as analyse() does. */
  function lgOne(b) { const sym = ($(b + 'Market') || {}).value, x = LG.b[sym]; if (!x || !x.seeded) return; const n = nTicks(b), prices = x.prices.slice(-n), k = prices.length;
    const digits = prices.map(p => +p.toFixed(x.pip).slice(-1)); let xx = 0, yy = 0;
    if (k < (b === 'rf' ? 2 : 1)) { OA[b] = { b, sym, key: keyOf(b), nodata: true }; setCards(b); return; }
    if (b === 'eo') { const ev = digits.filter(d => d % 2 === 0).length; xx = ev / (k || 1) * 100; yy = (k - ev) / (k || 1) * 100; }
    else if (b === 'ou') { const od = dgv('ouOverDigit', 4), ud = dgv('ouUnderDigit', 5); xx = digits.filter(d => d > od).length / (k || 1) * 100; yy = digits.filter(d => d < ud).length / (k || 1) * 100; }
    else { let rise = 0, fall = 0; for (let i = 1; i < prices.length; i++) { if (prices[i] > prices[i - 1]) rise++; else if (prices[i] < prices[i - 1]) fall++; } const t = Math.max(1, prices.length - 1); xx = rise / t * 100; yy = fall / t * 100; }
    const prev = OA[b]; OA[b] = Object.assign({}, prev && prev.key === keyOf(b) ? prev : {}, { b, sym, key: keyOf(b), n: k, at: Date.now(), name: nameOf(sym), pip: x.pip, nodata: false, x: xx, y: yy });
    setCards(b); }
  function lgPaint(b) { if (!legOpen(b) || document.hidden) return; if (b !== 'md' && oneMode(b)) lgOne(b); else lgAll(b); }
  setInterval(() => { try { lgSync(); } catch (_) { } }, 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { try { lgSync(); lgPaintSoon(); } catch (_) { } } });
  // the page redraws its cards from its own slower scan; put the live figures back straight away
  function lgGuard() { LEGB.forEach(b => { const c = CARD[b] || LG_CARDS[b]; const nm = $(c[0]), snip = nm && nm.closest('.rf-sig-snip'); if (!snip || snip.dataset.lgG) return; snip.dataset.lgG = '1';
    new MutationObserver(() => { if (b !== 'md' && oneMode(b)) return; try { lgPaint(b); } catch (_) { } }).observe(snip, { childList: true, characterData: true, subtree: true }); }); }
  setTimeout(lgGuard, 1500);
  function css() { if ($('atsbCss')) return; const st = document.createElement('style'); st.id = 'atsbCss';
    st.textContent = '.atsb-rvb{position:absolute;top:12px;right:57px;font-size:9px;font-weight:800;line-height:13px;padding:3px 6px;border-radius:20px;border:1px solid currentColor;color:var(--muted);pointer-events:none}' +
      '.atsb-r{display:inline-block;margin-left:5px;font-size:10px;font-weight:800;line-height:14px;padding:0 4px;border-radius:4px;border:1px solid currentColor;color:var(--muted);vertical-align:middle}' +
      '.atsb-row small{font-size:10px;font-weight:600;color:var(--muted);margin-left:4px}' +
      '.rf-seg button[data-sigmode="one"].active{background:rgba(56,189,248,.12) !important;color:#38bdf8 !important}' +
      '.atsb-srv{margin:6px 0 10px}.atsb-srv small{display:inline}' +
      '.atsb-sheet-wrap{position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.45);display:flex;align-items:flex-end;justify-content:center}' +
      '.atsb-sheet{width:100%;max-width:460px;background:var(--bg2,#151a21);color:var(--text,#e6e6e6);border:1px solid #d4a017;border-bottom:0;border-radius:14px 14px 0 0;padding:16px 16px 20px}' +
      '.atsb-sh-t{font-weight:800;font-size:15px;color:#d4a017;margin-bottom:8px}.atsb-sh-l{font-size:12px;color:var(--muted,#999);margin:3px 0}' +
      '.atsb-sh-b{display:flex;gap:8px;margin-top:14px}.atsb-sh-b button{flex:1;padding:9px;border-radius:9px;font-weight:700;font-size:13px;border:1px solid var(--line,#333);background:transparent;color:inherit}' +
      '.atsb-sh-b .atsb-sh-go{background:#d4a017;border-color:#d4a017;color:#1a1300}';
    document.head.appendChild(st); }
  /* ---------------- 3) Run on server (v4.39.9) ---------------- */
  const SRV_IDS = ['rf', 'eo', 'ou', 'md', 'hl', 'tn', 'ei', 'sg', 'as', 'ru'];
  const srvLinked = () => { try { return localStorage.getItem('ats.server.linked') === '1' && !!localStorage.getItem('ats.server.key'); } catch (_) { return false; } };
  const srvOn = b => srvLinked() && !!lget('srv', {})[b];
  const srvSet = (b, on) => { const o = lget('srv', {}); o[b] = !!on; lset('srv', o); };
  const SRV = { data: null, timer: 0, busy: false, err: '' };
  async function srv(method, p, body) {
    const u = (localStorage.getItem('ats.server.url') || 'https://ats.2-29-170-227.sslip.io').replace(/\/+$/, ''), k = localStorage.getItem('ats.server.key') || '';
    if (!k) throw new Error('Sign in to the ATS app first');
    const r = await fetch(u + p, { method, headers: { Authorization: 'Bearer ' + k, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' });
    let j = null; try { j = await r.json(); } catch (_) { }
    if (!r.ok || !j || j.ok === false) throw new Error((j && j.error) || ('Server error ' + r.status)); return j;
  }
  const v = id => { const e = $(id); return e ? e.value : undefined; };
  /** The settings the bot itself would use (same inputs its getSettings reads), sent raw: the server applies the same limits. */
  function srvSettings(b) {
    if (!LEG[b]) return root.ADB && root.ADB.settingsOf ? root.ADB.settingsOf(b) : null;
    const a = document.querySelector('#' + b + 'SigSeg button.active');
    const sig = a ? (a.dataset.sigmode === 'one' ? 'one' : a.dataset.sig === 'with' ? 'all' : 'off') : 'off';
    const o = { stake: v(b + 'Stake'), tp: v(b + 'TP'), sl: v(b + 'SL'), mart: v(b + 'Mart'), steps: v(b + 'Steps'), smart: !!($(b + 'Smart') || {}).checked, dur: v(b + 'Dur'), unit: v(b + 'DurUnit'),
      market: v(b + 'Market'), side: segVal(b + 'SideSeg', 'side') || (b === 'md' ? 'match' : 'both'), sig, rev: !!($(b + 'AtsbRev') || {}).checked,
      ticks: sig === 'one' ? nTicks(b) : (typeof getSampleSize === 'function' ? getSampleSize() : nTicks(b)) };
    if (b === 'ou') { o.overDigit = v('ouOverDigit'); o.underDigit = v('ouUnderDigit'); }
    if (b === 'md') { o.digit = v('mdDigit'); o.src = segVal('mdDigitSource', 'src') || 'market'; o.pred = !!($('mdPredSwitch') || {}).checked; }
    return o;
  }
  const ADB_SIDE = (b, k) => { try { const s = root.ADBCore.BOTS[b].sides.find(z => z[0] === k); return s ? s[1] : k; } catch (_) { return k; } };
  const sideTxt = (b, t) => (LEG[b] ? String(t.side || '').toUpperCase() + (t.digit != null && (b === 'ou' || b === 'md') ? ' ' + t.digit : '') : ADB_SIDE(b, t.side).toUpperCase());
  const RTAG = '<span class="atsb-r" title="Reversed">R</span>';
  /** After the app is reopened: show the running server bot's settings in its panel (once). */
  const FILLED = {};
  function srvFill(b, s) {
    if (FILLED[b] || !s) return; FILLED[b] = 1; const set = (id, val) => { const e = $(id); if (e && val != null && val !== '') { e.value = val; } };
    const click = (seg, attr, val) => { const x = document.querySelector('#' + seg + ' button[data-' + attr + '="' + val + '"]' + (attr === 'sig' ? ':not([data-sigmode])' : '')); if (x && !x.classList.contains('active')) x.click(); };
    set(b + 'Stake', s.stake); set(b + 'TP', s.tp); set(b + 'SL', s.sl); set(b + 'Steps', s.steps); set(b + 'Dur', s.dur); set(b + 'DurUnit', s.unit); set(b + 'Market', s.market);
    if (LEG[b]) { if (b !== 'md') set(b + 'Mart', s.martRaw != null && s.martRaw !== '' ? s.martRaw : s.mart); set(b + 'Ticks', s.ticks); if (b === 'ou') { set('ouOverDigit', s.overDigit); set('ouUnderDigit', s.underDigit); } if (b === 'md') set('mdDigit', s.digit);
      click(b + 'SideSeg', 'side', s.side); if (s.sig === 'one') { const x = document.querySelector('#' + b + 'SigSeg button[data-sigmode="one"]'); if (x && !x.classList.contains('active')) x.click(); } else click(b + 'SigSeg', 'sig', s.sig === 'all' ? 'with' : 'without');
      const rv = $(b + 'AtsbRev'); if (rv && rv.checked !== !!s.rev) { rv.checked = !!s.rev; rv.dispatchEvent(new Event('change')); } }
    else { set(b + 'Mart', s.mart > 0 ? s.mart : 'auto'); set(b + 'Ticks', s.ticks); click(b + 'SideSeg', 'v', s.side); click(b + 'SigSeg', 'v', s.sigMode === 'off' ? 'without' : s.sigMode === 'one' ? 'one' : 'with');
      const rv = $(b + 'Rev'); if (rv && rv.checked !== !!s.reverse) { rv.checked = !!s.reverse; rv.dispatchEvent(new Event('change')); } }
  }

  /* v4.39.12: Target Profit / Stoploss popup for bots running on the server. The server only reports its state, so the poll checks each
   *  server bot: when it is stopped by TP or SL and that end was not shown yet, show the same popup as the in-app bot (session P/L, wins · losses).
   *  The last end shown is remembered, so it shows once, also when the bot ended while the app was closed. */
  const SEEN = (() => { try { return JSON.parse(localStorage.getItem(LS + 'srvEnd') || '{}'); } catch (_) { return {}; } })();
  const seenSave = () => { try { localStorage.setItem(LS + 'srvEnd', JSON.stringify(SEEN)); } catch (_) { } };
  let popQ = [], popBusy = false;
  function srvPopup(type, title, amount, sub) {
    const p = $('rfPopup'), box = $('rfPopupBox'); if (!p || !box) return; const ok = type === 'profit';
    p.classList.remove('closing'); box.className = 'rf-popup-box ' + (ok ? 'profit' : 'loss'); box.style.animation = 'none'; void box.offsetWidth; box.style.animation = '';
    if ($('rfPopupTitle')) $('rfPopupTitle').textContent = title; if ($('rfPopupSub')) $('rfPopupSub').textContent = sub || '';
    if ($('rfPopupAmount')) { $('rfPopupAmount').textContent = amount; $('rfPopupAmount').className = 'rf-popup-amount ' + (ok ? 'green' : 'red'); }
    if ($('rfPopupAnim')) $('rfPopupAnim').textContent = ok ? '✓' : '✕';
    const wrap = $('rfPopupParticles'); if (wrap) { wrap.innerHTML = ''; const n = ok ? 18 : 10; for (let i = 0; i < n; i++) { const z = document.createElement('span'), an = (Math.PI * 2 * i) / n + Math.random() * 0.4, di = 40 + Math.random() * 70;
      z.style.left = '50%'; z.style.top = '42%'; z.style.setProperty('--tx', Math.cos(an) * di + 'px'); z.style.setProperty('--ty', Math.sin(an) * di + 'px'); z.style.animationDelay = (Math.random() * 0.15) + 's'; wrap.appendChild(z); } }
    p.style.display = 'flex'; p.classList.add('show'); }
  function popNext() { if (popBusy || !popQ.length) return; const q = popQ.shift(); popBusy = true; srvPopup(q[0], q[1], q[2], q[3]);
    const p = $('rfPopup'); let done = false; const fin = () => { if (done) return; done = true; clearInterval(iv); setTimeout(() => { popBusy = false; popNext(); }, 400); };
    const iv = setInterval(() => { if (!p || !p.classList.contains('show')) fin(); }, 250); }
  function srvEndPopup(b, x) {
    const st = x.st || {}, h0 = (x.hist || [])[0] || {}, txt = String(x.note || '') + ' | ' + String(x.msg || '');
    const is = w => [x.note, x.msg].some(t => String(t || '').trim() === w); const why = is('Target profit reached') ? 'tp' : is('Stoploss hit') ? 'sl' : null;
    const stopped = !x.running && !x.open;
    const key = [why, h0.id || '', h0.t || '', (+st.sessionPL || 0).toFixed(2), st.wins | 0, st.losses | 0].join('|');
    const prev = SEEN[b];
    if (!stopped || !why) { if (x.running && prev !== 'run') { SEEN[b] = 'run'; seenSave(); } return; }
    if (prev === key) return; // already shown
    if (prev === undefined) { SEEN[b] = key; seenSave(); return; } // first time this device sees this bot: an old end is not news
    SEEN[b] = key; seenSave();
    const pl = +st.sessionPL || 0, wl = (st.wins | 0) + ' wins · ' + (st.losses | 0) + ' losses';
    if (why === 'tp') popQ.push(['profit', 'Target Profit Reached', LEG[b] ? '+$' + pl.toFixed(2) : money2(pl), wl]);
    else popQ.push(['sl', 'Stoploss Hit', LEG[b] ? '-$' + Math.abs(pl).toFixed(2) : money2(pl), wl]);
    popNext(); }
  const money2 = x => (x >= 0 ? '+' : '-') + '$' + Math.abs(x).toFixed(2);
  function srvRender(b) {
    if (!srvOn(b)) return; const d = SRV.data, x = d && d.bots && d.bots[b]; const tag = $(b + 'SrvTag');
    if (!x) { if (tag) tag.textContent = SRV.err ? SRV.err : 'connecting…'; return; }
    try { srvEndPopup(b, x); } catch (_) { }
    if (x.running || x.open) srvFill(b, x.settings); else FILLED[b] = 1;
    const st = x.st || {}, pl = +st.sessionPL || 0, plEl = $(b + 'SessPL');
    if (plEl) { plEl.textContent = (pl >= 0 ? '+' : '-') + '$' + Math.abs(pl).toFixed(2); plEl.style.color = pl > 0 ? 'var(--green)' : pl < 0 ? 'var(--red)' : ''; }
    if ($(b + 'SessWins')) $(b + 'SessWins').textContent = st.wins | 0; if ($(b + 'SessLosses')) $(b + 'SessLosses').textContent = st.losses | 0;
    const lv = x.live || { s: x.running ? 'Running' : 'Idle', d: x.running ? '' : 'Waiting for signal' }, ls = $(b + 'LiveStatus'), ld = $(b + 'LiveDetail');
    if (ls) { ls.textContent = lv.s; ls.className = 'rf-live-status' + (/open$/.test(lv.s) ? ' open' : lv.s === 'Closed' ? ' closed' : lv.s === 'Attempting' ? ' attempt' : ''); if (lv.r && /open$/.test(lv.s)) ls.insertAdjacentHTML('beforeend', RTAG); }
    if (ld) { ld.textContent = lv.d || ''; if (lv.r && !/open$/.test(lv.s)) ld.insertAdjacentHTML('beforeend', RTAG); }
    const ne = $(b + 'Note'); if (ne) ne.textContent = x.note || x.msg || '';
    const rows = (x.open ? [Object.assign({}, x.open, { status: 'Open' })] : []).concat(x.hist || []), hb = $(b + 'Hist');
    if (hb) { const sig = rows.map(t => t.id + t.status).join(',') + '|' + rows.length; if (hb.dataset.srvSig !== sig) { hb.dataset.srvSig = sig;
      hb.innerHTML = rows.length ? rows.map(t => { const open = t.status === 'Open', p = t.pl == null ? null : +t.pl, s = sideTxt(b, t);
        const cls = /^(RISE|EVEN|OVER|MATCH|HIGHER|TOUCH|ENDS IN|STAYS IN|ASIAN UP|RESET CALL)/.test(s) ? 'rise' : 'fall';
        return '<div class="rf-tx-item"><div><div class="rf-tx-main"><span class="rf-tx-type ' + cls + '">' + esc(s) + '</span>' + (t.reversed ? RTAG : '') + '<span class="rf-tx-ref">' + esc(String(t.id).slice(-8)) + '</span></div>' +
          '<div class="rf-tx-meta">' + esc(t.sym || '') + (t.barrier && !LEG[b] ? ' · ' + esc(t.barrier2 ? '±' + String(t.barrier).slice(1) : t.barrier) : '') + ' · $' + Number(t.stake || 0).toFixed(2) + '</div></div>' +
          '<div class="rf-tx-right"><div class="rf-tx-pl ' + (p == null ? '' : p >= 0 ? 'pos' : 'neg') + '">' + (p == null ? '—' : (p >= 0 ? '+' : '') + p.toFixed(2)) + '</div><div class="rf-tx-st ' + (open ? 'open' : p >= 0 ? 'won' : 'lost') + '">' + esc(t.status) + '</div></div></div>'; }).join('')
        : '<div class="rf-tx-empty">No trades yet</div>'; } }
    const go = $(b + 'Start'), sp = $(b + 'Stop'); if (go) go.disabled = !!(x.running || x.open); if (sp) sp.disabled = !(x.running || x.open);
    const am = $(b + 'AccountMode'); if (am) am.textContent = 'SERVER · ' + String(x.running || x.open ? x.mode : d.mode).toUpperCase();
    if (tag) tag.textContent = x.running ? 'running on the server' + (x.mode === 'real' ? ' · REAL' : ' · demo') : x.open ? 'finishing the open trade' : 'on · keeps running when the app is closed';
  }
  async function srvPoll(force) {
    clearTimeout(SRV.timer); const any = SRV_IDS.some(b => srvOn(b) && $(b + 'Panel'));
    if (any && (force || !document.hidden) && !SRV.busy) { SRV.busy = true;
      try { SRV.data = await srv('GET', '/api/anbots'); SRV.err = ''; } catch (e) { SRV.err = String(e.message || e); } SRV.busy = false;
      SRV_IDS.forEach(srvRender); }
    SRV.timer = setTimeout(srvPoll, any ? 2500 : 6000);
  }
  function goldConfirm(title, lines) {
    return new Promise(res => { const w = document.createElement('div'); w.className = 'atsb-sheet-wrap';
      w.innerHTML = '<div class="atsb-sheet"><div class="atsb-sh-t">' + esc(title) + '</div>' + lines.map(l => '<div class="atsb-sh-l">' + esc(l) + '</div>').join('') +
        '<div class="atsb-sh-b"><button type="button" class="atsb-sh-no">Cancel</button><button type="button" class="atsb-sh-go">Start on Real</button></div></div>';
      const done = ok => { w.remove(); res(ok); }; w.addEventListener('click', e => { if (e.target === w || e.target.classList.contains('atsb-sh-no')) done(false); else if (e.target.classList.contains('atsb-sh-go')) done(true); });
      document.body.appendChild(w); });
  }
  const NAME = { rf: 'Rise / Fall', eo: 'Even / Odd', ou: 'Over / Under', md: 'Matches / Differs', hl: 'Higher / Lower', tn: 'Touch / No Touch', ei: 'Ends In / Out', sg: 'Stays In / Goes Out', as: 'Asian', ru: 'Reset Call / Put' };
  async function srvAct(b, act) {
    const ne = $(b + 'Note'), say = t => { if (ne) ne.textContent = t; };
    try {
      if (act === 'start') { const s = srvSettings(b); if (!s) return say('Settings not ready yet');
        const cur = await srv('GET', '/api/anbots'); SRV.data = cur; let real = cur.mode === 'real';
        if (real) { const ok = await goldConfirm('Start ' + NAME[b] + ' on REAL money?', ['Runs on the server with your real account until it hits TP / SL or you stop it.', 'Stake $' + Number(s.stake || 0.35).toFixed(2) + ' · TP $' + (+s.tp || 0) + ' · SL $' + (+s.sl || 0)]); if (!ok) return say('Not started'); }
        say('Starting on the server…'); SRV.data = await srv('POST', '/api/anbots/start', { id: b, settings: s, confirm_real: real }); }
      else if (act === 'stop') { say('Stopping on the server…'); SRV.data = await srv('POST', '/api/anbots/stop', { id: b }); }
      else { SRV.data = await srv('POST', '/api/anbots/reset', { id: b }); const hb = $(b + 'Hist'); if (hb) delete hb.dataset.srvSig; }
      srvRender(b);
    } catch (e) { say('Server: ' + (e.message || e)); }
  }
  function initServer() {
    SRV_IDS.forEach(b => { const panel = $(b + 'Panel'); if (!panel || panel.dataset.atsbSrv) return; panel.dataset.atsbSrv = '1';
      const anchor = $(b + 'AccountMode'); if (!anchor) return;
      anchor.insertAdjacentHTML('afterend', '<div class="rf-switch-row atsb-row atsb-srv"><span>Run on server <small id="' + b + 'SrvTag">' + (srvOn(b) ? 'connecting…' : 'off · runs in this app') + '</small></span><label class="rf-switch"><input type="checkbox" id="' + b + 'Srv"' + (srvOn(b) ? ' checked' : '') + '><span class="rf-slider"></span></label></div>');
      if (!srvLinked()) { const cb = $(b + 'Srv'), tg = $(b + 'SrvTag'); cb.checked = false; cb.disabled = true; if (tg) tg.textContent = 'Requires server — unavailable in Browser Mode'; return; }
      const am0 = anchor.textContent;
      $(b + 'Srv').addEventListener('change', e => { const on = e.target.checked, x = SRV.data && SRV.data.bots && SRV.data.bots[b], go = $(b + 'Start');
        if (on && go && go.disabled && !srvOn(b)) { e.target.checked = false; const ne = $(b + 'Note'); if (ne) ne.textContent = 'Stop the bot in this app first'; return; }
        if (!on && x && (x.running || x.open)) { e.target.checked = true; const ne = $(b + 'Note'); if (ne) ne.textContent = 'Stop the server bot first (it keeps running)'; return; }
        srvSet(b, on); const tag = $(b + 'SrvTag');
        if (on) { if (tag) tag.textContent = 'connecting…'; srvPoll(true); }
        else { if (tag) tag.textContent = 'off · runs in this app'; if (go) go.disabled = false; if ($(b + 'Stop')) $(b + 'Stop').disabled = true; anchor.textContent = am0; const hb = $(b + 'Hist'); if (hb) delete hb.dataset.srvSig; } });
      panel.addEventListener('click', e => { if (!srvOn(b)) return; const t = e.target.closest('button'); if (!t) return;
        const act = t.id === b + 'Start' ? 'start' : t.id === b + 'Stop' ? 'stop' : t.id === b + 'Reset' ? 'reset' : null; if (!act) return;
        e.preventDefault(); e.stopImmediatePropagation(); srvAct(b, act); }, true);
    });
    srvPoll(true);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) srvPoll(true); });
  }
  function boot() { css(); try { initLegacy(); } catch (e) { console.warn('atsbots', e); }
    let n = 0; const t = setInterval(() => { n++; if (SRV_IDS.every(b => $(b + 'Panel')) || n > 40) { clearInterval(t); try { initServer(); } catch (e) { console.warn('atsbots server', e); } } }, 250); }
  root.ATSBots = { revFrame, legacyRewrite, ctLabel, analyse, badge, TRK, CUR, srvSettings, srvPoll, SRV };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})(typeof window !== 'undefined' ? window : globalThis);
