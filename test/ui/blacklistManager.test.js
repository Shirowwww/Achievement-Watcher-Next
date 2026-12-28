'use strict';

// The list of removed games in Settings, run from ui/settings.js with a slow file read.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'ui', 'settings.js'), 'utf8');

test('two games brought back quickly leave each remaining game once', async () => {
  const from = source.indexOf('async function renderBlacklistManager() {');
  const body = source.slice(from, source.indexOf('\n    }\n', from) + 6);
  let rows = [];
  const element = { empty: () => (rows = []), append: (row) => rows.push(row) };
  const inert = new Proxy(function () {}, { get: () => () => inert });
  let stored = [{ appid: 1, name: 'One' }, { appid: 2, name: 'Two' }, { appid: 3, name: 'Three' }];
  const render = new Function('$', 'blacklist', 'debug', 'resolveMissingBlacklistNames', 'renderOrphanAchievementBackups', 'window', 'localeText', `${body}\nreturn renderBlacklistManager;`)(
    (selector) => (selector === '#blacklist-manager' ? element : inert),
    { getUserDetailed: () => new Promise((resolve) => setTimeout(() => resolve(stored), 5)) },
    { log() {} },
    async () => {},
    () => {},
    {},
    () => ''
  );
  const first = render();
  stored = stored.slice(1);
  const second = render();
  stored = stored.slice(1);
  await Promise.all([first, second]);
  assert.equal(rows.length, 1);
});
