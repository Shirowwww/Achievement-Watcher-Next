'use strict';

/*
  A one-game reset or clear touches that game's files and nothing else. A GBE setup whose
  local_save_path named %APPDATA%\GSE Saves itself, before its first save, resolved to that whole
  root: its reset walked it and cleared every game's save, and only its own backup held them.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const appDir = path.join(__dirname, '..', '..', 'app');
const goldberg = require(path.join(appDir, 'parser', 'goldberg.js'));
const achievementReset = require(path.join(appDir, 'parser', 'achievementReset.js'));
const achievementResetMany = require(path.join(appDir, 'parser', 'achievementResetMany.js'));
const achievementRelock = require(path.join(appDir, 'parser', 'achievementRelock.js'));
const manualUnlock = require(path.join(appDir, 'parser', 'manualUnlock.js'));
const forgetGame = require(path.join(appDir, 'util', 'forgetGame.js'));
const targets = require(path.join(appDir, 'util', 'achievementResetTargets.js'));

const ENV_KEYS = ['APPDATA', 'LOCALAPPDATA', 'PUBLIC', 'PROGRAMDATA', 'USERPROFILE'];
const UNLOCKED_JSON = JSON.stringify({ ACH_A: { earned: true, earned_time: 1765000000 } });
const UNLOCKED_INI = '[ACH_A]\nAchieved=1\nUnlockTime=1765000000\n';

function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content, 'utf8');
}

// Every file below `dir`, with its content: what "left untouched" is checked against.
function snapshot(dir, out = {}) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) snapshot(full, out);
    else out[full] = fs.readFileSync(full, 'utf8');
  }
  return out;
}

/*
  Mik's library in miniature: two games per emulator family, each in its own <root>\<appid> folder,
  plus a portable setup that keeps a shared SAVE folder inside one game's steam_settings.
*/
function mikLibrary(t) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-reset-scope-'));
  const saved = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
  Object.assign(process.env, {
    APPDATA: path.join(tmp, 'Roaming'),
    LOCALAPPDATA: path.join(tmp, 'Local'),
    PUBLIC: path.join(tmp, 'Public'),
    PROGRAMDATA: path.join(tmp, 'ProgramData'),
    USERPROFILE: path.join(tmp, 'Profile'),
  });
  t.after(() => {
    for (const key of ENV_KEYS) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
    fs.rmSync(tmp, { recursive: true, force: true });
  });
  const profile = path.join(tmp, 'profile');
  achievementReset.setUserDataPath(profile);
  manualUnlock.setUserDataPath(profile);

  const families = [
    { family: 'GBE Fork', source: 'GBE Fork', root: path.join(tmp, 'Roaming', 'GSE Saves'), file: 'achievements.json', body: UNLOCKED_JSON, ids: ['427520', '1245620'] },
    { family: 'Goldberg', source: 'Goldberg', root: path.join(tmp, 'Roaming', 'Goldberg SteamEmu Saves'), file: 'achievements.json', body: UNLOCKED_JSON, ids: ['892970', '1086940'] },
    { family: 'CODEX', source: 'Codex', root: path.join(tmp, 'Public', 'Documents', 'Steam', 'CODEX'), file: 'achievements.ini', body: UNLOCKED_INI, ids: ['582010', '601150'] },
    { family: 'RUNE', source: 'Rune', root: path.join(tmp, 'Public', 'Documents', 'Steam', 'RUNE'), file: 'achievements.ini', body: UNLOCKED_INI, ids: ['1174180', '1091500'] },
    { family: 'Razor1911', source: 'Razor1911', root: path.join(tmp, 'Roaming', '.1911'), file: 'achievement', body: 'ACH_A=1\n', ids: ['1546990', '1546970'] },
    {
      family: 'portable SAVE folder',
      source: 'GBE Fork',
      root: path.join(tmp, 'games', 'Legion Breaker', 'Legion Breaker_Data', 'Plugins', 'x86_64', 'steam_settings', 'SAVE'),
      file: 'achievements.json',
      body: UNLOCKED_JSON,
      ids: ['4425980', '4286550'],
    },
  ];
  const library = [];
  for (const entry of families) {
    for (const id of entry.ids) {
      const dataPath = path.join(entry.root, id);
      write(path.join(dataPath, entry.file), entry.body);
      library.push({ appid: id, name: `${entry.family} ${id}`, source: entry.source, dataPath, family: entry.family });
    }
  }
  return { tmp, families, library };
}

