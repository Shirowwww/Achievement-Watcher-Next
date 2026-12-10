'use strict';

/*
  Prototype with the ProtoAchievements mod (#276): the mod keeps ProtoAchievementsDisplay.ini beside
  prototypef.exe. The fixture is the reporter's own file, one achievement earned (THE_FIRST_THREAD);
  the list and pictures are bundled, so the library, a folder added in Settings and Steam's install
  must all land on the same game.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../helpers/tempDir');

process.env.AW_USER_DATA = makeTempDir('aw-proto-userdata-');
const envRoot = makeTempDir('aw-proto-env-');
for (const name of ['XDG_DATA_HOME', 'XDG_CONFIG_HOME', 'WINEPREFIX']) delete process.env[name];
process.env.USERPROFILE = envRoot;
process.env.HOME = envRoot;
process.env.APPDATA = path.join(envRoot, 'AppData', 'Roaming');
process.env.LOCALAPPDATA = path.join(envRoot, 'AppData', 'Local');

const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron') return { ipcRenderer: { sendSync: () => false, send: () => {}, invoke: async () => null } };
  if (request === '@electron/remote' || request.startsWith('@electron/remote/')) return { app: { getPath: () => process.env.AW_USER_DATA } };
  return originalLoad.call(this, request, parent, isMain);
};
const achievements = require('../../app/parser/achievements.js');
const userDir = require('../../app/parser/userDir.js');
Module._load = originalLoad;
const proto = require('../../app/parser/protoachievements.js');
const schema = require('../../app/assets/protoachievements.json');

achievements.initDebug({ isDev: false, userDataPath: process.env.AW_USER_DATA });

const FIXTURE = fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'protoachievements', 'ProtoAchievementsDisplay.ini'), 'utf8');
const TRACKING = fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'protoachievements', 'ProtoAchievementTracking.ini'), 'utf8');
const localSeconds = (...parts) => Math.floor(new Date(parts[0], parts[1] - 1, ...parts.slice(2)).getTime() / 1000);
const REPORTED_UNLOCK = localSeconds(2026, 12, 10, 13, 47, 45);

function write(file, content = '') {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
}

// A Steam install of Prototype, with the mod's two files unless `ini` is null.
function install(root, { ini = FIXTURE, exe = 'prototypef.exe', iniName = proto.STATE_FILE } = {}) {
  write(path.join(root, exe), 'MZ');
  if (ini !== null) {
    write(path.join(root, iniName), ini);
    write(path.join(root, 'ProtoAchievementTracking.ini'), TRACKING);
  }
  return root;
}

// The reporter's file with one more achievement earned, as the mod writes it.
const withUnlock = (id, at) => FIXTURE.replace(`[${id}]\nunlocked=0\nunlocked_at=\n`, `[${id}]\nunlocked=1\nunlocked_at=${at}\n`);

function stubFetch(t) {
  const real = global.fetch;
  const urls = [];
  const png = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(png, 0);
  global.fetch = async (url) => {
    urls.push(String(url));
    return { ok: true, status: 200, arrayBuffer: async () => Uint8Array.from(png).buffer };
  };
  t.after(() => {
    global.fetch = real;
  });
  return urls;
}

test("the reporter's file reads 41 achievements, the one earned with its local date and save slot", () => {
  const unlocks = proto.parseDisplayIni(FIXTURE);

  assert.equal(unlocks.size, 41, '[General] is not an achievement');
  assert.deepEqual([...unlocks.keys()], schema.achievements.map((entry) => entry.name), 'the bundled list has the same ids in the same order');
  assert.deepEqual(
    [...unlocks].filter(([, state]) => state.achieved),
    [['THE_FIRST_THREAD', { achieved: true, time: REPORTED_UNLOCK }]]
  );
  assert.equal(proto.parseDisplayIni(FIXTURE.replace(/\n/g, '\r\n')).get('THE_FIRST_THREAD').time, REPORTED_UNLOCK, 'the mod writes CRLF');
});

test('unlocked_at is read in the forms another mod version might write, and an odd one only loses the date', () => {
  assert.equal(proto.parseUnlockedAt('2026-12-10 13:47:45 (slot-A.bin)'), REPORTED_UNLOCK);
  assert.equal(proto.parseUnlockedAt('2026-12-10T13:47:45'), REPORTED_UNLOCK);
  assert.equal(proto.parseUnlockedAt('1765374465'), 1765374465);
  assert.equal(proto.parseUnlockedAt('1765374465123'), 1765374465);
  assert.equal(proto.parseUnlockedAt('2026-12-10T12:47:45Z'), Date.UTC(2026, 11, 10, 12, 47, 45) / 1000);
  for (const odd of ['', '(slot-A.bin)', 'yesterday', '2026-02-30 10:00:00', '12/10/2026']) assert.equal(proto.parseUnlockedAt(odd), 0, odd);

  const undated = proto.parseDisplayIni(withUnlock('HOPE', 'soon (slot-B.bin)'));
  assert.deepEqual(undated.get('HOPE'), { achieved: true, time: 0 });
});

test('a file caught half written or emptied reads as nothing, never as everything locked', () => {
  const root = install(makeTempDir('aw-proto-cut-'));
  const file = path.join(root, proto.STATE_FILE);
  write(file, FIXTURE.slice(0, FIXTURE.indexOf('unlocked=1') + 'unlock'.length));
  assert.equal(proto.readUnlocks(file), null);
  write(file, '');
  assert.equal(proto.readUnlocks(file), null);
  write(file, '; header only\n[General]\nHotkey=Shift+J\n');
  assert.equal(proto.readUnlocks(file), null);
  assert.deepEqual(proto.getAchievements({ root, ini: file }), []);
});

test('a library folder holding the modded game lists it; the game without the mod is left alone', () => {
  const library = makeTempDir('aw-proto-lib-');
  const root = install(path.join(library, 'Prototype'));
  install(path.join(makeTempDir('aw-proto-plain-'), 'Prototype'), { ini: null });

  const [entry, ...others] = proto.scan(library);
  assert.equal(others.length, 0);
  assert.equal(entry.appid, 'protoachievements-10150');
  assert.equal(entry.source, 'ProtoAchievements');
  assert.equal(path.resolve(entry.data.root), path.resolve(root));
  assert.deepEqual(proto.getAchievements(entry.data), [{ id: 'THE_FIRST_THREAD', achieved: true, earned_time: REPORTED_UNLOCK }]);
  assert.deepEqual(proto.stateFiles(entry.data), [path.join(root, proto.STATE_FILE)]);

  const plain = install(path.join(makeTempDir('aw-proto-nomod-'), 'Prototype'), { ini: null });
  assert.deepEqual(proto.scan(plain), [], 'no mod file, no game');
  assert.equal(proto.discover(plain, { waiting: true }).hasState, false, 'the Watchdog still sees where the file will appear');
});

test('names are matched whatever their case, as a Linux folder is case-sensitive', () => {
  const root = install(path.join(makeTempDir('aw-proto-case-'), 'Prototype'), { exe: 'PrototypeF.exe', iniName: 'protoachievementsdisplay.ini' });
  const [entry] = proto.scan(root);
  assert.ok(entry, 'found');
  assert.equal(path.basename(entry.data.ini), 'protoachievementsdisplay.ini', 'the file as it is spelled on disk');
  assert.equal(proto.getAchievements(entry.data).length, 1);
});

test("Steam's own install is found without a folder from the user", () => {
  const root = install(path.join(makeTempDir('aw-proto-steam-'), 'steamapps', 'common', 'Prototype'));
  const asked = [];
  const roots = proto.knownInstallRoots({ installDirOf: (appid) => (asked.push(appid), root) });
  assert.deepEqual(asked, ['10150']);
  assert.deepEqual(roots, [root]);
  assert.deepEqual(proto.knownInstallRoots({ installDirOf: () => '' }), []);
  assert.deepEqual(
    proto.knownInstallRoots({
      installDirOf: () => {
        throw new Error('no Steam');
      },
    }),
    []
  );
});

test('the bundled list names all 41, keeps the 7 secret ones hidden and caches their pictures', async (t) => {
  proto.setDataRoot(process.env.AW_USER_DATA);
  const urls = stubFetch(t);
  const game = await proto.getGameData();

  assert.equal(game.name, 'Prototype');
  assert.equal(game.appid, proto.APPID);
  assert.equal(game.achievement.total, 41);
  assert.match(game.img.header, /\/apps\/10150\/header\.jpg$/);
  const byId = new Map(game.achievement.list.map((entry) => [entry.name, entry]));
  assert.equal(byId.get('CROSSING_THE_T').displayName, 'Crossing The T');
  assert.equal(byId.get('THE_FIRST_THREAD').description, 'Unlock the Web of Intrigue.');
  assert.deepEqual(
    game.achievement.list.filter((entry) => entry.hidden).map((entry) => entry.name),
    ['CROSSING_THE_T', 'ERRAND_BOY', 'CHILDREN_OF_BLACKLIGHT', 'ON_INSTINCT', 'ONE_THOUSAND_SUNS', 'HOPE', 'ORIGIN']
  );
  assert.equal(urls.length, 41);
  assert.ok(urls.every((url) => url.startsWith('https://m.exophase.com/psn/awards/m/')));
  for (const entry of game.achievement.list) assert.ok(fs.existsSync(decodeURI(entry.icon.slice('file:///'.length))), entry.name);

  await proto.getGameData();
  assert.equal(urls.length, 41, 'fetched once');
});

test('the game page shows the unlocks the file holds, and a later write is read again', async (t) => {
  stubFetch(t);
  const root = install(path.join(makeTempDir('aw-proto-page-'), 'Prototype'));
  const record = proto.scan(root)[0];
  const option = { achievement: { lang: 'english', mergeDuplicate: true }, achievement_source: {}, steam: { main: null }, fastStart: true };

  const first = await achievements.getSavedAchievementsForAppid(option, record, [record]);
  assert.equal(first.achievement.total, 41);
  assert.equal(first.achievement.unlocked, 1);

  write(path.join(root, proto.STATE_FILE), withUnlock('HOPE', '2026-12-11 20:00:00 (slot-A.bin)'));
  const later = await achievements.getSavedAchievementsForAppid(option, record, [record]);
  assert.equal(later.achievement.unlocked, 2);
  const hope = later.achievement.list.find((entry) => entry.name === 'HOPE');
  assert.equal(hope.Achieved, true);
  assert.equal(Number(hope.UnlockTime), localSeconds(2026, 12, 11, 20, 0, 0));

  const files = achievements._internal.achievementDataFiles([record]);
  assert.ok(files.includes(path.join(root, proto.STATE_FILE)), 'the ini is part of what the stored library is checked against');
});

test('the modded game folder is accepted in Settings, from its root or from a folder inside it', async () => {
  const root = install(path.join(makeTempDir('aw-proto-settings-'), 'Prototype'));
  fs.mkdirSync(path.join(root, 'data'), { recursive: true });

  const direct = await userDir.diagnose(root);
  assert.equal(direct.accepted, true);
  assert.equal(direct.code, 'protoachievements');

  const inner = await userDir.diagnose(path.join(root, 'data'));
  assert.equal(inner.accepted, true);
  assert.equal(path.resolve(inner.canonicalPath), path.resolve(root));
});
