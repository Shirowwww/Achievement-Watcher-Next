'use strict';

// A popup shows the translation the library shows, and the game's own text when there is none.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { configure, applyTranslatedTexts } = require('../util/translatedTexts.js');

test('a popup takes the stored translation only while the option is on', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-popup-text-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dir = path.join(root, 'cache', 'translations', 'french');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, '480.json'), JSON.stringify({ texts: { 'Kill 50 sharks.': { text: 'Tuez 50 requins.' }, Hunter: { text: 'Chasseur' } } }));
  const shown = (options) => {
    configure({ achievement: { lang: 'french' }, ...options });
    const message = { appid: '480', achievementName: 'A', achievementDisplayName: 'Hunter', achievementDescription: 'Kill 50 sharks.' };
    applyTranslatedTexts(message, root);
    return [message.achievementDisplayName, message.achievementDescription];
  };
  assert.deepEqual(shown({}), ['Hunter', 'Kill 50 sharks.']);
  assert.deepEqual(shown({ translation: { provider: 'local' } }), ['Hunter', 'Tuez 50 requins.']);
  assert.deepEqual(shown({ translation: { provider: 'local', names: true } }), ['Chasseur', 'Tuez 50 requins.']);
});

test('a popup takes the official PlayStation text with the option off, title included', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-popup-official-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dir = path.join(root, 'cache', 'translations', 'french');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, '480.json'), JSON.stringify({ texts: {}, official: { 'Kill 50 sharks.': 'Tuez 50 requins.', Hunter: 'Chasseur' } }));
  configure({ achievement: { lang: 'french' } });
  const message = { appid: '480', achievementName: 'A', achievementDisplayName: 'Hunter', achievementDescription: 'Kill 50 sharks.' };
  applyTranslatedTexts(message, root);
  assert.deepEqual([message.achievementDisplayName, message.achievementDescription], ['Chasseur', 'Tuez 50 requins.']);
});
