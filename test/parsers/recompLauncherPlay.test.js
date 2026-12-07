'use strict';

/*
  A game RecompLauncher installed is started through the launcher (`recomplauncher --play <id>`, as
  its own shortcuts do), so it reads the settings the launcher passes; the executable set for the game
  stays the game's own program, which the Watchdog keeps timing and polling by its process.
*/

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const launcher = require('../../app/util/recompLauncher.js');
const { write, APP_ID } = require('../helpers/recompLauncher.js');
const { makeTempDir } = require('../helpers/tempDir');

const UNINSTALL_KEY = 'Software/Microsoft/Windows/CurrentVersion/Uninstall/RecompLauncher';

// A Windows machine with the launcher's data folder, its installs and (optionally) its uninstall key.
function windowsMachine({ registry = {} } = {}) {
  const base = makeTempDir('aw-rl-play-');
  const env = { APPDATA: path.join(base, 'Roaming'), LOCALAPPDATA: path.join(base, 'Local') };
  const host = {
    id: 'native',
    kind: 'native',
    env,
    regValue: (hive, key, name) => (registry[`${hive}/${key}/${name}`] === undefined ? null : registry[`${hive}/${key}/${name}`]),
  };
  const installed = {};
  const machine = {
    base,
    where: { platform: 'win32', hosts: [host] },
    install(id, program) {
      const root = path.join(base, 'Recomp Library', id);
      write(path.join(root, ...program.split('/')), '');
      installed[id] = { id, name: id, path: root, exe: program };
      write(path.join(env.APPDATA, APP_ID, 'library.json'), { installed, settings: {} });
      return path.join(root, ...program.split('/'));
    },
    launcherAt(dir) {
      return write(path.join(dir, 'recomplauncher.exe'), '');
    },
  };
  return machine;
}

test('a game installed by RecompLauncher is played through the launcher under its own id', () => {
  const machine = windowsMachine();
  const exe = machine.install('mgs-snakes', 'build/MGSTwinSnakes.exe');
  const program = machine.launcherAt(path.join(machine.base, 'Local', 'RecompLauncher'));

  assert.deepEqual(launcher.playCommand(exe, machine.where), { file: program, args: ['--play', 'mgs-snakes'], id: 'mgs-snakes' });
});

test('several RecompLauncher games share the launcher, each with its id', () => {
  const machine = windowsMachine();
  machine.launcherAt(path.join(machine.base, 'Local', 'RecompLauncher'));
  const snakes = machine.install('mgs-snakes', 'MGSTwinSnakes.exe');
  const zelda = machine.install('zelda64recomp', 'Zelda64Recompiled.exe');

  assert.deepEqual(launcher.playCommand(snakes, machine.where).args, ['--play', 'mgs-snakes']);
  assert.deepEqual(launcher.playCommand(zelda, machine.where).args, ['--play', 'zelda64recomp']);
});

test('the install folder written in the uninstall key wins over the default one', () => {
  const custom = makeTempDir('aw-rl-custom-');
  const machine = windowsMachine({ registry: { [`HKCU/${UNINSTALL_KEY}/InstallLocation`]: `"${custom}"` } });
  const exe = machine.install('mgs-snakes', 'MGSTwinSnakes.exe');
  machine.launcherAt(path.join(machine.base, 'Local', 'RecompLauncher'));
  const program = machine.launcherAt(custom);

  assert.equal(launcher.playCommand(exe, machine.where).file, program);
});

test('an executable outside every RecompLauncher install, or no launcher found, starts as before', () => {
  const machine = windowsMachine();
  const exe = machine.install('mgs-snakes', 'MGSTwinSnakes.exe');
  assert.equal(launcher.playCommand(exe, machine.where), null, 'the launcher is not installed');

  machine.launcherAt(path.join(machine.base, 'Local', 'RecompLauncher'));
  const elsewhere = write(path.join(machine.base, 'Games', 'Other', 'Other.exe'), '');
  assert.equal(launcher.playCommand(elsewhere, machine.where), null);
  assert.equal(launcher.playCommand(path.join(machine.base, 'Recomp Library', 'mgs-snakes-old', 'x.exe'), machine.where), null, 'a sibling folder sharing the prefix is not the install');
  assert.equal(launcher.playCommand('', machine.where), null);
});

test('on Linux the launcher is found as a Flatpak export or a program in the user bin folder', () => {
  const home = makeTempDir('aw-rl-linux-');
  const host = { id: 'linux', kind: 'linux', env: { APPDATA: path.join(home, '.local', 'share'), USERPROFILE: home } };
  const where = { platform: 'linux', hosts: [host] };
  const root = path.join(home, 'Games', 'Recomp Library', 'mgs-snakes');
  const exe = write(path.join(root, 'MGSTwinSnakes'), '');
  write(path.join(host.env.APPDATA, APP_ID, 'library.json'), { installed: { 'mgs-snakes': { path: root, exe: 'MGSTwinSnakes' } }, settings: {} });
  assert.equal(launcher.playCommand(exe, where), null);

  const local = write(path.join(home, '.local', 'bin', 'recomplauncher'), '');
  assert.deepEqual(launcher.playCommand(exe, where), { file: local, args: ['--play', 'mgs-snakes'], id: 'mgs-snakes' });

  const flatpak = write(path.join(home, '.local', 'share', 'flatpak', 'exports', 'bin', 'com.recomplauncher.RecompLauncher'), '');
  fs.rmSync(local);
  assert.equal(launcher.playCommand(exe, where).file, flatpak);
});

test('Play asks for the launcher command before every other way of starting the exe', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'app.js'), 'utf8');
  const start = source.indexOf('onPlayButtonClick: async function');
  const end = source.indexOf('onConfigButtonClick: async function', start);
  assert.ok(start > 0 && end > start, 'the Play handler was found');
  const play = source.slice(start, end);
  const asked = play.indexOf('recompLauncher.playCommand(cfg.exe');
  assert.ok(asked > 0, 'Play asks RecompLauncher');
  for (const other of ["process.platform === 'linux' && !viaRecompLauncher", "process.platform === 'win32' && !viaRecompLauncher", 'spawn(command.file, command.args']) {
    const at = play.indexOf(other);
    assert.ok(at > asked, `${other} comes after the launcher check`);
  }
});
