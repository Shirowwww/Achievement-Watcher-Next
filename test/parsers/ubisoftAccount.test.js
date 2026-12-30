'use strict';

// The Ubisoft account's library: recorded synthetic answers (no real account data), the cache file,
// and how ubisoftOfficial merges it with what this PC holds.

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-ubi-account-'));
process.env.APPDATA = tmp;
fs.mkdirSync(path.join(tmp, 'Achievement Watcher Next', 'logs'), { recursive: true });
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

const account = require('../../app/parser/ubisoftAccount.js');
const { whileLocked } = require('../helpers/failingFile.js');
const ubi = require('../../app/parser/ubisoftOfficial.js');

const SPACE_A = '11111111-aaaa-4aaa-8aaa-111111111111';
const SPACE_B = '22222222-bbbb-4bbb-8bbb-222222222222';
const SPACE_C = '33333333-cccc-4ccc-8ccc-333333333333';
const USER = '0f1e2d3c-4b5a-4968-8776-655443322110';

const entitlements = {
  entitlements: [
    { productId: 990001, type: 'game', spaceId: SPACE_A },
    { productId: 990001, type: 'game', spaceId: SPACE_B },
    { productId: 990002, type: 'game', spaceId: SPACE_B },
    { productId: 990003, type: 'addon' },
    { productId: 990004, type: 'game', spaceId: SPACE_C },
    { productId: 'x', type: 'game', spaceId: SPACE_C },
    { productId: 990005, type: 'GAME', spaceId: 'not-a-space' },
  ],
};

function graph(name, nodes) {
  return { data: { game: { id: 'g', name, viewer: { meta: { id: 'm', achievements: { totalCount: nodes.length, completedCount: 0, nodes } } } } } };
}
const node = (id, title, completionDate = null, icon = `https://ubistatic.example/ach/${id}.png`) => ({
  id: `n${id}`,
  achievementId: id,
  title,
  description: `${title} description`,
  icon,
  viewer: { meta: { id: `v${id}`, isCompleted: !!completionDate, completionDate } },
});

test('the entitlements keep one game per product and drop add-ons and malformed rows', () => {
  assert.deepEqual(account.indexGameSpaces(entitlements), [
    { productId: '990001', spaceId: SPACE_A },
    { productId: '990002', spaceId: SPACE_B },
    { productId: '990004', spaceId: SPACE_C },
  ]);
  assert.deepEqual(account.indexGameSpaces(null), []);
});

test('an achievements answer gives titles, https icons and UTC unlock dates', () => {
  const parsed = account.parseAchievements(
    graph('Far Cry Test', [node(1, 'First', '2026-11-01T10:00:00'), node(2, 'Second', null, 'http://insecure.example/2.png'), node(2, 'Duplicate')])
  );
  assert.equal(parsed.name, 'Far Cry Test');
  assert.equal(parsed.total, 2);
  assert.equal(parsed.achievements[0].unlockedAt, Date.parse('2026-11-01T10:00:00Z') / 1000);
  assert.equal(parsed.achievements[1].unlockedAt, 0);
  assert.equal(parsed.achievements[1].icon, '');
});

test('a game Ubisoft has no achievement service for reads as none, other errors throw', () => {
  assert.equal(account.parseAchievements({ errors: [{ message: 'nope', extensions: { code: 'NOT_FOUND' } }] }), null);
  assert.throws(() => account.parseAchievements({ errors: [{ message: 'boom', extensions: { code: 'INTERNAL' } }] }));
});

test('the language picks Ubisoft locale codes, English otherwise', () => {
  assert.equal(account.localeFor('french'), 'fr-FR');
  assert.equal(account.localeFor('klingon'), 'en-US');
});

function fakeCall(answers) {
  const calls = [];
  const call = async (url, init) => {
    calls.push({ url, init });
    if (url === account.ENTITLEMENTS_URL) return answers.entitlements;
    const { spaceId } = JSON.parse(init.body).variables;
    return answers[spaceId] || { ok: false, error: 'ubisoft-unreachable' };
  };
  return { call, calls };
}

