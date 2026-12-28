'use strict';

// A page script giving the renderer files under test the English locale, and the two modules that
// read it, as the app's own page has them. Any other require throws, as in a page without Node.

const fs = require('node:fs');
const path = require('node:path');

const localeDir = path.join(__dirname, '..', '..', 'app', 'locale');
const source = (file) => fs.readFileSync(path.join(localeDir, file), 'utf8');

function pageLocaleScript() {
  const english = JSON.stringify(JSON.parse(source('lang/english.json'))).replace(/</g, '\\u003c');
  return `window.appLocale = ${english};
  window.require = (() => {
    const files = { 't.js': (module, require) => { ${source('t.js')} }, 'labels.js': (module, require) => { ${source('labels.js')} } };
    const loaded = {};
    return function require(id) {
      const name = String(id).split('/').pop();
      if (!files[name]) throw new Error('no ' + id + ' in this page');
      if (!loaded[name]) { loaded[name] = { exports: {} }; files[name](loaded[name], require); }
      return loaded[name].exports;
    };
  })();`;
}

module.exports = { pageLocaleScript };
