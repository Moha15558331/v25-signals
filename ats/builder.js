/* ATS Bot Builder (v4.30.0): a Deriv Bot style block editor. Bots are saved per user on the server and run there.
 * Blockly is loaded on first open from a pinned CDN build. Block types and fields follow Deriv Bot (DBot) so its XML files import. */
(() => {
'use strict';
const A = () => window.ATSApp, R = () => window.ATSRemote;
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const money = (x, s) => A() ? A().money(x, s) : '$' + (+x || 0).toFixed(2);
const toast = o => A() && A().toast(o);
const CDN = ['https://cdn.jsdelivr.net/npm/blockly@11.2.2/', 'https://unpkg.com/blockly@11.2.2/'];
const LS_CUR = 'ats.builder.cur';
let mounted = false, loading = null, ws = null, bots = [], cur = null, dirty = false, unknown = [], guards = null, mode = 'demo', logOpen = false, limOpen = false, lastSig = '', suppress = false;

/* ---------- page ---------- */
const IC = {
  run: '<svg viewBox="0 0 24 24"><path d="M7 5l12 7-12 7z" fill="currentColor" stroke="none"/></svg>',
  stop: '<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" stroke="none"/></svg>',
  imp: '<svg viewBox="0 0 24 24"><path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19h14"/></svg>',
  exp: '<svg viewBox="0 0 24 24"><path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M5 19h14"/></svg>',
  save: '<svg viewBox="0 0 24 24"><path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  del: '<svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13"/></svg>',
  undo: '<svg viewBox="0 0 24 24"><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>',
  redo: '<svg viewBox="0 0 24 24"><path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/></svg>',
  zin: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.3-4.3M11 8v6M8 11h6"/></svg>',
  zout: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.3-4.3M8 11h6"/></svg>',
  ctr: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/></svg>',
  chev: '<svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>',
  more: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/></svg>',
  arr: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="10" height="5" rx="1.5"/><rect x="4" y="11" width="13" height="4" rx="1.5"/><rect x="4" y="17" width="8" height="3" rx="1.5"/></svg>',
  clr: '<svg viewBox="0 0 24 24"><path d="M4 20h16M7 16l-3-3 9-9 6 6-7 7z"/><path d="M10 7l6 6"/></svg>',
  rst: '<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4"/></svg>',
};
function css() { if ($('bldCss')) return; const s = document.createElement('style'); s.id = 'bldCss'; s.textContent = `
#v-builder .bl-top{display:flex;gap:6px;align-items:center;margin:0 0 8px;flex-wrap:wrap}
#v-builder .bl-top select{flex:1 1 140px;min-width:0;height:34px;border-radius:10px;border:1px solid var(--line2);background:var(--s2);color:var(--tx);padding:0 8px;font:14px var(--font)}
#v-builder .bl-ic{width:34px;height:34px;padding:0;border-radius:10px}
#v-builder .bl-ic svg{width:16px;height:16px}
#v-builder .bl-bar{display:flex;align-items:center;gap:8px;margin:0 0 8px;flex-wrap:wrap}
#v-builder .bl-bar .seg{flex:none;padding:2px}#v-builder .bl-bar .seg button{height:28px;padding:0 12px;font-size:12px}
#v-builder .bl-bar .seg button.on.real{color:var(--gold)}
#v-builder .bl-run{margin-left:auto;height:34px;padding:0 14px;border-radius:10px;font-size:13px}
#v-builder .bl-run.real{background:linear-gradient(180deg,var(--gold),var(--gold2));border-color:var(--gold2);color:#17130a}
#v-builder .bl-wsw{position:relative}
#v-builder .bl-vt{position:absolute;z-index:15;left:var(--vt-l,6px);top:var(--vt-t,46px);display:flex;flex-direction:column;gap:2px;padding:3px;border-radius:11px;background:var(--s1);border:1px solid var(--line);box-shadow:0 2px 10px rgba(0,0,0,.08)}
#v-builder .bl-vt button{width:28px;height:28px;padding:0;border:0;border-radius:8px;background:none;color:var(--tx2);display:grid;place-items:center}#v-builder .bl-vt button:active,#v-builder .bl-vt button:hover{background:var(--s3);color:var(--tx)}
#v-builder .bl-vt button svg{width:15px;height:15px}#v-builder .bl-vt hr{border:0;border-top:1px solid var(--line);margin:2px 4px}#v-builder .bl-vt button.dot{color:var(--acc)}
#v-builder .bl-dr{position:sticky;bottom:calc(var(--tab-h) + var(--sab, 0px));z-index:20;margin-top:8px;background:var(--s1);border:1px solid var(--line2);border-bottom:0;border-radius:14px 14px 0 0;box-shadow:0 -6px 24px rgba(0,0,0,.12);overflow:hidden}
@media (min-width:960px){#v-builder .bl-dr{bottom:0}}
#v-builder .bl-drh{display:flex;align-items:center;gap:4px;height:40px;padding:0 6px;touch-action:none}
#v-builder .bl-chev{width:28px;height:28px;padding:0;border:0;background:none;color:var(--tx2);display:grid;place-items:center;flex:none}#v-builder .bl-chev svg{width:16px;height:16px;transition:transform .2s}#v-builder .bl-dr.open .bl-chev svg{transform:rotate(180deg)}
#v-builder .bl-tabs{display:flex;flex:1;min-width:0;gap:2px}#v-builder .bl-tabs button{flex:1;min-width:0;height:30px;border:0;border-radius:8px;background:none;color:var(--tx2);font:600 12.5px var(--font);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;position:relative}
#v-builder .bl-tabs button.on{color:var(--tx);background:var(--s3)}#v-builder .bl-tabs button i{position:absolute;top:5px;right:6px;width:6px;height:6px;border-radius:50%;background:var(--up)}
#v-builder .bl-drb{border-top:1px solid var(--line);max-height:min(52dvh,460px);display:flex;flex-direction:column}
#v-builder .bl-pane{flex:1;overflow:auto;padding:10px 12px;-webkit-overflow-scrolling:touch;min-height:120px}
#v-builder .bl-drf{display:flex;align-items:center;gap:8px;padding:8px 12px;border-top:1px solid var(--line)}#v-builder .bl-drf .btn{height:30px;padding:0 14px;font-size:12.5px;border-radius:9px}#v-builder .bl-drf small{color:var(--tx3);font-size:11.5px;margin-left:auto;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#v-builder .bl-empty{text-align:center;color:var(--tx2);font-size:13px;padding:14px 10px 6px;line-height:1.5}#v-builder .bl-empty svg{width:30px;height:30px;color:var(--tx3);display:block;margin:0 auto 6px}
#v-builder .bl-steps{display:flex;align-items:flex-start;margin:4px 0 12px}#v-builder .bl-steps div{flex:1;text-align:center;font-size:11px;color:var(--tx3);position:relative}
#v-builder .bl-steps div:before{content:'';display:block;width:10px;height:10px;border-radius:50%;margin:0 auto 5px;background:var(--s3);border:2px solid var(--line2);box-sizing:border-box;position:relative;z-index:1}
#v-builder .bl-steps div:after{content:'';position:absolute;top:4px;left:-50%;width:100%;height:2px;background:var(--line2)}#v-builder .bl-steps div:first-child:after{display:none}
#v-builder .bl-steps div.on{color:var(--tx)}#v-builder .bl-steps div.on:before{background:var(--up);border-color:var(--up)}#v-builder .bl-steps div.on:after{background:var(--up)}#v-builder .bl-steps div.cur:before{box-shadow:0 0 0 4px var(--up-bg)}
#v-builder .bl-sg{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:1px;background:var(--line);border:1px solid var(--line);border-radius:11px;overflow:hidden}
#v-builder .bl-sg div{background:var(--s2);padding:7px 8px;min-width:0}#v-builder .bl-sg span{display:block;font-size:10.5px;color:var(--tx3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#v-builder .bl-sg b{display:block;font-size:13px;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#v-builder .bl-tx{list-style:none;margin:0;padding:0}#v-builder .bl-tx>li{border-bottom:1px solid var(--line)}#v-builder .bl-tx>li:last-child{border-bottom:0}
#v-builder .bl-txr{display:grid;grid-template-columns:30px minmax(0,1fr) auto;gap:8px;align-items:center;width:100%;padding:8px 0;border:0;background:none;color:inherit;text-align:left;font:inherit}
#v-builder .bl-txi{width:28px;height:28px;border-radius:8px;display:grid;place-items:center;font:700 10.5px var(--font);background:var(--s3);color:var(--tx2)}#v-builder .bl-txi.up{background:var(--up-bg);color:var(--up)}#v-builder .bl-txi.dn{background:var(--dn-bg);color:var(--dn)}
#v-builder .bl-txr b{display:block;font-size:12.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#v-builder .bl-txr small{display:block;font-size:11px;color:var(--tx3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums}
#v-builder .bl-txr em{font-style:normal;text-align:right;font-size:13px;font-weight:600;font-variant-numeric:tabular-nums}#v-builder .bl-txr em small{font-weight:500}
#v-builder .bl-txd{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 12px;padding:0 0 10px 38px;font-size:11.5px}#v-builder .bl-txd span{color:var(--tx3)}#v-builder .bl-txd b.up{color:var(--up)}#v-builder .bl-txd b.dn{color:var(--dn)}#v-builder .bl-txd b{font-weight:500;color:var(--tx);font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
#v-builder .bl-msg{font-size:12px;color:var(--tx2);margin:0 0 8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#v-builder .bl-warn{font-size:12.5px;border-radius:10px;padding:8px 10px;margin:0 0 8px;background:var(--dn-bg);color:var(--dn)}
#v-builder .bl-ws{height:calc(100dvh - 400px - var(--sab, 0px));min-height:300px;border:1px solid var(--line);border-radius:14px;overflow:hidden;background:var(--s1);touch-action:none}
#v-builder .bl-sec{margin-top:8px;border:1px solid var(--line);border-radius:12px;background:var(--s1)}
#v-builder .bl-sec>button{width:100%;display:flex;justify-content:space-between;align-items:center;height:36px;padding:0 12px;border:0;background:none;color:var(--tx);font:600 13px var(--font)}
#v-builder .bl-sec>button small{color:var(--tx3);font-weight:500}
#v-builder .bl-body{padding:0 12px 10px}
#v-builder .bl-g{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px 10px}
#v-builder .bl-g label{font-size:11px;color:var(--tx2)}#v-builder .bl-g input{width:100%;height:32px;border-radius:9px;border:1px solid var(--line2);background:var(--s2);color:var(--tx);padding:0 8px;font:15px var(--font);margin-top:2px;box-sizing:border-box}
#v-builder .bl-log{list-style:none;margin:0;padding:0;max-height:220px;overflow:auto;font:12px/1.4 var(--mono)}
#v-builder .bl-log li{padding:3px 0;border-top:1px solid var(--line);color:var(--tx2)}#v-builder .bl-log li.ok{color:var(--up)}#v-builder .bl-log li.bad{color:var(--dn)}#v-builder .bl-log li.warn{color:var(--warn)}
#v-builder .bl-log em{font-style:normal;color:var(--tx3);margin-right:6px}
.bl-tpl{display:flex;flex-direction:column;gap:8px;margin:6px 0 12px}.bl-tpl button{display:block;width:100%;text-align:left;padding:10px 12px;border-radius:12px;border:1px solid var(--line2);background:var(--s2);color:var(--tx);font:inherit}.bl-tpl button.on{border-color:var(--acc);box-shadow:inset 0 0 0 1px var(--acc);background:var(--acc-bg)}.bl-tpl b{display:block;font-size:14px;font-weight:600}.bl-tpl small{display:block;font-size:12px;color:var(--tx2);margin-top:2px}
.bl-sheet textarea{width:100%;min-height:150px;border-radius:12px;border:1px solid var(--line2);background:var(--s2);color:var(--tx);padding:10px;font:12px var(--mono);box-sizing:border-box}
#blWs svg,.blocklyWidgetDiv svg,.blocklyDropDownDiv svg{width:auto;height:auto;fill:initial;stroke:initial;stroke-width:initial;stroke-linecap:initial;stroke-linejoin:initial;flex:initial}
#blWs .blocklyToolboxDiv{padding:3px 0}#blWs .blocklyTreeRow{height:28px!important;line-height:28px!important;margin:1px 0!important;padding-right:6px!important}
#blWs .blocklyTreeLabel{font:12px var(--font)!important}
#blWs pattern line{stroke:var(--bl-grid)!important}html[data-theme=light] #blWs{--bl-grid:rgba(15,20,30,.13)}html:not([data-theme=light]) #blWs{--bl-grid:rgba(255,255,255,.09)}
html:not([data-theme=light]) #blWs .blocklyZoom>image,html:not([data-theme=light]) #blWs .blocklyTrash>image{filter:invert(1)}#blWs .blocklyZoom>image,#blWs .blocklyTrash>image{opacity:.55}html[data-theme=light] #blWs .blocklyZoom>image,html[data-theme=light] #blWs .blocklyTrash>image{opacity:.75}
#blWs .blocklyToolboxDiv{border-bottom:1px solid var(--line)}#blWs .blocklyTreeRow:not(.blocklyTreeSelected) .blocklyTreeLabel{color:var(--tx2)!important}#blWs .blocklyTreeSelected .blocklyTreeLabel{color:#fff!important}
#blWs .blocklyScrollbarHandle{rx:3px}
#blWs.narrow .blocklyToolboxDiv{overflow-x:auto!important;overflow-y:hidden!important;-webkit-overflow-scrolling:touch;scrollbar-width:none}#blWs.narrow .blocklyToolboxContents{flex-wrap:nowrap!important;padding:0 4px}
#blWs.narrow .blocklyTreeRow{margin:0 2px!important;padding:0 8px!important;border-radius:8px}#blWs.narrow .blocklyTreeRowContentContainer{display:flex;align-items:center}#blWs.narrow .blocklyToolboxCategory{white-space:nowrap}
`; document.head.appendChild(s); }
function mount() {
  if (mounted) return; mounted = true; css();
  let sec = $('v-builder'); if (!sec) { sec = document.createElement('section'); sec.className = 'view'; sec.id = 'v-builder'; sec.hidden = true; ($('main') || document.body).appendChild(sec); }
  sec.innerHTML = `<h1 class="page-title">Bot Builder</h1>
  <div class="bl-top"><select id="blPick" aria-label="Saved bots"></select>
    <button type="button" class="btn ghost bl-ic" id="blNew" title="New bot" aria-label="New bot">${IC.plus}</button>
    <button type="button" class="btn ghost bl-ic" id="blExp" title="Export XML" aria-label="Export XML">${IC.exp}</button>
    <button type="button" class="btn ghost bl-ic" id="blDel" title="Delete bot" aria-label="Delete bot">${IC.del}</button></div>
  <div class="bl-bar"><span class="chip" id="blChip">Idle</span><div class="seg" id="blMode"><button type="button" data-m="demo" class="on">Demo</button><button type="button" data-m="real">Real</button></div>
    <button type="button" class="btn primary bl-run" id="blRun">${IC.run}<span>Run</span></button></div>
  <p class="bl-msg" id="blMsg"></p><div id="blWarn"></div>
  <div class="bl-wsw"><div class="bl-ws" id="blWs"><p class="muted" style="padding:16px">Loading blocks…</p></div>
    <div class="bl-vt" id="blVt" hidden>${[['clear', 'clr', 'Clear workspace'], ['import', 'imp', 'Import XML'], ['save', 'save', 'Save'], ['arrange', 'arr', 'Arrange blocks'], ['-'], ['undo', 'undo', 'Undo'], ['redo', 'redo', 'Redo'], ['-'], ['zin', 'zin', 'Zoom in'], ['zout', 'zout', 'Zoom out'], ['center', 'ctr', 'Bring blocks into view']].map(x => x[0] === '-' ? '<hr>' : `<button type="button" data-a="${x[0]}" id="blVt_${x[0]}" title="${x[2]}" aria-label="${x[2]}">${IC[x[1]]}</button>`).join('')}</div></div>
  <div class="bl-sec"><button type="button" id="blLimBtn">Limits <small id="blLimSum"></small></button><div class="bl-body" id="blLim" hidden></div></div>
  <div class="bl-dr" id="blDr"><div class="bl-drh" id="blDrh"><button type="button" class="bl-chev" id="blChev" aria-label="Show run panel">${IC.chev}</button>
    <div class="bl-tabs" id="blTabs" role="tablist"><button type="button" data-t="sum" class="on">Summary</button><button type="button" data-t="tx">Transactions</button><button type="button" data-t="jr">Journal</button></div></div>
    <div class="bl-drb" id="blDrb" hidden><div class="bl-pane" id="blPane"></div><div class="bl-drf"><button type="button" class="btn ghost" id="blReset">Reset</button><small id="blDrNote"></small></div></div></div>`;
  $('blNew').onclick = () => confirmDiscard().then(ok => { if (ok) pickTemplate(); });
  $('blExp').onclick = exportXml; $('blDel').onclick = delBot; $('blRun').onclick = runStop;
  $('blVt').onclick = e => { const b = e.target.closest('button[data-a]'); if (!b || !ws) return; const a = b.dataset.a;
    if (a === 'clear') clearWs(); else if (a === 'import') importSheet(); else if (a === 'save') save().catch(er => toast({ level: 'bad', title: er.message })); else if (a === 'arrange') arrange();
    else if (a === 'undo') ws.undo(false); else if (a === 'redo') ws.undo(true); else if (a === 'zin' || a === 'zout') { const m = ws.getMetrics(); ws.zoom(m.viewWidth / 2, m.viewHeight / 2, a === 'zin' ? 1 : -1); } else if (a === 'center') recenter(); };
  $('blChev').onclick = () => drawer(!drOpen); $('blTabs').onclick = e => { const b = e.target.closest('button[data-t]'); if (!b) return; drTab = b.dataset.t; try { localStorage.setItem('ats.builder.tab', drTab); } catch (er) { } drawer(true); };
  let y0 = null; const h = $('blDrh'); h.addEventListener('touchstart', e => { y0 = e.touches[0].clientY; }, { passive: true });
  h.addEventListener('touchend', e => { if (y0 == null) return; const dy = e.changedTouches[0].clientY - y0; y0 = null; if (dy < -24) drawer(true); else if (dy > 24) drawer(false); }, { passive: true });
  $('blReset').onclick = resetRun; $('blPane').onclick = e => { const r = e.target.closest('.bl-txr'); if (!r) return; txOpen = txOpen === r.dataset.id ? null : r.dataset.id; paintDrawer(true); };
  try { drTab = localStorage.getItem('ats.builder.tab') || 'sum'; } catch (er) { }
  $('blPick').onchange = e => { const id = e.target.value; confirmDiscard().then(ok => { if (ok) open(id); else e.target.value = cur && cur.id || ''; }); };
  document.querySelectorAll('#blMode button').forEach(b => b.onclick = () => { mode = b.dataset.m; paintMode(); });
  $('blLimBtn').onclick = () => { limOpen = !limOpen; $('blLim').hidden = !limOpen; };
}
function paintMode() { document.querySelectorAll('#blMode button').forEach(b => { b.classList.toggle('on', b.dataset.m === mode); b.classList.toggle('real', b.dataset.m === 'real'); }); const r = $('blRun'); if (r) r.classList.toggle('real', mode === 'real' && !(view() || {}).on); }

/* ---------- Blockly ---------- */
function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.async = false; s.onload = res; s.onerror = () => rej(new Error('Could not load ' + src)); document.head.appendChild(s); }); }
async function loadBlockly() {
  if (window.Blockly && window.Blockly.Blocks && window.Blockly.Blocks.controls_if) return;
  let err; for (const base of CDN) { try { if (!window.Blockly) await loadScript(base + 'blockly_compressed.js'); await loadScript(base + 'blocks_compressed.js'); await loadScript(base + 'msg/en.js'); if (window.Blockly && window.Blockly.Blocks.controls_if) { window.__bldCdn = base; return; } } catch (e) { err = e; } }
  throw err || new Error('Blocks did not load');
}
const C = { trade: '#4a5bd4', buy: '#24945f', sell: '#c0662f', after: '#7c4ddb', ana: '#1f8fc4', ind: '#11998e', util: '#5d6b80' };
const CT = { CALL: 'Rise', PUT: 'Fall', CALLE: 'Rise Equals', PUTE: 'Fall Equals', DIGITEVEN: 'Even', DIGITODD: 'Odd', DIGITOVER: 'Over', DIGITUNDER: 'Under', DIGITMATCH: 'Matches', DIGITDIFF: 'Differs' };
const TT = { risefall: ['Rise/Fall', ['CALL', 'PUT']], risefallequals: ['Rise/Fall Equal', ['CALLE', 'PUTE']], higherlower: ['Higher/Lower', ['CALL', 'PUT']], evenodd: ['Even/Odd', ['DIGITEVEN', 'DIGITODD']], overunder: ['Over/Under', ['DIGITOVER', 'DIGITUNDER']], matchesdiffers: ['Matches/Differs', ['DIGITMATCH', 'DIGITDIFF']] };
const SYMS = [['Volatility 10 (1s)', '1HZ10V'], ['Volatility 15 (1s)', '1HZ15V'], ['Volatility 25 (1s)', '1HZ25V'], ['Volatility 30 (1s)', '1HZ30V'], ['Volatility 50 (1s)', '1HZ50V'], ['Volatility 75 (1s)', '1HZ75V'], ['Volatility 90 (1s)', '1HZ90V'], ['Volatility 100 (1s)', '1HZ100V'],
  ['Volatility 10', 'R_10'], ['Volatility 25', 'R_25'], ['Volatility 50', 'R_50'], ['Volatility 75', 'R_75'], ['Volatility 100', 'R_100']];
