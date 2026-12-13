/* Deriv Analyzer · Bot Builder engine (v4.38.1): the same safe Deriv Bot (DBot) XML compiler + interpreter the ATS server runs
 * (shared/builder.js, unchanged logic), packaged for the browser as window.BLEngine. Used by local-builder.js.
 * No eval / new Function: every block is a case in a switch over known DBot/Blockly block types. */
(function () {
'use strict';
if (window.BLEngine) return;

/* ---------- XML ---------- */
const ENT = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const unent = s => String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] != null ? ENT[e] : m);
function parseXml(src) {
  src = String(src || ''); if (src.length > 600000) throw new Error('XML is too big (max 600 KB)');
  const root = { name: '#root', attrs: {}, kids: [], text: '' }; const st = [root]; let i = 0, n = 0;
  while (i < src.length) {
    const lt = src.indexOf('<', i);
    if (lt < 0) { st[st.length - 1].text += unent(src.slice(i)); break; }
    if (lt > i) st[st.length - 1].text += unent(src.slice(i, lt));
    if (src.startsWith('<!--', lt)) { const e = src.indexOf('-->', lt); if (e < 0) throw new Error('Bad XML comment'); i = e + 3; continue; }
    if (src.startsWith('<![CDATA[', lt)) { const e = src.indexOf(']]>', lt); if (e < 0) throw new Error('Bad CDATA'); st[st.length - 1].text += src.slice(lt + 9, e); i = e + 3; continue; }
    if (src[lt + 1] === '?' || src[lt + 1] === '!') { const e = src.indexOf('>', lt); if (e < 0) throw new Error('Bad XML'); i = e + 1; continue; }
    const gt = src.indexOf('>', lt); if (gt < 0) throw new Error('Bad XML: tag not closed');
    let body = src.slice(lt + 1, gt);
    if (body[0] === '/') { const nm = body.slice(1).trim(); const top = st.pop(); if (!top || top.name !== nm || !st.length) throw new Error('Bad XML: </' + nm + '> does not match'); i = gt + 1; continue; }
    const self = body.endsWith('/'); if (self) body = body.slice(0, -1);
    const m = /^([^\s/>]+)/.exec(body); if (!m) throw new Error('Bad XML tag');
    const el = { name: m[1].replace(/^.*:/, ''), attrs: {}, kids: [], text: '' }; const re = /([^\s=]+)\s*=\s*("([^"]*)"|'([^']*)')/g; let a;
    while ((a = re.exec(body.slice(m[1].length)))) el.attrs[a[1].replace(/^.*:/, '')] = unent(a[3] != null ? a[3] : a[4]);
    if (++n > 30000) throw new Error('XML has too many elements'); if (st.length > 400) throw new Error('XML is nested too deep');
    st[st.length - 1].kids.push(el); if (!self) st.push(el); i = gt + 1;
  }
  if (st.length !== 1) throw new Error('Bad XML: <' + st[st.length - 1].name + '> not closed');
  const x = root.kids.find(k => k.name === 'xml'); if (!x) throw new Error('Not a bot XML (no <xml> root)'); return x;
}
function toBlock(el) {
  const b = { type: el.attrs.type || '', id: el.attrs.id || '', shadow: el.name === 'shadow', disabled: el.attrs.disabled === 'true', fields: {}, fid: {}, values: {}, stm: {}, next: null, mut: null, args: [] };
  for (const k of el.kids) {
    if (k.name === 'field') { b.fields[k.attrs.name] = k.text; if (k.attrs.id) b.fid[k.attrs.name] = k.attrs.id; }
    else if (k.name === 'value') { const blk = k.kids.find(z => z.name === 'block'), sh = k.kids.find(z => z.name === 'shadow'); const t = blk || sh; if (t) b.values[k.attrs.name] = toBlock(t); }
    else if (k.name === 'statement') { const blk = k.kids.find(z => z.name === 'block'); if (blk) b.stm[k.attrs.name] = toBlock(blk); }
    else if (k.name === 'next') { const blk = k.kids.find(z => z.name === 'block'); if (blk) b.next = toBlock(blk); }
    else if (k.name === 'mutation') { b.mut = k.attrs; b.args = k.kids.filter(z => z.name === 'arg').map(z => z.attrs.name); }
  }
  return b;
}
function* walk(b) { if (!b) return; yield b; for (const v of Object.values(b.values)) yield* walk(v); for (const s of Object.values(b.stm)) yield* walk(s); yield* walk(b.next); }

