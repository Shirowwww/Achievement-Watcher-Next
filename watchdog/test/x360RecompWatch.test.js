'use strict';

/*
  The recompiled Xbox 360 watcher finds its games through the shared parser. Checked here: which
  folders are searched, that a first sight is silent, that a new unlock toasts with its real name,
  and that the moment the runtime deletes its list before renaming the new one in costs nothing.
*/
require('../../test/helpers/offline.js');
const test = require('node:test');
const { shortDelays } = require('../../test/helpers/shortDelays.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-x360watch-'));
process.env.AW_USER_DATA = path.join(temp, 'userData');
require('../util/userData.js').resetCache();

const watcher = require('../console/x360RecompWatch.js');
const { discover, watchSpec, handleChange } = watcher._internal;

const TITLE = '5752084B';
// The product's pauses (node-watch's flush, the two stable samples, the reset confirmation), shortened.
test.after(shortDelays({ 200: 20, 120: 20, 1000: 100, 1500: 200, 3000: 150 }));

const FILETIME = '134337554689438302';
const toml = (ids) => ids.map((id) => `[unlocked.${id}]\nfiletime = ${FILETIME}\n`).join('\n');

// Marketplace art already cached, so no test reaches the network.
function cacheArt(titleId) {
  for (const file of ['boxartlg.jpg', 'background.jpg', 'tile.png']) write(path.join(process.env.AW_USER_DATA, 'icon_cache', 'x360recomp', titleId, 'art', file), 'img');
}

function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
}

test.after(() => fs.rmSync(temp, { recursive: true, force: true }));

test('the user folders and Documents are searched, a disabled folder is not', () => {
  const library = path.join(temp, 'Games');
  const disabled = path.join(temp, 'Disabled');
  const docs = path.join(temp, 'Documents');
  write(path.join(library, 'LEGO', 'content', 'achievements', `${TITLE}.toml`), toml([1]));
  write(path.join(disabled, 'Other', 'achievements', '11111111.toml'), toml([1]));
  write(path.join(docs, 'dantes_inferno', 'achievements', '454108CF.toml'), toml([1]));
  const config = write(path.join(temp, 'userdir.db'), JSON.stringify([{ path: library, enabled: true }, { path: disabled, enabled: false }]));

  const targets = discover(config, [docs]);
  assert.deepEqual(targets.map((t) => t.appid).sort(), ['x360-454108CF', `x360-${TITLE}`]);

  const spec = watchSpec(targets.find((t) => t.appid === `x360-${TITLE}`));
  assert.equal(spec.dir, path.join(library, 'LEGO', 'content', 'achievements'));
  assert.ok(spec.matches(`${TITLE}.toml`));
  assert.ok(!spec.matches(`${TITLE}.toml.tmp`), 'the runtime temp file is not the list');
});

