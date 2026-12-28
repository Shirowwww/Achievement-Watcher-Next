'use strict';

// A per-game choice of the right-click menu that cannot be saved is reported (app/app.js).

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { lift } = require('../helpers/liftSource');

const appJs = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'app.js'), 'utf8');
const between = (from, to) => {
  const start = appJs.indexOf(from);
  assert.notEqual(start, -1, from);
  return appJs.slice(start, appJs.indexOf(to, start));
};
const t = (key) => key;

test('a menu choice whose file stays locked is reported, and one that is saved is not', () => {
  const shown = [];
  const { saveGameChoice } = lift(appJs, ['saveGameChoice'], {
    t,
    debug: { error() {} },
    remote: { getCurrentWindow() {}, dialog: { showMessageBoxSync: (_window, box) => shown.push([box.title, box.message, box.detail]) } },
  });
  assert.equal(saveGameChoice('Emulator source', () => {}), true);
  assert.deepEqual(shown, []);
  assert.equal(saveGameChoice('Emulator source', () => { throw new Error('EBUSY'); }), false);
  assert.deepEqual(shown, [['Emulator source', 'nothing-changed-files-locked', 'Error: EBUSY']]);
});

test('no per-game choice of the right-click menu is saved without that report', () => {
  const menu = between("$('#game-list').on('contextmenu.awLibrary'", '          menu.popup({');
  const saves = menu.split('\n').filter((line) => /(?:emulatorSourceOverride|appidOverride|schemaLanguage)\.set\(|progressMute\.toggle\(/.test(line));
  assert.equal(saves.length, 5);
  for (const line of saves) assert.match(line, /saveGameChoice\(/);
});
