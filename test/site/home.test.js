'use strict';

// The home page states numbers, a theme list, a version and a download address. Each used to be typed
// into the markup where it was needed, and each drifted: "Thirteen" themes beside ten chips, "8 source
// families" after a ninth was added, an installer named without its version. These tests tie them to
// where the truth is - the app, the release data - so a change in one place fails here instead of
// shipping quietly.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

const root = path.join(__dirname, '..', '..');
const DOCS = path.join(root, 'docs');
const { parse } = require(path.join(root, 'app', 'node_modules', 'node-html-parser'));
const homeData = require(path.join(root, 'tools', 'site', 'home-data.js'));
const releaseData = require(path.join(root, 'tools', 'site', 'release-data.js'));
const { allStrings } = require(path.join(root, 'tools', 'site', 'extract-strings.js'));

const html = fs.readFileSync(path.join(DOCS, 'index.html'), 'utf8');
const page = parse(html);
const release = JSON.parse(fs.readFileSync(path.join(DOCS, 'data', 'release.json'), 'utf8'));

test('the theme chips are what the app says', () => {
  assert.equal(homeData.render(html), html, 'docs/index.html is out of date with the app; run node tools/site/home-data.js');

  const { BUILTIN_COLORS } = require(path.join(root, 'app', 'util', 'themeLayers.js'));
  const chips = page.querySelectorAll('[data-theme-tabs] [data-theme]').map((chip) => chip.getAttribute('data-theme'));
  assert.deepEqual([...chips].sort(), Object.keys(BUILTIN_COLORS).sort(), 'a built-in theme has no chip, or a chip has no theme');
});

// The wall plays a popup per icon, written in assets/js/wall.js and translated in one array per
// language: a card added on one side only would put the wrong words on every popup after it.
test('every popup of the wall is translated in every language', () => {
  const source = fs.readFileSync(path.join(DOCS, 'assets', 'js', 'wall.js'), 'utf8');
  const cards = vm.runInNewContext(source.match(/var CARDS = (\[[\s\S]*?\n  \]);/)[1]);
  const folder = path.join(DOCS, 'assets', 'i18n', 'wall');
  const languages = (dir) => fs.readdirSync(dir).filter((name) => name.endsWith('.json')).sort();
  assert.deepEqual(languages(folder), languages(path.dirname(folder)).filter((name) => name !== 'languages.json'));

  for (const file of languages(folder)) {
    const said = JSON.parse(fs.readFileSync(path.join(folder, file), 'utf8'));
    assert.equal(said.length, cards.length, `${file} does not have one entry per card`);
    said.forEach((entry, index) => {
      assert.equal(entry.length, 2, `${file}, entry ${index}`);
      for (const text of entry) assert.ok(typeof text === 'string' && text.trim(), `${file}, entry ${index} ("${cards[index][0]}") is empty`);
    });
  }
});

test('every theme has a line saying what it is, and a translation of it', () => {
  const notes = new Map(page.querySelectorAll('[data-theme-notes] [data-theme]').map((node) => [node.getAttribute('data-theme'), node.getAttribute('data-i18n')]));
  const keys = allStrings();
  for (const chip of page.querySelectorAll('[data-theme-tabs] [data-theme]')) {
    const slug = chip.getAttribute('data-theme');
    assert.ok(notes.has(slug), `no description for the "${slug}" theme`);
    assert.ok(keys.has(notes.get(slug)), `the note of "${slug}" is not a translatable string`);
  }

  // The prose carries no count that the chips could disagree with.
  assert.doesNotMatch(page.querySelector('[data-i18n="custom.lead"]').text, /\b(?:thirteen|twelve|ten|13|12|10)\b/i);
});

test('each picker is a tab list with a panel it controls', () => {
  for (const list of page.querySelectorAll('[role="tablist"]')) {
    const tabs = list.querySelectorAll('[role="tab"]');
    assert.ok(tabs.length > 1);
    assert.equal(tabs.filter((tab) => tab.getAttribute('aria-selected') === 'true').length, 1, 'exactly one tab is selected');
    assert.equal(tabs.filter((tab) => tab.getAttribute('tabindex') === '0').length, 1, 'exactly one tab is in the tab order');

    for (const tab of tabs) {
      const panel = page.querySelector(`#${tab.getAttribute('aria-controls')}`);
      assert.ok(panel, `a tab controls "${tab.getAttribute('aria-controls')}", which is not on the page`);
      assert.equal(panel.getAttribute('role'), 'tabpanel');
    }
  }
});

test('the home page says RetroAchievements where it says what it reads', () => {
  const description = page.querySelector('meta[name="description"]').getAttribute('content');
  assert.match(description, /RetroAchievements/);
  assert.match(page.querySelector('[data-i18n="hero.sub"]').text, /RetroAchievements/);
  assert.match(JSON.parse(page.querySelector('script[type="application/ld+json"]').text).description, /RetroAchievements/);
  assert.ok(page.querySelector('.source-mark[data-mark="retro"]'), 'the sources grid has no RetroAchievements tile');
});

