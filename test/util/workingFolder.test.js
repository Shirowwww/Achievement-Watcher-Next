'use strict';

/*
  Windows refuses to rename a folder some process works in, and an update renames the install folder
  (#255). AW leaves it at start, and the Watchdog is started outside it, whatever folder AW came from.
*/

const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');

const { isInside, workingFolderFor, leaveInstallFolder } = require(path.join(__dirname, '..', '..', 'app', 'util', 'workingFolder.js'));

const INSTALL = 'F:\\Games\\Achievement Watcher NEXT\\Achievement Watcher';
const TEMP = 'C:\\Users\\me\\AppData\\Local\\Temp';
const HOME = 'C:\\Users\\me';

function fakeProcess(start) {
  const moves = [];
  return {
    moves,
    cwd: () => start,
    chdir: (dir) => moves.push(dir),
  };
}

test('started from its install folder (installer relaunch, shortcut), AW moves to the temp folder', () => {
  const proc = fakeProcess(INSTALL);
  const moved = leaveInstallFolder({ platform: 'win32', installDir: INSTALL, cwd: proc.cwd, chdir: proc.chdir, neutral: [TEMP, HOME] });
  assert.equal(moved, TEMP);
  assert.deepEqual(proc.moves, [TEMP]);
});

test('a folder below the install folder counts too, whatever its letter case', () => {
  const proc = fakeProcess('f:\\games\\achievement watcher next\\achievement watcher\\resources');
  assert.equal(leaveInstallFolder({ platform: 'win32', installDir: INSTALL, cwd: proc.cwd, chdir: proc.chdir, neutral: [TEMP] }), TEMP);
});

test('started from anywhere else (login, a dev run), AW stays where it is', () => {
  for (const start of ['C:\\Windows\\System32', 'F:\\Games\\Achievement Watcher NEXT', 'F:\\Games\\Achievement Watcher NEXT\\Achievement Watcher Old']) {
    const proc = fakeProcess(start);
    assert.equal(leaveInstallFolder({ platform: 'win32', installDir: INSTALL, cwd: proc.cwd, chdir: proc.chdir, neutral: [TEMP] }), '', start);
    assert.deepEqual(proc.moves, [], start);
  }
});

test('a temp folder that cannot be entered falls back to the home folder; nothing at all throws', () => {
  const moves = [];
  const chdir = (dir) => {
    if (dir === TEMP) throw new Error('ENOENT');
    moves.push(dir);
  };
  assert.equal(leaveInstallFolder({ platform: 'win32', installDir: INSTALL, cwd: () => INSTALL, chdir, neutral: [TEMP, HOME] }), HOME);
  assert.deepEqual(moves, [HOME]);
  const refuseAll = () => {
    throw new Error('EACCES');
  };
  assert.equal(leaveInstallFolder({ platform: 'win32', installDir: INSTALL, cwd: () => INSTALL, chdir: refuseAll, neutral: [TEMP] }), '');
  const goneCwd = () => {
    throw new Error('ENOENT: uv_cwd');
  };
  assert.equal(leaveInstallFolder({ platform: 'win32', installDir: INSTALL, cwd: goneCwd, chdir: refuseAll, neutral: [TEMP] }), '');
});

test('a neutral folder inside the install folder is never chosen', () => {
  const proc = fakeProcess(INSTALL);
  const inside = `${INSTALL}\\temp`;
  assert.equal(leaveInstallFolder({ platform: 'win32', installDir: INSTALL, cwd: proc.cwd, chdir: proc.chdir, neutral: [inside, HOME] }), HOME);
});

test('Linux renames a folder in use, so nothing moves there', () => {
  const proc = fakeProcess('/tmp/.mount_AWxyz');
  assert.equal(leaveInstallFolder({ platform: 'linux', installDir: '/tmp/.mount_AWxyz', cwd: proc.cwd, chdir: proc.chdir, neutral: ['/tmp'] }), '');
  assert.deepEqual(proc.moves, []);
  assert.equal(workingFolderFor('/tmp/.mount_AWxyz/watchdog', { platform: 'linux', installDir: '/tmp/.mount_AWxyz', neutral: '/tmp' }), '/tmp/.mount_AWxyz/watchdog');
});

test('the Watchdog works outside the install folder on Windows, and keeps its folder in a dev run', () => {
  const options = { platform: 'win32', installDir: INSTALL, neutral: TEMP };
  assert.equal(workingFolderFor(`${INSTALL}\\watchdog`, options), TEMP);
  assert.equal(workingFolderFor('C:\\Projets\\AW\\watchdog', options), 'C:\\Projets\\AW\\watchdog');
});

test('inside means the folder itself or below it, never a sibling sharing its name as a prefix', () => {
  assert.equal(isInside(INSTALL, INSTALL), true);
  assert.equal(isInside(`${INSTALL}\\watchdog\\node_modules`, INSTALL), true);
  assert.equal(isInside(`${INSTALL} Backup`, INSTALL), false);
  assert.equal(isInside('D:\\Achievement Watcher', INSTALL), false);
  assert.equal(isInside('', INSTALL), false);
});
