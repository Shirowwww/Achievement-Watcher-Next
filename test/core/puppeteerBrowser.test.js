'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const { EventEmitter } = require('node:events');
const { makeTempDir } = require('../helpers/tempDir');

const pb = require('../../app/util/puppeteerBrowser.js');

const APP = path.join(__dirname, '../../app');
const noWait = async () => {};
const busy = () => Object.assign(new Error('EBUSY: resource busy or locked'), { code: 'EBUSY' });

function fakeBrowser() {
  const browser = new EventEmitter();
  const proc = new EventEmitter();
  proc.exitCode = null;
  proc.signalCode = null;
  browser.process = () => proc;
  return { browser, proc };
}

test('a profile that stays locked costs a fixed number of passes, whatever its depth (#191)', async () => {
  let passes = 0;
  const options = [];
  const gone = await pb.removeProfileDir(path.join(os.tmpdir(), `${pb.PROFILE_PREFIX}locked`), {
    rm: async (dir, opts) => {
      passes += 1;
      options.push(opts);
      throw busy();
    },
    wait: noWait,
  });
  assert.equal(gone, false);
  assert.equal(passes, pb.REMOVE_ATTEMPTS);
  // Node's own rm retries per folder level when maxRetries > 0: the same storm as rimraf 3.
  assert.ok(options.every((o) => o.recursive === true && o.maxRetries === 0));
});

test('removeProfileDir never touches a folder that is not one of its profiles', async () => {
  let called = false;
  const rm = async () => {
    called = true;
  };
  assert.equal(await pb.removeProfileDir(os.tmpdir(), { rm, wait: noWait }), false);
  assert.equal(await pb.removeProfileDir(path.join(os.tmpdir(), 'puppeteer_dev_profile-abc'), { rm, wait: noWait }), false);
  assert.equal(await pb.removeProfileDir(undefined, { rm, wait: noWait }), false);
  assert.equal(called, false);
});

test('a real deep profile is removed in one pass', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), pb.PROFILE_PREFIX));
  const deep = path.join(dir, 'Default', 'Storage', 'ext', 'id', 'def', 'Local Storage', 'leveldb');
  fs.mkdirSync(deep, { recursive: true });
  for (const name of ['000003.log', 'LOG', 'MANIFEST-000001', 'LOCK']) fs.writeFileSync(path.join(deep, name), 'x');
  assert.equal(await pb.removeProfileDir(dir), true);
  assert.equal(fs.existsSync(dir), false);
});

test('launchWithProfile gives the browser its own profile and removes it after the process exits', async () => {
  const { browser, proc } = fakeBrowser();
  let launchedWith = null;
  const removed = [];
  const remove = async (dir) => {
    removed.push(dir);
    return true;
  };
  const result = await pb.launchWithProfile(
    {
      launch: async (options) => {
        launchedWith = options;
        return browser;
      },
    },
    { headless: true },
    { root: 'T', mkdtemp: async (prefix) => `${prefix}X1`, remove }
  );
  assert.equal(result, browser);
  assert.equal(launchedWith.headless, true);
  assert.equal(launchedWith.userDataDir, path.join('T', `${pb.PROFILE_PREFIX}X1`));

  browser.emit('disconnected');
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(removed, [], 'nothing is removed while the browser process still runs');
  proc.exitCode = 0;
  proc.emit('exit', 0);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(removed, [launchedWith.userDataDir]);

  browser.emit('disconnected');
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(removed.length, 1, 'a profile is cleaned once, never polled');
});

test('a failed launch removes its profile and rethrows', async () => {
  const removed = [];
  await assert.rejects(
    pb.launchWithProfile(
      {
        launch: async () => {
          throw new Error('Failed to launch the browser process');
        },
      },
      {},
      {
        root: 'T',
        mkdtemp: async (prefix) => `${prefix}X2`,
        killOn: async () => {},
        remove: async (dir) => {
          removed.push(dir);
          return true;
        },
      }
    ),
    /Failed to launch/
  );
  assert.deepEqual(removed, [path.join('T', `${pb.PROFILE_PREFIX}X2`)]);
});

