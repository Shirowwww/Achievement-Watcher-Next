'use strict';

/*
  The Meritline watcher reads through the app's parser, so what is checked here is the wiring: what
  progress.txt holds at start says nothing, the mod's next write (a rename over the file, as
  Meritline does it) is announced once with its time and gamerscore, an unreadable write changes
  nothing, and a progress folder that appears after the start is picked up.
*/
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { shortDelays } = require('../../test/helpers/shortDelays.js');

// The product's pauses (node-watch's flush, the two stable samples, the reset confirmation), shortened.
test.after(shortDelays({ 200: 20, 120: 20, 1000: 100 }));

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-meritlinewatch-'));
const saved = Object.fromEntries(['AW_USER_DATA', 'LOCALAPPDATA', 'HOME', 'XDG_DATA_HOME', 'XDG_STATE_HOME', 'WINEPREFIX'].map((name) => [name, process.env[name]]));
process.env.AW_USER_DATA = path.join(temp, 'userData');
process.env.LOCALAPPDATA = path.join(temp, 'Local');
process.env.HOME = path.join(temp, 'home');
for (const name of ['XDG_DATA_HOME', 'XDG_STATE_HOME', 'WINEPREFIX']) delete process.env[name];

const meritlineWatch = require(path.join(__dirname, '..', 'console', 'meritlineWatch.js'));
const meritline = require(path.join(__dirname, '..', '..', 'app', 'parser', 'meritline.js'));

const { handleChange, seedBaseline } = meritlineWatch._internal;
const FIXTURE = fs.readFileSync(path.join(__dirname, '..', '..', 'test', 'fixtures', 'meritline', 'progress.txt'), 'utf8');
const file = meritline.stateFiles()[0];
const dir = path.dirname(file);

