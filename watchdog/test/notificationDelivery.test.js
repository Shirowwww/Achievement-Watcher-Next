'use strict';

/*
  The delivery layer as a whole: one notification in, and exactly the transports the plan called for
  out. This drives notification/toaster.js with stub transports and counts what a user would have
  seen - a fallback beside a working overlay would be a duplicate, not a rescue.
*/

const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');

// transportMemory resolves its store through AW_USER_DATA; keep this suite out of the real profile.
const USER_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-notify-delivery-'));
process.env.AW_USER_DATA = USER_DATA;

const { test, before, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');

const policy = require(path.join(__dirname, '..', 'notification', 'transportPolicy.js'));
const overlayAck = require(path.join(__dirname, '..', 'notification', 'overlayAck.js'));
const transportMemory = require(path.join(__dirname, '..', 'util', 'transportMemory.js'));
require(path.join(__dirname, '..', 'util', 'userData.js')).resetCache();

const TOASTER = fs.readFileSync(path.join(__dirname, '..', 'notification', 'toaster.js'), 'utf8');

// Ack replies the fake app sends back for an overlay request, keyed by how the test set it up.
const REPLY = {
  ACCEPT: (id) => overlayAck.report(id, { stage: 'accepted', ok: true, reason: 'Shirow' }),
  REJECT: (id) => overlayAck.report(id, { stage: 'accepted', ok: false, reason: 'no-preset' }),
  SILENCE: () => {},
};

// Sound stubs that make the chosen file visible: resolveSoundFile echoes the name it was asked for.
const ECHO_SOUNDS = {
  pickRandomSound: () => 'random.wav',
  resolveSoundFile: (name) => (name ? `resolved:${name}` : ''),
  tierSound: () => '',
  emulatorSound: require(path.join(__dirname, '..', 'util', 'notificationSound.js')).emulatorSound,
};

// The app's real rule for which sound plays, over the stubs' files.
const appSounds = require(path.join(__dirname, '..', '..', 'app', 'util', 'notificationSounds.js'));
const rarityTiers = require(path.join(__dirname, '..', '..', 'app', 'util', 'rarityTiers.js'));
const withChoice = (stub) => ({
  profileVolume: appSounds.profileVolume,
  ...stub,
  chooseSound: (choice) => appSounds.chooseSound(choice, { resolve: stub.resolveSoundFile, pickRandom: stub.pickRandomSound }),
});

// `fullscreen`: false (no game), true (a game with fullscreen optimizations), null (unreadable), or
// a FULLSCREEN_KIND string. `gameDisplay` is the centre of the game's display, given with several.
function fullscreenKindOf(fullscreen) {
  if (fullscreen === true) return 'optimized';
  if (fullscreen === false) return 'none';
  return fullscreen;
}

function loadToaster({ overlayHost = 'ipc', reply = REPLY.ACCEPT, fullscreen = false, gameDisplay = null, sounds = null, gameSound = '', suppressed = false, urgent = false, showToast = null, prefetch = async (url) => url, decky = null, recording = false, mutedGames = [], logs = null } = {}) {
  const calls = { overlays: [], toasts: [], balloons: [], broadcasts: [], shots: [], bridge: [], links: [], decky: [] };

  const stubs = {
    path,
    fs,
    './transport/toast.js': Object.assign(
      async (message, toastOptions) => {
        calls.toasts.push([message, toastOptions]);
        if (showToast) await showToast(message, toastOptions);
      },
      { isUrgent: () => urgent }
    ),
    '../util/powerballoon': async (notification) => {
      calls.balloons.push(notification);
    },
    './prefetch.js': prefetch,
    '../util/squareIcon.js': { makeSquareIcon: async () => '' },
    '../util/notificationSound.js': withChoice(
      sounds || {
        pickRandomSound: () => '',
        resolveSoundFile: () => '',
        tierSound: () => '',
        emulatorSound: () => '',
      }
    ),
    '../util/presetLocator.js': { sourcePlatform: require('../util/presetLocator.js').sourcePlatform },
    '../util/gameSound.js': { soundFor: () => gameSound, notificationsMuted: (appid) => mutedGames.includes(String(appid)) },
    '../websocket.js': {
      broadcast: (payload, broadcastOptions) => calls.broadcasts.push({ ...payload, skippedDecky: Boolean(broadcastOptions && broadcastOptions.skipDecky) }),
      isDeckyListening: () => false,
      noteForSteamBridge: (payload) => calls.bridge.push(payload),
    },
    '../queryUserNotificationState.js': {
      arePopupsSuppressed: async () => suppressed,
      fullscreenKind: async () => fullscreenKindOf(fullscreen),
      FULLSCREEN_KIND: require('../queryUserNotificationState.js').FULLSCREEN_KIND,
    },
    '../util/gameDisplay.js': { gameDisplayCenter: () => gameDisplay },
    // No icon picked: the payloads below stay what their callers built (customGameIcon.test.js).
    '../util/steamArtwork.js': { applyCustomGameIcon: (message) => message, applyCustomCover: (message) => message },
    // The real lookup, over this suite's own data folder (no library unless a test writes one).
    '../util/libraryArtwork.js': require(path.join(__dirname, '..', 'util', 'libraryArtwork.js')),
    '../util/trophyPicture.js': require(path.join(__dirname, '..', 'util', 'trophyPicture.js')),
    '../util/translatedTexts.js': require(path.join(__dirname, '..', 'util', 'translatedTexts.js')),
    './feed.js': require('../notification/feed.js'),
    './transportPolicy.js': policy,
    '../util/transportMemory.js': transportMemory,
    // The real registry, with a wait short enough that the "no answer at all" case does not make the
    // suite sit through the production timeout.
    './overlayAck.js': { ...overlayAck, wait: (id) => overlayAck.wait(id, 50) },
    '../util/log.js': { log: (line) => logs && logs.push(line), warn: () => {}, error: () => {} },
    '../util/regodit.js': require('../util/regodit.js'),
    '../util/xinputRumble.js': require('../util/xinputRumble.js'),
    './spawnOverlay.js': {
      SpawnOverlayNotification: (args) => {
        calls.overlays.push(args);
        const id = (args.find((arg) => String(arg).startsWith('--notifyId=')) || '').split('=')[1];
        if (id) reply(id);
      },
    },
    '../util/notifyStrings.js': { forLang: () => ({ achievementUnlocked: 'Achievement unlocked !' }) },
    './souvenir.js': {
      capture: async (request) => {
        calls.shots.push({ ...request, at: Date.now() });
        return `C:\\Shots\\${request.achievement}.png`;
      },
    },
    './clip.js': { trigger: (request) => `C:\\Clips\\${request.achievement}.mp4`, isRecording: () => recording },
    './captureLinks.js': { remember: (message, kind, file) => calls.links.push({ name: message.achievementName, kind, file }) },
    '../util/manualUnlocks.js': require(path.join(__dirname, '..', 'util', 'manualUnlocks.js')),
    // No Decky plugin holds a lease off Steam's Game Mode.
    '../decky/index.js': decky
      ? {
          isReady: () => true,
          iconFor: (value) => value,
          deliver: (notice, handlers) => {
            calls.decky.push({ notice, handlers });
            return decky.accepts;
          },
        }
      : { isReady: () => false, iconFor: () => '', deliver: () => false },
    '../decky/notice.js': require('../decky/notice.js'),
    '../util/soundPlayer.js': { play: async () => {} },
    '../util/notificationVolume.js': require('../util/notificationVolume.js'),
    // App modules come by absolute path (playtime words); the game title store finds no profile here.
    '../util/sharedAppModule.js': require('../util/sharedAppModule.js'),
  };

  const module = { exports: {} };
  new Function('require', 'module', 'exports', 'process', '__dirname', TOASTER)(
    (request) => {
      if (path.isAbsolute(request) && /[\\/]app[\\/]util[\\/](?:playtimeText|captureRules)\.js$/.test(request)) return require(request);
      if (!(request in stubs)) throw new Error(`Unexpected module request: ${request}`);
      return stubs[request];
    },
    module,
    module.exports,
    { ...process, send: overlayHost === 'ipc' ? () => true : undefined, connected: overlayHost === 'ipc' },
    path.join(__dirname, '..', 'notification')
  );

  return { notify: module.exports, calls };
}

function unlock(overrides = {}) {
  return {
    appid: '480',
    gameDisplayName: 'Spacewar',
    achievementName: 'ACH_WIN',
    achievementDisplayName: 'First blood',
    achievementDescription: 'Win a game',
    icon: 'https://example.invalid/ach.jpg',
    time: 1700000000,
    ...overrides,
  };
}

function options(mode, overrides = {}) {
  return {
    notify: true,
    lang: 'english',
    transport: { mode, websocket: false },
    toast: { appid: 'AW', winrt: true, balloonFallback: false, customAudio: '0', imageIntegration: '0' },
    prefetch: false,
    rumble: false,
    ...overrides,
  };
}

before(() => {
  fs.mkdirSync(path.join(USER_DATA, 'cfg'), { recursive: true });
});

beforeEach(() => {
  overlayAck._reset();
  policy._reset();
  transportMemory._reset();
  try {
    fs.rmSync(transportMemory.file(), { force: true });
  } catch {}
});

after(() => fs.rmSync(USER_DATA, { recursive: true, force: true }));

/*
  An achievement ticked by hand in the library was already the user's: the game recording it later
  (AC Valhalla once the Uplay loader ran, a DM of 17/11/2026) is no new unlock. Matched under any
  source, since the library and the Watchdog may name a game's source differently.
*/
test('an achievement already unlocked by hand is not announced again when the game records it', async () => {
  const sidecar = path.join(USER_DATA, 'cfg', 'manual-unlocks.json');
  fs.writeFileSync(sidecar, JSON.stringify({ '480::uplay': { ACH_WIN: { earned_time: 1690000000 } } }));
  try {
    const { notify, calls } = loadToaster({ overlayHost: 'none' });
    await notify(unlock(), options('toast'));
    assert.equal(calls.toasts.length + calls.overlays.length + calls.bridge.length, 0, 'the manual unlock stays silent');
    await notify(unlock({ achievementName: 'ACH_OTHER' }), options('toast'));
    assert.equal(calls.toasts.length, 1, 'another achievement of the game is announced');
    await notify(unlock({ appid: '481' }), options('toast'));
    assert.equal(calls.toasts.length, 2, 'the same name in another game is announced');
    await notify(unlock({ notificationType: 'progress', progress: { current: 3, max: 10 } }), options('toast'));
    assert.equal(calls.toasts.length, 3, 'progress is not an unlock and is still shown');
    await notify(unlock({ notificationType: 'platinum', realPlatinum: true }), options('toast'));
    assert.equal(calls.toasts.length, 3, "nor is it as the game's own platinum");
    await notify(unlock({ notificationType: 'platinum', achievementName: undefined }), options('toast'));
    assert.equal(calls.toasts.length, 4, 'a plain 100% names no achievement and is shown');
  } finally {
    fs.rmSync(sidecar, { force: true });
  }
});

// Steam's Game Mode with the Decky plugin holding its lease (watchdog/decky/).
async function inGameMode(run) {
  const previous = process.env.AW_GAMESCOPE;
  process.env.AW_GAMESCOPE = '1';
  try {
    await run();
  } finally {
    if (previous === undefined) delete process.env.AW_GAMESCOPE;
    else process.env.AW_GAMESCOPE = previous;
  }
}

test('in Game Mode the Decky plugin gets the notification and no popup opens beside it', () =>
  inGameMode(async () => {
    const { notify, calls } = loadToaster({ decky: { accepts: true } });
    await notify(unlock({ rarityPercent: 4.2 }), options('auto', { transport: { mode: 'auto', websocket: true } }));
    assert.equal(calls.decky.length, 1);
    assert.equal(calls.decky[0].notice.rarity, 4.2);
    assert.deepEqual(calls.decky[0].handlers.target, { appid: '480', achievement: 'ACH_WIN' });
    assert.equal(calls.overlays.length, 0, 'the popup waits for a definite failure');
    assert.equal(calls.toasts.length, 0);
    assert.equal(calls.broadcasts.length, 1, 'other feed clients still hear of it');

    calls.decky[0].handlers.fallback('never collected');
    assert.equal(calls.overlays.length, 1, 'the popup stands in when Steam showed nothing');
    assert.ok(calls.overlays[0].includes('--displayName=First blood'));
  }));

test('in Game Mode a lease lost before the hand-off goes straight to the popup', () =>
  inGameMode(async () => {
    const { notify, calls } = loadToaster({ decky: { accepts: false } });
    await notify(unlock(), options('auto'));
    assert.equal(calls.decky.length, 1);
    assert.equal(calls.overlays.length, 1);
  }));

test('Automatic sends one overlay and no toast when the app confirms it rendered', async () => {
  const { notify, calls } = loadToaster();
  await notify(unlock(), options('auto'));
  assert.equal(calls.overlays.length, 1);
  assert.equal(calls.toasts.length, 0, 'a confirmed overlay must never be doubled by a toast');
});

test('a toast whose icon could not be downloaded drops the dead URL, and the popup keeps its own copy', async () => {
  const dead = 'https://example.invalid/ach.jpg';
  const failed = loadToaster({ overlayHost: 'none' });
  await failed.notify(unlock({ icon: dead }), options('toast', { prefetch: true }));
  assert.equal(failed.calls.toasts[0][0].icon, '', 'a toast cannot draw a URL that never downloaded');
  const cached = loadToaster({ prefetch: async () => 'C:\\cache\\ach.jpg' });
  await cached.notify(unlock({ icon: dead }), options('both', { prefetch: true }));
  assert.equal(cached.calls.toasts[0][0].icon, 'C:\\cache\\ach.jpg', 'a downloaded icon is kept');
  assert.ok(cached.calls.overlays[0].includes(`--icon=${dead}`), 'the popup is handed the original and resolves its own');
});

test('a popup does not hold back the next one while its pictures download', async () => {
  const { notify, calls } = loadToaster({ prefetch: () => new Promise(() => {}) });
  for (const achievementName of ['A', 'B', 'C']) await notify(unlock({ achievementName, icon: 'https://example.invalid/ach.jpg' }), options('auto', { prefetch: true }));
  assert.equal(calls.overlays.length, 3);
});

test('a notification shown because the popup failed still has the picture it waited for', async () => {
  const slow = async () => new Promise((resolve) => setTimeout(resolve, 30, 'C:\\cache\\ach.jpg'));
  const { notify, calls } = loadToaster({ reply: REPLY.REJECT, prefetch: slow });
  await notify(unlock({ icon: 'https://example.invalid/ach.jpg' }), options('auto', { prefetch: true }));
  assert.equal(calls.toasts[0][0].icon, 'C:\\cache\\ach.jpg');
});

/*
  Dead Space 2 through MarkerPatch (3.13.1-nightly.10): the watcher sends no game art and its appid is
  no Steam appid, so an imported SAN theme painting "game art" showed an empty card. The library's art
  reaches the popup, the feed and the toast; the achievement icon in its header slot is not game art.
*/
test('a MarkerPatch unlock with no art of its own carries the game art the library has', async () => {
  const snapshot = path.join(USER_DATA, 'cache', 'library_snapshot', 'library.json');
  const achievementIcon = 'file:///C:/AW/steam_cache/icon/47780/0.png';
  const keyArt = 'https://cdn2.steamgriddb.com/hero/deadspace2.png';
  const game = {
    appid: 'markerpatch-47780',
    source: 'MarkerPatch',
    name: 'Dead Space 2',
    img: { header: achievementIcon, background: keyArt },
    achievement: { total: 1, list: [{ name: 'MARKERPATCH_0', icon: achievementIcon }] },
  };
  fs.mkdirSync(path.dirname(snapshot), { recursive: true });
  fs.writeFileSync(snapshot, JSON.stringify({ format: 2, games: [game] }));
  try {
    const { notify, calls } = loadToaster();
    const opts = options('both', { transport: { mode: 'both', websocket: true }, toast: { ...options('both').toast, imageIntegration: '1' } });
    await notify(unlock({ appid: 'markerpatch-47780', source: 'MarkerPatch', gameDisplayName: 'Dead Space 2', icon: achievementIcon }), opts);
    assert.ok(calls.overlays[0].includes(`--image=${keyArt}`), 'the popup is handed the game art');
    assert.equal(calls.broadcasts[0].image, keyArt, 'the websocket feed carries it too');
    assert.equal(calls.toasts[0][0].image, keyArt, 'and the toast, as its hero image');
  } finally {
    fs.rmSync(snapshot, { force: true });
  }
});

test('a reported overlay failure is rescued by exactly one Windows notification', async () => {
  const { notify, calls } = loadToaster({ reply: REPLY.REJECT });
  await notify(unlock(), options('auto'));
  assert.equal(calls.overlays.length, 1);
  assert.equal(calls.toasts.length, 1, 'the user must still be told, once');
});

/*
  Silence is not failure: the process cannot tell whether a popup appeared, so a toast anyway risks
  duplicating it. Instead the overlay is marked unhealthy and only the NEXT notification switches
  transport - the rule that keeps "never duplicate" and "never pretend it worked" both true.
*/
test('an unanswered overlay produces no second notification, and moves the next one to Windows', async () => {
  const first = loadToaster({ reply: REPLY.SILENCE });
  await first.notify(unlock(), options('auto'));
  assert.equal(first.calls.overlays.length, 1);
  assert.equal(first.calls.toasts.length, 0, 'an unconfirmed overlay must not be duplicated onto a toast');

  const second = loadToaster({ reply: REPLY.ACCEPT });
  await second.notify(unlock({ achievementName: 'ACH_TWO' }), options('auto'));
  assert.equal(second.calls.overlays.length, 0);
  assert.equal(second.calls.toasts.length, 1);
});

test('Automatic uses a Windows notification while the game holds exclusive fullscreen', async () => {
  const { notify, calls } = loadToaster({ fullscreen: true });
  await notify(unlock(), options('auto'));
  assert.equal(calls.overlays.length, 0);
  assert.equal(calls.toasts.length, 1);
});

test('a toast over a fullscreen-optimized game breaks through and counts as seen', async () => {
  const { notify, calls } = loadToaster({ fullscreen: true, suppressed: true });
  await notify(unlock(), options('auto'));
  assert.equal(calls.toasts.length, 1);
  assert.equal(calls.toasts[0][1].toast.breakthrough, true);
  assert.equal(transportMemory.entryForGame('480').outcome, 'delivered');
});

// The popup used to open on the display under the cursor, which is not always the game's.
test('with several displays the popup is sent to the game display', async () => {
  const several = loadToaster({ gameDisplay: { x: -540, y: 960 } });
  await several.notify(unlock(), options('overlay'));
  assert.ok(several.calls.overlays[0].includes('--gameDisplayAt=-540,960'));

  const single = loadToaster({ gameDisplay: null });
  await single.notify(unlock(), options('overlay'));
  assert.equal(single.calls.overlays[0].some((arg) => String(arg).startsWith('--gameDisplayAt=')), false);
});

test('legacy exclusive mode records even a priority toast as kept back', async () => {
  const { notify, calls } = loadToaster({ fullscreen: 'exclusive', suppressed: true, urgent: true });
  await notify(unlock(), options('auto'));
  assert.equal(calls.overlays.length, 0);
  assert.equal(calls.toasts[0][1].toast.breakthrough, false);
  assert.equal(transportMemory.entryForGame('480').outcome, 'suppressed');
});

// A reminder stays until dismissed and only the app can hide it, so without the app it is not used.
test('a toast breaks through only when the app is there to hide it', async () => {
  const { notify, calls } = loadToaster({ overlayHost: 'spawn', fullscreen: true });
  await notify(unlock(), options('toast'));
  assert.equal(calls.toasts[0][1].toast.breakthrough, false);
});

test('Windows notification mode never reaches the overlay, fullscreen or not', async () => {
  for (const fullscreen of [false, true]) {
    const { notify, calls } = loadToaster({ fullscreen, reply: REPLY.REJECT });
    await notify(unlock(), options('toast'));
    assert.equal(calls.overlays.length, 0);
    assert.equal(calls.toasts.length, 1);
  }
});

test('overlay mode stays on the overlay in fullscreen and does not add a toast', async () => {
  const { notify, calls } = loadToaster({ fullscreen: true });
  await notify(unlock(), options('overlay'));
  assert.equal(calls.overlays.length, 1);
  assert.equal(calls.toasts.length, 0);
});

test('Both sends one of each - and a failing overlay adds nothing on top', async () => {
  const { notify, calls } = loadToaster({ reply: REPLY.REJECT });
  await notify(unlock(), options('both'));
  assert.equal(calls.overlays.length, 1);
  assert.equal(calls.toasts.length, 1, 'the planned toast is the only one; the fallback must not add a second');
});

test('nothing is sent at all when notifications are switched off', async () => {
  const { notify, calls } = loadToaster();
  await notify(unlock(), options('auto', { notify: false }));
  assert.deepEqual([calls.overlays.length, calls.toasts.length, calls.broadcasts.length], [0, 0, 0]);
});

test('the Steam bridge hears of every unlock, shown, broadcast or not', async () => {
  const { notify, calls } = loadToaster();
  await notify(unlock(), options('toast'));
  await notify(unlock({ achievementName: 'ACH_MUTED' }), options('auto', { notify: false }));
  assert.equal(calls.broadcasts.length, 0, 'the feed is off in Windows notification mode');
  assert.deepEqual(
    calls.bridge.map((event) => [event.appID, event.achievement, event.notificationType, event.time]),
    [
      ['480', 'ACH_WIN', 'achievement', 1700000000],
      ['480', 'ACH_MUTED', 'achievement', 1700000000],
    ]
  );
});

test('what delivered the notification is recorded for the game, with why', async () => {
  const { notify } = loadToaster({ reply: REPLY.REJECT, fullscreen: false });
  await notify(unlock(), options('auto'));
  const entry = transportMemory.entryForGame('480');
  assert.equal(entry.transport, 'toast');
  assert.equal(entry.outcome, 'fallback');
  assert.equal(entry.reason, policy.REASON.OVERLAY);
});

// #126: a toast Windows files straight into the notification centre is a notification nobody saw.
test('a toast Windows kept off screen is recorded as suppressed, not delivered', async () => {
  const { notify, calls } = loadToaster({ suppressed: true });
  await notify(unlock(), options('toast'));
  assert.equal(calls.toasts.length, 1);
  assert.equal(transportMemory.entryForGame('480').outcome, 'suppressed');
});

test('a priority toast, a visible screen or an overlay beside the toast keeps the delivered outcome', async () => {
  for (const [suppressed, urgent, mode] of [
    [true, true, 'toast'],
    [false, false, 'toast'],
    [true, false, 'both'],
  ]) {
    transportMemory._reset();
    fs.rmSync(transportMemory.file(), { force: true });
    const { notify } = loadToaster({ suppressed, urgent });
    await notify(unlock(), options(mode));
    assert.equal(transportMemory.entryForGame('480').outcome, 'delivered', `suppressed=${suppressed} urgent=${urgent} mode=${mode}`);
  }
});

// Playtime fires as the game closes, when nothing is covering the screen any more. Recording it
// would overwrite what was learned in game with a result that says nothing about in-game delivery.
test('playtime notifications are not what the per-game memory learns from', async () => {
  const { notify } = loadToaster();
  await notify(unlock({ notificationType: 'playtime', silent: true }), options('auto'));
  assert.equal(transportMemory.entryForGame('480'), null);
});

/*
  The user's own words for a playtime popup are filled in once, here, so the popup, the toast and
  the feed carry the same text. They stay plain text: every place that shows them sets text.
*/
test('custom playtime words reach the popup, the toast and the feed alike', async () => {
  const { notify, calls } = loadToaster();
  const texts = { endTitle: '<b>{game}</b> over', endText: '{duration} well spent' };
  await notify(
    unlock({ notificationType: 'playtime', silent: true, achievementDisplayName: 'Spacewar', achievementDescription: 'You played for 5 minutes', playtimeText: { phase: 'end', duration: '5 minutes', texts } }),
    options('both', { transport: { mode: 'both', websocket: true } })
  );
  const args = calls.overlays[0];
  assert.ok(args.includes('--displayName=<b>Spacewar</b> over'));
  assert.ok(args.includes('--description=5 minutes well spent'));
  assert.equal(calls.toasts[0][0].achievementDisplayName, '<b>Spacewar</b> over');
  assert.equal(calls.toasts[0][0].achievementDescription, '5 minutes well spent');
  assert.equal(calls.broadcasts[0].displayName, '<b>Spacewar</b> over');
  assert.equal(calls.broadcasts[0].description, '5 minutes well spent');
  assert.equal('playtimeText' in calls.toasts[0][0], false);
  // Still silent, and never a souvenir.
  assert.ok(args.includes('--silent=1'));
  assert.equal(calls.shots.length, 0);
});

// The app paints each playtime popup with that popup's own preset, so the overlay request says which one it is.
test('a playtime popup tells the app whether it is the launch or the end of a session', async () => {
  for (const phase of ['launch', 'end']) {
    const { notify, calls } = loadToaster();
    await notify(
      unlock({ notificationType: 'playtime', silent: true, achievementDisplayName: 'Spacewar', achievementDescription: 'x', playtimeText: { phase, duration: '', texts: {} } }),
      options('overlay')
    );
    const phases = calls.overlays[0].filter((arg) => arg.startsWith('--playtimePhase='));
    assert.deepEqual(phases, [`--playtimePhase=${phase}`]);
  }
  // Nothing else carries it, and a phase the app does not know is not passed on.
  const { notify, calls } = loadToaster();
  await notify(unlock({ playtimePhase: 'end' }), options('overlay'));
  await notify(unlock({ notificationType: 'playtime', silent: true, playtimeText: { phase: 'middle', texts: {} } }), options('overlay'));
  assert.equal(calls.overlays.length, 2);
  for (const args of calls.overlays) assert.equal(args.some((arg) => arg.startsWith('--playtimePhase=')), false);
});

test('playtime without words of its own keeps the game title and the default line', async () => {
  const { notify, calls } = loadToaster();
  await notify(
    unlock({ notificationType: 'playtime', silent: true, achievementDisplayName: 'Spacewar', achievementDescription: 'Tracking playtime', playtimeText: { phase: 'launch', duration: '', texts: { launchTitle: '', launchText: '' } } }),
    options('overlay')
  );
  const args = calls.overlays[0];
  assert.ok(args.includes('--displayName=Spacewar'));
  assert.ok(args.includes('--description=Tracking playtime'));
});

// The overlay popup already plays the game's own sound; a Windows notification for the same game
// must not fall back to the global one.
test('a Windows notification plays the sound chosen in the game panel', async () => {
  const { notify, calls } = loadToaster({ sounds: ECHO_SOUNDS, gameSound: 'Xbox Classic.wav' });
  await notify(unlock(), options('toast', { overlay: { notificationSound: 'Global.wav' } }));
  assert.equal(calls.toasts[0][1].toast.soundFile, 'resolved:Xbox Classic.wav');
});

test('a game set to no sound gets a silent Windows notification', async () => {
  const { notify, calls } = loadToaster({ sounds: ECHO_SOUNDS, gameSound: '__none__' });
  await notify(unlock(), options('toast', { overlay: { notificationSound: 'Global.wav' } }));
  assert.equal(calls.toasts[0][1].toast.soundFile, '');
});

test('a game set to random sound picks a random file for its Windows notification', async () => {
  const { notify, calls } = loadToaster({ sounds: ECHO_SOUNDS, gameSound: '__random__' });
  await notify(unlock(), options('toast', { overlay: { notificationSound: 'Global.wav' } }));
  assert.equal(calls.toasts[0][1].toast.soundFile, 'random.wav');
});

test('a game with no sound of its own keeps the global sound on Windows notifications', async () => {
  const { notify, calls } = loadToaster({ sounds: ECHO_SOUNDS });
  await notify(unlock(), options('toast', { overlay: { notificationSound: 'Global.wav' } }));
  assert.equal(calls.toasts[0][1].toast.soundFile, 'resolved:Global.wav');
});

test('a silent notification stays silent whatever the game panel chose', async () => {
  const { notify, calls } = loadToaster({ sounds: ECHO_SOUNDS, gameSound: 'Xbox Classic.wav' });
  await notify(unlock({ notificationType: 'playtime', silent: true }), options('toast'));
  assert.equal(calls.toasts[0][1].toast.soundFile, '');
});

// An emulator's own sound replaces the global one for its games, below a game's own choice.
test('a Windows notification for an emulator game plays that emulator sound', async () => {
  const overlay = { notificationSound: 'Global.wav', notificationSoundRpcs3: 'PS3.wav', notificationSoundXenia: '__none__' };
  const { notify, calls } = loadToaster({ sounds: ECHO_SOUNDS });
  await notify(unlock({ source: 'RPCS3' }), options('toast', { overlay }));
  await notify(unlock({ source: 'Xenia' }), options('toast', { overlay }));
  await notify(unlock({ source: 'Steam' }), options('toast', { overlay }));
  assert.deepEqual(
    calls.toasts.map(([, option]) => option.toast.soundFile),
    ['resolved:PS3.wav', '', 'resolved:Global.wav']
  );
});

test('a game sound still wins over its emulator sound', async () => {
  const { notify, calls } = loadToaster({ sounds: ECHO_SOUNDS, gameSound: 'Xbox Classic.wav' });
  await notify(unlock({ source: 'RPCS3' }), options('toast', { overlay: { notificationSoundRpcs3: 'PS3.wav' } }));
  assert.equal(calls.toasts[0][1].toast.soundFile, 'resolved:Xbox Classic.wav');
});

// The progress sound belongs to the kind of popup, so it wins over a game's own unlock sound.
test('a rare unlock plays its toast sound at the rare volume, a plain one at the main volume', async () => {
  const overlay = { notificationVolumeRare: 40, notificationVolumeXenia: 150 };
  const { notify, calls } = loadToaster({ overlayHost: 'none' });
  await notify(unlock({ rarityPercent: 2.5 }), options('toast', { overlay }));
  await notify(unlock({ achievementName: 'ACH_TWO' }), options('toast', { overlay }));
  await notify(unlock({ achievementName: 'ACH_THREE', source: 'Xenia' }), options('toast', { overlay }));
  assert.deepEqual(calls.toasts.map(([, toastOptions]) => toastOptions.toast.volume), [40, 100, 150]);
});

const TIER_SOUNDS = { ...ECHO_SOUNDS, tierSound: require(path.join(__dirname, '..', 'util', 'notificationSound.js')).tierSound };
const progressEvent = () => unlock({ progress: { current: 3, max: 10 } });

test('a progress notification set to no sound is silent, even for a game with its own sound', async () => {
  const { notify, calls } = loadToaster({ sounds: TIER_SOUNDS, gameSound: 'Xbox Classic.wav' });
  await notify(progressEvent(), options('toast', { overlay: { notificationSound: 'Global.wav', notificationSoundProgress: '__none__' } }));
  assert.equal(calls.toasts[0][1].toast.soundFile, '');
});

test('a progress notification plays the progress sound, and an unlock keeps the unlock sound', async () => {
  const overlay = { notificationSound: 'Global.wav', notificationSoundProgress: 'Tick.wav' };
  const { notify, calls } = loadToaster({ sounds: TIER_SOUNDS });
  await notify(progressEvent(), options('toast', { overlay }));
  await notify(unlock(), options('toast', { overlay }));
  assert.equal(calls.toasts[0][1].toast.soundFile, 'resolved:Tick.wav');
  assert.equal(calls.toasts[1][1].toast.soundFile, 'resolved:Global.wav');
});

test('a toast plays the sound and volume of the tier its popup shows, console grades included', async () => {
  const overlay = { notificationSound: 'Global.wav', notificationSoundGold: 'Gold.wav', notificationSoundSilver: 'Silver.wav', notificationVolumeGold: 60 };
  const { notify, calls } = loadToaster({ sounds: TIER_SOUNDS });
  const send = (fields) => notify(unlock(fields), options('toast', { overlay }));
  await send({ unlockRate: 10, rarityPercent: 10 });
  notify.setRarityGrading(rarityTiers.gradingFrom({ rarityMode: 'trophy' }));
  await send({ unlockRate: 10, rarityPercent: 10 });
  await send({ unlockRate: 40 });
  await send({ unlockRate: 80 });
  await send({ unlockRate: 80, trophyGrade: 'gold' });
  assert.deepEqual(
    calls.toasts.map(([, option]) => [option.toast.soundFile, option.toast.volume]),
    [['resolved:Silver.wav', 100], ['resolved:Gold.wav', 60], ['resolved:Silver.wav', 100], ['resolved:Global.wav', 100], ['resolved:Gold.wav', 60]]
  );
});

test('a progress notification left on "same as unlocks" keeps the game sound', async () => {
  const { notify, calls } = loadToaster({ sounds: TIER_SOUNDS, gameSound: 'Xbox Classic.wav' });
  await notify(progressEvent(), options('toast', { overlay: { notificationSound: 'Global.wav' } }));
  assert.equal(calls.toasts[0][1].toast.soundFile, 'resolved:Xbox Classic.wav');
});

test('a game that only ever worked on toasts is not asked to try the overlay blind', async () => {
  transportMemory.remember('480', { transport: 'toast', reason: policy.REASON.FULLSCREEN_HIDDEN, outcome: 'delivered' });
  // Windows could not answer this time: the memory is all there is to go on.
  const { notify, calls } = loadToaster({ fullscreen: null });
  await notify(unlock(), options('auto'));
  assert.equal(calls.overlays.length, 0);
  assert.equal(calls.toasts.length, 1);
});

/*
  A Windows toast is posted by the app (util/powertoast.js sends the XML over IPC, the app answers
  whether Windows took it). Driven here through the real toast transport with a fake app on the
  channel, so a refusal reaches the same outcomes the PowerShell path produced.
*/
const realToast = require(path.join(__dirname, '..', 'notification', 'transport', 'toast.js'));
const powertoast = require(path.join(__dirname, '..', 'util', 'powertoast.js'));

async function asWindowsChild(answer, run) {
  const saved = { send: process.send, connected: process.connected, aumid: process.env.AW_AUMID };
  const platform = Object.getOwnPropertyDescriptor(process, 'platform');
  const requests = [];
  Object.defineProperty(process, 'platform', { value: 'win32', configurable: true });
  process.env.AW_AUMID = 'AW';
  process.connected = true;
  process.send = (msg) => {
    requests.push(msg);
    if (msg.windowsToast) setImmediate(() => powertoast.reportAppToast({ id: msg.windowsToast.id, ...answer }));
    return true;
  };
  try {
    await run();
  } finally {
    Object.defineProperty(process, 'platform', platform);
    process.send = saved.send;
    process.connected = saved.connected;
    if (saved.aumid === undefined) delete process.env.AW_AUMID;
    else process.env.AW_AUMID = saved.aumid;
  }
  return requests;
}

test('a Windows toast goes to the app as XML and is recorded delivered once Windows shows it', async () => {
  const { notify, calls } = loadToaster({ showToast: realToast });
  const requests = await asWindowsChild({ ok: true }, () => notify(unlock(), options('toast')));
  assert.equal(calls.toasts.length, 1);
  assert.equal(requests.length, 1);
  assert.match(requests[0].windowsToast.xml, /<text><!\[CDATA\[First blood\nWin a game\]\]><\/text>/);
  assert.equal(transportMemory.entryForGame('480').outcome, 'delivered');
});

test('a toast Windows refused is recorded failed, and the balloon rescues it when enabled', async () => {
  const refused = loadToaster({ showToast: realToast });
  await asWindowsChild({ ok: false, reason: 'disabled' }, () => refused.notify(unlock(), options('toast')));
  assert.equal(transportMemory.entryForGame('480').outcome, 'failed');
  assert.equal(refused.calls.balloons.length, 0);

  const rescued = loadToaster({ showToast: realToast });
  const withBalloon = options('toast');
  withBalloon.toast = { ...withBalloon.toast, balloonFallback: true };
  await asWindowsChild({ ok: false, reason: 'disabled' }, () => rescued.notify(unlock(), withBalloon));
  assert.equal(rescued.calls.balloons.length, 1);
  // The icon is found from the toaster's own folder, whatever folder the Watchdog was started in.
  assert.ok(fs.existsSync(rescued.calls.balloons[0].ico), 'the balloon points at an icon that exists');
  assert.equal(transportMemory.entryForGame('480').outcome, 'fallback');
});

test('a toast the app showed while Windows holds popups back is still recorded suppressed', async () => {
  const { notify } = loadToaster({ showToast: realToast, suppressed: true });
  await asWindowsChild({ ok: true }, () => notify(unlock(), options('toast')));
  assert.equal(transportMemory.entryForGame('480').outcome, 'suppressed');
});

/*
  Screenshot souvenirs. A popup can take seconds to show its text (an entry animation, or a queue
  of popups shown one at a time), so the shot waits for the app to say the text is on screen.
*/
const SHOT = { souvenir: { screenshot: true, dir: 'shots', hdr: 'off' } };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
// Moves a mocked clock on, letting what was already pending run before and after.
async function elapse(t, ms) {
  const flush = () => new Promise((resolve) => setImmediate(resolve));
  await flush();
  t.mock.timers.tick(ms);
  await flush();
}
const requestId = (args) => (args.find((arg) => String(arg).startsWith('--notifyId=')) || '').split('=')[1];

test('a souvenir waits until the popup reports its text on screen', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const { notify, calls } = loadToaster();
  await notify(unlock(), options('overlay', SHOT));
  assert.ok(calls.overlays[0].includes('--paintReport=1'), 'the popup must be asked to report when it is painted');

  await elapse(t, 1000);
  assert.equal(calls.shots.length, 0, 'an accepted popup that has not painted yet is not photographed');

  overlayAck.report(requestId(calls.overlays[0]), { stage: 'painted', ok: true, reason: 'preset:settled' });
  await elapse(t, 10);
  assert.equal(calls.shots.length, 1);
  assert.equal(calls.shots[0].achievement, 'First blood');
});

