'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const forgetGame = require('../../app/util/forgetGame.js');
const awManagedConfig = require('../../app/util/awManagedConfig.js');

function write(file, text = 'x') {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

test('every cache of the game goes, and nothing of another game', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-forget-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const cache = path.join(root, 'steam_cache');
  write(path.join(cache, 'icon', '1392860', 'a.jpg'));
  write(path.join(cache, 'schema', 'english', '1392860.db'));
  write(path.join(cache, 'schema', 'french', '1392860.db'));
  write(path.join(cache, 'user', '274782616', '1392860.db'));
  write(path.join(cache, 'schema', 'english', '860510.db'));
  write(path.join(cache, 'icon', '860510', 'b.jpg'));

  const forgetPlan = forgetGame.plan({ userDataPath: root, appids: ['1392860', '1392860', ''] });
  assert.equal(forgetPlan.caches.length, 4);
  const result = forgetGame.run(forgetPlan);
  assert.equal(result.errors.length, 0);
  assert.ok(!fs.existsSync(path.join(cache, 'icon', '1392860')));
  assert.ok(!fs.existsSync(path.join(cache, 'schema', 'french', '1392860.db')));
  assert.ok(!fs.existsSync(path.join(cache, 'user', '274782616', '1392860.db')));
  assert.ok(fs.existsSync(path.join(cache, 'schema', 'english', '860510.db')), 'another game is untouched');
  assert.ok(fs.existsSync(path.join(cache, 'icon', '860510', 'b.jpg')));
});

test('the looked-up details of the game go too: DLC list, cover id, PSN link, stats data', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-forget-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const cache = path.join(root, 'steam_cache');
  const mine = [
    path.join(cache, 'dlc', '1903340.json'),
    path.join(cache, 'steamgriddb_ids', '1903340.json'),
    path.join(cache, 'psn', 'links', '1903340.json'),
    path.join(cache, 'games-infos-datas', 'steam', '1903340', 'stats.json'),
  ];
  for (const file of mine) write(file);
  write(path.join(cache, 'dlc', '860510.json'));
  write(path.join(cache, 'games-infos-datas', 'steam', '860510', 'stats.json'));

  forgetGame.run(forgetGame.plan({ userDataPath: root, appids: ['1903340'] }));
  for (const file of mine) assert.ok(!fs.existsSync(file), `${file} is cleared`);
  assert.ok(fs.existsSync(path.join(cache, 'dlc', '860510.json')), 'another game is untouched');
  assert.ok(fs.existsSync(path.join(cache, 'games-infos-datas', 'steam', '860510', 'stats.json')));
});

test('a RetroAchievements game loses its cached list and unlocks, another RA game keeps its own', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-forget-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const ra = path.join(root, 'steam_cache', 'retroachievements');
  write(path.join(ra, '11240', 'schema.json'), '{}');
  write(path.join(ra, '11240', 'state.json'), '{}');
  write(path.join(ra, '1', 'schema.json'), '{}');
  write(path.join(root, 'steam_cache', 'icon', 'ra-11240', 'a.png'));

  const forgetPlan = forgetGame.plan({ userDataPath: root, appids: ['ra-11240'], source: 'RetroAchievements' });
  forgetGame.run(forgetPlan);
  assert.ok(!fs.existsSync(path.join(ra, '11240')));
  assert.ok(!fs.existsSync(path.join(root, 'steam_cache', 'icon', 'ra-11240')));
  assert.ok(fs.existsSync(path.join(ra, '1', 'schema.json')), 'another RA game is untouched');
});