/* ---------- what we support ---------- */
const TRADE = {
  risefall: ['CALL', 'PUT'], risefallequals: ['CALLE', 'PUTE'], higherlower: ['CALL', 'PUT'],
  evenodd: ['DIGITEVEN', 'DIGITODD'], overunder: ['DIGITOVER', 'DIGITUNDER'], matchesdiffers: ['DIGITMATCH', 'DIGITDIFF'],
};
const SUPPORTED = new Set(('trade_definition trade_definition_market trade_definition_tradetype trade_definition_contracttype trade_definition_candleinterval ' +
  'trade_definition_restartbuysell trade_definition_restartonerror trade_definition_tradeoptions before_purchase purchase ask_price payout during_purchase check_sell ' +
  'sell_at_market sell_price after_purchase contract_check_result read_details trade_again tick_analysis tick last_digit ticks lastDigitList check_direction ' +
  'get_ohlc ohlc ohlc_values read_ohlc read_ohlc_obj is_candle_black ohlc_values_in_list sma_statement smaa_statement ema_statement emaa_statement rsi_statement ' +
  'rsia_statement bb_statement bba_statement macda_statement input_list period fast_ema_period slow_ema_period signal_ema_period std_dev_multiplier_up ' +
  'std_dev_multiplier_down balance total_profit total_runs notify epoch timeout block_holder controls_if logic_compare logic_operation logic_negate ' +
  'logic_boolean logic_null logic_ternary math_number math_number_positive math_arithmetic math_single math_round math_trig math_constant math_number_property ' +
  'math_change math_on_list math_modulo math_constrain math_random_int math_random_float text text_join text_statement text_append text_length text_isEmpty ' +
  'text_indexOf text_charAt text_getSubstring text_changeCase text_trim text_print lists_create_with lists_statement lists_repeat lists_length lists_isEmpty ' +
  'lists_indexOf lists_getIndex lists_setIndex lists_getSublist lists_split lists_sort controls_repeat_ext controls_repeat controls_whileUntil controls_for ' +
  'controls_forEach controls_flow_statements variables_get variables_set procedures_defnoreturn procedures_defreturn procedures_callnoreturn ' +
  'procedures_callreturn procedures_ifreturn').split(/\s+/));

/** Read + check a bot. Returns { ok, errors, unknown, info, prog }. Never throws for a bad bot, only reports. */
function compile(xmlText) {
  const out = { ok: false, errors: [], unknown: [], info: null, prog: null };
  let x; try { x = parseXml(xmlText); } catch (e) { out.errors.push(e.message); return out; }
  const vars = {}; const vEl = x.kids.find(k => k.name === 'variables'); if (vEl) for (const v of vEl.kids) if (v.name === 'variable') vars[v.attrs.id || v.text] = v.text;
  const tops = x.kids.filter(k => k.name === 'block').map(toBlock).filter(b => !b.disabled);
  const unk = new Set(); for (const t of tops) for (const b of walk(t)) if (!b.disabled && !SUPPORTED.has(b.type)) unk.add(b.type || '(no type)');
  out.unknown = [...unk].sort();
  const one = ty => tops.filter(b => b.type === ty);
  const td = one('trade_definition'), bp = one('before_purchase'), dp = one('during_purchase'), ap = one('after_purchase'), ta = one('tick_analysis');
  if (td.length !== 1) out.errors.push(td.length ? 'Only one “Define your trade contract” block is allowed' : 'Missing the “Define your trade contract” block');
  if (bp.length !== 1) out.errors.push(bp.length ? 'Only one “Purchase conditions” block is allowed' : 'Missing the “Purchase conditions” block');
  if (dp.length > 1 || ap.length > 1) out.errors.push('Only one “Sell conditions” and one “Restart trading conditions” block are allowed');
  const procs = {}; for (const b of tops) if (b.type === 'procedures_defnoreturn' || b.type === 'procedures_defreturn') { const nm = b.fields.NAME; if (nm) procs[nm] = b; }
  const info = { symbol: '', tradetype: '', category: '', types: [], interval: 60, restart_on_error: false };
  if (td.length === 1) {
    const kids = []; for (let k = td[0].stm.TRADE_OPTIONS; k; k = k.next) kids.push(k);
    const f = ty => kids.find(k => k.type === ty) || null;
    const mk = f('trade_definition_market'), tt = f('trade_definition_tradetype'), ct = f('trade_definition_contracttype'), ci = f('trade_definition_candleinterval'), roe = f('trade_definition_restartonerror');
    info.symbol = (mk && mk.fields.SYMBOL_LIST) || ''; info.tradetype = (tt && tt.fields.TRADETYPE_LIST) || ''; info.category = (tt && tt.fields.TRADETYPECAT_LIST) || '';
    const both = TRADE[info.tradetype]; const sel = (ct && ct.fields.TYPE_LIST) || 'both';
    info.types = !both ? [] : sel === 'both' ? both.slice() : both.includes(sel) ? [sel] : [];
    const iv = +((ci && ci.fields.CANDLEINTERVAL_LIST) || 60); info.interval = iv > 0 ? iv : 60;
    const rb = roe && (roe.values.RESTARTONERROR || null); info.restart_on_error = !!(rb ? rb.fields.BOOL === 'TRUE' : roe && roe.fields.RESTARTONERROR === 'TRUE');
    if (!info.symbol) out.errors.push('Pick a market (symbol) in the trade contract block');
    if (!both) out.errors.push(`Trade type “${info.tradetype || '—'}” is not supported yet (Rise/Fall, Higher/Lower, Even/Odd, Over/Under, Matches/Differs are)`);
    else if (!info.types.length) out.errors.push('Contract type does not match the trade type');
    let to = null; for (const b of walk(td[0].stm.SUBMARKET)) if (b.type === 'trade_definition_tradeoptions') { to = b; break; }
    if (!to) out.errors.push('Missing the trade options block (duration and stake)');
  }
  if (bp.length === 1) { let has = false; for (const b of walk(bp[0])) if (b.type === 'purchase') has = true; if (!has) out.errors.push('“Purchase conditions” has no Purchase block'); }
  if (out.unknown.length) out.errors.unshift('Not supported yet: ' + out.unknown.join(', '));
  out.info = info; out.ok = !out.errors.length;
  out.prog = { vars, tops, td: td[0] || null, bp: bp[0] || null, dp: dp[0] || null, ap: ap[0] || null, ta, procs, info };
  return out;
}

