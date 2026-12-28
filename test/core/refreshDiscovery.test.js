'use strict';

// F5 and the refresh button walk the folders again even right after another scan, while a Settings
// save keeps serving the discovery it ran a moment before (#269).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'ui', 'refresh.js'), 'utf8');

// ui/refresh.js run as the page does, with a jQuery that only keeps the handlers it is given.
function page({ account = {}, imported = {} } = {}) {
  const calls = { forgot: 0, scans: 0, asked: [] };
  const handlers = {};
  const node = {
    keydown: (fn) => (handlers.keydown = fn),
    addEventListener: (name, fn) => (handlers[name] = fn),
    is: () => false,
    attr: () => undefined,
    first: () => node,
    data: () => 'general',
    hide: () => node,
    addClass: () => node,
    removeClass: () => node,
    trigger: () => node,
  };
  node[0] = node;
  const $ = (target) => (typeof target === 'function' ? target() : node);
  const context = vm.createContext({
    window: { jQuery: $ },
    document: {},
    $,
    debug: { log: () => {} },
    app: { args: {}, onStart: () => (calls.scans += 1) },
    forgetScanCaches: () => {},
    forgetDiscoveryCache: () => (calls.forgot += 1),
    ipcRenderer: {
      invoke: async (channel) => {
        calls.asked.push(channel);
        return channel === 'retroachievements:status' ? account : imported;
      },
    },
  });
  vm.runInContext(source, context);
  return { context, calls, handlers };
}

const settle = () => new Promise((resolve) => setImmediate(resolve));

test('F5 and the refresh button forget the discovery cache before rescanning', async () => {
  const { calls, handlers } = page();
  let prevented = false;
  handlers.keydown({ which: 116, preventDefault: () => (prevented = true) });
  assert.ok(prevented, 'the page is not reloaded');
  handlers['refresh-library']();
  await settle();
  assert.equal(calls.forgot, 2);
  assert.equal(calls.scans, 2);
});

test('F5 asks a connected RetroAchievements account too, and rescans only when it changed something', async () => {
  const run = async (options) => {
    const { context, calls } = page(options);
    await context.refreshRetroAchievements();
    return calls;
  };
  assert.deepEqual((await run({ account: { connected: false } })).asked, ['retroachievements:status']);
  assert.equal((await run({ account: { connected: true }, imported: { ok: true, result: {} } })).scans, 0);
  assert.equal((await run({ account: { connected: true }, imported: { ok: true, result: { updated: 1 } } })).scans, 1);
});

test('resetUI alone, the path of a Settings save, keeps the discovery cache', () => {
  const { context, calls } = page();
  context.resetUI();
  assert.equal(calls.forgot, 0);
  assert.equal(calls.scans, 1);
});
