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

test('Settings saves the row and the header reads it when it refreshes', () => {
  const ui = fs.readFileSync(path.join(appDir, 'ui', 'settings.js'), 'utf8');
  const app = fs.readFileSync(path.join(appDir, 'app.js'), 'utf8');
  const save = ui.indexOf("settingControls.read($, app.config);");
  assert.ok(save > 0, 'read on save');
  assert.match(fs.readFileSync(path.join(appDir, 'view', 'app.html'), 'utf8'), /id="option_profileCountAllGames" data-setting="achievement\.profileCountAllGames"/);
  assert.ok(ui.indexOf('window.refreshProfileStats()', save) > save, 'the header is repainted after the read');
  assert.match(app, /profileCountAllGames === true/);
});
