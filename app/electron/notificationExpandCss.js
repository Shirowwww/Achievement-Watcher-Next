'use strict';

/*
  Styles of the Pause and enlarge card (notificationExpand.js). HOST_CSS goes into the popup page and
  only places the card's host; CARD_CSS lives in the card's shadow root, out of the preset's reach.
  Motion is transform and opacity only, and none at all under reduced motion.
*/

const HOST_CSS = `
html.aw-expanded > body { visibility: hidden !important; }
html.aw-expanded { opacity: 1 !important; }
#aw-expand-card { all: initial !important; position: fixed !important; inset: 0 !important; z-index: 2147483647 !important;
  display: block !important; visibility: visible !important; pointer-events: none !important; }
#aw-expand-card.aw-x-measure { inset: auto !important; left: 0 !important; top: 0 !important; width: var(--aw-x-w) !important;
  height: auto !important; visibility: hidden !important; }
`;

const TROPHY_MASK =
  "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'><path d='M7 3h10v1h3.5v2.5c0 2.4-1.7 4.3-4 4.6-.7 1.6-2 2.7-3.5 3V17h3.5v2.2H7.5V17H11v-2.9c-1.5-.3-2.8-1.4-3.5-3-2.3-.3-4-2.2-4-4.6V4H7V3zm-1.6 3v.6c0 1.1.6 2 1.6 2.5V6H5.4zm11.6 0v3.1c1-.5 1.6-1.4 1.6-2.5V6H17zM6.5 20.2h11V22h-11z'/></svg>\")";

const BASE_CSS = `
:host { all: initial; }
.aw-x-card { position: absolute; inset: 0; box-sizing: border-box; overflow: hidden; border-radius: 0.8em;
  --aw-x-bg: 24 25 29; background-color: rgb(var(--aw-x-bg) / var(--aw-x-alpha, 0.96));
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.07); color: #eef1f5; line-height: 1.3; text-align: start;
  font-family: "Segoe UI", system-ui, "Noto Sans", sans-serif; -webkit-font-smoothing: antialiased; user-select: none;
  transform-origin: 0 0; transition: transform 300ms cubic-bezier(0.2, 0.8, 0.2, 1); }
:host(.aw-x-measure) .aw-x-card { position: relative; inset: auto; }
.aw-x-inner { display: flex; flex-direction: column; gap: 1.1em; padding: 1.6em; transition: opacity 200ms ease 140ms; }
.aw-x-card[data-phase='pre'] .aw-x-inner, .aw-x-card[data-phase='out'] .aw-x-inner { opacity: 0; }
.aw-x-card[data-phase='out'] { transition: transform 240ms cubic-bezier(0.4, 0, 0.7, 0.2); }
.aw-x-card[data-phase='out'] .aw-x-inner { transition: opacity 110ms ease; }
.aw-x-head { display: flex; align-items: center; gap: 1.3em; min-width: 0; }
.aw-x-icon { flex: none; width: 7.6em; height: 7.6em; object-fit: cover; border-radius: 0.35em; }
.aw-x-headtext { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 0.4em; }
.aw-x-game { display: flex; align-items: center; gap: 0.5em; min-width: 0; font-size: 0.85em; color: #a9b2bf; }
.aw-x-gicon { flex: none; width: 1.45em; height: 1.45em; border-radius: 0.25em; object-fit: cover; }
.aw-x-gname, .aw-x-pname { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.aw-x-titlerow { display: flex; align-items: center; gap: 0.6em; min-width: 0; }
.aw-x-glyph { flex: none; position: relative; overflow: hidden; width: 1.5em; height: 1.5em;
  background: var(--aw-x-tier, var(--aw-x-accent)); -webkit-mask: ${TROPHY_MASK} center / contain no-repeat; mask: ${TROPHY_MASK} center / contain no-repeat; }
.aw-x-glyph::after { content: ''; position: absolute; inset: 0; transform: translateX(-130%);
  background: linear-gradient(105deg, transparent 30%, rgb(255 255 255 / 0.9) 50%, transparent 70%); }
.aw-x-card[data-phase='in'] .aw-x-glyph::after { animation: aw-x-shine 5s ease-in-out 0.6s infinite; }
.aw-x-title { min-width: 0; font-size: 1.65em; font-weight: 300; line-height: 1.15; overflow-wrap: anywhere;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.aw-x-meta { font-size: 0.85em; color: #aeb6c2; }
.aw-x-desc { font-size: 1.08em; font-weight: 300; color: #c9d1d6; overflow-wrap: anywhere;
  display: -webkit-box; -webkit-line-clamp: 5; -webkit-box-orient: vertical; overflow: hidden; }
.aw-x-progress { display: flex; flex-direction: column; gap: 0.55em; }
.aw-x-plabel { font-size: 0.95em; font-weight: 300; color: #a2adb1; }
.aw-x-prow { display: flex; align-items: center; gap: 0.9em; min-width: 0; }
.aw-x-pgicon { flex: none; width: 3.2em; height: 3.2em; border-radius: 0.25em; object-fit: cover; }
.aw-x-pcol { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 0.45em; }
.aw-x-pname { font-size: 0.9em; color: #c9d1d6; }
.aw-x-bar { height: 0.4em; border-radius: 999px; background: rgb(255 255 255 / 0.12); overflow: hidden; }
.aw-x-fill { height: 100%; border-radius: inherit; background: var(--aw-x-accent); transform-origin: 0 50%; transform: scaleX(0);
  transition: transform 800ms cubic-bezier(0.2, 0.8, 0.2, 1) 260ms; }
.aw-x-card:not([data-phase='pre']) .aw-x-fill { transform: scaleX(var(--aw-x-p)); }
.aw-x-pct { flex: none; color: #dfe4ea; font-variant-numeric: tabular-nums; white-space: pre; }
.aw-x-logo { display: none; flex: none; align-self: center; width: 3.4em; height: 3.4em; object-fit: contain; }
.aw-x-keys { display: flex; justify-content: center; }
.aw-x-pill { display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: 0.45em; width: 100%;
  box-sizing: border-box; padding: 0.55em 1em; border-radius: 999px; background: #d9dde1; color: #3d4148; font-size: 0.9em; }
.aw-x-chip { font: inherit; font-size: 0.85em; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; line-height: 1.5;
  padding: 0.15em 0.6em; border-radius: 0.35em; background: #c3c8ce; color: #24272b; box-shadow: inset 0 -1px 0 rgb(0 0 0 / 0.18); }
.aw-x-plus, .aw-x-or, .aw-x-ktext { color: inherit; }
.aw-x-card[data-tier='platinum'] { --aw-x-tier: linear-gradient(160deg, #f5f9ff 10%, #aebfe0 55%, #7d8db2); }
.aw-x-card[data-tier='gold'] { --aw-x-tier: linear-gradient(160deg, #fff0b8 5%, #e2ac3f 55%, #a7701b); }
.aw-x-card[data-tier='silver'] { --aw-x-tier: linear-gradient(160deg, #ffffff 5%, #c2cad5 55%, #848e9c); }
.aw-x-card[data-tier='bronze'] { --aw-x-tier: linear-gradient(160deg, #f7c9a0 5%, #c47c45 55%, #87491f); }
@keyframes aw-x-shine { 0% { transform: translateX(-130%); } 28%, 100% { transform: translateX(130%); } }
.aw-x-card[data-motion='off'], .aw-x-card[data-motion='off'] *, .aw-x-card[data-motion='off'] *::after { transition: none !important; animation: none !important; }
@media (prefers-reduced-motion: reduce) {
  .aw-x-card, .aw-x-card *, .aw-x-card *::after { transition: none !important; animation: none !important; }
}
`;

