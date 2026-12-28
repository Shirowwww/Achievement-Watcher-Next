'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const providers = require('../notification/replayProviders.js');
const files = require('../notification/replayFiles.js');
const { ReplaySourceHistory, RETAIN_MS, MAX_SOURCES, MAX_BYTES } = require('../notification/replaySourceHistory.js');
const { DriverReplay, trimArgs, nativeProbe, nativeTrim } = require('../notification/driverReplay.js');
const clip = require('../notification/clip.js');

function tempDir(t) {
  // The watcher hands back real paths: a runner's temp folder can be an 8.3 short name (RUNNER~1).
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'aw-driver-replay-')));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function write(file, bytes = 2048) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.alloc(bytes));
  return file;
}

// --- Detection ---

test('the AMD save shortcut is read as virtual keys, main key last', () => {
  assert.deepEqual(providers.parseAmdHotkey('Ctrl+Shift,S'), [17, 16, 83]);
  assert.deepEqual(providers.parseAmdHotkey('Alt+F10'), [18, 121]);
  for (const bad of ['', 'Ctrl+Control,S', 'Shift', 'Hyper+S', null]) {
    assert.throws(() => providers.parseAmdHotkey(bad), { code: 'replay-hotkey-invalid' }, String(bad));
  }
});

test('AMD replay counts as ready only with replay, recording, desktop capture and its service on', () => {
  const values = { CaptureFileOutput: '%TESTROOT%\\Videos', SaveInstantReplayHotkey: 'Ctrl+Shift,S', InstantReplayEnabled: 1, InstantReplayDuration: 60, DesktopRecordingEnabled: 1, DvrEnabled: 1, HotkeysDisabled: 0 };
  const ready = providers.normalizeAmd(values, { running: true, env: { TESTROOT: 'C:\\Users\\me' } });
  assert.equal(ready.root, 'C:\\Users\\me\\Videos');
  assert.equal(ready.bufferSeconds, 60);
  assert.equal(ready.enabled, true);
  assert.equal(providers.normalizeAmd(values, { running: false }).enabled, false, 'the AMD service is not running');
  assert.equal(providers.normalizeAmd({ ...values, InstantReplayEnabled: 0 }, { running: true }).enabled, false);
});

test('NVIDIA settings come from the overlay files, desktop capture from its API or its registry flag', async (t) => {
  const local = tempDir(t);
  const overlay = path.join(local, 'NVIDIA Corporation', 'NVIDIA Overlay');
  fs.mkdirSync(overlay, { recursive: true });
  fs.writeFileSync(path.join(overlay, 'ShareSettings.json'), '\uFEFF' + JSON.stringify({ settings: { video: { irEnabled: true, irBufferLength: 300 }, shortcuts: { DVRSave: [18, 16, 121] } } }));
  fs.writeFileSync(path.join(overlay, 'GallerySettings.json'), JSON.stringify({ settings: { currentDirectoryV2: 'D:\\Videos' } }));

  const legacy = await providers.readNvidia({ local, discover: async () => null, readFlag: async () => '    DwmEnabled    REG_DWORD    0x1\r\n' });
  assert.deepEqual([legacy.root, legacy.bufferSeconds, legacy.enabled, legacy.desktop], ['D:\\Videos', 300, true, true]);
  assert.equal(typeof legacy.save, 'function');
  const noFlag = await providers.readNvidia({ local, discover: async () => null, readFlag: async () => '' });
  assert.equal(noFlag.desktop, false, 'desktop capture is never assumed on');
  assert.throws(() => providers.validateSettings(noFlag), { code: 'replay-not-enabled' });

  const api = { status: async () => ({ desktopCapture: true, instantReplayEnabled: false }) };
  const off = await providers.readNvidia({ local, discover: async () => api });
  assert.equal(off.enabled, false, 'the running overlay says replay is off');
});

