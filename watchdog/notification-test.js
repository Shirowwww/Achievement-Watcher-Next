'use strict';

const path = require('path');
const toast = require('./util/powertoast');
const balloon = require('./util/powerballoon');
const toastIdentity = require('./util/toastIdentity.js');
const prefetch = require('./notification/prefetch.js');
const { feedPayload } = require('./notification/feed.js');
const websocket = require('./websocket.js');
const settings = require('./settings.js');
const soundPlayer = require('./util/soundPlayer.js');
const { mediaPlayerVolume } = require('./util/notificationVolume.js');
const { buildToastNotification } = require('./notification/transport/toast.js');
const notificationSound = require('./util/notificationSound.js');
const notifyStrings = require('./util/notifyStrings.js');
const humanizeDuration = require('humanize-duration');

// Load the optional rumble dependency only when needed: XInput on Windows, kernel force feedback elsewhere.
let xinputPromise = null;
const loadXinput = () => xinputPromise || (xinputPromise = import('xinput-ffi').catch(() => null));
async function vibratePad(vibration) {
  if (process.platform !== 'win32') return require('./util/evdevRumble.js').rumble(vibration);
  const xinput = await loadXinput();
  return xinput && require('./util/xinputRumble.js').rumble(xinput, vibration);
}

const { sharedAppModulePath } = require('./util/sharedAppModule.js');
const { optionsFile } = require(sharedAppModulePath('util/dataLayout.js'));
const cfg_file = optionsFile(require('./util/userData.js').userDataDir());
const rarityTiers = require(sharedAppModulePath('util/rarityTiers.js'));
const captureRules = require(sharedAppModulePath('util/captureRules.js'));
const playtimeText = require(sharedAppModulePath('util/playtimeText.js'));
const { vibrationOf } = require(sharedAppModulePath('util/padVibration.js'));

const TEST_APPID = 367520;
const TEST_GAME = 'Hollow Knight';
const TEST_PLAYTIME_SECONDS = 42 * 60;
// Use square artwork for the Windows app-logo slot.
const TEST_ACHIEVEMENT_ICON = 'https://shared.fastly.steamstatic.com/community_assets/images/apps/367520/6d15e62c48ba57d23e72b8f24fb775a44223cb8f.jpg';
const TEST_GAME_ICON = 'https://shared.fastly.steamstatic.com/community_assets/images/apps/367520/f6ab055c2366237200b1a31cccbd6cf81e436d72.jpg';
const TEST_HEADER = 'https://cdn.cloudflare.steamstatic.com/steam/apps/367520/header.jpg';
let preparePromise = null;

// Start the cold Windows/AUMID and artwork work when Watchdog starts, not on the user's first click.
async function prepare() {
  if (preparePromise) return preparePromise;
  preparePromise = (async () => {
    const options = await settings.load(cfg_file);
    const identity = await toastIdentity.resolveToastIdentity(options, { log: require('./util/log.js') });
    if (toastIdentity.requiresLocalImages(identity.id)) {
      await Promise.allSettled([
        prefetch(TEST_ACHIEVEMENT_ICON, TEST_APPID),
        prefetch(TEST_GAME_ICON, TEST_APPID),
        prefetch(TEST_HEADER, TEST_APPID),
      ]);
    }
    return identity;
  })();
  return preparePromise;
}

// Use the same AUMID and WinRT options as real toasts.
async function applyToastAppSettings(payload, options, identity = null) {
  const chosen = identity || (await toastIdentity.resolveToastIdentity(options, { log: require('./util/log.js') }));
  payload.aumid = chosen.id;
  if (options.notification_transport.winRT === false) payload.disableWinRT = true;
  return payload;
}

// Cache artwork first because desktop AUMIDs require local image paths.
async function prefetchDesktopToastArtwork(message, aumid) {
  if (!toastIdentity.requiresLocalImages(aumid)) return;

  const cachedByUrl = new Map();
  for (const field of ['icon', 'gameIcon', 'image']) {
    const source = message[field];
    if (!source) continue;
    if (!cachedByUrl.has(source)) cachedByUrl.set(source, await prefetch(source, message.appid));
    message[field] = cachedByUrl.get(source);
  }
}

