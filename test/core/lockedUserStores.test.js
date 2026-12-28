'use strict';

/*
  An antivirus or a backup holding a store open for a moment makes one read fail. A change made at that
  moment used to start from an empty store and save it, erasing everything else the user had entered.
*/

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { rendererSource } = require('../helpers/rendererSource.js');
const { makeTempDir } = require('../helpers/tempDir');

const app = (file) => require(path.join(__dirname, '..', '..', 'app', file));

function whileLocked(file, fn) {
  const real = fs.readFileSync;
  fs.readFileSync = (target, ...rest) => {
    if (path.resolve(String(target)) === path.resolve(file)) throw Object.assign(new Error('EBUSY: resource busy or locked'), { code: 'EBUSY', syscall: 'open' });
    return real(target, ...rest);
  };
  try {
    return fn();
  } catch {
    return undefined; // refusing the change is fine, losing the rest is not
  } finally {
    fs.readFileSync = real;
  }
}

function storeFile(name, content) {
  const userData = makeTempDir('aw-locked-');
  const file = path.join(userData, 'cfg', name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(content));
  return { userData, file };
}

function assertKept(file, change) {
  const before = fs.readFileSync(file, 'utf8');
  whileLocked(file, change);
  assert.equal(fs.readFileSync(file, 'utf8'), before);
}

test('marking an achievement while the file is locked keeps the other manual unlocks', () => {
  const manualUnlock = app('parser/manualUnlock.js');
  const { userData, file } = storeFile('manual-unlocks.json', { '10::Goldberg': { ACH_A: { earned_time: 1600000000, manual: true } } });
  manualUnlock.setUserDataPath(userData);

  assertKept(file, () => manualUnlock.saveUpdate('20', 'Goldberg', 'ACH_B', 'mark-unlocked'));
});

test('marking from the overlay while the file is locked keeps them too', () => {
  const manualUnlock = app('parser/manualUnlock.js');
  const { createOverlayAchievementActions } = app('electron/overlayAchievementActions.js');
  const { userData, file } = storeFile('manual-unlocks.json', { '10::Goldberg': { ACH_A: { earned_time: 1600000000, manual: true } } });
  manualUnlock.setUserDataPath(userData);
  const game = { appid: '20', source: 'Goldberg', achievement: { list: [{ name: 'ACH_B', Achieved: false, UnlockTime: 0 }] } };
  const actions = createOverlayAchievementActions({ manualUnlock, getGame: () => game, isGameRunning: () => false, notifyMainWindow() {}, forwardRelock() {} });

  assertKept(file, () => actions.setManualState({ appid: '20', names: ['ACH_B'], action: 'mark-unlocked' }));
});

test('writing a step while the file is locked keeps the steps of the other games', () => {
  const steps = app('parser/achievementSteps.js');
  const { userData, file } = storeFile('achievement-steps.json', { 10: { ACH_A: [{ id: 'a1', text: 'Weapon 1', done: true }] } });
  steps.setUserDataPath(userData);

  assertKept(file, () => steps.saveEdit('20', 'ACH_B', { op: 'add', text: 'Weapon 2' }));
});

test('pinning while the file is locked keeps the other pins', () => {
  const pins = app('parser/achievementPins.js');
  const { userData, file } = storeFile('achievement-pins.json', { 10: ['ACH_A'] });
  pins.setUserDataPath(userData);

  assertKept(file, () => pins.setPinned('20', 'ACH_B', true));
});

test('choosing a cover while the file is locked keeps the other covers', () => {
  const { createImageOverrideStore } = app('util/imageOverrideStore.js');
  const { file } = storeFile('covers.json', { 10: 'https://example.com/a.png' });
  const store = createImageOverrideStore({ fileName: 'covers.json', folder: 'covers' });
  store.setStoreFile(file);

  assertKept(file, () => store.set('20', 'https://example.com/b.png'));
});

test('a per-game notification choice made after a locked read keeps the other games', () => {
  const gamePreset = app('util/gamePreset.js');
  const { userData, file } = storeFile('gamePreset.json', { 10: { muted: true } });
  gamePreset.setUserDataPath(userData);

  whileLocked(file, () => gamePreset.getSettings('10'));
  assert.equal(gamePreset.setSettings('20', { scale: 1.5 }), true);

  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), { 10: { muted: true }, 20: { scale: 1.5 } });
});

// gameIndex keeps the first user data folder it is given, so its tests share one.
let indexStore = null;
function withGameIndex(rows, fn) {
  indexStore = indexStore || storeFile('gameIndex.json', rows);
  fs.writeFileSync(indexStore.file, JSON.stringify(rows));
  const previous = process.env.AW_USER_DATA;
  process.env.AW_USER_DATA = indexStore.userData;
  try {
    fn(app('parser/gameIndex.js'), indexStore.file);
  } finally {
    if (previous === undefined) delete process.env.AW_USER_DATA;
    else process.env.AW_USER_DATA = previous;
  }
}

