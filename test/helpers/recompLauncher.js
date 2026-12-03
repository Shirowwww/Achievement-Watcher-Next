'use strict';

/*
  A fake RecompLauncher on disk, in the shapes its source writes (elripalda/RecompLauncher,
  src-tauri/src/ach.rs and library.rs): the data folder with library.json, achievements/store.json
  and the cached lists, and the game folders it installed. `where` is what recompLauncher.js reads
  to find the data folder, and `env` the variables the Watchdog's own call needs.
*/

const fs = require('node:fs');
const path = require('node:path');

const APP_ID = 'com.recomplauncher.app';

function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content, null, 2));
  return file;
}

// An unlock as ach.rs's Unlock serializes it.
function unlock(game, id, at, extra = {}) {
  return { game, id, source: 'memory', at, session: 's1', casual: false, reason: '', earlier: false, synced: true, ...extra };
}

// A format 1 list (RecompAchievements docs/SPEC.md).
function memoryList(game, console, achievements) {
  return { format: 1, game, source: 'memory', console, versions: '>=1.0.0', achievements };
}

function makeLauncher(base) {
  const env = { APPDATA: base, XDG_DATA_HOME: base };
  const dataDir = path.join(base, APP_ID);
  const where = { env, home: base };
  const installed = {};
  const store = { unlocks: [], sessions: {}, progress: {}, broken: {}, found: {}, mine: {}, native: {}, beaten: {}, mastered_seen: {}, lboards: [], disc: {}, missing: {}, alias: {}, fixes: 2 };

  const launcher = {
    env,
    where,
    dataDir,
    store,
    storeFile: path.join(dataDir, 'achievements', 'store.json'),
    // A game folder with its manifest, recorded in library.json under `id`.
    install(id, name, { manifest = {}, files = {} } = {}) {
      const root = path.join(base, 'Recomp Library', id);
      write(path.join(root, 'recomplauncher.json'), { name, start: { program: [`${id}.exe`] }, ...manifest });
      write(path.join(root, `${id}.exe`), '');
      for (const [file, content] of Object.entries(files)) write(path.join(root, file), content);
      installed[id] = { id, name, repo: `dev/${id}`, tag: 'v1.0.0', path: root, exe: `${id}.exe` };
      write(path.join(dataDir, 'library.json'), { installed, settings: { library_dir: path.join(base, 'Recomp Library') } });
      return root;
    },
    list(game, list, folder = 'lists') {
      return write(path.join(dataDir, 'achievements', folder, `${game}.json`), list);
    },
    // store.json as the launcher writes it: a temporary file renamed over the old one.
    saveStore() {
      const tmp = `${launcher.storeFile.slice(0, -'.json'.length)}.json.tmp`;
      write(tmp, store);
      fs.renameSync(tmp, launcher.storeFile);
    },
    rawStore(text) {
      write(launcher.storeFile, text);
    },
  };
  return launcher;
}

module.exports = { makeLauncher, unlock, memoryList, write, APP_ID };
