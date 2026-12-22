'use strict';

/*
  A game added through GreenLuma runs in the real Steam client with Valve's own steam_api dll. Game
  Health took that dll for a Goldberg setup left half done and reported the game as not tracked.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../helpers/tempDir.js');

const appDir = path.join(__dirname, '..', '..', 'app');
const { hasEmulatorSetup } = require(path.join(appDir, 'util', 'gameHealth.js'));
const { isGreenLuma } = require(path.join(appDir, 'util', 'sourceIdentity.js'));
const { isEmulatorDll, EMULATOR_DLL_MARKER } = require(path.join(appDir, 'util', 'crackLoaderDetect.js'));
const goldberg = require(path.join(appDir, 'parser', 'goldberg.js'));

const setupIn = (dir, runsOnSteam) => hasEmulatorSetup(goldberg.detectEmulator(dir), { runsOnSteam, isEmulatorDll });

function gameWithDll(content) {
  const dir = makeTempDir('aw-greenluma-');
  fs.writeFileSync(path.join(dir, 'steam_api64.dll'), content);
  return dir;
}

test('every GreenLuma label is recognised, and nothing else', () => {
  for (const label of ['GreenLuma Reborn', 'GreenLuma 2020', 'GreenLuma 2024', 'GreenLuma 2025', 'greenluma']) assert.ok(isGreenLuma(label), label);
  for (const label of ['Goldberg', 'LumaPlay', 'Steam (someone)', '', null]) assert.ok(!isGreenLuma(label), String(label));
});

test("Valve's own dll is no emulator setup for a game the Steam client runs", () => {
  const dir = gameWithDll('MZ original steam api');
  assert.equal(setupIn(dir, true), false);
  assert.equal(setupIn(dir, false), true, 'a cracked game with that dll still needs its emulator');
});

test('a real emulator in the folder of a GreenLuma game is still diagnosed', () => {
  assert.equal(setupIn(gameWithDll(`MZ ${EMULATOR_DLL_MARKER}`), true), true);
  const dir = gameWithDll('MZ original steam api');
  fs.mkdirSync(path.join(dir, 'steam_settings'));
  assert.equal(setupIn(dir, true), true);
});
