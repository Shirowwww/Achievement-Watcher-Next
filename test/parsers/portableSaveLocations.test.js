'use strict';

/*
  Two ways a game's unlock state lands outside %APPDATA%/%PUBLIC% and used to read as a permanent 0%:
  a GBE/Goldberg setup whose configs.user.ini redirects local_save_path into the game folder (how a
  repack makes itself portable), and a CODEX/RUNE portable release that keeps its Steam\<SOURCE>\<appid>
  tree inside the game folder instead of under %PUBLIC%\Documents.
*/

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const goldberg = require('../../app/parser/goldberg.js');
const userDir = require('../../app/parser/userDir.js');
const { describeFolderDiagnosis } = require('../../app/util/folderDiagnosis.js');

function tempGame(name) {
  return fs.mkdtempSync(path.join(os.tmpdir(), `aw-${name}-`));
}

function writeUserIni(steamSettings, savePath) {
  fs.mkdirSync(steamSettings, { recursive: true });
  fs.writeFileSync(
    path.join(steamSettings, 'configs.user.ini'),
    `[user::general]\naccount_name=Player\nlanguage=english\n\n[user::saves]\nlocal_save_path=${savePath}\n`
  );
}

test('a relative local_save_path resolves against the dll folder, with or without the appid level', () => {
  const gameDir = tempGame('localsave');
  try {
    const steamSettings = path.join(gameDir, 'steam_settings');
    writeUserIni(steamSettings, '.\\saves');

    // Nothing written yet: the folder does not exist, so there is nothing to point at.
    assert.equal(goldberg.resolveLocalSaveDir({ steamSettings, appid: '480' }), null);

    // Goldberg's own shape: <save root>/<appid>/achievements.json.
    const withAppid = path.join(gameDir, 'saves', '480');
    fs.mkdirSync(withAppid, { recursive: true });
    fs.writeFileSync(path.join(withAppid, 'achievements.json'), JSON.stringify({ A: { earned: true, earned_time: 1 } }));
    assert.equal(goldberg.resolveLocalSaveDir({ steamSettings, appid: '480' }), withAppid);

    const state = goldberg.inspectSaveState('480', [], withAppid);
    assert.equal(state.exists, true);
    assert.equal(state.type, 'local');
    assert.equal(state.earned, 1);
  } finally {
    fs.rmSync(gameDir, { recursive: true, force: true });
  }
});

// The Watchdog has to arm the folder before the game's first unlock creates it.
test('the configured save root is known before the game has written it', () => {
  const gameDir = tempGame('localsave-root');
  try {
    const steamSettings = path.join(gameDir, 'steam_settings');
    writeUserIni(steamSettings, '.\\saves');
    assert.equal(goldberg.configuredSaveRoot(steamSettings), path.join(gameDir, 'saves'));
    writeUserIni(steamSettings, 'path/relative/to/dll');
    assert.equal(goldberg.configuredSaveRoot(steamSettings), '');
  } finally {
    fs.rmSync(gameDir, { recursive: true, force: true });
  }
});

test('a build that writes straight into the configured folder is found too', () => {
  const gameDir = tempGame('localsave-flat');
  try {
    const steamSettings = path.join(gameDir, 'steam_settings');
    writeUserIni(steamSettings, 'GameSaves');
    const flat = path.join(gameDir, 'GameSaves');
    fs.mkdirSync(flat, { recursive: true });
    fs.writeFileSync(path.join(flat, 'achievements.json'), JSON.stringify({ A: { earned: false } }));
    assert.equal(goldberg.resolveLocalSaveDir({ steamSettings, appid: '480' }), flat);
  } finally {
    fs.rmSync(gameDir, { recursive: true, force: true });
  }
});

test('the GBE template placeholder is not a folder and is never followed', () => {
  const gameDir = tempGame('localsave-placeholder');
  try {
    const steamSettings = path.join(gameDir, 'steam_settings');
    writeUserIni(steamSettings, 'path/relative/to/dll');
    assert.equal(goldberg.readConfiguredSavePath(steamSettings), '');
    assert.equal(goldberg.resolveLocalSaveDir({ steamSettings, appid: '480' }), null);
  } finally {
    fs.rmSync(gameDir, { recursive: true, force: true });
  }
});

