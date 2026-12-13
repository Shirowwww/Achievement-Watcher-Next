'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const appUtil = path.join(__dirname, '..', '..', 'app', 'util');
const playtimeFile = require(path.join(appUtil, 'playtimeFile.js'));
const { validatePlaytime } = require(path.join(appUtil, 'profileArchive.js'));

// The game page shows how long the last session lasted. It is stored next to `last`, in
// cfg/playtime.json without a registry and as a `session` DWORD in the playtime key on Windows.
function store(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-last-session-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function asPlatform(t, platform) {
  const original = Object.getOwnPropertyDescriptor(process, 'platform');
  Object.defineProperty(process, 'platform', { value: platform });
  t.after(() => Object.defineProperty(process, 'platform', original));
}

// An in-memory HKCU for the Windows branch, so no test touches the real hive.
function fakeRegistry() {
  const keys = new Map();
  const values = (key) => keys.get(key) || {};
  return {
    keys,
    readRegistryInteger: (hive, key, name) => (name in values(key) ? values(key)[name] : null),
    readRegistryIntegers: (hive, key, names) => Object.fromEntries(names.map((name) => [name, name in values(key) ? values(key)[name] : null])),
    writeRegistryDword: (hive, key, name, value) => keys.set(key, { ...values(key), [name]: Number(value) }),
    listRegistryAllSubkeys: (hive, root) => [...keys.keys()].filter((key) => key.startsWith(`${root}/`)).map((key) => key.slice(root.length + 1)),
  };
}

// Loads a fresh copy of `modules` with reg.js replaced by `registry` and the user data folder set to `dir`.
function loadWith(t, { registry, dir }, ...modules) {
  const regPath = require.resolve(path.join(appUtil, 'reg.js'));
  const paths = modules.map((name) => require.resolve(path.join(__dirname, '..', '..', 'app', name)));
  const saved = new Map([regPath, ...paths].map((p) => [p, require.cache[p]]));
  if (registry) require.cache[regPath] = { id: regPath, filename: regPath, loaded: true, exports: registry };
  for (const p of paths) delete require.cache[p];
  const previousEnv = process.env.AW_USER_DATA;
  if (dir) process.env.AW_USER_DATA = dir;
  const userDataPath = require(path.join(appUtil, 'userDataPath.js'));
  userDataPath.resetCache();
  const loaded = paths.map((p) => require(p));
  t.after(() => {
    for (const [p, entry] of saved) {
      if (entry) require.cache[p] = entry;
      else delete require.cache[p];
    }
    if (previousEnv === undefined) delete process.env.AW_USER_DATA;
    else process.env.AW_USER_DATA = previousEnv;
    userDataPath.resetCache();
  });
  return loaded;
}

test('a saved session is remembered next to the last played date', (t) => {
  const file = playtimeFile.playtimeFile(store(t));
  playtimeFile.addSession(file, '400', 60, 1_700_000_060_000, 0, 60);
  assert.equal(playtimeFile.readSession(file, '400'), 60);
  // The same session saved again a minute later: still one session, now two minutes long.
  playtimeFile.addSession(file, '400', 60, 1_700_000_120_000, 0, 120);
  assert.equal(playtimeFile.readSession(file, '400'), 120);
  assert.deepEqual(playtimeFile.read(file, '400'), { total: 120, last: 1_700_000_120 }, 'the counters keep their two fields');
  // The next launch is a new session and replaces it.
  playtimeFile.addSession(file, '400', 30, 1_800_000_000_000, 0, 30);
  assert.equal(playtimeFile.readSession(file, '400'), 30);
});

test('a file written before sessions were kept reads as no last session', (t) => {
  const dir = store(t);
  const file = playtimeFile.playtimeFile(dir);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ 400: { total: 5000, last: 1_600_000_000 } }));
  assert.equal(playtimeFile.readSession(file, '400'), 0);
  assert.equal(playtimeFile.readSession(file, '999'), 0, 'a game never played has none either');
  assert.deepEqual(playtimeFile.list(file), [{ appid: '400', total: 5000, last: 1_600_000_000 }]);
  // A save without a session length (an older Watchdog) leaves the field out rather than writing 0.
  playtimeFile.addSession(file, '400', 60, 1_700_000_000_000);
  assert.equal(playtimeFile.readSession(file, '400'), 0);
  assert.equal('session' in JSON.parse(fs.readFileSync(file, 'utf8'))['400'], false);
});

test('a session is never stored longer than the total it belongs to', (t) => {
  const file = playtimeFile.playtimeFile(store(t));
  playtimeFile.addSession(file, '400', 60, 1_700_000_060_000, 0, 7200);
  assert.equal(playtimeFile.readSession(file, '400'), 60);
});

