'use strict';

// Paths for a program that reads them through ANSI calls (the Uplay loaders): a name outside the
// code page reaches it as mojibake or '?', so it is handed over as its plain-ASCII 8.3 short form.

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const PRINTABLE_ASCII = /^[\x20-\x7e]*$/;
const SHORT_PATH_TIMEOUT_MS = 5000;

function isAnsiSafe(value) {
  return PRINTABLE_ASCII.test(String(value));
}

// cmd prints the 8.3 alias of an existing path; the path goes in through the environment so cmd
// never parses a character of it.
function cmdShortPath(existing) {
  if (process.platform !== 'win32') return '';
  const result = spawnSync(process.env.ComSpec || 'cmd.exe', ['/d /s /c "for %I in ("%AW_SHORT_PATH%") do @echo %~sI"'], {
    env: { ...process.env, AW_SHORT_PATH: existing },
    encoding: 'latin1',
    timeout: SHORT_PATH_TIMEOUT_MS,
    windowsHide: true,
    windowsVerbatimArguments: true,
  });
  if (result.error || result.status !== 0) return '';
  return String(result.stdout || '').trim();
}

let shortPathOf = cmdShortPath;
const cache = new Map();

// Tests stand in for cmd here; returns the resolver it replaced.
function setShortPathResolver(resolver) {
  const previous = shortPathOf;
  shortPathOf = resolver || cmdShortPath;
  cache.clear();
  return previous;
}

// The deepest existing ancestor in short form plus the rest; '' when no ASCII spelling exists
// (8.3 names off on that volume, or a missing part that is not ASCII itself).
function ansiReadablePath(winPath) {
  const value = String(winPath || '');
  if (!value || isAnsiSafe(value)) return value;
  if (cache.has(value)) return cache.get(value);
  const tail = [];
  let head = path.win32.normalize(value);
  while (!fs.existsSync(head)) {
    const parent = path.win32.dirname(head);
    if (parent === head) break;
    tail.unshift(path.win32.basename(head));
    head = parent;
  }
  const short = fs.existsSync(head) ? shortPathOf(head) : '';
  const readable = short && isAnsiSafe(short) && tail.every(isAnsiSafe) ? path.win32.join(short, ...tail) : '';
  cache.set(value, readable);
  return readable;
}

module.exports = { isAnsiSafe, ansiReadablePath, setShortPathResolver };