const IVS = [['1 minute', '60'], ['2 minutes', '120'], ['3 minutes', '180'], ['5 minutes', '300'], ['10 minutes', '600'], ['15 minutes', '900'], ['30 minutes', '1800'], ['1 hour', '3600'], ['2 hours', '7200'], ['4 hours', '14400'], ['8 hours', '28800'], ['1 day', '86400']];
const OHLC = [['Open', 'open'], ['High', 'high'], ['Low', 'low'], ['Close', 'close'], ['Open time', 'epoch']];
function tradeTypeOf(block) { let w = block && block.workspace; if (w && w.isFlyout && ws) w = ws; if (!w) return null; const td = w.getBlocksByType('trade_definition', false)[0]; if (!td) return null; const tt = td.getDescendants(false).find(b => b.type === 'trade_definition_tradetype'); return tt ? tt.getFieldValue('TRADETYPE_LIST') : null; }
function defineFields(B) {
  /* A dropdown that keeps any value from an imported file, so nothing is silently changed. */
  class Loose extends B.FieldDropdown {
    constructor(opts, v) { super(opts, v); }
    doClassValidation_(v) { return v == null ? null : String(v); }
    getOptions(cache) { const o = super.getOptions(cache).slice(); const v = this.getValue(); if (v != null && v !== '' && !o.some(x => x[1] === v)) o.push([String(v), String(v)]); return o; }
    static fromJson(o) { return new Loose(o.options); }
  }
  B.fieldRegistry.register('field_loose', Loose); return Loose;
}
function defineBlocks() {
  const B = window.Blockly; if (B.Blocks.trade_definition) return; const Loose = defineFields(B);
  const dd = (name, options) => ({ type: 'field_loose', name, options });
  const stm = (name, check) => Object.assign({ type: 'input_statement', name }, check ? { check } : {});
  const val = (name, check) => Object.assign({ type: 'input_value', name }, check ? { check } : {});
  const J = [
    { type: 'trade_definition', message0: '1. Trade parameters %1', args0: [{ type: 'input_dummy' }], message1: '%1', args1: [stm('TRADE_OPTIONS')], message2: 'Run once at start %1', args2: [{ type: 'input_dummy' }], message3: '%1', args3: [stm('INITIALIZATION')], message4: 'Trade options %1', args4: [{ type: 'input_dummy' }], message5: '%1', args5: [stm('SUBMARKET')], colour: C.trade, tooltip: 'Market, trade type, duration and stake' },
    { type: 'trade_definition_market', message0: 'Market %1 %2 %3', args0: [dd('MARKET_LIST', [['Derived', 'synthetic_index']]), dd('SUBMARKET_LIST', [['Continuous Indices', 'random_index']]), dd('SYMBOL_LIST', SYMS)], previousStatement: null, nextStatement: null, colour: C.trade },
    { type: 'trade_definition_tradetype', message0: 'Trade type %1 %2', args0: [dd('TRADETYPECAT_LIST', [['Up/Down', 'callput'], ['Up/Down Equals', 'callputequal'], ['Digits', 'digits']]), dd('TRADETYPE_LIST', Object.entries(TT).map(([k, v]) => [v[0], k]))], previousStatement: null, nextStatement: null, colour: C.trade },
    { type: 'trade_definition_contracttype', message0: 'Contract type %1', args0: [dd('TYPE_LIST', [['Both', 'both']].concat(Object.entries(CT).map(([k, v]) => [v, k])))], previousStatement: null, nextStatement: null, colour: C.trade },
    { type: 'trade_definition_candleinterval', message0: 'Default candle interval %1', args0: [dd('CANDLEINTERVAL_LIST', IVS)], previousStatement: null, nextStatement: null, colour: C.trade },
    { type: 'trade_definition_restartbuysell', message0: 'Restart buy/sell on error %1', args0: [val('TIME_MACHINE_ENABLED', 'Boolean')], previousStatement: null, nextStatement: null, colour: C.trade },
    { type: 'trade_definition_restartonerror', message0: 'Restart last trade on error %1', args0: [val('RESTARTONERROR', 'Boolean')], previousStatement: null, nextStatement: null, colour: C.trade },
    { type: 'before_purchase', message0: '2. Purchase conditions %1', args0: [{ type: 'input_dummy' }], message1: '%1', args1: [stm('BEFOREPURCHASE_STACK')], colour: C.buy, tooltip: 'Runs on every tick until a Purchase block runs' },
    { type: 'purchase', message0: 'Purchase %1', args0: [{ type: 'field_loose', name: 'PURCHASE_LIST', options: [['Rise', 'CALL'], ['Fall', 'PUT']] }], previousStatement: null, colour: C.buy },
    { type: 'ask_price', message0: 'Ask price %1', args0: [{ type: 'field_loose', name: 'PURCHASE_LIST', options: [['Rise', 'CALL'], ['Fall', 'PUT']] }], output: 'Number', colour: C.buy },
    { type: 'payout', message0: 'Payout %1', args0: [{ type: 'field_loose', name: 'PURCHASE_LIST', options: [['Rise', 'CALL'], ['Fall', 'PUT']] }], output: 'Number', colour: C.buy },
    { type: 'during_purchase', message0: '3. Sell conditions %1', args0: [{ type: 'input_dummy' }], message1: '%1', args1: [stm('DURING_PURCHASE_STACK')], colour: C.sell, tooltip: 'Runs while the contract is open' },
    { type: 'check_sell', message0: 'Sell is available', output: 'Boolean', colour: C.sell },
    { type: 'sell_at_market', message0: 'Sell at market', previousStatement: null, nextStatement: null, colour: C.sell },
    { type: 'sell_price', message0: 'Sell profit/loss', output: 'Number', colour: C.sell },
    { type: 'after_purchase', message0: '4. Restart trading conditions %1', args0: [{ type: 'input_dummy' }], message1: '%1', args1: [stm('AFTERPURCHASE_STACK')], colour: C.after, tooltip: 'Runs once after each trade settles' },
    { type: 'contract_check_result', message0: 'Result is %1', args0: [dd('CHECK_RESULT', [['Win', 'win'], ['Loss', 'loss']])], output: 'Boolean', colour: C.after },
    { type: 'read_details', message0: 'Contract detail %1', args0: [dd('DETAIL_INDEX', [['statement', '1'], ['ask price', '2'], ['payout', '3'], ['profit', '4'], ['contract type', '5'], ['entry spot', '6'], ['entry value', '7'], ['exit spot', '8'], ['exit value', '9'], ['barrier', '10'], ['result', '11']])], output: null, colour: C.after },
    { type: 'trade_again', message0: 'Trade again', previousStatement: null, colour: C.after },
    { type: 'tick_analysis', message0: 'On every tick %1', args0: [{ type: 'input_dummy' }], message1: '%1', args1: [stm('TICKANALYSIS_STACK')], colour: C.ana },
    { type: 'tick', message0: 'Last tick', output: 'Number', colour: C.ana },
    { type: 'last_digit', message0: 'Last digit', output: 'Number', colour: C.ana },
    { type: 'ticks', message0: 'Ticks list', output: 'Array', colour: C.ana },
    { type: 'lastDigitList', message0: 'Last digit list', output: 'Array', colour: C.ana },
    { type: 'check_direction', message0: 'Direction is %1', args0: [dd('CHECK_DIRECTION', [['Rise', 'rise'], ['Fall', 'fall'], ['No change', '']])], output: 'Boolean', colour: C.ana },
    { type: 'ohlc', message0: 'Candles list %1', args0: [dd('CANDLEINTERVAL_LIST', [['Default', 'default']].concat(IVS))], output: 'Array', colour: C.ana },
    { type: 'ohlc_values', message0: 'List of %1 values, interval %2', args0: [dd('OHLCFIELD_LIST', OHLC), dd('CANDLEINTERVAL_LIST', [['Default', 'default']].concat(IVS))], output: 'Array', colour: C.ana },
    { type: 'get_ohlc', message0: 'Candle # from end %1 %2', args0: [val('CANDLEINDEX', 'Number'), dd('CANDLEINTERVAL_LIST', [['Default', 'default']].concat(IVS))], output: 'Candle', colour: C.ana, inputsInline: true },
    { type: 'read_ohlc', message0: 'Read %1 from end %2 %3', args0: [dd('OHLCFIELD_LIST', OHLC), val('CANDLEINDEX', 'Number'), dd('CANDLEINTERVAL_LIST', [['Default', 'default']].concat(IVS))], output: 'Number', colour: C.ana, inputsInline: true },
    { type: 'read_ohlc_obj', message0: 'Read %1 of candle %2', args0: [dd('OHLCFIELD_LIST', OHLC), val('OHLCOBJ')], output: 'Number', colour: C.ana, inputsInline: true },
    { type: 'is_candle_black', message0: 'Is candle black? %1', args0: [val('OHLCOBJ')], output: 'Boolean', colour: C.ana },
    { type: 'ohlc_values_in_list', message0: 'List of %1 values from candles %2', args0: [dd('OHLCFIELD_LIST', OHLC), val('OHLCLIST', 'Array')], output: 'Array', colour: C.ana },
    { type: 'input_list', message0: 'Input list %1', args0: [val('INPUT_LIST', 'Array')], previousStatement: null, nextStatement: null, colour: C.ind },
    { type: 'period', message0: 'Period %1', args0: [val('PERIOD', 'Number')], previousStatement: null, nextStatement: null, colour: C.ind },
    { type: 'fast_ema_period', message0: 'Fast EMA period %1', args0: [val('FAST_EMA_PERIOD', 'Number')], previousStatement: null, nextStatement: null, colour: C.ind },
    { type: 'slow_ema_period', message0: 'Slow EMA period %1', args0: [val('SLOW_EMA_PERIOD', 'Number')], previousStatement: null, nextStatement: null, colour: C.ind },
    { type: 'signal_ema_period', message0: 'Signal EMA period %1', args0: [val('SIGNAL_EMA_PERIOD', 'Number')], previousStatement: null, nextStatement: null, colour: C.ind },
    { type: 'std_dev_multiplier_up', message0: 'Std dev up multiplier %1', args0: [val('UPMULTIPLIER', 'Number')], previousStatement: null, nextStatement: null, colour: C.ind },
    { type: 'std_dev_multiplier_down', message0: 'Std dev down multiplier %1', args0: [val('DOWNMULTIPLIER', 'Number')], previousStatement: null, nextStatement: null, colour: C.ind },
    { type: 'balance', message0: 'Balance %1', args0: [dd('BALANCE_TYPE', [['number', 'NUM'], ['text', 'STR']])], output: null, colour: C.util },
    { type: 'total_profit', message0: 'Total profit', output: 'Number', colour: C.util },
    { type: 'total_runs', message0: 'Number of runs', output: 'Number', colour: C.util },
    { type: 'epoch', message0: 'Seconds since epoch', output: 'Number', colour: C.util },
    { type: 'notify', message0: 'Notify %1 sound %2 %3', args0: [dd('NOTIFICATION_TYPE', [['green', 'success'], ['blue', 'info'], ['yellow', 'warn'], ['red', 'error']]), dd('NOTIFICATION_SOUND', [['Silent', 'silent'], ['Announcement', 'announcement'], ['Earned money', 'earned-money'], ['Job done', 'job-done'], ['Error', 'error'], ['Severe error', 'severe-error']]), val('MESSAGE')], previousStatement: null, nextStatement: null, colour: C.util },
    { type: 'timeout', message0: 'Run after %1 second(s) %2', args0: [val('SECONDS', 'Number'), { type: 'input_dummy' }], message1: '%1', args1: [stm('TIMEOUTSTACK')], previousStatement: null, nextStatement: null, colour: C.util },
    { type: 'block_holder', message0: 'Blocks inside are ignored %1', args0: [{ type: 'input_dummy' }], message1: '%1', args1: [stm('USELESS_STACK')], colour: C.util },
    { type: 'math_number_positive', message0: '%1', args0: [{ type: 'field_number', name: 'NUM', value: 1, min: 0 }], output: 'Number', style: 'math_blocks' },
    { type: 'text_statement', message0: '%1', args0: [val('TEXT')], previousStatement: null, nextStatement: null, style: 'text_blocks' },
    { type: 'lists_statement', message0: '%1', args0: [val('VALUE')], previousStatement: null, nextStatement: null, style: 'list_blocks' },
  ];
  for (const [t, nm, list] of [['sma_statement', 'Simple Moving Average'], ['smaa_statement', 'Simple Moving Average Array'], ['ema_statement', 'Exponential Moving Average'], ['emaa_statement', 'Exponential Moving Average Array'], ['rsi_statement', 'Relative Strength Index'], ['rsia_statement', 'Relative Strength Index Array']])
    J.push({ type: t, message0: 'set %1 to ' + nm + ' %2', args0: [{ type: 'field_variable', name: 'VARIABLE', variable: nm.split(' ').map(w => w[0]).join('') }, { type: 'input_dummy' }], message1: '%1', args1: [stm('STATEMENT')], previousStatement: null, nextStatement: null, colour: C.ind });
  for (const t of ['bb_statement', 'bba_statement']) J.push({ type: t, message0: 'set %1 to Bollinger Bands' + (t === 'bba_statement' ? ' Array' : '') + ' %2 %3', args0: [{ type: 'field_variable', name: 'VARIABLE', variable: 'bb' }, dd('BBRESULT_LIST', [['upper', '1'], ['middle', '0'], ['lower', '2']]), { type: 'input_dummy' }], message1: '%1', args1: [stm('STATEMENT')], previousStatement: null, nextStatement: null, colour: C.ind });
  J.push({ type: 'macda_statement', message0: 'set %1 to MACD Array %2 %3', args0: [{ type: 'field_variable', name: 'VARIABLE', variable: 'macd' }, dd('MACDFIELDS_LIST', [['Histogram', '0'], ['MACD', '1'], ['Signal', '2']]), { type: 'input_dummy' }], message1: '%1', args1: [stm('STATEMENT')], previousStatement: null, nextStatement: null, colour: C.ind });
  /* Deriv's own versions of these two: "set var to create text/list with" + a stack of items */
  delete B.Blocks.text_join; delete B.Blocks.lists_create_with;
  J.push({ type: 'text_join', message0: 'set %1 to create text with', args0: [{ type: 'field_variable', name: 'VARIABLE', variable: 'text' }], message1: '%1', args1: [stm('STACK')], previousStatement: null, nextStatement: null, style: 'text_blocks' });
  J.push({ type: 'lists_create_with', message0: 'set %1 to create list with', args0: [{ type: 'field_variable', name: 'VARIABLE', variable: 'list' }], message1: '%1', args1: [stm('STACK')], previousStatement: null, nextStatement: null, style: 'list_blocks' });
  B.common.defineBlocks(B.common.createBlockDefinitionsFromJsonArray(J));
  /* purchase lists follow the trade type of the bot */
  for (const t of ['purchase', 'ask_price', 'payout']) { const base = B.Blocks[t].init; B.Blocks[t].init = function () { base.call(this); const f = this.getField('PURCHASE_LIST'); const self = this;
    f.menuGenerator_ = function () { const tt = TT[tradeTypeOf(self)] || TT.risefall; return tt[1].map(k => [CT[k], k]); }; }; }
  /* trade options: duration + stake, plus prediction (digits) or barrier (Higher/Lower) like Deriv */
  B.Blocks.trade_definition_tradeoptions = {
    init() { this.appendDummyInput().appendField('Duration').appendField(new Loose([['Ticks', 't'], ['Seconds', 's'], ['Minutes', 'm'], ['Hours', 'h'], ['Days', 'd']]), 'DURATIONTYPE_LIST');
      this.appendValueInput('DURATION').setCheck('Number'); this.appendDummyInput().appendField('Stake').appendField(new Loose([['USD', 'USD']]), 'CURRENCY_LIST'); this.appendValueInput('AMOUNT').setCheck('Number');
      this.setInputsInline(true); this.setPreviousStatement(true); this.setColour(C.trade); this.hasPred = false; this.hasBar = false; },
    mutationToDom() { const m = B.utils.xml.createElement('mutation'); m.setAttribute('has_first_barrier', String(this.hasBar)); m.setAttribute('has_second_barrier', 'false'); m.setAttribute('has_prediction', String(this.hasPred)); return m; },
    domToMutation(m) { this.shape(m.getAttribute('has_prediction') === 'true', m.getAttribute('has_first_barrier') === 'true'); },
    shape(pred, bar) {
      if (pred && !this.getInput('PREDICTION')) { this.appendDummyInput('PREDICTION_LABEL').appendField('Prediction'); this.appendValueInput('PREDICTION').setCheck('Number'); }
      if (!pred && this.getInput('PREDICTION')) { this.removeInput('PREDICTION'); this.removeInput('PREDICTION_LABEL', true); }
      if (bar && !this.getInput('BARRIER')) { this.appendValueInput('BARRIER').setCheck('Number').appendField('Barrier', 'BARRIER_LABEL').appendField(new Loose([['Offset +', '+'], ['Offset -', '-'], ['Absolute', 'absolute']]), 'BARRIERTYPE_LIST'); }
      if (!bar && this.getInput('BARRIER')) this.removeInput('BARRIER');
      this.hasPred = pred; this.hasBar = bar; },
    onchange(e) { if (!this.workspace || this.isInFlyout || this.workspace.isDragging && this.workspace.isDragging()) return; const tt = tradeTypeOf(this); if (!tt) return;
      const pred = tt === 'overunder' || tt === 'matchesdiffers', bar = tt === 'higherlower';
      if (pred !== this.hasPred || bar !== this.hasBar) { B.Events.setGroup(e.group || true); this.shape(pred, bar);
        const sh = (nm, v) => { const i = this.getInput(nm); if (i && !i.connection.targetBlock()) { const s = this.workspace.newBlock('math_number'); s.setShadow(true); s.setFieldValue(v, 'NUM'); s.initSvg(); s.render(); i.connection.connect(s.outputConnection); } };
        if (pred) sh('PREDICTION', 5); if (bar) sh('BARRIER', 0.5); B.Events.setGroup(false); } },
  };
}
function theme() { const B = window.Blockly, dark = document.documentElement.dataset.theme !== 'light';
  return B.Theme.defineTheme(dark ? 'atsdark' : 'atslight', { base: B.Themes.Classic, startHats: false,
    componentStyles: dark ? { workspaceBackgroundColour: '#0e1014', toolboxBackgroundColour: '#121419', toolboxForegroundColour: '#e6e8ec', flyoutBackgroundColour: '#171a20', flyoutForegroundColour: '#d6d9df', flyoutOpacity: 0.97, scrollbarColour: '#3a3f4a', scrollbarOpacity: 0.6, insertionMarkerColour: '#ffffff', insertionMarkerOpacity: 0.3, cursorColour: '#d4af37' }
      : { workspaceBackgroundColour: '#f7f8fa', toolboxBackgroundColour: '#ffffff', toolboxForegroundColour: '#12151b', flyoutBackgroundColour: '#eef0f4', flyoutForegroundColour: '#12151b', flyoutOpacity: 0.97, scrollbarColour: '#c5cad3' },
    fontStyle: { family: '-apple-system, BlinkMacSystemFont, "SF Pro Text", Inter, Roboto, sans-serif', weight: '500', size: 12 } }); }
