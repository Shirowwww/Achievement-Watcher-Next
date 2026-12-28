'use strict';

/*
  Notifies on the trophies PS5 ports save: AnyPS5's _trophy\<user>_<label>.txt, a KytyPS5 build's
  _Trophies\<titleId>\*.json. The runtime creates that folder with the first unlock.
*/

const path = require('path');
const { userDataDir } = require('../util/userData.js');
const { sharedAppModulePath } = require('../util/sharedAppModule.js');
const kit = require('./watcherKit.js');
const { createPortTrophyWatch, groupByFolder } = require('./portTrophyWatch.js');

const kyty = require(sharedAppModulePath('parser/kytyps5.js'));
const ps5 = require(sharedAppModulePath('parser/ps5Recomp.js'));

// The same icon cache as the app, so whatever either side wrote serves both.
kyty.setIconRoot(path.join(userDataDir(), 'icon_cache', 'kytyps5'));

module.exports = createPortTrophyWatch({
  tag: 'ps5recomp',
  file: 'ps5RecompWatch',
  parser: ps5,
  groupsOf: (records) => groupByFolder(records, (data) => (data.stores || []).map((store) => store.dir)),
  read: (data) => ({ unlocked: ps5.readUnlocks(data) }),
  // AnyPS5 renames a full copy over its file; KytyPS5 rewrites its JSON in place.
  settle: async (file) => {
    if (/\.json$/i.test(file)) await kit.wholeJson(file);
  },
  isProgress: (name) => !name || ps5.isProgressName(name),
});
