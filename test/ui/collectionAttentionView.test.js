'use strict';

/*
  The Needs attention and Notifications off views in the real ui/collections.js, run in a vm with the
  DOM and jQuery stubbed: the tiles they keep, the menu entry that exists only while a game is in
  them, and the list following a change of a game's marks.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const appDir = path.join(__dirname, '..', '..', 'app');
const source = fs.readFileSync(path.join(appDir, 'ui', 'collections.js'), 'utf8');
const collections = require(path.join(appDir, 'util', 'collections.js'));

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

function load({ games, broken = new Set(), muted = new Set() }) {
  const tiles = games.map((game) => fakeTile(String(game.appid)));
  const list = { children: tiles };
  const storage = new Map();
  const timers = [];
  const context = {
    gameList: games,
    gameNeedsAttention: (game) => broken.has(String(game.appid)),
    gameIsMuted: (game) => muted.has(String(game.appid)),
    updateInstalledEmptyState: () => {},
    localStorage: { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, String(value)), removeItem: (key) => storage.delete(key) },
    document: { querySelector: (selector) => (selector === '#game-list ul' ? list : null), getElementById: () => null },
    process: { argv: ['--userDataPath=unused'] },
    setTimeout: (callback) => timers.push(callback),
    clearTimeout: (id) => {
      timers[id - 1] = null;
    },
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
  const repaint = () => timers.splice(0).forEach((callback) => callback?.());
  return { api: context.awCollections, storage, shown, repaint };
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

test('a repaired game leaves the view, and the last one brings back All games for good', () => {
  const broken = new Set(['10', '12']);
  const view = load({ games: library(), broken });
  view.storage.set('collectionFilter', collections.ATTENTION_ID);
  view.api.settle();
  assert.deepEqual(view.shown(), ['10', '12']);

  broken.delete('10');
  view.api.marksChanged({ appid: '10' });
  view.repaint();
  assert.deepEqual(view.shown(), ['12']);

  broken.delete('12');
  view.api.marksChanged({ appid: '12' });
  view.repaint();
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

test('a scan that finds nothing yet keeps the remembered choice, and a later report opens the view', () => {
  const broken = new Set();
  const view = load({ games: library(), broken });
  view.storage.set('collectionFilter', collections.ATTENTION_ID);
  view.api.settle();
  assert.deepEqual(view.shown(), ['10', '11', '12']);
  assert.equal(view.storage.get('collectionFilter'), collections.ATTENTION_ID, 'only a repair forgets the choice');

  broken.add('11');
  view.api.marksChanged({ appid: '11' });
  view.repaint();
  assert.deepEqual(view.shown(), ['11']);
});

test('the Notifications off view follows a game muted or unmuted while it is open', () => {
  const muted = new Set(['10']);
  const view = load({ games: library(), broken: new Set(['12']), muted });
  view.storage.set('collectionFilter', collections.MUTED_ID);
  view.api.settle();
  assert.deepEqual(view.shown(), ['10'], 'a game that needs attention is not a muted one');

  muted.add('11');
  view.api.marksChanged({ appid: '11' });
  view.repaint();
  assert.deepEqual(view.shown(), ['10', '11']);

  muted.clear();
  view.api.marksChanged({ appid: '10' });
  view.api.marksChanged({ appid: '11' });
  view.repaint();
  assert.deepEqual(view.shown(), ['10', '11', '12'], 'the last one unmuted brings back All games');
  assert.equal(view.storage.has('collectionFilter'), false);
});

test('a change in one derived view leaves the other one as it is', () => {
  const muted = new Set();
  const view = load({ games: library(), broken: new Set(['11']), muted });
  view.storage.set('collectionFilter', collections.ATTENTION_ID);
  view.api.settle();
  muted.add('12');
  view.api.marksChanged({ appid: '12' });
  view.repaint();
  assert.deepEqual(view.shown(), ['11']);
  assert.equal(view.api.activeId(), collections.ATTENTION_ID);
});
