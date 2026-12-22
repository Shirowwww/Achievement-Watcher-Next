'use strict';

// TrophyNX's unlock stores on a Switch SD card or a copy of it, watched by switchCardWatch.js.
const { sharedAppModulePath } = require('../util/sharedAppModule.js');
const { createSwitchCardWatch } = require('./switchCardWatch.js');

module.exports = createSwitchCardWatch(require(sharedAppModulePath('parser/trophynx.js')));
