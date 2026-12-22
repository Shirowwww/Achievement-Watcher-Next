'use strict';

// Greeny's unlock files on a Switch SD card or a copy of it, watched by switchCardWatch.js.
const { sharedAppModulePath } = require('../util/sharedAppModule.js');
const { createSwitchCardWatch } = require('./switchCardWatch.js');

module.exports = createSwitchCardWatch(require(sharedAppModulePath('parser/greeny.js')));
