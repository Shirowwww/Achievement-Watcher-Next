'use strict';

require('../helpers/offline.js');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { libraryScan, unlockedOf } = require('../helpers/libraryScan.js');

const { temp, userData, scan, unchangedSinceScan, foldersUnchangedSinceScan } = libraryScan('xbox-account');

function importedTitle(titleId, name, source, meta = {}) {
  const dir = path.join(userData, 'steam_cache', 'xbox', titleId);
  fs.mkdirSync(dir, { recursive: true });
  const list = [{ name: '1', displayName: 'First', description: '', hidden: 0, icon: '', icongray: '' }];
  fs.writeFileSync(path.join(dir, 'schema.json'), JSON.stringify({ titleId, name, source, meta, img: { header: 'https://x/h.png', portrait: 'https://x/p.png' }, achievement: { total: 1, list } }));
  fs.writeFileSync(path.join(dir, 'state.json'), JSON.stringify({ 1: { earned: true, earned_time: 1400000000 } }));
}

test('the library lists the games imported from the Xbox account, console ones when asked', async () => {
  importedTitle('3000', 'Invented PC Game', 'Xbox PC');
  importedTitle('1297287142', 'Invented 360 Game', 'Xbox 360', { console: true, x360: true });
  const listed = (games) => games.map((game) => `${game.name}: ${game.source}`).sort();

  assert.deepEqual(listed(await scan({ xboxPc: 3 })), ['Invented 360 Game: Xbox 360', 'Invented PC Game: Xbox PC']);
  assert.deepEqual(listed(await scan({ xboxPc: 2 })), ['Invented PC Game: Xbox PC']);
});

/*
  Forza Horizon 6 on OnlineFix (24/12/2026): 11 of 82 on the Xbox account, 0 of 57 in AW right after
  the import, because the scan was served from the walk made a moment before it.
*/
test('an import shows at once on the copy installed here, with what only Xbox lists', async () => {
  const sources = { steamEmu: true, xboxPc: 2 };
  const titles = ['Welcome', 'Stamp', 'Start'];
  const entry = (name, displayName) => ({ name, displayName, description: '', hidden: 0, icon: '', icongray: '' });
  const write = (file, value) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value));
  };
  const steamList = titles.map((title, index) => entry(`ACH_${index}`, title));
  write(path.join(userData, 'steam_cache', 'schema', 'english', '990001.db'), { appid: '990001', name: 'Invented Racer 6', img: {}, achievement: { total: 3, list: steamList } });
  write(path.join(temp, 'Public', 'Documents', 'OnlineFix', '990001', 'Stats', 'Stats.ini'), '[Stats]\nfoo=1\n');
  const racer = (games) => games.find((game) => game.name === 'Invented Racer 6');

  assert.deepEqual(unlockedOf(racer(await scan(sources))), []);

  const dir = path.join(userData, 'steam_cache', 'xbox', '4000');
  const xboxList = [...titles, 'Okinawa'].map((title, index) => entry(String(index + 1), title));
  write(path.join(dir, 'schema.json'), { titleId: '4000', name: 'Invented Racer 6', source: 'Xbox PC', meta: {}, img: {}, achievement: { total: 4, list: xboxList } });
  write(path.join(dir, 'state.json'), { 2: { earned: true, earned_time: 1700000000 }, 4: { earned: true, earned_time: 1700000001 } });
  assert.equal(foldersUnchangedSinceScan(), false, 'the stored library is not reused at the next start');

  const game = racer(await scan(sources, { forget: false }));
  assert.equal(game.appid, '990001');
  assert.deepEqual(unlockedOf(game), ['ACH_1', 'xbox_4']);
  assert.equal(game.achievement.total, 4);

  assert.equal(unchangedSinceScan(), true);
  write(path.join(dir, 'state.json'), { 1: { earned: true, earned_time: 1700000002 }, 2: { earned: true, earned_time: 1700000000 } });
  assert.equal(unchangedSinceScan(), false, 'neither is it after a later unlock');
});
