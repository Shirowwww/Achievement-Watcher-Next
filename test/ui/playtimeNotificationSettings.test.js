'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

const settings = require('../../app/settings.js');
const ini = require('../../app/util/ini.js');
const { playtimePresetFor, playtimePresetValues } = require('../../app/util/notificationPreset.js');
const { PRESET_ENGINE_SOURCE } = (() => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'util', 'customPreset.js'), 'utf8');
  return { PRESET_ENGINE_SOURCE: source.slice(source.indexOf('const PRESET_ENGINE'), source.indexOf('].join(', source.indexOf('const PRESET_ENGINE'))) };
})();

const root = path.join(__dirname, '..', '..');
const read = (...parts) => fs.readFileSync(path.join(root, ...parts), 'utf8');

function quietLoad() {
  const log = console.log;
  try {
    console.log = () => {};
    return settings.load();
  } finally {
    console.log = log;
  }
}

function tempProfile(t) {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-playtime-settings-'));
  t.after(() => fs.rmSync(userData, { recursive: true, force: true }));
  settings.setUserDataPath(userData);
  return userData;
}

test('the playtime preset and words survive the Settings save and a reload', async (t) => {
  const userData = tempProfile(t);
  const config = quietLoad();
  assert.equal(config.overlay.notificationPresetPlaytime, '', 'same as unlocks by default');
  config.overlay.notificationPresetPlaytime = 'Glass';
  config.notification.playtimeLaunchTitle = 'Back to {game}';
  config.notification.playtimeEndText = 'Played {duration};\nsee you';
  await settings.save(config);

  const saved = ini.parse(fs.readFileSync(path.join(userData, 'cfg', 'options.ini'), 'utf8'));
  assert.equal(saved.overlay.notificationPresetPlaytime, 'Glass');
  assert.equal(saved.notification.playtimeEndText, 'Played {duration}; see you', 'saved as one line');

  const reloaded = quietLoad();
  assert.equal(reloaded.overlay.notificationPresetPlaytime, 'Glass');
  assert.equal(reloaded.notification.playtimeLaunchTitle, 'Back to {game}');
  assert.equal(reloaded.notification.playtimeEndText, 'Played {duration}; see you');
  assert.equal(reloaded.notification.playtimeEndTitle, '');
  // An options.ini from before the popups were split: one preset, both popups keep it.
  assert.equal(reloaded.overlay.notificationPresetPlaytimeLaunch, '');
  assert.equal(reloaded.overlay.notificationPresetPlaytimeEnd, '');
});

test('a preset of its own for each playtime popup survives the save and a reload', async (t) => {
  const userData = tempProfile(t);
  const config = quietLoad();
  Object.assign(config.overlay, playtimePresetValues('Minimal', 'Glass'));
  await settings.save(config);
  const saved = ini.parse(fs.readFileSync(path.join(userData, 'cfg', 'options.ini'), 'utf8'));
  assert.equal(saved.overlay.notificationPresetPlaytime, '');
  assert.equal(saved.overlay.notificationPresetPlaytimeLaunch, 'Minimal');
  assert.equal(saved.overlay.notificationPresetPlaytimeEnd, 'Glass');
  const reloaded = quietLoad();
  assert.equal(playtimePresetFor(reloaded.overlay, 'launch'), 'Minimal');
  assert.equal(playtimePresetFor(reloaded.overlay, 'end'), 'Glass');
});