test.after(() => {
  meritlineWatch.stop();
  for (const [name, value] of Object.entries(saved)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  fs.rmSync(temp, { recursive: true, force: true });
});

function context(sources = {}) {
  const sent = [];
  const options = [];
  return {
    sent,
    options: {
      achievement: { lang: 'english' },
      achievement_source: sources,
      notification: { notify: true, rumble: false },
      notification_transport: { mode: 'toast', websocket: false, winRT: true, balloon: false },
      notification_toast: { customToastAudio: '0', groupToast: false },
    },
    toastOptions: options,
    notify: async (payload, toast) => {
      sent.push(payload);
      options.push(toast);
    },
  };
}

// As Meritline saves: progress.tmp written whole, then renamed over progress.txt.
function save(text) {
  fs.mkdirSync(dir, { recursive: true });
  const tmp = path.join(dir, 'progress.tmp');
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
}

function scene({ progress = FIXTURE } = {}) {
  meritlineWatch.stop();
  fs.rmSync(process.env.AW_USER_DATA, { recursive: true, force: true });
  fs.rmSync(path.join(process.env.LOCALAPPDATA, 'victory'), { recursive: true, force: true });
  fs.rmSync(path.join(process.env.LOCALAPPDATA, 'darner'), { recursive: true, force: true });
  fs.mkdirSync(process.env.LOCALAPPDATA, { recursive: true });
  if (progress !== null) save(progress);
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

test('started with progress on disk it stays silent, then announces the next unlock once', async () => {
  scene();
  const ctx = context({ markerpatch: true });
  await meritlineWatch.start(ctx);
  try {
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal(ctx.sent.length, 0, 'ids 1 and 2 were unlocked before the start');

    save(`${FIXTURE.replace('14 74 0', '14 100 1765409999')}`);
    await waitFor(() => ctx.sent.length > 0);
    assert.equal(ctx.sent.length, 1);
    const [payload] = ctx.sent;
    assert.equal(payload.achievementName, '14');
    assert.equal(payload.achievementDisplayName, 'Stunt enthusiasts');
    assert.equal(payload.gameDisplayName, 'Grand Theft Auto VI');
    assert.equal(payload.source, 'Meritline');
    assert.equal(payload.appid, 'meritline-gta6');
    assert.equal(payload.time, 1765409999);
    assert.deepEqual({ unlocked: payload.completion.unlocked, total: payload.completion.total }, { unlocked: 3, total: 54 });
  } finally {
    meritlineWatch.stop();
  }
});

test('progress alone announces nothing, an unreadable write nothing, the next unlock only itself', async () => {
  scene();
  const ctx = context({ markerpatch: true });
  seedBaseline(file);
  save(FIXTURE.replace('34 12 0', '34 60 0'));
  await handleChange(file, ctx);
  assert.equal(ctx.sent.length, 0, 'a counter moving is not an unlock');

  fs.writeFileSync(file, 'garbage');
  await handleChange(file, ctx);
  assert.equal(ctx.sent.length, 0);

  save(`${FIXTURE}43 100 1765410000\n`);
  await handleChange(file, ctx);
  await handleChange(file, ctx);
  assert.deepEqual(
    ctx.sent.map((sent) => sent.achievementName),
    ['43']
  );
  assert.equal(ctx.toastOptions[0].toast.attribution, '5 G', 'the gamerscore from the mod catalog');
});

test('a progress folder that appears after the start is watched: its first unlock is announced', async () => {
  scene({ progress: null });
  const ctx = context({ markerpatch: true });
  await meritlineWatch.start(ctx);
  try {
    save('# id percent unlocked_unix\n');
    await new Promise((resolve) => setTimeout(resolve, 180));
    assert.equal(ctx.sent.length, 0, 'an empty progress file has nothing to announce');
    save('# id percent unlocked_unix\n1 100 1765400000\n');
    await waitFor(() => ctx.sent.length > 0);
    assert.deepEqual(
      ctx.sent.map((sent) => sent.achievementName),
      ['1']
    );
  } finally {
    meritlineWatch.stop();
  }
});

test('a progress folder AmericasLauncher moves with VICTORY_ACH_DIR is watched and announced', async () => {
  scene({ progress: null });
  const home = path.join(process.env.LOCALAPPDATA, 'AmericasLauncher');
  const moved = path.join(temp, 'Moved Progress');
  const movedFile = path.join(moved, 'progress.txt');
  fs.mkdirSync(home, { recursive: true });
  fs.writeFileSync(path.join(home, 'config.json'), JSON.stringify({ SelectedRunnerId: 'revictory' }));
  fs.writeFileSync(path.join(home, 'launch-options.json'), JSON.stringify({ revictory: { Env: { VICTORY_ACH_DIR: moved } } }));
  fs.mkdirSync(moved, { recursive: true });
  fs.writeFileSync(movedFile, FIXTURE);
  const ctx = context({ markerpatch: true });
  await meritlineWatch.start(ctx);
  try {
    await new Promise((resolve) => setTimeout(resolve, 100));
    fs.writeFileSync(path.join(moved, 'progress.tmp'), `${FIXTURE}43 100 1765410000\n`);
    fs.renameSync(path.join(moved, 'progress.tmp'), movedFile);
    await waitFor(() => ctx.sent.length > 0);
    assert.deepEqual(ctx.sent.map((sent) => sent.achievementName), ['43']);
  } finally {
    meritlineWatch.stop();
    fs.rmSync(home, { recursive: true, force: true });
    fs.rmSync(moved, { recursive: true, force: true });
  }
});

test("Darner's own progress store, made after the start, is watched and announced", async () => {
  scene({ progress: null });
  const store = path.join(process.env.LOCALAPPDATA, 'darner', 'Achievements');
  const ctx = context({ markerpatch: true });
  await meritlineWatch.start(ctx);
  try {
    await new Promise((resolve) => setTimeout(resolve, 100));
    fs.mkdirSync(store, { recursive: true });
    await new Promise((resolve) => setTimeout(resolve, 180));
    fs.writeFileSync(path.join(store, 'progress.tmp'), '# id percent unlocked_unix\n43 100 1765410000\n');
    fs.renameSync(path.join(store, 'progress.tmp'), path.join(store, 'progress.txt'));
    await waitFor(() => ctx.sent.length > 0);
    assert.deepEqual(
      ctx.sent.map((sent) => sent.achievementName),
      ['43']
    );
    assert.equal(ctx.sent[0].appid, 'meritline-gta6');
  } finally {
    meritlineWatch.stop();
  }
});

test("what the runtime records itself is announced, once when a mod records it too", async () => {
  scene();
  const data = path.join(process.env.LOCALAPPDATA, 'larp', 'data', '7952987A');
  const own = path.join(data, 'achievements.txt');
  fs.mkdirSync(data, { recursive: true });
  fs.writeFileSync(own, '1\t100\n2\t100\n5\t100\n');
  const ctx = context({ markerpatch: true });
  await meritlineWatch.start(ctx);
  try {
    await new Promise((resolve) => setTimeout(resolve, 100));
    fs.writeFileSync(own, '1\t100\n2\t100\n5\t100\n43\t100\n');
    save(`${FIXTURE}43 100 1765410000\n`);
    await waitFor(() => ctx.sent.length > 0);
    await new Promise((resolve) => setTimeout(resolve, 250));
    assert.deepEqual(
      ctx.sent.map((sent) => sent.achievementName),
      ['43'],
      '5 was there at the start, and 43 is one unlock in two files'
    );
  } finally {
    meritlineWatch.stop();
    fs.rmSync(path.join(process.env.LOCALAPPDATA, 'larp'), { recursive: true, force: true });
  }
});

test('a runtime and a mod installed after the start are watched once the game runs', async () => {
  scene();
  const ctx = context({ markerpatch: true });
  await meritlineWatch.start(ctx);
  const root = path.join(temp, 'Portable');
  const exe = path.join(root, 'larp.exe');
  const mod = path.join(process.env.LOCALAPPDATA, 'GTA VI Achievements Enhanced');
  try {
    fs.mkdirSync(root, { recursive: true });
    await meritlineWatch.gameStarted(exe);
    await new Promise((resolve) => setTimeout(resolve, 100));
    fs.mkdirSync(mod, { recursive: true });
    fs.writeFileSync(path.join(mod, 'progress.txt'), '# id percent unlocked_unix\n43 100 1765410000\n');
    await waitFor(() => ctx.sent.length > 0);
    const own = path.join(root, 'data', '7952987A');
    fs.mkdirSync(own, { recursive: true });
    fs.writeFileSync(path.join(own, 'achievements.txt'), '43\t100\n44\t100\n');
    await waitFor(() => ctx.sent.length > 1);
    await new Promise((resolve) => setTimeout(resolve, 150));
    assert.deepEqual(ctx.sent.map((sent) => sent.achievementName), ['43', '44']);
  } finally {
    meritlineWatch.stop();
    fs.rmSync(mod, { recursive: true, force: true });
  }
});

test('a progress file out of reach for a while comes back without replaying its unlocks', async () => {
  scene();
  const store = path.join(process.env.LOCALAPPDATA, 'darner', 'Achievements');
  const own = path.join(store, 'progress.txt');
  const away = path.join(temp, 'unplugged');
  const text = '# id percent unlocked_unix\n40 100 1765400000\n41 100 1765400001\n';
  fs.mkdirSync(store, { recursive: true });
  fs.writeFileSync(own, text);
  const files = [file, own];
  seedBaseline(files);
  fs.renameSync(store, away);
  seedBaseline(files);
  fs.renameSync(away, store);
  seedBaseline(files);
  const ctx = context({ markerpatch: true });
  fs.writeFileSync(own, `${text}43 100 1765410000\n`);
  await handleChange(own, ctx);
  assert.deepEqual(ctx.sent.map((sent) => sent.achievementName), ['43']);
});

test('a progress file lost while the game runs is forgotten with its unlocks', async () => {
  scene();
  const store = path.join(process.env.LOCALAPPDATA, 'darner', 'Achievements');
  const own = path.join(store, 'progress.txt');
  const away = path.join(temp, 'unplugged-live');
  const text = '# id percent unlocked_unix\n40 100 1765400000\n41 100 1765400001\n';
  fs.mkdirSync(store, { recursive: true });
  fs.writeFileSync(own, text);
  const files = [file, own];
  seedBaseline(files);
  fs.renameSync(store, away);
  const ctx = context({ markerpatch: true });
  save(`${FIXTURE}43 100 1765410000\n`);
  await handleChange(file, ctx);
  fs.renameSync(away, store);
  seedBaseline(files);
  fs.writeFileSync(own, `${text}44 100 1765410001\n`);
  await handleChange(own, ctx);
  assert.deepEqual(ctx.sent.map((sent) => sent.achievementName), ['43', '44']);
});

test('the game-fix switch off starts nothing', async () => {
  scene();
  const ctx = context({ markerpatch: false });
  await meritlineWatch.start(ctx);
  save(`${FIXTURE}43 100 1765410000\n`);
  await new Promise((resolve) => setTimeout(resolve, 150));
  meritlineWatch.stop();
  assert.equal(ctx.sent.length, 0);
});

test('an unlock a runtime took over from another save is recorded without a popup', async () => {
  const entries = { 1: { percent: 100, unlocked_at: 1700000000 } };
  scene({ progress: JSON.stringify({ schema: 1, entries }) });
  seedBaseline();
  const ctx = context();

  save(JSON.stringify({ schema: 1, entries: { ...entries, 2: { percent: 100, unlocked_at: null, imported: true }, 3: { percent: 100, unlocked_at: 1700000100, imported: false } } }));
  await handleChange(file, ctx);
  await handleChange(file, ctx);

  assert.deepEqual(ctx.sent.map((payload) => payload.achievementName), ['3']);
});

test("PengVIn's own store: silent at start, then a new unlock is announced once, Meritline's plugin or not", { skip: process.platform === 'win32' && 'Linux-only' }, async () => {
  scene({ progress: null });
  const store = path.join(process.env.HOME, '.local', 'state', 'PengVIn', 'achievements.json');
  const plugin = path.join(process.env.HOME, '.local', 'share', 'PengVIn', 'mods', '.pengvin', 'data', 'meritline');
  fs.mkdirSync(plugin, { recursive: true });
  fs.writeFileSync(path.join(plugin, 'achievements.log'), '');
  const unlocked = (time) => ({ unlocked: true, unlocked_at: time, progress: 100 });
  // As PengVIn saves: a temporary file beside it, renamed over the store.
  const record = (entries) => {
    fs.mkdirSync(path.dirname(store), { recursive: true });
    fs.writeFileSync(`${store}.tmp`, JSON.stringify({ profiles: { default: { entries } }, discovered: {} }, null, 2));
    fs.renameSync(`${store}.tmp`, store);
  };
  record({ 1: unlocked(1765400000) });
  const ctx = context({ markerpatch: true });
  await meritlineWatch.start(ctx);
  try {
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal(ctx.sent.length, 0);
    const now = Math.floor(Date.now() / 1000);
    record({ 1: unlocked(1765400000), 14: { unlocked: false, unlocked_at: 0, progress: 50 }, 9: unlocked(now) });
    await waitFor(() => ctx.sent.length > 0);
    fs.writeFileSync(path.join(plugin, 'progress.txt'), `# id percent unlocked_unix\n9 100 ${now}\n`);
    await new Promise((resolve) => setTimeout(resolve, 1500));
    assert.deepEqual(ctx.sent.map((sent) => [sent.appid, sent.achievementName, sent.time]), [['meritline-gta6', '9', now]]);
  } finally {
    meritlineWatch.stop();
    fs.rmSync(path.join(process.env.HOME, '.local'), { recursive: true, force: true });
  }
});

test('PengVIn installed after the start is waited for, its first unlock announced', { skip: process.platform === 'win32' && 'Linux-only' }, async () => {
  scene({ progress: null });
  fs.mkdirSync(process.env.HOME, { recursive: true });
  const store = path.join(process.env.HOME, '.local', 'state', 'PengVIn', 'achievements.json');
  const ctx = context({ markerpatch: true });
  await meritlineWatch.start(ctx);
  try {
    await new Promise((resolve) => setTimeout(resolve, 100));
    fs.mkdirSync(path.dirname(store), { recursive: true });
    fs.writeFileSync(store, JSON.stringify({ profiles: { default: { entries: { 7: { unlocked: true, unlocked_at: Math.floor(Date.now() / 1000), progress: 100 } } } }, discovered: {} }));
    await waitFor(() => ctx.sent.length > 0);
    assert.deepEqual(ctx.sent.map((sent) => sent.achievementName), ['7']);
  } finally {
    meritlineWatch.stop();
    fs.rmSync(path.join(process.env.HOME, '.local'), { recursive: true, force: true });
  }
});
