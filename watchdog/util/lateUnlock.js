'use strict';

/*
  Steam writes its stats file only every few minutes, so a counter achievement reaches it minutes
  after it was earned and was dropped as Outatime (#273); any save written in batches does the same.
  An unlock this Watchdog saw locked on its previous read of the same file is fresh however late it
  was written, provided it is not older than that read (minus a slack for clocks) nor than a cap.
*/

// Steam's stamp and the read are taken on two clocks, and a batch may hold an unlock made just before it.
const LATE_SLACK_S = 60;
// Past this the change is not the game writing late but a sync (Steam Cloud from another PC, a copy).
const MAX_LATE_S = 20 * 60;

/**
 * Remembers, per save file, when this Watchdog last read it and which achievements were locked then.
 * In memory only: the first read after a start, or of a new file, has no previous read to rely on.
 */
function createReadMemory() {
  const reads = new Map();
  return {
    /** @param {string} key @returns {{readAt: number, locked: Set<string>}|undefined} */
    previous: (key) => reads.get(key),
    /** @param {string} key @param {number} readAt Unix seconds @param {Iterable<string>} lockedNames */
    remember: (key, readAt, lockedNames) => {
      reads.set(key, { readAt, locked: new Set(lockedNames) });
    },
  };
}

/**
 * @param {{readAt: number, locked: Set<string>}|undefined} previousRead
 * @param {string} name  the achievement's schema name
 * @param {number} unlockTime  Unix seconds
 * @param {number} readAt  Unix seconds of this read
 * @returns {boolean} whether this unlock was seen locked last time and earned since
 */
function isObservedLateUnlock(previousRead, name, unlockTime, readAt) {
  if (!previousRead || !previousRead.locked.has(name)) return false;
  const at = Number(unlockTime);
  if (!Number.isFinite(at) || at <= 0 || at > readAt) return false;
  return at >= previousRead.readAt - LATE_SLACK_S && readAt - at <= MAX_LATE_S;
}

module.exports = { createReadMemory, isObservedLateUnlock, LATE_SLACK_S, MAX_LATE_S };
