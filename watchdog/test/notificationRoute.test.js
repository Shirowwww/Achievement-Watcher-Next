'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const policy = require(path.join(__dirname, '..', 'notification', 'transportPolicy.js'));
const route = require(path.join(__dirname, '..', '..', 'app', 'util', 'notificationRoute.js'));

const healthy = (overrides = {}) => ({ overlayHost: 'ipc', overlayHidden: false, remembered: null, ...overrides });
const plan = (mode, routeName, signals = healthy()) => policy.planDelivery({ mode, route: routeName, signals });

test.beforeEach(() => policy._reset());

test('the auto route plans exactly as before, in every mode and signal set', () => {
  const cases = [
    ['auto', healthy()],
    ['overlay', healthy()],
    ['toast', healthy()],
    ['both', healthy()],
    ['auto', healthy({ overlayHost: 'spawn' })],
    ['auto', healthy({ toastHidden: true, deckyReady: true })],
    ['auto', healthy({ toastHidden: true, deckyListening: true })],
    ['auto', healthy({ toastHidden: true })],
  ];
  for (const [mode, signals] of cases) {
    assert.deepEqual(plan(mode, 'auto', signals), policy.planDelivery({ mode, signals }), `${mode} ${JSON.stringify(signals)}`);
  }
});

test('the decky route sends the Steam toast through the bridge, with the popup only as its fallback', () => {
  const result = plan('toast', 'decky', healthy({ deckyReady: true }));
  assert.equal(result.decky, true);
  assert.equal(result.fallbackToOverlay, true);
  assert.equal(result.overlay, false);
  assert.equal(result.toast, false);
});

test('the decky route without a plugin still shows one notification', () => {
  const popup = plan('auto', 'decky', healthy());
  assert.equal(popup.overlay, true);
  assert.equal(popup.toast, false);
  assert.equal(popup.reason, policy.REASON.ROUTE_DECKY_MISSING);
  const toast = plan('auto', 'decky', healthy({ overlayHost: 'spawn' }));
  assert.equal(toast.toast, true);
  assert.equal(toast.overlay, false);
});

test('the popup route overrides a toast mode and keeps one fallback on a definite failure', () => {
  const result = plan('toast', 'popup');
  assert.equal(result.overlay, true);
  assert.equal(result.toast, false);
  assert.equal(result.fallbackToToast, true);
  assert.equal(result.reason, policy.REASON.ROUTE_POPUP);
  assert.equal(plan('auto', 'popup', healthy({ toastHidden: true })).fallbackToToast, false, 'Game Mode has no system notification to fall back to');
});

test('the system route sends only the system notification, except in Game Mode', () => {
  const result = plan('overlay', 'system');
  assert.equal(result.toast, true);
  assert.equal(result.overlay, false);
  assert.equal(result.reason, policy.REASON.ROUTE_SYSTEM);
  const gameMode = plan('auto', 'system', healthy({ toastHidden: true }));
  assert.equal(gameMode.toast, false);
  assert.equal(gameMode.overlay, true);
});

test('each notification falls into one profile, most specific first', () => {
  assert.equal(route.profileOf({ notificationType: 'playtime' }), 'playtime');
  assert.equal(route.profileOf({ progress: { current: 1, max: 5 } }), 'progress');
  assert.equal(route.profileOf({ notificationType: 'platinum', rarityPercent: 2 }), 'platinum');
  assert.equal(route.profileOf({ rarityPercent: 4.5, source: 'Xenia' }), 'rare');
  assert.equal(route.profileOf({ rarityPercent: '' }), 'main');
  assert.equal(route.profileOf({ source: 'Xenia' }), 'xenia');
  assert.equal(route.profileOf({ source: 'RPCS3' }), 'rpcs3');
  assert.equal(route.profileOf({}), 'main');
});

test('the first read migrates every profile to auto, then keeps the saved choices', () => {
  const migrated = route.normalizeRoutes({ main: 'system' });
  assert.equal(migrated.version, route.VERSION);
  for (const profile of route.PROFILES) assert.equal(migrated[profile], 'auto', profile);
  const kept = route.normalizeRoutes({ ...migrated, main: 'system', rare: 'decky', playtime: 'bogus', version: String(route.VERSION) });
  assert.equal(kept.main, 'system');
  assert.equal(kept.rare, 'decky');
  assert.equal(kept.playtime, 'auto');
  assert.equal(route.routeFor({ rarityPercent: 3 }, kept), 'decky');
  assert.equal(route.routeFor({}, null), 'auto');
});
