'use strict';

/*
  Heroic's GOG files (util/heroicGog.js), faked on disk: found under %APPDATA% on Windows (through a
  stubbed host) and under XDG config or Flatpak on Linux, read field by field, never written.
*/

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const heroicGog = require('../../app/util/heroicGog.js');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-heroic-gog-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

const GALAXY = '46899977096215655';

function writeHeroic(dir, { auth = true, username = 'Tester' } = {}) {
  const store = path.join(dir, 'gog_store');
  fs.mkdirSync(store, { recursive: true });
  fs.mkdirSync(path.join(dir, 'store_cache'), { recursive: true });
  if (auth) {
    const galaxy = { access_token: 'a'.repeat(40), refresh_token: 'r'.repeat(40), user_id: '48628349957132247', expires_in: 3600, loginTime: 1700000000 };
    fs.writeFileSync(path.join(store, 'auth.json'), JSON.stringify({ [GALAXY]: galaxy, '50225266424144145': { access_token: 'g'.repeat(40) } }));
  }
  fs.writeFileSync(path.join(store, 'config.json'), JSON.stringify({ userData: { username } }));
  const games = [
    { app_name: '1207658924', title: 'Unreal Tournament 2004', install: {} },
    { app_name: '1207658925', title: 'A DLC', install: { is_dlc: true } },
    { app_name: 'not-an-id', title: 'Broken' },
    { app_name: '1207658924', title: 'Duplicate' },
  ];
  fs.writeFileSync(path.join(dir, 'store_cache', 'gog_library.json'), JSON.stringify({ games }));
  const installDir = path.join(tmp, 'Games', 'UT2004');
  fs.mkdirSync(installDir, { recursive: true });
  const installed = [
    { appName: '1207658924', install_path: installDir, executable: 'System/UT2004.exe', is_dlc: false },
    { appName: '1207658930', install_path: installDir, executable: '../../outside.exe', is_dlc: false },
    { appName: '1207658931', install_path: 'relative/path', executable: 'x.exe' },
  ];
  fs.writeFileSync(path.join(store, 'installed.json'), JSON.stringify({ installed }));
  return { installDir };
}

test('Windows: Heroic is found under each native host’s APPDATA', () => {
  const appData = path.join(tmp, 'win', 'AppData', 'Roaming');
  writeHeroic(path.join(appData, 'heroic'));
  const hosts = [
    { kind: 'native', env: { APPDATA: appData } },
    { kind: 'wsl', env: { APPDATA: path.join(tmp, 'elsewhere') } },
  ];
  const dirs = heroicGog.heroicDirs({ platform: 'win32', hosts });
  assert.deepEqual(dirs, [path.join(appData, 'heroic')]);
  const found = heroicGog.detect({ platform: 'win32', hosts });
  assert.deepEqual(found, [{ dir: path.join(appData, 'heroic'), userId: '48628349957132247', displayName: 'Tester' }]);
});

test('Linux: Heroic is found in XDG config and in its Flatpak folder', () => {
  const home = path.join(tmp, 'linux-home');
  const env = { XDG_CONFIG_HOME: path.join(home, '.config') };
  const flatpak = path.join(home, '.var', 'app', 'com.heroicgameslauncher.hgl', 'config', 'heroic');
  writeHeroic(flatpak, { username: 'Flat' });
  fs.mkdirSync(path.join(home, '.config', 'heroic'), { recursive: true });
  const dirs = heroicGog.heroicDirs({ platform: 'linux', env, home });
  assert.deepEqual(dirs, [path.join(home, '.config', 'heroic'), flatpak]);
  const found = heroicGog.detect({ platform: 'linux', env, home });
  assert.equal(found.length, 1, 'the native folder holds no GOG sign-in');
  assert.equal(found[0].dir, flatpak);
  assert.equal(found[0].displayName, 'Flat');
  assert.deepEqual(heroicGog.heroicDirs({ platform: 'darwin' }), []);
});

test('Heroic’s token is dated from its own login time and never rewritten', () => {
  const dir = path.join(tmp, 'read-only', 'heroic');
  writeHeroic(dir);
  const before = fs.readFileSync(path.join(dir, 'gog_store', 'auth.json'), 'utf8');
  const auth = heroicGog.readGalaxyAuth(dir);
  assert.equal(auth.userId, '48628349957132247');
  assert.equal(auth.expiresAt, 1700000000 * 1000 + 3600e3);
  assert.equal(fs.readFileSync(path.join(dir, 'gog_store', 'auth.json'), 'utf8'), before);
  assert.equal(heroicGog.readGalaxyAuth(path.join(tmp, 'nowhere')), null);
});

test('the library leaves DLC and junk out; installs stay inside their folder', () => {
  const dir = path.join(tmp, 'lists', 'heroic');
  const { installDir } = writeHeroic(dir);
  assert.deepEqual(heroicGog.ownedGames(dir), [{ productId: '1207658924', title: 'Unreal Tournament 2004' }]);
  const installs = heroicGog.installedGames([dir]);
  assert.deepEqual([...installs.keys()], ['1207658924', '1207658930']);
  assert.equal(installs.get('1207658924').executable, path.join(installDir, 'System', 'UT2004.exe'));
  assert.equal(installs.get('1207658930').executable, '', 'an executable outside the game folder is dropped');
});

test('a signed-out Heroic offers nothing', () => {
  const appData = path.join(tmp, 'signed-out');
  writeHeroic(path.join(appData, 'heroic'), { auth: false });
  assert.deepEqual(heroicGog.detect({ platform: 'win32', hosts: [{ kind: 'native', env: { APPDATA: appData } }] }), []);
});
