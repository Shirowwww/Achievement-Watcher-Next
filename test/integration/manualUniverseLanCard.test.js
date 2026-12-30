'use strict';

/*
  A game added by hand whose GOG install was repaired with UniverseLAN is one card: the manual one,
  with the unlocks UniverseLAN writes. Played through the library's real scan.
*/

require('../helpers/offline.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { libraryScan, unlockedOf } = require('../helpers/libraryScan.js');

const { temp, userData, askedForGames, unchangedSinceScan, scan } = libraryScan('manual-universelan');
const achievements = require('../../app/parser/achievements.js');
const gameIndex = require('../../app/parser/gameIndex.js');
const gogUniverseLan = require('../../app/parser/gogUniverseLan.js');
const manualGames = require('../../app/parser/manualGames.js');
const steam = require('../../app/parser/steam.js');
const { dotState, STATE } = require('../../app/util/gameHealth.js');
const { platformChoiceOf } = require('../../app/util/platformGroups.js');
const { peBytes } = require('../helpers/fakePe.js');

const GOG_ID = '1423049311';
const STEAM_ID = '1091500';
const SOURCES = { gogOfficial: 1 };
const LIST = ['TheFool', 'TheLovers', 'TheHermit'];
const UNLOCKED = '[TheFool]\nUnlocked = true\nUnlockTime = 1790000000\n[TheLovers]\nUnlocked = false\nUnlockTime = 0\n';
const TEMPLATE = '[ExampleAchievement1Name]\nUnlocked = false\nUnlockTime = 0\n';

manualGames.setUserDataPath(userData);
let steamIdByName = STEAM_ID;
steam.findAppidByName = async () => steamIdByName;
steam.getGameData = async ({ appID }) => {
  if (String(appID) !== STEAM_ID) throw new Error(`no schema for ${appID}`);
  return { name: 'Cyberpunk 2077', appid: STEAM_ID, img: { header: 'h', portrait: 'p' }, achievement: { total: LIST.length, list: LIST.map((name) => ({ name, displayName: name, description: name })) } };
};

const iniFile = path.join(temp, 'LocalAppData', 'UniverseLAN', GOG_ID, 'UniverseLANData', 'Achievements.ini');
const writeIni = (text) => {
  fs.mkdirSync(path.dirname(iniFile), { recursive: true });
  fs.writeFileSync(iniFile, text);
};
const mapGogId = (rows) => {
  const file = path.join(userData, 'steam_cache', 'gog.db');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(rows));
};

function install(name, { fixed = true } = {}) {
  const root = path.join(temp, 'Games', name);
  const bin = path.join(root, 'bin', 'x64');
  fs.mkdirSync(bin, { recursive: true });
  const exe = path.join(bin, 'Cyberpunk2077.exe');
  fs.writeFileSync(exe, peBytes(4096));
  fs.writeFileSync(path.join(bin, 'Galaxy64.dll'), 'dll');
  fs.writeFileSync(path.join(root, `goggame-${GOG_ID}.info`), JSON.stringify({ gameId: GOG_ID, rootGameId: GOG_ID, name: 'Cyberpunk 2077' }));
  if (fixed) fs.writeFileSync(path.join(bin, 'UniverseLANServer64.exe'), 'server');
  return { root, exe, server: path.join(bin, 'UniverseLANServer64.exe') };
}

test.beforeEach(() => {
  steamIdByName = STEAM_ID;
  mapGogId([{ gogid: GOG_ID, steamid: STEAM_ID }]);
  for (const entry of manualGames.list()) manualGames.remove(entry.id);
  fs.rmSync(path.join(userData, 'cfg', 'gog-universelan-installs.json'), { force: true });
  fs.rmSync(path.join(temp, 'Games'), { recursive: true, force: true });
});

const addByHand = (exe) => manualGames.upsert({ title: 'Cyberpunk 2077', exe, platform: 'PC' });

