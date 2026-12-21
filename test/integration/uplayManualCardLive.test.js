'use strict';

/*
  Assassin's Creed Origins added by hand (card manual-<hash>, Steam 582160 by name), with the Steam
  card removed. The CODEX Uplay R1 loader redirects into GSE Saves\582160 with bare ids "1".."67"
  against Steam api-names "001".."067". No index row is keyed 582160, so the Watchdog dropped every
  unlock as not in schema, and the adopted folder, re-keyed manual-<hash>, missed the Ubisoft table.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const Module = require('node:module');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-uplay-manual-'));
const userData = path.join(tmp, 'userData');
fs.mkdirSync(path.join(userData, 'cfg'), { recursive: true });

const originalLoad = Module._load;
Module._load = function patchedLoad(request) {
  if (request === 'electron') return { ipcRenderer: { sendSync: () => false, invoke: async () => null, on() {}, send() {} } };
  if (request === '@electron/remote' || request.startsWith('@electron/remote/')) return { app: { getPath: () => userData } };
  return originalLoad.apply(this, arguments);
};
const achievements = require('../../app/parser/achievements.js');
Module._load = originalLoad;
const uplayR2 = require('../../app/parser/uplayR2Live.js');
const monitor = require('../../watchdog/monitor.js');

achievements.initDebug({ isDev: false, userDataPath: userData });
const { adoptManualSaveSources, SOURCE_READERS } = achievements._internal;

test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

const MANUAL_ID = 'manual-5eb0a4ed68d3';
const SCHEMA = Array.from({ length: 67 }, (_, i) => ({ name: String(i + 1).padStart(3, '0'), displayName: `Achievement ${i + 1}` }));

// What the loader wrote on 2026-12-09: bare objective ids, two of them earned.
function writeRedirectedSave() {
  const dir = path.join(tmp, 'GSE Saves', '582160');
  fs.mkdirSync(dir, { recursive: true });
  const save = {};
  for (let id = 1; id <= 67; id++) save[id] = { earned: false, earned_time: 0 };
  save[1] = { earned: true, earned_time: 1796849310 };
  save[29] = { earned: true, earned_time: 1796849310 };
  const file = path.join(dir, 'achievements.json');
  fs.writeFileSync(file, JSON.stringify(save));
  return { dir, file };
}

// The index as it stood: the manual row carries the product id, nothing is keyed 582160.
function writeIndex() {
  const file = path.join(userData, 'cfg', 'gameIndex.json');
  fs.writeFileSync(file, JSON.stringify([{ appid: MANUAL_ID, name: "Assassin's Creed Origins", binary: 'ACOrigins.exe', steamappid: '582160', uplayId: '3539' }]));
  return file;
}

test('a file change on the redirected save notifies under the Steam api-names', async () => {
  const { file } = writeRedirectedSave();
  const index = writeIndex();
  assert.equal(uplayR2.isUplayR2SteamAppId('582160', { files: [index] }), false, 'the case: no row under the Steam appid');

  // The Watchdog's steps for GSE Saves\582160 (watchdog.js): parse, gate, remap.
  const parsed = await monitor.parse(file);
  const bareIds = parsed.map((a) => a && a.name);
  assert.equal(uplayR2.isBareObjectiveSave(bareIds, '582160', { files: [index] }), true);
  assert.equal(uplayR2.remapObjectiveIds(parsed, SCHEMA, { objectiveIds: uplayR2.objectiveMapFor('582160', { file: path.join(tmp, 'none.json') }) }), 67);

  const unlocked = parsed.filter((a) => a.Achieved);
  assert.deepEqual(unlocked.map((a) => a.name).sort(), ['001', '029']);
  assert.equal(Number(unlocked[0].UnlockTime), 1796849310);

  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'watchdog', 'watchdog.js'), 'utf8');
  assert.ok(source.includes('uplayR2.isBareObjectiveSave(bareIds, appID, { apiNames: schemaNames })'), 'the Watchdog must take the same gate as the library');
});

test('the hand-added card reads the folder it took over without a re-add', async () => {
  const { dir } = writeRedirectedSave();
  const manual = { appid: MANUAL_ID, name: "Assassin's Creed - Origins", source: 'Manual', steamappid: '582160', data: { type: 'manual', gameDir: tmp, exe: path.join(tmp, 'ACOrigins.exe') } };
  const data = [{ appid: '582160', source: 'Goldberg', data: { type: 'file', path: dir } }, manual];
  const [adopted] = adoptManualSaveSources(data, manual, '582160');
  assert.equal(adopted.appid, MANUAL_ID);

  const game = { achievement: { list: SCHEMA } };
  const helpers = { readUplayR2Save: () => ({}), warnEmptyAchievementFileOnce: () => {} };
  const read = await SOURCE_READERS.file.unlocks(adopted, { game, helpers });
  const earned = Object.keys(read).filter((key) => read[key].earned);
  assert.deepEqual(earned.sort(), ['001', '029'], 'the same names the Watchdog notified');
});

test('bare ids are reinterpreted only for a Ubisoft release', () => {
  const index = writeIndex();
  const noTable = { files: [index], siblingLookup: () => [] };
  // Known only through a hand-added card's row: steamappid plus a product id.
  fs.writeFileSync(index, JSON.stringify([{ appid: 'manual-1', steamappid: '1234500', uplayId: '6145' }, { appid: '400', name: 'Portal' }]));
  assert.equal(uplayR2.isBareObjectiveSave(['1', '2'], '1234500', noTable), true);
  assert.equal(uplayR2.isBareObjectiveSave(['1', '2'], '400', noTable), false, 'a plain Steam game keeps its keys');
  assert.equal(uplayR2.isBareObjectiveSave(['1', 'ACH_WIN'], '582160', { files: [index] }), false, 'a mixed save is a Steam emulator save');
  assert.equal(uplayR2.isBareObjectiveSave([], '582160', { files: [index] }), false);
  assert.equal(uplayR2.isBareObjectiveSave(['1'], 'manual-1', { files: [index] }), false);
});
