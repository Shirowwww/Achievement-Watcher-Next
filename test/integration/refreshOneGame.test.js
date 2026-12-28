'use strict';

// "Refresh game data" on one game: the cached list is asked again at once, whatever its last check,
// and the menu learns whether Steam answered.

const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');

const steam = require('../../app/parser/steam.js');
const request = require('../../app/node_modules/request-zero');

const cachedList = () => [
  { name: 'OPEN', displayName: '开始', description: '开始游戏', hidden: 0, icon: 'a', icongray: 'b' },
  { name: 'SECRET', displayName: '秘密', description: 'Find the hidden room', hidden: 1, icon: 'a', icongray: 'b' },
];

const steamAnswer = {
  response: {
    achievements: [
      { internal_name: 'OPEN', localized_name: '开始', localized_desc: '开始游戏', hidden: false, icon: 'a.jpg', icon_gray: 'b.jpg' },
      { internal_name: 'SECRET', localized_name: '秘密', localized_desc: '找到隐藏的房间', hidden: true, icon: 'a.jpg', icon_gray: 'b.jpg' },
    ],
  },
};

function profile() {
  const root = makeTempDir('aw-refresh-one-');
  fs.mkdirSync(path.join(root, 'logs'), { recursive: true });
  steam.initDebug({ isDev: false, userDataPath: root });
  const file = path.join(root, 'steam_cache', 'schema', 'schinese', '440.db');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const checkedNow = Date.now();
  const img = { header: 'h', background: 'b', portrait: 'p', icon: 'i' };
  fs.writeFileSync(file, JSON.stringify({ name: 'Game', appid: '440', img, descBackfilledAt: checkedNow, portraitCheckedAt: checkedNow, achievement: { total: 2, list: cachedList() } }));
  return file;
}

async function refresh(getJson, options) {
  const real = request.getJson;
  const answers = [];
  request.getJson = getJson;
  try {
    await steam.getGameData({ appID: '440', lang: 'schinese', onRecheck: (succeeded) => answers.push(succeeded), ...options });
  } finally {
    request.getJson = real;
  }
  return answers;
}

const secretIn = (file) => JSON.parse(fs.readFileSync(file, 'utf8')).achievement.list.find((entry) => entry.name === 'SECRET').description;

test('a refresh replaces an English text cached during an outage, even right after a check', async () => {
  const file = profile();
  const answers = await refresh(async () => steamAnswer, { forceRecheck: true });
  assert.deepEqual(answers, [true]);
  assert.equal(secretIn(file), '找到隐藏的房间');
});

test('a scan does not ask again for a list checked a moment ago', async () => {
  const file = profile();
  const answers = await refresh(async () => steamAnswer, {});
  assert.deepEqual(answers, []);
  assert.equal(secretIn(file), 'Find the hidden room');
});

test('a refresh Steam does not answer says so and keeps the list', async () => {
  const file = profile();
  const failure = Object.assign(new Error('timed out'), { code: 'ETIMEDOUT' });
  const answers = await refresh(async () => Promise.reject(failure), { forceRecheck: true });
  assert.deepEqual(answers, [false]);
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')).achievement.list, cachedList());
});
