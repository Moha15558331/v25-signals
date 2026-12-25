/* ATS Bot Builder (v4.30.0): a Deriv Bot style block editor. Bots are saved per user on the server and run there.
 * Blockly is loaded on first open from a pinned CDN build. Block types and fields follow Deriv Bot (DBot) so its XML files import. */
(() => {
'use strict';
/* v4.38.1: the Analyzer's browser-side Bot Builder (local-builder.js) reuses this exact editor through window.__BLHOST
 * (its own toasts/sheets, local saved bots and an in-browser runner). Without a host (inside the ATS) nothing changes. */
const H = window.__BLHOST || null;
const A = () => H ? H.A : window.ATSApp, R = () => H ? H.R : window.ATSRemote;
const NS = (H && H.ns) || 'ats.builder';
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const money = (x, s) => A() ? A().money(x, s) : '$' + (+x || 0).toFixed(2);
const toast = o => A() && A().toast(o);
const CDN = ['https://cdn.jsdelivr.net/npm/blockly@11.2.2/', 'https://unpkg.com/blockly@11.2.2/'];
const LS_CUR = NS + '.cur';
let mounted = false, loading = null, ws = null, bots = [], cur = null, dirty = false, unknown = [], guards = null, mode = 'demo', logOpen = false, limOpen = false, lastSig = '', suppress = false;

/* ---------- page ---------- */
const IC = {
  run: '<svg viewBox="0 0 24 24"><path d="M7 5l12 7-12 7z" fill="currentColor" stroke="none"/></svg>',
  stop: '<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="1.5" fill="currentColor" stroke="none"/></svg>',
  imp: '<svg viewBox="0 0 24 24"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2.2h8.5A1.5 1.5 0 0 1 21 8.7v9.8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z" fill="currentColor" stroke="none"/></svg>',
  exp: '<svg viewBox="0 0 24 24"><circle cx="18" cy="5.5" r="2.3"/><circle cx="6" cy="12" r="2.3"/><circle cx="18" cy="18.5" r="2.3"/><path d="M8 11l8-4.3M8 13l8 4.3"/></svg>',
  save: '<svg viewBox="0 0 24 24"><path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H16l4 4v10.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5z" fill="currentColor" stroke="none"/><rect x="7" y="5.5" width="8" height="4" rx=".6" fill="var(--blb,#fff)" stroke="none"/><circle cx="12" cy="15" r="2.4" fill="var(--blb,#fff)" stroke="none"/></svg>',
  del: '<svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13M10.5 11v5M13.5 11v5"/></svg>',
  undo: '<svg viewBox="0 0 24 24"><path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>',
  redo: '<svg viewBox="0 0 24 24"><path d="M15 14l5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/></svg>',
  zin: '<svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M20 20l-4.6-4.6M10.5 7.5v6M7.5 10.5h6"/></svg>',
  zout: '<svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M20 20l-4.6-4.6M7.5 10.5h6"/></svg>',
  arr: '<svg viewBox="0 0 24 24"><path d="M6 4v16M3 17l3 3 3-3M11 6h10M11 10h8M11 14h6M11 18h4"/></svg>',
  list: '<svg viewBox="0 0 24 24"><path d="M3 6h3M3 12h3M3 18h3M9 6h12M9 12h12M9 18h12" stroke-width="2.4"/></svg>',
  rst: '<svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 0 0-14.3-4.6L4 8M4 4v4h4M4 13a8 8 0 0 0 14.3 4.6L20 16M20 20v-4h-4"/></svg>',
  chart: '<svg viewBox="0 0 24 24"><path d="M3 4v16h18"/><path d="M6 15l4-5 3 3 6-7"/></svg>',
  dl: '<svg viewBox="0 0 24 24"><path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13" /><path d="M10 11h4M10 14h4" /></svg>',
  tbx: '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
};
function css() { if ($('bldCss')) return; const s = document.createElement('style'); s.id = 'bldCss'; s.textContent = `
#v-builder{--bl-tb:#f2f3f4;--bl-ic:#2b2f3a;--bl-ws:#ffffff;--bl-navy:#2a3052;--bl-or:#ff7a1a;--bl-gr:#2e8b3a;--bl-yel:#fff4cc;--bl-yeltx:#7a5b00;--bl-pg:#e5f5e8;--bl-pgtx:#1f7a33}
html:not([data-theme=light]) #v-builder{--bl-tb:#1a1e29;--bl-ic:#d8dbe3;--bl-ws:#14171e;--bl-navy:#222842;--bl-yel:#3a3216;--bl-yeltx:#f3d77a;--bl-pg:#163322;--bl-pgtx:#6fe39a}
#v-builder .bl-tb{background:var(--bl-tb);border:1px solid var(--line);border-radius:12px;padding:3px 4px;margin:0 0 6px;--blb:var(--bl-tb)}
#v-builder .bl-row{display:flex;align-items:center;gap:0;min-height:32px}
#v-builder .bl-row+.bl-row{border-top:1px solid var(--line);padding-top:3px;margin-top:2px;gap:4px}
#v-builder .bl-b{flex:none;width:26px;height:30px;padding:0;border:0;border-radius:7px;background:none;color:var(--bl-ic);display:grid;place-items:center;-webkit-tap-highlight-color:transparent}
#v-builder .bl-b:active{background:var(--s3)}#v-builder .bl-b:disabled{opacity:.35}
#v-builder .bl-b svg{width:19px;height:19px;stroke-width:2}#v-builder .bl-b.sm svg{width:17px;height:17px}
#v-builder .bl-b.go{color:var(--bl-gr)}#v-builder .bl-b.go.real{color:var(--gold)}#v-builder .bl-b.go.stop{color:var(--dn)}
#v-builder .bl-b.dot{position:relative}#v-builder .bl-b.dot:after{content:'';position:absolute;top:4px;right:3px;width:6px;height:6px;border-radius:50%;background:var(--up)}
#v-builder .bl-sp{width:1px;height:18px;background:var(--line2);margin:0 1px;flex:none}
#v-builder .bl-mode{margin-left:auto;display:flex;flex:none;border:1px solid var(--line2);border-radius:8px;overflow:hidden;height:24px}
#v-builder .bl-mode button{border:0;background:none;color:var(--tx2);font:600 10.5px var(--font);padding:0 6px;height:100%}
#v-builder .bl-mode button.on{background:var(--bl-navy);color:#fff}#v-builder .bl-mode button.on.real{background:linear-gradient(180deg,var(--gold),var(--gold2));color:#17130a}
#v-builder .bl-mode button:disabled{opacity:.6}
#v-builder .bl-row select{flex:1 1 auto;min-width:0;height:28px;border-radius:8px;border:1px solid var(--line2);background:var(--s1);color:var(--tx);padding:0 6px;font:16px var(--font);transform-origin:left center}
#v-builder .bl-st{display:flex;align-items:center;gap:6px;margin:0 0 6px;min-height:20px}
#v-builder .bl-st .chip{flex:none;height:20px;font-size:10.5px;padding:0 8px}
#v-builder .bl-msg{flex:1;min-width:0;font-size:11.5px;color:var(--tx2);margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#v-builder .bl-warn{font-size:12.5px;border-radius:10px;padding:8px 10px;margin:0 0 6px;background:var(--dn-bg);color:var(--dn)}
#v-builder .bl-wsw{position:relative}
#v-builder .bl-ws{height:calc(100dvh - 268px - var(--sat, 0px) - var(--sab, 0px));min-height:320px;border:1px solid var(--line);border-radius:12px;overflow:hidden;background:var(--bl-ws);touch-action:none}
@media (min-width:960px){#v-builder .bl-ws{height:calc(100dvh - 230px)}}
#v-builder .bl-tbx{position:absolute;left:0;top:50%;transform:translateY(-50%);z-index:12;width:18px;height:46px;padding:0;border:1px solid var(--line2);border-left:0;border-radius:0 9px 9px 0;background:var(--bl-tb);color:var(--bl-ic);display:grid;place-items:center;box-shadow:1px 0 6px rgba(0,0,0,.08)}
#v-builder .bl-tbx svg{width:14px;height:14px;stroke-width:2.4;transition:transform .2s}#v-builder .bl-wsw.tbo .bl-tbx{left:var(--tbw,120px)}#v-builder .bl-wsw.tbo .bl-tbx svg{transform:rotate(180deg)}
#blWs:not(.tbo) .blocklyToolboxDiv{display:none!important}
#v-builder .bl-sec{margin-top:6px;border:1px solid var(--line);border-radius:12px;background:var(--s1)}
#v-builder .bl-sec>button{width:100%;display:flex;justify-content:space-between;align-items:center;height:34px;padding:0 12px;border:0;background:none;color:var(--tx);font:600 12.5px var(--font)}
#v-builder .bl-sec>button small{color:var(--tx3);font-weight:500}
#v-builder .bl-body{padding:0 12px 10px}
#v-builder .bl-g{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px 10px}
#v-builder .bl-g label{font-size:11px;color:var(--tx2)}#v-builder .bl-g input{width:100%;height:32px;border-radius:9px;border:1px solid var(--line2);background:var(--s2);color:var(--tx);padding:0 8px;font:16px var(--font);margin-top:2px;box-sizing:border-box}
/* full-screen Summary */
.bl-ov{--bl-navy:#2a3052;--bl-or:#ff7a1a;--bl-gr:#2e8b3a;--bl-yel:#fff4cc;--bl-yeltx:#7a5b00;--bl-pg:#e5f5e8;--bl-pgtx:#1f7a33;--bl-pend:#fff4cc;--bl-pendtx:#7a5b00;--bl-th:#f2f3f4;--bl-ovbg:#ffffff;--bl-rule:#e4e6ea;--bl-ink:#1d2030;--bl-ink2:#5c6070}
html:not([data-theme=light]) .bl-ov{--bl-navy:#1e2440;--bl-yel:#3a3216;--bl-yeltx:#f3d77a;--bl-pg:#163322;--bl-pgtx:#6fe39a;--bl-th:#1a1e29;--bl-ovbg:#0f1218;--bl-rule:#252a36;--bl-ink:#e8eaf0;--bl-ink2:#9aa0ae}
.bl-ov{position:fixed;inset:0;z-index:65;background:var(--bl-ovbg);color:var(--bl-ink);display:flex;flex-direction:column;font-family:var(--font)}
.bl-ov[hidden]{display:none}
.bl-ovh{flex:none;display:flex;align-items:center;gap:6px;background:var(--bl-navy);color:#fff;padding:calc(var(--sat, 0px) + 8px) 10px 8px 14px}
.bl-ovh b{font:600 16px var(--font);flex:1;letter-spacing:.1px}
.bl-gb{width:30px;height:30px;padding:0;border:0;border-radius:6px;background:var(--bl-gr);color:#fff;display:grid;place-items:center}.bl-gb svg{width:17px;height:17px;stroke-width:2.4}.bl-gb:active{filter:brightness(1.1)}
.bl-ovt{flex:none;display:flex;background:var(--bl-th);border-bottom:1px solid var(--bl-rule)}
.bl-ovt button{flex:1;height:38px;border:0;background:none;color:var(--bl-ink2);font:600 12.5px var(--font);position:relative;white-space:nowrap}
.bl-ovt button.on{color:var(--bl-ink)}.bl-ovt button.on:after{content:'';position:absolute;left:18%;right:18%;bottom:0;height:2px;border-radius:2px;background:var(--bl-or)}
.bl-ovt button i{display:inline-block;width:6px;height:6px;border-radius:50%;background:#2fbf71;margin-left:4px;vertical-align:2px}
.bl-ovb{flex:1;min-height:0;overflow:auto;-webkit-overflow-scrolling:touch}
.bl-ctl{display:flex;justify-content:center;align-items:center;gap:22px;padding:16px 0 6px;position:relative}
.bl-rb{width:46px;height:46px;border-radius:50%;border:0;padding:0;display:grid;place-items:center;background:var(--bl-th);color:var(--bl-ink);box-shadow:0 1px 3px rgba(0,0,0,.12)}
.bl-rb svg{width:18px;height:18px}.bl-rb.go{color:var(--bl-gr)}.bl-rb.go.real{color:#b8901f}.bl-rb:disabled{opacity:.4}
.bl-rb.cl{position:absolute;right:16px;width:40px;height:40px}.bl-rb.cl svg{width:17px;height:17px;stroke-width:1.9}
.bl-pill{display:table;margin:6px auto 2px;font-size:12px;padding:4px 10px;border-radius:6px;background:var(--bl-yel);color:var(--bl-yeltx)}
.bl-pill.run{background:var(--bl-pg);color:var(--bl-pgtx)}.bl-pill.idle{background:var(--bl-th);color:var(--bl-ink2)}
.bl-prog{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));padding:10px 4px 0;font-size:11.5px;color:var(--bl-ink2)}
.bl-prog>div{position:relative;display:flex;flex-direction:column;align-items:center;text-align:center;min-width:0}
.bl-prog span{white-space:nowrap}
.bl-prog i{display:block;width:14px;height:14px;border-radius:50%;box-sizing:border-box;background:var(--bl-rule);margin:8px 0;position:relative;z-index:1}
.bl-prog>div.on i{background:var(--bl-ovbg);border:3px solid var(--bl-or)}.bl-prog>div.on{color:var(--bl-ink)}
.bl-prog>div:before{content:'';position:absolute;top:30px;height:3px;background:var(--bl-rule);left:-50%;right:50%;margin-top:-1px}.bl-prog>div:first-child:before{display:none}
.bl-prog>div.on:before{background:var(--bl-or)}
.bl-prog em{font-style:normal;font-size:11px;background:var(--bl-yel);color:var(--bl-yeltx);padding:3px 7px;border-radius:5px;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis}
.bl-tw{overflow-x:auto;-webkit-overflow-scrolling:touch;margin:14px 0 0;border-top:1px solid var(--bl-rule)}
.bl-tt{border-collapse:collapse;min-width:100%;font-size:11.5px;font-variant-numeric:tabular-nums}
.bl-tt th{background:var(--bl-th);color:var(--bl-ink);font-weight:600;text-align:left;padding:8px 10px;white-space:nowrap;position:sticky;top:0}
.bl-tt td{padding:7px 10px;border-bottom:1px solid var(--bl-rule);white-space:nowrap;color:var(--bl-ink)}
.bl-tt .up,.bl-tot .up{color:#1f9d47}.bl-tt .dn,.bl-tot .dn{color:#e23b3b}
html:not([data-theme=light]) .bl-tt .up,html:not([data-theme=light]) .bl-tot .up{color:#3ddc84}html:not([data-theme=light]) .bl-tt .dn,html:not([data-theme=light]) .bl-tot .dn{color:#ff5f5f}
.bl-tt .pend{color:#b07a00}html:not([data-theme=light]) .bl-tt .pend{color:#f3c64a}
.bl-tt td.mu{color:var(--bl-ink2)}
.bl-tot{flex:none;overflow-x:auto;-webkit-overflow-scrolling:touch;border-top:1px solid var(--bl-rule);background:var(--bl-ovbg);padding-bottom:var(--sab, 0px);scrollbar-width:none}
.bl-tot::-webkit-scrollbar{display:none}
.bl-tot table{border-collapse:collapse;min-width:100%;font-size:11.5px;font-variant-numeric:tabular-nums}
.bl-tot th{background:var(--bl-th);font-weight:600;text-align:center;padding:7px 10px;white-space:nowrap}
.bl-tot td{text-align:center;padding:8px 10px;white-space:nowrap}
.bl-empty{text-align:center;color:var(--bl-ink2,var(--tx2));font-size:13px;padding:22px 18px 8px;line-height:1.5}
.bl-empty svg{width:30px;height:30px;display:block;margin:0 auto 6px;opacity:.6}
.bl-tx{list-style:none;margin:0;padding:0 12px}.bl-tx>li{border-bottom:1px solid var(--bl-rule)}
.bl-txr{display:grid;grid-template-columns:30px minmax(0,1fr) auto;gap:8px;align-items:center;width:100%;padding:9px 0;border:0;background:none;color:inherit;text-align:left;font:inherit}
.bl-txi{width:28px;height:28px;border-radius:7px;display:grid;place-items:center;font:700 10.5px var(--font);background:var(--bl-th);color:var(--bl-ink2)}.bl-txi.up{background:rgba(31,157,71,.14);color:#1f9d47}.bl-txi.dn{background:rgba(226,59,59,.13);color:#e23b3b}
.bl-txr b{display:block;font-size:12.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.bl-txr small{display:block;font-size:11px;color:var(--bl-ink2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums}
.bl-txr em{font-style:normal;text-align:right;font-size:13px;font-weight:600;font-variant-numeric:tabular-nums}.bl-txr em.up{color:#1f9d47}.bl-txr em.dn{color:#e23b3b}
.bl-txd{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 12px;padding:0 0 10px 38px;font-size:11.5px}.bl-txd span{color:var(--bl-ink2)}.bl-txd b{font-weight:500;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}.bl-txd b.up{color:#1f9d47}.bl-txd b.dn{color:#e23b3b}
.bl-log{list-style:none;margin:0;padding:6px 12px;font:12px/1.45 var(--mono)}
.bl-log li{padding:5px 0;border-bottom:1px solid var(--bl-rule);color:var(--bl-ink2)}.bl-log li.ok{color:#1f9d47}.bl-log li.bad{color:#e23b3b}.bl-log li.warn{color:#b07a00}
html:not([data-theme=light]) .bl-log li.warn{color:#f3c64a}.bl-log em{font-style:normal;opacity:.65;margin-right:6px}
.bl-chw{padding:10px 8px 6px}.bl-chw canvas{display:block;width:100%;height:min(52dvh,380px);border:1px solid var(--bl-rule);border-radius:10px;background:var(--bl-ovbg)}
.bl-chh{display:flex;justify-content:space-between;align-items:baseline;padding:0 4px 8px;font-size:12px;color:var(--bl-ink2)}.bl-chh b{font-size:15px;color:var(--bl-ink);font-variant-numeric:tabular-nums}
.bl-chl{display:flex;gap:12px;padding:8px 4px 0;font-size:11px;color:var(--bl-ink2)}.bl-chl span:before{content:'';display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:4px;vertical-align:0;background:currentColor}
.bl-chl .e{color:#2f7cf6}.bl-chl .w{color:#1f9d47}.bl-chl .l{color:#e23b3b}
.bl-tst{position:fixed;left:8px;bottom:calc(var(--tab-h) + var(--sab, 0px) + 8px);z-index:66;display:flex;flex-direction:column;gap:6px;max-width:min(330px,calc(100vw - 16px));pointer-events:none}
.bl-ovon .bl-tst,.bl-tst.ov{bottom:calc(var(--sab, 0px) + 58px)}
.bl-tst div{pointer-events:auto;display:flex;gap:7px;align-items:flex-start;font:500 12px/1.35 var(--font);padding:7px 10px;border-radius:7px;border:1px solid;box-shadow:0 3px 12px rgba(0,0,0,.12);animation:bltin .22s ease}
.bl-tst div b{flex:none;width:15px;height:15px;border-radius:50%;display:grid;place-items:center;color:#fff;font:700 10px var(--font);margin-top:1px}
.bl-tst .info{background:#e3f0fb;border-color:#b9d8f2;color:#1f4f7a}.bl-tst .info b{background:#2b6cb0}
.bl-tst .ok{background:#e6f6ea;border-color:#b5e2c0;color:#1d6b33}.bl-tst .ok b{background:#2e8b3a}
.bl-tst .warn{background:#fff6d6;border-color:#f1dc93;color:#7a5b00}.bl-tst .warn b{background:#c99a06}
.bl-tst .bad{background:#fde8e8;border-color:#f3baba;color:#9b1c1c}.bl-tst .bad b{background:#d93636}
html:not([data-theme=light]) .bl-tst .info{background:#14273b;border-color:#24496d;color:#a9d1f5}html:not([data-theme=light]) .bl-tst .ok{background:#12301d;border-color:#1f5a33;color:#8fe3a9}
html:not([data-theme=light]) .bl-tst .warn{background:#33290f;border-color:#5d4c17;color:#f3d77a}html:not([data-theme=light]) .bl-tst .bad{background:#3a1616;border-color:#6b2626;color:#ffb0b0}
@keyframes bltin{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
/* iOS-style dialog for bot prompts and popups */
.bl-dlg{position:fixed;inset:0;z-index:90;display:grid;place-items:center;background:rgba(0,0,0,.42);padding:20px}
.bl-dlg>div{width:min(290px,100%);border-radius:14px;background:rgba(36,37,42,.97);color:#fff;text-align:center;overflow:hidden;box-shadow:0 10px 40px rgba(0,0,0,.35);-webkit-backdrop-filter:blur(20px);backdrop-filter:blur(20px);animation:bldin .18s ease}
.bl-dlg h4{margin:0;padding:18px 16px 2px;font:600 16px/1.3 var(--font)}.bl-dlg p{margin:0;padding:4px 16px 0;font:13px/1.4 var(--font);color:rgba(255,255,255,.75)}
.bl-dlg input{display:block;width:calc(100% - 32px);margin:12px 16px 16px;height:34px;box-sizing:border-box;border-radius:8px;border:1px solid rgba(255,255,255,.14);background:#1b1c20;color:#fff;padding:0 10px;font:16px var(--font);outline:0}
.bl-dlg .bt{display:flex;border-top:1px solid rgba(255,255,255,.14);margin-top:14px}.bl-dlg input+.bt{margin-top:0}
.bl-dlg .bt button{flex:1;height:44px;border:0;background:none;color:#4ea1ff;font:400 16px var(--font)}.bl-dlg .bt button+button{border-left:1px solid rgba(255,255,255,.14);font-weight:600}
@keyframes bldin{from{opacity:0;transform:scale(1.08)}to{opacity:1;transform:none}}
.bl-tpl{display:flex;flex-direction:column;gap:8px;margin:6px 0 12px}.bl-tpl button{display:block;width:100%;text-align:left;padding:10px 12px;border-radius:12px;border:1px solid var(--line2);background:var(--s2);color:var(--tx);font:inherit}.bl-tpl button.on{border-color:var(--acc);box-shadow:inset 0 0 0 1px var(--acc);background:var(--acc-bg)}.bl-tpl b{display:block;font-size:14px;font-weight:600}.bl-tpl small{display:block;font-size:12px;color:var(--tx2);margin-top:2px}
.bl-sheet textarea{width:100%;min-height:150px;border-radius:12px;border:1px solid var(--line2);background:var(--s2);color:var(--tx);padding:10px;font:16px var(--mono);box-sizing:border-box}
/* Blockly: classic Binary Bot look */
#blWs svg,.blocklyWidgetDiv svg,.blocklyDropDownDiv svg{width:auto;height:auto;fill:initial;stroke:initial;stroke-width:initial;stroke-linecap:initial;stroke-linejoin:initial;flex:initial}
#blWs .blocklyToolboxDiv{padding:4px 0;border-right:1px solid var(--line)}#blWs .blocklyTreeRow{height:30px!important;line-height:30px!important;margin:1px 0!important;padding-right:8px!important}
#blWs .blocklyTreeLabel{font:12.5px var(--font)!important}
#blWs .blocklyTreeRow:not(.blocklyTreeSelected) .blocklyTreeLabel{color:var(--tx2)!important}#blWs .blocklyTreeSelected .blocklyTreeLabel{color:#fff!important}
#blWs pattern line{stroke:var(--bl-grid)!important}html[data-theme=light] #blWs{--bl-grid:rgba(20,25,40,.10)}html:not([data-theme=light]) #blWs{--bl-grid:rgba(255,255,255,.06)}
html:not([data-theme=light]) #blWs .blocklyTrash>image{filter:invert(1)}#blWs .blocklyTrash>image{opacity:.5}
#blWs .blocklyScrollbarHandle{rx:3px}
#blWs .blocklyPath[fill="${NAVY}"]{stroke:rgba(0,0,0,.25)}
html:not([data-theme=light]) #blWs .blocklyPath[fill="${NAVY}"]{fill:#2c3463;stroke:rgba(255,255,255,.08)}
#blWs .blocklyPath[fill="${INNER}"]{stroke:#b8bec8}
html:not([data-theme=light]) #blWs .blocklyPath[fill="${INNER}"]{fill:#2b3344;stroke:#465168}
html[data-theme=light] #blWs g:has(>.blocklyPath[fill="${INNER}"])>text.blocklyText,html[data-theme=light] #blWs g:has(>.blocklyPath[fill="${INNER}"])>g:not(.blocklyDraggable):not(.blocklyEditableText) text.blocklyText,html[data-theme=light] #blWs g:has(>.blocklyPath[fill="${INNER}"])>g.blocklyEditableText>text.blocklyText,html[data-theme=light] #blWs g:has(>.blocklyPath[fill="${INNER}"])>g.blocklyEditableText text tspan{fill:#1f2430!important}
html[data-theme=light] .blocklyFlyout g:has(>.blocklyPath[fill="${INNER}"])>text.blocklyText,html[data-theme=light] .blocklyFlyout g:has(>.blocklyPath[fill="${INNER}"])>g:not(.blocklyDraggable):not(.blocklyEditableText) text.blocklyText,html[data-theme=light] .blocklyFlyout g:has(>.blocklyPath[fill="${INNER}"])>g.blocklyEditableText>text.blocklyText,html[data-theme=light] .blocklyFlyout g:has(>.blocklyPath[fill="${INNER}"])>g.blocklyEditableText text tspan{fill:#1f2430!important}
html:not([data-theme=light]) #blWs g:has(>.blocklyPath[fill="${INNER}"]) text.blocklyText,html:not([data-theme=light]) .blocklyFlyout g:has(>.blocklyPath[fill="${INNER}"]) text.blocklyText{fill:#eef2f7!important}
#blWs g:has(>.blocklyPath[fill="${INNER}"])>g.blocklyEditableText>rect.blocklyFieldRect,.blocklyFlyout g:has(>.blocklyPath[fill="${INNER}"])>g.blocklyEditableText>rect.blocklyFieldRect{fill:#fff!important;fill-opacity:1!important;stroke:#c5cad3!important}
html:not([data-theme=light]) #blWs g:has(>.blocklyPath[fill="${INNER}"])>g.blocklyEditableText>rect.blocklyFieldRect,html:not([data-theme=light]) .blocklyFlyout g:has(>.blocklyPath[fill="${INNER}"])>g.blocklyEditableText>rect.blocklyFieldRect{fill:#3c465c!important;stroke:#526080!important}
html:not([data-theme=light]) #blWs g:has(>.blocklyPath[fill="${INNER}"])>g.blocklyEditableText text.blocklyText,html:not([data-theme=light]) .blocklyFlyout g:has(>.blocklyPath[fill="${INNER}"])>g.blocklyEditableText text.blocklyText{fill:#eef2f7!important}
#blWs g:has(>.blocklyPath[fill="${NAVY}"])>g.blocklyEditableText>rect.blocklyFieldRect{fill:#fff!important;fill-opacity:1!important;stroke:rgba(0,0,0,.15)!important}#blWs g:has(>.blocklyPath[fill="${NAVY}"])>g.blocklyEditableText>text.blocklyText,#blWs g:has(>.blocklyPath[fill="${NAVY}"])>g.blocklyEditableText>text.blocklyText tspan{fill:#1d2030!important}
`; document.head.appendChild(s); }
function mount() {
  if (mounted) return; mounted = true; css();
  let sec = $('v-builder'); if (!sec) { sec = document.createElement('section'); sec.className = 'view'; sec.id = 'v-builder'; sec.hidden = true; ($('main') || document.body).appendChild(sec); }
  const tb = (a, ic, t, cls) => `<button type="button" class="bl-b${cls ? ' ' + cls : ''}" data-a="${a}" id="blT_${a}" title="${t}" aria-label="${t}">${IC[ic]}</button>`;
  sec.innerHTML = `<div class="bl-tb" id="blTb"><div class="bl-row">${tb('reset', 'rst', 'Reset to a new bot')}${tb('import', 'imp', 'Load XML')}${tb('save', 'save', 'Save')}<span class="bl-sp"></span>${tb('undo', 'undo', 'Undo')}${tb('redo', 'redo', 'Redo')}<span class="bl-sp"></span>${tb('zin', 'zin', 'Zoom in', 'sm')}${tb('zout', 'zout', 'Zoom out', 'sm')}${tb('arrange', 'arr', 'Arrange blocks', 'sm')}${tb('sum', 'list', 'Summary', 'sm')}<button type="button" class="bl-b go" id="blRun" title="Run" aria-label="Run">${IC.run}</button>
      <div class="bl-mode" id="blMode"><button type="button" data-m="demo" class="on">Demo</button><button type="button" data-m="real">Real</button></div></div>
    <div class="bl-row">${tb('chart', 'chart', 'Chart')}<select id="blPick" aria-label="Saved bots"></select>${tb('export', 'exp', 'Export XML', 'sm')}${tb('delete', 'del', 'Delete bot', 'sm')}</div></div>
  <div class="bl-st"><span class="chip" id="blChip">Idle</span><p class="bl-msg" id="blMsg"></p></div><div id="blWarn"></div>
  <div class="bl-wsw" id="blWsw"><div class="bl-ws" id="blWs"><p class="muted" style="padding:16px">Loading blocks…</p></div><button type="button" class="bl-tbx" id="blTbx" aria-label="Show blocks" title="Blocks">${IC.tbx}</button></div>
  <div class="bl-sec"><button type="button" id="blLimBtn">Limits <small id="blLimSum"></small></button><div class="bl-body" id="blLim" hidden></div></div>`;
  const ov = document.createElement('div'); ov.className = 'bl-ov'; ov.id = 'blSum'; ov.hidden = true; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Summary');
  ov.innerHTML = `<div class="bl-ovh"><b id="blSumT">Summary</b><button type="button" class="bl-gb" id="blCsv" title="Download CSV" aria-label="Download CSV">${IC.dl}</button><button type="button" class="bl-gb" id="blX" title="Close" aria-label="Close">${IC.x}</button></div>
    <div class="bl-ovt" id="blTabs" role="tablist"><button type="button" data-t="sum" class="on">Summary</button><button type="button" data-t="tx">Transactions</button><button type="button" data-t="jr">Journal</button><button type="button" data-t="chart">Chart</button></div>
    <div class="bl-ovb" id="blPane"></div><div class="bl-tot" id="blTot"></div>`;
  document.body.appendChild(ov);
  const ts = document.createElement('div'); ts.className = 'bl-tst'; ts.id = 'blToasts'; document.body.appendChild(ts);
  $('blTb').onclick = e => { const b = e.target.closest('button[data-a]'); if (!b) return; const a = b.dataset.a;
    if (a === 'sum') return drawer(true, 'sum'); if (a === 'chart') return drawer(true, 'chart');
    if (a === 'export') return exportXml(); if (a === 'delete') return delBot();
    if (a === 'reset') return resetWs();
    if (!ws) return;
    if (a === 'import') importSheet(); else if (a === 'save') save().catch(er => toast({ level: 'bad', title: er.message })); else if (a === 'arrange') arrange();
    else if (a === 'undo') ws.undo(false); else if (a === 'redo') ws.undo(true); else if (a === 'zin' || a === 'zout') { const m = ws.getMetrics(); ws.zoom(m.viewWidth / 2, m.viewHeight / 2, a === 'zin' ? 1 : -1); } };
  $('blRun').onclick = runStop; $('blTbx').onclick = () => toolboxOpen(!$('blWs').classList.contains('tbo'));
  $('blX').onclick = () => drawer(false); $('blCsv').onclick = csvOut;
  $('blTabs').onclick = e => { const b = e.target.closest('button[data-t]'); if (!b) return; drawer(true, b.dataset.t); };
  $('blPane').onclick = e => { const a = e.target.closest('[data-act]'); if (a) { const k = a.dataset.act; if (k === 'run') runStop(); else if (k === 'clear') resetRun(); return; }
    const r = e.target.closest('.bl-txr'); if (!r) return; txOpen = txOpen === r.dataset.id ? null : r.dataset.id; paintDrawer(true); };
  try { const t = localStorage.getItem(NS + '.tab'); if (['sum', 'tx', 'jr', 'chart'].includes(t)) drTab = t; } catch (er) { }
  $('blPick').onchange = e => { const id = e.target.value; confirmDiscard().then(ok => { if (ok) open(id); else e.target.value = cur && cur.id || ''; }); };
  document.querySelectorAll('#blMode button').forEach(b => b.onclick = () => { if ((view() || {}).on) return; mode = b.dataset.m; paintMode(); });
  $('blLimBtn').onclick = () => { limOpen = !limOpen; $('blLim').hidden = !limOpen; };
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && drOpen && !document.querySelector('.bl-dlg,.sheet-wrap')) drawer(false); });
  const obs = new MutationObserver(() => { if (sec.hidden && drOpen) drawer(false); }); obs.observe(sec, { attributes: true, attributeFilter: ['hidden'] });
}
function paintMode() { document.querySelectorAll('#blMode button').forEach(b => { b.classList.toggle('on', b.dataset.m === mode); b.classList.toggle('real', b.dataset.m === 'real'); }); const r = $('blRun'); if (r) r.classList.toggle('real', mode === 'real' && !(view() || {}).on); }
function resetWs() { confirmDiscard().then(ok => { if (ok) pickTemplate(); }); }
function toolboxOpen(on) { const el = $('blWs'), w = $('blWsw'); if (!el || !ws) return; el.classList.toggle('tbo', on); w.classList.toggle('tbo', on);
  const tb = ws.getToolbox && ws.getToolbox(); try { if (tb) { if (!on) tb.clearSelection && tb.clearSelection(); tb.position && tb.position(); } window.Blockly.svgResize(ws); } catch (e) { }
  const d = el.querySelector('.blocklyToolboxDiv'); w.style.setProperty('--tbw', ((d && d.offsetWidth) || 0) + 'px'); $('blTbx').setAttribute('aria-label', on ? 'Hide blocks' : 'Show blocks'); }