test('the NVIDIA API save proves its file only by a single path in its own answer', { skip: process.platform !== 'win32' && 'Windows-only' }, async () => {
  const answers = [];
  const fetchImpl = async (url, options) => {
    const body = JSON.parse(options.body);
    answers.push(body.method);
    const result = body.method === 'initialize' ? { protocolVersion: '2025-11-25' } : body.method === 'tools/list' ? { tools: [{ name: 'nvapp_overlay_get_status' }, { name: 'nvapp_overlay_capture' }] } : { content: [{ type: 'text', text: JSON.stringify({ success: true, filePath: 'D:\\Videos\\Game\\Game 2026.12.13 - 10.00.00.01.DVR.mp4' }) }] };
    return new Response(JSON.stringify({ jsonrpc: '2.0', id: body.id, result }), { headers: { 'content-type': 'application/json', 'mcp-session-id': 's1' } });
  };
  const client = new providers.NvidiaClient(new URL('http://127.0.0.1:1/mcp'), { fetchImpl });
  await client.init();
  const saved = await client.save();
  assert.equal(saved.sourcePath, path.resolve('D:\\Videos\\Game\\Game 2026.12.13 - 10.00.00.01.DVR.mp4'));
  assert.deepEqual(answers, ['initialize', 'notifications/initialized', 'tools/list', 'tools/call']);
});

test('the save shortcut waits for the keys to be let go and releases every key it pressed', async () => {
  const sent = [];
  const api = { size: 40, held: () => 0, send: (count, [input]) => sent.push([input.u.ki.wVk, input.u.ki.dwFlags & 2 ? 'up' : 'down']) && 1 };
  const result = await providers.sendShortcut([18, 121], undefined, api);
  assert.equal(result.transport, 'shortcut');
  assert.deepEqual(sent, [[18, 'down'], [121, 'down'], [121, 'up'], [18, 'up']]);
  await assert.rejects(providers.sendShortcut([121, 18], undefined, api), { code: 'replay-hotkey-invalid' });
});

// --- Inventory bounds ---

test('only replay files inside the media folder count, never replay_cache or AW clips', () => {
  const root = path.resolve('/media/Videos');
  const at = (...parts) => path.join(root, ...parts);
  assert.equal(files.isReplayFile(root, at('Game', 'Game 2026.12.13 - 10.00.00.01.DVR.mp4'), 'nvidia'), true);
  assert.equal(files.isReplayFile(root, at('Game', 'Game_replay_2026.12.13.mp4'), 'amd'), true);
  assert.equal(files.isReplayFile(root, at('Game', 'Game_replay_2026.12.13.mp4'), 'nvidia'), false, 'each driver its own names');
  assert.equal(files.isReplayFile(root, at('replay_cache', 'x.DVR.mp4'), 'nvidia'), false);
  assert.equal(files.isReplayFile(root, path.resolve('/media/Other/x.DVR.mp4'), 'nvidia'), false);
  assert.equal(files.isReplayFile(root, at('..', 'x.DVR.mp4'), 'nvidia'), false);
  assert.equal(files.isReplayFile(root, at('Achievement Watcher Next', 'Game', 'a.DVR.mp4'), 'nvidia', [at('Achievement Watcher Next')]), false);
});

test('the inventory stays inside the media folder and skips replay_cache and excluded folders', async (t) => {
  const base = tempDir(t);
  const root = path.join(base, 'Videos');
  const kept = write(path.join(root, 'Game', 'Game 1.DVR.mp4'));
  write(path.join(root, 'replay_cache', 'cache.DVR.mp4'));
  write(path.join(root, 'AW', 'mine.DVR.mp4'));
  write(path.join(base, 'outside.DVR.mp4'));
  write(path.join(root, 'Game', 'notes.txt'));
  assert.deepEqual(await files.inventory(root, 'nvidia', [path.join(root, 'AW')]), [kept]);
});

