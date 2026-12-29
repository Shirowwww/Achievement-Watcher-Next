'use strict';

/*
  What the feed answers to each command Settings and third-party clients send, over a real connection.
  The renderer waits for these replies, an unknown command's included.
*/

const assert = require('node:assert/strict');
const { once } = require('node:events');
const http = require('node:http');
const path = require('node:path');
const test = require('node:test');
const ws = require('ws');
const { makeTempDir } = require('../../test/helpers/tempDir');

process.env.AW_USER_DATA = path.join(makeTempDir('aw-wscommands-'), 'userData');
const websocket = require('../websocket.js');

const ran = [];
const runner = (kind) => async (game) => {
  ran.push([kind, game]);
  if (kind === 'platinum') throw new Error('toast refused');
};
const tests = {
  ...Object.fromEntries(['toast', 'bronze', 'silver', 'gold', 'rare', 'progress', 'playtime', 'platinum'].map((kind) => [kind, runner(kind)])),
  besidePopup: async (kind, { game }) => ran.push(['feed', kind, game]),
  vibration: async (values) => ran.push(['vibration', values]),
  prepare: async () => ran.push(['prepare']),
};

let client;
let server;
test.before(async (t) => {
  const create = http.createServer;
  t.mock.method(http, 'createServer', () => (server = create()));
  // The heartbeat has no stop of its own: it must not keep this process alive.
  const every = globalThis.setInterval;
  t.mock.method(globalThis, 'setInterval', (...args) => every(...args).unref());
  websocket({ port: 0, tests });
  await once(server, 'listening');
  client = new ws(`ws://127.0.0.1:${server.address().port}`);
  await once(client, 'open');
});
test.after(() => {
  client.terminate();
  server.close();
});

async function ask(request) {
  ran.length = 0;
  client.send(JSON.stringify(request));
  const [answer] = await once(client, 'message');
  return JSON.parse(answer);
}

test('each test command runs its own kind and reports the outcome', async () => {
  for (const kind of ['toast', 'bronze', 'silver', 'gold', 'rare', 'progress', 'playtime']) {
    assert.deepEqual(await ask({ cmd: `${kind}-test` }), { cmd: `${kind}-test`, success: true });
    assert.deepEqual(ran, [[kind, null]]);
  }
  assert.deepEqual(await ask({ cmd: 'platinum-test' }), { cmd: 'platinum-test', success: false, error: 'Error: toast refused' });
});

test('the previewed game goes with the test, and only as an object', async () => {
  const game = { appid: 480, name: 'Spacewar' };
  await ask({ cmd: 'rare-test', game });
  assert.deepEqual(ran, [['rare', game]]);
  await ask({ cmd: 'rare-test', game: 'Spacewar' });
  assert.deepEqual(ran, [['rare', null]]);
});

test('broadcast-test runs what goes with a popup, an unknown kind as the plain unlock', async () => {
  assert.deepEqual(await ask({ cmd: 'broadcast-test', kind: 'platinum' }), { cmd: 'broadcast-test', success: true });
  assert.deepEqual(ran, [['feed', 'platinum', null]]);
  await ask({ cmd: 'broadcast-test', kind: 'besidePopup', game: { appid: 1 } });
  assert.deepEqual(ran, [['feed', 'toast', { appid: 1 }]]);
});

test('vibration-test runs the pad at the values of the sliders', async () => {
  assert.deepEqual(await ask({ cmd: 'vibration-test', strength: 70, seconds: 1.5 }), { cmd: 'vibration-test', success: true });
  assert.deepEqual(ran, [['vibration', { rumbleStrength: 70, rumbleSeconds: 1.5 }]]);
});

test('an unknown command is answered, and test sends the sample unlock', async () => {
  assert.deepEqual(await ask({ cmd: 'nothing-test' }), { cmd: 'nothing-test', success: false, error: "unknown command 'nothing-test'" });
  const sample = await ask({ cmd: 'test' });
  assert.deepEqual([sample.appID, sample.achievement], [480, 'ACH_WIN_ONE_GAME']);
  assert.deepEqual(ran, []);
});
