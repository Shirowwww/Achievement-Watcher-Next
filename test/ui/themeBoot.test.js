'use strict';

/*
  The saved theme is on the main window's page before its first paint: a custom look used to open in
  the default blue, then change piece by piece. util/themeBoot.js builds and applies it; these pin
  what it builds, how it lands on a page, and that the page asks for it from <head>.
*/

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const appDir = path.join(__dirname, '..', '..', 'app');
const themeBoot = require(path.join(appDir, 'util', 'themeBoot.js'));
const themeLayers = require(path.join(appDir, 'util', 'themeLayers.js'));
const { mainProcessSource } = require('../helpers/mainProcessSource.js');

const BUILTINS = Object.keys(themeLayers.BUILTIN_COLORS);

// The few DOM members applyBootTheme touches, so this runs without a browser.
function fakeDocument() {
  const byId = new Map();
  const attributes = new Set();
  const head = {
    children: [],
    appendChild(node) {
      this.children.push(node);
      if (node.id) byId.set(node.id, node);
    },
  };
  return {
    head,
    documentElement: { dataset: {}, toggleAttribute: (name, on) => (on ? attributes.add(name) : attributes.delete(name)), attributes },
    getElementById: (id) => byId.get(id) || null,
    createElement: (tag) => ({ tagName: tag.toUpperCase(), id: '', textContent: '' }),
  };
}

test('a built-in theme is the page attribute alone, with nothing injected', () => {
  const boot = themeBoot.bootTheme({ theme: 'oled' }, null, BUILTINS);
  assert.deepEqual(boot, { name: 'oled', theme: 'oled', css: '', square: false });
});

test('a custom, user or imported theme keeps the attribute on default and brings its CSS', () => {
  const payload = { appCss: ':root { --bg-base: #000; }', userCss: '' };
  for (const name of ['custom', 'user:Midnight', 'pack:Neon']) {
    const boot = themeBoot.bootTheme({ theme: name }, payload, BUILTINS);
    assert.equal(boot.theme, 'default', name);
    assert.equal(boot.css, ':root { --bg-base: #000; }', name);
  }
});

test('a missing or unknown saved theme falls back to the default, as settings.js does', () => {
  assert.equal(themeBoot.bootTheme({}, null, BUILTINS).theme, 'default');
  assert.equal(themeBoot.bootTheme(null, null, BUILTINS).theme, 'default');
  assert.equal(themeBoot.bootTheme({ theme: 'no-such-theme' }, null, BUILTINS).theme, 'default');
});

test('square corners read from options.ini whether parsed to a boolean or left as text', () => {
  assert.equal(themeBoot.bootTheme({ squareCorners: true }, null, BUILTINS).square, true);
  assert.equal(themeBoot.bootTheme({ squareCorners: 'true' }, null, BUILTINS).square, true);
  assert.equal(themeBoot.bootTheme({ squareCorners: 'false' }, null, BUILTINS).square, false);
});

test('applying it sets the attribute and injects the CSS into the element app.js later replaces', () => {
  const doc = fakeDocument();
  assert.equal(themeBoot.applyBootTheme(doc, { theme: 'default', css: ':root{--bg-base:#000}', square: true }), true);
  assert.equal(doc.documentElement.dataset.theme, 'default');
  assert.ok(doc.documentElement.attributes.has('data-square-corners'));
  const style = doc.getElementById(themeBoot.STYLE_ID);
  assert.equal(style.textContent, ':root{--bg-base:#000}');
  assert.equal(themeBoot.STYLE_ID, 'aw-user-theme', 'the id userThemes.applyCss() looks for');
  themeBoot.applyBootTheme(doc, { theme: 'default', css: ':root{--bg-base:#111}' });
  assert.equal(doc.head.children.length, 1, 'a second call reuses the element');
});

test('a missing answer leaves the page untouched, so app.js still applies the theme', () => {
  const doc = fakeDocument();
  assert.equal(themeBoot.applyBootTheme(doc, null), false);
  assert.equal(themeBoot.applyBootTheme(doc, 'oled'), false);
  assert.equal(doc.documentElement.dataset.theme, undefined);
  assert.equal(doc.head.children.length, 0);
});

test('the page asks for the theme from <head>, after the stylesheets, and the main process answers', () => {
  const html = fs.readFileSync(path.join(appDir, 'view', 'app.html'), 'utf8');
  const head = html.slice(0, html.indexOf('</head>'));
  const early = head.indexOf('<script src="../ui/earlyTheme.js"');
  assert.ok(early > -1, 'earlyTheme.js is loaded in <head>');
  assert.ok(early > head.lastIndexOf('<link rel="stylesheet"'), 'its injected rules must come after app.css');
  const script = fs.readFileSync(path.join(appDir, 'ui', 'earlyTheme.js'), 'utf8');
  assert.match(script, /sendSync\('get-boot-theme-sync'\)/);
  const main = mainProcessSource();
  assert.match(main, /ipcMain\.on\('get-boot-theme-sync'/);
  // sendSync waits for event.returnValue: every path of the handler has to set it.
  const handler = main.slice(main.indexOf("ipcMain.on('get-boot-theme-sync'"), main.indexOf('let earlyBackgroundKey'));
  assert.equal((handler.match(/event\.returnValue = /g) || []).length, 2);
  assert.match(handler, /catch \(err\)[\s\S]*event\.returnValue = null/);
});

test('app.js does not clear the early CSS before the theme payload replaces it', () => {
  const renderer = fs.readFileSync(path.join(appDir, 'app.js'), 'utf8');
  const boot = renderer.slice(renderer.indexOf('const savedTheme = '), renderer.indexOf(".finally(themeReady)"));
  assert.ok(boot.length > 0);
  assert.doesNotMatch(boot, /applyCss\(''\);\s*\/\/ The main process/);
  assert.doesNotMatch(boot.slice(0, boot.indexOf('.invoke(')), /applyCss\(/);
  assert.match(boot, /\.invoke\('get-theme-payload', savedTheme\)/);
});
