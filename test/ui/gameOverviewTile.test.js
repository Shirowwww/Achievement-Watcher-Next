'use strict';

// A scan replaces a tile while its game page is open: the page's buttons must act on the new one.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { lift } = require('../helpers/liftSource');

const appJs = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'app.js'), 'utf8');

function gamePage(config = {}) {
  const calls = [];
  const tile = (name) => ({ trigger: (event) => calls.push(`${event} ${name}`), name });
  const page = { attr: () => undefined, text() {}, trigger() {}, off: () => page, on() {} };
  const cog = { off: () => cog, on: (event, open) => (cog.click = open) };
  const gameElements = new Map([['10', tile('old')]]);
  const shown = {};
  const { showGameOverview } = lift(appJs, ['showGameOverview'], {
    window: { GameOverview: { current: () => null, reset() {}, show: (root, game, host) => (shown.actions = host.actions) } },
    document: { getElementById: () => ({}) },
    $: (target) => (target === '#btn-game-menu' ? cog : typeof target === 'string' ? page : target),
    app: { config, onPlayButtonClick: (box) => calls.push(`play ${box.name}`), onConfigButtonClick: (box) => calls.push(`health ${box.name}`) },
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
    completionPercent: () => 0,
    compactPlaytime: String,
    helpLinks: () => [],
    formatReleaseDate: String,
    formatPlaytime: String,
    libraryPlaytime: String,
    openHelpLink() {},
    pendingAchievementFocus: null,
    setGameView() {},
  });
  return { calls, tile, cog, gameElements, shown, showGameOverview };
}

test('the game page buttons act on the tile a scan put in place of the one it was opened from', () => {
  const { calls, tile, gameElements, shown, showGameOverview } = gamePage();

  showGameOverview(gameElements.get('10'), { appid: 10, name: 'Hades', achievement: { unlocked: 0, total: 1 } });
  gameElements.set('10', tile('new'));
  shown.actions.settings();
  shown.actions.health();
  shown.actions.play();
  assert.deepEqual(calls, ['contextmenu new', 'health new', 'play new']);

  // No longer in the library: the page still acts on the tile it came from.
  gameElements.clear();
  shown.actions.health();
  assert.equal(calls.at(-1), 'health old');
});

test("the list's cog opens the menu of the game on screen, with the game page turned on or off", () => {
  for (const libraryGamePage of [true, false]) {
    const { calls, tile, cog, gameElements, showGameOverview } = gamePage({ achievement: { libraryGamePage } });
    gameElements.set('20', tile('other'));

    for (const [appid, name] of [['10', 'old'], ['20', 'other']]) {
      showGameOverview(gameElements.get(appid), { appid, name, achievement: { unlocked: 0, total: 1 } });
      cog.click();
      assert.equal(calls.at(-1), `contextmenu ${name}`);
    }
  }
});