// Builds the same payload used by real unlocks. `game` optionally overrides the built-in Hollow
// Knight sample so a test fired from a game's panel shows that game's own name and artwork.
function testMessageAndOptions(kind, options, game = null) {
  const strings = notifyStrings.forLang(options.achievement.lang);
  const target = {
    appid: (game && game.appid) || TEST_APPID,
    name: (game && game.name) || TEST_GAME,
    gameIcon: (game && game.icon) || TEST_GAME_ICON,
    // A real game with no header art uses its own square logo rather than borrowing the sample's.
    image: (game && (game.image || game.icon)) || TEST_HEADER,
    // Without per-achievement artwork, the game's own icon reads better than another game's badge.
    icon: (game && (game.achievementIcon || game.icon)) || TEST_ACHIEVEMENT_ICON,
  };
  const baseToast = {
    appid: toastIdentity.DEFAULT_TOAST_AUMID, // placeholder; applyToastAppSettings resolves the real one
    winrt: options.notification_transport.winRT,
    customAudio: options.notification_toast.customToastAudio,
    volume: mediaPlayerVolume(options.overlay && options.overlay.notificationVolume),
    // Only playtime/platinum use the game header.
    imageIntegration: kind === 'playtime' || kind === 'platinum' ? '1' : '0',
    group: options.notification_toast.groupToast,
  };

  const common = {
    appid: target.appid,
    gameDisplayName: target.name,
    gameIcon: target.gameIcon,
    image: target.image,
    // powertoast expects Unix seconds.
    time: Math.floor(Date.now() / 1000),
  };

  switch (kind) {
    case 'rare': {
      const tiers = [
        { min: 0.1, max: 2.9 },
        { min: 3.0, max: 5.9 },
        { min: 6.0, max: 10.0 },
      ];
      const tier = tiers[Math.floor(Math.random() * tiers.length)];
      const rarePct = Math.round((tier.min + Math.random() * (tier.max - tier.min)) * 10) / 10;
      baseToast.attribution = `${target.name} · ${notifyStrings.interpolate(strings.rare, { percent: rarePct })}`;
      return [
        {
          ...common,
          achievementName: 'RARE_TEST',
          achievementDisplayName: strings.rareAchievement,
          achievementDescription: notifyStrings.interpolate(strings.rareDescription, { percent: rarePct }),
          icon: target.icon,
          rarityPercent: rarePct,
        },
        { toast: baseToast },
      ];
    }
    case 'bronze':
    case 'silver':
    case 'gold': {
      const sample = rarityTiers.sampleUnlock(kind, rarityTiers.gradingFrom(options.achievement));
      const rarity = sample.rarityPercent === null ? '' : ` · ${notifyStrings.interpolate(strings.rare, { percent: sample.rarityPercent })}`;
      baseToast.attribution = `${target.name}${rarity}`;
      return [
        {
          ...common,
          ...sample,
          achievementName: `${kind.toUpperCase()}_TEST`,
          achievementDisplayName: strings.testAchievement,
          achievementDescription: strings.testDescription,
          icon: target.icon,
        },
        { toast: baseToast },
      ];
    }
    case 'progress':
      baseToast.customAudio = '0';
      baseToast.attribution = target.name;
      return [
        {
          ...common,
          achievementName: 'PROGRESS_TEST',
          achievementDisplayName: 'Far Traveler',
          achievementDescription: 'Travel 1000 light-years in a single game.',
          icon: target.icon,
          progress: { current: 3, max: 10 },
        },
        { toast: baseToast },
      ];
    case 'playtime': {
      baseToast.customAudio = '0';
      baseToast.attribution = 'AW Next';
      // The end-of-session popup of a 42-minute session, in the user's own words when they wrote some.
      const duration = humanizeDuration(TEST_PLAYTIME_SECONDS * 1000, { language: notifyStrings.humanizeLocale(options.achievement.lang), units: ['h', 'm'], round: true });
      const words = playtimeText.resolvePlaytimeText({
        phase: 'end',
        texts: playtimeText.playtimeTextsOf(options.notification),
        game: target.name,
        duration,
        defaultTitle: target.name,
        defaultText: notifyStrings.interpolate(strings.playedFor, { duration }),
      });
      return [
        {
          ...common,
          notificationType: 'playtime',
          achievementDisplayName: words.title,
          achievementDescription: words.text,
          icon: target.gameIcon,
          silent: true,
          ...(options.notification?.playtimeProgress === true ? { gameProgress: playtimeText.PLAYTIME_SAMPLE_PROGRESS } : {}),
        },
        { toast: baseToast },
      ];
    }
    case 'platinum':
      baseToast.attribution = `${target.name} · ${strings.platinumTitle}`;
      return [
        {
          ...common,
          notificationType: 'platinum',
          achievementDisplayName: target.name,
          achievementDescription: strings.platinumDesc,
          unlockRate: rarityTiers.PLATINUM_SAMPLE_RATE,
          icon: target.icon,
        },
        { toast: baseToast },
      ];
    case 'toast':
    default:
      baseToast.attribution = target.name;
      return [
        {
          ...common,
          achievementName: 'TOAST_TEST',
          achievementDisplayName: strings.testAchievement,
          achievementDescription: strings.testDescription,
          icon: target.icon,
        },
        { toast: baseToast },
      ];
  }
}

