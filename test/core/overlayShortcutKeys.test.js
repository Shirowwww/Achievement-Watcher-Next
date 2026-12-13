'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { toAccelerator, acceleratorAliases, recordedKeyName } = require('../../app/util/hotkeyAccelerator.js');
const settings = require('../../app/settings.js');
const ControllerIcons = require('../../app/util/controllerIcons.js');

test('numpad keys become Electron accelerators', () => {
  assert.equal(toAccelerator('Ctrl + Num8'), 'Control+num8');
  assert.equal(toAccelerator('Alt + NumDec'), 'Alt+numdec');
  assert.equal(toAccelerator('Ctrl + NumAdd'), 'Control+numadd');
});

test('a numpad shortcut also listens to its NumLock-off key on Windows, only with a modifier', () => {
  assert.deepEqual(acceleratorAliases('Control+num8', { platform: 'win32' }), ['Control+Up']);
  assert.deepEqual(acceleratorAliases('Alt+numdec', { platform: 'win32' }), ['Alt+Delete']);
  assert.deepEqual(acceleratorAliases('num8', { platform: 'win32' }), []);
  assert.deepEqual(acceleratorAliases('Control+num5', { platform: 'win32' }), []);
  assert.deepEqual(acceleratorAliases('Control+num8', { platform: 'linux' }), []);
});

test('Linux refuses a non-ASCII key instead of letting Electron throw', () => {
  assert.throws(() => toAccelerator('Ctrl + º', { platform: 'linux' }), /Linux cannot register/);
  assert.equal(toAccelerator('Ctrl + Shift + K', { platform: 'linux' }), 'Control+Shift+K');
});

test('a recorded numpad key keeps its numpad name whatever NumLock says', () => {
  assert.equal(recordedKeyName({ key: 'ArrowUp', code: 'Numpad8' }), 'Num8');
  assert.equal(recordedKeyName({ key: '8', code: 'Numpad8' }), 'Num8');
  assert.equal(recordedKeyName({ key: 'Delete', code: 'NumpadDecimal' }), 'NumDec');
  assert.equal(recordedKeyName({ key: 'k', code: 'KeyK' }), 'K');
  assert.equal(recordedKeyName({ key: 'Control', code: 'ControlLeft' }), 'Ctrl');
});

test('on Linux a key another layout prints is recorded by its physical key', () => {
  assert.equal(recordedKeyName({ key: 'é', code: 'Digit2' }, { platform: 'linux' }), '2');
  assert.equal(recordedKeyName({ key: 'ñ', code: 'Semicolon' }, { platform: 'linux' }), ';');
  assert.equal(recordedKeyName({ key: 'ö', code: 'KeyQ' }, { platform: 'linux' }), 'Q');
  assert.equal(recordedKeyName({ key: 'ß', code: 'IntlRo' }, { platform: 'linux' }), null);
  assert.equal(recordedKeyName({ key: 'º', code: 'Backquote' }, { platform: 'win32' }), 'º', 'Windows maps it later by layout');
});

test('the overlay mouse and keyboard shortcuts have their own defaults', () => {
  assert.equal(settings.DEFAULT_INTERACT_HOTKEY, 'Ctrl+Alt+Shift+C');
  assert.equal(settings.DEFAULT_KEYBOARD_HOTKEY, 'Ctrl+Alt+Shift+F');
  assert.notEqual(toAccelerator(settings.DEFAULT_INTERACT_HOTKEY), toAccelerator(settings.DEFAULT_KEYBOARD_HOTKEY));
});

test('the two shortcut rows are appended after the General rows, never between them', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'view', 'app.html'), 'utf8');
  const titles = html.indexOf('option_localizedGameTitles');
  const interact = html.indexOf('id="hotkey-interact"');
  const keyboard = html.indexOf('id="hotkey-keyboard"');
  assert.ok(titles > 0 && interact > titles && keyboard > interact);
});

function fakeDocument() {
  const make = (tag) => ({
    tagName: tag,
    children: [],
    attributes: {},
    className: '',
    textContent: '',
    setAttribute(name, value) {
      this.attributes[name] = String(value);
    },
    appendChild(child) {
      this.children.push(child);
      return child;
    },
    append(...nodes) {
      this.children.push(...nodes);
    },
  });
  return { createElement: make };
}

test('controller buttons show the connected pad picture, with the name kept as the label', () => {
  const doc = fakeDocument();
  const xbox = ControllerIcons.badge(doc, 'A', { layout: 'xbox', label: 'A' });
  assert.equal(xbox.attributes['aria-label'], 'A');
  const img = xbox.children[0];
  assert.match(img.src, /xbox-a\.svg$/);
  const ps = ControllerIcons.badge(doc, 'A', { layout: 'playstation', label: 'Cross' });
  assert.match(ps.children[0].src, /playstation-cross\.svg$/);
  assert.equal(ControllerIcons.iconFile('DPAD', 'switch'), 'dpad.svg');
  const named = ControllerIcons.badge(doc, 'A', { layout: 'switch', label: 'A' });
  assert.equal(named.className, 'gamepad-key');
  assert.equal(named.textContent, 'A');
});

test('every controller picture the code names is shipped', () => {
  const dir = path.join(__dirname, '..', '..', 'app', 'resources', 'img', 'controllers');
  const named = new Set([...Object.values(ControllerIcons.FILES.xbox), ...Object.values(ControllerIcons.FILES.playstation), ...Object.values(ControllerIcons.SHARED)]);
  for (const file of named) assert.ok(fs.existsSync(path.join(dir, file)), `${file} is missing`);
});