/* iOS-style dialog: used for bot prompts (Set target profit, Set stop loss…) and bot popups */
function dialog({ title, text, input, def, ok = 'OK', cancel = 'Cancel' }) { return new Promise(res => {
  const w = document.createElement('div'); w.className = 'bl-dlg'; w.innerHTML = `<div role="alertdialog" aria-modal="true"><h4>${esc(title || '')}</h4>${text ? `<p>${esc(text)}</p>` : ''}${input ? `<input id="blDlgIn" ${input === 'number' ? 'type="text" inputmode="decimal"' : 'type="text"'} value="${esc(def == null ? '' : def)}" autocomplete="off">` : ''}<div class="bt">${cancel ? `<button type="button" data-v="0">${esc(cancel)}</button>` : ''}<button type="button" data-v="1">${esc(ok)}</button></div></div>`;
  document.body.appendChild(w); const i = w.querySelector('input'); if (i) setTimeout(() => { i.focus(); i.select(); }, 30);
  const done = v => { w.remove(); res(v); };
  w.onclick = e => { const b = e.target.closest('button[data-v]'); if (!b) return; if (b.dataset.v === '0') return done(null); done(i ? i.value : true); };
  if (i) i.onkeydown = e => { if (e.key === 'Enter') done(i.value); else if (e.key === 'Escape') done(null); }; }); }

