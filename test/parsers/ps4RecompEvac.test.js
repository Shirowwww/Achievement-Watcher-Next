'use strict';

/*
  The PS4 games of an EVAC collection, on synthetic folders: found from the launcher and its
  catalogue (Xbox entries left to their own reader), each started with --game <id>, and the unlocks
  of every profile read from unlocks.bin, whose records must check out to be trusted.
*/
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-ps4evac-'));
const ps4Recomp = require(path.join(__dirname, '..', '..', 'app', 'parser', 'ps4Recomp.js'));
const evac = require(path.join(__dirname, '..', '..', 'app', 'parser', 'ps4RecompEvac.js'));
const fixture = require(path.join(__dirname, '..', 'helpers', 'ps4Recomp.js'));

ps4Recomp.setDataRoot(path.join(temp, 'userData'));

test.after(() => fs.rmSync(temp, { recursive: true, force: true }));

const GAMES = [
  { id: 'kz2', backend: 'ps4', name: 'Killzone' },
  { id: 'halo3', backend: 'xbox360', name: 'Halo 3' },
];

test('unlocks.bin records decode only whole and sealed; a cut last record waits', () => {
  const file = fixture.evacUnlocks([[1, 1765400000], [2, 1765400500]]);
  assert.deepEqual([...evac.decode(file)], [['1', 1765400000], ['2', 1765400500]]);
  assert.deepEqual([...evac.decode(file.subarray(0, 100))], [['1', 1765400000]], 'a record still being appended is left for later');
  const broken = Buffer.from(file);
  broken[70] ^= 0xff;
  assert.equal(evac.decode(broken), null, 'a record whose CRC does not match is not trusted');
  const reordered = Buffer.concat([file.subarray(64), file.subarray(0, 64)]);
  assert.equal(evac.decode(reordered), null, 'records out of sequence are not trusted');
});

test('only the PS4 games of an EVAC folder are its PS4 records, started by the collection launcher', () => {
  const root = fixture.makeEvacCollection(path.join(temp, 'scan', 'EVAC'), { games: GAMES });
  const records = ps4Recomp.scan(path.dirname(root));
  assert.equal(records.length, 1, 'the Xbox 360 entry is not a PS4 game');
  const [record] = records;
  assert.equal(record.appid, `ps4recomp-${fixture.NPCOMMID}`);
  assert.equal(record.data.port, 'evac');
  assert.equal(record.data.exe, path.join(root, 'EVAC PC LABEL.exe'));
  assert.equal(record.data.launchArgs, '--game kz2');
  assert.equal(record.data.userDir, path.join(root, 'user-data', 'kz2'));
  assert.ok(ps4Recomp.isPortFolder(root), 'the collection folder is never listed as a game of its own');
});

test('every profile of the game counts, a damaged file is read again later', () => {
  const root = fixture.makeEvacCollection(path.join(temp, 'profiles', 'EVAC'), { games: GAMES });
  fixture.write(fixture.evacUnlockFile(root, 'kz2', 'default'), fixture.evacUnlocks([[1, 1765400000]]));
  fixture.write(fixture.evacUnlockFile(root, 'kz2', 'second'), fixture.evacUnlocks([[2, 1765400900]]));
  const [record] = ps4Recomp.scan(root);
  const read = ps4Recomp.readUnlocks(record.data);
  assert.equal(read.unstable, false);
  assert.deepEqual([...read.unlocked].sort(), [['1', 1765400000], ['2', 1765400900]]);

  fixture.write(fixture.evacUnlockFile(root, 'kz2', 'second'), Buffer.alloc(64, 1));
  assert.equal(ps4Recomp.readUnlocks(record.data).unstable, true);
});

test('config.ini moves a game dump; a dump that is not there is no game', () => {
  const root = fixture.makeEvacCollection(path.join(temp, 'moved', 'EVAC'), { games: GAMES });
  const elsewhere = path.join(temp, 'moved', 'Dumps', 'kz2');
  fs.mkdirSync(path.dirname(elsewhere), { recursive: true });
  fs.renameSync(path.join(root, 'game-data', 'kz2'), elsewhere);
  assert.deepEqual(ps4Recomp.scan(root), []);
  fixture.write(path.join(root, 'config.ini'), `[collection]\nconfig_version=1\n[game.kz2]\ndata_dir=${elsewhere}\n`);
  assert.equal(ps4Recomp.scan(root)[0].data.dumpDir, elsewhere);
});
