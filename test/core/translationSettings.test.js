'use strict';

// The translators' keys: encrypted in options.ini, readable again, and left out of a profile backup.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const appDir = path.join(__dirname, '..', '..', 'app');
const settings = require(path.join(appDir, 'settings.js'));
const { scrubOptionsIni } = require(path.join(appDir, 'util', 'profileBackup.js'));

test('a key is encrypted on disk, comes back whole and stays out of a backup', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-translation-key-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  settings.setUserDataPath(dir);
  const config = settings.load();
  assert.deepEqual(config.translation, { provider: 'off', names: false, deeplKey: '', geminiKey: '' });
  config.translation = { provider: 'deepl', names: true, deeplKey: 'test-key:fx', geminiKey: '' };
  await settings.save(config);
  const text = fs.readFileSync(path.join(dir, 'cfg', 'options.ini'), 'utf8');
  assert.doesNotMatch(text, /test-key/);
  assert.deepEqual(settings.load().translation, config.translation);
  const scrubbed = scrubOptionsIni(text);
  assert.match(scrubbed.text, /deeplKey=\r?\n/);
  assert.equal(scrubbed.hadPassword, false);
});
