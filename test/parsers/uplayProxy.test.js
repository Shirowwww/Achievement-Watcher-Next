'use strict';

/*
  The Ubisoft achievement proxy (app/parser/uplayProxy.js) on synthetic folders: its ini, the plan read
  from the game's own loaders, a byte-exact install and removal, every refusal, the readers that map
  its bare ids, and where Game Health offers it.
*/

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const { peWithExports, peWithForwarders } = require('../helpers/fakePe.js');
const proxy = require('../../app/parser/uplayProxy.js');
const uplayR2 = require('../../app/parser/uplayR2.js');
const uplayR2Live = require('../../app/parser/uplayR2Live.js');
const installer = require('../../app/parser/uplayR2Installer.js');
const ubisoftRegistry = require('../../app/util/ubisoftRegistry.js');
const gameHealth = require('../../app/util/gameHealth.js');
const achievements = require('../../app/parser/achievements.js');
const { zipBuffer } = require('../../tools/uplay-proxy/pack.js');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-uplay-proxy-'));
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

const R1_API = ['UPLAY_ACH_EarnAchievement', 'UPLAY_ACH_GetAchievements', 'UPLAY_Init', 'UPLAY_Start'];
const R2_API = ['UPC_AchievementUnlock', 'UPC_Init', 'UPC_Update'];
const FC4_ROW = { uplay_id: '420', uplay_name: 'Far Cry® 4', steam_appid: 298110, steam_name: 'Far Cry® 4' };
const PE_MACHINE_AT = 0x40 + 4;

function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
}

const x86 = (bytes) => {
  const copy = Buffer.from(bytes);
  copy.writeUInt16LE(0x14c, PE_MACHINE_AT);
  return copy;
};
const forwarders = (api, module) => peWithForwarders(Object.fromEntries(api.map((name) => [name, `${module}.${name}`])));
const sha = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex');

let counter = 0;
// A RELOADED-style folder: the loader only forwards to the crack's own module beside it.
function r1Folder() {
  const bin = path.join(tmp, `r1-${++counter}`, 'bin');
  write(path.join(bin, 'FarCry4.exe'), peWithExports([]));
  write(path.join(bin, 'uplay_r1_loader64.dll'), forwarders(R1_API, 'uplay_r164'));
  write(path.join(bin, 'uplay_r164.dll'), peWithExports(R1_API));
  write(path.join(bin, 'orbit_api.ini'), '[Orbit]\nGameId = 420\n');
  return bin;
}

function r2Folder() {
  const bin = path.join(tmp, `r2-${++counter}`);
  write(path.join(bin, 'game.exe'), x86(peWithExports([])));
  write(path.join(bin, 'upc_r2_loader.dll'), x86(forwarders(R2_API, 'upc_r2_crack')));
  write(path.join(bin, 'upc_r2_crack.dll'), x86(peWithExports(R2_API)));
  fs.mkdirSync(path.join(bin, 'uplay_emu')); // the crack's save folder: what marks the install as emulated
  return bin;
}

// Stand-ins for the published DLLs: the bridge marker plus whatever the loaders export.
const PROXY_DLLS = {
  'uplay_r1_proxy64.dll': peWithExports([...R1_API, 'UPLAY_PROXY_IsUniversalBridge']),
  'uplay_r2_proxy32.dll': x86(peWithExports([...R2_API, 'UPLAY_PROXY_IsUniversalBridge'])),
};
const dllDir = path.join(tmp, 'dlls');
const dlls = { files: Object.fromEntries(Object.entries(PROXY_DLLS).map(([name, bytes]) => [name, write(path.join(dllDir, name), bytes)])) };
const pins = Object.fromEntries(Object.entries(PROXY_DLLS).map(([name, bytes]) => [name, sha(bytes)]));

function snapshot(dir) {
  const files = {};
  for (const entry of fs.readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (entry.isFile()) files[path.relative(dir, path.join(entry.parentPath, entry.name))] = sha(fs.readFileSync(path.join(entry.parentPath, entry.name)));
  }
  return files;
}

const SCHEMA = [{ name: 'ACH_LIBERATE' }, { name: 'ACH_HUNTER' }, { name: 'ACH_ARENA' }];
const KEYING = { prefix: '', objectiveIds: new Map([['ACH_LIBERATE', '1'], ['ACH_HUNTER', '2'], ['ACH_ARENA', '7']]) };

