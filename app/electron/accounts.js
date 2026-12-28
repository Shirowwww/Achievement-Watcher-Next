'use strict';

/*
  Connecting an account: the Epic, Steam and Xbox sign-in windows, the status and disconnect
  handlers behind them, and the two questions the Steam client answers about itself. Every one of
  them is an ipcMain handler and nothing else in the main process calls into this file.

  Each of these opens a real browser window on someone else's sign-in page, so the modules that hold
  the tokens are required inside the handlers rather than at load: an install that never connects an
  account never reads them. `configJS` and the main window change while the app runs and arrive as
  getters; the rest is fixed for the life of the process.
*/

const { app, ipcMain, BrowserWindow, session } = require('electron');
const path = require('path');
// Its handlers register with this file's; its auth modules load only when one runs.
const ubisoftAccount = require('./ubisoftAccount.js');
const gogAccount = require('./gogAccount.js');
const { loadSignInPage } = require('./signInWindow.js');

let userData = '';
let debug = null;
let t = null;
let appSecret = () => '';
let getConfig = () => null;
let getMainWindow = () => null;

// Reads as `MainWin` did in init.js: a parent for the sign-in window, or undefined when the app is
// running as a tray daemon with no window open.
function parentWindow() {
  const win = getMainWindow();
  return win && !win.isDestroyed() ? win : undefined;
}

// Called once from init.js. The handlers below are registered when this file is required and read
// the bindings above through their closure, so they always see what init.js holds now.
function register(context) {
  ({ userData, debug, t, appSecret, getConfig, getMainWindow } = context);
  ubisoftAccount.register({ userData, debug, t, getConfig, getMainWindow });
  gogAccount.register({ userData, debug, t, getConfig, getMainWindow });
}

/*
  The PlayStation, Xbox and RetroAchievements libraries follow the account from the refresh pass
  (util/refreshPass.js). Every import is incremental (a game is fetched again only when the account
  says it moved), so following it every six hours costs a handful of requests.
*/
const { stampTime, isDue, importIncomplete, createRetries } = require('../util/accountStamp.js');
const { retryAfterToMs } = require('../util/networkCircuit.js');
const retryLater = createRetries({ log: (line) => debug.log(line) });
const PSN_LIBRARY_EVERY_MS = 6 * 60 * 60 * 1000;
const ACCOUNT_LIBRARY_EVERY_MS = 6 * 60 * 60 * 1000;

// When each account's library was last followed, kept on disk so a restart does not import again.
const accountStampFile = () => path.join(userData, 'cache', 'account-refresh.json');

function readAccountStamps() {
  try {
    return JSON.parse(require('fs').readFileSync(accountStampFile(), 'utf8')) || {};
  } catch {
    return {};
  }
}

function writeAccountStamp(name, result) {
  try {
    const fs = require('fs');
    fs.mkdirSync(path.dirname(accountStampFile()), { recursive: true });
    fs.writeFileSync(accountStampFile(), JSON.stringify({ ...readAccountStamps(), [name]: stampTime(result, ACCOUNT_LIBRARY_EVERY_MS) }));
  } catch (err) {
    debug.log(`[accounts] could not record the ${name} refresh: ${errorCode(err)}`);
  }
}

const accountRefreshDue = (name) => isDue(readAccountStamps()[name], ACCOUNT_LIBRARY_EVERY_MS);

function announceLibraryChange(channel, result) {
  if (Number(result?.created || 0) + Number(result?.updated || 0) + Number(result?.removed || 0) > 0) sendLibraryChanged(channel);
}

function sendLibraryChanged(channel) {
  const win = getMainWindow();
  if (win && !win.isDestroyed()) win.webContents.send(channel);
}

// Xbox PC set to "Owned + consoles". The stamp has its own name then, so switching to it imports at once.
const xboxConsolesWanted = () => Number(getConfig()?.achievement_source?.xboxPc) === 3;
const xboxStampName = () => (xboxConsolesWanted() ? 'xbox-consoles' : 'xbox');

let xboxImport = null;
function importXboxLibrary(onProgress) {
  // A click while the background import runs joins it rather than doubling every request.
  if (!xboxImport) {
    const xboxPc = require(path.join(__dirname, '../parser/xboxPc.js'));
    xboxPc.setUserDataPath(userData);
    const lang = getConfig()?.achievement?.lang || 'english';
    const includeConsoles = xboxConsolesWanted();
    const onError = (title, err) => debug.log(`[xbox-pc] ${title} not imported: ${errorCode(err)}`);
    const running = xboxPc
      .importLibrary({ lang, onProgress, includeConsoles, onError, onSwitched: () => sendLibraryChanged('xbox-pc:library-changed') })
      .then((result) => {
        const { historyTotal, pcTitles, created, updated, unchanged, skipped, failed } = result;
        debug.log(`[xbox-pc] import in ${lang}: ${pcTitles} of ${historyTotal} title(s) - ${created} created, ${updated} updated, ${unchanged} unchanged, ${skipped} without a list, ${failed} failed`);
        return result;
      })
      .finally(() => {
        if (xboxImport === running) xboxImport = null;
      });
    xboxImport = running;
  }
  return xboxImport;
}

async function refreshXboxInBackground() {
  if (Number(getConfig()?.achievement_source?.xboxPc) === 0) return;
  const xboxPc = require(path.join(__dirname, '../parser/xboxPc.js'));
  xboxPc.setUserDataPath(userData);
  const stamp = xboxStampName();
  if (!(await xboxPc.status())?.connected || !accountRefreshDue(stamp)) return;
  const result = await importXboxLibrary();
  writeAccountStamp(stamp, result);
  announceLibraryChange('xbox-pc:library-changed', result);
}

// Switching Xbox PC to "Owned + consoles" imports the console games now, not at the next 6-hour tick.
// The wait lets the main process re-read options.ini first.
const CONFIG_SETTLE_MS = 2000;
ipcMain.on('config-saved', () => {
  setTimeout(() => {
    if (!xboxConsolesWanted()) return;
    refreshXboxInBackground().catch((err) => debug.log(`[xbox-pc] console import failed: ${errorCode(err)}`));
  }, CONFIG_SETTLE_MS).unref();
});

async function refreshRetroAchievementsInBackground() {
  if (getConfig()?.achievement_source?.retroAchievements === false) return;
  const ra = retroAchievementsModule();
  if (!ra.status().connected || !(accountRefreshDue('retroachievements') || ra.needsRepair())) return;
  const result = await importRetroAchievementsLibrary();
  writeAccountStamp('retroachievements', result);
  announceLibraryChange('retroachievements:library-changed', result);
}

async function refreshPsnInBackground() {
  if (getConfig()?.achievement_source?.psnLibrary === false) return;
  if (!(await psnAuth().status({ userDataDir: userData })).connected) return;
  const lib = psnLibrary();
  const stampFile = path.join(lib.cacheRoot(), 'background.json');
  const stamp = lib.readJson(stampFile) || {};
  if (!psnImport && isDue(stamp.libraryAt, PSN_LIBRARY_EVERY_MS)) {
    const result = await runPsnImport(null);
    lib.writeJson(stampFile, { ...stamp, libraryAt: stampTime(result, PSN_LIBRARY_EVERY_MS) });
    announceLibraryChange('psn:library-changed', result);
  }
  await psnCatalog().refreshInBackground(psnCatalogOptions());
}

