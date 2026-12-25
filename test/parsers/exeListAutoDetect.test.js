'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../helpers/tempDir');

const userData = makeTempDir('aw-exelist-');
fs.mkdirSync(path.join(userData, 'cfg'), { recursive: true });

const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron' || request === '@electron/remote') {
    return { app: { getPath: () => userData } };
  }
  return originalLoad.call(this, request, parent, isMain);
};

const exeList = require('../../app/parser/exeList.js');
const { peBytes } = require('../helpers/fakePe.js');

function writeBytes(file, size = 128) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, peBytes(size));
}

function tmpGame(name) {
  return makeTempDir(`aw-list-${name}-`);
}

test('reconcile pre-fills confident installs and creates empty entries for ambiguous ones', async () => {
  const confidentDir = tmpGame('confident');
  writeBytes(path.join(confidentDir, 'OnlyGame.exe'));

  const ambiguousDir = tmpGame('ambiguous');
  writeBytes(path.join(ambiguousDir, 'Foo.exe'));
  writeBytes(path.join(ambiguousDir, 'Bar.exe'));

  const changed = await exeList.reconcile([
    { appid: '1001', name: 'Only Game', gameDir: confidentDir },
    { appid: '1002', name: 'Ambiguous Game', gameDir: ambiguousDir },
  ]);
  assert.ok(changed >= 2);

  const list = await exeList.list();
  const confident = list.find((e) => String(e.appid) === '1001');
  const ambiguous = list.find((e) => String(e.appid) === '1002');
  assert.ok(confident);
  assert.strictEqual(confident.exe, path.join(confidentDir, 'OnlyGame.exe'));
  assert.ok(ambiguous);
  assert.strictEqual(ambiguous.exe, '');
});

test('reconcile finds a lost exe again by the binary already watched for the game', async () => {
  const gameDir = tmpGame('watched');
  for (const name of ['DS2.exe', 'crs-handler.exe', 'crs-video.exe']) writeBytes(path.join(gameDir, name));
  const game = { appid: '3280350', name: 'DEATH STRANDING 2: ON THE BEACH', gameDir };
  const exeOf = async () => (await exeList.list()).find((e) => String(e.appid) === game.appid).exe;

  await exeList.reconcile([game]);
  assert.strictEqual(await exeOf(), '');

  fs.writeFileSync(path.join(userData, 'cfg', 'gameIndex.json'), JSON.stringify([{ appid: game.appid, name: game.name, binary: 'DS2.exe' }]));
  await exeList.reconcile([game]);
  assert.strictEqual(await exeOf(), path.join(gameDir, 'DS2.exe'));
});

test('reconcile trusts a launcher-provided exe even without a gameDir', async () => {
  const exePath = path.join(tmpGame('authoritative'), 'LauncherKnown.exe');
  writeBytes(exePath);

  await exeList.reconcile([
    { appid: '2001', name: 'Epic Game', exe: exePath, exeConfident: true },
  ]);

  const list = await exeList.list();
  const entry = list.find((e) => String(e.appid) === '2001');
  assert.ok(entry);
  assert.strictEqual(entry.exe, exePath);
});

test('reconcile never overwrites a manually configured exe', async () => {
  const manualExe = path.join(tmpGame('manual'), 'ManualChoice.exe');
  writeBytes(manualExe);
  await exeList.add({ appid: '3001', exe: manualExe, args: '-windowed' });

  const detectedDir = tmpGame('detected');
  writeBytes(path.join(detectedDir, 'AutoDetected.exe'));

  await exeList.reconcile([
    { appid: '3001', name: 'Manual Game', gameDir: detectedDir },
  ]);

  const list = await exeList.list();
  const entry = list.find((e) => String(e.appid) === '3001');
  assert.ok(entry);
  assert.strictEqual(entry.exe, manualExe);
  assert.strictEqual(entry.args, '-windowed');
});

test('two additions started together both reach the file', async () => {
  const first = path.join(tmpGame('together-a'), 'A.exe');
  const second = path.join(tmpGame('together-b'), 'B.exe');
  await Promise.all([exeList.add({ appid: '4001', exe: first, args: '' }), exeList.add({ appid: '4002', exe: second, args: '' })]);
  const list = await exeList.list();
  assert.equal(list.find((e) => String(e.appid) === '4001').exe, first);
  assert.equal(list.find((e) => String(e.appid) === '4002').exe, second);
});

test('a detected exe never replaces one recorded in the meantime', async () => {
  const chosen = path.join(tmpGame('chosen'), 'Chosen.exe');
  const detected = path.join(tmpGame('late'), 'Detected.exe');
  await exeList.add({ appid: '5001', exe: chosen, args: '-x' });
  assert.equal(await exeList.fillIfUnchanged({ appid: '5001', exe: detected }), chosen);
  assert.equal(await exeList.fillIfUnchanged({ appid: '5002', exe: detected }), detected);
  const list = await exeList.list();
  assert.equal(list.find((e) => String(e.appid) === '5001').args, '-x');
  assert.equal(list.find((e) => String(e.appid) === '5002').exe, detected);
});

