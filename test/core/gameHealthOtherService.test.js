'use strict';

/*
  Games whose unlocks never reach the Steam emulator in their folder: a GOG copy sends them to GOG
  Galaxy (Cyberpunk 2077 with GBE), Red Dead Redemption to Rockstar. Both read as "Ready" before.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const gameHealth = require('../../app/util/gameHealth.js');
const gogUniverseLan = require('../../app/parser/gogUniverseLan.js');

const HOUR = 3600;
const signals = (overrides = {}) => ({
  appid: '1091500',
  steamappid: '1091500',
  name: 'Cyberpunk 2077',
  source: 'Goldberg',
  installed: true,
  gameDir: 'C:/Games/Game',
  gameDirExists: true,
  emulated: true,
  goldberg: { emulator: 'gbe', dllCount: 1, steamSettings: 'C:/Games/Game/steam_settings', issues: [] },
  achievements: { total: 57, unlocked: 0 },
  playtime: { total: 0, lastPlayed: 0 },
  saveSources: [],
  gogCopy: { fixable: true },
  ...overrides,
});
const emulatorRow = (report) => report.checks.find((check) => check.id === 'emulator');

test('a GOG copy with only a Steam emulator is offered the GOG fix instead of reading as ready', () => {
  const report = gameHealth.deriveHealth(signals());
  assert.equal(report.reason, 'gog-copy-steam-emulator');
  assert.equal(report.state, gameHealth.STATE.ATTENTION);
  assert.deepEqual(emulatorRow(report).actions, [gameHealth.ACTION.APPLY_GOG_FIX]);
});

test('its missing Steam dll is not offered back: the game would not load it', () => {
  const report = gameHealth.deriveHealth(signals({ goldberg: { emulator: 'none', dllCount: 0, steamSettings: 'x', issues: [] }, readiness: [{ code: 'dll-damaged' }] }));
  assert.equal(report.reason, 'gog-copy-steam-emulator');
  assert.ok(!report.actions.includes(gameHealth.ACTION.INSTALL_RUNTIME));
});

test('where the GOG fix cannot run the cause is still said, with no button', () => {
  assert.deepEqual(emulatorRow(gameHealth.deriveHealth(signals({ gogCopy: { fixable: false } }))).actions, []);
});

test('a GOG copy that records, or has no Steam emulator, is left alone', () => {
  for (const overrides of [{ gogCopy: null }, { achievements: { total: 57, unlocked: 3 } }, { emulated: false, goldberg: null }, { officialPlatform: true }]) {
    assert.notEqual(gameHealth.deriveHealth(signals(overrides)).reason, 'gog-copy-steam-emulator');
  }
});

const redDead = (overrides = {}) => signals({ appid: '1174180', steamappid: '1174180', gogCopy: null, playtime: { total: HOUR, lastPlayed: 1 }, ...overrides });

test('an offline Red Dead copy with an hour played and nothing recorded names the mod', () => {
  for (const steamappid of ['1174180', '2668510']) {
    const report = gameHealth.deriveHealth(redDead({ appid: 'socialclub-red-dead', steamappid }));
    assert.equal(report.reason, 'needs-unlock-mod');
    assert.equal(report.state, gameHealth.STATE.ATTENTION);
    assert.deepEqual(emulatorRow(report).actions, [gameHealth.ACTION.OPEN_MOD_PAGE]);
    assert.match(gameHealth.unlockModUrl(steamappid), /^https:\/\/www\.nexusmods\.com\//);
  }
});

test('the mod is named whatever serves the game: nothing, a crack, or one that keeps no record', () => {
  const bare = { emulated: false, goldberg: null };
  for (const overrides of [
    { ...bare, source: 'Manual', manual: true },
    { ...bare, crackLoader: { name: 'CODEX', replaceable: true } },
    { ...bare, noAchievementRecord: 'Razor1911 (Rockstar)' },
  ]) {
    assert.equal(gameHealth.deriveHealth(redDead(overrides)).reason, 'needs-unlock-mod');
  }
});

test('the mod is not named before an hour, once it records, or on a store copy', () => {
  for (const overrides of [{ playtime: { total: HOUR - 1 } }, { achievements: { total: 51, unlocked: 1 } }, { officialPlatform: true }, { steamClientServed: true }]) {
    assert.notEqual(gameHealth.deriveHealth(redDead(overrides)).reason, 'needs-unlock-mod');
  }
});

test('a GOG folder counts only while its Galaxy dll is still GOG’s own', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-gog-copy-'));
  const make = (name, files) => {
    for (const file of files) {
      fs.mkdirSync(path.dirname(path.join(root, name, file)), { recursive: true });
      fs.writeFileSync(path.join(root, name, file), file.endsWith('.info') ? '{"gameId":"1423049311","rootGameId":"1423049311"}' : 'x');
    }
    return path.join(root, name);
  };
  try {
    const marker = 'goggame-1423049311.info';
    assert.equal(gogUniverseLan.plainGogCopy(make('gog', [marker, 'bin/x64/Galaxy64.dll']))?.gogAppId, '1423049311');
    assert.equal(gogUniverseLan.plainGogCopy(make('steam', ['bin/Galaxy64.dll'])), null, 'a Steam build shipping the Galaxy dll');
    assert.equal(gogUniverseLan.plainGogCopy(make('no-galaxy', [marker])), null);
    assert.equal(gogUniverseLan.plainGogCopy(make('fixed', [marker, 'bin/Galaxy64.dll', 'bin/UniverseLANServer64.exe'])), null);
    assert.equal(gogUniverseLan.plainGogCopy(make('nemirtingas', [marker, 'bin/Galaxy64.dll', 'bin/NemirtingasGalaxyEmu.json'])), null);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
