'use strict';

/*
  A steps set is text somebody else wrote, listed publicly and read in the visitor's browser.
  app/util/stepsPackage.js validates the set itself (test/util/stepsPackage.test.js); this covers
  the layer the gallery adds: the committed listing, the page's submission panel and how it draws.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const root = path.join(__dirname, '..', '..');
const { parse } = require(path.join(root, 'app', 'node_modules', 'node-html-parser'));
const { collect, serialize, gameFiles, COMMUNITY, INDEX, GAMES, EXTENSION } = require(path.join(root, 'tools', 'gallery', 'build-steps.js'));
const { readStepsPackage, IMAGE_HOSTS } = require(path.join(root, 'app', 'util', 'stepsPackage.js'));

const PAGE = path.join(root, 'docs', 'gallery', 'steps', 'index.html');
const SCRIPT = path.join(root, 'docs', 'assets', 'js', 'steps-gallery.js');
const UPLOAD_SCRIPT = path.join(root, 'docs', 'assets', 'js', 'steps-upload.js');

test('the committed listing is what the folder produces', () => {
  const { records, sets, problems } = collect();
  assert.deepEqual(problems, []);
  assert.equal(fs.readFileSync(INDEX, 'utf8'), serialize(records, sets), 'run: node tools/gallery/build-steps.js');
  for (const [name, text] of gameFiles(records, sets).files) {
    assert.equal(fs.readFileSync(path.join(GAMES, name), 'utf8'), text, `games/${name}: run node tools/gallery/build-steps.js`);
  }
});

test('every listed set is one the app would import', () => {
  for (const record of collect().records) {
    const read = readStepsPackage(fs.readFileSync(path.join(COMMUNITY, `${record.slug}${EXTENSION}`)));
    assert.equal(read.ok, true, `${record.slug}: ${read.error}`);
    assert.deepEqual(record.game, read.game);
    assert.equal(record.achievements, read.achievements);
    assert.equal(record.steps, read.steps);
  }
});

test('the page asks for one steps file and three short fields, the name required', () => {
  const document = parse(fs.readFileSync(PAGE, 'utf8'));
  const panel = document.querySelector('[data-gallery-upload]');
  assert.ok(panel, 'the page has no submission panel');

  const inputs = panel.querySelectorAll('input, textarea, select');
  const file = inputs.filter((input) => input.getAttribute('type') === 'file');
  assert.equal(file.length, 1);
  assert.ok(file[0].getAttribute('accept').includes('.json'));

  const typed = inputs.filter((input) => input.getAttribute('type') !== 'file');
  assert.equal(typed.length, 3);
  for (const input of typed) {
    assert.ok(Number(input.getAttribute('maxlength')) > 0, 'a free text field needs a length limit');
    assert.equal(input.hasAttribute('required'), input.hasAttribute('data-upload-name'));
  }
});

test('the page reaches the service only through its data attribute, and falls back to the listing', () => {
  const document = parse(fs.readFileSync(PAGE, 'utf8'));
  const host = document.querySelector('[data-steps-gallery]');
  assert.ok(host, 'the page has no steps gallery');
  assert.match(host.getAttribute('data-gallery-api'), /^https:\/\/[a-z0-9.-]+$/);

  const script = fs.readFileSync(SCRIPT, 'utf8');
  assert.ok(script.includes("'index.json'"), 'the page must fall back to the committed listing');
  assert.ok(script.includes('/api/steps'));
});

// Every word on a card or in the reader was typed by a stranger: it is set as text, never as markup.
test('the steps page scripts never write markup', () => {
  for (const file of [SCRIPT, UPLOAD_SCRIPT]) {
    assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /\.innerHTML\s*=|\.outerHTML\s*=|insertAdjacentHTML|document\.write/, path.basename(file));
  }
});

// A picture shows on the page only from a host the app's reader keeps: the two lists are one.
test('the page trusts the same picture hosts as the app reader', () => {
  const script = fs.readFileSync(SCRIPT, 'utf8');
  const block = /var IMAGE_HOSTS = \[([^\]]*)\]/.exec(script);
  assert.ok(block, 'steps-gallery.js lists its picture hosts');
  const hosts = [...block[1].matchAll(/'([^']+)'/g)].map((match) => match[1]);
  assert.deepEqual(hosts, [...IMAGE_HOSTS]);
});

// The import link names a set by its slug: no address from the page reaches the app.
test('the import link carries only a checked slug and an achievement id', () => {
  const script = fs.readFileSync(SCRIPT, 'utf8');
  assert.match(script, /APP_SCHEME \+ 'steps\/' \+ version\.slug \+ '\/' \+ encodeURIComponent\(version\.achievement\)/);
  assert.match(script, /if \(SLUG_RE\.test\(version\.slug\)\) \{\s*var importLink/);
});
