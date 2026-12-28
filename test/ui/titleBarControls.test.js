'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { mainProcessSource } = require('../helpers/mainProcessSource.js');

const appDir = path.join(__dirname, '..', '..', 'app');

test('the title-bar window buttons call channels the main process answers', () => {
  const source = fs.readFileSync(path.join(appDir, 'components/titleBar/titleBar.js'), 'utf8');
  const main = mainProcessSource();
  for (const channel of ['win-close', 'win-maximize', 'win-minimize']) {
    assert.ok(source.includes(`invoke('${channel}'`), `the title bar never calls ${channel}`);
    assert.ok(main.includes(`ipcMain.handle('${channel}'`), `the main process does not answer ${channel}`);
  }
  assert.match(source, /CustomEvent\('open-settings'\)/);
});
