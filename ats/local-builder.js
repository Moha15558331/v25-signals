/* Deriv Analyzer · Bot Builder (v4.38.1): the same Binary Bot style editor as the ATS Builder (builder.js), opened from the
 * Analyzer ☰ menu and run here in the browser. Saved bots (the 13 starter bots + your own) live in this browser's storage;
 * a run uses the account connected in the Analyzer wallet (Demo or Real) over Deriv's trade socket, with the same
 * interpreter as the ATS server (bl-engine.js) and the same limits: max stake, daily stop, daily target, losses in a row. */
(() => {
  'use strict';
  if (window.__anBuilder) return; window.__anBuilder = 1;
  const $ = id => document.getElementById(id);
  const menu = $('appMenu'), anchor = $('viewAi') || $('viewBots'); if (!menu || !anchor) return;
  const VER = '4.38.1', APP_ID = '35kQ1bJVZDGr9HMZh5IRz', API = 'https://api.derivws.com', PUB_WS = 'wss://api.derivws.com/trading/v1/options/ws/public';
  const NS = 'an.builder', K_BOTS = NS + '.bots', K_G = NS + '.guards', K_H = NS + '.hist', K_LIB = NS + '.lib', K_LOG = NS + '.log';
  const LIB_VER = 1, MAX_OWN = 40;
  const LIB = [['SMA Cross 9/21 Martingale', 'sma_cross_9_21_martingale'], ['EMA Cross 9/21 Martingale', 'ema_cross_9_21_martingale'], ['Bollinger Bands 9/21 Martingale', 'bollinger_bands_9_21_martingale'], ['MACD 12/26/9 Martingale', 'macd_martingale'], ['RSI 14 (80/20) Martingale', 'rsi_14_80_20_martingale'],
    ['Digits Over/Under Martingale', 'digits_over_under_martingale'], ['Digits Even/Odd Martingale', 'digits_even_odd_martingale'], ['Digits O/U Streak Martingale', 'digits_over_under_streak_martingale'], ['Digits E/O Streak Martingale', 'digits_even_odd_streak_martingale'], ['Higher/Lower Auto Barrier Martingale', 'higher_lower_auto_barrier_martingale'],
    ['Differs · Double Digit (M12)', 'differs_double_digit_m12'], ['Differs · Least Digit 100t (M12)', 'differs_least_100t_m12'], ['Differs · Lowest % 25t (M12)', 'differs_lowest_25t_m12']];
  const NO_TOKEN = 'Connect your Deriv account in the Analyzer first';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const r2 = x => Math.round((+x || 0) * 100 + (x >= 0 ? 1e-9 : -1e-9)) / 100;
  const now = () => Math.floor(Date.now() / 1000);
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const money = (x, sign) => x == null || isNaN(x) ? '—' : (sign && x > 0 ? '+' : x < 0 ? '−' : '') + '$' + Math.abs(+x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const dayKey = t => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bahrain', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t * 1000));
  const httpErr = m => new Error(m);
  const E = () => window.BLEngine;

  /* ---------- account (the Analyzer wallet: Demo / Real) ---------- */
  const token = () => { try { return localStorage.getItem('deriv_access_token') || ''; } catch (e) { return ''; } };
  const pillMode = () => { const p = $('walletPill'); return !p ? 'none' : p.classList.contains('real') ? 'real' : p.classList.contains('demo') ? 'demo' : 'none'; };
  const acct = m => (window._derivAccounts || {})[m] || null;
  const currency = m => (acct(m) && acct(m).currency) || 'USD';
  let balAt = 0; const refreshBal = () => { if (Date.now() - balAt < 10000) return; balAt = Date.now(); try { if (typeof window.refreshDerivBalance === 'function') window.refreshDerivBalance(); } catch (e) { } };
  async function rest(path, opts) {
    const tok = token(); if (!tok) throw httpErr(NO_TOKEN);
    const r = await fetch(API + path, Object.assign({}, opts, { headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json', 'Deriv-App-ID': (window.derivAppId ? window.derivAppId() : APP_ID) } }));
    const d = await r.json().catch(() => ({})); if (!r.ok) throw httpErr(d.message || (d.error && d.error.message) || 'Account error'); return d;
  }

  /* ---------- trade socket (same OTP flow as the Analyzer Trade page) ---------- */
  const T = { ws: null, mode: null, id: 1, pend: {}, subs: {}, opening: null };
  async function tradeOpen(mode) {
    if (T.ws && T.ws.readyState === 1 && T.mode === mode) return;
    if (T.opening && T.opening.mode === mode) return T.opening.p;
    const p = (async () => {
      const list = (await rest('/trading/v1/options/accounts')).data || [];
      const a = list.find(x => x.account_type === mode); if (!a) throw httpErr(mode === 'real' ? 'No real account on this token' : 'No demo account on this token');
      const otp = await rest('/trading/v1/options/accounts/' + encodeURIComponent(a.account_id || a.loginid) + '/otp', { method: 'POST', body: '{}' });
      const url = otp.url || otp.ws_url || (otp.data && otp.data.url); if (!url) throw httpErr('No trade socket');
      const path = new URL(url).pathname; if (mode === 'demo' ? !/\/options\/ws\/demo$/.test(path) : /\/demo$/.test(path)) throw httpErr('Account mismatch');
      tradeClose();
      await new Promise((res, rej) => { const w = new WebSocket(url); const to = setTimeout(() => { try { w.close(); } catch (e) { } rej(httpErr('Trade socket timeout')); }, 12000);
        w.onopen = () => { clearTimeout(to); T.ws = w; T.mode = mode; res(); };
        w.onerror = () => { clearTimeout(to); rej(httpErr('Trade socket offline')); };
        w.onclose = () => { if (T.ws === w) T.ws = null; const pd = T.pend; T.pend = {}; Object.values(pd).forEach(x => x.rej(httpErr('Trade socket closed'))); };
        w.onmessage = onTradeMsg; });
    })();
    T.opening = { mode, p }; try { await p; } finally { T.opening = null; }
  }
  function tradeClose() { const w = T.ws; T.ws = null; T.mode = null; if (w) { w.onclose = null; try { w.close(); } catch (e) { } } const pd = T.pend; T.pend = {}; Object.values(pd).forEach(x => x.rej(httpErr('Trade socket closed'))); }
  function tsend(q, ms) {
    return new Promise((res, rej) => { if (!T.ws || T.ws.readyState !== 1) return rej(httpErr('Trade socket closed')); const id = T.id++; T.pend[id] = { res, rej };
      try { T.ws.send(JSON.stringify(Object.assign({}, q, { req_id: id }))); } catch (e) { delete T.pend[id]; return rej(e); }
      setTimeout(() => { if (T.pend[id]) { delete T.pend[id]; rej(httpErr('Deriv did not answer in time')); } }, ms || 15000); });
  }
  function onTradeMsg(e) {
    let m; try { m = JSON.parse(e.data); } catch (_) { return; }
    const c = m.proposal_open_contract; if (c && c.contract_id != null) { const h = T.subs[String(c.contract_id)]; if (h) h(c, m.subscription); }
    const p = T.pend[m.req_id]; if (!p) return; delete T.pend[m.req_id];
    if (m.error) p.rej(httpErr(m.error.message || 'Deriv error')); else p.res(m);
  }

  /* ---------- market feed (public ticks, like the server's) ---------- */
  const F = { ws: null, sym: null, ticks: [], times: [], pip: 2, waiters: [], candles: {}, id: 1, pend: {}, gen: 0 };
  const wake = () => { const w = F.waiters; F.waiters = []; for (const f of w) f(); };
  function feedStop() { F.gen++; const w = F.ws; F.ws = null; F.sym = null; F.candles = {}; if (w) { w.onclose = null; try { w.close(); } catch (e) { } } const pd = F.pend; F.pend = {}; Object.values(pd).forEach(x => x.rej(httpErr('Market feed closed'))); wake(); }
  function fsend(q, ms) { return new Promise((res, rej) => { if (!F.ws || F.ws.readyState !== 1) return rej(httpErr('Market feed closed')); const id = F.id++; F.pend[id] = { res, rej };
    F.ws.send(JSON.stringify(Object.assign({}, q, { req_id: id }))); setTimeout(() => { if (F.pend[id]) { delete F.pend[id]; rej(httpErr('Market feed did not answer')); } }, ms || 15000); }); }
  async function feed(sym) {
    if (F.ws && F.sym === sym && F.ws.readyState === 1) return; feedStop(); const my = F.gen;
    const w = new WebSocket(PUB_WS); F.sym = sym;
    w.onmessage = e => { if (my !== F.gen) return; let m; try { m = JSON.parse(e.data); } catch (_) { return; }
      const p = m.req_id != null && F.pend[m.req_id]; if (p) { delete F.pend[m.req_id]; m.error ? p.rej(httpErr(m.error.message || 'Feed error')) : p.res(m); if (!m.tick) return; }
      const t = m.tick; if (!t) return; const ep = +t.epoch, q = +t.quote; if (F.times.length && ep <= F.times[F.times.length - 1]) return;
      F.ticks.push(q); F.times.push(ep); if (t.pip_size != null) F.pip = +t.pip_size; if (F.ticks.length > 1000) { F.ticks.shift(); F.times.shift(); }
      for (const iv of Object.keys(F.candles)) { const L = F.candles[iv].list, k = L[L.length - 1]; if (!k) continue; const st = ep - ep % +iv;
        if (st > k.epoch) { L.push({ epoch: st, open: q, high: q, low: q, close: q }); if (L.length > 1000) L.shift(); } else { k.close = q; if (q > k.high) k.high = q; if (q < k.low) k.low = q; } }
      wake(); };
    w.onclose = () => { if (my !== F.gen) return; F.ws = null; wake(); if (S.bot.running) setTimeout(() => { if (my === F.gen && S.bot.running) feed(sym).catch(() => { }); }, 2000); };
    await new Promise((res, rej) => { const to = setTimeout(() => rej(httpErr('Market feed did not connect')), 15000);
      w.onopen = () => { clearTimeout(to); res(); }; w.onerror = () => { clearTimeout(to); rej(httpErr('Market feed offline')); }; });
    if (my !== F.gen) { w.onclose = null; try { w.close(); } catch (e) { } throw httpErr('Stopped'); }
    F.ws = w;
    const h = await fsend({ ticks_history: sym, style: 'ticks', end: 'latest', count: 1000 }); const hh = h.history || {};
    F.ticks = (hh.prices || []).map(Number); F.times = (hh.times || []).map(Number); if (h.pip_size != null) F.pip = +h.pip_size;
    await fsend({ ticks: sym, subscribe: 1 });
  }
  const GRANS = [60, 120, 180, 300, 600, 900, 1800, 3600, 7200, 14400, 28800, 86400];
  async function candles(iv) { iv = GRANS.includes(+iv) ? +iv : 60; const c = F.candles[iv]; if (c && now() - c.at < 600) return c.list; if (!F.ws) return [];
    const d = await fsend({ ticks_history: F.sym, style: 'candles', granularity: iv, count: 1000, end: 'latest' });
    const list = (d.candles || []).map(k => ({ epoch: +k.epoch, open: +k.open, high: +k.high, low: +k.low, close: +k.close })); F.candles[iv] = { at: now(), list }; return list; }
  const nextTick = ms => new Promise(r => { const to = setTimeout(r, ms || 6000); F.waiters.push(() => { clearTimeout(to); r(); }); });

  /* ---------- saved bots (this browser) ---------- */
  let BOTS = lsGet(K_BOTS, []); if (!Array.isArray(BOTS)) BOTS = [];
  let HIST = lsGet(K_H, []); if (!Array.isArray(HIST)) HIST = [];
  const saveBots = () => { if (!lsSet(K_BOTS, BOTS)) throw httpErr('Browser storage is full · delete a bot first'); };
  const saveHist = () => { if (HIST.length > 400) HIST = HIST.slice(-400); lsSet(K_H, HIST); };
  let GUARDS = null; const guards = () => GUARDS || (GUARDS = E().coerceGuards(lsGet(K_G, null)));
  const SUMC = new Map();
  function summary(x) { const k = x.id + '|' + x.updated + '|' + x.xml.length; let c = SUMC.get(k);
    if (!c) { const r = E().compile(x.xml); c = { ok: r.ok, unknown: r.unknown, errors: r.errors.slice(0, 6), info: r.info }; SUMC.set(k, c); }
    return Object.assign({ id: x.id, name: x.name, updated: x.updated, starter: !!x.lib }, c); }
  let seeding = null;
  function seed() { if (seeding) return seeding; return (seeding = (async () => {
    if (lsGet(K_LIB, 0) >= LIB_VER && BOTS.some(b => b.lib)) return;
    const have = new Set(BOTS.filter(b => b.lib).map(b => b.lib)), add = [];
    for (const [name, file] of LIB) { if (have.has(file)) continue;
      const r = await fetch(new URL('bots/' + file + '.xml', location.href).href + '?v=' + VER, { cache: 'no-store' }); if (!r.ok) throw httpErr('Could not load the starter bot ' + name);
      add.push({ id: 'lib-' + file, lib: file, name, xml: await r.text(), updated: now() }); }
    const order = f => LIB.findIndex(x => x[1] === f);
    BOTS = BOTS.filter(b => b.lib).concat(add).sort((a, b) => order(a.lib) - order(b.lib)).concat(BOTS.filter(b => !b.lib));
    saveBots(); lsSet(K_LIB, LIB_VER);
  })().finally(() => { seeding = null; })); }

  /* ---------- run state + limits (same rules as the ATS server) ---------- */
  const S = { bot: { running: false, status: 'idle', msg: '', mode: null, haltReason: null, startedAt: null }, run: null, open: null, live: null, log: lsGet(K_LOG, []), prog: null, rt: null, buys: [], qc: {}, loop: null };
  if (!Array.isArray(S.log)) S.log = [];
  function log(m, k) { S.log.push({ t: now(), k: k || 'info', m: String(m).slice(0, 240) }); if (S.log.length > 60) S.log.splice(0, S.log.length - 60); lsSet(K_LOG, S.log); render(); }
  function today(mode) { const day = dayKey(now()); let pnl = 0, trades = 0, wins = 0;
    for (const h of HIST) if (h.status === 'settled' && (h.mode || 'demo') === mode && dayKey(h.settled_t || h.t) === day) { pnl += +h.profit || 0; trades++; if (+h.profit > 0) wins++; }
    return { pnl: r2(pnl), trades, wins, losses: trades - wins }; }
  async function bsleep(ms) { const end = Date.now() + ms; while (S.bot.running && Date.now() < end) await sleep(Math.min(400, end - Date.now())); return S.bot.running; }
  function guardCheck() { const g = guards(), r = S.run, td = today(S.bot.mode || 'demo');
    if (td.pnl <= -g.day_sl + 1e-9) return `Daily stop reached (${money(td.pnl, true)} today)`;
    if (td.pnl >= g.day_tp - 1e-9) return `Daily target reached (${money(td.pnl, true)} today)`;
    if (r && r.consec >= g.max_consec) return `${r.consec} losses in a row (max ${g.max_consec})`; return null; }
  function halt(reason) { const b = S.bot; b.running = false; b.status = 'halted'; b.haltReason = reason; b.msg = (S.open ? 'Stopping · ' : 'Stopped: ') + reason; log('Stopped: ' + reason, 'bad'); }
  const ctype = type => S.prog && S.prog.info.tradetype === 'higherlower' ? (type === 'CALL' ? 'HIGHER' : type === 'PUT' ? 'LOWER' : type) : type;
  function req(type, o, stake) { const P = S.prog, q = { proposal: 1, amount: r2(stake), basis: 'stake', currency: currency(S.bot.mode), underlying_symbol: P.info.symbol, contract_type: ctype(type), duration: Math.max(1, Math.round(+o.duration || 1)), duration_unit: o.unit || 't' };
    if (/^DIGIT(OVER|UNDER|MATCH|DIFF)$/.test(type)) { if (o.prediction == null || !isFinite(o.prediction)) throw new (E().Halt)('This trade type needs a prediction digit (0–9)'); q.barrier = String(Math.max(0, Math.min(9, Math.round(o.prediction)))); }
    if (P.info.tradetype === 'higherlower') { if (o.barrier == null) throw new (E().Halt)('Higher/Lower needs a barrier'); q.barrier = String(o.barrier); }
    return q; }
  async function quote(type, o) { if (!o) return null; const k = type + '|' + JSON.stringify(o); const c = S.qc[k]; if (c && Date.now() - c.at < 3000) return c.v;
    await tradeOpen(S.bot.mode); const d = await tsend(req(type, o, +o.amount || 0.35)); const v = { ask: +d.proposal.ask_price, payout: +d.proposal.payout }; S.qc = { [k]: { at: Date.now(), v } }; return v; }
  const host = () => ({ ticks: () => F.ticks, pip: () => F.pip, candles, balance: () => +((acct(S.bot.mode) || {}).balance) || 0, quote,
    notify: (level, m) => log(m, level === 'error' ? 'bad' : level === 'warn' ? 'warn' : level === 'success' ? 'ok' : 'info'), log: m => log(m), sleep: bsleep });
  const sideName = (type, bar) => { const n = { CALL: 'Rise', PUT: 'Fall', HIGHER: 'Higher', LOWER: 'Lower', DIGITEVEN: 'Even', DIGITODD: 'Odd', DIGITOVER: 'Over', DIGITUNDER: 'Under', DIGITMATCH: 'Matches', DIGITDIFF: 'Differs' }[type] || type; return bar != null ? n + ' ' + bar : n; };
  async function buy(type, o, setM) {
    const b = S.bot, g = guards(), r = S.run, mode = b.mode || 'demo', H = E().Halt;
    const stake = r2(+o.amount);
    if (!(stake >= 0.35)) throw new H(`Stake $${isFinite(stake) ? stake.toFixed(2) : '?'} is below the $0.35 minimum`);
    if (stake > g.max_stake + 1e-9) throw new H(`Stake $${stake.toFixed(2)} is above your max stake $${(+g.max_stake).toFixed(2)}`);
    const td = today(mode); if (td.pnl - stake < -g.day_sl - 1e-9) throw new H(`A $${stake.toFixed(2)} loss would pass your daily stop −$${(+g.day_sl).toFixed(2)}`);
    const t = now(); S.buys = S.buys.filter(x => t - x < 3600);
    if (S.buys.length >= g.per_hour) { setM(`Buy limit (${g.per_hour}/hour) reached · waiting`); await bsleep(5000); return null; }
    const lb = S.buys[S.buys.length - 1] || 0; if (t - lb < g.min_gap_s) { await bsleep((g.min_gap_s - (t - lb)) * 1000); return null; }
    const pm = pillMode(); if (pm !== mode) throw new H(pm === 'none' ? NO_TOKEN : `The wallet is now ${pm === 'real' ? 'Real' : 'Demo'}; this run is ${mode === 'real' ? 'Real' : 'Demo'}`);
    const q = req(type, o, stake); S.buys.push(t);
    let bt;
    try { await tradeOpen(mode); const pr = (await tsend(q)).proposal; bt = (await tsend({ buy: pr.id, price: +pr.ask_price })).buy; if (!bt || bt.contract_id == null) throw httpErr('No contract id'); }
    catch (e) { const m = (e && e.message) || String(e); log('Deriv refused the buy: ' + m, 'warn'); r.buyErrs = (r.buyErrs || 0) + 1;
      if (S.prog.info.restart_on_error && r.buyErrs <= 5) { setM('Buy refused · retrying: ' + m); await bsleep(3000); return null; } throw new H('Deriv refused the buy: ' + m); }
    r.buyErrs = 0;
    const rec = { t: now(), bot_id: 'builder', why: 'Builder: ' + r.name, mode, status: 'open', contract_id: bt.contract_id, contract_type: q.contract_type, symbol: q.underlying_symbol, duration: q.duration + q.duration_unit,
      stake, buy_price: +bt.buy_price || stake, payout: +bt.payout || null };
    if (q.barrier != null) rec.barrier = q.barrier;
    HIST.push(rec); saveHist(); r.lastStake = stake; S.open = rec; S.live = null;
    log(`Bought ${sideName(q.contract_type, q.barrier)} $${stake.toFixed(2)} · ${q.duration}${q.duration_unit} · #${rec.contract_id}`); return rec;
  }
  function fill(rec, c) {
    const pick = (...k) => { for (const x of k) if (c[x] != null && c[x] !== '') return c[x]; return null; };
    const es = pick('entry_spot_display_value', 'entry_tick_display_value', 'entry_spot', 'entry_tick'), xs = pick('exit_spot_display_value', 'exit_tick_display_value', 'exit_spot', 'exit_tick', 'sell_spot_display_value', 'sell_spot');
    if (es != null) rec.entry_spot = es; if (xs != null) rec.exit_spot = xs;
    const et = pick('entry_tick_time', 'date_start'), xt = pick('exit_tick_time', 'sell_time'); if (et != null) rec.entry_time = +et; if (xt != null) rec.exit_time = +xt;
    if (c.buy_price != null) rec.buy_price = +c.buy_price; if (c.payout != null) rec.payout = +c.payout;
    if (c.profit != null) rec.live = +c.profit;
  }
  const isDone = c => { const st = String(c.status || '').toLowerCase(); return !!(c.is_sold || st === 'won' || st === 'lost' || st === 'sold'); };
  function settle(rec) { return new Promise(res => {
    const id = String(rec.contract_id); let done = false, subId = null; const t0 = Date.now();
    const finish = c => { if (done) return; done = true; clearInterval(poll); delete T.subs[id]; if (subId) tsend({ forget: subId }).catch(() => { });
      fill(rec, c); rec.profit = r2(+c.profit || 0); rec.status = 'settled'; rec.settled_t = now(); delete rec.live; saveHist(); S.live = null; refreshBal(); res(null); };
    const on = (c, sub) => { if (done) return; if (sub && sub.id) subId = sub.id; fill(rec, c); S.live = { contract_id: rec.contract_id, profit: +c.profit }; if (isDone(c)) finish(c); else render(); };
    T.subs[id] = on;
    const sub = () => tsend({ proposal_open_contract: 1, contract_id: rec.contract_id, subscribe: 1 }).then(m => { if (m.proposal_open_contract) on(m.proposal_open_contract, m.subscription); }).catch(() => { });
    sub();
    const poll = setInterval(async () => { if (done) return;
      if (Date.now() - t0 > 6 * 60000) { done = true; clearInterval(poll); delete T.subs[id]; res('Could not settle #' + id + ' · check it on Deriv'); return; }
      try { if (!T.ws) { await tradeOpen(rec.mode); sub(); return; } const m = await tsend({ proposal_open_contract: 1, contract_id: rec.contract_id }); const c = m.proposal_open_contract; if (c && isDone(c)) finish(c); } catch (e) { } }, 5000);
  }); }
  function settled(rec) { const r = S.run; if (!r) return null; const w = +rec.profit > 0; r.runs++; r.pnl = r2(r.pnl + (+rec.profit || 0)); if (w) { r.wins++; r.consec = 0; } else { r.losses++; r.consec++; }
    r.last = { result: w ? 'win' : 'loss', profit: rec.profit, stake: rec.stake, type: rec.contract_type, t: now() }; log(`${w ? 'Won' : 'Lost'} ${money(rec.profit, true)} on ${rec.contract_type} · run ${r.runs}`, w ? 'ok' : 'bad');
    return r.consec >= guards().max_consec ? `${r.consec} losses in a row (max ${guards().max_consec})` : null; }
  async function loop() {
    const b = S.bot, P = S.prog, rt = S.rt, setM = m => { b.msg = m; render(); };
    try {
      setM('Connecting to ' + P.info.symbol + '…'); await feed(P.info.symbol);
      if (!S.run.inited) { await rt.event(P.td.stm.INITIALIZATION); S.run.inited = true; }
      cycle: while (b.running) {
        rt.opts = null; await rt.event(P.td.stm.SUBMARKET); if (!rt.opts) throw new (E().Halt)('The trade options block did not run');
        setM(`Watching ${P.info.symbol} · stake $${(+rt.opts.amount || 0).toFixed(2)}`);
        while (b.running) {
          await nextTick(); if (!b.running) break cycle;
          const gd = guardCheck(); if (gd) { halt(gd); break cycle; }
          for (const ta of P.ta) await rt.event(ta.stm.TICKANALYSIS_STACK, {});
          const sig = {}; await rt.event(P.bp.stm.BEFOREPURCHASE_STACK, sig); if (!sig.purchase) continue;
          const rec = await buy(sig.purchase, rt.opts, setM); if (!rec) { if (b.running) setM(`Watching ${P.info.symbol} · stake $${(+rt.opts.amount || 0).toFixed(2)}`); continue; }
          setM(`Contract #${rec.contract_id} open · ${sideName(rec.contract_type, rec.barrier)} $${rec.stake.toFixed(2)}`);
          let done = false, bad = null; const fin = settle(rec).then(x => { bad = x; }).finally(() => { done = true; });
          let sold = false;
          while (!done) { await sleep(1000);
            if (P.dp && !sold && !done && S.live) { rt.live = { profit: S.live.profit, sellable: true }; const s = { during: true }; await rt.event(P.dp.stm.DURING_PURCHASE_STACK, s);
              if (s.sell && !done) { sold = true; try { await tsend({ sell: rec.contract_id, price: 0 }); log('Sold at market'); } catch (e) { log('Sell failed: ' + e.message, 'warn'); } } } }
          await fin; S.open = null; rt.live = null;
          const h2 = bad || (rec.status === 'settled' ? settled(rec) : null); rt.runs = S.run.runs; rt.profit = S.run.pnl;
          rt.ctr = { id: rec.contract_id, buy_price: rec.buy_price, payout: rec.payout, profit: rec.profit, contract_type: rec.contract_type, entry_spot: rec.entry_spot, exit_spot: rec.exit_spot, entry_time: rec.entry_time || rec.t, exit_time: rec.exit_time || rec.settled_t, barrier: rec.barrier, result: +rec.profit > 0 ? 'win' : 'loss' };
          render();
          if (h2) { halt(h2); break cycle; }
          if (!b.running) break cycle;
          const g2 = guardCheck(); if (g2) { halt(g2); break cycle; }
          const s2 = { after: true }; if (P.ap) await rt.event(P.ap.stm.AFTERPURCHASE_STACK, s2);
          if (!s2.again) { b.running = false; b.status = 'stopped'; b.msg = 'Finished · the bot did not ask to trade again'; log(b.msg); break cycle; }
          continue cycle;
        }
      }
    } catch (e) { if (e && e.halt) { if (b.running) halt(e.message); } else if (b.running) halt('Error: ' + ((e && e.message) || e)); }
    finally { b.running = false; if (b.status === 'running') b.status = 'stopped'; if (b.status === 'stopped' && /^Stopping/.test(b.msg || '')) b.msg = 'Stopped'; else if (b.status === 'halted' && /^Stopping · /.test(b.msg || '')) b.msg = b.msg.replace(/^Stopping · /, 'Stopped: '); if (!S.open) { feedStop(); tradeClose(); } render(); }
  }
  async function reconcile(mode) { const open = HIST.filter(h => h.status === 'open' && (h.mode || 'demo') === mode && (!S.open || String(S.open.contract_id) !== String(h.contract_id))); if (!open.length) return;
    for (const h of open) { try { const m = await tsend({ proposal_open_contract: 1, contract_id: h.contract_id }); const c = m.proposal_open_contract; if (c && isDone(c)) { fill(h, c); h.profit = r2(+c.profit || 0); h.status = 'settled'; h.settled_t = now(); delete h.live; } } catch (e) { } }
    saveHist(); }
  async function start(body) {
    const b = S.bot; if (b.running) throw httpErr('A bot is already running · stop it first'); if (S.open || S.loop) throw httpErr('Wait for the last contract to settle');
    const bot = BOTS.find(x => x.id === String(body.id || '')); if (!bot) throw httpErr('Save the bot first');
    const c = E().compile(bot.xml); if (!c.ok) throw httpErr(c.errors.join(' · '));
    if (!token()) { askConnect(); throw httpErr(NO_TOKEN); }
    const mode = body.mode === 'real' ? 'real' : 'demo', pm = pillMode();
    if (pm === 'none') { askConnect(); throw httpErr(NO_TOKEN); }
    if (mode !== pm) throw httpErr(mode === 'real' ? 'Switch the Analyzer wallet to Real first, then start in Real' : 'The Analyzer wallet is on Real · switch it to Demo, or pick Real on purpose');
    const g = guards(), td = today(mode);
    if (td.pnl <= -g.day_sl + 1e-9) throw httpErr(`Daily stop already reached today (${money(td.pnl, true)})`);
    if (td.pnl >= g.day_tp - 1e-9) throw httpErr(`Daily target already reached today (${money(td.pnl, true)})`);
    try { await tradeOpen(mode); } catch (e) { throw httpErr((mode === 'real' ? 'Real' : 'Demo') + ' check failed: ' + e.message); }
    reconcile(mode).catch(() => { });
    S.prog = c.prog; S.rt = new (E().Runtime)(c.prog, host()); S.buys = []; S.qc = {};
    S.run = { bid: bot.id, name: bot.name, mode, started: now(), runs: 0, wins: 0, losses: 0, pnl: 0, consec: 0, lastStake: null, last: null, inited: false };
    S.log = []; Object.assign(b, { running: true, status: 'running', haltReason: null, startedAt: now(), msg: 'Starting…', mode });
    log(`Started ${bot.name} · ${mode === 'real' ? 'REAL' : 'Demo'} · ${c.info.symbol} · ${c.info.tradetype}`);
    S.loop = loop().finally(() => { S.loop = null; render(); }); return { ok: true };
  }
  function stop(why) { const b = S.bot; if (!b.running && !S.open) return { ok: true, already: true };
    b.running = false; b.status = 'stopped'; b.msg = S.open ? `Stopping · waiting for #${S.open.contract_id} to settle` : 'Stopped' + (why ? ': ' + why : ''); log(b.msg); wake(); return { ok: true }; }
  function viewState() { const b = S.bot, r = S.run, mode = b.mode || (pillMode() === 'real' ? 'real' : 'demo'), o = S.open;
    return { running: b.running, on: !!(b.running || o), status: b.status, msg: b.msg, halt_reason: b.haltReason, mode, started_at: b.startedAt,
      run: r ? { bid: r.bid, name: r.name, runs: r.runs, wins: r.wins, losses: r.losses, pnl: r2(r.pnl), consec: r.consec, last_stake: r.lastStake, last: r.last, mode: r.mode } : null,
      stake: S.rt && S.rt.opts ? +S.rt.opts.amount : null, today: today(mode), guards: guards(),
      open: o ? { contract_id: o.contract_id, contract_type: o.contract_type, barrier: o.barrier, stake: o.stake, profit: S.live && String(S.live.contract_id) === String(o.contract_id) ? S.live.profit : null } : null,
      log: S.log.slice(-40) }; }

  /* ---------- the editor's server API, answered here ---------- */
  async function api(method, path, body) {
    await ready(); body = body || {}; const u = new URL(path, 'https://local.builder'), route = method + ' ' + u.pathname, q = u.searchParams;
    if (route === 'GET /api/builder') { await seed(); return { ok: true, bots: BOTS.map(summary), guards: guards(), guard_defaults: E().GUARD_DEF, view: viewState() }; }
    if (route === 'GET /api/builder/bot') { const x = BOTS.find(z => z.id === String(q.get('id') || '')); if (!x) throw httpErr('Bot not found'); return { ok: true, bot: { id: x.id, name: x.name, xml: x.xml, updated: x.updated }, check: summary(x) }; }
    if (route === 'POST /api/builder/save') {
      const name = String(body.name || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 40), xml = String(body.xml || '');
      if (!name) throw httpErr('Give the bot a name'); if (!/<xml[\s>]/.test(xml)) throw httpErr('That is not a bot XML'); if (xml.length > 600000) throw httpErr('Bot XML is too big (max 600 KB)');
      let x = body.id ? BOTS.find(z => z.id === String(body.id)) : null;
      if (x && S.bot.running && S.run && S.run.bid === x.id) throw httpErr('Stop this bot before saving changes to it');
      const prev = x ? Object.assign({}, x) : null;
      if (!x) { if (BOTS.filter(b => !b.lib).length >= MAX_OWN) throw httpErr(`You can keep up to ${MAX_OWN} own bots · delete one first`); x = { id: 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name, xml, updated: now() }; BOTS.push(x); }
      else Object.assign(x, { name, xml, updated: now() });
      try { saveBots(); } catch (e) { if (prev) Object.assign(x, prev); else BOTS = BOTS.filter(z => z !== x); throw e; }
      return { ok: true, bot: summary(x), bots: BOTS.map(summary) };
    }
    if (route === 'POST /api/builder/delete') { const id = String(body.id || ''), x = BOTS.find(z => z.id === id); if (!x) throw httpErr('Bot not found');
      if (x.lib) throw httpErr('Starter bots stay in the list · edit and Save, or export a copy');
      if (S.bot.running && S.run && S.run.bid === id) throw httpErr('Stop this bot before deleting it');
      BOTS = BOTS.filter(z => z.id !== id); saveBots(); return { ok: true, bots: BOTS.map(summary) }; }
    if (route === 'POST /api/builder/guards') { if (S.bot.running) throw httpErr('Stop the bot before changing limits'); const g = E().coerceGuards(body), errs = E().validateGuards(g); if (errs.length) throw httpErr(errs.join(' · '));
      GUARDS = g; lsSet(K_G, g); return { ok: true, guards: g }; }
    if (route === 'GET /api/history') { const n = Math.max(1, Math.min(+q.get('limit') || 400, 400)); return { ok: true, rows: HIST.slice(-n).reverse().map(h => h.status === 'open' && h.live != null ? Object.assign({}, h) : h) }; }
    if (route === 'POST /api/builder/start') return start(body);
    if (route === 'POST /api/builder/stop') return stop();
    throw httpErr('Not available in the browser Builder');
  }

  /* ---------- host for builder.js: toasts, sheets, money, state ---------- */
  function toast(o) { if (typeof o === 'string') o = { level: 'info', title: o }; let box = $('lbToasts'); if (!box) { box = document.createElement('div'); box.id = 'lbToasts'; box.className = 'lb-toasts'; document.body.appendChild(box); }
    const lv = o.level === 'bad' || o.level === 'error' ? 'bad' : o.level === 'warn' ? 'warn' : o.level === 'ok' ? 'ok' : 'info';
    box.innerHTML = ''; const el = document.createElement('div'); el.className = 'lb-toast ' + lv; el.setAttribute('role', 'status');
    el.innerHTML = `<i>${lv === 'ok' ? '✓' : lv === 'bad' ? '×' : lv === 'warn' ? '!' : 'i'}</i><span><b>${esc(o.title)}</b>${o.text ? `<small>${esc(o.text)}</small>` : ''}</span>`;
    el.onclick = () => el.remove(); box.appendChild(el); setTimeout(() => el.remove(), o.ms || (lv === 'bad' ? 6500 : 4200)); }
  function ask({ title, text, ok = 'Continue', danger, real, html }) { return new Promise(res => {
    const w = document.createElement('div'); w.className = 'lb-sw sheet-wrap';
    w.innerHTML = `<div class="sheet-bg"></div><div class="lb-sheet" role="dialog" aria-modal="true"><h2${real ? ' class="real-h"' : ''}>${esc(title)}</h2>${text ? `<p>${esc(text)}</p>` : ''}${html || ''}<div class="btns"><button type="button" class="btn ${real ? 'real' : danger ? 'danger' : 'primary'} block" data-v="1">${esc(ok)}</button><button type="button" class="btn ghost block" data-v="0">Cancel</button></div></div>`;
    document.body.appendChild(w); const done = v => { w.remove(); res(v); };
    w.querySelector('.sheet-bg').onclick = () => done(false); w.querySelectorAll('button[data-v]').forEach(b => b.onclick = () => done(b.dataset.v === '1')); }); }
  let askedConnect = 0;
  function askConnect() { if (Date.now() - askedConnect < 1500) return; askedConnect = Date.now();
    ask({ title: 'Connect your Deriv account', text: 'Bots here run in this browser on the account connected in the Analyzer wallet. Paste your Deriv token there first, then come back and press Run.', ok: 'Open wallet' }).then(ok => {
      if (!ok) return; try { window.showView('viewHome'); } catch (e) { } setTimeout(() => { const p = $('walletPill'); if (p) p.click(); }, 250); }); }
  const R = { api, async act(m, p, b) { const d = await api(m, p, b); render(); return d; }, busy: false,
    get st() { const m = S.bot.running || S.open ? S.bot.mode : (pillMode() === 'real' ? 'real' : 'demo'), a = acct(m);
      return { builder: viewState(), me: null, account: { prefix: m === 'real' ? 'Real' : 'Demo', balance: a && a.balance != null ? +a.balance : null, currency: currency(m) } }; } };
  window.__BLHOST = { ns: NS, A: { toast, ask, money }, R, mode: () => { const m = pillMode(); return m === 'none' ? 'demo' : m; },
    limitsNote: 'This browser enforces these while the Analyzer is open. A bot cannot change them.' };

  /* ---------- menu + view ---------- */
  const item = document.createElement('button'); item.type = 'button'; item.className = 'app-menu-item ats-item'; item.id = 'menuBuilder';
  item.innerHTML = '<span>Bot Builder</span><small>Browser</small>';
  const atsItem = $('menuAts'); if (atsItem) atsItem.insertAdjacentElement('beforebegin', item); else { const after = menu.querySelector('.app-menu-item[data-view="bots"]'); (after || menu.firstChild).insertAdjacentElement('afterend', item); }
  const view = document.createElement('div'); view.className = 'view lb-view'; view.id = 'viewBuilder'; view.hidden = true;
  view.innerHTML = `<div class="page-head lb-head"><button type="button" class="menu-btn" id="menuBtnBuilder" aria-label="Open menu">☰</button><h1 class="page-title">Bot Builder</h1></div><section id="v-builder" hidden></section>`;
  anchor.parentNode.insertBefore(view, anchor.nextSibling);
  $('menuBtnBuilder').addEventListener('click', () => { if (typeof openMenu === 'function') openMenu(); else { menu.classList.add('open'); const bd = $('menuBackdrop'); if (bd) bd.classList.add('open'); } });
  const st = document.createElement('style'); st.id = 'lbCss';
  const SC = ':is(#viewBuilder,.bl-ov,.bl-dlg,.bl-tst,.lb-sw,.lb-toasts)', WH = ':where(#viewBuilder,.bl-ov,.bl-dlg,.bl-tst,.lb-sw,.lb-toasts)';
  st.textContent = `
${SC}{--font:-apple-system,BlinkMacSystemFont,"SF Pro Text","Inter","Segoe UI",Roboto,Helvetica,Arial,sans-serif;--mono:"SF Mono",ui-monospace,Menlo,Consolas,monospace;--tab-h:0px;--sab:env(safe-area-inset-bottom,0px);--sat:env(safe-area-inset-top,0px);--r:12px}
html[data-theme=dark] ${SC}{color-scheme:dark;--bg:#0a0e17;--bg2:#0c111b;--s1:#121826;--s2:#0c111b;--s3:#1a2435;--line:#1e2a3d;--line2:#2a3a50;--tx:#e8edf5;--tx2:#a9b6c8;--tx3:#7a8ba3;--acc:#2ee59d;--acc-bg:#0f2a22;--acc-line:#1a4a3a;--acc-tx:#0a0e17;--up:#2ee59d;--up-bg:rgba(46,229,157,.12);--dn:#ff5c6c;--dn-bg:rgba(255,92,108,.12);--warn:#f0b64e;--warn-bg:rgba(240,182,78,.12);--gold:#fbbf24;--gold2:#d99a12;--gold-bg:rgba(251,191,36,.13);--shadow:0 8px 28px rgba(0,0,0,.35)}
html[data-theme=light] ${SC}{color-scheme:light;--bg:#eef1f6;--bg2:#f4f6fa;--s1:#ffffff;--s2:#f4f6fa;--s3:#e8edf5;--line:#d5dbe7;--line2:#c5cedd;--tx:#121826;--tx2:#475569;--tx3:#64748b;--acc:#0f9f6e;--acc-bg:#e8f8f1;--acc-line:#9ad9c0;--acc-tx:#fff;--up:#0f9f6e;--up-bg:rgba(15,159,110,.09);--dn:#e11d48;--dn-bg:rgba(225,29,72,.08);--warn:#b9790e;--warn-bg:rgba(185,121,14,.1);--gold:#d97706;--gold2:#b45309;--gold-bg:rgba(217,119,6,.1);--shadow:0 8px 28px rgba(15,23,42,.08)}
${WH}{font:14px/1.45 var(--font);color:var(--tx);-webkit-font-smoothing:antialiased}
${WH} button{font:inherit;color:inherit;cursor:pointer}${WH} button:disabled{cursor:default;opacity:.45}
${WH} svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round;flex:none}
${SC} [hidden]{display:none!important}
${WH} .muted{color:var(--tx2)}${WH} .small{font-size:12.5px}${WH} .up{color:var(--up)}${WH} .dn{color:var(--dn)}
${WH} .chip{display:inline-flex;align-items:center;gap:6px;height:22px;padding:0 9px;border-radius:999px;border:1px solid var(--line2);font-size:11.5px;font-weight:700;color:var(--tx2);white-space:nowrap;flex:none}
${WH} .chip.live{color:var(--up);border-color:transparent;background:var(--up-bg)}${WH} .chip.live:before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor;animation:lbPulse 2s infinite}
${WH} .chip.warn{color:var(--warn);border-color:transparent;background:var(--warn-bg)}${WH} .chip.bad{color:var(--dn);border-color:transparent;background:var(--dn-bg)}
${WH} .tag{display:inline-block;margin-left:6px;padding:0 6px;border-radius:5px;border:1px solid var(--line2);font-size:10px;font-weight:600;color:var(--tx2);vertical-align:1px}${WH} .tag.real{color:var(--gold);border-color:var(--gold)}
${WH} .btn{display:inline-flex;align-items:center;justify-content:center;gap:7px;height:36px;padding:0 16px;border-radius:11px;border:1px solid var(--line2);background:var(--s2);font-weight:700;font-size:13.5px;white-space:nowrap;color:var(--tx)}
${WH} .btn.sm{height:32px;padding:0 12px;border-radius:10px;font-size:12.5px}${WH} .btn.block{width:100%}${WH} .btn.ghost{background:transparent}
${WH} .btn.primary{background:var(--acc-bg);border-color:var(--acc-line);color:var(--acc)}${WH} .btn.real{background:var(--gold-bg);border-color:var(--gold);color:var(--gold)}${WH} .btn.danger{background:var(--dn-bg);border-color:transparent;color:var(--dn)}
${WH} .field{width:100%;height:46px;border-radius:12px;border:1px solid var(--line2);background:var(--s2);color:var(--tx);padding:0 14px;font:16px var(--font);margin:12px 0}${WH} .field:focus{outline:0;border-color:var(--acc)}
@keyframes lbPulse{50%{box-shadow:0 0 0 5px transparent}}@keyframes lbUp{from{transform:translateY(30px);opacity:0}}@keyframes lbIn{from{opacity:0;transform:translateY(-8px)}}
#viewBuilder{padding-bottom:0}
#viewBuilder .lb-head{margin-bottom:8px;gap:8px;min-height:36px}#viewBuilder .page-title{font-size:19px;color:var(--tx);white-space:nowrap}
body.bl-ovon .app-menu:not(.open){box-shadow:none}
.lb-badge{height:20px;padding:0 8px;border-radius:999px;display:inline-flex;align-items:center;font-size:10.5px;font-weight:700;letter-spacing:.04em;color:var(--acc);background:var(--acc-bg);border:1px solid var(--acc-line)}
#viewBuilder #v-builder .bl-ws{height:calc(100dvh - 216px - var(--sat, 0px) - var(--sab, 0px))}
#viewBuilder .bl-st{display:flex;align-items:center}#viewBuilder .bl-st .lb-badge{margin-left:auto;flex:none}
@media (min-width:960px){#viewBuilder #v-builder .bl-ws{height:calc(100dvh - 236px)}}
.lb-sw{position:fixed;inset:0;z-index:95;display:flex;align-items:flex-end;justify-content:center}
.lb-sw .sheet-bg{position:absolute;inset:0;background:rgba(0,0,0,.45)}
.lb-sheet{position:relative;width:100%;max-width:460px;max-height:88vh;overflow:auto;background:var(--s1);border:1px solid var(--line2);border-bottom:0;border-radius:20px 20px 0 0;padding:22px 20px calc(20px + var(--sab));animation:lbUp .25s ease;box-sizing:border-box}
.lb-sheet h2{font-size:19px;margin:0 0 6px;font-weight:600;color:var(--tx)}.lb-sheet h2.real-h{color:var(--gold)}.lb-sheet p{color:var(--tx2);margin:0 0 6px}
.lb-sheet .btns{display:flex;flex-direction:column;gap:8px;margin-top:18px}
@media (min-width:640px){.lb-sw{align-items:flex-start}.lb-sheet{border-radius:20px;border-bottom:1px solid var(--line2);margin-top:12vh}}
.lb-toasts{position:fixed;left:0;right:0;top:calc(var(--sat) + 64px);z-index:96;display:flex;flex-direction:column;align-items:center;pointer-events:none;padding:0 12px}
.lb-toast{pointer-events:auto;display:flex;align-items:center;gap:10px;width:100%;max-width:420px;padding:10px 12px;border-radius:14px;background:var(--s1);border:1px solid var(--line2);box-shadow:var(--shadow);animation:lbIn .25s ease;box-sizing:border-box}
.lb-toast i{flex:none;width:26px;height:26px;border-radius:8px;display:grid;place-items:center;font-style:normal;font-weight:800;background:var(--s3);color:var(--tx2)}
.lb-toast.ok i{background:var(--up-bg);color:var(--up)}.lb-toast.bad i{background:var(--dn-bg);color:var(--dn)}.lb-toast.warn i{background:var(--warn-bg);color:var(--warn)}
.lb-toast span{display:flex;flex-direction:column;min-width:0}.lb-toast b{font-size:13.5px;font-weight:700}.lb-toast small{font-size:12px;color:var(--tx2)}`;
  document.head.appendChild(st);
  const syncTheme = () => { const t = document.body.classList.contains('theme-light') ? 'light' : 'dark'; if (document.documentElement.dataset.theme !== t) document.documentElement.dataset.theme = t; };
  syncTheme(); new MutationObserver(syncTheme).observe(document.body, { attributes: true, attributeFilter: ['class'] });

  /* ---------- load the editor on first open ---------- */
  let readyP = null;
  const script = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.async = false; s.onload = res; s.onerror = () => rej(httpErr('Could not load ' + src)); document.body.appendChild(s); });
  function ready() { return readyP || (readyP = (async () => { if (!window.BLEngine) await script('./bl-engine.js?v=' + VER); if (!window.ATSBuilder) await script('./builder.js?v=' + VER); })().catch(e => { readyP = null; throw e; })); }
  let visible = false, rq = 0;
  function render() { if (!visible || rq) return; rq = requestAnimationFrame(() => { rq = 0; try { if (visible && window.ATSBuilder) window.ATSBuilder.render(); } catch (e) { } }); }
  setInterval(() => { if (visible && (S.bot.running || S.open)) render(); }, 1000);
  const prevShow = window.showView;
  async function showBuilder() {
    try { if (window.DerivShell) window.DerivShell.closeATS(); } catch (e) { }
    if (typeof prevShow === 'function') prevShow('viewBuilder');
    view.hidden = false; view.classList.add('active'); $('v-builder').hidden = false; visible = true;
    menu.querySelectorAll('.app-menu-item').forEach(b => b.classList.toggle('active', b === item));
    try { history.replaceState(null, '', location.pathname + '#builder'); } catch (e) { }
    try { await ready(); await seed(); await window.ATSBuilder.show(true); badge(); render(); }
    catch (e) { toast({ level: 'bad', title: e.message }); }
    if (!token()) toast({ level: 'warn', title: NO_TOKEN, text: 'Paste your Deriv token in the Analyzer wallet to run bots. Editing works without it.' });
  }
  function badge() { const row = document.querySelector('#v-builder .bl-st'); if (row && !row.querySelector('.lb-badge')) { const b = document.createElement('span'); b.className = 'lb-badge'; b.title = 'Runs in this browser on your Analyzer account'; b.textContent = 'Browser'; row.appendChild(b); } }
  function hideBuilder() { if (view.hidden && !visible) return; view.hidden = true; view.classList.remove('active'); $('v-builder').hidden = true; visible = false; item.classList.remove('active');
    if (location.hash === '#builder') try { history.replaceState(null, '', location.pathname); } catch (e) { } }
  window.showView = function (id) { if (id === 'viewBuilder') return showBuilder(); hideBuilder(); return prevShow.apply(this, arguments); };
  item.addEventListener('click', () => window.showView('viewBuilder'));
  menu.querySelectorAll('.app-menu-item[data-view]').forEach(b => b.addEventListener('click', hideBuilder));
  if (atsItem) atsItem.addEventListener('click', () => { if (visible) { visible = false; item.classList.remove('active'); } });
  /* leaving the page: stop the loop and close every socket (an open contract still settles on Deriv; it is picked up on the next run) */
  window.addEventListener('pagehide', () => { if (S.bot.running || S.open) { S.bot.running = false; S.bot.status = 'stopped'; S.bot.msg = 'Stopped · the page was closed'; log(S.bot.msg, 'warn'); } feedStop(); tradeClose(); });
  if (location.hash === '#builder') setTimeout(() => window.showView('viewBuilder'), 0);
  window.AnBuilder = { show: () => window.showView('viewBuilder'), state: viewState, stop: () => stop() };
})();
