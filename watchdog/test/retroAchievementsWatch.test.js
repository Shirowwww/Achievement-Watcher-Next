'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { sharedAppModulePath } = require('../util/sharedAppModule.js');
const watcher = require('../console/retroAchievementsWatch.js');
const { makeTempDir } = require('../../test/helpers/tempDir');

const ra = require(sharedAppModulePath('parser/retroAchievements.js'));
const { findEmulator, handleGame, seen } = watcher._internal;

const GAME = {
  ID: 1,
  Title: 'Sonic the Hedgehog',
  ConsoleName: 'Mega Drive',
  NumDistinctPlayers: 200,
  Achievements: {
    9: { ID: 9, NumAwarded: 150, Title: 'That Was Easy', BadgeName: '1', DisplayOrder: 1, DateEarned: '2016-03-12 17:47:29' },
    11: { ID: 11, NumAwarded: 2, Title: 'Rare', BadgeName: '2', DisplayOrder: 2 },
  },
};

function unlock(achievementId, extra = {}) {
  return { gameId: '1', achievementId, title: `Achievement ${achievementId}`, description: '', points: 5, hardcore: false, icon: '', gameIcon: '', gameName: 'Sonic the Hedgehog (Mega Drive)', time: 1700000000, ...extra };
}

function context() {
  const sent = [];
  const reported = [];
  return {
    sent,
    reported,
    reportUnlock: (game, name) => reported.push(`${game.appid}:${name}`),
    options: {
      achievement: { lang: 'english' },
      notification: { notify: true, rumble: false },
      notification_transport: { mode: 'toast', websocket: false, winRT: true, balloon: false },
      notification_toast: { customToastAudio: '1', groupToast: false },
      notification_advanced: { iconPrefetch: true },
    },
    getToastID: () => 'test',
    notify: async (message) => {
      sent.push(message);
    },
  };
}

function freshUserData() {
  const dir = makeTempDir('aw-ra-watch-');
  ra.setUserDataPath(dir);
  seen.clear();
  return dir;
}

test('only an emulator that reports to RetroAchievements starts the polling', () => {
  for (const name of ['retroarch.exe', 'RetroArch.exe', 'duckstation-qt-x64-ReleaseLTCG.exe', 'pcsx2-qt.exe', 'PPSSPPWindows64.exe', 'EmuHawk.exe', 'RALibretro.exe', 'Dolphin.exe']) {
    assert.equal(findEmulator([{ process: 'explorer.exe' }, { process: name }]), name, name);
  }
  for (const name of ['explorer.exe', 'steam.exe', 'retroarch.exe.bak', 'dolphin-tool.exe', 'xenia.exe']) {
    assert.equal(findEmulator([{ process: name }]), '', name);
  }
});

test('every emulator on the RetroAchievements support list is known by name', () => {
  const names = [
    'RANes.exe', 'RAVBA.exe', 'RAVBA-M.exe', 'RASnes9x.exe', 'RAMeka.exe', 'RAQUASI88.exe', 'RAppleWin.exe', 'RAP64.exe',
    'RAProject64.exe', 'RAGens.exe', 'Project64.exe', 'WinArcadia.exe', 'SkyEmu.exe', 'melonDS.exe', 'flycast.exe',
    'PPSSPPWindows.exe', 'pcsx2-qtx64-avx2.exe', 'xbsx2.exe', 'DolphinQt.exe', 'retroarch_debug.exe', 'linkboy.exe',
  ];
  for (const name of names) assert.equal(findEmulator([{ process: name }], () => false), name, name);
  assert.equal(findEmulator([{ process: 'DolphinMemoryEngine.exe' }], () => false), '');
});

test('a native Linux emulator is known by its binary name, KDE Dolphin and the Dolphin tools are not', () => {
  const names = ['retroarch', 'dolphin-emu', 'dolphin-emu-nogui', 'pcsx2-qt', 'duckstation-qt', 'PPSSPPSDL', 'PPSSPPQt', 'melonDS', 'flycast', 'SkyEmu'];
  for (const name of names) assert.equal(findEmulator([{ process: 'bash' }, { process: name }], () => false), name, name);
  for (const name of ['dolphin', 'dolphin-tool', 'dolphin-memory-engine', 'retroarch.exe.bak', 'xenia', 'bash']) {
    assert.equal(findEmulator([{ process: name }], () => false), '', name);
  }
});

