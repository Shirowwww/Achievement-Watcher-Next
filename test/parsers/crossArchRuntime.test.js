'use strict';

/*
  Dark Souls III (374320) as a player exported it (04/12/2026): a 64-bit DarkSoulsIII.exe, CODEX's
  loader as steam_api64.dll with Valve's original kept as steam_api64.cdx, a GBE Fork build as the
  x86 steam_api.dll the game never loads, and a steam_settings beside them. Game Health called it
  "GBE Fork" with a green check while three unlocks in game reached nothing.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { peWithImports, peWithSections, signedPe } = require('../helpers/fakePe');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-cross-arch-'));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

const goldberg = require('../../app/parser/goldberg.js');
const gbe = require('../../app/parser/gbeInstaller.js');
const gameHealth = require('../../app/util/gameHealth.js');
const gameHealthRepair = require('../../app/util/gameHealthRepair.js');

const APPID = '374320';
const CODEX_LOADER = peWithSections(['.text', '.rdata', '.data', '.cdx']);
const VALVE_ORIGINAL = signedPe({ body: 'valve steam_api64' });
const SCHEMA = { achievement: { total: 1, list: [{ name: 'ACH_01', displayName: 'First', description: 'first', hidden: 0 }] } };

// A 32-bit GBE build: the PE header says x86 and the bytes carry the steam_settings marker.
function x86EmulatorDll() {
  const bytes = Buffer.concat([peWithImports(['KERNEL32.dll'], { pe32: true }), Buffer.from('gbe reads steam_settings', 'latin1')]);
  return bytes;
}

let count = 0;
function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
}

function ds3Install({ exeImports = ['KERNEL32.dll', 'steam_api64.dll'], pe32 = false } = {}) {
  const dir = path.join(tmp, `Dark Souls 3 ${++count}`, 'Game');
  const exe = write(path.join(dir, 'DarkSoulsIII.exe'), peWithImports(exeImports, { pe32 }));
  write(path.join(dir, 'steam_api64.dll'), CODEX_LOADER);
  write(path.join(dir, 'steam_api64.cdx'), VALVE_ORIGINAL);
  write(path.join(dir, 'steam_api.dll'), x86EmulatorDll());
  write(path.join(dir, 'steam_api.dll.bak'), 'codex x86 loader');
  const settings = path.join(dir, 'steam_settings');
  write(path.join(settings, 'achievements.json'), '[{"name":"ACH_01","displayName":"First","description":"first","hidden":"0","icon":"","icongray":""}]');
  write(path.join(settings, 'steam_appid.txt'), APPID);
  write(path.join(settings, 'configs.main.ini'), '[main::connectivity]\noffline=0\n');
  return { dir, exe, settings };
}

const diagnose = (install, exe) => goldberg.diagnose({ gameDir: install.dir, appid: APPID, schema: SCHEMA, exe, savesRoots: [] });
const foreignIssue = (report) => report.issues.find((issue) => issue.code === 'RUNTIME_DLL_NOT_EMULATOR');

test('a 64-bit game whose steam_api64.dll is a crack is not set up, whatever its x86 dll holds', () => {
  const install = ds3Install();
  const report = diagnose(install, install.exe);
  const issue = foreignIssue(report);

  assert.ok(issue, 'the x86 GBE build does not make the folder emulated');
  assert.equal(issue.level, 'error');
  assert.equal(issue.data.loadedDll, 'steam_api64.dll');
  assert.match(issue.message, /DarkSoulsIII\.exe is 64-bit and loads steam_api64\.dll/);
  assert.deepEqual(report.foreignRuntimeDirs, [install.dir]);
});

test('Game Health blocks on that folder and offers the emulator file install', () => {
  const install = ds3Install();
  const report = diagnose(install, install.exe);
  const runtimeDlls = gbe.describeRuntimeDlls({ dllDirs: report.dllDirs });
  const health = gameHealth.deriveHealth({
    appid: APPID,
    name: 'DARK SOULS III',
    source: 'Manual',
    manual: true,
    gameDir: install.dir,
    gameDirExists: true,
    exe: install.exe,
    exeExists: true,
    emulated: true,
    processTracking: true,
    achievements: { total: 43, unlocked: 0 },
    saveSources: [{ source: 'Manual', path: `C:/Users/Public/Documents/Steam/CODEX/${APPID}`, exists: true }],
    goldberg: { ...report, dllCount: 2, runtimeDlls },
    playtime: { total: 702, lastPlayed: 1796389135 },
  });
  const row = health.checks.find((check) => check.id === 'emulator');

  assert.equal(row.level, gameHealth.LEVEL.FAIL, 'not "Emulator setup: GBE Fork" with a green check');
  assert.equal(row.blocking, true);
  assert.ok(row.actions.includes(gameHealth.ACTION.INSTALL_RUNTIME));
  assert.equal(health.reason, 'emulator-runtime-foreign');
});

test('the same folder under a 32-bit exe that imports steam_api.dll still reads as set up', () => {
  const install = ds3Install({ exeImports: ['KERNEL32.dll', 'steam_api.dll'], pe32: true });

  assert.equal(foreignIssue(diagnose(install, install.exe)), undefined);
});

test('an exe that imports no steam_api dll, or no exe at all, keeps the folder-wide verdict', () => {
  const launcher = ds3Install({ exeImports: ['KERNEL32.dll'] });
  const noExe = ds3Install();

  assert.equal(foreignIssue(diagnose(launcher, launcher.exe)), undefined, 'a launcher proves nothing about the game');
  assert.equal(foreignIssue(diagnose(noExe, '')), undefined);
});

test('the install action replaces steam_api64.dll for the 64-bit exe, keeps a backup and leaves the .cdx alone', () => {
  const install = ds3Install();
  const cache = path.join(tmp, 'gbe-cache');
  const dlls = {
    x64: write(path.join(cache, 'steam_api64.dll'), 'aw gbe x64 reads steam_settings'),
    x86: write(path.join(cache, 'steam_api.dll'), 'aw gbe x86 reads steam_settings'),
  };
  const emu = goldberg.detectEmulator(install.dir);
  const installPlan = gameHealthRepair.planRuntimeInstall({ gbeInstaller: gbe, gameDir: install.dir, exePath: install.exe, steamSettings: install.settings, arch: 'x64' });
  const plan = gameHealthRepair.planRuntimeSwitch({ gbeInstaller: gbe, plan: installPlan, dllPaths: emu.dll });

  assert.equal(plan.file, 'steam_api64.dll');
  assert.ok(plan.replace.some((file) => path.basename(file) === 'steam_api64.dll'), 'the dll the game loads is a target');

  gbe.installDlls({ dllDirs: plan.dirs, dlls, only: plan.replace });

  assert.equal(fs.readFileSync(path.join(install.dir, 'steam_api64.dll'), 'latin1'), 'aw gbe x64 reads steam_settings');
  assert.ok(fs.readFileSync(path.join(install.dir, 'steam_api64.dll.bak')).equals(CODEX_LOADER), "CODEX's loader is kept as the backup");
  assert.ok(fs.readFileSync(path.join(install.dir, 'steam_api64.cdx')).equals(VALVE_ORIGINAL), 'the preserved original is untouched');
  assert.equal(fs.readFileSync(path.join(install.dir, 'steam_api.dll.bak'), 'latin1'), 'codex x86 loader', 'an existing backup is never overwritten');
  assert.equal(foreignIssue(diagnose(install, install.exe)), undefined, 'the folder reads as set up once the fix landed');
});
