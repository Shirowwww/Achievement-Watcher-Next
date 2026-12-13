'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test, mock, after } = require('node:test');

// A host that answers a byte now and then never trips a socket-inactivity timeout: only a total
// deadline lets the catalogue refresh end, and the cached catalogue then stays as it was.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-uplay-deadline-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

const appDir = path.join(__dirname, '..', '..', 'app');
const requestPath = require.resolve('request-zero', { paths: [path.join(appDir, 'parser')] });
let asked = 0;
const neverAnswers = () => (asked++, new Promise(() => {}));
const fakeRequest = Object.assign((...args) => neverAnswers(...args), { getJson: neverAnswers });
require.cache[requestPath] = { id: requestPath, filename: requestPath, loaded: true, exports: fakeRequest };

const uplayCatalogue = require(path.join(appDir, 'parser', 'uplayCatalogue.js'));

test('a catalogue refresh ends on its total deadline when no source ever finishes answering', async () => {
  uplayCatalogue.setUserDataPath(tmp);
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    let settled = false;
    const refreshing = uplayCatalogue.refresh({ force: true }).then((store) => ((settled = true), store));
    for (let round = 0; round < 8 && !settled; round += 1) {
      await new Promise((resolve) => setImmediate(resolve));
      mock.timers.tick(uplayCatalogue._internal.REQUEST_DEADLINE_MS);
    }
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(settled, true, 'the refresh must not wait forever on a trickling host');
    const store = await refreshing;
    assert.deepEqual(store.products, {}, 'nothing fetched keeps the cached catalogue');
    assert.ok(asked >= 2, 'each source was asked');
  } finally {
    mock.timers.reset();
  }
});