test('an import lists the owned games that have achievements', async () => {
  const fake = fakeCall({
    entitlements: { ok: true, body: entitlements },
    [SPACE_A]: { ok: true, body: graph('Game A', [node(1, 'One', '2026-10-01T00:00:00Z')]) },
    [SPACE_B]: { ok: true, body: graph('Game B', []) },
    [SPACE_C]: { ok: true, body: { errors: [{ extensions: { code: 'NOT_FOUND' } }] } },
  });
  const library = await account.importLibrary({ call: fake.call, userId: USER, lang: 'french', now: 5 });
  assert.equal(library.owned, 3);
  assert.deepEqual(
    library.games.map((g) => g.productId),
    ['990001']
  );
  assert.equal(library.locale, 'fr-FR');
  assert.equal(fake.calls.every((c) => c.init.locale === 'fr-FR'), true);
});

test('a game that failed to load keeps its previous copy', async () => {
  const previous = { locale: 'en-US', games: [{ productId: '990002', spaceId: SPACE_B, name: 'Old B', achievements: [{ id: '1', title: 'x', unlockedAt: 9 }] }] };
  const fake = fakeCall({ entitlements: { ok: true, body: entitlements }, [SPACE_A]: { ok: true, body: graph('Game A', []) } });
  const library = await account.importLibrary({ call: fake.call, userId: USER, lang: 'english', previous });
  assert.deepEqual(
    library.games.map((g) => g.name),
    ['Old B']
  );
});

test('a game that failed to load in a new language stays in the old one', async () => {
  const previous = { locale: 'en-US', games: [{ productId: '990002', spaceId: SPACE_B, name: 'Old B', achievements: [{ id: '1', title: 'x', unlockedAt: 9 }] }] };
  const fake = fakeCall({ entitlements: { ok: true, body: entitlements }, [SPACE_A]: { ok: true, body: graph('Game A', []) } });
  const library = await account.importLibrary({ call: fake.call, userId: USER, lang: 'french', previous });
  assert.deepEqual(library.games, previous.games);
  assert.equal(library.locale, 'fr-FR');
});

test('a refused session stops the import so the card asks for a new sign-in', async () => {
  const fake = fakeCall({ entitlements: { ok: false, error: 'ubisoft-reconnect' } });
  await assert.rejects(account.importLibrary({ call: fake.call, userId: USER }), { code: 'ubisoft-reconnect' });
  const midway = fakeCall({ entitlements: { ok: true, body: entitlements }, [SPACE_A]: { ok: false, error: 'ubisoft-reconnect' } });
  await assert.rejects(account.importLibrary({ call: midway.call, userId: USER }), { code: 'ubisoft-reconnect' });
});