let themeObs = null;
function watchTheme() { if (themeObs) return; themeObs = new MutationObserver(() => { if (!ws) return; const want = document.documentElement.dataset.theme === 'light' ? 'atslight' : 'atsdark'; if (ws.getTheme && ws.getTheme().name === want) return; try { ws.setTheme(theme()); } catch (e) { } });
  themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); }
const SH_NUM = v => `<shadow type="math_number"><field name="NUM">${v}</field></shadow>`;
const IND = (t, extra) => `<block type="${t}"><statement name="STATEMENT"><block type="input_list"><value name="INPUT_LIST"><block type="ticks"></block></value><next><block type="period"><value name="PERIOD">${SH_NUM(10)}</value>${extra ? '<next>' + extra + '</next>' : ''}</block></next></block></statement></block>`;
function toolbox() {
  const cat = (name, colour, xml) => `<category name="${name}" colour="${colour}">${xml}</category>`;
  const b = (t, inner) => `<block type="${t}">${inner || ''}</block>`;
  return `<xml>
  ${cat('Trade parameters', C.trade, TD_XML() + b('trade_definition_tradeoptions', `<mutation has_first_barrier="false" has_second_barrier="false" has_prediction="false"></mutation><field name="DURATIONTYPE_LIST">t</field><value name="DURATION">${SH_NUM(5)}</value><value name="AMOUNT">${SH_NUM(0.35)}</value>`))}
  ${cat('Purchase conditions', C.buy, b('before_purchase') + b('purchase') + b('ask_price') + b('payout'))}
  ${cat('Sell conditions', C.sell, b('during_purchase') + b('check_sell') + b('sell_at_market') + b('sell_price'))}
  ${cat('Restart trading', C.after, b('after_purchase') + b('contract_check_result') + b('read_details') + b('trade_again'))}
  ${cat('Ticks & candles', C.ana, b('tick_analysis') + b('tick') + b('last_digit') + b('ticks') + b('lastDigitList') + b('check_direction') + b('ohlc') + b('ohlc_values') + b('get_ohlc', `<value name="CANDLEINDEX">${SH_NUM(1)}</value>`) + b('read_ohlc', `<value name="CANDLEINDEX">${SH_NUM(1)}</value>`) + b('read_ohlc_obj') + b('is_candle_black') + b('ohlc_values_in_list'))}
  ${cat('Indicators', C.ind, IND('sma_statement') + IND('smaa_statement') + IND('ema_statement') + IND('emaa_statement') + IND('rsi_statement') + IND('rsia_statement') + IND('bb_statement', `<block type="std_dev_multiplier_up"><value name="UPMULTIPLIER">${SH_NUM(2)}</value><next><block type="std_dev_multiplier_down"><value name="DOWNMULTIPLIER">${SH_NUM(2)}</value></block></next></block>`)
    + `<block type="macda_statement"><statement name="STATEMENT"><block type="input_list"><value name="INPUT_LIST"><block type="ticks"></block></value><next><block type="fast_ema_period"><value name="FAST_EMA_PERIOD">${SH_NUM(12)}</value><next><block type="slow_ema_period"><value name="SLOW_EMA_PERIOD">${SH_NUM(26)}</value><next><block type="signal_ema_period"><value name="SIGNAL_EMA_PERIOD">${SH_NUM(9)}</value></block></next></block></next></block></next></block></statement></block>`)}
  ${cat('Utility', C.util, b('balance') + b('total_profit') + b('total_runs') + b('notify', `<value name="MESSAGE"><shadow type="text"><field name="TEXT">Hello</field></shadow></value>`) + b('text_print', `<value name="TEXT"><shadow type="text"><field name="TEXT">abc</field></shadow></value>`) + b('epoch') + b('timeout', `<value name="SECONDS">${SH_NUM(1)}</value>`) + b('block_holder'))}
  <sep></sep>
  ${cat('Logic', '#5b80a5', b('controls_if') + b('logic_compare') + b('logic_operation') + b('logic_negate') + b('logic_boolean') + b('logic_null') + b('logic_ternary'))}
  ${cat('Loops', '#5ba55b', b('controls_repeat_ext', `<value name="TIMES">${SH_NUM(10)}</value>`) + b('controls_whileUntil') + b('controls_for', `<value name="FROM">${SH_NUM(1)}</value><value name="TO">${SH_NUM(10)}</value><value name="BY">${SH_NUM(1)}</value>`) + b('controls_forEach') + b('controls_flow_statements'))}
  ${cat('Math', '#5b67a5', b('math_number') + b('math_arithmetic', `<value name="A">${SH_NUM(1)}</value><value name="B">${SH_NUM(1)}</value>`) + b('math_single', `<value name="NUM">${SH_NUM(9)}</value>`) + b('math_trig') + b('math_constant') + b('math_number_property') + b('math_round') + b('math_on_list') + b('math_modulo') + b('math_constrain') + b('math_random_int', `<value name="FROM">${SH_NUM(1)}</value><value name="TO">${SH_NUM(100)}</value>`) + b('math_random_float') + b('math_change', `<value name="DELTA">${SH_NUM(1)}</value>`))}
  ${cat('Text', '#5ba58c', b('text') + b('text_join', '<statement name="STACK"><block type="text_statement"><value name="TEXT"><shadow type="text"><field name="TEXT"></field></shadow></value></block></statement>') + b('text_statement') + b('text_append') + b('text_length') + b('text_isEmpty') + b('text_indexOf') + b('text_charAt') + b('text_getSubstring') + b('text_changeCase') + b('text_trim'))}
  ${cat('Lists', '#745ba5', b('lists_create_with', '<statement name="STACK"><block type="lists_statement"></block></statement>') + b('lists_statement') + b('lists_repeat', `<value name="NUM">${SH_NUM(5)}</value>`) + b('lists_length') + b('lists_isEmpty') + b('lists_indexOf') + b('lists_getIndex') + b('lists_setIndex') + b('lists_getSublist') + b('lists_split') + b('lists_sort'))}
  <category name="Variables" colour="#a55b80" custom="VARIABLE"></category>
  <category name="Functions" colour="#995ba5" custom="PROCEDURE"></category>
  </xml>`;
}
function TD_XML(sym, tt, cat) { return `<block type="trade_definition" x="20" y="20"><statement name="TRADE_OPTIONS"><block type="trade_definition_market" deletable="false" movable="false"><field name="MARKET_LIST">synthetic_index</field><field name="SUBMARKET_LIST">random_index</field><field name="SYMBOL_LIST">${sym || '1HZ10V'}</field>
  <next><block type="trade_definition_tradetype" deletable="false" movable="false"><field name="TRADETYPECAT_LIST">${cat || 'callput'}</field><field name="TRADETYPE_LIST">${tt || 'risefall'}</field>
  <next><block type="trade_definition_contracttype" deletable="false" movable="false"><field name="TYPE_LIST">both</field>
  <next><block type="trade_definition_candleinterval" deletable="false" movable="false"><field name="CANDLEINTERVAL_LIST">60</field>
  <next><block type="trade_definition_restartbuysell" deletable="false" movable="false"><value name="TIME_MACHINE_ENABLED"><shadow type="logic_boolean"><field name="BOOL">FALSE</field></shadow></value>
  <next><block type="trade_definition_restartonerror" deletable="false" movable="false"><value name="RESTARTONERROR"><shadow type="logic_boolean"><field name="BOOL">TRUE</field></shadow></value></block></next></block></next></block></next></block></next></block></next></block></statement>`; }
