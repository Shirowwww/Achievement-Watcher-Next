'use strict';

const { sharedAppModulePath } = require('../util/sharedAppModule.js');
/*
  Live RetroAchievements unlocks. There is no local file to watch: the emulator reports each unlock
  to retroachievements.org, so this asks the Web API for the account's recent unlocks - every few
  seconds while something that can earn them runs (an emulator known by name or by the RA toolkit dll
  beside it, or the executable configured for a RetroAchievements game, such as a PC recompilation
  with rcheevos built in), and every few minutes otherwise.

  The API format, the cache and the account all live in app/parser/retroAchievements.js, loaded
  through sharedAppModule so the library and the notifications read one cache.
*/

const fs = require('fs');
const path = require('path');
const debug = require('../util/log.js');
const tasklist = require('../util/tasklist.js');
const aes = require(sharedAppModulePath('util/aes.js'));
const { userDataDir } = require('../util/userData.js');
const kit = require('./watcherKit.js');

const ra = require(sharedAppModulePath('parser/retroAchievements.js'));
const exeList = require(sharedAppModulePath('parser/exeList.js'));
const { unlockRarity } = require('../notification/notifyOptions.js');
ra.setUserDataPath(userDataDir());
ra.setCipher(aes);

// Windows emulators and frontends that report to RetroAchievements (its emulator support list),
// with the nightly and fork names that keep the same stem. Native Linux builds (retroarch,
// dolphin-emu, pcsx2-qt, PPSSPPSDL...) have no extension and are matched as if they had one.
const EMULATOR_PROCESS =
  /^(?:retroarch|ralibretro|emuhawk|rapplewin|flycast|winarcadia|amiarcadia|ranes|ravba(?:-m)?|ravisualboyadvance(?:-m)?|rasnes9x|rap64|raproject64|raquasi88|rameka|ragens|raoricutron|project64|skyemu|linkboy|rmg|gopher64|dolphin|melonds|mesen|stella|gearboy|gearsystem|gearcoleco|(?:duckstation|pcsx2|ppsspp|xbsx2|dolphin-?\w+|flycast|melonds|retroarch)[\w.-]*)\.exe$/i;
// Every RA-integrated emulator (the RA* builds, RALibretro, WinArcadia and the forks) ships the
// RetroAchievements toolkit beside its executable, whatever the executable is called.
const INTEGRATION_DLLS = ['RA_Integration.dll', 'RA_Integration-x64.dll'];
const NOT_EMULATOR_PROCESS = /^dolphin-?(?:tool|memory-?engine)\.exe$/i;
// KDE's file manager; the native Dolphin emulator is dolphin-emu.
const KDE_FILE_MANAGER = 'dolphin';
// Half the poll interval, so a poll is due on every second tick; a process snapshot costs ~6 ms.
const CHECK_INTERVAL_MS = 4 * 1000;
// The API blocks for ten minutes above roughly 13 calls a minute; 7.5 a minute keeps a margin for
// an import running at the same time, and an unlock still arrives within a few seconds.
const POLL_INTERVAL_MS = 8 * 1000;
// Nothing recognised: an unknown emulator (a new release, a renamed build) is still caught, late.
const IDLE_POLL_INTERVAL_MS = 5 * 60 * 1000;
// How far back the first request of a session looks, so an unlock earned just before the
// emulator was noticed is still announced.
const LOOKBACK_MINUTES = 3;
const REJECTED_KEY_PAUSE_MS = 5 * 60 * 1000;
// Fast polls go on this long after the game closes: an unlock earned in its last seconds can reach
// the site after the process is gone.
const CLOSE_GRACE_MS = 30 * 1000;
// A restarted Watchdog resumes from the last answer it saved, if that is this recent; older than
// that, the app was closed and the unlocks of that time are an import's, not a popup's.
const RESUME_MAX_MS = 15 * 60 * 1000;
const RESUME_SAVE_INTERVAL_MS = 60 * 1000;
// A state entry this close to the unlock's own time is that same unlock, learned by an import.
const SAME_UNLOCK_SLACK_S = 60;
// Announced unlocks are kept longer than the widest window a poll asks for (24 h).
const ANNOUNCED_KEEP_S = 2 * 24 * 60 * 60;
const LEDGER_FILE = 'watch.json';

let timer = null;
let session = null;
let busy = false;
let resumeSavedAt = 0;
// Looked at in this process, by "<gameId>:<achievementId>:<time>". The ledger file is the lasting
// record; this covers a ledger that cannot be written.
const seen = new Set();

