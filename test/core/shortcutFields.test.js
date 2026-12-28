'use strict';

/*
  Settings accepted "Ctrl" alone, then "Alt" alone, as the Pause and enlarge key, and never said
  that Shift+Tab was held by another application.
*/

const test = require('node:test');
const assert = require('node:assert/strict');
const { createShortcutFields } = require('../../app/ui/settingsShortcuts.js');
const { probeShortcut } = require('../../app/electron/shortcutProbe.js');
const { toAccelerator, recordedKeyName, canBeShortcut } = require('../../app/util/hotkeyAccelerator.js');
const settings = require('../../app/settings.js');

const FIELD = '#hotkey-expand';
const CTRL = { key: 'Control', code: 'ControlLeft' };
const ALT = { key: 'Alt', code: 'AltLeft' };
const SHIFT = { key: 'Shift', code: 'ShiftLeft' };
const K = { key: 'k', code: 'KeyK' };

function fakeShortcuts({ own = [], others = [] } = {}) {
  const held = new Set(own);
  const calls = [];
  return {
    held,
    calls,
    isRegistered: (accelerator) => held.has(accelerator),
    register: (accelerator) => {
      calls.push(`+${accelerator}`);
      if (others.includes(accelerator)) return false;
      held.add(accelerator);
      return true;
    },
    unregister: (accelerator) => {
      calls.push(`-${accelerator}`);
      held.delete(accelerator);
    },
  };
}

function harness({ shown = 'Shift+Tab', others, probe } = {}) {
  const globalShortcut = fakeShortcuts({ others });
  const page = { text: shown, message: '', settled: [] };
  const fields = createShortcutFields({
    nameOf: (event) => recordedKeyName(event, { platform: 'win32' }),
    show: (field, text) => (page.text = text),
    say: (field, state) => (page.message = state),
    probe: probe || (async (value) => probeShortcut(value, { globalShortcut, toAccelerator })),
    settled: (field, kept) => page.settled.push(kept),
    log: () => {},
  });
  const record = async (...events) => {
    fields.begin(FIELD, page.text);
    for (const event of events) fields.press(event);
    for (const event of [...events].reverse()) await fields.release(event);
  };
  return { fields, page, record, saved: () => fields.value(FIELD, page.text) };
}

test('a shortcut another field holds is refused, and the previous one stays', async () => {
  const asked = [];
  const { page, record, saved } = harness({
    shown: 'Alt+P',
    probe: async (value, field) => {
      asked.push(field);
      return 'own';
    },
  });
  await record(CTRL, SHIFT, K);
  assert.deepEqual([saved(), page.message, asked], ['Alt+P', 'own', [FIELD]]);
});

test('Ctrl alone, then Alt alone, are refused and the previous shortcut stays', async () => {
  const { page, record, saved } = harness();
  for (const modifier of [CTRL, ALT]) {
    await record(modifier);
    assert.deepEqual([page.text, page.message, saved()], ['Shift+Tab', 'needsKey', 'Shift+Tab']);
  }
  assert.deepEqual(page.settled, [false, false], 'nothing to save');
});

test('a key no shortcut can use is refused too', async () => {
  const { page, record } = harness();
  await record(CTRL, { key: 'CapsLock', code: 'CapsLock' });
  assert.deepEqual([page.text, page.message], ['Shift+Tab', 'needsKey']);
});

test('a usable shortcut is kept, and the message goes away', async () => {
  const { page, record } = harness();
  await record(CTRL);
  await record(CTRL, K);
  assert.deepEqual([page.text, page.message, page.settled], ['Ctrl + K', '', [false, true]]);
});

test('letting go of the letter first, or of the modifier first, records the same shortcut', async () => {
  const { fields, page } = harness();
  for (const order of [[K, CTRL], [CTRL, K]]) {
    fields.begin(FIELD, 'Shift+Tab');
    fields.press(CTRL);
    fields.press(K);
    for (const event of order) await fields.release(event);
    assert.equal(page.text, 'Ctrl + K');
  }
});

test('a key whose name changes once Shift is released still ends the recording', async () => {
  const { fields, page } = harness();
  fields.begin(FIELD, 'Shift+Tab');
  fields.press(SHIFT);
  fields.press({ key: '?', code: 'Slash' });
  await fields.release(SHIFT);
  await fields.release({ key: '/', code: 'Slash' });
  assert.equal(fields.isRecording(), false);
  assert.equal(page.text, 'Shift+Tab');
});