const TEMPLATES = [
  { id: 'blank', name: 'New bot', title: 'Blank bot', sub: 'Trade parameters and empty conditions', xml: () => starterXml() },
  { id: 'mart', name: 'Martingale TP/SL', title: 'Martingale TP/SL', sub: 'Rise/Fall · Volatility 25 (1s) · 5 ticks · x2 up to 4 steps · TP $2 · SL $5', xml: () => MART_XML }];
const MART_XML = `<xml xmlns="https://developers.google.com/blockly/xml" is_dbot="true" collection="false"><variables><variable id="mv_init" islocal="false" iscloud="false">Initial stake</variable><variable id="mv_stake" islocal="false" iscloud="false">Stake</variable><variable id="mv_factor" islocal="false" iscloud="false">Martingale factor</variable><variable id="mv_max" islocal="false" iscloud="false">Max steps</variable><variable id="mv_tp" islocal="false" iscloud="false">Take profit</variable><variable id="mv_sl" islocal="false" iscloud="false">Stop loss</variable><variable id="mv_streak" islocal="false" iscloud="false">Loss streak</variable></variables><block type="trade_definition" id="mtd" deletable="false" x="0" y="0"><statement name="TRADE_OPTIONS"><block type="trade_definition_market" id="mtdm" deletable="false" movable="false"><field name="MARKET_LIST">synthetic_index</field><field name="SUBMARKET_LIST">random_index</field><field name="SYMBOL_LIST">1HZ25V</field><next><block type="trade_definition_tradetype" id="mtdt" deletable="false" movable="false"><field name="TRADETYPECAT_LIST">callput</field><field name="TRADETYPE_LIST">risefall</field><next><block type="trade_definition_contracttype" id="mtdc" deletable="false" movable="false"><field name="TYPE_LIST">both</field><next><block type="trade_definition_candleinterval" id="mtdi" deletable="false" movable="false"><field name="CANDLEINTERVAL_LIST">60</field><next><block type="trade_definition_restartbuysell" id="mtdr" deletable="false" movable="false"><value name="TIME_MACHINE_ENABLED"><shadow type="logic_boolean" id="mtdrb"><field name="BOOL">FALSE</field></shadow></value><next><block type="trade_definition_restartonerror" id="mtde" deletable="false" movable="false"><value name="RESTARTONERROR"><shadow type="logic_boolean" id="mtdeb"><field name="BOOL">TRUE</field></shadow></value></block></next></block></next></block></next></block></next></block></next></block></statement><statement name="INITIALIZATION"><block type="variables_set" id="mi1"><field name="VAR" id="mv_init">Initial stake</field><value name="VALUE"><block type="math_number" id="mi1n"><field name="NUM">0.35</field></block></value><next><block type="variables_set" id="mi2"><field name="VAR" id="mv_factor">Martingale factor</field><value name="VALUE"><block type="math_number" id="mi2n"><field name="NUM">2</field></block></value><next><block type="variables_set" id="mi3"><field name="VAR" id="mv_max">Max steps</field><value name="VALUE"><block type="math_number" id="mi3n"><field name="NUM">4</field></block></value><next><block type="variables_set" id="mi4"><field name="VAR" id="mv_tp">Take profit</field><value name="VALUE"><block type="math_number" id="mi4n"><field name="NUM">2</field></block></value><next><block type="variables_set" id="mi5"><field name="VAR" id="mv_sl">Stop loss</field><value name="VALUE"><block type="math_number" id="mi5n"><field name="NUM">5</field></block></value><next><block type="variables_set" id="mi6"><field name="VAR" id="mv_stake">Stake</field><value name="VALUE"><block type="variables_get" id="mi6g"><field name="VAR" id="mv_init">Initial stake</field></block></value><next><block type="variables_set" id="mi7"><field name="VAR" id="mv_streak">Loss streak</field><value name="VALUE"><block type="math_number" id="mi7n"><field name="NUM">0</field></block></value></block></next></block></next></block></next></block></next></block></next></block></next></block></statement><statement name="SUBMARKET"><block type="trade_definition_tradeoptions" id="mto"><mutation xmlns="http://www.w3.org/1999/xhtml" has_first_barrier="false" has_second_barrier="false" has_prediction="false"></mutation><field name="DURATIONTYPE_LIST">t</field><field name="CURRENCY_LIST">USD</field><value name="DURATION"><shadow type="math_number_positive" id="mtod"><field name="NUM">5</field></shadow></value><value name="AMOUNT"><shadow type="math_number_positive" id="mtoa"><field name="NUM">0.35</field></shadow><block type="variables_get" id="mtog"><field name="VAR" id="mv_stake">Stake</field></block></value></block></statement></block><block type="before_purchase" id="mbp" deletable="false" x="0" y="620"><statement name="BEFOREPURCHASE_STACK"><block type="controls_if" id="mbpif"><mutation xmlns="http://www.w3.org/1999/xhtml" else="1"></mutation><value name="IF0"><block type="check_direction" id="mbpd"><field name="CHECK_DIRECTION">rise</field></block></value><statement name="DO0"><block type="purchase" id="mbpc"><field name="PURCHASE_LIST">CALL</field></block></statement><statement name="ELSE"><block type="purchase" id="mbpp"><field name="PURCHASE_LIST">PUT</field></block></statement></block></statement></block><block type="after_purchase" id="map" x="0" y="840"><statement name="AFTERPURCHASE_STACK"><block type="controls_if" id="mapif"><mutation xmlns="http://www.w3.org/1999/xhtml" else="1"></mutation><value name="IF0"><block type="contract_check_result" id="mapr"><field name="CHECK_RESULT">win</field></block></value><statement name="DO0"><block type="variables_set" id="mapw1"><field name="VAR" id="mv_stake">Stake</field><value name="VALUE"><block type="variables_get" id="mapw1g"><field name="VAR" id="mv_init">Initial stake</field></block></value><next><block type="variables_set" id="mapw2"><field name="VAR" id="mv_streak">Loss streak</field><value name="VALUE"><block type="math_number" id="mapw2n"><field name="NUM">0</field></block></value></block></next></block></statement><statement name="ELSE"><block type="math_change" id="mapl1"><field name="VAR" id="mv_streak">Loss streak</field><value name="DELTA"><shadow type="math_number" id="mapl1n"><field name="NUM">1</field></shadow></value><next><block type="controls_if" id="mapl2"><mutation xmlns="http://www.w3.org/1999/xhtml" else="1"></mutation><value name="IF0"><block type="logic_compare" id="mapl2c"><field name="OP">GTE</field><value name="A"><block type="variables_get" id="mapl2a"><field name="VAR" id="mv_streak">Loss streak</field></block></value><value name="B"><block type="variables_get" id="mapl2b"><field name="VAR" id="mv_max">Max steps</field></block></value></block></value><statement name="DO0"><block type="variables_set" id="mapr1"><field name="VAR" id="mv_stake">Stake</field><value name="VALUE"><block type="variables_get" id="mapr1g"><field name="VAR" id="mv_init">Initial stake</field></block></value><next><block type="variables_set" id="mapr2"><field name="VAR" id="mv_streak">Loss streak</field><value name="VALUE"><block type="math_number" id="mapr2n"><field name="NUM">0</field></block></value></block></next></block></statement><statement name="ELSE"><block type="variables_set" id="mapm"><field name="VAR" id="mv_stake">Stake</field><value name="VALUE"><block type="math_arithmetic" id="mapmm"><field name="OP">MULTIPLY</field><value name="A"><block type="variables_get" id="mapma"><field name="VAR" id="mv_stake">Stake</field></block></value><value name="B"><block type="variables_get" id="mapmb"><field name="VAR" id="mv_factor">Martingale factor</field></block></value></block></value></block></statement></block></next></block></statement><next><block type="controls_if" id="mapt"><mutation xmlns="http://www.w3.org/1999/xhtml" elseif="1" else="1"></mutation><value name="IF0"><block type="logic_compare" id="maptc"><field name="OP">GTE</field><value name="A"><block type="total_profit" id="maptp"></block></value><value name="B"><block type="variables_get" id="maptg"><field name="VAR" id="mv_tp">Take profit</field></block></value></block></value><statement name="DO0"><block type="notify" id="maptn"><field name="NOTIFICATION_TYPE">success</field><field name="NOTIFICATION_SOUND">silent</field><value name="MESSAGE"><block type="text" id="maptnt"><field name="TEXT">Take profit reached</field></block></value></block></statement><value name="IF1"><block type="logic_compare" id="maps"><field name="OP">LTE</field><value name="A"><block type="total_profit" id="mapsp"></block></value><value name="B"><block type="math_single" id="mapsn"><field name="OP">NEG</field><value name="NUM"><block type="variables_get" id="mapsg"><field name="VAR" id="mv_sl">Stop loss</field></block></value></block></value></block></value><statement name="DO1"><block type="notify" id="mapsnn"><field name="NOTIFICATION_TYPE">error</field><field name="NOTIFICATION_SOUND">silent</field><value name="MESSAGE"><block type="text" id="mapsnt"><field name="TEXT">Stop loss reached</field></block></value></block></statement><statement name="ELSE"><block type="trade_again" id="mapta"></block></statement></block></next></block></statement></block></xml>`;
function pickTemplate() { let pick = 'blank';
  A().ask({ title: 'New bot', html: `<div class="bl-tpl">${TEMPLATES.map(t => `<button type="button" data-t="${t.id}" class="${t.id === pick ? 'on' : ''}"><b>${esc(t.title)}</b><small>${esc(t.sub)}</small></button>`).join('')}</div>`, ok: 'Create' })
    .then(async ok => { if (!ok) return; const t = TEMPLATES.find(z => z.id === (window.__blTpl || 'blank')) || TEMPLATES[0]; const unk = await newBot(t.id === 'blank' ? null : t.xml(), t.name); if (t.id !== 'blank') { dirty = true; paint(); toast({ level: unk.length ? 'warn' : 'ok', title: t.name + ' ready · press Save to keep it' }); } });
  window.__blTpl = pick; setTimeout(() => { document.querySelectorAll('.bl-tpl button').forEach(b => b.onclick = () => { window.__blTpl = b.dataset.t; document.querySelectorAll('.bl-tpl button').forEach(z => z.classList.toggle('on', z === b)); }); }, 40); }
