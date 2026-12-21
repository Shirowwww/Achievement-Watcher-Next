'use strict';

// The library must be a function of what's on disk, not of how the network behaved during the scan.
// Per-game metadata resolution is allowed to fail, but both failure paths were wrong: a timed-out
// lookup dropped the game entirely (a different handful of games every scan), while a nameless
// lookup survived showing its numeric appid as a title - self-inflicted by an awaited SteamDB scrape.

const assert = require('node:assert/strict');
const Module = require('node:module');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');

const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron') {
    return { ipcRenderer: { sendSync: () => false, invoke: async () => null } };
  }
  if (request === '@electron/remote' || request.startsWith('@electron/remote/')) return {};
  return originalLoad.call(this, request, parent, isMain);
};

const achievements = require('../../app/parser/achievements.js');
const { buildProvisionalGame, remapBareObjectiveKeys, resolveLocalGameName } = achievements._internal;

const source = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'parser', 'achievements.js'), 'utf8');

function tempDir(label) {
  return makeTempDir(`aw-${label}-`);
}

// issue #33 - a failed lookup must not delete the game
test('a game whose metadata lookup fails still gets a library entry', () => {
  const saveDir = tempDir('rune-save');
  fs.writeFileSync(path.join(saveDir, 'achievements.ini'), '[SOME_ACH]\nAchieved=1\n');

  const entry = buildProvisionalGame({
    appid: '1544020',
    source: 'Rune',
    data: { type: 'file', path: saveDir },
  });

  assert.ok(entry, 'the entry must exist: the achievement data on disk is what proves the game does');
  assert.equal(entry.appid, '1544020');
  assert.equal(entry.provisional, true, 'it must be marked provisional so a later scan replaces it');
  assert.equal(entry.source, 'Rune', 'the source that found it is known locally and must be kept');
  assert.deepEqual(entry.achievement, { total: 0, unlocked: 0, list: [] });
});

// #157: a reused library loads such a game again on its own, from this record, not by a full scan.
test('the entry carries a copy of the discovery record it can be loaded again from', () => {
  const saveDir = tempDir('retry-save');
  fs.writeFileSync(path.join(saveDir, '4D5307D5.toml'), '');
  const record = { appid: 'x360-4D5307D5', source: 'Xbox 360 Recomp', data: { type: 'x360recomp', format: 'toml', titleId: '4D5307D5', file: path.join(saveDir, '4D5307D5.toml'), gameDir: saveDir } };

  const entry = buildProvisionalGame(record);

  assert.deepEqual(entry.retry, record);
  assert.notEqual(entry.retry.data, record.data, 'a copy: the next load writes into the record it is given');
  assert.deepEqual(JSON.parse(JSON.stringify(entry.retry)), record, 'it survives the library snapshot');
});

test('the entry carries the artwork the appid alone can resolve', () => {
  // This is why a card could show the right cover under a numeric title (#34): Steam's CDN paths are
  // built from the appid, so artwork never depended on the lookup that failed.
  const saveDir = tempDir('art');
  fs.writeFileSync(path.join(saveDir, 'achievements.ini'), '');

  const entry = buildProvisionalGame({ appid: '2012840', source: 'Goldberg', data: { path: saveDir } });
  assert.match(entry.img.header, /\/2012840\/header\.jpg$/);
  assert.match(entry.img.portrait, /\/2012840\/library_600x900\.jpg$/);

  // A non-numeric (emulator/manual) id has no such CDN path - empty, not a broken URL.
  const emu = buildProvisionalGame({ appid: 'NPUB30500', source: 'RPCS3', data: { path: saveDir } });
  assert.equal(emu.img.header, '');
});

test('a record with nothing on disk behind it is still not resurrected', () => {
  // The keep-filter drops non-installed 0-achievement entries because they are phantom cache
  // imports. Making a failed load visible must not smuggle those back in.
  assert.equal(buildProvisionalGame({ appid: '480', source: 'Steam', data: {} }), null);
  assert.equal(buildProvisionalGame({ appid: '480', source: 'Steam' }), null);
  assert.equal(buildProvisionalGame(null), null);
});

