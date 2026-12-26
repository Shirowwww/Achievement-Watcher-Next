'use strict';

// Settings > Captures: the rarities worth a screenshot or a clip, and the size warning.

const path = require('path');
const { normalize, normalizeTiers, GIGABYTE } = require(path.join(__dirname, '../util/captureRules.js'));
const rarityTiers = require(path.join(__dirname, '../util/rarityTiers.js'));

const GROUPS = ['screenshotTiers', 'clipTiers'];

const press = (button, on) => button.toggleClass('is-on', on).attr('aria-pressed', String(on));
const pressed = ($, id) =>
  $(`#${id} button.is-on`)
    .map((_, button) => button.dataset.tier)
    .get();

// Trophy grading gives every achievement a trophy: there is no unlock without one to choose. A choice
// of those alone then captures everything (captureRules), so every button shows as on.
function followGrading($) {
  $('.capture-tiers [data-tier="common"]').prop('hidden', rarityTiers.normalizeMode($('#option_rarityMode').val()) === rarityTiers.MODE_TROPHY);
  for (const id of GROUPS) {
    const shown = $(`#${id} button:not([hidden])`);
    if (!shown.filter('.is-on').length) press(shown, true);
  }
}

function fill($, souvenir) {
  const saved = normalize(souvenir);
  for (const id of GROUPS) {
    const chosen = saved[id] ? saved[id].split(',') : null;
    $(`#${id} button`).each((_, button) => press($(button), !chosen || chosen.includes(button.dataset.tier)));
  }
  followGrading($);
  $('#option_captureSizeWarn').val(String(saved.sizeWarnGb)).change();
}

function read($) {
  return normalize({
    ...Object.fromEntries(GROUPS.map((id) => [id, normalizeTiers(pressed($, id))])),
    sizeWarnGb: $('#option_captureSizeWarn').val(),
  });
}

function bind($, save) {
  $('.capture-tiers').on('click', 'button', function () {
    const group = $(this).closest('.capture-tiers');
    const on = $(this).hasClass('is-on');
    // The last one stays: with none, the switch above is what turns captures off.
    if (on && group.find('button.is-on:visible').length < 2) return;
    press($(this), !on);
    save();
  });
  $('#option_rarityMode').on('change', () => followGrading($));
  followGrading($);
}

async function showSize($, ipcRenderer, localeText) {
  const bytes = Number(await ipcRenderer.invoke('captures-size').catch(() => 0)) || 0;
  const size = (bytes / GIGABYTE).toFixed(1);
  $('#capture-size-now').text(localeText('settings.notification.option.captureSizeNow', { size }));
}

module.exports = { fill, read, bind, showSize };
