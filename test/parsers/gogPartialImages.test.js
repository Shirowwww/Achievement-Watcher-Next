'use strict';

// GOG's pictures come from two addresses. When one does not answer, the half set must not be kept
// for the week the cache lasts.
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeTempDir } = require('../helpers/tempDir');

const request = require('../../app/node_modules/request-zero');
const gogOfficial = require('../../app/parser/gogOfficial.js');

const V2 = { _links: { boxArtImage: { href: 'https://images.gog.com/box.jpg' }, logo: { href: 'https://images.gog.com/title.png' } } };
const V1 = { images: { logo2x: '//images.gog.com/tile.jpg' } };

function gog(t, v1) {
  gogOfficial.setUserDataPath(makeTempDir('aw-gog-images-'));
  const calls = [];
  t.mock.method(request, 'getJson', async (url) => {
    calls.push(url);
    if (String(url).includes('/v2/')) return V2;
    return v1();
  });
  return calls;
}

test('pictures one of the two addresses did not give are asked again next time', async (t) => {
  let busy = true;
  gog(t, () => {
    if (busy) throw Object.assign(new Error('Too many requests'), { code: 429 });
    return V1;
  });
  assert.equal((await gogOfficial.resolveGogImages('100')).portrait, 'https://images.gog.com/box.jpg');

  busy = false;

  assert.equal((await gogOfficial.resolveGogImages('100')).header, 'https://images.gog.com/tile.jpg');
});

test('a game one address does not know (404) is still cached', async (t) => {
  const calls = gog(t, () => {
    throw Object.assign(new Error('Not found'), { code: 404 });
  });
  await gogOfficial.resolveGogImages('200');
  const asked = calls.length;

  await gogOfficial.resolveGogImages('200');

  assert.equal(calls.length, asked);
});
