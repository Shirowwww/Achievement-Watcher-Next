'use strict';

/*
  The Downloads folder is followed for the games extracted there, and only those: installers,
  archives, tools and random folders sit beside them and must never become games.
*/

require('../helpers/offline.js');
require('../helpers/noDrives.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../helpers/tempDir');
const { peBytes } = require('../helpers/fakePe.js');

const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron') return { ipcRenderer: { sendSync: () => false, invoke: async () => null } };
  if (request === '@electron/remote' || request.startsWith('@electron/remote/')) return {};
  return originalLoad.call(this, request, parent, isMain);
};

const downloadsGames = require('../../app/parser/downloadsGames.js');
const libraryDirs = require('../../app/parser/libraryDirs.js');
const saveRoots = require('../../app/parser/saveRoots.js');
const launcherLibraries = require('../../app/parser/launcherLibraries.js');
const achievements = require('../../app/parser/achievements.js');
const { SHELL_FOLDERS_KEY } = require('../../app/util/winHosts.js');

function write(file, content = 'x') {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, /\.(exe|dll)$/i.test(file) ? peBytes(1024, { dll: /\.dll$/i.test(file) }) : content);
}

// A Downloads folder as people have it: games among installers, archives, tools and documents.
function fakeDownloads() {
  const dir = makeTempDir('aw-downloads-');
  write(path.join(dir, 'Real Game', 'RealGame.exe'));
  write(path.join(dir, 'Real Game', 'steam_api64.dll'));
  write(path.join(dir, 'Unity Game', 'UnityGame.exe'));
  write(path.join(dir, 'Unity Game', 'UnityPlayer.dll'));
  fs.mkdirSync(path.join(dir, 'Unity Game', 'UnityGame_Data'), { recursive: true });
  // An archive extracted into a folder of its own name.
  write(path.join(dir, 'Wrapped Game v1.0', 'Wrapped Game', 'Wrapped.exe'));
  write(path.join(dir, 'Wrapped Game v1.0', 'Wrapped Game', 'steam_settings', 'steam_appid.txt'), '480');
  // A repack installer, even one that carries a marker, has no game executable.
  write(path.join(dir, 'Some Game [Repack]', 'setup.exe'));
  write(path.join(dir, 'Some Game [Repack]', 'data-01.bin'));
  write(path.join(dir, 'Some Game [Repack]', 'steam_appid.txt'), '480');
  write(path.join(dir, 'Other Installer', 'OtherGame_Installer.exe'));
  for (const archive of ['Game.zip', 'Game.rar', 'Game.7z', 'Game.iso', 'setup_game_1.0.exe']) write(path.join(dir, archive));
  write(path.join(dir, 'Portable Tool', 'PortableTool.exe'));
  write(path.join(dir, 'Random Folder', 'notes.txt'));
  write(path.join(dir, 'Random Folder', 'photo.jpg'));
  // Deeper than a Downloads child and its subfolders: not looked at.
  write(path.join(dir, 'Deep', 'a', 'b', 'Buried', 'Buried.exe'));
  write(path.join(dir, 'Deep', 'a', 'b', 'Buried', 'steam_api64.dll'));
  return dir;
}

function withStubs(stubs, fn) {
  const originals = stubs.map(([target, key]) => [target, key, target[key]]);
  for (const [target, key, value] of stubs) target[key] = value;
  return Promise.resolve()
    .then(fn)
    .finally(() => {
      for (const [target, key, value] of originals) target[key] = value;
    });
}

test('only the game folders of Downloads are found, never installers, archives, tools or random folders', () => {
  const dir = fakeDownloads();
  const found = downloadsGames.gameFoldersIn(dir).map((game) => path.relative(dir, game));
  assert.deepEqual(found.sort(), ['Real Game', path.join('Wrapped Game v1.0', 'Wrapped Game'), 'Unity Game'].sort());
});

test('a game whose executable sits in its engine folder still counts', () => {
  const dir = makeTempDir('aw-downloads-engine-');
  write(path.join(dir, 'Engine Game', 'x64', 'EngineGame.exe'));
  write(path.join(dir, 'Engine Game', 'x64', 'steam_api64.dll'));
  assert.deepEqual(downloadsGames.gameFoldersIn(dir), [path.join(dir, 'Engine Game')]);
});

test('the Downloads folder is the shell folder when it was moved, else <home>/Downloads', () => {
  const home = makeTempDir('aw-downloads-home-');
  const moved = makeTempDir('aw-downloads-moved-');
  fs.mkdirSync(path.join(home, 'Downloads'));
  const host = (shell) => ({
    kind: 'native',
    env: { USERPROFILE: home },
    regValue: (hive, key, name) => (hive === 'HKCU' && key === SHELL_FOLDERS_KEY && name === downloadsGames.DOWNLOADS_FOLDER_ID ? shell : null),
    localPath: (p) => p,
  });
  assert.deepEqual(downloadsGames.downloadsFolders([host(moved)]), [moved]);
  assert.deepEqual(downloadsGames.downloadsFolders([host(null)]), [path.join(home, 'Downloads')]);
  // The same folder through two hosts is one folder; a folder that does not exist is none.
  assert.deepEqual(downloadsGames.downloadsFolders([host(moved), host(moved), host(path.join(home, 'missing'))]), [moved]);
});