/* ---------- Blockly ---------- */
function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.async = false; s.onload = res; s.onerror = () => rej(new Error('Could not load ' + src)); document.head.appendChild(s); }); }
async function loadBlockly() {
  if (window.Blockly && window.Blockly.Blocks && window.Blockly.Blocks.controls_if) return;
  let err; for (const base of CDN) { try { if (!window.Blockly) await loadScript(base + 'blockly_compressed.js'); await loadScript(base + 'blocks_compressed.js'); await loadScript(base + 'msg/en.js'); if (window.Blockly && window.Blockly.Blocks.controls_if) { window.__bldCdn = base; return; } } catch (e) { err = e; } }
  throw err || new Error('Blocks did not load');
}
const NAVY = '#2a3052', INNER = '#e6e8ec';
const C = { trade: NAVY, buy: INNER, sell: INNER, after: INNER, ana: INNER, ind: INNER, util: INNER };
const CATC = { trade: '#4a5bd4', buy: '#24945f', sell: '#c0662f', after: '#7c4ddb', ana: '#1f8fc4', ind: '#11998e', util: '#5d6b80' };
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
  for (const j of J) if (['before_purchase', 'during_purchase', 'after_purchase', 'tick_analysis'].includes(j.type)) j.colour = NAVY;
  B.common.defineBlocks(B.common.createBlockDefinitionsFromJsonArray(J));
  /* purchase lists follow the trade type of the bot */
  for (const t of ['purchase', 'ask_price', 'payout']) { const base = B.Blocks[t].init; B.Blocks[t].init = function () { base.call(this); const f = this.getField('PURCHASE_LIST'); const self = this;
    f.menuGenerator_ = function () { const tt = TT[tradeTypeOf(self)] || TT.risefall; return tt[1].map(k => [CT[k], k]); }; }; }
  /* trade options: duration + stake, plus prediction (digits) or barrier (Higher/Lower) like Deriv */
  B.Blocks.trade_definition_tradeoptions = {
    init() { this.appendDummyInput().appendField('Duration').appendField(new Loose([['Ticks', 't'], ['Seconds', 's'], ['Minutes', 'm'], ['Hours', 'h'], ['Days', 'd']]), 'DURATIONTYPE_LIST');
      this.appendValueInput('DURATION').setCheck('Number'); this.appendDummyInput().appendField('Stake').appendField(new Loose([['USD', 'USD']]), 'CURRENCY_LIST'); this.appendValueInput('AMOUNT').setCheck('Number');
      this.setInputsInline(true); this.setPreviousStatement(true); this.setColour(INNER); this.hasPred = false; this.hasBar = false; },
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
    componentStyles: dark ? { workspaceBackgroundColour: '#14171e', toolboxBackgroundColour: '#121419', toolboxForegroundColour: '#e6e8ec', flyoutBackgroundColour: '#171a20', flyoutForegroundColour: '#d6d9df', flyoutOpacity: 0.97, scrollbarColour: '#3a3f4a', scrollbarOpacity: 0.6, insertionMarkerColour: '#ffffff', insertionMarkerOpacity: 0.3, cursorColour: '#d4af37' }
      : { workspaceBackgroundColour: '#ffffff', toolboxBackgroundColour: '#ffffff', toolboxForegroundColour: '#12151b', flyoutBackgroundColour: '#eef0f4', flyoutForegroundColour: '#12151b', flyoutOpacity: 0.97, scrollbarColour: '#c5cad3' },
    fontStyle: { family: '-apple-system, BlinkMacSystemFont, "SF Pro Text", Inter, Roboto, sans-serif', weight: '500', size: 12 },
    /* v4.37.8: every built-in Blockly style uses the clean classic Binary Bot inner-block grey instead of the default rainbow colours */
    blockStyles: (() => { const st = { colourPrimary: INNER, colourSecondary: INNER, colourTertiary: '#b8bec8', hat: '' }; const o = {};
      for (const k of ['logic_blocks', 'loop_blocks', 'math_blocks', 'text_blocks', 'list_blocks', 'colour_blocks', 'variable_blocks', 'variable_dynamic_blocks', 'procedure_blocks', 'hat_blocks']) o[k] = Object.assign({}, st); return o; })() }); }
