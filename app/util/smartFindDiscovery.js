'use strict';

// Folder checks are a handful of directory listings each: a few at once, not one disk queue each.
const CHECK_CONCURRENCY = 6;

// Runs the tasks handed to it with at most `max` in flight, in the order they were handed in.
function limiter(max) {
  let active = 0;
  const queue = [];
  const next = () => {
    if (active >= max || queue.length === 0) return;
    active += 1;
    const { task, resolve, reject } = queue.shift();
    task()
      .then(resolve, reject)
      .finally(() => {
        active -= 1;
        next();
      });
  };
  return (task) =>
    new Promise((resolve, reject) => {
      queue.push({ task, resolve, reject });
      next();
    });
}

/*
  Smart Find's walks and folder checks, with nothing of the window in them, so the scan host can
  run them. Both searches run together, and a save folder is checked as soon as the search names it
  rather than after the library walks end. The save folders come back in the order they were found,
  each with the verdict of userDir.check(); a failed check refuses that folder alone, with the reason.
*/
async function discoverSmartFolders({ userDir, libraryDirs }) {
  const limit = limiter(CHECK_CONCURRENCY);
  const verdicts = new Map();
  const verdictOf = (entry) => {
    if (!verdicts.has(entry)) {
      verdicts.set(
        entry,
        limit(async () => {
          try {
            return { entry, accepted: await userDir.check(entry.path) };
          } catch (err) {
            return { entry, accepted: false, error: String((err && err.message) || err) };
          }
        })
      );
    }
    return verdicts.get(entry);
  };
  const [found, libraryEntries] = await Promise.all([userDir.findEntries({ onFound: (entry) => void verdictOf(entry) }), libraryDirs.findEntries()]);
  const saveEntries = await Promise.all(found.map(verdictOf));
  return { saveEntries, libraryEntries };
}

module.exports = { discoverSmartFolders };