test('the playtime card is its own list, bound and read by id, after the rows bound by position', () => {
  const html = read('app', 'view', 'app.html');
  const card = html.match(/<ul id="options-notify-playtime">([\s\S]*?)<\/ul>/);
  assert.ok(card, 'the playtime card exists');
  for (const id of ['option_overlayPresetPlaytimeLaunch', 'option_overlayPresetPlaytimeEnd', 'option_playtimeLaunchTitle', 'option_playtimeLaunchText', 'option_playtimeEndTitle', 'option_playtimeEndText']) {
    assert.match(card[1], new RegExp(`id="${id}"`), `${id} is in the playtime card`);
  }
  for (const input of card[1].match(/<input\b[^>]*>/g)) assert.match(input, /maxlength="120"/);
  // Usable in Simple mode: nothing in the card is gated as advanced.
  const cardBlock = html.slice(html.lastIndexOf('<div class="arrow-list', html.indexOf('<ul id="options-notify-playtime">')), html.indexOf('<ul id="options-notify-playtime">'));
  assert.doesNotMatch(cardBlock + card[1], /data-advanced/);
  // The rows bound by nth-child are untouched.
  const common = html.match(/<ul id="options-notify-common">([\s\S]*?)<\/ul>/)[1];
  assert.equal([...common.matchAll(/<li\b/g)].length, 10);

  const loader = read('app', 'locale', 'loader.js');
  for (const id of ['overlay-playtime-title', 'lbl-overlayPresetPlaytimeLaunch', 'lbl-overlayPresetPlaytimeEnd', 'lbl-playtimeLaunch', 'lbl-playtimeEnd', 'playtime-text-help']) {
    assert.match(loader, new RegExp(`\\$\\('#${id}'\\)`), `${id} is labelled by id`);
  }
  assert.doesNotMatch(loader, /options-notify-playtime[^\n]*nth-child/);

  const ui = read('app', 'ui', 'settings.js');
  assert.match(ui, /Object\.assign\(app\.config\.overlay, playtimePresetValues\(\$\('#option_overlayPresetPlaytimeLaunch'\)\.val\(\), \$\('#option_overlayPresetPlaytimeEnd'\)\.val\(\)\)\)/);
  // Each menu opens on the preset its popup uses, the shared one included.
  assert.match(ui, /\['#option_overlayPresetPlaytimeLaunch', playtimePresetFor\(cfgOverlay, 'launch'\)\]/);
  assert.match(ui, /\['#option_overlayPresetPlaytimeEnd', playtimePresetFor\(cfgOverlay, 'end'\)\]/);
  // Both preset rows fold away when popups are off; the words serve toasts too.
  assert.match(ui, /#options-notify-playtime > li\.playtime-preset-row'\)\.each/);
  assert.equal([...card[1].matchAll(/<li class="[^"]*playtime-preset-row/g)].length, 2);
  assert.match(ui, /settingsPlaytimeText\.normalizePlaytimeText\(\$\('#option_' \+ key\)\.val\(\)\)/);
  assert.match(ui, /\$\('#options-notify-playtime'\)\.on\('change', 'input', autosaveNotifications\)/);
});

test('live popups and the Settings test both give playtime its own preset and placement', () => {
  const init = read('app', 'electron', 'init.js');
  assert.match(init, /const pickedPlaytime = notificationType === 'playtime' \? playtimePresetFor\(ov, args\.playtimePhase\) : '';/);
  assert.match(init, /playtime: pickedPlaytime,[\s\S]{0,80}kind: notificationType/);
  assert.match(init, /playtimePreset: notificationType === 'playtime' && isPlaytimePreset\(preset, pickedPlaytime\)/);
  // Both popups' presets are measured ahead, so neither first popup lands off its spot.
  assert.match(init, /new Set\(\[playtimePresetFor\(ov, 'launch'\), playtimePresetFor\(ov, 'end'\)\]\)/);
  const ui = read('app', 'ui', 'settings.js');
  assert.match(ui, /const preset = namedPreset \|\| pickedPlaytime \|\| overrides\.preset \|\| globalPreset;/);
  assert.match(ui, /playtimePreset: Boolean\(pickedPlaytime\) && preset === pickedPlaytime/);
  // The test button and the designer ask for the preset of the popup they show.
  assert.match(ui, /const pickedPlaytime = kind === 'playtime' \? playtimePresetChoice\(cfgOverlay, playtimePhase\) : '';/);
  // Rename, delete and import keep the playtime menu in step with the others.
  const designer = read('app', 'ui', 'presetDesigner.js');
  assert.match(designer, /const OVERLAY_PRESET_TYPE_IDS = \[[^\]]*'#option_overlayPresetPlaytimeLaunch',\s*'#option_overlayPresetPlaytimeEnd'/);
  assert.doesNotMatch(designer + ui + init, /option_overlayPresetPlaytime'/, 'no menu left under the old id');
});

test('the designer previews both playtime popups, Preview included', () => {
  const html = read('app', 'view', 'app.html');
  const states = html.slice(html.indexOf('id="pd-state"'), html.indexOf('id="pd-play"'));
  assert.match(states, /data-state="playtime-launch" data-lang="preview\.playtimeLaunch"/);
  assert.match(states, /data-state="playtime-end" data-lang="preview\.playtimeEnd"/);
  const designer = read('app', 'ui', 'presetDesigner.js');
  assert.match(designer, /const PLAYTIME_STATES = \['playtime-launch', 'playtime-end'\];/);
  assert.match(designer, /const SAN_LIVE_STATES = \[[^\]]*'playtime-launch', 'playtime-end'\]/);
  assert.match(designer, /previewState === 'playtime-end'\s*\? 'playtime'/);
  const ui = read('app', 'ui', 'settings.js');
  assert.match(ui, /const kind = requestedKind === 'playtime-launch' \? 'playtime' : requestedKind;/);
});

// The words are the user's own and reach HTML pages: the preset engine writes text, never markup.
test('the preset engine shows payload words as text only', () => {
  assert.ok(PRESET_ENGINE_SOURCE.includes('textContent'), 'the engine marker was found');
  assert.doesNotMatch(PRESET_ENGINE_SOURCE, /innerHTML|insertAdjacentHTML|outerHTML|document\.write/);
});
