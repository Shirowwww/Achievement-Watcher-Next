'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'ui', 'controller.js'), 'utf8');

/*
  Making the library tile the unit of pad navigation fixed directional movement, but it also put the
  play and Game Health buttons out of reach: A on a tile opens the game, and every documented
  shortcut was already taken. The triggers were the one pair of inputs the app never read, so both
  actions could be added without any existing binding changing meaning.
*/

test('the triggers are bound to the two tile controls the grid no longer selects', () => {
  assert.match(source, /LT: 6, RT: 7/, 'the triggers must be in the button map');
  assert.match(source, /repeat\('rt', pressed\(gamepad, BUTTON\.RT\), \(\) => tileAction\('\.play-button'\)\)/);
  assert.match(source, /repeat\('lt', pressed\(gamepad, BUTTON\.LT\), \(\) => tileAction\('\.config-button'\)\)/);
});

test('a trigger does nothing unless a library tile is selected', () => {
  const body = source.slice(source.indexOf('function tileAction'), source.indexOf('function focusSearch'));
  assert.match(body, /closest\?\.\('#game-list \.game-box'\)/, 'it must resolve the tile from the selection');
  assert.match(body, /if \(!tile\) return;/, 'outside the library the triggers must be inert');
});
