'use strict';

/*
  A steam_settings/achievements.json saved by Notepad or PowerShell starts with a byte order mark.
  Game Health called it invalid, and the repair replaced the user's own texts with the store's.
*/

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');

const goldberg = require('../../app/parser/goldberg.js');

const OWN = [{ name: 'A', displayName: 'My own title', description: 'My own text', hidden: 0, icon: '', icon_gray: '' }];

function setup() {
  const gameDir = makeTempDir('aw-gbe-bom-');
  const steamSettings = path.join(gameDir, 'steam_settings');
  fs.mkdirSync(steamSettings);
  fs.writeFileSync(path.join(gameDir, 'steam_api64.dll'), 'gbe');
  fs.writeFileSync(path.join(steamSettings, 'steam_appid.txt'), '480');
  fs.writeFileSync(path.join(steamSettings, 'achievements.json'), `\ufeff${JSON.stringify(OWN)}`);
  fs.writeFileSync(path.join(steamSettings, 'stats.json'), `\ufeff${JSON.stringify([{ name: 'kept', type: 'int', default: '0', global: '0' }])}`);
  return { gameDir, steamSettings };
}

test('Game Health and the library read a schema that starts with a byte order mark', () => {
  const { gameDir, steamSettings } = setup();

  const report = goldberg.diagnose({ gameDir, appid: '480', schema: { achievement: { list: OWN } }, savesRoots: [], shortcutExes: () => [] });

  assert.deepEqual(report.issues.map((issue) => issue.code).filter((code) => /ACHIEVEMENTS/.test(code)), []);
  assert.deepEqual(goldberg.readLocalSchema(steamSettings), OWN);
  assert.equal(goldberg.findCompatibleGames([gameDir])[0].hasSchema, true);
});

test('a repair keeps the texts and the stats of that setup', async () => {
  const { steamSettings } = setup();
  const store = { achievement: { list: [{ name: 'A', displayName: 'Store title', description: 'Store text' }] } };

  await goldberg.repair({ steamSettings, appid: '480', schema: store, writeMain: false, writeDlc: false, savesRoots: [] });
  goldberg.applyCommunityStats(steamSettings, { stats: [{ name: 'added', type: 'int' }] });

  assert.equal(goldberg.readLocalSchema(steamSettings)[0].displayName, 'My own title');
  assert.match(fs.readFileSync(path.join(steamSettings, 'stats.json'), 'utf8'), /"kept"/);
});

test('a runtime save that starts with a byte order mark is counted', () => {
  const root = makeTempDir('aw-gbe-bom-save-');
  fs.mkdirSync(path.join(root, '480'));
  fs.writeFileSync(path.join(root, '480', 'achievements.json'), '\ufeff{"A":{"earned":true,"earned_time":1700000000}}');

  assert.equal(goldberg.inspectSaveState('480', [{ type: 'gbe', root }], null, { userDataRoot: null }).earned, 1);
});
