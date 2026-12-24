'use strict';

/*
  Asks the app for something only the Epic sign-in can answer. The app alone reads and renews the
  account's tokens: two processes renewing the same one could sign the account out.
*/

const REPLY_TIMEOUT_MS = 30000;

function createEpicAccountRequest({ send, timeoutMs = REPLY_TIMEOUT_MS }) {
  const pending = new Map();
  let lastId = 0;

  function ask(request) {
    return new Promise((resolve, reject) => {
      lastId += 1;
      const id = lastId;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error('the app did not answer'));
      }, timeoutMs);
      pending.set(id, { resolve, timer });
      if (send({ epicAccount: { id, request } })) return;
      clearTimeout(timer);
      pending.delete(id);
      reject(new Error('the app cannot be reached'));
    });
  }

  // The app's reply, routed here by the message handler of watchdog.js.
  function answer({ id, result } = {}) {
    const waiting = pending.get(id);
    if (!waiting) return;
    pending.delete(id);
    clearTimeout(waiting.timer);
    waiting.resolve(result || {});
  }

  return { status: () => ask(null), fetchJson: (request) => ask(request), answer };
}

module.exports = { createEpicAccountRequest };
