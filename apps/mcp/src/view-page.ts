/**
 * The page of the MCP App of Data Hub (FR-CL-01): one page that shows a Resource (FR-CL-07), a Preview
 * (FR-CL-09), a publication (FR-CL-12), the result of a query (FR-CL-21), a step of the Owner Journey with its
 * overview and its Learning Cards folded (FR-CL-30, FR-CL-33), a whole Learning Card (FR-LR-26) or the EDA of a
 * Resource (FR-ED-15, FR-ED-16), by the `view` of the tool result. It stands on its own, without the navigation of Data Hub, and carries a link to the spot in Data
 * Hub, in one form with the mark of Data Hub (FR-CL-06, DEC-CL-19). The
 * buttons that approve, send a Request, publish or give the reading of a result of the EDA call tools only the MCP App
 * may call (DEC-CL-07, DEC-ED-29). For a User
 * whose results show in a card only, it reads the rows itself, through tools only it may call, says under the grid
 * that Claude does not read them, and tells Claude no value of them (FR-CL-28, DEC-UX-193).
 *
 * The sandbox in Claude loads nothing from outside, so the MCP Apps SDK is inlined at `BUNDLE` (view.ts),
 * and the values below are those of docs/design/tokens.css, which a test keeps in step (DEC-PF-28).
 */
