'use strict';

/*
  The Game Health panel of the game screen, lifted out of app.js so that file holds the library and
  the game screen and nothing else. This is a classic page script like the rest of ui/: it shares
  one global lexical scope with app.js, so the helpers below stay reachable by name from the click
  handlers there, and `path`, `appPath`, `remote`, `debug`, `gameList` and `t` come from the scripts
  the page loads first. Everything that decides a state, an explanation or an action still lives in
  util/gameHealth.js, where it can be tested without a window.
*/

// The per-game report behind the tools button. Signal collection lives here (needs the renderer's
// game list, config, userData paths); every state/explanation/action decision is in util/gameHealth.js so it can be tested headless.
const gameHealth = require(path.join(appPath, 'util/gameHealth.js'));
const healthToolCaches = require(path.join(appPath, 'util/toolCaches.js'));
const gameHealthRepair = require(path.join(appPath, 'util/gameHealthRepair.js'));
const runtimeSwitchUndo = require(path.join(appPath, 'util/runtimeSwitchUndo.js'));
const { createHealthIgnoreStore } = require(path.join(appPath, 'util/healthIgnoreStore.js'));
// Libraries whose unlocks come from the platform itself. Their watchdog watcher polls the account,
// so none of the process-tracking or Steam-emulator reasoning applies to them.
const { isOfficialPlatformSource } = require(path.join(appPath, 'util/achievementResetTargets.js'));
const nemirtingasEpic = require(path.join(appPath, 'util/nemirtingasEpic.js'));
const coldClient = require(path.join(appPath, 'util/coldClient.js'));
const emulatorReadiness = require(path.join(appPath, 'util/emulatorReadiness.js'));
// The schema-only rewrite, the separate settings step and the definitions they compare with (#194, #196).
const ghSchemaFiles = require(path.join(appPath, 'parser/gbeSchema.js'));
const repairAll = require(path.join(appPath, 'util/repairAll.js'));
const ghSettingsStep = require(path.join(appPath, 'parser/gbeSettingsStep.js'));
const ghSchemaReference = require(path.join(appPath, 'parser/schemaReference.js'));
const runeSeed = require(path.join(appPath, 'parser/runeSeed.js'));
const reframeworkStorage = require(path.join(appPath, 'util/reframeworkStorage.js'));

// Whether the schema rewrite takes its definitions from generate_emu_config (Settings > Advanced).
function ghUsesGenerator() {
  return !!(app.config && app.config.emulator && app.config.emulator.steamSettingsMode === 'advanced');
}

// Tab labels re-applied on every open, not once at startup: the panel outlives a language change.
function applyGameConfigTabLabels() {
  $('#game-config-tab-health').text(t('game-config-tab-health', 'Health', 'État'));
  $('#game-config-tab-exe').text(t('game-config-tab-exe', 'Executable', 'Exécutable'));
  $('#game-config-tab-notification').text(localeText('settings.sideMenu.notification'));
  // The Executable tab: set here rather than once at startup, so a language change reaches it too.
  $('#launch-args-label').html(`<i class="fas fa-terminal"></i> ${escapeHtml(t('launch-args-label', 'Launch arguments:', 'Arguments de lancement :'))}`);
  $('#game-config .constant').attr('data-placeholder', t('game-config-placeholder', 'No executable chosen yet', 'Aucun exécutable choisi'));
  const pickLabel = t('choose-the-game-executable', 'Choose the game executable', "Choisir l'exécutable du jeu");
  $('#game-config .edit').attr({ title: pickLabel, 'aria-label': pickLabel });
  $('#game-config .unlink').attr('title', t('game-config-unlink', 'Unlink executable', "Dissocier l'exécutable"));
  $('#game-notification-shown-label').text(localeText('dialogs.game-notifications-toggle'));
  $('#game-notification-shown option[value="on"]').text(localeText('onboarding.enabled'));
  $('#game-notification-shown option[value="off"]').text(localeText('onboarding.disabled'));
  $('#game-notification-preset-label').text(localeText('dialogs.game-notification-preset-title'));
  $('#game-notification-use-global').text(localeText('dialogs.game-notification-use-global'));
  $('#game-notification-position-label').text(localeText('settings.notification.option.overlayPosition'));
  $('#game-notification-sound-label').text(localeText('settings.notification.option.overlaySound'));
  $('#game-notification-scale-label').text(localeText('settings.notification.option.overlayScale'));
  $('#game-notification-position option[value=""], #game-notification-sound option[value=""], #game-notification-scale option[value=""]').text(
    localeText('settings.notification.option.presetSameAsMain')
  );
  $('#game-notification-sound option[value="__none__"]').text(localeText('settings.notification.option.soundNone'));
  $('#game-notification-sound option[value="__random__"]').text(localeText('settings.notification.option.overlayRandomSound'));
  const repositionLabel = localeText('settings.notification.option.reposition');
  $('#game-notification-reposition').attr({ title: repositionLabel, 'aria-label': repositionLabel });
  $('#game-notification-test-title').text(localeText('settings.notification.title.test'));
  const labels = {
    toast: localeText('settings.notification.test.achievement'),
    bronze: localeText('dialogs.trophy-bronze'),
    silver: localeText('dialogs.trophy-silver'),
    gold: localeText('dialogs.trophy-gold'),
    rare: localeText('settings.notification.test.rare'),
    progress: localeText('settings.notification.test.progress'),
    playtime: localeText('settings.notification.test.playtime'),
    platinum: localeText('settings.notification.test.platinum'),
  };
  $('#game-notification-tests [data-notification-kind]').each(function () {
    $(this).find('span').text(labels[$(this).attr('data-notification-kind')] || '');
  });
}

function gameNotificationSettingsFromPanel() {
  const root = $('#game-notifications');
  const settings = {
    preset: $('#game-notification-preset').val() || '',
    position: $('#game-notification-position').val() || '',
    sound: $('#game-notification-sound').val() || '',
    scale: $('#game-notification-scale').val() || '',
    muted: $('#game-notification-shown').val() === 'off',
  };
  if (settings.position === 'custom') {
    try {
      settings.customPosition = JSON.parse(root.attr('data-custom-position') || 'null');
    } catch {}
  }
  // `muted` is always named: left out, a save keeps the stored value and "on" could never be chosen again.
  return { ...gameNotificationPreset.normalizeSettings(settings), muted: settings.muted };
}

// The other choices only matter while the game's notifications are on: folded away and out of the tab order otherwise.
function showGameNotificationDetails(shown) {
  $('#game-notifications').toggleClass('is-muted', !shown);
  $('#game-notification-details').prop('inert', !shown);
}

function applyGameNotificationPanelSettings(value) {
  const settings = gameNotificationPreset.normalizeSettings(value);
  $('#game-notifications').attr(
    'data-custom-position',
    settings.customPosition ? JSON.stringify(settings.customPosition) : ''
  );
  $('#game-notification-shown').val(settings.muted ? 'off' : 'on');
  showGameNotificationDetails(!settings.muted);
  $('#game-notification-preset').val(settings.preset || '');
  $('#game-notification-position').val(settings.position || '');
  $('#game-notification-sound').val(settings.sound || '');
  $('#game-notification-scale').val(settings.scale == null ? '' : String(settings.scale));
}

async function loadGameNotificationSettings(appid) {
  const root = $('#game-notifications');
  const controls = root.find('select');
  const reposition = $('#game-notification-reposition');
  root
    .attr('data-appid', String(appid))
    .attr('data-loaded', 'false')
    .attr('data-saved-settings', '{}')
    .attr('data-custom-position', '');
  controls.val('').prop('disabled', true);
  reposition.prop('disabled', true);
  try {
    const [listed, sounds, saved] = await Promise.all([
      ipcRenderer.invoke('list-presets'),
      ipcRenderer.invoke('list-sounds'),
      ipcRenderer.invoke('game-preset:get', String(appid)),
    ]);
    if (String($('#game-config .header').attr('title')) !== String(appid)) return;
    const sameAsMain = localeText('settings.notification.option.presetSameAsMain');

    const names = [...new Set((Array.isArray(listed) ? listed : []).map(String).filter(Boolean))];
    const select = $('#game-notification-preset');
    select.find('option:not([value=""])').remove();
    names.forEach((name) => select.append($('<option>').attr('value', name).text(name)));

    const position = $('#game-notification-position').empty().append($('<option>').attr('value', '').text(sameAsMain));
    $('#option_overlayPosition option').each(function () {
      position.append($('<option>').attr('value', $(this).attr('value')).text($(this).text()));
    });
    const scale = $('#game-notification-scale').empty().append($('<option>').attr('value', '').text(sameAsMain));
    $('#option_overlayScale option').each(function () {
      scale.append($('<option>').attr('value', $(this).attr('value')).text($(this).text()));
    });
    const sound = $('#game-notification-sound').empty().append($('<option>').attr('value', '').text(sameAsMain));
    sound.append(
      $('<option>').attr('value', gameNotificationPreset.SOUND_NONE).text(localeText('settings.notification.option.soundNone')),
      $('<option>').attr('value', gameNotificationPreset.SOUND_RANDOM).text(localeText('settings.notification.option.overlayRandomSound'))
    );
    (Array.isArray(sounds) ? sounds : []).forEach((name) =>
      sound.append($('<option>').attr('value', name).text(String(name).replace(/\.[^.]+$/, '')))
    );

    const stored = gameNotificationPreset.normalizeSettings(saved);
    const raw = stored.preset || '';
    const alias = notificationPreset.legacyPresetAlias(raw);
    stored.preset = names.includes(raw) ? raw : alias && names.includes(alias) ? alias : '';
    const hasOption = (element, value) =>
      element
        .find('option')
        .toArray()
        .some((option) => String(option.value) === String(value));
    if (!hasOption(position, stored.position || '')) delete stored.position;
    if (!hasOption(scale, stored.scale == null ? '' : stored.scale)) delete stored.scale;
    if (!hasOption(sound, stored.sound || '')) delete stored.sound;
    applyGameNotificationPanelSettings(stored);
    const shown = gameNotificationSettingsFromPanel();
    root.attr('data-saved-settings', JSON.stringify(shown)).attr('data-loaded', 'true');
    controls.prop('disabled', false);
    reposition.prop('disabled', false);
  } catch (err) {
    debug.log(`[game-preset] could not load ${appid} => ${formatErr(err)}`);
    if (String($('#game-config .header').attr('title')) === String(appid)) {
      applyGameNotificationPanelSettings({});
      root.attr('data-saved-settings', '{}').attr('data-loaded', 'true');
      controls.prop('disabled', false);
      reposition.prop('disabled', false);
    }
  }
}

/*
  The panel is centred, so a change of height would jump both edges at once. Its height follows its
  content through a CSS transition instead: a tab switch, a report arriving, Technical details
  unfolding. The parts are sized by their own content, never by the box, so this cannot loop.
*/
let gameConfigHeightObserver = null;
function followGameConfigHeight() {
  const box = document.querySelector('#game-config .box');
  if (gameConfigHeightObserver || !box || typeof ResizeObserver === 'undefined') return;
  const parts = [...box.children];
  gameConfigHeightObserver = new ResizeObserver(() => {
    const natural = parts.reduce((sum, el) => sum + el.offsetHeight, 0);
    if (!natural) return;
    const borders = getComputedStyle(box).boxSizing === 'border-box' ? box.offsetHeight - box.clientHeight : 0;
    box.style.height = `${natural + borders}px`;
  });
  parts.forEach((el) => gameConfigHeightObserver.observe(el));
}

function setGameConfigView(view) {
  followGameConfigHeight();
  $('#game-config-tabs button').each(function () {
    const active = $(this).attr('data-gc-view') === view;
    $(this).toggleClass('active', active).attr('aria-selected', String(active));
  });
  $('#game-config .content').each(function () {
    $(this).toggleClass('active', $(this).attr('data-view') === view);
  });
  $('#game-config').attr('data-gc-view', view);
  // Save belongs to the executable form. The other views either report state or auto-save.
  const editing = view === 'exe-config';
  $('#btn-game-config-save').toggle(editing);
  // With no Save beside it there is nothing to cancel, so the single button closes the panel.
  $('#btn-game-config-cancel').text(editing ? t('cancel', 'Cancel', 'Annuler') : t('close', 'Close', 'Fermer'));
}

// Everything Game Health reasons about, read once per panel open. Anything unavailable stays absent
// rather than guessed at, since deriveHealth() reports only on the signals it is given.
// `readOnly` is for the tile dots refreshed in the background: nothing on disk is touched.
// When the emulator was last put in place: its newest dll, in ms, 0 when none can be read. Not
// steam_settings, whose folder date moves whenever AW Next rewrites a file in it.
function emulatorSetupAt(files) {
  let newest = 0;
  for (const file of files) {
    try {
      newest = Math.max(newest, fs.statSync(file).mtimeMs);
    } catch {
      /* gone since the walk */
    }
  }
  return newest;
}

function safeNemirtingasDiagnose(gameDir, launchArgs) {
  try {
    return nemirtingasEpic.diagnose({ gameDir, launchArgs });
  } catch (err) {
    debug.log(`[health] Nemirtingas Epic check failed for ${gameDir} => ${formatErr(err)}`);
    return null;
  }
}

/*
  What the ColdClient row needs: the loader's own problem, whether Play could start it instead of the
  exe (Windows only, and only for the exe Play starts today) and whether it already does.
*/
function coldClientSignal(loader, { gameDir, appid, exe, launchLoader }) {
  let report = null;
  try {
    report = coldClient.diagnose({ loaderDir: loader.dir, gameDir, appid });
  } catch (err) {
    debug.log(`[health] ColdClient check failed for ${loader.dir} => ${formatErr(err)}`);
  }
  if (!report) return { problem: '', launchable: false, viaLoader: false };
  return {
    problem: report.problem,
    exe: report.exe,
    exeArch: report.exeArch,
    appId: report.appId,
    loader: report.loader,
    launchable: process.platform === 'win32' && coldClient.startsExe(report, exe),
    viaLoader: !!launchLoader && process.platform === 'win32',
  };
}

// The scan host's answer for one of its folder walks, or the walk done here when it has none.
function fromProbe(entry, walkHere) {
  return entry && !entry.error ? entry.value : walkHere();
}

// `askSteam` lets a report fetch the counters the cached schema lacks: too many requests for the dots.
async function collectGameHealthSignals(appid, { readOnly = false, askSteam = !readOnly } = {}) {
  const game = gameList.find((g) => g.appid == appid) || {};
  let cfg = { exe: '', args: '' };
  try {
    cfg = (await exeList.get(appid)) || cfg;
  } catch (err) {
    debug.log(`[health] exeList lookup failed for ${appid} => ${formatErr(err)}`);
  }

  // steam.js stamps this on the cached schema every time it re-reads the list from Steam.
  const achievementsCheckedAt = Number(game.descBackfilledAt) || 0;
  const exe = cfg.exe || (game.exeConfident ? game.exe : '') || '';
  const exeExists = !!exe && fs.existsSync(exe);

  /*
    A known executable is a known install folder: the scan resolves gameDir from the library it
    found the game in, so a game only known through its emulator save folder (or one the user
    located by hand) had none, and every check below that needs the folder - the emulator setup,
    the Uplay layer, the crack loader - was skipped as if the game were not installed at all.
  */
  let gameDir = game.gameDir || '';
  let gameDirExists = !!gameDir && fs.existsSync(gameDir);
  if (exeExists) {
    const derived = await resolveGameDirFromExe(exe);
    /*
      Also taken when it is a separate install nested in the scanned folder (a repack shipping the
      base game with an Enhanced Edition inside it), or a sibling of it (a launcher folder beside the
      game's, MGS4): the setup that matters is the one the configured executable loads.
    */
    const chosen = exeDetect.installDirForConfiguredExe({ gameDir, gameDirExists, derived });
    if (chosen && chosen !== gameDir) {
      gameDir = derived;
      gameDirExists = true;
      // Carried into the in-memory game as well: the repairs offered by this report, "Open the game
      // folder" and the appid fix all read game.gameDir, and would still act on nothing.
      game.gameDir = derived;
    }
  }
  const source = String(game.source || '');
  const system = String(game.system || '');
  // A mod, port or runtime with its own state file: no emulator or crack here to diagnose.
  const ownRuntime = sourceIdentity.hasOwnRuntime(source);

  const forced = emulatorSourceOverride.get(appid);
  // Walks the game folder, so asked once: a big install (a port's romfs) took a quarter second a walk.
  const usesUplayLayer = !ownRuntime && uplayR2.isUplayR2Game(game, appid);
  // A hand-added game says nothing about Uplay in its source; a Uplay crack in its folder does.
  const isUbisoft = ownRuntime ? false : forced === 'ubisoft' ? true : forced === 'steam' ? false : uplayR2.isUbisoftGame(game, appid) || usesUplayLayer;
  // Console records read their unlocks from their own emulator's trophy/achievement store.
  const isConsole = !!system && system !== 'uplay';
  const writableAppid = ghWritableAppid(appid, game);

  // Where this game's unlocks are ACTUALLY read from, as resolved during the scan. This is the only
  // honest way to tell which mechanism a game uses: the source label cannot, because CODEX, RUNE,
  // OnlineFix, SmartSteamEmu, TENOKE and Goldberg SocialClub are all Steam emulators that keep
  // their saves in completely different places, and none of them wants a steam_settings folder.
  const saveSources = (Array.isArray(game.dataPaths) && game.dataPaths.length ? game.dataPaths : game.dataPath ? [{ source, path: game.dataPath }] : [])
    .filter((entry) => entry && entry.path)
    .map((entry) => ({ source: entry.source || source, path: entry.path, exists: fs.existsSync(entry.path) }));
  const readsGoldbergSave = saveSources.some((entry) => /[\\/](gse saves|goldberg steamemu saves)[\\/]/i.test(entry.path));

  // A repaired Uplay R1/R2 game writes unlocks to a GSE Saves folder AW Next picked itself, so that
  // save alone proves nothing about Goldberg unless a dual-layer repack has real evidence of its own
  // (usesUplayLayer, above).

  // A folder served by a known crack loader (ALI213, OnlineFix, TENOKE, SmartSteamEmu, ...) supplies
  // its own Steam emulation, so measuring it against Goldberg would misreport "no achievement list".
  // The background dots have the scan host walk the folder (scanHost comes from app.js, through the
  // page's shared scope): those walks are most of this report's disk reads, and they used to stall
  // the window right after every scan. The panel the user opens still reads here.
  const probe = readOnly && gameDirExists ? await scanHost.probeGameFolder(gameDir, cfg.args) : null;
  // With the GOG fix in place (game.universeLan), a Steam emulator left in the folder records nothing.
  const gogFixLoader = game.universeLan ? { name: 'UniverseLAN', replaceable: false } : null;
  const foreignLoader = gameDirExists && !ownRuntime ? gogFixLoader || fromProbe(probe && probe.crackLoader, () => crackLoaderDetect.detectWorkingCrackLoader(gameDir)) : null;

  // Only diagnose a Goldberg/GBE setup when one is actually there: a steam_settings folder or a
  // replaced steam_api dll on disk, or a save already being read out of GSE/Goldberg.
  let goldbergReport = null;
  let readiness = [];
  let emulated = false;
  // ColdClient is GBE underneath: its own steam_settings is diagnosed, the game stays loader-served.
  const coldClientServed = !!foreignLoader && foreignLoader.name === 'ColdClient';
  if (!isConsole && !ownRuntime && !isUbisoft && (!foreignLoader || coldClientServed) && gameDirExists) {
    try {
      const emu = fromProbe(probe && probe.emulator, () => goldberg.detectEmulator(gameDir));
      const hasSetupOnDisk = gameHealth.hasEmulatorSetup(emu, {
        runsOnSteam: isOfficialPlatformSource(source) || sourceIdentity.isGreenLuma(source),
        isEmulatorDll: crackLoaderDetect.isEmulatorDll,
      });
      if (coldClientServed || hasSetupOnDisk || (readsGoldbergSave && !usesUplayLayer)) {
        emulated = !coldClientServed;
        // Asked once and cached a week; a dot reads that cache, so it says what the panel said.
        await require(path.join(appPath, 'parser/statProgress.js')).attachOfficialCounters(game, writableAppid, { cacheDir: getUserDataPath(), cachedOnly: !askSteam }).catch((err) => {
          debug.log(`[health] official counters failed for ${writableAppid} => ${formatErr(err)}`);
          return 0;
        });
        const report = goldberg.diagnose({
          gameDir,
          appid: writableAppid,
          schema: game,
          exe: exeExists ? exe : '',
          // Cached only: opening the panel never runs the generator or waits on the network for it.
          reference: ghSchemaReference.cached({ appid: writableAppid, cacheDir: getUserDataPath() }),
          canGenerate: ghUsesGenerator() && ghSchemaReference.generatorSignedIn(healthToolCaches.toolCacheDir(getUserDataPath(), 'emuConfig')),
        });
        /*
          Which build sits in each folder the emulator could be loaded from. A count of dlls and a
          list of folders cannot tell a landed fix from one that went to the wrong place: both read
          the same when the release shipped its own emulator where AW Next expected the original.
        */
        const runtimeDlls = gbeInstaller.describeRuntimeDlls({
          dllDirs: [...(report.engineDllDirs || []), ...(report.dllDirs || [])],
          cacheDir: healthToolCaches.toolCacheDir(getUserDataPath(), 'gbeFork'),
        });
        goldbergReport = {
          ...report,
          dllCount: emu.dll.length,
          runtimeDlls,
          setupAt: emulatorSetupAt(gameHealth.setupFiles(emu.dll, report.proxiedRuntimes)),
          // AW Next wrote this setup: what it should have written is then a defect when absent.
          awManaged: awManagedConfig.inspect(report.steamSettings).managed,
        };
        readiness = emulatorReadiness.inspect({
          gameDir,
          exe: exeExists ? exe : '',
          dllDirs: [...(report.dllDirs || []), ...(report.engineDllDirs || [])],
          layoutDirs: crackLoaderDetect.engineDllDirs(gameDir),
          proxied: (report.proxiedRuntimes || []).length > 0,
        });
      }
    } catch (err) {
      debug.log(`[health] goldberg diagnose failed for ${appid} => ${formatErr(err)}`);
    }
  }

  let uplayReport = null;
  if (usesUplayLayer && gameDirExists) {
    try {
      // Undo, before anything is reported, a Ticket line an earlier AW Next build wrote into a
      // folder whose loader has no Ticket setting to read it from. It never did anything, and the
      // panel would otherwise show a warning and a button for a setting that was never real.
      if (!readOnly && uplayR2.removeUnsupportedTicket(gameDir)) debug.log(`[health] ${appid} removed a Ticket line this loader cannot read`);
      const identity = uplayR2.resolveGameIdentity({ ...game, appid, gameDir }, appid);
      uplayReport = uplayR2.diagnose({ gameDir, appid, name: game.name, mapping: identity.mapping });
    } catch (err) {
      debug.log(`[health] uplay R2 diagnose failed for ${appid} => ${formatErr(err)}`);
    }
  }

  const counters = await readProgressCounters({ appid: writableAppid, saveSources, steamSettings: goldbergReport && goldbergReport.steamSettings });

  const indexEntry = gameIndex.get(appid);
  let playtime = { playtime: 0, lastplayed: 0 };
  try {
    playtime = await PlaytimeTracking(appid);
  } catch (err) {
    debug.log(`[health] playtime read failed for ${appid} => ${formatErr(err)}`);
  }

  return {
    appid,
    ignored: healthIgnores().get(appid),
    steamappid: game.steamappid || '',
    name: game.name || '',
    // 'gog' is the label of both emulators that stand in for Galaxy: the save says which one.
    source: source === 'gog' && saveSources.some((entry) => /[\\/]UniverseLANData[\\/]?$/i.test(entry.path)) ? 'UniverseLAN' : source,
    system,
    manual: !!game.manual,
    // A card whose reader found nothing recording its unlocks (GTA VI with no achievement mod).
    noUnlockSource: !game.manual && !!game.noUnlockSource,
    unconfigured: !!game.unconfigured,
    // A crack that never writes down an unlock (Razor1911's GTA IV), named by the parser.
    noAchievementRecord: game.noAchievementRecord || '',
    isUbisoft,
    // A Uplay layer in the folder: the GBE fix never rewrites such a folder, so Health must not offer it.
    ubisoftSteam: !ownRuntime && !isUbisoft && forced !== 'steam' && gameDirExists && uplayR2.detectEmulator(gameDir).type !== 'none',
    installed: !!game.installed,
    gameDir,
    gameDirExists,
    exe,
    exeExists,
    achievements: {
      total: (game.achievement && game.achievement.total) || 0,
      unlocked: (game.achievement && game.achievement.unlocked) || 0,
      // Set only where Steam actually answered "this game publishes none" - see achievements.js.
      none: !!(game.achievement && game.achievement.none),
    },
    emulated,
    achievementsCheckedAt,
    saveSources,
    // RUNE's list, read so an empty (#246) or partial (#278) one can be named.
    runeSave: (() => {
      const dir = runeSaveDirOf(game);
      const names = ((game.achievement && game.achievement.list) || []).map((entry) => entry && entry.name).filter(Boolean);
      return dir ? { dir, listed: runeSeed.listedCount(dir), missing: runeSeed.missingNames(dir, names).length } : null;
    })(),
    // DLC settings are offered only when Settings lets AW Next manage DLC.
    manageDlc: !!(app.config && app.config.emulator && app.config.emulator.manageDlc === true),
    goldberg: goldbergReport,
    readiness,
    uplay: uplayReport,
    // Whether the achievement proxy can be offered here: Settings turns it on, the loaders can take it.
    uplayProxy: uplayReport && !uplayReport.proxy ? uplayProxyOfferSignal(gameDir) : null,
    // Which crack loader is already serving this game, if any: it decides whether a Uplay setup in
    // the same folder is broken or simply unused.
    // `replaceable` says whether swapping steam_api for GBE Fork would be a complete change: it
    // gates the one action the panel offers over a folder AW cannot otherwise diagnose.
    crackLoader: foreignLoader
      ? {
          name: foreignLoader.name,
          replaceable: foreignLoader.replaceable === true,
          ...(foreignLoader.replacedBy ? { replacedBy: foreignLoader.replacedBy } : {}),
          ...(goldberg.offlineModeIn(loaderSteamSettings(foreignLoader)) ? { offline: true } : {}),
          // cfg.exe, not the detected one: the loader action writes beside that exeList entry.
          ...(coldClientServed ? { coldClient: coldClientSignal(foreignLoader, { gameDir, appid: writableAppid, exe: cfg.exe, launchLoader: cfg.loader }) } : {}),
        }
      : null,
    // A folder set up with the Nemirtingas Epic emulator, and what it still needs before it saves (#112).
    nemirtingasEpic: gameDirExists && !ownRuntime ? fromProbe(probe && probe.nemirtingasEpic, () => safeNemirtingasDiagnose(gameDir, cfg.args)) : null,
    // Console emulators (RPCS3/ShadPS4/Xenia) and the official platform libraries are followed by
    // their own watchers, not by the process monitor, so a missing gameIndex entry means nothing
    // for them and must not be reported as a fault.
    // A recompiled Xbox 360 game is a native PC program, and its play time comes from the process.
    officialPlatform: isOfficialPlatformSource(source),
    steamClientServed: steamClientRecords(source, appid),
    // A hand-added copy with no emulator is offered the fix too; its dot does not change, so the tiles skip the walk.
    gogCopy: (emulated || (game.manual && !readOnly)) && gameDirExists ? gogCopySignal(gameDir, exeExists ? exe : '', saveSources, game.steamappid || writableAppid) : null,
    spacewar: gameDirExists && !ownRuntime && crackLoaderDetect.runsAsSpacewar([gameDir, exe ? path.dirname(exe) : '']),
    processTracking: (!isConsole || source === 'Xbox 360 Recomp') && !isOfficialPlatformSource(source),
    tracking: { indexed: !!indexEntry, binary: (indexEntry && indexEntry.binary) || '' },
    notifications: {
      transport: (app.config && app.config.notification_transport && app.config.notification_transport.mode) || 'auto',
      progressMuted: progressMute.isMuted(appid),
      steamClient: !!(app.config && app.config.notification && app.config.notification.steamClient),
      // What the Watchdog observed last time it announced something for this game. Absent until it
      // has actually delivered one, and never guessed at from the setting.
      effective: notificationHealth.forGame(appid),
    },
    playtime: { total: playtime.playtime || 0, lastPlayed: playtime.lastplayed || 0 },
    counters,
  };
}

