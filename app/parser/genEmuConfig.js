'use strict';

// GBE Fork "generate_emu_config" integration, the Advanced steam_settings path. Shells out to the
// cached alex47exe/gse_fork_tools generator; anonymous by default, an optional Steam login (env vars;
// the password is never persisted, the tool keeps a refresh token) pulls private data. 2FA prompts
// forward to onPrompt. Linux runs the same release's own Linux build.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { lazyRequire } = require('../util/lazyRequire.js');
const { readText } = require('../util/fsProbe.js');
const { sevenZipBin, ensureExecutable } = require('../util/unpacked.js');
const { unwrapTarball } = require('../util/tarball.js');
const { firstUnsafeEntry } = require('../util/archiveEntry.js');
const { youngerThan } = require('../util/cacheFreshness.js');
const request = lazyRequire('request-zero');

const RELEASE_API = 'https://api.github.com/repos/alex47exe/gse_fork_tools/releases/latest';
const RELEASES_PAGE = 'https://github.com/alex47exe/gse_fork_tools/releases';
const RECHECK_TTL_MS = 7 * 24 * 60 * 60 * 1000;
// Steam's plain TCP servers stopped answering in December 2026; this release (2026_12_26) is the first to
// sign in over WebSocket, so a check made before it is out of date whatever its age.
const WEBSOCKET_RELEASE_AT = Date.UTC(2026, 11, 26, 4, 16);
const USER_AGENT = 'Achievement-Watcher';
// How long the download may stay silent before it is tried again.
const DOWNLOAD_TIMEOUT_MS = 30000;

const noopLog = { log() {}, error() {} };

const IS_WINDOWS = process.platform === 'win32';
const TOOL_NAME = IS_WINDOWS ? 'generate_emu_config.exe' : 'generate_emu_config';
const REFRESH_TOKENS = 'refresh_tokens.json';
// Present in a release folder until its extraction ends: one cut short can hold the exe without its libraries.
const EXTRACTING = '.extracting';


function isInsideDir(parentDir, candidate) {
  const rel = path.relative(parentDir, candidate);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
}

// The only executable AW will run is the one it extracted itself: both folder and candidate are
// resolved through realpath, and the result must sit inside that folder, or a planted link could
// point spawn() anywhere on disk.
function resolveToolExe(exePath, runtimeDir) {
  const exe = String(exePath || '').trim();
  const root = String(runtimeDir || '').trim();
  if (!exe || !root) throw new Error('generate_emu_config: an executable and its runtime folder are required');
  let realExe;
  let realRoot;
  try {
    realExe = fs.realpathSync(path.resolve(exe));
    realRoot = fs.realpathSync(path.resolve(root));
  } catch (e) {
    throw new Error(`${TOOL_NAME} is unavailable: ${exe} (${e.message || e})`, { cause: e });
  }
  if (path.basename(realExe).toLowerCase() !== TOOL_NAME) throw new Error(`${TOOL_NAME} has an unexpected name`);
  if (!isInsideDir(realRoot, realExe)) throw new Error(`${TOOL_NAME} resolves outside its cached runtime`);
  if (!fs.statSync(realExe).isFile()) throw new Error(`${TOOL_NAME} is not a file`);
  return realExe;
}

function findExe(dir) {
  if (!dir || !fs.existsSync(dir)) return null;
  const accept = (candidate) => {
    try {
      return resolveToolExe(candidate, dir);
    } catch {
      return null;
    }
  };
  const direct = accept(path.join(dir, TOOL_NAME));
  if (direct) return direct;
  let all;
  try {
    all = fs.readdirSync(dir, { recursive: true });
  } catch {
    return null;
  }
  for (const rel of all) {
    if (path.basename(String(rel)).toLowerCase() !== TOOL_NAME) continue;
    const hit = accept(path.join(dir, rel));
    if (hit) return hit;
  }
  return null;
}

function cachedTool(cacheDir, tag) {
  if (!tag || fs.existsSync(path.join(cacheDir, tag, EXTRACTING))) return null;
  const exe = findExe(path.join(cacheDir, tag));
  return exe && !isForeignArm(exe) ? { tag, exe, dir: path.dirname(exe) } : null;
}

