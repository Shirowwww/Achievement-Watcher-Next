'use strict';

/*
  The preset designer's controls, its markup and its labels are three views of one schema. Nothing
  at runtime notices when they disagree - a property with no control is simply uneditable, a control
  with no label ships as a blank line, and a select whose options do not match the schema silently
  writes a value the generator will throw away. So the parity is asserted here instead.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { BUNDLED_LOCALE_COUNT } = require('../helpers/locales.js');

const appRoot = path.join(__dirname, '..', '..', 'app');
const { parse } = require(path.join(appRoot, 'node_modules', 'node-html-parser'));
const schema = require(path.join(appRoot, 'util', 'presetSchema.js'));

const document = parse(fs.readFileSync(path.join(appRoot, 'view', 'app.html'), 'utf8'));
const designer = document.querySelector('#options-notify-designer');
const designerJs = fs.readFileSync(path.join(appRoot, 'ui', 'presetDesigner.js'), 'utf8');
const localeDir = path.join(appRoot, 'locale', 'lang');

const valueAt = (object, dotted) => dotted.split('.').reduce((node, key) => (node == null ? node : node[key]), object);

test('the designer has a tab of its own, listed under Notification', () => {
  assert.ok(designer, 'no preset designer section');

  const tab = document.querySelector("#settings .container > section.content[data-view='presets']");
  assert.ok(tab, 'the designer has no tab of its own');
  assert.ok(tab.querySelector('#options-notify-designer'), 'the designer is not in its tab');
  assert.ok(tab.querySelector('#pd-templates-row'), 'the starting points are not in the tab');
  // …and it is reachable: a view with no nav entry is dead markup.
  const nav = document.querySelectorAll('#settingNav li[data-view]').map((item) => item.getAttribute('data-view'));
  assert.ok(nav.includes('presets'), 'the tab has no entry in the settings navigation');
  assert.equal(nav[nav.indexOf('presets') - 1], 'notification', 'the tab must sit under the Notification group');

  // It is no longer a card inside the Notification tab...
  const notification = document.querySelector("#settings .container > section.content[data-view='notification']");
  assert.equal(notification.querySelector('#options-notify-designer'), null, 'the designer is still duplicated in the Notification tab');
  // ...and the legacy eight-slider builder is gone rather than left beside it.
  assert.equal(document.querySelector('#options-notify-customiser'), null, 'the superseded builder card is still in the page');

  // Simple mode shows it: designing a notification is an everyday choice, not a technical one.
  const interfaceMode = require(path.join(appRoot, 'util', 'interfaceMode.js'));
  assert.ok(interfaceMode.SIMPLE_VIEWS.includes('presets'));
  assert.ok(interfaceMode.isViewVisible('presets', interfaceMode.SIMPLE));

  // Every label in the tab, including both card headers and the nav entry, is bound in one pass.
  const loader = fs.readFileSync(path.join(appRoot, 'locale', 'loader.js'), 'utf8');
  assert.match(loader, /\$\("#settings \.content\[data-view='presets'\] \[data-lang\]"\)\.each/);
  // The side menu gets a label of its own: the card title is twice as long as anything else there.
  assert.match(loader, /\$\("#settingNav li\[data-view='presets'\] span"\)\.text\(clear\(template\.settings\.sideMenu\.presets\)\)/);
  for (const file of fs.readdirSync(localeDir).filter((name) => name.endsWith('.json'))) {
    const localeSettings = JSON.parse(fs.readFileSync(path.join(localeDir, file), 'utf8')).settings;
    const label = localeSettings.sideMenu.presets;
    assert.equal(localeSettings.notification.option.designer.title, label, file + ': the card and the tab carry one name');
    assert.ok(String(label || '').trim(), file + ': the tab has no side-menu label');
    assert.ok(label.length <= 26, file + ': the side-menu label is too long for the nav column');
  }
});

test('the starting points are real designs the schema accepts', () => {
  const templates = require(path.join(appRoot, 'util', 'presetTemplates.js'));
  assert.deepEqual(templates.unknownTemplateKeys(), [], 'a template sets a property the schema does not have');
  assert.ok(templates.PRESET_TEMPLATES.length >= 6, 'too few starting points to be worth a gallery');

  const names = templates.PRESET_TEMPLATES.map((template) => template.name);
  assert.equal(new Set(names).size, names.length, 'two starting points share a name');
  assert.ok(names.includes('Classic'), 'the design the builder always produced must stay one click away');

  for (const name of names) {
    const options = templates.templateOptions(name);
    // A template is applied straight to the controls, so it has to already be a valid design: a
    // value the schema would clamp would leave the controls showing something else.
    assert.deepEqual(schema.normalizeOptions(options), options, `${name} is not a fully valid design`);
  }
  assert.equal(templates.templateOptions('nope'), null);
});

test('the randomiser only ever produces a design the designer can show back', () => {
  const templates = require(path.join(appRoot, 'util', 'presetTemplates.js'));
  // A seeded sequence, so this covers many draws rather than whichever one today's run produced.
  let seed = 1;
  const random = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (let draw = 0; draw < 200; draw += 1) {
    const options = templates.randomPresetOptions(random);
    assert.deepEqual(schema.normalizeOptions(options), options, 'the randomiser produced a value the schema clamps');
    assert.match(options.bg, /^#[0-9a-f]{6}$/i, 'a generated colour is not one a colour input can show');
    assert.match(options.accent, /^#[0-9a-f]{6}$/i);
  }
});

test('the randomiser reaches every look it can draw, and names the icon shape it draws', () => {
  const templates = require(path.join(appRoot, 'util', 'presetTemplates.js'));
  let seed = 7;
  const random = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const seen = { iconShape: new Set(), bgPattern: new Set(), easingOut: new Set(), stateTint: new Set(), hiddenLock: new Set() };
  for (let draw = 0; draw < 300; draw += 1) {
    const options = templates.randomPresetOptions(random);
    for (const key of Object.keys(seen)) seen[key].add(options[key]);
    // A square icon is the square shape, never "rounded" with no rounding: the menu would say Rounded.
    if (options.iconShape === 'rounded') assert.ok(options.iconRadius >= 6, `a rounded icon drawn with a ${options.iconRadius}% radius`);
  }
  const values = (key) => schema.PRESET_PROPERTIES.find((property) => property.key === key).values;
  assert.deepEqual([...seen.iconShape].sort(), [...values('iconShape')].sort(), 'every icon shape can come up');
  assert.deepEqual([...seen.bgPattern].sort(), [...values('bgPattern')].sort(), 'every background pattern can come up');
  assert.ok(seen.easingOut.size > 2, 'the exit easing is drawn too');
  assert.ok(seen.stateTint.size > 1, 'the state tint is drawn too');
  assert.equal(seen.hiddenLock.size, 2, 'the hidden padlock is drawn too');
});

test('the randomiser brings the card in element by element too, in reading order, or all at once', () => {
  const templates = require(path.join(appRoot, 'util', 'presetTemplates.js'));
  let seed = 11;
  const random = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  let staged = 0;
  let together = 0;
  const effects = new Set();
  for (let draw = 0; draw < 300; draw += 1) {
    const options = templates.randomPresetOptions(random);
    const motion = (options.canvas && options.canvas.motion) || {};
    const parts = Object.keys(motion);
    if (!parts.length) {
      together += 1;
      continue;
    }
    staged += 1;
    for (const part of parts) {
      assert.ok(schema.CANVAS_MOTION_PARTS.includes(part), `${part} cannot come in on its own`);
      assert.ok(schema.canvasEntrances({ part }).includes(motion[part].enter), `${part} cannot take ${motion[part].enter}`);
      effects.add(motion[part].enter);
    }
    // The icon leads, then the text from the top down: each starts no earlier than the one before.
    const order = ['icon', 'game', 'title', 'detail', 'rarity', 'progress'].filter((part) => motion[part]);
    const delays = order.map((part) => motion[part].delay || 0);
    assert.deepEqual(delays, [...delays].sort((a, b) => a - b), `entrances out of order: ${JSON.stringify(motion)}`);
  }
  assert.ok(staged > 60, `only ${staged} designs came in element by element`);
  assert.ok(together > 30, `only ${together} designs came in all at once`);
  assert.ok(effects.size >= 5, `only ${[...effects].join(', ')} were drawn`);
});

test('every schema property has a control, in its own group, on the right side of Advanced', () => {
  for (const property of schema.PRESET_PROPERTIES) {
    const control = designer.querySelector(`#pd-${property.key}`);
    assert.ok(control, `${property.key} has no control in the designer`);

    const field = control.closest('.pd-field');
    assert.ok(field, `${property.key} is not inside a labelled field`);
    assert.equal(field.getAttribute('data-key'), property.key);

    const group = field.closest('.pd-group');
    assert.ok(group, `${property.key} is not inside a group`);
    assert.equal(group.getAttribute('data-group'), property.group, `${property.key} is in the wrong group`);

    const advanced = Boolean(field.closest('.pd-adv'));
    assert.equal(advanced, Boolean(property.advanced), `${property.key} is on the wrong side of the Advanced disclosure`);
  }

  /*
    Nothing in the control panel that the schema does not know about: a stray control would read and
    write nothing, since the designer only iterates the schema. Scoped to the panel because
    `.pd-field` is also the styling of the export metadata block, which is not a design property.
  */
  for (const field of designer.querySelectorAll('.pd-controls .pd-field')) {
    const key = field.getAttribute('data-key');
    assert.ok(schema.PROPERTY_BY_KEY.has(key), `the designer shows a control for unknown property "${key}"`);
  }
  assert.equal(designer.querySelectorAll('.pd-controls .pd-field').length, schema.PRESET_PROPERTIES.length);
});

