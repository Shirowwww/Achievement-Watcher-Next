'use strict';

/*
  The Settings surface is intentionally a small user-facing front end over the shared repair
  transaction. Architecture selection, filenames and emulator configuration stay in the installer;
  this card may verify the integrated package and run the same repair for detected games.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const appDir = path.join(__dirname, '..', '..', 'app');
const htmlParser = require(path.join(appDir, 'node_modules', 'node-html-parser'));
const document = htmlParser.parse(fs.readFileSync(path.join(appDir, 'view', 'app.html'), 'utf8'));
const { rendererSource } = require('../helpers/rendererSource.js');
// app.js and the ui/*.js scripts share one global scope, so the renderer's source is all of them.
const appSource = rendererSource();
const settingsSource = fs.readFileSync(path.join(appDir, 'ui', 'settings.js'), 'utf8');
const loaderSource = fs.readFileSync(path.join(appDir, 'locale', 'loader.js'), 'utf8');
const cssSource = fs.readFileSync(path.join(appDir, 'resources', 'css', 'app.css'), 'utf8');

test('Uplay R2 has its own focused emulator settings view', () => {
  const nav = document.querySelector('#settingNav li[data-view="uplay"]');
  const view = document.querySelector('#settings .content[data-view="uplay"]');
  const steamView = document.querySelector('#settings .content[data-view="emulator"]');
  const card = view && view.querySelector('#uplay-r2-settings');
  assert.ok(nav, 'Uplay R2 has a dedicated navigation item beside Steam / GBE Fork');
  assert.ok(card, 'the Uplay R2 controls belong to that view');
  assert.ok(card.querySelector('#uplay-r2-package-status[role="status"]'));
  assert.ok(card.querySelector('#verify-uplay-r2-package'));
  assert.ok(card.querySelector('#import-uplay-r2-loaders'));
  assert.ok(card.querySelector('#restore-uplay-r2-loaders'));
  assert.ok(card.querySelector('#repair-all-uplay-r2'));
  assert.ok(card.querySelector('#uplay-r2-settings-result[aria-live="polite"]'));
  assert.doesNotMatch(steamView.textContent, /Uplay R2/i, 'Steam / GBE Fork keeps its own terminology');
});

test('Uplay settings expose repair controls and the diagnostic log, and no emulator internals', () => {
  const card = document.querySelector('#uplay-r2-settings');
  const view = document.querySelector('#settings .content[data-view="uplay"]');
  const selects = view.querySelectorAll('select');
  /*
    Three, and only three. The repair toggle, the loader's diagnostic log - the log is the only
    record of which objective a game asked to unlock, which is what Diagnose reads to explain a setup
    that validates and still records nothing, so it is a switch a user needs - and the opt-in for the
    achievement proxy, which changes game files the fix never touches. Everything else about
    the loader stays out: save paths, key prefixes, INI names and architectures are decisions AW Next
    makes from the install, never questions to put to somebody.
  */
  assert.deepEqual(selects.map((select) => select.getAttribute('id')), [
    'option_autoApplyNewGamesUplay',
    'option_uplayLogging',
    'option_uplayProxy',
  ]);
  assert.equal(view.querySelector('#uplay-r2-advanced'), null);
  assert.equal(view.querySelector('#options-uplay-ini'), null);
  assert.equal(view.querySelector('#uplay-r2-username'), null);
  assert.equal(view.querySelector('.uplay-r2-source-row'), null);
  assert.equal(view.querySelector('#open-uplay-r2-source'), null);
  assert.equal(view.querySelector('#open-uplay-r2-code'), null);
  assert.doesNotMatch(view.textContent, /Steam|INI/i);
  assert.doesNotMatch(appSource, /open-uplay-r2-(?:source|code)/);
  assert.doesNotMatch(card.textContent, /AchSave|AchKey|upc_r2\.ini|uplay_r2\.ini|x86|x64/i);
  assert.match(settingsSource, /#option_autoApplyNewGames, #option_autoApplyNewGamesUplay/);
  assert.match(settingsSource, /\.not\(this\)\.val\(value\)/, 'both views stay synchronized');
  assert.match(loaderSource, /bindEmuRow\('option_autoApplyNewGamesUplay', emu\.autoApply\)/);
  assert.match(loaderSource, /option_autoApplyNewGamesUplay.*closest\('li'\)/s, 'the Uplay help uses Uplay-specific copy');
  // The log switch has to be locale-bound and has to be saved, or it reverts on the next open.
  assert.match(loaderSource, /bindEmuRow\('option_uplayLogging', emu\.uplay && emu\.uplay\.logging\)/);
  assert.match(settingsSource, /#options-uplay \.right/, 'the Uplay list must be collected when settings are saved');
  assert.match(settingsSource, /option_autoApplyNewGamesUplay'\) return;/, 'the mirrored select must not invent a config key');
});

test('Uplay-specific styling follows theme and semantic variables', () => {
  const block = cssSource.slice(cssSource.indexOf('#settings .uplay-r2-settings-body'));
  const rules = block.slice(0, block.indexOf('/* Emulator group headers'));
  assert.doesNotMatch(rules, /#[0-9a-f]{3,8}|rgba?\(|\bwhite\b(?!-space)|\bblack\b/i);
  // The status pill is a shared chip: its state colours come from the semantic tokens there.
  assert.match(cssSource, /#settings \.uplay-r2-status\)\[data-state='ready'\] \{\s*--chip-state: var\(--success\);/);
  assert.match(cssSource, /#settings \.uplay-r2-status\[data-state='error'\]\) \{\s*--chip-state: var\(--danger\);/);
});

test('the integrated package reads status, then explanation, then buttons', () => {
  const block = cssSource.slice(cssSource.indexOf('#settings .uplay-r2-package-row {'));
  const rule = (selector) => {
    const start = block.indexOf(`${selector} {`);
    assert.ok(start >= 0, `${selector} has no rule`);
    return block.slice(start, block.indexOf('}', start));
  };
  assert.match(rule('#settings .uplay-r2-package-row'), /grid-template-columns: minmax\(0, 1fr\)/);
  assert.match(rule('#settings .uplay-r2-package-row .help'), /grid-row: 2/);
  assert.match(rule('#settings .uplay-r2-package-row > .right'), /grid-row: 3/);
});

test('opening the emulator tab automatically verifies the integrated package', () => {
  const settingsBlock = appSource.slice(appSource.indexOf('let uplayPackageCheck'));
  assert.match(settingsBlock, /ensureBundledEmulatorDlls\s*\(/);
  assert.match(settingsBlock, /#settingNav li\[data-view='uplay'\]/);
  assert.match(settingsBlock, /verifyUplayPackage\(\)/);
  assert.match(settingsBlock, /if \(!cache\.complete\)/, 'the status cannot become ready for a partial package');
});

test('the targeted batch only selects detected Uplay games and delegates to the shared repair', () => {
  const handler = appSource.slice(appSource.indexOf("$('#repair-all-uplay-r2').on('click'"));
  const body = handler.slice(0, handler.indexOf("// Settings → Advanced"));
  assert.match(body, /fs\.existsSync\(game\.gameDir\)/);
  assert.match(body, /uplayR2\.isUplayR2Game\(game, game\.appid\)/);
  assert.match(body, /await verifyUplayPackage\(\)/, 'repair refuses to start with an invalid package');
  assert.match(body, /showMessageBox/, 'a batch write requires explicit confirmation');
  assert.match(body, /applyUplayR2Repair\s*\(\{/);
  assert.match(body, /interactive: false/);
  assert.match(body, /summary\.changed/, 'idempotent no-op repairs are reported separately');
});

test('re-applying an existing Uplay fix asks first, interpolates the single-game count, and reports the repair', () => {
  const repair = appSource.slice(
    appSource.indexOf('async function applyUplayR2Repair'),
    appSource.indexOf('// Show a progress cursor')
  );
  assert.match(repair, /hasExistingUplayFix/);
  assert.match(repair, /reapply-gbe-message/);
  assert.match(repair, /reapplyConfirmed/);
  assert.match(repair, /count: 1/);
  assert.match(repair, /if \(interactive && !reapplyConfirmed\)/);
  assert.match(repair, /t\('emulator-fix-applied'/);
});

test('unmapped Uplay games use a validated, persistent Steam mapping fallback', () => {
  const selector = appSource.slice(
    appSource.indexOf('async function selectUplayR2SteamMapping'),
    appSource.indexOf('async function replaceUplayR2SteamMapping')
  );
  assert.match(selector, /findSteamAppidHints\(gameDir\)/, 'local appid markers are offered only as confirmation hints');
  assert.match(selector, /findAppidCandidatesByName/, 'the fallback offers ranked Steam catalog candidates');
  assert.match(selector, /showMessageBoxSync/, 'the user must explicitly choose a candidate');

  const replacement = appSource.slice(
    appSource.indexOf('async function replaceUplayR2SteamMapping'),
    appSource.indexOf('async function applyUplayR2Repair')
  );
  assert.ok(
    replacement.indexOf('derivePrefixedIds') < replacement.indexOf('saveSteamMappingOverride'),
    'a replacement is persisted only after its Steam achievement convention is validated'
  );

  const repair = appSource.slice(
    appSource.indexOf('async function applyUplayR2Repair'),
    appSource.indexOf('// Show a progress cursor')
  );
  assert.ok(
    repair.indexOf('resolveGameIdentity') < repair.indexOf('selectUplayR2SteamMapping'),
    'the already-resolved Ubisoft→Steam identity is consumed before offering the manual fallback'
  );
  assert.match(repair, /if \(!mapping && interactive\) mapping = await selectUplayR2SteamMapping/);
  assert.ok(
    repair.indexOf('repairInstallation') < repair.indexOf('saveSteamMappingOverride'),
    'a newly selected mapping is persisted only after the repair transaction succeeds'
  );
});

test('every visible Uplay settings label is locale-bound', () => {
  for (const id of [
    'uplay-r2-settings-title',
    'uplay-r2-nav-label',
    'uplay-r2-options-title',
    'uplay-r2-options-intro',
    'uplay-r2-auto-title',
    'uplay-r2-package-label',
    'uplay-r2-package-help',
    'uplay-r2-package-status-text',
    'verify-uplay-r2-package-label',
    'import-uplay-r2-loaders-label',
    'restore-uplay-r2-loaders-label',
    'repair-all-uplay-r2-label',
    'repair-all-uplay-r2-row-label',
  ]) {
    assert.match(loaderSource, new RegExp(`#${id}`), `${id} must be bound by locale/loader.js`);
  }
  // The repair sentence is the tab's intro, once: the rows below no longer repeat it.
  assert.equal(loaderSource.split('.text(clear(uplay.repairHelp))').length - 1, 1, 'repairHelp is bound to one element only');
  assert.ok(document.querySelector('#repair-all-uplay-r2-help').hasAttribute('hidden'));
  // The row label already names what is repaired; the button beside it, in a fixed-width action
  // column, gets the short verb instead - the full sentence wrapped onto two lines in every locale.
  assert.match(loaderSource, /#repair-all-uplay-r2-label'\)\.text\(clear\(uplay\.repairConfirm\)\)/);
  assert.match(loaderSource, /#repair-all-uplay-r2-row-label'\)\.text\(clear\(uplay\.repair\)\)/);

  const required = [
    'title', 'packageLabel', 'packageHelp', 'checking', 'ready', 'attention', 'verify',
    'verifySuccess', 'verifyFailure', 'import', 'restore', 'customReady', 'importSuccess', 'importFailure',
    'restoreSuccess', 'repair', 'repairHelp', 'proxyHelp', 'noGames', 'repairConfirm',
    'repairTitle', 'repairConfirmMessage', 'repairing', 'repairResult',
  ];
  for (const file of fs.readdirSync(path.join(appDir, 'locale', 'lang')).filter((name) => name.endsWith('.json'))) {
    const locale = JSON.parse(fs.readFileSync(path.join(appDir, 'locale', 'lang', file), 'utf8'));
    for (const key of required) assert.ok(String(locale.settings.emulator.uplay[key] || '').trim(), `${file}: ${key}`);
  }
});