test('classic Goldberg local_save.txt beside the dll is honoured as well', () => {
  const gameDir = tempGame('localsave-txt');
  try {
    const steamSettings = path.join(gameDir, 'steam_settings');
    fs.mkdirSync(steamSettings, { recursive: true });
    fs.writeFileSync(path.join(gameDir, 'local_save.txt'), 'mysaves\r\n');
    assert.equal(goldberg.readConfiguredSavePath(steamSettings), 'mysaves');
  } finally {
    fs.rmSync(gameDir, { recursive: true, force: true });
  }
});

/*
  A redirected save folder is only a problem when AW cannot find it. It used to be reported as a
  warning unconditionally, which is a yellow row on a perfectly working portable repack that no
  repair could ever clear.
*/
test('diagnose reads the redirected folder and stops calling a working setup broken', () => {
  const gameDir = tempGame('diagnose-localsave');
  try {
    const steamSettings = path.join(gameDir, 'steam_settings');
    writeUserIni(steamSettings, '.\\saves');
    fs.writeFileSync(path.join(gameDir, 'steam_api64.dll'), 'emu');
    fs.writeFileSync(path.join(steamSettings, 'steam_appid.txt'), '480');
    fs.writeFileSync(
      path.join(steamSettings, 'achievements.json'),
      JSON.stringify([{ name: 'A', displayName: 'A', description: 'first', hidden: '0' }])
    );
    const saveDir = path.join(gameDir, 'saves', '480');
    fs.mkdirSync(saveDir, { recursive: true });
    fs.writeFileSync(path.join(saveDir, 'achievements.json'), JSON.stringify({ A: { earned: true, earned_time: 5 } }));

    const report = goldberg.diagnose({
      gameDir,
      appid: '480',
      schema: { achievement: { list: [{ name: 'A' }] } },
      savesRoots: [],
    });

    assert.equal(report.localSaveDir, saveDir);
    assert.equal(report.save.exists, true);
    assert.equal(report.save.earned, 1);
    const savePathIssue = report.issues.find((i) => i.code === 'CUSTOM_SAVE_PATH');
    assert.ok(savePathIssue, 'the redirect is still reported');
    assert.equal(savePathIssue.level, 'info', 'but not as a fault AW cannot fix');
  } finally {
    fs.rmSync(gameDir, { recursive: true, force: true });
  }
});

test('a redirect AW cannot resolve stays a warning', () => {
  const gameDir = tempGame('diagnose-localsave-missing');
  try {
    const steamSettings = path.join(gameDir, 'steam_settings');
    writeUserIni(steamSettings, 'D:\\nowhere\\at\\all');
    fs.writeFileSync(path.join(gameDir, 'steam_api64.dll'), 'emu');
    fs.writeFileSync(path.join(steamSettings, 'steam_appid.txt'), '480');
    fs.writeFileSync(path.join(steamSettings, 'achievements.json'), JSON.stringify([{ name: 'A', description: 'first' }]));

    const report = goldberg.diagnose({ gameDir, appid: '480', schema: { achievement: { list: [{ name: 'A' }] } }, savesRoots: [] });
    assert.equal(report.localSaveDir, null);
    assert.equal(report.issues.find((i) => i.code === 'CUSTOM_SAVE_PATH').level, 'warning');
  } finally {
    fs.rmSync(gameDir, { recursive: true, force: true });
  }
});

// Modern Warfare 4's setup redirects to steam_settings\local_saves, which the game only creates on
// its first save: until then the folder is missing but the scan already watches it.
test('a redirect into an existing folder, not created yet, is info', () => {
  const gameDir = tempGame('diagnose-localsave-pending');
  try {
    const steamSettings = path.join(gameDir, 'steam_settings');
    writeUserIni(steamSettings, '.\\steam_settings\\local_saves');
    fs.writeFileSync(path.join(gameDir, 'steam_api64.dll'), 'emu');
    fs.writeFileSync(path.join(steamSettings, 'steam_appid.txt'), '480');
    fs.writeFileSync(path.join(steamSettings, 'achievements.json'), JSON.stringify([{ name: 'A', description: 'first' }]));

    const report = goldberg.diagnose({ gameDir, appid: '480', schema: { achievement: { list: [{ name: 'A' }] } }, savesRoots: [] });
    assert.equal(report.localSaveDir, null);
    const issue = report.issues.find((i) => i.code === 'CUSTOM_SAVE_PATH');
    assert.equal(issue.level, 'info');
    assert.equal(issue.data.path, path.join(steamSettings, 'local_saves'));
  } finally {
    fs.rmSync(gameDir, { recursive: true, force: true });
  }
});

