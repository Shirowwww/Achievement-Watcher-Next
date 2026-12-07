'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');

const settings = require('../../app/settings.js');
const cornerStyle = require('../../app/util/cornerStyle.js');

const appDir = path.join(__dirname, '..', '..', 'app');

function profileWith(generalLines) {
  const userData = makeTempDir('aw-square-corners-');
  fs.mkdirSync(path.join(userData, 'cfg'), { recursive: true });
  fs.writeFileSync(path.join(userData, 'cfg', 'options.ini'), `[achievement]\nlang=english\n[general]\n${generalLines}\n`, 'utf8');
  settings.setUserDataPath(userData);
}

function fakeDocument() {
  const attributes = new Set();
  return {
    attributes,
    documentElement: {
      toggleAttribute(name, force) {
        if (force) attributes.add(name);
        else attributes.delete(name);
      },
    },
  };
}

test('rounded corners stay the default on a new or upgraded profile', () => {
  assert.equal(settings.defaults().general.squareCorners, false);
  profileWith('theme=default');
  assert.equal(settings.load().general.squareCorners, false);
});

test('square corners survive a save and a reload', async () => {
  profileWith('');
  const config = settings.load();
  config.general.squareCorners = true;
  await settings.save(config);
  assert.equal(settings.load().general.squareCorners, true);
  config.general.squareCorners = false;
  await settings.save(config);
  assert.equal(settings.load().general.squareCorners, false);
});

test('a hand-edited value that is not a boolean falls back to rounded', () => {
  profileWith('squareCorners=yes');
  assert.equal(settings.load().general.squareCorners, false);
});

test('the setting puts the attribute on <html> and takes it off again', () => {
  const doc = fakeDocument();
  cornerStyle.apply(doc, cornerStyle.isSquare({ squareCorners: true }));
  assert.deepEqual([...doc.attributes], [cornerStyle.ATTRIBUTE]);
  cornerStyle.apply(doc, cornerStyle.isSquare({ squareCorners: false }));
  assert.deepEqual([...doc.attributes], []);
  // A string from the form is not a yes: only the saved boolean squares the corners.
  assert.equal(cornerStyle.isSquare({ squareCorners: 'true' }), false);
  assert.equal(cornerStyle.isSquare(undefined), false);
  assert.doesNotThrow(() => cornerStyle.apply(null, true));
});

test('the row sits in the Theme card of Appearance, shown in Simple mode too', () => {
  const html = fs.readFileSync(path.join(appDir, 'view', 'app.html'), 'utf8');
  const section = html.slice(html.indexOf('<section class="content" data-view="appearance">'), html.indexOf('<div id="profile-band"'));
  const row = section.slice(section.lastIndexOf('<li', section.indexOf('id="option_squareCorners"')), section.indexOf('</li>', section.indexOf('id="option_squareCorners"')));
  assert.ok(section.includes('id="option_squareCorners"'), 'the select is in the Theme card');
  assert.ok(!row.includes('data-advanced'), 'not an Advanced-only row');
  assert.match(row, /<option value="false" selected>/, 'off until chosen');
});

test('the saved choice is applied at startup, read on save and previewed on change', () => {
  const app = fs.readFileSync(path.join(appDir, 'app.js'), 'utf8');
  const ui = fs.readFileSync(path.join(appDir, 'ui', 'settings.js'), 'utf8');
  const startup = app.slice(app.indexOf('const savedTheme = '), app.indexOf("ipcRenderer.send('theme-applied')"));
  assert.match(startup, /cornerStyle\.apply\(document, cornerStyle\.isSquare\(app\.config\.general\)\)/, 'applied before the window is shown');
  assert.match(ui, /app\.config\.general\.squareCorners = \$\('#option_squareCorners'\)\.val\(\) === 'true'/);
  assert.match(ui, /\$\('#option_squareCorners'\)\.on\('change'/);
});
