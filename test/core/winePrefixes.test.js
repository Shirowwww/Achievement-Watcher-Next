'use strict';

/*
  Prefix locations that depend on how a launcher was set up: a Lutris without ~/.config/lutris keeps
  its game configs in its data folder, Bottles can live in a custom folder or be moved elsewhere, and
  VODKA's launcher (GTA VI) makes a prefix per runner beside its saves.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../helpers/tempDir');

const { discoverPrefixes } = require('../../app/util/winePrefixes.js');

const LINUX_ONLY = { skip: process.platform === 'win32' && 'Linux-only' };

function makePrefix(dir) {
  fs.mkdirSync(path.join(dir, 'drive_c', 'users', 'player'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'user.reg'), 'WINE REGISTRY Version 2\n');
  return fs.realpathSync(dir);
}

function write(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

test('a Lutris that keeps its game configs in its data folder still names its prefixes', LINUX_ONLY, () => {
  const home = makeTempDir('aw-lutris-data-');
  const prefix = makePrefix(path.join(home, 'Games', 'gog-galaxy'));
  write(path.join(home, '.local', 'share', 'lutris', 'games', 'gog-galaxy-1.yml'), `game:\n  exe: x.exe\n  prefix: ${prefix}\n`);

  const found = discoverPrefixes({ env: {}, home }).filter((p) => p.kind === 'lutris');
  assert.deepEqual(found.map((p) => p.path), [prefix]);
});

test('Bottles in a custom folder and a bottle moved elsewhere are both found', LINUX_ONLY, () => {
  const home = makeTempDir('aw-bottles-custom-');
  const base = path.join(home, '.local', 'share', 'bottles');
  const custom = path.join(home, 'BottlesLibrary');
  const inCustom = makePrefix(path.join(custom, 'Launchers'));
  write(path.join(base, 'data.yml'), `custom_bottles_path: ${custom}\nnotes: true\n`);
  const moved = makePrefix(path.join(home, 'external', 'Moved'));
  write(path.join(base, 'bottles', 'Moved', 'placeholder.yml'), `Path: ${moved}\n`);

  const found = discoverPrefixes({ env: {}, home }).filter((p) => p.kind === 'bottles');
  assert.deepEqual(found.map((p) => p.path).sort(), [inCustom, moved].sort());
});

test("VODKA's launcher: its default prefixes, and the one its settings name", LINUX_ONLY, () => {
  const home = makeTempDir('aw-vodka-prefix-');
  const config = path.join(home, '.config', 'vodka', 'launcher-config.json');
  const proton = makePrefix(path.join(home, '.local', 'share', 'vodka', 'proton'));
  const chosen = makePrefix(path.join(home, 'Games', 'gta6-wine'));
  const found = () => discoverPrefixes({ env: {}, home }).filter((p) => p.kind === 'vodka').map((p) => p.path).sort();
  assert.deepEqual(found(), [proton], 'no settings yet');
  write(config, JSON.stringify({ linux: { runner: 'wine', protonPrefix: '', winePrefix: chosen } }));
  assert.deepEqual(found(), [chosen, proton].sort());
  const inPfx = makePrefix(path.join(home, 'Games', 'gta6-proton', 'pfx'));
  write(config, JSON.stringify({ linux: { protonPrefix: '~/Games/gta6-proton' } }));
  assert.deepEqual(found(), [inPfx, proton].sort());
  for (const broken of ['{"linux":', 'null', '{"linux":{"winePrefix":7}}']) {
    write(config, broken);
    assert.deepEqual(found(), [proton], broken);
  }
});
