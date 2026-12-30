'use strict';

/*
  Pause and enlarge (app/electron/notificationExpand.js): the key exists only while a popup is on
  screen, a press swaps the popup for a larger card in place, and a close the popup asks for in the
  meantime waits for the collapse, so the queue behind it is held but never lost.
*/

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { EventEmitter } = require('node:events');
const path = require('node:path');

const expand = require(path.join(__dirname, '..', '..', 'app', 'electron', 'notificationExpand.js'));
const { readExpandOptions, normalizeExpandOptions, sampleGameProgress } = require(path.join(__dirname, '..', '..', 'app', 'util', 'notificationExpandOptions.js'));
const { CARD_CSS } = require(path.join(__dirname, '..', '..', 'app', 'electron', 'notificationExpandCss.js'));

const AREA = { x: 0, y: 0, width: 1920, height: 1040 };

test('an enlarged popup keeps its corner and stays inside the work area', () => {
  const size = { width: 600, height: 280 };
  assert.deepEqual(expand.expandedBounds({ x: 1500, y: 20, width: 400, height: 80 }, AREA, size), { x: 1300, y: 20, width: 600, height: 280 });
  assert.deepEqual(expand.expandedBounds({ x: 20, y: 940, width: 400, height: 80 }, AREA, size), { x: 20, y: 740, width: 600, height: 280 });
  assert.deepEqual(expand.expandedBounds({ x: 760, y: 940, width: 400, height: 80 }, AREA, size), { x: 660, y: 740, width: 600, height: 280 }, 'a centred popup stays centred');
  assert.deepEqual(expand.expandedBounds({ x: 0, y: 0, width: 400, height: 80 }, { x: 0, y: 0, width: 500, height: 200 }, size), { x: 0, y: 0, width: 500, height: 200 });
});