/*
  A control that only applies in one mode is declared twice: `shownFor` in the schema, which is what
  a reader of the schema believes, and `data-shown-for` in the markup, which is what actually decides.
  Nothing at runtime reads the first, so the two are compared here instead - a schema entry that
  quietly stopped matching its control would be documentation that lies.
*/
test('a control that only applies in one mode says so in both places', () => {
  for (const property of schema.PRESET_PROPERTIES) {
    const field = designer.querySelector(`.pd-field[data-key='${property.key}']`);
    const markup = field.getAttribute('data-shown-for');

    if (!property.shownFor) {
      assert.equal(markup, undefined, `${property.key}: the markup hides it in some modes, the schema does not say so`);
      continue;
    }

    const [key, values] = Object.entries(property.shownFor)[0];
    assert.equal(markup, `${key}:${values.join(',')}`, `${property.key}: the schema and the markup disagree about when it applies`);
    // ...and the mode it depends on has to be a property that really offers those values.
    const gate = schema.PROPERTY_BY_KEY.get(key);
    assert.ok(gate, `${property.key} depends on "${key}", which is not a property`);
    for (const value of values) assert.ok(gate.values.includes(value), `${property.key} waits for ${key}="${value}", which ${key} never takes`);
  }
});

test('each group is a section the user can collapse, and only the everyday two start open', () => {
  const groups = designer.querySelectorAll('.pd-group');
  assert.equal(groups.length, schema.PRESET_GROUPS.length);
  const open = groups.filter((group) => group.classNames.includes('is-open')).map((group) => group.getAttribute('data-group'));
  assert.deepEqual(open, ['layout', 'color'], 'the designer should open on layout and colours only');
  for (const group of groups) {
    assert.ok(group.querySelector('.pd-group-head'), `${group.getAttribute('data-group')} cannot be collapsed`);
    // A group with advanced properties must offer the disclosure that reveals them.
    const hasAdvanced = schema.PRESET_PROPERTIES.some((p) => p.group === group.getAttribute('data-group') && p.advanced);
    assert.equal(Boolean(group.querySelector('.pd-more')), hasAdvanced, `${group.getAttribute('data-group')}: Advanced disclosure does not match its content`);
    const advanced = group.querySelector('.pd-adv');
    if (hasAdvanced) assert.ok(advanced.hasAttribute('hidden'), 'advanced properties must start folded away');
  }
});

