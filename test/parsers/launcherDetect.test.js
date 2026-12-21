'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { isOfficialLauncherInstall, steamLibraryAppid, runeEpicAppName } = require('../../app/parser/launcherDetect.js');
const goldberg = require('../../app/parser/goldberg.js');
const emulatorFixEligibility = require('../../app/util/emulatorFixEligibility.js');

function makeGame(tmp, name, files = [], dirs = []) {
  const dir = path.join(tmp, name);
  fs.mkdirSync(dir, { recursive: true });
  for (const file of files) fs.writeFileSync(path.join(dir, file), Buffer.alloc(16, 1));
  for (const sub of dirs) fs.mkdirSync(path.join(dir, sub), { recursive: true });
  return dir;
}

// A Steam library: appmanifest_<appid>.acf next to the common/<installdir> folder it describes.
function makeSteamLibrary(tmp, name) {
  const steamapps = path.join(tmp, name, 'steamapps');
  fs.mkdirSync(path.join(steamapps, 'common'), { recursive: true });
  let installs = 0;
  return {
    steamapps,
    install(appid, installdir, { emulated = false, files = ['Game.exe', 'steam_appid.txt'] } = {}) {
      fs.writeFileSync(
        path.join(steamapps, `appmanifest_${appid}.acf`),
        `"AppState"\n{\n\t"appid"\t\t"${appid}"\n\t"installdir"\t\t"${installdir}"\n}\n`
      );
      // The manifest cache is keyed on this folder's mtime, and two installs in the same clock tick
      // (a few ms on Linux) would share one: move it forward like a later real install would.
      const later = new Date(fs.statSync(steamapps).mtimeMs + 1000 * ++installs);
      fs.utimesSync(steamapps, later, later);
      const dir = path.join(steamapps, 'common', installdir);
      fs.mkdirSync(path.join(dir, 'bin'), { recursive: true });
      for (const file of files) fs.writeFileSync(path.join(dir, file), file === 'steam_appid.txt' ? String(appid) : Buffer.alloc(16, 1));
      // Valve's dll and an emulated one are both called steam_api64.dll; only the contents differ.
      fs.writeFileSync(path.join(dir, 'bin', 'steam_api64.dll'), Buffer.from(emulated ? 'MZ...steam_settings/achievements.json...' : 'MZ...SteamAPI_Init...'));
      return dir;
    },
  };
}

