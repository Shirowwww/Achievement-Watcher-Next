'use strict';

/*
  The RPCS3 watcher end to end, on the layout of a real report: a portable RPCS3 kept in a saved
  folder on the Desktop, an older copy nested inside it and saved too. Every install the library
  reads is watched, a trophy set whose TROPUSR.DAT appears after start (first play, or a reset that
  deleted it) still notifies, and a start with nothing to watch says so.
*/
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { shortDelays } = require('../../test/helpers/shortDelays.js');

// The product's pauses (node-watch's flush, the two stable samples, the reset confirmation), shortened.
test.after(shortDelays({ 200: 20, 120: 20, 1000: 100 }));

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-rpcs3live-'));
// Baselines go to the Watchdog's user data and the Linux build's folder is read from XDG: keep both in the fixture.
const saved = { AW_USER_DATA: process.env.AW_USER_DATA, XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME };
process.env.AW_USER_DATA = path.join(temp, 'userData');
process.env.XDG_CONFIG_HOME = path.join(temp, 'xdg-config');

const debug = require(path.join(__dirname, '..', 'util', 'log.js'));
const rpcs3Watch = require(path.join(__dirname, '..', 'console', 'rpcs3Watch.js'));
const { discover, discoverRoots } = rpcs3Watch._internal;

test.after(() => {
  rpcs3Watch.stop();
  for (const [key, value] of Object.entries(saved)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  fs.rmSync(temp, { recursive: true, force: true });
});

const SCHEMA = `<?xml version="1.0"?>
<trophyconf>
  <title-name>inFamous</title-name>
  <trophy id="000" hidden="no" ttype="P"><name>Platinum</name><detail>Get all</detail></trophy>
  <trophy id="001" hidden="no" ttype="B"><name>Good Karma</name><detail>Help someone</detail></trophy>
</trophyconf>`;

// TROPUSR.DAT as the reader expects it: header, two delimiters, trophy records, then state records.
function userData(unlockedIds) {
  const delim = Buffer.from('0400000050', 'hex');
  const ids = [0, 1];
  const records = ids.map((id) => {
    const record = Buffer.alloc(20, 0);
    record.writeInt32BE(id, 0);
    record.writeUInt32BE(0xffffffff, 16);
    return record;
  });
  for (const id of ids) {
    const state = Buffer.alloc(0x50, 0);
    state.writeInt32BE(unlockedIds.includes(id) ? 1 : 0, 12);
    records.push(state);
  }
  const chunks = [Buffer.from('818F54AD', 'hex'), delim, delim];
  records.forEach((record, index) => chunks.push(...(index > 0 ? [delim, record] : [record])));
  return Buffer.concat(chunks);
}

function trophySet(install, appid, unlockedIds) {
  const dir = path.join(install, 'dev_hdd0', 'home', '00000001', 'trophy', appid);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'TROPCONF.SFM'), SCHEMA, 'utf8');
  if (unlockedIds) fs.writeFileSync(path.join(dir, 'TROPUSR.DAT'), userData(unlockedIds));
  return dir;
}

// Desktop/RPCS3 with Desktop/RPCS3/rpcs3_old inside it, both saved, the old copy listed first.
function desktopLayout(name, { current, old }) {
  const install = path.join(temp, name, 'Desktop', 'RPCS3');
  const oldInstall = path.join(install, 'rpcs3_old');
  fs.mkdirSync(oldInstall, { recursive: true });
  fs.writeFileSync(path.join(install, 'rpcs3.exe'), 'x');
  fs.writeFileSync(path.join(oldInstall, 'rpcs3.exe'), 'x');
  const currentSet = trophySet(install, current.appid, current.unlocked);
  const oldSet = trophySet(oldInstall, old.appid, old.unlocked);
  fs.mkdirSync(path.join(process.env.AW_USER_DATA, 'cfg'), { recursive: true });
  fs.writeFileSync(
    path.join(process.env.AW_USER_DATA, 'cfg', 'userdir.db'),
    JSON.stringify([
      { path: oldInstall, enabled: true },
      { path: install, enabled: true },
    ])
  );
  return { install, oldInstall, currentSet, oldSet };
}

function context() {
  const sent = [];
  return {
    sent,
    options: {
      achievement: { lang: 'english' },
      notification: { notify: true, rumble: false },
      notification_transport: { mode: 'toast', websocket: false, winRT: true, balloon: false },
      notification_toast: { customToastAudio: '0', groupToast: false },
    },
    notify: async (payload) => {
      sent.push(payload);
    },
  };
}

async function waitFor(condition, ms = 8000) {
  const end = Date.now() + ms;
  while (Date.now() < end && !condition()) await new Promise((resolve) => setTimeout(resolve, 50));
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 100));
// Well past node-watch's flush and the two samples that call a file stable, both shortened above.
const QUIET_MS = 250;

test('both installs of the Desktop layout are found, every copy of a game included', () => {
  const layout = desktopLayout('discovery', { current: { appid: 'NPWR90001_00', unlocked: [] }, old: { appid: 'NPWR90001_00', unlocked: [1] } });
  const userdir = path.join(process.env.AW_USER_DATA, 'cfg', 'userdir.db');

  const roots = discoverRoots(userdir, []);
  const sets = discover(userdir, []).map((target) => target.trophyDir);

  assert.equal(roots.length, 2);
  assert.ok(sets.includes(layout.currentSet), 'the copy RPCS3 plays is watched');
  assert.ok(sets.includes(layout.oldSet), 'the nested old copy is watched too');
});

