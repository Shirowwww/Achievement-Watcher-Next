'use strict';

/*
  Xbox Live's old image host still serves every Xbox 360 achievement picture by title id and hex
  image id. It answers over plain http only, which the renderer's CSP refuses, so the files are
  fetched here into a local cache and shown through file://. No userData lookup in this file: the
  Watchdog loads it from outside the app archive.
*/

const fs = require('fs');
const fsp = fs.promises;
const path = require('path');

const TIMEOUT_MS = 8000;
const CONCURRENCY = 6;
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
const MAX_REDIRECTS = 3;
const MAX_BODY_BYTES = 32 * 1024 * 1024;

/*
  A minimal fetch over Node's own http/https. The parsers run in the renderer, where the global fetch
  is Chromium's and the page CSP refuses both this plain-http host and dbox.tools, instantly and
  silently: every Xenia icon and every dbox lookup failed there while passing in tests under Node.
*/
function nodeFetch(url, { signal, redirects = MAX_REDIRECTS } = {}) {
  return new Promise((resolve, reject) => {
    let target;
    try {
      target = new URL(url);
    } catch (err) {
      reject(err);
      return;
    }
    const client = target.protocol === 'http:' ? require('http') : require('https');
    const req = client.get(target, { headers: { 'User-Agent': 'AchievementWatcherNext' }, signal }, (res) => {
      const status = res.statusCode || 0;
      if (status >= 300 && status < 400 && res.headers.location && redirects > 0) {
        res.resume();
        resolve(nodeFetch(new URL(res.headers.location, target).toString(), { signal, redirects: redirects - 1 }));
        return;
      }
      const chunks = [];
      let size = 0;
      res.on('data', (chunk) => {
        size += chunk.length;
        if (size > MAX_BODY_BYTES) req.destroy(new Error(`${url} answered more than ${MAX_BODY_BYTES} bytes`));
        else chunks.push(chunk);
      });
      res.on('end', () => {
        const body = Buffer.concat(chunks);
        resolve({
          ok: status >= 200 && status < 300,
          status,
          arrayBuffer: async () => body.buffer.slice(body.byteOffset, body.byteOffset + body.length),
          json: async () => JSON.parse(body.toString('utf8')),
          text: async () => body.toString('utf8'),
        });
      });
      res.on('error', reject);
    });
    req.on('error', reject);
  });
}

const uint32 = (v) => Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) <= 0xffffffff;

function xboxLiveIconUrl(titleId, imageId) {
  if (!/^[0-9a-f]{8}$/i.test(String(titleId || '')) || !uint32(imageId) || Number(imageId) === 0) return null;
  return `http://image.xboxlive.com/global/t.${String(titleId).toUpperCase()}/ach/0/${Number(imageId).toString(16)}`;
}

const JPEG_MAGIC = Buffer.from([0xff, 0xd8, 0xff]);
const isImage = (buf) =>
  buf.length > 4 && (buf.subarray(0, PNG_MAGIC.length).equals(PNG_MAGIC) || buf.subarray(0, JPEG_MAGIC.length).equals(JPEG_MAGIC));

// The Xbox 360 marketplace's own art for a title (en-US), served by the same Microsoft host family.
function marketplaceArtUrl(titleId, file) {
  if (!/^[0-9a-f]{8}$/i.test(String(titleId || ''))) return null;
  return `http://download.xbox.com/content/images/66acd000-77fe-1000-9115-d802${String(titleId).toLowerCase()}/1033/${file}`;
}

// A 404, 403 or 410 is remembered with an empty marker so a title the host does not know costs one
// request per picture, not one per scan. Network failures are not: offline today says nothing about tomorrow.
const REMEMBERED_STATUSES = new Set([403, 404, 410]);
// A host that just failed or answered anything else lasting (5xx, no picture) is left alone for a
// while, so it costs one request per session window rather than one per missing picture of every scan.
const HOST_COOLDOWN_MS = 10 * 60 * 1000;
// Keyed by the fetch implementation too, so a caller with its own transport starts afresh.
const downUntilByFetch = new WeakMap();

