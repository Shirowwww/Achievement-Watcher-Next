'use strict';

// A library scan that fails after some games are already listed (app/app.js).

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const appJs = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'app.js'), 'utf8');
const between = (from, to) => {
  const start = appJs.indexOf(from);
  assert.notEqual(start, -1, from);
  return appJs.slice(start, appJs.indexOf(to, start));
};
const t = (key) => key;

test('a scan that fails halfway says "no games" only when none is listed', () => {
  const body = between(".catch((err) => {\n        loadingElem.elem.hide();", '\n      })').slice('.catch((err) => {'.length);
  const run = (tiles) => {
    const calls = [];
    const scope = {
      $: (selector) => ({ addClass() {}, show: () => calls.push(selector) }),
      t,
      self: {},
      revalidating: false,
      loadingElem: { elem: { hide() {} } },
      gameElements: new Map(tiles.map((id) => [id, {}])),
      setLibraryBusyCursor() {},
      clearSkeletonTiles() {},
      markLibraryDelivered() {},
      updateInstalledEmptyState: () => calls.push('filters'),
      releaseScanGuard() {},
      remote: { dialog: { showMessageBoxSync: () => calls.push('error') } },
    };
    new Function('err', ...Object.keys(scope), body)(new Error('scan'), ...Object.values(scope));
    return calls;
  };
  assert.deepEqual(run(['10']), ['filters', 'error']);
  assert.deepEqual(run([]), ['#game-list .isEmpty', 'error']);
});
