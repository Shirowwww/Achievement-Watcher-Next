'use strict';

/*
  Where Game Health lives and how it is wired. The value of these is structural: Game Health has to
  stay inside the per-game tools panel rather than becoming a separate destination, its labels have
  to be bound by id (the panel's i18n has no positional selectors and must not grow any), and the
  repairs that change files have to stay behind a confirmation.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { BUNDLED_LOCALE_COUNT } = require('../helpers/locales.js');

const appDir = path.join(__dirname, '..', '..', 'app');
const htmlParser = require(path.join(appDir, 'node_modules', 'node-html-parser'));
const document = htmlParser.parse(fs.readFileSync(path.join(appDir, 'view', 'app.html'), 'utf8'));
const { rendererSource } = require('../helpers/rendererSource.js');
// app.js and the ui/*.js scripts share one global scope, so the renderer's source is all of them.
const appSource = rendererSource();

test('the path helpers the panel calls by name exist in the shared page scope', () => {
  // Moving isPathInsideDir into a module left the panel calling a name nothing defined: every
  // report of a game with a known executable failed with a ReferenceError.
  const panel = fs.readFileSync(path.join(appDir, 'ui', 'gameHealthPanel.js'), 'utf8');
  for (const helper of ['isPathInsideDir', 'normalizePathKey']) {
    if (!new RegExp(`\\b${helper}\\(`).test(panel)) continue;
    assert.match(appSource, new RegExp(`^function ${helper}\\(`, 'm'), `${helper} is called by the panel but defined nowhere it can reach`);
  }
});

test('Game Health lives inside the per-game tools panel, not in a new destination', () => {
  const panel = document.querySelector('#game-config');
  assert.ok(panel, '#game-config must exist');
  assert.ok(panel.querySelector('#game-health'), 'the health view belongs to the per-game panel');
  assert.ok(panel.querySelector('.content[data-view="health"]'), 'health is a view of the existing panel');
  assert.ok(panel.querySelector('.content[data-view="exe-config"]'), 'the executable view is kept');
  // Nothing else in the app may host a second copy of the report.
  assert.equal(document.querySelectorAll('#game-health').length, 1);
});

test('the panel tabs are labelled by id, so the panel keeps no positional i18n', () => {
  const tabs = document.querySelectorAll('#game-config-tabs button');
  assert.equal(tabs.length, 3);
  assert.deepEqual(
    tabs.map((tab) => tab.getAttribute('data-gc-view')),
    ['health', 'exe-config', 'notifications'],
    'health is the first tab'
  );
  for (const id of ['game-config-tab-health', 'game-config-tab-exe']) {
    assert.ok(document.querySelector(`#${id}`), `${id} must be addressable by id`);
    assert.match(appSource, new RegExp(`\\$\\('#${id}'\\)\\.text\\(t\\(`), `${id} must be translated through t()`);
  }
  assert.ok(document.querySelector('#game-config-tab-notification'));
  assert.match(appSource, /#game-config-tab-notification'\)\.text\(localeText\(/);
});

test('the report shows a state, an explanation, checks and repair actions', () => {
  const health = document.querySelector('#game-health');
  for (const selector of ['.gh-state', '.gh-state-label', '.gh-explanation', '.gh-checks', '.gh-actions']) {
    assert.ok(health.querySelector(selector), `${selector} must exist in the report`);
  }
});

test('every low-level value stays behind the Technical details disclosure', () => {
  const technical = document.querySelector('#game-health .gh-technical');
  assert.ok(technical, 'the technical block must exist');
  assert.equal(technical.tagName, 'DETAILS', 'it must be collapsed by default, not always shown');
  assert.ok(!technical.hasAttribute('open'), 'the simple layer is what opens first');
  assert.ok(technical.querySelector('summary'), 'it must be expandable');
  assert.ok(technical.querySelector('.gh-technical-dump'), 'the raw values need somewhere to render');
  assert.ok(technical.querySelector('.gh-copy'), 'the raw values must be copyable for a bug report');
});

test('opening the per-game panel shows Health first and runs the report', () => {
  const opener = appSource.slice(appSource.indexOf('onConfigButtonClick: async function'));
  const body = opener.slice(0, opener.indexOf('\n  onGameConfigCancelClick'));
  assert.match(body, /setGameConfigView\('health'\)/, 'the panel opens on the health view');
  assert.match(body, /renderGameHealth\(appid\)/, 'the report is built for the game that was clicked');
  assert.match(body, /exeList\.get\(appid\)/, 'the executable view still loads its configuration');
});

test('the state chip stops spinning once the report is painted', () => {
  // The chip ships as a spinner in the markup; a paint that only set the label would leave it
  // spinning forever next to a finished result.
  assert.match(
    document.querySelector('#game-health .gh-state i').getAttribute('class'),
    /fa-spin/,
    'the chip starts as a spinner'
  );
  const paint = appSource.slice(appSource.indexOf('function paintGameHealth'));
  assert.match(paint.slice(0, paint.indexOf('\n}')), /chip\.find\('i'\)\.attr\('class'/, 'painting must replace the spinner icon');

  const checking = appSource.slice(appSource.indexOf('function showGameHealthChecking'));
  assert.match(checking.slice(0, checking.indexOf('\n}\n')), /fa-circle-notch fa-spin/, 'reopening on another game restores the spinner');

  const render = appSource.slice(appSource.indexOf('async function renderGameHealth'));
  const body = render.slice(0, render.indexOf('\n}\n'));
  assert.match(body, /showGameHealthChecking\(\)/, 'and every report starts from that state');
  // The failure path has to leave a readable state too, not a spinner over an error message.
  const failure = body.slice(body.indexOf('} catch'));
  assert.match(failure, /chip\.find\('i'\)\.attr\('class'/, 'a failed report must also stop the spinner');
});

test('Save is hidden on the health view, where it would outrank the actual repair', () => {
  const setter = appSource.slice(appSource.indexOf('function setGameConfigView'));
  const body = setter.slice(0, setter.indexOf('\n}'));
  assert.match(body, /const editing = view === 'exe-config'/, 'the executable view is what enables editing');
  assert.match(body, /#btn-game-config-save'\)\.toggle\(editing\)/, 'the executable form Save must only show on the executable view');
  // Alone on the health view the remaining button dismisses a report, so it must not say "Cancel".
  assert.match(body, /#btn-game-config-cancel'\)\.text\(editing \? t\('cancel'/, 'the dismiss label follows the view');
  assert.match(body, /: t\('close'/, 'the health view closes rather than cancels');
});

test('the report is rebuilt for the game actually being shown', () => {
  const render = appSource.slice(appSource.indexOf('async function renderGameHealth'));
  assert.match(
    render.slice(0, render.indexOf('\n}')),
    /root\.attr\('data-appid'\)\) !== String\(appid\)/,
    'a slow folder walk must not paint its result over a different game'
  );
});

test('both file-changing repairs confirm before writing, and say where the backup goes', () => {
  const runner = appSource.slice(appSource.indexOf('async function runGameHealthAction'));

  // The two GBE steps (#194) share one confirmation, which names the files and the backup folder.
  const confirmFiles = appSource.slice(appSource.indexOf('function ghConfirmFiles('));
  assert.ok(confirmFiles.slice(0, confirmFiles.indexOf('\n}\n')).includes('gh-confirm-repair-detail'));
  for (const [fn, planCall, writeCall] of [
    ['async function ghRewriteAchievementSchema(', 'planSchemaRewrite(', 'rewriteAchievementSchema('],
    ['async function ghCompleteEmulatorSettings(', 'ghSettingsStep.plan(', 'ghSettingsStep.apply('],
  ]) {
    const body = appSource.slice(appSource.indexOf(fn));
    const block = body.slice(0, body.indexOf('\n}\n'));
    const planAt = block.indexOf(planCall);
    const confirmAt = block.indexOf('ghConfirmFiles(');
    assert.ok(planAt >= 0 && confirmAt > planAt, `${fn} plans, then asks`);
    assert.ok(block.indexOf(writeCall) > confirmAt, `${fn} writes only after the user confirms`);
    assert.match(block.slice(confirmAt), /confirmed !== 1\) return false/, `${fn} aborts on cancel`);
  }

  for (const [action, planCall, confirmKey] of [['INSTALL_RUNTIME', 'planRuntimeInstall', 'gh-confirm-runtime-detail']]) {
    const start = runner.indexOf(`gameHealth.ACTION.${action}`);
    assert.ok(start > 0, `${action} must be handled`);
    const block = runner.slice(start, runner.indexOf('\n  if (action ===', start + 1) + 1 || undefined);

    const planAt = block.indexOf(planCall);
    const confirmAt = block.indexOf('showMessageBoxSync');
    const writeAt = block.search(/gameHealthRepair\.(repairAchievementData|installEmulatorRuntime)/);
    assert.ok(planAt >= 0, `${action} must build a plan`);
    assert.ok(confirmAt > planAt, `${action} must describe the change before asking`);
    assert.ok(writeAt > confirmAt, `${action} must not write before the user confirms`);
    assert.ok(block.includes(confirmKey), `${action} must show where the previous files are kept`);
    assert.match(block.slice(confirmAt), /confirmed !== 1\) return false/, `${action} must abort on cancel`);
  }
});

test('the Uplay health action delegates to the same confirmed transaction as the context menu', () => {
  const runner = appSource.slice(appSource.indexOf('async function runGameHealthAction'));
  const start = runner.indexOf('gameHealth.ACTION.REPAIR_UPLAY');
  assert.ok(start > 0, 'Game Health must handle the Uplay repair action');
  const block = runner.slice(start, runner.indexOf('\n  if (action ===', start + 1));
  assert.match(block, /applyUplayR2Repair\(/);

  const shared = appSource.slice(appSource.indexOf('async function applyUplayR2Repair'), appSource.indexOf('// Show a progress cursor'));
  const confirmAt = shared.indexOf('showMessageBoxSync');
  const writeAt = shared.indexOf('repairInstallation');
  assert.ok(confirmAt >= 0 && writeAt > confirmAt, 'the shared Uplay transaction confirms before writing');
  assert.match(shared.slice(confirmAt, writeAt), /backed up before being overwritten/);
});

/*
  gameHealthActionLabel's `default:` returns the test-notification label, so an action added without
  a case of its own does not fail - it renders a button that says something else entirely, and the
  wrong button is worse than a missing one. Enumerate rather than trust.
*/
test('every action a check can offer has a label of its own', () => {
  const { ACTION } = require('../../app/util/gameHealth.js');
  const labeller = appSource.slice(appSource.indexOf('function gameHealthActionLabel'), appSource.indexOf('const GAME_HEALTH_ICON'));
  for (const [name, value] of Object.entries(ACTION)) {
    // The one legitimate exception: the default branch IS the test-notification label.
    if (name === 'TEST_NOTIFICATION') continue;
    assert.ok(
      labeller.includes(`gameHealth.ACTION.${name}`),
      `ACTION.${name} ("${value}") has no case, so it would render as the test-notification button`
    );
  }
});

