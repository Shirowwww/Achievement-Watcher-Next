'use strict';

/*
  What a live watcher hands the notifier for an unlock: the whole payload, the toast options and the
  lines a user is asked to send. The sources share one announcer, so what differs between them is
  spelled out here.
*/
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../../test/helpers/tempDir');

const temp = makeTempDir('aw-announce-');
process.env.AW_USER_DATA = path.join(temp, 'userData');
process.env.LOCALAPPDATA = path.join(temp, 'Local');
process.env.APPDATA = path.join(temp, 'Roaming');
process.env.HOME = path.join(temp, 'home');
for (const name of ['XDG_DATA_HOME', 'WINEPREFIX']) delete process.env[name];
for (const dir of ['Local', 'Roaming', 'home']) fs.mkdirSync(path.join(temp, dir), { recursive: true });

const fixtures = path.join(__dirname, '..', '..', 'test');
const log = require('../util/log.js');
const strings = require('../util/notifyStrings.js').forLang('english');
const meritline = require('../console/meritlineWatch.js');
const proto = require('../console/protoachievementsWatch.js');
const markerpatch = require('../console/markerpatchWatch.js');
const madnesspatch = require('../console/madnesspatchWatch.js');
const markerpatchFixture = require('../../test/helpers/markerpatch.js');
const madnesspatchFixture = require('../../test/helpers/madnesspatch.js');
const markerpatchParser = require('../../app/parser/markerpatch.js');
const meritlineParser = require('../../app/parser/meritline.js');

const realFetch = global.fetch;
global.fetch = async () => {
  throw new Error('offline');
};
const lines = [];
for (const level of ['log', 'warn']) test.mock.method(log, level, (line) => lines.push(String(line)));
test.after(() => {
  test.mock.restoreAll();
  global.fetch = realFetch;
  for (const watcher of [meritline, proto, markerpatch, madnesspatch]) watcher.stop();
});

function context() {
  lines.length = 0;
  const sent = [];
  return {
    sent,
    options: {
      achievement: { lang: 'english' },
      achievement_source: {},
      notification: { notify: true },
      notification_transport: { mode: 'toast' },
      notification_toast: {},
    },
    notify: async (payload, toast) => {
      const { completion, ...rest } = payload;
      sent.push({ payload: rest, done: completion && [completion.unlocked, completion.total], attribution: toast.toast.attribution, prefetch: toast.prefetch });
    },
  };
}

const said = (pattern) => lines.filter((line) => pattern.test(line));
const isNow = (seconds) => Math.abs(seconds - Date.now() / 1000) < 30;

function write(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  return file;
}

function watchFolders(...dirs) {
  write(path.join(process.env.AW_USER_DATA, 'cfg', 'userdir.db'), JSON.stringify(dirs.map((dir) => ({ path: dir, enabled: true }))));
}

async function waitFor(condition, ms = 8000) {
  const end = Date.now() + ms;
  while (Date.now() < end && !condition()) await new Promise((resolve) => setTimeout(resolve, 50));
}

test('Meritline: gamerscore, the time of the file, one second between two unlocks', async () => {
  const text = fs.readFileSync(path.join(fixtures, 'fixtures', 'meritline', 'progress.txt'), 'utf8');
  const file = write(meritlineParser.stateFiles()[0], text);
  const ctx = context();
  meritline._internal.seedBaseline(file);
  write(file, `${text.replace('14 74 0', '14 100 1765409999').trimEnd()}\n15 100 0\n999 100 1765409999\n`);
  await meritline._internal.handleChange(file, ctx);

  const [first, second] = ctx.sent;
  assert.equal(ctx.sent.length, 2, 'id 999 is not on the list');
  assert.deepEqual(first.payload, {
    source: 'Meritline',
    appid: 'meritline-gta6',
    gameDisplayName: 'Grand Theft Auto VI',
    achievementName: '14',
    achievementDisplayName: 'Stunt enthusiasts',
    achievementDescription: first.payload.achievementDescription,
    icon: undefined,
    time: 1765409999,
    delay: 0,
  });
  assert.match(first.attribution, /^\d+ G$/);
  assert.equal(first.prefetch, false);
  assert.equal(second.payload.delay, 1);
  assert.ok(isNow(second.payload.time), 'no time in the file: the time it was seen');
  assert.deepEqual(said(/Unlocked/)[0], '[meritline] Unlocked: Grand Theft Auto VI - Stunt enthusiasts');
  assert.deepEqual(said(/999/), [], 'an id its list lacks is passed over silently');
});

