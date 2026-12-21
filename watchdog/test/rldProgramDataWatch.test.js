'use strict';

// RELOADED's ProgramData\Steam\RLD!\<appid>\stats\achievements.ini (Far Cry 4, 298110): one watcher
// accepts the file on every host, and the appid and the unlocks come out of it.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const monitor = require('../monitor.js');
const winHosts = require('../../app/util/winHosts.js');
const { deriveAppIdFromDir } = require('../util/appidFolder.js');
const { saveFileFor } = require('../../app/parser/emuSaveRoots.js');

test('exactly one watcher takes a ProgramData RLD! stats\\achievements.ini, and it reads the unlocks', { skip: process.platform !== 'win32' && 'Windows-only' }, async (t) => {
  const roots = winHosts.hostPaths('PROGRAMDATA', 'Steam');
  assert.ok(roots.length > 0);
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-rld-pd-watch-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));

  const folders = await monitor.getFolders([]);
  const parent = folders.find((entry) => winHosts.pathKey(entry.dir) === winHosts.pathKey(roots[0]));
  assert.ok(parent, 'ProgramData\\Steam is watched');

  const saveDir = path.join(roots[0], 'RLD!', '298110', 'stats');
  const file = path.join(saveDir, 'achievements.ini');
  const taking = folders.filter((entry) => {
    const inside = path.relative(entry.dir, file);
    return !inside.startsWith('..') && !path.isAbsolute(inside) && entry.options.filter.test(file) && saveFileFor(file, entry.options);
  });
  assert.equal(taking.length, 1, `watchers taking it: ${taking.map((entry) => entry.dir).join(', ')}`);
  assert.equal(deriveAppIdFromDir(saveDir), '298110');

  const real = path.join(base, 'achievements.ini');
  fs.writeFileSync(real, '[Steam]\r\nACHCount = 2\r\n[ACH_FIRST]\r\nTime=d01a156600\r\n[ACH_LOCKED]\r\nTime=0000000000\r\n');
  const parsed = await monitor.parse(real);
  assert.deepEqual(parsed.map((a) => a.name).sort(), ['ACH_FIRST', 'ACH_LOCKED']);
  assert.equal(parsed.find((a) => a.name === 'ACH_FIRST').Achieved, true);
  assert.equal(parsed.find((a) => a.name === 'ACH_LOCKED').Achieved, false);
});
