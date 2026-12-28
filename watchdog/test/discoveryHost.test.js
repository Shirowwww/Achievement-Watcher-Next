'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { createDiscoveryHost } = require('../util/discoveryHost.js');

const quiet = { log() {}, warn() {}, error() {} };
const CONSOLE_DIR = path.join(__dirname, '..', 'console');

function fakeProcess(answer) {
  const proc = Object.assign(new EventEmitter(), { sent: [], killed: false });
  proc.send = (message) => {
    proc.sent.push(message);
    setImmediate(() => answer(proc, message));
  };
  proc.kill = () => (proc.killed = true);
  return proc;
}

function hostWith(answer, options = {}) {
  const started = [];
  const host = createDiscoveryHost({
    debug: quiet,
    idleMs: 10,
    start: () => {
      started.push(fakeProcess(answer));
      return started.at(-1);
    },
    ...options,
  });
  return { host, started };
}

test('off, a watcher looks for its games itself', async () => {
  const { host, started } = hostWith(() => {});
  assert.equal(await host.find('xeniaWatch', 'discover', () => 'here'), 'here');
  assert.equal(started.length, 0);
});

test('on, the games come from one process, stopped once idle', async () => {
  const { host, started } = hostWith((proc, { id, watcher }) => proc.emit('message', { id, ok: true, value: watcher }));
  host.enable();
  assert.equal(await host.find('a', 'discover', assert.fail), 'a');
  assert.equal(await host.find('b', 'discover', assert.fail), 'b');
  assert.equal(started.length, 1);
  await new Promise((resolve) => setTimeout(resolve, 40));
  assert.equal(started[0].killed, true);
});

test('a process that dies, cannot start or cannot send its answer falls back to the Watchdog', async () => {
  const dies = hostWith((proc) => proc.emit('exit', 1, null));
  dies.host.enable();
  assert.equal(await dies.host.find('a', 'discover', () => 'here'), 'here');

  const refused = hostWith(null, { start: () => { throw new Error('blocked'); } });
  refused.host.enable();
  assert.equal(await refused.host.find('a', 'discover', () => 'here'), 'here');

  const unsendable = hostWith((proc, { id }) => proc.emit('message', { id, ok: false, unsendable: true }));
  unsendable.host.enable();
  assert.equal(await unsendable.host.find('a', 'discover', () => 'here'), 'here');
});

test('a discovery that failed rejects, as it would in the Watchdog', async () => {
  const { host } = hostWith((proc, { id }) => proc.emit('message', { id, ok: false, error: 'unreadable' }));
  host.enable();
  await assert.rejects(host.find('a', 'discover', assert.fail), /unreadable/);
});

test('every discovery a watcher asks for exists, and the real process answers it', async (t) => {
  const host = createDiscoveryHost({ debug: quiet });
  host.enable();
  t.after(host.stop);
  // A watcher made by a shared module names itself by its tag or its `file`.
  const wanted = [['markerpatchWatch', 'discoverGame'], ['madnesspatchWatch', 'discoverGame'], ['trophynxWatch', 'discover'], ['greenyWatch', 'discover']];
  for (const name of fs.readdirSync(CONSOLE_DIR).filter((file) => file.endsWith('.js'))) {
    const source = fs.readFileSync(path.join(CONSOLE_DIR, name), 'utf8');
    for (const [, watcher, method] of source.matchAll(/findGames\('(\w+)', '(\w+)'/g)) wanted.push([watcher, method]);
    for (const [, watcher] of source.matchAll(/^ {2}file: '(\w+)'/gm)) wanted.push([watcher, 'discover']);
  }
  assert.ok(wanted.length >= 16, `${wanted.length} discoveries found`);
  for (const [watcher, method] of wanted) {
    assert.ok(fs.readdirSync(CONSOLE_DIR).includes(`${watcher}.js`), `${watcher}.js`);
    const found = await host.find(watcher, method, () => assert.fail(`${watcher}.${method} did not run in its process`));
    assert.ok(found === null || typeof found === 'object', `${watcher}.${method}`);
  }
});
