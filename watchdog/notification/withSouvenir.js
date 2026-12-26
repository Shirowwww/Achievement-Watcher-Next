'use strict';

const { sharedAppModulePath } = require('../util/sharedAppModule.js');
const { gradingFrom } = require(sharedAppModulePath('util/rarityTiers.js'));

/*
  The console and launcher watchers build their own notify options and most of them never passed
  the souvenir settings, so their unlocks took no screenshot or clip (#108). Wrapping the notify
  they receive fills it in from the live options, so a new watcher cannot forget it again.
*/
// The souvenir settings with how unlocks are graded, which decides the ones worth a capture.
function souvenirOptions(options) {
  const { souvenir, achievement } = options || {};
  return souvenir ? { ...souvenir, grading: gradingFrom(achievement) } : null;
}

function withSouvenir(notify, getOptions) {
  return (message, option = {}) => {
    if (option.souvenir !== undefined) return notify(message, option);
    return notify(message, { ...option, souvenir: souvenirOptions(getOptions()) });
  };
}

module.exports = { withSouvenir, souvenirOptions };
