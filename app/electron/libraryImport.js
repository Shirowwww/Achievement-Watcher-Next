'use strict';

const { errorCode } = require('./signInWindow.js');
const { isDue } = require('../util/accountStamp.js');

const LIBRARY_TTL_MS = 6 * 60 * 60 * 1000;

/*
  The library of a connected account (Ubisoft, GOG), imported on a click or by a scan. No timer: a
  scan asks through `refresh`, which imports again only when the cached copy is older than
  LIBRARY_TTL_MS and the scan is the refresh pass's own.

  `channels` are spelled out by the store, so that a search for one finds who sends it.
  `auth()` and `library()` are the store's util/*Auth.js and parser/*Account.js; `connect()` gives the
  account to import for (at least its userId) or throws the store's error code; `fetchLibrary(account,
  { previous, lang, onProgress })` asks the store.
*/
function createLibraryImport({ store, channels, auth, library, userData, lang, getMainWindow, log, connect, fetchLibrary }) {
  const signedInUser = () => auth().readState({ userDataDir: userData() });
  let importing = null;

  function notifyChanged() {
    const win = getMainWindow();
    if (win && !win.isDestroyed()) win.webContents.send(channels.changed);
  }

  async function importNow(sender) {
    const account = await connect();
    const previous = library().readLibrary(userData());
    const onProgress = (p) => {
      if (sender && !sender.isDestroyed()) sender.send(channels.progress, p);
    };
    const result = await fetchLibrary(account, { previous, lang: lang(), onProgress });
    // Signed out (or into another account) while this ran: what it fetched belongs to nobody now.
    if (signedInUser()?.userId !== account.userId) throw Object.assign(new Error(`${store}-not-connected`), { code: `${store}-not-connected` });
    const changed = library().libraryDigest(result) !== library().libraryDigest(previous);
    library().writeLibrary(userData(), result);
    log(`library: ${result.owned} owned game(s), ${result.games.length} with achievements${changed ? '' : ', unchanged'}`);
    return { owned: result.owned, games: result.games.length, changed };
  }

  // A second click, or a scan asking while an import runs, joins it.
  function run(sender) {
    if (!importing) importing = importNow(sender).finally(() => (importing = null));
    return importing;
  }

  /*
    Fetched again only when stale, for another account or another language. A scan that keeps expired
    copies (`keepExpired`) leaves a stale but usable copy to the refresh pass's own scan.
  */
  async function refresh({ keepExpired = false } = {}) {
    const state = signedInUser();
    // An import already running (a sign-in, a click) reports its own result.
    if (!state || state.needsReconnect || importing) return { ok: true, skipped: true };
    const cached = library().readLibrary(userData());
    const usable = cached && cached.userId === state.userId && cached.locale === library().localeFor(lang());
    if (usable && (keepExpired || !isDue(cached.fetchedAt, LIBRARY_TTL_MS))) return { ok: true, skipped: true };
    const result = await run(null);
    if (result.changed) notifyChanged();
    return { ok: true, result };
  }

  async function onRefresh(_event, options) {
    try {
      return await refresh({ keepExpired: !!(options && options.keepExpired === true) });
    } catch (err) {
      log(`refresh stopped: ${errorCode(err)}`);
      return { ok: false, error: errorCode(err) };
    }
  }

  async function onImport(event) {
    try {
      return { ok: true, result: await run(event.sender) };
    } catch (err) {
      log(`import stopped: ${errorCode(err)}`);
      return { ok: false, error: errorCode(err) };
    }
  }

  return { notifyChanged, onImport, onRefresh };
}

module.exports = { createLibraryImport };