// A GOG copy whose Steam emulator has never written a file, and whose program does not load Steam's dll.
function gogCopySignal(gameDir, exe, saveSources, steamAppid) {
  const loadsSteam = !!exe && require(path.join(appPath, 'util/pe.js')).readImportNames(exe).some((name) => /^steam_api(64)?\.dll$/i.test(name));
  const copy = loadsSteam || saveSources.some(holdsSave) ? null : gogUniverseLan.plainGogCopy(gameDir, { exe, steamAppid });
  return copy ? { fixable: true } : null;
}

// Whether the emulator wrote in this save. The empty folders and the locked list AW Next leaves there
// with the GBE fix are not its writing.
function holdsSave(entry) {
  // UniverseLAN is the GOG fix's own save, not a Steam emulator's: it can be applied again after an undo.
  if (/[\\/]UniverseLANData[\\/]?$/i.test(entry.path)) return false;
  try {
    if (!fs.statSync(entry.path).isDirectory()) return true;
    const seed = require(path.join(appPath, 'util/runtimeSaveSeed.js'));
    const list = path.join(entry.path, 'achievements.json');
    const ours = seed.isUntouchedSeed(list) ? [list, seed.markerFile(list)] : [];
    return fs.readdirSync(entry.path, { recursive: true, withFileTypes: true }).some((item) => !item.isDirectory() && !ours.includes(path.join(item.parentPath, item.name)));
  } catch {
    return false;
  }
}

/*
  The install the GOG fix would change for this game, or null: asked by the right-click menu, which is
  built synchronously, and by APPLY_GOG_FIX. A copy without GOG's marker is held to what Game Health
  asks: not a store copy, and no save written by a Steam emulator.
*/
function gogFixTarget(appid, game) {
  if (!game || !game.gameDir) return null;
  const source = String(game.source || '');
  // Before the walk of the whole folder that a copy without the marker needs.
  if ((isOfficialPlatformSource(source) || sourceIdentity.isGreenLuma(source)) && !gogUniverseLan.findGogInstallRoot(game.gameDir)) return null;
  const steamAppid = game.steamappid || ghWritableAppid(appid, game);
  const target = gogUniverseLan.findFixTarget({ gameDir: game.gameDir, exe: configuredExeOf(game) || game.exe || '', steamAppid });
  if (!target || target.gogAppId) return target;
  const saves = [...(Array.isArray(game.dataPaths) ? game.dataPaths : []), { path: game.dataPath }].filter((entry) => entry && entry.path);
  if (saves.some(holdsSave)) return null;
  return { ...target, steamAppid, name: game.name || '' };
}