test('the per-source caches keyed by the game id go too, each store only for its own games', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-forget-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const cache = path.join(root, 'steam_cache');
  const files = {
    psn: path.join(cache, 'psn', 'NPWR01234_00', 'state.json'),
    x360: path.join(cache, 'x360recomp', '4D5307E6.json'),
    x360Title: path.join(cache, 'x360recomp', 'title-4D5307E6.json'),
    x360Icon: path.join(root, 'icon_cache', 'x360recomp', '4D5307E6', 'i.png'),
    xbox: path.join(cache, 'xbox', '1717113201', 'state.json'),
    progress: path.join(cache, 'progress', '400.json'),
    rarity: path.join(cache, 'rarity', '400.json'),
    ea: path.join(cache, 'ea', '1717113201', 'state.json'),
  };
  for (const file of Object.values(files)) write(file);

  forgetGame.run(forgetGame.plan({ userDataPath: root, appids: ['psn-NPWR01234_00'], source: 'PlayStation Network' }));
  forgetGame.run(forgetGame.plan({ userDataPath: root, appids: ['x360-4D5307E6'], source: 'Xbox 360 Recomp' }));
  forgetGame.run(forgetGame.plan({ userDataPath: root, appids: ['400'], source: 'Goldberg' }));
  for (const key of ['psn', 'x360', 'x360Title', 'x360Icon', 'progress', 'rarity']) assert.ok(!fs.existsSync(files[key]), key);
  assert.ok(fs.existsSync(files.xbox), 'a Steam game never reaches the Xbox cache');

  forgetGame.run(forgetGame.plan({ userDataPath: root, appids: ['1717113201'], source: 'Steam' }));
  assert.ok(fs.existsSync(files.xbox), 'a numeric id alone does not say Xbox');
  forgetGame.run(forgetGame.plan({ userDataPath: root, appids: ['1717113201'], source: 'Xbox PC' }));
  assert.ok(!fs.existsSync(files.xbox));
  assert.ok(fs.existsSync(files.ea), 'the EA cache is the only record of rotated unlocks');
});

test('an Epic game loses its list and unlocks in every language, another Epic game keeps its own', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-forget-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const epic = path.join(root, 'steam_cache', 'epicOfficial');
  const mine = ['calluna_en.json', 'calluna_fr.json', 'player_calluna_0123abcd.json'].map((name) => path.join(epic, name));
  const others = ['calluna2_en.json', 'player_calluna2_0123abcd.json', 'owned-library.json'].map((name) => path.join(epic, name));
  for (const file of [...mine, ...others]) write(file, '{}');

  forgetGame.run(forgetGame.plan({ userDataPath: root, appids: ['calluna'], source: 'Steam' }));
  assert.ok(mine.every((file) => fs.existsSync(file)), 'only an Epic card reaches the Epic cache');
  forgetGame.run(forgetGame.plan({ userDataPath: root, appids: ['calluna'], source: 'epic-official' }));
  for (const file of mine) assert.ok(!fs.existsSync(file), `${file} is cleared`);
  for (const file of others) assert.ok(fs.existsSync(file), `${file} is kept`);
});

test('an appid can never walk out of the cache folder', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-forget-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  write(path.join(root, 'steam_cache', 'icon', 'keep.txt'));
  const forgetPlan = forgetGame.plan({ userDataPath: root, appids: ['..', '../..', 'a/b'] });
  assert.deepEqual(forgetPlan.caches, []);
});

test('AW Next configuration in the game folder is removed, the crack is not', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-forget-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const created = path.join(root, 'game', 'steam_settings');
  write(path.join(created, 'achievements.json'), '[]');
  awManagedConfig.markCreated(created);
  const theirs = path.join(root, 'other', 'steam_settings');
  write(path.join(theirs, 'configs.user.ini'), '[user::general]\naccount_steamid=1\n');

  const forgetPlan = forgetGame.plan({ userDataPath: root, appids: ['1'], settingsDirs: [created, theirs] });
  assert.equal(forgetPlan.config.length, 1);
  forgetGame.run(forgetPlan);
  assert.ok(!fs.existsSync(created));
  assert.ok(fs.existsSync(path.join(theirs, 'configs.user.ini')));
});
