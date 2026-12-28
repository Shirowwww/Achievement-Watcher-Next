'use strict';

/*
  Pause and enlarge (Settings > Notification): while a popup is on screen, the chosen key or
  controller combo freezes it and swaps it for a larger card with the achievement's description;
  pressed again, the popup resumes where it stopped. The card is drawn by AW Next over any theme,
  AW or imported SAN, so every look gets the same readable view.

  The key is a global shortcut held only while a popup is visible: the rest of the time it belongs
  to the game. A popup left enlarged collapses on its own so the queue behind it is never stuck.
*/

const { pathToFileURL } = require('url');
const { readExpandOptions, EXPAND_STYLE_ACCENTS } = require('../util/notificationExpandOptions.js');
const controllerLabels = require('../util/controllerLabels.js');
const { CARD_CSS, HOST_CSS } = require('./notificationExpandCss.js');

const EXPAND_LIMIT_MS = 60 * 1000;
// A Settings preview shows the card a few seconds, then lets the test popup finish.
const PREVIEW_LIMIT_MS = 8000;
// Leaves the popup's own entrance time to play before a preview enlarges it.
const PREVIEW_DELAY_MS = 900;
// Room for the popup's own exit once it resumes, when it asked to close while enlarged.
const EXIT_TAIL_MS = 1200;
// The card's way back into the popup, kept in step with the CSS transition.
const COLLAPSE_MS = 240;
// A popup within this share of the work area's middle stays centred on it when it grows.
const CENTRED_SHARE = 0.1;
// A held key repeats: presses closer than this are one press.
const KEY_REPEAT_MS = 250;

// The styles that put the SAN theme's own trophy beside the title, as SAN's PlayStation cards do.
const PRESET_TROPHY_STYLES = Object.freeze(['ps5', 'preset']);

// Width and fallback height of each style, in em.
const STYLE_FRAMES = Object.freeze({
  ps5: { width: 36, height: 27 },
  xbox: { width: 36, height: 17 },
  compact: { width: 30, height: 10 },
  preset: { width: 36, height: 27 },
});
// Medium matches the PlayStation 5 card a SAN PS5 theme draws at its usual scale (about 500 px wide).
const SIZE_FONT_PX = Object.freeze({ s: 12, m: 14, l: 17 });
// The tallest card, against its width: past it the description is cut.
const MAX_HEIGHT_RATIO = 1.1;
const TIERS = ['platinum', 'gold', 'silver', 'bronze'];

const DEFAULT_STRINGS = Object.freeze({ hint: '{key} to resume', progress: 'Game progress', rarity: '{percent} of players', or: 'or' });

// Page-pixel size of the card for a style and size, before the window's zoom.
function cardFrame(options) {
  const opts = options || readExpandOptions({});
  const frame = STYLE_FRAMES[opts.style] || STYLE_FRAMES.ps5;
  const fontSize = SIZE_FONT_PX[opts.size] || SIZE_FONT_PX.m;
  const accent = EXPAND_STYLE_ACCENTS[opts.style] || EXPAND_STYLE_ACCENTS.ps5;
  return { fontSize, width: Math.round(frame.width * fontSize), height: Math.round(frame.height * fontSize), accent };
}

/*
  The enlarged window keeps the popup's corner: a popup in the bottom half grows upwards, one on
  the right grows leftwards, a centred one stays centred. Always inside the work area.
*/
function expandedBounds(current, workArea, size) {
  const width = Math.min(Math.round(size.width), workArea.width);
  const height = Math.min(Math.round(size.height), workArea.height);
  const middleX = current.x + current.width / 2;
  const areaMiddleX = workArea.x + workArea.width / 2;
  let x;
  if (Math.abs(middleX - areaMiddleX) <= workArea.width * CENTRED_SHARE) x = Math.round(middleX - width / 2);
  else x = middleX < areaMiddleX ? current.x : current.x + current.width - width;
  const y = current.y + current.height / 2 < workArea.y + workArea.height / 2 ? current.y : current.y + current.height - height;
  const clamp = (value, low, span) => Math.max(low, Math.min(value, low + span));
  return { x: clamp(x, workArea.x, workArea.width - width), y: clamp(y, workArea.y, workArea.height - height), width, height };
}

