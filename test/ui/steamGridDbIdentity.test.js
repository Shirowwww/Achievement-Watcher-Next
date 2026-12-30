'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'electron', 'init.js'), 'utf8');

// SteamGridDB lookups: "Staffer Retro : A Supernatural Mystery Quest" had a permanently blank tile
// because SteamGridDB files it under the shorter "Staffer Retro", and the title matcher is
// deliberately strict (a prefix rule would equally mismatch "LEGO Batman" to its sequel). The fix is
// /games/steam/<appid> identity lookup, preferred where available; title matching stays just as strict elsewhere.

// A shipped function of init.js run against stand-ins for everything it reaches outside itself.
function lift(name, world) {
  const start = source.indexOf(`async function ${name}(`);
  const end = source.indexOf('\n}\n', start);
  assert.ok(start !== -1 && end > start, `${name} moved`);
  return new Function(...Object.keys(world), `${source.slice(start, end + 2)}\nreturn ${name};`)(...Object.values(world));
}

// Fake files and a fake SteamGridDB: `reply(url)` answers each request or throws.
function sgdbWorld(reply) {
  const written = new Map();
  const asked = [];
  const respond = async (url) => {
    asked.push(url);
    const body = reply(url);
    return { ok: true, status: 200, json: async () => body };
  };
  const world = {
    fs: { existsSync: () => false, mkdirSync() {}, writeFileSync: (file, text) => written.set(file, JSON.parse(text)) },
    path,
    debug: { log() {} },
    AbortSignal,
    BASE_URL: 'sgdb',
    SGDB_FETCH_TIMEOUT_MS: 1000,
    SGDB_ID_TTL: 1000,
    steamgriddbIdDir: 'ids',
    artworkCacheGeneration: 0,
    getSteamGridDbApiKey: () => 'key',
    steamGridDbUnavailable: () => false,
    steamGridDbRefused: () => false,
    recordSteamGridDbFailure: () => true,
    readSteamGridDbReply: (res) => res.json(),
    fetch: respond,
    steamGridDbFetch: respond,
  };
  return { world, written, asked };
}

const offline = () => {
  throw new Error('network: unreachable');
};

