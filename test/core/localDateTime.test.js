'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { test } = require('node:test');

const { parseLocal, dateValue, timeValue } = require(path.join(__dirname, '..', '..', 'app', 'util', 'localDateTime.js'));

test('a typed local date and time reads back as the same moment', () => {
  const at = new Date(2024, 4, 17, 21, 5, 9).getTime();
  assert.equal(dateValue(at), '2024-05-17');
  assert.equal(timeValue(at), '21:05:09');
  assert.deepEqual(parseLocal('2024-05-17', '21:05:09'), { ok: true, ms: at });
  assert.deepEqual(parseLocal('2024-05-17', '21:05'), { ok: true, ms: at - 9000 });
});

test('malformed input and impossible calendar days are invalid', () => {
  for (const [date, time] of [
    ['', '10:00'],
    ['2024-5-17', '10:00'],
    ['2024-02-30', '10:00'],
    ['2024-13-01', '10:00'],
    ['2024-01-01', '24:00'],
    ['2024-01-01', '10:60'],
    ['1969-12-31', '23:59'],
    ['2024-01-01', 'noon'],
  ]) {
    assert.deepEqual(parseLocal(date, time), { ok: false, reason: 'invalid' }, `${date} ${time}`);
  }
});

test('a moment still to come is refused', () => {
  const now = new Date(2024, 0, 1, 12, 0, 0).getTime();
  assert.equal(parseLocal('2024-01-01', '12:00:01', { now }).reason, 'future');
  assert.equal(parseLocal('2024-01-01', '12:00:00', { now }).ok, true);
});

test('a local time skipped by a clock change is refused, not moved', () => {
  // Find a spring-forward gap in this runner's zone, if it has one.
  let gap = null;
  for (let day = 0; day < 366 && !gap; day += 1) {
    for (let hour = 0; hour < 24; hour += 1) {
      const d = new Date(2023, 0, 1 + day, hour, 30);
      if (d.getHours() !== hour) {
        gap = { date: dateValue(new Date(2023, 0, 1 + day, 12).getTime()), time: `${String(hour).padStart(2, '0')}:30` };
        break;
      }
    }
  }
  if (!gap) return; // a zone without daylight saving has no gap to test
  assert.deepEqual(parseLocal(gap.date, gap.time), { ok: false, reason: 'dst-gap' });
});