test('an emulator with an unknown name is found by the RA toolkit dll beside it', () => {
  const processes = [{ process: 'explorer.exe', pid: 10 }, { process: 'MyFork.exe', pid: 20 }];
  assert.equal(findEmulator(processes, (entry) => entry.pid === 20), 'MyFork.exe');
  assert.equal(findEmulator(processes, () => false), '');
});

// A tick loop with the process list, the account and the clock stubbed; returns how many polls ran.
async function runTicks(t, steps) {
  const fs = require('fs');
  const path = require('path');
  const { tick } = watcher._internal;
  const tasklist = require('../util/tasklist.js');
  const originals = { list: tasklist.list, getProcessPath: tasklist.getProcessPath, loadAuth: ra.loadAuth, fetch: ra.fetchRecentUnlocks, now: Date.now };
  const dir = freshUserData();
  const exe = path.join(dir, 'games', 'MGS Twin Snakes', 'MGSTTS.exe');
  fs.mkdirSync(path.dirname(exe), { recursive: true });
  fs.writeFileSync(exe, '');
  fs.mkdirSync(path.join(dir, 'cfg'), { recursive: true });
  let clock = 1_000_000_000;
  let polls = 0;
  let running = [];
  tasklist.list = async () => running;
  tasklist.getProcessPath = (pid) => (pid === 42 ? exe : '');
  ra.loadAuth = () => ({ username: 'a', apiKey: 'x' });
  ra.fetchRecentUnlocks = async () => {
    polls += 1;
    return [];
  };
  Date.now = () => clock;
  t.after(() => {
    watcher.stop();
    Object.assign(tasklist, { list: originals.list, getProcessPath: originals.getProcessPath });
    ra.loadAuth = originals.loadAuth;
    ra.fetchRecentUnlocks = originals.fetch;
    Date.now = originals.now;
  });
  watcher.stop();
  const ctx = context();
  const env = {
    exe,
    configure: (...appids) => fs.writeFileSync(path.join(dir, 'cfg', 'exeList.db'), JSON.stringify(appids.map((appid) => ({ appid, exe, args: '' })))),
    run: (list) => (running = list),
    advance: (ms) => (clock += ms),
    tick: () => tick(ctx),
    polls: () => polls,
  };
  await steps(env);
}

test('the executable configured for a RetroAchievements game switches to fast polling, with no emulator running', async (t) => {
  await runTicks(t, async (env) => {
    env.configure('ra-1');
    await env.tick();
    assert.equal(env.polls(), 1);
    env.run([{ process: 'explorer.exe', pid: 7 }, { process: 'MGSTTS.exe', pid: 42 }]);
    env.advance(10 * 1000);
    await env.tick();
    assert.equal(env.polls(), 2, 'the recompilation is seen as soon as it runs');
    env.advance(10 * 1000);
    await env.tick();
    assert.equal(env.polls(), 3, 'and polled every few seconds while it runs');
  });
});

test('a port whose own tile is listed first still polls fast for the RetroAchievements game sharing its exe', async (t) => {
  await runTicks(t, async (env) => {
    env.configure('recomplauncher-primerecomp', 'ra-3154');
    await env.tick();
    env.run([{ process: 'MGSTTS.exe', pid: 42 }]);
    env.advance(10 * 1000);
    await env.tick();
    assert.equal(env.polls(), 2);
  });
});

test('a running game that is not a RetroAchievements game, or no game at all, keeps the slow poll', async (t) => {
  await runTicks(t, async (env) => {
    env.configure('1245620');
    await env.tick();
    env.run([{ process: 'MGSTTS.exe', pid: 42 }]);
    for (let i = 0; i < 5; i += 1) {
      env.advance(10 * 1000);
      await env.tick();
    }
    assert.equal(env.polls(), 1, 'an exe configured for another source costs nothing');
  });
});