function userData(name) {
  const dir = path.join(tmp, name);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

const library = (games) => ({ version: 1, userId: USER, locale: 'en-US', fetchedAt: 1, owned: games.length, games });
const accountGame = (productId, name, achievements) => ({ productId, spaceId: SPACE_A, name, achievements });

test('the cached library reads back, and clearing it leaves nothing', () => {
  const dir = userData('cache-roundtrip');
  account.writeLibrary(dir, library([accountGame('990001', 'Game A', [{ id: '1', title: 'One', description: '', icon: '', unlockedAt: 7 }])]));
  assert.deepEqual(account.unlocksFor(account.readLibrary(dir), '990001'), { 1: { earned: true, earned_time: 7 } });
  account.clearLibrary(dir);
  assert.equal(account.readLibrary(dir), null);
  assert.equal(fs.existsSync(account.libraryDir(dir)), false);
});

test('a damaged cache file reads as no library', () => {
  const dir = userData('cache-damaged');
  fs.mkdirSync(account.libraryDir(dir), { recursive: true });
  fs.writeFileSync(account.libraryFile(dir), '{"version":1,"games":[');
  assert.equal(account.readLibrary(dir), null);
});

function localFixture() {
  const root = fs.mkdtempSync(path.join(tmp, 'local-'));
  const spoolRoot = path.join(root, 'spool');
  const achievementsRoot = path.join(root, 'achievements');
  fs.mkdirSync(path.join(spoolRoot, 'user-1'), { recursive: true });
  fs.mkdirSync(achievementsRoot, { recursive: true });
  return { spoolRoot, achievementsRoot };
}

test('an owned game not on this PC is added from the account, not as installed', () => {
  const dir = userData('merge-owned');
  ubi.setUserDataPath(dir);
  account.writeLibrary(dir, library([accountGame('990001', 'Game A', [{ id: '1', title: 'One', description: 'd', icon: 'https://ubistatic.example/1.png', unlockedAt: 0 }])]));
  const { spoolRoot, achievementsRoot } = localFixture();

  const entries = ubi.scan({ spoolRoot, achievementsRoot, installs: [] });

  assert.equal(entries.length, 1);
  assert.equal(entries[0].appid, 'uplay-990001');
  assert.equal(entries[0].data.account, true);
  assert.equal(entries[0].data.trustedInstalled, false);
  assert.equal(entries[0].data.archivePath, null);
  assert.equal(entries[0].data.title, 'Game A');
});

test('a game found on this PC stays one tile and takes the account unlocks its spool lacks', () => {
  const dir = userData('merge-local');
  ubi.setUserDataPath(dir);
  account.writeLibrary(
    dir,
    library([
      accountGame('990001', 'Game A', [
        { id: '1', title: 'One', description: '', icon: '', unlockedAt: 100 },
        { id: '2', title: 'Two', description: '', icon: '', unlockedAt: 200 },
      ]),
    ])
  );
  const { spoolRoot, achievementsRoot } = localFixture();
  fs.writeFileSync(path.join(achievementsRoot, '990001_abcdef'), 'zip');
  const gameDir = path.join(spoolRoot, '..', 'Game A');
  fs.mkdirSync(gameDir);

  const entries = ubi.scan({ spoolRoot, achievementsRoot, installs: [{ id: '990001', dir: gameDir }] });

  assert.equal(entries.length, 1);
  assert.equal(entries[0].data.account, undefined);
  assert.deepEqual(ubi.getAchievements(entries[0]), { 1: { earned: true, earned_time: 100 }, 2: { earned: true, earned_time: 200 } });
});

test('the local spool wins over the account for the same achievement', () => {
  const dir = userData('merge-spool-wins');
  ubi.setUserDataPath(dir);
  account.writeLibrary(dir, library([accountGame('990001', 'Game A', [{ id: '1', title: 'One', description: '', icon: '', unlockedAt: 100 }])]));
  const spoolFile = path.join(dir, '990001.spool');
  const LOCAL_TIME = 1742423507;
  fs.writeFileSync(spoolFile, spoolRecord(1, LOCAL_TIME));
  const entry = { appid: 'uplay-990001', data: { type: 'ubisoftOfficial', uplayId: '990001', spoolFilePath: spoolFile } };

  assert.deepEqual(ubi.getAchievements(entry), { 1: { earned: true, earned_time: LOCAL_TIME } });
});

// A spool record as Ubisoft Connect writes it: field 1 { field 1 = id }, field 2 = unix time.
function varint(n) {
  const bytes = [];
  let v = n;
  do {
    let b = v & 0x7f;
    v = Math.floor(v / 128);
    if (v > 0) b |= 0x80;
    bytes.push(b);
  } while (v > 0);
  return Buffer.from(bytes);
}
function spoolRecord(achId, time) {
  const inner = Buffer.concat([Buffer.from([0x08]), varint(achId)]);
  const payload = Buffer.concat([Buffer.from([0x0a, inner.length]), inner, Buffer.from([0x10]), varint(time)]);
  return Buffer.concat([Buffer.from([0x0a, payload.length]), payload]);
}

test('each Sources level lists its own Ubisoft games, the account only at Owned', () => {
  const dir = userData('levels');
  ubi.setUserDataPath(dir);
  // Game A is installed and on the account, B was played here (a spool) and uninstalled, C is only on the account.
  account.writeLibrary(
    dir,
    library([
      accountGame('990001', 'Game A', [{ id: '1', title: 'One', description: '', icon: '', unlockedAt: 0 }]),
      accountGame('990003', 'Game C', [{ id: '1', title: 'One', description: '', icon: '', unlockedAt: 0 }]),
    ])
  );
  const { spoolRoot, achievementsRoot } = localFixture();
  fs.writeFileSync(path.join(achievementsRoot, '990001_abcdef'), 'zip');
  fs.writeFileSync(path.join(achievementsRoot, '990002_abcdef'), 'zip');
  fs.writeFileSync(path.join(spoolRoot, 'user-1', '990002.spool'), spoolRecord(1, 1742423507));
  const gameDir = path.join(spoolRoot, '..', 'Game A');
  fs.mkdirSync(gameDir);
  const options = { spoolRoot, achievementsRoot, installs: [{ id: '990001', dir: gameDir }] };
  const ids = (level) => ubi.scanLevel(level, options).map((entry) => entry.appid).sort();

  assert.deepEqual(ids(0), []);
  assert.deepEqual(ids('0'), [], 'a level read back from options.ini is a string');
  assert.deepEqual(ids(1), ['uplay-990001']);
  assert.deepEqual(ids(2), ['uplay-990001', 'uplay-990002']);
  assert.deepEqual(ids('3'), ['uplay-990001', 'uplay-990002', 'uplay-990003']);
  const owned = ubi.scanLevel(3, options);
  assert.equal(owned.find((entry) => entry.appid === 'uplay-990001').data.account, undefined, 'the game on this PC keeps its local record');
  assert.equal(owned.find((entry) => entry.appid === 'uplay-990003').data.account, true);
});

test('an account-only game lists its achievements from the account', async () => {
  const dir = userData('schema-account');
  ubi.setUserDataPath(dir);
  account.writeLibrary(dir, library([accountGame('990001', 'Game A', [{ id: '1', title: 'One', description: 'First one', icon: 'https://ubistatic.example/1.png', unlockedAt: 0 }])]));
  const entry = { appid: 'uplay-990001', data: { type: 'ubisoftOfficial', uplayId: '990001', archivePath: null, account: true, title: 'Game A' } };

  const game = await ubi.getGameData(entry, 'english');

  assert.equal(game.achievement.total, 1);
  assert.deepEqual(game.achievement.list[0], {
    name: '1',
    hidden: 0,
    displayName: 'One',
    description: 'First one',
    icon: 'https://ubistatic.example/1.png',
    icongray: 'https://ubistatic.example/1.png',
  });
});

test('signing out (cache cleared) removes the account-only games from the next scan', () => {
  const dir = userData('merge-signout');
  ubi.setUserDataPath(dir);
  account.writeLibrary(dir, library([accountGame('990001', 'Game A', [{ id: '1', title: 'One', description: '', icon: '', unlockedAt: 0 }])]));
  const { spoolRoot, achievementsRoot } = localFixture();
  assert.equal(ubi.scan({ spoolRoot, achievementsRoot, installs: [] }).length, 1);
  account.clearLibrary(dir);
  assert.equal(ubi.scan({ spoolRoot, achievementsRoot, installs: [] }).length, 0);
});

test('a game installed while AW is open joins the installed level at the next scan', (t) => {
  const { spoolRoot, achievementsRoot } = localFixture();
  fs.writeFileSync(path.join(achievementsRoot, '990001_abcdef'), 'zip');
  fs.writeFileSync(path.join(spoolRoot, 'user-1', '990001.spool'), spoolRecord(1, 1742423507));
  const gameDir = path.join(spoolRoot, '..', 'Game A');
  fs.mkdirSync(gameDir, { recursive: true });
  let installs = [];
  const registry = require('../../app/util/ubisoftRegistry.js');
  t.mock.method(registry, 'installs', () => installs);
  t.mock.method(registry, 'installDir', (id) => (installs.find((install) => install.id === id) || { dir: '' }).dir);
  const installed = () => ubi.scanLevel(1, { spoolRoot, achievementsRoot }).map((entry) => entry.appid);

  assert.deepEqual(installed(), [], 'played once, then uninstalled');
  installs = [{ id: '990001', dir: gameDir }];
  assert.deepEqual(installed(), ['uplay-990001']);
  installs = [];
  assert.deepEqual(installed(), []);
});

test('a library file held by another program is read again once it is free', () => {
  const dir = path.join(tmp, 'locked');
  account.writeLibrary(dir, library([accountGame('990001', 'Game A', [{ id: '1', title: 'One', description: '', icon: '', unlockedAt: 7 }])]));
  assert.equal(whileLocked(account.libraryFile(dir), () => account.readLibrary(dir)), null);
  assert.equal(account.readLibrary(dir)?.games.length, 1, 'the refused read is not remembered as an empty library');
});
