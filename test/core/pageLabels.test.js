'use strict';

/*
  app.html names its own texts (data-lang, data-lang-attr, data-lang-empty: app/locale/labels.js) and
  the renderer asks for others by path. A name with no text behind it shows a blank or an English
  label, in every language, without an error.
*/

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const appDir = path.join(__dirname, '..', '..', 'app');
const htmlParser = require(path.join(appDir, 'node_modules', 'node-html-parser'));
const { paintLabels, setLabel, emptyOption } = require(path.join(appDir, 'locale', 'labels.js'));
const { withPlatformText } = require(path.join(appDir, 'locale', 'platformText.js'));
const read = (...parts) => fs.readFileSync(path.join(appDir, ...parts), 'utf8');
const document = htmlParser.parse(read('view', 'app.html'));
const titleBar = htmlParser.parse(/const template = `([\s\S]*?)`;/.exec(read('components', 'titleBar', 'titleBar.js'))[1]);

const locales = fs
  .readdirSync(path.join(appDir, 'locale', 'lang'))
  .filter((file) => file.endsWith('.json'))
  .map((file) => [file, JSON.parse(read('locale', 'lang', file))]);
const textAt = (locale, key) => key.split('.').reduce((node, name) => node?.[name], locale);

function assertTranslated(keys) {
  for (const [file, locale] of locales) {
    const missing = [...keys].filter((key) => typeof textAt(locale, key) !== 'string' || !textAt(locale, key).trim());
    assert.deepEqual(missing, [], file);
  }
}

test('every text the page names exists in every language', () => {
  const keys = new Set();
  for (const root of [document, titleBar]) {
    for (const node of root.querySelectorAll('[data-lang]')) keys.add(node.getAttribute('data-lang'));
    for (const node of root.querySelectorAll('[data-lang-empty]')) keys.add(node.getAttribute('data-lang-empty'));
    for (const node of root.querySelectorAll('[data-lang-attr]')) {
      for (const pair of node.getAttribute('data-lang-attr').split(' ')) {
        assert.match(pair, /^(title|aria-label|placeholder|data-none):[\w.-]+$/);
        keys.add(pair.split(':')[1]);
      }
    }
  }
  assert.ok(keys.size > 1000, `the page names ${keys.size} texts`);
  assertTranslated(keys);
});

test('every text the code asks for by path exists in every language', () => {
  const files = ['app.js', ...fs.readdirSync(path.join(appDir, 'ui')).filter((file) => file.endsWith('.js')).map((file) => `ui/${file}`)];
  const keys = new Set();
  for (const file of files) {
    const source = read(file);
    if (/\blocaleText = \(key, en/.test(source)) continue; // ui/colorPicker.js: its own, over t()
    for (const [, key] of source.matchAll(/\blocaleText\('([\w.-]+)'/g)) keys.add(key);
    for (const [, key] of source.matchAll(/\b(?:setLabel|labelledOption)\([^'\n]*'([\w-]+(?:\.[\w-]+)+)'/g)) keys.add(key);
    if (file === 'ui/presetDesigner.js') for (const [, key] of source.matchAll(/\bwording\('([\w.]+)'\)/g)) keys.add(`settings.notification.option.designer.${key}`);
  }
  assert.ok(keys.size > 60, `the code asks for ${keys.size} texts`);
  assertTranslated(keys);
});

test('every settings row is named', () => {
  for (const row of document.querySelectorAll('#settings .arrow-list ul > li')) {
    const label = row.querySelector('.left span') || row.querySelector('span');
    if (!label) continue;
    const named = label.getAttribute('data-lang') || label.getAttribute('id') || label.text.trim();
    assert.ok(named, `a row has no name: ${row.outerHTML.slice(0, 200)}`);
  }
});

// Enough of a DOM for labels.js: elements found by one attribute.
function fakeRoot(...nodes) {
  const attributeOf = (name) => name.replace(/^data-/, '').replace(/-(\w)/g, (_, letter) => letter.toUpperCase());
  return { querySelectorAll: (selector) => nodes.filter((node) => attributeOf(selector.slice(1, -1)) in node.dataset) };
}
const fakeNode = (dataset, textContent = '') => ({ dataset, textContent, attributes: {}, setAttribute(name, value) { this.attributes[name] = value; } });

test('a label takes its text, its attributes and its placeholders from the language', () => {
  const locale = { save: 'Enregistrer <b>', every: 'Tous les {percent} %', refresh: 'Actualiser', find: 'Rechercher' };
  const save = fakeNode({ lang: 'save' }, 'Save');
  const step = fakeNode({ lang: 'every', langFill: 'percent=25' });
  const button = fakeNode({ langAttr: 'title:refresh aria-label:find' });
  const unknown = fakeNode({ lang: 'nowhere.at.all' }, 'Kept');
  paintLabels(fakeRoot(save, step, button, unknown), locale);
  assert.equal(save.textContent, 'Enregistrer <b>', 'written as text, never as markup');
  assert.equal(step.textContent, 'Tous les 25 %');
  assert.deepEqual(button.attributes, { title: 'Actualiser', 'aria-label': 'Rechercher' });
  assert.equal(unknown.textContent, 'Kept', 'a text the language lacks leaves the page as written');
});

test('a label changed by what it shows keeps following the language', (t) => {
  t.after(() => {
    delete global.window;
    delete global.document;
  });
  global.document = { createElement: () => fakeNode({}) };
  global.window = { appLocale: { create: 'Create', update: 'Update', none: 'None' } };
  const button = fakeNode({ lang: 'create' }, 'Create');
  setLabel(button, 'update');
  assert.equal(button.textContent, 'Update');
  paintLabels(fakeRoot(button), { create: 'Créer', update: 'Mettre à jour' });
  assert.equal(button.textContent, 'Mettre à jour');

  const option = emptyOption(fakeNode({ langEmpty: 'none' }));
  assert.equal(option.attributes.value, '');
  paintLabels(fakeRoot(option), { none: 'Aucun' });
  assert.equal(option.textContent, 'Aucun', 'the first choice of a menu filled at runtime is renamed too');
});

test('the texts that change with the system are still one string each', () => {
  for (const platform of ['win32', 'linux']) {
    const english = withPlatformText(locales.find(([file]) => file === 'english.json')[1], platform);
    for (const node of document.querySelectorAll('[data-lang]')) assert.equal(typeof textAt(english, node.getAttribute('data-lang')), 'string', node.getAttribute('data-lang'));
  }
});

test('every setting of an imported SAN theme has its label in the page the panel reads it from', () => {
  const fields = textAt(locales[0][1], 'settings.notification.option.designer.sanLook.field');
  const absent = Object.keys(fields).filter((key) => !document.querySelector(`#pd-san-look-text [data-sl="field.${key}"]`));
  assert.deepEqual(absent, []);
});
