'use strict';

/*
  Settings > Sources > Rockstar on Played: an uninstalled game stays in the library when the connected
  account has an unlock in it. A real scan, with the main process's answer invented.
*/

require('../helpers/offline.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test, beforeEach } = require('node:test');
const { libraryScan, unlockedOf } = require('../helpers/libraryScan.js');
const { metadataBytes } = require('../helpers/rockstarMetadata.js');

let awarded = {};
const library = libraryScan('rockstar-played', { invoke: async (channel) => (channel === 'rockstar:awarded' ? { ok: true, awarded } : null) });

const { hostPaths } = require('../../app/util/winHosts.js');
const NAMES = ['Feel The Payne', 'Serious Payne', 'Maximum Payne'];
const APPID = 'rockstar-max-payne-3';
const account = path.join(library.userData, 'cfg', 'rockstar-auth.json');

function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

write(path.join(library.temp, 'Documents', 'Rockstar Games', 'Social Club', 'Titles', 'Max Payne 3', 'metadata.dat'), metadataBytes(NAMES));
const list = NAMES.map((displayName, i) => ({ name: `ACH_${i + 1}`, displayName, description: '', hidden: 0, icon: '', icongray: '' }));
write(path.join(library.userData, 'steam_cache', 'schema', 'english', '204100.db'), JSON.stringify({ name: 'Max Payne 3', appid: 204100, img: {}, achievement: { total: 3, list } }));

const card = async (level) => (await library.scan({ rockstarOfficial: level })).find((game) => game.appid === APPID);

beforeEach(() => {
  awarded = { 2: 1700000000 };
  write(account, 'sealed');
});

test('a game played and uninstalled keeps its card and its unlocks', async () => {
  const game = await card(2);
  assert.ok(game, 'listed');
  assert.equal(game.name, 'Max Payne 3');
  assert.deepEqual(unlockedOf(game), ['ACH_2']);
  assert.equal(game.installed, false);
});

test('Installed, or no account, lists only what is on this PC', async () => {
  assert.equal(await card(1), undefined);
  fs.rmSync(account);
  assert.equal(await card(2), undefined);
});

test('a trace of a game the account has no unlock in makes no card', async () => {
  awarded = {};
  assert.equal(await card(2), undefined);
});

test("the Watchdog's old copy of the Steam release does not hide the played game", async () => {
  write(path.join(library.userData, 'steam_cache', 'data', '204100.db'), JSON.stringify([{ name: 'ACH_1', Achieved: 1, UnlockTime: 1600000000 }]));
  const games = await library.scan({ rockstarOfficial: 2, importCache: true });
  assert.deepEqual(games.map((game) => game.appid), [APPID]);
});

test('a game the launcher had installed keeps its card beside a Steam copy of it', async () => {
  const [save] = hostPaths('APPDATA', 'GSE Saves', '204100', 'achievements.json');
  write(save, JSON.stringify({ ACH_1: { earned: true, earned_time: 1600000000 } }));
  const shown = async () => (await library.scan({ rockstarOfficial: 2, steamEmu: true })).map((game) => String(game.appid)).sort();
  assert.deepEqual(await shown(), ['204100']);
  write(path.join(library.userData, 'cfg', 'gameIndex.json'), JSON.stringify([{ appid: APPID, name: 'Max Payne 3', binary: 'MaxPayne3.exe', source: 'Rockstar Games' }]));
  assert.deepEqual(await shown(), ['204100', APPID]);
});