test('numeric controls offer exactly the range the schema clamps to', () => {
  for (const property of schema.PRESET_PROPERTIES) {
    if (property.type !== 'number') continue;
    const input = designer.querySelector(`#pd-${property.key}`);
    assert.equal(input.getAttribute('type'), 'range', `${property.key} should be a slider`);
    // Percent sliders show 20-100 for a stored 0.2-1; the designer converts, the schema clamps.
    const factor = property.percent ? 100 : 1;
    assert.equal(Number(input.getAttribute('min')), property.min * factor, `${property.key}: min differs from the schema`);
    assert.equal(Number(input.getAttribute('max')), property.max * factor, `${property.key}: max differs from the schema`);
    assert.ok(designer.querySelector(`#pd-val-${property.key}`), `${property.key} has no live readout`);
  }
});

test('dropdowns offer exactly the values the schema accepts', () => {
  for (const property of schema.PRESET_PROPERTIES) {
    if (property.type !== 'select') continue;
    const options = designer.querySelectorAll(`#pd-${property.key} option`).map((option) => option.getAttribute('value'));
    assert.deepEqual(options, property.values, `${property.key}: the dropdown and the schema disagree`);
  }
  // A toggle is a two-value dropdown, so it round-trips through the same normalizer.
  for (const property of schema.PRESET_PROPERTIES) {
    if (property.type !== 'toggle') continue;
    const options = designer.querySelectorAll(`#pd-${property.key} option`).map((option) => option.getAttribute('value'));
    assert.deepEqual(options, ['true', 'false'], `${property.key}: a toggle must offer true and false`);
  }
});