test('the screenshot and the clip taken for an unlock are tied to that achievement', async () => {
  const { notify, calls } = loadToaster();
  const message = unlock();
  await notify(message, options('overlay', SHOT));
  overlayAck.report(requestId(calls.overlays[0]), { stage: 'painted', ok: true, reason: 'preset:settled' });
  await sleep(10);

  assert.deepEqual(
    calls.links.map((link) => [link.name, link.kind]).sort(),
    [
      [message.achievementName, 'clip'],
      [message.achievementName, 'screenshot'],
    ]
  );
});

test('an unlock is captured only the ways its rarity was chosen for', async () => {
  const chosen = { screenshot: true, dir: 'shots', screenshotTiers: 'bronze', clipTiers: 'gold' };
  for (const [rarityPercent, expected] of [[1, ['clip']], [14, ['screenshot']], [90, []]]) {
    const { notify, calls } = loadToaster({ recording: true });
    await notify({ ...unlock(), rarityPercent }, options('overlay', { souvenir: chosen }));
    if (expected.length) overlayAck.report(requestId(calls.overlays[0]), { stage: 'painted', ok: true, reason: 'preset:settled' });
    await sleep(10);
    assert.deepEqual(calls.links.map((link) => link.kind), expected, `${rarityPercent}%`);
  }
});

