'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { mainProcessSource } = require('../helpers/mainProcessSource');
const placement = require('../../app/util/notificationPlacement.js');
const settings = require('../../app/settings.js');
const ini = require('../../app/util/ini.js');

const root = path.join(__dirname, '..', '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const global = { position: 'bottom-right', scale: 1, edgeGap: 8, progressPosition: '', progressScale: '' };
const xboxTopLeft = { name: 'Xbox', position: 'top-left', edgeGap: 20 };

test('an achievement popup takes its preset placement over the general one, rare and 100% included', () => {
  for (const kind of ['achievement', 'platinum', '']) {
    const request = { kind, game: {}, preset: xboxTopLeft, global };
    assert.equal(placement.resolvePlacement(request).position, 'top-left');
    assert.equal(placement.resolveEdgeGap(request), 20);
  }
});

test('a position set in the game panel wins over the preset, and the preset gap still applies', () => {
  const request = { kind: 'achievement', game: { position: 'center-top' }, preset: xboxTopLeft, global };
  assert.equal(placement.resolvePlacement(request).position, 'center-top');
  assert.equal(placement.resolveEdgeGap(request), 20);
  const custom = { kind: 'achievement', game: { position: 'custom', customPosition: { x: 5, y: 6 } }, preset: xboxTopLeft, global };
  assert.deepEqual(placement.resolvePlacement(custom), { position: 'custom', scale: 1, customPosition: { x: 5, y: 6 }, anchor: 'notif' });
});

test('a preset without its own placement leaves the general position and gap', () => {
  const request = { kind: 'achievement', game: {}, preset: null, global };
  assert.equal(placement.resolvePlacement(request).position, 'bottom-right');
  assert.equal(placement.resolveEdgeGap(request), 8);
});

test('playtime painted by the unlock preset keeps the general placement, progress follows unlocks unless it has its own', () => {
  const playtime = { kind: 'playtime', game: {}, preset: xboxTopLeft, global };
  assert.equal(placement.resolvePlacement(playtime).position, 'bottom-right');
  assert.equal(placement.resolveEdgeGap(playtime), 8);
  const inGamePanel = { ...playtime, game: { position: 'center-top' } };
  assert.equal(placement.resolvePlacement(inGamePanel).position, 'center-top');
  const progress = { kind: 'progress', game: {}, preset: xboxTopLeft, global };
  assert.equal(placement.resolvePlacement(progress).position, 'top-left');
  assert.equal(placement.resolveEdgeGap(progress), 20);
  const separated = { ...progress, global: { ...global, progressPosition: 'middle-left' } };
  assert.equal(placement.resolvePlacement(separated).position, 'middle-left');
  assert.equal(placement.resolveEdgeGap(separated), 8);
});

/*
  A preset picked for playtime brings its own placement to playtime popups, for every game, as a
  separate progress position does; without a placement of its own it changes nothing.
*/
test('playtime painted by its own preset takes that preset placement, before the game panel', () => {
  const own = { kind: 'playtime', game: { position: 'center-top', scale: 1.5 }, preset: xboxTopLeft, global, playtimePreset: true };
  assert.deepEqual(placement.resolvePlacement(own), { position: 'top-left', scale: 1.5, customPosition: null, anchor: 'notif' });
  assert.equal(placement.resolveEdgeGap(own), 20);
  const custom = { ...own, game: { position: 'custom', customPosition: { x: 5, y: 6 } }, preset: { name: 'Xbox', position: 'custom', edgeGap: 0 } };
  assert.deepEqual(placement.resolvePlacement(custom), { position: 'custom', scale: 1, customPosition: null, anchor: 'preset:Xbox' });
  const unplaced = { ...own, preset: null };
  assert.equal(placement.resolvePlacement(unplaced).position, 'center-top');
  assert.equal(placement.resolveEdgeGap(unplaced), 8);
  // The flag means nothing for unlocks and progress: their order is unchanged.
  const achievement = { kind: 'achievement', game: { position: 'center-top' }, preset: xboxTopLeft, global, playtimePreset: true };
  assert.equal(placement.resolvePlacement(achievement).position, 'center-top');
});

test('a preset placed Custom uses its own dragged spot, then the general one until it is dragged', () => {
  const request = { kind: 'achievement', game: {}, preset: { name: 'Xbox', position: 'custom', edgeGap: 0 }, global };
  const resolved = placement.resolvePlacement(request);
  assert.equal(resolved.position, 'custom');
  assert.equal(resolved.anchor, 'preset:Xbox');
  assert.equal(placement.presetAnchorName(resolved.anchor), 'Xbox');
  assert.deepEqual(placement.savedAnchor({ notif: { x: 1, y: 2 } }, resolved.anchor), { x: 1, y: 2 });
  assert.deepEqual(placement.savedAnchor({ notif: { x: 1, y: 2 }, presets: { Xbox: { x: 3, y: 4 } } }, resolved.anchor), { x: 3, y: 4 });
  assert.deepEqual(placement.savedAnchor({ presets: { xbox: { x: 3, y: 4 } } }, resolved.anchor), { x: 3, y: 4 }, 'folder names ignore case');
});

test('dragging writes the preset spot under presets and leaves the others alone', () => {
  const bounds = { notif: { x: 1, y: 1 }, presets: { Glass: { x: 9, y: 9 } } };
  assert.deepEqual(placement.anchorPatch(bounds, 'preset:Xbox', { x: 3, y: 4 }), { presets: { Glass: { x: 9, y: 9 }, Xbox: { x: 3, y: 4 } } });
  assert.deepEqual(placement.anchorPatch(bounds, 'notif', { x: 3, y: 4 }), { notif: { x: 3, y: 4 } });
  assert.deepEqual(placement.anchorPatch(bounds, 'progressNotif', { x: 3, y: 4 }), { progressNotif: { x: 3, y: 4 } });
  assert.deepEqual(placement.anchorPatch(bounds, 'anything', { x: 3, y: 4 }), { notif: { x: 3, y: 4 } });
});

test('the saved value is cleaned at read: bad JSON, unknown positions and odd gaps', () => {
  for (const unset of ['', undefined, null, 'not json', '[1,2]', '{}', 42, '{"A":{"position":"left-ish"}}']) {
    assert.equal(placement.normalizePresetPlacements(unset), '');
  }
  const cleaned = placement.parsePresetPlacements(
    JSON.stringify({ ' Xbox ': { position: 'top-right', edgeGap: '99' }, Glass: { position: 'custom', edgeGap: -3 }, Bad: { position: 7 }, '': { position: 'top-left' } })
  );
  assert.deepEqual(cleaned, { Xbox: { position: 'top-right', edgeGap: 64 }, Glass: { position: 'custom', edgeGap: 0 } });
  const hostile = placement.parsePresetPlacements('{"__proto__":{"position":"top-left"}}');
  assert.equal(Object.getPrototypeOf(hostile), Object.prototype);
  assert.deepEqual(Object.keys(hostile), []);
});

test('options.ini keeps the value as one line that survives any preset name', () => {
  const value = placement.withPresetPlacement('', 'a=b;c#d [x] "q"', { position: 'bottom-left', edgeGap: 3 });
  const options = settings.normalize({ overlay: { notificationPresetPlacement: value } });
  const reread = settings.normalize(ini.parse(ini.stringify(options)));
  assert.deepEqual(placement.presetPlacementOf(reread.overlay.notificationPresetPlacement, 'a=b;c#d [x] "q"'), {
    name: 'a=b;c#d [x] "q"',
    position: 'bottom-left',
    edgeGap: 3,
  });
  assert.equal(settings.normalize({ overlay: {} }).overlay.notificationPresetPlacement, '');
  assert.equal(settings.normalize({ overlay: { notificationPresetPlacement: '{broken' } }).overlay.notificationPresetPlacement, '');
  assert.equal(settings.defaults().overlay.notificationPresetPlacement, '');
});

test('setting, clearing, renaming, copying and deleting one preset placement', () => {
  let value = placement.withPresetPlacement('', 'Mine', { position: 'top-left', edgeGap: 12 });
  value = placement.withPresetPlacement(value, 'Glass', { position: 'center-top', edgeGap: 0 });
  assert.deepEqual(placement.presetPlacementOf(value, 'mine'), { name: 'Mine', position: 'top-left', edgeGap: 12 });
  assert.equal(placement.presetPlacementOf(placement.withPresetPlacement(value, 'Glass', null), 'Glass'), null, 'same as general clears it');

  const renamed = placement.movePresetPlacement(value, 'Mine', 'Mine 2');
  assert.equal(placement.presetPlacementOf(renamed, 'Mine'), null);
  assert.equal(placement.presetPlacementOf(renamed, 'Mine 2').position, 'top-left');

  const copied = placement.movePresetPlacement(value, 'Mine', 'Mine (2)', { copy: true });
  assert.equal(placement.presetPlacementOf(copied, 'Mine').position, 'top-left');
  assert.equal(placement.presetPlacementOf(copied, 'Mine (2)').edgeGap, 12);

  const deleted = placement.movePresetPlacement(value, 'Mine', '');
  assert.equal(placement.presetPlacementOf(deleted, 'Mine'), null);
  assert.equal(placement.presetPlacementOf(deleted, 'Glass').position, 'center-top');
  assert.equal(placement.movePresetPlacement(value, 'Absent', 'Other'), value);
});

test('a dragged spot follows a rename and a copy, and goes with a delete', () => {
  const bounds = { notif: { x: 0, y: 0 }, presets: { Mine: { x: 1, y: 2 }, Glass: { x: 3, y: 4 } } };
  assert.deepEqual(placement.movePresetAnchor(bounds, 'mine', 'Renamed'), { Glass: { x: 3, y: 4 }, Renamed: { x: 1, y: 2 } });
  assert.deepEqual(placement.movePresetAnchor(bounds, 'Mine', 'Mine (2)', { copy: true }), { ...bounds.presets, 'Mine (2)': { x: 1, y: 2 } });
  assert.deepEqual(placement.movePresetAnchor(bounds, 'Mine', ''), { Glass: { x: 3, y: 4 } });
  assert.equal(placement.movePresetAnchor(bounds, 'Absent', ''), null);
  assert.equal(placement.movePresetAnchor({}, 'Mine', ''), null);
});

test('the live popup, the Settings previews and preset rename or delete all go through the preset placement', () => {
  const init = mainProcessSource();
  assert.match(init, /preset: notificationPlacement\.presetPlacementOf\(ov\.notificationPresetPlacement, preset\)/);
  assert.match(init, /edgeGap: notificationPlacement\.resolveEdgeGap\(placementRequest\)/);
  assert.match(init, /notificationPlacement\.anchorPatch\(readOverlayBounds\(\), data\.repositionAnchor, customPosition\)/);
  assert.match(init, /gamePreset\.removePreset\(safe\);\s+movePresetAnchor\(safe, ''\);/);
  assert.match(init, /gamePreset\.renamePreset\(from, to\);\s+movePresetAnchor\(from, to\);/);
  const ui = read('app/ui/settings.js');
  assert.match(ui, /preset: notificationPlacement\.presetPlacementOf\(cfgOverlay\.notificationPresetPlacement, preset\)/);
  assert.match(ui, /edgeGap: notificationPlacement\.resolveEdgeGap\(placementRequest\)/);
  const designer = read('app/ui/presetDesigner.js');
  assert.match(designer, /presetPlacement\.renamed\(from, res\.name\)/);
  assert.match(designer, /presetPlacement\.removed\(name\)/);
  assert.match(designer, /presetPlacement\.copied\(duplicatedFrom, res\.name\)/);
});

test('the control sits in the presets tab for Simple mode too, in its own list', () => {
  const html = read('app/view/app.html');
  const card = /<div class="arrow-list notify-card" id="pp-card">[\s\S]*?<\/ul>/.exec(html);
  assert.ok(card, 'the placement card exists');
  assert.doesNotMatch(card[0], /data-advanced/);
  for (const id of ['pp-preset', 'pp-position', 'pp-gap', 'btn-pp-reposition']) assert.match(card[0], new RegExp(`id="${id}"`));
  const presetsTab = html.slice(html.indexOf('data-view="presets">'), html.indexOf('data-view="general">'));
  assert.ok(presetsTab.includes('id="pp-card"'));
});
