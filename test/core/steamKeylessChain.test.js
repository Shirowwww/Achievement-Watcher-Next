'use strict';

/*
  The keyless Steam chain the library and the Watchdog share: who is asked in what order, through which
  gate, and when "nothing" is a verdict about the game rather than a host that did not answer (#55, #256).
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { makeTempDir } = require('../helpers/tempDir');
const { createSteamKeylessChain } = require('../../app/util/steamKeylessChain.js');

const APPID = 2272360;
const reply = (status, body) => ({ ok: status < 400, status, json: async () => body, text: async () => String(body) });
const EMPTY = { response: {} };
const LISTED = { response: { achievements: [{ internal_name: 'ACH_1', localized_name: 'One' }] } };
const HOSTS = { 'api.steampowered.com': 'api', 'steamcommunity.com': 'steamcommunity', 'steamhunters.com': 'steamhunters' };

// `answers`: a reply per host, or null for a request its gate never let through.
function scene(t, answers, options = {}) {
  const asked = [];
  const failures = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    const host = HOSTS[new URL(url).hostname];
    asked.push(host);
    if (answers[host] instanceof Error) throw answers[host];
    return answers[host];
  });
  const gate = (host) => ({ run: async (task) => (answers[host] === null ? null : task()) });
  const chain = createSteamKeylessChain({
    dataRoot: () => makeTempDir('aw-keyless-'),
    gates: Object.fromEntries(Object.values(HOSTS).map((host) => [host, gate(host)])),
    onFailure: (failure) => failures.push(failure),
    ...options,
  });
  return { asked, failures, chain };
}

test('a schema the official endpoint lists ends the chain', async (t) => {
  const { chain, asked } = scene(t, { api: reply(200, LISTED) });
  const answer = await chain.achievements(APPID, 'english');
  assert.deepEqual([answer.source, answer.achievements.map((entry) => entry.name)], ['official', ['ACH_1']]);
  assert.deepEqual(asked, ['api']);
});

test('an empty official answer is the verdict only once the page and SteamHunters had their say', async (t) => {
  const { chain, asked } = scene(t, { api: reply(200, EMPTY), steamcommunity: reply(200, ''), steamhunters: reply(404) });
  assert.deepEqual(await chain.achievements(APPID, 'english'), { achievements: [], source: 'official' });
  assert.deepEqual(asked, ['api', 'steamcommunity', 'steamhunters']);
});

test('an official body with no response object is no verdict', async (t) => {
  const { chain } = scene(t, { api: reply(200, {}), steamcommunity: reply(404), steamhunters: reply(404) });
  assert.deepEqual(await chain.achievements(APPID, 'english'), { achievements: [], source: 'none' });
});

for (const host of Object.values(HOSTS)) {
  for (const [how, answer] of [['refused', reply(429)], ['never asked, its gate gave up queueing', null]]) {
    test(`${host} ${how}: unknown, never an empty list`, async (t) => {
      const { chain, failures } = scene(t, { api: reply(200, EMPTY), steamcommunity: reply(200, ''), steamhunters: reply(404), [host]: answer });
      assert.deepEqual(await chain.achievements(APPID, 'english'), { achievements: [], source: 'none', networkError: true });
      const refusal = failures.find((failure) => failure.refused);
      assert.equal(refusal.status, answer && 429);
    });
  }
}

test('every request goes through the gate of its host', async (t) => {
  const { chain, asked } = scene(t, { api: null, steamcommunity: null, steamhunters: null });
  await chain.achievements(APPID, 'french');
  await chain.community(APPID, 'french');
  await chain.hunters(APPID);
  assert.deepEqual(asked, []);
});

test('a network found down on the way stops the chain', async (t) => {
  let down = false;
  const { chain, asked } = scene(t, { api: new Error('offline') }, { offline: () => down, onFailure: () => (down = true) });
  assert.deepEqual(await chain.achievements(APPID, 'english'), { achievements: [], source: 'none', networkError: true });
  assert.deepEqual(asked, ['api']);
});

test('title-named rows take the apiNames remembered from a better answer, or are refused on request', async (t) => {
  const root = makeTempDir('aw-keyless-index-');
  const row = '<div class="achieveRow"><div class="achieveImgHolder"><img src="https://x/hash1.jpg"></div><div class="achieveTxt"><h3>One</h3><h5>d</h5></div></div>';
  const answers = { api: reply(200, { response: { achievements: [{ internal_name: 'ACH_1', localized_name: 'One', icon: 'hash1.jpg' }] } }), steamcommunity: reply(200, row), steamhunters: reply(500) };
  const { chain } = scene(t, answers, { dataRoot: () => root });
  await chain.achievements(APPID, 'english');
  assert.ok(fs.existsSync(path.join(root, 'steam_cache', 'apinames', `${APPID}.json`)));
  answers.api = reply(500);
  const titled = await chain.achievements(APPID, 'english');
  assert.deepEqual([titled.source, titled.achievements.map((entry) => entry.name)], ['steamcommunity', ['ACH_1']]);
  assert.deepEqual((await chain.achievements(APPID, 'english', { degraded: false })).achievements, []);
});