for (const platform of ['linux', 'win32']) {
  const label = platform === 'win32' ? 'registry' : 'cfg/playtime.json';

  test(`${label}: the game page reads the last session, 0 when none was recorded`, async (t) => {
    asPlatform(t, platform);
    const registry = fakeRegistry();
    const dir = store(t);
    const [playtime] = loadWith(t, { registry, dir }, 'parser/playtime.js');
    assert.equal(playtime.lastSession('400'), 0, 'nothing recorded');
    if (platform === 'win32') registry.writeRegistryDword('HKCU', 'Software/Achievement Watcher Next/Playtime/Steam/400', 'total', 5000);
    else playtimeFile.write(playtimeFile.playtimeFile(dir), '400', { total: 5000, last: 1_600_000_000 });
    assert.equal(playtime.lastSession('400'), 0, 'old counters without a session show nothing');
  });

  test(`${label}: editing the total or the date keeps the last session, a reset clears it`, async (t) => {
    asPlatform(t, platform);
    const registry = fakeRegistry();
    const dir = store(t);
    const [playtime] = loadWith(t, { registry, dir }, 'parser/playtime.js');
    const key = 'Software/Achievement Watcher Next/Playtime/Steam/400';
    if (platform === 'win32') {
      for (const [name, value] of Object.entries({ total: 7200, last: 1_700_000_000, session: 3600 })) registry.writeRegistryDword('HKCU', key, name, value);
    } else {
      playtimeFile.addSession(playtimeFile.playtimeFile(dir), '400', 7200, 1_700_000_000_000, 0, 3600);
    }
    assert.equal(playtime.lastSession('400'), 3600);

    await playtime.setTotal('400', 9000);
    assert.equal(playtime.lastSession('400'), 3600, 'a corrected total says nothing about the last session');
    await playtime.setLastPlayed('400', 1_650_000_000);
    assert.equal(playtime.lastSession('400'), 3600, 'neither does a corrected date');

    await playtime.setTotal('400', 600);
    assert.equal(playtime.lastSession('400'), 0, 'a total below the session makes it impossible, so it goes');

    await playtime.setTotal('400', 9000);
    if (platform === 'win32') registry.writeRegistryDword('HKCU', key, 'session', 1200);
    else playtimeFile.write(playtimeFile.playtimeFile(dir), '400', { total: 9000, last: 1_700_000_000, session: 1200 });
    await playtime.reset('400');
    assert.equal(playtime.lastSession('400'), 0, 'a reset forgets the session with the rest');
    assert.deepEqual(playtime.readSync('400'), { playtime: 0, lastplayed: 0 });
  });

  test(`${label}: a profile backup carries the last session and a restore keeps the newer one`, async (t) => {
    asPlatform(t, platform);
    const registry = fakeRegistry();
    const dir = store(t);
    const [backup, playtime] = loadWith(t, { registry, dir }, 'util/profileBackup.js', 'parser/playtime.js');
    const reg = backup.defaultRegistry(dir);
    const key = (appid) => `Software/Achievement Watcher Next/Playtime/Steam/${appid}`;
    const seed = (appid, values) => {
      if (platform === 'win32') for (const [name, value] of Object.entries(values)) registry.writeRegistryDword('HKCU', key(appid), name, value);
      else playtimeFile.write(playtimeFile.playtimeFile(dir), appid, values);
    };
    seed('400', { total: 7200, last: 1_700_000_000, session: 3600 });
    seed('220', { total: 5000, last: 1_600_000_000 });
    const rows = reg.readPlaytime().sort((a, b) => a.appid.localeCompare(b.appid));
    assert.deepEqual(rows, [
      { appid: '220', total: 5000, last: 1_600_000_000 },
      { appid: '400', total: 7200, last: 1_700_000_000, session: 3600 },
    ]);

    reg.mergePlaytime([
      { appid: '400', total: 100, last: 1_650_000_000, session: 50 },
      { appid: '220', total: 100, last: 1_650_000_000, session: 90 },
      { appid: '500', total: 100, last: 1_650_000_000 },
    ]);
    assert.equal(playtime.lastSession('400'), 3600, 'this machine played it last: its session stays');
    assert.equal(playtime.lastSession('220'), 90, 'the backup played it last: its session comes along');
    assert.equal(playtime.lastSession('500'), 0);
  });
}

test('a backup validates the last session like the other counters', () => {
  assert.deepEqual(validatePlaytime([{ appid: '400', total: 10, last: 2, session: 3 }, { appid: '220', total: 1, last: 2, session: 0 }]), [
    { appid: '400', total: 10, last: 2, session: 3 },
    { appid: '220', total: 1, last: 2 },
  ]);
  assert.throws(() => validatePlaytime([{ appid: '400', total: 1, last: 2, session: -1 }]));
  assert.throws(() => validatePlaytime([{ appid: '400', total: 1, last: 2, session: 'x' }]));
  assert.throws(() => validatePlaytime([null]), { code: 'corrupt' }, 'an empty row is a corrupt backup, not a crash');
});