test('a first sight is silent, a new unlock toasts, the runtime rewrite is ignored and a reset starts over', async () => {
  const file = write(path.join(temp, 'Live', 'achievements', `${TITLE}.toml`), toml([1]));
  const record = { appid: `x360-${TITLE}`, data: { type: 'x360recomp', format: 'toml', titleId: TITLE, file, folder: 'Live' } };
  // Cached schema: no network in a test.
  write(
    path.join(process.env.AW_USER_DATA, 'steam_cache', 'x360recomp', `${TITLE}.json`),
    JSON.stringify({
      fetchedAt: Date.now(),
      name: 'LEGO Dimensions',
      achievements: [1, 2].map((id) => ({ achievement_id: id, gamerscore: 25, localizations: [{ locale: { identifier: 'en_US' }, name: `Name ${id}`, description: 'd' }] })),
    })
  );
  // Icons already cached, so nothing is fetched either.
  for (const id of [1, 2]) write(path.join(process.env.AW_USER_DATA, 'icon_cache', 'x360recomp', TITLE, `${id}.png`), 'png');
  cacheArt(TITLE);

  const sent = [];
  const ctx = {
    options: {
      achievement: { lang: 'english' },
      notification: { notify: true, rumble: false },
      notification_transport: {},
      notification_toast: {},
    },
    notify: async (event) => sent.push(event),
  };

  await handleChange(record, '', ctx);
  assert.equal(sent.length, 0, 'the first sight only records the baseline');

  fs.writeFileSync(file, toml([1, 2]));
  await handleChange(record, file, ctx);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].achievementDisplayName, 'Name 2');
  assert.equal(sent[0].gameDisplayName, 'LEGO Dimensions');
  assert.equal(sent[0].source, 'Xbox 360 Recomp');
  assert.deepEqual({ unlocked: sent[0].completion.unlocked, total: sent[0].completion.total }, { unlocked: 2, total: 2 }, 'both of the list are earned');

  // The runtime's own delete-then-rename: the list is back before the watcher looks again.
  fs.rmSync(file);
  const transient = handleChange(record, '', ctx);
  setTimeout(() => fs.writeFileSync(file, toml([1, 2])), 20);
  await transient;
  await handleChange(record, file, ctx);
  assert.equal(sent.length, 1, 'the gap between delete and rename did not reset the baseline');

  // A reset deletes the list for good: the baseline starts over, so earning one again toasts again.
  fs.rmSync(file);
  await handleChange(record, '', ctx);
  fs.writeFileSync(file, toml([1]));
  await handleChange(record, file, ctx);
  assert.equal(sent.length, 2);
  assert.equal(sent[1].achievementDisplayName, 'Name 1', 'an achievement earned before the reset toasts again');

  // The port's folder replaced by hand, its unlocks copied back: they were all announced already.
  fs.rmSync(path.dirname(file), { recursive: true });
  await handleChange(record, file, ctx);
  write(file, toml([1]));
  await handleChange(record, file, ctx);
  assert.equal(sent.length, 2, 'a folder put back replays nothing');
});

test('a list that appears after startup toasts its recent unlocks only', async () => {
  const recent = Math.floor(Date.now() / 1000) - 60;
  const filetime = (unix) => String((BigInt(unix) + 11644473600n) * 10000000n);
  const docs = path.join(temp, 'LateDocuments');
  const file = write(
    path.join(docs, 'late_game', 'achievements', '22222222.toml'),
    `[unlocked.1]\nfiletime = ${filetime(1600000000)}\n\n[unlocked.2]\nfiletime = ${filetime(recent)}\n`
  );
  write(
    path.join(process.env.AW_USER_DATA, 'steam_cache', 'x360recomp', '22222222.json'),
    JSON.stringify({ fetchedAt: Date.now(), name: 'Late', achievements: [5, 6].map((id) => ({ achievement_id: id, localizations: [] })).concat([1, 2].map((id) => ({ achievement_id: id, localizations: [{ locale: { identifier: 'en_US' }, name: `Late ${id}` }] }))) })
  );
  cacheArt('22222222');
  const sent = [];
  const ctx = {
    options: { achievement: { lang: 'english' }, notification: { notify: true }, notification_transport: {}, notification_toast: {} },
    notify: async (event) => sent.push(event),
  };
  const found = () => [{ appid: 'x360-22222222', data: { type: 'x360recomp', format: 'toml', titleId: '22222222', file, folder: 'late_game' } }];
  try {
    await watcher._internal.rediscover(ctx, found);
    assert.deepEqual(sent.map((event) => event.achievementDisplayName), ['Late 2'], 'years-old unlocks join the baseline silently');
    await watcher._internal.rediscover(ctx, found);
    assert.equal(sent.length, 1, 'a game already watched is not picked up twice');
  } finally {
    watcher.stop();
  }
});