test('a folder too deep to inventory safely is refused', async (t) => {
  const root = tempDir(t);
  write(path.join(root, ...Array.from({ length: 10 }, (_, i) => `d${i}`), 'x.DVR.mp4'));
  await assert.rejects(files.inventory(root, 'nvidia', []), { code: 'replay-folder-too-large' });
});

test('the watcher hands back the single new replay once it stops growing, and confirms it', async (t) => {
  const root = tempDir(t);
  write(path.join(root, 'Game', 'Game old.DVR.mp4'));
  const observer = await files.observeReplayFolder(root, 'nvidia');
  t.after(() => observer.close());
  // Ten times faster: the file must stay unchanged 2 s, then 1 s more.
  const { performance } = require('node:perf_hooks');
  const now = performance.now.bind(performance);
  t.mock.method(performance, 'now', () => now() * 10);
  const sentAt = performance.now();
  const file = write(path.join(root, 'Game', 'Game new.DVR.mp4'), 4096);
  const found = await observer.wait(sentAt, { probe: async () => ({ duration: 20 }), timeout: 150000 });
  assert.equal(found.file.toLowerCase(), file.toLowerCase());
  assert.equal(await found.confirm(), true);
});

// --- History ---

const settings = { provider: 'nvidia', root: 'D:\\Videos', fingerprint: 'f', bufferSeconds: 30 };
const found = (file, seconds, size = 1000) => ({ file, stat: { size }, metadata: { duration: seconds } });

test('the history holds at most 32 saves and 16 GiB', () => {
  const history = new ReplaySourceHistory();
  for (let i = 0; i < MAX_SOURCES - 1; i++) history.add(found(`f${i}`, 1), settings, i * 1000);
  assert.doesNotThrow(() => history.checkCapacity());
  history.add(found('last', 1), settings, 99000);
  assert.throws(() => history.checkCapacity(), { code: 'replay-history-full' });
  const big = new ReplaySourceHistory();
  big.add(found('huge', 30, MAX_BYTES), settings, 1000);
  assert.throws(() => big.checkCapacity(), { code: 'replay-history-full' });
});

test('a clip spans two saves only when they meet, and never bridges a gap', () => {
  const history = new ReplaySourceHistory();
  history.add(found('a', 30), settings, 30000);
  history.add(found('b', 30), settings, 50000);
  assert.deepEqual(history.plan(settings, 15000, 45000).map((e) => e.file), ['a', 'b']);
  const gapped = new ReplaySourceHistory();
  gapped.add(found('a', 10), settings, 10000);
  gapped.add(found('b', 10), settings, 30000);
  assert.throws(() => gapped.plan(settings, 5000, 25000), { code: 'replay-history-gap' });
  const available = gapped.planAvailable(settings, 15000, 25000, 22000);
  assert.deepEqual([available.start, available.end, available.partial], [20000, 25000, true]);
});

test('saves are forgotten 145 s after they end, and deleted only when asked, published, confirmed and unchanged', async (t) => {
  const dir = tempDir(t);
  let now = 0;
  const removed = [];
  const history = new ReplaySourceHistory({ now: () => now, unlink: async (file) => removed.push(file) });
  const mk = (name, confirmed) => {
    const file = write(path.join(dir, name));
    return history.add({ file, stat: fs.statSync(file), metadata: { duration: 10 } }, settings, 10000, { sourceConfirmed: confirmed });
  };
  const used = mk('used.DVR.mp4', true);
  const unconfirmed = mk('unconfirmed.DVR.mp4', false);
  const failed = mk('failed.DVR.mp4', true);
  history.mark([used, unconfirmed], true);
  history.mark([failed], false);
  now = 10000 + RETAIN_MS - 1;
  await history.cleanup({ deleteOriginal: true });
  assert.equal(history.entries.length, 3, 'still inside the history window');
  now = 10000 + RETAIN_MS;
  await history.cleanup({ deleteOriginal: true });
  assert.deepEqual(removed, [used.file]);
  assert.equal(history.entries.length, 0);
});

