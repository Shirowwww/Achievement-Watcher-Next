'use strict';

const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const test = require('node:test');
const yaml = require(path.join(__dirname, '..', '..', 'app', 'node_modules', 'js-yaml'));

test('packaged builds ask before downloading, then silently upgrade and restart', () => {
  const appRoot = path.join(__dirname, '..', '..', 'app');
  const builder = yaml.load(fs.readFileSync(path.join(appRoot, 'electron-builder.yml'), 'utf8'));
  assert.deepStrictEqual(builder.publish, {
    provider: 'github',
    owner: 'Shirowwww',
    repo: 'Achievement-Watcher-Next',
  });

  const init = fs.readFileSync(path.join(appRoot, 'electron', 'init.js'), 'utf8');
  assert.match(init, /autoUpdater\.autoDownload\s*=\s*false/);
  assert.match(init, /if \(app\.isPackaged\)/);
  assert.match(init, /(?:autoUpdater|getUpdater\(\)|applyUpdateChannel\(getUpdater\(\)\))\s*\.\s*checkForUpdates\(\)/);
  assert.match(init, /autoUpdater\.on\('update-available'/);
  assert.match(init, /autoUpdater\.downloadUpdate\(token\)/);
  assert.match(init, /autoUpdater\.on\('update-downloaded'/);
  // The install is no longer hard-coded to silent: it runs the installer's own progress window
  // unless the user asked for the windowless behaviour (see updateInstall.test.js).
  assert.match(init, /(?:autoUpdater|getUpdater\(\))\.quitAndInstall\(silent, true\)/);

  // The updater stays supervised while the app is resident: a failed check retries after a delay,
  // a successful one re-checks hourly, and errors surface in the tray instead of being silently
  // logged away. A check that fires while a prompt is open reschedules instead of dying.
  assert.match(init, /scheduleUpdateCheck\(8000\)/);
  assert.match(init, /UPDATE_RECHECK_MS/);
  // The failed-check delay comes from util/updateGate.js, not from a constant in init.js: a dead
  // UPDATE_RETRY_MS sat there for a while precisely because this line only looked for the name.
  assert.match(init, /scheduleUpdateCheck\(updateGate\.nextCheckDelayMs\(\{[^}]*failed: true/);
  assert.match(init, /tray\.displayBalloon/);
  assert.match(init, /updatePromptOpen/);
});

test('a sha512 checksum mismatch clears the update cache and retries the full download once, with a manual fallback', () => {
  const appRoot = path.join(__dirname, '..', '..', 'app');
  const init = fs.readFileSync(path.join(appRoot, 'electron', 'init.js'), 'utf8');

  // Differential downloads are back on: their base is rewritten by every install, a failed patch
  // falls back to a full download inside electron-updater, and the recovery below still clears
  // the cache when a full download mismatches.
  assert.doesNotMatch(init, /disableDifferentialDownload\s*=\s*true/);

  // A checksum-mismatch error is detected (by code or message) through the unit-tested
  // classifier in util/updateChecksum.js, not re-implemented or assumed from context.
  assert.match(init, /require\(path\.join\(__dirname, '\.\.\/util\/updateChecksum\.js'\)\)/);
  assert.match(init, /isChecksumMismatchError\(err\)/);

  // The recovery clears the whole updater cache dir via the officially exposed helper (never a
  // hand-rolled path); the actual clear+rm sequence lives in util/updateCacheClear.js, tested
  // against the real electron-updater cache class.
  assert.match(init, /async function clearUpdaterCacheDir\(/);
  assert.match(init, /(?:autoUpdater|getUpdater\(\))\.getOrCreateDownloadHelper\(\)/);
  assert.match(init, /require\(path\.join\(__dirname, '\.\.\/util\/updateCacheClear\.js'\)\)/);
  assert.match(init, /clearCacheDirForHelper\(helper/);

  const cacheClear = fs.readFileSync(path.join(appRoot, 'util', 'updateCacheClear.js'), 'utf8');
  assert.match(cacheClear, /helper\.clear\(\)/);
  assert.match(cacheClear, /fs\.promises\.rm\(cacheDir/);

  // The 'error' listener drives exactly one retry (download, not a fresh check, so no extra
  // dialog reappears) guarded by an in-flight flag, and re-notifies if that retry also fails.
  assert.match(init, /checksumRetryInFlight/);
  assert.match(init, /autoUpdater\.on\('error'/);
  assert.match(init, /async function notifyChecksumRecoveryFailed\(/);
  // The release page comes from the central link registry, not from a literal in the updater.
  assert.match(init, /shell\.openExternal\(links\.releases\)/);
  assert.match(init, /require\('\.\.\/util\/links\.js'\)/);
  const links = require(path.join(appRoot, 'util', 'links.js'));
  assert.equal(links.releases, 'https://github.com/Shirowwww/Achievement-Watcher-Next/releases');

  // A manual "Clear update cache" action exists for Settings > Advanced and refuses to run
  // while a download is in flight, so it can never race the automatic recovery.
  assert.match(init, /ipcMain\.handle\('clear-update-cache'/);
  assert.match(init, /if \(updateDownloading \|\| checksumRetryInFlight\) return \{ ok: false, error: 'download-in-progress' \}/);

  // getOrCreateDownloadHelper() reads app-update.yml (packaged) or dev-app-update.yml
  // (unpackaged) from the app root; without the dev file every dev-mode call fails.
  assert.ok(fs.existsSync(path.join(appRoot, 'dev-app-update.yml')), 'dev-app-update.yml must exist for dev-mode testing');
  const devConfig = yaml.load(fs.readFileSync(path.join(appRoot, 'dev-app-update.yml'), 'utf8'));
  assert.equal(devConfig.updaterCacheDirName, 'achievement-watcher-updater');
  assert.equal(devConfig.owner, 'Shirowwww');
  assert.equal(devConfig.repo, 'Achievement-Watcher-Next');

  const builder = yaml.load(fs.readFileSync(path.join(appRoot, 'electron-builder.yml'), 'utf8'));
  assert.ok(builder.files.includes('!dev-app-update.yml'), 'the dev-only config must not ship in packaged builds');

  // The dev config exists to mirror the generated app-update.yml. If the two ever name different
  // repositories, dev testing validates an update route that shipped builds do not take.
  assert.equal(devConfig.owner, builder.publish.owner, 'dev-app-update.yml owner must match the publish target');
  assert.equal(devConfig.repo, builder.publish.repo, 'dev-app-update.yml repo must match the publish target');

  // The clear action also sweeps the re-fetchable app caches (Steam/Ubisoft schema, icon and
  // downloaded emulator-tool caches), through the same explicit, unit-tested allowlist -
  // never a blanket folder wipe that could catch an irreplaceable file by accident.
  assert.match(init, /require\(path\.join\(__dirname, '\.\.\/util\/clearableCaches\.js'\)\)/);
  assert.match(init, /clearSafeCaches\(userData\)/);
});

test('the update cache drops an installer it has already installed, once per run and never at boot', () => {
  const appRoot = path.join(__dirname, '..', '..', 'app');
  const init = fs.readFileSync(path.join(appRoot, 'electron', 'init.js'), 'utf8');
  assert.match(init, /require\(path\.join\(__dirname, '\.\.\/util\/updateCacheHousekeeping\.js'\)\)/);
  assert.match(init, /pruneInstalledPendingUpdate\(helper\.cacheDirForPendingUpdate, app\.getVersion\(\)\)/);
  // Chained in front of the scheduled check, so electron-updater is only loaded where it already was.
  assert.match(init, /pruneInstalledPendingUpdateOnce\(\)\s*\.then\(\(\) => checkForUpdates\(\)\)/);
});

test('the portable build checks the release feed and offers the release page, never the installer', () => {
  const appRoot = path.join(__dirname, '..', '..', 'app');
  const init = fs.readFileSync(path.join(appRoot, 'electron', 'init.js'), 'utf8');
  const builder = fs.readFileSync(path.join(appRoot, 'electron-builder.yml'), 'utf8');
  // The feed it points at must be the one the installer publishes to.
  const owner = /publish:[\s\S]*?owner: (\S+)[\s\S]*?repo: (\S+)/.exec(builder);
  assert.ok(owner, 'electron-builder.yml publishes to GitHub');
  assert.ok(
    init.includes(`autoUpdater.setFeedURL({ provider: 'custom', updateProvider: ChannelGitHubProvider, owner: '${owner[1]}', repo: '${owner[2]}' })`),
    'the feed, portable copy included, names the repository the installer publishes to'
  );
  const handler = init.slice(init.indexOf("autoUpdater.on('update-available'"));
  const portableBranch = handler.indexOf('if (isPortableBuild)');
  assert.ok(portableBranch > 0 && portableBranch < handler.indexOf('startUpdateDownload('), 'the portable branch returns before any download');
  const offer = init.slice(init.indexOf('async function offerPortableUpdate('));
  const body = offer.slice(0, offer.indexOf('\n  }\n'));
  assert.doesNotMatch(body, /downloadUpdate|quitAndInstall|startUpdateDownload/);
  assert.match(body, /openReleasePage\(version\)/);
  assert.match(init, /function openReleasePage\(version\) \{\s+const page = version \? links\.releaseTag\(version\)/, 'the release page is the tag of the offered version');
  assert.match(body, /postponeUpdate\(version\)/, 'opening the page must not let the hourly check ask again at once');
});

test('automatic updates download without asking, install silently and leave a note for the next start', () => {
  const appRoot = path.join(__dirname, '..', '..', 'app');
  const init = fs.readFileSync(path.join(appRoot, 'electron', 'init.js'), 'utf8');
  // The option skips the question but not the game hold: the accepted-by-user flag stays false.
  assert.match(
    init,
    /if \(updateGate\.autoInstallEnabled\(configJS && configJS\.general, \{ offered: info\.version, currentVersion: app\.getVersion\(\) \}\)\) \{[\s\S]{0,300}updateAcceptedByUser = false;\s*autoInstallInFlight = true;/
  );
  // After the portable branch, so a portable copy never downloads an installer.
  const handler = init.slice(init.indexOf("autoUpdater.on('update-available'"));
  assert.ok(handler.indexOf('if (isPortableBuild)') < handler.indexOf('updateGate.autoInstallEnabled('));
  assert.match(init, /const silent = automatic \|\| /);
  assert.match(init, /updateGate\.autoInstallPatch\(info\.version, \{ hidden \}\)/);
  // The note is read once at start, before the window opens.
  assert.match(init, /const autoInstalled = await takeAutoInstallNote\(\);\s*if \(autoInstalled\.startHidden\) startupArgs\.hidden = true;/);
  assert.match(init, /if \(autoInstalled\.installed\) announceAutoInstall\(autoInstalled\.installed\);/);
  // The update window's checkbox answers "install" and sets the option the way it stands.
  assert.match(init, /case 'install-auto':\s*if \(settleUpdatePrompt\('install'\)\) setAutoInstall\(id === 'install-auto'\);/);
});