// pid -> { exe, integration, raGame }, only for processes the name list does not know. The path and
// the dll are read once per pid; raGame again whenever exeList.db changes.
const probeByPid = new Map();
let exeListStamp = '';

function refreshExeListStamp() {
  let stamp = '';
  try {
    const stat = fs.statSync(exeList.exeListFile(ra.getUserDataPath()));
    stamp = `${stat.size}:${stat.mtimeMs}`;
  } catch {
    /* no executable configured yet */
  }
  if (stamp !== exeListStamp) {
    exeListStamp = stamp;
    for (const known of probeByPid.values()) known.raGame = undefined;
  }
}

// A process that reports to RetroAchievements: an emulator with the RA toolkit beside it, or the
// executable the user set for a RetroAchievements game (a native port has no dll to find).
function earnsRetroAchievements(entry) {
  const pid = Number(entry && entry.pid);
  if (!Number.isInteger(pid) || pid <= 0) return false;
  let known = probeByPid.get(pid);
  if (!known) {
    const exe = tasklist.getProcessPath(pid) || '';
    const dir = exe ? path.dirname(exe) : '';
    known = { exe, integration: !!dir && INTEGRATION_DLLS.some((name) => fs.existsSync(path.join(dir, name))), raGame: undefined };
    probeByPid.set(pid, known);
  }
  if (known.integration) return true;
  if (known.raGame === undefined) {
    const file = exeList.exeListFile(ra.getUserDataPath());
    known.raGame = !!exeListStamp && !!known.exe && exeList.appidsForExecutable(known.exe, { file }).some((appid) => ra.isRetroAchievementsAppid(appid));
  }
  return known.raGame;
}

function isEmulatorName(name) {
  if (name === KDE_FILE_MANAGER) return false;
  const image = /\.exe/i.test(name) ? name : `${name}.exe`;
  return EMULATOR_PROCESS.test(image) && !NOT_EMULATOR_PROCESS.test(image);
}

function findEmulator(processes, probe = earnsRetroAchievements) {
  const list = (processes || []).filter((entry) => entry && entry.process);
  const live = new Set(list.map((entry) => Number(entry.pid)));
  for (const pid of probeByPid.keys()) if (!live.has(pid)) probeByPid.delete(pid);
  const named = list.find((entry) => isEmulatorName(entry.process));
  if (named) return named.process;
  if (probe === earnsRetroAchievements) refreshExeListStamp();
  const integrated = list.find((entry) => probe(entry));
  return integrated ? integrated.process : '';
}

// The schema's unlock rate of one achievement, raw: unlockRarity rounds it and picks the tier.
function unlockPercentOf(schema, achievementId) {
  const entry = schema && schema.achievement.list.find((achievement) => String(achievement.name) === String(achievementId));
  return entry ? entry.rarityPct : null;
}

async function announce(ctx, unlock, schema, delay) {
  const options = ctx.options;
  await ctx.notify(
    {
      source: ra.SOURCE,
      appid: ra.toAppid(unlock.gameId),
      gameDisplayName: (schema && schema.name) || unlock.gameName,
      achievementName: unlock.achievementId,
      achievementDisplayName: unlock.title,
      achievementDescription: unlock.description,
      ...unlockRarity(unlockPercentOf(schema, unlock.achievementId), options),
      icon: unlock.icon || undefined,
      gameIcon: (schema && schema.img && schema.img.icon) || unlock.gameIcon || '',
      image: (schema && schema.img && schema.img.header) || '',
      time: unlock.time || Math.floor(Date.now() / 1000),
      delay,
    },
    // The toast carries the game's header (imageIntegration 1); the icons are RA urls.
    kit.unlockToastOptions(ctx, { attribution: ra.SOURCE, prefetch: kit.iconPrefetch(ctx), imageIntegration: '1' })
  );
}

/*
  The watcher's own record, apart from the library cache: the unlocks it announced, by
  "<gameId>:<achievementId>" -> unlock time, and when the API last answered. An import (F5, the
  background refresh) writes the state file too, so "earned there" never meant "announced".
*/
function ledgerFile() {
  return path.join(ra.cacheRoot(), LEDGER_FILE);
}

