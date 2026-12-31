'use strict';

// A game played for the first time while the Watchdog runs has no file when the watchers start: it is
// found a moment later, and what it unlocked since then is announced.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { makeTempDir } = require('../../test/helpers/tempDir');

const temp = makeTempDir('aw-new-game-');
Object.assign(process.env, {
  AW_USER_DATA: path.join(temp, 'userData'),
  APPDATA: path.join(temp, 'Roaming'),
  LOCALAPPDATA: path.join(temp, 'Local'),
  PROGRAMDATA: path.join(temp, 'ProgramData'),
  XDG_DATA_HOME: path.join(temp, 'Roaming'),
});
const { buildGpd, buildStfs } = require('../../test/helpers/x360Profile.js');
const { DatabaseSync } = require('node:sqlite');

const saves = path.join(temp, 'saves');
const userDirs = path.join(temp, 'userData', 'cfg', 'userdir.db');
fs.mkdirSync(path.dirname(userDirs), { recursive: true });
fs.mkdirSync(saves);
fs.writeFileSync(userDirs, JSON.stringify([{ path: saves, enabled: true, notify: true }]));

const LAST_YEAR = new Date(Date.now() - 365 * 24 * 3600 * 1000);
const inAMinute = () => new Date(Date.now() + 60 * 1000);

function write(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
}

function sqlite(file, statements) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(statements);
  db.close();
}

const xeniaProfile = path.join(saves, 'content', 'E0300000AAAAAAAA', 'FFFE07D1', '00010000', 'E0300000AAAAAAAA');
const gog = path.join(temp, 'Local', 'GOG.com', 'Galaxy', 'Applications');
const shadps4Set = path.join(saves, 'user', 'game_data', 'CUSA00001', 'TrophyFiles', 'trophy00', 'Xml', 'TROP.XML');
const trophy = (id, date) => `<trophy id="00${id}" ttype="B" unlockstate="true" timestamp="${Math.floor(date / 1000)}"><name>T${id}</name><detail>d</detail></trophy>`;

const SOURCES = {
  xeniaWatch: () =>
    write(
      path.join(xeniaProfile, '4D5307E6.gpd'),
      buildGpd({
        title: 'New Game',
        achievements: [
          { id: 1, name: 'Old', earnedAt: LAST_YEAR },
          { id: 2, name: 'New', earnedAt: inAMinute() },
        ],
      })
    ),
  gogWatch: () => {
    sqlite(
      path.join(temp, 'ProgramData', 'GOG.com', 'Galaxy', 'storage', 'galaxy-2.0.db'),
      `CREATE TABLE ProductAuthorizations(productId INTEGER, clientId INTEGER); CREATE TABLE LimitedDetails(productId INTEGER, title TEXT);
       INSERT INTO ProductAuthorizations VALUES(7, 77); INSERT INTO LimitedDetails VALUES(7, 'New Game');`
    );
    sqlite(
      path.join(gog, '77', 'Gameplay', 'me', 'gameplay.db'),
      `CREATE TABLE achievement(id INTEGER PRIMARY KEY, key TEXT, name TEXT, description TEXT, unlock_time TEXT, image_url_unlocked TEXT, image_url_locked TEXT);
       INSERT INTO achievement(key, name, unlock_time) VALUES('1', 'Old', '${LAST_YEAR.toISOString()}'), ('2', 'New', '${inAMinute().toISOString()}');`
    );
  },
  shadps4Watch: () => write(shadps4Set, `<trophyconf><title-name>New Game</title-name>${trophy(1, LAST_YEAR)}${trophy(2, inAMinute())}</trophyconf>`),
};

const settles = async (condition, ms = 8000) => {
  const end = performance.now() + ms;
  while (!condition() && performance.now() < end) await new Promise((resolve) => setTimeout(resolve, 20));
};

function contextOf(announced) {
  return {
    options: { achievement_source: {}, achievement: { lang: 'english' }, notification: { notify: true }, notification_transport: {}, notification_toast: {} },
    notify: async (payload) => announced.push(payload.achievementName),
  };
}