// The newest release folder that can still run, for when the wanted one cannot be downloaded.
function newestCachedTool(cacheDir) {
  const tags = fs.readdirSync(cacheDir, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
  for (const tag of tags.sort().reverse()) {
    const tool = cachedTool(cacheDir, tag);
    if (tool) return tool;
  }
  return null;
}

const PE_ARM64 = 0xaa64;
const ELF_ARM64 = 183;

// An ARM64 build on another processor: it is there, and it can never start.
function isForeignArm(exe, arch = process.arch) {
  if (arch === 'arm64') return false;
  const head = Buffer.alloc(4096);
  try {
    const fd = fs.openSync(exe, 'r');
    try {
      fs.readSync(fd, head, 0, head.length, 0);
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return false;
  }
  if (head.readUInt32BE(0) === 0x7f454c46) return head.readUInt16LE(18) === ELF_ARM64;
  const pe = head.readUInt32LE(0x3c);
  return head.readUInt16LE(0) === 0x5a4d && pe < head.length - 6 && head.readUInt32LE(pe) === 0x4550 && head.readUInt16LE(pe + 4) === PE_ARM64;
}

/*
  The archive this machine runs. Since 2026_12_26 a release has one per system and processor
  (generate_emu_config-win-arm64.zip, -win-x64.zip, -win-x86.zip); before, one per system.
*/
function pickAsset(released, { windows = IS_WINDOWS, arch = process.arch } = {}) {
  const system = windows ? /(^|[^a-z])win/i : /linux/i;
  const archive = windows ? /\.(7z|zip)$/i : /\.tar\.bz2$/i;
  const archOf = (name) => (/arm64|aarch64/i.test(name) ? 'arm64' : /x64|x86_64|amd64/i.test(name) ? 'x64' : /x86|ia32|i[36]86/i.test(name) ? 'ia32' : null);
  const wanted = [arch, null, ...(windows && arch !== 'ia32' ? ['x64', 'ia32'] : [])];
  const candidates = (released || []).filter((asset) => archive.test(asset.name) && system.test(asset.name));
  for (const kind of wanted) {
    const found = candidates.find((asset) => archOf(asset.name) === kind);
    if (found) return found;
  }
  return null;
}

async function downloadAndCache(cacheDir, tag, assetUrl) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-emucfg-dl-'));
  try {
    const dl = await request.download(assetUrl, tmpDir, { timeout: DOWNLOAD_TIMEOUT_MS });
    if (!dl || !dl.path) throw new Error('download produced no file');
    const Seven = require('node-7z');
    const sevenBin = sevenZipBin();
    const destDir = path.join(cacheDir, tag);
    const archive = await unwrapTarball(dl.path, path.join(tmpDir, 'tar'));

    // An executable is run out of this folder afterwards, so no entry may land outside it.
    const listed = await new Promise((resolve, reject) => {
      const entries = [];
      const stream = Seven.list(archive, { $bin: sevenBin });
      stream.on('data', (entry) => entries.push(entry));
      stream.on('end', () => resolve(entries));
      stream.on('error', reject);
    });
    const unsafe = firstUnsafeEntry(listed);
    if (unsafe) throw new Error(`unsafe path or link in the generate_emu_config archive: ${unsafe}`);

    fs.rmSync(destDir, { recursive: true, force: true });
    fs.mkdirSync(destDir, { recursive: true });
    fs.writeFileSync(path.join(destDir, EXTRACTING), '');
    await new Promise((resolve, reject) => {
      const stream = Seven.extractFull(archive, destDir, { $bin: sevenBin });
      stream.on('end', resolve);
      stream.on('error', reject);
    });
    const exe = findExe(destDir);
    if (!exe) throw new Error(`${TOOL_NAME} not found in the downloaded archive`);
    ensureExecutable(exe);
    fs.rmSync(path.join(destDir, EXTRACTING), { force: true });
    fs.writeFileSync(path.join(cacheDir, 'latest.txt'), tag);
    fs.writeFileSync(path.join(cacheDir, '.last-check'), String(Date.now()));
    return { tag, exe, dir: path.dirname(exe) };
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      /* best-effort */
    }
  }
}

