'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');
const { normalizeShow, tagsShown } = require('../../app/util/achievementTags.js');
const settings = require('../../app/settings.js');
const libraryRefresh = require('../../app/util/libraryRefresh.js');

const appDir = path.join(__dirname, '..', '..', 'app');

function profileWith(achievementLines) {
  const userData = makeTempDir('aw-achievement-tags-');
  fs.mkdirSync(path.join(userData, 'cfg'), { recursive: true });
  fs.writeFileSync(path.join(userData, 'cfg', 'options.ini'), `[achievement]\nlang=english\n${achievementLines}\n`, 'utf8');
  settings.setUserDataPath(userData);
}
const loadWith = (lines) => {
  profileWith(lines);
  return settings.load().achievement.achievementTags;
};

test('each choice says on which achievements the tags show', () => {
  const shown = (choice) => [tagsShown(choice, false), tagsShown(choice, true)];
  assert.deepEqual(shown('all'), [true, true]);
  assert.deepEqual(shown('unlocked'), [false, true]);
  assert.deepEqual(shown('off'), [false, false]);
});

test('an unknown choice shows them always', () => {
  for (const value of [undefined, null, '', 'never', false, true, 0]) {
    assert.equal(normalizeShow(value), 'all');
    assert.equal(tagsShown(value, false), true);
  }
});

test('the profile defaults to always and resets a hand-edited value', () => {
  assert.equal(settings.defaults().achievement.achievementTags, 'all');
  assert.equal(loadWith(''), 'all');
  assert.equal(loadWith('achievementTags=unlocked'), 'unlocked');
  assert.equal(loadWith('achievementTags=off'), 'off');
  assert.equal(loadWith('achievementTags=false'), 'all');
});

test('a choice survives a save and a reload', async () => {
  profileWith('');
  const config = settings.load();
  config.achievement.achievementTags = 'unlocked';
  await settings.save(config);
  assert.equal(settings.load().achievement.achievementTags, 'unlocked');
});

test('changing it never rescans the library', () => {
  const base = { achievement: { lang: 'english', achievementTags: 'all' }, achievement_source: {}, steam: {}, general: {} };
  const next = { ...base, achievement: { ...base.achievement, achievementTags: 'off' } };
  assert.equal(libraryRefresh.needsRescan(libraryRefresh.signature({ config: base }), libraryRefresh.signature({ config: next })), false);
});

test('the row follows Rarity display, in Simple mode too, and offers the three choices', () => {
  const html = fs.readFileSync(path.join(appDir, 'view', 'app.html'), 'utf8');
  const start = html.indexOf('<div id="options-ui-trophies"');
  const rows = html.slice(start, html.indexOf('</ul>', start)).split('<li').slice(1);
  const at = rows.findIndex((row) => row.includes('id="option_achievementTags"'));
  assert.ok(at > 0 && rows[at - 1].includes('id="option_rarityMode"'));
  assert.ok(!rows[at].includes('data-advanced'));
  assert.deepEqual([...rows[at].matchAll(/<option value="(\w+)"/g)].map((match) => match[1]), ['all', 'unlocked', 'off']);
});