// Steam writes appcache/stats/UserGameStats_<account>_<appid>.bin only for a game it runs on this
// PC, bought or added through SteamTools: the proof that the Steam client keeps its unlocks.
function steamClientRecords(source, appid) {
  if (!/^steam\s*\(/i.test(String(source || '')) || !/^\d+$/.test(String(appid || ''))) return false;
  try {
    const clientDir = require(path.join(appPath, 'parser/steamLibrary.js')).steamClientDir();
    if (!clientDir) return false;
    const statsFile = new RegExp(`^UserGameStats_\\d+_${appid}\\.bin$`, 'i');
    return fs.readdirSync(path.join(clientDir, 'appcache', 'stats')).some((name) => statsFile.test(name));
  } catch (err) {
    debug.log(`[health] Steam stats unreadable for ${appid} => ${formatErr(err)}`);
    return false;
  }
}

/*
  Whether this game's save keeps stats apart from its unlocks, and where the table that turns those
  stats into "37/50" comes from. Read-only: the Steam client's schema is not copied here, the scan
  does that.
*/
async function readProgressCounters({ appid, saveSources, steamSettings }) {
  try {
    const statProgressLib = require(path.join(appPath, 'parser/statProgress.js'));
    const stats = Math.max(0, ...saveSources.map((entry) => statProgressLib.countSaveStats(entry.path)));
    if (stats <= 0) return null;
    const steamPath = await require(path.join(appPath, 'parser/steam.js'))
      .getSteamPath()
      .catch(() => '');
    const found = statProgressLib.findProgressSchema({
      appid,
      localSchema: steamSettings ? goldberg.readLocalSchema(steamSettings) : [],
      steamStatsDir: steamPath ? path.join(steamPath, 'appcache', 'stats') : null,
      cacheDir: getUserDataPath(),
    });
    // Only asked when nothing local answers: a game Steam gives no counter needs no fetch button.
    const official = found.origin ? null : await statProgressLib.officialProgressCount(appid, { cacheDir: getUserDataPath() });
    return {
      stats,
      count: found.schema.length,
      source: found.origin,
      official,
      canFetch: /^[0-9]+$/.test(String(appid || '')),
    };
  } catch (err) {
    debug.log(`[health] progress counters unreadable for ${appid} => ${formatErr(err)}`);
    return null;
  }
}

function gameHealthStateLabel(state) {
  if (state === gameHealth.STATE.READY) return t('gh-state-ready', 'Ready', 'Prêt');
  if (state === gameHealth.STATE.NOT_TRACKING) return t('gh-state-not-tracking', 'Not tracking', 'Non suivi');
  if (state === gameHealth.STATE.PLAYTIME_ONLY) return t('gh-state-playtime-only', 'Playtime only', 'Temps de jeu seulement');
  return t('gh-state-attention', 'Needs attention', 'À vérifier');
}

// Said wherever the report talks about watching the game: the executable is picked automatically.
const GAME_HEALTH_TRACKING_HINT_REASONS = new Set(['ready', 'not-watched', 'nothing-unlocked-yet']);

function gameHealthExplanation(report) {
  const text = gameHealthExplanationText(report);
  const hasTrackingRow = (report.checks || []).some((entry) => entry.id === 'tracking');
  if (!hasTrackingRow || !GAME_HEALTH_TRACKING_HINT_REASONS.has(report.reason)) return text;
  return `${text} ${t(
    'gh-tracking-hint',
    "AW Next picks the executable to watch by itself and can't always tell which one is the right one. If it watches the wrong file, or misses the game, choose the executable by hand.",
    "AW Next choisit tout seul l'exécutable à surveiller et ne peut pas toujours savoir lequel est le bon. S'il surveille le mauvais fichier, ou rate le jeu, choisis l'exécutable à la main."
  )}`;
}

// The one sentence that has to make the state make sense on its own, in the user's words.
function gameHealthExplanationText(report) {
  const p = report.params || {};
  switch (report.reason) {
    case 'not-installed':
      return t('gh-why-not-installed', "This game isn't installed on this PC, or AW Next can't tell where it is. Choose its executable so it can be watched.", "Ce jeu n'est pas installé sur ce PC, ou AW Next ne sait pas où il se trouve. Choisis son exécutable pour qu'il puisse être suivi.");
    case 'install-gone':
      return t('gh-why-install-gone', 'The game folder AW Next knew about is gone - it was moved, uninstalled, or is on a drive that is not connected. Point AW Next at the game again.', "Le dossier du jeu connu d'AW Next a disparu : déplacé, désinstallé, ou sur un disque non connecté. Indique à nouveau son emplacement.", p);
    case 'no-achievements':
      return t(
        'gh-why-no-achievements',
        'This game has no achievements at all - Steam publishes none for it. There is nothing for AW Next to track here, and nothing to set up.',
        "Ce jeu n'a aucun succès : Steam n'en publie aucun pour lui. Il n'y a rien à suivre ici, et rien à configurer."
      );
    case 'no-achievement-data':
      return t('gh-why-no-achievement-data', 'No achievement list could be found for this game, so there is nothing to track yet. Games with no achievements at all are normal here.', "Aucune liste de succès n'a été trouvée pour ce jeu, il n'y a donc rien à suivre. C'est normal pour un jeu sans succès.");
    case 'emulator-files':
      return gameHealthReadinessText((p.findings || [])[0]);
    case 'emulator-missing':
      return t('gh-why-emulator-missing', 'This game needs a Steam emulator to record achievements, and none is set up in its folder. Use the emulator fix from the game’s right-click menu to set one up.', "Ce jeu a besoin d'un émulateur Steam pour enregistrer les succès, et aucun n'est installé dans son dossier. Utilise le fix émulateur du menu clic droit du jeu.");
    case 'emulator-runtime-missing':
      return t('gh-why-emulator-runtime-missing', 'The achievement data is in place, but the emulator file that reads it is missing from the game folder, so nothing will ever be recorded. AW Next can put it back.', "Les données de succès sont en place, mais le fichier d'émulateur qui les lit est absent du dossier du jeu : rien ne sera jamais enregistré. AW Next peut le remettre.");
    case 'emulator-runtime-ubisoft':
      return t(
        'gh-why-emulator-runtime-ubisoft',
        'This is a Ubisoft game: it hands its achievements to Ubisoft Connect, not to the Steam file, so replacing that file with the Steam emulator would record nothing. If it runs on a Ubisoft emulator, set Game settings > Emulator source to Ubisoft (Uplay R1/R2) and apply the Ubisoft achievement fix.',
        "C'est un jeu Ubisoft : il transmet ses succès à Ubisoft Connect, pas au fichier Steam, donc remplacer ce fichier par l'émulateur Steam n'enregistrerait rien. S'il tourne avec un émulateur Ubisoft, règle Réglages du jeu > Source de l'émulateur sur Ubisoft (Uplay R1/R2) et applique le correctif de succès Ubisoft."
      );
    case 'emulator-runtime-foreign':
      if (p.keptBy) {
        return t(
          'gh-why-emulator-runtime-kept',
          'The achievement data is in place, but this {keptBy} release does not load the emulator files AW Next found, and it needs the Steam file it ships: replacing that file crashes the game, so nothing is swapped here. Check that the release still has all of its own files.',
          "Les données de succès sont en place, mais cette version {keptBy} ne charge pas les fichiers d'émulateur trouvés par AW Next, et elle a besoin du fichier Steam qu'elle fournit : le remplacer fait planter le jeu, donc rien n'est échangé ici. Vérifie que la version a encore tous ses fichiers.",
          p
        );
      }
      return t('gh-why-emulator-runtime-foreign', 'The achievement data is in place, but the Steam file this game loads comes from another crack and never reads it, so nothing will ever be recorded there. AW Next can install the supported emulator over it - the current file is kept.', "Les données de succès sont en place, mais le fichier Steam chargé par ce jeu vient d'un autre crack et ne les lit jamais : rien n'y sera jamais enregistré. AW Next peut installer l'émulateur pris en charge par-dessus, le fichier actuel étant conservé.");
    case 'uplay-forwarding-shim':
    case 'uplay-forwarding-shim-replaced':
      return forwardingShimText({ loader: p.loader, target: p.target, replaced: report.reason === 'uplay-forwarding-shim-replaced' });
    case 'uplay-forwarding-shim-proxy':
      return t(
        'gh-why-uplay-forwarding-shim-proxy',
        'This release’s Uplay loader ({loader}) only passes every call on to {target}, the crack’s own Ubisoft emulator, so the Ubisoft fix cannot replace it. The achievement proxy can stand in front of it instead: the crack keeps running and every achievement it accepts is copied where AW Next reads it.',
        'Le loader Uplay de cette release ({loader}) ne fait que transmettre chaque appel à {target}, l’émulateur Ubisoft du crack : le correctif Ubisoft ne peut donc pas le remplacer. Le proxy de succès peut se placer devant lui : le crack continue de tourner et chaque succès qu’il accepte est copié là où AW Next le lit.',
        p
      );
    case 'uplay-proxy-broken':
      return t(
        'gh-why-uplay-proxy-broken',
        'The achievement proxy in front of this game’s Uplay loader is incomplete, so nothing is recorded and the game may not start. Remove it with the button below: the original loader is put back.',
        'Le proxy de succès placé devant le loader Uplay de ce jeu est incomplet : rien n’est enregistré et le jeu peut ne pas démarrer. Retire-le avec le bouton ci-dessous : le loader d’origine est remis.',
        p
      );
    case 'uplay-broken':
      return t('gh-why-uplay-broken', 'The Ubisoft emulator setup for this game is incomplete, so unlocks are not being recorded. Use the Uplay R1/R2 repair button below.', "La configuration de l'émulateur Ubisoft de ce jeu est incomplète : les déblocages ne sont pas enregistrés. Utilise le bouton de réparation Uplay R1/R2 ci-dessous.", p);
    case 'achievement-data-incomplete':
      return t('gh-why-achievement-data-incomplete', "The achievement list AW Next has for this game doesn't match what the game will look for, so some unlocks would be missed. This can be rewritten from the official data.", "La liste de succès dont dispose AW Next ne correspond pas à ce que le jeu va chercher : certains déblocages seraient manqués. Elle peut être réécrite à partir des données officielles.", p);
    case 'achievement-icons-missing':
      return t('gh-why-achievement-icons-missing', 'The achievement list is complete, so every unlock will be seen. Only some of its icons are not downloaded yet, and repairing the achievement data fetches them.', "La liste de succès est complète : chaque déblocage sera vu. Il ne manque que des icônes, et réparer les données de succès les télécharge.");
    case 'emulator-offline':
      // Served by a loader no repair rewrites: the fix is its own button, which changes that line only.
      if (p.servedBy) {
        return t(
          'gh-why-emulator-offline-loader',
          '{servedBy} runs this game with the emulator set to offline mode, so the game is told Steam is not connected. Some games, Unreal Engine ones among them, then record no achievement at all. Turning it off changes only that line, and the current file is kept.',
          '{servedBy} lance ce jeu avec l’émulateur réglé en mode hors ligne : le jeu croit que Steam n’est pas connecté. Certains jeux, dont ceux sous Unreal Engine, n’enregistrent alors aucun succès. Le désactiver ne change que cette ligne, et le fichier actuel est conservé.',
          p
        );
      }
      return t(
        'gh-why-emulator-offline',
        'The emulator in this game’s folder is set to offline mode, so the game is told Steam is not connected. Some games, Unreal Engine ones among them, then record no achievement at all. Rewriting the achievement data turns that mode off, and the current file is kept.',
        'L’émulateur du dossier de ce jeu est réglé en mode hors ligne : le jeu croit que Steam n’est pas connecté. Certains jeux, dont ceux sous Unreal Engine, n’enregistrent alors aucun succès. Réécrire les données de succès désactive ce mode, et le fichier actuel est conservé.'
      );
    case 'no-progress-yet':
      return t('gh-why-no-progress-yet', 'The game is detected and achievement data is available, but no achievement progress has been found yet. The likely issue is the game or emulator configuration rather than notifications.', "Le jeu est détecté et les données de succès sont disponibles, mais aucune progression n'a encore été trouvée. Le problème vient probablement de la configuration du jeu ou de l'émulateur, pas des notifications.");
    case 'install-unknown':
      return t('gh-why-install-unknown', "AW Next is reading this game's achievements from its save files, but doesn't know where the game itself is installed. Locate it to enable playtime tracking and repairs.", "AW Next lit les succès de ce jeu dans ses fichiers de sauvegarde, mais ne sait pas où le jeu est installé. Localise-le pour activer le temps de jeu et les réparations.");
    case 'playtime-only':
      return t(
        'gh-why-playtime-only',
        'AW Next knows this game and its achievement list, and counts its play time. Nothing on this PC records its unlocks yet (no emulator, save or store account was found), so no achievement will be tracked until one is set up.',
        "AW Next connaît ce jeu et sa liste de succès, et compte son temps de jeu. Rien sur ce PC n'enregistre encore ses déblocages (aucun émulateur, sauvegarde ou compte de boutique trouvé) : aucun succès ne sera suivi tant que rien n'est configuré."
      );
    case 'tracking-mismatch':
      return t(
        'gh-why-tracking-mismatch',
        'AW Next is watching {binary}, not {configured}, the executable set for this game, so its launch and play time can be missed. Watch this game to follow the chosen executable.',
        "AW Next surveille {binary}, et non {configured}, l'exécutable choisi pour ce jeu : son lancement et son temps de jeu peuvent être manqués. Surveille ce jeu pour suivre l'exécutable choisi.",
        p
      );
    case 'not-watched':
      return t('gh-why-not-watched', "Everything needed is in place, but AW Next isn't watching this game while it runs, so playtime and live unlock notifications won't happen.", "Tout est en place, mais AW Next ne surveille pas ce jeu pendant qu'il tourne : ni temps de jeu ni notifications en direct.");
    case 'nemirtingas-setup':
      return t(
        'gh-why-nemirtingas-setup',
        'This game uses the Nemirtingas Epic emulator, which records achievements only once it is set up as the Epic emulator row below says.',
        "Ce jeu utilise l'émulateur Epic de Nemirtingas, qui n'enregistre les succès qu'une fois configuré comme l'indique la ligne Émulateur Epic ci-dessous."
      );
    case 'coldclient-setup':
      return t(
        'gh-why-coldclient-setup',
        'ColdClient serves this game, but {problem}, so the achievements it records cannot reach this game. Correct ColdClientLoader.ini beside the loader: AW Next only reads it.',
        "ColdClient prend ce jeu en charge, mais {problem} : les succès qu'il enregistre ne peuvent pas arriver à ce jeu. Corrige ColdClientLoader.ini à côté du loader : AW Next se contente de le lire.",
        { problem: gameHealthColdClientProblem(p.coldClient) }
      );
    case 'appid-mismatch':
      return t('gh-why-appid-mismatch', 'The emulator in this game’s folder announces game ID {appidOnDisk}, but AW Next matched this game to {appidExpected}. Achievements unlocked under the wrong ID are recorded against another game. Correct the file if {appidExpected} is the right game - the current value is kept.', 'L’émulateur du dossier de ce jeu annonce l’identifiant {appidOnDisk}, alors qu’AW Next a associé ce jeu à {appidExpected}. Les succès débloqués sous le mauvais identifiant sont enregistrés sur un autre jeu. Corrige le fichier si {appidExpected} est le bon jeu - la valeur actuelle est conservée.', p);
    case 'needs-unlock-mod':
      return t(
        'gh-why-needs-unlock-mod',
        'Played for more than an hour with no achievement recorded. A copy of {unlockMod} that is not signed in to Rockstar has nowhere to send its achievements, and a Steam emulator does not receive them either. A mod can record them where AW Next reads them: the button below opens its page.',
        'Plus d’une heure de jeu et aucun succès enregistré. Une copie de {unlockMod} qui n’est pas connectée à Rockstar n’a nulle part où envoyer ses succès, et un émulateur Steam ne les reçoit pas non plus. Un mod peut les enregistrer là où AW Next les lit : le bouton ci-dessous ouvre sa page.',
        p
      );
    case 'gog-copy-steam-emulator': {
      const cause = t(
        'gh-why-gog-copy-steam-emulator',
        'This is the GOG version of the game: it sends its achievements to GOG Galaxy, not to Steam, so the Steam emulator in its folder records nothing.',
        'C’est la version GOG du jeu : elle envoie ses succès à GOG Galaxy, pas à Steam, donc l’émulateur Steam de son dossier n’enregistre rien.'
      );
      if (!p.fixable) return cause;
      return `${cause} ${t(
        'gh-why-gog-copy-fix',
        'The GOG achievement fix below is made for it. Copy your game saves somewhere safe first.',
        'Le correctif de succès GOG ci-dessous est fait pour elle. Copie d’abord tes sauvegardes du jeu en lieu sûr.'
      )}`;
    }
    case 'server-awarded':
      return t(
        'gh-why-server-awarded',
        "This game has its achievements awarded by its publisher's servers, never by Steam. With {servedBy} it runs offline: no achievement will ever be recorded, on this PC or on an account. This is not an AW Next or setup problem. For an online method, look it up on cs.rin.ru or online-fix.me.",
        "Ce jeu fait attribuer ses succès par les serveurs de son éditeur, jamais par Steam. Avec {servedBy}, il tourne hors-ligne : aucun succès ne sera jamais enregistré, sur ce PC comme sur un compte. Ce n'est pas un problème d'AW Next ni de configuration. Pour une méthode en ligne, renseigne-toi sur cs.rin.ru ou online-fix.me.",
        p
      );
    case 'spacewar':
      return t(
        'gh-why-spacewar',
        "This game runs as Spacewar (Steam ID 480), the trick some online fixes use to reach real Steam. Steam then rejects the game's achievements, since they are not in Spacewar's list, so nothing records them anywhere and AW Next has nothing to read. To get achievements, use a version that keeps them, such as an OnlineFix release, or an emulator.",
        "Ce jeu tourne déguisé en Spacewar (identifiant Steam 480), l'astuce de certains correctifs en ligne pour passer par le vrai Steam. Steam refuse alors les succès du jeu, absents de la liste de Spacewar : rien ne les enregistre nulle part et AW Next n'a rien à lire. Pour avoir les succès, utilise une version qui les garde, comme une release OnlineFix, ou un émulateur."
      );
    case 'switch-not-loaded':
      return t(
        'gh-why-switch-not-loaded',
        "The Goldberg emulator is in this game's folder, but the game still saved through {stillServedBy} after the switch (in {stillSavingIn}). So the game does not load the emulator file, another file of this release still runs {stillServedBy}, and no achievement can be recorded this way. Undo the switch to put the release back as it was.",
        "L'émulateur Goldberg est dans le dossier de ce jeu, mais le jeu a encore sauvegardé via {stillServedBy} après la bascule (dans {stillSavingIn}). Le jeu ne charge donc pas le fichier de l'émulateur, un autre fichier de cette version fait encore tourner {stillServedBy}, et aucun succès ne peut être enregistré ainsi. Annule la bascule pour remettre la version comme elle était.",
        p
      );
    case 'crack-runtime-replaced':
      return t(
        'gh-why-crack-runtime-replaced',
        "This game's folder is set up for {servedBy}, but its steam_api.dll has been replaced by another program ({replacedBy}), usually a mod or an online patch. That file does not record achievements, so none are saved while it is there. Put the original steam_api.dll back to get them, and keep the other one aside to switch back.",
        "Le dossier de ce jeu est configuré pour {servedBy}, mais son steam_api.dll a été remplacé par un autre programme ({replacedBy}), en général un mod ou un patch en ligne. Ce fichier n'enregistre pas les succès : aucun n'est sauvegardé tant qu'il est là. Remets le steam_api.dll d'origine pour les retrouver, et garde l'autre de côté pour revenir en arrière.",
        p
      );
    case 'crack-keeps-no-record':
      return t('gh-why-crack-keeps-no-record', '{servedBy} runs this game but never writes down an achievement, so nothing on this PC can show one. To track them, set the game up with the Goldberg Steam emulator (gbe_fork).', "{servedBy} fait tourner ce jeu mais n'enregistre jamais un succès, donc rien sur ce PC ne peut en montrer. Pour les suivre, configure le jeu avec l'émulateur Steam Goldberg (gbe_fork).", p);
    case 'rune-empty-list':
      if (p.partialList) {
        return t(
          'gh-why-rune-partial-list',
          "This game has run with {servedBy}, but its achievements.ini lists only some of its achievements ({missing} missing). RUNE records an achievement only when that list names it, so the missing ones are never saved, even when the game shows them unlocked. AW Next can add them, locked: the crack stays as it is, and the current file is kept.",
          "Ce jeu a tourné avec {servedBy}, mais son achievements.ini ne liste qu'une partie de ses succès ({missing} manquants). RUNE n'enregistre un succès que si cette liste le nomme : les manquants ne sont jamais sauvegardés, même quand le jeu les montre débloqués. AW Next peut les ajouter, verrouillés : le crack reste tel quel, et le fichier actuel est conservé.",
          p
        );
      }
      return t(
        'gh-why-rune-empty-list',
        'This game has run with {servedBy}, but its achievements.ini still lists no achievement. Some games check that list before unlocking anything and stop when it is empty, so nothing is ever recorded. AW Next can fill it in with every achievement locked: the crack stays as it is, and the current file is kept.',
        "Ce jeu a tourné avec {servedBy}, mais son achievements.ini ne liste encore aucun succès. Certains jeux vérifient cette liste avant de débloquer quoi que ce soit et s'arrêtent quand elle est vide : rien n'est jamais enregistré. AW Next peut la remplir avec tous les succès verrouillés : le crack reste tel quel, et le fichier actuel est conservé.",
        p
      );
    case 'reframework-hides-settings':
      return t(
        'gh-why-reframework-hides-settings',
        "REFramework is installed in this game's folder and makes the emulator look for its settings in REFramework's _storage_ folder instead. They are missing or out of date there, so unlocks are not saved. One click copies them where the emulator looks: the original folder stays where it is.",
        "REFramework est installé dans le dossier de ce jeu et fait chercher à l'émulateur ses réglages dans son dossier _storage_. Ils y sont absents ou périmés : les déblocages ne sont pas enregistrés. Un clic les copie là où l'émulateur regarde, et le dossier d'origine reste en place."
      );
    case 'crack-records-nothing':
      return p.canSwitch
        ? t('gh-why-crack-records-nothing', 'This game has run for over an hour with {servedBy} and not one achievement has been recorded. Some cracks never report achievements at all. AW Next can install the supported emulator over it - the current file is kept.', "Ce jeu a tourné plus d'une heure avec {servedBy} sans enregistrer un seul succès. Certains cracks ne signalent jamais les succès. AW Next peut installer l'émulateur pris en charge par-dessus, le fichier actuel étant conservé.", p)
        : t('gh-why-crack-records-nothing-fixed', 'This game has run for over an hour with {servedBy} and not one achievement has been recorded. Some cracks never report achievements at all, and this one cannot be replaced from here. Check that the game is started from its own folder, not from a copy elsewhere.', "Ce jeu a tourné plus d'une heure avec {servedBy} sans enregistrer un seul succès. Certains cracks ne signalent jamais les succès, et celui-ci ne peut pas être remplacé d'ici. Vérifie que le jeu est lancé depuis son propre dossier, pas depuis une copie ailleurs.", p);
    case 'notification-failed':
      return t('gh-why-notification-failed', 'This game is tracked correctly and its unlocks are being seen, but the last notification could not be sent. Send a test notification to check the display path.', "Ce jeu est correctement suivi et ses déblocages sont bien vus, mais la dernière notification n'a pas pu être envoyée. Envoie une notification de test pour vérifier l'affichage.");
    case 'notification-suppressed':
      return t(
        'gh-why-notification-suppressed',
        'This game is tracked correctly and its unlocks are being seen, but Windows kept the last notification in Notification Center because the game was full screen or Do Not Disturb was on. Turn on Priority notifications in Settings > Notification, or choose Automatic or In-game overlay there.',
        'Ce jeu est correctement suivi et ses déblocages sont bien vus, mais Windows a gardé la dernière notification dans le centre de notifications parce que le jeu était en plein écran ou que Ne pas déranger était actif. Active les notifications prioritaires dans Paramètres > Notification, ou choisis-y Automatique ou Overlay en jeu.'
      );
    case 'progress-muted':
      return t('gh-why-progress-muted', 'This game is set up correctly. Progress notifications are muted for it, so only full unlocks will be announced.', "Ce jeu est correctement configuré. Les notifications de progression sont coupées pour lui : seuls les déblocages complets seront annoncés.");
    case 'nothing-unlocked-yet':
      return t('gh-why-nothing-unlocked-yet', "This game is set up correctly and AW Next is watching it. Nothing has been unlocked yet, which is simply a game you haven't made progress in.", "Ce jeu est correctement configuré et AW Next le surveille. Rien n'a encore été débloqué, c'est simplement un jeu sans progression.");
    case 'ready':
      return t('gh-why-ready', 'This game is detected, its achievement data is available, and AW Next is watching it for unlocks.', 'Ce jeu est détecté, ses données de succès sont disponibles et AW Next surveille ses déblocages.');
    default:
      return t('gh-why-attention', 'This game works, but part of its setup is incomplete. The checks below show which part.', 'Ce jeu fonctionne, mais une partie de sa configuration est incomplète. Les vérifications ci-dessous indiquent laquelle.');
  }
}

// One finding of the emulator-files row, said as a sentence: the row value and the reason are the same words.
function gameHealthReadinessText(finding) {
  const f = finding || {};
  switch (f.code) {
    case 'exe-outside':
      return t('gh-readiness-exe-outside', 'The chosen game program is not inside the folder AW Next checks ({dir}), so the emulator files there are not the ones the game loads. Locate the game again.', 'Le programme choisi pour le jeu n’est pas dans le dossier vérifié par AW Next ({dir}) : les fichiers d’émulateur de ce dossier ne sont donc pas ceux que le jeu charge. Localise à nouveau le jeu.', f);
    case 'dll-damaged':
      return t('gh-readiness-dll-damaged', '{file} in {dir} is empty or is not a Windows library (a download or an antivirus may have damaged it), so the emulator never starts.', '{file} dans {dir} est vide ou n’est pas une bibliothèque Windows (un téléchargement ou un antivirus l’a peut-être abîmé) : l’émulateur ne démarre jamais.', f);
    case 'dll-bitness':
      return t('gh-readiness-dll-bitness', '{file} in {dir} is a {found}-bit file but its name says {wanted}-bit, so the game cannot load it and the emulator never starts.', '{file} dans {dir} est un fichier {found} bits alors que son nom indique {wanted} bits : le jeu ne peut pas le charger et l’émulateur ne démarre jamais.', f);
    case 'dll-other-arch':
      return t('gh-readiness-dll-other-arch', 'This game is {bits}-bit and loads {wanted}, but {dir} only holds {file}, the {otherBits}-bit one, so the emulator is not loaded.', 'Ce jeu est en {bits} bits et charge {wanted}, mais {dir} ne contient que {file}, la version {otherBits} bits : l’émulateur n’est pas chargé.', f);
    case 'dll-not-beside-exe':
      return t('gh-readiness-dll-not-beside-exe', 'This game loads {wanted} from {dir}, and that file is missing there, so the emulator is not loaded.', 'Ce jeu charge {wanted} depuis {dir}, et ce fichier y est absent : l’émulateur n’est pas chargé.', f);
    case 'account-missing':
      return t('gh-readiness-account-missing', 'The account name AW Next sets up for the emulator is missing from its settings. Complete the emulator settings to write it again.', 'Le nom de compte qu’AW Next configure pour l’émulateur est absent de ses réglages. Complète les réglages de l’émulateur pour le réécrire.');
    default:
      return t('gh-simple-readiness-problem', 'Emulator files need attention', 'Les fichiers de l’émulateur sont à vérifier');
  }
}

function gameHealthCheckLabel(id, simple) {
  if (id === 'readiness') return t('gh-check-readiness', 'Emulator files', 'Fichiers de l’émulateur');
  if (simple) {
    switch (id) {
      case 'install':
        return t('gh-simple-check-install', 'Game files', 'Fichiers du jeu');
      case 'executable':
        return t('gh-simple-check-executable', 'Game', 'Jeu');
      case 'achievement-data':
        return t('gh-simple-check-achievement-data', 'Achievements', 'Succès');
      case 'emulator':
      case 'uplay':
        return t('gh-simple-check-emulator', 'Achievement support', 'Prise en charge des succès');
      case 'progress':
        return t('gh-simple-check-progress', 'Progress', 'Progression');
      case 'counters':
        return t('gh-check-counters', 'Progress counters', 'Compteurs de progression');
      case 'nemirtingas':
        return t('gh-check-nemirtingas', 'Epic emulator', 'Émulateur Epic');
      case 'tracking':
        return t('gh-simple-check-tracking', 'Game launch', 'Lancement du jeu');
      default:
        return t('gh-check-notifications', 'Notifications', 'Notifications');
    }
  }
  switch (id) {
    case 'install':
      return t('gh-check-install', 'Game files', 'Fichiers du jeu');
    case 'executable':
      return t('gh-check-executable', 'Executable', 'Exécutable');
    case 'identity':
      return t('gh-check-identity', 'Game identity', 'Identité du jeu');
    case 'achievement-data':
      return t('gh-check-achievement-data', 'Achievement data', 'Données de succès');
    case 'emulator':
    case 'uplay':
      return t('gh-check-emulator', 'Emulator setup', 'Configuration émulateur');
    case 'progress':
      return t('gh-check-progress', 'Progress', 'Progression');
    case 'counters':
      return t('gh-check-counters', 'Progress counters', 'Compteurs de progression');
    case 'nemirtingas':
      return t('gh-check-nemirtingas', 'Epic emulator', 'Émulateur Epic');
    case 'tracking':
      return t('gh-check-tracking', 'Game launch detection', 'Détection du lancement');
    default:
      return t('gh-check-notifications', 'Notifications', 'Notifications');
  }
}

// Simple mode: one plain outcome per check, in the words a player would use. No paths, no process
// names, no appid, no transport name - those are what Technical details is for.
function gameHealthSteamClientOffLabel() {
  return t(
    'gh-notifications-steam-client-off',
    'Steam shows its own popup. For AW Next’s, turn on Settings > Notification > Steam client games',
    'Steam affiche sa propre notification. Pour celle d’AW Next, active Paramètres > Notification > Jeux du client Steam'
  );
}

function gameHealthSimpleCheckValue(entry) {
  const p = entry.params || {};
  const ok = entry.level === gameHealth.LEVEL.OK;
  switch (entry.id) {
    case 'install':
      if (p.notInstalled) return t('steam-install-title', 'Game not installed', 'Jeu non installé');
      return ok
        ? t('gh-simple-install-ok', 'Game files found', 'Fichiers du jeu trouvés')
        : t('gh-simple-install-missing', 'Game files not found', 'Fichiers du jeu introuvables');
    case 'executable':
      return ok
        ? t('gh-simple-executable-ok', 'Game found on this PC', 'Jeu trouvé sur ce PC')
        : t('gh-simple-executable-missing', 'Game not located yet', 'Jeu pas encore localisé');
    case 'achievement-data':
      if (p.none) return t('gh-simple-data-none', 'This game has no achievements', "Ce jeu n'a pas de succès");
      if (ok) return t('gh-simple-data-ok', 'Achievement data found', 'Données de succès trouvées');
      return entry.level === gameHealth.LEVEL.FAIL
        ? t('gh-simple-data-missing', 'No achievement data found', 'Aucune donnée de succès trouvée')
        : t('gh-simple-data-partial', 'Achievement data is incomplete', 'Données de succès incomplètes');
    case 'emulator':
    case 'uplay':
      if (p.proxy && ok) return t('gh-simple-uplay-proxy', 'Achievements recorded by the achievement proxy', 'Succès enregistrés par le proxy de succès');
      if (p.forwardingShim && p.shimReplaced) return t('gh-simple-uplay-forwarding-shim-replaced', 'The game needs its original Ubisoft loader back', 'Le jeu a besoin de son loader Ubisoft d’origine');
      if (p.forwardingShim && p.proxyOffered) return t('gh-simple-uplay-proxy-needed', 'Needs the achievement proxy', 'Nécessite le proxy de succès');
      if (p.forwardingShim) return t('gh-simple-uplay-forwarding-shim', 'This release’s own Ubisoft emulator must stay: achievements can’t be tracked', 'L’émulateur Ubisoft de la release doit rester : les succès ne peuvent pas être suivis');
      if (p.noSource) return gameHealthNoSourceLabel();
      if (p.unlockMod) return gameHealthNeedsModLabel();
      if (p.gogCopy) return gameHealthGogCopyLabel();
      if (p.serverAwarded) return t('gh-value-server-awarded', 'achievements awarded online only', 'succès attribués en ligne uniquement');
      if (p.spacewar) return t('gh-value-spacewar', 'Steam rejects these achievements', 'Steam refuse ces succès');
      if (p.stillServedBy || p.noRecord || p.oldSave || p.stalled || p.emptyList || p.replacedBy || p.offline || p.coldClient || (p.servedBy && p.topics)) return t('gh-simple-emulator-partial', 'Achievement support needs attention', 'Prise en charge des succès à vérifier');
      if (p.servedBy) return t('gh-simple-emulator-ok', 'Achievement support is set up', 'Prise en charge des succès configurée');
      // Offline achievements were just switched on and the game has not run since: say so, or the
      // row goes green with a "turn it off" button beside it and no word about why.
      if (p.ticket === 'pending') return t('gh-ticket-pending', 'Offline achievements on - launch the game once', 'Succès hors connexion activés, lance le jeu une fois');
      // Before REFramework's first launch nothing is lost yet: a note with its button, not a fault.
      if (entry.level === gameHealth.LEVEL.INFO && p.reframework === 'no-storage') return t('gh-simple-emulator-ok', 'Achievement support is set up', 'Prise en charge des succès configurée');
      if (p.settingsNotes) return t('gh-simple-emulator-notes', 'Achievement support is set up (some optional settings are not written)', 'Prise en charge des succès configurée (quelques réglages facultatifs ne sont pas écrits)');
      if (ok) return t('gh-simple-emulator-ok', 'Achievement support is set up', 'Prise en charge des succès configurée');
      return entry.level === gameHealth.LEVEL.FAIL
        ? t('gh-simple-emulator-missing', 'Achievement support is missing', 'Prise en charge des succès absente')
        : t('gh-simple-emulator-partial', 'Achievement support needs attention', 'Prise en charge des succès à vérifier');
    case 'readiness':
      return t('gh-simple-readiness-problem', 'Emulator files need attention', 'Les fichiers de l’émulateur sont à vérifier');
    case 'progress':
      if (ok) return t('gh-simple-progress-ok', 'Achievement progress found', 'Progression des succès trouvée');
      // A save file exists but nothing is earned in it yet. gameHealth.js only sets `type` on that
      // branch, so its presence is what separates "we found the save" from "there is none".
      if (p.type !== undefined) return t('gh-simple-progress-save', 'Game saves detected', 'Sauvegardes du jeu détectées');
      return entry.level === gameHealth.LEVEL.WARN
        ? t('gh-simple-progress-none', 'No progress found yet', 'Aucune progression trouvée pour le moment')
        : t('gh-simple-progress-empty', 'Nothing unlocked yet', 'Rien de débloqué pour le moment');
    case 'counters':
      if (p.none) return t('gh-simple-counters-none', 'This game has no progress counters', 'Ce jeu n’a pas de compteurs de progression');
      return ok
        ? t('gh-simple-counters-ok', 'Counters available', 'Compteurs disponibles')
        : t('gh-simple-counters-missing', 'Counters not available yet', 'Compteurs pas encore disponibles');
    case 'nemirtingas':
      return gameHealthNemirtingasValue(entry);
    case 'tracking':
      if (p.configured && !p.launcher) return t('gh-simple-tracking-mismatch', 'Watching another file than the chosen one', 'Surveille un autre fichier que celui choisi');
      return ok || p.launcher
        ? t('gh-simple-tracking-ok', 'Detected when the game starts', 'Détecté au démarrage du jeu')
        : t('gh-simple-tracking-off', 'Not watched for yet', 'Pas encore surveillé');
    default: {
      if (p.steamClientOff) return gameHealthSteamClientOffLabel();
      if (entry.level === gameHealth.LEVEL.INFO)
        return t('gh-simple-notifications-muted', 'Progress notifications are muted', 'Notifications de progression coupées');
      if (entry.level === gameHealth.LEVEL.WARN && p.outcome === 'suppressed')
        return t(
          'gh-simple-notifications-suppressed',
          'Windows hid the last notification during the game - turn on Priority notifications or use the overlay',
          'Windows a masqué la dernière notification pendant le jeu : active les notifications prioritaires ou utilise l’overlay'
        );
      if (entry.level === gameHealth.LEVEL.WARN)
        return t('gh-simple-notifications-failed', 'The last notification could not be sent', "La dernière notification n'a pas pu être envoyée");
      // Working, but not the way the setting alone suggests, so say which: "no overlay appeared"
      // reads as a fault otherwise. Comparison lives in gameHealth.js; Simple only picks the sentence.
      if (p.fallbackActive)
        return t('gh-simple-notifications-fallback', 'Working - Windows fallback active', 'Fonctionnel - repli Windows actif');
      return t('gh-simple-notifications-ok', 'Notifications working', 'Notifications opérationnelles');
    }
  }
}

/*
  The store's own name for a source label.

  A few of the parser's `source:` values are internal ids rather than names - "epic-official",
  "Xbox PC", "steamAPI" - and the identity row printed them verbatim, so the panel read "Game
  identity: 610a546d... epic-official". Store names are proper nouns and stay the same in every
  language. Anything not listed is already a name ("Goldberg", "Rune", "GOG Galaxy") and is shown
  as it is.
*/
const SOURCE_DISPLAY_NAMES = {
  'epic-official': 'Epic Games',
  'gog-official': 'GOG',
  'ubisoft-official': 'Ubisoft Connect',
  'steam-official': 'Steam',
  steamapi: 'Steam',
  'xbox pc': 'Xbox',
  uplay: 'Ubisoft Connect',
  // The Nemirtingas emulators' labels, which read like the stores they stand in for.
  epic: 'Nemirtingas Epic Emu',
  gog: 'Nemirtingas Galaxy Emu',
};

function sourceDisplayName(source) {
  const raw = String(source || '').trim();
  if (!raw) return '';
  return SOURCE_DISPLAY_NAMES[raw.toLowerCase()] || raw;
}

// The emulator's display name: "gbe"/"goldberg" are internal ids that must never reach the UI, the
// product names stay identical in every language, and "no emulator" reuses the diagnosis translation.
function gameHealthEmulatorLabel(emulator, loader) {
  // The emulator that actually supplied the dll, when it could be named: "goldberg" is the shape of
  // an unconfigured setup, not a claim about who wrote it.
  if (loader) return String(loader);
  if (emulator === 'gbe') return 'GBE Fork';
  if (emulator === 'goldberg') return 'Goldberg';
  if (!emulator || emulator === 'none') return t('diagnosis-emulator-none', 'none detected', 'aucun détecté');
  return String(emulator);
}

/*
  The notification transport, reusing the labels the Notifications tab already shows for the same
  setting, so the two never drift apart and no new translation is needed for a value that exists.
*/
function gameHealthTransportLabel(transport) {
  const key = String(transport || '').toLowerCase();
  if (!key) return '';
  const labels = (window.appLocale && window.appLocale.settings?.notification?.option?.mode?.value) || null;
  return (labels && labels[key]) || key;
}

/*
  Why the last notification went where it went. Only the states the user could otherwise misread are
  named: a transport that simply did what the setting says needs no explanation, while one chosen
  over the configured overlay - or one whose delivery could not be confirmed - does.
*/
function gameHealthNotificationReason(params) {
  if (params.outcome === 'unknown') return t('gh-notif-unconfirmed', 'delivery not confirmed', 'diffusion non confirmée');
  if (params.outcome === 'failed') return t('gh-notif-reason-failed', 'sending failed', "l'envoi a échoué");
  if (params.outcome === 'suppressed') {
    return t('gh-notif-reason-suppressed', 'kept in Notification Center by Windows (full screen or Do Not Disturb)', 'gardée dans le centre de notifications par Windows (plein écran ou Ne pas déranger)');
  }
  switch (params.effectiveReason) {
    case 'fullscreen-hidden':
      return t('gh-notif-reason-fullscreen', 'game in exclusive fullscreen', 'jeu en plein écran exclusif');
    case 'overlay-unavailable':
      return t('gh-notif-reason-unavailable', 'overlay unavailable', 'overlay indisponible');
    case 'overlay-failing':
      return t('gh-notif-reason-overlay-failing', 'the overlay could not display', "l'overlay n'a pas pu s'afficher");
    case 'remembered-toast':
      return t('gh-notif-reason-remembered', 'what worked for this game', 'ce qui a fonctionné pour ce jeu');
    default:
      return '';
  }
}

// What each group of diagnosis codes is about, in the words a player would use. Replaces the bare
// "N point(s) to review", which named a number and gave no way to find out what it referred to.
function gameHealthIssueTopicLabel(topic) {
  switch (topic) {
    case 'schema':
      return t('gh-issue-schema', 'achievement list', 'liste des succès');
    case 'icons':
      return t('gh-issue-icons', 'achievement icons', 'icônes des succès');
    case 'appid':
      return t('gh-issue-appid', 'game ID file', 'fichier d’identification du jeu');
    case 'session':
      return t('gh-issue-session', 'offline achievements', 'succès hors connexion');
    case 'dlc':
      return t('gh-issue-dlc', 'DLC access', 'accès aux DLC');
    case 'compat':
      return t('gh-issue-compat', 'Steam compatibility settings', 'réglages de compatibilité Steam');
    case 'offline':
      return t('gh-issue-offline', 'the emulator’s offline mode', 'mode hors ligne de l’émulateur');
    case 'account':
      return t('gh-issue-account', 'account name and language', 'nom de compte et langue');
    case 'savepath':
      return t('gh-issue-savepath', 'custom save location', 'emplacement de sauvegarde personnalisé');
    case 'loader':
      return t('gh-issue-loader', 'emulator version', 'version de l’émulateur');
    case 'location':
      return t('gh-issue-location', 'where the emulator files are', 'emplacement des fichiers de l’émulateur');
    case 'runtime':
      return t('gh-issue-runtime', 'the emulator file the game loads', 'le fichier d’émulateur chargé par le jeu');
    case 'reframework':
      return t('gh-issue-reframework', 'settings hidden by REFramework', 'réglages cachés par REFramework');
    default:
      return t('gh-issue-mapping', 'matching Steam release', 'version Steam correspondante');
  }
}

// Said before Game Health's repair and after the right-click and install repairs (app.js), which
// share this page's scope: every path that turns offline=1 off names it in the same words.
function gameHealthOfflineTurnedOffLine() {
  return t(
    'gh-confirm-repair-online',
    'The emulator’s offline mode is also turned off (offline=0 in configs.main.ini), so the game sees a Steam login.',
    'Le mode hors ligne de l’émulateur est aussi désactivé (offline=0 dans configs.main.ini) : le jeu voit une connexion à Steam.'
  );
}

// Values stay concrete: real paths, real counts. Only the connecting words are translated.
function gameHealthCheckValue(entry, simple) {
  if (simple) return gameHealthSimpleCheckValue(entry);
  const p = entry.params || {};
  const missing = t('gh-value-missing', 'not found', 'introuvable');
  switch (entry.id) {
    case 'install':
      if (p.path) return entry.level === gameHealth.LEVEL.OK ? p.path : `${p.path} - ${missing}`;
      if (p.notInstalled) return t('steam-install-title', 'Game not installed', 'Jeu non installé');
      return missing;
    case 'executable':
      if (p.path) return entry.level === gameHealth.LEVEL.OK ? p.path : `${p.path} - ${missing}`;
      return missing;
    case 'identity':
      return [p.appid, sourceDisplayName(p.source)].filter(Boolean).join(' · ') || missing;
    case 'achievement-data':
      if (p.none) return t('gh-value-no-achievements', 'none published for this game', 'aucun publié pour ce jeu');
      if (p.missing) return t('gh-value-missing-entries', '{missing} of {total} missing from the emulator file', '{missing} sur {total} absents du fichier de l’émulateur', p);
      if (p.missingIcons && p.iconsUnavailable) return t('gh-value-icons-unavailable', 'icons not published by Steam yet', 'illustrations pas encore publiées par Steam', p);
      if (p.missingIcons) return t('gh-value-missing-icons', '{missingIcons} icons not downloaded', '{missingIcons} icônes non téléchargées', p);
      if (p.progressOutdated) return t('gh-value-progress-outdated', '{progressOutdated} progress or stat definition(s) missing or outdated', '{progressOutdated} définition(s) de progression ou de statistique absentes ou périmées', p);
      if (p.total || p.found) return t('gh-value-achievements', '{total} achievements', '{total} succès', { total: p.total || p.found });
      return missing;
    case 'emulator':
      if (p.noSource) return gameHealthNoSourceLabel();
      if (p.unlockMod) return gameHealthNeedsModLabel();
      if (p.gogCopy) return gameHealthGogCopyLabel();
      // A crack loader of its own serves this folder: naming it is the whole answer, and adding
      // "nothing recorded yet" is what tells the two cases apart before the button below is read.
      if (p.servedBy) {
        const servedBy = t('gh-value-served-by', 'served by {emulator}', 'pris en charge par {emulator}', { emulator: p.servedBy });
        if (p.serverAwarded) return `${servedBy} · ${t('gh-value-server-awarded', 'achievements awarded online only', 'succès attribués en ligne uniquement')}`;
        if (p.noRecord) return `${servedBy} · ${t('gh-value-no-record', 'keeps no achievement record', 'n’enregistre aucun succès')}`;
        if (p.spacewar) return `${servedBy} · ${t('gh-value-spacewar', 'Steam rejects these achievements', 'Steam refuse ces succès')}`;
        if (p.coldClient) return `${servedBy} · ${gameHealthColdClientProblem(p.coldClient)}`;
        if (p.offline) return `${servedBy} · ${gameHealthIssueTopicLabel('offline')}`;
        if (p.topics && p.topics.length) return [servedBy, ...p.topics.map(gameHealthIssueTopicLabel)].join(' · ');
        if (p.viaLoader) return `${servedBy} · ${t('gh-value-coldclient-via-loader', 'Play starts it through its loader', 'Jouer le lance par son loader')}`;
        if (p.replacedBy) return `${servedBy} · ${t('gh-value-runtime-replaced', 'steam_api.dll replaced by {replacedBy}', 'steam_api.dll remplacé par {replacedBy}', { replacedBy: p.replacedBy })}`;
        if (p.partialList) return `${servedBy} · ${t('gh-value-rune-partial-list', 'its achievement list is incomplete', 'sa liste de succès est incomplète')}`;
        if (p.emptyList) return `${servedBy} · ${t('gh-value-rune-empty-list', 'its achievement list is empty', 'sa liste de succès est vide')}`;
        if (p.oldSave) return `${servedBy} · ${t('gh-value-old-goldberg-save', 'the only save found is an old Goldberg one it never writes', 'la seule sauvegarde trouvée est une ancienne sauvegarde Goldberg qu’il n’écrit jamais')}`;
        return p.idle ? `${servedBy} · ${t('gh-value-none-yet', 'nothing recorded yet', 'rien d’enregistré pour l’instant')}` : servedBy;
      }
      // Name what is wrong. A bare count ("1 point to review") gave the user no way to know what to
      // look at, which defeats the purpose of the row.
      // Configuration notes read as such, not as faults of the setup (#194).
      if (p.settingsNotes && p.topics && p.topics.length) {
        return t('gh-value-settings-notes', 'optional settings not written: {topics}', 'réglages facultatifs non écrits : {topics}', { topics: p.topics.map(gameHealthIssueTopicLabel).join(', ') });
      }
      if (p.topics && p.topics.length) return p.topics.map(gameHealthIssueTopicLabel).join(' · ');
      if (p.reframework === 'no-storage') {
        const note = t('gh-value-reframework-no-storage', 'REFramework has not created its _storage_ folder yet', 'REFramework n’a pas encore créé son dossier _storage_');
        return `${gameHealthEmulatorLabel(p.emulator, p.loader)} · ${note}`;
      }
      return gameHealthEmulatorLabel(p.emulator, p.loader);
    case 'uplay': {
      // Short labels: the row cuts at about 40 characters and the top paragraph already explains.
      if (p.forwardingShim) return t('gh-value-uplay-forwarding-shim', 'Relay to the crack’s emulator', 'Relais vers l’émulateur du crack');
      if (p.proxy) return t('gh-value-uplay-proxy', 'Achievement proxy, Steam AppID {steamAppid}', 'Proxy de succès, Steam AppID {steamAppid}', p);
      if (p.servedBy) {
        return t('gh-value-served-by', 'served by {emulator}', 'pris en charge par {emulator}', { emulator: p.servedBy });
      }
      const mapping = p.steamAppid
        ? t('diagnosis-steam-appid', 'Steam AppID: {appid} ({name})', 'Steam AppID : {appid} ({name})', {
            appid: p.steamAppid,
            name: p.steamName || `Steam App ${p.steamAppid}`,
          })
        : '';
      const problems = p.topics && p.topics.length ? p.topics.map(gameHealthIssueTopicLabel).join(' · ') : '';
      const ticket =
        p.ticket === 'pending' ? t('gh-ticket-pending', 'Offline achievements on - launch the game once', 'Succès hors connexion activés, lance le jeu une fois') : '';
      return [mapping, problems, ticket].filter(Boolean).join(' · ') || gameHealthIssueTopicLabel('mapping');
    }
    case 'readiness': {
      const findings = p.findings || [];
      return gameHealthReadinessText(findings[0]) + (findings.length > 1 ? ` (+${findings.length - 1})` : '');
    }
    case 'progress':
      if (p.unlocked) return t('gh-value-unlocked', '{unlocked} unlocked', '{unlocked} débloqué(s)', p);
      return t('gh-value-none-yet', 'nothing recorded yet', 'rien d’enregistré pour l’instant');
    case 'counters':
      if (p.source === 'game') return t('gh-value-counters-game', '{count} from the game files', '{count} depuis les fichiers du jeu', p);
      if (p.source === 'steam') return t('gh-value-counters-steam', '{count} from the Steam client', '{count} depuis le client Steam', p);
      if (p.source === 'saved') return t('gh-value-counters-saved', '{count} saved by AW Next', '{count} enregistrés par AW Next', p);
      if (p.none) return t('gh-simple-counters-none', 'This game has no progress counters', 'Ce jeu n’a pas de compteurs de progression');
      if (p.official > 0) return t('gh-value-counters-available', '{official} achievement(s) with a counter', '{official} succès à compteur', p);
      return t('gh-simple-counters-missing', 'Counters not available yet', 'Compteurs pas encore disponibles');
    case 'nemirtingas':
      return gameHealthNemirtingasValue(entry);
    case 'tracking':
      if (p.configured && p.launcher) return t('gh-value-watching-launcher', 'watching {binary}, started by {configured}', 'surveille {binary}, lancé par {configured}', p);
      if (p.configured) return t('gh-value-watching-other', 'watching {binary}, not {configured}', 'surveille {binary}, et non {configured}', p);
      if (p.binary) return t('gh-value-watching', 'watching {binary}', 'surveille {binary}', p);
      return t('gh-value-none-yet', 'nothing recorded yet', 'rien d’enregistré pour l’instant');
    default: {
      if (p.steamClientOff) return gameHealthSteamClientOffLabel();
      if (entry.level === gameHealth.LEVEL.INFO) return t('gh-value-muted', 'progress muted', 'progression coupée');
      // Nothing has been announced for this game yet: all there is to report is the setting.
      if (!p.effective) return gameHealthTransportLabel(p.transport);
      const detail = gameHealthNotificationReason(p);
      const transport = gameHealthTransportLabel(p.effective);
      return detail ? `${transport} · ${detail}` : transport;
    }
  }
}

// Said in both modes: a fact about this PC, with no file names in it.
function gameHealthNoSourceLabel() {
  return t('gh-value-no-unlock-source', 'No achievement source set up', 'Aucune source de succès configurée');
}

// What stops a ColdClient loader from serving the game, as coldClient.diagnose() names it.
function gameHealthColdClientProblem(problem) {
  switch (problem) {
    case 'exe-missing':
      return t('gh-value-coldclient-exe-missing', 'the game file its loader starts is missing', 'le fichier du jeu que lance son loader est introuvable');
    case 'exe-outside':
      return t('gh-value-coldclient-exe-outside', 'its loader starts a program outside this game folder', 'son loader lance un programme hors du dossier de ce jeu');
    case 'arch-mismatch':
      return t('gh-value-coldclient-arch', 'no loader matches the game (32 or 64 bits)', 'aucun loader ne correspond au jeu (32 ou 64 bits)');
    default:
      return t('gh-value-coldclient-appid', 'its loader announces another game ID', 'son loader annonce un autre identifiant de jeu');
  }
}

// The same words in Simple and Advanced: a save path AW Next cannot read, else an optional hint.
function gameHealthNemirtingasValue(entry) {
  const p = entry.params || {};
  if (p.problem === 'dll-not-emulator') {
    return t('gh-value-nemirtingas-epic-dll', "Epic's own EOSSDK file is still in place, so the emulator never loads", 'le fichier EOSSDK d’Epic est toujours en place : l’émulateur ne se charge jamais');
  }
  if (p.problem === 'appid-placeholder') {
    return t('gh-value-nemirtingas-appid', 'AppId in NemirtingasEpicEmu.json is still the sample value of zeros - set it to the game’s Epic ID', 'AppId dans NemirtingasEpicEmu.json est encore la valeur d’exemple faite de zéros : mets l’identifiant Epic du jeu');
  }
  if (p.problem === 'save-path') {
    return t('gh-value-nemirtingas-save-path', 'saves are not written to AppData - set SavePath to "appdata" in NemirtingasEpicEmu.json', 'les sauvegardes ne vont pas dans AppData : mets SavePath sur "appdata" dans NemirtingasEpicEmu.json');
  }
  if (p.hint === 'launch-args') {
    return t(
      'gh-value-nemirtingas-launch-args',
      'nothing saved yet - some games only record achievements when started with the Epic launch arguments',
      'rien d’enregistré pour l’instant : certains jeux n’enregistrent les succès que lancés avec les arguments Epic'
    );
  }
  return p.overlay
    ? t('gh-value-nemirtingas-overlay', 'set up - if the game crashes at launch, turn the emulator overlay off', 'configuré : si le jeu plante au lancement, désactive l’overlay de l’émulateur')
    : t('gh-value-nemirtingas-ok', 'set up', 'configuré');
}

function gameHealthNeedsModLabel() {
  return t('gh-value-needs-unlock-mod', 'achievements need a mod', 'succès à enregistrer par un mod');
}

function gameHealthGogCopyLabel() {
  return t('gh-value-gog-copy', 'Steam emulator on a GOG version', 'émulateur Steam sur une version GOG');
}

function gameHealthActionLabel(action) {
  switch (action) {
    case gameHealth.ACTION.CHOOSE_EXE:
      return t('gh-action-choose-exe', 'Locate the game', 'Localiser le jeu');
    case gameHealth.ACTION.OPEN_FOLDER:
      return t('gh-action-open-folder', 'Open the game folder', 'Ouvrir le dossier du jeu');
    case gameHealth.ACTION.REPAIR_DATA:
      return t('gh-action-repair-data', 'Rewrite the achievement data', 'Réécrire les données de succès');
    case gameHealth.ACTION.WRITE_CONFIG:
      return t('gh-action-write-config', 'Complete the emulator settings', 'Compléter les réglages de l’émulateur');
    case gameHealth.ACTION.REPAIR_UPLAY:
      return t('gh-action-repair-uplay', 'Repair Ubisoft achievement support', 'Réparer la prise en charge des succès Ubisoft');
    case gameHealth.ACTION.REPAIR_UPLAY_TICKET:
      return t('gh-action-uplay-ticket', 'Enable achievements offline', 'Activer les succès hors connexion');
    case gameHealth.ACTION.RESTORE_UPLAY_LOADER:
      return t('gh-action-restore-uplay-loader', 'Put the original Uplay loader back', 'Remettre le loader Uplay d’origine');
    case gameHealth.ACTION.INSTALL_UPLAY_PROXY:
      return t('gh-action-install-uplay-proxy', 'Set up the achievement proxy', 'Installer le proxy de succès');
    case gameHealth.ACTION.REMOVE_UPLAY_PROXY:
      return t('gh-action-remove-uplay-proxy', 'Remove the achievement proxy', 'Retirer le proxy de succès');
    case gameHealth.ACTION.REMOVE_UPLAY_TICKET:
      return t('gh-action-uplay-ticket-off', 'Turn offline achievements off', 'Désactiver les succès hors connexion');
    case gameHealth.ACTION.INSTALL_RUNTIME:
      return t('gh-action-install-runtime', 'Install the emulator file', 'Installer le fichier d’émulateur');
    case gameHealth.ACTION.SWITCH_RUNTIME:
      return t('gh-action-switch-runtime', 'Switch to the supported emulator', 'Passer à l’émulateur pris en charge');
    case gameHealth.ACTION.UNDO_SWITCH_RUNTIME:
      return t('gh-action-undo-switch', 'Undo the emulator switch', 'Annuler le changement d’émulateur');
    case gameHealth.ACTION.START_TRACKING:
      return t('gh-action-start-tracking', 'Watch this game', 'Surveiller ce jeu');
    case gameHealth.ACTION.UNMUTE_PROGRESS:
      return t('gh-action-unmute-progress', 'Unmute progress notifications', 'Réactiver les notifications de progression');
    case gameHealth.ACTION.FIX_APPID:
      return t('gh-action-fix-appid', 'Correct the game ID file', 'Corriger le fichier d’identification');
    case gameHealth.ACTION.SET_ONLINE:
      return t('gh-action-set-online', 'Turn off offline mode', 'Désactiver le mode hors ligne');
    case gameHealth.ACTION.UNDO_ONLINE:
      return t('gh-action-undo-online', 'Put offline mode back', 'Remettre le mode hors ligne');
    case gameHealth.ACTION.UNDO_REPAIR:
      return t('gh-action-undo-repair', 'Undo the last repair', 'Annuler la dernière réparation');
    case gameHealth.ACTION.FETCH_PROGRESS:
      return t('gh-action-fetch-progress', 'Fetch progress counters', 'Récupérer les compteurs de progression');
    case gameHealth.ACTION.APPLY_GOG_FIX:
      return t('gh-action-apply-gog-fix', 'Apply the GOG achievement fix', 'Appliquer le correctif de succès GOG');
    case gameHealth.ACTION.OPEN_MOD_PAGE:
      return t('gh-action-open-mod-page', 'Open the mod’s page', 'Ouvrir la page du mod');
    case gameHealth.ACTION.SET_EPIC_ARGS:
      return t('gh-action-epic-args', 'Add the Epic launch arguments', 'Ajouter les arguments de lancement Epic');
    case gameHealth.ACTION.LAUNCH_VIA_LOADER:
      return t('gh-action-launch-via-loader', 'Play through the ColdClient loader', 'Jouer par le loader ColdClient');
    case gameHealth.ACTION.LAUNCH_DIRECT:
      return t('gh-action-launch-direct', 'Play the game file directly', 'Lancer directement le fichier du jeu');
    case gameHealth.ACTION.SEED_RUNE_LIST:
      return t('gh-action-seed-rune-list', 'Fill in the achievement list', 'Remplir la liste des succès');
    case gameHealth.ACTION.COPY_REFRAMEWORK_SETTINGS:
      return t('gh-action-copy-reframework-settings', 'Copy the settings where the emulator looks', 'Copier les réglages là où l’émulateur regarde');
    default:
      return t('gh-action-test-notification', 'Send a test notification', 'Envoyer une notification de test');
  }
}

const GAME_HEALTH_ICON = { ok: 'fa-check-circle', warn: 'fa-exclamation-triangle', fail: 'fa-times-circle', info: 'fa-info-circle' };
// A relay loader with the proxy on offer has a fix one click away: a warning, not a dead end.
function gameHealthDisplayLevel(entry) {
  const offered = entry.id === 'uplay' && entry.level === gameHealth.LEVEL.FAIL && entry.params && entry.params.proxyOffered;
  return offered ? gameHealth.LEVEL.WARN : entry.level;
}
const GAME_HEALTH_STATE_ICON = { ready: 'fa-check-circle', attention: 'fa-exclamation-triangle', 'not-tracking': 'fa-times-circle', 'playtime-only': 'fa-clock' };

// A false alarm on a game that works can be dismissed for good, and brought back (#160).
function gameHealthIgnoreButton(entry) {
  const flagged = entry.level === gameHealth.LEVEL.FAIL || entry.level === gameHealth.LEVEL.WARN;
  if (!flagged && !entry.ignored) return '';
  const label = entry.ignored ? t('gh-unignore', 'Show again', 'Réafficher') : t('gh-ignore', 'Ignore', 'Ignorer');
  const signature = gameHealth.checkSignature(entry.ignored ? { ...entry, level: entry.ignoredLevel } : entry);
  return `<button type="button" class="gh-ignore" data-gh-ignore="${escapeHtml(signature)}" data-gh-ignored="${entry.ignored ? '1' : ''}" title="${escapeHtml(label)}" aria-label="${escapeHtml(label)}"><i class="fas ${
    entry.ignored ? 'fa-eye' : 'fa-eye-slash'
  }"></i></button>`;
}

function healthIgnores() {
  return createHealthIgnoreStore(getUserDataPath());
}

function paintGameHealth(report) {
  const root = $('#game-health');
  // Kept for the repairs that need a value out of the report they were offered by (the appid fix
  // needs the two ids). Re-reading the whole report would risk acting on a different one.
  root.data('report', report);
  const chip = root.find('.gh-state').attr('data-state', report.state);
  // The chip starts as a spinner; swapping the icon is what ends the loading state.
  chip.find('i').attr('class', `fas ${GAME_HEALTH_STATE_ICON[report.state] || GAME_HEALTH_ICON.info}`);
  chip.find('.gh-state-label').text(gameHealthStateLabel(report.state));
  root.find('.gh-explanation').text(gameHealthExplanation(report));
  // The library dot shows this same state, so the tile behind the panel is corrected as it is drawn.
  const reportAppid = String(root.attr('data-appid') || '');
  if (reportAppid) rememberGameHealthState(reportAppid, report.state);

  const simple = interfaceIsSimple();
  const mode = simple ? gameHealthInterfaceMode.SIMPLE : gameHealthInterfaceMode.ADVANCED;
  const checks = report.checks
    // Simple drops the purely diagnostic rows (interfaceMode.SIMPLE_HIDDEN_CHECKS). They are
    // filtered out of the DISPLAY only - the report they came from is unchanged, so the state, the
    // explanation and the offered repairs are identical in both modes.
    .filter((entry) => gameHealthInterfaceMode.isCheckVisible(entry.id, mode))
    .map((row) => {
      // An ignored row still says what it found, under its own muted look.
      const entry = row.ignored ? { ...row, level: row.ignoredLevel } : row;
      const value = gameHealthCheckValue(entry, simple);
      const level = gameHealthDisplayLevel(entry);
      return `<li data-level="${escapeHtml(level)}" data-check="${escapeHtml(entry.id)}"${row.ignored ? ' data-ignored="1"' : ''}>
        <i class="fas ${GAME_HEALTH_ICON[level] || GAME_HEALTH_ICON.info}"></i>
        <span class="gh-check-label">${escapeHtml(gameHealthCheckLabel(entry.id, simple))}</span>
        <span class="gh-check-value" title="${escapeHtml(value)}"><span class="gh-check-text">${escapeHtml(value)}</span></span>
        ${gameHealthIgnoreButton(row)}
      </li>`;
    })
    .join('');
  root.find('.gh-checks').html(checks);

  // The first action is the fix for the problem the explanation just named, so it leads.
  const actions = report.actions
    .map(
      (action, index) =>
        `<button type="button" class="inline-action-btn${index === 0 ? ' primary' : ' secondary'}" data-gh-action="${escapeHtml(action)}">${escapeHtml(
          gameHealthActionLabel(action)
        )}</button>`
    )
    .join('');
  root.find('.gh-actions').html(actions);
  paintUndoSwitch(root, gameList.find((g) => g.appid == reportAppid));
  paintUndoOffline(root, gameList.find((g) => g.appid == reportAppid), report);
  paintUndoRepair(root, gameList.find((g) => g.appid == reportAppid));

  root.find('.gh-technical-label').text(t('gh-technical', 'Technical details', 'Détails techniques'));
  root.find('.gh-copy').html(`<i class="fas fa-copy"></i> ${escapeHtml(t('gh-copy', 'Copy', 'Copier'))}`);
  root.find('.gh-technical-dump').text(JSON.stringify(report.technical, null, 2));
  paintGameHealthVerified(root, report);
  mirrorGameHealthState();
}

// ColdClient is GBE underneath and reads the steam_settings beside its loader (goldberg.diagnose);
// no other crack loader reads one, so they have no offline setting AW Next could change.
function loaderSteamSettings(loader) {
  return loader && loader.name === 'ColdClient' && loader.dir ? path.join(loader.dir, 'steam_settings') : '';
}

// The steam_settings folders whose offline=1 AW Next turned off and can put back: the one the report
// diagnosed, the game's own, or a ColdClient loader's.
function offlineUndoDirs(game, report) {
  if (!game || !game.gameDir || !fs.existsSync(game.gameDir)) return [];
  const technical = (report && report.technical) || {};
  const candidates = [technical.goldberg && technical.goldberg.steamSettings, game.steamSettings, loaderSteamSettings(crackLoaderDetect.detectWorkingCrackLoader(game.gameDir))];
  return [...new Set(candidates.filter(Boolean))].filter((dir) => awManagedConfig.offlineTurnedOffByAw(dir));
}

// The offline link is for a change no undo record covers (made before records existed): while one
// exists, "Undo the last repair" is the single way back, so the two never compete.
function paintUndoOffline(root, game, report) {
  const link = root.find('.gh-undo-online');
  link.text(gameHealthActionLabel(gameHealth.ACTION.UNDO_ONLINE));
  const recorded = !!(game && repairJournal.latest({ userDataPath: getUserDataPath(), appid: game.appid }));
  if (!recorded && offlineUndoDirs(game, report).length > 0) link.removeAttr('hidden');
  else link.attr('hidden', 'hidden');
}

function paintUndoRepair(root, game) {
  const link = root.find('.gh-undo-repair');
  link.text(gameHealthActionLabel(gameHealth.ACTION.UNDO_REPAIR));
  if (game && repairJournal.latest({ userDataPath: getUserDataPath(), appid: game.appid })) link.removeAttr('hidden');
  else link.attr('hidden', 'hidden');
}

// At most this many paths in the confirmation; the rest is counted.
const UNDO_PREVIEW_LINES = 25;

function undoPreviewLines(preview) {
  const lines = [...preview.restored.map((file) => `[+] ${file}`), ...preview.removed.map((file) => `[-] ${file}`), ...preview.skipped.map((entry) => `[=] ${entry.file}`)];
  return lines.length > UNDO_PREVIEW_LINES ? [...lines.slice(0, UNDO_PREVIEW_LINES), `... (+${lines.length - UNDO_PREVIEW_LINES})`] : lines;
}

// UNDO_REPAIR: the newest undo record for this game, after a confirmation that lists every file.
// The folder and dll layout the open report diagnosed, which both GBE steps below write into.
function ghDiagnosedGoldberg(report = null) {
  const diagnosed = report || $('#game-health').data('report');
  return { report: diagnosed, goldberg: (diagnosed && diagnosed.technical && diagnosed.technical.goldberg) || null };
}

function ghWritableAppid(appid, game) {
  return /^[0-9]+$/.test(String(appid)) ? String(appid) : game.steamappid || null;
}

function ghConfirmFiles({ title, message, plan, action, extra = '' }) {
  const relocate = plan.relocatedFrom
    ? t(
        'gh-confirm-repair-relocate',
        'The settings in {from} are not beside the emulator file, so the game never reads them. They are written next to it instead, and the old folder is left untouched.',
        'Les réglages de {from} ne sont pas à côté du fichier de l’émulateur : le jeu ne les lit jamais. Ils sont donc écrits à côté de celui-ci, et l’ancien dossier reste intact.',
        { from: plan.relocatedFrom }
      ) + '\n\n'
    : '';
  const files = t(
    'gh-confirm-repair-detail',
    'Files written in:\n{target}\n\n{writes}\n\nAny existing version of these files is copied to {backup} first.',
    'Fichiers écrits dans :\n{target}\n\n{writes}\n\nToute version existante de ces fichiers est d’abord copiée dans {backup}.',
    { target: plan.target, writes: plan.writes.join(', '), backup: plan.backup }
  );
  return remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
    type: 'question',
    title,
    message,
    detail: relocate + (extra ? extra + '\n\n' : '') + files,
    buttons: [t('cancel', 'Cancel', 'Annuler'), gameHealthActionLabel(action)],
    defaultId: 1,
    cancelId: 0,
    noLink: true,
  });
}

