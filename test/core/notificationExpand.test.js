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
    { iconPath: 'C:\\icons\\a.png', gameIconPath: 'https://cdn/g.jpg', gameName: 'inFamous', displayName: 'King', description: 'Every trophy', rarityGrade: 'Platinum', unlockRate: 3.24 },
    'Shift+Tab to resume'
  );
  assert.match(details.icon, /^file:\/\/\//);
  assert.equal(details.gameIcon, 'https://cdn/g.jpg');
  assert.equal(details.grade, 'Platinum \u00b7 3.2%');
  assert.deepEqual([details.game, details.title, details.desc, details.hint], ['inFamous', 'King', 'Every trophy', 'Shift+Tab to resume']);
  assert.equal(expand.cardDetails({ unlockRate: 0 }, '').grade, '', 'an unknown rate prints nothing');
});

test('the card script writes the texts as text, never as markup', () => {
  const script = expand.cardScript(expand.cardDetails({ displayName: '<img src=x onerror=alert(1)>' }, ''));
  assert.doesNotMatch(script, /innerHTML|insertAdjacentHTML|outerHTML/);
  assert.match(script, /textContent/);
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
    executeJavaScript: async (code) => {
      win.scripts.push(code);
    },
  };
  return win;
}

function harness({ enabled = true } = {}) {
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
    hint: () => 'Shift+Tab to resume',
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
  assert.deepEqual(win.getBounds(), { x: 1300, y: 20, width: 600, height: 280 });
  assert.ok(win.scripts.some((code) => code.includes('aw-expand-card')));

  expander.toggle();
  assert.equal(win.awExpanded, false);
  assert.deepEqual(win.getBounds(), { x: 1500, y: 20, width: 400, height: 80 });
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
