'use strict';

const WINDOW_MS = 5000;

/*
  Whether a popup was just shown: with the app open, one unlock can reach it twice. Two copies of a
  game may name an achievement differently, so the texts are compared, but two achievements of one
  game that read the same (secret ones, tiers) are both announced.
*/
function createDuplicateGuard({ now = Date.now } = {}) {
  const recent = new Map();
  return (data) => {
    const progress = data.progress ? `${data.progress.current || 0}/${data.progress.max || 0}` : '';
    const key = [data.displayName || '', data.description || '', data.iconPath || data.icon || '', progress].join('\x01');
    const at = now();
    for (const [other, seen] of recent) if (at - seen.at >= WINDOW_MS || seen.at > at) recent.delete(other);
    const last = recent.get(key);
    const { appid = '', achievementId = '' } = data;
    const ids = new Set(last ? last.ids : []);
    const another = Boolean(last && achievementId && last.appid === appid && last.ids.size && !ids.has(achievementId));
    if (achievementId) ids.add(achievementId);
    recent.set(key, { at, appid, ids });
    return Boolean(last) && !another;
  };
}

module.exports = { createDuplicateGuard };
