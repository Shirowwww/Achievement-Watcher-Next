'use strict';

const path = require('path');
const fs = require('fs');
const toast = require('./transport/toast.js');
const balloon = require('../util/powerballoon');
const fetch = require('./prefetch.js');
const { makeSquareIcon } = require('../util/squareIcon.js');
const notificationSound = require('../util/notificationSound.js');
const gameSound = require('../util/gameSound.js');
const { sourcePlatform } = require('../util/presetLocator.js');
const { broadcast, isDeckyListening, noteForSteamBridge } = require('../websocket.js');
const { arePopupsSuppressed, fullscreenKind, FULLSCREEN_KIND } = require('../queryUserNotificationState.js');
const { gameDisplayCenter } = require('../util/gameDisplay.js');
const { applyCustomGameIcon, applyCustomCover } = require('../util/steamArtwork.js');
const { applyLibraryArt } = require('../util/libraryArtwork.js');
const { applyTrophyPicture } = require('../util/trophyPicture.js');
const { applyTranslatedTexts } = require('../util/translatedTexts.js');
const transportPolicy = require('./transportPolicy.js');
const transportMemory = require('../util/transportMemory.js');
const overlayAck = require('./overlayAck.js');
const { SpawnOverlayNotification } = require('./spawnOverlay.js');
const captureLinks = require('./captureLinks.js');
const { sharedAppModulePath } = require('../util/sharedAppModule.js');
const captureRules = require(sharedAppModulePath('util/captureRules.js'));
const { isManuallyUnlocked } = require('../util/manualUnlocks.js');
const deckyService = require('../decky/index.js');
const { buildNotice } = require('../decky/notice.js');
const soundPlayer = require('../util/soundPlayer.js');
const { mediaPlayerVolume } = require('../util/notificationVolume.js');

// Long enough for a Windows toast to slide in before the screenshot is taken.
const SOUVENIR_TOAST_DELAY_MS = 800;
// Windows' own default for how long a toast stays on screen.
const DEFAULT_TOAST_SECONDS = 5;

const debug = require('../util/log.js');

// A render outcome reported after the fact is what keeps Automatic honest: the popup either loaded
// or it did not, and the next notification is planned from that instead of from a send call that
// returned. A failure parks Automatic on toasts for the cooldown, a success clears it immediately.
overlayAck.onResult(({ ok, stage, reason }) => {
  if (stage !== 'accepted' && stage !== 'rendered') return;
  if (ok) {
    transportPolicy.recordOverlaySuccess();
    return;
  }
  debug.warn(`[notify] the overlay could not show this notification (${stage}: ${reason || 'no reason given'}) - falling back to system notifications`);
  transportPolicy.recordOverlayFailure();
});

// 'ipc' means the resident app renders the popup and reports the outcome; anything else is a
// detached spawn whose result this process cannot observe.
function resolveOverlayHost() {
  return typeof process.send === 'function' && process.connected ? 'ipc' : 'spawn';
}

/*
  Only the modes that can send a toast read the game state: it decides whether that toast must break
  through a fullscreen game, which takes the app to hide it again (powertoast.js), hence the IPC
  channel. The rest of the live signals are Automatic's alone.
*/
async function collectSignals(mode, appid) {
  const signals = {
    overlayHost: resolveOverlayHost(),
    overlayHidden: null,
    fullscreen: null,
    remembered: null,
    toastHidden: process.env.AW_GAMESCOPE === '1',
    deckyListening: isDeckyListening(),
    deckyReady: deckyService.isReady(),
  };
  if (signals.toastHidden || mode === 'overlay' || signals.overlayHost !== 'ipc') return signals;
  signals.fullscreen = await fullscreenKind().catch(() => null);
  if (mode !== 'auto') return signals;
  signals.overlayHidden = signals.fullscreen == null ? null : signals.fullscreen !== FULLSCREEN_KIND.NONE;
  signals.remembered = transportMemory.forGame(appid);
  return signals;
}

// How long Windows keeps a toast on screen (Accessibility > Dismiss notifications after).
async function toastDurationSeconds() {
  if (process.platform !== 'win32') return DEFAULT_TOAST_SECONDS;
  try {
    const regedit = await loadRegedit();
    return +regedit.regQueryIntegerValue('HKCU', 'Control Panel/Accessibility', 'MessageDuration') || DEFAULT_TOAST_SECONDS;
  } catch {
    return DEFAULT_TOAST_SECONDS;
  }
}

