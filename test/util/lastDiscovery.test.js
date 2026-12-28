'use strict';

// #245: the in-game overlay reads its game through the records the last full discovery kept,
// instead of walking every library folder again on each open.

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');

const lastDiscovery = require('../../app/util/lastDiscovery.js');

const record = (appid) => ({ appid, source: 'Goldberg', data: { type: 'file', path: `C:/saves/${appid}` }, _sources: [{ appid, source: 'Goldberg', data: { type: 'file', path: `C:/saves/${appid}` } }] });

function keptFile() {
  return lastDiscovery.fileIn(makeTempDir('aw-last-discovery-'));
}

test('kept records come back for the same settings, sources included', async () => {
  const file = keptFile();
  const list = [record('700'), record('701')];

  lastDiscovery.write(file, 'settings-a', list);

  assert.deepEqual(await lastDiscovery.read(file, 'settings-a'), list);
});

test('kept records are not served for other settings, an old format or a broken file', async () => {
  const file = keptFile();
  lastDiscovery.write(file, 'settings-a', [record('700')]);

  assert.equal(await lastDiscovery.read(file, 'settings-b'), null);
  assert.equal(await lastDiscovery.read(file, null), null);
  assert.equal(await lastDiscovery.read(keptFile(), 'settings-a'), null, 'nothing kept yet');

  fs.writeFileSync(file, JSON.stringify({ format: lastDiscovery.FORMAT + 1, key: 'settings-a', list: [record('700')] }));
  assert.equal(await lastDiscovery.read(file, 'settings-a'), null);

  fs.writeFileSync(file, '{"format":1,"key":"settings-a","list":[');
  assert.equal(await lastDiscovery.read(file, 'settings-a'), null);
});

test('a discovery without settings to file it under is not kept', () => {
  const file = keptFile();

  assert.equal(lastDiscovery.write(file, null, [record('700')]), false);
  assert.equal(fs.existsSync(file), false);
});

test('the overlay loads its game from the kept records without a new discovery', async () => {
  const file = keptFile();
  lastDiscovery.write(file, 'settings-a', [record('700'), record('701')]);
  const loadedFrom = [];
  let discoveries = 0;

  const game = await lastDiscovery.loadGame({
    file,
    key: 'settings-a',
    appid: 701,
    load: async (list) => {
      loadedFrom.push(list.map((entry) => entry.appid));
      return { appid: '701' };
    },
    discoverAll: async () => {
      discoveries += 1;
      return [];
    },
  });

  assert.deepEqual(game, { appid: '701' });
  assert.equal(discoveries, 0);
  assert.deepEqual(loadedFrom, [['700', '701']]);
});

test('the overlay runs a new discovery for a game the kept records do not have', async () => {
  const file = keptFile();
  lastDiscovery.write(file, 'settings-a', [record('700')]);
  const fresh = [record('700'), record('702')];
  const loadedFrom = [];
  const logged = [];

  const game = await lastDiscovery.loadGame({
    file,
    key: 'settings-a',
    appid: '702',
    load: async (list) => {
      loadedFrom.push(list);
      return { appid: '702' };
    },
    discoverAll: async () => fresh,
    log: (line) => logged.push(line),
  });

  assert.deepEqual(game, { appid: '702' });
  assert.deepEqual(loadedFrom, [fresh]);
  assert.match(logged[0], /702 is not in the last discovery/);
});

test('the overlay runs a new discovery when its kept record no longer loads', async () => {
  const file = keptFile();
  lastDiscovery.write(file, 'settings-a', [record('700')]);
  const fresh = [record('700')];
  const loadedFrom = [];

  const game = await lastDiscovery.loadGame({
    file,
    key: 'settings-a',
    appid: '700',
    load: async (list) => {
      loadedFrom.push(list);
      return list === fresh ? { appid: '700', moved: true } : undefined;
    },
    discoverAll: async () => fresh,
  });

  assert.deepEqual(game, { appid: '700', moved: true });
  assert.equal(loadedFrom.length, 2);
});

test('the overlay asks the parser for its game through the kept discovery', () => {
  const init = fs.readFileSync(path.join(__dirname, '../../app/electron/init.js'), 'utf8');
  const loader = init.slice(init.indexOf('const overlayLoad = createOverlayLoad('), init.indexOf('async function createOverlayWindow'));
  const overlay = init.slice(init.indexOf('async function createOverlayWindow'), init.indexOf('function markUserQuit'));

  assert.match(loader, /loadSaved: .*getSavedAchievementsForOverlay\(configJS, \{ appid \}, \{ savedOnly: true \}\)/);
  assert.match(loader, /loadFresh: .*getSavedAchievementsForOverlay\(configJS, \{ appid \}, \{ walk: .*getScanHost\(\)/);
  assert.match(overlay, /await overlayLoad\.open\(info\.appid,/);
  assert.doesNotMatch(loader + overlay, /getSavedAchievementsForAppid\(|getSteamData\(/);
});