/*
  The popup as it shows on screen: its window less the theme's transparent room, which may hang past
  the screen edge. `insets` in page pixels, null when the theme has not been measured.
*/
function visibleBounds(bounds, insets, zoom) {
  if (!insets) return bounds;
  const side = (name) => Math.round((Number(insets[name]) || 0) * zoom);
  const width = bounds.width - side('left') - side('right');
  const height = bounds.height - side('top') - side('bottom');
  return width > 0 && height > 0 ? { x: bounds.x + side('left'), y: bounds.y + side('top'), width, height } : bounds;
}

// Where the popup sat inside the enlarged window, in page pixels: the card grows out of it.
function popupRect(saved, bounds, zoom) {
  const z = zoom > 0 ? zoom : 1;
  return {
    x: (saved.x - bounds.x) / z,
    y: (saved.y - bounds.y) / z,
    width: saved.width / z,
    height: saved.height / z,
    fullWidth: bounds.width / z,
    fullHeight: bounds.height / z,
  };
}

// A picture the page can load: remote and data URLs as they are, a local path as a file URL.
function pictureUrl(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  if (/^(https?|file|data):/i.test(text)) return text;
  try {
    return pathToFileURL(text).href;
  } catch {
    return '';
  }
}

function rateText(rate) {
  const value = Number(rate);
  if (!Number.isFinite(value) || value <= 0 || value > 100) return '';
  return `${value < 10 ? value.toFixed(1) : Math.round(value)}%`;
}

// Unlocked out of total for the whole game, or null when either is unknown or impossible.
function gameProgressOf(unlocked, total) {
  if (unlocked === '' || unlocked == null || total === '' || total == null) return null;
  const done = Number(unlocked);
  const all = Number(total);
  if (!Number.isInteger(done) || !Number.isInteger(all) || all <= 0 || done < 0 || done > all) return null;
  return { unlocked: done, total: all, percent: Math.floor((done / all) * 100) };
}

// The keys of an accelerator as chips: "Ctrl+Shift+Tab" gives Ctrl, Shift, Tab; "Ctrl++" ends on +.
function keyChips(accelerator) {
  let text = String(accelerator || '').trim();
  if (!text) return [];
  if (text === '+') return ['+'];
  const plusKey = text.endsWith('++');
  if (plusKey) text = text.slice(0, -2);
  const names = text
    .split('+')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => (/^(CommandOrControl|CmdOrCtrl|Control)$/i.test(part) ? 'Ctrl' : part));
  return plusKey ? [...names, '+'] : names;
}

// The buttons of a controller combo as chips, named for the pad layout and the language.
function padChips(binding, layout, lang) {
  const buttons = controllerLabels.normalizeControllerBinding(binding, { allowSingle: true, maxButtons: 3 });
  if (!buttons || !buttons.length) return [];
  return buttons.map((button) => controllerLabels.buttonLabel(layout || 'auto', button, null, lang));
}

// The words around the key chips, from a template such as "{key} to resume".
function hintParts(template) {
  const text = String(template || DEFAULT_STRINGS.hint);
  const at = text.indexOf('{key}');
  if (at < 0) return { before: '', after: text.trim() };
  return { before: text.slice(0, at).trim(), after: text.slice(at + '{key}'.length).trim() };
}

// The card moves only when its option allows it and the system has not asked for less motion.
function motionAllowed(animation, reducedMotion) {
  return animation !== false && reducedMotion !== true;
}

function tierOf(p) {
  const tier = String(p.rarityTier || '').toLowerCase();
  if (TIERS.includes(tier)) return tier;
  return p.isPlatinum === true ? 'platinum' : '';
}

function keysOf(context, has) {
  const keys = (context.keys || []).filter(Boolean);
  const pad = (context.pad || []).filter(Boolean);
  if (!has('keys') || (!keys.length && !pad.length)) return null;
  const strings = { ...DEFAULT_STRINGS, ...context.strings };
  return { key: keys, pad, or: String(strings.or || ''), ...hintParts(strings.hint) };
}

function progressOf(p, strings, has) {
  const progress = has('progress') ? gameProgressOf(p.gameUnlocked, p.gameTotal) : null;
  if (!progress) return null;
  return { ...progress, label: String(strings.progress || ''), count: `${progress.unlocked} / ${progress.total}`, share: `${progress.percent}%` };
}

