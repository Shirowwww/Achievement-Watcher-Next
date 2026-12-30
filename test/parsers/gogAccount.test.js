'use strict';

/*
  The GOG account's library import and its cache (parser/gogAccount.js) with a fake client and
  synthetic payloads shaped like GOG's: galaxy-library and embed's owned list, gameplay's paged
  achievements under the product id or under the game's own client, a zlib build manifest, then
  the records, schema and unlocks a scan reads back. Nothing reaches GOG.
*/

const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');

const gogAccount = require('../../app/parser/gogAccount.js');
const { whileLocked } = require('../helpers/failingFile.js');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-gog-account-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

const USER = '48628349957132247';
const SECRET = 'e'.repeat(64);

const item = (key, extra = {}) => ({
  achievement_id: `id-${key}`,
  achievement_key: key,
  name: `Name ${key}`,
  description: `Desc ${key}`,
  visible: true,
  image_url_unlocked: `https://images.gog.com/${key}.png`,
  image_url_locked: `https://images.gog.com/${key}_l.png`,
  date_unlocked: null,
  rarity: 12.5,
  ...extra,
});

// A fake of what electron/gogAccount.js hands the importer: routes by URL, records every call.
function fakeClient(routes, { hasGalaxyToken = true, tokens = {} } = {}) {
  const calls = [];
  return {
    calls,
    hasGalaxyToken,
    async get(url, opts = {}) {
      calls.push({ url, auth: opts.auth });
      for (const [match, answer] of routes) if (url.includes(match)) return typeof answer === 'function' ? answer(url, opts) : answer;
      return { ok: false, error: 'gog-not-found' };
    },
    async getBytes(url) {
      calls.push({ url, bytes: true });
      const answer = routes.find(([match]) => url.includes(match));
      return answer ? answer[1] : { ok: false, error: 'gog-unreachable' };
    },
    async gameToken(clientId) {
      calls.push({ token: clientId });
      return tokens[clientId] || { ok: false, error: 'gog-game-refused' };
    },
  };
}

const manifestBytes = (productId) => zlib.deflateSync(Buffer.from(JSON.stringify({ clientId: '50225266424144145', clientSecret: SECRET, products: [{ productId, name: 'From Manifest' }] })));

test('GOG’s answers map to keys, names, icons, rarity and unlock dates', () => {
  const page = gogAccount.parseAchievementsPage({
    total_count: 3,
    page_token: '0',
    achievements_mode: 'all_visible',
    items: [item('a', { date_unlocked: '2026-01-02T03:04:05+0000' }), item('b', { visible: false, rarity: 300, image_url_unlocked: 'http://insecure/x.png' }), { name: 'no key' }],
  });
  assert.equal(page.mode, 'all_visible');
  assert.equal(page.next, '', 'page token "0" ends the list');
  assert.equal(page.achievements.length, 2);
  assert.equal(page.achievements[0].unlockedAt, Date.UTC(2026, 0, 2, 3, 4, 5) / 1000);
  assert.equal(page.achievements[0].rarity, 12.5);
  assert.equal(page.achievements[1].visible, false);
  assert.equal(page.achievements[1].rarity, null, 'a rarity outside 0..100 is dropped');
  assert.equal(page.achievements[1].icon, '', 'only https icons are kept');
  assert.equal(gogAccount.gogDateSeconds('garbage'), 0);
});

test('the owned list comes from galaxy-library, paged, GOG releases only', async () => {
  const client = fakeClient([
    ['releases?page_token=p2', { ok: true, body: { items: [{ platform_id: 'gog', external_id: '3' }] } }],
    ['releases', { ok: true, body: { items: [{ platform_id: 'gog', external_id: '1' }, { platform_id: 'steam', external_id: '2' }], next_page_token: 'p2' } }],
  ]);
  assert.deepEqual(await gogAccount.listOwned(client, USER), [{ productId: '1', title: '' }, { productId: '3', title: '' }]);
});

