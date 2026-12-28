'use strict';

const appPath = __dirname;
const path = require('path');
const ini = require('./util/ini');
const fs = require('fs');
const os = require('os');
const aes = require(path.join(appPath, 'util/aes.js'));
const machineTranslation = require(path.join(appPath, 'util/machineTranslation.js'));
const { writeFileAtomicSync, readStoreSync, readFileRetrySync } = require(path.join(appPath, 'util/replaceFile.js'));
const { optionsFile } = require(path.join(appPath, 'util/dataLayout.js'));
const uiLanguages = require(path.join(appPath, 'locale/uiLanguages.js'));
const controllerLabels = require(path.join(appPath, 'util/controllerLabels.js'));
const themeLayers = require(path.join(appPath, 'util/themeLayers.js'));
const libraryLayout = require(path.join(appPath, 'util/libraryLayout.js'));
const libraryChrome = require(path.join(appPath, 'util/libraryChrome.js'));
const libraryFilter = require(path.join(appPath, 'util/libraryFilter.js'));
const platinumScope = require(path.join(appPath, 'util/platinumScope.js'));
const { isSteamId64 } = require(path.join(appPath, 'util/steamId64.js'));
const notificationPlacement = require(path.join(appPath, 'util/notificationPlacement.js'));
const rarityTiers = require(path.join(appPath, 'util/rarityTiers.js'));
const achievementTags = require(path.join(appPath, 'util/achievementTags.js'));
const { canBeShortcut } = require(path.join(appPath, 'util/hotkeyAccelerator.js'));
const expandOptions = require(path.join(appPath, 'util/notificationExpandOptions.js'));
const notificationRoute = require(path.join(appPath, 'util/notificationRoute.js'));
const deckyToast = require(path.join(appPath, 'util/deckyToast.js'));
const notificationSounds = require(path.join(appPath, 'util/notificationSounds.js'));
const playtimeText = require(path.join(appPath, 'util/playtimeText.js'));
const { PLAYTIME_PRESET_KEYS } = require(path.join(appPath, 'util/notificationPreset.js'));
const { ubisoftLevel } = require(path.join(appPath, 'util/sourceLevels.js'));

const PROGRESS_STEPS = [0, 10, 25, 50];
const DEFAULT_HOTKEY = 'Ctrl+Shift+K';
const DEFAULT_INTERACT_HOTKEY = 'Ctrl+Alt+Shift+C';
const DEFAULT_KEYBOARD_HOTKEY = 'Ctrl+Alt+Shift+F';
// Pause and enlarge a popup (off by default); the controller combo is notificationExpandBinding.
const DEFAULT_EXPAND_HOTKEY = 'Alt+P';
// The first default, which Steam's overlay already holds. A recorded one is saved as "Shift + Tab".
const OLD_EXPAND_HOTKEY = 'Shift+Tab';
const DEFAULT_CONTROLLER_BINDINGS = Object.freeze({
  toggleBinding: 'BACK+START+LEFT_SHOULDER',
  uiModeBinding: 'LEFT_SHOULDER+X',
  controlModeBinding: 'LEFT_SHOULDER+RIGHT_SHOULDER',
  notificationExpandBinding: 'GUIDE+B',
});

function normalizeControllerBindingSetting(value, allowedButtons, fallback) {
  const parsed = controllerLabels.normalizeControllerBinding(value, {
    allowSingle: true,
    maxButtons: 3,
    allowedButtons,
  });
  const rawParts = String(value || '').split('+').filter(Boolean);
  const strict = rawParts.every((part) => {
    const name = controllerLabels.normalizeButtonName(part);
    return name && allowedButtons.includes(name);
  });
  return parsed && parsed.length && strict ? parsed.join('+') : fallback;
}

let filename;
module.exports.setUserDataPath = (p) => {
  if (p) filename = optionsFile(p);
};

/*
  Every section this file reads. options.ini is documented as hand-editable, and a file missing one
  of them (an edit gone wrong, a half-written file, a config from a build that predates a section)
  used to throw on the first `options.<section>.<key>` read. That threw straight into the catch
  below, which replaces the WHOLE config with defaults and writes it back - so one missing header
  silently reset the theme, the Steam account, the sources and the onboarding flag, and destroyed
  the original. A missing section is now an empty one, and only its own keys fall back to defaults.
*/
const SECTIONS = [
  'general',
  'achievement',
  'achievement_source',
  'overlay',
  'notification',
  'notification_toast',
  'notification_transport',
  'notification_advanced',
  'emulator',
  'controller',
  'souvenir',
  'action',
  'steam',
];

function ensureSections(options) {
  for (const name of SECTIONS) {
    const section = options[name];
    if (!section || typeof section !== 'object' || Array.isArray(section)) options[name] = {};
  }
  return options;
}

/*
  A crash or a full disk during a plain writeFileSync leaves a truncated options.ini behind, which
  is exactly the missing-section file ensureSections() has to cope with on the next launch; a
  complete file moved into place cannot produce one (replaceFile.js, read-only files included).
*/
function writeOptionsFile(options) {
  writeFileAtomicSync(filename, ini.stringify(options));
}

const isBlank = (text) => !/[^\s\0\ufeff]/.test(text);

/*
  A power cut can leave options.ini empty or full of zero bytes. That parses as a file with every
  setting missing, so its .bak is put back when there is one; without it the text is simply empty.
*/
function restoreBlankOptions(file, text) {
  if (!isBlank(text)) return text;
  let kept = '';
  try {
    kept = fs.readFileSync(`${file}.bak`, 'utf8');
  } catch {
    return '';
  }
  if (isBlank(kept)) return '';
  try {
    writeFileAtomicSync(file, kept);
  } catch (err) {
    console.log(`could not restore ${file} from its .bak: ${err}`);
  }
  return kept;
}
module.exports.restoreBlankOptions = restoreBlankOptions;

