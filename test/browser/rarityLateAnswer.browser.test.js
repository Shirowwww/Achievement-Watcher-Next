'use strict';

/*
  The rates of a game are asked for when its page is drawn and can land seconds later, on another
  page. Runs ui/game.js in Chromium with a rarity module that answers when the test says so.
*/

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { sharedBrowser } = require('../helpers/chromium');

const inContext = sharedBrowser();
const appDir = path.join(__dirname, '..', '..', 'app');
const script = (file) => `<script>${fs.readFileSync(path.join(appDir, file), 'utf8').replace(/<\/script/gi, '<\\/script')}</script>`;

const harness = `<!doctype html><html><head><meta charset="utf-8"></head><body>
  <section id="achievement"><div class="achievement-list"><div class="header"></div><ul></ul></div></section>
  ${script('ui/lib/jquery-3.7.1.min.js')}${script('util/intlFormat.js')}${script('util/rarityTiers.js')}
  <script>
    window.pending = [];
    window.forgotten = [];
    window.forgetTrophyRates = (id) => window.forgotten.push(String(id));
    window.require = (request) => {
      if (request === '@electron/remote') return { app: { getAppPath: () => '/app' } };
      if (request === 'path') return { join: (...parts) => parts.join('/') };
      if (request.endsWith('intlFormat.js')) return window.IntlFormat;
      if (request.endsWith('rarityTiers.js')) return window.RarityTiers;
      if (request.endsWith('rarity.js')) return { readRarityCacheEntries: () => [], getRarityEntries: () => new Promise((resolve) => window.pending.push(resolve)) };
      return { ipcRenderer: { on() {}, invoke: async () => null } };
    };
    window.drawPage = () => $('#achievement ul').html('<li><div class="achievement" data-name="1"><div class="stats"><div class="community"><span class="data">--</span></div></div></div></li>');
    window.shownRate = () => $('#achievement .community .data').attr('data-percent') || null;
  </script>
  ${script('ui/game.js')}
</body></html>`;

test('a late rate answer never lands on the game opened since', { timeout: 180000 }, async (t) => {
  await inContext(t, async (context) => {
    const page = await context.newPage();
    await page.setContent(harness);
    const result = await page.evaluate(async () => {
      window.drawPage();
      getGlobalStat('100', 'steam', 'First', []);
      // The next game carries its own rates (Xbox PC) or none: it asks for nothing.
      dropPendingRarity();
      window.drawPage();
      window.pending[0]([{ name: '1', percent: 3 }]);
      await new Promise((resolve) => setTimeout(resolve, 0));
      const late = { rate: window.shownRate(), hidden: $('#achievement .community').css('display') === 'none', forgotten: [...window.forgotten] };
      getGlobalStat('200', 'steam', 'Second', []);
      window.pending[1]([{ name: '1', percent: 42 }]);
      await new Promise((resolve) => setTimeout(resolve, 0));
      return { late, own: window.shownRate() };
    });
    assert.equal(result.late.rate, null, "the first game's 3% must not show on the second game");
    assert.equal(result.late.hidden, false);
    assert.equal(result.own, '42');
    assert.deepEqual(result.late.forgotten, ['100'], 'the profile still learns the rates that just came');
  });
});
