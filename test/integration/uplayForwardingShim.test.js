'use strict';

/*
  RELOADED's Uplay R1 layout (Far Cry 4, two players): uplay_r1_loader64.dll is a shim whose 94
  exports all forward to uplay_r164.dll, the crack's real emulator, beside it. Swapping the shim for
  AW Next's loader takes that module out of the game, which then quits within seconds. Replayed from
  synthetic files: the fix is refused before any write on every entry point, Game Health says why,
  and a folder an earlier fix already broke is offered its loader back.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const { peWithForwarders, peWithExports } = require('../helpers/fakePe.js');
const pe = require('../../app/util/pe.js');
const uplayR2 = require('../../app/parser/uplayR2.js');
const installer = require('../../app/parser/uplayR2Installer.js');
const gameHealth = require('../../app/util/gameHealth.js');

if (!process.env.APPDATA) process.env.APPDATA = path.join(os.tmpdir(), 'aw-uplay-shim-appdata');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-uplay-shim-'));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

const APP = path.join(__dirname, '..', '..', 'app');
const R1_LOADER = 'uplay_r1_loader64.dll';
const OUR_R1_LOADER = path.join(APP, 'resources', 'uplayR1', R1_LOADER);
const R1_CACHE = { files: Object.fromEntries(installer.loaderNamesFor('r1').map((name) => [name, path.join(APP, 'resources', 'uplayR1', name)])) };
const UPLAY_API = ['UPLAY_ACH_EarnAchievement', 'UPLAY_ACH_GetAchievements', 'UPLAY_Init', 'UPLAY_Start'];

const shimBytes = (module = 'uplay_r164') => peWithForwarders(Object.fromEntries(UPLAY_API.map((name) => [name, `${module}.${name}`])));

function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
}

let counter = 0;
// Far Cry 4 RELOADED's bin folder: the game's launcher, the shim, the crack and its orbit_api.ini.
function reloadedBin({ crack = true, crackApi = UPLAY_API } = {}) {
  const bin = path.join(tmp, `fc4-${++counter}`, 'bin');
  write(path.join(bin, 'FarCry4.exe'), peWithExports([]));
  write(path.join(bin, R1_LOADER), shimBytes());
  if (crack) write(path.join(bin, 'uplay_r164.dll'), peWithExports(crackApi));
  write(path.join(bin, 'orbit_api.ini'), '[Orbit]\nGameId = 420\n\n[Settings]\nUserName = RLD!\n');
  return bin;
}

// The folder after an older AW Next swapped the shim: its snapshot holds the shim, our loader runs.
function brokenBin() {
  const bin = reloadedBin();
  const backup = uplayR2.createSetupBackup({ gameDir: bin, files: [path.join(bin, R1_LOADER), path.join(bin, 'upc_r1.ini')] });
  fs.copyFileSync(OUR_R1_LOADER, path.join(bin, R1_LOADER));
  write(path.join(bin, 'upc_r1.ini'), '[Uplay]\nLogging = 1\n');
  return { bin, backup };
}

function listing(dir) {
  return fs
    .readdirSync(dir, { recursive: true })
    .map(String)
    .sort();
}

test('the export table names the module every export forwards to', () => {
  const file = write(path.join(tmp, 'exports', 'shim.dll'), shimBytes());
  assert.deepEqual(pe.readExportForwarders(file), { total: 4, modules: { uplay_r164: 4 } });
  const normal = write(path.join(tmp, 'exports', 'normal.dll'), peWithForwarders({ UPLAY_Start: '', UPLAY_Init: '' }));
  assert.deepEqual(pe.readExportForwarders(normal), { total: 2, modules: {} });
  assert.deepEqual(pe.readExportForwarders(OUR_R1_LOADER).modules, {}, "AW Next's own loader serves its exports itself");
  assert.deepEqual(pe.readExportForwarders(path.join(tmp, 'exports', 'missing.dll')), { total: 0, modules: {} });
});

test('a forwarding shim is told apart from a normal loader and from a real Uplay module', () => {
  const bin = reloadedBin();
  const shim = uplayR2.forwardingShim(path.join(bin, R1_LOADER));
  assert.equal(path.basename(shim.target), 'uplay_r164.dll');
  assert.deepEqual([shim.forwarded, shim.total], [4, 4]);

  // The same loader names, but serving its own exports: AW Next's build, or a real Uplay dll.
  const own = path.join(tmp, `own-${++counter}`);
  fs.mkdirSync(own, { recursive: true });
  fs.copyFileSync(OUR_R1_LOADER, path.join(own, R1_LOADER));
  write(path.join(own, 'uplay_r164.dll'), peWithExports(UPLAY_API));
  assert.equal(uplayR2.forwardingShim(path.join(own, R1_LOADER)), null);
  assert.equal(uplayR2.forwardingShim(path.join(bin, 'uplay_r164.dll')), null, 'the real crack exports, it forwards nothing');

  // Forwarders alone prove nothing: the target must be beside it and serve the Uplay API.
  assert.equal(uplayR2.forwardingShim(path.join(reloadedBin({ crack: false }), R1_LOADER)), null);
  assert.equal(uplayR2.forwardingShim(path.join(reloadedBin({ crackApi: ['DllMain'] }), R1_LOADER)), null);
});

test('the shim counts as emulator evidence, so Game Health diagnoses the Uplay layer', () => {
  const bin = reloadedBin();
  fs.rmSync(path.join(bin, 'orbit_api.ini'));
  assert.equal(uplayR2.hasEmulatorEvidence(bin), true);
  assert.equal(uplayR2.isUplayR2Game({ gameDir: bin, source: 'Steam' }, '298110'), true);
});

test('planning the fix over a shim refuses before any file is touched', () => {
  const bin = reloadedBin();
  const before = listing(bin);
  const plan = installer.planInstall({ gameDir: bin, dlls: R1_CACHE, trustedInstall: true });
  assert.equal(plan.safe, false);
  assert.deepEqual(plan.issues.map((issue) => issue.code), ['LOADER_FORWARDS_TO_CRACK']);
  assert.equal(path.basename(plan.issues[0].target), 'uplay_r164.dll');
  assert.throws(() => installer.installDlls({ plan }), /LOADER_FORWARDS_TO_CRACK/);
  assert.deepEqual(listing(bin), before);
});

test('the transaction itself refuses a shim folder, with or without a plan (the scan path)', () => {
  const bin = reloadedBin();
  const before = listing(bin);
  const shimBefore = fs.readFileSync(path.join(bin, R1_LOADER));
  const call = () =>
    installer.repairInstallation({ gameDir: bin, steamAppid: 298110, schema: { achievement: { list: [] } }, prefix: 'ACH_' });
  assert.throws(call, (error) => error.code === 'LOADER_FORWARDS_TO_CRACK' && /left untouched/.test(error.message));
  assert.deepEqual(listing(bin), before, 'no backup folder, ini or schema was written');
  assert.deepEqual(fs.readFileSync(path.join(bin, R1_LOADER)), shimBefore);
  // A scan with nobody watching never swaps a loader that is in place either.
  assert.equal(installer.mayReplaceLoaderUnattended({ loaderPaths: [path.join(bin, R1_LOADER)] }), false);
});

test('the diagnosis names the shim and offers nothing to repair', () => {
  const bin = reloadedBin();
  const report = uplayR2.diagnose({ gameDir: bin, appid: '298110', name: 'Far Cry 4' });
  assert.deepEqual(report.issues.map((issue) => issue.code), ['LOADER_FORWARDS_TO_CRACK']);
  assert.equal(report.forwardingShim.replaced, false);
  assert.match(report.issues[0].message, /uplay_r164\.dll/);
});

test('a folder an earlier fix broke is recognised, and its snapshot puts the shim back', () => {
  const { bin, backup } = brokenBin();
  const state = uplayR2.forwardingShimState(bin);
  assert.equal(state.replaced, true);
  assert.equal(state.backup.dir, backup.backupDir);

  const report = uplayR2.diagnose({ gameDir: bin, appid: '298110', name: 'Far Cry 4' });
  assert.deepEqual(report.issues.map((issue) => issue.code), ['FORWARDING_LOADER_REPLACED']);
  const plan = installer.planInstall({ gameDir: bin, dlls: R1_CACHE, trustedInstall: true });
  assert.deepEqual(plan.issues.map((issue) => issue.code), ['FORWARDING_LOADER_REPLACED']);
  assert.throws(() => installer.repairInstallation({ gameDir: bin, steamAppid: 298110 }), (error) => error.code === 'FORWARDING_LOADER_REPLACED');

  uplayR2.restoreConfigBackup({ dir: bin, backup: state.backup });
  assert.deepEqual(fs.readFileSync(path.join(bin, R1_LOADER)), shimBytes());
  assert.equal(fs.existsSync(path.join(bin, 'upc_r1.ini')), false);
  assert.equal(uplayR2.forwardingShimState(bin).replaced, false, 'back to the working release');
});

test('a later re-apply does not hide the snapshot that holds the shim', () => {
  const { bin, backup } = brokenBin();
  // A second repair snapshots AW Next's own loader, newer than the one holding the shim.
  const later = uplayR2.createSetupBackup({ gameDir: bin, files: [path.join(bin, R1_LOADER)], backupDir: path.join(bin, '.aw-backups', '9999-later') });
  assert.ok(later);
  assert.equal(uplayR2.forwardingShimState(bin).backup.dir, backup.backupDir);
});

// The signals the panel builds for these folders, with the Steam crack beside them serving nothing.
function healthFor(bin, overrides = {}) {
  return gameHealth.deriveHealth({
    appid: '298110',
    name: 'Far Cry 4',
    gameDir: bin,
    gameDirExists: true,
    installed: true,
    exe: path.join(bin, 'FarCry4.exe'),
    exeExists: true,
    isUbisoft: true,
    achievements: { total: 57, unlocked: 0 },
    playtime: { total: 5513, lastPlayed: 1797589199 },
    uplay: uplayR2.diagnose({ gameDir: bin, appid: '298110', name: 'Far Cry 4' }),
    crackLoader: null,
    ...overrides,
  });
}

test('Game Health explains the shim and offers no fix at all', () => {
  const report = healthFor(reloadedBin());
  const row = report.checks.find((check) => check.id === 'uplay');
  assert.equal(row.level, gameHealth.LEVEL.FAIL);
  assert.deepEqual(row.actions, []);
  assert.equal(report.reason, 'uplay-forwarding-shim');
  assert.deepEqual([row.params.loader, row.params.target], [R1_LOADER, 'uplay_r164.dll']);
  assert.equal(report.state, gameHealth.STATE.NOT_TRACKING);
  assert.ok(!report.actions.includes(gameHealth.ACTION.REPAIR_UPLAY));
});

test('the shim outranks a Steam crack row that would point at the Ubisoft fix', () => {
  const report = healthFor(reloadedBin(), { crackLoader: { name: 'RELOADED', replaceable: true }, isUbisoft: false, ubisoftSteam: true });
  assert.equal(report.reason, 'uplay-forwarding-shim');
  assert.ok(!report.actions.includes(gameHealth.ACTION.REPAIR_UPLAY));
  assert.ok(!report.actions.includes(gameHealth.ACTION.SWITCH_RUNTIME));
});

test('Game Health offers the broken folder its loader back', () => {
  const report = healthFor(brokenBin().bin);
  const row = report.checks.find((check) => check.id === 'uplay');
  assert.deepEqual(row.actions, [gameHealth.ACTION.RESTORE_UPLAY_LOADER]);
  assert.equal(report.reason, 'uplay-forwarding-shim-replaced');
  assert.equal(report.technical.uplay.forwardingShim.replaced, true);
});

// ui/uplayRepair.js is a classic page script: run it with the globals the window gives it.
// `choices` answers the dialogs in order; 0 after the list runs out.
function rendererRepair({ choices = [] } = {}) {
  const dialogs = [];
  const restored = [];
  const context = {
    require,
    path,
    fs,
    appPath: APP,
    uplayR2,
    uplayR2Installer: installer,
    t: (key, english, french, params = {}) => english.replace(/\{(\w+)\}/g, (_, name) => params[name]),
    setGameBoxBusy() {},
    remote: { getCurrentWindow: () => null, dialog: { showMessageBoxSync: (_, options) => (dialogs.push(options || _), choices[dialogs.length - 1] || 0) } },
    journaledRepair: async (_appid, _action, _roots, run) => {
      const result = run();
      restored.push(result);
      return result;
    },
    repairJournal: { gbeRoots: () => [] },
  };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(APP, 'ui', 'uplayRepair.js'), 'utf8'), context);
  return { context, dialogs, restored };
}

test('the one renderer entry point (context menu, Game Health, Fix all, Settings) refuses with the warning', async () => {
  const bin = reloadedBin();
  const before = listing(bin);
  const { context, dialogs } = rendererRepair();
  const result = await context.applyUplayR2Repair({ game: { name: 'Far Cry 4', gameDir: bin }, gameDir: bin, appid: '298110', interactive: true });
  assert.equal(result, null);
  assert.equal(dialogs.length, 1, 'one warning, no mapping or confirmation dialog before it');
  assert.equal(dialogs[0].type, 'warning');
  assert.equal(dialogs[0].title, 'The Ubisoft fix can’t be used on this game');
  assert.match(dialogs[0].message, /uplay_r1_loader64\.dll\) only passes every call on to uplay_r164\.dll/);
  assert.match(dialogs[0].message, /stops the game from starting/);
  assert.deepEqual(listing(bin), before);

  // Fix all and the Settings batch run it unattended: refused with a reason, nothing written.
  await assert.rejects(
    context.applyUplayR2Repair({ game: { gameDir: bin }, gameDir: bin, appid: '298110', interactive: false }),
    (error) => error.code === 'LOADER_FORWARDS_TO_CRACK'
  );
  assert.deepEqual(listing(bin), before);
});

test('on a broken folder the refusal offers the restore, and pressing it puts the shim back', async () => {
  const { bin } = brokenBin();
  // Restore… on the warning, then Restore (button 0) on the confirmation listing the files.
  const { context, dialogs } = rendererRepair({ choices: [1, 0] });
  await context.applyUplayR2Repair({ game: { gameDir: bin }, gameDir: bin, appid: '298110', interactive: true });
  assert.match(dialogs[0].message, /does not start without it/);
  assert.equal(dialogs[1].title, 'Restore Uplay R1/R2 configuration', 'the restore lists its files before writing');
  assert.ok(fs.readFileSync(path.join(bin, R1_LOADER)).equals(shimBytes()), 'the shim is back');
});

test('every renderer caller of the Uplay fix goes through applyUplayR2Repair', () => {
  const { rendererSource } = require('../helpers/rendererSource.js');
  const source = rendererSource();
  const transactions = source.match(/uplayR2Installer\.repairInstallation\(/g) || [];
  assert.equal(transactions.length, 1, 'the renderer has one Uplay transaction, behind the refusal');
  assert.match(source, /async function applyUplayR2Repair[\s\S]{0,800}uplayR2\.forwardingShimState\(gameDir\)/);
});
