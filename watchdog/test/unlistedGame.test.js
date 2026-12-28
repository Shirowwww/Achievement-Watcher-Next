'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { createUnlistedGameCheck } = require('../util/unlistedGame.js');

const D3D = 'QUNS_RUNNING_D3D_FULL_SCREEN';

function check({ platform = 'win32', state = 'QUNS_BUSY', file = '', launched = [] }) {
  return createUnlistedGameCheck({
    platform,
    fullscreenState: async () => state,
    inFront: () => 42,
    processPath: () => file,
    launchedGames: async () => launched,
    isMuted: (path) => /^c:\\(program files|windows)|^\/usr\//i.test(path),
    isOtherProgram: (name) => /^(steamwebhelper|wallpaper64)/i.test(name),
  })();
}

test('a full-screen game the monitor does not know is a running game', async () => {
  assert.equal(await check({ file: 'D:\\Games\\Unknown\\Game.exe' }), true);
  assert.equal(await check({ state: D3D, file: 'D:\\Games\\Unknown\\Game.exe' }), true);
  assert.equal(await check({ file: 'C:\\Program Files (x86)\\Steam\\steamapps\\common\\Portal\\portal.exe' }), true, 'installed below a folder of programs');
  assert.equal(await check({ state: D3D, file: '' }), true, 'its path hidden by an anti-cheat');
});

test('a film, a desktop or a wallpaper is not a game, so the overlay keeps its fallback', async () => {
  assert.equal(await check({ file: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' }), false);
  assert.equal(await check({ state: 'QUNS_ACCEPTS_NOTIFICATIONS', file: 'D:\\Games\\Unknown\\Game.exe' }), false, 'nothing fills the screen');
  assert.equal(await check({ file: 'E:\\Steam\\steamapps\\common\\wallpaper_engine\\wallpaper64.exe' }), false);
  assert.equal(await check({ file: '' }), false);
  assert.equal(await check({ state: null, file: 'D:\\Games\\Unknown\\Game.exe' }), false);
});

test('an emulator is never said to run a game without achievements', async () => {
  assert.equal(await check({ file: 'D:\\Emulation\\Ryujinx\\Ryujinx.exe' }), false);
  assert.equal(await check({ platform: 'linux', launched: ['/home/u/Apps/retroarch'] }), false);
});

test('on Linux a process Steam or umu launched as a game is a running game', async () => {
  assert.equal(await check({ platform: 'linux', launched: ['/home/u/.steam/steamapps/common/Game/game.x86_64'] }), true);
  assert.equal(await check({ platform: 'linux', launched: ['/usr/bin/bash'] }), false);
  assert.equal(await check({ platform: 'linux' }), false);
});

test('a failed read keeps the overlay on its fallback', async () => {
  const isRunning = createUnlistedGameCheck({
    platform: 'win32',
    fullscreenState: async () => {
      throw new Error('no shell');
    },
  });
  assert.equal(await isRunning(), false);
});
