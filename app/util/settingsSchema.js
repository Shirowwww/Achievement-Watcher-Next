'use strict';

/*
  Every key of options.ini, once: what a fresh profile starts with and how a stored value is read.
  settings.js derives its defaults and its clean-up from this table, so a new setting is one line
  here. INI values come back as strings (only booleans are typed), hence the readers taking both.
*/

const os = require('os');
const path = require('path');
const uiLanguages = require('../locale/uiLanguages.js');
const machineTranslation = require('./machineTranslation.js');
const controllerLabels = require('./controllerLabels.js');
const themeLayers = require('./themeLayers.js');
const libraryLayout = require('./libraryLayout.js');
const libraryChrome = require('./libraryChrome.js');
const libraryFilter = require('./libraryFilter.js');
const platinumScope = require('./platinumScope.js');
const { isSteamId64 } = require('./steamId64.js');
const notificationPlacement = require('./notificationPlacement.js');
const rarityTiers = require('./rarityTiers.js');
const achievementTags = require('./achievementTags.js');
const { canBeShortcut } = require('./hotkeyAccelerator.js');
const expandOptions = require('./notificationExpandOptions.js');
const notificationRoute = require('./notificationRoute.js');
const deckyToast = require('./deckyToast.js');
const notificationSounds = require('./notificationSounds.js');
const playtimeText = require('./playtimeText.js');
const clipProfile = require('./clipProfile.js');
const padVibration = require('./padVibration.js');
const captureRules = require('./captureRules.js');
const { PLAYTIME_PRESET_KEYS } = require('./notificationPreset.js');
const { ubisoftLevel } = require('./sourceLevels.js');

const PROGRESS_STEPS = [0, 10, 25, 50];
// Pause and enlarge a popup (off by default); the controller combo is notificationExpandBinding.
const DEFAULT_EXPAND_HOTKEY = 'Alt+P';
// The first default, which Steam's overlay already holds. A recorded one is saved as "Shift + Tab".
const OLD_EXPAND_HOTKEY = 'Shift+Tab';
const DEFAULT_HOTKEY = 'Ctrl+Shift+K';
// The old buggy default of the same shortcut.
const OLD_HOTKEY = 'Ctrl+Shift+O';
const DEFAULT_INTERACT_HOTKEY = 'Ctrl+Alt+Shift+C';
const DEFAULT_KEYBOARD_HOTKEY = 'Ctrl+Alt+Shift+F';
const DEFAULT_CONTROLLER_BINDINGS = Object.freeze({
  toggleBinding: 'BACK+START+LEFT_SHOULDER',
  uiModeBinding: 'LEFT_SHOULDER+X',
  controlModeBinding: 'LEFT_SHOULDER+RIGHT_SHOULDER',
  notificationExpandBinding: 'GUIDE+B',
  // '' until the user picks one: showing the window takes the game's focus.
  windowBinding: '',
});
const UPLAY_LANGUAGES = [
  'auto', 'en-US', 'fr-FR', 'de-DE', 'es-ES', 'es-MX', 'it-IT', 'pt-BR', 'pt-PT', 'pl-PL',
  'ru-RU', 'ja-JP', 'zh-CN', 'zh-TW', 'ko-KR', 'th-TH',
];

// A field: `initial` is a fresh profile's value, `read(stored, section, options)` the one in use.
const field = (initial, read) => ({ initial, read });
const flag = (initial) => field(initial, (value) => (typeof value === 'boolean' ? value : initial));
const text = (initial = '') => field(initial, (value) => (typeof value === 'string' ? value : initial));
const choice = (allowed, initial) => field(initial, (value) => (allowed.includes(value) ? value : initial));
const cleaned = (clean) => field(clean(undefined), clean);
const time = () => field(0, (value) => (Number.isFinite(value) ? value : Number(value) || 0));
const shortcut = (initial, retired) => field(initial, (value) => (typeof value === 'string' && value !== retired && canBeShortcut(value) ? value : initial));
const number = (initial) => field(initial, (value) => (isNaN(value) ? initial : value));
/*
  A source that lists nothing (0), installed games (1), played or owned ones (2), a whole account (3).
  Each was an on/off switch before it could tell those apart; on listed everything it knew, which is 2.
*/
const level = (highest, initial) =>
  field(initial, (value) => {
    if (typeof value === 'boolean') return value ? 2 : 0;
    for (let known = 0; known <= highest; known++) if (value == known) return value;
    return initial;
  });

