'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter, once } = require('node:events');
const { PassThrough } = require('node:stream');

const { createNotifySendClass, notifySendArgs, childEnvironment } = require('../../app/electron/notifySend.js');
const { createDesktopNotifier } = require('../../app/electron/desktopNotification.js');

function fakeChild() {
  const child = new EventEmitter();
  child.stdout = new PassThrough();
  child.stderr = new PassThrough();
  child.exitCode = null;
  child.signals = [];
  child.kill = (signal) => child.signals.push(signal);
  child.exit = (code) => {
    child.exitCode = code;
    child.emit('close', code);
  };
  return child;
}

class FakeElectronNotification extends EventEmitter {
  static isSupported() {
    return true;
  }
  constructor(options) {
    super();
    this.options = options;
    FakeElectronNotification.created.push(this);
  }
  show() {}
  close() {}
}
FakeElectronNotification.created = [];

test('notify-send is asked to wait, report its id and the click, with the text escaped', () => {
  const args = notifySendArgs({ title: 'Portal\0 gun', body: 'Get <b>it</b> & go', icon: '/tmp/i.png', urgency: 'critical', silent: true }, { appName: 'AW', desktopEntry: 'io.aw' });
  assert.deepEqual(args.slice(0, 5), ['--wait', '--print-id', '--app-name=AW', '--urgency=critical', '--action=default=Open']);
  assert.ok(args.includes('--hint=boolean:suppress-sound:true'));
  assert.ok(args.includes('--hint=string:desktop-entry:io.aw'));
  assert.ok(args.includes('--icon=/tmp/i.png'));
  assert.deepEqual(args.slice(-3), ['--', 'Portal gun', 'Get &lt;b&gt;it&lt;/b&gt; &amp; go']);
  assert.ok(notifySendArgs({ timeoutType: 'never' }, { appName: 'AW' }).includes('--expire-time=0'));
});

test("an AppImage's library variables are kept from notify-send only", () => {
  const env = { APPIMAGE: '/a.AppImage', LD_LIBRARY_PATH: '/tmp/.mount/usr/lib', LD_PRELOAD: 'x.so', GIO_EXTRA_MODULES: '/m', PATH: '/usr/bin' };
  assert.deepEqual(childEnvironment(env), { APPIMAGE: '/a.AppImage', PATH: '/usr/bin' });
  assert.equal(env.LD_LIBRARY_PATH, '/tmp/.mount/usr/lib', 'the app keeps its own');
  assert.deepEqual(childEnvironment({ LD_LIBRARY_PATH: '/opt/lib' }), { LD_LIBRARY_PATH: '/opt/lib' }, 'outside an AppImage nothing is touched');
});

test('the id means shown, `default` means clicked, and the exit means closed', async () => {
  const child = fakeChild();
  let spawned = null;
  const Klass = createNotifySendClass({ Notification: FakeElectronNotification, env: { APPIMAGE: '/a', LD_PRELOAD: 'x' }, spawnProcess: (cmd, args, options) => ((spawned = { cmd, args, options }), child) });
  const notification = new Klass({ title: 'T', body: 'B' });
  const events = [];
  for (const name of ['show', 'click', 'close']) notification.on(name, () => events.push(name));
  notification.show();
  assert.equal(spawned.cmd, 'notify-send');
  assert.equal(spawned.options.env.LD_PRELOAD, undefined);
  child.stdout.write('42\n');
  child.stdout.write('default\n');
  await new Promise((resolve) => setImmediate(resolve));
  child.exit(0);
  assert.deepEqual(events, ['show', 'click', 'close']);
  assert.equal(FakeElectronNotification.created.length, 0, 'never shown a second time');
});

test('a missing notify-send falls back to Electron once, and later ones go straight there', async () => {
  FakeElectronNotification.created = [];
  let spawns = 0;
  const Klass = createNotifySendClass({
    Notification: FakeElectronNotification,
    spawnProcess: () => {
      spawns += 1;
      const child = fakeChild();
      setImmediate(() => child.emit('error', Object.assign(new Error('ENOENT'), { code: 'ENOENT' })));
      return child;
    },
  });
  const first = new Klass({ title: 'A' });
  first.show();
  await new Promise((resolve) => setImmediate(resolve));
  new Klass({ title: 'B' }).show();
  assert.equal(spawns, 1);
  assert.deepEqual(
    FakeElectronNotification.created.map((n) => n.options.title),
    ['A', 'B']
  );
});

test('a notify-send that showed nothing for another reason is not retried through Electron', async () => {
  FakeElectronNotification.created = [];
  const child = fakeChild();
  const logs = [];
  const Klass = createNotifySendClass({ Notification: FakeElectronNotification, spawnProcess: () => child, log: (m) => logs.push(m) });
  const notification = new Klass({ title: 'A' });
  const closed = once(notification, 'close');
  notification.show();
  child.stderr.write('GDBus.Error: no daemon');
  await new Promise((resolve) => setImmediate(resolve));
  child.exit(1);
  await closed;
  assert.equal(FakeElectronNotification.created.length, 0);
  assert.match(logs.join('\n'), /showed nothing/);
});

test('an old notify-send without --wait gives way to Electron, since it showed nothing', async () => {
  FakeElectronNotification.created = [];
  const child = fakeChild();
  const Klass = createNotifySendClass({ Notification: FakeElectronNotification, spawnProcess: () => child });
  new Klass({ title: 'A' }).show();
  child.stderr.write('Unknown option --wait');
  await new Promise((resolve) => setImmediate(resolve));
  child.exit(1);
  assert.equal(FakeElectronNotification.created.length, 1);
});

test('closing a shown notification asks notify-send to withdraw it', () => {
  const child = fakeChild();
  const Klass = createNotifySendClass({ Notification: FakeElectronNotification, spawnProcess: () => child });
  const notification = new Klass({ title: 'A' });
  notification.show();
  notification.close();
  assert.deepEqual(child.signals, ['SIGINT']);
});

test('on Linux the desktop notifier goes through notify-send; Windows keeps Electron', async () => {
  FakeElectronNotification.created = [];
  const children = [];
  const spawnProcess = () => {
    const child = fakeChild();
    children.push(child);
    return child;
  };
  const opened = [];
  const linux = createDesktopNotifier({ Notification: FakeElectronNotification, platform: 'linux', hasService: async () => true, spawnProcess, onClick: (t) => opened.push(t) });
  assert.equal(await linux.show({ title: 'T', appid: '400', achievement: 'A' }), true);
  assert.equal(children.length, 1);
  assert.equal(FakeElectronNotification.created.length, 0);
  children[0].stdout.write('7\ndefault\n');
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(opened, [{ appid: '400', achievement: 'A' }]);

  const windows = createDesktopNotifier({ Notification: FakeElectronNotification, platform: 'win32', spawnProcess });
  assert.equal(await windows.notify({ title: 'W' }), true);
  assert.equal(children.length, 1);
  assert.equal(FakeElectronNotification.created.length, 1);
});
