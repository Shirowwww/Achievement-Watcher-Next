'use strict';

// Recompiled Xbox 360 games: the three unlock-list shapes, where they are found, and the schema read
// from dbox.tools by title id. Fixtures are synthetic copies of the real layouts.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const x360 = require('../../app/parser/x360Recomp.js');

const TITLE = '454108CF';
// 2026-09-04T04:58:41Z as a Windows FILETIME.
const FILETIME = '134329715212621157';
const FILETIME_UNIX = Date.UTC(2026, 8, 4, 4, 58, 41) / 1000;

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-x360-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
}

const rexToml = (ids) => `# Achievement unlock state - managed by ReXGlue runtime\n\n${ids.map((id) => `[unlocked.${id}]\nfiletime = ${FILETIME}\n`).join('\n')}`;

function dboxEntry(id, { en = `Ach ${id}`, fr = `Succes ${id}`, secret = false, image = id } = {}) {
  const loc = (identifier, name) => ({ locale: { identifier }, name, description: `${name} desc`, locked_description: `${name} locked` });
  return { title_id: TITLE, achievement_id: id, gamerscore: 10, is_secret: secret, is_revoked: false, ...(image ? { image_id: image } : {}), localizations: [loc('en_US', en), loc('fr_FR', fr)] };
}

function fakeFetch(achievements, { name = 'Sample Title', fail = false } = {}) {
  const calls = { schema: 0, images: [], art: [] };
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]);
  const fetchImpl = async (url) => {
    if (fail) throw new Error('offline');
    if (url.includes('/achievements/v1/')) {
      calls.schema += 1;
      return { ok: true, status: 200, json: async () => achievements };
    }
    if (url.includes('/title_ids/')) return { ok: true, status: 200, json: async () => ({ name }) };
    if (url.includes('/marketplace/products/')) return { ok: true, status: 200, json: async () => ({ default_title: '' }) };
    if (new URL(url).hostname === 'download.xbox.com') calls.art.push(url);
    else calls.images.push(url);
    return { ok: true, status: 200, arrayBuffer: async () => png };
  };
  return { fetchImpl, calls };
}

test('the ReXGlue list turns FILETIMEs into unix seconds and reads the older array form', () => {
  const unlocked = x360.parseToml(rexToml([1, 26]));
  assert.deepEqual([...unlocked.keys()], [1, 26]);
  assert.equal(unlocked.get(26), FILETIME_UNIX);
  assert.deepEqual([...x360.parseToml('unlocked = [3, 4]\n')], [[3, 0], [4, 0]]);
  assert.equal(x360.parseToml('').size, 0);
  assert.equal(x360.filetimeToUnixSeconds('12'), 0, 'a time before 2000 is not a real unlock time');
});

test('the TSV list names its title in the header and is refused without one', () => {
  const parsed = x360.parseTsv(`EOTACH1\t415608b2\tB13E07DFF9AB6772\n55\t${FILETIME}\r\n`);
  assert.equal(parsed.titleId, '415608B2');
  assert.equal(parsed.unlocked.get(55), FILETIME_UNIX);
  assert.equal(x360.parseTsv('55\t1\n'), null);
});

test('the JSON list is read in UTF-16 and a damaged one throws rather than reading as empty', () => {
  const body = JSON.stringify({ achievements: [{ id: 1, name: 'Зеленый', description: 'd', gamerscore: 10, unlocked: true }, { id: 2, name: 'b', unlocked: false }] });
  const list = x360.parseJson(Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(body, 'utf16le')]));
  assert.equal(list[0].name, 'Зеленый');
  assert.deepEqual(list.map((e) => e.unlocked), [true, false]);
  assert.throws(() => x360.parseJson(Buffer.from('{"achievements": [')));
  assert.throws(() => x360.parseJson(Buffer.from('{}')));
});

test('a library folder yields every game, named after the folder holding its executable', (t) => {
  const library = tempDir(t);
  write(path.join(library, 'LEGO Dimensions', 'lego.exe'), '');
  write(path.join(library, 'LEGO Dimensions', 'content', 'achievements', '5752084B.toml'), rexToml([1]));
  write(path.join(library, 'Gears Hollow', 'gears.exe'), '');
  write(path.join(library, 'Gears Hollow', 'GearGame', 'SaveData', 'Achievements.json'), JSON.stringify({ achievements: [{ id: 1, name: 'a', unlocked: false }] }));
  write(path.join(library, 'Other', 'Achievements', '415608B2', 'B13E07DFF9AB6772.tsv'), 'EOTACH1\t415608B2\tX\n');
  write(path.join(library, 'Other', 'achievements', 'notes.toml'), '');

  const games = x360.scan(library).sort((a, b) => a.appid.localeCompare(b.appid));
  assert.deepEqual(
    games.map((g) => [g.appid, g.data.format, g.data.folder]),
    [
      ['x360-415608B2', 'tsv', 'Other'],
      ['x360-5752084B', 'toml', 'LEGO Dimensions'],
      ['x360-gears-hollow', 'json', 'Gears Hollow'],
    ]
  );
  assert.ok(games.every((g) => g.source === 'Xbox 360 Recomp' && g.data.type === 'x360recomp'));

  const lego = games.find((g) => g.appid === 'x360-5752084B');
  assert.equal(lego.data.gameDir, path.join(library, 'LEGO Dimensions'), 'the install is claimed, so no second "unconfigured" tile');
  assert.equal(lego.data.exe, path.join(library, 'LEGO Dimensions', 'lego.exe'));
  assert.equal(games.find((g) => g.appid === 'x360-415608B2').data.gameDir, undefined, 'no executable, no install');

  // Pointed at the game folder itself, the name is still the game's, not "content".
  assert.equal(x360.scan(path.join(library, 'LEGO Dimensions'))[0].data.folder, 'LEGO Dimensions');
});

test('Documents is read only where a folder holds an achievements folder', (t) => {
  const docs = tempDir(t);
  write(path.join(docs, 'dantes_inferno', 'achievements', `${TITLE}.toml`), rexToml([1]));
  write(path.join(docs, 'My Games', 'deep', 'achievements', '11111111.toml'), rexToml([1]));
  const games = x360.scanDocuments([docs]);
  assert.deepEqual(games.map((g) => g.appid), [`x360-${TITLE}`]);
  assert.equal(games[0].data.folder, 'dantes_inferno');
});

test('unlocks are merged across TSV profiles, keeping the earliest time', (t) => {
  const dir = tempDir(t);
  write(path.join(dir, 'a.tsv'), `T\t415608B2\tA\n55\t${FILETIME}\n`);
  write(path.join(dir, 'b.tsv'), `T\t415608B2\tB\n55\t134329715212621157\n56\t0\n`);
  const unlocked = x360.getAchievements({ format: 'tsv', dir });
  assert.deepEqual(unlocked, [
    { id: '55', achieved: true, earned_time: FILETIME_UNIX },
    { id: '56', achieved: true, earned_time: 0 },
  ]);
  assert.deepEqual(x360.getAchievements({ format: 'toml', file: path.join(dir, 'missing.toml') }), [], 'no list yet is a 0% game');
});

