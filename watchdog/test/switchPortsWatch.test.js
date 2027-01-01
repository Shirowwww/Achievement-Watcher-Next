'use strict';

/*
  A Switch game recompiled for PC writes its save: with TrophyNX's list shown, what it earned since
  watching began is announced once with that list's words, and the watcher of the port's own
  achievements stays silent; with the port's list shown, it is the other way round. Synthetic data.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { shortDelays } = require('../../test/helpers/shortDelays.js');

test.after(shortDelays({ 200: 20, 120: 20, 1000: 100 }));

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-switchportswatch-'));
process.env.AW_USER_DATA = path.join(temp, 'userdata');
process.env.APPDATA = path.join(temp, 'AppData', 'Roaming');
process.env.LOCALAPPDATA = path.join(temp, 'AppData', 'Local');
if (process.platform !== 'win32') {
  process.env.HOME = temp;
  process.env.XDG_DATA_HOME = process.env.APPDATA;
  process.env.XDG_CONFIG_HOME = path.join(temp, '.config');
}

const { publish, fakeFetch } = require('../../test/helpers/switchEmu.js');
const { makeLauncher, memoryList, unlock, write } = require('../../test/helpers/recompLauncher.js');
const { ODYSSEY, totkList, odysseyList, saveOf } = require('../../test/helpers/switchPorts.js');
const lists = require('../../app/parser/switchEmuLists.js');
const listChoice = require('../../app/parser/achievementListChoice.js');
const reset = require('../../app/parser/achievementReset.js');
const switchPorts = require('../../app/parser/switchPorts.js');
const watcher = require('../console/switchPortsWatch.js');
const launcherWatch = require('../console/recompLauncherWatch.js');
const { discover, seed, handleRecord, foldersToWatch, isSave } = watcher._internal;

test.after(() => {
  watcher.stop();
  launcherWatch.stop();
  fs.rmSync(temp, { recursive: true, force: true });
});

const context = (sources = {}) => {
  const sent = [];
  return {
    sent,
    options: {
      achievement: { lang: 'english' },
      achievement_source: { pcports: true, switchEmu: true, ...sources },
      notification: { notify: true, rumble: false },
      notification_transport: { mode: 'toast', websocket: false, winRT: true, balloon: false },
      notification_toast: { customToastAudio: '0', groupToast: false },
    },
    notify: async (payload) => {
      sent.push(payload);
    },
  };
};

async function waitFor(check, timeoutMs = 10000) {
  const started = Date.now();
  while (!check() && Date.now() - started < timeoutMs) await new Promise((resolve) => setTimeout(resolve, 50));
  return check();
}

const ODYSSEY_DUMP = { inputs: [{ formats: [{ extensions: ['nsp', 'xci'] }], check: { ids: [ODYSSEY] } }] };
const names = (ctx) => ctx.sent.map((payload) => payload.achievementDisplayName);
const launcher = makeLauncher(process.env.APPDATA);
const recordOf = (game) => discover().find((record) => record.data.game === game);

test.before(() => lists.refresh({ fetchImpl: fakeFetch(publish([totkList, odysseyList])) }));

test('a port already played is silent at start, then announces what its next save brings', async () => {
  const root = launcher.install('moons', 'Moons PC', { files: { 'OdysseyRecomp.exe': '' } });
  const save = path.join(root, 'save', 'File0.bin');
  write(save, saveOf('moon'));
  const record = recordOf('moons');
  const ctx = context();
  await seed(record);
  await handleRecord(record, ctx);
  assert.deepEqual(names(ctx), []);

  write(save, saveOf('moon', 'cappy'));
  await handleRecord(record, ctx);
  await handleRecord(record, ctx);
  assert.deepEqual(names(ctx), ['Hat Trick']);
  assert.equal(ctx.sent[0].gameDisplayName, 'Moons PC');
  assert.equal(ctx.sent[0].appid, 'recomplauncher-moons');
  assert.equal(ctx.sent[0].source, 'RecompLauncher');
  assert.equal(ctx.sent[0].achievementDescription, 'About Hat Trick');
});

test('after a reset from the library, what the save still proves stays quiet and the next unlock is announced', async () => {
  const root = launcher.install('again', 'Again PC', { manifest: ODYSSEY_DUMP });
  const save = path.join(root, 'save', 'File0.bin');
  write(save, saveOf('moon', 'cappy'));
  const record = recordOf('again');
  const ctx = context();
  await seed(record);

  reset.setUserDataPath(process.env.AW_USER_DATA);
  const game = { appid: record.appid, source: record.source, listName: 'TrophyNX' };
  const plan = reset.plan(game);
  assert.equal(plan.switchRecord.baselines.length, 1, "the Watchdog's baseline of this port is found");
  assert.equal(reset.run(plan).ok, true);
  // The player went back to an older save; the scan after the reset keeps what it proves.
  write(save, saveOf('moon'));
  switchPorts.currentState(record, { playtime: 0, lastplayed: 0 });
  await handleRecord(record, ctx);
  assert.deepEqual(names(ctx), []);
  write(save, saveOf('moon', 'cappy'));
  await handleRecord(record, ctx);
  assert.deepEqual(names(ctx), ['Hat Trick'], 'earned again, so announced again');
});

test("the list picked for a port decides which of the two watchers speaks", async () => {
  const root = launcher.install('hats', 'Hats PC', { files: { 'OdysseyRecomp.exe': '' } });
  launcher.list('hats', memoryList('hats', 'switch', [
    { id: 1, title: 'Own One', description: 'First', points: 5 },
    { id: 2, title: 'Own Two', description: 'Second', points: 5 },
  ]));
  launcher.saveStore();
  const save = path.join(root, 'save', 'File0.bin');
  write(save, saveOf());
  const ctx = context();
  const record = recordOf('hats');
  await seed(record);
  launcherWatch._internal.seedBaselines(launcher.dataDir, ctx.options.achievement_source);

  const now = Math.floor(Date.now() / 1000);
  launcher.store.unlocks.push(unlock('hats', 1, now));
  launcher.saveStore();
  write(save, saveOf('moon'));
  await launcherWatch._internal.handleChange(launcher.dataDir, ctx);
  await handleRecord(record, ctx);
  assert.deepEqual(names(ctx), ['Own One'], "the port's own list speaks first");

  listChoice.set(record.appid, listChoice.TROPHYNX);
  await handleRecord(record, ctx);
  assert.deepEqual(names(ctx), ['Own One'], 'what TrophyNX found before it was picked is not replayed');
  launcher.store.unlocks.push(unlock('hats', 2, now + 5));
  launcher.saveStore();
  write(save, saveOf('moon', 'cappy'));
  await launcherWatch._internal.handleChange(launcher.dataDir, ctx);
  await handleRecord(record, ctx);
  assert.deepEqual(names(ctx), ['Own One', 'Hat Trick']);

  listChoice.set(record.appid, listChoice.OWN);
  await launcherWatch._internal.handleChange(launcher.dataDir, ctx);
  assert.deepEqual(names(ctx), ['Own One', 'Hat Trick'], 'nothing is announced late once the choice goes back');
});

test('a running watcher sees a save folder made after it started, and a port installed since', async () => {
  const root = launcher.install('fresh', 'Fresh PC', { files: { 'OdysseyRecomp.exe': '' } });
  const ctx = context();
  await watcher.start(ctx);
  try {
    write(path.join(root, 'save', 'File0.bin'), saveOf('moon'));
    assert.ok(await waitFor(() => names(ctx).includes('First Moon')), 'the save folder did not exist at start');

    const later = launcher.install('later', 'Later PC', { files: { 'OdysseyRecomp.exe': '' } });
    await watcher.rescan();
    write(path.join(later, 'save', 'File0.bin'), saveOf('cappy'));
    assert.ok(await waitFor(() => ctx.sent.some((payload) => payload.appid === 'recomplauncher-later')));
  } finally {
    watcher.stop();
  }
});

test('a save folder nobody named is followed once the game makes it, at once or after a scan', async () => {
  const first = launcher.install('unnamed', 'Super Mario Odyssey', { files: { 'renamed.exe': '' }, manifest: ODYSSEY_DUMP });
  const moved = launcher.install('moved', 'Super Mario Odyssey', { files: { 'renamed.exe': '' }, manifest: ODYSSEY_DUMP });
  fs.mkdirSync(path.join(moved, 'save'), { recursive: true });
  const ctx = context();
  const told = (appid) => ctx.sent.some((payload) => payload.appid === appid);
  await watcher.start(ctx);
  try {
    write(path.join(first, 'saves', 'File0.bin'), saveOf('moon'));
    assert.ok(await waitFor(() => told('recomplauncher-unnamed')), 'no folder existed at start');

    fs.mkdirSync(path.join(moved, 'saves'), { recursive: true });
    await watcher.rescan();
    write(path.join(moved, 'saves', 'File0.bin'), saveOf('cappy'));
    assert.ok(await waitFor(() => told('recomplauncher-moved')), 'another one existed at start');
  } finally {
    watcher.stop();
  }
});

test('a card another one replaces on the same save stops announcing', async () => {
  const root = launcher.install('replaced', 'Replaced PC', { files: { 'totk.exe': '', 'totk.ini': '' } });
  const save = path.join(root, 'profile', 'save', 'slot_00', 'progress.sav');
  write(save, saveOf('shrine'));
  const ctx = context();
  await watcher.start(ctx);
  try {
    assert.ok(recordOf('replaced'), 'the launcher card stands for it first');
    await handleRecord(recordOf('replaced'), ctx);
    write(path.join(root, 'profile', 'achievements', 'goals.ini'), '');
    const port = discover().find((record) => record.appid === 'pcports-totk');
    assert.ok(port, 'then the port has a list of its own');
    listChoice.set(port.appid, listChoice.TROPHYNX);
    await watcher.rescan();
    write(save, saveOf('shrine', 'sword'));
    assert.ok(await waitFor(() => names(ctx).includes('The Blade')));
    await new Promise((resolve) => setTimeout(resolve, 1800));
    assert.deepEqual(ctx.sent.filter((payload) => payload.achievementDisplayName === 'The Blade').map((payload) => payload.appid), ['pcports-totk']);
  } finally {
    watcher.stop();
  }
});

test('a save folder that is a link is followed wherever it leads', async () => {
  const root = launcher.install('linked', 'Linked PC', { files: { 'OdysseyRecomp.exe': '' } });
  const real = path.join(temp, 'Backup', 'linked save');
  fs.mkdirSync(real, { recursive: true });
  fs.symlinkSync(real, path.join(root, 'save'), 'junction');
  const ctx = context();
  await watcher.start(ctx);
  try {
    write(path.join(root, 'save', 'File0.bin'), saveOf('moon'));
    assert.ok(await waitFor(() => ctx.sent.some((payload) => payload.appid === 'recomplauncher-linked')));
  } finally {
    watcher.stop();
  }
});

test('nothing is watched with the lists or the ports turned off', async () => {
  for (const off of [{ switchEmu: false }, { pcports: false }]) {
    const ctx = context(off);
    await watcher.start(ctx);
    await handleSave('moons', 'hours');
    await new Promise((resolve) => setTimeout(resolve, 1800));
    assert.deepEqual(names(ctx), []);
    watcher.stop();
  }
});

async function handleSave(game, ...met) {
  const [dir] = recordOf(game).data.trophynx.roots;
  write(path.join(dir, 'File0.bin'), saveOf('moon', 'cappy', ...met));
}

test('a cache or a backup written beside the save is no save', () => {
  const record = recordOf('moons');
  const dir = path.join(temp, 'port data');
  const seen = (...parts) => {
    const file = path.join(dir, ...parts);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    return isSave(record, dir, file);
  };
  assert.equal(seen('save', 'File0.bin'), true);
  assert.equal(seen('save', 'File0.bin', '..'), true, 'a folder that may hold one');
  assert.equal(seen('shader_cache', 'File0.bin'), false);
  assert.equal(seen('save-backup', 'File0.bin'), false);
  assert.equal(seen('settings.ini'), false);
});

test('two nested save folders are watched once', () => {
  const outer = path.join(temp, 'nested');
  const inner = path.join(outer, 'save');
  fs.mkdirSync(inner, { recursive: true });
  assert.deepEqual(foldersToWatch({ roots: [inner, outer, path.join(temp, 'missing')], named: [inner] }), [outer]);
});
