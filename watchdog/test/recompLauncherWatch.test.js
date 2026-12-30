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
const { shortDelays } = require('../../test/helpers/shortDelays.js');

// The product's pauses (node-watch's flush, the two stable samples, the reset confirmation), shortened.
test.after(shortDelays({ 200: 20, 120: 20, 1000: 100 }));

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
  assert.equal(ctx.sent[0].trophyGrade, 'gold', 'its 50 points, as in the library');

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
    await new Promise((resolve) => setTimeout(resolve, 100));
    // The launcher fetches the list as the game starts, then saves the unlock.
    launcher.list('supermarioworldrecomp', MARIO);
    assert.ok(await waitFor(() => watcher._internal.watcherCount() === 1 && fs.existsSync(path.join(launcher.dataDir, 'achievements'))));
    await new Promise((resolve) => setTimeout(resolve, 100));
    launcher.store.unlocks.push(unlock('supermarioworldrecomp', 1, 1764000900));
    launcher.saveStore();
    assert.ok(await waitFor(() => ctx.sent.length > 0), 'the first unlock saved after start is announced');
    assert.equal(ctx.sent[0].achievementDisplayName, 'Feather Light');
    await new Promise((resolve) => setTimeout(resolve, 100));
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

test("an unlock carries the picture the app cached, and the Steam bridge hands it out", async (t) => {
  const recomp = require(path.join(__dirname, '..', '..', 'app', 'parser', 'recompAchievements.js'));
  const art = require(path.join(__dirname, '..', '..', 'app', 'parser', 'recompAchievementArt.js'));
  const artFixture = require(path.join(__dirname, '..', '..', 'test', 'helpers', 'recompArt.js'));
  const { createBridge } = require('../steamBridge.js');
  const launcher = useLauncher('pictures');
  launcher.install(artFixture.COLLECTION, 'UCMR: Uncharted Multiplayer Resurrected');
  launcher.list(artFixture.COLLECTION, artFixture.collectionList());
  launcher.saveStore();
  const ctx = context();
  watcher.stop();
  seedBaselines(launcher.dataDir, {});

  // The app's scan fills the cache; the Watchdog only reads it.
  art.setNetwork(artFixture.fakeNetwork().network);
  t.after(() => art.setNetwork(artFixture.fakeNetwork({ offline: true }).network));
  const [record] = discover(launcher.dataDir, {});
  assert.equal(await recomp.refreshArt(record.data), true);
  art.setNetwork(artFixture.fakeNetwork({ offline: true }).network);

  launcher.store.unlocks.push(unlock(artFixture.COLLECTION, 201, 1765000000), unlock(artFixture.COLLECTION, 204, 1765000100));
  launcher.saveStore();
  await handleChange(launcher.dataDir, ctx);
  assert.deepEqual(ctx.sent.map((payload) => payload.achievementDisplayName), ['U2: First Treasure', 'U2: Made Up Thing']);
  const [treasure, madeUp] = ctx.sent;
  assert.deepEqual(fs.readFileSync(treasure.icon), artFixture.pngFor(artFixture.trophy('u2', 2)), 'the second game\'s own trophy');
  assert.deepEqual(fs.readFileSync(treasure.gameIcon), artFixture.pngFor(artFixture.GAME_ICON_URL));
  assert.equal(madeUp.icon, treasure.gameIcon, 'no trophy: the game icon');

  // The library snapshot the app writes holds the game as the parser reads it.
  const game = { ...(await recomp.getGameData(record.data)), appid: record.appid };
  const userData = path.join(temp, 'bridge-userData');
  fs.mkdirSync(path.join(userData, 'cache', 'library_snapshot'), { recursive: true });
  fs.mkdirSync(path.join(userData, 'cfg'), { recursive: true });
  fs.writeFileSync(path.join(userData, 'cache', 'library_snapshot', 'library.json'), JSON.stringify({ format: 2, savedAt: Date.now(), games: [game] }));
  fs.writeFileSync(path.join(userData, 'cfg', 'gameIndex.json'), '[]');
  fs.writeFileSync(path.join(userData, 'cfg', 'exeList.db'), '[]');
  const bridge = createBridge({ userData, iconBase: () => 'http://127.0.0.1:8082' });
  const shown = bridge.answer({ cmd: 'bridge-game', id: 'r1', name: 'UCMR: Uncharted Multiplayer Resurrected' });
  assert.equal(shown.found, true);
  const byId = Object.fromEntries(shown.game.achievements.map((entry) => [entry.id, entry]));
  assert.match(byId['201'].icon, /^http:\/\/127\.0\.0\.1:8082\/bridge\/icon\/[0-9a-f]{24}$/, 'a local picture crosses as a bridge url');
  assert.notEqual(byId['201'].icon, byId['204'].icon);

  const served = await fromBridge(t, bridge, byId['201'].icon);
  assert.equal(served.status, 200);
  assert.equal(served.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await served.arrayBuffer()), artFixture.pngFor(artFixture.trophy('u2', 2)));
});