function readLedger() {
  try {
    const value = JSON.parse(fs.readFileSync(ledgerFile(), 'utf8'));
    const announced = value && value.announced && typeof value.announced === 'object' && !Array.isArray(value.announced) ? value.announced : {};
    return { lastSuccess: Number(value && value.lastSuccess) || 0, announced };
  } catch {
    return { lastSuccess: 0, announced: {} };
  }
}

function updateLedger(change) {
  const ledger = readLedger();
  const next = { ...ledger, ...change, announced: { ...ledger.announced, ...change.announced } };
  const oldest = Math.floor(Date.now() / 1000) - ANNOUNCED_KEEP_S;
  next.announced = Object.fromEntries(Object.entries(next.announced).filter(([, time]) => Number(time) >= oldest));
  try {
    ra.writeJson(ledgerFile(), next);
  } catch (err) {
    debug.warn(`[retroachievements] could not save what was announced: ${err.code || err.message || err}`);
  }
}

// Why an unlock from the API is not announced, '' when it is new.
function knownReason(entry, unlock, announcedTime) {
  if (announcedTime !== undefined && Number(announcedTime) === unlock.time) return 'already announced';
  if (!entry || entry.earned !== true) return '';
  const earnedAt = Number(entry.earned_time) || 0;
  // The same unlock, written by an import that fetched it before this poll did.
  if (earnedAt && unlock.time && Math.abs(unlock.time - earnedAt) <= SAME_UNLOCK_SLACK_S) return '';
  // Earned again in the same mode means it was reset on the site: that is a new unlock.
  if (unlock.hardcore === true && entry.hardcore !== true) return 'earned earlier (a hardcore re-earn)';
  return '';
}

/*
  The unlocks of one game from one answer. One the ledger holds was announced; one the state file
  marks earned well before it is a hardcore re-earn of a softcore unlock. A game played for the first
  time is imported on the spot, after the new unlocks are picked out, so the library has it too.
*/
async function handleGame(ctx, auth, gameId, unlocks, delayStart) {
  const state = ra.readState(gameId);
  const { announced } = readLedger();
  const fresh = unlocks.filter((unlock) => {
    const key = `${gameId}:${unlock.achievementId}`;
    const marker = `${key}:${unlock.time}`;
    if (seen.has(marker)) return false;
    seen.add(marker);
    const known = knownReason(state[unlock.achievementId], unlock, announced[key]);
    if (known) debug.log(`[retroachievements] not announced: ${unlock.gameName} - ${unlock.title}, ${known}`);
    return !known;
  });
  // Recorded before the popup: a crash in between loses one popup rather than showing it twice.
  if (fresh.length) updateLedger({ announced: Object.fromEntries(fresh.map((unlock) => [`${gameId}:${unlock.achievementId}`, unlock.time])) });

  let schema = ra.readSchema(gameId);
  // A state file deleted or blanked would otherwise keep only the live unlocks from now on.
  if (!schema || !ra.hasState(gameId)) {
    try {
      ra.writeGame(gameId, await ra.fetchGameProgress(auth, gameId), (schema && schema.meta) || {}, { supersedes: state });
      schema = ra.readSchema(gameId);
      if (schema) debug.log(`[retroachievements] added ${schema.name} to the library`);
    } catch (err) {
      debug.warn(`[retroachievements] could not import game ${gameId}: ${err.code || err.message || err}`);
    }
  }

  let delay = delayStart;
  for (const unlock of fresh) {
    debug.log(`[retroachievements] Unlocked: ${unlock.gameName} - ${unlock.title}${unlock.hardcore ? ' (hardcore)' : ''}`);
    try {
      await announce(ctx, unlock, schema, delay);
    } catch (err) {
      debug.warn(`[retroachievements] notification failed: ${err.message || err}`);
    }
    delay += 1;
  }
  if (schema) ra.recordUnlocks(gameId, unlocks);
  // After the state write, so a library that re-reads the game on this message sees the unlock.
  if (typeof ctx.reportUnlock === 'function') {
    for (const unlock of fresh) ctx.reportUnlock({ appid: ra.toAppid(gameId) }, unlock.achievementId, unlock.time);
  }
  return delay;
}