test('profiles/<name>/achievements/<TITLEID>.toml lists merge into one game, at the earliest time', (t) => {
  const library = tempDir(t);
  const game = path.join(library, 'Some Game');
  write(path.join(game, 'some.exe'), '');
  const alice = write(path.join(game, 'profiles', 'alice', 'achievements', `${TITLE}.toml`), `[unlocked.1]\nfiletime = 0\n\n[unlocked.2]\nfiletime = ${FILETIME}\n`);
  const bob = write(path.join(game, 'profiles', 'bob', 'achievements', `${TITLE}.toml`), rexToml([1]));
  const found = x360.scan(library);
  assert.equal(found.length, 1);
  assert.deepEqual([...found[0].data.profileFiles].sort(), [alice, bob].sort());
  assert.deepEqual(
    x360.getAchievements(found[0].data).map((a) => [a.id, a.earned_time]),
    [['1', FILETIME_UNIX], ['2', FILETIME_UNIX]]
  );
});

test('a title found in a watched folder and in Documents reads both lists', (t) => {
  const library = tempDir(t);
  const docs = tempDir(t);
  write(path.join(library, 'Game', 'game.exe'), '');
  write(path.join(library, 'Game', 'achievements', `${TITLE}.toml`), rexToml([1]));
  write(path.join(docs, 'game', 'achievements', `${TITLE}.toml`), rexToml([2]));
  const [kept] = x360.scan(library);
  const [found] = x360.scan(docs);
  const { records, changed } = x360.mergeRecords([kept], [found]);
  assert.equal(changed, 1);
  assert.deepEqual(x360.getAchievements(records[0].data).map((a) => a.id).sort(), ['1', '2']);
  assert.equal(x360.mergeRecords(records, [found]).changed, 0, 'a second pass changes nothing');
});

test("one oversized profile list does not hide the other profiles' unlocks", (t) => {
  const game = tempDir(t);
  const alice = write(path.join(game, 'profiles', 'alice', 'achievements', `${TITLE}.toml`), rexToml([1]));
  const bob = write(path.join(game, 'profiles', 'bob', 'achievements', `${TITLE}.toml`), `# ${'x'.repeat(2 * 1024 * 1024)}\n`);
  const only = x360.getAchievements({ format: 'toml', file: alice, profileFiles: [alice, bob] });
  assert.deepEqual(only.map((a) => a.id), ['1']);
  assert.throws(() => x360.getAchievements({ format: 'toml', file: bob }), /too large/, 'a lone unreadable list still fails');
});

test('profiles/<name>/achievements.json lists merge into one game, and a bare JSON elsewhere is not read', (t) => {
  const library = tempDir(t);
  const list = (flags) => JSON.stringify({ achievements: flags.map((unlocked, i) => ({ id: i + 1, name: `n${i + 1}`, unlocked })) });
  const alice = write(path.join(library, 'Game', 'profiles', 'alice', 'achievements.json'), list([true, false, false]));
  const bob = write(path.join(library, 'Game', 'profiles', 'bob', 'achievements.json'), list([false, false, true]));
  write(path.join(library, 'Loose', 'achievements.json'), list([true]));
  write(path.join(library, 'Game', 'profiles', 'carol', 'achievements.json'), '{"achievements": [');
  const found = x360.scan(library);
  assert.deepEqual(found.map((g) => g.appid), ['x360-game']);
  assert.deepEqual([...found[0].data.profileFiles].sort(), [alice, bob].sort());
  assert.deepEqual(x360.getAchievements(found[0].data).map((a) => a.id), ['1', '3']);
});

test('a port whose dbox.tools name is an abbreviation shows the name the table gives it', async (t) => {
  const root = tempDir(t);
  x360.setDataRoot(root);
  t.after(() => x360.setDataRoot(''));

  const host = fakeFetch([dboxEntry(1)], { name: 'Turtles In Time RS' });
  const game = await x360.getGameData({ format: 'toml', titleId: '584109D2' }, 'english', { fetchImpl: host.fetchImpl });
  assert.equal(game.name, 'Teenage Mutant Ninja Turtles: Turtles in Time Re-Shelled');
});

test('the schema comes from dbox.tools in the chosen language, with icons only where ids line up', async (t) => {
  const root = tempDir(t);
  x360.setDataRoot(root);
  t.after(() => x360.setDataRoot(''));

  const host = fakeFetch([dboxEntry(1, { secret: true }), dboxEntry(2)]);
  const game = await x360.getGameData({ format: 'toml', titleId: TITLE, folder: 'dantes_inferno' }, 'french', { fetchImpl: host.fetchImpl });
  assert.equal(game.name, 'Sample Title');
  assert.equal(game.appid, `x360-${TITLE}`);
  assert.equal(game.system, 'xbox');
  assert.deepEqual(game.achievement.list.map((a) => [a.name, a.displayName, a.hidden]), [['1', 'Succes 1', 1], ['2', 'Succes 2', 0]]);
  assert.equal(host.calls.images.length, 2);
  assert.ok(game.achievement.list.every((a) => a.icon.startsWith('file:///')));

  // Cached: a second load asks the site nothing.
  await x360.getGameData({ format: 'toml', titleId: TITLE }, 'german', { fetchImpl: host.fetchImpl });
  assert.equal(host.calls.schema, 1);

  // dbox.tools carries no image id here: the number is never taken for one.
  const offset = fakeFetch([dboxEntry(46, { image: 0 }), dboxEntry(47, { image: 0 })]);
  const shifted = await x360.getGameData({ format: 'tsv', titleId: '415608B2' }, 'english', { fetchImpl: offset.fetchImpl });
  assert.equal(offset.calls.images.length, 0);
  assert.ok(shifted.achievement.list.every((a) => a.icon === ''));
  assert.equal(shifted.achievement.list[0].displayName, 'Ach 46');
});

test('a picture follows the image id dbox.tools gives, never the achievement number', async (t) => {
  const root = tempDir(t);
  x360.setDataRoot(root);
  t.after(() => x360.setDataRoot(''));

  // Ids 1..N, but every picture is one further (Turtles in Time) or the ids start at 46 (Spider-Man).
  const host = fakeFetch([dboxEntry(1, { image: 2 }), dboxEntry(2, { image: 3 }), dboxEntry(46, { image: 9 })]);
  const game = await x360.getGameData({ format: 'toml', titleId: '584109D2' }, 'english', { fetchImpl: host.fetchImpl });
  assert.deepEqual(host.calls.images.map((url) => url.split('/').pop()).sort(), ['2', '3', '9']);
  assert.ok(game.achievement.list.every((a) => a.icon.endsWith(`/${{ 1: 2, 2: 3, 46: 9 }[a.name]}.png`)));
});

