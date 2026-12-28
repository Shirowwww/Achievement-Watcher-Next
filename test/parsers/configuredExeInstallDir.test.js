'use strict';

/*
  Which install folder Game Health reports on once the user has picked the game's executable. MGS4
  (RUNE, appid 2492670) ships <root>\Launcher\launcher.exe and the game itself in <root>\MGS4: the
  scan found the launcher's folder, and the executable picked in the sibling folder was ignored, so
  the emulator fix replaced the launcher's two dlls and never the one the game loads.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const exeDetect = require(path.join(__dirname, '..', '..', 'app', 'parser', 'exeDetect.js'));
const { lift } = require('../helpers/liftSource.js');

const root = path.resolve('/games/METAL GEAR SOLID 4');
const launcherDir = path.join(root, 'Launcher');
const gameDir = path.join(root, 'MGS4');

test('a configured executable in a sibling folder of the scanned one takes over the install folder', () => {
  assert.equal(exeDetect.installDirForConfiguredExe({ gameDir: launcherDir, gameDirExists: true, derived: gameDir }), gameDir);
});

test('a separate install nested in the scanned folder takes over, as before', () => {
  const nested = path.join(root, 'Enhanced Edition');
  assert.equal(exeDetect.installDirForConfiguredExe({ gameDir: root, gameDirExists: true, derived: nested }), nested);
});

test('a missing scanned folder is replaced by the executable\'s folder', () => {
  assert.equal(exeDetect.installDirForConfiguredExe({ gameDir: launcherDir, gameDirExists: false, derived: gameDir }), gameDir);
});

test('an executable somewhere unrelated leaves the scanned folder alone', () => {
  const elsewhere = path.resolve('/tools/Some Mod Manager');
  assert.equal(exeDetect.installDirForConfiguredExe({ gameDir: launcherDir, gameDirExists: true, derived: elsewhere }), launcherDir);
});

test('the scanned folder itself, or a parent of it, changes nothing', () => {
  assert.equal(exeDetect.installDirForConfiguredExe({ gameDir: launcherDir, gameDirExists: true, derived: launcherDir }), launcherDir);
  assert.equal(exeDetect.installDirForConfiguredExe({ gameDir: launcherDir, gameDirExists: true, derived: root }), launcherDir);
});

test('no derived folder keeps whatever the scan found', () => {
  assert.equal(exeDetect.installDirForConfiguredExe({ gameDir: launcherDir, gameDirExists: true, derived: '' }), launcherDir);
  assert.equal(exeDetect.installDirForConfiguredExe({ gameDir: '', gameDirExists: false, derived: '' }), '');
});

// "Apply a crack" chose the crack for the launcher, and wrote it there.
test('a crack goes where the emulator fix goes: the folder of the game, not of its launcher', async () => {
  const appSource = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'app.js'), 'utf8');
  const onDisk = new Set([launcherDir, gameDir, path.join(gameDir, 'mgs4.exe')]);
  const { knownInstallDir } = lift(appSource, ['installDirForConfiguredExe', 'knownInstallDir'], {
    exeDetect,
    exeList: { get: async (appid) => ({ exe: appid === '2492670' ? path.join(gameDir, 'mgs4.exe') : '' }) },
    fs: { existsSync: (target) => onDisk.has(target) },
    resolveGameDirFromExe: async (exe) => path.dirname(exe),
    debug: { log() {} },
    formatErr: String,
  });
  assert.equal(await knownInstallDir('2492670', { gameDir: launcherDir }), gameDir);
  assert.equal(await knownInstallDir('10', { gameDir: launcherDir }), launcherDir, 'no executable set');
  assert.equal(await knownInstallDir('2492670', { gameDir: path.join(root, 'gone') }), null);
  assert.equal(await knownInstallDir('2492670', undefined), null);
});