// GBE can rename its %APPDATA% save root outright ([user::saves] saves_folder_name=...) instead of
// redirecting it: the folder replaces "GSE Saves" while the <appid>/achievements.json shape stays.
test('a renamed GBE save root (saves_folder_name) is resolved under %APPDATA%', () => {
  const gameDir = tempGame('saves-folder-name');
  const fakeAppData = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-appdata-'));
  const previousAppData = process.env['APPDATA'];
  try {
    process.env['APPDATA'] = fakeAppData;
    const steamSettings = path.join(gameDir, 'steam_settings');
    fs.mkdirSync(steamSettings, { recursive: true });
    fs.writeFileSync(
      path.join(steamSettings, 'configs.user.ini'),
      '[user::general]\naccount_name=Player\n\n[user::saves]\nsaves_folder_name=My Custom Saves\n'
    );
    const saveDir = path.join(fakeAppData, 'My Custom Saves', '480');
    fs.mkdirSync(saveDir, { recursive: true });
    fs.writeFileSync(path.join(saveDir, 'achievements.json'), JSON.stringify({ A: { earned: true, earned_time: 5 } }));

    assert.equal(goldberg.resolveLocalSaveDir({ steamSettings, appid: '480' }), saveDir);
  } finally {
    process.env['APPDATA'] = previousAppData;
    fs.rmSync(gameDir, { recursive: true, force: true });
    fs.rmSync(fakeAppData, { recursive: true, force: true });
  }
});

test('GBE GseSavePath set for the session wins over the setup files', () => {
  const gameDir = tempGame('gsesavepath');
  try {
    const steamSettings = path.join(gameDir, 'steam_settings');
    writeUserIni(steamSettings, 'mysaves');
    const saves = path.join(gameDir, 'session-saves');
    assert.equal(goldberg.readConfiguredSavePath(steamSettings, { GseSavePath: ` ${saves} ` }), saves);
    assert.equal(goldberg.readConfiguredSavePath(steamSettings, {}), 'mysaves');
  } finally {
    fs.rmSync(gameDir, { recursive: true, force: true });
  }
});

// Portable CODEX/RUNE.

test('a portable RUNE release is accepted as an achievement folder and read from its own tree', async () => {
  const gameDir = tempGame('rune-portable');
  try {
    fs.writeFileSync(path.join(gameDir, 'steam_emu.ini'), '[Settings]\r\nAppId=1774580\r\nLanguage=english\r\n');
    const saveDir = path.join(gameDir, 'Steam', 'RUNE', '1774580');
    fs.mkdirSync(saveDir, { recursive: true });
    fs.writeFileSync(path.join(saveDir, 'achievements.ini'), '[SteamAchievements]\r\nACH_ONE=1\r\n');

    assert.equal(await userDir.check(gameDir), true, 'the game folder must not be rejected');

    const found = await userDir.scan(gameDir);
    assert.equal(found.length, 1);
    assert.equal(found[0].appid, '1774580');
    assert.equal(found[0].source, 'Rune');
    assert.equal(found[0].data.type, 'file');
    assert.equal(found[0].data.path, saveDir);
    assert.equal(found[0].data.gameDir, gameDir);
  } finally {
    fs.rmSync(gameDir, { recursive: true, force: true });
  }
});

/*
  The expected behaviour the report asks for: with achievement data present but nowhere AW can read
  it, the game still gets a library entry. A missing card is indistinguishable from a game that was
  never installed; a 0% card says "found, nothing read yet" - and steam.getAchievementsFromFile()
  already treats a missing file as exactly that.
*/
// Points %PUBLIC% at an empty temp folder, so a real save on the machine running the test never
// stands in for the fallback being measured.
function withFakePublic(fn) {
  const fakePublic = tempGame('public');
  const saved = process.env.PUBLIC;
  process.env.PUBLIC = fakePublic;
  return Promise.resolve()
    .then(() => fn(fakePublic))
    .finally(() => {
      if (saved === undefined) delete process.env.PUBLIC;
      else process.env.PUBLIC = saved;
      fs.rmSync(fakePublic, { recursive: true, force: true });
    });
}

