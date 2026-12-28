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
let answer = neverAnswers;
const fakeRequest = Object.assign((...args) => answer(...args), { getJson: neverAnswers });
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

test('one source down keeps what it had given, and is asked again the next day', async (t) => {
  const { VAULT_URL, REFRESH_AFTER_MS } = uplayCatalogue._internal;
  let vaultAnswers = true;
  const vault = [
    { ubisoftConnectGameId: 12, name: 'Far Cry 6', image: 'https://cdn/box.jpg' },
    { ubisoftConnectGameId: 99, name: 'Only Official' },
  ];
  fakeRequest.getJson = async (url) => {
    assert.ok(url.startsWith(VAULT_URL));
    if (!vaultAnswers) throw Object.assign(new Error('HTTP 500'), { code: 500 });
    return vault;
  };
  const community = async () => ({ body: '12 - Far Cry (community)\n7 - Only Community' });
  t.mock.timers.enable({ apis: ['Date'], now: 1_800_000_000_000 });
  answer = community;
  uplayCatalogue.setUserDataPath(tmp);

  await uplayCatalogue.refresh({ force: true });
  assert.equal(uplayCatalogue.nameFor('12'), 'Far Cry 6');

  vaultAnswers = false;
  t.mock.timers.tick(REFRESH_AFTER_MS);
  await uplayCatalogue.refresh();
  assert.deepEqual([uplayCatalogue.nameFor('12'), uplayCatalogue.nameFor('99'), uplayCatalogue.nameFor('7')], ['Far Cry 6', 'Only Official', 'Only Community']);
  assert.equal(uplayCatalogue.artworkFor('12').cover, 'https://cdn/box.jpg');

  vaultAnswers = true;
  vault.push({ ubisoftConnectGameId: 100, name: 'New Game' });
  t.mock.timers.tick(24 * 60 * 60 * 1000);
  await uplayCatalogue.refresh();
  assert.equal(uplayCatalogue.nameFor('100'), 'New Game');
});
