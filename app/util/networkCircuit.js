'use strict';

/*
  A host that just proved itself unreachable isn't worth asking again for every game: a user log
  showed a 210s offline scan where every appid spent ~10s failing DNS then 30s hitting the
  per-game load timeout. The breaker turns that into one failure the rest of the scan reads.
*/

// Both plain fetch and Chromium report an unreachable host, each in its own spelling. Matching only
// the fetch names left the browser fallback unable to open the breaker.
function isSteamTransportFailure(err) {
  const text = String((err && (err.code || err.message)) || err || '').toLowerCase();
  return /enotfound|name_not_found|name_not_resolved|internet_disconnected|err_connection|address_unreachable|proxy_connection|eai_again|econnrefused|econnreset|etimedout|timeout|fetch failed|network|socket|dns/.test(
    text
  );
}

/*
  failureLimit consecutive counted failures open the breaker for cooldownMs. Any success closes it
  at once: a reachable host is proof, and waiting out a cooldown that no longer applies would be a
  worse error than the one being avoided.
*/
function createNetworkCircuit({ failureLimit = 2, cooldownMs = 5 * 60 * 1000, shouldCount = () => true, now = () => Date.now() } = {}) {
  let failures = 0;
  let skipUntil = 0;

  return {
    cooldownMs,
    unavailable() {
      return now() < skipUntil;
    },
    // True only on the call that opens the breaker, so the caller can log it once.
    recordFailure(err) {
      if (!shouldCount(err)) return false;
      failures += 1;
      if (failures < failureLimit) return false;
      failures = 0;
      skipUntil = now() + cooldownMs;
      return true;
    },
    // A host that answered "wait" (429, a block) is skipped for that long, whatever the count.
    pause(ms) {
      skipUntil = Math.max(skipUntil, now() + Math.max(0, Number(ms) || 0));
    },
    remainingMs() {
      return Math.max(0, skipUntil - now());
    },
    recordSuccess() {
      failures = 0;
      skipUntil = 0;
    },
    reset() {
      failures = 0;
      skipUntil = 0;
    },
  };
}

// Retry-After is either a number of seconds or an HTTP date; 0 when absent or unreadable.
function retryAfterToMs(value, now = Date.now()) {
  const text = String(value ?? '').trim();
  if (!text) return 0;
  if (/^\d+$/.test(text)) return Number(text) * 1000;
  const at = Date.parse(text);
  return Number.isFinite(at) ? Math.max(0, at - now) : 0;
}

// A socket-inactivity timeout does not bound DNS, TLS or a trickling body: this bounds the whole call.
function withDeadline(promise, ms, message) {
  let timer;
  const expired = new Promise((_, reject) => {
    timer = setTimeout(() => reject(Object.assign(new Error(message), { code: 'ETIMEDOUT' })), ms);
  });
  return Promise.race([promise, expired]).finally(() => clearTimeout(timer));
}

module.exports = { createNetworkCircuit, isSteamTransportFailure, retryAfterToMs, withDeadline };
