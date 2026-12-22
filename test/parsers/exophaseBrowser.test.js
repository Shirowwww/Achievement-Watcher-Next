'use strict';

const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { makeTempDir } = require('../helpers/tempDir');

const userData = makeTempDir('aw-exophase-browser-');
process.env.AW_USER_DATA = userData;

const exophase = require('../../app/parser/exophase.js');
const memo = require('../../app/util/browserLaunchMemo.js');
const pb = require('../../app/util/puppeteerBrowser.js');

const sharedLauncher = pb.launchInstalledBrowser;
const launchWith = (launch) => {
  pb.launchInstalledBrowser = (options) => sharedLauncher(options, { browsers: () => ['edge'], launch });
};
const blocked = async () => Promise.reject({ code: 403 });
const lookUp = (slug, requestImpl = blocked) => exophase.fetchExophaseAchievementsMultiLang({ slug, platform: 'steam', langKeys: ['english'], requestImpl });
const AWARD = '<li><div class="award-details"><div class="award-title"><a>First</a></div><div class="award-description"><p>Do it</p></div></div></li>';

beforeEach(() => {
  exophase.resetExophasePause();
  exophase.resetExophasePageCache();
  memo.forgetFailure(userData);
});

test('many games asking at once and later cost one failed launch, never recorded as "no list"', async () => {
  let launches = 0;
  launchWith(async () => {
    launches += 1;
    throw new Error('Timed out');
  });
  const games = Array.from({ length: 12 }, (_, at) => `game-${at}`);
  const results = await Promise.allSettled(games.map((slug) => lookUp(slug)));
  // Another process, or this one once the pause is over.
  exophase.resetExophasePause();
  results.push(...(await Promise.allSettled([lookUp('later')])));
  assert.equal(launches, 1);
  assert.ok(results.every((result) => result.status === 'rejected' && result.reason.code === 'exophase-paused'));
  assert.equal(exophase.exophaseUnavailableReason(), 'paused', 'the prefetch stops instead of recording a miss');
});

test('a failure another process remembered is obeyed, and an unblocked page still loads', async () => {
  launchWith(async () => assert.fail('no launch while the failure holds'));
  memo.rememberFailure(userData, 'Code: 0');
  await assert.rejects(lookUp('blocked', async () => Promise.reject({ code: 500 })), { code: 'exophase-paused' });
  assert.equal(exophase.exophaseUnavailableReason(), '');
  const page = await lookUp('open', async () => ({ code: 200, body: `<ul>${AWARD}</ul>` }));
  assert.equal(page.items.length, 1);
});

test('lookups running together share one browser, closed once by the last', async () => {
  let launches = 0;
  let closes = 0;
  let openPages = 0;
  const page = () => ({
    setUserAgent: async () => {},
    setRequestInterception: async () => {},
    on: () => {},
    goto: async (url) => {
      await new Promise((resolve) => setTimeout(resolve, url.includes('slow') ? 60 : 5));
      assert.equal(closes, 0, 'not closed under a running lookup');
      return { status: () => 200, headers: () => ({}) };
    },
    waitForSelector: async () => {},
    content: async () => `<ul>${AWARD}</ul>`,
    close: async () => {
      openPages -= 1;
    },
  });
  launchWith(async () => {
    launches += 1;
    return { newPage: async () => ((openPages += 1), page()), close: async () => (closes += 1) };
  });
  const found = await Promise.all(['fast-1', 'slow-1', 'fast-2'].map((slug) => lookUp(slug)));
  assert.ok(found.every((result) => result.items.length === 1));
  assert.deepEqual({ launches, closes, openPages }, { launches: 1, closes: 1, openPages: 0 });
});
