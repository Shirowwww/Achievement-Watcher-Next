'use strict';

/*
  The Blood of Dawnwalker, again: achievements unlocked when the game was started from AW Next and
  never when it was started from a Steam shortcut (added for Steam Input). gbe_fork reads SteamAppId
  and SteamGameId before its own steam_appid.txt, and for a non-Steam shortcut Steam fills those from
  a steam_appid.txt in the shortcut's start folder, or with the shortcut's own id when there is none. The unlocks then went
  to GSE Saves\<that id>. AW now writes the file where Steam reads it, and says so when it is missing.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../helpers/tempDir');

const goldberg = require(path.join(__dirname, '..', '..', 'app', 'parser', 'goldberg.js'));
const steamLibrary = require(path.join(__dirname, '..', '..', 'app', 'parser', 'steamLibrary.js'));
const awManagedConfig = require(path.join(__dirname, '..', '..', 'app', 'util', 'awManagedConfig.js'));
const gameHealth = require(path.join(__dirname, '..', '..', 'app', 'util', 'gameHealth.js'));

const tmp = makeTempDir('aw-shortcut-appid-');
const SCHEMA = { achievement: { total: 1, list: [{ name: 'FIRST', displayName: 'First', description: 'First one', hidden: 0 }] } };

// Steam's binary KeyValues, as shortcuts.vdf stores them.
const map = (key, body) => Buffer.concat([Buffer.from([0x00]), Buffer.from(`${key}\0`), body, Buffer.from([0x08])]);
const str = (key, value) => Buffer.concat([Buffer.from([0x01]), Buffer.from(`${key}\0${value}\0`)]);
const int = (key, value) => {
  const number = Buffer.alloc(4);
  number.writeInt32LE(value);
  return Buffer.concat([Buffer.from([0x02]), Buffer.from(`${key}\0`), number]);
};

// shortcuts.vdf holds the Windows paths Steam recorded, whichever host reads it.
function shortcutsVdf(exes) {
  const entries = exes.map((exe, index) =>
    map(String(index), Buffer.concat([int('appid', -1441195210 + index), str('AppName', `Game ${index}`), str('Exe', `"${exe}"`), str('StartDir', `"${path.win32.dirname(exe)}"`), map('tags', Buffer.alloc(0))]))
  );
  return Buffer.concat([map('shortcuts', Buffer.concat(entries)), Buffer.from([0x08])]);
}

function gbeGame(name) {
  const gameDir = path.join(tmp, name);
  const steamSettings = path.join(gameDir, 'steam_settings');
  fs.mkdirSync(steamSettings, { recursive: true });
  fs.writeFileSync(path.join(gameDir, 'steam_api64.dll'), 'emu');
  fs.writeFileSync(path.join(gameDir, `${name}.exe`), 'MZ');
  fs.writeFileSync(path.join(steamSettings, 'achievements.json'), JSON.stringify([{ name: 'FIRST', displayName: 'First', description: 'First one', hidden: '0', icon: '', icongray: '' }]));
  fs.writeFileSync(path.join(steamSettings, 'steam_appid.txt'), '3751260');
  return { gameDir, steamSettings, exe: path.join(gameDir, `${name}.exe`) };
}

test("Steam's shortcuts are read from every account's shortcuts.vdf", () => {
  const client = path.join(tmp, 'Steam');
  const config = path.join(client, 'userdata', '274782616', 'config');
  fs.mkdirSync(config, { recursive: true });
  fs.writeFileSync(path.join(config, 'shortcuts.vdf'), shortcutsVdf(['D:\\Games\\Dawnwalker\\Dawnwalker.exe', 'D:\\Emus\\Ryujinx.exe']));
  // An account whose file Steam is halfway through rewriting must not hide the others.
  fs.mkdirSync(path.join(client, 'userdata', '1', 'config'), { recursive: true });
  fs.writeFileSync(path.join(client, 'userdata', '1', 'config', 'shortcuts.vdf'), Buffer.from([0x00, 0x73]));

  assert.deepEqual(steamLibrary.shortcutLaunches({ clientDir: client }).map(({ exe }) => exe), ['D:\\Games\\Dawnwalker\\Dawnwalker.exe', 'D:\\Emus\\Ryujinx.exe']);
  assert.deepEqual(steamLibrary.shortcutLaunches({ clientDir: path.join(tmp, 'no-steam') }), []);
  assert.deepEqual(steamLibrary.shortcutLaunches({ clientDir: client })[0], { exe: 'D:\\Games\\Dawnwalker\\Dawnwalker.exe', startDir: 'D:\\Games\\Dawnwalker' });
});

// Measured on Steam's client: with the file only beside the exe, Steam passed the shortcut's own id.
test('the file goes in the shortcut start folder, not beside the exe', () => {
  const game = gbeGame('StartDir');
  const binaries = path.join(game.gameDir, 'Binaries', 'Win64');
  fs.mkdirSync(binaries, { recursive: true });
  const exe = path.join(binaries, 'Game-Win64-Shipping.exe');
  fs.writeFileSync(exe, 'MZ');

  assert.deepEqual(goldberg.shortcutLaunchDirs(game.gameDir, () => [{ exe, startDir: game.gameDir }]), [path.resolve(game.gameDir)]);
  assert.deepEqual(goldberg.shortcutLaunchDirs(game.gameDir, () => [{ exe, startDir: 'D:\\Elsewhere' }]), [], 'never writes outside the game');
});

// The unlocks of a shortcut-started game go to GSE Saves\<shortcut id>, which AW reads (shortcutSaveIds),
// so a shortcut with no steam_appid.txt is no longer a fault: that file made Steam lose the play time.
test('a Steam shortcut with no steam_appid.txt beside its exe is nothing to report', () => {
  const game = gbeGame('Dawnwalker');
  const report = goldberg.diagnose({ gameDir: game.gameDir, appid: '3751260', schema: SCHEMA, shortcutExes: () => [game.exe, 'D:\\Elsewhere\\Other.exe'] });
  assert.equal(report.issues.some((entry) => entry.code === 'STEAM_SHORTCUT_NO_APPID' || entry.code === 'AW_LAUNCH_APPID'), false);
  assert.deepEqual(report.launchDirs, [game.gameDir], 'only shortcuts into this game count');
});

test('a steam_appid.txt an older AW Next wrote is offered for removal, a foreign one never', async () => {
  const game = gbeGame('Older');
  const written = path.join(game.gameDir, 'steam_appid.txt');
  fs.writeFileSync(written, '3751260');
  const launcher = path.join(game.gameDir, 'Launcher');
  fs.mkdirSync(launcher);
  fs.writeFileSync(path.join(launcher, 'steam_appid.txt'), '999');
  fs.writeFileSync(path.join(game.steamSettings, awManagedConfig.LAUNCH_APPID_RECORD), JSON.stringify([{ file: written, appid: '3751260' }, { file: path.join(launcher, 'steam_appid.txt'), appid: '111' }]));

  const report = goldberg.diagnose({ gameDir: game.gameDir, appid: '3751260', schema: SCHEMA, shortcutExes: () => [game.exe] });
  const issue = report.issues.find((entry) => entry.code === 'AW_LAUNCH_APPID');
  assert.ok(issue && issue.level === 'warning');
  assert.ok(gameHealth.REPAIRABLE_GOLDBERG_CODES.has('AW_LAUNCH_APPID'), 'the repair button covers it');

  const summary = await goldberg.repair({ steamSettings: game.steamSettings, appid: '3751260', schema: SCHEMA, writeDlc: false, writeMain: false });
  assert.deepEqual(summary.removedLaunchAppIds, [written]);
  assert.equal(fs.existsSync(written), false, 'the file AW wrote is gone');
  assert.equal(fs.readFileSync(path.join(launcher, 'steam_appid.txt'), 'utf8'), '999', 'a file whose value changed is not AW\'s any more');
  assert.equal(fs.existsSync(path.join(game.steamSettings, awManagedConfig.LAUNCH_APPID_RECORD)), false);
});

test('a steam_appid.txt beside the shortcut exe naming another game is an appid mismatch', () => {
  const game = gbeGame('Spacewar Repack');
  fs.writeFileSync(path.join(game.gameDir, 'steam_appid.txt'), '480');
  const report = goldberg.diagnose({ gameDir: game.gameDir, appid: '3751260', schema: SCHEMA, shortcutExes: () => [game.exe] });
  const mismatch = report.issues.find((entry) => entry.code === 'APPID_MISMATCH');
  assert.ok(mismatch);
  assert.equal(mismatch.data.onDisk, '480');
  assert.equal(mismatch.data.expected, '3751260');

  const fixed = goldberg.writeSteamAppId({ steamSettings: game.steamSettings, appid: '3751260', launchDirs: report.launchDirs });
  assert.equal(fixed.changed, true);
  assert.equal(fs.readFileSync(path.join(game.gameDir, 'steam_appid.txt'), 'utf8'), '3751260');
  assert.ok(fixed.backupDir && fs.readdirSync(fixed.backupDir).length === 1, 'the old value is kept');
});

test('repair no longer writes a steam_appid.txt for a shortcut, and taking AW out still removes an old one', async () => {
  const game = gbeGame('Fresh');
  const summary = await goldberg.repair({ steamSettings: game.steamSettings, appid: '3751260', schema: SCHEMA, writeDlc: false, writeMain: false });
  assert.equal(summary.launchAppIds, undefined);
  assert.equal(fs.existsSync(path.join(game.gameDir, 'steam_appid.txt')), false, 'Steam keeps counting the play time');

  const old = path.join(game.gameDir, 'steam_appid.txt');
  fs.writeFileSync(old, '3751260');
  fs.writeFileSync(path.join(game.steamSettings, awManagedConfig.LAUNCH_APPID_RECORD), JSON.stringify([{ file: old, appid: '3751260' }]));
  const cleaned = awManagedConfig.strip(game.steamSettings, { includeIdentity: false });
  assert.ok(cleaned.removed.some((entry) => entry.file === old));
  assert.equal(fs.existsSync(old), false);
});

test('a dll folder without an exe gets no extra file', async () => {
  const gameDir = path.join(tmp, 'Unreal');
  const engine = path.join(gameDir, 'Engine', 'Binaries', 'ThirdParty', 'Steamworks', 'Steamv153', 'Win64');
  fs.mkdirSync(path.join(engine, 'steam_settings'), { recursive: true });
  fs.writeFileSync(path.join(engine, 'steam_api64.dll'), 'emu');
  const summary = await goldberg.repair({ steamSettings: path.join(engine, 'steam_settings'), appid: '3751260', schema: SCHEMA, writeDlc: false, writeMain: false });
  assert.deepEqual(summary.removedLaunchAppIds, []);
  assert.equal(fs.existsSync(path.join(engine, 'steam_appid.txt')), false);
});
