'use strict';

/*
  Switching a RUNE game to GBE Fork carries RUNE's unlocks into the save GBE starts from, so the game
  sees them as earned instead of unlocking them again. Clair Obscur: Expedition 33 (1903340): RUNE
  recorded LUMIERE_MIME and, under the game's own spelling, "Lumiere" for Steam's LUMIERE.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-rune-switch-'));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
process.env.APPDATA = path.join(tmp, 'AppData');

const gbe = require('../../app/parser/gbeInstaller.js');
const goldberg = require('../../app/parser/goldberg.js');
const runeSeed = require('../../app/parser/runeSeed.js');
const gameHealthRepair = require('../../app/util/gameHealthRepair.js');
const runtimeSwitchUndo = require('../../app/util/runtimeSwitchUndo.js');
const runtimeSaveSeed = require('../../app/util/runtimeSaveSeed.js');
const repairJournal = require('../../app/util/repairJournal.js');
const crackLoaderDetect = require('../../app/util/crackLoaderDetect.js');
const { SCHEMA_NAMES, runeIni } = require('../helpers/runeCaseMismatch.js');

const APPID = '1903340';
const UNLOCKED_AT = 1765200000;
const RUNE_RUNTIME = Buffer.from('rune runtime');
const AW_X64 = Buffer.from('aw gbe x64 build reading steam_settings');
const SCHEMA = { achievement: { list: SCHEMA_NAMES.map((name) => ({ name, displayName: name, description: name, hidden: 0, icon: '', icongray: '' })) } };

let count = 0;
function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
}

function runeInstall() {
  const root = path.join(tmp, `Expedition 33 ${++count}`);
  const win64 = path.join(root, 'Sandfall', 'Binaries', 'Win64');
  write(path.join(win64, 'SandFall-Win64-Shipping.exe'), 'game');
  write(path.join(win64, 'steam_api64.dll'), RUNE_RUNTIME);
  write(path.join(win64, 'steam_emu.ini'), `[Settings]\r\nAppId=${APPID}\r\n`);
  const runeDir = path.join(tmp, `Public ${count}`, 'Documents', 'Steam', 'RUNE', APPID);
  write(path.join(runeDir, 'achievements.ini'), runeIni());
  return { root, win64, runeDir };
}

function cachedBuild() {
  const dir = path.join(tmp, `cache-${++count}`);
  return { tag: 'release-test', x64: write(path.join(dir, 'steam_api64.dll'), AW_X64), interfaces: {} };
}

// The switch as the panel runs it, RUNE's unlocks read from its folder.
async function switchRune(install) {
  const installPlan = gameHealthRepair.planRuntimeInstall({ gbeInstaller: gbe, gameDir: install.root, exePath: path.join(install.win64, 'SandFall-Win64-Shipping.exe'), arch: 'x64' });
  const plan = gameHealthRepair.planRuntimeSwitch({ gbeInstaller: gbe, plan: installPlan, dllPaths: goldberg.detectEmulator(install.root).dll, isAwBuild: () => false });
  const summary = await gameHealthRepair.switchToSupportedRuntime({
    gbeInstaller: gbe,
    goldberg,
    plan,
    appid: APPID,
    schema: SCHEMA,
    dlls: cachedBuild(),
    carriedUnlocks: runeSeed.unlocksIn(install.runeDir),
    log: { log() {}, error() {} },
    sideline: () => crackLoaderDetect.disableLoaderMarkers([install.root, ...plan.dirs]),
  });
  return { plan, summary };
}

const gbeSaveFile = () => path.join(process.env.APPDATA, 'GSE Saves', APPID, 'achievements.json');
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const clearGbeSave = () => fs.rmSync(path.dirname(gbeSaveFile()), { recursive: true, force: true });

test("RUNE's unlocks are read in any spelling, with their time in seconds", () => {
  const install = runeInstall();
  assert.deepEqual(runeSeed.unlocksIn(install.runeDir).sort((a, b) => a.name.localeCompare(b.name)), [
    { name: 'Lumiere', unlockTime: UNLOCKED_AT },
    { name: 'LUMIERE_MIME', unlockTime: UNLOCKED_AT },
  ]);
  assert.deepEqual(runeSeed.unlocksIn(path.join(install.runeDir, 'missing')), []);
});

test('the GBE state marks a carried unlock earned under the schema name, whatever its case', () => {
  const state = goldberg.buildRuntimeAchievementsState({ schema: SCHEMA, earned: [{ name: 'lumiere', unlockTime: 42 }, { name: 'NOT_IN_SCHEMA', unlockTime: 7 }] });
  assert.deepEqual(state.LUMIERE, { earned: true, earned_time: 42, max_progress: 1, progress: 0 });
  assert.equal(state.BREAK.earned, false);
  assert.equal(state.NOT_IN_SCHEMA, undefined, 'only schema names are written');
});

test('a switch with two RUNE unlocks starts GBE from a save holding them, all else locked', async () => {
  clearGbeSave();
  const install = runeInstall();
  const { summary } = await switchRune(install);

  const file = gbeSaveFile();
  assert.deepEqual(summary.seeded.created.map((entry) => entry.file), [file]);
  const saved = readJson(file);
  assert.equal(Object.keys(saved).length, SCHEMA_NAMES.length);
  assert.deepEqual(saved.LUMIERE, { earned: true, earned_time: UNLOCKED_AT, max_progress: 1, progress: 0 });
  assert.deepEqual(saved.LUMIERE_MIME, { earned: true, earned_time: UNLOCKED_AT, max_progress: 1, progress: 0 });
  const others = Object.entries(saved).filter(([name]) => name !== 'LUMIERE' && name !== 'LUMIERE_MIME');
  assert.ok(others.every(([, entry]) => entry.earned === false && entry.earned_time === 0));

  // Still AW's writing until GBE writes: never read as proof the emulator records.
  assert.equal(runtimeSaveSeed.isUntouchedSeed(file), true);
  assert.equal(runtimeSaveSeed.read(file).carried, 2);
  const state = goldberg.inspectSaveState(APPID, [{ type: 'gbe', root: path.dirname(path.dirname(file)) }], null, { userDataRoot: null });
  assert.equal(state.seeded, true);
  assert.equal(state.earned, 2);
});

test("the switch's Undo takes the untouched seed out, but keeps a save GBE has written to", async () => {
  clearGbeSave();
  const first = runeInstall();
  const { plan } = await switchRune(first);
  runtimeSwitchUndo.undoRuntimeSwitch({ dirs: [first.root, ...plan.dirs], isAwBuild: () => false });
  assert.equal(fs.existsSync(gbeSaveFile()), false);
  assert.equal(fs.existsSync(path.dirname(gbeSaveFile())), false, 'the folder it made goes too');

  const second = runeInstall();
  const again = await switchRune(second);
  const played = { ...readJson(gbeSaveFile()), BREAK: { earned: true, earned_time: UNLOCKED_AT + 60, max_progress: 1, progress: 0 } };
  fs.writeFileSync(gbeSaveFile(), JSON.stringify(played));
  runtimeSwitchUndo.undoRuntimeSwitch({ dirs: [second.root, ...again.plan.dirs], isAwBuild: () => false });
  assert.deepEqual(readJson(gbeSaveFile()), played, "the player's GBE progress is never removed");
});

test('a GBE save already there is left byte for byte, and the Undo never touches it', async () => {
  clearGbeSave();
  const existing = '{"BREAK":{"earned":true,"earned_time":1700000000}}';
  write(gbeSaveFile(), existing);
  const install = runeInstall();
  const { plan, summary } = await switchRune(install);
  assert.deepEqual(summary.seeded.created, []);
  assert.equal(fs.readFileSync(gbeSaveFile(), 'utf8'), existing);
  assert.deepEqual(runtimeSwitchUndo.readRecord(path.join(plan.dirs[0], 'steam_settings')).seeds, []);
  runtimeSwitchUndo.undoRuntimeSwitch({ dirs: [install.root, ...plan.dirs], isAwBuild: () => false });
  assert.equal(fs.readFileSync(gbeSaveFile(), 'utf8'), existing);
});

test('the repair journal watching the save folder undoes the carried seed too', async () => {
  clearGbeSave();
  const userDataPath = path.join(tmp, `userData-${++count}`);
  const install = runeInstall();
  const roots = repairJournal.gbeRoots({ runtimeDirs: [install.root, install.win64], settingsDirs: [path.join(install.win64, 'steam_settings')], saveFolders: [path.dirname(gbeSaveFile())] });
  await repairJournal.record({ userDataPath, appid: APPID, label: 'switch-runtime', roots, log() {} }, () => switchRune(install));
  assert.ok(fs.existsSync(gbeSaveFile()));
  repairJournal.undo({ userDataPath, appid: APPID });
  assert.equal(fs.existsSync(gbeSaveFile()), false);
});