let themeObs = null;
function watchTheme() { if (themeObs) return; themeObs = new MutationObserver(() => { if (!ws) return; const want = document.documentElement.dataset.theme === 'light' ? 'atslight' : 'atsdark'; if (ws.getTheme && ws.getTheme().name === want) return; try { ws.setTheme(theme()); } catch (e) { } });
  themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); }
const SH_NUM = v => `<shadow type="math_number"><field name="NUM">${v}</field></shadow>`;
const IND = (t, extra) => `<block type="${t}"><statement name="STATEMENT"><block type="input_list"><value name="INPUT_LIST"><block type="ticks"></block></value><next><block type="period"><value name="PERIOD">${SH_NUM(10)}</value>${extra ? '<next>' + extra + '</next>' : ''}</block></next></block></statement></block>`;
function toolbox() {
  const cat = (name, colour, xml) => `<category name="${name}" colour="${colour}">${xml}</category>`;
  const b = (t, inner) => `<block type="${t}">${inner || ''}</block>`;
  return `<xml>
  ${cat('Trade parameters', CATC.trade, TD_XML() + b('trade_definition_tradeoptions', `<mutation has_first_barrier="false" has_second_barrier="false" has_prediction="false"></mutation><field name="DURATIONTYPE_LIST">t</field><value name="DURATION">${SH_NUM(5)}</value><value name="AMOUNT">${SH_NUM(0.35)}</value>`))}
  ${cat('Purchase conditions', CATC.buy, b('before_purchase') + b('purchase') + b('ask_price') + b('payout'))}
  ${cat('Sell conditions', CATC.sell, b('during_purchase') + b('check_sell') + b('sell_at_market') + b('sell_price'))}
  ${cat('Restart trading', CATC.after, b('after_purchase') + b('contract_check_result') + b('read_details') + b('trade_again'))}
  ${cat('Ticks & candles', CATC.ana, b('tick_analysis') + b('tick') + b('last_digit') + b('ticks') + b('lastDigitList') + b('check_direction') + b('ohlc') + b('ohlc_values') + b('get_ohlc', `<value name="CANDLEINDEX">${SH_NUM(1)}</value>`) + b('read_ohlc', `<value name="CANDLEINDEX">${SH_NUM(1)}</value>`) + b('read_ohlc_obj') + b('is_candle_black') + b('ohlc_values_in_list'))}
  ${cat('Indicators', CATC.ind, IND('sma_statement') + IND('smaa_statement') + IND('ema_statement') + IND('emaa_statement') + IND('rsi_statement') + IND('rsia_statement') + IND('bb_statement', `<block type="std_dev_multiplier_up"><value name="UPMULTIPLIER">${SH_NUM(2)}</value><next><block type="std_dev_multiplier_down"><value name="DOWNMULTIPLIER">${SH_NUM(2)}</value></block></next></block>`)
    + `<block type="macda_statement"><statement name="STATEMENT"><block type="input_list"><value name="INPUT_LIST"><block type="ticks"></block></value><next><block type="fast_ema_period"><value name="FAST_EMA_PERIOD">${SH_NUM(12)}</value><next><block type="slow_ema_period"><value name="SLOW_EMA_PERIOD">${SH_NUM(26)}</value><next><block type="signal_ema_period"><value name="SIGNAL_EMA_PERIOD">${SH_NUM(9)}</value></block></next></block></next></block></next></block></statement></block>`)}
  ${cat('Utility', CATC.util, b('balance') + b('total_profit') + b('total_runs') + b('notify', `<value name="MESSAGE"><shadow type="text"><field name="TEXT">Hello</field></shadow></value>`) + b('text_print', `<value name="TEXT"><shadow type="text"><field name="TEXT">abc</field></shadow></value>`) + b('epoch') + b('timeout', `<value name="SECONDS">${SH_NUM(1)}</value>`) + b('block_holder'))}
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
  const narrow = false;
  ws = B.inject(el, { toolbox: toolbox(), horizontalLayout: narrow, media: (window.__bldCdn || CDN[0]) + 'media/', theme: theme(), renderer: 'thrasos', trashcan: true, move: { scrollbars: true, drag: true, wheel: true }, zoom: { controls: false, wheel: true, pinch: true, startScale: START, maxScale: 2, minScale: 0.3, scaleSpeed: 1.15 }, grid: { spacing: 24, length: 2, colour: 'rgba(127,127,127,.18)', snap: true }, sounds: false, toolboxPosition: 'start' });
  ws.addChangeListener(e => { if (e.type === B.Events.BLOCK_DRAG && !e.isStart && el.classList.contains('tbo')) setTimeout(() => toolboxOpen(false), 0); if (suppress || e.isUiEvent) return; dirty = true; checkUnknown(); paint(); });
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
function placeVt() { }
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
async function open(id) { const d = await api('GET', '/api/builder/bot?id=' + encodeURIComponent(id)); await ensureWs(); let x = d.bot.xml; try { const k = JSON.parse(localStorage.getItem(LS_SRC + d.bot.id) || 'null'); if (k && k.srv === x && k.src) x = k.src; } catch (e) { } const unk = loadXml(x); cur = { id: d.bot.id, name: d.bot.name }; try { localStorage.setItem(LS_CUR, cur.id); } catch (e) { }
  paintPick(); paint(); if (unk.length) toast({ level: 'warn', title: 'Not supported yet: ' + unk.join(', ') }); }
async function newBot(xml, name) { await ensureWs(); const unk = loadXml(xml || starterXml()); cur = { id: null, name: name || 'New bot' }; dirty = !!xml; paintPick(); paint(); return unk; }
function confirmDiscard() { if (!dirty || !ws) return Promise.resolve(true); return A().ask({ title: 'Discard changes?', text: 'This bot has changes that are not saved.', ok: 'Discard', danger: true }); }
async function askName(def) { return new Promise(res => { A().ask({ title: 'Bot name', html: `<input class="field" id="blNameIn" maxlength="40" value="${esc(def || '')}" placeholder="My bot">`, ok: 'Save' }).then(ok => res(ok ? (window.__blName || '').trim() : null)); setTimeout(() => { const i = $('blNameIn'); if (i) { i.focus(); i.select(); window.__blName = i.value; i.oninput = () => { window.__blName = i.value; }; } }, 60); }); }
async function save(runXml) { if (!ws) return; let name = cur && cur.name; if (!cur || !cur.id) { name = await askName(name && name !== 'New bot' ? name : ''); if (!name) return false; }
  const d = await api('POST', '/api/builder/save', { id: cur && cur.id || undefined, name, xml: runXml || xmlOut() }); bots = d.bots || bots; cur = { id: d.bot.id, name: d.bot.name }; dirty = false; try { localStorage.setItem(LS_CUR, cur.id); if (runXml) localStorage.setItem(LS_SRC + cur.id, JSON.stringify({ src: xmlOut(), srv: runXml })); else localStorage.removeItem(LS_SRC + cur.id); } catch (e) { }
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
/* Deriv "prompt" blocks (Set target profit $, Set stop loss $ …) are asked here in an iOS-style dialog before the run; the answers go to the server as plain numbers/text, the editor keeps the prompts. */
const LS_PV = NS + '.pv', LS_SRC = NS + '.src.';
function promptBlocks() { return ws ? ws.getAllBlocks(false).filter(b => (b.type === 'text_prompt_ext' || b.type === 'text_prompt') && !b.isInFlyout && b.isEnabled()) : []; }
async function askPrompts() { const list = promptBlocks(); if (!list.length) return { xml: null };
  let mem = {}; try { mem = JSON.parse(localStorage.getItem(LS_PV) || '{}') || {}; } catch (e) { }
  const vals = {};
  for (const b of list) { const num = (b.getFieldValue('TYPE') || 'TEXT') === 'NUMBER'; let msg = b.type === 'text_prompt' ? (b.getFieldValue('TEXT') || '') : '';
    if (!msg) { const c = b.getInputTargetBlock && b.getInputTargetBlock('TEXT'); msg = (c && c.getField('TEXT') && c.getFieldValue('TEXT')) || ''; }
    const key = (cur && cur.id || 'new') + '|' + msg;
    for (;;) { const v = await dialog({ title: msg || (num ? 'Enter a number' : 'Enter a value'), input: num ? 'number' : 'text', def: mem[key] });
      if (v == null) return null; const s = String(v).trim().replace(',', '.');
      if (num && !isFinite(parseFloat(s))) { toast({ level: 'warn', title: 'Enter a number' }); continue; }
      vals[b.id] = num ? String(parseFloat(s)) : String(v); mem[key] = vals[b.id]; break; } }
  try { localStorage.setItem(LS_PV, JSON.stringify(mem)); } catch (e) { }
  const B = window.Blockly, dom = B.Xml.workspaceToDom(ws, false);
  for (const [id, v] of Object.entries(vals)) { const el = dom.querySelector(`block[id="${CSS.escape(id)}"]`); if (!el) continue; const num = list.find(b => b.id === id).getFieldValue('TYPE') === 'NUMBER';
    const nb = B.utils.xml.textToDom(num ? `<block type="math_number"><field name="NUM">${esc(v)}</field></block>` : `<block type="text"><field name="TEXT">${esc(v)}</field></block>`);
    const n2 = el.ownerDocument.importNode ? el.ownerDocument.importNode(nb, true) : nb; const nx = [...el.children].find(k => k.tagName.toLowerCase() === 'next'); if (nx) n2.appendChild(nx); el.parentNode.replaceChild(n2, el); }
  for (const el of dom.querySelectorAll('[id]')) if (el.tagName.toLowerCase() === 'block' || el.tagName.toLowerCase() === 'shadow') el.removeAttribute('id');
  dom.setAttribute('xmlns', 'https://developers.google.com/blockly/xml'); dom.setAttribute('is_dbot', 'true'); dom.setAttribute('collection', 'false');
  return { xml: B.Xml.domToPrettyText(dom) }; }
async function runStop() {
  const v = view(); try {
    if (v && v.on) { await R().act('POST', '/api/builder/stop'); return; }
    if (unknown.length) return toast({ level: 'bad', title: 'Not supported yet: ' + unknown.join(', '), text: 'Remove those blocks first.' });
    const pr = await askPrompts(); if (pr === null) return;
    if (pr.xml) { const ok = await save(pr.xml); if (!ok) return; }
    else if (dirty || !cur || !cur.id) { const ok = await save(); if (!ok) return; }
    const b = bots.find(x => x.id === cur.id); if (b && !b.ok) return toast({ level: 'bad', title: 'Fix the bot first', text: (b.errors || []).join(' · ') });
    if (mode === 'real' && !(await A().ask({ title: 'Run on REAL money?', text: `“${cur.name}” will buy real contracts. Your limits still apply: max stake ${money(guards && guards.max_stake)}, daily stop ${money(guards && guards.day_sl)}.`, ok: 'Run on Real', real: true }))) return;
    startAt = Date.now(); drawer(true, drTab === 'chart' ? 'chart' : 'sum');
    await R().act('POST', '/api/builder/start', { id: cur.id, mode }); toast({ level: 'ok', title: `${cur.name} running · ${mode === 'real' ? 'REAL' : 'Demo'}` });
  } catch (e) { startAt = 0; toast({ level: 'bad', title: e.message }); } }
function paintLimits() { const el = $('blLim'); if (!el || !guards) return; const g = guards, on = (view() || {}).on;
  $('blLimSum').textContent = `max ${money(g.max_stake)} · stop ${money(g.day_sl)} · target ${money(g.day_tp)}`;
  const sig = JSON.stringify(g) + on; if (el.dataset.sig === sig) return; el.dataset.sig = sig;
  const f = (k, nm, step) => `<div><label for="blG_${k}">${nm}</label><input id="blG_${k}" type="number" inputmode="decimal" step="${step}" value="${esc(g[k])}" ${on ? 'disabled' : ''}></div>`;
  el.innerHTML = `<div class="bl-g">${f('max_stake', 'Max stake $', '0.01')}${f('day_sl', 'Daily stop $', '0.5')}${f('day_tp', 'Daily target $', '0.5')}${f('max_consec', 'Max losses in a row', '1')}${f('min_gap_s', 'Seconds between buys', '1')}${f('per_hour', 'Buys per hour', '1')}</div>
    <p class="muted small" style="margin:8px 0">${esc((H && H.limitsNote) || 'The server enforces these. A bot cannot change them.')}</p><button type="button" class="btn sm primary" id="blGSave" ${on ? 'disabled' : ''}>Save limits</button>`;
  $('blGSave').onclick = async () => { const body = {}; for (const k of Object.keys(g)) { const i = $('blG_' + k); if (i) body[k] = +i.value; } try { const d = await api('POST', '/api/builder/guards', body); guards = d.guards; el.dataset.sig = ''; paintLimits(); toast({ level: 'ok', title: 'Limits saved' }); } catch (e) { toast({ level: 'bad', title: e.message }); } }; }
const view = () => R() && R().st && R().st.builder;
/* ---------- run panel (Summary | Transactions | Journal), like Deriv Bot ---------- */
let drOpen = false, drTab = 'sum', txOpen = null, txRows = [], txAt = 0, txSig = '', txBusy = false, drSig = '', startAt = 0, logMark = null;
const LS_RESET = NS + '.reset';
const resetMap = () => { try { return JSON.parse(localStorage.getItem(LS_RESET) || '{}') || {}; } catch (e) { return {}; } };
const botKey = () => (cur && cur.id) || 'new';
const since = () => +resetMap()[botKey()] || 0;
const tfmt = (t, d) => new Intl.DateTimeFormat('en-GB', Object.assign({ timeZone: 'Asia/Bahrain', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }, d ? { day: '2-digit', month: 'short' } : {})).format(new Date(t * 1000)).replace(',', '');
const CTL = { CALL: ['Rise', 'R'], PUT: ['Fall', 'F'], CALLE: ['Rise=', 'R'], PUTE: ['Fall=', 'F'], DIGITEVEN: ['Even', 'E'], DIGITODD: ['Odd', 'O'], DIGITOVER: ['Over', 'O'], DIGITUNDER: ['Under', 'U'], DIGITMATCH: ['Matches', 'M'], DIGITDIFF: ['Differs', 'D'], HIGHER: ['Higher', 'H'], LOWER: ['Lower', 'L'] };
const f2 = x => (Math.round((+x || 0) * 100) / 100).toFixed(2);
function drawer(open, tab) { if (tab) { drTab = tab; try { localStorage.setItem(NS + '.tab', drTab); } catch (er) { } }
  drOpen = !!open; const o = $('blSum'); if (!o) return; o.hidden = !drOpen; document.body.classList.toggle('bl-ovon', drOpen);
  document.querySelectorAll('#blTabs button').forEach(b => b.classList.toggle('on', b.dataset.t === drTab));
  if (drOpen) { loadTx(true); paintDrawer(true); } else chartStop(); }
async function loadTx(force) { if (txBusy || (!force && Date.now() - txAt < 4000)) return; txBusy = true;
  try { const d = await api('GET', '/api/history?limit=400&bot=builder'); txRows = (d.rows || []).filter(h => h.bot_id === 'builder'); txAt = Date.now(); paintDrawer(true); } catch (e) { } finally { txBusy = false; } }
function myRows() { const v = view() || {}, nm = 'Builder: ' + ((cur && cur.name) || ''), t0 = since(), m = (v.on && v.mode) || mode;
  return txRows.filter(h => h.why === nm && (h.t || 0) > t0 && (h.mode || 'demo') === m).sort((a, b) => (b.t || 0) - (a.t || 0)); }
function sumOf(rows) { const o = { stake: 0, payout: 0, runs: 0, won: 0, lost: 0, pnl: 0 };
  for (const h of rows) { o.runs++; o.stake += +h.buy_price || +h.stake || 0; if (h.status === 'settled') { const pr = +h.profit || 0; o.pnl += pr; if (pr > 0) { o.won++; o.payout += (+h.buy_price || +h.stake || 0) + pr; } else o.lost++; } }
  for (const k of ['stake', 'payout', 'pnl']) o[k] = Math.round(o[k] * 100) / 100; return o; }
function paintTot(rows, v) { const el = $('blTot'); if (!el) return; if (drTab === 'jr') { el.hidden = true; return; } el.hidden = false; const totL = el.scrollLeft;
  const s = sumOf(rows), st = (R() && R().st) || {}, a = st.account || {}, m = (v.on && v.mode) || mode, cl = x => x > 0 ? 'up' : x < 0 ? 'dn' : '';
  el.innerHTML = `<table><tr><th>Account</th><th>No. of runs</th><th>Total stake</th><th>Total payout</th><th>Win</th><th>Loss</th><th>Total profit/loss</th><th>Balance</th></tr>
    <tr><td>${esc(a.prefix || (m === 'real' ? 'Real' : 'Demo'))}</td><td>${s.runs}</td><td>${f2(s.stake)}</td><td>${f2(s.payout)}</td><td class="up">${s.won}</td><td class="dn">${s.lost}</td><td class="${cl(s.pnl)}">${f2(s.pnl)}</td><td>${a.balance != null ? esc(f2(a.balance) + ' ' + (a.currency || 'USD')) : '—'}</td></tr></table>`;; if (totL) el.scrollLeft = totL; }
function pnlOf(h, v) { return h.status === 'settled' ? +h.profit : (v.open && String(v.open.contract_id) === String(h.contract_id) && v.open.profit != null ? +v.open.profit : null); }
function paintDrawer(force) {
  if (!mounted || !$('blPane')) return; const v = view() || {}, on = !!v.on, rows = myRows(), lg = (v.log || []).filter(x => x.t > since());
  const r = v.run || {}; const want = (r.runs || 0) + ':' + (v.open ? v.open.contract_id : '') + ':' + on; if (want !== txSig) { txSig = want; if (drOpen || on) loadTx(true); }
  const sb = $('blT_sum'); if (sb) sb.classList.toggle('dot', on); const t1 = $('blTabs').querySelector('[data-t=sum]'); if (t1) t1.innerHTML = 'Summary' + (on ? '<i></i>' : '');
  if (!on && startAt && Date.now() - startAt > 8000) startAt = 0;
  if (!drOpen) return; const acct = ((R() && R().st) || {}).account || {};
  const sig = drTab + JSON.stringify([rows.length, rows[0] && rows[0].status, rows[0] && rows[0].profit, rows[0] && rows[0].exit_spot, lg.length, lg.length && lg[lg.length - 1].t, on, v.running, v.open && v.open.profit, v.open && v.open.contract_id, txOpen, v.status, !!startAt, acct.balance, mode, document.documentElement.dataset.theme]);
  if (!force && sig === drSig) return; drSig = sig; const pane = $('blPane');
  document.querySelectorAll('#blTabs button').forEach(b => b.classList.toggle('on', b.dataset.t === drTab));
  paintTot(rows, v);
  if (drTab === 'chart') { if (!$('blCh')) pane.innerHTML = `<div class="bl-chw"><div class="bl-chh"><span id="blChS"></span><b id="blChP">—</b></div><canvas id="blCh"></canvas><div class="bl-chl"><span class="e">Entry</span><span class="w">Win exit</span><span class="l">Loss exit</span></div></div>`;
    chartStart(chartSym(rows)); chartDraw(); return; }
  chartStop(); const st = pane.scrollTop, tw0 = pane.querySelector('.bl-tw'), twL = tw0 ? tw0.scrollLeft : 0, twT = tw0 ? tw0.scrollTop : 0; // v4.38.1: keep the trade table's side scroll across updates
  if (drTab === 'sum') { const last = rows[0], opn = v.open, settledRecent = last && last.status === 'settled' && last.settled_t && Date.now() / 1000 - last.settled_t < 4;
    const starting = (v.running || startAt) && !opn && !(r.runs) && !rows.some(h => h.t * 1000 >= (startAt || Date.now()) - 5000);
    const pill = on || startAt ? (starting ? ['', 'Bot is starting…'] : ['run', 'Bot is running…']) : (rows.length || lg.length || v.status === 'halted') ? ['', 'Bot has stopped.'] : ['idle', 'Bot is not running'];
    const step = opn ? 1 : on ? (settledRecent ? 2 : starting ? 0 : 0) : last ? (last.status === 'settled' ? 2 : 1) : -1;
    const amt = opn ? opn.stake : v.stake != null ? v.stake : last ? (+last.buy_price || +last.stake) : null, cid = opn ? opn.contract_id : last ? last.contract_id : null;
    const ctl = on ? `<button type="button" class="bl-rb" data-act="run" aria-label="Stop" title="Stop">${IC.stop}</button><button type="button" class="bl-rb cl" disabled aria-label="Clear" title="Clear">${IC.trash}</button>`
      : `<button type="button" class="bl-rb go${mode === 'real' ? ' real' : ''}" data-act="run" aria-label="Run" title="Run">${IC.run}</button><button type="button" class="bl-rb cl" data-act="clear" aria-label="Clear" title="Clear" ${rows.length || lg.length ? '' : 'disabled'}>${IC.trash}</button>`;
    const prog = `<div class="bl-prog">${[['Attempting to Buy', step >= 0 && amt != null ? 'Buy amount: ' + f2(amt) : ''], ['Buy succeeded', step >= 1 && cid ? 'ID: ' + cid : ''], ['Contract closed', '']].map((x, i) => `<div class="${i <= step ? 'on' : ''}"><span>${x[0]}</span><i></i>${x[1] ? `<em>${esc(x[1])}</em>` : ''}</div>`).join('')}</div>`;
    const tbl = rows.length ? `<div class="bl-tw"><table class="bl-tt"><thead><tr><th>Timestamp</th><th>Reference</th><th>Trade Type</th><th>Entry Spot</th><th>Exit Spot</th><th>Buy Price</th><th>Profit/Loss</th><th>Status</th></tr></thead><tbody>${rows.slice(0, 300).map(h => { const set = h.status === 'settled', pr = pnlOf(h, v), bar = h.barrier != null && h.barrier !== '' ? ' ' + esc(h.barrier) : '';
        return `<tr><td class="mu">${tfmt(h.t, true)}</td><td>${esc(h.contract_id)}</td><td>${esc(h.contract_type || '')}${bar}</td><td>${h.entry_spot != null ? esc(h.entry_spot) : ''}</td><td>${h.exit_spot != null ? esc(h.exit_spot) : ''}</td><td>${f2(+h.buy_price || +h.stake)}</td><td class="${pr == null ? '' : pr > 0 ? 'up' : pr < 0 ? 'dn' : ''}">${pr == null ? '' : f2(pr)}</td><td class="${set ? '' : 'pend'}">${set ? 'Settled' : 'Pending'}</td></tr>`; }).join('')}</tbody></table></div>`
      : `<div class="bl-empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 19V5M4 19h16M8 15l3-4 3 2 5-6"/></svg>${on ? 'Waiting for the first contract…' : 'When you’re ready to trade, hit <b>Run</b>. You’ll be able to track your bot’s performance here.'}</div>`;
    pane.innerHTML = `<div class="bl-ctl">${ctl}</div><span class="bl-pill ${pill[0]}">${pill[1]}</span>${prog}${tbl}`; }
  else if (drTab === 'tx') {
    pane.innerHTML = rows.length ? `<ul class="bl-tx">${rows.map(h => { const ct = CTL[h.contract_type] || [h.contract_type || '?', '?'], set = h.status === 'settled', pr = pnlOf(h, v), id = String(h.contract_id);
      const cls = set ? (pr > 0 ? 'up' : 'dn') : ''; const bar = h.barrier != null && h.barrier !== '' ? ' ' + esc(h.barrier) : '';
      return `<li><button type="button" class="bl-txr" data-id="${esc(id)}"><span class="bl-txi ${cls}">${esc(ct[1])}</span><span><b>${esc(ct[0])}${bar} · ${esc(h.symbol || '')}</b><small>${h.entry_spot != null ? esc(h.entry_spot) : '—'} → ${h.exit_spot != null ? esc(h.exit_spot) : set ? '—' : '…'} · ${tfmt(h.t)}</small></span>
        <em class="${pr > 0 ? 'up' : pr < 0 ? 'dn' : ''}">${pr == null ? '<span style="opacity:.6">Open</span>' : money(pr, true)}<small>${money(+h.buy_price || +h.stake || 0)}</small></em></button>
        ${txOpen === id ? `<div class="bl-txd"><span>Contract</span><b>#${esc(id)}</b><span>Type</span><b>${esc(h.contract_type || '')}${bar}</b><span>Duration</span><b>${esc(h.duration || '—')}</b><span>Buy price</span><b>${money(+h.buy_price || +h.stake || 0)}</b><span>Payout</span><b>${h.payout ? money(+h.payout) : '—'}</b><span>Profit/loss</span><b class="${cls}">${pr == null ? '—' : money(pr, true)}</b><span>Entry spot</span><b>${h.entry_spot != null ? esc(h.entry_spot) : '—'}</b><span>Exit spot</span><b>${h.exit_spot != null ? esc(h.exit_spot) : '—'}</b><span>Bought</span><b>${tfmt(h.t, true)}</b><span>Closed</span><b>${h.settled_t ? tfmt(h.settled_t, true) : '—'}</b><span>Account</span><b>${h.mode === 'real' ? 'Real' : 'Demo'}</b></div>` : ''}</li>`; }).join('')}</ul>`
      : `<div class="bl-empty">There are no transactions to display.</div>`; }
  else { pane.innerHTML = lg.length ? `<ul class="bl-log">${lg.slice().reverse().map(x => `<li class="${esc(x.k)}"><em>${tfmt(x.t)}</em>${esc(x.m)}</li>`).join('')}</ul>` : `<div class="bl-empty">There are no messages to display.</div>`; }
  pane.scrollTop = st; const tw1 = pane.querySelector('.bl-tw'); if (tw1 && (twL || twT)) { tw1.scrollLeft = twL; tw1.scrollTop = twT; } }
function csvOut() { const rows = myRows(), v = view() || {}; if (!rows.length) return toast({ level: 'warn', title: 'No transactions to download yet' });
  const q = x => { const s = x == null ? '' : String(x); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const lines = [['Timestamp', 'Reference', 'Trade type', 'Symbol', 'Entry spot', 'Exit spot', 'Buy price', 'Profit/loss', 'Status', 'Account'].join(',')].concat(rows.map(h => { const pr = pnlOf(h, v); return [tfmt(h.t, true), h.contract_id, h.contract_type, h.symbol, h.entry_spot, h.exit_spot, f2(+h.buy_price || +h.stake), pr == null ? '' : f2(pr), h.status === 'settled' ? 'Settled' : 'Pending', h.mode === 'real' ? 'Real' : 'Demo'].map(q).join(','); }));
  const nm = ((cur && cur.name) || 'bot').replace(/[^\w\- ]+/g, '').trim() || 'bot', blob = new Blob([lines.join('\n') + '\n'], { type: 'text/csv' }), u = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = u; a.download = nm + ' transactions.csv'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(u); a.remove(); }, 1500); toast({ level: 'ok', title: 'CSV downloaded' }); }
/* live tick chart (public Deriv ticks) with entry/exit markers of this bot's contracts */
let chWs = null, chSym = '', chTicks = [], chPip = 2;
const CH_WS = 'wss://api.derivws.com/trading/v1/options/ws/public'; // v4.39.15: legacy ws.derivws.com is gone
function chartSym(rows) { try { const b = ws && ws.getBlocksByType('trade_definition_market', false)[0]; const s = b && b.getFieldValue('SYMBOL_LIST'); if (s) return s; } catch (e) { } return (rows[0] && rows[0].symbol) || '1HZ10V'; }
function chartStart(sym) { if (chWs && chSym === sym) return; chartStop(); chSym = sym; chTicks = []; const nm = (SYMS.find(x => x[1] === sym) || [sym])[0]; const s = $('blChS'); if (s) s.textContent = nm;
  try { const w = chWs = new WebSocket(CH_WS); w.onopen = () => w.send(JSON.stringify({ ticks_history: sym, count: 150, end: 'latest', style: 'ticks', subscribe: 1 }));
    w.onmessage = e => { if (chWs !== w) return; let d; try { d = JSON.parse(e.data); } catch (er) { return; }
      if (d.history) { chTicks = d.history.times.map((t, i) => [+t, +d.history.prices[i]]); if (d.pip_size != null) chPip = +d.pip_size; }
      else if (d.tick) { chTicks.push([+d.tick.epoch, +d.tick.quote]); if (d.tick.pip_size != null) chPip = +d.tick.pip_size; if (chTicks.length > 300) chTicks.shift(); } else return; chartDraw(); };
    w.onclose = () => { if (chWs === w) { chWs = null; setTimeout(() => { if (drOpen && drTab === 'chart' && !chWs) { chSym = ''; chartStart(sym); } }, 3000); } }; } catch (e) { } }
function chartStop() { const w = chWs; chWs = null; chSym = ''; if (w) try { w.close(); } catch (e) { } }
function chartDraw() { const c = $('blCh'); if (!c || !drOpen || drTab !== 'chart') return; const dpr = window.devicePixelRatio || 1, W = c.clientWidth, H = c.clientHeight; if (!W || !H) return;
  if (c.width !== Math.round(W * dpr)) c.width = Math.round(W * dpr); if (c.height !== Math.round(H * dpr)) c.height = Math.round(H * dpr);
  const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  const light = document.documentElement.dataset.theme === 'light', ink2 = light ? '#8a8f9c' : '#7d8494', rule = light ? '#eceef2' : '#222733', line = light ? '#2a3052' : '#9fb2ff';
  const T = chTicks; if (T.length < 2) { g.fillStyle = ink2; g.font = '12px ' + getComputedStyle(document.body).fontFamily; g.textAlign = 'center'; g.fillText('Loading ticks…', W / 2, H / 2); return; }
  const t0 = T[0][0], t1 = T[T.length - 1][0], v = view() || {}, rows = myRows().filter(h => (h.t || 0) >= t0 - 5);
  let lo = Infinity, hi = -Infinity; for (const p of T) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); }
  for (const h of rows) for (const s of [h.entry_spot, h.exit_spot]) if (s != null && isFinite(+s)) { lo = Math.min(lo, +s); hi = Math.max(hi, +s); }
  const pad = (hi - lo) * 0.12 || 1; lo -= pad; hi += pad; const L = 6, Rr = 58, Tp = 10, Bt = 18;
  const X = t => L + (W - L - Rr) * (t1 === t0 ? 1 : (t - t0) / (t1 - t0)), Y = p => Tp + (H - Tp - Bt) * (1 - (p - lo) / (hi - lo));
  g.font = '10.5px ' + getComputedStyle(document.body).fontFamily; g.textAlign = 'left'; g.textBaseline = 'middle';
  for (let i = 0; i <= 4; i++) { const p = lo + (hi - lo) * i / 4, y = Y(p); g.strokeStyle = rule; g.lineWidth = 1; g.beginPath(); g.moveTo(L, y); g.lineTo(W - Rr, y); g.stroke(); g.fillStyle = ink2; g.fillText(p.toFixed(chPip), W - Rr + 6, y); }
  const grd = g.createLinearGradient(0, Tp, 0, H - Bt); grd.addColorStop(0, light ? 'rgba(42,48,82,.16)' : 'rgba(159,178,255,.18)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.beginPath(); T.forEach((p, i) => i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1]))); g.lineTo(X(t1), H - Bt); g.lineTo(X(t0), H - Bt); g.closePath(); g.fillStyle = grd; g.fill();
  g.beginPath(); T.forEach((p, i) => i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1]))); g.strokeStyle = line; g.lineWidth = 1.6; g.lineJoin = 'round'; g.stroke();
  const dot = (x, y, col) => { g.beginPath(); g.arc(x, y, 4.5, 0, 7); g.fillStyle = col; g.fill(); g.lineWidth = 2; g.strokeStyle = light ? '#fff' : '#0f1218'; g.stroke(); };
  for (const h of rows) { const te = +(h.entry_time || h.t), tx = +(h.exit_time || h.settled_t || 0), pr = pnlOf(h, v);
    if (h.entry_spot != null && te >= t0) { const y = Y(+h.entry_spot); if (h.status !== 'settled') { g.setLineDash([4, 4]); g.strokeStyle = '#2f7cf6'; g.lineWidth = 1; g.beginPath(); g.moveTo(X(Math.min(te, t1)), y); g.lineTo(W - Rr, y); g.stroke(); g.setLineDash([]); } dot(X(Math.min(te, t1)), y, '#2f7cf6'); }
    if (h.status === 'settled' && h.exit_spot != null && tx >= t0 && tx <= t1 + 2) dot(X(Math.min(tx, t1)), Y(+h.exit_spot), pr > 0 ? '#1f9d47' : '#e23b3b'); }
  const lp = T[T.length - 1][1], ly = Y(lp); g.fillStyle = line; g.beginPath(); g.arc(X(t1), ly, 3, 0, 7); g.fill();
  g.fillStyle = light ? '#2a3052' : '#3b4a8f'; g.fillRect(W - Rr + 2, ly - 9, Rr - 4, 18); g.fillStyle = '#fff'; g.fillText(lp.toFixed(chPip), W - Rr + 6, ly);
  g.fillStyle = ink2; g.textAlign = 'left'; g.fillText(tfmt(t0), L, H - 8); g.textAlign = 'right'; g.fillText(tfmt(t1), W - Rr, H - 8);
  const pe = $('blChP'); if (pe) pe.textContent = lp.toFixed(chPip); }