test('an unreachable site throws when nothing is cached, and a stale copy answers otherwise', async (t) => {
  const root = tempDir(t);
  x360.setDataRoot(root);
  t.after(() => x360.setDataRoot(''));

  const offline = fakeFetch([], { fail: true });
  await assert.rejects(x360.getGameData({ format: 'toml', titleId: TITLE }, 'english', { fetchImpl: offline.fetchImpl }));

  write(path.join(root, 'steam_cache', 'x360recomp', `${TITLE}.json`), JSON.stringify({ fetchedAt: 0, name: 'Old', achievements: [dboxEntry(1)] }));
  const game = await x360.getGameData({ format: 'toml', titleId: TITLE }, 'english', { fetchImpl: offline.fetchImpl });
  assert.equal(game.name, 'Old');
  assert.equal(game.achievement.total, 1);
});

test('the JSON shape needs no network and keeps its own texts', async (t) => {
  const dir = tempDir(t);
  const file = write(path.join(dir, 'Achievements.json'), JSON.stringify({ achievements: [{ id: 1, name: 'One', description: 'd', gamerscore: 5, unlocked: true }] }));
  const game = await x360.getGameData({ format: 'json', file, folder: 'Gears Hollow' }, 'english', { fetchImpl: () => assert.fail('no request') });
  assert.equal(game.name, 'Gears Hollow');
  assert.deepEqual(game.achievement.list.map((a) => [a.displayName, a.gamerscore]), [['One', 5]]);
  assert.deepEqual(x360.getAchievements({ format: 'json', file }), [{ id: '1', achieved: true, earned_time: 0 }]);
});

test('a regional subtitle is dropped when the folder already names the game without it', () => {
  assert.equal(x360.gameName("Dante's Inferno: Shinkyoku Jigoku-hen", 'dantes_inferno'), "Dante's Inferno");
  assert.equal(x360.gameName('Spider-Man: Edge of Time', 'spider_man_edge_of_time'), 'Spider-Man: Edge of Time');
  assert.equal(x360.gameName('Midnight Club: Los Angeles', ''), 'Midnight Club: Los Angeles');
});

const { xach, xstr, xthd, xdbf, PNG } = require('../helpers/xlln.js');
const { buildXex } = require('../helpers/xex.js');

// A SPA as the game ships it: one visible achievement (flag 0x8) with its picture, one secret.
function gameSpa(titleId) {
  return xdbf([
    { namespace: 1, id: 1, data: xthd(titleId) },
    {
      namespace: 1,
      id: 2,
      data: xach([
        { id: 1, titleStringId: 10, unlockedDescriptionId: 11, lockedDescriptionId: 12, imageId: 7, gamerscore: 20, flags: 0x9 },
        { id: 2, titleStringId: 20, unlockedDescriptionId: 21, lockedDescriptionId: 22, imageId: 8, gamerscore: 50, flags: 0x1 },
      ]),
    },
    { namespace: 3, id: 1, data: xstr(new Map([[0x8000, 'Short Name'], [10, 'Bridge'], [11, 'Crossed it.'], [20, 'Hidden'], [21, 'Found it.']])) },
    { namespace: 3, id: 4, data: xstr(new Map([[10, 'Pont'], [11, 'Traverse.']])) },
    { namespace: 2, id: 7, data: PNG },
  ]);
}

test('the game executable is the schema: its languages, its secret flag and its own pictures', async (t) => {
  const root = tempDir(t);
  x360.setDataRoot(path.join(root, 'data'));
  t.after(() => x360.setDataRoot(''));
  const game = path.join(root, 'Games', 'Sample');
  write(path.join(game, 'sample.exe'), '');
  write(path.join(game, 'assets', 'default.xex'), buildXex({ spa: gameSpa(0x415608b2), titleId: 0x415608b2 }));
  write(path.join(game, 'content', 'achievements', '415608B2.toml'), rexToml([1]));

  const [record] = x360.scan(path.join(root, 'Games'));
  assert.equal(record.data.xex, path.join(game, 'assets', 'default.xex'));
  // dbox.tools knows a DLC achievement the executable does not.
  // The executable names image 8 for achievement 2 but ships no picture for it; dbox.tools says 9, the executable wins.
  const host = fakeFetch([dboxEntry(1), dboxEntry(2, { image: 9 }), dboxEntry(3, { fr: 'DLC', image: 5 })], { name: 'Full Title Name' });
  const data = await x360.getGameData(record.data, 'french', { fetchImpl: host.fetchImpl });

  assert.equal(data.name, 'Full Title Name');
  // The marketplace's own box, background and tile, kept on disk (the host is plain http).
  for (const [slot, file] of [['portrait', 'boxartlg.jpg'], ['background', 'background.jpg'], ['icon', 'tile.png']]) {
    assert.ok(data.img[slot].startsWith('file:///') && data.img[slot].endsWith(`/art/${file}`), slot);
  }
  assert.equal(data.img.header, undefined, 'never an achievement picture as the header');
  assert.deepEqual(data.rarityTitles, ['Full Title Name', 'Short Name'], 'Exophase may file it under either');
  assert.equal(data.achievement.list[0].rarityName, 'Bridge', 'the English text rides along for the rarity lookup');
  assert.deepEqual(
    data.achievement.list.map((a) => [a.name, a.displayName, a.hidden, Boolean(a.icon)]),
    [
      ['1', 'Pont', 0, true],
      ['2', 'Hidden', 1, true],
      ['3', 'DLC', 0, true],
    ]
  );
  assert.deepEqual(host.calls.images.map((url) => url.split('/').pop()).sort(), ['5', '8'], "its own picture is never asked for; the missing ones come by their real image ids");
  assert.ok(data.achievement.list[1].icon.endsWith('/8.png') && data.achievement.list[2].icon.endsWith('/5.png'));
});

test('an extraction that could not run is tried again, one that read the file is not', async (t) => {
  const xex = require('../../app/parser/xex.js');
  const realRead = xex.readSpaIsolated;
  const root = tempDir(t);
  x360.setDataRoot(path.join(root, 'data'));
  t.after(() => {
    x360.setDataRoot('');
    xex.readSpaIsolated = realRead;
  });
  const game = path.join(root, 'Games', 'Sample');
  write(path.join(game, 'sample.exe'), '');
  write(path.join(game, 'assets', 'default.xex'), buildXex({ spa: gameSpa(0x415608b2), titleId: 0x415608b2 }));
  write(path.join(game, 'content', 'achievements', '415608B2.toml'), rexToml([1]));
  const [record] = x360.scan(path.join(root, 'Games'));
  const missing = path.join(root, 'data', 'steam_cache', 'x360recomp', '415608B2.spa.missing');
  const host = fakeFetch([dboxEntry(1), dboxEntry(2)]);

  xex.readSpaIsolated = async () => {
    throw new Error('XEX: extraction timed out after 30000 ms');
  };
  await x360.getGameData(record.data, 'english', { fetchImpl: host.fetchImpl });
  assert.equal(fs.existsSync(missing), false, 'a timeout or a process that never started says nothing about the file');
  await x360.getGameData(record.data, 'english', { fetchImpl: host.fetchImpl });
  assert.equal(fs.existsSync(missing), true, 'a second one does: the file is not read again on every scan');

  fs.rmSync(missing);
  xex.readSpaIsolated = async () => {
    throw Object.assign(new Error('XEX: not an executable'), { answered: true });
  };
  await x360.getGameData(record.data, 'english', { fetchImpl: host.fetchImpl });
  assert.equal(fs.existsSync(missing), true, 'a file read to the end without a list is not read again');
});

