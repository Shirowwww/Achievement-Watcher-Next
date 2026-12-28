'use strict';

// A set taken off the gallery (404 or 410) is said to be gone, not unreachable.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const appDir = path.join(__dirname, '..', '..', 'app');
const { fetchSet } = require(path.join(appDir, 'util', 'stepsGallery.js'));
const { lift } = require('../helpers/liftSource.js');
const appJs = fs.readFileSync(path.join(appDir, 'app.js'), 'utf8');

const status = (code) => async () => ({ ok: false, status: code, headers: new Map(), arrayBuffer: async () => new ArrayBuffer(0) });

test('a download answered 404 or 410 is a removed set, any other failure is not', async () => {
  for (const source of ['service', 'site']) {
    for (const code of [404, 410]) assert.deepEqual(await fetchSet({ slug: 'by-id', source }, { fetchImpl: status(code) }), { ok: false, error: 'removed' });
    assert.deepEqual(await fetchSet({ slug: 'by-id', source }, { fetchImpl: status(503) }), { ok: false, error: 'offline' });
  }
});

test('the message names the reason', () => {
  const { stepsFetchErrorText } = lift(appJs, ['stepsFetchErrorText'], { t: (key) => key });
  assert.equal(stepsFetchErrorText({ error: 'removed' }), 'steps-gallery-removed');
  assert.equal(stepsFetchErrorText({ error: 'refused' }), 'steps-import-refused');
  assert.equal(stepsFetchErrorText({ error: 'offline' }), 'steps-gallery-fetch-failed');
  assert.equal(stepsFetchErrorText(null), 'steps-gallery-fetch-failed');
});

test('a link to a set says removed only when the service itself says so', async () => {
  const linked = (answers) => lift(appJs, ['fetchLinkedSteps'], { ipcRenderer: { invoke: async (channel, { source }) => answers[source] } }).fetchLinkedSteps('by-id');
  const removed = { ok: false, error: 'removed' };
  const offline = { ok: false, error: 'offline' };
  const copy = { ok: true, text: '{}' };
  assert.deepEqual(await linked({ service: removed, site: removed }), removed);
  assert.deepEqual(await linked({ service: removed, site: offline }), removed);
  assert.deepEqual(await linked({ service: removed, site: copy }), copy);
  // The site is published later than the service: a set it lacks may only be new.
  assert.deepEqual(await linked({ service: offline, site: removed }), offline);
});
