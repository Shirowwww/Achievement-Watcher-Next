'use strict';

// The app is a resident tray daemon, so almost all of its lifetime is spent with no one looking at
// it. These guard the three things that used to make idle expensive: a renderer kept alive for a
// hidden window, a discovery poll that re-scanned the whole library forever, and per-achievement log
// spam. Source-level assertions, in the house style for init.js/app.js: neither loads outside Electron.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const appRoot = path.join(__dirname, '..', '..', 'app');
const read = (...parts) => fs.readFileSync(path.join(appRoot, ...parts), 'utf8');

const initJs = read('electron', 'init.js');
const appJs = read('app.js');
const afterPackJs = read('build', 'afterPack.js');
const builderYml = read('electron-builder.yml');
const achievementsJs = read('parser', 'achievements.js');
const projectRoot = path.join(appRoot, '..');
const souvenirJs = fs.readFileSync(path.join(projectRoot, 'watchdog', 'notification', 'souvenir.js'), 'utf8');

test('the main window is released after it has stayed hidden, not kept resident forever', () => {
  // Hiding to the tray left the renderer (~180 MB) and the GPU process it holds up (~140 MB)
  // resident for the whole session.
  assert.match(initJs, /function scheduleMainWindowRelease\(\)/);
  assert.match(initJs, /function cancelMainWindowRelease\(\)/);
  assert.match(initJs, /MAIN_WINDOW_IDLE_RELEASE_MS\s*=/);

  // destroy(), not close(): close() is intercepted by the close-to-tray handler and only re-hides.
  const timerBody = initJs.slice(initJs.indexOf('function scheduleMainWindowRelease()'), initJs.indexOf('let overlayWindow'));
  assert.match(timerBody, /MainWin\.destroy\(\)/);
  // It must re-check visibility when it fires: the user may have reopened the window meanwhile.
  assert.match(timerBody, /MainWin\.isVisible\(\)/);
  assert.match(timerBody, /app\.isQuiting/);
});

test('"Keep the window in memory" skips the release and asks again later', () => {
  const { keepsMainWindowInMemory } = require(path.join(appRoot, 'util', 'mainWindowMemory.js'));
  assert.equal(keepsMainWindowInMemory({ general: { keepWindowInMemory: true } }), true);
  assert.equal(keepsMainWindowInMemory({ general: { keepWindowInMemory: false } }), false);
  assert.equal(keepsMainWindowInMemory({ general: { keepWindowInMemory: 'true' } }), false, 'only a real boolean keeps it');
  assert.equal(keepsMainWindowInMemory(null), false);

  const timerBody = initJs.slice(initJs.indexOf('function scheduleMainWindowRelease()'), initJs.indexOf('let overlayWindow'));
  const keep = timerBody.indexOf('keepsMainWindowInMemory(configJS)');
  assert.ok(keep > 0, 'the release timer reads the setting when it fires');
  assert.ok(keep < timerBody.indexOf('MainWin.destroy()'), 'and before it destroys anything');
  // Rescheduled rather than dropped, so turning the setting off later still releases the window.
  assert.match(timerBody.slice(keep, timerBody.indexOf('MainWin.destroy()')), /scheduleMainWindowRelease\(\);\s*return;/);

  // Off by default, for a fresh profile and for one written before the setting existed.
  const settings = require(path.join(appRoot, 'settings.js'));
  assert.equal(settings.defaults().general.keepWindowInMemory, false);
  assert.equal(settings.normalize({ general: {} }).general.keepWindowInMemory, false);
  assert.equal(settings.normalize({ general: { keepWindowInMemory: true } }).general.keepWindowInMemory, true);
});

test('hiding schedules the release and showing cancels it', () => {
  const hideHandler = initJs.slice(initJs.indexOf("MainWin.on('hide'"), initJs.indexOf("MainWin.on('hide'") + 260);
  assert.match(hideHandler, /scheduleMainWindowRelease\(\)/);

  const showHandler = initJs.slice(initJs.indexOf("MainWin.on('show'"), initJs.indexOf("MainWin.on('show'") + 260);
  assert.match(showHandler, /cancelMainWindowRelease\(\)/);
});

test('minimizing never releases the window', () => {
  // A minimized window keeps its taskbar button, so the user expects an instant restore.
  const minimizeHandler = initJs.slice(initJs.indexOf("MainWin.on('minimize'"), initJs.indexOf("MainWin.on('minimize'") + 200);
  assert.doesNotMatch(minimizeHandler, /scheduleMainWindowRelease/);
});

test('releasing the window is safe because the headless fallback engages when MainWin is null', () => {
  // runBackgroundAutoFix is what keeps new-install detection working with no window open.
  assert.match(initJs, /if \(MainWin\) return;[^\n]*renderer/);
});

