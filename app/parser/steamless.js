'use strict';

// Steam DRM (SteamStub) removal via atom0s/Steamless. Downloads/caches the CLI once, runs it on a
// game exe, and swaps in the unpacked exe (original kept as .bak). Clean exe is a no-op. Off Windows
// the .NET CLI runs under the system's Mono.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const { lazyRequire } = require('../util/lazyRequire.js');
const { readText } = require('../util/fsProbe.js');
const { sevenZipBin } = require('../util/unpacked.js');
const { firstUnsafeEntry } = require('../util/archiveEntry.js');
const { replaceFileSync, clearReadOnly } = require('../util/replaceFile.js');
const { readBuildStamp } = require('../util/pe.js');
const { youngerThan } = require('../util/cacheFreshness.js');
const request = lazyRequire('request-zero');

const RELEASE_API = 'https://api.github.com/repos/atom0s/Steamless/releases/latest';
const RELEASES_PAGE = 'https://github.com/atom0s/Steamless/releases';
const RECHECK_TTL_MS = 7 * 24 * 60 * 60 * 1000; // Steamless changes rarely - re-check weekly at most
const USER_AGENT = 'Achievement-Watcher';

const noopLog = { log() {}, error() {} };


// Find Steamless.CLI.exe inside a cached tag dir (it may sit at the root or one folder deep).
function findCli(dir) {
  if (!dir || !fs.existsSync(dir)) return null;
  const direct = path.join(dir, 'Steamless.CLI.exe');
  if (fs.existsSync(direct)) return direct;
  let all;
  try {
    all = fs.readdirSync(dir, { recursive: true });
  } catch {
    return null;
  }
  const hit = all.find((rel) => path.basename(String(rel)).toLowerCase() === 'steamless.cli.exe');
  return hit ? path.join(dir, hit) : null;
}

function cachedCli(cacheDir, tag) {
  if (!tag) return null;
  const cli = findCli(path.join(cacheDir, tag));
  return cli ? { tag, cli, dir: path.dirname(cli) } : null;
}

async function downloadAndCache(cacheDir, tag, assetUrl) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-steamless-'));
  try {
    const dl = await request.download(assetUrl, tmpDir);
    if (!dl || !dl.path) throw new Error('download produced no file');

    const Seven = require('node-7z');
    const sevenBin = sevenZipBin();
    const destDir = path.join(cacheDir, tag);

    // Steamless.CLI.exe is run out of this folder afterwards, so no entry may land outside it.
    const listed = await new Promise((resolve, reject) => {
      const entries = [];
      const stream = Seven.list(dl.path, { $bin: sevenBin });
      stream.on('data', (entry) => entries.push(entry));
      stream.on('end', () => resolve(entries));
      stream.on('error', reject);
    });
    const unsafe = firstUnsafeEntry(listed);
    if (unsafe) throw new Error(`unsafe path or link in the Steamless archive: ${unsafe}`);

    fs.rmSync(destDir, { recursive: true, force: true });
    fs.mkdirSync(destDir, { recursive: true });
    await new Promise((resolve, reject) => {
      const stream = Seven.extractFull(dl.path, destDir, { $bin: sevenBin });
      stream.on('end', resolve);
      stream.on('error', reject);
    });

    const cli = findCli(destDir);
    if (!cli) throw new Error('Steamless.CLI.exe not found in the downloaded archive');
    fs.writeFileSync(path.join(cacheDir, 'latest.txt'), tag);
    fs.writeFileSync(path.join(cacheDir, '.last-check'), String(Date.now()));
    return { tag, cli, dir: path.dirname(cli) };
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      /* best-effort cleanup */
    }
  }
}

