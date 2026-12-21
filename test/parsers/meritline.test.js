'use strict';

/*
  GTA VI with the Meritline mod: progress.txt in %LOCALAPPDATA%\victory\Achievements, written as
  Meritline 1.2.0's src/state.rs writes it (header, then "<id> <percent> <unix>" rows). The fixture
  is synthetic: two unlocks and two counters under way. The list is the mod's own, bundled.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../helpers/tempDir');
const { withWinePrefix, LINUX_ONLY } = require('../helpers/winePrefix.js');

process.env.AW_USER_DATA = makeTempDir('aw-meritline-userdata-');
const envRoot = makeTempDir('aw-meritline-env-');
for (const name of ['XDG_DATA_HOME', 'XDG_CONFIG_HOME', 'WINEPREFIX']) delete process.env[name];
process.env.USERPROFILE = envRoot;
process.env.HOME = envRoot;
process.env.APPDATA = path.join(envRoot, 'AppData', 'Roaming');
process.env.LOCALAPPDATA = path.join(envRoot, 'AppData', 'Local');

const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron') return { ipcRenderer: { sendSync: () => false, send: () => {}, invoke: async () => null } };
  if (request === '@electron/remote' || request.startsWith('@electron/remote/')) return { app: { getPath: () => process.env.AW_USER_DATA } };
  return originalLoad.call(this, request, parent, isMain);
};
const achievements = require('../../app/parser/achievements.js');
Module._load = originalLoad;
const meritline = require('../../app/parser/meritline.js');
const schema = require('../../app/assets/meritline.json');
const sourceIdentity = require('../../app/util/sourceIdentity.js');

achievements.initDebug({ isDev: false, userDataPath: process.env.AW_USER_DATA });
meritline.setDataRoot(process.env.AW_USER_DATA);

const FIXTURE = fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'meritline', 'progress.txt'), 'utf8');

function write(file, content = '') {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
}

// Where this machine's host keeps the file (the test's own LOCALAPPDATA on Windows).
const hostFile = () => meritline.stateFiles()[0];

function stubFetch(t) {
  const real = global.fetch;
  const urls = [];
  const png = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(png, 0);
  global.fetch = async (url) => {
    urls.push(String(url));
    return { ok: true, status: 200, arrayBuffer: async () => Uint8Array.from(png).buffer };
  };
  t.after(() => {
    global.fetch = real;
  });
  return urls;
}

test('the progress file reads as Meritline reads it: unlocked by time, percent kept, odd rows skipped', () => {
  const progress = meritline.parseProgress(FIXTURE);
  assert.deepEqual(progress.get(1), { percent: 100, time: 1765400000 });
  assert.deepEqual(progress.get(14), { percent: 74, time: 0 });
  assert.equal(progress.size, 4);

  const odd = meritline.parseProgress('# id percent unlocked_unix\r\n0 100 5\n55 100 5\n3 150 0\n3 20 900\n3 40 800\n7 x 1\n7 100 1 extra\n');
  assert.deepEqual([...odd.keys()], [3], 'ids outside 1..54 and malformed rows are dropped, CRLF read');
  assert.deepEqual(odd.get(3), { percent: 100, time: 800 }, 'highest percent, capped at 100, earliest unlock');

  assert.equal(meritline.parseProgress('# id percent unlocked_unix\n').size, 0, 'a fresh file holds only the header');
  assert.throws(() => meritline.parseProgress('not meritline'));
});

test('a file that is not Meritline progress reads as nothing, never as everything locked', () => {
  const file = write(path.join(makeTempDir('aw-meritline-odd-'), 'progress.txt'), 'garbage\n');
  assert.equal(meritline.readProgress(file), null);
  assert.equal(meritline.readProgress(path.join(path.dirname(file), 'absent.txt')), null);
  assert.deepEqual(meritline.getAchievements({ stateFile: file }), []);
});

test('the bundled list is the mod catalog: 54 entries, 1000 gamerscore, 14 languages', () => {
  assert.equal(schema.achievements.length, 54);
  assert.equal(
    schema.achievements.reduce((sum, entry) => sum + entry.gamerscore, 0),
    1000
  );
  assert.deepEqual(
    schema.achievements.map((entry) => entry.name),
    Array.from({ length: 54 }, (_, index) => String(index + 1))
  );
  assert.equal(Object.keys(schema.text).length, 14);
  for (const [lang, rows] of Object.entries(schema.text)) {
    assert.equal(rows.length, 54, lang);
    for (const row of rows) assert.ok(row[0] && row[1], `${lang} has a name and a description`);
  }
  assert.match(schema.icons, /^https:\/\/raw\.githubusercontent\.com\/iamdopamine\/Meritline\/[0-9a-f]{40}\/icons\/$/);
});

test('no progress file, no game; with one, one GTA VI record under the Meritline label', () => {
  fs.rmSync(path.dirname(hostFile()), { recursive: true, force: true });
  assert.deepEqual(meritline.scan(), []);

  const file = write(hostFile(), FIXTURE);
  const [record, ...others] = meritline.scan();
  assert.equal(others.length, 0);
  assert.equal(record.appid, 'meritline-gta6');
  assert.equal(record.source, 'Meritline');
  assert.equal(record.data.stateFile, file);
  assert.equal(sourceIdentity.libraryBadgeOf(record.source), 'xbox');
  assert.deepEqual(meritline.getAchievements(record.data), [
    { id: '1', achieved: true, earned_time: 1765400000, CurProgress: 100, MaxProgress: 100 },
    { id: '2', achieved: true, earned_time: 1765401234, CurProgress: 100, MaxProgress: 100 },
    { id: '14', achieved: false, earned_time: 0, CurProgress: 74, MaxProgress: 100 },
    { id: '34', achieved: false, earned_time: 0, CurProgress: 12, MaxProgress: 100 },
  ]);
});

test('the list follows the app language, Meritline catalog first, and caches the pictures once', async (t) => {
  const urls = stubFetch(t);
  const french = await meritline.getGameData(null, 'french');
  assert.equal(french.name, 'Grand Theft Auto VI');
  assert.equal(french.achievement.total, 54);
  assert.equal(french.achievement.list[0].displayName, 'Comme au paradis');
  assert.equal(french.achievement.list[0].rarityName, 'Like paradise');
  assert.equal(french.achievement.list[12].gamerscore, 100);
  assert.equal(urls.length, 54);
  assert.ok(urls.every((url) => url.startsWith(schema.icons) && url.endsWith('.png')));
  for (const entry of french.achievement.list) assert.ok(fs.existsSync(decodeURI(entry.icon.slice('file:///'.length))), entry.name);

  assert.equal((await meritline.getGameData(null, 'latam')).achievement.list[0].displayName, schema.text.spanish[0][0]);
  assert.equal((await meritline.getGameData(null, 'czech')).achievement.list[0].displayName, 'Like paradise', 'no Czech catalog');
  assert.equal(urls.length, 54, 'fetched once');
});

test('the game page shows the unlocks and progress, and a later write is read again', async (t) => {
  stubFetch(t);
  const file = write(hostFile(), FIXTURE);
  const record = meritline.scan()[0];
  const option = { achievement: { lang: 'english', mergeDuplicate: true }, achievement_source: {}, steam: { main: null }, fastStart: true };

  const first = await achievements.getSavedAchievementsForAppid(option, record, [record]);
  assert.equal(first.achievement.total, 54);
  assert.equal(first.achievement.unlocked, 2);
  const stunts = first.achievement.list.find((entry) => entry.name === '14');
  assert.equal(stunts.Achieved, false);
  assert.equal(Number(stunts.CurProgress), 74);
  assert.equal(Number(stunts.MaxProgress), 100);

  write(file, `${FIXTURE}14 100 1765409999\n`);
  const later = await achievements.getSavedAchievementsForAppid(option, record, [record]);
  assert.equal(later.achievement.unlocked, 3);
  const done = later.achievement.list.find((entry) => entry.name === '14');
  assert.equal(done.Achieved, true);
  assert.equal(Number(done.UnlockTime), 1765409999);

  const files = achievements._internal.achievementDataFiles([record]);
  assert.ok(files.includes(file), 'the progress file is part of what the stored library is checked against');
});

test("the library's discovery lists GTA VI from the progress file alone, behind the game-fix switch", async () => {
  write(hostFile(), FIXTURE);
  const option = (sources) => ({ achievement_source: sources, steam: { main: null } });
  assert.ok((await achievements.detectRegistryAppids(option({ markerpatch: true }))).includes(meritline.APPID));
  assert.ok(!(await achievements.detectRegistryAppids(option({ markerpatch: false }))).includes(meritline.APPID));
});

// AmericasLauncher passes VICTORY_ACH_DIR to the runner: launch-options.json, then the runner's launch.ps1.
test('the progress folder AmericasLauncher gives the mod through VICTORY_ACH_DIR is read first', () => {
  const local = process.env.LOCALAPPDATA;
  const home = path.join(local, 'AmericasLauncher');
  const runner = path.join(envRoot, 'Runners', 'CNF');
  const moved = path.join(envRoot, 'Moved Progress');
  try {
    write(path.join(home, 'config.json'), JSON.stringify({ SelectedRunnerId: 'cnf', CnfFolder: runner }));
    write(path.join(home, 'launch-options.json'), JSON.stringify({ cnf: { Env: { victory_ach_dir: moved } } }));
    assert.equal(meritline.stateFiles()[0], path.join(moved, 'progress.txt'));
    fs.rmSync(path.dirname(hostFile()), { recursive: true, force: true });
    write(path.join(moved, 'progress.txt'), FIXTURE);
    assert.equal(meritline.scan()[0].data.stateFile, path.join(moved, 'progress.txt'));

    write(path.join(runner, 'bin', 'launch.ps1'), "$here = Split-Path -Parent $MyInvocation.MyCommand.Path\n$env:VICTORY_ACH_DIR = Join-Path $here 'ach'\n");
    assert.equal(meritline.stateFiles()[0], path.join(runner, 'bin', 'ach', 'progress.txt'), 'the runner script wins over the launcher options');
    write(path.join(runner, 'bin', 'launch.ps1'), '$env:VICTORY_ACH_DIR = "$env:TEMP\\x"\n');
    assert.equal(meritline.stateFiles()[0], path.join(moved, 'progress.txt'), 'an expression is not guessed');
    write(path.join(runner, 'bin', 'launch.ps1'), "$env:VICTORY_ACH_DIR = '%LOCALAPPDATA%\\x'\n");
    assert.equal(meritline.stateFiles()[0], path.join(moved, 'progress.txt'), 'a path left to expand is not the runner folder');

    write(path.join(home, 'config.json'), JSON.stringify({ SelectedRunnerId: 'unknown-runner' }));
    assert.equal(meritline.stateFiles()[0], path.join(local, 'victory', 'Achievements', 'progress.txt'), 'an unknown runner keeps the default folder');
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
    fs.rmSync(moved, { recursive: true, force: true });
    fs.rmSync(runner, { recursive: true, force: true });
  }
});

test('Meritline progress inside a Wine prefix is found on that host', LINUX_ONLY, () =>
  withWinePrefix(({ localAppData, write: put }) => {
    const file = put(path.join(localAppData, 'victory', 'Achievements', 'progress.txt'), FIXTURE);
    assert.ok(meritline.stateFiles().includes(file));
    const [record] = meritline.scan();
    assert.equal(record.data.stateFile, file);
    assert.equal(meritline.getAchievements(record.data).filter((entry) => entry.achieved).length, 2);
  }));
