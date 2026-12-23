'use strict';

// #309: games bought on GOG and added by hand, or with no achievements, were filed under PC.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Module = require('node:module');
const test = require('node:test');
const { peBytes } = require('../helpers/fakePe.js');

const envRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-gog-copy-'));
for (const name of ['APPDATA', 'LOCALAPPDATA', 'PROGRAMDATA', 'PUBLIC', 'USERPROFILE', 'HOME']) process.env[name] = path.join(envRoot, name);
const userData = path.join(envRoot, 'UserData');
process.env.AW_USER_DATA = userData;
fs.mkdirSync(path.join(userData, 'logs'), { recursive: true });

const originalLoad = Module._load;
Module._load = function load(request, parent, isMain) {
  if (request === '@electron/remote' || request.startsWith('@electron/remote/')) return { app: { getPath: () => userData } };
  return originalLoad.call(this, request, parent, isMain);
};
const achievements = require('../../app/parser/achievements.js');
Module._load = originalLoad;
const steam = require('../../app/parser/steam.js');
const { platformChoiceOf } = require('../../app/util/platformGroups.js');

achievements.initDebug({ isDev: false, userDataPath: userData });
steam.findAppidByName = async () => null;
steam.getGameData = async () => ({ name: 'Batman', appid: '208650', img: {}, achievement: { total: 1, list: [{ name: 'A', displayName: 'A', description: 'a' }] } });
test.after(() => fs.rmSync(envRoot, { recursive: true, force: true }));

const option = { achievement_source: { steamEmu: true }, steam: { main: null }, achievement: { lang: 'english', showHidden: true }, emulator: { autoApplyNewGames: false }, fastStart: true };
const load = (record) => achievements.getSavedAchievementsForAppid(option, record, [record]);

// The Witcher Enhanced Edition's layout: the program in System, GOG's marker at the root.
function install(name, { gog = true, emulator = false } = {}) {
  const root = path.join(envRoot, 'Games', name);
  const exe = path.join(root, 'System', 'game.exe');
  fs.mkdirSync(path.dirname(exe), { recursive: true });
  fs.writeFileSync(exe, peBytes(4096));
  if (gog) fs.writeFileSync(path.join(root, 'goggame-1207658924.info'), '{"gameId":"1207658924"}');
  if (emulator) fs.mkdirSync(path.join(path.dirname(exe), 'steam_settings'));
  return { root, exe };
}
const manual = (name, exe, storeAppId = '') => ({
  appid: `manual-${name}`, name, source: 'Manual', steamappid: storeAppId || undefined,
  data: { type: 'manual', gameDir: path.dirname(exe), exe, exeAuthoritative: true, platform: 'PC', storeAppId },
});

test('a GOG game added by hand is filed under GOG, with or without a Steam list', async () => {
  const { exe } = install('witcher');
  assert.equal(platformChoiceOf(await load(manual('witcher', exe)), null), 'gog');
  assert.equal(platformChoiceOf(await load(manual('witcher', exe, '20900')), null), 'gog');
});

test('a Steam emulator in the folder keeps it under Steam, and another store says nothing', async () => {
  const emulated = install('batman', { emulator: true });
  assert.equal(platformChoiceOf(await load(manual('batman', emulated.exe, '208650')), null), '');
  const plain = install('plain', { gog: false });
  assert.equal(platformChoiceOf(await load(manual('plain', plain.exe)), null), '');
});

test('an unconfigured install with the marker is filed under GOG', async () => {
  const { root, exe } = install('arkham');
  const game = await load({ appid: 'local-1', name: 'Arkham', source: 'Unconfigured', data: { type: 'unconfigured', gameDir: root, exe } });
  assert.equal(platformChoiceOf(game, null), 'gog');
});
