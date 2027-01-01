'use strict';

/*
  Switch games recompiled for PC shown with TrophyNX's lists: which list a port is given, where its
  save is found, one card per port, and the choice between that list and the port's own. Every
  folder, save and list here is synthetic.
*/

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { makeTempDir } = require('../helpers/tempDir');

process.env.AW_USER_DATA = makeTempDir('aw-switchports-data-');
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron') return { ipcRenderer: { sendSync: () => false, invoke: async () => null } };
  if (request === '@electron/remote' || request.startsWith('@electron/remote/')) return {};
  return originalLoad.call(this, request, parent, isMain);
};
test.after(() => (Module._load = originalLoad));

const { publish, fakeFetch } = require('../helpers/switchEmu');
const { makeLauncher, memoryList, unlock, write } = require('../helpers/recompLauncher.js');
const { TOTK, totkList, odysseyList, saveOf } = require('../helpers/switchPorts.js');
const { withWinePrefix, LINUX_ONLY } = require('../helpers/winePrefix');
const lists = require('../../app/parser/switchEmuLists.js');
const rules = require('../../app/parser/switchEmuRules.js');
const switchEmu = require('../../app/parser/switchEmu.js');
const switchPorts = require('../../app/parser/switchPorts.js');
const listChoice = require('../../app/parser/achievementListChoice.js');
const recomp = require('../../app/parser/recompAchievements.js');
const recompPorts = require('../../app/parser/recompPorts.js');
const reset = require('../../app/parser/achievementReset.js');
const { SOURCE_READERS } = require('../../app/parser/achievements.js')._internal;

const SWITCH_DUMP = { inputs: [{ formats: [{ extensions: ['nsp', 'xci'] }], check: { ids: [TOTK] } }] };
const NO_PLAY = { playtime: 0, lastplayed: 0 };

// A PC of its own for each test: lists, kept unlocks and choices.
async function freshPc(defs = [totkList, odysseyList]) {
  const home = makeTempDir('aw-switchports-pc-');
  lists._setCacheDir(path.join(home, 'aw', 'lists'));
  rules._setStoreDir(path.join(home, 'aw', 'unlocks'));
  listChoice._setDataDir(path.join(home, 'aw'));
  await lists.refresh({ fetchImpl: fakeFetch(publish(defs)) });
  return { home, launcher: makeLauncher(path.join(home, 'launcher')) };
}

const unlocked = (state) => [...state.kept.keys()].sort();
const card = (launcher) => switchPorts.attach(recomp.scan(launcher.where))[0];
const schemaOf = (record) => SOURCE_READERS[record.data.type].schema(record, { lang: 'english' });

test("a RecompLauncher port is matched by its manifest's title id and scored on the save its manifest names", async () => {
  const { launcher } = await freshPc();
  const root = launcher.install('some-totk-port', 'Tears of the Port', { manifest: { ...SWITCH_DUMP, saves: ['{install}/game/profile', '{install}/settings.ini'] } });
  write(path.join(root, 'game', 'profile', 'save', 'A1B2', 'slot_00', 'progress.sav'), saveOf('shrine'));
  write(path.join(root, 'game', 'profile', 'save', 'A1B2', 'slot_01', 'progress.sav'), saveOf('k1', 'k2'));
  // A backup and a commit folder hold older or half-written saves.
  write(path.join(root, 'game', 'profile', 'save-backup', 'A1B2', 'slot_00', 'progress.sav'), saveOf('sword'));
  write(path.join(root, 'game', 'profile', 'save-tx', 'A1B2', 'slot_00', 'progress.sav'), saveOf('sword'));

  const record = card(launcher);
  assert.equal(record.appid, 'recomplauncher-some-totk-port');
  assert.equal(record.data.trophynx.titleId, TOTK);
  assert.equal(switchPorts.isActive(record), true, 'a port without achievements of its own shows the list at once');
  assert.deepEqual(unlocked(switchPorts.currentState(record, NO_PLAY)), ['shrine']);

  const game = await schemaOf(record);
  assert.equal(game.name, 'Tears of the Port');
  assert.equal(game.console, 'Nintendo Switch');
  assert.equal(game.listName, 'TrophyNX');
  assert.equal(game.emptyCheckedAt, undefined);
  assert.deepEqual(game.achievement.list.map((entry) => entry.name), ['shrine', 'sword', 'koroks']);
  const counters = switchEmu.countersOf(switchPorts.currentState(record, NO_PLAY));
  assert.deepEqual(counters, [{ id: 'koroks', current: 2, max: 3 }]);
});

