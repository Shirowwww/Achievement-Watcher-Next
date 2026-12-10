'use strict';

/*
  Clair Obscur: Expedition 33 under RUNE: the save keeps [LUMIERE] locked beside the [Lumiere] the game
  asked for. The locked twin made the unlocked one read as new on every read, and the late-unlock rule
  then announced it again at each file change. Replayed on a real save file, parser and baseline.
*/

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { crc32 } = require('crc');

const monitor = require('../monitor.js');
const track = require('../track.js');
const { createReadMemory, isObservedLateUnlock } = require('../util/lateUnlock.js');
const { buildSchemaIndex, findSchemaAchievement, buildPreviousAchievementIndex, foldOntoSchema } = require('../util/achievementIndex.js');

const TIME_TRESHOLD = 10;
const T0 = 1_900_000_000;
const SCHEMA = [{ name: 'LUMIERE' }, { name: 'INK' }, { name: 'OVERCHARGE' }, { name: 'ENCOUNTER' }];

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-save-twins-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

// A RUNE achievements.ini: every schema name in Steam's case, plus the sections the game spelled its way.
function runeIni(unlocked, strays) {
  const section = (name, time) => [`[${name}]`, `Achieved=${time ? 1 : 0}`, 'CurProgress=0', 'MaxProgress=0', `UnlockTime=${time || 0}`, ''];
  const lines = SCHEMA.flatMap(({ name }) => section(name, unlocked[name]));
  for (const [name, time] of Object.entries(strays)) lines.push(...section(name, time));
  return lines.join('\r\n');
}

// One read of the save as the loop in watchdog.js makes it; returns what popped.
function makeWatchdog(file) {
  const memory = createReadMemory();
  return async function read(readAt) {
    const cache = await track.load('1903340');
    const schemaIndex = buildSchemaIndex(SCHEMA);
    const previousIndex = buildPreviousAchievementIndex(cache);
    const achievements = foldOntoSchema(await monitor.parse(file), schemaIndex);
    const previousRead = memory.previous(file);
    memory.remember(file, readAt, achievements.filter((a) => !a.Achieved).map((a) => (findSchemaAchievement(schemaIndex, a) || {}).name));
    const popped = [];
    for (const entry of achievements) {
      const ach = findSchemaAchievement(schemaIndex, entry);
      if (!ach || !entry.Achieved || (previousIndex.get(ach.name) || {}).Achieved) continue;
      const elapsed = readAt - entry.UnlockTime;
      const inTime = elapsed >= 0 && elapsed <= TIME_TRESHOLD;
      if (inTime || isObservedLateUnlock(previousRead, ach.name, entry.UnlockTime, readAt)) popped.push(ach.name);
    }
    await track.save('1903340', achievements);
    return popped;
  };
}

test('an achievement the save spells twice notifies once after a relock, never again on later writes', async (t) => {
  const dir = tempDir(t);
  track.setCacheDir(path.join(dir, 'baseline'));
  fs.mkdirSync(path.join(dir, 'baseline'));
  const file = path.join(dir, 'achievements.ini');
  // A baseline written before the fix, holding both spellings, then relocked from the app.
  await track.save('1903340', [
    { name: 'LUMIERE', Achieved: false, UnlockTime: 0 },
    { name: 'INK', Achieved: false, UnlockTime: 0 },
    { name: 'OVERCHARGE', Achieved: false, UnlockTime: 0 },
    { name: 'ENCOUNTER', Achieved: false, UnlockTime: 0 },
    { name: 'Ink', Achieved: true, UnlockTime: T0 - 5000 },
  ]);
  assert.equal(await track.relock('1903340', ['INK', 'OVERCHARGE']), 3);
  const read = makeWatchdog(file);

  fs.writeFileSync(file, runeIni({ OVERCHARGE: T0 - 2 }, { Ink: T0 - 2 }));
  assert.deepEqual((await read(T0)).sort(), ['INK', 'OVERCHARGE']);

  fs.writeFileSync(file, runeIni({ OVERCHARGE: T0 - 2, ENCOUNTER: T0 + 34 }, { Ink: T0 - 2 }));
  assert.deepEqual(await read(T0 + 36), ['ENCOUNTER'], 'the twin is already unlocked, not a late unlock');

  fs.writeFileSync(file, runeIni({ OVERCHARGE: T0 - 2, ENCOUNTER: T0 + 34 }, { Ink: T0 - 2, Lumiere: T0 + 544 }));
  assert.deepEqual(await read(T0 + 546), ['LUMIERE']);

  const baseline = await track.load('1903340');
  assert.deepEqual(baseline.map((entry) => entry.name).sort(), ['ENCOUNTER', 'INK', 'LUMIERE', 'OVERCHARGE'], 'one entry each, under the schema name');
});

test('twins fold onto the schema name whatever their spelling: case, spaces or crc', () => {
  const schemaIndex = buildSchemaIndex([{ name: 'Alpha' }, { name: 'Beta' }], { includeCrc: true });
  const folded = foldOntoSchema(
    [
      { name: 'ALPHA', Achieved: false, UnlockTime: 0 },
      { name: ' alpha ', Achieved: true, UnlockTime: 300 },
      { name: '1', crc: [crc32('Alpha').toString(16)], Achieved: true, UnlockTime: 200 },
      { name: 'Beta', Achieved: false, CurProgress: 2 },
      { name: 'BETA', Achieved: false, CurProgress: 5 },
      { name: 'Gone', Achieved: true, UnlockTime: 100 },
    ],
    schemaIndex
  );
  assert.deepEqual(folded, [
    { name: 'Alpha', Achieved: true, UnlockTime: 200 },
    { name: 'Beta', Achieved: false, CurProgress: 5 },
    { name: 'Gone', Achieved: true, UnlockTime: 100 },
  ]);
});

test('the baseline is read like the schema: any spelling, the unlocked twin first', () => {
  const index = buildPreviousAchievementIndex([
    { name: 'LUMIERE', Achieved: false },
    { name: 'Lumiere', Achieved: true, UnlockTime: 5 },
  ]);
  assert.equal(index.get('lumiere').UnlockTime, 5);
  assert.equal(index.get(' LUMIERE').Achieved, true);
});

test('watchdog.js folds the read onto the schema before the seed, the late-unlock memory and the diff', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'watchdog.js'), 'utf8');
  const fold = source.indexOf('achievements = foldOntoSchema(achievements, schemaIndex);');
  assert.ok(fold > 0);
  assert.ok(fold < source.indexOf('const preUnlocked = achievements.filter('));
  assert.ok(fold < source.indexOf('previousSaveReads.remember('));
  assert.match(source, /let previous = previousIndex\.get\(ach\.name\) \|\|/);
  assert.doesNotMatch(source, /previousIndex\.byName/);
});
