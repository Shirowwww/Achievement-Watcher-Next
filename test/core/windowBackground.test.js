'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const wb = require('../../app/util/windowBackground.js');
const themeLayers = require('../../app/util/themeLayers.js');

test('colours are normalised to opaque #rrggbb, translucent ones are refused', () => {
  assert.equal(wb.normalizeColor('#000'), '#000000');
  assert.equal(wb.normalizeColor('#F3F3F4FF'), '#f3f3f4');
  assert.equal(wb.normalizeColor('rgb(20, 34, 54)'), '#142236');
  assert.equal(wb.normalizeColor('rgb(0 0 0 / 1)'), '#000000');
  assert.equal(wb.normalizeColor('rgba(0, 0, 0, 0)'), null);
  assert.equal(wb.normalizeColor('rgba(0, 0, 0, 0.5)'), null);
  assert.equal(wb.normalizeColor('#11223380'), null);
  assert.equal(wb.normalizeColor('rgb(300, 0, 0)'), null);
  assert.equal(wb.normalizeColor('color-mix(in srgb, red, blue)'), null);
  assert.equal(wb.normalizeColor(undefined), null);
});

test('every built-in theme starts the window on its own background, never the default blue', () => {
  for (const [name, colors] of Object.entries(themeLayers.BUILTIN_COLORS)) {
    const payload = themeLayers.themePayload('', name, null, '');
    assert.equal(wb.fromPayload(payload), colors.bg, name);
  }
  const oled = themeLayers.themePayload('', 'oled', null, '');
  assert.equal(wb.fromPayload(oled), '#000000');
  const light = themeLayers.themePayload('', 'light', null, '');
  assert.equal(wb.fromPayload(light), '#f3f3f4');
});

test('a custom theme starts the window on its own background colour', () => {
  const theme = themeLayers.defaultCustomTheme();
  theme.bg.color = '#102030';
  assert.equal(wb.fromPayload(themeLayers.themePayload('', 'custom', theme, '')), '#102030');
});

test('a missing payload falls back to the default blue', () => {
  assert.equal(wb.fromPayload(null), wb.DEFAULT_BACKGROUND);
});

test('the early style forces both html and body, and refuses a bad colour', () => {
  assert.match(wb.earlyCss('#000000'), /html, body \{ background: #000000 !important; \}/);
  assert.match(wb.earlyCss('url(x)'), /#142236/);
});

test('the measured colour is kept for the next window and read back', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-wb-'));
  try {
    assert.equal(wb.readSaved(dir), null);
    assert.equal(wb.save(dir, 'rgb(0, 0, 0)'), '#000000');
    assert.equal(wb.readSaved(dir), '#000000');
    assert.equal(wb.save(dir, 'transparent'), null);
    assert.equal(wb.readSaved(dir), '#000000');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('measure reads the painted --bg-base through a probe element', () => {
  const removed = [];
  const doc = {
    body: { appendChild() {} },
    defaultView: { getComputedStyle: () => ({ backgroundColor: 'rgb(0, 0, 0)' }) },
    createElement: () => ({ style: {}, remove: () => removed.push(1) }),
  };
  assert.equal(wb.measure(doc), '#000000');
  assert.equal(removed.length, 1);
});

test('the main window is created with the themed colour and follows theme changes', () => {
  const init = fs.readFileSync(path.join(__dirname, '../../app/electron/init.js'), 'utf8');
  assert.match(init, /options\.backgroundColor = windowBackgroundColor/);
  assert.match(init, /ipcMain\.on\('theme-background'/);
  assert.match(init, /MainWin\.setBackgroundColor\(kept\)/);
});
