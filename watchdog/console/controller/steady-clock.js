'use strict';

// The time of day as Date.now() gives it, but never moved by a change of the PC's clock: a delay
// measured with Date.now() lasts as long as the clock was set back.
const steadyNow = () => performance.timeOrigin + performance.now();

module.exports = { steadyNow };
