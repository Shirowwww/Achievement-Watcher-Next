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

test('the Uplay switches are saved, and the mirrored one invents no config key', () => {
  assert.match(settingsSource, /#options-uplay \.right/, 'the Uplay list must be collected when settings are saved');
  assert.match(settingsSource, /option_autoApplyNewGamesUplay'\) return;/);
  assert.match(settingsSource, /\.not\(this\)\.val\(value\)/, 'both views stay synchronized');
});

test('a partial Uplay package never reads as ready', () => {
  const settingsBlock = appSource.slice(appSource.indexOf('let uplayPackageCheck'));
  assert.match(settingsBlock, /if \(!cache\.complete\)/);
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
});