test('an appid that discovery keeps finding but never renders stops re-triggering full scans', () => {
  // One phantom appid triggered 89 full library refreshes in a single log, each a 2-13s rescan.
  assert.match(appJs, /UNRENDERABLE_MISS_LIMIT/);
  assert.match(appJs, /function isPersistentlyUnrenderable\(/);
  assert.match(appJs, /!previous\.has\(id\) && !isPersistentlyUnrenderable\(id\)/);

  // The baseline needs the rendered list to tell "discovered" from "actually shown".
  assert.match(appJs, /seedNewGameScanBaseline\(list\)/);
  assert.match(appJs, /function seedNewGameScanBaseline\(renderedList\)/);

  // A manual refresh means "look again properly", so the suppression must be cleared there.
  const forget = appJs.slice(appJs.indexOf('function forgetScanCaches()'), appJs.indexOf('function forgetScanCaches()') + 400);
  assert.match(forget, /unrenderableAppids\.clear\(\)/);
});

/*
  The background poll's discovery runs in the scan host now, but it is still a walk of every
  library folder on a 3-minute timer. It compares folder timestamps first and only walks when
  something moved - with a full pass on a slower cadence for the sources that do not live in the
  filesystem.
*/
test('the background new-game poll checks the cheap fingerprint before walking folders', () => {
  const scan = appJs.slice(appJs.indexOf('async function runNewGameScan'));
  const checkAt = scan.indexOf('await foldersUnchanged()');
  const discoverAt = scan.indexOf('scanHost.detectInstalledAppids(');
  assert.ok(checkAt !== -1 && discoverAt !== -1);
  assert.ok(checkAt < discoverAt, 'the fingerprint must be consulted before the discovery');
  assert.match(scan, /newGameScanTicks % FULL_DISCOVERY_EVERY_TICKS !== 0/, 'a full pass still runs periodically');
  // A quiet folder watch stands in for the sweep, except on the hourly safety tick.
  const unchanged = appJs.slice(appJs.indexOf('async function foldersUnchanged'), appJs.indexOf('async function runNewGameScan'));
  assert.match(unchanged, /folderWatch\.isQuiet\(\) && newGameScanTicks % SAFETY_SWEEP_EVERY_TICKS !== 0\) return true;/);
  assert.match(unchanged, /folderWatch\.markSwept\(\);\s*return scanHost\.discoveryInputsUnchanged\(\);/, 'events after the sweep starts are kept');
});

