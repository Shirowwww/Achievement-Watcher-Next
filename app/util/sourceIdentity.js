'use strict';

/*
  What a game's `source` label means, in one table: the library badge and icon, the store that
  owns it, the console it splits under, the emulator platform presets, sounds and Exophase follow,
  where its rarity may come from, its links, its Settings switch and whether an emulator fix applies. One row per label a parser or the Watchdog emits; a platform
  emitting two labels ('GOG Galaxy' and 'gog') has two rows, so each says exactly what it does.
  Loaded by the renderer, the main process and the Watchdog: it requires nothing.
*/

// Labels code branches on by name; every other label is only ever looked up in the table below.
const SOURCE_LABEL = Object.freeze({
  PS3_RECOMP: 'ps3 recomp',
  PS4_RECOMP: 'ps4 recomp',
  PS5_RECOMP: 'ps5 recomp',
  X360_RECOMP: 'xbox 360 recomp',
  PC_PORT: 'pc port',
  RECOMP_LAUNCHER: 'recomplauncher',
  MERITLINE: 'meritline',
  COMPANION: 'Companion list',
  // Exact case: the Xbox PC code compares it as written, the table below lowercases it.
  XBOX_PC: 'Xbox PC',
  // A console title of the Xbox account that keeps an Xbox 360 list.
  XBOX_360: 'Xbox 360',
  ROCKSTAR: 'Rockstar Games',
});

// Greeny's credit and its link, shown on the game page.
const GREENY_CREDIT = Object.freeze({ label: 'Achievements by Greeny', url: 'https://github.com/JhondyDario/Greeny' });

// A platform's badge and icon, shared by every label of it.
const PLAYSTATION = { family: 'playstation', icon: 'playstation.svg' };
const XBOX_CONSOLE = { family: 'xbox', icon: 'xbox.svg', brand: 'xbox' };
const XBOX_360_CONSOLE = { family: 'xbox', icon: 'xbox360.svg', brand: 'xbox360', console: 'xbox-360' };
const UBISOFT = { family: 'ubisoft', icon: 'ubisoft.svg', search: 'ubisoft' };
// Labels that legitimately end on the Steam badge: Steam via an emulator or a crack, plus placeholders.
const STEAM = { family: 'steam' };