/* ---------- indicators (same maths as Deriv's binary-indicators) ---------- */
const avg = a => a.reduce((s, v) => s + v, 0) / (a.length || 1);
const sd = a => { const m = avg(a); return Math.sqrt(avg(a.map(v => (v - m) * (v - m)))); };
function smaA(d, p) { const o = []; for (let i = p - 1; i < d.length; i++) o.push(avg(d.slice(i - p + 1, i + 1))); return o; }
function emaA(d, p) { if (d.length < p) return []; const k = 2 / (p + 1); let e = avg(d.slice(0, p)); const o = [e]; for (let i = p; i < d.length; i++) { e = (d[i] - e) * k + e; o.push(e); } return o; }
function rsiA(d, p) { if (d.length <= p) return []; let g = 0, l = 0; for (let i = 1; i <= p; i++) { const c = d[i] - d[i - 1]; if (c > 0) g += c; else l -= c; } g /= p; l /= p; const r = x => l === 0 ? 100 : 100 - 100 / (1 + x); const o = [r(g / l)];
  for (let i = p + 1; i < d.length; i++) { const c = d[i] - d[i - 1]; g = (g * (p - 1) + Math.max(c, 0)) / p; l = (l * (p - 1) + Math.max(-c, 0)) / p; o.push(r(g / l)); } return o; }
function bbA(d, p, up, dn) { const o = []; for (let i = p - 1; i < d.length; i++) { const w = d.slice(i - p + 1, i + 1), m = avg(w), s = sd(w); o.push([m, m + up * s, m - dn * s]); } return o; }
function macdA(d, f, s, g) { const ef = emaA(d, f), es = emaA(d, s); const n = Math.min(ef.length, es.length); const m = []; for (let i = 0; i < n; i++) m.push(ef[ef.length - n + i] - es[es.length - n + i]); const sg = emaA(m, g); const k = Math.min(m.length, sg.length); const o = [];
  for (let i = 0; i < k; i++) { const mv = m[m.length - k + i], sv = sg[sg.length - k + i]; o.push([mv - sv, mv, sv]); } return o; }
const last = a => a.length ? a[a.length - 1] : NaN;

/* ---------- runtime ---------- */
class Halt extends Error { constructor(m) { super(m); this.halt = true; } }
class Flow { constructor(k) { this.k = k; } }
class Ret { constructor(v) { this.v = v; } }
const num = v => { const n = +v; return isFinite(n) ? n : (v === true ? 1 : 0); };
const str = v => v == null ? '' : Array.isArray(v) ? v.join(',') : typeof v === 'object' ? JSON.stringify(v) : String(v);
const BUDGET = 200000;