test('a Steam appid is resolved by identity, before any title is matched', async () => {
  const { world, asked } = sgdbWorld(() => ({ success: true, data: { id: 42, name: 'Staffer Retro' } }));
  const byAppid = lift('fetchSteamGridDbGameIdBySteamAppid', world);
  const resolve = lift('resolveSteamGridDbGameId', { ...world, fetchSteamGridDbGameIdBySteamAppid: byAppid, pickSteamGridDbGame: () => assert.fail('no title is matched') });
  assert.deepEqual(await resolve('Staffer Retro : A Supernatural Mystery Quest', '480', 'grids'), { gameId: 42, networkError: false });
  assert.deepEqual(asked, ['sgdb/games/steam/480']);

  // Both asset lists must go through it rather than matching titles on their own.
  const grids = source.slice(source.indexOf('async function fetchSteamGridDbGrids'), source.indexOf('async function fetchSteamGridDbCovers'));
  const icons = source.slice(source.indexOf('async function fetchSteamGridDbIcon'), source.indexOf('const SGDB_ICON_PICKER_LIMIT'));
  assert.match(grids, /resolveSteamGridDbGameId\(/);
  assert.match(icons, /resolveSteamGridDbGameId\(/);
});

test('a network failure never poisons the appid cache', async () => {
  const down = sgdbWorld(offline);
  assert.deepEqual(await lift('fetchSteamGridDbGameIdBySteamAppid', down.world)('480', { withStatus: true }), { value: null, networkError: true });
  assert.equal(down.written.size, 0, 'an unreachable host must leave the cache alone');

  const unknown = sgdbWorld(() => ({ success: false }));
  assert.equal(await lift('fetchSteamGridDbGameIdBySteamAppid', unknown.world)('480'), null);
  assert.deepEqual([...unknown.written.values()], [{ gameId: 0 }], 'a real answer is cached');
});

test('the covers cache is keyed on the appid as well as the title', () => {
  // The same title resolved by identity and by search can legitimately be different games.
  const expected = 'keyText = `${appid}' + String.fromCharCode(92) + '0${name.toLowerCase()}' + String.fromCharCode(92) + '0${orient}';
  assert.ok(source.includes(expected), 'the appid must be part of the covers cache key');
});

/*
  Every game asks SteamHunters for its achievement groups independently. When that host is
  unreachable the whole library used to pay the full 10s timeout each: a user's log shows 52
  consecutive "aborted due to timeout" lines spanning 70 seconds of one scan.
*/
test('a dead SteamHunters groups endpoint is not re-proven once per game', () => {
  assert.match(source, /function steamGroupsUnavailable\(\)/);
  assert.match(source, /if \(steamGroupsUnavailable\(\)\) return \{ ok: false, groups: \[\] \};/);
  assert.ok(source.includes('createNetworkCircuit({ failureLimit: 3'), 'the groups breaker still opens after three consecutive failures');
  // An HTTP status is a real answer from a live host and must clear the breaker.
  const handler = source.slice(source.indexOf("if (type === 'steamgroups')"));
  const successAt = handler.indexOf('recordSteamGroupsSuccess()');
  const okCheckAt = handler.indexOf('if (!res.ok)');
  assert.ok(successAt !== -1 && successAt < okCheckAt, 'a reachable host clears the breaker even on an error status');
});

// Lift the shipped helpers out of init.js so these check the real code, not a copy of it.
function editionHelpers() {
  // Sliced between markers that are part of the code being lifted, never a neighbouring comment: a
  // comment moved elsewhere silently turned indexOf into -1, and the slice then ran to the end of
  // the file and redeclared everything below it.
  const from = source.indexOf('const SGDB_EDITION_TAIL');
  const bodyEnd = source.indexOf('const sgdbGate');
  assert.ok(from !== -1 && bodyEnd > from, 'the SteamGridDB name helpers moved - update these markers');
  const body = source.slice(from, bodyEnd);
  // The matcher, with the token normalisation it reads names through.
  const pickerStart = source.indexOf('const SGDB_ROMAN');
  const pickerEnd = source.indexOf('// Native size first');
  assert.ok(pickerStart !== -1 && pickerEnd > pickerStart, 'the SteamGridDB matcher moved - update these markers');
  const picker = source.slice(pickerStart, pickerEnd);
  // oxlint-disable-next-line no-eval -- evaluating the shipped code is the point, rather than restating it here.
  return eval(`${body}\n${picker}\n({ steamGridDbNameVariants, pickSteamGridDbGame })`);
}

test('an edition tag is dropped from the query, and a subtitle is not', () => {
  const { steamGridDbNameVariants } = editionHelpers();
  // SteamGridDB files these under the base name, and the matcher is strict, so the query is what
  // has to give: every one of these showed an empty tile.
  for (const [name, expected] of [
    ['Disco Elysium - The Final Cut', 'Disco Elysium'],
    ['Echo Generation: Midnight Edition', 'Echo Generation'],
    ['Styx: Shards of Darkness - Deluxe', 'Styx: Shards of Darkness'],
    ['The Witcher 3: Wild Hunt - Complete Edition', 'The Witcher 3: Wild Hunt'],
    // An edition tag does not always come after a separator.
    ['Trine Enchanted Edition', 'Trine'],
    ['Trine 2: Complete Story', 'Trine 2'],
  ]) {
    assert.ok(steamGridDbNameVariants(name).includes(expected), `${name} must also be searched as "${expected}"`);
  }

  // A subtitle is part of the name, not an edition: cutting it would ask for a different game.
  for (const name of ['Styx: Shards of Darkness', 'Total War: PHARAOH DYNASTIES', 'Half-Life 2', 'Sea of Thieves: 2026 Edition']) {
    const variants = steamGridDbNameVariants(name);
    assert.ok(variants.includes(name), 'the name as given is always tried first');
    assert.equal(variants[0], name);
  }
  assert.deepEqual(steamGridDbNameVariants('Styx: Shards of Darkness'), ['Styx: Shards of Darkness']);

  // Trademark marks are in the store name and never in SteamGridDB's.
  assert.ok(steamGridDbNameVariants('UNCHARTED™: Legacy of Thieves Collection').includes('UNCHARTED: Legacy of Thieves Collection'));

  // A subtitle after a dash is tried on its own last: SteamGridDB files some games under the short
  // name, and the strict matcher still has to recognise what comes back.
  assert.ok(steamGridDbNameVariants('Rustler - Grand Theft Horse').includes('Rustler'));
});

test('a qualifier in brackets at the end of a name is also searched without it', () => {
  const { steamGridDbNameVariants } = editionHelpers();
  // Ports, mods and re-releases name the game, then themselves: SteamGridDB files the game.
  for (const [name, expected] of [
    ['The Legend of Zelda: Twilight Princess (Dusklight)', 'The Legend of Zelda: Twilight Princess'],
    ['Diddy Kong Racing (DKR-R)', 'Diddy Kong Racing'],
    ['Super Mario Sunshine (SMS Launcher)', 'Super Mario Sunshine'],
    ['Trine Enchanted Edition (Port)', 'Trine'],
  ]) {
    const variants = steamGridDbNameVariants(name);
    assert.equal(variants[0], name, 'the name as given is always tried first');
    assert.ok(variants.includes(expected), `${name} must also be searched as "${expected}"`);
  }
  assert.deepEqual(steamGridDbNameVariants('Rayman (Classic) Origins'), ['Rayman (Classic) Origins'], 'only a bracket that ends the name');
});

test('a lookup that found nothing is remembered, and a failed one is not', async () => {
  const look = async (reply) => {
    const { world, written } = sgdbWorld(reply);
    const resolve = lift('resolveImagesForGame', {
      ...world,
      userData: 'user',
      sgdbAssetCache: { cacheFile: () => 'art.json', readCached: () => undefined, consoleLaunchYear: () => 0 },
      sgdbCircuit: { recordSuccess() {} },
      withSteamGridDbSlot: (run) => run(),
      steamGridDbNameVariants: (name) => [name],
      pickSteamGridDbGame: () => null,
    });
    assert.equal(await resolve({ name: 'Nothing Here' }), null);
    return [...written.values()];
  };
  assert.deepEqual(await look(() => ({ success: true, data: [] })), [{ notFound: true, name: 'Nothing Here' }]);
  assert.deepEqual(await look(() => ({ success: false })), [], 'a throttled reply is not an answer');
  assert.deepEqual(await look(offline), []);
});

test('the last resort takes a single wider match, and never picks between siblings', () => {
  const { pickSteamGridDbGame } = editionHelpers();
  // The store dropped a subtitle SteamGridDB keeps.
  const oneCandidate = [{ id: 1, name: 'Trine 4: The Nightmare Prince' }, { id: 2, name: 'Trine 2' }];
  assert.equal(pickSteamGridDbGame(oneCandidate, 'Trine 4'), null, 'the usual rules still refuse it');
  assert.equal(pickSteamGridDbGame(oneCandidate, 'Trine 4', { relaxed: true })?.id, 1);

  // Two entries carry the name: the runner-up is a different game, so neither is taken.
  const siblings = [
    { id: 1, name: 'LEGO Batman 2: DC Super Heroes' },
    { id: 2, name: 'LEGO Batman 3: Beyond Gotham' },
  ];
  assert.equal(pickSteamGridDbGame(siblings, 'LEGO Batman', { relaxed: true }), null);
});

test('a sequel numbered differently and an accent are the same name', () => {
  const { pickSteamGridDbGame } = editionHelpers();
  assert.equal(pickSteamGridDbGame([{ id: 7, name: 'Ghostrunner II' }], 'Ghostrunner 2')?.id, 7);
  assert.equal(pickSteamGridDbGame([{ id: 8, name: 'Pâquerette Down the Bunburrows' }], 'Paquerette Down the Bunburrows')?.id, 8);
  // Folding numerals must not merge two different games.
  assert.equal(pickSteamGridDbGame([{ id: 9, name: 'Ghostrunner' }], 'Ghostrunner 2'), null);
});

test('a title in another script is never cut down to its Latin words (#266)', () => {
  const { pickSteamGridDbGame, steamGridDbNameVariants } = editionHelpers();
  const found = [
    { id: 1, name: 'Uncharted Waters' },
    { id: 2, name: "Uncharted: Drake's Fortune" },
    { id: 3, name: 'Uncharted 2: Among Thieves' },
  ];
  // The Russian dump's title kept only "Uncharted", which "Uncharted Waters" carried with one word more.
  for (const name of ['Uncharted: Судьба Дрейка Обновленная версия', 'Uncharted 2: Среди воров Обновленная версия']) {
    assert.equal(pickSteamGridDbGame(found, name), null, name);
    assert.equal(pickSteamGridDbGame(found, name, { relaxed: true }), null, `${name}, relaxed`);
  }
  assert.equal(pickSteamGridDbGame([{ id: 4, name: 'Судьба Дрейка' }], 'Судьба Дрейка')?.id, 4, 'the same name in Cyrillic still matches');
  // The English title the port knows the game by finds it once its edition tag is dropped.
  const english = steamGridDbNameVariants("Uncharted: Drake's Fortune Remastered").map((variant) => pickSteamGridDbGame(found, variant)).find(Boolean);
  assert.equal(english?.id, 2);
});

test('a cached cover matched for a non-Latin title under the old rule is asked again (#266)', () => {
  const cache = require(path.join(__dirname, '..', '..', 'app', 'util', 'sgdbAssetCache.js'));
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'aw-sgdb-scripts-'));
  try {
    const store = (name, value) => {
      const file = cache.cacheFile(dir, name, 'playstation', 'ps4recomp-NPWR09798_00');
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify(value));
    };
    const russian = 'Uncharted: Судьба Дрейка Обновленная версия';
    store(russian, { title: 'Uncharted Waters', portrait: 'https://example.invalid/wrong.png' });
    assert.equal(cache.readCached(dir, russian, 'playstation', 'ps4recomp-NPWR09798_00'), undefined);
    store(russian, { title: 'Uncharted', portrait: 'https://example.invalid/new.png', allScripts: true });
    assert.equal(cache.readCached(dir, russian, 'playstation', 'ps4recomp-NPWR09798_00').title, 'Uncharted');
    store('Pâquerette', { title: 'Pâquerette', portrait: 'https://example.invalid/latin.png' });
    assert.equal(cache.readCached(dir, 'Pâquerette', 'playstation', 'ps4recomp-NPWR09798_00').title, 'Pâquerette', 'a Latin title keeps its answer');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('of two games with one name, a console list takes the one released after the console came out (#160)', () => {
  const { pickSteamGridDbGame } = editionHelpers();
  const year = (y) => Date.UTC(y, 5, 1) / 1000;
  const godOfWar = [
    { id: 36454, name: 'God of War', release_date: year(2005) },
    { id: 5254321, name: 'God of War', release_date: year(2018) },
  ];
  assert.equal(pickSteamGridDbGame(godOfWar, 'God of War', { launchYear: 2013 })?.id, 5254321);
  assert.equal(pickSteamGridDbGame(godOfWar, 'God of War')?.id, 36454, 'without a console, the first stays');
  const portOnly = [{ id: 1, name: 'Okami', release_date: year(2006) }];
  assert.equal(pickSteamGridDbGame(portOnly, 'Okami', { launchYear: 2013 })?.id, 1, 'a sole match is never refused');
  const sgdbAssetCache = require(path.join(__dirname, '..', '..', 'app', 'util', 'sgdbAssetCache.js'));
  assert.equal(sgdbAssetCache.consoleLaunchYear('PS4'), 2013);
  assert.equal(sgdbAssetCache.consoleLaunchYear('PS Vita'), 2011);
  assert.equal(sgdbAssetCache.consoleLaunchYear('PC'), 0);
});

test('the icon, the background and the dialog band ask for the console game too (#160)', () => {
  const read = (...parts) => fs.readFileSync(path.join(__dirname, '..', '..', 'app', ...parts), 'utf8');
  // The icon lookups name the console, and its launch year is part of the single-icon cache key.
  assert.match(source, /async function fetchSteamGridDbIcon\(gameName, steamAppid = '', platform = ''\)/);
  assert.match(source, /async function fetchSteamGridDbIcons\(gameName, steamAppid = '', platform = ''\)/);
  assert.match(source, /resolveSteamGridDbGameId\(name, appid, 'icon', launchYear\)/);
  assert.match(source, /resolveSteamGridDbGameId\(name, appid, 'icon picker', launchYear\)/);
  assert.match(source, /fetchSteamGridDbIcon\(gameName, appid, platform\)/);
  assert.match(source, /fetchSteamGridDbIcons\(String\(name \|\| ''\), id, platform\)/);
  // Every window that asks for a game's icon or wide art says which console the list is for.
  const picker = read('ui', 'artworkPicker.js');
  assert.equal((picker.match(/platform: game\.platform \|\| ''/g) || []).length, 3, 'cover options, icon options, default icon');
  assert.match(picker, /platform: game\.platform \|\| 'PC'/, 'the band hero');
  assert.match(read('app.js'), /invoke\('resolve-square-logo', \{[^}]*platform: game\.platform \|\| ''/s);
  assert.match(read('ui', 'gameHealthPanel.js'), /invoke\('resolve-square-logo', \{[^}]*platform: game\.platform \|\| ''/s);
  // The scan's own fallback: a PlayStation list carries its console on the game, not on the record.
  assert.match(read('parser', 'achievements.js'), /const platform = sgdbAssetCache\.artPlatform\(appid, game\);/);
  const { artPlatform } = require(path.join(__dirname, '..', '..', 'app', 'util', 'sgdbAssetCache.js'));
  assert.equal(artPlatform({ data: { type: 'psnLibrary' } }, { platform: 'PS4', system: 'playstation' }), 'PS4');
  assert.equal(artPlatform({ data: { type: 'gog', platform: 'PC' } }, { platform: 'PS4' }), 'PC', 'the record still speaks first');
  assert.equal(artPlatform({ data: { type: 'epic' } }, { platform: 'Windows', system: 'epic' }), 'epic', 'only a console moves the key');
  assert.equal(artPlatform({ data: { type: 'xboxLibrary' } }, {}), 'xboxLibrary');
});

/*
  A second look once the strict rules found nothing: the same name spelled loosely, or a name that is
  exactly the subtitle of one "Series: Subtitle" entry. A user who renamed a game "Ocarina of Time"
  kept a blank tile although SteamGridDB files it under "The Legend of Zelda: Ocarina of Time".
*/
test('a name that is exactly one entry subtitle finds that entry', () => {
  const { pickSteamGridDbGame } = editionHelpers();
  const zelda = [
    { id: 1, name: 'The Legend of Zelda: Ocarina of Time' },
    { id: 2, name: 'The Legend of Zelda: Ocarina of Time 3D' },
    { id: 3, name: 'The Legend of Zelda: Ocarina of Time - Master Quest' },
  ];
  assert.equal(pickSteamGridDbGame(zelda, 'Ocarina of Time')?.id, 1);
  assert.equal(pickSteamGridDbGame(zelda, 'Ocarina of Times'), null, 'a misspelt name finds nothing');
  assert.equal(pickSteamGridDbGame([{ id: 9, name: 'Ocarina of Time' }, ...zelda], 'Ocarina of Time')?.id, 9, 'an exact name still wins');
});

test('the same name spelled another way is the same game', () => {
  const { pickSteamGridDbGame } = editionHelpers();
  assert.equal(pickSteamGridDbGame([{ id: 1, name: 'Ratchet & Clank: Rift Apart' }], 'Ratchet and Clank Rift Apart')?.id, 1);
  assert.equal(pickSteamGridDbGame([{ id: 2, name: "Marvel's Spider-Man 2" }], 'Marvels Spider-Man 2')?.id, 2);
  assert.equal(pickSteamGridDbGame([{ id: 3, name: 'Ori and the Will of the Wisps' }], 'Ori & the Will of the Wisps')?.id, 3);
});

test('the second look never takes a sequel, a remake, a side entry or one of two', () => {
  const { pickSteamGridDbGame } = editionHelpers();
  const pick = (names, query, options) => pickSteamGridDbGame(names.map((name, id) => ({ id: id + 1, name })), query, options);
  assert.equal(pick(['The Witcher 3: Wild Hunt'], 'Wild Hunt'), null, 'a numbered series is a sequel, not this game');
  assert.equal(pick(['The Witcher 3: Blood and Wine'], 'Blood and Wine'), null, 'nor its DLC');
  assert.equal(pick(['The Legend of Zelda: Ocarina of Time Remake'], 'Ocarina of Time'), null, 'a remake carries a word more');
  assert.equal(pick(['Zelda Soundtrack: Ocarina of Time'], 'Ocarina of Time'), null, 'a soundtrack');
  assert.equal(pick(['Zelda Collection: Ocarina of Time'], 'Ocarina of Time'), null, 'a bundle');
  assert.equal(pick(['The Legend of Zelda: Ocarina of Time', 'Zelda Classic: Ocarina of Time'], 'Ocarina of Time'), null, 'two entries answer: none');
  assert.equal(pick(["Assassin's Creed: Origins"], 'Origins'), null, 'one word is too little to name a game');
  assert.equal(pick(['Age of Empires - Definitive Edition'], 'Definitive Edition'), null, 'an edition alone names no game');
  assert.equal(pick(['Ghostrunner'], 'Ghostrunner 2'), null);
  assert.equal(pick(['Ratchet & Clank'], 'Ratchet and Clank 2'), null, 'a number the name carries stays');
});

test('of two remakes with one name, a console list takes the one released after the console', () => {
  const { pickSteamGridDbGame } = editionHelpers();
  const year = (y) => Date.UTC(y, 5, 1) / 1000;
  const both = [
    { id: 1, name: 'The Legend of Zelda: Ocarina of Time', release_date: year(1998) },
    { id: 2, name: 'The Legend of Zelda: Ocarina of Time', release_date: year(2026) },
  ];
  assert.equal(pickSteamGridDbGame(both, 'Ocarina of Time'), null, 'no console: no guess');
  assert.equal(pickSteamGridDbGame(both, 'Ocarina of Time', { launchYear: 2025 })?.id, 2);
  const sgdbAssetCache = require(path.join(__dirname, '..', '..', 'app', 'util', 'sgdbAssetCache.js'));
  assert.equal(sgdbAssetCache.consoleLaunchYear('Nintendo Switch 2'), 2025);
});