test('an executable set for the RetroAchievements game while it already runs is picked up', async (t) => {
  await runTicks(t, async (env) => {
    env.run([{ process: 'MGSTTS.exe', pid: 42 }]);
    await env.tick();
    env.advance(10 * 1000);
    await env.tick();
    assert.equal(env.polls(), 1);
    env.configure('ra-1');
    env.advance(10 * 1000);
    await env.tick();
    assert.equal(env.polls(), 2);
  });
});

test('an unlock already in the cache is not announced, a new one is, and only once', async () => {
  freshUserData();
  ra.writeGame('1', GAME);
  const ctx = context();

  // 9 is the softcore unlock of 2016 earned again in hardcore: known, so quiet.
  await handleGame(ctx, { username: 'a', apiKey: 'x' }, '1', [unlock('9', { hardcore: true }), unlock('11', { hardcore: true })], 0);
  assert.deepEqual(
    ctx.sent.map((m) => m.achievementName),
    ['11']
  );
  assert.equal(ctx.sent[0].appid, 'ra-1');
  assert.equal(ctx.sent[0].source, 'RetroAchievements');
  assert.equal(ctx.sent[0].gameDisplayName, 'Sonic the Hedgehog (Mega Drive)');
  assert.equal(ctx.sent[0].rarityPercent, 1, 'rare enough to be flagged, from the cached schema');
  assert.equal(ra.readState('1')['11'].earned, true, 'the unlock is recorded for the library');
  assert.deepEqual(ctx.reported, ['ra-1:11'], 'and the open library is told, so its tile moves now');

  await handleGame(ctx, { username: 'a', apiKey: 'x' }, '1', [unlock('11', { hardcore: true })], 0);
  assert.equal(ctx.sent.length, 1, 'the next poll returns the same unlock and stays quiet');
});

test('a game played for the first time is imported and its new unlock still announced', async () => {
  freshUserData();
  const ctx = context();
  const original = ra.fetchGameProgress;
  ra.fetchGameProgress = async () => ({ ...GAME, Achievements: { ...GAME.Achievements, 11: { ...GAME.Achievements[11], DateEarned: '2024-01-01 10:00:00' } } });
  try {
    await handleGame(ctx, { username: 'a', apiKey: 'x' }, '1', [unlock('11')], 0);
  } finally {
    ra.fetchGameProgress = original;
  }
  assert.deepEqual(
    ctx.sent.map((m) => m.achievementName),
    ['11'],
    'the import already marks it earned, so it must be picked out before'
  );
  assert.deepEqual(ra.listCachedTitles(), ['ra-1']);
});

test('a game that cannot be imported is still announced from the unlock itself', async () => {
  freshUserData();
  const ctx = context();
  const original = ra.fetchGameProgress;
  ra.fetchGameProgress = async () => {
    throw Object.assign(new Error('retroachievements-network-error'), { code: 'retroachievements-network-error' });
  };
  try {
    await handleGame(ctx, { username: 'a', apiKey: 'x' }, '1', [unlock('11')], 0);
  } finally {
    ra.fetchGameProgress = original;
  }
  assert.equal(ctx.sent.length, 1);
  assert.equal(ctx.sent[0].gameDisplayName, 'Sonic the Hedgehog (Mega Drive)');
});

test('the watcher stays off when the source or notifications are switched off', async () => {
  const ctx = context();
  ctx.options.achievement_source = { retroAchievements: false };
  await watcher.start(ctx);
  watcher.stop();
  ctx.options.achievement_source = { retroAchievements: true };
  ctx.options.notification.notify = false;
  await watcher.start(ctx);
  watcher.stop();
  assert.equal(ctx.sent.length, 0);
});