test('only a path that can be an unlock list wakes discovery up', () => {
  const { LIST_PATH_RE } = watcher._internal;
  const hits = [
    'C:\\Jeux\\LEGO\\content\\achievements',
    'C:\\Jeux\\LEGO\\content\\achievements\\5752084B.toml',
    'C:\\Users\\x\\Documents\\eot\\Achievements\\415608B2\\a.tsv',
    'C:\\G\\GearGame\\SaveData\\Achievements.json',
    'C:\\Jeux\\Unleashed\\save\\ACH-DATA',
    'C:\\Jeux\\reNut\\renut.cfg',
    'C:\\Jeux\\LostOdyssey\\profile\\achievements.ini',
    'C:\\Jeux\\LostOdyssey\\profiles\\alice\\achievements.ini',
    'C:\\Jeux\\Game\\profiles\\alice\\achievements.json',
    'C:\\Jeux\\LostOdyssey\\game-path.txt',
    'C:\\Users\\x\\AppData\\Roaming\\MarathonRecomp\\save\\SonicNextAchievementData.bin',
    'C:\\Jeux\\OpenJam\\mods\\retro\\saves.path',
    'C:\\Jeux\\Gears2\\gow2.toml',
    'C:\\Jeux\\Gears2\\gow2_game_path.txt',
  ];
  const misses = [
    'C:\\Jeux\\Game\\saves\\slot1.sav',
    'C:\\Jeux\\myachievementsmod\\x.txt',
    'C:\\Jeux\\Game\\achievements.log',
    'C:\\Jeux\\Game\\save\\ACH-DATA.bak',
    'C:\\Jeux\\Game\\mods\\achievements.ini',
    'C:\\Jeux\\Game\\profiles\\alice\\settings.ini',
    'C:\\Jeux\\Game\\saves.path.bak',
    'C:\\Jeux\\Game\\settings.toml',
    'C:\\Jeux\\Game\\achievements\\progress.dat',
    'C:\\Jeux\\Game\\achievements\\5752084B.toml.tmp',
  ];
  for (const name of hits) assert.ok(LIST_PATH_RE.test(name), name);
  for (const name of misses) assert.ok(!LIST_PATH_RE.test(name), name);
});

// A schema, its icons and its art already cached, so nothing reaches the network.
function cacheTitle(titleId, ids) {
  write(
    path.join(process.env.AW_USER_DATA, 'steam_cache', 'x360recomp', `${titleId}.json`),
    JSON.stringify({
      fetchedAt: Date.now(),
      name: `Game ${titleId}`,
      achievements: ids.map((id) => ({ achievement_id: id, gamerscore: 10, localizations: [{ locale: { identifier: 'en_US' }, name: `Name ${id}`, description: 'd' }] })),
    })
  );
  write(path.join(process.env.AW_USER_DATA, 'steam_cache', 'x360recomp', `title-${titleId}.json`), JSON.stringify({ name: `Game ${titleId}`, marketName: '' }));
  for (const id of ids) write(path.join(process.env.AW_USER_DATA, 'icon_cache', 'x360recomp', titleId, `${id}.png`), 'png');
  cacheArt(titleId);
}

const ctxFor = (sent) => ({
  options: { achievement: { lang: 'english' }, notification: { notify: true }, notification_transport: {}, notification_toast: {} },
  notify: async (event) => sent.push(event),
});

