'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const init = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'electron', 'init.js'), 'utf8');

test('on Linux the overlay window is placed back after KWin moves it, and watched', () => {
  assert.match(init, /const linuxOverlay = require\('\.\.\/util\/linuxOverlayWindow\.js'\);/);
  assert.match(
    init,
    /if \(process\.platform === 'linux'\) \{\s*const requested = overlayWindow\.getBounds\(\);\s*overlayPlacementKeeper\(\)\.attach\(overlayWindow, requested\);\s*linuxWindowDiagnostics\(\)\.track\(overlayWindow, \{ kind: 'overlay'/
  );
  assert.equal((init.match(/reconcileOverlayPlacement\(savedInGame, 'saved bounds'\)/g) || []).length, 2, 'both saved-bounds paths reconcile');
  assert.match(init, /reconcileOverlayPlacement\(overlayWindow\.getBounds\(\), 'resize'\)/);
  assert.match(init, /function reconcileOverlayPlacement\(bounds, reason\) \{\s*if \(process\.platform === 'linux'/, 'Windows never reconciles');
});

test('a click-through overlay on Linux gives up focus, and takes it back when interactive', () => {
  assert.match(
    init,
    /if \(process\.platform === 'linux'\) \{\s*if \(overlayClickThrough\) linuxOverlay\.keepFromFocus\(overlayWindow\);\s*else overlayWindow\.setFocusable\(true\);\s*\}/
  );
});
