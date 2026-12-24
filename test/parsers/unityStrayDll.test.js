'use strict';

// The emulator dropped in <Game>_Data itself, with no Plugins folder (Silksong, Discord): the game
// loads no steam_api at all, and Game Health called the setup valid.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir.js');
const { peBytes } = require('../helpers/fakePe.js');
const goldberg = require('../../app/parser/goldberg.js');
const gbeInstaller = require('../../app/parser/gbeInstaller.js');
const gameHealth = require('../../app/util/gameHealth.js');
const repair = require('../../app/util/gameHealthRepair.js');

const APPID = '1030300';
const GBE = Buffer.from('MZ gbe build ... steam_settings ... GSE Saves');
const VALVE = Buffer.from('MZ valve steam api');
const X86_64 = ['Plugins', 'x86_64'];

function install({ exe = peBytes(256), files = {} } = {}) {
  const dir = makeTempDir('aw-unity-stray-');
  const data = path.join(dir, 'Game_Data');
  const all = {
    'Game.exe': exe,
    'Game_Data/globalgamemanagers': 'unity',
    'Game_Data/steam_api64.dll': GBE,
    'Game_Data/steam_api64.dll.bak': VALVE,
    'Game_Data/steam_api.dll': GBE,
    'Game_Data/steam_settings/steam_appid.txt': APPID,
    'Game_Data/steam_settings/achievements.json': JSON.stringify([{ name: 'ACH_1', displayName: 'One', description: 'd', hidden: '0', icon: '', icongray: '' }]),
    ...files,
  };
  for (const [name, content] of Object.entries(all)) {
    if (content === null) continue;
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), content);
  }
  return { dir, data, exe: path.join(dir, 'Game.exe') };
}

const diagnose = (dir) => goldberg.diagnose({ gameDir: dir, appid: APPID, schema: null, savesRoots: [], shortcutExes: () => [] });
const strayIssue = (dir) => diagnose(dir).issues.find((issue) => issue.code === 'UNITY_DLL_NOT_LOADED');
const targets = ({ dir, exe }) => gbeInstaller.runtimeDllDirs({ gameDir: dir, exePath: exe, dllPaths: goldberg.detectEmulator(dir).dll });

test('an emulator in <Game>_Data itself is an error Game Health offers to repair', () => {
  const game = install();
  assert.equal(strayIssue(game.dir).level, 'error');
  assert.deepEqual(targets(game), [path.join(game.data, ...X86_64)]);

  const report = { ...diagnose(game.dir), dllCount: 2 };
  const health = gameHealth.deriveHealth({ installed: true, gameDirExists: true, exeExists: true, emulated: true, achievements: { total: 1, unlocked: 0 }, goldberg: report });
  const row = health.checks.find((check) => check.id === 'emulator');
  assert.equal(row.level, gameHealth.LEVEL.FAIL);
  assert.deepEqual(row.params.topics, ['location']);
  assert.equal(health.reason, 'emulator-runtime-missing');
  assert.ok(row.actions.includes(gameHealth.ACTION.INSTALL_RUNTIME));
});

test('the repair installs the emulator and its settings where Unity loads them', async () => {
  const game = install();
  const steamSettings = path.join(game.data, 'steam_settings');
  const base = repair.planRuntimeInstall({ gbeInstaller, gameDir: game.dir, exePath: game.exe, steamSettings });
  // The dll left there is another build than AW's: the switch planner must not follow it.
  const plan = repair.planRuntimeSwitch({ gbeInstaller, plan: base, dllPaths: goldberg.detectEmulator(game.dir).dll, isAwBuild: () => false });
  const source = path.join(makeTempDir('aw-unity-build-'), 'steam_api64.dll');
  const build = Buffer.concat([GBE, Buffer.from(' new')]);
  fs.writeFileSync(source, build);
  await repair.installEmulatorRuntime({ gbeInstaller, plan, steamSettings, dlls: { x64: source, x86: null, tag: 'test' }, goldberg, appid: APPID, log: { log() {}, error() {} } });

  const plugins = path.join(game.data, ...X86_64);
  assert.deepEqual(fs.readFileSync(path.join(plugins, 'steam_api64.dll')), build);
  assert.deepEqual(fs.readFileSync(path.join(plugins, 'steam_api64.dll.bak')), VALVE, 'the original stays the backup');
  assert.equal(goldberg.findSteamSettings(game.dir), path.join(plugins, 'steam_settings'));
  assert.ok(fs.existsSync(path.join(plugins, 'steam_settings', 'achievements.json')));
  assert.equal(strayIssue(game.dir), undefined);
  assert.deepEqual(targets(game), [plugins], 'a second repair leaves the stray copy alone');
});

test('the Plugins folder follows the release and the architecture', () => {
  const x86 = peBytes(256);
  x86.writeUInt16LE(0x014c, 0x44);
  const old = install({ files: { 'Game_Data/Plugins/other.dll': 'MZ' } });
  assert.deepEqual(targets(old), [path.join(old.data, 'Plugins')]);
  const small = install({ exe: x86 });
  assert.deepEqual(targets(small), [path.join(small.data, 'Plugins', 'x86')]);
});

test('a dll Unity can load, or a folder that is not a Unity one, is no stray', () => {
  const kept = { 'beside the exe': { 'steam_api64.dll': GBE }, 'in Plugins': { 'Game_Data/Plugins/x86_64/steam_api64.dll': GBE }, 'not Unity': { 'Game_Data/globalgamemanagers': null } };
  for (const [name, files] of Object.entries(kept)) assert.equal(strayIssue(install({ files }).dir), undefined, name);
});