/*
  The trophy picture a SAN theme gave this tier (`window.__awSanTrophy`, set by sanEngine/host.js),
  resolved against the page; '' unless local, https or an inline image. Runs in the page too.
*/
function presetTrophyUrl(value, base) {
  let src = '';
  try {
    src = value ? new URL(String(value), base).href : '';
  } catch {
    return '';
  }
  return /^(file:|https:|data:image\/)/i.test(src) ? src : '';
}

/*
  What the card shows, from the payload the popup itself was given (notificationPagePayload).
  `context`: the card options, the key and pad chips, and the localized strings. A hidden
  achievement shows its description once unlocked, as every popup does; a locked one never.
*/
function cardDetails(payload, context) {
  const p = payload || {};
  const ctx = context || {};
  const options = ctx.options || readExpandOptions({});
  const has = (block) => options.blocks.includes(block);
  const strings = { ...DEFAULT_STRINGS, ...ctx.strings };
  const rate = has('rarity') ? rateText(p.unlockRate) : '';
  const locked = p.notificationType === 'progress';
  return {
    icon: pictureUrl(p.iconPath),
    gameIcon: pictureUrl(p.gameIconPath),
    game: String(p.gameName || ''),
    title: String(p.displayName || ''),
    desc: has('description') && !(locked && p.hidden === true) ? String(p.description || '') : '',
    tier: tierOf(p),
    rarity: rate ? String(strings.rarity).replace('{percent}', rate) : '',
    progress: progressOf(p, strings, has),
    keys: keysOf(ctx, has),
  };
}

// How the page draws the card: style, size, colours and motion.
function cardView(options, motion) {
  const opts = options || readExpandOptions({});
  const frame = cardFrame(opts);
  return {
    style: opts.style,
    fontSize: frame.fontSize,
    width: frame.width,
    maxHeight: Math.round(frame.width * MAX_HEIGHT_RATIO),
    accent: opts.accent,
    styleAccent: frame.accent,
    opacity: opts.opacity,
    presetTrophy: PRESET_TROPHY_STYLES.includes(opts.style),
    motion: motion === true,
  };
}

// In-page helpers shared by the scripts below; `window.__awCard` is the card's host element.
const PAGE_HELPERS = `
function awEl(tag,cls,text){var e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e;}
function awPic(cls,src){if(!src)return null;var i=awEl('img',cls);i.alt='';i.draggable=false;i.onerror=function(){i.remove();};i.src=src;return i;}
function awChips(box,names){names.forEach(function(n,i){if(i)box.appendChild(awEl('span','aw-x-plus','+'));box.appendChild(awEl('kbd','aw-x-chip',n));});}
function awPresetAccent(){
  var names=['--accent','--primarycolor','--accent-color','--color-accent'];
  var nodes=[document.documentElement,document.body].concat(Array.prototype.slice.call(document.body?document.body.querySelectorAll('*'):[],0,300));
  for(var i=0;i<nodes.length;i++){if(!nodes[i])continue;var cs=getComputedStyle(nodes[i]);
    for(var j=0;j<names.length;j++){var v=cs.getPropertyValue(names[j]).trim();if(v&&v.length<40)return v;}}
  return '';
}
function awStart(card,r){return 'translate('+r.x+'px,'+r.y+'px) scale('+(r.width/r.fullWidth)+','+(r.height/r.fullHeight)+')';}
`;

// The head (icon, game, trophy and title, rarity) and the description.
const PAGE_BUILD_HEAD = `
var awTrophyUrl=${presetTrophyUrl.toString()};
function awGlyph(v){var glyph=awEl('span','aw-x-glyph');glyph.setAttribute('aria-hidden','true');
  var src=v.presetTrophy?awTrophyUrl(window.__awSanTrophy,document.baseURI):'';if(!src)return glyph;
  var pic=awPic('aw-x-trophy',src);pic.onerror=function(){pic.replaceWith(glyph);};return pic;}
function awHead(d,inner,v){
  var head=awEl('div','aw-x-head');var icon=awPic('aw-x-icon',d.icon);if(icon)head.appendChild(icon);
  var text=awEl('div','aw-x-headtext');
  if(d.game){var g=awEl('div','aw-x-game');var gi=awPic('aw-x-gicon',d.gameIcon);if(gi)g.appendChild(gi);g.appendChild(awEl('span','aw-x-gname',d.game));text.appendChild(g);}
  var row=awEl('div','aw-x-titlerow');row.appendChild(awGlyph(v));row.appendChild(awEl('span','aw-x-title',d.title));text.appendChild(row);
  if(d.rarity)text.appendChild(awEl('div','aw-x-meta',d.rarity));
  head.appendChild(text);inner.appendChild(head);
  if(d.desc)inner.appendChild(awEl('div','aw-x-desc',d.desc));
}
`;