test('the card shows what the popup was given, pictures as URLs the page can load', () => {
  const details = expand.cardDetails(
    { iconPath: 'C:\\icons\\a.png', gameIconPath: 'https://cdn/g.jpg', gameName: 'inFamous', displayName: 'King', description: 'Every trophy', rarityTier: 'gold', rarityGrade: 'Gold', unlockRate: 3.24, gameUnlocked: 12, gameTotal: 48 },
    { keys: ['Shift', 'Tab'], pad: ['PS', 'Circle'], strings: { hint: '{key} to resume', progress: 'Game progress', rarity: '{percent} of players', or: 'or' } }
  );
  assert.match(details.icon, /^file:\/\/\//);
  assert.equal(details.gameIcon, 'https://cdn/g.jpg');
  assert.deepEqual([details.game, details.title, details.desc, details.tier, details.rarity], ['inFamous', 'King', 'Every trophy', 'gold', '3.2% of players']);
  assert.deepEqual(details.progress, { unlocked: 12, total: 48, percent: 25, label: 'Game progress', count: '12 / 48', share: '25%' });
  assert.deepEqual(details.keys, { key: ['Shift', 'Tab'], pad: ['PS', 'Circle'], or: 'or', before: '', after: 'to resume' });
  assert.equal(expand.cardDetails({ unlockRate: 0 }, {}).rarity, '', 'an unknown rate prints nothing');
  assert.equal(expand.cardDetails({ isPlatinum: true }, {}).tier, 'platinum');
});

test('the blocks turned off in Settings leave the card, and a locked hidden achievement keeps its secret', () => {
  const payload = { description: 'Secret', unlockRate: 5, gameUnlocked: 1, gameTotal: 2 };
  const options = readExpandOptions({ notificationExpandBlocks: '' });
  const bare = expand.cardDetails(payload, { options, keys: ['Shift', 'Tab'] });
  assert.deepEqual([bare.desc, bare.rarity, bare.progress, bare.keys], ['', '', null, null]);
  assert.equal(expand.cardDetails({ ...payload, hidden: true }, {}).desc, 'Secret', 'unlocked, it is shown like every popup shows it');
  assert.equal(expand.cardDetails({ ...payload, hidden: true, notificationType: 'progress' }, {}).desc, '');
  assert.equal(expand.cardDetails(payload, { keys: [], pad: [] }).keys, null, 'no key and no combo, no hint');
});

test('game progress needs whole counts that fit together', () => {
  assert.deepEqual(expand.gameProgressOf(37, 52), { unlocked: 37, total: 52, percent: 71 });
  assert.deepEqual(expand.gameProgressOf('52', '52'), { unlocked: 52, total: 52, percent: 100 });
  for (const [unlocked, total] of [[null, 52], [3, 0], [53, 52], [-1, 5], ['', 5], [2.5, 5]]) assert.equal(expand.gameProgressOf(unlocked, total), null, `${unlocked}/${total}`);
  assert.equal(expand.gameProgressOf(51, 52).percent, 98, 'rounded down, so 100% means every one');
});

test('the PS5 cards put the SAN theme trophy beside the title, resolved in the page, and the cup otherwise', () => {
  const base = 'file:///C:/Presets/PS5/index.html';
  assert.equal(expand.presetTrophyUrl('img/ps5_trophy_bronze.png', base), 'file:///C:/Presets/PS5/img/ps5_trophy_bronze.png');
  assert.equal(expand.presetTrophyUrl('data:image/png;base64,AAAA', base), 'data:image/png;base64,AAAA', 'a preview maps assets to data URIs');
  for (const none of ['', undefined, null, 'javascript:alert(1)', 'http://plain/cup.png', 'data:text/html,x']) {
    assert.equal(expand.presetTrophyUrl(none, base), '', String(none));
  }
  const styles = ['ps5', 'preset', 'xbox', 'compact'];
  const asks = styles.map((style) => expand.cardView(readExpandOptions({ notificationExpandStyle: style })).presetTrophy);
  assert.deepEqual(asks, [true, true, false, false], 'only the PlayStation cards take the theme trophy');
  const script = expand.cardScript(expand.cardDetails({}, {}), expand.cardView());
  assert.match(script, /window\.__awSanTrophy/);
  assert.match(script, /pic\.replaceWith\(glyph\)/, 'a trophy that fails to load falls back to the cup');
  assert.doesNotMatch(script, /--logo|aw-x-logo/, 'no console logo at the top right');
});

test('a Settings test popup carries a sample game progress, so the card shows its progress row', () => {
  assert.deepEqual(sampleGameProgress('toast'), { unlocked: 37, total: 52 });
  assert.deepEqual(sampleGameProgress('rare'), { unlocked: 37, total: 52 });
  assert.deepEqual(sampleGameProgress('platinum'), { unlocked: 52, total: 52 });
  assert.equal(sampleGameProgress('playtime'), null);
  const sample = sampleGameProgress('toast');
  const details = expand.cardDetails({ gameUnlocked: sample.unlocked, gameTotal: sample.total }, {});
  assert.deepEqual([details.progress.count, details.progress.share], ['37 / 52', '71%']);
});

test('the PS5 card shows the game progress as its icon and share, its preset twin keeps the bar', () => {
  assert.match(CARD_CSS, /\[data-style='ps5'\] \.aw-x-pcol, \[data-style='ps5'\] \.aw-x-psep \{ display: none; \}/);
  assert.doesNotMatch(CARD_CSS, /\[data-style='preset'\][^{]*\.aw-x-pcol/);
  const medium = expand.cardFrame(readExpandOptions({}));
  assert.equal(medium.width, 504, 'medium is about as wide as a SAN PS5 card at its usual scale');
  const widths = ['s', 'm', 'l'].map((size) => expand.cardFrame(readExpandOptions({ notificationExpandSize: size })).width);
  assert.deepEqual(widths, [...widths].sort((a, b) => a - b));
});

test('key chips come from the configured accelerator, combo chips from the pad layout and language', () => {
  assert.deepEqual(expand.keyChips('Shift+Tab'), ['Shift', 'Tab']);
  assert.deepEqual(expand.keyChips('CommandOrControl+Alt+K'), ['Ctrl', 'Alt', 'K']);
  assert.deepEqual(expand.keyChips('Ctrl++'), ['Ctrl', '+']);
  assert.deepEqual(expand.keyChips(''), []);
  assert.deepEqual(expand.padChips('GUIDE+B', 'playstation', 'english'), ['PS', 'Circle']);
  assert.deepEqual(expand.padChips('GUIDE+B', 'xbox', 'english'), ['Guide', 'B']);
  assert.deepEqual(expand.padChips('', 'xbox', 'english'), []);
  assert.deepEqual(expand.hintParts('Devam etmek için {key}'), { before: 'Devam etmek için', after: '' });
  assert.deepEqual(expand.hintParts('no placeholder'), { before: '', after: 'no placeholder' });
});

test('the card options are bounded, and what Settings saves reads back the same', () => {
  assert.deepEqual(readExpandOptions({}), { style: 'ps5', size: 'm', accent: '', opacity: 96, blocks: ['description', 'progress', 'rarity', 'keys'], animation: true });
  const odd = readExpandOptions({
    notificationExpandStyle: 'XBOX', notificationExpandSize: 'huge', notificationExpandAccent: 'red',
    notificationExpandOpacity: '5', notificationExpandBlocks: 'keys, rarity,bogus', notificationExpandAnimation: 'false',
  });
  assert.deepEqual(odd, { style: 'xbox', size: 'm', accent: '', opacity: 40, blocks: ['rarity', 'keys'], animation: false });
  assert.equal(readExpandOptions({ notificationExpandOpacity: 250 }).opacity, 100);
  assert.equal(readExpandOptions({ notificationExpandAccent: '#A0B1C2' }).accent, '#a0b1c2');
  const saved = normalizeExpandOptions({ other: 1, notificationExpandBlocks: ['progress'] });
  assert.equal(saved.other, 1, 'other keys stay');
  assert.deepEqual(readExpandOptions(saved), readExpandOptions({ notificationExpandBlocks: 'progress' }));
});

test('motion follows the option and the system reduced motion setting', () => {
  assert.equal(expand.motionAllowed(true, false), true);
  assert.equal(expand.motionAllowed(false, false), false);
  assert.equal(expand.motionAllowed(true, true), false);
  assert.equal(expand.cardView(readExpandOptions({ notificationExpandSize: 'l' }), true).fontSize > expand.cardView(readExpandOptions({ notificationExpandSize: 's' }), true).fontSize, true);
});

test('the card script writes the texts as text, never as markup, inside its own shadow root', () => {
  const script = expand.cardScript(expand.cardDetails({ displayName: '<img src=x onerror=alert(1)>' }, {}), expand.cardView());
  assert.doesNotMatch(script, /innerHTML|insertAdjacentHTML|outerHTML/);
  assert.match(script, /textContent/);
  assert.match(script, /attachShadow/);
  for (const code of [script, expand.growScript({ x: 0, y: 0, width: 1, height: 1, fullWidth: 2, fullHeight: 2 }, true), expand.shrinkScript({ x: 0, y: 0, width: 1, height: 1, fullWidth: 2, fullHeight: 2 })]) {
    assert.doesNotThrow(() => new Function(code), 'each page script parses');
  }
});

test('the pause leaves the card its own animations', () => {
  const host = {};
  const animation = (target) => ({ effect: { target }, paused: 0, pause() { this.paused++; } });
  const card = animation(host);
  const insideCard = animation({ getRootNode: () => ({ host }) });
  const popup = animation({ getRootNode: () => ({}) });
  const animations = [card, insideCard, popup];
  let again;
  new Function('window', 'document', 'setInterval', 'clearInterval', expand.PAUSE_SCRIPT)(
    { __awCard: host },
    { getAnimations: () => animations },
    (callback) => ((again = callback), 1),
    () => {}
  );
  assert.deepEqual([card.paused, insideCard.paused, popup.paused], [0, 0, 1]);

  // The popup's exit starts later: the next pass freezes it too.
  const exit = animation({ getRootNode: () => ({}) });
  animations.push(exit);
  again();
  assert.deepEqual([card.paused, insideCard.paused, exit.paused], [0, 0, 1]);
});

// A popup window as the expander sees it: bounds, zoom, scripts run, and its close.
function fakeWindow(bounds) {
  const win = new EventEmitter();
  let current = { ...bounds };
  let destroyed = false;
  win.scripts = [];
  win.closed = 0;
  win.getBounds = () => ({ ...current });
  win.setBounds = (next) => {
    current = { ...next };
  };
  win.isDestroyed = () => destroyed;
  win.close = () => {
    win.closed += 1;
    destroyed = true;
    win.emit('closed');
  };
  win.webContents = {
    getZoomFactor: () => 1,
    insertCSS: async () => 'key',
    // The card script answers the height the card needs, as the page does.
    executeJavaScript: async (code) => {
      win.scripts.push(code);
      return code.includes('attachShadow') ? 300 : undefined;
    },
  };
  return win;
}

function harness({ enabled = true, animation = false, reducedMotion = false } = {}) {
  const keys = new Map();
  const deps = {
    globalShortcut: {
      register: (accelerator, fn) => {
        keys.set(accelerator, fn);
        return true;
      },
      unregister: (accelerator) => keys.delete(accelerator),
    },
    screen: { getDisplayMatching: () => ({ workArea: AREA }) },
    toAccelerator: (value) => value,
    acceleratorAliases: () => [],
    enabled: () => enabled,
    hotkey: () => 'Shift+Tab',
    options: () => readExpandOptions({ notificationExpandAnimation: animation }),
    reducedMotion: () => reducedMotion,
    log: () => {},
  };
  return { keys, expander: expand.createNotificationExpander(deps) };
}

const settle = () => new Promise((resolve) => setImmediate(resolve));

test('the key is taken only while a popup shows, and only when the option is on', () => {
  const off = harness({ enabled: false });
  off.expander.attach(fakeWindow({ x: 0, y: 0, width: 400, height: 80 }), {});
  assert.equal(off.keys.size, 0);

  const { keys, expander } = harness();
  const win = fakeWindow({ x: 0, y: 0, width: 400, height: 80 });
  expander.attach(win, {});
  assert.deepEqual([...keys.keys()], ['Shift+Tab']);
  win.close();
  assert.equal(keys.size, 0, 'the game gets its key back when the popup goes');
});

test('a press enlarges the popup, a second one puts it back where it was', async () => {
  const { keys, expander } = harness();
  const win = fakeWindow({ x: 1500, y: 20, width: 400, height: 80 });
  expander.attach(win, { displayName: 'King' });

  keys.get('Shift+Tab')();
  await settle();
  assert.equal(win.awExpanded, true);
  assert.deepEqual(win.getBounds(), { x: 1396, y: 20, width: 504, height: 300 }, 'as wide as the style, as tall as the card measured');
  assert.ok(win.scripts.some((code) => code.includes('aw-expand-card')));

  expander.toggle();
  assert.equal(win.awExpanded, false);
  assert.deepEqual(win.getBounds(), { x: 1500, y: 20, width: 400, height: 80 });
});

test("the enlarged card keeps the popup's distance from the screen edges, its theme's transparent room left out", async () => {
  const { expander } = harness();
  // A theme with 50 px of glow room on each side, shown 25 px from the top right corner.
  const saved = { x: 1920 - 25 - 450, y: 25 - 50, width: 500, height: 180 };
  const win = fakeWindow(saved);
  expander.attach(win, {}, null, { left: 50, top: 50, right: 50, bottom: 50 });

  expander.toggle();
  await settle();
  const bounds = win.getBounds();
  assert.equal(bounds.x + bounds.width, 1920 - 25);
  assert.equal(bounds.y, 25);

  expander.toggle();
  assert.deepEqual(win.getBounds(), saved, 'the popup goes back with its room');
});

test('a close asked for while enlarged happens after the collapse, the popup exit included', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { expander } = harness();
  const win = fakeWindow({ x: 0, y: 0, width: 400, height: 80 });
  expander.attach(win, {});
  expander.toggle();
  win.awCloseRequested = true;

  expander.toggle();
  assert.equal(win.closed, 0);
  t.mock.timers.tick(expand.EXIT_TAIL_MS);
  assert.equal(win.closed, 1);
});

test('a popup left enlarged collapses on its own, so the queue behind it moves on', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { expander } = harness();
  const win = fakeWindow({ x: 0, y: 0, width: 400, height: 80 });
  expander.attach(win, {});
  expander.toggle();
  win.awCloseRequested = true;

  t.mock.timers.tick(expand.EXPAND_LIMIT_MS);
  assert.equal(win.awExpanded, false);
  t.mock.timers.tick(expand.EXIT_TAIL_MS);
  assert.equal(win.closed, 1);
});

