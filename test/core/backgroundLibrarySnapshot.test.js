'use strict';

// A full scan run from the tray, with no window, used to throw its library away: the next window
// opening found the one stored by the previous version and scanned everything again (#244).
// init.js does not load outside Electron, so its part is checked on the source, as elsewhere.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');

const librarySnapshot = require('../../app/util/librarySnapshot.js');
const libraryReuse = require('../../app/util/libraryReuse.js');

const initJs = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'electron', 'init.js'), 'utf8');
const backgroundScan = initJs.slice(initJs.indexOf('async function runHeadlessScan'), initJs.indexOf('function scheduleBackgroundAutoFix'));

test('the headless scan stores its library with what the window needs to reuse it', () => {
  // Only the refresh pass's scan renews expired caches; the new-install one serves them as they are.
  assert.match(backgroundScan, /const scan = await getScanHost\(\)\.makeList\(\{ \.\.\.configJS, fastStart: !refresh \}/);
  assert.match(backgroundScan, /storeBackgroundLibrary\(scan\)/);
  const store = initJs.slice(initJs.indexOf('function storeBackgroundLibrary'), initJs.indexOf('async function runBackgroundAutoFix'));
  // A window opened meanwhile runs its own scan and writes its own library.
  assert.match(store, /if \(MainWin\) return;/);
  assert.match(store, /librarySnapshot\.write\(userData, configJS, scan\.list, \{/);
  assert.match(store, /appVersion: app\.getVersion\(\)/);
  assert.match(store, /fingerprint: scan\.fingerprint/);
  assert.match(store, /discoveredAppids: scan\.discoveredAppids/);
});

test('a library stored from a headless scan is reused by the next window of the same version', async () => {
  const userData = makeTempDir('aw-background-library-');
  const config = { achievement: { lang: 'english' }, achievement_source: { steamEmu: true }, steam: { main: '' } };
  const scan = {
    list: [{ appid: '480', name: 'Spacewar', img: {}, achievement: { list: [] } }],
    fingerprint: { dirs: [['C:/games', 1]], files: [] },
    discoveredAppids: ['480'],
  };

  librarySnapshot.write(userData, config, scan.list, {
    appVersion: '3.12.10',
    fingerprint: scan.fingerprint,
    discoveredAppids: scan.discoveredAppids,
  });
  const entry = librarySnapshot.readEntry(userData, config);
  const refusal = await libraryReuse.refuseReason(entry, {}, { appVersion: '3.12.10', inputsUnchanged: () => true });

  assert.equal(refusal, '');
  assert.deepEqual(entry.discoveredAppids, ['480']);
});
