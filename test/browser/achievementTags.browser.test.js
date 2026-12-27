'use strict';

/*
  Settings > Achievement tags on the open game page: the real ui/soloPlatinum.js and the
  RetroAchievements tags of app.js, on the real page markup.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test, before, after } = require('node:test');
const { launchBrowser, closeBrowser, skipReason } = require('../helpers/chromium');
const { appDir, openStaticApp } = require('../helpers/staticApp');

const read = (file) => fs.readFileSync(path.join(appDir, file), 'utf8');
const appSource = read('app.js');
const retroTags = appSource.slice(appSource.indexOf('const raStatus = require('), appSource.indexOf('// The header chips of a RetroAchievements game'));

const asModule = (source) => `(() => { const module = { exports: {} }; const require = pageRequire; ${source}\nreturn module.exports; })()`;
const PAGE_SCRIPT = `
  const pageModules = {};
  const pageRequire = (id) => pageModules[id.split('/').pop()];
  pageModules['steamCategoryBorrow.js'] = ${asModule(read('util/steamCategoryBorrow.js'))};
  pageModules['achievementTags.js'] = ${asModule(read('util/achievementTags.js'))};
  pageModules['retroAchievementsStatus.js'] = ${asModule(read('util/retroAchievementsStatus.js'))};
  var require = pageRequire;
  var path = { join: (...parts) => parts.join('/') }, appPath = '';
  var app = { config: { achievement: {} } }, gameList = [], fetched = [], solo = new Set();
  var t = (key, english, french, values = {}) => english.replace(/\\{(\\w+)\\}/g, (all, name) => values[name] ?? all);
  var escapeHtml = (text) => String(text);
  var debug = console, uiLang = () => 'english', cachedEnglishList = () => [], ownTrophyType = () => undefined;
  var machineTranslation = { sourceTextsOf: (entry) => entry }, platinumLike = { isFinalCollectAll: () => false };
  var soloPlatinum = { hasRecord: () => false, isOn: (id) => solo.has(id), refresh: () => false };
  var ipcRenderer = { invoke: async (channel, id) => { fetched.push(id); return window.tagged; } };
  ${retroTags}
  ${read('ui/soloPlatinum.js')}
`;

const STEAM = { appid: '10', source: 'Steam', achievement: { list: [{ name: 'OPEN', Achieved: 1 }, { name: 'SHUT', Achieved: 0 }, { name: 'PVP', Achieved: 0 }] } };
const TAGGED = [
  { name: 'OPEN', tags: ['story'] },
  { name: 'SHUT', tags: ['missable', 'story'] },
  { name: 'PVP', tags: ['multiplayer'] },
];
const RETRO = {
  appid: 'ra-1',
  source: 'RetroAchievements',
  achievement: { list: [{ name: 'OPEN', Achieved: 1, Hardcore: true, points: 5, type: 'progression' }, { name: 'SHUT', Achieved: 0, points: 10, type: 'missable' }] },
};

let shared = null;
before(async () => {
  shared = await launchBrowser();
});
after(async () => {
  if (shared && shared.browser) await closeBrowser(shared.browser, shared.userDataDir);
});

async function openGame(t, game, choice) {
  if (!shared.browser) {
    t.skip(skipReason(shared.failures));
    return null;
  }
  const page = await openStaticApp(shared.browser);
  t.after(() => page.close());
  await page.addScriptTag({ content: PAGE_SCRIPT });
  await page.evaluate(
    async (shown, tagged, show) => {
      window.tagged = tagged;
      app.config.achievement.achievementTags = show;
      gameList.push(shown);
      window.drawRows = () => {
        for (const id of ['unlock', 'lock']) document.querySelector(`#${id} ul`).textContent = '';
        for (const row of shown.achievement.list) {
          const tags = isRetroAchievementsGame(shown) ? retroAchievementsRowTags(row) : '';
          $(row.Achieved ? '#unlock ul' : '#lock ul').append(
            `<li><div class="achievement" data-name="${row.name}" data-achieved="${row.Achieved ? 1 : 0}"><div class="content"><div class="description">Text</div>${tags}</div></div></li>`
          );
        }
        return showAchievementTags(shown, { kind: 'steam', appid: shown.appid });
      };
      $('#home').hide();
      $('#achievement').show();
      $('#achievement .wrapper > .header').attr('data-appid', shown.appid);
      await window.drawRows();
    },
    game,
    TAGGED,
    choice
  );
  return page;
}

const tagsOnPage = (page) =>
  page.evaluate(() =>
    Object.fromEntries([...document.querySelectorAll('#achievement .achievement[data-name]')].map((row) => [row.dataset.name, [...row.querySelectorAll('.ach-ra-tag')].map((tag) => tag.textContent.trim())]))
  );
const choose = (page, choice) =>
  page.evaluate((show) => {
    app.config.achievement.achievementTags = show;
    window.repaintAchievementTags();
  }, choice);

const ALL = { OPEN: ['Story'], SHUT: ['Missable', 'Story'], PVP: ['Multiplayer'] };
const UNLOCKED = { OPEN: ['Story'], SHUT: [], PVP: [] };
const NONE = { OPEN: [], SHUT: [], PVP: [] };

test('the open page follows the choice at once, both ways and without a second set', async (t) => {
  const page = await openGame(t, STEAM, 'all');
  if (!page) return;
  assert.deepEqual(await tagsOnPage(page), ALL);
  for (const [choice, expected] of [['unlocked', UNLOCKED], ['off', NONE], ['all', ALL], ['all', ALL]]) {
    await choose(page, choice);
    assert.deepEqual(await tagsOnPage(page), expected, choice);
  }
});

test('an achievement unlocked while the page is open gets its tags', async (t) => {
  const page = await openGame(t, STEAM, 'unlocked');
  if (!page) return;
  assert.deepEqual(await tagsOnPage(page), UNLOCKED);
  await page.evaluate(() => {
    gameList[0].achievement.list[1].Achieved = 1;
    return window.drawRows();
  });
  assert.deepEqual((await tagsOnPage(page)).SHUT, ['Missable', 'Story']);
});

test('hidden tags are still read, so the solo platinum stays on offer', async (t) => {
  const page = await openGame(t, STEAM, 'off');
  if (!page) return;
  assert.deepEqual(await tagsOnPage(page), NONE);
  const solo = await page.evaluate(() => ({ fetched, hidden: $('#btn-platinum-solo').prop('hidden'), online: soloKnowledge(gameList[0]).online }));
  assert.deepEqual(solo, { fetched: ['10'], hidden: false, online: ['PVP'] });
});

test('a RetroAchievements page keeps its points and hardcore mark, only the type follows', async (t) => {
  const page = await openGame(t, RETRO, 'unlocked');
  if (!page) return;
  assert.deepEqual(await tagsOnPage(page), { OPEN: ['5 pts', 'Progression', 'Hardcore'], SHUT: ['10 pts'] });
  await choose(page, 'off');
  assert.deepEqual(await tagsOnPage(page), { OPEN: ['5 pts', 'Hardcore'], SHUT: ['10 pts'] });
  await choose(page, 'all');
  assert.deepEqual(await tagsOnPage(page), { OPEN: ['5 pts', 'Progression', 'Hardcore'], SHUT: ['10 pts', 'Missable'] });
});