function normalizeProgress(progress) {
  if (!progress) return null;
  const max = Number(progress.max);
  if (!Number.isFinite(max) || max <= 1) return null;
  const currentRaw = Number(progress.current);
  const current = Math.max(0, Math.min(max, Number.isFinite(currentRaw) ? currentRaw : 0));
  const percent = Math.max(0, Math.min(100, Math.floor((current / max) * 100)));
  return { current, max, percent };
}

// Load ESM-only controller dependencies lazily; rumble remains best effort. regodit is loaded
// through its synchronous API only - the `regodit/promises` subpath segfaults (0xC0000005) under
// the pinned koffi 3.x when writing DWORDs, so the Watchdog must never import it.
const { loadRegodit: loadRegedit } = require('../util/regodit.js');

const xinputRumble = require('../util/xinputRumble.js');

let xinputPromise = null;
const loadXinput = () =>
  xinputPromise ||
  (xinputPromise = import('xinput-ffi').catch((err) => {
    debug.warn(`[rumble] xinput-ffi unavailable, rumble disabled: ${err.message || err}`);
    return null;
  }));

// Sound settings shared by all notification sources.
let defaultOverlay = null;
function setOverlayOptions(overlay) {
  defaultOverlay = overlay || null;
}

// How unlocks are graded (rarityTiers.gradingFrom), so a tier's sound follows the tier the popup shows.
let rarityGrading = null;
function setRarityGrading(grading) {
  rarityGrading = grading || null;
}

// Linux delivery routes per notification profile; null keeps every notification on `auto`.
let deliveryRoutes = null;
function setRouteOptions(routes) {
  deliveryRoutes = routes || null;
}

// Linux: the look of the Decky plugin's Steam toasts (`[notification_decky]`); null keeps today's.
let deckyLook = null;
function setDeckyToastOptions(section) {
  deckyLook = section || null;
}

function routeOf(message) {
  if (process.platform !== 'linux' || !deliveryRoutes) return 'auto';
  return require(sharedAppModulePath('util/notificationRoute.js')).routeFor(message, deliveryRoutes);
}

// The game is announced under the title the library shows (a rename, a translated title). Loaded
// on first use, and never at the cost of the notification itself.
let gameTitle;
function titleStore() {
  if (gameTitle === undefined) {
    try {
      gameTitle = require(sharedAppModulePath('util/gameTitle.js'));
      gameTitle.setUserDataPath(require('../util/userData.js').userDataDir());
    } catch (err) {
      debug.warn(`[titles] game titles unavailable: ${err.message || err}`);
      gameTitle = null;
    }
  }
  return gameTitle;
}

function setTitleOptions(options) {
  const store = titleStore();
  if (store) store.configure(options);
}

// Rewrites the game name in the message, and at the head of the toast attribution built from it.
function applyGameTitle(message, option) {
  const store = titleStore();
  if (!store || !message.appid) return;
  const original = String(message.gameDisplayName || '');
  let title;
  try {
    title = store.displayTitle({ appid: message.appid, source: message.source, name: original });
  } catch (err) {
    debug.warn(`[titles] ${message.appid}: ${err.message || err}`);
    return;
  }
  if (!title || title === (original || String(message.appid))) return;
  message.gameDisplayName = title;
  const attribution = option.toast && option.toast.attribution;
  if (original && typeof attribution === 'string' && attribution.startsWith(original)) {
    option.toast.attribution = title + attribution.slice(original.length);
  }
}

/*
  The playtime popup's title and line, the user's own texts filled in with the title shown above, so
  the popup, the toast and the Linux notification all say the same. Empty texts keep the defaults.
*/
function applyPlaytimeText(message) {
  const custom = message.playtimeText;
  delete message.playtimeText;
  const game = message.gameDisplayName || message.achievementDisplayName || '';
  if (message.gameDisplayName) message.achievementDisplayName = message.gameDisplayName;
  if (!custom || typeof custom !== 'object') return;
  // Which popup this is, so the app paints it with that popup's own preset.
  if (custom.phase === 'launch' || custom.phase === 'end') message.playtimePhase = custom.phase;
  try {
    const { resolvePlaytimeText } = require(sharedAppModulePath('util/playtimeText.js'));
    const words = resolvePlaytimeText({
      phase: custom.phase,
      texts: custom.texts,
      game,
      duration: custom.duration,
      defaultTitle: message.achievementDisplayName,
      defaultText: message.achievementDescription,
    });
    message.achievementDisplayName = words.title;
    message.achievementDescription = words.text;
  } catch (err) {
    debug.warn(`[notify] playtime texts unavailable, defaults kept: ${err.message || err}`);
  }
}