/*
  Fill in and clean up a parsed options.ini, in place. The app's load() and the Watchdog's
  (watchdog/settings.js) both go through it, so the two processes agree on every default.
*/
function normalize(parsed) {
  const options = ensureSections(parsed);

  // Steam schemas are fully keyless now. Do not keep a removed credential alive in memory or
  // write it back the next time another setting is saved.
  delete options.steam.apiKey;

  if (!uiLanguages.has(options.achievement.lang)) options.achievement.lang = systemLanguage();

  if (typeof options.username !== 'string' && typeof options.general.username !== 'string') {
    options.general.username = options.username || options.general.username || os.userInfo().username || 'User';
  }

  if (typeof options.general.skippedVersion !== 'string') {
    options.general.skippedVersion = 'none';
  }

  // Postpone stores version + deadline, so it expires on its own and never hides a newer release.
  if (typeof options.general.updatePostponedVersion !== 'string') {
    options.general.updatePostponedVersion = '';
  }
  if (typeof options.general.updatePostponedUntil !== 'number' || !Number.isFinite(options.general.updatePostponedUntil)) {
    options.general.updatePostponedUntil = Number(options.general.updatePostponedUntil) || 0;
  }
  // When the update window last offered a nightly: it opens once a day at most on that channel.
  if (typeof options.general.nightlyOfferedAt !== 'number' || !Number.isFinite(options.general.nightlyOfferedAt)) {
    options.general.nightlyOfferedAt = Number(options.general.nightlyOfferedAt) || 0;
  }
  if (typeof options.general.autoUpdate !== 'boolean') {
    options.general.autoUpdate = false;
  }
  // The version whose automatic install failed: it is offered instead (util/updateGate.js).
  if (typeof options.general.autoUpdateFailed !== 'string') {
    options.general.autoUpdateFailed = '';
  }
  // Settings > What's new: the last stable version it was shown for ('' until the first start that
  // records one, util/whatsNew.js), and whether a newer one opens it on its own.
  if (typeof options.general.whatsNewSeen !== 'string') {
    options.general.whatsNewSeen = '';
  }
  if (typeof options.general.whatsNewAfterUpdate !== 'boolean') {
    options.general.whatsNewAfterUpdate = true;
  }
  // '' until chosen: the copy then follows the channel it was built for (util/updateChannel.js).
  if (options.general.updateChannel !== 'stable' && options.general.updateChannel !== 'nightly') {
    options.general.updateChannel = '';
  }

  if (typeof options.general.onboardingCompleted !== 'boolean') {
    // Reaching this branch means a settings file already existed. Treat it as an upgraded
    // profile; only the missing-file defaults below should launch first-run onboarding.
    options.general.onboardingCompleted = true;
  }
  // interfaceMode controls UI scope only (util/interfaceMode.js). Upgraded profiles default to
  // 'advanced' so existing tabs don't vanish; profiles still onboarding get '' to force a choice.
  if (options.general.interfaceMode !== 'simple' && options.general.interfaceMode !== 'advanced') {
    options.general.interfaceMode = options.general.onboardingCompleted === true ? 'advanced' : '';
  }
  if (typeof options.general.startWithWindows !== 'boolean') {
    options.general.startWithWindows = true;
  }
  if (typeof options.general.disableHardwareAccel !== 'boolean') {
    options.general.disableHardwareAccel = false;
  }
  if (typeof options.general.closeToTray !== 'boolean') {
    options.general.closeToTray = true;
  }
  if (typeof options.general.minimizeToTrayOnPlay !== 'boolean') {
    options.general.minimizeToTrayOnPlay = false;
  }
  if (typeof options.general.keepWindowInMemory !== 'boolean') {
    options.general.keepWindowInMemory = false;
  }
  // Right-click uninstall menu on game tiles (Settings > General). Default ON: discoverable out
  // of the box, and every action still asks for confirmation.
  if (typeof options.general.uninstallContextMenu !== 'boolean') {
    options.general.uninstallContextMenu = true;
  }
  // Theme values: built-in ids, 'custom', 'user:<name>' or 'pack:<name>' (all must validate here,
  // or an imported/pack theme silently reverts on reload). Not disk-checked: this runs on every
  // load, and the theme layer already falls back safely on a bad value.
  if (
    typeof options.general.theme !== 'string' ||
    (!Object.keys(themeLayers.BUILTIN_COLORS).includes(options.general.theme) &&
      options.general.theme !== 'custom' &&
      !/^user:.+$/i.test(options.general.theme) &&
      !/^pack:.+$/i.test(options.general.theme))
  ) {
    options.general.theme = 'default';
  }
  // Settings > Appearance: square corners across the main window (util/cornerStyle.js).
  if (typeof options.general.squareCorners !== 'boolean') {
    options.general.squareCorners = false;
  }

  // overlay = the in-game achievement overlay (Ctrl+Shift+K). Configs saved under the old
  // buggy default (Ctrl+Shift+O) are migrated back to K here.
  // Settings once saved shortcuts that cannot work ("Alt" alone): those go back to the default too.
  if (typeof options.overlay.hotkey !== 'string' || !canBeShortcut(options.overlay.hotkey)) {
    options.overlay.hotkey = DEFAULT_HOTKEY;
  } else if (options.overlay.hotkey === 'Ctrl+Shift+O') {
    options.overlay.hotkey = DEFAULT_HOTKEY;
  }
  // While the overlay is open: one shortcut lets clicks through to the game, one gives it the keyboard.
  if (typeof options.overlay.interactHotkey !== 'string' || !canBeShortcut(options.overlay.interactHotkey)) {
    options.overlay.interactHotkey = DEFAULT_INTERACT_HOTKEY;
  }
  if (typeof options.overlay.keyboardHotkey !== 'string' || !canBeShortcut(options.overlay.keyboardHotkey)) {
    options.overlay.keyboardHotkey = DEFAULT_KEYBOARD_HOTKEY;
  }
  if (typeof options.overlay.notificationExpand !== 'boolean') options.overlay.notificationExpand = false;
  const expandHotkey = options.overlay.notificationExpandHotkey;
  if (typeof expandHotkey !== 'string' || expandHotkey === OLD_EXPAND_HOTKEY || !canBeShortcut(expandHotkey)) {
    options.overlay.notificationExpandHotkey = DEFAULT_EXPAND_HOTKEY;
  }
  // The enlarged card's look: style, size, colour, opacity, blocks and animation, bounded.
  Object.assign(options.overlay, expandOptions.normalizeExpandOptions(options.overlay));
  // Overlay notification preset. A saved name that no longer matches one is NOT rewritten here:
  // resolvePresetFolder() remaps a removed bundled preset only after checking for a user preset.
  if (typeof options.overlay.notificationPreset !== 'string') {
    options.overlay.notificationPreset = 'AW Next';
  }
  // Optional per-type preset overrides ('' = use notificationPreset): rare unlocks (≤10%) and
  // the platinum/100% popup can each render with their own preset (e.g. Xbox Series Rare/Platinum).
  if (typeof options.overlay.notificationPresetXenia !== 'string') {
    options.overlay.notificationPresetXenia = '';
  }
  if (typeof options.overlay.notificationPresetRpcs3 !== 'string') {
    options.overlay.notificationPresetRpcs3 = '';
  }
  if (typeof options.overlay.notificationPresetShadps4 !== 'string') {
    options.overlay.notificationPresetShadps4 = '';
  }
  if (typeof options.overlay.notificationPresetKytyps5 !== 'string') {
    options.overlay.notificationPresetKytyps5 = '';
  }
  // Playtime popups: '' paints them with the unlock preset.
  if (typeof options.overlay.notificationPresetPlaytime !== 'string') {
    options.overlay.notificationPresetPlaytime = '';
  }
  // Each playtime popup's own preset: '' takes the one above.
  for (const key of Object.values(PLAYTIME_PRESET_KEYS)) {
    if (typeof options.overlay[key] !== 'string') options.overlay[key] = '';
  }
  if (typeof options.overlay.notificationPosition !== 'string') {
    options.overlay.notificationPosition = 'center-bottom';
  }
  // INI values come back as strings (only booleans are type-coerced), so numbers must go through
  // Number() before validating, or a typeof check would reset a valid value on every reload.
  {
    const scl = Number(options.overlay.notificationScale);
    options.overlay.notificationScale = Number.isFinite(scl) && scl > 0 ? scl : 1;
    const opacity = Number(options.overlay.notificationOpacity);
    options.overlay.notificationOpacity = Number.isInteger(opacity) && opacity >= 30 && opacity <= 100 ? opacity : 100;
  }
  // Counter progress popups: '' follows the unlock placement. These are new keys on purpose: the
  // progressPosition deleted below belonged to the removed per-type windows and used other values.
  options.overlay.notificationProgressPosition = notificationPlacement.normalizeProgressPosition(
    options.overlay.notificationProgressPosition
  );
  options.overlay.notificationProgressScale = notificationPlacement.normalizeProgressScale(options.overlay.notificationProgressScale);
  options.overlay.notificationEdgeGap = notificationPlacement.normalizeEdgeGap(options.overlay.notificationEdgeGap);
  // One JSON value keyed by preset name ('' = every preset follows the general placement).
  options.overlay.notificationPresetPlacement = notificationPlacement.normalizePresetPlacements(options.overlay.notificationPresetPlacement);
  if (typeof options.overlay.notificationSound !== 'string') {
    options.overlay.notificationSound = '';
  }
  // Tier, rare, 100% and progress sounds: '' follows the unlock sound. Per-emulator sounds: '' follows the main one.
  for (const key of [...Object.values(notificationSounds.TIER_SOUND_KEYS), ...Object.values(notificationSounds.EMULATOR_SOUND_KEYS)]) {
    if (typeof options.overlay[key] !== 'string') options.overlay[key] = '';
  }
  // Per-kind volumes: '' plays at the main volume below.
  for (const key of notificationSounds.PROFILE_VOLUME_KEYS) options.overlay[key] = notificationSounds.normalizeProfileVolume(options.overlay[key]);
  // Randomize the overlay notification sound from the merged bundled+user sound list.
  if (typeof options.overlay.randomSound !== 'boolean') {
    options.overlay.randomSound = false;
  }
  // Notification sound volume (percent, 0–200). Overlay audio can boost above 100%; the
  // PowerShell player used for custom toast sounds clamps that part to 100%.
  {
    const vol = Number(options.overlay.notificationVolume);
    options.overlay.notificationVolume = Number.isFinite(vol) ? Math.max(0, Math.min(200, vol)) : 100;
  }
  // Overlay-notification on-screen duration: 'auto' (preset self-closes) or a number of seconds (force-close cap).
  {
    const dur = Number(options.overlay.notificationDuration);
    options.overlay.notificationDuration = Number.isFinite(dur) && dur > 0 ? dur : 'auto';
  }
  delete options.overlay.position;
  delete options.overlay.progressPosition;
  delete options.overlay.playtimePosition;
  delete options.overlay.preset;
  delete options.overlay.scale;
  delete options.overlay.duration;

  // Native controller → overlay control (Tier 4). Opt-in: loads the koffi/HID stack in the Watchdog
  // only when enabled. Bindings are stored as "BUTTON+BUTTON+BUTTON" strings the watchdog parses.
  if (!options.controller || typeof options.controller !== 'object') options.controller = {};
  if (typeof options.controller.enabled !== 'boolean') {
    options.controller.enabled = false;
  }
  if (typeof options.controller.appNavigation !== 'boolean') {
    options.controller.appNavigation = true;
  }
  if (!['auto', 'xinput', 'gameinput'].includes(options.controller.backend)) {
    options.controller.backend = 'auto';
  }
  options.controller.layout = controllerLabels.normalizeControllerLayout(options.controller.layout);
  options.controller.toggleBinding = normalizeControllerBindingSetting(
    options.controller.toggleBinding,
    controllerLabels.TOGGLE_ALLOWED,
    DEFAULT_CONTROLLER_BINDINGS.toggleBinding
  );
  options.controller.uiModeBinding = normalizeControllerBindingSetting(
    options.controller.uiModeBinding,
    controllerLabels.MODE_ALLOWED,
    DEFAULT_CONTROLLER_BINDINGS.uiModeBinding
  );
  options.controller.controlModeBinding = normalizeControllerBindingSetting(
    options.controller.controlModeBinding,
    controllerLabels.MODE_ALLOWED,
    DEFAULT_CONTROLLER_BINDINGS.controlModeBinding
  );
  options.controller.notificationExpandBinding = normalizeControllerBindingSetting(
    options.controller.notificationExpandBinding,
    controllerLabels.TOGGLE_ALLOWED,
    DEFAULT_CONTROLLER_BINDINGS.notificationExpandBinding
  );
  delete options.controller.windowModeBinding;
  if (typeof options.controller.focusOverlay !== 'boolean') {
    options.controller.focusOverlay = false;
  }
  if (typeof options.controller.sendEscapeOnControllerOpen !== 'boolean') {
    options.controller.sendEscapeOnControllerOpen = false;
  }
  if (typeof options.controller.debugLogging !== 'boolean') {
    options.controller.debugLogging = false;
  }

  options.achievement.libraryLayout = libraryLayout.normalize(
    options.achievement.libraryLayout,
    options.achievement.thumbnailPortrait === true
  );
  // Keep the legacy flag synchronized for cover selection paths shared with older configs.
  options.achievement.thumbnailPortrait = libraryLayout.isPortrait(options.achievement.libraryLayout);

  /*
    Library customization (issue #56): how big a tile is, how tight the grid around it is, and
    which pieces of chrome on it are drawn. Clamped rather than rejected, so a
    hand-edited options.ini can only ever be out of range, never break the layout.
  */
  options.achievement.libraryTileScale = libraryChrome.normalizeTileScale(options.achievement.libraryTileScale);
  options.achievement.libraryTileWidth = libraryChrome.normalizeTileStretch(options.achievement.libraryTileWidth);
  options.achievement.libraryTileHeight = libraryChrome.normalizeTileStretch(options.achievement.libraryTileHeight);
  options.achievement.libraryDensity = libraryChrome.normalizeDensity(options.achievement.libraryDensity);
  // Off, a game opens straight on its achievements list, as before the game page existed (#183).
  if (typeof options.achievement.libraryGamePage !== 'boolean') options.achievement.libraryGamePage = true;
  options.achievement.libraryPerfectGlow = libraryFilter.normalizePerfectMode(options.achievement.libraryPerfectGlow);
  for (const toggle of libraryChrome.TOGGLES) {
    if (typeof options.achievement[toggle.key] !== 'boolean') options.achievement[toggle.key] = toggle.shownByDefault !== false;
  }
  for (const effect of libraryChrome.EFFECTS) {
    // false, true (Normal), 'subtle' or 'strong'; anything else is Normal.
    options.achievement[effect.key] = libraryChrome.effectFromSelect(libraryChrome.effectToSelect(options.achievement[effect.key]));
  }
  options.achievement.libraryPlaytimeUnits = libraryChrome.normalizePlaytimeUnits(options.achievement.libraryPlaytimeUnits);

  if (typeof options.achievement.showHidden !== 'boolean') {
    options.achievement.showHidden = false;
  }

  if (typeof options.achievement.profileCompact !== 'boolean') options.achievement.profileCompact = false;
  if (typeof options.achievement.profileCountAllGames !== 'boolean') options.achievement.profileCountAllGames = false;
  if (typeof options.achievement.showUnlockRate !== 'boolean') options.achievement.showUnlockRate = true;
  if (typeof options.achievement.showCollectionPath !== 'boolean') options.achievement.showCollectionPath = true;

  if (typeof options.achievement.mergeDuplicate !== 'boolean') {
    options.achievement.mergeDuplicate = true;
  }

  if (typeof options.achievement.timeMergeRecentFirst !== 'boolean') {
    options.achievement.timeMergeRecentFirst = false;
  }

  if (typeof options.achievement.hideZero !== 'boolean') {
    options.achievement.hideZero = false;
  }
  // Steam's own title in the achievement language instead of the English one. On by default.
  if (typeof options.achievement.localizedGameTitles !== 'boolean') {
    options.achievement.localizedGameTitles = true;
  }
  // Trophy showcase under the profile name (Settings > General). On by default.
  if (typeof options.achievement.showTrophies !== 'boolean') {
    options.achievement.showTrophies = true;
  }
  // Level and rank beside those trophies, and in the popups (Settings > General). Off by default.
  if (typeof options.achievement.showLevel !== 'boolean') {
    options.achievement.showLevel = false;
  }
  // Rarity display: 'rare' tiers only the rarest unlocks, 'trophy' grades every achievement. The
  // two trophy bounds travel as a pair (INI values are strings; a bad pair resets to 20 / 50).
  options.achievement.rarityMode = rarityTiers.normalizeMode(options.achievement.rarityMode);
  {
    const bounds = rarityTiers.normalizeThresholds({
      goldBelow: options.achievement.trophyGoldBelow,
      silverBelow: options.achievement.trophySilverBelow,
    });
    options.achievement.trophyGoldBelow = bounds.goldBelow;
    options.achievement.trophySilverBelow = bounds.silverBelow;
    Object.assign(options.achievement, rarityTiers.normalizeRareBounds(options.achievement));
  }
  options.achievement.achievementTags = achievementTags.normalizeShow(options.achievement.achievementTags);
  if (typeof options.achievement.goldbergDownloadIcons !== 'boolean') {
    options.achievement.goldbergDownloadIcons = false;
  }

  // Opt-in: stop the periodic steam_cache self-repair (blank-field backfill, achievement-list
  // reconciliation, empty-schema re-check) that otherwise runs every few days regardless of
  // fastStart. Off by default; a manual "force recheck" from Settings > Advanced still works.
  if (typeof options.achievement.disableAutoRefresh !== 'boolean') {
    options.achievement.disableAutoRefresh = false;
  }

  if (options.achievement_source.legitSteam != 0 && options.achievement_source.legitSteam != 1 && options.achievement_source.legitSteam != 2) {
    options.achievement_source.legitSteam = 0;
  }

  // Listing the connected account's whole library, not just what this PC has touched. Both off by
  // default: they need a connected Steam account, and each one adds hundreds of games that have to
  // resolve their schema and artwork the first time they are seen.
  if (typeof options.achievement_source.steamAccountOwned !== 'boolean') {
    options.achievement_source.steamAccountOwned = false;
  }
  if (typeof options.achievement_source.steamAccountFamily !== 'boolean') {
    options.achievement_source.steamAccountFamily = false;
  }

  // Steam library folders whose games stay out of the list (Settings > Sources). Stored as an ini
  // array; a single value or a missing key reads back as a string or nothing.
  {
    const hidden = options.achievement_source.steamHiddenLibraries;
    const list = Array.isArray(hidden) ? hidden : typeof hidden === 'string' ? [hidden] : [];
    options.achievement_source.steamHiddenLibraries = list.map((dir) => String(dir).trim()).filter(Boolean);
  }

  if (typeof options.achievement_source.steamEmu !== 'boolean') {
    options.achievement_source.steamEmu = true;
  }

  if (typeof options.achievement_source.socialClub !== 'boolean') {
    options.achievement_source.socialClub = true;
  }

  if (typeof options.achievement_source.greenLuma !== 'boolean') {
    options.achievement_source.greenLuma = true;
  }

  if (typeof options.achievement_source.rpcs3 !== 'boolean') {
    options.achievement_source.rpcs3 = true;
  }

  if (typeof options.achievement_source.shadps4 !== 'boolean') {
    options.achievement_source.shadps4 = true;
  }

  if (typeof options.achievement_source.kytyps5 !== 'boolean') {
    options.achievement_source.kytyps5 = true;
  }

  if (typeof options.achievement_source.ps4recomp !== 'boolean') {
    options.achievement_source.ps4recomp = true;
  }

  if (typeof options.achievement_source.ps3recomp !== 'boolean') {
    options.achievement_source.ps3recomp = true;
  }

  if (typeof options.achievement_source.ps5recomp !== 'boolean') {
    options.achievement_source.ps5recomp = true;
  }

  if (typeof options.achievement_source.xenia !== 'boolean') {
    options.achievement_source.xenia = true;
  }

  // Unset until Sources shows it: it then takes what the Xenia switch said, which used to cover it.
  if (typeof options.achievement_source.x360recomp !== 'boolean') {
    options.achievement_source.x360recomp = options.achievement_source.xenia !== false;
  }

  if (typeof options.achievement_source.trophynx !== 'boolean') {
    options.achievement_source.trophynx = true;
  }

  if (typeof options.achievement_source.switchEmu !== 'boolean') {
    options.achievement_source.switchEmu = true;
  }

  if (typeof options.achievement_source.xlln !== 'boolean') {
    options.achievement_source.xlln = true;
  }

  if (typeof options.achievement_source.retroAchievements !== 'boolean') {
    options.achievement_source.retroAchievements = true;
  }

  if (typeof options.achievement_source.psnLibrary !== 'boolean') {
    options.achievement_source.psnLibrary = true;
  }

  if (typeof options.achievement_source.pocketpsn !== 'boolean') {
    options.achievement_source.pocketpsn = true;
  }

  if (typeof options.achievement_source.markerpatch !== 'boolean') {
    options.achievement_source.markerpatch = true;
  }

  if (typeof options.achievement_source.madnesspatch !== 'boolean') {
    options.achievement_source.madnesspatch = true;
  }

  if (typeof options.achievement_source.pcports !== 'boolean') {
    options.achievement_source.pcports = true;
  }

  if (typeof options.achievement_source.lumaPlay !== 'boolean') {
    options.achievement_source.lumaPlay = true;
  }

  // RUNE's Ubisoft emulator followed the LumaPlay switch until it got its own, so a profile from
  // before the split keeps whatever LumaPlay was set to.
  if (typeof options.achievement_source.runeUplay !== 'boolean') {
    options.achievement_source.runeUplay = options.achievement_source.lumaPlay;
  }

  if (typeof options.achievement_source.gog !== 'boolean') {
    options.achievement_source.gog = true;
  }

  // Was an on/off switch before it could leave out the games Galaxy keeps after an uninstall. On
  // listed every played game, which is what "played" (2) is now.
  if (typeof options.achievement_source.gogOfficial === 'boolean') {
    options.achievement_source.gogOfficial = options.achievement_source.gogOfficial ? 2 : 0;
  }
  // 3 adds every game of the connected GOG account.
  if (
    options.achievement_source.gogOfficial != 0 &&
    options.achievement_source.gogOfficial != 1 &&
    options.achievement_source.gogOfficial != 2 &&
    options.achievement_source.gogOfficial != 3
  ) {
    options.achievement_source.gogOfficial = 2;
  }

  // A level now, like GOG's: on (the Ubisoft app's games, plus the account's once connected) is Owned.
  options.achievement_source.ubisoftOfficial = ubisoftLevel(options.achievement_source.ubisoftOfficial);

  if (typeof options.achievement_source.epic !== 'boolean') {
    options.achievement_source.epic = true;
  }

  // Was an on/off switch before it could tell an installed game from one the account owns. On
  // meant every installed Epic game, which is what "installed" is now.
  if (typeof options.achievement_source.epicOfficial === 'boolean') {
    options.achievement_source.epicOfficial = options.achievement_source.epicOfficial ? 2 : 0;
  }
  if (
    options.achievement_source.epicOfficial != 0 &&
    options.achievement_source.epicOfficial != 1 &&
    options.achievement_source.epicOfficial != 2
  ) {
    options.achievement_source.epicOfficial = 2;
  }

  // EA was an on/off switch before it could tell an installed game from one the account owns; on
  // listed every game the account and the EA app know, which is what "owned" is now.
  if (typeof options.achievement_source.ea === 'boolean') {
    options.achievement_source.ea = options.achievement_source.ea ? 2 : 0;
  }
  if (options.achievement_source.ea != 0 && options.achievement_source.ea != 1 && options.achievement_source.ea != 2) {
    options.achievement_source.ea = 2;
  }

  if (typeof options.achievement_source.rockstarOfficial !== 'boolean') {
    options.achievement_source.rockstarOfficial = true;
  }

  // Was an on/off switch before it could tell an installed game from one the account merely owns.
  // On meant everything that was imported, which is what "owned" is now.
  if (typeof options.achievement_source.xboxPc === 'boolean') {
    options.achievement_source.xboxPc = options.achievement_source.xboxPc ? 2 : 0;
  }
  if (options.achievement_source.xboxPc != 0 && options.achievement_source.xboxPc != 1 && options.achievement_source.xboxPc != 2 && options.achievement_source.xboxPc != 3) {
    options.achievement_source.xboxPc = 2;
  }
  // Installed means the Xbox app's games on this PC, which only Windows has: elsewhere it shows the account's.
  if (process.platform !== 'win32' && options.achievement_source.xboxPc == 1) {
    options.achievement_source.xboxPc = 2;
  }

  if (typeof options.achievement_source.importCache !== 'boolean') {
    options.achievement_source.importCache = true;
  }

  //Emulator (GBE Fork setup) - new section, may be absent in older configs.
  if (!options.emulator || typeof options.emulator !== 'object') options.emulator = {};
  if (typeof options.emulator.autoApplyNewGames !== 'boolean') {
    // Migrate the short-lived General-tab key; installs without either key default to OFF - the
    // automatic full setup (DLL swap) is opt-in, so AW never touches game files unprompted.
    options.emulator.autoApplyNewGames =
      typeof options.achievement.autoApplyNewGames === 'boolean' ? options.achievement.autoApplyNewGames : false;
  }
  // ColdClient was removed: AW always applies the emulator standalone (DLL swap). Normalize any
  // stale stored 'coldclient' value back to the single supported mode.
  options.emulator.mode = 'regular';
  // DLC ownership and the account identity are separate decisions from "repair my achievements":
  // both rewrite files the user may curate by hand (a central emulator config, a deliberately
  // absent configs.user.ini), so each is opt-in even when automatic repair is on.
  if (typeof options.emulator.manageDlc !== 'boolean') options.emulator.manageDlc = false;
  if (typeof options.emulator.stampIdentity !== 'boolean') options.emulator.stampIdentity = false;
  if (typeof options.emulator.steamlessAutoUnpack !== 'boolean') options.emulator.steamlessAutoUnpack = false;
  if (typeof options.emulator.steamlessExperimental !== 'boolean') options.emulator.steamlessExperimental = false;
  if (typeof options.emulator.autoApplyCrackFix !== 'boolean') options.emulator.autoApplyCrackFix = false;
  // Whether the antivirus notice for automatic repair has been given. Absent means it has not:
  // configs that turned the setting on before the notice existed get it once, from the scan.
  if (typeof options.emulator.autoApplyNotice !== 'boolean') options.emulator.autoApplyNotice = false;
  if (options.emulator.steamSettingsMode !== 'simple' && options.emulator.steamSettingsMode !== 'advanced') options.emulator.steamSettingsMode = 'simple';
  // Anything but the explicit 'runtime' choice means the targeted repair: a stored value nobody
  // recognises must never be the one that swaps dlls.
  options.emulator.autoApplyMode = options.emulator.autoApplyMode === 'runtime' ? 'runtime' : 'repair';
  // GBE identity (issue #123): a Steam ID that is not a real one and a relative folder would be
  // written into every game a fix touches, so they read as empty instead.
  for (const key of ['accountName', 'accountSteamId', 'savePath']) {
    options.emulator[key] = typeof options.emulator[key] === 'string' ? options.emulator[key].trim() : '';
  }
  if (!isSteamId64(options.emulator.accountSteamId)) options.emulator.accountSteamId = '';
  if (!path.isAbsolute(options.emulator.savePath)) options.emulator.savePath = '';
  if (typeof options.emulator.createLaunchBat !== 'boolean') options.emulator.createLaunchBat = true;
  if (typeof options.emulator.apiCheckBypass !== 'boolean') options.emulator.apiCheckBypass = false;
  if (typeof options.emulator.checkUpdates !== 'boolean') options.emulator.checkUpdates = true;
  if (options.emulator.login !== 'anonymous' && options.emulator.login !== 'steam') options.emulator.login = 'anonymous';
  if (typeof options.emulator.loginAccountName !== 'string') options.emulator.loginAccountName = '';
  if (typeof options.emulator.loginPassword !== 'string') options.emulator.loginPassword = '';
  if (typeof options.emulator.steamId !== 'string') options.emulator.steamId = '';
  if (typeof options.emulator.uplayUsername !== 'string') options.emulator.uplayUsername = '';
  const uplayLanguages = new Set([
    'auto', 'en-US', 'fr-FR', 'de-DE', 'es-ES', 'es-MX', 'it-IT', 'pt-BR', 'pt-PT', 'pl-PL',
    'ru-RU', 'ja-JP', 'zh-CN', 'zh-TW', 'ko-KR', 'th-TH',
  ]);
  if (!uplayLanguages.has(options.emulator.uplayLanguage)) options.emulator.uplayLanguage = 'auto';
  if (typeof options.emulator.uplayLogging !== 'boolean') options.emulator.uplayLogging = true;
  if (typeof options.emulator.uplayProxy !== 'boolean') options.emulator.uplayProxy = false;

  if (typeof options.notification.notify !== 'boolean') {
    options.notification.notify = true;
  }

  if (typeof options.notification.rumble !== 'boolean') {
    options.notification.rumble = true;
  }

  // Off by default: Steam shows its own pop-up for the games it runs.
  if (typeof options.notification.steamClient !== 'boolean') {
    options.notification.steamClient = false;
  }

  if (typeof options.notification.notifyOnProgress !== 'boolean') {
    options.notification.notifyOnProgress = true;
  }
  // Progress popups only when a counter crosses this percentage of its goal; 0 is every step.
  {
    const step = Number(options.notification.progressStep);
    options.notification.progressStep = PROGRESS_STEPS.includes(step) ? step : 0;
  }

  if (typeof options.notification.playtime !== 'boolean') {
    // Enable playtime on a new profile without changing the preference of upgraded profiles.
    options.notification.playtime = options.general.onboardingCompleted !== true;
  }
  // The user's own words for the playtime popups ('' = the localized default).
  playtimeText.normalizePlaytimeTexts(options.notification);

  if (typeof options.notification.platinum !== 'boolean') {
    options.notification.platinum = true;
  }
  options.notification.platinumScope = platinumScope.normalizeScope(options.notification.platinumScope);
  options.notification.trophyPictures = options.notification.trophyPictures === true;
  options.translation = machineTranslation.settingsOf(options);

  if (
    options.notification_toast.customToastAudio != '0' &&
    options.notification_toast.customToastAudio != '1' &&
    options.notification_toast.customToastAudio != '2'
  ) {
    options.notification_toast.customToastAudio = '1';
  }
  delete options.notification_toast.toastSouvenir; // souvenir feature removed

  if (typeof options.notification_toast.groupToast !== 'boolean') {
    options.notification_toast.groupToast = false;
  }

  if (typeof options.notification_toast.urgent !== 'boolean') {
    options.notification_toast.urgent = false;
  }

  // Drop legacy display-transport flags. `mode` is intentionally NOT dropped: it is the
  // notification delivery mode, persisted and validated a few lines below.
  delete options.notification_transport.chromium;
  delete options.notification_transport.toast;
  delete options.notification_transport.gntp;

  // WinRT (faster native toast) and balloon (toast fallback) are internal auto-details of the
  // toast path - not surfaced in the UI but still honored by the toaster.
  if (typeof options.notification_transport.winRT !== 'boolean') {
    options.notification_transport.winRT = true;
  }

  if (typeof options.notification_transport.balloon !== 'boolean') {
    options.notification_transport.balloon = true;
  }

  // Websocket broadcast to external clients - independent of the chosen display mode.
  if (typeof options.notification_transport.websocket !== 'boolean') {
    options.notification_transport.websocket = true;
  }

  // Keep the installed Millennium plugin / Playnite extension current (util/extensionUpdate.js).
  for (const key of ['updateMillennium', 'updatePlaynite']) {
    if (typeof options.notification_transport[key] !== 'boolean') options.notification_transport[key] = true;
  }

  // Delivery mode: 'auto' (Watchdog picks per event, see watchdog/notification/transportPolicy.js),
  // 'toast', 'overlay', or 'both'. A saved choice is never rewritten, only unset/corrupt defaults to 'auto'.
  if (!['auto', 'toast', 'overlay', 'both'].includes(options.notification_transport.mode)) {
    options.notification_transport.mode = 'auto';
  }
  delete options.notification_transport.overlay;

  // Linux only: the delivery route of each notification profile (util/notificationRoute.js).
  if (process.platform === 'linux') options.notification_route = notificationRoute.normalizeRoutes(options.notification_route);
  // Linux only: the look of the Decky plugin's Steam toasts (util/deckyToast.js).
  if (process.platform === 'linux') options.notification_decky = deckyToast.normalizeDeckyToast(options.notification_decky);

  if (isNaN(options.notification_advanced.timeTreshold)) {
    options.notification_advanced.timeTreshold = 10;
  }

  if (isNaN(options.notification_advanced.tick)) {
    options.notification_advanced.tick = 600;
  }

  if (typeof options.notification_advanced.checkIfProcessIsRunning !== 'boolean') {
    options.notification_advanced.checkIfProcessIsRunning = true;
  }

  if (typeof options.notification_advanced.iconPrefetch !== 'boolean') {
    options.notification_advanced.iconPrefetch = true;
  }

  if (typeof options.steam.main !== 'string') {
    options.steam.main = '0';
  }

  //Souvenir - drop the stale flat keys (OBS video stays removed); keep the simple screenshot section.
  delete options.souvenir_screenshot;
  delete options.souvenir_video;
  if (!options.souvenir || typeof options.souvenir !== 'object') options.souvenir = {};
  if (typeof options.souvenir.screenshot !== 'boolean') options.souvenir.screenshot = false;
  if (typeof options.souvenir.dir !== 'string') options.souvenir.dir = '';
  if (options.souvenir.hdr !== 'auto' && options.souvenir.hdr !== 'off') options.souvenir.hdr = 'auto';
  delete options.souvenir.combineNotif; // simplified: capture always includes whatever is on screen
  Object.assign(options.souvenir, require('./util/clipProfile.js').normalize(options.souvenir), require('./util/captureRules.js').normalize(options.souvenir));

  if (typeof options.action.target !== 'string') {
    options.action.target = '';
  }

  if (typeof options.action.cwd !== 'string') {
    options.action.cwd = '';
  }

  if (typeof options.action.hide !== 'boolean') {
    options.action.hide = true;
  }
  return options;
}