test('the ini names the Steam release of the uplay-steam.json row and maps each objective id', () => {
  const ini = proxy.buildIni({ mapping: FC4_ROW, keying: KEYING });
  assert.equal(ini.steamAppid, '298110');
  assert.equal(ini.mapped, 3);
  const lines = ini.text.split('\r\n');
  for (const line of ['[Settings]', 'SteamAppId=298110', 'WriteGSE=1', 'WriteGoldberg=0', 'WriteCodex=0', 'RawUnmappedIds=1', 'DebugLog=0', '[Map]']) {
    assert.ok(lines.includes(line), line);
  }
  assert.deepEqual(lines.slice(lines.indexOf('[Map]') + 1, -1), ['1=ACH_LIBERATE', '2=ACH_HUNTER', '7=ACH_ARENA']);
});

test('an id two names share, or a name the proxy could not write safely, stays out of [Map]', () => {
  const map = proxy.objectiveMap({ objectiveIds: new Map([['A', '1'], ['B', '1'], ['bad"name', '2'], ['OK', '03']]) });
  assert.deepEqual([...map], [['3', 'OK']]);
});

test('a game with no known Steam release is refused, never guessed', () => {
  for (const mapping of [null, { uplay_id: '999' }, { steam_appid: 'abc' }]) {
    assert.throws(() => proxy.buildIni({ mapping, keying: KEYING }), (error) => error.code === 'UNRESOLVED_PRODUCT');
  }
});

test('the plan reads generation and architecture from the loaders themselves', () => {
  const r1 = proxy.planProxy({ gameDir: r1Folder() });
  assert.equal(r1.safe, true, JSON.stringify(r1.issues));
  assert.deepEqual(
    r1.targets.map((target) => [path.basename(target.loader), target.flavour, target.arch, path.basename(target.original), target.proxyFile]),
    [['uplay_r1_loader64.dll', 'r1', 'x64', 'uplay_r1_orig64.dll', 'uplay_r1_proxy64.dll']]
  );
  const r2 = proxy.planProxy({ gameDir: r2Folder() });
  assert.equal(r2.safe, true, JSON.stringify(r2.issues));
  assert.deepEqual(
    r2.targets.map((target) => [path.basename(target.loader), target.flavour, target.arch, path.basename(target.original), target.proxyFile]),
    [['upc_r2_loader.dll', 'r2', 'x86', 'uplay_r2_orig32.dll', 'uplay_r2_proxy32.dll']]
  );
});

// An ALI213-style folder: a loader that carries no known emulator mark, beside a Goldberg Steam layer.
function unmarkedFolder() {
  const bin = path.join(tmp, `unmarked-${++counter}`, 'bin');
  write(path.join(bin, 'FarCry4.exe'), peWithExports([]));
  write(path.join(bin, 'uplay_r1_loader64.dll'), peWithExports(R1_API));
  write(path.join(bin, 'steam_settings', 'steam_appid.txt'), '298110');
  return bin;
}

test('a crack loader with no known mark takes the proxy, as it takes the Ubisoft fix', () => {
  const bin = unmarkedFolder();
  assert.equal(uplayR2.hasEmulatorEvidence(bin), false);
  const plan = proxy.planProxy({ gameDir: bin });
  assert.equal(plan.safe, true, JSON.stringify(plan.issues));
});

// Every Uplay loader AW Next ships, or shipped: the proxy belongs in front of the crack's original.
test("AW Next's own emulator loader is never taken for the crack's original", () => {
  const bundled = ['uplay_r1_loader.dll', 'uplay_r1_loader64.dll', 'uplay_r2_loader.dll', 'uplay_r2_loader64.dll', 'upc_r2_loader.dll', 'upc_r2_loader64.dll'];
  for (const name of bundled) {
    const bin = path.join(tmp, `own-${++counter}`);
    const flavour = name.includes('_r1_') ? 'uplayR1' : 'uplayR2';
    const loader = write(path.join(bin, name), fs.readFileSync(path.join(installer.PACKAGES.r1.dir, '..', flavour, name)));
    write(path.join(bin, 'orbit_api.ini'), '[Orbit]\nGameId = 420\n');
    assert.deepEqual(proxy.planProxy({ gameDir: bin }).issues, [{ code: 'LOADER_IS_AW_EMULATOR', file: loader }], name);
  }
});