test('the structured data names the version, the price and the author', () => {
  const application = JSON.parse(page.querySelector('script[type="application/ld+json"]').text);
  assert.equal(application.softwareVersion, release.version, 'softwareVersion is not the release in docs/data/release.json');
  assert.equal(application.offers['@type'], 'Offer');
  assert.equal(application.offers.price, '0');
  assert.ok(application.offers.priceCurrency);
  assert.equal(application.author.name, 'Shirowwww');
});

test('the download buttons lead to the installer once the release is known', () => {
  const buttons = page.querySelectorAll('[data-installer]');
  assert.ok(buttons.length >= 3, 'the hero, the header and the install section each offer the installer');
  for (const button of buttons) assert.match(button.getAttribute('href'), /github\.com\/Shirowwww\/Achievement-Watcher-Next\/releases\/latest$/, 'the fallback is the releases page');

  assert.match(release.installer, /^Achievement\.Watcher\.Setup\.\d+\.\d+\.\d+.*\.exe$/);
  assert.match(release.sha256, /^[0-9a-f]{64}$/);
  assert.deepEqual(releaseData.mismatches(release), [], 'a page quotes another release than docs/data/release.json');

  // The install step names the file with its version, and the portable archive is mentioned.
  const step = page.querySelector('[data-i18n="install.step1Body"]').text;
  assert.match(step, /Achievement\.Watcher\.Setup\.<version>\.exe/);
  assert.match(step, /Portable/);
});

// 3.12.6 shipped with the nine translated FAQ and troubleshooting guides still quoting 3.12.5: the
// release tool only knew the English files. Any hand-written page that links a scan is now its job.
test('every page that links a VirusTotal report is kept in step by the release tool', () => {
  const quoted = new Set(releaseData.quoting().map((entry) => path.relative(root, entry.file).replace(/\\/g, '/')));
  // Search indexes and the FAQ's structured data are generated from the guides after the rewrite.
  const generated = /^docs\/(data\/|_includes\/faq-jsonld\.html$)/;
  const linking = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(md|html|json|yml)$/.test(entry.name) && fs.readFileSync(full, 'utf8').includes('virustotal.com/gui/file/')) linking.push(path.relative(root, full).replace(/\\/g, '/'));
    }
  };
  walk(DOCS);
  if (fs.readFileSync(path.join(root, 'README.md'), 'utf8').includes('virustotal.com/gui/file/')) linking.push('README.md');
  const missed = linking.filter((file) => !generated.test(file) && !quoted.has(file));
  assert.deepEqual(missed, [], 'these pages quote a scan that node tools/site/release-data.js never rewrites');
});

test('the pages declare a locale and a theme colour', () => {
  for (const file of ['index.html', path.join('gallery', 'index.html'), path.join('gallery', 'themes', 'index.html')]) {
    const document = parse(fs.readFileSync(path.join(DOCS, file), 'utf8'));
    assert.equal(document.querySelector('meta[property="og:locale"]').getAttribute('content'), 'en_US', file);
    const colours = document.querySelectorAll('meta[name="theme-color"]');
    assert.equal(colours.length, 2, `${file} needs a theme colour for light and one for dark`);
    for (const colour of colours) assert.match(colour.getAttribute('content'), /^#[0-9a-f]{6}$/i);
  }
});

test('the home page has one h1 and every image is sized', () => {
  assert.equal(page.querySelectorAll('h1').length, 1);
  for (const image of page.querySelectorAll('img')) {
    assert.ok(image.getAttribute('width') && image.getAttribute('height'), `${image.getAttribute('src')} has no width and height, so the page shifts as it loads`);
    assert.ok(fs.existsSync(path.join(DOCS, image.getAttribute('src'))), `${image.getAttribute('src')} is not there`);
  }
});

test('each extra is one link, to a section that exists', () => {
  const extras = page.querySelectorAll('.extra');
  assert.ok(extras.length >= 6, 'the list lost an entry');

  for (const extra of extras) {
    const links = extra.querySelectorAll('a');
    assert.equal(links.length, 1, 'an entry has more than one link, or none');
    assert.equal(extra.querySelector('img').getAttribute('alt'), '', 'the icon is described by the heading under it');

    const [file, anchor] = links[0].getAttribute('href').split('#');
    const target = path.join(DOCS, file.replace(/\.html$/, '.md'));
    assert.ok(fs.existsSync(target), `${file} is not a guide`);
    if (anchor) {
      const heading = fs
        .readFileSync(target, 'utf8')
        .split('\n')
        .filter((line) => /^#{1,4} /.test(line))
        .map((line) => line.replace(/^#+ /, '').toLowerCase().replace(/[^a-z0-9 -]/g, '').trim().replace(/ +/g, '-'));
      assert.ok(heading.includes(anchor), `${file} has no heading for #${anchor}`);
    }
  }
});
