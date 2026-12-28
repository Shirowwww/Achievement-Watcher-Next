'use strict';

// The EA account import, against a stand-in for EA's GraphQL service: what it asks, which games it
// keeps, and how the kept games join the EA app's log reader as one record per game.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ea = require(path.join(__dirname, '..', '..', 'app', 'parser', 'ea.js'));
const eaAccount = require(path.join(__dirname, '..', '..', 'app', 'parser', 'eaAccount.js'));

const JEDI_SET = '75158_196485_50844';
const DEAD_SPACE_SET = '50563_198402_50844';
const UNPLAYED_SET = '11111_222333_50844';
const PSD = '1000987654321';

function tempProfile(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-ea-account-'));
  t.after(() => {
    ea.setUserDataPath(null);
    fs.rmSync(root, { recursive: true, force: true });
  });
  const userData = path.join(root, 'userData');
  const logs = path.join(root, 'Electronic Arts', 'EA Desktop', 'Logs');
  fs.mkdirSync(userData, { recursive: true });
  fs.mkdirSync(logs, { recursive: true });
  ea.setUserDataPath(userData);
  return { userData, logs };
}

const gameFolders = (userData) =>
  fs.readdirSync(path.join(userData, 'steam_cache', 'ea'), { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();

const OWNED_PAGES = [
  {
    next: 'page2',
    items: [
      { originOfferId: 'Origin.OFR.50.0003527', product: { name: 'STAR WARS Jedi: Fallen Order', gameSlug: 'star-wars-jedi-fallen-order', baseItem: { gameType: 'BASE_GAME', title: 'STAR WARS Jedi: Fallen Order™' } } },
      { originOfferId: 'Origin.OFR.50.0003532', product: { name: 'STAR WARS Jedi: Fallen Order Deluxe', gameSlug: 'star-wars-jedi-fallen-order', baseItem: { gameType: 'BASE_GAME' } } },
      { originOfferId: 'Origin.OFR.50.0000001', product: { name: 'Some DLC', gameSlug: 'dlc', baseItem: { gameType: 'EXTRA_CONTENT' } } },
    ],
  },
  {
    next: null,
    items: [
      { originOfferId: 'Origin.OFR.50.0004532', product: { name: 'Dead Space', gameSlug: 'dead-space', baseItem: { gameType: 'BASE_GAME', title: 'Dead Space™\n' } } },
      { originOfferId: 'Origin.OFR.50.0009999', product: { name: 'Never Played', gameSlug: 'never-played', baseItem: { gameType: 'BASE_GAME' } } },
      { originOfferId: 'OFB-EAST:109552299', product: { name: 'The Sims 4', gameSlug: 'the-sims-4', baseItem: { gameType: 'BASE_GAME' } } },
    ],
  },
];

const OFFERS = {
  'Origin.OFR.50.0003527': { primaryMasterTitleId: '196485', achievementSetOverride: JEDI_SET, displayName: 'STAR WARS Jedi: Fallen Order™' },
  'Origin.OFR.50.0003532': { primaryMasterTitleId: '196485', achievementSetOverride: JEDI_SET, displayName: 'STAR WARS Jedi: Fallen Order™ Deluxe Edition' },
  'Origin.OFR.50.0004532': { primaryMasterTitleId: '198402', achievementSetOverride: DEAD_SPACE_SET, displayName: 'Dead Space™' },
  'Origin.OFR.50.0009999': { primaryMasterTitleId: '222333', achievementSetOverride: UNPLAYED_SET, displayName: 'Never Played' },
  'OFB-EAST:109552299': { primaryMasterTitleId: '55482', achievementSetOverride: '', displayName: 'The Sims™ 4' },
};

const SETS = {
  [JEDI_SET]: [
    { id: '1', name: 'Jedi One', description: 'First', howTo: '', awardCount: 1, date: '2026-01-02T03:04:05.000Z', isHidden: false },
    { id: '2', name: 'Jedi Two', description: 'Second', howTo: '', awardCount: 0, date: '2026-11-29T00:00:00.000Z', isHidden: true },
  ],
  [DEAD_SPACE_SET]: [
    { id: `${DEAD_SPACE_SET}-1`, cacheKey: `${DEAD_SPACE_SET}-1`, name: 'Welcome Aboard', description: '', howTo: 'Board the Ishimura', awardCount: 1, date: '2026-11-20T20:00:00.000Z' },
    { id: `${DEAD_SPACE_SET}-2`, cacheKey: `${DEAD_SPACE_SET}-2`, name: 'Lights Out', description: 'Restore power', awardCount: 0, date: '2026-11-29T00:00:00.000Z' },
  ],
  [UNPLAYED_SET]: [{ id: '1', name: 'Nope', awardCount: 0, date: '2026-11-29T00:00:00.000Z' }],
};

// The GraphQL stand-in: one answer per query, picked by the field the query asks for.
function fakeEa({ fail = {}, sets = SETS, recent = { 'dead-space': 3600, 'the-sims-4': 600 } } = {}) {
  const calls = [];
  const gql = async (query, variables = {}) => {
    const kind = /ownedGameProducts/.test(query) ? 'owned' : /legacyOffers/.test(query) ? 'offers' : /recentGames/.test(query) ? 'recent' : /achievementSetIds/.test(query) ? 'sets' : /achievements\(/.test(query) ? 'offer-sets' : 'other';
    calls.push({ kind, variables });
    if (fail[kind]) return { ok: false, error: fail[kind] };
    if (kind === 'owned') {
      const page = variables.next === 'page2' ? OWNED_PAGES[1] : OWNED_PAGES[0];
      return { ok: true, data: { me: { ownedGameProducts: page } } };
    }
    if (kind === 'offers') return { ok: true, data: { legacyOffers: variables.offerIds.filter((id) => OFFERS[id]).map((id) => ({ offerId: id, ...OFFERS[id] })) } };
    if (kind === 'recent') return { ok: true, data: { me: { recentGames: { items: variables.gameSlugs.filter((s) => recent[s]).map((s) => ({ gameSlug: s, totalPlayTimeSeconds: recent[s], lastSessionEndDate: '2026-11-20T21:00:00.000Z' })) } } } };
    if (kind === 'sets') return { ok: true, data: { achievements: variables.achievementSetIds.filter((id) => sets[id]).map((id) => ({ id, achievements: sets[id] })) } };
    if (kind === 'offer-sets') return { ok: true, data: { achievements: [] } };
    return { ok: false, error: 'ea-refused' };
  };
  return { gql, calls };
}

test('an achievement key is the number the EA app logs, whatever form EA answers it in', () => {
  assert.equal(eaAccount.achievementKey({ id: '7' }, JEDI_SET), '7');
  assert.equal(eaAccount.achievementKey({ id: `${JEDI_SET}-12` }, JEDI_SET), '12');
  assert.equal(eaAccount.achievementKey({ id: 'opaque', cacheKey: `achieve:${JEDI_SET}-3` }, JEDI_SET), '3');
  assert.equal(eaAccount.achievementKey({ id: 'opaque' }, JEDI_SET), 'opaque');
  assert.equal(eaAccount.achievementKey({ id: '../../x' }, JEDI_SET), '');
  assert.equal(eaAccount.achievementKey({}, JEDI_SET), '');
});

test('the account import keeps the played or unlocked games, one per master title', async (t) => {
  const { userData } = tempProfile(t);
  const { gql, calls } = fakeEa();
  const progress = [];
  const result = await eaAccount.importLibrary({ gql, playerPsd: PSD, lang: 'french', now: () => 1_000, onProgress: (p) => progress.push(p) });

  assert.deepEqual(result, { owned: 5, games: 2, created: 2, updated: 0 });
  assert.deepEqual(gameFolders(userData), ['196485', '198402']);
  // Both pages of the library, one set request for every set, the player and locale passed along.
  assert.equal(calls.filter((c) => c.kind === 'owned').length, 2);
  const setCall = calls.find((c) => c.kind === 'sets');
  assert.deepEqual(setCall.variables.achievementSetIds.sort(), [DEAD_SPACE_SET, JEDI_SET, UNPLAYED_SET].sort());
  assert.equal(setCall.variables.playerPsd, PSD);
  assert.equal(setCall.variables.locale, 'fr-fr');
  // A played game EA names no set for is asked by its offer.
  assert.deepEqual(calls.filter((c) => c.kind === 'offer-sets').map((c) => c.variables.offerId), ['OFB-EAST:109552299']);
  assert.ok(progress.length > 0);

  const deadSpace = ea.readAccountGame('198402');
  assert.equal(deadSpace.gameName, 'Dead Space™');
  assert.equal(deadSpace.achievementSet, DEAD_SPACE_SET);
  assert.equal(deadSpace.fetchedAt, 1_000);
  assert.deepEqual(
    deadSpace.achievements.map((a) => [a.id, a.name, a.imageId]),
    [
      ['1', 'Welcome Aboard', `${DEAD_SPACE_SET}-1`],
      ['2', 'Lights Out', `${DEAD_SPACE_SET}-2`],
    ]
  );
  // A locked achievement carries the time of the request as its date: only unlocks keep one.
  assert.deepEqual(deadSpace.unlocked, { 1: Date.parse('2026-11-20T20:00:00.000Z') });
});

test('a game imported from the account gets its own tile with names, icons, hidden flags and dates', async (t) => {
  const { logs } = tempProfile(t);
  await eaAccount.importLibrary({ gql: fakeEa().gql, playerPsd: PSD, lang: 'english' });

  const records = await ea.scan({ logsRoot: logs });
  const deadSpace = records.find((r) => r.appid === '198402');
  assert.ok(deadSpace, 'Dead Space has a record');
  assert.equal(deadSpace.name, 'Dead Space™');
  assert.equal(deadSpace.source, 'ea');

  const jedi = await ea.getGameData(records.find((r) => r.appid === '196485'));
  assert.equal(jedi.achievement.total, 2);
  assert.equal(jedi.achievement.list[1].hidden, 1);
  assert.equal(jedi.achievement.list[0].icon, `${ea.EA_ICON_BASE}/${JEDI_SET}-1-208.png`);

  const schema = await ea.getGameData(deadSpace);
  assert.equal(schema.achievement.list[0].description, 'Board the Ishimura');
  assert.deepEqual(await ea.getAchievements(deadSpace), { 1: { id: '1', earned: true, earned_time: Math.floor(Date.parse('2026-11-20T20:00:00.000Z') / 1000) } });
});

test('a game both logged and on the account is one record, with the unlocks of both', async (t) => {
  const { logs } = tempProfile(t);
  const logged = `<AchievementSet Name="${JEDI_SET}" GameName="Jedi from the log"><Achievement Id="2" Name="Jedi Two" Count="1" GrantDate="2026-03-01T10:00:00Z" ImageId="achieve:${JEDI_SET}-2"/><Achievement Id="1" Name="Jedi One" Count="0" ImageId="achieve:${JEDI_SET}-1"/></AchievementSet>`;
  fs.writeFileSync(path.join(logs, ea.EA_VERBOSE_LOG_NAME), `${logged}\n`);
  await eaAccount.importLibrary({ gql: fakeEa().gql, playerPsd: PSD, lang: 'english' });

  const records = (await ea.scan({ logsRoot: logs })).filter((r) => r.appid === '196485');
  assert.equal(records.length, 1);
  assert.equal(records[0].name, 'Jedi from the log');
  const unlocks = await ea.getAchievements(records[0]);
  assert.deepEqual(Object.keys(unlocks).sort(), ['1', '2']);
  assert.equal(unlocks[1].earned_time, Math.floor(Date.parse('2026-01-02T03:04:05.000Z') / 1000));
});

test('the live watcher reads the EA app log alone, so an account import raises no notification', async (t) => {
  const { logs } = tempProfile(t);
  await eaAccount.importLibrary({ gql: fakeEa().gql, playerPsd: PSD, lang: 'english' });
  assert.deepEqual(ea.readEaAchievementStates(logs), []);
});

test('importing again rewrites only what changed', async (t) => {
  tempProfile(t);
  await eaAccount.importLibrary({ gql: fakeEa().gql, playerPsd: PSD, lang: 'english', now: () => 1 });
  const again = await eaAccount.importLibrary({ gql: fakeEa().gql, playerPsd: PSD, lang: 'english', now: () => 2 });
  assert.deepEqual(again, { owned: 5, games: 2, created: 0, updated: 0 });

  const more = { ...SETS, [DEAD_SPACE_SET]: SETS[DEAD_SPACE_SET].map((a) => ({ ...a, awardCount: 1, date: '2026-11-21T00:00:00.000Z' })) };
  const changed = await eaAccount.importLibrary({ gql: fakeEa({ sets: more }).gql, playerPsd: PSD, lang: 'english', now: () => 3 });
  assert.deepEqual(changed, { owned: 5, games: 2, created: 0, updated: 1 });
  assert.equal(Object.keys(ea.readAccountGame('198402').unlocked).length, 2);
});

test('a refused or unreachable EA stops the import and keeps what was imported before', async (t) => {
  tempProfile(t);
  await eaAccount.importLibrary({ gql: fakeEa().gql, playerPsd: PSD, lang: 'english' });
  const before = JSON.stringify(ea.readAccountGame('198402'));

  await assert.rejects(eaAccount.importLibrary({ gql: fakeEa({ fail: { owned: 'ea-reconnect' } }).gql, playerPsd: PSD }), (err) => err.code === 'ea-reconnect');
  await assert.rejects(eaAccount.importLibrary({ gql: fakeEa({ fail: { sets: 'ea-unreachable' } }).gql, playerPsd: PSD }), (err) => err.code === 'ea-unreachable');
  assert.equal(JSON.stringify(ea.readAccountGame('198402')), before);
});

test('an import without the persona id is refused before anything is asked', async (t) => {
  tempProfile(t);
  const { gql, calls } = fakeEa();
  await assert.rejects(eaAccount.importLibrary({ gql, playerPsd: '' }), (err) => err.code === 'ea-not-connected');
  assert.equal(calls.length, 0);
});

test('set ids and master title ids that could leave the cache folder are dropped', async (t) => {
  const { userData } = tempProfile(t);
  const hostile = { '../../evil_1_2': [{ id: '1', name: 'x', awardCount: 1, date: '2026-01-01T00:00:00Z' }] };
  const gql = async (query, variables) => {
    if (/ownedGameProducts/.test(query)) return { ok: true, data: { me: { ownedGameProducts: { next: null, items: [{ originOfferId: 'Origin.OFR.50.1', product: { name: 'x', gameSlug: 'x', baseItem: { gameType: 'BASE_GAME' } } }] } } } };
    if (/legacyOffers/.test(query)) return { ok: true, data: { legacyOffers: [{ offerId: 'Origin.OFR.50.1', primaryMasterTitleId: '../1', achievementSetOverride: '../../evil_1_2' }] } };
    if (/recentGames/.test(query)) return { ok: true, data: { me: { recentGames: { items: [{ gameSlug: 'x', totalPlayTimeSeconds: 10 }] } } } };
    if (/achievementSetIds/.test(query)) return { ok: true, data: { achievements: variables.achievementSetIds.map((id) => ({ id, achievements: hostile[id] || [] })) } };
    return { ok: true, data: { achievements: [{ id: '../../evil_1_2', achievements: hostile['../../evil_1_2'] }] } };
  };
  const result = await eaAccount.importLibrary({ gql, playerPsd: PSD });
  assert.equal(result.games, 0);
  assert.deepEqual(gameFolders(userData), []);
});

test("another EA account never lists the first one's games", async (t) => {
  tempProfile(t);
  const record = { achievementSet: JEDI_SET, gameName: 'Jedi', offerId: '', achievements: [{ id: '1', name: 'First' }], unlocked: { 1: 1700000000000 } };
  ea.useAccount(PSD);
  ea.writeAccountGame('196485', record);
  const nothingOwned = async () => ({ me: { ownedGameProducts: { items: [] } } });
  await eaAccount.importLibrary({ gql: nothingOwned, playerPsd: '42' }).catch(() => {});
  assert.equal(ea.readAccountGame('196485'), null);
  ea.useAccount(PSD);
  assert.equal(ea.readAccountGame('196485').unlocked[1], 1700000000000);
});
