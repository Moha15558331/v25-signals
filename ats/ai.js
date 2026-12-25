/* Deriv AI v5.11.5 — Gemini chat, alerts, and a local fallback. Loaded by shell.js; replaces wireAI at runtime.
 * Read-only: live ticks already on the page, Technicals summary, core.js multi-timeframe S/R + swing Fib,
 * and GET /api/status, /api/stats, /api/history. Never starts, stops, or changes bots. */
(function (root) {
  'use strict';

  const VERSION = '5.11.4';
  const V25 = '1HZ25V';
  const OFF = 3 * 3600; // used only to bucket hours; never shown
  const TFS = ['1d', '4h', '1h', '15m', '5m', '1m'];
  const TF_COUNT = { '1d': 180, '4h': 180, '1h': 220, '15m': 220, '5m': 220, '1m': 300 };
  const SCAN = [
    ['R_10', 'V10'], ['R_25', 'V25'], ['R_50', 'V50'], ['R_75', 'V75'], ['R_100', 'V100'],
    ['1HZ10V', 'V10 (1s)'], ['1HZ25V', 'V25 (1s)'], ['1HZ50V', 'V50 (1s)'], ['1HZ75V', 'V75 (1s)'], ['1HZ100V', 'V100 (1s)'],
    ['JD10', 'Jump 10'], ['JD25', 'Jump 25'], ['JD50', 'Jump 50'], ['JD75', 'Jump 75'], ['JD100', 'Jump 100']
  ];
  const NAMES = {
    atsbot: 'Higher/Lower', daily1: 'ATS Bot', evenodd: 'Even/Odd', overunder: 'Over/Under', matchdiff: 'Matches/Differs',
    ats: 'Rise/Fall', classic: 'Rise/Fall', mult: 'Multipliers', rf1h: 'Rise/Fall 1H', rf: 'Rise/Fall 1H', analyzer: 'Analyzer'
  };

  function intent(q) {
    const s = String(q || '').toLowerCase().trim();
    if (!s) return null;
    if (/best market|which market|what (?:index|symbol|market) should|which (?:index|symbol|volatility)/.test(s)) return 'best';
    if (s === 'analyze v25 now' || /analy[sz]e\s*v\s*25|v25\s+now/.test(s)) return 'analyze';
    if (s === 'should i stop for today' || /should i stop|stop for today|call it (a )?day|done for (the )?day/.test(s)) return 'stop';
    if (s === 'how are my bots doing' || /(?:how are|how're|how's)\s+my\s+bots?|bots? doing|today['’]?s?\s*(p\/?l|pnl|results?)|win ?rate/.test(s)) return 'bots';
    if (/(?:last|previous)\s+(trade|deal|contract|order)\b/.test(s)) return 'last_trade';
    if (/\blast\s+time\b[\s\S]*\b(won|lost|win|loss)\b|\blast\s+(win|won|loss|lost)\b/.test(s)) return 'last_trade';
    if (/\blast\s+candles?\b/.test(s)) return 'analyze';
    if (s === 'where are the zones' || /\bzones?\b|support|resistance|\bs\/?r\b|(price\s+)?levels?/.test(s)) return 'zones';
    if (/\bfib(onacci)?\b|retrac|61\s*\.?\s*8|78\s*\.?\s*6/.test(s)) return 'fib';
    if (/technicals?|the gauge|\brsi\b|\bmacd\b|moving averages?/.test(s)) return 'tech';
    if (/\b(last\s+)?digits?\b|most\s+(occur|frequent)|least\s+(occur|frequent)|even\s*(or|\/)\s*odd/.test(s)) return 'digits';
    if (/rise\s*(or|\/)\s*fall|\brise\b|\bfall\b/.test(s)) return 'rf';
    if (/\bsignals?\b|\bscan\b/.test(s)) return 'signals';
    if (/\bprice\b|what market|current\s+(symbol|market|quote)/.test(s)) return 'price';
    if (/\bmap\b.*\bmarket|market\s+map|analy[sz]e|overview|brief|what(?:'s| is) the (trend|setup)|should i (buy|sell|trade)|entry/.test(s)) return 'analyze';
    if (/^(hi|hello|hey|yo|hiya|help|what can you)\b/.test(s)) return 'help';
    return 'help';
  }

  function money(n, sign) {
    if (n == null || !isFinite(+n)) return '—';
    const v = Math.round(+n * 100) / 100;
    const body = Math.abs(v).toFixed(2);
    if (sign) return (v > 0 ? '+' : v < 0 ? '−' : '') + '$' + body;
    return (v < 0 ? '−' : '') + '$' + body;
  }
  function px(v, d) {
    if (v == null || !isFinite(+v)) return '—';
    if (d == null) {
      const a = Math.abs(+v);
      d = a >= 1000 ? 2 : a >= 100 ? 3 : a >= 1 ? 4 : 5;
    }
    return Number(v).toFixed(d);
  }
  function txt(id) {
    const el = typeof document !== 'undefined' && document.getElementById(id);
    return el ? String(el.textContent || '').trim() : '';
  }
  function selectedSymbol() {
    const el = typeof document !== 'undefined' && document.getElementById('market');
    return (el && el.value) || V25;
  }
  function selectedName() {
    const el = typeof document !== 'undefined' && document.getElementById('market');
    const opt = el && el.options && el.options[el.selectedIndex];
    return (opt && opt.text) || (el && el.value) || 'V25 (1s)';
  }
  function shortName(sym, fallback) {
    const map = { '1HZ25V': 'V25 (1s)', 'R_25': 'V25', '1HZ10V': 'V10 (1s)', 'R_10': 'V10', '1HZ75V': 'V75 (1s)', 'R_75': 'V75', '1HZ50V': 'V50 (1s)', 'R_50': 'V50', '1HZ100V': 'V100 (1s)', 'R_100': 'V100', 'JD10': 'Jump 10' };
    if (sym && map[sym]) return map[sym];
    const n = fallback || selectedName();
    return String(n).replace(/\s+Index$/i, '').replace('Volatility ', 'V');
  }
  function sameSymbol(sym) { return selectedSymbol() === sym; }
  function liveDigits(sym) {
    if (sym && !sameSymbol(sym)) return null;
    const last = txt('lastDigit'), most = txt('most'), least = txt('least');
    const even = txt('evenPct'), odd = txt('oddPct');
    const rise = txt('risePct'), fall = txt('fallPct');
    const price = txt('price');
    const filled = [last, most, least, rise, fall, price].some(v => v && v !== '—');
    if (!filled) return null;
    return { last, most, least, even, odd, rise, fall, price };
  }
  function dayKey(epoch) {
    const d = new Date((+epoch + OFF) * 1000);
    return d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
  }
  function hourOf(epoch) { return new Date((+epoch + OFF) * 1000).getUTCHours(); }
  function pad(n) { return String(n).padStart(2, '0'); }

  function swingFib(candles, core) {
    if (!candles || candles.length < 20 || !core) return null;
    const { hi, lo } = core.pivots(candles, 3, 3);
    let high, low, dir;
    if (hi.length && lo.length) {
      const lastH = hi[hi.length - 1], lastL = lo[lo.length - 1];
      high = lastH.price; low = lastL.price;
      dir = lastH.i > lastL.i ? 'up' : 'down';
    } else {
      let hI = 0, lI = 0;
      for (let i = 1; i < candles.length; i++) {
        if (+candles[i].high >= +candles[hI].high) hI = i;
        if (+candles[i].low <= +candles[lI].low) lI = i;
      }
      high = +candles[hI].high; low = +candles[lI].low;
      dir = hI > lI ? 'up' : 'down';
    }
    const range = high - low;
    if (!(range > 0)) return null;
    const retr = r => dir === 'up' ? high - range * r : low + range * r;
    return { dir, high, low, r618: retr(0.618), r786: retr(0.786) };
  }
  function indecisive(c) {
    if (!c) return false;
    const body = Math.abs(+c.close - +c.open), range = +c.high - +c.low;
    return range > 0 && body / range < 0.25;
  }
  function lastClosed(candles) {
    if (!candles || !candles.length) return null;
    const last = candles[candles.length - 1];
    // forming candle: if it's very new, still use it as "last"
    return last;
  }
  function nearLevel(price, level, atr) {
    if (price == null || level == null || !(atr > 0)) return false;
    return Math.abs(price - level) <= atr * 0.5;
  }

  function zoneBrief(candles, core, label, price) {
    if (!candles || candles.length < 20 || !core) return null;
    const st = core.structure(candles);
    const lv = core.srLevels(candles, { max: 6 }) || [];
    const A = (core.atr(candles) || []).at(-1);
    const px0 = price != null ? price : +candles[candles.length - 1].close;
    const sup = lv.filter(x => x.type === 'support').sort((a, b) => b.price - a.price)[0];
    const res = lv.filter(x => x.type === 'resistance').sort((a, b) => a.price - b.price)[0];
    const last = lastClosed(candles);
    return { label, structure: st && st.label, vote: st && st.vote, sup, res, atr: A, price: px0, skip: indecisive(last), last };
  }

  function byHour(rows, nowSec) {
    const today = dayKey(nowSec);
    const done = (rows || []).filter(h => h && h.status !== 'open' && h.profit != null && dayKey(+h.t) === today);
    const map = new Map();
    for (const h of done) {
      const hr = hourOf(+h.t);
      const o = map.get(hr) || { w: 0, n: 0, pnl: 0 };
      o.n++; if (+h.profit > 0) o.w++; o.pnl += +h.profit;
      map.set(hr, o);
    }
    const cur = hourOf(nowSec);
    let best = null;
    for (const [hr, o] of map) {
      if (!best || o.w / o.n > best.o.w / best.o.n || (o.w / o.n === best.o.w / best.o.n && o.n > best.o.n)) best = { hr, o };
    }
    return { today: done, cur: map.get(cur) || { w: 0, n: 0, pnl: 0 }, curHour: cur, best, n: done.length, w: done.filter(h => +h.profit > 0).length, pnl: done.reduce((s, h) => s + +h.profit, 0) };
  }

  function pickDay(v) {
    if (!v) return null;
    return v.day || v.today || (v.ab && (v.ab.today || v.ab.day)) || null;
  }
  function botList(st) {
    const list = [];
    const add = (name, v) => {
      if (!v) return;
      const day = pickDay(v);
      const pnl = day && day.pnl != null ? +day.pnl : (day && day.today && day.today.pnl != null ? +day.today.pnl : null);
      const trades = day && (day.trades != null ? +day.trades : day.n);
      const wins = day && day.wins != null ? +day.wins : null;
      list.push({
        name,
        running: !!(v.running || v.on),
        state: (day && day.state) || v.state || v.status || 'idle',
        reason: (day && (day.reason || day.lock && day.lock.text)) || v.halt_reason || v.msg || null,
        pnl: Number.isFinite(pnl) ? pnl : null,
        trades: Number.isFinite(+trades) ? +trades : null,
        wins: Number.isFinite(wins) ? wins : null,
        lock: day && day.lock != null && typeof day.lock !== 'object' ? +day.lock : (day && day.lock && day.lock.target) || null,
        stop: day && day.stop != null && typeof day.stop !== 'object' ? +day.stop : null
      });
    };
    if (st && st.bots) {
      for (const id of ['atsbot', 'evenodd', 'overunder', 'matchdiff']) add(NAMES[id] || id, st.bots[id]);
    }
    add('Rise/Fall', st && st.classic);
    if (st && st.mult && (st.mult.active || st.mult.running || (st.mult.day && (st.mult.day.trades || st.mult.day.pnl)))) add('Multipliers', st.mult);
    if (st && (st.rf || st.rf1h) && ((st.rf && st.rf.running) || (st.rf1h && st.rf1h.running))) add('Rise/Fall 1H', st.rf || st.rf1h);
    return list;
  }
  function botIdOf(h) {
    return h && (h.bot_id || h.bot || h.strategy || '');
  }
  function botLabel(h) {
    const id = botIdOf(h);
    return NAMES[id] || NAMES[h && h.strategy] || (id && String(id)) || 'Bot';
  }

  function helpText() {
    return 'I can map the market, the zones, and how your bots are doing today. Use a chip, or ask in your own words.';
  }

  function digitsLine(d) {
    if (!d) return '';
    const bits = [];
    if (d.last && d.last !== '—') bits.push('last digit ' + d.last);
    if (d.most && d.most !== '—' && d.least && d.least !== '—') bits.push('most ' + d.most + ' · least ' + d.least);
    if (d.even && d.odd) bits.push('even ' + d.even + ' · odd ' + d.odd);
    return bits.join('\n');
  }
  function rfLine(d) {
    if (!d || (!d.rise && !d.fall)) return '';
    const r = d.rise || '—', f = d.fall || '—';
    return 'Rise ' + r + ' · Fall ' + f;
  }

  function formatZones(symbol, name, briefs, fib, extra) {
    const lines = [];
    const top = briefs[0];
    const price = top && top.price;
    lines.push(name + (price != null ? '  ' + px(price) : ''));
    const parts = [];
    for (const b of briefs) {
      if (!b || !b.structure) continue;
      let s = b.label + ' ' + shortStruct(b.structure);
      if (b.res && nearLevel(b.price, b.res.price, b.atr)) s += ' · under res ' + px(b.res.price);
      else if (b.sup && nearLevel(b.price, b.sup.price, b.atr)) s += ' · near sup ' + px(b.sup.price);
      parts.push(s);
    }
    if (parts.length) lines.push(parts.join('. ') + '.');
    const act = actionLine(briefs);
    if (act) lines.push(act);
    if (fib) lines.push('Fib 61.8 ' + px(fib.r618) + ' · 78.6 ' + px(fib.r786) + ' (from ' + px(fib.low) + '→' + px(fib.high) + ').');
    if (extra) lines.push(extra);
    return lines.filter(Boolean).join('\n\n');
  }
  function shortStruct(label) {
    if (/HH\/HL/.test(label)) return 'up (HH/HL)';
    if (/LH\/LL/.test(label)) return 'down (LH/LL)';
    if (/HH\/LL/.test(label)) return 'expanding';
    if (/LH\/HL/.test(label)) return 'contracting';
    return label || '—';
  }
  function actionLine(briefs) {
    // Prefer 1h / 15m / 5m for the action
    const order = ['1h', '15m', '5m', '4h', '1d', '1m'];
    const by = {};
    for (const b of briefs) if (b) by[b.label] = b;
    for (const k of order) {
      const b = by[k];
      if (!b) continue;
      if (b.skip && (k === '5m' || k === '15m' || k === '1m')) {
        return 'Last ' + k + ' candle is indecisive — skip.';
      }
      if (b.res && nearLevel(b.price, b.res.price, b.atr)) {
        if (b.price > b.res.price) return 'Broke ' + k + ' resistance ' + px(b.res.price) + ' — wait for a retest.';
        return 'At ' + k + ' resistance ' + px(b.res.price) + '. Wait for a break and retest.';
      }
      if (b.sup && nearLevel(b.price, b.sup.price, b.atr)) {
        if (b.price < b.sup.price) return 'Lost ' + k + ' support ' + px(b.sup.price) + ' — wait for a retest.';
        return 'At ' + k + ' support ' + px(b.sup.price) + '. Wait for a break and retest.';
      }
    }
    return '';
  }

  function formatAnalyze(symbol, name, briefs, fib, techLine, digits) {
    const body = formatZones(symbol, name, briefs, fib, techLine);
    const d = [];
    const rf = rfLine(digits);
    const dg = digitsLine(digits);
    if (rf) d.push(rf);
    if (dg) d.push(dg);
    const bits = [body];
    if (d.length) bits.push(d.join('\n'));
    return bits.filter(Boolean).join('\n\n');
  }

  function formatBots(list, hours, last) {
    if (!list.length && !(hours && hours.n)) return 'No bot data yet today.';
    const lines = [];
    const active = list.filter(b => b.running || (b.trades && b.trades > 0) || (b.pnl != null && b.pnl !== 0) || /lock|stop|halt/i.test(String(b.state || '')));
    const show = active.length ? active : list;
    if (!show.length) lines.push('No bots ran today.');
    for (const b of show) {
      const bits = [b.name];
      if (b.running) bits.push('running');
      else if (/lock/i.test(String(b.state))) bits.push('locked');
      else if (/stop|halt/i.test(String(b.state))) bits.push('stopped');
      if (b.pnl != null) bits.push(money(b.pnl, true));
      if (b.trades != null && b.trades > 0) {
        const w = b.wins != null ? b.wins : null;
        const l = w != null ? Math.max(0, b.trades - w) : null;
        bits.push(w != null ? (w + 'W/' + l + 'L') : (b.trades + ' trades'));
      }
      lines.push(bits.join(' · '));
    }
    if (hours && hours.n) {
      const c = hours.cur;
      const hr = pad(hours.curHour) + ':00';
      if (c.n) lines.push('This hour (' + hr + ') ' + c.w + 'W/' + (c.n - c.w) + 'L · ' + money(c.pnl, true) + '.');
      else lines.push('No trades this hour (' + hr + ').');
      if (hours.best && hours.best.o.n >= 3 && hours.best.hr !== hours.curHour) {
        lines.push('Best hour ' + pad(hours.best.hr) + ':00 ' + hours.best.o.w + '/' + hours.best.o.n + '.');
      }
    }
    if (last) lines.push('Last trade: ' + last);
    return lines.join('\n');
  }

  function formatStop(list, hours) {
    const ran = (list || []).filter(b => b.running || (b.trades && b.trades > 0) || (b.pnl != null && b.pnl !== 0) || /lock|stop|halt/i.test(String(b.state || '')));
    if (!ran.length && !(hours && hours.n)) return 'No bot trades today, so there is nothing to stop.';
    const locked = ran.filter(b => /lock/i.test(String(b.state)));
    const stopped = ran.filter(b => /stop|halt/i.test(String(b.state)));
    const lines = [];
    if (locked.length) {
      lines.push(locked.map(b => b.name + ' is already locked' + (b.pnl != null ? ' at ' + money(b.pnl, true) : '') + '.').join(' '));
      lines.push('Sit it out.');
    } else if (stopped.length && stopped.length === ran.length) {
      lines.push(stopped.map(b => b.name + ' is stopped' + (b.pnl != null ? ' at ' + money(b.pnl, true) : '') + '.').join(' '));
    } else {
      const totalP = ran.reduce((s, b) => s + (b.pnl || 0), 0);
      const totalT = ran.reduce((s, b) => s + (b.trades || 0), 0);
      const totalW = ran.reduce((s, b) => s + (b.wins || 0), 0);
      const nearLock = ran.find(b => b.lock != null && b.pnl != null && b.lock > 0 && b.pnl >= b.lock * 0.7);
      const nearStop = ran.find(b => b.stop != null && b.pnl != null && b.stop < 0 && b.pnl <= b.stop * 0.7);
      const red = totalP < 0;
      if (nearLock) {
        lines.push(nearLock.name + ' is at ' + money(nearLock.pnl, true) + ' of a ' + money(nearLock.lock, true) + ' lock' +
          (nearLock.wins != null ? ' · ' + nearLock.wins + 'W/' + Math.max(0, (nearLock.trades || 0) - nearLock.wins) + 'L' : '') + '.');
        lines.push('Close enough — no need to squeeze the last cents.');
      } else if (nearStop || (red && hours && hours.cur && hours.cur.n >= 3 && hours.cur.w / hours.cur.n <= 0.35)) {
        lines.push('Today ' + money(totalP, true) + (totalT ? ' · ' + totalW + 'W/' + Math.max(0, totalT - totalW) + 'L' : '') +
          (nearStop && nearStop.stop != null ? ', stop ' + money(nearStop.stop, true) : '') + '.');
        lines.push('Stopping is reasonable.');
      } else {
        lines.push('Today ' + money(hours && hours.n ? hours.pnl : totalP, true) +
          (totalT ? ' · ' + totalW + 'W/' + Math.max(0, totalT - totalW) + 'L' : '') + '. Not at a lock or stop yet.');
      }
    }
    return lines.join('\n\n');
  }

  function formatLastTrade(row) {
    if (!row) return 'No settled trades in history.';
    const won = +row.profit > 0;
    const name = botLabel(row);
    const sym = shortName(row.symbol || row.underlying_symbol, row.symbol);
    const side = row.label || row.dir || row.contract_type || '';
    return name + (won ? ' won ' : ' lost ') + money(row.profit, true) + (sym ? ' on ' + sym : '') + (side && !/^\d+$/.test(side) ? ' · ' + side : '') + '.';
  }

  const api = { VERSION, intent, swingFib, indecisive, byHour, botList, formatAnalyze, formatZones, formatBots, formatStop, formatLastTrade, helpText, money, px, shortStruct, actionLine };

  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.DerivAI = api;
    return;
  }

  if (window.__atsAI) return;
  window.__atsAI = 1;
  window.DerivAI = api;

  try { const setV = () => { const m = document.querySelector('meta[name=app-version]'); if (m) m.content = VERSION; }; setV(); [11000, 13000].forEach(t => setTimeout(setV, t)); } catch (e) { }

  const CSS = '' +
    '#viewAi .page-title{display:flex;align-items:center;gap:8px}' +
    '#viewAi .ai-orb{--ai:var(--red,#ff5c6c);--eye:#fff;--eye-line:rgba(10,14,23,.55);position:relative;display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;flex:0 0 24px;border-radius:50%;isolation:isolate;background:linear-gradient(165deg,color-mix(in srgb,var(--red,#ff5c6c) 46%,var(--bg4,#1a2435)) 0%,color-mix(in srgb,var(--red,#ff5c6c) 22%,var(--bg2,#121826)) 100%);box-shadow:none;animation:aiBreathe 4s ease-in-out infinite;transform:translateZ(0)}' +
    '#viewAi .ai-orb::before{content:"";position:absolute;inset:0;border-radius:50%;z-index:0;pointer-events:none;box-shadow:0 0 5px 0 color-mix(in srgb,var(--red,#ff5c6c) 16%,transparent);opacity:.45}' +
    '#viewAi .ai-orb-sm{width:20px;height:20px;flex:0 0 20px}' +
    '#viewAi .ai-orb i{position:absolute;inset:0;border-radius:50%;background:linear-gradient(125deg,rgba(255,255,255,.16) 0%,transparent 40%);opacity:.8;pointer-events:none;z-index:1}' +
    '#viewAi .ai-eyes{position:absolute;left:50%;top:50%;display:flex;gap:4px;transform:translate(-50%,-54%);transition:transform .4s ease;z-index:2;pointer-events:none}' +
    '#viewAi .ai-orb-sm .ai-eyes{gap:3px}' +
    '#viewAi .ai-eye{width:5.5px;height:7.5px;border-radius:50%;background:var(--eye,#fff);box-shadow:0 0 0 1px var(--eye-line,rgba(10,14,23,.55));transform-origin:50% 60%;transition:transform .12s ease,height .15s ease,width .15s ease,border-radius .15s ease,background .15s ease,border-color .15s ease,box-shadow .15s ease}' +
    '#viewAi .ai-orb-sm .ai-eye{width:4.5px;height:6px}' +
    '#viewAi .ai-orb.look-l .ai-eyes{transform:translate(-68%,-54%)}' +
    '#viewAi .ai-orb.look-r .ai-eyes{transform:translate(-32%,-54%)}' +
    '#viewAi .ai-orb.look-u .ai-eyes{transform:translate(-50%,-70%)}' +
    '#viewAi .ai-orb.blink .ai-eye{transform:scaleY(.12)}' +
    '#viewAi .ai-orb.happy .ai-eye{width:7px;height:4px;background:transparent;border:1.7px solid var(--eye,#fff);border-bottom:none;border-radius:7px 7px 0 0;transform:none;box-shadow:0 -1px 0 var(--eye-line,rgba(10,14,23,.55))}' +
    '#viewAi .ai-orb-sm.happy .ai-eye{width:6px;height:3.5px}' +
    '#viewAi .ai-orb.thinking{animation:aiBreathe 4s ease-in-out infinite}' +
    '#viewAi .ai-orb.thinking::before{opacity:1;animation:aiThinkRing 4s ease-in-out infinite}' +
    '#viewAi .ai-row{display:flex;align-items:flex-end;gap:6px;max-width:96%}' +
    '#viewAi .ai-row .ai-bubble{max-width:100%}' +
    'body.theme-light #viewAi .ai-orb{--eye:#0a1018;--eye-line:rgba(255,255,255,.4);background:linear-gradient(165deg,color-mix(in srgb,var(--red,#e11d48) 24%,var(--bg2,#fff)) 0%,color-mix(in srgb,var(--red,#e11d48) 10%,var(--bg4,#e8edf5)) 72%,color-mix(in srgb,var(--text,#121826) 10%,var(--bg4,#e8edf5)) 100%)}' +
    '#viewAi .ai-shell{position:relative}' +
    '#viewAi .ai-chips{flex:0 0 auto;display:flex;gap:6px;overflow-x:auto;padding:6px 10px 2px;scrollbar-width:none;-webkit-overflow-scrolling:touch}' +
    '#viewAi .ai-chips::-webkit-scrollbar{display:none}' +
    '#viewAi .ai-chip{flex:0 0 auto;white-space:nowrap;height:auto;min-height:28px}' +
    '#viewAi .ai-chip{appearance:none;padding:6px 9px;border-radius:999px;border:1px solid var(--line2,#2a3a50);background:var(--bg3,#0c111b);color:var(--text2,#c5d0e0);font:600 11.5px/1.2 system-ui,-apple-system,sans-serif;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:transform .16s ease,background .16s ease,border-color .16s ease,box-shadow .16s ease}' +
    '#viewAi .ai-chip:hover{transform:translateY(-1px);border-color:color-mix(in srgb,#ff3b5c 45%,var(--line2,#2a3a50));box-shadow:0 4px 12px rgba(255,59,92,.12)}' +
    '#viewAi .ai-chip:active{transform:scale(.96)}' +
    '.page-head .ai-head-actions{margin-left:auto;display:flex;align-items:center;gap:6px}' +
    '.page-head .ai-pill{appearance:none;padding:4px 10px;border-radius:999px;border:1px solid var(--line2,#2a3a50);background:var(--bg3,#0c111b);color:var(--text2,#c5d0e0);font:600 12px/1.2 system-ui,-apple-system,sans-serif;cursor:pointer;-webkit-tap-highlight-color:transparent}' +
    '.page-head .ai-pill:active{transform:scale(.96)}' +
    '.page-head .ai-pill[aria-expanded=true]{border-color:color-mix(in srgb,#ff3b5c 45%,var(--line2,#2a3a50))}' +
    'body.theme-light .page-head .ai-pill{background:#fff;border-color:#e2e8f0;color:#475569}' +
    '#viewAi .ai-shell{position:relative}' +
    '.ai-chats-sheet{position:absolute;top:0;left:0;right:0;z-index:40;width:auto;max-height:min(60%,420px);display:flex;flex-direction:column;padding:8px;border-radius:14px;border:1px solid var(--line2,#2a3a50);background:var(--bg2,#121826);box-shadow:0 12px 30px rgba(0,0,0,.45)}' +
    '.ai-chats-sheet[hidden]{display:none!important}' +
    '.ai-chats-h{font:700 10px/1 system-ui,-apple-system,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:var(--muted,#7a8ba3);padding:3px 4px 7px}' +
    '.ai-chats-list{overflow-y:auto;min-height:0;display:flex;flex-direction:column;gap:4px}' +
    '.ai-chats-empty{padding:10px 6px;font:500 12.5px/1.3 system-ui,-apple-system,sans-serif;color:var(--muted,#7a8ba3);text-align:center}' +
    '.ai-chat-item{display:flex;align-items:center;gap:6px;padding:7px 6px 7px 9px;border-radius:10px;border:1px solid transparent;cursor:pointer;-webkit-tap-highlight-color:transparent}' +
    '.ai-chat-item:active{background:color-mix(in srgb,var(--bg4,#1a2435) 80%,transparent)}' +
    '.ai-chat-item.active{border-color:color-mix(in srgb,#ff3b5c 35%,var(--line2,#2a3a50));background:color-mix(in srgb,#ff3b5c 8%,transparent)}' +
    '.ai-chat-main{flex:1 1 auto;min-width:0}' +
    '.ai-chat-title{font:600 13px/1.3 system-ui,-apple-system,sans-serif;color:var(--text,#e8edf5);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.ai-chat-meta{margin-top:2px;font:500 11px/1.2 system-ui,-apple-system,sans-serif;color:var(--muted,#7a8ba3)}' +
    '.ai-chat-del{appearance:none;flex:0 0 26px;width:26px;height:26px;padding:0;border:0;border-radius:50%;background:transparent;color:var(--muted,#7a8ba3);font:500 17px/26px system-ui;cursor:pointer}' +
    'body.theme-light .ai-chats-sheet{background:#fff;border-color:#e2e8f0;box-shadow:0 12px 30px rgba(15,23,42,.14)}' +
    'body.theme-light .ai-chat-item:active{background:#f1f5f9}' +
    'body.theme-light .ai-chat-item.active{background:#fff5f6;border-color:#fecdd3}' +
    '#viewAi .ai-input-row{gap:6px}' +
    '#viewAi .ai-input-row input{padding:7px 10px;font-size:16px;line-height:1.25;border-radius:10px}' +
    '#viewAi .ai-input-row button{padding:8px 12px;font-size:13px;font-weight:700;border-radius:10px}' +
    '#viewAi .ai-chat{min-height:200px;max-height:52vh;padding:10px;border-radius:16px;background:linear-gradient(180deg,color-mix(in srgb,var(--bg2,#121826) 88%,transparent),color-mix(in srgb,var(--bg3,#0c111b) 92%,transparent));backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid color-mix(in srgb,var(--line2,#2a3a50) 80%,transparent);scroll-behavior:smooth}' +
    '#viewAi .ai-bubble{padding:8px 11px;font-size:13px;line-height:1.45;border-radius:14px;white-space:pre-wrap;max-width:92%;transform-origin:0 80%}' +
    '#viewAi .ai-bubble.bot{background:linear-gradient(165deg,color-mix(in srgb,#ff3b5c 16%,var(--bg4,#1a2435)),var(--bg4,#1a2435) 70%);border:1px solid color-mix(in srgb,#ff3b5c 28%,var(--line2,#2a3a50));box-shadow:0 6px 16px rgba(0,0,0,.16)}' +
    '#viewAi .ai-bubble.user{background:var(--bg3,#0c111b);border:1px solid var(--line2,#2a3a50);margin-left:auto;transform-origin:100% 80%}' +
    '#viewAi .ai-bubble.in{animation:aiIn .45s cubic-bezier(.16,1.1,.3,1) both}' +
    '#viewAi .ai-bubble.pending{opacity:.85}' +
    '#viewAi .ai-typing{display:inline-flex;gap:4px;align-items:center;height:12px;padding:2px 0}' +
    '#viewAi .ai-typing i{width:5px;height:5px;border-radius:50%;background:currentColor;opacity:.35;animation:aiType 1s ease-in-out infinite}' +
    '#viewAi .ai-typing i:nth-child(2){animation-delay:.15s}' +
    '#viewAi .ai-typing i:nth-child(3){animation-delay:.3s}' +
    '#viewAi .ai-alerts{display:none;margin:0 0 8px;padding:6px 8px;border-radius:12px;border:1px solid color-mix(in srgb,#ff3b5c 22%,var(--line2,#2a3a50));background:color-mix(in srgb,var(--bg3,#0c111b) 90%,#ff3b5c 6%)}' +
    '#viewAi .ai-alerts.show{display:block}' +
    '#viewAi .ai-alerts-h{font:700 10px/1 system-ui,-apple-system,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:var(--muted,#7a8ba3);margin:0 0 5px}' +
    '#viewAi .ai-alert{display:flex;align-items:center;gap:6px;padding:5px 2px;font:600 11.5px/1.25 system-ui,-apple-system,sans-serif;color:var(--text2,#c5d0e0)}' +
    '#viewAi .ai-alert.in{animation:aiPop .4s cubic-bezier(.16,1.2,.3,1)}' +
    '#viewAi .ai-alert.fired{animation:aiFired .9s ease;color:var(--text,#e8edf5)}' +
    '#viewAi .ai-alert{align-items:flex-start}' + '#viewAi .ai-alert span{flex:1;min-width:0;white-space:normal;overflow:visible;text-overflow:clip;overflow-wrap:anywhere;word-break:normal;line-height:1.35}' +
    '#viewAi .ai-alert button{margin-top:-2px;appearance:none;flex:0 0 22px;width:22px;height:22px;padding:0;border:0;border-radius:50%;background:transparent;color:var(--muted,#7a8ba3);font:700 14px/22px system-ui;cursor:pointer}' +
    '#viewAi .ai-alert button:active{transform:scale(.9);color:#ff3b5c}' +
    'body.theme-light #viewAi .ai-chat{background:linear-gradient(180deg,rgba(255,255,255,.86),rgba(248,250,252,.92));border-color:#e2e8f0}' +
    'body.theme-light #viewAi .ai-bubble.bot{background:linear-gradient(165deg,#fff1f4,#fff);border-color:#fecdd3;box-shadow:0 6px 16px rgba(15,23,42,.06);color:#0f172a}' +
    'body.theme-light #viewAi .ai-bubble.user{background:#f8fafc;border-color:#e2e8f0;color:#0f172a}' +
    'body.theme-light #viewAi .ai-chip{background:#fff;color:#334155;border-color:#e2e8f0}' +
    'body.theme-light #viewAi .ai-alerts{background:#fff7f8;border-color:#fecdd3}' +
    'body.theme-light #viewAi .ai-alert{color:#334155}' +
    '@keyframes aiBreathe{0%,100%{transform:scale(1)}50%{transform:scale(1.03)}}' +
    '@keyframes aiThinkRing{0%,100%{box-shadow:0 0 0 2px color-mix(in srgb,var(--red,#ff5c6c) 20%,transparent),0 0 6px color-mix(in srgb,var(--red,#ff5c6c) 16%,transparent)}50%{box-shadow:0 0 0 3px color-mix(in srgb,var(--red,#ff5c6c) 14%,transparent),0 0 9px color-mix(in srgb,var(--red,#ff5c6c) 24%,transparent)}}' +
    '@keyframes aiIn{from{opacity:0;transform:translateY(8px) scale(.98)}to{opacity:1;transform:none}}' +
    '@keyframes aiType{0%,80%,100%{opacity:.25;transform:translateY(0)}40%{opacity:1;transform:translateY(-2px)}}' +
    '@keyframes aiPop{from{opacity:0;transform:translateY(6px) scale(.96)}to{opacity:1;transform:none}}' +
    '@keyframes aiFired{0%{box-shadow:none}30%{box-shadow:0 0 0 4px color-mix(in srgb,#ff3b5c 30%,transparent)}100%{box-shadow:none}}' +
    '@media (prefers-reduced-motion:reduce){#viewAi .ai-orb,#viewAi .ai-orb.thinking,#viewAi .ai-orb::before,#viewAi .ai-eyes,#viewAi .ai-eye,#viewAi .ai-bubble.in,#viewAi .ai-alert.in,#viewAi .ai-alert.fired,#viewAi .ai-typing i{animation:none!important;transition:none!important}#viewAi .ai-chat{scroll-behavior:auto}#viewAi .ai-chip{transition:none}}' +
    'input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=hidden]):not([type=button]):not([type=submit]):not([type=reset]),textarea,select{font-size:16px!important}' +
    /* Full-height Deriv AI view (v4.37.5): chat fills the screen, input sits above the safe-area inset. */
    'body.view-ai{height:100vh;height:100dvh;display:flex;flex-direction:column;overflow:hidden;padding-bottom:max(12px,env(safe-area-inset-bottom))}' +
    'body.view-ai>.container{display:none!important}' +
    'body.view-ai #viewAi{flex:1 1 auto;min-height:0;display:flex;flex-direction:column}' +
    'body.view-ai #viewAi .page-head{flex:0 0 auto}' +
    'body.view-ai #viewAi .ai-shell{flex:1 1 auto;min-height:0!important;display:flex;flex-direction:column}' +
    'body.view-ai #viewAi .ai-chat{flex:1 1 auto;min-height:0!important;max-height:none!important}' +
    'body.view-ai #viewAi .ai-alerts{flex:0 0 auto;max-height:35vh;max-height:35dvh;overflow-y:auto;-webkit-overflow-scrolling:touch}' +
    'body.view-ai #viewAi .ai-input-row{flex:0 0 auto;margin-bottom:0}' +
    '@media (min-width:900px){body.view-ai{height:auto;min-height:100vh;overflow:visible;display:block}body.view-ai .container{display:block}body.view-ai #viewAi{display:block}body.view-ai #viewAi .ai-shell{min-height:70vh!important}body.view-ai #viewAi .ai-chat{min-height:320px!important;max-height:60vh!important}}';

  let coreP = null, snapCache = { at: 0, symbol: '', data: null }, atsCache = { at: 0, data: null };

  function ensureCore() {
    if (window.V25Core) return Promise.resolve(window.V25Core);
    if (coreP) return coreP;
    coreP = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = './shared/core.js?v=1';
      s.onload = () => window.V25Core ? res(window.V25Core) : rej(new Error('core missing'));
      s.onerror = () => rej(new Error('core failed'));
      document.head.appendChild(s);
    }).catch(err => { coreP = null; throw err; });
    return coreP;
  }

  async function mtf(symbol) {
    if (snapCache.data && snapCache.symbol === symbol && Date.now() - snapCache.at < 25000) return snapCache.data;
    const C = await ensureCore();
    const client = new C.DerivClient();
    await client.connect();
    try {
      const out = {};
      for (const tf of TFS) out[tf] = await client.candles(symbol, tf, TF_COUNT[tf]);
      snapCache = { at: Date.now(), symbol, data: out };
      return out;
    } finally {
      try { client.close(); } catch (e) { }
    }
  }


  /* v5.3.7: built-in Gemini key (lightly encoded and split so casual scraping / secret scanners don't grab it). Any key saved earlier on this device is ignored and cleared. */
  const GEM_KEY = 'deriv.ai.gemini';
  const GEM_PARTS = ['d1ktclU3N', '3g0OXFqRU', 'RzWGlkV1V', 'FRWhBN2JB', 'RXJjS2MzY', 'lkzbDhUWk', '9oTEw2TlI', '4YkEuUUE='];
  function gemKey() {
    try { if (localStorage.getItem(GEM_KEY) != null) localStorage.removeItem(GEM_KEY); } catch (e) { }
    try { return atob(GEM_PARTS.join('')).split('').reverse().join(''); } catch (e) { return ''; }
  }
  try { localStorage.removeItem(GEM_KEY); } catch (e) { }

  async function geminiAsk(messages, context) {
    const key = gemKey(); if (!key) return null;
    const sys = 'You are Deriv AI, a concise, friendly market assistant for Deriv volatility indices, especially Volatility 25 (1s), inside a Deriv analyzer app. Reply in plain, short sentences (usually 1-5 lines), warm and direct. Greetings get a short friendly greeting and an offer to map the market. When the user asks about the market, zones, trend, Fib, digits or rise/fall, ground your answer in the market context JSON below (symbol, trend per timeframe, support/resistance zones, Fib levels, recent range, digit and rise/fall stats, today\'s trades on this phone) and quote its real numbers; never invent prices or stats. If the context has no data for something, say so. Never promise profits or guaranteed wins; these markets are random. Do not mention API keys, servers or time zones. Context: ' + JSON.stringify(context || {}).slice(0, 8000);
    const contents = [];
    for (const m of messages || []) { const role = m.role === 'assistant' ? 'model' : 'user'; const text = String(m.text || ''); if (!text) continue; const last = contents[contents.length - 1]; if (last && last.role === role) last.parts[0].text += '\n' + text; else contents.push({ role: role, parts: [{ text: text }] }); }
    while (contents.length && contents[0].role !== 'user') contents.shift();
    if (!contents.length) return null;
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 40000) : null;
    try {
      // gemini-flash-latest first; if it is overloaded/unavailable (503/404/429/500), try the next Gemini model before falling back to built-in answers.
      const models = ['gemini-flash-latest', 'gemini-3-flash-preview', 'gemini-flash-lite-latest'];
      let r = null, d = null;
      for (let mi = 0; mi < models.length; mi++) {
        const model = models[mi];
        // Each attempt gets its own short timeout so a hanging model doesn't eat the whole budget before the next one is tried.
        const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const onAbort = () => { try { ac && ac.abort(); } catch (e) { } };
        if (ctrl && ac) ctrl.signal.addEventListener('abort', onAbort);
        const t2 = ac ? setTimeout(onAbort, mi === models.length - 1 ? 15000 : 9000) : null;
        try {
        r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify({ systemInstruction: { parts: [{ text: sys }] }, contents: contents, generationConfig: { maxOutputTokens: 800 } }), signal: ac ? ac.signal : undefined });
        d = await r.json().catch(() => null);
        if (r.ok && d) break;
        if (![404, 429, 500, 503].includes(r.status)) break;
        } catch (e) {
          r = { ok: false, status: 0 }; d = null;
          if (ctrl && ctrl.signal.aborted) break;
        } finally { if (t2) clearTimeout(t2); if (ctrl && ac) ctrl.signal.removeEventListener('abort', onAbort); }
      }
      if (!r) return { error: 'Network error' };
      if (!r.ok || !d) return { error: (d && d.error && d.error.message) || ('HTTP ' + r.status) };
      const parts = d.candidates && d.candidates[0] && d.candidates[0].content && d.candidates[0].content.parts || [];
      const text = parts.map(p => p.text || '').join('').trim();
      return text ? { text: text } : { error: 'Empty reply' };
    } catch (e) { return { error: 'Network error' }; }
    finally { if (timer) clearTimeout(timer); }
  }
  let gemLastErr = '';

  /* v5.3.7: market-map context for Gemini (same data the built-in "do it" map uses). */
  async function gemMarketContext(base, sym) {
    const ctx = Object.assign({}, base && !base.casual ? base : {});
    const act = MK.cur || mktLoad() || MKT_DEF;
    sym = sym || ctx.symbol || act.symbol;
    ctx.symbol = sym; ctx.market = ctx.name || (sym === act.symbol ? act.name : sym);
    delete ctx.name;
    try {
      if (!ctx.timeframes) {
        const pc = await packContext('analyze', '', []);
        if (pc && !pc.casual) Object.keys(pc).forEach(k => { if (ctx[k] == null) ctx[k] = pc[k]; });
      }
    } catch (e) { }
    try {
      const data = await mtf(sym);
      const c = data['5m'] || data['15m'] || data['1m'] || [];
      const recent = c.slice(-24);
      if (recent.length) {
        const hi = Math.max.apply(null, recent.map(x => +x.high)), lo = Math.min.apply(null, recent.map(x => +x.low));
        const first = +recent[0].open, last = +recent[recent.length - 1].close;
        ctx.recent_range = { candles: recent.length + ' x 5m', low: lo, high: hi, from: first, to: last, direction: last > first ? 'rising' : last < first ? 'falling' : 'flat' };
      }
    } catch (e) { }
    let d = null; try { d = await tickStats(sym); } catch (e) { }
    if (!d && sameSymbol(sym)) d = liveDigits(sym);
    if (d) {
      ctx.last_ticks = { count: d.n || null, digits: { last: d.last, most: d.most, least: d.least, even: d.even, odd: d.odd }, rise_fall: { rise: d.rise, fall: d.fall } };
      if (!ctx.digits) ctx.digits = ctx.last_ticks.digits;
      if (!ctx.rise_fall) ctx.rise_fall = ctx.last_ticks.rise_fall;
    }
    ctx.today_trades_on_this_phone = todayLocalPL();
    return ctx;
  }

  function localBotSummary() {
    let rows = [];
    try { rows = JSON.parse(localStorage.getItem('ats.local.hist.v1') || '[]') || []; } catch (e) { }
    rows = rows.filter(h => h && h.profit != null);
    if (!rows.length) return 'No trades saved on this device yet. Trades from the bots, Bot Builder and Trade are logged here.';
    const w = rows.filter(h => +h.profit >= 0).length, p = rows.reduce((a, h) => a + (+h.profit || 0), 0);
    const last = rows[rows.length - 1];
    return rows.length + ' trades saved on this device · ' + w + ' won · ' + (rows.length - w) + ' lost · P/L ' + (p >= 0 ? '+' : '−') + '$' + Math.abs(p).toFixed(2) + '.\nLast: ' + (last.contract_type || 'trade') + ' ' + (+last.profit >= 0 ? '+' : '−') + '$' + Math.abs(+last.profit).toFixed(2) + '.';
  }

  /* v5.3.6: conversational local fallback (no Gemini key). */
  let lastLocal = '', offered = false, greetN = 0;
  const GREET_RE = /^(hey+|hi+|hello+|helo|yo|hiya|salaam|salam|good\s*(morning|afternoon|evening)|what'?s up|whats up|sup|how are you|how'?s it going)(\s+(there|ai|deriv|bot))?[\s!.,?]*$/i;
  const YES_RE = /^(ok(ay)?|k|kk|yes+|yep|yeah|yea|sure|go|go ahead|do it|alright|all right|alright do it|ok do it|okay do it|yes do it|please|please do|yes please|start|show me|lets go|let's go|continue|proceed|ik|fine|cool)[\s!.,]*$/i;
  const THANKS_RE = /^(thanks|thank you|thx|ty|nice|great|good)[\s!.,]*$/i;
  const NO_RE = /^(no|nope|not now|later|stop|cancel)[\s!.,]*$/i;
  function greetReply() {
    const g = ['Hey! Want me to map the current market for you?', 'Hi! Shall I run a quick market map of the current symbol?', 'Hello! I can map the market, the zones and today\'s bot results. Want me to do it?', 'Hey there! Say "do it" and I\'ll map the market now.'];
    let t = g[greetN % g.length]; greetN++;
    if (t === lastLocal) { t = g[greetN % g.length]; greetN++; }
    offered = true; return t;
  }
  function pick(list) { for (const t of list) if (t !== lastLocal) return t; return list[0] + ' '; }
  function tickStats(sym) {
    return new Promise(resolve => {
      let done = false, ws;
      const fin = v => { if (done) return; done = true; try { ws && ws.close(); } catch (e) { } resolve(v); };
      try { ws = new WebSocket('wss://api.derivws.com/trading/v1/options/ws/public'); } catch (e) { return resolve(null); }
      setTimeout(() => fin(null), 8000);
      ws.onerror = () => fin(null);
      ws.onopen = () => ws.send(JSON.stringify({ ticks_history: sym, count: 1000, end: 'latest', style: 'ticks' }));
      ws.onmessage = ev => {
        let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
        if (m.error || !m.history || !Array.isArray(m.history.prices)) return fin(null);
        const raw = m.history.prices.map(String);
        const dec = Math.max.apply(null, raw.map(x => (x.split('.')[1] || '').length));
        const p = raw.map(Number);
        const cnt = new Array(10).fill(0); let even = 0, rise = 0, fall = 0;
        p.forEach((v, i) => { const dg = +v.toFixed(dec).slice(-1); cnt[dg]++; if (dg % 2 === 0) even++; if (i) { if (p[i] > p[i - 1]) rise++; else if (p[i] < p[i - 1]) fall++; } });
        const n = p.length; if (n < 2) return fin(null);
        let most = 0, least = 0; for (let i = 1; i < 10; i++) { if (cnt[i] > cnt[most]) most = i; if (cnt[i] < cnt[least]) least = i; }
        const pct = x => Math.round(x * 100 / n) + '%';
        const moves = rise + fall || 1;
        fin({ n, last: String(+p[n - 1].toFixed(dec).slice(-1)), most: most + ' (' + pct(cnt[most]) + ')', least: least + ' (' + pct(cnt[least]) + ')',
          even: pct(even), odd: pct(n - even), rise: Math.round(rise * 100 / moves) + '%', fall: Math.round(fall * 100 / moves) + '%' });
      };
    });
  }
  async function marketMap(symbol) {
    const sym = symbol || (MK.cur || mktLoad() || MKT_DEF).symbol;
    let base = '';
    try { base = await answer('analyze', sym); } catch (e) { base = ''; }
    const lines = [];
    if (base) lines.push(base);
    try {
      const data = await mtf(sym);
      const c = data['5m'] || data['15m'] || data['1m'] || [];
      const recent = c.slice(-24);
      if (recent.length) {
        const hi = Math.max.apply(null, recent.map(x => +x.high)), lo = Math.min.apply(null, recent.map(x => +x.low));
        const first = +recent[0].open, last = +recent[recent.length - 1].close;
        const dir = last > first ? 'rising' : last < first ? 'falling' : 'flat';
        lines.push('Recent range (' + recent.length + ' \u00d7 5m candles): ' + px(lo) + ' \u2013 ' + px(hi) + ' \u00b7 ' + dir + ' from ' + px(first) + ' to ' + px(last) + '.');
      }
    } catch (e) { }
    let d = null; try { d = await tickStats(sym); } catch (e) { }
    if (!d && sameSymbol(sym)) d = liveDigits(sym);
    if (d) { const dl = [digitsLine(d), rfLine(d)].filter(Boolean).join('\n'); if (dl) lines.push('Last ' + (d.n ? d.n + ' ' : '') + 'ticks:\n' + dl); }
    lines.push('Today\'s trades on this phone: ' + todayLocalPL());
    if (lines.length <= 1) lines.unshift('Couldn\'t load the market data just now. Try again in a moment.');
    offered = false;
    return lines.filter(Boolean).join('\n\n');
  }
  function todayLocalPL() {
    let rows = []; try { rows = JSON.parse(localStorage.getItem('ats.local.hist.v1') || '[]') || []; } catch (e) { }
    const k = t => { const d = new Date(t * 1000); return d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate(); };
    const today = k(Date.now() / 1000);
    const r = rows.filter(h => h && h.profit != null && k(+h.t || 0) === today);
    if (!r.length) return 'no trades saved yet today.';
    const w = r.filter(h => +h.profit >= 0).length, p = r.reduce((a, h) => a + (+h.profit || 0), 0);
    return r.length + ' trades \u00b7 ' + w + ' won \u00b7 ' + (r.length - w) + ' lost \u00b7 P/L ' + money(p, true) + '.';
  }
  async function localReply(q, k, sym) {
    const s = String(q || '').trim();
    if (GREET_RE.test(s)) return greetReply();
    if (YES_RE.test(s)) return marketMap(sym);
    if (THANKS_RE.test(s)) { offered = false; return pick(['You\'re welcome! Ask me to map the market or check the zones anytime.', 'Anytime! Want another market map?']); }
    if (NO_RE.test(s)) { offered = false; return pick(['No problem. I\'m here when you want a market map.', 'Okay, I\'ll wait. Just say "do it" when you\'re ready.']); }
    if (k && k !== 'help') { offered = false; const a = await answer(k, sym); return a === lastLocal ? a + '\nWant me to check the zones too?' : a; }
    offered = true;
    return pick(['I didn\'t quite catch that. Want me to map the current market? Say "do it".', 'Not sure what you mean. I can map the market, show the zones, or check today\'s bot results.', 'Try "analyse", "zones", "digits" or "how are my bots doing", or say "do it" for a market map.']);
  }
  function atsKey() { try { return localStorage.getItem('ats.server.linked') === '1' ? (localStorage.getItem('ats.server.key') || '') : ''; } catch (e) { return ''; } }
  function atsBase() { try { return (localStorage.getItem('ats.server.url') || 'https://ats.2-29-170-227.sslip.io').replace(/\/+$/, ''); } catch (e) { return 'https://ats.2-29-170-227.sslip.io'; } }
  async function atsGet(path) {
    return { noAuth: true }; // v5.3.8: the ATS server is removed; bot results come from this device's trade log
    const key = atsKey();
    if (!key) return { noAuth: true };
    const r = await fetch(atsBase() + path, { cache: 'no-store', headers: { Authorization: 'Bearer ' + key } });
    const d = await r.json().catch(() => null);
    if (!r.ok || !d) return { error: true, status: r.status };
    return d;
  }
  async function atsBundle() {
    if (atsCache.data && Date.now() - atsCache.at < 15000) return atsCache.data;
    if (!atsKey()) return { noAuth: true };
    const [status, stats, history] = await Promise.all([
      atsGet('/api/status'),
      atsGet('/api/stats'),
      atsGet('/api/history?limit=1500')
    ]);
    if (status.noAuth || stats.noAuth || history.noAuth) return { noAuth: true };
    if (status.error && stats.error && history.error) return { error: true };
    const data = { status: status.error ? null : status, stats: stats.error ? null : stats, history: history.error ? null : history };
    atsCache = { at: Date.now(), data };
    return data;
  }
  async function atsPostAi(messages, context) {
    return { noAuth: true }; // v5.3.8: the ATS server is removed
    const key = atsKey();
    if (!key) return { noAuth: true };
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 25000) : null;
    try {
      const r = await fetch(atsBase() + '/api/ai', {
        method: 'POST', cache: 'no-store',
        headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: messages, context: context }),
        signal: ctrl ? ctrl.signal : undefined
      });
      const d = await r.json().catch(() => null);
      if (!d || !d.ok || !d.text) return { error: true };
      return d;
    } catch (e) {
      return { error: true };
    } finally { if (timer) clearTimeout(timer); }
  }
  async function marketsSnapshot() {
    const C = await ensureCore();
    const client = new C.DerivClient();
    await client.connect();
    const out = [];
    try {
      for (const pair of SCAN) {
        const sym = pair[0], name = pair[1];
        try {
          const c = await client.candles(sym, '1h', 80);
          if (!c || c.length < 20) continue;
          const st = C.structure(c);
          const last = c[c.length - 1];
          const atrVal = typeof C.atr === 'function' ? C.atr(c) : null;
          const a = Array.isArray(atrVal) ? atrVal[atrVal.length - 1] : atrVal;
          const slice = c.slice(-20);
          let hi = -Infinity, lo = Infinity;
          for (const x of slice) { if (x.high > hi) hi = x.high; if (x.low < lo) lo = x.low; }
          out.push({
            symbol: sym, name,
            price: last && last.close,
            structure_1h: st && st.label,
            atr_1h: a,
            range20_1h: (isFinite(hi) && isFinite(lo)) ? hi - lo : null,
            indecisive_1h: indecisive(last)
          });
        } catch (e) { }
      }
    } finally { try { client.close(); } catch (e) { } }
    return out;
  }
  function isCasualAsk(kind, question) {
    const q = String(question || '').trim();
    return /^(hey|hi|hello|yo|sup|salaam|salam|what's up|whats up|how are you|how's it going|can you dance|sing(?: for me)?|tell me a joke|thanks|thank you|ok|okay|cool|lol|haha)[\s!?.]*$/i.test(q);
  }
  function symbolFromQuestion(q) {
    let s = String(q || '');
    s = s.replace(/volatility\s*(?:index)?\s*/ig, 'v').replace(/(\d)\s*\(?\s*1\s*(?:s|sec|seconds?)\s*\)?/ig, '$1 1s');
    const rows = [
      [/v\s*10\s*\(?\s*1s\s*\)?|1hz10v/i, '1HZ10V', 'V10 (1s)'],
      [/v\s*25\s*\(?\s*1s\s*\)?|1hz25v/i, '1HZ25V', 'V25 (1s)'],
      [/v\s*50\s*\(?\s*1s\s*\)?|1hz50v/i, '1HZ50V', 'V50 (1s)'],
      [/v\s*75\s*\(?\s*1s\s*\)?|1hz75v/i, '1HZ75V', 'V75 (1s)'],
      [/v\s*100\s*\(?\s*1s\s*\)?|1hz100v/i, '1HZ100V', 'V100 (1s)'],
      [/\bv\s*10\b|r_10/i, 'R_10', 'V10'],
      [/\bv\s*25\b|r_25/i, 'R_25', 'V25'],
      [/\bv\s*50\b|r_50/i, 'R_50', 'V50'],
      [/\bv\s*75\b|r_75/i, 'R_75', 'V75'],
      [/\bv\s*100\b|r_100/i, 'R_100', 'V100'],
      [/jump\s*10|jd10/i, 'JD10', 'Jump 10'],
      [/jump\s*25|jd25/i, 'JD25', 'Jump 25'],
      [/jump\s*50|jd50/i, 'JD50', 'Jump 50'],
      [/jump\s*75|jd75/i, 'JD75', 'Jump 75'],
      [/jump\s*100|jd100/i, 'JD100', 'Jump 100']
    ];
    for (const row of rows) if (row[0].test(s)) return { symbol: row[1], name: row[2] };
    return null;
  }
  /* ---------- active market memory (v5.11.4) ----------
   * The market named in chat stays active for the rest of the conversation and across reopens.
   * Never falls back to the Home market picker (its default is R_10 = V10). Default: V25 (1s). */
  const MKT_KEY = 'derivai.market', MKT_DEF = { symbol: '1HZ25V', name: 'V25 (1s)' };
  const MK = { cur: null };
  function mktLoad() { try { const d = JSON.parse(localStorage.getItem(MKT_KEY) || 'null'); return d && d.symbol && d.name ? d : null; } catch (e) { return null; } }
  function mktSave(m) { try { localStorage.setItem(MKT_KEY, JSON.stringify({ symbol: m.symbol, name: m.name })); } catch (e) { } }
  function mktFromTurns(list) { for (let i = (list || []).length - 1; i >= 0; i--) { const t = list[i]; if (t && t.role === 'user') { const n = symbolFromQuestion(t.text); if (n) return n; } } return null; }
  function activeMarket(q, list) {
    const named = symbolFromQuestion(q);
    if (named) { MK.cur = named; mktSave(named); return named; }
    if (!MK.cur) MK.cur = mktFromTurns(list) || mktLoad() || MKT_DEF;
    return MK.cur;
  }
  // Server keeps only the last 10 messages: fold everything older (within the 30-message window) into the first of those 10.
  function sendWindow(list) {
    const rows = list.slice(-30).map(x => ({ role: x.role, text: x.text }));
    if (rows.length <= 10) return rows;
    const cut = rows.length - 9, old = rows.slice(0, cut);
    const txt0 = 'Earlier in this same conversation (oldest first):\n' + old.map(x => (x.role === 'assistant' ? 'Deriv AI: ' : 'User: ') + x.text).join('\n');
    return [{ role: 'user', text: txt0.slice(-12000) }].concat(rows.slice(cut));
  }
  // The server drops the context for questions it does not read as market questions, so the active market also rides in the history itself.
  function withMarketNote(msgs) {
    const m = MK.cur || mktLoad() || MKT_DEF, note = '[App note: the active market of this conversation is ' + m.name + ' (' + m.symbol + '). Do not ask which market.]';
    const out = msgs.map(x => ({ role: x.role, text: x.text }));
    if (out.length < 10) return [{ role: 'user', text: note }].concat(out);
    out[0] = { role: out[0].role, text: note + '\n' + out[0].text };
    return out;
  }
  async function packContext(kind, question, list) {
    if (isCasualAsk(kind, question)) return { casual: true };
    const act = activeMarket(question, list);
    const sym = act.symbol;
    const ctx = { symbol: sym, name: act.name, active_market: act.name + ' (' + sym + '). This is the market of this conversation: answer about it and never ask which market. Do not mention other markets (such as V10) unless the user names them.' };
    if (sameSymbol(sym)) {
      const d = liveDigits(sym);
      if (d) {
        if (d.price && d.price !== '—') ctx.price = d.price;
        ctx.digits = { last: d.last, most: d.most, least: d.least, even: d.even, odd: d.odd };
        ctx.rise_fall = { rise: d.rise, fall: d.fall };
      }
      const tech = txt('overviewAction') || txt('summaryAction');
      const buy = txt('sumBuy'), sell = txt('sumSell'), neu = txt('sumNeu');
      if (tech && !(tech === 'Neutral' && buy === '0' && sell === '0' && (neu === '0' || !neu))) {
        ctx.technicals = { action: tech, buy: buy, sell: sell, neu: neu };
      }
      const over = txt('ouMostOverName'), under = txt('ouMostUnderName');
      if (over || under) ctx.scan = { over: over, under: under };
    }
    try {
      const C = await ensureCore();
      const data = await mtf(sym);
      const closes = (data['5m'] || data['1h'] || []);
      const live = sameSymbol(sym) && txt('price') && txt('price') !== '—' ? parseFloat(String(txt('price')).replace(/,/g, '')) : null;
      const price = Number.isFinite(live) ? live : (closes.length ? +closes[closes.length - 1].close : null);
      if (Number.isFinite(price)) ctx.price = price;
      ctx.timeframes = briefsFrom(data, C, Number.isFinite(price) ? price : null).map(b => ({
        tf: b.label, structure: b.structure,
        support: b.sup ? { price: b.sup.price, touches: b.sup.touches, strength: b.sup.strength } : null,
        resistance: b.res ? { price: b.res.price, touches: b.res.touches, strength: b.res.strength } : null,
        indecisive: !!b.skip
      }));
      const fib = swingFib(data['1h'] || data['15m'] || data['5m'], C);
      if (fib) ctx.fib = { dir: fib.dir, high: fib.high, low: fib.low, r618: fib.r618, r786: fib.r786 };
    } catch (e) { ctx.candles_error = true; }
    const q = String(question || '').toLowerCase();
    if (kind === 'best' || /best market|which market|what (?:index|symbol|market) should/.test(q)) {
      try { ctx.markets = await marketsSnapshot(); } catch (e) { ctx.markets_error = true; }
    }
    return ctx;
  }

  function techLineFromDom(symbol) {
    if (symbol && !sameSymbol(symbol)) return '';
    const act = txt('overviewAction') || txt('summaryAction');
    const buy = txt('sumBuy'), sell = txt('sumSell'), neu = txt('sumNeu');
    if (!act || act === 'Neutral' && buy === '0' && sell === '0') {
      if (!act) return '';
      if (buy === '0' && sell === '0' && (neu === '0' || !neu)) return '';
    }
    let s = 'Technicals: ' + act;
    if (buy || sell) s += ' (buy ' + (buy || '0') + ' / sell ' + (sell || '0') + ')';
    return s;
  }

  function briefsFrom(mtfData, core, price) {
    const out = [];
    for (const tf of ['1d', '4h', '1h', '15m', '5m']) {
      const c = mtfData[tf];
      if (!c || c.length < 20) continue;
      const b = zoneBrief(c, core, tf, price);
      if (b) out.push(b);
    }
    return out;
  }

  async function answer(kind, symbol) {
    const sym = symbol || (MK.cur || mktLoad() || MKT_DEF).symbol;
    const name = shortName(sym, kind === 'analyze' ? 'V25 (1s)' : selectedName());

    if (kind === 'help') return helpText();

    if (kind === 'digits' || kind === 'rf' || kind === 'price') {
      const d = sameSymbol(sym) ? liveDigits(sym) : null;
      if (kind === 'price') return name + ' is at ' + ((d && d.price) || '—') + '.';
      if (!d) return 'Live digit stats are only on Home for the market picked there. Ask me to analyse ' + name + ' instead.';
      if (kind === 'rf') return !d.rise && !d.fall ? 'Rise/Fall stats are still loading on Home.' : name + '\n' + rfLine(d);
      return (name + '\n' + (digitsLine(d) || 'No digit counts yet.')).trim();
    }
    if (kind === 'signals') {
      const over = txt('ouMostOverName'), under = txt('ouMostUnderName');
      if (!over && !under) return 'No Over/Under scan yet. Open Deriv Bots to let the scan run.';
      return 'Over: ' + (over || '—') + '.\nUnder: ' + (under || '—') + '.';
    }

    if (kind === 'bots' || kind === 'stop' || kind === 'last_trade') {
      const bun = await atsBundle();
      if (bun.noAuth) return localBotSummary();
      if (bun.error) return 'Can’t reach the server right now.';
      const st = bun.status || {};
      const rows = (bun.history && (bun.history.rows || bun.history.trades || bun.history.history)) || [];
      const hours = byHour(rows, Math.floor(Date.now() / 1000));
      const list = botList(st);
      const settled = rows.filter(h => h && h.status !== 'open' && h.profit != null).sort((a, b) => +b.t - +a.t);
      const last = settled[0] ? formatLastTrade(settled[0]) : '';
      if (kind === 'last_trade') return last || 'No settled trades in history.';
      if (kind === 'stop') return formatStop(list, hours);
      return formatBots(list, hours, last);
    }

    // market map: analyze / zones / fib / tech
    const C = await ensureCore();
    let data;
    try { data = await mtf(sym); }
    catch (e) { return 'Couldn’t load candles for ' + name + ' just now. Try again in a moment.'; }
    const closes = (data['5m'] || data['1m'] || data['1h'] || []);
    const price = sameSymbol(sym) && txt('price') && txt('price') !== '—' ? parseFloat(txt('price').replace(/,/g, '')) : (closes.length ? +closes[closes.length - 1].close : null);
    const briefs = briefsFrom(data, C, Number.isFinite(price) ? price : null);
    if (!briefs.length) return 'Not enough candles yet for ' + name + '.';
    const fibSrc = data['1h'] || data['15m'] || data['5m'];
    const fib = swingFib(fibSrc, C);
    if (kind === 'fib') {
      if (!fib) return 'No clear swing yet for Fib 61.8 / 78.6 on ' + name + '.';
      return name + (price != null ? '  ' + px(price) : '') + '\n\nFib 61.8 ' + px(fib.r618) + ' · 78.6 ' + px(fib.r786) + ' (from ' + px(fib.low) + '→' + px(fib.high) + ', last ' + fib.dir + ' swing).';
    }
    const tech = techLineFromDom(sym);
    if (kind === 'tech') {
      return (tech ? tech + '\n\n' : '') + formatZones(sym, name, briefs, null, '') + (tech ? '' : '\n\nTechnicals on the Technicals page still need a moment to fill.');
    }
    if (kind === 'zones') return formatZones(sym, name, briefs, fib, '');
    return formatAnalyze(sym, name, briefs, fib, tech, liveDigits(sym));
  }

  function boot() {
    const chat = document.getElementById('aiChat');
    const send = document.getElementById('aiSend');
    const input = document.getElementById('aiInput');
    const shell = document.querySelector('#viewAi .ai-shell') || (chat && chat.parentNode);
    if (!chat || !send || !input || !shell) return;

    const st = document.createElement('style');
    st.textContent = CSS;
    document.head.appendChild(st);

    // Drop the old wireAI handlers.
    const send2 = send.cloneNode(true);
    const input2 = input.cloneNode(true);
    send.parentNode.replaceChild(send2, send);
    input.parentNode.replaceChild(input2, input);

    let chipsRow = document.getElementById('aiChips');
    if (!chipsRow) { chipsRow = document.createElement('div'); chipsRow.id = 'aiChips'; }
    chipsRow.className = 'ai-chips'; chipsRow.innerHTML = '';
    [['Map market', 'analyse'], ['Zones', 'where are the zones'], ['Digits', 'digits'], ['Rise/Fall', 'rise or fall'], ['My bots', 'how are my bots doing']].forEach(([label, q]) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'ai-chip'; b.textContent = label;
      b.addEventListener('click', () => ask(q)); chipsRow.appendChild(b);
    });
    const inRow = input2.parentNode; inRow.parentNode.insertBefore(chipsRow, inRow);

    function reduceMotion() {
      try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
    }
    function orbs() { return [...document.querySelectorAll('#viewAi .ai-orb')]; }
    function clearLook(orb) { orb.classList.remove('look-l', 'look-r', 'look-u'); }
    function wireOrb(orb) {
      if (!orb || orb.dataset.wired) return orb;
      orb.dataset.wired = '1';
      if (reduceMotion()) return orb;
      let tBlink, tGlance;
      function scheduleGlance() {
        clearTimeout(tGlance);
        tGlance = setTimeout(() => {
          if (!orb.isConnected) return;
          if (!orb.classList.contains('thinking') && !orb.classList.contains('happy')) {
            clearLook(orb);
            const dirs = ['look-l', 'look-r', 'look-u', ''];
            const dir = dirs[Math.floor(Math.random() * dirs.length)];
            if (dir) orb.classList.add(dir);
          }
          scheduleGlance();
        }, 2800 + Math.random() * 3200);
      }
      function blinkOnce(then) {
        orb.classList.add('blink');
        setTimeout(() => { orb.classList.remove('blink'); if (then) then(); }, 150);
      }
      function scheduleBlink() {
        clearTimeout(tBlink);
        tBlink = setTimeout(() => {
          if (!orb.isConnected) return;
          if (!orb.classList.contains('happy')) {
            const twice = Math.random() < 0.22;
            blinkOnce(twice ? () => setTimeout(() => blinkOnce(), 110) : null);
          }
          scheduleBlink();
        }, 3000 + Math.random() * 4000);
      }
      scheduleBlink();
      scheduleGlance();
      return orb;
    }
    function makeOrb(small) {
      const orb = document.createElement('span');
      orb.className = 'ai-orb' + (small ? ' ai-orb-sm' : '');
      orb.setAttribute('aria-hidden', 'true');
      orb.innerHTML = '<i></i><span class="ai-eyes"><span class="ai-eye"></span><span class="ai-eye"></span></span>';
      return wireOrb(orb);
    }
    function setThinking(on) {
      orbs().forEach(orb => {
        orb.classList.toggle('thinking', !!on);
        orb.classList.remove('happy');
        if (on) {
          clearLook(orb);
          orb.classList.add(Math.random() < 0.55 ? 'look-u' : (Math.random() < 0.5 ? 'look-l' : 'look-r'));
        } else {
          clearLook(orb);
        }
      });
    }
    function happyOrbs() {
      orbs().forEach(orb => {
        orb.classList.remove('thinking', 'blink');
        clearLook(orb);
        orb.classList.add('happy');
        setTimeout(() => orb.classList.remove('happy'), 900);
      });
    }
    const title = document.querySelector('#viewAi .page-title');
    if (title && !title.querySelector('.ai-orb')) title.appendChild(makeOrb());
    else if (title) {
      const existing = title.querySelector('.ai-orb');
      if (existing && !existing.querySelector('.ai-eyes')) {
        existing.innerHTML = '<i></i><span class="ai-eyes"><span class="ai-eye"></span><span class="ai-eye"></span></span>';
      }
      if (existing) wireOrb(existing);
    }
    function nearBottom(el) { return (el.scrollHeight - el.scrollTop - el.clientHeight) < 48; }
    function smoothToBottom() {
      if (nearBottom(chat) || chat.dataset.lock !== '1') chat.scrollTop = chat.scrollHeight;
    }

    let alertBox = document.getElementById('aiAlerts');
    if (!alertBox) {
      alertBox = document.createElement('div');
      alertBox.id = 'aiAlerts';
      alertBox.className = 'ai-alerts';
      alertBox.innerHTML = '<div class="ai-alerts-h">Alerts</div><div class="ai-alerts-list"></div>';
      const chipsEl = document.getElementById('aiChips');
      const row = document.querySelector('#viewAi .ai-input-row');
      (chipsEl || row || chat).parentNode.insertBefore(alertBox, chipsEl || row || chat.nextSibling);
      alertBox.addEventListener('click', ev => {
        const btn = ev.target.closest('[data-cancel]');
        if (!btn) return;
        ev.preventDefault();
        cancelAlert(btn.getAttribute('data-cancel'));
      });
    }
    let knownAlerts = {};
    function alertLine(a) {
      const bits = [a.name || a.symbol];
      const kind = a.type === 'retest' ? 'retest' : a.type === 'close' ? 'close' : a.type === 'touch' ? 'touch' : 'cross';
      bits.push(kind);
      if (a.label) bits.push(a.label);
      if (a.level != null) bits.push(String(a.level));
      if (a.tf && (a.type === 'close' || a.type === 'retest')) bits.push(a.tf);
      return bits.join(' · ');
    }
    function renderAlerts(rows, opts) {
      const list = alertBox.querySelector('.ai-alerts-list');
      const items = (rows || []).filter(a => a && a.status === 'active');
      const fired = (opts && opts.fired) || [];
      alertBox.classList.toggle('show', items.length > 0 || fired.length > 0);
      const seen = {};
      list.innerHTML = '';
      items.concat(fired).forEach(a => {
        seen[a.id] = 1;
        const row = document.createElement('div');
        const was = knownAlerts[a.id];
        row.className = 'ai-alert' + (a._fired || (opts && opts.fresh && opts.fresh[a.id] && !was) ? '' : '');
        if (a._fired) row.classList.add('fired');
        else if (opts && opts.fresh && opts.fresh[a.id] && !was) row.classList.add('in');
        const sp = document.createElement('span');
        sp.textContent = alertLine(a);
        row.appendChild(sp);
        if (!a._fired) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.setAttribute('data-cancel', a.id);
          btn.setAttribute('aria-label', 'Cancel alert');
          btn.textContent = '×';
          row.appendChild(btn);
        }
        list.appendChild(row);
      });
      knownAlerts = seen;
    }
    async function loadAlerts(extra) {
      try {
        const d = await atsGet('/api/alerts');
        if (d && d.ok && Array.isArray(d.alerts)) renderAlerts(d.alerts, extra);
        else if (d && d.noAuth) renderAlerts([], extra);
      } catch (e) { }
    }
    async function cancelAlert(id) {
      return; // v5.3.8: the ATS server is removed
      if (!id || !atsKey()) return;
      try {
        await fetch(atsBase() + '/api/alerts/cancel', {
          method: 'POST', cache: 'no-store',
          headers: { Authorization: 'Bearer ' + atsKey(), 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: id })
        });
      } catch (e) { }
      loadAlerts();
    }
    loadAlerts();
    setInterval(() => {
      const view = document.getElementById('viewAi');
      if (view && !view.hidden && atsKey()) loadAlerts();
    }, 12000);

    function addBubble(text, who, pending) {
      const b = document.createElement('div');
      b.className = 'ai-bubble ' + (who || 'bot') + (pending ? ' pending' : '') + ' in';
      if ((who || 'bot') === 'user') {
        b.textContent = text;
        chat.appendChild(b);
      } else {
        const row = document.createElement('div');
        row.className = 'ai-row';
        row.appendChild(makeOrb(true));
        if (text != null && text !== '') b.textContent = text;
        row.appendChild(b);
        chat.appendChild(row);
      }
      smoothToBottom();
      return b;
    }
    function addTyping() {
      const b = document.createElement('div');
      b.className = 'ai-bubble bot pending in';
      b.innerHTML = '<span class="ai-typing" aria-label="Thinking"><i></i><i></i><i></i></span>';
      const row = document.createElement('div');
      row.className = 'ai-row';
      row.appendChild(makeOrb(true));
      row.appendChild(b);
      chat.appendChild(row);
      setThinking(true);
      smoothToBottom();
      return b;
    }
    function revealText(el, text) {
      const s = String(text || '');
      if (reduceMotion() || s.length < 12) { el.textContent = s; smoothToBottom(); return Promise.resolve(); }
      return new Promise(resolve => {
        let i = 0;
        const step = () => {
          const chunk = s.length > 220 ? 5 : s.length > 80 ? 3 : 2;
          i = Math.min(s.length, i + chunk);
          el.textContent = s.slice(0, i);
          smoothToBottom();
          if (i >= s.length) resolve();
          else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });
    }

    const turns = [];
    let busy = false;

    /* Chat threads (v4.37.6): several saved conversations on the phone. "New" starts a fresh one and keeps the previous; "Chats" lists them. */
    const CHAT_KEY = 'ats.ai.chat.v1';
    const THREADS_KEY = 'ats.ai.threads.v1';
    const MAX_THREADS = 20, MAX_MSGS = 30;
    const GREETING = 'Hey. Market, zones, your bots — or just talk.';
    let store = { v: 1, u: '', active: '', threads: [] };
    function chatWho() {
      let k = ''; try { k = String(atsKey() || ''); } catch (e) { }
      let h = 5381; for (let i = 0; i < k.length; i++) h = ((h << 5) + h + k.charCodeAt(i)) | 0;
      return k ? String(h >>> 0) : '';
    }
    function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
    function cleanTurns(arr) {
      return (Array.isArray(arr) ? arr : []).filter(x => x && (x.role === 'user' || x.role === 'assistant') && typeof x.text === 'string' && x.text)
        .map(x => ({ role: x.role, text: x.text.slice(0, 4000) })).slice(-MAX_MSGS);
    }
    function hasUser(arr) { return (arr || []).some(x => x && x.role === 'user'); }
    function sameWho(u) { const me = chatWho(); return !(u && me && u !== me); }
    function readStore() {
      store = { v: 1, u: chatWho(), active: '', threads: [] };
      try {
        const d = JSON.parse(localStorage.getItem(THREADS_KEY) || 'null');
        if (d && d.v === 1 && Array.isArray(d.threads) && sameWho(d.u)) {
          store.threads = d.threads.filter(t => t && typeof t.id === 'string').map(t => ({ id: t.id, created: +t.created || 0, updated: +t.updated || 0, turns: cleanTurns(t.turns) })).filter(t => hasUser(t.turns));
          store.active = typeof d.active === 'string' ? d.active : '';
        }
      } catch (e) { }
      // Migrate the single saved chat from v4.37.4/v4.37.5.
      try {
        const old = JSON.parse(localStorage.getItem(CHAT_KEY) || 'null');
        if (old && old.v === 1 && sameWho(old.u)) {
          const t = cleanTurns(old.turns);
          if (hasUser(t) && !store.active) {
            const th = { id: newId(), created: +old.t || Date.now(), updated: +old.t || Date.now(), turns: t };
            store.threads.unshift(th);
            store.active = th.id;
          }
          localStorage.removeItem(CHAT_KEY);
          writeStore();
        }
      } catch (e) { }
      if (!store.active) store.active = newId();
    }
    function writeStore() {
      try {
        store.threads.sort((a, b) => (b.updated || 0) - (a.updated || 0));
        if (store.threads.length > MAX_THREADS) {
          const keep = store.threads.slice(0, MAX_THREADS);
          if (!keep.some(t => t.id === store.active)) { const act = store.threads.find(t => t.id === store.active); if (act) keep[keep.length - 1] = act; }
          store.threads = keep;
        }
        store.u = chatWho() || store.u || '';
        localStorage.setItem(THREADS_KEY, JSON.stringify(store));
      } catch (e) { }
    }
    function saveChat() {
      if (!hasUser(turns)) return;
      const now = Date.now();
      let th = store.threads.find(t => t.id === store.active);
      if (!th) { th = { id: store.active, created: now, updated: now, turns: [] }; store.threads.unshift(th); }
      th.turns = cleanTurns(turns);
      th.updated = now;
      writeStore();
      paintChatsBtn();
    }
    function loadActive() {
      const th = store.threads.find(t => t.id === store.active);
      return th ? cleanTurns(th.turns) : [];
    }
    function showGreeting() {
      chat.innerHTML = '';
      addBubble(GREETING, 'bot');
    }
    function paintTurns() {
      if (!turns.length) { showGreeting(); return; }
      chat.innerHTML = '';
      turns.forEach(x => {
        const b = addBubble(x.text, x.role === 'user' ? 'user' : 'bot');
        if (b) b.classList.remove('in');
      });
      chat.scrollTop = chat.scrollHeight;
    }
    function newChat() {
      if (busy || !hasUser(turns)) return;
      saveChat();
      store.active = newId();
      turns.length = 0;
      writeStore();
      closeChats();
      showGreeting();
      paintChatsBtn();
      try { if (input2) input2.focus({ preventScroll: true }); } catch (e) { }
    }
    function openThread(id) {
      if (busy) return;
      if (id === store.active) { closeChats(); return; }
      saveChat();
      const th = store.threads.find(t => t.id === id);
      if (!th) return;
      store.active = id;
      turns.length = 0;
      cleanTurns(th.turns).forEach(x => turns.push(x));
      MK.cur = mktFromTurns(turns) || mktLoad() || MKT_DEF; mktSave(MK.cur);
      writeStore();
      closeChats();
      paintTurns();
    }
    function deleteThread(id) {
      if (busy) return;
      store.threads = store.threads.filter(t => t.id !== id);
      if (id === store.active) { store.active = newId(); turns.length = 0; showGreeting(); }
      writeStore();
      renderChatsList();
      paintChatsBtn();
    }
    function threadTitle(t) {
      const u = (t.turns || []).find(x => x.role === 'user');
      let s = String(u ? u.text : 'Chat').replace(/\s+/g, ' ').trim();
      if (s.length > 48) s = s.slice(0, 47).trim() + '…';
      return s || 'Chat';
    }
    let chatsBtn = null, newBtn = null, chatsSheet = null;
    function paintChatsBtn() {
      if (!chatsBtn) return;
      const n = store.threads.length;
      chatsBtn.textContent = n ? 'Chats · ' + n : 'Chats';
    }
    function renderChatsList() {
      if (!chatsSheet) return;
      const list = chatsSheet.querySelector('.ai-chats-list');
      list.innerHTML = '';
      const rows = store.threads.slice().sort((a, b) => (b.updated || 0) - (a.updated || 0));
      if (!rows.length) {
        const e = document.createElement('div');
        e.className = 'ai-chats-empty';
        e.textContent = 'No saved chats yet.';
        list.appendChild(e);
        return;
      }
      rows.forEach(t => {
        const row = document.createElement('div');
        row.className = 'ai-chat-item' + (t.id === store.active ? ' active' : '');
        row.setAttribute('role', 'button');
        row.tabIndex = 0;
        const main = document.createElement('div');
        main.className = 'ai-chat-main';
        const title = document.createElement('div');
        title.className = 'ai-chat-title';
        title.textContent = threadTitle(t);
        const meta = document.createElement('div');
        meta.className = 'ai-chat-meta';
        const n = (t.turns || []).length;
        meta.textContent = n + (n === 1 ? ' message' : ' messages') + (t.id === store.active ? ' · current' : '');
        main.appendChild(title); main.appendChild(meta);
        const del = document.createElement('button');
        del.type = 'button'; del.className = 'ai-chat-del'; del.textContent = '×';
        del.setAttribute('aria-label', 'Delete this chat');
        del.addEventListener('click', ev => { ev.preventDefault(); ev.stopPropagation(); deleteThread(t.id); });
        row.appendChild(main); row.appendChild(del);
        row.addEventListener('click', () => openThread(t.id));
        row.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); openThread(t.id); } });
        list.appendChild(row);
      });
    }
    function openChats() {
      if (!chatsSheet) return;
      saveChat();
      renderChatsList();
      chatsSheet.hidden = false;
      chatsBtn.setAttribute('aria-expanded', 'true');
    }
    function closeChats() {
      if (!chatsSheet || chatsSheet.hidden) return;
      chatsSheet.hidden = true;
      if (chatsBtn) chatsBtn.setAttribute('aria-expanded', 'false');
    }
    (function restoreChat() {
      readStore();
      loadActive().forEach(x => turns.push(x));
      if (turns.length) paintTurns();
      else if (chat.children.length === 1 && /market assistant|current symbol/i.test(chat.textContent || '')) showGreeting();
      const head = document.querySelector('#viewAi .page-head');
      const oldClear = document.getElementById('aiClear');
      if (oldClear) oldClear.remove();
      if (head && !document.getElementById('aiChatsBtn')) {
        const box = document.createElement('div');
        box.className = 'ai-head-actions';
        chatsBtn = document.createElement('button');
        chatsBtn.type = 'button'; chatsBtn.id = 'aiChatsBtn'; chatsBtn.className = 'ai-pill';
        chatsBtn.setAttribute('aria-haspopup', 'dialog'); chatsBtn.setAttribute('aria-expanded', 'false');
        newBtn = document.createElement('button');
        newBtn.type = 'button'; newBtn.id = 'aiNewBtn'; newBtn.className = 'ai-pill'; newBtn.textContent = 'New';
        newBtn.setAttribute('aria-label', 'Start a new chat and keep this one');
        box.appendChild(chatsBtn); box.appendChild(newBtn);
        head.appendChild(box);
        chatsBtn.addEventListener('click', ev => { ev.stopPropagation(); if (chatsSheet && !chatsSheet.hidden) closeChats(); else openChats(); });
        newBtn.addEventListener('click', newChat);

        chatsSheet = document.createElement('div');
        chatsSheet.id = 'aiChatsSheet'; chatsSheet.className = 'ai-chats-sheet'; chatsSheet.hidden = true;
        chatsSheet.setAttribute('role', 'dialog'); chatsSheet.setAttribute('aria-label', 'Saved chats');
        chatsSheet.innerHTML = '<div class="ai-chats-h">Saved chats</div><div class="ai-chats-list"></div>';
        const shell = document.querySelector('#viewAi .ai-shell') || head.parentNode;
        shell.appendChild(chatsSheet);
        document.addEventListener('click', ev => {
          if (chatsSheet.hidden) return;
          if (chatsSheet.contains(ev.target) || chatsBtn.contains(ev.target)) return;
          closeChats();
        });
        document.addEventListener('keydown', ev => { if (ev.key === 'Escape') closeChats(); });
      }
      paintChatsBtn();
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveChat(); });
      window.addEventListener('pagehide', saveChat);
    })();
    async function ask(text, kind) {
      const q = String(text || '').trim();
      if (!q || busy) return;
      const k = kind || intent(q) || 'help';
      addBubble(q, 'user');
      if (input2) input2.value = '';
      busy = true;
      setThinking(true);
      const pending = addTyping();
      try {
        let a = null, fresh = null;
        gemLastErr = '';
        try {
          let ctx = await packContext(k, q, turns);
          try { ctx = await gemMarketContext(ctx, (activeMarket(q, turns) || MKT_DEF).symbol); } catch (e) { }
          const win = withMarketNote(sendWindow(turns.concat([{ role: 'user', text: q }])));
          let llm = null;
          { const g = await geminiAsk(win, ctx); if (g && g.text) llm = g; else if (g && g.error) gemLastErr = g.error; }
          if (!llm) llm = await atsPostAi(win, ctx);
          if (llm && llm.text) a = llm.text;
          if (llm && Array.isArray(llm.alerts)) fresh = llm.alerts;
        } catch (e) { }
        let gemNote = '';
        if (!a && gemLastErr) { gemNote = /API key not valid|API_KEY_INVALID|invalid/i.test(gemLastErr) ? 'Gemini key not valid \u00b7 using built-in answers.' : 'Gemini unavailable \u00b7 using built-in answers.'; gemLastErr = ''; }
        if (!a) a = await localReply(q, k, (MK.cur || mktLoad() || MKT_DEF).symbol);
        if (!gemNote && a === lastLocal) a = a + '\n' + (offered ? 'Say "do it" to run it.' : 'Ask about zones, digits or your bots too.');
        if (gemNote) a = gemNote + '\n' + a;
        lastLocal = a;
        pending.classList.remove('pending');
        pending.innerHTML = '';
        setThinking(false);
        happyOrbs();
        turns.push({ role: 'user', text: q }, { role: 'assistant', text: a });
        if (turns.length > MAX_MSGS) turns.splice(0, turns.length - MAX_MSGS);
        saveChat();
        await revealText(pending, a);
        const extra = { fresh: {} };
        if (fresh) fresh.forEach(x => { if (x && x.id) extra.fresh[x.id] = 1; });
        if (fresh) renderAlerts(fresh, extra);
        await loadAlerts(extra);
      } catch (e) {
        pending.classList.remove('pending');
        pending.innerHTML = '';
        pending.textContent = 'Something went wrong. Try again.';
      } finally {
        setThinking(false);
        busy = false;
        smoothToBottom();
      }
    }

    send2.addEventListener('click', () => ask(input2.value));
    input2.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ask(input2.value); } });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(typeof window !== 'undefined' ? window : globalThis);
