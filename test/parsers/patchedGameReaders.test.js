'use strict';

// What the three readers of a patched PC game share: where they look, and the mod files they read.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const markerpatch = require('../../app/parser/markerpatch.js');
const madnesspatch = require('../../app/parser/madnesspatch.js');
const protoachievements = require('../../app/parser/protoachievements.js');
const marker = require('../helpers/markerpatch.js');
const madness = require('../helpers/madnesspatch.js');

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-patched-'));
markerpatch.setIconRoot(path.join(temp, 'icons-marker'));
madnesspatch.setIconRoot(path.join(temp, 'icons-madness'));
test.after(() => {
  markerpatch.setIconRoot('');
  madnesspatch.setIconRoot('');
  fs.rmSync(temp, { recursive: true, force: true });
});

let folders = 0;
const freshDir = (...below) => {
  const dir = path.join(temp, `case-${folders++}`, ...below);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
};

function makePrototype(parent) {
  const dir = path.join(parent, 'Prototype');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'prototypef.exe'), 'MZ');
  fs.writeFileSync(path.join(dir, protoachievements.STATE_FILE), '[General]\n');
  return dir;
}

const READERS = [
  { name: 'markerpatch', reader: markerpatch, install: (parent) => marker.makeInstall(parent) },
  { name: 'madnesspatch', reader: madnesspatch, install: (parent) => madness.makeInstall(parent, 'Alice') },
  { name: 'protoachievements', reader: protoachievements, install: makePrototype },
];

for (const { name, reader, install } of READERS) {
  test(`${name}: a library is searched four folders down, not five`, () => {
    const near = freshDir();
    // Alice's own Binaries\Win32 is found from the game folder above it.
    const root = install(path.join(near, 'a', 'b', 'c'));
    assert.equal(path.resolve(reader.discover(near).root), path.resolve(root));
    const far = freshDir();
    install(path.join(far, 'a', 'b', 'c', 'd'));
    assert.equal(reader.discover(far), null);
  });

  test(`${name}: system, tool and hidden folders are not searched`, () => {
    for (const skipped of ['Windows', 'AppData', 'node_modules', '.hidden']) {
      const dir = freshDir();
      install(path.join(dir, skipped));
      assert.equal(reader.discover(dir), null, skipped);
    }
  });

  test(`${name}: a folder that is missing or not given holds no game`, () => {
    assert.equal(reader.discover(path.join(temp, 'missing')), null);
    assert.equal(reader.discover(''), null);
  });
}

const utf16le = (text) => Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text, 'utf16le')]);
const utf16be = (text) => Buffer.concat([Buffer.from([0xfe, 0xff]), Buffer.from(text, 'utf16le').swap16()]);
const utf8Bom = (text) => Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(text, 'utf8')]);

for (const { name, reader, helper, prefix, resources } of [
  { name: 'markerpatch', reader: markerpatch, helper: marker, prefix: 'MARKERPATCH', resources: 'achievements' },
  { name: 'madnesspatch', reader: madnesspatch, helper: madness, prefix: 'MADNESSPATCH', resources: 'Achievements' },
]) {
  test(`${name}: the list follows the language when the mod ships it whole, in any encoding`, async () => {
    const root = helper.makeInstall(freshDir());
    const french = helper.sampleRows().map((row) => row.replace('Achievement', 'Succès'));
    const file = path.join(root, resources, 'txt', 'fr.txt');
    for (const encode of [Buffer.from, utf8Bom, utf16le, utf16be]) {
      fs.writeFileSync(file, encode(french.join('\r\n')));
      const game = await reader.getGameData({ root }, 'french');
      assert.equal(game.achievement.list[3].displayName, 'Succès 3');
      assert.equal(game.achievement.list[3].name, `${prefix}_3`);
    }
    fs.writeFileSync(file, french.slice(1).join('\n'));
    assert.equal((await reader.getGameData({ root }, 'french')).achievement.list[3].displayName, 'Achievement 3', 'a short file gives way to English');
    assert.equal((await reader.getGameData({ root }, 'klingon')).achievement.list[3].displayName, 'Achievement 3');
  });

  test(`${name}: a list without its English text is refused, one without a picture is not`, async () => {
    const broken = helper.makeInstall(freshDir(), 'Broken', { rows: ['no separator here'] });
    await assert.rejects(() => reader.getGameData({ root: broken }), /English achievement text is missing or malformed/);
    const bare = helper.makeInstall(freshDir(), 'Bare', { total: 0 });
    reader.setIconRoot(path.join(temp, `no-icons-${name}`));
    const game = await reader.getGameData({ root: bare });
    assert.equal(game.achievement.total, helper.TOTAL);
    assert.equal(game.img.header, undefined);
    assert.equal(game.achievement.list[0].icon, '');
  });

  test(`${name}: Steam's record of the patched game is the only extra place looked at`, () => {
    const asked = [];
    assert.deepEqual(reader.knownInstallRoots({ installDirOf: (appid) => (asked.push(appid), 'D:\\Games\\Patched') }), ['D:\\Games\\Patched']);
    assert.deepEqual(asked, [reader.STEAM_APPID]);
    assert.deepEqual(reader.knownInstallRoots({ installDirOf: () => '' }), []);
  });
}

test('madnesspatch refuses a list that is not 45 long, markerpatch takes the length the mod ships', async () => {
  const alice = madness.makeInstall(freshDir(), 'Short', { rows: madness.sampleRows(44) });
  await assert.rejects(() => madnesspatch.getGameData({ root: alice }), /missing or malformed/);
  const severed = marker.makeInstall(freshDir(), 'Severed', { rows: marker.sampleRows(59) });
  assert.equal((await markerpatch.getGameData({ root: severed })).achievement.total, 59);
  const overlong = marker.makeInstall(freshDir(), 'Overlong', { rows: marker.sampleRows(65) });
  await assert.rejects(() => markerpatch.getGameData({ root: overlong }), /missing or malformed/);
});
