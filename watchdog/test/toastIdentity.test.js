'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const { resolveToastIdentity, requiresLocalImages, isRegistered, ACHIEVEMENT_WATCHER_AUMID } = require('../util/toastIdentity.js');

// A portable copy has no Start menu shortcut: the registry key AW writes for itself must be enough,
// without falling through to the shortcut scan or Get-StartApps.
test('an id with an AppUserModelId registry key counts as registered', async () => {
  const asked = [];
  const registryDisplayName = async (aumid) => {
    asked.push(aumid);
    return 'AW Next';
  };
  assert.equal(await isRegistered(ACHIEVEMENT_WATCHER_AUMID, { registryDisplayName }), true);
  assert.deepEqual(asked, [ACHIEVEMENT_WATCHER_AUMID]);
});

test('a registry read that fails does not count as registered by itself', { skip: process.platform !== 'win32' && 'Windows-only' }, async (t) => {
  // Get-StartApps is replaced (seconds of PowerShell), on a module of its own so its list is not kept.
  t.mock.method(require('../util/startApps.js'), 'listAumids', async () => []);
  const modulePath = require.resolve('../util/toastIdentity.js');
  delete require.cache[modulePath];
  t.after(() => delete require.cache[modulePath]);
  const fresh = require(modulePath);
  const registryDisplayName = async () => {
    throw new Error('registry unavailable');
  };
  const unknownId = 'io.github.shirowwww.achievement.watcher.test-absent';
  assert.equal(await fresh.isRegistered(unknownId, { registryDisplayName }), false);
});

// Off Windows there is no AppUserModelID to look up: the desktop notification service needs none,
// so nothing is enumerated and nothing warns that toasts will be discarded.
test('off Windows the identity needs no registry and still prefetches artwork', { skip: process.platform === 'win32' && 'Linux-only' }, async () => {
  const lines = [];
  const log = { log: (m) => lines.push(m), warn: (m) => lines.push(m), error: (m) => lines.push(m) };
  const identity = await resolveToastIdentity({}, { log });
  assert.deepEqual(identity, { id: ACHIEVEMENT_WATCHER_AUMID, why: 'desktop notification', registered: true });
  assert.deepEqual(lines, []);
  assert.equal(requiresLocalImages(identity.id), true);
});