/*
  The tool keeps a Steam sign-in as refresh_tokens.json beside itself, and every release is cached in
  its own folder: a newer release, or the one matched to a game's emulator, started with none and
  asked for the account again (#125). The newest saved sign-in is copied to the tool about to run.
*/
function adoptSavedSignIn(cacheDir, tool, log) {
  if (hasSavedSignIn(tool)) return;
  const saved = fs
    .readdirSync(cacheDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => cachedTool(cacheDir, entry.name))
    .filter((other) => other && other.dir !== tool.dir)
    .map((other) => path.join(other.dir, REFRESH_TOKENS))
    .map((file) => {
      try {
        const stat = fs.statSync(file);
        return stat.size > 2 ? { file, mtime: stat.mtimeMs } : null;
      } catch {
        return null;
      }
    })
    .filter(Boolean)
    .sort((left, right) => right.mtime - left.mtime)[0];
  if (!saved) return;
  try {
    fs.copyFileSync(saved.file, path.join(tool.dir, REFRESH_TOKENS));
    log.log(`[emucfg] reused the Steam sign-in saved in ${path.relative(cacheDir, saved.file)}`);
  } catch (err) {
    log.log(`[emucfg] could not reuse the saved Steam sign-in => ${err.message || err}`);
  }
}

// A refresh token from an earlier sign-in is enough on its own (-tok with no credentials).
function hasSavedSignIn(tool) {
  try {
    return fs.statSync(path.join(tool.dir, REFRESH_TOKENS)).size > 2;
  } catch {
    return false;
  }
}

// Ensure the generate_emu_config tool is available; returns { tag, exe, dir }. Network at most weekly.
async function ensureGenerateEmuConfig(options = {}) {
  const tool = await resolveTool(options);
  adoptSavedSignIn(options.cacheDir, tool, options.log || noopLog);
  return tool;
}

async function resolveTool({ cacheDir, force = false, preferredTag = null, log = noopLog } = {}) {
  if (!cacheDir) throw new Error('ensureGenerateEmuConfig: cacheDir is required');
  fs.mkdirSync(cacheDir, { recursive: true });

  const cachedTag = readText(path.join(cacheDir, 'latest.txt'));
  const lastCheck = parseInt(readText(path.join(cacheDir, '.last-check')), 10) || 0;
  const fresh = lastCheck > WEBSOCKET_RELEASE_AT && youngerThan(Date.now() - lastCheck, RECHECK_TTL_MS);
  const cached = cachedTool(cacheDir, cachedTag) || newestCachedTool(cacheDir);
  const compatibleCached = preferredTag ? cachedTool(cacheDir, preferredTag) : null;
  if (compatibleCached && !force) return compatibleCached;
  // Most emulator tags have no matching tools release and never will; remember which 404'd so every
  // fix doesn't pay for two dead GitHub round trips.
  const unmatchedFile = path.join(cacheDir, '.unmatched-tags');
  const unmatched = new Set(readText(unmatchedFile).split(/\r?\n/).filter(Boolean));
  const knownUnmatched = preferredTag ? unmatched.has(preferredTag) : false;
  if (cached && fresh && !force && (!preferredTag || knownUnmatched)) return cached;

  let release;
  if (preferredTag && !knownUnmatched) {
    try {
      release = await request.getJson(`https://api.github.com/repos/alex47exe/gse_fork_tools/releases/tags/${encodeURIComponent(preferredTag)}`, {
        headers: { 'User-Agent': USER_AGENT },
        timeout: 30000,
      });
    } catch (e) {
      log.log(`[emucfg] no tools release matching emulator ${preferredTag}; falling back to latest (${e.message || e})`);
      try {
        // An outage or a rate limit says nothing about the release.
        if (Number(e.code) === 404) {
          unmatched.add(preferredTag);
          fs.writeFileSync(unmatchedFile, [...unmatched].join('\n'));
        }
      } catch {
        /* marker only - a failed write just means the lookup is retried next time */
      }
    }
  }
  try {
    if (!release) release = await request.getJson(RELEASE_API, { headers: { 'User-Agent': USER_AGENT }, timeout: 30000 });
  } catch (e) {
    if (cached) {
      log.log(`[emucfg] GitHub unreachable (${e.message || e}); using cached ${cached.tag}`);
      return cached;
    }
    throw new Error(`Could not reach GitHub to fetch generate_emu_config: ${e.message || e}`, { cause: e });
  }
  const tag = release && release.tag_name ? release.tag_name : null;
  if (!tag) {
    if (cached) return cached;
    throw new Error('GitHub returned no generate_emu_config release tag');
  }
  const haveThis = cachedTool(cacheDir, tag);
  if (haveThis) {
    try {
      fs.writeFileSync(path.join(cacheDir, 'latest.txt'), tag);
      fs.writeFileSync(path.join(cacheDir, '.last-check'), String(Date.now()));
    } catch {
      /* marker only */
    }
    return haveThis;
  }
  const released = (release && Array.isArray(release.assets) ? release.assets : []).filter(
    (a) => a && typeof a.browser_download_url === 'string' && typeof a.name === 'string'
  );
  const asset = pickAsset(released);
  if (!asset) {
    if (cached) return cached;
    throw new Error(`No build for this system in the latest gse_fork_tools release. Check ${RELEASES_PAGE}`);
  }
  log.log(`[emucfg] downloading generate_emu_config ${tag} (${asset.name})${preferredTag === tag ? ' matched to emulator build' : ''}`);
  try {
    return await downloadAndCache(cacheDir, tag, asset.browser_download_url);
  } catch (e) {
    if (!cached) throw new Error(`Could not download generate_emu_config from GitHub: ${e.message || e}`, { cause: e });
    log.log(`[emucfg] could not download ${tag} (${e.message || e}); using cached ${cached.tag}`);
    try {
      fs.writeFileSync(path.join(cacheDir, '.last-check'), String(Date.now()));
    } catch {
      /* marker only */
    }
    return cached;
  }
}

