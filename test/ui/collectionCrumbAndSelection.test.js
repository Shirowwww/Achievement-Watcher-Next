'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { selectionSummary } = require('../../app/util/librarySelection.js');

const root = path.join(__dirname, '..', '..', 'app');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('the selection bar counts only the picked tiles still on screen', () => {
  const picked = new Set(['10', '20', '30']);
  assert.deepEqual(selectionSummary(picked, ['30', '10', '99']), { ids: ['10', '30'], count: 2, hiddenCount: 1 });
  assert.deepEqual(selectionSummary(new Set(), ['1']), { ids: [], count: 0, hiddenCount: 0 });
  assert.deepEqual(selectionSummary(null, []), { ids: [], count: 0, hiddenCount: 0 });
});

test('the breadcrumb is repainted with the filter and leads back to all games', () => {
  const ui = read('ui/collections.js');
  assert.match(ui, /paintButton\(\);\s*paintCrumb\(\);/, 'every filter change repaints it');
  assert.match(ui, /\$\('#collection-crumb-all'\)\.on\('click', \(\) => setActive\(''\)\)/);
});

test('Needs attention links to Repair game data, never in Simple mode, whose settings hide it', () => {
  const ui = read('ui/collections.js');
  const take = (name) => ui.match(new RegExp(`function ${name}\\(\\) \\{[\\s\\S]*?\\n {2}\\}`))[0];
  const paint = ['repairHintHidden', 'hideRepairHint', 'paintCrumb'].map(take).join('\n');
  const storage = new Map();
  const el = () => ({ style: { setProperty() {} }, setAttribute() {} });
  const nodes = { '#collection-crumb-all span': el(), '#collection-crumb-name': el(), '#attention-repair': el(), '#attention-repair-hint': el(), '#attention-repair-hide': el() };
  const crumb = { ...el(), querySelector: (selector) => nodes[selector] };
  const collections = require('../../app/util/collections.js');
  const hiddenFor = (id, mode, act = 'paintCrumb') => {
    const window = { app: { config: { general: { interfaceMode: mode } } } };
    new Function('document', 'window', 'activeView', 'collections', 'interfaceMode', 't', 'localStorage', 'REPAIR_HINT_KEY', `${paint}; ${act}();`)(
      { getElementById: (name) => nodes[`#${name}`] || crumb },
      window,
      () => ({ id, name: 'View', color: '' }),
      collections,
      require('../../app/util/interfaceMode.js'),
      (key, english) => english,
      { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
      'attentionRepairHintHidden'
    );
    return nodes['#attention-repair'].hidden;
  };
  assert.equal(hiddenFor(collections.ATTENTION_ID, 'advanced'), false);
  assert.equal(hiddenFor(collections.ATTENTION_ID, 'simple'), true);
  assert.equal(hiddenFor('my-collection', 'advanced'), true);
  assert.equal(hiddenFor(collections.ATTENTION_ID, 'advanced', 'hideRepairHint'), true, 'the cross hides it at once');
  assert.equal(hiddenFor(collections.ATTENTION_ID, 'advanced'), true, 'and for good');
  assert.match(read('app.js'), /\$\('#attention-repair-hint'\)\.on\('click', \(\) => jumpToAdvancedSetting\('#repair-data'\)\)/);
});

test('the selection bar hides the picked games through the Hidden view', () => {
  assert.match(read('app.js'), /window\.awCollections\.hideMany\(selectedVisibleGames\(\)\)\) clearLibrarySelection\(\)/);
  assert.match(read('ui/collections.js'), /function hideMany\(appids\)[\s\S]*store\.hideGames\(keys\)/);
});
