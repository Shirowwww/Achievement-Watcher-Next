'use strict';

/*
  A watched folder on a NAS that is off holds each call for about 20 s. The Watchdog looks for new
  games and missing folders every few seconds in the thread that announces unlocks, so it must
  never touch such a folder there: it asks the share first, and leaves it out while it is silent.
*/
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../../test/helpers/tempDir');

const NAS = process.platform === 'win32' ? '\\\\aw-nas.invalid\\games' : '/mnt/aw-nas/games';
const onNas = (target) => /aw-nas/.test(String(target));

const temp = makeTempDir('aw-folder-reach-');
Object.assign(process.env, { AW_USER_DATA: path.join(temp, 'userData'), APPDATA: path.join(temp, 'Roaming'), LOCALAPPDATA: path.join(temp, 'Local'), PROGRAMDATA: path.join(temp, 'ProgramData') });
const cfg = path.join(temp, 'userData', 'cfg');
fs.mkdirSync(cfg, { recursive: true });
fs.writeFileSync(path.join(cfg, 'userdir.db'), JSON.stringify([{ path: NAS, enabled: true, notify: true }]));
fs.writeFileSync(path.join(cfg, 'librarydirs.db'), JSON.stringify([{ path: NAS, enabled: true }]));

const { answering } = require('../util/folderReach.js');
const kit = require('../console/watcherKit.js');

// The share never answers until `answer` is called; every call the Watchdog's own thread makes on it is noted.
function silentShare(t, isSilent = onNas) {
  const { stat } = fs.promises;
  const held = [];
  const asked = [];
  t.mock.method(fs.promises, 'stat', (target, ...rest) => {
    if (!isSilent(target)) return stat(target, ...rest);
    asked.push(target);
    return new Promise((resolve) => held.push(resolve));
  });
  const blocking = [];
  for (const name of ['statSync', 'existsSync', 'readdirSync', 'lstatSync', 'accessSync']) {
    const real = fs[name];
    t.mock.method(fs, name, (target, ...rest) => {
      if (onNas(target)) blocking.push(`${name} ${target}`);
      return real(target, ...rest);
    });
  }
  return { asked, blocking, answer: () => held.splice(0).forEach((resolve) => resolve({})) };
}

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test('a share that does not answer is left out, asked once at a time, and back once it does', async (t) => {
  const share = silentShare(t);
  const missing = path.join(temp, 'not-created-yet');

  const [first, second] = await Promise.all([answering([NAS, temp, missing]), answering([NAS])]);
  assert.deepEqual([...first], [temp, missing], 'a missing folder of a drive that answers is no silent one');
  assert.deepEqual([...second], []);
  assert.equal(share.asked.length, 1);

  share.answer();
  await pause(10);
  const again = answering([NAS]);
  await pause(10);
  share.answer();
  assert.deepEqual([...(await again)], [NAS]);
});

test('a share that refuses access to its root has answered: a folder in it can still be readable', async (t) => {
  t.mock.method(fs.promises, 'stat', async () => {
    throw Object.assign(new Error('refused'), { code: 'EPERM' });
  });
  assert.deepEqual([...(await answering([NAS]))], [NAS]);
});

test('the shares of one machine are asked one at a time', { skip: process.platform !== 'win32' }, async (t) => {
  const share = silentShare(t);
  const shares = ['a', 'b', 'c', 'd'].map((name) => `\\\\aw-nas.invalid\\${name}`);

  assert.deepEqual([...(await answering([...shares, temp]))], [temp]);
  assert.equal(share.asked.length, 1);

  for (let turn = 0; turn < shares.length; turn += 1) {
    share.answer();
    await pause(10);
  }
  assert.equal(share.asked.length, shares.length, 'each one had its turn');
});

for (const name of ['xeniaWatch', 'shadps4Watch', 'x360ProfileWatch', 'x360RecompWatch']) {
  test(`${name} looks for new games without waiting on a silent share`, async (t) => {
    t.mock.timers.enable({ apis: ['setInterval'] });
    const watcher = require(`../console/${name}.js`);
    t.after(() => watcher.stop());
    await watcher.start({
      options: { achievement_source: {}, achievement: { lang: 'english' }, notification: { notify: true }, notification_transport: {}, notification_toast: {} },
      notify: async () => {},
    });
    const share = silentShare(t);

    t.mock.timers.tick(10 * 60 * 1000);
    await pause(1300);

    assert.ok(share.asked.length > 0, 'the share was asked');
    assert.deepEqual(share.blocking, []);
    share.answer();
  });
}

test('a folder lost with its share is not looked for on the spot', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const root = path.join(temp, 'aw-nas-saves');
  fs.mkdirSync(root);
  const list = kit.createWatcherList('reach-test', { warn: () => {} });
  t.after(() => list.closeAll());
  const watcher = list.open(root, { recursive: false }, () => {});
  // Every share, since on Windows it is the drive of `root` that is asked.
  const share = silentShare(t, () => true);

  watcher.emit('lost');
  t.mock.timers.tick(3000);
  await pause(1300);

  assert.equal(share.asked.length, 1);
  assert.deepEqual(share.blocking, []);
  share.answer();
});

test('a save folder waited for on a silent share does not hold the Watchdog', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const source = fs.readFileSync(path.join(__dirname, '..', 'watchdog.js'), 'utf8');
  const start = source.indexOf('  watchForNewRoots: function (missing) {');
  const method = source.slice(start, source.indexOf('\n  },', start) + 4);
  const watched = [];
  const local = path.join(temp, 'created-later');
  const self = new Function('fs', 'debug', 'answering', 'NEW_ROOT_POLL_MS', 'HOST_POLL_MS', `return { nextWatchIndex: 1, ${method} };`)(fs, { log() {} }, answering, 5000, Infinity);
  self.watch = (index, dir) => watched.push(dir);
  t.after(() => clearInterval(self.newRootTimer));
  const share = silentShare(t);

  self.watchForNewRoots([{ dir: NAS }, { dir: local }]);
  fs.mkdirSync(local);
  t.mock.timers.tick(5000);
  await pause(1300);

  assert.deepEqual(watched, [local], 'the folder beside it is followed all the same');
  assert.deepEqual(share.blocking, []);
  assert.deepEqual(self.pendingRoots.map(({ dir }) => dir), [NAS], 'and the share is still waited for');
  share.answer();
});
