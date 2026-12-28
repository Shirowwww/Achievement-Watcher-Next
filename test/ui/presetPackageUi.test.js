'use strict';

// Import/Export are two buttons in the preset designer; nothing here renders, so these guard the
// markup, the locale bindings and what the main process does with the request.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
// The main process is init.js plus the other electron/*.js files that register handlers.
const { mainProcessSource } = require('../helpers/mainProcessSource.js');

const appRoot = path.join(__dirname, '..', '..', 'app');
const htmlParser = require(path.join(appRoot, 'node_modules', 'node-html-parser'));

const read = (...parts) => fs.readFileSync(path.join(appRoot, ...parts), 'utf8');

test('the Import and Export buttons sit in the preset designer actions', () => {
  const document = htmlParser.parse(read('view', 'app.html'));
  // The card also holds the starting points and their own actions, so target the designer's row.
  const actions = document.querySelector('#options-notify-designer #pd-actions');
  assert.ok(actions, 'the preset designer action row is gone');

  for (const id of ['btn-import-preset', 'btn-export-preset']) {
    const button = actions.querySelector(`#${id}`);
    assert.ok(button, `${id} is not in the preset designer actions`);
    assert.equal(button.tagName, 'BUTTON');
  }
  // Both labels are localized through their own span, like every other button in this card.
  const labels = new Set(actions.querySelectorAll('[data-lang]').map((node) => node.getAttribute('data-lang').replace('settings.notification.option.designer.', '')));
  assert.ok(labels.has('importLabel'));
  assert.ok(labels.has('exportLabel'));
});

test('Export writes the design on screen, never some other preset', () => {
  const designerJs = read('ui', 'presetDesigner.js');
  // The request is built once for Export and Publish, then the Export click sends it.
  const handler = /function presetExportRequest\(\)[\s\S]*?\$\('#btn-export-preset'\)\.click\([\s\S]*?\n  \}\);/.exec(designerJs);
  assert.ok(handler, 'the export handler is gone');

  // Export must use the builder's current design, not the active notification preset, or the
  // exported package's name and manifest contents can mismatch and clash with a bundled preset.
  assert.doesNotMatch(handler[0], /#option_overlayPreset/, 'Export can still reach for the active preset');
  assert.match(handler[0], /loaded && !isEditablePreset\(loaded\)\s*\?\s*\{ name: loaded \}/, 'an imported preset is not exported from disk');
  assert.match(handler[0], /options: readPresetOptions\(\)/, 'a builder design is not exported from the controls');
  // An unnamed design is refused rather than exported under a borrowed name.
  assert.match(handler[0], /if \(!request\.name\) \{/);
});

test('the main process can export an unsaved builder design', () => {
  const init = mainProcessSource();
  // The plan (what Export and Publish both write) and the handler around it.
  const handler = /function presetExportPlan\([\s\S]*?ipcMain\.handle\('export-preset'[\s\S]*?\n\}\);/.exec(init);
  assert.ok(handler, 'the export handler is gone');
  // A draft is generated into the scratch folder and exported through the same path as a saved one.
  assert.match(handler[0], /const draft = asked\.options && typeof asked\.options === 'object' \? customPresetNumbers\(asked\.options\) : null;/);
  assert.match(handler[0], /draft \? writeCustomPreset\(PREVIEW_PRESET_NAME, draft\) : findPresetFolder\(safe\)/);
  // The package is named by the request, never by the reserved scratch preset.
  assert.match(handler[0], /if \(!safe \|\| safe === PREVIEW_PRESET_NAME\) return \{ ok: false, error: 'invalid-name' \};/);
  assert.match(handler[0], /let options = draft;/, 'a draft export must carry the drafted options');
});

test('importing loads the preset into the builder controls', () => {
  const designerJs = read('ui', 'presetDesigner.js');
  // Selecting the preset in code fires no change event, so the controls kept the previous draft and
  // the builder looked like the import had not happened.
  assert.match(designerJs, /async function loadPresetIntoBuilder\(name\)/, 'the shared loader is gone');
  const handler = /\$\('#btn-import-preset'\)\.click\([\s\S]*?\n  \}\);/.exec(designerJs);
  assert.ok(handler, 'the import handler is gone');
  assert.match(handler[0], /await loadPresetIntoBuilder\(res\.name\);/, 'an import does not load the preset into the controls');
  // The picker keeps using the same loader, so the two paths cannot drift apart.
  const picker = /\$\('#pd-load'\)\.on\('change'[\s\S]*?\n  \}\);/.exec(designerJs);
  assert.ok(picker && /await loadPresetIntoBuilder\(name\)/.test(picker[0]), 'the picker no longer shares the loader');
});

