'use strict';

/*
  Epic refuses a GraphQL question with HTTP 200 and an `errors` list, and a hotel's sign-in page
  answers 200 with HTML. Neither says "nothing unlocked" or "no achievements".
*/
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');

const epicAuth = require('../../app/util/epicAuth.js');
const epicOfficial = require('../../app/parser/epicOfficial.js');
const gamesInfosDatas = require('../../app/util/gamesInfosDatas.js');

const ACCOUNT = 'abcdef0123456789';
const PROFILE = { data: { PlayerProfile: { playerProfile: { productAchievements: { data: { playerAchievements: [{ playerAchievement: { achievementName: 'ACH_1', unlocked: true, unlockDate: '2026-01-01T00:00:00Z' } }] } } } } } };
const SCHEMA = { data: { Achievement: { productAchievementsRecordBySandbox: { productId: 'product-1', achievements: [{ achievement: { name: 'ACH_1', unlockedDisplayName: 'First' } }] } } } };
const REFUSED = { errors: [{ message: 'Too many requests' }], data: null };
// The account is named, its unlocks are not: the same refusal, one level down.
const HALF_REFUSED = { errors: [{ message: 'Service unavailable' }], data: { PlayerProfile: { playerProfile: { productAchievements: null } } } };
const html = () => {
  throw new SyntaxError('Unexpected token <');
};

function answers(t, reply) {
  const root = makeTempDir('aw-epic-refused-');
  epicOfficial.setUserDataPath(root);
  t.mock.method(epicAuth, 'ensureEpicAccessToken', async () => ({ access_token: 'AT', account_id: ACCOUNT }));
  t.mock.method(globalThis, 'fetch', async (url, init) => ({ status: 200, json: async () => reply(String((init && init.body) || ''), String(url)) }));
  t.mock.method(gamesInfosDatas, 'readJson', async () => null);
  return root;
}

test('an account named without its achievements keeps the unlocks already known', async (t) => {
  let refused = false;
  answers(t, (body) => {
    if (!body.includes('playerProfileAchievementsByProductId')) return SCHEMA;
    return refused ? HALF_REFUSED : PROFILE;
  });
  const read = async () => Object.keys(await epicOfficial.getAchievements({ appid: 'ns-half', data: { namespace: 'ns-half' } }, { forceRecheck: true }));
  assert.deepEqual(await read(), ['ACH_1']);

  refused = true;

  assert.deepEqual(await read(), ['ACH_1']);
});

for (const [name, refusal] of [['a GraphQL refusal', () => REFUSED], ['a sign-in page', html]]) {
  test(`${name} keeps the unlocks already known`, async (t) => {
    let refused = false;
    answers(t, (body) => {
      if (!body.includes('playerProfileAchievementsByProductId')) return SCHEMA;
      return refused ? refusal() : PROFILE;
    });
    const game = { appid: `ns-${name.length}`, data: { namespace: `ns-${name.length}` } };
    const read = async () => Object.keys(await epicOfficial.getAchievements(game, { forceRecheck: true }));
    assert.deepEqual(await read(), ['ACH_1']);

    refused = true;

    assert.deepEqual(await read(), ['ACH_1']);
  });

  test(`${name} is not kept as "this game has no achievements"`, async (t) => {
    const root = answers(t, () => refusal());

    assert.equal(await epicOfficial._internal.resolveSchema(`sb-${name.length}`, 'english'), null);

    assert.equal(fs.existsSync(path.join(root, 'steam_cache', 'epicOfficial', `sb-${name.length}_en.json`)), false);
  });
}
