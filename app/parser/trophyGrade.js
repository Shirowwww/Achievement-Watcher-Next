'use strict';

// The PlayStation trophy type letter (P/G/S/B in a TROPCONF/TROP.SFM entry) as the grade the popup is
// painted in. One table for the RPCS3, ShadPS4 and KytyPS5 watchers.
const TROPHY_GRADES = { P: 'platinum', G: 'gold', S: 'silver', B: 'bronze' };

const MEDALS = ['bronze', 'silver', 'gold', 'platinum'];
// TrophyNX gives platinum medals to ordinary achievements, several in one list. A 'P' in a list is
// the trophy that completes its game, so these are listed with the gold ones.
const MEDAL_TYPES = { bronze: 'B', silver: 'S', gold: 'G', platinum: 'G' };

// The letter a list entry carries for a Switch medal, undefined without one.
const medalType = (medal) => MEDAL_TYPES[medal];

// TrophyNX's medal for an achievement: its own tier, else from its points (overlay_data.cpp tierFor).
function medalOf(achievement) {
  if (MEDALS.includes(achievement && achievement.tier)) return achievement.tier;
  const points = Number(achievement && achievement.points) || 0;
  return points <= 10 ? 'bronze' : points <= 25 ? 'silver' : points <= 50 ? 'gold' : 'platinum';
}

function trophyGradeOf(type) {
  return TROPHY_GRADES[type] || undefined;
}

// A real platinum trophy takes the platinum popup the app shows at 100%, unless that one is turned off.
function platinumFields(type, options) {
  const wanted = !(options && options.notification && options.notification.platinum === false);
  // A 'P' trophy is the console's own platinum: its name and icon are the real ones.
  return type === 'P' && wanted ? { notificationType: 'platinum', realPlatinum: true } : {};
}

module.exports = { trophyGradeOf, platinumFields, medalOf, medalType };
