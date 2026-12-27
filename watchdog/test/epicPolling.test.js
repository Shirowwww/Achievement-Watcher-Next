'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createEpicPolling, epicNamespaceOf, readReply } = require('../util/epicPolling.js');
const { createEpicAccountRequest } = require('../util/epicAccountRequest.js');
const { XBOX_POLL_INTERVAL_MS, XBOX_EXIT_POLL_DELAY_MS } = require('../util/xboxPolling.js');
const { makeTempDir } = require('../../test/helpers/tempDir');

const START = 1_800_000_000;
const NAMESPACE = 'sugarfixture';
const ACCOUNT = '0123456789abcdef0123456789abcdef';
const iso = (seconds) => new Date(seconds * 1000).toISOString();

const SCHEMA = {
  productId: 'product-1',
  list: [
    { name: 'A', displayName: 'First goal', description: 'Score', icon: 'https://cdn.example/a.png', rarity: 4.2 },
    { name: 'B', displayName: 'Second goal', description: '', icon: '', rarity: 60 },
    { name: 'C', displayName: 'Extra', description: '', icon: '', rarity: null, category: 'DLC', dlc: true },
  ],
};

const reply = (unlocked) => ({
  ok: true,
  status: 200,
  json: {
    data: {
      PlayerProfile: {
        playerProfile: {
          productAchievements: {
            data: { playerAchievements: Object.entries(unlocked).map(([achievementName, at]) => ({ playerAchievement: { achievementName, unlocked: true, unlockDate: iso(at) } })) },
          },
        },
      },
    },
  },
});

// The real parser on a temporary folder, the app's answers given one by one by the test.
function bench(t, { answers, status = { connected: true, accountId: ACCOUNT }, game = {}, shownList = [], seen = () => false, schema = SCHEMA, enabled = true, ready } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const dir = makeTempDir('aw-epic-poll-');
  const parser = require('../../app/parser/epicOfficial.js');
  parser.setUserDataPath(dir);
  const sent = [];
  const announced = [];
  const recorded = [];
  const lines = [];
  const epic = { ...parser, scan: () => [], getSchemaByNamespace: async () => schema, noAchievementsSince: () => null };
  const polling = createEpicPolling({
    ready,
    epic,
    account: {
      status: async () => status,
      fetchJson: async (request) => {
        sent.push(request);
        const next = answers.length > 1 ? answers.shift() : answers[0];
        if (next instanceof Error) throw next;
        return next;
      },
    },
    lang: () => 'english',
    isEnabled: () => (typeof enabled === 'function' ? enabled() : enabled),
    shownListOf: async () => shownList,
    announcedLocally: async (appid, name) => seen(name),
    recordUnlock: async (appid, name) => recorded.push([appid, name]),
    artworkOf: () => ({ gameIcon: 'https://cdn.example/g.png' }),
    rarityOf: (percent) => ({ unlockRate: percent, rarityPercent: percent }),
    notify: async (payload) => announced.push(payload),
    log: { log: (line) => lines.push(line), warn: (line) => lines.push(line) },
    now: () => START,
  });
  const running = { appid: NAMESPACE, name: 'Fixture League', source: 'epic-official', exePath: '', ...game };
  const settle = async () => {
    for (let i = 0; i < 30; i += 1) await Promise.resolve();
  };
  const after = async (ms) => {
    t.mock.timers.tick(ms);
    await settle();
  };
  return { polling, running, sent, announced, recorded, lines, settle, after, dir };
}

