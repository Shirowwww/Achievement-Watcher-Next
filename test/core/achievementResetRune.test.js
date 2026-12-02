'use strict';

/*
  A RUNE achievements.ini is relocked in place, never deleted (#246). Some RUNE games only record
  unlocks while the list is filled in; deleting the file empties it and brings that fault back.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const appDir = path.join(__dirname, '..', '..', 'app');
const targets = require(path.join(appDir, 'util', 'achievementResetTargets.js'));
const manualUnlock = require(path.join(appDir, 'parser', 'manualUnlock.js'));
const achievementReset = require(path.join(appDir, 'parser', 'achievementReset.js'));

const RUNE_DIR = 'C:\\Users\\Public\\Documents\\Steam\\RUNE\\3287520';

test('a RUNE achievements.ini is relocked, a CODEX one or one with no folder is still deleted', () => {
  assert.equal(targets.resetActionFor('achievements.ini', 'RUNE', RUNE_DIR), targets.ACTION.RELOCK_INI);
  assert.equal(targets.resetActionFor('Achievements.ini', '', '/home/u/pfx/drive_c/users/Public/Documents/Steam/RUNE/3287520'), targets.ACTION.RELOCK_INI);
  assert.equal(targets.resetActionFor('achievements.ini', 'CODEX', 'C:\\Users\\Public\\Documents\\Steam\\CODEX\\1'), targets.ACTION.DELETE);
  assert.equal(targets.resetActionFor('achievements.ini'), targets.ACTION.DELETE);
  assert.equal(targets.resetActionFor('stats.ini', 'RUNE', RUNE_DIR), targets.ACTION.DELETE, 'counters hold no list');
});

test('a reset keeps every RUNE section and its index, locked, and a restore brings the unlock back', (t) => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-rune-reset-'));
  t.after(() => fs.rmSync(profile, { recursive: true, force: true }));
  achievementReset.setUserDataPath(profile);
  manualUnlock.setUserDataPath(profile);
  const dir = path.join(profile, 'Public', 'Documents', 'Steam', 'RUNE', '3287520');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'achievements.ini');
  const before =
    '[00_ALL_MASTER]\r\nAchieved=0\r\nCurProgress=0\r\nMaxProgress=0\r\nUnlockTime=0\r\n\r\n' +
    '[01_URAKAZE]\r\nAchieved=1\r\nCurProgress=0\r\nMaxProgress=0\r\nUnlockTime=1764600000\r\n\r\n' +
    '[SteamAchievements]\r\n00000=00_ALL_MASTER\r\n00001=01_URAKAZE\r\nCount=2\r\n';
  fs.writeFileSync(file, before);

  const game = { appid: '3287520', name: 'NINJA GAIDEN 2 Black', source: 'RUNE', dataPaths: [{ source: 'RUNE', path: dir }] };
  const plan = achievementReset.plan(game);
  assert.deepEqual(plan.files.map((entry) => entry.action), [targets.ACTION.RELOCK_INI]);
  const result = achievementReset.run(plan);
  assert.deepEqual(result.errors, []);
  assert.equal(fs.readFileSync(file, 'utf8'), before.replace('Achieved=1', 'Achieved=0').replace('UnlockTime=1764600000', 'UnlockTime=0'));

  achievementReset.restore('3287520', result.backupId);
  assert.equal(fs.readFileSync(file, 'utf8'), before);
});