test('a rate limit pauses polling for as long as the API asks, then reaches back to the last answer', async () => {
  freshUserData();
  const { poll } = watcher._internal;
  const original = ra.fetchRecentUnlocks;
  const windows = [];
  try {
    ra.fetchRecentUnlocks = async () => {
      throw Object.assign(new Error('retroachievements-rate-limited'), { code: 'retroachievements-rate-limited', retryAfterMs: 232000 });
    };
    const session = { auth: { username: 'a', apiKey: 'x' }, lastPoll: 0, lastSuccess: Date.now() - 10 * 60000, pausedUntil: 0 };
    const before = Date.now();
    await poll(context(), session);
    assert.ok(session.pausedUntil >= before + 232000, 'paused for the Retry-After');

    ra.fetchRecentUnlocks = async (_auth, minutes) => {
      windows.push(minutes);
      return [];
    };
    await poll(context(), session);
    assert.ok(windows[0] >= 10, 'the next window covers the time the limit made it miss');
  } finally {
    ra.fetchRecentUnlocks = original;
  }
});

test('with no emulator recognised the account is still polled, every few minutes instead of seconds', async () => {
  const { tick } = watcher._internal;
  const tasklist = require('../util/tasklist.js');
  const originals = { list: tasklist.list, loadAuth: ra.loadAuth, fetch: ra.fetchRecentUnlocks, now: Date.now };
  let running = [];
  let clock = 1_000_000_000;
  let polls = 0;
  tasklist.list = async () => running;
  ra.loadAuth = () => ({ username: 'a', apiKey: 'x' });
  ra.fetchRecentUnlocks = async () => {
    polls += 1;
    return [];
  };
  Date.now = () => clock;
  try {
    watcher.stop();
    const ctx = context();
    await tick(ctx);
    assert.equal(polls, 1, 'an unknown emulator is covered from the start');
    clock += 60 * 1000;
    await tick(ctx);
    assert.equal(polls, 1, 'idle polling is slow');
    running = [{ process: 'duckstation-qt-x64-ReleaseLTCG.exe', pid: 1 }];
    clock += 10 * 1000;
    await tick(ctx);
    assert.equal(polls, 2, 'a known emulator switches to fast polling');
    running = [];
    clock += 4 * 1000;
    await tick(ctx);
    assert.equal(polls, 3, 'one last look as the emulator closes');
    clock += 4 * 60 * 1000;
    await tick(ctx);
    assert.equal(polls, 3);
    clock += 2 * 60 * 1000;
    await tick(ctx);
    assert.equal(polls, 4);
  } finally {
    watcher.stop();
    tasklist.list = originals.list;
    ra.loadAuth = originals.loadAuth;
    ra.fetchRecentUnlocks = originals.fetch;
    Date.now = originals.now;
  }
});

test('a live unlock for a game whose state file was deleted fetches the whole game again', async () => {
  const userData = freshUserData();
  ra.writeGame('1', GAME);
  require('fs').unlinkSync(require('path').join(userData, 'steam_cache', 'retroachievements', '1', 'state.json'));
  const ctx = context();
  const original = ra.fetchGameProgress;
  let fetched = 0;
  ra.fetchGameProgress = async () => {
    fetched += 1;
    return { ...GAME, Achievements: { ...GAME.Achievements, 11: { ...GAME.Achievements[11], DateEarned: '2024-01-01 10:00:00' } } };
  };
  try {
    await handleGame(ctx, { username: 'a', apiKey: 'x' }, '1', [unlock('11')], 0);
  } finally {
    ra.fetchGameProgress = original;
  }
  assert.equal(fetched, 1);
  assert.deepEqual(ctx.sent.map((m) => m.achievementName), ['11'], 'the new unlock is still announced');
  assert.deepEqual(Object.keys(ra.readState('1')).sort(), ['11', '9'], 'the earlier unlock is back, not only the live one');
});

/*
  End to end against a fake retroachievements.org: the real API client, cache, import and tick loop,
  with the process list and the clock stubbed. Replays a PC port set as the RetroAchievements game's
  executable in Game Health (Metal Gear Solid: The Twin Snakes, mgs_snakes.exe).
*/
const SNAKES_ID = 3535;
const SNAKES_ACHIEVEMENTS = [
  { ID: 100, Title: 'Nintendo Sensorship' },
  { ID: 101, Title: 'Sorry Things Did Not PAN Out' },
  { ID: 102, Title: 'Codec Call' },
];

