'use strict';

const args_split = require('argv-split');

// argv-split reads two backslashes as one, which broke a network path (\\server\share).
const NETWORK_PATH_START = /(^|[\s"'=])\\\\(?=[^\\\s"'])/g;

/*
  Split the per-game launch arguments into an argv array. argv-split understands quotes and strips the
  grouping quotes (the old regex kept them, breaking paths); on an unmatched quote it throws, so fall
  back to a plain whitespace split.
*/
function splitLaunchArgs(args, log) {
  const raw = String(args == null ? '' : args).trim();
  if (!raw) return [];
  try {
    return args_split(raw.replace(NETWORK_PATH_START, '$1\\\\\\\\'));
  } catch (err) {
    if (typeof log === 'function') {
      log(`[launch] could not parse launch arguments (${(err && err.message) || err}); falling back to a whitespace split`);
    }
    return raw.split(/\s+/);
  }
}

module.exports = { splitLaunchArgs };