test('a known port waits for its list from the nearest folder that exists, then toasts its first unlock', async () => {
  const docs = path.join(temp, 'PendingDocuments');
  fs.mkdirSync(docs, { recursive: true });
  const file = path.join(docs, 'pend_game', 'achievements', '33333333.toml');
  cacheTitle('33333333', [1, 2]);
  const waiting = { appid: 'x360-33333333', data: { type: 'x360recomp', format: 'toml', titleId: '33333333', file, folder: 'pend_game', pending: true, pendingRoot: docs } };
  const sent = [];
  try {
    await watcher._internal.rediscover(ctxFor(sent), () => [waiting], { full: true });
    const [spec] = watcher._internal.watchSpecs(waiting);
    assert.equal(spec.dir, docs, 'the folder that exists, not the missing one');
    assert.equal(spec.waitingFor, path.dirname(file));
    assert.equal(watcher._internal.watched.get('x360-33333333').waiting, true);
    assert.equal(sent.length, 0);

    const filetime = (unix) => String((BigInt(unix) + 11644473600n) * 10000000n);
    write(file, `[unlocked.1]\nfiletime = ${filetime(1600000000)}\n\n[unlocked.2]\nfiletime = ${filetime(Math.floor(Date.now() / 1000) - 30)}\n`);
    // Even the Documents-only pass replaces a title still waiting for its list.
    await watcher._internal.rediscover(ctxFor(sent), () => [{ ...waiting, data: { ...waiting.data, pending: false } }]);
    assert.deepEqual(sent.map((event) => event.achievementDisplayName), ['Name 2'], 'the first unlock toasts, an imported old one does not');
    assert.equal(watcher._internal.watched.get('x360-33333333').waiting, false);
  } finally {
    watcher.stop();
  }
});

test("re:Blue's profiles are watched together, and resetting one keeps the others' unlocks", async () => {
  const titleId = '4D5307DF';
  const profiles = path.join(temp, 'reBlue', 'profiles');
  const mine = write(path.join(profiles, 'default', 'achievements', `${titleId}.toml`), toml([1]));
  const alice = write(path.join(profiles, 'alice', 'achievements', `${titleId}.toml`), toml([2]));
  cacheTitle(titleId, [1, 2, 3]);
  const record = { appid: `x360-${titleId}`, data: { type: 'x360recomp', format: 'toml', titleId, file: mine, profileFiles: [mine, alice], folder: 'reBlue' } };
  assert.deepEqual(
    watcher._internal.watchSpecs(record).map((spec) => spec.dir),
    [path.dirname(mine), path.dirname(alice)]
  );
  const sent = [];
  const ctx = ctxFor(sent);
  await handleChange(record, '', ctx);
  fs.writeFileSync(alice, toml([2, 3]));
  await handleChange(record, alice, ctx);
  assert.deepEqual(sent.map((event) => event.achievementDisplayName), ['Name 3']);

  fs.rmSync(mine);
  await handleChange(record, mine, ctx);
  fs.writeFileSync(mine, toml([1]));
  await handleChange(record, mine, ctx);
  assert.deepEqual(sent.map((event) => event.achievementDisplayName), ['Name 3', 'Name 1'], 'only the reset profile starts over');
});

test('an earned-ini list toasts its new unlock, and a profile that appears later is watched', async () => {
  const titleId = '4D5307FA';
  const root = path.join(temp, 'LostOdyssey');
  const header = '# Achievements earned: id=unix time\n';
  const main = write(path.join(root, 'profile', 'achievements.ini'), `${header}1=1600000000\n`);
  cacheTitle(titleId, [1, 2, 3]);
  const record = (profileFiles) => ({ appid: `x360-${titleId}`, data: { type: 'x360recomp', format: 'ini-earned', titleId, file: main, profileFiles, folder: 'LostOdyssey', pendingRoot: root } });
  const sent = [];
  try {
    await watcher._internal.rediscover(ctxFor(sent), () => [record([main])], { full: true });
    const before = watcher._internal.watched.get(`x360-${titleId}`).key;
    const alice = write(path.join(root, 'profiles', 'alice', 'achievements.ini'), `${header}2=${Math.floor(Date.now() / 1000) - 20}\n`);
    await watcher._internal.rediscover(ctxFor(sent), () => [record([main, alice])], { full: true });
    assert.notEqual(watcher._internal.watched.get(`x360-${titleId}`).key, before, 'the new profile folder is watched');
    assert.deepEqual(sent.map((event) => event.achievementDisplayName), ['Name 2'], 'its recent unlock toasts, the old one does not');
  } finally {
    watcher.stop();
  }
});

