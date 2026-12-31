'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const monitor = require('../monitor.js');

test('built-in watch roots include the RLD! and CreamAPI emulator saves', async (t) => {
  if (process.platform !== 'win32' || !process.env.Public || !process.env.APPDATA) {
    return t.skip('Windows-only watch roots');
  }
  const folders = await monitor.getFolders([]);
  const dirs = folders.map((entry) => String(entry.dir || '').toLowerCase());
  const has = (target) => dirs.includes(String(target).toLowerCase());

  assert.equal(
    has(path.join(process.env.Public, 'Documents', 'Steam', 'RLD!')),
    true,
    'Public Documents Steam RLD! root must be watched',
  );
  assert.equal(
    has(path.join(process.env.APPDATA, 'Steam', 'RLD!')),
    true,
    'AppData Steam RLD! root must be watched',
  );
  assert.equal(
    has(path.join(process.env.APPDATA, 'CreamAPI')),
    true,
    'AppData CreamAPI root must be watched',
  );
  assert.equal(has(path.join(process.env.APPDATA, '.1911')), true, 'AppData .1911 (RAZOR1911) root must be watched');
  const cpy = folders.find((entry) => String(entry.dir || '').toLowerCase() === path.join(process.env.Public, 'Documents', 'Steam', 'CPY').toLowerCase());
  const codex = folders.find((entry) => String(entry.dir || '').toLowerCase() === path.join(process.env.Public, 'Documents', 'Steam', 'CODEX').toLowerCase());
  assert.ok(cpy, 'Public Documents Steam CPY root must be watched');
  assert.deepEqual(cpy.options, codex.options, "CPY is read like CODEX, whose tree it keeps");
  // These two used to carry a literal '*/*/' suffix that never exists on disk, so they were
  // silently dropped by the existsSync gate and Nemirtingas saves were never watched.
  assert.equal(has(path.join(process.env.APPDATA, 'NemirtingasEpicEmu')), true, 'Nemirtingas Epic root must be watched without a glob');
  assert.equal(has(path.join(process.env.APPDATA, 'NemirtingasGalaxyEmu')), true, 'Nemirtingas Galaxy root must be watched without a glob');
  assert.equal(dirs.some((dir) => dir.includes('*')), false, 'no watch root may contain a glob character');
});

test('the GOG UniverseLAN save root is watched for Achievements.ini, one appid folder per game', async (t) => {
  if (process.platform !== 'win32' || !process.env.LOCALAPPDATA) return t.skip('Windows-only watch roots');
  const folders = await monitor.getFolders([]);
  const entry = folders.find(
    (e) => path.resolve(String(e.dir || '')).toLowerCase() === path.resolve(process.env.LOCALAPPDATA, 'UniverseLAN').toLowerCase()
  );
  assert.ok(entry, '%LOCALAPPDATA%\\UniverseLAN must be watched');
  assert.equal(entry.options.recursive, true);
  const names = new Set((entry.options.file || []).map((name) => String(name).toLowerCase()));
  assert.ok(names.has('achievements.ini'), 'Achievements.ini must be watched');
});

test('the CreamAPI root is watched for the CreamAPI.Achievements.cfg the emulator writes, and it parses', async (t) => {
  if (process.platform !== 'win32' || !process.env.APPDATA) return t.skip('Windows-only watch roots');
  const folders = await monitor.getFolders([]);
  const entry = folders.find((e) => path.resolve(String(e.dir || '')).toLowerCase() === path.resolve(process.env.APPDATA, 'CreamAPI').toLowerCase());
  assert.ok(entry, '%APPDATA%\\CreamAPI must be watched');
  const names = new Set((entry.options.file || []).map((name) => String(name).toLowerCase()));
  assert.ok(names.has('creamapi.achievements.cfg'), 'stats\\CreamAPI.Achievements.cfg must be watched');

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-creamapi-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'CreamAPI.Achievements.cfg');
  fs.writeFileSync(file, '[ACH_ONE]\r\nachieved=true\r\nunlocktime=1712253\r\n');
  const [one] = await monitor.parse(file);
  assert.equal(one.name, 'ACH_ONE');
  assert.equal(one.Achieved, true);
});