test('without a title id, the game the store names is enough for a Switch port, and only for one', async () => {
  const { launcher } = await freshPc();
  launcher.install('moons', 'Moons PC');
  launcher.install('other', 'Other PC');
  write(path.join(launcher.dataDir, 'cache', 'pc-catalog.json'), {
    apps: [
      { id: 'moons', game: 'Super Mario Odyssey', origin: 'switch' },
      { id: 'other', game: 'Super Mario Galaxy', origin: 'wii' },
    ],
  });
  const records = switchPorts.attach(recomp.scan(launcher.where));
  const titles = Object.fromEntries(records.map((record) => [record.data.game, record.data.trophynx && record.data.trophynx.titleId]));
  assert.deepEqual(titles, { moons: odysseyList.title_id, other: undefined });
  assert.equal(records.find((record) => record.data.game === 'moons').data.console, 'Nintendo Switch', "the store's console, when nothing else names one");
});

test('every save of a port counts: its profiles, its moved data folder and the usual ones', async () => {
  const { home, launcher } = await freshPc();
  const root = launcher.install('moons', 'Moons PC', { files: { 'OdysseyRecomp.exe': '' } });
  const moved = path.join(home, 'elsewhere');
  write(path.join(root, 'data_root.txt'), `${moved}\n`);
  write(path.join(moved, 'save', 'File0.bin'), saveOf('moon'));
  write(path.join(root, 'saves', 'player2', 'File1.bin'), saveOf('cappy'));
  assert.deepEqual(unlocked(switchPorts.currentState(card(launcher), NO_PLAY)), ['cappy', 'moon']);
});

test('an unlock stays once seen, with the time it was first seen, whatever happens to the save', async () => {
  const { launcher } = await freshPc();
  const root = launcher.install('moons', 'Moons PC', { files: { 'OdysseyRecomp.exe': '' } });
  const save = path.join(root, 'save', 'File0.bin');
  write(save, saveOf('moon'));
  fs.utimesSync(save, 1766000000, 1766000000);
  const record = card(launcher);
  assert.equal(switchPorts.currentState(record, NO_PLAY).kept.get('moon'), 1766000000);
  fs.rmSync(path.join(root, 'save'), { recursive: true });
  assert.equal(switchPorts.currentState(record, NO_PLAY).kept.get('moon'), 1766000000);
  assert.deepEqual(rules.keptTitles(), [], 'a port is no game of the Switch emulators');
});

test("play time and launches come from what AW counted for the port's card", async () => {
  const { launcher } = await freshPc();
  launcher.install('moons', 'Moons PC', { files: { 'OdysseyRecomp.exe': '' } });
  const record = card(launcher);
  const start = Math.floor(Date.now() / 1000);
  const at = (playtime, lastplayed) => unlocked(switchPorts.currentState(record, { playtime, lastplayed }));
  assert.deepEqual(at(7200, start), [], 'what was played before counts as time, not as launches');
  assert.deepEqual(at(7260, start + 3600), []);
  assert.deepEqual(at(10860, start + 90000), ['hours', 'launches']);
});

test('a port RecompLauncher installed keeps its card, one set up by hand gets its own', async () => {
  const { home, launcher } = await freshPc();
  const root = launcher.install('moons', 'Moons PC', { files: { 'OdysseyRecomp.exe': '' } });
  const launched = recomp.scan(launcher.where);
  assert.deepEqual(switchPorts.withoutLaunchedPorts(recompPorts.scan(root), launched), []);

  const byHand = path.join(home, 'Games', 'Odyssey');
  write(path.join(byHand, 'OdysseyRecomp.exe'), '');
  write(path.join(byHand, 'save', 'File0.bin'), saveOf('moon'));
  const [record] = switchPorts.attach(switchPorts.withoutLaunchedPorts(recompPorts.scan(path.dirname(byHand)), launched));
  assert.equal(record.appid, 'pcports-odysseyrecomp');
  assert.deepEqual(unlocked(switchPorts.currentState(record, NO_PLAY)), ['moon']);
  const game = await schemaOf(record);
  assert.equal(game.detailsTitle, 'Super Mario Odyssey');
  assert.equal(game.achievement.total, 4);
  assert.deepEqual(switchPorts.attach(recompPorts.scan(byHand), { enabled: false }), [], 'with the lists off, a port with nothing to show is no card');
});

