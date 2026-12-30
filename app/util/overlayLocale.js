'use strict';

const fs = require('fs');
const path = require('path');
const merge = require('deepmerge');

// The screenshot and clip viewer reads the main window's own strings; a missing one keeps the overlay's default.
const CAPTURE_KEYS = {
  captureScreenshot: 'capture-show-screenshot',
  captureClip: 'capture-show-clip',
  captureClose: 'capture-viewer-close',
  capturePrevious: 'capture-viewer-previous',
  captureNext: 'capture-viewer-next',
  captureCount: 'capture-viewer-count',
  captureUnavailable: 'capture-viewer-unavailable',
  captureFolder: 'capture-viewer-folder',
};

// The points and the tags of a row, and the game's points, as on the game page.
const ROW_KEYS = {
  gamePoints: 'ra-points-earned',
  gamePointsHint: 'game-level-points',
  rowPoints: 'ra-points',
  rowPointsHint: 'profile-points-each',
  roleMissable: 'ra-type-missable',
  roleProgression: 'ra-type-progression',
  roleWin: 'ra-type-win-condition',
};

// The achievement menu and its date card say what the main window's menu and date prompt say.
const ACTION_KEYS = [
  'cancel',
  'ok',
  'ach-group-base',
  'ach-unlock-date-menu',
  'ach-picked-clear-manual',
  'ach-picked-clear-manual-one',
  'ach-picked-relock',
  'ach-picked-relock-one',
  'unlock-date-title',
  'unlock-date-count',
  'datetime-date',
  'datetime-time',
  'datetime-now',
  'datetime-local-hint',
  'datetime-invalid',
  'datetime-dst-gap',
  'datetime-future',
  'relock-ach-running',
  'relock-ach-running-detail',
  'relock-ach-running-unknown',
];

function sharedStrings(dialogs) {
  const out = {};
  for (const [key, dialogKey] of Object.entries({ ...CAPTURE_KEYS, ...ROW_KEYS })) {
    if (dialogs && typeof dialogs[dialogKey] === 'string' && dialogs[dialogKey]) out[key] = dialogs[dialogKey];
  }
  for (const key of ACTION_KEYS) {
    if (dialogs && typeof dialogs[key] === 'string' && dialogs[key]) out[key] = dialogs[key];
  }
  return out;
}

// Builds the overlay-language payload: strings for headers/status/empty labels plus the lang used for
// localized names. English is the base and every locale merges over it, degrading gracefully.
function loadOverlayLocale({ localeDir, lang } = {}) {
  const language = String(lang || 'english');
  const english = JSON.parse(fs.readFileSync(path.join(localeDir, 'english.json'), 'utf8'));
  let data = english;
  if (language !== 'english') {
    try {
      const requested = JSON.parse(fs.readFileSync(path.join(localeDir, `${language}.json`), 'utf8'));
      data = merge(english, requested, {
        arrayMerge: (dest, src) => src,
        isEmpty: (value) => value === null || value === '',
      });
    } catch {
      // Broken or missing per-language file: keep the English base.
    }
  }
  return {
    lang: language,
    // The masked-description label is shared with the main window, so it is read from there.
    // So are the steps toggle's name and the pin labels.
    strings: Object.assign(
      {
        hiddenDescription: data && data.hiddenDescriptionPlaceholder,
        steps: data && data.dialogs && data.dialogs['steps-toggle'],
        pin: data && data.dialogs && data.dialogs['ach-pin-menu'],
        unpin: data && data.dialogs && data.dialogs['ach-unpin-menu'],
        manualUnlock: data && data.contextMenu && data.contextMenu.manualUnlock,
      },
      sharedStrings(data && data.dialogs),
      data && data.overlay
    ),
    // Grade names for the overlay's trophy mode, from the same dialogs keys the profile uses.
    trophyLabels: {
      gold: (data && data.dialogs && data.dialogs['trophy-gold']) || 'Gold',
      silver: (data && data.dialogs && data.dialogs['trophy-silver']) || 'Silver',
      bronze: (data && data.dialogs && data.dialogs['trophy-bronze']) || 'Bronze',
    },
  };
}

module.exports = { loadOverlayLocale };