function binding(name, allowedButtons) {
  const initial = DEFAULT_CONTROLLER_BINDINGS[name];
  return field(initial, (value) => {
    const parsed = controllerLabels.normalizeControllerBinding(value, { allowSingle: true, maxButtons: 3, allowedButtons });
    const known = String(value || '')
      .split('+')
      .filter(Boolean)
      .every((part) => allowedButtons.includes(controllerLabels.normalizeButtonName(part)));
    return known && parsed && parsed.length ? parsed.join('+') : initial;
  });
}

const each = (keys, make) => Object.fromEntries(keys.map((key) => [key, make(key)]));

// The UI language closest to the system's, 'english' when none fits. Node has `navigator` too.
function systemLanguage() {
  try {
    return uiLanguages.bestForLocale(navigator.language || navigator.userLanguage || 'en').api;
  } catch {
    return 'english';
  }
}

// Built-in ids, 'custom', 'user:<name>' or 'pack:<name>'. Not checked on disk: this runs on every load
// and the theme layer already falls back safely.
const isTheme = (value) =>
  typeof value === 'string' && (Object.keys(themeLayers.BUILTIN_COLORS).includes(value) || value === 'custom' || /^(user|pack):.+$/i.test(value));

const FIELDS = {
  general: {
    username: {
      get initial() {
        return os.userInfo().username || 'User';
      },
      read: (value, general, options) =>
        // A profile from before the sections keeps its name at the top of the file.
        typeof value === 'string' || typeof options.username === 'string' ? value : options.username || value || os.userInfo().username || 'User',
    },
    skippedVersion: text('none'),
    // Postpone stores version + deadline, so it expires on its own and never hides a newer release.
    updatePostponedVersion: text(),
    updatePostponedUntil: time(),
    // When the update window last offered a nightly: it opens once a day at most on that channel.
    nightlyOfferedAt: time(),
    autoUpdate: flag(false),
    // The version whose automatic install failed: it is offered instead (util/updateGate.js).
    autoUpdateFailed: text(),
    // The last stable version What's new was shown for ('' until the first start records one), and
    // whether a newer one opens it on its own (util/whatsNew.js).
    whatsNewSeen: text(),
    whatsNewAfterUpdate: flag(true),
    // '' until chosen: the copy then follows the channel it was built for (util/updateChannel.js).
    updateChannel: choice(['stable', 'nightly'], ''),
    // A file without the key is an upgraded profile: only a fresh one starts the first-run guide.
    onboardingCompleted: field(false, (value) => (typeof value === 'boolean' ? value : true)),
    // UI scope only (util/interfaceMode.js). Upgraded profiles keep every tab; '' forces the choice.
    interfaceMode: field('', (value, general) => {
      if (value === 'simple' || value === 'advanced') return value;
      return general.onboardingCompleted === true ? 'advanced' : '';
    }),
    startWithWindows: flag(true),
    disableHardwareAccel: flag(false),
    closeToTray: flag(true),
    minimizeToTrayOnPlay: flag(false),
    keepWindowInMemory: flag(false),
    // Every action of that menu still asks for confirmation.
    uninstallContextMenu: flag(true),
    theme: field('default', (value) => (isTheme(value) ? value : 'default')),
    squareCorners: flag(false),
    // Shows or hides the main window from anywhere; '' (none) until recorded.
    windowHotkey: shortcut(''),
  },
  overlay: {
    hotkey: shortcut(DEFAULT_HOTKEY, OLD_HOTKEY),
    // While the overlay is open: one shortcut lets clicks through to the game, one gives it the keyboard.
    interactHotkey: shortcut(DEFAULT_INTERACT_HOTKEY),
    keyboardHotkey: shortcut(DEFAULT_KEYBOARD_HOTKEY),
    notificationExpand: flag(false),
    notificationExpandHotkey: shortcut(DEFAULT_EXPAND_HOTKEY, OLD_EXPAND_HOTKEY),
    // A saved name that no longer matches a preset is kept: resolvePresetFolder() remaps it.
    notificationPreset: text('AW Next'),
    // '' paints an emulator's popups, or the playtime ones, with the preset above.
    ...each(
      ['notificationPresetXenia', 'notificationPresetRpcs3', 'notificationPresetShadps4', 'notificationPresetKytyps5', 'notificationPresetPlaytime'],
      () => text()
    ),
    ...each(Object.values(PLAYTIME_PRESET_KEYS), () => text()),
    notificationPosition: text('center-bottom'),
    notificationScale: field(1, (value) => (Number(value) > 0 && Number.isFinite(Number(value)) ? Number(value) : 1)),
    // Percent.
    notificationOpacity: field(100, (value) => {
      const opacity = Number(value);
      return Number.isInteger(opacity) && opacity >= 30 && opacity <= 100 ? opacity : 100;
    }),
    // Counter progress popups: '' follows the unlock placement.
    notificationProgressPosition: cleaned(notificationPlacement.normalizeProgressPosition),
    notificationProgressScale: cleaned(notificationPlacement.normalizeProgressScale),
    // Pixels between an edge-anchored card and the screen edge.
    notificationEdgeGap: cleaned(notificationPlacement.normalizeEdgeGap),
    // One JSON value keyed by preset name ('' = every preset follows the general placement).
    notificationPresetPlacement: cleaned(notificationPlacement.normalizePresetPlacements),
    notificationSound: text(),
    // '' follows the main sound.
    ...each([...Object.values(notificationSounds.TIER_SOUND_KEYS), ...Object.values(notificationSounds.EMULATOR_SOUND_KEYS)], () => text()),
    randomSound: flag(false),
    // Percent. Overlay audio can go above 100; the PowerShell player of toast sounds stops there.
    notificationVolume: field(100, (value) => (Number.isFinite(Number(value)) ? Math.max(0, Math.min(200, Number(value))) : 100)),
    // 'auto' (the preset closes itself) or a number of seconds.
    notificationDuration: field('auto', (value) => (Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : 'auto')),
    // '' plays at the main volume.
    ...each(notificationSounds.PROFILE_VOLUME_KEYS, () => cleaned(notificationSounds.normalizeProfileVolume)),
  },
  achievement: {
    lang: {
      get initial() {
        return systemLanguage();
      },
      read: (value) => (uiLanguages.has(value) ? value : systemLanguage()),
    },
    libraryLayout: field('default', (value, achievement) => libraryLayout.normalize(value, achievement.thumbnailPortrait === true)),
    // Kept in step for the cover paths shared with older configs.
    thumbnailPortrait: field(false, (value, achievement) => libraryLayout.isPortrait(achievement.libraryLayout)),
    libraryTileScale: cleaned(libraryChrome.normalizeTileScale),
    libraryTileWidth: cleaned(libraryChrome.normalizeTileStretch),
    libraryTileHeight: cleaned(libraryChrome.normalizeTileStretch),
    libraryDensity: cleaned(libraryChrome.normalizeDensity),
    ...Object.fromEntries(libraryChrome.TOGGLES.map((toggle) => [toggle.key, flag(toggle.shownByDefault !== false)])),
    // false, true (Normal), 'subtle' or 'strong'; anything else is Normal.
    ...Object.fromEntries(
      libraryChrome.EFFECTS.map((effect) => [effect.key, cleaned((value) => libraryChrome.effectFromSelect(libraryChrome.effectToSelect(value)))])
    ),
    libraryCoverIcons: cleaned(libraryChrome.normalizeCoverIcons),
    libraryPlaytimeUnits: cleaned(libraryChrome.normalizePlaytimeUnits),
    // Off, a game opens straight on its achievements list, as before the game page existed (#183).
    libraryGamePage: flag(true),
    libraryPerfectGlow: cleaned(libraryFilter.normalizePerfectMode),
    profileCompact: flag(false),
    // Off, the picture is drawn without its ring and shadow, for a transparent one.
    profileAvatarFrame: flag(true),
    // The header's game count includes games without achievements (#292).
    profileCountAllGames: flag(false),
    showUnlockRate: flag(true),
    showCollectionPath: flag(true),
    showHidden: flag(false),
    mergeDuplicate: flag(true),
    timeMergeRecentFirst: flag(false),
    hideZero: flag(false),
    // Steam's own title in the achievement language instead of the English one.
    localizedGameTitles: flag(true),
    showTrophies: flag(true),
    showLevel: flag(false),
    // 'rare' tiers only the rarest unlocks, 'trophy' grades every achievement.
    rarityMode: cleaned(rarityTiers.normalizeMode),
    achievementTags: cleaned(achievementTags.normalizeShow),
    goldbergDownloadIcons: flag(false),
    // Skips the periodic steam_cache self-repair, for a hand-curated cache.
    disableAutoRefresh: flag(false),
  },
  achievement_source: {
    legitSteam: field(0, (value) => ([0, 1, 2].some((known) => value == known) ? value : 0)),
    // Off: each adds hundreds of games that resolve their schema and artwork the first time.
    steamAccountOwned: flag(false),
    steamAccountFamily: flag(false),
    // Steam library folders whose games stay out of the list. A single ini value reads back as a string.
    steamHiddenLibraries: cleaned((value) =>
      (Array.isArray(value) ? value : typeof value === 'string' ? [value] : []).map((dir) => String(dir).trim()).filter(Boolean)
    ),
    ...each(['steamEmu', 'socialClub', 'greenLuma', 'rpcs3', 'shadps4', 'kytyps5', 'ps4recomp', 'ps3recomp', 'ps5recomp'], () => flag(true)),
    // The Xenia switch used to cover it, so a profile from before the split keeps that answer.
    x360recomp: field(true, (value, source) => (typeof value === 'boolean' ? value : source.xenia !== false)),
    ...each(
      ['xenia', 'trophynx', 'switchEmu', 'xlln', 'retroAchievements', 'psnLibrary', 'pocketpsn', 'markerpatch', 'madnesspatch', 'pcports', 'lumaPlay'],
      () => flag(true)
    ),
    // RUNE's Ubisoft emulator followed the LumaPlay switch until it got its own.
    runeUplay: field(true, (value, source) => (typeof value === 'boolean' ? value : source.lumaPlay)),
    gog: flag(true),
    gogOfficial: level(3, 2),
    ubisoftOfficial: field(3, ubisoftLevel),
    epic: flag(true),
    epicOfficial: level(2, 2),
    ea: level(2, 2),
    rockstarOfficial: level(2, 2),
    xboxPc: field(2, (value) => {
      const read = level(3, 2).read(value);
      // Installed means the Xbox app's games on this PC, which only Windows has.
      return process.platform !== 'win32' && read == 1 ? 2 : read;
    }),
    importCache: flag(true),
  },
  emulator: {
    // Off: AW never touches game files unprompted. The key was in General for a short while.
    autoApplyNewGames: field(false, (value, emulator, options) =>
      typeof value === 'boolean' ? value : typeof options.achievement.autoApplyNewGames === 'boolean' ? options.achievement.autoApplyNewGames : false
    ),
    // The DLL swap is the only mode left (ColdClient was removed).
    mode: field('regular', () => 'regular'),
    // Both rewrite files the user may curate by hand, so each is opt-in even with automatic repair on.
    manageDlc: flag(false),
    stampIdentity: flag(false),
    steamlessAutoUnpack: flag(false),
    steamlessExperimental: flag(false),
    // Off: it downloads and overwrites game files.
    autoApplyCrackFix: flag(false),
    // Whether the antivirus notice for automatic repair has been given.
    autoApplyNotice: flag(false),
    // 'repair' rewrites what the emulator reads, 'runtime' re-applies the whole setup (util/autoFixPlan.js).
    // A stored value nobody recognises must never be the one that swaps dlls.
    autoApplyMode: choice(['repair', 'runtime'], 'repair'),
    steamSettingsMode: choice(['simple', 'advanced'], 'simple'),
    // Unused since ColdClient went, kept so saved configs round-trip.
    createLaunchBat: flag(true),
    // SteamAutoCrack's ownership-check bypass, for games that check the original DLL again after the swap.
    apiCheckBypass: flag(false),
    checkUpdates: flag(true),
    login: choice(['anonymous', 'steam'], 'anonymous'),
    loginAccountName: text(),
    // GBE identity (#123), written into every game a fix touches: a wrong ID or a relative folder reads as empty.
    accountName: field('', (value) => (typeof value === 'string' ? value.trim() : '')),
    accountSteamId: field('', (value) => (typeof value === 'string' && isSteamId64(value.trim()) ? value.trim() : '')),
    savePath: field('', (value) => (typeof value === 'string' && path.isAbsolute(value.trim()) ? value.trim() : '')),
    // AES-encrypted on disk (settings.js).
    loginPassword: text(),
    steamId: text(),
    uplayUsername: text(),
    // 'auto' follows the achievement language.
    uplayLanguage: choice(UPLAY_LANGUAGES, 'auto'),
    // On: the loader's log is the only record of what a game asked to unlock, which Game Health needs.
    uplayLogging: flag(true),
    uplayProxy: flag(false),
  },
  notification: {
    notify: flag(true),
    rumble: flag(true),
    // Percent of the pad's full force, and how long.
    rumbleStrength: cleaned(padVibration.normalizeStrength),
    rumbleSeconds: cleaned(padVibration.normalizeSeconds),
    notifyOnProgress: flag(true),
    // Progress popups only when a counter crosses this percentage of its goal; 0 is every step.
    progressStep: field(0, (value) => (PROGRESS_STEPS.includes(Number(value)) ? Number(value) : 0)),
    // On for a new profile, without changing an upgraded one.
    playtime: field(true, (value, notification, options) => (typeof value === 'boolean' ? value : options.general.onboardingCompleted !== true)),
    // The game's achievements unlocked so far, as a bar on the playtime popups.
    playtimeProgress: flag(false),
    platinum: flag(true),
    // 'all' makes the platinum wait for the DLC too.
    platinumScope: cleaned(platinumScope.normalizeScope),
    trophyPictures: field(false, (value) => value === true),
    // Off: Steam shows its own pop-up for the games it runs.
    steamClient: flag(false),
  },
  notification_toast: {
    customToastAudio: field('1', (value) => (['0', '1', '2'].some((known) => value == known) ? value : '1')),
    groupToast: flag(false),
    urgent: flag(false),
  },
  notification_transport: {
    // Faster native toast, and its fallback: not in the interface, still honored by the toaster.
    winRT: flag(true),
    balloon: flag(true),
    // Broadcast to external clients, whatever the display mode.
    websocket: flag(true),
    // Keep the installed Millennium plugin / Playnite extension current (util/extensionUpdate.js).
    updateMillennium: flag(true),
    updatePlaynite: flag(true),
    // 'auto' lets the Watchdog pick per event (watchdog/notification/transportPolicy.js).
    mode: choice(['auto', 'toast', 'overlay', 'both'], 'auto'),
  },
  notification_advanced: {
    timeTreshold: number(10),
    tick: number(600),
    checkIfProcessIsRunning: flag(true),
    iconPrefetch: flag(true),
  },
  controller: {
    // Off: on, the Watchdog loads the koffi/HID stack.
    enabled: flag(false),
    appNavigation: flag(true),
    backend: choice(['auto', 'xinput', 'gameinput'], 'auto'),
    layout: cleaned(controllerLabels.normalizeControllerLayout),
    toggleBinding: binding('toggleBinding', controllerLabels.TOGGLE_ALLOWED),
    uiModeBinding: binding('uiModeBinding', controllerLabels.MODE_ALLOWED),
    controlModeBinding: binding('controlModeBinding', controllerLabels.MODE_ALLOWED),
    notificationExpandBinding: binding('notificationExpandBinding', controllerLabels.TOGGLE_ALLOWED),
    windowBinding: binding('windowBinding', controllerLabels.TOGGLE_ALLOWED),
    focusOverlay: flag(false),
    sendEscapeOnControllerOpen: flag(false),
    debugLogging: flag(false),
  },
  souvenir: {
    screenshot: flag(false),
    dir: text(),
    hdr: choice(['auto', 'off'], 'auto'),
  },
  // Backs up a game's saves with the user's own Ludusavi once it closes; `path` is where it is when not found alone.
  ludusavi: {
    onGameExit: flag(false),
    path: field('', (value) => (typeof value === 'string' && path.isAbsolute(value.trim()) ? value.trim() : '')),
  },
  action: {
    target: text(),
    cwd: text(),
    hide: flag(true),
  },
  steam: { main: text('0') },
};

