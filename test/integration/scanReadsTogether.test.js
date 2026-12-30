'use strict';

/*
  A first scan after a restart: each file opened waits for the antivirus, so opening a library's
  lists and saves one at a time was nearly all of its duration. They are read together, ahead.
*/
require('../helpers/offline.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { libraryScan } = require('../helpers/libraryScan');

const { scan, userData } = libraryScan('reads-together');
const IDS = Array.from({ length: 60 }, (_, index) => String(900001 + index));

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value));
}

for (const appid of IDS) {
  const list = [
    { name: 'ACH_A', displayName: 'First', description: 'Do it', hidden: 0, icon: '', icongray: '' },
    { name: 'ACH_B', displayName: 'Second', description: 'Again', hidden: 0, icon: '', icongray: '' },
  ];
  writeJson(path.join(userData, 'steam_cache', 'schema', 'english', `${appid}.db`), { name: `Game ${appid}`, appid, img: {}, achievement: { total: 2, list } });
  writeJson(path.join(process.env.APPDATA, 'GSE Saves', appid, 'achievements.json'), { ACH_A: { earned: true, earned_time: 1700000000 }, ACH_B: { earned: false } });
}

test('a scan reads the lists and the saves of its games together, never one at a time', async (t) => {
  const alone = [];
  const real = fs.readFileSync;
  t.mock.method(fs, 'readFileSync', (file, ...rest) => {
    if (/9000\d\d(\.db|[\\/]achievements\.json)$/.test(String(file))) alone.push(path.basename(String(file)));
    return real(file, ...rest);
  });

  const list = await scan({ steamEmu: true });

  assert.deepEqual(list.map((game) => String(game.appid)).sort(), IDS);
  assert.ok(list.every((game) => game.achievement.unlocked === 1), 'every save still counts');
  assert.deepEqual(alone, []);
});
