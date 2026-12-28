'use strict';

/*
  The game page drawn again or opened at an awkward moment: the real onGameBoxClick of app.js and the
  real ui/game.js in Chromium. Whatever else the page draw reaches answers with an inert stand-in.
*/

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { sharedBrowser } = require('../helpers/chromium');
const { functionSource } = require('../helpers/liftSource');
const stepsView = require('../../app/util/achievementStepsView.js');

const inContext = sharedBrowser();
const appDir = path.join(__dirname, '..', '..', 'app');
const read = (file) => fs.readFileSync(path.join(appDir, file), 'utf8');
const script = (text) => `<script>${text.replace(/<\/script/gi, '<\\/script')}</script>`;
const appJs = read('app.js');

const drawStart = appJs.indexOf('  onGameBoxClick: function (self, list) {');
const drawPage = appJs.slice(drawStart, appJs.indexOf('\n  },\n', drawStart) + 4);
const labels = { toggle: 'Steps', add: 'Add', remove: 'Remove', rename: 'Rename' };
const block = stepsView.blockHtml({ steps: [{ id: 's1', text: 'Find the sword', done: false }], expanded: true, labels });

const harness = `<!doctype html><html><head><meta charset="utf-8"></head><body>
  <section id="home"><div id="game-list"><ul><li><div class="game-box" data-appid="1" data-index="0"></div></li><li><div class="game-box" data-appid="2" data-index="1"></div></li><li><div class="game-box" data-appid="3" data-index="2"></div></li></ul></div></section>
  <section id="achievement" style="display:none"><div class="wrapper"><div class="header"><div class="title"><span></span></div></div><button id="btn-previous"></button>
    <div class="achievements"><div class="achievement-list" id="unlock"><div class="header"></div><ul></ul></div><div class="achievement-list" id="lock"><div class="header"></div><ul></ul></div></div></div></section>
  ${script(read('ui/lib/jquery-3.7.1.min.js'))}
  <script>
    const inert = new Proxy(function () {}, {
      get: (target, name) => (name === Symbol.toPrimitive ? () => '' : name === Symbol.iterator ? () => [][Symbol.iterator]() : name === 'length' ? 0 : inert),
      apply: () => inert,
      construct: () => inert,
    });
    const list = (id) => ({ list: [{ name: 'A', displayName: 'First ' + id }, { name: 'B', displayName: 'Second ' + id }], unlocked: 0, total: 2 });
    const own = {
      gameList: [{ appid: 1, img: {}, achievement: list(1) }, { appid: 2, img: {}, achievement: list(2) }, { appid: 3, img: {}, achievement: { list: [{ name: 0 }, { name: 1 }], unlocked: 0, total: 2 } }],
      pinsAfterUnlocks: (game) => (game.appid === 3 ? ['0'] : []),
      escapeHtml: String,
      achievementIconId: String,
      countedGame: (game) => game,
      finiteNumber: Number,
      isRetroAchievementsGame: () => false,
      psnPlatinumRow: () => null,
      resolveGameRarityContext: () => null,
      takeAchievementFocus: () => '',
      openStepBlocks: new Set(),
      stepBlockKey: (appid, name) => appid + name,
      achievementStepLabels: () => ({}),
      achievementGroups: { achievementGroups: () => [], hasDlc: () => false },
      platinumScope: { platinumFilter: () => null },
      getAchievementProgressState: () => ({}),
      achievementSteps: { stepsForGame: () => ({}) },
      achievementStepsView: { blockHtml: () => ${JSON.stringify(block)}, barState: () => ({}) },
      app: { config: { achievement: {} }, args: {} },
    };
    // Unknown names of app.js answer inert, the page's own globals stay themselves.
    const scope = new Proxy(own, { has: (target, name) => name in target || !(name in window), get: (target, name) => (name === Symbol.unscopables ? undefined : name in target ? target[name] : inert) });
    own.own = own;
    window.app = own.app;
    window.require = (request) => (request === 'path' ? { join: (...parts) => parts.join('/') } : request === '@electron/remote' ? { app: { getAppPath: () => '/app' } } : request.endsWith('stripTags.js') ? { stripTags: String } : { ipcRenderer: { on() {} } });
  </script>
  ${script(`with (scope) { ${['keepStepTyping', 'repaintAchievementSteps'].filter((name) => appJs.includes(`function ${name}(`)).map((name) => functionSource(appJs, name)).join('\n')}
    own.page = { ${drawPage.trim().replace(/,$/, '')} };
    own.repaint = repaintAchievementSteps; }
    window.openGame = (id) => own.page.onGameBoxClick($('.game-box[data-appid="' + id + '"]'), own.gameList);
    window.rowOf = (name) => $('#achievement .achievement[data-name="' + name + '"]');
    window.wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));`)}
  ${script(read('ui/game.js'))}
</body></html>`;