// What the sound and the volume of a notification depend on.
function soundContext(message) {
  return {
    notificationType: message.progress ? 'progress' : message.notificationType,
    rarityPercent: message.rarityPercent,
    tier: captureRules.tierOfUnlock(message, rarityGrading),
    platform: sourcePlatform(message.source),
  };
}

// The overlay popup picks its sound with the same rule (enqueueNotificationFromArgs in the app).
function chooseToastSound(message, overlay) {
  return notificationSound.chooseSound({
    silent: message.silent,
    gameSound: gameSound.soundFor(message.appid),
    tier: notificationSound.tierSound(overlay, soundContext(message)),
    emulator: notificationSound.emulatorSound(overlay, sourcePlatform(message.source)),
    random: overlay.randomSound === true,
    mainSound: overlay.notificationSound,
    progress: Boolean(message.progress),
  });
}

// The volume of the kind of notification this is (tier, rare, 100%, progress, emulator), else the main one.
function toastVolume(message, overlay, mainVolume) {
  return notificationSound.profileVolume(overlay, soundContext(message), mainVolume);
}

/*
  Additive only: every field the feed has always carried keeps its name and meaning, since
  third-party clients are written against it. What is new is what a client needs to paint a
  card the way the app does - the kind of event, the game artwork beside the achievement
  icon, and whether the event is meant to be silent (playtime is).
*/
function feedPayload(message) {
  const notification = {
    appID: message.appid,
    game: message.gameDisplayName,
    achievement: message.achievementName,
    displayName: message.achievementDisplayName,
    description: message.achievementDescription,
    rarityPercent: message.rarityPercent,
    trophyGrade: message.trophyGrade || undefined,
    icon: message.icon,
    gameIcon: message.gameIcon,
    image: message.image,
    notificationType: message.notificationType || (message.progress ? 'progress' : 'achievement'),
    source: message.source,
    silent: message.silent === true,
    time: message.time,
  };
  const progress = normalizeProgress(message.progress);
  if (progress) notification.progress = progress;
  return notification;
}

function overlayArgsFor(message) {
  const progress = normalizeProgress(message.progress);
  const notificationType = message.notificationType || (progress ? 'progress' : 'achievement');
  const overlayArgs = [
    '--wintype=notification',
    `--appid=${message.appid || ''}`,
    `--notificationType=${notificationType}`,
    `--gameDisplayName=${message.gameDisplayName || ''}`,
    `--displayName=${message.achievementDisplayName || ''}`,
    `--description=${message.achievementDescription || ''}`,
    `--icon=${message.icon || ''}`,
  ];
  if (message.gameIcon) overlayArgs.push(`--gameIcon=${message.gameIcon}`);
  if (message.image) overlayArgs.push(`--image=${message.image}`);
  if (message.source) overlayArgs.push(`--source=${message.source}`);
  if (notificationType === 'playtime' && message.playtimePhase) overlayArgs.push(`--playtimePhase=${message.playtimePhase}`);
  if (progress) {
    overlayArgs.push(`--progressCurrent=${progress.current}`);
    overlayArgs.push(`--progressMax=${progress.max}`);
    overlayArgs.push(`--progressPercent=${progress.percent}`);
  }
  if (message.rarityPercent != null && message.rarityPercent !== '' && Number.isFinite(Number(message.rarityPercent))) {
    overlayArgs.push(`--rarityPercent=${Number(message.rarityPercent)}`);
  }
  if (message.unlockRate != null && message.unlockRate !== '' && Number.isFinite(Number(message.unlockRate))) {
    overlayArgs.push(`--unlockRate=${Number(message.unlockRate)}`);
  }
  // The whole game's progress, which Pause and enlarge shows under the description.
  const game = message.gameProgress || {};
  if (Number.isInteger(game.unlocked) && Number.isInteger(game.total) && game.total > 0 && game.unlocked >= 0 && game.unlocked <= game.total) {
    overlayArgs.push(`--gameUnlocked=${game.unlocked}`, `--gameTotal=${game.total}`);
  }
  // Not `--hidden`: the app already reads that as "start without a window".
  if (message.hidden === true) overlayArgs.push('--achievementHidden=1');
  // A PlayStation trophy's own grade, which the popup paints instead of a tier from a rate.
  if (/^(?:platinum|gold|silver|bronze)$/.test(String(message.trophyGrade || ''))) overlayArgs.push(`--trophyGrade=${message.trophyGrade}`);
  // The game's real PlayStation platinum: an imported SAN theme then shows it, not its own 100% card.
  if (message.realPlatinum === true) overlayArgs.push('--realPlatinum=1');
  // Some notifications (e.g. playtime) must never play the overlay sound.
  if (message.silent) overlayArgs.push('--silent=1');
  // With several displays the popup goes to the game's, not to the one under the cursor.
  const gameDisplay = gameDisplayCenter();
  if (gameDisplay) overlayArgs.push(`--gameDisplayAt=${gameDisplay.x},${gameDisplay.y}`);
  return overlayArgs;
}