// The UI language closest to the system's, 'english' when none fits. Node has `navigator` too.
function systemLanguage() {
  try {
    return uiLanguages.bestForLocale(navigator.language || navigator.userLanguage || 'en').api;
  } catch {
    return 'english';
  }
}

// A fresh profile: what a first start writes, and what replaces a file that cannot be read.
function defaults() {
  const options = {
    general: {
      username: os.userInfo().username || 'User',
      skippedVersion: 'none',
      updatePostponedVersion: '',
      updatePostponedUntil: 0,
      nightlyOfferedAt: 0,
      autoUpdate: false,
      whatsNewSeen: '',
      whatsNewAfterUpdate: true,
      updateChannel: '',
      onboardingCompleted: false,
      interfaceMode: '', // '' until onboarding asks; 'simple' | 'advanced' afterwards
      startWithWindows: true,
      disableHardwareAccel: false,
      closeToTray: true,
      minimizeToTrayOnPlay: false,
      keepWindowInMemory: false,
      uninstallContextMenu: true,
      theme: 'default',
      squareCorners: false,
    },
    overlay: {
      hotkey: DEFAULT_HOTKEY,
      interactHotkey: DEFAULT_INTERACT_HOTKEY,
      keyboardHotkey: DEFAULT_KEYBOARD_HOTKEY,
      notificationExpand: false,
      notificationExpandHotkey: DEFAULT_EXPAND_HOTKEY,
      ...expandOptions.EXPAND_DEFAULTS,
      notificationPreset: 'AW Next',
      notificationPresetXenia: '',
      notificationPresetRpcs3: '',
      notificationPresetShadps4: '',
      notificationPresetKytyps5: '',
      notificationPresetPlaytime: '',
      notificationPresetPlaytimeLaunch: '',
      notificationPresetPlaytimeEnd: '',
      notificationPosition: 'center-bottom',
      notificationScale: 1,
      notificationOpacity: 100, // percent, 30-100
      notificationProgressPosition: '',
      notificationProgressScale: '',
      notificationEdgeGap: 0, // px between an edge-anchored card and the screen edge
      notificationPresetPlacement: '', // per-preset position and edge gap, JSON keyed by preset name
      notificationSound: '',
      notificationSoundRare: '',
      notificationSoundBronze: '',
      notificationSoundSilver: '',
      notificationSoundGold: '',
      notificationSoundPlatinum: '',
      notificationSoundProgress: '',
      notificationSoundXenia: '',
      notificationSoundRpcs3: '',
      notificationSoundShadps4: '',
      notificationSoundKytyps5: '',
      randomSound: false,
      notificationVolume: 100,
      notificationDuration: 'auto',
    },
    achievement: {
      libraryLayout: 'default',
      libraryTileScale: 1,
      libraryTileWidth: 1,
      libraryTileHeight: 1,
      libraryDensity: 1,
      libraryShowTitle: true,
      libraryShowProgress: true,
      libraryShowEmptyProgress: false,
      profileCompact: false, // issue #123: the profile band folded into one row
      profileCountAllGames: false, // issue #292: the header's game count includes games without achievements
      showUnlockRate: true, // issue #294: the "when you unlocked it" line on a game's page
      showCollectionPath: true, // "All games > collection" above the library while a collection is open
      libraryShowSource: true,
      libraryShowHealth: true,
      libraryShowOwnership: true,
      libraryPlaytimeUnits: 'auto', // 'hours' keeps a long playtime in hours, never days
      libraryShowAchievementButton: true,
      libraryShowConfigButton: true,
      libraryGamePage: true,
      libraryPerfectGlow: 'all', // 'base' counts the base game alone, 'off' marks nothing
      libraryTilt: true,
      libraryAmbient: true,
      thumbnailPortrait: false,
      showHidden: false,
      mergeDuplicate: true,
      timeMergeRecentFirst: false,
      hideZero: false,
      localizedGameTitles: true,
      languages: '',
      showTrophies: true,
      showLevel: false,
      rarityMode: 'rare',
      trophyGoldBelow: 20,
      trophySilverBelow: 50,
      rareGoldMax: 5,
      rareSilverMax: 10,
      rareMax: 15,
      achievementTags: 'all', // 'unlocked' keeps them off locked achievements, 'off' shows none
      showPlayButton: true,
      goldbergDownloadIcons: false,
      disableAutoRefresh: false, // opt-in: skip the periodic steam_cache self-repair, for a hand-curated cache
    },
    achievement_source: {
      legitSteam: 0,
      steamAccountOwned: false,
      steamAccountFamily: false,
      steamEmu: true,
      socialClub: true,
      greenLuma: true,
      rpcs3: true,
      shadps4: true,
      kytyps5: true,
      ps4recomp: true,
      ps3recomp: true,
      ps5recomp: true,
      x360recomp: true,
      xenia: true,
      trophynx: true,
      switchEmu: true,
      xlln: true,
      retroAchievements: true,
      psnLibrary: true,
      pocketpsn: true,
      markerpatch: true,
      madnesspatch: true,
      pcports: true,
      lumaPlay: true,
      runeUplay: true,
      gog: true,
      gogOfficial: 2,
      ubisoftOfficial: 3,
      epic: true,
      epicOfficial: 2,
      ea: 2,
      rockstarOfficial: true,
      xboxPc: 2,
      importCache: true,
    },
    emulator: {
      autoApplyNewGames: false, // opt-in: one-shot full setup for newly detected unconfigured emulated games (off = never touch game files unprompted)
      mode: 'regular', // standalone DLL swap - the only mode (ColdClient was removed)
      manageDlc: false, // opt-in: write configs.app.ini (unlock_all + the DLC list). Unrelated to achievements, and a game the user wants stock must stay stock
      stampIdentity: false, // opt-in: write account_name/language into configs.user.ini. Off keeps a hand-managed or deliberately absent user config untouched
      steamlessAutoUnpack: false, // run Steamless on the game exe before patching
      steamlessExperimental: false, // pass --realign for heavily-protected exes
      autoApplyCrackFix: false, // opt-in: try a confident CrakFiles community-crack match (confident name only, backed-up, idempotent) - off by default since it downloads/overwrites game files
      autoApplyNotice: false, // whether the antivirus notice for automatic repair has been given
      // What the automatic repair does to a game Game Health flags: 'repair' rewrites the files
      // the emulator reads and installs a runtime only when none is there, 'runtime' re-applies
      // the whole GBE Fork setup every time. See util/autoFixPlan.js.
      autoApplyMode: 'repair',
      steamSettingsMode: 'simple', // 'simple' (AW fetch: DLC + achievements) | 'advanced' (generate_emu_config: + depots/languages)
      createLaunchBat: true, // legacy, unused (ColdClient removed) - kept so saved configs round-trip
      apiCheckBypass: false, // opt-in: drop SteamAutoCrack's Steam API ownership-check bypass proxy (winmm.dll) for games that re-check the original DLL/exe after the swap
      checkUpdates: true, // force a same-day GBE Fork release re-check before applying
      login: 'anonymous', // 'anonymous' | 'steam' (generate_emu_config richer data)
      loginAccountName: '', // optional Steam login username
      accountName: '', // GBE identity (issue #123): empty = the AW profile name
      accountSteamId: '', // empty = keep each game's own account_steamid
      savePath: '', // absolute GBE save folder; empty = %APPDATA%\GSE Saves
      loginPassword: '', // optional Steam login password - AES-encrypted on disk
      steamId: '', // optional account_steamid override for configs.user.ini ('' = let GBE pick)
      uplayUsername: '', // optional Uplay R2 Username override ('' = use the general username)
      uplayLanguage: 'auto', // 'auto' follows the achievement language, otherwise a loader locale code
      // On by default: the loader's log is the only record of which objective a game asked to
      // unlock, which Game health needs. It grows fast (17 KB/s measured), so repair() caps the file.
      uplayLogging: true,
      // Opt-in: the Ubisoft achievement proxy is offered per game only while this is on (uplayProxy.js).
      uplayProxy: false,
    },
    notification: {
      notify: true,
      rumble: true,
      notifyOnProgress: true,
      progressStep: 0,
      playtime: true,
      playtimeLaunchTitle: '',
      playtimeLaunchText: '',
      playtimeEndTitle: '',
      playtimeEndText: '',
      platinum: true,
      platinumScope: 'base', // 'all' makes the platinum wait for the DLC too
      trophyPictures: false, // unlocks take the cut-out picture of their PlayStation trophy
      steamClient: false,
    },
    translation: { provider: 'off', names: false, deeplKey: '', geminiKey: '' }, // util/machineTranslation.js
    notification_toast: {
      customToastAudio: '1',
      groupToast: false,
      urgent: false,
    },
    notification_transport: {
      winRT: true,
      balloon: true,
      websocket: true,
      updateMillennium: true,
      updatePlaynite: true,
      mode: 'auto',
    },
    notification_advanced: {
      timeTreshold: 10,
      tick: 600,
      checkIfProcessIsRunning: true,
      iconPrefetch: true,
    },
    controller: {
      enabled: false,
      appNavigation: true,
      backend: 'auto',
      layout: 'auto',
      ...DEFAULT_CONTROLLER_BINDINGS,
      focusOverlay: false,
      sendEscapeOnControllerOpen: false,
      debugLogging: false,
    },
    souvenir: {
      screenshot: false,
      dir: '',
      hdr: 'auto',
      ...require('./util/clipProfile.js').normalize({}),
      ...require('./util/captureRules.js').normalize({}),
    },
    action: {
      target: '',
      cwd: '',
      hide: true,
    },
    steam: { main: '0' },
  };
  options.achievement.lang = systemLanguage();
  return options;
}