test('every label in the designer resolves in every bundled locale', () => {
  const keys = designer.querySelectorAll('[data-lang]').map((node) => node.getAttribute('data-lang'));
  assert.ok(keys.length > 90, 'the designer should be fully labelled from the locale');
  // Every property, group and dropdown value is named.
  for (const property of schema.PRESET_PROPERTIES) {
    assert.ok(keys.includes(`field.${property.key}`), `${property.key} has no label`);
  }
  for (const group of schema.PRESET_GROUPS) assert.ok(keys.includes(`group.${group}`), `group ${group} has no title`);

  const files = fs.readdirSync(localeDir).filter((file) => file.endsWith('.json'));
  assert.equal(files.length, BUNDLED_LOCALE_COUNT);
  for (const file of files) {
    const locale = JSON.parse(fs.readFileSync(path.join(localeDir, file), 'utf8'));
    const block = locale.settings.notification.option.designer;
    assert.ok(block, `${file}: no designer block`);
    for (const key of keys) {
      const value = valueAt(block, key);
      assert.equal(typeof value, 'string', `${file}: designer.${key} is missing`);
      assert.ok(value.trim(), `${file}: designer.${key} must be translated`);
    }
    // The runtime-worded controls the loader parks on data attributes.
    for (const key of ['create', 'update', 'editNew', 'namePlaceholder', 'errName', 'created', 'updated', 'loaded', 'deleted', 'renamed', 'imported', 'importedOnly', 'exported', 'resetDone', 'failed', 'value.appSound']) {
      assert.ok(String(valueAt(block, key) || '').trim(), `${file}: designer.${key} must be translated`);
    }
    // ...and the two whose label is an attribute rather than the element's text.
    for (const attribute of ['data-lang-placeholder', 'data-lang-title']) {
      for (const node of designer.querySelectorAll(`[${attribute}]`)) {
        const key = node.getAttribute(attribute);
        assert.ok(String(valueAt(block, key) || '').trim(), `${file}: designer.${key} must be translated`);
      }
    }
  }
});

