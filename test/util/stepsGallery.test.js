'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { test } = require('node:test');

const root = path.join(__dirname, '..', '..');
const { listSets, fetchSet, gameQuery } = require(path.join(root, 'app', 'util', 'stepsGallery.js'));
const links = require(path.join(root, 'app', 'util', 'links.js'));

const SET = {
  format: 'aw-next-achievement-steps',
  version: 1,
  game: { name: 'Spacewar', appid: '480' },
  achievements: [{ name: 'ACH_WIN', displayName: 'Win', steps: ['Play', 'Win'] }],
};

const entry = (slug, game, extra = {}) => ({ slug, name: slug, game, achievements: 1, steps: 2, file: { path: `community/${slug}.steps.json` }, ...extra });
const LISTING = {
  sets: [
    entry('by-name', { name: 'SPACEWAR', appid: 'gog-1' }, { downloads: 50 }),
    entry('by-id', { name: 'Spacewar', appid: '480' }),
    entry('other-game', { name: 'Portal', appid: '400' }),
  ],
};

// A fetch that answers from a table of address -> body, and fails on anything else.
function fakeFetch(answers, seen = []) {
  return async (url) => {
    seen.push(String(url));
    const key = Object.keys(answers).find((prefix) => String(url).startsWith(prefix));
    if (!key) throw new TypeError('fetch failed');
    const body = Buffer.from(typeof answers[key] === 'string' ? answers[key] : JSON.stringify(answers[key]));
    return { ok: true, status: 200, headers: new Map([['content-length', String(body.length)]]), arrayBuffer: async () => body };
  };
}

test('the sets of a game come from the service, its own id first, then by name', async () => {
  const seen = [];
  const answer = await listSets({ appid: '480', names: ['Spacewar'] }, { fetchImpl: fakeFetch({ [links.community.galleryService]: LISTING }, seen) });

  assert.equal(answer.ok, true);
  assert.equal(answer.source, 'service');
  assert.deepEqual(answer.sets.map((set) => [set.slug, set.match]), [['by-id', 'appid'], ['by-name', 'name']]);
  assert.match(seen[0], /\/api\/steps\?appid=480&name=Spacewar$/);
});

test('a service that does not answer falls back to the listing on the site', async () => {
  const answer = await listSets({ appid: '480', names: [] }, { fetchImpl: fakeFetch({ [`${links.SITE}/gallery/steps/index.json`]: LISTING }) });

  assert.equal(answer.ok, true);
  assert.equal(answer.source, 'site');
  assert.deepEqual(answer.sets.map((set) => set.slug), ['by-id']);
});

test('offline, the answer says so instead of throwing', async () => {
  assert.deepEqual(await listSets({ appid: '480' }, { fetchImpl: fakeFetch({}) }), { ok: false, error: 'offline' });
  assert.deepEqual(await fetchSet({ slug: 'by-id', source: 'site' }, { fetchImpl: fakeFetch({}) }), { ok: false, error: 'offline' });
});

test('a listing entry is rebuilt from what the dialog shows, and a bad slug drops it', async () => {
  const hostile = {
    sets: [
      entry('../../etc', { name: 'Spacewar', appid: '480' }),
      entry('fine-one', { name: 'Spacewar', appid: '480' }, { by: 'x'.repeat(500), file: { path: 'https://elsewhere.example/evil' }, extra: 1 }),
    ],
  };
  const answer = await listSets({ appid: '480' }, { fetchImpl: fakeFetch({ [links.community.galleryService]: hostile }) });

  assert.deepEqual(answer.sets.map((set) => set.slug), ['fine-one']);
  assert.equal(answer.sets[0].by.length, 60);
  assert.equal('file' in answer.sets[0], false);
  assert.equal('extra' in answer.sets[0], false);
});

test('a set is downloaded from an address built from its slug and read like an imported file', async () => {
  const seen = [];
  const fetchImpl = fakeFetch({ [links.community.galleryService]: SET, [`${links.SITE}/gallery/steps/community/`]: SET }, seen);

  const fromService = await fetchSet({ slug: 'by-id', source: 'service' }, { fetchImpl });
  const fromSite = await fetchSet({ slug: 'by-id', source: 'site' }, { fetchImpl });

  assert.equal(fromService.ok, true);
  assert.equal(JSON.parse(fromService.text).achievements[0].steps.length, 2);
  assert.equal(fromSite.ok, true);
  assert.deepEqual(seen, [`${links.community.galleryService}/api/steps/by-id.steps.json`, `${links.SITE}/gallery/steps/community/by-id.steps.json`]);
});

test('a download that is not a steps file, or a request out of bounds, is refused', async () => {
  const fetchImpl = fakeFetch({ [links.community.galleryService]: '<html>not json</html>' });

  assert.deepEqual(await fetchSet({ slug: 'by-id', source: 'service' }, { fetchImpl }), { ok: false, error: 'refused' });
  assert.deepEqual(await fetchSet({ slug: '../x', source: 'service' }, { fetchImpl }), { ok: false, error: 'refused' });
  assert.deepEqual(await fetchSet({ slug: 'by-id', source: 'https://elsewhere.example' }, { fetchImpl }), { ok: false, error: 'refused' });
  assert.deepEqual(await listSets({ appid: 'not an id!', names: [] }, { fetchImpl }), { ok: false, error: 'no-game' });
});

test('the game sent by the renderer is narrowed to an id and four short titles', () => {
  const query = gameQuery({ appid: '480', names: ['A', 'A', 'B', 'C', 'D', 'E', 42, 'x'.repeat(300)] });

  assert.equal(query.appid, '480');
  assert.deepEqual(query.names, ['A', 'B', 'C', 'D']);
  assert.deepEqual(gameQuery(null), { appid: '', names: [] });
});
