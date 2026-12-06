'use strict';

/*
  A cracked Ubisoft game on its Steam edition (Far Cry 5, Steam 552520, RUNE / 0xZeon) carries a
  scene Steam dll AND a Uplay emulator layer. It must be handled as a Ubisoft game everywhere: the
  Uplay fix in the menu, Game Health and the automatic pass, never the GBE swap. Synthetic files only.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const Module = require('node:module');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-uplay-steam-edition-'));
const userData = path.join(tmp, 'userData');
fs.mkdirSync(path.join(userData, 'cfg'), { recursive: true });

const originalLoad = Module._load;
Module._load = function patchedLoad(request) {
  if (request === 'electron') return { ipcRenderer: { sendSync: () => false, invoke: async () => null, on() {}, send() {} } };
  if (request === '@electron/remote' || request.startsWith('@electron/remote/')) return { app: { getPath: () => userData } };
  return originalLoad.apply(this, arguments);
};
const achievements = require('../../app/parser/achievements.js');
const uplayR2 = require('../../app/parser/uplayR2.js');
const gameHealth = require('../../app/util/gameHealth.js');
const emulatorFixEligibility = require('../../app/util/emulatorFixEligibility.js');
Module._load = originalLoad;

achievements.initDebug({ isDev: false, userDataPath: userData });
uplayR2.setUserDataPath(userData);
const { promoteUplayRecord } = achievements._internal;

// A PE header followed by `text`, the way a loader's string table sits after its headers.
function fakePe(text = '', { arch = 'x64', wide = '' } = {}) {
  const buffer = Buffer.alloc(4096);
  buffer.writeUInt16LE(0x5a4d, 0);
  buffer.writeUInt32LE(0x80, 0x3c);
  buffer.writeUInt32LE(0x00004550, 0x80);
  buffer.writeUInt16LE(arch === 'x64' ? 0x8664 : 0x014c, 0x84);
  Buffer.from(`\0${text}\0`, 'latin1').copy(buffer, 0x200);
  if (wide) Buffer.from(`\0${wide}\0`, 'utf16le').copy(buffer, 0x800);
  return buffer;
}

let counter = 0;
function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

// RUNE's Steam layer beside the exe: its steam_api64.dll and steam_emu.ini.
function steamCrackGame(appid, { exe = 'Game.exe' } = {}) {
  const root = path.join(tmp, `game-${++counter}`);
  const bin = path.join(root, 'bin');
  write(path.join(bin, exe), fakePe('game'));
  write(path.join(bin, 'steam_api64.dll'), fakePe('SteamAPI_Init RUNE'));
  write(path.join(bin, 'steam_emu.ini'), `[Settings]\nAppId=${appid}\nUserName=Player\n`);
  return { root, bin };
}

// The reported layout: the release's own R1 loader, whose content proves nothing, and SAVES\uplay_emu.
function farCry5Layout() {
  const layout = steamCrackGame(552520, { exe: 'FarCry5.exe' });
  write(path.join(layout.bin, 'uplay_r1_loader64.dll'), fakePe('UPLAY_Init UPLAY_ACH_GetAchievements'));
  fs.mkdirSync(path.join(layout.bin, 'SAVES', 'uplay_emu'), { recursive: true });
  return layout;
}

test('the Far Cry 5 RUNE layout is recognised as a cracked Ubisoft game', () => {
  const { bin } = farCry5Layout();
  const record = { appid: '552520', name: 'Far Cry 5', source: 'Rune', gameDir: bin };

  assert.equal(uplayR2.hasEmulatorEvidence(bin), true);
  assert.equal(uplayR2.isUplayR2Game(record, record.appid), true, 'the context menu offers the Ubisoft fix');
  assert.equal(uplayR2.isUplayR2Game({ ...record, appid: 'uplay-1803' }), true, 'a native Ubisoft id with the same folder too');
});

test('the menu never offers the GBE swap to that game', () => {
  const { bin } = farCry5Layout();
  const record = { appid: '552520', name: 'Far Cry 5', source: 'Rune', gameDir: bin };
  const isUbisoft = uplayR2.isUbisoftGame(record, record.appid) || uplayR2.isUplayR2Game(record, record.appid);

  // The menu asks twice for a RUNE game: as is, then for replacing the crack from its own entry.
  const initial = emulatorFixEligibility.inspect({ gameDir: bin, gameName: 'Far Cry 5', source: 'Rune', isUbisoft });
  const replace = emulatorFixEligibility.inspect({ gameDir: bin, gameName: 'Far Cry 5', source: 'Rune', isUbisoft, replaceCrack: true });

  assert.equal(isUbisoft, true, 'the menu shows the Ubisoft branch instead of the GBE one');
  assert.equal(initial.eligible, false);
  assert.equal(replace.eligible, false);
  assert.equal(replace.reason, 'ubisoft');
});

test('the scan promotes the Steam record, which routes the automatic fix to the Uplay repair', () => {
  const { bin } = farCry5Layout();
  const record = { appid: '552520', source: 'Rune', data: { type: 'file', path: path.join(tmp, 'RUNE', '552520') } };
  const game = { name: 'Far Cry 5' };

  assert.equal(promoteUplayRecord(record, game, bin), true);
  assert.equal(record.data.uplayR2, true, 'the automatic Uplay self-heal is gated on this flag');
  assert.ok(['1803', '4311'].includes(record.data.uplayId), 'the Watchdog keys the save on the Ubisoft product id');
  assert.equal(game.system, 'uplay');
});

test('Game Health recommends the Ubisoft repair and no runtime install', () => {
  const { bin } = farCry5Layout();
  const record = { appid: '552520', name: 'Far Cry 5', source: 'Rune', gameDir: bin };
  const identity = uplayR2.resolveGameIdentity(record, record.appid);
  const uplay = uplayR2.diagnose({ gameDir: bin, appid: '552520', name: 'Far Cry 5', mapping: identity.mapping, readLog: false });

  // What the panel assembles for a Ubisoft game: the Goldberg report is skipped, the Uplay one is read.
  const health = gameHealth.deriveHealth({
    appid: '552520',
    name: 'Far Cry 5',
    source: 'Rune',
    isUbisoft: true,
    installed: true,
    gameDir: bin,
    gameDirExists: true,
    exe: path.join(bin, 'FarCry5.exe'),
    exeExists: true,
    achievements: { total: 72, unlocked: 0 },
    emulated: false,
    goldberg: null,
    uplay,
  });

  assert.ok(health.actions.includes(gameHealth.ACTION.REPAIR_UPLAY), `actions: ${health.actions.join(', ')}`);
  assert.ok(!health.actions.includes(gameHealth.ACTION.INSTALL_RUNTIME));
  assert.notEqual(health.reason, 'emulator-runtime-foreign');
});

test('every supported emulator signal is evidence on its own', () => {
  const cases = {
    'R2 loader carrying the Goldberg save root': (bin) => write(path.join(bin, 'upc_r2_loader64.dll'), fakePe('Goldberg UplayEmu Saves')),
    '32-bit R1 loader with a wide save-root literal': (bin) => write(path.join(bin, 'uplay_r1_loader.dll'), fakePe('', { arch: 'x86', wide: 'R1 UplayEmu Saves' })),
    'loader-named R1 config with an emulator key': (bin) => write(path.join(bin, 'uplay_r1_loader64.ini'), '[Uplay]\nTickedId = 0\n'),
    'R2 config with its save type': (bin) => write(path.join(bin, 'upc_r2.ini'), '[Settings]\nSaveType = 1\n'),
    'save folder in another case (Linux)': (bin) => fs.mkdirSync(path.join(bin, 'saves', 'Uplay_Emu'), { recursive: true }),
    'loader one level above the exe folder': (bin) => write(path.join(path.dirname(bin), 'uplay_r2_loader64.dll'), fakePe('uplay_emu')),
    'save folder one level above the exe folder': (bin) => fs.mkdirSync(path.join(path.dirname(bin), 'SAVES', 'uplay_emu'), { recursive: true }),
  };
  for (const [label, arrange] of Object.entries(cases)) {
    const { bin } = steamCrackGame(552520);
    arrange(bin);
    assert.equal(uplayR2.hasEmulatorEvidence(bin), true, label);
  }
});

test('the quick scan check finds an emulator save folder whatever its case', () => {
  const { bin } = steamCrackGame(552520);
  fs.mkdirSync(path.join(bin, 'Saves', 'Uplay_Emu'), { recursive: true });
  assert.equal(uplayR2.looksLikeUplayInstall(bin), true);
});

test('an official Steam edition of a Ubisoft game, with the same loader basename, is not emulated', () => {
  const { bin } = steamCrackGame(552520);
  fs.rmSync(path.join(bin, 'steam_emu.ini'));
  write(path.join(bin, 'uplay_r1_loader64.dll'), fakePe('UPLAY_Init UPLAY_ACH_GetAchievements UPLAY_USER_GetTicketUtf8'));
  write(path.join(bin, 'uplay_install.state'), 'opaque');
  const record = { appid: '552520', name: 'Far Cry 5', source: 'Steam (owned)', gameDir: bin };

  assert.equal(uplayR2.hasEmulatorEvidence(bin), false);
  assert.equal(uplayR2.isUplayR2Game(record, record.appid), false);
  assert.equal(promoteUplayRecord({ appid: '552520', data: { type: 'file' } }, { name: 'Far Cry 5' }, bin), false);
});

test('a plain RUNE Steam game keeps the Steam path', () => {
  const { bin } = steamCrackGame(1245620);
  const record = { appid: '1245620', source: 'Rune', data: { type: 'file' } };

  assert.equal(uplayR2.hasEmulatorEvidence(bin), false);
  assert.equal(uplayR2.isUplayR2Game({ ...record, gameDir: bin }, record.appid), false);
  assert.equal(promoteUplayRecord(record, { name: 'Elden Ring' }, bin), false);
  assert.equal(record.data.uplayR2, undefined);
});

test('unrelated uplay-named files and backups are not evidence', () => {
  const { bin } = steamCrackGame(552520);
  write(path.join(bin, 'uplay_overlay64.dll'), fakePe('Goldberg UplayEmu Saves'));
  write(path.join(bin, 'UplayInstaller.exe'), fakePe('uplay_emu'));
  write(path.join(bin, 'upc_r2_loader64.dll.bak'), fakePe('Goldberg UplayEmu Saves'));
  write(path.join(bin, 'uplay_r2.ini.old'), '[Settings]\nAchievements = 1\n');
  write(path.join(bin, 'uplay_emu.txt'), 'notes');
  // The literal only as part of a longer identifier, and emulator keys in a section no loader reads.
  write(path.join(bin, 'uplay_r2_loader64.dll'), fakePe('MyGoldberg UplayEmu SavesX'));
  write(path.join(bin, 'upc_r2.ini'), '[Graphics]\nSaveType = 1\n');

  assert.equal(uplayR2.hasEmulatorEvidence(bin), false);
});

/*
  A scene Steam dll beside a Uplay loader that proves no emulator: the GBE fix never rewrites a
  folder with a Uplay layer, so Game Health must not offer it there either.
*/
const foreignRuntimeReport = {
  steamSettings: 'D:\\Games\\Crack\\steam_settings',
  emulator: 'gbe',
  dllCount: 1,
  issues: [{ level: 'error', code: 'RUNTIME_DLL_NOT_EMULATOR', message: 'the dll is not a Goldberg/GBE runtime' }],
  achievements: { expected: 22, found: 22, missing: [], missingIcons: [] },
};

