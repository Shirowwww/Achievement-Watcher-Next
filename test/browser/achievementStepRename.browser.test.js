'use strict';

// Renaming a step on the game page, with the real ui/game.js in Chromium.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { sharedBrowser } = require('../helpers/chromium');

const inContext = sharedBrowser();
const appDir = path.join(__dirname, '..', '..', 'app');
const script = (file) => `<script>${fs.readFileSync(path.join(appDir, file), 'utf8').replace(/<\/script/gi, '<\\/script')}</script>`;

const harness = `<!doctype html><html><head><meta charset="utf-8"></head><body>
  <section id="achievement"><div class="achievement-list"><ul><li><div class="achievement" data-name="A">
    <div class="ach-steps"><div class="ach-step" data-step="s1"><span class="ach-step-text" title="rename">Find the sword</span></div></div>
  </div></li></ul></div></section>
  ${script('ui/lib/jquery-3.7.1.min.js')}
  <script>
    window.edits = [];
    window.app = { achievementStepAction: (name, edit) => { window.edits.push(edit); return { changed: false }; } };
    window.require = (request) => {
      if (request === 'path') return { join: (...parts) => parts.join('/') };
      if (request === '@electron/remote') return { app: { getAppPath: () => '/app' } };
      return { ipcRenderer: { on() {} } };
    };
  </script>
  ${script('ui/game.js')}
</body></html>`;

test('a rename that could not be saved gives the step back instead of a dead field', { timeout: 180000 }, async (t) => {
  await inContext(t, async (context) => {
    const page = await context.newPage();
    await page.setContent(harness);
    const result = await page.evaluate(() => {
      $('.ach-step-text').trigger('dblclick');
      const input = $('.ach-step-rename').val('Find the axe');
      input.trigger($.Event('keydown', { key: 'Enter' }));
      return { asked: window.edits.length, field: $('.ach-step-rename').length, text: $('.ach-step-text').text() };
    });
    assert.deepEqual(result, { asked: 1, field: 0, text: 'Find the sword' });
  });
});
