'use strict';

/*
  Notifies on the trophies PC ports of PS4 games record (logs, progress files). A folder holding them
  may not exist before the first session.
*/

const path = require('path');
const debug = require('../util/log.js');
const { userDataDir } = require('../util/userData.js');
const { sharedAppModulePath } = require('../util/sharedAppModule.js');
const { createPortTrophyWatch } = require('./portTrophyWatch.js');
const { pathKey } = require(sharedAppModulePath('util/winHosts.js'));

const ps4 = require(sharedAppModulePath('parser/ps4Recomp.js'));

// The same icon cache and unlock journal as the app, so whatever either side wrote serves both.
ps4.setDataRoot(userDataDir());

const listed = (value) => (Array.isArray(value) ? value : []);

/*
  The folders a group's records read: the log folder, the user folders and the progress folders in
  them (trophies/, trophy/ for <NP id>.log, trophy/<NP id>/), the session log folders, recursively since a launcher may date
  a folder per session, and the folders of declared logs.
*/
function foldersOf(group) {
  const found = new Map();
  const add = (dir, recursive = false) => {
    if (!dir) return;
    const resolved = path.resolve(String(dir));
    const key = pathKey(resolved);
    found.set(key, { dir: resolved, recursive: recursive || (found.has(key) && found.get(key).recursive) });
  };
  for (const { data } of group.records) {
    add(data.logDir || data.userDir);
    for (const dir of [data.userDir, ...listed(data.progressDirs)].filter(Boolean)) {
      add(dir);
      // Recursive: The Order: 1886 keeps trophies/<title id>/<NP id>/user-<N>/unlocks.txt.
      add(path.join(dir, 'trophies'), true);
      if (data.npcommid) {
        add(path.join(dir, 'trophy'));
        add(path.join(dir, 'trophy', data.npcommid));
      }
    }
    // The <NP id>.log another copy of the port keeps.
    for (const dir of listed(data.npLogDirs)) if (data.npcommid) add(path.join(String(dir), 'trophy'));
    for (const entry of listed(data.sessionDirs)) add(typeof entry === 'string' ? entry : entry && entry.dir, true);
    for (const file of listed(data.logFiles)) add(path.dirname(String(file)));
  }
  return [...found.values()];
}

// The games of one user folder share the folders their logs are in.
function groupsOf(records) {
  const groups = new Map();
  for (const record of records) {
    const key = pathKey(record.data.userDir);
    if (!groups.has(key)) groups.set(key, { userDir: record.data.userDir, records: [] });
    groups.get(key).records.push(record);
  }
  return [...groups.values()].map((group) => ({ ...group, folders: foldersOf(group) }));
}

const watch = createPortTrophyWatch({
  tag: 'ps4recomp',
  file: 'ps4RecompWatch',
  parser: ps4,
  groupsOf,
  // Copies of one port in several folders are one game, as in the library (#266).
  onePerGame: ps4.oneRecordPerGame,
  isProgress: ps4.isProgressName,
  undescribed: (record, id) => `${record.appid} unlocked trophy ${id}, which its list does not describe`,
  recordsName: 'unlock records',
  waitingFor: (folders) => `${folders.length} folder(s)`,
});

module.exports = {
  ...watch,
  start: async (ctx) => {
    try {
      await watch.start(ctx);
    } catch (err) {
      debug.warn(`[ps4recomp] discovery failed: ${err}`);
    }
  },
};
