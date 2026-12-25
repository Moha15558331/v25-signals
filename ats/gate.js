/* Browser Mode (v4.39.14): the Analyzer opens straight away, with no sign-in to the old ATS server.
 * A server is optional now (ATS > Settings > Connect server). This file also keeps a local log of settled
 * Deriv contracts on this device (localStorage 'ats.local.hist.v1') so ATS Stats / History work without a server.
 * Loaded at the top of the Analyzer page (the service worker adds it), before any Analyzer code runs. */
(() => {
  if (window.__atsGate) return; window.__atsGate = 1;
  try { sessionStorage.removeItem('gate.back'); } catch (e) { }
  // Deriv-App-ID sent with pat_ tokens (New Deriv API). Optional override saved on this device: localStorage 'deriv.app_id'.
  window.derivAppId = function () { try { const v = (localStorage.getItem('deriv.app_id') || '').trim(); if (v) return v; } catch (e) { } return '34RU3QCnEXwrEcu4GdFMY'; };
  const HK = 'ats.local.hist.v1', MAX = 1500;
  const load = () => { try { const a = JSON.parse(localStorage.getItem(HK) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
  const seen = new Set(load().map(h => String(h.contract_id)));
  function modeOf(ws) { try { const p = new URL(ws.url).pathname; return /\/demo$/.test(p) ? 'demo' : /\/real$/.test(p) ? 'real' : ''; } catch (e) { return ''; } }
  function onMsg(ws, ev) {
    if (typeof ev.data !== 'string' || ev.data.indexOf('proposal_open_contract') < 0) return;
    let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
    const c = m && m.proposal_open_contract; if (!c || c.contract_id == null) return;
    const st = String(c.status || '').toLowerCase();
    if (!(c.is_sold || c.is_expired || st === 'won' || st === 'lost' || st === 'sold')) return;
    const id = String(c.contract_id); if (seen.has(id)) return; seen.add(id);
    let pl = Number(c.profit); if (!isFinite(pl)) pl = Number(c.sell_price || 0) - Number(c.buy_price || 0);
    const stake = Number(c.buy_price) || 0;
    const row = { t: +(c.sell_time || c.exit_tick_time || c.date_expiry) || Math.floor(Date.now() / 1000), contract_id: c.contract_id,
      symbol: c.underlying_symbol || c.underlying || '', contract_type: c.contract_type || '', barrier: c.barrier != null ? String(c.barrier) : '',
      stake: Math.round(stake * 100) / 100, payout: c.payout != null ? +c.payout : null, profit: Math.round((pl || 0) * 100) / 100,
      entry_spot: c.entry_spot != null ? c.entry_spot : c.entry_tick, exit_spot: c.exit_spot != null ? c.exit_spot : c.exit_tick,
      status: st === 'sold' ? (pl >= 0 ? 'won' : 'lost') : (st || (pl >= 0 ? 'won' : 'lost')), mode: modeOf(ws) || 'demo', bot_id: 'browser', src: 'browser' };
    const a = load(); if (a.some(h => String(h.contract_id) === id)) return; a.push(row); if (a.length > MAX) a.splice(0, a.length - MAX);
    try { localStorage.setItem(HK, JSON.stringify(a)); } catch (e) { }
    try { window.dispatchEvent(new CustomEvent('ats:localhist')); } catch (e) { }
  }
  const W = window.WebSocket;
  if (W && W.prototype && W.prototype.addEventListener) {
    const add0 = W.prototype.addEventListener;
    W.prototype.addEventListener = function (type) {
      if (type === 'message' && !this.__atsLoc) { this.__atsLoc = 1; const ws = this; try { add0.call(ws, 'message', ev => { try { onMsg(ws, ev); } catch (e) { } }); } catch (e) { } }
      return add0.apply(this, arguments);
    };
    // sockets that only use onmessage
    try {
      const d = Object.getOwnPropertyDescriptor(W.prototype, 'onmessage');
      if (d && d.set) Object.defineProperty(W.prototype, 'onmessage', { configurable: true, enumerable: d.enumerable, get: d.get,
        set(fn) { if (!this.__atsLoc) { this.__atsLoc = 1; const ws = this; try { add0.call(ws, 'message', ev => { try { onMsg(ws, ev); } catch (e) { } }); } catch (e) { } } return d.set.call(this, fn); } });
    } catch (e) { }
  }
})();
