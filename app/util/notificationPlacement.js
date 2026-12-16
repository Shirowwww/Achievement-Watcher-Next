'use strict';

/*
  Where an overlay popup goes and at what size. Counter progress (the "+1" of a stat achievement) may
  have its own position and scale; '' means "same as unlocks", game override included. An explicit
  progress choice applies to every game, since keeping progress away from unlocks is its whole point.
  A preset may carry its own position and edge gap too, between the game's choice and the general one.
*/

const { POSITIONS, SCALES } = require('./gamePreset.js');

const DEFAULT_POSITION = 'center-bottom';

function normalizeProgressPosition(value) {
  const position = typeof value === 'string' ? value.trim() : '';
  return POSITIONS.includes(position) ? position : '';
}

function normalizeProgressScale(value) {
  if (value === '' || value == null) return '';
  const scale = Number(value);
  return SCALES.includes(scale) ? scale : '';
}

// Distance in screen pixels between an edge-anchored card and the screen edge. 0 = flush.
const EDGE_GAP_MAX = 64;

function normalizeEdgeGap(value) {
  if (value === '' || value == null || typeof value === 'boolean') return 0;
  const gap = Number(value);
  return Number.isNaN(gap) ? 0 : Math.min(EDGE_GAP_MAX, Math.max(0, Math.round(gap)));
}

function positiveScale(value) {
  const scale = Number(value);
  return Number.isFinite(scale) && scale > 0 ? scale : 0;
}

// Each saved custom anchor lives under its own key of overlayBounds.json. Progress borrows the unlock
// anchor until it has been placed once, so switching it to Custom never lands somewhere arbitrary.
// A preset's own anchor sits under `presets`, keyed by preset name, and borrows the unlock one too.
function savedAnchor(bounds, anchor) {
  if (!bounds || typeof bounds !== 'object') return null;
  const preset = presetAnchorName(anchor);
  if (preset) return lookupByName(bounds.presets, preset) || bounds.notif || null;
  return (anchor === 'progressNotif' && bounds.progressNotif) || bounds.notif || null;
}

/*
  Per-preset placement: position plus edge gap, chosen in Settings > Notification presets. Kept in
  options.ini as ONE JSON value, [overlay] notificationPresetPlacement, because preset names may hold
  `=`, `;` or `[` that ini keys and section names do not survive. A dragged Custom spot is not in
  it: the main process writes that into overlayBounds.json, like the global one.
*/
const PRESET_ANCHOR_PREFIX = 'preset:';
const PRESET_NAME_MAX = 64;

function presetAnchor(name) {
  const key = presetKey(name);
  return key ? PRESET_ANCHOR_PREFIX + key : 'notif';
}

function presetAnchorName(anchor) {
  const text = typeof anchor === 'string' ? anchor : '';
  return text.startsWith(PRESET_ANCHOR_PREFIX) ? presetKey(text.slice(PRESET_ANCHOR_PREFIX.length)) : '';
}

function presetKey(name) {
  const key = typeof name === 'string' ? name.trim() : '';
  // `__proto__` would set the map's prototype instead of naming a preset.
  return key.length <= PRESET_NAME_MAX && key !== '__proto__' ? key : '';
}

// Exact name first, then the same name in another case: preset folders are case-insensitive on Windows.
function lookupByName(map, name) {
  if (!map || typeof map !== 'object' || !name) return null;
  if (Object.prototype.hasOwnProperty.call(map, name)) return map[name] || null;
  const folded = name.toLowerCase();
  const key = Object.keys(map).find((candidate) => candidate.toLowerCase() === folded);
  return key ? map[key] || null : null;
}

function normalizeOnePresetPlacement(value) {
  if (!value || typeof value !== 'object') return null;
  const position = typeof value.position === 'string' ? value.position.trim() : '';
  if (!POSITIONS.includes(position)) return null;
  return { position, edgeGap: normalizeEdgeGap(value.edgeGap) };
}

// Every valid entry of a saved value (a JSON string, or an object already parsed), as a plain map.
function parsePresetPlacements(value) {
  let source = value;
  if (typeof source === 'string') {
    try {
      source = source.trim() ? JSON.parse(source) : {};
    } catch {
      source = {};
    }
  }
  const out = {};
  if (!source || typeof source !== 'object' || Array.isArray(source)) return out;
  for (const [rawName, rawPlacement] of Object.entries(source)) {
    const name = presetKey(rawName);
    const placement = normalizeOnePresetPlacement(rawPlacement);
    if (name && placement && !Object.prototype.hasOwnProperty.call(out, name)) out[name] = placement;
  }
  return out;
}

function serializePresetPlacements(map) {
  const clean = parsePresetPlacements(map);
  return Object.keys(clean).length ? JSON.stringify(clean) : '';
}

// The saved value, cleaned: what options.ini holds after a load.
function normalizePresetPlacements(value) {
  return serializePresetPlacements(parsePresetPlacements(value));
}

// { name, position, edgeGap } for a preset, `name` spelled as saved; null when it follows the general setting.
function presetPlacementOf(value, name) {
  const key = presetKey(name);
  if (!key) return null;
  const map = parsePresetPlacements(value);
  const saved = Object.prototype.hasOwnProperty.call(map, key) ? key : Object.keys(map).find((other) => other.toLowerCase() === key.toLowerCase());
  return saved ? { name: saved, ...map[saved] } : null;
}