test('a popup still enlarged when the next one shows is put back and its pending close happens', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { expander } = harness();
  const first = fakeWindow({ x: 0, y: 0, width: 400, height: 80 });
  expander.attach(first, {});
  expander.toggle();
  first.awCloseRequested = true;

  expander.attach(fakeWindow({ x: 0, y: 100, width: 400, height: 80 }), {});
  assert.equal(first.awExpanded, false);
  t.mock.timers.tick(expand.EXIT_TAIL_MS);
  assert.equal(first.closed, 1);
});

test('with motion on, the card shrinks back into the popup before the window does', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { keys, expander } = harness({ animation: true });
  const win = fakeWindow({ x: 1500, y: 20, width: 400, height: 80 });
  expander.attach(win, {});
  keys.get('Shift+Tab')();
  await settle();
  assert.ok(win.scripts.some((code) => code.includes("dataset.phase='in'")), 'the card grows in');

  expander.toggle();
  assert.ok(win.scripts.some((code) => code.includes("dataset.phase='out'")));
  assert.equal(win.getBounds().width, 504, 'the window waits for the card');
  expander.toggle();
  assert.equal(win.awExpanded, true, 'a press while it shrinks does nothing');
  t.mock.timers.tick(expand.COLLAPSE_MS);
  assert.deepEqual(win.getBounds(), { x: 1500, y: 20, width: 400, height: 80 });
  assert.equal(win.awExpanded, false);
});

test('reduced motion puts the popup back at once, even with the animation on', async () => {
  const { keys, expander } = harness({ animation: true, reducedMotion: true });
  const win = fakeWindow({ x: 1500, y: 20, width: 400, height: 80 });
  expander.attach(win, {});
  keys.get('Shift+Tab')();
  await settle();
  expander.toggle();
  assert.deepEqual(win.getBounds(), { x: 1500, y: 20, width: 400, height: 80 });
});

test('a Settings preview enlarges its popup on its own with the unsaved look, without taking the key', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { keys, expander } = harness({ enabled: false });
  const win = fakeWindow({ x: 1500, y: 20, width: 400, height: 80 });
  expander.attach(win, { displayName: 'King' }, { notificationExpandStyle: 'xbox', notificationExpandAnimation: false });
  assert.equal(keys.size, 0);
  t.mock.timers.tick(expand.PREVIEW_DELAY_MS);
  await settle();
  assert.equal(win.awExpanded, true);
  assert.ok(win.scripts.some((code) => code.includes('"style":"xbox"')));
  t.mock.timers.tick(expand.PREVIEW_LIMIT_MS);
  assert.equal(win.awExpanded, false, 'and lets the test popup finish');
});
