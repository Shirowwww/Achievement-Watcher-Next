'use strict';

/*
  The ProtoAchievements watcher (#276) reads through the app's parser, so what is checked here is the
  wiring: the game is found from a Folders entry or Steam's install, what the ini holds at start says
  nothing, the mod's next write is announced once with the mod's date, a cut write changes nothing,
  and an ini that appears after the start is picked up.
*/
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-protowatch-'));
const realUserData = process.env.AW_USER_DATA;
process.env.AW_USER_DATA = path.join(temp, 'userData');

const protoWatch = require(path.join(__dirname, '..', 'console', 'protoachievementsWatch.js'));

const { discoverGame, handleChange, seedBaseline } = protoWatch._internal;
const FIXTURE = fs.readFileSync(path.join(__dirname, '..', '..', 'test', 'fixtures', 'protoachievements', 'ProtoAchievementsDisplay.ini'), 'utf8');
const userDirFile = path.join(process.env.AW_USER_DATA, 'cfg', 'userdir.db');
const library = path.join(temp, 'Games');
const root = path.join(library, 'Prototype');
const ini = path.join(root, 'ProtoAchievementsDisplay.ini');
const noSteam = () => [];

test.after(() => {
  protoWatch.stop();
  if (realUserData === undefined) delete process.env.AW_USER_DATA;
  else process.env.AW_USER_DATA = realUserData;
  fs.rmSync(temp, { recursive: true, force: true });
});

function context(sources = {}) {
  const sent = [];
  return {
    sent,
    options: {
      achievement: { lang: 'english' },
      achievement_source: sources,
      notification: { notify: true, rumble: false },
      notification_transport: { mode: 'toast', websocket: false, winRT: true, balloon: false },
      notification_toast: { customToastAudio: '0', groupToast: false },
    },
    notify: async (payload) => {
      sent.push(payload);
    },
  };
}

function write(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

const withUnlock = (text, id, at) => text.replace(`[${id}]\nunlocked=0\nunlocked_at=\n`, `[${id}]\nunlocked=1\nunlocked_at=${at}\n`);
const atLocal = (y, mo, d, h, mi, s) => Math.floor(new Date(y, mo - 1, d, h, mi, s).getTime() / 1000);

// The game in a Folders entry, its ini as the reporter sent it, no baseline and no pictures cached.
function scene({ ini: text = FIXTURE } = {}) {
  protoWatch.stop();
  fs.rmSync(process.env.AW_USER_DATA, { recursive: true, force: true });
  fs.rmSync(library, { recursive: true, force: true });
  write(path.join(root, 'prototypef.exe'), 'MZ');
  if (text !== null) write(ini, text);
  write(userDirFile, JSON.stringify([{ path: library, enabled: true, notify: true }]));
}

async function waitFor(condition, ms = 8000) {
  const end = Date.now() + ms;
  while (Date.now() < end && !condition()) await new Promise((resolve) => setTimeout(resolve, 50));
}

// No network in tests: every picture download fails, so a notification goes without one.
const realFetch = global.fetch;
test.beforeEach(() => {
  global.fetch = async () => {
    throw new Error('offline');
  };
});
test.afterEach(() => {
  global.fetch = realFetch;
});

test('the game is found from a Folders entry, and from Steam without one', () => {
  scene();
  assert.equal(path.resolve(discoverGame(userDirFile, noSteam).root), path.resolve(root));
  assert.equal(discoverGame(path.join(temp, 'absent.db'), noSteam), null);
  assert.equal(path.resolve(discoverGame(path.join(temp, 'absent.db'), () => [root]).root), path.resolve(root), "Steam's own install");
});

test('started with the ini on disk it stays silent, then announces the next unlock once, with the mod date', async () => {
  scene();
  const ctx = context();
  await protoWatch.start(ctx);
  try {
    await new Promise((resolve) => setTimeout(resolve, 300));
    assert.equal(ctx.sent.length, 0, 'THE_FIRST_THREAD was earned before the start');

    write(ini, withUnlock(FIXTURE, 'ERRAND_BOY', '2026-12-10 14:02:10 (slot-A.bin)'));
    await waitFor(() => ctx.sent.length > 0);
    assert.equal(ctx.sent.length, 1);
    const [payload] = ctx.sent;
    assert.equal(payload.achievementName, 'ERRAND_BOY');
    assert.equal(payload.achievementDisplayName, 'Errand Boy');
    assert.equal(payload.source, 'ProtoAchievements');
    assert.equal(payload.appid, 'protoachievements-10150');
    assert.equal(payload.steamappid, '10150', "the popup takes the Steam game's art");
    assert.equal(payload.time, atLocal(2026, 12, 10, 14, 2, 10));
    assert.deepEqual({ unlocked: payload.completion.unlocked, total: payload.completion.total }, { unlocked: 2, total: 41 });
  } finally {
    protoWatch.stop();
  }
});

test('a cut write announces nothing, and the next whole write only what is new', async () => {
  scene();
  const game = discoverGame(userDirFile, noSteam);
  const ctx = context();
  seedBaseline(game);
  await handleChange(game, ctx);
  assert.equal(ctx.sent.length, 0, 'the same file read again announces nothing');

  const next = withUnlock(FIXTURE, 'HOPE', '2026-12-10 15:00:00 (slot-A.bin)');
  write(ini, next.slice(0, next.indexOf('[HOPE]') + 20));
  await handleChange(game, ctx);
  assert.equal(ctx.sent.length, 0);

  write(ini, next);
  await handleChange(game, ctx);
  await handleChange(game, ctx);
  assert.deepEqual(
    ctx.sent.map((sent) => sent.achievementName),
    ['HOPE']
  );
});

test('an ini that appears after the start is watched: its first unlock is announced', async () => {
  scene({ ini: null });
  const ctx = context();
  await protoWatch.start(ctx);
  try {
    write(ini, FIXTURE.replace('unlocked=1', 'unlocked=0'));
    await new Promise((resolve) => setTimeout(resolve, 600));
    assert.equal(ctx.sent.length, 0, 'the mod writes its list first, all locked');
    write(ini, withUnlock(FIXTURE, 'GUNNING', '2026-12-10 16:00:00 (slot-A.bin)').replace('unlocked=1\nunlocked_at=2026-12-10 13:47:45', 'unlocked=0\nunlocked_at=2026-12-10 13:47:45'));
    await waitFor(() => ctx.sent.length > 0);
    assert.deepEqual(
      ctx.sent.map((sent) => sent.achievementName),
      ['GUNNING']
    );
  } finally {
    protoWatch.stop();
  }
});

test('the game-fix switch off starts nothing', async () => {
  scene();
  const ctx = context({ markerpatch: false });
  await protoWatch.start(ctx);
  write(ini, withUnlock(FIXTURE, 'ERRAND_BOY', ''));
  await new Promise((resolve) => setTimeout(resolve, 400));
  protoWatch.stop();
  assert.equal(ctx.sent.length, 0);
});