function starterXml() { return `<xml xmlns="https://developers.google.com/blockly/xml" is_dbot="true" collection="false"><variables></variables>${TD_XML()}
  <statement name="SUBMARKET"><block type="trade_definition_tradeoptions"><mutation has_first_barrier="false" has_second_barrier="false" has_prediction="false"></mutation><field name="DURATIONTYPE_LIST">t</field><value name="DURATION"><shadow type="math_number_positive"><field name="NUM">5</field></shadow></value><value name="AMOUNT"><shadow type="math_number_positive"><field name="NUM">0.35</field></shadow></value></block></statement></block>
  <block type="before_purchase" x="20" y="420"><statement name="BEFOREPURCHASE_STACK"><block type="purchase"><field name="PURCHASE_LIST">CALL</field></block></statement></block>
  <block type="during_purchase" x="20" y="560"></block>
  <block type="after_purchase" x="20" y="660"><statement name="AFTERPURCHASE_STACK"><block type="trade_again"></block></statement></block></xml>`; }
const START = window.innerWidth < 600 ? 0.66 : 0.8;
async function ensureWs() {
  if (ws) return ws; await loadBlockly(); defineBlocks(); const B = window.Blockly; const el = $('blWs'); el.innerHTML = '';
  const narrow = window.innerWidth < 700; el.classList.toggle('narrow', narrow);
  ws = B.inject(el, { toolbox: toolbox(), horizontalLayout: narrow, media: (window.__bldCdn || CDN[0]) + 'media/', theme: theme(), renderer: 'thrasos', trashcan: true, move: { scrollbars: true, drag: true, wheel: true }, zoom: { controls: false, wheel: true, pinch: true, startScale: START, maxScale: 2, minScale: 0.3, scaleSpeed: 1.15 }, grid: { spacing: 24, length: 2, colour: 'rgba(127,127,127,.18)', snap: true }, sounds: false, toolboxPosition: 'start' });
  ws.addChangeListener(e => { if (suppress || e.isUiEvent) return; dirty = true; checkUnknown(); paint(); });
  window.addEventListener('resize', () => { if (ws) B.svgResize(ws); });
  watchTheme();
  el.addEventListener('pointerdown', e => { if (e.target.closest && e.target.closest('.blocklyZoomReset')) { e.stopPropagation(); e.preventDefault(); recenter(); } }, true);
  el.addEventListener('click', e => { if (e.target.closest && e.target.closest('.blocklyZoomReset')) { e.stopPropagation(); e.preventDefault(); } }, true);
  placeVt(); let lastW = 0; if (window.ResizeObserver) new ResizeObserver(() => { if (!ws || !el.offsetWidth) return; B.svgResize(ws); placeVt(); if (!lastW) recenter(); lastW = el.offsetWidth; }).observe(el);
  return ws;
}
/* Unknown block types in a file become red placeholder blocks that keep their fields and children, so nothing is silently dropped. */
function placeholders(dom) {
  const B = window.Blockly, seen = {};
  for (const el of dom.querySelectorAll('block,shadow')) { const t = el.getAttribute('type') || ''; if (!t || B.Blocks[t]) continue;
    const s = seen[t] = seen[t] || { fields: new Set(), values: new Set(), stms: new Set(), out: false, next: false };
    if (el.parentElement && el.parentElement.tagName.toLowerCase() === 'value') s.out = true;
    for (const k of el.children) { const n = k.getAttribute('name'), tg = k.tagName.toLowerCase(); if (tg === 'field') s.fields.add(n); else if (tg === 'value') s.values.add(n); else if (tg === 'statement') s.stms.add(n); else if (tg === 'next') s.next = true; } }
  for (const [t, s] of Object.entries(seen)) B.Blocks[t] = { unsupported: true, init() { this.setColour('#b4382f'); this.appendDummyInput().appendField('⚠ not supported yet: ' + t);
    for (const f of s.fields) this.appendDummyInput().appendField(f).appendField(new B.FieldTextInput(''), f);
    for (const v of s.values) this.appendValueInput(v).appendField(v);
    for (const st of s.stms) this.appendStatementInput(st).appendField(st);
    if (s.out) this.setOutput(true); else { this.setPreviousStatement(true); this.setNextStatement(true); } this.setTooltip('This block is not supported yet. Remove it before running.'); } };
  return Object.keys(seen);
}
function checkUnknown() { if (!ws) return; const set = new Set(); for (const b of ws.getAllBlocks(false)) if (window.Blockly.Blocks[b.type] && window.Blockly.Blocks[b.type].unsupported) set.add(b.type); unknown = [...set].sort(); }
function loadXml(text) {
  const B = window.Blockly; let dom; try { dom = B.utils.xml.textToDom(String(text || '').trim()); } catch (e) { throw new Error('That file is not valid XML'); }
  if (!dom || dom.nodeName.toLowerCase() !== 'xml') throw new Error('Not a Deriv Bot XML file');
  /* older Deriv files keep these two switches as plain fields: turn them into the value + true/false block the editor uses */
  for (const [t, n] of [['trade_definition_restartbuysell', 'TIME_MACHINE_ENABLED'], ['trade_definition_restartonerror', 'RESTARTONERROR']]) for (const el of dom.querySelectorAll(`block[type="${t}"]`)) {
    const f = [...el.children].find(k => k.tagName.toLowerCase() === 'field' && k.getAttribute('name') === n); if (!f || [...el.children].some(k => k.tagName.toLowerCase() === 'value' && k.getAttribute('name') === n)) continue;
    const v = B.utils.xml.textToDom(`<value name="${n}"><shadow type="logic_boolean"><field name="BOOL">${f.textContent === 'TRUE' ? 'TRUE' : 'FALSE'}</field></shadow></value>`); el.replaceChild(el.ownerDocument.importNode ? el.ownerDocument.importNode(v, true) : v, f); }
  const unk = placeholders(dom);
  suppress = true; B.Events.disable(); try { ws.clear(); B.Xml.domToWorkspace(dom, ws); } finally { B.Events.enable(); suppress = false; } ws.clearUndo();
  recenter(); checkUnknown(); dirty = false; return unk;
}
function topLeft() { try { const m = ws.getBlocksBoundingBox(), s = ws.scale; if (!isFinite(m.left)) return; ws.scroll(-m.left * s + 14, -m.top * s + 14); } catch (e) { ws.scrollCenter(); } }
const ORDER = ['trade_definition', 'before_purchase', 'during_purchase', 'after_purchase', 'tick_analysis'];
function mainBlock() { if (!ws) return null; for (const t of ORDER) { const b = ws.getBlocksByType(t, false)[0]; if (b) return b; } return ws.getTopBlocks(true)[0] || null; }
function placeVt() { const vt = $('blVt'), el = $('blWs'); if (!vt || !el) return; const tb = el.querySelector('.blocklyToolboxDiv'), nar = el.classList.contains('narrow');
  vt.hidden = false; vt.style.setProperty('--vt-t', ((nar && tb ? tb.offsetHeight : 0) + 6) + 'px'); vt.style.setProperty('--vt-l', ((!nar && tb ? tb.offsetWidth : 0) + 6) + 'px'); }