/*
  Issue #123: an installed RUNE release (Dragon's Dogma 2) writes to %PUBLIC%\Documents\Steam\RUNE
  <appid>. Before its first save AW pointed the card at a portable tree inside the game folder that
  this release never creates, so the first unlocks did not reach the library.
*/
test('a scene release with no save written yet points at the Public Documents folder it will write to', async () => {
  const gameDir = tempGame('rune-nosave');
  try {
    await withFakePublic(async (fakePublic) => {
      fs.writeFileSync(path.join(gameDir, 'steam_emu.ini'), '[SETTINGS]\r\nappid = 999999901\r\n');
      const found = await userDir.scan(gameDir);
      assert.equal(found.length, 1);
      assert.equal(found[0].appid, '999999901');
      assert.equal(found[0].source, 'Rune');
      assert.equal(found[0].data.type, 'file');
      assert.equal(found[0].data.path, path.join(fakePublic, 'Documents', 'Steam', 'RUNE', '999999901'));
    });
  } finally {
    fs.rmSync(gameDir, { recursive: true, force: true });
  }
});

test('a folder is prepared only for a release carrying a mark of RUNE', async () => {
  const gameDir = tempGame('rune-mark');
  try {
    await withFakePublic(async (fakePublic) => {
      fs.writeFileSync(path.join(gameDir, 'steam_emu.ini'), '[SETTINGS]\r\nappid = 999999901\r\n');
      assert.equal(userDir.runeSaveFolder(gameDir, '999999901'), null, 'the default root alone is a guess');
      fs.writeFileSync(path.join(gameDir, 'steam_api64.rne'), 'valve original');
      assert.equal(userDir.runeSaveFolder(gameDir, '999999901'), path.join(fakePublic, 'Documents', 'Steam', 'RUNE', '999999901'));
      assert.equal(userDir.runeSaveFolder(gameDir, '999999902'), null, 'the crack runs the game under another appid');
    });
  } finally {
    fs.rmSync(gameDir, { recursive: true, force: true });
  }
});

test('the save folder named in the steam_emu.ini header is used before the first save', async () => {
  const gameDir = tempGame('rune-header');
  try {
    await withFakePublic(async () => {
      process.env.AW_TEST_SCENE_DRIVE = path.join(gameDir, 'drive');
      fs.writeFileSync(
        path.join(gameDir, 'steam_emu.ini'),
        '###\r\n### Game data is stored at %AW_TEST_SCENE_DRIVE%\\Users\\Public\\Documents\\Steam\\CODEX\\999999902\r\n###\r\n[Settings]\r\nAppId=999999902\r\n'
      );
      const found = await userDir.scan(gameDir);
      assert.equal(found[0].source, 'Codex');
      assert.equal(found[0].data.path, path.join(gameDir, 'drive', 'Users', 'Public', 'Documents', 'Steam', 'CODEX', '999999902'));
    });
  } finally {
    delete process.env.AW_TEST_SCENE_DRIVE;
    fs.rmSync(gameDir, { recursive: true, force: true });
  }
});

test('a header naming an unknown variable or a placeholder appid is handled without guessing', async () => {
  const gameDir = tempGame('rune-header-odd');
  try {
    await withFakePublic(async (fakePublic) => {
      const ini = path.join(gameDir, 'steam_emu.ini');
      fs.writeFileSync(ini, '### Game data is stored at %AW_NO_SUCH_VARIABLE%\\Steam\\RUNE\\999999903\r\n[Settings]\r\nAppId=999999903\r\n');
      assert.equal(userDir.sceneSaveFallback(gameDir, '999999903').path, path.join(fakePublic, 'Documents', 'Steam', 'RUNE', '999999903'));

      const root = path.join(gameDir, 'saves', 'Steam', 'RUNE');
      fs.writeFileSync(ini, `### Game data is stored at ${root}\\<appid>\r\n[Settings]\r\nAppId=999999903\r\n`);
      assert.equal(userDir.sceneSaveFallback(gameDir, '999999903').path, path.join(root, '999999903'));
    });
  } finally {
    fs.rmSync(gameDir, { recursive: true, force: true });
  }
});

test('a portable tree already beside the config still wins over the Public Documents folder', async () => {
  const gameDir = tempGame('rune-portable-empty');
  try {
    await withFakePublic(async () => {
      fs.writeFileSync(path.join(gameDir, 'steam_emu.ini'), '### Game data is stored at C:\\Users\\Public\\Documents\\Steam\\RUNE\\999999904\r\n[Settings]\r\nAppId=999999904\r\n');
      fs.mkdirSync(path.join(gameDir, 'Steam', 'RUNE'), { recursive: true });
      const found = await userDir.scan(gameDir);
      assert.equal(found[0].data.path, path.join(gameDir, 'Steam', 'RUNE', '999999904'));
    });
  } finally {
    fs.rmSync(gameDir, { recursive: true, force: true });
  }
});

