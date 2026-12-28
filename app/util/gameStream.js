'use strict';

const v8 = require('v8');
const zlib = require('zlib');

const GROUP_INTERVAL_MS = 120;

const pack = (games) => zlib.deflateRawSync(v8.serialize(games), { level: 1 });
const unpack = (packed) => v8.deserialize(zlib.inflateRawSync(packed));

/*
  The scan's games on their way to the window, in compressed groups. The fork channel is read 64 KiB
  at a time and the window draws a frame between two reads, so 1,600 games of 27 KB each took 12 s to
  arrive once the scan was over. The first game leaves at once; close() sends what is left.
    send({ packed, progress })   one group: unpack(packed) gives its games, progress the last report
*/
function createGameStream(send, { intervalMs = GROUP_INTERVAL_MS } = {}) {
  let games = [];
  let progress = null;
  let timer = null;
  let sentAt = -Infinity;

  function flush() {
    clearTimeout(timer);
    timer = null;
    if (games.length === 0 && !progress) return;
    const group = { packed: games.length > 0 ? pack(games) : null, progress };
    games = [];
    progress = null;
    sentAt = performance.now();
    send(group);
  }

  function schedule() {
    const wait = sentAt + intervalMs - performance.now();
    if (wait <= 0) flush();
    else if (timer === null) timer = setTimeout(flush, wait);
  }

  return {
    onProgress(percent, total) {
      progress = { percent, total };
      schedule();
    },
    onGame(game) {
      games.push(game);
      schedule();
    },
    close: flush,
  };
}

module.exports = { createGameStream, unpack, GROUP_INTERVAL_MS };