/*
  PlayStation 5 and its preset-coloured twin, spaced like the console's own card: a wide gap under
  the icon, light type, the game's progress as its icon and a share (the twin keeps a bar), the
  preset's logo at the right of the head. The game shows beside its progress when it has one.
*/
const PS5_CSS = `
.aw-x-card[data-style='ps5'] { --aw-x-bg: 22 23 27; background-image: linear-gradient(90deg, rgb(255 255 255 / 0.06), transparent 60%); }
.aw-x-card[data-style='preset'] { --aw-x-bg: 20 22 27;
  background-image: linear-gradient(135deg, color-mix(in srgb, var(--aw-x-accent) 28%, transparent), transparent 62%);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--aw-x-accent) 35%, transparent); }
.aw-x-card[data-progress]:is([data-style='ps5'], [data-style='preset']) .aw-x-head .aw-x-game { display: none; }
:is([data-style='ps5'], [data-style='preset']) .aw-x-inner { gap: 1.2em; padding: 1.65em 1.35em 1.45em; }
:is([data-style='ps5'], [data-style='preset']) .aw-x-head { gap: 1.75em; }
:is([data-style='ps5'], [data-style='preset']) .aw-x-icon { width: 7.1em; height: 7.1em; border-radius: 0.2em; }
:is([data-style='ps5'], [data-style='preset']) .aw-x-titlerow { gap: 1.1em; }
:is([data-style='ps5'], [data-style='preset']) .aw-x-glyph { width: 1.7em; height: 1.7em; }
:is([data-style='ps5'], [data-style='preset']) .aw-x-title { color: #dfe6e8; }
:is([data-style='ps5'], [data-style='preset']) .aw-x-logo { display: block; }
:is([data-style='ps5'], [data-style='preset']) .aw-x-desc { margin-top: 0.75em; font-size: 1.2em; color: #c3ccce; line-height: 1.25; }
:is([data-style='ps5'], [data-style='preset']) .aw-x-progress { gap: 0.75em; }
:is([data-style='ps5'], [data-style='preset']) .aw-x-plabel { font-size: 1.1em; }
:is([data-style='ps5'], [data-style='preset']) .aw-x-pgicon { width: 3.5em; height: 3.5em; border-radius: 0.15em; }
:is([data-style='ps5'], [data-style='preset']) .aw-x-keys { margin-top: 0.9em; }
:is([data-style='ps5'], [data-style='preset']) .aw-x-pill { gap: 0.6em; padding: 0.85em 1.2em; background: #c9d1d2; color: #2a2f36; font-size: 1em; }
:is([data-style='ps5'], [data-style='preset']) .aw-x-chip { font-size: 0.95em; font-weight: 500; letter-spacing: 0.08em; padding: 0.4em 0.85em;
  border-radius: 0.5em; background: rgb(16 20 27 / 0.1); color: #1d2229; box-shadow: inset 0 0 0 1px rgb(16 20 27 / 0.3), 0 0.12em 0 rgb(16 20 27 / 0.25); }
[data-style='ps5'] .aw-x-pcol, [data-style='ps5'] .aw-x-psep { display: none; }
[data-style='ps5'] .aw-x-prow { gap: 1.15em; }
[data-style='ps5'] .aw-x-pct { display: flex; align-items: baseline; gap: 0.7em; font-size: 1.2em; font-weight: 300; color: #dfe6e8; }
[data-style='ps5'] .aw-x-pshare { order: -1; }
[data-style='ps5'] .aw-x-pcount { font-size: 0.8em; color: #8f9aa0; }
`;