test('waitForExit gives up after its timeout', async () => {
  const { proc } = fakeBrowser();
  const started = Date.now();
  await pb.waitForExit(proc, 20);
  assert.ok(Date.now() - started < 1000);
  assert.equal(proc.listenerCount('exit'), 0);
});

test('sweepStaleProfiles removes only old folders of its own, one pass each', async () => {
  const now = Date.now();
  const ages = {
    [`${pb.PROFILE_PREFIX}old`]: pb.STALE_PROFILE_MS + 1000,
    [`${pb.PROFILE_PREFIX}fresh`]: 1000,
    'puppeteer_dev_profile-old': pb.STALE_PROFILE_MS * 10,
    'other-old': pb.STALE_PROFILE_MS * 10,
  };
  const calls = [];
  const removed = await pb.sweepStaleProfiles({
    root: 'T',
    now,
    readdir: async () => Object.keys(ages),
    stat: async (dir) => ({ isDirectory: () => true, mtimeMs: now - ages[path.basename(dir)] }),
    remove: async (dir, opts) => {
      calls.push([dir, opts]);
      return true;
    },
  });
  assert.equal(removed, 1);
  assert.deepEqual(calls, [[path.join('T', `${pb.PROFILE_PREFIX}old`), { attempts: 1 }]]);
});

