'use strict';

/*
  How Game Health is wired: the repairs that change files stay behind a confirmation and a backup,
  and what they change reaches the report and the library.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const appDir = path.join(__dirname, '..', '..', 'app');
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
  assert.match(body, /await renderGameHealth\(appid\)/, 'the report must not keep showing the old state');
  assert.ok(
    body.indexOf('refreshLibraryAfterGameHealthRepair') < body.indexOf('await renderGameHealth(appid)'),
    'the report is painted from the refreshed library, not the stale one'
  );
  const set = appSource.slice(appSource.indexOf('const GAME_HEALTH_ACTIONS_NEEDING_RESCAN'));
  const listed = set.slice(0, set.indexOf(']'));
  for (const action of ['REPAIR_DATA', 'REPAIR_UPLAY', 'INSTALL_RUNTIME', 'FIX_APPID']) {
    assert.match(listed, new RegExp(`ACTION\\.${action}\\b`), `${action} writes files`);
  }

  const refresh = appSource.slice(appSource.indexOf('async function refreshLibraryAfterGameHealthRepair'));
  const refreshBody = refresh.slice(0, refresh.indexOf('\n}\n'));
  assert.match(refreshBody, /await app\.onStart\(\)/, 'it is the same library re-read the rest of the app uses');
  assert.match(refreshBody, /catch \(err\)/, 'a failed scan must not become the error shown for the repair');
});

test('the panel tab labels survive a language change', () => {
  // locale/loader.js does not know about this panel, so the labels are applied again on every open.
  const opener = appSource.slice(appSource.indexOf('onConfigButtonClick: async function'));
  assert.match(opener.slice(0, opener.indexOf('\n  onGameConfigCancelClick')), /applyGameConfigTabLabels\(\)/);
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

/*
  The last-check stamp. Steam announces nothing when a game update adds achievements, so the list is
  re-read on a three-day cadence and this line is the only place the panel admits how old what you
  are looking at is. It navigates to the control that forces the check rather than running a
  full-library rescan from a line of small print.
*/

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

/*
  A missing loader cache asks for a decision the user should not have to make.

  These loaders ship with the app, so "put them back" is one press and no thought; the dialog used to
  offer only a file picker, which sends someone hunting on their disk for a package they never had.
  And when an antivirus was what removed them - Windows Defender takes all four copies at once - the
  file picker was the wrong question entirely: the right one is "allow this, and I will restore them".
*/
test('restoring the shipped loaders overwrites the broken cache', () => {
  assert.match(appSource, /ensureBundledEmulatorDlls\(\{ cacheDir, log: debug, replaceExisting: true \}\)/);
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

test('choosing an executable is saved at once and reaches the Watchdog index', () => {
  const picker = appSource.slice(appSource.indexOf('async function pickGameExecutable('));
  assert.match(picker.slice(0, picker.indexOf('// Build the set of exe paths')), /await exeList\.add\(cfg\)/);
  // A game already watched keeps its old binary unless the choice reaches the index.
  const action = appSource.slice(appSource.indexOf('if (action === gameHealth.ACTION.CHOOSE_EXE) {'));
  assert.match(action.slice(0, action.indexOf('\n  }')), /gameIndex\.upsert\(\{[^}]*binary: path\.basename\(chosen\)/);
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