test('a name clash asks the user instead of overwriting or failing silently', () => {
  const designerJs = read('ui', 'presetDesigner.js');
  const source = /  function askDuplicatePreset\(name\) \{[\s\S]*?\n  \}\n/.exec(designerJs)[0];
  const asked = [];
  let answer = 0;
  const remote = { getCurrentWindow() {}, dialog: { showMessageBoxSync: (window, options) => (asked.push(options), answer) } };
  const t = (key, english, french, values = {}) => english.replace(/{(\w+)}/g, (all, name) => values[name] ?? all);
  const ask = new Function('remote', 't', `${source}\nreturn askDuplicatePreset;`)(remote, t);
  const choices = {};
  for (answer of [0, 1, 2]) choices[asked[0]?.buttons[answer] || 'Keep both'] = ask('Neon');
  assert.deepEqual(choices, { 'Keep both': 'rename', Replace: 'replace', Cancel: null });
  assert.equal(asked[0].message, 'A preset named "Neon" is already installed.');
  assert.equal(asked[0].cancelId, 2, 'closing the question changes nothing');
  // The second call reuses the file the user already picked rather than reopening the dialog.
  for (const channel of ['import-preset', 'import-san-theme']) assert.ok(designerJs.includes(`invoke('${channel}', { file: res.file, duplicate })`), channel);
});

test('the main process installs only into the userData preset storage', () => {
  const init = mainProcessSource();
  const handler = /ipcMain\.handle\('import-preset'[\s\S]*?\n\}\);/.exec(init);
  assert.ok(handler, 'the import handler is gone');

  assert.match(handler[0], /presetsDir: usersPresetsDir\(\)/, 'imports must land in the generated-preset folder');
  assert.match(handler[0], /soundsDir: userSoundsDir\(\)/);
  assert.doesNotMatch(handler[0], /__dirname/, 'the import handler must never target the packaged app folder');
  // The scratch preview preset keeps its reserved name against an imported package too.
  assert.match(handler[0], /reservedNames: \[PREVIEW_PRESET_NAME\]/);
  // Anything but an explicit choice reports the clash rather than replacing a preset.
  assert.match(handler[0], /\['rename', 'replace'\]\.includes\(opts\.duplicate\) \? opts\.duplicate : 'fail'/);
});

test('an imported preset is listed and deletable, not an orphan in the preset folder', () => {
  const init = mainProcessSource();
  // A hand-authored preset installed from a package (no builder options file) must still be
  // visible in the picker and deletable, not just presets carrying builder options.
  assert.match(init, /const PRESET_MARKERS = \[PRESET_OPTIONS_FILE, customPreset\.PRESET_PACKAGE_FILE, presetLayer\.LAYER_FILE\];/);

  const list = /ipcMain\.handle\('list-custom-presets'[\s\S]*?\n\}\);/.exec(init);
  assert.ok(list && /managedPresetMarker\(name\)/.test(list[0]), 'the picker does not list imported presets');

  const remove = /ipcMain\.handle\('delete-custom-preset'[\s\S]*?\n\}\);/.exec(init);
  assert.ok(remove, 'the delete handler is gone');
  assert.match(remove[0], /if \(!managedPresetMarker\(safe\)\) return \{ ok: false, error: 'not-generated-here' \};/);
  // A preset a user dropped in the folder by hand carries no marker and stays untouchable.
  assert.match(remove[0], /path\.dirname\(path\.resolve\(dir\)\) !== path\.resolve\(usersPresetsDir\(\)\)/);
});

