'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { growingList, ROWS_AHEAD } = require('../../app/util/growingList.js');

// Just enough of an element: rows are the numbers written between the bars.
function fakeList() {
  const rows = [];
  return {
    rows,
    children: new Proxy(rows, { get: (target, key) => (typeof key === 'string' && target[key] ? { row: target[key], get nextElementSibling() { return target[Number(key) + 1] ? list.children[Number(key) + 1] : null; } } : undefined) }),
    set textContent(_text) {
      rows.length = 0;
    },
    insertAdjacentHTML(_where, html) {
      rows.push(...html.split('|').filter(Boolean));
    },
  };
}
let list;

function open(count, options = {}) {
  list = fakeList();
  const queue = [];
  const seen = [];
  let clock = 0;
  // Every row costs a millisecond, so a slice holds few of them.
  const rowHtml = (index) => ((clock += 1), `${index}|`);
  const drawn = growingList(list, count, rowHtml, { now: () => clock, later: (step) => queue.push(step), onRow: ({ row }) => seen.push(row), ...options });
  const drain = () => {
    while (queue.length) queue.shift()();
  };
  return { ...drawn, seen, queue, drain, rows: list.rows };
}

test('the first rows are there at once, and the rest comes in later slices', () => {
  const { rows, queue, drain, seen } = open(500);
  assert.ok(rows.length > 0 && rows.length < 500, `${rows.length} rows drawn in the first slice`);
  assert.equal(queue.length, 1);
  drain();
  assert.deepEqual(rows, Array.from({ length: 500 }, (_, index) => String(index)));
  assert.deepEqual(seen, rows, 'each row is handed over once, in order');
});

test('a very long list is drawn as the reader gets near, down to its last row', () => {
  const { rows, drain, reached } = open(75000);
  drain();
  assert.equal(rows.length, ROWS_AHEAD);
  reached(ROWS_AHEAD - 1);
  drain();
  assert.equal(rows.length, 2 * ROWS_AHEAD - 1);
  reached(10);
  drain();
  assert.equal(rows.length, 2 * ROWS_AHEAD - 1, 'going back up draws nothing more');
  reached(74999);
  drain();
  assert.equal(rows.length, 75000);
});

test('a list closed while it fills stops there', () => {
  let current = true;
  const { rows, drain } = open(1000, { isCurrent: () => current });
  const before = rows.length;
  current = false;
  drain();
  assert.equal(rows.length, before);
});

test('an empty list stays empty', () => {
  const { rows, queue } = open(0);
  assert.deepEqual([rows.length, queue.length], [0, 0]);
});