// TotK Recomp 0.6.0: the game's save and the port's own achievements, both in profile/.
function totkRecomp(folder) {
  write(path.join(folder, 'totk.exe'), '');
  write(path.join(folder, 'profile', 'achievements', 'goals.ini'), '# goals\n');
  write(path.join(folder, 'profile', 'achievements', 'unlocked.txt'), 'story_camera 1766000000\nkills_1 1\n');
  write(path.join(folder, 'profile', 'save', 'A1B2', 'slot_00', 'progress.sav'), saveOf('shrine'));
}

test('a port with achievements of its own shows them until TrophyNX is picked, and goes back', async () => {
  const { home } = await freshPc();
  const folder = path.join(home, 'Games', 'TotK');
  totkRecomp(folder);
  const [record] = switchPorts.attach(recompPorts.scan(folder));
  const reader = SOURCE_READERS.pcports;
  const names = async () => (await reader.unlocks(record, {})).filter((entry) => entry.achieved).map((entry) => entry.id);

  assert.equal(switchPorts.isActive(record), false);
  assert.equal((await schemaOf(record)).achievement.total, 96);
  assert.deepEqual(await names(), ['story_camera', 'kills_1']);
  assert.deepEqual((await reader.unlocks(record, {})).map((entry) => entry.earned_time), [1766000000, 0], '1 is a date the port did not know');

  listChoice.set(record.appid, listChoice.TROPHYNX);
  assert.equal((await schemaOf(record)).listName, 'TrophyNX');
  assert.deepEqual(await names(), ['shrine']);

  listChoice.set(record.appid, null);
  assert.equal(switchPorts.isActive(record), true, 'unlocks already kept from TrophyNX are not hidden by default');
  listChoice.set(record.appid, listChoice.OWN);
  assert.equal((await schemaOf(record)).achievement.total, 96);
});

test("a port that will have achievements of its own shows them from before its first start", async () => {
  const { home } = await freshPc();
  const shows = (name, ini) => {
    const folder = path.join(home, 'Games', name);
    write(path.join(folder, 'totk.exe'), '');
    write(path.join(folder, 'totk.ini'), ini);
    write(path.join(folder, 'profile', 'save', 'A1B2', 'slot_00', 'progress.sav'), saveOf('shrine'));
    const [record] = switchPorts.attach(recompPorts.scan(folder));
    return switchPorts.isActive(record) ? 'trophynx' : 'own';
  };
  assert.equal(shows('fresh', '[achievements]\r\n# 1 turns on background tracking.\r\n# achievements = 1\r\n'), 'own', 'the totk.ini its setup writes');
  assert.equal(shows('off', '# achievements = 1\nachievements = 0\n'), 'trophynx', 'turned off, the port writes none');
  assert.equal(shows('older', 'lang = fr\n'), 'trophynx', 'a build from before them');
});

test("a build without the port's achievements shows TrophyNX's list, and hands its unlocks to the card that replaces it", async () => {
  const { launcher } = await freshPc();
  const root = launcher.install('totk-pc-recomp', 'TotK PC Recomp', { manifest: SWITCH_DUMP, files: { 'game/totk.exe': '', 'game/profile/imgui.ini': '' } });
  write(path.join(root, 'game', 'profile', 'save', 'A1B2', 'slot_00', 'progress.sav'), saveOf('shrine'));
  const launched = recomp.scan(launcher.where);
  assert.deepEqual(switchPorts.withoutLaunchedPorts(recompPorts.scan(root), launched), []);
  const before = card(launcher);
  assert.deepEqual(unlocked(switchPorts.currentState(before, NO_PLAY)), ['shrine']);

  totkRecomp(path.join(root, 'game'));
  const [record] = switchPorts.attach(switchPorts.withoutLaunchedPorts(recompPorts.scan(root), launched));
  assert.equal(record.appid, 'pcports-totk');
  switchPorts.carryOver(before.appid, record.appid);
  assert.equal(switchPorts.isActive(record), true);
});