test('an unlock earned while the game runs is announced once, with its own texts and icon', async (t) => {
  const b = bench(t, { answers: [reply({ B: START - 9000 }), reply({ B: START - 9000, A: START + 20 }), reply({ B: START - 9000, A: START + 20 })] });
  assert.equal(b.polling.start(b.running), true);
  await b.settle();
  assert.deepEqual(b.announced, [], 'what the account already had stays quiet');

  await b.after(XBOX_POLL_INTERVAL_MS);
  assert.equal(b.announced.length, 1);
  const [popup] = b.announced;
  assert.equal(popup.achievementName, 'A');
  assert.equal(popup.achievementDisplayName, 'First goal');
  assert.equal(popup.icon, 'https://cdn.example/a.png');
  assert.equal(popup.unlockRate, 4.2);
  assert.equal(popup.completion.unlocked, 2);
  assert.equal(popup.completion.total, 3);

  await b.after(XBOX_POLL_INTERVAL_MS);
  assert.equal(b.announced.length, 1);
  assert.equal(b.sent.length, 3);
  assert.equal(b.sent[0].authenticated, true);
  assert.deepEqual(b.sent[0].body.variables, { EpicAccountId: ACCOUNT, ProductId: 'product-1' });
  b.polling.stop();
});

test('the library reads the state the poll stored', async (t) => {
  const b = bench(t, { answers: [reply({ A: START - 50 })] });
  b.polling.start(b.running);
  await b.settle();
  const file = path.join(b.dir, 'steam_cache', 'epicOfficial', `player_${NAMESPACE}_${ACCOUNT}.json`);
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), { A: { earned: true, earned_time: START - 50 } });
  b.polling.stop();
});

test('the game closing gets one last poll, then nothing more', async (t) => {
  const b = bench(t, { answers: [reply({}), reply({ A: START + 5 })] });
  b.polling.start(b.running);
  await b.settle();
  b.polling.stop(b.running, { lastPoll: true });
  await b.after(XBOX_EXIT_POLL_DELAY_MS);
  assert.deepEqual(b.announced.map((p) => p.achievementName), ['A']);
  await b.after(XBOX_POLL_INTERVAL_MS * 4);
  assert.equal(b.sent.length, 2);
});

test('failures wait longer and announce nothing old once Epic answers again', async (t) => {
  const failure = { ok: false, error: 'fetch failed' };
  const b = bench(t, { answers: [failure, failure, reply({ B: START - 9000, A: START + 30 })] });
  b.polling.start(b.running);
  await b.settle();
  await b.after(XBOX_POLL_INTERVAL_MS);
  assert.equal(b.sent.length, 1, 'a failed poll is not repeated after 30 seconds');
  await b.after(XBOX_POLL_INTERVAL_MS);
  assert.equal(b.sent.length, 2);
  await b.after(XBOX_POLL_INTERVAL_MS * 4);
  assert.deepEqual(b.announced.map((p) => p.achievementName), ['A'], 'earned while Epic was away, and only that');
  b.polling.stop();
});

test('a rate limit is followed', async (t) => {
  const b = bench(t, { answers: [{ ok: false, status: 429, error: 'epic-http-429', retryAfterMs: 600000 }, reply({})] });
  b.polling.start(b.running);
  await b.settle();
  await b.after(590000);
  assert.equal(b.sent.length, 1);
  await b.after(10000);
  assert.equal(b.sent.length, 2);
  b.polling.stop();
});

test('no account, or a game without achievements, ends the poll without a request', async (t) => {
  for (const options of [{ status: { connected: false } }, { schema: { productId: '', list: [] } }]) {
    const b = bench(t, { answers: [reply({})], ...options });
    b.polling.start(b.running);
    await b.settle();
    await b.after(XBOX_POLL_INTERVAL_MS * 30);
    assert.equal(b.sent.length, 0);
    assert.equal(b.lines.filter((line) => /not followed live/.test(line)).length, 1);
    t.mock.timers.reset();
  }
});

test('a list Epic did not confirm is asked for again, not taken for a game without achievements', async (t) => {
  const b = bench(t, { answers: [reply({})], schema: { productId: '', unanswered: true, list: SCHEMA.list } });
  b.polling.start(b.running);
  await b.settle();
  assert.equal(b.lines.filter((line) => /not followed live/.test(line)).length, 0);
  b.polling.stop();
});

test('the source turned off is never asked', async (t) => {
  const b = bench(t, { answers: [reply({})], enabled: false });
  b.polling.start(b.running);
  await b.settle();
  await b.after(XBOX_POLL_INTERVAL_MS * 30);
  assert.equal(b.sent.length, 0);
});

