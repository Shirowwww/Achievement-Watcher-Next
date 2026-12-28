'use strict';

/*
  The four filesystem questions a source asks all day, answered without ever throwing: a missing,
  locked or unreadable path is "no" (false, [] or ''). Follows links, unlike the lstat-based
  checks some parsers keep for themselves. The Watchdog loads it through sharedAppModulePath.
*/

const fs = require('fs');
const path = require('path');

/*
  Whether a path is already known not to exist. During a library scan achievements.js answers it
  from the folder listings in memory (dirCache.knownMissing): the port readers ask about a dozen
  files in every folder, nearly all absent. Always "no" elsewhere, the Watchdog included.
*/
let knownMissing = () => false;
function setKnownMissing(check) {
  knownMissing = typeof check === 'function' ? check : () => false;
}
const isMissing = (target) => knownMissing(target);

function isFile(target) {
  try {
    return fs.statSync(target).isFile();
  } catch {
    return false;
  }
}

function isDirectory(target) {
  try {
    return fs.statSync(target).isDirectory();
  } catch {
    return false;
  }
}

// A Wine or Proton prefix: the two things every one of them holds, whatever made it.
function isWinePrefix(target) {
  return isDirectory(path.join(target, 'drive_c')) && fs.existsSync(path.join(target, 'user.reg'));
}

// A file, or a folder, that is not a link.
function isRegularFile(file) {
  if (isMissing(file)) return false;
  try {
    return fs.lstatSync(file).isFile();
  } catch {
    return false;
  }
}

function isRealDirectory(dir) {
  if (isMissing(dir)) return false;
  try {
    return fs.lstatSync(dir).isDirectory();
  } catch {
    return false;
  }
}

function readDirectory(target) {
  try {
    return fs.readdirSync(target, { withFileTypes: true });
  } catch {
    return [];
  }
}

// UTF-8, trimmed; '' when the file cannot be read.
function readText(file) {
  try {
    return fs.readFileSync(file, 'utf8').trim();
  } catch {
    return '';
  }
}

// readDirectory, or the listing a test injects through a parser's initDebug({ listDirectory }).
function directoryLister(listDirectory) {
  if (typeof listDirectory !== 'function') return readDirectory;
  return (target) => listDirectory(target) || [];
}

/*
  A text file inside a user-writable game folder: a real file (never a link, which could point
  anywhere), at most `maxBytes`, strict UTF-8 without its BOM. null for anything else.
*/
function readStrictText(file, maxBytes) {
  let stat;
  try {
    stat = fs.lstatSync(file);
  } catch {
    return null;
  }
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size > maxBytes) return null;
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(fs.readFileSync(file)).replace(/^﻿/, '');
  } catch {
    return null;
  }
}

module.exports = { setKnownMissing, isMissing, isFile, isDirectory, isWinePrefix, isRegularFile, isRealDirectory, readDirectory, readText, directoryLister, readStrictText };
