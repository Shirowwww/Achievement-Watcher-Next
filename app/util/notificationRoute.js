'use strict';

const { emulatorPlatformOf } = require('./sourceIdentity.js');

/*
  Linux only: how each kind of notification is delivered. `auto` is the behaviour AW always had (the
  Notifications mode decides, and in Steam's Game Mode the Decky plugin's Steam toast wins when it is
  there); `popup` is AW's animated popup, `decky` the Steam toast drawn by the Decky plugin, `system`
  the desktop's own notification. Windows never reads this section.
*/

const ROUTES = ['auto', 'popup', 'decky', 'system'];
const PROFILES = ['main', 'rare', 'platinum', 'xenia', 'rpcs3', 'shadps4', 'kytyps5', 'progress', 'playtime'];
const EMULATORS = ['xenia', 'rpcs3', 'shadps4', 'kytyps5'];
// Bumped only with a migration that moves saved choices to a new meaning.
const VERSION = 1;

function normalizeRoute(value) {
  const route = String(value || '').toLowerCase();
  return ROUTES.includes(route) ? route : 'auto';
}

/*
  The `[notification_route]` section, filled and kept valid. The first time it is read every profile
  gets `auto`, which is what the app did before the section existed: nobody's notifications move on
  update. A later version can migrate from the stored `version` without guessing.
*/
function normalizeRoutes(section) {
  const source = section && typeof section === 'object' && !Array.isArray(section) ? section : {};
  const routes = { version: VERSION };
  for (const profile of PROFILES) routes[profile] = Number(source.version) === VERSION ? normalizeRoute(source[profile]) : 'auto';
  return routes;
}

const isFiniteRate = (value) => value != null && value !== '' && Number.isFinite(Number(value));

// The profile one notification belongs to, most specific first, like its sound (notificationSounds.js).
function profileOf(message = {}) {
  const type = String(message.notificationType || '').toLowerCase();
  if (type === 'playtime') return 'playtime';
  if (type === 'progress' || (message.progress && type !== 'platinum')) return 'progress';
  if (type === 'platinum') return 'platinum';
  if (isFiniteRate(message.rarityPercent)) return 'rare';
  const emulator = emulatorPlatformOf(message.source || '');
  return EMULATORS.includes(emulator) ? emulator : 'main';
}

function routeFor(message, routes) {
  return normalizeRoute(routes && routes[profileOf(message)]);
}

module.exports = { ROUTES, PROFILES, VERSION, normalizeRoute, normalizeRoutes, profileOf, routeFor };
