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

// Design size of the enlarged card, in page pixels (the window's zoom applies on top).
const CARD_SIZE = Object.freeze({ width: 600, height: 280 });
const EXPAND_LIMIT_MS = 60 * 1000;
// Room for the popup's own exit once it resumes, when it asked to close while enlarged.
const EXIT_TAIL_MS = 1200;
// A popup within this share of the work area's middle stays centred on it when it grows.
const CENTRED_SHARE = 0.1;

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

// What the card shows, from the payload the popup itself was given (notificationPagePayload).
function cardDetails(payload, hint) {
  const p = payload || {};
  const grade = String(p.rarityGrade || '').trim();
  const rate = rateText(p.unlockRate);
  return {
    icon: pictureUrl(p.iconPath),
    gameIcon: pictureUrl(p.gameIconPath),
    game: String(p.gameName || ''),
    grade: [grade, rate].filter(Boolean).join(' \u00b7 '),
    title: String(p.displayName || ''),
    desc: String(p.description || ''),
    hint: String(hint || ''),
  };
}

const CARD_CSS = `
html.aw-expanded > body { visibility: hidden !important; }
#aw-expand-card { position: fixed; inset: 0; z-index: 2147483647; box-sizing: border-box; display: flex;
  align-items: center; gap: 22px; padding: 22px 26px; border-radius: 14px; background: rgba(18, 20, 26, 0.96);
  border: 1px solid rgba(255, 255, 255, 0.12); color: #f2f4f8; overflow: hidden;
  font: 15px/1.35 "Segoe UI", system-ui, "Noto Sans", sans-serif; text-align: start; }
#aw-expand-card .aw-x-icon { flex: none; width: 132px; height: 132px; border-radius: 10px; object-fit: cover; }
#aw-expand-card .aw-x-body { min-width: 0; flex: 1; display: flex; flex-direction: column; gap: 6px; }
#aw-expand-card .aw-x-game { display: flex; align-items: center; gap: 8px; font-size: 13px; color: #aab2c0; }
#aw-expand-card .aw-x-game img { width: 20px; height: 20px; border-radius: 4px; object-fit: cover; }
#aw-expand-card .aw-x-game span, #aw-expand-card .aw-x-title { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#aw-expand-card .aw-x-grade { font-size: 12px; letter-spacing: 0.06em; text-transform: uppercase; color: #d9c27a; }
#aw-expand-card .aw-x-title { font-size: 22px; font-weight: 600; }
#aw-expand-card .aw-x-desc { color: #d3d8e2; display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden; }
#aw-expand-card .aw-x-hint { margin-top: 6px; font-size: 12px; color: #8d95a3; }
`;

// Builds the card with textContent only: titles and descriptions come from games and emulators.
function cardScript(details) {
  return `(function(d){
  var old=document.getElementById('aw-expand-card');if(old)old.remove();
  function el(tag,cls,text){var e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e;}
  function pic(cls,src){if(!src)return null;var i=el('img',cls);i.alt='';i.onerror=function(){i.remove();};i.src=src;return i;}
  var card=el('div');card.id='aw-expand-card';card.setAttribute('role','status');
  var icon=pic('aw-x-icon',d.icon);if(icon)card.appendChild(icon);
  var body=el('div','aw-x-body');
  if(d.game){var g=el('div','aw-x-game');var gi=pic('',d.gameIcon);if(gi)g.appendChild(gi);g.appendChild(el('span','',d.game));body.appendChild(g);}
  if(d.grade)body.appendChild(el('div','aw-x-grade',d.grade));
  body.appendChild(el('div','aw-x-title',d.title));
  if(d.desc)body.appendChild(el('div','aw-x-desc',d.desc));
  if(d.hint)body.appendChild(el('div','aw-x-hint',d.hint));
  card.appendChild(body);document.documentElement.appendChild(card);
  document.documentElement.classList.add('aw-expanded');
})(${JSON.stringify(details)});`;
}

// Freezes every animation, including ones the popup starts later (its exit), until resumed.
const PAUSE_SCRIPT = `(function(){
  function all(){try{return document.getAnimations?document.getAnimations():[];}catch(e){return [];}}
  function pause(){all().forEach(function(a){try{a.pause();}catch(e){}});}
  pause();clearInterval(window.__awExpandPause);window.__awExpandPause=setInterval(pause,100);
})();`;