test('a preset whose picture is read-only is deleted whole', async (t) => {
  const os = require('node:os');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-preset-delete-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const folder = path.join(root, 'Mine');
  fs.mkdirSync(folder);
  for (const name of ['aw-preset.json', 'forest.png', 'index.html']) fs.writeFileSync(path.join(folder, name), 'x');
  fs.chmodSync(path.join(folder, 'forest.png'), 0o444);
  // Electron's Node stops on a read-only file, after the ones before it; the Node of the tests may not.
  const realRemove = fs.rmSync;
  t.mock.method(fs, 'rmSync', (target, options) => {
    for (const name of fs.readdirSync(target)) {
      if (!(fs.statSync(path.join(target, name)).mode & 0o200)) throw Object.assign(new Error('EPERM: operation not permitted'), { code: 'EPERM' });
      realRemove(path.join(target, name));
    }
    realRemove(target, options);
  });
  const { removeTreeForce } = require(path.join(appRoot, 'util', 'replaceFile.js'));
  const handler = /ipcMain\.handle\('delete-custom-preset'[\s\S]*?\n\}\);/.exec(mainProcessSource())[0];
  const scope = {
    fs,
    path,
    removeTreeForce,
    sanitizePresetName: (name) => name,
    PREVIEW_PRESET_NAME: '__aw-preview__',
    usersPresetsDir: () => root,
    managedPresetMarker: (name) => fs.existsSync(path.join(root, name, 'aw-preset.json')),
    gamePreset: { removePreset() {} },
    movePresetAnchor() {},
    invalidateNotificationPresetFolders() {},
    debug: { log() {} },
  };
  let remove = null;
  new Function('ipcMain', ...Object.keys(scope), handler)({ handle: (channel, fn) => (remove = fn) }, ...Object.values(scope));

  const res = await remove({}, 'Mine');
  t.mock.restoreAll();

  assert.deepEqual(res, { ok: true, name: 'Mine' });
  assert.equal(fs.existsSync(folder), false);
});