test('an earlier AW Next emulator loader is refused too', (t) => {
  const bin = r1Folder();
  t.mock.method(installer, 'isSupersededBundledLoader', () => true);
  assert.deepEqual(proxy.planProxy({ gameDir: bin }).issues.map((issue) => issue.code), ['LOADER_IS_AW_EMULATOR']);
});

// ALI213's loaders check their own file name (Mofi's Hub, AC Rogue): renamed, the game never starts.
test('an ALI213 loader, which refuses to be renamed, is refused', () => {
  const SECTION_NAME_AT = 0x40 + 24 + 240;
  const packed = (api) => {
    const bytes = peWithExports(api);
    bytes.write('.ALI2130', SECTION_NAME_AT, 8, 'latin1');
    return bytes;
  };
  const loaders = {
    'uplay_r1_loader64.dll': [packed(R1_API), peWithExports([...R1_API, 'THEGFW'])],
    'uplay_r1_loader.dll': [x86(packed(R1_API)), x86(peWithExports([...R1_API, 'THEGFW']))],
    'upc_r2_loader64.dll': [packed(R2_API)],
    'upc_r2_loader.dll': [x86(peWithExports([...R2_API, 'THEGFW']))],
  };
  for (const [name, builds] of Object.entries(loaders)) {
    for (const bytes of builds) {
      const bin = path.join(tmp, `ali213-${++counter}`);
      write(path.join(bin, name), bytes);
      write(path.join(bin, 'orbit_api.ini'), '[Orbit]\nGameId = 420\n');
      assert.deepEqual(proxy.planProxy({ gameDir: bin }).issues.map((issue) => issue.code), ['LOADER_REFUSES_RENAME'], name);
    }
  }
});

test('a folder Ubisoft Connect registered is refused', (t) => {
  const bin = unmarkedFolder();
  t.mock.method(ubisoftRegistry, 'installs', () => [{ id: '420', dir: path.dirname(bin) }]);
  assert.deepEqual(proxy.planProxy({ gameDir: bin }).issues.map((issue) => issue.code), ['NOT_AN_EMULATED_INSTALL']);
});

test('a loader whose exports belong to the other generation is refused', () => {
  const bin = r1Folder();
  write(path.join(bin, 'uplay_r1_loader64.dll'), forwarders(R2_API, 'uplay_r164'));
  const plan = proxy.planProxy({ gameDir: bin });
  assert.equal(plan.safe, false);
  assert.ok(plan.issues.some((issue) => issue.code === 'LOADER_GENERATION_MISMATCH'));
});

test('install then remove gives back every file byte for byte', () => {
  const bin = r1Folder();
  const before = snapshot(bin);
  const plan = proxy.planProxy({ gameDir: bin });
  const ini = proxy.buildIni({ mapping: FC4_ROW, keying: KEYING });
  proxy.install({ plan, dlls, iniText: ini.text, pins });

  const loader = path.join(bin, 'uplay_r1_loader64.dll');
  assert.ok(fs.readFileSync(loader).equals(PROXY_DLLS['uplay_r1_proxy64.dll']));
  assert.equal(sha(fs.readFileSync(path.join(bin, 'uplay_r1_orig64.dll'))), before['uplay_r1_loader64.dll']);
  assert.equal(fs.readFileSync(path.join(bin, proxy.INI_NAME), 'utf8'), ini.text);
  assert.equal(uplayR2.isAchievementProxy(loader), true);
  assert.equal(proxy.planProxy({ gameDir: bin }).issues[0].code, 'PROXY_INSTALLED');

  assert.ok(proxy.remove({ gameDir: bin }));
  assert.deepEqual(snapshot(bin), before);
  assert.equal(proxy.remove({ gameDir: bin }), null, 'nothing to remove a second time');
});