const ownFile = (game, families) => path.join(game.dataPath, families.find((entry) => entry.family === game.family).file);

// Every file but `changed` is byte for byte what it was.
function assertOnlyChanged(before, after, changed, label) {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  for (const file of keys) {
    if (changed.includes(file) || file.includes(`${path.sep}profile${path.sep}`)) continue;
    assert.equal(after[file], before[file], `${label}: ${file} must be left untouched`);
  }
}

test('the Mik layout: a redirect to the GSE Saves root names the game folder below it, not the root', (t) => {
  const { tmp } = mikLibrary(t);
  const gseSaves = path.join(tmp, 'Roaming', 'GSE Saves');
  const steamSettings = path.join(tmp, 'games', 'Factorio', 'steam_settings');
  write(path.join(steamSettings, 'configs.user.ini'), `[user::saves]\nlocal_save_path=${gseSaves}\n`);
  fs.rmSync(path.join(gseSaves, '427520'), { recursive: true, force: true });

  assert.equal(goldberg.resolveLocalSaveDir({ steamSettings, appid: '427520' }), null, 'no save yet: nothing of this game is on disk');
  assert.equal(goldberg.redirectedSaveDir({ steamSettings, appid: '427520' }), path.join(gseSaves, '427520'));
});

test('a reset pointed at a whole save root is refused for every emulator family, with or without the library', (t) => {
  const { tmp, families, library } = mikLibrary(t);
  for (const entry of families) {
    for (const withLibrary of [true, false]) {
      // The portable SAVE folder is no known root: only the library can say other games read it.
      if (!withLibrary && entry.family === 'portable SAVE folder') continue;
      const victim = { appid: entry.ids[0], name: 'victim', source: entry.source, dataPath: entry.root };
      const before = snapshot(tmp);
      const resetPlan = achievementReset.plan(victim, { library: withLibrary ? library : [] });
      assert.deepEqual(resetPlan.files, [], `${entry.family}: no file of a whole root is a target`);
      assert.ok(
        resetPlan.blocked.some((blocked) => blocked.path === entry.root && ['save-root', 'shared-save'].includes(blocked.reason)),
        `${entry.family}: the root is refused and says why`
      );
      if (resetPlan.supported) achievementReset.run(resetPlan);
      assertOnlyChanged(before, snapshot(tmp), [], `${entry.family} root reset`);
    }
  }
});

test('a folder above the save roots, or a whole drive, is refused too', (t) => {
  const { tmp } = mikLibrary(t);
  for (const dataPath of [path.join(tmp, 'Roaming'), path.join(tmp, 'Public', 'Documents'), path.parse(tmp).root]) {
    const resetPlan = achievementReset.plan({ appid: '427520', name: 'Factorio', source: 'GBE Fork', dataPath });
    assert.deepEqual(resetPlan.files, [], dataPath);
    assert.ok(resetPlan.blocked.length > 0, dataPath);
  }
});

test('a folder another library game reads its unlocks from is never one game reset target', () => {
  const shared = path.join(os.tmpdir(), 'aw-shared-saves');
  const scope = { saveRoots: [], otherPaths: [path.join(shared, '480')] };
  assert.equal(targets.foreignScope(path.join(shared, '480'), scope), 'shared-save', 'the same folder');
  assert.equal(targets.foreignScope(shared, scope), 'shared-save', 'a folder holding it');
  assert.equal(targets.foreignScope(path.join(shared, '4800'), scope), null, 'a sibling whose name only starts the same');
  assert.equal(targets.foreignScope(path.join(shared, '480', 'stats'), scope), null, 'inside is that game reading too broadly, not this one');
});

test('a single reset of each game clears that game and leaves every other game untouched', (t) => {
  const { tmp, families, library } = mikLibrary(t);
  for (const game of library) {
    const before = snapshot(tmp);
    const resetPlan = achievementReset.plan(game, { library });
    assert.deepEqual(resetPlan.blocked, [], `${game.name}: its own folder is not refused`);
    assert.deepEqual(
      resetPlan.files.map((file) => file.path),
      [ownFile(game, families)],
      `${game.name}: its own save is the only target`
    );
    assert.equal(achievementReset.run(resetPlan).ok, true);
    const after = snapshot(tmp);
    assert.notEqual(after[ownFile(game, families)], before[ownFile(game, families)], `${game.name}: its save is reset`);
    assertOnlyChanged(before, after, [ownFile(game, families)], game.name);
  }
});

