'use strict';

/*
  One log line per main window opening, first one and every reopen after the idle release alike.
  The main process and the renderer each keep their own steps in memory and write one line to their
  own log; both count from the same anchor (the opening's start) and carry the same opening number,
  so the two lines can be lined up.
*/

function formatTimeline(title, marks) {
  return `[perf][window] ${title}: ${marks.map(([label, ms]) => `${label} ${Math.round(ms)}`).join(', ')}`;
}

function openingTitle(id, part = '') {
  return `${Number(id) > 1 ? 'reopen' : 'open'} #${id}${part ? ` ${part}` : ''}`;
}

// Written once, as soon as every step in `until` is marked; later marks are ignored.
function createTimeline({ title, anchor, now = Date.now, log, until = [] } = {}) {
  const marks = [];
  let written = !Number.isFinite(anchor) || typeof log !== 'function';
  const has = (label) => marks.some(([known]) => known === label);
  return {
    mark(label) {
      if (written || has(label)) return;
      marks.push([label, Math.max(0, now() - anchor)]);
      if (!until.every(has)) return;
      written = true;
      log(formatTimeline(title, marks));
    },
  };
}

module.exports = { createTimeline, formatTimeline, openingTitle };