test('a folder with no scene config gets no scene fallback', () => {
  const gameDir = tempGame('no-scene');
  try {
    assert.equal(userDir.sceneSaveFallback(gameDir, '480'), null);
  } finally {
    fs.rmSync(gameDir, { recursive: true, force: true });
  }
});

test('a folder named like a save folder but holding nothing readable is not chosen', () => {
  const gameDir = tempGame('rune-decoy');
  try {
    fs.mkdirSync(path.join(gameDir, 'Steam', 'RUNE', '480'), { recursive: true });
    fs.writeFileSync(path.join(gameDir, 'Steam', 'RUNE', '480', 'readme.txt'), 'not a save');
    assert.equal(userDir.findSceneSaveDir(gameDir, '480'), null);
  } finally {
    fs.rmSync(gameDir, { recursive: true, force: true });
  }
});

test('a cpy.ini release resolves the same way', async () => {
  const gameDir = tempGame('cpy-portable');
  try {
    fs.writeFileSync(path.join(gameDir, 'cpy.ini'), '[Settings]\r\nAppID=292030\r\n');
    const saveDir = path.join(gameDir, 'Steam', 'CODEX', '292030');
    fs.mkdirSync(saveDir, { recursive: true });
    fs.writeFileSync(path.join(saveDir, 'achievements.ini'), '[Steam]\r\nACH=1\r\n');
    const found = await userDir.scan(gameDir);
    assert.equal(found.length, 1);
    assert.equal(found[0].appid, '292030');
    assert.equal(found[0].source, 'Codex');
    assert.equal(found[0].data.path, saveDir);
  } finally {
    fs.rmSync(gameDir, { recursive: true, force: true });
  }
});

/*
  The reported workflow, and the half of issue #32 the folder-level fix alone did not cover: the
  user adds their games LIBRARY, not one game folder. check() accepted such a root on the strength
  of the emulator configs below it, while scan() returned on the spot because the root itself had
  none - so the folder was listed in Settings and still produced no card at all.
*/
test('adding the library folder finds the portable releases inside it', async () => {
  const lib = tempGame('rune-library');
  try {
    const game = path.join(lib, 'STAR WARS Jedi Survivor');
    fs.mkdirSync(game, { recursive: true });
    fs.writeFileSync(path.join(game, 'steam_emu.ini'), '[Settings]\r\nAppId=1774580\r\n');
    const saveDir = path.join(game, 'Steam', 'RUNE', '1774580');
    fs.mkdirSync(saveDir, { recursive: true });
    fs.writeFileSync(path.join(saveDir, 'achievements.ini'), '[SteamAchievements]\r\nACH_ONE=1\r\n');

    const other = path.join(lib, 'Another Game');
    fs.mkdirSync(other, { recursive: true });
    fs.writeFileSync(path.join(other, 'cpy.ini'), '[Settings]\r\nAppID=292030\r\n');

    assert.equal(await userDir.check(lib), true);

    const found = await userDir.scan(lib);
    assert.deepEqual(found.map((f) => f.appid).sort(), ['1774580', '292030']);

    const jedi = found.find((f) => f.appid === '1774580');
    assert.equal(jedi.source, 'Rune');
    assert.equal(jedi.data.path, saveDir);
    // The record is handed on as a game folder, so it must be a native path, not a glob result.
    assert.equal(jedi.data.gameDir, game);
  } finally {
    fs.rmSync(lib, { recursive: true, force: true });
  }
});

/*
  issue #32, second report: the portable probing added in 3.9.1 was anchored on the emulator config,
  so a release that ships none (or whose ini the user deleted) fell outside it however many layouts
  were covered. The save tree carries the appid in its own folder name, so it can be read directly.
*/
test('a portable save tree with no emulator config at all is still discovered', async () => {
  const gameDir = tempGame('rune-noini');
  try {
    fs.writeFileSync(path.join(gameDir, 'Game.exe'), 'x');
    const saveDir = path.join(gameDir, 'Steam', 'RUNE', '1774580');
    fs.mkdirSync(saveDir, { recursive: true });
    fs.writeFileSync(path.join(saveDir, 'achievements.ini'), '[SteamAchievements]\r\nACH_ONE=1\r\n');

    const diagnosis = await userDir.diagnose(gameDir);
    assert.equal(diagnosis.accepted, true);
    assert.equal(diagnosis.code, 'portable-save-tree');

    const found = await userDir.scan(gameDir);
    assert.equal(found.length, 1);
    assert.equal(found[0].appid, '1774580');
    assert.equal(found[0].source, 'Rune');
    assert.equal(found[0].data.path, saveDir);
    assert.equal(found[0].data.gameDir, gameDir);
  } finally {
    fs.rmSync(gameDir, { recursive: true, force: true });
  }
});

