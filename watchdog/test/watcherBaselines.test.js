'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../../test/helpers/tempDir');

// Baselines and discovery go to the fixture, never to a real profile.
const temp = makeTempDir('aw-wbase-');
process.env.AW_USER_DATA = path.join(temp, 'userData');
process.env.APPDATA = path.join(temp, 'appdata');

const { createBaselineCache } = require('../util/baselineCache.js');
const rpcs3 = require('../console/rpcs3Watch.js')._internal;
const ubisoft = require('../console/ubisoftWatch.js')._internal;
const gog = require('../console/gogWatch.js')._internal;
const markerpatch = require('../console/markerpatchWatch.js')._internal;
const madnesspatch = require('../console/madnesspatchWatch.js')._internal;
const shadps4 = require('../console/shadps4Watch.js');

const context = () => {
  const sent = [];
  return {
    sent,
    options: { achievement: { lang: 'english' }, notification: { notify: true }, notification_transport: {}, notification_toast: {} },
    notify: async (payload) => sent.push(payload.achievementName),
  };
};

const cache = (name) => createBaselineCache({ prefix: name, dir: makeTempDir('aw-copies-') });

test('two copies of a game keep separate lists and do not overwrite each other', () => {
  const baseline = cache('two');
  baseline.saveCopy('g', 'a', ['1']);
  baseline.saveCopy('g', 'b', ['2']);
  assert.deepEqual(baseline.loadCopy('g', 'a').unlocked, ['1']);
  assert.deepEqual(baseline.loadCopy('g', 'b').unlocked, ['2']);
  assert.deepEqual(baseline.load('g').unlocked.sort(), ['1', '2']);
});

test('a lone copy inherits the old list and one beside another seeds its own', () => {
  const baseline = cache('old');
  baseline.save('g', ['1']);
  assert.deepEqual(baseline.loadCopy('g', 'a').unlocked, ['1']);
  assert.equal(baseline.needsSeed('g', 'a', false), false);
  assert.equal(baseline.needsSeed('g', 'a', true), true);
});

test('an id dropped from the shared list by a relock is unknown to every copy', () => {
  const baseline = cache('relock');
  baseline.saveCopy('g', 'a', ['1', '2']);
  const stored = baseline.load('g');
  fs.writeFileSync(baseline.file('g'), JSON.stringify({ ...stored, unlocked: ['2'] }));
  assert.deepEqual(baseline.loadCopy('g', 'a').unlocked, ['2']);
});

function spool(account, ids) {
  const dir = path.join(temp, 'spool', account);
  fs.mkdirSync(dir, { recursive: true });
  return { appid: '77', name: 'Demo', spoolDir: dir, spoolFilePath: path.join(dir, '77.spool'), ids };
}

// Records are {1: achievement id, 2: unix time}, each framed by its length.
function writeSpool(target, ids) {
  const varint = (value) => {
    const out = [];
    for (let v = value; ; v = Math.floor(v / 128)) {
      if (v < 128) return out.concat(v);
      out.push((v % 128) | 128);
    }
  };
  const records = ids.map((id) => {
    const body = [0x08, ...varint(id), 0x10, ...varint(1700000000)];
    return Buffer.from([0x0a, body.length, ...body]);
  });
  fs.writeFileSync(target.spoolFilePath, Buffer.concat(records));
}

test('a second Ubisoft account is not replayed by the first account writing', async () => {
  const first = spool('one', []);
  const second = spool('two', []);
  writeSpool(first, [1]);
  writeSpool(second, [2]);
  assert.equal(ubisoft.readSpool(first.spoolFilePath).length, 1);
  ubisoft.seed([first, second]);
  const ctx = context();
  await ubisoft.handleChange(first, ctx);
  await ubisoft.handleChange(second, ctx);
  assert.deepEqual(ctx.sent, []);
});

test('a second GOG account is not replayed by the first account writing', async () => {
  const { DatabaseSync } = require('node:sqlite');
  const targets = ['one', 'two'].map((account, index) => {
    const gameplayDir = path.join(temp, 'gog', account);
    fs.mkdirSync(gameplayDir, { recursive: true });
    const gameplayDbPath = path.join(gameplayDir, 'gameplay.db');
    const db = new DatabaseSync(gameplayDbPath);
    db.exec('CREATE TABLE achievement (id INTEGER, key TEXT, name TEXT, description TEXT, unlock_time TEXT, image_url_unlocked TEXT, image_url_locked TEXT)');
    db.exec(`INSERT INTO achievement VALUES (1, 'ACH_${index}', 'n', 'd', '2024-01-01T00:00:00Z', '', '')`);
    db.close();
    return { appid: '88', name: 'Demo', gameplayDir, gameplayDbPath };
  });
  gog.seed(targets);
  const ctx = context();
  await gog.handleChange(targets[0], ctx);
  await gog.handleChange(targets[1], ctx);
  assert.deepEqual(ctx.sent, []);
});

