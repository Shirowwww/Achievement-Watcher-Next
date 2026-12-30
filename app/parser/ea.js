'use strict';

// EA Desktop (official) source: reads achievement schemas and unlock events from
// EADesktopVerbose.log, building the parser contract (scan/getGameData/getAchievements). Icons use
// the EA CDN URL directly.

const fs = require('fs');
const path = require('path');
const { hostPaths, firstExisting } = require('../util/winHosts.js');
const { decodeXmlEntities } = require('../util/xmlText.js');
const { writeFileAtomicSync } = require('../util/replaceFile.js');
const accountShelf = require('../util/accountShelf.js');

let debug = { log() {}, warn() {}, error() {} };
let cacheUserDataPath = null;

module.exports.initDebug = ({ isDev, userDataPath }) => {
  debug = new (require('../util/logger'))({
    console: isDev || false,
    file: path.join(userDataPath, 'logs/parser.log'),
  });
  if (userDataPath) cacheUserDataPath = userDataPath;
};

function setUserDataPath(value) {
  cacheUserDataPath = value ? String(value) : null;
}

// EA Desktop is installed once, in whichever host holds it (a Wine prefix on Linux).
function defaultEaLogsRoot() {
  return firstExisting(hostPaths('LOCALAPPDATA', 'Electronic Arts', 'EA Desktop', 'Logs'));
}
const EA_VERBOSE_LOG_NAME = 'EADesktopVerbose.log';
const EA_VERBOSE_LOG_BAK_NAME = 'EADesktopVerbose.bak';
const EA_ICON_BASE = 'https://achievements.gameservices.ea.com/achievements/icons';

function parseXmlAttributes(fragment) {
  const out = {};
  const regex = /([A-Za-z0-9_:-]+)="([^"]*)"/g;
  let match = null;
  while ((match = regex.exec(String(fragment || '')))) {
    out[match[1]] = decodeXmlEntities(match[2]);
  }
  return out;
}

function normalizeEpochMs(value) {
  const numeric = Number(value || 0);
  if (!Number.isFinite(numeric) || numeric <= 0) return 0;
  return numeric < 10_000_000_000 ? numeric * 1000 : numeric;
}

function parseGrantDateMs(value) {
  const raw = String(value || '').trim();
  if (!raw || /^0{4}-0{2}-0{2}t0{2}:0{2}:0{2}$/i.test(raw)) return 0;
  const timestamp = Date.parse(raw);
  return Number.isFinite(timestamp) && timestamp > 0 ? timestamp : 0;
}