// A running game holds its loader or the original: the step stops there, and must be offered again once it closes.
test('a removal or an install stopped by a locked file can be done again', (t) => {
  const bin = r1Folder();
  const before = snapshot(bin);
  const original = path.join(bin, 'uplay_r1_orig64.dll');
  const loader = path.join(bin, 'uplay_r1_loader64.dll');
  const ini = proxy.buildIni({ mapping: FC4_ROW, keying: KEYING });
  const install = () => proxy.install({ plan: proxy.planProxy({ gameDir: bin }), dlls, iniText: ini.text, pins });
  const whileLocked = (file, names, run) => {
    const mocks = names.map((name) => {
      const real = fs[name];
      return t.mock.method(fs, name, (...args) => {
        // A copy may still read it; everything else that names it is refused.
        const touched = name === 'copyFileSync' ? args.slice(1, 2) : args.slice(0, 2);
        if (touched.some((arg) => typeof arg === 'string' && path.resolve(arg) === file)) throw Object.assign(new Error('EBUSY: resource busy or locked'), { code: 'EBUSY' });
        return real(...args);
      });
    });
    try {
      assert.throws(run);
    } finally {
      for (const mock of mocks) mock.mock.restore();
    }
  };

  install();
  whileLocked(original, ['unlinkSync', 'rmSync'], () => proxy.remove({ gameDir: bin }));
  assert.equal(proxy.planProxy({ gameDir: bin }).safe, true, 'after the removal');

  whileLocked(loader, ['renameSync', 'copyFileSync', 'unlinkSync', 'writeFileSync'], install);
  assert.equal(fs.existsSync(`${loader}.aw-proxy.tmp`), false);
  assert.equal(proxy.planProxy({ gameDir: bin }).safe, true, 'after the install');

  install();
  proxy.remove({ gameDir: bin });
  assert.equal(fs.existsSync(original), false);
  assert.equal(snapshot(bin)['uplay_r1_loader64.dll'], before['uplay_r1_loader64.dll']);
});

test('a DLL whose SHA-256 differs from its pin is refused before the folder is touched', () => {
  const bin = r1Folder();
  const before = snapshot(bin);
  const plan = proxy.planProxy({ gameDir: bin });
  const wrongPins = { ...pins, 'uplay_r1_proxy64.dll': 'f'.repeat(64) };
  assert.throws(() => proxy.install({ plan, dlls, iniText: 'x', pins: wrongPins }), (error) => error.code === 'PROXY_HASH_MISMATCH');
  assert.deepEqual(snapshot(bin), before);
});

test('a proxy missing one of the loader exports is refused, so the game cannot fail to start', () => {
  const bin = r1Folder();
  const plan = proxy.planProxy({ gameDir: bin });
  const short = peWithExports(['UPLAY_Init', 'UPLAY_PROXY_IsUniversalBridge']);
  const file = write(path.join(tmp, 'short', 'uplay_r1_proxy64.dll'), short);
  assert.throws(
    () => proxy.install({ plan, dlls: { files: { 'uplay_r1_proxy64.dll': file } }, iniText: 'x', pins: { 'uplay_r1_proxy64.dll': sha(short) } }),
    (error) => error.code === 'PROXY_MISSING_EXPORTS' && error.missing.includes('UPLAY_ACH_EarnAchievement')
  );
});

test('the shipped zip URL names a fixed release tag and every DLL has a real pin', () => {
  // A fixed tag, never releases/latest: an installed copy must find the exact bytes it pins.
  assert.match(proxy.PROXY_ZIP_URL, /^https:\/\/github\.com\/Shirowwww\/Achievement-Watcher-Next\/releases\/download\/v\d+\.\d+\.\d+\/aw-uplay-proxy\.zip$/);
  assert.deepEqual(Object.keys(proxy.PROXY_SHA256).sort(), ['uplay_r1_proxy32.dll', 'uplay_r1_proxy64.dll', 'uplay_r2_proxy32.dll', 'uplay_r2_proxy64.dll']);
  for (const [name, pin] of Object.entries(proxy.PROXY_SHA256)) assert.match(pin, /^[0-9a-f]{64}$/, name);
});

test('an unpublished build (no URL or an empty pin) installs nothing', async () => {
  const bin = r1Folder();
  const plan = proxy.planProxy({ gameDir: bin });
  const empty = { ...pins, 'uplay_r1_proxy64.dll': '' };
  assert.throws(() => proxy.install({ plan, dlls, iniText: 'x', pins: empty }), (error) => error.code === 'PROXY_NOT_PUBLISHED');
  const cacheDir = path.join(tmp, 'cache-empty');
  await assert.rejects(proxy.ensureProxyDlls({ cacheDir, names: ['uplay_r1_proxy64.dll'], url: '', pins }), (error) => error.code === 'PROXY_NOT_PUBLISHED');
  await assert.rejects(proxy.ensureProxyDlls({ cacheDir, names: ['uplay_r1_proxy64.dll'], url: ZIP_URL, pins: empty }), (error) => error.code === 'PROXY_NOT_PUBLISHED');
});

