'use strict';

/*
  Progress popups for the games a live watcher follows (Switch emulators and cards, recompiled
  ports, GTA VI, EA, Xbox), by the rules a save-file game follows in watchdog.js: the library takes
  a counter that moved at once, and the popup waits for the user's settings.
*/

const { iconPathOf } = require('./iconPath.js');
const { reachesProgressMilestone, onePopupPerStat } = require('./progressMilestone.js');
const { notifyOptions, unlockRarity } = require('../notification/notifyOptions.js');

// One save can move dozens of counters: the closest to their goal pop, the others only move in the library.
const MAX_POPUPS_PER_CHANGE = 3;

const rounded = (value) => Math.round(value * 100) / 100;

// A toast draws no SVG, and a picture still online goes as its address.
function pictureOf(icon) {
  const picture = iconPathOf({ icon }) || (/^https?:/i.test(String(icon || '')) ? String(icon) : '');
  return picture && !/\.svg$/i.test(picture) ? picture : undefined;
}

/**
 * Remembers each game's counters and tells which went up. A counter never seen, or whose goal
 * changed, is noted without a word: nothing says it moved just now. The highest value stays: a save
 * read while a file of it is locked shows less, and the next read would tell the old progress again.
 */
function createProgressTracker() {
  const seen = new Map();
  return {
    knows: (key) => seen.has(key),
    /**
     * @param {string} key the game, or the player's copy of it
     * @param {{ id: string, current: number, max: number }[]} counters those of its locked achievements
     * @returns {{ id: string, previous: number, current: number, max: number }[]}
     */
    moved(key, counters) {
      const before = seen.get(key) || new Map();
      const highest = new Map(before);
      for (const counter of counters) {
        const last = before.get(counter.id);
        if (!last || last.max !== counter.max || last.current < counter.current) highest.set(counter.id, counter);
      }
      seen.set(key, highest);
      return counters.flatMap((counter) => {
        const last = before.get(counter.id);
        return last && last.max === counter.max && last.current < counter.current ? [{ ...counter, previous: last.current }] : [];
      });
    },
  };
}

function popupPayload(event, schema, described, { id, current, max }, options) {
  const img = schema.img || {};
  return {
    gameDisplayName: schema.name,
    gameIcon: pictureOf(img.icon),
    image: pictureOf(img.header),
    ...event,
    achievementName: id,
    achievementDisplayName: described.displayName,
    achievementDescription: described.description,
    // Only the rate: a progress popup has no tier, so no rare styling follows.
    unlockRate: unlockRarity(described.rarityPct, options).unlockRate,
    icon: pictureOf(described.icon),
    progress: { current: rounded(current), max: rounded(max) },
  };
}

/**
 * The `notifyProgress` a watcher is handed.
 * @param {Function} notify the bare notifier: a counter takes no souvenir, platinum or unlock report
 * @param {{ getOptions: Function, getToastId: Function, report: Function, isMuted: Function }} deps
 * @returns {(event: object, moved: object[], readSchema: () => Promise<object>) => Promise<void>}
 *   `event` is what every popup of the source carries (appid, source), `readSchema` the game's list
 */
function createProgressNotify(notify, { getOptions, getToastId, report, isMuted }) {
  return async (event, moved, readSchema) => {
    for (const { id, current, max } of moved) report(event, id, current, max);
    const options = getOptions();
    const { notifyOnProgress, progressStep } = options.notification;
    if (!notifyOnProgress || isMuted(event.appid)) return;
    // A counter at its goal is an unlock on its way, which has its own popup.
    const due = onePopupPerStat(moved.filter(({ previous, current, max }) => current < max && reachesProgressMilestone(previous, current, max, progressStep)))
      .toSorted((a, b) => b.current / b.max - a.current / a.max)
      .slice(0, MAX_POPUPS_PER_CHANGE);
    if (due.length === 0) return;
    const schema = await readSchema();
    const byId = new Map(schema.achievement.list.map((entry) => [String(entry.name), entry]));
    for (const counter of due) {
      const described = byId.get(counter.id);
      if (!described) continue;
      const payload = popupPayload(event, schema, described, counter, options);
      await notify(payload, notifyOptions(options, { toastId: getToastId(), attribution: payload.gameDisplayName, sound: false, rumble: false }));
    }
  };
}

module.exports = { MAX_POPUPS_PER_CHANGE, createProgressTracker, createProgressNotify };
