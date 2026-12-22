'use strict';

/*
  What a game's `source` label means, in one table: the library badge and icon, the store that
  owns it, the console it splits under, the emulator platform presets, sounds and Exophase follow,
  and where its rarity may come from. One row per label a parser or the Watchdog emits; a platform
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
const UBISOFT = { family: 'ubisoft', icon: 'ubisoft.svg' };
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
  consoleCopy (read off a real console: nothing runs on this PC, so an info mark replaces the health dot).
*/
const SOURCE_ROWS = {
  'rpcs3 emulator': { ...PLAYSTATION, console: 'playstation-3', platform: 'rpcs3', emulatorData: true },
  [SOURCE_LABEL.PS3_RECOMP]: { ...PLAYSTATION, console: 'playstation-3', platform: 'rpcs3', emulatorData: true, recomp: true },
  'shadps4 emulator': { ...PLAYSTATION, console: 'playstation-4', platform: 'shadps4', emulatorData: true },
  // PC ports of PS4 games are the PS4 titles Exophase lists, under the PS4 emulator's platform.
  [SOURCE_LABEL.PS4_RECOMP]: { ...PLAYSTATION, console: 'playstation-4', platform: 'shadps4', emulatorData: true, recomp: true },
  'kytyps5 emulator': { ...PLAYSTATION, console: 'playstation-5', platform: 'kytyps5', emulatorData: true },
  [SOURCE_LABEL.PS5_RECOMP]: { ...PLAYSTATION, console: 'playstation-5', platform: 'kytyps5', emulatorData: true, recomp: true },
  'playstation network': { ...PLAYSTATION, rarity: 'cache-only', launchable: false },
  'xenia emulator': { ...XBOX_CONSOLE, console: 'xbox-360', platform: 'xenia', emulatorData: true },
  [SOURCE_LABEL.X360_RECOMP]: { ...XBOX_CONSOLE, console: 'xbox-360', platform: 'xenia', emulatorData: true, recomp: true },
  // A profile copied off a modded console: no PC executable, and nothing a reset may write back.
  'xbox 360 profile': { ...XBOX_CONSOLE, console: 'xbox-360', platform: 'xenia', emulatorData: true, launchable: false, consoleCopy: true },
  // TrophyNX on a modded Switch: read off its SD card, no PC executable, nothing a reset may write back.
  trophynx: { family: 'nintendo', icon: 'switch.svg', emulatorData: true, rarity: 'cache-only', launchable: false, consoleCopy: true },
  // Greeny, another achievement system on a modded Switch.
  greeny: { family: 'nintendo', icon: 'switch.svg', emulatorData: true, rarity: 'cache-only', launchable: false, consoleCopy: true },
  // A Switch emulator's save scored with TrophyNX's lists: AW starts no game in an emulator and resets no save.
  'switch emulator': { family: 'nintendo', icon: 'switch.svg', emulatorData: true, rarity: 'cache-only', launchable: false },
  xlivelessness: { ...XBOX_CONSOLE, emulatorData: true },
  // GFWL games on the xlive-steamworks bridge, read like XLiveLessNess ones (parser/xlln.js).
  'xlive-steamworks': { ...XBOX_CONSOLE, emulatorData: true },
  [SOURCE_LABEL.XBOX_PC.toLowerCase()]: { family: 'xbox', icon: 'xbox.svg', purchased: 'xbox', rarity: 'cache-only' },
  [SOURCE_LABEL.XBOX_360.toLowerCase()]: { ...XBOX_CONSOLE, console: 'xbox-360', purchased: 'xbox', rarity: 'cache-only', launchable: false },
  // Short spellings the Watchdog and older index entries carry; they only name the platform.
  rpcs3: { platform: 'rpcs3' },
  shadps4: { platform: 'shadps4' },
  kytyps5: { platform: 'kytyps5' },
  kyty: { platform: 'kytyps5' },
  xenia: { platform: 'xenia' },
  epic: { family: 'epic', icon: 'epic.svg', rarity: 'library-seeded' },
  'epic-official': { family: 'epic', icon: 'epic.svg', purchased: 'epic', rarity: 'cache-only' },
  gog: { family: 'gog', icon: 'gog.svg', rarity: 'library-seeded' },
  'gog galaxy': { family: 'gog', icon: 'gog.svg', purchased: 'gog', rarity: 'cache-only' },
  'gog-official': { rarity: 'cache-only' },
  'goldberg socialclub': { family: 'socialclub', icon: 'socialclub.svg' },
  // Razor1911's Rockstar releases (GTA IV Complete Edition): a Social Club crack, see socialclub.js.
  'razor1911 (rockstar)': { family: 'socialclub', icon: 'socialclub.svg' },
  [SOURCE_LABEL.ROCKSTAR.toLowerCase()]: { family: 'socialclub', icon: 'socialclub.svg', purchased: 'rockstar' },
  ea: { family: 'ea', icon: 'ea.svg', purchased: 'ea', rarity: 'cache-only' },
  'anadius (ea)': { family: 'ea', icon: 'ea.svg' },
  retroachievements: { family: 'retroachievements', icon: 'retroachievements.svg', rarity: 'cache-only', launchable: false },
  [SOURCE_LABEL.PC_PORT]: { family: 'pcport', icon: 'pcport.svg', emulatorData: true, recomp: true, ownRuntime: true },
  // RecompLauncher's own achievements: the ported console is on the game, as for a PC Port.
  [SOURCE_LABEL.RECOMP_LAUNCHER]: { family: 'pcport', icon: 'pcport.svg', emulatorData: true, rarity: 'cache-only', recomp: true, ownRuntime: true },
  'ubisoft connect': { ...UBISOFT, purchased: 'ubisoft', rarity: 'cache-only' },
  uplay: { ...UBISOFT, purchased: 'ubisoft', rarity: 'cache-only' },
  lumaplay: { ...UBISOFT, rarity: 'cache-only' },
  'rune uplay': { ...UBISOFT, rarity: 'cache-only' },
  ubisoft: { ...UBISOFT, rarity: 'library-seeded' },
  markerpatch: { ...STEAM, emulatorData: true, ownRuntime: true },
  madnesspatch: { ...STEAM, emulatorData: true, ownRuntime: true },
  protoachievements: { ...STEAM, emulatorData: true, ownRuntime: true },
  // A game whose companion program brings its own list (parser/companionList.js): its id exists on no store.
  [SOURCE_LABEL.COMPANION.toLowerCase()]: { ...STEAM, rarity: 'cache-only', ownRuntime: true },
  // GTA VI's Xbox build run by an unofficial PC runtime, with the Meritline mod: a port like the others.
  [SOURCE_LABEL.MERITLINE]: { ...XBOX_CONSOLE, emulatorData: true, ownRuntime: true, recomp: true },
  ...Object.fromEntries(
    [
      'achievement watcher : watchdog', 'ali213', 'catherine', 'codex', 'creamapi', 'empress', 'gbe fork', 'ff7 (2013)',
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
const portIconFile = (consoleName) => {
  const maker = portConsoleFamily(consoleName);
  if (maker === 'nintendo' && /switch/i.test(consoleName)) return SWITCH_ICON;
  return PORT_ICON_BY_MAKER[maker] || NEUTRAL_PORT_ICON;
};

// Every file of Source/ a badge may name directly, so the main process serves no other path.
const SOURCE_ICON_FILES = new Set([
  ...Object.values(PORT_ICON_BY_MAKER),
  SWITCH_ICON,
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
  isXboxAccountSource,
  isGreenLuma,
};
