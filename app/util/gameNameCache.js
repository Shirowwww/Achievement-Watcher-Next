'use strict';

// Offline appid-to-name lookup with an mtime/size cache.
// cfg/steamdb.json overrides the appList dump when present.

const fs = require('fs');
const path = require('path');
const { userDataDir } = require('./userDataPath.js');
const { mapLimit } = require('./onboardingDetect.js');

const CACHE_BASE = userDataDir();
const NAME_READS_AT_ONCE = 32;

function resolveSteamDbRuntimePath(opts = {}) {
  const explicit = String(opts.runtimePath || '').trim();
  if (explicit) return path.resolve(explicit);
  return path.join(CACHE_BASE, 'cfg', 'steamdb.json');
}

function resolveAppListFallbackPath(opts = {}) {
  const explicit = String(opts.fallbackPath || '').trim();
  if (explicit) return path.resolve(explicit);
  return path.join(CACHE_BASE, 'steam_cache', 'schema', 'appList.json');
}

function pickSourcePath(opts) {
  const runtime = resolveSteamDbRuntimePath(opts);
  if (fs.existsSync(runtime)) return runtime;
  const fallback = resolveAppListFallbackPath(opts);
  if (fs.existsSync(fallback)) return fallback;
  return '';
}

// filePath -> { mtimeMs, size, index }. Only the appid -> name Map is kept: the ~250k parsed rows are
// dropped after indexing, so a lookup does not hold them on the heap for the whole session.
const nameIndexCache = new Map();

function getNameIndex(filePath) {
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    return null;
  }
  const cacheKey = path.resolve(filePath);
  const mtimeMs = Number(stat.mtimeMs || 0);
  const size = Number(stat.size || 0);
  const cached = nameIndexCache.get(cacheKey);
  if (cached && cached.mtimeMs === mtimeMs && cached.size === size) return cached.index;
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
  if (!Array.isArray(parsed) || parsed.length === 0) return null;
  const index = new Map();
  for (const row of parsed) {
    const id = String(row?.appid ?? '').trim();
    const name = String(row?.name ?? '').trim();
    if (id && name && !index.has(id)) index.set(id, name);
  }
  nameIndexCache.set(cacheKey, { mtimeMs, size, index });
  return index;
}

// Instant, offline appid → name lookup. Returns the name or null (never throws).
// opts: { runtimePath?, fallbackPath? } - explicit paths, mainly for tests.
function lookupSteamDbName(appid, opts = {}) {
  const id = String(appid ?? '').trim();
  if (!id) return null;
  const source = pickSourcePath(opts);
  if (!source) return null;
  const index = getNameIndex(source);
  return (index && index.get(id)) || null;
}

/*
  Name from the per-game Steam schema cache (steam_cache/schema/<lang>/<appid>.db). Every language
  folder is tried, since the app only writes the one matching the user's setting - hard-coding
  "english" silently returned nothing for non-English profiles, letting a GOG game and its cracked
  Steam twin stay unmerged. Exists as soon as a game has been listed once, unlike the 250k-row dump.
*/
function lookupSchemaCacheName(userDataPath, appid) {
  const id = schemaFileId(appid);
  if (!id) return '';
  for (const dir of schemaLanguageDirs(userDataPath)) {
    try {
      const name = schemaName(fs.readFileSync(path.join(dir, `${id}.db`), 'utf8'));
      if (name) return name;
    } catch {
      /* missing/corrupt entry for this language - try the next one */
    }
  }
  return '';
}

// The id names a file, so it is filtered the same way imageOverrideStore filters its own: a
// separator or a drive letter reaching path.join here would read outside the schema cache.
const schemaFileId = (appid) => String(appid ?? '').trim().replace(/[^\w.-]/g, '_');

function schemaLanguageDirs(userDataPath) {
  const schemaRoot = path.join(userDataPath || CACHE_BASE, 'steam_cache', 'schema');
  try {
    return fs
      .readdirSync(schemaRoot, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => path.join(schemaRoot, e.name));
  } catch {
    return [];
  }
}

const schemaName = (text) => String(JSON.parse(text)?.name || '').trim();

/*
  lookupSchemaCacheName for a whole library, as a Map of id to name ('' when none is cached). The
  files are read together: one by one, an antivirus made each of them wait its own 8 ms.
*/
async function lookupSchemaCacheNames(userDataPath, appids) {
  const dirs = schemaLanguageDirs(userDataPath);
  const names = new Map();
  await mapLimit([...new Set(appids.map(String))], NAME_READS_AT_ONCE, async (appid) => {
    let name = '';
    for (const dir of dirs) {
      name = await fs.promises.readFile(path.join(dir, `${schemaFileId(appid)}.db`), 'utf8').then(schemaName, () => '').catch(() => '');
      if (name) break;
    }
    names.set(appid, name);
  });
  return names;
}

module.exports = {
  lookupSteamDbName,
  lookupSchemaCacheName,
  lookupSchemaCacheNames,
};
