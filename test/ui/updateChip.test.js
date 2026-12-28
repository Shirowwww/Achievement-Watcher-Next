'use strict';

/*
  The wiring of the update chip: every phase has a label and an icon, and the title bar, the window
  and Settings share one state. Layout and paint are test/browser/updateChip.browser.test.js.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const appDir = path.join(__dirname, '..', '..', 'app');
const appJs = fs.readFileSync(path.join(appDir, 'app.js'), 'utf8');
const titleBarJs = fs.readFileSync(path.join(appDir, 'components/titleBar/titleBar.js'), 'utf8');
const settingsJs = fs.readFileSync(path.join(appDir, 'ui/settings.js'), 'utf8');
const updateStatus = require(path.join(appDir, 'util', 'updateStatus.js'));

test('every phase the renderer can show has a label and a distinct icon', () => {
  const fn = appJs.slice(appJs.indexOf('function updateChipPresentation('));
  assert.ok(fn, 'updateChipPresentation must exist');
  const body = fn.slice(0, fn.indexOf('\n}\n'));

  // 'idle' is the one phase that renders nothing; every other one must be handled.
  for (const phase of updateStatus.PHASES.filter((name) => name !== 'idle')) {
    assert.ok(body.includes(`case '${phase}':`), `missing a case for '${phase}'`);
  }
  assert.ok(body.includes('default:'), 'an unknown phase must render nothing rather than an empty chip');

  const icons = [...body.matchAll(/icon: '(fa-[a-z-]+)'/g)].map((match) => match[1]);
  assert.ok(icons.length >= 6, 'each phase carries its own icon');
  // Error must not look like progress.
  assert.ok(icons.includes('fa-exclamation-triangle'));
});

// The app bundles Font Awesome 5: a version 6 name (fa-gear, fa-xmark) has no glyph and drew an
// empty gap in front of every label.
test('every icon the chip can show exists in the bundled Font Awesome', () => {
  const fontAwesome = fs.readFileSync(path.join(appDir, 'resources/css/fontawesome.css'), 'utf8');
  const fn = appJs.slice(appJs.indexOf('function updateChipPresentation('));
  const used = [...fn.slice(0, fn.indexOf('\n}\n')).matchAll(/icon: '(fa-[a-z-]+)'/g), ...titleBarJs.matchAll(/class="fas (fa-[a-z-]+)"/g)].map((match) => match[1]);
  assert.ok(used.length >= 7);
  for (const icon of new Set(used)) assert.ok(fontAwesome.includes(`.${icon}:before`), `${icon} has no glyph in fontawesome.css`);
});

test('Cancel asks the main process to stop the download', () => {
  assert.match(titleBarJs, /invoke\('cancel-update-download'\)/);
});

test('the chip markup is applied by the shared view, which a real engine can drive', () => {
  // Layout and paint are what can go wrong here, and neither is observable from source; see
  // test/browser/updateChip.browser.test.js.
  assert.match(appJs, /applyUpdateChip\(chip, view \? state : null, view, t\('cancel'/);
  assert.ok(fs.existsSync(path.join(appDir, 'util/updateChipView.js')));
});

test('Cancel is reachable from the keyboard', () => {
  // It is the only way to stop a download that was started by mistake, so it cannot be mouse-only.
  assert.match(titleBarJs, /id="update-cancel" role="button" tabindex="0"/);
  assert.match(titleBarJs, /addEventListener\('keydown', this\.onCancelUpdate\)/);
  assert.match(titleBarJs, /event\.key !== 'Enter' && event\.key !== ' '/);
  assert.match(titleBarJs, /removeEventListener\('keydown', this\.onCancelUpdate\)/);
});

test('a window opened mid-download asks for the state instead of waiting for the next event', () => {
  assert.match(appJs, /ipcRenderer\s*\.invoke\('get-update-status'\)/);
  assert.match(appJs, /ipcRenderer\.on\('update-status'/);
  // Settings shows the same state, from the same source.
  assert.match(settingsJs, /ipcRenderer\.on\('update-status'/);
  assert.match(settingsJs, /ipcRenderer\.invoke\('get-update-status'\)/);
});

test('the Settings labels handle every phase, so a finished download cannot stay on screen', () => {
  // A 504 on the releases feed left "downloading update 0%" in the Settings footer for good: the
  // renderer only had branches for the live phases, so returning to idle painted nothing at all.
  const fn = settingsJs.slice(settingsJs.indexOf('function settingsUpdateStatusView('));
  assert.ok(fn, 'settingsUpdateStatusView must exist');
  const body = fn.slice(0, fn.indexOf('\n    }\n'));
  for (const phase of ['downloading', 'installing', 'ready', 'held', 'error']) {
    assert.ok(body.includes(`case '${phase}':`), `missing a case for '${phase}'`);
  }
  assert.ok(body.includes('default:'), 'idle and the transient phases must resolve to no label');
  for (const label of [...body.matchAll(/text: ([^,\n]+)/g)].map((match) => match[1].trim())) {
    assert.match(label, /^t\(/, `label ${label} bypasses the locale layer`);
  }
  // Painting must clear, not just overwrite: an empty view has to blank the labels.
  assert.match(settingsJs, /labels\.text\(view \? view\.text : ''\)/);
});

test('a manual check hands the Settings labels back instead of restoring what it found', () => {
  assert.match(settingsJs, /manualCheckOwnsLabels = true;/);
  assert.match(settingsJs, /manualCheckOwnsLabels = false;\s*renderSettingsUpdateStatus\(\);/);
});

test('an error clears itself instead of sitting in the title bar until the next check', () => {
  assert.match(appJs, /const UPDATE_ERROR_VISIBLE_MS = \d+;/);
  const visible = Number(/const UPDATE_ERROR_VISIBLE_MS = (\d+);/.exec(appJs)[1]);
  assert.ok(visible >= 5000 && visible <= 60000, `an error must stay long enough to read and no longer (got ${visible}ms)`);
  assert.match(appJs, /if \(state\.phase === 'error'\) \{[\s\S]*renderUpdateStatus\(null\)/);
});

test('a language change repaints the chip from the last known state', () => {
  // The chip is only pushed on an updater event, so switching language mid-download would otherwise
  // leave the old language on screen until the next percent.
  assert.match(appJs, /document\.addEventListener\('locale-labels-changed', \(\) => \{\n[^\n]*renderWatchdogStatus\(lastWatchdogState\);\n[^\n]*renderUpdateStatus\(lastUpdateStatus\)/);
});

test('the chip never renders a raw string the locale layer has not seen', () => {
  const fn = appJs.slice(appJs.indexOf('function updateChipPresentation('));
  const body = fn.slice(0, fn.indexOf('\n}\n'));
  const labels = [...body.matchAll(/label: ([^,\n]+)/g)].map((match) => match[1].trim());
  assert.ok(labels.length > 0);
  for (const label of labels) assert.match(label, /^t\(/, `label ${label} bypasses the locale layer`);
});

test('the chip, Settings and the update window agree once the download is in or has failed', () => {
  const chip = appJs.slice(appJs.indexOf('function updateChipPresentation('));
  const settings = settingsJs.slice(settingsJs.indexOf('function settingsUpdateStatusView('));
  for (const body of [chip.slice(0, chip.indexOf('\n}\n')), settings.slice(0, settings.indexOf('\n    }\n'))]) {
    // Not "100 %" with a cancel button while the signature is being checked.
    assert.match(body, /percent >= 100\) return \{[^}]*t\('update-verifying-title'/);
    // A failed download is not a failed check.
    assert.match(body, /if \(state\.version\) (?:\{\s*)?return \{[^}]*t\('update-failed-title'/);
  }
});