test('official launcher installs are recognised by their markers', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-launcher-detect-'));
  try {
    // Ubisoft Connect legit: launcher markers, with or without the official same-named R2 loader.
    assert.equal(isOfficialLauncherInstall(makeGame(tmp, 'Ubi Legit', ['uplay_install.state', 'ACGame.exe'])), true);
    assert.equal(isOfficialLauncherInstall(makeGame(tmp, 'Ubi Manifest', ['uplay_install.manifest', 'Game.exe'])), true);
    assert.equal(isOfficialLauncherInstall(makeGame(tmp, 'Ubi UpcCfg', ['upc.cfg', 'Game.exe'])), true);
    assert.equal(isOfficialLauncherInstall(makeGame(tmp, 'Ubi Official Loader', ['uplay_install.state', 'upc_r2_loader64.dll', 'Game.exe'])), true);

    // Cracked Uplay R2: keeps the markers, but its loader/config contains emulator-only settings.
    const crackedRoot = makeGame(tmp, 'Ubi Crack Root', ['uplay_install.state', 'upc_r2_loader64.dll', 'Game.exe']);
    fs.writeFileSync(path.join(crackedRoot, 'upc_r2_loader64.dll'), Buffer.from('MZ...Achievements...AchSaveType...AchSavePath...'));
    assert.equal(isOfficialLauncherInstall(crackedRoot), false);
    const nestedLoader = makeGame(tmp, 'Ubi Crack Nested', ['uplay_install.state', 'Game.exe'], ['Binaries', 'Binaries/Win64']);
    fs.writeFileSync(path.join(nestedLoader, 'Binaries', 'Win64', 'uplay_r2.ini'), '[Settings]\nAchievements = 1\n');
    fs.writeFileSync(path.join(nestedLoader, 'Binaries', 'Win64', 'uplay_r2_loader64.dll'), Buffer.from('MZ...Achievements...'));
    assert.equal(isOfficialLauncherInstall(nestedLoader), false);

    // GOG Galaxy legit.
    assert.equal(isOfficialLauncherInstall(makeGame(tmp, 'GOG Info', ['goggame-1423049311.info', 'Game.exe'])), true);
    assert.equal(isOfficialLauncherInstall(makeGame(tmp, 'GOG Id', ['goggame-123.id', 'Game.exe'])), true);

    // Epic Games legit (.egstore metadata folder).
    assert.equal(isOfficialLauncherInstall(makeGame(tmp, 'Epic Game', ['Game.exe'], ['.egstore'])), true);

    // RUNE Epic repacks retain .egstore but replace the Epic runtime and keep its backup.
    assert.equal(
      isOfficialLauncherInstall(
        makeGame(
          tmp,
          'RUNE Epic Game',
          ['Game.exe', 'epic_emu.ini', 'EOSSDK-Win64-Shipping.dll', 'EOSSDK-Win64-Shipping.cdx'],
          ['.egstore']
        )
      ),
      false
    );
    const runeEpic = makeGame(tmp, 'RUNE Epic Config', ['epic_emu.ini']);
    fs.writeFileSync(path.join(runeEpic, 'epic_emu.ini'), '[Settings]\nAppName=AlanWake2\n');
    assert.equal(runeEpicAppName(runeEpic), 'AlanWake2');

    // Microsoft Store / MSIX package.
    assert.equal(isOfficialLauncherInstall(makeGame(tmp, 'MS Store', ['AppxManifest.xml', 'Game.exe'])), true);

    // Plain folders stay eligible for the unconfigured scan.
    assert.equal(isOfficialLauncherInstall(makeGame(tmp, 'Bare Crack', ['Game.exe'])), false);
    assert.equal(isOfficialLauncherInstall(makeGame(tmp, 'Empty Folder')), false);
    assert.equal(isOfficialLauncherInstall(path.join(tmp, 'does-not-exist')), false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('a game Steam installed is a launcher install, not a cracked one', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-steam-library-'));
  try {
    const library = makeSteamLibrary(tmp, 'Jeux');
    // Source games ship steam_appid.txt, and every Steam game ships steam_api64.dll - the two
    // markers the emulator scan keys on. Steam's own manifest is what settles it (Garry's Mod).
    const gmod = library.install(4000, 'GarrysMod');
    assert.equal(steamLibraryAppid(gmod), '4000');
    assert.equal(steamLibraryAppid(path.join(gmod, 'bin')), '4000', 'a folder inside the install resolves to the same game');
    assert.equal(isOfficialLauncherInstall(gmod), true);

    // Cracked in place: the manifest is still there, but the dll was replaced.
    const cracked = library.install(500, 'Cracked In Place', { emulated: true });
    assert.equal(steamLibraryAppid(cracked), '500');
    assert.equal(isOfficialLauncherInstall(cracked), false);

    // A folder that merely sits under some other "common" directory is not a Steam install.
    const lookalike = makeGame(tmp, path.join('games', 'common', 'Repack'), ['Game.exe', 'steam_appid.txt']);
    assert.equal(steamLibraryAppid(lookalike), null);
    assert.equal(isOfficialLauncherInstall(lookalike), false);

    // The whole point: the install scan no longer offers a Steam game as an emulator target.
    const skipped = [];
    const found = goldberg.findCompatibleGames([tmp], { onSkip: (dir, appid) => skipped.push(appid) });
    assert.deepEqual(skipped, ['4000']);
    const dirs = new Set(found.map((g) => g.gameDir));
    assert.ok(dirs.has(cracked), 'the cracked install in the same library is still found');
    assert.ok(!dirs.has(gmod), 'the Steam install is not offered as an emulator target');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('an Unreal game Steam installed and set up with GBE deep in the engine folder can be re-applied', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-steam-unreal-'));
  const dir = makeSteamLibrary(tmp, 'Steam').install(397540, 'Borderlands 3');
  const engine = path.join(dir, 'Engine', 'Binaries', 'ThirdParty', 'steamworks', 'steamv154', 'win64');
  const put = (file, content) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  };
  put(path.join(dir, 'OakGame', 'Binaries', 'Win64', 'Borderlands3.exe'), 'MZ');
  put(path.join(engine, 'steam_api64.dll'), 'MZ Valve');
  assert.equal(isOfficialLauncherInstall(dir), true, "Valve's own dll");
  put(path.join(engine, 'steam_api64.dll'), 'MZ GSE Saves');
  put(path.join(engine, 'steam_settings', 'configs.app.ini'), '');
  assert.equal(isOfficialLauncherInstall(dir), false);
  assert.equal(emulatorFixEligibility.inspect({ gameDir: dir, gameName: 'Borderlands 3', source: 'Goldberg' }).reason, 'existing-fix');
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('on Linux, a game Heroic installed from Epic is an official install', { skip: process.platform === 'win32' && 'Linux-only' }, () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-heroic-detect-'));
  const config = path.join(tmp, '.config');
  const official = makeGame(tmp, 'Fortnite', ['FortniteLauncher.exe']);
  const repack = makeGame(tmp, 'Repack', ['Game.exe']);
  const legendary = path.join(config, 'heroic', 'legendaryConfig', 'legendary');
  fs.mkdirSync(legendary, { recursive: true });
  fs.writeFileSync(path.join(legendary, 'installed.json'), JSON.stringify({ Fortnite: { app_name: 'Fortnite', install_path: official } }));

  const saved = process.env.XDG_CONFIG_HOME;
  process.env.XDG_CONFIG_HOME = config;
  try {
    assert.equal(isOfficialLauncherInstall(official), true);
    assert.equal(isOfficialLauncherInstall(repack), false);
  } finally {
    if (saved === undefined) delete process.env.XDG_CONFIG_HOME;
    else process.env.XDG_CONFIG_HOME = saved;
  }
});