module.exports.normalize = normalize;
module.exports.defaults = defaults;
module.exports.PROGRESS_STEPS = PROGRESS_STEPS;
module.exports.DEFAULT_HOTKEY = DEFAULT_HOTKEY;
module.exports.DEFAULT_INTERACT_HOTKEY = DEFAULT_INTERACT_HOTKEY;
module.exports.DEFAULT_KEYBOARD_HOTKEY = DEFAULT_KEYBOARD_HOTKEY;
module.exports.DEFAULT_EXPAND_HOTKEY = DEFAULT_EXPAND_HOTKEY;
module.exports.DEFAULT_CONTROLLER_BINDINGS = DEFAULT_CONTROLLER_BINDINGS;

const TRANSLATION_KEYS = ['deeplKey', 'geminiKey'];

// Set while the session runs on defaults because the settings file is there but could not be read.
let unreadFile = '';

// The encrypted values this session could not open, by key name: a save puts them back as they were.
let sealedValues = {};

module.exports.load = () => {
  let options;
  sealedValues = {};
  try {
    options = normalize(ini.parse(restoreBlankOptions(filename, readFileRetrySync(filename, 'utf8'))));
    unreadFile = '';

    // The translators' keys, encrypted the same way.
    for (const name of TRANSLATION_KEYS) {
      if (!options.translation[name]) continue;
      try {
        options.translation[name] = aes.decrypt(options.translation[name]);
      } catch {
        sealedValues[name] = options.translation[name];
        options.translation[name] = '';
      }
    }

    // Emulator Steam-login password - AES-encrypted on disk.
    if (options.emulator && typeof options.emulator.loginPassword === 'string' && options.emulator.loginPassword.includes(':')) {
      try {
        options.emulator.loginPassword = aes.decrypt(options.emulator.loginPassword);
      } catch {
        sealedValues.loginPassword = options.emulator.loginPassword;
        options.emulator.loginPassword = '';
      }
    }
  } catch (err) {
    console.log(`failed to load settings: ${err}`);
    // Locked or refused says nothing about its contents: it is left alone, and save() will not replace it.
    if (err && err.code && err.code !== 'ENOENT') {
      unreadFile = filename;
      options = defaults();
      options.general.onboardingCompleted = true;
      return options;
    }
    unreadFile = '';
    // Everything below replaces the user's whole configuration with defaults. Keep whatever was
    // there as options.ini.bak first: it is the only copy, and a file this code could not read is
    // still one a person can.
    try {
      if (filename && fs.existsSync(filename)) fs.copyFileSync(filename, `${filename}.bak`);
    } catch (backupErr) {
      console.log(`could not keep ${filename}.bak before resetting settings: ${backupErr}`);
    }
    options = defaults();
    // A read-only or full profile must not keep the app from starting.
    try {
      writeOptionsFile(options);
    } catch (writeErr) {
      console.log(`could not write ${filename}: ${writeErr}`);
    }
  }

  return options;
};

