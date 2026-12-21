'use strict';

/*
  The pictures of RecompLauncher's own achievements, end to end against a faked network: a list
  like Uncharted: The Nathan Drake Collection's (three games behind "U1: ", "U2: ", "U3: ", no
  picture of its own) gets each game's original trophy, what no trophy names gets the game's icon,
  a picture the maker uploaded wins, and offline the game reads exactly as before.
*/
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { fileURLToPath } = require('node:url');

const recomp = require('../../app/parser/recompAchievements.js');
const art = require('../../app/parser/recompAchievementArt.js');
const exophase = require('../../app/parser/exophase.js');
const { makeLauncher } = require('../helpers/recompLauncher.js');
const fixture = require('../helpers/recompArt.js');

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-recompart-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

// A launcher with the collection installed and its list kept, the icon cache in its own folder.
function collectionGame(t, list = fixture.collectionList()) {
  const base = tempDir(t);
  art.setDataRoot(path.join(base, 'userData'));
  t.after(() => art.setDataRoot(''));
  const launcher = makeLauncher(base);
  launcher.install(fixture.COLLECTION, 'UCMR: Uncharted Multiplayer Resurrected');
  launcher.list(fixture.COLLECTION, list);
  launcher.saveStore();
  const [record] = recomp.scan(launcher.where);
  return { record, launcher, base };
}

function useNetwork(t, options) {
  const fake = fixture.fakeNetwork(options);
  art.setNetwork(fake.network);
  t.after(() => art.setNetwork(fixture.fakeNetwork({ offline: true }).network));
  return fake;
}

const byId = (game) => Object.fromEntries(game.achievement.list.map((entry) => [entry.name, entry]));
const bytesOf = (url) => fs.readFileSync(fileURLToPath(url));

test('each achievement of a collection gets its own game\'s trophy, the rest the game icon', async (t) => {
  const { record } = collectionGame(t);
  useNetwork(t);
  assert.equal(record.data.console, 'PlayStation 4');

  assert.equal(await recomp.refreshArt(record.data), true);
  const game = await recomp.getGameData(record.data);
  const list = byId(game);

  assert.deepEqual(bytesOf(list['102'].icon), fixture.pngFor(fixture.trophy('u1', 2)), 'U1: First Treasure is the first game\'s');
  assert.deepEqual(bytesOf(list['201'].icon), fixture.pngFor(fixture.trophy('u2', 2)), 'U2: First Treasure is the second game\'s');
  assert.deepEqual(bytesOf(list['301'].icon), fixture.pngFor(fixture.trophy('u3', 2)), 'U3: First Treasure is the third game\'s');
  assert.deepEqual(bytesOf(list['202'].icon), fixture.pngFor(fixture.trophy('u2', 1)));
  assert.deepEqual(bytesOf(list['303'].icon), fixture.pngFor(fixture.trophy('u3', 3)));
  assert.deepEqual(bytesOf(game.img.icon), fixture.pngFor(fixture.GAME_ICON_URL), 'the game icon comes from the website');
  assert.equal(list['204'].icon, game.img.icon, 'a title on no trophy page shows the game icon');
  for (const entry of game.achievement.list) assert.match(entry.icon, /^file:\/\/\/.+\.(?:png|svg)$/, `${entry.name} has a picture`);
});

test('a picture the list\'s maker uploaded wins over the trophy', async (t) => {
  const { record } = collectionGame(t, fixture.collectionList('ps4', { 303: fixture.UPLOADED_PATH, 101: 'trophy:blue' }));
  useNetwork(t);

  await recomp.refreshArt(record.data);
  const list = byId(await recomp.getGameData(record.data));
  assert.equal(bytesOf(list['303'].icon).toString(), fixture.SVG);
  assert.match(list['303'].icon, /\.svg$/);
  assert.deepEqual(bytesOf(list['101'].icon), fixture.pngFor(fixture.trophy('u1', 1)), 'a built-in icon name falls through to the trophy');
});

test('a picture only the website\'s answer names is used too', async (t) => {
  const { record } = collectionGame(t);
  useNetwork(t, { answer: fixture.siteAnswer({ icons: { 204: fixture.UPLOADED_PATH } }) });

  await recomp.refreshArt(record.data);
  assert.equal(bytesOf(byId(await recomp.getGameData(record.data))['204'].icon).toString(), fixture.SVG);
});

