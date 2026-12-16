'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  sourcePlatform,
  resolvePreset,
  resolveAvailablePreset,
  legacyPresetAlias,
  presetPriority,
  isPlaytimePreset,
  playtimePhaseOf,
  playtimePresetFor,
  playtimePresetValues,
  DEFAULT_PRESET,
} = require('../../app/util/notificationPreset.js');
const placement = require('../../app/util/notificationPlacement.js');

const presets = {
  main: 'Default',
  xenia: 'Xenia',
  rpcs3: 'RPCS3',
  shadps4: 'ShadPS4',
};

test('sourcePlatform recognizes emulator source labels', () => {
  assert.equal(sourcePlatform('RPCS3 Emulator'), 'rpcs3');
  assert.equal(sourcePlatform('ShadPS4 Emulator'), 'shadps4');
  // A recompiled Xbox 360 game follows the preset chosen for the Xbox 360.
  assert.equal(sourcePlatform('Xbox 360 Recomp'), 'xenia');
  assert.equal(sourcePlatform('Xenia Emulator'), 'xenia');
  // Likewise a recompiled PS4 game follows shadPS4, and Kyty has its own PlayStation 5 line.
  assert.equal(sourcePlatform('PS4 Recomp'), 'shadps4');
  assert.equal(sourcePlatform('KytyPS5 Emulator'), 'kytyps5');
  assert.equal(sourcePlatform('GBE Fork'), null);
  assert.equal(sourcePlatform(''), null);
});

test('platform preset applies to its source', () => {
  assert.equal(resolvePreset({ presets, source: 'RPCS3 Emulator' }), 'RPCS3');
  assert.equal(resolvePreset({ presets, source: 'Xenia Emulator' }), 'Xenia');
  assert.equal(resolvePreset({ presets, source: 'ShadPS4 Emulator' }), 'ShadPS4');
  assert.equal(resolvePreset({ presets, source: 'Steam (user)' }), 'Default');
});

/*
  There is no per-type preset any more: a rare unlock and a 100% completion are states the chosen
  preset paints itself, so the platform preset must win for every kind of notification.
*/
test('the platform preset applies whatever kind of notification it is', () => {
  assert.equal(resolvePreset({ presets, source: 'RPCS3 Emulator', notificationType: 'platinum' }), 'RPCS3');
  assert.equal(resolvePreset({ presets, source: 'RPCS3 Emulator', rarityPercent: 5 }), 'RPCS3');
  assert.equal(resolvePreset({ presets, source: 'Xenia Emulator', rarityPercent: 8, notificationType: 'playtime' }), 'Xenia');
});

test('missing platform override falls back to main', () => {
  assert.equal(resolvePreset({ presets: { main: 'Default' }, source: 'Xenia Emulator' }), 'Default');
  assert.equal(resolvePreset({}), DEFAULT_PRESET);
});

test('a per-game override wins over platform and global presets', () => {
  assert.equal(
    resolvePreset({ presets: { ...presets, game: 'Cover' }, source: 'RPCS3 Emulator' }),
    'Cover'
  );
});

test('a deleted per-game preset falls through to platform and then global', () => {
  const available = new Set(['RPCS3', 'Default']);
  assert.equal(
    resolveAvailablePreset(
      { presets: { ...presets, game: 'Deleted preset' }, source: 'RPCS3 Emulator' },
      (name) => available.has(name)
    ),
    'RPCS3'
  );
  available.delete('RPCS3');
  assert.equal(
    resolveAvailablePreset(
      { presets: { ...presets, game: 'Deleted preset' }, source: 'RPCS3 Emulator' },
      (name) => available.has(name)
    ),
    'Default'
  );
});

test('a removed bundled name resolves through its replacement before falling back', () => {
  assert.equal(
    resolveAvailablePreset(
      { presets: { game: 'Shirow', main: 'Default' } },
      (name) => name === DEFAULT_PRESET || name === 'Default'
    ),
    DEFAULT_PRESET
  );
});

