'use strict';

const { spawn } = require('child_process');

/*
  Which display server AW talks to on Linux. Under a Wayland session Electron runs as a native Wayland
  client, where a window can neither stay on top nor pick its own position, so the overlay and the
  notification popups would land behind the game, wherever the compositor puts them. Wine games are
  X11 clients of XWayland: running AW through XWayland too lets it stack its popups above them and
  grab its shortcut while they have focus. Chromium picks the platform before main.js runs, so the
  only way to change it is to start again with the switch on the command line.
*/

const X11_SWITCH = '--ozone-platform=x11';

// An explicit choice on the command line wins, so `--ozone-platform=wayland` keeps native Wayland.
function hasPlatformChoice(args) {
  return args.some((arg) => arg.startsWith('--ozone-platform'));
}

function readNetUnix() {
  try {
    return require('fs').readFileSync('/proc/net/unix', 'utf8');
  } catch {
    return null;
  }
}

/*
  A DISPLAY inherited from an ended session (systemd keeps it) can name a gone XWayland whose socket
  file is still on disk, so only a bound socket in /proc/net/unix (file or abstract) proves a server.
  A remote display, or an unreadable /proc/net/unix, cannot be checked and is trusted.
*/
function xServerListening(display, { netUnix = readNetUnix } = {}) {
  const local = /^(?:unix)?:(\d+)(?:\.\d+)?$/.exec(String(display || ''));
  if (!local) return true;
  const sockets = netUnix();
  if (sockets === null) return true;
  const socket = `/tmp/.X11-unix/X${local[1]}`;
  return sockets.split('\n').some((line) => line.endsWith(` ${socket}`) || line.endsWith(` @${socket}`));
}

/*
  Returns the command to restart through XWayland, or null when this process should carry on.
  Inside an AppImage this is the mounted binary too: the copy inherits the pipe the AppImage runtime
  watches, so the same mount stays up for it, where starting the .AppImage file again would mount a
  second copy and leave the first one behind.
*/
function xwaylandRelaunch({
  platform = process.platform,
  env = process.env,
  argv = process.argv,
  execPath = process.execPath,
  xServerUp = xServerListening,
} = {}) {
  // Electron goes native Wayland on exactly this variable; any other session is already X11.
  if (platform !== 'linux' || env.XDG_SESSION_TYPE !== 'wayland') return null;
  // No XWayland in this session (Hyprland unsets DISPLAY when it is off): native Wayland is the only display.
  if (!env.DISPLAY || !xServerUp(env.DISPLAY)) return null;
  const args = argv.slice(1);
  // A shortcut's `--toggle-overlay` only hands its press to the running copy: no window, no restart.
  if (hasPlatformChoice(args) || args.includes('--toggle-overlay')) return null;
  return { execPath, args: [...args, X11_SWITCH] };
}

/*
  Starts the XWayland copy and reports whether this process should exit now, before it does any work.
  A binary that cannot be started (a stale AppImage mount) keeps this process running on Wayland
  rather than leaving the user with nothing. `report` writes to the startup journal.
*/
function restartThroughXWayland({ report = () => {}, start = spawn, canRun = isExecutable, ...options } = {}) {
  const command = xwaylandRelaunch(options);
  if (!command) return false;
  const env = options.env || process.env;
  const method = env.APPIMAGE ? 'appimage-mounted-binary' : 'electron-binary';
  if (!canRun(command.execPath)) {
    report('platform:session:x11-relaunch-failed', { method, error: `${command.execPath} cannot be started` });
    return false;
  }
  let child;
  try {
    child = start(command.execPath, command.args, { detached: true, stdio: 'inherit' });
  } catch (err) {
    report('platform:session:x11-relaunch-failed', { method, error: err.message });
    return false;
  }
  // A failed spawn must not become an uncaught exception at startup.
  child.on('error', (err) => console.warn(`[linuxSession] XWayland relaunch failed: ${err.message}`));
  child.unref();
  report('platform:session:x11-relaunch', { method, pid: child.pid || null, noNewPrivileges: noNewPrivileges() });
  return true;
}

