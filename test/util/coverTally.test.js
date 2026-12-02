'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createCoverTally } = require('../../app/util/coverTally.js');

function clock() {
  let at = 0;
  return { now: () => at, advance: (ms) => (at += ms) };
}

test('one line per batch: counts by origin, total time and the three slowest appids', () => {
  const time = clock();
  const lines = [];
  let doneAt = null;
  const tally = createCoverTally({ title: 'reopen #2', now: time.now, log: (line) => lines.push(line), onDone: () => (doneAt = time.now()) });
  const a = tally.begin('10');
  const b = tally.begin('20');
  const c = tally.begin('30');
  const d = tally.begin('40');
  const e = tally.begin('50');
  time.advance(100);
  a('cache');
  time.advance(400);
  b('network');
  time.advance(50);
  c('failed');
  d('cache');
  tally.close();
  assert.equal(lines.length, 0, 'a cover still loading holds the line back');
  time.advance(1000);
  e('cache');
  e('failed');
  assert.deepEqual(lines, ['[perf][covers] reopen #2: 5 in 1550ms - cache 3, network 1, failed 1; slowest 50 1550ms, 30 550ms, 40 550ms']);
  assert.equal(doneAt, 1550);
});

test('a stale load settles its cover without counting it', () => {
  const time = clock();
  const lines = [];
  const tally = createCoverTally({ title: 'scan', now: time.now, log: (line) => lines.push(line) });
  tally.begin('1')('stale');
  time.advance(30);
  tally.close();
  assert.deepEqual(lines, ['[perf][covers] scan: 0 in 30ms - cache 0, network 0, failed 0']);
});

test('nothing is counted or written once the batch line is out', () => {
  const lines = [];
  const tally = createCoverTally({ title: 'scan', now: () => 0, log: (line) => lines.push(line) });
  tally.close();
  tally.begin('1')('cache');
  tally.close();
  assert.equal(lines.length, 1);
});

test('an appid is cut to a short token, never a path', () => {
  const lines = [];
  const tally = createCoverTally({ title: 'scan', now: () => 0, log: (line) => lines.push(line) });
  tally.begin('C:\\Users\\Jane\\Games\\x')('cache');
  tally.close();
  assert.doesNotMatch(lines[0], /Jane|\\/);
});
