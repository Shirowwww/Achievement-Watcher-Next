'use strict';

/*
  Relocking and resetting a GOG game repaired with UniverseLAN, from the card the library's real scan
  gives: its unlocks go, its list, counters, cloud saves and every other game stay.
*/

require('../helpers/offline.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { libraryScan, unlockedOf } = require('../helpers/libraryScan.js');

const { temp, userData, scan } = libraryScan('universelan-reset');
const gogUniverseLan = require('../../app/parser/gogUniverseLan.js');
const manualGames = require('../../app/parser/manualGames.js');
const manualUnlock = require('../../app/parser/manualUnlock.js');
const achievementReset = require('../../app/parser/achievementReset.js');
const relock = require('../../app/parser/achievementRelock.js');
const steam = require('../../app/parser/steam.js');
const targets = require('../../app/util/achievementResetTargets.js');
const { peBytes } = require('../helpers/fakePe.js');

const GOG_ID = '1207659999';
const OTHER_ID = '1207650000';
const STEAM_ID = '999100';
const SOURCES = { gogOfficial: 1 };
const LIST = ['ACH_ONE', 'ACH_TWO', 'ACH_THREE'];
// As UniverseLAN's SimpleIni writes it: a BOM, CRLF, and only what the game has touched.
const section = (name, unlocked, time) => `[${name}]\r\nDescription = \r\nUnlocked = ${unlocked}\r\nUnlockTime = ${time}\r\nVisible = true\r\nVisibleWhileLocked = true\r\n\r\n\r\n`;
const SAVE = `\ufeff${section('ACH_ONE', true, 1790000000)}${section('ACH_TWO', true, 1790000100)}${section('ACH_THREE', false, 0)}`;
const STATS = '[Metadata]\r\nPlayTime = 120\r\n\r\n[Stats]\r\nkills = 7\r\n';

manualGames.setUserDataPath(userData);
manualUnlock.setUserDataPath(userData);
achievementReset.setUserDataPath(userData);
steam.findAppidByName = async () => null;
steam.getGameData = async ({ appID }) => {
  if (String(appID) !== STEAM_ID) throw new Error(`no schema for ${appID}`);
  return { name: 'Some GOG Game', appid: STEAM_ID, img: { header: 'h', portrait: 'p' }, achievement: { total: LIST.length, list: LIST.map((name) => ({ name, displayName: name, description: name })) } };
};

const dataDir = (id) => path.join(temp, 'LocalAppData', 'UniverseLAN', id, 'UniverseLANData');
const write = (file, text) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  return file;
};
const read = (file) => fs.readFileSync(file, 'utf8');
const saveOf = (id) => path.join(dataDir(id), 'Achievements.ini');

let root;
let kept;
test.beforeEach(() => {
  fs.rmSync(path.join(temp, 'LocalAppData'), { recursive: true, force: true });
  for (const id of [GOG_ID, STEAM_ID]) fs.rmSync(baseline(id), { force: true });
  for (const entry of manualGames.list()) manualGames.remove(entry.id);
  write(path.join(userData, 'steam_cache', 'gog.db'), JSON.stringify([{ gogid: GOG_ID, steamid: STEAM_ID }]));
  root = path.join(temp, 'Games', 'Some GOG Game');
  write(path.join(root, 'game.exe'), peBytes(4096));
  write(path.join(root, 'Galaxy64.dll'), 'dll');
  write(path.join(root, 'UniverseLANServer64.exe'), 'server');
  write(path.join(root, `goggame-${GOG_ID}.info`), JSON.stringify({ gameId: GOG_ID, rootGameId: GOG_ID, name: 'Some GOG Game' }));
  gogUniverseLan.recordInstall({ userDataPath: userData, gameDir: root, gogAppId: GOG_ID });
  write(saveOf(GOG_ID), SAVE);
  kept = {
    [write(path.join(dataDir(GOG_ID), 'Stats.ini'), STATS)]: STATS,
    // A game's own cloud save, under a name other emulators use for their unlocks.
    [write(path.join(dataDir(GOG_ID), 'Cloud', 'achievements.json'), '{"ACH_ONE":{"earned":true}}')]: '{"ACH_ONE":{"earned":true}}',
    [write(saveOf(OTHER_ID), SAVE)]: SAVE,
  };
});

const assertKept = () => {
  for (const [file, text] of Object.entries(kept)) assert.equal(read(file), text, file);
};
const baseline = (id) => achievementReset.baselineFile(id);