const VT_GAP = 48;
function recenter() { if (!ws) return; const B = window.Blockly; ws.setScale(START); B.svgResize(ws); const b = mainBlock(); if (!b) return ws.scrollCenter();
  const p = b.getRelativeToSurfaceXY(), s = ws.scale; ws.scroll(-p.x * s + VT_GAP, -p.y * s + 12); }
function arrange() { if (!ws) return; const B = window.Blockly, tops = ws.getTopBlocks(false), rank = b => { const i = ORDER.indexOf(b.type); return i < 0 ? ORDER.length + (b.type.startsWith('procedures_') ? 1 : 0) : i; };
  const list = tops.filter(b => !b.isInFlyout).map((b, i) => ({ b, i })).sort((a, c) => rank(a.b) - rank(c.b) || a.i - c.i).map(x => x.b);
  if (!list.length) return toast({ level: 'warn', title: 'Nothing to arrange' });
  B.Events.setGroup(true); try { let y = 0; for (const b of list) { const p = b.getRelativeToSurfaceXY(); b.moveBy(-p.x, y - p.y); y += b.getHeightWidth().height + 36; } } finally { B.Events.setGroup(false); }
  recenter(); toast({ level: 'ok', title: 'Blocks arranged' }); }
async function clearWs() { if (!ws) return; if (!ws.getTopBlocks(false).length) return toast({ level: 'warn', title: 'The workspace is already empty' });
  if (!(await A().ask({ title: 'Clear the workspace?', text: 'All blocks are removed so you can start blank. The saved bot stays as it is until you press Save.', ok: 'Clear', danger: true }))) return;
  window.Blockly.Events.setGroup(true); try { ws.clear(); } finally { window.Blockly.Events.setGroup(false); } dirty = true; checkUnknown(); paint(); recenter(); toast({ level: 'ok', title: 'Workspace cleared' }); }
