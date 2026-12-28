'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (file) => fs.readFileSync(path.join(__dirname, '../../app', file), 'utf8');

test('the main window waits for the renderer to say the theme is on the page before it shows', () => {
  const main = read('electron/init.js');
  const renderer = read('app.js');
  assert.match(renderer, /ipcRenderer\.send\('theme-applied'\)/);
  assert.match(main, /ipcMain\.on\('theme-applied'/);
  const gate = main.slice(main.indexOf('const isReady = ['), main.indexOf("showMainWindow('ready')"));
  assert.ok(gate.includes("'theme-applied'"), 'the theme answer is one of the conditions of the ready gate');
  assert.ok(gate.includes('THEME_WAIT_MS'), 'and it is capped, so a theme that never answers cannot hide the window');
});

test('a manual unlock repaints the page and then filters it again with the typed search', () => {
  const renderer = read('app.js');
  const game = read('ui/game.js');
  assert.match(game, /window\.applyAchievementSearch = /);
  assert.match(renderer, /restoreAchievementSorts\(\);\s*window\.applyAchievementSearch\?\.\(\);/);
});

test('a library refresh keeps the open game page and paints it again when the scan ends', () => {
  assert.match(read('ui/refresh.js'), /window\.keepGamePageOpen\(open\)/);
  // Behind a background scan (#269) the repaint waits for that scan.
  const renderer = read('app.js');
  assert.match(renderer, /if \(!revalidating\) reopenKeptGamePage\(\);/);
  assert.match(renderer, /if \(!rescan\) reopenKeptGamePage\(\);/);
});

test('a library refresh keeps the typed library search and filters the new tiles by it', () => {
  const renderer = read('app.js');
  assert.doesNotMatch(renderer, /\$\('#search-bar input\[type=search\]'\)\.val\(''\)/, 'a load no longer empties the search');
  assert.match(renderer, /\$\('#search-bar input\[type=search\]'\)\.trigger\('keyup'\);\s*(\/\/[^\n]*\s*)?if \(!revalidating\) reopenKeptGamePage\(\);/);
});