const XBOX_CSS = `
.aw-x-card[data-style='xbox'] { --aw-x-bg: 30 31 33; border-radius: 1.1em;
  background-image: radial-gradient(ellipse at 0 0, color-mix(in srgb, var(--aw-x-accent) 22%, transparent), transparent 55%); }
[data-style='xbox'] .aw-x-icon { width: 6.4em; height: 6.4em; margin: 0.25em; border-radius: 50%; box-shadow: 0 0 0 0.22em var(--aw-x-accent); }
[data-style='xbox'] .aw-x-title { font-size: 1.45em; font-weight: 600; }
[data-style='xbox'] .aw-x-meta { color: var(--aw-x-accent); font-weight: 600; }
[data-style='xbox'] .aw-x-desc { font-size: 1em; font-weight: 400; color: #d4d4d4; }
[data-style='xbox'] .aw-x-plabel { font-weight: 400; color: #a8a8a8; }
[data-style='xbox'] .aw-x-pgicon, [data-style='xbox'] .aw-x-pname { display: none; }
[data-style='xbox'] .aw-x-keys { justify-content: flex-start; }
[data-style='xbox'] .aw-x-pill { width: auto; padding: 0; border-radius: 0; background: none; color: #a8a8a8; }
[data-style='xbox'] .aw-x-chip { text-transform: none; letter-spacing: 0; background: rgb(255 255 255 / 0.1); color: #fff;
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.22); }
`;

const COMPACT_CSS = `
.aw-x-card[data-style='compact'] { --aw-x-bg: 20 22 28; border-radius: 0.7em; }
[data-style='compact'] .aw-x-inner { gap: 0.75em; padding: 1em 1.2em; }
[data-style='compact'] .aw-x-head { gap: 1em; }
[data-style='compact'] .aw-x-icon { width: 4.4em; height: 4.4em; }
[data-style='compact'] .aw-x-headtext { gap: 0.25em; }
[data-style='compact'] .aw-x-glyph { width: 1.2em; height: 1.2em; }
[data-style='compact'] .aw-x-title { font-size: 1.2em; font-weight: 600; -webkit-line-clamp: 1; }
[data-style='compact'] .aw-x-desc { font-size: 0.95em; font-weight: 400; -webkit-line-clamp: 3; }
[data-style='compact'] .aw-x-plabel, [data-style='compact'] .aw-x-pgicon, [data-style='compact'] .aw-x-pname { display: none; }
[data-style='compact'] .aw-x-bar { height: 0.3em; }
[data-style='compact'] .aw-x-pct { font-size: 0.85em; }
[data-style='compact'] .aw-x-keys { justify-content: flex-end; }
[data-style='compact'] .aw-x-pill { width: auto; padding: 0; border-radius: 0; background: none; color: #9aa3b0; font-size: 0.8em; }
[data-style='compact'] .aw-x-chip { background: rgb(255 255 255 / 0.1); color: #e8ecf2; box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.16); }
`;

const CARD_CSS = BASE_CSS + PS5_CSS + XBOX_CSS + COMPACT_CSS;

module.exports = { HOST_CSS, CARD_CSS };