async function poll(ctx, current) {
  current.lastPoll = Date.now();
  let unlocks;
  try {
    // The window is relative to the server's clock, so a skewed local clock cannot hide an unlock,
    // and it reaches back to the last answer, so a run of failed polls loses nothing.
    const minutes = current.lastSuccess ? (Date.now() - current.lastSuccess) / 60000 + 1 : LOOKBACK_MINUTES;
    unlocks = await ra.fetchRecentUnlocks(current.auth, minutes);
  } catch (err) {
    if (err && err.code === 'retroachievements-rate-limited') {
      // An import running alongside can spend the whole allowance. The window above reaches back to
      // the last answer, so nothing earned during the pause is lost.
      current.pausedUntil = Date.now() + (err.retryAfterMs || 60000);
      debug.warn(`[retroachievements] rate limited, polling again in ${Math.round((err.retryAfterMs || 60000) / 1000)}s`);
    } else if (err && err.code === 'retroachievements-unauthorized') {
      current.pausedUntil = Date.now() + REJECTED_KEY_PAUSE_MS;
      current.auth = ra.loadAuth() || current.auth;
      debug.warn('[retroachievements] the Web API key was rejected; reconnect the account in Settings');
    } else {
      debug.warn(`[retroachievements] poll failed: ${(err && (err.code || err.message)) || err}`);
    }
    return;
  }
  current.lastSuccess = current.lastPoll;
  // Saved now and then, so a Watchdog restarted (settings reload, app restart) resumes from it.
  if (current.lastSuccess - resumeSavedAt >= RESUME_SAVE_INTERVAL_MS) {
    resumeSavedAt = current.lastSuccess;
    updateLedger({ lastSuccess: current.lastSuccess });
  }

  const byGame = new Map();
  for (const unlock of unlocks) {
    if (!byGame.has(unlock.gameId)) byGame.set(unlock.gameId, []);
    byGame.get(unlock.gameId).push(unlock);
  }
  let delay = 0;
  for (const [gameId, list] of byGame) delay = await handleGame(ctx, current.auth, gameId, list, delay);
}

async function tick(ctx) {
  if (busy) return;
  busy = true;
  try {
    // The account first: with none connected (most installs) there is no reason to list processes.
    if (!session) {
      const auth = ra.loadAuth();
      if (!auth) return;
      // A saved answer older than RESUME_MAX_MS falls back to the short first look.
      const saved = readLedger().lastSuccess;
      const resumeFrom = saved && saved <= Date.now() && Date.now() - saved < RESUME_MAX_MS ? saved : 0;
      session = { auth, emulator: '', lastPoll: 0, lastSuccess: resumeFrom, pausedUntil: 0, graceUntil: 0 };
    }
    const current = session;

    let emulator = '';
    try {
      emulator = findEmulator(await tasklist.list());
    } catch (err) {
      debug.warn(`[retroachievements] process snapshot failed: ${err}`);
      return;
    }

    if (emulator !== current.emulator) {
      const closed = current.emulator;
      current.emulator = emulator;
      if (emulator) debug.log(`[retroachievements] ${emulator} is running - polling unlocks for ${current.auth.username}`);
      else {
        debug.log(`[retroachievements] ${closed} closed - back to polling every ${IDLE_POLL_INTERVAL_MS / 60000} min`);
        // A last look now and a few more: the unlock earned right before quitting may land late.
        current.lastPoll = 0;
        current.graceUntil = Date.now() + CLOSE_GRACE_MS;
      }
    }
    const now = Date.now();
    const interval = current.emulator || now < current.graceUntil ? POLL_INTERVAL_MS : IDLE_POLL_INTERVAL_MS;
    if (now < current.pausedUntil || now - current.lastPoll < interval) return;
    // Re-read before each request: the account may have been disconnected or switched since.
    const auth = ra.loadAuth();
    if (!auth) {
      session = null;
      return;
    }
    current.auth = auth;
    await poll(ctx, current);
  } catch (err) {
    debug.warn(`[retroachievements] ${err.message || err}`);
  } finally {
    busy = false;
  }
}

// Safe to call on every settings reload. Gated by the RetroAchievements source flag and the master
// notify switch; the account itself is read when an emulator starts, so connecting later needs no restart.
module.exports.start = async (ctx) => {
  module.exports.stop();
  if (!kit.canStart(ctx, 'retroAchievements')) return;

  timer = setInterval(() => tick(ctx), CHECK_INTERVAL_MS);
  tick(ctx);
};

module.exports.stop = () => {
  if (timer) clearInterval(timer);
  timer = null;
  session = null;
  resumeSavedAt = 0;
  probeByPid.clear();
  exeListStamp = '';
};

module.exports._internal = { findEmulator, handleGame, poll, tick, EMULATOR_PROCESS, seen };
