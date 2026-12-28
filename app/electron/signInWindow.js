'use strict';

/*
  Opens a sign-in page. Chromium also calls a load failed (ERR_ABORTED) when another navigation took
  its place: a click before the page had finished, or a redirect made by its script. The sign-in goes
  on in the window then, so only a real failure is reported. While `trading()`, the store is answering
  about the account, which connects whatever the page did: the failure only counts if it refuses.
*/
function loadSignInPage(win, url, trading, onFailure) {
  win.loadURL(url).catch(async (err) => {
    if (!err || err.code !== 'ERR_ABORTED') {
      while (trading()) await new Promise((resolve) => setTimeout(resolve, TRADE_CHECK_MS));
      return onFailure(err);
    }
    // Shown now: were the next page never to paint, there would be no window left to close.
    if (!win.isDestroyed()) win.show();
  });
}

const TRADE_CHECK_MS = 200;
// How long a signed-in window waits before asking again a store that could not be reached.
const TRADE_RETRY_MS = 10 * 1000;

module.exports = { TRADE_RETRY_MS, loadSignInPage };
