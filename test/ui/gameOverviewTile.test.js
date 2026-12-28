'use strict';

// A scan replaces a tile while its game page is open: the page's buttons must act on the new one.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { lift } = require('../helpers/liftSource');

const appJs = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'app.js'), 'utf8');

test('the game page buttons act on the tile a scan put in place of the one it was opened from', () => {
  const calls = [];
  const tile = (name) => ({ trigger: (event) => calls.push(`${event} ${name}`), name });
  const page = { attr: () => undefined, text() {}, trigger() {} };
  const gameElements = new Map([['10', tile('old')]]);
  let actions;
  const { showGameOverview } = lift(appJs, ['showGameOverview'], {
    window: { GameOverview: { current: () => null, show: (root, game, host) => (actions = host.actions) } },
    document: { getElementById: () => ({}) },
    $: (target) => (typeof target === 'string' ? page : target),
    app: { config: {}, onPlayButtonClick: (box) => calls.push(`play ${box.name}`), onConfigButtonClick: (box) => calls.push(`health ${box.name}`) },
    gameElements,
    t: (key, english) => english,
    takeListOpen: () => false,
    countedGame: (game) => game,
    finiteNumber: (value) => Number(value),
    catalogAppidOf: () => '10',
    captureViewerStrings: () => ({}),
    gameTitle: { customTitle: () => '' },
    gameDisplayTitle: (game) => game.name,
    isLaunchable: () => true,
    percentFromProgress: () => 0,
    helpLinks: () => [],
    formatReleaseDate: String,
    formatPlaytime: String,
    libraryPlaytime: String,
    openHelpLink() {},
    pendingAchievementFocus: null,
    setGameView() {},
  });

  showGameOverview(gameElements.get('10'), { appid: 10, name: 'Hades', achievement: { unlocked: 0, total: 1 } });
  gameElements.set('10', tile('new'));
  actions.settings();
  actions.health();
  actions.play();
  assert.deepEqual(calls, ['contextmenu new', 'health new', 'play new']);

  // No longer in the library: the page still acts on the tile it came from.
  gameElements.clear();
  actions.health();
  assert.equal(calls.at(-1), 'health old');
});