test('a repaired GOG game added by hand is one card, the manual one, with the UniverseLAN unlocks', async () => {
  const { root, exe } = install('Cyberpunk 2077');
  const entry = addByHand(exe);
  writeIni(UNLOCKED);
  gogUniverseLan.recordInstall({ userDataPath: userData, gameDir: root, gogAppId: GOG_ID });

  const games = await scan(SOURCES);

  assert.deepEqual(games.map((game) => game.appid), [entry.id]);
  const [game] = games;
  assert.equal(game.steamappid, STEAM_ID, 'a popup under the Steam id finds this card');
  assert.equal(game.exe, exe);
  assert.equal(game.achievement.total, 3);
  assert.deepEqual(unlockedOf(game), ['TheFool']);
  assert.equal(game.achievement.list.find((item) => item.name === 'TheFool').UnlockTime, 1790000000);
  assert.equal(gameIndex.get(entry.id).binary, 'Cyberpunk2077.exe');
  assert.equal(gameIndex.get(GOG_ID), null, 'playtime has one owner');
  assert.equal(gogUniverseLan.findFixTarget({ gameDir: game.gameDir, exe, steamAppid: STEAM_ID }).root, root, 'the fix can be applied again');
  assert.equal(unchangedSinceScan(), true);
  writeIni(`${UNLOCKED}[TheHermit]\nUnlocked = true\nUnlockTime = 1790000100\n`);
  assert.equal(unchangedSinceScan(), false, 'a later unlock makes the stored library stale');
  assert.deepEqual(askedForGames(), []);
});

test('fixed over an earlier Steam emulator setup, nothing unlocked yet: one GOG card, not flagged', async () => {
  const { root, exe } = install('Cyberpunk 2077');
  fs.mkdirSync(path.join(path.dirname(exe), 'steam_settings'));
  fs.writeFileSync(path.join(path.dirname(exe), 'steam_api64.dll'), 'dll');
  const entry = addByHand(exe);
  writeIni(TEMPLATE);
  gogUniverseLan.recordInstall({ userDataPath: userData, gameDir: root, gogAppId: GOG_ID });

  const games = await scan(SOURCES);

  assert.deepEqual(games.map((game) => [game.appid, game.achievement.unlocked]), [[entry.id, 0]]);
  assert.equal(dotState(games[0]), STATE.READY);
  assert.equal(games[0].universeLan, true, 'Game Health leaves the Steam emulator out');
  assert.equal(platformChoiceOf(games[0], null), 'gog');
});

test('undone with nothing unlocked, the manual card is as before the fix; an earned unlock stays on it', async () => {
  const { root, exe, server } = install('Cyberpunk 2077', { fixed: false });
  const entry = addByHand(exe);
  const [before] = await scan(SOURCES);
  writeIni(TEMPLATE);
  gogUniverseLan.recordInstall({ userDataPath: userData, gameDir: root, gogAppId: GOG_ID });
  assert.equal(fs.existsSync(server), false);

  const undone = await scan(SOURCES);
  assert.deepEqual(undone, [before]);

  writeIni(UNLOCKED);
  const kept = await scan(SOURCES);
  assert.deepEqual(kept.map((game) => [game.appid, unlockedOf(game)]), [[entry.id, ['TheFool']]]);
  assert.equal(kept[0].universeLan, undefined);
});

test('the GOG id names the Steam release when the title does not, and a GOG-only game shows its own list', async () => {
  const { root, exe } = install('Cyberpunk 2077');
  addByHand(exe);
  writeIni(UNLOCKED);
  gogUniverseLan.recordInstall({ userDataPath: userData, gameDir: root, gogAppId: GOG_ID });
  steamIdByName = null;
  achievements.forgetInstallScanCache();

  const [viaGog] = await scan(SOURCES);
  assert.equal(viaGog.steamappid, STEAM_ID);

  mapGogId([{ gogid: GOG_ID, steamid: '' }]);
  const games = await scan(SOURCES);
  assert.equal(games.length, 1);
  assert.deepEqual(games[0].achievement.list.map((item) => item.name), ['TheFool', 'TheLovers']);
  assert.deepEqual(unlockedOf(games[0]), ['TheFool']);
});