/*
  REPAIR_DATA since #194: achievements.json, stats.json and the icons they name, nothing else. An
  existing schema keeps its format; progress and stat definitions come from the generator when
  Settings uses Advanced steam_settings, else from games-infos-datas, and the dialog says which.
*/
// `bulk`: one game of a "Fix all" pass, on its own report. No dialog, no panel progress, and never the
// generator, which signs in to Steam and takes minutes a game.
async function ghRewriteAchievementSchema(appid, game, { report = null, bulk = false } = {}) {
  const writableAppid = ghWritableAppid(appid, game);
  const { report: diagnosed, goldberg: diagnosedGoldberg } = ghDiagnosedGoldberg(report);
  const advanced = ghUsesGenerator();
  // Asked for by the user, and the panel promises the missing icons: never gated on the automatic-repair setting.
  const plan = gameHealthRepair.planSchemaRewrite({
    steamSettings: (diagnosedGoldberg && diagnosedGoldberg.steamSettings) || game.steamSettings,
    gameDir: game.gameDir,
    achievementCount: (game.achievement && game.achievement.total) || 0,
    downloadIcons: true,
    dllDirs: (diagnosedGoldberg && diagnosedGoldberg.dllDirs) || [],
    exePath: (diagnosed && diagnosed.technical && diagnosed.technical.exe) || game.exe || '',
    advanced,
  });
  const source = advanced
    ? t('gh-confirm-schema-source-generator', 'Progress and stat definitions come from generate_emu_config, as chosen in Settings (Advanced steam_settings), with the Steam sign-in it saved.', 'Les définitions de progression et de statistiques viennent de generate_emu_config, comme choisi dans les Paramètres (steam_settings avancé), avec la connexion Steam qu’il a enregistrée.')
    : t('gh-confirm-schema-source-community', 'Progress and stat definitions come from the public games-infos-datas list. Choose Advanced steam_settings in Settings to take them from generate_emu_config instead.', 'Les définitions de progression et de statistiques viennent de la liste publique games-infos-datas. Choisis steam_settings avancé dans les Paramètres pour les prendre plutôt de generate_emu_config.');
  const confirmed = bulk ? 1 : ghConfirmFiles({
    title: t('gh-confirm-repair-title', 'Rewrite the achievement data?', 'Réécrire les données de succès ?'),
    message: t('gh-confirm-schema-message', 'AW Next will update this game’s achievement list, its progress and stat definitions, and any missing icon. No other emulator file is changed.', 'AW Next va mettre à jour la liste des succès de ce jeu, ses définitions de progression et de statistiques, et les icônes manquantes. Aucun autre fichier de l’émulateur n’est modifié.'),
    plan,
    action: gameHealth.ACTION.REPAIR_DATA,
    extra: source,
  });
  if (confirmed !== 1) return false;

  const showProgress = bulk ? () => {} : setGameHealthProgress;
  const pushProgress = bulk ? () => {} : ghThrottledProgress();
  let summary;
  try {
    showProgress({ phase: 'fetch' });
    // The cached list may predate a DLC, and the emulator only knows what is written here.
    await steamParser.refreshListBeforeWrite(
      {
        appID: writableAppid,
        lang: schemaLanguage.get(appid) || app.config?.achievement?.lang,
        disableAutoRefresh: app.config?.achievement?.disableAutoRefresh === true,
      },
      game.achievement && game.achievement.list
    );
    const reference = await ghSchemaReference.load({
      appid: writableAppid,
      cacheDir: getUserDataPath(),
      advanced,
      genEmu: advanced && !bulk ? require(path.join(appPath, 'parser/genEmuConfig.js')) : null,
      toolCacheDir: healthToolCaches.toolCacheDir(getUserDataPath(), 'emuConfig'),
      log: debug,
    });
    debug.log(`[health] ${appid} schema reference: ${reference.origin || 'none'} (${reference.progress.length} progress, ${reference.stats.length} stats)`);
    const links = (diagnosedGoldberg && diagnosedGoldberg.save && diagnosedGoldberg.save.file)
      ? goldberg.inferredStatLinks({ steamSettings: plan.target, schemaList: game.achievement && game.achievement.list, saveFolders: [path.dirname(diagnosedGoldberg.save.file)] })
      : [];
    showProgress({ phase: 'backup', done: 0, total: 0 });
    const roots = () => repairJournal.gbeRoots({ settingsDirs: [plan.target] });
    summary = await journaledRepair(appid, gameHealth.ACTION.REPAIR_DATA, roots, () =>
      gameHealthRepair.rewriteAchievementSchema({
        gbeSchema: ghSchemaFiles,
        plan,
        schema: inOwnTexts(game),
        emulator: (diagnosedGoldberg && diagnosedGoldberg.emulator) || 'gbe',
        language: (app.config.achievement && app.config.achievement.lang) || 'english',
        reference,
        links,
        onProgress: pushProgress,
        downloadIcon: ghIconDownloader(writableAppid),
      })
    );
  } finally {
    showProgress(null);
  }
  if (!bulk) await ghShowSchemaResult(summary);
  return true;
}

