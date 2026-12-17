'use strict';

/*
  An index row seeded from Steam's launch list alone can name start_protected_game.exe, the Easy
  Anti-Cheat starter every EAC game ships (#193). By name, any of them would open a session for that
  row: the name is shared, so the process must come from the row's own install.
*/

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { buildBinaryIndex } = require('../playtime/seed.js');
const { gameMatchesForProcess } = require('../playtime/monitor.js');

const noneIgnored = () => false;
const EAC = 'start_protected_game.exe';

function drive(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-eac-row-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const file = (...parts) => {
    const full = path.join(root, ...parts);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, 'MZ');
    return full;
  };
  return { root, file };
}

function matches(index, filepath, options = {}) {
  return gameMatchesForProcess(index, EAC, filepath, { isIgnored: noneIgnored, exePathFor: () => '', installDirFor: () => '', ...options }).map((game) => game.appid);
}

test("another game's start_protected_game.exe does not open a session for a row seeded with that name", (t) => {
  const { file } = drive(t);
  const index = buildBinaryIndex([{ appid: '3010850', name: 'Gears of War: E-Day', binary: EAC, source: 'Goldberg' }]);

  assert.deepEqual(matches(index, file('ELDEN RING', 'Game', EAC)), []);
});

test("the row's own game folder still answers to it", (t) => {
  const { file } = drive(t);
  const index = buildBinaryIndex([{ appid: '3010850', name: 'Gears of War: E-Day', binary: EAC, source: 'Goldberg' }]);

  assert.deepEqual(matches(index, file('Gears of War E Day', EAC)), ['3010850']);
});

test('a row that recorded where its bootstrapper is claims only that install', (t) => {
  const { file } = drive(t);
  const own = file('Gears of War E Day', EAC);
  const index = buildBinaryIndex([{ appid: '3010850', name: 'Gears of War: E-Day', binary: EAC, exePath: own, source: 'Goldberg' }]);

  assert.deepEqual(matches(index, own), ['3010850']);
  assert.deepEqual(matches(index, file('Some Other Game', EAC)), []);
});