const RESUME_SCRIPT = `(function(){
  clearInterval(window.__awExpandPause);window.__awExpandPause=0;
  var card=document.getElementById('aw-expand-card');if(card)card.remove();
  document.documentElement.classList.remove('aw-expanded');
  (document.getAnimations?document.getAnimations():[]).forEach(function(a){try{a.play();}catch(e){}});
})();`;

// A held key repeats: presses closer than this are one press.
const KEY_REPEAT_MS = 250;

/*
  The live part, one popup at a time. `deps`: globalShortcut and screen from Electron, the accelerator
  helpers, and enabled(), hotkey(), hint(), log(). A close asked for while enlarged waits for the
  collapse (ipc.js and the window's catch-all set awCloseRequested instead of closing).
*/
function createNotificationExpander(deps) {
  let current = null;
  let pressedAt = 0;

  function accelerators() {
    try {
      const accelerator = deps.toAccelerator(deps.hotkey());
      return [accelerator, ...deps.acceleratorAliases(accelerator)];
    } catch (err) {
      deps.log(`[notif-expand] no usable key: ${err.message || err}`);
      return [];
    }
  }

  function onKey() {
    const now = Date.now();
    if (now - pressedAt < KEY_REPEAT_MS) return;
    pressedAt = now;
    toggle();
  }

  function attach(win, payload) {
    release();
    if (!deps.enabled() || !win || win.isDestroyed()) return;
    current = { win, payload, keys: [], expanded: false, saved: null, limit: null, styled: false };
    for (const accelerator of accelerators()) {
      try {
        if (deps.globalShortcut.register(accelerator, onKey)) current.keys.push(accelerator);
        else deps.log(`[notif-expand] ${accelerator} is taken by another application`);
      } catch (err) {
        deps.log(`[notif-expand] could not register ${accelerator}: ${err.message || err}`);
      }
    }
    win.once('closed', () => {
      if (current && current.win === win) release();
    });
  }

  function release() {
    if (!current) return;
    // Put back an enlarged popup first, so its deferred close still happens.
    collapse();
    clearTimeout(current.limit);
    for (const accelerator of current.keys) {
      try {
        deps.globalShortcut.unregister(accelerator);
      } catch {}
    }
    current = null;
  }

  function toggle() {
    if (!current || current.win.isDestroyed()) return;
    if (current.expanded) collapse();
    else expand();
  }

  function expand() {
    const state = current;
    const { win } = state;
    const contents = win.webContents;
    state.expanded = true;
    win.awExpanded = true;
    state.saved = win.getBounds();
    const zoom = contents.getZoomFactor() || 1;
    const area = deps.screen.getDisplayMatching(state.saved).workArea;
    const bounds = expandedBounds(state.saved, area, { width: CARD_SIZE.width * zoom, height: CARD_SIZE.height * zoom });
    const styled = state.styled ? Promise.resolve() : contents.insertCSS(CARD_CSS);
    state.styled = true;
    styled
      .then(() => contents.executeJavaScript(PAUSE_SCRIPT + cardScript(cardDetails(state.payload, deps.hint()))))
      .then(() => {
        if (state.expanded && !win.isDestroyed()) win.setBounds(bounds, false);
      })
      .catch((err) => deps.log(`[notif-expand] could not enlarge the popup: ${err.message || err}`));
    state.limit = setTimeout(collapse, EXPAND_LIMIT_MS);
  }

  function collapse() {
    const state = current;
    if (!state || !state.expanded) return;
    clearTimeout(state.limit);
    state.expanded = false;
    const { win } = state;
    win.awExpanded = false;
    if (win.isDestroyed()) return;
    win.setBounds(state.saved, false);
    win.webContents.executeJavaScript(RESUME_SCRIPT).catch(() => {});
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
  CARD_SIZE,
  EXPAND_LIMIT_MS,
  EXIT_TAIL_MS,
  expandedBounds,
  pictureUrl,
  cardDetails,
  CARD_CSS,
  cardScript,
  PAUSE_SCRIPT,
  RESUME_SCRIPT,
};