test('a multi-select reset clears the selected games and no other', (t) => {
  const { tmp, families, library } = mikLibrary(t);
  const selected = families.map((entry) => library.find((game) => game.appid === entry.ids[0]));
  const before = snapshot(tmp);
  const { ready, skipped } = achievementResetMany.planMany(selected, { library });
  assert.equal(ready.length, selected.length);
  assert.deepEqual(skipped, []);
  const { done, failed } = achievementResetMany.runMany(ready);
  assert.equal(done.length, selected.length);
  assert.deepEqual(failed, []);
  assertOnlyChanged(before, snapshot(tmp), selected.map((game) => ownFile(game, families)), 'multi-select');
  for (const game of library.filter((other) => !selected.includes(other))) {
    assert.equal(fs.existsSync(ownFile(game, families)), true, `${game.name} keeps its save`);
  }
});

test('Clear this game data on the mis-resolved Factorio record clears no other game', (t) => {
  const { tmp, library } = mikLibrary(t);
  const factorio = { appid: '427520', name: 'Factorio', source: 'GBE Fork', dataPath: path.join(tmp, 'Roaming', 'GSE Saves') };
  const others = library.filter((game) => game.appid !== '427520');
  const before = snapshot(tmp);
  // forgetGameAction: the reset plan of the game, then its caches.
  const resetPlan = achievementReset.plan(factorio, { library: others });
  assert.deepEqual(resetPlan.files, []);
  if (resetPlan.supported) achievementReset.run(resetPlan);
  forgetGame.run(forgetGame.plan({ userDataPath: path.join(tmp, 'profile'), appids: ['427520'], source: 'GBE Fork' }));
  assertOnlyChanged(before, snapshot(tmp), [], 'clear game data');
});

test('a relock is refused on a folder other games read too', (t) => {
  const { tmp, library } = mikLibrary(t);
  const before = snapshot(tmp);
  const relockPlan = achievementRelock.plan({ appid: '427520', name: 'Factorio', source: 'GBE Fork', dataPath: path.join(tmp, 'Roaming', 'GSE Saves') }, 'ACH_A', { gameRunning: false, library });
  assert.equal(relockPlan.refusal && relockPlan.refusal.reason, 'uncertain');
  assertOnlyChanged(before, snapshot(tmp), [], 'relock');
});

test('a card loaded before its game first saved still finds that save by Steam appid', (t) => {
  const { tmp, library } = mikLibrary(t);
  const save = path.join(tmp, 'Roaming', 'GSE Saves', '1174190', 'achievements.json');
  write(save, UNLOCKED_JSON);
  const card = { appid: 'manual-c19fddba6f07', steamappid: '1174190', name: 'Added by hand', source: 'Manual', achievement: { list: [{ name: 'ACH_A', Achieved: 1 }] } };

  const relockPlan = achievementRelock.plan(card, 'ACH_A', { gameRunning: false, library: [...library, card] });
  assert.equal(relockPlan.refusal, null);
  assert.deepEqual(relockPlan.edits.map((edit) => edit.path), [save]);
  assert.deepEqual(achievementReset.plan(card, { library }).files.map((file) => file.path), [save]);
});

test('a save another card already reads is not taken by a card that knows none', (t) => {
  const { library } = mikLibrary(t);
  const card = { appid: 'manual-1', steamappid: '427520', name: 'Added by hand', source: 'Manual' };
  assert.deepEqual(achievementReset.plan(card, { library }).files, []);
  assert.notEqual(achievementRelock.plan(card, 'ACH_A', { gameRunning: false, library }).refusal, null);
});

test('an official Steam card never takes the emulator save of the same appid', (t) => {
  const { tmp } = mikLibrary(t);
  write(path.join(tmp, 'Roaming', 'GSE Saves', '1174190', 'achievements.json'), UNLOCKED_JSON);
  assert.deepEqual(achievementReset.plan({ appid: '1174190', name: 'Bought', source: 'Steam (Player)' }).files, []);
});
