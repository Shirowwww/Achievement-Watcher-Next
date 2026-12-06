'use strict';

// The library cache belongs to one account: another account's games must never be served for it.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');
const steamAccount = require('../../app/parser/steamAccount.js');

const dir = makeTempDir('aw-steam-library-account-');
const ACCOUNT_A = '76561198000000001';
const ACCOUNT_B = '76561198000000002';

const library = (owned) => steamAccount.libraryFromPlain({ owned, family: [], names: {}, owners: {}, playtime: {} });
const options = (cacheFile, steamid, fetchLibrary, now = 1000) => ({ cacheFile, steamid, fetchLibrary, now, ttlMs: 10000 });

test('a library cached for one account is not served to another account signing in', async () => {
  const cacheFile = path.join(dir, 'switch.json');
  await steamAccount.loadLibrary(options(cacheFile, ACCOUNT_A, async () => library(['440'])));

  let asked = false;
  const result = await steamAccount.loadLibrary(
    options(cacheFile, ACCOUNT_B, async () => {
      asked = true;
      return library(['570']);
    })
  );

  assert.equal(asked, true);
  assert.deepEqual(result.owned, ['570']);
});

test('the same account still reads its fresh cache', async () => {
  const cacheFile = path.join(dir, 'same.json');
  await steamAccount.loadLibrary(options(cacheFile, ACCOUNT_A, async () => library(['440'])));

  const result = await steamAccount.loadLibrary(
    options(cacheFile, ACCOUNT_A, async () => {
      throw new Error('must not be called');
    })
  );

  assert.deepEqual(result.owned, ['440']);
});

test('clearing the library cache makes the next read ask Steam', async () => {
  const cacheFile = path.join(dir, 'logout.json');
  await steamAccount.loadLibrary(options(cacheFile, ACCOUNT_A, async () => library(['440'])));

  await steamAccount.clearLibraryCache(cacheFile);

  assert.equal(fs.existsSync(cacheFile), false);
  await assert.doesNotReject(steamAccount.clearLibraryCache(cacheFile), 'nothing to clear is not an error');
});