// #157: extractions wait for each other, and one stuck behind three others used to cost the whole
// game load, leaving a card with no list and its title id as the name.
test('a slow extraction does not hold the game: dbox.tools answers now, the executable next time', async (t) => {
  const xex = require('../../app/parser/xex.js');
  const realRead = xex.readSpaIsolated;
  const root = tempDir(t);
  x360.setDataRoot(path.join(root, 'data'));
  t.after(() => {
    x360.setDataRoot('');
    xex.readSpaIsolated = realRead;
  });
  const game = path.join(root, 'Games', 'Sample');
  write(path.join(game, 'sample.exe'), '');
  write(path.join(game, 'assets', 'default.xex'), buildXex({ spa: gameSpa(0x415608b2), titleId: 0x415608b2 }));
  write(path.join(game, 'content', 'achievements', '415608B2.toml'), rexToml([1]));
  const [record] = x360.scan(path.join(root, 'Games'));
  const host = fakeFetch([dboxEntry(1, { en: 'From dbox' }), dboxEntry(2)]);
  const spaRead = await realRead(record.data.xex);
  let finishExtraction;
  const extracted = new Promise((resolve) => (finishExtraction = resolve));
  xex.readSpaIsolated = () => extracted.then(() => spaRead);

  const first = await x360.getGameData(record.data, 'english', { fetchImpl: host.fetchImpl, spaWaitMs: 20 });
  assert.equal(first.achievement.list[0].displayName, 'From dbox', 'the list does not wait for the executable');

  finishExtraction();
  const spaFile = path.join(root, 'data', 'steam_cache', 'x360recomp', '415608B2.spa');
  for (let tries = 0; tries < 100 && !fs.existsSync(spaFile); tries++) await new Promise((resolve) => setTimeout(resolve, 20));
  xex.readSpaIsolated = () => assert.fail('the list read in the background is kept');
  const next = await x360.getGameData(record.data, 'english', { fetchImpl: host.fetchImpl, spaWaitMs: 20 });
  assert.equal(next.achievement.list[0].displayName, 'Bridge', "the executable's own list, once it is read");
});

test('an extraction that cannot finish waits for it when dbox.tools does not answer either', async (t) => {
  const xex = require('../../app/parser/xex.js');
  const realRead = xex.readSpaIsolated;
  const root = tempDir(t);
  x360.setDataRoot(path.join(root, 'data'));
  t.after(() => {
    x360.setDataRoot('');
    xex.readSpaIsolated = realRead;
  });
  const game = path.join(root, 'Games', 'Sample');
  write(path.join(game, 'sample.exe'), '');
  write(path.join(game, 'assets', 'default.xex'), buildXex({ spa: gameSpa(0x415608b2), titleId: 0x415608b2 }));
  write(path.join(game, 'content', 'achievements', '415608B2.toml'), rexToml([1]));
  const [record] = x360.scan(path.join(root, 'Games'));
  xex.readSpaIsolated = (file) => new Promise((resolve) => setTimeout(resolve, 80)).then(() => realRead(file));

  const data = await x360.getGameData(record.data, 'english', { fetchImpl: fakeFetch([], { fail: true }).fetchImpl, spaWaitMs: 20 });

  assert.equal(data.achievement.list[0].displayName, 'Bridge', 'offline, the executable is still the list');
});

// Each scan host is a new process: an in-memory count of failures never reached two there.
test('extractions that time out in two different scan hosts are not tried a third time', async (t) => {
  const xex = require('../../app/parser/xex.js');
  const realRead = xex.readSpaIsolated;
  const root = tempDir(t);
  const freshParser = () => {
    for (const key of Object.keys(require.cache)) if (/x360Recomp[A-Za-z]*\.js$/.test(key)) delete require.cache[key];
    const parser = require('../../app/parser/x360Recomp.js');
    parser.setDataRoot(path.join(root, 'data'));
    return parser;
  };
  t.after(() => {
    xex.readSpaIsolated = realRead;
    freshParser().setDataRoot('');
  });
  const game = path.join(root, 'Games', 'Sample');
  write(path.join(game, 'sample.exe'), '');
  write(path.join(game, 'assets', 'default.xex'), buildXex({ spa: gameSpa(0x415608b2), titleId: 0x415608b2 }));
  write(path.join(game, 'content', 'achievements', '415608B2.toml'), rexToml([1]));
  const [record] = freshParser().scan(path.join(root, 'Games'));
  const missing = path.join(root, 'data', 'steam_cache', 'x360recomp', '415608B2.spa.missing');
  const host = fakeFetch([dboxEntry(1), dboxEntry(2)]);
  xex.readSpaIsolated = async () => {
    throw new Error('XEX: extraction timed out after 30000 ms');
  };

  await freshParser().getGameData(record.data, 'english', { fetchImpl: host.fetchImpl });
  assert.equal(fs.existsSync(missing), false);
  await freshParser().getGameData(record.data, 'english', { fetchImpl: host.fetchImpl });
  assert.equal(fs.existsSync(missing), true, 'the second host knows about the first one');
});

test('a network that cuts dbox.tools late costs one wait per load, not one per request (#157)', async (t) => {
  const root = tempDir(t);
  x360.setDataRoot(path.join(root, 'data'));
  t.after(() => x360.setDataRoot(''));
  const game = path.join(root, 'Games', 'Sample');
  write(path.join(game, 'sample.exe'), '');
  write(path.join(game, 'default.xex'), buildXex({ spa: gameSpa(0x415608b2), titleId: 0x415608b2 }));
  write(path.join(game, 'content', 'achievements', '415608B2.toml'), rexToml([1]));
  const [record] = x360.scan(path.join(root, 'Games'));
  const events = [];
  // The connection is reset only after a while, as on the reporter's network.
  const fetchImpl = async (url) => {
    const host = { 'download.xbox.com': 'art', 'image.xboxlive.com': 'icons' }[new URL(url).hostname] || 'dbox';
    events.push(`${host} asked`);
    await new Promise((resolve) => setTimeout(resolve, 60));
    events.push(`${host} failed`);
    throw Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET' });
  };

  const data = await x360.getGameData(record.data, 'english', { fetchImpl });
  assert.equal(data.achievement.list[0].displayName, 'Bridge');
  assert.equal(events.filter((event) => event === 'dbox asked').length, 1, 'the first reset says the site is down');
  assert.ok(events.indexOf('art asked') < events.indexOf('dbox failed'), 'the pictures are asked while dbox.tools is still waited on');

  events.length = 0;
  await x360.getGameData(record.data, 'english', { fetchImpl });
  assert.equal(events.includes('dbox asked'), false, 'a site found down is left alone for a while');
});