test('an imported preset does not load meaningless slider values or arm an overwrite', () => {
  const init = mainProcessSource();
  const reader = /ipcMain\.handle\('read-custom-preset'[\s\S]*?\n\}\);/.exec(init);
  assert.ok(reader, 'the read handler is gone');
  assert.match(reader[0], /return \{ name: safe, editable: true, \.\.\.customPresetNumbers\(parsed\) \};/);
  // One installed on the shared card says so: the builder opens it as the base of a new layer.
  assert.match(reader[0], /return \{ name: safe, editable: false, base: layerBaseFolder\(safe\) === path\.join\(usersPresetsDir\(\), safe\) \};/);
  assert.match(reader[0], /if \(!safe \|\| !managedPresetMarker\(safe\)\) return null;/);

  const designerJs = read('ui', 'presetDesigner.js');
  assert.match(designerJs, /if \(opts\.editable === false && opts\.base\) \{[\s\S]*?return \(await beginLayer\(name\)\) \? 'layer' : 'failed';/);
  // The Name field then names the new layer: Rename would give its name to the gallery preset.
  assert.match(designerJs, /\$\('#btn-rename-preset'\)\.toggle\(managed && !\(layerMode && layerMode\.base === loaded\)\);/);
  assert.match(designerJs, /if \(opts\.editable === false\) \{/, 'the builder still loads defaults over an imported preset');
  // The name field is cleared, so Create makes a new preset instead of replacing the artwork.
  assert.match(designerJs, /if \(opts\.editable === false\) \{\s*exitLayerMode\(\);\s*\$\('#pd-name'\)\.val\(''\);/);
  assert.match(designerJs, /wording\('importedOnly'\)/, 'nothing explains why the controls did not move');

  const english = JSON.parse(read('locale', 'lang', 'english.json'));
  assert.ok(String(english.settings.notification.option.designer.importedOnly || '').trim());
});

test('deleting a preset never moves the user onto an unrelated one', () => {
  const designerJs = read('ui', 'presetDesigner.js');
  const helper = /async function refreshOverlayPresetMenu[\s\S]*?\n  \}/.exec(designerJs);
  assert.ok(helper, 'the preset menu helper is gone');

  // Deleting the active preset must not silently fall through to whatever preset sorts first
  // ("ArmsofGod"), which would look like the setting failed to save.
  assert.match(helper[0], /\[preferred, previous, DEFAULT_PRESET_NAME\]\.find\(\(n\) => n && names\.includes\(n\)\)/);
  assert.match(designerJs, /const DEFAULT_PRESET_NAME = 'AW Next';/);

  // Every rebuild of the menu goes through the helper, so the fallback cannot differ between them.
  for (const handler of ['btn-delete-preset', 'btn-rename-preset', 'btn-create-preset', 'btn-import-preset', 'btn-import-san']) {
    const block = new RegExp(`\\$\\('#${handler}'\\)\\.click\\([\\s\\S]*?\\n  \\}\\);`).exec(designerJs);
    assert.ok(block, `${handler} handler not found`);
    assert.doesNotMatch(block[0], /\$\('#option_overlayPreset'\)\.empty\(\)|sel\.empty\(\)/, `${handler} still rebuilds the menu by hand`);
  }
  assert.equal((designerJs.match(/refreshOverlayPresetMenu\(/g) || []).length, 6, 'expected the definition plus five call sites');
});

test('a refresh rebuilds the per-type preset menus, not just the main one', () => {
  const designerJs = read('ui', 'presetDesigner.js');
  const helper = /async function refreshOverlayPresetMenu[\s\S]*?\n  \}/.exec(designerJs);
  assert.ok(helper, 'the preset menu helper is gone');

  /*
    Rebuilding only the main menu left an imported preset unpickable for rare/platinum/emulator
    notifications, so those kept rendering whatever they already pointed at - which is what "the
    tests still show Shirow" looked like from the outside.
  */
  assert.match(helper[0], /for \(const id of OVERLAY_PRESET_TYPE_IDS\)/, 'the per-type menus are not rebuilt');
  assert.match(helper[0], /typeSel\.append\(emptyOption\(typeSel\[0\]\)\)/, 'the "same as main" entry is lost on refresh');
  assert.match(helper[0], /if \(next !== kept\) typeSel\.change\(\);/, 'a stale override is not persisted after a reset');

  // The list must cover exactly the overrides the settings form and options.ini carry.
  const ids = /const OVERLAY_PRESET_TYPE_IDS = \[([\s\S]*?)\];/.exec(designerJs);
  assert.ok(ids, 'the per-type id list is gone');
  const document = htmlParser.parse(read('view', 'app.html'));
  const inForm = document
    .querySelectorAll('select[id^="option_overlayPreset"]')
    .map((node) => node.getAttribute('id'))
    .filter((id) => id !== 'option_overlayPreset');
  for (const id of inForm) {
    assert.match(ids[1], new RegExp(`'#${id}'`), `${id} is missing from the refresh`);
  }
  assert.equal(ids[1].match(/'#option_/g).length, inForm.length, 'the refresh covers a different set than the form');
});

test('Preview shows the imported preset, not the unrelated slider draft', () => {
  const designerJs = read('ui', 'presetDesigner.js');
  const handler = /\$\('#btn-preview-preset'\)\.click\([\s\S]*?\n  \}\);/.exec(designerJs);
  assert.ok(handler, 'the preview handler is gone');

  // An imported preset has no builder options, so the scratch preset built from the controls
  // previewed a default dark card instead of the preset the user had just picked.
  assert.match(handler[0], /const loaded = String\(\$\('#pd-load'\)\.val\(\) \|\| ''\);/);
  // Opened as the base of a layer, the picker still names the base, and the layer is what is previewed.
  // A bundled preset shown as a picture only is previewed as it is too.
  assert.match(handler[0], /const asIs = loaded && !isEditablePreset\(loaded\) && !layerMode \? loaded : fixedPreset;/);
  assert.match(handler[0], /overlayTestData\(kind, asIs, asIs[,)]/, 'the preview does not render the selected preset');
  // The popup on screen shows the state the designer is previewing, so a rare or completion design
  // can be judged at full size and not only as a normal unlock.
  assert.match(handler[0], /const kind = previewState === 'completion' \? 'platinum' :/);
  // The designer's own drafts still go through the scratch preset, so an unsaved one stays previewable.
  assert.match(handler[0], /const options = readPresetOptions\(\);/);
  assert.match(handler[0], /invoke\('preview-custom-preset', options\)/);
  // A preset that carries its own sound previews with it - the one thing the inline preview cannot show.
  assert.match(handler[0], /if \(options\.sound\) data\.soundPath = resolveSoundFile\(options\.sound\);/);
});

test('the builder never offers to "Update" a preset it cannot rebuild', () => {
  const init = mainProcessSource();
  const list = /ipcMain\.handle\('list-custom-presets'[\s\S]*?\n\}\);/.exec(init);
  // Both markers make a preset manageable, but only the builder's options file makes it editable.
  assert.match(list[0], /editable: marker === PRESET_OPTIONS_FILE \|\| marker === presetLayer\.LAYER_FILE/);

  const designerJs = read('ui', 'presetDesigner.js');
  assert.match(designerJs, /const known = Boolean\(name\) && isEditablePreset\(name\);/, 'Update is still offered for an imported preset');
  assert.match(designerJs, /preset\.editable && preset\.name\.toLowerCase\(\)/);
  // Listing and deleting still cover every managed preset, editable or not.
  assert.match(designerJs, /managedPresetNames\(\)\.includes\(loaded\)/);
});

test('an import cannot silently shadow a bundled preset', () => {
  const init = mainProcessSource();
  const handler = /ipcMain\.handle\('import-preset'[\s\S]*?\n\}\);/.exec(init);
  assert.ok(handler, 'the import handler is gone');
  assert.match(handler[0], /takenNames: bundledPresetRoots\(\)/, 'bundled names are not offered to the duplicate check');
});

