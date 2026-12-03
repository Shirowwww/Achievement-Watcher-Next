'use strict';

/*
  "Show only installed games" (#252), replayed from the reporter's library. Forza Horizon 6 was
  uninstalled and left only its RUNE save folder, yet its name matched the "Forza Horizon 2" folder of
  a port, so it borrowed that install and showed as installed. The port, loaded after it in the same
  scan, found the folder already seeded and lost its own install proof; a slow first load also left
  a new game with no install flag at all, so it vanished under the filter until a later scan.
*/

const assert = require('node:assert/strict');
const Module = require('node:module');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../helpers/tempDir');
const { writePe } = require('../helpers/fakePe');

const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron') return { ipcRenderer: { sendSync: () => false, invoke: async () => null } };
  if (request === '@electron/remote' || request.startsWith('@electron/remote/')) return {};
  return originalLoad.call(this, request, parent, isMain);
};

const app = path.join(__dirname, '..', '..', 'app');
const achievements = require(path.join(app, 'parser', 'achievements.js'));
const exeDetect = require(path.join(app, 'parser', 'exeDetect.js'));
const recompPorts = require(path.join(app, 'parser', 'recompPorts.js'));
const { buildProvisionalGame } = achievements._internal;

const folders = [
  { dir: 'J:\\Games\\Forza Horizon', name: 'Forza Horizon' },
  { dir: 'N:\\Games\\Forza Horizon 2', name: 'Forza Horizon 2' },
];

test('a sequel never takes the folder of another game of its series', () => {
  assert.equal(exeDetect.bestFolderMatch('Forza Horizon 6', folders), null);
  assert.equal(exeDetect.bestFolderMatch('Forza Horizon 5', folders), null);
});

test('a game still finds its own folder, numbers included', () => {
  assert.equal(exeDetect.bestFolderMatch('Forza Horizon 2 (Azimuth)', folders), 'N:\\Games\\Forza Horizon 2');
  assert.equal(exeDetect.bestFolderMatch('Forza Horizon 6', [...folders, { dir: 'F:\\FH6', name: 'Forza Horizon 6' }]), 'F:\\FH6');
  assert.equal(exeDetect.bestFolderMatch('Fallout 4', [{ dir: 'D:\\F4', name: 'Fallout4 GOTY' }]), 'D:\\F4');
  assert.equal(exeDetect.bestFolderMatch('Hollow Knight', [{ dir: 'D:\\HK', name: 'Hollow Knight v1.5.78' }]), 'D:\\HK', 'a version in the folder name is no conflict');
  // Folders the rule must keep finding, as they did before it.
  const own = (game, folder) => exeDetect.bestFolderMatch(game, [{ dir: 'D:\\G', name: folder }]);
  assert.equal(own('Warhammer 40,000: Space Marine 2', 'Warhammer 40000 Space Marine 2'), 'D:\\G', 'a thousands separator is no conflict');
  assert.equal(own('Warhammer 40,000: Space Marine 2', 'Warhammer.40000.Space.Marine.2'), 'D:\\G');
  assert.equal(own('The Witcher 3: Wild Hunt', 'The Witcher 3 Wild Hunt'), 'D:\\G');
  assert.equal(own('Dying Light 2 Stay Human', 'Dying Light 2'), 'D:\\G');
  assert.equal(own('Cyberpunk 2077', 'Cyberpunk.2077-GOG'), 'D:\\G');
  assert.equal(own('Grand Theft Auto 5', 'Grand Theft Auto V'), 'D:\\G', "a folder's Roman numeral is its number");
  assert.equal(own('Grand Theft Auto 5', 'Grand Theft Auto IV'), null);
  // From users' logs: the number sits in the folder above, or is glued in a word of a store name.
  const amsterdam = { dir: 'J:\\Games\\1666.Amsterdam-InsaneRamZes\\Amsterdam', name: 'Amsterdam' };
  assert.equal(exeDetect.bestFolderMatch('1666: Amsterdam', [amsterdam]), amsterdam.dir);
  const itTakesTwo = { dir: 'C:\\Juegos\\It-Takes-Two-AnkerGames\\ItTakesTwo', name: 'ItTakesTwo' };
  assert.equal(exeDetect.bestFolderMatch('It Takes Two para PS4™ y', [itTakesTwo]), itTakesTwo.dir);});

test('a save folder alone is not an install, even when the first load did not finish', () => {
  const runeSave = makeTempDir('aw-rune-2483190-');
  fs.writeFileSync(path.join(runeSave, 'achievements.ini'), '');

  const entry = buildProvisionalGame({ appid: '2483190', source: 'Rune', data: { type: 'file', path: runeSave } });

  assert.equal(entry.installed, false);
});

test('a port found in its game folder is installed from its first paint', () => {
  const root = makeTempDir('aw-fh2-');
  const saveFile = path.join(root, 'fh2-mods', 'Achievements', 'User_9000000000000.ini');

  const entry = buildProvisionalGame({
    appid: 'pcports-fh2azimuth',
    source: 'PC Port',
    data: { type: recompPorts.TYPE, port: 'fh2azimuth', path: root, root, saveFile },
  });

  assert.equal(entry.installed, true, 'a load that timed out must not hide the game under "installed only"');
});

test('an unfinished load counts an install folder that holds the game', () => {
  const gameDir = makeTempDir('aw-gbe-install-');
  writePe(path.join(gameDir, 'Some Game.exe'), 4096);
  const saveDir = makeTempDir('aw-gbe-save-');

  const installed = buildProvisionalGame({ appid: '480', source: 'Goldberg', data: { type: 'file', path: saveDir, gameDir } });
  fs.rmSync(path.join(gameDir, 'Some Game.exe'));
  const emptied = buildProvisionalGame({ appid: '480', source: 'Goldberg', data: { type: 'file', path: saveDir, gameDir: makeTempDir('aw-gbe-left-') } });

  assert.equal(installed.installed, true);
  assert.equal(emptied.installed, false, 'a folder with no executable left is not an install');
});

test('a game loaded after another seeded its folder keeps its own install proof', () => {
  const source = fs.readFileSync(path.join(app, 'parser', 'achievements.js'), 'utf8');
  const skip = source.slice(source.indexOf('_seededGameDirs.has(gameDirKey)'), source.indexOf('} else {', source.indexOf('_seededGameDirs.has(gameDirKey)')));

  assert.match(skip, /hasResolvedExe = !!\(resolvedExe \|\| resolvedExeHint\)/);
});