test('with no folder moved, the periodic pass reads only the launcher databases and compares with its own last pass', () => {
  // The walk of every game folder every 15 minutes was what a library on hard drives heard (#244).
  const scan = appJs.slice(appJs.indexOf('async function runNewGameScan'), appJs.indexOf('function forgetScanCaches'));
  assert.match(scan, /if \(await foldersUnchanged\(\)\) \{\s*if \(newGameScanTicks % FULL_DISCOVERY_EVERY_TICKS !== 0\)[\s\S]*?return;\s*\}\s*await checkLauncherDatabases\(\);\s*return;/);
  const check = appJs.slice(appJs.indexOf('async function checkLauncherDatabases'), appJs.indexOf('async function runNewGameScan'));
  assert.match(check, /scanHost\.detectRegistryAppids\(app\.config\)/);
  assert.match(check, /if \(previous === null\) return;/, 'its first pass is a baseline');
  assert.match(check, /!previous\.has\(id\) && !\(knownDiscoveredAppids && knownDiscoveredAppids\.has\(id\)\)/, 'compared with its own pass and the known games');
  // Taken with every other baseline, so a launcher install right after a scan is not missed.
  assert.match(appJs, /function seedNewGameScanBaseline\(renderedList\) \{[\s\S]*?seedLauncherDatabaseBaseline\(\)/);
  assert.match(appJs, /knownDiscoveredAppids = new Set\(knownEntry\.discoveredAppids\);\s*seedLauncherDatabaseBaseline\(\);/);

  assert.match(initJs, /getScanHost\(\)\.detectRegistryAppids\(configJS\)/);
  assert.match(initJs, /bgKnownRegistryAppids/);
  // The background pass trusts a quiet folder watch the same way, and always stats on a full tick.
  const background = initJs.slice(initJs.indexOf('async function backgroundNewInstalls'), initJs.indexOf('async function runBackgroundAutoFix'));
  assert.match(background, /if \(!fullTick && bgFolderWatch && bgFolderWatch\.isQuiet\(\)\) return \[\];\s*if \(bgFolderWatch\) bgFolderWatch\.markSwept\(\);\s*if \(await host\.discoveryInputsUnchanged\(\)\)/);
  assert.match(background, /const timed = reason !== 'folder-change';\s*if \(timed\) bgAutoFixTicks \+= 1;/, 'only the timer counts ticks');
  // A folder event never counts as a held tick while a game runs.
  assert.match(initJs, /onChange: \(\) => \{\s*if \(!MainWin && !isGameRunning\(\)\) runBackgroundAutoFix\('folder-change'\);/);
  const worker = fs.readFileSync(path.join(__dirname, '../../app/parser/scanWorker.js'), 'utf8');
  assert.match(worker, /detectRegistryAppids: \(id, option\) => parser\(\)\.detectRegistryAppids\(option\)/);
  const host = fs.readFileSync(path.join(__dirname, '../../app/util/scanHost.js'), 'utf8');
  assert.match(host, /withFallback\('detectRegistryAppids'/);
});

test('the main-process background scan applies the same suppression', () => {
  // Releasing the window hands polling back to this fallback for most of a session, so the loop
  // would simply move here otherwise.
  assert.match(initJs, /BG_UNRENDERABLE_MISS_LIMIT/);
  assert.match(initJs, /function recordBackgroundScanMisses\(/);
  assert.match(initJs, /recordBackgroundScanMisses\(all, scanned\)/);
});

test('a save that no longer matches its schema logs one aggregate line, not one per achievement', () => {
  // Hundreds of identical lines per game per scan churned the 2 MB parser.log rotation on its own.
  assert.match(achievementsJs, /const schemaMissCount = missed\.length;/);
  assert.match(achievementsJs, /if \(schemaMissCount > 0\)/);
  assert.doesNotMatch(achievementsJs, /debug\.warn\(`\[\$\{appid\.appid\}\] Achievement not found in game schema data/);
});

test('afterPack prunes payloads that cannot load on Windows x64 and guards what must survive', () => {
  for (const rule of ['regodit', 'koffi', 'moment', '7zip-bin']) {
    assert.ok(afterPackJs.includes(rule), `afterPack must still prune ${rule}`);
  }
  // Both non-x64 Windows 7-Zip builds, not just the mac/linux trees.
  assert.match(afterPackJs, /'ia32', 'arm64'/);
  // A silent miss must fail the build rather than ship a watchdog that cannot read the registry.
  assert.match(afterPackJs, /pruning removed or missed required runtime file/);
  assert.match(afterPackJs, /regodit\.\$\{targetArch\}\.dll/);
});

test('afterPack never prunes koffi/src, the package entry point behind index.cjs', () => {
  // koffi/index.cjs is a one-line require("./src/koffi/index.cjs"). Pruning src/ left the module
  // unloadable and every koffi consumer dead, while the monitor still started - the only symptom
  // was "[controller] XInput backend missing" in the log.
  assert.doesNotMatch(afterPackJs, /'src', 'vendor', 'doc'/);
  assert.match(afterPackJs, /'vendor', 'doc'/);
  assert.match(afterPackJs, /koffi', 'src', 'koffi', 'index\.cjs'/);
});

test('the build fails loudly if pruning removes a file the runtime needs', () => {
  assert.match(afterPackJs, /const mustKeep = \[/);
  assert.match(afterPackJs, /pruning removed or missed required runtime file/);
  for (const needed of [
    'regodit',
    'koffi.node',
    '7za.exe',
    'aw-next-hdr-screenshot.exe',
    'windows-capture.LICENSE.txt',
    'Achievements-HDR.LICENSE.txt',
  ]) {
    assert.ok(afterPackJs.includes(needed), `mustKeep must cover ${needed}`);
  }
});

test('a pruning rule that stops matching is reported instead of silently succeeding', () => {
  // The old koffi rule pointed at a path koffi 3.x no longer creates and "succeeded" for years.
  assert.match(afterPackJs, /already absent/);
});

test('the packaged app drops the Bare-runtime shims but keeps bare-events', () => {
  for (const dead of ['bare-fs', 'bare-url', 'bare-path', 'bare-stream']) {
    assert.ok(builderYml.includes(`!node_modules/${dead}/**`), `${dead} must not ship`);
  }
  // streamx -> events-universal requires bare-events unconditionally, so it has to stay.
  assert.ok(!builderYml.includes('!node_modules/bare-events/**'), 'bare-events must keep shipping');
});

test('the duplicated Media/ payload is gone from the repo and the package', () => {
  // 11 .wav files byte-identical to app/sounds/, shipped inside app.asar AND beside it, then copied
  // into every user profile by checkResources().
  assert.equal(fs.existsSync(path.join(appRoot, 'media')), false, 'app/media must not come back');
  assert.doesNotMatch(builderYml, /from:\s*\.\/media/);
  assert.doesNotMatch(initJs, /copyFolderRecursive\(media,/);
  // The folder playback actually resolves against must still ship unpacked.
  assert.match(builderYml, /- sounds\/\*\*/);
  assert.ok(fs.existsSync(path.join(appRoot, 'sounds')), 'app/sounds is the real sound store');
});

test('HDR screenshots add no resident capture process or Electron renderer work', () => {
  const helper = path.join(projectRoot, 'watchdog', 'native', 'aw-next-hdr-screenshot.exe');
  assert.ok(fs.existsSync(helper), 'the transient helper must ship with the Watchdog');
  assert.ok(fs.statSync(helper).size < 1024 * 1024, 'the helper should remain a small one-shot executable');
  assert.ok(fs.existsSync(path.join(projectRoot, 'watchdog', 'native', 'windows-capture.LICENSE.txt')));
  assert.ok(fs.existsSync(path.join(projectRoot, 'watchdog', 'native', 'Achievements-HDR.LICENSE.txt')));

  assert.match(souvenirJs, /await capture\(file, hdrMode\)/);
  assert.doesNotMatch(initJs, /aw-next-hdr-screenshot|windows-capture/i, 'startup must not launch or initialize HDR capture');
  assert.doesNotMatch(appJs, /aw-next-hdr-screenshot|windows-capture/i, 'the renderer must not own HDR capture');
});
