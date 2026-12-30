'use strict';

/*
  A folder the disk refuses to list (a NAS that is off answers UNKNOWN, a protected folder EPERM)
  holds back only itself: every other save folder walked with it is still found.
*/
require('../helpers/offline.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

// Before any parser is required: fast-glob keeps the readdir it finds when it loads, and another file
// run in this process may have loaded it already.
for (const file of Object.keys(require.cache)) if (/node_modules[\\/](fast-glob|@nodelib)[\\/]/.test(file)) delete require.cache[file];
const REFUSED = /refused/;
const { readdir } = fs;
fs.readdir = (dir, ...args) => {
  if (!REFUSED.test(String(dir))) return readdir(dir, ...args);
  return process.nextTick(args.at(-1), Object.assign(new Error(`UNKNOWN: unknown error, scandir '${dir}'`), { code: 'UNKNOWN' }));
};
test.after(() => {
  fs.readdir = readdir;
});

const { libraryScan } = require('../helpers/libraryScan.js');
const library = libraryScan('unreadable');
const userDir = require('../../app/parser/userDir.js');
const shadps4 = require('../../app/parser/shadps4.js');

function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content));
}

test('a watched folder on a NAS that is off leaves the games saved on this PC', async () => {
  const list = [{ name: 'ACH_A', displayName: 'First', description: '', hidden: 0, icon: '', icongray: '' }];
  write(path.join(library.userData, 'steam_cache', 'schema', 'english', '900001.db'), { name: 'Saved here', appid: '900001', img: {}, achievement: { total: 1, list } });
  write(path.join(process.env.APPDATA, 'GSE Saves', '900001', 'achievements.json'), { ACH_A: { earned: true, earned_time: 1700000000 } });
  await userDir.save([{ path: path.join(library.userData, 'refused-nas'), notify: true, enabled: true }]);
  fs.mkdirSync(path.join(library.userData, 'refused-nas'));

  const games = await library.scan({ steamEmu: true });

  assert.deepEqual(games.map((game) => String(game.appid)), ['900001']);
});

for (const [name, root, parser] of [
  ['Epic', 'NemirtingasEpicEmu', '../../app/parser/epic.js'],
  ['GOG', 'NemirtingasGalaxyEmu', '../../app/parser/gog.js'],
]) {
  test(`one unreadable account folder leaves the other ${name} emulator saves`, async () => {
    // A GOG id with no known Steam release is never listed.
    write(path.join(library.userData, 'steam_cache', 'gog.db'), [{ gogid: '1234567', steamid: '900002' }]);
    for (const account of ['account', 'refused']) fs.mkdirSync(path.join(process.env.APPDATA, root, account, '1234567'), { recursive: true });

    const games = await require(parser).scan();

    assert.equal(games.length, 1);
    assert.match(games[0].data.path, /account/);
  });
}

test('a protected folder on the drive given to shadPS4 leaves the games beside it', async () => {
  const drive = path.join(library.userData, 'drive');
  write(path.join(drive, 'Game', 'eboot.bin'), '');
  write(path.join(drive, 'Game', 'sce_sys', 'param.sfo'), 'CUSA00001');
  fs.mkdirSync(path.join(drive, 'refused System Volume Information'));

  const installed = await shadps4._internal.installedGames(drive, { installDirs: [drive], enabled: [true] });

  assert.deepEqual([...installed.keys()], ['CUSA00001']);
});