test("an Enhanced Edition's first unlock toasts from the storage folder the game has just made", async () => {
  const titleId = '4B4E081F';
  const root = path.join(temp, 'NeverDead');
  fs.mkdirSync(root, { recursive: true });
  const file = path.join(root, 'storage', 'achievements.txt');
  cacheTitle(titleId, [6, 7]);
  const record = { appid: `x360-${titleId}`, data: { type: 'x360recomp', format: 'txt-dated', titleId, file, folder: 'NeverDead', pendingRoot: root } };
  const sent = [];
  try {
    await watcher._internal.rediscover(ctxFor(sent), () => [record], { full: true });
    assert.equal(watcher._internal.wakesDiscovery(path.join(temp, 'Other', 'storage', 'achievements.txt')), true);
    const now = new Date();
    const two = (value) => String(value).padStart(2, '0');
    write(file, `6 ${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())} ${two(now.getHours())}:${two(now.getMinutes())}\r\n`);
    await handleChange(record, file, ctxFor(sent));
    assert.deepEqual(sent.map((event) => event.achievementDisplayName), ['Name 6']);
  } finally {
    watcher.stop();
  }
});

test('a profile copied in later joins the baseline with its old unlocks, only a recent one toasts', async () => {
  const titleId = '4D5307FB';
  const root = path.join(temp, 'CopiedProfile');
  const header = '# Achievements earned: id=unix time\n';
  const main = write(path.join(root, 'profile', 'achievements.ini'), `${header}1=1600000000\n`);
  cacheTitle(titleId, [1, 2, 3, 4]);
  const record = (profileFiles) => ({ appid: `x360-${titleId}`, data: { type: 'x360recomp', format: 'ini-earned', titleId, file: main, profileFiles, folder: 'CopiedProfile', pendingRoot: root } });
  const sent = [];
  try {
    await watcher._internal.rediscover(ctxFor(sent), () => [record([main])], { full: true });
    const recent = Math.floor(Date.now() / 1000) - 20;
    const alice = write(path.join(root, 'profiles', 'alice', 'achievements.ini'), `${header}2=1600000000\n3=1600000100\n4=${recent}\n`);
    await watcher._internal.rediscover(ctxFor(sent), () => [record([main, alice])], { full: true });
    assert.deepEqual(sent.map((event) => event.achievementDisplayName), ['Name 4'], 'unlocks from 2020 are not news');
  } finally {
    watcher.stop();
  }
});

test('a change inside a list already watched, or to a file never read, does not wake discovery', async () => {
  const { wakesDiscovery } = watcher._internal;
  const file = write(path.join(temp, 'Wake', 'achievements', '44444444.toml'), toml([1]));
  cacheTitle('44444444', [1]);
  const record = { appid: 'x360-44444444', data: { type: 'x360recomp', format: 'toml', titleId: '44444444', file, folder: 'Wake' } };
  try {
    await watcher._internal.rediscover(ctxFor([]), () => [record], { full: true });
    assert.equal(wakesDiscovery(file), false, 'its own watcher handles it');
    assert.equal(wakesDiscovery(path.join(temp, 'Wake', 'achievements', 'progress.dat')), false, 'not a list');
    assert.equal(wakesDiscovery(path.join(temp, 'Other', 'achievements', '55555555.toml')), true, 'a new list elsewhere');
  } finally {
    watcher.stop();
  }
});

test('the folders followed for new games are told apart the way the platform compares paths', (t) => {
  const realPlatform = Object.getOwnPropertyDescriptor(process, 'platform');
  t.after(() => Object.defineProperty(process, 'platform', realPlatform));
  const upper = path.join(temp, 'CaseRoot');
  const lower = path.join(temp, 'caseroot');
  fs.mkdirSync(upper, { recursive: true });
  fs.mkdirSync(lower, { recursive: true });
  const config = write(path.join(temp, 'caseroots.db'), JSON.stringify([upper, lower]));
  Object.defineProperty(process, 'platform', { value: 'linux' });
  assert.equal(watcher._internal.watchRoots(config).length, 2, 'Linux keeps Game and game apart');
  Object.defineProperty(process, 'platform', { value: 'win32' });
  assert.equal(watcher._internal.watchRoots(config).length, 1, 'Windows does not');
});