test('on Linux the Downloads folder is XDG_DOWNLOAD_DIR, else ~/Downloads', () => {
  const home = makeTempDir('aw-downloads-xdg-');
  const saved = process.env.XDG_CONFIG_HOME;
  delete process.env.XDG_CONFIG_HOME;
  try {
    const linuxHost = { kind: 'linux', env: { USERPROFILE: home } };
    fs.mkdirSync(path.join(home, 'Downloads'));
    assert.deepEqual(downloadsGames.downloadsFolders([linuxHost]), [path.join(home, 'Downloads')]);
    fs.mkdirSync(path.join(home, 'Téléchargements'));
    write(path.join(home, '.config', 'user-dirs.dirs'), 'XDG_DOWNLOAD_DIR="$HOME/Téléchargements"\n');
    assert.deepEqual(downloadsGames.downloadsFolders([linuxHost]).map(path.normalize), [path.join(home, 'Téléchargements')]);
  } finally {
    if (saved === undefined) delete process.env.XDG_CONFIG_HOME;
    else process.env.XDG_CONFIG_HOME = saved;
  }
});

test('Smart Find offers the Downloads folder only when a game is in it', async () => {
  const withGame = fakeDownloads();
  const withoutGame = makeTempDir('aw-downloads-none-');
  write(path.join(withoutGame, 'Some Installer', 'setup.exe'));
  write(path.join(withoutGame, 'Game.zip'));
  const stubs = (folders) => [
    [saveRoots, 'discoverLibraryRoots', async () => []],
    [launcherLibraries, 'discoverLauncherLibraryRoots', () => []],
    [downloadsGames, 'downloadsFolders', () => folders],
  ];
  await withStubs(stubs([withGame]), async () => {
    assert.deepEqual(await libraryDirs.findEntries(), [{ path: withGame, origin: 'auto', enabled: true, detector: 'Downloads folder' }]);
  });
  await withStubs(stubs([withoutGame]), async () => {
    assert.deepEqual(await libraryDirs.findEntries(), []);
  });
});

// The library scan over a Downloads root, in a throwaway profile.
async function scanWith(downloads, origin) {
  const userData = makeTempDir('aw-downloads-user-');
  const envRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-downloads-env-'));
  const keys = ['USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'PUBLIC', 'PROGRAMDATA', 'HOME', 'XDG_DATA_HOME', 'XDG_CONFIG_HOME', 'WINEPREFIX'];
  const oldEnv = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  for (const key of ['XDG_DATA_HOME', 'XDG_CONFIG_HOME', 'WINEPREFIX']) delete process.env[key];
  process.env.USERPROFILE = envRoot;
  process.env.HOME = envRoot;
  process.env.APPDATA = path.join(envRoot, 'AppData', 'Roaming');
  process.env.LOCALAPPDATA = path.join(envRoot, 'AppData', 'Local');
  process.env.PUBLIC = path.join(envRoot, 'Public');
  process.env.PROGRAMDATA = path.join(envRoot, 'ProgramData');
  for (const dir of [process.env.APPDATA, process.env.LOCALAPPDATA, path.join(process.env.PUBLIC, 'Desktop'), process.env.PROGRAMDATA]) fs.mkdirSync(dir, { recursive: true });
  try {
    return await withStubs([[downloadsGames, 'downloadsFolders', () => [downloads]]], async () => {
      achievements.initDebug({ isDev: false, userDataPath: userData });
      await libraryDirs.save([{ path: downloads, origin, enabled: true }]);
      return achievements.detectInstalledAppids({ achievement_source: { steamEmu: true }, steam: { main: null } });
    });
  } finally {
    for (const [key, value] of Object.entries(oldEnv)) {
      if (value == null) delete process.env[key];
      else process.env[key] = value;
    }
    fs.rmSync(envRoot, { recursive: true, force: true });
  }
}

test('the library scan takes the games of a Downloads folder Smart Find added, and nothing else there', async () => {
  const downloads = makeTempDir('aw-downloads-scan-');
  write(path.join(downloads, 'Real Game', 'RealGame.exe'));
  write(path.join(downloads, 'Real Game', 'steam_api64.dll'));
  write(path.join(downloads, 'Some Game [Repack]', 'setup.exe'));
  write(path.join(downloads, 'Some Game [Repack]', 'data-01.bin'));
  write(path.join(downloads, 'Portable Tool', 'PortableTool.exe'));
  write(path.join(downloads, 'Random Folder', 'notes.txt'));
  write(path.join(downloads, 'Game.zip'));

  const found = await scanWith(downloads, 'auto');
  assert.equal(found.filter((id) => String(id).startsWith('local-')).length, 1, `found ${JSON.stringify(found)}`);
});

test('a Downloads folder the user added by hand stays a library like any other', async () => {
  const downloads = makeTempDir('aw-downloads-manual-');
  write(path.join(downloads, 'Real Game', 'RealGame.exe'));
  write(path.join(downloads, 'Real Game', 'steam_api64.dll'));
  write(path.join(downloads, 'Portable Game', 'PortableGame.exe'));

  const found = await scanWith(downloads, 'manual');
  assert.equal(found.filter((id) => String(id).startsWith('local-')).length, 2, `found ${JSON.stringify(found)}`);
});
