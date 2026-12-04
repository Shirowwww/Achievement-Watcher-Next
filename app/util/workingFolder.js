'use strict';

const os = require('os');
const path = require('path');

// Windows cannot rename a folder a process works in, and an update renames the install folder: a
// process AW starts inherits AW's working folder and can outlive it, so AW never works there (#255).

function isInside(dir, parent) {
  if (!dir || !parent) return false;
  const relative = path.win32.relative(parent, dir);
  return relative === '' || (!relative.startsWith('..') && !path.win32.isAbsolute(relative));
}

/**
 * The folder a child started from `preferred` should work in: `preferred`, unless that lies inside
 * the install folder on Windows.
 * @returns {string}
 */
function workingFolderFor(preferred, { platform = process.platform, installDir = path.dirname(process.execPath), neutral = os.tmpdir() } = {}) {
  if (platform !== 'win32' || !isInside(preferred, installDir)) return preferred;
  return neutral;
}

/**
 * Moves this process out of the install folder when it works inside it. Never throws.
 * @returns {string} the folder moved to, '' when nothing moved
 */
function leaveInstallFolder({
  platform = process.platform,
  installDir = path.dirname(process.execPath),
  cwd = () => process.cwd(),
  chdir = (dir) => process.chdir(dir),
  neutral = [os.tmpdir(), os.homedir()],
} = {}) {
  if (platform !== 'win32') return '';
  let current = '';
  try {
    current = cwd();
  } catch {
    return '';
  }
  if (!isInside(current, installDir)) return '';
  for (const dir of neutral) {
    if (!dir || isInside(dir, installDir)) continue;
    try {
      chdir(dir);
      return dir;
    } catch {
      continue;
    }
  }
  return '';
}

module.exports = { isInside, workingFolderFor, leaveInstallFolder };