const KNOWN = { appid: '10', name: 'Known', binary: 'Known.exe' };

test('the game index is not set aside as corrupt because it was locked', () => {
  withGameIndex([KNOWN], (gameIndex, file) => {
    assertKept(file, () => gameIndex.get('10'));
    assert.equal(gameIndex.getName('10'), 'Known');
  });
});

test('a scan that starts while the game index is locked keeps what another process wrote', () => {
  withGameIndex([KNOWN], (gameIndex, file) => {
    assert.equal(gameIndex.getName('10'), 'Known');
    fs.writeFileSync(file, JSON.stringify([KNOWN, { appid: '20', name: 'Written meanwhile', binary: 'New.exe' }]));
    whileLocked(file, () => gameIndex.beginBatch());
    try {
      assert.equal(gameIndex.getName('20'), 'Written meanwhile');
    } finally {
      gameIndex.endBatch();
    }
  });
});

test('fitting a cover while the file is locked keeps the other choices', () => {
  const coverFit = app('util/coverFit.js');
  const { file } = storeFile('coverFit.json', { 10: { portrait: 'contain' } });
  coverFit.setStoreFile(file);

  assertKept(file, () => coverFit.set('20', 'portrait', 'stretch'));
});

test('confirming the Steam game of an Ubisoft install while the file is locked keeps the other answers', () => {
  const uplayR2 = app('parser/uplayR2.js');
  const { userData, file } = storeFile('uplay-r2-mappings.json', { format: 1, mappings: [{ gameDir: path.resolve('Kept'), uplayId: '1', steamAppid: '10' }] });
  uplayR2.setUserDataPath(userData);

  assertKept(file, () => uplayR2.saveSteamMappingOverride({ gameDir: path.resolve('New'), uplayId: '2', steamAppid: '20' }));
});

test('recording a GOG fix while the file is locked keeps the other fixed games', () => {
  const gogUniverseLan = app('parser/gogUniverseLan.js');
  const { userData, file } = storeFile('gog-universelan-installs.json', { format: 1, installs: [{ gameDir: path.resolve('Kept'), gogAppId: '1' }] });

  assertKept(file, () => gogUniverseLan.recordInstall({ userDataPath: userData, gameDir: path.resolve('New'), gogAppId: '2' }));
  assertKept(file, () => gogUniverseLan.removeInstall({ userDataPath: userData, gameDir: path.resolve('New') }));
});

test('learning a Ubisoft game while its files are locked keeps the other games', () => {
  const uplayR2 = app('parser/uplayR2.js');
  const learned = storeFile(uplayR2.PRODUCT_MAPPINGS_FILE, { format: 1, games: { 1: { steamAppid: '10', steamName: 'Kept' } } });
  uplayR2.setUserDataPath(learned.userData);
  assertKept(learned.file, () => uplayR2.saveProductMapping({ uplayId: '2', steamAppid: '20' }));

  const objectives = storeFile(uplayR2.OBJECTIVE_MAP_FILE, { format: 1, games: { 10: { prefix: '', ids: { 1: 'ACH_A' } } } });
  uplayR2.setUserDataPath(objectives.userData);
  assertKept(objectives.file, () => uplayR2.saveObjectiveMap({ steamAppid: '20', objectiveIds: new Map([['ACH_B', 1]]) }));
});

test('ignoring a Game Health row while the file is locked keeps the other ignored rows', () => {
  const { createHealthIgnoreStore } = app('util/healthIgnoreStore.js');
  const { userData, file } = storeFile('healthIgnored.json', { 10: ['a'], 20: ['b'] });
  const store = createHealthIgnoreStore(userData);

  assertKept(file, () => store.ignore('20', 'c'));
  assertKept(file, () => store.unignore('20', 'b'));
});

test('muting a game while the file is locked keeps the other muted games', () => {
  const progressMute = app('parser/progressMute.js');
  const { userData, file } = storeFile('progressMute.json', ['10']);
  progressMute.setUserDataPath(userData);

  assertKept(file, () => progressMute.toggle('20'));
});

test('choosing a game language while the file is locked keeps the other choices', () => {
  const schemaLanguage = app('parser/schemaLanguage.js');
  const { userData, file } = storeFile('schemaLanguage.json', { 10: 'french' });
  schemaLanguage.setUserDataPath(userData);

  assertKept(file, () => schemaLanguage.set('20', 'german'));
});

