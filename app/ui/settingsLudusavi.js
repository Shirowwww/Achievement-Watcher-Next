'use strict';

/*
  Settings > Advanced > Game saves: whether a game's saves are backed up with Ludusavi when it closes,
  which Ludusavi is used, and how the last backup went. Saved with the rest of the page.
*/

const { findLudusavi, readLastBackup } = require('../util/ludusavi.js');

const SELECT = '#option_ludusavi';
const LAST_TEXT = {
  saved: 'settings.advanced.diag.ludusavi.saved',
  none: 'settings.advanced.diag.ludusavi.none',
  unknown: 'settings.advanced.diag.ludusavi.unknown',
  failed: 'settings.advanced.diag.ludusavi.failed',
};

function createLudusaviSetting({ $, localeText, userData, pick, find = findLudusavi, last = readLastBackup, when = (at) => new Date(at).toLocaleString() }) {
  let chosen = '';

  function paint() {
    const on = $(SELECT).val() === 'true';
    $('#ludusavi-row').prop('hidden', !on);
    const result = on ? last(userData()) : null;
    $('#ludusavi-last').prop('hidden', !result);
    if (!on) return;
    const command = find(chosen);
    $('#ludusavi-path')
      .text(command ? command.shown : localeText('settings.advanced.diag.ludusavi.missing'))
      .attr('title', command ? command.shown : '')
      .toggleClass('is-missing', !command);
    if (result) $('#ludusavi-last').text(localeText(LAST_TEXT[result.result], { game: result.game, date: when(result.at) }));
  }

  return {
    bind() {
      $(SELECT).on('change', paint);
      $('#ludusavi-choose').on('click', () => {
        const file = pick();
        if (!file) return;
        chosen = file;
        $(SELECT).trigger('change'); // repaints, and tells the footer there is something to save
      });
    },
    open(config) {
      chosen = config.ludusavi.path;
      paint();
    },
    save(config) {
      config.ludusavi.path = chosen;
    },
    paint,
  };
}

module.exports = { createLudusaviSetting };