// Ensure the Steamless CLI is available locally; returns { tag, cli, dir }. Network is hit at most
// once a week; otherwise the cached copy is reused.
async function ensureSteamless({ cacheDir, force = false, log = noopLog } = {}) {
  if (!cacheDir) throw new Error('ensureSteamless: cacheDir is required');
  fs.mkdirSync(cacheDir, { recursive: true });

  const cachedTag = readText(path.join(cacheDir, 'latest.txt'));
  const lastCheck = parseInt(readText(path.join(cacheDir, '.last-check')), 10) || 0;
  const fresh = youngerThan(Date.now() - lastCheck, RECHECK_TTL_MS);
  const cached = cachedCli(cacheDir, cachedTag);
  if (cached && fresh && !force) return cached;

  let release;
  try {
    release = await request.getJson(RELEASE_API, { headers: { 'User-Agent': USER_AGENT }, timeout: 30000 });
  } catch (e) {
    if (cached) {
      log.log(`[steamless] GitHub unreachable (${e.message || e}); using cached ${cachedTag}`);
      return cached;
    }
    throw new Error(`Could not reach GitHub to fetch Steamless: ${e.message || e}`, { cause: e });
  }

  const tag = release && release.tag_name ? release.tag_name : null;
  if (!tag) {
    if (cached) return cached;
    throw new Error('GitHub returned no Steamless release tag');
  }
  const haveThis = cachedCli(cacheDir, tag);
  if (haveThis) {
    try {
      fs.writeFileSync(path.join(cacheDir, 'latest.txt'), tag);
      fs.writeFileSync(path.join(cacheDir, '.last-check'), String(Date.now()));
    } catch {
      /* marker only */
    }
    return haveThis;
  }

  const assets = (release && Array.isArray(release.assets) ? release.assets : []).filter(
    (a) => a && typeof a.browser_download_url === 'string' && typeof a.name === 'string' && a.name.toLowerCase().endsWith('.zip')
  );
  const asset = assets.find((a) => a.name.toLowerCase().includes('steamless')) || assets[0];
  if (!asset) {
    if (cached) return cached;
    throw new Error(`No .zip asset in the latest Steamless release. Check ${RELEASES_PAGE}`);
  }
  log.log(`[steamless] downloading Steamless ${tag} (${asset.name})`);
  return downloadAndCache(cacheDir, tag, asset.browser_download_url);
}

// Mono finds Steamless.API and the unpackers in Plugins/ only through MONO_PATH.
function cliCommand(steamless, args, platform = process.platform) {
  if (platform === 'win32') return { file: steamless.cli, args, env: process.env };
  return { file: 'mono', args: [steamless.cli, ...args], env: { ...process.env, MONO_PATH: path.join(steamless.dir, 'Plugins') } };
}

function runCli(steamless, args, timeout = 120000) {
  const command = cliCommand(steamless, args);
  return new Promise((resolve, reject) => {
    execFile(command.file, command.args, { cwd: steamless.dir, env: command.env, timeout, windowsHide: true }, (error, stdout, stderr) => {
      if (error && error.code === 'ENOENT' && command.file === 'mono') {
        const missing = new Error('Steamless needs Mono on Linux: install the Mono package of your distribution (mono-complete on Debian and Ubuntu), then try again.');
        missing.code = 'MONO_MISSING';
        return reject(missing);
      }
      resolve({ error, stdout: String(stdout || ''), stderr: String(stderr || '') });
    });
  });
}

// Strip SteamStub DRM from one exe. `stripped` is true only when a stub was unpacked and swapped in.
// `experimental` passes --realign for heavily-protected/repacked EXEs.
async function stripDrm({ steamless, exePath, experimental = false, log = noopLog } = {}) {
  if (!steamless || !steamless.cli) throw new Error('stripDrm: Steamless CLI is not available');
  if (!exePath || !fs.existsSync(exePath)) throw new Error(`stripDrm: exe not found: ${exePath}`);

  const unpacked = `${exePath}.unpacked.exe`;
  try {
    fs.rmSync(unpacked, { force: true }); // clear any stale output from a previous run
  } catch {
    /* ignore */
  }

  // --quiet trims the log spam; --keepbind preserves the .bind section (safest default - some games
  // misbehave without it). Steamless writes "<exe>.unpacked.exe" next to the input on success.
  const args = ['--quiet', '--keepbind'];
  if (experimental) args.push('--realign');
  args.push(exePath);
  const res = await runCli(steamless, args);

  if (!fs.existsSync(unpacked) || fs.statSync(unpacked).size === 0) {
    log.log(`[steamless] no SteamStub in ${path.basename(exePath)} (left untouched)`);
    return { stripped: false, exe: exePath, backup: null, reason: 'no-steamstub', output: res.stdout || res.stderr };
  }

  const backup = `${exePath}.steamstub.bak`;
  try {
    // The genuine protected exe is kept once per build: a game update brings another one.
    if (!fs.existsSync(backup) || readBuildStamp(backup) !== readBuildStamp(exePath)) {
      clearReadOnly(backup);
      fs.copyFileSync(exePath, backup);
    }
    replaceFileSync(unpacked, exePath); // whole or not at all, and a read-only exe too
  } catch (e) {
    return { stripped: false, exe: exePath, backup: fs.existsSync(backup) ? backup : null, reason: `swap-failed: ${e.message || e}`, output: res.stdout };
  }
  log.log(`[steamless] removed SteamStub from ${path.basename(exePath)} (original kept as .steamstub.bak)`);
  return { stripped: true, exe: exePath, backup, reason: 'unpacked', output: res.stdout };
}

module.exports = { ensureSteamless, stripDrm, cliCommand };
