'use strict';

/*
  A rename drives the art search of a game whose art comes from a name: "Ocarina of Times - Longshot"
  renamed "Ocarina of Times" was still searched as the folder name. The window has no harness, so
  these read the shipped functions; the scan side is tested in test/parsers/knownPorts.test.js.
*/
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'app.js'), 'utf8');
const slice = (from, to) => {
  const start = source.indexOf(from);
  const end = source.indexOf(to, start + 1);
  assert.ok(start !== -1 && end > start, `${from} moved - update these markers`);
  return source.slice(start, end);
};

test('a library cover is asked under the rename first, then the game name', () => {
  const recover = slice('async function recoverLibraryCover', '/*\n  Emulators and PC ports');
  assert.match(recover, /const searchTitle = artSearchTitle\(game\);/);
  // A "none" remembered under the old name must not answer the new one.
  assert.match(recover, /const key = `\$\{orientation\}:\$\{identity\}\$\{searchTitle !== \(game\.name \|\| ''\)/);
  const first = recover.indexOf('askGrid(searchTitle)');
  const fallback = recover.indexOf("askGrid(game.name || '')");
  assert.ok(first !== -1 && fallback > first, 'the rename first, the own name after');
  // Between the two, the English title of a list read in the player's language (#266).
  assert.match(slice('function artSearchTitle', '\n}\n'), /gameTitle\.customTitle\(game\) \|\| english \|\| \(game && game\.name\)/);
});

test('a rename searches a name-searched game art once, and a sort title never does', () => {
  const rename = slice('function renameGame', '\n}\n');
  assert.match(rename, /if \(store === gameTitle\.setCustomTitle\) refreshRenamedGameArt\(game\)/);
  const refresh = slice('async function refreshRenamedGameArt', '\n}\n');
  assert.match(refresh, /if \(!title \|\| !\(game\.unconfigured \|\| game\.manual\)\) return;/, 'only games whose art came from a name');
  assert.match(refresh, /invoke\('get-images-for-game', \{ name: title,/);
  assert.match(refresh, /scheduleLibraryCover\(game,/, 'the tile is repainted');
});

test('the right-click checks share one folder listing and count a picked platform', () => {
  const menu = slice('const emulatorSourceForced = emulatorSourceOverride.get(appid);', 'const ubisoftTools =');
  assert.match(menu, /contextMenuListings\.beginScope\(\);/);
  assert.match(menu, /finally \{\s*contextMenuListings\.endScope\(\);/);
  assert.match(menu, /system: rawSystem \|\| platformChoiceFor\(ctxGame\),/);
});