test('a card another one replaces hands over the launches and days it counted, once', () => {
  const playlog = require('../../app/parser/switchEmuPlaylog.js');
  const DAY = 86400000;
  const played = (id, seconds, at) => playlog.observe(id, [{ family: 'aw', key: id, table: { seconds: new Map([[id, seconds]]), at } }], at);
  played('PORT:OLD', 0, DAY * 20000);
  played('PORT:OLD', 3600, DAY * 20001);
  assert.equal(playlog.statsOf('PORT:OLD').launches, 1);
  switchPorts.carryOver('old', 'new');
  assert.equal(playlog.statsOf('PORT:NEW').launches, 1);
  assert.equal(playlog.statsOf('PORT:NEW').days, playlog.statsOf('PORT:OLD').days);
  played('PORT:OLD', 7200, DAY * 20003);
  switchPorts.carryOver('old', 'new');
  assert.equal(playlog.statsOf('PORT:NEW').launches, 1);
});

test("RecompLauncher's own list for a Switch port can be swapped for TrophyNX's", async () => {
  const { launcher } = await freshPc();
  const root = launcher.install('moons', 'Moons PC', { files: { 'OdysseyRecomp.exe': '' } });
  launcher.list('moons', memoryList('moons', 'switch', [{ id: 1, title: 'Hat', description: 'Find Cappy', points: 5 }]));
  launcher.store.unlocks.push(unlock('moons', 1, 1766000000));
  launcher.saveStore();
  write(path.join(root, 'save', 'File0.bin'), saveOf('moon'));
  const record = card(launcher);
  assert.equal(switchPorts.isActive(record), false);
  assert.deepEqual((await schemaOf(record)).achievement.list.map((entry) => entry.displayName), ['Hat']);
  listChoice.set(record.appid, listChoice.TROPHYNX);
  const watched = SOURCE_READERS[recomp.TYPE].stateFiles(record);
  for (const file of [path.join(root, 'save', 'File0.bin'), listChoice.file(), rules.storeFile()]) assert.ok(watched.includes(path.resolve(file)), `${file} is watched for a change`);
  assert.deepEqual((await SOURCE_READERS[recomp.TYPE].unlocks(record, {})).filter((entry) => entry.achieved).map((entry) => entry.id), ['moon']);
});

test("a reset never touches a port's files while TrophyNX's list is shown", async () => {
  const { home } = await freshPc();
  const folder = path.join(home, 'Games', 'TotK');
  totkRecomp(folder);
  const game = { appid: 'pcports-totk', source: 'PC Port', listName: 'TrophyNX', dataPaths: [{ source: 'PC Port', path: folder }], achievement: { list: [{ name: 'shrine', Achieved: true }] } };
  const plan = reset.plan(game);
  assert.deepEqual(plan.files, []);
  assert.deepEqual(plan.blocked.map((entry) => entry.reason), ['read-only-save']);
});

const libraryCard = (record, more = {}) => ({ appid: record.appid, source: record.source, listName: 'TrophyNX', achievement: { list: [{ name: 'moon', Achieved: true }] }, ...more });

test('a reset clears the unlocks AW keeps of a port whose save was deleted, and its backup gives them back', async () => {
  const { home, launcher } = await freshPc();
  reset.setUserDataPath(path.join(home, 'aw'));
  const root = launcher.install('moons', 'Moons PC', { files: { 'OdysseyRecomp.exe': '' } });
  launcher.install('other', 'Other PC', { manifest: SWITCH_DUMP });
  write(path.join(root, 'save', 'File0.bin'), saveOf('moon'));
  const record = card(launcher);
  const now = Math.floor(Date.now() / 1000);
  const state = (playtime, lastplayed) => unlocked(switchPorts.currentState(record, { playtime, lastplayed }));
  state(60, now);
  state(7260, now + 90000);
  assert.deepEqual(state(14400, now + 180000), ['hours', 'launches', 'moon']);
  rules.keepUnlocks('PORT:SOMETHING-ELSE', ['kept'], now, ['port']);

  fs.rmSync(path.join(root, 'save'), { recursive: true });
  const plan = reset.plan(libraryCard(record));
  assert.equal(plan.supported, true);
  assert.deepEqual(plan.blocked, [], 'nothing of this game is out of reach');
  const result = reset.run(plan);
  assert.equal(result.ok, true);
  assert.equal(result.files, 1);
  assert.deepEqual(state(0, 0), [], 'the launches it counted start over too');
  assert.equal(rules.keptUnlocks('PORT:SOMETHING-ELSE').size, 1, 'every other game keeps its own');
  assert.equal(reset.plan(libraryCard(record)).supported, false);

  assert.equal(reset.listBackups(record.appid)[0].files, 1);
  assert.deepEqual(reset.restore(record.appid, result.backupId).errors, []);
  assert.deepEqual(state(0, 0), ['hours', 'launches', 'moon']);
});