/** host: { ticks(), pip(), candles(interval)->Promise<[{open,high,low,close,epoch}]>, balance(), quote(type)->Promise<{ask,payout}>, notify(level,msg), log(msg), sleep(ms)->Promise<bool alive> } */
class Runtime {
  constructor(prog, host) { this.p = prog; this.h = host; this.v = {}; this.scope = null; this.steps = 0; this.runs = 0; this.profit = 0; this.ctr = null; this.live = null; this.opts = null; this.sig = null;
    for (const nm of Object.values(prog.vars)) this.v[nm] = null; }
  varName(b, f) { const id = b.fid[f]; return (id && this.p.vars[id]) || b.fields[f] || ''; }
  getVar(n) { if (this.scope && Object.prototype.hasOwnProperty.call(this.scope, n)) return this.scope[n]; return this.v[n] === undefined ? null : this.v[n]; }
  setVar(n, x) { if (this.scope && Object.prototype.hasOwnProperty.call(this.scope, n)) this.scope[n] = x; else this.v[n] = x; }
  tick() { if (++this.steps > BUDGET) throw new Halt('A loop ran too long (over ' + BUDGET + ' steps in one go)'); }
  async val(b, name, dft) { const x = b.values[name]; if (!x) return dft === undefined ? null : dft; return this.expr(x); }
  async run(b) { for (; b; b = b.next) { if (b.disabled) continue; this.tick(); const r = await this.stmt(b); if (r) return r; } return null; }
  async event(stack, sig) { this.steps = 0; this.sig = sig || {}; const r = await this.run(stack); return r; }
  childOf(b, ty) { for (let k = b.stm.STATEMENT; k; k = k.next) if (k.type === ty) return k; return null; }
  async indIn(b) { const il = this.childOf(b, 'input_list'), pe = this.childOf(b, 'period'); const list = il ? await this.val(il, 'INPUT_LIST', []) : []; const p = pe ? Math.round(num(await this.val(pe, 'PERIOD', 10))) : 10;
    return { d: (Array.isArray(list) ? list : []).map(num), p: Math.max(1, Math.min(p, 5000)) }; }
  async stmt(b) {
    const T = b.type, F = b.fields;
    switch (T) {
      case 'controls_if': { const n = b.mut ? +b.mut.elseif || 0 : 0; for (let i = 0; i <= n; i++) if (await this.val(b, 'IF' + i, false)) return this.run(b.stm['DO' + i]); if (b.mut && +b.mut.else) return this.run(b.stm.ELSE); return null; }
      case 'variables_set': this.setVar(this.varName(b, 'VAR'), await this.val(b, 'VALUE')); return null;
      case 'math_change': { const n = this.varName(b, 'VAR'); this.setVar(n, num(this.getVar(n)) + num(await this.val(b, 'DELTA', 1))); return null; }
      case 'text_append': { const n = this.varName(b, 'VAR'); this.setVar(n, str(this.getVar(n)) + str(await this.val(b, 'TEXT', ''))); return null; }
      case 'text_join': { if (!('VARIABLE' in F)) return null; let s = ''; for (let k = b.stm.STACK; k; k = k.next) if (k.type === 'text_statement') s += str(await this.val(k, 'TEXT', '')); this.setVar(this.varName(b, 'VARIABLE'), s); return null; }
      case 'lists_create_with': { if (!('VARIABLE' in F)) return null; const a = []; for (let k = b.stm.STACK; k; k = k.next) if (k.type === 'lists_statement') a.push(await this.val(k, 'VALUE')); this.setVar(this.varName(b, 'VARIABLE'), a); return null; }
      case 'text_statement': case 'lists_statement': case 'input_list': case 'period': case 'fast_ema_period': case 'slow_ema_period': case 'signal_ema_period': case 'std_dev_multiplier_up': case 'std_dev_multiplier_down': case 'block_holder': return null;
      case 'text_print': this.h.log(str(await this.val(b, 'TEXT', ''))); return null;
      case 'notify': this.h.notify(F.NOTIFICATION_TYPE || 'info', str(await this.val(b, 'MESSAGE', ''))); return null;
      case 'controls_repeat_ext': case 'controls_repeat': { const n = Math.min(1e6, Math.round(num(T === 'controls_repeat' ? F.TIMES : await this.val(b, 'TIMES', 0)))); for (let i = 0; i < n; i++) { this.tick(); const r = await this.run(b.stm.DO); if (r instanceof Flow && r.k === 'BREAK') break; if (r instanceof Flow && r.k === 'CONTINUE') continue; if (r) return r; } return null; }
      case 'controls_whileUntil': { const until = F.MODE === 'UNTIL'; while (true) { this.tick(); const c = !!(await this.val(b, 'BOOL', false)); if (until ? c : !c) break; const r = await this.run(b.stm.DO); if (r instanceof Flow && r.k === 'BREAK') break; if (r instanceof Flow && r.k === 'CONTINUE') continue; if (r) return r; } return null; }
      case 'controls_for': { const n = this.varName(b, 'VAR'); const a = num(await this.val(b, 'FROM', 1)), z = num(await this.val(b, 'TO', 10)); let by = Math.abs(num(await this.val(b, 'BY', 1))) || 1; if (a > z) by = -by;
        for (let i = a; by > 0 ? i <= z : i >= z; i += by) { this.tick(); this.setVar(n, i); const r = await this.run(b.stm.DO); if (r instanceof Flow && r.k === 'BREAK') break; if (r instanceof Flow && r.k === 'CONTINUE') continue; if (r) return r; } return null; }
      case 'controls_forEach': { const n = this.varName(b, 'VAR'); const l = await this.val(b, 'LIST', []); for (const x of (Array.isArray(l) ? l.slice() : [])) { this.tick(); this.setVar(n, x); const r = await this.run(b.stm.DO); if (r instanceof Flow && r.k === 'BREAK') break; if (r instanceof Flow && r.k === 'CONTINUE') continue; if (r) return r; } return null; }
      case 'controls_flow_statements': return new Flow(F.FLOW === 'BREAK' ? 'BREAK' : 'CONTINUE');
      case 'procedures_callnoreturn': { const r = await this.call(b); return r instanceof Flow && r.k === 'END' ? r : null; }
      case 'procedures_ifreturn': if (await this.val(b, 'CONDITION', false)) return new Ret(b.mut && +b.mut.value === 0 ? null : await this.val(b, 'VALUE')); return null;
      case 'lists_setIndex': { const l = await this.val(b, 'LIST', []); if (!Array.isArray(l)) return null; const i = await this.idx(b, l, 'WHERE', 'AT'); const to = await this.val(b, 'TO'); if (F.MODE === 'INSERT') l.splice(i, 0, to); else if (i >= 0 && i < l.length) l[i] = to; return null; }
      case 'lists_getIndex': await this.expr(b); return null;
      case 'timeout': { const s = Math.max(0, Math.min(600, num(await this.val(b, 'SECONDS', 1)))); if (!(await this.h.sleep(s * 1000))) throw new Halt('Stopped'); return this.run(b.stm.TIMEOUTSTACK); }
      case 'sma_statement': case 'ema_statement': case 'rsi_statement': case 'smaa_statement': case 'emaa_statement': case 'rsia_statement': {
        const { d, p } = await this.indIn(b); const fn = T[0] === 's' ? smaA : T[0] === 'e' ? emaA : rsiA; const a = fn(d, p); this.setVar(this.varName(b, 'VARIABLE'), /^(smaa|emaa|rsia)_/.test(T) ? a : (a.length ? last(a) : 0)); return null; }
      case 'bb_statement': case 'bba_statement': { const { d, p } = await this.indIn(b); const u = this.childOf(b, 'std_dev_multiplier_up'), dn = this.childOf(b, 'std_dev_multiplier_down'); const ix = +F.BBRESULT_LIST || 0;
        const a = bbA(d, p, u ? num(await this.val(u, 'UPMULTIPLIER', 2)) : 2, dn ? num(await this.val(dn, 'DOWNMULTIPLIER', 2)) : 2).map(r => r[ix]); this.setVar(this.varName(b, 'VARIABLE'), T === 'bba_statement' ? a : (a.length ? last(a) : 0)); return null; }
      case 'macda_statement': { const il = this.childOf(b, 'input_list'); const d = (il ? await this.val(il, 'INPUT_LIST', []) : []).map(num); const g = async (ty, nm, df) => { const k = this.childOf(b, ty); return k ? Math.max(1, Math.round(num(await this.val(k, nm, df)))) : df; };
        const a = macdA(d, await g('fast_ema_period', 'FAST_EMA_PERIOD', 12), await g('slow_ema_period', 'SLOW_EMA_PERIOD', 26), await g('signal_ema_period', 'SIGNAL_EMA_PERIOD', 9)).map(r => r[+F.MACDFIELDS_LIST || 0]); this.setVar(this.varName(b, 'VARIABLE'), a); return null; }
      case 'purchase': { const ty = F.PURCHASE_LIST; if (!this.p.info.types.includes(ty)) throw new Halt(`Purchase ${ty} is not allowed by the contract type`); this.sig.purchase = ty; return new Flow('END'); }
      case 'sell_at_market': if (this.sig.during) this.sig.sell = true; return null;
      case 'trade_again': if (this.sig.after) this.sig.again = true; return new Flow('END');
      case 'trade_definition_tradeoptions': {
        const o = { duration: num(await this.val(b, 'DURATION', 1)), unit: F.DURATIONTYPE_LIST || 't', amount: Math.round(num(await this.val(b, 'AMOUNT', 0)) * 100) / 100 };
        if (b.values.PREDICTION && (!b.mut || b.mut.has_prediction !== 'false')) o.prediction = Math.round(num(await this.val(b, 'PREDICTION', 0)));
        const bar = async (nm, tf) => { const v = await this.val(b, nm); if (v == null) return undefined; const ty = F[tf] || '+'; return ty === 'absolute' ? String(num(v)) : (ty === '-' ? '-' : '+') + Math.abs(num(v)); };
        if (b.values.BARRIER && (!b.mut || b.mut.has_first_barrier !== 'false')) o.barrier = await bar('BARRIER', 'BARRIERTYPE_LIST');
        this.opts = o; return null; }
      default: if (/^procedures_def/.test(T)) return null; await this.expr(b); return null;
    }
  }
  async idx(b, l, wf, af) { const w = b.fields[wf] || 'FROM_START'; if (w === 'FIRST') return 0; if (w === 'LAST') return l.length - 1; if (w === 'RANDOM') return Math.floor(Math.random() * l.length); const at = Math.round(num(await this.val(b, af, 1))); return w === 'FROM_END' ? l.length - at : at - 1; }
  async call(b) { const nm = b.mut && b.mut.name; const d = this.p.procs[nm]; if (!d) throw new Halt(`Function “${nm}” is missing`);
    this.depth = (this.depth || 0) + 1; if (this.depth > 60) { this.depth--; throw new Halt('Functions call themselves too deep'); }
    const sc = {}; for (let i = 0; i < d.args.length; i++) sc[d.args[i]] = await this.val(b, 'ARG' + i);
    const prev = this.scope; this.scope = sc;
    try { const r = await this.run(d.stm.STACK); if (r instanceof Ret) return r.v; if (r instanceof Flow && r.k === 'END') return r; return d.type === 'procedures_defreturn' ? await this.val(d, 'RETURN') : null; }
    finally { this.scope = prev; this.depth--; } }
  async candles(b) { const iv = b.fields.CANDLEINTERVAL_LIST; return this.h.candles(iv && iv !== 'default' ? +iv : this.p.info.interval); }
  async expr(b) {
    this.tick(); const T = b.type, F = b.fields;
    switch (T) {
      case 'math_number': case 'math_number_positive': return num(F.NUM);
      case 'text': return F.TEXT == null ? '' : F.TEXT;
      case 'logic_boolean': return F.BOOL === 'TRUE';
      case 'logic_null': return null;
      case 'variables_get': return this.getVar(this.varName(b, 'VAR'));
      case 'logic_compare': { const a = await this.val(b, 'A'), c = await this.val(b, 'B'); const eq = (x, y) => (typeof x === 'number' || typeof y === 'number') && x !== null && y !== null && x !== '' && y !== '' ? num(x) === num(y) : str(x) === str(y);
        switch (F.OP) { case 'EQ': return eq(a, c); case 'NEQ': return !eq(a, c); case 'LT': return num(a) < num(c); case 'LTE': return num(a) <= num(c); case 'GT': return num(a) > num(c); case 'GTE': return num(a) >= num(c); } return false; }
      case 'logic_operation': { const a = !!(await this.val(b, 'A', false)); if (F.OP === 'OR') return a || !!(await this.val(b, 'B', false)); return a && !!(await this.val(b, 'B', false)); }
      case 'logic_negate': return !(await this.val(b, 'BOOL', false));
      case 'logic_ternary': return (await this.val(b, 'IF', false)) ? this.val(b, 'THEN') : this.val(b, 'ELSE');
      case 'math_arithmetic': { const a = num(await this.val(b, 'A', 0)), c = num(await this.val(b, 'B', 0)); switch (F.OP) { case 'ADD': return a + c; case 'MINUS': return a - c; case 'MULTIPLY': return a * c; case 'DIVIDE': return c === 0 ? 0 : a / c; case 'POWER': return Math.pow(a, c); } return 0; }
      case 'math_single': { const a = num(await this.val(b, 'NUM', 0)); switch (F.OP) { case 'ROOT': return Math.sqrt(a); case 'ABS': return Math.abs(a); case 'NEG': return -a; case 'LN': return Math.log(a); case 'LOG10': return Math.log10(a); case 'EXP': return Math.exp(a); case 'POW10': return Math.pow(10, a); } return a; }
      case 'math_round': { const a = num(await this.val(b, 'NUM', 0)); return F.OP === 'ROUNDUP' ? Math.ceil(a) : F.OP === 'ROUNDDOWN' ? Math.floor(a) : Math.round(a); }
      case 'math_trig': { const a = num(await this.val(b, 'NUM', 0)), r = a * Math.PI / 180; switch (F.OP) { case 'SIN': return Math.sin(r); case 'COS': return Math.cos(r); case 'TAN': return Math.tan(r); case 'ASIN': return Math.asin(a) * 180 / Math.PI; case 'ACOS': return Math.acos(a) * 180 / Math.PI; case 'ATAN': return Math.atan(a) * 180 / Math.PI; } return 0; }
      case 'math_constant': return { PI: Math.PI, E: Math.E, GOLDEN_RATIO: (1 + Math.sqrt(5)) / 2, SQRT2: Math.SQRT2, SQRT1_2: Math.SQRT1_2, INFINITY: Infinity }[F.CONSTANT] || 0;
      case 'math_number_property': { const a = num(await this.val(b, 'NUMBER_TO_CHECK', 0)); switch (F.PROPERTY) { case 'EVEN': return a % 2 === 0; case 'ODD': return Math.abs(a % 2) === 1; case 'WHOLE': return a % 1 === 0; case 'POSITIVE': return a > 0; case 'NEGATIVE': return a < 0;
        case 'DIVISIBLE_BY': { const d = num(await this.val(b, 'DIVISOR', 1)); return d !== 0 && a % d === 0; } case 'PRIME': { if (a < 2 || a % 1) return false; for (let i = 2; i * i <= a; i++) if (a % i === 0) return false; return true; } } return false; }
      case 'math_on_list': { const l = (await this.val(b, 'LIST', [])) || []; const a = (Array.isArray(l) ? l : []).map(num); if (!a.length) return 0; switch (F.OPERATION || F.OP) {
        case 'SUM': return a.reduce((s, v) => s + v, 0); case 'MIN': return Math.min(...a); case 'MAX': return Math.max(...a); case 'AVERAGE': return avg(a); case 'MEDIAN': { const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
        case 'MODE': { const c = {}; let best = a[0], bc = 0; for (const v of a) { c[v] = (c[v] || 0) + 1; if (c[v] > bc) { bc = c[v]; best = v; } } return best; } case 'STD_DEV': return sd(a); case 'RANDOM': return a[Math.floor(Math.random() * a.length)]; } return 0; }
      case 'math_modulo': { const a = num(await this.val(b, 'DIVIDEND', 0)), d = num(await this.val(b, 'DIVISOR', 1)); return d === 0 ? 0 : a % d; }
      case 'math_constrain': return Math.min(Math.max(num(await this.val(b, 'VALUE', 0)), num(await this.val(b, 'LOW', 0))), num(await this.val(b, 'HIGH', 0)));
      case 'math_random_int': { let a = Math.round(num(await this.val(b, 'FROM', 1))), z = Math.round(num(await this.val(b, 'TO', 100))); if (a > z) [a, z] = [z, a]; return a + Math.floor(Math.random() * (z - a + 1)); }
      case 'math_random_float': return Math.random();
      case 'text_length': { const v = await this.val(b, 'VALUE', ''); return Array.isArray(v) ? v.length : str(v).length; }
      case 'text_isEmpty': return !str(await this.val(b, 'VALUE', '')).length;
      case 'text_indexOf': { const s = str(await this.val(b, 'VALUE', '')), f = str(await this.val(b, 'FIND', '')); return (F.END === 'LAST' ? s.lastIndexOf(f) : s.indexOf(f)) + 1; }
      case 'text_charAt': { const s = str(await this.val(b, 'VALUE', '')); const w = F.WHERE || 'FROM_START'; if (w === 'RANDOM') return s.charAt(Math.floor(Math.random() * s.length)); if (w === 'FIRST') return s.charAt(0); if (w === 'LAST') return s.charAt(s.length - 1); const at = Math.round(num(await this.val(b, 'AT', 1))); return s.charAt(w === 'FROM_END' ? s.length - at : at - 1); }
      case 'text_getSubstring': { const s = str(await this.val(b, 'STRING', '')); const p = async (w, af, end) => { w = w || 'FROM_START'; if (w === 'FIRST') return 0; if (w === 'LAST') return s.length - 1; const at = Math.round(num(await this.val(b, af, 1))); return w === 'FROM_END' ? s.length - at : at - 1; };
        return s.slice(await p(F.WHERE1, 'AT1'), (await p(F.WHERE2, 'AT2')) + 1); }
      case 'text_changeCase': { const s = str(await this.val(b, 'TEXT', '')); return F.CASE === 'UPPERCASE' ? s.toUpperCase() : F.CASE === 'LOWERCASE' ? s.toLowerCase() : s.replace(/\S+/g, w => w[0].toUpperCase() + w.slice(1).toLowerCase()); }
      case 'text_trim': { const s = str(await this.val(b, 'TEXT', '')); return F.MODE === 'LEFT' ? s.replace(/^\s+/, '') : F.MODE === 'RIGHT' ? s.replace(/\s+$/, '') : s.trim(); }
      case 'lists_repeat': { const it = await this.val(b, 'ITEM'), n = Math.max(0, Math.min(100000, Math.round(num(await this.val(b, 'NUM', 0))))); return Array.from({ length: n }, () => it); }
      case 'lists_length': { const l = await this.val(b, 'VALUE', []); return Array.isArray(l) ? l.length : str(l).length; }
      case 'lists_isEmpty': { const l = await this.val(b, 'VALUE', []); return !(Array.isArray(l) ? l.length : str(l).length); }
      case 'lists_indexOf': { const l = await this.val(b, 'VALUE', []), f = await this.val(b, 'FIND'); if (!Array.isArray(l)) return 0; const i = F.END === 'LAST' ? l.map(str).lastIndexOf(str(f)) : l.map(str).indexOf(str(f)); return i + 1; }
      case 'lists_getIndex': { const l = await this.val(b, 'VALUE', []); if (!Array.isArray(l)) return null; const i = await this.idx(b, l, 'WHERE', 'AT'); const v = l[i]; if (F.MODE === 'GET_REMOVE' || F.MODE === 'REMOVE') { if (i >= 0 && i < l.length) l.splice(i, 1); } return v === undefined ? null : v; }
      case 'lists_getSublist': { const l = await this.val(b, 'LIST', []); if (!Array.isArray(l)) return []; const p = async (w, af) => { w = w || 'FROM_START'; if (w === 'FIRST') return 0; if (w === 'LAST') return l.length - 1; const at = Math.round(num(await this.val(b, af, 1))); return w === 'FROM_END' ? l.length - at : at - 1; };
        return l.slice(await p(F.WHERE1, 'AT1'), (await p(F.WHERE2, 'AT2')) + 1); }
      case 'lists_split': { const inp = await this.val(b, 'INPUT', ''), d = str(await this.val(b, 'DELIM', ',')); return F.MODE === 'JOIN' ? (Array.isArray(inp) ? inp.map(str).join(d) : str(inp)) : str(inp).split(d); }
      case 'lists_sort': { const l = await this.val(b, 'LIST', []); if (!Array.isArray(l)) return []; const dir = +F.DIRECTION || 1, ty = F.TYPE || 'NUMERIC'; const c = ty === 'NUMERIC' ? (x, y) => num(x) - num(y) : ty === 'IGNORE_CASE' ? (x, y) => str(x).toLowerCase() < str(y).toLowerCase() ? -1 : str(x).toLowerCase() > str(y).toLowerCase() ? 1 : 0 : (x, y) => str(x) < str(y) ? -1 : str(x) > str(y) ? 1 : 0; return l.slice().sort((x, y) => c(x, y) * dir); }
      case 'text_join': { const n = b.mut ? +b.mut.items || 0 : 0; let s = ''; for (let i = 0; i < n; i++) s += str(await this.val(b, 'ADD' + i, '')); return s; }
      case 'lists_create_with': { const n = b.mut ? +b.mut.items || 0 : 0; const a = []; for (let i = 0; i < n; i++) a.push(await this.val(b, 'ADD' + i)); return a; }
      case 'procedures_callreturn': { const r = await this.call(b); return r instanceof Flow ? null : r; }
      /* Deriv */
      case 'tick': return last(this.h.ticks());
      case 'ticks': return this.h.ticks().slice();
      case 'last_digit': return digitOf(last(this.h.ticks()), this.h.pip());
      case 'lastDigitList': { const pp = this.h.pip(); return this.h.ticks().map(x => digitOf(x, pp)); }
      case 'check_direction': { const t = this.h.ticks(); if (t.length < 2) return false; const d = t[t.length - 1] - t[t.length - 2]; return F.CHECK_DIRECTION === 'rise' ? d > 0 : F.CHECK_DIRECTION === 'fall' ? d < 0 : d === 0; }
      case 'ohlc': return (await this.candles(b)).slice();
      case 'ohlc_values': { const f = F.OHLCFIELD_LIST || 'close'; return (await this.candles(b)).map(c => +c[f]); }
      case 'get_ohlc': { const c = await this.candles(b); const i = Math.round(num(await this.val(b, 'CANDLEINDEX', 1))); return c[c.length - i] || null; }
      case 'read_ohlc': { const c = await this.candles(b); const i = Math.round(num(await this.val(b, 'CANDLEINDEX', 1))); const k = c[c.length - i]; return k ? +k[F.OHLCFIELD_LIST || 'close'] : 0; }
      case 'read_ohlc_obj': { const k = await this.val(b, 'OHLCOBJ'); return k && typeof k === 'object' ? +k[F.OHLCFIELD_LIST || 'close'] : 0; }
      case 'is_candle_black': { const k = await this.val(b, 'OHLCOBJ'); return !!(k && typeof k === 'object' && +k.close < +k.open); }
      case 'ohlc_values_in_list': { const l = await this.val(b, 'OHLCLIST', []); return (Array.isArray(l) ? l : []).map(k => k && typeof k === 'object' ? +k[F.OHLCFIELD_LIST || 'close'] : 0); }
      case 'balance': { const v = this.h.balance(); return F.BALANCE_TYPE === 'STR' ? (v == null ? '' : (+v).toFixed(2)) : num(v); }
      case 'total_profit': return Math.round(this.profit * 100) / 100;
      case 'total_runs': return this.runs;
      case 'epoch': return Math.floor(Date.now() / 1000);
      case 'ask_price': case 'payout': { const q = await this.h.quote(F.PURCHASE_LIST, this.opts); return q ? (T === 'ask_price' ? q.ask : q.payout) : 0; }
      case 'check_sell': return !!(this.sig.during && this.live && this.live.sellable);
      case 'sell_price': return this.live ? num(this.live.profit) : 0;
      case 'contract_check_result': return !!(this.ctr && this.ctr.result === F.CHECK_RESULT);
      case 'read_details': { const c = this.ctr || {}; switch (String(F.DETAIL_INDEX)) { case '1': return c.id || ''; case '2': return num(c.buy_price); case '3': return num(c.payout); case '4': return num(c.profit); case '5': return c.contract_type || '';
        case '6': return num(c.entry_time); case '7': return num(c.entry_spot); case '8': return num(c.exit_time); case '9': return num(c.exit_spot); case '10': return c.barrier == null ? '' : c.barrier; case '11': return c.result || ''; } return ''; }
      default: throw new Halt(`Block “${T}” cannot be used here`);
    }
  }
}
function digitOf(x, pip) { if (!isFinite(x)) return 0; const s = (+x).toFixed(pip == null ? 2 : pip); return +s[s.length - 1]; }

/* ---------- guards (the bot cannot change these) ---------- */
const GUARD_DEF = { max_stake: 5, day_sl: 20, day_tp: 20, max_consec: 8, min_gap_s: 2, per_hour: 300 };
function coerceGuards(g) { const o = Object.assign({}, GUARD_DEF); for (const k of Object.keys(GUARD_DEF)) if (g && g[k] != null && g[k] !== '') o[k] = +g[k]; return o; }
function validateGuards(g) { const e = [], r = (k, a, b, nm) => { if (!(g[k] >= a && g[k] <= b)) e.push(`${nm} must be ${a}–${b}`); };
  r('max_stake', 0.35, 1000, 'Max stake'); r('day_sl', 0.5, 100000, 'Daily stop'); r('day_tp', 0.5, 100000, 'Daily target'); r('max_consec', 1, 50, 'Max losses in a row'); r('min_gap_s', 1, 3600, 'Seconds between buys'); r('per_hour', 1, 1800, 'Buys per hour'); return e; }

window.BLEngine = { parseXml, compile, Runtime, Halt, Flow, SUPPORTED, TRADE, GUARD_DEF, coerceGuards, validateGuards, digitOf, ind: { smaA, emaA, rsiA, bbA, macdA } };
})();
