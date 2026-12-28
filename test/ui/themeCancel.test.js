'use strict';

// Cancel in Settings puts back the theme on screen and what the Custom slot held when Settings opened,
// whichever themes were looked at in between.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'ui', 'settings.js'), 'utf8');
const between = (from, to) => {
  const start = source.indexOf(from);
  const end = source.indexOf(to, start);
  assert.ok(start !== -1 && end > start, `${from} was found`);
  return source.slice(start, end);
};

const SLOT = { bg: { color: '#111111' } };
const EDITED = { bg: { color: '#ff0000' } };

function panel(savedTheme) {
  const state = { slot: SLOT, css: '', overlay: null };
  const cssOf = (value) => (value === 'custom' ? `custom ${state.slot.bg.color}` : '');
  let cancel = null;
  const element = new Proxy(function () {}, {
    get: (target, name) => (name === 'click' ? (handler) => ((cancel = handler), element) : () => element),
  });
  const scope = {
    $: () => element,
    ipcRenderer: {
      invoke: async (channel, arg) => {
        if (channel === 'get-theme-model') return { theme: arg === 'custom' ? state.slot : { bg: { color: '#222222' } } };
        if (channel === 'save-custom-theme') state.slot = arg.theme;
        return { appCss: cssOf('custom') };
      },
      send: (channel, value) => channel === 'theme-changed' && (state.overlay = value),
    },
    animateSettingsClose: (done) => done(),
    closeSettingsPanel: () => {},
    applyThemeValue: (value) => (state.css = cssOf(value)),
    cornerStyle: { apply() {}, isSquare: () => false },
    app: { config: { general: { theme: savedTheme } }, onStart() {} },
    window: {},
    document: {},
    userThemes: { applyCss: (css) => (state.css = css) },
    reportThemeBackground: () => {},
    debug: { log() {} },
    setThemeSaveStatus: () => {},
    renderCustomThemeLayers: () => {},
    customThemeFromDom: () => EDITED,
    CUSTOM_IMAGE_LAYERS: [],
    customThemeDraft: null,
    freeThemeName: () => 'Copy',
    builtinThemeLabel: () => 'Steam Blue',
    refreshThemeNameState: () => {},
    themeLayers: { BUILTIN_COLORS: {}, defaultCustomTheme: () => ({}) },
  };
  const code = `
    let customThemeSnapshot = null, customThemeSaveTimer = null, editingValue = '', editingBase = '', settingsSaving = false;
    ${between('async function writeThemeDraft(', "$('#theme-customizer-name').on('input'")}
    ${between('function openThemeEditor(', '// Bound first: the draft')}
    ${between("$('#btn-settings-cancel, #settings .overlay').click(", "$('#btn-settings-save').click(")}
    return { open: openThemeEditor, edit: scheduleCustomThemeSave, flush: flushThemeDraft };`;
  const { open, edit, flush } = new Function(...Object.keys(scope), code)(...Object.values(scope));
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  const pick = async (value) => {
    state.css = cssOf(value);
    open(value);
    await settle();
  };
  return { state, pick, edit, flush, cancel: async () => (cancel.call(null), settle()) };
}

test('looking at Custom then cancelling leaves the saved theme on screen', async () => {
  const { state, pick, cancel } = panel('nord');
  await pick('nord');
  await pick('custom');
  await cancel();
  assert.equal(state.css, '');
  assert.equal(state.overlay, 'nord');
});

test('Cancel gives Custom its colours back after another theme was looked at', async () => {
  const { state, pick, cancel } = panel('custom');
  await pick('custom');
  state.slot = EDITED; // an edit in the Custom slot is saved as it is made
  await pick('nord');
  await cancel();
  assert.deepEqual(state.slot, SLOT);
  assert.equal(state.css, 'custom #111111');
  assert.equal(state.overlay, 'custom');
});

test('Cancel gives Custom its colours back when nothing else was looked at', async () => {
  const { state, pick, cancel } = panel('custom');
  await pick('custom');
  state.slot = EDITED;
  await cancel();
  assert.deepEqual(state.slot, SLOT);
  assert.equal(state.css, 'custom #111111');
});

test('an edit made just before Cancel is not written after it', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { state, pick, edit, cancel } = panel('custom');
  await pick('custom');
  edit();
  await cancel();
  t.mock.timers.tick(1000);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(state.slot, SLOT);
  assert.equal(state.css, 'custom #111111');
});

test('an edit made just before OK is written at once', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { state, pick, edit, flush } = panel('custom');
  await pick('custom');
  edit();
  await flush();
  assert.deepEqual(state.slot, EDITED);
});