test('with a recorder running, the clip is cut once the popup is painted, not when it is asked for', async () => {
  const { notify, calls } = loadToaster({ recording: true });
  await notify(unlock(), options('overlay', { souvenir: { screenshot: false } }));
  assert.ok(calls.overlays[0].includes('--paintReport=1'), 'a clip alone asks for the paint report');
  await sleep(50);
  assert.deepEqual(calls.links, [], 'no clip before the popup is painted');
  overlayAck.report(requestId(calls.overlays[0]), { stage: 'painted', ok: true, reason: 'preset:settled' });
  await sleep(10);
  assert.deepEqual(calls.links.map((link) => link.kind), ['clip']);
});

test('a popup that never painted gets no screenshot, but its unlock is still clipped', async () => {
  const { notify, calls } = loadToaster({ recording: true });
  await notify(unlock(), options('overlay', SHOT));
  overlayAck.report(requestId(calls.overlays[0]), { stage: 'painted', ok: false, reason: 'timeout' });
  await sleep(20);
  assert.equal(calls.shots.length, 0, 'an empty screen is no souvenir');
  assert.deepEqual(calls.links.map((link) => link.kind), ['clip']);
});

test('the paint report says when the popup never painted', async () => {
  const id = overlayAck.track(overlayAck.nextId());
  const waiting = overlayAck.whenPainted(id, 500);
  overlayAck.report(id, { stage: 'painted', ok: false, reason: 'no-signal:not-visible' });
  assert.equal(await waiting, `${overlayAck.PAINT_FAILED}no-signal:not-visible`);
});