export const VIEW_PAGE = String.raw`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Data Hub</title>
<style>
:root {
  --font-family: 'Poppins', system-ui, sans-serif;
  --font-mono: ui-monospace, Menlo, monospace;
  --font-symbol: 'Segoe UI Symbol', 'Apple Symbols', 'Noto Sans Symbols 2', 'DejaVu Sans', sans-serif;
  --weight-medium: 500;
  --text-body: 13px;
  --text-small: 12px;
  --text-meta: 11px;
  --radius-chip: 7px;
  --radius-sm: 10px;
  --radius-md: 14px;
  --radius-pill: 999px;
  --col-magenta: #DD2C88;
  --col-teal: #3CB8B1;
  --col-teal-ink: #2A9690;
  --col-slate: #4A7698;
  --surface-solid: #FFFFFF;
  --surface-sub: #F7F5F2;
  --tint-hover: #EFECE8;
  --tint-active: #E3DFD9;
  --text-primary: #34302C;
  --text-secondary: #5E5852;
  --text-muted: #8C857E;
  --signal-warn: #B07A28;
  --signal-urgent: #C4432F;
}
[data-theme="dark"] {
  --surface-solid: #322E2A;
  --surface-sub: #3A3632;
  --tint-hover: #3B3732;
  --tint-active: #4A453F;
  --text-primary: #EDE9E4;
  --text-secondary: #BDB6AE;
  --text-muted: #8F877F;
  --signal-warn: #D9A453;
  --signal-urgent: #E2725E;
}
/* The theme the page is in, told to the browser too: a frame whose scheme differs from Claude's is painted white
   behind the page, and shows in the rounded corners of the card in dark mode. */
:root { color-scheme: light; }
[data-theme="dark"] { color-scheme: dark; }
* { box-sizing: border-box; }
[hidden] { display: none !important; }
html, body { margin: 0; background: transparent; }
body { font-family: var(--font-family); font-size: var(--text-body); color: var(--text-primary); line-height: 1.5; }
#root { border-radius: 16px; background: var(--surface-solid); outline: 1px solid var(--tint-active); outline-offset: -1px; padding: 14px 16px 16px; display: grid; gap: 12px; }
.meta { font-size: var(--text-meta); color: var(--text-muted); display: block; }
.ci { display: inline-flex; vertical-align: -2px; margin-right: 4px; }
.ci svg { width: 14px; height: 14px; }
.mono { font-family: var(--font-mono); }
.title { font-size: 15px; font-weight: var(--weight-medium); }
.head { display: flex; align-items: flex-start; gap: 10px; }
.head > div { flex: 1; min-width: 0; }
.row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.status { display: inline-flex; align-items: center; gap: 6px; font-size: var(--text-meta); color: var(--text-secondary); background: var(--surface-sub); padding: 4px 10px; border-radius: var(--radius-pill); }
.status.warn { color: var(--signal-warn); }
.bars { display: inline-flex; align-items: flex-end; gap: 1.5px; height: 11px; }
.bars i { width: 3px; border-radius: 1px; background: var(--tint-active); }
.bars i.on { background: var(--text-primary); }
.alert { display: flex; gap: 10px; padding: 10px 14px; border-radius: var(--radius-md); background: color-mix(in srgb, var(--signal-warn) 13%, var(--surface-solid)); font-size: var(--text-small); }
.tabs { display: flex; gap: 2px; }
.tab { font: inherit; background: none; border: 0; padding: 6px 12px; border-radius: var(--radius-sm); color: var(--text-muted); cursor: pointer; }
.tab.on { background: var(--surface-sub); color: var(--text-primary); }
.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 10px; }
.tile { border-radius: var(--radius-md); padding: 12px 14px; background: var(--surface-sub); font-size: var(--text-small); }
.tile.wide { grid-column: 1 / -1; }
.label { font-size: var(--text-meta); color: var(--text-muted); margin-bottom: 6px; }
.origin { font-size: 10px; color: var(--text-muted); background: var(--surface-solid); padding: 1px 8px; border-radius: var(--radius-pill); margin-left: 6px; }
.pair { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 14px; }
.pair p { margin: 4px 0 0; }
.chip { display: inline-block; font: var(--text-meta) var(--font-mono); color: var(--text-secondary); background: var(--surface-solid); padding: 3px 8px; border-radius: var(--radius-chip); margin: 0 4px 4px 0; }
.pill { font-size: 10px; color: var(--text-secondary); background: var(--tint-hover); padding: 2px 7px; border-radius: var(--radius-pill); margin-right: 4px; white-space: nowrap; }
dl { margin: 0; display: grid; grid-template-columns: auto 1fr; gap: 4px 12px; }
dt { color: var(--text-muted); }
dd { margin: 0; }
table { width: 100%; border-collapse: collapse; font-size: var(--text-small); }
th { text-align: left; font-weight: var(--weight-medium); color: var(--text-secondary); padding: 6px 8px; border-bottom: 1px solid var(--tint-active); vertical-align: bottom; }
td { padding: 6px 8px; border-bottom: 1px solid var(--tint-hover); vertical-align: top; }
td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; }
th small { display: block; font: 10px var(--font-mono); color: var(--text-muted); }
.scroll { overflow: auto; max-height: 420px; border-radius: var(--radius-md); outline: 1px solid var(--tint-active); }
.params { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding: 10px 12px; border-radius: var(--radius-md); background: var(--surface-sub); }
.params label { display: inline-flex; align-items: center; gap: 6px; font-size: var(--text-small); color: var(--text-muted); }
select, input, textarea { font: var(--text-small) var(--font-family); color: var(--text-primary); background: var(--surface-solid); border: 1px solid var(--tint-active); border-radius: var(--radius-sm); padding: 5px 8px; }
textarea { width: 100%; resize: vertical; }
.preflight { margin-left: auto; font-size: var(--text-meta); color: var(--text-secondary); background: var(--surface-solid); padding: 4px 10px; border-radius: var(--radius-pill); }
.lp { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: var(--text-small); color: var(--text-muted); }
.lp .several { display: inline-flex; gap: 10px; flex-wrap: wrap; color: var(--text-primary); }
.lp .several label { display: inline-flex; align-items: center; gap: 4px; }
.lp button.quiet { padding: 3px 10px; font-size: var(--text-meta); }
.params button.primary:disabled { opacity: .45; cursor: default; }
.lp select:disabled, .lp input:disabled { opacity: .55; }
th .described { text-decoration: underline dotted; text-underline-offset: 3px; cursor: help; }
details.fields dl { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 4px 12px; margin: 8px 0 0; font-size: var(--text-small); }
details.fields dt { font-family: var(--font-mono); font-size: var(--text-meta); }
details.fields dd { margin: 0; color: var(--text-secondary); }
.foot { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; border-top: 1px solid var(--tint-hover); padding-top: 12px; font-size: var(--text-meta); color: var(--text-muted); }
.foot a { margin-left: auto; }
a { color: var(--text-primary); cursor: pointer; }
button.primary, button.quiet { font: var(--weight-medium) var(--text-small) var(--font-family); border-radius: var(--radius-pill); padding: 7px 14px; cursor: pointer; border: 0; }
button.primary { background: var(--text-primary); color: var(--surface-solid); }
button.primary.high { background: var(--signal-urgent); color: #fff; }
button.quiet { background: var(--surface-solid); color: var(--text-primary); outline: 1px solid var(--tint-active); }
button:disabled { opacity: .4; cursor: default; }
.pager { display: inline-flex; gap: 6px; margin-left: auto; align-items: center; }
.declare { display: flex; align-items: center; gap: 12px; padding: 8px 8px 8px 14px; border-radius: var(--radius-md); outline: 1px solid var(--tint-active); }
.declare label { flex: 1; display: flex; gap: 10px; align-items: flex-start; font-size: var(--text-small); }
.checks div { padding: 2px 0; font-size: var(--text-small); }
pre { margin: 8px 0 0; padding: 10px 12px; border-radius: var(--radius-md); background: var(--surface-solid); font: 12px/1.6 var(--font-mono); white-space: pre-wrap; }
summary { cursor: pointer; font-size: var(--text-meta); color: var(--text-muted); }
.error { color: var(--signal-urgent); font-size: var(--text-small); }
/* In a card only: one line under the foot of the grid, that Claude does not read its rows (FR-CL-28, DEC-UX-193) */
.result-private { display: flex; align-items: center; gap: 6px; margin: 0; font-size: var(--text-meta); color: var(--text-muted); }
.result-private svg { flex: none; width: 14px; height: 14px; }
/* Every link to Data Hub, one form: the mark of Data Hub, what it opens, the arrow of a link that leaves (DEC-UX-274) */
.dh-link { display: inline-flex; align-items: center; gap: 6px; }
.dh-mark { flex: none; }
/* The Owner Journey: the window of a step (DEC-CL-18): the overview at hand, what the step holds now, what its text
   is for, and its Learning Cards folded under "How can we help with this step?" (DEC-UX-271 to DEC-UX-275) */
.ic { display: inline-flex; flex: none; }
.ic svg { width: 1em; height: 1em; }
.oj-progress { display: flex; gap: 3px; }
.oj-progress i { flex: 1; height: 4px; border-radius: 2px; background: var(--tint-active); }
.oj-progress i.done { background: var(--col-teal-ink); }
.oj-progress i.now { background: var(--text-primary); }
.oj-where { border-radius: var(--radius-md); background: var(--surface-sub); }
.oj-where > summary { list-style: none; display: grid; gap: 8px; padding: 10px 12px; cursor: pointer; font-size: var(--text-small); color: var(--text-primary); }
.oj-where > summary::-webkit-details-marker, .help-card > summary::-webkit-details-marker { display: none; }
.oj-where .line { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
.oj-where .where { flex: 1; min-width: 0; }
.oj-where .where b, .help-card .tt { font-weight: var(--weight-medium); }
.oj-where .tally { display: inline-flex; align-items: center; gap: 6px; font-size: var(--text-meta); color: var(--text-muted); }
.oj-where .tally .open { color: var(--signal-warn); }
.chev { color: var(--text-muted); transition: transform .15s ease; }
details[open] > summary .chev { transform: rotate(180deg); }
.oj-list { list-style: none; margin: 0; padding: 0 12px 8px; }
.oj-list li { display: grid; grid-template-columns: 22px minmax(0, 1fr) auto; gap: 8px; align-items: baseline; padding: 6px 0; border-top: 1px solid var(--tint-hover); font-size: var(--text-small); }
.oj-list li.now { font-weight: var(--weight-medium); }
.oj-list .n { color: var(--text-muted); font-variant-numeric: tabular-nums; }
.oj-list .mk { margin-left: 6px; font-size: var(--text-meta); font-weight: normal; color: var(--text-muted); }
.oj-list .st { font-size: var(--text-meta); font-weight: normal; color: var(--text-muted); text-align: right; }
.oj-list .st.done { color: var(--col-teal-ink); }
.oj-list .st.missing { color: var(--signal-warn); }
.oj-list .st.optional { font-style: italic; }
.held + .held { margin-top: 10px; }
.held p { margin: 0; }
.held ul { margin: 2px 0 0; padding-left: 18px; }
.held strong { font-weight: var(--weight-medium); }
.held .gap + .gap { margin-top: 6px; }
.scope { display: inline-flex; gap: 5px; margin: 4px 4px 0 0; padding: 2px 9px; border-radius: var(--radius-pill); background: var(--surface-solid); font-size: var(--text-meta); color: var(--text-secondary); }
.scope .k { color: var(--text-muted); }
.none { color: var(--text-muted); font-style: italic; }
.term { display: inline-grid; place-items: center; width: 22px; height: 22px; padding: 0; border: 0; border-radius: 50%; background: none; color: var(--text-muted); font-family: var(--font-symbol); font-size: 14px; cursor: pointer; }
.term:hover, .term[aria-expanded="true"] { color: var(--text-primary); background: var(--tint-hover); }
.term:focus-visible { outline: 2px solid var(--text-primary); outline-offset: 1px; }
.term-def { display: grid; gap: 6px; margin: -6px 0 0; padding: 10px 12px; border-radius: var(--radius-md); background: var(--surface-sub); font-size: var(--text-small); line-height: 1.5; color: var(--text-secondary); }
.term-def p { margin: 0; }
.term-def b { color: var(--text-primary); font-weight: var(--weight-medium); }
@media (max-width: 520px) { .term { width: 44px; height: 44px; } }
/* The fields suggested by Claude, decided by the User (DEC-UX-281) */
.basis { margin: 0; font-size: var(--text-small); line-height: 1.5; color: var(--text-secondary); }
.done { display: flex; gap: 10px; align-items: flex-start; padding: 10px 14px; border-radius: var(--radius-md); background: var(--surface-sub); font-size: var(--text-small); }
.done b, .theirs b { font-weight: var(--weight-medium); color: var(--text-primary); }
.fseg { display: flex; gap: 2px; flex-wrap: wrap; }
.fseg button { font: inherit; font-size: var(--text-small); background: none; border: 0; padding: 4px 10px; border-radius: var(--radius-pill); color: var(--text-muted); cursor: pointer; }
.fseg button.on { background: var(--surface-sub); color: var(--text-primary); font-weight: var(--weight-medium); }
.fseg .n { margin-left: 5px; color: var(--text-muted); font-weight: 400; }
.frows { display: grid; }
.frow { display: grid; grid-template-columns: auto minmax(110px, .7fr) minmax(0, 1.3fr); gap: 6px 14px; align-items: start; padding: 12px 2px; border-top: 1px solid var(--tint-hover); }
.frow[hidden] { display: none; }
.fkey { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px 4px 7px; border-radius: var(--radius-pill); font-size: var(--text-meta); color: var(--text-muted); cursor: pointer; white-space: nowrap; }
.fkey input { margin: 0; padding: 0; accent-color: var(--text-primary); }
.fkey:has(input:checked) { color: var(--text-primary); background: var(--surface-sub); }
.fflags { display: grid; gap: 4px; justify-items: start; }
.flock { cursor: help; }
.fwhy { margin-top: 3px; font-size: var(--text-meta); line-height: 1.45; color: var(--col-teal-ink); }
.fvis { margin-left: auto; align-self: center; font-size: var(--text-meta); color: var(--text-secondary); }
.frow[data-hidden] .fname code { color: var(--text-muted); }
.fname { display: grid; gap: 3px; min-width: 0; }
.fname code { font: var(--weight-medium) var(--text-small) var(--font-mono); overflow-wrap: anywhere; }
.fdbt { margin-top: 3px; font-size: var(--text-meta); line-height: 1.45; color: var(--text-secondary); }
.fdbt .meta { display: block; }
.ftext { display: grid; gap: 4px; min-width: 0; }
.ftext textarea { min-height: 54px; field-sizing: content; line-height: 1.5; box-sizing: border-box; }
.fmark { justify-self: start; font-size: 10px; padding: 1px 7px; border-radius: var(--radius-pill); color: var(--text-secondary); background: var(--tint-hover); }
.fmark.suggested { color: var(--col-teal-ink); background: color-mix(in srgb, var(--col-teal-ink) 12%, var(--surface-solid)); }
.fmark.edited { color: var(--text-primary); background: var(--tint-active); }
.fmark.unsaved { color: var(--signal-warn); background: color-mix(in srgb, var(--signal-warn) 12%, var(--surface-solid)); }
.fneeds { font-size: var(--text-meta); color: var(--signal-warn); }
.theirs { grid-column: 2 / -1; display: grid; gap: 6px; padding: 10px 12px; border-radius: var(--radius-md); background: color-mix(in srgb, var(--signal-warn) 10%, var(--surface-solid)); font-size: var(--text-small); }
.theirs p { margin: 0; line-height: 1.5; }
.theirs .acts { display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap; }
.fsave { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.fsave .meta { flex: 1; min-width: 160px; display: inline; }
.fsave button.primary:disabled { opacity: .45; cursor: default; }
.gets { display: grid; gap: 8px; }
.get { display: grid; grid-template-columns: 22px minmax(0, 1fr); gap: 10px; align-items: start; font-size: var(--text-small); }
.get > .ic, .get > .dh-mark { margin-top: 2px; font-size: 17px; color: var(--col-teal-ink); }
.get p { margin: 0; }
.get b { font-weight: var(--weight-medium); }
.help { display: grid; gap: 4px; }
.help > .label { display: flex; align-items: center; gap: 6px; }
.help-card { border-radius: var(--radius-md); background: color-mix(in srgb, var(--col-teal-ink) 7%, var(--surface-solid)); }
.help-card > summary { list-style: none; display: grid; grid-template-columns: 18px auto minmax(0, 1fr) auto; gap: 8px; align-items: center; padding: 8px 12px; cursor: pointer; font-size: var(--text-small); color: var(--text-primary); }
.help-card > summary > .ic { font-size: 16px; color: var(--col-teal-ink); }
.help-card .body { display: grid; gap: 4px; padding: 0 12px 10px 38px; font-size: var(--text-small); }
.help-card .body p { margin: 0; }
.help-card .acts { display: flex; flex-wrap: wrap; gap: 14px; align-items: center; margin-top: 2px; }
.num { font: var(--text-meta) var(--font-mono); color: var(--text-muted); }
.gain { color: var(--text-secondary); }
/* A whole Learning Card, in its five steps (FR-LR-26) */
.rule.big { font-size: 15px; line-height: 1.45; margin: 0; }
blockquote.quote { margin: 0; padding: 4px 0 4px 12px; border-left: 3px solid var(--tint-active); font-size: 14px; }
blockquote.quote .meta { margin-top: 4px; }
.question { display: grid; gap: 6px; }
.question + .question { margin-top: 14px; }
.answer { font: inherit; text-align: left; background: var(--surface-sub); border: 0; border-radius: var(--radius-sm); padding: 8px 12px; cursor: pointer; color: var(--text-primary); }
.answer.picked { outline: 2px solid var(--text-secondary); }
.answer.right.shown { outline: 2px solid var(--col-teal-ink); }
.choices { margin: 0; padding-left: 18px; }
.tabs { flex-wrap: wrap; }
/* The Summary of a Resource, as the Overview of Data Hub shows it (FR-CL-26) */
.legend { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; font-size: var(--text-meta); color: var(--text-muted); }
.legend .weight { margin-left: 8px; }
.legend .weight:first-child { margin-left: 0; }
.weight { font-size: 10px; font-weight: var(--weight-medium); padding: 2px 8px; border-radius: var(--radius-pill); white-space: nowrap; }
.weight.w1 { color: var(--surface-solid); background: var(--text-primary); }
.weight.w2 { color: var(--text-primary); background: var(--tint-active); }
.weight.w3 { color: var(--text-primary); outline: 1px solid var(--text-muted); outline-offset: -1px; }
.weight.w4 { color: var(--text-muted); background: var(--tint-hover); }
.sum { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.sum-part { display: grid; grid-template-columns: 130px minmax(0, 1fr); gap: 12px; padding: 12px 14px; border-radius: var(--radius-md); background: var(--surface-sub); }
.sum-side { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; }
.sum-n { font-size: 18px; font-weight: var(--weight-medium); line-height: 1; }
.sum-title { display: flex; align-items: baseline; gap: 10px; margin-bottom: 4px; }
.sum-title h3 { flex: 1; margin: 0; font-size: var(--text-body); font-weight: var(--weight-medium); }
.sum-main { font-size: var(--text-small); color: var(--text-secondary); line-height: 1.6; min-width: 0; overflow-wrap: anywhere; }
.sum-main p { margin: 0 0 6px; }
.sum-main p:last-child { margin-bottom: 0; }
.sum-main ul { margin: 0 0 6px; padding-left: 18px; }
.sum-main ul ul { margin: 2px 0 0; }
.sum-main .md { color: var(--text-primary); }
.sum-main .md strong { font-weight: var(--weight-medium); }
.sum-main code { font: 11px var(--font-mono); }
.sum-main .origin { margin: 0 6px 0 0; background: var(--surface-solid); }
.link { font: inherit; background: none; border: 0; padding: 0; color: var(--text-secondary); cursor: pointer; text-decoration: underline; text-underline-offset: 3px; }
/* The EDA of a Resource (FR-ED-15, FR-ED-16, DEC-UX-329): where it stands with the bar of its EDA-Setup, what needs a
   look first, and per EDA-Step its EDA-Probes in words and numbers, without charts; the result of one EDA-Probe per
   field with the button Seen of the User; and the run the User approves, with its gauge */
.ed-bar { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 3px; }
.ed-bar i { height: 5px; border-radius: 3px; background: var(--tint-active); }
.ed-bar i.ed-done { background: var(--col-teal); }
.ed-bar i.ed-coming { background: repeating-linear-gradient(135deg, var(--tint-active) 0 3px, transparent 3px 5px); }
.status .ic { font-size: 13px; }
.status.ed-explored, .status .ed-ok { color: var(--col-teal-ink); }
.ed-look { color: var(--signal-warn); }
.ed-expected { color: var(--col-teal-ink); }
.ed-judge { color: var(--col-slate); }
.ed-att { display: flex; gap: 8px; align-items: flex-start; padding: 10px 12px; border-radius: var(--radius-md); background: color-mix(in srgb, var(--signal-warn) 8%, var(--surface-solid)); font-size: var(--text-small); line-height: 1.5; }
.ed-att.quiet { background: var(--surface-sub); }
.ed-att b { font-weight: var(--weight-medium); }
.ed-att > .ic, .ed-probe > .ic { font-size: 16px; margin-top: 2px; }
.ed-sec h3 { display: flex; align-items: baseline; flex-wrap: wrap; gap: 8px; margin: 0 0 6px; font-size: var(--text-small); font-weight: var(--weight-medium); }
.ed-sec h3 small { font-size: var(--text-meta); font-weight: normal; color: var(--text-muted); }
.ed-sec h3 small.ed-open { color: var(--signal-warn); }
.ed-sec code, .ed-att code { font-family: var(--font-mono); font-size: .92em; }
.ed-probe { display: grid; grid-template-columns: 18px minmax(0, 1fr); gap: 8px; padding: 8px 10px; border-radius: var(--radius-md); background: var(--surface-sub); }
.ed-probe + .ed-probe { margin-top: 6px; }
.ed-probe b { font-size: var(--text-small); font-weight: var(--weight-medium); }
.ed-probe p { margin: 2px 0 0; font-size: var(--text-small); line-height: 1.5; }
.ed-probe .meta { margin-top: 3px; }
.ed-probe .ed-miss { color: var(--signal-warn); }
.ed-tone { font-size: 10.5px; font-weight: var(--weight-medium); margin-left: 6px; }
.ed-quiet { display: flex; gap: 8px; align-items: baseline; margin: 6px 0 0; padding: 0 10px; font-size: var(--text-meta); color: var(--text-muted); line-height: 1.5; }
.ed-lead { margin: 0; line-height: 1.5; }
.ed-lead .ed-tone { margin: 0 6px 0 0; }
.ed-rows { margin-top: 8px; }
.ed-rows td { font-variant-numeric: tabular-nums; }
.ed-rows td .meta { display: block; }
.ed-fill { display: inline-block; position: relative; overflow: hidden; width: 90px; height: 6px; border-radius: 3px; background: var(--col-teal); vertical-align: middle; }
.ed-fill i { position: absolute; top: 0; right: 0; bottom: 0; background: repeating-linear-gradient(135deg, var(--signal-warn) 0 2px, transparent 2px 4px); }
.ed-sub td { padding-top: 0; }
.ed-top { list-style: none; margin: 0; padding: 0; display: grid; gap: 3px; }
.ed-top li { display: grid; grid-template-columns: minmax(0, 11em) minmax(0, 1fr) 4.5em; gap: 8px; align-items: center; font-size: var(--text-meta); }
.ed-top li > span:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ed-top li > span:last-child { text-align: right; font-variant-numeric: tabular-nums; }
.ed-share { display: block; height: 6px; border-radius: 3px; background: var(--tint-active); overflow: hidden; }
.ed-share i { display: block; height: 100%; border-radius: 3px; background: var(--col-teal); }
.ed-top li.ed-others, .ed-top li.ed-empty { color: var(--text-muted); }
.ed-top li.ed-others .ed-share i { background: var(--text-muted); }
.ed-top li.ed-empty .ed-share i { background: repeating-linear-gradient(135deg, var(--signal-warn) 0 2px, transparent 2px 4px); }
.ed-reads { display: grid; gap: 8px; margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--tint-hover); }
.ed-read { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: var(--text-meta); color: var(--text-muted); }
.ed-read .ed-of { margin-right: 4px; }
.ed-read button.quiet { display: inline-flex; align-items: center; gap: 5px; padding: 4px 10px; font-size: var(--text-meta); white-space: nowrap; }
.ed-read button.quiet.on { background: var(--text-primary); color: var(--surface-solid); outline-color: var(--text-primary); }
.ed-go { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
.ed-go button .ic { margin-right: 6px; vertical-align: -2px; }
.ed-gauge { display: block; flex: 1; min-width: 200px; }
.ed-track { position: relative; display: block; height: 6px; border-radius: 3px; background: var(--tint-active); }
.ed-gfill { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 3px; background: var(--signal-warn); }
.ed-mark { position: absolute; top: -3px; width: 2px; height: 12px; margin-left: -1px; background: var(--text-primary); }
.ed-legend { position: relative; display: block; height: 12px; margin-top: 4px; font-size: 10px; color: var(--text-muted); }
.ed-legend span { position: absolute; white-space: nowrap; }
.ed-legend span:last-child { transform: translateX(-100%); }
.ed-why { margin: 12px 0 0; line-height: 1.5; }
.ed-why b { font-weight: var(--weight-medium); color: var(--text-primary); }
@media (max-width: 520px) {
  .ed-gauge { min-width: 0; width: 100%; }
  .ed-read .ed-of { flex-basis: 100%; }
  .ed-read button.quiet { flex: 1 1 30%; width: auto; justify-content: center; }
}
/* Fold: every MCP App folds to its head with the button at its top right (FR-CL-27, DEC-UX-181) */
#root > .head, #root > .head-row { position: relative; }
.fold { flex: none; width: 28px; height: 28px; margin: -4px -6px 0 0; display: inline-flex; align-items: center; justify-content: center; border: 0; border-radius: var(--radius-sm); background: none; color: var(--text-muted); cursor: pointer; }
.fold:hover { background: var(--surface-sub); color: var(--text-primary); }
.fold svg { width: 14px; height: 14px; transition: transform .2s ease; }
#root.folded .fold svg { transform: rotate(180deg); }
#root.folded > :not(.head) { display: none; }
/* On a phone (FR-CL-27, DEC-UX-180): the frame takes the width of the screen, 360 px or less */
#root, #root > * { min-width: 0; }
.mono { overflow-wrap: anywhere; }
@media (max-width: 520px) {
  #root { padding: 12px; gap: 10px; }
  .head { flex-wrap: wrap; }
  .head > div { flex: 1 1 180px; }
  .fold { width: 44px; height: 44px; margin: -10px -10px 0 0; }
  .tabs { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; }
  .tab { min-height: 44px; }
  .sum-part { grid-template-columns: minmax(0, 1fr); gap: 6px; padding: 12px; }
  .sum-side { flex-direction: row; align-items: center; gap: 8px; }
  .sum-n { font-size: 16px; }
  .legend .weight { margin-left: 0; }
  dl { grid-template-columns: minmax(0, 1fr); gap: 0; }
  dt { margin-top: 6px; }
  dt:first-child { margin-top: 0; }
  table.stack thead { display: none; }
  table.stack, table.stack tbody, table.stack tr, table.stack td { display: block; }
  table.stack tr { display: grid; grid-template-columns: auto minmax(0, 1fr); column-gap: 10px; align-items: baseline; padding: 10px 2px; border-bottom: 1px solid var(--tint-hover); }
  table.stack td { grid-column: 1 / -1; padding: 2px 0; border: 0; }
  table.stack td.name { grid-column: 1; font-size: var(--text-body); }
  table.stack td.type { grid-column: 2; }
  table.stack td[data-label]::before { content: attr(data-label); display: block; font-size: var(--text-meta); color: var(--text-muted); margin-top: 6px; }
  .params { flex-direction: column; align-items: stretch; }
  .params label { display: grid; grid-template-columns: auto minmax(0, 1fr); }
  .lp { display: grid; grid-template-columns: auto minmax(0, 1fr); }
  .frow { grid-template-columns: minmax(0, 1fr) auto; }
  .frow > .fkey, .frow .fflags { grid-column: 2; grid-row: 1; }
  .frow .fkey { min-height: 44px; }
  .frow .fname { grid-column: 1; grid-row: 1; }
  .frow .ftext, .theirs { grid-column: 1 / -1; }
  .fsave button.primary { width: 100%; min-height: 44px; }
  .lp button.quiet { grid-column: 2; justify-self: start; width: auto; }
  .lp select, .lp input:not([type=checkbox]) { min-height: 40px; }
  .params select, .params input { min-height: 40px; }
  .preflight { margin-left: 0; align-self: flex-start; }
  .pager { margin-left: 0; width: 100%; justify-content: space-between; }
  .pager button { min-width: 40px; min-height: 40px; }
  .declare { flex-direction: column; align-items: stretch; padding: 12px; }
  button.primary, button.quiet { width: 100%; min-height: 44px; }
  .foot { flex-direction: column; align-items: stretch; }
  .foot a { margin-left: 0; text-align: center; padding: 12px; border-radius: var(--radius-pill); outline: 1px solid var(--tint-active); }
}
</style>
</head>
<body>
<main id="root"><p class="meta">Data Hub</p></main>
<script type="module">
/*BUNDLE*/
const { App } = McpApps;
const app = new App({ name: 'Data Hub', version: '1' }, { availableDisplayModes: ['inline', 'fullscreen'] });
const root = document.getElementById('root');
let view = null;
let tab = 'summary';
let folded = false;
// In a card only (FR-CL-28): set once a result says so; and the choices of a Preview the MCP App read itself, by Resource and window.
let cardOnly = false;
let keptChoices = { key: null, choices: null };

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const day = (value) => (value ? new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const levelOf = (name) => Number(String(name ?? '').split(' ')[0]);
const bars = (level) => '<span class="bars" aria-hidden="true">' + [0, 1, 2, 3, 4].map((n) => '<i class="' + (n < level ? 'on' : '') + '" style="height:' + (3 + n * 2) + 'px"></i>').join('') + '</span>';
const level = (name) => (name ? '<span class="status">' + bars(levelOf(name)) + esc(name) + '</span>' : '');
// The mark of Data Hub, its two rings, before every link to it (DEC-UX-274).
const MARK = '<svg class="dh-mark" width="18" height="12" viewBox="0 0 30 20" aria-hidden="true"><circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" stroke-width="2.4"/><circle cx="20" cy="10" r="8" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>';
const link = (url, label) => (url ? '<a class="dh-link" data-open="' + esc(url) + '">' + MARK + '<span>' + esc(label) + '</span> ↗</a>' : '');
const foot = (note, url, label = 'Open the Resource in Data Hub') => '<div class="foot"><span>' + esc(note) + '</span>' + link(url, label) + '</div>';
// A few drawings of Phosphor, inline: the sandbox loads nothing from outside.
const PATHS = {
  card: 'M176,207.24a119,119,0,0,0,16-7.73V240a8,8,0,0,1-16,0Zm11.76-88.43-56-29.87a8,8,0,0,0-7.52,14.12L171,128l17-9.06Zm64-29.87-120-64a8,8,0,0,0-7.52,0l-120,64a8,8,0,0,0,0,14.12L32,117.87v48.42a15.91,15.91,0,0,0,4.06,10.65C49.16,191.53,78.51,216,128,216a130,130,0,0,0,48-8.76V130.67L171,128l-43,22.93L43.83,106l0,0L25,96,128,41.07,231,96l-18.78,10-.06,0L188,118.94a8,8,0,0,1,4,6.93v73.64a115.63,115.63,0,0,0,27.94-22.57A15.91,15.91,0,0,0,224,166.29V117.87l27.76-14.81a8,8,0,0,0,0-14.12Z',
  final: 'M224,128a96,96,0,0,1-94.71,96H128A95.38,95.38,0,0,1,62.1,197.8a8,8,0,0,1,11-11.63A80,80,0,1,0,71.43,71.39a3.07,3.07,0,0,1-.26.25L44.59,96H72a8,8,0,0,1,0,16H24a8,8,0,0,1-8-8V56a8,8,0,0,1,16,0V85.8L60.25,60A96,96,0,0,1,224,128Z',
  check: 'M173.66,98.34a8,8,0,0,1,0,11.32l-56,56a8,8,0,0,1-11.32,0l-24-24a8,8,0,0,1,11.32-11.32L112,148.69l50.34-50.35A8,8,0,0,1,173.66,98.34ZM232,128A104,104,0,1,1,128,24,104.11,104.11,0,0,1,232,128Zm-16,0a88,88,0,1,0-88,88A88.1,88.1,0,0,0,216,128Z',
  caret: 'M213.66,101.66l-80,80a8,8,0,0,1-11.32,0l-80-80A8,8,0,0,1,53.66,90.34L128,164.69l74.34-74.35a8,8,0,0,1,11.32,11.32Z',
  info: 'M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24Zm0,192a88,88,0,1,1,88-88A88.1,88.1,0,0,1,128,216Zm16-40a8,8,0,0,1-8,8,16,16,0,0,1-16-16V128a8,8,0,0,1,0-16,16,16,0,0,1,16,16v40A8,8,0,0,1,144,176ZM112,84a12,12,0,1,1,12,12A12,12,0,0,1,112,84Z',
  help: 'M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24Zm39.1,131.79a47.84,47.84,0,0,0,0-55.58l28.5-28.49a87.83,87.83,0,0,1,0,112.56ZM96,128a32,32,0,1,1,32,32A32,32,0,0,1,96,128Zm88.28-67.6L155.79,88.9a47.84,47.84,0,0,0-55.58,0L71.72,60.4a87.83,87.83,0,0,1,112.56,0ZM60.4,71.72l28.5,28.49a47.84,47.84,0,0,0,0,55.58L60.4,184.28a87.83,87.83,0,0,1,0-112.56ZM71.72,195.6l28.49-28.5a47.84,47.84,0,0,0,55.58,0l28.49,28.5a87.83,87.83,0,0,1-112.56,0Z',
  warn: 'M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24Zm-8,56a8,8,0,0,1,16,0v56a8,8,0,0,1-16,0Zm8,104a12,12,0,1,1,12-12A12,12,0,0,1,128,184Z',
  ok: 'M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24Zm45.66,85.66-56,56a8,8,0,0,1-11.32,0l-24-24a8,8,0,0,1,11.32-11.32L112,148.69l50.34-50.35a8,8,0,0,1,11.32,11.32Z',
  ask: 'M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24Zm0,168a12,12,0,1,1,12-12A12,12,0,0,1,128,192Zm8-48.72V144a8,8,0,0,1-16,0v-8a8,8,0,0,1,8-8c13.23,0,24-9,24-20s-10.77-20-24-20-24,9-24,20v4a8,8,0,0,1-16,0v-4c0-19.85,17.94-36,40-36s40,16.15,40,36C168,125.38,154.24,139.93,136,143.28Z',
  hourglass: 'M200,75.64V40a16,16,0,0,0-16-16H72A16,16,0,0,0,56,40V76a16.07,16.07,0,0,0,6.4,12.8L114.67,128,62.4,167.2A16.07,16.07,0,0,0,56,180v36a16,16,0,0,0,16,16H184a16,16,0,0,0,16-16V180.36a16.09,16.09,0,0,0-6.35-12.77L141.27,128l52.38-39.6A16.05,16.05,0,0,0,200,75.64ZM72,40H184V75.64L178.23,80H77.33L72,76Zm56,78L98.67,96h58.4Zm56,98H72V180l48-36v24a8,8,0,0,0,16,0V144.08l48,36.28Z',
  tick: 'M229.66,77.66l-128,128a8,8,0,0,1-11.32,0l-56-56a8,8,0,0,1,11.32-11.32L96,188.69,218.34,66.34a8,8,0,0,1,11.32,11.32Z',
  bookmark: 'M184,32H72A16,16,0,0,0,56,48V224a8,8,0,0,0,12.24,6.78L128,193.43l59.77,37.35A8,8,0,0,0,200,224V48A16,16,0,0,0,184,32Zm0,177.57-51.77-32.35a8,8,0,0,0-8.48,0L72,209.57V48H184Z',
  flag: 'M42.76,50A8,8,0,0,0,40,56V224a8,8,0,0,0,16,0V179.77c26.79-21.16,49.87-9.75,76.45,3.41,16.4,8.11,34.06,16.85,53,16.85,13.93,0,28.54-4.75,43.82-18a8,8,0,0,0,2.76-6V56A8,8,0,0,0,218.76,50c-28,24.23-51.72,12.49-79.21-1.12C111.07,34.76,78.78,18.79,42.76,50ZM216,172.25c-26.79,21.16-49.87,9.74-76.45-3.41-25-12.35-52.81-26.13-83.55-8.4V59.79c26.79-21.16,49.87-9.75,76.45,3.4,25,12.35,52.82,26.13,83.55,8.4Z',
  lock: 'M208,80H176V56a48,48,0,0,0-96,0V80H48A16,16,0,0,0,32,96V208a16,16,0,0,0,16,16H208a16,16,0,0,0,16-16V96A16,16,0,0,0,208,80ZM96,56a32,32,0,0,1,64,0V80H96ZM208,208H48V96H208V208Z',
  play: 'M240,128a15.74,15.74,0,0,1-7.6,13.51L88.32,229.65a16,16,0,0,1-16.2.3A15.86,15.86,0,0,1,64,216.13V39.87a15.86,15.86,0,0,1,8.12-13.82,16,16,0,0,1,16.2.3L232.4,114.49A15.74,15.74,0,0,1,240,128Z',
};
const ic = (name, cls = '') => '<span class="ic' + (cls ? ' ' + cls : '') + '" aria-hidden="true"><svg viewBox="0 0 256 256" fill="currentColor"><path d="' + PATHS[name] + '"/></svg></span>';
// The Collection of a card, with its icon: a drawing of Phosphor that mcp read itself, never text of a User (DEC-UX-164).
const icon = (svg) => (typeof svg === 'string' && svg.startsWith('<svg') ? '<span class="ci" aria-hidden="true">' + svg + '</span>' : '');
const of = (collection) => (collection ? ' · ' + icon(collection.icon) + esc(collection.name) : '');
// The button at the top right of every MCP App: it folds the frame to its head, and unfolds it again (DEC-UX-181).
const FOLD = '<button class="fold" data-fold aria-label="Fold" title="Fold" aria-expanded="true"><svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M213.66,165.66a8,8,0,0,1-11.32,0L128,91.31,53.66,165.66a8,8,0,0,1-11.32-11.32l80-80a8,8,0,0,1,11.32,0l80,80A8,8,0,0,1,213.66,165.66Z"/></svg></button>';
const head = (kind, title, sub, right = '', collection = null) =>
  '<div class="head"><div><span class="meta">' + esc(kind) + of(collection) + '</span><div class="title">' + esc(title) + '</div>' + (sub ? '<span class="meta">' + esc(sub) + '</span>' : '') + '</div>' + right + FOLD + '</div>';
const setFold = () => {
  root.classList.toggle('folded', folded);
  const button = root.querySelector('[data-fold]');
  if (button) { button.setAttribute('aria-expanded', String(!folded)); button.setAttribute('aria-label', folded ? 'Unfold' : 'Fold'); button.title = folded ? 'Unfold' : 'Fold'; }
};
// A little Markdown, as the Owner writes it: paragraphs, lists, bold, italic and code; everything escaped first.
const inline = (text) => esc(text).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\*([^*]+)\*/g, '<em>$1</em>').replace(/\`([^\`]+)\`/g, '<code>$1</code>');
function markdown(text) {
  const out = [];
  let list = null;
  for (const raw of String(text ?? '').split('\n')) {
    const line = raw.trim();
    const bullet = /^[-*] +(.*)$/.exec(line);
    if (bullet) { list = list ?? []; list.push('<li>' + inline(bullet[1]) + '</li>'); continue; }
    if (list) { out.push('<ul>' + list.join('') + '</ul>'); list = null; }
    if (line) out.push('<p>' + inline(line.replace(/^#+ +/, '')) + '</p>');
  }
  if (list) out.push('<ul>' + list.join('') + '</ul>');
  return '<div class="md">' + out.join('') + '</div>';
}
// An item of a list, such as a Note or a Message: one of several lines, such as one written before as a list of its
// own, is drawn as Markdown under its bullet, nested, rather than run together on one line (DEC-RC-36).
const itemHtml = (text) => (String(text ?? '').includes('\n') ? markdown(text) : inline(text));
/** The lines of a part of the Summary: labels as chips, Markdown rendered, items and their replies as lists. */
function partLines(lines) {
  const out = [];
  let items = null;
  const close = () => { if (items) { out.push('<ul>' + items.map((item) => '<li>' + item.text + (item.replies.length ? '<ul>' + item.replies.map((reply) => '<li>' + reply + '</li>').join('') + '</ul>' : '') + '</li>').join('') + '</ul>'); items = null; } };
  for (const line of lines ?? []) {
    if (line.kind === 'item') { items = items ?? []; items.push({ text: itemHtml(line.text), replies: [] }); continue; }
    if (line.kind === 'reply' && items?.length) { items[items.length - 1].replies.push(inline(line.text)); continue; }
    close();
    if (line.kind === 'label') { if (line.shown) out.push('<span class="origin">' + esc(line.shown) + '</span>'); }
    else if (line.kind === 'markdown') out.push(markdown(line.text));
    else if (line.text) out.push('<p>' + inline(line.text) + '</p>');
  }
  close();
  return out.join('');
}

/** The rows of a run: 100 a page, read from the same run (FR-SR-51). */
function grid(page, ref, described = new Map()) {
  if (!page || !page.columns) return '';
  const numeric = (type) => ['INT64', 'FLOAT64', 'NUMERIC', 'BIGNUMERIC'].includes(type);
  const cols = page.columns;
  const pages = Math.max(1, Math.ceil((page.totalRows ?? 0) / (page.size || 100)));
  const first = (page.number - 1) * (page.size || 100) + 1;
  return '<div class="scroll"><table><thead><tr>' + cols.map((c) => '<th class="' + (numeric(c.type) ? 'num' : '') + '">' + (described.get(c.name) ? '<span class="described" title="' + esc(described.get(c.name)) + '">' + esc(c.name) + '</span>' : esc(c.name)) + '<small>' + esc(c.type) + '</small></th>').join('') + '</tr></thead><tbody>' +
    (page.rows ?? []).map((row) => '<tr>' + row.map((value, i) => '<td class="' + (numeric(cols[i]?.type) ? 'num' : '') + '">' + (value === null ? '<span class="meta">null</span>' : esc(value)) + '</td>').join('') + '</tr>').join('') +
    '</tbody></table></div><div class="row meta"><span>' + esc(page.totalRows) + ' rows</span>' + (ref ? '<span>· Query ID <span class="mono">' + esc(ref) + '</span></span>' : '') +
    (pages > 1 && ref ? '<span class="pager">' + esc(first) + ' – ' + esc(Math.min(first + (page.size || 100) - 1, page.totalRows)) + ' <button class="quiet" data-page="' + (page.number - 1) + '"' + (page.number <= 1 ? ' disabled' : '') + '>‹</button><button class="quiet" data-page="' + (page.number + 1) + '"' + (page.number >= pages ? ' disabled' : '') + '>›</button></span>' : '') + '</div>';
}

// The crossed eye of Phosphor, and the line under the grid of a result in a card only (DEC-UX-193).
const EYE_SLASH = '<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M53.92,34.62A8,8,0,1,0,42.08,45.38L61.32,66.55C25,88.84,9.38,123.2,8.69,124.76a8,8,0,0,0,0,6.5c.35.79,8.82,19.57,27.65,38.4C61.43,194.74,93.12,208,128,208a127.11,127.11,0,0,0,52.07-10.83l22,24.21a8,8,0,1,0,11.84-10.76Zm47.33,75.84,41.67,45.85a32,32,0,0,1-41.67-45.85ZM128,192c-30.78,0-57.67-11.19-79.93-33.25A133.16,133.16,0,0,1,25,128c4.69-8.79,19.66-33.39,47.35-49.38l18,19.75a48,48,0,0,0,63.66,70l14.73,16.2A112,112,0,0,1,128,192Zm6-95.43a8,8,0,0,1,3-15.72,48.16,48.16,0,0,1,38.77,42.64,8,8,0,0,1-7.22,8.71,6.39,6.39,0,0,1-.75,0,8,8,0,0,1-8-7.26A32.09,32.09,0,0,0,134,96.57Zm113.28,34.69c-.42.94-10.55,23.37-33.36,43.8a8,8,0,1,1-10.67-11.92A132.77,132.77,0,0,0,231.05,128a133.15,133.15,0,0,0-23.12-30.77C185.67,75.19,158.78,64,128,64a118.37,118.37,0,0,0-19.36,1.57A8,8,0,1,1,106,49.79,134,134,0,0,1,128,48c34.88,0,66.57,13.26,91.66,38.35,18.83,18.83,27.3,37.62,27.65,38.41A8,8,0,0,1,247.31,131.26Z"/></svg>';
const PRIVATE = '<p class="result-private">' + EYE_SLASH + 'Claude does not read these rows.</p>';

/** The rows of a result that ran: in a card only read by the MCP App itself, until then a word that they come (FR-CL-28). */
function rowsOf(v) {
  // The description of each field of a Lens on the head of its column (DEC-UX-230).
  if (v.page) return grid(v.page, v.run?.ref, new Map((v.fields ?? []).filter((f) => f.description).map((f) => [f.name, f.description])));
  if (v.rowsError) return '<div class="error">' + esc(v.rowsError) + '</div>';
  return '<p class="meta">Reading the rows…</p>';
}
const privately = (v) => (v.results === 'card' ? PRIVATE : '');

const problems = (preflight, problem) =>
  '<div class="error">' + esc(problem || (preflight?.problems ?? []).map((p) => p.message || p.kind + (p.name ? ' ' + p.name : '') + (p.column ? ' (' + p.column + ')' : '')).join('; ') || 'It cannot run as it is.') + '</div>';

// The ranges of the User, as the Pre-flight gives them (runs.ranges); the start values when it does not.
const sizeOf = (value, fallback) => {
  if (typeof value !== 'number' || !isFinite(value)) return fallback;
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let size = value;
  let unit = 0;
  while (size >= 1000 && unit < units.length - 1) { size /= 1000; unit += 1; }
  return (size >= 10 || unit === 0 || Number.isInteger(size) ? Math.round(size) : size.toFixed(1)) + ' ' + units[unit];
};
const freeOf = (preflight) => sizeOf(preflight?.thresholds?.approve, '100 MB');
const largeOf = (preflight) => sizeOf(preflight?.thresholds?.request, '1 GB');

function approvePanel(reads, request, preflight) {
  if (request?.state === 'accepted') return '<div class="tile"><div class="row"><span>Accepted by the Data Team: it runs for you above ' + esc(largeOf(preflight)) + '.</span><button class="primary" data-act="approve" style="margin-left:auto">Run · ' + esc(reads) + '</button></div></div>';
  return '<div class="tile"><div class="row"><span style="flex:1"><b>' + esc(reads) + ' at most, above ' + esc(freeOf(preflight)) + ':</b> you approve this yourself; Claude cannot do it for you.</span><button class="primary high" data-act="approve">Approve and run · ' + esc(reads) + '</button></div></div>';
}

function requestPanel(reads, request, preflight) {
  if (request?.state === 'waiting') return '<div class="tile">Waiting for the Data Team since ' + esc(day(request.sentAt || request.createdAt)) + '. Their answer comes in your Message Centre.</div>';
  return '<div class="tile"><b>Very large: one run reads ' + esc(reads) + ', more than ' + esc(largeOf(preflight)) + '.</b><p class="meta" style="margin:4px 0 10px">Someone of the Data Team accepts it first; you send the Request yourself, Claude does not. Their answer comes in your Message Centre.</p>' +
    '<label class="meta">A word for the Data Team (optional)<textarea id="word" rows="2" data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other"></textarea></label><button class="primary" data-act="request" style="margin-top:8px">Send to the Data Team</button></div>';
}

function renderResource(r, parts) {
  const card = r.card ?? {};
  const details = r.details ?? {};
  const kind = r.collection ? 'Resource' : 'Resource · without a Collection';
  const state = '<div class="row">' + level(r.levelName) + '<span class="status">' + (r.published ? 'Published' : 'Not published') + '</span>' +
    (r.collection ? '<span class="status">Owner: ' + esc(r.collection.owner) + '</span>' : '') + (r.deprecated ? '<span class="status warn">Deprecated</span>' : '') + (r.withdrawn ? '<span class="status warn">Withdrawn</span>' : '') + '</div>';
  const dep = r.deprecation ? '<div class="alert"><span><b>Deprecated</b> by ' + esc(r.deprecation.by) + ' on ' + esc(day(r.deprecation.at)) + ': ' + esc(r.deprecation.reason) + (r.deprecation.insteadOf ? ' Use ' + esc(r.deprecation.insteadOf.displayName) + ' instead.' : '') + '</span></div>' : '';
  const changes = (r.changes ?? []).length ? '<div class="alert"><span><b>Changed since it was confirmed:</b> ' + r.changes.map((c) => esc(c.field) + ' ' + esc(c.change)).join(', ') + '. Its Level stays.</span></div>' : '';
  const weights = [...new Map((parts ?? []).map((part) => [part.rank, part.weightName])).entries()].sort((a, b) => a[0] - b[0]);
  const summary = (parts ?? []).length
    ? '<div class="legend">' + weights.map(([rank, name]) => '<span class="weight w' + rank + '">' + esc(name) + '</span>').join('') + '</div>' +
      '<ol class="sum">' + parts.map((part) => '<li class="sum-part"><div class="sum-side"><span class="sum-n">' + (part.number ?? '!') + '</span><span class="weight w' + part.rank + '">' + esc(part.weightName) + '</span></div>' +
        '<div class="sum-main"><div class="sum-title"><h3>' + esc(part.title) + '</h3>' + (part.part === 'fields' ? '<button class="link" data-tab="columns">Columns</button>' : '') + '</div>' + partLines(part.lines) + '</div></li>').join('') + '</ol>'
    : '<p class="meta">Data Hub has nothing to summarise about it yet.</p>';
  const role = (name) => [(card.keyFields ?? []).includes(name) ? '<span class="pill">Key Field</span>' : '', details.partition?.field === name ? '<span class="pill">Partition</span>' : '', (details.clusterBy ?? []).includes(name) ? '<span class="pill">Cluster ' + ((details.clusterBy ?? []).indexOf(name) + 1) + '</span>' : ''].join('');
  const columns = '<table class="stack"><thead><tr><th>Column</th><th>Type</th><th>Business Description</th><th>Description, from dbt</th><th></th></tr></thead><tbody>' +
    (r.fields ?? []).map((f) => '<tr><td class="mono name">' + esc(f.name) + '</td><td class="meta type">' + esc(f.dataType) + '</td><td data-label="Business Description, from the Owner">' + (esc(f.businessDescription) || '–') + '</td><td data-label="Description, from dbt">' + (esc(f.description) || '–') + '</td><td>' + role(f.name) + '</td></tr>').join('') + '</tbody></table>';
  root.innerHTML = head(kind, r.displayName, r.key, '', r.collection) + state + dep + changes +
    '<div class="tabs"><button class="tab' + (tab === 'columns' ? '' : ' on') + '" data-tab="summary">Summary</button><button class="tab' + (tab === 'columns' ? ' on' : '') + '" data-tab="columns">Columns</button></div>' +
    (tab === 'columns' ? columns : summary) + (tab === 'columns' ? foot('As you see it in Data Hub', r.page + '/columns', 'Open Columns in Data Hub') : foot('As you see it in Data Hub', r.page));
}

function renderPreview(v) {
  const unit = v.choices?.window?.unit;
  const windowSelect = v.choices?.window ? '<label>Newest <select data-param="window">' + [1, 4, 12].map((n) => '<option value="' + n + '"' + (n === v.window ? ' selected' : '') + '>' + n + ' ' + esc(unit || 'partition') + (n > 1 ? 's' : '') + '</option>').join('') + '</select></label>' : '';
  const choices = (v.choices?.choices ?? []).filter((c) => c.role !== 'partition').map((c) => {
    const chosen = v.values?.[c.field] ?? '';
    const input = Array.isArray(c.values)
      ? '<select data-choice="' + esc(c.field) + '"><option value="">All</option>' + c.values.map((value) => '<option' + (value === chosen ? ' selected' : '') + '>' + esc(value) + '</option>').join('') + '</select>'
      : '<input data-choice="' + esc(c.field) + '" value="' + esc(chosen) + '" size="10" data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other">';
    return '<label>' + esc(c.field) + ' ' + input + '</label>';
  }).join('');
  const pf = v.preflight ? '<span class="preflight">' + (v.outcome === 'ran' ? 'Scanned ' : 'Reads ') + esc(v.reads ?? '?') + (v.preflight.partitions !== null && v.preflight.partitions !== undefined ? ' · ' + esc(v.preflight.partitions) + ' partitions' : '') + '</span>' : '';
  const body = v.outcome === 'ran' ? rowsOf(v) + privately(v) : v.outcome === 'approve' ? approvePanel(v.reads, v.request, v.preflight) : v.outcome === 'request' ? requestPanel(v.reads, v.request, v.preflight) : problems(v.preflight, v.problem);
  root.innerHTML = head('Preview', v.resource.displayName, null, level(v.resource.levelName), v.collection) + '<div class="params">' + windowSelect + choices + pf + '</div>' + body + foot('Kept in your Query Log, as a preview', v.resource.page + '/preview', 'Open the Preview in Data Hub');
}

function renderPublish(v) {
  const r = v.resource;
  const owner = r.collection ? r.collection.owner : 'its Owner Unit';
  if (r.published) {
    root.innerHTML = head('Publish · Resource', r.displayName, null, level(r.levelName), r.collection) +
      '<div class="checks"><div>✓ <b>Published and confirmed</b> on ' + esc(day(r.publication?.publishedAt)) + ' by ' + esc(r.publication?.publishedBy) + ', for ' + esc(owner) + '. It does not expire; a field that changes later gives a warning, and the Level stays.</div><div>✓ Everyone who sees ' + esc(r.collection?.name ?? 'its Collection') + ' sees it now.</div></div>' +
      foot('Kept in the Log of the Resource', r.page + '/maturity', 'Open Maturity in Data Hub');
    return;
  }
  const who = r.collection?.visibility === 'public' ? 'the whole company, as the Collection is public' : 'everyone who sees the Collection';
  const may = r.mayPublish;
  const c = v.checks || { done: [], open: [], advised: [], eda: [] };
  const described = r.level >= 2;
  // What Data Hub checked: the one list of what makes it ready to publish, as in Data Hub (DEC-MR-15, DEC-MR-16)
  const checks = '<div class="checks"><div>' + (may ? '✓ Owned by ' + esc(owner) + ': you may publish it.' : '⚠ Only a member of ' + esc(owner) + ' publishes it.') + '</div>' +
    '<div>' + (described ? '✓ <b>Described in dbt:</b> the table and at least one field have a description.' : '⚠ <b>Not described in dbt yet:</b> it is published from 2 · Described.') + '</div>' +
    (described && c.open.length === 0 ? '<div>✓ <b>Required to publish, all done:</b> ' + esc(c.done.join('; ')) + '.</div>' : '') +
    (described && c.open.length > 0 && c.done.length > 0 ? '<div>✓ <b>Done:</b> ' + esc(c.done.join('; ')) + '.</div>' : '') +
    (described ? c.open.map((step) => '<div>⚠ <b>' + esc(step.name) + ':</b> ' + esc(step.what) + '.</div>').join('') : '') +
    (described && c.advised.length > 0 ? '<div>○ <b>Advised:</b> ' + esc(c.advised.map((step) => step.what).join('; ')) + '. They hold nothing up.</div>' : '') +
    (described && c.eda.length > 0 ? '<div>◆ <b>For the EDA, later:</b> ' + esc(c.eda.map((step) => step.what).join('; ')) + '.</div>' : '') +
    (described && c.open.length > 0 ? '<p class="meta">Claude takes you through the open steps, one at a time.</p>' : '') + '</div>';
  // What you confirm: the whole card, read back as a colleague will see it (DEC-MR-17)
  const card = r.card || {};
  const part = (label, text) => (text ? '<span class="label">' + esc(label) + '</span><p style="margin:2px 0 8px">' + esc(text) + '</p>' : '');
  // The pitfalls as one text, the Notes in force one line each with their Note Code, as the server reads them back (DEC-RC-45).
  const back = v.readBack || { pitfalls: '', notes: [] };
  const items = (label, list, none) => (list.length ? '<span class="label">' + esc(label) + '</span><ul style="margin:2px 0 8px">' + list.map((item) => '<li>' + itemHtml(item) + '</li>').join('') + '</ul>' : none ? part(label, none) : '');
  // Reliable since on a line of its own, with its Date Field and why not earlier, before the Notes (FR-RC-31)
  const reliable = (since, field) => {
    if (!since) return '';
    const on = field ? ', on ' + field : '';
    if (typeof since === 'string') return part('Reliable since · ' + since + on, 'Earlier rows are not to be read as reliable.');
    return since.from === 'firstRow' ? part('Reliable since', 'From its first row' + on + ': the whole table can be relied on.') : part('Reliable since · ' + since.day + on, since.why ? 'Why not earlier: ' + since.why : 'Earlier rows are not to be read as reliable.');
  };
  const read = '<div><div class="label">What you confirm · the card, read back</div><p class="meta">Publishing is also the first Confirmation: for ' + esc(owner) + ', you confirm what this Resource is and what it stands for, in every text on it; not the figures in it.</p><div class="tile">' +
    part('Business Description', card.businessDescription) + '<span class="label">Description</span><span class="origin">From dbt</span><p style="margin:2px 0 8px">' + esc(r.description) + '</p>' +
    part('Intended use', card.intendedUse) + (back.pitfalls ? '<span class="label">Pitfalls</span>' + markdown(back.pitfalls) : '') +
    reliable(card.reliableSince, r.dateField && r.dateField.field) + items('Notes in force', back.notes, 'None known.') +
    part('Key Fields', (card.keyFields || []).join(', ') || 'none') + '</div></div>';
  const declaration = 'For ' + owner + ', I have read this card and confirm that this Resource is correct: what it is and what it stands for, in every text on it.';
  root.innerHTML = head('Publish · Resource', r.displayName, null, level(r.levelName), r.collection) +
    '<div><div class="label">Who will see it</div><div class="checks"><div><b>Everyone who sees ' + esc(r.collection?.name ?? 'its Collection') + ':</b> ' + esc(who) + '. Now only ' + esc(owner) + ' and the Data Team see it.</div></div></div>' +
    '<div><div class="label">What Data Hub checked</div>' + checks + '</div>' +
    (v.ready ? read : '') +
    '<div class="declare"><label><input type="checkbox" id="declare"' + (may && v.ready ? '' : ' disabled') + '><span>' + esc(declaration) + '</span></label><button class="primary" data-act="publish" data-declaration="' + esc(declaration) + '" disabled>Publish and confirm</button></div>' +
    foot('Only you can publish it; Claude cannot.', r.page + '/maturity', 'Open Maturity in Data Hub');
  const box = document.getElementById('declare');
  const button = root.querySelector('[data-act="publish"]');
  box.addEventListener('change', () => { button.disabled = !box.checked; });
}

function renderQuery(v) {
  const q = v.query;
  const reads = '<div class="row"><span class="meta" style="display:inline">Reads only</span>' + (v.resources ?? []).map((r) => '<span class="status">' + (r.levelName ? bars(levelOf(r.levelName)) : '') + esc(r.displayName) + (r.levelName ? ' · ' + esc(r.levelName) : '') + (r.deprecated ? ' · deprecated' : '') + '</span>').join('') + '</div>';
  const body = v.outcome === 'ran' ? rowsOf(v) + (v.reads ? '<span class="meta">Scanned ' + esc(v.reads) + '</span>' : '') + privately(v)
    : v.outcome === 'approve' ? approvePanel(v.reads, v.request, v.preflight)
    : v.outcome === 'request' ? requestPanel(v.reads, v.request, v.preflight)
    : v.outcome === 'notRun' ? '<p class="meta">Not run yet.</p>'
    : v.outcome === 'expired' ? '<p class="meta">BigQuery no longer keeps the result of its last run.</p>'
    : problems(v.preflight, v.problem);
  root.innerHTML = head('Query · yours', q.name, q.question, '', v.collection) + reads + body +
    '<details><summary>The SQL</summary><pre>' + esc(v.sql) + '</pre></details>' + foot('In your panel of Query', q.page, 'Open the query in Data Hub');
}

// A Lens in Claude: its page as it runs, its Parameters as controls the User changes and runs again (DEC-UX-278, DEC-CL-21).
const isDayText = (value) => /^\d{4}-\d{2}-\d{2}$/.test(String(value ?? ''));
const sameSql = (a, b) => String(a).replace(/\s+/g, '').toUpperCase() === String(b).replace(/\s+/g, '').toUpperCase();
const utcDay = (value, year = true) => (value ? new Date(value + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}), timeZone: 'UTC' }) : '');
const NO_FILL = ' data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other"';
// A date: the day itself, or a function with the day it gives today, or another date of the calendar (DEC-LE-14).
function dateControl(v, p, end, off) {
  const now = String(p[end] ?? '');
  const fns = v.dateFunctions ?? [];
  const known = fns.find((fn) => sameSql(fn.sql, now));
  const own = isDayText(now) ? '<option value="' + esc(now) + '" selected>' + esc(utcDay(now)) + '</option>' : !known && now ? '<option value="' + esc(now) + '" selected>ƒ ' + esc(now) + '</option>' : '';
  return '<select data-lens="' + esc(p.name) + '" data-end="' + end + '"' + off + '>' + own + '<optgroup label="A function, worked out at every run">' +
    fns.map((fn) => '<option value="' + esc(fn.sql) + '"' + (known === fn ? ' selected' : '') + '>ƒ ' + esc(fn.label) + (fn.day ? ' · ' + esc(utcDay(fn.day, false)) : '') + '</option>').join('') +
    '</optgroup><option value="">Another date…</option></select><input type="date" data-day-for="' + esc(p.name) + '/' + end + '" hidden' + off + NO_FILL + '>';
}
function lensControl(v, p, off) {
  const name = esc(p.name);
  if (p.kind === 'date') return dateControl(v, p, 'value', off);
  if (p.kind === 'period') return dateControl(v, p, 'value', off) + '<span>to</span>' + dateControl(v, p, 'to', off);
  if (p.kind === 'choice') return '<select data-lens="' + name + '" data-end="value"' + off + '>' + (p.list ?? []).map((item) => '<option value="' + esc(item) + '"' + (item === p.value ? ' selected' : '') + '>' + esc(item) + '</option>').join('') + '</select>';
  if (p.kind === 'several') return '<span class="several">' + (p.list ?? []).map((item) => '<label><input type="checkbox" data-lens="' + name + '" data-several value="' + esc(item) + '"' + (Array.isArray(p.value) && p.value.includes(item) ? ' checked' : '') + off + '>' + esc(item) + '</label>').join('') + '</span>';
  if (p.kind === 'yesno') return '<select data-lens="' + name + '" data-end="value"' + off + '><option value="true"' + (p.value === true ? ' selected' : '') + '>Yes</option><option value="false"' + (p.value === false ? ' selected' : '') + '>No</option></select>';
  return '<input data-lens="' + name + '" data-end="value" value="' + esc(p.value) + '" size="12"' + (p.kind === 'number' || p.kind === 'decimal' ? ' inputmode="decimal"' : '') + off + NO_FILL + '>';
}
// What each field of a Lens holds, folded under its grid: on a phone too, where nothing shows on a hover (DEC-UX-180).
const fieldsOf = (v) => {
  const described = (v.fields ?? []).filter((f) => f.description);
  return described.length ? '<details class="fields"><summary class="meta">What the fields hold</summary><dl>' + described.map((f) => '<dt>' + esc(f.name) + '</dt><dd>' + esc(f.description) + '</dd>').join('') + '</dl></details>' : '';
};

function renderLens(v) {
  const l = v.lens;
  const halted = v.outcome === 'halted';
  const off = halted ? ' disabled' : '';
  const reads = '<div class="row"><span class="meta" style="display:inline">Reads</span>' + (v.resources ?? []).map((r) => '<span class="status">' + (r.levelName ? bars(levelOf(r.levelName)) : '') + esc(r.displayName) + (r.levelName ? ' · ' + esc(r.levelName) : '') + '</span>').join('') + '</div>';
  const alert = halted ? '<div class="alert"><span><b>It does not run now.</b> ' + esc(v.reason) + '</span></div>' : '';
  const params = (v.parameters ?? []).map((p) => '<span class="lp"><span>' + esc(p.label) + '</span>' + lensControl(v, p, off) + (p.changed && !halted ? '<button class="quiet" data-default="' + esc(p.name) + '" title="Back to its default">Default</button>' : '') + '</span>').join('');
  const pf = v.reads ? '<span class="preflight">' + (v.outcome === 'ran' ? 'Scanned ' : 'Reads about ') + esc(v.reads) + (v.preflight?.partitions !== null && v.preflight?.partitions !== undefined ? ' · ' + esc(v.preflight.partitions) + ' partitions' : '') + '</span>' : '';
  const bar = params || !halted ? '<div class="params">' + params + pf + (halted ? '' : '<button class="primary" data-act="run-lens"' + (v.dirty ? '' : ' disabled') + ' title="Change a value to run it again">Run</button>') + '</div>' : '';
  const body = v.outcome === 'ran' ? rowsOf(v) + privately(v) + fieldsOf(v)
    : v.outcome === 'approve' ? approvePanel(v.reads, null, v.preflight)
    : v.outcome === 'large' ? '<div class="tile"><b>With these values one run reads about ' + esc(v.reads) + ', more than ' + esc(largeOf(v.preflight)) + '.</b><p class="meta" style="margin:4px 0 0">Choose values that read less, such as a shorter period. A Lens does not go to the Data Team for one run.</p></div>'
    : halted ? ''
    : problems(v.preflight, v.problem);
  root.innerHTML = head('Lens', l.name, l.question, '', v.collection) + reads + alert + bar + body + foot('In your Query Log, as a run of this Lens', l.page, 'Open the Lens in Data Hub');
}

// What a step of the Owner Journey holds now: a text, lines, chips, or what is not there.
const heldPart = (h) => '<div class="held"><div class="label">' + esc(h.label) + (h.origin ? '<span class="origin">' + esc(h.origin) + '</span>' : '') + '</div>' +
  (h.text ? markdown(h.text)
    : h.items && h.items.length ? '<ul>' + h.items.map((item) => '<li>' + itemHtml(item) + '</li>').join('') + '</ul>'
    : h.chips && h.chips.length ? '<div>' + h.chips.map((chip) => '<span class="chip">' + esc(chip) + '</span>').join('') + '</div>'
    : '<p class="none">' + esc(h.none || '') + '</p>') + '</div>';
// A Learning Card of a step, folded to one line: its icon, number and title; unfolded, its core idea, what it brings,
// "Read the card" and its link in Data Hub (DEC-UX-273). A card not written yet goes by its number and title only.
const helpCard = (c) => '<details class="help-card"><summary>' + ic('card') + '<span class="num">' + esc(c.number) + '</span><span class="tt">' + esc(c.title || '') + (c.written === false ? ' <span class="pill">Not written yet</span>' : '') + '</span>' + ic('caret', 'chev') + '</summary>' +
  '<div class="body">' + (c.coreIdea ? '<p>' + inline(c.coreIdea) + '</p>' : '') + (c.gain ? '<p class="gain">' + esc(c.gain) + '</p>' : '') +
  (c.written === false ? '' : '<div class="acts"><button class="quiet" data-card="' + esc(c.number) + '" data-title="' + esc(c.title || '') + '">Read the card</button>' + link(c.page, 'Open the card in Data Hub') + '</div>') + '</div></details>';
// Whether the overview is open: unfolded at the start, folded on every other step, unless the User opened or folded
// it on this step.
let overviewAt = { step: null, open: false };
// The step whose definitions the User unfolded with the ⓘ after its title, kept while the window draws again.
let termsAt = null;

function renderJourney(v) {
  const w = v.window || {};
  const r = v.resource;
  const total = w.total || 13;
  const at = v.next.number;
  const start = v.next.step === 'start';
  const o = w.overview || { steps: [], done: 0, open: 0 };
  // The overview at hand (DEC-UX-272): folded on every step, unfolded at the start.
  const bar = '<div class="oj-progress" role="img" aria-label="' + esc(at > 0 ? 'Step ' + at + ' of ' + total : 'Before step 1') + '">' +
    o.steps.map((step) => '<i class="' + (step.state === 'now' ? 'now' : step.state === 'done' ? 'done' : '') + '" title="' + esc(step.number + ' · ' + step.name) + '"></i>').join('') + '</div>';
  const where = '<span class="where">' + (start ? '<b>The road ahead</b> · ' + total + ' steps' : 'Step ' + at + ' of ' + total + ' · <b>' + esc(v.next.name) + '</b>') + '</span>';
  const tally = '<span class="tally">' + o.done + ' done · <span class="open">' + o.open + ' required still open</span>' + ic('caret', 'chev') + '</span>';
  const list = '<ol class="oj-list">' + o.steps.map((step) => '<li class="' + (step.state === 'now' ? 'now' : '') + '"><span class="n">' + step.number + '</span><span>' + esc(step.name) + (step.mark ? '<span class="mk">' + esc(step.mark) + '</span>' : '') + '</span><span class="st ' + esc(step.state) + '">' + esc(step.says) + '</span></li>').join('') + '</ol>';
  const open = overviewAt.step === v.next.step ? overviewAt.open : start;
  const overview = '<details class="oj-where" data-overview' + (open ? ' open' : '') + '><summary>' + bar + '<span class="line">' + where + tally + '</span></summary>' + list + '</details>';
  // The start says what the User is about to do and why, and what they get on the way (DEC-UX-271).
  const s = w.start;
  const what = s ? '<div class="tile"><div class="label">What we are going to do</div><p style="margin:0 0 6px">' + esc(s.what) + '</p><p class="meta">' + esc(s.why) + '</p></div>' : '';
  const gets = s ? '<div class="tile gets"><div class="label">What you get on the way</div>' + s.gets.map((g) => '<div class="get">' + (g.kind === 'hub' ? MARK : ic(g.kind === 'cards' ? 'card' : 'final')) + '<p><b>' + esc(g.title) + '</b> ' + esc(g.text) + '</p></div>').join('') + '</div>' : '';
  const mark = v.next.mark ? '<span class="pill">' + esc(v.next.mark.charAt(0).toUpperCase() + v.next.mark.slice(1)) + '</span>' : '';
  // A term of the dictionary the step writes: the ⓘ after its title unfolds its definition (DEC-UX-279).
  const terms = w.terms || [];
  const shownTerms = termsAt === v.next.step;
  const term = terms.length ? '<button class="term" type="button" data-term aria-expanded="' + shownTerms + '" aria-controls="term-def" aria-label="What it means" title="What it means">ⓘ</button>' : '';
  const defs = terms.length ? '<div class="term-def" id="term-def"' + (shownTerms ? '' : ' hidden') + '>' + terms.map((one) => '<p><b>' + esc(one.name) + '</b> · ' + esc(one.definition) + '</p>').join('') + '</div>' : '';
  const now = start ? '' : '<div class="row"><span class="title">' + esc(v.next.name) + '</span>' + term + mark + '</div>' + defs;
  const cards = (v.next.cards || []).length ? '<div class="help"><span class="label">' + ic('help') + 'How can we help with this step?</span>' + v.next.cards.map(helpCard).join('') + '</div>' : '';
  const collection = w.collection ? { ...w.collection, name: w.collection.name + ' · Owner: ' + w.collection.owner } : null;
  const note = v.next.writes ? 'Written with ' + v.next.writes + ', once you agree.' : start ? 'The journey is kept with the Resource: you, or a colleague of its Owner Unit, go on where it stopped.' : 'Nothing is written in this step.';
  const out = w.link || { url: r.page, label: 'Open the Resource in Data Hub' };
  root.innerHTML = head('Owner Journey', r.displayName, null, level(r.level), collection) + what + overview + gets + now +
    '<div class="tile">' + (w.held || []).map(heldPart).join('') + '</div>' + cards + foot(note, out.url, out.label);
  const details = root.querySelector('[data-overview]');
  details?.querySelector('summary')?.addEventListener('click', () => { overviewAt = { step: v.next.step, open: !details.open }; });
  root.querySelector('[data-term]')?.addEventListener('click', (event) => {
    const button = event.currentTarget;
    const shown = button.getAttribute('aria-expanded') !== 'true';
    button.setAttribute('aria-expanded', String(shown));
    root.querySelector('#term-def')?.toggleAttribute('hidden', !shown);
    termsAt = shown ? v.next.step : null;
  });
}

// The five steps of a card, in the language of the card (FR-LR-26); its chart is on its page in Data Hub.
const CARD_WORDS = {
  en: { steps: ['Why now', 'Core idea', 'See it', 'Check your understanding', 'You can now'], promise: 'In this card:', lookAt: 'Look at:', youSee: 'You see:', chart: 'The chart is on the page of the card in Data Hub.', next: 'Next', can: 'You can now', none: 'No questions on this card.', deeper: 'Deeper', beside: 'Next to it', foot: 'From the Learning Centre of Data Hub' },
  nl: { steps: ['Waarom nu', 'Kernidee', 'Zie het', 'Check je begrip', 'Je kan nu'], promise: 'In deze kaart:', lookAt: 'Kijk naar:', youSee: 'Je ziet:', chart: 'De grafiek staat op de pagina van de kaart in Data Hub.', next: 'Volgende', can: 'Je kan nu', none: 'Geen vragen op deze kaart.', deeper: 'Dieper', beside: 'Ernaast', foot: 'Uit het Learning Centre van Data Hub' },
};
let cardAt = { number: null, step: 0, picked: {} };

function renderCard(v) {
  const c = v.card;
  const words = CARD_WORDS[c.language] || CARD_WORDS.en;
  if (cardAt.number !== c.number) cardAt = { number: c.number, step: 0, picked: {} };
  const steps = [0, 1, 2, 3, 4].filter((i) => (i !== 2 || c.see) && (i !== 3 || c.questions.length > 0));
  const nav = '<div class="tabs" role="tablist">' + steps.map((i, n) => '<button class="tab' + (i === cardAt.step ? ' on' : '') + '" role="tab" aria-selected="' + (i === cardAt.step) + '" data-step="' + i + '">' + (n + 1) + ' ' + esc(words.steps[i]) + '</button>').join('') + '</div>';
  let body = '';
  if (cardAt.step === 0) {
    body = '<blockquote class="quote">' + inline(c.why.quote) + '<span class="meta">— ' + esc(c.why.by) + '</span></blockquote><p>' + inline(c.why.situation) + '</p><p class="meta">' + esc(words.promise) + ' ' + esc(c.why.promise) + '</p>';
  } else if (cardAt.step === 1) {
    body = '<p class="rule big">' + inline(c.core.rule) + '</p><div class="pair">' + [c.core.metaphor, c.core.example].filter(Boolean).map((part) => '<div class="tile"><div class="label">' + esc(part.title) + '</div>' + markdown(part.text) + '</div>').join('') + '</div>';
  } else if (cardAt.step === 2) {
    body = '<p><b>' + esc(words.lookAt) + '</b> ' + inline(c.see.lookAt) + '</p><p><b>' + esc(words.youSee) + '</b> ' + inline(c.see.youSee) + '</p><p class="meta">' + esc(words.chart) + '</p>';
  } else if (cardAt.step === 3) {
    body = c.questions.map((q, qi) => {
      const picked = cardAt.picked[qi];
      return '<div class="question"><b>' + inline(q.text) + '</b>' + q.options.map((o, oi) => '<button class="answer' + (picked === oi ? ' picked' : '') + (o.right ? ' right' : '') + (picked !== undefined ? ' shown' : '') + '" data-answer="' + qi + '/' + oi + '">' + inline(o.text) + '</button>').join('') +
        (picked !== undefined ? '<p class="meta">' + inline(q.why) + '</p>' : '') + '</div>';
    }).join('') || '<p class="meta">' + esc(words.none) + '</p>';
  } else {
    const label = (choice) => (choice.kind === 'deeper' ? words.deeper : words.beside);
    body = '<p>' + esc(words.can) + ' ' + inline(c.can.now) + '</p><ul class="choices">' + c.can.choices.map((choice) => choice.kind === 'apply'
      ? '<li>' + link(choice.page, choice.label) + ' ' + esc(choice.text) + '</li>'
      : '<li>' + esc(label(choice)) + ': ' + link(choice.page, choice.number + ' ' + choice.title) + '</li>').join('') + '</ul>';
  }
  const later = steps.filter((i) => i > cardAt.step)[0];
  root.innerHTML = head(c.number, c.title, c.minutes + ' min · ' + c.gain) + nav + '<div>' + body + '</div>' +
    (later !== undefined ? '<div class="row"><button class="quiet" data-step="' + later + '">' + esc(words.next) + '</button></div>' : '') + foot(words.foot, v.page);
}

// The fields suggested by Claude, decided by the User in one card (DEC-UX-281, FR-CL-38): a row per field with the box
// Key Field, its name, type and description from dbt, and its Business Description to edit, marked by where it comes
// from. The filter only shows or hides rows, so that what the User typed stays. For its Owner Unit and the Data Team a
// row also has the box Visible, ticked when colleagues see the field, or a lock with why it always stays visible; a Key
// Field is visible, so ticking one ticks Visible and unticking Visible unticks it (FR-RC-62, DEC-RC-47).
let fieldsShow = 'all';
const FIELD_MARKS = { suggested: 'Suggested', card: 'On the card', unsaved: 'Not saved', empty: '' };
const clock = (at) => (at ? new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '');
const many = (n, one, more) => n + ' ' + (n === 1 ? one : more);
const and = (parts) => (parts.length > 1 ? parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1] : parts.join(''));
function renderFields(v) {
  const r = v.resource;
  const rows = v.rows || [];
  const conflicts = v.conflicts || [];
  const counts = { all: rows.length, suggested: rows.filter((x) => x.mark === 'suggested').length, key: rows.filter((x) => x.key).length, hidden: rows.filter((x) => !x.visible).length };
  const seg = (k, label) => '<button data-show="' + k + '" class="' + (fieldsShow === k ? 'on' : '') + '" aria-pressed="' + (fieldsShow === k) + '">' + label + '<span class="n" data-count="' + k + '">' + counts[k] + '</span></button>';
  const seeing = v.mayHide ? '<span class="fvis"><span data-visible>' + (rows.length - counts.hidden) + ' of ' + rows.length + '</span> visible to colleagues</span>' : '';
  const segs = '<div class="fseg" role="group" aria-label="Which fields">' + seg('all', 'All fields') + (counts.suggested ? seg('suggested', 'Suggested') : '') + (v.mayKey ? seg('key', 'Key Fields') : '') + (v.mayHide ? seg('hidden', 'Hidden') : '') + seeing + '</div>';
  const basis = v.basedOn ? '<p class="basis">Suggested by Claude from ' + esc(String(v.basedOn).replace(/[.\s]+$/, '')) + '.</p>' : '';
  const s = v.saved;
  const seen = s ? [...((s.hidden || []).length ? [many(s.hidden.length, 'field', 'fields') + ' hidden from colleagues'] : []), ...((s.shown || []).length ? [many(s.shown.length, 'field', 'fields') + ' shown to them'] : [])] : [];
  const done = s ? '<div class="done">' + ic('check') + '<span><b>Saved to Data Hub</b> at ' + esc(clock(s.at)) + ': ' + esc(and([many(s.descriptions.length, 'description', 'descriptions'), many(s.keyFields.length, 'Key Field', 'Key Fields') + ' on the card', ...seen])) + ', with your name in its history.</span></div>' : '';
  const alert = conflicts.length ? '<div class="alert"><span><b>Saved, except ' + (conflicts.length === 1 ? 'one field' : conflicts.length + ' fields') + '.</b> ' + (conflicts.length === 1 ? 'A colleague described it' : 'Colleagues described them') + ' after this window opened. Choose which text ' + (conflicts.length === 1 ? 'it keeps' : 'each keeps') + '.</span></div>' : '';
  const row = (x) => {
    const conflict = conflicts.find((c) => c.name === x.name);
    const box = v.mayKey ? '<label class="fkey" title="Key Field: a field that matters most"><input type="checkbox" data-key="' + esc(x.name) + '"' + (x.key ? ' checked' : '') + '>Key Field</label>' : '';
    // A Key Field the User may not untick stays visible as a lock does (DEC-RC-47).
    const lock = x.lock || (!v.mayKey && x.key ? { label: 'Key Field', title: 'Always visible: a Key Field' } : null);
    const vis = !v.mayHide ? ''
      : lock ? '<span class="fkey flock" tabindex="0" title="' + esc(lock.title) + '">' + ic('lock') + esc(lock.label) + '</span>'
      : '<label class="fkey" title="Visible to colleagues; unticked, a Hidden Field"><input type="checkbox" data-vis="' + esc(x.name) + '"' + (x.visible ? ' checked' : '') + '>Visible</label>';
    const key = v.mayHide ? '<div class="fflags">' + box + vis + '</div>' : box || '<span></span>';
    const why = x.why ? '<span class="fwhy">' + esc(x.why) + '</span>' : '';
    const name = '<div class="fname"><code>' + esc(x.name) + '</code><span class="meta">' + esc(x.type || '') + (x.pills || []).map((p) => ' <span class="pill">' + esc(p) + '</span>').join('') + '</span><span class="fdbt">' + (x.dbt ? '<span class="meta">From dbt</span>' + esc(x.dbt) : '<i>No description in dbt</i>') + '</span>' + why + '</div>';
    const mark = FIELD_MARKS[x.mark] ? '<span class="fmark ' + esc(x.mark) + '" data-mark>' + FIELD_MARKS[x.mark] + '</span>' : '<span class="fmark" data-mark hidden></span>';
    const text = v.mayText
      ? '<label class="ftext">' + mark + '<textarea rows="3" data-text="' + esc(x.name) + '" aria-label="Business Description of ' + esc(x.name) + '" placeholder="What it holds, in the words of the business"' + NO_FILL + '>' + esc(x.text) + '</textarea><span class="fneeds" data-needs hidden>A Key Field needs a description to be published.</span></label>'
      : '<div class="ftext">' + esc(x.text) + '</div>';
    const theirs = conflict ? '<div class="theirs" data-theirs-of="' + esc(x.name) + '"><span class="meta"><b>' + (conflict.by ? esc(conflict.by) : 'A colleague') + ' wrote' + (conflict.at ? ' at ' + esc(clock(conflict.at)) : '') + '</b></span><p>' + esc(conflict.theirs) + '</p><div class="acts"><button class="quiet" data-theirs="' + esc(x.name) + '">Keep this text</button><button class="primary" data-mine="' + esc(x.name) + '">Use mine</button></div></div>' : '';
    return '<div class="frow" data-row="' + esc(x.name) + '">' + key + name + text + theirs + '</div>';
  };
  const save = '<div class="fsave"><span class="meta" data-saves></span><button class="primary" data-act="save-fields">Save to Data Hub</button></div>';
  root.innerHTML = head('Fields', r.displayName, 'Which fields matter most, and what each holds in the words of the business', level(r.levelName), v.collection) + basis + done + alert + segs +
    '<div class="frows">' + rows.map(row).join('') + '</div>' + save + foot('Only your click saves, as yours.', r.columns, 'Open the Columns in Data Hub');
  showFields();
  syncFields();
}
/** Which rows the filter shows, without drawing the card again. */
function showFields() {
  for (const el of root.querySelectorAll('[data-row]')) {
    const x = view.rows.find((one) => one.name === el.dataset.row);
    const key = el.querySelector('[data-key]')?.checked ?? x.key;
    const visible = el.querySelector('[data-vis]')?.checked ?? x.visible;
    el.hidden = fieldsShow === 'suggested' ? x.mark !== 'suggested' : fieldsShow === 'key' ? !key : fieldsShow === 'hidden' ? visible : false;
  }
  root.querySelectorAll('[data-show]').forEach((b) => { b.classList.toggle('on', b.dataset.show === fieldsShow); b.setAttribute('aria-pressed', String(b.dataset.show === fieldsShow)); });
}
/**
 * What Save would write, as the User ticked and typed it: a text edited, a suggestion kept, a Key Field added or taken
 * away, a field hidden from colleagues or shown to them.
 */
function fieldChanges() {
  const conflicted = new Set((view.conflicts || []).map((c) => c.name));
  const out = { added: 0, removed: 0, fields: [], hide: [], show: [] };
  for (const x of view.rows) {
    const box = root.querySelector('[data-key="' + CSS.escape(x.name) + '"]');
    if (box && box.checked !== x.wasKey) out[box.checked ? 'added' : 'removed'] += 1;
    const vis = root.querySelector('[data-vis="' + CSS.escape(x.name) + '"]');
    if (vis && vis.checked !== x.wasVisible) out[vis.checked ? 'show' : 'hide'].push(x.name);
    const area = root.querySelector('[data-text="' + CSS.escape(x.name) + '"]');
    if (!area || conflicted.has(x.name)) continue;
    const value = area.value.trim();
    if (x.mark === 'suggested' ? value !== '' : value !== x.text.trim()) out.fields.push({ name: x.name, businessDescription: value });
  }
  return out;
}
function syncFields() {
  for (const x of view.rows) {
    const el = root.querySelector('[data-row="' + CSS.escape(x.name) + '"]');
    const area = el?.querySelector('[data-text]');
    const key = el?.querySelector('[data-key]')?.checked ?? x.key;
    el?.toggleAttribute('data-hidden', !(el.querySelector('[data-vis]')?.checked ?? x.visible));
    if (area) {
      const mark = el.querySelector('[data-mark]');
      if (area.value !== x.text) { mark.hidden = false; mark.className = 'fmark edited'; mark.textContent = 'Edited'; }
      el.querySelector('[data-needs]').hidden = !(key && area.value.trim() === '');
    }
  }
  const c = fieldChanges();
  const seen = c.hide.length + c.show.length;
  const parts = [...(c.added ? [many(c.added, 'Key Field', 'Key Fields')] : []), ...(c.fields.length ? [many(c.fields.length, 'description', 'descriptions')] : []), ...(seen ? [many(seen, 'field', 'fields') + ' shown or hidden'] : [])];
  const took = c.removed ? (parts.length ? ', and takes ' : 'Takes ') + many(c.removed, 'Key Field', 'Key Fields') + ' away' : '';
  const line = root.querySelector('[data-saves]');
  if (line) line.textContent = parts.length || c.removed ? (parts.length ? 'Saves ' + and(parts) : '') + took + ', as yours.' : view.saved ? 'Saved. Change something to save again.' : 'Nothing to save yet.';
  const button = root.querySelector('[data-act="save-fields"]');
  if (button) button.disabled = !(parts.length || c.removed);
  const keys = root.querySelector('[data-count="key"]');
  if (keys) keys.textContent = String([...root.querySelectorAll('[data-key]')].filter((b) => b.checked).length);
  if (view.mayHide) {
    const hidden = view.rows.filter((x) => root.querySelector('[data-row="' + CSS.escape(x.name) + '"]')?.hasAttribute('data-hidden')).length;
    const count = root.querySelector('[data-count="hidden"]');
    if (count) count.textContent = String(hidden);
    const visible = root.querySelector('[data-visible]');
    if (visible) visible.textContent = (view.rows.length - hidden) + ' of ' + view.rows.length;
  }
}
const fieldsArgs = () => {
  const c = fieldChanges();
  const keyFields = view.mayKey ? [...root.querySelectorAll('[data-key]')].filter((b) => b.checked).map((b) => b.dataset.key) : undefined;
  return { id: view.resource.id, ...(keyFields && (c.added || c.removed) ? { keyFields } : {}), fields: c.fields, ...(c.hide.length ? { hide: c.hide } : {}), ...(c.show.length ? { show: c.show } : {}), before: view.before };
};

// begin eda
// The EDA of a Resource (FR-ED-15, FR-ED-16, DEC-UX-329): mcp says each result in words, once for Claude and for this
// card; the card draws them. Its head says where the EDA stands, with the rows of its table once a run counted them
// (DEC-ED-32) and the bar of its EDA-Setup. The whole EDA says what needs a look first, then per EDA-Step each EDA-Probe
// added with its reading, its result in a sentence and what it is set on, then the needed ones Coming, named once; its
// charts stay in Data Hub. A run shows that EDA-Probe, its conclusion, its result per field with the Notes in force
// written from it, and the button Seen, which only the User presses (DEC-ED-29, DEC-ED-78); a run above what runs
// freely waits for the User to approve it, with its gauge, as a query does.
const ED_ICON = { expected: 'ok', look: 'warn', judge: 'ask' };
const edCount = (n, one, more) => n + ' ' + (n === 1 ? one : more);
const edTone = (reading, name) => (reading ? '<span class="ed-tone ed-' + esc(reading) + '">' + esc(name) + '</span>' : '');
const edField = (name) => '<code>' + esc(name) + '</code>';
const edSetOn = (fields) => (fields.length === 0 ? 'Set on the table' : fields.length > 4 ? 'Set on ' + fields.length + ' fields' : 'Set on ' + fields.join(', '));
const edWhen = (at) => (at && Date.now() - new Date(at).getTime() < 120000 ? 'just now' : 'on ' + day(at));
function edHead(v) {
  const r = v.resource;
  const e = v.eda;
  const sub = e ? 'Its EDA, started on ' + day(e.startedAt) + ' by ' + e.startedBy : null;
  const needed = e ? '<span class="status">' + ic('ok', 'ed-ok') + esc(e.needed.complete + ' of ' + e.needed.total + ' needed EDA-Probes complete') + '</span>' : '';
  const status = e ? '<span class="status ed-' + esc(e.status) + '">' + ic(e.status === 'explored' ? 'ok' : 'hourglass') + esc(e.statusName) + '</span>' : '';
  // The rows of the table, from the last run that counted them, only when one did (DEC-ED-32).
  const rows = e && e.rows ? '<span class="status" title="' + esc('Counted by ' + e.rows.probeName + ' on ' + day(e.rows.at)) + '">' + esc(e.rows.text) + '</span>' : '';
  const parts = v.bar || [];
  const bar = parts.length ? '<div class="ed-bar" role="img" aria-label="' + esc((e ? e.needed.complete : 0) + ' of ' + parts.length + ' needed EDA-Probes complete') + '">' + parts.map((p) => '<i class="ed-' + esc(p.state) + '" title="' + esc(p.name + (p.state === 'done' ? ' · complete' : p.state === 'coming' ? ' · Coming' : ' · open')) + '"></i>').join('') + '</div>' : '';
  return head('EDA', r.displayName, sub, '', r.collection) + '<div class="row">' + status + level(r.levelName) + rows + needed + '</div>' + bar;
}
// What needs a look first: the results Data Hub reads as look at this, then those for the User to judge, and whether they saw them.
function edAttention(a) {
  const asked = a.look + a.judge;
  if (a.ran === 0) return '<div class="ed-att quiet">' + ic('hourglass') + '<span>No EDA-Probe has run yet.</span></div>';
  if (asked === 0) return '<div class="ed-att quiet">' + ic('ok', 'ed-expected') + '<span>Nothing to look at: every result Data Hub read is as expected.</span></div>';
  const what = a.look ? '<b>' + esc(edCount(a.look, 'result', 'results')) + ' to look at</b>' + (a.judge ? ', ' + a.judge + ' for you to judge' : '') : '<b>' + esc(edCount(a.judge, 'result', 'results')) + ' for you to judge</b>';
  const read = a.seen === 0 ? 'None marked Seen yet.' : a.seen === asked ? 'You saw them all.' : 'You saw ' + a.seen + ' of them.';
  return '<div class="ed-att" role="status">' + ic(a.look ? 'warn' : 'ask', a.look ? 'ed-look' : 'ed-judge') + '<span>' + what + '. ' + esc(read) + '</span></div>';
}
const edProbe = (p) => '<div class="ed-probe">' + ic(ED_ICON[p.reading] || 'hourglass', p.reading ? 'ed-' + p.reading : '') + '<div><b>' + esc(p.name) + '</b>' + edTone(p.reading, p.readingName) +
  '<p>' + inline(p.sentence) + '</p>' + (p.missing.length ? '<p class="ed-miss">Not set on ' + p.missing.map(edField).join(', ') + ' yet.</p>' : '') +
  '<span class="meta">' + esc(edSetOn(p.setOn)) + (p.ranAt ? ' · ' + esc(day(p.ranAt)) : '') + '</span></div></div>';
const edStep = (s) => '<div class="ed-sec"><h3>' + esc(s.name) + '<small' + (s.needed.total > s.needed.complete ? ' class="ed-open"' : '') + '>' + esc(s.needed.total ? s.needed.complete + ' of ' + s.needed.total + ' needed complete' : 'None needed') + '</small></h3>' +
  s.probes.map(edProbe).join('') + (s.toAdd.length ? '<p class="ed-quiet">Needed, not added yet: ' + esc(s.toAdd.join(', ')) + '.</p>' : '') + '</div>';
function edWhole(v) {
  const coming = v.coming && v.coming.count ? '<div class="ed-sec"><h3>Coming<small>' + esc(v.coming.count + ' needed, which count already') + '</small></h3><p class="ed-quiet">' + ic('hourglass') + '<span>' + esc(v.coming.text) + '. Data Hub does not run them yet.</span></p></div>' : '';
  return edAttention(v.attention) + (v.steps || []).map(edStep).join('') + coming + foot('As you see it in Data Hub', v.eda.page, 'Open in Data Hub');
}
// The heaviest values of a text with their share, the others together and the empty ones apart (DEC-ED-33); mcp gives
// them only when the values of the data may reach Claude (FR-CL-28).
const edShare = (t) => '<li' + (t.kind === 'value' ? '' : ' class="ed-' + esc(t.kind) + '"') + '><span>' + (t.kind === 'value' ? edField(t.label) : esc(t.label)) + '</span>' +
  '<span class="ed-share"><i style="width:' + Math.min(100, Math.max(t.width > 0 ? 1 : 0, Math.round(t.width * 100))) + '%"></i></span><span>' + esc(t.share) + '</span></li>';
// The result of one EDA-Probe per field: its numbers, Data Hub's reading with why, the Notes in force written from it,
// and whether the User saw it.
function edRun(v) {
  const r = v.run;
  // What it read: its bytes and its rows, those of a run made before eda counted them unknown (DEC-UX-426).
  const read = [r.reads, r.rowsRead].filter(Boolean).join(' · ');
  const ran = [r.ranAt ? 'ran ' + edWhen(r.ranAt) : '', read ? 'read ' + read : ''].filter(Boolean).join(' · ');
  const heads = r.columns.map((c, i) => '<th>' + esc(c) + '</th>').join('') + '<th>Data Hub</th>';
  const rows = r.rows.map((row) => {
    const name = row.subject ? edField(row.subject) : esc(row.label);
    const fill = r.bar ? '<td data-label="' + esc(r.columns[1] || '') + '"><span class="ed-fill" title="' + esc(row.cells[0]) + '"><i style="width:' + (row.empty > 0 ? Math.max(2, Math.round(row.empty * 100)) : 0) + '%"></i></span></td>' : '';
    const cells = row.cells.map((cell, i) => '<td data-label="' + esc(r.columns[i + (r.bar ? 2 : 1)] || '') + '">' + esc(cell) + '</td>').join('');
    const why = (row.why && !(row.reading === 'expected' && r.probe === 'nullsPerKeyField') ? '<span class="meta">' + esc(row.why) + '</span>' : '') +
      (row.notesText ? '<span class="meta">' + esc(row.notesText) + '</span>' : '');
    const top = row.top && row.top.length ? '<tr class="ed-sub"><td colspan="' + (r.columns.length + 1) + '"><ul class="ed-top" aria-label="' + esc('The heaviest values of ' + row.subject) + '">' + row.top.map(edShare).join('') + '</ul></td></tr>' : '';
    return '<tr><td class="name">' + name + '</td>' + fill + cells + '<td data-label="Data Hub" class="ed-' + esc(row.reading) + '">' + esc(row.readingName) + why + '</td></tr>' + top;
  }).join('');
  // Seen, on every result: looked at and fine, or what is known about it written as a Note (DEC-ED-78).
  const reads = r.rows.length ? '<div class="ed-reads">' + r.rows.map((row) => '<div class="ed-read"><span class="ed-of">' + (row.subject ? edField(row.subject) : 'The table as a whole') + '</span>' +
    '<button class="quiet' + (row.seen ? ' on' : '') + '" type="button" data-seen="' + (row.seen ? 'false' : 'true') + '" data-subject="' + esc(row.subject) + '" aria-pressed="' + (row.seen ? 'true' : 'false') + '">' + ic('tick') + 'Seen</button>' +
    (row.seen ? '<span class="meta">Seen by ' + esc(row.seen.by) + ' on ' + esc(day(row.seen.at)) + '</span>' : '') + '</div>').join('') +
    '<span class="meta">You mark it here, or in Data Hub; Claude does not mark it for you.</span></div>' : '';
  return '<div class="ed-sec"><h3>' + esc(r.name) + (ran ? '<small>' + esc(ran) + '</small>' : '') + '</h3>' +
    '<p class="ed-lead">' + edTone(r.reading, r.readingName) + inline(r.conclusion) + '</p>' +
    '<table class="stack ed-rows"><thead><tr>' + heads + '</tr></thead><tbody>' + rows + '</tbody></table>' + reads + '</div>' +
    foot('As you see it in Data Hub', r.page, 'Open in Data Hub');
}
// Above what runs freely: the User approves it, as a query, with its gauge; Claude cannot (FR-ED-16).
function edApprove(v) {
  const a = v.approve;
  const top = a.thresholds.request || a.bytes || 1;
  const fill = Math.min(100, Math.round((a.bytes / top) * 100));
  const mark = Math.min(100, Math.round((a.thresholds.approve / top) * 100));
  const free = a.free || '100 MB';
  // Where both thresholds are one, as for a Data Admin (DEC-PL-13), only the end has a mark and a label.
  const between = mark < 100;
  const gauge = '<span class="ed-gauge" aria-hidden="true"><span class="ed-track"><span class="ed-gfill" style="width:' + fill + '%"></span>' + (between ? '<span class="ed-mark" style="left:' + mark + '%"></span>' : '') + '<span class="ed-mark" style="left:100%"></span></span>' +
    '<span class="ed-legend"><span>0</span>' + (between ? '<span style="left:' + mark + '%">' + esc(free) + '</span>' : '') + '<span style="left:100%">' + esc(a.large || '1 GB') + '</span></span></span>';
  const names = a.setOn.length ? a.setOn.map(edField).join(', ') : 'the table';
  return '<div class="ed-sec"><h3>' + esc(a.name) + '<small>on ' + esc(a.setOn.length ? a.setOn.join(', ') : 'the table') + '</small></h3><div class="tile"><div class="ed-go">' + gauge +
    '<button class="primary high" data-act="approve-eda">' + ic('play') + 'Approve and run · ' + esc(a.reads) + '</button></div>' +
    '<p class="meta ed-why"><b>' + esc(a.reads) + ' at most, above ' + esc(free) + ':</b> you approve this run yourself; Claude cannot do it for you. It reads ' + names + ' over the whole of ' + esc(v.resource.displayName) + ', and gives back counts and figures only, never its rows.</p></div></div>' +
    foot('As you see it in Data Hub', a.page, 'Open in Data Hub');
}
function edRefused(v) {
  const x = v.refused;
  return '<div class="ed-sec"><h3>' + esc(x.name) + '<small>on ' + esc(x.setOn.length ? x.setOn.join(', ') : 'the table') + '</small></h3><div class="alert"><span><b>It does not run.</b> ' + esc(x.reason) + '</span></div></div>' +
    foot('As you see it in Data Hub', x.page, 'Open in Data Hub');
}
/** The card of the EDA of a Resource, by its mode: the whole EDA, a run, a run to approve, one refused, or none yet. */
function edaHtml(v) {
  if (v.mode === 'none') {
    const r = v.resource;
    return head('EDA', r.displayName, null, '', r.collection) + '<div class="row">' + level(r.levelName) + '</div>' +
      '<p class="ed-lead">It has no EDA yet. Starting one stays in Data Hub, on its Maturity, from 3 · Confirmed.</p>' + foot('Only you start it, in Data Hub.', v.maturity, 'Open Maturity in Data Hub');
  }
  const body = v.mode === 'run' ? edRun(v) : v.mode === 'approve' ? edApprove(v) : v.mode === 'refused' ? edRefused(v) : edWhole(v);
  return edHead(v) + body;
}
// end eda
function renderEda(v) {
  root.innerHTML = edaHtml(v);
}

function render() {
  if (!view) return;
  if (view.view === 'resource') renderResource(view.resource, view.parts);
  else if (view.view === 'preview') renderPreview(view);
  else if (view.view === 'publish') renderPublish(view);
  else if (view.view === 'query') renderQuery(view);
  else if (view.view === 'lens') renderLens(view);
  else if (view.view === 'journey') renderJourney(view);
  else if (view.view === 'card') renderCard(view);
  else if (view.view === 'fields') renderFields(view);
  else if (view.view === 'eda') renderEda(view);
  else if (view.view === 'sent') root.innerHTML = '<div>Sent to the Data Team. Their answer comes in your Message Centre.</div>';
  // The Lens check stopped a new query: no query was made, the Lens that may answer comes first (DEC-CL-24).
  else if (view.view === 'lensFirst') root.innerHTML = '<div><p>No query was made: a Lens may answer this question.</p>' + view.lenses.map((lens) => '<p>' + link(lens.page, lens.name) + '</p>').join('') + '</div>';
  setFold();
}

/**
 * What the MCP App tells Claude after a button of the User: what they did, and the words Data Hub put first for
 * Claude. In a card only those words hold no value of the result, and of a result that carries rows or the values
 * of choices only what the User did is told (FR-CL-28).
 */
function toldClaude(result, told, card) {
  const text = result?.content?.[0]?.text;
  const values = result?.structuredContent?.page || result?.structuredContent?.choices;
  if (card && values) return told;
  return told + (text ? '\n' + text : '');
}
// end toldClaude

/** A result to show: in a card only, with the choices of its Preview the MCP App read already for this window. */
function kept(next) {
  if (next.results === 'card') cardOnly = true;
  // What the suggestions were based on stays on the card after it saved (DEC-UX-281).
  if (next.view === 'fields' && view?.view === 'fields' && !next.basedOn) return { ...next, basedOn: view.basedOn };
  if (next.results === 'card' && next.view === 'preview' && !next.choices && keptChoices.key === next.resource.id + '/' + next.window) return { ...next, choices: keptChoices.choices };
  return next;
}

/** In a card only, the MCP App reads the rows, and the choices of a Preview, through tools only it calls: they stay out of the conversation (FR-CL-28). */
async function fill() {
  const shown = view;
  if (shown?.results !== 'card') return;
  const read = (name, args) => app.callServerTool({ name, arguments: args }).catch(() => null);
  const [rows, choices] = await Promise.all([
    shown.outcome === 'ran' && shown.run?.ref && !shown.page ? read('read_result_rows', { run: shown.run.ref, page: 1 }) : null,
    shown.view === 'preview' && !shown.choices ? read('read_preview_choices', { id: shown.resource.id, window: shown.window }) : null,
  ]);
  const more = {};
  if (rows) {
    if (rows.structuredContent?.page) more.page = rows.structuredContent.page;
    else more.rowsError = rows.content?.[0]?.text || 'Data Hub could not read the rows just now; try again in a moment.';
  } else if (shown.outcome === 'ran' && !shown.page) more.rowsError = 'Data Hub could not read the rows just now; try again in a moment.';
  if (choices?.structuredContent?.choices) {
    keptChoices = { key: shown.resource.id + '/' + shown.window, choices: choices.structuredContent.choices };
    more.choices = keptChoices.choices;
  }
  if (view !== shown || Object.keys(more).length === 0) return;
  view = { ...shown, ...more };
  render();
}

/** Shows what a tool answered, and tells Claude what the User did, without a turn of its own. */
async function show(result, told) {
  if (result?.isError) {
    root.insertAdjacentHTML('beforeend', '<div class="error">' + esc(result.content?.[0]?.text) + '</div>');
    return;
  }
  if (result?.structuredContent?.view) {
    view = kept(result.structuredContent);
    render();
    void fill();
  }
  if (told) {
    await app.updateModelContext({ content: [{ type: 'text', text: toldClaude(result, told, cardOnly) }] }).catch(() => undefined);
  }
}

const call = async (name, args, told) => {
  root.querySelectorAll('button').forEach((b) => { b.disabled = true; });
  try {
    await show(await app.callServerTool({ name, arguments: args }), told);
  } catch (error) {
    root.insertAdjacentHTML('beforeend', '<div class="error">Data Hub could not answer just now; try again in a moment.</div>');
  }
};

const previewArgs = () => {
  const values = {};
  root.querySelectorAll('[data-choice]').forEach((el) => { if (el.value) values[el.dataset.choice] = el.value; });
  const size = root.querySelector('[data-param="window"]');
  return { id: view.resource.id, window: size ? Number(size.value) : view.window, values };
};
const queryArgs = () => ({ id: view.query.id, sql: view.sql, parameters: view.parameters });
// The values of a Lens in its card, by Parameter: a date from its list or the calendar, a period, a choice, several, yes or no.
const lensValues = () => {
  const out = {};
  for (const p of view.parameters ?? []) {
    const at = (end) => root.querySelector('[data-lens="' + p.name + '"][data-end="' + end + '"]');
    const dateOf = (end) => {
      const chosen = at(end);
      if (!chosen) return undefined;
      if (chosen.value !== '') return chosen.value;
      const other = root.querySelector('[data-day-for="' + p.name + '/' + end + '"]');
      return other && other.value ? other.value : undefined;
    };
    if (p.kind === 'several') out[p.name] = [...root.querySelectorAll('[data-lens="' + p.name + '"][data-several]')].filter((box) => box.checked).map((box) => box.value);
    else if (p.kind === 'period') out[p.name] = { value: dateOf('value') ?? String(p.value ?? ''), to: dateOf('to') ?? String(p.to ?? '') };
    else if (p.kind === 'date') { const chosen = dateOf('value'); if (chosen !== undefined) out[p.name] = chosen; }
    else { const field = at('value'); if (field) out[p.name] = p.kind === 'yesno' ? field.value === 'true' : field.value; }
  }
  return out;
};
// The values of the card kept in the view, before it is drawn again, so that a change elsewhere stays.
const keepLens = () => {
  const now = lensValues();
  view = { ...view, parameters: view.parameters.map((p) => (!(p.name in now) ? p : p.kind === 'period' ? { ...p, value: now[p.name].value, to: now[p.name].to } : { ...p, value: now[p.name] })) };
};

root.addEventListener('click', (event) => {
  const target = event.target.closest('[data-open],[data-tab],[data-act],[data-page],[data-fold],[data-card],[data-step],[data-answer],[data-default],[data-show],[data-theirs],[data-mine],[data-reading]');
  if (!target || target.disabled) return;
  if (target.dataset.fold !== undefined) { folded = !folded; setFold(); return; }
  // The fields card: the filter, and the choice between a colleague's text and the User's own (FR-CL-38).
  if (view?.view === 'fields' && target.dataset.show) { fieldsShow = target.dataset.show; showFields(); return; }
  if (view?.view === 'fields' && target.dataset.theirs) {
    const name = target.dataset.theirs;
    const conflict = view.conflicts.find((c) => c.name === name);
    view = { ...view, conflicts: view.conflicts.filter((c) => c !== conflict), rows: view.rows.map((x) => (x.name === name ? { ...x, text: conflict.theirs, mark: 'card' } : x)) };
    const area = root.querySelector('[data-text="' + CSS.escape(name) + '"]');
    if (area) area.value = conflict.theirs;
    root.querySelector('[data-theirs-of="' + CSS.escape(name) + '"]')?.remove();
    void show(null, 'The User kept the text ' + (conflict.by || 'a colleague') + ' wrote for ' + name + '.');
    syncFields();
    return;
  }
  if (view?.view === 'fields' && target.dataset.mine) {
    const name = target.dataset.mine;
    const conflict = view.conflicts.find((c) => c.name === name);
    const mine = root.querySelector('[data-text="' + CSS.escape(name) + '"]')?.value.trim() ?? conflict.mine;
    call('save_fields', { id: view.resource.id, fields: [{ name, businessDescription: mine }], before: { keyFields: view.before.keyFields, fields: [{ name, businessDescription: conflict.theirs }] } }, 'The User chose their own text for ' + name + ' over the one a colleague wrote, and saved it.');
    return;
  }
  // A Parameter of a Lens back to its default, the other values kept; Run runs it (DEC-UX-278).
  if (target.dataset.default !== undefined && view?.view === 'lens') {
    keepLens();
    view = { ...view, dirty: true, parameters: view.parameters.map((p) => (p.name === target.dataset.default ? { ...p, value: p.default.value, ...(p.default.to !== undefined ? { to: p.default.to } : {}), changed: false } : p)) };
    render();
    return;
  }
  // The whole card opens as an MCP App of its own, only when the User asks for it: the button asks Claude, in their name (DEC-UX-261).
  if (target.dataset.card) {
    app.sendMessage({ role: 'user', content: [{ type: 'text', text: 'Show me the Learning Card ' + target.dataset.card + (target.dataset.title ? ', ' + target.dataset.title : '') + '.' }] }).catch(() => undefined);
    return;
  }
  if (target.dataset.step !== undefined) { cardAt.step = Number(target.dataset.step); render(); return; }
  if (target.dataset.answer) {
    // An answer shows its Why; nothing is counted (FR-LR-30, OP-LR-16).
    const [question, option] = target.dataset.answer.split('/').map(Number);
    cardAt.picked[question] = option;
    render();
    return;
  }
  // Seen on a result of the EDA, which only the User marks, with this button or in Data Hub (DEC-ED-29, DEC-ED-78).
  if (target.dataset.seen && view?.view === 'eda' && view.run) {
    const subject = target.dataset.subject ?? '';
    const seen = target.dataset.seen === 'true';
    call('mark_eda_seen', { id: view.resource.id, probe: view.run.probe, subject, seen }, 'The User marked ' + (subject || 'the table as a whole') + ' in ' + view.run.name + (seen ? ' Seen.' : ' not seen.'));
    return;
  }
  if (target.dataset.open) { event.preventDefault(); app.openLink({ url: target.dataset.open }); return; }
  if (target.dataset.tab) { tab = target.dataset.tab; render(); return; }
  if (target.dataset.page) {
    // In a card only, the next page comes through the tool only the MCP App calls, as the first did (FR-CL-28).
    const name = view.results === 'card' ? 'read_result_rows' : 'get_result_page';
    app.callServerTool({ name, arguments: { run: view.run.ref, page: Number(target.dataset.page) } }).then((result) => {
      if (result?.structuredContent?.page) { view = { ...view, page: result.structuredContent.page }; render(); }
    });
    return;
  }
  const act = target.dataset.act;
  const word = () => document.getElementById('word')?.value ?? '';
  if (view.view === 'preview') {
    if (act === 'approve') call('run_preview_approved', previewArgs(), 'The User approved and ran the Preview in Data Hub.');
    if (act === 'request') call('send_preview_request', { ...previewArgs(), text: word() }, 'The User sent the Preview to the Data Team as a Request.');
  } else if (view.view === 'query') {
    if (act === 'approve') call('run_query_approved', queryArgs(), 'The User approved and ran the query in Data Hub.');
    if (act === 'request') call('send_query_request', { ...queryArgs(), text: word() }, 'The User sent the query to the Data Team as a Request.');
  } else if (view.view === 'lens') {
    if (act === 'run-lens') call('run_lens', { id: view.lens.id, values: lensValues() }, 'The User changed the values of the Lens in the card and ran it again.');
    if (act === 'approve') call('run_lens_approved', { id: view.lens.id, values: view.given }, 'The User approved and ran the Lens in Data Hub.');
  } else if (view.view === 'fields' && act === 'save-fields') {
    call('save_fields', fieldsArgs(), 'The User saved the fields in the card.');
  } else if (view.view === 'eda' && act === 'approve-eda') {
    const a = view.approve;
    call('run_eda_probe_approved', { id: view.resource.id, probe: a.probe, ...(a.fields ? { fields: a.fields } : {}), ...(a.params ? { params: a.params } : {}) }, 'The User approved and ran ' + a.name + ' in Data Hub.');
  } else if (view.view === 'publish' && act === 'publish') {
    call('confirm_publication', { id: view.resource.id, declaration: target.dataset.declaration || undefined }, 'The User published and confirmed the Resource in Data Hub.');
  }
});

// A choice of a Preview changed in the window: the Preview again, through its Pre-flight (FR-CL-09).
root.addEventListener('change', (event) => {
  if (view?.view === 'preview' && event.target.closest('[data-choice],[data-param]')) call('preview_resource', previewArgs());
});
// A value of a Lens changed in its card: Run runs it again; "Another date…" opens the calendar (DEC-UX-278).
const lensChanged = (event) => {
  const field = event.target.closest('[data-lens],[data-day-for]');
  if (view?.view !== 'lens' || !field) return;
  if (field.tagName === 'SELECT' && field.value === '' && field.dataset.end) {
    const other = root.querySelector('[data-day-for="' + field.dataset.lens + '/' + field.dataset.end + '"]');
    if (other) { other.hidden = false; other.focus(); }
  }
  view = { ...view, dirty: true };
  root.querySelector('[data-act="run-lens"]')?.removeAttribute('disabled');
};
root.addEventListener('change', lensChanged);
// What the User ticks and types in the fields card: the marks and what Save writes follow (DEC-UX-281).
const fieldsChanged = (event) => {
  if (view?.view !== 'fields') return;
  // A Key Field is visible: ticking one shows it, hiding one takes it away (DEC-RC-47).
  const row = event.target.closest('[data-row]');
  if (event.type === 'change' && event.target.matches('[data-key]') && event.target.checked) { const vis = row?.querySelector('[data-vis]'); if (vis) vis.checked = true; }
  if (event.type === 'change' && event.target.matches('[data-vis]') && !event.target.checked) { const key = row?.querySelector('[data-key]'); if (key) key.checked = false; }
  if (event.target.closest('[data-key],[data-text],[data-vis]')) syncFields();
};
root.addEventListener('input', fieldsChanged);
root.addEventListener('change', fieldsChanged);
root.addEventListener('input', lensChanged);

function applyTheme(context) {
  if (context?.theme) document.documentElement.dataset.theme = context.theme === 'dark' ? 'dark' : 'light';
}

app.ontoolresult = (result) => show(result);
app.onhostcontextchanged = (context) => applyTheme(context);
await app.connect();
applyTheme(app.getHostContext());
</script>
</body>
</html>`;
