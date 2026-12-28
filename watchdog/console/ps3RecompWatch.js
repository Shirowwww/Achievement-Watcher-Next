'use strict';

/*
  Notifies on the trophies PS3Recomp ports save in <gamedata>/trophies/<NPWRnnnnn[_NN]>.json. The
  runtime creates that folder with the first unlock.
*/

const path = require('path');
const { userDataDir } = require('../util/userData.js');
const { sharedAppModulePath } = require('../util/sharedAppModule.js');
const { createPortTrophyWatch, groupByFolder } = require('./portTrophyWatch.js');

const ps3 = require(sharedAppModulePath('parser/ps3Recomp.js'));

// The same icon cache as the app, so whatever either side wrote serves both.
ps3.setDataRoot(userDataDir());

module.exports = createPortTrophyWatch({
  tag: 'ps3recomp',
  file: 'ps3RecompWatch',
  parser: ps3,
  groupsOf: (records) => groupByFolder(records, (data) => (data.progressFile ? [path.dirname(String(data.progressFile))] : [])),
  isProgress: (name) => !name || ps3.isProgressName(name),
});