/* bottom-left live toasts from the bot's journal, plus a popup for take-profit / stop-loss style notices */
function feed(v) { if (!Array.isArray(v.log)) return; const lg = v.log; const key = x => x ? x.t + '|' + x.m : '';
  if (logMark == null) { logMark = key(lg[lg.length - 1]); return; } if (!lg.length) return; const lk = key(lg[lg.length - 1]); if (lk === logMark) return;
  let i = lg.length - 1; while (i >= 0 && key(lg[i]) !== logMark) i--; const news = lg.slice(i + 1); logMark = lk;
  const sec = $('v-builder'); if (!sec || sec.hidden) return;
  const fresh = news.filter(x => (x.t || 0) >= Date.now() / 1000 - 60); for (const x of fresh.slice(-3)) btoast(x);
  const pop = fresh.find(x => x.k !== 'info' && /target|take.?profit|stop.?loss|congrat/i.test(x.m || ''));
  if (pop && !document.querySelector('.bl-dlg')) dialog({ title: pop.m, text: (v.run && v.run.name) || '', cancel: null }); }
function btoast(x) { const box = $('blToasts'); if (!box) return; const k = ['ok', 'bad', 'warn'].includes(x.k) ? x.k : 'info';
  const d = document.createElement('div'); d.className = k; d.innerHTML = `<b>${k === 'ok' ? '✓' : k === 'bad' ? '×' : k === 'warn' ? '!' : 'i'}</b><span>${esc(x.m)}</span>`; d.onclick = () => d.remove();
  box.appendChild(d); while (box.children.length > 3) box.firstChild.remove(); setTimeout(() => d.remove(), 5000); }