// Both plans its toast and authorizes no fallback, so the id here exists for the souvenir alone.
test('with no popup coming, the souvenir gives the toast its head start, and adds no toast', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const { notify, calls } = loadToaster({ reply: REPLY.REJECT });
  const started = Date.now();
  await notify(unlock(), options('both', SHOT));
  await elapse(t, 1000);
  assert.ok(calls.overlays[0].includes('--paintReport=1'));
  assert.equal(calls.shots.length, 1);
  assert.ok(calls.shots[0].at - started >= 700, 'the toast shown instead needs a moment to slide in');
  assert.equal(calls.toasts.length, 1, 'an id asked for the souvenir must never authorize a second toast');
});

test('a souvenir beside a Windows notification alone keeps its short fixed delay', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const { notify, calls } = loadToaster();
  const started = Date.now();
  await notify(unlock(), options('toast', SHOT));
  await elapse(t, 1000);
  assert.equal(calls.shots.length, 1);
  assert.ok(calls.shots[0].at - started >= 700, 'the toast needs a moment to slide in');
  assert.equal(calls.overlays.length, 0);
});

test('progress and playtime notifications never ask for a paint report or a screenshot', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const { notify, calls } = loadToaster();
  await notify(unlock({ notificationType: 'playtime', silent: true }), options('overlay', SHOT));
  await elapse(t, 1000);
  assert.equal(calls.overlays[0].includes('--paintReport=1'), false);
  assert.equal(calls.shots.length, 0);
});