test('offline, the game reads exactly as before and nothing is written to the picture list', async (t) => {
  const { record } = collectionGame(t);
  const before = await recomp.getGameData(record.data);
  const fake = useNetwork(t, { offline: true });

  assert.equal(await recomp.refreshArt(record.data), false);
  const after = await recomp.getGameData(record.data);
  assert.deepEqual(after.achievement, before.achievement);
  assert.deepEqual(after.img, { header: '', icon: '' });
  assert.ok(after.achievement.list.every((entry) => entry.icon === ''));
  assert.equal(fs.existsSync(recomp.artFile(record.data)), false, 'the reuse check sees no change');
  assert.ok(fake.calls.length > 0, 'it did try');
});

test('a game is asked once: a second scan reaches no network until a check is due', async (t) => {
  const { record } = collectionGame(t);
  const fake = useNetwork(t);
  await recomp.refreshArt(record.data);
  const asked = fake.calls.length;
  assert.ok(fake.calls.filter((call) => call.startsWith('https://recompstore.com/api/')).length === 1, 'one ach.php call per game');

  assert.equal(await recomp.refreshArt(record.data), false);
  assert.equal(fake.calls.length, asked);
});

test('a failed check waits before asking again, and keeps the pictures it had', async (t) => {
  const { record } = collectionGame(t);
  useNetwork(t);
  await recomp.refreshArt(record.data);
  const kept = byId(await recomp.getGameData(record.data))['201'].icon;

  // Over a month later, with the list changed, offline: both checks fail and nothing is lost.
  const offline = useNetwork(t, { offline: true });
  const later = Date.now() + 40 * 24 * 60 * 60 * 1000;
  const changed = fixture.collectionList();
  changed.achievements.push({ id: 401, title: 'U3: New One', points: 5 });
  fs.writeFileSync(path.join(record.data.dataDir, 'achievements', 'lists', `${fixture.COLLECTION}.json`), JSON.stringify(changed));
  assert.equal(await recomp.refreshArt(record.data, { now: later }), false);
  assert.ok(offline.calls.length > 0);
  assert.equal(byId(await recomp.getGameData(record.data))['201'].icon, kept);

  const asked = offline.calls.length;
  await recomp.refreshArt(record.data, { now: later + 60 * 1000 });
  assert.equal(offline.calls.length, asked, 'not asked again within the hour');
});

test('a picture that failed to download is asked again an hour later, not at every scan', async (t) => {
  const { record } = collectionGame(t);
  const fake = useNetwork(t);
  const broken = fixture.award('u2', 3);
  const { fetchBytes } = fake.network;
  let down = true;
  fake.network.fetchBytes = async (url, options) => (url === broken && down ? { status: 503, bytes: Buffer.alloc(0) } : fetchBytes(url, options));
  art.setNetwork(fake.network);

  const now = Date.now();
  await recomp.refreshArt(record.data, { now });
  assert.equal(byId(await recomp.getGameData(record.data))['203'].icon, (await recomp.getGameData(record.data)).img.icon, 'meanwhile the game icon stands in');
  down = false;
  const asked = fake.calls.length;
  assert.equal(await recomp.refreshArt(record.data, { now: now + 60 * 1000 }), false);
  assert.equal(fake.calls.length, asked, 'not within the hour');

  assert.equal(await recomp.refreshArt(record.data, { now: now + 61 * 60 * 1000 }), true);
  assert.deepEqual(bytesOf(byId(await recomp.getGameData(record.data))['203'].icon), fixture.pngFor(fixture.trophy('u2', 3)));
  assert.deepEqual(fake.calls.slice(asked), [broken], 'only the missing picture is asked');
});

test('a console Exophase does not list asks the website only', async (t) => {
  const list = { ...fixture.collectionList(), console: 'n64' };
  const { record } = collectionGame(t, list);
  const fake = useNetwork(t);
  await recomp.refreshArt(record.data);
  assert.ok(!fake.calls.some((call) => call.startsWith('search:') || call.startsWith('page:')));
  const game = await recomp.getGameData(record.data);
  assert.ok(game.achievement.list.every((entry) => entry.icon === game.img.icon && entry.icon));
});