test('a dbox.tools that answers with an error is not taken for a site that is down', async (t) => {
  const root = tempDir(t);
  x360.setDataRoot(root);
  t.after(() => x360.setDataRoot(''));
  let asked = 0;
  const fetchImpl = async (url) => {
    if (new URL(url).hostname === 'download.xbox.com') throw new Error('offline');
    asked += 1;
    return { ok: false, status: 503, json: async () => ({}) };
  };
  await assert.rejects(x360.getGameData({ format: 'toml', titleId: TITLE }, 'english', { fetchImpl }));
  const first = asked;
  await assert.rejects(x360.getGameData({ format: 'toml', titleId: TITLE }, 'english', { fetchImpl }));
  assert.equal(asked, first * 2, 'an answer, even a refusal, is asked for again');
});

test('a list under Documents finds its executable through the watched folders, and keeps it once read', async (t) => {
  const root = tempDir(t);
  x360.setDataRoot(path.join(root, 'data'));
  t.after(() => x360.setDataRoot(''));
  const xexFile = write(path.join(root, 'Games', 'Sample', 'default.xex'), buildXex({ spa: gameSpa(0x454108cf), titleId: 0x454108cf }));
  write(path.join(root, 'Docs', 'sample_game', 'achievements', `${TITLE}.toml`), rexToml([1]));

  assert.deepEqual(x360.scan(path.join(root, 'Games')), [], 'an executable alone is not a library entry');
  const [record] = x360.scanDocuments([path.join(root, 'Docs')]);
  assert.equal(record.data.gameDir, undefined, 'a default.xex with no executable beside it names no install');
  write(path.join(root, 'Games', 'Sample', 'sample.exe'), '');
  assert.equal(x360.scanDocuments([path.join(root, 'Docs')])[0].data.gameDir, path.join(root, 'Games', 'Sample'), 'the executable found by title id names the install');
  const offline = fakeFetch([], { fail: true });
  const first = await x360.getGameData(record.data, 'english', { fetchImpl: offline.fetchImpl });
  assert.equal(first.name, 'Short Name', 'offline, the executable names the game');
  assert.equal(first.achievement.list[0].displayName, 'Bridge');

  fs.rmSync(xexFile);
  const again = await x360.getGameData(record.data, 'english', { fetchImpl: offline.fetchImpl });
  assert.equal(again.achievement.total, 2, 'the extracted list outlives the executable');
});

test("a watched folder inside the game finds the game's default.xex beside it, once (#157)", async (t) => {
  const root = tempDir(t);
  x360.setDataRoot(path.join(root, 'data'));
  const read = [];
  x360.setDirectoryReader((dir) => {
    read.push(dir);
    return fs.readdirSync(dir, { withFileTypes: true });
  });
  t.after(() => {
    x360.setDataRoot('');
    x360.setDirectoryReader(null);
  });
  const game = path.join(root, 'Collection', 'Gears1');
  write(path.join(game, 'Gears1.exe'), '');
  write(path.join(game, 'old', 'default.xex'), buildXex({ spa: gameSpa(0x454108cf), titleId: 0x454108cf }));
  const xexFile = write(path.join(game, 'game', 'extracted', 'default.xex'), buildXex({ spa: gameSpa(0x415608b2), titleId: 0x415608b2 }));
  write(path.join(game, 'user', 'achievements', '415608B2.toml'), rexToml([1]));

  const [record] = x360.scan(path.join(game, 'user'));
  assert.equal(record.data.xex, xexFile, 'the one with this title, not any default.xex nearby');
  assert.equal(record.data.gameDir, game);
  const offline = fakeFetch([], { fail: true });
  const data = await x360.getGameData(record.data, 'english', { fetchImpl: offline.fetchImpl });
  assert.equal(data.achievement.list[0].displayName, 'Bridge', 'no dbox.tools needed');

  read.length = 0;
  assert.equal(x360.scan(path.join(game, 'user'))[0].data.gameDir, game, 'the index remembers it');
  assert.ok(!read.includes(path.join(game, 'old')), 'once found, it is not looked for again');
});

test('a list under Documents never sends the search above its own folder', (t) => {
  const root = tempDir(t);
  x360.setDataRoot(path.join(root, 'data'));
  t.after(() => x360.setDataRoot(''));
  write(path.join(root, 'Docs', 'Elsewhere', 'default.xex'), buildXex({ spa: gameSpa(0x454108cf), titleId: 0x454108cf }));
  write(path.join(root, 'Docs', 'sample_game', 'achievements', `${TITLE}.toml`), rexToml([1]));
  assert.equal(x360.scanDocuments([path.join(root, 'Docs')])[0].data.xex, undefined, 'Documents is no game folder');
});

test('a JSON list is tied to its Xbox 360 title only when every id and gamerscore match', async (t) => {
  const root = tempDir(t);
  x360.setDataRoot(path.join(root, 'data'));
  t.after(() => x360.setDataRoot(''));
  const entries = [1, 2, 3, 4, 5].map((id) => ({ id, name: `Local ${id}`, description: 'local', gamerscore: id * 10, unlocked: id === 1 }));
  const file = write(path.join(root, 'Hollow Build', 'GearGame', 'SaveData', 'Achievements.json'), JSON.stringify({ achievements: entries }));
  const entry = (titleId, id, gamerscore) => ({ ...dboxEntry(id, { fr: `Titre ${id}` }), title_id: titleId, gamerscore });
  const lists = {
    AAAA0001: [1, 2, 3, 4, 5].map((id) => entry('AAAA0001', id, id === 5 ? 99 : id * 10)), // one gamerscore off
    AAAA0002: [1, 2, 3, 4, 5, 6].map((id) => entry('AAAA0002', id, id * 10)),
  };
  const asked = [];
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]);
  const fetchImpl = async (url) => {
    asked.push(url);
    if (url.includes('/title_ids/?name=')) return { ok: true, status: 200, json: async () => ({ items: [{ title_id: 'AAAA0001' }, { title_id: 'AAAA0002' }] }) };
    const listMatch = /achievements\/v1\/(\w+)/.exec(url);
    if (listMatch) return { ok: true, status: 200, json: async () => lists[listMatch[1]] || [] };
    if (url.includes('/title_ids/')) return { ok: true, status: 200, json: async () => ({ name: 'Retail Name' }) };
    return { ok: true, status: 200, arrayBuffer: async () => png };
  };

  const data = await x360.getGameData({ format: 'json', file, folder: 'Hollow Build' }, 'french', { fetchImpl });
  assert.equal(data.name, 'Hollow Build', 'the build keeps its own name');
  assert.equal(data.achievement.total, 5, 'the game can only earn its own list: no extra entries from the retail title');
  assert.equal(data.achievement.list[0].displayName, 'Titre 1', 'texts come in the player language from the identified title');
  assert.ok(data.achievement.list.every((a) => a.icon.startsWith('file:///')));
  assert.ok(data.img.portrait, 'marketplace art of the identified title');
  assert.equal(data.img.overlay, true, 'the marketplace background is raw art, darkened on the game screen');
  assert.deepEqual(data.rarityTitles, ['Retail Name', 'Hollow Build']);

  // The answer is kept: no second search.
  const searches = asked.filter((url) => url.includes('?name=')).length;
  await x360.getGameData({ format: 'json', file, folder: 'Hollow Build' }, 'english', { fetchImpl });
  assert.equal(asked.filter((url) => url.includes('?name=')).length, searches);

  // Too short a list proves nothing and is never looked up.
  const tiny = write(path.join(root, 'Tiny', 'SaveData', 'Achievements.json'), JSON.stringify({ achievements: entries.slice(0, 2) }));
  const before = asked.length;
  const small = await x360.getGameData({ format: 'json', file: tiny, folder: 'Tiny' }, 'english', { fetchImpl });
  assert.equal(asked.length, before);
  assert.equal(small.achievement.list[0].displayName, 'Local 1');
});