const foreignHealth = (appid, extra = {}) =>
  gameHealth.deriveHealth({
    appid,
    name: 'Crack',
    installed: true,
    gameDir: 'D:\\Games\\Crack',
    gameDirExists: true,
    exe: 'D:\\Games\\Crack\\Game.exe',
    exeExists: true,
    emulated: true,
    goldberg: foreignRuntimeReport,
    achievements: { total: 22, unlocked: 0 },
    ...extra,
  });

test('a foreign runtime beside a Uplay layer is told so and offered no GBE install', () => {
  const health = foreignHealth('552520', { ubisoftSteam: true });

  assert.equal(health.reason, 'emulator-runtime-ubisoft');
  assert.ok(!health.actions.includes(gameHealth.ACTION.INSTALL_RUNTIME), `actions: ${health.actions.join(', ')}`);
});

test('a foreign runtime with no Uplay layer keeps the runtime install, Ubisoft title or not', () => {
  for (const appid of ['1245620', '552520']) {
    const health = foreignHealth(appid);

    assert.equal(health.reason, 'emulator-runtime-foreign', appid);
    assert.ok(health.actions.includes(gameHealth.ACTION.INSTALL_RUNTIME), appid);
  }
});

test('a family that keeps its Valve dll keeps its own sentence, Uplay layer or not', () => {
  const kept = { ...foreignRuntimeReport, issues: [{ level: 'error', code: 'RUNTIME_DLL_NOT_EMULATOR', data: { keptBy: 'VOICES38' } }] };
  const health = foreignHealth('552520', { goldberg: kept, ubisoftSteam: true });

  assert.equal(health.reason, 'emulator-runtime-foreign');
  assert.equal(health.params.keptBy, 'VOICES38');
  assert.ok(!health.actions.includes(gameHealth.ACTION.INSTALL_RUNTIME));
});

test('Fix all and the scan fix never put GBE in a folder with a Uplay loader, even one proving no emulator', async () => {
  const { bin } = steamCrackGame(552520);
  write(path.join(bin, 'uplay_r1_loader64.dll'), fakePe('UPLAY_Init UPLAY_ACH_GetAchievements'));
  const before = fs.readdirSync(bin).sort();

  const setup = await achievements.autoApplyEmulatorFix({ gameDir: bin, gameName: 'Far Cry 5', appid: '552520', option: { emulator: {} } });

  assert.equal(setup.skipped, true);
  assert.equal(setup.reason, 'uplay-r2');
  assert.deepEqual(fs.readdirSync(bin).sort(), before, 'the folder is untouched');
});

test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
