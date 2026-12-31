'use strict';

/*
  The PS3, PS4 and PS5 port watchers run the same code on three parsers. What they say in the log,
  the whole payload of a trophy, and what each does with a trophy its list lacks are compared here.
*/
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { shortDelays } = require('../../test/helpers/shortDelays.js');
const { makeTempDir } = require('../../test/helpers/tempDir');

// The product's pauses (node-watch's flush, the two stable samples, the reset confirmation), shortened.
test.after(shortDelays({ 200: 20, 120: 20, 1000: 100 }));

const temp = makeTempDir('aw-porttrophy-');
process.env.AW_USER_DATA = path.join(temp, 'userData');
process.env.APPDATA = path.join(temp, 'Roaming');
process.env.LOCALAPPDATA = path.join(temp, 'Local');
require('../util/userData.js').resetCache();

const log = require('../util/log.js');
const strings = require('../util/notifyStrings.js').forLang('english');
const ps3Fixture = require('../../test/helpers/ps3Recomp.js');
const ps4Fixture = require('../../test/helpers/ps4Recomp.js');
const ps5Fixture = require('../../test/helpers/ps5Recomp.js');

const lines = [];
for (const level of ['log', 'warn']) test.mock.method(log, level, (line) => lines.push(String(line)));
test.after(() => test.mock.restoreAll());

const AT = 1793000500;

// `port` makes the game with one trophy unlocked in `folder`, `more` adds a listed and an unlisted one.
const SOURCES = [
  {
    tag: 'ps3recomp',
    watcher: require('../console/ps3RecompWatch.js'),
    source: 'PS3 Recomp',
    records: 'unlock files',
    port(root) {
      ps3Fixture.makePort(root);
      const folder = path.join(root, 'gamedata', 'trophies');
      return { folder, file: path.join(folder, 'NPWR00104.json') };
    },
    save: (file, ids) => ps3Fixture.writeUnlocks(file, ids.map((id) => ({ id, timestamp: AT }))),
    waits: (folder, parent) => `waiting for '${folder}' from '${parent}'`,
    unlisted: [],
  },
  {
    tag: 'ps4recomp',
    watcher: require('../console/ps4RecompWatch.js'),
    source: 'PS4 Recomp',
    records: 'unlock records',
    port(root) {
      ps4Fixture.makePort(root, 'bloodborne');
      ps4Fixture.makeGameDump(path.join(root, 'Game'));
      const folder = path.join(root, 'user');
      return { folder, file: path.join(folder, 'trophies.log') };
    },
    save: (file, ids) => ps4Fixture.write(file, ids.map((id) => `${id} ${AT}\n`).join('')),
    waits: (folder, parent) => `waiting for N folder(s) from '${parent}'`,
    unlisted: [`[ps4recomp] ps4recomp-${ps4Fixture.NPCOMMID} unlocked trophy 77, which its list does not describe`],
  },
  {
    tag: 'ps5recomp',
    watcher: require('../console/ps5RecompWatch.js'),
    source: 'PS5 Recomp',
    records: 'unlock files',
    port(root) {
      const folder = path.join(ps5Fixture.makePlayroom(root), '_trophy');
      return { folder, file: path.join(folder, `${ps5Fixture.USER_ID}_0.txt`) };
    },
    save: (file, ids) => ps5Fixture.write(file, ids.map((id) => `${id} ${ps5Fixture.unixToTick(AT)}\n`).join('')),
    waits: (folder, parent) => `waiting for '${folder}' from '${parent}'`,
    unlisted: [],
  },
];

function context(tag) {
  lines.length = 0;
  const sent = [];
  return {
    sent,
    options: {
      achievement: { lang: 'english' },
      achievement_source: { [tag]: true },
      notification: { notify: true },
      notification_transport: { mode: 'toast' },
      notification_toast: {},
    },
    notify: async (payload, toast) => sent.push({ payload, attribution: toast.toast.attribution }),
  };
}

function watchFolder(dir) {
  ps3Fixture.write(path.join(process.env.AW_USER_DATA, 'cfg', 'userdir.db'), JSON.stringify([{ path: dir, enabled: true }]));
}

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(condition, ms = 8000) {
  const end = Date.now() + ms;
  while (Date.now() < end && !condition()) await pause(50);
}