test('a game first played in one install notifies trophies the other install already had', async () => {
  const layout = desktopLayout('firstplay', { current: { appid: 'NPWR90009_00', unlocked: null }, old: { appid: 'NPWR90009_00', unlocked: [1] } });
  const ctx = context();
  await rpcs3Watch.start(ctx);
  try {
    await settle();
    fs.writeFileSync(path.join(layout.currentSet, 'TROPUSR.DAT'), userData([1]));
    await waitFor(() => ctx.sent.length > 0);
    assert.deepEqual(ctx.sent.map((payload) => payload.achievementDisplayName), ['Good Karma']);
  } finally {
    rpcs3Watch.stop();
  }
});

test('an unlock written to the current install notifies, with the old copy listed first', async () => {
  const layout = desktopLayout('unlock', { current: { appid: 'NPWR90002_00', unlocked: [] }, old: { appid: 'NPWR90002_00', unlocked: [] } });
  const ctx = context();
  await rpcs3Watch.start(ctx);
  try {
    await settle();
    fs.writeFileSync(path.join(layout.currentSet, 'TROPUSR.DAT'), userData([1]));
    await waitFor(() => ctx.sent.length > 0);
    assert.deepEqual(
      ctx.sent.map((payload) => [payload.appid, payload.achievementDisplayName]),
      [['NPWR90002_00', 'Good Karma']]
    );
  } finally {
    rpcs3Watch.stop();
  }
});

// The report: AW's reset deleted TROPUSR.DAT, the Watchdog restarted before the game ran again.
test('a trophy set with no TROPUSR.DAT at start notifies once RPCS3 writes it again', async () => {
  const layout = desktopLayout('after-reset', { current: { appid: 'NPWR90003_00', unlocked: null }, old: { appid: 'NPWR90004_00', unlocked: [] } });
  const ctx = context();
  await rpcs3Watch.start(ctx);
  try {
    await settle();
    // RPCS3 regenerates the file locked when the game registers its trophies, then records an unlock.
    fs.writeFileSync(path.join(layout.currentSet, 'TROPUSR.DAT'), userData([]));
    await new Promise((resolve) => setTimeout(resolve, QUIET_MS));
    assert.equal(ctx.sent.length, 0, 'a freshly generated file announces nothing');
    fs.writeFileSync(path.join(layout.currentSet, 'TROPUSR.DAT'), userData([1]));
    await waitFor(() => ctx.sent.length > 0);
    assert.deepEqual(
      ctx.sent.map((payload) => [payload.appid, payload.achievementDisplayName]),
      [['NPWR90003_00', 'Good Karma']]
    );
  } finally {
    rpcs3Watch.stop();
  }
});

test('a set already on disk at start is not replayed on its first write', async () => {
  const layout = desktopLayout('known', { current: { appid: 'NPWR90005_00', unlocked: [1] }, old: { appid: 'NPWR90006_00', unlocked: [] } });
  const ctx = context();
  await rpcs3Watch.start(ctx);
  try {
    await settle();
    fs.writeFileSync(path.join(layout.currentSet, 'TROPUSR.DAT'), userData([1]));
    await new Promise((resolve) => setTimeout(resolve, QUIET_MS));
    assert.equal(ctx.sent.length, 0);
  } finally {
    rpcs3Watch.stop();
  }
});

test('the same holds for an install saved through a link to its folder', async () => {
  const layout = desktopLayout('linked', { current: { appid: 'NPWR90007_00', unlocked: [1] }, old: { appid: 'NPWR90008_00', unlocked: [] } });
  const link = path.join(temp, 'rpcs3-link');
  fs.symlinkSync(layout.install, link, 'junction');
  fs.writeFileSync(path.join(process.env.AW_USER_DATA, 'cfg', 'userdir.db'), JSON.stringify([{ path: link, enabled: true }]));
  const ctx = context();
  await rpcs3Watch.start(ctx);
  try {
    await settle();
    fs.writeFileSync(path.join(layout.currentSet, 'TROPUSR.DAT'), userData([1]));
    await new Promise((resolve) => setTimeout(resolve, QUIET_MS));
    assert.equal(ctx.sent.length, 0, 'an old trophy is not announced');
    fs.writeFileSync(path.join(layout.currentSet, 'TROPUSR.DAT'), userData([0, 1]));
    await waitFor(() => ctx.sent.length > 0);
    assert.deepEqual(ctx.sent.map((payload) => payload.achievementDisplayName), ['Platinum']);
  } finally {
    rpcs3Watch.stop();
  }
});

test('a start with no trophy folder logs one line instead of returning silently', async (t) => {
  fs.mkdirSync(path.join(process.env.AW_USER_DATA, 'cfg'), { recursive: true });
  fs.writeFileSync(path.join(process.env.AW_USER_DATA, 'cfg', 'userdir.db'), JSON.stringify([{ path: path.join(temp, 'empty'), enabled: true }]));
  const lines = [];
  t.mock.method(debug, 'log', (line) => lines.push(String(line)));
  try {
    await rpcs3Watch.start(context());
  } finally {
    rpcs3Watch.stop();
  }
  assert.equal(lines.filter((line) => line.startsWith('[rpcs3] no trophy folder found')).length, 1);
});