/*
  Ties the library's games from every other source to their PlayStation trophy list, one game after
  the other, whatever the rarity mode: the real platinum shows in all of them. A game already looked at
  is skipped until its link ages out.
*/
const MAX_LINKED_GAMES = 5000;
/*
  A store lookup costs up to a dozen requests on the user's own account: a pass asks for 10 games at
  most and a day for 30, and a rate limit from Sony stops the store lookups for six hours.
*/
const STORE_LOOKUPS_PER_PASS = 10;
const STORE_LOOKUPS_PER_DAY = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const RATE_LIMIT_PAUSE_MS = 6 * 60 * 60 * 1000;
const MAX_LINKED_ACHIEVEMENTS = 2000;
let psnLinking = null;

const cleanAchievement = (entry) => ({
  name: String((entry && entry.name) || '').slice(0, 200),
  displayName: String((entry && entry.displayName) || '').slice(0, 300),
  description: String((entry && entry.description) || '').slice(0, 1000),
});

function cleanLinkGame(game) {
  const appid = String((game && game.appid) || '').slice(0, 100);
  const name = String((game && game.name) || '').slice(0, 300);
  const list = Array.isArray(game && game.achievements) ? game.achievements.slice(0, MAX_LINKED_ACHIEVEMENTS) : [];
  const achievements = list.map(cleanAchievement).filter((entry) => entry.name);
  return appid && name && achievements.length ? { appid, name, achievements } : null;
}

// The store lookups spent in the current day, and until when Sony asked to slow down.
function storeQuota(saved, now) {
  const sameDay = saved && now - Number(saved.since) < DAY_MS;
  return { since: sameDay ? Number(saved.since) : now, used: sameDay ? Number(saved.used) || 0 : 0, pausedUntil: Number(saved && saved.pausedUntil) || 0 };
}

async function englishAchievements(links, appid) {
  const list = await links.englishAchievementsOf(userData, appid);
  return list ? list.map(cleanAchievement) : null;
}

// No account: the public archive and Exophase stand in for Sony, on their own daily budget.
async function linkPsnGamesWithoutAccount(games, { pictures = false } = {}) {
  psnLibrary();
  const links = require(path.join(__dirname, '../parser/psnTrophyLink.js'));
  const linked = await require(path.join(__dirname, '../parser/psnPublicLink.js')).linkGames(games, {
    lang: psnCatalogOptions().lang,
    pictures,
    english: (appid) => englishAchievements(links, appid),
  });
  debug.log(`[psn] public trophy links: ${linked} new game(s) tied to their PlayStation list`);
  const win = getMainWindow();
  if (linked > 0 && win && !win.isDestroyed()) win.webContents.send('psn:links-changed');
}

async function linkPsnGames(games, { withoutAccount = true, pictures = false } = {}) {
  if (!(await psnAuth().status({ userDataDir: userData })).connected) return withoutAccount ? linkPsnGamesWithoutAccount(games, { pictures }) : undefined;
  await psnCatalog().refreshInBackground(psnCatalogOptions());
  const lib = psnLibrary();
  const links = require(path.join(__dirname, '../parser/psnTrophyLink.js'));
  const ctx = await lib.createContext(psnCatalogOptions());
  const englishCtx = String(ctx.locale).startsWith('en') ? null : await lib.createContext({ ...psnCatalogOptions(), locale: 'en-US' });
  let linked = 0;
  const quotaFile = path.join(lib.cacheRoot(), 'store-lookups.json');
  const quota = storeQuota(await lib.readJsonAsync(quotaFile), Date.now());
  const allowed = Date.now() < quota.pausedUntil ? 0 : Math.max(0, Math.min(STORE_LOOKUPS_PER_PASS, STORE_LOOKUPS_PER_DAY - quota.used));
  const budget = { store: allowed };
  const missed = [];
  try {
    for (const game of games) {
      if (await links.isFresh(game.appid, ctx.locale, { pictures })) continue;
      if (await links.linkGame(ctx, game, { englishCtx, english: await englishAchievements(links, game.appid), budget, onMiss: (entry) => missed.push(entry) })) linked += 1;
    }
  } catch (err) {
    if (err && err.code === 'psn-rate-limited') quota.pausedUntil = Date.now() + RATE_LIMIT_PAUSE_MS;
    throw err;
  } finally {
    lib.writeJson(quotaFile, { ...quota, used: quota.used + allowed - budget.store });
  }
  debug.log(`[psn] trophy links: ${linked} new game(s) tied to their PlayStation list`);
  const win = getMainWindow();
  if (linked > 0 && win && !win.isDestroyed()) win.webContents.send('psn:links-changed');
  await linkMissedPublicly(missed, links, ctx.locale);
}

/*
  The hunters' catalog and the store miss lists the public archive or Exophase hold (Ace Combat 7,
  #160): those try the games the account found nothing for. Not gated by the platinum popup like
  the no-account pass: with an account the links also give the trophy grades. One they leave unsettled, out of budget
  or unreachable, is remembered as a miss, so the store is not asked about it again on every pass.
*/
async function linkMissedPublicly(missed, links, locale) {
  if (!missed.length) return;
  try {
    await linkPsnGamesWithoutAccount(missed);
  } finally {
    for (const game of missed) if (!(await links.isFresh(game.appid, locale))) links.saveLink(game.appid, null, locale);
  }
}

ipcMain.handle('psn:link-games', (_event, games, request) => {
  if (psnLinking || !Array.isArray(games)) return { ok: true, started: false };
  const cleaned = games.slice(0, MAX_LINKED_GAMES).map(cleanLinkGame).filter(Boolean);
  // After a cache-first scan, links and catalogs that aged out wait for the refresh pass's scan.
  const keepExpired = !!(request && request.keepExpired === true);
  const cacheFreshness = require(path.join(__dirname, '../util/cacheFreshness.js'));
  psnLinking = cacheFreshness
    .run(keepExpired, () => linkPsnGames(cleaned, { withoutAccount: !(request && request.withoutAccount === false), pictures: !!(request && request.pictures === true) }))
    .catch((err) => debug.log(`[psn] trophy links stopped: ${errorCode(err)}`))
    .finally(() => {
      psnLinking = null;
    });
  return { ok: true, started: true };
});

module.exports = { register, refreshPsnInBackground, refreshXboxInBackground, refreshRetroAchievementsInBackground, answerEpicAccount };

// Is Steam running? Steam records its pid (ActiveProcess on Windows, steam.pid on Linux), so this is
// a cheap read plus a liveness check (EPERM still counts as alive). Never cached: Steam toggles.
ipcMain.handle('steam:is-running', () => {
  try {
    const pid = require(path.join(app.getAppPath(), 'parser/steamLibrary.js')).steamClientPid();
    if (pid <= 0) return false;
    try {
      process.kill(pid, 0);
      return true;
    } catch (err) {
      return err && err.code === 'EPERM';
    }
  } catch {
    return false;
  }
});

// Epic account connection
async function epicAuthStatus() {
  try {
    return await require(path.join(app.getAppPath(), 'util/epicAuth.js')).getEpicAuthStatus({ userDataDir: userData, tokenSecret: appSecret() });
  } catch (err) {
    return { configured: false, connected: false, error: String(err && err.message ? err.message : err) };
  }
}

