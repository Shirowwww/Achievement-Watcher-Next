'use strict';

// Issue #272: the mouse Back button goes back one step on the game page, and a long list keeps its
// way back pinned at the top.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const appDir = path.join(__dirname, '..', '..', 'app');
const { mouseBackAction, isEchoOfLastPress, ECHO_MS } = require(path.join(appDir, 'util', 'mouseBack.js'));
const read = (...parts) => fs.readFileSync(path.join(appDir, ...parts), 'utf8');

test('Back on the list goes to the overview when its button is shown, else to the library', () => {
  assert.equal(mouseBackAction({ gamePageOpen: true, overviewButtonShown: true }), 'overview');
  assert.equal(mouseBackAction({ gamePageOpen: true, overviewButtonShown: false }), 'library');
});

test('Back does nothing in the library or while a dialog or the onboarding is open', () => {
  assert.equal(mouseBackAction({ gamePageOpen: false }), null);
  assert.equal(mouseBackAction(), null);
  assert.equal(mouseBackAction({ gamePageOpen: true, overviewButtonShown: true, dialogOpen: true }), null);
  assert.equal(mouseBackAction({ gamePageOpen: true, onboardingOpen: true }), null);
  // Game Health opens over Settings: Back must not close Settings under it.
  assert.equal(mouseBackAction({ settingsOpen: true, dialogOpen: true }), null);
});

test('Settings, which covers the game page, closes before the page moves', () => {
  assert.equal(mouseBackAction({ settingsOpen: true, gamePageOpen: true, overviewButtonShown: true }), 'settings');
});

test('one press delivered as a mouseup and as an app command counts once', () => {
  const last = { source: 'mouse', at: 1000 };
  assert.equal(isEchoOfLastPress(last, 'app-command', 1000 + ECHO_MS - 1), true);
  assert.equal(isEchoOfLastPress(last, 'app-command', 1000 + ECHO_MS), false, 'a later press is a new press');
  assert.equal(isEchoOfLastPress(last, 'mouse', 1100), false, 'two clicks of the same button are two presses');
  assert.equal(isEchoOfLastPress(null, 'mouse', 1100), false);
});

test('the game page routes both Back sources through the page buttons, and the main window forwards the command', () => {
  const game = read('ui', 'game.js');
  assert.match(game, /ipcRenderer\.on\('mouse-back', \(\) => goBackOneStep\('app-command'\)\)/);
  assert.match(game, /if \(e\.which === 4\) \{\s*goBackOneStep\('mouse'\);/);
  assert.match(game, /settings: '#btn-settings-cancel', overview: '#btn-overview', library: '#btn-previous'/);
  assert.match(read('electron', 'init.js'), /command === 'browser-backward'[^\n]*webContents\.send\('mouse-back'\)/);
});

test('the header action row holds the way back and is what pins', () => {
  const html = read('view', 'app.html');
  const row = html.slice(html.indexOf('<div class="game-actions">'), html.indexOf('<div id="game-overview"'));
  assert.ok(row.includes('id="btn-overview"') && row.includes('id="btn-previous"'), 'both back buttons are in the row');
  assert.ok(html.indexOf('ui/gameHeaderPin.js') > 0, 'the pin script is loaded');
  const css = read('resources', 'css', 'app.css');
  assert.match(css, /#achievement \.wrapper > \.header \{\s*position: sticky;\s*top: var\(--game-header-lift\);/);
});