test('ProtoAchievements: the Steam appid beside its own, an unlock its list lacks is logged', async () => {
  const text = fs.readFileSync(path.join(fixtures, 'fixtures', 'protoachievements', 'ProtoAchievementsDisplay.ini'), 'utf8');
  const root = path.join(temp, 'Prototype');
  write(path.join(root, 'prototypef.exe'), 'MZ');
  const ini = write(path.join(root, 'ProtoAchievementsDisplay.ini'), text);
  const game = proto._internal.discoverGame(path.join(temp, 'absent.db'), () => [root]);
  const ctx = context();
  proto._internal.seedBaseline(game);
  write(ini, `${text.replace('[ERRAND_BOY]\nunlocked=0', '[ERRAND_BOY]\nunlocked=1').trimEnd()}\n\n[NOT_LISTED]\nunlocked=1\nunlocked_at=\n`);
  await proto._internal.handleChange(game, ctx);

  assert.equal(ctx.sent.length, 1);
  const [{ payload, attribution }] = ctx.sent;
  assert.deepEqual(
    { ...payload, time: isNow(payload.time) },
    {
      source: 'ProtoAchievements',
      appid: 'protoachievements-10150',
      steamappid: '10150',
      gameDisplayName: 'Prototype',
      achievementName: 'ERRAND_BOY',
      achievementDisplayName: 'Errand Boy',
      achievementDescription: payload.achievementDescription,
      icon: undefined,
      time: true,
      delay: 0,
    }
  );
  assert.equal(attribution, strings.achievement);
  assert.deepEqual(said(/NOT_LISTED/), ['[protoachievements] unlocked achievement NOT_LISTED, which the bundled list does not describe']);
});

test('MarkerPatch: a new bit of settings.txt is announced with the picture beside the game', async () => {
  const library = path.join(temp, 'DS2');
  markerpatchFixture.makeInstall(library);
  watchFolders(library);
  const settings = write(markerpatchParser.stateFilePaths()[0], markerpatchFixture.settingsText(1, 0));
  const ctx = context();
  await markerpatch.start(ctx);
  try {
    await new Promise((resolve) => setTimeout(resolve, 400));
    write(settings, markerpatchFixture.settingsText(7, 0));
    await waitFor(() => ctx.sent.length > 1);
    assert.deepEqual(
      ctx.sent.map(({ payload, done }) => [payload.achievementName, payload.delay, done]),
      [['MARKERPATCH_1', 0, [3, 51]], ['MARKERPATCH_2', 1, [3, 51]]]
    );
    const [{ payload, attribution }] = ctx.sent;
    assert.ok(payload.icon && fs.existsSync(payload.icon), 'the picture is a local file');
    assert.deepEqual(
      { ...payload, icon: true, time: isNow(payload.time) },
      {
        source: 'MarkerPatch',
        appid: 'markerpatch-47780',
        steamappid: '47780',
        gameDisplayName: 'Dead Space 2',
        achievementName: 'MARKERPATCH_1',
        achievementDisplayName: 'Achievement 1',
        achievementDescription: 'Description 1',
        icon: true,
        time: true,
        delay: 0,
      }
    );
    assert.equal(attribution, strings.achievement);
    assert.equal(said(/Unlocked/)[0], '[markerpatch] Unlocked: Dead Space 2 - Achievement 1');
  } finally {
    markerpatch.stop();
  }
});

test('MadnessPatch: the profile is in the log, a list that cannot be read keeps the unlock for later', async () => {
  const root = madnesspatchFixture.makeInstall(temp);
  const checkpoints = path.join(temp, 'CheckPoint');
  const file = path.join(madnesspatchFixture.makeProfile(checkpoints, 'p7', 1n), 'Achievements.txt');
  const ctx = context();
  madnesspatch._internal.seedProfiles([{ profile: 'p7', file }]);
  madnesspatch._internal.use({ root: path.join(temp, 'gone'), paths: { ini: path.join(root, 'MadnessPatch.ini') } });
  madnesspatchFixture.makeProfile(checkpoints, 'p7', 3n);
  await madnesspatch._internal.handleChange('p7', file, ctx);
  assert.equal(ctx.sent.length, 0);
  assert.equal(said(/^\[madnesspatch\] cannot read the achievement list: Error: MadnessPatch/).length, 1);

  madnesspatch._internal.use({ root, paths: { ini: path.join(root, 'MadnessPatch.ini') } });
  await madnesspatch._internal.handleChange('p7', file, ctx);
  assert.equal(ctx.sent.length, 1);
  const [{ payload, done }] = ctx.sent;
  assert.deepEqual(done, [2, 45]);
  assert.deepEqual(
    { ...payload, icon: fs.existsSync(payload.icon), time: isNow(payload.time) },
    {
      source: 'MadnessPatch',
      appid: 'madnesspatch-19680',
      steamappid: '19680',
      gameDisplayName: 'Alice: Madness Returns',
      achievementName: 'MADNESSPATCH_1',
      achievementDisplayName: 'Achievement 1',
      achievementDescription: 'Description 1',
      icon: true,
      time: true,
      delay: 0,
    }
  );
  assert.deepEqual(said(/Unlocked/), ['[madnesspatch] Unlocked (p7): Alice: Madness Returns - Achievement 1']);
});
