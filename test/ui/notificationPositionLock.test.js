'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const root = path.join(__dirname, '..', '..');
const init = fs.readFileSync(path.join(root, 'app', 'electron', 'init.js'), 'utf8');

test('a popup is placed on its saved display, else the cursor one, against the whole screen', () => {
  const start = init.indexOf('function notificationPlacementArea(');
  const source = init.slice(start, init.indexOf('\n}\n', start) + 2);
  const display = (x) => ({ bounds: { x, y: 0, width: 1920, height: 1080 }, workArea: { x, y: 0, width: 1920, height: 1040 } });
  const screen = {
    getDisplayNearestPoint: (point) => display(point.x >= 1920 ? 1920 : 0),
    getCursorScreenPoint: () => ({ x: 10, y: 10 }),
    getPrimaryDisplay: () => display(0),
  };
  const area = new Function('require', `${source}; return notificationPlacementArea;`)(() => ({ screen }));
  assert.deepEqual(area({ x: 2000, y: 100 }), display(1920).bounds);
  assert.deepEqual(area(), display(0).bounds, 'full bounds, so a bottom anchor reaches the screen edge');
});

test('a saved per-game or global anchor is what places the popup', () => {
  assert.match(init, /const savedGameAnchor = gamePositionAppid \? gamePreset\.getSettings\(gamePositionAppid\)\.customPosition : null/);
  assert.match(init, /notificationPlacementArea\(customAnchor\)/);
});

test('Windows repositioning persists on move and real custom popups keep exact bounds', () => {
  assert.match(init, /const reposition = data\.reposition === true/);
  assert.match(init, /focusable: reposition/);
  assert.match(init, /if \(reposition\) \{[\s\S]*?setIgnoreMouseEvents\(false\)[\s\S]*?setFocusable\(true\)/);
  assert.match(init, /insertCSS\([\s\S]*?#aw-notification-reposition-drag[\s\S]*?-webkit-app-region: drag/);
  assert.match(init, /getElementById\('aw-notification-reposition-drag'\)/);
  assert.match(init, /notif\.on\('move',[\s\S]*?setTimeout\(persistNotificationPosition, 80\)/);
  assert.match(init, /notif\.on\('close',[\s\S]*?persistNotificationPosition\(\)/);
  assert.match(init, /notif\.on\('will-move',[\s\S]*?event\.preventDefault\(\)[\s\S]*?setBounds\(lockedCustomBounds, false\)/);
  assert.match(init, /notif\.on\('show',[\s\S]*?setBounds\(lockedCustomBounds, false\)/);
  assert.match(init, /notif\.on\('move',[\s\S]*?getBounds\(\)[\s\S]*?setBounds\(lockedCustomBounds, false\)/);
  assert.doesNotMatch(init, /notif\.on\('moved'/);
  assert.match(init, /const gameAppid = String\(data\.repositionGameAppid \|\| ''\)/);
  assert.match(init, /if \(!gameAppid\) \{[\s\S]*?writeOverlayBounds\(notificationPlacement\.anchorPatch\(readOverlayBounds\(\), data\.repositionAnchor, customPosition\)\)/);
  assert.match(init, /settings\.customPosition = customPosition[\s\S]*?gamePreset\.setSettings\(gameAppid, settings\)/);
});
