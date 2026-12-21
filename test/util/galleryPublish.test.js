'use strict';

/*
  Publish to the gallery for presets and themes (util/galleryPublish.js over util/gallerySubmit.js):
  the package is the app's own export, read back before it leaves, sent to the fixed address, and
  every answer of the service becomes one state. No network: fetch is stubbed throughout.
*/

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

const root = path.join(__dirname, '..', '..');
const app = (...parts) => path.join(root, 'app', ...parts);
const { preparePackage, publishPackage, swatchesOf } = require(app('util', 'galleryPublish.js'));
const { submitPackage, MAX_ANSWER_BYTES } = require(app('util', 'gallerySubmit.js'));
const presetPackage = require(app('util', 'presetPackage.js'));
const themePackage = require(app('util', 'themePackage.js'));
const links = require(app('util', 'links.js'));

const APP_VERSION = '3.14.0';

function presetFolder(t, extra = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-publish-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><div class="card">Unlocked</div>');
  fs.writeFileSync(path.join(dir, 'style.css'), '.card { color: #fff; }');
  for (const [name, data] of Object.entries(extra)) fs.writeFileSync(path.join(dir, name), data);
  return dir;
}

// What presetLibrary.js hands over: the name and a writer, recording where it wrote.
function presetPlan(t, extra) {
  const presetDir = presetFolder(t, extra);
  const plan = {
    ok: true,
    name: 'Neon Card',
    written: [],
    write: (destination) => {
      plan.written.push(destination);
      return presetPackage.exportPreset({ presetDir, name: 'Neon Card', destination, meta: { description: 'Bright and loud', author: 'Mira' }, appVersion: APP_VERSION });
    },
  };
  return plan;
}

function themePlan() {
  return {
    ok: true,
    name: 'Midnight Ink',
    write: (destination) => themePackage.exportTheme({ theme: themePackage.themeFromBuiltin('dracula'), name: 'Midnight Ink', destination, meta: { author: 'Ulrike' }, base: 'dracula', appVersion: APP_VERSION }),
  };
}

// One canned answer of the gallery service, recording what was sent.
function answering(status, body, seen = [], headers = {}) {
  return async (url, init) => {
    seen.push({ url: String(url), init });
    if (status === 'network') throw new TypeError('fetch failed');
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers });
  };
}

test('a preset is published as the package Export writes, to the fixed presets route, with the typed fields', async (t) => {
  const seen = [];
  const plan = presetPlan(t);
  const answer = await publishPackage('preset', plan, { name: 'Neon\ncard', description: 'd'.repeat(500), by: 'Mira', url: 'https://elsewhere.example/' }, {
    appVersion: APP_VERSION,
    fetchImpl: answering(202, { status: 'pending', sha256: 'a'.repeat(64), name: 'Neon card' }, seen),
  });

  assert.deepEqual(answer, { ok: true, status: 'sent' });
  assert.equal(seen.length, 1);
  const url = new URL(seen[0].url);
  assert.equal(url.origin + url.pathname, `${links.community.galleryService}/api/presets`);
  assert.equal(url.searchParams.get('name'), 'Neon card');
  assert.equal(url.searchParams.get('description').length, 200);
  assert.equal(url.searchParams.get('by'), 'Mira');
  assert.equal(url.searchParams.has('url'), false);
  assert.equal(seen[0].init.method, 'POST');
  assert.equal(seen[0].init.redirect, 'error');
  assert.equal(seen[0].init.headers['content-type'], 'application/octet-stream');
  assert.ok(seen[0].init.signal);
  assert.equal(seen[0].init.body.subarray(0, 2).toString('ascii'), 'PK', 'the body is the .awpreset archive');
  assert.equal(fs.existsSync(path.dirname(plan.written[0])), false, 'the throwaway package is gone');
});

test('a theme goes to the themes route', async () => {
  const seen = [];
  const answer = await publishPackage('theme', themePlan(), { name: 'Midnight Ink' }, { appVersion: APP_VERSION, fetchImpl: answering(202, { status: 'pending' }, seen) });

  assert.deepEqual(answer, { ok: true, status: 'sent' });
  assert.equal(new URL(seen[0].url).pathname, '/api/themes');
  assert.equal(seen[0].init.body.subarray(0, 2).toString('ascii'), 'PK');
});

