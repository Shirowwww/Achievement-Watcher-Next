'use strict';

/*
  RecompLauncher's library.json as a player's looks: six ports of four consoles, half of them
  shipping no recomplauncher.json, one recording no exe, one recording its builder, and nothing in
  achievements/. Every install reaches the library on its own through discovery, once each, under
  the reader that knows it or as a RecompLauncher game without achievements, and adding the
  launcher's library folder by hand changes nothing: no "Unconfigured" twin appears.
*/
require('../helpers/offline.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../helpers/tempDir');
const { peBytes } = require('../helpers/fakePe.js');
const ps4Fixture = require('../helpers/ps4Recomp.js');
const ps3Fixture = require('../helpers/ps3Recomp.js');

const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron') return { ipcRenderer: { sendSync: () => false, invoke: async () => null } };
  if (request === '@electron/remote' || request.startsWith('@electron/remote/')) return {};
  return originalLoad.call(this, request, parent, isMain);
};

const ENV_KEYS = ['AW_USER_DATA', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'PUBLIC', 'PROGRAMDATA', 'HOME', 'XDG_DATA_HOME', 'XDG_CONFIG_HOME', 'WINEPREFIX'];
const savedEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
const envRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-recomplib-env-'));
for (const key of ['XDG_CONFIG_HOME', 'WINEPREFIX']) delete process.env[key];
Object.assign(process.env, {
  AW_USER_DATA: path.join(envRoot, 'userData'),
  USERPROFILE: envRoot,
  HOME: envRoot,
  APPDATA: path.join(envRoot, 'AppData', 'Roaming'),
  LOCALAPPDATA: path.join(envRoot, 'AppData', 'Local'),
  PUBLIC: path.join(envRoot, 'Public'),
  PROGRAMDATA: path.join(envRoot, 'ProgramData'),
  XDG_DATA_HOME: path.join(envRoot, 'share'),
});
for (const dir of [process.env.APPDATA, process.env.LOCALAPPDATA, path.join(process.env.PUBLIC, 'Desktop'), process.env.PROGRAMDATA]) fs.mkdirSync(dir, { recursive: true });

const achievements = require('../../app/parser/achievements.js');
const gameIndex = require('../../app/parser/gameIndex.js');
const libraryDirs = require('../../app/parser/libraryDirs.js');
const recomp = require('../../app/parser/recompAchievements.js');
const launcher = require('../../app/util/recompLauncher.js');
const sourceIdentity = require('../../app/util/sourceIdentity.js');
const { platformGroupOf } = require('../../app/util/platformGroups.js');