// The sound and volume (percent) a real notification of this kind would get, game settings aside.
function testSound(message, options) {
  const overlay = options.overlay || {};
  const context = {
    notificationType: message.progress ? 'progress' : message.notificationType,
    rarityPercent: message.rarityPercent,
    tier: captureRules.tierOfUnlock(message, rarityTiers.gradingFrom(options.achievement)),
  };
  const soundFile = notificationSound.chooseSound({
    silent: message.silent,
    tier: notificationSound.tierSound(overlay, context),
    random: overlay.randomSound === true,
    mainSound: overlay.notificationSound,
    progress: Boolean(message.progress),
  });
  return { soundFile, volume: notificationSound.profileVolume(overlay, context) };
}

async function runTest(kind, { game = null } = {}) {
  const options = await settings.load(cfg_file);
  const [message, toastOptions] = testMessageAndOptions(kind, options, game);
  broadcastTest(message, options);
  toastOptions.toast.lang = options.achievement && options.achievement.lang ? options.achievement.lang : 'english';
  // Test toasts honor the configured sounds, like real ones.
  const chosen = testSound(message, options);
  toastOptions.toast.soundFile = chosen.soundFile;
  // The test runs in the Watchdog process but reloads options itself, so it has to apply the
  // urgency preference too - otherwise the button would not exercise what a real unlock does.
  require('./notification/transport/toast.js').setUrgentUnlocks(options.notification_toast?.urgent === true);
  await prepare();
  // Settings may have changed since background preparation. Identity resolution is now cheap
  // because the expensive Start-menu enumeration is cached for the Watchdog process.
  const identity = await toastIdentity.resolveToastIdentity(options, { log: require('./util/log.js') });
  await prefetchDesktopToastArtwork(message, identity.id);
  const { notification, soundFile } = buildToastNotification(message, toastOptions);
  await applyToastAppSettings(notification, options, identity);

  try {
    await toast(notification);
    if (soundFile) {
      const volume = mediaPlayerVolume(chosen.volume);
      soundPlayer.play(soundFile, { volume }).catch((e) => {
        const debug = require('./util/log.js');
        debug.log(`Error playing toast sound:  ${e}`);
      });
    }
  } catch (err) {
    // The balloon fallback can make a failing toast look like it worked (settings report success,
    // the pad still rumbles) with no toast visible, so log what actually broke. Balloons are a
    // Windows tray feature: elsewhere the failure is reported as it is.
    if (process.platform !== 'win32') throw err;
    require('./util/log.js').warn(`[Toast] failed, falling back to a tray balloon: ${err && (err.message || err)}`);
    if (options.notification_transport.balloon) {
      await balloon({
        title: notification.title,
        message: notification.message || notifyStrings.forLang(options.achievement.lang).achievementUnlocked || 'Achievement unlocked !',
        ico: path.join(__dirname, 'notification', 'icon', 'icon.ico'),
      });
    } else {
      throw err;
    }
  }

  vibrateAsUnlock(kind, options);
}

// Progress and playtime never vibrate, live or in a test.
function vibrateAsUnlock(kind, options) {
  if (kind === 'progress' || kind === 'playtime' || !options.notification?.rumble) return;
  module.exports.vibratePad(vibrationOf(options.notification)).catch((err) => require('./util/log.js').log(`[rumble] test: ${err && (err.message || err)}`));
}

/*
  A test button has to test what the user can see, and the OBS browser source draws from the feed.
  Same payload as a real unlock plus `test: true`, so a third-party client can tell a rehearsal apart.
*/
function broadcastTest(message, options) {
  if (options.notification_transport && options.notification_transport.websocket === false) return;
  try {
    websocket.broadcast({ ...feedPayload(message), test: true });
  } catch (err) {
    require('./util/log.js').warn(`[Toast] the test could not be broadcast: ${err && (err.message || err)}`);
  }
}

/*
  The Watchdog's part of a test whose popup the app draws itself: the same sample on the feed, for
  the OBS browser source, and the pad's vibration. No toast and no second popup.
*/
async function besidePopup(kind, { game = null } = {}) {
  const options = await settings.load(cfg_file);
  const [message] = testMessageAndOptions(kind, options, game);
  broadcastTest(message, options);
  vibrateAsUnlock(kind, options);
}

// `game` is optional and lets a test fired from one game's panel carry that game's name and artwork.
module.exports.toast = (game) => runTest('toast', { game });
module.exports.rare = (game) => runTest('rare', { game });
module.exports.bronze = (game) => runTest('bronze', { game });
module.exports.silver = (game) => runTest('silver', { game });
module.exports.gold = (game) => runTest('gold', { game });
module.exports.progress = (game) => runTest('progress', { game });
module.exports.playtime = (game) => runTest('playtime', { game });
module.exports.platinum = (game) => runTest('platinum', { game });
module.exports.besidePopup = besidePopup;
module.exports.vibratePad = vibratePad;
module.exports.vibration = (values) => module.exports.vibratePad(vibrationOf(values));
module.exports.prepare = prepare;
module.exports.applyToastAppSettings = applyToastAppSettings;
module.exports.testSound = testSound;
module.exports.testMessageAndOptions = testMessageAndOptions;
