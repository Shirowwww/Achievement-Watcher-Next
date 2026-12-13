'use strict';

const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const exophase = require('../../app/parser/exophase.js');

const answered = (code, headers = {}) => async () => Promise.reject({ code, message: 'blocked', headers });

beforeEach(() => exophase.resetExophasePause());

test('a 429 pauses every Exophase request for its Retry-After instead of asking again', async () => {
  await assert.rejects(exophase.searchExophaseTrophyLists('Bloodborne', { requestImpl: answered(429, { 'retry-after': '120' }) }), /429/);
  let asked = 0;
  const fine = async () => (asked++, { body: { games: { list: [] } } });
  await assert.rejects(exophase.searchExophaseTrophyLists('Bloodborne', { requestImpl: fine }), (err) => err.code === 'exophase-paused' && err.retryAfterMs > 100000);
  await assert.rejects(exophase.fetchExophaseAchievementsMultiLang({ slug: 'bloodborne', platform: 'shadps4' }), { code: 'exophase-paused' });
  assert.equal(asked, 0, 'nothing reaches Exophase while it asked to wait');
});

test('a 403 without Retry-After still pauses, for a default time', async () => {
  await assert.rejects(exophase.searchExophaseTrophyLists('Bloodborne', { requestImpl: answered(403) }));
  await assert.rejects(exophase.searchExophaseTrophyLists('Bloodborne', { requestImpl: async () => ({ body: {} }) }), { code: 'exophase-paused' });
});

test('another failure does not pause Exophase', async () => {
  await assert.rejects(exophase.searchExophaseTrophyLists('Bloodborne', { requestImpl: answered(500) }));
  assert.deepEqual(await exophase.searchExophaseTrophyLists('Bloodborne', { requestImpl: async () => ({ body: { games: { list: [] } } }) }), []);
});
