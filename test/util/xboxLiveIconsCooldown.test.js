'use strict';

// A host that answers with a lasting refusal is not asked again for every window opening.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');
const xboxLiveIcons = require('../../app/util/xboxLiveIcons.js');

const URL = 'http://image.xboxlive.com/global/t.4D5307E6/ach/0/1a';
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);

// One fetch implementation per test: the host cooldown is kept per implementation.
function answering(status, body = Buffer.alloc(0)) {
  const fetchImpl = async () => {
    fetchImpl.calls += 1;
    return { status, ok: status >= 200 && status < 300, arrayBuffer: async () => body };
  };
  fetchImpl.calls = 0;
  return fetchImpl;
}

const iconIn = () => path.join(makeTempDir('aw-xbox-icons-'), 'a.png');

for (const status of [403, 410]) {
  test(`a ${status} is remembered like a 404: the picture is not asked for again`, async () => {
    const icon = iconIn();
    const fetchImpl = answering(status);

    assert.equal(await xboxLiveIcons.fetchImage(URL, icon, fetchImpl), 'missing');
    assert.equal(await xboxLiveIcons.fetchImage(URL, icon, fetchImpl), 'missing');

    assert.equal(fetchImpl.calls, 1);
    assert.ok(fs.existsSync(`${icon}.missing`));
  });
}

for (const [label, status, body] of [
  ['a server error', 503, Buffer.alloc(0)],
  ['an answer that is not a picture', 200, Buffer.from('<html>blocked</html>')],
]) {
  test(`${label} puts the host in a cooldown instead of being asked again at once`, async () => {
    const fetchImpl = answering(status, body);

    assert.equal(await xboxLiveIcons.fetchImage(URL, iconIn(), fetchImpl), 'failed');
    assert.equal(await xboxLiveIcons.fetchImage(URL, iconIn(), fetchImpl), 'failed');

    assert.equal(fetchImpl.calls, 1);
  });
}

test('a picture is still downloaded when the host answers', async () => {
  const icon = iconIn();
  assert.equal(await xboxLiveIcons.fetchImage(URL, icon, answering(200, PNG)), 'ok');
  assert.ok(fs.existsSync(icon));
});