for (const source of SOURCES) {
  test(`${source.source}: a new trophy carries its grade, art and date, an unlisted one is not announced`, async () => {
    const root = path.join(temp, source.tag, 'Port');
    const { folder, file } = source.port(root);
    source.save(file, [1]);
    watchFolder(root);
    const ctx = context(source.tag);
    await source.watcher.start(ctx);
    try {
      assert.ok(lines.includes(`[${source.tag}] watching the ${source.records} in '${folder}'`), lines.join('\n'));
      await pause(300);
      source.save(file, [1, 2, 77]);
      await waitFor(() => ctx.sent.length > 0 && source.unlisted.every((line) => lines.includes(line)));
      await pause(300);
      assert.equal(ctx.sent.length, 1);
      const [{ payload, attribution }] = ctx.sent;
      assert.deepEqual(Object.keys(payload).sort(), [
        'achievementDescription', 'achievementDisplayName', 'achievementName', 'appid', 'delay', 'gameDisplayName',
        'gameIcon', 'icon', 'image', 'source', 'time', 'trophyGrade',
      ]);
      assert.deepEqual([payload.source, payload.achievementName, payload.time, payload.delay, payload.trophyGrade], [source.source, '2', AT, 0, 'gold']);
      assert.equal(attribution, strings.trophy);
      assert.ok(lines.includes(`[${source.tag}] Unlocked: ${payload.gameDisplayName} - ${payload.achievementDisplayName}`));
      assert.deepEqual([...new Set(lines.filter((line) => /\b77\b/.test(line)))], source.unlisted);

      source.save(file, [1, 2, 77, 0]);
      await waitFor(() => ctx.sent.length > 1);
      assert.deepEqual([ctx.sent[1].payload.trophyGrade, ctx.sent[1].payload.notificationType, ctx.sent[1].payload.realPlatinum], ['platinum', 'platinum', true]);
    } finally {
      source.watcher.stop();
    }
  });

  test(`${source.source}: a missing unlock folder is waited for from its nearest parent, stop ends the wait`, async () => {
    const root = path.join(temp, source.tag, 'Fresh');
    const { folder, file } = source.port(root);
    assert.equal(fs.existsSync(folder), false);
    let parent = path.dirname(folder);
    while (!fs.existsSync(parent)) parent = path.dirname(parent);
    watchFolder(root);
    const ctx = context(source.tag);
    await source.watcher.start(ctx);
    source.watcher.stop();
    const counted = lines.map((line) => line.replace(/waiting for \d+ folder/, 'waiting for N folder'));
    assert.ok(counted.includes(`[${source.tag}] ${source.waits(folder, parent)}`), lines.join('\n'));
    source.save(file, [1]);
    await pause(400);
    assert.equal(ctx.sent.length, 0);
  });
}

test('a trophy folder deleted then put back announces only what is earned next', async () => {
  for (const source of SOURCES) {
    const { handleChange, seedBaseline, discover } = source.watcher._internal;
    const root = path.join(temp, 'moved', source.tag);
    const { folder, file } = source.port(root);
    source.save(file, [1]);
    watchFolder(root);
    const [record] = discover();
    const ctx = context(source.tag);
    seedBaseline(record);

    fs.rmSync(folder, { recursive: true });
    await handleChange(record, ctx, file);
    source.save(file, [1, 2]);
    await handleChange(record, ctx, file);
    source.watcher.stop();
    assert.deepEqual(ctx.sent.map(({ payload }) => payload.achievementName), ['2'], source.tag);
  }
});

test('a file caught mid-rewrite is read again shortly, without waiting for another change', async () => {
  const [ps3] = SOURCES;
  const { handleChange, seedBaseline, discover } = ps3.watcher._internal;
  const root = path.join(temp, 'cut', 'Port');
  const { file } = ps3.port(root);
  ps3.save(file, [1]);
  watchFolder(root);
  const [record] = discover();
  const ctx = context(ps3.tag);
  seedBaseline(record);
  ps3Fixture.write(file, '{"trophies": [ { "id": 1, "timest');
  await handleChange(record, ctx);
  ps3.save(file, [1, 2]);
  await waitFor(() => ctx.sent.length > 0, 3000);
  ps3.watcher.stop();
  assert.deepEqual(ctx.sent.map(({ payload }) => payload.achievementName), ['2']);
});
