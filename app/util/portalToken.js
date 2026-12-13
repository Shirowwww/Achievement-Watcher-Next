'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

/*
  The ScreenCast portal's restore token on Wayland: once the user picked a screen, the token lets the
  next recording start without asking again. gpu-screen-recorder reads and rewrites it itself; AW only
  chooses where it lives (beside options.ini) and drops it when the desktop no longer accepts it.
*/

const TOKEN_NAME = 'portal-restore-token';
// Where 3.12 kept it, before it moved beside the settings.
const LEGACY_NAME = '.aw-next-gsr-portal-token';
const MAX_TOKEN_BYTES = 4096;

function tokenPath(userData) {
  return path.join(userData, 'cfg', TOKEN_NAME);
}

// Only a small regular file of ours is ever removed, never a link or a folder someone put there.
function isOurTokenFile(file, { uid = typeof process.getuid === 'function' ? process.getuid() : null } = {}) {
  try {
    const stat = fs.lstatSync(file);
    return stat.isFile() && stat.nlink === 1 && stat.size < MAX_TOKEN_BYTES && (uid == null || stat.uid === uid);
  } catch {
    return false;
  }
}

/*
  The token file for this profile, its folder created so the recorder can write it. A token left at
  the old place is moved here once, so an update does not ask the user again.
*/
function prepare(userData, { home = os.homedir() } = {}) {
  const file = tokenPath(userData);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const legacy = path.join(home, LEGACY_NAME);
  if (!fs.existsSync(file) && isOurTokenFile(legacy)) {
    try {
      fs.copyFileSync(legacy, file);
      fs.chmodSync(file, 0o600);
      fs.rmSync(legacy, { force: true });
    } catch {
      /* the next start asks once more */
    }
  }
  return file;
}

// Drops a token the portal refused, so the next start asks once instead of failing on it again.
function forget(file, options) {
  if (!isOurTokenFile(file, options)) return false;
  try {
    fs.unlinkSync(file);
    return true;
  } catch {
    return false;
  }
}

module.exports = { tokenPath, prepare, forget, isOurTokenFile, TOKEN_NAME, LEGACY_NAME };
