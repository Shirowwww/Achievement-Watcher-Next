'use strict';

/*
  RUNE's achievements.ini seeded from the schema (#246). Some RUNE games read the list back before
  they unlock anything; while it is empty RUNE answers "unknown achievement", the game never calls
  SetAchievement and nothing is recorded. One locked section per API name, plus the index, is enough.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const runeSeed = require('../../app/parser/runeSeed.js');
const emuSave = require('../../app/parser/emuSave.js');
const { saveState } = require('../../app/parser/saveState.js');
const { buildAchievementSchemaIndex, findAchievementInSchema } = require('../../app/parser/achievementSchemaIndex.js');
const { buildSchemaIndex, findSchemaAchievement } = require('../../watchdog/util/achievementIndex.js');
const monitor = require('../../watchdog/monitor.js');
const { SCHEMA_NAMES, runeIni } = require('../helpers/runeCaseMismatch.js');

const EMPTY = '[SteamAchievements]\r\nCount=0\r\n';

function runeDir(appid = '3287520') {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-rune-seed-'));
  const dir = path.join(root, 'Steam', 'RUNE', appid);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

test('an empty RUNE list gets one locked section per API name and an index that counts them', () => {
  const { text, added } = runeSeed.seedText(EMPTY, ['00_ALL_MASTER', '01_URAKAZE']);
  assert.deepEqual(added, ['00_ALL_MASTER', '01_URAKAZE']);
  assert.equal(
    text,
    '[00_ALL_MASTER]\r\nAchieved=0\r\nCurProgress=0\r\nMaxProgress=0\r\nUnlockTime=0\r\n\r\n' +
      '[01_URAKAZE]\r\nAchieved=0\r\nCurProgress=0\r\nMaxProgress=0\r\nUnlockTime=0\r\n\r\n' +
      '[SteamAchievements]\r\n00000=00_ALL_MASTER\r\n00001=01_URAKAZE\r\nCount=2\r\n'
  );
});

test('sections RUNE already wrote are kept as they are, and the index lists them first', () => {
  const unlocked = '[01_URAKAZE]\nAchieved=1\nCurProgress=0\nMaxProgress=0\nUnlockTime=1764600000\n\n[SteamAchievements]\n00000=01_URAKAZE\nCount=1\n';
  const { text, added } = runeSeed.seedText(unlocked, ['00_ALL_MASTER', '01_urakaze', '02_HAYABUSA']);
  assert.deepEqual(added, ['00_ALL_MASTER', '02_HAYABUSA'], 'an API name already there in another case is the same achievement');
  assert.ok(text.startsWith('[01_URAKAZE]\nAchieved=1\nCurProgress=0\nMaxProgress=0\nUnlockTime=1764600000\n'), 'the unlock RUNE wrote must survive');
  assert.ok(text.endsWith('[SteamAchievements]\n00000=01_URAKAZE\n00001=00_ALL_MASTER\n00002=02_HAYABUSA\nCount=3\n'));
  assert.equal(text.match(/\[SteamAchievements\]/g).length, 1);
});

test('a list that is already complete is left byte for byte', () => {
  const once = runeSeed.seedText(EMPTY, ['A', 'B']).text;
  const again = runeSeed.seedText(once, ['A', 'B']);
  assert.deepEqual(again.added, []);
  assert.equal(again.text, once);
});

test('the seeded file reads back as every achievement locked', async () => {
  const dir = runeDir();
  const file = path.join(dir, 'achievements.ini');
  fs.writeFileSync(file, EMPTY);
  const result = runeSeed.seed({ dir, names: ['00_ALL_MASTER', '01_URAKAZE', ''] });
  assert.equal(result.file, file);
  assert.deepEqual(result.added, ['00_ALL_MASTER', '01_URAKAZE']);
  assert.equal(runeSeed.listedCount(dir), 2);
  const entries = await emuSave.readSaveFile(file);
  assert.deepEqual(Object.keys(entries).sort(), ['00_ALL_MASTER', '01_URAKAZE'], 'the index section is not an achievement');
  for (const entry of Object.values(entries)) assert.equal(emuSave.normalizeSaveEntry(entry).Achieved, false);
});

test('a RUNE folder with no achievements.ini yet is seeded too, and nothing is written without names', () => {
  const dir = runeDir();
  assert.equal(runeSeed.listedCount(dir), 0, 'a folder RUNE created with no list counts as an empty list');
  assert.deepEqual(runeSeed.seed({ dir, names: [] }).added, []);
  assert.equal(fs.existsSync(path.join(dir, 'achievements.ini')), false);
  runeSeed.seed({ dir, names: ['A'] });
  assert.equal(runeSeed.listedCount(dir), 1);
});

test('a list saved with a BOM or in UTF-16 is counted like the seed reads it', () => {
  const dir = runeDir();
  const file = path.join(dir, 'achievements.ini');
  fs.writeFileSync(file, Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from('[A]\r\nAchieved=0\r\n[SteamAchievements]\r\n00000=A\r\nCount=1\r\n')]));
  assert.equal(runeSeed.listedCount(dir), 1);
  fs.writeFileSync(file, Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('[A]\r\n[B]\r\n', 'utf16le')]));
  assert.equal(runeSeed.listedCount(dir), 2);
});

test('a name that would break the ini is left out', () => {
  const { added } = runeSeed.seedText(EMPTY, ['A\r\n[SteamAchievements]', 'B]C', 'OK']);
  assert.deepEqual(added, ['OK']);
});

test('the file name RUNE used is kept, whatever its case', () => {
  const dir = runeDir();
  fs.writeFileSync(path.join(dir, 'Achievements.ini'), EMPTY);
  const result = runeSeed.seed({ dir, names: ['A'] });
  assert.equal(path.basename(result.file), 'Achievements.ini');
});

test('only a Steam\\RUNE\\<appid> folder is a RUNE save', () => {
  assert.equal(runeSeed.isRuneSaveDir('C:\\Users\\Public\\Documents\\Steam\\RUNE\\3287520'), true);
  assert.equal(runeSeed.isRuneSaveDir('/home/u/.wine/drive_c/users/Public/Documents/Steam/RUNE/3287520/'), true);
  assert.equal(runeSeed.isRuneSaveDir('C:\\Users\\Public\\Documents\\Steam\\CODEX\\3287520'), false);
  assert.equal(runeSeed.isRuneSaveDir('C:\\Users\\Public\\Documents\\Steam\\RUNE'), false);
});

test('a name the game spelled in another case than Steam is found, in its sections and its index', () => {
  assert.deepEqual(runeSeed.caseMismatchesInText(runeIni(), SCHEMA_NAMES), ['Lumiere']);
  const indexOnly = '[LUMIERE]\nAchieved=0\n[SteamAchievements]\n00000=LUMIERE\n00001=Break\nCount=2\n';
  assert.deepEqual(runeSeed.caseMismatchesInText(indexOnly, ['LUMIERE', 'BREAK']), ['Break'], 'an index entry alone counts too');
});

test('a list with Steam names only, an empty one, or names unknown to the schema has no mismatch', () => {
  assert.deepEqual(runeSeed.caseMismatchesInText(runeIni({ stray: false }), SCHEMA_NAMES), []);
  assert.deepEqual(runeSeed.caseMismatchesInText(EMPTY, SCHEMA_NAMES), []);
  assert.deepEqual(runeSeed.caseMismatchesInText('', SCHEMA_NAMES), []);
  assert.deepEqual(runeSeed.caseMismatchesInText('[Other]\nAchieved=1\n', SCHEMA_NAMES), [], 'not a schema name in any case');
  assert.deepEqual(runeSeed.caseMismatchesInText(runeIni(), []), [], 'no schema, nothing to compare');
});

test('the folder read finds the mismatch in any RUNE folder, and none when there is no file', () => {
  const dir = runeDir('1903340');
  assert.deepEqual(runeSeed.caseMismatches(dir, SCHEMA_NAMES), []);
  assert.deepEqual(runeSeed.caseMismatches(path.join(dir, 'missing'), SCHEMA_NAMES), []);
  fs.writeFileSync(path.join(dir, 'achievements.ini'), Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(runeIni(), 'utf16le')]));
  assert.deepEqual(runeSeed.caseMismatches(dir, SCHEMA_NAMES), ['Lumiere'], 'decoded as the seed reads it');
});

test('the stray entry reads as the Steam achievement it stands for, with no phantom and no double count', async () => {
  const dir = runeDir('1903340');
  const file = path.join(dir, 'achievements.ini');
  fs.writeFileSync(file, runeIni());
  const schema = SCHEMA_NAMES.map((name) => ({ name }));
  const appIndex = buildAchievementSchemaIndex(schema);
  const items = saveState(await emuSave.readSaveFile(file), { source: 'Rune' });
  assert.ok(items.every((item) => findAchievementInSchema(appIndex, item.entry, item.key)), 'every entry maps onto the schema');
  const unlocked = new Set(items.filter((item) => item.state.Achieved).map((item) => findAchievementInSchema(appIndex, item.entry, item.key).name));
  assert.deepEqual([...unlocked].sort(), ['LUMIERE', 'LUMIERE_MIME']);
  const watchdogIndex = buildSchemaIndex(schema);
  const parsed = await monitor.parse(file, { source: 'Rune' });
  const notified = new Set(parsed.filter((entry) => entry.Achieved).map((entry) => findSchemaAchievement(watchdogIndex, entry).name));
  assert.deepEqual([...notified].sort(), ['LUMIERE', 'LUMIERE_MIME'], 'the Watchdog reads the same two unlocks');
});

test('a folder that is not a RUNE save is refused', () => {
  assert.throws(() => runeSeed.seed({ dir: path.join(os.tmpdir(), 'Steam', 'CODEX', '1'), names: ['A'] }), /RUNE/);
});
