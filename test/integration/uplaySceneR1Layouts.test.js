'use strict';

/*
  Two Ubisoft R1 scene layouts, replayed from synthetic files. AC Origins (CODEX): its loader proves
  nothing, CODEX.ini and the .cdx original beside it do, and the fix must install and restore there.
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

const ORIGINS = { uplay_id: '3539', uplay_name: "Assassin's Creed® Origins", steam_appid: 582160, steam_name: "Assassin's Creed® Origins" };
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
  const markers = ['CODEX.ini', 'codex.INI', 'CPY.ini', 'EMPRESS.dll', 'EMPRESS.bin', 'EMP.dll', 'uplay_r1_loader64.cdx', 'upc_r2_loader64.rne', 'UPLAY_R1_LOADER.CDX', 'uplay_r1_loader64.3dm', 'uplay_r1_loader64.ubi'];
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

// Far Cry 4 under 3DM: an R1 loader in bin, the Ubisoft original kept twice (.3dm, .ubi), 3DM's save folder.
function farCry4ThreeDm() {
  const dir = folder('Far-Cry-4');
  const bin = path.join(dir, 'bin');
  write(path.join(bin, 'FarCry4.exe'), fakePe('FC64.dll'));
  write(path.join(bin, 'FC64.dll'), fakePe('UPLAY_ACH_EarnAchievement UPLAY_ACH_GetAchievements'));
  write(path.join(bin, R1_LOADER), fakePe('UPLAY_Start the release loader'));
  write(path.join(bin, 'uplay_r1_loader64.3dm'), fakePe('UPLAY_Start the Ubisoft original'));
  write(path.join(bin, 'uplay_r1_loader64.ubi'), fakePe('UPLAY_Start the Ubisoft original'));
  fs.mkdirSync(path.join(bin, 'save3dmgames'), { recursive: true });
  return dir;
}

test('a 3DM R1 release is Uplay evidence from its game root', () => {
  const farCry4 = farCry4ThreeDm();
  assert.equal(uplayR2.hasEmulatorEvidence(farCry4), true);
  assert.equal(uplayR2.hasEmulatorEvidence(path.join(farCry4, 'bin')), true);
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

  const backup = uplayR2.listConfigBackups(origins).find((entry) => entry.dir === result.backupDir);
  const restored = uplayR2.restoreConfigBackup({ dir: origins, backup });
  assert.ok(restored.restored.includes(R1_LOADER));
  assert.deepEqual(fs.readFileSync(loader), codexLoader);
  for (const name of [uplayR2.ACH_SCHEMA_FILE, 'upc_r1.ini', 'uplay_r1.ini']) assert.equal(fs.existsSync(path.join(origins, name)), false, `${name} removed`);
  for (const [name, bytes] of sideFiles) assert.deepEqual(fs.readFileSync(path.join(origins, name)), bytes, `${name} untouched`);
});

test.after(() => {
  if (savedAppData === undefined) delete process.env.APPDATA;
  else process.env.APPDATA = savedAppData;
  fs.rmSync(tmp, { recursive: true, force: true });
});
