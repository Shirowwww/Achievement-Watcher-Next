'use strict';

// The Epic emulator (NemirtingasEpicEmu) keeps its counters in a stats.json beside achievements.json,
// and only games-infos-datas says which achievement each one belongs to and at what value.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');

const steam = require('../../app/parser/steam.js');
const { saveState } = require('../../app/parser/saveState.js');
const { saveFileFor, SAVE_ROOTS, watchOptions } = require('../../app/parser/emuSaveRoots.js');
const { fetchEpicProgressSchema, findProgressSchema } = require('../../app/parser/statProgress.js');

const EPIC_ID = '890d9cf396d04922a1559333df419fed';
const goal = (name, stat, max) => ({ name, progress: { min_val: 0, max_val: max, value: { operation: 'statvalue', operand1: stat } } });

function saveFolder(files) {
  const dir = makeTempDir('aw-epic-stats-');
  for (const [name, content] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), JSON.stringify(content));
  return dir;
}

const read = async (dir, schema) => saveState(await steam.getAchievementsFromFile(dir), { source: 'epic', schema });

test('an unlocked achievement and its counter are one entry, and a locked one shows its progress', async () => {
  const dir = saveFolder({
    'achievements.json': [{ AchievementId: 'ACH_1', UnlockTime: 1700000000 }],
    'stats.json': [{ StatId: 'STAT_1', Value: 5 }, { StatId: 'STAT_2', Value: 3 }],
  });

  const entries = await read(dir, [goal('ACH_1', 'STAT_1', 5), goal('ACH_2', 'STAT_2', 10)]);

  const byName = Object.fromEntries(entries.map((entry) => [entry.name, entry.state]));
  assert.deepEqual(Object.keys(byName).sort(), ['ACH_1', 'ACH_2']);
  assert.equal(entries.length, 2);
  assert.equal(byName.ACH_1.Achieved, true);
  assert.equal(byName.ACH_1.UnlockTime, 1700000000);
  assert.equal(byName.ACH_2.Achieved, false);
  assert.equal(Number(byName.ACH_2.CurProgress), 3);
  assert.equal(Number(byName.ACH_2.MaxProgress), 10);
});

test('a folder with counters and no unlock yet is read, its counters never taken for achievements', async () => {
  const dir = saveFolder({ 'stats.json': [{ StatId: 'STAT_2', Value: 3 }] });

  assert.deepEqual((await read(dir, [])).map((entry) => entry.name), []);
  assert.deepEqual((await read(dir, [goal('ACH_2', 'STAT_2', 10)])).map((entry) => entry.name), ['ACH_2']);
});

test("another program's stats.json beside a save adds nothing", async () => {
  const dir = saveFolder({ 'achievements.json': { ACH_1: { earned: true, earned_time: 1700000000 } }, 'stats.json': { kills: 4 } });

  const entries = await read(dir, []);

  assert.deepEqual(entries.map((entry) => entry.name), ['ACH_1']);
});

test('a counter written by the Epic emulator is read through the save beside it', () => {
  const row = SAVE_ROOTS.find((entry) => entry.dir.includes('NemirtingasEpicEmu'));
  const file = path.resolve('user', EPIC_ID, 'stats.json');

  assert.equal(saveFileFor(file, watchOptions(row.watch)), path.resolve('user', EPIC_ID, 'achievements.json'));
});

test('the goals of an Epic game come from games-infos-datas and are kept for the Watchdog', async () => {
  const cacheDir = makeTempDir('aw-epic-goals-');
  const asked = [];
  const getJson = async (url) => {
    asked.push(url);
    if (url.endsWith('/epic-games-index.json')) return [{ Name: 'Shadow', Namespace: 'ns1', ApplicationId: EPIC_ID }];
    return [
      { AchievementId: 'ACH_1', StatsThresholds: [{ Name: 'STAT_1', Threshold: 5 }] },
      { AchievementId: 'ACH_TWO_STATS', StatsThresholds: [{ Name: 'A', Threshold: 1 }, { Name: 'B', Threshold: 2 }] },
      { AchievementId: 'ACH_PLAIN', StatsThresholds: [] },
    ];
  };

  const schema = await fetchEpicProgressSchema(EPIC_ID, { cacheDir, getJson });

  assert.deepEqual(schema, [goal('ACH_1', 'STAT_1', 5)]);
  assert.match(asked[1], new RegExp(`/epic/ns1/${EPIC_ID}/achievements/achievements_db\\.json$`));
  assert.deepEqual(findProgressSchema({ appid: EPIC_ID, cacheDir }).schema, schema);
});

test('a game the index does not list is not asked for again, and an odd id is never asked for', async () => {
  const cacheDir = makeTempDir('aw-epic-goals-');
  let asked = 0;
  const getJson = async () => {
    asked += 1;
    return [{ Name: 'Other', Namespace: 'ns1', ApplicationId: 'other' }];
  };

  assert.deepEqual(await fetchEpicProgressSchema(EPIC_ID, { cacheDir, getJson }), []);
  assert.deepEqual(await fetchEpicProgressSchema(EPIC_ID, { cacheDir, getJson }), []);
  assert.deepEqual(await fetchEpicProgressSchema('../x', { cacheDir, getJson }), []);
  assert.equal(asked, 1);
});

test("the goals Epic's own answer carries are used without asking the community copy", async () => {
  const cacheDir = makeTempDir('aw-epic-goals-');
  const getJson = async () => assert.fail('not asked for');
  const list = [
    { name: 'ACH_1', StatsThresholds: [{ name: 'STAT_1', threshold: 5 }] },
    { name: 'ACH_2', StatsThresholds: { STAT_2: 40 } },
    { name: 'ACH_PLAIN' },
  ];
  const schema = await fetchEpicProgressSchema(EPIC_ID, { cacheDir, getJson, list });
  assert.deepEqual(schema, [goal('ACH_1', 'STAT_1', 5), goal('ACH_2', 'STAT_2', 40)]);
});
