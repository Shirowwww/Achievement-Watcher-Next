'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const { followMenu } = require(path.join(__dirname, '..', '..', 'app', 'util', 'presetFollow.js'));

const LISTS = { own: ['Ticket', 'Neon'], bases: ['AW Next', 'Steam Modern', 'Ticket'], fixed: ['Batman'] };

test('each preset opens the way the designer can show it', () => {
  assert.equal(followMenu({ name: 'Neon', ...LISTS }), 'load');
  assert.equal(followMenu({ name: 'Steam Modern', ...LISTS }), 'layer');
  assert.equal(followMenu({ name: 'Batman', ...LISTS }), 'fixed');
});

test('a gallery preset that can also be a base opens as the user\'s own', () => {
  assert.equal(followMenu({ name: 'Ticket', ...LISTS }), 'load');
});

test('unsaved work is never replaced', () => {
  assert.equal(followMenu({ name: 'Neon', untouched: false, ...LISTS }), null);
});

test('nothing happens for the preset already shown, none, or one that is gone', () => {
  assert.equal(followMenu({ name: 'Neon', shown: 'Neon', ...LISTS }), null);
  assert.equal(followMenu({ name: '', ...LISTS }), null);
  assert.equal(followMenu({ name: 'Deleted', ...LISTS }), null);
});

const designer = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'ui', 'presetDesigner.js'), 'utf8');
const between = (from, to) => designer.slice(designer.indexOf(from), designer.indexOf(to, designer.indexOf(from)));

// The snapshot code of the designer, its pictures answered by hand.
function snapshotBench() {
  const answers = [];
  const state = { text: '' };
  const scope = {
    $: () => ({ val: () => '' }),
    ipcRenderer: { invoke: () => new Promise((resolve) => answers.push(resolve)) },
    snapshotPayload: (payload) => payload,
    previewPayload: () => ({}),
    debug: { log: () => {} },
    readPresetOptions: () => ({}),
    renderComparePreviews: () => {},
  };
  const code = `let previewView = 'card';
    const renderPreviewDocument = () => { state.text = presetSnapshot ? presetSnapshot.image : 'draft'; };
    ${between('let presetSnapshot = null;', 'function snapshotDocument(')}
    ${between('function leaveFixedPreset() {', 'async function showFixedPreset(')}
    return { showPresetSnapshot, leaveFixedPreset, fix: (name) => { fixedPreset = name; } };`;
  const api = new Function('state', ...Object.keys(scope), code)(state, ...Object.values(scope));
  return { ...api, answers, state };
}

test('a picture drawn for an earlier state never replaces the one asked for last', async () => {
  const bench = snapshotBench();
  bench.fix('Onyx');
  const gold = bench.showPresetSnapshot('Onyx');
  const bronze = bench.showPresetSnapshot('Onyx');
  bench.answers[1]({ image: 'bronze' });
  await bronze;
  bench.answers[0]({ image: 'gold' });
  await gold;
  assert.equal(bench.state.text, 'bronze');
});

test('naming a new design puts the draft back in place of a fixed preset', async () => {
  const bench = snapshotBench();
  bench.fix('Onyx');
  const shown = bench.showPresetSnapshot('Onyx');
  bench.answers[0]({ image: 'onyx' });
  await shown;
  bench.leaveFixedPreset();
  assert.equal(bench.state.text, 'draft');
  assert.match(between("$('#pd-name').on('input'", '\n\n'), /leaveFixedPreset\(\)/);
});