function raDate(seconds) {
  return new Date(seconds * 1000).toISOString().slice(0, 19).replace('T', ' ');
}

function fakeRetroAchievements(clock) {
  const earned = new Map();
  const hardcore = new Set();
  const answer = (payload) => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => payload });
  const routes = {
    'API_GetUserRecentAchievements.php': (params) => {
      const since = clock() / 1000 - Number(params.get('m')) * 60;
      return [...earned.entries()]
        .filter(([, time]) => time >= since)
        .map(([id, time]) => {
          const row = SNAKES_ACHIEVEMENTS.find((entry) => entry.ID === id);
          return { Date: raDate(time), HardcoreMode: hardcore.has(id) ? 1 : 0, AchievementID: id, Title: row.Title, Description: '', BadgeName: String(id), Points: 5, GameTitle: 'Metal Gear Solid: The Twin Snakes', GameIcon: '/Images/088924.png', GameID: SNAKES_ID, ConsoleName: 'GameCube' };
        });
    },
    'API_GetGameInfoAndUserProgress.php': () => ({
      ID: SNAKES_ID,
      Title: 'Metal Gear Solid: The Twin Snakes',
      ConsoleName: 'GameCube',
      NumDistinctPlayers: 100,
      Achievements: Object.fromEntries(
        SNAKES_ACHIEVEMENTS.map((row, index) => [row.ID, { ...row, BadgeName: String(row.ID), DisplayOrder: index, NumAwarded: 10, ...(earned.has(row.ID) ? { DateEarned: raDate(earned.get(row.ID)) } : {}) }])
      ),
    }),
    'API_GetUserCompletionProgress.php': () => {
      const times = [...earned.values()].sort((a, b) => b - a);
      const rows = times.length ? [{ GameID: SNAKES_ID, Title: 'Metal Gear Solid: The Twin Snakes', ConsoleName: 'GameCube', MaxPossible: SNAKES_ACHIEVEMENTS.length, NumAwarded: times.length, NumAwardedHardcore: 0, MostRecentAwardedDate: raDate(times[0]) }] : [];
      return { Total: rows.length, Results: rows };
    },
  };
  return {
    earn: (id, mode = {}) => {
      earned.set(id, Math.floor(clock() / 1000));
      if (mode.hardcore) hardcore.add(id);
      else hardcore.delete(id);
    },
    // A reset on the site: the unlock is gone until it is earned again.
    relock: (id) => {
      earned.delete(id);
      hardcore.delete(id);
    },
    fetch: async (url) => {
      const target = new URL(String(url));
      const route = routes[target.pathname.split('/').pop()];
      if (!route) throw new Error(`unexpected request ${target.pathname}`);
      return answer(route(target.searchParams));
    },
  };
}