test('a copy unreadable at start does not borrow the list of the other copy', async () => {
  const first = spool('three', []);
  const second = { ...spool('four', []), spoolFilePath: path.join(temp, 'spool', 'four', 'locked') };
  Object.assign(first, { appid: '78' });
  Object.assign(second, { appid: '78' });
  writeSpool(first, [1]);
  fs.mkdirSync(second.spoolFilePath);
  ubisoft.seed([first, second]);
  fs.rmdirSync(second.spoolFilePath);
  writeSpool(second, [2, 3]);
  const ctx = context();
  await ubisoft.handleChange(second, ctx);
  assert.deepEqual(ctx.sent, [], 'its old unlocks are its first observation');
  writeSpool(second, [2, 3, 4]);
  await ubisoft.handleChange(second, ctx);
  assert.deepEqual(ctx.sent.map(String), ['4']);
});

test('a moved copy, alone again, inherits the stored list even after it once sat beside another', () => {
  const baseline = cache('moved');
  baseline.saveCopy('g', 'a', ['1']);
  baseline.needsSeed('g', 'b', true);
  assert.equal(baseline.loadCopy('g', 'b'), null);
  baseline.needsSeed('g', 'b', false);
  assert.deepEqual(baseline.loadCopy('g', 'b').unlocked, ['1']);
});

test('a copy that appears while watching is new even when another install holds its unlocks', () => {
  const baseline = cache('appeared');
  baseline.save('g', ['1']);
  assert.deepEqual(baseline.loadCopy('g', 'b', true).unlocked, ['1'], 'a list from before copies is still inherited');
  baseline.saveCopy('g', 'a', ['1']);
  assert.equal(baseline.loadCopy('g', 'b', true), null);
});

// Header, two delimiters and no trophy record: a valid TROPUSR.DAT for an empty set.
function emptyUserData() {
  const delim = Buffer.from('0400000050', 'hex');
  const record = Buffer.alloc(20, 0);
  record.writeUInt32BE(0xffffffff, 16);
  return Buffer.concat([Buffer.from('818F54AD', 'hex'), delim, delim, record, delim, Buffer.alloc(0x50)]);
}

test('every RPCS3 copy of a game gets its own seed', () => {
  const targets = ['one', 'two'].map((install) => {
    const trophyDir = path.join(temp, 'rpcs3', install, 'NPWR1');
    fs.mkdirSync(trophyDir, { recursive: true });
    fs.writeFileSync(path.join(trophyDir, 'TROPCONF.SFM'), '<trophyconf></trophyconf>');
    fs.writeFileSync(path.join(trophyDir, 'TROPUSR.DAT'), emptyUserData());
    return { appid: 'NPWR1', trophyDir };
  });
  rpcs3.seed(targets);
  const stored = createBaselineCache({ prefix: 'rpcs3' }).load('NPWR1');
  assert.equal(Object.keys(stored.copies || {}).length, 2);
});

test('a half-written MarkerPatch state file is not seeded as nothing unlocked', () => {
  const stateFile = path.join(temp, 'settings.txt');
  fs.writeFileSync(stateFile, 'Controls.AcL.X = 5\n');
  const baseline = createBaselineCache({ prefix: 'markerpatch' });
  const game = { root: temp, paths: { ini: path.join(temp, 'absent.ini') } };
  markerpatch.seedBaseline(game, stateFile);
  assert.equal(baseline.load('markerpatch'), null);
  markerpatch.seedBaseline(game, path.join(temp, 'absent.txt'));
  assert.deepEqual(baseline.load('markerpatch'), { unlocked: [] });
});

test('a profile unreadable at start is baselined silently on its first readable write', async () => {
  const file = path.join(temp, 'Achievements.txt');
  fs.writeFileSync(file, 'UnlockFlag = ');
  const baseline = createBaselineCache({ prefix: 'madnesspatch' });
  madnesspatch.seedProfiles([{ profile: 'p1', file }]);
  assert.equal(baseline.load('p1'), null);
  fs.writeFileSync(file, 'UnlockFlag = 3\n');
  madnesspatch.use({ root: temp, paths: { ini: path.join(temp, 'absent.ini') } });
  const ctx = context();
  await madnesspatch.handleChange('p1', file, ctx);
  assert.deepEqual(ctx.sent, []);
  assert.equal(baseline.load('p1').unlocked.length, 2);
});

test('one unreadable ShadPS4 trophy set does not leave the next one unwatched', async (t) => {
  const portable = path.join(temp, 'shad');
  for (const id of ['NPWR00001_00', 'NPWR00002_00']) {
    const xml = path.join(portable, 'user', 'trophy', id, 'Xml', 'TROP.XML');
    if (id === 'NPWR00001_00') fs.mkdirSync(xml, { recursive: true });
    else {
      fs.mkdirSync(path.dirname(xml), { recursive: true });
      fs.writeFileSync(xml, '<trophyconf><title-name>d</title-name><trophy id="0" ttype="B"><name>a</name></trophy></trophyconf>');
    }
  }
  fs.mkdirSync(path.join(portable, 'user', 'home', '1000', 'trophy'), { recursive: true });
  for (const id of ['NPWR00001_00', 'NPWR00002_00']) fs.writeFileSync(path.join(portable, 'user', 'home', '1000', 'trophy', `${id}.xml`), '<trophyconf></trophyconf>');
  fs.mkdirSync(path.join(process.env.AW_USER_DATA, 'cfg'), { recursive: true });
  fs.writeFileSync(path.join(process.env.AW_USER_DATA, 'cfg', 'userdir.db'), JSON.stringify([{ path: portable, enabled: true }]));
  t.after(() => shadps4.stop());
  await shadps4.start(context());
  assert.ok(createBaselineCache().load('NPWR00002_00'));
});