// See steam.js resolveWorkingIconUrl: a new appid's raw icon url can 404 on Steam's primary CDN.
function ghIconDownloader(writableAppid) {
  const request = require('request-zero');
  return async (url, dir) => {
    const resolved = (await steamParser.resolveWorkingIconUrl(writableAppid, url)) || url;
    const r = await request.download(resolved, dir);
    return r && r.path;
  };
}

// Coalesced progress paints: a big game reports hundreds of icons (see setGameHealthProgress).
function ghThrottledProgress() {
  const PROGRESS_PAINT_MS = 80;
  let lastPaint = 0;
  let lastPhase = '';
  return (progress) => {
    const now = Date.now();
    const phaseChanged = progress && progress.phase !== lastPhase;
    const finished = progress && (progress.phase === 'done' || (progress.total > 0 && progress.done >= progress.total));
    if (!phaseChanged && !finished && now - lastPaint < PROGRESS_PAINT_MS) return;
    lastPaint = now;
    lastPhase = progress ? progress.phase : '';
    setGameHealthProgress(progress);
  };
}

// Async, so the progress bar is gone before the modal freezes the frame (see the old repair).
function ghShowSchemaResult(summary) {
  const s = summary.schema;
  const changes = s.added.length + s.filled + s.progress.added.length + s.progress.updated.length + summary.stats.added.length + summary.stats.updated.length;
  const lines = [];
  if (!s.kept) lines.push(t('repair-complete-message', 'Wrote {count} achievements to {path}', '{count} succès écrits dans {path}', { count: summary.achievementsJson.length, path: summary.steamSettings }));
  else if (changes === 0) lines.push(t('gh-schema-result-unchanged', 'The achievement list was already complete: nothing was changed.', 'La liste des succès était déjà complète : rien n’a été modifié.'));
  else {
    lines.push(
      t('gh-schema-result-kept', 'The existing file was kept in its own format: {added} achievement(s) added, {filled} text(s) filled, {progress} progress definition(s) and {stats} stat(s) updated.', 'Le fichier existant a été gardé dans son format : {added} succès ajouté(s), {filled} texte(s) complété(s), {progress} définition(s) de progression et {stats} statistique(s) mises à jour.', {
        added: s.added.length,
        filled: s.filled,
        progress: s.progress.added.length + s.progress.updated.length,
        stats: summary.stats.added.length + summary.stats.updated.length,
      })
    );
  }
  lines.push(t('diagnosis-icons-summary', 'icons: {downloaded} downloaded, {failed} failed, {skipped} skipped', 'icônes : {downloaded} téléchargées, {failed} en échec, {skipped} ignorées', summary.icons));
  if (summary.icons.unavailable) lines.push(t('diagnosis-icons-unavailable', 'Steam has no achievement artwork for this game yet, so no icon could be downloaded. The achievement list itself is complete; run the repair again once the artwork is published.', "Steam n'a pas encore d'illustrations de succès pour ce jeu : aucune icône n'a pu être téléchargée. La liste des succès est complète ; relancez la réparation une fois les illustrations publiées."));
  return remote.dialog.showMessageBox(remote.getCurrentWindow(), {
    type: 'info',
    title: t('repair-complete', 'Repair complete', 'Réparation terminée'),
    message: lines[0],
    detail: lines.slice(1).join('\n'),
    noLink: true,
  });
}

