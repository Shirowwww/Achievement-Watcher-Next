'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const unlockRates = require('../util/unlockRates.js');

const FRESH = new Map([['ACH_A', 2]]);
const KEPT = new Map([['ACH_A', 3]]);

test('an unlock whose game was not seen starting pops without waiting for a slow site', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const game = {};
  let answer;
  let asked = 0;
  const source = {
    ask: () => {
      asked += 1;
      return new Promise((resolve) => (answer = resolve));
    },
    kept: () => KEPT,
  };

  const first = unlockRates.forPopup(game, '480', source);
  t.mock.timers.tick(unlockRates.FIRST_WAIT_MS);
  assert.deepEqual(await first, { rates: KEPT, complete: false });
  // The next unlock does not wait again.
  assert.deepEqual(await unlockRates.forPopup(game, '480', source), { rates: KEPT, complete: false });

  answer(FRESH);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(await unlockRates.forPopup(game, '480', source), { rates: FRESH, complete: true });
  assert.equal(asked, 1);
});

test('rates asked for when the game started are the ones its first unlock uses', async () => {
  const game = {};
  let asked = 0;
  const source = { ask: async () => ((asked += 1), FRESH), kept: () => KEPT };
  unlockRates.start(game, '480', source);
  assert.deepEqual(await unlockRates.forPopup(game, '480', source), { rates: FRESH, complete: true });
  assert.equal(asked, 1);
});

test('a site that fails leaves the unlock without rates, never without its popup', async () => {
  const source = { ask: () => Promise.reject(new Error('offline')), kept: () => KEPT };
  assert.deepEqual(await unlockRates.forPopup({}, '480', source), { rates: new Map(), complete: true });
});