async function resetRun() { if ((view() || {}).on) return;
  if (!(await A().ask({ title: 'Clear the run panel?', text: 'Summary, Transactions and Journal start fresh for this bot. Your History and Stats are not changed.', ok: 'Clear' }))) return;
  const m = resetMap(); m[botKey()] = Math.floor(Date.now() / 1000); try { localStorage.setItem(LS_RESET, JSON.stringify(m)); } catch (e) { } txOpen = null; paintDrawer(true); toast({ level: 'ok', title: 'Run panel cleared' }); }
function paint() {
  if (!mounted) return; const v = view() || {}, r = v.run || {}, on = !!v.on, rl = (v.mode || mode) === 'real';
  const chip = $('blChip'); const st = v.running ? ['live', 'Running'] : v.open ? ['warn', 'Settling'] : v.status === 'halted' ? ['bad', 'Stopped'] : ['', 'Idle'];
  chip.className = 'chip ' + st[0]; chip.innerHTML = esc(st[1]) + (on && rl ? '<span class="tag real">REAL</span>' : '');
  const run = $('blRun'); run.innerHTML = on ? IC.stop : IC.run; run.className = 'bl-b go' + (on ? ' stop' : mode === 'real' ? ' real' : ''); run.title = on ? 'Stop' : 'Run'; run.setAttribute('aria-label', run.title); run.disabled = R().busy;
  document.querySelectorAll('#blMode button').forEach(b => { b.disabled = on; }); if (on && v.mode && v.mode !== mode) { mode = v.mode; paintMode(); }
  $('blMsg').textContent = on || v.status === 'halted' ? `${r.name ? r.name + ' · ' : ''}${v.msg || ''}` : `Today ${money((v.today || {}).pnl || 0, true)} · ${(v.today || {}).trades || 0} trades`;
  const warn = []; if (unknown.length) warn.push(`Not supported yet: <b>${unknown.map(esc).join(', ')}</b>. Remove these blocks before running.`);
  const sb = cur && cur.id && bots.find(x => x.id === cur.id); if (!unknown.length && sb && !sb.ok && !dirty) warn.push(esc((sb.errors || []).join(' · ')));
  $('blWarn').innerHTML = warn.map(w => `<div class="bl-warn">${w}</div>`).join('');
  paintDrawer(); feed(v);
  paintLimits(); paintMode();
}
/* Starter bots (v4.38.0): thirteen ready-made Martingale + TP $5 + SL $2.50 bots (Differs ones use M12) live as plain XML files in ats/bots/. The first time the ADMIN opens the Builder
 * they are saved into that account's own saved-bots list (same save call as the Save button), once, skipping any name already there. Friends' accounts are not touched. */
