'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');

const settings = require('../../app/settings.js');

const appDir = path.join(__dirname, '..', '..', 'app');

function profileWith(achievementLines) {
  const userData = makeTempDir('aw-unlock-rate-');
  fs.mkdirSync(path.join(userData, 'cfg'), { recursive: true });
  fs.writeFileSync(path.join(userData, 'cfg', 'options.ini'), `[achievement]\nlang=english\n${achievementLines}\n`, 'utf8');
  settings.setUserDataPath(userData);
}

test('the rate at unlock stays shown on a new or upgraded profile', () => {
  assert.equal(settings.defaults().achievement.showUnlockRate, true);
  profileWith('');
  assert.equal(settings.load().achievement.showUnlockRate, true);
  profileWith('showUnlockRate=nope');
  assert.equal(settings.load().achievement.showUnlockRate, true, 'a hand-edited non-boolean falls back to shown');
});

test('turning it off survives a save and a reload', async () => {
  profileWith('');
  const config = settings.load();
  config.achievement.showUnlockRate = false;
  await settings.save(config);
  assert.equal(settings.load().achievement.showUnlockRate, false);
});

test('the row sits in the trophies card, saved with it, shown in Simple mode', () => {
  const html = fs.readFileSync(path.join(appDir, 'view', 'app.html'), 'utf8');
  const start = html.indexOf('<div id="options-ui-trophies"');
  const card = html.slice(start, html.indexOf('</ul>', start));
  const row = card.split('<li').find((li) => li.includes('id="option_showUnlockRate"'));
  assert.ok(row, 'the select lives in a container the General save loop reads');
  assert.ok(!row.includes('data-advanced'));
  assert.match(row, /<option value="true" selected>/);
});

test('a game page skips the line when it is off', () => {
  const game = fs.readFileSync(path.join(appDir, 'ui', 'game.js'), 'utf8');
  const body = game.slice(game.indexOf('function showUnlockRates('));
  const guard = body.indexOf('showUnlockRate === false) return;');
  assert.ok(guard > 0 && guard < body.indexOf('readUnlockRarity'), 'checked before any file is read');
  const ui = fs.readFileSync(path.join(appDir, 'ui', 'settings.js'), 'utf8');
  assert.match(ui, /showUnlockRate === false\) \$\('#achievement \.stats \.at-unlock'\)\.prop\('hidden', true\)/);
});
