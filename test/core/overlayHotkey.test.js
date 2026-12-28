'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', '..');
const init = fs.readFileSync(path.join(root, 'app', 'electron', 'init.js'), 'utf8');
const watchdog = fs.readFileSync(path.join(root, 'watchdog', 'watchdog.js'), 'utf8');

// The overlay shortcut moved from a PowerShell helper the Watchdog kept alive all session (~92 MB for
// one RegisterHotKey call) to the main process's Electron globalShortcut. These guard the split: a
// shortcut nobody forwards, or a handler nobody triggers, is a hotkey that silently does nothing.

test('the main process owns the shortcut and forwards the press', () => {
  assert.match(init, /globalShortcut\.register\(accelerator,/, 'the shortcut is not registered by the app');
  assert.match(init, /monitorProc\.send\(\{ overlayHotkeyPressed: true \}\)/, 'the press is never forwarded to the Watchdog');
  assert.match(init, /msg\.registerOverlayHotkey\) registerOverlayHotkey\(msg\.registerOverlayHotkey\.hotkey\)/, 'the app never takes the requested hotkey');
  // A shortcut still held after quit is denied to every other application until reboot.
  assert.match(init, /unregisterOverlayHotkey\(\);\s*\n\s*if \(monitorProc\)/, 'the shortcut is not handed back on quit');
});

test('the Watchdog asks for the shortcut and reacts to the press', () => {
  assert.match(watchdog, /process\.send\(\{ registerOverlayHotkey: \{ hotkey \} \}\)/, 'the Watchdog never asks for a hotkey');
  assert.match(
    watchdog,
    /if \(msg\.overlayHotkeyPressed === true\) \{\s*\n\s*toggleOverlayForRunningGame\(\);/,
    'a forwarded press does not toggle the overlay'
  );
});

test('the controller reaches the overlay through the same toggle as the keyboard', () => {
  // Its "open" carries fromController, which gates the send-Escape-to-the-game option.
  assert.match(watchdog, /case 'overlay\.toggle':\s*\n\s*toggleOverlayForRunningGame\(true\);/);
});

test('swapping the overlay and window shortcuts registers both, whichever side hears of it first', () => {
  const between = (from, to) => init.slice(init.indexOf(from), init.indexOf(to, init.indexOf(from)));
  const block =
    between('let overlayHotkeyAliases = [];', '// When the overlay hotkey is pressed with no game') +
    between('function takeOverlayHotkey(', '// Settings asks whether a shortcut can work');
  const swap = (order) => {
    const held = new Map();
    const globalShortcut = {
      isRegistered: (key) => held.has(key),
      unregister: (key) => held.delete(key),
      register: (key, press) => !held.has(key) && Boolean(held.set(key, press)),
    };
    const pressed = [];
    const scope = {
      globalShortcut,
      configJS: { overlay: { hotkey: 'A' }, general: { windowHotkey: 'B' } },
      toAccelerator: (value) => value,
      acceleratorAliases: () => [],
      keyboardVkForChar: () => null,
      debug: { log() {} },
      notifyMonitorOverlayHotkey: () => pressed.push('overlay'),
      mainWindowSurface: { createWindowToggle: () => () => pressed.push('window') },
      OVERLAY_HOTKEY_REPEAT_MS: 0,
    };
    const code = `let overlayHotkeyAccelerator = null, overlayHotkeyPressedAt = 0;\n${block}\nreturn { registerOverlayHotkey, syncWindowHotkey };`;
    const app = new Function(...Object.keys(scope), code)(...Object.values(scope));
    app.registerOverlayHotkey('A');
    app.syncWindowHotkey();
    const steps = {
      app: () => {
        Object.assign(scope.configJS, { overlay: { hotkey: 'B' }, general: { windowHotkey: 'A' } });
        app.syncWindowHotkey();
      },
      watchdog: () => app.registerOverlayHotkey('B'),
    };
    for (const step of order) steps[step]();
    held.get('A')?.();
    held.get('B')?.();
    return pressed;
  };
  assert.deepEqual(swap(['app', 'watchdog']), ['window', 'overlay']);
  assert.deepEqual(swap(['watchdog', 'app']), ['window', 'overlay']);
});