test('a popup that shows but never reports painting is photographed after the paint timeout', async () => {
  const id = overlayAck.track(overlayAck.nextId());
  const waiting = overlayAck.whenPainted(id, 60);
  const shown = Date.now();
  overlayAck.report(id, { stage: 'rendered', ok: true, reason: 'shown' });
  assert.equal(await waiting, 'timeout');
  assert.ok(Date.now() - shown >= 55);
});

/*
  The last trophy and the platinum right behind it, shown one at a time (times scaled down: the
  paint timeout stands for 20 s). The platinum's window opens after the paint timeout has passed
  since its request, which used to resolve 'timeout' and shoot the screen before it was drawn.
*/
test('a popup queued behind another is photographed once it paints, however long it waited', async () => {
  const PAINT_MS = 100;
  const trophy = overlayAck.track(overlayAck.nextId());
  const platinum = overlayAck.track(overlayAck.nextId());
  const started = Date.now();
  const settled = (id) => overlayAck.whenPainted(id, PAINT_MS, 5000).then((reason) => ({ reason, at: Date.now() - started }));
  const shots = [settled(trophy), settled(platinum)];
  const later = (ms, id, stage, reason) => setTimeout(() => overlayAck.report(id, { stage, ok: true, reason }), ms);
  later(10, trophy, 'rendered', 'shown');
  later(40, trophy, 'painted', 'preset:settled');
  later(160, platinum, 'rendered', 'shown');
  later(200, platinum, 'painted', 'preset:settled');

  const [first, second] = await Promise.all(shots);
  assert.equal(first.reason, 'preset:settled');
  assert.equal(second.reason, 'preset:settled', 'the queued popup is not shot before it is drawn');
  assert.ok(second.at >= 195, `shot at ${second.at} ms, before the popup painted`);
});