// The game's progress and the key hint.
const PAGE_BUILD_FOOT = `
function awFoot(d,inner){
  if(d.progress){var p=awEl('div','aw-x-progress');p.appendChild(awEl('div','aw-x-plabel',d.progress.label));
    var row=awEl('div','aw-x-prow');var pg=awPic('aw-x-pgicon',d.gameIcon);if(pg)row.appendChild(pg);
    var col=awEl('div','aw-x-pcol');if(d.game)col.appendChild(awEl('div','aw-x-pname',d.game));
    var bar=awEl('div','aw-x-bar');var fill=awEl('div','aw-x-fill');fill.style.setProperty('--aw-x-p',String(d.progress.percent/100));bar.appendChild(fill);col.appendChild(bar);
    var pct=awEl('div','aw-x-pct');pct.appendChild(awEl('span','aw-x-pcount',d.progress.count));pct.appendChild(awEl('span','aw-x-psep',' \\u00b7 '));
    pct.appendChild(awEl('span','aw-x-pshare',d.progress.share));row.appendChild(col);row.appendChild(pct);p.appendChild(row);inner.appendChild(p);}
  if(d.keys){var k=awEl('div','aw-x-keys');var pill=awEl('div','aw-x-pill');
    if(d.keys.before)pill.appendChild(awEl('span','aw-x-ktext',d.keys.before));
    awChips(pill,d.keys.key);if(d.keys.pad.length){if(d.keys.key.length)pill.appendChild(awEl('span','aw-x-or',d.keys.or));awChips(pill,d.keys.pad);}
    if(d.keys.after)pill.appendChild(awEl('span','aw-x-ktext',d.keys.after));k.appendChild(pill);inner.appendChild(k);}
}
`;

/*
  Builds the card in a shadow root, so neither a preset's CSS nor the card's leaks across, with
  textContent only: titles and descriptions come from games and emulators. Returns the height the
  card needs at its width, so the window grows to fit it.
*/
function cardScript(details, view) {
  return `(function(d,v,css){
  ${PAGE_HELPERS}${PAGE_BUILD_HEAD}${PAGE_BUILD_FOOT}
  var root=document.documentElement;var old=window.__awCard;if(old)old.remove();
  var host=document.createElement('aw-expand-card');host.id='aw-expand-card';host.setAttribute('role','status');
  var shadow=host.attachShadow({mode:'open'});var style=awEl('style');style.textContent=css;shadow.appendChild(style);
  var card=awEl('div','aw-x-card');card.dataset.style=v.style;card.dataset.phase='pre';card.dataset.motion=v.motion?'on':'off';
  if(d.tier)card.dataset.tier=d.tier;if(d.progress)card.dataset.progress='1';
  card.style.fontSize=v.fontSize+'px';card.style.setProperty('--aw-x-alpha',String(v.opacity/100));
  card.style.setProperty('--aw-x-accent',v.accent||(v.style==='preset'?awPresetAccent():'')||v.styleAccent);
  var inner=awEl('div','aw-x-inner');awHead(d,inner,v);awFoot(d,inner);card.appendChild(inner);shadow.appendChild(card);
  root.appendChild(host);root.classList.add('aw-expanded');window.__awCard=host;
  host.style.setProperty('--aw-x-w',v.width+'px');host.classList.add('aw-x-measure');
  var h=Math.ceil(card.getBoundingClientRect().height);
  host.classList.remove('aw-x-measure');
  return Math.min(h,v.maxHeight);
})(${JSON.stringify(details)},${JSON.stringify(view)},${JSON.stringify(CARD_CSS)});`;
}

