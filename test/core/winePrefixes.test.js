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

// Lutris and Bottles save with PyYAML: an accent is escaped, and a long line is cut at a space.
test('a prefix with an accent or a long path is found as the launchers write it', () => {
  const home = makeTempDir('aw-lutris-yaml-');
  const accent = makePrefix(path.join(home, 'Jeux vid\u00e9o', 'witcher'));
  const long = makePrefix(path.join(home, 'Disque de jeux', 'Prefixes', 'Assassins Creed Odyssey Gold Edition'));
  const moved = makePrefix(path.join(home, 'D\u00e9plac\u00e9'));
  const quoted = (text) => JSON.stringify(text).replaceAll('\u00e9', '\\xE9');
  const games = path.join(home, '.config', 'lutris', 'games');
  write(path.join(games, 'accent.yml'), `game:\n  exe: x.exe\n  prefix: ${quoted(accent)}\n`);
  write(path.join(games, 'long.yml'), `game:\n  exe: x.exe\n  prefix: ${long.replace(' Gold', '\n    Gold')}\n`);
  write(path.join(home, '.local', 'share', 'bottles', 'bottles', 'Moved', 'placeholder.yml'), `Path: ${quoted(moved)}\n`);

  const found = discoverPrefixes({ env: {}, home }).filter((p) => p.kind === 'lutris' || p.kind === 'bottles');
  assert.deepEqual(found.map((p) => p.path).sort(), [accent, long, moved].sort());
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

test("XSEmu's launcher: the prefix of each runner, wherever XDG_DATA_HOME puts them", LINUX_ONLY, () => {
  const home = makeTempDir('aw-xsemu-prefix-');
  for (const env of [{}, { XDG_DATA_HOME: path.join(home, 'data') }]) {
    const prefixes = path.join(env.XDG_DATA_HOME || path.join(home, '.local', 'share'), 'XSEmu', 'XSEmuLauncher', 'prefixes');
    const made = makePrefix(path.join(prefixes, 'larp-community', 'pfx'));
    fs.mkdirSync(path.join(prefixes, 'clancy'), { recursive: true }); // its first run has not made one yet
    const found = discoverPrefixes({ env, home, manual: () => [] }).filter((p) => p.kind === 'xsemu');
    assert.deepEqual(found.map((p) => p.path), [made]);
  }
});
