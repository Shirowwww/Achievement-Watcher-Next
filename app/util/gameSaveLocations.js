'use strict';

/*
  Where a game keeps its own save files, from the Ludusavi manifest (built from PCGamingWiki and
  Steam's cloud settings). It is only asked for when a crack is replaced.
*/

const fs = require('fs');
const https = require('https');
const path = require('path');
const zlib = require('zlib');
const { writeFileAtomicSync } = require('./replaceFile.js');
const { youngerThan } = require('./cacheFreshness.js');
const { hostPath } = require('./winHosts.js');

const MANIFEST_URL = 'https://raw.githubusercontent.com/mtkennerly/ludusavi-manifest/master/data/manifest.yaml';
const TTL_MS = 7 * 24 * 60 * 60 * 1000;
const TIMEOUT_MS = 30000;
const MAX_MATCHES = 20001; // one more than gameSaveKeep copies, so a cut list is refused, not half copied
const USER_ID = '<storeUserId>';
const HOST_FOLDERS = {
  '<home>': 'USERPROFILE',
  '<winAppData>': 'APPDATA',
  '<winLocalAppData>': 'LOCALAPPDATA',
  '<winPublic>': 'PUBLIC',
  '<winProgramData>': 'PROGRAMDATA',
};

// Asked for compressed (2.4 MB instead of 18) and capped as a whole: the game is waiting on it.
function download(url) {
  return new Promise((resolve, reject) => {
    const options = { headers: { 'Accept-Encoding': 'gzip', 'User-Agent': 'node' }, signal: AbortSignal.timeout(TIMEOUT_MS) };
    const request = https.get(url, options, (response) => {
      if (response.statusCode !== 200) {
        response.resume();
        reject(new Error(`HTTP ${response.statusCode}`));
        return;
      }
      const chunks = [];
      response.on('data', (chunk) => chunks.push(chunk));
      response.on('error', reject);
      response.on('end', () => {
        try {
          const body = Buffer.concat(chunks);
          resolve((response.headers['content-encoding'] === 'gzip' ? zlib.gunzipSync(body) : body).toString('utf8'));
        } catch (err) {
          reject(err);
        }
      });
    });
    request.on('error', reject);
  });
}

function readCache(file) {
  try {
    return zlib.gunzipSync(fs.readFileSync(file)).toString('utf8');
  } catch {
    return '';
  }
}

function isFresh(file) {
  try {
    return youngerThan(Date.now() - fs.statSync(file).mtimeMs, TTL_MS);
  } catch {
    return false;
  }
}

// The whole list as text, or '' when it was never read and cannot be now. An old copy beats none.
async function loadManifest({ cacheDir, get = download, log = () => {} } = {}) {
  const file = path.join(cacheDir, 'steam_cache', 'game-saves.yaml.gz');
  const cached = readCache(file);
  if (cached && isFresh(file)) return cached;
  try {
    const text = await get(MANIFEST_URL);
    if (!/\n {2}steam:\n {4}id: \d/.test(text)) throw new Error('not the save list');
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      writeFileAtomicSync(file, zlib.gzipSync(text));
    } catch (err) {
      log(`could not keep the save list => ${err}`);
    }
    return text;
  } catch (err) {
    log(`save list unavailable => ${err}`);
    return cached;
  }
}

function yamlKey(line) {
  const text = line.trim().replace(/:$/, '');
  if (text.startsWith('"')) {
    try {
      return JSON.parse(text);
    } catch {
      return '';
    }
  }
  return text.startsWith("'") ? text.slice(1, -1).replace(/''/g, "'") : text;
}

// Whether a crack of the Steam build on Windows can use this path. No condition means everywhere.
function forWindowsSteam(conditions) {
  return conditions.length === 0 || conditions.some(({ os, store }) => (!os || os === 'windows') && (!store || store === 'steam'));
}

