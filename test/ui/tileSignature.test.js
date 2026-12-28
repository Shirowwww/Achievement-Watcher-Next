'use strict';

/*
  A rescan leaves a tile alone when it would be built from the same markup as last time. A tile
  repainted in place since then (a live unlock) no longer shows that markup, so it must be rebuilt.
*/

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { rendererSource } = require('../helpers/rendererSource.js');
const { lift } = require('../helpers/liftSource.js');

test('a tile repainted by a live unlock is not taken for the one the scan built', () => {
  const signatures = new Map([['7', 'markup of 5 / 10["cover.jpg"]']]);
  const element = { dataset: {}, querySelector: () => null };
  const { paintTileProgress } = lift(rendererSource(), ['paintTileProgress'], {
    libraryTileSignatures: signatures,
    gameElements: new Map([['7', element]]),
    gameHasAchievements: () => true,
    tileProgressOf: () => ({ percent: 60, summary: '6 / 10' }),
    updateGameBox: () => {},
    paintLatestUnlock: () => {},
  });
  paintTileProgress({ appid: 7 });
  assert.equal(element.dataset.progress, 60);
  assert.notEqual(signatures.get('7'), 'markup of 5 / 10["cover.jpg"]', 'back at 5 / 10 (a restored save), the next scan must redraw it');
  assert.ok(signatures.get('7').endsWith('["cover.jpg"]'), 'the rebuilt tile still carries its painted cover over');
});
