'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const AdmZip = require('../../app/node_modules/adm-zip');
const { makeTempDir } = require('../helpers/tempDir');

const ubisoftRegistry = require('../../app/util/ubisoftRegistry.js');
const uplay = require('../../app/parser/uplay.js');

test('a game whose Ubisoft archive has no English list keeps the list it has', async (t) => {
  const launcher = makeTempDir('aw-uplay-launcher-');
  const archives = path.join(launcher, 'cache', 'achievements');
  const configuration = path.join(launcher, 'cache', 'configuration');
  fs.mkdirSync(archives, { recursive: true });
  fs.mkdirSync(configuration, { recursive: true });
  fs.writeFileSync(path.join(configuration, 'configurations'), 'x version: 2.0\nroot:\n  name: Some Game\n  uplay:\n    achievements: abc.zip\n');
  const zip = new AdmZip();
  zip.addFile('achievements.dat', Buffer.from('x'));
  zip.addFile('ru-RU_loc.txt', Buffer.from('1\tПервый\tОписание\n2\tВторой\tОписание\n'));
  zip.writeZip(path.join(archives, '720_abc'));
  t.mock.method(ubisoftRegistry, 'launcherDirs', () => [launcher]);
  uplay.initDebug({ isDev: false, userDataPath: makeTempDir('aw-uplay-data-') });

  const game = await uplay.getGameData('UPLAY720', 'french');

  assert.equal(game.achievement.total, 2);
  assert.deepEqual(game.achievement.list.map((entry) => entry.displayName), ['Первый', 'Второй']);
});

test('a Ubisoft game installed or removed while AW is open is seen without a restart', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 27) });
  const dir = makeTempDir('aw-uplay-installed-');
  let installs = [];
  let reads = 0;
  t.mock.method(ubisoftRegistry, 'installs', () => {
    reads += 1;
    return installs;
  });

  assert.equal(uplay.isInstalled('UPLAY720'), false);
  installs = [{ id: '720', dir }];
  t.mock.timers.tick(60000);
  assert.equal(uplay.isInstalled('uplay-720'), true);
  assert.equal(uplay.isInstalled('720'), true);
  assert.equal(reads, 2, 'one scan reads the registry once');
  installs = [];
  t.mock.timers.tick(60000);
  assert.equal(uplay.isInstalled('720'), false);
});
