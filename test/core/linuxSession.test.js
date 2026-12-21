'use strict';

// On a Wayland session AW restarts through XWayland so its popups can stay above X11 games.

const assert = require('node:assert/strict');
const test = require('node:test');

const { xwaylandRelaunch, xServerListening, X11_SWITCH } = require('../../app/util/linuxSession.js');

const wayland = { XDG_SESSION_TYPE: 'wayland', WAYLAND_DISPLAY: 'wayland-0', DISPLAY: ':0' };
const run = (overrides) =>
  xwaylandRelaunch({ platform: 'linux', env: wayland, argv: ['/opt/aw/aw', '--hidden'], execPath: '/opt/aw/aw', xServerUp: () => true, ...overrides });

test('a Wayland session restarts with the same arguments plus the X11 switch', () => {
  assert.deepEqual(run(), { execPath: '/opt/aw/aw', args: ['--hidden', X11_SWITCH] });
});

test('an AppImage restarts the binary of its current mount, not the file that would mount it again', () => {
  const result = run({ env: { ...wayland, APPIMAGE: '/home/p/AW.AppImage' }, execPath: '/tmp/.mount_aw/aw' });
  assert.equal(result.execPath, '/tmp/.mount_aw/aw');
});

test('nothing restarts on Windows, on an X11 session or without XWayland', () => {
  assert.equal(run({ platform: 'win32' }), null);
  assert.equal(run({ env: { ...wayland, XDG_SESSION_TYPE: 'x11' } }), null);
  assert.equal(run({ env: { XDG_SESSION_TYPE: 'wayland', WAYLAND_DISPLAY: 'wayland-0' } }), null);
});

test('a DISPLAY left behind by a session whose XWayland is gone keeps native Wayland', () => {
  assert.equal(run({ xServerUp: () => false }), null);
});

// /proc/net/unix as XWayland leaves it: a bound socket ends its line with the path, an abstract one with @path.
const bound = (...paths) => () => paths.map((p, i) => `000000000000000${i}: 00000002 00000000 00010000 0001 01 ${4000 + i} ${p}`).join('\n') + '\n';

test('an X display is up when a socket is bound in /tmp/.X11-unix or in the abstract namespace', () => {
  assert.equal(xServerListening(':0', { netUnix: bound('/tmp/.X11-unix/X0') }), true);
  assert.equal(xServerListening(':1.0', { netUnix: bound('@/tmp/.X11-unix/X1') }), true);
  assert.equal(xServerListening('unix:2', { netUnix: bound('/run/user/1000/bus', '/tmp/.X11-unix/X2') }), true);
  assert.equal(xServerListening(':1', { netUnix: bound('@/tmp/.X11-unix/X10', '/tmp/.X11-unix/X10') }), false);
});

test('a socket file left behind by a killed XWayland is not a server', () => {
  // Hyprland killed with its session leaves /tmp/.X11-unix/X0 on disk, but nothing has it bound.
  assert.equal(xServerListening(':0', { netUnix: bound('/run/user/1000/bus') }), false);
});

test('a display AW cannot check, remote or unreadable, is trusted as before', () => {
  assert.equal(xServerListening('localhost:10.0', { netUnix: bound() }), true);
  assert.equal(xServerListening(':0', { netUnix: () => null }), true);
});

test('a platform chosen on the command line is kept, which also stops a restart loop', () => {
  assert.equal(run({ argv: ['/opt/aw/aw', X11_SWITCH] }), null);
  assert.equal(run({ argv: ['/opt/aw/aw', '--ozone-platform=wayland'] }), null);
  assert.equal(run({ argv: ['/opt/aw/aw', '--ozone-platform-hint=auto'] }), null);
});

test('a shortcut press forwarded to the running copy is not restarted first', () => {
  assert.equal(run({ argv: ['/opt/aw/aw', '--toggle-overlay'] }), null);
});

// Started by its systemd unit in Steam's Game Mode, AW takes the display the Steam client runs on.
const { adoptSteamDisplay } = require('../../app/util/linuxSession.js');