test('every answer of the service becomes one state the dialog knows, for presets and themes alike', async (t) => {
  const cases = [
    [202, { status: 'pending', sha256: 'a' }, { ok: true, status: 'sent' }],
    [200, { status: 'pending', sha256: 'a' }, { ok: true, status: 'pending' }],
    [200, { status: 'published', sha256: 'a' }, { ok: true, status: 'published' }],
    [200, { status: 'rejected', sha256: 'a' }, { ok: true, status: 'rejected' }],
    [429, { error: 'That is enough submissions for now. Try again later.' }, { ok: false, error: 'busy' }],
    [413, { error: 'That file is larger than the gallery accepts.' }, { ok: false, error: 'refused', message: 'That file is larger than the gallery accepts.' }],
    [400, { error: "The app's own reader refused this package: missing-entry" }, { ok: false, error: 'refused', message: "The app's own reader refused this package: missing-entry" }],
    [400, { error: 'The preset renders at 20x10, too small to read in a listing.' }, { ok: false, error: 'refused', message: 'The preset renders at 20x10, too small to read in a listing.' }],
    [500, { error: 'The preview could not be rendered.' }, { ok: false, error: 'refused', message: 'The preview could not be rendered.' }],
    [504, { error: 'The preset took too long to draw itself. Try again, or send a simpler one.' }, { ok: false, error: 'refused', message: 'The preset took too long to draw itself. Try again, or send a simpler one.' }],
    [503, { error: 'The moderation queue is full. Try again in a day or two.' }, { ok: false, error: 'refused', message: 'The moderation queue is full. Try again in a day or two.' }],
    [502, '<html>Bad gateway</html>', { ok: false, error: 'offline' }],
    [200, '<html>captive portal</html>', { ok: false, error: 'offline' }],
    [200, { status: 'something-new' }, { ok: false, error: 'offline' }],
    [202, { status: 'published' }, { ok: false, error: 'offline' }],
    ['network', null, { ok: false, error: 'offline' }],
  ];
  const plans = { preset: presetPlan(t), theme: themePlan() };
  for (const [kind, plan] of Object.entries(plans)) {
    for (const [status, body, expected] of cases) {
      const answer = await publishPackage(kind, plan, { name: 'x' }, { appVersion: APP_VERSION, fetchImpl: answering(status, body) });
      assert.deepEqual(answer, expected, `${kind} ${status} ${JSON.stringify(body)}`);
    }
  }
});

test('an answer too large to be the gallery speaking is not read to its end', async () => {
  const long = JSON.stringify({ status: 'pending', pad: 'x'.repeat(MAX_ANSWER_BYTES) });
  const fields = { name: 'x' };
  const request = { route: '/api/presets', body: Buffer.from('PK'), contentType: 'application/octet-stream', fields };

  assert.deepEqual(await submitPackage(request, { fetchImpl: answering(202, long) }), { ok: false, error: 'offline' });
  assert.deepEqual(await submitPackage(request, { fetchImpl: answering(202, { status: 'pending' }, [], { 'content-length': String(MAX_ANSWER_BYTES + 1) }) }), { ok: false, error: 'offline' });
});

test('a service that never answers times out as offline', async () => {
  // AbortSignal.timeout does not hold the event loop open, and Node 22 ends a test whose loop drains.
  const hanging = (url, init) =>
    new Promise((resolve, reject) => {
      const alive = setInterval(() => {}, 1000);
      init.signal.addEventListener('abort', () => {
        clearInterval(alive);
        reject(init.signal.reason);
      });
    });
  const answer = await submitPackage({ route: '/api/themes', body: Buffer.from('PK'), contentType: 'application/octet-stream' }, { fetchImpl: hanging, timeoutMs: 20 });

  assert.deepEqual(answer, { ok: false, error: 'offline' });
});

