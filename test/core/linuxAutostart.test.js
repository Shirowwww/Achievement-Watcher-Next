'use strict';

// "Start with the session" on Linux is an XDG autostart entry that relaunches AW hidden.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const autostart = require('../../app/util/linuxAutostart.js');

test('the entry lives in the XDG config folder', () => {
  assert.equal(
    autostart.autostartFile({ env: {}, home: '/home/p' }),
    path.join('/home/p', '.config', 'autostart', 'io.github.shirowwww.achievement.watcher.desktop')
  );
  assert.equal(
    autostart.autostartFile({ env: { XDG_CONFIG_HOME: '/cfg' }, home: '/home/p' }),
    path.join('/cfg', 'autostart', 'io.github.shirowwww.achievement.watcher.desktop')
  );
});

test('an AppImage is relaunched through its own file, with reserved characters quoted', () => {
  assert.equal(autostart.launchCommand({ env: { APPIMAGE: '/opt/Apps/AW Next.AppImage' }, execPath: '/tmp/.mount_x/aw', args: ['--hidden'] }), '"/opt/Apps/AW Next.AppImage" --hidden');
  assert.equal(autostart.launchCommand({ env: {}, execPath: '/usr/bin/aw', args: ['--hidden'] }), '/usr/bin/aw --hidden');
  assert.equal(autostart.quoteExecArg('a"b$c'), '"a\\\\"b\\\\$c"');
  // The file format unescapes a value once before the command line is split, and % starts a field code.
  assert.equal(autostart.quoteExecArg('/home/me/50% off/a\\b'), '"/home/me/50%% off/a\\\\\\\\b"');
  assert.equal(autostart.quoteExecArg('/home/me/AW%20Next.AppImage'), '/home/me/AW%%20Next.AppImage');
});

