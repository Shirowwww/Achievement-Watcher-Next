'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const root = path.join(__dirname, '..', '..');
const appUi = fs.readFileSync(path.join(root, 'app', 'app.js'), 'utf8');
const parser = fs.readFileSync(path.join(root, 'app', 'parser', 'achievements.js'), 'utf8');

test('a selected rescan limits discovery while preserving unrelated tiles and keeps a distinct cache key', () => {
  assert.match(parser, /scope: scanScope\.cacheValue\(scanScope\.normalizeScanScope\(option\.scanScope\)\)/);
  assert.match(parser, /if \(scope\) \{[\s\S]*scope\.libraryDirs[\s\S]*return roots;/);
  assert.match(appUi, /!gameTouchesScanScope\(game, activeScanScope\)/);
});
