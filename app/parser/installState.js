'use strict';

/*
  Source of truth for "is this game actually installed?" - drives the "show installed only" toggle.
  Dependency-free; the caller passes disk signals in. A game counts as installed when its source is
  always a real install, the caller proved it, or we have on-disk proof. gog/epic scan emulator save
  folders, so they always need on-disk proof.
*/

// Sources whose every entry is, by construction, a real on-disk install. steamAPI is deliberately
// absent: its scan lists owned games as well as installed ones, so install proof comes from the
// per-game Steam registry flag (passed as trustedInstalled by the caller).
// RetroAchievements is here because a ROM is out of reach: under "installed only" its games would
// otherwise vanish as a whole source. A PlayStation Network list, an Xbox 360 profile, a TrophyNX
// or Greeny card or a Switch emulator's save is a console game, for the same reason.
const TRUSTED_TYPES = new Set(['rpcs3', 'xenia', 'x360profile', 'trophynx', 'greeny', 'switchemu', 'socialclub', 'retroachievements', 'psnlibrary']);

function isInstalled({ dataType, hasResolvedExe, hasExeListExe, trustedInstalled } = {}) {
  const type = String(dataType || '').toLowerCase();

  if (TRUSTED_TYPES.has(type)) return true;
  if (trustedInstalled) return true;

  return !!hasResolvedExe || !!hasExeListExe;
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