// The app's parser log; the Watchdog leaves it silent. A refusal is logged once per host and reason.
let log = () => {};
function setLogger(fn) {
  log = typeof fn === 'function' ? fn : () => {};
}
const refusalsLogged = new Set();
function logRefusal(host, reason) {
  const key = `${host}\n${reason}`;
  if (refusalsLogged.has(key)) return;
  refusalsLogged.add(key);
  log(`[images] ${host} ${reason}; its pictures are asked again on a later load`);
}

/*
  'ok' once the file is on disk, 'missing' for a 404 (remembered), 'failed' for anything worth asking
  again later: no connection, a host in its cooldown, another status, a body that is no picture.
*/
async function fetchImage(url, iconPath, fetchImpl = nodeFetch) {
  const missPath = `${iconPath}.missing`;
  if (!url || typeof fetchImpl !== 'function' || fs.existsSync(missPath)) return 'missing';
  const host = new URL(url).host;
  if (!downUntilByFetch.has(fetchImpl)) downUntilByFetch.set(fetchImpl, new Map());
  const hostDownUntil = downUntilByFetch.get(fetchImpl);
  const markHostDown = () => hostDownUntil.set(host, Date.now() + HOST_COOLDOWN_MS);
  if ((hostDownUntil.get(host) || 0) > Date.now()) return 'failed';
  let resp;
  try {
    resp = await fetchImpl(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (err) {
    // Requests already in flight fail together: only the first opens the cooldown and says why.
    const alreadyDown = (hostDownUntil.get(host) || 0) > Date.now();
    markHostDown();
    if (!alreadyDown) log(`[images] ${host} unreachable (${(err && (err.name || err.code)) || 'Error'}: ${(err && err.message) || err}); left alone for ${HOST_COOLDOWN_MS / 60000} min`);
    return 'failed';
  }
  if (REMEMBERED_STATUSES.has(resp.status)) {
    await fsp.writeFile(missPath, '').catch(() => {});
    return 'missing';
  }
  if (!resp.ok) {
    logRefusal(host, `answered ${resp.status}`);
    markHostDown();
    return 'failed';
  }
  const buf = Buffer.from(await resp.arrayBuffer());
  if (!isImage(buf)) {
    logRefusal(host, 'answered something that is not a picture');
    markHostDown();
    return 'failed';
  }
  // Written aside then moved in: a torn file would otherwise pass the existsSync check forever.
  const tmpPath = `${iconPath}.${process.pid}.tmp`;
  try {
    await fsp.writeFile(tmpPath, buf);
    await fsp.rename(tmpPath, iconPath);
    return 'ok';
  } catch {
    await fsp.rm(tmpPath, { force: true }).catch(() => {});
    return 'failed';
  }
}

async function downloadImage(url, iconPath, fetchImpl = nodeFetch) {
  return (await fetchImage(url, iconPath, fetchImpl)) === 'ok';
}

function downloadXboxLiveIcon(titleId, imageId, iconPath, fetchImpl = nodeFetch) {
  return downloadImage(xboxLiveIconUrl(titleId, imageId), iconPath, fetchImpl);
}

// Sets icon/icongray on each { entry, imageId } row whose picture is cached or could be fetched, and
// answers how many are still owed (a download worth trying again later).
async function fillMissingIcons(titleId, iconDir, rows, fetchImpl = nodeFetch) {
  const queue = rows.slice();
  let owed = 0;
  const worker = async () => {
    while (queue.length) {
      const row = queue.shift();
      const iconPath = path.join(iconDir, `${row.imageId}.png`);
      const status = fs.existsSync(iconPath) ? 'ok' : await fetchImage(xboxLiveIconUrl(titleId, row.imageId), iconPath, fetchImpl);
      if (status === 'ok') row.entry.icon = row.entry.icongray = 'file:///' + iconPath.replace(/\\/g, '/');
      else if (status === 'failed') owed += 1;
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, worker));
  return owed;
}

module.exports = { xboxLiveIconUrl, marketplaceArtUrl, fetchImage, downloadImage, downloadXboxLiveIcon, fillMissingIcons, nodeFetch, setLogger };
