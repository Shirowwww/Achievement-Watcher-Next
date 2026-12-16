'use strict';

/*
  Settings > Notification presets, "Position per preset": one preset's own position and edge gap.
  '' follows the Notification tab. The choice is kept in app.config.overlay.notificationPresetPlacement
  (util/notificationPlacement.js); a dragged Custom spot is saved by the main process, per preset.
*/

const { ipcRenderer } = require('electron');
const notificationPlacement = require('../util/notificationPlacement.js');
const { localeText } = require('../locale/t.js');

// A test popup goes through the notification queue and takes a few seconds to show.
const GAP_WAIT_STEP_MS = 200;
const GAP_WAIT_MAX_MS = 10000;

function createPresetPlacementPanel({ $, app, debug, autosave, overlayTestData, spawnPresetReposition }) {
  const presetSelect = $('#pp-preset');
  const positionSelect = $('#pp-position');
  const gapInput = $('#pp-gap');
  let gapPopupPending = false;

  const overlayConfig = () => {
    if (!app.config.overlay) app.config.overlay = {};
    return app.config.overlay;
  };
  const selectedPreset = () => String(presetSelect.val() || '');
  const savedPlacement = (name) => notificationPlacement.presetPlacementOf(overlayConfig().notificationPresetPlacement, name);
  const generalGap = () => notificationPlacement.normalizeEdgeGap(overlayConfig().notificationEdgeGap);

  // "Same as main" first, then the Notification tab's own positions in this language.
  function fillPositions() {
    const kept = String(positionSelect.val() || '');
    positionSelect.empty().append($('<option>').attr('value', '').text(localeText('settings.notification.option.presetSameAsMain')));
    $('#option_overlayPosition option').each(function () {
      positionSelect.append($('<option>').attr('value', $(this).attr('value')).text($(this).text()));
    });
    positionSelect.val(kept);
  }

  function showGap(gap) {
    gapInput.val(String(gap));
    $('#pp-gap-value').text(`${gap} px`);
  }

  // The rows below the picker show what is saved for the preset it is on.
  function show() {
    const placement = savedPlacement(selectedPreset());
    const position = placement ? placement.position : '';
    positionSelect.val(position);
    showGap(placement ? placement.edgeGap : generalGap());
    // A Custom popup keeps its dragged spot, so a distance has nothing to move there.
    $('#pp-gap-row').prop('hidden', !position || position === 'custom');
  }

  function save(placement) {
    const name = selectedPreset();
    if (!name) return;
    const config = overlayConfig();
    config.notificationPresetPlacement = notificationPlacement.withPresetPlacement(config.notificationPresetPlacement, name, placement);
    autosave();
  }

  // Every preset the notification path can resolve, kept on the one chosen when the list is rebuilt.
  async function refresh(preferred) {
    let names = [];
    try {
      names = ((await ipcRenderer.invoke('list-presets')) || []).map(String).filter(Boolean);
    } catch (err) {
      debug.log(`preset placement: preset list not read (${err})`);
    }
    const wanted = [preferred, selectedPreset(), $('#option_overlayPreset').val(), overlayConfig().notificationPreset].find(
      (name) => name && names.includes(name)
    );
    presetSelect.empty();
    names.forEach((name) => presetSelect.append($('<option>').attr('value', name).text(name)));
    presetSelect.val(wanted || names[0] || '');
    fillPositions();
    show();
  }

  presetSelect.on('change', show);
  positionSelect.on('change', function () {
    const position = String(positionSelect.val() || '');
    const current = savedPlacement(selectedPreset());
    // A preset placed for the first time starts at the general distance, so nothing jumps.
    save(position ? { position, edgeGap: current ? current.edgeGap : generalGap() } : null);
    show();
  });

  $('#btn-pp-reposition').on('click', function () {
    const name = selectedPreset();
    if (!name) return;
    positionSelect.val('custom').trigger('change');
    spawnPresetReposition(name);
  });

  // How many popups on screen moved to the slider's value.
  function moveGapPopups(gap) {
    return ipcRenderer.invoke('preview-notification-edge-gap', gap).catch((err) => {
      debug.log(`preset edge gap preview failed: ${err && (err.message || err)}`);
      return 0;
    });
  }
  // With no popup on screen the first move opens one through this preset, then follows the slider.
  async function openGapPopup(name) {
    gapPopupPending = true;
    try {
      ipcRenderer.send('spawn-overlay-notification', overlayTestData('toast', name));
      for (let waited = 0; waited < GAP_WAIT_MAX_MS; waited += GAP_WAIT_STEP_MS) {
        await new Promise((resolve) => setTimeout(resolve, GAP_WAIT_STEP_MS));
        if (await moveGapPopups(notificationPlacement.normalizeEdgeGap(gapInput.val()))) return;
      }
    } finally {
      gapPopupPending = false;
    }
  }
  gapInput.on('input', async function () {
    const gap = notificationPlacement.normalizeEdgeGap(gapInput.val());
    showGap(gap);
    const name = selectedPreset();
    const position = String(positionSelect.val() || '');
    if (!name || !position || position === 'custom' || gapPopupPending) return;
    // Held in memory at once, so the popup opened below is already placed with it.
    const config = overlayConfig();
    config.notificationPresetPlacement = notificationPlacement.withPresetPlacement(config.notificationPresetPlacement, name, { position, edgeGap: gap });
    if (!(await moveGapPopups(gap))) openGapPopup(name);
  });
  gapInput.on('change', function () {
    const position = String(positionSelect.val() || '');
    if (position) save({ position, edgeGap: notificationPlacement.normalizeEdgeGap(gapInput.val()) });
  });

  // Opening the tab reads the list again: a preset may have been imported or picked elsewhere.
  $("#settingNav li[data-view='presets']").on('click', () => void refresh());
  document.addEventListener('locale-labels-changed', () => {
    fillPositions();
    show();
  });

  return {
    refresh,
    // A preset renamed in the designer keeps its placement under the new name.
    renamed(from, to) {
      const config = overlayConfig();
      config.notificationPresetPlacement = notificationPlacement.movePresetPlacement(config.notificationPresetPlacement, from, to);
      autosave();
      return refresh(to);
    },
    // A deleted preset leaves nothing behind; the main process drops its dragged spot.
    removed(name) {
      const config = overlayConfig();
      config.notificationPresetPlacement = notificationPlacement.movePresetPlacement(config.notificationPresetPlacement, name, '');
      autosave();
      return refresh();
    },
    // A duplicate starts where the preset it was made from goes, dragged spot included.
    copied(from, to) {
      const config = overlayConfig();
      if (!savedPlacement(from)) return refresh(to);
      config.notificationPresetPlacement = notificationPlacement.movePresetPlacement(config.notificationPresetPlacement, from, to, { copy: true });
      autosave();
      ipcRenderer.invoke('copy-preset-anchor', { from, to }).catch((err) => debug.log(`preset placement: spot not copied (${err})`));
      return refresh(to);
    },
  };
}

module.exports = { createPresetPlacementPanel };