test('urls and bytes from the website are held to its hosts, https and real pictures', () => {
  const { uploadedUrl, siteMediaUrl, exophaseIconUrl, imageKind } = art._internal;
  assert.equal(uploadedUrl('/media/ach/game/a1.svg'), 'https://recompstore.com/media/ach/game/a1.svg');
  assert.equal(uploadedUrl('https://recomplauncher.com/media/ach/game/a1.png'), 'https://recomplauncher.com/media/ach/game/a1.png');
  for (const bad of ['trophy', 'trophy:blue', 'http://recompstore.com/media/ach/g/a.png', 'https://evil.example/media/ach/g/a.png', '/media/ach/../../x.png', '//evil.example/media/ach/g/a.png', 'https://recompstore.com:8443/media/ach/g/a.png']) {
    assert.equal(uploadedUrl(bad), '', bad);
  }
  assert.equal(siteMediaUrl('https://recompstore.com/media/pc-x-icon.png'), 'https://recompstore.com/media/pc-x-icon.png');
  assert.equal(siteMediaUrl('https://cdn.example/media/pc-x-icon.png'), '');
  assert.equal(exophaseIconUrl('https://m.exophase.com/psn/awards/s/8058e1.png?abc'), 'https://m.exophase.com/psn/awards/m/8058e1.png?abc');
  assert.equal(exophaseIconUrl('https://m.exophase.com.evil.example/a.png'), '');
  assert.equal(imageKind(fixture.pngFor('x')), 'png');
  assert.equal(imageKind(Buffer.from(fixture.SVG)), 'svg');
  assert.equal(imageKind(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')), '');
  assert.equal(imageKind(Buffer.from('<?xml version="1.0"?>\n<!-- a --> <!-- b -->\n<svg xmlns="http://www.w3.org/2000/svg"></svg>')), 'svg');
  assert.equal(imageKind(Buffer.from(`${'<!---->'.repeat(5000)}x`)), '', 'a file of comments answers at once');
  assert.equal(imageKind(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="x()"></svg>')), '');
  assert.equal(imageKind(Buffer.from('<!DOCTYPE html><html>a challenge page</html>')), '');
});

test('a title alone never names a page: a group follows the page most of its titles are on', () => {
  const entries = fixture.collectionList().achievements.map((row) => ({ id: row.id, title: row.title }));
  const pages = fixture.PAGES.map((page) => art._internal.pageIndex(page.items.map(([title, icon]) => ({ titles: { english: title }, icon_url: icon }))));
  const found = art._internal.matchTrophies(entries, pages.toReversed());
  assert.equal(found.get('102'), fixture.award('u1', 2));
  assert.equal(found.get('201'), fixture.award('u2', 2));
  assert.equal(found.get('301'), fixture.award('u3', 2));
  assert.equal(found.has('204'), false);

  // A list of one game with a stray colon in a title stays one group.
  const single = [{ id: 1, title: 'Mission: Possible' }, { id: 2, title: 'Tank Down' }, { id: 3, title: 'First Treasure' }];
  assert.equal(art._internal.titleGroups(single).length, 1);
});

test('the catalogue search keeps every page on the asked consoles, from Exophase\'s own host only', async () => {
  exophase.resetExophasePause();
  const body = {
    success: true,
    games: {
      list: [
        { title: 'Uncharted 2: Among Thieves', environment_slug: 'psn', platforms: [{ slug: 'ps3' }], total_awards: 71, endpoint_awards: 'https://www.exophase.com/game/uncharted-2-among-thieves/trophies/' },
        { title: 'Uncharted 2: Among Thieves Remastered', environment_slug: 'psn', platforms: [{ slug: 'ps4' }], total_awards: 53, endpoint_awards: 'https://www.exophase.com/game/uncharted-2-among-thieves-remastered-ps4/trophies/' },
        { title: 'Uncharted: Legacy of Thieves Collection', environment_slug: 'steam', platforms: [{ slug: 'steam' }], total_awards: 101, endpoint_awards: 'https://www.exophase.com/game/uncharted-legacy-of-thieves-collection-steam/achievements/' },
        { title: 'Uncharted Tides', environment_slug: 'psn', platforms: [{ slug: 'ps4' }], total_awards: 0, endpoint_awards: 'https://www.exophase.com/game/uncharted-tides-psn/trophies/' },
        { title: 'Elsewhere', environment_slug: 'psn', platforms: [{ slug: 'ps4' }], total_awards: 9, endpoint_awards: 'https://evil.example/game/elsewhere/trophies/' },
      ],
    },
  };
  const asked = [];
  const requestImpl = async (url) => {
    asked.push(url);
    return { code: 200, body: JSON.stringify(body) };
  };
  const found = await exophase.searchExophaseCatalogGames('Uncharted', ['ps3', 'ps4'], { requestImpl });
  assert.deepEqual(found.map((page) => [page.platform, page.baseUrl]), [
    ['ps3', 'https://www.exophase.com/game/uncharted-2-among-thieves/trophies/'],
    ['ps4', 'https://www.exophase.com/game/uncharted-2-among-thieves-remastered-ps4/trophies/'],
  ]);
  assert.match(asked[0], /^https:\/\/api\.exophase\.com\/public\/archive\/games\?q=Uncharted&sort=updated$/);
  assert.deepEqual(await exophase.searchExophaseCatalogGames('Uncharted', ['ps4'], { requestImpl: async () => ({ code: 200, body: '{"success":true,"games":{}}' }) }), []);
});
