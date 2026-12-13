'use strict';

// EVAC and COGBox, launchers holding several recompiled Xbox 360 games. Fixtures copy their layouts.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const x360 = require('../../app/parser/x360Recomp.js');
const collections = require('../../app/parser/x360RecompCollections.js');
const { xdbf, xthd } = require('../helpers/xlln.js');
const { buildXex } = require('../helpers/xex.js');

const GEARS2 = '4D53082D';
const FILETIME = '134329715212621157';
const PROGRAM = Buffer.concat([Buffer.from('MZ'), Buffer.alloc(62)]);
const PNG_FILE = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(25),
  Buffer.from([0, 0, 0, 0]),
  Buffer.from('IEND', 'latin1'),
  Buffer.from([0xae, 0x42, 0x60, 0x82]),
]);

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-x360-coll-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
}

const xexOf = (titleId) => buildXex({ spa: xdbf([{ namespace: 1, id: 1, data: xthd(titleId) }]), titleId });
const toml = (ids) => ids.map((id) => `[unlocked.${id}]\nfiletime = ${FILETIME}\n`).join('\n');

// An EVAC folder: one Xbox 360 game (two profiles), one PS4 game whose files must not be read here.
function evacFolder(root, { secondXbox = null } = {}) {
  write(path.join(root, 'EVAC PC LABEL.exe'), PROGRAM);
  const games = [
    { id: 'gow2', name: 'Gears of War 2', backend: 'xbox360', integrated: true, dataDirectory: 'game-data/gow2' },
    { id: 'bb', name: 'Bloodborne', backend: 'ps4', integrated: true, dataDirectory: 'game-data/bb' },
  ];
  if (secondXbox) games.push({ id: secondXbox, name: 'Copy', backend: 'xbox360', integrated: true, dataDirectory: `game-data/${secondXbox}` });
  write(path.join(root, 'games', 'catalogue.json'), JSON.stringify({ format: 1, runtimeContract: 1, games }));
  write(path.join(root, 'game-data', 'gow2', 'default.xex'), xexOf(0x4d53082d));
  if (secondXbox) write(path.join(root, 'game-data', secondXbox, 'default.xex'), xexOf(0x4d53082d));
  write(path.join(root, 'user-data', 'gow2', 'default', 'achievements', `${GEARS2}.toml`), toml([1]));
  write(path.join(root, 'user-data', 'gow2', 'hardcore', 'achievements', `${GEARS2}.toml`), toml([2]));
  // A PS4 game's profile holding a stray Xbox-shaped list: it belongs to no Xbox game.
  write(path.join(root, 'user-data', 'bb', 'default', 'achievements', '41560817.toml'), toml([3]));
}

test('an EVAC folder lists its Xbox 360 game once, every profile read, started by --game', (t) => {
  const library = tempDir(t);
  const root = path.join(library, 'EVAC');
  evacFolder(root);
  for (const watched of [root, library]) {
    const records = x360.scan(watched);
    assert.deepEqual(records.map((record) => record.appid), [`x360-${GEARS2}`], watched);
    const data = records[0].data;
    assert.equal(data.exe, path.join(root, 'EVAC PC LABEL.exe'));
    assert.equal(data.exeAuthoritative, true);
    assert.equal(data.launchArgs, '--game gow2');
    assert.equal(data.gameDir, path.join(root, 'game-data', 'gow2'));
    assert.deepEqual(x360.getAchievements(data).map((entry) => entry.id).sort(), ['1', '2']);
  }
});

test('an EVAC folder without a profile yet waits for the default one', (t) => {
  const root = tempDir(t);
  evacFolder(root);
  fs.rmSync(path.join(root, 'user-data', 'gow2'), { recursive: true, force: true });
  const [record] = x360.scan(root);
  assert.equal(record.data.file, path.join(root, 'user-data', 'gow2', 'default', 'achievements', `${GEARS2}.toml`));
  assert.equal(record.data.pendingRoot, path.join(root, 'user-data', 'gow2'));
  assert.deepEqual(x360.getAchievements(record.data), []);
});

