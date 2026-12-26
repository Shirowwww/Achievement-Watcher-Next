'use strict';

/*
  Which unlocks get a screenshot or a clip, and the size past which the app warns about them. Loaded
  by the Settings page, the main process and the Watchdog, so it requires only rarityTiers.js.
*/

const rarityTiers = require('./rarityTiers.js');

// 'common' is an unlock the popup shows without a tier; trophy grading has none.
const TIERS = ['common', 'bronze', 'silver', 'gold', 'platinum'];
const WARN_SIZES_GB = [0, 5, 10, 20, 50, 100, 200];
const GIGABYTE = 1024 ** 3;

// The chosen tiers as a comma list, '' for every unlock: choosing all or none says nothing else.
function normalizeTiers(value) {
  const asked = String(Array.isArray(value) ? value.join(',') : value == null ? '' : value).split(',');
  const chosen = TIERS.filter((tier) => asked.some((one) => one.trim() === tier));
  return chosen.length === TIERS.length ? '' : chosen.join(',');
}

function normalize(souvenir = {}) {
  const size = Number(souvenir.sizeWarnGb);
  return {
    screenshotTiers: normalizeTiers(souvenir.screenshotTiers),
    clipTiers: normalizeTiers(souvenir.clipTiers),
    sizeWarnGb: WARN_SIZES_GB.includes(size) ? size : 0,
  };
}

// The tier an unlock counts as, the one its popup is coloured with.
function tierOfUnlock(message, grading) {
  const { mode, thresholds } = grading || rarityTiers.gradingFrom({});
  const percent = message.rarityPercent == null || message.rarityPercent === '' ? message.unlockRate : message.rarityPercent;
  return rarityTiers.notificationTier({ percent, type: message.notificationType, mode, thresholds, grade: message.trophyGrade }) || 'common';
}

// Trophy grading has no 'common': alone, it is a choice made under the other grading, not "none".
const wants = (tiers, tier, trophies) => {
  const chosen = normalizeTiers(tiers).split(',').filter((one) => one && !(trophies && one === 'common'));
  return !chosen.length || chosen.includes(tier);
};

/**
 * Whether an unlock may be photographed and clipped, by its rarity alone.
 * @param {object} message  the notification
 * @param {{ screenshotTiers?: string, clipTiers?: string, grading?: object }} souvenir
 */
function capturesFor(message, souvenir) {
  const { screenshotTiers, clipTiers, grading } = souvenir || {};
  const tier = tierOfUnlock(message || {}, grading);
  const trophies = Boolean(grading) && grading.mode === rarityTiers.MODE_TROPHY;
  return { screenshot: wants(screenshotTiers, tier, trophies), clip: wants(clipTiers, tier, trophies) };
}

module.exports = { TIERS, WARN_SIZES_GB, GIGABYTE, normalizeTiers, normalize, tierOfUnlock, capturesFor };
