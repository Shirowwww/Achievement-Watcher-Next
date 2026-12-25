'use strict';

// Titles the executable rules used to turn away: accented ones, and the games called Crash.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');
const { peBytes } = require('../helpers/fakePe.js');

const exeDetect = require('../../app/parser/exeDetect.js');

function gameFolder(name, files) {
  const dir = path.join(makeTempDir('aw-titles-'), name);
  fs.mkdirSync(dir, { recursive: true });
  for (const [file, size] of Object.entries(files)) fs.writeFileSync(path.join(dir, file), peBytes(size));
  return dir;
}

test('an accented store title finds its folder, spelled without accents', () => {
  const folder = { dir: 'D:\\Games\\Brutal Legend', name: 'Brutal Legend' };

  assert.equal(exeDetect.bestFolderMatch('Brütal Legend', [folder]), folder.dir);
});

test('an accented title picks its own executable over a bigger tool', () => {
  const dir = gameFolder('Roki-GOG', { 'Roki.exe': 2000, 'Editor.exe': 9000 });

  const found = exeDetect.detectConfident(dir, 'Röki');

  assert.equal(found && found.name, 'Roki.exe');
});

test('a Crash Bandicoot game is found by its executable', () => {
  for (const file of ['CrashBandicootNSaneTrilogy.exe', 'CrashBandicoot4.exe', 'Crash Bandicoot 4.exe', 'Crash_Bandicoot.exe']) {
    const dir = gameFolder('Crash', { [file]: 4000, 'CrashReportClient.exe': 9000, 'UnityCrashHandler64.exe': 9000 });

    const found = exeDetect.detectConfident(dir, 'Crash Bandicoot');

    assert.equal(found && found.name, file);
    assert.equal(exeDetect.shallowGameExe(dir), file);
  }
});

test('crash reporters are still never the game', () => {
  const dir = gameFolder('Tools', { 'CrashReportClient.exe': 900, 'UnityCrashHandler64.exe': 900, 'crashpad_handler.exe': 900, 'CrashSender1403.exe': 900 });

  assert.equal(exeDetect.detect(dir, 'Tools'), null);
  assert.equal(exeDetect.shallowGameExe(dir), null);
});
