/**
 * ForgeFlow board panel (DSH client half).
 *
 * Read-only view over the snapshot written by generate-board.mjs. The panel
 * lives in the left sidebar entry plus a main panel, and reads the snapshot via
 * the host workspace-files API so no HTTP server or extra state is introduced.
 */
window.__ModuleLoader__.load({
  id: '@local/forgeflow-dsh',
  factory: function (require) {
    try {
      return createPlugin(require);
    } catch (error) {
      if (typeof console !== 'undefined') console.error('[forgeflow-board] init failed', error);
      return { inject: [], apply: function () {} };
    }
  },
});

function createPlugin(require) {
  // <ff-trusted-architecture-template>
  var FF_ARCHITECTURE_TEMPLATE = "<!DOCTYPE html>\n<html lang=\"zh-CN\">\n<head>\n<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'sha256-dAj9GPqM5DBEbu7D3Om1n6q9WEt7IVWZ+8hUZr2+hac='; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; object-src 'none'; connect-src 'none'; frame-src 'none'\">\n<meta charset=\"UTF-8\">\n<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n<title>__FF_TITLE__ · ForgeFlow 架构检视</title>\n<!--\nDerived from Tobi1chi/arch-grower dashboard_template.html\nUpstream commit e2ebc241d0528e93664c5345fd4bbe2cad821fe2\nModified for ForgeFlow: read-only projection, no execution or readiness inference.\nMIT License\n\nCopyright (c) 2026 tobiichieigetsu\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the \"Software\"), to deal\nin the Software without restriction, including without limitation the rights\nto use, copy, modify, merge, publish, distribute, sublicense, and/or sell\ncopies of the Software, and to permit persons to whom the Software is\nfurnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all\ncopies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\nAUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\nLIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\nOUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE\nSOFTWARE.\n\n-->\n<style>\n:root {\n  --ground: #e8ebf4;\n  --band: #dfe3ef;\n  --paper: #ffffff;\n  --ink: #1e2140;\n  --ink-2: #5b6083;\n  --line: #b9bfd6;\n  --blue: #2f6bff;\n  --sun: #ffb21f;\n  --sun-tint: #fff0c7;\n  --violet: #7354f6;\n  --violet-tint: #ece7ff;\n  --lilac: #a9afcb;\n  --green: #12b07a;\n  --green-tint: #d9f5ea;\n  --on-color: #ffffff;\n  --sans: \"SF Pro Rounded\", ui-rounded, \"PingFang SC\", \"HarmonyOS Sans SC\", \"MiSans\",\n          \"Microsoft YaHei UI\", \"Microsoft YaHei\", system-ui, sans-serif;\n  --mono: ui-monospace, \"SF Mono\", \"JetBrains Mono\", Menlo, Consolas, monospace;\n  --ease: cubic-bezier(.2, .8, .2, 1);\n  color-scheme: light;\n}\n@media (prefers-color-scheme: dark) {\n  :root {\n    --ground: #191b2e;\n    --band: #1f2236;\n    --paper: #282b46;\n    --ink: #eef0fa;\n    --ink-2: #a3a8c7;\n    --line: #4a4f74;\n    --sun-tint: #3d3420;\n    --violet-tint: #302a55;\n    --green-tint: #173a33;\n    color-scheme: dark;\n  }\n}\n\n* { box-sizing: border-box; }\nhtml, body { height: 100%; margin: 0; }\nbody {\n  background: var(--ground);\n  color: var(--ink);\n  font: 14px/1.5 var(--sans);\n  -webkit-font-smoothing: antialiased;\n}\nbutton, input { font: inherit; color: inherit; }\nbutton { cursor: pointer; }\ncode, kbd { font-family: var(--mono); }\n:focus-visible { outline: 3px solid var(--blue); outline-offset: 2px; }\n\n.app { height: 100%; display: flex; flex-direction: column; }\n\n/* ── Top bar ─────────────────────────────────────────────── */\n.top {\n  display: flex; flex-wrap: wrap; align-items: center; gap: 14px 24px;\n  padding: 16px 24px;\n  background: var(--paper);\n}\n.brand { position: relative; width: 40px; height: 40px; flex: none; }\n.brand i { position: absolute; display: block; }\n.brand .m-ring { left: 0; top: 0; width: 20px; height: 20px; border: 4px solid var(--sun); border-radius: 50%; }\n.brand .m-square { right: 0; top: 4px; width: 16px; height: 16px; background: var(--blue); border-radius: 4px; }\n.brand .m-stack { left: 10px; bottom: 0; width: 18px; height: 14px; background: var(--violet); border-radius: 4px; }\n.title-block { flex: 1 1 320px; min-width: 0; }\n.title-block h1 {\n  margin: 0; font-size: 20px; line-height: 1.3; font-weight: 800; letter-spacing: -.01em;\n  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;\n}\n.title-block .sub { margin: 2px 0 0; color: var(--ink-2); font-size: 12.5px; }\n.controls { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }\n\n.chip, .pill {\n  display: inline-flex; align-items: center; gap: 7px;\n  height: 32px; padding: 0 12px; border: 0; border-radius: 999px;\n  background: var(--ground); color: var(--ink); font-size: 13px; font-weight: 600;\n  transition: background-color .18s var(--ease), color .18s var(--ease);\n}\n.chip:hover, .pill:hover { background: var(--band); }\n.chip[aria-pressed=\"true\"] { background: var(--ink); color: var(--paper); }\n.chip .n { font-variant-numeric: tabular-nums; }\n.pill.toggle[aria-pressed=\"true\"] { background: var(--ink); color: var(--paper); }\n\n.search {\n  display: inline-flex; align-items: center; gap: 6px;\n  height: 32px; padding: 0 6px 0 12px; border-radius: 999px; background: var(--ground);\n}\n.search input { width: 132px; border: 0; background: transparent; outline: none; font-size: 13px; }\n.search input::-webkit-search-cancel-button { display: none; }\n.search:focus-within { box-shadow: 0 0 0 3px var(--blue); }\nkbd {\n  display: inline-grid; place-items: center; min-width: 20px; height: 20px; padding: 0 5px;\n  border-radius: 6px; background: var(--paper); color: var(--ink-2); font-size: 11px;\n}\n\n/* ── Status shapes: the visual language of the whole page ── */\n.shape { position: relative; display: inline-block; flex: none; width: 14px; height: 14px; }\n.shape.s-solid { background: var(--blue); border-radius: 4px; }\n.shape.s-hole { border: 3px solid var(--sun); border-radius: 50%; }\n.shape.s-fog { background: var(--lilac); border-radius: 50%; transform: scale(.8); }\n.shape.s-super { width: 12px; height: 12px; margin: 0 2px 2px 0; background: var(--violet); border-radius: 3px; }\n.shape.s-super::after {\n  content: \"\"; position: absolute; left: 4px; top: 4px; width: 100%; height: 100%;\n  border-radius: inherit; background: var(--violet); opacity: .45; z-index: -1;\n}\n.shape.s-path { background: var(--on-color); border-radius: 50%; width: 10px; height: 10px; }\n\n/* ── Board ──────────────────────────────────────────────── */\n.main { flex: 1; min-height: 0; display: flex; }\n.board { flex: 1; min-width: 0; overflow: auto; outline: none; }\n.canvas { position: relative; min-width: max-content; min-height: 100%; display: flex; flex-direction: column; }\n.lanes { display: flex; flex: 1; }\n.lane {\n  width: 340px; flex: none;\n  display: flex; flex-direction: column; gap: 12px;\n  padding: 22px 44px 40px;\n}\n.lane:nth-child(even) { background: var(--band); }\n.lane-head { display: grid; grid-template-columns: auto 1fr; column-gap: 10px; align-items: center; margin-bottom: 4px; }\n.lane-no {\n  grid-row: span 2; display: grid; place-items: center;\n  width: 30px; height: 30px; border-radius: 50%;\n  background: var(--ink); color: var(--paper); font-weight: 800; font-size: 14px;\n}\n.lane-head h2 { margin: 0; font-size: 15px; font-weight: 800; line-height: 1.25; }\n.lane-meta { color: var(--ink-2); font-size: 12px; }\n.lane-empty { color: var(--ink-2); font-size: 12.5px; padding: 8px 2px; }\n.fog-zone { display: flex; flex-direction: column; gap: 10px; margin-top: 10px; }\n.fog-head { color: var(--ink-2); font-size: 12px; font-weight: 700; padding-left: 2px; }\nbody.hide-fog .fog-zone { display: none; }\n\n/* ── Cards ──────────────────────────────────────────────── */\n.card {\n  position: relative; z-index: 2;\n  display: grid; grid-template-columns: 22px 1fr; column-gap: 10px;\n  padding: 13px 14px 12px 13px;\n  border: 2px solid transparent; border-radius: 16px;\n  background: var(--paper);\n  cursor: pointer; user-select: none;\n  transition: opacity .2s var(--ease), border-color .2s var(--ease);\n}\n.card .shape { width: 18px; height: 18px; margin-top: 2px; }\n.card .shape.s-super { width: 15px; height: 15px; }\n.card .shape.s-super::after { left: 5px; top: 5px; }\n.card-body { min-width: 0; }\n.card-title { font-weight: 700; font-size: 14px; line-height: 1.35; overflow-wrap: anywhere; }\n.card-spec {\n  margin: 4px 0 0; color: var(--ink-2); font-size: 12.5px; line-height: 1.5;\n  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;\n}\n.card-foot { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 9px; }\n.card-foot code { color: var(--ink-2); font-size: 11.5px; overflow-wrap: anywhere; }\n.tag {\n  display: inline-flex; align-items: center; height: 20px; padding: 0 8px;\n  border-radius: 999px; font-size: 11.5px; font-weight: 700; white-space: nowrap;\n}\n.tag-next { background: var(--sun); color: #2a1d00; }\n.tag-impl { background: var(--ground); color: var(--ink-2); }\n.tag-rel { background: var(--ink); color: var(--paper); display: none; }\n.card.is-up .tag-up, .card.is-down .tag-down { display: inline-flex; }\n.card-tags { display: flex; gap: 6px; margin-left: auto; }\n\n.card.s-hole { background: var(--sun-tint); }\n.card.s-super { background: var(--violet-tint); }\n.card.s-fog { background: transparent; border: 2px dashed var(--lilac); }\n.card:hover { border-color: var(--line); }\n.card.s-fog:hover { border-color: var(--ink-2); }\n.card.is-sel { border: 2px solid var(--ink); }\n.card.on-path { border: 2px solid var(--green); }\n.card.is-sel.on-path { border-color: var(--ink); }\n\n/* Compact: unrelated cards fold down to a single title line. */\n.card.is-compact { padding-top: 8px; padding-bottom: 8px; opacity: .55; }\n.card.is-compact .card-spec,\n.card.is-compact .card-foot,\n.card.is-compact .kids-toggle,\n.card.is-compact .kids { display: none; }\n.card.is-compact .card-title { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\n.card.is-compact:hover { opacity: .9; }\n\n.kids-toggle {\n  grid-column: 2; justify-self: start;\n  margin-top: 8px; height: 26px; padding: 0 10px; border: 0; border-radius: 999px;\n  background: var(--paper); color: var(--violet); font-size: 12px; font-weight: 700;\n}\n.kids { grid-column: 2; margin: 8px 0 0; padding: 0; list-style: none; display: grid; gap: 6px; }\n.kids[hidden] { display: none; }\n.kids li { display: flex; align-items: center; gap: 8px; font-size: 12.5px; }\n.kids li code { margin-left: auto; color: var(--ink-2); font-size: 11px; }\n.kids .shape { width: 11px; height: 11px; }\n.kids .shape.s-hole { border-width: 2px; }\n\n/* ── Wires ──────────────────────────────────────────────── */\n.wires { position: absolute; left: 0; top: 0; z-index: 1; overflow: visible; pointer-events: none; }\n.wire { fill: none; stroke: var(--line); stroke-width: 2; stroke-linecap: round; transition: opacity .2s; }\n.wire.e-tbd { stroke-dasharray: 1 6; }\n.wire.e-fog { stroke: var(--lilac); stroke-dasharray: 7 6; }\n.wire.e-path { stroke: var(--green); stroke-width: 3; }\n.wire.e-active { stroke: var(--ink); stroke-width: 2.5; stroke-dasharray: 9 7; animation: flow .9s linear infinite; }\n.wire.e-dim { opacity: .22; }\n.hit { fill: none; stroke: transparent; stroke-width: 14; pointer-events: stroke; cursor: help; }\n.edge:hover .wire { stroke: var(--ink); opacity: 1; }\n.arrow { fill: var(--line); }\n.arrow.a-ink { fill: var(--ink); }\n.arrow.a-green { fill: var(--green); }\n.arrow.a-fog { fill: var(--lilac); }\n@keyframes flow { to { stroke-dashoffset: -32; } }\n\n.edge-labels { position: absolute; inset: 0; z-index: 3; pointer-events: none; }\n.lab {\n  position: absolute; transform: translate(-50%, -50%);\n  max-width: 82px; padding: 3px 8px; border-radius: 10px;\n  background: var(--paper); color: var(--ink); font-size: 11px; line-height: 1.35; font-weight: 600;\n  text-align: center; overflow-wrap: anywhere;\n  display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden;\n}\n.lab.lab-tbd { background: var(--sun-tint); color: var(--ink-2); font-weight: 500; }\n\n/* ── Inspector ──────────────────────────────────────────── */\n.inspector {\n  width: 368px; flex: none; overflow-y: auto;\n  background: var(--paper); padding: 22px 24px 32px;\n}\n.ins-head { display: grid; grid-template-columns: auto 1fr auto; gap: 14px; align-items: start; margin-bottom: 18px; }\n.ins-head .big { width: 44px; height: 44px; margin-top: 2px; }\n.ins-head .big.s-hole { border-width: 7px; }\n.ins-head .big.s-solid { border-radius: 11px; }\n.ins-head .big.s-super { width: 38px; height: 38px; border-radius: 9px; }\n.ins-head .big.s-super::after { left: 9px; top: 9px; }\n.ins-head h2 { margin: 0; font-size: 20px; line-height: 1.3; font-weight: 800; overflow-wrap: anywhere; }\n.ins-head .status-line { margin-top: 3px; color: var(--ink-2); font-size: 13px; }\n.close {\n  width: 32px; height: 32px; border: 0; border-radius: 50%;\n  background: var(--ground); font-size: 18px; line-height: 1;\n}\n.close:hover { background: var(--band); }\n\n.sec { margin-top: 22px; }\n.sec h3 { margin: 0 0 8px; font-size: 13px; font-weight: 800; }\n.sec h3 .count { color: var(--ink-2); font-weight: 600; margin-left: 4px; }\n.sec p { margin: 0; }\n.muted { color: var(--ink-2); }\n.spec-text { font-size: 14px; line-height: 1.65; overflow-wrap: anywhere; }\n\n.id-row { display: flex; align-items: center; gap: 8px; }\n.id-row code { font-size: 12.5px; padding: 4px 10px; border-radius: 8px; background: var(--ground); overflow-wrap: anywhere; }\n.copy {\n  height: 28px; padding: 0 11px; border: 0; border-radius: 999px;\n  background: var(--ground); font-size: 12px; font-weight: 700;\n}\n.copy:hover { background: var(--band); }\n\n.callout { padding: 12px 14px; border-radius: 14px; font-size: 13px; line-height: 1.55; }\n.callout.sun { background: var(--sun-tint); }\n.callout.green { background: var(--green-tint); }\n.callout.warn { background: var(--sun-tint); }\n.callout + .callout { margin-top: 8px; }\n\n.nb-list { display: grid; gap: 8px; }\n.nb {\n  display: grid; grid-template-columns: 14px 1fr; column-gap: 10px; row-gap: 3px; align-items: center;\n  width: 100%; padding: 10px 12px; border: 0; border-radius: 14px;\n  background: var(--ground); text-align: left;\n}\n.nb:hover { background: var(--band); }\n.nb .nb-label { font-weight: 700; font-size: 13px; overflow-wrap: anywhere; }\n.nb .nb-contract { grid-column: 2; font-size: 12px; color: var(--ink-2); overflow-wrap: anywhere; }\n.nb .nb-contract.tbd { color: #a86d00; }\n@media (prefers-color-scheme: dark) { .nb .nb-contract.tbd { color: var(--sun); } }\n\n.cmd { display: grid; grid-template-columns: 1fr auto; gap: 8px; align-items: center; margin-top: 8px; }\n.cmd code {\n  display: block; padding: 9px 11px; border-radius: 10px; background: var(--ground);\n  font-size: 11.5px; line-height: 1.5; overflow-wrap: anywhere;\n}\n.cmd-note { font-size: 12px; color: var(--ink-2); margin-top: 10px; }\n\n.progress { display: flex; height: 14px; border-radius: 999px; overflow: hidden; background: var(--ground); gap: 3px; }\n.progress span { display: block; height: 100%; }\n.progress .p-done { background: var(--blue); }\n.progress .p-super { background: var(--violet); }\n.progress .p-hole { background: var(--sun); }\n.progress .p-fog { background: var(--lilac); }\n.progress-caption { margin-top: 8px; font-size: 13px; }\n\n.chain { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 10px; }\n.chain button {\n  height: 28px; padding: 0 11px; border: 0; border-radius: 999px;\n  background: var(--paper); font-size: 12.5px; font-weight: 700;\n}\n.chain .sep { width: 10px; height: 2px; background: var(--green); border-radius: 2px; }\n.next-card {\n  display: grid; grid-template-columns: 18px 1fr; column-gap: 10px;\n  width: 100%; padding: 12px 14px; border: 0; border-radius: 16px;\n  background: var(--sun-tint); text-align: left;\n}\n.next-card .shape { width: 16px; height: 16px; margin-top: 2px; }\n.next-card strong { display: block; font-size: 14px; }\n.next-card span.spec { display: block; color: var(--ink-2); font-size: 12.5px; margin-top: 2px; }\n.list { margin: 0; padding-left: 18px; display: grid; gap: 6px; font-size: 13px; line-height: 1.55; }\n.keys { display: grid; grid-template-columns: auto 1fr; gap: 7px 12px; align-items: center; font-size: 13px; }\n.keys kbd { background: var(--ground); justify-self: start; }\n\n.empty { padding: 60px 40px; max-width: 420px; }\n.empty h2 { margin: 0 0 6px; font-size: 18px; }\n\n.toast {\n  position: fixed; left: 50%; bottom: 24px; z-index: 50;\n  padding: 10px 18px; border-radius: 999px; background: var(--ink); color: var(--paper);\n  font-size: 13px; font-weight: 700;\n  transform: translate(-50%, calc(100% + 40px)); visibility: hidden;\n  transition: transform .28s var(--ease), visibility 0s .28s;\n}\n.toast.show { transform: translate(-50%, 0); visibility: visible; transition: transform .28s var(--ease); }\n\n/* ── Morph transitions (View Transitions API) ───────────── */\n::view-transition-group(*) { animation-duration: .34s; animation-timing-function: var(--ease); }\n::view-transition-old(root), ::view-transition-new(root) { animation-duration: .2s; }\n::view-transition-group(sel-card) { border-radius: 16px; overflow: hidden; }\n::view-transition-old(sel-card), ::view-transition-new(sel-card) {\n  height: 100%; width: 100%; object-fit: cover; object-position: left top;\n}\n::view-transition-old(wires), ::view-transition-old(wire-labels) { animation: fade-out .1s both; }\n::view-transition-new(wires), ::view-transition-new(wire-labels) { animation: fade-in .2s .22s both; }\n.wires { view-transition-name: wires; }\n.edge-labels { view-transition-name: wire-labels; }\n@keyframes fade-out { to { opacity: 0; } }\n@keyframes fade-in { from { opacity: 0; } }\n\n/* ── First paint: nodes grow from their shapes, in topological order ── */\nbody.intro .card { animation: grow .55s var(--ease) both; animation-delay: calc(var(--i) * 70ms); }\nbody.intro .card .shape { animation: pop .45s var(--ease) both; animation-delay: calc(var(--i) * 70ms); }\nbody.intro .wires, body.intro .edge-labels { animation: fade-in .45s both; animation-delay: var(--wire-delay, .4s); }\n@keyframes grow {\n  from { clip-path: circle(0 at 22px 22px); }\n  to { clip-path: circle(150% at 22px 22px); }\n}\n@keyframes pop {\n  0% { transform: scale(0); border-radius: 50%; }\n  60% { transform: scale(1.25); }\n  100% { transform: scale(1); }\n}\n\n@media (prefers-reduced-motion: reduce) {\n  *, *::before, *::after { animation: none !important; transition: none !important; }\n  ::view-transition-group(*), ::view-transition-old(*), ::view-transition-new(*) { animation: none !important; }\n}\n\n/* ── Narrow screens: inspector becomes a bottom sheet ───── */\n@media (max-width: 900px) {\n  .top { padding: 12px 16px; gap: 10px 16px; }\n  .title-block h1 { font-size: 17px; }\n  .search input { width: 100px; }\n  .lane { width: 300px; padding: 18px 36px 32px; }\n  .inspector {\n    position: fixed; left: 0; right: 0; bottom: 0; z-index: 40;\n    width: auto; max-height: 58vh; border-radius: 22px 22px 0 0;\n    transform: translateY(105%); transition: transform .3s var(--ease);\n  }\n  body.has-sel .inspector { transform: none; }\n  .inspector::before {\n    content: \"\"; display: block; width: 40px; height: 5px; margin: -8px auto 14px;\n    border-radius: 999px; background: var(--line);\n  }\n}\n\n.ff-summary { flex-shrink:0; padding:10px 20px; border-bottom:2px solid var(--sun); background:var(--paper); max-height:30vh; overflow:auto; }\n.ff-summary p { margin:4px 0; } .ff-summary ul { margin:4px 0; padding-left:22px; }\n.ff-summary strong { color:var(--ink); } .lane.folded > .card,.lane.folded > .fog-zone { display:none; }\n.lane-fold { border:1px solid var(--line); border-radius:10px; background:var(--paper); padding:4px 8px; }\n@media(max-width:700px) { .ff-summary { max-height:25vh; padding:8px 12px; } }\n.wire.e-dependency { stroke-dasharray: 5 4; }\n</style>\n</head>\n<body class=\"intro\">\n<div class=\"app\">\n  <header class=\"top\">\n    <div class=\"brand\" aria-hidden=\"true\"><i class=\"m-ring\"></i><i class=\"m-square\"></i><i class=\"m-stack\"></i></div>\n    <div class=\"title-block\">\n      <h1 id=\"seed-title\"></h1>\n      <p class=\"sub\" id=\"sub\"></p>\n    </div>\n    <div class=\"controls\">\n      <div class=\"chips\" id=\"chips\" role=\"group\" aria-label=\"按状态突出显示\"></div>\n      <button class=\"pill\" id=\"skeleton-btn\" type=\"button\"></button>\n      <label class=\"search\"><input id=\"search\" type=\"search\" placeholder=\"搜索节点\" autocomplete=\"off\" aria-label=\"搜索节点\"><kbd>/</kbd></label>\n      <button class=\"pill toggle\" id=\"toggle-fog\" style=\"display:none\" type=\"button\" aria-pressed=\"true\">储备区</button>\n      <button class=\"pill toggle\" id=\"toggle-labels\" type=\"button\" aria-pressed=\"false\">关系标注</button>\n    </div>\n  </header>\n  <section id=\"ff-blockers\" class=\"ff-summary\" aria-label=\"FF 状态与阻塞\">__FF_SUMMARY__</section>\n  <div class=\"main\">\n    <main class=\"board\" id=\"board\" tabindex=\"-1\">\n      <div class=\"canvas\" id=\"canvas\">\n        <svg class=\"wires\" id=\"wires\" aria-hidden=\"true\"></svg>\n        <div class=\"lanes\" id=\"lanes\"></div>\n        <div class=\"edge-labels\" id=\"edge-labels\" aria-hidden=\"true\"></div>\n      </div>\n    </main>\n    <aside class=\"inspector\" id=\"inspector\" aria-label=\"节点详情\"></aside>\n  </div>\n</div>\n<div class=\"toast\" id=\"toast\" role=\"status\" aria-live=\"polite\"></div>\n\n<script id=\"ff-data\" type=\"application/json\">__FF_DATA__</script>\n<script>\n(() => {\n  'use strict';\n\n  const DATA = JSON.parse(document.getElementById('ff-data').textContent);\n  const G = DATA.graph || { nodes: [], edges: [] };\n  const $ = (sel, root = document) => root.querySelector(sel);\n  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];\n  const esc = (s) => String(s ?? '').replace(/[&<>\"']/g, (c) => (\n    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;', \"'\": '&#39;' }[c]));\n  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;\n\n  const STATUS = {\n    solid: { key: 'solid', label: '文档标注已确认' },\n    hole: { key: 'hole', label: '设计待确认' },\n    super_node: { key: 'super', label: '模块' },\n    fog: { key: 'fog', label: '储备' },\n  };\n  const st = (n) => STATUS[n.status] || STATUS.solid;\n  const shape = (n, extra = '') => `<span class=\"shape s-${st(n).key} ${extra}\" aria-hidden=\"true\"></span>`;\n  const nameOf = (n) => String(n.label || n.id).replace(/^\\?\\s*/, '');\n\n\n  // ── Graph indexes ────────────────────────────────────────\n  const nodes = new Map(G.nodes.map((n) => [n.id, n]));\n  const inE = new Map(), outE = new Map();\n  G.nodes.forEach((n) => { inE.set(n.id, []); outE.set(n.id, []); });\n  const edges = G.edges.filter((e) => nodes.has(e.from) && nodes.has(e.to));\n  edges.forEach((e) => { outE.get(e.from).push(e); inE.get(e.to).push(e); });\n  const rank = new Map((DATA.topo_order || []).map((id, i) => [id, i]));\n  G.nodes.forEach((n, i) => { if (!rank.has(n.id)) rank.set(n.id, 1e4 + i); });\n  const skeleton = DATA.path || []; // Explicit FF design path, never a readiness verdict.\n  const skelSet = new Set(skeleton);\n  const skelEdges = new Set(skeleton.slice(1).map((id, i) => `${skeleton[i]}\\u0000${id}`));\n  const isFog = (id) => nodes.get(id)?.status === 'fog';\n\n  // ── Lanes: stages when the graph has them, topological layers otherwise ──\n  function buildLanes() {\n    const active = G.nodes.filter((n) => n.status !== 'fog');\n    const fog = G.nodes.filter((n) => n.status === 'fog');\n    const staged = active.some((n) => n.stage);\n    const laneOf = new Map();\n\n    const nearestStage = (start, list, end) => {\n      const seen = new Set([start]);\n      let queue = [start];\n      while (queue.length) {\n        const next = [];\n        for (const id of queue) {\n          for (const e of list.get(id)) {\n            const nb = e[end];\n            if (seen.has(nb) || isFog(nb)) continue;\n            if (nodes.get(nb).stage) return nodes.get(nb).stage;\n            seen.add(nb); next.push(nb);\n          }\n        }\n        queue = next;\n      }\n      return '';\n    };\n\n    if (staged) {\n      active.forEach((n) => laneOf.set(n.id,\n        n.stage || nearestStage(n.id, inE, 'from') || nearestStage(n.id, outE, 'to') || '未分阶段'));\n    } else {\n      const layer = new Map();\n      (DATA.topo_order || []).forEach((id) => {\n        if (!nodes.has(id) || isFog(id)) return;\n        let l = 0;\n        inE.get(id).forEach((e) => { if (layer.has(e.from)) l = Math.max(l, layer.get(e.from) + 1); });\n        layer.set(id, l);\n      });\n      active.forEach((n) => laneOf.set(n.id, `第 ${(layer.get(n.id) ?? 0) + 1} 层`));\n    }\n    fog.forEach((n) => {\n      let lane = staged && n.stage ? n.stage : '';\n      if (!lane) {\n        const nb = [...inE.get(n.id).map((e) => e.from), ...outE.get(n.id).map((e) => e.to)]\n          .find((id) => laneOf.has(id) && !isFog(id));\n        if (nb) lane = laneOf.get(nb);\n      }\n      laneOf.set(n.id, lane || '未归属的储备');\n    });\n\n    const lanes = new Map();\n    G.nodes.forEach((n) => {\n      const key = laneOf.get(n.id);\n      if (!lanes.has(key)) lanes.set(key, { name: key, trunk: [], fog: [], first: Infinity });\n      const lane = lanes.get(key);\n      if (n.status === 'fog') lane.fog.push(n);\n      else { lane.trunk.push(n); lane.first = Math.min(lane.first, rank.get(n.id)); }\n    });\n    const list = [...lanes.values()];\n    list.forEach((l) => l.trunk.sort((a, b) => rank.get(a.id) - rank.get(b.id)));\n    list.sort((a, b) => a.first - b.first);\n    return list;\n  }\n\n  // ── State ────────────────────────────────────────────────\n  const prefs = (() => {\n    try { return JSON.parse(localStorage.getItem('forgeflow:architecture:prefs') || '{}'); } catch { return {}; }\n  })();\n  const savePrefs = () => {\n    try { localStorage.setItem('forgeflow:architecture:prefs', JSON.stringify({ fog: state.fog, labels: state.labels })); } catch { /* storage unavailable */ }\n  };\n  const state = {\n    sel: null, q: '', spot: null, path: false,\n    fog: prefs.fog !== false, labels: prefs.labels === true,\n  };\n  const laneIndex = new Map();\n  const cardEl = (id) => document.querySelector(`.card[data-id=\"${CSS.escape(id)}\"]`);\n  const visible = (el) => !!el && el.offsetParent !== null;\n\n  // ── Render: header ───────────────────────────────────────\n  function renderHeader() {\n    $('#seed-title').textContent = DATA.seed || '架构图';\n    $('#seed-title').title = DATA.seed || '';\n    $('#sub').textContent = `只读快照 · 来源版本 ${DATA.source_revision || '未标注'}`;\n\n    const counts = { solid: 0, hole: 0, super_node: 0, fog: 0 };\n    G.nodes.forEach((n) => { counts[n.status] = (counts[n.status] || 0) + 1; });\n    $('#chips').innerHTML = ['solid', 'hole', 'super_node', 'fog']\n      .filter((s) => counts[s])\n      .map((s) => `<button class=\"chip\" type=\"button\" data-spot=\"${s}\" aria-pressed=\"false\"\n        title=\"突出显示${STATUS[s].label}的节点\">${shape({ status: s })}<span class=\"n\">${counts[s] || 0}</span> ${STATUS[s].label}</button>`)\n      .join('');\n\n    const btn = $('#skeleton-btn');\n    btn.className = 'pill';\n    btn.textContent = skeleton.length ? '高亮设计路径' : '未提供设计路径';\n    btn.title = '仅查看设计路径，不代表实现或验收通过';\n    btn.disabled = !skeleton.length;\n\n  }\n\n  // ── Render: lanes and cards ──────────────────────────────\n  let vtCounter = 0;\n  function cardHTML(n) {\n    const i = vtCounter++;\n    const kids = n.children || [];\n    const delay = Math.min(rank.get(n.id) ?? i, 14);\n    const tags = [];\n    if (n.id === DATA.next_focus) tags.push('<span class=\"tag tag-next\">当前关注</span>');\n\n    tags.push('<span class=\"tag tag-rel tag-up\">上游</span><span class=\"tag tag-rel tag-down\">下游</span>');\n    return `<div class=\"card s-${st(n).key}\" role=\"button\" tabindex=\"0\" aria-pressed=\"false\"\n        data-id=\"${esc(n.id)}\" data-vt=\"c-${i}\" style=\"view-transition-name:c-${i};--i:${n.status === 'fog' ? delay + 2 : delay}\"\n        aria-label=\"${esc(st(n).label)}：${esc(nameOf(n))}\">\n      ${shape(n)}\n      <div class=\"card-body\">\n        <div class=\"card-title\">${esc(nameOf(n))}</div>\n        ${n.spec ? `<p class=\"card-spec\">${esc(n.spec)}</p>` : ''}\n        <div class=\"card-foot\"><code>${esc(n.id)}</code><span class=\"card-tags\">${tags.join('')}</span></div>\n      </div>\n      ${kids.length ? `<button class=\"kids-toggle\" type=\"button\" data-expand aria-expanded=\"false\">展开 ${kids.length} 个子节点</button>\n        <ul class=\"kids\" hidden>${kids.map((c) => `<li>${shape(c)}<span>${esc(nameOf(c))}</span><code>${esc(c.id)}</code></li>`).join('')}</ul>` : ''}\n    </div>`;\n  }\n\n  function renderLanes() {\n    const lanes = buildLanes();\n    if (!G.nodes.length) {\n      $('#lanes').innerHTML = `<div class=\"empty\"><h2>图还是空的</h2>\n        <p class=\"muted\">${esc(DATA.empty_note || \"没有结构化架构图。参考文档不能自动视为项目组件图。\")}</p></div>`;\n      return;\n    }\n    $('#lanes').innerHTML = lanes.map((l, idx) => {\n      l.trunk.concat(l.fog).forEach((n) => laneIndex.set(n.id, idx));\n      const holes = l.trunk.filter((n) => n.status === 'hole').length;\n      const meta = `${l.trunk.length} 个节点${holes ? `，${holes} 个待定` : ''}`;\n      return `<section class=\"lane\" aria-label=\"${esc(l.name)}\">\n        <header class=\"lane-head\"><span class=\"lane-no\" aria-hidden=\"true\">${idx + 1}</span>\n          <h2>${esc(l.name)}</h2><span class=\"lane-meta\">${l.trunk.length ? meta : '只有储备'}</span><button type=\"button\" class=\"lane-fold\" data-fold-lane aria-expanded=\"true\">折叠阶段</button></header>\n        ${l.trunk.map(cardHTML).join('')}\n        ${l.fog.length ? `<div class=\"fog-zone\"><div class=\"fog-head\">储备 ${l.fog.length}</div>${l.fog.map(cardHTML).join('')}</div>` : ''}\n      </section>`;\n    }).join('');\n    const maxRank = Math.min(14, Math.max(0, ...G.nodes.map((n) => rank.get(n.id) < 1e4 ? rank.get(n.id) : 0)));\n    document.body.style.setProperty('--wire-delay', `${(maxRank + 1) * 70 + 300}ms`);\n  }\n\n  // ── Wires ────────────────────────────────────────────────\n  const SVGNS = 'http://www.w3.org/2000/svg';\n  function drawEdges() {\n    const canvas = $('#canvas');\n    const svg = $('#wires');\n    const box = canvas.getBoundingClientRect();\n    svg.setAttribute('width', canvas.scrollWidth);\n    svg.setAttribute('height', canvas.scrollHeight);\n    const rect = (el) => {\n      const r = el.getBoundingClientRect();\n      return { l: r.left - box.left, r: r.right - box.left, t: r.top - box.top, b: r.bottom - box.top, cy: r.top - box.top + Math.min(r.height / 2, 24) };\n    };\n    const sel = state.sel;\n    const anyFocus = sel || state.path;\n    let out = `<defs>${['', 'a-ink', 'a-green', 'a-fog'].map((c) =>\n      `<marker id=\"m${c || '-line'}\" viewBox=\"0 0 10 10\" refX=\"8.5\" refY=\"5\" markerWidth=\"7\" markerHeight=\"7\" orient=\"auto\">\n        <path class=\"arrow ${c}\" d=\"M0,0 L10,5 L0,10 z\"/></marker>`).join('')}</defs>`;\n    let labels = '';\n\n    edges.forEach((e) => {\n      const a = cardEl(e.from), b = cardEl(e.to);\n      if (!visible(a) || !visible(b)) return;\n      const ra = rect(a), rb = rect(b);\n      const la = laneIndex.get(e.from), lb = laneIndex.get(e.to);\n      let p0, p1, p2, p3;\n      if (lb > la) {\n        const dx = Math.max(36, (rb.l - ra.r) / 2);\n        p0 = [ra.r, ra.cy]; p3 = [rb.l - 3, rb.cy]; p1 = [p0[0] + dx, p0[1]]; p2 = [p3[0] - dx, p3[1]];\n      } else if (lb === la) {\n        const off = 30 + Math.min(40, Math.abs(rb.cy - ra.cy) / 6);\n        p0 = [ra.r, ra.cy]; p3 = [rb.r + 3, rb.cy]; p1 = [p0[0] + off, p0[1]]; p2 = [p3[0] + off, p3[1]];\n      } else {\n        const dx = Math.max(36, (ra.l - rb.r) / 2);\n        p0 = [ra.l, ra.cy]; p3 = [rb.r + 3, rb.cy]; p1 = [p0[0] - dx, p0[1]]; p2 = [p3[0] + dx, p3[1]];\n      }\n      // Distinguish parallel source dependencies from runtime flow.\n      if (e.kind === 'dependency') {\n        p0[1] += 11; p1[1] += 11; p2[1] += 11; p3[1] += 11;\n      }\n      const d = `M${p0} C${p1} ${p2} ${p3}`;\n      const tbd = !e.contract || e.contract === 'TBD';\n      const fog = isFog(e.from) || isFog(e.to);\n      const incident = sel && (e.from === sel || e.to === sel);\n      const onPath = state.path && e.kind === 'flow' && skelEdges.has(`${e.from}\\u0000${e.to}`);\n      const cls = ['wire'];\n      if (e.kind === 'dependency') cls.push('e-dependency');\n      let marker = 'm-line';\n      if (incident) { cls.push('e-active'); marker = 'ma-ink'; }\n      else if (onPath) { cls.push('e-path'); marker = 'ma-green'; }\n      else {\n        if (fog) { cls.push('e-fog'); marker = 'ma-fog'; } else if (tbd) cls.push('e-tbd');\n        if (anyFocus) cls.push('e-dim');\n      }\n      const contract = tbd ? '契约待定' : e.contract;\n      const tip = `${nameOf(nodes.get(e.from))} → ${nameOf(nodes.get(e.to))}\\n${contract}`;\n      out += `<g class=\"edge\"><title>${esc(tip)}</title>\n        <path class=\"${cls.join(' ')}\" d=\"${d}\" marker-end=\"url(#${marker})\"/>\n        <path class=\"hit\" d=\"${d}\"/></g>`;\n      if (incident || (state.labels && !(anyFocus && !onPath))) {\n        const mx = (p0[0] + 3 * p1[0] + 3 * p2[0] + p3[0]) / 8;\n        const my = (p0[1] + 3 * p1[1] + 3 * p2[1] + p3[1]) / 8;\n        labels += `<div class=\"lab${tbd ? ' lab-tbd' : ''}\" style=\"left:${mx}px;top:${my}px\" title=\"${esc(contract)}\">${esc(contract)}</div>`;\n      }\n    });\n    svg.innerHTML = out;\n    $('#edge-labels').innerHTML = labels;\n  }\n  let drawQueued = false;\n  const scheduleDraw = () => {\n    if (drawQueued) return;\n    drawQueued = true;\n    requestAnimationFrame(() => { drawQueued = false; drawEdges(); });\n  };\n\n  // ── Apply state to the board ─────────────────────────────\n  const matches = (n, q) => [n.id, n.label, n.spec, n.stage].some((v) => String(v || '').toLowerCase().includes(q));\n  function applyState() {\n    const sel = state.sel;\n    const up = new Set(sel ? inE.get(sel).map((e) => e.from) : []);\n    const down = new Set(sel ? outE.get(sel).map((e) => e.to) : []);\n    const q = state.q.trim().toLowerCase();\n\n    $$('.card').forEach((el) => {\n      const id = el.dataset.id;\n      const n = nodes.get(id);\n      let quiet = false;\n      if (sel && id !== sel && !up.has(id) && !down.has(id)) quiet = true;\n      if (state.spot && n.status !== state.spot) quiet = true;\n      if (q && !matches(n, q)) quiet = true;\n      if (state.path && !skelSet.has(id)) quiet = true;\n      el.classList.toggle('is-sel', id === sel);\n      el.classList.toggle('is-up', up.has(id));\n      el.classList.toggle('is-down', down.has(id));\n      el.classList.toggle('on-path', state.path && skelSet.has(id));\n      el.classList.toggle('is-compact', quiet && id !== sel);\n      el.setAttribute('aria-pressed', String(id === sel));\n    });\n    $$('#chips .chip').forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.spot === state.spot)));\n    $('#skeleton-btn').setAttribute('aria-pressed', String(state.path));\n    $('#toggle-fog').setAttribute('aria-pressed', String(state.fog));\n    $('#toggle-labels').setAttribute('aria-pressed', String(state.labels));\n    document.body.classList.toggle('hide-fog', !state.fog);\n    document.body.classList.toggle('has-sel', !!sel);\n    renderInspector();\n    drawEdges();\n  }\n\n  // ── Inspector ────────────────────────────────────────────\n  function neighbourList(list, end, emptyText) {\n    if (!list.length) return `<p class=\"muted\">${emptyText}</p>`;\n    return `<div class=\"nb-list\">${list\n      .slice().sort((a, b) => rank.get(a[end]) - rank.get(b[end]))\n      .map((e) => {\n        const n = nodes.get(e[end]);\n        const tbd = !e.contract || e.contract === 'TBD';\n        return `<button class=\"nb\" type=\"button\" data-goto=\"${esc(n.id)}\">\n          ${shape(n)}<span class=\"nb-label\">${esc(nameOf(n))}</span>\n          <span class=\"nb-contract${tbd ? ' tbd' : ''}\">${esc(tbd ? '契约待定' : e.contract)}</span></button>`;\n      }).join('')}</div>`;\n  }\n\n  function renderInspector() {\n    const box = $('#inspector');\n    const n = state.sel && nodes.get(state.sel);\n    if (!n) { box.innerHTML = overviewHTML(); return; }\n    box.innerHTML = `<div class=\"ins-head\"><h2>${esc(nameOf(n))}</h2><button class=\"close\" type=\"button\" data-close aria-label=\"关闭详情\">×</button></div>\n      <div class=\"sec\"><h3>设计状态</h3><p>${esc(st(n).label)}。不代表任务完成或业务验收通过。</p></div>\n      <div class=\"sec\"><h3>节点与来源</h3><code>${esc(n.id)}</code><p>${esc(n.ref || '未提供来源')}</p></div>\n      <div class=\"sec\"><h3>需求关联</h3>${(n.requirements || []).map(r => `<p><strong>${esc(r.id)} ${esc(r.title)}</strong><br><code>${esc(r.ref || '未提供来源')}</code></p>`).join('') || '<p>未关联</p>'}</div>\n      <div class=\"sec\"><h3>说明</h3><p class=\"spec-text\">${esc(n.spec || '未提供说明')}</p></div>\n      <div class=\"sec\"><h3>上游</h3>${neighbourList(inE.get(n.id), 'from', '没有上游连线。')}</div>\n      <div class=\"sec\"><h3>下游</h3>${neighbourList(outE.get(n.id), 'to', '没有下游连线。')}</div>\n      <div class=\"sec\"><h3>验收与证据引用（非验收结论）</h3>${(n.acceptance || []).map(a => `<p><strong>${esc(a.id)} ${esc(a.title)}</strong><br>验收定义：<code>${esc(a.ref || '未提供')}</code><br>结果引用：<code>${esc(a.result_ref || '未提供')}</code><br>证据引用：${(a.evidence_refs || []).map(r => `<code>${esc(r)}</code>`).join('、') || '未提供'}</p>`).join('') || '<p>未找到关联验收引用，不能推断通过。</p>'}</div>\n      <div class=\"sec\"><h3>检视边界</h3><p>只读投影；本页不修改项目、审批或执行任务。</p></div>`;\n  }\n\n  function overviewHTML() {\n    return `<div class=\"sec\"><h3>架构检视</h3><p>点击节点聚焦上下游；折叠阶段仅隐藏卡片，不改变设计或 FF 阻塞。</p></div>\n      <div class=\"sec\"><h3>三类状态分开看</h3><ul><li>设计：${esc(DATA.design === 'confirmed' ? '已确认' : '未确认或未提供')}</li><li>任务：${esc(DATA.task_summary)}</li><li>证据：业务验收未判定，引用不等于通过。</li></ul></div>\n      <div class=\"sec\"><h3>参考文档</h3>${(DATA.documents || []).map(d => `<p>${esc(d.title || d.ref || '未命名')}<br><code>${esc(d.ref || '')}</code></p>`).join('') || '<p>未提供</p>'}</div>\n      <div class=\"sec\"><h3>快捷键</h3><p>/ 搜索；方向键切换节点；Esc 关闭详情。</p></div>\n      <div class=\"sec\"><h3>来源许可</h3><p>界面复用 Arch-Grower 的 MIT 模板，状态含义由 ForgeFlow 提供。</p></div>`;\n  }\n\n  // ── Morph transitions ────────────────────────────────────\n  let activeVT = null;\n  const canMorph = () => !!document.startViewTransition && !reduceMotion && !document.body.classList.contains('intro');\n\n  function morph(update, opts = {}) {\n    if (activeVT) { activeVT.skipTransition(); activeVT = null; update(); return; }\n    if (!canMorph()) { update(); return; }\n    const restore = [];\n    const name = (el, n) => { if (el) { restore.push([el, el.style.viewTransitionName]); el.style.viewTransitionName = n; } };\n\n    // Old state: the card that is about to open carries the shared names.\n    if (opts.openCard) {\n      name($('.ins-head'), 'none');\n      name($('.ins-head .big'), 'none');\n      name(opts.openCard, 'sel-card');\n      name(opts.openCard.querySelector('.shape'), 'sel-shape');\n    }\n    const vt = document.startViewTransition(() => {\n      restore.splice(0).forEach(([el, v]) => { el.style.viewTransitionName = v; });\n      update();\n      // New state: when closing, the card takes the names back from the panel.\n      if (opts.closeCard) {\n        const card = cardEl(opts.closeCard);\n        if (visible(card) && !window.matchMedia('(max-width: 900px)').matches) {\n          name(card, 'sel-card');\n          name(card.querySelector('.shape'), 'sel-shape');\n        }\n      }\n    });\n    activeVT = vt;\n    vt.ready.catch(() => {});\n    vt.finished.finally(() => {\n      restore.splice(0).forEach(([el, v]) => { el.style.viewTransitionName = v; });\n      if (activeVT === vt) activeVT = null;\n    });\n  }\n\n  function select(id, { scroll = true } = {}) {\n    if (id && !nodes.has(id)) return;\n    if (id === state.sel) return;\n    const prev = state.sel;\n    const openCard = id && cardEl(id);\n    morph(() => {\n      state.sel = id;\n      if (location.protocol !== 'about:') {\n      history.replaceState(null, '', id ? `#${encodeURIComponent(id)}` : location.pathname + location.search);\n      }\n      applyState();\n    }, { openCard: visible(openCard) ? openCard : null, closeCard: !id ? prev : null });\n    if (id && scroll) {\n      const el = cardEl(id);\n      if (visible(el)) {\n        el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });\n        el.focus({ preventScroll: true });\n      }\n    }\n  }\n  const update = (fn) => morph(() => { fn(); applyState(); });\n\n  // ── Copy & toast ─────────────────────────────────────────\n  let toastTimer;\n  function toast(msg) {\n    const t = $('#toast');\n    t.textContent = msg; t.classList.add('show');\n    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 1600);\n  }\n  function bind() {\n    $('#lanes').addEventListener('click', (ev) => {\n      const fold = ev.target.closest('[data-fold-lane]');\n      if (fold) {\n        const lane = fold.closest('.lane');\n        const folded = lane.classList.toggle('folded');\n        fold.setAttribute('aria-expanded', String(!folded));\n        fold.textContent = folded ? '展开阶段' : '折叠阶段';\n        if (folded && state.sel && lane.contains(cardEl(state.sel))) select(null, {scroll:false});\n        scheduleDraw(); return;\n      }\n      const exp = ev.target.closest('[data-expand]');\n      if (exp) {\n        ev.stopPropagation();\n        const list = exp.nextElementSibling;\n        const open = list.hidden;\n        morph(() => {\n          list.hidden = !open;\n          exp.setAttribute('aria-expanded', String(open));\n          exp.textContent = open ? '收起子节点' : `展开 ${list.children.length} 个子节点`;\n          drawEdges();\n        });\n        return;\n      }\n      const card = ev.target.closest('.card');\n      if (card) select(card.dataset.id, { scroll: false });\n    });\n    $('#board').addEventListener('click', (ev) => {\n      if (!ev.target.closest('.card') && state.sel) select(null);\n    });\n    $('#lanes').addEventListener('keydown', (ev) => {\n      const card = ev.target.closest('.card');\n      if (card && ev.target === card && (ev.key === 'Enter' || ev.key === ' ')) {\n        ev.preventDefault(); select(card.dataset.id, { scroll: false });\n      }\n    });\n    $('#inspector').addEventListener('click', (ev) => {\n      const go = ev.target.closest('[data-goto]');\n      if (go) { select(go.dataset.goto); return; }\n      if (ev.target.closest('[data-close]')) select(null);\n    });\n    $('#chips').addEventListener('click', (ev) => {\n      const chip = ev.target.closest('[data-spot]');\n      if (chip) update(() => { state.spot = state.spot === chip.dataset.spot ? null : chip.dataset.spot; });\n    });\n    $('#skeleton-btn').addEventListener('click', () => {\n      if (skeleton.length) update(() => { state.path = !state.path; });\n      else if (DATA.next_focus) select(DATA.next_focus);\n    });\n    $('#toggle-fog').addEventListener('click', () => update(() => {\n      state.fog = !state.fog; savePrefs();\n      if (!state.fog && state.sel && isFog(state.sel)) state.sel = null;\n    }));\n    $('#toggle-labels').addEventListener('click', () => {\n      state.labels = !state.labels; savePrefs(); applyState();\n    });\n\n    const search = $('#search');\n    let searchTimer;\n    search.addEventListener('input', () => {\n      clearTimeout(searchTimer);\n      searchTimer = setTimeout(() => update(() => { state.q = search.value; }), 140);\n    });\n    search.addEventListener('keydown', (ev) => {\n      if (ev.key === 'Enter') {\n        const q = search.value.trim().toLowerCase();\n        const hit = q && $$('.card').find((el) => visible(el) && matches(nodes.get(el.dataset.id), q));\n        if (hit) select(hit.dataset.id);\n      }\n    });\n\n    document.addEventListener('keydown', (ev) => {\n      const typing = ev.target.matches('input, textarea');\n      if (ev.key === '/' && !typing) { ev.preventDefault(); search.focus(); search.select(); return; }\n      if (ev.key === 'Escape') {\n        if (typing && search.value) { search.value = ''; update(() => { state.q = ''; }); return; }\n        if (typing) { search.blur(); return; }\n        if (state.sel) { select(null); return; }\n        if (state.spot || state.path || state.q) update(() => { state.spot = null; state.path = false; });\n        return;\n      }\n      if (typing || ev.altKey || ev.metaKey || ev.ctrlKey) return;\n      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(ev.key)) return;\n      ev.preventDefault();\n      navigate(ev.key);\n    });\n\n    const ro = new ResizeObserver(scheduleDraw);\n    ro.observe($('#canvas'));\n    $$('.lane').forEach((l) => ro.observe(l));\n    window.addEventListener('resize', scheduleDraw);\n  }\n\n  function navigate(key) {\n    const cards = $$('.card').filter(visible);\n    if (!cards.length) return;\n    if (!state.sel || !visible(cardEl(state.sel))) {\n      const start = DATA.next_focus && visible(cardEl(DATA.next_focus)) ? DATA.next_focus : cards[0].dataset.id;\n      select(start); return;\n    }\n    const sel = state.sel;\n    if (key === 'ArrowRight' || key === 'ArrowLeft') {\n      const list = key === 'ArrowRight' ? outE.get(sel).map((e) => e.to) : inE.get(sel).map((e) => e.from);\n      const target = list.filter((id) => visible(cardEl(id))).sort((a, b) => rank.get(a) - rank.get(b))[0];\n      if (target) select(target);\n      else toast(key === 'ArrowRight' ? '已经是最终交付' : '已经是起始边界');\n      return;\n    }\n    const lane = cardEl(sel).closest('.lane');\n    const inLane = $$('.card', lane).filter(visible);\n    const i = inLane.indexOf(cardEl(sel));\n    const next = inLane[i + (key === 'ArrowDown' ? 1 : -1)];\n    if (next) select(next.dataset.id);\n  }\n\n  // ── Boot ─────────────────────────────────────────────────\n  renderHeader();\n  renderLanes();\n  let fromHash = '';\n  try { fromHash = decodeURIComponent(location.hash.slice(1)); } catch { /* malformed hash */ }\n  if (fromHash && nodes.has(fromHash)) state.sel = fromHash;\n  bind();\n  applyState();\n  if (state.sel) cardEl(state.sel)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });\n  const introMs = reduceMotion ? 0 : parseInt(getComputedStyle(document.body).getPropertyValue('--wire-delay'), 10) + 500;\n  setTimeout(() => document.body.classList.remove('intro'), introMs || 0);\n  if (document.fonts?.ready) document.fonts.ready.then(scheduleDraw);\n})();\n</script>\n</body>\n</html>\n";
  // </ff-trusted-architecture-template>
  var React = require('react');
  var h = React.createElement;
  var PANEL_ID = 'ff-board';
  var TITLE = 'ForgeFlow 看板';
  var BOARD_PATH = '.forgeflow/board.json';
  var COLORS = {
    text: 'var(--dsw-alias-label-primary)',
    muted: 'var(--dsw-alias-label-secondary)',
    faint: 'var(--dsw-alias-label-tertiary)',
    bg: 'var(--dsw-alias-bg-layer-1)',
    card: 'var(--dsw-alias-bg-layer-2)',
    border: 'var(--dsw-alias-border-l1)',
    brand: 'var(--dsw-alias-brand-primary)',
    warn: 'var(--dsw-alias-state-warn-primary)',
    error: 'var(--dsw-alias-state-error-primary)',
  };

  function service(ctx, name) {
    if (!ctx) return null;
    if (typeof ctx.get === 'function') {
      try {
        return ctx.get(name) || null;
      } catch (error) {
        return null;
      }
    }
    return ctx[name] || null;
  }

  function snapshot(serviceValue) {
    if (!serviceValue || !serviceValue.list || typeof serviceValue.list.getSnapshot !== 'function') return null;
    try {
      return serviceValue.list.getSnapshot();
    } catch (error) {
      return null;
    }
  }

  function samePath(left, right) {
    if (typeof left !== 'string' || typeof right !== 'string') return false;
    return left.replace(/[\\/]+/g, '/').replace(/\/+$/, '').toLowerCase() === right.replace(/[\\/]+/g, '/').replace(/\/+$/, '').toLowerCase();
  }

  function currentSession(ctx) {
    var sessions = service(ctx, 'sessions');
    var data = snapshot(sessions);
    if (!data || !data.byId) return null;
    var rows = Object.keys(data.byId).map(function (id) {
      return Object.assign({ id: id }, data.byId[id] || {});
    });
    rows.sort(function (left, right) {
      return (right.updatedAt || 0) - (left.updatedAt || 0);
    });
    var active = rows.find(function (row) {
      return row.retainedBy && (row.retainedBy.mainView || 0) > 0;
    });
    return active || rows[0] || null;
  }

  function scopeFor(ctx, selectedWorkspaceId) {
    var workspaces = service(ctx, 'workspaces');
    var data = snapshot(workspaces);
    var items = data && Array.isArray(data.items) ? data.items : [];
    var active = currentSession(ctx);
    var workspace = null;
    if (selectedWorkspaceId) {
      workspace = items.find(function (item) { return item.workspaceId === selectedWorkspaceId; }) || null;
    }
    if (!workspace && active) {
      workspace = items.find(function (item) {
        return samePath(item.path, active.cwd) || (Array.isArray(item.sessionIds) && item.sessionIds.indexOf(active.id) >= 0);
      }) || null;
    }
    if (!workspace && items.length) workspace = items[0];
    if (!workspace && active && active.cwd) {
      workspace = { workspaceId: null, path: active.cwd, title: active.cwd, sessionIds: [active.id] };
    }
    var sessionId = null;
    if (workspace) {
      var belongs = active && (samePath(active.cwd, workspace.path) || (Array.isArray(workspace.sessionIds) && workspace.sessionIds.indexOf(active.id) >= 0));
      if (belongs) sessionId = active.id;
      else if (Array.isArray(workspace.sessionIds) && workspace.sessionIds.length) sessionId = workspace.sessionIds[0];
    }
    return { workspace: workspace, sessionId: sessionId, workspaces: items };
  }

  function unwrap(result) {
    if (result && typeof result === 'object' && Object.prototype.hasOwnProperty.call(result, 'ok')) {
      if (result.ok) return result.value;
      throw result.error || new Error('读取失败');
    }
    return result;
  }

  function errorText(error) {
    if (!error) return '未知错误';
    if (typeof error === 'string') return error;
    return error.message || error.code || JSON.stringify(error);
  }

  function isObject(value) {
    return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
  }

  function validateItems(items, label, fields) {
    if (!Array.isArray(items)) return label + ' 不是数组';
    for (let index = 0; index < items.length; index += 1) {
      var item = items[index];
      if (!isObject(item)) return label + '[' + index + '] 不是对象';
      if (typeof item.id !== 'string' || !item.id) return label + '[' + index + '] 缺少 id';
      if (item.title !== null && item.title !== undefined && typeof item.title !== 'string') return label + '[' + index + '] 的 title 不是字符串';
      if (item.ref !== null && item.ref !== undefined && typeof item.ref !== 'string') return label + '[' + index + '] 的 ref 不是字符串';
      for (var name of fields || []) {
        var value = item[name];
        if (value !== null && value !== undefined && (!Array.isArray(value) || value.some(function (entry) { return typeof entry !== 'string'; }))) {
          return label + '[' + index + '] 的 ' + name + ' 不是字符串数组';
        }
      }
    }
    return null;
  }

  function validateBoard(board) {
    if (!isObject(board) || board.format !== 'ff-board-v1') return '快照格式不是 ff-board-v1';
    if (!isObject(board.intent)) return 'intent 不是对象';
    if (!Array.isArray(board.sources) || board.sources.some(function (source) { return typeof source !== 'string'; })) {
      return 'sources 不是字符串数组';
    }
    var problem = validateItems(board.requirements, 'requirements', ['parent_ids'])
      || validateItems(board.modules, 'modules', ['requirement_ids'])
      || validateItems(board.acceptance, 'acceptance', ['requirement_ids', 'module_ids', 'evidence_refs']);
    if (problem) return problem;
    if (!isObject(board.architecture) || !Array.isArray(board.architecture.items)) return 'architecture.items 不是数组';
    for (var index = 0; index < board.architecture.items.length; index += 1) {
      var item = board.architecture.items[index];
      if (!isObject(item) || typeof item.ref !== 'string') return 'architecture.items[' + index + '] 缺少 ref';
      if (item.title !== null && item.title !== undefined && typeof item.title !== 'string') return 'architecture.items[' + index + '] 的 title 不是字符串';
    }
    if (!isObject(board.tasks) || !Array.isArray(board.tasks.items)) return 'tasks.items 不是数组';
    problem = validateItems(board.tasks.items, 'tasks.items', ['requirement_ids', 'module_ids', 'acceptance_ids']);
    if (problem) return problem;
    for (var taskIndex = 0; taskIndex < board.tasks.items.length; taskIndex += 1) {
      var progressRef = board.tasks.items[taskIndex].progress_ref;
      if (progressRef !== null && progressRef !== undefined && typeof progressRef !== 'string') return 'tasks.items[' + taskIndex + '] 的 progress_ref 不是字符串';
    }
    var progress = board.tasks.progress;
    if (!isObject(progress)) return 'tasks.progress 不是对象';
    if (!(progress.total === null || typeof progress.total === 'number') || !(progress.done === null || typeof progress.done === 'number')) {
      return 'tasks.progress 的 done/total 不是数字或 null';
    }
    if (progress.total !== null) {
      if (!Number.isInteger(progress.total) || progress.total < 0) return 'tasks.progress.total 不是非负整数';
      if (!Number.isInteger(progress.done) || progress.done < 0 || progress.done > progress.total) return 'tasks.progress.done 不在 0..total 内';
    }
    if (progress.reason !== null && progress.reason !== undefined && typeof progress.reason !== 'string') return 'tasks.progress.reason 不是字符串';
    if (!Array.isArray(progress.changes) || progress.changes.some(function (name) { return typeof name !== 'string'; })) {
      return 'tasks.progress.changes 不是字符串数组';
    }
    return null;
  }

  async function loadBoard(ctx, selectedWorkspaceId) {
    var scope = scopeFor(ctx, selectedWorkspaceId);
    if (!scope.workspace) return { status: 'no-workspace', scope: scope };
    if (!scope.sessionId) return { status: 'no-session', scope: scope };
    var remote = service(ctx, 'remote');
    var files = remote && remote.workspaceFiles;
    if (!files || typeof files.read !== 'function') {
      return { status: 'no-remote', scope: scope };
    }
    var absolute = scope.workspace.path.replace(/[\\/]+$/, '') + '/' + BOARD_PATH;
    try {
      var value = unwrap(await files.read(scope.sessionId, absolute, {}, undefined));
      var text = value && typeof value.text === 'string' ? value.text : null;
      if (text === null) return { status: 'read-error', scope: scope, error: '读取结果没有文本内容' };
      var board;
      try {
        board = JSON.parse(text);
      } catch (error) {
        return { status: 'bad-json', scope: scope, error: error };
      }
      var problem = validateBoard(board);
      if (problem) return { status: 'bad-format', scope: scope, format: board && board.format, error: problem };
      return { status: 'ready', scope: scope, board: board };
    } catch (error) {
      var missing = /not.?found|ENOENT|ENOTDIR|no entry at|不存在|no such file/i.test(errorText(error));
      return { status: missing ? 'no-snapshot' : 'read-error', scope: scope, error: error };
    }
  }

  // Only structured data crosses from a workspace export into the trusted UI.
  var GRAPH_PATH = '.forgeflow/architecture-board.html';
  var MAX_GRAPH_BYTES = 1024 * 1024;

  function htmlEscape(value) {
    return String(value).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; });
  }

  function graphFrame(html) {
    if (typeof html !== 'string' || new TextEncoder().encode(html).byteLength > MAX_GRAPH_BYTES) throw new Error('架构图导出为空或超过 1 MiB 限制');
    var blocks = Array.from(html.matchAll(/<script id="ff-data" type="application\/json">([\s\S]*?)<\/script>/g));
    if (blocks.length !== 1) throw new Error('不是 FF 0.11 架构图导出：缺少唯一 ff-data');
    var input = JSON.parse(blocks[0][1]);
    var nodes = input && input.graph && input.graph.nodes;
    var edges = input && input.graph && input.graph.edges;
    if (!Array.isArray(nodes) || !nodes.length || nodes.length > 128 || !Array.isArray(edges) || edges.length > 384) throw new Error('没有有效的结构化架构图（节点 1–128、关系至多 384）');
    var ids = new Set();
    var text = function (value) { return typeof value === 'string' ? value : ''; };
    var rows = function (value, fields) {
      return (Array.isArray(value) ? value : []).filter(isObject).map(function (row) {
        var result = {};
        fields.forEach(function (key) { result[key] = text(row[key]); });
        result.evidence_refs = (Array.isArray(row.evidence_refs) ? row.evidence_refs : []).filter(function (v) { return typeof v === 'string'; }).map(function (v) { return v; });
        return result;
      });
    };
    var design = input.design === 'confirmed' ? 'confirmed' : 'proposed';
    var safeNodes = nodes.map(function (node) {
      if (!isObject(node) || typeof node.id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(node.id) || ids.has(node.id)) throw new Error('架构图节点 ID 缺失、重复或无效');
      ids.add(node.id);
      return { id: node.id, label: text(node.label, 140) || node.id, stage: text(node.stage, 60), ref: text(node.ref, 320), status: design === 'confirmed' ? 'solid' : 'hole', spec: text(node.spec, 320), requirements: rows(node.requirements, ['id', 'title', 'ref']), acceptance: rows(node.acceptance, ['id', 'title', 'ref', 'result_ref']) };
    });
    var safeEdges = edges.map(function (edge) {
      if (!isObject(edge) || !ids.has(edge.from) || !ids.has(edge.to) || (edge.kind !== 'flow' && edge.kind !== 'dependency')) throw new Error('架构图关系引用未知节点或类型');
      return { from: edge.from, to: edge.to, kind: edge.kind, contract: text(edge.contract, 320) };
    });
    var route = input.path;
    if (!Array.isArray(route) || route.length > 128 || route.some(function (id, index) { return !ids.has(id) || (index > 0 && !safeEdges.some(function (e) { return e.kind === 'flow' && e.from === route[index - 1] && e.to === id; })); })) throw new Error('架构图主路径无效');
    var data = { seed: text(input.seed, 180), source_revision: text(input.source_revision, 140), design: design, graph: { nodes: safeNodes, edges: safeEdges }, path: route, topo_order: safeNodes.map(function (n) { return n.id; }), next_focus: design === 'proposed' ? safeNodes[0].id : null, documents: rows(input.documents, ['title', 'ref']), task_summary: text(input.task_summary) || '任务进度未知', empty_note: text(input.empty_note) };
    // This is text extraction, not HTML sanitization: escape the entire result.
    var section = html.match(/<section\b[^>]*\bid="ff-blockers"[^>]*>([\s\S]*?)<\/section>/);
    var summary = section ? section[1].replace(/<\/(?:p|li)>/gi, '\n').replace(/<[^>]*>/g, ' ').replace(/&(amp|lt|gt|quot|#39);/g, function (_, name) { return ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[name]; }) : '导出没有状态摘要：缺口、任务进度和业务验收均未知。';
    summary = summary.split(/\r?\n/).map(function (line) { return line.trim().replace(/[ \t]+/g, ' '); }).filter(Boolean).join('\n');
    var summaryHtml = '<p>只读导出快照；来源声明不等于实现或业务验收通过。</p><div style="white-space:pre-wrap">' + htmlEscape(summary) + '</div>';
    var json = JSON.stringify(data).replace(/</g, '\u003c').replace(/>/g, '\u003e').replace(/&/g, '\u0026').replace(/\u2028/g, '\u2028').replace(/\u2029/g, '\u2029');
    return FF_ARCHITECTURE_TEMPLATE.replace(/__FF_(TITLE|SUMMARY|DATA)__/g, function (_, key) { return key === 'DATA' ? json : key === 'TITLE' ? htmlEscape(data.seed) : summaryHtml; });
  }

  async function loadPanel(ctx, selectedWorkspaceId) {
    var state = await loadBoard(ctx, selectedWorkspaceId);
    var scope = state.scope;
    if (!scope || !scope.workspace || !scope.sessionId || state.status === 'no-remote') return state;
    var files = service(ctx, 'remote').workspaceFiles;
    try {
      var value = unwrap(await files.read(scope.sessionId, scope.workspace.path.replace(/[\\/]+$/, '') + '/' + GRAPH_PATH, {}, undefined));
      if (!value || value.truncated || value.eof === false) throw new Error('架构图导出未完整读取，请检查文件大小或宿主分页上限');
      state.diagram = { status: 'ready', html: graphFrame(value.text) };
    } catch (error) {
      state.diagram = { status: 'unavailable', reason: /not.?found|ENOENT|ENOTDIR|no entry at|不存在|no such file/i.test(errorText(error)) ? '未生成交互式架构图，已回退到状态与进度。' : '交互图未加载，已回退到状态与进度：' + errorText(error) };
    }
    return state;
  }

  function pill(text, tone) {
    var color = tone === 'error' ? COLORS.error : tone === 'warn' ? COLORS.warn : COLORS.muted;
    return h('span', {
      style: {
        display: 'inline-block',
        padding: '1px 8px',
        borderRadius: '999px',
        border: '1px solid ' + COLORS.border,
        color: color,
        fontSize: '11px',
        lineHeight: '18px',
        whiteSpace: 'nowrap',
      },
    }, text);
  }

  function Section(props) {
    return h('section', { style: { marginTop: '20px' } },
      h('div', { style: { display: 'flex', alignItems: 'baseline', gap: '8px', marginBottom: '8px' } },
        h('h3', { style: { margin: 0, fontSize: '14px', fontWeight: 600, color: COLORS.text } }, props.title),
        h('span', { style: { color: COLORS.faint, fontSize: '12px' } }, props.count),
      ),
      props.children,
    );
  }

  function Row(props) {
    return h('div', {
      style: {
        padding: '8px 10px',
        border: '1px solid ' + COLORS.border,
        borderRadius: '6px',
        background: COLORS.card,
        marginBottom: '6px',
      },
    }, props.children);
  }

  function Ref(props) {
    return h('span', {
      title: props.children,
      style: {
        color: COLORS.faint,
        fontSize: '11px',
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
        maxWidth: '100%',
        display: 'inline-block',
        verticalAlign: 'bottom',
      },
    }, props.children);
  }

  function Empty(props) {
    return h('div', {
      style: {
        padding: '14px 16px',
        border: '1px dashed ' + COLORS.border,
        borderRadius: '8px',
        color: COLORS.muted,
        fontSize: '13px',
        lineHeight: '1.6',
        whiteSpace: 'pre-wrap',
      },
    }, props.children);
  }

  function RequirementBlock(props) {
    var items = props.items || [];
    if (!items.length) return h(Empty, null, '快照里没有需求条目。');
    return h('div', null, items.map(function (item) {
      return h(Row, { key: item.id },
        h('div', { style: { display: 'flex', gap: '8px', alignItems: 'baseline', flexWrap: 'wrap' } },
          h('span', { style: { color: COLORS.brand, fontSize: '12px', fontWeight: 600 } }, item.id),
          h('span', { style: { color: COLORS.text, fontSize: '13px', lineHeight: '1.5' } }, item.title || '（没有标题）'),
        ),
        h('div', { style: { marginTop: '4px', display: 'flex', gap: '12px', flexWrap: 'wrap' } },
          item.ref ? h(Ref, null, item.ref) : null,
          item.parent_ids && item.parent_ids.length ? h('span', { style: { color: COLORS.faint, fontSize: '11px' } }, '上级 ' + item.parent_ids.join('、')) : null,
        ),
      );
    }));
  }

  function ArchitectureBlock(props) {
    var architecture = props.architecture || {};
    var items = architecture.items || [];
    var graph = architecture.kind === 'graph' && isObject(architecture.graph) ? architecture.graph : null;
    var required = graph && Array.isArray(graph.gaps) ? graph.gaps.filter(function (item) { return item && item.required === true && typeof item.label === 'string'; }) : [];
    var takeover = isObject(architecture.takeover) ? architecture.takeover : null;
    var documentRows = function (docs) {
      var available = Array.isArray(docs) ? docs.filter(function (doc) { return isObject(doc) && typeof doc.ref === 'string'; }) : [];
      return available.length ? available.map(function (item) {
        return h(Row, { key: item.ref },
          h('div', { style: { display: 'flex', gap: '8px', alignItems: 'baseline', flexWrap: 'wrap' } },
            h('span', { style: { color: COLORS.text, fontSize: '13px' } }, typeof item.title === 'string' ? item.title : item.ref),
            item.exists === false ? pill('文件不存在', 'warn') : null,
          ),
          h('div', { style: { marginTop: '2px' } }, h(Ref, null, item.ref)),
        );
      }) : h(Empty, null, '未知／未提供');
    };
    return h('div', null,
      h('div', { style: { color: COLORS.muted, fontSize: '12px', lineHeight: '1.6', marginBottom: '8px' } }, architecture.note || '没有架构信息。'),
      graph ? h(Row, null,
        h('strong', null, typeof graph.goal === 'string' ? graph.goal : '主干图'),
        h('p', null, '必需缺口：' + required.length + ' 项。业务验收未判定。'),
        required.length ? h('ul', null, required.map(function (gap, i) {
          return h('li', { key: i }, gap.label, typeof gap.ref === 'string' ? h(Ref, null, gap.ref) : null);
        })) : null,
        h('p', null, '交互图是单独的离线 HTML。用生成命令加 --html --write，打开 .forgeflow/architecture-board.html。'),
      ) : null,
      takeover ? h('div', null,
        h('p', null, '旧项目接手：现状资料不是运行证明，目标资料不是当前实现。'),
        h('strong', null, '现状资料'), documentRows(takeover.observed),
        h('strong', null, '目标资料'), documentRows(takeover.target),
      ) : items.length ? documentRows(items) : h(Empty, null, '重新生成时可加 --architecture-doc 指定架构文档。'),
    );
  }

  function ModuleBlock(props) {
    var items = props.items || [];
    if (!items.length) return h(Empty, null, '快照里没有模块条目。');
    return h('div', null, items.map(function (item) {
      return h(Row, { key: item.id },
        h('div', { style: { display: 'flex', gap: '8px', alignItems: 'baseline', flexWrap: 'wrap' } },
          h('span', { style: { color: COLORS.brand, fontSize: '12px', fontWeight: 600 } }, item.id),
          h('span', { style: { color: COLORS.text, fontSize: '13px' } }, item.title || '（没有标题）'),
          item.requirement_ids && item.requirement_ids.length ? pill('需求 ' + item.requirement_ids.join('、')) : null,
        ),
        item.ref ? h('div', { style: { marginTop: '2px' } }, h(Ref, null, item.ref)) : null,
      );
    }));
  }

  function ProgressBlock(props) {
    var tasks = props.tasks || {};
    var progress = tasks.progress || {};
    var items = tasks.items || [];
    var known = typeof progress.total === 'number' && progress.total > 0 && typeof progress.done === 'number';
    var percent = known && progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;
    return h('div', null,
      h('div', {
        style: {
          display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap',
          padding: '10px 12px', background: COLORS.card, border: '1px solid ' + COLORS.border, borderRadius: '8px',
        },
      },
        h('span', { style: { color: COLORS.text, fontSize: '13px', fontWeight: 600 } }, known ? '权威进度 ' + progress.done + ' / ' + progress.total : '权威进度未知'),
        known ? pill(percent + '%') : pill('无可用进度', 'warn'),
        progress.reason ? h('span', { style: { color: COLORS.muted, fontSize: '12px' } }, progress.reason) : null,
      ),
      known ? h('div', { style: { marginTop: '8px', height: '6px', borderRadius: '3px', background: COLORS.border, overflow: 'hidden' } },
        h('div', { style: { width: percent + '%', height: '100%', background: COLORS.brand } }),
      ) : null,
      h('div', { style: { marginTop: '10px' } }, items.length ? items.map(function (item) {
        return h(Row, { key: item.id },
          h('div', { style: { display: 'flex', gap: '8px', alignItems: 'baseline', flexWrap: 'wrap' } },
            h('span', { style: { color: COLORS.brand, fontSize: '12px', fontWeight: 600 } }, item.id),
            h('span', {
              style: {
                color: COLORS.text, fontSize: '13px', lineHeight: '1.5',
                display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
              },
            }, item.title || '（没有标题）'),
          ),
          h('div', { style: { marginTop: '2px', display: 'flex', gap: '12px', flexWrap: 'wrap' } },
            item.ref ? h(Ref, null, item.ref) : null,
            item.progress_ref ? h('span', { style: { color: COLORS.faint, fontSize: '11px' } }, '进度来源 ' + item.progress_ref) : null,
          ),
        );
      }) : h(Empty, null, '快照里没有任务条目。')),
    );
  }

  function ErrorPanel(props) {
    var state = props.state;
    var text = '';
    if (state.status === 'no-workspace') text = '没有可用的工作区。';
    else if (state.status === 'no-session') text = '这个工作区还没有可用于读取文件的会话。先在左侧打开或创建一个会话，再回到此面板。';
    else if (state.status === 'no-remote') text = '当前宿主没有暴露 workspaceFiles 读取能力。';
    else if (state.status === 'no-snapshot') text = '未找到 .forgeflow/board.json。\n在项目根运行：node .forgeflow/dsh-plugin/generate-board.mjs --write';
    else if (state.status === 'bad-json') text = '快照不是合法 JSON：' + errorText(state.error);
    else if (state.status === 'bad-format') text = '快照格式不受支持：' + String(state.format) + '（期望 ff-board-v1）。' + (state.error ? '\n' + state.error : '');
    else text = '读取快照失败：' + errorText(state.error);
    return h(Empty, null, text);
  }

  function Board(props) {
    var ctx = props.ctx;
    var first = React.useState(null);
    var state = first[0];
    var setState = first[1];
    var selected = React.useState(null);
    var selectedWorkspaceId = selected[0];
    var setSelectedWorkspaceId = selected[1];
    var busy = React.useState(false);
    var loading = busy[0];
    var setLoading = busy[1];
    var viewState = React.useState('graph');
    var view = viewState[0];
    var setView = viewState[1];
    var sequence = React.useRef(0);

    var refresh = React.useCallback(async function (workspaceId) {
      sequence.current += 1;
      var current = sequence.current;
      setLoading(true);
      setState({ status: 'loading', scope: scopeFor(ctx, workspaceId === undefined ? null : workspaceId) });
      try {
        var next = await loadPanel(ctx, workspaceId === undefined ? null : workspaceId);
        if (sequence.current === current) setState(next);
      } catch (error) {
        if (sequence.current === current) setState({ status: 'read-error', error: error });
      } finally {
        if (sequence.current === current) setLoading(false);
      }
    }, [ctx]);

    React.useEffect(function () {
      refresh(null);
    }, [refresh]);

    React.useEffect(function () {
      return function () { sequence.current += 1; };
    }, []);

    var scope = state && state.scope ? state.scope : scopeFor(ctx, selectedWorkspaceId);
    var workspace = scope.workspace;
    var workspaces = scope.workspaces || [];
    var board = state && state.status === 'ready' ? state.board : null;
    var diagram = state && state.diagram;
    var hasDiagram = diagram && diagram.status === 'ready';
    var showDiagram = view === 'graph' && hasDiagram;

    return h('div', { 'data-ff-board-version': 'graph-first-v1', style: { height: '100%', minHeight: 0, boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: '12px', overflow: 'hidden', padding: '18px 22px', background: COLORS.bg, color: COLORS.text } },
      h('div', { style: { display: 'flex', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap' } },
        h('div', { style: { flex: '1 1 240px', minWidth: 0 } },
          h('h2', { style: { margin: 0, fontSize: '16px', fontWeight: 600 } }, TITLE),
          h('div', { style: { color: COLORS.faint, fontSize: '12px', marginTop: '4px', wordBreak: 'break-all' } },
            workspace ? workspace.path : '未识别工作区',
            showDiagram ? ' · 快照 ' + GRAPH_PATH : board ? ' · 快照 ' + BOARD_PATH : '',
          ),
        ),
        workspaces.length > 1 ? h('select', {
          value: workspace && workspace.workspaceId ? workspace.workspaceId : '',
          onChange: function (event) {
            var value = event.target.value;
            setSelectedWorkspaceId(value);
            setView('graph');
            refresh(value);
          },
          style: {
            background: COLORS.card, color: COLORS.text, border: '1px solid ' + COLORS.border,
            borderRadius: '6px', padding: '5px 8px', fontSize: '12px', maxWidth: '260px',
          },
        }, workspaces.map(function (item) {
          return h('option', { key: item.workspaceId, value: item.workspaceId }, item.title || item.path);
        })) : null,
        h('button', {
          type: 'button',
          onClick: function () { refresh(workspace && workspace.workspaceId ? workspace.workspaceId : null); },
          disabled: loading,
          style: {
            background: COLORS.card, color: COLORS.text, border: '1px solid ' + COLORS.border,
            borderRadius: '6px', padding: '5px 12px', fontSize: '12px', cursor: loading ? 'default' : 'pointer',
          },
        }, loading ? '刷新中…' : '刷新'),
      ),
      h('div', { role: 'group', 'aria-label': '看板视图', style: { display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' } },
        h('button', { type: 'button', style: { background: COLORS.card, color: COLORS.text, border: '1px solid ' + COLORS.border, borderRadius: '6px', padding: '5px 8px', fontSize: '12px' }, disabled: !hasDiagram, 'aria-pressed': Boolean(showDiagram), onClick: function () { setView('graph'); } }, '交互式架构图'),
        h('button', { type: 'button', style: { background: COLORS.card, color: COLORS.text, border: '1px solid ' + COLORS.border, borderRadius: '6px', padding: '5px 8px', fontSize: '12px' }, 'aria-pressed': !showDiagram, onClick: function () { setView('status'); } }, '状态与进度'),
        h('span', { style: { color: COLORS.muted, fontSize: '12px' } }, '只读快照；刷新不生成文件、不执行命令。'),
      ),
      state === null || state.status === 'loading' ? h('div', { role: 'status', style: { color: COLORS.muted, fontSize: '13px' } }, '正在读取快照…') : null,
      diagram && !hasDiagram ? h('div', { role: 'status', style: { color: COLORS.warn, fontSize: '12px' } }, diagram.reason) : null,
      showDiagram ? h('iframe', { key: String(workspace && workspace.workspaceId) + ':' + String(sequence.current), title: 'ForgeFlow 交互式架构图', sandbox: 'allow-scripts', referrerPolicy: 'no-referrer', srcDoc: diagram.html, style: { flex: '1 1 auto', minHeight: 0, width: '100%', border: '1px solid ' + COLORS.border, borderRadius: '8px', background: '#fff' } }) : null,
      !showDiagram && state !== null && state.status !== 'ready' && state.status !== 'loading' ? h('div', { style: { overflow: 'auto' } }, h(ErrorPanel, { state: state })) : null,
      !showDiagram && board ? h('div', { style: { overflow: 'auto', flex: '1 1 auto', minHeight: 0 } },
        h(Section, {
          title: '需求',
          count: '共 ' + (board.requirements || []).length + ' 条 · 基线 ' + String((board.intent && board.intent.baseline_ref) || '未标注'),
        }, h(RequirementBlock, { items: board.requirements })),
        h(Section, { title: '架构', count: (board.architecture && board.architecture.items ? board.architecture.items.length : 0) + ' 份参考文档' },
          h(ArchitectureBlock, { architecture: board.architecture })),
        h(Section, { title: '模块', count: '共 ' + (board.modules || []).length + ' 个' },
          h(ModuleBlock, { items: board.modules })),
        h(Section, { title: '任务进度', count: '共 ' + ((board.tasks && board.tasks.items) || []).length + ' 个任务' },
          h(ProgressBlock, { tasks: board.tasks })),
        h('div', { style: { marginTop: '18px', color: COLORS.faint, fontSize: '11px', lineHeight: '1.6' } },
          '只读快照。数据来源：' + (board.sources || []).join('、') + '。更新快照后点“刷新”。',
        ),
      ) : null,
    );
  }

  function Icon() {
    return h('svg', { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' },
      h('rect', { x: 3, y: 4, width: 18, height: 16, rx: 2 }),
      h('path', { d: 'M3 9h18' }),
      h('path', { d: 'M9 9v11' }),
    );
  }

  function guarded(label, register) {
    return function () {
      try {
        return register();
      } catch (error) {
        if (typeof console !== 'undefined') console.error('[forgeflow-board] ' + label + ' registration failed', error);
        return undefined;
      }
    };
  }

  // The host may apply a client plugin twice (for example after a hot reload or a
  // profile re-read). A slot rejects duplicate ids/keys, so check the live slot
  // before registering and treat an already-present entry as success.
  function alreadyRegistered(ctx, slotName, matches) {
    try {
      if (!ctx.slots || typeof ctx.slots.entries !== 'function') return false;
      var entries = ctx.slots.entries(slotName);
      return Array.isArray(entries) && entries.some(function (entry) {
        return entry && entry.options && matches(entry.options);
      });
    } catch (error) {
      return false;
    }
  }

  function apply(ctx) {
    var pluginCtx = ctx;
    try {
      ctx.slots.inject('sidebar.panellist', guarded('sidebar', function () {
        if (alreadyRegistered(ctx, 'sidebar.panellist', function (options) { return options.id === PANEL_ID; })) return undefined;
        return ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 21,
          label: function () { return TITLE; },
        }, Icon);
      }));
      ctx.slots.inject('main', guarded('main', function () {
        if (alreadyRegistered(ctx, 'main', function (options) { return options.key === PANEL_ID; })) return undefined;
        return ctx.slots.register({ name: 'main', key: PANEL_ID }, function () {
          return h(Board, { ctx: pluginCtx });
        });
      }));
    } catch (error) {
      if (typeof console !== 'undefined') console.error('[forgeflow-board] register failed', error);
    }
  }

  var plugin = { inject: ['slots', 'sessions', 'workspaces', 'remote', 'remote.workspaceFiles'], apply: apply };
  plugin.__test = { validateBoard: validateBoard, scopeFor: scopeFor, loadBoard: loadBoard, loadPanel: loadPanel, graphFrame: graphFrame, Board: Board, samePath: samePath };
  return plugin;
}