test('a dbox locale that only repeats another locale is not taken for a translation', async (t) => {
  const root = tempDir(t);
  x360.setDataRoot(root);
  t.after(() => x360.setDataRoot(''));
  const loc = (identifier, name) => ({ locale: { identifier }, name, description: `${name} desc` });
  const entry = { achievement_id: 1, gamerscore: 10, localizations: [loc('en_US', 'Rampage'), loc('ja_JP', 'ランページ'), loc('ru_RU', 'ランページ'), loc('fr_FR', 'Fureur')] };
  const host = fakeFetch([entry]);
  const russian = await x360.getGameData({ format: 'toml', titleId: '5841089D' }, 'russian', { fetchImpl: host.fetchImpl });
  assert.equal(russian.achievement.list[0].displayName, 'Rampage', 'Russian readers get English, not the Japanese copy');
  const japanese = await x360.getGameData({ format: 'toml', titleId: '5841089D' }, 'japanese', { fetchImpl: host.fetchImpl });
  assert.equal(japanese.achievement.list[0].displayName, 'ランページ');
  const french = await x360.getGameData({ format: 'toml', titleId: '5841089D' }, 'french', { fetchImpl: host.fetchImpl });
  assert.equal(french.achievement.list[0].displayName, 'Fureur');
});

test('a PC game that keeps a file of the same name is not taken for an Xbox 360 game', (t) => {
  const library = tempDir(t);
  write(path.join(library, 'Unity Game', 'game.exe'), '');
  write(path.join(library, 'Unity Game', 'SaveData', 'achievements.json'), JSON.stringify({ unlockedAchievements: ['ACH_WIN'] }));
  write(path.join(library, 'Other Game', 'SaveData', 'Achievements.json'), JSON.stringify({ achievements: [{ id: 'ACH_WIN', achieved: true }] }));
  write(path.join(library, 'Mod', 'achievements', 'ABCDEF01', 'readme.tsv'), 'name\tvalue\nfoo\t1\n');
  assert.deepEqual(x360.scan(library), []);
});

const jsonList = (flags) => JSON.stringify({ achievements: flags.map((unlocked, i) => ({ id: i + 1, name: `n${i + 1}`, unlocked })) });

test('a library whose root holds a launcher lists each game apart and never claims itself', (t) => {
  const library = tempDir(t);
  write(path.join(library, 'launcher.exe'), 'MZ');
  write(path.join(library, 'GameA', 'Data', 'SaveData', 'Achievements.json'), jsonList([true, false]));
  write(path.join(library, 'GameB', 'Data', 'SaveData', 'Achievements.json'), jsonList([false, true]));
  const games = x360.scan(library);
  assert.deepEqual(games.map((g) => g.appid).sort(), ['x360-gamea', 'x360-gameb']);
  assert.ok(games.every((g) => !g.data.gameDir && !g.data.exe), "the launcher is no game's executable");

  // One game beside another program's folder is still a library.
  const mixed = tempDir(t);
  write(path.join(mixed, 'launcher.exe'), 'MZ');
  write(path.join(mixed, 'GameA', 'Data', 'SaveData', 'Achievements.json'), jsonList([true]));
  write(path.join(mixed, 'PC Game', 'pc.exe'), 'MZ');
  const [only] = x360.scan(mixed);
  assert.equal(only.appid, 'x360-gamea');
  assert.equal(only.data.gameDir, undefined);
});

test('a list beside profiles/<name> lists of the same title is one game reading both', (t) => {
  const docs = tempDir(t);
  const main = write(path.join(docs, 'pdz', 'achievements', `${TITLE}.toml`), rexToml([1]));
  const second = write(path.join(docs, 'pdz', 'profiles', 'p2', 'achievements', `${TITLE}.toml`), rexToml([7]));
  const games = x360.scanDocuments([docs]);
  assert.equal(games.length, 1);
  assert.deepEqual([...games[0].data.profileFiles].sort(), [main, second].sort());
  assert.deepEqual(x360.getAchievements(games[0].data).map((a) => a.id), ['1', '7']);
});

test('a TSV profile that vanished or names another title is skipped, the others still count', (t) => {
  const dir = path.join(tempDir(t), 'Achievements', '415608B2');
  write(path.join(dir, 'a.tsv'), `T\t415608B2\tA\n55\t${FILETIME}\n`);
  write(path.join(dir, 'other.tsv'), `T\t454108CF\tB\n77\t${FILETIME}\n`);
  const gone = { name: 'gone.tsv', isFile: () => true, isDirectory: () => false };
  x360.setDirectoryReader((d) => [...fs.readdirSync(d, { withFileTypes: true }), ...(d === dir ? [gone] : [])]);
  t.after(() => x360.setDirectoryReader(null));
  assert.deepEqual(x360.getAchievements({ format: 'tsv', dir }).map((a) => a.id), ['55']);
});

test('a JSON entry counts only with a whole-number id', (t) => {
  const entries = [{ id: '', unlocked: true }, { id: true, unlocked: true }, { id: null, unlocked: true }, { id: 1.5, unlocked: true }, { id: '7', unlocked: true }, { id: 8, unlocked: false }];
  assert.deepEqual(x360.parseJson(Buffer.from(JSON.stringify({ achievements: entries }))).map((e) => e.id), [7, 8]);
  const library = tempDir(t);
  write(path.join(library, 'Odd', 'SaveData', 'Achievements.json'), JSON.stringify({ achievements: [{ id: '', unlocked: true }] }));
  assert.deepEqual(x360.scan(library), [], 'an empty id is not an Xbox 360 list');
});