/*
  The control panel is nine groups and sixty-odd properties, so it needs a way through it. What is
  asserted here is the part that can silently rot: the controls exist, the loader labels them, and
  the filter hides rather than moves - the designer is bound by id and by position, so a filter that
  reordered anything would break the locale and the schema parity at once.

  There used to be a chip per group above the group headers as well. It was a third route to the
  same nine sections, sitting directly on top of the nine headers it scrolled to, and every one of
  those is on screen already; the filter is the only navigation here that does something the headers
  cannot, so it is the only one left.
*/
test('the control panel can be searched and stepped back', () => {
  for (const id of ['pd-search', 'pd-no-match', 'btn-preset-undo', 'btn-preset-redo']) {
    assert.ok(designer.querySelector(`#${id}`), `#${id} is missing from the designer`);
  }
  assert.ok(designer.querySelector('#btn-rename-preset'), 'the rename button is missing');

  // The two icon-only buttons say what they are to a screen reader and on hover.
  for (const id of ['btn-preset-undo', 'btn-preset-redo']) {
    assert.ok(designer.querySelector(`#${id}`).getAttribute('data-lang-title'), `#${id} has no label`);
  }
  assert.equal(designer.querySelector('#pd-search').getAttribute('data-lang-placeholder'), 'search');

  // Both mechanics live in one module, driven against this markup by the browser test rather than
  // written inline where only a source match could check them.
  assert.match(designerJs, /require\(path\.join\(appPath, 'util\/presetPanel\.js'\)\)/);
  assert.match(designerJs, /presetPanel\.filterFields\(\$, '#options-notify-designer', query\)/);
  assert.match(designerJs, /presetPanel\.createHistory\(/);
  const panel = fs.readFileSync(path.join(appRoot, 'util', 'presetPanel.js'), 'utf8');
  assert.match(panel, /field\.toggleClass\('pd-filtered', !hit\)/);
  assert.doesNotMatch(panel, /\.(?:remove|detach|appendTo|insertBefore)\(/, 'the filter must never restructure the panel');
  const css = fs.readFileSync(path.join(appRoot, 'resources', 'css', 'app.css'), 'utf8');
  assert.match(css, /#settings \.pd-field\.pd-filtered,\s*\n#settings \.pd-group\.pd-filtered \{\s*\n\s*display: none;/);

  // Undo starts again on a load, so a step can never carry across two designs.
  assert.match(designerJs, /function resetPresetHistory\(/);
  assert.match(designerJs, /resetPresetHistory\(\);/);
  // The full-screen editor's own pair presses the same history.
  assert.match(designerJs, /\$\('#btn-preset-undo, #pd-cv-undo'\)\.click\(\(\) => stepPresetHistory\(true\)\)/);
  assert.match(designerJs, /\$\('#btn-preset-redo, #pd-cv-redo'\)\.click\(\(\) => stepPresetHistory\(false\)\)/);
});

test('undo and redo step through whole designs rather than through edits', () => {
  const { createHistory } = require(path.join(appRoot, 'util', 'presetPanel.js'));
  const history = createHistory(3);

  history.reset('a');
  assert.equal(history.canUndo(), false, 'a fresh design has nothing behind it');
  assert.equal(history.undo(), null);

  assert.equal(history.record('b'), true);
  assert.equal(history.record('b'), false, 'the same design twice is not a step');
  history.record('c');
  assert.equal(history.undo(), 'b');
  assert.equal(history.undo(), 'a');
  assert.equal(history.canUndo(), false);
  assert.equal(history.redo(), 'b');
  assert.equal(history.redo(), 'c');
  assert.equal(history.canRedo(), false);

  // A new step abandons the branch that was ahead, rather than leaving a redo into a design the
  // user has just moved away from.
  history.undo();
  history.record('d');
  assert.equal(history.canRedo(), false);
  assert.equal(history.undo(), 'b');

  // The stack is bounded: a long session cannot grow it without limit.
  history.reset('0');
  for (const state of ['1', '2', '3', '4', '5']) history.record(state);
  assert.deepEqual(history.depth(), { past: 3, future: 0 });

  // A load is a new history, not a step in the old one.
  history.reset('x');
  assert.equal(history.canUndo(), false);

  // Late values (a sound menu filled after the load) amend the step instead of adding one.
  history.amend('x+sound');
  assert.equal(history.canUndo(), false);
  assert.equal(history.current(), 'x+sound');
  history.record('y');
  assert.equal(history.undo(), 'x+sound');
  assert.equal(history.canUndo(), false, 'the amended load is still the first step');
});

test('renaming a preset is guarded and moves the settings that pointed at it', () => {
  const init = fs.readFileSync(path.join(appRoot, 'electron', 'init.js'), 'utf8');
  const handler = init.slice(init.indexOf("ipcMain.handle('rename-custom-preset'"));
  const body = handler.slice(0, handler.indexOf('\n});'));
  // As narrow as deleting: inside the folder, one of ours, never the scratch preset, never over another.
  for (const guard of [/outside-users-presets/, /managedPresetMarker\(from\)/, /PREVIEW_PRESET_NAME/, /name-taken/]) assert.match(body, guard);
  const rename = designerJs.slice(designerJs.indexOf("$('#btn-rename-preset').click("));
  assert.match(rename, /for \(const id of OVERLAY_PRESET_TYPE_IDS\)/);
});

test('saving a design never writes over a preset that is not the builder own', () => {
  const { mainProcessSource } = require('../helpers/mainProcessSource.js');
  const handler = /ipcMain\.handle\('create-custom-preset'[\s\S]*?\n\}\);/.exec(mainProcessSource());
  assert.ok(handler, 'the save handler is gone');
  // An imported or SAN theme carries the package manifest; a bundled or hand-made one carries no marker.
  assert.match(handler[0], /marker === customPreset\.PRESET_PACKAGE_FILE \|\| \(!marker && findNotificationPresetFolder\(name\)\)\) return \{ ok: false, error: 'name-taken' \}/);
  assert.ok(handler[0].indexOf('name-taken') < handler[0].indexOf('writeCustomPreset('), 'the check comes after the write');
});

test('the preview mirrors the notification position instead of inventing a second setting', () => {
  const anchors = designer.querySelectorAll('#pd-anchors button').map((button) => button.getAttribute('data-pos'));
  const positions = document
    .querySelectorAll('#option_overlayPosition option')
    .map((option) => option.getAttribute('value'))
    .filter((value) => value !== 'custom');
  assert.deepEqual(anchors.slice().sort(), positions.slice().sort(), 'the anchor grid and the position setting disagree');
  assert.match(designerJs, /\$\('#option_overlayPosition'\)\.val\(String\(\$\(this\)\.attr\('data-pos'\)\)\)\.change\(\)/);
});

test('the Advanced disclosure actually hides something', () => {
  /*
    `#settings .pd-fields { display: grid }` outranks the browser's own `[hidden] { display: none }`,
    so an advanced block marked hidden was on screen from the start and its button appeared to do
    nothing at all. The rule that fixes it is the whole feature.
  */
  const css = fs.readFileSync(path.join(appRoot, 'resources', 'css', 'app.css'), 'utf8');
  assert.match(css, /#settings \.pd-fields\[hidden\] \{\s*display: none;/, 'a hidden advanced block would still be shown');

  // Simple mode folds the advanced halves away entirely, through the attribute the panel already uses.
  const interfaceMode = require(path.join(appRoot, 'util', 'interfaceMode.js'));
  for (const block of designer.querySelectorAll('.pd-adv')) {
    assert.equal(block.getAttribute(interfaceMode.ADVANCED_ATTRIBUTE), '1', 'an advanced block is shown in Simple mode');
  }
  for (const button of designer.querySelectorAll('.pd-more')) {
    assert.equal(button.getAttribute(interfaceMode.ADVANCED_ATTRIBUTE), '1', 'the Advanced button is offered in Simple mode');
  }
});

test('every state can be compared side by side', () => {
  // Switching states one at a time shows what a rare unlock looks like; only seeing them together
  // shows whether it looks DIFFERENT, which is the question a rare colour is actually asking.
  const views = designer.querySelectorAll('#pd-view button').map((button) => button.getAttribute('data-view'));
  assert.deepEqual(views, ['card', 'compare', 'screen']);

  /*
    Every state the switch above offers has a row here. Progress used to be the exception: the
    switch could show it one at a time and the comparison left it out, so the one view meant for
    "does this state look different?" could not answer it for the state that differs most.
  */
  const states = designer.querySelectorAll('#pd-state button').map((button) => button.getAttribute('data-state'));
  const rows = designer.querySelectorAll('#pd-compare .pd-compare-row');
  assert.deepEqual(rows.map((row) => row.getAttribute('data-state')), states);
  for (const row of rows) {
    // The frame itself is created on first use, so what the markup has to carry is the wrapper it
    // is created into (the assertion on presetDesigner.js below covers the other half).
    assert.ok(row.querySelector('.pd-compare-frame'), 'a compare row has nothing to render into');
    assert.ok(row.querySelector('.pd-compare-label[data-lang]'), 'a compare row is unlabelled');
  }
  assert.match(designerJs, /function renderComparePreviews\(values\)/, 'the compare view is not rendered');
  assert.match(
    designerJs,
    /const frame = ensureFrame\(wrap, \{ title: String\(row\.getAttribute\('data-state'\)/,
    'a compare row never gets a frame to render into'
  );
  // Editing has to reach the compare frames, and cheaply: the stylesheet is swapped, not reloaded.
  assert.match(designerJs, /if \(previewView === 'compare'\) renderComparePreviews\(values\);/);
  assert.match(designerJs, /style\.textContent = stylesheetFor\(values, false\)/, 'compared states show the real popup, without designer-only parts');

  /*
    And the state switch keeps meaning something while Compare is open: it marks the row it names
    rather than swapping the whole view to it, which is what it does in the other two views.
  */
  assert.match(designerJs, /function markCurrentCompareRow\(\)/, 'nothing marks the selected row');
  assert.match(designerJs, /if \(previewView === 'compare'\) markCurrentCompareRow\(\);/);
  const compareCss = fs.readFileSync(path.join(appRoot, 'resources', 'css', 'app.css'), 'utf8');
  assert.match(compareCss, /#settings \.pd-compare-row\.is-current \{/, 'the marked row looks no different');
});

test('scale and position are mirrored from the app settings, never duplicated', () => {
  const scales = designer.querySelectorAll('#pd-scale option').map((option) => option.getAttribute('value'));
  const appScales = document.querySelectorAll('#option_overlayScale option').map((option) => option.getAttribute('value'));
  assert.deepEqual(scales, appScales, 'the designer offers a different set of scales than the setting it writes');
  // Writing goes to the one setting.
  assert.match(designerJs, /\$\('#option_overlayScale'\)\.val\(String\(\$\(this\)\.val\(\)\)\)\.change\(\)/);
});

// The designer reports what it just did through one element, #pd-status, reading each message off
// a data attribute the locale loader is supposed to have put there. Nothing connects the two ends:
// an unbound message resolves to '' and the status still renders - picking "Slate" once printed a
// bare green "Slate" with no explanation, and "Surprise me" reported nothing at all.
test('every #pd-status message the designer reads is bound by the locale loader', () => {
  const loaderJs = fs.readFileSync(path.join(appRoot, 'locale', 'loader.js'), 'utf8');

  const read = new Set([...designerJs.matchAll(/\$\('#pd-status'\)\s*\.attr\('(data-[\w-]+)'/g)].map((m) => m[1]));
  const statusBinding = loaderJs.slice(loaderJs.indexOf("$('#pd-status')"));
  const bound = new Set([...statusBinding.slice(0, statusBinding.indexOf(';')).matchAll(/\.attr\('(data-[\w-]+)'/g)].map((m) => m[1]));

  assert.ok(read.size >= 10, `expected the designer to read several status messages, saw ${read.size}`);
  const unbound = [...read].filter((name) => !bound.has(name));
  assert.deepEqual(unbound, [], `these #pd-status messages are read but never localized: ${unbound.join(', ')}`);
});

test('a progress popup drawn without its bar can have it added back from the layout editor', () => {
  const adder = designer.querySelector('.pd-cv-add #pd-cv-add-progress');
  assert.ok(adder, 'no progress bar button among the additions');
  assert.ok(adder.hasAttribute('hidden'), 'the button shows before the editor decides it applies');
  // Not one of the item adders: it switches the design's own bar on rather than adding an item.
  assert.equal(adder.getAttribute('data-cv-add'), undefined);
  assert.equal(adder.querySelector('[data-lang]').getAttribute('data-lang'), 'canvas.part.progress');
  const toggle = designer.querySelector('.pd-field[data-key="showProgress"] select#pd-showProgress');
  assert.ok(toggle, 'the bar it switches on has no control');
  assert.equal(toggle.parentNode.getAttribute('data-states'), 'progress');
});

test('the name proposed for a copy or a layer is never one that exists', () => {
  const between = (from, to) => designerJs.slice(designerJs.indexOf(from), designerJs.indexOf(to, designerJs.indexOf(from)));
  const full = 'y'.repeat(48);
  const known = ['Slate', 'Slate (2)', 'Xbox', 'Xbox custom', full];
  const names = new Function(
    'managedPresetNames',
    'presetGenerator',
    'document',
    `${between('const PRESET_NAME_LENGTH', 'const isEditablePreset')} return { freePresetName, presetNameTaken };`
  )(() => known.slice(0, 2), require(path.join(appRoot, 'util', 'customPreset.js')), { querySelectorAll: () => known.map((value) => ({ value })) });

  assert.equal(names.freePresetName('Slate'), 'Slate (3)');
  assert.equal(names.freePresetName(full), `${'y'.repeat(44)} (2)`);
  assert.equal(names.presetNameTaken('xbox CUSTOM'), true);

  // Both places that write a name for the user ask first.
  assert.match(between("$('#btn-duplicate-preset').click(", 'updateCreateButtonMode();'), /val\(freePresetName\(source\)\)/);
  assert.match(between('async function beginLayer(', 'preset-layer-named'), /presetNameTaken\(custom\) \? freePresetName\(custom\) : custom/);
});

const sourceBetween = (from, to) => {
  const start = designerJs.indexOf(from);
  const end = designerJs.indexOf(to, start);
  assert.ok(start !== -1 && end > start, `${from} was found`);
  return designerJs.slice(start, end);
};

test('undo right after an edit takes back that edit alone, and redo brings it back', () => {
  let design = { radius: 1 };
  const san = { on: false, flush() {}, undo: () => false, redo: () => false, canUndo: () => false };
  const chain = new Proxy(function () {}, { get: () => () => chain });
  const history = new Function(
    'presetPanel', '$', 'readPresetOptions', 'writePresetOptions', 'san', 'nothing',
    `const layerSections = new Set(), canvasEditor = null, sanItems = null;
    const refreshPresetSounds = nothing, refreshPresetImages = nothing, refreshPresetFonts = nothing;
    const updatePreviewStyles = nothing, replayPreview = nothing, filterDesigner = nothing, saveSanCanvasSoon = nothing;
    ${sourceBetween('const presetHistory = presetPanel.createHistory(', "$('#btn-preset-undo, #pd-cv-undo').click(")}
    sanLookHistory = () => (san.on ? san : null);
    return { recordPresetHistory, resetPresetHistory, settlePresetHistory, stepPresetHistory };`
  )(require(path.join(appRoot, 'util', 'presetPanel.js')), () => chain, () => design, (values) => (design = values), san, () => {});

  for (const overSanCard of [false, true]) {
    san.on = overSanCard;
    design = { radius: 1 };
    history.resetPresetHistory();
    design = { radius: 2 };
    history.recordPresetHistory();
    history.settlePresetHistory();
    design = { radius: 3 };
    history.recordPresetHistory();
    // No wait: the edit has not settled into a step of its own yet.
    history.stepPresetHistory(true);
    assert.equal(design.radius, 2, `undo, SAN card: ${overSanCard}`);
    history.stepPresetHistory(false);
    assert.equal(design.radius, 3, `redo, SAN card: ${overSanCard}`);
  }
});

test('a picture, a font or a logo brought in is a step undo takes back', async () => {
  const clicks = {};
  const steps = [];
  const element = (selector) =>
    new Proxy({}, { get: (target, name) => (name === 'click' ? (run) => (clicks[selector] = run) : name === 'val' ? () => 'color' : () => element(selector)) });
  new Function(
    '$', 'ipcRenderer', 'recordPresetHistory', 'nothing',
    `const presetImageUris = new Map(), debug = { log(err) { throw err; } }, t = nothing, setPresetStatus = nothing;
    const refreshPresetImages = nothing, refreshPresetFonts = nothing, refreshPresetControls = nothing, updatePreviewStyles = nothing, replayPreview = nothing;
    ${sourceBetween("$('#btn-import-preset-image').click(", '// The one property the card cannot show')}`
  )((selector) => element(selector), { invoke: async (channel) => (channel === 'import-preset-image' ? { ok: true, name: 'a.png' } : { ok: true, name: 'a' }) }, () => steps.push(1), () => {});

  for (const kind of ['image', 'font', 'logo']) {
    steps.length = 0;
    await clicks[`#btn-import-preset-${kind}`].call(null, { preventDefault() {} });
    assert.equal(steps.length, 1, kind);
  }
});

test('importing a preset asks before it replaces a design that was not saved', async () => {
  const from = { 'btn-import-preset': '// The theme is kept whole', 'btn-import-san': '// A package of several themes', 'btn-import-san-setup': 'async function showImportedSanPreset' };
  for (const [button, end] of Object.entries(from)) {
    const start = designerJs.indexOf(`$('#${button}').click(`);
    const next = designerJs.indexOf(end, start);
    const code = designerJs.slice(start, next > start ? next : designerJs.indexOf('\n  });', start) + 6);
    let click = null;
    const asked = [];
    const element = new Proxy({}, { get: (target, name) => (name === 'click' ? (run) => (click = run) : () => element) });
    new Function('$', 'ipcRenderer', 'confirmReplaceDesign', 'nothing', `const debug = { log(err) { throw err; } }, setPresetStatus = nothing, importErrorText = nothing, t = nothing; ${code}`)(
      () => element,
      { invoke: async (channel) => (asked.push(channel), { canceled: true }) },
      () => (asked.push('question'), false),
      () => {}
    );
    await click.call(null);
    assert.deepEqual(asked, ['question'], button);
  }
});