// A new saved value with one preset set, or cleared when `placement` is empty or "same as general".
function withPresetPlacement(value, name, placement) {
  const key = presetKey(name);
  const map = parsePresetPlacements(value);
  if (!key) return serializePresetPlacements(map);
  const kept = Object.fromEntries(Object.entries(map).filter(([existing]) => existing.toLowerCase() !== key.toLowerCase()));
  const next = normalizeOnePresetPlacement(placement);
  return serializePresetPlacements(next ? { ...kept, [key]: next } : kept);
}

// Rename (to a non-empty name) or drop (to '') one preset's entry; a copy leaves the source in place.
function movePresetPlacement(value, from, to, { copy = false } = {}) {
  const placement = presetPlacementOf(value, from);
  if (!placement) return normalizePresetPlacements(value);
  const without = copy ? normalizePresetPlacements(value) : withPresetPlacement(value, from, null);
  return presetKey(to) ? withPresetPlacement(without, to, placement) : without;
}

// The same move for the dragged spots in overlayBounds.json: the new `presets` map, or null when unchanged.
function movePresetAnchor(bounds, from, to, { copy = false } = {}) {
  const presets = bounds && bounds.presets && typeof bounds.presets === 'object' ? bounds.presets : {};
  const fromKey = presetKey(from);
  const source = Object.keys(presets).find((key) => key.toLowerCase() === fromKey.toLowerCase());
  if (!fromKey || !source) return null;
  const next = { ...presets };
  if (!copy) delete next[source];
  const toKey = presetKey(to);
  if (toKey) next[toKey] = presets[source];
  return next;
}

// What to merge into overlayBounds.json once a popup has been dragged to `point` for `anchor`.
function anchorPatch(bounds, anchor, point) {
  const preset = presetAnchorName(anchor);
  if (!preset) return { [anchor === 'progressNotif' ? 'progressNotif' : 'notif']: point };
  const presets = bounds && bounds.presets && typeof bounds.presets === 'object' ? bounds.presets : {};
  return { presets: { ...presets, [preset]: point } };
}

const isPlaytime = (kind) => String(kind || '').toLowerCase() === 'playtime';

// Achievement popups (rare and 100% states included) and progress following them take a preset's
// own placement. Playtime takes it only from the preset picked for playtime (`playtimePreset`);
// painted by the unlock preset ("Same as unlocks"), it keeps the general placement.
function presetPlacementApplies(kind, preset, playtimePreset = false) {
  return Boolean(preset && preset.position) && (!isPlaytime(kind) || playtimePreset === true);
}

/*
  Order for a popup: the game's own panel, then the painting preset's own placement, then the
  Notification tab. `preset` is { name, position } from presetPlacementOf, or nothing. A preset
  picked for playtime places it before the game's panel, as a separate progress position does.
*/
function resolvePlacement({ kind, game, preset, global, playtimePreset = false } = {}) {
  const own = game || {};
  const settings = global || {};
  const playtimeOwn = isPlaytime(kind) && presetPlacementApplies(kind, preset, playtimePreset);
  const gamePosition = playtimeOwn ? '' : own.position || '';
  const presetPosition = !gamePosition && presetPlacementApplies(kind, preset, playtimePreset) ? preset.position : '';
  let position = gamePosition || presetPosition || settings.position || DEFAULT_POSITION;
  let customPosition = gamePosition === 'custom' ? own.customPosition || null : null;
  let scale = positiveScale(own.scale) || positiveScale(settings.scale) || 1;
  let anchor = presetPosition === 'custom' ? presetAnchor(preset.name) : 'notif';

  if (String(kind || '').toLowerCase() === 'progress') {
    const progressPosition = normalizeProgressPosition(settings.progressPosition);
    if (progressPosition) {
      position = progressPosition;
      customPosition = null;
      anchor = 'progressNotif';
    }
    scale = normalizeProgressScale(settings.progressScale) || scale;
  }
  return { position, scale, customPosition, anchor };
}

// The edge gap that goes with resolvePlacement: the preset's own when its placement is set, else the general one.
function resolveEdgeGap({ kind, preset, global, playtimePreset = false } = {}) {
  const settings = global || {};
  const separatedProgress = String(kind || '').toLowerCase() === 'progress' && normalizeProgressPosition(settings.progressPosition);
  if (!separatedProgress && presetPlacementApplies(kind, preset, playtimePreset)) return normalizeEdgeGap(preset.edgeGap);
  return normalizeEdgeGap(settings.edgeGap);
}

module.exports = {
  EDGE_GAP_MAX,
  anchorPatch,
  movePresetAnchor,
  movePresetPlacement,
  normalizeEdgeGap,
  normalizePresetPlacements,
  normalizeProgressPosition,
  normalizeProgressScale,
  parsePresetPlacements,
  presetAnchor,
  presetAnchorName,
  presetPlacementOf,
  resolveEdgeGap,
  resolvePlacement,
  savedAnchor,
  withPresetPlacement,
};
