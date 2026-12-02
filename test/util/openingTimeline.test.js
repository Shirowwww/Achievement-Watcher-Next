'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createTimeline, formatTimeline, openingTitle } = require('../../app/util/openingTimeline.js');

function clock(start = 1000) {
  let at = start;
  return { now: () => at, advance: (ms) => (at += ms) };
}

test('a timeline line lists each step as whole milliseconds since the anchor', () => {
  assert.equal(
    formatTimeline('reopen #3 main', [
      ['geometry', 0.4],
      ['created', 12.6],
      ['page loaded', 840],
    ]),
    '[perf][window] reopen #3 main: geometry 0, created 13, page loaded 840'
  );
});

test('the first window of a session is an open, every later one a reopen, both numbered', () => {
  assert.equal(openingTitle(1, 'main'), 'open #1 main');
  assert.equal(openingTitle(4, 'renderer'), 'reopen #4 renderer');
});

test('the line is written once, when every awaited step is in, whatever their order', () => {
  const time = clock();
  const lines = [];
  const timeline = createTimeline({ title: 'open #1 main', anchor: 1000, now: time.now, log: (line) => lines.push(line), until: ['page loaded', 'shown'] });
  time.advance(5);
  timeline.mark('created');
  time.advance(100);
  timeline.mark('shown');
  assert.equal(lines.length, 0, 'still waiting for the page');
  time.advance(20);
  timeline.mark('page loaded');
  timeline.mark('shown');
  timeline.mark('late');
  assert.deepEqual(lines, ['[perf][window] open #1 main: created 5, shown 105, page loaded 125']);
});

test('a step marked twice keeps its first time', () => {
  const time = clock();
  const lines = [];
  const timeline = createTimeline({ title: 't', anchor: 1000, now: time.now, log: (line) => lines.push(line), until: ['done'] });
  timeline.mark('paint');
  time.advance(50);
  timeline.mark('paint');
  timeline.mark('done');
  assert.deepEqual(lines, ['[perf][window] t: paint 0, done 50']);
});

test('without an anchor the timeline does nothing at all', () => {
  const lines = [];
  const timeline = createTimeline({ title: 't', anchor: NaN, log: (line) => lines.push(line), until: ['done'] });
  timeline.mark('done');
  assert.deepEqual(lines, []);
});
