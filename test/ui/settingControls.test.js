'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const appDir = path.join(__dirname, '..', '..', 'app');
const htmlParser = require(path.join(appDir, 'node_modules', 'node-html-parser'));
const { FIELDS } = require(path.join(appDir, 'util', 'settingsSchema.js'));
const { fill, read } = require(path.join(appDir, 'util', 'settingControls.js'));

const page = htmlParser.parse(fs.readFileSync(path.join(appDir, 'view', 'app.html'), 'utf8'));
const controls = page.querySelectorAll('#settings [data-setting]').map((control) => {
  const [section, key] = control.getAttribute('data-setting').split('.');
  return { id: control.getAttribute('id'), name: `${section}.${key}`, field: FIELDS[section]?.[key], slider: control.getAttribute('type') === 'range' && control, options: control.querySelectorAll('option').map((option) => option.getAttribute('value')) };
});

test('every control that names a setting names a real one, and only one control does', () => {
  assert.ok(controls.length > 80, `only ${controls.length} controls`);
  for (const { id, name, field } of controls) assert.ok(field, `${id} names ${name}, which settingsSchema.js does not hold`);
  assert.equal(new Set(controls.map(({ name }) => name)).size, controls.length, 'two controls write the same setting');
});

test('a control offers the value a fresh profile starts with, and only values the setting keeps', () => {
  for (const { id, field, options, slider } of controls) {
    if (id === 'option_lang') continue; // filled from locale/uiLanguages.js
    if (slider) {
      const [min, max] = ['min', 'max'].map((end) => slider.getAttribute(end));
      assert.ok(field.initial >= Number(min) && field.initial <= Number(max), `${id} cannot show ${field.initial}`);
      for (const end of [min, max]) assert.equal(String(field.read(end, {}, {})), end, `${id} reaches ${end}, which is not kept`);
      continue;
    }
    assert.ok(options.includes(String(field.initial)), `${id} cannot show ${field.initial}`);
    for (const option of options) {
      // Installed Xbox games are only on Windows: elsewhere the page hides that choice.
      if (id === 'option_xboxPc' && option === '1' && process.platform !== 'win32') continue;
      const value = option === 'true' ? true : option === 'false' ? false : option;
      assert.equal(String(field.read(value, {}, {})), option, `${id} offers ${option}, which is not kept`);
    }
  }
});

// The notification and capture tabs hold composed values, read by their own code.
test('no value list of the other tabs is left unsaved', () => {
  const code = fs.readFileSync(path.join(appDir, 'ui', 'settings.js'), 'utf8');
  const { TOGGLES, EFFECTS } = require(path.join(appDir, 'util', 'libraryChrome.js'));
  const tiles = [...TOGGLES, ...EFFECTS].map(({ key }) => `option_${key}`);
  const orphans = page
    .querySelectorAll('#settings section.content')
    .filter((tab) => !['notification', 'captures'].includes(tab.getAttribute('data-view')))
    .flatMap((tab) => tab.querySelectorAll('select[id^="option_"]'))
    .filter((select) => !select.getAttribute('data-setting'))
    .map((select) => select.getAttribute('id'))
    .filter((id) => !tiles.includes(id) && !code.includes(`'#${id}'`));
  assert.deepEqual(orphans, []);
});

// Just enough of jQuery for the two functions, over plain objects.
function fakePage(...list) {
  const told = [];
  const $ = (target) => (typeof target === 'string' ? { find: () => ({ toArray: () => list }) } : { trigger: () => told.push(target.name) });
  return { $, told };
}
const control = (name, values, value) => ({ name, value, options: values.map((option) => ({ value: option })), getAttribute: () => name });

test('opening Settings shows the stored values and keeps the list as it is when one is not offered', () => {
  const xenia = control('achievement_source.xenia', ['true', 'false'], 'true');
  const step = control('notification.progressStep', ['0', '10'], '0');
  const { $, told } = fakePage(xenia, step);
  fill($, { achievement_source: { xenia: false }, notification: { progressStep: 33 } });
  assert.equal(xenia.value, 'false');
  assert.equal(step.value, '0');
  assert.deepEqual(told, ['achievement_source.xenia', 'notification.progressStep']);
});

test('opening Settings puts a slider at its stored value', () => {
  const strength = { ...control('notification.rumbleStrength', [], '55'), type: 'range', options: undefined };
  fill(fakePage(strength).$, { notification: { rumbleStrength: 80 } });
  assert.equal(strength.value, '80');
});

test('saving stores switches as booleans and leaves the setting of an empty list alone', () => {
  const config = { achievement_source: { xenia: true, legitSteam: 0 }, achievement: { lang: 'french' } };
  const { $ } = fakePage(control('achievement_source.xenia', [], 'false'), control('achievement_source.legitSteam', [], '2'), control('achievement.lang', [], ''));
  read($, config);
  assert.deepEqual(config, { achievement_source: { xenia: false, legitSteam: '2' }, achievement: { lang: 'french' } });
});
