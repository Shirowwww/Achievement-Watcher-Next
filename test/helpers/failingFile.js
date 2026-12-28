'use strict';

const fs = require('node:fs');
const path = require('node:path');

const failure = (code) => Object.assign(new Error(`${code}: simulated`), { code });

// Runs `fn` while `file` cannot be read: another program (antivirus, backup) holds it open.
function whileLocked(file, fn) {
  const real = fs.readFileSync;
  fs.readFileSync = (target, ...rest) => {
    if (path.resolve(String(target)) === path.resolve(file)) throw failure('EBUSY');
    return real(target, ...rest);
  };
  try {
    return fn();
  } finally {
    fs.readFileSync = real;
  }
}

// Runs `fn` on a full disk: each write leaves an empty file behind, then fails.
function whileDiskFull(fn) {
  const real = fs.writeFileSync;
  fs.writeFileSync = (target) => {
    real(target, '');
    throw failure('ENOSPC');
  };
  try {
    return fn();
  } finally {
    fs.writeFileSync = real;
  }
}

module.exports = { whileLocked, whileDiskFull };