/*
  Once the window has grown, the card starts over the popup's old place and grows to fill it.
  The start is set on the resize itself, before that frame paints, so the card never jumps.
*/
function growScript(rect, motion) {
  return `(function(r,motion){
  ${PAGE_HELPERS}
  var host=window.__awCard;if(!host)return;var card=host.shadowRoot.querySelector('.aw-x-card');
  var reduced=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(!motion||reduced){card.dataset.motion='off';card.dataset.phase='in';return;}
  var done=false;
  function go(){if(done)return;done=true;removeEventListener('resize',onResize);
    card.style.transition='none';card.style.transform=awStart(card,r);void card.offsetWidth;
    card.style.transition='';card.style.transform='';card.dataset.phase='in';}
  function onResize(){if(Math.abs(innerWidth-r.fullWidth)<=2)go();}
  if(Math.abs(innerWidth-r.fullWidth)<=2)go();else{addEventListener('resize',onResize);setTimeout(go,250);}
})(${JSON.stringify(rect)},${motion === true});`;
}

// The card shrinks back over the popup before the window does.
function shrinkScript(rect) {
  return `(function(r){
  ${PAGE_HELPERS}
  var host=window.__awCard;if(!host)return;var card=host.shadowRoot.querySelector('.aw-x-card');
  card.dataset.phase='out';card.style.transform=awStart(card,r);
})(${JSON.stringify(rect)});`;
}

// Freezes every animation but the card's, including ones the popup starts later (its exit).
const PAUSE_SCRIPT = `(function(){
  function ours(a){var host=window.__awCard;var t=a.effect&&a.effect.target;if(!host||!t)return false;
    return t===host||(t.getRootNode&&t.getRootNode().host===host);}
  function all(){try{return document.getAnimations?document.getAnimations():[];}catch(e){return [];}}
  function pause(){all().forEach(function(a){try{if(!ours(a))a.pause();}catch(e){}});}
  pause();clearInterval(window.__awExpandPause);window.__awExpandPause=setInterval(pause,100);
})();`;

const RESUME_SCRIPT = `(function(){
  clearInterval(window.__awExpandPause);window.__awExpandPause=0;
  var card=window.__awCard||document.getElementById('aw-expand-card');if(card)card.remove();window.__awCard=null;
  document.documentElement.classList.remove('aw-expanded');
  (document.getAnimations?document.getAnimations():[]).forEach(function(a){try{a.play();}catch(e){}});
})();`;

const noop = () => {};