test('the sweep also clears dead stealth-plugin profiles, never an unmarked, fresh or unreadable-lock one', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-sweep-'));
  const old = (Date.now() - pb.STALE_PROFILE_MS - 60000) / 1000;
  const make = (name, files, ageSeconds = old) => {
    const dir = path.join(root, name);
    fs.mkdirSync(path.join(dir, 'Default'), { recursive: true });
    for (const file of files) fs.writeFileSync(path.join(dir, file), 'x');
    fs.utimesSync(dir, ageSeconds, ageSeconds);
    return dir;
  };
  try {
    const dead = make('puppeteer_dev_profile-Jhn6ns', ['DevToolsActivePort', 'Local State']);
    const liveLinux = make('puppeteer_dev_profile-Ab12Cd', ['DevToolsActivePort', 'SingletonLock']);
    const unmarked = make('puppeteer_dev_profile-9R1Lbr', ['Local State']);
    const fresh = make('puppeteer_dev_profile-NewOne', ['DevToolsActivePort'], Date.now() / 1000);
    const otherName = make('puppeteer_dev_profile-longer-name', ['DevToolsActivePort']);
    const removed = await pb.sweepStaleProfiles({ root });
    assert.equal(removed, 1);
    assert.equal(fs.existsSync(dead), false);
    for (const kept of [liveLinux, unmarked, fresh, otherName]) assert.ok(fs.existsSync(kept), `${path.basename(kept)} must stay`);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('several stale profiles with a leftover lockfile and no live browser are all removed (#295)', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-sweep-'));
  const ageSeconds = (Date.now() - pb.STALE_PROFILE_MS - 60000) / 1000;
  const make = (name, seconds) => {
    const dir = path.join(root, name);
    fs.mkdirSync(path.join(dir, 'Default', 'Cache'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'lockfile'), '');
    fs.writeFileSync(path.join(dir, 'Default', 'Cache', 'data_0'), 'x');
    fs.utimesSync(dir, seconds, seconds);
    return dir;
  };
  try {
    const stale = ['A1b2C3', 'D4e5F6', 'G7h8I9', 'J0k1L2', 'M3n4O5', 'P6q7R8'].map((id) => make(`${pb.PROFILE_PREFIX}${id}`, ageSeconds));
    const starting = make(`${pb.PROFILE_PREFIX}Fresh1`, Date.now() / 1000);
    assert.equal(await pb.sweepStaleProfiles({ root }), stale.length);
    for (const dir of stale) assert.equal(fs.existsSync(dir), false, `${path.basename(dir)} must go`);
    assert.ok(fs.existsSync(starting), 'a folder of a browser still starting stays');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('the sweep keeps a profile its browser still holds and takes the others', async () => {
  const now = Date.now();
  const removed = [];
  const count = await pb.sweepStaleProfiles({
    root: 'T',
    now,
    readdir: async () => [`${pb.PROFILE_PREFIX}live`, `${pb.PROFILE_PREFIX}dead`],
    stat: async () => ({ isDirectory: () => true, mtimeMs: now - pb.STALE_PROFILE_MS - 1 }),
    held: async (dir) => path.basename(dir).endsWith('live'),
    remove: async (dir) => {
      removed.push(path.basename(dir));
      return true;
    },
  });
  assert.equal(count, 1);
  assert.deepEqual(removed, [`${pb.PROFILE_PREFIX}dead`]);
});

test('heldByBrowser tells a running browser from a leftover lock', async () => {
  const sharing = async () => {
    throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' });
  };
  const missing = async () => {
    throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
  };
  const openable = async () => ({ close: async () => {} });
  const gone = () => {
    throw Object.assign(new Error('ESRCH'), { code: 'ESRCH' });
  };
  const alive = () => true;
  const denied = () => {
    throw Object.assign(new Error('EPERM'), { code: 'EPERM' });
  };
  const link = (target) => async () => target;
  const notALink = async () => {
    throw Object.assign(new Error('EINVAL'), { code: 'EINVAL' });
  };
  const check = (ops) => pb.heldByBrowser('T', { open: missing, readlink: missing, kill: alive, ...ops });

  assert.equal(await check({ open: sharing }), true, 'Windows: lockfile still open in a browser');
  assert.equal(await check({ open: openable }), false, 'Windows: lockfile left by a killed browser');
  assert.equal(await check({}), false, 'no lock at all');
  assert.equal(await check({ readlink: link('host-4242') }), true, 'Linux: its pid runs');
  assert.equal(await check({ readlink: link('host-4242'), kill: gone }), false, 'Linux: its pid is gone');
  assert.equal(await check({ readlink: link('host-4242'), kill: denied }), true, 'Linux: its pid runs under another user');
  assert.equal(await check({ readlink: link('garbled') }), true, 'an unreadable lock errs on the safe side');
  assert.equal(await check({ readlink: notALink }), true, 'a lock that is not a link errs on the safe side');
});

test('every browser launch gets the caller options plus the cache caps', async () => {
  const { browser } = fakeBrowser();
  let launchedWith = null;
  await pb.launchWithProfile(
    {
      launch: async (options) => {
        launchedWith = options;
        return browser;
      },
    },
    { args: ['--no-first-run'] },
    { root: 'T', mkdtemp: async (prefix) => `${prefix}C1`, remove: async () => true }
  );
  assert.deepEqual(launchedWith.args, ['--no-first-run', ...pb.CACHE_ARGS]);
  assert.ok(pb.CACHE_ARGS.some((arg) => arg.startsWith('--disk-cache-size=')));
  pb.disposeBrowsersSync({ rmSync: () => {}, pause: () => {} });
});

test('quitting kills a running browser and removes its profile without waiting', async () => {
  const { browser, proc } = fakeBrowser();
  const killed = [];
  proc.kill = (signal) => killed.push(signal);
  await pb.launchWithProfile(
    { launch: async () => browser },
    {},
    { root: 'T', mkdtemp: async (prefix) => `${prefix}Q1`, remove: async () => true }
  );
  const removed = [];
  const rmSync = (dir) => removed.push(dir);
  pb.disposeBrowsersSync({ rmSync, pause: () => {} });
  assert.deepEqual(killed, ['SIGKILL']);
  assert.deepEqual(removed, [path.join('T', `${pb.PROFILE_PREFIX}Q1`)]);
  pb.disposeBrowsersSync({ rmSync, pause: () => {} });
  assert.equal(removed.length, 1, 'a browser is disposed of once');
});

test('quitting retries a busy profile a few times, then leaves it to the sweep without throwing', async () => {
  const { browser } = fakeBrowser();
  await pb.launchWithProfile(
    { launch: async () => browser },
    {},
    { root: 'T', mkdtemp: async (prefix) => `${prefix}Q2`, remove: async () => true }
  );
  let passes = 0;
  let pauses = 0;
  pb.disposeBrowsersSync({
    rmSync: () => {
      passes += 1;
      throw busy();
    },
    pause: () => {
      pauses += 1;
    },
  });
  assert.equal(passes, 3);
  assert.equal(pauses, 2);
});

test('the background sweep runs at most once per interval, at every launch or startup', async () => {
  const start = Date.now() + 1e12;
  let sweeps = 0;
  const sweep = async () => {
    sweeps += 1;
    return 2;
  };
  const logged = [];
  const log = (line) => logged.push(line);
  pb.sweepProfilesInBackground({ now: start, sweep, log });
  pb.sweepProfilesInBackground({ now: start + 1000, sweep, log });
  assert.equal(sweeps, 1);
  pb.sweepProfilesInBackground({ now: start + 11 * 60 * 1000, sweep, log });
  assert.equal(sweeps, 2);
  await new Promise((resolve) => setImmediate(resolve));
  assert.match(logged[0], /removed 2 browser profile/);
});

test('a close waits for the scrapes handed a slot while it drains, within its deadline', async () => {
  const leases = new Set();
  const lease = (ms, then) => {
    const p = new Promise((resolve) => setTimeout(resolve, ms)).then(() => {
      leases.delete(p);
      if (then) then();
    });
    leases.add(p);
    return p;
  };
  // The first scrape hands its slot to a queued one as it ends, as acquirePuppeteerSlot does.
  let handedOver = null;
  lease(20, () => {
    handedOver = lease(30);
  });
  const started = Date.now();
  await pb.waitForLeases(leases, 5000);
  assert.ok(handedOver, 'the queued scrape got its slot');
  assert.equal(leases.size, 0, 'and the close waited for it too');
  assert.ok(Date.now() - started < 1000);

  lease(10000);
  const bounded = Date.now();
  await pb.waitForLeases(leases, 50);
  assert.ok(Date.now() - bounded < 1000, 'a wedged scrape never holds the close past its deadline');
});

test('three scrapes asking together share one launch (#191)', async () => {
  let opens = 0;
  const single = pb.createSingleBrowser(async () => {
    opens += 1;
    await new Promise((resolve) => setTimeout(resolve, 10));
    return { id: opens };
  });
  const sessions = await Promise.all([single.get(), single.get(), single.get()]);
  assert.equal(opens, 1);
  assert.ok(sessions.every((s) => s === sessions[0]));
});

test('a close during a launch closes the browser that launch produces', async () => {
  let release;
  const single = pb.createSingleBrowser(() => new Promise((resolve) => (release = resolve)));
  const pending = single.get();
  const shut = [];
  const closing = single.close(async (session) => shut.push(session));
  assert.equal(single.isOpen(), false);
  release({ id: 'late' });
  await closing;
  await pending;
  assert.deepEqual(shut, [{ id: 'late' }]);
});

test('after a close or a failed launch the next request launches again', async () => {
  let opens = 0;
  const single = pb.createSingleBrowser(async () => {
    opens += 1;
    if (opens === 1) throw new Error('launch failed');
    return { id: opens };
  });
  await assert.rejects(single.get(), /launch failed/);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(single.isOpen(), false);
  assert.deepEqual(await single.get(), { id: 2 });
  await single.close(async () => {});
  assert.deepEqual(await single.get(), { id: 3 });
});

test('every Puppeteer browser in the app is launched through launchWithProfile', () => {
  const sources = ['electron/init.js', 'parser/exophase.js'].map((file) => [file, fs.readFileSync(path.join(APP, file), 'utf8')]);
  for (const [file, text] of sources) {
    assert.ok(!/puppeteer\.launch\(/.test(text), `${file} launches a browser without its own profile`);
    assert.ok(!/puppeteer\.use\(/.test(text), `${file} registers the stealth plugin again`);
    assert.ok(!/require\('puppeteer-extra'\)/.test(text), `${file} reaches puppeteer-extra around getPuppeteer`);
  }
});

const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
const idle = (...args) => spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)', '--', ...args], { stdio: 'ignore', windowsHide: true });
const exited = (child) => (child.exitCode !== null || child.signalCode !== null ? Promise.resolve() : new Promise((resolve) => child.once('exit', resolve)));
const deadPid = () => spawnSync(process.execPath, ['-e', '']).pid;

test('a failed launch kills the browser it left on its profile, and no other', async () => {
  const root = makeTempDir('aw-launch-');
  const others = [idle('--user-data-dir=C:\\Users\\me\\Edge\\User Data'), idle(`--user-data-dir=${path.join(root, `${pb.PROFILE_PREFIX}Other1`)}`)];
  let survivor;
  let profile;
  try {
    await assert.rejects(
      pb.launchWithProfile(
        {
          launch: async ({ userDataDir }) => {
            profile = userDataDir;
            survivor = idle(`--user-data-dir=${userDataDir}`);
            throw new Error('Failed to launch the browser process: Code: 0');
          },
        },
        {},
        { root }
      ),
      /Code: 0/
    );
    await Promise.race([exited(survivor), new Promise((resolve) => setTimeout(resolve, 5000))]);
    assert.equal(alive(survivor.pid), false, 'the browser left behind is gone');
    assert.equal(fs.existsSync(profile), false);
    assert.ok(others.every((child) => alive(child.pid)), 'the user browser and another profile keep running');
  } finally {
    for (const child of [...others, survivor]) if (child) child.kill('SIGKILL');
    await Promise.all(others.map(exited));
  }
});

test('killBrowsersOn looks again for a hand-over, matches the exact folder and never throws', async () => {
  const dir = path.join('T', `${pb.PROFILE_PREFIX}AbC123`);
  const looks = [
    [
      { pid: 11, command: 'msedge.exe --profile-directory=Default' },
      { pid: 12, command: `msedge.exe --user-data-dir=${dir}4` },
      { pid: process.pid, command: dir },
    ],
    [{ pid: 13, command: `"msedge.exe" "--user-data-dir=${dir}" --flag` }],
  ];
  const killed = [];
  const kill = (pid) => {
    killed.push(pid);
    throw new Error('ESRCH');
  };
  await pb.killBrowsersOn([dir], { list: async () => looks.shift(), kill, wait: noWait });
  assert.deepEqual(killed, [13]);
  await pb.killBrowsersOn([dir], { list: async () => Promise.reject(new Error('no PowerShell')), kill, wait: noWait });
  await pb.killBrowsersOn([os.tmpdir()], { list: async () => assert.fail('not a profile'), kill, wait: noWait });
});

test('the sweep kills the browser of a dead owner, never one of a live or unknown owner', async () => {
  const root = makeTempDir('aw-sweep-');
  const make = (name, owner, ageMs) => {
    const dir = path.join(root, `${pb.PROFILE_PREFIX}${name}`);
    fs.mkdirSync(dir);
    if (owner) fs.writeFileSync(path.join(dir, pb.OWNER_FILE), String(owner));
    const at = (Date.now() - ageMs) / 1000;
    fs.utimesSync(dir, at, at);
    return dir;
  };
  const old = pb.STALE_PROFILE_MS + 60000;
  const dead = make('Dead01', deadPid(), 1000);
  const live = make('Live01', process.pid, old);
  const unknown = make('None01', null, old);
  const killed = [];
  const removed = await pb.sweepStaleProfiles({ root, held: async () => true, killOn: async (dirs) => killed.push(...dirs) });
  assert.equal(removed, 1);
  assert.deepEqual(killed, [dead]);
  assert.equal(fs.existsSync(dead), false);
  assert.ok(fs.existsSync(live) && fs.existsSync(unknown));
});

test('a launch records its owner in the profile', async () => {
  const root = makeTempDir('aw-launch-');
  const { browser } = fakeBrowser();
  let owner;
  await pb.launchWithProfile(
    { launch: async ({ userDataDir }) => ((owner = fs.readFileSync(path.join(userDataDir, pb.OWNER_FILE), 'utf8')), browser) },
    {},
    { root }
  );
  assert.equal(Number(owner), process.pid);
  pb.disposeBrowsersSync({ pause: () => {} });
});
