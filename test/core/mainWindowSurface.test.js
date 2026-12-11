'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { stayQuiet, surface } = require('../../app/electron/mainWindowSurface.js');

const init = fs.readFileSync(path.join(__dirname, '../../app/electron/init.js'), 'utf8');

function fakeWindow({ visible, minimized = false }) {
  const calls = [];
  return {
    calls,
    isVisible: () => visible,
    isMinimized: () => minimized,
    show: () => calls.push('show'),
    showInactive: () => calls.push('showInactive'),
    focus: () => calls.push('focus'),
    restore: () => calls.push('restore'),
  };
}

test('a toast click while a game runs shows the window without focusing it', () => {
  const inactive = stayQuiet({ fromNotification: true, gameRunning: true });
  const win = fakeWindow({ visible: false, minimized: true });
  assert.equal(surface(win, { inactive }), true);
  assert.deepEqual(win.calls, ['showInactive']);
});

test('a toast click on an already visible window while a game runs touches nothing', () => {
  const win = fakeWindow({ visible: true });
  surface(win, { inactive: stayQuiet({ fromNotification: true, gameRunning: true }) });
  assert.deepEqual(win.calls, []);
});

test('with no game running the window is shown and focused as before', () => {
  const inactive = stayQuiet({ fromNotification: true, gameRunning: false });
  const win = fakeWindow({ visible: false, minimized: true });
  surface(win, { inactive });
  assert.deepEqual(win.calls, ['restore', 'show', 'focus']);
});

test('a deliberate open (tray, second launch) keeps focusing during a game', () => {
  assert.equal(stayQuiet({ fromNotification: false, gameRunning: true }), false);
  assert.equal(stayQuiet({ fromNotification: true, gameRunning: null }), false);
});

test('toast activation paths decide quietness from the running game and still send open-game', () => {
  assert.match(init, /onClick: \(target\) => openMainWindowForNotification\(target\)/);
  assert.match(init, /function openMainWindowForNotification\(target\) \{[\s\S]{0,260}?createMainWindow\(\);\s*openGameFromLaunchArgs\(target\);/);
  assert.match(init, /const toast = parseToastActivation\(argv\);\s*mainWindowShowInactive = mainWindowSurface\.stayQuiet\(\{ fromNotification: !!toast, gameRunning: isGameRunning\(\) \}\);[\s\S]{0,200}?openGameFromLaunchArgs\(toast \|\| args\)/);
  assert.match(init, /stayQuiet\(\{ fromNotification: !!startupToast, gameRunning: isGameRunning\(\) \}\);\s*parseArgs\(startupArgs\)/);
  assert.match(init, /if \(inactive\) MainWin\.showInactive\(\);/);
});
