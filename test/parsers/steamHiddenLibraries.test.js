'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');

const fs = require('node:fs');
const os = require('node:os');

const { isInsideAnyFolder, steamLibraryList } = require('../../app/parser/steamLibrary.js');
const { dropHiddenLibraryGames } = require('../../app/parser/steam.js');

const external = path.resolve('/drives/external/SteamLibrary');
const main = path.resolve('/steam');

const installs = new Map([
  ['10', { name: 'Kept', gameDir: path.join(main, 'steamapps', 'common', 'Kept') }],
  ['20', { name: 'Stored away', gameDir: path.join(external, 'steamapps', 'common', 'Stored away') }],
]);

const record = (appid) => ({ appid, source: 'Steam (me)', data: { type: 'steamAPI' } });

test('a folder matches the games inside it, never a sibling that only shares its prefix', () => {
  assert.equal(isInsideAnyFolder(path.join(external, 'steamapps', 'common', 'Game'), [external]), true);
  assert.equal(isInsideAnyFolder(external, [external]), true);
  assert.equal(isInsideAnyFolder(`${external}2${path.sep}steamapps`, [external]), false);
  assert.equal(isInsideAnyFolder(path.join(main, 'steamapps'), [external]), false);
  assert.equal(isInsideAnyFolder('', [external]), false);
  assert.equal(isInsideAnyFolder(path.join(external, 'x'), []), false);
});

test('Windows folders match whatever their case or trailing separator', () => {
  assert.equal(isInsideAnyFolder('E:\\SteamLibrary\\steamapps\\common\\Game', ['e:\\steamlibrary\\'], 'win32'), true);
  assert.equal(isInsideAnyFolder('E:\\SteamLibrary2\\steamapps', ['E:\\SteamLibrary'], 'win32'), false);
});

test('games installed in a hidden Steam library leave the list, the others stay', () => {
  const { kept, hidden } = dropHiddenLibraryGames([record('10'), record('20'), record('30')], installs, [external]);

  assert.deepEqual(
    kept.map((r) => r.appid),
    ['10', '30']
  );
  assert.deepEqual([...hidden], ['20']);
});

test('no hidden library keeps every game', () => {
  const records = [record('10'), record('20')];
  const { kept, hidden } = dropHiddenLibraryGames(records, installs, []);

  assert.equal(kept.length, 2);
  assert.equal(hidden.size, 0);
});

function steamWith(libraries) {
  const client = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-steamlibs-'));
  fs.mkdirSync(path.join(client, 'steamapps'));
  if (libraries) {
    const body = libraries.map((dir, i) => `  "${i + 1}"\n  {\n    "path"\t\t"${dir.replace(/\\/g, '\\\\')}"\n  }`).join('\n');
    fs.writeFileSync(path.join(client, 'steamapps', 'libraryfolders.vdf'), `"libraryfolders"\n{\n${body}\n}\n`);
  }
  return client;
}

test('the Settings list follows libraryfolders.vdf: a hidden folder Steam dropped is gone', () => {
  const client = steamWith([external]);
  const rows = steamLibraryList(client, [external, path.resolve('/old/drive')]);

  assert.deepEqual(rows, [
    { dir: client, shown: true },
    { dir: external, shown: false },
  ]);
});

test('a library Steam still lists stays even when its drive is unplugged', () => {
  const gone = path.resolve('/unplugged/SteamLibrary');
  const client = steamWith([gone]);
  const rows = steamLibraryList(client, [gone]);

  assert.deepEqual(rows.find((r) => r.dir === gone), { dir: gone, shown: false });
});

test('an unreadable libraryfolders.vdf keeps the saved hidden folders', () => {
  const client = steamWith(null);
  const rows = steamLibraryList(client, [external]);

  assert.deepEqual(rows.find((r) => r.dir === external), { dir: external, shown: false });
});

function steamWithEntries(entries) {
  const client = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-steamlibs-'));
  fs.mkdirSync(path.join(client, 'steamapps'));
  const body = entries
    .map(
      ({ dir, contentid, verified }, i) =>
        `\t"${i}"\n\t{\n\t\t"path"\t\t"${dir.replace(/\\/g, '\\\\')}"\n\t\t"contentid"\t\t"${contentid}"\n\t\t"time_last_update_verified"\t\t"${verified}"\n\t\t"apps"\n\t\t{\n\t\t\t"234140"\t\t"1"\n\t\t}\n\t}`
    )
    .join('\n');
  fs.writeFileSync(path.join(client, 'steamapps', 'libraryfolders.vdf'), `"libraryfolders"\n{\n${body}\n}\n`);
  return client;
}

test('a library moved twice is listed once: Steam keeps the old paths under the same contentid', () => {
  const current = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-steamlib-current-'));
  const client = steamWithEntries([
    { dir: path.resolve('/moved/_games/Steam'), contentid: '1337', verified: '1795764242' },
    { dir: path.resolve('/moved/Games/Steam'), contentid: '1337', verified: '0' },
    { dir: current, contentid: '1337', verified: '1797789606' },
  ]);

  assert.deepEqual(
    steamLibraryList(client, []).map((r) => r.dir),
    [client, current]
  );
});

test('an unplugged library listed under several old paths keeps only the last one verified', () => {
  const newest = path.resolve('/unplugged/new/Steam');
  const client = steamWithEntries([
    { dir: path.resolve('/unplugged/old/Steam'), contentid: '42', verified: '100' },
    { dir: newest, contentid: '42', verified: '200' },
    { dir: path.resolve('/unplugged/other/Steam'), contentid: '7', verified: '0' },
  ]);

  assert.deepEqual(
    steamLibraryList(client, []).map((r) => r.dir),
    [client, newest, path.resolve('/unplugged/other/Steam')]
  );
});
