'use strict';

/*
  An Electron or NW.js game loads steam_api from beside its native Steam module (greenworks,
  steamworks.js), four to six levels below the game folder. AW's walks stopped short of it, so the
  dll was never counted ("Emulator setup: none detected") and the fix wrote a root dll the module
  never opens (Vampire Survivors: resources/app/.webpack/main/native_modules/lib).
*/

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('fs');
const os = require('os');
const path = require('path');

const APP = path.join(__dirname, '..', '..', 'app');
const electronLayout = require(path.join(APP, 'util', 'electronLayout.js'));
const crackLoaderDetect = require(path.join(APP, 'util', 'crackLoaderDetect.js'));
const goldberg = require(path.join(APP, 'parser', 'goldberg.js'));
const gbeInstaller = require(path.join(APP, 'parser', 'gbeInstaller.js'));
const gameHealthRepair = require(path.join(APP, 'util', 'gameHealthRepair.js'));
const gameHealth = require(path.join(APP, 'util', 'gameHealth.js'));
const emulatorFixEligibility = require(path.join(APP, 'util', 'emulatorFixEligibility.js'));

const APPID = '1794680';
const VALVE_DLL = Buffer.from('MZ valve steam api, no emulator marker');
const GBE_DLL = Buffer.from('MZ gbe build ... steam_settings ... GSE Saves');
const WEBPACK_LIB = 'resources/app/.webpack/main/native_modules/lib';
const STEAMWORKS_JS = 'resources/app/node_modules/steamworks.js/dist';
const GREENWORKS = 'resources/app/node_modules/greenworks/lib';

const tmpDirs = [];
test.after(() => {
  for (const dir of tmpDirs) fs.rmSync(dir, { recursive: true, force: true });
});

function release(layout) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-electron-module-'));
  tmpDirs.push(dir);
  for (const [rel, content] of Object.entries(layout)) {
    const file = path.join(dir, ...rel.split('/'));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  }
  return dir;
}

const at = (dir, rel) => path.join(dir, ...rel.split('/'));

function settings(prefix) {
  return {
    [`${prefix}steam_settings/steam_appid.txt`]: APPID,
    [`${prefix}steam_settings/achievements.json`]: JSON.stringify([{ name: 'ACH_1', displayName: 'One', description: 'd', hidden: '0', icon: '', icongray: '' }]),
  };
}

// The game folder an Electron build ships: the exe, Chromium's files and resources/app.
function electronGame(extra) {
  return { 'VampireSurvivors.exe': 'MZ electron', 'ffmpeg.dll': 'MZ', 'resources/app/package.json': '{}', ...extra };
}

// The emulator build installDlls copies from, as ensureEmulatorDlls would hand it over.
function cachedBuild() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-electron-gbe-'));
  tmpDirs.push(dir);
  fs.writeFileSync(path.join(dir, 'steam_api64.dll'), GBE_DLL);
  fs.writeFileSync(path.join(dir, 'steam_api.dll'), GBE_DLL);
  return { tag: 'test', x64: path.join(dir, 'steam_api64.dll'), x86: path.join(dir, 'steam_api.dll') };
}

// What the Game Health panel builds from the diagnosis before deriving the report.
function health(dir) {
  const emu = goldberg.detectEmulator(dir);
  const report = goldberg.diagnose({ gameDir: dir, appid: APPID, schema: null, savesRoots: [], shortcutExes: () => [] });
  const signals = {
    appid: APPID,
    name: 'Vampire Survivors',
    source: 'Goldberg',
    gameDir: dir,
    gameDirExists: true,
    installed: true,
    exe: path.join(dir, 'VampireSurvivors.exe'),
    exeExists: true,
    achievements: { total: 1, unlocked: 0 },
    emulated: true,
    goldberg: { ...report, dllCount: emu.dll.length },
    tracking: { indexed: true, binary: 'VampireSurvivors.exe' },
    playtime: { total: 0, lastPlayed: 0 },
  };
  return { emu, report, derived: gameHealth.deriveHealth(signals) };
}

