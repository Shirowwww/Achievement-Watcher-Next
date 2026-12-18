'use strict';

/*
  Far Cry 4 imports six Uplay R1 functions the upstream emulator build does not export; with one
  import missing, Windows refuses the DLL and the game quits before the emulator logs anything.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const pe = require('../../app/util/pe.js');
const patch = require('../../tools/uplay/add-r1-exports.js');

const R1_DIR = path.join(__dirname, '..', '..', 'app', 'resources', 'uplayR1');
const LOADERS = Object.freeze({
  'uplay_r1_loader.dll': 'x86',
  'upc_r1_loader.dll': 'x86',
  'uplay_r1_loader64.dll': 'x64',
  'upc_r1_loader64.dll': 'x64',
});
const ADDED_NAMES = [
  'UPLAY_GetInstallationError',
  'UPLAY_PRESENCE_SetRichPresenceLine',
  'UPLAY_PRESENCE_SetRichPresencePropertyInt32',
  'UPLAY_PRESENCE_SetRichPresencePropertyString',
  'UPLAY_SetLocale',
  'UPLAY_StartPlatform',
];
const UPSTREAM_EXPORT_COUNT = 138;
const SCN_MEM_EXECUTE = 0x20000000;

function exportTable(buf) {
  const h = patch.readHeaders(buf);
  const table = patch.readExports(buf, h);
  const rvaOf = new Map(table.names.map((n) => [n.name, table.functions[n.index]]));
  const dirRva = buf.readUInt32LE(h.dataDirs);
  const dirSize = buf.readUInt32LE(h.dataDirs + 4);
  return { h, table, rvaOf, dirRva, dirSize };
}

function isExecutable(buf, h, rva) {
  for (let i = 0; i < h.sectionCount; i++) {
    const at = h.sectionTable + i * 40;
    const va = buf.readUInt32LE(at + 12);
    const size = buf.readUInt32LE(at + 8);
    if (rva >= va && rva < va + size) return (buf.readUInt32LE(at + 36) & SCN_MEM_EXECUTE) !== 0;
  }
  return false;
}

for (const [name, arch] of Object.entries(LOADERS)) {
  test(`${name} exports the six functions Far Cry 4 imports`, () => {
    const names = pe.readExportNames(path.join(R1_DIR, name));
    for (const added of ADDED_NAMES) assert.ok(names.includes(added), `${name} lacks ${added}`);
    assert.equal(names.length, UPSTREAM_EXPORT_COUNT + ADDED_NAMES.length);
    assert.equal(pe.exeArch(path.join(R1_DIR, name)), arch);
  });
}

for (const name of ['uplay_r1_loader.dll', 'uplay_r1_loader64.dll']) {
  test(`${name}: the added exports are real code with the emulator's own return values`, () => {
    const buf = fs.readFileSync(path.join(R1_DIR, name));
    const { h, table, rvaOf, dirRva, dirSize } = exportTable(buf);
    const bytesAt = (rva, length) => [...buf.subarray(patch.rvaToOffset(h, rva), patch.rvaToOffset(h, rva) + length)];

    for (const added of ADDED_NAMES) {
      const rva = rvaOf.get(added);
      assert.ok(rva < dirRva || rva >= dirRva + dirSize, `${added} would read as a forwarder`);
      assert.ok(isExecutable(buf, h, rva), `${added} does not point at executable code`);
    }
    assert.deepEqual(bytesAt(rvaOf.get('UPLAY_GetInstallationError'), 3), [0x31, 0xc0, 0xc3], 'no installation error');
    for (const one of ADDED_NAMES.filter((n) => /SetLocale|PRESENCE/.test(n))) {
      assert.deepEqual(bytesAt(rvaOf.get(one), 6), [0xb8, 1, 0, 0, 0, 0xc3], `${one} reports success`);
    }

    // StartPlatform does what StartCN and Startup do in this build: UPLAY_Start(0, 0).
    const start = rvaOf.get('UPLAY_Start');
    const stub = rvaOf.get('UPLAY_StartPlatform');
    const code = bytesAt(stub, 9);
    const target = stub + 9 + buf.readInt32LE(patch.rvaToOffset(h, stub) + 5);
    if (h.arch === 'x64') assert.deepEqual(code.slice(0, 5), [0x31, 0xc9, 0x31, 0xd2, 0xe9]);
    else assert.deepEqual(code.slice(0, 5), [0x6a, 0x00, 0x6a, 0x00, 0xe8]);
    assert.equal(target, start);
    assert.ok(isExecutable(buf, h, start));

    // Upstream ordinals keep their slots: the original exports fill the first 138 function entries.
    assert.equal(table.base, 1);
    for (const added of ADDED_NAMES) {
      assert.ok(table.functions.indexOf(rvaOf.get(added)) >= UPSTREAM_EXPORT_COUNT, `${added} took an upstream ordinal`);
    }
  });
}

test('the export patch refuses a DLL that already carries the added functions', () => {
  const buf = fs.readFileSync(path.join(R1_DIR, 'uplay_r1_loader64.dll'));
  assert.throws(() => patch.addR1Exports(buf), /already exports/);
});

test('a cache still holding an earlier bundled R1 build is dropped so the new one is seeded', (t) => {
  const installer = require('../../app/parser/uplayR2Installer.js');
  const crypto = require('node:crypto');
  const os = require('node:os');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-r1-superseded-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const stale = Buffer.from('earlier bundled build');
  const custom = Buffer.from('a loader the user chose');
  fs.writeFileSync(path.join(dir, 'uplay_r1_loader64.dll'), stale);
  fs.writeFileSync(path.join(dir, 'upc_r1_loader64.dll'), custom);
  const bundle = {
    sha256: { 'uplay_r1_loader64.dll': 'x', 'upc_r1_loader64.dll': 'y' },
    superseded: [crypto.createHash('sha256').update(stale).digest('hex')],
  };

  assert.equal(installer.dropSupersededBundledDlls(dir, bundle), true);
  assert.equal(fs.existsSync(path.join(dir, 'uplay_r1_loader64.dll')), false);
  assert.deepEqual(fs.readFileSync(path.join(dir, 'upc_r1_loader64.dll')), custom, 'a custom loader is kept');
  assert.equal(installer.dropSupersededBundledDlls(dir, bundle), false);
});

test('the loaders shipped now are not mistaken for a superseded build', () => {
  const installer = require('../../app/parser/uplayR2Installer.js');
  for (const name of Object.keys(LOADERS)) {
    assert.equal(installer.isSupersededBundledLoader(path.join(R1_DIR, name), 'r1'), false, name);
  }
  assert.equal(installer.isSupersededBundledLoader(path.join(R1_DIR, 'missing.dll'), 'r1'), false);
});

test('the bundled R1 loaders are the 10-10-2026 emulator build', () => {
  const installer = require('../../app/parser/uplayR2Installer.js');
  const r1 = installer.packageFor('r1');
  assert.equal(r1.archive, 'UplayR1-10-10-2026.7z');
  assert.ok(fs.existsSync(path.join(R1_DIR, r1.archive)));
  for (const name of Object.keys(LOADERS)) {
    // FriendsPartyInit is the ini key that build added (read with a default of 0).
    assert.ok(fs.readFileSync(path.join(R1_DIR, name)).includes(Buffer.from('\0FriendsPartyInit\0')), name);
  }
});