/*
  Every bundled preset that was removed in the redesign has to name the one that replaced it, and
  that replacement has to be a preset that actually ships - otherwise a config carrying the old name
  resolves to nothing and the user silently lands on the default instead of the look they picked.
*/
test('every removed bundled preset maps to one that ships', () => {
  const fs = require('fs');
  const path = require('path');
  const presets = path.join(__dirname, '..', '..', 'app', 'presets');
  // Both libraries: a renamed community preset resolves exactly like a renamed default one.
  const bundled = new Set([...fs.readdirSync(path.join(presets, 'Default Presets')), ...fs.readdirSync(path.join(presets, 'Users Presets'))]);
  const { LEGACY_PRESET_ALIASES } = require('../../app/util/notificationPreset.js');

  assert.ok(bundled.has(DEFAULT_PRESET), `the default preset "${DEFAULT_PRESET}" must be bundled`);
  for (const [removed, replacement] of Object.entries(LEGACY_PRESET_ALIASES)) {
    assert.ok(bundled.has(replacement), `"${removed}" maps to "${replacement}", which is not bundled`);
    assert.ok(!bundled.has(removed), `"${removed}" is listed as removed but still ships`);
  }
});

/*
  A preset named after a platform keeps that name. Renaming Steam to something clever makes the one
  preset a user goes looking for by name unfindable, so these are pinned.
*/
test('platform presets keep the platform name', () => {
  const fs = require('fs');
  const path = require('path');
  const bundled = new Set(fs.readdirSync(path.join(__dirname, '..', '..', 'app', 'presets', 'Default Presets')));
  for (const name of ['Steam Modern', 'Steam Original', 'Epic Games', 'PlayStation', 'Xbox']) {
    assert.ok(bundled.has(name), `the "${name}" preset must ship under that name`);
  }
});

test('legacyPresetAlias only answers for names that were removed', () => {
  assert.equal(legacyPresetAlias('Shirow'), DEFAULT_PRESET);
  assert.equal(legacyPresetAlias('Xbox 360'), 'Xbox');
  assert.equal(legacyPresetAlias('PS5 enhanced'), 'PlayStation');
  assert.equal(legacyPresetAlias('mudoss'), 'Outline');
  assert.equal(legacyPresetAlias('Hexagon'), DEFAULT_PRESET);
  assert.equal(legacyPresetAlias('Indiana'), DEFAULT_PRESET);
  assert.equal(legacyPresetAlias('TigerDX Award'), DEFAULT_PRESET);
  assert.equal(legacyPresetAlias('Steam'), 'Steam Modern');
  assert.equal(legacyPresetAlias(DEFAULT_PRESET), '');
  assert.equal(legacyPresetAlias('something a user made'), '');
  assert.equal(legacyPresetAlias(''), '');
  assert.equal(legacyPresetAlias(null), '');
  // Inherited Object members must not read as aliases.
  assert.equal(legacyPresetAlias('constructor'), '');
  assert.equal(legacyPresetAlias('toString'), '');
});

// Playtime is not an unlock state, so it may have a preset of its own, first for every game.
test('a preset picked for playtime paints playtime first, and nothing else', () => {
  const withPlaytime = { ...presets, game: 'Game pick', playtime: 'Minimal' };
  assert.deepEqual(presetPriority({ presets: withPlaytime, source: 'RPCS3 Emulator', kind: 'playtime' }), ['Minimal', 'Game pick', 'RPCS3', 'Default']);
  assert.deepEqual(presetPriority({ presets: withPlaytime, source: 'RPCS3 Emulator', kind: 'achievement' }), ['Game pick', 'RPCS3', 'Default']);
  assert.deepEqual(presetPriority({ presets: withPlaytime, source: 'RPCS3 Emulator' }), ['Game pick', 'RPCS3', 'Default']);
  // "Same as unlocks" ('') keeps today's order for playtime.
  assert.deepEqual(presetPriority({ presets: { ...withPlaytime, playtime: '' }, kind: 'playtime' }), ['Game pick', 'Default']);
  // A playtime preset since deleted falls back to the unlock order.
  assert.equal(resolveAvailablePreset({ presets: withPlaytime, kind: 'playtime' }, (name) => name !== 'Minimal'), 'Game pick');
});

test('only the preset picked for playtime, or what its old name became, counts as its own', () => {
  assert.equal(isPlaytimePreset('Glass', 'Glass'), true);
  assert.equal(isPlaytimePreset('Glass', 'Clean'), true);
  assert.equal(isPlaytimePreset('AW Next', 'Glass'), false);
  assert.equal(isPlaytimePreset('AW Next', ''), false);
  assert.equal(isPlaytimePreset('', 'Glass'), false);
});

