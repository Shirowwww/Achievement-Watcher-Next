'use strict';

const path = require('path');
const appPath = path.join(__dirname, '..');

const merge = require('deepmerge');
const ffs = require('../util/fsAsync');
const { withPlatformText } = require('./platformText.js');
const { interpolate } = require('./t.js');
const { paintLabels } = require('./labels.js');

const langDir = path.join(appPath, 'locale/lang');
const uiLanguages = require(path.join(appPath, 'locale/uiLanguages.js'));

// Fired on document after every load: the first one and each language change or library refresh.
const LOCALE_CHANGED = 'locale-labels-changed';

module.exports.load = async (lang = 'english') => {
  if (!uiLanguages.has(lang)) lang = 'english';

  let english = JSON.parse(await ffs.readFile(path.join(langDir, 'english.json'), 'utf8'));
  let template;
  try {
    if (lang != 'english') {
      let requested = JSON.parse(await ffs.readFile(path.join(langDir, `${lang}.json`), 'utf8'));
      template = merge(english, requested, {
        arrayMerge: (dest, src) => src,
        isEmpty: (a) => a === null || a === '',
      });
    } else {
      template = english;
    }
  } catch (err) {
    console.warn(err);
    template = english;
  }

  template = withPlatformText(template);
  let locale = uiLanguages.get(lang).webapi;

  if (template) {
    // Read by locale/t.js for everything written at runtime (dialogs, menus).
    window.appLocale = template;
    translateUI(lang, locale, template);
    // Text written outside the DOM walk listens for this event (native listeners, so one that throws
    // is logged and the others still run). Accessible names are derived from all of those labels, so
    // they are computed once every listener has written its own.
    document.dispatchEvent(new Event(LOCALE_CHANGED));
    try {
      window.refreshAccessibleNames();
    } catch (err) {
      console.warn(err);
    }
  } else {
    throw 'Unexpected Error';
  }

  return locale;
};

function translateUI(lang, locale, template) {
  fillLanguages(lang);
  $('html').attr('lang', `${locale.toLowerCase()}`);
  for (const root of [document, document.querySelector('title-bar')?.shadowRoot]) if (root) paintLabels(root, template);
  paintDerivedTexts(template);
}

function fillLanguages(lang) {
  const options = uiLanguages.all().map(({ api, native, displayName }) =>
    $('<option>').attr({ value: api, 'data-tooltip': native, title: displayName, selected: api === lang }).text(native)
  );
  $('#option_lang').empty().append(options);
}

// The few texts that are not one string of the locale file as it stands.
function paintDerivedTexts(template) {
  // The "%" after the average is a text node: French writes it after a non-breaking space.
  const sign = $('#profile-completion-average .data')[0]?.nextSibling;
  if (sign && sign.nodeType === 3) sign.textContent = `${template.profileChips.percentSign} `;
  // One action, one name: the button reads like its menu entry, minus the ellipsis.
  $('#btn-reset-achievements span').text(template.dialogs['reset-ach-menu'].replace(/[….]+$/, ''));
  // An empty folder list names the two buttons above it, in their own words.
  const folder = template.settings.folder;
  for (const [list, add] of [['#dirlist', folder.add], ['#libdirlist', folder.addLibrary]]) {
    $(list).attr('data-empty', `${folder.empty} ${interpolate(folder.emptyHint, { smartFind: folder.smartFind, add })}`);
  }
}
