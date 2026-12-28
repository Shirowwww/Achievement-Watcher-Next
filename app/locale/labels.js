'use strict';

/*
  The page names its own texts, as paths into the locale files, so a row can move or be added in
  app.html alone:
    data-lang="settings.general.theme.name"                            the element's text
    data-lang-fill="percent=10"                                        what goes in its {placeholders}
    data-lang-attr="title:refreshLibrary aria-label:refreshLibrary"    its attributes
    data-lang-empty="settings.notification.option.soundNone"           the first choice of a menu filled at runtime
*/

const { localeText, interpolate } = require('./t.js');

function textAt(locale, key) {
  return key.split('.').reduce((node, name) => (node == null ? node : node[name]), locale);
}

function paintLabels(root, locale) {
  for (const node of root.querySelectorAll('[data-lang]')) {
    const text = textAt(locale, node.dataset.lang);
    if (typeof text !== 'string') continue;
    const fill = node.dataset.langFill;
    node.textContent = fill ? interpolate(text, Object.fromEntries([fill.split('=')])) : text;
  }
  for (const node of root.querySelectorAll('[data-lang-attr]')) {
    for (const pair of node.dataset.langAttr.split(' ')) {
      const [name, key] = pair.split(':');
      const text = textAt(locale, key);
      if (typeof text === 'string') node.setAttribute(name, text);
    }
  }
}

// For an element whose wording follows what it shows: written now, and again on a change of language.
function setLabel(node, key) {
  if (!node) return;
  node.dataset.lang = key;
  const text = localeText(key);
  if (text && node.textContent !== text) node.textContent = text;
}

// An <option> of a menu filled at runtime. Text that is not a file or preset name comes from the locale.
function labelledOption(value, key) {
  const option = document.createElement('option');
  option.setAttribute('value', value);
  setLabel(option, key);
  return option;
}

const emptyOption = (select) => labelledOption('', select.dataset.langEmpty);

module.exports = { paintLabels, setLabel, labelledOption, emptyOption };