// Hands the notification to the Decky plugin; AW's popup shows instead when the plugin shows nothing.
function deliverThroughDecky(message, options, plan) {
  const { notice, soundFile, target } = buildNotice(message, options, deckyService.iconFor, deckyLook);
  const fallback = plan.fallbackToOverlay
    ? (reason) => {
        debug.warn(`Steam toast not shown (${reason || 'no lease'}) > AW's own popup instead`);
        try {
          SpawnOverlayNotification(overlayArgsFor(message));
        } catch (err) {
          debug.error(err);
        }
      }
    : null;
  const onSubmitted = soundFile
    ? () => soundPlayer.play(soundFile, { volume: mediaPlayerVolume(options.toast.volume) }).catch((err) => debug.log(`Error playing the Steam toast sound: ${err}`))
    : null;
  if (deckyService.deliver(notice, { target, fallback, onSubmitted })) return 'delivered';
  if (fallback) fallback('');
  return fallback ? 'fallback' : 'failed';
}

module.exports = async (message, option = {}) => {
  // Read from the registry at most once per notification: the breakthrough toast and the rumble both need it.
  let durationRead = null;
  const toastSeconds = () => durationRead || (durationRead = toastDurationSeconds());
  try {
    // Ticked by hand in the library, it was already the user's: the game recording it later is no new unlock.
    const isUnlock = !message.notificationType || message.notificationType === 'achievement';
    if (isUnlock && !message.progress && isManuallyUnlocked(message.appid, message.achievementName)) {
      debug.log(`[notify] ${message.appid} ${message.achievementName} was unlocked by hand already, not announced again`);
      return;
    }
    applyGameTitle(message, option);
    applyCustomGameIcon(message);
    applyCustomCover(message);
    applyLibraryArt(message);
    applyTranslatedTexts(message);
    await applyTrophyPicture(message);
    // Playtime uses the game title, not an achievement label, unless the user wrote their own words.
    if (message.notificationType === 'playtime') applyPlaytimeText(message);

    // One decision per notification, taken here and nowhere else. Every caller passes the configured
    // mode; which transports run, and whether a fallback is even permitted, is settled before a
    // single byte is sent, so no later step can add a second notification for the same event.
    const mode = transportPolicy.normalizeMode(option.transport && option.transport.mode);
    const signals = await collectSignals(mode, message.appid);
    const route = routeOf(message);
    const planned = transportPolicy.planDelivery({
      mode,
      websocket: option.transport && option.transport.websocket,
      signals,
      route,
    });
    // Notifications off for this game (Game settings): nothing shows, rings or rumbles on the player's
    // screen; the feed (OBS, Steam bridge) and the souvenirs carry on, they draw nothing in game.
    const muted = gameSound.notificationsMuted(message.appid);
    const plan = muted ? { ...planned, overlay: false, toast: false, decky: false, fallbackToToast: false, fallbackToOverlay: false } : planned;
    if (muted) debug.log(`[notify] notifications are off for ${message.appid}, ${message.notificationType || (message.progress ? 'progress' : 'achievement')} not shown`);
    if (route !== 'auto') debug.log(`[notify] Linux route ${route} - ${plan.reason}`);
    // A toast may still have to be built after the overlay reports a definite failure, so everything
    // its payload needs is prepared whenever one is possible - not only when one is planned.
    const toastPossible = plan.toast || plan.fallbackToToast || plan.decky === true;

    const options = {
      notify: option.notify != null ? option.notify : true,
      transport: plan,
      toast: {
        appid: option.toast.appid,
        lang: option.lang || 'english',
        winrt: option.toast.winrt != null ? option.toast.winrt : true,
        balloonFallback: option.toast.balloonFallback || false,
        customAudio: option.toast.customAudio || '1',
        volume: option.toast.volume != null ? option.toast.volume : 100,
        imageIntegration: option.toast.imageIntegration || '0',
        group: option.toast.group || false,
        attribution: option.toast.attribution || null,
        breakthrough: plan.breakthrough,
        durationSeconds: plan.breakthrough ? await toastSeconds() : DEFAULT_TOAST_SECONDS,
      },
      prefetch: option.prefetch != null ? option.prefetch : true,
      rumble: option.rumble != null ? option.rumble : true,
      souvenir: option.souvenir || null,
    };

    const soundOverlay = option.overlay || defaultOverlay || {};
    options.toast.soundFile = chooseToastSound(message, soundOverlay);
    options.toast.volume = toastVolume(message, soundOverlay, options.toast.volume);

    // Steam plugins read unlocks from the bridge whether or not this one is shown or broadcast.
    const feedEvent = feedPayload(message);
    noteForSteamBridge(feedEvent);

    if (options.notify) {
      if (plan.websocket) {
        debug.log('Websocket broadcast');
        broadcast(feedEvent, { skipDecky: plan.decky === true || muted });
      }

      // Spawn the styled overlay; the main process handles it when already running.
      let overlayAckId = null;
      // Souvenir screenshot: achievement unlocks only, never progress or playtime.
      const capturable = !!options.souvenir && !message.silent && !message.progress;
      const chosen = capturable ? captureRules.capturesFor(message, options.souvenir) : { screenshot: false, clip: false };
      const wantsShot = chosen.screenshot && !!options.souvenir.screenshot;
      // A clip is cut around the moment the popup is painted, when a recorder is running.
      const wantsClip = chosen.clip && require('./clip.js').isRecording();
      let trackedId = null;
      let paintReady = null;
      if (plan.overlay) {
        debug.log(`Overlay notification (spawn) - ${plan.reason}`);
        try {
          const overlayArgs = overlayArgsFor(message);
          // Ask for reports only when they can come back (the app renders it over IPC), and only when
          // something uses them: a toast fallback, or a souvenir timed on the popup. The fallback
          // below acts on overlayAckId alone, so a souvenir id never authorizes a second notification.
          if (signals.overlayHost === 'ipc' && (plan.fallbackToToast || wantsShot || wantsClip)) {
            trackedId = overlayAck.nextId();
            overlayAck.track(trackedId, { appid: message.appid });
            overlayArgs.push(`--notifyId=${trackedId}`);
            if (plan.fallbackToToast) overlayAckId = trackedId;
            if (wantsShot || wantsClip) {
              overlayArgs.push('--paintReport=1');
              paintReady = overlayAck.whenPainted(trackedId);
            }
          }
          SpawnOverlayNotification(overlayArgs);
        } catch (err) {
          debug.error(err);
          // The request never left this process, so the overlay definitely showed nothing.
          if (trackedId) overlayAck.report(trackedId, { stage: 'accepted', ok: false, reason: 'spawn-failed' });
        }
      }

      // Non-blocking. A popup is photographed once its text is on screen; a toast, alone or shown
      // because no popup will appear, gets the fixed head start it always had. Saved under
      // <dir>/<game>/<achievement> - <date>.png.
      if (wantsShot) {
        const toastHeadStart = (reason) => new Promise((resolve) => setTimeout(() => resolve(reason), SOUVENIR_TOAST_DELAY_MS));
        const ready = paintReady ? paintReady.then((reason) => (reason === 'no-popup' ? toastHeadStart(reason) : reason)) : toastHeadStart('');
        ready
          .then((reason) => {
            if (String(reason).startsWith(overlayAck.PAINT_FAILED)) {
              debug.log(`[souvenir] the popup never painted (${reason}), no screenshot`);
              return '';
            }
            if (reason) debug.log(`[souvenir] popup ready (${reason}), taking the screenshot`);
            return require('./souvenir.js').capture({
              game: message.gameDisplayName,
              achievement: message.achievementDisplayName,
              dir: options.souvenir.dir,
              hdr: options.souvenir.hdr,
            });
          })
          .then((file) => file && captureLinks.remember(message, 'screenshot', file))
          .catch(() => {});
      }

      // Video souvenir, centred on the moment the popup is painted (or now, for a toast). A popup
      // that never painted still had its unlock: the clip is cut then, its moment inside the clip.
      if (chosen.clip) {
        const cutClip = (reason) => {
          if (reason) debug.log(`[clip] popup ${String(reason).startsWith(overlayAck.PAINT_FAILED) ? 'failed' : 'ready'} (${reason}), cutting the clip`);
          const clipFile = require('./clip.js').trigger({
            game: message.gameDisplayName,
            achievement: message.achievementDisplayName,
            dir: options.souvenir.clipDir,
          });
          captureLinks.remember(message, 'clip', clipFile);
        };
        if (paintReady && wantsClip) paintReady.then(cutClip, () => cutClip(''));
        else cutClip('');
      }

      // Only a toast needs its pictures on disk first. A popup draws its own: waiting here would hold
      // the next unlock back for as long as this one's pictures take to download.
      const pictures = (async () => {
        if (options.prefetch) {
          debug.log(`Prefetching...`);
          if (message.icon) {
            message.icon = await fetch(message.icon, message.appid);
            // A download that failed hands its URL back: a toast cannot draw it either, and dropping it
            // lets the game's square icon below take the slot instead of an empty one.
            if (toastPossible && /^https?:\/\//i.test(message.icon)) message.icon = '';
          }

          if (message.gameIcon) {
            message.gameIcon = await fetch(message.gameIcon, message.appid);
          }

          // The transport always gives playtime cards their game header as a hero image, even when
          // ordinary achievement images are disabled. Desktop AUMIDs cannot render remote artwork,
          // so cache it before Powertoast builds the Windows payload.
          if (
            toastPossible &&
            (message.notificationType === 'playtime' || options.toast.imageIntegration != '0') &&
            message.image
          ) {
            message.image = await fetch(message.image, message.appid);
          }
        }

        // The toast's app-logo slot is square; Steam library art is portrait/landscape, so center-crop a
        // high-res local copy for cards that show the game rather than an achievement (playtime, and any
        // source with no per-achievement icon). Overlay/websocket keep the original art, and only local
        // sources are cropped - downloading just for this would cost latency/offline failures for no benefit.
        if (toastPossible && (message.notificationType === 'playtime' || !message.icon)) {
          const squareSource = message.gameIcon || message.image;
          const isLocal =
            typeof squareSource === 'string' &&
            (squareSource.startsWith('file:///') || (!/^https?:\/\//i.test(squareSource) && fs.existsSync(squareSource)));
          if (isLocal) {
            const square = await makeSquareIcon(squareSource, message.appid).catch(() => null);
            if (square) message.gameIcon = square;
          }
        }
      })().catch((err) => debug.error(err));
      if (plan.toast || plan.decky) await pictures;

      // The fallback decision, made once, in the only place that knows whether a notification already
      // went out. `overlayAckId` exists only when a fallback was authorized at planning time, so this can
      // add a toast beside a failed overlay but never beside one that worked or a toast already planned.
      // A missing answer is deliberately NOT a fallback: showing a second notification on a guess is
      // exactly the duplicate the user would see, so it's recorded against the overlay for the NEXT one.
      let deliverToast = plan.toast;
      // An overlay this process cannot get a report about (no IPC channel) is recorded as such
      // rather than as a success it has no way of knowing about.
      let outcome = plan.overlay && !plan.toast && !overlayAckId ? 'unknown' : 'delivered';
      if (plan.decky) {
        debug.log(`Steam toast through the Decky plugin - ${plan.reason}`);
        outcome = deliverThroughDecky(message, options, plan);
      }
      if (!deliverToast && overlayAckId) {
        const ack = await overlayAck.wait(overlayAckId);
        if (ack === overlayAck.RESULT.REJECTED) {
          debug.warn('Overlay reported it could not display this notification > falling back to a system notification');
          deliverToast = true;
          outcome = 'fallback';
        } else if (ack === overlayAck.RESULT.UNKNOWN) {
          debug.warn('No overlay delivery report - not duplicating this notification; the next one will use system notifications');
          outcome = 'unknown';
          transportPolicy.recordOverlayFailure();
        }
      }

      if (deliverToast) {
        await pictures;
        debug.log(`Toast notification - ${plan.reason}${plan.breakthrough ? ', over a fullscreen game' : ''}`);
        try {
          await toast(message, options);
        } catch (err) {
          debug.error(err);
          outcome = 'failed';
          if (options.toast.balloonFallback) {
            debug.warn('Fallback to balloon-tooltip');
            try {
              const fallbackStrings = require('../util/notifyStrings.js').forLang(options.toast.lang || 'english');
              let notification = {
                title: message.achievementDisplayName,
                message: message.achievementDescription || fallbackStrings.achievementUnlocked || 'Achievement unlocked !', //description can not be empty for a balloon
                ico: path.join(__dirname, 'icon', 'icon.ico'),
              };

              const progress = normalizeProgress(message.progress);
              if (progress) {
                const count = require(sharedAppModulePath('util/counterUnit.js')).counterLabel(progress.current, progress.max, message.achievementDescription, { separator: '/' });
                notification.message = `[ ${count} ]\n${message.achievementDescription}`;
              }

              await balloon(notification);
              // A tray balloon is a degraded notification, not a lost one.
              outcome = 'fallback';
            } catch (err) {
              debug.error(err);
            }
          }
        }

        // Windows quietly files a toast in the notification centre while a game or Do Not Disturb is
        // on screen. From the user's side that is a lost notification (#126), so it is recorded as
        // one, unless the overlay showed it too or it was a priority or reminder toast Windows draws
        // anyway. A game in legacy exclusive mode lets none of them through.
        const shownAnyway = (toast.isUrgent(message) || plan.breakthrough) && signals.fullscreen !== FULLSCREEN_KIND.EXCLUSIVE;
        const suppressed =
          outcome === 'delivered' &&
          !plan.overlay &&
          !shownAnyway &&
          (await arePopupsSuppressed().catch((err) => {
            debug.warn(`Could not read the user notification state: ${err.message || err}`);
            return false;
          }));
        if (suppressed) {
          outcome = 'suppressed';
          debug.warn(
            'Windows is suppressing notification popups (full screen / presentation / quiet hours) - this toast went straight to the notification centre. ' +
              'Turn on Priority notifications, switch to Automatic or the in-game overlay, or turn off the automatic "do not disturb" rules in Windows.'
          );
        }
      }

      // What actually delivered, for this game. Playtime fires as the game closes, when nothing is
      // covering the screen any more, so it would teach the wrong lesson about in-game delivery.
      if (message.notificationType !== 'playtime' && !muted) {
        transportMemory.remember(message.appid, {
          transport: plan.overlay && plan.toast ? 'both' : deliverToast ? 'toast' : 'overlay',
          reason: plan.reason,
          outcome,
        });
      }

      if (options.rumble && !muted) {
        const xinput = process.platform === 'win32' ? await loadXinput() : null;
        const vibrate = process.platform === 'win32' ? xinput && (() => xinputRumble.rumble(xinput)) : () => require('../util/evdevRumble.js').rumble();
        if (vibrate) {
          // A queued toast rumbles when its turn comes; with no toast there is no queue to wait for.
          const queuePosition = deliverToast ? Number(message.delay) || 0 : 0;
          const duration = queuePosition > 0 ? await toastSeconds() : 0;
          setTimeout(function () {
            debug.log('XInput Rumble');
            vibrate().catch((err) => {
              debug.warn(err);
            });
          }, duration * 1000 * queuePosition);
        }
      }
    }
  } catch (err) {
    debug.error(err);
  }
};

module.exports.setOverlayOptions = setOverlayOptions;
module.exports.setRarityGrading = setRarityGrading;
module.exports.setTitleOptions = setTitleOptions;
module.exports.setRouteOptions = setRouteOptions;
module.exports.setDeckyToastOptions = setDeckyToastOptions;