test('the shipped pins are the DLLs the committed source builds (when a local build is given)', { skip: !process.env.AW_UPLAY_PROXY_OUT && 'set AW_UPLAY_PROXY_OUT to a build.sh output folder' }, () => {
  for (const [name, pin] of Object.entries(proxy.PROXY_SHA256)) {
    assert.equal(sha(fs.readFileSync(path.join(process.env.AW_UPLAY_PROXY_OUT, name))), pin, name);
  }
});

// The release asset as tools/uplay-proxy/pack.js builds it, served by a fake download.
const ZIP_URL = 'https://example.invalid/aw-uplay-proxy.zip';
const releaseZip = (entries) => zipBuffer(entries.map(([name, data]) => ({ name, data: Buffer.from(data) })));
const serveZip = (bytes) => async (_url, dir) => ({ path: write(path.join(dir, 'aw-uplay-proxy.zip'), bytes) });
const GOOD_ENTRIES = [...Object.entries(PROXY_DLLS), ['SHA256SUMS', 'sums'], ['LICENSE', 'MIT'], ['README.txt', 'readme']];
const WANTED = Object.keys(PROXY_DLLS);

async function refusedZip(entries, code) {
  const cacheDir = fs.mkdtempSync(path.join(tmp, 'cache-'));
  await assert.rejects(
    proxy.ensureProxyDlls({ cacheDir, names: WANTED, url: ZIP_URL, pins, download: serveZip(releaseZip(entries)) }),
    (error) => error.code === code
  );
  assert.deepEqual(fs.readdirSync(cacheDir), [], 'neither the zip nor any DLL from it is kept');
}

test('the release zip is downloaded once and each DLL in it is checked against its own pin', async () => {
  const cacheDir = path.join(tmp, 'cache-good');
  let downloads = 0;
  const serve = serveZip(releaseZip(GOOD_ENTRIES));
  const fetch = (url, dir) => (downloads++, serve(url, dir));
  const first = await proxy.ensureProxyDlls({ cacheDir, names: WANTED, url: ZIP_URL, pins, download: fetch });
  for (const name of WANTED) assert.ok(fs.readFileSync(first.files[name]).equals(PROXY_DLLS[name]), name);
  assert.deepEqual(fs.readdirSync(cacheDir).sort(), WANTED.toSorted(), 'only the DLLs are kept');
  await proxy.ensureProxyDlls({ cacheDir, names: WANTED, url: ZIP_URL, pins, download: fetch });
  assert.equal(downloads, 1, 'a verified cache is reused');
});

test('a DLL in the zip whose hash differs from its pin refuses the whole download', async () => {
  const tampered = GOOD_ENTRIES.map(([name, data]) => [name, name === 'uplay_r2_proxy32.dll' ? Buffer.from('evil') : data]);
  await refusedZip(tampered, 'PROXY_HASH_MISMATCH');
});

test('a zip missing one of the wanted DLLs is refused', async () => {
  await refusedZip(GOOD_ENTRIES.filter(([name]) => name !== 'uplay_r1_proxy64.dll'), 'PROXY_DLL_MISSING');
});

test('a zip with an entry outside its root is refused before anything is written', async () => {
  for (const name of ['../uplay_r1_proxy64.dll', '..\\evil.dll', 'sub/uplay_r1_proxy64.dll', 'C:evil.dll', '/abs.dll']) {
    await refusedZip([...GOOD_ENTRIES, [name, 'x']], 'PROXY_ARCHIVE_UNSAFE');
  }
  assert.equal(fs.existsSync(path.join(tmp, 'uplay_r1_proxy64.dll')), false);
  assert.equal(fs.existsSync(path.join(tmp, 'evil.dll')), false);
});

test('with the proxy in place the Uplay fix refuses, the diagnosis names it and no shim is reported', () => {
  const bin = r1Folder();
  proxy.install({ plan: proxy.planProxy({ gameDir: bin }), dlls, iniText: proxy.buildIni({ mapping: FC4_ROW, keying: KEYING }).text, pins });
  assert.equal(uplayR2.forwardingShimState(bin), null);
  const report = uplayR2.diagnose({ gameDir: bin, appid: '298110', name: 'Far Cry 4' });
  assert.ok(report.proxy);
  assert.equal(report.proxy.steamAppid, '298110');
  const plan = installer.planInstall({ gameDir: bin, flavour: 'r1' });
  assert.ok(plan.issues.some((issue) => issue.code === 'ACHIEVEMENT_PROXY_INSTALLED'));
});