function isExecutable(file) {
  try {
    require('fs').accessSync(file, require('fs').constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

// NoNewPrivs from /proc/self/status: set, it keeps an AppImage's FUSE mount from starting a copy.
function noNewPrivileges(read = () => require('fs').readFileSync('/proc/self/status', 'utf8')) {
  try {
    const match = /(?:^|\n)NoNewPrivs:\s*(\d+)/.exec(read());
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

const JOURNAL_NAME = 'startup-session.log';
const JOURNAL_MAX_BYTES = 256 * 1024;

// The folder given with --user-data-dir, or ''.
function chosenUserDataDir(argv = process.argv) {
  const at = argv.findIndex((arg) => arg === '--user-data-dir' || arg.startsWith('--user-data-dir='));
  if (at < 0) return '';
  return argv[at].includes('=') ? argv[at].slice(argv[at].indexOf('=') + 1) : argv[at + 1] || '';
}

// The user data folder before Electron is loaded: --user-data-dir, else the XDG config folder.
function userDataDir({ env = process.env, argv = process.argv, home = require('os').homedir() } = {}) {
  const path = require('path');
  const { APP_DATA_DIR_NAME } = require('./userDataPath.js');
  return chosenUserDataDir(argv) || path.join(env.XDG_CONFIG_HOME || path.join(home, '.config'), APP_DATA_DIR_NAME);
}

function startupJournalFile(ctx) {
  return require('path').join(userDataDir(ctx), JOURNAL_NAME);
}

/*
  A few lines about how the session started, written before the logger exists (it would only start
  after a relaunch has already happened). Linux only; a journal that cannot be written is skipped.
*/
function createStartupJournal({ platform = process.platform, file = null, io = require('fs'), now = () => new Date() } = {}) {
  if (platform !== 'linux') return () => {};
  const target = file || startupJournalFile();
  return function report(stage, fields = {}) {
    const line = `${now().toISOString()} pid ${process.pid} ${stage} ${JSON.stringify(fields)}\n`;
    try {
      io.mkdirSync(require('path').dirname(target), { recursive: true });
      if (io.existsSync(target) && io.statSync(target).size > JOURNAL_MAX_BYTES) io.writeFileSync(target, line);
      else io.appendFileSync(target, line);
    } catch {
      /* the session still starts */
    }
  };
}

// What decides where the windows can go, without any value of the environment beyond its presence.
function sessionFacts({ env = process.env, argv = process.argv } = {}) {
  const ozone = argv.find((arg) => arg.startsWith('--ozone-platform'));
  return {
    sessionType: env.XDG_SESSION_TYPE || null,
    desktop: env.XDG_CURRENT_DESKTOP || null,
    display: Boolean(env.DISPLAY),
    waylandDisplay: Boolean(env.WAYLAND_DISPLAY),
    ozonePlatform: ozone ? ozone.split('=')[1] || 'set' : 'automatic',
    relaunchedForX11: argv.includes(X11_SWITCH),
    appImage: Boolean(env.APPIMAGE),
    gamescope: env.XDG_CURRENT_DESKTOP === 'gamescope' || Boolean(env.GAMESCOPE_WAYLAND_DISPLAY),
    noNewPrivileges: noNewPrivileges(),
  };
}

function readEnviron(pid) {
  try {
    return require('fs').readFileSync(`/proc/${pid}/environ`, 'utf8');
  } catch {
    return '';
  }
}

function environValue(environ, name) {
  const entry = environ.split('\0').find((line) => line.startsWith(`${name}=`));
  return entry ? entry.slice(name.length + 1) : '';
}

/*
  Started by its systemd unit in Steam's Game Mode, AW has no display: gamescope-session does not hand
  its own to the user manager. It takes the X display the running Steam client was given, which is
  gamescope's. Chromium connects only once this file has run, so setting DISPLAY here is enough.
  Returns false when AW has no display to run on, which the unit restarts until Steam is up.
  Under the unit an inherited DISPLAY proves nothing: the user manager keeps the desktop's after a
  switch back to Game Mode (#298), so Steam's comes first and the inherited one must still answer.
*/
function adoptSteamDisplay({
  platform = process.platform,
  env = process.env,
  steamPid = () => require('./steamLinux.js').steamClientPid(),
  environOf = readEnviron,
  exists = (file) => require('fs').existsSync(file),
  asUnit = () => require('./linuxAutostart.js').runsAsUnit(),
  xServerUp = xServerListening,
} = {}) {
  if (platform !== 'linux') return true;
  const unit = asUnit();
  if (!unit && (env.DISPLAY || env.WAYLAND_DISPLAY)) return true;
  const pid = steamPid();
  const environ = pid ? environOf(pid) : '';
  const display = environValue(environ, 'DISPLAY');
  if (!display || (unit && !xServerUp(display))) return Boolean(unit && env.DISPLAY && xServerUp(env.DISPLAY));
  env.DISPLAY = display;
  const xauthority = environValue(environ, 'XAUTHORITY');
  // A Flatpak client's XAUTHORITY is a path inside its sandbox.
  if (xauthority && exists(xauthority)) env.XAUTHORITY = xauthority;
  else if (!xauthority) delete env.XAUTHORITY;
  return true;
}

module.exports = {
  xwaylandRelaunch,
  xServerListening,
  restartThroughXWayland,
  adoptSteamDisplay,
  createStartupJournal,
  startupJournalFile,
  chosenUserDataDir,
  userDataDir,
  sessionFacts,
  noNewPrivileges,
  X11_SWITCH,
};
