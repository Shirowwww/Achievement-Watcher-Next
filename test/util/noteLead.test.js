'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');

const { splitLead } = require(path.join(__dirname, '../../app/util/noteLead.js'));

test('a note opens on its subject, after a full stop or a colon, in any script', () => {
  assert.deepEqual(splitLead('Nintendo Switch. Games on Ryujinx show their achievements.'), { lead: 'Nintendo Switch', issues: '', body: 'Games on Ryujinx show their achievements.' });
  assert.deepEqual(splitLead('Bibliothèque : un menu de tri.'), { lead: 'Bibliothèque', issues: '', body: 'un menu de tri.' });
  assert.deepEqual(splitLead('修复：主题加载前不再闪蓝色。'), { lead: '修复', issues: '', body: '主题加载前不再闪蓝色。' });
});

test('the issues a subject names are kept apart from it', () => {
  assert.deepEqual(splitLead('GOG account (#299, #301). Sign in.'), { lead: 'GOG account', issues: '#299, #301', body: 'Sign in.' });
  assert.equal(splitLead('Steam Deck (Game Mode). Toasts are whole.').lead, 'Steam Deck (Game Mode)');
});

test('a note without a subject stays whole', () => {
  for (const text of ['Theme packs now import with their own card.', 'Version 3.13 reads tenoke.ini at 10:30', 'fix: keep the library shown', 'feat(ui): tidy the nav', `${'long '.repeat(30)}. End`, 'Ports (Ocarina: the PC one) are found', '', null]) {
    assert.equal(splitLead(text), null, String(text));
  }
});
