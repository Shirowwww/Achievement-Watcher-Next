'use strict';

/*
  Issue #252 (3.12.10-nightly.27): AW listed its own folder as a Ubisoft game, a Microsoft Store
  install was named "Content", and scene folder names kept their dots and group tag.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { makeTempDir } = require('../helpers/tempDir');
const names = require('../../app/parser/gameFolderName.js');
const { unconfiguredDisplayName } = require('../../app/parser/achievements.js')._internal;

test('AW own install folder and everything under it is never a game', () => {
  const root = path.join(makeTempDir('aw-own-'), 'Achievement Watcher Next');
  fs.mkdirSync(path.join(root, 'resources'), { recursive: true });
  fs.writeFileSync(path.join(root, 'resources', 'app.asar'), '');
  const dirs = names.ownInstallDirs({ execPath: path.join(root, 'Achievement Watcher Next.exe'), moduleDir: '' });
  assert.equal(names.isOwnInstall(root, dirs), true);
  assert.equal(names.isOwnInstall(path.join(root, 'resources', 'app.asar.unpacked'), dirs), true);
  assert.equal(names.isOwnInstall(`${root} Two`, dirs), false);
  assert.equal(names.isOwnInstall(path.join(path.dirname(root), 'Other Game'), dirs), false);
});

test('a portable AW dropped into a games folder does not hide the games beside it', () => {
  const games = makeTempDir('aw-portable-');
  const dirs = names.ownInstallDirs({ execPath: path.join(games, 'AW Next Portable.exe'), moduleDir: '', userData: '' });
  assert.equal(names.isOwnInstall(path.join(games, 'Hollow Knight'), dirs), false);
});

test('the install folder is found from the packaged module path, and its data folder counts', () => {
  // Paths of the running platform: the module reads them with its own `path`.
  const aw = path.resolve('Apps', 'AW');
  const dirs = names.ownInstallDirs({
    execPath: path.resolve('Program Files', 'Node', process.platform === 'win32' ? 'node.exe' : 'node'),
    moduleDir: path.join(aw, 'resources', 'app.asar', 'parser'),
    userData: path.join(aw, 'data'),
  });
  assert.deepEqual(dirs, [aw, path.join(aw, 'data')]);
});

test('a Microsoft Store install is named by its package, not by its Content folder', () => {
  const games = makeTempDir('aw-store-');
  const dir = path.join(games, 'Sea of Thieves', 'Content');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'MicrosoftGame.config'), '<Game><ShellVisuals DefaultDisplayName="Sea of Thieves" PublisherDisplayName="Xbox"/></Game>');
  assert.equal(names.folderDisplayName(dir), 'Sea of Thieves');
  assert.equal(unconfiguredDisplayName('Content', 'SeaOfThieves.exe', '', dir), 'Sea of Thieves');
});

test('an appxmanifest with a resource reference falls back to the folder above a generic one', () => {
  const games = makeTempDir('aw-appx-');
  const dir = path.join(games, 'Some Game', 'Content');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'appxmanifest.xml'), '<Package><Properties><DisplayName>ms-resource:AppName</DisplayName></Properties></Package>');
  assert.equal(names.folderDisplayName(dir), 'Some Game');
});

test('a generic folder directly under a library root keeps its own name', () => {
  const library = path.join(makeTempDir('aw-lib-'), 'Games');
  const dir = path.join(library, 'Content');
  fs.mkdirSync(dir, { recursive: true });
  assert.equal(names.folderDisplayName(dir), 'Content');
});

test('scene tags, dots and versions leave the title', () => {
  assert.equal(names.cleanReleaseName('Thief.VR.Legacy.of.Shadow-GoldBerg'), 'Thief VR Legacy of Shadow');
  assert.equal(names.cleanReleaseName('Undisputed-InsaneRamZes'), 'Undisputed');
  assert.equal(names.cleanReleaseName('Butchers.Creek-DRMFREE'), 'Butchers Creek');
  assert.equal(names.cleanReleaseName('Some.Game.v1.2.3-CODEX'), 'Some Game');
  assert.equal(names.cleanReleaseName('Cool Game v2.0 FitGirl'), 'Cool Game');
});

test('real titles are left alone', () => {
  for (const title of ['Half-Life', 'Warhammer 40000 Space-Marine', 'Spider-Man Remastered', 'S.T.A.L.K.E.R', 'Dr. Mario', 'Portal 2', 'Ys-X']) {
    assert.equal(names.cleanReleaseName(title), title);
  }
  assert.equal(names.cleanReleaseName('GOG'), 'GOG');
  // Real folder names seen in users' logs: a tag that is also a title word stays after a space.
  for (const title of ['SiN Reloaded', 'Gears of War- Reloaded', 'Rune']) assert.equal(names.cleanReleaseName(title), title);
  assert.equal(names.cleanReleaseName('Sky Force Reloaded v2417447'), 'Sky Force Reloaded');
  assert.equal(names.cleanReleaseName('Starstruck.Vagabond-RELOADED'), 'Starstruck Vagabond');
});

test('a version keeps its dots, a hidden folder its leading one', () => {
  assert.equal(names.cleanReleaseName('Taiga.Launcher.3.2.0'), 'Taiga Launcher 3.2.0');
  assert.equal(names.cleanReleaseName('AfterDark-0.26.1-pc'), 'AfterDark-0.26.1-pc');
  assert.equal(names.cleanReleaseName('.cargo'), '.cargo');
});

test('the unconfigured display name cleans a scene folder', () => {
  const dir = path.join(makeTempDir('aw-scene-'), 'Butchers.Creek-DRMFREE');
  fs.mkdirSync(dir);
  assert.equal(unconfiguredDisplayName('Butchers.Creek-DRMFREE', 'bc.exe', '', dir), 'Butchers Creek');
});