/*
  The live part, one popup at a time. `deps`: globalShortcut and screen from Electron, the accelerator
  helpers, enabled(), hotkey(), options(), padChips(), strings(), reducedMotion() and log(). A close
  asked for while enlarged waits for the collapse (ipc.js and the window's catch-all set
  awCloseRequested instead of closing).
*/
function createNotificationExpander(deps) {
  let current = null;
  let pressedAt = 0;
  const options = () => (deps.options ? deps.options() : readExpandOptions({}));
  const strings = () => (deps.strings ? deps.strings() : DEFAULT_STRINGS);
  const reduced = () => (deps.reducedMotion ? deps.reducedMotion() === true : false);
  const log = deps.log || noop;

  function accelerators() {
    try {
      const accelerator = deps.toAccelerator(deps.hotkey());
      return [accelerator, ...deps.acceleratorAliases(accelerator)];
    } catch (err) {
      log(`[notif-expand] no usable key: ${err.message || err}`);
      return [];
    }
  }

  function onKey() {
    const now = Date.now();
    if (now - pressedAt < KEY_REPEAT_MS) return;
    pressedAt = now;
    toggle();
  }

  function registerKeys(state) {
    for (const accelerator of accelerators()) {
      try {
        if (deps.globalShortcut.register(accelerator, onKey)) state.keys.push(accelerator);
        else log(`[notif-expand] ${accelerator} is taken by another application`);
      } catch (err) {
        log(`[notif-expand] could not register ${accelerator}: ${err.message || err}`);
      }
    }
  }

  // `preview`: the card options of a Settings preview, which enlarges the popup on its own; `insets`: see visibleBounds.
  function attach(win, payload, preview, insets = null) {
    release();
    const enabled = deps.enabled();
    if ((!enabled && !preview) || !win || win.isDestroyed()) return;
    current = { win, payload, insets, keys: [], expanded: false, saved: null, limit: null, styled: false, preview: preview || null, timer: null };
    if (enabled) {
      registerKeys(current);
      log(`[notif-expand] popup shown, ${current.keys.length ? `${current.keys.join(', ')} ready` : 'no key registered'}`);
    }
    win.once('closed', () => {
      if (current && current.win === win) release();
    });
    if (preview) {
      const state = current;
      state.timer = setTimeout(() => {
        if (current === state && !state.expanded && !win.isDestroyed()) expand();
      }, PREVIEW_DELAY_MS);
    }
  }

  function release() {
    if (!current) return;
    // Put back an enlarged popup first, so its deferred close still happens.
    collapse({ instant: true });
    clearTimeout(current.limit);
    clearTimeout(current.timer);
    for (const accelerator of current.keys) {
      try {
        deps.globalShortcut.unregister(accelerator);
      } catch {}
    }
    current = null;
  }

  function toggle() {
    log(`[notif-expand] asked for, ${current && !current.win.isDestroyed() ? 'popup on screen' : 'no popup on screen'}`);
    if (!current || current.win.isDestroyed() || current.collapsing) return;
    if (current.expanded) collapse();
    else expand();
  }

  function detailsFor(state, opts) {
    return cardDetails(state.payload, { options: opts, keys: keyChips(deps.hotkey()), pad: deps.padChips ? deps.padChips() : [], strings: strings() });
  }

  function expand() {
    const state = current;
    const { win } = state;
    const contents = win.webContents;
    const opts = state.preview ? readExpandOptions(state.preview) : options();
    state.motion = motionAllowed(opts.animation, reduced());
    state.expanded = true;
    win.awExpanded = true;
    state.saved = win.getBounds();
    const zoom = contents.getZoomFactor() || 1;
    const area = deps.screen.getDisplayMatching(state.saved).workArea;
    const shown = visibleBounds(state.saved, state.insets, zoom);
    const view = cardView(opts, state.motion);
    const styled = state.styled ? Promise.resolve() : contents.insertCSS(HOST_CSS);
    state.styled = true;
    styled
      // Put back before the styles landed: the card must not be drawn after the resume ran.
      .then(() => (state.expanded && !win.isDestroyed() ? contents.executeJavaScript(PAUSE_SCRIPT + cardScript(detailsFor(state, opts), view)) : null))
      .then((measured) => {
        const height = Number(measured) > 0 ? Number(measured) : cardFrame(opts).height;
        const bounds = expandedBounds(shown, area, { width: view.width * zoom, height: height * zoom });
        state.rect = popupRect(shown, bounds, zoom);
        if (!state.expanded || win.isDestroyed()) return null;
        win.setBounds(bounds, false);
        return contents.executeJavaScript(growScript(state.rect, state.motion));
      })
      .catch((err) => log(`[notif-expand] could not enlarge the popup: ${err.message || err}`));
    state.limit = setTimeout(collapse, state.preview ? PREVIEW_LIMIT_MS : EXPAND_LIMIT_MS);
  }

  // Animated back into the popup unless `instant` (a popup being replaced or closed) or no motion.
  function collapse({ instant = false } = {}) {
    const state = current;
    if (!state || !state.expanded) return;
    clearTimeout(state.limit);
    state.expanded = false;
    const { win } = state;
    if (win.isDestroyed()) {
      win.awExpanded = false;
      return;
    }
    if (instant || !state.motion || !state.rect) {
      restore(state);
      return;
    }
    state.collapsing = true;
    win.webContents.executeJavaScript(shrinkScript(state.rect)).catch(noop);
    setTimeout(() => {
      state.collapsing = false;
      if (!win.isDestroyed()) restore(state);
    }, COLLAPSE_MS);
  }

  function restore(state) {
    const { win } = state;
    win.awExpanded = false;
    win.setBounds(state.saved, false);
    win.webContents.executeJavaScript(RESUME_SCRIPT).catch(noop);
    if (win.awCloseRequested) {
      win.awCloseRequested = false;
      setTimeout(() => {
        if (!win.isDestroyed()) win.close();
      }, EXIT_TAIL_MS);
    }
  }

  return { attach, toggle, release };
}

module.exports = {
  createNotificationExpander,
  STYLE_FRAMES,
  EXPAND_LIMIT_MS,
  PREVIEW_LIMIT_MS,
  PREVIEW_DELAY_MS,
  EXIT_TAIL_MS,
  COLLAPSE_MS,
  cardFrame,
  cardView,
  expandedBounds,
  visibleBounds,
  popupRect,
  pictureUrl,
  presetTrophyUrl,
  gameProgressOf,
  keyChips,
  padChips,
  hintParts,
  motionAllowed,
  cardDetails,
  cardScript,
  growScript,
  shrinkScript,
  PAUSE_SCRIPT,
  RESUME_SCRIPT,
};