// XEXRecomp's hdd\achievements.bin (#270): u32 id, four unused bytes, u64 unix seconds per unlock.
function xexRecords(list) {
  const buffer = Buffer.alloc(list.length * 16);
  list.forEach(([id, seconds], index) => {
    buffer.writeUInt32LE(id, index * 16);
    buffer.writeBigUInt64LE(BigInt(seconds), index * 16 + 8);
  });
  return buffer;
}

test('an XEXRecomp game is found in a user folder and a record appended to its file toasts', async () => {
  const titleId = '545107D1';
  const game = path.join(temp, 'XexLibrary', 'SaintsRow');
  write(path.join(game, 'SaintsRow.exe'), 'MZ');
  write(path.join(game, 'hdd', 'hdd', 'Content', 'E000000000000001', titleId, '00000001', 'Save', 'game.dat'), 'save');
  const file = write(path.join(game, 'hdd', 'achievements.bin'), xexRecords([[37, 1796655472]]));
  const config = write(path.join(temp, 'xex-userdir.db'), JSON.stringify([{ path: path.join(temp, 'XexLibrary'), enabled: true }]));
  cacheTitle(titleId, [37, 38, 39]);

  const [record] = discover(config, []);
  assert.equal(record.appid, `x360-${titleId}`);
  assert.equal(watchSpec(record).dir, path.join(game, 'hdd'));
  assert.ok(watchSpec(record).matches('achievements.bin'));
  assert.ok(watcher._internal.wakesDiscovery(path.join(temp, 'Elsewhere', 'Game', 'hdd', 'achievements.bin')), 'a first unlock elsewhere wakes discovery');

  const sent = [];
  await handleChange(record, '', ctxFor(sent));
  assert.equal(sent.length, 0, 'the first sight only records the baseline');

  fs.writeFileSync(file, xexRecords([[37, 1796655472], [38, 1796659072], [4242, 1796659072]]));
  await handleChange(record, file, ctxFor(sent));
  assert.deepEqual(
    sent.map((event) => [event.achievementDisplayName, event.time]),
    [['Name 38', 1796659072]],
    'the new record toasts at its own time, an id the list lacks does not'
  );

  // The runtime truncates the file before writing it again: that moment is not a reset.
  fs.writeFileSync(file, Buffer.alloc(0));
  const transient = handleChange(record, file, ctxFor(sent));
  setTimeout(() => fs.writeFileSync(file, xexRecords([[37, 1796655472], [38, 1796659072], [39, 1796660000]])), 20);
  await transient;
  assert.deepEqual(sent.map((event) => event.achievementDisplayName), ['Name 38', 'Name 39'], 'only the unlock written after the truncation toasts');

  // An in-game reset leaves the file empty for good: earning one again toasts again.
  fs.writeFileSync(file, Buffer.alloc(0));
  await handleChange(record, file, ctxFor(sent));
  fs.writeFileSync(file, xexRecords([[37, 1796670000]]));
  await handleChange(record, file, ctxFor(sent));
  assert.equal(sent.at(-1).achievementDisplayName, 'Name 37');
  assert.equal(sent.length, 3);
});

