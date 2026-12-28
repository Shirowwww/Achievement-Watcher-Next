'use strict';

/*
  The sign-in of a store whose website cookies are what AW keeps (EA, Rockstar): saved encrypted,
  put back into an in-memory session when a token is needed again, saved anew after each renewal.
  `auth()` is the store's util/*Auth.js, `idKey` the field that says which account a state is for.
*/
function createCookieSession({ loginSession, auth, authOptions, idKey }) {
  // True once the session holds the saved cookies, or a sign-in under way that they must not mix with.
  let seeded = false;
  let renewing = null;

  // A sign-out, or another account, while a request ran for this one: what it got is not written back.
  const stillSignedIn = (state) => auth().readState(authOptions())?.[idKey] === state[idKey];

  // The saved cookies back into the in-memory session, once per run.
  async function seed(state) {
    if (seeded) return;
    seeded = true;
    const jar = loginSession().cookies;
    for (const cookie of state.cookies) {
      const host = cookie.domain.replace(/^\./, '');
      // A cookie Chromium refuses (expired, malformed) is simply not there: the renewal says if it mattered.
      await jar
        .set({ url: `https://${host}${cookie.path || '/'}`, ...cookie, domain: cookie.domain.startsWith('.') ? cookie.domain : undefined })
        .catch(() => {});
    }
  }

  const cookies = () => loginSession().cookies.get({}).catch(() => []);

  // The store rotates its cookies on renewal: the jar as it is now is what gets saved.
  async function save(state, extra = {}) {
    const kept = auth().keepCookies(await cookies());
    if (state.cookies && !stillSignedIn(state)) return;
    if (kept.length) auth().writeState(authOptions(), { ...state, ...extra, cookies: kept, needsReconnect: false });
  }

  const markReconnect = (state) => auth().writeState(authOptions(), { ...state, needsReconnect: true });

  // One renewal at a time: a scan or an import asks for several things at once.
  function renewOnce(renew) {
    if (!renewing) renewing = renew().finally(() => (renewing = null));
    return renewing;
  }

  async function signOut() {
    auth().clear(authOptions());
    seeded = false;
    await loginSession().clearStorageData();
  }

  // A reconnect starts from a clean session, so an old sign-in is not taken for the new one.
  async function startSignIn() {
    await loginSession().clearStorageData().catch(() => {});
    seeded = true;
  }

  // A cancelled reconnect emptied the session: the saved one goes back in at the next need.
  function endSignIn(result) {
    if (!result.ok) seeded = false;
  }

  return { cookies, endSignIn, markReconnect, renewOnce, save, seed, signOut, startSignIn, stillSignedIn };
}

module.exports = { createCookieSession };