// #111: an Xbox game whose load timed out used to vanish until a later, faster scan.
test('an imported account-library game keeps its tile when its load fails, with no borrowed art', () => {
  const xbox = buildProvisionalGame({
    appid: '1144039928',
    name: 'Yakuza 0 for Windows 10',
    source: 'Xbox PC',
    data: { type: 'xboxPc', title: 'Yakuza 0 for Windows 10' },
  });
  assert.ok(xbox, 'the imported library is evidence the game exists');
  assert.equal(xbox.name, 'Yakuza 0 for Windows 10');
  assert.equal(xbox.provisional, true);
  assert.equal(xbox.img.header, undefined, 'an Xbox titleId is not a Steam appid, so no Steam CDN art');
  const epic = buildProvisionalGame({ appid: 'ns-1', source: 'epic-official', data: { type: 'epicOfficial', title: 'Hades' } });
  assert.equal(epic.name, 'Hades');
});

test('makeList admits the provisional entry and no longer silently skips a failed load', () => {
  assert.match(source, /game = buildProvisionalGame\(appid[,)]/, 'a failed load must fall back to the local entry');
  // The keep-filter used to require achievements or a verified install, which dropped fifteen owned
  // games (ULTRAKILL, Lethal Company, R.E.P.O., VRChat among others) purely for not having been
  // played yet - owning a game is reason enough to show it. What remains excluded is a watchdog
  // cache import with no save file, no install folder and no unlock of a game AW showed itself.
  assert.match(source, /if \(game && !game\.evidenceless\)/, 'anything a real source found on this PC is kept');
  assert.match(
    source,
    /game\.evidenceless =\s*\n?\s*dataType === 'cached' && !resolveAchievementDataPath\(appid\.data \|\| \{\}\) && !\(appid\.data && appid\.data\.gameDir\) && !isRememberedGame\(appid, game\)/,
    'and only an evidenceless cache import is dropped: no save, no install folder, not a game AW showed with unlocks'
  );
});

