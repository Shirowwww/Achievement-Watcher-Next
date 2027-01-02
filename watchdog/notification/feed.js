'use strict';

// What the local broadcast (websocket.js) carries for one notification, a real one or a test.

// A counter worth showing, clamped, with its percentage; null for none.
function normalizeProgress(progress) {
  if (!progress) return null;
  const max = Number(progress.max);
  if (!Number.isFinite(max) || max <= 1) return null;
  const currentRaw = Number(progress.current);
  const current = Math.max(0, Math.min(max, Number.isFinite(currentRaw) ? currentRaw : 0));
  const percent = Math.max(0, Math.min(100, Math.floor((current / max) * 100)));
  return { current, max, percent };
}

// The bar a popup shows: a counter's own progress, or the game's achievements on a playtime popup.
function shownProgress(message) {
  const game = message.notificationType === 'playtime' ? message.gameProgress : null;
  return normalizeProgress(game ? { current: game.unlocked, max: game.total } : message.progress);
}

/*
  Additive only: every field the feed has always carried keeps its name and meaning, since
  third-party clients are written against it. The kind of event, the game artwork, its counts and DLC,
  and `silent` (playtime is) let a client paint a card the way the app does.
*/
function feedPayload(message) {
  const notification = {
    appID: message.appid,
    game: message.gameDisplayName,
    achievement: message.achievementName,
    displayName: message.achievementDisplayName,
    description: message.achievementDescription,
    rarityPercent: message.rarityPercent,
    unlockRate: message.unlockRate ?? undefined,
    trophyGrade: message.trophyGrade || undefined,
    icon: message.icon,
    gameIcon: message.gameIcon,
    image: message.image,
    notificationType: message.notificationType || (message.progress ? 'progress' : 'achievement'),
    source: message.source,
    silent: message.silent === true,
    time: message.time,
  };
  const counts = message.gameProgress;
  if (counts && counts.total > 0) Object.assign(notification, { gameUnlocked: counts.unlocked, gameTotal: counts.total });
  const dlc = message.dlcSet;
  if (dlc && dlc.name) Object.assign(notification, { dlcName: dlc.name, dlcUnlocked: dlc.unlocked, dlcTotal: dlc.total });
  const progress = shownProgress(message);
  if (progress) notification.progress = progress;
  return notification;
}

module.exports = { feedPayload, normalizeProgress, shownProgress };
