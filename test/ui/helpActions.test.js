'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const root = path.join(__dirname, '..', '..');
const html = fs.readFileSync(path.join(root, 'app', 'view', 'app.html'), 'utf8');
const loader = fs.readFileSync(path.join(root, 'app', 'locale', 'loader.js'), 'utf8');
const settingsUi = fs.readFileSync(path.join(root, 'app', 'ui', 'settings.js'), 'utf8');
const localeDir = path.join(root, 'app', 'locale', 'lang');

test('help stays focused instead of duplicating the settings sidebar', () => {
  assert.doesNotMatch(html, /data-help-view=|help-action-/);
  assert.doesNotMatch(loader, /bindHelpAction/);
  assert.doesNotMatch(settingsUi, /\$\('#settings \[data-help-view\]'\)/);
  // The one row of links Help does carry leaves the app entirely - documentation, the tracker, the
  // release page - so it duplicates no sidebar entry. Its addresses come from app/util/links.js.
  assert.match(html, /id="help-links-title"/, 'the online-help row must exist');
  assert.doesNotMatch(html, /class="help-link"[^>]*href="http/, 'a help link must not spell out its address');
  for (const key of ['documentation', 'faq', 'troubleshooting', 'issues', 'download', 'community.forum', 'community.discord']) {
    assert.match(html, new RegExp(`data-aw-link="${key}"`), `the ${key} link must name its registry key`);
  }
  assert.match(loader, /bindHelpText\('help-links-title', help\.links\.title\)/, 'its heading is localized');
  // The forum thread reaches people who never open the tracker, so its label is translated too.
  assert.match(loader, /bindHelpText\('help-link-forum', help\.links\.forum\)/, 'the forum label is localized');
  // Game health leads the topic list: it is the panel a player reaches for when a game misbehaves.
  assert.match(html, /id="help-gamehealth-list"/, 'the Game health panel must exist');
  assert.match(loader, /bindHelpList\('help-gamehealth-list', help\.gameHealth\)/);
  // "Generated configs" was folded into Steam emulators - same subject, one card fewer.
  assert.doesNotMatch(html, /id="help-config-list"/, 'the Generated configs panel is merged away');
  assert.doesNotMatch(loader, /help\.config\b/);
  assert.match(html, /<script src="\.\.\/ui\/help\.js"/, 'the dynamic help module must be loaded by the settings page');
  assert.match(html, /id="help-search-input"[^>]*aria-controls="help-grid"/, 'help search must name its result region');
  assert.match(html, /id="help-no-results"[^>]*role="status"/, 'empty search results must be announced');
  for (const [id, key] of [
    ['help-setup-title', 'setupTitle'],
    ['help-topics-title', 'topicsTitle'],
    ['help-no-results', 'noResults'],
  ]) {
    assert.match(loader, new RegExp(`bindHelpText\\('${id}', help\\.${key}\\)`));
  }
  assert.match(loader, /help\.searchPlaceholder/);
});

test('every bundled locale supplies the help interface labels', () => {
  for (const file of fs.readdirSync(localeDir).filter((name) => name.endsWith('.json'))) {
    const locale = JSON.parse(fs.readFileSync(path.join(localeDir, file), 'utf8'));
    for (const key of ['setupTitle', 'topicsTitle', 'searchPlaceholder', 'noResults']) {
      assert.ok(String(locale.settings?.help?.[key] || '').trim(), `${file}: missing help.${key}`);
    }
  }
});

test('all 17 Help topics are populated, rendered and localized', () => {
  const helpModule = require('../../app/ui/help.js');
  assert.strictEqual(Object.keys(helpModule.HELP_LISTS).length, 17);
  for (const [id, key] of Object.entries(helpModule.HELP_LISTS)) {
    assert.match(html, new RegExp(`id="${id}"`), `${key}: missing DOM list`);
    for (const file of fs.readdirSync(localeDir).filter((name) => name.endsWith('.json'))) {
      const locale = JSON.parse(fs.readFileSync(path.join(localeDir, file), 'utf8'));
      if (key === 'uplay') {
        assert.match(loader, /bindHelpList\(\s*'help-uplay-list',\s*uplayHelp\s*\?/s, 'uplay: missing derived locale binding');
        const uplay = locale.settings.emulator && locale.settings.emulator.uplay;
        assert.ok(
          uplay && [uplay.packageHelp, [uplay.import, uplay.restore].filter(Boolean).join(' / '), uplay.repairHelp].filter(Boolean).length >= 2,
          `${file}: incomplete settings.emulator.uplay help`
        );
      } else {
        assert.match(loader, new RegExp(`bindHelpList\\('${id}', help\\.${key}\\)`), `${key}: missing locale binding`);
        assert.ok(Array.isArray(locale.settings.help[key]) && locale.settings.help[key].length >= 2, `${file}: incomplete help.${key}`);
      }
    }
  }
});

test('every topic sits in one localized group', () => {
  const helpModule = require('../../app/ui/help.js');
  const groups = ['start', 'problems', 'emulators', 'personalize'];
  for (const group of groups) {
    assert.match(html, new RegExp(`data-help-group="${group}"`), `${group}: missing group section`);
    assert.match(loader, new RegExp(`bindHelpText\\('help-group-${group}', help\\.groups\\.${group}\\)`), `${group}: missing heading binding`);
  }
  // No topic may fall outside a group, or it would render above every heading with no context.
  const grouped = html.split('data-help-group=').slice(1).join('');
  for (const id of Object.keys(helpModule.HELP_LISTS)) {
    assert.ok(grouped.includes(`id="${id}"`), `${id}: topic is not inside a group`);
  }
  // The notification topic reuses the settings tab's own label rather than a title of its own.
  assert.match(loader, /bindHelpText\('help-notif-title', template\.settings\.sideMenu && template\.settings\.sideMenu\.notification\)/);
  for (const file of fs.readdirSync(localeDir).filter((name) => name.endsWith('.json'))) {
    const locale = JSON.parse(fs.readFileSync(path.join(localeDir, file), 'utf8'));
    for (const group of groups) {
      assert.ok(String(locale.settings.help.groups?.[group] || '').trim(), `${file}: missing help.groups.${group}`);
    }
  }
});

test('Help facts stay aligned with the current implementation', () => {
  const helpModule = require('../../app/ui/help.js');
  const english = JSON.parse(fs.readFileSync(path.join(localeDir, 'english.json'), 'utf8'));
  const settingsDefaults = fs.readFileSync(path.join(root, 'app', 'settings.js'), 'utf8');
  const mainProcess = fs.readFileSync(path.join(root, 'app', 'electron', 'init.js'), 'utf8');
  const steamParser = fs.readFileSync(path.join(root, 'app', 'parser', 'steam.js'), 'utf8');
  const userThemes = fs.readFileSync(path.join(root, 'app', 'util', 'userThemes.js'), 'utf8');

  assert.match(settingsDefaults, /BACK\+START\+LEFT_SHOULDER/);
  assert.match(settingsDefaults, /LEFT_SHOULDER\+X/);
  assert.match(settingsDefaults, /LEFT_SHOULDER\+RIGHT_SHOULDER/);
  assert.match(mainProcess, /CommandOrControl\+Alt\+Shift\+Up/);
  assert.match(mainProcess, /CommandOrControl\+Alt\+Shift\+5/);
  // Click-through is now a setting whose default the help names.
  assert.match(settingsDefaults, /DEFAULT_INTERACT_HOTKEY = 'Ctrl\+Alt\+Shift\+C'/);
  assert.match(steamParser, /DESC_RECHECK_MS = 3 \* 24 \* 60 \* 60 \* 1000/);
  assert.match(userThemes, /path\.join\(String\(userDataPath \|\| ''\), 'themes'\)/);

  assert.match(english.settings.help.controller.join(' '), /Back \+ Start \+ LB[\s\S]*LB \+ X[\s\S]*LB \+ RB/);
  assert.match(english.settings.help.shortcuts.join(' '), /Ctrl\+Alt\+Shift\+Arrows[\s\S]*Ctrl\+Alt\+Shift\+1-5[\s\S]*Ctrl\+Alt\+Shift\+C/);
  // The recheck delay is a troubleshooting answer ("my new achievements are missing"), not a tip.
  assert.match(english.settings.help.troubleshoot.join(' '), /within 3 days/);
  assert.match(english.settings.help.themes.join(' '), /<userData>\\themes/);
  const emulatorHelp = helpModule.withEmulatorRepairHelp(english.settings);
  assert.ok(!emulatorHelp.steam.includes(english.settings.emulator.uplay.packageHelp));
  assert.ok(emulatorHelp.uplay.includes(english.settings.emulator.uplay.packageHelp));
  assert.ok(emulatorHelp.uplay.includes(english.settings.emulator.uplay.repairHelp));
  assert.ok(emulatorHelp.uplay.includes(english.settings.emulator.uplay.proxyHelp));
  assert.doesNotMatch(JSON.stringify(english.settings.help), /ColdClient|Launch\.bat|launch helpers/i);
  assert.doesNotMatch(html, /option_mode|option_createLaunchBat/);
});

test('controller help text shows localized button names and no stale window-mode bindings', () => {
  const english = JSON.parse(fs.readFileSync(path.join(localeDir, 'english.json'), 'utf8'));
  const french = JSON.parse(fs.readFileSync(path.join(localeDir, 'french.json'), 'utf8'));

  for (const locale of [english, french]) {
    const helpText =
      locale.settings.help.controller.join(' ') +
      ' ' +
      locale.settings.help.overlay.join(' ') +
      ' ' +
      locale.overlay.controllerHint;
    assert.doesNotMatch(helpText, /RB\+Y|window move\/resize|Contrôle de la fenêtre/, 'removed window mode must not be documented');
  }

  assert.match(english.settings.help.controller[0], /Back \+ Start/);
  assert.match(french.settings.help.controller[0], /Select \+ Start/);
  assert.match(french.overlay.controllerHint, /Select \+ Start/);
  assert.match(english.settings.help.controller[0], /Back \+ Start \+ LB/);
  assert.match(french.settings.help.controller[0], /Select \+ Start \+ LB/);
});