test('two EVAC entries of one title are refused, never guessed apart', (t) => {
  const root = tempDir(t);
  evacFolder(root, { secondXbox: 'gow2b' });
  assert.deepEqual(x360.scan(root), []);
});

function cogboxFolder(root) {
  write(path.join(root, 'CogBox.exe'), PROGRAM);
  write(path.join(root, 'Gears2', 'port-tu6', 'gow2.exe'), PROGRAM);
  write(path.join(root, 'Gears2', 'user', 'achievements', `${GEARS2}.toml`), toml([1]));
  write(path.join(root, 'Gears2', 'user-p2', 'achievements', `${GEARS2}.toml`), toml([2]));
  // Shipped but never set up: a port with no catalogue, dump or save is not installed.
  write(path.join(root, 'Gears1', 'port', 'gow1.exe'), PROGRAM);
  const catalog = [
    '# COGBox achievement catalog 1',
    `title=${GEARS2}`,
    'game=Gears of War 2',
    'language=1',
    '[achievement]',
    'id=1',
    'label=Tour of Duty',
    'description=Complete the training.',
    'unachieved=Complete the training.',
    'gamerscore=10',
    'flags=9',
    'image=1',
    '[achievement]',
    'id=2',
    'label=Secret',
    'description=Found the secret\\nfor real.',
    'unachieved=???',
    'gamerscore=20',
    'flags=1',
    'image=2',
    '',
  ].join('\n');
  write(path.join(root, 'achievements', GEARS2, 'catalog.txt'), catalog);
  write(path.join(root, 'achievements', GEARS2, 'icons', '1.png'), PNG_FILE);
}

test('a COGBox folder lists its installed Gears games, every profile read, started by --play', (t) => {
  const root = tempDir(t);
  cogboxFolder(root);
  for (const watched of [root, path.join(root, 'Gears2')]) {
    const records = x360.scan(watched);
    assert.deepEqual(records.map((record) => record.appid), [`x360-${GEARS2}`], watched);
    const data = records[0].data;
    assert.equal(data.exe, path.join(root, 'CogBox.exe'));
    assert.equal(data.launchArgs, '--play gears2');
    assert.equal(data.catalog, path.join(root, 'achievements', GEARS2, 'catalog.txt'));
    assert.deepEqual(x360.getAchievements(data).map((entry) => entry.id).sort(), ['1', '2']);
  }
});

test('a COGBox catalogue of another title or cut short is not read', () => {
  const good = `# COGBox achievement catalog 1\ntitle=${GEARS2}\ngame=G\nlanguage=1\n[achievement]\nid=1\nlabel=A\ndescription=d\nunachieved=u\ngamerscore=5\nflags=8\nimage=1\n`;
  assert.equal(collections.parseCatalog(good, GEARS2).achievements.length, 1);
  assert.throws(() => collections.parseCatalog(good, '4D5307D5'));
  assert.throws(() => collections.parseCatalog(good.split('\n').slice(0, 8).join('\n'), GEARS2));
  assert.throws(() => collections.parseCatalog(`# other\n${good}`, GEARS2));
});

test('the COGBox catalogue is the game list offline, with its texts, icons and secret flags', async (t) => {
  const root = tempDir(t);
  x360.setDataRoot(path.join(root, 'data'));
  t.after(() => x360.setDataRoot(''));
  cogboxFolder(path.join(root, 'COGBox'));
  const [record] = x360.scan(path.join(root, 'COGBox'));
  const offline = async () => {
    throw new Error('offline');
  };
  const game = await x360.getGameData(record.data, 'english', { fetchImpl: offline, spaWaitMs: 10 });
  assert.equal(game.name, 'Gears of War 2');
  const [first, second] = game.achievement.list;
  assert.equal(first.displayName, 'Tour of Duty');
  assert.equal(first.hidden, 0);
  assert.match(first.icon, /icons\/1\.png$/);
  assert.equal(second.hidden, 1);
  assert.equal(second.description, 'Found the secret\nfor real.');
  assert.equal(second.icon, '');
});