// Older builds wrote to <cwd>/output/<name-appid>; current GSE tools write beside the executable
// under <tool>/_OUTPUT/<appid>. Both layouts are supported.
function collectGeneratedSteamSettings(baseDir) {
  const hits = [];
  if (!baseDir) return hits;
  for (const folder of ['output', '_OUTPUT']) {
    const outRoot = path.join(baseDir, folder);
    if (!fs.existsSync(outRoot)) continue;
    for (const entry of fs.readdirSync(outRoot, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const ss = path.join(outRoot, entry.name, 'steam_settings');
      if (fs.existsSync(ss)) hits.push(ss);
    }
  }
  return hits;
}

/*
  Beside steam_settings the tool leaves its own copy of the emulator: both DLLs, their .7z archives,
  steam_misc and helper exes, about 55 MB per game. Only steam_settings is ever read back (merged into
  the game, and by the progress-counter fallbacks), so the rest goes once a run is over.
*/
const KEPT_OUTPUT = 'steam_settings';
// An output folder changed this recently may belong to a run still writing it.
const OUTPUT_SETTLE_MS = 60 * 60 * 1000;

function pruneOutputDir(outputDir) {
  let removed = 0;
  for (const entry of fs.readdirSync(outputDir)) {
    if (entry === KEPT_OUTPUT) continue;
    fs.rmSync(path.join(outputDir, entry), { recursive: true, force: true });
    removed++;
  }
  return removed;
}

// When the tool last added a file under one of `dirs`, 0 when it has not yet.
function lastWriteIn(dirs) {
  let last = 0;
  const visit = (dir) => {
    try {
      last = Math.max(last, fs.statSync(dir).mtimeMs);
    } catch {
      return; // not there yet
    }
    for (const sub of subDirs(dir)) visit(sub);
  };
  dirs.forEach(visit);
  return last;
}

function subDirs(dir) {
  try {
    return fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => path.join(dir, entry.name));
  } catch {
    return [];
  }
}