test('an XEXRecomp game booted before its first unlock is watched, and the file it then creates toasts', async (t) => {
  const titleId = '4E4D07FC';
  const game = path.join(temp, 'XexBooted', 'tekken6-xexrecomp');
  write(path.join(game, 'tekken6.exe'), 'MZ');
  for (const folder of ['hdd', 'cache0', 'cache1']) fs.mkdirSync(path.join(game, 'hdd', folder), { recursive: true });
  write(path.join(game, 'hdd', 'hdd', 'Content', 'E000000000000001', titleId, '00000001', 'Save', 'game.dat'), 'save');
  const config = write(path.join(temp, 'xex-booted.db'), JSON.stringify([{ path: path.join(temp, 'XexBooted'), enabled: true }]));
  cacheTitle(titleId, [1, 2, 3]);
  t.after(() => watcher.stop());

  const [record] = discover(config, []);
  assert.equal(record.appid, `x360-${titleId}`);
  assert.equal(record.data.pending, true);
  const sent = [];
  await watcher._internal.rediscover(ctxFor(sent), () => [record], { full: true });
  assert.equal(watchSpec(record).dir, path.join(game, 'hdd'), 'its data folder is watched for the file');
  assert.equal(sent.length, 0);

  const now = Math.floor(Date.now() / 1000);
  write(record.data.file, xexRecords([[2, now]]));
  for (let waited = 0; sent.length === 0 && waited < 10000; waited += 100) await new Promise((resolve) => setTimeout(resolve, 100));
  assert.deepEqual(sent.map((event) => [event.achievementDisplayName, event.time]), [['Name 2', now]], 'the first unlock toasts live');
});

test('a list created after startup toasts its recent unlocks, not the old ones', async () => {
  const titleId = '4E4D07FD';
  const file = write(path.join(temp, 'LateList', 'hdd', 'achievements.bin'), xexRecords([[1, 1600000000], [3, Math.floor(Date.now() / 1000) - 30]]));
  cacheTitle(titleId, [1, 2, 3]);
  const sent = [];
  await handleChange({ appid: `x360-${titleId}`, data: { type: 'x360recomp', format: 'xexrecomp', titleId, file, folder: 'LateList' } }, file, ctxFor(sent));
  assert.deepEqual(sent.map((event) => event.achievementDisplayName), ['Name 3']);
});

test('a ReXGlue game with only its .info is watched, and the unlock file it then writes toasts once', async (t) => {
  const titleId = '45410830';
  const docs = path.join(temp, 'RexDocs');
  const achievements = path.join(docs, 'rockband1', 'achievements');
  write(path.join(achievements, `${titleId}.info`), '[achievement.1]\n');
  write(path.join(achievements, titleId, '1.png'), 'png');
  cacheTitle(titleId, [1, 2, 3]);
  t.after(() => watcher.stop());

  const [record] = discover(write(path.join(temp, 'rex-none.db'), '[]'), [docs]);
  assert.equal(record.appid, `x360-${titleId}`);
  assert.equal(record.data.pending, true);
  const sent = [];
  await watcher._internal.rediscover(ctxFor(sent), () => [record], { full: true });
  assert.equal(watchSpec(record).dir, achievements, 'its folder is watched for the unlock file');
  assert.equal(sent.length, 0, 'a game with no unlock toasts nothing');

  const now = Math.floor(Date.now() / 1000);
  write(path.join(achievements, `${titleId}.toml`), `[unlocked.2]\nfiletime = ${(BigInt(now) + 11644473600n) * 10000000n}\n`);
  for (let waited = 0; sent.length === 0 && waited < 10000; waited += 100) await new Promise((resolve) => setTimeout(resolve, 100));
  assert.deepEqual(sent.map((event) => event.achievementDisplayName), ['Name 2']);
  await new Promise((resolve) => setTimeout(resolve, 150));
  assert.equal(sent.length, 1, 'no duplicate');
  assert.ok(watcher._internal.LIST_PATH_RE.test(path.join(achievements, `${titleId}.info`)), 'a new .info wakes discovery');
});