/*
  Keys under [general] that only the main process ever writes: which update was skipped, until
  when one was postponed, and the note an automatic install leaves for the next start. The
  renderer holds its own copy of the settings for the whole session and saves it whole, so without this a later save of any unrelated setting wrote back the stale values
  it had loaded and silently undid "skip this version". The main process passes
  { keepMainOwnedKeys: false } when it is the one changing them.
*/
const MAIN_OWNED_GENERAL_KEYS = ['skippedVersion', 'updatePostponedVersion', 'updatePostponedUntil', 'nightlyOfferedAt', 'autoUpdateInstalled', 'autoUpdateHidden', 'autoUpdateFailed'];

function carryMainOwnedKeys(options) {
  let onDisk;
  try {
    onDisk = ini.parse(readStoreSync(filename, 'utf8'));
  } catch {
    return; // no file yet, or unreadable: there is nothing to preserve
  }
  const stored = (onDisk && onDisk.general) || {};
  if (!options.general) options.general = {};
  for (const key of MAIN_OWNED_GENERAL_KEYS) {
    if (Object.prototype.hasOwnProperty.call(stored, key)) options.general[key] = stored[key];
    else delete options.general[key];
  }
}

module.exports.MAIN_OWNED_GENERAL_KEYS = MAIN_OWNED_GENERAL_KEYS;

