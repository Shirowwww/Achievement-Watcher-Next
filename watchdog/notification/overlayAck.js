'use strict';

// An overlay popup isn't drawn here: the args go over IPC and the app reports back what happened
// (see init.js reportNotificationOutcome) - 'accepted' (usable preset exists) then 'rendered'
// (loaded or not). Delivery waits only for 'accepted' and falls back to toast solely on explicit
// ok:false; a missing answer ('unknown') never retries - it just downgrades the NEXT event's transport.

const RESULT = { ACCEPTED: 'accepted', REJECTED: 'rejected', UNKNOWN: 'unknown' };

// How long an answer stays available after the request. Entries are kept rather than cleared on the
// first report so a reply that beats its own wait still counts (see wait() below); the TTL is what
// stops the map growing over a long session.
const ENTRY_TTL_MS = 60000;
const DEFAULT_TIMEOUT_MS = 3000;
// From the popup's window showing (stage 'rendered') to its text: the app gives up at 15 s itself.
const PAINT_TIMEOUT_MS = 20000;
// Popups are shown one at a time, so one can wait behind several others before its window opens.
const QUEUE_LIMIT_MS = 10 * 60 * 1000;
// whenPainted's answer when the app says the popup never painted its text.
const PAINT_FAILED = 'failed:';

let sequence = 0;
const pending = new Map();
const listeners = new Set();

function nextId() {
  sequence += 1;
  return `${process.pid}-${Date.now().toString(36)}-${sequence}`;
}

// `meta` travels with the acknowledgement so a late render failure can still be attributed to its game.
function track(id, meta = {}) {
  const entry = { meta, settle: null, at: Date.now() };
  entry.expiry = setTimeout(() => pending.delete(id), ENTRY_TTL_MS);
  if (typeof entry.expiry.unref === 'function') entry.expiry.unref();
  pending.set(id, entry);
  return id;
}

// Resolves 'accepted' | 'rejected' | 'unknown'. Never rejects: a delivery decision must not depend
// on error handling around it.
function wait(id, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const entry = pending.get(id);
  if (!entry) return Promise.resolve(RESULT.UNKNOWN);
  // The answer can be here already - a local IPC round trip is fast, and a request rejected inside
  // this process is answered on the spot. Losing it because nobody was waiting yet would turn a
  // known failure into "no report", i.e. into a notification the user never gets.
  if (entry.result) return Promise.resolve(entry.result);
  return new Promise((resolve) => {
    // Deliberately not unref'd, unlike the TTL timer above: this one is the answer. Left unref'd it
    // lets the event loop drain while a caller is still awaiting, and the promise never settles.
    const timer = setTimeout(() => {
      entry.settle = null;
      resolve(RESULT.UNKNOWN);
    }, timeoutMs);
    entry.settle = (value) => {
      clearTimeout(timer);
      entry.settle = null;
      resolve(value);
    };
  });
}

function report(id, result = {}) {
  const entry = pending.get(id);
  const stage = String(result.stage || '');
  const ok = result.ok === true;

  if (entry) {
    const outcome = ok ? RESULT.ACCEPTED : RESULT.REJECTED;
    // Entries are only ever dropped by their TTL: a result kept for the full window is what lets a
    // reply that arrives before (or after) the wait still count.
    entry.result = outcome;
    if (entry.settle) entry.settle(outcome);
  }

  const payload = { id, stage, ok, reason: String(result.reason || ''), meta: (entry && entry.meta) || {} };
  for (const listener of listeners) {
    try {
      listener(payload);
    } catch {
      /* a health listener must never break delivery */
    }
  }
}

function onResult(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/*
  Resolves once the app says the popup's text is on screen ('painted'), at once when it says no
  popup will appear, or timeoutMs after its window showed, since a souvenir taken late beats one
  never taken. The wait in the queue does not count: a popup behind others (a platinum always comes
  right after an unlock) used to time out before it was even drawn. A popup whose window never
  opened within queueLimitMs gets no souvenir. Subscribe before sending the request.
*/
function whenPainted(id, timeoutMs = PAINT_TIMEOUT_MS, queueLimitMs = QUEUE_LIMIT_MS) {
  return new Promise((resolve) => {
    let unsubscribe = () => {};
    let timer = null;
    const wait = (ms, answer) => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        unsubscribe();
        resolve(answer);
      }, ms);
    };
    wait(queueLimitMs, `${PAINT_FAILED}never-shown`);
    unsubscribe = onResult((result) => {
      if (result.id !== id) return;
      const noPopup = !result.ok && (result.stage === 'accepted' || result.stage === 'rendered');
      if (result.stage === 'rendered' && result.ok) return wait(timeoutMs, 'timeout');
      if (result.stage !== 'painted' && !noPopup) return;
      clearTimeout(timer);
      unsubscribe();
      // A popup that never painted its text: no souvenir of it (PAINT_FAILED prefix).
      if (!noPopup && result.ok === false) resolve(`${PAINT_FAILED}${result.reason || 'not-painted'}`);
      else resolve(noPopup ? 'no-popup' : result.reason || 'painted');
    });
  });
}

function _reset() {
  for (const entry of pending.values()) clearTimeout(entry.expiry);
  pending.clear();
  listeners.clear();
  sequence = 0;
}

module.exports = { nextId, track, wait, report, onResult, whenPainted, RESULT, DEFAULT_TIMEOUT_MS, PAINT_TIMEOUT_MS, QUEUE_LIMIT_MS, PAINT_FAILED, _reset };