test('a ReXGlue game with only its launcher catalog is watched, and its first unlock toasts once with the catalog name', async (t) => {
  const titleId = '454108D8';
  const docs = path.join(temp, 'RexCatalogDocs');
  const game = path.join(docs, 'ao40recomp');
  const row = (...cells) => cells.join('\t');
  write(
    path.join(game, 'cache', 'achievements', 'catalog.tsv'),
    [
      '# Army of Two: The 40th Day achievements, written by the game for a launcher',
      row('A', '8', '5', '5', '14', '1'),
      row('A', '21', '0', '5', '37', '0'),
      row('T', '8', 'en', 'Fancy Meeting You Here', 'Invite a friend', 'Continue playing to unlock this secret achievement.'),
      row('T', '21', 'en', 'Heavy Hitter', 'Finish a chapter', ''),
    ].join('\n')
  );
  write(path.join(game, titleId, 'profile', 'User', '63E83FFD'), 'blob');
  cacheArt(titleId);
  t.after(() => watcher.stop());

  const [record] = discover(write(path.join(temp, 'rex-catalog-none.db'), '[]'), [docs]);
  assert.equal(record.appid, `x360-${titleId}`);
  assert.equal(record.data.pending, true);
  const sent = [];
  await watcher._internal.rediscover(ctxFor(sent), () => [record], { full: true });
  const [waiting] = watcher._internal.watchSpecs(record);
  assert.deepEqual([waiting.dir, waiting.waitingFor], [game, path.join(game, 'achievements')], 'the game folder is watched for the achievements folder to appear');
  assert.equal(sent.length, 0);

  const now = Math.floor(Date.now() / 1000);
  write(path.join(game, 'achievements', `${titleId}.toml`), `[unlocked.8]\nfiletime = ${(BigInt(now) + 11644473600n) * 10000000n}\n`);
  // The Documents pass that sees the new file replaces the waiting entry, as the periodic one does.
  await watcher._internal.rediscover(ctxFor(sent), () => discover(write(path.join(temp, 'rex-catalog-none.db'), '[]'), [docs]));
  for (let waited = 0; sent.length === 0 && waited < 10000; waited += 100) await new Promise((resolve) => setTimeout(resolve, 100));
  assert.deepEqual(sent.map((event) => event.achievementDisplayName), ['Fancy Meeting You Here']);
  await new Promise((resolve) => setTimeout(resolve, 150));
  assert.equal(sent.length, 1, 'no duplicate');
  assert.ok(watcher._internal.LIST_PATH_RE.test(path.join(game, 'cache', 'achievements', 'catalog.tsv')), 'a new catalog wakes discovery');
});

test('an unlock file that already holds old unlocks on first sight toasts none of them', async () => {
  const titleId = '45410831';
  const file = write(path.join(temp, 'RexOld', 'achievements', `${titleId}.toml`),`[unlocked.1]\nfiletime = ${FILETIME}\n`);
  cacheTitle(titleId, [1, 2]);
  const sent = [];
  await handleChange({ appid: `x360-${titleId}`, data: { type: 'x360recomp', format: 'toml', titleId, file, folder: 'RexOld' } }, file, ctxFor(sent));
  assert.equal(sent.length, 0);
});

test('a COGBox game is watched in each profile folder, and a profile not made yet from the game folder', () => {
  const root = path.join(temp, 'Collections', 'COGBox');
  write(path.join(root, 'CogBox.exe'), Buffer.concat([Buffer.from('MZ'), Buffer.alloc(62)]));
  write(path.join(root, 'Gears2', 'port-tu6', 'gow2.exe'), Buffer.concat([Buffer.from('MZ'), Buffer.alloc(62)]));
  write(path.join(root, 'Gears2', 'user-p2', 'achievements', '4D53082D.toml'), toml([1]));
  const config = write(path.join(temp, 'userdir-cogbox.db'), JSON.stringify([{ path: path.join(temp, 'Collections'), enabled: true }]));

  const [target] = discover(config, []);
  assert.equal(target.appid, 'x360-4D53082D');
  const specs = watcher._internal.watchSpecs(target);
  assert.deepEqual(specs.map((spec) => spec.waitingFor || spec.dir).sort(), [
    path.join(root, 'Gears2', 'user', 'achievements'),
    path.join(root, 'Gears2', 'user-p2', 'achievements'),
  ].sort());
  assert.equal(specs.find((spec) => spec.waitingFor).dir, path.join(root, 'Gears2'));
});