/*
  Each playtime popup may have its own preset; the one both share stays their default, so an
  options.ini from before the split paints both popups exactly as it did.
*/
test('a playtime popup takes its own preset, else the shared one, else the unlock one', () => {
  const shared = { notificationPresetPlaytime: 'Glass' };
  for (const phase of ['launch', 'end', '', 'bogus', undefined]) assert.equal(playtimePresetFor(shared, phase), 'Glass');
  const split = { notificationPresetPlaytime: 'Glass', notificationPresetPlaytimeLaunch: 'Minimal', notificationPresetPlaytimeEnd: '' };
  assert.equal(playtimePresetFor(split, 'launch'), 'Minimal');
  assert.equal(playtimePresetFor(split, 'end'), 'Glass');
  assert.equal(playtimePresetFor(split, 'END'), 'Glass');
  // An unknown popup (no phase) keeps the shared preset, as every playtime popup did before.
  assert.equal(playtimePresetFor(split, ''), 'Glass');
  for (const empty of [{}, null, undefined, { notificationPresetPlaytime: 7, notificationPresetPlaytimeLaunch: ['x'] }]) {
    assert.equal(playtimePresetFor(empty, 'launch'), '');
  }
  assert.equal(playtimePhaseOf('Launch'), 'launch');
  assert.equal(playtimePhaseOf('constructor'), '');
  assert.equal(playtimePhaseOf(null), '');
});

test('the two Settings menus save one shared preset when they agree, else one each', () => {
  const empty = { notificationPresetPlaytime: '', notificationPresetPlaytimeLaunch: '', notificationPresetPlaytimeEnd: '' };
  assert.deepEqual(playtimePresetValues('', ''), empty);
  assert.deepEqual(playtimePresetValues(null, undefined), empty);
  assert.deepEqual(playtimePresetValues('Glass', 'Glass'), { ...empty, notificationPresetPlaytime: 'Glass' });
  assert.deepEqual(playtimePresetValues('Glass', 'Minimal'), { ...empty, notificationPresetPlaytimeLaunch: 'Glass', notificationPresetPlaytimeEnd: 'Minimal' });
  // One popup back on "Same as unlocks" while the other keeps a preset: nothing shared to fall back on.
  const oneOnly = playtimePresetValues('', 'Minimal');
  assert.equal(playtimePresetFor(oneOnly, 'launch'), '');
  assert.equal(playtimePresetFor(oneOnly, 'end'), 'Minimal');
  // What is saved reads back as what the menus showed.
  for (const [launch, end] of [['', ''], ['A', 'A'], ['A', 'B'], ['A', ''], ['', 'B']]) {
    const saved = playtimePresetValues(launch, end);
    assert.deepEqual([playtimePresetFor(saved, 'launch'), playtimePresetFor(saved, 'end')], [launch, end]);
  }
});

// The order the app's main process follows for a live playtime popup (enqueueNotificationFromArgs).
function livePlaytime(overlay, phase, game = {}, placements = {}) {
  const picked = playtimePresetFor(overlay, phase);
  const preset = resolveAvailablePreset({ presets: { game: game.preset, main: 'AW Next', playtime: picked }, kind: 'playtime' }, (name) => name !== 'Deleted');
  const request = {
    kind: 'playtime',
    game,
    playtimePreset: isPlaytimePreset(preset, picked),
    preset: placements[preset] ? { name: preset, ...placements[preset] } : null,
    global: { position: 'bottom-right', scale: 1, edgeGap: 8 },
  };
  return { preset, position: placement.resolvePlacement(request).position, edgeGap: placement.resolveEdgeGap(request) };
}

test('each playtime popup is painted and placed by its own preset, before the game panel', () => {
  const placements = { Glass: { position: 'top-left', edgeGap: 20 }, Minimal: { position: 'center-top', edgeGap: 4 } };
  const game = { preset: 'Game pick', position: 'bottom-left' };
  const overlay = { notificationPresetPlaytime: 'Glass', notificationPresetPlaytimeLaunch: 'Minimal', notificationPresetPlaytimeEnd: '' };
  assert.deepEqual(livePlaytime(overlay, 'launch', game, placements), { preset: 'Minimal', position: 'center-top', edgeGap: 4 });
  assert.deepEqual(livePlaytime(overlay, 'end', game, placements), { preset: 'Glass', position: 'top-left', edgeGap: 20 });
  // Nothing picked: the game panel's preset and position, as before playtime had presets.
  assert.deepEqual(livePlaytime({}, 'launch', game, placements), { preset: 'Game pick', position: 'bottom-left', edgeGap: 8 });
  // A picked preset since deleted falls back to the unlock order and the game's position.
  assert.deepEqual(livePlaytime({ notificationPresetPlaytimeEnd: 'Deleted' }, 'end', game, placements), { preset: 'Game pick', position: 'bottom-left', edgeGap: 8 });
});
