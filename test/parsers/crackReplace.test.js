'use strict';

/*
  "Replace the crack with the emulator fix": a single game's explicit opt-in past a working scene
  crack. The gate still refuses every crack the swap would break, the crack's own files go into the
  fix's restore point and come back with it, and the unlocks earned under the crack stay visible.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const Module = require('node:module');
const { makeTempDir } = require('../helpers/tempDir');

const eligibility = require('../../app/util/emulatorFixEligibility.js');
const crackReplace = require('../../app/util/crackReplace.js');
const goldberg = require('../../app/parser/goldberg.js');

const tmp = makeTempDir('aw-crack-replace-');
const userData = path.join(tmp, 'userData');
fs.mkdirSync(path.join(userData, 'cfg'), { recursive: true });

const originalLoad = Module._load;
Module._load = function patchedLoad(request) {
  if (request === 'electron') return { ipcRenderer: { sendSync: () => false, invoke: async () => null, on() {}, send() {} } };
  if (request === '@electron/remote' || request.startsWith('@electron/remote/')) return { app: { getPath: () => userData } };
  return originalLoad.apply(this, arguments);
};
const achievements = require('../../app/parser/achievements.js');
Module._load = originalLoad;
achievements.initDebug({ isDev: false, userDataPath: userData });

let counter = 0;
function gameDir(files = {}) {
  const dir = path.join(tmp, `game-${++counter}`);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'game.exe'), 'stub');
  fs.writeFileSync(path.join(dir, 'steam_api64.dll'), 'crack runtime');
  for (const [name, body] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), body);
  }
  return dir;
}

const replace = (dir, source) => eligibility.inspect({ gameDir: dir, source, replaceCrack: true });

test('the replace opt-in accepts each scene crack that is its steam_api dll', () => {
  const cases = [
    ['Rune', 'steam_emu.ini', 'CODEX / RUNE / scene emulator'],
    ['Codex', 'steam_emu.ini', 'CODEX / RUNE / scene emulator'],
    ['Tenoke', 'tenoke.ini', 'TENOKE'],
    ['ALI213', 'ALI213.ini', 'ALI213'],
    ['Hoodlum', 'hlm.ini', 'Hoodlum / legacy emulator'],
  ];
  for (const [source, marker, loader] of cases) {
    const dir = gameDir({ [marker]: '[Settings]\nAppId=1234\n' });
    const result = replace(dir, source);
    assert.equal(result.eligible, true, `${source} may be replaced on request`);
    assert.equal(result.reason, 'replace-crack');
    assert.equal(result.crack.name, loader);
  }
});

test('without the opt-in, the same scene cracks stay refused (bulk and automatic paths)', () => {
  const dir = gameDir({ 'steam_emu.ini': '[Settings]\nAppId=1234\n' });
  assert.deepEqual(
    [eligibility.inspect({ gameDir: dir, source: 'Rune' }).reason, eligibility.inspect({ gameDir: dir }).reason],
    ['existing-source-fix', 'existing-fix']
  );
});

test('the opt-in still refuses OnlineFix, UniverseLAN, side-channel loaders and proxied runtimes', () => {
  const onlineFix = gameDir({ 'OnlineFix64.dll': 'proxy', 'OnlineFix.ini': '' });
  const sideChannel = gameDir({ 'SmartSteamEmu.ini': '' });
  const runeSteamclient = gameDir({ 'Steam/steamclient64.dll': 'client', 'Steam/steam_emu.ini': '' });
  const proxied = gameDir({ 'steamclient64.dll': 'built with steam_settings', 'steam_settings/steam_appid.txt': '1234' });

  assert.equal(replace(gameDir(), 'OnlineFix').reason, 'existing-source-fix');
  assert.equal(replace(gameDir(), 'UniverseLAN').reason, 'existing-source-fix');
  assert.equal(replace(onlineFix, 'Rune').existingFix.name, 'OnlineFix');
  assert.equal(replace(sideChannel, 'SmartSteamEmu').existingFix.name, 'SmartSteamEmu');
  assert.equal(replace(runeSteamclient, 'Rune').reason, 'existing-fix');
  assert.equal(replace(proxied, 'Rune').existingFix.kind, 'proxied-runtime');
  for (const dir of [onlineFix, sideChannel, runeSteamclient, proxied]) assert.equal(replace(dir, 'Rune').eligible, false);
});

test('the opt-in keeps the Ubisoft, official Steam and existing-setup guards', () => {
  const crack = { 'steam_emu.ini': '' };
  assert.equal(eligibility.inspect({ gameDir: gameDir(crack), source: 'Rune', isUbisoft: true, replaceCrack: true }).reason, 'ubisoft');
  assert.equal(replace(gameDir({ ...crack, 'uplay_r2_loader64.dll': 'stub' }), 'Rune').reason, 'uplay-r2');
  assert.equal(replace(gameDir(crack), 'Steam (Player)').reason, 'official-launcher');
  const setup = replace(gameDir({ 'steam_settings/steam_appid.txt': '1234' }), 'Rune');
  assert.equal(setup.eligible, false, 'a GBE setup already there is the re-apply entry, not this one');
  assert.equal(setup.existingFix.kind, 'steam-settings');
});

test("the crack's own files go into the restore point, and restoring it puts them back", () => {
  const dir = gameDir({ 'steam_emu.ini': 'rune ini', 'steam_api64.rne': 'valve original', 'readme.txt': 'game' });
  const backup = goldberg.backupSetup({ gameDir: dir, destinationRoot: path.join(tmp, 'backups') });

  const moved = crackReplace.moveCrackFilesIntoBackup({ dirs: [dir, dir], backupDir: backup.backupDir });

  assert.deepEqual(moved, [path.join(dir, 'steam_emu.ini')]);
  assert.equal(fs.existsSync(path.join(dir, 'steam_emu.ini')), false);
  assert.equal(fs.readFileSync(path.join(backup.backupDir, 'steam_emu.ini'), 'utf8'), 'rune ini');
  assert.ok(fs.existsSync(path.join(dir, 'steam_api64.rne')), 'the Valve original stays for the emulator to read');
  assert.ok(fs.existsSync(path.join(dir, 'readme.txt')), 'nothing the crack does not own moves');

  fs.writeFileSync(path.join(dir, 'steam_api64.dll'), 'gbe runtime');
  goldberg.restoreSetup({ backupDir: backup.backupDir, gameDir: dir });
  assert.equal(fs.readFileSync(path.join(dir, 'steam_emu.ini'), 'utf8'), 'rune ini');
  assert.equal(fs.readFileSync(path.join(dir, 'steam_api64.dll'), 'utf8'), 'crack runtime');
});

test("Game Health's Undo of the fix also puts the crack's files back where they were", async () => {
  const repairJournal = require('../../app/util/repairJournal.js');
  const dir = gameDir({ 'ALI213.ini': 'ali ini' });
  const backup = goldberg.backupSetup({ gameDir: dir, destinationRoot: path.join(tmp, 'backups') });
  const journal = { userDataPath: userData, appid: 'undo-1', label: 'emulator-fix', roots: repairJournal.gbeRoots({ runtimeDirs: [dir] }) };

  await repairJournal.record(journal, () => crackReplace.moveCrackFilesIntoBackup({ dirs: [dir], backupDir: backup.backupDir }));
  assert.equal(fs.existsSync(path.join(dir, 'ALI213.ini')), false);
  repairJournal.undo({ userDataPath: userData, appid: 'undo-1' });

  assert.equal(fs.readFileSync(path.join(dir, 'ALI213.ini'), 'utf8'), 'ali ini');
});

test('a move that fails halfway still lists the files already moved, so the restore brings them back', (t) => {
  const dir = gameDir({ 'steam_emu.ini': 'rune ini', 'sub/tenoke.ini': 'tenoke ini' });
  const backup = goldberg.backupSetup({ gameDir: dir, destinationRoot: path.join(tmp, 'backups') });
  const realCopy = fs.copyFileSync;
  let copies = 0;
  t.mock.method(fs, 'copyFileSync', (from, to) => {
    if (++copies === 2) throw new Error('disk full');
    return realCopy(from, to);
  });

  assert.throws(() => crackReplace.moveCrackFilesIntoBackup({ dirs: [dir, path.join(dir, 'sub')], backupDir: backup.backupDir }), /disk full/);
  t.mock.restoreAll();

  const listed = JSON.parse(fs.readFileSync(path.join(backup.backupDir, 'backup.json'), 'utf8')).files;
  assert.ok(listed.includes('steam_emu.ini'), 'the file moved before the failure is in the manifest');
  goldberg.restoreSetup({ backupDir: backup.backupDir, gameDir: dir });
  assert.equal(fs.readFileSync(path.join(dir, 'steam_emu.ini'), 'utf8'), 'rune ini');
});

test('without a restore point nothing is moved', () => {
  const dir = gameDir({ 'tenoke.ini': '' });
  assert.deepEqual(crackReplace.moveCrackFilesIntoBackup({ dirs: [dir], backupDir: path.join(tmp, 'missing') }), []);
  assert.ok(fs.existsSync(path.join(dir, 'tenoke.ini')));
});

function runeSave(appid, body) {
  const folder = path.join(tmp, 'Public', 'Documents', 'Steam', 'RUNE', appid);
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, 'achievements.ini'), body);
  return folder;
}

test('unlocks earned under the crack are carried into the GBE save, which keeps its own', async () => {
  const from = runeSave('1001', '[ACH_ONE]\nAchieved=1\nUnlockTime=1700000000\n[ACH_TWO]\nAchieved=0\n[ACH_THREE]\nAchieved=1\nUnlockTime=1700000500000\n');
  const to = path.join(tmp, 'GSE Saves', '1001');
  fs.mkdirSync(to, { recursive: true });
  fs.writeFileSync(path.join(to, 'achievements.json'), JSON.stringify({ ACH_THREE: { earned: true, earned_time: 1690000000 } }));

  const result = await crackReplace.carryCrackUnlocks({ fromPaths: [from, to], toFolder: to });

  const save = JSON.parse(fs.readFileSync(path.join(to, 'achievements.json'), 'utf8'));
  assert.deepEqual(result.carried, ['ACH_ONE']);
  assert.deepEqual(save, { ACH_THREE: { earned: true, earned_time: 1690000000 }, ACH_ONE: { earned: true, earned_time: 1700000000 } });
  assert.match(fs.readFileSync(path.join(from, 'achievements.ini'), 'utf8'), /ACH_ONE/, 'the crack save is only read');
});

test('a game with nothing earned still gets a GBE save, and an unreadable one is never overwritten', async () => {
  const empty = path.join(tmp, 'GSE Saves', '1002');
  await crackReplace.carryCrackUnlocks({ fromPaths: [], toFolder: empty });
  assert.equal(fs.readFileSync(path.join(empty, 'achievements.json'), 'utf8').trim(), '{}');

  const broken = path.join(tmp, 'GSE Saves', '1003');
  fs.mkdirSync(broken, { recursive: true });
  fs.writeFileSync(path.join(broken, 'achievements.json'), '{ truncated');
  await assert.rejects(crackReplace.carryCrackUnlocks({ fromPaths: [runeSave('1003', '[A]\nAchieved=1\n')], toFolder: broken }));
  assert.equal(fs.readFileSync(path.join(broken, 'achievements.json'), 'utf8'), '{ truncated');
});

test('after the swap the card is GBE whichever save the scan met first, and both are still read', async () => {
  const rune = runeSave('1004', '[ACH_ONE]\nAchieved=1\nUnlockTime=1700000000\n');
  const gse = path.join(tmp, 'GSE Saves', '1004');
  await crackReplace.carryCrackUnlocks({ fromPaths: [rune], toFolder: gse });
  const runeRecord = { appid: '1004', source: 'Rune', data: { type: 'file', path: rune } };
  const gseRecord = { appid: '1004', source: 'Goldberg', data: { type: 'file', path: gse } };

  for (const order of [
    [runeRecord, gseRecord],
    [gseRecord, runeRecord],
  ]) {
    const [card] = achievements._internal.consolidateDiscoveryList(order);
    assert.equal(card.source, 'Goldberg');
    assert.deepEqual(card._sources.map((record) => record.source).sort(), ['Goldberg', 'Rune']);
  }
});

test('a GBE save the install scan labels GBE Fork also takes the card from the crack save', async () => {
  const rune = runeSave('1006', '[ACH_ONE]\nAchieved=1\nUnlockTime=1700000000\n');
  const gse = path.join(tmp, 'GSE Saves', '1006');
  await crackReplace.carryCrackUnlocks({ fromPaths: [rune], toFolder: gse });
  const [card] = achievements._internal.consolidateDiscoveryList([
    { appid: '1006', source: 'Rune', data: { type: 'file', path: rune } },
    { appid: '1006', source: 'GBE Fork', data: { type: 'file', path: gse } },
  ]);
  assert.equal(card.source, 'GBE Fork');
});

test('a crack save with no GBE save beside it keeps its own card', () => {
  const rune = runeSave('1005', '[ACH_ONE]\nAchieved=1\n');
  const emptyGse = path.join(tmp, 'GSE Saves', '1005');
  fs.mkdirSync(emptyGse, { recursive: true });
  const [card] = achievements._internal.consolidateDiscoveryList([
    { appid: '1005', source: 'Rune', data: { type: 'file', path: rune } },
    { appid: '1005', source: 'Goldberg', data: { type: 'file', path: emptyGse } },
  ]);
  assert.equal(card.source, 'Rune', 'a placeholder folder the fix pre-creates proves nothing');
});
