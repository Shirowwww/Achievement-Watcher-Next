'use strict';

/*
  The probe that lists a game's covers on Steam's CDN is remembered for the session. An unreachable
  network was remembered as well: the resident app then skipped every cover source for that game until
  it was restarted, F5 included.
*/

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mainProcessSource } = require('../helpers/mainProcessSource.js');

function loadProbe(fetchStub) {
  const source = mainProcessSource();
  const from = source.indexOf('const STEAM_CDN_BASE = ');
  const to = source.indexOf('// The library asks for this list only when', from);
  assert.ok(from > 0 && to > from, 'the probe was found');
  return new Function('fetch', `${source.slice(from, to)}\nreturn fetchSteamCdnCoversDetailed;`)(fetchStub);
}

test('a probe the network failed is asked again, an answered one is not', async () => {
  let online = false;
  let requests = 0;
  const probe = loadProbe(async (url) => {
    requests += 1;
    if (!online) throw new TypeError('fetch failed');
    return { ok: url.endsWith('library_600x900.jpg') };
  });

  assert.deepEqual(await probe('480'), { urls: [], networkError: true });

  online = true;
  const url = 'https://cdn.cloudflare.steamstatic.com/steam/apps/480/library_600x900.jpg';
  assert.deepEqual(await probe('480'), { urls: [url], networkError: false });
  assert.deepEqual(await probe('480'), { urls: [url], networkError: false });
  assert.equal(requests, 2);
});

test('a game asked twice at once is probed once', async () => {
  let requests = 0;
  const probe = loadProbe(async () => {
    requests += 1;
    return { ok: false };
  });
  await Promise.all([probe('480'), probe('480')]);
  assert.equal(requests, 1);
});