test('a popup whose window never opens gets no souvenir once the queue limit passes', async () => {
  const id = overlayAck.track(overlayAck.nextId());
  assert.equal(await overlayAck.whenPainted(id, 20, 60), `${overlayAck.PAINT_FAILED}never-shown`);
});

test('a paint report for another popup does not release this one', async () => {
  const mine = overlayAck.track(overlayAck.nextId());
  const other = overlayAck.track(overlayAck.nextId());
  const waiting = overlayAck.whenPainted(mine, 200);
  overlayAck.report(other, { stage: 'painted', ok: true, reason: 'content:settled' });
  overlayAck.report(mine, { stage: 'rendered', ok: true, reason: 'shown' });
  setTimeout(() => overlayAck.report(mine, { stage: 'painted', ok: true, reason: 'no-signal:limit' }), 20);
  assert.equal(await waiting, 'no-signal:limit');
});

/*
  Notifications turned off for one game (Game settings): its popups, toasts and their sounds stop,
  whatever the kind, while every other game keeps them. The feed for OBS, the Steam bridge and the
  souvenirs carry on, since they show nothing on the player's screen.
*/
test('a game with notifications off gets no popup or toast of any kind, while another game still does', async () => {
  const logs = [];
  const { notify, calls } = loadToaster({ mutedGames: ['480', 'uplay-55'], logs });
  for (const mode of ['auto', 'overlay', 'toast', 'both']) {
    await notify(unlock(), options(mode));
    await notify(unlock({ notificationType: 'progress', progress: { current: 3, max: 10 } }), options(mode));
    await notify(unlock({ notificationType: 'platinum', realPlatinum: true }), options(mode));
    await notify(unlock({ notificationType: 'playtime', silent: true }), options(mode));
    await notify(unlock({ appid: 'uplay-55' }), options(mode));
  }
  assert.deepEqual([calls.overlays.length, calls.toasts.length, calls.balloons.length], [0, 0, 0]);
  assert.equal(logs.filter((line) => /notifications are off for 480/.test(line)).length, 16, 'one line per skipped notification');
  assert.ok(logs.some((line) => /notifications are off for uplay-55, achievement not shown/.test(line)));
  assert.equal(transportMemory.entryForGame('480'), null, 'nothing was delivered, so nothing is learnt');

  await notify(unlock({ appid: '620' }), options('both'));
  await notify(unlock({ appid: '620', notificationType: 'progress', progress: { current: 3, max: 10 } }), options('toast'));
  await notify(unlock({ appid: '620', notificationType: 'playtime', silent: true }), options('toast'));
  assert.equal(calls.overlays.length, 1);
  assert.equal(calls.toasts.length, 3);
});

