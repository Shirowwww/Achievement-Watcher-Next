'use strict';

// #269: opening Settings during a scan froze the window for 10-15 s. Settings asked the main
// process for the Steam accounts with sendSync, and the first answer of a session looks up every
// account's profile online. The list now arrives asynchronously, the saved account shown meanwhile.

const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

const read = (file) => fs.readFileSync(path.join(__dirname, '..', '..', 'app', file), 'utf8');

test('Settings never waits on the main process for the Steam account list', () => {
  const settings = read('ui/settings.js');
  assert.doesNotMatch(settings, /sendSync\('get-steam-user-list'\)/);
  const populate = settings.slice(settings.indexOf('function populateLegitUsers('), settings.indexOf('\n}\n', settings.indexOf('function populateLegitUsers(')));
  assert.match(populate, /fillLegitUsers\(\[\], selected\);[\s\S]*ipcRenderer\s*\.invoke\('get-steam-user-list'\)/, 'the saved account first, then the names');
  assert.match(populate, /\$\('#option_mainSteam'\)\.val\(\) \|\| selected/, 'a choice made meanwhile is kept');
  assert.match(read('electron/ipc.js'), /ipcMain\.handle\('get-steam-user-list'/);
});

test('the saved account is listed before Steam answers, so an early OK keeps it', () => {
  const { steamUserOptions } = require('../../app/util/steamUserOptions.js');
  const rows = steamUserOptions([], '123456789');
  assert.deepEqual(
    rows.map((row) => [row.value, row.selected]),
    [
      ['0', false],
      ['123456789', true],
    ]
  );
});