test('switching it on writes the entry, off removes it, and a desktop-side opt-out counts as off', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-autostart-'));
  const file = path.join(dir, 'autostart', 'aw.desktop');
  try {
    assert.equal(autostart.isEnabled({ file, unit: null }), false);
    autostart.setEnabled(true, { file, unit: null, command: '/usr/bin/aw --hidden' });
    assert.match(fs.readFileSync(file, 'utf8'), /^Exec=\/usr\/bin\/aw --hidden$/m);
    assert.equal(autostart.isEnabled({ file, unit: null }), true);

    fs.appendFileSync(file, 'Hidden=true\n');
    assert.equal(autostart.isEnabled({ file, unit: null }), false);

    autostart.setEnabled(false, { file, unit: null });
    assert.equal(fs.existsSync(file), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// Steam's Game Mode runs no XDG autostart: where it is installed, a systemd user unit starts AW.
function sessionsFixture(names) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-sessions-'));
  for (const name of names) fs.writeFileSync(path.join(dir, name), '[Desktop Entry]\n');
  return dir;
}

test('a gamescope session installed means a systemd user unit, otherwise none', () => {
  const steamos = sessionsFixture(['gamescope-wayland.desktop', 'plasma.desktop']);
  const desktop = sessionsFixture(['plasma.desktop', 'ubuntu.desktop']);
  try {
    const unit = autostart.gameModeUnit({ sessionDirs: [steamos], env: {}, home: '/home/deck' });
    assert.deepEqual(unit, {
      file: path.join('/home/deck', '.config', 'systemd', 'user', 'io.github.shirowwww.achievement.watcher.service'),
      link: path.join('/home/deck', '.config', 'systemd', 'user', 'default.target.wants', 'io.github.shirowwww.achievement.watcher.service'),
    });
    assert.equal(autostart.gameModeUnit({ sessionDirs: [desktop, '/does/not/exist'] }), null);
  } finally {
    fs.rmSync(steamos, { recursive: true, force: true });
    fs.rmSync(desktop, { recursive: true, force: true });
  }
});

test('the unit starts AW at login and again after a start without a display', () => {
  const text = autostart.serviceUnit('/home/deck/AW.AppImage --hidden');
  assert.match(text, /^ExecStart=\/bin\/sh -c .* \/home\/deck\/AW\.AppImage --hidden$/m);
  assert.match(text, /^Restart=on-failure$/m);
  assert.match(text, /^WantedBy=default\.target$/m);
});

test('a path is quoted for systemd, which expands $ and % even inside quotes', () => {
  assert.equal(autostart.quoteUnitArg('/home/deck/Applications/AW Next.AppImage'), '"/home/deck/Applications/AW Next.AppImage"');
  assert.equal(autostart.quoteUnitArg('/home/deck/100%/a$b'), '/home/deck/100%%/a$$b');
  assert.equal(autostart.quoteUnitArg('say "hi"'), '"say \\"hi\\""');
});

test('switching it on in Game Mode links the unit instead of the XDG entry', { skip: process.platform === 'win32' && 'Linux-only' }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-unit-'));
  const file = path.join(dir, 'autostart', 'aw.desktop');
  const unit = { file: path.join(dir, 'systemd', 'user', 'aw.service'), link: path.join(dir, 'systemd', 'user', 'default.target.wants', 'aw.service') };
  try {
    const { systemctl } = recordingSystemctl();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, autostart.desktopEntry('/old/aw --hidden'));
    autostart.setEnabled(true, { file, unit, unitCommand: '/home/deck/AW.AppImage --hidden', systemctl });
    assert.equal(fs.existsSync(file), false, 'the XDG entry would start a second copy in the desktop');
    assert.match(fs.readFileSync(unit.file, 'utf8'), /^ExecStart=.* \/home\/deck\/AW\.AppImage --hidden$/m);
    assert.equal(fs.readFileSync(unit.link, 'utf8'), fs.readFileSync(unit.file, 'utf8'));
    assert.equal(autostart.isEnabled({ file, unit }), true);

    autostart.setEnabled(true, { file, unit, unitCommand: '/home/deck/AW-2.AppImage --hidden', systemctl });
    assert.match(fs.readFileSync(unit.link, 'utf8'), /AW-2\.AppImage/);

    // A relaunch through XWayland would end the process systemd watches, so the unit asks for X11.
    autostart.setEnabled(true, { file, unit, args: ['--hidden'], systemctl });
    assert.match(fs.readFileSync(unit.file, 'utf8'), /^ExecStart=.* --hidden --ozone-platform=x11$/m);

    autostart.setEnabled(false, { file, unit, systemctl });
    assert.equal(fs.existsSync(unit.file) || fs.existsSync(unit.link), false);
    assert.equal(autostart.isEnabled({ file, unit }), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

function tempUnit() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-unit-'));
  const unit = { file: path.join(dir, 'systemd', 'user', 'aw.service'), link: path.join(dir, 'systemd', 'user', 'default.target.wants', 'aw.service') };
  return { dir, unit, file: path.join(dir, 'autostart', 'aw.desktop') };
}

function recordingSystemctl(answer = true) {
  const calls = [];
  const systemctl = (args) => {
    calls.push(args.join(' '));
    return answer;
  };
  return { calls, systemctl };
}

// systemd keeps the unit it loaded, so a unit written with a new AppImage path is reloaded, once.
test('a changed unit is reloaded by systemd, an unchanged one is not', { skip: process.platform === 'win32' && 'Linux-only' }, () => {
  const { dir, unit, file } = tempUnit();
  const { calls, systemctl } = recordingSystemctl();
  try {
    autostart.setEnabled(true, { file, unit, unitCommand: '/home/deck/AW-20.AppImage --hidden', systemctl, asUnit: () => true });
    autostart.setEnabled(true, { file, unit, unitCommand: '/home/deck/AW-20.AppImage --hidden', systemctl, asUnit: () => true });
    autostart.setEnabled(true, { file, unit, unitCommand: '/home/deck/AW-25.AppImage --hidden', systemctl, asUnit: () => true });
    assert.deepEqual(calls, ['daemon-reload', 'daemon-reload']);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/*
  An update under the unit (ROG Ally, 27/11/2026): AW's clean exit ended the unit and systemd killed the
  relaunch with it, and the unit still named the AppImage the update deleted. The unit now names the
  new file and systemd restarts it.
*/
test('after an update the unit names the new AppImage and is restarted by systemd', { skip: process.platform === 'win32' && 'Linux-only' }, () => {
  const { dir, unit } = tempUnit();
  const { calls, systemctl } = recordingSystemctl();
  try {
    assert.equal(autostart.restartUnitWith('/home/deck/Applications/AW-25.AppImage', { args: ['--hidden'], unit, systemctl }), true);
    assert.match(fs.readFileSync(unit.file, 'utf8'), /^ExecStart=.* \/home\/deck\/Applications\/AW-25\.AppImage --hidden --ozone-platform=x11$/m);
    assert.deepEqual(calls, ['daemon-reload', `--no-block restart ${autostart.UNIT_NAME}`]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('with no unit, or no systemd answer, the update falls back to its own relaunch', { skip: process.platform === 'win32' && 'Linux-only' }, () => {
  const none = recordingSystemctl();
  assert.equal(autostart.restartUnitWith('/home/deck/AW.AppImage', { unit: null, systemctl: none.systemctl }), false);
  assert.deepEqual(none.calls, []);

  const { dir, unit } = tempUnit();
  try {
    assert.equal(autostart.restartUnitWith('/home/deck/AW.AppImage', { unit, systemctl: recordingSystemctl(false).systemctl }), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('AW knows it runs as the unit from its own cgroup', () => {
  const ours = `0::/user.slice/user-1000.slice/user@1000.service/app.slice/${autostart.UNIT_NAME}`;
  assert.equal(autostart.runsAsUnit({ cgroup: () => `${ours}\n` }), true);
  // As systemd really writes it (#298).
  assert.equal(autostart.runsAsUnit({ cgroup: () => `0::/user.slice/user-1000.slice/user@1000.service/app.slice/_${autostart.UNIT_NAME}\n` }), true);
  assert.equal(autostart.runsAsUnit({ cgroup: () => '0::/user.slice/user-1000.slice/session-2.scope\n' }), false);
  assert.equal(autostart.runsAsUnit({ cgroup: () => '0::/user.slice/user-1000.slice/user@1000.service/app.slice/other.service' }), false);
  assert.equal(autostart.runsAsUnit({ cgroup: () => null }), false);
});

test('AW still knows it once Chromium has moved it to a scope of its own', () => {
  const reads = [`0::/app.slice/_${autostart.UNIT_NAME}\n`, '0::/app.slice/app-io.github.shirowwww.achievement.watcher-2609.scope\n'];
  const cgroup = autostart.rememberFirst(() => reads.shift());
  assert.equal(autostart.runsAsUnit({ cgroup }), true);
  assert.equal(autostart.runsAsUnit({ cgroup }), true);
});

// init.js does not load outside Electron: the order of these steps is what keeps AW running.
test('an AppImage update asks the unit to restart before relaunching on its own', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'electron', 'init.js'), 'utf8');
  const start = src.indexOf('function installAppImageUpdate');
  const body = src.slice(start, src.indexOf('updater.quitAndInstall(true, false)', start));
  const unitAt = body.indexOf('autostart.runsAsUnit() && autostart.restartUnitWith(next');
  const relaunchAt = body.indexOf('launchAfterExit(next, { args,');
  assert.ok(start !== -1 && unitAt !== -1 && relaunchAt > unitAt);
});

/*
  A copy opened by hand holds the single-instance lock and dies with the desktop (#298). The unit waits
  beside it in a shell and takes over, so the switch to Game Mode finds AW running again.
*/
const linuxOnly = { skip: process.platform === 'win32' && 'Linux-only' };

test('a copy opened by hand starts the unit beside it, the unit itself does not', linuxOnly, () => {
  const { dir, unit, file } = tempUnit();
  const { calls, systemctl } = recordingSystemctl();
  try {
    const on = { file, unit, unitCommand: '/home/deck/AW.AppImage --hidden', systemctl };
    autostart.setEnabled(true, { ...on, asUnit: () => false });
    autostart.setEnabled(true, { ...on, asUnit: () => false });
    autostart.setEnabled(true, { ...on, asUnit: () => true });
    const start = `--no-block start ${autostart.UNIT_NAME}`;
    assert.deepEqual(calls, ['daemon-reload', start, start]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('switched off, the waiting unit is stopped and forgotten; the unit running AW is only forgotten', linuxOnly, () => {
  for (const [asUnit, expected] of [
    [false, [`--no-block stop ${autostart.UNIT_NAME}`, 'daemon-reload']],
    [true, ['daemon-reload']],
  ]) {
    const { dir, unit, file } = tempUnit();
    const { calls, systemctl } = recordingSystemctl();
    try {
      autostart.setEnabled(true, { file, unit, unitCommand: '/aw', systemctl: () => true });
      autostart.setEnabled(false, { file, unit, systemctl, asUnit: () => asUnit });
      autostart.setEnabled(false, { file, unit, systemctl, asUnit: () => asUnit });
      assert.deepEqual(calls, expected, 'and nothing more is asked once it is off');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

test('quitting a copy opened by hand stops the unit waiting for it, and only then', linuxOnly, () => {
  const { dir, unit, file } = tempUnit();
  const { calls, systemctl } = recordingSystemctl();
  try {
    autostart.stopWaitingUnit({ unit: null, systemctl, asUnit: () => false });
    autostart.stopWaitingUnit({ unit, systemctl, asUnit: () => false });
    autostart.setEnabled(true, { file, unit, unitCommand: '/aw', systemctl: () => true });
    autostart.stopWaitingUnit({ unit, systemctl, asUnit: () => true });
    assert.deepEqual(calls, []);
    autostart.stopWaitingUnit({ unit, systemctl, asUnit: () => false });
    assert.deepEqual(calls, [`--no-block stop ${autostart.UNIT_NAME}`]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('the unit keeps the data folder AW was opened with and waits on the lock in it', () => {
  const profile = '/home/deck/my 100% $data';
  const argv = ['/aw', `--user-data-dir=${profile}`];
  const quoted = '"/home/deck/my 100%% $$data';
  assert.ok(autostart.unitCommandFor('/aw.AppImage', ['--hidden'], { argv }).includes('"--user-data-dir=/home/deck/my 100%% $$data"'));
  assert.equal(autostart.unitCommandFor('/aw.AppImage', ['--hidden'], { argv: ['/aw'] }), '/aw.AppImage --hidden --ozone-platform=x11');
  const text = autostart.serviceUnit('/aw.AppImage', { lock: `${profile}/SingletonLock`, exe: 'Achievement Watcher' });
  assert.ok(text.includes(` ${quoted}/SingletonLock" "Achievement Watcher" /aw.AppImage\n`));
  assert.equal(text.split('\n').filter((line) => line.startsWith('ExecStart=')).length, 1);
});

test('a lock is waited for only while a live AW holds it', linuxOnly, async () => {
  const { spawn, spawnSync } = require('node:child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw lock-'));
  const lock = path.join(dir, 'SingletonLock');
  const holder = spawn('sleep', ['60']);
  const holderExe = path.basename(fs.realpathSync(`/proc/${holder.pid}/exe`));
  const args = (exe) => ['-c', autostart.WAIT_FOR_COPY, 'aw', lock, exe, 'echo', 'a b', '$c'];
  const run = (exe) => spawnSync('/bin/sh', args(exe), { encoding: 'utf8', timeout: 3000 });
  try {
    assert.equal(run('aw').stdout, 'a b $c\n', 'no lock');
    fs.symlinkSync('host-999999999', lock);
    assert.equal(run('aw').stdout, 'a b $c\n', 'dead pid');
    fs.rmSync(lock);
    fs.symlinkSync(`other-host-${holder.pid}`, lock);
    assert.equal(run('aw').stdout, 'a b $c\n', 'pid now used by another program');

    const waiting = spawn('/bin/sh', args(holderExe));
    let output = '';
    waiting.stdout.on('data', (data) => (output += data));
    const exited = new Promise((resolve) => waiting.on('exit', resolve));
    await new Promise((resolve) => setTimeout(resolve, 500));
    assert.equal(waiting.exitCode, null, 'waits beside the live copy');
    holder.kill();
    // A failure, so systemd starts the unit again with the environment of the new session.
    assert.equal(await exited, 1);
    assert.equal(output, '');
  } finally {
    holder.kill();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// Every way the user quits goes through markUserQuit; a SIGTERM at logout reaches before-quit alone.
test('a quit asked by the user releases the unit, a logout does not', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'electron', 'init.js'), 'utf8');
  assert.match(src, /function markUserQuit\(\) \{\s*app\.isQuiting = true;\s*if \(process\.platform === 'linux'\) [^\n]*stopWaitingUnit\(\);/);
  assert.equal(src.split('app.isQuiting = true;').length - 1, 2, 'markUserQuit and before-quit');
  const beforeQuit = src.slice(src.indexOf(".on('before-quit'"));
  assert.ok(!beforeQuit.includes('stopWaitingUnit') && !beforeQuit.includes('markUserQuit'));
  assert.match(src, /holds the single-instance lock[^\n]*\n[^\n]*\n\s*if \([^\n]*runsAsUnit\(\)\) app\.exit\(1\);\s*else app\.quit\(\);/);
});
