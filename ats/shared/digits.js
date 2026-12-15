/* Digit bots (v4.9, server): Even/Odd, Over/Under, Matches/Differs on Deriv digit contracts.
 * Pure logic (no network): defaults, validation, last-digit analysis, trade plan, proposal request, auto martingale factor.
 * Source of truth for the analysis is Mohamed's reference HTML (Nov 2026):
 *   Even/Odd   — % even vs % odd last digits over the last N ticks. With signal: Both -> the higher side (tie waits); Even/Odd fixed -> that side.
 *                Without signal: Both alternates, fixed side always.
 *   Over/Under — % of digits > over digit vs % < under digit. Same side rules. DIGITOVER barrier = over digit, DIGITUNDER barrier = under digit.
 *   Matches/Differs — digit from the market (Match: most frequent digit, Differ: least frequent) or the user's digit, or random.
 * Staking, martingale, sessions and daily limits reuse ats-engine.js BotRun (same rules as the Rise and Fall bot). */
(function (root) {
  'use strict';
  const autoFactor = r => r > 0 ? Math.round((1 + r) / r * 100) / 100 : 2.1;
  const r2 = x => Math.round((+x + Number.EPSILON) * 100) / 100;
  const MIN_STAKE = 0.35;
  const SYMBOLS = { '1HZ10V': 'Volatility 10 (1s)', '1HZ25V': 'Volatility 25 (1s)', '1HZ50V': 'Volatility 50 (1s)', '1HZ75V': 'Volatility 75 (1s)', '1HZ100V': 'Volatility 100 (1s)',
    R_10: 'Volatility 10', R_25: 'Volatility 25', R_50: 'Volatility 50', R_75: 'Volatility 75', R_100: 'Volatility 100',
    JD10: 'Jump 10', JD25: 'Jump 25', JD50: 'Jump 50', JD75: 'Jump 75', RDBULL: 'Bull Market', RDBEAR: 'Bear Market' };
  const SHORT = s => (SYMBOLS[s] || s).replace('Volatility ', 'V');
  const PIPS = { '1HZ10V': 2, '1HZ25V': 2, '1HZ50V': 2, '1HZ75V': 2, '1HZ100V': 2, R_10: 3, R_25: 3, R_50: 4, R_75: 4, R_100: 2 };
  /** The HTML's SCAN_SYMBOLS in its order, minus isDigitExcluded() (Step Index, Jump 100): the markets its digit signals scan. */
  const SCAN = ['R_10', 'R_25', 'R_50', 'R_75', 'R_100', '1HZ10V', '1HZ25V', '1HZ50V', '1HZ75V', '1HZ100V', 'JD10', 'JD25', 'JD50', 'JD75', 'RDBULL', 'RDBEAR'];
  const COMMON = { reverse: false, symbol: '1HZ25V', stake: 0.35, ticks: 1, lookback: 100, signal: true, scan: 'all',
    martingale: true, mg_mode: 'fixed', mg_factor: 2.1, mg_auto: false, mg_max_steps: 4, mg_reset_win: true, smart_mg: true,
    patient: true, warmup_min: 10, gap_min: 3, per_hour: 6, pause_loss: 30,
    max_consec_losses: 10, max_stake: 1e9, // no stake cap: Deriv's own min / max apply
    ses_on: true, ses_count: 7, ses_tp: 0.5, ses_sl: 2, ses_pause: 60, day_tp: 3.5, day_sl: 4, ses_sl_ends_day: true, gap: 1.5 };
  /* v4.28.0: Strategy picker defaults (shared/strategies.js). 'current' keeps each bot's own logic, so saved settings behave as before. */
  Object.assign(COMMON, typeof module !== 'undefined' && module.exports ? require('./strategies.js').DEFAULTS : ((root.ATSStrategies && root.ATSStrategies.DEFAULTS) || {}));
  const TYPES = {
    evenodd: { name: 'Even/Odd', short: 'E/O', sides: [['both', 'Both'], ['even', 'Even'], ['odd', 'Odd']], defaults: { side: 'both' } },
    overunder: { name: 'Over/Under', short: 'O/U', sides: [['both', 'Both'], ['over', 'Over'], ['under', 'Under']], defaults: { side: 'both', over_digit: 4, under_digit: 5, mg_mode: 'digit' } },
    matchdiff: { name: 'Matches/Differs', short: 'M/D', sides: [['differ', 'Differs'], ['match', 'Matches']], defaults: { side: 'differ', digit_src: 'market', digit: 5, mg_mode: 'side' } },
    /* ATS Bot (v4.13): the HTML's Differs bot with the market digit (least occurring digit across every scanned market, last 100 ticks),
     * $0.35, martingale ×12 reset on a win. One run per Start: it stops at +target profit or after max_consec_losses losses in a row.
     * v4.24.8: optional sessions (same BotRun engine as the other bots). Off by default so older saves keep the daily-target lock. */
    atsbot: { name: 'ATS Bot', short: 'ATS', hidden: true, sides: [['differ', 'Differs']],
      /* v4.17: Higher/Lower 5 ticks on Volatility 25 (1s), barrier offset set for ~25% profit, recovery stake sized from live quotes. */
      defaults: { side: 'differ', digit_src: 'market', digit: 5, mg_mode: 'fixed', mg_factor: 4.7, martingale: true, smart_mg: true, target: 1, max_consec_losses: 2, mg_max_steps: 2, signal: false, scan: 'one', lookback: 100, payout_pct: 25, symbol: '1HZ25V', ticks: 5, entry: 'drift', agree_need: 90, agree_min_score: 0.1, agree_reverse: true, agree_w_tick: 0.3, agree_w_m1: 0.3, agree_w_m5: 0.4, agree_fresh_ticks: 30, agree_check_s: 5, rev_n: 3, rev_mult: 1.5, rev_range_n: 30, rev_tick_on: true, rev_tick_n: 8, rev_ind_on: true, rsi_n: 14, rsi_hi: 70, rsi_lo: 30, bb_n: 20, bb_k: 2, rev_fresh: true, pause_win: 5, pause_loss: 30, patient: true, warmup_min: 10, gap_min: 3, per_hour: 6, cooloff_min: 60, max_stops: 1,
        ses_on: false, ses_count: 20, ses_tp: 1, ses_sl: 2.1, ses_pause: 900, day_tp: 4, day_sl: 2.1, ses_sl_ends_day: false } },
  };
  /** ATS Bot user parameters (everything else is fixed). */
  const AB_KEYS = ['reverse', 'stake', 'payout_pct', 'target', 'max_consec_losses', 'pause_win', 'pause_loss', 'patient', 'warmup_min', 'gap_min', 'per_hour', 'cooloff_min', 'max_stops', 'martingale', 'smart_mg', 'ses_on', 'ses_count', 'ses_tp', 'ses_sl', 'ses_pause', 'day_tp', 'day_sl', 'ses_sl_ends_day', 'entry', 'agree_need', 'agree_min_score', 'agree_reverse', 'agree_w_tick', 'agree_w_m1', 'agree_w_m5', 'agree_fresh_ticks', 'agree_check_s', 'rev_n', 'rev_mult', 'rev_range_n', 'rev_tick_on', 'rev_tick_n', 'rev_ind_on', 'rsi_n', 'rsi_hi', 'rsi_lo', 'bb_n', 'bb_k', 'rev_fresh'];
  const abSesOn = v => v === true || v === 'true' || v === 1 || v === '1' || v === 'on';
  /** ATS Bot rules: strategy is fixed. Sessions stay off unless the saved params turn them on; then day_tp follows target. */
  function abFix(o) {
    Object.assign(o, { side: 'differ', digit_src: 'market', signal: false, scan: 'one', martingale: o.martingale !== false, mg_mode: 'fixed', mg_reset_win: true, smart_mg: o.smart_mg !== false, ticks: 5, symbol: '1HZ25V', max_stake: 1e9 });
    o.max_consec_losses = Math.round(+o.max_consec_losses); o.mg_max_steps = o.max_consec_losses;
    if (abSesOn(o.ses_on)) {
      o.ses_on = true;
      o.ses_count = Math.max(1, Math.round(+o.ses_count || 20));
      o.ses_tp = +o.ses_tp; o.ses_sl = +o.ses_sl;
      o.ses_pause = o.ses_pause == null || o.ses_pause === '' ? 900 : +o.ses_pause;
      o.day_tp = +o.target > 0 ? +o.target : (+o.day_tp || r2(o.ses_count * +o.ses_tp));
      o.target = +o.day_tp;
      if (!(+o.day_sl > 0) || +o.day_sl >= 1e6) o.day_sl = r2(+o.ses_sl); /* v4.28.1: sessions back on after 'off' (day_sl 1e9) */
      o.ses_sl_ends_day = o.ses_sl_ends_day === true || o.ses_sl_ends_day === 'true' || o.ses_sl_ends_day === 1 || o.ses_sl_ends_day === '1' || o.ses_sl_ends_day === 'on';
    } else {
      Object.assign(o, { ses_on: false, session_tp: +o.target, session_sl: 1e9, day_sl: 1e9 });
    }
    return o;
  }
  const IDS = Object.keys(TYPES);
  const defaults = id => Object.assign({}, COMMON, TYPES[id].defaults);
  const params = (id, p) => { p = p || {}; const mig = p.mg_mode ? {} : { mg_mode: p.mg_auto == null ? defaults(id).mg_mode : p.mg_auto ? (id === 'overunder' ? 'digit' : id === 'matchdiff' ? 'side' : 'payout') : 'fixed' };
    const o = Object.assign(defaults(id), p, mig); if (id === 'atsbot') return abFix(o); o.ses_on = !(o.ses_on === false || o.ses_on === 'false' || o.ses_on === 0 || o.ses_on === '0' || o.ses_on === 'off'); /* v4.28.1: keep the saved Sessions switch (was forced on) */ o.max_stake = Math.max(+o.max_stake || 0, 1e9); return o; };
  /** Last digit exactly as the HTML: toFixed(pip) then the final character. */
  const lastDigit = (price, pip) => { const s = (+price).toFixed(pip); return +s[s.length - 1]; };
  const fx1 = x => +(+x).toFixed(1); // the HTML prints toFixed(1) and its signal cards are read back from that text
  /** HTML streakStats(): series of 'a' | 'b' | 'm'. */
  function streakStats(series) {
    let maxA = 0, maxB = 0, run = 0, last = null; const runsA = [], runsB = [];
    series.forEach(s => {
      if (s === last && (s === 'a' || s === 'b')) run++;
      else { if (last === 'a') runsA.push(run); if (last === 'b') runsB.push(run); run = (s === 'a' || s === 'b') ? 1 : 0; last = s; }
      if (s === 'a') maxA = Math.max(maxA, run); else if (s === 'b') maxB = Math.max(maxB, run);
    });
    if (last === 'a') runsA.push(run); if (last === 'b') runsB.push(run);
    let endSide = null, endLen = 0;
    for (let i = series.length - 1; i >= 0; i--) { if (series[i] === 'm') break; if (endSide == null) endSide = series[i]; if (series[i] !== endSide) break; endLen++; }
    const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
    return { curA: endSide === 'a' ? endLen : 0, curB: endSide === 'b' ? endLen : 0, maxA: Math.max(maxA, ...runsA, 0), maxB: Math.max(maxB, ...runsB, 0), avgA: +avg(runsA).toFixed(2), avgB: +avg(runsB).toFixed(2) };
  }
  /** The HTML's main analyze() panel for one market (digits = last-digit series, oldest first, already the last N). */
  function analyze(digits, p, id) {
    p = p || {}; const n = digits.length; if (!n) return null;
    const overVal = p.over_digit != null ? +p.over_digit : 4, underVal = p.under_digit != null ? +p.under_digit : 5, matchVal = p.digit != null ? +p.digit : 5;
    let even = 0, over = 0, under = 0, equal = 0, matches = 0; const freq = Array(10).fill(0), lastAt = Array(10).fill(-1);
    digits.forEach((d, i) => { if (d % 2 === 0) even++; if (d > overVal) over++; else if (d < underVal) under++; else equal++; if (d === matchVal) matches++; freq[d]++; lastAt[d] = i; });
    let most = 0, least = 0;
    for (let d = 1; d <= 9; d++) { if (freq[d] > freq[most] || (freq[d] === freq[most] && lastAt[d] > lastAt[most])) most = d; if (freq[d] < freq[least] || (freq[d] === freq[least] && lastAt[d] < lastAt[least])) least = d; }
    const pc = k => fx1(k / n * 100);
    const mode = id === 'overunder' ? 'ou' : id === 'evenodd' ? 'eo' : 'md';
    const series = mode === 'eo' ? digits.map(d => d % 2 === 0 ? 'a' : 'b') : mode === 'ou' ? digits.map(d => d > overVal ? 'a' : d < underVal ? 'b' : 'm') : [];
    const seq = digits.slice(-20).map(d => mode === 'eo' ? (d % 2 === 0 ? 'E' : 'O') : mode === 'ou' ? (d > overVal ? 'O' : d < underVal ? 'U' : 'M') : String(d));
    return { n, even, odd: n - even, even_pct: pc(even), odd_pct: pc(n - even), over, under, equal, over_pct: pc(over), under_pct: pc(under), equal_pct: pc(equal),
      equal_label: overVal === underVal - 1 ? 'Equal ' + underVal : 'Middle', over_digit: overVal, under_digit: underVal, match_digit: matchVal, matches, differs: n - matches, match_pct: pc(matches), differ_pct: pc(n - matches),
      freq, freq_pct: freq.map(pc), most, least, last: digits[n - 1], streaks: series.length ? streakStats(series) : null, seq,
      // v4.8 field names kept for older app builds
      most_pct: pc(freq[most]), least_pct: pc(freq[least]) };
  }
  /** The HTML's statsFromPrices()/analyzeScanBatch(): one market of the signal scan. Most/least without the recency tie-break (as in the HTML scan). */
  function scanStats(sym, digits, p) {
    const n = digits.length; if (n < 2) return null; const overVal = +p.over_digit, underVal = +p.under_digit;
    let even = 0, over = 0, under = 0; const freq = Array(10).fill(0);
    digits.forEach(d => { if (d % 2 === 0) even++; if (d > overVal) over++; else if (d < underVal) under++; freq[d]++; });
    let mostD = 0, leastD = 0; for (let d = 1; d <= 9; d++) { if (freq[d] > freq[mostD]) mostD = d; if (freq[d] < freq[leastD]) leastD = d; }
    return { sym, name: SYMBOLS[sym] || sym, n, digits: digits.slice(), evenPct: even / n * 100, oddPct: (n - even) / n * 100, overPct: over / n * 100, underPct: under / n * 100,
      mostDigit: mostD, mostPct: freq[mostD] / n * 100, leastDigit: leastD, leastPct: freq[leastD] / n * 100 };
  }
  const argBest = (rs, f, lower) => rs.length ? rs.reduce((a, b) => (lower ? f(b) < f(a) : f(b) > f(a)) ? b : a) : null;
  const cnt = (r, test) => r.digits.length ? r.digits.filter(test).length / r.digits.length * 100 : 0;
  /** The HTML's bot signal cards (renderSignals) from the scan results (selected market first, then SCAN order). */
  function cards(id, p, scan) {
    if (!scan || !scan.length) return null;
    if (id === 'evenodd') { const e = argBest(scan, r => r.evenPct), o = argBest(scan, r => r.oddPct);
      return { even: { sym: e.sym, name: e.name, pct: fx1(e.evenPct) }, odd: { sym: o.sym, name: o.name, pct: fx1(o.oddPct) } }; }
    if (id === 'overunder') { const fo = r => cnt(r, d => d > +p.over_digit), fu = r => cnt(r, d => d < +p.under_digit); const o = argBest(scan, fo), u = argBest(scan, fu);
      return { over: { sym: o.sym, name: o.name, pct: fx1(fo(o)) }, under: { sym: u.sym, name: u.name, pct: fx1(fu(u)) } }; }
    if (p.digit_src === 'user') { const f = r => cnt(r, d => d === +p.digit); const m = argBest(scan, f), l = argBest(scan, f, true);
      return { most: { sym: m.sym, name: m.name, digit: +p.digit, pct: fx1(f(m)) }, least: { sym: l.sym, name: l.name, digit: +p.digit, pct: fx1(f(l)) } }; }
    const m = argBest(scan, r => r.mostPct), l = argBest(scan, r => r.leastPct, true);
    return { most: { sym: m.sym, name: m.name, digit: m.mostDigit, pct: fx1(m.mostPct), raw: m.mostPct }, least: { sym: l.sym, name: l.name, digit: l.leastDigit, pct: fx1(l.leastPct), raw: l.leastPct } };
  }
  /** The HTML's resolveTradePlan() for each bot. scan = scanStats[] (selected market first); k = trades settled since start (the HTML's history.length, capped at 30).
   * Returns {side, contract_type, barrier?, symbol, why, cards} or {wait, cards}. */
  function plan(id, p, scan, k, rnd) {
    const sig = !!p.signal, side0 = p.side, c = sig ? cards(id, p, scan) : null, h = Math.min(+k || 0, 30);
    const at = (sym, why, o) => Object.assign({ symbol: sym || p.symbol, why, cards: c }, o);
    if (id === 'evenodd') {
      if (!sig) { const side = side0 === 'both' ? (h % 2 === 0 ? 'even' : 'odd') : side0; return at(p.symbol, side0 === 'both' ? 'alternate' : 'fixed side', { side, contract_type: side === 'even' ? 'DIGITEVEN' : 'DIGITODD' }); }
      const ev = c ? c.even.pct : 0, od = c ? c.odd.pct : 0; let side = side0;
      if (side0 === 'both') { if (ev === od) return { wait: `Even ${ev.toFixed(1)}% = Odd ${od.toFixed(1)}% — waiting for a clear lead`, cards: c }; side = ev > od ? 'even' : 'odd'; }
      const card = c && c[side]; return at(card && card.sym, `Signal ${side.toUpperCase()} (${(side === 'even' ? ev : od).toFixed(1)}% vs ${(side === 'even' ? od : ev).toFixed(1)}%) on ${card ? card.name : SYMBOLS[p.symbol]}`, { side, contract_type: side === 'even' ? 'DIGITEVEN' : 'DIGITODD' });
    }
    if (id === 'overunder') {
      const mk = (side, sym, why) => at(sym, why, { side, barrier: side === 'over' ? +p.over_digit : +p.under_digit, contract_type: side === 'over' ? 'DIGITOVER' : 'DIGITUNDER' });
      if (!sig) { const side = side0 === 'both' ? (h % 2 === 0 ? 'over' : 'under') : side0; return mk(side, p.symbol, side0 === 'both' ? 'alternate' : 'fixed side'); }
      const ov = c ? c.over.pct : 0, un = c ? c.under.pct : 0; let side = side0;
      if (side0 === 'both') { if (ov === 0 && un === 0) return { wait: 'Waiting for signal data…', cards: c }; if (ov === un) return { wait: `Over ${ov.toFixed(1)}% = Under ${un.toFixed(1)}% — waiting for a clear lead`, cards: c }; side = ov > un ? 'over' : 'under'; }
      const card = c && c[side]; const d = side === 'over' ? p.over_digit : p.under_digit;
      return mk(side, card && card.sym, `Signal ${side.toUpperCase()} ${d} (${(side === 'over' ? ov : un).toFixed(1)}% vs ${(side === 'over' ? un : ov).toFixed(1)}%) on ${card ? card.name : SYMBOLS[p.symbol]}`);
    }
    const side = side0 === 'match' ? 'match' : 'differ', ct = side === 'match' ? 'DIGITMATCH' : 'DIGITDIFF';
    if (p.digit_src === 'random') { const digit = Math.floor((rnd || Math.random)() * 10); return at(p.symbol, `Random digit ${digit}`, { side, barrier: digit, contract_type: ct }); }
    if (p.digit_src === 'user') { const card = c && (side === 'match' ? c.most : c.least);
      return at(card && card.sym, card ? `Prediction D${p.digit} (${card.pct.toFixed(1)}% on ${card.name})` : `User digit ${p.digit}`, { side, barrier: +p.digit, contract_type: ct }); }
    // market digit: the HTML only does this with signal on (it scans every market); with signal off it scans the selected market alone
    const cc = c || cards(id, p, scan && scan.length ? [scan[0]] : []); if (!cc) return { wait: 'Waiting for signal data…', cards: c };
    const card = side === 'match' ? cc.most : cc.least;
    return at(card.sym, `Market ${side.toUpperCase()} D${card.digit} (${card.pct.toFixed(1)}% on ${card.name})`, { side, barrier: card.digit, contract_type: ct });
  }
  /** The HTML's martingale multiplier. EO: the factor field. O/U "Auto": per-digit table. M/D "Auto": Matches 1.1, Differs 11. */
  const DIGIT_MART = { over: { 0: 12, 1: 5.3, 2: 3.5, 3: 2.6, 4: 2.1, 5: 1.7, 6: 1.4, 7: 1.3, 8: 1.2 }, under: { 1: 1.2, 2: 1.3, 3: 1.4, 4: 1.7, 5: 2.1, 6: 2.6, 7: 3.5, 8: 5.3, 9: 12 } };
  /** Fallback recovery stakes so a Differs win pays at least +$0.37 (covers a $0.35 loss + $0.02 base profit). From live demo quotes, 29 Nov 2026. */
  const MD_RECOVER_DEFAULT = 3.79, MD_RECOVER = { R_100: 4.2, '1HZ10V': 4.2, '1HZ100V': 4.2 }, MD_BASE_PROFIT = 0.02, MD_CHAIN_MAX = 4.55;
  const mdRecoverGuess = symbol => r2(MD_RECOVER[symbol] != null ? MD_RECOVER[symbol] : MD_RECOVER_DEFAULT);
  const mdRecoverWant = (chainLoss, baseProfit) => r2(Math.abs(+chainLoss || 0) + (baseProfit != null && +baseProfit >= 0 ? +baseProfit : MD_BASE_PROFIT));
  /** Smallest quoted stake whose profit covers the want; otherwise the fallback. quotes: [{stake, profit}]. */
  function mdPickRecoverStake(quotes, want, fallback) {
    const ok = (quotes || []).filter(q => q && +q.stake > 0 && +q.profit + 1e-9 >= +want).sort((a, b) => a.stake - b.stake);
    return ok.length ? r2(ok[0].stake) : r2(fallback);
  }
  /** Allow a recovery if a full loss stays within the hard cap (day/session sl_max, default $4.55). Does not shrink the stake. */
  function mdAllowRecover(dayPnl, sesPnl, stake, p) {
    p = p || {};
    const dayMax = +(p.day_sl_max != null ? p.day_sl_max : MD_CHAIN_MAX);
    const sesMax = +(p.ses_sl_max != null ? p.ses_sl_max : MD_CHAIN_MAX);
    if (r2((+dayPnl || 0) - +stake) < r2(-dayMax) - 1e-9) return false;
    if (p.ses_on !== false && r2((+sesPnl || 0) - +stake) < r2(-sesMax) - 1e-9) return false;
    return true;
  }
  function martFactor(id, p, pl, ratio) {
    if (!p.martingale) return 1;
    const mode = p.mg_mode || (p.mg_auto ? 'payout' : 'fixed');
    if (mode === 'digit' && id === 'overunder' && pl && pl.side) return DIGIT_MART[pl.side][pl.barrier] || 2.1;
    if (mode === 'side' && id === 'matchdiff' && pl && pl.side) return pl.side === 'match' ? 1.1 : 11;
    if (mode === 'payout') return autoFactor(ratio);
    if (mode === 'live' && id === 'matchdiff') return r2(mdRecoverGuess(pl && pl.symbol) / (+p.stake || MIN_STAKE));
    return +p.mg_factor;
  }
  function proposal(p, pl, stake, currency) {
    const req = { proposal: 1, amount: r2(Math.max(MIN_STAKE, stake)), basis: 'stake', currency: currency || 'USD', underlying_symbol: pl.symbol || p.symbol, contract_type: pl.contract_type, duration: +p.ticks, duration_unit: 't' };
    if (pl.barrier != null) req.barrier = String(pl.barrier);
    return req;
  }
  const sideLabel = (ct, b) => ({ DIGITEVEN: 'Even', DIGITODD: 'Odd', DIGITOVER: 'Over ' + b, DIGITUNDER: 'Under ' + b, DIGITMATCH: 'Matches ' + b, DIGITDIFF: 'Differs ' + b }[ct] || ct);
  /** Martingale factor that wins back the loss plus the base profit: (1 + r) / r with r = profit / stake of a win. */
  function validate(id, p) {
    const errs = [], num = (k, lo, hi, lab) => { const v = +p[k]; if (!(v >= lo && v <= hi) || isNaN(v)) errs.push(`${lab} must be ${lo}–${hi}`); };
    if (!TYPES[id]) return ['Unknown bot'];
    if (!SYMBOLS[p.symbol]) errs.push('Pick a market from the list');
    if (!(+p.stake >= MIN_STAKE)) errs.push(`Stake must be at least $${MIN_STAKE} (Deriv minimum)`);
    num('ticks', 1, 10, 'Ticks'); num('lookback', 1, 1000, 'Ticks to analyze');
    if (!['all', 'one'].includes(p.scan)) errs.push('Pick the signal markets'); if (!['fixed', 'digit', 'side', 'payout', 'live'].includes(p.mg_mode)) errs.push('Pick a martingale mode');
    if (!TYPES[id].sides.some(s => s[0] === p.side)) errs.push('Pick a trade type');
    if (id === 'overunder') { num('over_digit', 0, 8, 'Over digit'); num('under_digit', 1, 9, 'Under digit'); }
    if (id === 'atsbot') { if (!['drift', 'reversal', 'agree'].includes(p.entry)) errs.push('Pick an entry (drift, reversal or agree)'); num('agree_need', 50, 100, 'Agreement needed (%)'); num('agree_min_score', 0, 1, 'Min score'); num('agree_w_tick', 0, 1, 'Tick weight'); num('agree_w_m1', 0, 1, 'M1 weight'); num('agree_w_m5', 0, 1, 'M5 weight'); num('agree_fresh_ticks', 10, 600, 'Fresh ticks'); num('agree_check_s', 1, 60, 'Check every (s)'); num('rev_n', 1, 10, 'Run candles'); num('rev_mult', 0, 10, 'Run size'); num('rev_range_n', 5, 200, 'Range candles'); num('rev_tick_n', 2, 40, 'Tick confirmation'); num('rsi_n', 2, 50, 'RSI length'); num('rsi_hi', 50, 100, 'RSI high'); num('rsi_lo', 0, 50, 'RSI low'); num('bb_n', 2, 100, 'Bollinger length'); num('bb_k', 0.5, 5, 'Bollinger width'); num('target', 0.01, 100000, 'Target'); num('max_consec_losses', 1, 20, 'Losses in a row'); num('payout_pct', 5, 100, 'Payout'); num('pause_win', 0, 3600, 'Pause after win'); num('pause_loss', 0, 3600, 'Pause after loss'); num('gap_min', 0, 180, 'Gap between trades'); num('per_hour', 1, 60, 'Max trades per hour'); num('cooloff_min', 0, 720, 'Cool-off'); num('warmup_min', 0, 180, 'Warm-up'); num('max_stops', 1, 20, 'Stops per day');
      if (p.ses_on) { num('ses_count', 1, 100, 'Sessions'); num('ses_tp', 0.01, 100000, 'Session target'); num('ses_sl', 0.01, 100000, 'Session stop'); num('ses_pause', 0, 86400, 'Pause'); num('day_sl', 0.01, 100000, 'Daily stop'); }
      return errs; }
    if (id === 'matchdiff') { num('digit', 0, 9, 'Digit'); if (!['market', 'user', 'random'].includes(p.digit_src)) errs.push('Pick a digit source'); }
    if (p.martingale) { if (p.mg_mode === 'fixed') num('mg_factor', 1, 100, 'Martingale factor'); num('mg_max_steps', 1, 50, 'Martingale steps'); }
    num('max_consec_losses', 1, 1000, 'Max losses in a row');
    num('ses_count', 1, 100, 'Sessions'); num('ses_tp', 0.01, 100000, 'Session target'); num('ses_sl', 0.01, 100000, 'Session stop'); num('ses_pause', 0, 86400, 'Pause');
    num('day_tp', 0.01, 100000, 'Daily lock'); num('day_sl', 0.01, 100000, 'Daily stop'); num('gap', 0, 3600, 'Gap between trades');
    num('warmup_min', 0, 180, 'Warm-up'); num('gap_min', 0, 180, 'Patient gap'); num('per_hour', 1, 60, 'Max trades per hour'); num('pause_loss', 0, 3600, 'Pause after loss');
    return errs;
  }
  /** Coerce an app body into typed params (unknown keys ignored). */
  function coerce(id, cur, body) {
    const d = defaults(id), o = Object.assign({}, cur);
    for (const k of Object.keys(d)) if (body && k in body) { const v = body[k]; o[k] = typeof d[k] === 'number' ? +v : typeof d[k] === 'boolean' ? (v === true || v === 'true' || v === 1 || v === '1' || v === 'on') : String(v); }
    return o;
  }
  /** v4.31.6 Reverse (same as the server's dgReverse): Even <-> Odd, Over d <-> Under 9-d (mirror digit, same odds),
   *  Matches/Differs with the market digit swaps the most and least frequent digit (contract unchanged; user/random digit unchanged). */
  function reverse(id, p, pl) {
    if (!p || !p.reverse || !pl || pl.wait || !pl.contract_type) return pl;
    const q = Object.assign({}, pl, { reversed: true, why: (pl.why || '') + ' · reversed' });
    if (id === 'evenodd') { q.side = pl.side === 'even' ? 'odd' : 'even'; q.contract_type = q.side === 'even' ? 'DIGITEVEN' : 'DIGITODD'; }
    else if (id === 'overunder') { q.side = pl.side === 'over' ? 'under' : 'over'; q.contract_type = q.side === 'over' ? 'DIGITOVER' : 'DIGITUNDER'; q.barrier = 9 - (+pl.barrier); }
    else if (id === 'matchdiff') { const c = pl.cards; if (p.digit_src !== 'market' || !c || !c.most || !c.least) return pl;
      const flip = +pl.barrier === +c.least.digit ? c.most : +pl.barrier === +c.most.digit ? c.least : null; if (!flip) return pl; q.barrier = +flip.digit; q.symbol = flip.sym || pl.symbol; }
    else return pl;
    return q;
  }
  const api = { reverse, TYPES, IDS, AB_KEYS, SYMBOLS, SHORT, PIPS, SCAN, MIN_STAKE, COMMON, DIGIT_MART, MD_RECOVER, MD_RECOVER_DEFAULT, MD_BASE_PROFIT, MD_CHAIN_MAX, mdRecoverGuess, mdRecoverWant, mdPickRecoverStake, mdAllowRecover, defaults, params, lastDigit, analyze, scanStats, cards, plan, martFactor, streakStats, proposal, sideLabel, autoFactor, validate, coerce, r2 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ATSDigits = api;
})(typeof window !== 'undefined' ? window : globalThis);
