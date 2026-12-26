'use strict';

/*
  The GOG achievement fix on a Windows GOG game kept outside every prefix and started from a Steam
  shortcut, as on a Steam Deck: written to the prefix that shortcut runs in, or not at all.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { LINUX_ONLY } = require('../helpers/winePrefix.js');
const { peWithImports } = require('../helpers/fakePe.js');

const appDir = path.join(__dirname, '..', '..', 'app');
const winHosts = require('../../app/util/winHosts.js');
const gameHealth = require('../../app/util/gameHealth.js');
const repairJournal = require('../../app/util/repairJournal.js');
const { prefixHostFor } = require('../../app/util/gamePrefix.js');
const gogUniverseLan = require('../../app/parser/gogUniverseLan.js');
const installer = require('../../app/parser/gogUniverseLanInstaller.js');
const watchdogMonitor = require('../../watchdog/monitor.js');

const GOG_ID = '1453375253';
const STEAM_ID = '1663220';
const SHORTCUT_ID = 2853772086;

const vdfMap = (key, body) => Buffer.concat([Buffer.from([0x00]), Buffer.from(`${key}\0`), body, Buffer.from([0x08])]);
const vdfText = (key, value) => Buffer.concat([Buffer.from([0x01]), Buffer.from(`${key}\0${value}\0`)]);
function shortcutsVdf(id, exe) {
  const appid = Buffer.alloc(4);
  appid.writeUInt32LE(id);
  const entry = Buffer.concat([Buffer.from([0x02]), Buffer.from('appid\0'), appid, vdfText('Exe', `"${exe}"`), vdfText('StartDir', `"${path.dirname(exe)}/"`)]);
  return Buffer.concat([vdfMap('shortcuts', vdfMap('0', entry)), Buffer.from([0x08])]);
}

// A home with Steam, a shortcut to a Unity GOG game in "Non Steam Games", and the prefixes asked for.
function deck(t) {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'aw-deck-')));
  const names = ['HOME', 'WINEPREFIX', 'XDG_DATA_HOME', 'XDG_CONFIG_HOME', 'APPDATA', 'LOCALAPPDATA', 'PUBLIC', 'Public', 'PROGRAMDATA'];
  const saved = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  for (const name of names) delete process.env[name];
  process.env.HOME = home;
  t.after(() => {
    for (const [name, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    fs.rmSync(home, { recursive: true, force: true });
  });
  const write = (file, content = '') => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
    return file;
  };
  const steam = path.join(home, '.local', 'share', 'Steam');
  write(path.join(steam, 'ubuntu12_32', 'steam'));
  write(path.join(steam, 'steam.sh'));
  write(path.join(steam, 'steamapps', 'libraryfolders.vdf'), '"libraryfolders"\n{\n}\n');
  const gameDir = path.join(home, 'Non Steam Games', 'Coffee Talk Episode 2');
  const exe = write(path.join(gameDir, 'CTHB.exe'), peWithImports(['KERNEL32.dll']));
  // Unity loads both dlls by name; this copy spells the Galaxy one in lower case.
  const dll = write(path.join(gameDir, 'CTHB_Data', 'Plugins', 'x86_64', 'galaxy64.dll'), 'the original dll');
  write(path.join(gameDir, 'CTHB_Data', 'Plugins', 'x86_64', 'steam_api64.dll'), 'emulator');
  write(path.join(gameDir, `goggame-${GOG_ID}.info`), JSON.stringify({ gameId: GOG_ID, rootGameId: GOG_ID, name: 'Coffee Talk Episode 2' }));
  const prefix = (root, user = 'steamuser') => {
    write(path.join(root, 'user.reg'), 'WINE REGISTRY Version 2\n');
    const local = path.join(root, 'drive_c', 'users', user, 'AppData', 'Local');
    fs.mkdirSync(local, { recursive: true });
    return local;
  };
  return {
    home, gameDir, exe, dll, write, prefix,
    shortcut: (id = SHORTCUT_ID, target = exe) => write(path.join(steam, 'userdata', '42', 'config', 'shortcuts.vdf'), shortcutsVdf(id, target)),
    protonPrefix: (id) => prefix(path.join(steam, 'steamapps', 'compatdata', String(id), 'pfx')),
  };
}

const localOf = (gameDir) => winHosts.hostPath(prefixHostFor(gameDir), 'LOCALAPPDATA');

// The window's own functions, with this Linux machine's hosts and a release already downloaded.
function rendererFix(t, home) {
  const panel = fs.readFileSync(path.join(appDir, 'ui', 'gameHealthPanel.js'), 'utf8');
  const take = (name) => panel.match(new RegExp(`^(?:async )?function ${name}\\([\\s\\S]*?^}`, 'm'))[0];
  const userDataPath = path.join(home, 'UserData');
  const buildDir = path.join(home, 'UniverseLAN-1.148.3-Build-813-x64_x86');
  fs.mkdirSync(path.join(buildDir, 'UniverseLANData'), { recursive: true });
  for (const name of ['Galaxy64.dll', 'UniverseLANServer64.exe', 'UniverseLAN.ini']) fs.writeFileSync(path.join(buildDir, name), `universelan ${name}`);
  fs.writeFileSync(path.join(buildDir, 'UniverseLANData', 'Achievements.ini'), '[ExampleAchievement001Name]\nUnlocked = 0\n');
  fs.writeFileSync(path.join(buildDir, 'UniverseLANData', 'Config.ini'), '[Settings]\nEnableConsole = 1\n');
  t.mock.method(installer, 'repair', async (options) =>
    gogUniverseLan.repairInstallation({ ...options, builds: { list: [{ name: path.basename(buildDir), dir: buildDir }], sdkVersionOf: () => '1.148.3' }, compatTable: [] })
  );
  const scope = {
    require, path, fs, appPath: appDir, gogUniverseLan, repairJournal, winHosts,
    debug: { log() {}, error() {} },
    configuredExeOf: () => '',
    isOfficialPlatformSource: require('../../app/util/achievementResetTargets.js').isOfficialPlatformSource,
    sourceIdentity: require('../../app/util/sourceIdentity.js'),
    appToolCaches: { toolCacheDir: () => path.join(home, 'cache') },
    getUserDataPath: () => userDataPath,
    journaledRepair: (appid, label, roots, work) => repairJournal.record({ userDataPath, appid, label, roots }, work),
    remote: { dialog: { showMessageBoxSync() {} }, getCurrentWindow() {} },
    t: (key, english) => english,
  };
  const names = ['ghWritableAppid', 'holdsSave', 'gogCopySignal', 'gogFixTarget', 'applyGogUniverseLanFix'];
  return { userDataPath, ...new Function(...Object.keys(scope), `${names.map(take).join('\n')}\nreturn { gogCopySignal, gogFixTarget, applyGogUniverseLanFix };`)(...Object.values(scope)) };
}

test('a GOG game started from a Steam shortcut gets the fix in the prefix of that shortcut, and undo takes it back', LINUX_ONLY, async (t) => {
  const pc = deck(t);
  pc.shortcut();
  const other = pc.protonPrefix('400');
  const plainWine = pc.prefix(path.join(pc.home, '.wine'), 'deck');
  const local = pc.protonPrefix(SHORTCUT_ID);
  const fix = rendererFix(t, pc.home);
  const game = { name: 'Coffee Talk Episode 2', source: 'Goldberg', appid: STEAM_ID, gameDir: pc.gameDir, exe: pc.exe };

  const gogCopy = fix.gogCopySignal(pc.gameDir, pc.exe, [], STEAM_ID);
  const report = gameHealth.deriveHealth({
    appid: STEAM_ID, steamappid: STEAM_ID, name: game.name, source: 'Goldberg', installed: true, gameDir: pc.gameDir, gameDirExists: true, emulated: true,
    goldberg: { emulator: 'gbe', dllCount: 1, steamSettings: path.join(pc.gameDir, 'steam_settings'), issues: [] },
    achievements: { total: 30, unlocked: 0 }, playtime: { total: 0, lastPlayed: 0 }, saveSources: [], gogCopy,
  });
  assert.equal(report.reason, 'gog-copy-steam-emulator');
  assert.ok(report.actions.includes(gameHealth.ACTION.APPLY_GOG_FIX), 'Game Health has the button');

  const target = fix.gogFixTarget(STEAM_ID, game);
  assert.deepEqual(target, { root: pc.gameDir, gogAppId: GOG_ID }, 'and the right-click menu its entry');
  await fix.applyGogUniverseLanFix(STEAM_ID, target);

  const data = path.join(local, 'UniverseLAN', GOG_ID, 'UniverseLANData');
  assert.equal(fs.readFileSync(pc.dll, 'utf8'), 'universelan Galaxy64.dll', 'the lower-case dll is replaced under its own name');
  assert.match(fs.readFileSync(path.join(data, 'Config.ini'), 'utf8'), /EnableConsole = 0/);
  for (const elsewhere of [other, plainWine]) assert.deepEqual(fs.readdirSync(elsewhere), []);

  fs.appendFileSync(path.join(data, 'Achievements.ini'), '\n[ACH_1]\nUnlocked = true\nUnlockTime = 1798321402\n');
  const [listed] = gogUniverseLan.scan({ userDataPath: fix.userDataPath });
  assert.equal(listed.data.path, data);
  assert.deepEqual(gogUniverseLan.readAchievements(listed.data).ACH_1, { earned: true, earned_time: 1798321402 });
  const folders = await watchdogMonitor.getFolders(path.join(fix.userDataPath, 'cfg', 'userdir.db'));
  assert.ok(folders.some((folder) => folder.dir === path.join(local, 'UniverseLAN')), 'the Watchdog follows that prefix');

  repairJournal.undo({ userDataPath: fix.userDataPath, appid: STEAM_ID });
  assert.equal(fs.readFileSync(pc.dll, 'utf8'), 'the original dll');
  assert.equal(gogUniverseLan.isInPlace(pc.gameDir), false);
  assert.ok(fix.gogFixTarget(STEAM_ID, game), 'offered again');
});

test('a game never started is told so, and no file changes', LINUX_ONLY, async (t) => {
  const pc = deck(t);
  pc.shortcut();
  const other = pc.protonPrefix('400');
  const plainWine = pc.prefix(path.join(pc.home, '.wine'), 'deck');
  const fix = rendererFix(t, pc.home);
  const before = fs.readdirSync(pc.gameDir, { recursive: true }).sort();
  const target = fix.gogFixTarget(STEAM_ID, { gameDir: pc.gameDir, source: 'Goldberg', exe: pc.exe });
  await assert.rejects(fix.applyGogUniverseLanFix(STEAM_ID, target), (err) => /^AW Next cannot find the Wine or Proton prefix.*Start the game once/.test(String(err)));
  assert.deepEqual(fs.readdirSync(pc.gameDir, { recursive: true }).sort(), before);
  for (const elsewhere of [other, plainWine]) assert.deepEqual(fs.readdirSync(elsewhere), []);
  assert.equal(fs.existsSync(fix.userDataPath), false);
});

test('a game inside a prefix belongs to it, whatever the launchers say', LINUX_ONLY, (t) => {
  const pc = deck(t);
  pc.shortcut();
  pc.protonPrefix(SHORTCUT_ID);
  const local = pc.prefix(path.join(pc.home, 'Games', 'talk'), 'deck');
  const inside = path.join(pc.home, 'Games', 'talk', 'drive_c', 'GOG Games', 'Talk');
  fs.mkdirSync(inside, { recursive: true });
  pc.write(path.join(pc.home, '.config', 'lutris', 'games', 'talk.yml'), `game:\n  exe: ${inside}/Talk.exe\n  prefix: ${pc.home}/Games/talk\n`);
  assert.equal(localOf(inside), local);
});

test('Heroic names the prefix of its game, and of one added to it by hand', LINUX_ONLY, (t) => {
  const pc = deck(t);
  pc.prefix(path.join(pc.home, '.wine'), 'deck');
  const local = pc.prefix(path.join(pc.home, 'Games', 'Heroic', 'Prefixes', 'talk'));
  const heroic = path.join(pc.home, '.config', 'heroic');
  pc.write(path.join(heroic, 'GamesConfig', `${GOG_ID}.json`), JSON.stringify({ [GOG_ID]: { winePrefix: path.join(pc.home, 'Games', 'Heroic', 'Prefixes', 'talk') } }));
  const store = pc.write(path.join(heroic, 'gog_store', 'installed.json'), JSON.stringify({ installed: [{ appName: GOG_ID, install_path: pc.gameDir }] }));
  assert.equal(localOf(pc.gameDir), local);
  fs.rmSync(store);
  pc.write(path.join(heroic, 'sideload_apps', 'library.json'), JSON.stringify({ games: [{ app_name: GOG_ID, title: 'Talk', install: { executable: pc.exe } }] }));
  assert.equal(localOf(pc.gameDir), local);
});

test('Bottles names the prefix of its program', LINUX_ONLY, (t) => {
  const pc = deck(t);
  pc.prefix(path.join(pc.home, '.wine'), 'deck');
  const bottle = path.join(pc.home, '.local', 'share', 'bottles', 'bottles', 'Gaming');
  const local = pc.prefix(bottle, 'deck');
  pc.write(path.join(bottle, 'bottle.yml'), `Name: Gaming\nExternal_Programs:\n  one:\n    name: Talk\n    path: ${pc.exe}\n`);
  assert.equal(localOf(pc.gameDir), local);
});

test('with two launchers for one game, the prefix used last is taken', LINUX_ONLY, (t) => {
  const pc = deck(t);
  pc.shortcut();
  const proton = pc.protonPrefix(SHORTCUT_ID);
  const bottle = path.join(pc.home, '.local', 'share', 'bottles', 'bottles', 'Gaming');
  pc.prefix(bottle, 'deck');
  pc.write(path.join(bottle, 'bottle.yml'), `Name: Gaming\nExternal_Programs:\n  one:\n    name: Talk\n    path: ${pc.exe}\n`);
  fs.utimesSync(path.join(bottle, 'user.reg'), 1000, 1000);
  assert.equal(localOf(pc.gameDir), proton);
});

test('a game no launcher names goes to the only plain Wine prefix, and to none of several', LINUX_ONLY, (t) => {
  const pc = deck(t);
  pc.protonPrefix('400');
  assert.equal(prefixHostFor(pc.gameDir), null, "another game's Proton prefix is never used");
  const local = pc.prefix(path.join(pc.home, '.wine'), 'deck');
  assert.equal(localOf(pc.gameDir), local);
  pc.prefix(path.join(pc.home, 'Games', 'Heroic', 'Prefixes', 'other'));
  assert.equal(prefixHostFor(pc.gameDir), null);
});

test("a launcher's prefix for another game is never used, even as the only one", LINUX_ONLY, (t) => {
  const pc = deck(t);
  const other = path.join(pc.home, 'Games', 'other');
  pc.prefix(other);
  pc.write(path.join(pc.home, '.config', 'lutris', 'games', 'other.yml'), `game:\n  exe: ${other}/drive_c/Other/Other.exe\n  prefix: ${other}\n`);
  assert.equal(prefixHostFor(pc.gameDir), null);
});