test('Game Health shows the resolved Steam identity and keeps the fallback reachable', () => {
  const valueRenderer = appSource.slice(
    appSource.indexOf('function gameHealthCheckValue'),
    appSource.indexOf('function gameHealthActionLabel')
  );
  assert.match(valueRenderer, /case 'uplay'/);
  assert.match(valueRenderer, /p\.steamAppid/);
  assert.match(valueRenderer, /diagnosis-steam-appid/);

  const actionRunner = appSource.slice(appSource.indexOf('async function runGameHealthAction'));
  const uplayAction = actionRunner.slice(
    actionRunner.indexOf('gameHealth.ACTION.REPAIR_UPLAY'),
    actionRunner.indexOf('gameHealth.ACTION.REPAIR_DATA')
  );
  assert.match(uplayAction, /applyUplayR2Repair\(/, 'the button reaches automatic resolution and then the manual fallback');
});

/*
  Installing the runtime from Game Health replaced Valve's dll with only a .bak beside it (#153), so
  "Restore latest GBE/Goldberg backup" had nothing to offer. It takes the right-click fix's restore
  point, before the first write: the loader markers a switch sets aside included.
*/
test('the runtime install takes the same restore point as the right-click fix, before writing', () => {
  const runner = appSource.slice(appSource.indexOf('if (action === gameHealth.ACTION.INSTALL_RUNTIME || action === gameHealth.ACTION.SWITCH_RUNTIME) {'));
  const block = runner.slice(0, runner.indexOf('\n  return false;\n}'));
  const confirmAt = block.indexOf('confirmed !== 1) return false');
  const backupAt = block.search(/createAutomaticGbeBackup\(\{/);
  assert.ok(backupAt > confirmAt, 'nothing is copied aside for a repair the user cancelled');
  assert.ok(backupAt < block.indexOf('disableLoaderMarkers('), 'the restore point comes before the loader files are renamed');
  assert.ok(backupAt < block.indexOf('gameHealthRepair.installEmulatorRuntime('), 'and before the dll is replaced');
  assert.match(appSource, /^function createAutomaticGbeBackup\(/m, 'one shared restore point for both entry points');
});

test('the repairs delegate to the parsers that own the backup behaviour', () => {
  // A repair that started writing files itself would bypass .aw-backups / .bak entirely.
  const repairSource = fs.readFileSync(path.join(appDir, 'util', 'gameHealthRepair.js'), 'utf8');
  assert.doesNotMatch(repairSource, /\bfs\.(writeFileSync|copyFileSync|rmSync|unlinkSync)\b/, 'the repair module must not write files directly');
  assert.match(repairSource, /goldberg\.repair\(/, 'the schema repair goes through goldberg.repair');
  assert.match(repairSource, /gbeInstaller\.installDlls\(/, 'the runtime install goes through installDlls');
});

test('a repair that changed something refreshes the report', () => {
  const handler = appSource.slice(appSource.indexOf("$('#game-health').on('click', '[data-gh-action]'"));
  const body = handler.slice(0, handler.indexOf('\n    });'));
  assert.match(
    body,
    /if \(await runGameHealthAction\(appid, action, button\)\) \{/,
    'the user must not be left looking at the state that justified the button they pressed'
  );
  assert.match(body, /await renderGameHealth\(appid\)/);
});

/*
  A repair that wrote files also invalidated what the scan believes: the achievement list, the save
  folders it reads unlocks from, whether the game counts as installed. Re-reading the disk answers
  none of those, which is why the panel used to need a manual refresh (F5) before it told the truth
  about a game it had just repaired.
*/
test('a repair that wrote files also has the library re-read, without a manual refresh', () => {
  const handler = appSource.slice(appSource.indexOf("$('#game-health').on('click', '[data-gh-action]'"));
  const body = handler.slice(0, handler.indexOf('\n    });'));
  assert.match(body, /GAME_HEALTH_ACTIONS_NEEDING_RESCAN\.has\(action\)/, 'only the repairs that changed files');
  assert.match(body, /await refreshLibraryAfterGameHealthRepair\(\)/);
  assert.ok(
    body.indexOf('refreshLibraryAfterGameHealthRepair') < body.indexOf('await renderGameHealth(appid)'),
    'the report is painted from the refreshed library, not the stale one'
  );
  // The wait must look busy: a finished-looking report that is still the old one is worse than none.
  assert.ok(body.indexOf('showGameHealthChecking()') < body.indexOf('refreshLibraryAfterGameHealthRepair'));

  const set = appSource.slice(appSource.indexOf('const GAME_HEALTH_ACTIONS_NEEDING_RESCAN'));
  const listed = set.slice(0, set.indexOf(']'));
  for (const action of ['REPAIR_DATA', 'REPAIR_UPLAY', 'INSTALL_RUNTIME', 'FIX_APPID']) {
    assert.match(listed, new RegExp(`ACTION\\.${action}\\b`), `${action} writes files`);
  }
  for (const action of ['UNMUTE_PROGRESS', 'TEST_NOTIFICATION', 'START_TRACKING', 'CHOOSE_EXE']) {
    assert.ok(!new RegExp(`ACTION\\.${action}\\b`).test(listed), `${action} changes nothing the scan reported`);
  }

  const refresh = appSource.slice(appSource.indexOf('async function refreshLibraryAfterGameHealthRepair'));
  const refreshBody = refresh.slice(0, refresh.indexOf('\n}\n'));
  assert.match(refreshBody, /await app\.onStart\(\)/, 'it is the same library re-read the rest of the app uses');
  assert.match(refreshBody, /catch \(err\)/, 'a failed scan must not become the error shown for the repair');
});

test('the notification test reuses the shared transport-aware path', () => {
  const runner = appSource.slice(appSource.indexOf('async function runGameHealthAction'));
  assert.match(runner, /testGameNotification\(appid, 'toast'/, 'the health action delegates to the game preview helper');
  const preview = appSource.slice(appSource.indexOf('async function testGameNotification'));
  assert.match(preview, /window\.testAchievementWatcherNotification\(/, 'no second notification-test implementation');
  assert.match(preview, /app\.config\?\.notification_transport\?\.mode/, 'it must exercise the configured transport');
});

test('no internal identifier is ever shown to the user as-is', () => {
  const renderer = appSource.slice(appSource.indexOf('function gameHealthEmulatorLabel'));
  const values = renderer.slice(0, renderer.indexOf('\nfunction gameHealthActionLabel'));

  // "gbe" / "goldberg" / "none" are storage ids; only the two brand names and a translated
  // sentence may reach the panel.
  assert.match(values, /gameHealthEmulatorLabel/, 'the emulator id must go through a label function');
  assert.doesNotMatch(values, /return p\.emulator \|\| ''/, 'a raw emulator id must not be rendered');
  assert.match(values, /t\('diagnosis-emulator-none'/, '"no emulator" is a sentence and must be translated');

  // toast / overlay / both are config values; the Notifications tab already translates them.
  assert.doesNotMatch(values, /return p\.transport \|\| ''/, 'a raw transport id must not be rendered');
  assert.match(values, /settings\?\.notification\?\.option\?\.mode\?\.value/, 'reuse the existing translation');
});

test('the transport labels the panel borrows exist in every bundled locale', () => {
  const localeDir = path.join(appDir, 'locale', 'lang');
  const files = fs.readdirSync(localeDir).filter((name) => name.endsWith('.json'));
  assert.equal(files.length, BUNDLED_LOCALE_COUNT);
  for (const file of files) {
    const value = JSON.parse(fs.readFileSync(path.join(localeDir, file), 'utf8')).settings.notification.option.mode.value;
    for (const key of ['toast', 'overlay', 'both']) {
      assert.ok(String(value[key] || '').trim(), `${file}: settings.notification.option.mode.value.${key} must be translated`);
    }
  }
});

test('the panel tab labels survive a language change', () => {
  // locale/loader.js does not know about this panel, so a one-shot startup binding would freeze
  // the tabs in the language the app was launched in.
  assert.match(appSource, /function applyGameConfigTabLabels\(\)/);
  const opener = appSource.slice(appSource.indexOf('onConfigButtonClick: async function'));
  assert.match(opener.slice(0, opener.indexOf('\n  onGameConfigCancelClick')), /applyGameConfigTabLabels\(\)/, 're-applied on every open');
});

test('every visible string in the health panel comes from the locale layer', () => {
  const start = appSource.indexOf('// ---- Game Health');
  const block = appSource.slice(start, appSource.indexOf("(function ($, window, document) {", start));
  const offenders = [];
  for (const line of block.split('\n')) {
    if (/^\s*(\/\/|\*|\/\*)/.test(line)) continue; // comments
    if (!/^\s*return\s+['"]/.test(line)) continue; // only literal returns can leak text
    if (/\bt\(/.test(line)) continue; // translated
    const literal = /^\s*return\s+'([^']*)'/.exec(line) || /^\s*return\s+"([^"]*)"/.exec(line);
    if (!literal) continue;
    const text = literal[1];
    // Brand names and empty strings are not translatable content.
    if (!text || ['GBE Fork', 'Goldberg'].includes(text)) continue;
    offenders.push(text);
  }
  assert.deepEqual(offenders, [], `hard-coded user-visible text: ${offenders.join(' | ')}`);
});

test('the derivation module stays free of renderer and filesystem dependencies', () => {
  const source = fs.readFileSync(path.join(appDir, 'util', 'gameHealth.js'), 'utf8');
  assert.doesNotMatch(source, /require\(['"](fs|node:fs|electron|@electron\/remote)['"]\)/, 'derivation must stay pure and testable');
  // The call form the locale layer scans for; a match would mean wording had leaked into the logic.
  assert.doesNotMatch(source, /\bt\(\s*['"]/, 'user-visible wording is resolved by the renderer, not baked into the logic');
});

/*
  The last-check stamp. Steam announces nothing when a game update adds achievements, so the list is
  re-read on a three-day cadence and this line is the only place the panel admits how old what you
  are looking at is. It navigates to the control that forces the check rather than running a
  full-library rescan from a line of small print.
*/

test('the last-check stamp sits in the panel footer and is Advanced-only', () => {
  const footer = document.querySelector('#game-health .gh-footer');
  assert.ok(footer, 'the footer must exist to place the stamp opposite Technical details');
  assert.ok(footer.querySelector('.gh-technical'), 'Technical details stays in the footer');

  const stamp = footer.querySelector('.gh-verified');
  assert.ok(stamp, 'the stamp belongs to the footer, not to the checks list');
  assert.ok(stamp.hasAttribute('data-advanced'), 'the 3-day cadence is machinery Simple mode omits');
  assert.ok(stamp.hasAttribute('hidden'), 'it must not flash unlabelled before the first report');
  assert.equal(stamp.tagName, 'BUTTON', 'a control the keyboard can reach, not a bare span');
});

test('the Advanced attribute is honoured inside the game panel, not only in Settings', () => {
  // #game-config is a sibling of #settings: a selector scoped to #settings never reaches the panel,
  // which would leave anything marked advanced in there visible in Simple mode.
  const settingsSource = fs.readFileSync(path.join(appDir, 'ui', 'settings.js'), 'utf8');
  const gating = settingsSource.split('\n').find((line) => line.includes('ADVANCED_ATTRIBUTE}]`).toggleClass'));
  assert.ok(gating, 'the mode gating line must still exist');
  assert.ok(gating.includes('#game-config'), 'the gating has to reach the per-game panel');

  const css = fs.readFileSync(path.join(appDir, 'resources', 'css', 'app.css'), 'utf8');
  assert.match(css, /#game-config \.mode-hidden/, 'and the class has to actually hide there');
});

test('the stamp navigates to the recheck setting instead of starting a library rescan', () => {
  const handler = appSource.slice(appSource.indexOf("$('#game-health').on('click', '.gh-verified'"));
  assert.ok(handler.startsWith("$('#game-health').on('click', '.gh-verified'"), 'the handler must exist');
  const body = handler.slice(0, handler.indexOf('\n    });'));
  assert.ok(body.includes('jumpToAdvancedSetting('), 'it opens the Advanced tab');
  const jump = appSource.slice(appSource.indexOf('function jumpToAdvancedSetting('));
  assert.ok(jump.slice(0, jump.indexOf('\n    }\n')).includes("data-view='advanced'"));
  assert.ok(body.includes('#force-achievement-recheck'), 'and points at the control that forces the check');
  assert.ok(!/onStart\(/.test(body), 'it must not run the rescan itself');
  // The game panel sits above Settings, so leaving it open would hide the row just flashed.
  assert.ok(body.includes('btn-game-config-cancel'), 'the game panel is closed first');
});

/*
  A missing loader cache asks for a decision the user should not have to make.

  These loaders ship with the app, so "put them back" is one press and no thought; the dialog used to
  offer only a file picker, which sends someone hunting on their disk for a package they never had.
  And when an antivirus was what removed them - Windows Defender takes all four copies at once - the
  file picker was the wrong question entirely: the right one is "allow this, and I will restore them".
*/
test('a missing loader cache leads with restoring the files the app ships', () => {
  assert.match(appSource, /t\('uplay-r2-restore-bundled'/, 'the restore has to be a button, not a documented workaround');
  assert.match(appSource, /defaultId: buttons\.length - 1/, 'and it has to be the default one');
  assert.match(
    appSource,
    /ensureBundledEmulatorDlls\(\{ cacheDir, log: debug, replaceExisting: true \}\)/,
    'pressing it restores from what is installed rather than asking for a file'
  );
  // The manual import stays: someone running their own build of the loader still needs it.
  assert.match(appSource, /t\('select-file'/);
});

test('an antivirus is answered with the antivirus dialog, never with a file picker', () => {
  const fn = appSource.slice(appSource.indexOf('async function ensureUplayR2Package('));
  const blocked = fn.indexOf('isEmulatorPackageBlocked(bundledError)');
  const picker = fn.indexOf("t('uplay-r2-dll-not-seeded'");
  assert.ok(blocked !== -1 && picker !== -1, 'both paths must exist');
  assert.ok(blocked < picker, 'the quarantine is recognised before anyone is asked to find a file');
  // The retry matters more here than anywhere: after allowing the file, the user is one press from done.
  assert.match(fn, /reportEmulatorPackageBlocked\(bundledError, \{ retry: \(\) => ensureUplayR2Package\(/);
});


/*
  Locating the game is the first repair the report offers, and much of what it can say depends on
  the answer: the emulator setup, the Uplay layer, the crack loader and every folder repair are
  gated on a known install folder. So the executable has to settle the folder too, and the report
  has to be re-run once it is known - it was collected while the answer was still "not installed".
*/
test('a configured executable also settles the install folder', () => {
  const collector = appSource.slice(appSource.indexOf('async function collectGameHealthSignals('));
  const body = collector.slice(0, collector.indexOf('function gameHealthStateLabel('));
  assert.match(body, /await resolveGameDirFromExe\(exe\)/, 'the folder is derived from the executable');
  assert.ok(
    body.indexOf('resolveGameDirFromExe') < body.indexOf('crackLoaderDetect.detectWorkingCrackLoader'),
    'and derived before the checks that need a folder, or they are skipped as "not installed"'
  );
  assert.match(body, /game\.gameDir = derived/, 'the repairs offered by the report read game.gameDir');
});

test('choosing an executable re-runs the report instead of leaving the old one on screen', () => {
  const picker = appSource.slice(appSource.indexOf('async function pickGameExecutable('));
  assert.ok(picker.startsWith('async function pickGameExecutable('), 'the shared picker must exist');
  const body = picker.slice(0, picker.indexOf('// Build the set of exe paths'));
  assert.match(body, /await exeList\.add\(cfg\)/, 'the choice is persisted on the spot, not on Save');
  assert.match(body, /await resolveGameDirFromExe\(filePath\)/, 'and it settles the install folder too');

  // Returning true from the action is what makes the click handler re-render the report.
  const action = appSource.slice(appSource.indexOf('if (action === gameHealth.ACTION.CHOOSE_EXE) {'));
  const chooseBody = action.slice(0, action.indexOf('\n  }'));
  assert.match(chooseBody, /const chosen = await pickGameExecutable\(appid\)/);
  assert.match(chooseBody, /return !!chosen/);
  // A game already watched keeps its old binary in the Watchdog's index unless the choice reaches it.
  assert.match(chooseBody, /gameIndex\.upsert\(\{[^}]*binary: path\.basename\(chosen\)/);
  const handler = appSource.slice(appSource.indexOf("$('#game-health').on('click', '[data-gh-action]'"));
  assert.match(handler.slice(0, handler.indexOf('\n    });')), /await renderGameHealth\(appid\)/);
});

test('the report says the executable is picked automatically, only where a tracking row exists', () => {
  const body = appSource.slice(appSource.indexOf('function gameHealthExplanation(report)'));
  const fn = body.slice(0, body.indexOf('\n}\n'));
  assert.match(fn, /'gh-tracking-hint'/);
  assert.match(fn, /entry\.id === 'tracking'/, 'a console game has no tracking row and must not be told this');
  const reasons = appSource.slice(appSource.indexOf('const GAME_HEALTH_TRACKING_HINT_REASONS'));
  assert.match(reasons.slice(0, reasons.indexOf(';')), /'ready'.*'not-watched'/);
});

/*
  Same trap as the action labels above: gameHealthIssueTopicLabel's `default:` returns the Uplay
  "matching Steam release" wording, so a topic added without a case of its own does not fail - the
  emulator row simply says something unrelated to what is wrong.
*/
test('every issue topic a diagnosis can raise has a label of its own', () => {
  const { ISSUE_TOPIC } = require('../../app/util/gameHealth.js');
  const labeller = appSource.slice(
    appSource.indexOf('function gameHealthIssueTopicLabel'),
    appSource.indexOf('function gameHealthCheckValue')
  );
  for (const topic of new Set(Object.values(ISSUE_TOPIC))) {
    // 'mapping' IS the default branch, so it needs no case.
    if (topic === 'mapping') continue;
    assert.ok(labeller.includes(`case '${topic}':`), `the "${topic}" topic would render as the Uplay mapping label`);
  }
});

/*
  Goldberg and GBE read steam_settings only from their own dll's folder, so both repair entry points
  have to resolve the target the same way. They used to disagree, and the one that guessed
  <gameDir>/steam_settings wrote a complete setup into a folder the game never opens.
*/
test('both repair paths resolve the settings folder through the same plan', () => {
  const healthAction = appSource.slice(appSource.indexOf('async function ghRewriteAchievementSchema('));
  const planCall = healthAction.slice(0, healthAction.indexOf('ghConfirmFiles('));
  // planSchemaRewrite builds on planAchievementDataRepair, the same target resolution.
  assert.match(planCall, /planSchemaRewrite\(/);
  assert.match(planCall, /dllDirs:/, 'the plan has to know where the dll is to know where to write');

  const rightClick = appSource.slice(appSource.indexOf('const repairGoldbergSetup = async'));
  const body = rightClick.slice(0, rightClick.indexOf('return goldberg.repair('));
  assert.match(body, /planAchievementDataRepair\(/, 'the right-click repair must not resolve its own target');
  assert.match(body, /dllDirs: report\.dllDirs/);
});

/*
  Undoing a repair from Game Health only knew Steam's swapped steam_api dll, so a Ubisoft game whose
  loader AW had replaced (AC Odyssey hung at launch, #141) had no way back from the panel. Both entry
  points share one restore, so they cannot drift apart.
*/
test('Game Health undoes a Ubisoft repair through the same restore as the right-click menu', () => {
  assert.equal(appSource.match(/^async function restoreUplayR2Backup\(/gm)?.length, 1, 'one shared restore');
  assert.equal(appSource.match(/uplayR2\.restoreConfigBackup\(\{ dir: gameDir, backup: latest \}\)/g)?.length, 1, 'nobody restores on their own');

  const paint = appSource.slice(appSource.indexOf('function paintUndoSwitch('));
  assert.match(paint.slice(0, paint.indexOf('\n}\n')), /uplayR2\.listConfigBackups\(/, 'the link shows for a Ubisoft backup too');

  const undo = appSource.slice(appSource.indexOf('if (action === gameHealth.ACTION.UNDO_SWITCH_RUNTIME) {'));
  assert.match(undo.slice(0, undo.indexOf('\n  }\n')), /restoreUplayR2Backup\(game\.gameDir, appid\)/);

  const menu = appSource.slice(appSource.indexOf("t('restore-uplay-r2-config'"));
  assert.match(menu.slice(0, 400), /restoreUplayR2Backup\(/);
});

/*
  The panel tells a game with missing icons that "rewriting the achievement data downloads them",
  so the rewrite the user asks for downloads them whatever the automatic-repair icon setting says.
  Gating it on that setting (off by default) left MISSING_ICONS after every rewrite, forever.
*/
test('the schema rewrite asked from Game Health always downloads the missing icons', () => {
  const body = appSource.slice(appSource.indexOf('async function ghRewriteAchievementSchema('));
  const block = body.slice(0, body.indexOf('\n}\n'));
  assert.doesNotMatch(block, /goldbergDownloadIcons/, 'an explicit rewrite does not depend on the automatic-repair icon setting');
  assert.match(block, /downloadIcon: ghIconDownloader\(writableAppid\)/);
  assert.match(block, /downloadIcons: true/, 'the confirmation lists the icon folder it writes to');
});
