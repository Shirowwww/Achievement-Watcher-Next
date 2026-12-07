'use strict';

/*
  Two Ubisoft R1 scene layouts, replayed from synthetic files. AC Origins (CODEX): its loader proves
  nothing, CODEX.ini and the .cdx original beside it do, and the fix must install and restore there.
  AC Odyssey (EMPRESS): its Denuvo bypass needs the loader the release ships, so the fix must refuse
  it, and a folder an older version already swapped must be told to undo, and the undo must work.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const Module = require('node:module');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-uplay-scene-r1-'));
const userData = path.join(tmp, 'userData');
fs.mkdirSync(path.join(userData, 'cfg'), { recursive: true });
const savedAppData = process.env.APPDATA;
process.env.APPDATA = path.join(tmp, 'AppData', 'Roaming');

const originalLoad = Module._load;
Module._load = function patchedLoad(request) {
  if (request === 'electron') return { ipcRenderer: { sendSync: () => false, invoke: async () => null, on() {}, send() {} } };
  if (request === '@electron/remote' || request.startsWith('@electron/remote/')) return { app: { getPath: () => userData } };
  return originalLoad.apply(this, arguments);
};
const achievements = require('../../app/parser/achievements.js');
const uplayR2 = require('../../app/parser/uplayR2.js');
const installer = require('../../app/parser/uplayR2Installer.js');
const gameHealth = require('../../app/util/gameHealth.js');
Module._load = originalLoad;

achievements.initDebug({ isDev: false, userDataPath: userData });
uplayR2.setUserDataPath(userData);
const { promoteUplayRecord } = achievements._internal;

// The R1 loaders AW Next ships, as the private cache hands them to a repair.
const R1_RESOURCES = path.join(__dirname, '..', '..', 'app', 'resources', 'uplayR1');
const R1_CACHE = { files: Object.fromEntries(installer.loaderNamesFor('r1').map((name) => [name, path.join(R1_RESOURCES, name)])) };
const R1_LOADER = 'uplay_r1_loader64.dll';

function fakePe(text = '') {
  const buffer = Buffer.alloc(4096);
  buffer.writeUInt16LE(0x5a4d, 0);
  buffer.writeUInt32LE(0x80, 0x3c);
  buffer.writeUInt32LE(0x00004550, 0x80);
  buffer.writeUInt16LE(0x8664, 0x84);
  Buffer.from(`\0${text}\0`, 'latin1').copy(buffer, 0x200);
  return buffer;
}

function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
}

let counter = 0;
function folder(name) {
  return path.join(tmp, `${++counter}`, name);
}

// What both releases share with the official game: its executable and Ubisoft's own dbdata.dll.
function ubisoftFiles(dir, exe) {
  write(path.join(dir, exe), fakePe('UPLAY_ACH_EarnAchievement UPLAY_ACH_GetAchievements'));
  write(path.join(dir, 'dbdata.dll'), fakePe('Uplay API AUX r1 loader'));
}

function originsCodex() {
  const dir = folder("Assassin's Creed - Origins");
  ubisoftFiles(dir, 'ACOrigins.exe');
  write(path.join(dir, 'CODEX.ini'), '[Settings]\nUserName = CODEX\nLanguage = english\n');
  write(path.join(dir, 'uplay_r1_loader64.cdx'), fakePe('UPLAY_Start the Ubisoft original'));
  write(path.join(dir, R1_LOADER), fakePe('UPLAY_Start the CODEX loader'));
  fs.mkdirSync(path.join(dir, '_Cracks'), { recursive: true });
  return dir;
}

function odysseyEmpress({ releaseIni = true } = {}) {
  const dir = folder("Assassin's Creed - Odyssey");
  ubisoftFiles(dir, 'ACOdyssey.exe');
  write(path.join(dir, 'EMPRESS.dll'), fakePe('EMP'));
  write(path.join(dir, 'EMPRESS.bin'), Buffer.alloc(441, 7));
  write(path.join(dir, 'uplay_aux_r164.dll'), fakePe('Uplay API r1'));
  write(path.join(dir, R1_LOADER), fakePe('UPLAY_Start the EMPRESS loader'));
  if (releaseIni) write(path.join(dir, 'uplay_r1_loader.ini'), '[Settings]\nGameAppId = 5059\nSavePath = %empress_default%\nTicketId = EMPRESS\n');
  return dir;
}

const ORIGINS = { uplay_id: '3539', uplay_name: "Assassin's Creed® Origins", steam_appid: 582160, steam_name: "Assassin's Creed® Origins" };
const ODYSSEY = { uplay_id: '5059', uplay_name: "Assassin's Creed® Odyssey", steam_appid: 812140, steam_name: "Assassin's Creed® Odyssey" };
const schema = (prefix) => ({ achievement: { list: [1, 2, 3].map((n) => ({ name: `${prefix}${n}`, displayName: `Achievement ${n}`, description: '' })) } });

function repairWith(gameDir, mapping, installPlan) {
  return installer.repairInstallation({
    gameDir,
    installPlan,
    loaderPaths: uplayR2.detectEmulator(gameDir).dll,
    steamAppid: mapping.steam_appid,
    uplayId: mapping.uplay_id,
    name: mapping.steam_name,
    mapping,
    schema: schema('ACH_'),
    prefix: 'ACH_',
  });
}

function healthOf(gameDir, mapping, name) {
  const uplay = uplayR2.diagnose({ gameDir, appid: 'manual-1', name, mapping, readLog: false });
  const health = gameHealth.deriveHealth({
    appid: 'manual-1',
    name,
    source: 'Manual',
    isUbisoft: true,
    installed: true,
    gameDir,
    gameDirExists: true,
    exe: path.join(gameDir, 'game.exe'),
    exeExists: true,
    achievements: { total: 3, unlocked: 0 },
    emulated: false,
    goldberg: null,
    uplay,
  });
  return { uplay, health };
}

const codes = (report) => report.issues.map((issue) => issue.code);

test('a CODEX R1 release is Uplay evidence, the official files it shares with Ubisoft are not', () => {
  const origins = originsCodex();
  assert.equal(uplayR2.hasEmulatorEvidence(origins), true);
  assert.equal(uplayR2.isUplayR2Game({ appid: 'manual-5eb0a4ed68d3', source: 'Manual', gameDir: origins }), true, 'the menu and Game Health offer the Ubisoft fix');

  const official = folder('official');
  ubisoftFiles(official, 'ACOrigins.exe');
  write(path.join(official, R1_LOADER), fakePe('UPLAY_Start UPLAY_USER_GetTicketUtf8'));
  write(path.join(official, 'uplay_install.state'), 'opaque');
  assert.equal(uplayR2.hasEmulatorEvidence(official), false, 'dbdata.dll ships with the official game');
});

test('every scene file counts beside a Uplay loader, in any case, and never without one', () => {
  const markers = ['CODEX.ini', 'codex.INI', 'CPY.ini', 'EMPRESS.dll', 'EMPRESS.bin', 'EMP.dll', 'uplay_r1_loader64.cdx', 'upc_r2_loader64.rne', 'UPLAY_R1_LOADER.CDX'];
  for (const marker of markers) {
    const withLoader = folder('with');
    write(path.join(withLoader, R1_LOADER), fakePe('UPLAY_Start'));
    write(path.join(withLoader, marker), 'x');
    assert.equal(uplayR2.hasEmulatorEvidence(withLoader), true, `${marker} beside the loader`);

    const nested = folder('nested');
    write(path.join(nested, 'bin', R1_LOADER), fakePe('UPLAY_Start'));
    write(path.join(nested, 'bin', marker), 'x');
    assert.equal(uplayR2.hasEmulatorEvidence(nested), true, `${marker} in the exe folder below the root`);

    const alone = folder('alone');
    write(path.join(alone, 'Game.exe'), fakePe('game'));
    write(path.join(alone, marker), 'x');
    assert.equal(uplayR2.hasEmulatorEvidence(alone), false, `${marker} with no Uplay loader`);
  }
  const backupOnly = folder('backup');
  write(path.join(backupOnly, R1_LOADER), fakePe('UPLAY_Start'));
  write(path.join(backupOnly, 'uplay_r1_loader64.dll.bak'), fakePe('UPLAY_Start'));
  assert.equal(uplayR2.hasEmulatorEvidence(backupOnly), false, 'an ordinary backup copy proves nothing');
});

test('a hand-added CODEX Origins is promoted to a Uplay record through the Steam id it resolved to', () => {
  const origins = originsCodex();
  const record = { appid: 'manual-5eb0a4ed68d3', steamappid: '582160', data: { type: 'manual' } };
  const game = { name: "Assassin's Creed Origins", steamappid: '582160' };

  assert.equal(promoteUplayRecord(record, game, origins), true);
  assert.equal(record.data.uplayR2, true);
  assert.ok(['3539', '4923'].includes(record.data.uplayId), `product ${record.data.uplayId}`);
  assert.equal(game.system, 'uplay');

  const other = { appid: 'manual-0000', steamappid: '812140', data: { type: 'manual' } };
  assert.equal(promoteUplayRecord(other, { name: "Assassin's Creed Origins", steamappid: '812140' }, origins), false, 'a name match on another Steam id stays out');
});

test('the CODEX Origins folder takes the fix, and the restore puts the CODEX loader back exactly', () => {
  const origins = originsCodex();
  const loader = path.join(origins, R1_LOADER);
  const codexLoader = fs.readFileSync(loader);
  const sideFiles = ['CODEX.ini', 'uplay_r1_loader64.cdx', 'dbdata.dll'].map((name) => [name, fs.readFileSync(path.join(origins, name))]);

  const plan = installer.planInstall({ gameDir: origins, dlls: R1_CACHE, loaderPaths: [loader], trustedInstall: installer.canAdoptInstall({ gameDir: origins }) });
  assert.equal(plan.safe, true, `issues: ${plan.issues.map((issue) => issue.code).join(', ')}`);
  const result = repairWith(origins, ORIGINS, plan);

  assert.equal(result.install.installed, 1);
  assert.ok(result.validation.every((entry) => entry.ok));
  assert.deepEqual(fs.readFileSync(loader), fs.readFileSync(R1_CACHE.files[R1_LOADER]));
  assert.ok(!codes(healthOf(origins, ORIGINS, 'Origins').uplay).some((code) => code.startsWith('RELEASE_LOADER')));

  const backup = uplayR2.listConfigBackups(origins).find((entry) => entry.dir === result.backupDir);
  const restored = uplayR2.restoreConfigBackup({ dir: origins, backup });
  assert.ok(restored.restored.includes(R1_LOADER));
  assert.deepEqual(fs.readFileSync(loader), codexLoader);
  for (const name of [uplayR2.ACH_SCHEMA_FILE, 'upc_r1.ini', 'uplay_r1.ini']) assert.equal(fs.existsSync(path.join(origins, name)), false, `${name} removed`);
  for (const [name, bytes] of sideFiles) assert.deepEqual(fs.readFileSync(path.join(origins, name)), bytes, `${name} untouched`);
});

test('the EMPRESS Odyssey folder is recognised, and the fix refuses it before writing anything', () => {
  for (const releaseIni of [true, false]) {
    const odyssey = odysseyEmpress({ releaseIni });
    const before = new Map(fs.readdirSync(odyssey).map((name) => [name, fs.readFileSync(path.join(odyssey, name))]));
    const loader = path.join(odyssey, R1_LOADER);
    assert.equal(uplayR2.hasEmulatorEvidence(odyssey), true, `evidence with releaseIni=${releaseIni}`);

    const plan = installer.planInstall({ gameDir: odyssey, dlls: R1_CACHE, loaderPaths: [loader], trustedInstall: true });
    const kept = plan.issues.find((issue) => issue.code === 'RELEASE_LOADER_KEPT');
    assert.equal(plan.safe, false);
    assert.deepEqual([...kept.files].sort(), ['EMPRESS.bin', 'EMPRESS.dll']);
    assert.throws(() => installer.installDlls({ plan }), /RELEASE_LOADER_KEPT/);

    const { uplay, health } = healthOf(odyssey, ODYSSEY, 'Odyssey');
    assert.deepEqual(codes(uplay), ['RELEASE_LOADER_KEPT'], 'no repairable loader issue is reported beside it');
    assert.equal(health.reason, 'uplay-loader-kept');
    assert.equal(health.params.keptBy, 'EMPRESS');
    assert.ok(!health.actions.includes(gameHealth.ACTION.REPAIR_UPLAY), `actions: ${health.actions.join(', ')}`);

    assert.deepEqual(fs.readdirSync(odyssey).sort(), [...before.keys()].sort(), 'no file added');
    for (const [name, bytes] of before) assert.deepEqual(fs.readFileSync(path.join(odyssey, name)), bytes, `${name} unchanged`);
  }
});

test('a forced swap over the EMPRESS chain fails validation and is rolled back', () => {
  const odyssey = odysseyEmpress();
  const loader = path.join(odyssey, R1_LOADER);
  const empressLoader = fs.readFileSync(loader);
  const forced = {
    safe: true,
    issues: [],
    targets: [{ name: R1_LOADER, arch: 'x64', family: 'uplay', dir: odyssey, destination: loader, source: R1_CACHE.files[R1_LOADER], changed: true }],
  };

  assert.throws(() => repairWith(odyssey, ODYSSEY, forced), (err) => /RELEASE_LOADER_REPLACED/.test(err.message) && err.rolledBack === true);
  assert.deepEqual(fs.readFileSync(loader), empressLoader);
  assert.equal(fs.existsSync(path.join(odyssey, 'upc_r1.ini')), false);
});

test('an EMPRESS folder an older version already swapped is told to undo, and the undo brings the release back', () => {
  const odyssey = odysseyEmpress();
  const loader = path.join(odyssey, R1_LOADER);
  const empressLoader = fs.readFileSync(loader);
  // The state AW Next 3.13.0 left: its snapshot of the release, then its loader and configs.
  const touched = [loader, path.join(odyssey, uplayR2.ACH_SCHEMA_FILE), path.join(odyssey, 'upc_r1.ini'), path.join(odyssey, 'uplay_r1.ini')];
  const snapshot = uplayR2.createSetupBackup({ gameDir: odyssey, files: touched });
  fs.copyFileSync(R1_CACHE.files[R1_LOADER], loader);
  write(touched[1], '{}');
  write(touched[2], '[Uplay]\nAchievements = 1\n');
  write(touched[3], '[Uplay]\nAchievements = 1\n');

  const swapped = healthOf(odyssey, ODYSSEY, 'Odyssey');
  assert.deepEqual(codes(swapped.uplay), ['RELEASE_LOADER_REPLACED']);
  assert.equal(swapped.health.reason, 'uplay-loader-kept');
  assert.ok(!swapped.health.actions.includes(gameHealth.ACTION.REPAIR_UPLAY));

  const latest = uplayR2.listConfigBackups(odyssey)[0];
  assert.equal(latest.dir, snapshot.backupDir);
  uplayR2.restoreConfigBackup({ dir: odyssey, backup: latest });
  assert.deepEqual(fs.readFileSync(loader), empressLoader, 'the EMPRESS loader is back');
  for (const file of touched.slice(1)) assert.equal(fs.existsSync(file), false, `${path.basename(file)} removed`);
  assert.deepEqual(codes(healthOf(odyssey, ODYSSEY, 'Odyssey').uplay), ['RELEASE_LOADER_KEPT']);
});

test("an EMPRESS R2 release keeps the swap, which runs there", () => {
  const valhalla = folder("Assassin's Creed Valhalla");
  write(path.join(valhalla, 'ACValhalla.exe'), fakePe('UPC_AchievementUnlock'));
  write(path.join(valhalla, 'EMP.dll'), fakePe('EMP'));
  const loader = write(path.join(valhalla, 'upc_r2_loader64.dll'), fakePe('UPC_Init the EMPRESS loader'));
  const r2Cache = { files: { 'upc_r2_loader64.dll': path.join(R1_RESOURCES, '..', 'uplayR2', 'upc_r2_loader64.dll') } };

  const plan = installer.planInstall({ gameDir: valhalla, dlls: r2Cache, loaderPaths: [loader], trustedInstall: true });
  assert.ok(!plan.issues.some((issue) => issue.code === 'RELEASE_LOADER_KEPT'), `issues: ${plan.issues.map((issue) => issue.code).join(', ')}`);
  assert.equal(plan.safe, true);
});

test.after(() => {
  if (savedAppData === undefined) delete process.env.APPDATA;
  else process.env.APPDATA = savedAppData;
  fs.rmSync(tmp, { recursive: true, force: true });
});