function unescapeLoggedPath(value) {
  return String(value || '')
    .replace(/\\"/g, '"')
    .replace(/\\\\/g, '\\')
    .trim();
}

function parseEaContentIdFromAchievementSet(setName) {
  const raw = String(setName || '').trim();
  const strict = raw.match(/^\d+_(\d+)_\d+$/);
  if (strict && strict[1]) return strict[1];
  const parts = raw.split('_').filter(Boolean);
  return parts.length >= 2 && /^\d+$/.test(parts[1]) ? parts[1] : '';
}

function normalizeEaImageId(value) {
  return String(value || '')
    .trim()
    .replace(/^achieve:/i, '');
}

function parseAchievementSetFromImageId(value) {
  const raw = normalizeEaImageId(value);
  const match = raw.match(/^(.+)-(\d+)$/);
  if (!match) return { achievementSet: '', achievementId: '' };
  return { achievementSet: String(match[1] || '').trim(), achievementId: String(match[2] || '').trim() };
}

function isEaEarnedAchievement(attrs = {}) {
  const count = Number(attrs.Count || 0);
  const progress = Number(attrs.Progress || 0);
  const total = Number(attrs.Total || 0);
  return count > 0 || (total > 0 && progress >= total);
}

function normalizeEaAchievement(attrs = {}) {
  const imageId = normalizeEaImageId(attrs.ImageId || '');
  const imageInfo = parseAchievementSetFromImageId(imageId);
  const achievementId = String(attrs.Id || imageInfo.achievementId || '').trim();
  if (!achievementId) return null;
  return {
    id: achievementId,
    name: String(attrs.Name || '').trim(),
    description: String(attrs.Description || '').trim(),
    howTo: String(attrs.HowTo || '').trim(),
    imageId,
    achievementSet: String(imageInfo.achievementSet || parseEaContentIdFromAchievementSet(imageId)).trim(),
    earned: isEaEarnedAchievement(attrs),
    earned_time: parseGrantDateMs(attrs.GrantDate),
    progress: Number.isFinite(Number(attrs.Progress)) ? Number(attrs.Progress) : 0,
    total: Number.isFinite(Number(attrs.Total)) ? Number(attrs.Total) : 0,
  };
}

function mergeGameInfo(target, patch) {
  return {
    contentId: patch.contentId || target.contentId || '',
    offerId: patch.offerId || target.offerId || '',
    gameName: patch.gameName || target.gameName || '',
    installPath: patch.installPath || target.installPath || '',
    exePath: patch.exePath || target.exePath || '',
    cwd: patch.cwd || target.cwd || '',
    processName: patch.processName || target.processName || (patch.exePath ? path.basename(patch.exePath) : ''),
    order: Number.isFinite(Number(patch.order)) && Number(patch.order) >= 0 ? Number(patch.order) : Number(target.order || 0),
  };
}

let cachedVerboseLog = { cacheKey: '', parsed: null };

function resolveEaOfficialLogsRoots(rootPath) {
  const out = [];
  const seen = new Set();
  const push = (candidate) => {
    if (!candidate) return;
    let resolved = '';
    try {
      resolved = fs.realpathSync(candidate);
    } catch {
      try {
        resolved = path.resolve(String(candidate));
      } catch {
        resolved = '';
      }
    }
    if (!resolved) return;
    const key = resolved.toLowerCase();
    if (seen.has(key)) return;
    try {
      if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) return;
    } catch {
      return;
    }
    seen.add(key);
    out.push(resolved);
  };

  if (!rootPath) return out;

  let cursor = '';
  try {
    cursor = fs.realpathSync(rootPath);
  } catch {
    try {
      cursor = path.resolve(String(rootPath));
    } catch {
      cursor = '';
    }
  }

  while (cursor) {
    const base = path.basename(cursor).toLowerCase();
    const parent = path.dirname(cursor);
    const parentBase = path.basename(parent).toLowerCase();
    const grandParent = path.dirname(parent);
    const grandParentBase = path.basename(grandParent).toLowerCase();

    if (base === 'logs' && parentBase === 'ea desktop' && grandParentBase === 'electronic arts') push(cursor);
    if (base === EA_VERBOSE_LOG_NAME.toLowerCase() && parentBase === 'logs' && path.basename(grandParent).toLowerCase() === 'ea desktop') push(parent);

    if (!parent || parent === cursor) break;
    cursor = parent;
  }

  return out;
}

function resolveEaOfficialVerboseLogPath(input, options = {}) {
  const explicitFile = String(options?.logFilePath || input?.logFilePath || '').trim();
  if (explicitFile && fs.existsSync(explicitFile)) return explicitFile;

  const savePath = typeof input === 'string' ? input : String(input?.logsRoot || options?.logsRoot || '').trim();
  const roots = resolveEaOfficialLogsRoots(savePath || options?.rootPath || '');
  for (const logsRoot of roots) {
    const candidate = path.join(logsRoot, EA_VERBOSE_LOG_NAME);
    if (fs.existsSync(candidate)) return candidate;
  }
  return '';
}

function resolveEaOfficialVerboseLogBundle(input, options = {}) {
  const filePath = resolveEaOfficialVerboseLogPath(input, options);
  let logsRoot = '';
  if (filePath) {
    logsRoot = path.dirname(filePath);
  } else {
    const savePath = typeof input === 'string' ? input : String(input?.logsRoot || options?.logsRoot || '').trim();
    const roots = resolveEaOfficialLogsRoots(savePath || options?.rootPath || '');
    logsRoot = roots[0] || '';
  }

  const filePaths = [];
  if (logsRoot) {
    const bakPath = path.join(logsRoot, EA_VERBOSE_LOG_BAK_NAME);
    const currentPath = path.join(logsRoot, EA_VERBOSE_LOG_NAME);
    if (fs.existsSync(bakPath)) filePaths.push(bakPath);
    if (fs.existsSync(currentPath)) filePaths.push(currentPath);
  } else if (filePath && fs.existsSync(filePath)) {
    filePaths.push(filePath);
  }

  return { logsRoot, filePath: filePath || filePaths[filePaths.length - 1] || '', filePaths };
}