test('export resolves the named preset exactly, never the Default fallback', () => {
  const init = mainProcessSource();
  // The plan (what Export and Publish both write) and the handler around it.
  const handler = /function presetExportPlan\([\s\S]*?ipcMain\.handle\('export-preset'[\s\S]*?\n\}\);/.exec(init);
  assert.ok(handler, 'the export handler is gone');
  assert.match(handler[0], /findPresetFolder\(safe\)/);
  assert.doesNotMatch(handler[0], /resolvePresetFolder/, 'resolvePresetFolder falls back to Default and would export the wrong preset');
  assert.match(handler[0], /if \(!presetDir\) return \{ ok: false, error: 'preset-not-found' \};/);
  // Nothing about the machine or the Windows account is written into a shareable file.
  assert.doesNotMatch(handler[0], /os\.userInfo|username/i);
});

/*
  The shape of the action row.

  It used to be eight buttons of equal weight on one wrapping line, so where the line broke depended
  on how long the labels ran in that language and nothing said which of them belonged together. It
  is now two groups: what you do to the design, and what you do with a file. Import and Export are
  one pair inside the file group, and the SAN converter is a quieter row under them.
*/
test('the action row is two groups, with the file actions kept together', () => {
  const document = htmlParser.parse(read('view', 'app.html'));
  const actions = document.querySelector('#options-notify-designer #pd-actions');

  const primary = actions.querySelector('.pd-actions-primary');
  const files = actions.querySelector('.pd-actions-files');
  assert.ok(primary, 'the design actions have no group of their own');
  assert.ok(files, 'the file actions have no group of their own');

  for (const id of ['btn-create-preset', 'btn-preview-preset', 'btn-reset-preset', 'btn-rename-preset', 'btn-delete-preset']) {
    assert.ok(primary.querySelector(`#${id}`), `${id} must be a design action`);
    assert.ok(!files.querySelector(`#${id}`), `${id} must not be a file action`);
  }

  // Import and Export are two halves of one control, so they are siblings inside the pair and
  // nothing else is.
  const pair = files.querySelector('.pd-file-pair');
  assert.ok(pair, 'Import and Export are not a pair');
  const halves = pair.childNodes.filter((node) => node.nodeType === 1);
  assert.deepEqual(
    halves.map((node) => node.getAttribute('id')),
    ['pd-import', 'btn-export-preset'],
    'the pair holds exactly Import then Export'
  );

  // Import is one button whose menu lists the three sources, the SAN ones included: no second
  // "import from SAN" button anywhere else in the row.
  const trigger = halves[0].querySelector('#btn-import-menu');
  assert.ok(trigger, 'Import has no menu button');
  assert.equal(trigger.getAttribute('aria-haspopup'), 'menu');
  const entries = halves[0].querySelectorAll('[role="menuitem"]').map((node) => node.getAttribute('id'));
  assert.deepEqual(entries, ['btn-import-preset', 'btn-import-san', 'btn-import-san-setup']);
  assert.equal(actions.querySelectorAll('[id^="btn-import-san"]').length, 2, 'a SAN import sits outside the menu');

  // One report line, still the last thing in the row.
  assert.ok(actions.querySelector('#pd-status'), '#pd-status is gone');
});

