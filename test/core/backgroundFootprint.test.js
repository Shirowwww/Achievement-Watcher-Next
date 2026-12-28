'use strict';

// The app is a resident tray daemon: what it keeps in memory and what it ships. init.js and
// afterPack.js do not load outside Electron, so these are checked on the source. The polls that run
// while it idles are in newInstallPolling.test.js.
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
const projectRoot = path.join(appRoot, '..');
const souvenirJs = fs.readFileSync(path.join(projectRoot, 'watchdog', 'notification', 'souvenir.js'), 'utf8');

test('the main window is released after it has stayed hidden, not kept resident forever', () => {
  // destroy(), not close(): the close-to-tray handler intercepts close() and only re-hides.
  const timerBody = initJs.slice(initJs.indexOf('function scheduleMainWindowRelease()'), initJs.indexOf('let overlayWindow'));
  assert.match(timerBody, /MainWin\.destroy\(\)/);
  // The user may have reopened the window before the timer fired.
  assert.match(timerBody, /MainWin\.isVisible\(\)/);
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

test('afterPack fails the build when pruning takes a runtime file, and never prunes koffi/src', () => {
  // koffi/index.cjs only requires src/, so pruning it leaves every koffi consumer dead.
  assert.doesNotMatch(afterPackJs, /'src', 'vendor', 'doc'/);
  assert.match(afterPackJs, /pruning removed or missed required runtime file/);
  const mustKeep = afterPackJs.slice(afterPackJs.indexOf('const mustKeep = ['), afterPackJs.indexOf('const missing = mustKeep'));
  for (const needed of [
    'regodit.${targetArch}.dll',
    "'koffi', 'index.cjs'",
    'koffi.node',
    '7za.exe',
    'aw-next-hdr-screenshot.exe',
    'windows-capture.LICENSE.txt',
    'Achievements-HDR.LICENSE.txt',
  ]) {
    assert.ok(mustKeep.includes(needed), `mustKeep must cover ${needed}`);
  }
});

test('the packaged app drops the Bare-runtime shims but keeps bare-events', () => {
  for (const dead of ['bare-fs', 'bare-url', 'bare-path', 'bare-stream']) {
    assert.ok(builderYml.includes(`!node_modules/${dead}/**`), `${dead} must not ship`);
  }
  // streamx -> events-universal requires bare-events unconditionally, so it has to stay.
  assert.ok(!builderYml.includes('!node_modules/bare-events/**'), 'bare-events must keep shipping');
});

test('the duplicated Media/ payload stays out, and the real sound store ships unpacked', () => {
  assert.equal(fs.existsSync(path.join(appRoot, 'media')), false, 'app/media must not come back');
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
