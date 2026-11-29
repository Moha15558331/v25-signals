/* Deriv Technicals fixes (v5.12.3), loaded by shell.js; replaces the page's technicals functions at runtime.
 * - Pivots from yesterday's completed daily candle (Classic / Fibonacci / Camarilla / Woodie, TradingView formulas)
 * - Gauge labels follow the needle: summary = average of MA and oscillator scores (Strong beyond ±0.5, Buy/Sell beyond ±0.1)
 * - Stoch %K (14,3,3) and Stoch RSI (3,3,14,14) smoothed; CCI ±100; ADX votes by +DI/−DI when ADX > 20
 * - Auto refresh while the page is open (30 s and on each candle close); key numbers retried until they load
 * - Prices shown with the symbol's own decimals; home "24H" labels renamed to Day (they are the UTC day)
 * - Forex (frx*) tick volume: ticks per candle, 20-bar average, OBV, session VWAP from 00:00 GMT */
(() => {
  'use strict';
  if (typeof updateTechnicalsFromData !== 'function' || typeof sma !== 'function') return;
  const $ = id => document.getElementById(id);
  const DAY = 86400;
  let daily = null, dailySym = null, dec = 2, lastFetch = 0, lastBar = 0;

  const VER = '5.12.3';
  const vn = v => String(v || '0').split('.').reduce((a, x) => a * 1000 + (+x || 0), 0);
  const setV = () => { try { const m = document.querySelector('meta[name=app-version]'); if (m && vn(VER) > vn(m.content)) m.content = VER; } catch (e) { } };
  setV();
  try { const mv = document.querySelector('meta[name=app-version]'); if (mv) new MutationObserver(setV).observe(mv, { attributes: true, attributeFilter: ['content'] }); } catch (e) { }

  const decOf = arr => { let d = 0; for (const v of arr) { const s = String(v), i = s.indexOf('.'); if (i >= 0) d = Math.max(d, s.length - i - 1); } return Math.min(5, Math.max(d, 0)); };
  const px = v => (v == null || !isFinite(v)) ? '—' : Number(v).toFixed(dec);
  const num = v => (v == null || !isFinite(v)) ? '—' : Math.abs(v) >= 1000 ? Number(v).toFixed(dec) : Number(v).toFixed(2);
  const midnight = () => { const t = Math.floor(Date.now() / 1000); return t - (t % DAY); };
  const splitDaily = src => { // [yesterday completed, today] by UTC day
    if (!src || !src.length) return [null, null]; const m = midnight(), last = src[src.length - 1];
    if (+last.epoch >= m) return [src.length >= 2 ? src[src.length - 2] : null, last];
    return [last, null];
  };

  /* ---------- key numbers ---------- */
  window.updateTechKeyPoints = function (src) {
    const set = (id, v) => { const el = $(id); if (el) el.textContent = v; };
    if (!src || !src.length) { ['techVolume', 'techPrevClose', 'techOpen', 'techDayRange'].forEach(id => set(id, '—')); return; }
    daily = src; dailySym = getTechSymbol();
    dec = Math.max(decOf(src.map(c => c.close).concat(src.map(c => c.open))), 2);
    const [y, t] = splitDaily(src), today = t || src[src.length - 1];
    set('techVolume', today.volume != null && +today.volume > 0 ? (+today.volume >= 1000 ? (+today.volume / 1000).toFixed(2) + 'K' : String(Math.round(+today.volume))) : 'N/A');
    set('techPrevClose', px(y ? +y.close : +today.open));
    set('techOpen', px(+today.open));
    set('techDayRange', px(+today.low) + ' — ' + px(+today.high));
    renderPivots();
  };

  /* ---------- indicators ---------- */
  const smaArr = (a, n) => a.length < n ? null : a.slice(-n).reduce((x, y) => x + y, 0) / n;
  function stochRaw(h, l, c, n, i) { const hh = Math.max(...h.slice(i - n + 1, i + 1)), ll = Math.min(...l.slice(i - n + 1, i + 1)); return hh === ll ? 50 : (c[i] - ll) / (hh - ll) * 100; }
  function stochK3(h, l, c, n = 14, s = 3) { if (c.length < n + s - 1) return null; const k = []; for (let i = c.length - s; i < c.length; i++) k.push(stochRaw(h, l, c, n, i)); return smaArr(k, s); }
  function rsiSeries(c, n = 14) {
    if (c.length < n + 1) return []; let g = 0, l = 0;
    for (let i = 1; i <= n; i++) { const d = c[i] - c[i - 1]; if (d >= 0) g += d; else l -= d; }
    let ag = g / n, al = l / n; const out = [al === 0 ? 100 : 100 - 100 / (1 + ag / al)];
    for (let i = n + 1; i < c.length; i++) { const d = c[i] - c[i - 1]; ag = (ag * (n - 1) + Math.max(d, 0)) / n; al = (al * (n - 1) + Math.max(-d, 0)) / n; out.push(al === 0 ? 100 : 100 - 100 / (1 + ag / al)); }
    return out;
  }
  function stochRsiK(c, rl = 14, sl = 14, k = 3) {
    const r = rsiSeries(c, rl); if (r.length < sl + k - 1) return null; const st = [];
    for (let i = r.length - k; i < r.length; i++) { const w = r.slice(i - sl + 1, i + 1), mn = Math.min(...w), mx = Math.max(...w); st.push(mx === mn ? 50 : (r[i] - mn) / (mx - mn) * 100); }
    return smaArr(st, k);
  }
  function adxDI(h, l, c, n = 14) { // Wilder
    if (c.length < 2 * n + 1) return null; const tr = [], pd = [], md = [];
    for (let i = 1; i < c.length; i++) { const up = h[i] - h[i - 1], dn = l[i - 1] - l[i]; tr.push(Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1]))); pd.push(up > dn && up > 0 ? up : 0); md.push(dn > up && dn > 0 ? dn : 0); }
    let st = tr.slice(0, n).reduce((a, b) => a + b, 0), sp = pd.slice(0, n).reduce((a, b) => a + b, 0), sm = md.slice(0, n).reduce((a, b) => a + b, 0);
    const dx = []; let pdi = 0, mdi = 0;
    for (let i = n; i <= tr.length; i++) {
      if (i > n) { st = st - st / n + tr[i - 1]; sp = sp - sp / n + pd[i - 1]; sm = sm - sm / n + md[i - 1]; }
      pdi = st ? 100 * sp / st : 0; mdi = st ? 100 * sm / st : 0; dx.push(pdi + mdi ? 100 * Math.abs(pdi - mdi) / (pdi + mdi) : 0);
    }
    if (dx.length < n) return null; let a = dx.slice(0, n).reduce((x, y) => x + y, 0) / n; for (let i = n; i < dx.length; i++) a = (a * (n - 1) + dx[i]) / n;
    return { adx: a, pdi, mdi };
  }
  const score = c => { const t = c.buy + c.sell + c.neu; return t ? (c.buy - c.sell) / t : 0; };
  const label = s => s > 0.5 ? 'Strong buy' : s > 0.1 ? 'Buy' : s < -0.5 ? 'Strong sell' : s < -0.1 ? 'Sell' : 'Neutral';

  function compute(src) {
    const closes = src.map(c => +c.close), highs = src.map(c => +c.high), lows = src.map(c => +c.low), price = closes[closes.length - 1];
    const osc = [], ma = [];
    const r14 = rsi(closes, 14); osc.push({ name: 'Relative Strength Index (14)', value: r14, action: r14 == null ? 'Neutral' : r14 >= 70 ? 'Sell' : r14 <= 30 ? 'Buy' : 'Neutral' });
    const sk = stochK3(highs, lows, closes); osc.push({ name: 'Stochastic %K (14, 3, 3)', value: sk, action: sk == null ? 'Neutral' : sk >= 80 ? 'Sell' : sk <= 20 ? 'Buy' : 'Neutral' });
    const cc = cci(highs, lows, closes, 20); osc.push({ name: 'Commodity Channel Index (20)', value: cc, action: cc == null ? 'Neutral' : cc >= 100 ? 'Sell' : cc <= -100 ? 'Buy' : 'Neutral' });
    const ad = adxDI(highs, lows, closes, 14); osc.push({ name: 'Average Directional Index (14)', value: ad && ad.adx, action: !ad || ad.adx <= 20 ? 'Neutral' : ad.pdi > ad.mdi ? 'Buy' : ad.mdi > ad.pdi ? 'Sell' : 'Neutral' });
    const ao = awesomeOsc(highs, lows); osc.push({ name: 'Awesome Oscillator', value: ao, action: ao == null ? 'Neutral' : ao > 0 ? 'Buy' : ao < 0 ? 'Sell' : 'Neutral', price: true });
    const mom = closes.length > 10 ? price - closes[closes.length - 11] : null; osc.push({ name: 'Momentum (10)', value: mom, action: mom == null ? 'Neutral' : mom > 0 ? 'Buy' : mom < 0 ? 'Sell' : 'Neutral', price: true });
    const m = macdWithSignal(closes); osc.push({ name: 'MACD Level (12, 26)', value: m.macd, action: m.hist == null ? 'Neutral' : m.hist > 0 ? 'Buy' : m.hist < 0 ? 'Sell' : 'Neutral', price: true });
    const sr = stochRsiK(closes); osc.push({ name: 'Stochastic RSI Fast (3, 3, 14, 14)', value: sr, action: sr == null ? 'Neutral' : sr >= 80 ? 'Sell' : sr <= 20 ? 'Buy' : 'Neutral' });
    const wr = williamsR(highs, lows, closes, 14); osc.push({ name: 'Williams Percent Range (14)', value: wr, action: wr == null ? 'Neutral' : wr <= -80 ? 'Buy' : wr >= -20 ? 'Sell' : 'Neutral' });
    const bb = bullBearPower(highs, lows, closes, 13); osc.push({ name: 'Bull Bear Power', value: bb, action: bb == null ? 'Neutral' : bb > 0 ? 'Buy' : bb < 0 ? 'Sell' : 'Neutral', price: true });
    const uo = ultimateOsc(highs, lows, closes); osc.push({ name: 'Ultimate Oscillator (7, 14, 28)', value: uo, action: uo == null ? 'Neutral' : uo >= 70 ? 'Sell' : uo <= 30 ? 'Buy' : 'Neutral' });
    [10, 20, 30, 50, 100, 200].forEach(n => { const e = ema(closes, n), s = sma(closes, n);
      ma.push({ name: 'Exponential Moving Average (' + n + ')', value: e, action: e == null ? 'Neutral' : price > e ? 'Buy' : 'Sell', valid: e != null, price: true });
      ma.push({ name: 'Simple Moving Average (' + n + ')', value: s, action: s == null ? 'Neutral' : price > s ? 'Buy' : 'Sell', valid: s != null, price: true }); });
    const ich = ichimokuBase(highs, lows, 26); ma.push({ name: 'Ichimoku Base Line (9, 26, 52, 26)', value: ich, action: ich == null ? 'Neutral' : Math.abs(price - ich) / price < 0.001 ? 'Neutral' : price > ich ? 'Buy' : 'Sell', valid: ich != null, price: true });
    const hm = hullMA(closes, 9); ma.push({ name: 'Hull Moving Average (9)', value: hm, action: hm == null ? 'Neutral' : price > hm ? 'Buy' : 'Sell', valid: hm != null, price: true });
    const oscC = countActions(osc), maC = countActions(ma.filter(r => r.valid !== false && r.value != null));
    const oscS = score(oscC), maS = score(maC), sumS = (oscS + maS) / 2;
    return { osc, ma, oscC, maC, oscS, maS, sumS, price, sum: { buy: oscC.buy + maC.buy, sell: oscC.sell + maC.sell, neu: oscC.neu + maC.neu } };
  }

  window.updateTechnicalsFromData = function () {
    const src = (techCandles && techCandles.length) ? techCandles : (chartCandles && chartCandles.length) ? chartCandles : [];
    if (src.length < 2) return;
    if (!daily) dec = Math.max(decOf(src.map(c => c.close)), 2);
    const r = compute(src); window.__tech = r;
    const set = (id, v) => { const el = $(id); if (el) el.textContent = v; };
    setActionLabel($('oscAction'), label(r.oscS)); setActionLabel($('maAction'), label(r.maS));
    setActionLabel($('summaryAction'), label(r.sumS)); setActionLabel($('overviewAction'), label(r.sumS));
    set('oscBuy', r.oscC.buy); set('oscSell', r.oscC.sell); set('oscNeu', r.oscC.neu);
    set('maBuy', r.maC.buy); set('maSell', r.maC.sell); set('maNeu', r.maC.neu);
    set('sumBuy', r.sum.buy); set('sumSell', r.sum.sell); set('sumNeu', r.sum.neu);
    setNeedle($('needleOsc'), r.oscS); setNeedle($('needleMa'), r.maS); setNeedle($('needleSummary'), r.sumS); setNeedle($('needleOverview'), r.sumS);
    const cls = a => /buy/i.test(a) ? 'tech-buy' : /sell/i.test(a) ? 'tech-sell' : 'tech-neu';
    const row = x => `<tr><td>${x.name}</td><td>${x.price ? (x.value == null ? '—' : Math.abs(x.value) >= 1000 ? px(x.value) : Number(x.value).toFixed(dec)) : num(x.value)}</td><td class="${cls(x.action)}">${x.action}</td></tr>`;
    const ot = document.querySelector('#oscTable tbody'), mt = document.querySelector('#maTable tbody');
    if (ot) ot.innerHTML = r.osc.map(row).join(''); if (mt) mt.innerHTML = r.ma.map(row).join('');
    lastBar = +src[src.length - 1].epoch || 0;
    renderPivots();
    loadTickVol();
  };


  /* ---------- forex tick volume (ticks per candle; hidden on synthetics & long TFs) ---------- */
  const TV_MAX = 12, TV_PAGE = 2000, TV_MIN_BARS = 21;
  const isForex = s => /^frx/i.test(s || '');
  let tvGen = 0, tvCss = false;

  function tvBucket(candles, times, gran) {
    const vols = new Array(candles.length).fill(0);
    let j = 0, n = times.length;
    for (let i = 0; i < candles.length; i++) {
      const a = +candles[i].epoch;
      const b = i + 1 < candles.length ? +candles[i + 1].epoch : a + gran;
      while (j < n && times[j] < a) j++;
      const s = j;
      while (j < n && times[j] < b) j++;
      vols[i] = j - s;
    }
    return vols;
  }
  function tvObv(closes, vols) {
    let v = 0;
    const o = [0];
    for (let i = 1; i < closes.length; i++) {
      if (closes[i] > closes[i - 1]) v += vols[i];
      else if (closes[i] < closes[i - 1]) v -= vols[i];
      o.push(v);
    }
    return o;
  }
  function tvVwap(times, prices, from) {
    let s = 0, n = 0;
    for (let i = 0; i < times.length; i++) if (times[i] >= from) { s += prices[i]; n++; }
    return n ? s / n : null;
  }
  function tvFirstComplete(candles, firstTick, gran) {
    if (!candles.length || firstTick == null) return 0;
    for (let i = 0; i < candles.length; i++) {
      const a = +candles[i].epoch;
      const b = i + 1 < candles.length ? +candles[i + 1].epoch : a + gran;
      if (firstTick <= a + 2) return i;
      if (firstTick < b) return i + 1;
    }
    return candles.length;
  }
  function tvFmt(n) {
    if (n == null || !isFinite(n)) return '—';
    n = Math.round(n);
    if (Math.abs(n) >= 10000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'K';
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function tvUsable(src, gran) {
    const out = [];
    for (let i = 0; i < src.length; i++) {
      const a = +src[i].epoch, last = i === src.length - 1;
      const b = last ? a + gran : +src[i + 1].epoch;
      if (a % gran !== 0) continue;
      if (!last && b - a !== gran) continue;
      out.push(src[i]);
    }
    return out;
  }
  const tvCls = a => /buy/i.test(a) ? 'tech-buy' : /sell/i.test(a) ? 'tech-sell' : 'tech-neu';
  const tvVote = (el, text, action) => {
    if (!el) return;
    el.innerHTML = action ? text + ' <span class="' + tvCls(action) + '">' + action + '</span>' : text;
  };

  function ensureVolCard() {
    if (!tvCss) {
      tvCss = true;
      const st = document.createElement('style');
      st.textContent =
        '.tech-vol-card{padding:12px 14px;margin:0 0 12px}' +
        '.tech-vol-card .card-title{margin-bottom:4px;font-size:12px}' +
        '.tech-vol-card .tech-key-row{padding:6px 2px;font-size:12px}' +
        '.tech-vol-card .k{color:var(--tx2)}' +
        '.tech-vol-card .v{font-variant-numeric:tabular-nums;font-weight:600;color:var(--tx);text-align:right}' +
        '.tech-vol-card .tech-buy{color:var(--up)}' +
        '.tech-vol-card .tech-sell{color:var(--dn)}' +
        '.tech-vol-card .tech-neu{color:var(--tx3)}';
      document.head.appendChild(st);
    }
    let card = $('techVolCard');
    if (card) return card;
    card = document.createElement('div');
    card.id = 'techVolCard';
    card.className = 'card full tech-vol-card';
    card.hidden = true;
    card.innerHTML =
      '<div class="card-title">Tick volume</div>' +
      '<div class="tech-key-row"><span class="k">Current</span><span class="v" id="techVolCur">—</span></div>' +
      '<div class="tech-key-row"><span class="k">20-bar avg</span><span class="v" id="techVolAvg">—</span></div>' +
      '<div class="tech-key-row"><span class="k">Ratio</span><span class="v" id="techVolRatio">—</span></div>' +
      '<div class="tech-key-row"><span class="k">OBV</span><span class="v" id="techVolObv">—</span></div>' +
      '<div class="tech-key-row" id="techVolVwapRow"><span class="k">VWAP</span><span class="v" id="techVolVwap">—</span></div>';
    const tf = $('techTf');
    if (tf) tf.insertAdjacentElement('afterend', card);
    else { const full = $('techFull'); if (full) full.insertBefore(card, full.firstChild); }
    return card;
  }
  function hideVol() {
    const card = $('techVolCard');
    if (card) card.hidden = true;
  }

  function tvOpen() {
    const url = (typeof WS_URL === 'string' && WS_URL) ? WS_URL : 'wss://api.derivws.com/trading/v1/options/ws/public';
    return new Promise((res, rej) => {
      let w;
      try { w = new WebSocket(url); } catch (e) { rej(e); return; }
      const t = setTimeout(() => { try { w.close(); } catch (e) { } rej(new Error('timeout')); }, 12000);
      w.addEventListener('open', () => { clearTimeout(t); res(w); });
      w.addEventListener('error', () => { clearTimeout(t); try { w.close(); } catch (e) { } rej(new Error('ws')); });
    });
  }
  function tvAsk(w, q, ms) {
    return new Promise((res, rej) => {
      const t = setTimeout(() => { w.removeEventListener('message', on); rej(new Error('timeout')); }, ms || 15000);
      function on(ev) {
        let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
        if (m.req_id !== q.req_id) return;
        clearTimeout(t); w.removeEventListener('message', on);
        if (m.error) rej(new Error(m.error.message || 'error'));
        else res(m);
      }
      w.addEventListener('message', on);
      try { w.send(JSON.stringify(q)); } catch (e) { clearTimeout(t); w.removeEventListener('message', on); rej(e); }
    });
  }
  async function tvFetchTicks(sym, coverAt, startWanted, endAt) {
    const w = await tvOpen();
    let end = endAt, id = 1, covered = false;
    const times = [], prices = [];
    try {
      for (let page = 0; page < TV_MAX; page++) {
        const start = startWanted != null ? Math.min(coverAt, startWanted) : coverAt;
        const m = await tvAsk(w, { ticks_history: sym, style: 'ticks', start, end, req_id: id++ });
        const t = ((m.history && m.history.times) || []).map(Number);
        const p = ((m.history && m.history.prices) || []).map(Number);
        if (!t.length) break;
        times.unshift.apply(times, t);
        prices.unshift.apply(prices, p);
        if (t[0] <= coverAt + 2) covered = true;
        if (startWanted != null && t[0] <= startWanted + 2) break;
        if (covered && (startWanted == null || startWanted >= coverAt)) break;
        if (t.length < TV_PAGE) break;
        end = t[0] - 1;
        if (end < start) break;
      }
    } finally { try { w.close(); } catch (e) { } }
    return { times, prices };
  }

  async function loadTickVol() {
    const my = ++tvGen;
    const sym = typeof getTechSymbol === 'function' ? getTechSymbol() : '';
    const gran = Number(techTfGran) || DAY;
    const raw = (techCandles && techCandles.length) ? techCandles : [];
    const src = tvUsable(raw, gran);
    if (!isForex(sym) || gran >= 14400 || src.length < TV_MIN_BARS) { hideVol(); return; }
    const card = ensureVolCard(); if (!card) return;
    const need = src.slice(-TV_MIN_BARS);
    const last = src[src.length - 1];
    const session = +need[need.length - 1].epoch - (+need[need.length - 1].epoch % DAY);
    const coverAt = +need[0].epoch;
    const endAt = Math.min(Math.floor(Date.now() / 1000), +last.epoch + gran);
    try {
      const { times, prices } = await tvFetchTicks(sym, coverAt, session < coverAt ? session : null, endAt);
      if (my !== tvGen) return;
      if (!times.length) { hideVol(); return; }
      const i0 = tvFirstComplete(src, times[0], gran);
      const bars = src.slice(i0);
      if (bars.length < TV_MIN_BARS) { hideVol(); return; }
      const used = bars.slice(-TV_MIN_BARS);
      const vols = tvBucket(used, times, gran);
      const cur = vols[vols.length - 1];
      const avg = vols.slice(0, -1).reduce((a, b) => a + b, 0) / (vols.length - 1);
      if (!(avg > 0)) { hideVol(); return; }
      const ratio = cur / avg;
      const closes = used.map(c => +c.close);
      const obv = tvObv(closes, vols);
      const lastO = obv[obv.length - 1], prevO = obv[obv.length - 2];
      const obvDir = lastO > prevO ? 'Rising' : lastO < prevO ? 'Falling' : 'Flat';
      const obvAct = lastO > prevO ? 'Buy' : lastO < prevO ? 'Sell' : 'Neutral';
      const covered = times[0] <= session + 2;
      const vwap = covered ? tvVwap(times, prices, session) : null;
      const price = +last.close;
      const vwapAct = vwap == null ? '' : price > vwap ? 'Buy' : price < vwap ? 'Sell' : 'Neutral';

      const set = (id, v) => { const el = $(id); if (el) el.textContent = v; };
      set('techVolCur', tvFmt(cur));
      set('techVolAvg', tvFmt(avg));
      set('techVolRatio', (ratio >= 10 ? ratio.toFixed(1) : ratio.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')) + '×');
      tvVote($('techVolObv'), obvDir, obvAct);
      const vwapRow = $('techVolVwapRow');
      if (vwapRow) vwapRow.style.display = vwap == null ? 'none' : '';
      if (vwap != null) tvVote($('techVolVwap'), px(vwap), vwapAct);
      card.hidden = false;
    } catch (e) {
      if (my === tvGen) hideVol();
    }
  }

  /* ---------- pivots (yesterday's completed daily candle) ---------- */
  function pivots(c) {
    const H = +c.high, L = +c.low, C = +c.close, R = H - L, P = (H + L + C) / 3, W = (H + L + 2 * C) / 4;
    return {
      classic: { R3: P + 2 * R, R2: P + R, R1: 2 * P - L, P, S1: 2 * P - H, S2: P - R, S3: P - 2 * R },
      fib: { R3: P + R, R2: P + 0.618 * R, R1: P + 0.382 * R, P, S1: P - 0.382 * R, S2: P - 0.618 * R, S3: P - R },
      cam: { R3: C + R * 1.1 / 4, R2: C + R * 1.1 / 6, R1: C + R * 1.1 / 12, P, S1: C - R * 1.1 / 12, S2: C - R * 1.1 / 6, S3: C - R * 1.1 / 4 },
      wood: { R3: H + 2 * (W - L), R2: W + R, R1: 2 * W - L, P: W, S1: 2 * W - H, S2: W - R, S3: L - 2 * (H - W) }
    };
  }
  function renderPivots() {
    const tb = document.querySelector('#pivotTable tbody'); if (!tb) return;
    const [y] = daily && dailySym === getTechSymbol() ? splitDaily(daily) : [null];
    if (!y) { tb.innerHTML = ''; return; }
    const p = pivots(y); window.__pivots = p;
    tb.innerHTML = ['R3', 'R2', 'R1', 'P', 'S1', 'S2', 'S3'].map(k => `<tr><td>${k}</td><td>${px(p.classic[k])}</td><td>${px(p.fib[k])}</td><td>${px(p.cam[k])}</td><td>${px(p.wood[k])}</td></tr>`).join('');
  }

  /* ---------- auto refresh while the page is open ---------- */
  const visible = () => { const v = $('viewTechnicals'); return !!(v && !v.hidden && !document.hidden); };
  const _upd = window.updateTechnicals;
  window.updateTechnicals = function () { lastFetch = Date.now(); return _upd.apply(this, arguments); };
  setInterval(() => {
    if (!visible() || !ws || ws.readyState !== 1) return;
    const now = Date.now() / 1000, gran = techTfGran || DAY;
    const keyMissing = ($('techPrevClose') || {}).textContent === '—';
    const barClosed = lastBar && now >= lastBar + gran + 1;
    if (Date.now() - lastFetch >= 30000 || barClosed) { lastBar = 0; window.updateTechnicals(); }
    else if (keyMissing && Date.now() - lastFetch >= 2000) { lastFetch = Date.now(); loadDailyKeyPoints(); if (!techCandles.length) loadTechCandles(gran); }
  }, 1000);

  /* ---------- home labels: these are the UTC day, not a rolling 24 h ---------- */
  document.querySelectorAll('.stat-label').forEach(el => { const t = el.textContent.trim(); if (t === '24H HIGH') el.textContent = 'DAY HIGH'; else if (t === '24H LOW') el.textContent = 'DAY LOW'; });
  document.querySelectorAll('.change-label').forEach(el => { if (el.textContent.trim() === '24H Change') el.textContent = 'Day change'; });

  if (visible()) window.updateTechnicals();
  window.ATSTech = { compute, pivots, label, score, stochK3, stochRsiK, adxDI, loadTickVol, tvBucket, tvObv, tvVwap };
})();