// The same cleanup for outputs an earlier version left behind: <cacheDir>/<tag>/<tool>/_OUTPUT/<appid>.
function pruneGeneratedOutputs(cacheDir, now = Date.now()) {
  let pruned = 0;
  for (const tag of subDirs(cacheDir)) {
    for (const tool of subDirs(tag)) {
      for (const output of subDirs(path.join(tool, '_OUTPUT'))) {
        try {
          if (!fs.existsSync(path.join(output, KEPT_OUTPUT))) continue;
          if (now - fs.statSync(output).mtimeMs < OUTPUT_SETTLE_MS) continue;
          if (pruneOutputDir(output) > 0) pruned++;
        } catch {
          /* a folder that cannot be cleaned now is cleaned on a later start */
        }
      }
    }
  }
  return pruned;
}

// Only this game's folder, <appid> or the older <name>-<appid>: the tool keeps every earlier game's
// folder beside it, so any other match would merge the wrong game's achievements.
function findGeneratedSteamSettingsForAppid(appid, ...baseDirs) {
  const id = String(parseInt(appid, 10));
  const olderLayout = new RegExp(`(^|\\D)${id}$`);
  const hits = baseDirs.filter(Boolean).flatMap((baseDir) => collectGeneratedSteamSettings(baseDir));
  const folder = (ss) => path.basename(path.dirname(ss));
  return hits.find((ss) => folder(ss) === id) || hits.find((ss) => olderLayout.test(folder(ss))) || null;
}

// The switches the tool actually accepts. An invented switch isn't ignored: it prints an error and
// exits before doing any work. Deliberately omitted: -name (lookup is by appid), -rel_out/-rel_raw
// (collectGeneratedSteamSettings reads the default output path), -acw (multiplies downloads; AW has its own schema).
function toolArgsFor(id, login) {
  // Steam gives an anonymous account no achievement data, and the tool asks two hundred owners in turn
  // before it gives up: that run skips them, AW having its own schema.
  return [...(login ? ['-tok'] : ['-anon', '-skip_ach']), '-clr', '-skip_con', '-skip_inv', '-skip_cld', String(id)];
}

// Steam answers a refused sign-in with an empty response, and the tool dies on it with this traceback.
const SIGN_IN_REFUSED = /KeyError\('client_id'\), \{'response': \{\}\}/;

