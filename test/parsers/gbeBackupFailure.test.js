'use strict';

// installDlls keeps the dll it replaces as <name>.bak: without that copy the original is gone for good.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');
const { signedPe } = require('../helpers/fakePe.js');

const { installDlls } = require('../../app/parser/gbeInstaller.js');

test('a dll that could not be backed up is left as it is', (t) => {
  const dir = makeTempDir('aw-gbe-backup-');
  const game = path.join(dir, 'game');
  fs.mkdirSync(game);
  const original = path.join(game, 'steam_api64.dll');
  fs.writeFileSync(original, 'original');
  const built = path.join(dir, 'built.dll');
  fs.writeFileSync(built, 'emulator');
  t.mock.method(fs, 'copyFileSync', () => {
    throw Object.assign(new Error('ENOSPC: simulated'), { code: 'ENOSPC' });
  });

  assert.throws(() => installDlls({ dllDirs: game, dlls: { x64: built, tag: 'test' } }), /ENOSPC/);

  assert.equal(fs.readFileSync(original, 'utf8'), 'original');
});

test('after a game update the dll kept aside is the new one of Valve', () => {
  const dir = makeTempDir('aw-gbe-backup-');
  const live = path.join(dir, 'steam_api64.dll');
  const built = path.join(dir, 'built.dll');
  fs.writeFileSync(built, 'emulator');
  const install = () => installDlls({ dllDirs: dir, dlls: { x64: built, tag: 'test' } });
  const [first, updated] = [signedPe({ body: 'version 1' }), signedPe({ body: 'version 2' })];
  fs.writeFileSync(live, first);
  install();
  install();
  assert.deepEqual(fs.readFileSync(`${live}.bak`), first, 'applied twice, the original is still there');

  fs.writeFileSync(live, updated);
  install();
  assert.deepEqual(fs.readFileSync(`${live}.bak`), updated);

  fs.writeFileSync(live, 'the dll of a crack');
  install();
  assert.deepEqual(fs.readFileSync(`${live}.bak`), updated, 'a crack never takes the place of the original');
});
