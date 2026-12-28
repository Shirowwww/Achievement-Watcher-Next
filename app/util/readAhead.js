'use strict';

const fs = require('fs');

// How many items past the one being loaded have their files read already.
const WINDOW = 48;

const held = new Map();
const stampOf = (stat) => `${stat.mtimeMs}:${stat.size}`;

/*
  Reads together the files a loop will open one by one: an antivirus holds each open for 2 to 8 ms,
  which is most of a scan after a restart. readFileSync() below then serves them from memory.
    filesOf(item)   resolves to the paths loading that item will read
    ready(item)     resolves once its files are in, and starts on those of the next items
    done(item)      lets them go; stop() lets everything go
*/
function start(items, filesOf) {
  const position = new Map(items.map((item, index) => [item, index]));
  const reads = [];
  const files = [];
  let stopped = false;

  async function hold(file) {
    try {
      // Taken before the read, so a write in between shows in the check below.
      const stamp = stampOf(await fs.promises.stat(file));
      const data = await fs.promises.readFile(file);
      if (!stopped) held.set(file, { stamp, data });
    } catch {
      /* the loop opens it itself and meets the same error */
    }
  }

  async function read(index) {
    try {
      files[index] = await filesOf(items[index]);
    } catch {
      files[index] = [];
    }
    await Promise.all(files[index].map(hold));
  }

  const letGo = (list = []) => list.forEach((file) => held.delete(file));

  return {
    ready(item) {
      const index = position.get(item);
      while (reads.length < Math.min(items.length, index + 1 + WINDOW)) reads.push(read(reads.length));
      return reads[index];
    },
    done: (item) => letGo(files[position.get(item)]),
    stop() {
      stopped = true;
      files.forEach(letGo);
    },
  };
}

// fs.readFileSync, from memory when start() read the file ahead and it has not changed since.
function readFileSync(file, encoding) {
  const ahead = held.get(file);
  if (!ahead || stampOf(fs.statSync(file)) !== ahead.stamp) return fs.readFileSync(file, encoding);
  return encoding ? ahead.data.toString(encoding) : ahead.data;
}

module.exports = { start, readFileSync, WINDOW };