// One request to the bridge's own http handler, as the Millennium plugin makes it.
async function fromBridge(t, bridge, iconUrl) {
  const http = require('node:http');
  const server = http.createServer((req, res) => {
    if (!bridge.handleHttp(req, res)) res.writeHead(404).end();
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  return fetch(`http://127.0.0.1:${server.address().port}${new URL(iconUrl).pathname}`);
}

test('an uploaded SVG picture is served by the bridge with nothing it could run', async (t) => {
  const { createBridge } = require('../steamBridge.js');
  const artFixture = require(path.join(__dirname, '..', '..', 'test', 'helpers', 'recompArt.js'));
  const userData = path.join(temp, 'svg-userData');
  const picture = path.join(userData, 'icon_cache', 'recomplauncher', 'g', 'ach-0123456789abcdef.svg');
  fs.mkdirSync(path.dirname(picture), { recursive: true });
  fs.writeFileSync(picture, artFixture.SVG);
  fs.mkdirSync(path.join(userData, 'cache', 'library_snapshot'), { recursive: true });
  fs.mkdirSync(path.join(userData, 'cfg'), { recursive: true });
  const list = [{ name: '1', displayName: 'One', description: '', hidden: 0, icon: `file:///${picture.replace(/\\/g, '/')}`, icongray: '' }];
  fs.writeFileSync(path.join(userData, 'cache', 'library_snapshot', 'library.json'), JSON.stringify({ format: 2, savedAt: Date.now(), games: [{ appid: 'recomplauncher-g', name: 'Gee Game', img: {}, achievement: { total: 1, list } }] }));
  fs.writeFileSync(path.join(userData, 'cfg', 'gameIndex.json'), '[]');
  fs.writeFileSync(path.join(userData, 'cfg', 'exeList.db'), '[]');
  const bridge = createBridge({ userData, iconBase: () => 'http://127.0.0.1:8082' });
  const icon = bridge.answer({ cmd: 'bridge-game', id: 'r1', name: 'Gee Game' }).game.achievements[0].icon;
  assert.match(icon, /\/bridge\/icon\/[0-9a-f]{24}$/);

  const answer = await fromBridge(t, bridge, icon);
  assert.equal(answer.status, 200);
  assert.equal(answer.headers.get('content-type'), 'image/svg+xml');
  assert.match(answer.headers.get('content-security-policy'), /default-src 'none'.*sandbox/);
  assert.equal(await answer.text(), artFixture.SVG);

  // The Decky panel gets the same picture inline, Steam's UI reading no local file.
  const { createThumbnails } = require('../decky/thumbnails.js');
  const inline = createThumbnails().iconFor(list[0].icon);
  assert.equal(inline, `data:image/svg+xml;base64,${Buffer.from(artFixture.SVG).toString('base64')}`);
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
