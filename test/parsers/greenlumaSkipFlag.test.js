'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

const appHostsPath = require.resolve(path.join(__dirname, '../../app/util/appHosts.js'));
const greenlumaPath = require.resolve(path.join(__dirname, '../../app/parser/greenluma.js'));

function loadWithRegistry(values) {
  const host = {
    id: 'local',
    regSubkeys: (hive, key) => (key === 'SOFTWARE/GL2025/AppID' ? Object.keys(values) : []),
    regValue: (hive, key, name) => {
      const id = key.split('/').pop();
      return name === 'SkipStatsAndAchievements' && values[id] ? String(values[id].skip) : null;
    },
    regValueNames: (hive, key) => {
      const id = key.split('/')[3];
      return key.endsWith('/Achievements') && values[id] ? values[id].achievements : [];
    },
  };
  require.cache[appHostsPath] = { id: appHostsPath, filename: appHostsPath, loaded: true, exports: { appHosts: () => [host], hostById: () => host } };
  delete require.cache[greenlumaPath];
  return require(greenlumaPath);
}

test('GreenLuma keeps a skipped game that still holds unlocks and drops an empty one', async () => {
  const greenluma = loadWithRegistry({
    100: { skip: 0, achievements: [] },
    200: { skip: 1, achievements: ['END_GOOD', 'END_GOOD_Time'] },
    300: { skip: 1, achievements: [] },
  });
  const found = await greenluma.scan();
  assert.deepStrictEqual(found.map((g) => g.appid).sort(), ['100', '200']);
  assert.deepStrictEqual(found.filter((g) => g.data.tracked).map((g) => g.appid), ['100'], 'only a flag of 0 turns tracking on');
  delete require.cache[appHostsPath];
  delete require.cache[greenlumaPath];
});