module.exports.save = (config, { keepMainOwnedKeys = true } = {}) => {
  return new Promise((resolve, reject) => {
    if (unreadFile && unreadFile === filename) return reject(new Error(`${filename} could not be read at startup, restart AW Next to change settings`));
    let options;
    try {
      options = JSON.parse(JSON.stringify(config)); // deep copy: mutations below must not touch the caller's object.
      if (keepMainOwnedKeys) carryMainOwnedKeys(options);

      // Encrypt the emulator Steam-login password before it touches disk (kept plaintext in memory).
      if (options.emulator && typeof options.emulator.loginPassword === 'string' && options.emulator.loginPassword.length > 0) {
        options.emulator.loginPassword = aes.encrypt(config.emulator.loginPassword);
      } else if (options.emulator && sealedValues.loginPassword) options.emulator.loginPassword = sealedValues.loginPassword;

      for (const name of TRANSLATION_KEYS) {
        if (options.translation && options.translation[name]) options.translation[name] = aes.encrypt(config.translation[name]);
        else if (options.translation && sealedValues[name]) options.translation[name] = sealedValues[name];
      }

      if (!options.steam) options.steam = {};
      delete options.steam.apiKey;
      // Held as text everywhere: an object here would become one ini section per preset name.
      if (options.overlay) {
        options.overlay.notificationPresetPlacement = notificationPlacement.normalizePresetPlacements(options.overlay.notificationPresetPlacement);
      }
      if (options.notification) playtimeText.normalizePlaytimeTexts(options.notification);

    } catch (err) {
      return reject(err);
    }
    writeOptionsFile(options);
    // Tell the main process to reload its cached config (loaded once at startup, kept in memory
    // otherwise). Also require()d by the main process itself, where ipcRenderer is absent, so guard it.
    try {
      const { ipcRenderer } = require('electron');
      if (ipcRenderer) ipcRenderer.send('config-saved');
    } catch {}
    return resolve();
  });
};
