'use strict';

// Greeny's text files on a Switch SD card: found in every card layout, shown in the player's
// language, never confused with TrophyNX's list, and a damaged file loses no known unlock.

require('../helpers/offline.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { libraryScan, unlockedOf } = require('../helpers/libraryScan.js');
const { file, writeInfo, writeUnlocked } = require('../helpers/greeny.js');
const trophynxFiles = require('../helpers/trophynx.js');

const library = libraryScan('greeny');
const greeny = require('../../app/parser/greeny.js');
const userDir = require('../../app/parser/userDir.js');
const PlaytimeTracking = require('../../app/parser/playtime.js');
const { helpLinks } = require('../../app/util/gameLinks.js');
const { nintendoBadgeText } = require('../../app/util/sourceIdentity.js');

const TITLE = '01007EF00011E000';
const PORT = '05000000000000AB';
const T0 = 1766300000;

function card(name, parts = ['config', 'greeny']) {
  const root = path.join(library.temp, name);
  return { root, dataDir: path.join(root, ...parts) };
}

function setFolders(...dirs) {
  fs.writeFileSync(path.join(library.userData, 'cfg', 'userdir.db'), JSON.stringify(dirs.map((dir) => ({ path: dir, enabled: true }))));
}

const gameOf = (games, titleId) => games.find((game) => game.appid === `greeny-${titleId}`);
const entry = (game, name) => game.achievement.list.find((a) => a.name === name);

test('a card shows its Greeny games with unlocks, dates, tiers, progress and last played', async () => {
  const { root, dataDir } = card('full');
  writeInfo(dataDir, TITLE);
  writeUnlocked(dataDir, TITLE, [['first_shrine', T0]]);
  file(dataDir, 'progress', TITLE, 'all_towers 7\n');
  file(dataDir, 'played', TITLE, `${T0 + 60}\n`);
  writeInfo(dataDir, PORT);
  setFolders(root);

  const games = await library.scan({ trophynx: true });
  const game = gameOf(games, TITLE);
  assert.ok(game && gameOf(games, PORT), 'the game and the homebrew port (05...) are both listed');
  assert.deepEqual([game.name, game.source, game.achievement.total], ['Aventura Inventada', 'Greeny', 3]);
  assert.deepEqual(unlockedOf(game), ['first_shrine']);
  assert.equal(entry(game, 'first_shrine').UnlockTime, T0);
  assert.deepEqual(game.achievement.list.map((a) => a.type), ['B', 'S', 'G']);
  assert.equal(entry(game, 'first_shrine').displayName, 'First shrine');
  assert.equal(entry(game, 'all_towers').description, 'Activate 15 towers (7)');
  assert.equal(entry(game, 'solo_es').displayName, 'Solo en español', 'no English text: the Spanish one');
  assert.equal(PlaytimeTracking.ofGame(game).lastplayed, T0 + 60);

  assert.deepEqual(unlockedOf(await library.overlayGame({ trophynx: true }, game.appid)), ['first_shrine'], 'the in-game overlay agrees');

  const spanish = gameOf(await library.scan({ trophynx: true }, { lang: 'spanish' }), TITLE);
  assert.equal(entry(spanish, 'first_shrine').displayName, 'Primer santuario');
  assert.equal(gameOf(await library.scan({ trophynx: false }), TITLE), undefined, 'off with the TrophyNX switch');
  assert.deepEqual(library.askedForGames(), [], 'nothing is asked of the network');
});

test('a game in both TrophyNX and Greeny is two cards, each with its own unlocks', async () => {
  const { root, dataDir } = card('both');
  const trophynxDir = path.join(root, 'switch', 'TrophyNX');
  trophynxFiles.writeSnapshot(trophynxDir, TITLE, 'Aventura Inventada', [{ id: 'first_shrine', name: 'Shrine' }, { id: 'slate', name: 'Slate' }]);
  trophynxFiles.writeStore(trophynxDir, { [`${TITLE}/slate`]: T0 });
  writeInfo(dataDir, TITLE);
  writeUnlocked(dataDir, TITLE, [['first_shrine', T0]]);
  setFolders(root);
  const games = await library.scan({ trophynx: true });
  assert.deepEqual(unlockedOf(gameOf(games, TITLE)), ['first_shrine']);
  assert.deepEqual(unlockedOf(games.find((game) => game.appid === `switch-${TITLE}`)), ['slate']);
});

test('an unlock file cut short, emptied or deleted keeps the unlocks AW has shown', async () => {
  const { root, dataDir } = card('cut');
  writeInfo(dataDir, TITLE);
  const unlocked = writeUnlocked(dataDir, TITLE, [['first_shrine', T0], ['all_towers', T0 + 5]]);
  setFolders(root);
  const sources = { trophynx: true, importCache: true };
  await library.scan(sources);
  for (const damage of [() => fs.writeFileSync(unlocked, 'first_sh'), () => fs.writeFileSync(unlocked, ''), () => fs.rmSync(unlocked)]) {
    damage();
    const game = gameOf(await library.scan(sources), TITLE);
    assert.deepEqual(unlockedOf(game), ['all_towers', 'first_shrine']);
    assert.equal(entry(game, 'all_towers').UnlockTime, T0 + 5);
  }
});

test('the folder is found at the card root, as config, as greeny itself and in an emulator SD folder', async () => {
  for (const [name, parts] of [['r', ['config', 'greeny']], ['c', ['greeny']], ['g', []], ['ryu', ['sdcard', 'config', 'greeny']], ['yuzu', ['user', 'sdmc', 'Config', 'Greeny']]]) {
    const { root, dataDir } = card(`layout-${name}`, parts);
    writeInfo(dataDir, TITLE);
    assert.deepEqual(greeny.scan(root).map((record) => record.appid), [`greeny-${TITLE}`], name);
    assert.equal((await userDir.diagnose(root)).accepted, true, name);
  }
});

test('malformed, huge or hostile files never throw and never invent an unlock', async () => {
  const { root, dataDir } = card('bad');
  assert.deepEqual(greeny.scan(path.join(root, 'nowhere')), []);
  const data = { dataDir, titleId: TITLE };
  writeInfo(dataDir, TITLE, '\uFEFF[ok]\r\nname = Fine\r\n[../../evil]\r\nname = Evil\r\n[ok]\r\nname = Again\r\npoints = 99999999\r\n= nothing\r\n[other]\r\n');
  file(dataDir, 'unlocked', TITLE, '../../evil|1766300000|1\nok|99999999999999|1\nok|5|1\n|||\nbinary\u0000|1|1\nother|17663\n');
  file(dataDir, 'progress', TITLE, 'ok -5\nok many\nother 3 4\n');
  file(dataDir, 'played', TITLE, 'yesterday');
  file(dataDir, 'info', 'NOTATITLE', '[x]\nname = x\n');
  assert.equal(greeny.scan(root).length, 1);
  const game = await greeny.getGameData(data, 'english');
  assert.deepEqual(game.achievement.list.map((a) => [a.name, a.displayName]), [['ok', 'Fine'], ['other', 'other']]);
  assert.equal(game.lastPlayed, 0);
  assert.deepEqual((await greeny.getAchievements(data)).map((a) => [a.id, a.earned_time]), [['ok', 0], ['other', 0]], 'an impossible date is no date');

  file(dataDir, 'unlocked', TITLE, 'ok|1766300000|1\n'.repeat(80000));
  assert.deepEqual(await greeny.getAchievements(data), []);
  file(dataDir, 'info', TITLE, 'x'.repeat(2 * 1024 * 1024));
  assert.deepEqual(greeny.scan(root), []);
});

test('its .grx definitions are never opened and nothing is written on the card', async (t) => {
  const { root, dataDir } = card('readonly');
  writeInfo(dataDir, TITLE);
  writeUnlocked(dataDir, TITLE, [['first_shrine', T0]]);
  fs.mkdirSync(path.join(dataDir, 'games'));
  fs.writeFileSync(path.join(dataDir, 'games', `${TITLE}.grx`), 'secret');
  setFolders(root);
  const opened = [];
  const { readFileSync, openSync } = fs;
  t.after(() => Object.assign(fs, { readFileSync, openSync }));
  fs.readFileSync = (name, ...rest) => (opened.push(String(name)), readFileSync(name, ...rest));
  fs.openSync = (name, ...rest) => (opened.push(String(name)), openSync(name, ...rest));
  const before = fs.readdirSync(root, { recursive: true }).sort();
  await library.scan({ trophynx: true });
  assert.ok(opened.some((name) => name.endsWith(`${TITLE}.txt`)));
  assert.equal(opened.some((name) => name.endsWith('.grx')), false);
  assert.deepEqual(fs.readdirSync(root, { recursive: true }).sort(), before);
});

test('its credit and link are on the game page and in the badge tooltip', () => {
  assert.equal(nintendoBadgeText('Greeny'), 'Greeny');
  assert.equal(nintendoBadgeText('TrophyNX'), 'TrophyNX');
  const credit = (source) => helpLinks({ name: 'Aventura', source }).filter((link) => link.label === 'Achievements by Greeny');
  assert.deepEqual(credit('Greeny').map((link) => link.url), ['https://github.com/JhondyDario/Greeny']);
  assert.deepEqual(credit('TrophyNX'), []);
});