function trophyBounds(achievement) {
  const { goldBelow, silverBelow } = rarityTiers.normalizeThresholds({
    goldBelow: achievement.trophyGoldBelow,
    silverBelow: achievement.trophySilverBelow,
  });
  return { trophyGoldBelow: goldBelow, trophySilverBelow: silverBelow };
}

// Keys that only make sense together: each reader takes its section and returns the keys it owns.
const GROUPS = {
  overlay: [expandOptions.normalizeExpandOptions],
  achievement: [trophyBounds, rarityTiers.normalizeRareBounds],
  // The user's own words for the playtime popups ('' = the localized default).
  notification: [(notification) => playtimeText.normalizePlaytimeTexts({ ...notification })],
  souvenir: [clipProfile.normalize, captureRules.normalize],
};

// Whole sections with a reader of their own; the last two are Linux only.
const SECTIONS = {
  translation: (options) => machineTranslation.settingsOf(options),
};
const LINUX_SECTIONS = {
  // The delivery route of each notification profile, and the look of the Decky plugin's Steam toasts.
  notification_route: (options) => notificationRoute.normalizeRoutes(options.notification_route),
  notification_decky: (options) => deckyToast.normalizeDeckyToast(options.notification_decky),
};

// Left by older versions: taken out of the file at the next save.
const RETIRED = {
  steam: ['apiKey'],
  overlay: ['position', 'progressPosition', 'playtimePosition', 'preset', 'scale', 'duration'],
  controller: ['windowModeBinding'],
  notification_toast: ['toastSouvenir'],
  notification_transport: ['chromium', 'toast', 'gntp', 'overlay'],
  souvenir: ['combineNotif'],
};
const RETIRED_SECTIONS = ['souvenir_screenshot', 'souvenir_video'];

