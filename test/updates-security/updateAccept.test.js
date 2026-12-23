'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');

const { OFFER_FRESH_MS, latestForAcceptedOffer } = require(path.join(__dirname, '..', '..', 'app', 'util', 'updateAccept.js'));

const info = { version: '3.13.3-nightly.4' };
const newer = { version: '3.13.3-nightly.8' };
const waited = { info, checkedAt: 0, now: OFFER_FRESH_MS * 36 };

test('an offer accepted hours later downloads the version published since (#301)', async () => {
  const logged = [];
  const update = await latestForAcceptedOffer({ ...waited, check: async () => ({ isUpdateAvailable: true, updateInfo: newer }), log: (line) => logged.push(line) });
  assert.equal(update, newer);
  assert.match(logged[0], /nightly\.4 was replaced by 3\.13\.3-nightly\.8/);
});

test('an offer accepted at once is downloaded without another check', async () => {
  const check = () => assert.fail('no check expected');
  assert.equal(await latestForAcceptedOffer({ info, checkedAt: 1000, now: 1000 + OFFER_FRESH_MS - 1, check }), info);
});

test('a check that fails or finds nothing leaves the accepted version', async () => {
  assert.equal(await latestForAcceptedOffer({ ...waited, check: async () => { throw new Error('504'); } }), info);
  assert.equal(await latestForAcceptedOffer({ ...waited, check: async () => ({ isUpdateAvailable: false, updateInfo: newer }) }), info);
  assert.equal(await latestForAcceptedOffer({ ...waited, check: async () => undefined }), info);
});
