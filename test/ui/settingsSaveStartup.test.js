'use strict';

/*
  OK in Settings also writes the "start with the session" entry. A system that refuses it (a read-only
  ~/.config/autostart) made every OK fail before options.ini was written, so no setting could be kept;
  then it reported the refusal in place of applying what had just been saved.
*/

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'ui', 'settings.js'), 'utf8');

// The end of the OK handler, from the startup entry to the panel closed.
async function pressOk({ setStartup, writeOptions = async () => {}, rescanNeeded = false, cancelMeanwhile = false }) {
  const from = source.indexOf("const startWithWindows = $('#option_startWithWindows')");
  const to = source.indexOf("    });\n\n    $('#settings .arrow-list .next')", from);
  const reporter = source.indexOf('    function showSettingsSaveError(');
  assert.ok(from > 0 && to > from && reporter > 0, 'the save chain was found');
  const cancelAt = source.indexOf("    $('#btn-settings-cancel, #settings .overlay').click(");
  const seen = { restored: 0, saved: [], errors: [], rescans: 0, closed: 0, themes: 0, themeDrafts: 0 };
  const chain = new Proxy(function () {}, { get: (target, name) => (name === 'val' ? () => 'true' : name === '0' ? {} : name === Symbol.toPrimitive ? () => 'chain' : () => chain) });
  const stubs = {
    $: () => chain,
    self: chain,
    window: {},
    ipcRenderer: { invoke: setStartup, sendSync: () => '', send: () => (seen.themes += 1) },
    app: { config: { general: { theme: 'nord', startWithWindows: false }, achievement: { lang: 'english' } } },
    settings: { setUserDataPath() {}, save: async (config) => (await writeOptions(), seen.saved.push(structuredClone(config.general))) },
    withSettingsTimeout: (promise) => promise,
    userDir: { save: async () => {} },
    libraryDirs: { save: async () => {} },
    userDirList: [],
    libraryDirList: [],
    closeThemeEditor() {},
    flushThemeDraft: async () => (seen.themeDrafts += 1),
    customThemeSnapshot: { bg: { color: '#111111' } },
    applyThemeValue: () => (seen.restored += 1),
    cornerStyle: { apply() {}, isSquare: () => false },
    translationChanged: false,
    previousLanguage: 'english',
    librarySnapshotOnOpen: null,
    libraryRefresh: { signature: () => null, needsRescan: () => rescanNeeded },
    animateSettingsClose: (done) => done(),
    resetUI: () => (seen.rescans += 1),
    closeSettingsPanel: () => (seen.closed += 1),
    remote: { dialog: { showMessageBoxSync: ({ message, detail }) => seen.errors.push(`${message} ${detail}`) } },
    t: (key) => key,
  };
  const reporterSource = source.slice(reporter, source.indexOf('\n    }', reporter) + 6);
  let cancel = null;
  const $ = (target) => (String(target).startsWith('#btn-settings-cancel') ? { click: (handler) => (cancel = handler) } : chain);
  const code = `let settingsSaving = false;\n${source.slice(cancelAt, reporter)}\n${reporterSource}\nreturn () => {\n${source.slice(from, to)}\n};`;
  new Function(...Object.keys(stubs), code)(...Object.values({ ...stubs, $ }))();
  if (cancelMeanwhile) cancel();
  await new Promise((resolve) => setImmediate(resolve));
  return seen;
}

const refused = async () => {
  throw new Error('EROFS: read-only file system');
};

test('a refused startup entry is reported, and the other settings are saved and applied', async () => {
  const seen = await pressOk({ setStartup: refused });
  assert.deepEqual(seen.saved, [{ theme: 'nord', startWithWindows: false }]);
  assert.equal(seen.errors.length, 1);
  assert.match(seen.errors[0], /errorUpdatingStartupSetting.*EROFS/);
  assert.deepEqual([seen.closed, seen.rescans, seen.themes], [1, 0, 1]);
});

test('a folder added while the startup entry is refused is still scanned', async () => {
  const seen = await pressOk({ setStartup: refused, rescanNeeded: true });
  assert.deepEqual([seen.rescans, seen.errors.length], [1, 1]);
});

test('an accepted startup entry is saved with the rest', async () => {
  const seen = await pressOk({ setStartup: async () => true });
  assert.deepEqual(seen.saved, [{ theme: 'nord', startWithWindows: true }]);
  assert.deepEqual([seen.closed, seen.errors.length], [1, 0]);
});

test('settings that could not be written are reported as such', async () => {
  const seen = await pressOk({
    setStartup: async () => true,
    writeOptions: async () => {
      throw new Error('ENOSPC');
    },
  });
  assert.equal(seen.errors.length, 1);
  assert.match(seen.errors[0], /errorSavingSettings.*ENOSPC/);
});

test('Cancel pressed while OK is saving undoes nothing of what is being saved', async () => {
  const seen = await pressOk({ setStartup: async () => true, cancelMeanwhile: true });
  assert.deepEqual([seen.restored, seen.closed, seen.saved.length, seen.themeDrafts], [0, 1, 1, 1]);
});
