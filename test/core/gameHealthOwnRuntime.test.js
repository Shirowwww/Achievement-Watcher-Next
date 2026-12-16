'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const gameHealth = require('../../app/util/gameHealth.js');
const sourceIdentity = require('../../app/util/sourceIdentity.js');
const eligibility = require('../../app/util/emulatorFixEligibility.js');

const FAMILIES = ['Meritline', 'RecompLauncher', 'PC Port', 'MarkerPatch', 'MadnessPatch', 'ProtoAchievements'];

// What the Game health panel hands deriveHealth for a game folder holding no emulator at all.
const panelSignals = (source, extra = {}) => ({
  appid: 'meritline-gta6',
  source,
  system: '',
  installed: true,
  gameDir: 'C:\\Games\\GTA VI',
  gameDirExists: true,
  exe: 'C:\\Games\\GTA VI\\game.exe',
  exeExists: true,
  achievements: { total: 50, unlocked: 3 },
  saveSources: [{ source, path: 'C:\\Users\\x\\AppData\\Local\\Meritline', exists: true }],
  emulated: false,
  goldberg: null,
  readiness: [],
  uplay: null,
  crackLoader: null,
  processTracking: true,
  tracking: { indexed: true, binary: 'game.exe' },
  notifications: { transport: 'auto' },
  playtime: { total: 0, lastPlayed: 0 },
  ...extra,
});

const withSteamApi = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-own-runtime-'));
  fs.writeFileSync(path.join(dir, 'game.exe'), 'stub');
  fs.writeFileSync(path.join(dir, 'steam_api64.dll'), 'stub');
  fs.writeFileSync(path.join(dir, 'steam_appid.txt'), '1234');
  return dir;
};

test('every mod, port and runtime source is told apart from the cracks', () => {
  for (const source of FAMILIES) assert.equal(sourceIdentity.hasOwnRuntime(source), true, source);
  for (const source of ['GBE Fork', 'Goldberg', 'CODEX', 'RUNE', 'uPlay', 'Lumaplay', 'Xenia Emulator', 'PS4 Recomp', 'Steam (Account)', 'Manual', '']) {
    assert.equal(sourceIdentity.hasOwnRuntime(source), false, source);
  }
});

test('the emulator fix is never offered for a source that keeps its own state file', () => {
  for (const source of FAMILIES) {
    const dir = withSteamApi();
    try {
      assert.deepEqual(eligibility.inspect({ gameDir: dir, source }), { eligible: false, reason: 'own-runtime' }, source);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

test('a GBE game still gets the emulator fix', () => {
  const dir = withSteamApi();
  try {
    assert.deepEqual(eligibility.inspect({ gameDir: dir, source: 'GBE Fork' }), { eligible: true, reason: 'unconfigured' });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('the GTA VI Meritline card reads healthy end to end, with no emulator row or repair', () => {
  const game = { appid: 'meritline-gta6', source: 'Meritline', installed: true, achievement: { total: 50, unlocked: 3 } };
  assert.equal(gameHealth.dotState(game), gameHealth.STATE.READY);
  const report = gameHealth.deriveHealth(panelSignals('Meritline'));
  assert.equal(report.state, gameHealth.STATE.READY);
  assert.equal(report.checks.some((entry) => ['emulator', 'readiness', 'uplay'].includes(entry.id)), false);
  const repairs = [gameHealth.ACTION.INSTALL_RUNTIME, gameHealth.ACTION.SWITCH_RUNTIME, gameHealth.ACTION.REPAIR_DATA, gameHealth.ACTION.WRITE_CONFIG];
  assert.equal(report.actions.some((action) => repairs.includes(action)), false);
});

test('each source family reads healthy from its own state, and nothing unlocked yet stays calm', () => {
  for (const source of FAMILIES) {
    assert.equal(gameHealth.deriveHealth(panelSignals(source)).state, gameHealth.STATE.READY, source);
    const quiet = gameHealth.deriveHealth(panelSignals(source, { achievements: { total: 50, unlocked: 0 } }));
    assert.equal(quiet.state, gameHealth.STATE.READY, source);
  }
});

test('an installed game with no readable list is worth a check, as for every source', () => {
  const report = gameHealth.deriveHealth(panelSignals('Meritline', { achievements: { total: 0, unlocked: 0 }, saveSources: [] }));
  assert.notEqual(report.state, gameHealth.STATE.READY);
});

test('the dot of a GBE game, a Uplay game and a console record is unchanged', () => {
  const gbe = { appid: '400', source: 'GBE Fork', installed: true, hasSteamApiDll: true, achievement: { total: 10, unlocked: 0 } };
  assert.equal(gameHealth.dotState(gbe), gameHealth.STATE.READY);
  assert.equal(gameHealth.dotState({ ...gbe, hasSteamApiDll: false }), gameHealth.STATE.NOT_TRACKING);
  assert.equal(gameHealth.dotState(gbe, gameHealth.STATE.ATTENTION), gameHealth.STATE.ATTENTION);
  const uplay = { appid: 'uplay-1', source: 'uPlay', system: 'uplay', installed: true, uplayHealthy: true, achievement: { total: 10, unlocked: 0 } };
  assert.equal(gameHealth.dotState(uplay), gameHealth.STATE.READY);
  assert.equal(gameHealth.dotState({ ...uplay, uplayHealthy: false }), gameHealth.STATE.NOT_TRACKING);
  const consoleRecord = { appid: 'x', source: 'Xenia Emulator', system: 'xbox', installed: true, achievement: { total: 10, unlocked: 0 } };
  assert.equal(gameHealth.dotState(consoleRecord, gameHealth.STATE.NOT_TRACKING), gameHealth.STATE.READY);
  assert.equal(gameHealth.needsFullReport(consoleRecord), false);
});

test('the panel skips the emulator probes and the menu its emulator tools for these sources', () => {
  const panel = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'ui', 'gameHealthPanel.js'), 'utf8');
  assert.match(panel, /const ownRuntime = sourceIdentity\.hasOwnRuntime\(source\)/);
  assert.match(panel, /if \(!isConsole && !ownRuntime && !isUbisoft/);
  assert.match(panel, /foreignLoader = gameDirExists && !ownRuntime/);
  const app = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'app.js'), 'utf8');
  assert.match(app, /hasNoEmulatorTools = isConsoleSystem \|\| sourceIdentity\.hasOwnRuntime\(gameSource\)/);
});
