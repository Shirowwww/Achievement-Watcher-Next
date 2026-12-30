'use strict';

/*
  Keeps keyboard focus inside the panel that is open. Settings and the game configuration sit over
  the library, which stays in the DOM, so Tab used to walk straight into controls hidden under the
  scrim. Given where focus just landed, this says where it should go instead (null: leave it).
*/

const FOCUSABLE = 'button, a[href], input, select, textarea, summary, [tabindex]:not([tabindex="-1"])';

function canTakeFocus(element) {
  return !element.disabled && element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden';
}

// `exempt` names layers that legitimately sit above the panel (prompts, the title bar).
function focusTrapTarget({ panel, landed, exempt, preferred }) {
  if (!panel || !landed || panel.contains(landed)) return null;
  if (exempt && landed.closest && landed.closest(exempt)) return null;
  const favourite = preferred ? panel.querySelector(preferred) : null;
  if (favourite && canTakeFocus(favourite)) return favourite;
  return Array.from(panel.querySelectorAll(FOCUSABLE)).find(canTakeFocus) || null;
}

// The dialog card on top (rename, unlock date, share...), or null; one still fading out is gone.
function openPrompt(document) {
  const boxes = document.querySelectorAll('.aw-prompt-overlay:not(.is-closing) > .aw-prompt');
  return boxes[boxes.length - 1] || null;
}

// Library stats or "Add game manually", which open over the library; null when neither is up.
function openModal(document) {
  return document.querySelector('.simple-modal[aria-hidden="false"] > .box');
}

/*
  Dialog cards and the colour picker hear Escape on themselves. A click on their empty space gives the
  focus to the page, and the key then reached nobody, or closed Settings under the picker.
*/
function strayEscapeTarget(document, landed) {
  if (landed !== document.body && landed !== document.documentElement) return null;
  return document.querySelector('.aw-color-popover:not(.is-closing)') || openPrompt(document);
}

module.exports = { focusTrapTarget, openModal, openPrompt, strayEscapeTarget };
