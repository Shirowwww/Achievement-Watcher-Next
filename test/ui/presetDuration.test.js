'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const onyx = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'presets', 'Users Presets', 'Onyx', 'index.html'), 'utf8');

// Replays Onyx's own timeline arithmetic: the card must close at its declared duration, not earlier.
test('Onyx stays on screen for its whole declared duration', () => {
  const body = onyx.slice(onyx.indexOf('const applyTimeline'), onyx.indexOf('const setVar'));
  const constants = onyx.slice(onyx.indexOf('const tIconIn'), onyx.indexOf('const computeTotal'));
  const timeline = new Function(
    'TOTAL_MS',
    `const metaDur = { content: String(TOTAL_MS) }; const baseTotal = TOTAL_MS; const MIN_TOTAL = 1200;
     ${constants}
     const computeTotal = () => Math.max(MIN_TOTAL, Number(metaDur.content || baseTotal));
     let screenshotReadyDelayMs = 0;
     ${body.replace('const applyTimeline = () => {', '')}
     return { TOTAL, end: dFade + sFadeOut, margin: sMargin, slideStart: sIconIn, openStart: dOpen };`
  );
  for (const total of [6000, 8000, 12000]) {
    const t = timeline(total);
    assert.equal(t.slideStart, t.openStart, 'the slide and the opening start together');
    assert.equal(t.end, t.TOTAL - t.margin, `a ${total} ms card ends at its duration`);
  }
});
