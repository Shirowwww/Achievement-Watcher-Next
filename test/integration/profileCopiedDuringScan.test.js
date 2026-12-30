'use strict';

/*
  An Xbox 360 profile whose copy had just begun when the library was built shows none of its games.
  The end of the copy changes no folder, so the library kept has to follow the file itself.
*/

require('../helpers/offline.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { libraryScan } = require('../helpers/libraryScan.js');
const { buildGpd, buildStfs } = require('../helpers/x360Profile.js');

const library = libraryScan('profile-copy');
const achievements = require('../../app/parser/achievements.js');

test('the library is built again once a profile that was being copied is there', async () => {
  const folder = path.join(library.temp, 'console');
  const file = path.join(folder, 'E00001234ABCDEF6');
  const game = (title) => buildGpd({ title, achievements: [{ id: 1, name: `${title} 1`, earnedAt: new Date('2012-07-26T09:08:30Z') }] });
  const whole = buildStfs([{ name: '4D5307E6.gpd', data: game('Racing'), blocks: [1] }]);
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(file, whole.subarray(0, 0x5000));
  fs.utimesSync(file, new Date('2020-01-01'), new Date('2020-01-01'));
  fs.writeFileSync(path.join(library.userData, 'cfg', 'userdir.db'), JSON.stringify([{ path: folder, enabled: true, notify: true }]));

  const names = async (options) => (await library.scan({ xenia: true }, options)).map((entry) => entry.name);
  assert.deepEqual(await names(), []);
  const kept = achievements.getScanFingerprint();

  // Written into the same file, as a copy goes on.
  const fd = fs.openSync(file, 'r+');
  fs.writeSync(fd, whole, 0, whole.length, 0);
  fs.closeSync(fd);
  assert.equal(achievements.scanInputsUnchanged(kept), false, 'the library kept is not served again');
  assert.deepEqual(await names({ forget: false }), ['Racing'], 'nor is the walk made before');
  assert.equal(achievements.scanInputsUnchanged(achievements.getScanFingerprint()), true, 'a profile left alone calls for no scan');
});
