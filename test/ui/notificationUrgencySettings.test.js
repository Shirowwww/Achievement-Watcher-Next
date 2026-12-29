'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

const settings = require('../../app/settings.js');
const ini = require('../../app/util/ini.js');

test('priority notifications default off and persist as a toast setting', async (t) => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-urgent-settings-'));
  t.after(() => fs.rmSync(userData, { recursive: true, force: true }));

  settings.setUserDataPath(userData);
  // A fresh profile intentionally falls through settings.load()'s default-materialization path.
  // That path logs the missing file for the desktop app, but it is expected in this isolated test.
  const log = console.log;
  let config;
  try {
    console.log = () => {};
    config = settings.load();
  } finally {
    console.log = log;
  }
  assert.equal(config.notification_toast.urgent, false, 'priority notifications must remain opt-in');
  assert.equal(config.notification.steamClient, false, 'Steam shows its own pop-up, so AW Next stays quiet unless asked');

  config.notification_toast.urgent = true;
  config.notification.steamClient = true;
  await settings.save(config);

  const saved = ini.parse(fs.readFileSync(path.join(userData, 'cfg', 'options.ini'), 'utf8'));
  assert.equal(saved.notification_toast.urgent, true);
  assert.equal(saved.notification.steamClient, true, 'the Watchdog reads it from the notification section');
  assert.equal(saved.notification.urgent, undefined, 'the control must not leak into the common notification section');
});

test('the priority and Steam client controls are common rows, off by default', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'view', 'app.html'), 'utf8');
  const list = html.match(/<ul id="options-notify-common">([\s\S]*?)<\/ul>/);
  assert.ok(list, 'common notification list must exist');

  const row = (id) => [...list[1].matchAll(/<li\b[\s\S]*?<\/li>/g)].map((match) => match[0]).find((li) => li.includes(`id="${id}"`));
  assert.match(row('option_steamClient'), /<option value="false" selected/, 'Steam client notifications start off');
  assert.match(row('option_urgent'), /fa-exclamation-circle/);
  assert.match(row('option_urgent'), /<option value="false" selected/);
  assert.match(row('option_urgent'), /<option value="true"/);
});
