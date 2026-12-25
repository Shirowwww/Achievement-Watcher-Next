'use strict';

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

// The version an update replaces, kept beside the AppImage until the new one has started.
const PREVIOUS_NAME = '.achievement-watcher-previous.AppImage';
const ROLLED_BACK_SWITCH = '--update-rolled-back';
// The old version's own libraries: its mount is gone by the time the new one reads these.
const MOUNT_VARIABLES = ['APPDIR', 'LD_LIBRARY_PATH', 'LD_PRELOAD'];

/*
  Starts an AppImage once this process has exited, without passing it any open file descriptor.
  The AppImage runtime keeps its mount until every copy of a pipe it handed to the app is closed, so
  a new version started as an ordinary child would keep the old version mounted for its whole life.
  Waiting for the exit also leaves the single-instance lock free for the new copy.

  With a previous version kept ($2), the new one is watched until it removes that file (it started) or
  exits. An exit on an error puts the previous version back at $3 and starts it with $4; one that was
  asked for (hangup, interrupt, kill, terminate) does not, and a slow start is left alone.
*/
const SCRIPT = [
  'for fd in /proc/$$/fd/*; do n=${fd##*/}; [ "$n" -gt 2 ] && eval "exec $n>&-"; done 2>/dev/null',
  'while kill -0 "$1" 2>/dev/null; do sleep 0.2; done',
  'previous=$2; original=$3; note=$4',
  'shift 4',
  '[ -f "$previous" ] || exec "$0" "$@"',
  '"$0" "$@" &',
  'app=$!',
  'while [ -f "$previous" ] && kill -0 "$app" 2>/dev/null; do sleep 0.5; done',
  '[ -f "$previous" ] || exit 0',
  'wait "$app"',
  'case $? in 0|129|130|137|143) exit 0;; esac',
  'mv -f "$previous" "$original" || exit 1',
  '[ "$0" = "$original" ] || rm -f "$0"',
  'exec "$original" "$@" "$note"',
].join('\n');

const previousFile = (appImage) => path.join(path.dirname(appImage), PREVIOUS_NAME);

// A hard link of the running AppImage, a copy where the disk has none; '' when neither can be made.
function keepPrevious(appImage) {
  const kept = previousFile(appImage);
  try {
    fs.rmSync(kept, { force: true });
    try {
      fs.linkSync(appImage, kept);
    } catch {
      fs.copyFileSync(appImage, kept, fs.constants.COPYFILE_FICLONE);
    }
    return kept;
  } catch {
    fs.rmSync(kept, { force: true });
    return '';
  }
}

// Puts the kept version back after an install that failed, and drops the file the install left elsewhere.
function restorePrevious(appImage, installed = appImage) {
  const kept = previousFile(appImage);
  if (!fs.existsSync(kept)) return false;
  // Renaming one hard link of a file onto another does nothing and leaves both.
  fs.rmSync(appImage, { force: true });
  fs.renameSync(kept, appImage);
  if (installed !== appImage) fs.rmSync(installed, { force: true });
  return true;
}

// Called once the app is up: the version it replaced is no longer needed.
function forgetPrevious(appImage) {
  if (appImage) fs.rmSync(previousFile(appImage), { force: true });
}

function relaunchEnvironment(env) {
  return Object.fromEntries(Object.entries(env).filter(([name]) => !MOUNT_VARIABLES.includes(name)));
}

/*
  `args` are the command-line switches the new version starts with, such as --password-store.
  `replaced` is the path the previous version was at, `version` the one being installed.
*/
function launchAfterExit(appImage, { pid = process.pid, args = [], replaced = '', version = '', env = process.env, spawnFn = spawn } = {}) {
  const watched = [replaced ? previousFile(replaced) : '', replaced, `${ROLLED_BACK_SWITCH}=${version}`];
  const child = spawnFn('/bin/bash', ['-c', SCRIPT, appImage, String(pid), ...watched, ...args], { detached: true, stdio: 'ignore', env: relaunchEnvironment(env) });
  child.unref();
  return child;
}

// The version a failed start was rolled back from, '' on any other start.
function rolledBackVersion(argv = process.argv) {
  const noted = argv.find((arg) => String(arg).startsWith(`${ROLLED_BACK_SWITCH}=`));
  return noted ? noted.slice(ROLLED_BACK_SWITCH.length + 1) : '';
}

// The switches the next version is started with: the current ones, less those about this start alone.
const carriedSwitches = (argv = process.argv) => argv.slice(1).filter((arg) => arg !== '--hidden' && !String(arg).startsWith(`${ROLLED_BACK_SWITCH}=`));

module.exports = { launchAfterExit, keepPrevious, restorePrevious, forgetPrevious, rolledBackVersion, carriedSwitches };