// Game Health's "Install the emulator file", from plan to disk, without the download.
function installRuntime(dir, steamSettings) {
  const plan = gameHealthRepair.planRuntimeInstall({ gbeInstaller, gameDir: dir, exePath: path.join(dir, 'VampireSurvivors.exe'), steamSettings, arch: 'x64' });
  gbeInstaller.installDlls({ dllDirs: plan.dirs, dlls: cachedBuild(), writeIfMissing: plan.arch, ensureArch: plan.arch });
  return plan;
}

test('the reported layout: the module folder is the dll folder, and the fix lands there', () => {
  const dir = release(
    electronGame({
      [`${WEBPACK_LIB}/greenworks-win64.node`]: 'MZ node module',
      [`${WEBPACK_LIB}/steam_api64.dll`]: VALVE_DLL,
      ...settings(`${WEBPACK_LIB}/`),
    })
  );
  const lib = at(dir, WEBPACK_LIB);

  assert.deepEqual(electronLayout.nativeModuleDllDirs(dir), [lib]);
  assert.ok(crackLoaderDetect.engineDllDirs(dir).includes(lib), 'every fix path reads the engine folders');

  const before = health(dir);
  assert.deepEqual(before.report.dllDirs, [lib], 'the dll beside the module is counted');
  assert.equal(before.report.steamSettings, at(dir, `${WEBPACK_LIB}/steam_settings`));
  const inert = before.report.issues.find((issue) => issue.code === 'RUNTIME_DLL_NOT_EMULATOR');
  assert.ok(inert, `Valve's dll there is called out (got ${before.report.issues.map((issue) => issue.code).join(' ')})`);
  assert.ok(before.derived.actions.includes(gameHealth.ACTION.INSTALL_RUNTIME));

  const plan = installRuntime(dir, before.report.steamSettings);
  assert.deepEqual(plan.dirs, [lib], 'nothing goes to the game root, which the module never reads');
  assert.ok(crackLoaderDetect.isEmulatorDll(path.join(lib, 'steam_api64.dll')));
  assert.deepEqual(fs.readFileSync(path.join(lib, 'steam_api64.dll.bak')), VALVE_DLL, "Valve's dll is kept as .bak");
  assert.ok(!fs.existsSync(path.join(dir, 'steam_api64.dll')));

  const after = health(dir);
  assert.equal(after.emu.dll.length, 1);
  assert.equal(after.report.settingsBesideDll, true);
  assert.ok(!after.report.issues.some((issue) => issue.code === 'RUNTIME_DLL_NOT_EMULATOR'));
  assert.notEqual(after.derived.reason, 'emulator-runtime-missing');
  assert.notEqual(after.derived.checks.find((check) => check.id === 'emulator').level, gameHealth.LEVEL.FAIL, 'no longer "none detected"');
});

test('the module dll gone: Game Health installs it beside the module, not at the root', () => {
  const dir = release(electronGame({ [`${WEBPACK_LIB}/greenworks-win64.node`]: 'MZ node module', ...settings(`${WEBPACK_LIB}/`) }));
  const lib = at(dir, WEBPACK_LIB);

  const before = health(dir);
  assert.equal(before.derived.reason, 'emulator-runtime-missing');
  const plan = installRuntime(dir, before.report.steamSettings);
  assert.deepEqual(plan.dirs, [lib]);
  assert.ok(!fs.existsSync(path.join(dir, 'steam_api64.dll')));

  const after = health(dir);
  assert.deepEqual(after.report.dllDirs, [lib]);
  assert.notEqual(after.derived.reason, 'emulator-runtime-missing');
});