function xmlOut() { const B = window.Blockly; const dom = B.Xml.workspaceToDom(ws, true); dom.setAttribute('xmlns', 'https://developers.google.com/blockly/xml'); dom.setAttribute('is_dbot', 'true'); dom.setAttribute('collection', 'false'); return B.Xml.domToPrettyText(dom); }

/* ---------- server ---------- */
const api = (m, p, b) => R().api(m, p, b);
async function refreshList() { const d = await api('GET', '/api/builder'); bots = d.bots || []; guards = d.guards; paintPick(); paintLimits(); return d; }
function paintPick() { const s = $('blPick'); if (!s) return; const opts = (cur && !cur.id ? [`<option value="">${esc(cur.name || 'New bot')} (not saved)</option>`] : []).concat(bots.map(b => `<option value="${esc(b.id)}">${esc(b.name)}${b.ok ? '' : ' ⚠'}</option>`));
  if (!opts.length) opts.push('<option value="">No saved bots</option>'); s.innerHTML = opts.join(''); s.value = cur && cur.id || ''; }
async function open(id) { const d = await api('GET', '/api/builder/bot?id=' + encodeURIComponent(id)); await ensureWs(); const unk = loadXml(d.bot.xml); cur = { id: d.bot.id, name: d.bot.name }; try { localStorage.setItem(LS_CUR, cur.id); } catch (e) { }
  paintPick(); paint(); if (unk.length) toast({ level: 'warn', title: 'Not supported yet: ' + unk.join(', ') }); }
async function newBot(xml, name) { await ensureWs(); const unk = loadXml(xml || starterXml()); cur = { id: null, name: name || 'New bot' }; dirty = !!xml; paintPick(); paint(); return unk; }
function confirmDiscard() { if (!dirty || !ws) return Promise.resolve(true); return A().ask({ title: 'Discard changes?', text: 'This bot has changes that are not saved.', ok: 'Discard', danger: true }); }
async function askName(def) { return new Promise(res => { A().ask({ title: 'Bot name', html: `<input class="field" id="blNameIn" maxlength="40" value="${esc(def || '')}" placeholder="My bot">`, ok: 'Save' }).then(ok => res(ok ? (window.__blName || '').trim() : null)); setTimeout(() => { const i = $('blNameIn'); if (i) { i.focus(); i.select(); window.__blName = i.value; i.oninput = () => { window.__blName = i.value; }; } }, 60); }); }
async function save() { if (!ws) return; let name = cur && cur.name; if (!cur || !cur.id) { name = await askName(name && name !== 'New bot' ? name : ''); if (!name) return false; }
  const d = await api('POST', '/api/builder/save', { id: cur && cur.id || undefined, name, xml: xmlOut() }); bots = d.bots || bots; cur = { id: d.bot.id, name: d.bot.name }; dirty = false; try { localStorage.setItem(LS_CUR, cur.id); } catch (e) { }
  paintPick(); paint(); toast({ level: d.bot.ok ? 'ok' : 'warn', title: d.bot.ok ? 'Saved' : 'Saved · fix before running', text: d.bot.ok ? '' : (d.bot.errors || []).join(' · ') }); return true; }
async function delBot() { if (!cur || !cur.id) { if (dirty && !(await confirmDiscard())) return; return newBot(); }
  if (!(await A().ask({ title: 'Delete bot?', text: `“${cur.name}” will be removed from the server.`, ok: 'Delete', danger: true }))) return;
  try { const d = await api('POST', '/api/builder/delete', { id: cur.id }); bots = d.bots || []; cur = null; try { localStorage.removeItem(LS_CUR); } catch (e) { } if (bots[0]) await open(bots[0].id); else await newBot(); } catch (e) { toast({ level: 'bad', title: e.message }); } }
function exportXml() { if (!ws) return; const x = xmlOut(), nm = ((cur && cur.name) || 'bot').replace(/[^\w\- ]+/g, '').trim() || 'bot';
  const blob = new Blob([x], { type: 'text/xml' }), u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = nm + '.xml'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(u); a.remove(); }, 1500);
  if (navigator.clipboard) navigator.clipboard.writeText(x).then(() => toast({ level: 'ok', title: 'XML downloaded and copied' })).catch(() => toast({ level: 'ok', title: 'XML downloaded' })); }
function importSheet() {
  A().ask({ title: 'Import a Deriv Bot XML', html: `<div class="bl-sheet"><input type="file" id="blFile" accept=".xml,text/xml,application/xml" style="margin:8px 0 10px;font-size:13px"><textarea id="blPaste" placeholder="…or paste the XML here"></textarea></div>`, ok: 'Import' }).then(async ok => {
    if (!ok) return; const txt = window.__blImp || ''; if (!txt.trim()) return toast({ level: 'warn', title: 'Pick a file or paste the XML' });
    if (!(await confirmDiscard())) return;
    try { const nm = (window.__blImpName || 'Imported bot').replace(/\.xml$/i, '').slice(0, 40); const unk = await newBot(txt, nm); dirty = true; paintPick(); paint();
      toast(unk.length ? { level: 'warn', title: 'Imported · not supported yet: ' + unk.join(', '), text: 'Remove those blocks before running.' } : { level: 'ok', title: 'Imported · press Save to keep it' }); }
    catch (e) { toast({ level: 'bad', title: e.message }); } });
  window.__blImp = ''; window.__blImpName = '';
  setTimeout(() => { const f = $('blFile'), p = $('blPaste'); if (p) p.oninput = () => { window.__blImp = p.value; };
    if (f) f.onchange = () => { const fl = f.files && f.files[0]; if (!fl) return; if (fl.size > 600000) return toast({ level: 'bad', title: 'File is too big (max 600 KB)' }); const rd = new FileReader(); rd.onload = () => { window.__blImp = String(rd.result || ''); window.__blImpName = fl.name; if (p) p.value = window.__blImp.slice(0, 4000) + (window.__blImp.length > 4000 ? '\n…' : ''); }; rd.readAsText(fl); }; }, 60); }
async function runStop() {
  const v = view(); try {
    if (v && v.on) { await R().act('POST', '/api/builder/stop'); return; }
    if (unknown.length) return toast({ level: 'bad', title: 'Not supported yet: ' + unknown.join(', '), text: 'Remove those blocks first.' });
    if (dirty || !cur || !cur.id) { const ok = await save(); if (!ok) return; }
    const b = bots.find(x => x.id === cur.id); if (b && !b.ok) return toast({ level: 'bad', title: 'Fix the bot first', text: (b.errors || []).join(' · ') });
    if (mode === 'real' && !(await A().ask({ title: 'Run on REAL money?', text: `“${cur.name}” will buy real contracts. Your limits still apply: max stake ${money(guards && guards.max_stake)}, daily stop ${money(guards && guards.day_sl)}.`, ok: 'Run on Real', real: true }))) return;
    await R().act('POST', '/api/builder/start', { id: cur.id, mode }); toast({ level: 'ok', title: `${cur.name} running · ${mode === 'real' ? 'REAL' : 'Demo'}` });
  } catch (e) { toast({ level: 'bad', title: e.message }); } }
function paintLimits() { const el = $('blLim'); if (!el || !guards) return; const g = guards, on = (view() || {}).on;
  $('blLimSum').textContent = `max ${money(g.max_stake)} · stop ${money(g.day_sl)} · target ${money(g.day_tp)}`;
  const sig = JSON.stringify(g) + on; if (el.dataset.sig === sig) return; el.dataset.sig = sig;
  const f = (k, nm, step) => `<div><label for="blG_${k}">${nm}</label><input id="blG_${k}" type="number" inputmode="decimal" step="${step}" value="${esc(g[k])}" ${on ? 'disabled' : ''}></div>`;
  el.innerHTML = `<div class="bl-g">${f('max_stake', 'Max stake $', '0.01')}${f('day_sl', 'Daily stop $', '0.5')}${f('day_tp', 'Daily target $', '0.5')}${f('max_consec', 'Max losses in a row', '1')}${f('min_gap_s', 'Seconds between buys', '1')}${f('per_hour', 'Buys per hour', '1')}</div>
    <p class="muted small" style="margin:8px 0">The server enforces these. A bot cannot change them.</p><button type="button" class="btn sm primary" id="blGSave" ${on ? 'disabled' : ''}>Save limits</button>`;
  $('blGSave').onclick = async () => { const body = {}; for (const k of Object.keys(g)) { const i = $('blG_' + k); if (i) body[k] = +i.value; } try { const d = await api('POST', '/api/builder/guards', body); guards = d.guards; el.dataset.sig = ''; paintLimits(); toast({ level: 'ok', title: 'Limits saved' }); } catch (e) { toast({ level: 'bad', title: e.message }); } }; }