test('recompPortsWatch: the first unlock of a port first played while it runs is announced', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const watcher = require('../console/recompPortsWatch.js');
  t.after(() => watcher.stop());
  const [first] = require('../../app/assets/recomp-ports.json').dusklight.achievements;
  const announced = [];
  await watcher.start(contextOf(announced));

  write(path.join(temp, 'Roaming', 'TwilitRealm', 'Dusklight', 'achievements.json'), JSON.stringify({ [first.name]: { progress: 1, unlocked: true } }));
  t.mock.timers.tick(60 * 1000);
  await settles(() => announced.length > 0);

  assert.deepEqual(announced, [first.name]);
});

test('x360ProfileWatch: a profile first imported while it runs is silent, and its next import announced', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const watcher = require('../console/x360ProfileWatch.js');
  const { hasBaseline } = require('../console/xeniaWatch.js');
  t.after(() => watcher.stop());
  const { userDataDir } = require('../util/userData.js');
  const imported = path.join(require('../../app/parser/x360Profile.js').importedRoot(userDataDir()), 'E0000123456789AB');
  const profile = (earned) => {
    const achievements = [1, 2].map((id) => ({ id, name: `Lap ${id}`, gamerscore: 10, earnedAt: id <= earned ? inAMinute() : null }));
    return buildStfs([{ name: '4D5307E6.gpd', blocks: [1], data: buildGpd({ title: 'Racing', achievements }) }]);
  };
  const announced = [];
  await watcher.start(contextOf(announced));

  write(imported, profile(1));
  t.mock.timers.tick(60 * 1000);
  await settles(() => hasBaseline(watcher._internal.baselineKey(imported, '4D5307E6')));
  await settles(() => announced.length > 0, 300);
  assert.deepEqual(announced, [], 'what the console held before is not news');

  write(imported, profile(2));
  await settles(() => announced.length > 0);
  assert.deepEqual(announced, ['2']);
});

for (const [name, createGame] of Object.entries(SOURCES)) {
  test(`${name}: a game first played while it runs is found, and its new unlock announced alone`, async (t) => {
    t.mock.timers.enable({ apis: ['setInterval'] });
    const watcher = require(`../console/${name}.js`);
    t.after(() => watcher.stop());
    const announced = [];
    await watcher.start(contextOf(announced));

    createGame();
    t.mock.timers.tick(60 * 1000);
    await settles(() => announced.length > 0);
    t.mock.timers.tick(60 * 1000);
    await settles(() => announced.length > 1, 200);
    assert.deepEqual(announced, ['2']);
  });
}

// Known from an earlier session, on a drive that answers only once the Watchdog runs.
test('what was earned while AW Next was closed is not announced when its drive answers late', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const [first, second] = require('../../app/assets/recomp-ports.json').dusklight.achievements;
  const file = path.join(temp, 'Roaming', 'TwilitRealm', 'Dusklight', 'achievements.json');
  fs.rmSync(path.dirname(file), { recursive: true, force: true });
  delete require.cache[require.resolve('../console/recompPortsWatch.js')];
  const watcher = require('../console/recompPortsWatch.js');
  t.after(() => watcher.stop());
  const announced = [];
  await watcher.start(contextOf(announced));

  write(file, JSON.stringify(Object.fromEntries([first, second].map(({ name }) => [name, { progress: 1, unlocked: true }]))));
  fs.utimesSync(file, LAST_YEAR, LAST_YEAR);
  t.mock.timers.tick(60 * 1000);
  await settles(() => announced.length > 0, 700);
  assert.deepEqual(announced, []);

  const { knownUnlocks } = require('../console/watcherKit.js');
  const earned = [{ id: 'a', time: 100 }, { id: 'b', time: 200 }, { id: 'c', time: 400 }];
  assert.deepEqual(knownUnlocks({ firstSeenAfter: 300 }, { unlocked: ['a'] }, earned).sort(), ['a', 'a', 'b']);
  assert.deepEqual(knownUnlocks({}, { unlocked: ['a'] }, earned), ['a']);
});

test('a save copied in with many undated unlocks is not announced, a first few are', () => {
  const { knownUnlocks, COPIED_IN_UNLOCKS } = require('../console/watcherKit.js');
  const game = { firstSeenAfter: 1700000000 };
  const undated = (count) => Array.from({ length: count }, (_, id) => ({ id, time: 0 }));
  assert.deepEqual(knownUnlocks(game, null, undated(1)), []);
  assert.equal(knownUnlocks(game, null, undated(COPIED_IN_UNLOCKS + 1)).length, COPIED_IN_UNLOCKS + 1);
});
