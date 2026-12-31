'use strict';

/*
  What track.js counted for one game: { playtime, lastplayed }, both in seconds, 0 when nothing was
  kept or the store cannot be read now.
*/

const { loadRegodit } = require('../util/regodit.js');
const { sharedAppModulePath } = require('../util/sharedAppModule.js');
const { userDataDir } = require('../util/userData.js');
const { PLAYTIME_REGISTRY_ROOT } = require(sharedAppModulePath('util/dataLayout.js'));

module.exports = async (appid) => {
  try {
    if (process.platform !== 'win32') {
      const playtimeFile = require(sharedAppModulePath('util/playtimeFile.js'));
      const { total, last } = playtimeFile.read(playtimeFile.playtimeFile(userDataDir()), appid);
      return { playtime: total, lastplayed: last };
    }
    const regedit = await loadRegodit();
    const counter = (name) => Math.max(0, +regedit.regQueryIntegerValue('HKCU', `${PLAYTIME_REGISTRY_ROOT}/${appid}`, name) || 0);
    return { playtime: counter('total'), lastplayed: counter('last') };
  } catch {
    return { playtime: 0, lastplayed: 0 };
  }
};
