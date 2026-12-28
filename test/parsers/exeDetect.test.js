'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const exeDetect = require('../../app/parser/exeDetect.js');
const { peBytes } = require('../helpers/fakePe.js');

test('an executable several games claim goes to the game it is named after', () => {
  const own = exeDetect.nameSimilarity('007 First Light', '007FirstLight');
  const other = exeDetect.nameSimilarity('Forza Horizon 6', '007FirstLight');
  assert.ok(own > other, `${own} should beat ${other}`);
});

test('programs that are not games are known by name, real games are not', () => {
  for (const name of ['firefox.exe', 'chrome.exe', 'msedge.exe', 'notepad.exe', 'winword.exe', 'Docker Desktop.exe', 'Cheat Engine.exe', 'epicgameslauncher.exe', 'R.exe', 'streaming_client.exe', 'DiskSpd64.exe', 'dolphin.exe'])
    assert.equal(exeDetect.isKnownNonGameExe(name), true, name);
  for (const name of ['Game.exe', 'ACBlackFlag.exe', 'portal2.exe']) assert.equal(exeDetect.isKnownNonGameExe(name), false, name);
});

test('an executable another game already has is not handed out twice', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-exe-taken-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'forzahorizon6.exe'), peBytes(4096));
  const first = exeDetect.detect(dir, 'Forza Horizon 6');
  assert.equal(first.name, 'forzahorizon6.exe');
  assert.equal(exeDetect.detect(dir, 'Forza Horizon 6', { taken: new Set([first.full]) }), null);
});

test('a folder is matched to a game by name, never to a sequel or to an unrelated game', () => {
  const folders = ['LEGO Batman - Legacy of the Dark Knight', 'Forza Horizon 6', 'Hollow Knight'].map((name) => ({ dir: path.join('games', name), name }));
  assert.equal(exeDetect.bestFolderMatch('LEGO Batman: Legacy of the Dark Knight', folders), folders[0].dir);
  assert.equal(exeDetect.bestFolderMatch('Forza Horizon 5', folders), null);
  assert.equal(exeDetect.bestFolderMatch('Totally Unrelated Game 9000', folders), null);
});