const LIB = [['SMA Cross 9/21 Martingale', 'sma_cross_9_21_martingale'], ['EMA Cross 9/21 Martingale', 'ema_cross_9_21_martingale'], ['Bollinger Bands 9/21 Martingale', 'bollinger_bands_9_21_martingale'], ['MACD 12/26/9 Martingale', 'macd_martingale'], ['RSI 14 (80/20) Martingale', 'rsi_14_80_20_martingale'],
  ['Digits Over/Under Martingale', 'digits_over_under_martingale'], ['Digits Even/Odd Martingale', 'digits_even_odd_martingale'], ['Digits O/U Streak Martingale', 'digits_over_under_streak_martingale'], ['Digits E/O Streak Martingale', 'digits_even_odd_streak_martingale'], ['Higher/Lower Auto Barrier Martingale', 'higher_lower_auto_barrier_martingale'],
  ['Differs · Double Digit (M12)', 'differs_double_digit_m12'], ['Differs · Least Digit 100t (M12)', 'differs_least_100t_m12'], ['Differs · Lowest % 25t (M12)', 'differs_lowest_25t_m12']];
const LS_LIB = NS + '.lib.v1';
async function installLib() { if (H) return; // the Analyzer host preloads its own copy
  const me = R() && R().st && R().st.me; if (!me || me.role !== 'admin') return; try { if (localStorage.getItem(LS_LIB)) return; } catch (e) { }
  const have = new Set(bots.map(b => b.name)), todo = LIB.filter(x => !have.has(x[0]));
  if (!todo.length) { try { localStorage.setItem(LS_LIB, '1'); } catch (e) { } return; }
  if (bots.length + todo.length > 40) return toast({ level: 'warn', title: 'Starter bots not added', text: 'Delete a few saved bots first (the limit is 40).' });
  let added = 0;
  try { for (const [name, file] of todo) { const r = await fetch(new URL('bots/' + file + '.xml', location.href).href + '?v=' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw new Error('Could not load ' + file);
      const d = await api('POST', '/api/builder/save', { name, xml: await r.text() }); bots = d.bots || bots; added++; }
    try { localStorage.setItem(LS_LIB, '1'); } catch (e) { } paintPick(); toast({ level: 'ok', title: added + ' starter bots added', text: 'Pick one from the saved-bots list.' }); }
  catch (e) { if (added) paintPick(); toast({ level: 'bad', title: 'Starter bots: ' + e.message }); } }
async function show(on) { if (!on) return; mount(); const sec = $('v-builder'); if (sec) sec.hidden = false; if (H && H.mode && !(view() || {}).on) { const m = H.mode(); if (m === 'demo' || m === 'real') mode = m; } paint();
  try { if (!ws) await ensureWs(); await refreshList(); await installLib(); if (!cur) { let id = null; try { id = localStorage.getItem(LS_CUR); } catch (e) { } const v = view(); if (v && v.on && v.run) id = v.run.bid;
      if (id && bots.some(b => b.id === id)) await open(id); else if (bots[0]) await open(bots[0].id); else await newBot(); }
    else window.Blockly.svgResize(ws); paint(); }
  catch (e) { const el = $('blWs'); if (!ws && el) el.innerHTML = `<p class="muted" style="padding:16px">${esc(e.message)}</p>`; else toast({ level: 'bad', title: e.message }); } }
window.ATSBuilder = { show, render: paint };
})();