/*
  Fields: family (library badge), icon (file under Source/), purchased (store that owns the copy),
  console (profile panel split), platform (emulator presets, sounds, Exophase, Sony's trophy API),
  emulatorData (artwork and rarity come from the emulator's own data, keyed on the game's appid),
  rarity ('cache-only': never asked of Steam; 'library-seeded': the Watchdog only reads the sidecar),
  brand (console logo on the header icon), launchable (false: an account list, no PC executable),
  recomp (a fan-made PC port of a console game: summed up under its own platform, not the console's),
  ownRuntime (unlocks come from the mod, port or runtime's own state file: no Steam emulator or crack is
  involved, so Game health never diagnoses or offers one),
  consoleCopy (read off a real console: nothing runs on this PC, so an info mark replaces the health dot),
  noEmulatorFix (never offered a first Steam emulator setup), settingsSwitch (the Settings switch that reads it),
  search (the store or wiki its games are searched on, gameLinks.js; 'wiki' is PCGamingWiki alone),
  compatibility (the emulator whose compatibility list is linked), idSpace (native ids that can equal a
  Steam appid, so a renamed title is kept under this name), hexTitleId (the appid is an Xbox 360 title id in hex),
  bootLog (the log the Watchdog sees a game start in, emulatorCurrent.js), baseline (prefix of the
  Watchdog's saved state in steam_cache/console, which a reset removes; '' is a bare appid).
*/
const SOURCE_ROWS = {
  'rpcs3 emulator': { ...PLAYSTATION, console: 'playstation-3', platform: 'rpcs3', emulatorData: true, noEmulatorFix: true, search: 'rpcs3', bootLog: 'RPCS3.log', baseline: 'rpcs3', settingsSwitch: 'rpcs3' },
  [SOURCE_LABEL.PS3_RECOMP]: { ...PLAYSTATION, console: 'playstation-3', platform: 'rpcs3', emulatorData: true, recomp: true, search: 'wiki', settingsSwitch: 'ps3recomp' },
  'shadps4 emulator': { ...PLAYSTATION, console: 'playstation-4', platform: 'shadps4', emulatorData: true, noEmulatorFix: true, search: 'wiki', compatibility: 'shadps4', bootLog: 'shad_log.txt', baseline: '', settingsSwitch: 'shadps4' },
  // PC ports of PS4 games are the PS4 titles Exophase lists, under the PS4 emulator's platform.
  [SOURCE_LABEL.PS4_RECOMP]: { ...PLAYSTATION, console: 'playstation-4', platform: 'shadps4', emulatorData: true, recomp: true, noEmulatorFix: true, search: 'wiki', settingsSwitch: 'ps4recomp' },
  'kytyps5 emulator': { ...PLAYSTATION, console: 'playstation-5', platform: 'kytyps5', emulatorData: true, noEmulatorFix: true, search: 'wiki', baseline: 'kytyps5', settingsSwitch: 'kytyps5' },
  [SOURCE_LABEL.PS5_RECOMP]: { ...PLAYSTATION, console: 'playstation-5', platform: 'kytyps5', emulatorData: true, recomp: true, search: 'wiki', settingsSwitch: 'ps5recomp' },
  'playstation network': { ...PLAYSTATION, rarity: 'cache-only', launchable: false, noEmulatorFix: true },
  'xenia emulator': { ...XBOX_360_CONSOLE, platform: 'xenia', emulatorData: true, noEmulatorFix: true, search: 'wiki', compatibility: 'xenia', bootLog: 'xenia.log', baseline: 'xenia', settingsSwitch: 'xenia', hexTitleId: true },
  [SOURCE_LABEL.X360_RECOMP]: { ...XBOX_360_CONSOLE, platform: 'xenia', emulatorData: true, recomp: true, noEmulatorFix: true, compatibility: 'xenia', baseline: 'x360recomp', settingsSwitch: 'x360recomp', hexTitleId: true },
  // A profile copied off a modded console: no PC executable, and nothing a reset may write back.
  'xbox 360 profile': { ...XBOX_360_CONSOLE, platform: 'xenia', emulatorData: true, launchable: false, consoleCopy: true, noEmulatorFix: true, idSpace: 'xbox', settingsSwitch: 'xenia' },
  // TrophyNX on a modded Switch: read off its SD card, no PC executable, nothing a reset may write back.
  trophynx: { family: 'nintendo', icon: 'switch.svg', emulatorData: true, rarity: 'cache-only', launchable: false, consoleCopy: true, settingsSwitch: 'trophynx' },
  // Greeny, another achievement system on a modded Switch.
  greeny: { family: 'nintendo', icon: 'switch.svg', emulatorData: true, rarity: 'cache-only', launchable: false, consoleCopy: true, settingsSwitch: 'trophynx' },
  // A Switch emulator's save scored with TrophyNX's lists: AW starts no game in an emulator and resets no save.
  'switch emulator': { family: 'nintendo', icon: 'switch.svg', emulatorData: true, rarity: 'cache-only', launchable: false, settingsSwitch: 'switchEmu' },
  xlivelessness: { ...XBOX_CONSOLE, emulatorData: true, baseline: 'xlln', settingsSwitch: 'xlln', hexTitleId: true },
  // GFWL games on the xlive-steamworks bridge, read like XLiveLessNess ones (parser/xlln.js).
  'xlive-steamworks': { ...XBOX_CONSOLE, emulatorData: true },
  [SOURCE_LABEL.XBOX_PC.toLowerCase()]: { family: 'xbox', icon: 'xbox.svg', purchased: 'xbox', rarity: 'cache-only', noEmulatorFix: true, idSpace: 'xbox' },
  [SOURCE_LABEL.XBOX_360.toLowerCase()]: { ...XBOX_360_CONSOLE, purchased: 'xbox', rarity: 'cache-only', launchable: false, noEmulatorFix: true, idSpace: 'xbox' },
  // Short spellings the Watchdog and older index entries carry; they only name the platform.
  rpcs3: { platform: 'rpcs3', noEmulatorFix: true, search: 'rpcs3' },
  shadps4: { platform: 'shadps4', noEmulatorFix: true, search: 'wiki', compatibility: 'shadps4' },
  kytyps5: { platform: 'kytyps5', noEmulatorFix: true, search: 'wiki' },
  kyty: { platform: 'kytyps5' },
  xenia: { platform: 'xenia', noEmulatorFix: true, search: 'wiki', compatibility: 'xenia', hexTitleId: true },
  epic: { family: 'epic', icon: 'epic.svg', rarity: 'library-seeded', noEmulatorFix: true, search: 'epic', settingsSwitch: 'epic' },
  'epic-official': { family: 'epic', icon: 'epic.svg', purchased: 'epic', rarity: 'cache-only', noEmulatorFix: true, search: 'epic', baseline: 'remedy-epic' },
  gog: { family: 'gog', icon: 'gog.svg', rarity: 'library-seeded', noEmulatorFix: true, search: 'gog', idSpace: 'gog', settingsSwitch: 'gog' },
  'gog galaxy': { family: 'gog', icon: 'gog.svg', purchased: 'gog', rarity: 'cache-only', noEmulatorFix: true, search: 'gog', idSpace: 'gog' },
  'gog-official': { rarity: 'cache-only', noEmulatorFix: true, search: 'gog' },
  'goldberg socialclub': { family: 'socialclub', icon: 'socialclub.svg', settingsSwitch: 'socialClub' },
  // Razor1911's Rockstar releases (GTA IV Complete Edition): a Social Club crack, see socialclub.js.
  'razor1911 (rockstar)': { family: 'socialclub', icon: 'socialclub.svg' },
  [SOURCE_LABEL.ROCKSTAR.toLowerCase()]: { family: 'socialclub', icon: 'socialclub.svg', purchased: 'rockstar' },
  ea: { family: 'ea', icon: 'ea.svg', purchased: 'ea', rarity: 'cache-only', noEmulatorFix: true, search: 'ea', idSpace: 'ea' },
  'anadius (ea)': { family: 'ea', icon: 'ea.svg' },
  retroachievements: { family: 'retroachievements', icon: 'retroachievements.svg', rarity: 'cache-only', launchable: false, idSpace: 'retroachievements' },
  [SOURCE_LABEL.PC_PORT]: { family: 'pcport', icon: 'pcport.svg', emulatorData: true, recomp: true, ownRuntime: true, settingsSwitch: 'markerpatch' },
  // RecompLauncher's own achievements: the ported console is on the game, as for a PC Port.
  [SOURCE_LABEL.RECOMP_LAUNCHER]: { family: 'pcport', icon: 'recomplauncher.svg', emulatorData: true, rarity: 'cache-only', recomp: true, ownRuntime: true, settingsSwitch: 'markerpatch' },
  'ubisoft connect': { ...UBISOFT, purchased: 'ubisoft', rarity: 'cache-only', noEmulatorFix: true },
  uplay: { ...UBISOFT, purchased: 'ubisoft', rarity: 'cache-only', noEmulatorFix: true },
  lumaplay: { ...UBISOFT, rarity: 'cache-only', settingsSwitch: 'lumaPlay' },
  'rune uplay': { ...UBISOFT, rarity: 'cache-only', settingsSwitch: 'runeUplay' },
  ubisoft: { ...UBISOFT, rarity: 'library-seeded', noEmulatorFix: true },
  // The Goldberg loaders of a Ubisoft game, whose appid is the Steam one: the Steam badge, the Ubisoft store.
  'uplay r2': { ...STEAM, noEmulatorFix: true, search: 'ubisoft' },
  'goldberg uplay': { ...STEAM, search: 'ubisoft' },
  // The MarkerPatch switch drives every game fix and PC port (settings.js), so they all count for it.
  markerpatch: { ...STEAM, emulatorData: true, ownRuntime: true, settingsSwitch: 'markerpatch' },
  madnesspatch: { ...STEAM, emulatorData: true, ownRuntime: true, settingsSwitch: 'markerpatch' },
  protoachievements: { ...STEAM, emulatorData: true, ownRuntime: true, settingsSwitch: 'markerpatch' },
  // A game whose companion program brings its own list (parser/companionList.js): its id exists on no store.
  [SOURCE_LABEL.COMPANION.toLowerCase()]: { ...STEAM, rarity: 'cache-only', ownRuntime: true },
  // GTA VI's Xbox build run by an unofficial PC runtime, with the Meritline mod: a port like the others.
  [SOURCE_LABEL.MERITLINE]: { ...XBOX_CONSOLE, emulatorData: true, ownRuntime: true, recomp: true, settingsSwitch: 'markerpatch' },
  'achievement watcher : watchdog': { ...STEAM, settingsSwitch: 'importCache' },
  ...Object.fromEntries(['reborn', '2020', '2024', '2025'].map((version) => [`greenluma ${version}`, { ...STEAM, settingsSwitch: 'greenLuma' }])),
  ...Object.fromEntries(
    [
      'ali213', 'catherine', 'codex', 'creamapi', 'empress', 'gbe fork', 'ff7 (2013)',
      'goldberg', 'goldberg steamemu', 'goldberg (empress)', 'greenluma', 'hoodlum', 'manual', 'onlinefix', 'razor1911',
      'reloaded - 3dm', 'rld!', 'rune', 'skidrow', 'smartsteamemu', 'steam', 'steam-emulator', 'steamfix', 'tenoke', 'unconfigured',
      'universelan',
    ].map((label) => [label, STEAM])
  ),
};