// issue #33 - the decoration that caused the timeouts must not block the load
test('the SteamDB launch lookup is never awaited on the game-load path', () => {
  assert.match(source, /function seedPlaytimeFromSteamDb\(appid, apply\)/, 'it must run through the detached helper');
  // The only await left is the one inside that helper, which nothing waits on. It goes through
  // ipcInvoke because achievements.js is also required from the main process, where ipcRenderer is
  // undefined and a direct call threw a bare TypeError once per game.
  assert.equal((source.match(/await ipcInvoke\('get-steamdb-launch'/g) || []).length, 1);
  assert.doesNotMatch(source, /ipcRenderer\.invoke\('get-steamdb-launch'/);
  const load = source.slice(source.indexOf('module.exports.getSavedAchievementsForAppid'));
  assert.ok(
    !/get-steamdb-launch/.test(load),
    'awaiting the SteamDB scrape inside a game load is what blew the 30s per-game budget and dropped 11 of 19 games'
  );
  // Both former call sites (generic playtime seed, SocialClub row) go through the helper.
  assert.equal((source.match(/seedPlaytimeFromSteamDb\(/g) || []).length, 3, 'one definition, two call sites');
});

test('a rescan started while a lookup is still running does not queue it twice', () => {
  assert.match(source, /_steamDbLaunchInFlight\.has\(id\)/, 'the helper must dedupe by appid');
  assert.match(source, /_steamDbLaunchInFlight\.delete\(id\)/, 'and release the id when it settles');
});

// issue #34 - the bare appid is a last resort, not the first fallback
test('a title known locally is preferred over the appid, most authoritative first', () => {
  const userData = tempDir('names');
  const schemaDir = path.join(userData, 'steam_cache', 'schema', 'french');
  fs.mkdirSync(schemaDir, { recursive: true });
  fs.writeFileSync(path.join(schemaDir, '3768760.db'), JSON.stringify({ name: '007 First Light', appid: '3768760' }));

  achievements.initDebug({ isDev: false, userDataPath: userData });

  // 1) the name the discovery record already carried wins outright
  assert.equal(
    resolveLocalGameName({ appid: '3768760', name: 'Declared Title', data: {} }),
    'Declared Title'
  );

  // 2) otherwise the schema cache the app wrote for this game on an earlier scan
  assert.equal(resolveLocalGameName({ appid: '3768760', data: {} }), '007 First Light');

  // 3) otherwise the folder the game actually lives in
  const gameDir = path.join(userData, 'Games', 'STAR WARS Jedi Survivor');
  fs.mkdirSync(gameDir, { recursive: true });
  assert.equal(resolveLocalGameName({ appid: '1774580', data: { gameDir } }), 'STAR WARS Jedi Survivor');

  // 4) and nothing at all is reported as nothing - never as a numeric title
  assert.equal(resolveLocalGameName({ appid: '999999999', data: {} }), '');
});

test('a save folder named after the appid never becomes the title', () => {
  const userData = tempDir('numeric-dir');
  achievements.initDebug({ isDev: false, userDataPath: userData });
  const numericDir = path.join(userData, 'Goldberg SteamEmu Saves', '2012840');
  fs.mkdirSync(numericDir, { recursive: true });
  assert.equal(resolveLocalGameName({ appid: '2012840', data: { gameDir: numericDir } }), '');
});

test('an unresolved title is flagged and kept out of the watchdog index', () => {
  assert.match(source, /game\.nameUnresolved = true;/, 'the appid-as-title case must be marked');
  assert.match(
    source,
    /if \(game\.name && !game\.nameUnresolved && !\(appid\.data && appid\.data\.type === 'socialclub'\)\)/,
    'a numeric placeholder title must never be written into gameIndex, where notifications would read it back'
  );
});

// A Uplay R2 redirect can leave bare Ubisoft objective ids in a save folder discovery reads as a
// plain Steam-emulator save (the loader was not detected this scan - see promoteUplayRecord). This
// must still translate onto the Steam schema, not just when appid.data.uplayR2 is set.
test('bare digit keys translate onto a single-prefixed schema without the uplayR2 flag', () => {
  const schema = [{ name: 'POP_TLC_1' }, { name: 'POP_TLC_2' }, { name: 'POP_TLC_10' }];
  const remapped = remapBareObjectiveKeys({ 1: { earned: true, earned_time: 1750000000 }, 10: { earned: true } }, schema, 2751000);
  assert.deepEqual(Object.keys(remapped).sort(), ['POP_TLC_1', 'POP_TLC_10']);
  assert.equal(remapped.POP_TLC_1.earned_time, 1750000000);
});

test('bare digit remap is skipped for a schema with no single shared prefix', () => {
  const schema = [{ name: 'ACH_ONE' }, { name: 'ACH_TWO' }];
  const untouched = { 1: { earned: true } };
  assert.equal(remapBareObjectiveKeys(untouched, schema, 2751000), untouched);
});

test('bare digit remap is skipped for a Steam game the Ubisoft table does not list', () => {
  const schema = [{ name: 'ACH_1' }, { name: 'ACH_2' }];
  const save = { 1: { earned: true } };
  assert.equal(remapBareObjectiveKeys(save, schema, 440), save, 'a digit-suffixed Steam schema alone is no Ubisoft evidence');
});

test('bare digit remap leaves a save alone once any key is not a bare number', () => {
  const schema = [{ name: 'POP_TLC_1' }, { name: 'POP_TLC_2' }];
  const mixed = { 1: { earned: true }, POP_TLC_2: { earned: true } };
  assert.equal(remapBareObjectiveKeys(mixed, schema, 2751000), mixed, 'already-prefixed saves are the normal Steam-reader path');
});

// RUNE names one achievement twice when the game spells it in another case ("Lumiere" beside LUMIERE).
test('an unlock in one spelling wins over a locked twin in the same save, in either order', () => {
  const { applyOwnSourceEntry } = achievements._internal;
  const unlocked = { Achieved: true, CurProgress: 0, UnlockTime: 1765200000 };
  const locked = { Achieved: false, CurProgress: 0, UnlockTime: 0 };
  for (const order of [
    [locked, unlocked],
    [unlocked, locked],
  ]) {
    const achievement = { name: 'LUMIERE', Achieved: false };
    const earned = new Set();
    for (const parsed of order) applyOwnSourceEntry(achievement, { ...parsed }, earned);
    assert.equal(achievement.Achieved, true);
    assert.equal(achievement.UnlockTime, 1765200000);
  }
  const single = { name: 'BREAK', Achieved: false };
  applyOwnSourceEntry(single, { ...locked, CurProgress: 3 }, new Set());
  assert.equal(single.CurProgress, 3, 'a lone locked entry still applies as before');
});
