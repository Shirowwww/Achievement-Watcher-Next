'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { test } = require('node:test');

const root = path.join(__dirname, '..', '..');
const { listSets, fetchSet, submitSet, pageOnline, gameQuery } = require(path.join(root, 'app', 'util', 'stepsGallery.js'));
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

// One canned answer of the gallery service to a POST, recording what was sent.
function answering(status, body, seen = []) {
  return async (url, init) => {
    seen.push({ url: String(url), init });
    if (status === 'network') throw new TypeError('fetch failed');
    const bytes = Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
    return { ok: status >= 200 && status < 300, status, headers: new Map(), arrayBuffer: async () => bytes };
  };
}
const OWN_EXPORT = JSON.stringify({ ...SET, achievements: [{ ...SET.achievements[0], steps: ['Play', 'Play', 'Win'] }] }, null, 2);

test('publishing posts the set as the gallery reader rewrites it, to the fixed address, with the typed fields clipped', async () => {
  const seen = [];
  const answer = await submitSet(
    { text: OWN_EXPORT, name: 'Spacewar\n100%', description: 'd'.repeat(500), by: 'b'.repeat(100), url: 'https://elsewhere.example/' },
    { fetchImpl: answering(202, { status: 'pending', sha256: 'a'.repeat(64), name: 'Spacewar 100%' }, seen) }
  );

  assert.deepEqual(answer, { ok: true, status: 'sent' });
  assert.equal(seen.length, 1);
  const url = new URL(seen[0].url);
  assert.equal(url.origin + url.pathname, `${links.community.galleryService}/api/steps`);
  assert.equal(url.searchParams.get('name'), 'Spacewar 100%');
  assert.equal(url.searchParams.get('description').length, 200);
  assert.equal(url.searchParams.get('by').length, 60);
  assert.equal(seen[0].init.method, 'POST');
  assert.equal(seen[0].init.redirect, 'error');
  assert.ok(seen[0].init.signal);
  assert.deepEqual(JSON.parse(seen[0].init.body).achievements[0].steps, ['Play', 'Win'], 'the duplicate step is dropped as the service would');
});

test('every answer of the service becomes one state the dialog knows', async () => {
  const cases = [
    [200, { status: 'pending', sha256: 'a' }, { ok: true, status: 'pending' }],
    [200, { status: 'published', sha256: 'a' }, { ok: true, status: 'published' }],
    [200, { status: 'rejected', sha256: 'a' }, { ok: true, status: 'rejected' }],
    [429, { error: 'That is enough submissions for now. Try again later.' }, { ok: false, error: 'busy' }],
    [413, { error: 'That file is larger than the gallery accepts.' }, { ok: false, error: 'refused', message: 'That file is larger than the gallery accepts.' }],
    [400, { error: "The app's own reader refused this file: The file holds no step." }, { ok: false, error: 'refused', message: "The app's own reader refused this file: The file holds no step." }],
    [503, { error: 'The moderation queue is full. Try again in a day or two.' }, { ok: false, error: 'refused', message: 'The moderation queue is full. Try again in a day or two.' }],
    [502, '<html>Bad gateway</html>', { ok: false, error: 'offline' }],
    [200, '<html>captive portal</html>', { ok: false, error: 'offline' }],
    [200, { status: 'something-new' }, { ok: false, error: 'offline' }],
    ['network', null, { ok: false, error: 'offline' }],
  ];
  for (const [status, body, expected] of cases) {
    assert.deepEqual(await submitSet({ text: OWN_EXPORT, name: 'x' }, { fetchImpl: answering(status, body) }), expected, `${status} ${JSON.stringify(body)}`);
  }
});

test('a reason from the service is shown as one bounded line', async () => {
  const answer = await submitSet({ text: OWN_EXPORT }, { fetchImpl: answering(400, { error: `bad\n${'x'.repeat(1000)}` }) });

  assert.equal(answer.error, 'refused');
  assert.equal(answer.message.length, 300);
  assert.doesNotMatch(answer.message, /\n/);
});

test('a set the gallery would refuse is never sent', async () => {
  const seen = [];
  const noGame = JSON.stringify({ ...SET, game: { name: '', appid: '480' } });

  for (const text of [noGame, 'not json', null, { not: 'text' }]) {
    const answer = await submitSet({ text }, { fetchImpl: answering(202, { status: 'pending' }, seen) });
    assert.equal(answer.ok, false);
    assert.equal(answer.error, 'refused');
    assert.ok(answer.message);
  }
  assert.equal(seen.length, 0);
});

test('the gallery page is linked only from builds whose website carries it', () => {
  assert.equal(pageOnline('3.13.1'), false);
  assert.equal(pageOnline('3.13.2-nightly.33'), false);
  assert.equal(pageOnline('3.13.2'), true);
  assert.equal(pageOnline('3.14.0'), true);
  assert.equal(pageOnline('3.14.1-nightly.2'), true);
  assert.equal(pageOnline(''), false);
  assert.equal(pageOnline(undefined), false);
});

test('reading the gallery refuses redirects, like sending to it', async () => {
  const seen = [];
  const fetchImpl = async (url, init) => {
    seen.push(init && init.redirect);
    throw new Error('stop');
  };
  await fetchSet({ slug: 'by-id', source: 'service' }, { fetchImpl });
  await listSets({ appid: '480', name: 'Spacewar' }, { fetchImpl }).catch(() => {});
  assert.ok(seen.length >= 2);
  assert.ok(seen.every((value) => value === 'error'));
});

test('a service whose answer is no listing gives way to the one on the site', async () => {
  const fetchImpl = fakeFetch({ [`${links.SITE}/gallery/steps/index.json`]: LISTING });
  const maintenance = async (url, options) => (url.startsWith(links.community.galleryService) ? new Response('{"error":"maintenance"}') : fetchImpl(url, options));
  const answer = await listSets({ appid: '480', names: [] }, { fetchImpl: maintenance });
  assert.equal(answer.source, 'site');
  assert.deepEqual(answer.sets.map((set) => set.slug), ['by-id']);
});