/*
  The starting points read as a step with a name, a sentence and a set of swatches. The sentence is a
  paragraph across the card rather than a label beside a control, which is what `#settings .content
  li .left` and its 360px cap had turned it into.
*/
test('the starting points have a heading, and the sentence under it', () => {
  const document = htmlParser.parse(read('view', 'app.html'));
  const head = document.querySelector('#pd-templates-row .pd-start-head');
  assert.ok(head, 'the starting-points heading is gone');

  const title = head.querySelector('.pd-start-title');
  const intro = head.querySelector('.pd-start-intro');
  assert.equal(title.getAttribute('data-lang'), 'settings.notification.option.designer.templates.title', 'the heading is not bound to the locale');
  assert.equal(intro.getAttribute('data-lang'), 'settings.notification.option.designer.templates.intro', 'the sentence is not bound to the locale');
  assert.equal(intro.tagName, 'P', 'the sentence is a paragraph, not another label');

  // Both are already translated everywhere, so no row goes out in English.
  const localeDir = path.join(appRoot, 'locale', 'lang');
  for (const file of fs.readdirSync(localeDir).filter((name) => name.endsWith('.json'))) {
    const templates = JSON.parse(fs.readFileSync(path.join(localeDir, file), 'utf8')).settings.notification.option.designer.templates;
    assert.ok(String(templates.title || '').trim(), `${file}: the heading has no words`);
    assert.ok(String(templates.intro || '').trim(), `${file}: the sentence has no words`);
  }

  // The stylesheet cap that squeezed it is lifted for the designer's own rows, and only for those.
  const css = read('resources', 'css', 'app.css');
  assert.match(css, /#settings #options-notify-designer > li > \.left\.pd-start-head \{[^}]*max-width: none/s);
});
