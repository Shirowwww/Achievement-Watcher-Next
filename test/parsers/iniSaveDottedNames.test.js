'use strict';

/*
  Portal 2 names every achievement with a dot (ACH.WAKE_UP). The ini parser reads a dot in a section
  header as nesting, so the whole CODEX-style save became one unknown "ACH" entry and showed 0%.
*/

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');

const ini = require('../../app/util/ini.js');
const steam = require('../../app/parser/steam.js');
const { readSaveFile } = require('../../app/parser/emuSave.js');

const SAVE = [
  '[SteamAchievements]',
  '00000=ACH.WAKE_UP',
  'Count=1',
  '',
  '[ACH.WAKE_UP]',
  'Achieved=1',
  'UnlockTime=1700000000',
  '',
  '[jp.konami.masterduel.ach.001]',
  'Achieved=1',
  'UnlockTime=1700000001',
  '',
  '[ACH_PLAIN]',
  'Achieved=1',
  'UnlockTime=1700000002',
  '',
].join('\r\n');

function saveFolder() {
  const dir = makeTempDir('aw-dotted-');
  fs.writeFileSync(path.join(dir, 'achievements.ini'), SAVE);
  return dir;
}

const EXPECTED = ['ACH.WAKE_UP', 'ACH_PLAIN', 'jp.konami.masterduel.ach.001'];

test('the library reads an achievement whose name holds a dot', async () => {
  const entries = await steam.getAchievementsFromFile(saveFolder());

  assert.deepEqual(Object.keys(entries).sort(), EXPECTED);
  assert.equal(entries['ACH.WAKE_UP'].Achieved, '1');
  assert.equal(entries['ACH.WAKE_UP'].UnlockTime, '1700000000');
});

test('the Watchdog reads the same names from the same file', async () => {
  const entries = await readSaveFile(path.join(saveFolder(), 'achievements.ini'));

  assert.deepEqual(Object.keys(entries).sort(), EXPECTED);
});

test('a file saved with a byte order mark keeps its first section', async () => {
  for (const first of ['ACH_1', 'ACH.ONE']) {
    const dir = makeTempDir('aw-ini-bom-');
    fs.writeFileSync(path.join(dir, 'achievements.ini'), `\ufeff[${first}]\r\nAchieved=1\r\n`);

    const entries = await steam.getAchievementsFromFile(dir);

    assert.equal(entries[first] && entries[first].Achieved, '1');
  }
  assert.deepEqual({ ...ini.parse('\ufeff[general]\nusername=Ann').general }, { username: 'Ann' });
});
