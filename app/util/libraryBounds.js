'use strict';

/*
  How far a search for games goes below a folder the user added. It can be a whole games library, or a
  drive: these bounds keep the search from walking all of it. The Watchdog loads it through the parsers.
*/

const MAX_DEPTH = 4;
const MAX_DIRECTORIES = 3000;
// Lower-cased names of the folders that never hold a game.
const SKIP_DIRECTORIES = new Set(['$recycle.bin', 'system volume information', 'windows', 'node_modules', '.git', 'appdata', 'programdata']);

module.exports = { MAX_DEPTH, MAX_DIRECTORIES, SKIP_DIRECTORIES };
