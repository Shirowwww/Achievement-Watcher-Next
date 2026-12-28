'use strict';

// The game configuration panel is one element reused from game to game: the real open and save handlers of app.js in Chromium.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { sharedBrowser } = require('../helpers/chromium');

const inContext = sharedBrowser();
const appDir = path.join(__dirname, '..', '..', 'app');
const read = (file) => fs.readFileSync(path.join(appDir, file), 'utf8');
const script = (text) => `<script>${text.replace(/<\/script/gi, '<\\/script')}</script>`;
const appJs = read('app.js');
const open = appJs.indexOf('  onConfigButtonClick: async function');
const handlers = appJs.slice(open, appJs.indexOf('\n};', open));
const repair = appJs.indexOf("    $('#game-health').on('click', '[data-gh-action]'");
const repairClick = appJs.slice(repair, appJs.indexOf('\n    });', repair) + 8);

const harness = `<!doctype html><html><head><meta charset="utf-8"></head><body>
  <div class="game-box" data-appid="1"><div class="header glow"></div><button class="config-button"></button></div>
  <div class="game-box" data-appid="2"><div class="header glow"></div><button class="config-button"></button></div>
  <div id="game-config" style="display:none"><div class="box"><div class="header"><span id="game-config-title"></span></div>
    <span class="constant"></span><input id="launch-args"><div id="game-health"><span class="gh-actions"></span></div></div></div>
  ${script(read('ui/lib/jquery-3.7.1.min.js'))}
  <script>
    const stored = { 1: { appid: '1', exe: 'one.exe', args: '-one' }, 2: { appid: '2', exe: 'two.exe', args: '-two' } };
    const held = {};
    const saved = [];
    const reports = [];
    const exeList = {
      get: async (appid) => { if (held[appid]) await held[appid]; return { ...stored[appid] }; },
      add: async (cfg) => { saved.push([String(cfg.appid), cfg.exe, cfg.args]); },
    };
    const hold = (appid) => { let release; held[appid] = new Promise((resolve) => (release = resolve)); return () => { delete held[appid]; release(); }; };
    const fs = { existsSync: () => true };
    const gameList = [{ appid: '1', name: 'One' }, { appid: '2', name: 'Two' }];
    const t = (key, english) => english;
    let gameConfigFocusReturn = null;
    const paintGameConfigBand = () => {}, applyGameConfigTabLabels = () => {}, setGameConfigView = () => {}, loadGameNotificationSettings = () => {}, syncTilePlayButton = () => {};
    const showGameHealthChecking = () => $('#game-health .gh-actions').empty();
    const renderGameHealth = (appid) => {
      reports.push(String(appid));
      $('#game-health').attr('data-appid', appid).find('.gh-actions').html('<button data-gh-action="fix"></button>');
    };
    const setGameHealthProgress = () => {}, refreshLibraryAfterGameHealthRepair = async () => {};
    const GAME_HEALTH_ACTIONS_NEEDING_RESCAN = new Set(['fix']);
    let endRepair;
    const runGameHealthAction = () => new Promise((resolve) => (endRepair = resolve));
    const wait = () => new Promise((resolve) => setTimeout(resolve, 20));
    const tile = (appid) => $('.game-box[data-appid=' + appid + '] .config-button');
    const shown = () => [$('#game-config .constant').text(), $('#launch-args').val()];
  </script>
  ${script(`const panel = {\n${handlers}\n};\n${repairClick}`)}
</body></html>`;

test('a slow game never fills the panel of the game opened after it', { timeout: 180000 }, async (t) => {
  await inContext(t, async (context) => {
    const page = await context.newPage();
    await page.setContent(harness);
    const result = await page.evaluate(async () => {
      const release = hold('1');
      panel.onConfigButtonClick(tile(1));
      await panel.onConfigButtonClick(tile(2));
      release();
      await wait();
      const fields = shown();
      await panel.onGameConfigSaveClick($('<i>'));
      return { fields, reports, saved };
    });
    assert.deepEqual(result, { fields: ['two.exe', '-two'], reports: ['2'], saved: [['2', 'two.exe', '-two']] });
  });
});

test('saving a game still loading never stores the executable of the game shown before', { timeout: 180000 }, async (t) => {
  await inContext(t, async (context) => {
    const page = await context.newPage();
    await page.setContent(harness);
    const result = await page.evaluate(async () => {
      await panel.onConfigButtonClick(tile(1));
      const release = hold('2');
      const opening = panel.onConfigButtonClick(tile(2));
      const loading = shown();
      const saving = panel.onGameConfigSaveClick($('<i>'));
      release();
      await Promise.all([opening, saving]);
      return { loading, wrong: saved.filter(([appid, exe]) => appid === '2' && exe !== 'two.exe'), after: shown() };
    });
    assert.deepEqual(result, { loading: ['', ''], wrong: [], after: ['two.exe', '-two'] });
  });
});

test('a repair that ends on the panel of another game leaves it alone', { timeout: 180000 }, async (t) => {
  await inContext(t, async (context) => {
    const page = await context.newPage();
    await page.setContent(harness);
    const result = await page.evaluate(async () => {
      await panel.onConfigButtonClick(tile(1));
      $('[data-gh-action]').trigger('click');
      const release = hold('2');
      const opening = panel.onConfigButtonClick(tile(2));
      const oldButtons = $('[data-gh-action]').length;
      release();
      await opening;
      endRepair(true);
      await wait();
      return { oldButtons, reports, shown: $('#game-health').attr('data-appid') };
    });
    assert.deepEqual(result, { oldButtons: 0, reports: ['1', '2'], shown: '2' });
  });
});