ipcMain.handle('epic:auth-status', () => epicAuthStatus());

/*
  Epic's services answer no CORS headers, so a fetch from the window fails with a bare "Failed to
  fetch" whatever the page's connect-src allows - the whole Epic library came back empty because of
  it. The renderer asks here instead, where no origin applies. Only the hosts Epic serves this data
  from are reachable, and the account token is attached here so it never crosses the channel.
*/
const EPIC_FETCH_HOSTS = new Set([
  'launcher.store.epicgames.com',
  'launcher-public-service-prod06.ol.epicgames.com',
  'catalog-public-service-prod06.ol.epicgames.com',
  'store-content.ak.epicgames.com',
  'api.epicgames.dev',
]);

async function epicFetchJson({ url, method = 'GET', body = null, authenticated = false } = {}) {
  let host = '';
  try {
    host = new URL(String(url)).host;
  } catch {
    return { ok: false, error: 'epic-url-invalid' };
  }
  if (!EPIC_FETCH_HOSTS.has(host)) return { ok: false, error: 'epic-host-not-allowed' };

  // Epic's GraphQL answers 403 to a caller that does not identify itself as its own launcher, so
  // the header the direct path sends has to be sent here too.
  const headers = { Accept: 'application/json', 'User-Agent': 'EpicGamesLauncher' };
  if (body != null) headers['Content-Type'] = 'application/json';
  if (authenticated) {
    try {
      const token = await require(path.join(app.getAppPath(), 'util/epicAuth.js')).ensureEpicAccessToken({ userDataDir: userData, tokenSecret: appSecret() });
      if (!token?.access_token) return { ok: false, signedOut: true, error: 'epic-token-missing' };
      headers.Authorization = `${token.token_type || 'bearer'} ${token.access_token}`;
    } catch (err) {
      return { ok: false, signedOut: Boolean(err?.signedOut), error: String(err && err.message ? err.message : err) };
    }
  }

  try {
    // Passing the key at all is what some fetch implementations reject on a GET, so it is only
    // added when there is a body to send.
    const res = await fetch(url, {
      method,
      headers,
      ...(body == null ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) return { ok: false, status: res.status, error: `epic-http-${res.status}`, retryAfterMs: retryAfterToMs(res.headers.get('retry-after')) };
    return { ok: true, status: res.status, json: await res.json() };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
}

ipcMain.handle('epic:fetch-json', (event, request) => epicFetchJson(request));

// The Watchdog follows a running Epic game with these two (watchdog/util/epicAccountRequest.js):
// no request asks who is signed in.
async function answerEpicAccount({ id, request } = {}) {
  return { epicAccountAnswer: { id, result: await (request ? epicFetchJson(request) : epicAuthStatus()) } };
}

const EPIC_LOGIN_PARTITION = 'persist:epic-login';
ipcMain.handle('epic:logout', async () => {
  try {
    await require(path.join(app.getAppPath(), 'util/epicAuth.js')).clearEpicTokens({ userDataDir: userData, tokenSecret: appSecret() });
    // Its cookies would sign the same account back in at the next Connect.
    await session.fromPartition(EPIC_LOGIN_PARTITION).clearStorageData();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
});

let epicLoginWindow = null;
let epicExchanging = false;
ipcMain.handle('epic:login', async () => {
  const epicAuth = require(path.join(app.getAppPath(), 'util/epicAuth.js'));
  if (epicExchanging || (epicLoginWindow && !epicLoginWindow.isDestroyed())) {
    if (epicLoginWindow && !epicLoginWindow.isDestroyed()) epicLoginWindow.focus();
    return { ok: false, error: 'login-already-open' };
  }
  const loginUrl = epicAuth.buildEpicLoginUrl();
  const redirectUrl = epicAuth.buildEpicAuthCodeUrl();

  return new Promise((resolve) => {
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      epicExchanging = false;
      if (epicLoginWindow && !epicLoginWindow.isDestroyed()) epicLoginWindow.destroy();
      epicLoginWindow = null;
      resolve(result);
    };

    epicLoginWindow = new BrowserWindow({
      width: 520,
      height: 760,
      title: t('connect-epic-games-account', 'Connect Epic Games account', 'Connecter le compte Epic Games'),
      parent: parentWindow(), // keep it above the app window
      autoHideMenuBar: true,
      show: false, // shown on ready-to-show so it never flashes an empty frame or opens behind
      webPreferences: { nodeIntegration: false, contextIsolation: true, partition: EPIC_LOGIN_PARTITION },
    });
    // The sign-in page sets its own title (EA's reads "CONNEXION"): keep the one that names the account.
    epicLoginWindow.on('page-title-updated', (event) => event.preventDefault());
    epicLoginWindow.once('ready-to-show', () => {
      if (epicLoginWindow && !epicLoginWindow.isDestroyed()) {
        epicLoginWindow.show();
        epicLoginWindow.focus();
      }
    });

    // Allow SSO popups from the Epic login window and capture their redirects.
    const attachCapture = (contents) => {
      const grab = () => tryCapture(contents);
      contents.on('did-navigate', grab);
      contents.on('did-navigate-in-page', grab);
    };
    epicLoginWindow.webContents.setWindowOpenHandler(() => ({
      action: 'allow',
      overrideBrowserWindowOptions: {
        parent: epicLoginWindow,
        width: 520,
        height: 760,
        autoHideMenuBar: true,
        webPreferences: { nodeIntegration: false, contextIsolation: true, partition: EPIC_LOGIN_PARTITION },
      },
    }));
    epicLoginWindow.webContents.on('did-create-window', (childWindow) => {
      attachCapture(childWindow.webContents);
    });

    // Poll the redirect endpoint after each navigation settles.
    const tryCapture = async (contents) => {
      const wc = contents && !contents.isDestroyed() ? contents : epicLoginWindow && !epicLoginWindow.isDestroyed() ? epicLoginWindow.webContents : null;
      if (settled || !wc) return;
      let exchanging = false;
      try {
        // Fetch the redirect endpoint through the login window's session so cookies behave like
        // the page's own fetch, without splicing the URL into an injected script.
        const res = await wc.session.fetch(redirectUrl, { credentials: 'include' });
        const json = await res.json().catch(() => ({}));
        const code = (json && (json.authorizationCode || json.code)) || '';
        if (code && !settled && !epicExchanging) {
          epicExchanging = exchanging = true;
          const token = await epicAuth.authenticateEpicWithCode(code, { userDataDir: userData, tokenSecret: appSecret() });
          debug.log('[epic] account connected');
          finish({ ok: true, accountId: epicAuth.normalizeEpicAccountId(token && token.account_id), displayName: (token && token.displayName) || '' });
        }
      } catch (err) {
        debug.log(`[epic] auth code capture failed: ${err.message || err}`);
        if (!exchanging) return;
        epicExchanging = false;
        if (!epicLoginWindow || epicLoginWindow.isDestroyed()) finish({ ok: false, error: 'window-closed' });
      }
    };

    attachCapture(epicLoginWindow.webContents);
    // Once the code is being traded the account connects whatever the window does: its result is the answer.
    epicLoginWindow.on('closed', () => {
      if (!epicExchanging) finish({ ok: false, error: 'window-closed' });
    });
    loadSignInPage(epicLoginWindow, loginUrl, () => epicExchanging && !settled, (err) => finish({ ok: false, error: String(err && err.message ? err.message : err) }));
  });
});

// Optional Steam connection
function steamAuthOptions() {
  const steamAuth = require(path.join(app.getAppPath(), 'util/steamAuth.js'));
  return { steamAuth, sessionFile: steamAuth.resolveSteamSessionFile(userData), tokenSecret: appSecret() || steamAuth.DEFAULT_TOKEN_SECRET };
}

// One attempt per run at naming an account the sign-in could not name. Steam being quiet is a
// perfectly ordinary answer, and asking it again on every Settings open would not change it.
let steamPersonaRetried = false;

// Each renewal step's reason for giving up: error codes only, never a token.
const logSteamRenewalFailure = (reasons) => debug.log(`[steam] renewal steps failed: ${reasons.join(' | ')}`);

// The cheapest call Steam answers only for a signed-in session (owned games, without their names).
function steamSessionProbe(steamAuth, steamSession, steamid) {
  const steamProto = require(path.join(app.getAppPath(), 'util/steamProto.js'));
  return steamAuth.siteCall(steamSession, 'Player/GetOwnedGames', steamProto.encode([{ no: 1, varint: steamid }]));
}

ipcMain.handle('steam:auth-status', async () => {
  try {
    const { steamAuth, sessionFile, tokenSecret } = steamAuthOptions();
    let status = await steamAuth.getSteamAuthStatus({ sessionFile, tokenSecret });
    // A sign-out nobody asked for has two causes that look identical in Settings; the log tells them apart.
    if (!status.connected && require('fs').existsSync(sessionFile)) {
      debug.log('[steam] a saved sign-in is on disk but could not be decrypted');
    }
    // Marked as needing a sign-in by an earlier refusal: try once more silently before saying so,
    // since the refresh token outlives the sign-in cookie by months.
    if (status.connected && status.needsReconnect && status.steamid) {
      const steamSession = session.fromPartition(steamAuth.STEAM_SESSION_PARTITION);
      const reopened = await steamAuth.runSignedIn({
        sessionFile,
        tokenSecret,
        session: steamSession,
        run: () => steamSessionProbe(steamAuth, steamSession, status.steamid),
        onFailure: logSteamRenewalFailure,
      });
      if (reopened) status = await steamAuth.getSteamAuthStatus({ sessionFile, tokenSecret });
      else debug.log('[steam] the saved sign-in could not be reopened: Steam refused it');
    }
    if (status.connected && !status.persona && !status.needsReconnect && !steamPersonaRetried) {
      steamPersonaRetried = true;
      const persona = await steamAuth.refreshPersona({
        sessionFile,
        tokenSecret,
        session: session.fromPartition(steamAuth.STEAM_SESSION_PARTITION),
      });
      if (persona) status.persona = persona;
    }
    return status;
  } catch (err) {
    return {
      connected: false,
      steamid: '',
      persona: '',
      expiresAt: 0,
      needsReconnect: false,
      error: String(err && err.message ? err.message : err),
    };
  }
});

ipcMain.handle('steam:logout', async () => {
  try {
    const { steamAuth, sessionFile } = steamAuthOptions();
    await steamAuth.clearSteamSession({ sessionFile });
    await session.fromPartition(steamAuth.STEAM_SESSION_PARTITION).clearStorageData();
    await require(path.join(app.getAppPath(), 'parser/steamAccount.js')).clearLibraryCache(path.join(userData, 'steam_cache', 'library.json'));
    return { ok: true };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
});

// The connected account's steamid, or '' with none. Cheap: no call to Steam unless it must be recovered.
ipcMain.handle('steam:account', async () => {
  try {
    const { steamAuth, sessionFile, tokenSecret } = steamAuthOptions();
    const status = await steamAuth.getSteamAuthStatus({ sessionFile, tokenSecret });
    if (!status.connected) return { steamid: '' };
    // Without the steamid the library call is refused, so ownership and playtime would both stop
    // for an account that is otherwise perfectly connected. The cookie still knows who it is.
    const steamid =
      status.steamid ||
      (await steamAuth.recoverSteamId({
        sessionFile,
        tokenSecret,
        session: session.fromPartition(steamAuth.STEAM_SESSION_PARTITION),
      }));
    return { steamid: steamid || '' };
  } catch {
    return { steamid: '' };
  }
});

/*
  The connected account's owned and Steam Family games, asked of Steam with the sign-in window's
  cookies: only this process holds that session. Resolves to the library as plain data, or null
  when Steam could not be asked (the scan then marks nothing as no longer owned).
*/
ipcMain.handle('steam:library', async () => {
  try {
    const { steamAuth, sessionFile, tokenSecret } = steamAuthOptions();
    const status = await steamAuth.getSteamAuthStatus({ sessionFile, tokenSecret });
    if (!status.connected || !status.steamid) return null;
    const steamAccount = require(path.join(app.getAppPath(), 'parser/steamAccount.js'));
    const steamSession = session.fromPartition(steamAuth.STEAM_SESSION_PARTITION);
    const library = await steamAuth.runSignedIn({
      sessionFile,
      tokenSecret,
      session: steamSession,
      run: () =>
        steamAccount.fetchLibraryFromSite({
          call: (method, request) => steamAuth.siteCall(steamSession, method, request),
          steamid: status.steamid,
          log: (line) => debug.log(line),
        }),
      onFailure: logSteamRenewalFailure,
    });
    return library ? steamAccount.libraryToPlain(library) : null;
  } catch (err) {
    debug.log(`[steam] library read failed: ${err && err.message ? err.message : err}`);
    return null;
  }
});

let steamLoginWindow = null;
let steamExchanging = false;
ipcMain.handle('steam:login', async () => {
  const { steamAuth, sessionFile, tokenSecret } = steamAuthOptions();
  if (steamExchanging || (steamLoginWindow && !steamLoginWindow.isDestroyed())) {
    if (steamLoginWindow && !steamLoginWindow.isDestroyed()) steamLoginWindow.focus();
    return { ok: false, error: 'login-already-open' };
  }
  const steamSession = session.fromPartition(steamAuth.STEAM_SESSION_PARTITION);
  return await new Promise((resolve) => {
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      try {
        if (steamLoginWindow && !steamLoginWindow.isDestroyed()) steamLoginWindow.close();
      } catch {
        /* window already gone */
      }
      resolve(result);
    };

    steamLoginWindow = new BrowserWindow({
      width: 900,
      height: 800,
      title: t('connect-steam-account', 'Connect Steam account', 'Connecter le compte Steam'),
      parent: parentWindow(),
      autoHideMenuBar: true,
      webPreferences: {
        session: steamSession,
        nodeIntegration: false,
        contextIsolation: true,
      },
    });
    // The sign-in page sets its own title (EA's reads "CONNEXION"): keep the one that names the account.
    steamLoginWindow.on('page-title-updated', (event) => event.preventDefault());
    steamLoginWindow.on('closed', () => {
      steamLoginWindow = null;
      // Past the point where the store knows the account, it connects: its own result is the answer.
      if (!steamExchanging) finish({ ok: false, error: 'login-cancelled' });
    });

    // Valve's own login page, AW injects no script. The session cookie appears before the store
    // accepts it, so wait for a call to go through rather than failing early; only closing the
    // window cancels.
    let capturing = false;
    const tryCapture = async () => {
      if (settled || capturing) return;
      capturing = true;
      try {
        const cookies = await steamSession.cookies.get({ name: steamAuth.STEAM_LOGIN_COOKIE });
        const steamid = steamAuth.steamIdFromLoginCookie(cookies[0] && cookies[0].value);
        if (settled || !steamid) return;
        steamExchanging = true;
        // Every call is signed with these cookies, so the sign-in only counts once the store takes them.
        await steamSessionProbe(steamAuth, steamSession, steamid);
        const persona = await steamAuth.fetchPersona('', steamid, { session: steamSession });
        // The refresh token is what keeps the account connected past the day: Steam gives it
        // months, the sign-in cookie a single day.
        const { refreshToken } = await steamAuth.readRefreshSession(steamSession);
        await steamAuth.saveSessionEncrypted(sessionFile, { steamid, persona, refresh_token: refreshToken }, tokenSecret);
        debug.log('[steam] account connected');
        finish({ ok: true, steamid });
      } catch (err) {
        // Not ready yet: the next navigation or tick will retry.
        debug.log(`[steam] sign-in not complete yet: ${err && err.message ? err.message : err}`);
      } finally {
        capturing = false;
        steamExchanging = false;
        if (!steamLoginWindow) finish({ ok: false, error: 'login-cancelled' });
      }
    };

    // The final step of Steam login is often an internal redirect that emits no navigation event
    // any more, so a plain timer backs up the events instead of relying on them.
    const poll = setInterval(tryCapture, 2000);
    steamLoginWindow.on('closed', () => clearInterval(poll));

    steamLoginWindow.webContents.on('did-navigate', tryCapture);
    steamLoginWindow.webContents.on('did-navigate-in-page', tryCapture);
    loadSignInPage(steamLoginWindow, steamAuth.STEAM_LOGIN_URL, () => steamExchanging && !settled, (err) => finish({ ok: false, error: errorCode(err) }));
  });
});

// Xbox PC connection and library import
let xboxLoginWindow = null;
let xboxExchanging = false;
ipcMain.handle('xbox-pc:status', async () => {
  try {
    const xboxPc = require(path.join(__dirname, '../parser/xboxPc.js'));
    xboxPc.setUserDataPath(userData);
    return xboxPc.status();
  } catch (err) {
    return { connected: false, error: String(err && err.message ? err.message : err) };
  }
});

ipcMain.handle('xbox-pc:disconnect', async () => {
  try {
    const xboxPc = require(path.join(__dirname, '../parser/xboxPc.js'));
    xboxPc.setUserDataPath(userData);
    xboxPc.clearAuth();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
});

ipcMain.handle('xbox-pc:login', async () => {
  const xboxPc = require(path.join(__dirname, '../parser/xboxPc.js'));
  xboxPc.setUserDataPath(userData);
  if (xboxExchanging || (xboxLoginWindow && !xboxLoginWindow.isDestroyed())) {
    if (xboxLoginWindow && !xboxLoginWindow.isDestroyed()) xboxLoginWindow.focus();
    return { ok: false, error: 'login-already-open' };
  }
  return new Promise((resolve) => {
    let settled = false;
    let pollTimer = null;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      xboxExchanging = false;
      if (pollTimer) clearInterval(pollTimer);
      if (xboxLoginWindow && !xboxLoginWindow.isDestroyed()) xboxLoginWindow.destroy();
      xboxLoginWindow = null;
      resolve(result);
    };
    // OAuth CSRF token: it is only worth anything if it cannot be guessed, and Math.random() is a
    // predictable PRNG - a few of its outputs give away the rest of the sequence.
    const state = require('crypto').randomBytes(16).toString('hex');
    let loginUrl;
    try {
      loginUrl = xboxPc.buildXboxDirectAuthorizeUrl(xboxPc.XBOX_PC_CLIENT_ID, state);
    } catch (err) {
      return finish({ ok: false, error: String(err && err.message ? err.message : err) });
    }
    // Track the login window and any consent/SSO popup that can carry the redirect.
    const trackedContents = new Set();
    const tryCapture = (contents, url) => {
      const wc =
        contents && !contents.isDestroyed()
          ? contents
          : xboxLoginWindow && !xboxLoginWindow.isDestroyed()
            ? xboxLoginWindow.webContents
            : null;
      if (settled || xboxExchanging || !wc) return;
      // Navigation events carry the redirect URL before it commits; fall back to the current URL
      // for flows that never surface a navigation event (blocked localhost load).
      const result = xboxPc.extractXboxDirectAuthResult(url || wc.getURL(), state);
      if (!result) return;
      if (result.error) {
        finish({ ok: false, error: result.error });
        return;
      }
      // The code works once: the poll and the other navigation events report the same one.
      xboxExchanging = true;
      xboxPc
        .completeXboxDirectAuthentication(result)
        .then((auth) => {
          xboxImport = null; // an import still running is the previous account's: the next one starts afresh
          return finish({ ok: true, gamertag: auth.gamertag || '', xuid: auth.xuid || '' });
        })
        .catch((err) => finish({ ok: false, error: String(err && err.message ? err.message : err) }));
    };
    xboxLoginWindow = new BrowserWindow({
      width: 560,
      height: 760,
      title: t('connect-microsoft-xbox-network', 'Connect Microsoft / Xbox Network', 'Connecter Microsoft / Xbox Network'),
      parent: parentWindow(),
      autoHideMenuBar: true,
      show: false,
      webPreferences: { nodeIntegration: false, contextIsolation: true },
    });
    // The sign-in page sets its own title (EA's reads "CONNEXION"): keep the one that names the account.
    xboxLoginWindow.on('page-title-updated', (event) => event.preventDefault());
    xboxLoginWindow.once('ready-to-show', () => {
      if (xboxLoginWindow && !xboxLoginWindow.isDestroyed()) {
        xboxLoginWindow.show();
        xboxLoginWindow.focus();
      }
    });
    const attach = (contents) => {
      contents.on('will-navigate', (event, url) => {
        // Do NOT prevent the navigation: the callback URL must commit (even as a failed localhost
        // load) so getURL() exposes the code to the poll fallback.
        tryCapture(contents, url);
      });
      contents.on('will-redirect', (event, url) => {
        tryCapture(contents, url);
      });
      contents.on('did-navigate', () => tryCapture(contents));
      contents.on('did-navigate-in-page', () => tryCapture(contents));
      trackedContents.add(contents);
      contents.on('destroyed', () => trackedContents.delete(contents));
    };
    xboxLoginWindow.webContents.setWindowOpenHandler(() => ({
      action: 'allow',
      overrideBrowserWindowOptions: {
        parent: xboxLoginWindow,
        autoHideMenuBar: true,
        webPreferences: { nodeIntegration: false, contextIsolation: true },
      },
    }));
    xboxLoginWindow.webContents.on('did-create-window', (childWindow) => attach(childWindow.webContents));
    attach(xboxLoginWindow.webContents);
    // Once the code is being traded the account connects whatever the window does: its result is the answer.
    xboxLoginWindow.on('closed', () => {
      if (!xboxExchanging) finish({ ok: false, error: 'window-closed' });
    });
    // Safety net: some flows end on a redirect the navigation events never surface (blocked
    // localhost load); poll the current URL until the user closes the window.
    pollTimer = setInterval(() => {
      for (const wc of trackedContents) tryCapture(wc);
    }, 400);
    // An account already signed in lands on the localhost callback at once: that load fails by design.
    loadSignInPage(xboxLoginWindow, loginUrl, () => xboxExchanging && !settled, (err) => finish({ ok: false, error: String(err && err.message ? err.message : err) }));
  });
});

// RetroAchievements: a username and a Web API key, checked against the API before they are kept.
function retroAchievementsModule() {
  const retroAchievements = require(path.join(__dirname, '../parser/retroAchievements.js'));
  retroAchievements.setUserDataPath(userData);
  return retroAchievements;
}

function errorCode(err) {
  return String((err && (err.code || err.message)) || err);
}

ipcMain.handle('retroachievements:status', async () => {
  try {
    return retroAchievementsModule().status();
  } catch (err) {
    return { connected: false, error: errorCode(err) };
  }
});

ipcMain.handle('retroachievements:connect', async (_event, credentials = {}) => {
  try {
    const result = await retroAchievementsModule().connect({ username: credentials.username, apiKey: credentials.apiKey });
    return { ok: true, username: result.username };
  } catch (err) {
    return { ok: false, error: errorCode(err) };
  }
});

ipcMain.handle('retroachievements:disconnect', async () => {
  try {
    retroAchievementsModule().clearAuth();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: errorCode(err) };
  }
});

let retroAchievementsImport = null;
function importRetroAchievementsLibrary({ force = false, onProgress } = {}) {
  // A second click, or the background refresh, joins an import already running.
  if (!retroAchievementsImport) {
    retroAchievementsImport = retroAchievementsModule()
      .importLibrary({ force, onProgress })
      .finally(() => {
        retroAchievementsImport = null;
      });
  }
  return retroAchievementsImport;
}

ipcMain.handle('retroachievements:import', async (event, opts = {}) => {
  try {
    const result = await importRetroAchievementsLibrary({
      force: opts.force === true,
      onProgress: (p) => {
        if (!event.sender.isDestroyed()) event.sender.send('retroachievements:import-progress', p);
      },
    });
    writeAccountStamp('retroachievements', result);
    if (importIncomplete(result)) retryLater('retroachievements', refreshRetroAchievementsInBackground);
    return { ok: true, result };
  } catch (err) {
    debug.log(`[retroachievements] import failed: ${errorCode(err)}`);
    retryLater('retroachievements', refreshRetroAchievementsInBackground);
    return { ok: false, error: errorCode(err) };
  }
});

/*
  PlayStation Network, for the official trophy rates. Sony's sign-in runs in a session kept in
  memory only (no "persist:" partition), so the NPSSO cookie it sets never reaches the disk; it is
  traded for tokens as soon as it appears and the session is wiped. The tokens stay in this process.
*/
const psnAuth = () => require(path.join(app.getAppPath(), 'util/psnAuth.js'));
const PSN_LOGIN_PARTITION = 'psn-login';
const PSN_POLL_MS = 1000;
// A fresh object per window: the sign-in window and any popup Sony opens share one session.
const psnWebPreferences = () => ({ nodeIntegration: false, contextIsolation: true, sandbox: true, partition: PSN_LOGIN_PARTITION });

ipcMain.handle('psn:status', async () => {
  try {
    return await psnAuth().status({ userDataDir: userData });
  } catch (err) {
    return { connected: false, error: errorCode(err) };
  }
});

function psnLibrary() {
  const library = require(path.join(__dirname, '../parser/psnLibrary.js'));
  library.setUserDataPath(userData);
  return library;
}

// Owns the lists of a sign-in Sony never named, so no other account takes them.
const UNNAMED_PSN_ACCOUNT = 'unnamed';

// Signs the lists of the account being signed out or replaced, so the next one does not take them.
function claimPsnLibrary(account) {
  try {
    psnLibrary().claimLibrary(account);
  } catch (err) {
    debug.log(`[psn] could not note whose library this is: ${errorCode(err)}`);
  }
}

ipcMain.handle('psn:logout', async () => {
  try {
    const { saved, accountId, onlineId } = psnAuth().savedIdentity({ userDataDir: userData });
    claimPsnLibrary(accountId || onlineId || (saved && UNNAMED_PSN_ACCOUNT));
    await psnAuth().clear({ userDataDir: userData });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: errorCode(err) };
  }
});

function psnCatalog() {
  psnLibrary();
  return require(path.join(__dirname, '../parser/psnCatalog.js'));
}
const psnCatalogOptions = () => ({ lang: getConfig()?.achievement?.lang || 'english', authOptions: { userDataDir: userData } });

ipcMain.handle('psn:trophy-rates', async (_event, request = {}) => {
  const list = { npCommId: String(request.npCommId || ''), service: String(request.service || '') };
  try {
    const own = await psnAuth().trophyRates(list, { userDataDir: userData });
    // A list the account never played still has Sony's rates, through a public player who did.
    if (own.ok || own.error !== 'psn-not-on-account') return own;
    return await psnCatalog().publicRates(list, psnCatalogOptions());
  } catch (err) {
    return { ok: false, error: errorCode(err) };
  }
});

ipcMain.handle('psn:catalog-search', async (_event, query) => {
  try {
    return { ok: true, ...(await psnCatalog().search(String(query || '').slice(0, 100), psnCatalogOptions())) };
  } catch (err) {
    return { ok: false, error: errorCode(err) };
  }
});

ipcMain.handle('psn:added-games', () => {
  try {
    return { ok: true, results: psnCatalog().addedGames() };
  } catch (err) {
    return { ok: false, error: errorCode(err) };
  }
});

ipcMain.handle('psn:remove-game', (_event, listId) => {
  try {
    return { ok: true, game: psnCatalog().removeGame(String(listId || '')) };
  } catch (err) {
    return { ok: false, error: errorCode(err) };
  }
});

ipcMain.handle('psn:add-game', async (_event, listId) => {
  try {
    return { ok: true, game: await psnCatalog().addGame(String(listId || ''), psnCatalogOptions()) };
  } catch (err) {
    return { ok: false, error: errorCode(err) };
  }
});

let psnImport = null;
// A second click, or the background check, while an import runs joins it rather than doubling every request.
function runPsnImport(sender, force = false) {
  if (!psnImport) {
    const running = psnAuth()
      .accountId({ userDataDir: userData })
      .then((account) => psnLibrary().importLibrary({
        account,
        force,
        onSwitched: () => sendLibraryChanged('psn:library-changed'),
        ...psnCatalogOptions(),
        onProgress: (p) => {
          if (sender && !sender.isDestroyed()) sender.send('psn:import-progress', p);
        },
      }))
      .finally(() => {
        if (psnImport === running) psnImport = null;
      });
    psnImport = running;
  }
  return psnImport;
}

ipcMain.handle('psn:import', async (event, opts = {}) => {
  try {
    const result = await runPsnImport(event.sender, opts.force === true);
    if (importIncomplete(result)) retryLater('psn', refreshPsnInBackground);
    return { ok: true, result };
  } catch (err) {
    debug.log(`[psn] import failed: ${errorCode(err)}`);
    retryLater('psn', refreshPsnInBackground);
    return { ok: false, error: errorCode(err) };
  }
});

/*
  Trophies read from a jailbroken PS3 or PS4 over FTP, for those who cannot sign in to PSN. Anonymous
  login only, home-network addresses only; the lists join the PSN library's cache.
*/
let consoleImport = null;
const consoleFtp = () => require(path.join(__dirname, '../parser/psnConsoleFtp.js'));
const consolesFile = () => path.join(userData, 'cfg', 'psnConsoles.json');

// The console last imported from, per kind ('ps3', 'ps4'): what a game's own update connects to.
function savedConsoles() {
  try {
    const saved = JSON.parse(require('fs').readFileSync(consolesFile(), 'utf8'));
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  } catch {
    return {};
  }
}

// The import itself succeeded: a console address that cannot be saved only costs the next update.
function saveConsole(kind, entry) {
  try {
    require(path.join(__dirname, '../util/replaceFile.js')).writeFileAtomicSync(consolesFile(), JSON.stringify({ ...savedConsoles(), [kind]: entry }, null, 2));
  } catch (err) {
    debug.log(`[psn-ftp] console address not saved: ${errorCode(err)}`);
  }
}

const consoleRequest = (request = {}) => ({
  host: String(request.host || '').slice(0, 300),
  console: String(request.console || 'auto'),
  port: String(request.port ?? '').slice(0, 10),
  profile: String(request.profile || '').slice(0, 16),
});

// One FTP job at a time, whether a whole import or one game's update.
async function runConsoleImport(options) {
  if (consoleImport) throw Object.assign(new Error('ftp-busy'), { code: 'ftp-busy' });
  psnLibrary();
  consoleImport = consoleFtp()
    .importFromConsole({
      ...options,
      lang: getConfig()?.achievement?.lang || 'english',
      tmpRoot: path.join(userData, 'cache', 'console-ftp'),
      log: (line) => debug.log(line),
    })
    .finally(() => {
      consoleImport = null;
    });
  const result = await consoleImport;
  const win = getMainWindow();
  if (result.created + result.updated + result.removed > 0 && win && !win.isDestroyed()) win.webContents.send('psn:library-changed');
  return result;
}

// The accounts last found, kept with the console once it is imported from so the list reopens filled.
let foundProfiles = { host: '', profiles: [] };

ipcMain.handle('psn:console-import', async (_event, request = {}) => {
  const asked = consoleRequest(request);
  try {
    const result = await runConsoleImport(asked);
    const profiles = foundProfiles.host === asked.host ? foundProfiles.profiles : [];
    saveConsole(result.console, { host: asked.host, port: String(result.port), profile: result.profile, profiles, savedAt: Date.now() });
    return { ok: true, result };
  } catch (err) {
    debug.log(`[psn-ftp] import failed: ${errorCode(err)}`);
    return { ok: false, error: errorCode(err) };
  }
});

ipcMain.handle('psn:console-profiles', async (_event, request = {}) => {
  try {
    const { profile: _ignored, ...asked } = consoleRequest(request);
    const result = await consoleFtp().listConsoleProfiles(asked);
    foundProfiles = { host: asked.host, profiles: result.profiles };
    return { ok: true, result };
  } catch (err) {
    debug.log(`[psn-ftp] account lookup failed: ${errorCode(err)}`);
    return { ok: false, error: errorCode(err) };
  }
});

// The last console of each kind, for the Settings card to fill its fields with.
ipcMain.handle('psn:console-saved', () => savedConsoles());

// One game read again from the console it came from, through that console's saved address.
ipcMain.handle('psn:console-update', async (_event, appid) => {
  const library = psnLibrary();
  const listId = library.normalizeListId(String(appid || ''));
  const meta = (listId && (library.readSchema(listId) || {}).meta) || {};
  const saved = savedConsoles()[meta.console];
  if (!meta.console || !saved || !saved.host) return { ok: false, error: 'ftp-console-unknown' };
  try {
    const result = await runConsoleImport({ host: saved.host, console: meta.console, port: saved.port, profile: meta.profile || saved.profile, only: listId });
    return { ok: true, result };
  } catch (err) {
    debug.log(`[psn-ftp] ${listId} update failed: ${errorCode(err)}`);
    return { ok: false, error: errorCode(err) };
  }
});

/*
  An Xbox 360 profile copied off a modded console over Aurora's FTP, home-network addresses only.
  The copy lands in x360Profile.importedRoot, which the library and the Watchdog read on their own.
*/
let x360Import = null;
const x360Ftp = () => require(path.join(__dirname, '../parser/x360ConsoleFtp.js'));
const x360Root = () => require(path.join(__dirname, '../parser/x360Profile.js')).importedRoot(userData);
const x360ConsoleFile = () => path.join(userData, 'cfg', 'x360Console.json');
let x360Found = { host: '', profiles: [] };

function savedX360Console() {
  try {
    const saved = JSON.parse(require('fs').readFileSync(x360ConsoleFile(), 'utf8'));
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  } catch {
    return {};
  }
}

// The profile was imported: an address that cannot be saved only costs some typing next time.
function saveX360Console(entry) {
  try {
    require(path.join(__dirname, '../util/replaceFile.js')).writeFileAtomicSync(x360ConsoleFile(), JSON.stringify(entry, null, 2));
  } catch (err) {
    debug.log(`[x360-ftp] console address not saved: ${errorCode(err)}`);
  }
}

const x360Request = (request = {}) => ({
  host: String(request.host || '').slice(0, 300),
  port: String(request.port ?? '').slice(0, 10),
  profile: String(request.profile || '').slice(0, 16),
});

ipcMain.handle('x360:console-profiles', async (_event, request = {}) => {
  try {
    const { profile: _ignored, ...asked } = x360Request(request);
    const result = await x360Ftp().listConsoleProfiles({ ...asked, root: x360Root() });
    x360Found = { host: asked.host, profiles: result.profiles };
    return { ok: true, result };
  } catch (err) {
    debug.log(`[x360-ftp] profile lookup failed: ${errorCode(err)}`);
    return { ok: false, error: errorCode(err) };
  }
});

ipcMain.handle('x360:console-import', async (_event, request = {}) => {
  if (x360Import) return { ok: false, error: 'ftp-busy' };
  const asked = x360Request(request);
  try {
    x360Import = x360Ftp().importFromConsole({ ...asked, root: x360Root() });
    const result = await x360Import;
    const profiles = x360Found.host === asked.host ? x360Found.profiles : [];
    saveX360Console({ host: asked.host, port: String(result.port), profile: result.profile, profiles, savedAt: Date.now() });
    return { ok: true, result };
  } catch (err) {
    debug.log(`[x360-ftp] import failed: ${errorCode(err)}`);
    return { ok: false, error: errorCode(err) };
  } finally {
    x360Import = null;
  }
});

// The console last imported from, for the Settings card to fill its fields with.
ipcMain.handle('x360:console-saved', () => savedX360Console());

/*
  TrophyNX's folder copied off a modded Switch over FTP, home-network addresses only. The copy lands
  in trophynx.importedRoot, which the library and the Watchdog read on their own. The FTP password,
  when the server needs one, is kept encrypted and never sent back to the page.
*/
let switchImport = null;
const switchFtp = () => require(path.join(__dirname, '../parser/trophynxConsoleFtp.js'));
const switchRoot = () => require(path.join(__dirname, '../parser/trophynx.js')).importedRoot(userData);
const switchConsoleFile = () => path.join(userData, 'cfg', 'switchConsole.json');

function savedSwitchConsole() {
  try {
    const saved = JSON.parse(require('fs').readFileSync(switchConsoleFile(), 'utf8'));
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  } catch {
    return {};
  }
}

// The saved password for this console and user; '' when none was saved or it cannot be read here.
function savedSwitchPassword(asked) {
  const saved = savedSwitchConsole();
  if (!saved.password || saved.host !== asked.host || saved.user !== asked.user) return '';
  try {
    return require(path.join(__dirname, '../util/aes.js')).decrypt(saved.password);
  } catch (err) {
    debug.log(`[switch-ftp] saved password not read: ${errorCode(err)}`);
    return '';
  }
}

// The folder was copied: an address that cannot be saved only costs some typing next time.
function saveSwitchConsole(asked, port) {
  try {
    const password = asked.user && asked.password ? require(path.join(__dirname, '../util/aes.js')).encrypt(asked.password) : '';
    const entry = { host: asked.host, port: String(port), user: asked.user, password, savedAt: Date.now() };
    require(path.join(__dirname, '../util/replaceFile.js')).writeFileAtomicSync(switchConsoleFile(), JSON.stringify(entry, null, 2));
  } catch (err) {
    debug.log(`[switch-ftp] console address not saved: ${errorCode(err)}`);
  }
}

const switchRequest = (request = {}) => ({
  host: String(request.host || '').slice(0, 300),
  port: String(request.port ?? '').slice(0, 10),
  user: String(request.user || '').slice(0, 128),
  password: String(request.password || '').slice(0, 128),
});

ipcMain.handle('switch:console-import', async (_event, request = {}) => {
  if (switchImport) return { ok: false, error: 'ftp-busy' };
  const typed = switchRequest(request);
  const asked = { ...typed, password: typed.password || (typed.user ? savedSwitchPassword(typed) : '') };
  try {
    switchImport = switchFtp().importFromConsole({ ...asked, root: switchRoot() });
    const result = await switchImport;
    saveSwitchConsole(asked, result.port);
    return { ok: true, result };
  } catch (err) {
    debug.log(`[switch-ftp] import failed: ${errorCode(err)}${err && err.detail ? ` after listing ${err.detail}` : ''}`);
    return { ok: false, error: errorCode(err) };
  } finally {
    switchImport = null;
  }
});

// The console last imported from, without its password, for the Settings card to fill its fields with.
ipcMain.handle('switch:console-saved', () => {
  const { host = '', port = '', user = '', password } = savedSwitchConsole();
  return { host, port, user, hasPassword: Boolean(password) };
});

// Never rejects (a rejection would leave the sign-in window open for good) and never logs the NPSSO.
async function psnSignIn(npsso) {
  const before = psnAuth().savedIdentity({ userDataDir: userData });
  const result = await psnAuth()
    .signIn(npsso, { userDataDir: userData })
    .catch((err) => ({ ok: false, error: errorCode(err) }));
  if (result.ok) {
    psnImport = null; // an import still running may be another account's
    // A sign-in saved before the number was kept only has the name: the same name is the same account.
    const after = psnAuth().savedIdentity({ userDataDir: userData });
    claimPsnLibrary(before.accountId || (before.onlineId && before.onlineId === after.onlineId && after.accountId) || before.onlineId || (before.saved && UNNAMED_PSN_ACCOUNT));
  }
  debug.log(result.ok ? '[psn] account connected' : `[psn] sign-in failed: ${result.error}`);
  return result;
}

// The way in when Sony turns the sign-in window away: the NPSSO pasted from the user's own browser.
ipcMain.handle('psn:login-npsso', async (_event, input) => {
  const npsso = psnAuth().npssoFromInput(input);
  if (!npsso) {
    debug.log('[psn] sign-in failed: psn-npsso-invalid');
    return { ok: false, error: 'psn-npsso-invalid' };
  }
  return psnSignIn(npsso);
});

let psnLoginWindow = null;
let psnExchanging = false;
ipcMain.handle('psn:login', async () => {
  if (psnExchanging || (psnLoginWindow && !psnLoginWindow.isDestroyed())) {
    if (psnLoginWindow && !psnLoginWindow.isDestroyed()) psnLoginWindow.focus();
    return { ok: false, error: 'login-already-open' };
  }
  const loginSession = session.fromPartition(PSN_LOGIN_PARTITION);
  loginSession.setUserAgent(require('./chromeUserAgent.js').chromeUserAgent());
  return new Promise((resolve) => {
    let settled = false;
    let pollTimer = null;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      psnExchanging = false;
      clearInterval(pollTimer);
      if (psnLoginWindow && !psnLoginWindow.isDestroyed()) psnLoginWindow.destroy();
      psnLoginWindow = null;
      loginSession.clearStorageData().catch(() => {});
      resolve(result);
    };
    const tryCapture = async () => {
      if (settled || psnExchanging) return;
      const npsso = psnAuth().npssoFromCookies(await loginSession.cookies.get({ name: 'npsso' }).catch(() => []));
      if (settled || psnExchanging || !npsso) return;
      psnExchanging = true;
      finish(await psnSignIn(npsso));
    };

    psnLoginWindow = new BrowserWindow({
      width: 560,
      height: 780,
      title: t('connect-playstation-account', 'Connect PlayStation account', 'Connecter le compte PlayStation'),
      parent: parentWindow(),
      autoHideMenuBar: true,
      show: false,
      webPreferences: psnWebPreferences(),
    });
    // The sign-in page sets its own title (EA's reads "CONNEXION"): keep the one that names the account.
    psnLoginWindow.on('page-title-updated', (event) => event.preventDefault());
    psnLoginWindow.once('ready-to-show', () => {
      if (psnLoginWindow && !psnLoginWindow.isDestroyed()) {
        psnLoginWindow.show();
        psnLoginWindow.focus();
      }
    });
    // Sony's sign-in opens in the same window; a popup it asks for stays in the same session.
    psnLoginWindow.webContents.setWindowOpenHandler(() => ({
      action: 'allow',
      overrideBrowserWindowOptions: {
        parent: psnLoginWindow,
        autoHideMenuBar: true,
        webPreferences: psnWebPreferences(),
      },
    }));
    psnLoginWindow.webContents.on('did-navigate', tryCapture);
    psnLoginWindow.webContents.on('did-navigate-in-page', tryCapture);
    // The sign-in can finish in a request that moves no page, so the cookie jar is also looked at.
    pollTimer = setInterval(tryCapture, PSN_POLL_MS);
    // Once the code is being traded the account connects whatever the window does: its result is the answer.
    psnLoginWindow.on('closed', () => {
      if (!psnExchanging) finish({ ok: false, error: 'window-closed' });
    });
    loadSignInPage(psnLoginWindow, psnAuth().SIGN_IN_URL, () => psnExchanging && !settled, (err) => finish({ ok: false, error: errorCode(err) }));
  });
});

ipcMain.handle('xbox-pc:import', async (event) => {
  try {
    const result = await importXboxLibrary((p) => {
      if (!event.sender.isDestroyed()) event.sender.send('xbox-pc:import-progress', p);
    });
    writeAccountStamp(xboxStampName(), result);
    if (importIncomplete(result)) retryLater('xbox', refreshXboxInBackground);
    return { ok: true, result };
  } catch (err) {
    debug.log(`[xbox-pc] import failed: ${errorCode(err)}`);
    retryLater('xbox', refreshXboxInBackground);
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
});
