'use strict';

/*
  Readiness findings for a game set up with a Steam emulator, taken from the checks of Achievement
  Enabler: the program inside the checked folder, the steam_api dll the exe loads present, whole and
  of its bitness, and the account name AW Next's own setup wrote. Synthetic folders only; each finding
  has its "no alarm" counterpart.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { inspect } = require('../../app/util/emulatorReadiness.js');
const { deriveHealth, STATE, LEVEL, ACTION } = require('../../app/util/gameHealth.js');
const { peBytes, peWithImports } = require('../helpers/fakePe.js');
const { makeTempDir } = require('../helpers/tempDir.js');

const PE_OFFSET = 0x40;

function dllOf(arch) {
  const buffer = peBytes(256, { dll: true });
  if (arch === 'x86') buffer.writeUInt16LE(0x014c, PE_OFFSET + 4);
  return buffer;
}

function write(dir, name, bytes) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, name), bytes);
  return path.join(dir, name);
}

function game(files = {}) {
  const root = makeTempDir('aw-readiness-');
  for (const [name, bytes] of Object.entries(files)) write(root, name, bytes);
  return root;
}

const codes = (findings) => findings.map((finding) => finding.code);
const exe64 = () => peWithImports(['KERNEL32.dll', 'steam_api64.dll']);
const exe32 = () => peWithImports(['steam_api.dll'], { pe32: true });

test('a folder with the program and a whole dll of the right bitness raises nothing', () => {
  const root = game({ 'game.exe': exe64(), 'steam_api64.dll': dllOf('x64') });
  assert.deepEqual(inspect({ gameDir: root, exe: path.join(root, 'game.exe'), dllDirs: [root] }), []);
});

test('a program outside the checked folder is a wrong folder', () => {
  const root = game();
  const elsewhere = game({ 'game.exe': exe64(), 'steam_api64.dll': dllOf('x64') });
  const found = inspect({ gameDir: root, exe: path.join(elsewhere, 'game.exe'), dllDirs: [elsewhere] });
  assert.deepEqual(codes(found), ['exe-outside']);
  assert.equal(found[0].exe, 'game.exe');
});

test('a program in a subfolder of the checked folder is fine', () => {
  const root = game();
  write(path.join(root, 'bin'), 'game.exe', exe64());
  write(path.join(root, 'bin'), 'steam_api64.dll', dllOf('x64'));
  assert.deepEqual(inspect({ gameDir: root, exe: path.join(root, 'bin', 'game.exe'), dllDirs: [path.join(root, 'bin')] }), []);
});

test('an empty steam_api dll, or one that is not a program, is damaged', () => {
  const empty = game({ 'steam_api64.dll': Buffer.alloc(0) });
  assert.deepEqual(codes(inspect({ gameDir: empty, dllDirs: [empty] })), ['dll-damaged']);
  const text = game({ 'steam_api.dll': Buffer.from('<html>blocked by your antivirus</html>') });
  const found = inspect({ gameDir: text, dllDirs: [text] });
  assert.deepEqual(codes(found), ['dll-damaged']);
  assert.equal(found[0].file, 'steam_api.dll');
});

test('a 32-bit file named steam_api64.dll, and the reverse, is a bitness mismatch', () => {
  const wrong64 = game({ 'steam_api64.dll': dllOf('x86') });
  const [first] = inspect({ gameDir: wrong64, dllDirs: [wrong64] });
  assert.deepEqual({ code: first.code, found: first.found, wanted: first.wanted }, { code: 'dll-bitness', found: 32, wanted: 64 });
  const wrong32 = game({ 'steam_api.dll': dllOf('x64') });
  const [second] = inspect({ gameDir: wrong32, dllDirs: [wrong32] });
  assert.deepEqual({ code: second.code, found: second.found, wanted: second.wanted }, { code: 'dll-bitness', found: 64, wanted: 32 });
});

test('both bitnesses side by side, each of its own kind, raise nothing', () => {
  const root = game({ 'steam_api.dll': dllOf('x86'), 'steam_api64.dll': dllOf('x64') });
  assert.deepEqual(inspect({ gameDir: root, dllDirs: [root] }), []);
});

test('a 64-bit game that imports steam_api64 beside only the 32-bit dll names the other bitness', () => {
  const root = game({ 'game.exe': exe64(), 'steam_api.dll': dllOf('x86') });
  const [finding] = inspect({ gameDir: root, exe: path.join(root, 'game.exe'), dllDirs: [root] });
  assert.equal(finding.code, 'dll-other-arch');
  assert.equal(finding.wanted, 'steam_api64.dll');
  assert.equal(finding.bits, 64);
  assert.equal(finding.otherBits, 32);
});

test('a 32-bit game that imports steam_api with no steam_api dll beside it says the file is missing', () => {
  const root = game({ 'game.exe': exe32() });
  const [finding] = inspect({ gameDir: root, exe: path.join(root, 'game.exe'), dllDirs: [] });
  assert.equal(finding.code, 'dll-not-beside-exe');
  assert.equal(finding.wanted, 'steam_api.dll');
});

test('the dll name is matched without regard to case', () => {
  const root = game({ 'game.exe': exe64(), 'STEAM_API64.DLL': dllOf('x64') });
  assert.deepEqual(inspect({ gameDir: root, exe: path.join(root, 'game.exe'), dllDirs: [root] }), []);
});

test('no alarm for a program that does not import steam_api, an engine layout or a proxied runtime', () => {
  const plain = game({ 'game.exe': peBytes(256) });
  assert.deepEqual(inspect({ gameDir: plain, exe: path.join(plain, 'game.exe') }), []);
  const engine = game({ 'game.exe': exe64() });
  assert.deepEqual(inspect({ gameDir: engine, exe: path.join(engine, 'game.exe'), layoutDirs: [path.join(engine, 'Plugins')] }), []);
  const proxied = game({ 'game.exe': exe64() });
  assert.deepEqual(inspect({ gameDir: proxied, exe: path.join(proxied, 'game.exe'), proxied: true }), []);
});

test('only the exe folder and the given dll folders are read, never a nested one', () => {
  const root = game({ 'game.exe': exe64(), 'steam_api64.dll': dllOf('x64') });
  write(path.join(root, 'old', 'copy'), 'steam_api64.dll', Buffer.alloc(0));
  assert.deepEqual(inspect({ gameDir: root, exe: path.join(root, 'game.exe'), dllDirs: [root] }), []);
});

test('an exe that no longer exists is not judged', () => {
  const root = game({ 'steam_api64.dll': dllOf('x64') });
  assert.deepEqual(inspect({ gameDir: root, exe: path.join(root, 'gone.exe'), dllDirs: [root] }), []);
});

// ---- the Game Health row -------------------------------------------------------------------------

function emulatedGame(overrides = {}) {
  return {
    appid: '367520',
    name: 'Hollow Knight',
    source: 'Goldberg',
    gameDir: 'C:/Jeux/Hollow Knight',
    gameDirExists: true,
    installed: true,
    exe: 'C:/Jeux/Hollow Knight/hollow_knight.exe',
    exeExists: true,
    achievements: { total: 63, unlocked: 12 },
    emulated: true,
    goldberg: {
      emulator: 'gbe',
      steamSettings: 'C:/Jeux/Hollow Knight/steam_settings',
      dllCount: 1,
      achievements: { expected: 63, found: 63, missing: [], missingIcons: [] },
      save: { exists: true, type: 'gbe', earned: 12, total: 63 },
      issues: [],
      ok: true,
    },
    tracking: { indexed: true, binary: 'hollow_knight.exe' },
    notifications: { transport: 'toast', progressMuted: false },
    playtime: { total: 7200, lastPlayed: 1750000000 },
    ...overrides,
  };
}

const row = (report) => report.checks.find((entry) => entry.id === 'readiness');
const damaged = { code: 'dll-damaged', file: 'steam_api64.dll', dir: 'C:/Jeux/Hollow Knight' };

test('a damaged emulator dll fails the row and offers the install of the emulator file', () => {
  const report = deriveHealth(emulatedGame({ readiness: [damaged] }));
  assert.equal(row(report).level, LEVEL.FAIL);
  assert.deepEqual(row(report).actions, [ACTION.INSTALL_RUNTIME]);
  assert.equal(row(report).blocking, false);
  assert.equal(report.state, STATE.ATTENTION);
  assert.equal(report.reason, 'emulator-files');
});

test('a bitness mismatch offers the same repair, a missing file offers none', () => {
  const bitness = deriveHealth(emulatedGame({ readiness: [{ code: 'dll-bitness', file: 'steam_api64.dll', dir: 'x', found: 32, wanted: 64 }] }));
  assert.deepEqual(row(bitness).actions, [ACTION.INSTALL_RUNTIME]);
  const missing = deriveHealth(emulatedGame({ readiness: [{ code: 'dll-not-beside-exe', wanted: 'steam_api64.dll', dir: 'x' }] }));
  assert.equal(row(missing).level, LEVEL.FAIL);
  assert.deepEqual(row(missing).actions, []);
  const other = deriveHealth(emulatedGame({ readiness: [{ code: 'dll-other-arch', file: 'steam_api.dll', wanted: 'steam_api64.dll', dir: 'x', bits: 64, otherBits: 32 }] }));
  assert.deepEqual(row(other).actions, []);
});

test('a program outside the folder is a warning that points at locating the game', () => {
  const report = deriveHealth(emulatedGame({ readiness: [{ code: 'exe-outside', dir: 'C:/Jeux/Other', exe: 'hollow_knight.exe' }] }));
  assert.equal(row(report).level, LEVEL.WARN);
  assert.deepEqual(row(report).actions, [ACTION.CHOOSE_EXE]);
  assert.equal(report.reason, 'emulator-files');
});

test('a healthy emulated game has no readiness row at all', () => {
  const report = deriveHealth(emulatedGame({ readiness: [] }));
  assert.equal(row(report), undefined);
  assert.equal(report.state, STATE.READY);
});

test('no alarm without an emulator on disk, or when something else serves the game', () => {
  const findings = [damaged];
  assert.equal(row(deriveHealth(emulatedGame({ emulated: false, goldberg: null, readiness: findings }))), undefined);
  assert.equal(row(deriveHealth(emulatedGame({ officialPlatform: true, readiness: findings }))), undefined);
  assert.equal(row(deriveHealth(emulatedGame({ steamClientServed: true, readiness: findings }))), undefined);
  const noSetup = emulatedGame({ readiness: findings });
  noSetup.goldberg = { ...noSetup.goldberg, steamSettings: '', dllCount: 0, runtimeDlls: [] };
  assert.equal(row(deriveHealth(noSetup)), undefined);
  const noAchievements = emulatedGame({ readiness: findings, achievements: { total: 0, unlocked: 0, none: true } });
  assert.equal(row(deriveHealth(noAchievements)), undefined);
  const mod = emulatedGame({ readiness: findings });
  mod.goldberg = { ...mod.goldberg, issues: [{ level: 'info', code: 'SAVE_WITHOUT_EMULATOR', message: 'x' }] };
  assert.equal(row(deriveHealth(mod)), undefined);
});

test('the findings are kept whole in the technical details', () => {
  assert.deepEqual(deriveHealth(emulatedGame({ readiness: [damaged] })).technical.readiness, [damaged]);
  assert.deepEqual(deriveHealth(emulatedGame()).technical.readiness, []);
});

// ---- the account name AW Next wrote --------------------------------------------------------------

const accountIssue = { level: 'warning', code: 'BAD_USER_CONFIG', message: 'configs.user.ini is missing account_name and/or language under [user::general].' };

function withAccountIssue(extra = {}, code = accountIssue) {
  const base = emulatedGame();
  return { ...base, goldberg: { ...base.goldberg, issues: [code], ...extra } };
}

test('an account name missing from a setup AW Next wrote warns and offers the settings step', () => {
  const report = deriveHealth(withAccountIssue({ awManaged: true }));
  assert.equal(row(report).level, LEVEL.WARN);
  assert.deepEqual(row(report).params.findings, [{ code: 'account-missing' }]);
  assert.deepEqual(row(report).actions, [ACTION.WRITE_CONFIG]);
  const emulator = report.checks.find((entry) => entry.id === 'emulator');
  assert.equal(emulator.level, LEVEL.OK, 'the same fact is not said twice');
  assert.equal(report.reason, 'emulator-files');
});

test('a missing configs.user.ini is the same finding', () => {
  const report = deriveHealth(withAccountIssue({ awManaged: true }, { level: 'warning', code: 'NO_USER_CONFIG', message: 'x' }));
  assert.deepEqual(row(report).params.findings, [{ code: 'account-missing' }]);
});

test('no alarm for the account name in a setup AW Next did not write', () => {
  const report = deriveHealth(withAccountIssue({ awManaged: false }));
  assert.equal(row(report), undefined);
  const emulator = report.checks.find((entry) => entry.id === 'emulator');
  assert.equal(emulator.level, LEVEL.INFO, 'still the optional-settings note it always was');
  assert.deepEqual(emulator.params.settingsNotes, true);
});

test('no alarm when the account name is there in a setup AW Next wrote', () => {
  const report = deriveHealth(withAccountIssue({ awManaged: true }, { level: 'info', code: 'SAVE_PRESENT', message: 'x' }));
  assert.equal(row(report), undefined);
});
