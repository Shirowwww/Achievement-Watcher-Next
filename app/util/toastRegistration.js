'use strict';

/*
  An unpackaged app can raise toasts under its own id without a Start menu shortcut once
  HKCU\Software\Classes\AppUserModelId\<aumid> holds DisplayName and IconUri (Microsoft's
  "send a local toast from other unpackaged apps" guide; the Windows Community Toolkit writes the
  same HKCU key). No Microsoft page states a minimum build; the Toolkit relies on it on Windows 10.
*/
const AUMID_KEY_ROOT = 'Software\\Classes\\AppUserModelId';

// Same rule Windows applies to an AppUserModelID, plus no path separator, so the id cannot climb
// out of the AppUserModelId key.
function isSafeAumid(aumid) {
  return typeof aumid === 'string' && aumid.length > 0 && aumid.length <= 128 && !/[\s\\/]/.test(aumid);
}

function registrationKey(aumid) {
  return `${AUMID_KEY_ROOT}\\${aumid}`;
}

/**
 * Write the toast identity, or refresh the values that changed (a portable copy that moved).
 * @returns {'skipped'|'unchanged'|'written'}
 */
function ensureToastRegistration({ aumid, displayName, iconPath, platform = process.platform, reg = require('./reg.js') }) {
  if (platform !== 'win32' || !isSafeAumid(aumid) || !displayName || !iconPath) return 'skipped';
  const key = registrationKey(aumid);
  const wanted = { DisplayName: displayName, IconUri: iconPath };
  const stale = Object.keys(wanted).filter((name) => reg.readRegistryString('HKCU', key, name) !== wanted[name]);
  for (const name of stale) reg.writeRegistryString('HKCU', key, name, wanted[name]);
  return stale.length > 0 ? 'written' : 'unchanged';
}

module.exports = { AUMID_KEY_ROOT, registrationKey, ensureToastRegistration };
