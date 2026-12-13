'use strict';

const { EventEmitter } = require('events');
const { spawn } = require('child_process');

/*
  Linux desktop notifications through the host's own `notify-send`, which is built against the
  desktop's libnotify and GIO rather than the copies an AppImage carries. `--wait --print-id` makes it
  report that the daemon took the notification (the id) and the click (`default`), so it stands in
  for Electron's Notification: same constructor options, same show/click/close events.
*/

// An AppImage's runtime points these at its own libraries; the host's notify-send must not load them.
const APPIMAGE_VARIABLES = ['LD_LIBRARY_PATH', 'LD_PRELOAD', 'GIO_EXTRA_MODULES', 'GDK_PIXBUF_MODULE_FILE'];
const MAX_OUTPUT = 4096;
// A notify-send that ignored SIGINT is killed after this long.
const KILL_AFTER_MS = 1500;
// notify-send older than libnotify 0.7.9 knows neither --wait nor --action: nothing was shown, so
// Electron's Notification may show it instead.
const OLD_NOTIFY_SEND = /unknown option|unrecognized option|--wait|--action|--print-id/i;

function childEnvironment(env) {
  const result = { ...env };
  if (env.APPIMAGE || env.APPDIR) for (const name of APPIMAGE_VARIABLES) delete result[name];
  return result;
}

const plain = (value) => String(value == null ? '' : value).replace(/\0/g, '');
// The freedesktop body may hold markup: a developer's achievement text must show as typed.
const escapeMarkup = (value) => plain(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function notifySendArgs(options, { appName, desktopEntry }) {
  const args = ['--wait', '--print-id', `--app-name=${appName}`, `--urgency=${options.urgency === 'critical' ? 'critical' : options.urgency === 'low' ? 'low' : 'normal'}`, '--action=default=Open'];
  if (options.timeoutType === 'never') args.push('--expire-time=0');
  if (options.silent === true) args.push('--hint=boolean:suppress-sound:true');
  if (desktopEntry) args.push(`--hint=string:desktop-entry:${desktopEntry}`);
  if (options.icon) args.push(`--icon=${plain(options.icon)}`);
  args.push('--', plain(options.title), escapeMarkup(options.body));
  return args;
}

/*
  The class handed to the desktop notifier on Linux. `missing` is shared by every instance: once the
  command is found absent, later notifications go straight to Electron's Notification. A notification
  is never shown twice: the fallback happens only when notify-send could not have shown anything.
*/
function createNotifySendClass({ Notification, spawnProcess = spawn, env = process.env, log = () => {}, appName = 'Achievement Watcher', desktopEntry = '' }) {
  let missing = false;

  return class NotifySendNotification extends EventEmitter {
    static isSupported() {
      return missing ? Boolean(Notification && Notification.isSupported()) : true;
    }

    constructor(options = {}) {
      super();
      this.options = options;
      this.closed = false;
      this.child = null;
      this.native = null;
    }

    show() {
      if (this.closed) return;
      if (missing) {
        this.fallback('notify-send is not installed');
        return;
      }
      let child;
      try {
        child = spawnProcess('notify-send', notifySendArgs(this.options, { appName, desktopEntry }), { stdio: ['ignore', 'pipe', 'pipe'], env: childEnvironment(env) });
      } catch (err) {
        this.onSpawnError(err);
        return;
      }
      this.child = child;
      let output = '';
      let stderr = '';
      let accepted = false;
      child.once('error', (err) => this.onSpawnError(err));
      if (child.stderr) child.stderr.on('data', (chunk) => (stderr = (stderr + chunk).slice(-2048)));
      if (child.stdout) {
        child.stdout.on('data', (chunk) => {
          output += chunk;
          if (output.length > MAX_OUTPUT) output = output.slice(-MAX_OUTPUT);
          let end;
          while ((end = output.indexOf('\n')) >= 0) {
            const line = output.slice(0, end).trim();
            output = output.slice(end + 1);
            if (!accepted && /^[1-9][0-9]{0,9}$/.test(line)) {
              accepted = true;
              this.emit('show');
            } else if (accepted && line === 'default' && !this.closed) {
              this.emit('click');
            }
          }
        });
      }
      child.once('close', (code) => {
        clearTimeout(this.killTimer);
        if (this.native) return;
        if (!accepted && code !== 0 && OLD_NOTIFY_SEND.test(stderr)) {
          missing = true;
          this.fallback(`notify-send is too old (${stderr.trim()})`);
          return;
        }
        if (!accepted) log(`[notify] notify-send showed nothing (exit ${code}${stderr.trim() ? `: ${stderr.trim()}` : ''})`);
        this.finish();
      });
    }

    onSpawnError(err) {
      if (this.native || this.closed) return;
      if (err && err.code === 'ENOENT') {
        missing = true;
        this.fallback('notify-send is not installed');
        return;
      }
      log(`[notify] notify-send failed: ${(err && err.message) || err}`);
      this.finish();
    }

    // Electron's Notification over D-Bus, as before this class existed.
    fallback(reason) {
      if (this.closed || this.native) return;
      log(`[notify] ${reason}; using Electron's notification instead`);
      try {
        if (!Notification || !Notification.isSupported()) throw new Error('desktop notifications are not supported here');
        const native = new Notification(this.options);
        this.native = native;
        for (const event of ['show', 'click', 'close', 'failed']) native.on(event, (...args) => this.emit(event, ...args));
        native.show();
      } catch (err) {
        log(`[notify] ${err.message || err}`);
        this.finish();
      }
    }

    finish() {
      if (this.closed) return;
      this.closed = true;
      this.emit('close');
    }

    close() {
      if (this.closed) return;
      this.closed = true;
      if (this.native) {
        try {
          this.native.close();
        } catch {}
        return;
      }
      const child = this.child;
      if (!child || child.exitCode != null) return;
      // notify-send closes its own notification on SIGINT before it exits.
      this.killTimer = setTimeout(() => {
        try {
          child.kill('SIGKILL');
        } catch {}
      }, KILL_AFTER_MS);
      if (typeof this.killTimer.unref === 'function') this.killTimer.unref();
      try {
        child.kill('SIGINT');
      } catch {}
    }
  };
}

module.exports = { createNotifySendClass, notifySendArgs, childEnvironment };
