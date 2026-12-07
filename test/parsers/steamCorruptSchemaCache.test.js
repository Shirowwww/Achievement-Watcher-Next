'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const steam = require(path.join(__dirname, '..', '..', 'app', 'parser', 'steam.js'));

// A schema file cut short (crash or power loss mid-write) used to throw on every read, so the game
// never got its schema back: it has to read as a cache miss, which the next lookup rewrites.
test('a truncated cached Steam schema reads as a cache miss', (t) => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-steam-corrupt-'));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  steam.setUserDataPath(temp);
  const dir = path.join(temp, 'steam_cache', 'schema', 'english');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, '480.db'), '{"name":"Spacewar","achievement":{"total":2,"li');

  assert.equal(steam.getCachedData({ appID: '480', lang: 'english' }), undefined);
});

test('a readable cached Steam schema is still returned', (t) => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-steam-corrupt-'));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  steam.setUserDataPath(temp);
  const dir = path.join(temp, 'steam_cache', 'schema', 'english');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, '480.db'), JSON.stringify({ name: 'Spacewar', appid: 480 }));

  assert.equal(steam.getCachedData({ appID: '480', lang: 'english' }).name, 'Spacewar');
});
