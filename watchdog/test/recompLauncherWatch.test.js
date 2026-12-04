'use strict';

/*
  The RecompLauncher watcher reads store.json through the app's own parser: what is unlocked at
  start stays silent, a new unlock saved by the launcher (a temporary file renamed over the store)
  is announced with its title and time, the achievements folder is followed until the launcher
  creates it, and a recomp the Xbox 360 watcher already reads is left to it.
*/
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-recomplauncherwatch-'));
const saved = { AW_USER_DATA: process.env.AW_USER_DATA, APPDATA: process.env.APPDATA, XDG_DATA_HOME: process.env.XDG_DATA_HOME };
process.env.AW_USER_DATA = path.join(temp, 'userData');
require('../util/userData.js').resetCache();

const watcher = require(path.join(__dirname, '..', 'console', 'recompLauncherWatch.js'));
const { makeLauncher, unlock, memoryList } = require(path.join(__dirname, '..', '..', 'test', 'helpers', 'recompLauncher.js'));
const { discover, handleChange, seedBaselines } = watcher._internal;

// The launcher's data folder is found from these, as on the player's machine.
function useLauncher(name) {
  const launcher = makeLauncher(path.join(temp, name));
  process.env.APPDATA = launcher.env.APPDATA;
  process.env.XDG_DATA_HOME = launcher.env.XDG_DATA_HOME;
  return launcher;
}

