'use strict';

const assert = require('node:assert/strict');
// app.js and the ui/*.js scripts share one global scope, so the renderer's source is all of them.
const { rendererSource } = require('../helpers/rendererSource.js');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.join(__dirname, '..', '..');

test('onboarding exposes every source switch from Settings', () => {
  const html = fs.readFileSync(path.join(root, 'app', 'view', 'app.html'), 'utf8');
  const settingsBlock = (html.match(/<ul id="options-source[^"]*" class="source-list">[\s\S]*?<\/ul>/g) || []).join('\n');
  // Data options (util/dataOptions.js) sit among the sources but add no games: onboarding skips them.
  const dataOptions = Object.keys(require('../../app/util/dataOptions.js').DEFAULTS);
  const settingsSources = [...settingsBlock.matchAll(/id="option_([^"]+)"/g)]
    .map((match) => match[1])
    .filter((key) => !dataOptions.includes(`achievement_source.${key}`))
    .sort();
  const onboardingSources = [...html.matchAll(/id="onboard-src-([^"-]+)"/g)].map((match) => match[1]).sort();

  assert.ok(settingsSources.length > 9, 'the test must cover the complete current source list');
  assert.deepEqual(onboardingSources, settingsSources, 'a Settings source is missing from onboarding');

  const onboarding = fs.readFileSync(path.join(root, 'app', 'ui', 'onboarding.js'), 'utf8');
  const sourceRows = onboarding.match(/const SOURCE_ROWS = \[[\s\S]*?\n  \];/)?.[0] || '';
  const wiredSources = [...sourceRows.matchAll(/key: '([^']+)'/g)].map((match) => match[1]).sort();
  assert.deepEqual(wiredSources, settingsSources, 'a visible source is not loaded and saved');
});

test('a notification preview uses one transport', () => {
  const ui = fs.readFileSync(path.join(root, 'app', 'ui', 'settings.js'), 'utf8');
  assert.match(ui, /if \(mode === 'toast'\) await runNotificationTest/);
  assert.doesNotMatch(ui, /mode === 'toast' \|\| mode === 'both'\) runNotificationTest/);
});

test('automatic scanning is reviewable and never injects Desktop or whole-drive roots', () => {
  const achievements = fs.readFileSync(path.join(root, 'app', 'parser', 'achievements.js'), 'utf8');
  const userDirs = fs.readFileSync(path.join(root, 'app', 'parser', 'userDir.js'), 'utf8');
  const rootBlock = achievements.match(/async function goldbergScanRoots[\s\S]*?return roots;\n}/)?.[0] || '';
  assert.doesNotMatch(rootBlock, /libraryDirs\.find/);
  assert.doesNotMatch(rootBlock, /Desktop/);
  assert.doesNotMatch(userDirs, /listDrive\s*\(/);
  assert.match(userDirs, /discoverLibraryRoots\(\)/);
});

test('a scan fills missing artwork through the fallback that keeps existing assets', () => {
  const parser = fs.readFileSync(path.join(root, 'app', 'parser', 'achievements.js'), 'utf8');
  assert.match(parser, /game\.img = fillArt\(game\.img, fallback, appid\.data\.type\)/);
});

test('the alternate-cover picker resolves and shows the actual current cover', () => {
  const app = rendererSource();
  assert.match(app, /const currentUrl = overrideUrl \|\| defaultUrl;/);
  assert.match(app, /addResolvedTile\(currentUrl, t\('currentCover'/);
  // Offline, Current and Default fall back to the picture the tile is already painted with.
  assert.match(app, /const preview = \(await resolvePreview\(url\)\) \|\| paintedCover\(\);/);
});

// A <small> may not carry aria-label on its own (axe aria-prohibited-attr): the icon badge is named
// as an image, so screen readers announce "Manual" or "Smart Find" for each folder.
test('the folder provenance badge is a named image', () => {
  const settingsUi = fs.readFileSync(path.join(root, 'app', 'ui', 'settings.js'), 'utf8');
  const onboarding = fs.readFileSync(path.join(root, 'app', 'ui', 'onboarding.js'), 'utf8');
  for (const source of [settingsUi, onboarding]) {
    const badge = source.match(/const origin = \$\('<small>'\)[\s\S]*?\.append\(/)?.[0] || '';
    assert.match(badge, /\.attr\('role', 'img'\)/);
    assert.match(badge, /\.attr\('aria-label'/);
  }
});

test('initial config generation is gated to games without an existing fix', () => {
  const parser = fs.readFileSync(path.join(root, 'app', 'parser', 'achievements.js'), 'utf8');
  const settingsUi = fs.readFileSync(path.join(root, 'app', 'ui', 'settings.js'), 'utf8');
  const app = rendererSource();
  assert.match(parser, /onlyIfUnconfigured:\s*true/);
  assert.match(settingsUi, /emulatorFixEligibility\.inspect/);
  assert.match(app, /initialGbeEligibility\.eligible/);
});