const steamEnviron = ['HOME=/home/deck', 'DISPLAY=:0', 'XAUTHORITY=/run/user/1000/xauth_x', 'SteamAppId=769'].join('\0');
const adopt = (env, overrides) =>
  adoptSteamDisplay({ platform: 'linux', env, steamPid: () => 4242, environOf: () => steamEnviron, exists: () => true, asUnit: () => false, ...overrides });

test("without a display AW takes the Steam client's X display and its authority file", () => {
  const env = {};
  assert.equal(adopt(env), true);
  assert.deepEqual(env, { DISPLAY: ':0', XAUTHORITY: '/run/user/1000/xauth_x' });
});

test('an authority file that only exists in a Flatpak sandbox is left out', () => {
  const env = {};
  adopt(env, { exists: () => false });
  assert.deepEqual(env, { DISPLAY: ':0' });
});

test('back in Game Mode, the unit leaves the desktop display the user manager kept (#298)', () => {
  const only = (display) => (asked) => asked === display;
  const stale = { DISPLAY: ':1', WAYLAND_DISPLAY: 'wayland-0', XAUTHORITY: '/run/user/1000/xauth_desktop' };
  assert.equal(adopt(stale, { asUnit: () => true, xServerUp: only(':0') }), true);
  assert.deepEqual([stale.DISPLAY, stale.XAUTHORITY], [':0', '/run/user/1000/xauth_x']);

  // gamescope asks for no authority file: the desktop's must not be sent to it.
  const open = { DISPLAY: ':1', XAUTHORITY: '/run/user/1000/xauth_desktop' };
  assert.equal(adopt(open, { asUnit: () => true, xServerUp: only(':0'), environOf: () => 'DISPLAY=:0' }), true);
  assert.deepEqual(open, { DISPLAY: ':0' });
});

test('the unit keeps a live desktop display without Steam, and waits when none answers', () => {
  const desktop = { DISPLAY: ':1' };
  assert.equal(adopt(desktop, { asUnit: () => true, steamPid: () => 0, xServerUp: () => true }), true);
  assert.deepEqual(desktop, { DISPLAY: ':1' });
  assert.equal(adopt({ DISPLAY: ':1' }, { asUnit: () => true, steamPid: () => 0, xServerUp: () => false }), false);
  assert.equal(adopt({ DISPLAY: ':1' }, { asUnit: () => true, xServerUp: () => false }), false, 'a dying Steam client is no display either');
});

test('a session that has a display keeps it, and Windows is left alone', () => {
  const x11 = { DISPLAY: ':1' };
  assert.equal(adopt(x11), true);
  assert.deepEqual(x11, { DISPLAY: ':1' });
  const wayland = { WAYLAND_DISPLAY: 'wayland-0' };
  assert.equal(adopt(wayland), true);
  assert.deepEqual(wayland, { WAYLAND_DISPLAY: 'wayland-0' });
  const windows = {};
  assert.equal(adopt(windows, { platform: 'win32' }), true);
  assert.deepEqual(windows, {});
});

test('without Steam running, or a Steam without a display, there is nothing to run on', () => {
  assert.equal(adopt({}, { steamPid: () => 0 }), false);
  assert.equal(adopt({}, { environOf: () => 'HOME=/home/deck' }), false);
});

const session = require('../../app/util/linuxSession.js');

test('the XWayland relaunch is written to the startup journal with its method', () => {
  const lines = [];
  const report = (stage, fields) => lines.push([stage, fields]);
  const started = [];
  const start = (file, args) => (started.push([file, ...args]), { pid: 77, on() {}, unref() {} });
  const options = { platform: 'linux', env: { ...wayland, APPIMAGE: '/a.AppImage' }, argv: ['/m/aw'], execPath: '/m/aw', xServerUp: () => true, report, start };
  assert.equal(session.restartThroughXWayland({ ...options, canRun: () => true }), true);
  assert.deepEqual(started, [['/m/aw', X11_SWITCH]]);
  assert.equal(lines[0][0], 'platform:session:x11-relaunch');
  assert.equal(lines[0][1].method, 'appimage-mounted-binary');
  assert.equal(lines[0][1].pid, 77);

  assert.equal(session.restartThroughXWayland({ ...options, canRun: () => false }), false, 'a binary that cannot start keeps this process');
  assert.equal(lines[1][0], 'platform:session:x11-relaunch-failed');
  assert.equal(started.length, 1);
});