test('a shortcut another application holds is kept and reported, when recorded and when Settings opens', async () => {
  const { fields, page, record } = harness({ others: ['Shift+Tab', 'Control+K'] });
  await fields.check(FIELD, 'Shift+Tab');
  assert.deepEqual([page.text, page.message], ['Shift+Tab', 'taken']);
  await record(CTRL, K);
  assert.deepEqual([page.text, page.message, page.settled], ['Ctrl + K', 'taken', [true]]);
});

test('a shortcut still being typed or judged is never what gets saved', async () => {
  let answer;
  const { fields, page, saved } = harness({ probe: () => new Promise((resolve) => (answer = resolve)) });
  fields.begin(FIELD, page.text);
  assert.deepEqual([page.text, saved()], ['...', 'Shift+Tab']);
  fields.press(CTRL);
  assert.equal(saved(), 'Shift+Tab');
  const judged = fields.release(CTRL);
  assert.equal(saved(), 'Shift+Tab');
  answer('unusable');
  await judged;
  assert.equal(page.text, 'Shift+Tab');
});

test('a cancelled recording restores the value, and the Enter that opened it is not recorded', async () => {
  const { fields, page } = harness();
  fields.begin(FIELD, page.text);
  await fields.release({ key: 'Enter', code: 'Enter' });
  assert.equal(fields.isRecording(), true);
  fields.press(CTRL);
  fields.cancel();
  assert.deepEqual([page.text, fields.isRecording()], ['Shift+Tab', false]);
});

test('a failed check keeps the previous shortcut', async () => {
  const { page, record } = harness({ probe: async () => { throw new Error('gone'); } });
  await record(CTRL, K);
  assert.equal(page.text, 'Shift+Tab');
});

test('the probe hands a free shortcut back at once and leaves the ones AW Next holds alone', () => {
  const globalShortcut = fakeShortcuts({ own: ['Control+Shift+K'], others: ['Shift+Tab'] });
  const ask = (value, extra) => probeShortcut(value, { globalShortcut, toAccelerator, ...extra });
  assert.equal(ask('Ctrl+Shift+K'), 'free');
  assert.deepEqual(globalShortcut.calls, [], 'its own registration is not touched');
  assert.equal(ask('Ctrl + J'), 'free');
  assert.deepEqual(globalShortcut.calls, ['+Control+J', '-Control+J']);
  assert.equal(ask('Shift+Tab'), 'taken');
  assert.deepEqual([...globalShortcut.held], ['Control+Shift+K']);
  assert.equal(ask('Alt'), 'unusable');
  assert.equal(ask('Shift+Tab', { canProbe: false }), 'unknown', 'native Wayland is not guessed');
});

test('a saved shortcut that cannot work goes back to the default of its field, valid ones stay', () => {
  const healed = settings.normalize({ overlay: { hotkey: 'Ctrl', interactHotkey: 'Ctrl + Shift', keyboardHotkey: '...', notificationExpandHotkey: 'Alt' } }).overlay;
  assert.deepEqual(
    [healed.hotkey, healed.interactHotkey, healed.keyboardHotkey, healed.notificationExpandHotkey],
    [settings.DEFAULT_HOTKEY, settings.DEFAULT_INTERACT_HOTKEY, settings.DEFAULT_KEYBOARD_HOTKEY, settings.DEFAULT_EXPAND_HOTKEY]
  );
  for (const valid of ['Ctrl + Shift + K', 'F9', 'Alt + Num8', 'Ctrl + º', 'Shift + Tab']) {
    assert.equal(settings.normalize({ overlay: { notificationExpandHotkey: valid } }).overlay.notificationExpandHotkey, valid);
    assert.equal(canBeShortcut(valid), true);
  }
});

test('the old enlarge default moves to Alt+P, a recorded Shift + Tab stays', () => {
  const saved = (value) => settings.normalize({ overlay: { notificationExpandHotkey: value } }).overlay.notificationExpandHotkey;
  assert.equal(saved(undefined), 'Alt+P');
  assert.equal(saved('Shift+Tab'), 'Alt+P');
  assert.equal(saved('Shift + Tab'), 'Shift + Tab');
});