for (const byHand of [false, true]) {
  const card = byHand ? 'the hand-added card' : 'the GOG card';

  test(`one achievement is relocked from ${card}`, async () => {
    if (byHand) manualGames.upsert({ title: 'Some GOG Game', exe: path.join(root, 'game.exe'), platform: 'PC' });
    const games = await scan(SOURCES);
    assert.equal(games.length, 1);
    const [game] = games;
    assert.deepEqual(unlockedOf(game), ['ACH_ONE', 'ACH_TWO']);

    const plan = relock.plan(game, 'ACH_ONE', { gameRunning: false, library: games });
    assert.equal(plan.refusal, null);
    assert.deepEqual(plan.edits.map((edit) => edit.path), [saveOf(GOG_ID)]);
    assert.equal(plan.statUnknown, true, 'the counters are kept, and the dialog says so');
    assert.equal(relock.run(plan, { gameRunning: false }).ok, true);

    assert.equal(read(saveOf(GOG_ID)), SAVE.replace('Unlocked = true\r\nUnlockTime = 1790000000', 'Unlocked = false\r\nUnlockTime = 0'));
    assertKept();
    assert.deepEqual(unlockedOf((await scan(SOURCES))[0]), ['ACH_TWO']);
    assert.equal(relock.plan(game, 'ACH_ONE', { gameRunning: true, library: games }).refusal.reason, 'running', 'the game writes back what it holds');
  });

  test(`the whole game is reset from ${card}, which stays in the library, and a restore brings it back`, async () => {
    if (byHand) manualGames.upsert({ title: 'Some GOG Game', exe: path.join(root, 'game.exe'), platform: 'PC' });
    const games = await scan(SOURCES);
    const [game] = games;
    // The Watchdog maps UniverseLAN's GOG id to the Steam release and keeps its baseline under that id.
    write(baseline(STEAM_ID), JSON.stringify([{ name: 'ACH_ONE', Achieved: true, UnlockTime: 1790000000 }]));

    const plan = achievementReset.plan(game, { library: games });
    assert.equal(plan.supported, true);
    assert.deepEqual(plan.files.map((file) => [file.path, file.action]), [[saveOf(GOG_ID), targets.ACTION.RELOCK_INI]]);
    const result = achievementReset.run(plan);
    assert.equal(result.ok, true);

    assertKept();
    assert.equal(fs.existsSync(baseline(STEAM_ID)), false, 'an achievement earned again is announced');
    const after = await scan(SOURCES);
    assert.deepEqual(after.map((entry) => [entry.appid, entry.achievement.total, unlockedOf(entry)]), [[game.appid, 3, []]]);

    achievementReset.restore(plan.appid, result.backupId);
    assert.equal(read(saveOf(GOG_ID)), SAVE);
    assert.equal(fs.existsSync(baseline(STEAM_ID)), true);
  });
}

test('a hand-added card names the emulator whose save it took over, so that save can be relocked too', async () => {
  fs.rmSync(path.join(userData, 'cfg', 'gog-universelan-installs.json'));
  manualGames.upsert({ title: 'Some GOG Game', exe: path.join(root, 'game.exe'), platform: 'PC', storeAppId: STEAM_ID });
  const save = write(path.join(temp, 'Public', 'Documents', 'Steam', 'CODEX', STEAM_ID, 'achievements.ini'), '[ACH_ONE]\nAchieved=1\nUnlockTime=1790000000\n');
  const games = await scan({ steamEmu: 1 });
  fs.rmSync(path.join(temp, 'Public'), { recursive: true });
  const game = games.find((entry) => String(entry.appid).startsWith('manual-'));
  assert.deepEqual(unlockedOf(game), ['ACH_ONE']);
  assert.deepEqual(game.dataPaths.map((entry) => [path.resolve(entry.path), /manual/i.test(entry.source)]), [[path.dirname(save), false]]);
});

test('inside UniverseLANData only its own Achievements.ini is a target, whatever the source label', () => {
  const dir = 'C:\\Users\\X\\AppData\\Local\\UniverseLAN\\1\\UniverseLANData';
  assert.equal(targets.resetActionFor('Achievements.ini', 'gog', dir), targets.ACTION.RELOCK_INI);
  assert.equal(targets.resetActionFor('Achievements.ini', 'UniverseLAN', '/pfx/UniverseLAN/1/UniverseLANData'), targets.ACTION.RELOCK_INI);
  for (const [name, sub] of [['Stats.ini', ''], ['achievements.json', '\\Cloud'], ['Achievements.ini', '\\Local']]) {
    assert.equal(targets.resetActionFor(name, 'UniverseLAN', dir + sub), null, name + sub);
    assert.equal(relock.formatFor(name, 'UniverseLAN', dir + sub), null, name + sub);
  }
});
