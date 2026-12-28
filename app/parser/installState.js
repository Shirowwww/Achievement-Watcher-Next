'use strict';

/*
  Source of truth for "is this game actually installed?" - drives the "show installed only" toggle.
  Dependency-free; the caller passes disk signals in. A game counts as installed when its source is
  always a real install, the caller proved it, or we have on-disk proof. gog/epic scan emulator save
  folders, so they always need on-disk proof.
*/

// `alwaysInstalled` is the record type's own flag (SOURCE_READERS in achievements.js).
function isInstalled({ alwaysInstalled = false, hasResolvedExe, hasExeListExe, trustedInstalled } = {}) {
  return !!(alwaysInstalled || trustedInstalled || hasResolvedExe || hasExeListExe);
}

/*
  The games cfg/exeList.db proves installed: an exe set for them that is on disk now. A picked exe
  stays in the list while its drive is away, so presence is checked here, never assumed.
*/
function appidsWithLaunchExe(entries, { exists, isNonGameExe = () => false }) {
  const live = (Array.isArray(entries) ? entries : []).filter((e) => e && e.exe && !isNonGameExe(e.exe) && exists(e.exe));
  return new Set(live.map((e) => String(e.appid)));
}

module.exports = { isInstalled, appidsWithLaunchExe };