test('the config-less probe works one level down, so adding the library folder finds it too', async () => {
  const lib = tempGame('rune-noini-library');
  try {
    const game = path.join(lib, 'Some Portable Game');
    const saveDir = path.join(game, 'Documents', 'Steam', 'CODEX', '292030');
    fs.mkdirSync(saveDir, { recursive: true });
    fs.writeFileSync(path.join(saveDir, 'achievements.ini'), '[Steam]\r\nACH=1\r\n');

    assert.equal(await userDir.check(lib), true);
    const found = await userDir.scan(lib);
    assert.equal(found.length, 1);
    assert.equal(found[0].appid, '292030');
    assert.equal(found[0].data.path, saveDir);
    assert.equal(found[0].data.gameDir, game);
  } finally {
    fs.rmSync(lib, { recursive: true, force: true });
  }
});

test('a save-shaped folder holding nothing readable is not turned into a game', async () => {
  const gameDir = tempGame('rune-noini-decoy');
  try {
    fs.mkdirSync(path.join(gameDir, 'Steam', 'RUNE', '1774580'), { recursive: true });
    fs.writeFileSync(path.join(gameDir, 'Steam', 'RUNE', '1774580', 'readme.txt'), 'not a save');
    assert.deepEqual(userDir.collectPortableSceneSaves(gameDir), []);
    assert.deepEqual(await userDir.scan(gameDir), []);
  } finally {
    fs.rmSync(gameDir, { recursive: true, force: true });
  }
});

// Why a folder was refused.

test('an EA app release is named as such instead of being refused as an empty folder', async () => {
  const gameDir = tempGame('ea-app');
  try {
    fs.mkdirSync(path.join(gameDir, '__Installer'), { recursive: true });
    fs.writeFileSync(path.join(gameDir, '__Installer', 'installerdata.xml'), '<DiPManifest/>');
    const assets = path.join(gameDir, 'Engine', 'Binaries', 'Win64', 'assets');
    fs.mkdirSync(assets, { recursive: true });
    fs.writeFileSync(path.join(assets, 'eadpsdk.json'), '{}');
    fs.mkdirSync(path.join(gameDir, 'SwGame', 'Binaries', 'Win64', 'Core'), { recursive: true });
    fs.writeFileSync(path.join(gameDir, 'SwGame', 'Binaries', 'Win64', 'Core', 'Activation64.dll'), 'x');
    fs.writeFileSync(path.join(gameDir, 'JediSurvivor.exe'), 'x');

    const diagnosis = await userDir.diagnose(gameDir);
    assert.equal(diagnosis.accepted, false);
    assert.equal(diagnosis.code, 'ea-app-release');
    assert.ok(diagnosis.evidence.markers.length > 0, 'the markers behind the verdict are reported');

    const message = describeFolderDiagnosis(diagnosis, (key, english) => english);
    assert.match(message, /EA app/);
    assert.match(message, /nothing was skipped/, 'the user is told the folder WAS examined');
  } finally {
    fs.rmSync(gameDir, { recursive: true, force: true });
  }
});

test('a plain game folder and an empty folder are refused for different, stated reasons', async () => {
  const gameDir = tempGame('plain-game');
  const empty = tempGame('empty');
  try {
    fs.writeFileSync(path.join(gameDir, 'Game.exe'), 'x');

    const game = await userDir.diagnose(gameDir);
    assert.equal(game.accepted, false);
    assert.equal(game.code, 'game-folder-no-data');
    assert.equal(game.evidence.executable, 'Game.exe');

    const nothing = await userDir.diagnose(empty);
    assert.equal(nothing.accepted, false);
    assert.equal(nothing.code, 'no-marker');

    const gameMessage = describeFolderDiagnosis(game, (key, english) => english);
    const emptyMessage = describeFolderDiagnosis(nothing, (key, english) => english);
    assert.notEqual(gameMessage, emptyMessage, '"no data here" must not read like "nothing looked at"');
    assert.match(gameMessage, /Found instead: Game\.exe/);
    // Every rejection ends on the number of layouts probed, which is what makes it checkable.
    for (const message of [gameMessage, emptyMessage]) assert.match(message, /portable save layouts/);
  } finally {
    fs.rmSync(gameDir, { recursive: true, force: true });
    fs.rmSync(empty, { recursive: true, force: true });
  }
});

