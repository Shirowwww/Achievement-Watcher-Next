'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const manualGames = require('../../app/parser/manualGames.js');

test('manual games keep a stable id and can be updated and removed', () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-manual-games-'));
  try {
    manualGames.setUserDataPath(userData);
    const exe = path.join(userData, 'Games', 'Example', 'example.exe');
    const first = manualGames.upsert({ title: 'Example Game', exe, platform: 'PC' });
    const same = manualGames.upsert({ title: 'Example Game', exe, platform: 'Steam', storeAppId: '1234' });

    assert.match(first.id, /^manual-[0-9a-f]{12}$/);
    assert.equal(same.id, first.id);
    assert.deepEqual(manualGames.list(), [same]);
    assert.equal(manualGames.remove(first.id), true);
    assert.deepEqual(manualGames.list(), []);
    assert.equal(manualGames.remove(first.id), false);
  } finally {
    fs.rmSync(userData, { recursive: true, force: true });
  }
});

test('a truncated store is set aside, and games can be added again', () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-manual-games-torn-'));
  try {
    manualGames.setUserDataPath(userData);
    const cfg = path.join(userData, 'cfg');
    fs.mkdirSync(cfg, { recursive: true });
    fs.writeFileSync(path.join(cfg, 'manualGames.json'), '[{"title":"Lost ga');

    const added = manualGames.upsert({ title: 'Example Game', exe: path.join(userData, 'example.exe') });

    assert.deepEqual(manualGames.list(), [added]);
    const aside = fs.readdirSync(cfg).find((name) => name.startsWith('manualGames.json.corrupt-'));
    assert.equal(fs.readFileSync(path.join(cfg, aside), 'utf8'), '[{"title":"Lost ga');
  } finally {
    fs.rmSync(userData, { recursive: true, force: true });
  }
});
