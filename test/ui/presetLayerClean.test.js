'use strict';

// The designer runs only inside the app window, so this guards its source: a layer's seeded
// colours must count as the clean state, or the next base picked asks to replace untouched work.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const designerJs = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'ui', 'presetDesigner.js'), 'utf8');

test('a new layer settles its seeded colours as the clean design', () => {
  const begin = /async function beginLayer\(name\) \{[\s\S]*?\n  \}\n/.exec(designerJs);
  assert.ok(begin, 'beginLayer is gone');
  // The asset menus fill in late too, so they are waited for before the state is settled.
  assert.match(begin[0], /const listed = Promise\.all\(\[refreshPresetImages\('', ''\), refreshPresetFonts\(''\)\]\);/);
  assert.match(begin[0], /seedLayerControlsFromBase\(frame\);\s*settleAppliedDesign\(listed\);/);
});

test('settling after a late fill marks the design clean unless the user edited meanwhile', () => {
  const settle = /function settleAppliedDesign\(listed\) \{[\s\S]*?\n  \}\n/.exec(designerJs);
  assert.ok(settle, 'settleAppliedDesign is gone');
  assert.match(settle[0], /if \(edits !== designEdits\) return;/);
  assert.match(settle[0], /markDesignClean\(\);/);
});
