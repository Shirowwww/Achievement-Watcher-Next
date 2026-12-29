'use strict';

/*
  The scale every store row in Settings > Sources and in the first-run guide shows: None, Installed,
  Played, Owned, always in that order and in the same words. A source lists only the levels it can
  tell apart, each under the value it already stored, so no saved setting changes meaning:

  - Steam: no Played. Its widest level already reads Steam's local data and the account together.
  - Epic, EA: no Played. Neither leaves a trace of a game played and uninstalled.
  - Rockstar: no Owned, the account gives unlocks and never a list of games. Played is what this PC
    has a trace of and the account an unlock in.
  - Xbox: the account's title history is the games it played, so its account level is Played, and
    the consoles level adds the ones played on an Xbox. Installed is Windows-only (app.html).
  - PlayStation: the account's trophy lists are the games it played, and nothing is installed on a PC.
*/
const STORE_LEVELS = {
  legitSteam: [
    ['0', 'none'],
    ['1', 'installed'],
    ['2', 'owned'],
  ],
  ubisoftOfficial: [
    ['0', 'none'],
    ['1', 'installed'],
    ['2', 'played'],
    ['3', 'owned'],
  ],
  gogOfficial: [
    ['0', 'none'],
    ['1', 'installed'],
    ['2', 'played'],
    ['3', 'owned'],
  ],
  epicOfficial: [
    ['0', 'none'],
    ['1', 'installed'],
    ['2', 'owned'],
  ],
  ea: [
    ['0', 'none'],
    ['1', 'installed'],
    ['2', 'owned'],
  ],
  rockstarOfficial: [
    ['0', 'none'],
    ['1', 'installed'],
    ['2', 'played'],
  ],
  xboxPc: [
    ['0', 'none'],
    ['1', 'installed'],
    ['2', 'played'],
    ['3', 'playedConsoles'],
  ],
  psnLibrary: [
    ['false', 'none'],
    ['true', 'played'],
  ],
};

const ENGLISH = { none: 'None', installed: 'Installed', played: 'Played', owned: 'Owned', playedConsoles: 'Played + consoles' };

// The words for each level, from a locale's settings.source block (GOG's four, Xbox's consoles level).
function levelLabels(sourceText) {
  const shared = (sourceText && sourceText.gogOfficial && sourceText.gogOfficial.value) || {};
  const xbox = (sourceText && sourceText.xboxPc && sourceText.xboxPc.value) || {};
  return {
    none: shared.none || ENGLISH.none,
    installed: shared.installed || ENGLISH.installed,
    played: shared.played || ENGLISH.played,
    owned: shared.owned || ENGLISH.owned,
    playedConsoles: xbox.playedConsoles || ENGLISH.playedConsoles,
  };
}

/*
  Ubisoft was an on/off switch. On listed the Ubisoft app's games and, once an account was connected,
  the account's as well, which is Owned now; off stays off. A level read back from options.ini is a
  string. Anything unreadable falls back to Owned, the old default.
*/
function ubisoftLevel(value) {
  if (value === true || value === 'true') return 3;
  if (value === false || value === 'false') return 0;
  const level = Number(value);
  return value !== '' && value != null && Number.isInteger(level) && level >= 0 && level <= 3 ? level : 3;
}

module.exports = { ENGLISH, STORE_LEVELS, levelLabels, ubisoftLevel };
