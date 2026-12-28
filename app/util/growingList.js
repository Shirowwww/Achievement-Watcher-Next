'use strict';

/*
  A list that may hold tens of thousands of rows. Drawing them all froze the window for seconds, so it
  keeps a stretch drawn ahead of the row the reader is at, a few milliseconds of work at a time.
*/

const SLICE_MS = 8;
const ROWS_PER_STEP = 40;
const ROWS_AHEAD = 2000;

/**
 * @param {Element} list emptied first; the first rows are there when this returns
 * @param {number} count
 * @param {(index: number) => string} rowHtml
 * @param {{ onRow?: (row: Element) => void, isCurrent?: () => boolean, now?: () => number, later?: (step: () => void) => void }} [options]
 *   `isCurrent` turns false once the list shows something else: nothing more is drawn.
 * @returns {{ reached: (index: number) => void }} to call with a row that comes into view
 */
function growingList(list, count, rowHtml, { onRow = () => {}, isCurrent = () => true, now = () => performance.now(), later = (step) => setTimeout(step, 0) } = {}) {
  list.textContent = '';
  let drawn = 0;
  let wanted = 0;
  let drawing = false;

  const step = () => {
    drawing = false;
    if (!isCurrent()) return;
    const from = drawn;
    const until = now() + SLICE_MS;
    let html = '';
    do {
      const end = Math.min(wanted, drawn + ROWS_PER_STEP);
      for (; drawn < end; drawn++) html += rowHtml(drawn);
    } while (drawn < wanted && now() < until);
    list.insertAdjacentHTML('beforeend', html);
    for (let row = list.children[from]; row; row = row.nextElementSibling) onRow(row);
    if (drawn < wanted) schedule();
  };
  const schedule = () => {
    drawing = true;
    later(step);
  };
  const reached = (index) => {
    wanted = Math.max(wanted, Math.min(count, index + ROWS_AHEAD));
    if (drawn < wanted && !drawing) schedule();
  };

  wanted = Math.min(count, ROWS_AHEAD);
  step();
  return { reached };
}

module.exports = { ROWS_AHEAD, growingList };
