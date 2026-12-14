'use strict';

/*
  #293: the SteamFix folder the library scan resolves (FreeTP\UserData in the game folder) is watched
  for its Achievements.ini, also inside a games folder added in Settings, and a section SteamFix
  appends is announced once.
*/

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const monitor = require('../monitor.js');
const track = require('../track.js');
const { buildSchemaIndex, findSchemaAchievement, buildPreviousAchievementIndex, foldOntoSchema } = require('../util/achievementIndex.js');

const APPID = '4121170';
const T0 = 1_900_000_000;
const TIME_TRESHOLD = 10;
const SCHEMA = [{ name: 'SURVIVOR' }, { name: 'OUT_OF_SIGHT' }, { name: 'TEXTER' }, { name: 'ENDING' }];

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-steamfix-watch-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

// The reporter's Scratch Creek layout (SteamFix 3.0.3.1): CRLF, two blank lines between sections.
const steamFixIni = (unlocks) => unlocks.map(([name, time]) => `[${name}]\r\ntime = ${time}\r\n`).join('\r\n\r\n');

test('the scan\'s SteamFix folder is watched alone for Achievements.ini, under its appid', async (t) => {
  const library = tempDir(t);
  const save = path.join(library, 'Fears to Fathom - Scratch Creek', 'FreeTP', 'UserData');
  const userDirFile = path.join(library, 'userdir.db');
  fs.writeFileSync(userDirFile, JSON.stringify([{ path: library, enabled: true }]));

  const folders = await monitor.getFolders(userDirFile, {}, [{ dir: save, appid: APPID, source: 'SteamFix' }], []);
  const watched = folders.filter((entry) => path.resolve(entry.dir) === path.resolve(save));
  assert.equal(watched.length, 1, `a games folder added in Settings names no appid for it (got: ${JSON.stringify(folders.map((entry) => entry.dir))})`);
  assert.equal(watched[0].options.appid, APPID);
  assert.equal(watched[0].options.recursive, false);
  assert.deepEqual(watched[0].options.file, ['Achievements.ini']);
});

test('a section SteamFix appends is announced once, the ones already there never', async (t) => {
  const dir = tempDir(t);
  track.setCacheDir(path.join(dir, 'baseline'));
  fs.mkdirSync(path.join(dir, 'baseline'));
  const file = path.join(dir, 'Achievements.ini');
  const schemaIndex = buildSchemaIndex(SCHEMA);
  const read = async (readAt) => {
    const previousIndex = buildPreviousAchievementIndex(await track.load(APPID));
    const achievements = foldOntoSchema(await monitor.parse(file), schemaIndex);
    const popped = [];
    for (const entry of achievements) {
      const ach = findSchemaAchievement(schemaIndex, entry);
      if (!ach || !entry.Achieved || (previousIndex.get(ach.name) || {}).Achieved) continue;
      const elapsed = readAt - entry.UnlockTime;
      if (elapsed >= 0 && elapsed <= TIME_TRESHOLD) popped.push(ach.name);
    }
    await track.save(APPID, achievements);
    return popped;
  };

  fs.writeFileSync(file, steamFixIni([['SURVIVOR', T0 - 5000], ['OUT_OF_SIGHT', T0 - 4000], ['TEXTER', T0 - 3000]]));
  assert.deepEqual(await read(T0), [], 'old unlocks are the baseline');

  fs.writeFileSync(file, steamFixIni([['SURVIVOR', T0 - 5000], ['OUT_OF_SIGHT', T0 - 4000], ['TEXTER', T0 - 3000], ['ENDING', T0 + 40]]));
  assert.deepEqual(await read(T0 + 42), ['ENDING']);
  assert.deepEqual(await read(T0 + 43), [], 'a second read of the same file stays silent');

  const parsed = await monitor.parse(file);
  assert.deepEqual(parsed.find((entry) => entry.name === 'ENDING'), { name: 'ENDING', Achieved: true, CurProgress: 0, UnlockTime: T0 + 40, MaxProgress: 0 });
});
