'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const appDir = path.join(__dirname, '..', '..', 'app');
const htmlParser = require(path.join(appDir, 'node_modules', 'node-html-parser'));
const document = htmlParser.parse(fs.readFileSync(path.join(appDir, 'view', 'app.html'), 'utf8'));
const { rendererSource } = require('../helpers/rendererSource.js');
// app.js and the ui/*.js scripts share one global scope, so the renderer's source is all of them.
const appSource = rendererSource();
const settingsSource = fs.readFileSync(path.join(appDir, 'ui', 'settings.js'), 'utf8');
// The main process is init.js plus the other electron/*.js files that register handlers.
const { mainProcessSource } = require('../helpers/mainProcessSource.js');
const initSource = mainProcessSource();

function functionBody(source, signature) {
  const start = source.indexOf(signature);
  assert.ok(start >= 0, `${signature} must exist`);
  const next = source.indexOf('\n}\n', start);
  return source.slice(start, next + 3);
}

test('preset, position, sound and scale all inherit the global choice by default', () => {
  for (const id of ['preset', 'position', 'sound', 'scale']) {
    const select = document.querySelector(`#game-notification-${id}`);
    assert.equal(select.querySelector('option').getAttribute('value'), '', id);
  }
  const handler = appSource.slice(appSource.indexOf("$('#game-notifications').on('change', 'select'"));
  assert.match(handler.slice(0, handler.indexOf('\n    });')), /invoke\('game-preset:set', \{ appid, settings \}\)/);
});

test('the game panel always saves its notification on/off choice with the others', () => {
  const start = appSource.indexOf('function gameNotificationSettingsFromPanel()');
  const source = appSource.slice(start, appSource.indexOf('\n}\n', start) + 2);
  const gamePreset = require('../../app/util/gamePreset.js');
  const read = (values) => {
    const $ = (selector) => ({ val: () => values[selector.replace('#game-notification-', '')], attr: () => null });
    return new Function('$', 'gameNotificationPreset', `${source}; return gameNotificationSettingsFromPanel();`)($, gamePreset);
  };
  assert.equal(read({ shown: 'off' }).muted, true);
  // Left out, a save would keep the stored value and "on" could never be chosen again.
  assert.equal(read({ shown: 'on' }).muted, false);
});

test('all game tests reuse the existing tester with the selection currently in the panel', () => {
  const preview = functionBody(appSource, 'async function testGameNotification(appid, kind, button)');
  assert.match(preview, /settings = gameNotificationSettingsFromPanel\(\)/, 'unsaved values win for a preview');
  assert.doesNotMatch(preview, /manualUnlock|achievementReset|\.achievement\s*=/, 'tests do not mutate achievement state');
  // Before Settings was ever opened, the configured global sound is still inherited.
  assert.match(settingsSource, /const globalSound = settingsReady[\s\S]*cfgOverlay\.randomSound === true[\s\S]*cfgOverlay\.notificationSound/);
});

test('live unlocks use the per-game override, which follows a preset rename or delete', () => {
  const enqueue = functionBody(initSource, 'async function enqueueNotificationFromArgs(args)');
  assert.match(enqueue, /const gameSettings = gamePreset\.getSettings\(args\.appid\)/);
  assert.match(enqueue, /gameSound: gameSettings\.sound/);
  assert.match(initSource, /gamePreset\.renamePreset\(from, to\)/);
  assert.match(initSource, /gamePreset\.removePreset\(safe\)/);
});

test('the Game settings checkbox turns this game notifications off through the main process store', () => {
  assert.match(appSource, /ipcRenderer\.invoke\('game-preset:notifications', \{ appid: String\(appid\), enabled: menuItem\.checked \}\)/);
  const handler = initSource.slice(initSource.indexOf("ipcMain.handle('game-preset:notifications'"));
  assert.match(handler.slice(0, 300), /gamePreset\.setNotificationsEnabled\(request\.appid, request\.enabled !== false\)/);
});
