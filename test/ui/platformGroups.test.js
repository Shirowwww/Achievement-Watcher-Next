'use strict';

// The platform filter and the stats panel group games by platform (#228: three "Steam" rows).

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const { platformGroupOf } = require(path.join(__dirname, '..', '..', 'app', 'util', 'platformGroups.js'));

test('a label is never shared by two keys', () => {
  const kinds = ['steam', 'steam-owned', 'empty', 'ubisoft-empty', 'playstation-empty', 'xbox-empty', 'gog', 'epic', 'ubisoft', 'ea', 'socialclub',
    'playstation', 'xbox', 'retroachievements', 'pcport', 'something-new', ''];
  const sources = ['', 'RPCS3 Emulator', 'ShadPS4 Emulator', 'KytyPS5 Emulator', 'Xenia Emulator', 'Xbox 360 Recomp', 'PS4 Recomp', 'PC Port', 'RecompLauncher'];
  const keysByLabel = new Map();
  for (const kind of kinds) {
    for (const source of sources) {
      const group = platformGroupOf(kind, source);
      if (!keysByLabel.has(group.label)) keysByLabel.set(group.label, new Set());
      keysByLabel.get(group.label).add(group.key);
    }
  }
  for (const [label, keys] of keysByLabel) assert.equal(keys.size, 1, `${label}: ${[...keys].join(', ')}`);
});

test('a game without achievements joins its own platform, or PC when it has none', () => {
  assert.equal(platformGroupOf('ubisoft-empty', '').key, 'ubisoft');
  assert.equal(platformGroupOf('xbox-empty', '').key, 'xbox');
  assert.equal(platformGroupOf('playstation-empty', '').key, 'playstation');
  assert.deepEqual(platformGroupOf('empty', 'Unconfigured'), { key: 'pc', label: 'PC', img: 'Unconfigured' });
});

test('owned and emulated Steam games share one Steam row, and consoles split by console', () => {
  assert.equal(platformGroupOf('steam-owned', 'Steam (owned)').key, 'steam');
  assert.equal(platformGroupOf('steam', 'GBE Fork').key, 'steam');
  assert.equal(platformGroupOf('playstation', 'ShadPS4 Emulator').key, 'playstation-4');
  assert.equal(platformGroupOf('xbox', 'Xenia Emulator').label, 'Xbox 360');
});

test('recompilations and PC ports share one platform, apart from the emulators of their console', () => {
  for (const [kind, source] of [
    ['xbox', 'Xbox 360 Recomp'],
    ['playstation', 'PS3 Recomp'],
    ['playstation', 'PS4 Recomp'],
    ['playstation', 'PS5 Recomp'],
    ['pcport', 'PC Port'],
    ['pcport', 'RecompLauncher'],
    ['empty', 'Xbox 360 Recomp'],
  ]) {
    assert.equal(platformGroupOf(kind, source).key, 'recomp', `${kind} ${source}`);
  }
  assert.equal(platformGroupOf('xbox', 'Xenia Emulator').key, 'xbox-360');
  assert.equal(platformGroupOf('playstation', 'RPCS3 Emulator').key, 'playstation-3');
  assert.equal(platformGroupOf('playstation', 'ShadPS4 Emulator').key, 'playstation-4');
  assert.equal(platformGroupOf('xbox', 'Xbox 360 Profile').key, 'xbox-360');
});

test('the recompilation platform, mixing consoles, wears a neutral icon rather than one console logo', () => {
  assert.equal(platformGroupOf('pcport', 'RecompLauncher').img, 'ports.svg');
  assert.equal(platformGroupOf('xbox', 'Xbox 360 Recomp').img, 'ports.svg');
});

test('the recompilation platform takes its translated name when one is given', () => {
  assert.equal(platformGroupOf('pcport', 'PC Port').label, 'Recompiled ports (recomp)');
  const french = (key) => (key === 'settings.source.groupRecomp' ? 'Portages recompilés (recomp)' : '');
  assert.equal(platformGroupOf('xbox', 'Xbox 360 Recomp', { localeText: french }).label, 'Portages recompilés (recomp)');
  assert.equal(platformGroupOf('steam', 'GBE Fork', { localeText: french }).label, 'Steam');
});

test('a platform filter remembered under the old PC Port key keeps filtering', () => {
  const { normalizePlatformFilter } = require(path.join(__dirname, '..', '..', 'app', 'util', 'libraryFilter.js'));
  assert.equal(normalizePlatformFilter('pcport'), 'recomp');
  assert.equal(normalizePlatformFilter('xbox-360'), 'xbox-360');
});
