'use strict';

/*
  Which Settings blocks are collapsible sections. Collapsing only toggles a class - positional i18n
  requires the DOM to survive - so the selectors are part of the contract, tested against app.html.
*/

/*
  A section is a card with one of the three card headers; heroes and nested blocks are excluded.
*/
const SECTION_SELECTOR = '.arrow-list, .emulator-group, .settings-card, #epic-connect, .emulator-login';

/*
  The clickable header of a section, as a DIRECT child. Three shapes exist:
    .title                  - the ordinary card header
    .emulator-group-title   - emulator groups
    .emulator-login-heading - account/customizer cards, whose .title is nested one level deeper
*/
const HEADER_SELECTOR = '.title, .emulator-group-title, .emulator-login-heading';

/*
  Sections that start collapsed: rarely-touched cards, so a tab opens on the few controls most
  people use. Keys are section ids (see sectionKey). Bump DEFAULTS_VERSION when this list changes,
  so a profile that already stored its own open/closed state is brought up to date once.
*/
// Keys added after version 2, so a profile stored at 2 gains only these and keeps every section it reopened.
const ADDED_IN = { 3: ['options-notify-progress', 'options-notify-emulators', 'options-notify-obs'] };
// Keys opened once by a version: the account cards got a tab of their own, where folding them hides the tab's point.
// Version 5: the screenshot and clip cards left Notification for the Captures tab, for the same reason.
const OPENED_IN = {
  4: ['steam-connect', 'epic-connect', 'xbox-connect', 'retroachievements-connect', 'options-source-memory'],
  5: ['options-notify-souvenir', 'options-notify-clip'],
};

const DEFAULT_COLLAPSED = [
  'options-ui-app',
  'options-ui-trophies',
  'defaultdir',
  'options-notify-transport',
  'options-notify-test',
  'theme-library',
  'theme-customizer',
  'adv-goldberg-title',
  'adv-diag-title',
  'profile-backup-title',
  'gbe-dll-settings',
  // Version 2: the long tabs open on their main block only. The consoles card left Sources for
  // Consoles & ports (#226), where it is the main block, so it is no longer folded.
  'blacklist-card',
  'emulator-identity',
  'options-emulator2',
  'profile-band',
  'library-tiles',
  // Version 3: the popup settings split into cards; the rarer ones start folded.
  ...ADDED_IN[3],
];
const DEFAULTS_VERSION = 5;

const sinceVersion = (table, seen) =>
  Object.entries(table)
    .filter(([version]) => Number(version) > seen)
    .flatMap(([, list]) => list);

/*
  The collapsed keys to apply, given what was stored. A profile with no stored state gets the
  defaults; one stored before DEFAULTS_VERSION keeps its choices, gains the new defaults once and
  has the sections a later version opened opened once. `changed` tells the caller to write it back.
*/
function resolveCollapsed(stored, seenVersion) {
  const keys = new Set(Array.isArray(stored) ? stored : DEFAULT_COLLAPSED);
  const seen = Number(seenVersion) || 0;
  if (!Array.isArray(stored) || seen >= DEFAULTS_VERSION) {
    return { keys, version: DEFAULTS_VERSION, changed: false };
  }
  const added = seen >= 2 ? sinceVersion(ADDED_IN, seen) : DEFAULT_COLLAPSED;
  added.forEach((key) => keys.add(key));
  sinceVersion(OPENED_IN, seen).forEach((key) => keys.delete(key));
  return { keys, version: DEFAULTS_VERSION, changed: true };
}

// The header element of a section, or null when it has none (which makes it not a section).
function headerFor($, section) {
  const header = $(section).children(HEADER_SELECTOR).first();
  return header.length ? header : null;
}

/*
  The collapsible sections of one tab: matches of SECTION_SELECTOR that have a header and are not
  themselves inside another match. `.emulator-list` also carries `.arrow-list`, so an emulator
  group's inner list would otherwise be reported as a second section inside its own group.
*/
function sectionsIn($, scope) {
  const root = $(scope);
  return root.find(SECTION_SELECTOR).filter(function () {
    // A card that is the whole tab (What's new) has nothing to fold away from.
    if ($(this).hasClass('no-collapse') || !headerFor($, this)) return false;
    return $(this).parentsUntil(root).filter(SECTION_SELECTOR).length === 0;
  });
}

/*
  A stable, language-independent key for remembering a section's open/closed state. Ids come
  first since they survive re-ordering; the positional fallback covers only a handful of unnamed
  cards, where the worst case is a section forgetting its state after a layout change.
*/
function sectionKey($, section, view, index) {
  const el = $(section);
  const own = el.attr('id');
  if (own) return own;

  const list = el.find('ul[id]').first().attr('id');
  if (list) return list;

  const header = headerFor($, section);
  const labelled = header ? header.find('[id]').first().attr('id') : '';
  if (labelled) return labelled;

  return `${view || 'view'}:${index}`;
}

module.exports = { SECTION_SELECTOR, HEADER_SELECTOR, DEFAULT_COLLAPSED, DEFAULTS_VERSION, resolveCollapsed, headerFor, sectionsIn, sectionKey };
