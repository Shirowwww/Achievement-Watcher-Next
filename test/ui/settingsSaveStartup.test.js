'use strict';

/*
  OK in Settings also writes the "start with the session" entry. A system that refuses it (a read-only
  ~/.config/autostart) made every OK fail before options.ini was written, so no setting could be kept.
*/

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'ui', 'settings.js'), 'utf8');

// The end of the OK handler, from the startup entry to the panel closing.
function saveChain(stubs) {
  const from = source.indexOf("const startWithWindows = $('#option_startWithWindows')");
  const to = source.indexOf('closeThemeEditor();', from);
  assert.ok(from > 0 && to > from, 'the save chain was found');
  const names = Object.keys(stubs);
  const run = new Function(...names, `${source.slice(from, to)} closed(); }).catch(failed);`);
  return new Promise((resolve) => {
    const calls = [];
    run(
      ...names.map((name) => {
        if (name === 'closed') return () => resolve({ calls, error: null });
        if (name === 'failed') return (error) => resolve({ calls, error });
        if (name === 'settings') return { setUserDataPath() {}, save: async (config) => calls.push(structuredClone(config)) };
        return stubs[name];
      })
    );
  });
}

const stubs = (setStartup) => ({
  $: () => ({ val: () => 'true' }),
  ipcRenderer: { invoke: setStartup, sendSync: () => '' },
  app: { config: { general: { theme: 'nord', startWithWindows: false } } },
  settings: null,
  withSettingsTimeout: (promise) => promise,
  userDir: { save: async () => {} },
  libraryDirs: { save: async () => {} },
  userDirList: [],
  libraryDirList: [],
  closed: null,
  failed: null,
});

test('a refused startup entry is reported, and the other settings are saved', async () => {
  const { calls, error } = await saveChain(
    stubs(async () => {
      throw new Error('EROFS: read-only file system');
    })
  );
  assert.deepEqual(calls, [{ general: { theme: 'nord', startWithWindows: false } }]);
  assert.equal(error.isStartupSettingError, true);
  assert.match(error.message, /EROFS/);
});

test('an accepted startup entry is saved with the rest', async () => {
  const { calls, error } = await saveChain(stubs(async () => true));
  assert.deepEqual(calls, [{ general: { theme: 'nord', startWithWindows: true } }]);
  assert.equal(error, null);
});
