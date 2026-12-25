'use strict';

/*
  GTA VI under every runtime AmericasLauncher and the runtimes' own launchers install, and the files
  their achievements are recorded in. The VODKA case is a reported layout, synthetic: a runner built
  from source, launch options in the newer runners.<id>.env shape, Meritline in its mods folder and
  no progress saved yet, which showed Grand Theft Auto VI with no achievements.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../helpers/tempDir');

const envRoot = makeTempDir('aw-gta6-runners-');
process.env.AW_USER_DATA = path.join(envRoot, 'userData');
for (const name of ['XDG_DATA_HOME', 'XDG_CONFIG_HOME', 'WINEPREFIX']) delete process.env[name];
process.env.USERPROFILE = process.env.HOME = envRoot;

const meritline = require('../../app/parser/meritline.js');
const runners = require('../../app/parser/gta6Runners.js');

const LOCAL = path.join(envRoot, 'Local');
const ROAMING = path.join(envRoot, 'Roaming');
const host = { id: 'native', kind: 'native', env: { LOCALAPPDATA: LOCAL, APPDATA: ROAMING }, regValue: () => null, localPath: (value) => value };
const PROGRESS = '# id percent unlocked_unix\n1 100 1765400000\n14 74 0\n';

function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof content === 'object' && !Buffer.isBuffer(content) ? JSON.stringify(content) : content);
  return file;
}

const shaders = (dir) => write(path.join(dir, 'shader-replace', '0123456789abcdef.pixel.dxil'), 'DXBC');
const launcher = (config, options) => {
  write(path.join(LOCAL, 'AmericasLauncher', 'config.json'), config);
  if (options) write(path.join(LOCAL, 'AmericasLauncher', 'launch-options.json'), options);
};
const aged = (file, seconds) => fs.utimesSync(file, new Date(Date.now() - seconds * 1000), new Date(Date.now() - seconds * 1000));
const scanned = () => meritline.scan([host])[0];

test.beforeEach(() => {
  for (const dir of [LOCAL, ROAMING, path.join(envRoot, 'Games')]) fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(LOCAL, { recursive: true });
});
test.after(() => fs.rmSync(envRoot, { recursive: true, force: true }));

test('VODKA built by AmericasLauncher: its card lists the 54 achievements before anything is saved', async () => {
  const game = path.join(envRoot, 'Games', 'GTA VI', 'Game');
  fs.mkdirSync(game, { recursive: true });
  const release = path.join(LOCAL, 'AmericasLauncher', 'sources', 'vodka', 'target', 'release');
  launcher({ SelectedRunnerId: 'vodka', OneClickRunnerId: '', VodkaRoot: '', CustomRunnersDir: '', LinkedRunners: {}, PlayerRunnerFolders: [], GameFolder: game }, { runners: { vodka: { env: { LARP_RT: 'hardware' } } } });
  // cargo's own layout: the shaders in target, not beside the program; another build tool's exe beside it.
  shaders(path.dirname(release));
  const exe = write(path.join(release, 'vodka.exe'), 'MZ');
  write(path.join(release, 'vodka-launcher.exe'), 'MZ');
  write(path.join(release, 'texconv.exe'), 'MZ');
  write(path.join(release, 'mods', 'Achievements.dll'), 'MZ VICTORY_ACH_DIR');

  const record = scanned();
  assert.equal(record.data.exe, exe);
  assert.ok(record.data.claimedDirs.includes(game), 'the game files are not listed as a second game');
  assert.equal(meritline.runsGta6('vodka.exe', exe, [host]), true);
  const real = global.fetch;
  global.fetch = async () => ({ ok: false, status: 404 });
  try {
    assert.equal((await meritline.getGameData(record.data)).achievement.total, 54);
  } finally {
    global.fetch = real;
  }
  assert.deepEqual(meritline.getAchievements(record.data), []);

  const saved = write(path.join(LOCAL, 'victory', 'Achievements', 'progress.txt'), PROGRESS);
  assert.equal(scanned().data.stateFile, saved);
});

test('every runner is found where its launcher keeps it', () => {
  const games = path.join(envRoot, 'Games');
  const cases = [
    ['larp more better', path.join(LOCAL, 'larp-more-better', 'bin', 'larp.exe'), {}],
    ['gimzzy', path.join(LOCAL, 'gimzzylarp', 'bin', 'larp.exe'), {}],
    ['minixs', path.join(LOCAL, 'minixs', 'MiniXS.exe'), {}],
    ['minixs moved', path.join(games, 'minixs', 'MiniXS.exe'), { MiniXsFolder: games }],
    ['minixs linked', path.join(games, 'mine', 'MiniXS.exe'), { MiniXsLinkedDir: path.join(games, 'mine') }],
    ['bogdy', path.join(LOCAL, 'VIctoryBogdy', 'victory-amd.exe'), {}],
    ['darner', path.join(games, 'Darner', 'darner.exe'), { DarnerFolder: path.join(games, 'Darner') }],
    ['foxhound', path.join(LOCAL, 'AmericasLauncher', 'foxhound', 'Foxhound.exe'), {}],
    ['revictory', path.join(LOCAL, 'revictory', 'victory.exe'), {}],
    ['vodka release', path.join(LOCAL, 'vodka', 'vodka.exe'), {}],
    ['vodka moved', path.join(games, 'V', 'vodka.exe'), { VodkaInstallDir: path.join(games, 'V') }],
    ['vodka-rdna', path.join(LOCAL, 'AmericasLauncher', 'releases', 'vodka-rdna', 'vodka.exe'), {}],
    ['custom runner', path.join(games, 'R', 'sources', 'custom2', 'target', 'release', 'victory.exe'), { CustomRunnersDir: path.join(games, 'R') }],
    ['linked copy', path.join(games, 'own', 'vodka.exe'), { LinkedRunners: { vodka: path.join(games, 'own', 'vodka.exe') } }],
    ['player folder', path.join(games, 'kovak', 'kovak.exe'), { PlayerRunnerFolders: [path.join(games, 'kovak')] }],
  ];
  for (const [name, exe, config] of cases) {
    fs.rmSync(LOCAL, { recursive: true, force: true });
    fs.rmSync(games, { recursive: true, force: true });
    launcher(config);
    write(exe, 'MZ');
    if (exe.endsWith('larp.exe')) shaders(path.dirname(exe));
    const found = meritline.runtimePrograms([host]).map((entry) => entry.toLowerCase());
    assert.deepEqual(found, [exe.toLowerCase()], name);
  }
});

test('the runner the launcher has selected is the one the card starts', () => {
  launcher({ SelectedRunnerId: 'vodka' });
  shaders(path.join(LOCAL, 'CNF-Larp-Community', 'bin'));
  write(path.join(LOCAL, 'CNF-Larp-Community', 'bin', 'larp.exe'), 'MZ');
  const vodka = write(path.join(LOCAL, 'AmericasLauncher', 'releases', 'vodka', 'vodka.exe'), 'MZ');
  assert.equal(scanned().data.exe, vodka);
});

test('LarpCity, Larp More Better and Tequila: the achievements they record themselves are read', () => {
  const own = write(path.join(LOCAL, 'larp', 'data', '7952987A', 'achievements.txt'), '# id percent\n1\t100\n14\t48\n1000\t100\n');
  assert.ok(meritline.stateFiles({ hosts: [host] }).includes(own));
  const progress = meritline.readProgress(own);
  assert.deepEqual([...progress], [[1, { percent: 100, time: 0 }], [14, { percent: 48, time: 0 }]]);
  assert.equal(meritline.isUnlocked(progress.get(1)), true, 'reported whole, though its time is not kept');
  assert.equal(meritline.isUnlocked(progress.get(14)), false);

  const json = write(path.join(path.dirname(own), 'achievements.json'), { schema: 1, title_id: '7952987A', entries: { 1: { percent: 100, unlocked_at: 1765400000, imported: false }, 3: { percent: 100, unlocked_at: null, imported: true }, 14: { percent: 48, unlocked_at: null } } });
  assert.deepEqual(meritline.readProgress(json).get(1), { percent: 100, time: 1765400000 });
  assert.equal(meritline.isUnlocked(meritline.readProgress(json).get(3)), true);
  assert.equal(meritline.readProgress(write(path.join(envRoot, 'other.json'), { schema: 2 })), null);
});

test("each runtime's own data folder is looked in, and the one launch options name", () => {
  const moved = path.join(envRoot, 'Games', 'Saves');
  fs.mkdirSync(moved, { recursive: true });
  launcher({ SelectedRunnerId: 'vodka' }, { runners: { vodka: { env: { LARP_DATA_DIR: moved } } } });
  for (const dir of ['CNF-Larp-Community', 'larp-more-better', 'minixs']) fs.mkdirSync(path.join(LOCAL, dir), { recursive: true });
  fs.mkdirSync(path.join(ROAMING, 'app.kovak'), { recursive: true });
  const dirs = runners.dataDirs(host);
  assert.equal(dirs[0], moved);
  for (const dir of ['CNF-Larp-Community', 'larp-more-better', 'minixs']) assert.ok(dirs.includes(path.join(LOCAL, dir, 'data')), dir);
  assert.ok(dirs.includes(path.join(ROAMING, 'app.kovak', 'data')));
  assert.ok(!dirs.includes(path.join(LOCAL, 'JustCity', 'data')), 'a runtime that is not there adds no folder to watch');
});

test("TEQUILA's launcher names its runtime and its data folder, under APPDATA or beside it when portable", () => {
  const exe = write(path.join(envRoot, 'Games', 'Tequila', 'tequila.exe'), 'MZ');
  const saves = path.join(envRoot, 'Games', 'Tequila saves');
  fs.mkdirSync(saves, { recursive: true });
  const settings = { paths: { larpExe: exe, gameDir: path.join(envRoot, 'Games', 'GTA VI'), dataDir: saves } };
  const config = write(path.join(ROAMING, 'app.tequila.launcher', 'launcher-config.json'), settings);
  assert.deepEqual(meritline.runtimePrograms([host]), [exe]);
  assert.ok(runners.dataDirs(host).includes(saves));

  fs.rmSync(config);
  write(path.join(path.dirname(exe), 'launcher-config.json'), settings);
  assert.deepEqual(meritline.runtimePrograms([host]), [], 'nothing recorded: a scan or the running game brings the folder');
  assert.ok(meritline.stateFiles({ hosts: [host], playing: exe }).includes(path.join(saves, '7952987A', 'achievements.json')));
});

test('Larp More Better unzipped anywhere: the data folder its lmb.toml moves is read', () => {
  const root = path.join(envRoot, 'Games', 'LarpMoreBetter');
  const exe = write(path.join(root, 'bin', 'larp.exe'), 'MZ');
  const toml = (value) => write(path.join(root, 'lmb.toml'), `[meta]\ngame_dir = 'C:\\Games\\GTA VI'\nLARP_DATA_DIR = "no"\n\n[overrides]\n# LARP_DATA_DIR = "commented"\nLARP_DATA_DIR = ${value}\n\n[addons]\ndlc = true\n`);
  const files = () => meritline.stateFiles({ hosts: [host], playing: exe });
  const moved = path.join(envRoot, 'Games', 'LMB data');
  toml(JSON.stringify(moved));
  assert.ok(files().includes(path.join(moved, '7952987A', 'achievements.json')));
  assert.ok(files().includes(path.join(root, 'data', '7952987A', 'achievements.json')), 'its default folder still is');
  toml("'elsewhere'");
  assert.ok(files().includes(path.join(root, 'elsewhere', '7952987A', 'achievements.json')), 'relative to its launcher');
  assert.ok(!files().some((file) => /commented|[\\/]no[\\/]/.test(file)));
});

test('the other achievement mods: SumoNoir, Achievements Enhanced and Local Achievements', () => {
  const sumo = write(path.join(LOCAL, 'larp', 'achievements', 'progress.txt'), '# id percent unlocked_unix\n5 100 1\n');
  const enhanced = write(path.join(LOCAL, 'GTA VI Achievements Enhanced', 'progress.txt'), '# achievements-progress-v3\n# id percent unlocked_unix (0 means unknown)\n6 100 0\n');
  const bin = path.join(LOCAL, 'vodka');
  write(path.join(bin, 'vodka.exe'), 'MZ');
  write(path.join(bin, 'mods', 'local_achievements.dll'), 'MZ');
  const parts = write(path.join(bin, 'mods', 'Local-interactives', 'local_achievements.txt'), '; kept here\n\n[[checklist.txt]]\n9 100 5\n\n[[achievements.txt]]\n7 100 1765400000\n8 20 0\n\n[[achievements.bak]]\n10 100 5\n');
  const files = meritline.stateFiles({ hosts: [host] }).map((file) => file.toLowerCase());
  for (const file of [sumo, enhanced, parts]) assert.ok(files.includes(file.toLowerCase()), file);
  assert.deepEqual(meritline.readProgress(sumo).get(5), { percent: 100, time: 0 }, '1 stands for an unknown time');
  assert.equal(meritline.isUnlocked(meritline.readProgress(enhanced).get(6)), true);
  assert.deepEqual([...meritline.readProgress(parts).keys()], [7, 8], 'only the progress part');
  assert.equal(meritline.readProgress(write(path.join(envRoot, 'parts.txt'), '[[checklist.txt]]\n9 100 5\n')), null);
});

test('a mod in the mods folder of the game itself counts like one beside the runtime', async () => {
  const game = path.join(envRoot, 'Games', 'GTA VI', 'Game');
  launcher({ SelectedRunnerId: 'vodka', GameFolder: game });
  write(path.join(LOCAL, 'vodka', 'vodka.exe'), 'MZ');
  assert.equal(scanned().data.recorder, false);
  const dll = write(path.join(game, 'mods', 'Achievements.dll'), 'MZ VICTORY_ACH_DIR');
  assert.equal(scanned().data.recorder, true);

  fs.rmSync(dll);
  write(path.join(game, 'mods', 'local_achievements.dll'), 'MZ');
  const saved = write(path.join(game, 'mods', 'local-achievements', 'achievements.txt'), PROGRESS);
  assert.equal(scanned().data.recorder, true);
  assert.equal(scanned().data.stateFile, saved);
});

test("the mods folder chosen in VODKA's launcher counts for the runtime it starts, and for no other", () => {
  const exe = write(path.join(envRoot, 'Games', 'V', 'vodka.exe'), 'MZ');
  const mods = path.join(envRoot, 'Games', 'My mods');
  const config = (larpExe) => write(path.join(ROAMING, 'app.skuza.vodka', 'launcher-config.json'), { paths: { larpExe, modsDir: mods } });
  const saved = write(path.join(mods, 'local-achievements', 'achievements.txt'), PROGRESS);
  config(exe);
  assert.equal(scanned().data.recorder, false, 'an empty mods folder records nothing');
  write(path.join(mods, 'local_achievements.dll'), 'MZ');
  assert.equal(scanned().data.recorder, true);
  assert.equal(scanned().data.stateFile, saved);

  config(write(path.join(envRoot, 'Games', 'Other', 'vodka.exe'), 'MZ'));
  assert.deepEqual(runners.addedMods(host, [path.dirname(exe)]), []);
});

test('LARP_MODS_DIR: launch options, a runner script and Larp More Better each add a mods folder', () => {
  const built = path.join(LOCAL, 'AmericasLauncher', 'sources', 'vodka');
  const release = path.join(built, 'target', 'release');
  write(path.join(release, 'vodka.exe'), 'MZ');
  const option = (value) => launcher({ SelectedRunnerId: 'cnf' }, { runners: { vodka: { env: { LARP_MODS_DIR: value } } } });
  option('{sourceDir}\\mods');
  assert.deepEqual(runners.addedMods(host, [release]), [path.join(built, 'mods')]);
  option(path.join(envRoot, 'Games', 'Mods'));
  assert.deepEqual(runners.addedMods(host, [release]), [path.join(envRoot, 'Games', 'Mods')]);
  write(path.join(release, 'bin', 'launch.ps1'), "$env:LARP_MODS_DIR = Join-Path $here 'extra'\n");
  assert.deepEqual(runners.addedMods(host, [release]), [path.join(release, 'bin', 'extra')]);

  const root = path.join(envRoot, 'Games', 'LarpMoreBetter');
  write(path.join(root, 'lmb.toml'), "[overrides]\nLARP_DATA_DIR = 'saves'\nLARP_MODS_DIR = 'my mods'\n");
  assert.deepEqual(runners.addedMods(host, [path.join(root, 'bin'), root]), [path.join(root, 'my mods')]);
  assert.deepEqual(runners.movedData(host, root), [path.join(root, 'saves')]);
});

test("VODKA's own launcher on Linux: its runtime, data and mods folders come from ~/.config/vodka", { skip: process.platform === 'win32' && 'Linux-only' }, (t) => {
  t.after(() => delete process.env.XDG_CONFIG_HOME);
  process.env.XDG_CONFIG_HOME = path.join(envRoot, 'Games', 'config');
  const linux = { id: 'linux', kind: 'linux', env: { LOCALAPPDATA: LOCAL, APPDATA: LOCAL, USERPROFILE: envRoot }, regValue: () => null, localPath: (value) => value };
  const exe = write(path.join(envRoot, 'Games', 'vodka', 'vodka.exe'), 'MZ');
  const [saves, mods] = ['Saves', 'Mods'].map((name) => path.join(envRoot, 'Games', name));
  write(path.join(process.env.XDG_CONFIG_HOME, 'vodka', 'launcher-config.json'), { paths: { larpExe: exe, dataDir: saves, modsDir: '~/Games/Mods' }, linux: { runner: 'proton' } });
  assert.deepEqual(meritline.runtimePrograms([linux]), [exe]);
  assert.ok(runners.dataDirs(linux).includes(saves));
  assert.deepEqual(runners.addedMods(linux, [path.dirname(exe)]), [mods]);
  assert.deepEqual(meritline.runtimePrograms([host]), [], 'a Wine prefix has none of its own there');
});

test('a launcher setting of another type is ignored', () => {
  launcher({ OneClickRunnerId: { toString: 1 }, SelectedRunnerId: 7, LinkedRunners: [null], GameFolder: [] }, { runners: 3 });
  assert.doesNotThrow(() => meritline.stateFiles({ hosts: [host], ports: true }));
});

test('the file written last that holds progress is read; a new, empty one never hides it', () => {
  const old = write(path.join(LOCAL, 'victory', 'Achievements', 'progress.txt'), PROGRESS);
  const fresh = write(path.join(LOCAL, 'larp', 'achievements', 'progress.txt'), '# id percent unlocked_unix\n');
  const broken = write(path.join(LOCAL, 'larp', 'data', '7952987A', 'achievements.txt'), 'garbage\n');
  aged(old, 600);
  assert.equal(meritline.stateFile([fresh, broken, old]), old);
  fs.writeFileSync(fresh, '# id percent unlocked_unix\n2 100 1765401000\n');
  assert.equal(meritline.stateFile([fresh, broken, old]), fresh);
});