test('a game already running waits for the settings, and an unlock earned meanwhile is announced', async (t) => {
  let options;
  let loaded;
  const b = bench(t, { answers: [reply({ A: START + 5 })], enabled: () => options.epic, ready: new Promise((resolve) => (loaded = resolve)) });
  b.polling.start(b.running);
  await b.settle();
  assert.equal(b.sent.length, 0);
  options = { epic: true };
  loaded();
  await b.settle();
  assert.deepEqual(b.announced.map((p) => p.achievementName), ['A']);
  b.polling.stop();
});

test('an unlock a watched save already announced is not repeated', async (t) => {
  const b = bench(t, { answers: [reply({}), reply({ A: START + 5, B: START + 6 })], seen: (name) => name === 'A' });
  b.polling.start(b.running);
  await b.settle();
  await b.after(XBOX_POLL_INTERVAL_MS);
  assert.deepEqual(b.announced.map((p) => p.achievementName), ['B']);
  b.polling.stop();
});

test('on the tile of another copy, the unlock takes the name that tile gives it', async (t) => {
  const shownList = [
    { name: 'ACH_1', displayName: 'First goal' },
    { name: 'ACH_2', displayName: 'Second goal' },
  ];
  const b = bench(t, { answers: [reply({}), reply({ A: START + 5, C: START + 6 })], shownList, game: { appid: '252950', source: 'epic-official' } });
  b.polling.start(b.running);
  await b.settle();
  await b.after(XBOX_POLL_INTERVAL_MS);
  assert.deepEqual(b.announced.map((p) => [p.appid, p.achievementName]), [['252950', 'ACH_1'], ['252950', 'epic_C']]);
  assert.deepEqual(b.recorded, [['252950', 'ACH_1'], ['252950', 'epic_C']]);
  b.polling.stop();
});

test('a running game is Epic by the folder Epic installed it in, whatever the tile', () => {
  const root = path.join(makeTempDir('aw-epic-where-'), 'rocketleague');
  const installs = () => [{ appid: 'Sugar', data: { namespace: 'Sugar', gameDir: root } }];
  assert.equal(epicNamespaceOf({ appid: '252950', source: 'Steam', exePath: path.join(root, 'Binaries', 'RocketLeague.exe') }, installs), 'Sugar');
  assert.equal(epicNamespaceOf({ appid: '252950', source: 'Steam', exePath: path.join(`${root}-copy`, 'RocketLeague.exe') }, installs), '');
  assert.equal(epicNamespaceOf({ appid: 'Sugar', source: 'epic-official', exePath: '' }, installs), 'Sugar');
  assert.equal(epicNamespaceOf({ appid: '252950', source: 'Steam', exePath: '' }, installs), '');
});

test('an older unlock a reply left out is stored but not announced later', () => {
  const late = readReply({}, { OLD: { earned: true, earned_time: START - 30 * 86400 }, UNDATED: { earned: true, earned_time: 0 } }, { startedAt: START, first: false });
  assert.deepEqual(late.newUnlocked, ['UNDATED']);
  assert.ok(late.snapshot.OLD.earned);
  assert.deepEqual(readReply({}, { UNDATED: { earned: true, earned_time: 0 } }, { startedAt: START, first: true }).newUnlocked, []);
});

test('each answer of the app reaches the question it belongs to, and silence is a failure', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const messages = [];
  const account = createEpicAccountRequest({ send: (message) => messages.push(message) > 0, timeoutMs: 1000 });
  const first = account.status();
  const second = account.fetchJson({ url: 'x' });
  account.answer({ id: messages[1].epicAccount.id, result: { ok: true } });
  account.answer({ id: messages[0].epicAccount.id, result: { connected: true } });
  assert.deepEqual(await Promise.all([first, second]), [{ connected: true }, { ok: true }]);

  const silent = assert.rejects(account.status(), /did not answer/);
  t.mock.timers.tick(1000);
  await silent;
  await assert.rejects(createEpicAccountRequest({ send: () => false }).status(), /cannot be reached/);
});