test('a game with notifications off still reaches the OBS feed and the Steam bridge, never a Steam toast', async () => {
  const { notify, calls } = loadToaster({ mutedGames: ['480'] });
  await notify(unlock(), options('auto', { transport: { mode: 'auto', websocket: true } }));
  assert.equal(calls.bridge.length, 1);
  assert.equal(calls.broadcasts.length, 1, 'the stream overlay still shows it');
  assert.equal(calls.broadcasts[0].skippedDecky, true, 'the Decky plugin would draw it in game');

  await inGameMode(async () => {
    const deck = loadToaster({ mutedGames: ['480'], decky: { accepts: true } });
    await deck.notify(unlock(), options('auto', { transport: { mode: 'auto', websocket: true } }));
    assert.deepEqual([deck.calls.decky.length, deck.calls.overlays.length, deck.calls.toasts.length], [0, 0, 0]);
  });
});

test('a game with notifications off still gets its screenshot souvenir', async () => {
  const { notify, calls } = loadToaster({ mutedGames: ['480'] });
  await notify(unlock(), options('overlay', SHOT));
  await sleep(1000);
  assert.equal(calls.overlays.length, 0);
  assert.equal(calls.shots.length, 1);
  assert.deepEqual(calls.links.map((link) => link.kind).sort(), ['clip', 'screenshot']);
});