/*
  WRITE_CONFIG: the settings files the old rewrite also stamped, now only on request and only what
  the emulator gets no value for. A game's own identity is replaced only when "Write account name
  and language" is on AND the user says yes here: a per-game Steam ID can own its saves (#196).
*/
async function ghCompleteEmulatorSettings(appid, game, { report = null, bulk = false } = {}) {
  const writableAppid = ghWritableAppid(appid, game);
  const { report: diagnosed, goldberg: diagnosedGoldberg } = ghDiagnosedGoldberg(report);
  if (!diagnosedGoldberg) return false;
  const base = gameHealthRepair.planAchievementDataRepair({
    steamSettings: diagnosedGoldberg.steamSettings || game.steamSettings,
    gameDir: game.gameDir,
    dllDirs: diagnosedGoldberg.dllDirs || [],
    exePath: (diagnosed && diagnosed.technical && diagnosed.technical.exe) || game.exe || '',
  });
  const emulatorOptions = (app.config && app.config.emulator) || {};
  const step = ghSettingsStep.plan({
    steamSettings: base.target,
    gameDir: game.gameDir,
    codes: (diagnosedGoldberg.issues || []).map((issue) => issue && issue.code),
    // Clicked and confirmed for this game: the DLC list is written whatever the automatic-repair setting says.
    manageDlc: !bulk || emulatorOptions.manageDlc === true,
    identity: goldberg.userIdentity(app.config, schemaLanguage.get(appid) || app.config?.achievement?.lang),
    stamp: emulatorOptions.stampIdentity === true,
    emulator: diagnosedGoldberg.emulator || 'gbe',
  });
  if (step.writes.length === 0) {
    if (bulk) return false;
    remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
      type: 'info',
      title: gameHealthActionLabel(gameHealth.ACTION.WRITE_CONFIG),
      message: t('gh-config-nothing', 'Nothing to add: the emulator already gets every one of these settings.', 'Rien à ajouter : l’émulateur reçoit déjà chacun de ces réglages.'),
      noLink: true,
    });
    return false;
  }
  const title = t('gh-confirm-config-title', 'Complete the emulator settings?', 'Compléter les réglages de l’émulateur ?');
  const confirmed = bulk ? 1 : ghConfirmFiles({
    title,
    message: t('gh-confirm-config-message', 'AW Next will add only the settings this game is missing. What the emulator’s global settings already give is left to them, and the achievement list is not touched.', 'AW Next va ajouter uniquement les réglages qui manquent à ce jeu. Ce que les réglages globaux de l’émulateur donnent déjà leur est laissé, et la liste des succès n’est pas touchée.'),
    plan: { ...base, writes: step.writes },
    action: gameHealth.ACTION.WRITE_CONFIG,
  });
  if (confirmed !== 1) return false;
  const replaceIdentity = !bulk && step.conflicts.length > 0 && ghAskReplaceIdentity(step.conflicts);
  const roots = () => repairJournal.gbeRoots({ settingsDirs: [base.target], files: launchAppIdFiles(game.gameDir) });
  const result = await journaledRepair(appid, gameHealth.ACTION.WRITE_CONFIG, roots, () =>
    ghSettingsStep.apply({ plan: step, appid: writableAppid, fetchDlc: (id) => steamParser.getDLCList(id), replaceIdentity })
  );
  debug.log(`[health] ${appid} emulator settings completed in ${result.steamSettings}: ${result.written.join(', ') || 'nothing'} (identity ${replaceIdentity ? 'replaced' : 'kept'})`);
  return true;
}

// Yes only on an explicit click: the default keeps the game's own account.
function ghAskReplaceIdentity(conflicts) {
  const answer = remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
    type: 'warning',
    title: gameHealthActionLabel(gameHealth.ACTION.WRITE_CONFIG),
    message: t('gh-confirm-config-identity', 'This game has its own account in configs.user.ini ({current}). Replace it with the one from Settings ({wanted})? The game’s saves may be tied to it.', 'Ce jeu a son propre compte dans configs.user.ini ({current}). Le remplacer par celui des Paramètres ({wanted}) ? Les sauvegardes du jeu peuvent y être liées.', {
      current: conflicts.map((c) => `${c.key}=${c.current}`).join(', '),
      wanted: conflicts.map((c) => `${c.key}=${c.wanted}`).join(', '),
    }),
    buttons: [t('gh-keep-game-identity', 'Keep the game’s', 'Garder celui du jeu'), t('gh-replace-identity', 'Replace', 'Remplacer')],
    defaultId: 0,
    cancelId: 0,
    noLink: true,
  });
  return answer === 1;
}

// Settings > Advanced > Repair game data (util/repairAll.js). The result line, or '' when the user cancels.
// oxlint-disable-next-line no-unused-vars -- called by ui/collections.js through the renderer's shared global scope.
async function repairAllSafely(games, onProgress) {
  const title = $('#repair-data-label').text();
  const confirmed = remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
    type: 'question',
    title,
    message: t('repair-all-message', 'Fix what can be fixed safely? Games that need attention: {count}', 'Réparer ce qui peut l’être sans risque ? Jeux à vérifier : {count}', { count: games.length }),
    detail: `${t(
      'repair-all-detail',
      'AW Next only completes achievement lists, icons and emulator settings. It never replaces a crack or emulator DLL, and your unlocks are kept. Games that need more stay in "Needs attention".',
      'AW Next complète seulement les listes de succès, les icônes et les réglages de l’émulateur. Il ne remplace jamais une DLL du crack ou de l’émulateur, et tes succès débloqués sont gardés. Les jeux qui demandent plus restent dans « À vérifier ».'
    )}\n\n${gameHealthOfflineTurnedOffLine()}`,
    buttons: [t('cancel', 'Cancel', 'Annuler'), t('fix-all', 'Fix all', 'Réparer tous')],
    defaultId: 1,
    cancelId: 0,
    noLink: true,
  });
  if (confirmed !== 1) return '';
  const repairs = {
    [gameHealth.ACTION.REPAIR_DATA]: ghRewriteAchievementSchema,
    [gameHealth.ACTION.WRITE_CONFIG]: ghCompleteEmulatorSettings,
    [gameHealth.ACTION.SET_ONLINE]: turnEmulatorOfflineModeOff,
  };
  const { fixed } = await repairAll.run({
    // A game another crack serves (online fixes included) has no emulator section in its report: skipped there.
    games,
    inspect: async (game) => {
      const report = gameHealth.deriveHealth(await collectGameHealthSignals(game.appid, { readOnly: true, askSteam: true }));
      rememberGameHealthState(game.appid, report.state);
      return report;
    },
    repair: (game, action, report) => repairs[action](game.appid, game, { report, bulk: true }),
    needsAttention: (report) => gameHealth.isAttentionState(report.state),
    onProgress,
    log: (line) => debug.log(line),
  });
  await refreshLibraryAfterGameHealthRepair();
  return t('repair-all-result', 'Fixed: {fixed}. Still to check one by one: {left}.', 'Réparés : {fixed}. Encore à vérifier un par un : {left}.', { fixed, left: games.length - fixed });
}

function undoLastRepair(appid, game) {
  const userDataPath = getUserDataPath();
  const preview = repairJournal.undo({ userDataPath, appid: game.appid || appid, dryRun: true });
  if (!preview) return true;
  const confirmed = remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
    type: 'question',
    title: gameHealthActionLabel(gameHealth.ACTION.UNDO_REPAIR),
    message: t(
      'gh-confirm-undo-repair-message',
      'AW Next will put back the files the repair of {when} changed ([+]) and remove the ones it created ([-]).',
      'AW Next va remettre les fichiers modifiés par la réparation du {when} ([+]) et supprimer ceux qu’elle a créés ([-]).',
      { when: new Date(preview.createdAt).toLocaleString() }
    ),
    detail: undoPreviewLines(preview).join('\n'),
    buttons: [t('cancel', 'Cancel', 'Annuler'), t('restore', 'Restore', 'Restaurer')],
    defaultId: 1,
    cancelId: 0,
    noLink: true,
  });
  if (confirmed !== 1) return false;
  const result = repairJournal.undo({ userDataPath, appid: game.appid || appid });
  if (result.rolledBack) {
    // A file the running game holds: nothing changed, and the same Undo works once it is closed.
    debug.log(`[health] ${appid} undo of ${result.createdAt} taken back: could not write ${result.failed.map((entry) => `${entry.file} (${entry.reason})`).join(', ')}`);
    remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
      type: 'warning',
      title: gameHealthActionLabel(gameHealth.ACTION.UNDO_REPAIR),
      message: t(
        'nothing-changed-files-locked',
        'Nothing was changed: these files could not be written. Close the game if it is running, then try again.',
        'Rien n’a été modifié : ces fichiers n’ont pas pu être écrits. Ferme le jeu s’il est lancé, puis réessaie.'
      ),
      detail: result.failed.map((entry) => entry.file).join('\n'),
      noLink: true,
    });
    return false;
  }
  debug.log(`[health] ${appid} undid the repair of ${result.createdAt}: ${result.restored.length} put back, ${result.removed.length} removed, ${result.skipped.length} left`);
  if (result.skipped.length > 0) {
    remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
      type: 'info',
      title: gameHealthActionLabel(gameHealth.ACTION.UNDO_REPAIR),
      message: t(
        'gh-undo-repair-skipped',
        'These files were left as they are, because they changed after the repair or could not be written:',
        'Ces fichiers ont été laissés tels quels, car ils ont changé depuis la réparation ou n’ont pas pu être écrits :'
      ),
      detail: result.skipped.map((entry) => entry.file).join('\n'),
      noLink: true,
    });
  }
  return true;
}

// SET_ONLINE: the one offline= line of a ColdClient loader's settings, after a confirmation.
async function turnEmulatorOfflineModeOff(appid, game, { report = null, bulk = false } = {}) {
  // A ColdClient loader's folder, else the steam_settings the diagnosis read (a plain GBE setup,
  // which the schema rewrite no longer touches since #194).
  const { goldberg: diagnosedGoldberg } = ghDiagnosedGoldberg(report);
  const diagnosedSettings = (diagnosedGoldberg && diagnosedGoldberg.steamSettings) || '';
  const settings = loaderSteamSettings(crackLoaderDetect.detectWorkingCrackLoader(game.gameDir)) || diagnosedSettings;
  if (!goldberg.offlineModeIn(settings)) return true;
  const confirmed = bulk ? 1 : remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
    type: 'question',
    title: gameHealthActionLabel(gameHealth.ACTION.SET_ONLINE),
    message: t(
      'gh-confirm-set-online-message',
      'AW Next will change offline=1 to offline=0 in configs.main.ini and nothing else. The current file is kept, and the link at the bottom of this panel puts it back.',
      'AW Next va remplacer offline=1 par offline=0 dans configs.main.ini, et rien d’autre. Le fichier actuel est conservé, et le lien en bas de ce panneau le remet.'
    ),
    detail: path.join(settings, 'configs.main.ini'),
    buttons: [t('cancel', 'Cancel', 'Annuler'), gameHealthActionLabel(gameHealth.ACTION.SET_ONLINE)],
    defaultId: 1,
    cancelId: 0,
    noLink: true,
  });
  if (confirmed !== 1) return false;
  const roots = repairJournal.gbeRoots({ files: [path.join(settings, 'configs.main.ini')] });
  const result = await journaledRepair(appid, gameHealth.ACTION.SET_ONLINE, roots, () => goldberg.turnOfflineModeOff({ steamSettings: settings }));
  debug.log(`[health] ${appid} offline mode turned off in ${settings} (copy in ${result.backupDir || 'none'})`);
  return true;
}

// The Steam\RUNE\<appid> folder this game's unlocks are read from, if any.
function runeSaveDirOf(game) {
  const paths = Array.isArray(game.dataPaths) && game.dataPaths.length ? game.dataPaths : game.dataPath ? [{ path: game.dataPath }] : [];
  const found = paths.find((entry) => entry && runeSeed.isRuneSaveDir(entry.path) && fs.existsSync(entry.path));
  return found ? found.path : '';
}

/*
  SEED_RUNE_LIST (#246, #278): RUNE's achievements.ini filled with every achievement, locked, while
  the game is closed (RUNE rewrites the file on exit). The scan does the same under the automatic
  fix setting (achievements.js seedRuneLists); this button is for when that is off.
*/
async function seedRuneList(appid, game) {
  const dir = runeSaveDirOf(game);
  const names = ((game.achievement && game.achievement.list) || []).map((entry) => entry && entry.name).filter(Boolean);
  if (!dir || names.length === 0) return false;
  const running = await isAnyGameRunning();
  if (running !== false) {
    remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
      type: 'info',
      title: gameHealthActionLabel(gameHealth.ACTION.SEED_RUNE_LIST),
      message: running
        ? t('relock-ach-running', 'Close the game first.', 'Ferme d’abord le jeu.')
        : t('relock-ach-running-unknown', 'AW Next could not tell whether a game is running, so nothing was changed.', 'AW Next n’a pas pu savoir si un jeu est lancé, donc rien n’a été modifié.'),
      noLink: true,
    });
    return false;
  }
  const file = runeSeed.listFile(dir);
  const confirmed = remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
    type: 'question',
    title: gameHealthActionLabel(gameHealth.ACTION.SEED_RUNE_LIST),
    message: t(
      'gh-confirm-seed-rune-message',
      'AW Next will add the {count} achievements of this game to achievements.ini, all locked, and keep what is already there. Keep the game closed until it is done. The current file is kept, and the link at the bottom of this panel puts it back.',
      'AW Next va ajouter les {count} succès de ce jeu à achievements.ini, tous verrouillés, en gardant ce qui y est déjà. Garde le jeu fermé jusqu’à la fin. Le fichier actuel est conservé, et le lien en bas de ce panneau le remet.',
      { count: names.length }
    ),
    detail: file,
    buttons: [t('cancel', 'Cancel', 'Annuler'), gameHealthActionLabel(gameHealth.ACTION.SEED_RUNE_LIST)],
    defaultId: 1,
    cancelId: 0,
    noLink: true,
  });
  if (confirmed !== 1) return false;
  const roots = repairJournal.gbeRoots({ files: [file] });
  const result = await journaledRepair(appid, gameHealth.ACTION.SEED_RUNE_LIST, roots, () => runeSeed.seed({ dir, names }));
  debug.log(`[health] ${appid} seeded RUNE achievements (${result.added.length} locked entries) in ${result.file}`);
  return true;
}

// COPY_REFRAMEWORK_SETTINGS: the diagnosed steam_settings copied into REFramework's _storage_.
async function copyReframeworkSettings(appid) {
  const diagnosed = $('#game-health').data('report');
  const settings = (diagnosed && diagnosed.technical && diagnosed.technical.goldberg && diagnosed.technical.goldberg.steamSettings) || '';
  const found = reframeworkStorage.inspect(settings);
  if (!found || found.state === 'current') return true;
  const confirmed = remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
    type: 'question',
    title: gameHealthActionLabel(gameHealth.ACTION.COPY_REFRAMEWORK_SETTINGS),
    message: t(
      'gh-confirm-copy-reframework-settings',
      'AW Next will copy the steam_settings folder into REFramework’s _storage_ folder, creating it if needed. The original stays where it is. Start the game again afterwards. The link at the bottom of this panel removes the copy.',
      'AW Next va copier le dossier steam_settings dans le dossier _storage_ de REFramework, en le créant au besoin. L’original reste en place. Relance ensuite le jeu. Le lien en bas de ce panneau retire la copie.'
    ),
    detail: `${found.settingsDir}\n→ ${found.target}`,
    buttons: [t('cancel', 'Cancel', 'Annuler'), gameHealthActionLabel(gameHealth.ACTION.COPY_REFRAMEWORK_SETTINGS)],
    defaultId: 1,
    cancelId: 0,
    noLink: true,
  });
  if (confirmed !== 1) return false;
  const result = await journaledRepair(appid, gameHealth.ACTION.COPY_REFRAMEWORK_SETTINGS, reframeworkStorage.journalRoots(found), () =>
    reframeworkStorage.copySettings({ steamSettings: settings })
  );
  debug.log(`[health] ${appid} steam_settings copied for REFramework into ${result.target} (${result.copied.length} file(s))`);
  return true;
}

// UNDO_ONLINE: every offline=1 AW Next turned off for this game, put back after a confirmation.
async function putEmulatorOfflineModeBack(appid, game) {
  const dirs = offlineUndoDirs(game, $('#game-health').data('report'));
  if (dirs.length === 0) return true;
  const confirmed = remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
    type: 'question',
    title: gameHealthActionLabel(gameHealth.ACTION.UNDO_ONLINE),
    message: t('gh-confirm-undo-online-message', 'AW Next will set offline=1 back in configs.main.ini, as it was before.', 'AW Next va remettre offline=1 dans configs.main.ini, comme avant.'),
    detail: dirs.map((dir) => path.join(dir, 'configs.main.ini')).join('\n'),
    buttons: [t('cancel', 'Cancel', 'Annuler'), t('restore', 'Restore', 'Restaurer')],
    defaultId: 1,
    cancelId: 0,
    noLink: true,
  });
  if (confirmed !== 1) return false;
  const roots = repairJournal.gbeRoots({ files: dirs.map((dir) => path.join(dir, 'configs.main.ini')) });
  await journaledRepair(appid, gameHealth.ACTION.UNDO_ONLINE, roots, () => {
    for (const dir of dirs) goldberg.restoreOfflineMode({ steamSettings: dir });
  });
  debug.log(`[health] ${appid} offline mode put back in ${dirs.join(', ')}`);
  return true;
}

// Where a runtime switch can have set a crack's files aside: the game root and every steam_api dll folder.
function runtimeDirsOf(game) {
  if (!game || !game.gameDir || !fs.existsSync(game.gameDir)) return [];
  return [game.gameDir, ...goldberg.detectEmulator(game.gameDir).dll.map((dll) => path.dirname(dll))];
}

function switchedRuntimeDirs(game) {
  return crackLoaderDetect.switchedLoaderDirs(runtimeDirsOf(game));
}

// Is this dll the GBE build AW Next installs? Tells its own leftovers from a release's runtime.
function isAwGbeBuild(file) {
  return gbeInstaller.matchesCachedDll(file, healthToolCaches.toolCacheDir(getUserDataPath(), 'gbeFork'), gbeInstaller.archOfSteamApiFile(file));
}

// A switch to undo, or the dlls an earlier one left behind in a crack's folders.
function hasSwitchToUndo(game) {
  return switchedRuntimeDirs(game).length > 0 || runtimeSwitchUndo.leftoverDlls({ dirs: runtimeDirsOf(game), isAwBuild: isAwGbeBuild }).length > 0;
}

function paintUndoSwitch(root, game) {
  const link = root.find('.gh-undo-switch');
  link.text(gameHealthActionLabel(gameHealth.ACTION.UNDO_SWITCH_RUNTIME));
  const hasUplayBackup = !!game && !!game.gameDir && fs.existsSync(game.gameDir) && uplayR2.listConfigBackups(game.gameDir).length > 0;
  if (hasSwitchToUndo(game) || hasUplayBackup) link.removeAttr('hidden');
  else link.attr('hidden', 'hidden');
}

// The state chip is also worn on the panel's title band, where it is seen whatever is scrolled.
function mirrorGameHealthState() {
  const chip = $('#game-health .gh-state');
  const mirror = $('#game-config-state');
  const changed = mirror.attr('data-state') !== chip.attr('data-state');
  mirror.attr('data-state', chip.attr('data-state')).html(chip.html());
  // Replays the chip's entrance only when the verdict itself changed.
  if (changed) {
    mirror.removeClass('is-fresh');
    void mirror[0].offsetWidth;
    mirror.addClass('is-fresh');
  }
}

/*
  "Achievements checked N days ago", linking to the control that forces a recheck now. Steam
  announces nothing when a game update adds achievements, so the list is re-read on a 3-day cadence
  (steam.js, descBackfilledAt) - the only honest answer to "is this current?". Advanced only: the
  cadence is machinery a Simple user isn't asked to manage.
*/
function gameHealthVerifiedLabel(stampMs) {
  if (!stampMs) return t('gh-verified-never', 'Achievement list never checked', 'Liste des succès jamais vérifiée');
  // Intl phrases the delay ("3 days ago", "yesterday") with the right plural and wording for the
  // language; the locale files only carry the sentence it is dropped into.
  const when = intlFormat.formatRelativeTime(stampMs, uiLang());
  return t('gh-verified-when', 'Achievements checked {when}', 'Succès vérifiés {when}', { when });
}

function paintGameHealthVerified(root, report) {
  const el = root.find('.gh-verified');
  if (!el.length) return;
  // A negative or future stamp is a clock change, not a check: treat it as never rather than
  // rendering "checked -3 days ago".
  const raw = Number(report && report.technical && report.technical.achievementsCheckedAt) || 0;
  const stamp = raw > 0 && raw <= Date.now() ? raw : 0;
  el.text(gameHealthVerifiedLabel(stamp));
  el.attr('title', t('gh-verified-hint', 'Open the setting that rechecks achievement lists', 'Ouvrir le réglage qui revérifie les listes de succès'));
  el.removeAttr('hidden');
}

/*
  Drive the Game Health repair progress bar. "Repair the achievement data" downloads two icons per
  achievement, so a large game can sit for a minute looking frozen/hung. Phases with a countable
  unit of work (the icons) fill the bar; phases without one (backup, schema/config writes) switch
  it to an indeterminate sweep instead of inventing a percentage.
*/
const GAME_HEALTH_PROGRESS_LABEL = {
  backup: () => t('gh-progress-backup', 'Backing up the current files…', 'Sauvegarde des fichiers actuels…'),
  icons: () => t('gh-progress-icons', 'Downloading achievement icons…', 'Téléchargement des icônes de succès…'),
  schema: () => t('gh-progress-schema', 'Writing the achievement list…', 'Écriture de la liste des succès…'),
  config: () => t('gh-progress-config', 'Writing the emulator settings…', 'Écriture des réglages de l’émulateur…'),
  // No countable unit in these, so they sweep: a download, a Steam lookup, a library re-read.
  fetch: () => t('gh-progress-fetch', 'Asking Steam for the progress counters…', 'Demande des compteurs de progression à Steam…'),
  runtime: () => t('gh-progress-runtime', 'Downloading and installing the emulator…', 'Téléchargement et installation de l’émulateur…'),
  uplay: () => t('gh-progress-uplay', 'Repairing Ubisoft achievement support…', 'Réparation de la prise en charge des succès Ubisoft…'),
  rescan: () => t('gh-progress-rescan', 'Re-reading the library…', 'Relecture de la bibliothèque…'),
};