function readEaDesktopVerboseLog(logFilePath) {
  const bundle = resolveEaOfficialVerboseLogBundle(logFilePath);
  const filePath = String(bundle?.filePath || logFilePath || '').trim();
  const filePaths = Array.isArray(bundle?.filePaths) ? bundle.filePaths : [];
  const empty = () => ({
    filePath,
    filePaths,
    logsRoot: String(bundle?.logsRoot || '').trim(),
    achievementSets: new Map(),
    completionEventsBySet: new Map(),
    gameInfoByContentId: new Map(),
  });
  if (!filePaths.length) return empty();

  const cacheKey = filePaths
    .map((p) => {
      try {
        const stat = fs.statSync(p);
        return `${p.toLowerCase()}:${Number(stat.mtimeMs || 0)}:${Number(stat.size || 0)}`;
      } catch {
        return `${p.toLowerCase()}:missing`;
      }
    })
    .join('|');
  if (cachedVerboseLog.cacheKey === cacheKey && cachedVerboseLog.parsed) return cachedVerboseLog.parsed;

  const parts = [];
  for (const p of filePaths) {
    try {
      parts.push(fs.readFileSync(p, 'utf8').replace(/\0/g, ''));
    } catch {
      /* ignore unreadable segment */
    }
  }
  const text = parts.join('\n');
  if (!text) return empty();

  const gameInfoByContentId = new Map();
  const lines = text.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const line = String(lines[index] || '');

    const installMatch = line.match(/"installPath":"([^"]+)".*?"masterTitleId":"?(\d+)"?.*?"offerId":"([^"]+)"/i);
    if (installMatch) {
      const contentId = String(installMatch[2] || '').trim();
      if (contentId) {
        const current = gameInfoByContentId.get(contentId) || {};
        gameInfoByContentId.set(contentId, mergeGameInfo(current, { contentId, offerId: String(installMatch[3] || '').trim(), installPath: unescapeLoggedPath(installMatch[1]), order: index }));
      }
    }

    const launchMatch = line.match(/Processing launch request:\s+offerId\[([^\]]+)\]\s+contentId\[(\d+)\]\s+exe\[([^\]]+)\]\s+cwd\[([^\]]*)\]/i);
    if (launchMatch) {
      const contentId = String(launchMatch[2] || '').trim();
      if (contentId) {
        const exePath = unescapeLoggedPath(launchMatch[3]);
        const current = gameInfoByContentId.get(contentId) || {};
        gameInfoByContentId.set(contentId, mergeGameInfo(current, { contentId, offerId: String(launchMatch[1] || '').trim(), exePath, cwd: unescapeLoggedPath(launchMatch[4]), processName: exePath ? path.basename(exePath) : '', order: index }));
      }
    }

    const launchedDetailsMatch = line.match(/Launched game details:\s+titleName\[([^\]]+)\]\s+offerId\[([^\]]+)\]\s+masterTitleId\[(\d+)\]/i);
    if (launchedDetailsMatch) {
      const contentId = String(launchedDetailsMatch[3] || '').trim();
      if (contentId) {
        const current = gameInfoByContentId.get(contentId) || {};
        gameInfoByContentId.set(contentId, mergeGameInfo(current, { contentId, gameName: String(launchedDetailsMatch[1] || '').trim(), offerId: String(launchedDetailsMatch[2] || '').trim(), order: index }));
      }
    }

    const connectionMatch = line.match(/Connection Details:\s+idIsOffer\[true\]\s+contentId\[([^\]]+)\]\s+masterTitleId\[(\d+)\]\s+titleName\[([^\]]+)\]\s+offerId\[([^\]]+)\]/i);
    if (connectionMatch) {
      const contentId = String(connectionMatch[2] || '').trim();
      if (contentId) {
        const current = gameInfoByContentId.get(contentId) || {};
        gameInfoByContentId.set(contentId, mergeGameInfo(current, { contentId, gameName: String(connectionMatch[3] || '').trim(), offerId: String(connectionMatch[4] || '').trim(), order: index }));
      }
    }

    const gameResponseMatch = line.match(/<Game\b[^>]*displayName="([^"]+)"[^>]*contentID="([^"]+)"/i);
    if (gameResponseMatch) {
      const offerId = String(gameResponseMatch[2] || '').trim();
      const contentIdMatch = offerId.match(/(\d+)\s*$/);
      const contentId = contentIdMatch?.[1] ? contentIdMatch[1] : '';
      if (contentId) {
        const current = gameInfoByContentId.get(contentId) || {};
        gameInfoByContentId.set(contentId, mergeGameInfo(current, { contentId, gameName: String(gameResponseMatch[1] || '').trim(), offerId, order: index }));
      }
    }
  }

  const achievementSets = new Map();
  const setRegex = /<AchievementSet\b([^>]*)>([\s\S]*?)<\/AchievementSet>/gi;
  let setMatch = null;
  while ((setMatch = setRegex.exec(text))) {
    const attrs = parseXmlAttributes(setMatch[1]);
    const achievementSet = String(attrs.Name || '').trim();
    if (!achievementSet) continue;
    const contentId = parseEaContentIdFromAchievementSet(achievementSet);
    const gameInfo = gameInfoByContentId.get(contentId) || {};
    const achievements = [];
    const achievementRegex = /<Achievement\b((?:[^>"]|"[^"]*")*)\/>/gi; // a text may hold a bare ">"
    let achievementMatch = null;
    while ((achievementMatch = achievementRegex.exec(setMatch[2]))) {
      const achievement = normalizeEaAchievement(parseXmlAttributes(achievementMatch[1]));
      if (!achievement) continue;
      achievements.push(achievement);
    }
    achievementSets.set(achievementSet, {
      achievementSet,
      appid: contentId,
      gameName: String(attrs.GameName || gameInfo.gameName || '').trim(),
      achievements,
      offerId: gameInfo.offerId || '',
      installPath: gameInfo.installPath || '',
      exePath: gameInfo.exePath || '',
      cwd: gameInfo.cwd || '',
      processName: gameInfo.processName || '',
      order: setMatch.index,
      logFilePath: filePath,
    });
  }

  const completionEventsBySet = new Map();
  const responseRegex = /<Response\b[^>]*>\s*<Achievement\b((?:[^>"]|"[^"]*")*?)\/>\s*<\/Response>/gis;
  let responseMatch = null;
  while ((responseMatch = responseRegex.exec(text))) {
    const achievement = normalizeEaAchievement(parseXmlAttributes(responseMatch[1]));
    if (!achievement?.achievementSet || !achievement.earned) continue;
    const events = completionEventsBySet.get(achievement.achievementSet) || [];
    events.push({ achievementId: achievement.id, earned_time: achievement.earned_time || 0, order: responseMatch.index });
    completionEventsBySet.set(achievement.achievementSet, events);
  }

  // Cached for the life of the process: the copy gives each value its own string, where a regex
  // match would keep the whole log text (tens of MB) alive.
  const parsed = structuredClone({ filePath, filePaths, logsRoot: String(bundle?.logsRoot || '').trim(), achievementSets, completionEventsBySet, gameInfoByContentId });
  cachedVerboseLog = { cacheKey, parsed };
  return parsed;
}

function buildEaOfficialSnapshot(entry, parsedLog) {
  const setName = String(entry?.achievementSet || '').trim();
  const baseOrder = Number(entry?.order || -1);
  const snapshot = {};

  for (const achievement of Array.isArray(entry?.achievements) ? entry.achievements : []) {
    if (!achievement?.earned) continue;
    const key = String(achievement.id || '').trim();
    if (!key) continue;
    snapshot[key] = { earned: true, earned_time: normalizeEpochMs(achievement.earned_time || 0) };
  }

  const completionEvents = setName && parsedLog?.completionEventsBySet instanceof Map ? parsedLog.completionEventsBySet.get(setName) || [] : [];
  for (const event of completionEvents) {
    if (!event || Number(event.order || -1) <= baseOrder) continue;
    const key = String(event.achievementId || '').trim();
    if (!key) continue;
    const earnedTime = normalizeEpochMs(event.earned_time || 0);
    const previous = snapshot[key];
    if (!previous || !previous.earned) {
      snapshot[key] = { earned: true, earned_time: earnedTime };
      continue;
    }
    if (earnedTime && (!previous.earned_time || earnedTime < previous.earned_time)) {
      snapshot[key] = { earned: true, earned_time: earnedTime };
    }
  }

  return snapshot;
}

/*
  The verbose log rotates (only .log and .bak are kept), so a game not launched lately drops out of
  it. Each game seen in it is kept under steam_cache/ea/<masterTitleId>/ as schema.json and
  state.json, and the library is built from the log and that cache together.
*/
const CACHED_ID = /^\d{1,12}$/;
const ENTRY_FIELDS = ['achievementSet', 'gameName', 'offerId', 'installPath', 'exePath', 'cwd', 'processName'];

function cacheRoot() {
  const base = cacheUserDataPath || require('../util/userDataPath.js').knownUserDataDir();
  return base ? path.join(base, 'steam_cache', 'ea') : '';
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function writeJsonIfChanged(file, value) {
  const contents = JSON.stringify(value, null, 2);
  try {
    if (fs.readFileSync(file, 'utf8') === contents) return;
  } catch {
    /* not written yet */
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  writeFileAtomicSync(file, contents);
}

function cachedAppids() {
  const root = cacheRoot();
  if (!root) return [];
  try {
    return fs.readdirSync(root).filter((name) => CACHED_ID.test(name));
  } catch {
    return [];
  }
}

// A cached game reads as a logged set older than every line of the current log: its kept unlocks,
// plus any unlock the log shows live for its set.
function readCachedEntry(appid) {
  const root = cacheRoot();
  if (!root || !CACHED_ID.test(String(appid))) return null;
  const schema = readJson(path.join(root, String(appid), 'schema.json'));
  if (!schema || !schema.achievementSet || !Array.isArray(schema.achievements)) return null;
  let state = {};
  let stateUnread = false;
  try {
    state = JSON.parse(fs.readFileSync(path.join(root, String(appid), 'state.json'), 'utf8')) || {};
  } catch (err) {
    // A state file locked for a moment must not be saved over as "nothing unlocked".
    stateUnread = !(err instanceof SyntaxError) && err.code !== 'ENOENT';
  }
  const entry = { appid: String(appid), order: -1, cached: true, stateUnread };
  for (const field of ENTRY_FIELDS) entry[field] = String(schema[field] || '');
  entry.achievements = schema.achievements
    .filter((a) => a && a.id)
    .map((a) => {
      const kept = state[a.id];
      return { ...a, id: String(a.id), earned: !!kept, earned_time: Number(kept && kept.earned_time) || 0 };
    });
  return entry;
}

function writeCachedGame(entry, snapshot) {
  const root = cacheRoot();
  if (!root || !CACHED_ID.test(String(entry.appid)) || entry.achievements.length === 0 || entry.stateUnread) return;
  const schema = {};
  for (const field of ENTRY_FIELDS) schema[field] = entry[field] || '';
  schema.achievements = entry.achievements.map(({ id, name, description, howTo, imageId, achievementSet, total }) => ({ id, name, description, howTo, imageId, achievementSet, total }));
  const state = {};
  for (const [id, value] of Object.entries(snapshot)) if (value && value.earned) state[id] = { earned_time: value.earned_time || 0 };
  try {
    writeJsonIfChanged(path.join(root, String(entry.appid), 'schema.json'), schema);
    writeJsonIfChanged(path.join(root, String(entry.appid), 'state.json'), state);
  } catch (err) {
    debug.warn(`[ea] could not keep ${entry.gameName || entry.appid} in the cache: ${err}`);
  }
}

// The newest set the log holds for each game. A set the server sent empty says nothing.
function latestLoggedSets(parsed) {
  const byAppid = new Map();
  for (const entry of parsed.achievementSets.values()) {
    if (!entry || !entry.appid) continue;
    const previous = byAppid.get(entry.appid);
    const filled = entry.achievements.length > 0;
    const previousFilled = !!previous && previous.achievements.length > 0;
    if (!previous || filled > previousFilled || (filled === previousFilled && Number(entry.order || 0) > Number(previous.order || 0))) byAppid.set(entry.appid, entry);
  }
  return byAppid;
}

/*
  One game's state from the log and the cache. A logged set is EA's server state at that moment, so
  it replaces what was kept (an unlock it no longer lists goes away), and the unlocks the log shows
  after it are added. Fields the log lost to rotation (the install folder) come from the cache.
*/
function resolveGameState(appid, parsed, logged) {
  const cached = readCachedEntry(appid);
  let entry = logged && logged.achievements.length > 0 ? logged : cached || logged;
  if (!entry) return null;
  if (cached && entry !== cached) {
    entry = { ...entry };
    for (const field of ENTRY_FIELDS) if (!entry[field]) entry[field] = cached[field];
  }
  return { entry, snapshot: buildEaOfficialSnapshot(entry, parsed) };
}

/*
  What the EA account said about a game (parser/eaAccount.js), beside the log's cache as
  account.json. It is laid over the log's state, never written into it: the log alone stays what the
  live watcher compares against, so an import never reads as fresh unlocks.
*/
const ACCOUNT_FILE = 'account.json';
const SET_ID = /^\d{1,12}_\d{1,12}_\d{1,12}$/;
const ACHIEVEMENT_ID = /^[\w.-]{1,64}$/;

function readAccountGame(appid) {
  const root = cacheRoot();
  if (!root || !CACHED_ID.test(String(appid))) return null;
  const record = readJson(path.join(root, String(appid), ACCOUNT_FILE));
  if (!record || !SET_ID.test(String(record.achievementSet || '')) || !Array.isArray(record.achievements)) return null;
  record.achievements = record.achievements.filter((a) => a && ACHIEVEMENT_ID.test(String(a.id)));
  record.unlocked = record.unlocked && typeof record.unlocked === 'object' ? record.unlocked : {};
  return record;
}

// 'created', 'updated' or 'unchanged': the time of the request alone is no change.
function writeAccountGame(appid, record) {
  const root = cacheRoot();
  if (!root || !CACHED_ID.test(String(appid)) || !SET_ID.test(String(record.achievementSet || ''))) return 'unchanged';
  const previous = readAccountGame(appid);
  const sameAs = (a, b) => JSON.stringify({ ...a, fetchedAt: 0 }) === JSON.stringify({ ...b, fetchedAt: 0 });
  if (previous && sameAs(previous, record)) return 'unchanged';
  writeJsonIfChanged(path.join(root, String(appid), ACCOUNT_FILE), record);
  return previous ? 'updated' : 'created';
}

// The games of the account signed in now, `psd` being EA's id for it (util/accountShelf.js).
const useAccount = (psd) => accountShelf.useAccount(cacheRoot(), psd, { file: ACCOUNT_FILE });
const claimLibrary = (psd) => accountShelf.claimLibrary(cacheRoot(), psd);
const holdsAccount = (psd) => accountShelf.holdsAccount(cacheRoot(), psd);

function accountEntry(appid, account) {
  const entry = { appid: String(appid), order: -1, account: true };
  for (const field of ENTRY_FIELDS) entry[field] = String(account[field] || '');
  entry.achievements = account.achievements.map((a) => ({ ...a, id: String(a.id), earned: !!account.unlocked[a.id], earned_time: Number(account.unlocked[a.id]) || 0 }));
  return entry;
}

// The log's state with the account's unlocks added (earliest time wins), or the account's alone.
function withAccount(state, appid) {
  const account = readAccountGame(appid);
  if (!account) return state;
  const own = accountEntry(appid, account);
  if (!state) return { entry: own, snapshot: buildEaOfficialSnapshot(own) };
  const entry = { ...state.entry };
  for (const field of ['gameName', 'offerId']) if (!entry[field]) entry[field] = own[field];
  if (!entry.achievements.length) entry.achievements = own.achievements;
  const fromAccount = new Map(own.achievements.map((a) => [a.id, a]));
  entry.achievements = entry.achievements.map((a) => (a.hidden === undefined && fromAccount.has(String(a.id)) ? { ...a, hidden: fromAccount.get(String(a.id)).hidden } : a));
  const ids = new Set(entry.achievements.map((a) => String(a.id)));
  const snapshot = { ...state.snapshot };
  for (const [id, value] of Object.entries(account.unlocked)) {
    const time = Number(value) || 0;
    if (!ids.has(id)) continue;
    const previous = snapshot[id];
    if (!previous || !previous.earned || (time && (!previous.earned_time || time < previous.earned_time))) snapshot[id] = { earned: true, earned_time: time };
  }
  return { entry, snapshot };
}

function gameStates(parsed, { persist = false, account = false } = {}) {
  const logged = latestLoggedSets(parsed);
  const appids = [...new Set([...logged.keys(), ...cachedAppids()])];
  const out = [];
  for (const appid of appids) {
    let state = resolveGameState(appid, parsed, logged.get(appid));
    if (state && persist) writeCachedGame(state.entry, state.snapshot);
    if (account) state = withAccount(state, appid);
    if (!state) continue;
    out.push(state);
  }
  return out;
}

// Every game with achievements, logged or kept, with its unlock state (ms). Reads the .bak too, and
// feeds the cache, so the live watcher keeps a game the log has rotated out.
function readEaAchievementStates(logsRoot) {
  return gameStates(readEaDesktopVerboseLog(logsRoot), { persist: true }).filter(({ entry }) => entry.achievements.length > 0);
}

function resolveSetForAppid(appid, data = {}) {
  const target = String(appid || '').trim();
  if (!/^\d+$/.test(target)) return null;
  const logFilePath = String(data.logFilePath || '').trim() || resolveEaOfficialVerboseLogPath(data.logsRoot || '');
  const parsed = readEaDesktopVerboseLog(logFilePath);
  return withAccount(resolveGameState(target, parsed, latestLoggedSets(parsed).get(target)), target);
}

function existingExe(entry) {
  if (!entry.exePath) return null;
  if (fs.existsSync(entry.exePath)) return entry.exePath;
  const inside = entry.installPath ? path.join(entry.installPath, entry.exePath) : '';
  return inside && fs.existsSync(inside) ? inside : null;
}

// Local lookups only: the appmanifest owning the install folder. The title lookup waits for the
// schema, which may go online.
function steamAppidLookup(scanLocalInstalls) {
  if (typeof scanLocalInstalls !== 'function') return async () => '';
  let installs = null;
  const once = () => (installs = installs || Promise.resolve(scanLocalInstalls()));
  return (gameDir) => resolveSteamAppid({ gameDir }, { scanLocalInstalls: once });
}

/*
  One entry per EA game with an achievement set, logged or kept, wherever it is installed: the EA
  app's own folders included, and the games of a connected EA account. EA Desktop logs to a fixed
  place, so it is found rather than watched.
*/
module.exports.scan = async ({ logsRoot = defaultEaLogsRoot(), scanLocalInstalls } = {}) => {
  const data = [];
  try {
    const logFilePath = logsRoot ? resolveEaOfficialVerboseLogPath(logsRoot) : '';
    const steamAppidFor = steamAppidLookup(scanLocalInstalls);
    const parsed = logsRoot ? readEaDesktopVerboseLog(logsRoot) : { achievementSets: new Map(), completionEventsBySet: new Map() };
    for (const { entry } of gameStates(parsed, { persist: !!logsRoot, account: true })) {
      const exe = existingExe(entry);
      const record = {
        appid: entry.appid,
        name: entry.gameName || '',
        source: 'ea',
        data: {
          type: 'ea',
          achievementSet: entry.achievementSet,
          logsRoot,
          logFilePath,
          binary: entry.processName || null,
          gameDir: entry.installPath && fs.existsSync(entry.installPath) ? entry.installPath : null,
          exe,
          exeAuthoritative: !!exe,
        },
      };
      const steamappid = entry.installPath ? await steamAppidFor(entry.installPath) : '';
      if (steamappid) record.steamappid = steamappid;
      data.push(record);
    }
  } catch (err) {
    debug.error(`[ea] scan failed: ${err}`);
  }
  return data;
};

// Build the achievement schema for one EA game. `info` is the scan entry ({ appid, name, data }).
module.exports.getGameData = async (info) => {
  const appid = String(info?.appid || '');
  const resolved = resolveSetForAppid(appid, info?.data || {});
  if (!resolved) return null;
  const { entry } = resolved;

  const list = entry.achievements.map((a) => {
    const iconUrl = a.imageId ? `${EA_ICON_BASE}/${normalizeEaImageId(a.imageId)}-208.png` : '';
    return {
      name: a.id,
      default_value: 0,
      displayName: a.name || a.id,
      hidden: a.hidden ? 1 : 0,
      description: a.description || a.howTo || '',
      icon: iconUrl,
      icongray: iconUrl,
    };
  });

  return {
    name: entry.gameName || info?.name || 'Unknown game',
    appid,
    system: 'ea',
    binary: entry.processName || null,
    img: { header: '', background: '', portrait: '', icon: '' },
    achievement: { total: list.length, list },
  };
};

function folderKey(value) {
  return String(value || '')
    .replace(/[\\/]+/g, '\\')
    .replace(/\\+$/, '')
    .toLowerCase();
}

// EA's id shares Steam's numeric range, so the Steam release is looked up instead: the appmanifest
// owning the install folder first (a Steam copy launched through the EA app), then the title.
async function resolveSteamAppid({ gameDir, name } = {}, { scanLocalInstalls, findAppidByName } = {}) {
  const target = folderKey(gameDir);
  if (target && typeof scanLocalInstalls === 'function') {
    try {
      for (const [appid, install] of await scanLocalInstalls()) {
        const dir = folderKey(install && install.gameDir);
        if (dir && (target === dir || target.startsWith(`${dir}\\`)) && /^\d+$/.test(String(appid))) return String(appid);
      }
    } catch (err) {
      debug.log(`[ea] Steam library lookup failed for "${name || gameDir}": ${err}`);
    }
  }
  if (name && typeof findAppidByName === 'function') {
    try {
      const sid = String((await findAppidByName(name)) || '').trim();
      if (/^\d+$/.test(sid)) return sid;
    } catch (err) {
      debug.log(`[ea] Steam title lookup failed for "${name}": ${err}`);
    }
  }
  return '';
}

// Return the unlock state keyed by achievement id, shaped for the achievements.js merge
// (it reads `.earned` / `.earned_time`). earned_time is converted from ms to seconds (AW convention).
function unlocksOf(snapshot) {
  const out = {};
  for (const [achId, state] of Object.entries(snapshot)) {
    if (!state || !state.earned) continue;
    out[achId] = { id: achId, earned: true, earned_time: state.earned_time ? Math.floor(state.earned_time / 1000) : 0 };
  }
  return out;
}

// The counters of what is still locked, { id, current, max }: only a set read from the log says how far each is.
function countersOf(entry, snapshot) {
  return entry.achievements
    .filter((a) => !snapshot[a.id] && a.total > 1 && Number.isFinite(a.progress))
    .map((a) => ({ id: String(a.id), current: Math.max(0, a.progress), max: a.total }));
}

module.exports.getAchievements = async (info) => {
  const resolved = resolveSetForAppid(String(info?.appid || ''), info?.data || {});
  if (!resolved) return {};
  const counters = countersOf(resolved.entry, resolved.snapshot).map(({ id, current, max }) => [id, { id, earned: false, CurProgress: current, MaxProgress: max }]);
  return { ...Object.fromEntries(counters), ...unlocksOf(resolved.snapshot) };
};

// The unlocks keyed by another source's api-names (a Steam tile this EA game is merged into): EA
// numbers its achievements, so they are matched by title.
module.exports.unlocksForSchema = async (info, schemaList) => {
  const resolved = resolveSetForAppid(String(info?.appid || ''), info?.data || {});
  if (!resolved) return {};
  const unlocks = unlocksOf(resolved.snapshot);
  const ownList = resolved.entry.achievements.map((a) => ({ name: String(a.id), displayName: a.name }));
  return require('../util/crossSchemaUnlocks.js').remapUnlocksOntoSchema(unlocks, ownList, schemaList);
};

module.exports.resolveSteamAppid = resolveSteamAppid;
module.exports.setUserDataPath = setUserDataPath;
module.exports.cacheRoot = cacheRoot;
module.exports.readAccountGame = readAccountGame;
module.exports.writeAccountGame = writeAccountGame;
module.exports.useAccount = useAccount;
module.exports.claimLibrary = claimLibrary;
module.exports.holdsAccount = holdsAccount;
module.exports.parseEaContentIdFromAchievementSet = parseEaContentIdFromAchievementSet;

// Exposed for the watchdog live watcher (and tests).
module.exports.readEaDesktopVerboseLog = readEaDesktopVerboseLog;
module.exports.resolveEaOfficialLogsRoots = resolveEaOfficialLogsRoots;
module.exports.resolveEaOfficialVerboseLogPath = resolveEaOfficialVerboseLogPath;
module.exports.buildEaOfficialSnapshot = buildEaOfficialSnapshot;
module.exports.readEaAchievementStates = readEaAchievementStates;
module.exports.countersOf = countersOf;
module.exports.normalizeEaImageId = normalizeEaImageId;
module.exports.EA_ICON_BASE = EA_ICON_BASE;
module.exports.defaultEaLogsRoot = defaultEaLogsRoot;
module.exports.EA_VERBOSE_LOG_NAME = EA_VERBOSE_LOG_NAME;
