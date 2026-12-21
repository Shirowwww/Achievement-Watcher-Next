'use strict';

/*
  A Ubisoft game sold on Steam and cracked on its Steam side (Far Cry 4 by RELOADED: steam_api.ini
  beside a scene steam_api64.dll, the release's own uplay_r1_loader64.dll, 3DM's .3dm/.ubi copies of
  Ubisoft's loader) hands its unlocks to the Uplay layer. After an hour with nothing recorded, Game
  Health offered "Switch to the supported emulator", which puts GBE Fork in the Steam crack's place:
  it records nothing either. The folder is built from synthetic files, read the way the panel reads it.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const gameHealth = require('../../app/util/gameHealth.js');
const crackLoaderDetect = require('../../app/util/crackLoaderDetect.js');
const uplayR2Loader = require('../../app/parser/uplayR2Loader.js');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-ubisoft-switch-'));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

function fakePe(text) {
  const buffer = Buffer.alloc(2048);
  buffer.writeUInt16LE(0x5a4d, 0);
  buffer.writeUInt32LE(0x80, 0x3c);
  buffer.writeUInt32LE(0x00004550, 0x80);
  buffer.writeUInt16LE(0x8664, 0x84);
  Buffer.from(`\0${text}\0`, 'latin1').copy(buffer, 0x200);
  return buffer;
}

let counter = 0;
function releaseFolder({ uplayLayer = true } = {}) {
  const root = path.join(tmp, `Far-Cry-4-${++counter}`);
  const bin = path.join(root, 'bin');
  fs.mkdirSync(bin, { recursive: true });
  fs.writeFileSync(path.join(bin, 'FarCry4.exe'), fakePe('game'));
  fs.writeFileSync(path.join(bin, 'steam_api64.dll'), fakePe('SteamAPI_Init'));
  fs.writeFileSync(path.join(bin, 'steam_api.dll'), fakePe('SteamAPI_Init'));
  fs.writeFileSync(path.join(bin, 'steam_api.ini'), '[Settings]\nAppId=298110\n');
  if (uplayLayer) {
    fs.writeFileSync(path.join(bin, 'uplay_r1_loader64.dll'), fakePe('UPlay'));
    fs.writeFileSync(path.join(bin, 'uplay_r1_loader64.3dm'), fakePe('uplay original'));
    fs.writeFileSync(path.join(bin, 'uplay_r1_loader64.ubi'), fakePe('uplay original'));
  }
  return { root, bin };
}

// The signals collectGameHealthSignals builds for such a folder, with the same two probes.
function signalsFor(folder, overrides = {}) {
  return {
    appid: '298110',
    name: 'Far Cry 4',
    gameDir: folder.root,
    gameDirExists: true,
    installed: true,
    exe: path.join(folder.bin, 'FarCry4.exe'),
    exeExists: true,
    emulated: false,
    goldberg: null,
    isUbisoft: false,
    ubisoftSteam: uplayR2Loader.detectEmulator(folder.root).type !== 'none',
    achievements: { total: 57, unlocked: 0 },
    playtime: { total: 5513, lastPlayed: 1797589199 },
    crackLoader: crackLoaderDetect.detectWorkingCrackLoader(folder.root),
    ...overrides,
  };
}

const emulatorRow = (report) => report.checks.find((check) => check.id === 'emulator');

test('the folder reads as a replaceable Steam crack beside a Uplay layer', () => {
  const signals = signalsFor(releaseFolder());
  assert.equal(signals.crackLoader && signals.crackLoader.replaceable, true);
  assert.equal(signals.ubisoftSteam, true);
});

test('an hour with nothing recorded on a Ubisoft game offers no switch to the Steam emulator', () => {
  const report = gameHealth.deriveHealth(signalsFor(releaseFolder()));
  const row = emulatorRow(report);
  assert.equal(row.params.stalled, true, 'the hour with nothing recorded is still said');
  assert.equal(row.params.canSwitch, false);
  assert.ok(!row.actions.includes(gameHealth.ACTION.SWITCH_RUNTIME));
  assert.ok(!report.actions.includes(gameHealth.ACTION.SWITCH_RUNTIME), 'GBE in the crack place records nothing either');
  assert.equal(report.reason, 'emulator-runtime-ubisoft', 'the sentence points at the Ubisoft fix');
});

test('a Ubisoft record (system uplay) is held to the same rule', () => {
  const folder = releaseFolder();
  const report = gameHealth.deriveHealth(signalsFor(folder, { isUbisoft: true, ubisoftSteam: false, system: 'uplay' }));
  assert.ok(!report.actions.includes(gameHealth.ACTION.SWITCH_RUNTIME));
  assert.equal(report.reason, 'emulator-runtime-ubisoft');
});

test('a short session with no save of its own is not offered the switch either', () => {
  const report = gameHealth.deriveHealth(signalsFor(releaseFolder(), { playtime: { total: 600, lastPlayed: 1797589199 } }));
  assert.deepEqual(emulatorRow(report).actions, []);
});

test('a crack that never writes an unlock, on a Ubisoft game, is pointed at the Ubisoft fix', () => {
  const report = gameHealth.deriveHealth(signalsFor(releaseFolder(), { crackLoader: null, noAchievementRecord: 'RELOADED' }));
  assert.deepEqual(emulatorRow(report).actions, []);
  assert.equal(report.reason, 'emulator-runtime-ubisoft', 'not the sentence telling the user to set up gbe_fork');
});

test('the same crack with no Uplay layer, or a source forced to Steam, keeps the switch', () => {
  const steamOnly = gameHealth.deriveHealth(signalsFor(releaseFolder({ uplayLayer: false })));
  assert.ok(steamOnly.actions.includes(gameHealth.ACTION.SWITCH_RUNTIME));
  assert.equal(steamOnly.reason, 'crack-records-nothing');

  // The panel sets ubisoftSteam false when Game settings > Emulator source is forced to Steam.
  const forcedSteam = gameHealth.deriveHealth(signalsFor(releaseFolder(), { ubisoftSteam: false }));
  assert.ok(forcedSteam.actions.includes(gameHealth.ACTION.SWITCH_RUNTIME));
});

// A GBE setup whose files Game Health would otherwise offer to complete with the Steam emulator dll:
// an earlier switch can leave steam_settings in a Ubisoft game's folder (Far Cry 4 RELOADED, 18/12).
function gbeSignals(folder, goldberg, overrides = {}) {
  return signalsFor(folder, {
    crackLoader: null,
    emulated: true,
    goldberg: { emulator: 'gbe', steamSettings: path.join(folder.bin, 'steam_settings'), dllCount: 0, issues: [], ...goldberg },
    ...overrides,
  });
}

test('a steam_settings folder with no Steam dll is never offered the GBE install on a Ubisoft game', () => {
  const ubisoft = gameHealth.deriveHealth(gbeSignals(releaseFolder(), {}));
  assert.ok(!ubisoft.actions.includes(gameHealth.ACTION.INSTALL_RUNTIME));
  assert.equal(ubisoft.reason, 'emulator-runtime-ubisoft');

  const steamOnly = gameHealth.deriveHealth(gbeSignals(releaseFolder({ uplayLayer: false }), {}));
  assert.ok(steamOnly.actions.includes(gameHealth.ACTION.INSTALL_RUNTIME), 'a Steam-only crack keeps the install');
});

test('a damaged or wrong-bitness Steam dll on a Ubisoft game is not answered with the GBE install', () => {
  const readiness = [{ code: 'dll-damaged' }, { code: 'dll-bitness' }];
  const ubisoft = gameHealth.deriveHealth(gbeSignals(releaseFolder(), { dllCount: 1 }, { readiness }));
  assert.ok(ubisoft.checks.some((check) => check.id === 'readiness'), 'the finding is still said');
  assert.ok(!ubisoft.actions.includes(gameHealth.ACTION.INSTALL_RUNTIME));

  const steamOnly = gameHealth.deriveHealth(gbeSignals(releaseFolder({ uplayLayer: false }), { dllCount: 1 }, { readiness }));
  assert.ok(steamOnly.actions.includes(gameHealth.ACTION.INSTALL_RUNTIME));
});

test('an Unreal Steamworks folder left unconfigured is not handed the GBE dll on a Ubisoft game', () => {
  const issues = [{ level: 'error', code: 'UNREAL_ENGINE_DLL_UNCONFIGURED' }];
  const ubisoft = gameHealth.deriveHealth(gbeSignals(releaseFolder(), { dllCount: 1, issues }));
  assert.ok(!ubisoft.actions.includes(gameHealth.ACTION.INSTALL_RUNTIME));
  const steamOnly = gameHealth.deriveHealth(gbeSignals(releaseFolder({ uplayLayer: false }), { dllCount: 1, issues }));
  assert.ok(steamOnly.actions.includes(gameHealth.ACTION.INSTALL_RUNTIME));
});
