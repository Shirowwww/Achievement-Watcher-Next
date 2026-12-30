'use strict';

/*
  Runs the real watchdog.js as the app does, a child over IPC, on a throwaway profile: `popups()` lists
  the titles it asked the app to show. Nothing it does reaches the real profile, screen or registry.
*/

const { fork } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('./tempDir.js');

const watchdogDir = path.join(__dirname, '..', '..', 'watchdog');
const APPID = '4242';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function until(condition, ms = 20000) {
  const end = performance.now() + ms;
  while (!condition() && performance.now() < end) await sleep(30);
  return Boolean(condition());
}

function write(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof data === 'string' ? data : JSON.stringify(data));
}

const OPTIONS = `[achievement]
lang=english
[notification]
notify=true
rumble=false
[notification_transport]
mode=overlay
[notification_advanced]
checkIfProcessIsRunning=false
timeTreshold=10
iconPrefetch=false
[souvenir]
screenshot=false
`;

/** A profile holding one GBE game with `count` achievements, ACH_0 shown as "Name 0". */
function createProfile({ count = 5 } = {}) {
  // Long form: Node 24.19 ends the Watchdog on the first event under a short name (C:\\Users\\RUNNER~1).
  const root = fs.realpathSync.native(makeTempDir('aw-live-'));
  const userData = path.join(root, 'userData');
  const appData = path.join(root, 'Roaming');
  const optionsFile = path.join(userData, 'cfg', 'options.ini');
  const saveFile = path.join(appData, 'GSE Saves', APPID, 'achievements.json');
  const names = Array.from({ length: count }, (_, i) => `ACH_${i}`);
  const writeSchema = (lang, prefix) =>
    write(path.join(userData, 'steam_cache', 'schema', lang, `${APPID}.db`), {
      name: 'Live Game',
      appid: APPID,
      img: {},
      achievement: { total: count, list: names.map((name, i) => ({ name, displayName: `${prefix} ${i}`, description: '', hidden: 0, icon: '', icongray: '' })) },
    });
  writeSchema('english', 'Name');
  write(optionsFile, OPTIONS);
  return {
    root,
    userData,
    appData,
    optionsFile,
    saveFile,
    writeSchema,
    /** `earned`: index -> unlock time in Unix seconds. */
    save: (earned) => write(saveFile, Object.fromEntries(names.map((name, i) => [name, { earned: i in earned, earned_time: earned[i] || 0 }]))),
  };
}

/** Starts the Watchdog on a profile and waits until it watches its saves. */
async function startWatchdog(profile) {
  const { root, userData, appData } = profile;
  const env = {
    ...process.env,
    AW_USER_DATA: userData,
    APPDATA: appData,
    LOCALAPPDATA: path.join(root, 'Local'),
    PUBLIC: path.join(root, 'Public'),
    PROGRAMDATA: path.join(root, 'ProgramData'),
    USERPROFILE: root,
    HOME: root,
    OneDrive: '',
    XDG_DATA_HOME: appData,
    XDG_CONFIG_HOME: path.join(root, 'config'),
    XDG_RUNTIME_DIR: root,
    AW_TEST_DOCUMENTS: path.join(root, 'Documents'),
    AW_TEST_PIPE: process.platform === 'win32' ? `\\\\.\\pipe\\aw-live-${path.basename(root)}` : path.join(root, 'watchdog.sock'),
  };
  const child = fork(path.join(watchdogDir, 'watchdog.js'), [], {
    cwd: watchdogDir,
    env,
    execArgv: ['-r', path.join(__dirname, 'liveWatchdogPreload.js')],
    silent: true,
  });
  const watchdog = { output: '', shown: [] };
  child.stdout.on('data', (data) => (watchdog.output += data));
  child.stderr.on('data', (data) => (watchdog.output += data));
  child.on('message', ({ argv }) => {
    if (!Array.isArray(argv) || !argv.includes('--wintype=notification')) return;
    const value = (name) => (argv.find((arg) => arg.startsWith(`--${name}=`)) || '').slice(name.length + 3);
    watchdog.shown.push(value('displayName'));
    if (value('notifyId')) child.send({ notificationResult: { id: value('notifyId'), stage: 'accepted', ok: true } });
  });
  const exited = new Promise((resolve) => child.once('exit', resolve));
  const passes = () => watchdog.output.split('save root(s) do not exist yet').length - 1;

  Object.assign(watchdog, {
    popups: () => watchdog.shown,
    waitForPopups: (total, ms) => until(() => watchdog.shown.length >= total, ms),
    waitForPass: (total) => until(() => passes() >= total),
    stop: async () => {
      // It ends as when the app quits; the discovery process it started lets go of the profile a moment later.
      if (child.connected) child.disconnect();
      const killer = setTimeout(() => child.kill('SIGKILL'), 5000);
      await exited;
      clearTimeout(killer);
      try {
        fs.rmSync(root, { recursive: true, force: true, maxRetries: 30, retryDelay: 100 });
      } catch (err) {
        // Still held on a loaded PC: test/run.js empties the temp folder at the end.
        if (!['EPERM', 'EBUSY', 'ENOTEMPTY'].includes(err.code)) throw err;
      }
    },
  });
  if (!(await watchdog.waitForPass(1))) {
    await watchdog.stop();
    throw new Error(`the Watchdog did not start:\n${watchdog.output}`);
  }
  // Its folders are watched a moment before the first event can come.
  await sleep(500);
  return watchdog;
}

const nowSeconds = () => Math.floor(Date.now() / 1000);

module.exports = { createProfile, startWatchdog, until, sleep, nowSeconds };