// The save paths the manifest gives for one Steam appid: [{ template, save }].
function pathsFor(manifest, appid) {
  const at = manifest.indexOf(`\n  steam:\n    id: ${appid}\n`);
  if (!/^\d+$/.test(String(appid)) || at < 0) return [];
  let start = at;
  while (start > 0 && /\s/.test(manifest[start + 1])) start = manifest.lastIndexOf('\n', start - 1);
  const entries = [];
  let inFiles = false;
  let list = '';
  for (const line of manifest.slice(start + 1, at).split('\n').slice(1)) {
    const indent = line.search(/\S/);
    const entry = entries[entries.length - 1];
    if (indent === 2) inFiles = line.trim() === 'files:';
    else if (!inFiles) continue;
    else if (indent === 4) entries.push({ template: yamlKey(line), tags: [], when: [] });
    else if (indent === 6) list = line.trim();
    else if (entry && list === 'tags:') entry.tags.push(line.trim().replace(/^- /, ''));
    else if (entry && list === 'when:') {
      if (line.trim().startsWith('- ')) entry.when.push({});
      const [, key, value] = /(\w+): (\S+)/.exec(line) || [];
      if (key && entry.when.length > 0) entry.when[entry.when.length - 1][key] = value;
    }
  }
  return entries.filter((entry) => entry.template && forWindowsSteam(entry.when)).map(({ template, tags }) => ({ template, save: tags.includes('save') }));
}

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function segmentPattern(segment) {
  const source = segment
    .split(/(<storeUserId>|<osUserName>|\*+)/)
    .map((part) => (part === USER_ID ? '(\\d+)' : part === '<osUserName>' || /^\*+$/.test(part) ? '[^\\\\/]*' : escapeRegExp(part)))
    .join('');
  return new RegExp(`^${source}$`, 'i');
}

// Existing files and folders one template matches under `base`: [{ path, userId }].
function expand(base, segments) {
  let found = [{ path: base, userId: '' }];
  for (const segment of segments) {
    if (!/[<*]/.test(segment)) {
      found = found.map((entry) => ({ ...entry, path: path.join(entry.path, segment) })).filter((entry) => fs.existsSync(entry.path));
      continue;
    }
    const pattern = segmentPattern(segment);
    found = found.flatMap((entry) => {
      let names = [];
      try {
        names = fs.readdirSync(entry.path);
      } catch {
        return [];
      }
      return names.flatMap((name) => {
        const match = pattern.exec(name);
        return match ? [{ path: path.join(entry.path, name), userId: (segment.includes(USER_ID) && match[1]) || entry.userId }] : [];
      });
    });
    found = found.slice(0, MAX_MATCHES);
  }
  return found;
}

function basesFor(token, { hosts, documents, gameDir }) {
  if (token === '<base>') return gameDir ? [gameDir] : [];
  if (token === '<winDocuments>') return documents;
  return HOST_FOLDERS[token] ? hosts.map((host) => hostPath(host, HOST_FOLDERS[token])).filter(Boolean) : [];
}

/*
  The game's save files and folders on this machine: [{ path, userId, save }]. `userId` is what
  stands in the path where the game writes the Steam ID, '' when the path has none.
*/
function locate(manifest, { appid, hosts = [], documents = [], gameDir = '' } = {}) {
  const located = [];
  for (const { template, save } of pathsFor(manifest, appid)) {
    const [token, ...segments] = template.split('/').filter(Boolean);
    // A template that names no folder of its own would take the whole game or profile.
    if (segments.length === 0 || segments.some((segment) => segment === '..' || /<(?!storeUserId>|osUserName>)/.test(segment))) continue;
    for (const base of basesFor(token, { hosts, documents, gameDir })) {
      for (const entry of expand(base, segments)) located.push({ ...entry, save });
    }
  }
  const seen = new Set();
  return located.filter((entry) => !seen.has(entry.path) && seen.add(entry.path));
}

module.exports = { loadManifest, pathsFor, locate, MANIFEST_URL };
