'use strict';

// Linux refuses new watches past a limit shared with every other program: the saves are then polled.

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { makeTempDir } = require('../../test/helpers/tempDir.js');
const watch = require('../util/nodeWatch.js');

test('a save written past the limit of watched folders is still reported, until the watch closes', async (t) => {
  const dir = makeTempDir('aw-watch-limit-');
  const save = path.join(dir, '4242', 'achievements.json');
  fs.mkdirSync(path.dirname(save));
  fs.writeFileSync(save, '{}');
  const lastYear = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000);
  fs.utimesSync(save, lastYear, lastYear);
  t.mock.method(fs, 'watch', () => Object.assign(new EventEmitter(), { close() {} }));
  t.mock.timers.enable({ apis: ['setTimeout'] });

  const seen = [];
  const watcher = watch(dir, { recursive: true, filter: /achievements\.json$/ }, (evt, name) => seen.push([evt, name]));
  t.after(() => watcher.close());
  watcher.on('error', () => {});
  watcher.emit('error', Object.assign(new Error('System limit for number of file watchers reached'), { code: 'ENOSPC' }));
  assert.deepEqual(seen, [], 'a save already there is no change');

  fs.writeFileSync(save, '{"A":1}');
  fs.writeFileSync(path.join(dir, '4242', 'other.txt'), 'x');
  t.mock.timers.tick(3000);
  assert.deepEqual(seen, [['update', save]]);

  watcher.close();
  fs.writeFileSync(save, '{"A":1,"B":1}');
  t.mock.timers.tick(60000);
  assert.equal(seen.length, 1);
});