async function open(context) {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(String(err)));
  await page.setContent(harness);
  page.noError = () => assert.deepEqual(errors, []);
  page.noError();
  return page;
}

test('a step being typed survives a page drawn again by an unlock', { timeout: 180000 }, async (t) => {
  await inContext(t, async (context) => {
    const page = await open(context);
    const result = await page.evaluate(async () => {
      openGame(1);
      await wait(500);
      rowOf('A').find('.ach-step-new input').val('Left alone');
      const field = rowOf('B').find('.ach-step-new input').val('Open the gate').trigger('focus')[0];
      field.setSelectionRange(4, 4);
      openGame(1);
      await wait(500);
      const again = rowOf('B').find('.ach-step-new input')[0];
      const added = { redrawn: again !== field, other: rowOf('A').find('.ach-step-new input').val(), text: again.value, focused: again === document.activeElement, caret: again.selectionStart };
      rowOf('B').find('.ach-step-text').trigger('dblclick');
      rowOf('B').find('.ach-step-rename').val('Find the axe');
      openGame(1);
      await wait(500);
      const renamed = { fields: $('.ach-step-rename').length, text: rowOf('B').find('.ach-step-rename').val() };
      openGame(2);
      await wait(500);
      return { added, renamed, otherGame: rowOf('B').find('.ach-step-new input').val() };
    });
    page.noError();
    assert.deepEqual(result, {
      added: { redrawn: true, other: 'Left alone', text: 'Open the gate', focused: true, caret: 4 },
      renamed: { fields: 1, text: 'Find the axe' },
      otherGame: '',
    });
  });
});

// RPCS3 and shadPS4 number their trophies; pins are kept as text.
test('a pinned trophy with a number for a name is still pinned when its game is opened again', { timeout: 180000 }, async (t) => {
  await inContext(t, async (context) => {
    const page = await open(context);
    const pinned = await page.evaluate(async () => {
      openGame(3);
      await wait(500);
      return ['0', '1'].map((name) => rowOf(name).hasClass('is-pinned'));
    });
    page.noError();
    assert.deepEqual(pinned, [true, false]);
  });
});

test('ticking a step keeps the next one being typed under the same achievement', { timeout: 180000 }, async (t) => {
  await inContext(t, async (context) => {
    const page = await open(context);
    const text = await page.evaluate(async () => {
      openGame(1);
      await wait(500);
      rowOf('A').find('.ach-step-new input').val('Open the gate');
      own.repaint(own.gameList[0], rowOf('A'));
      return rowOf('A').find('.ach-step-new input').val();
    });
    page.noError();
    assert.equal(text, 'Open the gate');
  });
});

test('a game opened by a notification right after Back is alone on screen', { timeout: 180000 }, async (t) => {
  await inContext(t, async (context) => {
    const page = await open(context);
    const result = await page.evaluate(async () => {
      openGame(1);
      await wait(600);
      $('#achievement').attr('data-view', 'overview');
      $('#btn-previous').trigger('click');
      await wait(60);
      openGame(2);
      $('#achievement').attr('data-view', 'list');
      await wait(900);
      const after = { home: $('#home').is(':visible'), page: $('#achievement').is(':visible'), view: $('#achievement').attr('data-view'), leaving: $('.is-leaving, .is-leaving-game').length };
      $('#btn-previous').trigger('click');
      await wait(900);
      return { after, back: { home: $('#home').is(':visible'), page: $('#achievement').is(':visible') }, pointer: $('#btn-previous').css('pointer-events') };
    });
    page.noError();
    assert.deepEqual(result, {
      after: { home: false, page: true, view: 'list', leaving: 0 },
      back: { home: true, page: false },
      pointer: 'auto',
    });
  });
});
