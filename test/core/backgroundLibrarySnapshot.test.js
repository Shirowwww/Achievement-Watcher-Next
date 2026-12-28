'use strict';

// A full scan run from the tray, with no window, used to throw its library away: the next window
// opening found the one stored by the previous version and scanned everything again (#244).
// The tray's side of that scan is run in newInstallPolling.test.js.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { makeTempDir } = require('../helpers/tempDir');

const librarySnapshot = require('../../app/util/librarySnapshot.js');
const libraryReuse = require('../../app/util/libraryReuse.js');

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
