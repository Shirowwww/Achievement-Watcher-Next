'use strict';

/*
  A reset must never cost the way back. A game the library still lists keeps its restore entry in its
  own menu; a game it no longer lists (removed, uninstalled, or found only through the file the reset
  cleared) has its backups offered from Settings instead.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const appDir = path.join(__dirname, '..', '..', 'app');
const achievementReset = require(path.join(appDir, 'parser', 'achievementReset.js'));
const manualUnlock = require(path.join(appDir, 'parser', 'manualUnlock.js'));
const steam = require(path.join(appDir, 'parser', 'steam.js'));
const x360 = require(path.join(appDir, 'parser', 'x360Recomp.js'));

function tempProfile(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-reset-library-'));
  achievementReset.setUserDataPath(dir);
  manualUnlock.setUserDataPath(dir);
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content, 'utf8');
  return file;
}

// The unlocks the library reads from a GBE save folder; a folder with no save yet holds none.
const unlocksIn = (dir) => Math.max(0, steam.goldbergSaveWeight(dir));

test('a reset GBE game stays listed with no unlocks, keeps its restore entry, and the restore brings them back', async (t) => {
  const profile = tempProfile(t);
  const savesRoot = path.join(profile, 'GSE Saves');
  const saveDir = path.join(savesRoot, '427520');
  const save = { ACH_A: { earned: true, earned_time: 1765000000 }, ACH_B: { earned: true, earned_time: 1765000100 }, ACH_C: { earned: false, earned_time: 0 } };
  write(path.join(saveDir, 'achievements.json'), JSON.stringify(save));
  write(path.join(saveDir, 'stats', 'kills'), '7');
  const listed = async () => (await steam.scanAppidRoots([savesRoot])).map((game) => String(game.appid));
  assert.deepEqual(await listed(), ['427520']);
  assert.equal(unlocksIn(saveDir), 2);

  const result = achievementReset.run(achievementReset.plan({ appid: '427520', name: 'Factorio', source: 'Goldberg', dataPath: saveDir }));
  assert.equal(result.ok, true);
  assert.equal(fs.existsSync(path.join(saveDir, 'achievements.json')), false);

  assert.deepEqual(await listed(), ['427520'], 'the rescan still finds the game: its save folder stays');
  assert.equal(unlocksIn(saveDir), 0);
  const backups = achievementReset.listBackups(427520);
  assert.equal(backups.length, 1, 'the game menu reads this list for its restore entry');
  assert.deepEqual(achievementReset.listBackupsOutside(['427520']), [], 'a listed game is restored from its own menu');

  const restored = achievementReset.restore('427520', backups[0].id);
  assert.deepEqual(restored.errors, []);
  assert.equal(unlocksIn(saveDir), 2);
  assert.equal(fs.readFileSync(path.join(saveDir, 'stats', 'kills'), 'utf8'), '7');
});

test('a game found only through the file a reset cleared leaves the library, and its backup is offered outside it', (t) => {
  const profile = tempProfile(t);
  x360.setDataRoot(path.join(profile, 'x360'));
  t.after(() => x360.setDataRoot(''));
  const library = path.join(profile, 'library');
  const unlocks = '[unlocked.1]\nfiletime = 134337554689438302\n';
  const toml = write(path.join(library, 'Game', 'rex', 'achievements', '5752084B.toml'), unlocks);
  const [game] = x360.scan(library);
  assert.equal(game.appid, 'x360-5752084B');

  const result = achievementReset.run(achievementReset.plan({ appid: game.appid, name: 'Game', source: game.source, dataPath: game.data.path }));
  assert.equal(result.ok, true);
  assert.deepEqual(x360.scan(library), [], 'ReXGlue keeps nothing else to find the game by');

  const [orphan, ...rest] = achievementReset.listBackupsOutside([]);
  assert.deepEqual(rest, []);
  assert.equal(orphan.appid, 'x360-5752084B');
  assert.equal(orphan.name, 'Game');
  assert.equal(orphan.files, 1);

  const restored = achievementReset.restore(orphan.appid, orphan.id);
  assert.deepEqual(restored.errors, []);
  assert.equal(fs.readFileSync(toml, 'utf8'), unlocks);
  assert.deepEqual(x360.scan(library).map((entry) => entry.appid), ['x360-5752084B']);
});

test('backups outside the library come from every game folder, newest first, and skip rolled-back runs', (t) => {
  const profile = tempProfile(t);
  const backup = (appid, id, extra = {}) =>
    write(path.join(achievementReset.gameBackupRoot(appid), id, 'manifest.json'), JSON.stringify({ appid, name: `Game ${appid}`, at: '', files: [], ...extra }));
  backup('480', '20261201-100000');
  backup('socialclub-gta/v', '20261203-100000');
  backup('730', '20261202-100000');
  backup('730', '20261204-100000', { rolledBack: true });
  write(path.join(profile, 'backups', 'achievements', 'stray', '20261205-100000', 'manifest.json'), 'not json');

  const outside = achievementReset.listBackupsOutside(['730']);
  assert.deepEqual(
    outside.map((entry) => [entry.appid, entry.id]),
    [
      ['socialclub-gta/v', '20261203-100000'],
      ['480', '20261201-100000'],
    ]
  );
  // The namespaced id is stored in a filesystem-safe folder, and restore() finds that folder again.
  assert.equal(achievementReset.restore(outside[0].appid, outside[0].id).errors.length, 0);
});