async function replaySnakes(t, steps) {
  const fs = require('fs');
  const path = require('path');
  const { tick } = watcher._internal;
  const tasklist = require('../util/tasklist.js');
  const originals = { list: tasklist.list, getProcessPath: tasklist.getProcessPath, loadAuth: ra.loadAuth, fetch: globalThis.fetch, now: Date.now };
  const dir = freshUserData();
  const exe = path.join(dir, 'RecompLauncher', 'mgs-snakes', 'mgs_snakes.exe');
  fs.mkdirSync(path.dirname(exe), { recursive: true });
  fs.writeFileSync(exe, '');
  fs.mkdirSync(path.join(dir, 'cfg'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'cfg', 'exeList.db'), JSON.stringify([{ appid: `ra-${SNAKES_ID}`, exe, args: '' }]));
  let clock = Date.parse('2026-12-07T22:20:00Z');
  let running = [];
  const auth = { username: 'player', apiKey: 'x'.repeat(32) };
  const server = fakeRetroAchievements(() => clock);
  tasklist.list = async () => running;
  tasklist.getProcessPath = (pid) => (pid === 42 ? exe : '');
  ra.loadAuth = () => auth;
  globalThis.fetch = server.fetch;
  Date.now = () => clock;
  t.after(() => {
    watcher.stop();
    Object.assign(tasklist, { list: originals.list, getProcessPath: originals.getProcessPath });
    ra.loadAuth = originals.loadAuth;
    globalThis.fetch = originals.fetch;
    Date.now = originals.now;
  });
  watcher.stop();
  // The game is in the library already, with one unlock from an earlier evening.
  server.earn(100);
  clock += 60 * 60 * 1000;
  await ra.importLibrary({ auth, delayMs: 0 });
  const ctx = context();
  const env = {
    server,
    ctx,
    auth,
    toasts: () => ctx.sent.map((message) => `${message.appid}:${message.achievementName}`),
    launch: () => (running = [{ process: 'RecompLauncher.exe', pid: 41 }, { process: 'mgs_snakes.exe', pid: 42 }]),
    quit: () => (running = []),
    // Ticks every 4 seconds, as the timer does.
    wait: async (ms) => {
      for (let elapsed = 0; elapsed < ms; elapsed += 4000) {
        clock += 4000;
        await tick(ctx);
      }
    },
    // A new Watchdog process: nothing kept in memory.
    restart: () => {
      watcher.stop();
      seen.clear();
    },
  };
  await steps(env);
}

test('an unlock the library imported first (F5) is still announced live, once', async (t) => {
  await replaySnakes(t, async (env) => {
    env.launch();
    await env.wait(60 * 1000);
    env.server.earn(102);
    // F5 runs the account import before the next poll: the state file marks the unlock earned.
    await ra.importLibrary({ auth: env.auth, delayMs: 0 });
    assert.equal(ra.readState(String(SNAKES_ID))['102'].earned, true);
    await env.wait(8 * 1000);
    assert.deepEqual(env.toasts(), ['ra-3535:102']);
    assert.deepEqual(env.ctx.reported, ['ra-3535:102'], 'the open library is told');
    env.quit();
    await env.wait(10 * 60 * 1000);
    env.restart();
    await env.wait(60 * 1000);
    assert.deepEqual(env.toasts(), ['ra-3535:102'], 'never twice, a restarted Watchdog included');
  });
});

test('an unlock that reaches the site just after the port closes is announced within seconds', async (t) => {
  await replaySnakes(t, async (env) => {
    env.launch();
    await env.wait(30 * 1000);
    env.quit();
    await env.wait(8 * 1000);
    env.server.earn(102);
    await env.wait(20 * 1000);
    assert.deepEqual(env.toasts(), ['ra-3535:102'], 'not five minutes later at the slow poll');
    assert.equal(ra.readState(String(SNAKES_ID))['102'].earned, true, 'and the library has it');
  });
});

test('a restarted Watchdog reaches back to its last answer, not only three minutes', async (t) => {
  await replaySnakes(t, async (env) => {
    await env.wait(4 * 1000);
    await env.wait(30 * 1000);
    env.server.earn(102);
    await env.wait(4 * 60 * 1000);
    assert.deepEqual(env.toasts(), [], 'the slow poll is not due yet');
    env.restart();
    await env.wait(4 * 1000);
    assert.deepEqual(env.toasts(), ['ra-3535:102']);
  });
});

test('a hardcore re-earn of an unlock the library already had stays quiet', async (t) => {
  await replaySnakes(t, async (env) => {
    env.launch();
    await env.wait(10 * 1000);
    env.server.earn(100, { hardcore: true });
    await env.wait(30 * 1000);
    assert.deepEqual(env.toasts(), []);
  });
});

test('an unlock reset on the site and earned again pops each time', async (t) => {
  await replaySnakes(t, async (env) => {
    env.launch();
    for (let round = 0; round < 3; round += 1) {
      await env.wait(10 * 1000);
      env.server.relock(102);
      await env.wait(10 * 1000);
      env.server.earn(102);
      await env.wait(10 * 1000);
    }
    assert.deepEqual(env.toasts(), ['ra-3535:102', 'ra-3535:102', 'ra-3535:102']);
  });
});
