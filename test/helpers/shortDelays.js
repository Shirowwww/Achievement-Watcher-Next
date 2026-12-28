'use strict';

/*
  Shortens the product's own pauses (a settle, a reset confirmation) while a test runs them for real.
  Pauses are named by their length in ms; every other timer keeps its delay. Returns the undo.
*/
function shortDelays(replacements) {
  const real = global.setTimeout;
  global.setTimeout = (callback, ms, ...args) => real(callback, Object.hasOwn(replacements, ms) ? replacements[ms] : ms, ...args);
  return () => {
    global.setTimeout = real;
  };
}

module.exports = { shortDelays };