test('embed’s owned list stands in when galaxy-library answers nothing; a refused token stops', async () => {
  const fallback = fakeClient([
    ['galaxy-library', { ok: false, error: 'gog-forbidden' }],
    ['user/data/games', { ok: true, body: { owned: [7, '8', 'x'] } }],
  ]);
  assert.deepEqual((await gogAccount.listOwned(fallback, USER)).map((g) => g.productId), ['7', '8']);
  const refused = fakeClient([['galaxy-library', { ok: false, error: 'gog-reconnect' }]]);
  await assert.rejects(gogAccount.listOwned(refused, USER), /gog-reconnect/);
});

test('a list whose answer gives no total is read to its last page', async () => {
  const client = fakeClient([
    ['page_token=p2', { ok: true, body: { items: [item('b')], page_token: '0' } }],
    ['achievements', { ok: true, body: { items: [item('a')], page_token: 'p2' } }],
  ]);
  const library = await gogAccount.importLibrary({ client, userId: USER, owned: [{ productId: '7', title: 'Game' }], lang: 'english' });
  assert.deepEqual(library.games[0].achievements.map((a) => a.key), ['a', 'b']);
});

test('a build manifest yields the game’s client, compressed or not', () => {
  const productId = '1207658924';
  assert.deepEqual(gogAccount.parseManifestClient(gogAccount.decodeManifest(manifestBytes(productId)), productId), {
    clientId: '50225266424144145',
    clientSecret: SECRET,
    title: 'From Manifest',
  });
  assert.equal(gogAccount.parseManifestClient({ clientId: '1', clientSecret: 'not hex!' }, productId), null);
  assert.equal(gogAccount.decodeManifest(Buffer.from('garbage')), null);
});

test('the import takes each game by product id, else through its own client, and skips the empty ones', async () => {
  const client = fakeClient(
    [
      ['clients/111/users', { ok: true, body: { total_count: 1, items: [item('first', { date_unlocked: '2026-03-04T05:06:07+0000' })] } }],
      ['clients/222/users', { ok: false, error: 'gog-not-found' }],
      ['products/222/os/windows/builds', { ok: true, body: { items: [{ link: 'https://cdn.gog.com/manifest/222' }] } }],
      ['cdn.gog.com/manifest/222', { ok: true, bytes: manifestBytes('222') }],
      ['clients/50225266424144145/users', (url, opts) => (opts.auth === 'game-token' ? { ok: true, body: { total_count: 1, items: [item('second')] } } : { ok: false, error: 'gog-reconnect' })],
      ['clients/333/users', { ok: true, body: { items: [] } }],
      ['products/333/os/windows/builds', { ok: false, error: 'gog-not-found' }],
      ['api.gog.com/products/111', { ok: true, body: { title: 'Game One' } }],
    ],
    { tokens: { '50225266424144145': { ok: true, accessToken: 'game-token' } } }
  );
  const owned = [{ productId: '111', title: '' }, { productId: '222', title: '' }, { productId: '333', title: 'Empty' }];
  const progress = [];
  const library = await gogAccount.importLibrary({ client, userId: USER, owned, lang: 'english', now: 1000, onProgress: (p) => progress.push(p) });

  assert.deepEqual(library.games.map((g) => [g.productId, g.name, g.clientId]), [
    ['111', 'Game One', ''],
    ['222', 'From Manifest', '50225266424144145'],
  ]);
  assert.equal(library.games[0].achievements[0].unlockedAt, Date.UTC(2026, 2, 4, 5, 6, 7) / 1000);
  assert.equal(library.owned, 3);
  assert.equal(library.locale, 'en-US');
  assert.equal(library.skip['333'] > 1000, true, 'a game without achievements waits a week');
  assert.equal(library.clients['222'].clientId, '50225266424144145', 'the client is remembered, so its manifest is read once');
  assert.equal(progress.at(-1).current, 3);
});

