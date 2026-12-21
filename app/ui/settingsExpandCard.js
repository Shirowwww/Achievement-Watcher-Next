'use strict';

/*
  Settings > Notification, the rows under Pause and enlarge that shape the enlarged card. They show
  only while the feature is on; options.ini goes through notificationExpandOptions.js both ways.
*/

const path = require('path');
const expandOptions = require(path.join(__dirname, '..', 'util', 'notificationExpandOptions.js'));

function styleAccent(style) {
  return expandOptions.EXPAND_STYLE_ACCENTS[style] || expandOptions.EXPAND_STYLE_ACCENTS.ps5;
}

// An empty colour is the style's own: the swatch shows it, and the reset button has nothing to undo.
function showAccent($, style, accent) {
  $('#option_overlayExpandAccent')
    .val(accent || styleAccent(style))
    .attr('data-default', accent ? '0' : '1');
  $('#btn-expand-accent-reset').prop('disabled', !accent);
}

function showRows($) {
  $('#options-notify-overlay').toggleClass('expand-off', $('#option_overlayExpand').val() !== 'true');
}

function fill($, overlay) {
  const options = expandOptions.readExpandOptions(overlay);
  $('#option_overlayExpandStyle').val(options.style).change();
  $('#option_overlayExpandSize').val(options.size).change();
  $('#option_overlayExpandAnimation').val(String(options.animation)).change();
  $('#option_overlayExpandOpacity').val(String(options.opacity));
  $('#overlayExpandOpacity-value').text(`${options.opacity}%`);
  $('#option_overlayExpandBlocks input').each(function () {
    this.checked = options.blocks.includes(this.value);
  });
  showAccent($, options.style, options.accent);
  showRows($);
}

// The rows as [overlay] keys, bounded like options.ini.
function read($) {
  const accent = $('#option_overlayExpandAccent');
  const blocks = $('#option_overlayExpandBlocks input:checked')
    .map(function () {
      return this.value;
    })
    .get();
  return expandOptions.normalizeExpandOptions({
    notificationExpandStyle: $('#option_overlayExpandStyle').val(),
    notificationExpandSize: $('#option_overlayExpandSize').val(),
    notificationExpandAccent: accent.attr('data-default') === '1' ? '' : accent.val(),
    notificationExpandOpacity: $('#option_overlayExpandOpacity').val(),
    notificationExpandBlocks: blocks.join(','),
    notificationExpandAnimation: $('#option_overlayExpandAnimation').val() !== 'false',
  });
}

function bind($, { autosave, preview }) {
  $('#option_overlayExpand').on('change', () => showRows($));
  $('#option_overlayExpandStyle').on('change', function () {
    if ($('#option_overlayExpandAccent').attr('data-default') === '1') showAccent($, this.value, '');
  });
  $('#option_overlayExpandBlocks').on('change', 'input', autosave);
  $('#option_overlayExpandAccent')
    .on('input', function () {
      $(this).attr('data-default', '0');
      $('#btn-expand-accent-reset').prop('disabled', false);
    })
    .on('change', autosave);
  $('#btn-expand-accent-reset').on('click', () => {
    showAccent($, $('#option_overlayExpandStyle').val(), '');
    autosave();
  });
  $('#option_overlayExpandOpacity')
    .on('input', function () {
      $('#overlayExpandOpacity-value').text(`${this.value}%`);
    })
    .on('change', autosave);
  $('#btn-expand-preview').on('click', preview);
}

module.exports = { fill, read, bind, showRows, sampleGameProgress: expandOptions.sampleGameProgress };
