'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { libraryScan } = require('../helpers/libraryScan.js');

const { userData, scan } = libraryScan('xbox-account');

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