test('steamworks.js: the win64 folder is found, the Linux and macOS builds beside it are not', () => {
  const dir = release(
    electronGame({
      [`${STEAMWORKS_JS}/win64/steamworksjs.win32-x64-msvc.node`]: 'MZ node module',
      [`${STEAMWORKS_JS}/win64/steam_api64.dll`]: GBE_DLL,
      ...settings(`${STEAMWORKS_JS}/win64/`),
      [`${STEAMWORKS_JS}/linux64/steamworksjs.linux-x64-gnu.node`]: 'ELF',
      [`${STEAMWORKS_JS}/osx/steamworksjs.darwin-x64.node`]: 'macho',
      'resources/app/node_modules/left-pad/index.js': '',
    })
  );
  const win64 = at(dir, `${STEAMWORKS_JS}/win64`);
  assert.deepEqual(electronLayout.nativeModuleDllDirs(dir), [win64]);
  const emu = goldberg.detectEmulator(dir);
  assert.equal(emu.type, 'gbe');
  assert.deepEqual(emu.dll, [path.join(win64, 'steam_api64.dll')]);
  assert.equal(emu.steamSettings, path.join(win64, 'steam_settings'));
  assert.deepEqual(gbeInstaller.runtimeDllDirs({ gameDir: dir, exePath: path.join(dir, 'VampireSurvivors.exe') }), [win64]);
});

test('greenworks in node_modules: both architectures sit in lib, which is the one folder', () => {
  const dir = release(
    electronGame({
      [`${GREENWORKS}/greenworks-win32.node`]: 'MZ',
      [`${GREENWORKS}/greenworks-win64.node`]: 'MZ',
      [`${GREENWORKS}/steam_api.dll`]: GBE_DLL,
      [`${GREENWORKS}/steam_api64.dll`]: GBE_DLL,
      ...settings(`${GREENWORKS}/`),
    })
  );
  const lib = at(dir, GREENWORKS);
  assert.deepEqual(electronLayout.nativeModuleDllDirs(dir), [lib]);
  assert.equal(goldberg.detectEmulator(dir).dll.length, 2);
  assert.ok(emulatorFixEligibility.hasSteamApiDll(dir));
  const existing = emulatorFixEligibility.findExistingFix(dir);
  assert.equal(existing && existing.kind, 'steam-settings', 'the right-click fix offers a re-apply, not a first setup');
  const report = goldberg.diagnose({ gameDir: dir, appid: APPID, schema: null, savesRoots: [], shortcutExes: () => [] });
  assert.ok(!report.issues.some((issue) => issue.code === 'RUNTIME_DLL_NOT_EMULATOR'));
});

test('a game with its dll at the root is unchanged', () => {
  const dir = release({ 'Game.exe': 'MZ', 'steam_api64.dll': GBE_DLL, ...settings('') });
  assert.deepEqual(electronLayout.nativeModuleDllDirs(dir), []);
  assert.deepEqual(gbeInstaller.runtimeDllDirs({ gameDir: dir, dllPaths: [path.join(dir, 'steam_api64.dll')], exePath: path.join(dir, 'Game.exe') }), [dir]);
  assert.deepEqual(goldberg.detectEmulator(dir).dll, [path.join(dir, 'steam_api64.dll')]);
});

test('an Electron game already working from a root dll keeps it: a module with no dll is not a target', () => {
  // With no dll beside it the module finds the root one through the current directory.
  const dir = release(electronGame({ 'steam_api64.dll': GBE_DLL, ...settings(''), [`${WEBPACK_LIB}/greenworks-win64.node`]: 'MZ' }));
  assert.deepEqual(electronLayout.nativeModuleDllDirs(dir), []);
  assert.deepEqual(gbeInstaller.runtimeDllDirs({ gameDir: dir, dllPaths: [path.join(dir, 'steam_api64.dll')], exePath: path.join(dir, 'VampireSurvivors.exe') }), [dir]);
});

test('only Steam packages are entered in node_modules', () => {
  const dir = release(
    electronGame({
      'resources/app/node_modules/some-addon/build/Release/addon.node': 'MZ',
      'resources/app/node_modules/some-addon/build/Release/steam_api64.dll': VALVE_DLL,
      'resources/app/node_modules/@scope/steamworks-ffi/win64/steam.node': 'MZ',
      'resources/app/node_modules/@scope/steamworks-ffi/win64/steam_api64.dll': VALVE_DLL,
    })
  );
  assert.deepEqual(electronLayout.nativeModuleDllDirs(dir), [at(dir, 'resources/app/node_modules/@scope/steamworks-ffi/win64')]);
});
