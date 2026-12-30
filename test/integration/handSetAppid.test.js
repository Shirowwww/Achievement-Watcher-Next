'use strict';

// The card of the appid a crack uses must not come back from remembered unlocks once the game was
// given its own appid by hand, and that crack's save stays read, watched and resettable (#295).

require('../helpers/offline.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { libraryScan } = require('../helpers/libraryScan');

const library = libraryScan('override-remembered');
const appidOverride = require('../../app/parser/appidOverride.js');
const libraryDirs = require('../../app/parser/libraryDirs.js');
const achievementReset = require('../../app/parser/achievementReset.js');
const saveRedirects = require('../../app/util/saveRedirects.js');
const shortcutSaveIds = require('../../app/util/shortcutSaveIds.js');

const CRACK_ID = '740050';
const OWN_ID = '740051';

function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

function schema(userData, appid, name) {
  const list = [{ name: 'WIN', displayName: 'Win', description: '', hidden: 0, icon: '', icongray: '' }];
  write(path.join(userData, 'steam_cache', 'schema', 'english', `${appid}.db`), JSON.stringify({ name, appid, img: {}, achievement: { total: 1, list } }));
}

test('the crack’s own appid leaves no card behind', async () => {
  const { temp, userData } = library;
  const games = path.join(temp, 'Games');
  const dir = path.join(games, 'Bonus Game');
  write(path.join(dir, 'Game.exe'), Buffer.concat([Buffer.from('MZ'), Buffer.alloc(600)]));
  write(path.join(dir, 'steam_api64.dll'), 'scene runtime');
  write(path.join(dir, 'steam_emu.ini'), `[Settings]\r\nAppId=${CRACK_ID}\r\n### Game data is stored at %PUBLIC%\\Documents\\Steam\\RUNE\\${CRACK_ID}\r\n`);
  write(path.join(temp, 'Public', 'Documents', 'Steam', 'RUNE', CRACK_ID, 'achievements.ini'), '[WIN]\r\nAchieved=1\r\nUnlockTime=1793000000\r\n');
  schema(userData, CRACK_ID, 'Main Game');
  schema(userData, OWN_ID, 'Bonus Game');
  await libraryDirs.save([{ path: games, origin: 'manual', enabled: true }]);
  const sources = { steamEmu: true, importCache: true };
  const shown = async () => (await library.scan(sources)).map((game) => [String(game.appid), game.achievement.unlocked]).filter(([appid]) => [CRACK_ID, OWN_ID].includes(appid));

  assert.deepEqual(await shown(), [[CRACK_ID, 1]]);
  const watchdog = require('../../app/parser/watchdog.js');
  write(watchdog.baselineFile(userData, CRACK_ID), JSON.stringify([{ name: 'WIN', Achieved: true, UnlockTime: 1793000000 }]));
  appidOverride.set(dir, OWN_ID);
  write(path.join(dir, 'steam_settings', 'steam_appid.txt'), OWN_ID);

  assert.deepEqual(await shown(), [[OWN_ID, 1]]);
});

const CRACKS = [
  { kind: 'portable RUNE', ids: ['740060', '740061'], config: 'steam_emu.ini', settings: 'AppId=740060', save: ['Steam', 'RUNE', '740060'] },
  { kind: 'ALI213', ids: ['740070', '740071'], config: 'ALI213.ini', settings: 'AppID=740070\r\nPlayerName=P\r\nSaveType=0', save: ['Profile', 'P', 'Stats'] },
];

for (const { kind, ids, config, settings, save } of CRACKS) {
  test(`a ${kind} save beside the game follows the appid set by hand`, async () => {
    const { temp, userData } = library;
    const [crackId, ownId] = ids;
    const games = path.join(temp, `Games ${crackId}`);
    const dir = path.join(games, 'Bonus Game');
    const saveFile = path.join(dir, ...save, 'achievements.ini');
    write(path.join(dir, 'Game.exe'), Buffer.concat([Buffer.from('MZ'), Buffer.alloc(600)]));
    write(path.join(dir, 'steam_api64.dll'), 'scene runtime');
    write(path.join(dir, config), `[Settings]\r\n${settings}\r\n`);
    write(saveFile, '[WIN]\r\nAchieved=1\r\nUnlockTime=1793000000\r\n');
    schema(userData, crackId, 'Main Game');
    schema(userData, ownId, 'Bonus Game');
    await libraryDirs.save([{ path: games, origin: 'manual', enabled: true }]);
    appidOverride.set(dir, ownId);
    write(path.join(dir, 'steam_settings', 'steam_appid.txt'), ownId);

    const list = await library.scan({ steamEmu: true });

    const card = list.find((game) => String(game.appid) === ownId);
    assert.equal(card.achievement.unlocked, 1);
    assert.ok(!list.some((game) => String(game.appid) === crackId), 'one card');
    assert.deepEqual(achievementReset.plan(card, { library: list }).files.map((file) => file.path), [saveFile]);
    const watched = saveRedirects.sceneSaves(saveRedirects.redirectsFile(userData)).find((scene) => scene.dir === path.dirname(saveFile));
    assert.equal(shortcutSaveIds.appidFor(shortcutSaveIds.read(shortcutSaveIds.idsFile(userData)), watched.appid), ownId);
  });
}