test('bare ids and the names the proxy wrote both map onto the schema, in the library and the Watchdog', () => {
  const table = { 1: 'ACH_LIBERATE', 2: 'ACH_HUNTER', 7: 'ACH_ARENA' };
  const objectiveMap = (appid) => (appid === '298110' ? table : {});
  const save = { ACH_LIBERATE: { earned: true, earned_time: 1 }, 7: { earned: true, earned_time: 2 } };
  const names = SCHEMA.map((entry) => entry.name);
  assert.equal(uplayR2Live.isBareObjectiveSave(Object.keys(save), '298110', { apiNames: names, objectiveMap, siblingLookup: () => [], files: [] }), true);
  // Without a recorded table a mixed save stays an ordinary Steam save.
  assert.equal(uplayR2Live.isBareObjectiveSave(Object.keys(save), '298110', { apiNames: names, objectiveMap: () => ({}), siblingLookup: () => [], files: [] }), false);

  const mapped = achievements._internal.remapBareObjectiveKeys(save, SCHEMA, '298110', { objectiveMap });
  assert.deepEqual(Object.keys(mapped).sort(), ['ACH_ARENA', 'ACH_LIBERATE']);

  const live = [{ name: 'ACH_LIBERATE', achieved: true }, { name: '7', achieved: true }];
  assert.equal(uplayR2Live.remapObjectiveIds(live, SCHEMA, { objectiveIds: table }), 1);
  assert.deepEqual(live.map((entry) => entry.name).sort(), ['ACH_ARENA', 'ACH_LIBERATE']);
});

function healthFor(bin, overrides = {}) {
  return gameHealth.deriveHealth({
    appid: '298110',
    name: 'Far Cry 4',
    gameDir: bin,
    gameDirExists: true,
    installed: true,
    exe: path.join(bin, 'FarCry4.exe'),
    exeExists: true,
    isUbisoft: true,
    achievements: { total: 3, unlocked: 0 },
    playtime: { total: 60, lastPlayed: 1797589199 },
    uplay: uplayR2.diagnose({ gameDir: bin, appid: '298110', name: 'Far Cry 4' }),
    crackLoader: null,
    ...overrides,
  });
}

test('Game Health offers the proxy for the RELOADED relay only while Settings turns it on', () => {
  const bin = r1Folder();
  const off = healthFor(bin, { uplayProxy: null });
  assert.equal(off.reason, 'uplay-forwarding-shim');
  assert.ok(!off.actions.includes(gameHealth.ACTION.INSTALL_UPLAY_PROXY));

  const on = healthFor(bin, { uplayProxy: { offer: true } });
  assert.equal(on.reason, 'uplay-forwarding-shim-proxy');
  assert.deepEqual(on.checks.find((check) => check.id === 'uplay').actions, [gameHealth.ACTION.INSTALL_UPLAY_PROXY]);
});

test('Game Health shows an installed proxy and offers its removal', () => {
  const bin = r1Folder();
  proxy.install({ plan: proxy.planProxy({ gameDir: bin }), dlls, iniText: proxy.buildIni({ mapping: FC4_ROW, keying: KEYING }).text, pins });
  const row = healthFor(bin).checks.find((check) => check.id === 'uplay');
  assert.equal(row.level, gameHealth.LEVEL.OK);
  assert.equal(row.params.proxy, true);
  assert.deepEqual(row.actions, [gameHealth.ACTION.REMOVE_UPLAY_PROXY]);

  fs.rmSync(path.join(bin, 'uplay_r1_orig64.dll'));
  const broken = healthFor(bin);
  assert.equal(broken.reason, 'uplay-proxy-broken');
  assert.equal(broken.checks.find((check) => check.id === 'uplay').level, gameHealth.LEVEL.FAIL);
});

test('a release that does not carry the proxy zip yet reads as not published, and leaves nothing behind', async () => {
  const cacheDir = fs.mkdtempSync(path.join(tmp, 'cache-'));
  const missing = async () => {
    throw Object.assign(new Error('Not Found'), { code: 404 });
  };
  await assert.rejects(proxy.ensureProxyDlls({ cacheDir, names: WANTED, url: ZIP_URL, pins, download: missing }), (error) => error.code === 'PROXY_NOT_PUBLISHED');
  assert.deepEqual(fs.readdirSync(cacheDir), []);
});