test('a manual game in another folder does not merge with the repaired install', async () => {
  const fixed = install('Cyberpunk 2077');
  const other = install('Cyberpunk 2077 copy', { fixed: false });
  const entry = addByHand(other.exe);
  writeIni(UNLOCKED);
  gogUniverseLan.recordInstall({ userDataPath: userData, gameDir: fixed.root, gogAppId: GOG_ID });

  const games = await scan(SOURCES);

  assert.deepEqual(games.map((game) => game.appid).sort(), [GOG_ID, entry.id].sort());
  assert.deepEqual(unlockedOf(games.find((game) => game.appid === GOG_ID)), ['TheFool']);
  assert.deepEqual(unlockedOf(games.find((game) => game.appid === entry.id)), []);
});

// The folder an earlier Steam emulator setup left its files in, found again by the library scan.
function setUpForSteam({ root, exe }) {
  const settings = path.join(path.dirname(exe), 'steam_settings');
  fs.mkdirSync(settings);
  fs.writeFileSync(path.join(settings, 'steam_appid.txt'), STEAM_ID);
  fs.writeFileSync(path.join(path.dirname(exe), 'steam_api64.dll'), 'dll');
  return require('../../app/parser/libraryDirs.js').save([path.dirname(root)]);
}

test('a repaired GOG game found in a library folder is one card, and Game Health leaves the old Steam setup out', async () => {
  const game = install('Cyberpunk 2077');
  await setUpForSteam(game);
  writeIni(UNLOCKED);
  gogUniverseLan.recordInstall({ userDataPath: userData, gameDir: game.root, gogAppId: GOG_ID });

  const games = await scan({ ...SOURCES, steamEmu: 1 });

  assert.deepEqual(games.map((entry) => entry.appid), [GOG_ID]);
  assert.deepEqual(unlockedOf(games[0]), ['TheFool']);
  assert.equal(games[0].universeLan, true);
  assert.equal(dotState(games[0]), STATE.READY);
});

test('with the GOG fix undone, the Steam setup in the same folder keeps its own card', async () => {
  const game = install('Cyberpunk 2077', { fixed: false });
  await setUpForSteam(game);
  writeIni(UNLOCKED);
  gogUniverseLan.recordInstall({ userDataPath: userData, gameDir: game.root, gogAppId: GOG_ID });

  const games = await scan({ ...SOURCES, steamEmu: 1 });

  assert.ok(games.some((entry) => entry.appid === STEAM_ID));
  assert.ok(games.every((entry) => !entry.universeLan));
});

const { takeUniverseLanInstall, universeLanSaveOf, consolidateDiscoveryList } = achievements._internal;

test('the merge does not depend on discovery order and leaves the GOG account and Galaxy records alone', () => {
  const { root, exe } = install('Cyberpunk 2077');
  writeIni(UNLOCKED);
  gogUniverseLan.recordInstall({ userDataPath: userData, gameDir: root, gogAppId: GOG_ID });
  const official = { appid: GOG_ID, source: 'GOG', data: { type: 'gogOfficial', title: 'Cyberpunk 2077' } };
  const account = { appid: GOG_ID, source: 'GOG', data: { type: 'gogAccount', title: 'Cyberpunk 2077' } };
  const manual = { appid: 'manual-1', source: 'Manual', steamappid: STEAM_ID, data: { type: 'manual', gameDir: path.dirname(exe), exe } };
  const repaired = () => gogUniverseLan.scan({ userDataPath: userData, localAppData: path.join(temp, 'LocalAppData') })[0];
  for (const order of [[manual, repaired(), official, account], [official, account, repaired(), manual], [repaired(), manual, account, official]]) {
    const data = achievements._internal.copyDiscoveryList(order);
    const card = data.find((record) => record.data.type === 'manual');
    data.push(universeLanSaveOf(card, takeUniverseLanInstall(data, exe)));
    const listed = consolidateDiscoveryList(data);
    assert.deepEqual(listed.map((record) => record.appid).sort(), [GOG_ID, 'manual-1']);
    const byId = Object.fromEntries(listed.map((record) => [record.appid, record]));
    assert.equal(byId['manual-1'].data.type, 'manual');
    assert.equal(byId['manual-1']._sources.length, 2);
    assert.equal(byId[GOG_ID].data.type, 'gogOfficial');
    assert.deepEqual(byId[GOG_ID]._sources.map((source) => source.data.type).sort(), ['gogAccount', 'gogOfficial']);
  }
});
