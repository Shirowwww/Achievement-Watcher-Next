'use strict';

/*
  Far Cry 4 RELOADED (appid 298110) keeps its save in ProgramData\Steam\RLD!\298110\stats\achievements.ini,
  a tester's real tree copied to test/fixtures/rld-programdata (ACHCount = 0, nothing unlocked yet).
  The ProgramData\Steam row and its expansion already cover it: these tests pin that, so a second
  RLD! row for the same folder (two watchers, two toasts) is not added later.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron') return { ipcRenderer: { sendSync: () => false, invoke: async () => null } };
  if (request === '@electron/remote' || request.startsWith('@electron/remote/')) return {};
  return originalLoad.call(this, request, parent, isMain);
};

const app = (rel) => path.join(__dirname, '..', '..', 'app', rel);
const { SAVE_ROOTS } = require(app('parser/emuSaveRoots.js'));
const { withWinePrefix, LINUX_ONLY } = require('../helpers/winePrefix.js');

const APPID = '298110';
const FIXTURE = path.join(__dirname, '..', 'fixtures', 'rld-programdata', APPID);
// Synthetic: the sample's [Steam] header, then RLD!'s entries (0x66151AD0 = 1712659152, no State key).
const WITH_UNLOCKS = ['[Steam]', 'ACHCount = 2', '[ACH_FIRST]', 'Time=d01a156600', '[ACH_LOCKED]', 'Time=0000000000', ''].join('\r\n');
const ENV_KEYS = ['APPDATA', 'LOCALAPPDATA', 'PUBLIC', 'Public', 'PROGRAMDATA', 'ProgramData', 'USERPROFILE', 'HOME', 'XDG_DATA_HOME', 'XDG_CONFIG_HOME', 'WINEPREFIX'];

function withSandboxEnv(fn) {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'aw-rld-pd-')));
  const saved = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
  for (const key of ENV_KEYS) delete process.env[key];
  Object.assign(process.env, {
    HOME: tmp,
    USERPROFILE: tmp,
    APPDATA: path.join(tmp, 'AppData'),
    LOCALAPPDATA: path.join(tmp, 'LocalAppData'),
    PUBLIC: path.join(tmp, 'Public'),
    PROGRAMDATA: path.join(tmp, 'ProgramData'),
  });
  return Promise.resolve()
    .then(() => fn(tmp))
    .finally(() => {
      for (const [key, value] of Object.entries(saved)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
      fs.rmSync(tmp, { recursive: true, force: true });
    });
}

// The tester's tree under <programData>\Steam\RLD!\298110; `unlocks` swaps in a save that has some.
function installSave(programData, { unlocks = false } = {}) {
  const dir = path.join(programData, 'Steam', 'RLD!', APPID);
  fs.cpSync(FIXTURE, dir, { recursive: true });
  if (unlocks) fs.writeFileSync(path.join(dir, 'stats', 'achievements.ini'), WITH_UNLOCKS);
  return dir;
}

test('no second RLD! row for ProgramData: the ProgramData\\Steam row already watches stats\\achievements.ini', () => {
  const rows = SAVE_ROOTS.filter((row) => row.env === 'PROGRAMDATA');
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0].dir, ['Steam']);
  const file = path.join('C:', 'ProgramData', 'Steam', 'RLD!', APPID, 'stats', 'achievements.ini');
  assert.equal(rows[0].watch.filter.test(file), true);
  assert.deepEqual(rows[0].watch.file, ['achievements.ini']);
});

test('the tester\'s ACHCount = 0 tree is listed once, empty, like any other save folder', () =>
  withSandboxEnv(async (tmp) => {
    const steam = require(app('parser/steam.js'));
    const dir = installSave(path.join(tmp, 'ProgramData'));

    const games = (await steam.scan()).filter((game) => String(game.appid) === APPID);
    assert.equal(games.length, 1);
    assert.equal(path.resolve(games[0].data.path), dir);
    assert.deepEqual(await steam.getAchievementsFromFile(dir), {}, 'the [Steam] header is not an achievement');
  }));

test('a ProgramData RLD! save with unlocks reads them, and the header adds no entry', () =>
  withSandboxEnv(async (tmp) => {
    const steam = require(app('parser/steam.js'));
    const { normalizeSaveEntry } = require(app('parser/achievements.js'))._internal;
    const dir = installSave(path.join(tmp, 'ProgramData'), { unlocks: true });

    const save = await steam.getAchievementsFromFile(dir);
    assert.deepEqual(Object.keys(save).sort(), ['ACH_FIRST', 'ACH_LOCKED']);
    assert.equal(normalizeSaveEntry(save.ACH_FIRST, 'steam').Achieved, true);
    assert.equal(normalizeSaveEntry(save.ACH_LOCKED, 'steam').Achieved, false);
  }));

test('a RELOADED save in a Wine prefix ProgramData is a library root and is read', LINUX_ONLY, () =>
  withWinePrefix(async ({ programData }) => {
    const steam = require(app('parser/steam.js'));
    const dir = installSave(programData, { unlocks: true });
    const games = (await steam.scan()).filter((game) => String(game.appid) === APPID);
    assert.equal(games.length, 1);
    assert.equal(path.resolve(games[0].data.path), dir);
    assert.equal((await steam.getAchievementsFromFile(dir)).ACH_FIRST.Time, 1712659152);
  }));
