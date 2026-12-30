'use strict';

/*
  A save exported by Playnite or PowerShell starts with a UTF-8 BOM. JSON.parse rejects it, so the
  whole game fell back to the few achievements found elsewhere (57 saved, 3 shown).
*/

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const steam = require('../../app/parser/steam.js');
const goldberg = require('../../app/parser/goldberg.js');
const { readSiblingStats } = require('../../app/parser/emuSave.js');

test('achievements.json with a BOM is still read', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-bom-'));
  try {
    const body = JSON.stringify({ Boss_01: { earned: true, earned_time: 1785365760 } });
    fs.writeFileSync(path.join(dir, 'achievements.json'), String.fromCharCode(0xfeff) + body);
    const result = await steam.getAchievementsFromFile(dir);
    assert.deepEqual(Object.keys(result), ['Boss_01']);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// PowerShell's Out-File and Notepad's "Unicode" write UTF-16: the same save then showed 0 unlocks.
test('a save written as UTF-16 is still read, with its counters', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-utf16-'));
  const utf16 = (text) => Buffer.from(`\ufeff${text}`, 'utf16le');
  try {
    fs.writeFileSync(path.join(dir, 'achievements.json'), utf16(JSON.stringify({ Boss_01: { earned: true, earned_time: 1785365760 } })));
    assert.deepEqual(Object.keys(await steam.getAchievementsFromFile(dir)), ['Boss_01']);
    fs.writeFileSync(path.join(dir, 'achievements.ini'), utf16('[Boss_02]\r\nAchieved=1\r\nUnlockTime=1785365760\r\n'));
    fs.writeFileSync(path.join(dir, 'stats.ini'), utf16('[Stats]\r\nkills=12\r\n'));
    assert.equal((await steam.getAchievementsFromFile(dir)).Boss_02.Achieved, '1');
    assert.deepEqual(readSiblingStats(dir), { kills: 12 });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a UTF-16 save weighs its unlocks, so an empty folder does not take its place', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-utf16-weight-'));
  const folder = path.join(root, '480');
  try {
    fs.mkdirSync(folder);
    fs.writeFileSync(path.join(folder, 'achievements.json'), Buffer.from(`\ufeff${JSON.stringify({ Boss_01: { earned: true } })}`, 'utf16le'));
    assert.equal(steam.goldbergSaveWeight(folder), 1);
    assert.equal(goldberg.inspectSaveState('480', [{ type: 'gbe', root }], null, { userDataRoot: null }).earned, 1, 'Game Health counts it too');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