test('an accepted folder still reports which rule accepted it', async () => {
  const gameDir = tempGame('accepted-code');
  try {
    fs.writeFileSync(path.join(gameDir, 'steam_emu.ini'), '[Settings]\r\nAppId=1774580\r\n');
    const diagnosis = await userDir.diagnose(gameDir);
    assert.equal(diagnosis.accepted, true);
    assert.equal(diagnosis.code, 'emulator-config');
    assert.equal(diagnosis.evidence.config, 'steam_emu.ini');
  } finally {
    fs.rmSync(gameDir, { recursive: true, force: true });
  }
});

// AW's own repair blanks GBE's example value to "local_save_path=". Read with \s, the empty key
// took the comment on the next line as its path, and the repaired game was flagged forever.
test('an emptied local_save_path does not read the next line as its value', () => {
  const gameDir = tempGame('diagnose-localsave-blank');
  try {
    const steamSettings = path.join(gameDir, 'steam_settings');
    fs.mkdirSync(steamSettings, { recursive: true });
    fs.writeFileSync(
      path.join(steamSettings, 'configs.user.ini'),
      '[user::general]\naccount_name=\n# a comment\nlanguage=english\n\n[user::saves]\nlocal_save_path=\n# name of the base folder used to store save data\nsaves_folder_name=GSE Saves\n'
    );
    fs.writeFileSync(path.join(gameDir, 'steam_api64.dll'), 'emu');
    fs.writeFileSync(path.join(steamSettings, 'steam_appid.txt'), '480');
    fs.writeFileSync(path.join(steamSettings, 'achievements.json'), JSON.stringify([{ name: 'A', description: 'first' }]));

    const report = goldberg.diagnose({ gameDir, appid: '480', schema: { achievement: { list: [{ name: 'A' }] } }, savesRoots: [] });
    const codes = report.issues.map((i) => i.code);
    assert.ok(!codes.includes('CUSTOM_SAVE_PATH'), 'an empty key is no redirect');
    assert.ok(!codes.includes('PLACEHOLDER_SAVE_PATH'));
    assert.ok(codes.includes('BAD_USER_CONFIG'), 'an empty account_name is still missing');
  } finally {
    fs.rmSync(gameDir, { recursive: true, force: true });
  }
});

test("GBE's example local_save_path is reported as a repairable placeholder", () => {
  const gameDir = tempGame('diagnose-localsave-placeholder');
  try {
    const steamSettings = path.join(gameDir, 'steam_settings');
    writeUserIni(steamSettings, './path/relative/to/dll');
    fs.writeFileSync(path.join(gameDir, 'steam_api64.dll'), 'emu');
    fs.writeFileSync(path.join(steamSettings, 'steam_appid.txt'), '480');
    fs.writeFileSync(path.join(steamSettings, 'achievements.json'), JSON.stringify([{ name: 'A', description: 'first' }]));

    const report = goldberg.diagnose({ gameDir, appid: '480', schema: { achievement: { list: [{ name: 'A' }] } }, savesRoots: [] });
    const issue = report.issues.find((i) => i.code === 'PLACEHOLDER_SAVE_PATH');
    assert.ok(issue);
    assert.equal(issue.level, 'warning');
    assert.ok(!report.issues.some((i) => i.code === 'CUSTOM_SAVE_PATH'));
    assert.ok(require('../../app/util/gameHealth.js').REPAIRABLE_GOLDBERG_CODES.has('PLACEHOLDER_SAVE_PATH'));

    goldberg.writeUserConfig({ steamSettings, fillDefaults: true });
    const after = goldberg.diagnose({ gameDir, appid: '480', schema: { achievement: { list: [{ name: 'A' }] } }, savesRoots: [] });
    assert.ok(!after.issues.some((i) => i.code.endsWith('SAVE_PATH')), 'the repair clears it');
  } finally {
    fs.rmSync(gameDir, { recursive: true, force: true });
  }
});