test('a detected exe replaces the vanished path the caller read', async () => {
  const vanished = path.join(tmpGame('vanished'), 'Gone.exe');
  const detected = path.join(tmpGame('found'), 'Found.exe');
  await exeList.add({ appid: '5003', exe: vanished, args: '-y' });
  assert.equal(await exeList.fillIfUnchanged({ appid: '5003', exe: detected }, vanished), detected);
  const entry = (await exeList.list()).find((e) => String(e.appid) === '5003');
  assert.deepEqual([entry.exe, entry.args], [detected, '-y']);
});

test('a corrupt list is set aside whole, and an exe can be chosen again', async (t) => {
  const file = exeList.exeListFile(userData);
  const before = fs.readFileSync(file, 'utf8');
  t.after(() => fs.writeFileSync(file, before));
  const exe = path.join(tmpGame('corrupt'), 'X.exe');
  fs.writeFileSync(file, '{broken');

  const rename = t.mock.method(fs, 'renameSync', () => {
    throw Object.assign(new Error('EPERM'), { code: 'EPERM' });
  });
  await exeList.add({ appid: '6001', exe, args: '' });
  assert.equal(fs.readFileSync(file, 'utf8'), '{broken', 'never overwritten when it cannot be moved');
  rename.mock.restore();

  await exeList.add({ appid: '6001', exe, args: '' });
  assert.equal((await exeList.get('6001')).exe, exe);
  const aside = fs.readdirSync(path.dirname(file)).filter((name) => name.includes('.corrupt-'));
  assert.deepEqual(aside.map((name) => fs.readFileSync(path.join(path.dirname(file), name), 'utf8')), ['{broken']);
});

test('reconcile picks the exe Steam declares over a bigger unrelated one', async () => {
  const gameDir = tmpGame('declared');
  writeBytes(path.join(gameDir, 'Editor.exe'), 64 * 1024);
  writeBytes(path.join(gameDir, 'bin', 'cdx_win64.exe'));
  const cache = path.join(userData, 'steam_cache', 'steamdb_launch', '7001.json');
  fs.mkdirSync(path.dirname(cache), { recursive: true });
  fs.writeFileSync(cache, JSON.stringify({ process_name: 'cdx_win64.exe', best_process_name: 'cdx_win64.exe' }));

  await exeList.reconcile([{ appid: '7001', name: 'Codename', gameDir }]);
  const list = await exeList.list();
  assert.equal(list.find((e) => String(e.appid) === '7001').exe, path.join(gameDir, 'bin', 'cdx_win64.exe'));
});

/*
  An account game (RetroAchievements) given the executable of a port that the folder scan also
  listed as an unidentified "local-" tile: the account game keeps the path, the placeholder drops it,
  even when the placeholder's name matches the file better and comes first in the list.
*/
test('a placeholder tile over the same install never takes the executable set for an account game', async () => {
  const dir = tmpGame('twin-snakes');
  const exe = path.join(dir, 'build', 'MGSTwinSnakes.exe');
  writeBytes(exe);
  const placeholder = { appid: 'local-5e1f00aa', name: 'MGSTwinSnakes', source: 'Unconfigured', gameDir: dir };
  const account = { appid: 'ra-1446', name: 'Metal Gear Solid: The Twin Snakes (GameCube)', source: 'RetroAchievements' };
  await exeList.save([
    { appid: placeholder.appid, exe, args: '' },
    { appid: account.appid, exe, args: '' },
  ]);

  await exeList.reconcile([placeholder, account]);
  let list = await exeList.list();
  assert.strictEqual(list.find((e) => e.appid === account.appid).exe, exe, 'the account game keeps the path the user set');
  assert.strictEqual(list.find((e) => e.appid === placeholder.appid).exe, '', 'the placeholder hands it over');

  // The next scan no longer lists the placeholder (its folder is claimed): the path still stays.
  await exeList.reconcile([account]);
  list = await exeList.list();
  assert.strictEqual(list.find((e) => e.appid === account.appid).exe, exe);
});