const isSection = (value) => !!value && typeof value === 'object' && !Array.isArray(value);

/*
  Fill in and clean up a parsed options.ini, in place. The app's load() and the Watchdog's
  (watchdog/settings.js) both go through it, so the two processes agree on every default.
  options.ini is edited by hand: a missing section is an empty one, never a reason to reset the rest.
*/
function normalize(options) {
  for (const name of RETIRED_SECTIONS) delete options[name];
  for (const name of Object.keys(FIELDS)) if (!isSection(options[name])) options[name] = {};
  for (const [name, fields] of Object.entries(FIELDS)) {
    const section = options[name];
    for (const key of RETIRED[name] || []) delete section[key];
    for (const [key, { read }] of Object.entries(fields)) {
      const value = read(section[key], section, options);
      if (value !== undefined) section[key] = value;
    }
    for (const read of GROUPS[name] || []) Object.assign(section, read(section));
  }
  const sections = process.platform === 'linux' ? { ...SECTIONS, ...LINUX_SECTIONS } : SECTIONS;
  for (const [name, read] of Object.entries(sections)) options[name] = read(options);
  return options;
}

// A fresh profile: what a first start writes, and what replaces a file that cannot be read.
function defaults() {
  const options = {};
  for (const [name, fields] of Object.entries(FIELDS)) {
    const section = {};
    for (const [key, { initial }] of Object.entries(fields)) section[key] = structuredClone(initial);
    for (const read of GROUPS[name] || []) Object.assign(section, read({}));
    options[name] = section;
  }
  options.translation = machineTranslation.settingsOf({});
  return options;
}

module.exports = {
  FIELDS,
  normalize,
  defaults,
  PROGRESS_STEPS,
  DEFAULT_HOTKEY,
  DEFAULT_INTERACT_HOTKEY,
  DEFAULT_KEYBOARD_HOTKEY,
  DEFAULT_EXPAND_HOTKEY,
  DEFAULT_CONTROLLER_BINDINGS,
};
