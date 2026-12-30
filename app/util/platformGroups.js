'use strict';

/*
  The platform a game is summed up under, in the stats panel and the library's platform filter. It
  takes the `kind` of the tile badge (sourcePresentationFor), so a game is never counted under a
  platform its own badge disagrees with. Labels are store names, proper nouns left untranslated.
*/
const sourceIdentity = require('./sourceIdentity.js');

const PLATFORMS = {
  steam: { label: 'Steam', img: 'Steam' },
  gog: { label: 'GOG', img: 'gog' },
  epic: { label: 'Epic Games', img: 'epic' },
  ubisoft: { label: 'Ubisoft Connect', img: 'ubisoft' },
  ea: { label: 'EA', img: 'ea' },
  socialclub: { label: 'Social Club', img: 'Goldberg SocialClub' },
  playstation: { label: 'PlayStation', img: 'RPCS3 Emulator' },
  'playstation-3': { label: 'PlayStation 3', img: 'RPCS3 Emulator' },
  'playstation-4': { label: 'PlayStation 4', img: 'ShadPS4 Emulator' },
  'playstation-5': { label: 'PlayStation 5', img: 'KytyPS5 Emulator' },
  xbox: { label: 'Xbox', img: 'Xenia Emulator' },
  'xbox-360': { label: 'Xbox 360', img: 'Xenia Emulator' },
  retroachievements: { label: 'RetroAchievements', img: 'RetroAchievements' },
  // Ports of many consoles: a neutral PC, never one console's logo.
  recomp: { label: 'Recompiled ports (recomp)', img: sourceIdentity.NEUTRAL_PORT_ICON },
  pc: { label: 'PC', img: 'Unconfigured' },
  // Every Nintendo console, from the NES to the Switch: one maker, one logo.
  nintendo: { label: 'Nintendo', img: 'pcport.svg' },
  recomplauncher: { label: 'RecompLauncher', img: 'RecompLauncher' },
  other: { label: 'Other', img: 'Unconfigured' },
};

// The platforms a game can be given by hand: PC, its stores and RecompLauncher, then the consoles.
const PLATFORM_CHOICES = Object.freeze(['pc', 'steam', 'gog', 'epic', 'ubisoft', 'ea', 'socialclub', 'recomplauncher', 'xbox', 'playstation', 'nintendo', 'other']);
// Earlier spellings a saved pick may still carry.
const LEGACY_CHOICES = { 'nintendo-switch': 'nintendo' };
const isPlatformChoice = (key) => PLATFORM_CHOICES.includes(key);
const normalizePlatformChoice = (key) => (isPlatformChoice(key) ? key : LEGACY_CHOICES[key] || '');

// A game added by hand as a console game wears that console's logo, as a picked platform does.
const MANUAL_CONSOLES = new Set(['playstation', 'xbox', 'nintendo']);
function platformChoiceOf(game, override) {
  const picked = normalizePlatformChoice(override);
  if (picked) return picked;
  if (game && game.manual && MANUAL_CONSOLES.has(game.system)) return game.system;
  // A known port (parser/knownPorts.js) names the console its game came from.
  const portFamily = game && game.knownPort ? sourceIdentity.portConsoleFamily(game.platform) : '';
  if (MANUAL_CONSOLES.has(portFamily)) return portFamily;
  // No source names a store, but the files on the disk are GOG's (gogUniverseLan.isGogCopy).
  return game && game.gogCopy && !game.system ? 'gog' : '';
}

/*
  The logo that replaces the one of the game's source, '' to keep it: the platform picked by hand, else
  RecompLauncher's for whatever it installed, else the console or the store platformChoiceOf names.
*/
function platformLogoOf(game, override) {
  const byHand = normalizePlatformChoice(override) || (game && game.manual && MANUAL_CONSOLES.has(game.system) ? game.system : '');
  const fromLauncher = game && (game.recompLauncher || String(game.source || '').toLowerCase() === sourceIdentity.SOURCE_LABEL.RECOMP_LAUNCHER);
  return platformImgOf(byHand || (fromLauncher ? 'recomplauncher' : platformChoiceOf(game, '')));
}

// Not store names: labels the app translates, in the user's language.
const LABEL_KEYS = { recomp: 'settings.source.groupRecomp', nintendo: 'dialogs.platform-nintendo', other: 'dialogs.manual-game-platform-other' };

// A tile with no achievements has a badge kind of its own; it still belongs to its platform.
const SAME_PLATFORM = { 'steam-owned': 'steam', empty: 'pc', 'ubisoft-empty': 'ubisoft', 'playstation-empty': 'playstation', 'xbox-empty': 'xbox', pcport: 'recomp' };

// A console family splits by console when the source names one of that family.
function consoleOf(family, source) {
  const named = sourceIdentity.consoleGroupOf(source);
  return named.startsWith(`${family}-`) ? named : family;
}

// `localeText(path)` translates a label that is not a proper noun; without it the English stays.
// `override`, the platform picked for the game (platformChoiceOf), wins over what the source says.
function platformGroupOf(kind, source, { localeText, override } = {}) {
  const picked = normalizePlatformChoice(override);
  if (picked) return groupOf(picked === 'playstation' || picked === 'xbox' ? consoleOf(picked, source) : picked, localeText);
  let key = SAME_PLATFORM[kind] || String(kind || '');
  // A recompilation keeps its console badge, but sits with the other ports rather than the emulators.
  if (kind !== 'steam-owned' && sourceIdentity.isRecompSource(source)) key = 'recomp';
  // A console family splits by console when the source names one; a manual entry stays generic.
  if (key === 'playstation' || key === 'xbox') key = sourceIdentity.consoleGroupOf(source) || key;
  // Anything else is the default badge, Steam via an emulator: one key per label, or the filter
  // lists the same name twice.
  if (!PLATFORMS[key]) key = 'steam';
  return groupOf(key, localeText);
}

function groupOf(key, localeText) {
  const translated = LABEL_KEYS[key] && typeof localeText === 'function' ? localeText(LABEL_KEYS[key]) : '';
  return { key, label: translated || PLATFORMS[key].label, img: PLATFORMS[key].img };
}

const platformImgOf = (key) => (PLATFORMS[key] ? PLATFORMS[key].img : '');

module.exports = { MANUAL_CONSOLES, PLATFORM_CHOICES, isPlatformChoice, normalizePlatformChoice, platformChoiceOf, platformGroupOf, platformImgOf, platformLogoOf };