test.after(() => {
  Module._load = originalLoad;
  for (const [key, value] of Object.entries(savedEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  fs.rmSync(envRoot, { recursive: true, force: true });
});

const SOURCE = { steamEmu: true, pcports: true, ps3recomp: true, ps4recomp: true, ps5recomp: true };
const OPTION = { achievement: { lang: 'english', showHidden: true }, achievement_source: SOURCE, steam: { main: null }, fastStart: true };

function put(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

const program = (file, size = 2 * 1024 * 1024) => put(file, peBytes(size));

// The release files the launcher lists in each record, as in the real file: names only.
function record(id, name, root, exe, extra = {}) {
  const files = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else files.push(path.relative(root, full).split(path.sep).join('\\'));
    }
  };
  walk(root);
  return { id, name, repo: `dev/${id}`, tag: 'v1.0.0', version: 'v1.0.0', path: root, exe, asset: `${id}.zip`, size: 1, sha256: '0', verified: true, installed_at: 1, updated_at: 1, played_secs: 0, last_played: 0, files, pinned: false, sessions: [], proton: false, picks: {}, args: '', auto_update: false, local: false, setup_checked: true, ...extra };
}

// The player's launcher, ports in one library folder the launcher's settings name.
function makeLibrary() {
  const library = path.join(makeTempDir('aw-recomplib-'), 'PC Ports', '_RecompLauncher');
  const at = (id) => path.join(library, id);

  // PS4, no manifest, read from its own trophy files (a Bloodborne-like run.py port is the same case).
  ps4Fixture.makeCollectionPort(at('uncharted-pc'));
  // PS3 with a manifest, read from its own trophy files.
  ps3Fixture.makeLauncherPort(at('odyssey-port'));
  // PS4, no manifest, no reader: GR2port.
  program(path.join(at('gr2port'), 'Gravity Rush 2™.exe'));
  put(path.join(at('gr2port'), 'userdata', 'readme.txt'), 'x');
  // PS2, no manifest, exe in a subfolder beside a bigger tool: ICO PC.
  program(path.join(at('ico-pc'), 'x64', 'ico_pc_x64.exe'));
  program(path.join(at('ico-pc'), 'x64', 'tools', 'mc_import.exe'), 8 * 1024 * 1024);
  // Switch 2, exe null, built from the player's copy: Donkey Kong Bananza PC.
  const dkbManifest = { format: 1, name: 'DKB Recomp', prepare: { program: ['setup.sh', 'setup.command'], done: ['{install}/game/dkb'] }, start: { program: ['play.sh'] } };
  put(path.join(at('dkb-pc-recomp'), 'recomplauncher.json'), JSON.stringify(dkbManifest));
  program(path.join(at('dkb-pc-recomp'), 'DKB-Setup.exe'));
  put(path.join(at('dkb-pc-recomp'), 'game', 'dkb.ini'), '[main]\n');
  program(path.join(at('dkb-pc-recomp'), 'temp', 'dkb-game-d3708c7b0c5e', 'dkb.exe'));
  // Switch 2, a builder: library.json records the builder, the manifest starts the game.
  const heyManifest = {
    format: 1,
    name: 'HeyListen',
    prepare: { program: ['HeyListenBuilder.exe', 'HeyListen.AppImage'], done: ['{install}/HeyListen/image.bin'] },
    start: { program: ['HeyListenBuilder-Setup.exe', 'HeyListen.AppImage'], args: ['--play', '{install}/HeyListen'] },
  };
  put(path.join(at('heylisten'), 'recomplauncher.json'), JSON.stringify(heyManifest));
  program(path.join(at('heylisten'), 'HeyListenBuilder.exe'), 8 * 1024 * 1024);
  program(path.join(at('heylisten'), 'HeyListenBuilder-Setup.exe'));
  put(path.join(at('heylisten'), 'HeyListen', 'image.bin'), 'x');

  const installed = {
    'uncharted-pc': record('uncharted-pc', 'Uncharted PC', at('uncharted-pc'), 'Uncharted Launcher.exe', { mode: 'own' }),
    'odyssey-port': record('odyssey-port', 'Odyssey Port', at('odyssey-port'), 'Game.exe'),
    gr2port: record('gr2port', 'GR2port', at('gr2port'), 'Gravity Rush 2™.exe', { mode: 'own', set_up: 'v1.19' }),
    'ico-pc': record('ico-pc', 'ICO PC', at('ico-pc'), 'x64/ico_pc_x64.exe', { mode: 'own' }),
    'dkb-pc-recomp': record('dkb-pc-recomp', 'Donkey Kong Bananza PC Recomp', at('dkb-pc-recomp'), null, { set_up: 'v0.5.7', release_file: dkbManifest }),
    heylisten: record('heylisten', 'HeyListen', at('heylisten'), 'HeyListenBuilder.exe', { set_up: 'v0.4.4', release_file: heyManifest }),
  };
  const state = {
    format: 4,
    installed,
    removed_play_history: {},
    settings: { library_dir: library, library_dirs: [], rom_dirs: [], ui: { saved: {} } },
    roms: [],
    seen_apps: ['zelda64recomp', 'gr2port'],
    seen_versions: {},
    seen_soon: [],
    mods: {},
  };
  const dataDir = launcher.dataFolders()[0];
  put(path.join(dataDir, 'library.json'), JSON.stringify(state, null, 2));
  return { library, at, dataDir };
}

const EXPECTED = [
  'ps3recomp-NPWR00104_00',
  'ps4recomp-NPWR08661_00',
  'ps4recomp-NPWR08662_00',
  'ps4recomp-NPWR08663_00',
  'recomplauncher-dkb-pc-recomp',
  'recomplauncher-gr2port',
  'recomplauncher-heylisten',
  'recomplauncher-ico-pc',
];

async function discovered() {
  achievements.forgetInstallScanCache();
  const ids = await achievements.detectInstalledAppids(OPTION);
  return ids.filter((id) => /^(ps[345]recomp|recomplauncher|local)-/.test(id)).sort();
}

test('every RecompLauncher install is found on its own, once, and again once its folder is added by hand', async () => {
  const { library } = makeLibrary();
  assert.equal(ps3Fixture.NPCOMMID, 'NPWR00104_00');
  achievements.initDebug({ isDev: false, userDataPath: makeTempDir('aw-recomplib-logs-') });

  await libraryDirs.save([]);
  assert.deepEqual(await discovered(), EXPECTED, 'found from library.json alone');

  await libraryDirs.save([{ path: library, origin: 'manual', enabled: true }]);
  assert.deepEqual(await discovered(), EXPECTED, 'the library folder added in Settings brings no unrecognised twin');
});

test('a PC port the launcher installed is read from its own unlock file, not listed without achievements', async () => {
  const { at, dataDir } = makeLibrary();
  const root = at('savagewindrecomp');
  program(path.join(root, 'savagewind.exe'));
  put(path.join(root, 'achievements.txt'), '# Savage Wind achievements, per save\n@\tsave/save_0/1/game_data.sav\t1798233188\nleave_shrine\t1798232085\n');
  const state = JSON.parse(fs.readFileSync(path.join(dataDir, 'library.json'), 'utf8'));
  state.installed.savagewindrecomp = record('savagewindrecomp', 'Savage Wind', root, 'savagewind.exe', { mode: 'own' });
  put(path.join(dataDir, 'library.json'), JSON.stringify(state));

  const found = achievements._internal.launcherGames({ ...SOURCE, pcports: true }, []);
  const port = found.find((game) => game.data.port === 'savagewind');
  assert.equal(port.data.root, root);
  const kept = recomp.withoutNativeDuplicates(recomp.scan(), found).map((game) => game.appid);
  assert.equal(kept.includes('recomplauncher-savagewindrecomp'), false);
  assert.equal(achievements._internal.launcherGames({ ...SOURCE, pcports: false }, []).some((game) => game.data.port === 'savagewind'), false);

  const game = await achievements.getSavedAchievementsForAppid(OPTION, port, [port]);
  assert.deepEqual([game.achievement.total, game.achievement.unlocked, game.installed], [67, 1, true]);
});

test("a game whose own unlock file was moved away keeps the unlocks RecompLauncher holds, beside those of a new file", async (t) => {
  const { at, dataDir } = makeLibrary();
  t.after(() => fs.rmSync(path.join(dataDir, 'achievements'), { recursive: true, force: true }));
  achievements.initDebug({ isDev: false, userDataPath: makeTempDir('aw-recomplib-copies-') });
  const root = at('savagewindrecomp');
  const own = path.join(root, 'achievements.txt');
  program(path.join(root, 'savagewind.exe'));
  const state = JSON.parse(fs.readFileSync(path.join(dataDir, 'library.json'), 'utf8'));
  state.installed.savagewindrecomp = record('savagewindrecomp', 'Savage Wind', root, 'savagewind.exe', { mode: 'own' });
  put(path.join(dataDir, 'library.json'), JSON.stringify(state));
  const ids = { 1: 'leave_shrine', 2: 'shrine_25', 3: 'shrine_60' };
  const list = { format: 1, game: 'savagewindrecomp', source: 'event', console: 'switch', achievements: Object.entries(ids).map(([id, event]) => ({ id: Number(id), title: `RL ${id}`, points: 5, event })) };
  put(path.join(dataDir, 'achievements', 'lists', 'savagewindrecomp.json'), JSON.stringify(list));
  const saved = (id, at, extra = {}) => ({ game: 'savagewindrecomp', id, source: 'event', at, session: 's', casual: false, reason: '', earlier: false, synced: true, ...extra });
  const store = { unlocks: [saved(1, 1798000001), saved(2, 1798000002), saved(3, 1798000003, { test: true })], native: {}, alias: {}, mine: {} };
  const storeFile = path.join(dataDir, 'achievements', 'store.json');
  put(storeFile, JSON.stringify(store));
  const read = async () => {
    achievements.forgetInstallScanCache();
    achievements.forgetDiscoveryCache();
    const games = await achievements.makeList(OPTION, () => {});
    const cards = games.filter((game) => /savagewind/i.test(game.gameDir));
    assert.equal(cards.length, 1, 'one card, not one per reader');
    return { card: cards[0], unlocked: Object.fromEntries(cards[0].achievement.list.filter((a) => a.Achieved).map((a) => [a.name, Number(a.UnlockTime)])) };
  };

  const gone = await read();
  assert.deepEqual(gone.unlocked, { leave_shrine: 1798000001, shrine_25: 1798000002 }, "a maker's test unlock never counts");
  assert.equal(gone.card.achievement.unlocked, 2);
  assert.ok(achievements.getScanFingerprint().files.some(([file]) => file === storeFile), 'an unlock the launcher adds makes the stored library stale');

  put(own, '# Savage Wind achievements, per save\n@\tsave/save_0/1/game_data.sav\t1798233188\nleave_shrine\t1798232085\nshrine_60\t1798232090\n');
  const both = await read();
  assert.deepEqual(both.unlocked, { leave_shrine: 1798232085, shrine_25: 1798000002, shrine_60: 1798232090 }, "the game's own file keeps its dates");
  assert.deepEqual(both.card.launcherHeld, ['leave_shrine', 'shrine_25']);

  put(storeFile, '{ damaged');
  assert.deepEqual((await read()).unlocked, { leave_shrine: 1798232085, shrine_60: 1798232090 });
});

test('the playtime of a RecompLauncher card follows the port AW now reads itself, other ports keep theirs', async (t) => {
  const moved = [];
  t.mock.method(require('../../app/parser/playtime.js'), 'carryOver', async (from, to) => moved.push([from, to]));
  const { at } = makeLibrary();
  const cardOf = (id) => ({ appid: `recomplauncher-${id}`, data: { installRoot: at(id) } });
  const port = { appid: 'savagewind-card', data: { type: 'pcports', root: at('savagewindrecomp') } };
  await achievements._internal.carryPortPlaytime([cardOf('savagewindrecomp'), cardOf('odyssey-port')], [port]);
  assert.deepEqual(moved, [['recomplauncher-savagewindrecomp', 'savagewind-card']]);

  const inSubfolder = { ...port, data: { ...port.data, root: path.join(at('savagewindrecomp'), 'x64') } };
  await achievements._internal.carryPortPlaytime([cardOf('savagewindrecomp')], [inSubfolder]);
  assert.equal(moved.length, 2, 'the program sits in a folder of the install');
});

test('two library records pointing at one folder give one game', () => {
  const { at, dataDir } = makeLibrary();
  const state = JSON.parse(fs.readFileSync(path.join(dataDir, 'library.json'), 'utf8'));
  state.installed['gr2port-copy'] = { ...state.installed.gr2port, id: 'gr2port-copy', path: at('gr2port') };
  put(path.join(dataDir, 'library.json'), JSON.stringify(state));
  const ids = recomp.scan().map((r) => r.appid).filter((id) => id.startsWith('recomplauncher-gr2port'));
  assert.equal(ids.length, 1);
});

test('each port gets its name, the program that plays it, and no-achievements instead of a broken entry', async () => {
  const { at } = makeLibrary();
  const native = achievements._internal.launcherGames(SOURCE, []);
  const records = Object.fromEntries(recomp.withoutNativeDuplicates(recomp.scan(), native).map((r) => [r.appid, r]));
  assert.equal(records['recomplauncher-uncharted-pc'], undefined, 'a port its console reader reads keeps that reader');
  assert.equal(records['recomplauncher-odyssey-port'], undefined);

  const expected = {
    'recomplauncher-gr2port': ['GR2port', path.join(at('gr2port'), 'Gravity Rush 2™.exe')],
    'recomplauncher-ico-pc': ['ICO PC', path.join(at('ico-pc'), 'x64', 'ico_pc_x64.exe')],
    'recomplauncher-heylisten': ['HeyListen', path.join(at('heylisten'), 'HeyListenBuilder-Setup.exe')],
  };
  for (const [appid, [name, exe]] of Object.entries(expected)) {
    const game = await achievements.getSavedAchievementsForAppid(OPTION, records[appid], [records[appid]]);
    assert.equal(game.name, name);
    assert.equal(game.source, 'RecompLauncher');
    assert.equal(game.installed, true);
    assert.equal(game.achievement.total, 0);
    assert.equal(game.achievement.none, true, `${name} shows as a game without achievements`);
    assert.equal(gameIndex.get(appid).exePath, exe, `${name} is timed by its own program`);
    assert.equal(platformGroupOf(sourceIdentity.libraryBadgeOf(game.source), game.source).key, 'recomp');
  }

  const dkb = await achievements.getSavedAchievementsForAppid(OPTION, records['recomplauncher-dkb-pc-recomp'], [records['recomplauncher-dkb-pc-recomp']]);
  assert.equal(dkb.name, 'Donkey Kong Bananza PC Recomp');
  assert.equal(dkb.achievement.none, true);

  const trophies = native.find((record) => record.appid === 'ps3recomp-NPWR00104_00');
  const odyssey = await achievements.getSavedAchievementsForAppid(OPTION, trophies, [trophies]);
  assert.deepEqual([odyssey.source, odyssey.recompLauncher], ['PS3 Recomp', true], 'a port read by its console reader is still known as installed by the launcher');
});

test('the program comes from the manifest first, else the exe library.json records, never outside the install', () => {
  const { at, dataDir } = makeLibrary();
  assert.equal(launcher.gameProgram(at('gr2port')), path.join(at('gr2port'), 'Gravity Rush 2™.exe'));
  assert.equal(launcher.gameProgram(at('ico-pc').toUpperCase()), process.platform === 'win32' ? path.join(at('ico-pc').toUpperCase(), 'x64', 'ico_pc_x64.exe') : '', 'case only matters off Windows');
  assert.equal(launcher.gameProgram(at('dkb-pc-recomp')), '', 'an exe of null names nothing');

  const state = JSON.parse(fs.readFileSync(path.join(dataDir, 'library.json'), 'utf8'));
  state.installed.gr2port.exe = '../ico-pc/x64/ico_pc_x64.exe';
  put(path.join(dataDir, 'library.json'), JSON.stringify(state));
  assert.equal(launcher.gameProgram(at('gr2port')), '', 'a recorded exe that leaves its install is refused');
});

test('on Linux the records are read from the XDG data folder the same way', () => {
  const home = makeTempDir('aw-recomplib-linux-');
  const root = path.join(home, 'Games', 'Recomp Library', 'ico-pc');
  program(path.join(root, 'x64', 'ico_pc_x64'));
  const state = { installed: { 'ico-pc': { id: 'ico-pc', name: 'ICO PC', path: root, exe: 'x64/ico_pc_x64' } }, settings: { library_dir: path.dirname(root) } };
  put(path.join(home, '.local', 'share', 'com.recomplauncher.app', 'library.json'), JSON.stringify(state));
  const where = { platform: 'linux', env: {}, home };
  assert.deepEqual(launcher.installFolders(where), [path.resolve(root)], 'recorded without a manifest');
  assert.equal(launcher.gameProgram(root, where), path.join(root, 'x64', 'ico_pc_x64'));
  assert.deepEqual(recomp.scan(where).map((r) => [r.appid, r.data.name, r.data.installRoot]), [['recomplauncher-ico-pc', 'ICO PC', root]]);
});