test('a save is never deleted when deletion is off, nor when its file changed', async (t) => {
  const dir = tempDir(t);
  const removed = [];
  const history = new ReplaySourceHistory({ unlink: async (file) => removed.push(file) });
  const file = write(path.join(dir, 'a.DVR.mp4'));
  const entry = history.add({ file, stat: fs.statSync(file), metadata: { duration: 10 } }, settings, 10000, { sourceConfirmed: true });
  history.mark([entry], true);
  await history.cleanup({ force: true, deleteOriginal: false });
  assert.deepEqual(removed, []);
  const changed = history.add({ file, stat: fs.statSync(file), metadata: { duration: 10 } }, settings, 10000, { sourceConfirmed: true });
  history.mark([changed], true);
  fs.appendFileSync(file, 'more');
  await history.cleanup({ force: true, deleteOriginal: true });
  assert.deepEqual(removed, []);
  assert.ok(fs.existsSync(file));
});

// --- Trim boundaries ---

test('the cut is asked in milliseconds of the first save, later saves by where they start in it', () => {
  const args = trimArgs({ sources: [{ file: 'a.mp4', start: 1000 }, { file: 'b.mp4', start: 21000.4 }], output: 'out.mp4', start: 11000, end: 31000 });
  assert.deepEqual(args, ['--trim', 'out.mp4', '--start', '10000', '--duration', '20000', '--source', 'a.mp4', '--source', 'b.mp4', '--offset', '20000']);
  assert.deepEqual(trimArgs({ sources: [{ file: 'a.mp4', start: 5000 }], output: 'o', start: 4000, end: 4000 }).slice(2, 6), ['--start', '0', '--duration', '1']);
});

test('the shipped aw-next-clip.exe answers the probe and refuses what is not a replay', { skip: process.platform !== 'win32' && 'Windows-only' }, async (t) => {
  const helper = path.join(__dirname, '..', 'native', 'aw-next-clip.exe');
  const dir = tempDir(t);
  const text = path.join(dir, 'not-a-replay.DVR.mp4');
  fs.writeFileSync(text, 'only text');
  await assert.rejects(nativeProbe(helper)(text), { code: 'replay-invalid-media' }, 'still being written, as the watcher reads it');
  const output = path.join(dir, 'clip.mp4');
  await assert.rejects(nativeTrim(helper)({ sources: [{ file: text, start: 0 }], output, start: 0, end: 5000 }));
  assert.equal(fs.existsSync(output), false, 'nothing is written for a file that cannot be read');
});

// --- The controller ---

function controller(t, { deleteOriginal = false, keepHistory = false, receipt = true, failTrim = false } = {}) {
  const dir = tempDir(t);
  let now = 100000;
  let count = 0;
  const removed = [];
  const trims = [];
  const other = write(path.join(dir, 'Game', 'Game older.DVR.mp4'));
  const deps = {
    now: () => now,
    statFolder: async () => ({ isDirectory: () => true }),
    readers: { nvidia: async () => ({ provider: 'nvidia', root: dir, bufferSeconds: 60, enabled: true, desktop: true, fingerprint: 'x', save: async () => {
      const file = write(path.join(dir, 'Game', `Game ${++count}.DVR.mp4`));
      return { sentAt: now, sourcePath: receipt ? file : null };
    } }) },
    observe: async () => ({ close() {}, wait: async () => {
      const file = path.join(dir, 'Game', `Game ${count}.DVR.mp4`);
      return { file, stat: fs.statSync(file), metadata: { duration: 60 }, confirm: async () => false };
    } }),
    trim: async (plan) => {
      if (failTrim) throw new Error('trim failed');
      trims.push(plan);
    },
    unlink: async (file) => removed.push(file),
  };
  const replay = new DriverReplay({ provider: 'nvidia', before: 10000, after: 10000, deleteOriginal, keepHistory, deps });
  // The wait for the after-unlock seconds passes at once.
  replay.waitFor = async (ms) => {
    now += ms;
  };
  return { replay, removed, trims, other, dir };
}