test('the startup journal sits in the profile folder, is capped, and stays off Windows', () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  assert.equal(session.startupJournalFile({ env: { XDG_CONFIG_HOME: '/c' }, argv: ['aw'], home: '/h' }), path.join('/c', 'Achievement Watcher Next', 'startup-session.log'));
  assert.equal(session.startupJournalFile({ env: {}, argv: ['aw', '--user-data-dir=/p'], home: '/h' }), path.join('/p', 'startup-session.log'));
  assert.equal(session.startupJournalFile({ env: {}, argv: ['aw', '--user-data-dir', '/q'], home: '/h' }), path.join('/q', 'startup-session.log'));

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-journal-'));
  try {
    const file = path.join(dir, 'sub', 'startup-session.log');
    const report = session.createStartupJournal({ platform: 'linux', file, now: () => new Date(0) });
    report('platform:session:start', { display: true });
    report('platform:session:x11-relaunch', { method: 'electron-binary' });
    const lines = fs.readFileSync(file, 'utf8').trim().split('\n');
    assert.equal(lines.length, 2);
    assert.match(lines[0], /^1970-01-01T00:00:00\.000Z pid \d+ platform:session:start \{"display":true\}$/);
    fs.writeFileSync(file, 'x'.repeat(300 * 1024));
    report('platform:session:start', {});
    assert.ok(fs.statSync(file).size < 1024, 'a full journal starts over');
    const windows = session.createStartupJournal({ platform: 'win32', file: path.join(dir, 'win.log') });
    windows('platform:session:start', {});
    assert.equal(fs.existsSync(path.join(dir, 'win.log')), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  assert.equal(session.noNewPrivileges(() => 'Name:\taw\nNoNewPrivs:\t1\n'), '1');
  assert.equal(session.noNewPrivileges(() => ''), null);
  const facts = session.sessionFacts({ env: { XDG_SESSION_TYPE: 'wayland', DISPLAY: ':0', HOME: '/secret' }, argv: ['aw', X11_SWITCH] });
  assert.equal(facts.ozonePlatform, 'x11');
  assert.equal(facts.relaunchedForX11, true);
  assert.equal(JSON.stringify(facts).includes('/secret'), false, 'no environment value is written');
});

test('a popup the compositor moved is logged with both boxes, a focus it took too', (t) => {
  const { EventEmitter } = require('node:events');
  const { createWindowDiagnostics } = require('../../app/util/linuxWindowDiagnostics.js');
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const logs = [];
  const diagnostics = createWindowDiagnostics({ log: (m) => logs.push(m), session: () => ({ sessionType: 'wayland', ozonePlatform: 'x11' }), platform: 'linux' });
  const win = Object.assign(new EventEmitter(), {
    isDestroyed: () => false,
    isVisible: () => false,
    isFocused: () => false,
    getBounds: () => ({ x: 40, y: 0, width: 300, height: 100 }),
  });
  diagnostics.track(win, { kind: 'popup', requested: { x: 0, y: 0, width: 300, height: 100 } });
  diagnostics.track(win, { kind: 'popup', requested: { x: 0, y: 0, width: 300, height: 100 } });
  win.emit('show');
  t.mock.timers.tick(200);
  assert.equal(logs.length, 1, 'tracked once');
  assert.match(logs[0], /moved by the compositor/);
  win.emit('focus');
  assert.match(logs[1], /took the keyboard focus/);
  const off = createWindowDiagnostics({ log: (m) => logs.push(m), platform: 'win32' });
  off.track(Object.assign(new EventEmitter(), { isVisible: () => true }), { kind: 'popup', requested: {} });
  assert.equal(logs.length, 2, 'nothing on Windows');
});
