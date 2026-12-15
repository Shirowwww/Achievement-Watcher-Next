'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');

const settings = require('../../app/settings.js');

const appDir = path.join(__dirname, '..', '..', 'app');

function profileWith(achievementLines) {
  const userData = makeTempDir('aw-count-all-games-');
  fs.mkdirSync(path.join(userData, 'cfg'), { recursive: true });
  fs.writeFileSync(path.join(userData, 'cfg', 'options.ini'), `[achievement]\nlang=english\n${achievementLines}\n`, 'utf8');
  settings.setUserDataPath(userData);
}

test('the header counts only games with achievements on a new or upgraded profile', () => {
  assert.equal(settings.defaults().achievement.profileCountAllGames, false);
  profileWith('');
  assert.equal(settings.load().achievement.profileCountAllGames, false);
  profileWith('profileCountAllGames=yes');
  assert.equal(settings.load().achievement.profileCountAllGames, false, 'a hand-edited non-boolean falls back to off');
});

test('the choice survives a save and a reload', async () => {
  profileWith('');
  const config = settings.load();
  config.achievement.profileCountAllGames = true;
  await settings.save(config);
  assert.equal(settings.load().achievement.profileCountAllGames, true);
});

test('the row follows the banner row in the Profile card, shown in Simple mode, off until chosen', () => {
  const html = fs.readFileSync(path.join(appDir, 'view', 'app.html'), 'utf8');
  const start = html.indexOf('<div id="profile-band"');
  const card = html.slice(start, html.indexOf('</ul>', start));
  const rows = card.split('<li').slice(1);
  assert.equal(rows.length, 3, 'the banner row, this one, then the collection path');
  assert.ok(rows[0].includes('id="option_profileCompact"'), 'the existing row keeps its place');
  assert.ok(rows[1].includes('id="option_profileCountAllGames"'));
  assert.ok(!rows[1].includes('data-advanced'), 'not an Advanced-only row');
  assert.match(rows[1], /<option value="false" selected>/);
});

test('Settings saves the row and the header reads it when it refreshes', () => {
  const ui = fs.readFileSync(path.join(appDir, 'ui', 'settings.js'), 'utf8');
  const app = fs.readFileSync(path.join(appDir, 'app.js'), 'utf8');
  const save = ui.indexOf("app.config.achievement.profileCountAllGames = $('#option_profileCountAllGames').val() === 'true'");
  assert.ok(save > 0, 'read on save');
  assert.ok(ui.indexOf('window.refreshProfileStats()', save) > save, 'the header is repainted after the read');
  const refresh = app.slice(app.indexOf('function refreshProfileStats('), app.indexOf('function completionScopeText('));
  assert.match(refresh, /profileCountAllGames === true/);
  assert.match(refresh, /countAllGames \}/);
});