function setGameHealthProgress(progress) {
  const box = $('#game-health').find('.gh-progress');
  if (!box.length) return;
  if (!progress || progress.phase === 'done') {
    box.attr('hidden', 'hidden').removeAttr('data-indeterminate');
    box.find('.gh-progress-fill').css('width', '0%');
    box.find('.gh-progress-count').text('');
    return;
  }
  const { phase, done = 0, total = 0 } = progress;
  const label = GAME_HEALTH_PROGRESS_LABEL[phase];
  box.removeAttr('hidden');
  box.find('.gh-progress-label').text(label ? label() : '');
  // total 0 means "no countable work here", which is not the same as "0 of 0 done".
  const determinate = Number(total) > 0;
  const track = box.find('.gh-progress-track');
  if (determinate) {
    const percent = Math.max(0, Math.min(100, Math.round((Number(done) / Number(total)) * 100)));
    box.removeAttr('data-indeterminate');
    box.find('.gh-progress-fill').css('width', `${percent}%`);
    box.find('.gh-progress-count').text(`${formatCount(done)} / ${formatCount(total)}`);
    track.attr('aria-valuenow', String(percent));
  } else {
    box.attr('data-indeterminate', 'true');
    box.find('.gh-progress-count').text('');
    track.removeAttr('aria-valuenow');
  }
}

// The report is being (re)collected. Also used on its own while a repair waits for the library to
// be re-read: the panel has to look busy for that wait, not finished and wrong.
function showGameHealthChecking() {
  const root = $('#game-health');
  const chip = root.find('.gh-state').attr('data-state', 'loading');
  // Restore the spinner: a previous report for another game replaced it with its own state icon.
  chip.find('i').attr('class', 'fas fa-circle-notch fa-spin');
  chip.find('.gh-state-label').text(t('gh-loading', 'Checking…', 'Vérification…'));
  root.find('.gh-explanation').text('');
  root.find('.gh-checks').empty();
  root.find('.gh-actions').empty();
  mirrorGameHealthState();
}

/*
  Repairs that wrote files also changed what the last library scan believes about this game: its
  achievement list, the folders its unlocks are read from, whether it counts as installed. The
  report re-reads the disk itself, but those come from the scan - which is why the panel used to
  need a manual refresh (F5) before it told the truth about a game it had just repaired. Actions
  that only flip a setting (mute, watch, test) change nothing the scan reported, and skip this.
*/
const GAME_HEALTH_ACTIONS_NEEDING_RESCAN = new Set([
  gameHealth.ACTION.REPAIR_DATA,
  gameHealth.ACTION.WRITE_CONFIG,
  gameHealth.ACTION.REPAIR_UPLAY,
  gameHealth.ACTION.REPAIR_UPLAY_TICKET,
  gameHealth.ACTION.REMOVE_UPLAY_TICKET,
  gameHealth.ACTION.RESTORE_UPLAY_LOADER,
  gameHealth.ACTION.INSTALL_UPLAY_PROXY,
  gameHealth.ACTION.REMOVE_UPLAY_PROXY,
  gameHealth.ACTION.INSTALL_RUNTIME,
  gameHealth.ACTION.SWITCH_RUNTIME,
  gameHealth.ACTION.UNDO_SWITCH_RUNTIME,
  gameHealth.ACTION.UNDO_REPAIR,
  gameHealth.ACTION.FIX_APPID,
  gameHealth.ACTION.APPLY_GOG_FIX,
  gameHealth.ACTION.FETCH_PROGRESS,
]);

async function refreshLibraryAfterGameHealthRepair() {
  try {
    await app.onStart();
  } catch (err) {
    // A scan that fails leaves the previous library in place; the report below is still worth
    // painting, so this must not become the error the user is shown for their repair.
    debug.error(`[health] the library could not be re-read after a repair => ${formatErr(err)}`);
  }
}

async function renderGameHealth(appid) {
  const root = $('#game-health');
  root.attr('data-appid', String(appid));
  const chip = root.find('.gh-state');
  showGameHealthChecking();
  setGameHealthProgress(null);

  try {
    const signals = await collectGameHealthSignals(appid);
    // The panel can be reopened on another game while the folder walk is still running.
    if (String(root.attr('data-appid')) !== String(appid)) return;
    paintGameHealth(gameHealth.deriveHealth(signals));
  } catch (err) {
    debug.error(`[health] report failed for ${appid} => ${formatErr(err)}`);
    if (String(root.attr('data-appid')) !== String(appid)) return;
    chip.attr('data-state', gameHealth.STATE.ATTENTION);
    chip.find('i').attr('class', `fas ${GAME_HEALTH_STATE_ICON[gameHealth.STATE.ATTENTION]}`);
    chip.find('.gh-state-label').text(gameHealthStateLabel(gameHealth.STATE.ATTENTION));
    root.find('.gh-explanation').text(`${t('unexpected-error', 'Unexpected Error', 'Erreur inattendue')} - ${err && (err.message || err)}`);
  }
}

async function notificationPreviewGame(appid) {
  const game = gameList.find((entry) => entry.appid == appid) || {};
  const art = game.img || {};
  const artAppid = game.steamappid || appid;
  const resolveArt = async (token) => {
    if (!token) return '';
    try {
      const resolved = await ipcRenderer.invoke('fetch-icon', token, artAppid);
      if (!resolved) return '';
      return resolved.startsWith('file://') ? require('url').fileURLToPath(resolved) : resolved;
    } catch (err) {
      debug.log(`[notification-preview] could not resolve artwork "${token}" for ${appid} => ${formatErr(err)}`);
      return '';
    }
  };

  const [square, image] = await Promise.all([
    ipcRenderer
      .invoke('resolve-square-logo', {
        appid: artAppid,
        libraryAppid: String(appid),
        name: game.name || '',
        sources: [art.icon, art.logo, art.portrait, art.header].filter(Boolean),
        platform: game.platform || '',
      })
      .catch(() => ''),
    resolveArt(art.header || art.background || art.icon || art.logo),
  ]);
  const icon = square && square.startsWith('file://') ? require('url').fileURLToPath(square) : square || '';
  // `appid` is the id artwork is cached under; `libraryAppid` is the one the game's own settings
  // (its notification preset, its custom position) are keyed on. For a namespaced game they differ.
  return { appid: artAppid, libraryAppid: String(appid), name: game.name || '', icon, image };
}

async function testGameNotification(appid, kind, button) {
  const root = $('#game-notifications');
  let settings = {};
  if (String(root.attr('data-appid')) === String(appid) && root.attr('data-loaded') === 'true') {
    settings = gameNotificationSettingsFromPanel();
  } else {
    settings = gameNotificationPreset.normalizeSettings(
      (await ipcRenderer.invoke('game-preset:get', String(appid)).catch(() => ({}))) || {}
    );
  }
  const game = await notificationPreviewGame(appid);
  await window.testAchievementWatcherNotification(
    app.config?.notification_transport?.mode,
    button,
    settings,
    game,
    kind
  );
}

// The GOG fix on a gogFixTarget(), from the right-click menu or from this panel. Throws when nothing
// could be installed, or when GOG's database does not name the game of a copy without its marker.
async function applyGogUniverseLanFix(appid, target) {
  const gameDir = target.root;
  // UniverseLAN reads %LOCALAPPDATA% of the host the game runs in (its Wine prefix on Linux).
  const gameHost =
    process.platform === 'win32'
      ? winHosts.hostsFor(gameDir).find((host) => host.windowsPath(winHosts.hostPath(host, 'LOCALAPPDATA')))
      : require(path.join(appPath, 'util/gamePrefix.js')).prefixHostFor(gameDir);
  const localAppData = gameHost ? winHosts.hostPath(gameHost, 'LOCALAPPDATA') : '';
  if (!gameHost && process.platform !== 'win32') {
    const message = t(
      'gog-fix-no-prefix',
      'AW Next cannot find the Wine or Proton prefix of this game, so nothing was changed. Start the game once from Steam, Lutris or Heroic, close it, then try again.',
      "AW Next ne trouve pas le préfixe Wine ou Proton de ce jeu, donc rien n'a été modifié. Lance le jeu une fois depuis Steam, Lutris ou Heroic, ferme-le, puis réessaie."
    );
    // The dialog prints the error as text: a sentence for the user carries no "Error:" in front.
    throw Object.assign(new Error(message), { name: '' });
  }
  const release = target.gogAppId ? null : { ...(await require(path.join(appPath, 'parser/gog.js')).gogReleaseForSteamId(target.steamAppid)), name: target.name };
  const installer = require(path.join(appPath, 'parser/gogUniverseLanInstaller.js'));
  const cacheDir = appToolCaches.toolCacheDir(getUserDataPath(), 'gogUniverseLan');
  // Each Galaxy dll's folder, one level: the dll, its .BAK and the server dll it adds. And the marker, when written.
  const roots = () =>
    repairJournal.gbeRoots({
      runtimeDirs: gogUniverseLan.findGalaxyDlls(gameDir).map((dll) => path.dirname(dll.file)),
      files: release ? [gogUniverseLan.markerFile(gameDir, release.gogAppId)] : [],
    });
  const result = await journaledRepair(appid, 'repair-gog-universelan', roots, () => installer.repair({ gameDir, cacheDir, localAppData, release, log: debug }));
  gogUniverseLan.recordInstall({ userDataPath: getUserDataPath(), gameDir, gogAppId: result.gogAppId });
  const lines = result.installed.map((entry) => `${entry.tier}: ${entry.wrote.join(', ')}`);
  if (result.unmatched.length) {
    lines.push(
      t(
        'universelan-unmatched',
        '{count} dll(s) had no matching UniverseLAN build and were left untouched.',
        '{count} dll(s) sans version UniverseLAN correspondante, laissée(s) inchangée(s).',
        { count: result.unmatched.length }
      )
    );
  }
  remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
    type: 'info',
    title: t('universelan-fix-applied', 'UniverseLAN fix applied', 'Correctif UniverseLAN appliqué'),
    message: t('setupLooksValid', 'Setup looks valid.', 'La configuration semble valide.'),
    detail: lines.join('\n'),
    noLink: true,
  });
}

function reportUniverseLanFailure(err) {
  remote.dialog.showMessageBoxSync({
    type: 'error',
    title: t('universelan-fix-failed', 'UniverseLAN fix failed', 'Échec du correctif UniverseLAN'),
    message: t('could-not-apply-the-universelan-fix', 'Could not apply the GOG UniverseLAN fix.', "Impossible d'appliquer le correctif GOG UniverseLAN."),
    detail: `${err}`,
  });
}

