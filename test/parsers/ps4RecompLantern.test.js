'use strict';

/*
  Lantern Engine, the Bloodborne recompilation, on synthetic packages: found by its package.json and
  runtime, its folders read from the launcher's settings, and its tagged trophies.log rows, where a
  trophy recovered from an old save ("own-save") is imported like any other.
*/
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-ps4lantern-'));
const saved = { APPDATA: process.env.APPDATA, XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME };
const appData = path.join(temp, 'AppData', 'Roaming');
process.env.APPDATA = appData;
// A native Linux launcher keeps its settings under ~/.config: the same folder here, so both systems read it.
process.env.XDG_CONFIG_HOME = appData;

const ps4Recomp = require(path.join(__dirname, '..', '..', 'app', 'parser', 'ps4Recomp.js'));
const logs = require(path.join(__dirname, '..', '..', 'app', 'parser', 'ps4RecompLogs.js'));
const fixture = require(path.join(__dirname, '..', 'helpers', 'ps4Recomp.js'));

ps4Recomp.setDataRoot(path.join(temp, 'userData'));
const { identifyPort } = ps4Recomp._internal;

test.after(() => {
  for (const [key, value] of Object.entries(saved)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  fs.rmSync(temp, { recursive: true, force: true });
});

const unlocks = (record) => ps4Recomp.getAchievements(record.data).map((u) => [u.id, u.earned_time]);

function lantern(name, settings) {
  fs.rmSync(path.join(appData, 'Lantern Engine'), { recursive: true, force: true });
  const root = path.join(temp, name, 'Lantern');
  const game = fixture.makeGameDump(path.join(temp, name, 'CUSA03173'), { titleId: 'CUSA03173' });
  fixture.makeLanternPackage(root, { appData, settings: settings && settings(game) });
  return { root, game };
}

test('a Lantern package is a port of its own, its game and user folder from the launcher settings', () => {
  const { root } = lantern('basic', (game) => ({ game_dir: game }));
  assert.equal(identifyPort(root).port, 'lantern');
  const [record, ...others] = ps4Recomp.scan(path.dirname(root));
  assert.equal(others.length, 0, 'the dump beside it is its game, not another entry');
  assert.equal(record.appid, `ps4recomp-${fixture.NPCOMMID}`);
  assert.equal(record.data.userDir, path.join(root, 'user'));
  assert.equal(record.data.exe, path.join(root, 'Lantern Engine.exe'));
  assert.equal(record.data.launchArgs, '--play', 'the GUI launcher starts the game only when asked to');
  assert.deepEqual(record.data.logs, ['trophies.log'], 'no session log of another profile counts');
});

test('a package.json naming another engine, or a Lantern package without its runtime, is no Lantern port', () => {
  const root = path.join(temp, 'other', 'Pkg');
  fixture.write(path.join(root, 'package.json'), JSON.stringify({ engine: 'node', version: '1.0.0' }));
  fixture.write(path.join(root, 'engine', 'out', 'bb-probe.exe'), 'MZ');
  assert.equal(identifyPort(root), null);
  const bare = path.join(temp, 'bare', 'Lantern');
  fixture.write(path.join(bare, 'package.json'), JSON.stringify({ engine: 'lantern', version: '1.0.0' }));
  assert.equal(identifyPort(bare), null);
});

test('extra_env, user_dir and the selected player profile move the user folder; game_dir.txt names the game', () => {
  const root = path.join(temp, 'profile', 'Lantern');
  const game = fixture.makeGameDump(path.join(temp, 'profile', 'Dump'), { titleId: 'CUSA03173' });
  fs.rmSync(path.join(appData, 'Lantern Engine'), { recursive: true, force: true });
  const saves = path.join(temp, 'profile', 'Saves');
  fixture.makeLanternPackage(root, { appData, gameDirTxt: game, settings: { user_dir: saves, player_profiles: 'Main|Hunter Two', player_profile: 'hunter two' } });
  const [record] = ps4Recomp.scan(root);
  assert.equal(record.data.userDir, path.join(saves, 'profiles', 'Hunter Two'));

  fixture.settingsFile(appData, 'Lantern Engine', { game_dir: game, extra_env: `BB_USER_DIR="${path.join(temp, 'profile', 'Env')}"` });
  assert.equal(ps4Recomp.scan(root)[0].data.userDir, path.join(temp, 'profile', 'Env'));
});

test('settings naming another package leave this one without a game', () => {
  const { root } = lantern('elsewhere', (game) => ({ game_dir: game, port_dir: path.join(temp, 'somewhere-else') }));
  assert.deepEqual(ps4Recomp.scan(root), []);
});

test('tagged rows count only in a Lantern log; own-save rows and their platinum are silent', () => {
  const lines = ['3 1700000000 unlocked', '1 1700000100 own-save save1', '0 1700000100', '2 1700000200 unlocked', '0 1700000300'];
  assert.deepEqual(logs.parseTrophiesLog(lines).map((u) => u.time), [1700000100, 1700000300], 'another port reads untagged rows only');
  const tagged = logs.parseTrophiesLog(lines, { tagged: true });
  assert.deepEqual(tagged.map((u) => [u.id, u.time, !!u.silent]), [
    ['3', 1700000000, false],
    ['1', 1700000100, true],
    ['0', 1700000100, true],
    ['2', 1700000200, false],
    ['0', 1700000300, false],
  ]);
});

test('a Lantern trophies.log is read whole, the recovered trophies flagged silent', () => {
  const { root } = lantern('log', (game) => ({ game_dir: game }));
  fixture.write(path.join(root, 'user', 'trophies.log'), '1 1700000000 own-save\n2 1700000500 unlocked\n');
  const [record] = ps4Recomp.scan(root);
  assert.deepEqual(unlocks(record).sort(), [['1', 1700000000], ['2', 1700000500]]);
  assert.deepEqual([...ps4Recomp.readUnlocks(record.data).silent], ['1']);
});
