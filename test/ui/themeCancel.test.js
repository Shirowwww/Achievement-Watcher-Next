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
  const state = { slot: SLOT, css: '', overlay: null, dom: null, slow: null };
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
        // A blur to draw first: the answer comes when the test lets it.
        const wait = state.slow;
        const css = `custom ${(arg.theme || arg).bg.color}`;
        if (wait) await wait;
        return { appCss: css };
      },
      send: (channel, value) => channel === 'theme-changed' && (state.overlay = value),
    },
    animateSettingsClose: (done) => done(),
    closeSettingsPanel: () => {},
    applyThemeValue: (value) => (state.css = cssOf(value)),
    cornerStyle: { apply() {}, isSquare: () => false },
    profileBannerSetting: { cancel() {} },
    app: { config: { general: { theme: savedTheme } }, onStart() {} },
    window: {},
    document: {},
    userThemes: { applyCss: (css) => (state.css = css) },
    reportThemeBackground: () => {},
    debug: { log() {} },
    setThemeSaveStatus: () => {},
    renderCustomThemeLayers: () => {},
    freeThemeName: () => 'Copy',
    builtinThemeLabel: () => 'Steam Blue',
    refreshThemeNameState: () => {},
    CUSTOM_IMAGE_LAYERS: [],
    customThemeFromDom: () => state.dom,
    themeLayers: { BUILTIN_COLORS: {}, defaultCustomTheme: () => ({}) },
  };
  const code = `
    let customThemeSnapshot = null, customThemeSaveTimer = null, themeDraftRun = 0, customThemeDraft = null, editingValue = '', editingBase = '', settingsSaving = false;
    ${between('function scheduleCustomThemeSave(', "$('#theme-customizer-name').on(")}
    ${between('function openThemeEditor(', '// Bound first: the draft')}
    ${between("$('#btn-settings-cancel, #settings .overlay').click(", "$('#btn-settings-save').click(")}
    return { open: openThemeEditor, schedule: scheduleCustomThemeSave, flush: flushThemeDraft };`;
  const { open, schedule, flush } = new Function(...Object.keys(scope), code)(...Object.values(scope));
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  const pick = async (value) => {
    state.css = cssOf(value);
    open(value);
    await settle();
  };
  const edit = (theme) => {
    state.dom = theme;
    schedule();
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

const draftWait = () => new Promise((resolve) => setTimeout(resolve, 300));

test('an edit answered late does not paint over the theme picked since', async () => {
  const { state, pick, edit } = panel('custom');
  await pick('custom');
  let answer = null;
  state.slow = new Promise((resolve) => (answer = resolve));
  edit(EDITED);
  await draftWait();
  await pick('nord');
  answer();
  await draftWait();
  assert.equal(state.css, '');
  assert.deepEqual(state.slot, EDITED);
});

test('an edit of Custom is kept when another theme is picked at once, and only that edit', async () => {
  const { state, pick, edit } = panel('custom');
  await pick('custom');
  edit(EDITED);
  await pick('nord');
  state.dom = { bg: { color: '#222222' } };
  await draftWait();
  assert.deepEqual(state.slot, EDITED);
  assert.equal(state.css, '');
});

test('an edit made just before Cancel does not come back after it', async () => {
  const { state, pick, edit, cancel } = panel('custom');
  await pick('custom');
  edit(EDITED);
  await cancel();
  await draftWait();
  assert.deepEqual(state.slot, SLOT);
  assert.equal(state.css, 'custom #111111');
});

test('an edit made just before OK is written at once', async () => {
  const { state, pick, edit, flush } = panel('custom');
  await pick('custom');
  edit(EDITED);
  await flush();
  assert.deepEqual(state.slot, EDITED);
});

test('a slow save of Custom does not write over the one that came after it', async () => {
  const main = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'electron', 'presetLibrary.js'), 'utf8');
  const start = main.indexOf("ipcMain.handle('save-custom-theme'");
  const lead = main.indexOf('let customThemeSaves');
  let save = null;
  let slot = null;
  let finishBlur = null;
  const blurs = [new Promise((resolve) => (finishBlur = resolve)), null];
  new Function('ipcMain', 'themeLayers', 'prepareThemeBlurImages', 'userData', main.slice(lead === -1 ? start : lead, main.indexOf('\n});', start) + 4))(
    { handle: (channel, run) => (save = run) },
    { saveCustomTheme: (dir, theme) => (slot = { ...theme }), themePayload: () => ({}), loadCustomThemeName: () => '' },
    () => blurs.shift(),
    ''
  );
  const slow = save(null, { theme: EDITED });
  await save(null, { theme: SLOT });
  finishBlur();
  await slow;
  assert.deepEqual(slot, SLOT);
});
