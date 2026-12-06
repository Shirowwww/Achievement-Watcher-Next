'use strict';

// RecompLauncher folders come from the hosts: a Windows one inside a Wine prefix is found on Linux,
// and Windows reads exactly the folders it always did.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const launcher = require('../../app/util/recompLauncher.js');

const APP_ID = 'com.recomplauncher.app';

const linuxHost = (home) => ({ id: 'linux', kind: 'linux', env: { APPDATA: path.join(home, '.local', 'share'), USERPROFILE: home } });
const prefixHost = (prefix) => ({
  id: 'wine',
  kind: 'wine',
  env: { APPDATA: path.join(prefix, 'drive_c', 'users', 'me', 'AppData', 'Roaming') },
  localPath: (winPath) => path.join(prefix, 'drive_c', ...String(winPath).replace(/^C:[\\/]?/i, '').split(/[\\/]+/)),
});

test('Windows reads the data folder under APPDATA and the Recomp Library of the system drive, as before', () => {
  const where = { platform: 'win32', env: { APPDATA: path.join('C:', 'Users', 'me', 'AppData', 'Roaming'), SystemDrive: 'D:' } };

  assert.deepEqual(launcher.dataFolders(where), [path.join(where.env.APPDATA, APP_ID)]);
  assert.deepEqual(launcher.defaultLibrary(where), ['D:\\Recomp Library']);
});

test('Windows without APPDATA has no data folder, and the library falls back to C:', () => {
  const where = { platform: 'win32', env: {} };

  assert.deepEqual(launcher.dataFolders(where), []);
  assert.deepEqual(launcher.defaultLibrary(where), ['C:\\Recomp Library']);
});

test('a launcher inside a Wine prefix has its data folder and its Recomp Library found on Linux', () => {
  const home = path.join(path.sep, 'home', 'me');
  const prefix = path.join(home, 'Games', 'wine');
  const hosts = [linuxHost(home), prefixHost(prefix)];

  const folders = launcher.dataFolders({ platform: 'linux', hosts });

  assert.ok(folders.includes(path.join(prefix, 'drive_c', 'users', 'me', 'AppData', 'Roaming', APP_ID)));
  assert.ok(folders.includes(path.join(home, '.local', 'share', APP_ID)));
  assert.ok(folders.includes(path.join(home, '.var', 'app', 'com.recomplauncher.RecompLauncher', 'data', APP_ID)));
  assert.ok(launcher.defaultLibrary({ platform: 'linux', hosts }).includes(path.join(prefix, 'drive_c', 'Recomp Library')));
  assert.ok(launcher.defaultLibrary({ platform: 'linux', hosts }).includes(path.join(home, 'Games', 'Recomp Library')));
});

test('a native Linux launcher keeps reading XDG_DATA_HOME and the Games folder', () => {
  const home = path.join(path.sep, 'home', 'me');
  const env = { XDG_DATA_HOME: path.join(home, 'data') };

  assert.ok(launcher.dataFolders({ platform: 'linux', env, home }).includes(path.join(home, 'data', APP_ID)));
  assert.ok(launcher.defaultLibrary({ platform: 'linux', env, home }).includes(path.join(home, 'Games', 'Recomp Library')));
});

test('only the machine data folders are waited for, a Wine prefix one counts once it exists', () => {
  const home = path.join(path.sep, 'home', 'me');
  const prefix = path.join(home, 'Games', 'wine');
  const hosts = [linuxHost(home), prefixHost(prefix)];

  const waited = launcher.waitedDataFolders({ platform: 'linux', hosts });

  assert.deepEqual(waited, [path.join(home, '.local', 'share', APP_ID), path.join(home, '.var', 'app', 'com.recomplauncher.RecompLauncher', 'data', APP_ID)]);
});