test('an unlock is cut out of the save made after its clip ended, and the original is kept by default', async (t) => {
  const { replay, removed, trims } = controller(t);
  const job = replay.enqueue('C:\\Clips\\a.mp4');
  await job.done;
  assert.equal(trims.length, 1);
  assert.equal(trims[0].output, 'C:\\Clips\\a.mp4');
  assert.equal(trims[0].end - trims[0].start, 20000, 'ten seconds each side of the unlock');
  assert.deepEqual(removed, []);
});

test('with deletion on, only the file this save made is deleted, right after its clip', async (t) => {
  const { replay, removed, other } = controller(t, { deleteOriginal: true });
  await replay.enqueue('C:\\Clips\\a.mp4').done;
  assert.equal(removed.length, 1);
  assert.match(removed[0], /Game 1\.DVR\.mp4$/);
  assert.ok(!removed.includes(other));
});

test('with deletion on, a save is kept when its file is not proven to be ours or its clip failed', async (t) => {
  const unproven = controller(t, { deleteOriginal: true, receipt: false });
  await unproven.replay.enqueue('C:\\Clips\\a.mp4').done;
  assert.deepEqual(unproven.removed, []);
  const failed = controller(t, { deleteOriginal: true, failTrim: true });
  await failed.replay.enqueue('C:\\Clips\\a.mp4').done;
  assert.deepEqual(failed.removed, []);
});

test('with history on, saves stay for following unlocks and go when the controller stops', async (t) => {
  const { replay, removed } = controller(t, { deleteOriginal: true, keepHistory: true });
  await replay.enqueue('C:\\Clips\\a.mp4').done;
  assert.equal(replay.history.entries.length, 1, 'kept for a later unlock');
  assert.deepEqual(removed, []);
  await replay.stop();
  assert.equal(removed.length, 1);
});

// --- clip.js ---

test('the driver replay replaces AW\'s recorder only when chosen, on Windows', (t) => {
  t.after(() => clip.stop());
  const game = { name: 'Game', pids: new Set([42]) };
  const run = () => {
    throw new Error('aw-next-clip must not record');
  };
  const made = [];
  class FakeReplay {
    constructor(options) {
      made.push(options);
    }
    enqueue() {
      return {};
    }
    stop() {}
    cancel() {}
  }
  const base = { clip: true, clipSeconds: 20, clipDir: 'C:\\Clips' };
  const recorder = clip.sync({ ...base, clipReplay: 'nvidia', clipReplayDelete: 'true' }, game, { platform: 'win32', run, helper: 'aw-next-clip.exe', DriverReplay: FakeReplay });
  assert.equal(recorder.engine, 'driver-replay');
  assert.equal(made[0].provider, 'nvidia');
  assert.equal(made[0].deleteOriginal, true);
  assert.equal(made[0].keepHistory, false);
  assert.deepEqual(made[0].exclude, ['C:\\Clips']);
  assert.equal(clip.isRecording(), true);
  assert.match(clip.trigger({ game: 'Game', achievement: 'Win', dir: 'C:\\Clips' }), /\.mp4$/);
  clip.stop();
  const spawned = [];
  const own = clip.sync(base, game, { platform: 'win32', run: (cmd, args) => {
    spawned.push(args);
    const { EventEmitter } = require('node:events');
    const child = new EventEmitter();
    child.stdout = new (require('node:stream').PassThrough)();
    child.stdin = { write() {}, end() {}, on() {} };
    child.kill = () => {};
    return child;
  }, helper: 'aw-next-clip.exe', clipPart: { settlePart: async () => {}, settleLeftovers: async () => {} } });
  assert.equal(own.engine, 'aw-next-clip', 'off by default: AW records as before');
  assert.equal(spawned.length, 1);
});
