'use strict';

/*
  GTA VI under PengVIn, the native Linux runtime: the files are shaped as its source writes them
  (crates/pengvin-core/src/achievements.rs, apps/pengvin/src/playtime.rs and openxbl.rs), values
  synthetic. The Meritline plugin, when it runs there too, is the same game and the same card.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../helpers/tempDir');
const { LINUX_ONLY } = require('../helpers/winePrefix.js');

process.env.AW_USER_DATA = makeTempDir('aw-pengvin-userdata-');
const home = makeTempDir('aw-pengvin-home-');
for (const name of ['XDG_DATA_HOME', 'XDG_CONFIG_HOME', 'XDG_STATE_HOME', 'WINEPREFIX', 'APPDATA', 'LOCALAPPDATA', 'PUBLIC', 'PROGRAMDATA']) delete process.env[name];
process.env.USERPROFILE = process.env.HOME = home;

const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron') return { ipcRenderer: { sendSync: () => false, send: () => {}, invoke: async () => null } };
  if (request === '@electron/remote' || request.startsWith('@electron/remote/')) return { app: { getPath: () => process.env.AW_USER_DATA } };
  return originalLoad.call(this, request, parent, isMain);
};
const achievements = require('../../app/parser/achievements.js');
Module._load = originalLoad;
const lastDiscovery = require('../../app/util/lastDiscovery.js');
const libraryDirs = require('../../app/parser/libraryDirs.js');
const meritline = require('../../app/parser/meritline.js');
const playtime = require('../../app/parser/playtime.js');

achievements.initDebug({ isDev: false, userDataPath: process.env.AW_USER_DATA });
meritline.setDataRoot(process.env.AW_USER_DATA);

const STATE = path.join(home, '.local', 'state', 'PengVIn');
const MODS = path.join(home, '.local', 'share', 'PengVIn', 'mods');
const locked = { unlocked: false, unlocked_at: 0, progress: 0 };
const STORE = {
  profiles: {
    default: { entries: { 1: { unlocked: true, unlocked_at: 1765500000, progress: 100 }, 14: { unlocked: false, unlocked_at: 0, progress: 40 }, 2: locked } },
    deck: { entries: { 1: { unlocked: true, unlocked_at: 1765400000, progress: 100 }, 3: { unlocked: true, unlocked_at: 1765600000, progress: 100 } } },
  },
  discovered: { 999: { id: '999', name: 'Achievement #999', description: 'Unlocked in the title.', locked_description: 'Unlocked in the title.', gamerscore: 15, hidden: false } },
};
const definition = (id, name, more = {}) => ({ id, name, description: `${name}, described.`, locked_description: 'Keep playing.', gamerscore: 5, hidden: false, ...more });

function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof content === 'object' && !Buffer.isBuffer(content) ? JSON.stringify(content, null, 2) : content);
  return file;
}
const aged = (file, seconds) => fs.utimesSync(file, new Date(Date.now() - seconds * 1000), new Date(Date.now() - seconds * 1000));
// What Meritline's plugin leaves in the folder PengVIn gives it, named after its .so file.
function plugin(root, name, progress) {
  const dir = path.join(root, '.pengvin', 'data', name);
  write(path.join(dir, 'achievements.log'), '[meritline] loaded\n');
  return write(path.join(dir, 'progress.txt'), progress);
}

let run = 0;
const option = () => ({ achievement_source: { steamEmu: true, markerpatch: true }, steam: { main: null }, achievement: { lang: 'english', showHidden: true }, fastStart: true });
async function scan() {
  // A folder of its own each time: discovery is kept for a minute per set of library folders.
  const library = path.join(home, 'Library', String(++run));
  fs.mkdirSync(library, { recursive: true });
  await libraryDirs.save([library]);
  await achievements.detectInstalledAppids(option());
  return (await lastDiscovery.read(lastDiscovery.fileIn(process.env.AW_USER_DATA), await achievements.discoveryKey(option()))) || [];
}
const load = (record) => achievements.getSavedAchievementsForAppid(option(), record, [record]);
const unlocks = (data) => Object.fromEntries(meritline.getAchievements(data).filter((entry) => entry.achieved).map((entry) => [entry.id, entry.earned_time]));

const realFetch = global.fetch;
test.beforeEach(() => {
  for (const dir of ['.local', '.config', 'Library', 'mods']) fs.rmSync(path.join(home, dir), { recursive: true, force: true });
  fs.rmSync(path.join(process.env.AW_USER_DATA, 'cfg', 'playtime.json'), { force: true });
  global.fetch = async () => ({ ok: false, status: 404 });
});
test.after(() => {
  global.fetch = realFetch;
});

test("PengVIn's store: the profiles are merged, the earliest unlock kept, a locked counter stays progress", () => {
  const progress = meritline.parseProgress(JSON.stringify(STORE));
  assert.deepEqual(progress.get(1), { percent: 100, time: 1765400000 });
  assert.deepEqual(progress.get(3), { percent: 100, time: 1765600000 });
  assert.deepEqual(progress.get(14), { percent: 40, time: 0 });
  assert.equal(meritline.isUnlocked(progress.get(2)), false);
  assert.equal(progress.has(999), false, 'an id outside the list is dropped');
  assert.equal(meritline.parseProgress('{"profiles":{},"discovered":{}}').size, 0, 'a new store is empty, not unreadable');
  assert.throws(() => meritline.parseProgress('{"profiles":[]}'));
});

test('the library shows GTA VI with its unlocks, dates, progress and playtime', LINUX_ONLY, async () => {
  const store = write(path.join(STATE, 'achievements.json'), STORE);
  write(path.join(STATE, 'playtime.json'), { default: { seconds: 3600, last: 1765500100 }, deck: { seconds: 600, last: 1765600100 } });
  const before = fs.readFileSync(store, 'utf8');
  const records = await scan();
  assert.deepEqual(records.map((record) => record.appid), [meritline.APPID]);
  assert.equal(records[0].data.stateFile, store);
  const game = await load(records[0]);
  assert.equal(game.name, 'Grand Theft Auto VI');
  assert.equal(game.achievement.total, 54);
  assert.equal(game.achievement.unlocked, 2);
  assert.notEqual(game.noUnlockSource, true);
  const byName = new Map(game.achievement.list.map((entry) => [String(entry.name), entry]));
  assert.equal(byName.get('1').UnlockTime, 1765400000);
  assert.equal(Number(byName.get('14').CurProgress), 40);
  assert.equal(byName.get('1').displayName, 'Like paradise', "without Xbox's catalog, the bundled list");
  assert.deepEqual(playtime.readSync(meritline.APPID), { playtime: 4200, lastplayed: 1765600100 });
  assert.equal(fs.readFileSync(store, 'utf8'), before);
  assert.deepEqual(fs.readdirSync(STATE).sort(), ['achievements.json', 'playtime.json'], 'nothing is written there');
});

test("Xbox's catalog gives the English names, the hidden flags and the pictures", LINUX_ONLY, async () => {
  const store = write(path.join(STATE, 'achievements.json'), STORE);
  const icon = write(path.join(STATE, 'achievement_icons', '1.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  const catalog = write(path.join(STATE, 'achievements_catalog.json'), [definition('1', 'From Xbox', { hidden: true, icon }), definition('2', 'Achievement #2'), definition('3', 'No picture')]);
  const data = { stateFile: store };
  const [first, second, third] = (await meritline.getGameData(data, 'english')).achievement.list;
  assert.deepEqual([first.displayName, first.description, first.hidden], ['From Xbox', 'From Xbox, described.', 1]);
  assert.ok(first.icon.endsWith(icon), first.icon);
  assert.equal(second.displayName, 'Paradise lost', 'a placeholder never replaces a real name');
  assert.equal(third.displayName, 'No picture');
  const french = (await meritline.getGameData(data, 'french')).achievement.list[0];
  assert.notEqual(french.displayName, 'From Xbox', 'the catalog is in English only');
  assert.equal(french.hidden, 1);
  assert.ok(meritline.packFiles(data).includes(catalog), 'a catalog downloaded later rebuilds the list');
  write(catalog, '{');
  assert.equal((await meritline.getGameData(data, 'english')).achievement.list[0].displayName, 'Like paradise');
});

test('played with nothing unlocked yet: the card is there and says it records', LINUX_ONLY, async () => {
  assert.deepEqual(await scan(), []);
  write(path.join(STATE, 'playtime.json'), { default: { seconds: 60, last: 1765500100 } });
  const records = await scan();
  assert.deepEqual(records.map((record) => record.appid), [meritline.APPID]);
  assert.equal((await meritline.getGameData(records[0].data)).noUnlockSource, undefined);
});

test('XDG_STATE_HOME moves the store', LINUX_ONLY, (t) => {
  t.after(() => delete process.env.XDG_STATE_HOME);
  process.env.XDG_STATE_HOME = path.join(home, 'mods', 'state');
  assert.ok(meritline.stateFiles().includes(path.join(home, 'mods', 'state', 'PengVIn', 'achievements.json')));
});

test('with the Meritline plugin too, one card holds both, whichever was written last', LINUX_ONLY, async () => {
  const store = write(path.join(STATE, 'achievements.json'), STORE);
  const progress = plugin(MODS, 'libachievements', '# id percent unlocked_unix\n1 100 1765500009\n5 100 1765700000\n');
  for (const [older, newer] of [[store, progress], [progress, store]]) {
    aged(older, 600);
    aged(newer, 0);
    const records = await scan();
    assert.deepEqual(records.map((record) => record.appid), [meritline.APPID]);
    assert.equal(records[0].data.stateFile, newer);
    assert.deepEqual(unlocks(records[0].data), { 1: 1765400000, 3: 1765600000, 5: 1765700000 });
  }
});

test("another launcher's card for the game folds into it, in either order", () => {
  const own = { appid: meritline.APPID, source: 'Meritline', data: { type: 'meritline', stateFile: path.join(STATE, 'achievements.json') } };
  const port = { appid: 'local-1', source: 'Unconfigured', data: { type: 'unconfigured', gameDir: path.join(home, 'Game') } };
  for (const records of [[own, port], [port, own]]) {
    const folded = meritline.foldRuntimeRecords(records, (entry) => entry === port, { create: true });
    assert.deepEqual(folded.records.map((entry) => entry.appid), [meritline.APPID]);
    assert.equal(folded.records[0].data.stateFile, own.data.stateFile);
  }
});

test('the plugin is found in the mods folders config.toml names, and another mod is not taken for it', LINUX_ONLY, () => {
  const [moved, profile] = ['one', 'two'].map((name) => path.join(home, 'mods', name));
  write(path.join(home, '.config', 'PengVIn', 'config.toml'), `game = "/games/title"\n[title]\nmods = '~/mods/one' # mine\n\n[profile.deck.title]\nmods = "${profile}"\n[dev]\nmods = "/no"\n`);
  const found = [plugin(moved, 'meritline', '# id\n'), plugin(profile, 'libachievements', '# id\n')];
  const other = write(path.join(MODS, '.pengvin', 'data', 'races', 'progress.txt'), '1 100 5\n');
  const files = meritline.stateFiles();
  for (const file of found) assert.ok(files.includes(file), file);
  assert.ok(!files.includes(other));
});