/*
  The same account game against a real record of the port's install (RecompLauncher's own tile of
  the game): whichever comes first, and whether that tile has the executable too, the path the user
  set for the account game survives the scan, and the port's tile keeps its own.
*/
for (const order of ['port first', 'account first']) {
  for (const portHasExe of [false, true]) {
    for (const accountSource of ['RetroAchievements', 'PlayStation Network', 'Xbox 360 Profile']) {
      test(`an account game keeps its executable over a port tile of the same install (${accountSource}, ${order}, port exe ${portHasExe})`, async () => {
        const dir = tmpGame('primerecomp');
        const exe = path.join(dir, 'primerecomp.exe');
        writeBytes(exe);
        const port = { appid: 'recomplauncher-primerecomp', name: 'Prime Recomp', source: 'RecompLauncher', gameDir: dir };
        const account = { appid: 'ra-3154', name: 'Metroid Prime (GameCube)', source: accountSource, gameDir: dir };
        const rows = [
          { appid: port.appid, exe: portHasExe ? exe : '', args: '' },
          { appid: account.appid, exe, args: '' },
        ];
        const games = order === 'port first' ? [port, account] : [account, port];
        await exeList.save(order === 'port first' ? rows : rows.toReversed());

        await exeList.reconcile(games);
        let list = await exeList.list();
        assert.strictEqual(list.find((e) => e.appid === account.appid).exe, exe, 'the account game keeps the path the user set');
        if (portHasExe) assert.strictEqual(list.find((e) => e.appid === port.appid).exe, exe, 'the port tile keeps its own');

        // A second scan, with the account game's folder now known from that path: still there.
        await exeList.reconcile(games);
        list = await exeList.list();
        assert.strictEqual(list.find((e) => e.appid === account.appid).exe, exe);
      });
    }
  }
}

test('an account game with no folder of its own keeps an executable set inside a port tile', async () => {
  const dir = tmpGame('mgs-snakes');
  const exe = path.join(dir, 'mgs_snakes.exe');
  writeBytes(exe);
  const port = { appid: 'recomplauncher-mgs-snakes', name: 'Twin Snakes Recomp', source: 'RecompLauncher', gameDir: dir };
  const account = { appid: 'ra-3535', name: 'Metal Gear Solid: The Twin Snakes (GameCube)', source: 'RetroAchievements' };
  await exeList.save([{ appid: account.appid, exe, args: '' }]);

  await exeList.reconcile([port, account]);
  const list = await exeList.list();
  assert.strictEqual(list.find((e) => e.appid === account.appid).exe, exe);
});

test('three games of one collection keep the exe the user picked through every reconcile', async () => {
  const dir = tmpGame('collection');
  const launcher = path.join(dir, 'Uncharted.exe');
  const chosen = path.join(dir, 'Uncharted4.exe');
  writeBytes(launcher);
  writeBytes(chosen);
  const library = ['09798', '09799', '09801'].map((id) => ({ appid: `ps4recomp-NPWR${id}_00`, name: `Uncharted ${id}`, gameDir: dir, exe: launcher, exeConfident: true }));
  const third = library[2].appid;
  for (const g of library) await exeList.remove(g.appid);

  await exeList.reconcile(library);
  await exeList.add({ appid: third, exe: chosen, args: '', picked: true });
  for (let scan = 0; scan < 3; scan++) await exeList.reconcile(library);

  const rows = await exeList.list();
  assert.equal(rows.find((r) => r.appid === third).exe, chosen, 'the picked exe survives each rescan');
  assert.equal(rows.find((r) => r.appid === third).picked, true);
  assert.equal(rows.filter((r) => r.appid !== third && r.exe === chosen).length, 0);
});

test('an exe two games are set to by hand stays on both, and unlinking makes the game automatic again', async () => {
  const dir = tmpGame('shared-pick');
  const exe = path.join(dir, 'Shared.exe');
  writeBytes(exe);
  const library = [
    { appid: 'pick-a', name: 'Shared', gameDir: dir },
    { appid: 'pick-b', name: 'Other Name', gameDir: dir },
  ];
  await exeList.add({ appid: 'pick-a', exe, args: '', picked: true });
  await exeList.add({ appid: 'pick-b', exe, args: '', picked: true });
  await exeList.reconcile(library);
  let rows = await exeList.list();
  assert.equal(rows.find((r) => r.appid === 'pick-a').exe, exe);
  assert.equal(rows.find((r) => r.appid === 'pick-b').exe, exe);

  await exeList.add({ appid: 'pick-b', exe: '', args: '' });
  rows = await exeList.list();
  assert.equal(rows.find((r) => r.appid === 'pick-b').picked, undefined, 'unlink drops the mark');
});

test('a picked exe on a drive that is not there right now is kept', async () => {
  const gone = path.join(tmpGame('unplugged'), 'Missing.exe');
  await exeList.add({ appid: 'pick-gone', exe: gone, args: '', picked: true });
  await exeList.reconcile([{ appid: 'pick-gone', name: 'Gone Game' }]);
  const rows = await exeList.list();
  assert.equal(rows.find((r) => r.appid === 'pick-gone').exe, gone);
});