const view = () => R() && R().st && R().st.builder;
/* ---------- run panel (Summary | Transactions | Journal), like Deriv Bot ---------- */
let drOpen = false, drTab = 'sum', txOpen = null, txRows = [], txAt = 0, txSig = '', txBusy = false, drSig = '';
const LS_RESET = 'ats.builder.reset';
const resetMap = () => { try { return JSON.parse(localStorage.getItem(LS_RESET) || '{}') || {}; } catch (e) { return {}; } };
const botKey = () => (cur && cur.id) || 'new';
const since = () => +resetMap()[botKey()] || 0;
const tfmt = (t, d) => new Intl.DateTimeFormat('en-GB', Object.assign({ timeZone: 'Asia/Bahrain', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }, d ? { day: '2-digit', month: 'short' } : {})).format(new Date(t * 1000));
const CTL = { CALL: ['Rise', 'R'], PUT: ['Fall', 'F'], CALLE: ['Rise=', 'R'], PUTE: ['Fall=', 'F'], DIGITEVEN: ['Even', 'E'], DIGITODD: ['Odd', 'O'], DIGITOVER: ['Over', 'O'], DIGITUNDER: ['Under', 'U'], DIGITMATCH: ['Matches', 'M'], DIGITDIFF: ['Differs', 'D'] };
function drawer(open) { drOpen = !!open; const d = $('blDr'); if (!d) return; d.classList.toggle('open', drOpen); $('blDrb').hidden = !drOpen; $('blChev').setAttribute('aria-label', drOpen ? 'Hide run panel' : 'Show run panel');
  document.querySelectorAll('#blTabs button').forEach(b => b.classList.toggle('on', b.dataset.t === drTab)); if (drOpen) { loadTx(true); paintDrawer(true); } }
async function loadTx(force) { if (txBusy || (!force && Date.now() - txAt < 4000)) return; txBusy = true;
  try { const d = await api('GET', '/api/history?limit=400&bot=builder'); txRows = (d.rows || []).filter(h => h.bot_id === 'builder'); txAt = Date.now(); paintDrawer(true); } catch (e) { } finally { txBusy = false; } }
function myRows() { const v = view() || {}, nm = 'Builder: ' + ((cur && cur.name) || ''), t0 = since(), m = (v.on && v.mode) || mode;
  return txRows.filter(h => h.why === nm && (h.t || 0) > t0 && (h.mode || 'demo') === m).sort((a, b) => (b.t || 0) - (a.t || 0)); }
function sumOf(rows) { const o = { stake: 0, payout: 0, runs: 0, won: 0, lost: 0, pnl: 0 };
  for (const h of rows) { o.runs++; o.stake += +h.buy_price || +h.stake || 0; if (h.status === 'settled') { const pr = +h.profit || 0; o.pnl += pr; if (pr > 0) { o.won++; o.payout += (+h.buy_price || +h.stake || 0) + pr; } else o.lost++; } }
  for (const k of ['stake', 'payout', 'pnl']) o[k] = Math.round(o[k] * 100) / 100; return o; }
function paintDrawer(force) {
  if (!mounted || !$('blPane')) return; const v = view() || {}, on = !!v.on, rows = myRows(), lg = (v.log || []).filter(x => x.t > since());
  const r = v.run || {}; const want = (r.runs || 0) + ':' + (v.open ? v.open.contract_id : '') + ':' + on; if (want !== txSig) { txSig = want; if (drOpen || on) loadTx(true); }
  const dot = $('blTabs').querySelector('[data-t=sum]'); if (dot) dot.innerHTML = 'Summary' + (on ? '<i></i>' : '');
  $('blReset').disabled = on; $('blDrNote').textContent = on ? 'Stop the bot to reset' : rows.length ? `${rows.length} contract${rows.length === 1 ? '' : 's'}` : '';
  if (!drOpen) return; const sig = drTab + JSON.stringify([rows.length, rows[0] && rows[0].status, rows[0] && rows[0].profit, lg.length, lg.length && lg[lg.length - 1].t, on, v.open && v.open.profit, txOpen, v.status, document.documentElement.dataset.theme]);
  if (!force && sig === drSig) return; drSig = sig; const pane = $('blPane'), st = pane.scrollTop;
  document.querySelectorAll('#blTabs button').forEach(b => b.classList.toggle('on', b.dataset.t === drTab));
  const pm = (x, cls) => `<b class="${cls ? (x > 0 ? 'up' : x < 0 ? 'dn' : '') : ''}">${money(x, cls)}</b>`;
  if (drTab === 'sum') { const s2 = sumOf(rows), last = rows[0], opn = v.open || (last && last.status === 'open');
    const step = !on && !rows.length ? -1 : opn ? 1 : last && last.status === 'settled' && !on ? 2 : last && last.status === 'settled' && v.running ? 2 : 0;
    const top = !on && !rows.length ? `<div class="bl-empty"><svg viewBox="0 0 24 24"><path d="M4 19V5M4 19h16M8 15l3-4 3 2 5-6"/></svg>When you’re ready to trade, hit <b>Run</b>. You’ll be able to track your bot’s performance here.</div>`
      : `<div class="bl-steps">${[on ? 'Bot is running' : 'Bot stopped', 'Contract bought', 'Contract closed'].map((t, i) => `<div class="${i <= step ? 'on' : ''}${i === step ? ' cur' : ''}">${t}</div>`).join('')}</div>`;
    pane.innerHTML = top + `<div class="bl-sg"><div><span>Total stake</span><b>${money(s2.stake)}</b></div><div><span>Total payout</span><b>${money(s2.payout)}</b></div><div><span>No. of runs</span><b>${s2.runs}</b></div>
      <div><span>Contracts lost</span><b class="${s2.lost ? 'dn' : ''}">${s2.lost}</b></div><div><span>Contracts won</span><b class="${s2.won ? 'up' : ''}">${s2.won}</b></div><div><span>Total profit/loss</span>${pm(s2.pnl, true)}</div></div>`; }
  else if (drTab === 'tx') {
    pane.innerHTML = rows.length ? `<ul class="bl-tx">${rows.map(h => { const ct = CTL[h.contract_type] || [h.contract_type || '?', '?'], set = h.status === 'settled', pr = set ? +h.profit : (v.open && String(v.open.contract_id) === String(h.contract_id) ? v.open.profit : null), id = String(h.contract_id);
      const cls = set ? (pr > 0 ? 'up' : 'dn') : ''; const bar = h.barrier != null && h.barrier !== '' ? ' ' + esc(h.barrier) : '';
      return `<li><button type="button" class="bl-txr" data-id="${esc(id)}"><span class="bl-txi ${cls}">${esc(ct[1])}</span><span><b>${esc(ct[0])}${bar} · ${esc(h.symbol || '')}</b><small>${h.entry_spot != null ? esc(h.entry_spot) : '—'} → ${h.exit_spot != null ? esc(h.exit_spot) : set ? '—' : '…'} · ${tfmt(h.t)}</small></span>
        <em class="${pr > 0 ? 'up' : pr < 0 ? 'dn' : ''}">${pr == null ? '<span class="muted">Open</span>' : money(pr, true)}<small style="display:block;color:var(--tx3)">${money(+h.buy_price || +h.stake || 0)}</small></em></button>
        ${txOpen === id ? `<div class="bl-txd"><span>Contract</span><b>#${esc(id)}</b><span>Type</span><b>${esc(h.contract_type || '')}${bar}</b><span>Duration</span><b>${esc(h.duration || '—')}</b><span>Buy price</span><b>${money(+h.buy_price || +h.stake || 0)}</b><span>Payout</span><b>${h.payout ? money(+h.payout) : '—'}</b><span>Profit/loss</span><b class="${cls}">${pr == null ? '—' : money(pr, true)}</b><span>Entry spot</span><b>${h.entry_spot != null ? esc(h.entry_spot) : '—'}</b><span>Exit spot</span><b>${h.exit_spot != null ? esc(h.exit_spot) : '—'}</b><span>Bought</span><b>${tfmt(h.t, true)}</b><span>Closed</span><b>${h.settled_t ? tfmt(h.settled_t, true) : '—'}</b><span>Account</span><b>${h.mode === 'real' ? 'Real' : 'Demo'}</b></div>` : ''}</li>`; }).join('')}</ul>`
      : `<div class="bl-empty">There are no transactions to display.</div>`; }
  else { pane.innerHTML = lg.length ? `<ul class="bl-log">${lg.slice().reverse().map(x => `<li class="${esc(x.k)}"><em>${tfmt(x.t)}</em>${esc(x.m)}</li>`).join('')}</ul>` : `<div class="bl-empty">There are no messages to display.</div>`; }
  pane.scrollTop = st; }
async function resetRun() { if ((view() || {}).on) return;
  if (!(await A().ask({ title: 'Reset the run panel?', text: 'Summary, Transactions and Journal start fresh for this bot. Your History and Stats are not changed.', ok: 'Reset' }))) return;
  const m = resetMap(); m[botKey()] = Math.floor(Date.now() / 1000); try { localStorage.setItem(LS_RESET, JSON.stringify(m)); } catch (e) { } txOpen = null; paintDrawer(true); toast({ level: 'ok', title: 'Run panel reset' }); }
function paint() {
  if (!mounted) return; const v = view() || {}, r = v.run || {}, on = !!v.on, rl = (v.mode || mode) === 'real';
  const chip = $('blChip'); const st = v.running ? ['live', 'Running'] : v.open ? ['warn', 'Settling'] : v.status === 'halted' ? ['bad', 'Stopped'] : ['', 'Idle'];
  chip.className = 'chip ' + st[0]; chip.innerHTML = esc(st[1]) + (on && rl ? '<span class="tag real">REAL</span>' : '');
  const run = $('blRun'); run.innerHTML = (on ? IC.stop + '<span>Stop</span>' : IC.run + '<span>Run</span>'); run.className = 'btn bl-run ' + (on ? 'danger' : mode === 'real' ? 'real' : 'primary'); run.disabled = R().busy;
  document.querySelectorAll('#blMode button').forEach(b => { b.disabled = on; }); if (on && v.mode && v.mode !== mode) { mode = v.mode; paintMode(); }
  $('blMsg').textContent = on || v.status === 'halted' ? `${r.name ? r.name + ' · ' : ''}${v.msg || ''}` : `Today ${money((v.today || {}).pnl || 0, true)} · ${(v.today || {}).trades || 0} trades`;
  const warn = []; if (unknown.length) warn.push(`Not supported yet: <b>${unknown.map(esc).join(', ')}</b>. Remove these blocks before running.`);
  const sb = cur && cur.id && bots.find(x => x.id === cur.id); if (!unknown.length && sb && !sb.ok && !dirty) warn.push(esc((sb.errors || []).join(' · ')));
  $('blWarn').innerHTML = warn.map(w => `<div class="bl-warn">${w}</div>`).join('');
  paintDrawer();
  paintLimits(); paintMode();
}
async function show(on) { if (!on) return; mount(); const sec = $('v-builder'); if (sec) sec.hidden = false; paint();
  try { if (!ws) await ensureWs(); await refreshList(); if (!cur) { let id = null; try { id = localStorage.getItem(LS_CUR); } catch (e) { } const v = view(); if (v && v.on && v.run) id = v.run.bid;
      if (id && bots.some(b => b.id === id)) await open(id); else if (bots[0]) await open(bots[0].id); else await newBot(); }
    else window.Blockly.svgResize(ws); paint(); }
  catch (e) { const el = $('blWs'); if (!ws && el) el.innerHTML = `<p class="muted" style="padding:16px">${esc(e.message)}</p>`; else toast({ level: 'bad', title: e.message }); } }
window.ATSBuilder = { show, render: paint };
})();