/*
  Run one repair. The two that write files describe exactly what they are about to change and where
  the previous version is kept before the first byte is written; both delegate the writing to the
  parsers that already implement that backup, so nothing here weakens it.
*/
async function runGameHealthAction(appid, action, button) {
  const game = gameList.find((g) => g.appid == appid) || {};
  const writableAppid = ghWritableAppid(appid, game);

  /*
    Locate the game. The picker opens from here rather than by jumping to the Executable tab: the
    answer belongs to the report the user is looking at, and returning true re-runs that report
    with the executable - and the install folder derived from it - in place.
  */
  if (action === gameHealth.ACTION.CHOOSE_EXE) {
    const chosen = await pickGameExecutable(appid);
    // Already watched: the Watchdog matches processes by the index's binary, so a new choice has to reach it.
    const report = $('#game-health').data('report');
    const watched = report && report.checks.some((entry) => entry.id === 'tracking' && entry.params && entry.params.binary);
    if (chosen && watched) {
      gameIndex.upsert({ appid, name: game.name || '', binary: path.basename(chosen), exePath: chosen, icon: game.img?.icon || '', source: game.source || '' });
    }
    return !!chosen;
  }

  if (action === gameHealth.ACTION.OPEN_FOLDER) {
    if (game.gameDir) remote.shell.openPath(game.gameDir);
    return false;
  }

  if (action === gameHealth.ACTION.OPEN_MOD_PAGE) {
    openExternalSafe(remote.shell, gameHealth.unlockModUrl(writableAppid));
    return false;
  }

  if (action === gameHealth.ACTION.APPLY_GOG_FIX) {
    const target = gogFixTarget(appid, game);
    if (!target) return false;
    try {
      await applyGogUniverseLanFix(appid, target);
      return true;
    } catch (err) {
      debug.error(`[health] GOG UniverseLAN fix failed for ${appid} => ${formatErr(err)}`);
      reportUniverseLanFailure(err);
      return false;
    }
  }

  if (action === gameHealth.ACTION.UNMUTE_PROGRESS) {
    progressMute.toggle(appid);
    return true;
  }

  // Written to this game's own launch settings, kept after whatever arguments were already there,
  // so the Play button starts it the way an Epic launcher would (#112).
  if (action === gameHealth.ACTION.SET_EPIC_ARGS) {
    const report = game.gameDir ? nemirtingasEpic.diagnose({ gameDir: game.gameDir }) : null;
    if (!report || !report.suggestedArgs) return false;
    const cfg = (await exeList.get(appid)) || { appid: String(appid), exe: '', args: '' };
    if (nemirtingasEpic.hasEpicArguments(cfg.args)) return true;
    cfg.args = [String(cfg.args || '').trim(), report.suggestedArgs].filter(Boolean).join(' ');
    await exeList.add(cfg);
    // The Executable tab was filled when the panel opened; its Save would write the old value back.
    $('#launch-args').val(cfg.args);
    return true;
  }

  /*
    Play starts the ColdClient loader, which starts the configured exe. The game is put in the
    Watchdog's index first: the play time follows the game's own process, and an unindexed game
    would have the loader recorded as its executable instead.
  */
  if (action === gameHealth.ACTION.LAUNCH_VIA_LOADER || action === gameHealth.ACTION.LAUNCH_DIRECT) {
    if (action === gameHealth.ACTION.LAUNCH_DIRECT) return exeList.setLoader(appid, '');
    const cfg = await exeList.get(appid);
    const loader = game.gameDir ? crackLoaderDetect.detectWorkingCrackLoader(game.gameDir) : null;
    const report = loader && loader.name === 'ColdClient' ? coldClient.diagnose({ loaderDir: loader.dir, gameDir: game.gameDir, appid: writableAppid }) : null;
    if (!cfg || !coldClient.startsExe(report, cfg.exe)) return false;
    if (!gameIndex.get(appid)) {
      gameIndex.upsert({ appid, name: game.name || '', binary: path.basename(cfg.exe), exePath: cfg.exe, icon: game.img?.icon || '', source: game.source || '' });
    }
    return exeList.setLoader(appid, report.loader);
  }

  if (action === gameHealth.ACTION.START_TRACKING) {
    const cfg = await exeList.get(appid);
    const exe = (cfg && cfg.exe) || game.exe || '';
    if (!exe) return false;
    gameIndex.upsert({ appid, name: game.name || '', binary: path.basename(exe), exePath: exe, icon: game.img?.icon || '', source: game.source || '' });
    return true;
  }

  /*
    Point steam_appid.txt at the appid AW Next resolved for this game. Both values are put in front
    of the user before anything is written, because the mismatch has two possible causes and only
    the user can tell them apart: a setup applied for the wrong game, or a library card matched to
    the wrong Steam release. The previous file is kept under steam_settings/.aw-backups/.
  */
  if (action === gameHealth.ACTION.FIX_APPID) {
    const report = $('#game-health').data('report');
    const params = (report && report.checks.find((entry) => entry.id === 'emulator')?.params) || {};
    // A ColdClient loader reads the steam_settings beside it, the one its diagnosis named.
    const loaderSettings = report && report.technical && report.technical.coldClient && report.technical.goldberg ? report.technical.goldberg.steamSettings : '';
    const steamSettings = loaderSettings || game.steamSettings || (game.gameDir ? path.join(game.gameDir, 'steam_settings') : '');
    if (!params.appidExpected || !steamSettings) return false;

    // AW Next's guess is only the starting value: another game can share this one's name, so the
    // user - who may already know the real Steam appid - can type over it rather than being forced
    // to accept the guess.
    const typed = await promptText(
      t(
        'gh-appid-prompt-message',
        '{game} currently has appid {appidOnDisk} in steam_appid.txt. AW Next suggests {appidExpected}, but enter the correct Steam appid yourself if you know it (e.g. another game shares this name). The current file is backed up under steam_settings\\.aw-backups.',
        '{game} a l’appid {appidOnDisk} dans steam_appid.txt. AW Next suggère {appidExpected}, mais saisis toi-même le bon appid Steam si tu le connais (par exemple si un autre jeu porte le même nom). Le fichier actuel est sauvegardé dans steam_settings\\.aw-backups.',
        { ...params, game: game.name || appid }
      ),
      String(params.appidExpected)
    );
    if (!typed) return false;
    if (!/^[0-9]+$/.test(typed)) {
      remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
        type: 'error',
        title: t('unexpected-error', 'Unexpected Error', 'Erreur inattendue'),
        message: t('gh-appid-not-numeric', 'A Steam appid is a number.', 'Un appid Steam est un nombre.'),
      });
      return false;
    }

    try {
      const launchDirs = goldberg.shortcutLaunchDirs(game.gameDir);
      const roots = repairJournal.gbeRoots({ files: [path.join(steamSettings, 'steam_appid.txt'), ...launchDirs.map((dir) => path.join(dir, 'steam_appid.txt'))] });
      const result = await journaledRepair(appid, action, roots, () => goldberg.writeSteamAppId({ steamSettings, appid: typed, launchDirs }));
      remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
        type: 'info',
        title: t('gh-appid-done-title', 'Game ID file corrected', 'Fichier d’identification corrigé'),
        message: t('gh-appid-done-message', 'steam_appid.txt now reads {appid}.', 'steam_appid.txt contient maintenant {appid}.', { appid: result.appid }),
        detail: result.backupDir || '',
      });
      return true;
    } catch (err) {
      debug.error(`[health] appid repair failed for ${appid} => ${formatErr(err)}`);
      remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
        type: 'error',
        title: t('unexpected-error', 'Unexpected Error', 'Erreur inattendue'),
        message: t('gh-action-failed', 'That repair could not be completed.', 'Cette réparation n’a pas pu être effectuée.'),
        detail: `${err && (err.message || err)}`,
      });
      return false;
    }
  }

  /*
    The stat behind each progress achievement, fetched by generate_emu_config (the tool the advanced
    GBE setup already uses). Only that table is kept, in AW Next's cache: nothing is written beside
    the game, so a CODEX or RUNE release is left exactly as it was. Steam gives the schema to a
    signed-in account only - an anonymous run sits on the login and never writes it - so the saved
    sign-in is used, or the user is asked for one. games-infos-datas is tried before any of that.
  */
  if (action === gameHealth.ACTION.FETCH_PROGRESS) {
    if (!writableAppid) return false;
    // The public copy of Steam's schema needs no account, so it goes first.
    setGameHealthProgress({ phase: 'fetch' });
    const community = await require(path.join(appPath, 'parser/statProgress.js'))
      .fetchCommunityProgressSchema(writableAppid, { cacheDir: getUserDataPath() })
      .catch(() => []);
    setGameHealthProgress(null);
    if (community.length > 0) {
      debug.log(`[health] ${appid} progress counters saved from games-infos-datas (${community.length})`);
      return true;
    }
    const confirmed = remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
      type: 'question',
      title: t('gh-action-fetch-progress', 'Fetch progress counters', 'Récupérer les compteurs de progression'),
      message: t(
        'gh-fetch-progress-message',
        'AW Next will ask Steam which stat counts towards each achievement of this game.',
        'AW Next va demander à Steam quelle statistique compte pour chaque succès de ce jeu.'
      ),
      detail: t(
        'gh-fetch-progress-detail',
        'Steam only shares this with a signed-in account: the sign-in already saved for generate_emu_config is used, otherwise you are asked for it. The first time, the tool is downloaded from GitHub. Nothing is written in the game folder.',
        'Steam ne donne cette liste qu’à un compte connecté : la connexion déjà enregistrée pour generate_emu_config est utilisée, sinon elle te sera demandée. La première fois, l’outil est téléchargé depuis GitHub. Rien n’est écrit dans le dossier du jeu.'
      ),
      buttons: [t('cancel', 'Cancel', 'Annuler'), t('gh-action-fetch-progress', 'Fetch progress counters', 'Récupérer les compteurs de progression')],
      defaultId: 1,
      cancelId: 0,
      noLink: true,
    });
    if (confirmed !== 1) return false;

    const genEmu = require(path.join(appPath, 'parser/genEmuConfig.js'));
    const statProgressLib = require(path.join(appPath, 'parser/statProgress.js'));
    let generated = null;
    try {
      setGameHealthProgress({ phase: 'fetch' });
      const tool = await genEmu.ensureGenerateEmuConfig({ cacheDir: healthToolCaches.toolCacheDir(getUserDataPath(), 'emuConfig'), log: debug });
      setGameHealthProgress(null);
      let login = {};
      if (!genEmu.hasSavedSignIn(tool)) {
        const emuCfg = (app.config && app.config.emulator) || {};
        const user =
          emuCfg.loginAccountName ||
          (await promptText(t('steam-username-throwaway-account-only', 'Steam username:', 'Identifiant Steam :'), ''));
        if (!user) return false;
        const pass = emuCfg.loginPassword || (await promptText(t('steam-password', 'Steam password:', 'Mot de passe Steam :'), '', 'password'));
        if (!pass) return false;
        login = { username: user, password: pass };
      }
      const onPrompt = (question) => promptText(`generate_emu_config - ${question}`);
      setGameHealthProgress({ phase: 'fetch' });
      generated = await genEmu.generate({ tool, appid: writableAppid, login, onPrompt, timeout: 300000, idleTimeout: 90000, log: debug });
      setGameHealthProgress(null);
      const schema = goldberg.readLocalSchema(generated.steamSettings);
      if (!statProgressLib.writeProgressCache(getUserDataPath(), writableAppid, schema)) {
        remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
          type: 'info',
          title: t('gh-action-fetch-progress', 'Fetch progress counters', 'Récupérer les compteurs de progression'),
          message: t('gh-fetch-progress-none', 'Steam lists no progress counter for this game.', 'Steam n’indique aucun compteur de progression pour ce jeu.'),
        });
        return false;
      }
      debug.log(`[health] ${appid} progress counters saved (${statProgressLib.progressEntries(schema).length})`);
      return true;
    } catch (err) {
      setGameHealthProgress(null);
      debug.error(`[health] progress counters fetch failed for ${appid} => ${formatErr(err)}`);
      remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
        type: 'error',
        title: t('repair-failed', 'Repair failed', 'Échec de la réparation'),
        message: t('gh-action-failed', 'That repair could not be completed.', 'Cette réparation n’a pas pu être effectuée.'),
        detail: formatErr(err),
      });
      return false;
    } finally {
      if (generated && generated.workDir) {
        try {
          fs.rmSync(generated.workDir, { recursive: true, force: true });
        } catch {
          /* a temp folder */
        }
      }
    }
  }

  if (action === gameHealth.ACTION.TEST_NOTIFICATION) {
    await testGameNotification(appid, 'toast', button && button[0]);
    return false;
  }

  if (action === gameHealth.ACTION.REPAIR_UPLAY) {
    if (!game.gameDir || !fs.existsSync(game.gameDir)) return false;
    try {
      setGameHealthProgress({ phase: 'uplay' });
      const result = await applyUplayR2Repair({ game, gameDir: game.gameDir, appid, interactive: true, showResult: true });
      return !!result;
    } catch (err) {
      setGameHealthProgress(null);
      debug.error(`[health] Uplay R1/R2 repair failed for ${appid} => ${formatErr(err)}`);
      // An antivirus taking the loader is not a failure of the repair, and saying so sends the user
      // looking for a bug here instead of at the alert their antivirus just showed them.
      if (await reportEmulatorPackageBlocked(err, { retry: () => runGameHealthAction(appid, action, button) })) return false;
      remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
        type: 'error',
        title: t('uplay-r2-install-failed', 'Uplay R1/R2 repair failed', 'Échec de la réparation Uplay R1/R2'),
        message: t('could-not-install-or-configure-goldberg-uplay-r2', 'Could not install or configure Goldberg Uplay R1/R2.', "Impossible d'installer ou de configurer Goldberg Uplay R1/R2."),
        detail: formatErr(err),
      });
      return false;
    }
  }

  /*
    Some Ubisoft titles only report achievements once they believe they are signed in, and the loader
    answers that question from one ini key it otherwise leaves empty. This writes it, and takes it
    back on a second press - it is one line either way, so a game it does not suit loses nothing.
  */
  if (action === gameHealth.ACTION.REPAIR_UPLAY_TICKET || action === gameHealth.ACTION.REMOVE_UPLAY_TICKET) {
    if (!game.gameDir || !fs.existsSync(game.gameDir)) return false;
    // What the panel offered, not what the folder happens to hold: the two are the same by
    // construction (deriveHealth picks the action from the key on disk), and following the button
    // is what guarantees the dialog says what the button said.
    const removing = action === gameHealth.ACTION.REMOVE_UPLAY_TICKET;
    const confirmed = remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
      type: 'question',
      title: removing
        ? t('gh-ticket-remove-title', 'Turn offline achievements back off?', 'Désactiver les succès hors connexion ?')
        : t('gh-ticket-confirm-title', 'Enable achievements offline?', 'Activer les succès hors connexion ?'),
      message: removing
        ? t('gh-ticket-remove-message', 'This game will believe it is signed out again, and stop recording achievements.', 'Ce jeu se croira de nouveau déconnecté et cessera d’enregistrer ses succès.')
        : t(
            'gh-ticket-confirm-message',
            'This game has never asked the emulator to unlock anything, which is how a title behaves when it thinks it is signed out.',
            'Ce jeu n’a jamais demandé de déblocage à l’émulateur, ce qui est le comportement d’un titre qui se croit déconnecté.'
          ),
      detail: removing
        ? t(
            'gh-ticket-remove-detail',
            'The line AW Next added to the emulator settings beside the game is removed, and nothing else changes. Achievements already recorded are kept. You can turn this back on at any time.',
            'La ligne ajoutée par AW Next aux réglages de l’émulateur à côté du jeu est retirée, et rien d’autre ne change. Les succès déjà enregistrés sont conservés. Tu peux la remettre quand tu veux.'
          )
        : t(
            'gh-ticket-confirm-detail',
            'One line is added to the emulator settings beside the game. It is a placeholder, not a real Ubisoft session: no account is involved and nothing is sent anywhere. Launch the game once, then check this panel again.',
            'Une ligne est ajoutée aux réglages de l’émulateur à côté du jeu. C’est une valeur de remplacement, pas une vraie session Ubisoft : aucun compte n’est utilisé et rien n’est envoyé nulle part. Lance le jeu une fois, puis reviens voir ce panneau.'
          ),
      buttons: [
        t('cancel', 'Cancel', 'Annuler'),
        removing
          ? t('gh-ticket-remove-confirm', 'Turn it off', 'Désactiver')
          : t('gh-action-uplay-ticket', 'Enable achievements offline', 'Activer les succès hors connexion'),
      ],
      defaultId: 1,
      cancelId: 0,
      noLink: true,
    });
    if (confirmed !== 1) return false;

    try {
      const roots = repairJournal.gbeRoots({ runtimeDirs: [game.gameDir] });
      const written = await journaledRepair(appid, action, roots, () => uplayR2.setSessionTicket({ dir: game.gameDir, enabled: !removing }));
      debug.log(`[health] ${appid} session ticket ${removing ? 'removed' : 'written'} in ${written.files.length} file(s)`);
      return true;
    } catch (err) {
      debug.error(`[health] session ticket failed for ${appid} => ${formatErr(err)}`);
      remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
        type: 'error',
        title: t('repair-failed', 'Repair failed', 'Échec de la réparation'),
        message: t('gh-action-failed', 'That repair could not be completed.', 'Cette réparation n’a pas pu être effectuée.'),
        detail: formatErr(err),
      });
      return false;
    }
  }

  // The snapshot holding the release's forwarding loader, whichever repair came after it.
  if (action === gameHealth.ACTION.RESTORE_UPLAY_LOADER) {
    const shim = game.gameDir ? uplayR2.forwardingShimState(game.gameDir) : null;
    return !!(shim && shim.replaced) && restoreUplayR2Backup(game.gameDir, appid, shim.backup);
  }

  if (action === gameHealth.ACTION.INSTALL_UPLAY_PROXY || action === gameHealth.ACTION.REMOVE_UPLAY_PROXY) {
    if (!game.gameDir || !fs.existsSync(game.gameDir)) return false;
    const installing = action === gameHealth.ACTION.INSTALL_UPLAY_PROXY;
    try {
      if (installing) setGameHealthProgress({ phase: 'uplay' });
      return installing ? !!(await applyUplayProxy({ game, gameDir: game.gameDir, appid })) : await removeUplayProxy({ gameDir: game.gameDir, appid });
    } catch (err) {
      setGameHealthProgress(null);
      debug.error(`[health] achievement proxy ${installing ? 'install' : 'removal'} failed for ${appid} => ${formatErr(err)}`);
      reportUplayProxyFailure(err);
      return false;
    }
  }

  if (action === gameHealth.ACTION.REPAIR_DATA) return ghRewriteAchievementSchema(appid, game);
  if (action === gameHealth.ACTION.WRITE_CONFIG) return ghCompleteEmulatorSettings(appid, game);

  if (action === gameHealth.ACTION.SEED_RUNE_LIST) return seedRuneList(appid, game);
  if (action === gameHealth.ACTION.COPY_REFRAMEWORK_SETTINGS) return copyReframeworkSettings(appid);
  if (action === gameHealth.ACTION.SET_ONLINE) return turnEmulatorOfflineModeOff(appid, game);
  if (action === gameHealth.ACTION.UNDO_ONLINE) return putEmulatorOfflineModeBack(appid, game);
  if (action === gameHealth.ACTION.UNDO_REPAIR) return undoLastRepair(appid, game);

  if (action === gameHealth.ACTION.UNDO_SWITCH_RUNTIME) {
    // A Ubisoft repair swaps the Uplay loader instead, and keeps its own snapshot.
    if (!hasSwitchToUndo(game)) return restoreUplayR2Backup(game.gameDir, appid);
    const dirs = runtimeDirsOf(game).filter((dir, index, list) => list.findIndex((other) => path.resolve(other).toLowerCase() === path.resolve(dir).toLowerCase()) === index);
    const confirmed = remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
      type: 'question',
      title: gameHealthActionLabel(action),
      message: t(
        'gh-confirm-undo-switch-message',
        'AW Next will put back the crack files this game came with and take the supported emulator out.',
        'AW Next va remettre les fichiers du crack d’origine et retirer l’émulateur pris en charge.'
      ),
      detail: dirs.join('\n'),
      buttons: [t('cancel', 'Cancel', 'Annuler'), t('restore', 'Restore', 'Restaurer')],
      defaultId: 1,
      cancelId: 0,
      noLink: true,
    });
    if (confirmed !== 1) return false;
    const roots = repairJournal.gbeRoots({ runtimeDirs: dirs, settingsDirs: dirs.map((dir) => path.join(dir, 'steam_settings')) });
    const undone = await journaledRepair(appid, action, roots, () => runtimeSwitchUndo.undoRuntimeSwitch({ dirs, isAwBuild: isAwGbeBuild }));
    debug.log(`[health] undid the runtime switch: put back ${undone.restored.join(', ') || 'nothing'}; removed ${undone.removed.join(', ') || 'nothing'}`);
    remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
      type: 'info',
      title: gameHealthActionLabel(action),
      message: t('gh-undo-switch-done', '{count} file(s) put back.', '{count} fichier(s) remis en place.', { count: undone.restored.length + undone.removed.length }),
      noLink: true,
    });
    return true;
  }

  if (action === gameHealth.ACTION.INSTALL_RUNTIME || action === gameHealth.ACTION.SWITCH_RUNTIME) {
    // The same one-file install either way. Only the words differ: one puts a missing emulator
    // back, the other replaces another crack's runtime with the supported one.
    const switching = action === gameHealth.ACTION.SWITCH_RUNTIME;
    const steamSettings = (game.steamSettings && fs.existsSync(game.steamSettings) ? game.steamSettings : null) || goldberg.detectEmulator(game.gameDir).steamSettings;
    const cfg = await exeList.get(appid);
    const exe = (cfg && cfg.exe) || game.exe || '';
    let arch = 'x64';
    let nativeArch = null;
    try {
      if (exe && fs.existsSync(exe)) {
        // A native Linux executable takes libsteam_api.so of its own architecture.
        nativeArch = require(path.join(appPath, 'util/elf.js')).elfArch(exe);
        arch = nativeArch || require(path.join(appPath, 'util/pe.js')).exeArch(exe) || 'x64';
      }
    } catch {
      /* an unreadable header just means the 64-bit default is used */
    }
    const installPlan = gameHealthRepair.planRuntimeInstall({ gbeInstaller, gameDir: game.gameDir, exePath: exe || null, steamSettings, arch, native: !!nativeArch });
    // Either way only the Steam dlls the release ships are replaced, whatever the exe's architecture;
    // a folder with none keeps the install plan.
    const plan = gameHealthRepair.planRuntimeSwitch({ gbeInstaller, plan: installPlan, dllPaths: goldberg.detectEmulator(game.gameDir).dll, isAwBuild: isAwGbeBuild });
    const confirmed = remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
      type: 'question',
      title: t('gh-confirm-runtime-title', 'Install the emulator file?', 'Installer le fichier d’émulateur ?'),
      message: t('gh-confirm-runtime-message', 'AW Next will download the supported emulator build and install it into the game folder.', 'AW Next va télécharger la version prise en charge de l’émulateur et l’installer dans le dossier du jeu.'),
      detail: t(
        'gh-confirm-runtime-detail',
        '{file} will be installed in:\n{dirs}\n\nAn existing file of that name is kept as {backup} before being replaced.',
        '{file} sera installé dans :\n{dirs}\n\nUn fichier existant de ce nom est conservé sous {backup} avant remplacement.',
        { file: plan.file, dirs: plan.dirs.join('\n'), backup: plan.backup }
      ) +
        (switching
          ? '\n\n' +
            t(
              'gh-confirm-switch-runtime-together',
              'The other crack’s configuration files are renamed to .bak in the same folders, and the emulator’s steam_settings (game ID and achievement list) is written in the same step. Nothing is deleted, and if any part fails everything is put back.',
              'Les fichiers de configuration de l’autre crack sont renommés en .bak dans les mêmes dossiers, et le steam_settings de l’émulateur (identifiant du jeu et liste des succès) est écrit dans la même étape. Rien n’est supprimé, et si une partie échoue tout est remis en place.'
            ) +
            '\n\n' +
            t('replace-crack-saves', 'Some games file their saves under a Steam ID. AW Next keeps that ID and puts a copy of your saves in the backup when it finds them. To be safe, make your own copy first.', 'Certains jeux rangent leurs parties sous un identifiant Steam. AW Next garde cet identifiant et met une copie de tes parties dans la sauvegarde quand il les trouve. Par sécurité, fais d’abord ta propre copie.')
          : '') +
        (crackLoaderDetect.servesOnlinePlay(game.gameDir)
          ? '\n\n' + t('onlinefix-replace-message', 'Applying the fix may break online play.', 'Appliquer le fix peut casser le jeu en ligne.')
          : ''),
      buttons: [
        t('cancel', 'Cancel', 'Annuler'),
        switching
          ? t('gh-action-switch-runtime', 'Switch to the supported emulator', 'Passer à l’émulateur pris en charge')
          : t('gh-action-install-runtime', 'Install the emulator file', 'Installer le fichier d’émulateur'),
      ],
      defaultId: 1,
      cancelId: 0,
      noLink: true,
    });
    if (confirmed !== 1) return false;

    if (switching) {
      setGameHealthProgress({ phase: 'runtime' });
      let readiness;
      try {
        readiness = await gameHealthRepair.switchInterfacesReady({
          gbeInstaller,
          plan,
          cacheDir: healthToolCaches.toolCacheDir(getUserDataPath(), 'gbeFork'),
          steamSettings,
          gameDir: game.gameDir,
          appid: ghWritableAppid(appid, game),
          log: debug,
        });
      } finally {
        setGameHealthProgress(null);
      }
      if (!readiness.ready) {
        debug.log(`[health] ${appid} runtime switch refused: no steam_interfaces.txt can be made (${readiness.reason})`);
        remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
          type: 'warning',
          title: gameHealthActionLabel(action),
          message: t(
            'gh-switch-runtime-refused',
            'This game cannot switch emulators safely. It is an older game that needs the list of its Steam interfaces, and the crack replaced the original Steam file that list is read from. The switch would stop the game from starting, so nothing was changed.',
            "Ce jeu ne peut pas changer d'émulateur sans risque. C'est un jeu ancien qui a besoin de la liste de ses interfaces Steam, et le crack a remplacé le fichier Steam d'origine d'où elle est lue. Le changement empêcherait le jeu de démarrer, donc rien n'a été modifié."
          ),
          noLink: true,
        });
        return false;
      }
    }

    // The right-click fix's restore point, so "Restore latest GBE/Goldberg backup" can undo this one
    // too. A failure throws and stops the repair: nothing is written without it.
    const preFixBackup = createAutomaticGbeBackup({ appid, gameDir: game.gameDir, steamSettings });

    /*
      Before the dll goes in, not after: while the other crack's ini is still on disk the folder
      keeps reading as crack-served, and every later step - the scan's config generation, the
      panel's own diagnosis, the achievement-data repair - deliberately skips such a folder. The
      swap would otherwise install a runtime nothing would ever configure.
    */
    const runtimeDirs = [game.gameDir, ...plan.dirs];
    const legacyDlc = switching ? gameHealthRepair.captureLegacyDlcConfig({ dirs: runtimeDirs }) : null;
    setGameHealthProgress({ phase: 'runtime' });
    let summary;
    let dlls;
    try {
      // Downloaded before the first rename: a blocked download then leaves the folder untouched.
      dlls = await gbeInstaller.ensureEmulatorDlls({ cacheDir: healthToolCaches.toolCacheDir(getUserDataPath(), 'gbeFork'), log: debug });
    } catch (err) {
      setGameHealthProgress(null);
      throw err;
    }
    // Read by the result dialog below, so declared out here: a const inside the callback made every
    // successful switch end on "sidelined is not defined", with the game already switched.
    let sidelined = [];
    // A switch writes the dll and a minimal steam_settings as one record (see switchToSupportedRuntime).
    const switchSettings = switching ? gameHealthRepair.switchSettingsDir(plan, steamSettings) : steamSettings;
    let reference = {};
    if (switching) {
      setGameHealthProgress({ phase: 'fetch' });
      reference = await ghSchemaReference.load({ appid: ghWritableAppid(appid, game), cacheDir: getUserDataPath(), log: debug }).catch((err) => {
        debug.log(`[health] ${appid} schema reference unavailable for the switch => ${formatErr(err)}`);
        return {};
      });
      setGameHealthProgress({ phase: 'runtime' });
    }
    // RUNE's unlocks go into the save GBE starts from, which the journal then watches as well.
    const runeDir = switching ? runeSaveDirOf(game) : '';
    const carriedUnlocks = runeDir ? runeSeed.unlocksIn(runeDir) : [];
    // Before the crack's ini is set aside: it may name the Steam ID the game's saves are under.
    const saves = switching ? await findGameSaves({ appid: ghWritableAppid(appid, game), gameDir: game.gameDir, crackDirs: runtimeDirs }) : null;
    const saveFolders = carriedUnlocks.length > 0 ? goldberg.runtimeSaveFolders({ steamSettings: switchSettings, appid: ghWritableAppid(appid, game) }) : [];
    try {
      const roots = repairJournal.gbeRoots({ runtimeDirs: [game.gameDir, ...plan.dirs], settingsDirs: [switchSettings, ...plan.dirs.map((dir) => path.join(dir, 'steam_settings'))], saveFolders });
      summary = await journaledRepair(appid, action, roots, () => {
        if (switching) {
          return gameHealthRepair.switchToSupportedRuntime({
            gbeInstaller,
            goldberg,
            plan,
            steamSettings,
            appid: ghWritableAppid(appid, game),
            schema: inOwnTexts(game),
            reference,
            dlls,
            legacyDlc,
            carriedUnlocks,
            accountSteamId: saves.steamId,
            log: debug,
            sideline: () => {
              sidelined = crackLoaderDetect.disableLoaderMarkers([game.gameDir, ...plan.dirs]);
              if (sidelined.length > 0) debug.log(`[health] set aside ${sidelined.length} loader config file(s): ${sidelined.join(', ')}`);
              return sidelined;
            },
          });
        }
        return gameHealthRepair.installEmulatorRuntime({
          gbeInstaller,
          plan,
          cacheDir: healthToolCaches.toolCacheDir(getUserDataPath(), 'gbeFork'),
          steamSettings,
          log: debug,
          dlls,
          goldberg,
          legacyDlc,
          appid: ghWritableAppid(appid, game),
        });
      });
    } finally {
      setGameHealthProgress(null);
    }
    const securedSaves = saves
      ? await gameSaveKeep.secureSaves(saves, {
          backupDir: preFixBackup && preFixBackup.backupDir,
          toFolder: goldberg.runtimeSaveFolders({ steamSettings: switchSettings, appid: ghWritableAppid(appid, game) })[0],
          log: (line) => debug.log(`[health] ${appid} ${line}`),
        })
      : null;
    if (summary && summary.seeded) {
      const files = summary.seeded.created.map((entry) => entry.file).join(', ');
      const outcome = files
        ? `${summary.seeded.carried} carried into the new GBE save ${files}`
        : `none carried, GBE already has a save (${summary.seeded.skipped.map((entry) => entry.file).join(', ') || 'no save folder'})`;
      debug.log(`[health] ${appid} ${carriedUnlocks.length} RUNE unlock(s) read, ${outcome}`);
    }
    remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
      type: 'info',
      title: t('repair-complete', 'Repair complete', 'Réparation terminée'),
      message: t('gh-runtime-done', '{installed} emulator file(s) installed ({tag}).', '{installed} fichier(s) d’émulateur installé(s) ({tag}).', {
        installed: summary.installed,
        tag: summary.tag || '',
      }),
      detail: [
        summary.backedUp ? t('diagnosis-dlls-backed-up', 'Existing dll(s) backed up as *.bak', 'Dll(s) existante(s) sauvegardée(s) en .bak') : '',
        preFixBackup && preFixBackup.backupDir ? t('n-nbackup-before-fix-nx', 'Backup before fix:\n{dir}', 'Sauvegarde avant fix:\n{dir}', { dir: preFixBackup.backupDir }) : '',
        sidelined.length > 0
          ? t(
              'gh-runtime-switched-ready',
              'The previous crack’s configuration was renamed to .bak and the achievement data was written. Launch the game once.',
              'La configuration du crack précédent a été renommée en .bak et les données de succès ont été écrites. Lance le jeu une fois.'
            )
          : '',
        saves ? gameSavesNote(saves, securedSaves) : '',
      ]
        .filter(Boolean)
        .join('\n\n'),
      noLink: true,
    });
    return true;
  }

  return false;
}