test('only the gallery routes can be posted to', async () => {
  await assert.rejects(submitPackage({ route: '/api/admin/queue', body: '' }, { fetchImpl: answering(200, {}) }), /unknown gallery route/);
  await assert.rejects(preparePackage('steps', themePlan()), /unknown gallery kind/);
});

test('prepare describes the package the app wrote: its name, credit, file count and colours', async (t) => {
  const preset = await preparePackage('preset', presetPlan(t), { appVersion: APP_VERSION });
  assert.equal(preset.ok, true);
  assert.equal(preset.problem, '');
  assert.equal(preset.name, 'Neon Card');
  assert.equal(preset.description, 'Bright and loud');
  assert.equal(preset.author, 'Mira');
  assert.equal(preset.summary.files, 2);

  const theme = await preparePackage('theme', themePlan(), { appVersion: APP_VERSION });
  assert.equal(theme.ok, true);
  assert.equal(theme.name, 'Midnight Ink');
  assert.equal(theme.author, 'Ulrike');
  assert.equal(theme.summary.images, 0);
  assert.ok(theme.summary.swatches.length >= 2 && theme.summary.swatches.length <= 8);
  assert.ok(theme.summary.swatches.every((color) => /^#[0-9a-f]{3,8}$/.test(color)));
});

test('what Export refuses is refused the same way, and nothing reaches the network', async () => {
  const seen = [];
  const fetchImpl = answering(202, { status: 'pending' }, seen);
  const reserved = { ok: false, error: 'reserved-name', name: 'Dracula' };

  assert.deepEqual(await preparePackage('theme', reserved), { ok: false, error: 'reserved-name', name: 'Dracula' });
  assert.deepEqual(await preparePackage('theme', { ok: false, error: 'css-theme-not-exportable' }), { ok: false, error: 'css-theme-not-exportable' });
  assert.deepEqual(await preparePackage('preset', { ok: false, error: 'layered-not-exportable' }), { ok: false, error: 'layered-not-exportable' });
  assert.deepEqual(await publishPackage('theme', reserved, { name: 'x' }, { fetchImpl }), { ok: false, error: 'refused', message: 'reserved-name' });
  assert.equal(seen.length, 0);
});

test('a package the app\'s own reader refuses opens on the reason and is never sent', async () => {
  const seen = [];
  const broken = { ok: true, name: 'Broken', write: (destination) => (fs.writeFileSync(destination, 'not a zip'), { ok: true }) };

  const ready = await preparePackage('preset', broken, { appVersion: APP_VERSION });
  assert.equal(ready.ok, true);
  assert.equal(ready.name, 'Broken');
  assert.match(ready.problem, /reader refused this package: unreadable-package/);

  const answer = await publishPackage('preset', broken, { name: 'x' }, { fetchImpl: answering(202, { status: 'pending' }, seen) });
  assert.equal(answer.error, 'refused');
  assert.match(answer.message, /unreadable-package/);
  assert.equal(seen.length, 0);
});

test('a package over the size the gallery accepts is stopped before it is uploaded', async (t) => {
  const seen = [];
  const heavy = presetPlan(t, { 'backdrop.png': crypto.randomBytes(5 * 1024 * 1024) });

  const ready = await preparePackage('preset', heavy, { appVersion: APP_VERSION });
  assert.match(ready.problem, /over the 4 MB the gallery accepts/);
  const answer = await publishPackage('preset', heavy, { name: 'x' }, { fetchImpl: answering(202, { status: 'pending' }, seen) });
  assert.equal(answer.error, 'refused');
  assert.equal(seen.length, 0);
});

test('swatches keep distinct valid colours only, eight at most', () => {
  const theme = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`l${i}`, { color: i < 2 ? '#ABCDEF' : `#0000${String(i).padStart(2, '0')}` }]));
  theme.bad = { color: 'url(javascript:alert(1))' };

  const colors = swatchesOf(theme);
  assert.equal(colors.length, 8);
  assert.equal(colors[0], '#abcdef');
  assert.equal(new Set(colors).size, 8);
  assert.deepEqual(swatchesOf(null), []);
});