test('a Xenia dump is neither an install nor remembered', (t) => {
  const root = tempDir(t);
  x360.setDataRoot(path.join(root, 'data'));
  t.after(() => x360.setDataRoot(''));
  write(path.join(root, 'Xenia', 'xenia_canary.exe'), 'MZ');
  write(path.join(root, 'Xenia', 'games', 'Sample', 'default.xex'), buildXex({ spa: gameSpa(0x454108cf), titleId: 0x454108cf }));
  write(path.join(root, 'Docs', 'sample_game', 'achievements', `${TITLE}.toml`), rexToml([1]));
  x360.scan(path.join(root, 'Xenia', 'games'));
  x360.scan(root);
  const index = path.join(root, 'data', 'steam_cache', 'x360recomp', 'xex-index.json');
  assert.equal(fs.existsSync(index) && TITLE in JSON.parse(fs.readFileSync(index, 'utf8')), false);
  assert.equal(x360.scanDocuments([path.join(root, 'Docs')])[0].data.gameDir, undefined, 'the emulator is not the game');
});

test("a game's executable is read once per change, and the index once per scan", (t) => {
  const xex = require('../../app/parser/xex.js');
  const realRead = xex.readTitleId;
  const realReadFile = fs.readFileSync;
  const root = tempDir(t);
  x360.setDataRoot(path.join(root, 'data'));
  let reads = 0;
  let indexReads = 0;
  xex.readTitleId = (file) => {
    reads += 1;
    return realRead(file);
  };
  t.after(() => {
    x360.setDataRoot('');
    xex.readTitleId = realRead;
    fs.readFileSync = realReadFile;
  });
  const game = path.join(root, 'Games', 'Sample');
  write(path.join(game, 'sample.exe'), '');
  const file = write(path.join(game, 'default.xex'), buildXex({ spa: gameSpa(0x415608b2), titleId: 0x415608b2 }));
  write(path.join(game, 'content', 'achievements', '415608B2.toml'), rexToml([1]));
  for (const id of ['11111111', '22222222', '33333333']) write(path.join(root, 'Games', `Other ${id}`, 'achievements', `${id}.toml`), rexToml([1]));
  x360.scan(path.join(root, 'Games'));
  x360.scan(path.join(root, 'Games'));
  assert.equal(reads, 1, 'an unchanged default.xex is not read again');
  fs.utimesSync(file, new Date(), new Date(Date.now() + 60000));
  fs.readFileSync = function (target, ...rest) {
    if (String(target).endsWith('xex-index.json')) indexReads += 1;
    return realReadFile.call(fs, target, ...rest);
  };
  x360.scan(path.join(root, 'Games'));
  assert.equal(reads, 2, 'a changed one is');
  assert.equal(indexReads, 1, 'four lists, one read of the index');
});

test('a cached SPA that no longer reads is extracted again from the executable', async (t) => {
  const root = tempDir(t);
  x360.setDataRoot(path.join(root, 'data'));
  t.after(() => x360.setDataRoot(''));
  const game = path.join(root, 'Games', 'Sample');
  write(path.join(game, 'sample.exe'), '');
  write(path.join(game, 'assets', 'default.xex'), buildXex({ spa: gameSpa(0x415608b2), titleId: 0x415608b2 }));
  write(path.join(game, 'content', 'achievements', '415608B2.toml'), rexToml([1]));
  const [record] = x360.scan(path.join(root, 'Games'));
  write(path.join(root, 'data', 'steam_cache', 'x360recomp', '415608B2.spa'), 'not a spa');
  const host = fakeFetch([dboxEntry(1), dboxEntry(2)]);
  await x360.getGameData(record.data, 'english', { fetchImpl: host.fetchImpl });
  const again = await x360.getGameData(record.data, 'english', { fetchImpl: host.fetchImpl });
  assert.equal(again.achievement.list[0].displayName, 'Bridge');
});

test('an icon write cut short leaves no picture behind to be kept', async (t) => {
  const root = tempDir(t);
  x360.setDataRoot(path.join(root, 'data'));
  const realWrite = fs.writeFileSync;
  t.after(() => {
    x360.setDataRoot('');
    fs.writeFileSync = realWrite;
  });
  const game = path.join(root, 'Games', 'Sample');
  write(path.join(game, 'sample.exe'), '');
  write(path.join(game, 'default.xex'), buildXex({ spa: gameSpa(0x415608b2), titleId: 0x415608b2 }));
  write(path.join(game, 'content', 'achievements', '415608B2.toml'), rexToml([1]));
  const [record] = x360.scan(path.join(root, 'Games'));
  fs.writeFileSync = function (file, data, ...rest) {
    if (String(file).endsWith(`${path.sep}7.png`)) {
      realWrite.call(fs, file, Buffer.from(data).subarray(0, 2));
      throw new Error('disk full');
    }
    return realWrite.call(fs, file, data, ...rest);
  };
  await x360.getGameData(record.data, 'english', { fetchImpl: fakeFetch([], { fail: true }).fetchImpl });
  fs.writeFileSync = realWrite;
  const icon = path.join(root, 'data', 'icon_cache', 'x360recomp', '415608B2', '7.png');
  assert.ok(!fs.existsSync(icon) || fs.readFileSync(icon).equals(PNG), 'no truncated picture');
});

test('an identification cut short by failed list requests is asked again later', async (t) => {
  const root = tempDir(t);
  x360.setDataRoot(path.join(root, 'data'));
  t.after(() => x360.setDataRoot(''));
  const entries = [1, 2, 3, 4, 5].map((id) => ({ id, name: `Local ${id}`, gamerscore: 10, unlocked: false }));
  const file = write(path.join(root, 'Hollow Build', 'SaveData', 'Achievements.json'), JSON.stringify({ achievements: entries }));
  const fetchImpl = async (url) => {
    if (url.includes('/title_ids/?name=')) return { ok: true, status: 200, json: async () => ({ items: [{ title_id: 'AAAA0001' }] }) };
    if (url.includes('/achievements/v1/')) return { ok: false, status: 503, json: async () => ({}) };
    throw new Error('offline');
  };
  await x360.getGameData({ format: 'json', file, folder: 'Hollow Build' }, 'english', { fetchImpl });
  assert.equal(fs.existsSync(path.join(root, 'data', 'steam_cache', 'x360recomp', 'identity-hollow-build.json')), false);
});

test('a marketplace name lost to a failed request is asked again, a missing product is not', async (t) => {
  const root = tempDir(t);
  x360.setDataRoot(path.join(root, 'data'));
  t.after(() => x360.setDataRoot(''));
  for (const file of ['boxartlg.jpg', 'background.jpg', 'tile.png']) write(path.join(root, 'data', 'icon_cache', 'x360recomp', TITLE, 'art', file), 'img');
  const cache = path.join(root, 'data', 'steam_cache', 'x360recomp', `title-${TITLE}.json`);
  const hostAnswering = (status) => async (url) => {
    if (url.includes('/achievements/v1/')) return { ok: true, status: 200, json: async () => [dboxEntry(1)] };
    if (url.includes('/marketplace/products/')) return { ok: false, status, json: async () => ({}) };
    if (url.includes('/title_ids/')) return { ok: true, status: 200, json: async () => ({ name: 'Sample Title' }) };
    throw new Error('offline');
  };
  await x360.getGameData({ format: 'toml', titleId: TITLE }, 'english', { fetchImpl: hostAnswering(503) });
  assert.equal(fs.existsSync(cache), false, 'a failed request is not an answer');
  await x360.getGameData({ format: 'toml', titleId: TITLE }, 'english', { fetchImpl: hostAnswering(404) });
  assert.deepEqual(JSON.parse(fs.readFileSync(cache, 'utf8')), { name: 'Sample Title', marketName: '' });
});