// Settings and the first-run guide save the list they read back, so an empty answer erased it.
test('the watched folders are read once a short lock is over', async () => {
  const cases = [
    ['parser/libraryDirs.js', 'librarydirs.db', [{ path: 'D:\\Games', origin: 'manual', enabled: true }]],
    ['parser/userDir.js', 'userdir.db', [{ path: path.resolve('Saves'), notify: true }]],
  ];
  for (const [module, name, content] of cases) {
    const store = app(module);
    const { userData, file } = storeFile(name, content);
    await store.setUserDataPath(userData);
    const real = fs.readFileSync;
    let refusals = 2;
    fs.readFileSync = (target, ...rest) => {
      if (path.resolve(String(target)) === path.resolve(file) && refusals-- > 0) throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' });
      return real(target, ...rest);
    };
    try {
      assert.deepEqual((await store.getEntries()).map((entry) => entry.path), [content[0].path]);
    } finally {
      fs.readFileSync = real;
    }
  }
});

// A crash or a full disk in the middle of a write used to leave a truncated store behind.
function whileDiskIsFull(file, fn) {
  const real = fs.writeFileSync;
  fs.writeFileSync = (target, data, ...rest) => {
    real(target, String(data).slice(0, 5), ...rest);
    throw Object.assign(new Error('ENOSPC: no space left on device'), { code: 'ENOSPC' });
  };
  try {
    return fn();
  } catch {
    return undefined;
  } finally {
    fs.writeFileSync = real;
  }
}

test('a write that stops half way leaves the previous store whole', async () => {
  const cases = [
    ['parser/manualGames.js', 'manualGames.json', [{ id: 'manual-1', title: 'Kept', exe: 'D:\\Kept\\kept.exe' }], (store) => store.upsert({ title: 'New', exe: 'D:\\New\\new.exe' })],
    ['parser/progressMute.js', 'progressMute.json', ['10'], (store) => store.toggle('20')],
    ['parser/schemaLanguage.js', 'schemaLanguage.json', { 10: 'french' }, (store) => store.set('20', 'german')],
    ['parser/emulatorSourceOverride.js', 'emulatorSourceOverride.json', { 10: 'steam' }, (store) => store.set('20', 'ubisoft')],
    ['parser/libraryDirs.js', 'librarydirs.db', [{ path: 'D:\\Games', origin: 'manual', enabled: true }], (store) => store.save([]).catch(() => {})],
  ];
  for (const [module, name, content, change] of cases) {
    const store = app(module);
    const { userData, file } = storeFile(name, content);
    await store.setUserDataPath(userData);
    const before = fs.readFileSync(file, 'utf8');
    whileDiskIsFull(file, () => change(store));
    assert.equal(fs.readFileSync(file, 'utf8'), before, name);
  }
});

test('an import refused because the steps file is locked does not blame the imported file', () => {
  const steps = app('parser/achievementSteps.js');
  const { userData, file } = storeFile('achievement-steps.json', {});
  steps.setUserDataPath(userData);
  const body = /function importStepsText\(game, text\) \{[\s\S]*?\n\}/.exec(rendererSource())[0];
  const importStepsText = new Function('achievementSteps', 't', 'debug', `${body}; return importStepsText;`)(
    { ...steps, parseImportText: () => ({}) },
    (key) => key,
    { warn() {} }
  );
  const game = { appid: '20', achievement: { list: [] } };

  assert.equal(whileLocked(file, () => importStepsText(game, '{}')).message, 'unexpected-error-message');
  assert.equal(new Function('achievementSteps', 't', 'debug', `${body}; return importStepsText;`)(steps, (key) => key, { warn() {} })(game, 'nonsense').message, 'steps-import-refused');
});

// Settings opened during the lock lists no folder: OK must not make that the truth.
for (const [module, name] of [
  ['parser/libraryDirs.js', 'librarydirs.db'],
  ['parser/userDir.js', 'userdir.db'],
]) {
  test(`${name}: folders that could not be shown are kept when Settings is saved`, async (t) => {
    const store = app(module);
    const kept = path.resolve('Kept');
    const added = path.resolve('Added');
    const { userData, file } = storeFile(name, [{ path: kept, origin: 'manual', enabled: true }]);
    await store.setUserDataPath(userData);
    t.mock.method(console, 'warn', () => {});

    const shown = await whileLocked(file, () => store.getEntries());
    assert.deepEqual(shown, []);
    assert.equal((await store.get()).length, 1, 'a scan reads the list in the meantime');
    await store.save([{ path: added, origin: 'manual', enabled: true }]);
    await store.save([]);
    assert.deepEqual((await store.get()).map((entry) => entry.path || entry), [kept], 'a second save of the same screen keeps them too');
    await store.save([{ path: added, origin: 'manual', enabled: true }]);
    assert.deepEqual((await store.getEntries()).map((entry) => entry.path).sort(), [added, kept]);

    await store.save([{ path: added, origin: 'manual', enabled: true }]);
    assert.deepEqual((await store.getEntries()).map((entry) => entry.path), [added], 'a folder removed after it was shown is gone');
  });
}