// The trophy service each console's lists live under in Sony's trophy API.
const TROPHY_SERVICE_BY_PLATFORM = { rpcs3: 'trophy', shadps4: 'trophy', kytyps5: 'trophy2' };

// The user's own Steam library is labelled "Steam (<account>)".
const STEAM_ACCOUNT_LABEL = /^steam \(/;

const NO_ROW = Object.freeze({});

function rowOf(label) {
  const key = String(label == null ? '' : label).trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(SOURCE_ROWS, key) ? SOURCE_ROWS[key] : NO_ROW;
}

function isClassifiedSource(label) {
  return rowOf(label) !== NO_ROW;
}

// The library badge kind, or '' for the Steam badge (a Steam emulator, or a label nobody listed).
function libraryBadgeOf(label) {
  const family = rowOf(label).family || '';
  return family === 'steam' ? '' : family;
}

/*
  The text of a Nintendo badge: TrophyNX or Greeny for a console app, else the emulators holding the game's
  saves ("Ryujinx / Eden"), or '' when none is named so the caller says "Switch emulator".
*/
function nintendoBadgeText(label, emulatorNames) {
  if (rowOf(label) === SOURCE_ROWS.greeny) return 'Greeny';
  if (rowOf(label) !== SOURCE_ROWS['switch emulator']) return 'TrophyNX';
  const names = Array.isArray(emulatorNames) ? emulatorNames.filter((name) => typeof name === 'string' && name.trim()) : [];
  return names.join(' / ');
}

// The icon file under Source/, or '' for the default Steam one.
function sourceIconFile(label) {
  return rowOf(label).icon || '';
}

// The store a copy with this label was bought on, or '' when the label says nothing about owning it.
function purchasedPlatformOf(label) {
  if (STEAM_ACCOUNT_LABEL.test(String(label || '').trim().toLowerCase())) return 'steam';
  return rowOf(label).purchased || '';
}

// The maker of the console a port names ('Nintendo 64', 'PlayStation 4', 'Dreamcast'), or ''.
const PORT_MAKERS = [
  ['playstation', /playstation|\bps[1-5x]\b|\bpsp\b|\bvita\b/],
  ['xbox', /xbox/],
  ['nintendo', /nintendo|\bn64\b|\bs?nes\b|famicom|game ?boy|\bgb[ac]?\b|gamecube|\bwii\b|switch|\b3?ds\b/],
  ['sega', /\bsega\b|dreamcast|saturn|genesis|mega ?drive|master system|game gear/],
];
function portConsoleFamily(consoleName) {
  const name = String(consoleName || '').toLowerCase();
  const found = PORT_MAKERS.find(([, pattern]) => pattern.test(name));
  return found ? found[0] : '';
}

// A port's badge is the logo of the console it came from; one of unknown origin gets a neutral PC.
const PORT_ICON_BY_MAKER = { playstation: 'playstation.svg', xbox: 'xbox.svg', nintendo: 'pcport.svg', sega: 'sega.svg' };
const NEUTRAL_PORT_ICON = 'ports.svg';
// The Switch has its own logo; every other Nintendo console wears the maker's.
const SWITCH_ICON = 'switch.svg';
const XBOX_360_ICON = 'xbox360.svg';
const portIconFile = (consoleName) => {
  const maker = portConsoleFamily(consoleName);
  if (maker === 'nintendo' && /switch/i.test(consoleName)) return SWITCH_ICON;
  if (maker === 'xbox' && /360/.test(consoleName)) return XBOX_360_ICON;
  return PORT_ICON_BY_MAKER[maker] || NEUTRAL_PORT_ICON;
};

// Every file of Source/ a badge may name directly, so the main process serves no other path.
const SOURCE_ICON_FILES = new Set([
  ...Object.values(PORT_ICON_BY_MAKER),
  SWITCH_ICON,
  XBOX_360_ICON,
  NEUTRAL_PORT_ICON,
]);
const isSourceIconFile = (name) => SOURCE_ICON_FILES.has(String(name || ''));

const consoleGroupOf = (label) => rowOf(label).console || '';
const emulatorPlatformOf = (label) => rowOf(label).platform || null;
const trophyServiceOf = (label) => TROPHY_SERVICE_BY_PLATFORM[rowOf(label).platform] || '';
const readsEmulatorData = (label) => rowOf(label).emulatorData === true;
const rarityPolicyOf = (label) => rowOf(label).rarity || '';
const consoleBrandOf = (label) => rowOf(label).brand || '';
const isLaunchable = (label) => rowOf(label).launchable !== false;
// An account-only game still starts from the executable the user set for it (a PC port of a ROM).
const canLaunchGame = (label, configuredExe) => isLaunchable(label) || !!configuredExe;
const isRecompSource = (label) => rowOf(label).recomp === true;
const hasOwnRuntime = (label) => rowOf(label).ownRuntime === true;
const isConsoleCopy = (label) => rowOf(label).consoleCopy === true;
const takesNoEmulatorFix = (label) => rowOf(label).noEmulatorFix === true;
const searchSiteOf = (label) => rowOf(label).search || '';
const compatibilityListOf = (label) => rowOf(label).compatibility || '';
const idSpaceOf = (label) => rowOf(label).idSpace || '';
const hasHexTitleId = (label) => rowOf(label).hexTitleId === true;
const bootLogOf = (label) => rowOf(label).bootLog || '';
// Null when no watcher keeps one: '' is a real prefix.
const baselinePrefixOf = (label) => rowOf(label).baseline ?? null;
const BASELINE_PREFIXES = Object.values(SOURCE_ROWS).map((row) => row.baseline).filter((prefix) => prefix !== undefined);
// The labels, in lower case, of the games a Settings switch brings in.
const labelsOfSwitch = (key) => Object.keys(SOURCE_ROWS).filter((label) => SOURCE_ROWS[label].settingsSwitch === key);
// The labels of a library imported from the Xbox account, whose rates sit on the schema entries.
const isXboxAccountSource = (label) => label === SOURCE_LABEL.XBOX_PC || label === SOURCE_LABEL.XBOX_360;
// "GreenLuma Reborn", "GreenLuma 2025"...: the real Steam client runs the game, with its original files.
const isGreenLuma = (label) => /^greenluma\b/i.test(String(label || '').trim());

module.exports = {
  SOURCE_LABEL,
  GREENY_CREDIT,
  isClassifiedSource,
  libraryBadgeOf,
  nintendoBadgeText,
  sourceIconFile,
  portConsoleFamily,
  portIconFile,
  isSourceIconFile,
  NEUTRAL_PORT_ICON,
  purchasedPlatformOf,
  consoleGroupOf,
  emulatorPlatformOf,
  trophyServiceOf,
  readsEmulatorData,
  rarityPolicyOf,
  consoleBrandOf,
  isLaunchable,
  canLaunchGame,
  isRecompSource,
  hasOwnRuntime,
  isConsoleCopy,
  takesNoEmulatorFix,
  searchSiteOf,
  compatibilityListOf,
  idSpaceOf,
  hasHexTitleId,
  bootLogOf,
  baselinePrefixOf,
  BASELINE_PREFIXES,
  labelsOfSwitch,
  isXboxAccountSource,
  isGreenLuma,
};
