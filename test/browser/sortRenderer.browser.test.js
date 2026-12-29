'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { sharedBrowser } = require('../helpers/chromium');
const { functionSource } = require('../helpers/liftSource');
const { pageLocaleScript } = require('../helpers/pageLocale');

const inContext = sharedBrowser();

const appDir = path.join(__dirname, '..', '..', 'app');
function buildHarness() {
  const sortScript = fs.readFileSync(path.join(appDir, 'ui', 'sort.js'), 'utf8').replace(/<\/script/gi, '<\\/script');
  const jquery = fs.readFileSync(path.join(appDir, 'ui', 'lib', 'jquery-3.7.1.min.js'), 'utf8').replace(/<\/script/gi, '<\\/script');
  // sort.js orders and filters rows with the overlay's helpers, a page global outside the app.
  const helpers = ['util/intlFormat.js', 'util/rarityTiers.js', 'util/completionPercent.js', 'util/overlayUi.js', 'util/librarySortState.js', 'util/libraryEmptyState.js']
    .map((file) => `<script>${fs.readFileSync(path.join(appDir, file), 'utf8').replace(/<\/script/gi, '<\\/script')}</script>`)
    .join('\n');
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    #games.installed-only li:has(.game-box[data-installed='0']) { display: none; }
    /* Out of the flow as in the app: a panel still closing must not push the open one down. */
    .sort-menu { position: fixed; background: #fff; }
  </style></head><body>
    <div id="sort-box"><button class="installed-filter"></button><button type="button" id="sort-menu-button" aria-haspopup="menu" aria-expanded="false"><i class="sort-menu-icon"></i><i class="sort-menu-dir"></i></button></div>
    <div id="game-list"><ul id="games"></ul><div class="isEmpty"></div></div>
    <div id="achievement-filters"><button type="button" class="filter-pill active" data-filter="all" aria-pressed="true"></button><button type="button" class="filter-pill" data-filter="unlocked" aria-pressed="false"></button><button type="button" class="filter-pill" data-filter="locked" aria-pressed="false"></button><button type="button" class="filter-pill" data-filter="progress" aria-pressed="false"></button></div>
    <div id="unlock" class="achievement-list"><div class="header"><span class="title"><i class="fas fa-unlock"></i> <span></span></span><span class="sort-ach"><button type="button" class="one-list-toggle" aria-pressed="false"></button><div class="percentage sort" role="button"></div><div class="time sort" role="button"></div></span></div><ul><li><div class="achievement" data-index="0"><div class="stats"><span class="time" data-time="1"></span></div></div></li></ul></div>
    <div id="lock" class="achievement-list"><div class="header"><span class="sort-ach"><div class="alpha sort" role="button"></div><div class="percentage sort" role="button"></div></span></div><ul></ul></div>
    <script>${jquery}</script>
    <script>${pageLocaleScript()}</script>
    ${helpers}
    <script>
      window.profileStatsRefreshes = [];
      window.refreshProfileStats = (options) => window.profileStatsRefreshes.push(options);
      window.achievementRow = (row) =>
        '<li data-id="' + row.id + '"><div class="achievement" data-index="' + row.index + '" data-achieved="' + (row.achieved ? 1 : 0) + '"' +
        (row.group === undefined ? '' : ' data-group="' + row.group + '"') + ' data-pinned="' + (row.pinned ? 1 : 0) + '">' +
        '<div class="content"><div class="title">' + row.title + '</div>' +
        '<div class="progressBar" data-current="' + (row.current || 0) + '" data-max="' + (row.max || 0) + '"></div></div>' +
        '<div class="stats"><div class="community"><span class="data"' + (row.percent === undefined ? '' : ' data-percent="' + row.percent + '"') + '></span></div></div></div></li>';
      ${sortScript}
      window.sortFixture = [
        { id: 'a', appid: 10, installed: 1, title: 'Beta', lastplayed: 10, time: 5, percent: 20 },
        { id: 'b', appid: 2, installed: 0, title: 'Alpha', lastplayed: 10, time: 20, percent: 80 },
        { id: 'c', appid: 3, installed: 1, title: 'Gamma', lastplayed: 30, time: 20, percent: 80 },
        { id: 'd', appid: 4, installed: 0, title: 'Delta', lastplayed: 5, time: 40, percent: 10 },
      ];
      window.runSortFixture = (options) => {
        $('#games').html(window.sortFixture.map((game) =>
          '<li data-id="' + game.id + '"><div class="game-box" data-appid="' + game.appid + '" data-installed="' + game.installed + '" data-lastplayed="' + game.lastplayed + '" data-time="' + game.time + '"></div><div class="info"><span class="title"' + (game.sortTitle ? ' data-sort-title="' + game.sortTitle + '"' : '') + '>' + game.title + '</span></div><span class="progressBar" data-percent="' + game.percent + '"></span></li>'
        ).join(''));
        window.sort($('#games'), options);
        return $('#games > li').map(function () { return this.dataset.id; }).get();
      };
    </script>
  </body></html>`;
}

test('game sort snapshots DOM values while preserving every ordering rule', { concurrency: 1, timeout: 180000 }, async (t) => {
  await inContext(t, async (context) => {
    const harnessDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-sort-harness-'));
    const harness = path.join(harnessDir, 'sort.html');
    fs.writeFileSync(harness, buildHarness());

    try {
      const page = await context.newPage();
      await page.goto(pathToFileURL(harness).href);
      const result = await page.evaluate(() => ({
        playedDescending: window.runSortFixture({ played: true, direction: 'desc' }),
        playedAscending: window.runSortFixture({ played: true, direction: 'asc' }),
        timeDescending: window.runSortFixture({ time: true, direction: 'desc' }),
        percentDescending: window.runSortFixture({ percent: true, direction: 'desc' }),
        percentAscending: window.runSortFixture({ percent: true, direction: 'asc' }),
        alphaAscending: window.runSortFixture({ alpha: true, direction: 'asc' }),
        alphaDescending: window.runSortFixture({ alpha: true, direction: 'desc' }),
        noCriterion: window.runSortFixture({ direction: 'desc' }),
        percentAfterUnlock: (() => {
          window.runSortFixture({ percent: true, direction: 'desc' });
          document.querySelector('[data-id="d"] .progressBar').dataset.percent = 100;
          window.sort($('#games'), { percent: true, direction: 'desc' });
          return document.querySelector('#games > li').dataset.id;
        })(),
      }));

      assert.deepEqual(result.playedDescending, ['c', 'b', 'a', 'd']);
      assert.deepEqual(result.playedAscending, ['d', 'b', 'a', 'c']);
      assert.deepEqual(result.timeDescending, ['d', 'b', 'c', 'a']);
      assert.deepEqual(result.percentDescending, ['b', 'c', 'a', 'd']);
      assert.deepEqual(result.percentAscending, ['d', 'a', 'b', 'c']);
      assert.equal(result.percentAfterUnlock, 'd', 'a tile repainted since the last sort counts with its new percentage');
      assert.deepEqual(result.alphaAscending, ['b', 'a', 'd', 'c']);
      assert.deepEqual(result.alphaDescending, ['c', 'd', 'a', 'b']);
      assert.deepEqual(result.noCriterion, ['b', 'c', 'd', 'a'], 'AppID ties remain ascending regardless of direction');
    } finally {
      fs.rmSync(harnessDir, { recursive: true, force: true });
    }
  });
});

// #158: games tied on progress, unlock date or last play used to fall back to AppID order, which
// scattered a series. Ties now read by name, A to Z whatever the direction.
test('game sort breaks ties by name so a series stays together', { concurrency: 1, timeout: 180000 }, async (t) => {
  await inContext(t, async (context) => {
    const harnessDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-sort-tie-harness-'));
    const harness = path.join(harnessDir, 'sort-tie.html');
    fs.writeFileSync(harness, buildHarness());

    try {
      const page = await context.newPage();
      await page.goto(pathToFileURL(harness).href);
      const result = await page.evaluate(() => {
        window.sortFixture = [
          { id: 're3', appid: 1, installed: 1, title: 'Resident Evil 3', lastplayed: 7, time: 7, percent: 100 },
          { id: 'zelda', appid: 2, installed: 1, title: 'Zelda', lastplayed: 7, time: 7, percent: 100 },
          { id: 're2', appid: 5, installed: 1, title: 'resident evil 2', lastplayed: 7, time: 7, percent: 100 },
          { id: 'half', appid: 3, installed: 1, title: 'Abzu', lastplayed: 1, time: 1, percent: 50 },
        ];
        return {
          percentDescending: window.runSortFixture({ percent: true, direction: 'desc' }),
          percentAscending: window.runSortFixture({ percent: true, direction: 'asc' }),
          timeDescending: window.runSortFixture({ time: true, direction: 'desc' }),
          playedDescending: window.runSortFixture({ played: true, direction: 'desc' }),
        };
      });

      assert.deepEqual(result.percentDescending, ['re2', 're3', 'zelda', 'half']);
      assert.deepEqual(result.percentAscending, ['half', 're2', 're3', 'zelda']);
      assert.deepEqual(result.timeDescending, ['re2', 're3', 'zelda', 'half']);
      assert.deepEqual(result.playedDescending, ['re2', 're3', 'zelda', 'half']);
    } finally {
      fs.rmSync(harnessDir, { recursive: true, force: true });
    }
  });
});

// #275: a game AW never saw running (played before AW was installed) sorts by its last unlock.
test('played sort falls back to the last unlock when a game has no recorded session', { concurrency: 1, timeout: 180000 }, async (t) => {
  await inContext(t, async (context) => {
    const harnessDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-sort-played-harness-'));
    const harness = path.join(harnessDir, 'sort-played.html');
    fs.writeFileSync(harness, buildHarness());

    try {
      const page = await context.newPage();
      await page.goto(pathToFileURL(harness).href);
      const result = await page.evaluate(() => {
        window.sortFixture = [
          { id: 'old', appid: 1, installed: 1, title: 'Old session', lastplayed: 100, time: 90, percent: 10 },
          { id: 'never', appid: 2, installed: 1, title: 'Never seen', lastplayed: 0, time: 200, percent: 10 },
          { id: 'none', appid: 3, installed: 1, title: 'Nothing at all', lastplayed: 0, time: 0, percent: 0 },
          { id: 'recent', appid: 4, installed: 1, title: 'Recent session', lastplayed: 300, time: 50, percent: 10 },
        ];
        return window.runSortFixture({ played: true, direction: 'desc' });
      });

      assert.deepEqual(result, ['recent', 'never', 'old', 'none']);
    } finally {
      fs.rmSync(harnessDir, { recursive: true, force: true });
    }
  });
});

// #56: a sort title set by the user replaces the shown name in every name comparison.
test('game sort reads the sort title when a game has one', { concurrency: 1, timeout: 180000 }, async (t) => {
  await inContext(t, async (context) => {
    const harnessDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-sort-title-harness-'));
    const harness = path.join(harnessDir, 'sort-title.html');
    fs.writeFileSync(harness, buildHarness());

    try {
      const page = await context.newPage();
      await page.goto(pathToFileURL(harness).href);
      const result = await page.evaluate(() => {
        window.sortFixture = [
          { id: 'zelda', appid: 1, installed: 1, title: 'Zelda', lastplayed: 7, time: 7, percent: 50 },
          { id: 'witcher', appid: 2, installed: 1, title: 'The Witcher 3', sortTitle: 'Witcher 3', lastplayed: 7, time: 7, percent: 50 },
          { id: 'valheim', appid: 3, installed: 1, title: 'Valheim', lastplayed: 7, time: 7, percent: 50 },
        ];
        return {
          alphaAscending: window.runSortFixture({ alpha: true, direction: 'asc' }),
          percentTie: window.runSortFixture({ percent: true, direction: 'desc' }),
        };
      });

      assert.deepEqual(result.alphaAscending, ['valheim', 'witcher', 'zelda']);
      assert.deepEqual(result.percentTie, ['valheim', 'witcher', 'zelda']);
    } finally {
      fs.rmSync(harnessDir, { recursive: true, force: true });
    }
  });
});

// The library's four sort buttons became one menu button: a row picks, the checked row or its
// button flips, "No sort" clears, and the keyboard drives it like a menu.
test('the library sort menu picks, flips and clears from the keyboard and the pointer', { concurrency: 1, timeout: 180000 }, async (t) => {
  await inContext(t, async (context) => {
    const harnessDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-sort-menu-harness-'));
    const harness = path.join(harnessDir, 'sort-menu.html');
    fs.writeFileSync(harness, buildHarness());

    try {
      const page = await context.newPage();
      await page.goto(pathToFileURL(harness).href);
      await page.evaluate(() => {
        localStorage.clear();
        window.runSortFixture({ alpha: true, direction: 'asc' });
        window.sortOptions();
      });
      const snapshot = () =>
        page.evaluate(() => {
          const button = document.querySelector('#sort-menu-button');
          const panel = document.querySelector('.sort-menu:not(.is-closing)');
          return {
            expanded: button.getAttribute('aria-expanded'),
            open: !!panel,
            role: panel ? panel.getAttribute('role') : null,
            focus: document.activeElement === button ? 'button' : document.activeElement.getAttribute('data-mode'),
            checked: panel ? [...panel.querySelectorAll('[role="menuitemradio"][aria-checked="true"]')].map((row) => row.dataset.mode) : [],
            stored: [localStorage.sortBy, localStorage.sortDirection || null],
            name: button.getAttribute('aria-label'),
            reversed: button.classList.contains('direction-reversed'),
          };
        });
      // A closed panel stays 110 ms in the page: a row is clicked in the open one, never in that one.
      const inMenu = (selector) => page.click('.sort-menu:not(.is-closing) ' + selector);
      // The library's fade is not what is tested: it is turned off, the sort runs at once.
      await page.evaluate(() => ($.fx.off = true));

      await page.focus('#sort-menu-button');
      await page.keyboard.press('Enter');
      const opened = await snapshot();
      await page.keyboard.press('ArrowDown');
      const moved = await snapshot();
      await page.keyboard.press('Enter');
      const picked = await snapshot();
      const order = await page.evaluate(() => $('#games > li').map(function () { return this.dataset.id; }).get());

      await page.keyboard.press('ArrowDown');
      await inMenu('.sort-menu-reverse');
      const flipped = await snapshot();
      await page.keyboard.press('Escape');
      const escaped = await snapshot();

      await page.click('#sort-menu-button');
      await inMenu('.sort-menu-row[data-mode="none"]');
      const cleared = await snapshot();

      assert.deepEqual(
        { ...opened, name: undefined },
        { expanded: 'true', open: true, role: 'menu', focus: 'alpha', checked: ['alpha'], stored: ['alpha', null], name: undefined, reversed: false },
        'Enter opens the menu on the checked row'
      );
      assert.equal(moved.focus, 'percent', 'the arrows move between rows');
      assert.deepEqual(picked.stored, ['percent', 'desc'], 'a new criterion starts in its own direction');
      assert.deepEqual([picked.open, picked.expanded, picked.focus], [false, 'false', 'button'], 'a pick closes and gives focus back');
      assert.match(picked.name, /Progress: high → low/);
      assert.deepEqual(order, ['b', 'c', 'a', 'd'], 'the library is sorted by it');
      assert.deepEqual(flipped.stored, ['percent', 'asc'], 'the reverse button flips the checked criterion');
      assert.deepEqual([flipped.open, flipped.checked, flipped.reversed], [true, ['percent'], true], 'and leaves the menu open');
      assert.deepEqual([escaped.open, escaped.expanded, escaped.focus], [false, 'false', 'button'], 'Escape closes and returns focus');
      assert.deepEqual(cleared.stored, ['none', null], '"No sort" clears the sort');
      assert.match(cleared.name, /No sort/);
    } finally {
      fs.rmSync(harnessDir, { recursive: true, force: true });
    }
  });
});

test('installed-only toggle refreshes profile statistics and visible games together', { concurrency: 1, timeout: 180000 }, async (t) => {
  await inContext(t, async (context) => {
    const harnessDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-installed-filter-harness-'));
    const harness = path.join(harnessDir, 'installed-filter.html');
    fs.writeFileSync(harness, buildHarness());

    try {
      const page = await context.newPage();
      await page.goto(pathToFileURL(harness).href);
      const result = await page.evaluate(async () => {
        window.runSortFixture({ alpha: true, direction: 'asc' });
        window.profileStatsRefreshes = [];
        document.querySelector('.installed-filter').click();
        await new Promise((resolve) => setTimeout(resolve, 500));
        return {
          enabled: localStorage.showInstalledOnly,
          active: document.querySelector('.installed-filter').classList.contains('active'),
          visible: $('#games > li:visible').map(function () { return this.dataset.id; }).get(),
          refreshes: window.profileStatsRefreshes,
        };
      });

      assert.equal(result.enabled, 'true');
      assert.equal(result.active, true);
      assert.deepEqual(result.visible, ['a', 'c']);
      assert.deepEqual(result.refreshes, [{ animate: true }]);
    } finally {
      fs.rmSync(harnessDir, { recursive: true, force: true });
    }
  });
});

// A PlayStation platinum row used to stay pinned on top whatever the order; it now sorts like any
// other row once earned; an unsorted list and one by rarity with the platinum locked keep it first.
test('the PlayStation platinum follows the achievement sort', { concurrency: 1, timeout: 180000 }, async (t) => {
  await inContext(t, async (context) => {
    const harnessDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-platinum-sort-harness-'));
    const harness = path.join(harnessDir, 'platinum-sort.html');
    fs.writeFileSync(harness, buildHarness());

    try {
      const page = await context.newPage();
      await page.goto(pathToFileURL(harness).href);
      const result = await page.evaluate(() => {
        const row = (id, index, time, percent, platinum = false) =>
          '<li data-id="' + id + '"><div class="achievement' + (platinum ? ' psn-platinum' : '') + '" data-index="' + index + '" data-achieved="' + (time === null ? 0 : 1) + '"><div class="stats">' +
          (time === null ? '' : '<span class="time" data-time="' + time + '"></span>') +
          '<div class="community"><span class="data"' + (percent === null ? '' : ' data-percent="' + percent + '"') + '>' + (percent === null ? 'Platine' : percent) + '</span></div></div></div></li>';
        const ids = () => $('#unlock > ul > li').map(function () { return this.dataset.id; }).get();
        const click = (button) => document.querySelector('#unlock .sort.' + button).click();
        localStorage.clear();
        $('#unlock > ul').html(row('a', 0, 10, 50) + row('b', 1, 30, 5) + row('p', -1, 20, 1, true));
        click('percentage');
        const rarityAsc = ids();
        click('percentage');
        const rarityDesc = ids();
        click('percentage');
        const unsorted = ids();
        click('time');
        const timeDesc = ids();
        $('#unlock > ul').html(row('a', 0, 10, 50) + row('b', 1, 30, 5) + row('p', -1, null, null, true));
        localStorage.clear();
        click('time');
        const lockedTimeDesc = ids();
        click('percentage');
        const lockedRarityAsc = ids();
        click('percentage');
        return { rarityAsc, rarityDesc, unsorted, timeDesc, lockedTimeDesc, lockedRarityAsc, lockedRarityDesc: ids() };
      });

      assert.deepEqual(result.rarityAsc, ['p', 'b', 'a']);
      assert.deepEqual(result.rarityDesc, ['a', 'b', 'p']);
      assert.deepEqual(result.timeDesc, ['b', 'p', 'a']);
      assert.deepEqual(result.lockedTimeDesc, ['b', 'a', 'p'], 'a locked platinum has no date and goes after the unlocked rows');
      assert.deepEqual(result.unsorted, ['p', 'a', 'b']);
      assert.deepEqual([result.lockedRarityAsc, result.lockedRarityDesc], [['p', 'b', 'a'], ['p', 'a', 'b']], 'a locked platinum leads a list sorted by rarity');
    } finally {
      fs.rmSync(harnessDir, { recursive: true, force: true });
    }
  });
});

// A pinned achievement stays on top of its list whatever the sort, and a pin set later moves it there.
test('pinned achievements lead the list in every sort', { concurrency: 1, timeout: 180000 }, async (t) => {
  await inContext(t, async (context) => {
    const harnessDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-pin-sort-harness-'));
    const harness = path.join(harnessDir, 'pin-sort.html');
    fs.writeFileSync(harness, buildHarness());

    try {
      const page = await context.newPage();
      await page.goto(pathToFileURL(harness).href);
      const result = await page.evaluate(() => {
        const row = (id, index, percent, pinned) =>
          '<li data-id="' + id + '"><div class="achievement" data-index="' + index + '" data-pinned="' + (pinned ? 1 : 0) + '"><div class="stats">' +
          '<span class="time" data-time="0"></span><div class="community"><span class="data" data-percent="' + percent + '">' + percent + '</span></div></div></div></li>';
        const ids = () => $('#unlock > ul > li').map(function () { return this.dataset.id; }).get();
        const click = (button) => document.querySelector('#unlock .sort.' + button).click();
        localStorage.clear();
        $('#unlock > ul').html(row('a', 0, 50, false) + row('b', 1, 5, false) + row('c', 2, 20, true));
        click('percentage');
        const rarityAsc = ids();
        click('percentage');
        const rarityDesc = ids();
        click('percentage');
        const unsorted = ids();
        $('#unlock .achievement[data-index="0"]').attr('data-pinned', '1');
        window.reorderAchievementRows();
        return { rarityAsc, rarityDesc, unsorted, afterPin: ids() };
      });

      assert.deepEqual(result.rarityAsc, ['c', 'b', 'a']);
      assert.deepEqual(result.rarityDesc, ['c', 'a', 'b']);
      assert.deepEqual(result.unsorted, ['c', 'a', 'b']);
      assert.deepEqual(result.afterPin, ['a', 'c', 'b'], 'two pinned rows keep the list order between them');
    } finally {
      fs.rmSync(harnessDir, { recursive: true, force: true });
    }
  });
});

// The achievement sort buttons are icon-only: an idle one used to have no name at all, so a screen
// reader announced "button" and nothing said what clicking it would do.
test('every achievement sort button is named, active or not', { concurrency: 1, timeout: 180000 }, async (t) => {
  await inContext(t, async (context) => {
    const harnessDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-achievement-sort-harness-'));
    const harness = path.join(harnessDir, 'achievement-sort.html');
    fs.writeFileSync(harness, buildHarness());

    try {
      const page = await context.newPage();
      await page.goto(pathToFileURL(harness).href);
      const result = await page.evaluate(async () => {
        const names = () => $('#unlock .sort').map(function () { return this.getAttribute('aria-label') || ''; }).get();
        localStorage.clear();
        window.restoreAchievementSorts();
        const idle = names();
        document.querySelector('#unlock .sort.percentage').click();
        await new Promise((resolve) => setTimeout(resolve, 100));
        return { idle, afterClick: names() };
      });

      assert.deepEqual(result.idle, ['Rarity: rarest → most common', 'Achievement: newest → oldest']);
      assert.ok(result.afterClick.every(Boolean), `every button keeps a name: ${JSON.stringify(result.afterClick)}`);
      assert.equal(result.afterClick[1], 'Achievement: newest → oldest');
    } finally {
      fs.rmSync(harnessDir, { recursive: true, force: true });
    }
  });
});

// The game page offers the overlay's name sort and filters, through the overlay's own helpers.
test('the name sort orders a section, survives a restore and keeps pins on top', { concurrency: 1, timeout: 180000 }, async (t) => {
  await inContext(t, async (context) => {
    const harnessDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-ach-name-sort-harness-'));
    const harness = path.join(harnessDir, 'ach-name-sort.html');
    fs.writeFileSync(harness, buildHarness());

    try {
      const page = await context.newPage();
      await page.goto(pathToFileURL(harness).href);
      const result = await page.evaluate(() => {
        const rows = [
          { id: 'zeta', index: 0, title: 'Zeta' },
          { id: 'alpha', index: 1, title: 'alpha' },
          { id: 'pinned', index: 2, title: 'Omega', pinned: true },
          { id: 'beta', index: 3, title: 'Beta' },
        ];
        const fill = () => $('#lock > ul').html(rows.map(window.achievementRow).join(''));
        const ids = () => $('#lock > ul > li').map(function () { return this.dataset.id; }).get();
        const click = () => document.querySelector('#lock .sort.alpha').click();
        localStorage.clear();
        fill();
        window.restoreAchievementSorts();
        const idleName =document.querySelector('#lock .sort.alpha').getAttribute('aria-label');
        click();
        const asc = ids();
        const stored = [localStorage.sortAch_lock_mode, localStorage.sortAch_lock_direction];
        const pressed = document.querySelector('#lock .sort.alpha').getAttribute('aria-pressed');
        fill();
        window.restoreAchievementSorts();
        const restored = ids();
        click();
        const desc = ids();
        click();
        return { idleName, asc, stored, pressed, restored, desc, cleared: ids(), modeAfterClear: localStorage.sortAch_lock_mode || null };
      });

      assert.ok(result.idleName, 'the idle name button is named');
      assert.deepEqual(result.asc, ['pinned', 'alpha', 'beta', 'zeta']);
      assert.deepEqual(result.stored, ['alpha', 'asc']);
      assert.equal(result.pressed, 'true');
      assert.deepEqual(result.restored, ['pinned', 'alpha', 'beta', 'zeta'], 'a rebuilt list gets the stored sort back');
      assert.deepEqual(result.desc, ['pinned', 'zeta', 'beta', 'alpha']);
      assert.deepEqual(result.cleared, ['pinned', 'zeta', 'alpha', 'beta'], 'a third click goes back to the list order');
      assert.equal(result.modeAfterClear, null);
    } finally {
      fs.rmSync(harnessDir, { recursive: true, force: true });
    }
  });
});

test('the filter pills hide sections and rows like the overlay filters', { concurrency: 1, timeout: 180000 }, async (t) => {
  await inContext(t, async (context) => {
    const harnessDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-ach-filter-harness-'));
    const harness = path.join(harnessDir, 'ach-filter.html');
    fs.writeFileSync(harness, buildHarness());

    try {
      const page = await context.newPage();
      await page.goto(pathToFileURL(harness).href);
      const result = await page.evaluate(() => {
        localStorage.clear();
        window.achievementGroupHeads = [
          { key: '', label: 'Base', unlocked: 0, total: 2 },
          { key: 'DLC', label: 'DLC', unlocked: 0, total: 2 },
        ];
        $('#unlock > ul').html(window.achievementRow({ id: 'done', index: 0, achieved: true, title: 'Done', group: 0 }));
        $('#lock > ul').html(
          [
            { id: 'counter', index: 1, title: 'Counter', current: 3, max: 10, group: 0 },
            { id: 'flag', index: 2, title: 'Flag', current: 1, max: 1, group: 0 },
            { id: 'dlc-plain', index: 3, title: 'Plain', group: 1 },
          ]
            .map(window.achievementRow)
            .join('')
        );
        window.restoreAchievementSorts();
        const state = () => ({
          unlockOut: $('#unlock').hasClass('filter-excluded'),
          lockOut: $('#lock').hasClass('filter-excluded'),
          lockRows: $('#lock > ul > li:not(.filter-hidden)').map(function () { return this.dataset.id || 'head-' + this.dataset.group; }).get(),
          pressed: $('#achievement-filters .filter-pill').map(function () { return this.dataset.filter + ':' + this.getAttribute('aria-pressed'); }).get(),
        });
        const pick = (filter) => {
          document.querySelector('#achievement-filters .filter-pill[data-filter="' + filter + '"]').click();
          return state();
        };
        const all = state();
        const unlocked = pick('unlocked');
        const locked = pick('locked');
        const progress = pick('progress');
        window.restoreAchievementSorts();
        const progressAfterRebuild = state();
        window.resetAchievementFilter();
        return { all, unlocked, locked, progress, progressAfterRebuild, reset: state() };
      });

      assert.deepEqual(result.all, {
        unlockOut: false,
        lockOut: false,
        lockRows: ['head-0', 'counter', 'flag', 'head-1', 'dlc-plain'],
        pressed: ['all:true', 'unlocked:false', 'locked:false', 'progress:false'],
      });
      assert.deepEqual([result.unlocked.unlockOut, result.unlocked.lockOut], [false, true]);
      assert.deepEqual(result.unlocked.pressed, ['all:false', 'unlocked:true', 'locked:false', 'progress:false']);
      assert.deepEqual([result.locked.unlockOut, result.locked.lockOut], [true, false]);
      assert.deepEqual(result.locked.lockRows, result.all.lockRows);
      // A max of 1 is not a counter, and the DLC heading with nothing left under it goes too.
      assert.deepEqual(result.progress.lockRows, ['head-0', 'counter']);
      assert.equal(result.progress.unlockOut, true);
      assert.deepEqual(result.progressAfterRebuild.lockRows, result.progress.lockRows, 'a rebuilt list keeps the filter');
      assert.deepEqual(result.reset, result.all);
    } finally {
      fs.rmSync(harnessDir, { recursive: true, force: true });
    }
  });
});

// One list: the locked rows join the unlocked ones in #unlock, under the merged list's own sort.
test('one list merges both sections, sorts them together, filters and restores', { concurrency: 1, timeout: 180000 }, async (t) => {
  await inContext(t, async (context) => {
    const harnessDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-ach-one-list-harness-'));
    const harness = path.join(harnessDir, 'ach-one-list.html');
    fs.writeFileSync(harness, buildHarness());

    try {
      const page = await context.newPage();
      await page.goto(pathToFileURL(harness).href);
      const result = await page.evaluate(() => {
        localStorage.clear();
        window.achievementGroupHeads = [];
        // What app.js does on every build: both lists emptied and refilled, then the sorts restored.
        const build = () => {
          $('#unlock > ul').html(
            [
              { id: 'u-common', index: 0, achieved: true, title: 'Common', percent: 40 },
              { id: 'u-rare', index: 2, achieved: true, title: 'Rare', percent: 5 },
            ]
              .map(window.achievementRow)
              .join('')
          );
          $('#lock > ul').html(
            [
              { id: 'l-pinned', index: 4, title: 'Pinned', percent: 90, pinned: true },
              { id: 'l-rarest', index: 1, title: 'Rarest', percent: 2 },
              { id: 'l-counter', index: 3, title: 'Counter', percent: 50, current: 3, max: 10 },
            ]
              .map(window.achievementRow)
              .join('')
          );
          window.restoreAchievementSorts();
        };
        const ids = (list) => $(list + ' > ul > li').map(function () { return this.dataset.id; }).get();
        const shown = () => $('#unlock > ul > li:not(.filter-hidden)').map(function () { return this.dataset.id; }).get();
        const toggle = document.querySelector('#unlock .one-list-toggle');
        const layout = () => ({
          unlock: ids('#unlock'),
          lock: ids('#lock'),
          merged: $('#unlock').hasClass('one-list'),
          lockAway: $('#lock').hasClass('merged-away'),
          pressed: toggle.getAttribute('aria-pressed'),
          stored: localStorage.achievementOneList || null,
        });
        const pick = (filter) => {
          document.querySelector('#achievement-filters .filter-pill[data-filter="' + filter + '"]').click();
          return { shown: shown(), unlockOut: $('#unlock').hasClass('filter-excluded') };
        };

        build();
        const off = layout();
        toggle.click();
        const on = layout();
        document.querySelector('#unlock .sort.percentage').click();
        const byRarity = layout();
        const keys = [localStorage.sortAch_onelist_mode, localStorage.sortAch_unlock_mode || null];
        const locked = pick('locked');
        const progress = pick('progress');
        const unlocked = pick('unlocked');
        pick('all');
        build();
        const rebuilt = layout();
        toggle.click();
        const restored = layout();
        build();
        const rebuiltOff = layout();
        localStorage.clear();
        return { off, on, byRarity, keys, locked, progress, unlocked, rebuilt, restored, rebuiltOff };
      });

      assert.deepEqual(result.off, { unlock: ['u-common', 'u-rare'], lock: ['l-pinned', 'l-rarest', 'l-counter'], merged: false, lockAway: false, pressed: 'false', stored: null });
      // Unsorted, the merged list follows the game's own order, pinned rows first.
      assert.deepEqual(result.on, { unlock: ['l-pinned', 'u-common', 'l-rarest', 'u-rare', 'l-counter'], lock: [], merged: true, lockAway: true, pressed: 'true', stored: 'true' });
      assert.deepEqual(result.byRarity.unlock, ['l-pinned', 'l-rarest', 'u-rare', 'u-common', 'l-counter'], 'rarest first, whatever the state');
      assert.deepEqual(result.keys, ['percent', null], 'the merged list keeps its own sort, the sections keep theirs');
      assert.deepEqual(result.locked, { shown: ['l-pinned', 'l-rarest', 'l-counter'], unlockOut: false });
      assert.deepEqual(result.progress, { shown: ['l-counter'], unlockOut: false });
      assert.deepEqual(result.unlocked, { shown: ['u-rare', 'u-common'], unlockOut: false });
      assert.deepEqual(result.rebuilt, result.byRarity, 'a rebuilt page comes back merged and sorted');
      assert.deepEqual(result.restored, { unlock: ['u-common', 'u-rare'], lock: ['l-pinned', 'l-rarest', 'l-counter'], merged: false, lockAway: false, pressed: 'false', stored: 'false' });
      assert.deepEqual(result.rebuiltOff, result.restored);
    } finally {
      fs.rmSync(harnessDir, { recursive: true, force: true });
    }
  });
});

test('a game that starts or unlocks moves up the sort on that date and leaves every other alone', { concurrency: 1, timeout: 180000 }, async (t) => {
  await inContext(t, async (context) => {
    const harnessDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-sort-harness-'));
    try {
      const harness = path.join(harnessDir, 'sort.html');
      fs.writeFileSync(harness, buildHarness());
      const page = await context.newPage();
      await page.goto(pathToFileURL(harness).href);
      const result = await page.evaluate(() => {
        const order = () => $('#games > li').map((i, row) => row.dataset.id).get().join('');
        const start = (mode, options) => {
          localStorage.sortBy = mode;
          localStorage.sortDirection = 'desc';
          window.runSortFixture(options);
          const before = order();
          const box = $('#games [data-appid="4"]').attr({ 'data-lastplayed': 99, tabindex: 0 }).data('lastplayed', 99);
          box[0].focus();
          window.resortLibraryFor('played');
          return { before, after: order(), focused: document.activeElement === box[0] };
        };
        const unlocked = () => {
          localStorage.sortBy = 'time';
          localStorage.sortDirection = 'desc';
          window.runSortFixture({ time: true, direction: 'desc' });
          const before = order();
          $('#games > li').last().find('.game-box').attr('data-time', 9e9).data('time', 9e9);
          window.resortLibraryFor('played');
          const untouched = order();
          window.resortLibraryFor('time');
          return { before, untouched, after: order() };
        };
        return { unlocked: unlocked(), played: start('played', { played: true, direction: 'desc' }), percent: start('percentage', { percent: true, direction: 'desc' }) };
      });
      assert.equal(result.played.before.at(-1), 'd');
      assert.equal(result.played.after[0], 'd');
      assert.equal(result.played.focused, true);
      assert.equal(result.unlocked.untouched, result.unlocked.before);
      assert.equal(result.unlocked.after[0], result.unlocked.before.at(-1), 'the game that just unlocked leads "latest unlock"');
      assert.equal(result.percent.after, result.percent.before);
    } finally {
      fs.rmSync(harnessDir, { recursive: true, force: true });
    }
  });
});

test('sorting the library again keeps the keyboard on the tile it was on', { concurrency: 1, timeout: 180000 }, async (t) => {
  await inContext(t, async (context) => {
    const harnessDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-sort-focus-harness-'));
    try {
      const harness = path.join(harnessDir, 'sort.html');
      fs.writeFileSync(harness, buildHarness());
      const page = await context.newPage();
      await page.goto(pathToFileURL(harness).href);
      const focused = await page.evaluate(() => {
        window.runSortFixture({ alpha: true, direction: 'asc' });
        $('#games [data-appid="4"]').attr('tabindex', 0)[0].focus();
        window.sort($('#games'), { percent: true, direction: 'desc' });
        return document.activeElement.dataset.appid;
      });
      assert.equal(focused, '4');
    } finally {
      fs.rmSync(harnessDir, { recursive: true, force: true });
    }
  });
});

test('a tile a scan rebuilds keeps the keyboard or pad position', { concurrency: 1, timeout: 180000 }, async (t) => {
  await inContext(t, async (context) => {
    const page = await context.newPage();
    const tile = '<li><div class="game-box" data-appid="7"><button class="config-button"></button></div></li>';
    await page.setContent(`<ul>${tile}</ul><script>${fs.readFileSync(path.join(appDir, 'ui', 'lib', 'jquery-3.7.1.min.js'), 'utf8')}</script>
      <script>${functionSource(fs.readFileSync(path.join(appDir, 'app.js'), 'utf8'), 'replaceTile')}</script>`);
    const landed = await page.evaluate((markup) => {
      const rebuild = (target) => {
        const old = document.querySelector('.game-box');
        target(old).focus();
        replaceTile(old, $(markup));
        return { fresh: document.querySelector('.game-box') !== old, on: document.activeElement.className };
      };
      const box = rebuild((el) => (el.setAttribute('tabindex', '-1'), el));
      const button = rebuild((el) => el.querySelector('button'));
      document.activeElement.blur();
      replaceTile(document.querySelector('.game-box'), $(markup));
      return { box, button, untouched: document.activeElement === document.body };
    }, tile);
    assert.deepEqual(landed, { box: { fresh: true, on: 'game-box' }, button: { fresh: true, on: 'config-button' }, untouched: true });
  });
});
