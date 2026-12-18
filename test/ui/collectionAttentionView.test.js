'use strict';

/*
  The Needs attention view in the real ui/collections.js, run in a vm with the DOM and jQuery stubbed:
  the tiles it keeps, the menu entry that exists only while a game needs it, and the list following a
  repair reported by Game health.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const appDir = path.join(__dirname, '..', '..', 'app');
const source = fs.readFileSync(path.join(appDir, 'ui', 'collections.js'), 'utf8');
const collections = require(path.join(appDir, 'util', 'collections.js'));
const REPAINT_WAIT_MS = 400;

function fakeTile(appid) {
  const classes = new Set();
  return {
    tagName: 'LI',
    querySelector: (selector) => (selector === '.game-box' ? { getAttribute: () => appid } : null),
    classList: { toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)), contains: (name) => classes.has(name) },
  };
}

// A chainable stand-in: every jQuery call made outside the open menu answers "nothing on the page".
function fakeJquery() {
  const empty = new Proxy({ length: 0 }, { get: (target, key) => (key in target ? target[key] : () => empty) });
  return (arg) => (typeof arg === 'function' ? undefined : empty);
}

function load({ games, broken }) {
  const tiles = games.map((game) => fakeTile(String(game.appid)));
  const list = { children: tiles };
  const storage = new Map();
  const context = {
    gameList: games,
    gameNeedsAttention: (game) => broken.has(String(game.appid)),
    updateInstalledEmptyState: () => {},
    localStorage: { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, String(value)), removeItem: (key) => storage.delete(key) },
    document: { querySelector: (selector) => (selector === '#game-list ul' ? list : null), getElementById: () => null },
    process: { argv: ['--userDataPath=unused'] },
    setTimeout,
    clearTimeout,
    Buffer,
    require: (id) => {
      if (id === 'electron') return { ipcRenderer: { sendSync: () => 'unused' } };
      if (id === '../locale/t.js') return { t: (key, english) => english };
      if (id === '../util/collectionStore.js') return { createCollectionStore: () => ({ read: () => collections.emptyState() }) };
      if (id.startsWith('../util/')) return require(path.join(appDir, 'util', id.slice('../util/'.length)));
      return require(id);
    },
  };
  context.window = context;
  context.jQuery = fakeJquery();
  vm.createContext(context);
  vm.runInContext(source, context);
  const shown = () => tiles.filter((li) => !li.classList.contains('collection-hidden')).map((li) => li.querySelector('.game-box').getAttribute());
  return { api: context.awCollections, storage, shown };
}

const library = () => [{ appid: '10' }, { appid: '11' }, { appid: '12' }];

test('the view keeps only the games that need attention, and is not there when none does', () => {
  const healthy = load({ games: library(), broken: new Set() });
  healthy.storage.set('collectionFilter', collections.ATTENTION_ID);
  healthy.api.settle();
  assert.equal(healthy.api.activeId(), '', 'no game to list: the library stays whole');
  assert.deepEqual(healthy.shown(), ['10', '11', '12']);

  const one = load({ games: library(), broken: new Set(['11']) });
  one.storage.set('collectionFilter', collections.ATTENTION_ID);
  one.api.settle();
  assert.equal(one.api.activeId(), collections.ATTENTION_ID);
  assert.deepEqual(one.shown(), ['11']);
});

test('a repaired game leaves the view, and the last one brings back All games for good', async () => {
  const broken = new Set(['10', '12']);
  const view = load({ games: library(), broken });
  view.storage.set('collectionFilter', collections.ATTENTION_ID);
  view.api.settle();
  assert.deepEqual(view.shown(), ['10', '12']);

  broken.delete('10');
  view.api.healthChanged({ appid: '10' });
  await new Promise((resolve) => setTimeout(resolve, REPAINT_WAIT_MS));
  assert.deepEqual(view.shown(), ['12']);

  broken.delete('12');
  view.api.healthChanged({ appid: '12' });
  await new Promise((resolve) => setTimeout(resolve, REPAINT_WAIT_MS));
  assert.deepEqual(view.shown(), ['10', '11', '12']);
  assert.equal(view.storage.has('collectionFilter'), false, 'forgotten, so a later problem never filters the library by surprise');
});

test('a streamed or rescanned tile is judged on its own game as it arrives', () => {
  const broken = new Set(['12']);
  const view = load({ games: library(), broken });
  view.storage.set('collectionFilter', collections.ATTENTION_ID);
  view.api.settle();
  assert.deepEqual(view.shown(), ['12']);
  // A rescan finds game 11 broken: its new tile is shown at once, before any full repaint.
  broken.add('11');
  const games = library();
  const tile = fakeTile('11');
  view.api.applyToTile(tile, games[1]);
  assert.equal(tile.classList.contains('collection-hidden'), false);
});

test('a remembered view keeps the streaming library filtered until the first scan settles', () => {
  const broken = new Set();
  const view = load({ games: library(), broken });
  view.storage.set('collectionFilter', collections.ATTENTION_ID);
  // Tiles arrive before any game is known to need attention: none of them flashes on screen.
  const tile = fakeTile('10');
  view.api.applyToTile(tile, library()[0]);
  assert.equal(view.api.activeId(), collections.ATTENTION_ID);
  assert.equal(tile.classList.contains('collection-hidden'), true);
});

test('a scan that finds nothing yet keeps the remembered choice, and a later report opens the view', async () => {
  const broken = new Set();
  const view = load({ games: library(), broken });
  view.storage.set('collectionFilter', collections.ATTENTION_ID);
  view.api.settle();
  assert.deepEqual(view.shown(), ['10', '11', '12']);
  assert.equal(view.storage.get('collectionFilter'), collections.ATTENTION_ID, 'only a repair forgets the choice');

  broken.add('11');
  view.api.healthChanged({ appid: '11' });
  await new Promise((resolve) => setTimeout(resolve, REPAINT_WAIT_MS));
  assert.deepEqual(view.shown(), ['11']);
});