test('a walk cut short by its folder limit says so', (t) => {
  const root = tempDir(t);
  const folder = (name) => ({ name, isFile: () => false, isDirectory: () => true });
  x360.setDirectoryReader(() => Array.from({ length: 10 }, (_, i) => folder(`d${i}`)));
  const warnings = [];
  const realWarn = console.warn;
  console.warn = (line) => warnings.push(String(line));
  x360.initDebug({ isDev: true, userDataPath: root });
  t.after(() => {
    console.warn = realWarn;
    x360.setDirectoryReader(null);
    x360.initDebug({ isDev: false, userDataPath: root });
  });
  x360.discover(root);
  assert.ok(warnings.some((line) => line.includes('3000')), warnings.join('\n'));
});

// The recompilations have their own switch in Sources. An options.ini written before it existed
// keeps what the Xenia switch said, since that switch used to cover them too.
test('the recompilation source follows its own switch, and Xenia until it has one', () => {
  assert.equal(x360.isEnabled({ x360recomp: true, xenia: false }), true);
  assert.equal(x360.isEnabled({ x360recomp: false, xenia: true }), false);
  assert.equal(x360.isEnabled({ xenia: false }), false);
  assert.equal(x360.isEnabled({ xenia: true }), true);
  assert.equal(x360.isEnabled({}), true);
  assert.equal(x360.isEnabled(null), true);
});

test('a ReXGlue folder holding only its .info is listed with no unlock, then reads its unlock list', (t) => {
  const root = tempDir(t);
  const titleId = '45410829';
  const docs = path.join(root, 'Documents');
  const achievements = path.join(docs, 'rockband1', 'achievements');
  write(path.join(achievements, `${titleId}.info`), '[achievement.1]\ntitle = "Name"\n');
  write(path.join(achievements, titleId, '1.png'), 'png');
  write(path.join(root, 'Games', 'rock-band-recomp', 'rockband1.exe'), 'MZ');
  // Windows Explorer shows `<id>.info` as a TOML file: the runtime may name it <id>.info.toml.
  write(path.join(root, 'Games', 'rock-band-recomp', 'achievements', `${titleId}.info.toml`), '[achievement.1]\n');

  const [fromDocuments] = x360.scanDocuments([docs]);
  assert.equal(fromDocuments.appid, `x360-${titleId}`);
  assert.equal(fromDocuments.data.pending, true);
  assert.equal(fromDocuments.data.file, path.join(achievements, `${titleId}.toml`));
  assert.deepEqual(x360.getAchievements(fromDocuments.data), [], 'nothing unlocked yet');
  const [fromGame] = x360.scan(path.join(root, 'Games'));
  assert.equal(fromGame.appid, `x360-${titleId}`);
  assert.equal(fromGame.data.pending, true);

  write(path.join(achievements, `${titleId}.toml`), rexToml([7]));
  const [after] = x360.scanDocuments([docs]);
  assert.equal(after.data.pending, undefined, 'the list exists: no longer awaited');
  assert.deepEqual(x360.getAchievements(after.data).map((entry) => entry.id), ['7']);
  assert.equal(x360.mergeRecords([fromDocuments], [after]).records[0].data.pending, undefined);
});

// The catalog a ReXGlue game writes for a launcher, as Army of Two: The 40th Day wrote it (shortened).
const launcherCatalogText = [
  '# Army of Two: The 40th Day achievements, written by the game for a launcher',
  ['A', '8', '5', '5', '14', '1'],
  ['A', '21', '0', '5', '37', '0'],
  ['T', '8', 'en', 'Fancy Meeting You Here', 'Versus: Invite a friend before joining a lobby', 'Continue playing to unlock this secret achievement.'],
  ['T', '8', 'fr', 'Quelle rencontre', 'Versus : invitez un ami', 'Continuez a jouer pour debloquer ce succes secret.'],
  ['T', '21', 'en', 'Heavy Hitter', 'Finish a chapter with the heavy gun', ''],
]
  .map((row) => (Array.isArray(row) ? row.join('\t') : row))
  .join('\n');

function launcherLayout(docs, { titleFolders = ['454108D8'] } = {}) {
  const game = path.join(docs, 'ao40recomp');
  write(path.join(game, 'cache', 'achievements', 'catalog.tsv'), launcherCatalogText);
  write(path.join(game, 'cache', 'achievements', 'icons', 'keep.txt'), '');
  write(path.join(game, 'B13EBABEBABEBABE', 'keep.txt'), '');
  for (const id of titleFolders) write(path.join(game, id, 'profile', 'User', '63E83FFD'), 'blob');
  return game;
}

test('a ReXGlue folder holding only its launcher catalog is listed, with its names, until the unlock file arrives', async (t) => {
  const docs = path.join(tempDir(t), 'Documents');
  const game = launcherLayout(docs);

  const [record] = x360.scanDocuments([docs]);
  assert.equal(record.appid, 'x360-454108D8');
  assert.equal(record.data.pending, true);
  assert.equal(record.data.file, path.join(game, 'achievements', '454108D8.toml'));
  assert.deepEqual(x360.getAchievements(record.data), []);

  const { fetchImpl } = fakeFetch([]);
  const english = await x360.getGameData(record.data, 'english', { fetchImpl });
  assert.equal(english.name, 'Army of Two: The 40th Day');
  assert.equal(english.achievement.total, 2);
  assert.deepEqual(
    english.achievement.list.map((a) => [a.name, a.displayName, a.hidden, a.gamerscore]),
    [
      ['8', 'Fancy Meeting You Here', 1, 5],
      ['21', 'Heavy Hitter', 0, 5],
    ]
  );
  const french = await x360.getGameData(record.data, 'french', { fetchImpl });
  assert.deepEqual(french.achievement.list.map((a) => a.displayName), ['Quelle rencontre', 'Heavy Hitter'], 'English where a language is missing');

  write(path.join(game, 'achievements', '454108D8.toml'), rexToml([8]));
  const [after] = x360.scanDocuments([docs]);
  assert.equal(after.data.pending, undefined);
  assert.equal(after.data.catalogTsv, record.data.catalogTsv, 'the list keeps its catalog');
  assert.deepEqual(x360.getAchievements(after.data).map((entry) => entry.id), ['8']);
  assert.equal(x360.mergeRecords([record], [after]).records[0].data.pending, undefined);
});

test('a launcher catalog without exactly one title folder lists nothing', (t) => {
  for (const titleFolders of [[], ['454108D8', '454108D9']]) {
    const docs = path.join(tempDir(t), 'Documents');
    launcherLayout(docs, { titleFolders });
    assert.deepEqual(x360.scanDocuments([docs]), [], `title folders: ${titleFolders.join(',') || 'none'}`);
  }
});