test('a reset brings back what the save still proves, and nothing from the card the port replaced', async () => {
  const { home, launcher } = await freshPc();
  reset.setUserDataPath(path.join(home, 'aw'));
  const root = launcher.install('moons', 'Moons PC', { files: { 'OdysseyRecomp.exe': '' } });
  const save = path.join(root, 'save', 'File0.bin');
  write(save, saveOf('moon', 'cappy'));
  const record = card(launcher);
  const ids = () => unlocked(switchPorts.currentState(record, NO_PLAY));
  rules.keepUnlocks('PORT:OLD-CARD', ['moon', 'cappy', 'hours'], 1766000000, ['port']);
  assert.deepEqual(ids(), ['cappy', 'moon']);
  write(save, saveOf('moon'));
  reset.run(reset.plan(libraryCard(record)));
  switchPorts.carryOver('old-card', record.appid);
  assert.deepEqual(ids(), ['moon']);
});

test("a port whose own achievements show resets nothing of TrophyNX's, though clearing its data does", async () => {
  const { home } = await freshPc();
  reset.setUserDataPath(path.join(home, 'aw'));
  const folder = path.join(home, 'Games', 'TotK');
  totkRecomp(folder);
  const [record] = switchPorts.attach(recompPorts.scan(folder));
  switchPorts.currentState(record, NO_PLAY);
  const own = reset.plan(libraryCard(record, { listName: undefined, listChoice: listChoice.OWN }));
  assert.equal(own.supported, false);
  assert.ok(own.switchRecord.ids.length > 0);

  const shown = reset.plan(libraryCard(record, { listChoice: listChoice.TROPHYNX }));
  reset.run(shown);
  assert.equal(switchPorts.isActive(record), true, "the card keeps showing TrophyNX's list once its unlocks are gone");
});

test("the achievement data menu opens the save TrophyNX's list is scored on, else the launcher's store", async () => {
  const { launcher } = await freshPc();
  const root = launcher.install('moons', 'Moons PC', { files: { 'OdysseyRecomp.exe': '' } });
  const save = path.join(root, 'saves');
  write(path.join(save, 'File0.bin'), saveOf('moon'));
  fs.mkdirSync(path.join(root, 'save'));
  const { menuFolders } = SOURCE_READERS[recomp.TYPE];
  assert.deepEqual(menuFolders(card(launcher)), [{ source: 'TrophyNX', path: save }]);

  launcher.list('moons', memoryList('moons', 'switch', [{ id: 1, title: 'Hat', description: 'Find Cappy', points: 5 }]));
  launcher.saveStore();
  assert.deepEqual(menuFolders(card(launcher)).map((entry) => entry.source), ['RecompLauncher']);
});

test('a port run through Wine is read in its prefix', LINUX_ONLY, async () => {
  await withWinePrefix(async ({ driveC, localAppData, write: writeIn }) => {
    await freshPc();
    const folder = path.join(driveC, 'Games', 'Odyssey');
    writeIn(path.join(folder, 'OdysseyRecomp.exe'), '');
    writeIn(path.join(localAppData, 'odyssey-recomp', 'save', 'File0.bin'), saveOf('moon'));
    const [record] = switchPorts.attach(recompPorts.scan(folder));
    assert.deepEqual(unlocked(switchPorts.currentState(record, NO_PLAY)), ['moon']);
  });
});
