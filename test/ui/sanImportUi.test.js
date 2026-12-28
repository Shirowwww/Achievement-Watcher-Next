'use strict';

// The parts of the SAN import outside util/sanImport.js: the buttons that start one, the export that
// must carry every sound, and the notification path that plays each state's own sound
// (the import itself is test/core/sanImport.test.js).

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const appRoot = path.join(__dirname, '..', '..', 'app');

const read = (...parts) => fs.readFileSync(path.join(appRoot, ...parts), 'utf8');
const designerJs = read('ui', 'presetDesigner.js');
const { mainProcessSource } = require('../helpers/mainProcessSource.js');
const main = mainProcessSource();

const block = (source, pattern, what) => {
  const match = pattern.exec(source);
  assert.ok(match, `${what} is gone`);
  return match[0];
};

test('the buttons hand the work to the main process and select what it installed', () => {
  assert.match(designerJs, /invoke\('import-san-theme', \{\}\)/);
  assert.match(designerJs, /invoke\('import-san-setup'\)/);
  assert.match(main, /ipcMain\.handle\('import-san-theme'/);
  assert.match(main, /ipcMain\.handle\('import-san-setup'/);

  const select = block(designerJs, /async function showImportedSanPreset\(name\) \{[\s\S]*?\n  \}/, 'the shared selection step');
  assert.match(select, /await refreshOverlayPresetMenu\(name\)/);
  assert.match(select, /await refreshGeneratedPresetList\(name\)/);

  const single = block(designerJs, /\$\('#btn-import-san'\)\.click\([\s\S]*?\n  \}\);/, 'the .san import handler');
  assert.match(single, /await showImportedSanPreset\(res\.name\)/);
  // A name clash asks, exactly as an .awpreset import does, and changes nothing until it is answered.
  assert.match(single, /res\.error === 'duplicate'/);
  assert.match(single, /duplicate: choice === 1 \? 'replace' : 'rename'/);

  const setup = block(designerJs, /\$\('#btn-import-san-setup'\)\.click\([\s\S]*?\n  \}\);/, 'the settings import handler');
  assert.match(setup, /await showImportedSanPreset\(installed\[0\]\.name\)/);
  assert.match(setup, /res\.error === 'san-not-found'/);

  // Nothing outside the importer learns the format.
  for (const relative of ['app.js', path.join('ui', 'settings.js'), path.join('ui', 'presetDesigner.js')]) {
    let source = '';
    try {
      source = fs.readFileSync(path.join(appRoot, relative), 'utf8');
    } catch {
      continue;
    }
    assert.doesNotMatch(source, /usertheme\.json/, `${relative} reads the SAN format directly`);
  }
});

test('an import can only ever write into the user own folders', () => {
  for (const call of [/sanImport\.installSanTheme\(\{[\s\S]*?\}\);/, /sanImport\.installSanSetup\(\{[\s\S]*?\}\);/]) {
    const source = block(main, call, String(call));
    assert.match(source, /presetsDir: usersPresetsDir\(\)/);
    assert.match(source, /soundsDir: userSoundsDir\(\)/);
    assert.match(source, /reservedNames: \[PREVIEW_PRESET_NAME\]/);
    // A bundled preset of the same name is a clash, or the import would quietly hide it.
    assert.match(source, /takenNames: bundledPresetNames\(\)/);
  }
});

test('exporting a SAN preset carries its origin, its cut-offs and every state sound', () => {
  const exporter = block(main, /function presetExportPlan\([\s\S]*?ipcMain\.handle\('export-preset'[\s\S]*?\n\}\);/, 'the export handler');
  for (const field of ['origin: previous.origin', 'sanSounds: previous.sanSounds', 'sanThresholds: previous.sanThresholds']) {
    assert.ok(exporter.includes(field), `the export drops ${field}`);
  }
  assert.match(exporter, /extraSounds,/);
  // A preset with no designer options keeps its own sound rather than taking the global one.
  assert.match(exporter, /options \? options\.sound : previous\.sound/);
});

test('a notification from a SAN preset plays the sound of its own state', () => {
  const init = read('electron', 'init.js');
  assert.match(init, /sanEngine\.presetSound\(presetFolder, \{/);
  // The unlock rate reaches the popup page, which picks the state the same way.
  assert.match(init, /unlockRate: data\.unlockRate != null \? data\.unlockRate : data\.rarityPercent/);
  // Installed SAN presets follow the engine they were built with.
  assert.match(init, /sanEngine\.refreshPreset\(/);
});

test('a preset background picture is copied from a folder the app owns, under an accepted name only', () => {
  assert.match(main, /ipcMain\.handle\('list-preset-images'/);
  assert.match(main, /ipcMain\.handle\('import-preset-image'/);
  // Without the copy, the stylesheet url resolves to nothing on the machine it is shared with.
  assert.match(main, /copyPresetImage\(dir, values\.bgImage\);/);
  assert.match(main, /presetSchema\.ASSET_RE\.test\(base\)/);
});
