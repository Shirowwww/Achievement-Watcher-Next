'use strict';

// Changing the folder of a row in Settings > Folders, with the real row code of ui/settings.js in Chromium.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { sharedBrowser } = require('../helpers/chromium');
const { functionSource } = require('../helpers/liftSource');

const inContext = sharedBrowser();
const appDir = path.join(__dirname, '..', '..', 'app');
const read = (file) => fs.readFileSync(path.join(appDir, file), 'utf8');
const script = (text) => `<script>${text.replace(/<\/script/gi, '<\\/script')}</script>`;
const settingsJs = read('ui/settings.js');
const names = ['dropSameFolderRows', 'populateUserDirList', 'populateLibraryDirList', 'applyFolderRowMetadata', 'folderEntryFromRow'];

const harness = `<!doctype html><html><head><meta charset="utf-8"></head><body>
  <div id="settings"><ul id="dirlist"></ul><ul id="libdirlist"></ul></div>
  ${script(read('ui/lib/jquery-3.7.1.min.js'))}
  <script>
    let picked = '';
    const path = { normalize: (dir) => dir.replace(/\\/+/g, '/') };
    const debug = { log() {} };
    const escapeHtml = String;
    const t = (key, english) => english;
    const isDefaultWatchedFolder = () => false;
    const userDir = { diagnose: async () => ({ accepted: true }) };
    const remote = { getCurrentWindow() {}, dialog: { showOpenDialogSync: () => [picked], showMessageBoxSync: ({ detail }) => { throw new Error(detail); } } };
  </script>
  ${script(names.filter((name) => settingsJs.includes(`\nfunction ${name}(`)).map((name) => functionSource(settingsJs, name)).join('\n'))}
</body></html>`;

test('a folder row changed to a folder already listed leaves it listed once', { timeout: 180000 }, async (t) => {
  await inContext(t, async (context) => {
    const page = await context.newPage();
    await page.setContent(harness);
    const result = await page.evaluate(async () => {
      const edit = async (list, add) => {
        for (const dir of ['/games/a', '/games/b', '/games/c']) add({ dir, reverse: true });
        picked = '/games/c';
        $(`${list} > li`).first().find('.edit').trigger('click');
        await new Promise((resolve) => setTimeout(resolve, 0));
        const changed = $(`${list} > li`).map((index, row) => folderEntryFromRow(row).path).get();
        // The same folder picked again is no reason to lose the row.
        $(`${list} > li`).first().find('.edit').trigger('click');
        await new Promise((resolve) => setTimeout(resolve, 0));
        return [changed, $(`${list} > li`).length];
      };
      return { saves: await edit('#dirlist', populateUserDirList), libraries: await edit('#libdirlist', populateLibraryDirList) };
    });
    const once = [['/games/c', '/games/b'], 2];
    assert.deepEqual(result, { saves: once, libraries: once });
  });
});
