'use strict';

/*
  GOW3rehooked (#249): gow3.exe runs beside eboot.bin and keeps its trophies in
  <game>/_rehooked_/saves/trophies.txt, one trophy id per line and no time. Built here in the shape
  of the reporter's folder: trophies.txt holding "1", trophies.lock and the PS4 save folders.
*/
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-ps4rehooked-'));
const realAppData = process.env.APPDATA;
process.env.APPDATA = path.join(temp, 'AppData');

const appDir = path.join(__dirname, '..', '..', 'app');
const ps4Recomp = require(path.join(appDir, 'parser', 'ps4Recomp.js'));
const targets = require(path.join(appDir, 'util', 'achievementResetTargets.js'));
const achievementReset = require(path.join(appDir, 'parser', 'achievementReset.js'));
const manualUnlock = require(path.join(appDir, 'parser', 'manualUnlock.js'));
const fixture = require(path.join(__dirname, '..', 'helpers', 'ps4Recomp.js'));

const userData = path.join(temp, 'userData');
ps4Recomp.setDataRoot(userData);
achievementReset.setUserDataPath(userData);
manualUnlock.setUserDataPath(userData);

test.after(() => {
  if (realAppData === undefined) delete process.env.APPDATA;
  else process.env.APPDATA = realAppData;
  fs.rmSync(temp, { recursive: true, force: true });
});

// The game folder as the reporter's: the dump, gow3.exe beside eboot.bin, and what the port wrote.
function makeRehooked(name, unlocks = '1\n') {
  const root = path.join(temp, name, 'God of War III');
  fixture.makeGameDump(root, { title: 'God of War III Remastered', titleId: 'CUSA01623' });
  fixture.write(path.join(root, 'trophy.key'), fixture.TEST_KEY);
  fixture.write(path.join(root, 'eboot.bin'), 'elf');
  fixture.write(path.join(root, 'gow3.exe'), 'MZ');
  const saves = path.join(root, '_rehooked_', 'saves');
  fixture.write(path.join(saves, 'trophies.lock'), '');
  for (const slot of ['AUTOSAVE', 'SD-261202172123', 'USERDATA']) fixture.write(path.join(saves, slot, 'sce_sys', 'param.sfo'), 'save');
  if (unlocks !== null) fixture.write(path.join(saves, 'trophies.txt'), unlocks);
  return { root, saves };
}

test('a game folder holding _rehooked_ beside eboot.bin is a GOW3rehooked port', () => {
  const { root, saves } = makeRehooked('found');
  assert.equal(ps4Recomp._internal.identifyPort(root).port, 'rehooked');
  assert.equal(ps4Recomp.isPortFolder(root), true, 'never listed again as a game of its own');

  const [record, ...others] = ps4Recomp.scan(path.join(temp, 'found'));
  assert.deepEqual(others, []);
  assert.equal(record.appid, `ps4recomp-${fixture.NPCOMMID}`, 'the dump names the game, as for the other GOW3 ports');
  assert.equal(record.source, 'PS4 Recomp');
  assert.equal(record.data.dumpDir, root);
  assert.equal(record.data.userDir, saves);
  assert.equal(record.data.path, saves, 'the folder a reset walks');
  assert.equal(record.data.exe, path.join(root, 'gow3.exe'));
});

test('a _rehooked_ folder without eboot.bin beside it is not a port', () => {
  const lone = path.join(temp, 'lone', 'Somewhere');
  fixture.write(path.join(lone, '_rehooked_', 'saves', 'trophies.txt'), '1\n');
  assert.equal(ps4Recomp._internal.identifyPort(lone), null);
  assert.deepEqual(ps4Recomp.scan(path.join(temp, 'lone')), []);
});

test("trophies.txt gives each listed trophy unlocked, with no time, on the reporter's sample shape", async () => {
  const [record] = ps4Recomp.scan(makeRehooked('sample').root);
  assert.deepEqual(ps4Recomp.getAchievements(record.data), [{ id: '1', achieved: true, earned_time: 0 }]);
  const game = await ps4Recomp.getGameData(record.data, 'english');
  assert.equal(game.name, 'God of War III Remastered', "the dump's own trophy list");
  assert.ok(game.achievement.list.some((entry) => String(entry.name) === '1'));
});

test('trophies.txt tokens the port would skip are skipped, and its pending records count', () => {
  const { root, saves } = makeRehooked('pending', '0\r\n2\nabc\n-1\n\n');
  fixture.write(path.join(saves, 'trophies.pending'), '1\n');
  const [record] = ps4Recomp.scan(root);
  assert.deepEqual(ps4Recomp.getAchievements(record.data).map((entry) => entry.id).sort(), ['0', '1', '2']);

  fs.writeFileSync(path.join(saves, 'trophies.txt'), '');
  fs.rmSync(path.join(saves, 'trophies.pending'));
  fixture.write(path.join(saves, 'trophies.pending.d', '2'), '2\n');
  assert.deepEqual(ps4Recomp.getAchievements(record.data).map((entry) => entry.id), ['2'], 'one journal file per trophy id');
});

test('no trophies.txt yet is no unlock, never an error', () => {
  const [record] = ps4Recomp.scan(makeRehooked('fresh', null).root);
  assert.deepEqual(ps4Recomp.getAchievements(record.data), []);
});

test('a reset deletes trophies.txt and its pending records, never the saves nor the lock', () => {
  const { saves } = makeRehooked('reset-rule');
  const action = (name, dir = saves) => targets.resetActionFor(name, 'PS4 Recomp', dir);
  assert.equal(action('trophies.txt'), targets.ACTION.DELETE);
  assert.equal(action('trophies.pending'), targets.ACTION.DELETE);
  assert.equal(action('2', path.join(saves, 'trophies.pending.d')), targets.ACTION.DELETE);
  assert.equal(action('07', path.join(saves, 'trophies.pending.d')), null, 'only the entries the reader counts');
  assert.equal(action('trophies.lock'), null);
  assert.equal(action('param.sfo', path.join(saves, 'AUTOSAVE', 'sce_sys')), null);
  assert.equal(action('trophies.txt', path.join(temp, 'Other Port', 'user')), null, 'only the port writes that name there');
});

test('a reset of a GOW3rehooked game removes its unlocks, a restore brings them back', () => {
  const { root, saves } = makeRehooked('reset-run', '1\n2\n');
  const [record] = ps4Recomp.scan(root);
  const game = { appid: record.appid, name: 'God of War III Remastered', source: record.source, dataPath: record.data.path };

  const plan = achievementReset.plan(game);
  assert.equal(plan.supported, true);
  assert.deepEqual(
    plan.files.map((entry) => entry.path),
    [path.join(saves, 'trophies.txt')]
  );
  const result = achievementReset.run(plan);
  assert.deepEqual(result.errors, []);
  assert.equal(fs.existsSync(path.join(saves, 'trophies.txt')), false, 'the port reads a missing file as nothing earned and writes it again');
  assert.equal(fs.readFileSync(path.join(saves, 'AUTOSAVE', 'sce_sys', 'param.sfo'), 'utf8'), 'save');
  assert.equal(fs.existsSync(path.join(saves, 'trophies.lock')), true);
  assert.deepEqual(ps4Recomp.getAchievements(record.data), []);

  achievementReset.restore(game.appid, result.backupId);
  assert.equal(fs.readFileSync(path.join(saves, 'trophies.txt'), 'utf8'), '1\n2\n');
});