test('a game GOG could not be asked about keeps its previous copy; a skipped one is not asked', async () => {
  const previous = {
    userId: USER,
    locale: 'en-US',
    games: [{ productId: '111', clientId: '', name: 'Old', mode: '', achievements: [{ key: 'k', name: 'K', unlockedAt: 5 }] }],
    clients: {},
    skip: { 333: 99999 },
  };
  const client = fakeClient([['clients/111/users', { ok: false, error: 'gog-unreachable' }]]);
  const library = await gogAccount.importLibrary({ client, userId: USER, owned: [{ productId: '111' }, { productId: '333' }], lang: 'english', previous, now: 1000 });
  assert.deepEqual(library.games, previous.games);
  assert.equal(client.calls.some((c) => c.url && c.url.includes('/333/')), false);
  assert.equal(library.skip['333'], 99999);

  const french = await gogAccount.importLibrary({ client, userId: USER, owned: [{ productId: '111' }], lang: 'french', previous, now: 1000 });
  assert.deepEqual(french.games, previous.games, 'in another language too');
});

test('every game’s client refusing the account means the account must reconnect', async () => {
  const client = fakeClient(
    [
      ['products/444/os/windows/builds', { ok: true, body: { items: [{ link: 'https://cdn.gog.com/m/444' }] } }],
      ['cdn.gog.com/m/444', { ok: true, bytes: manifestBytes('444') }],
    ],
    { hasGalaxyToken: false }
  );
  await assert.rejects(gogAccount.importLibrary({ client, userId: USER, owned: [{ productId: '444' }], lang: 'english' }), /gog-reconnect/);
});

test('the cache is read back checked, and feeds the records, the list and the unlocks', async () => {
  const root = fs.mkdtempSync(path.join(tmp, 'root-'));
  const installDir = path.join(root, 'Games', 'One');
  fs.mkdirSync(installDir, { recursive: true });
  const library = {
    version: 1,
    userId: USER,
    locale: 'en-US',
    fetchedAt: 1,
    owned: 2,
    games: [
      {
        productId: '111',
        clientId: '',
        name: 'Game One',
        mode: 'all_visible',
        achievements: [
          { key: 'a', name: 'A', description: 'd', visible: false, icon: 'https://x/a.png', iconLocked: '', rarity: 3.25, unlockedAt: 1700000000 },
          { key: 'b', name: 'B', visible: true, icon: 'javascript:alert(1)', unlockedAt: 0 },
        ],
      },
      { productId: 'bad id', achievements: [{ key: 'x' }] },
      { productId: '222', achievements: [] },
    ],
  };
  gogAccount.writeLibrary(root, library);
  const read = gogAccount.readLibrary(root);
  assert.deepEqual(read.games.map((g) => g.productId), ['111'], 'a damaged or empty game is dropped');
  assert.equal(read.games[0].achievements[1].icon, '', 'an icon that is not https is dropped');

  const records = gogAccount.scan({ root, installed: new Map([['111', { installPath: installDir, executable: '' }]]) });
  assert.deepEqual(records, [
    { appid: '111', name: 'Game One', source: 'GOG Galaxy', data: { type: 'gogAccount', productId: '111', title: 'Game One', path: gogAccount.libraryDir(root), gameDir: installDir, exe: null } },
  ]);

  const game = await gogAccount.getGameData(records[0], { root, images: async () => ({ header: 'https://x/h.jpg' }) });
  assert.equal(game.name, 'Game One');
  assert.equal(game.achievement.total, 2);
  assert.equal(game.achievement.list[0].hidden, 0, 'an "all visible" game hides nothing');
  assert.equal(game.img.header, 'https://x/h.jpg');
  assert.deepEqual(gogAccount.getAchievements(records[0], root), { a: { earned: true, earned_time: 1700000000 } });

  gogAccount.clearLibrary(root);
  assert.equal(gogAccount.readLibrary(root), null);
  assert.deepEqual(gogAccount.scan({ root, installed: new Map() }), []);
});

test('a library file held by another program is read again once it is free', () => {
  const root = path.join(tmp, 'locked');
  const game = { productId: '1207658930', name: 'Held', mode: 'default', achievements: [{ key: 'A', name: 'A', visible: true, unlockedAt: 5 }] };
  gogAccount.writeLibrary(root, { version: 1, userId: USER, games: [game] });
  assert.equal(whileLocked(gogAccount.libraryFile(root), () => gogAccount.readLibrary(root)), null);
  assert.equal(gogAccount.readLibrary(root)?.games.length, 1, 'the refused read is not remembered as an empty library');
});
