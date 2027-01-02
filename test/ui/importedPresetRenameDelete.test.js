'use strict';

// The designer steps aside for an imported preset (no Create, no starting points) and saves its edits
// under its name. Deleting or renaming that preset from the designer has to carry both along.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'ui', 'presetDesigner.js'), 'utf8');
const between = (from, to) => {
  const start = source.indexOf(from);
  const end = source.indexOf(to, start);
  assert.ok(start !== -1 && end > start, `${from} was found`);
  return source.slice(start, end);
};

function fakeJquery() {
  const elements = new Map();
  const element = (selector) => {
    if (!elements.has(selector)) {
      const state = { value: '', classes: new Set(), data: {}, handlers: {} };
      const api = {
        state,
        val: (value) => (value === undefined ? state.value : ((state.value = value), api)),
        data: (key, value) => (value === undefined ? state.data[key] : ((state.data[key] = value), api)),
        hasClass: (name) => state.classes.has(name),
        toggleClass: (name, on) => (state.classes[on ? 'add' : 'delete'](name), api),
        on: (type, handler) => ((state.handlers[type] = handler), api),
        click: (handler) => api.on('click', handler),
        attr: () => '',
        text: () => '',
      };
      for (const name of ['removeClass', 'prop', 'css', 'trigger', 'change', 'toggle']) api[name] = () => api;
      elements.set(selector, api);
    }
    return elements.get(selector);
  };
  return element;
}

// The designer with one imported SAN theme, "Neon", open in it.
async function designerWithNeon() {
  const $ = fakeJquery();
  const presets = new Set(['Neon']);
  const saves = [];
  const status = [];
  const ipc = {
    'read-custom-preset': (name) => (presets.has(name) ? { editable: false } : null),
    'san-preset-settings': () => ({ tierPictures: 'auto' }),
    'san-preset-look': () => ({ canvas: { boxes: ['neon'] } }),
    'san-preset-look-save': ({ name }) => (saves.push(name), { ok: presets.has(name) }),
    'san-preset-canvas-save': ({ name }) => (saves.push(name), { ok: presets.has(name) }),
    'delete-custom-preset': (name) => ({ ok: presets.delete(name) }),
    'rename-custom-preset': ({ from, to }) => (presets.delete(from), presets.add(to), { ok: true, name: to, from }),
  };
  const pick = (name) => $('#pd-load').val(presets.has(name) ? name : '').data('shown', presets.has(name) ? name : '');
  const none = () => {};
  const scope = {
    $: (target) => (typeof target === 'string' ? $(target) : target),
    ipcRenderer: { invoke: async (channel, arg) => ipc[channel](arg) },
    remote: { dialog: { showMessageBoxSync: () => 0 }, getCurrentWindow: none },
    t: (key) => key,
    wording: (key) => key,
    debug: { log: none },
    presetGallery: { forget: none },
    presetPlacement: { refresh: async () => {}, renamed: async () => {}, removed: async () => {} },
    OVERLAY_PRESET_TYPE_IDS: [],
    refreshOverlayPresetMenu: async () => {},
    refreshGeneratedPresetList: async (name) => void pick(name),
    updateCreateButtonMode: none,
    updateDeleteButtonVisibility: none,
    setPresetStatus: (text, kind) => status.push(kind),
    confirmReplaceDesign: () => true,
    readPresetOptions: () => ({ canvas: $('#pd-canvas').val() }),
    renderPreviewDocument: none,
    resetPresetHistory: none,
    canvasEditor: null,
    renderSanLook: none,
    markDesignClean: none,
    showPresetSnapshot: async () => {},
    sanLook: { flush: none, render: none },
    sanEngineFiles: { REBUILT_KEYS: [] },
    exitLayerMode: none,
    beginLayer: async () => true,
    openLayerBase: async () => true,
    applyDesignToControls: none,
    refreshLayerToggles: none,
  };
  const code = `
    let layerMode = null, duplicatedFrom = '', previewView = 'card', presetSnapshot = null, sanLive = null, sanLookData = null;
    async function showSanLive(name) { sanLive = { name }; return true; }
    ${between("$('#btn-rename-preset').click(", "$('#pd-name').on('input'")}
    ${between('async function loadPresetIntoBuilder(', '// Renders the design as a real overlay popup')}
    ${between('let sanSettings = null;', '// `reload` rebuilds the live page')}
    ${between('async function refreshSanLook(', '// A SAN preset has no designer')}
    return { loadPresetIntoBuilder, saveSanLook, saveSanCanvasSoon, preview: () => sanLive };`;
  const designer = new Function(...Object.keys(scope), code)(...Object.values(scope));
  $('#pd-canvas').val('draft');
  pick('Neon');
  await designer.loadPresetIntoBuilder('Neon');
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal($('#options-notify-designer').hasClass('is-imported'), true);
  const click = async (selector) => {
    await $(selector).state.handlers.click.call($(selector));
    await new Promise((resolve) => setImmediate(resolve));
  };
  return { $, designer, saves, status, click };
}

test('deleting the imported preset on show gives the designer back', async () => {
  const { $, designer, click } = await designerWithNeon();
  await click('#btn-delete-preset');
  assert.equal($('#options-notify-designer').hasClass('is-imported'), false);
  assert.equal($('#pd-canvas').val(), 'draft');
  assert.equal(designer.preview(), null);
});

test('an imported preset renamed in the designer is still edited under its new name', async () => {
  const { $, designer, saves, status, click } = await designerWithNeon();
  $('#pd-name').val('Neon 2');
  await click('#btn-rename-preset');
  await designer.saveSanLook({ type: 'main', changes: { color: '#ff0000' } });
  assert.deepEqual(saves, ['Neon 2']);
  assert.ok(!status.includes('error'));
  assert.equal($('#options-notify-designer').hasClass('is-imported'), true);
});

test('an item moved just before the rename is saved, not lost with the old name', async () => {
  const { $, designer, saves, status, click } = await designerWithNeon();
  designer.saveSanCanvasSoon();
  $('#pd-name').val('Neon 2');
  await click('#btn-rename-preset');
  await new Promise((resolve) => setTimeout(resolve, 450));
  assert.deepEqual(saves, ['Neon']);
  assert.ok(!status.includes('error'));
});
