'use strict';

const fs = require('fs');
const path = require('path');

/*
  A folder on a NAS that is off holds each call for about 20 s, and Windows forgets that answer
  after 30 s. What is looked for again and again is read in the thread that announces unlocks, so
  each drive or share is first asked here, off that thread.
*/
const ANSWER_MS = 1000;

// The questions still waiting. Each holds one of Node's four file threads, so a machine is asked
// about one share at a time: a NAS with four of them would hold every read of the Watchdog.
const asking = new Map();
const lastOf = new Map();

// The share or drive on Windows; elsewhere the folder, which a mount point may be anywhere above.
const shareOf = (dir) => (process.platform === 'win32' ? path.parse(path.resolve(dir)).root : path.resolve(dir));

// Errors that are an answer: a root refused, whose folders may still be readable, or a folder not there yet.
const ANSWERS = new Set(process.platform === 'win32' ? ['EPERM', 'EACCES'] : ['EPERM', 'EACCES', 'ENOENT']);

const machineOf = (share) => (/^\\\\[^\\]+/.exec(share) || [share])[0].toLowerCase();

function ask(share) {
  if (!asking.has(share)) {
    const machine = machineOf(share);
    const answer = Promise.resolve(lastOf.get(machine))
      .then(() => fs.promises.stat(share))
      .then(
        () => true,
        (err) => ANSWERS.has(err.code)
      )
      .finally(() => {
        asking.delete(share);
        if (lastOf.get(machine) === answer) lastOf.delete(machine);
      });
    asking.set(share, answer);
    lastOf.set(machine, answer);
  }
  return asking.get(share);
}

function answersInTime(share) {
  let timer;
  const late = new Promise((resolve) => {
    timer = setTimeout(resolve, ANSWER_MS, false);
  });
  return Promise.race([ask(share), late]).finally(() => clearTimeout(timer));
}

/**
 * The folders whose drive or share answers now, missing ones included: safe to read on the spot.
 * @param {string[]} dirs
 * @returns {Promise<Set<string>>}
 */
async function answering(dirs) {
  const shares = [...new Set(dirs.map(shareOf))];
  const answers = await Promise.all(shares.map(answersInTime));
  const up = new Set(shares.filter((_, index) => answers[index]));
  return new Set(dirs.filter((dir) => up.has(shareOf(dir))));
}

module.exports = { answering };