// Run generate_emu_config for one appid, returning { steamSettings, workDir, output }. Anonymous
// unless login is given; onPrompt forwards interactive prompts (Steam Guard 2FA). Two separate
// timeouts: idleTimeout catches a run that said nothing at all, timeout caps one that is slow but
// working (hundreds of icons retried across CDNs) - a single cap would misfire on one or the other.
async function generateOnce({ tool, appid, login = null, onPrompt, timeout = 900000, idleTimeout = 90000, log = noopLog } = {}) {
  if (!tool || !tool.exe) throw new Error('generate_emu_config is not available');
  const id = parseInt(appid, 10);
  if (!Number.isInteger(id) || id <= 0) throw new Error('generate: a valid numeric appid is required');

  const toolDir = tool.dir || path.dirname(tool.exe);
  // Re-check at the point of use: the cached tool object outlives the download that produced it.
  const exePath = resolveToolExe(tool.exe, toolDir);

  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-emucfg-run-'));
  const outputDirs = [toolDir, workDir].flatMap((base) => ['_OUTPUT', 'output'].map((folder) => path.join(base, folder, String(id))));
  const cleanOutputs = () => {
    // Current GSE builds reuse _OUTPUT/<appid>; remove the previous result so success is never
    // attributed to stale files from an earlier run.
    for (const dir of outputDirs) {
      try {
        fs.rmSync(dir, { recursive: true, force: true });
      } catch {
        /* best-effort cache cleanup */
      }
    }
  };

  const env = { ...process.env };
  if (login && login.username) env.GSE_CFG_USERNAME = login.username;
  if (login && login.password) env.GSE_CFG_PASSWORD = login.password;

  // child.kill() only reaches the PyInstaller bootstrapper; the real Python process keeps the Steam
  // connection alive, so the whole tree must go down for a timeout to actually end the run.
  const killTree = (child) => {
    try {
      if (process.platform === 'win32' && child.pid) spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true });
      else child.kill();
    } catch {
      /* the process may already be gone */
    }
  };

  const run = (args) => new Promise((resolve, reject) => {
    cleanOutputs();
    const toolArgs = Array.isArray(tool.args) ? tool.args : [];
    log.log(`[emucfg] ${login ? 'signed-in' : 'anonymous'} run for ${id}: ${args.join(' ')}`);
    const child = spawn(exePath, [...toolArgs, ...args], { cwd: workDir, env, windowsHide: true, shell: false });
    // Unattended runs (no onPrompt) must never block on interactive input: close stdin right away so
    // a prompting tool gets EOF and fails fast. Interactive callers pass onPrompt and keep stdin open.
    if (!onPrompt) {
      try { child.stdin.end(); } catch { /* stdin may already be closed */ }
    }
    let buf = '';
    let out = '';
    let lastPrompt = '';
    let promptChain = Promise.resolve();
    let awaitingAnswer = 0;
    let settled = false;

    const fail = (message) => {
      if (settled) return;
      settled = true;
      clearTimeout(hardTimer);
      clearTimeout(idleTimer);
      killTree(child);
      reject(new Error(message));
    };
    const hardTimer = setTimeout(() => fail(`generate_emu_config timed out after ${Math.round(timeout / 1000)}s`), timeout);
    let idleTimer = null;
    const armIdle = () => {
      clearTimeout(idleTimer);
      // A question the user hasn't answered yet isn't the tool being stuck; the clock restarts once
      // the answer is written back.
      if (!idleTimeout || awaitingAnswer > 0) return;
      idleTimer = setTimeout(() => {
        // Python keeps what it prints to a pipe until it has a few KB of it: files still being written say it works.
        if (Date.now() - lastWriteIn(outputDirs) < idleTimeout) armIdle();
        else fail(`generate_emu_config produced no output for ${Math.round(idleTimeout / 1000)}s (stuck signing in to Steam?)`);
      }, idleTimeout);
    };
    armIdle();

    // Forward interactive prompts (e.g. Steam Guard code) to the caller: a "prompt" is a trailing
    // line with no newline that asks for input (ends with ':' or mentions a code/user).
    const maybePrompt = () => {
      if (!onPrompt || !buf) return;
      const tail = buf.split(/\r?\n/).pop().replace(/\x1b\[[0-9;]*m/g, '').trim();
      if (!tail || tail === lastPrompt) return;
      const asksForInput = /[:?]\s*$/.test(tail) && /(code|guard|two.?factor|2fa|captcha|password|username|account|select|try again)/i.test(tail);
      if (!asksForInput) return;
      lastPrompt = tail;
      buf = '';
      awaitingAnswer += 1;
      armIdle();
      promptChain = promptChain.then(async () => {
        try {
          const answer = await onPrompt(tail);
          if (answer != null && child.stdin.writable) child.stdin.write(`${answer}\n`);
          else child.stdin.end();
          lastPrompt = ''; // allow the same question again after an invalid/expired Steam Guard code
        } catch {
          child.stdin.end();
        } finally {
          awaitingAnswer -= 1;
          armIdle();
        }
      });
    };

    const consume = (d, isError = false) => {
      const s = d.toString();
      out += s;
      buf += s;
      armIdle();
      log.log(`[emucfg${isError ? ':err' : ''}] ${s.trim()}`);
      maybePrompt();
    };
    child.stdout.on('data', (d) => consume(d));
    child.stderr.on('data', (d) => consume(d, true));
    child.on('error', (e) => {
      if (settled) return;
      settled = true;
      clearTimeout(hardTimer);
      clearTimeout(idleTimer);
      reject(e);
    });
    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(hardTimer);
      clearTimeout(idleTimer);
      if (code === 0) resolve(out);
      // The full output is already in the log; this one is read by the user.
      else if (SIGN_IN_REFUSED.test(out)) reject(new Error('Steam refused the sign-in. Check the account name (not the email address) and the password; after several tries, wait a while before the next one.'));
      else reject(new Error(`generate_emu_config exited with code ${code}${out.trim() ? `: ${out.trim().slice(-1000)}` : ''}`));
    });
  });

  let output;
  try {
    output = await run(toolArgsFor(id, login));
  } catch (err) {
    // The caller only gets a workDir to clean up from a run that succeeded: a failed or timed-out
    // one left an empty folder in %TEMP% each time (81 of them over four days on one machine). The
    // killed tool still holds it as its working folder for a moment, hence the retries.
    await fs.promises.rm(workDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }).catch(() => {});
    throw err;
  }

  const steamSettings = findGeneratedSteamSettingsForAppid(id, toolDir, workDir);
  if (!steamSettings) {
    try {
      fs.rmSync(workDir, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
    throw new Error('generate_emu_config produced no steam_settings (login/2FA failed or appid invalid)');
  }
  try {
    pruneOutputDir(path.dirname(steamSettings));
  } catch (err) {
    log.log(`[emucfg] could not trim the output of ${id} => ${err.message || err}`);
  }
  return { steamSettings, workDir, output };
}

// Two runs for one game share <tool>/_OUTPUT/<appid>, and each wipes it on start, so a second run
// (a repair while the scan generates the same game) waits for the first instead of erasing its result.
const runsByGame = new Map();
function generate(options = {}) {
  const key = String(parseInt(options.appid, 10));
  const queued = (runsByGame.get(key) || Promise.resolve()).then(() => generateOnce(options));
  const settled = queued.then(() => {}, () => {});
  runsByGame.set(key, settled);
  settled.then(() => {
    if (runsByGame.get(key) === settled) runsByGame.delete(key);
  });
  return queued;
}

function readJsonSafe(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function hasGeneratedProgressSchema(file) {
  const data = readJsonSafe(file);
  return Array.isArray(data) && data.some((item) => item && item.progress && item.progress.value && item.progress.value.operand1);
}

function progressStatNames(file) {
  const data = readJsonSafe(file);
  const names = new Set();
  if (!Array.isArray(data)) return names;
  for (const item of data) {
    const operand = item && item.progress && item.progress.value && item.progress.value.operand1;
    if (operand) names.add(String(operand));
  }
  return names;
}

function statNames(file) {
  const data = readJsonSafe(file);
  const names = new Set();
  if (!Array.isArray(data)) return names;
  for (const item of data) if (item && item.name) names.add(String(item.name));
  return names;
}

function shouldOverwriteGeneratedFile(src, dest) {
  const name = path.basename(src).toLowerCase();
  if (!fs.existsSync(dest)) return true;
  if (name === 'achievements.json') return hasGeneratedProgressSchema(src) && !hasGeneratedProgressSchema(dest);
  if (name === 'stats.json') {
    const required = progressStatNames(path.join(path.dirname(src), 'achievements.json'));
    if (required.size === 0) return false;
    const current = statNames(dest);
    for (const stat of required) if (!current.has(stat)) return true;
  }
  return false;
}

// Copy a generated steam_settings into a game's steam_settings. Keep user identity/config files by
// default, but prefer generate_emu_config's richer schema when it has Steam's real progress-to-stat mapping.
function mergeIntoGame(srcSteamSettings, destSteamSettings, { overwrite = false } = {}) {
  if (!fs.existsSync(srcSteamSettings)) return [];
  fs.mkdirSync(destSteamSettings, { recursive: true });
  const keep = new Set(['configs.user.ini', 'configs.main.ini', 'configs.overlay.ini']);
  const added = [];
  const walk = (relDir) => {
    const from = path.join(srcSteamSettings, relDir);
    for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
      const rel = path.join(relDir, entry.name);
      if (entry.isDirectory()) {
        walk(rel);
      } else {
        const dest = path.join(destSteamSettings, rel);
        const src = path.join(srcSteamSettings, rel);
        if (!overwrite && keep.has(entry.name.toLowerCase())) continue;
        if (!overwrite && fs.existsSync(dest) && !shouldOverwriteGeneratedFile(src, dest)) continue;
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.copyFileSync(src, dest);
        added.push(rel);
      }
    }
  };
  walk('');
  return added;
}

module.exports = { ensureGenerateEmuConfig, hasSavedSignIn, generate, mergeIntoGame, pruneGeneratedOutputs };
module.exports._internal = { resolveToolExe, isInsideDir, findExe, findGeneratedSteamSettingsForAppid, TOOL_NAME, pickAsset, isForeignArm };