test('a configured folder that repeats a built-in root is watched once, on the built-in options', async (t) => {
  if (process.platform !== 'win32' || !process.env.APPDATA) return t.skip('Windows-only watch roots');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-monitor-dup-'));
  try {
    // userDir.js seeds userdir.db with exactly these roots, so the app's own detector produced this.
    const root = path.join(process.env.APPDATA, 'Goldberg UplayEmu Saves');
    const config = path.join(tmp, 'userdir.db');
    fs.writeFileSync(config, JSON.stringify([{ path: root, notify: true, origin: 'auto', enabled: true }]), 'utf8');

    const folders = await monitor.getFolders(config);
    const matching = folders.filter((entry) => path.resolve(String(entry.dir || '')).toLowerCase() === path.resolve(root).toLowerCase());

    assert.equal(matching.length, 1, 'a duplicated root must yield exactly one watcher');
    // The generic configured-dir entry carries no uplayR2 flag; losing it would feed Ubisoft
    // product ids into the Steam lookup path.
    assert.equal(matching[0].options.uplayR2, true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('a disabled configured folder is excluded from Watchdog roots', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-monitor-disabled-'));
  try {
    const custom = path.join(tmp, 'custom-saves');
    const config = path.join(tmp, 'userdir.db');
    fs.mkdirSync(custom, { recursive: true });
    fs.writeFileSync(config, JSON.stringify([{ path: custom, notify: true, enabled: false }]), 'utf8');
    const dirs = (await monitor.getFolders(config)).map((entry) => path.resolve(String(entry.dir || '')).toLowerCase());
    assert.equal(dirs.includes(path.resolve(custom).toLowerCase()), false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('disabling a folder also stops the roots inside it, and only those', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-monitor-parent-'));
  try {
    const config = path.join(tmp, 'userdir.db');
    const [inside, beside] = [path.join(tmp, 'saves', 'emulator'), path.join(tmp, 'saves-kept')];
    for (const dir of [inside, beside]) fs.mkdirSync(dir, { recursive: true });
    const entries = [
      { path: path.join(tmp, 'saves'), notify: true, enabled: false },
      { path: inside, notify: true, enabled: true },
      { path: beside, notify: true, enabled: true },
    ];
    fs.writeFileSync(config, JSON.stringify(entries), 'utf8');
    const dirs = (await monitor.getFolders(config)).map((entry) => String(entry.dir || ''));
    assert.deepEqual([dirs.includes(inside), dirs.includes(beside)], [false, true]);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

/*
  ALI213 and the emulators built on it write their unlock state as either "Achievements.Bin" or
  "Achievements.ini", depending on the build. app/parser/steam.js reads both, but the watcher listed
  only the first - so a game running a build that writes the .ini spelling was watched, changed, and
  never once fired. Its unlocks turned up on the next library refresh instead of as a notification.
*/
test('an ALI213 game is watched for both spellings of its achievement file', async (t) => {
  if (process.platform !== 'win32') return t.skip('Windows-only watch roots');

  const game = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-ali213-'));
  const stats = path.join(game, 'Profile', 'Player', 'Stats');
  fs.mkdirSync(stats, { recursive: true });
  const ini = ['[Settings]', 'AppID = 339230', 'PlayerName = Player', 'SaveType = 0'];
  fs.writeFileSync(path.join(game, 'ALI213.ini'), ini.join('\n') + '\n');

  const userDir = path.join(game, 'userdir.db');
  fs.writeFileSync(userDir, JSON.stringify([{ path: game, notify: true, enabled: true }]));

  try {
    const folders = await monitor.getFolders(userDir);
    const watched = folders.find((entry) => String(entry.dir || '').toLowerCase() === stats.toLowerCase());
    assert.ok(watched, "the game's own stats folder must be watched");
    assert.equal(String(watched.options.appid), '339230', 'the AppID the emulator declares is what the unlock is attributed to');

    const names = new Set((watched.options.file || []).map((name) => String(name).toLowerCase()));
    assert.ok(names.has('achievements.bin'), 'the binary spelling stays watched');
    assert.ok(names.has('achievements.ini'), 'the ini spelling must be watched too');
  } finally {
    fs.rmSync(game, { recursive: true, force: true });
  }
});

/*
  #247: an ALI213 game creates Profile\<PlayerName>\Stats on its first unlock. Its saved folder named
  nothing to watch until then, so the folder never reached the pending roots and that unlock gave no
  toast. It is now named in advance, beside the config, as the library predicts it.
*/
test('an ALI213 save folder that does not exist yet is still listed, to be waited for', async (t) => {
  const game = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-ali213-pending-'));
  t.after(() => fs.rmSync(game, { recursive: true, force: true }));
  const typed = path.join(game, 'typed');
  const untyped = path.join(game, 'untyped');
  fs.mkdirSync(typed);
  fs.mkdirSync(untyped);
  fs.writeFileSync(path.join(typed, 'SteamConfig.ini'), '[Settings]\nAppID = 221040\nPlayerName = Player\nSaveType = 0\n');
  fs.writeFileSync(path.join(untyped, 'valve.ini'), '[Settings]\nAppID = 339230\n');
  const userDir = path.join(game, 'userdir.db');
  fs.writeFileSync(userDir, JSON.stringify([{ path: typed, enabled: true }, { path: untyped, enabled: true }]));

  const folders = await monitor.getFolders(userDir, {}, [], []);
  const find = (dir) => folders.find((entry) => path.resolve(entry.dir) === path.resolve(dir));
  const player = find(path.join(typed, 'Profile', 'Player', 'Stats'));
  assert.ok(player, `got: ${JSON.stringify(folders.map((entry) => entry.dir))}`);
  assert.equal(String(player.options.appid), '221040');
  assert.ok(find(path.join(untyped, 'Profile', 'Stats')), 'no SaveType: Profile\\Stats');
});

// The scan's scene folders (cfg/saveRedirects.json) are watched once: one already under a watched
// root, or a saved folder's own, is not watched a second time.
test('a scene folder from the scan is watched once, with its own appid and files', async () => {
  const base = path.resolve(path.sep, 'aw-scene-roots');
  const stats = path.join(base, 'RE6', 'Profile', 'Player', 'Stats');
  const rune = path.join(base, 'Game', 'Steam', 'RUNE', '400');
  const covered = path.join(base, 'gse', '400');
  const redirects = [path.join(base, 'gse'), { dir: stats, appid: '221040', source: 'ALI213' }, { dir: rune, appid: '400', source: 'Rune' }, { dir: covered, appid: '400', source: 'Rune' }];

  const folders = await monitor.getFolders([], {}, redirects, []);
  const find = (dir) => folders.filter((entry) => path.resolve(entry.dir) === path.resolve(dir));
  assert.equal(find(stats).length, 1);
  assert.deepEqual(find(stats)[0].options.file, ['Achievements.Bin', 'Achievements.ini']);
  assert.equal(find(rune).length, 1);
  assert.equal(find(rune)[0].options.statsSibling, true, 'a CODEX/RUNE stats.ini stands for its achievements.ini');
  assert.equal(find(covered).length, 0, 'already under a recursive root');
});

/*
  Settings writes every row with notify: true and shows no switch for it, and the library reads a row
  without it (or a bare path string) as a folder to scan. The Watchdog dropped both, so such a folder
  was in the library but never notified.
*/
test('a saved folder without notify, or saved as a bare path, is watched like the library reads it', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-monitor-notify-'));
  try {
    const plain = path.join(tmp, 'plain');
    const bare = path.join(tmp, 'bare');
    for (const game of [plain, bare]) {
      fs.mkdirSync(game, { recursive: true });
      fs.writeFileSync(path.join(game, 'tenoke.ini'), '[TENOKE]\nid = 1234 # game\n');
    }
    const config = path.join(tmp, 'userdir.db');
    fs.writeFileSync(config, JSON.stringify([{ path: plain, enabled: true }, bare]), 'utf8');
    const dirs = (await monitor.getFolders(config)).map((entry) => path.resolve(String(entry.dir || '')).toLowerCase());
    assert.ok(dirs.includes(path.join(plain, 'SteamData').toLowerCase()), 'a row without notify is watched');
    assert.ok(dirs.includes(path.join(bare, 'SteamData').toLowerCase()), 'a bare path row is watched');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('a saved folder whose emulator config cannot be read into a watch is logged with its path', async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-monitor-broken-'));
  const log = require('../util/log.js');
  const warnings = [];
  t.mock.method(log, 'warn', (line) => warnings.push(String(line)));
  try {
    const game = path.join(tmp, 'game');
    fs.mkdirSync(game, { recursive: true });
    // A tenoke.ini with no [TENOKE] section names no appid.
    fs.writeFileSync(path.join(game, 'tenoke.ini'), '[Other]\nid = 1\n');
    const config = path.join(tmp, 'userdir.db');
    fs.writeFileSync(config, JSON.stringify([{ path: game, notify: true, enabled: true }]), 'utf8');
    await monitor.getFolders(config);
    assert.ok(warnings.some((line) => line.includes(game)), `a warning names the folder (got ${JSON.stringify(warnings)})`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