test.after(() => {
  watcher.stop();
  for (const [key, value] of Object.entries(saved)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  fs.rmSync(temp, { recursive: true, force: true });
});

function context(enabled = true) {
  const sent = [];
  return {
    sent,
    options: {
      achievement: { lang: 'english' },
      achievement_source: { pcports: enabled },
      notification: { notify: true, rumble: false },
      notification_transport: { mode: 'toast', websocket: false, winRT: true, balloon: false },
      notification_toast: { customToastAudio: '0', groupToast: false },
    },
    notify: async (payload) => {
      sent.push(payload);
    },
  };
}

async function waitFor(check, timeoutMs = 8000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (check()) return true;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return check();
}

const MARIO = memoryList('supermarioworldrecomp', 'snes', [
  { id: 1, title: 'Feather Light', description: 'Get a cape', points: 5 },
  { id: 2, title: 'Castle Crasher', description: 'Beat the final boss', points: 50 },
  { id: 3, title: 'Old Save', description: 'From before', points: 10 },
]);

test('what is unlocked at start is silent, a new unlock is announced with its title and time', async () => {
  const launcher = useLauncher('lines');
  launcher.install('supermarioworldrecomp', 'Super Mario World Recomp');
  launcher.list('supermarioworldrecomp', MARIO);
  launcher.store.unlocks.push(unlock('supermarioworldrecomp', 1, 1764000000));
  launcher.saveStore();
  const ctx = context();
  seedBaselines(launcher.dataDir, {});
  await handleChange(launcher.dataDir, ctx);
  assert.equal(ctx.sent.length, 0, 'the unlock present at start is not replayed');

  launcher.store.unlocks.push(
    unlock('supermarioworldrecomp', 2, 1764000500),
    unlock('supermarioworldrecomp', 3, 1764000600, { earlier: true, casual: true, reason: 'earlier' }),
    unlock('supermarioworldrecomp', 9, 1764000700, { test: true })
  );
  launcher.saveStore();
  await handleChange(launcher.dataDir, ctx);
  assert.equal(ctx.sent.length, 1, "an unlock the game already had and a maker's test unlock stay silent");
  assert.equal(ctx.sent[0].achievementDisplayName, 'Castle Crasher');
  assert.equal(ctx.sent[0].achievementDescription, 'Beat the final boss');
  assert.equal(ctx.sent[0].gameDisplayName, 'Super Mario World Recomp');
  assert.equal(ctx.sent[0].source, 'RecompLauncher');
  assert.equal(ctx.sent[0].appid, 'recomplauncher-supermarioworldrecomp');
  assert.equal(ctx.sent[0].time, 1764000500);

  await handleChange(launcher.dataDir, ctx);
  assert.equal(ctx.sent.length, 1, 'nothing is announced twice');
});

test('a damaged store announces nothing and the next good one carries on', async () => {
  const launcher = useLauncher('damaged');
  launcher.install('supermarioworldrecomp', 'Super Mario World Recomp');
  launcher.list('supermarioworldrecomp', MARIO);
  launcher.store.unlocks.push(unlock('supermarioworldrecomp', 1, 1764000000));
  launcher.saveStore();
  const ctx = context();
  seedBaselines(launcher.dataDir, {});
  launcher.rawStore('{"unlocks": [');
  await handleChange(launcher.dataDir, ctx);
  assert.equal(ctx.sent.length, 0);
  launcher.store.unlocks.push(unlock('supermarioworldrecomp', 2, 1764000500));
  launcher.saveStore();
  await handleChange(launcher.dataDir, ctx);
  assert.deepEqual(ctx.sent.map((payload) => payload.achievementName), ['2']);
});

test('a recomp the Xbox 360 reader reads from its own files is left to that watcher', () => {
  const launcher = useLauncher('native');
  launcher.install('rexhopper', 'Hopper', { files: { 'content/achievements/4D5307E6.toml': '[unlocked.7]\nfiletime = 134329715212621157\n' } });
  launcher.install('supermarioworldrecomp', 'Super Mario World Recomp');
  launcher.list('rexhopper', { format: 1, game: 'rexhopper', source: 'native', console: 'x360' });
  launcher.list('supermarioworldrecomp', MARIO);
  launcher.store.native.rexhopper = [{ id: 7, title: 'Last Jump', description: '', gamerscore: 30 }];
  launcher.saveStore();
  watcher.stop();
  assert.deepEqual(discover(launcher.dataDir, {}).map((record) => record.data.game), ['supermarioworldrecomp']);
  watcher.stop();
  assert.deepEqual(discover(launcher.dataDir, { x360recomp: false }).map((record) => record.data.game).sort(), ['rexhopper', 'supermarioworldrecomp']);
});

test('the achievements folder is followed until the launcher creates it with its first unlock', async () => {
  const launcher = useLauncher('live');
  launcher.install('supermarioworldrecomp', 'Super Mario World Recomp');
  const ctx = context();
  await watcher.start(ctx);
  try {
    await new Promise((resolve) => setTimeout(resolve, 300));
    // The launcher fetches the list as the game starts, then saves the unlock.
    launcher.list('supermarioworldrecomp', MARIO);
    assert.ok(await waitFor(() => watcher._internal.watcherCount() === 1 && fs.existsSync(path.join(launcher.dataDir, 'achievements'))));
    await new Promise((resolve) => setTimeout(resolve, 300));
    launcher.store.unlocks.push(unlock('supermarioworldrecomp', 1, 1764000900));
    launcher.saveStore();
    assert.ok(await waitFor(() => ctx.sent.length > 0), 'the first unlock saved after start is announced');
    assert.equal(ctx.sent[0].achievementDisplayName, 'Feather Light');
    await new Promise((resolve) => setTimeout(resolve, 300));
    launcher.store.unlocks.push(unlock('supermarioworldrecomp', 2, 1764001000));
    launcher.saveStore();
    assert.ok(await waitFor(() => ctx.sent.length > 1), 'a later save of the now watched store is announced too');
    assert.equal(ctx.sent[1].achievementDisplayName, 'Castle Crasher');
    assert.equal(ctx.sent.length, 2, 'the first one is not replayed');
  } finally {
    watcher.stop();
  }
});

test('an install with no list is a game of its own, and an unlock saved before its list waits for it', async () => {
  const launcher = useLauncher('nolist');
  const root = launcher.install('supermarioworldrecomp', 'Super Mario World Recomp');
  fs.rmSync(path.join(root, 'recomplauncher.json'));
  const ctx = context();
  watcher.stop();
  seedBaselines(launcher.dataDir, {});
  assert.deepEqual(discover(launcher.dataDir, {}).map((record) => record.appid), ['recomplauncher-supermarioworldrecomp']);

  launcher.store.unlocks.push(unlock('supermarioworldrecomp', 2, 1764000500));
  launcher.saveStore();
  await handleChange(launcher.dataDir, ctx);
  assert.equal(ctx.sent.length, 0, 'nothing to name it with yet');
  launcher.list('supermarioworldrecomp', MARIO);
  await handleChange(launcher.dataDir, ctx);
  assert.deepEqual(ctx.sent.map((payload) => payload.achievementDisplayName), ['Castle Crasher']);
});

test('the source switched off watches nothing', async () => {
  const launcher = useLauncher('off');
  launcher.install('supermarioworldrecomp', 'Super Mario World Recomp');
  launcher.list('supermarioworldrecomp', MARIO);
  launcher.saveStore();
  await watcher.start(context(false));
  assert.equal(watcher._internal.watcherCount(), 0);
  watcher.stop();
});
