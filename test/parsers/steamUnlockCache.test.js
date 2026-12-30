'use strict';

/*
  steam_cache/user/<account>/<appid>.db keeps what Steam's own files or the account answered. Cut
  short by a power cut, it was newer than Steam's file for ever, so the game stayed at 0%.
*/

require('../helpers/offline.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../helpers/tempDir');

const steam = require('../../app/parser/steam.js');
const steamAccount = require('../../app/parser/steamAccount.js');

const APPID = '1091500';
const USER = { user: '11111111', id: '76561197971376739', name: 'me' };
const DAMAGED = { 'cut short': '[\n  {\n    "apiname": "FIR', empty: '', 'zero bytes': '\0'.repeat(120), 'not a list': 'null' };

const text = (value) => Buffer.from(`${value}\0`);
const string = (key, value) => Buffer.concat([Buffer.from([1]), text(key), text(value)]);
const int = (key, value) => {
  const number = Buffer.alloc(4);
  number.writeInt32LE(value);
  return Buffer.concat([Buffer.from([2]), text(key), number]);
};
const node = (key, ...children) => Buffer.concat([Buffer.from([0]), text(key), ...children, Buffer.from([8])]);

// Steam's own two files for a game with two achievements, the first one earned.
function writeSteamStats(statsDir) {
  fs.mkdirSync(statsDir, { recursive: true });
  const bits = node('bits', node('0', string('name', 'FIRST')), node('1', string('name', 'SECOND')));
  fs.writeFileSync(path.join(statsDir, `UserGameStatsSchema_${APPID}.bin`), node(APPID, node('stats', node('1', string('type', '4'), bits))));
  const userBin = path.join(statsDir, `UserGameStats_${USER.user}_${APPID}.bin`);
  fs.writeFileSync(userBin, node('cache', node('1', int('data', 1), node('AchievementTimes', int('0', 1712253396)))));
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
  fs.utimesSync(userBin, yesterday, yesterday);
}

function profile() {
  const root = fs.realpathSync(makeTempDir('aw-steam-unlock-cache-'));
  fs.mkdirSync(path.join(root, 'logs'), { recursive: true });
  steam.initDebug({ isDev: false, userDataPath: root });
  steam.setUserDataPath(root);
  const cacheFile = path.join(root, 'steam_cache', 'user', USER.user, `${APPID}.db`);
  fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
  return { cacheFile, statsDir: path.join(root, 'appcache', 'stats') };
}

for (const [damage, content] of Object.entries(DAMAGED)) {
  test(`a cached unlock list that is ${damage} is read again from Steam's files`, async () => {
    const { cacheFile, statsDir } = profile();
    writeSteamStats(statsDir);
    fs.writeFileSync(cacheFile, content);

    const unlocks = await steam.getAchievementsFromAPI({ appID: APPID, user: USER, path: statsDir });

    assert.deepEqual(unlocks, [
      { apiname: 'FIRST', achieved: 1, unlocktime: 1712253396 },
      { apiname: 'SECOND', achieved: 0, unlocktime: 0 },
    ]);
    assert.deepEqual(JSON.parse(fs.readFileSync(cacheFile, 'utf8')), unlocks, 'the cache is whole again');
  });

  test(`a cached account answer that is ${damage} is asked again at once`, async (t) => {
    const { cacheFile, statsDir } = profile();
    fs.writeFileSync(cacheFile, content);
    const answer = [{ apiname: 'FIRST', achieved: 1, unlocktime: 1712253396 }];
    t.mock.method(steamAccount, 'fetchPlayerAchievements', async () => answer);

    const cfg = { appID: APPID, user: USER, path: statsDir };
    assert.deepEqual(await steam.getAchievementsFromAPI(cfg), [], 'with no account to ask, nothing is known');
    assert.deepEqual(await steam.getAchievementsFromAPI({ ...cfg, account: { steamid: USER.id } }), answer);
  });
}
