'use strict';

/*
  REFramework (dinput8.dll beside an RE Engine exe) copies the dlls of the exe folder into
  <exe dir>\_storage_ and makes each one report that copy as its own path (kananlib
  spoof_module_paths_in_exe_dir; REFramework #1811). A Goldberg/GBE emulator finds its folder that
  way, so it reads steam_settings from _storage_ and, finding none, records no unlock. The fix is a
  copy of the game's steam_settings there; the original is never moved.
*/

const fs = require('fs');
const path = require('path');
const { replaceFileSync } = require('./replaceFile.js');

const STORAGE_DIR = '_storage_';
// dinput8.dll alone is any proxy mod; REFramework also keeps its folder or its log beside the exe.
const REFRAMEWORK_MARKERS = ['reframework', 're2_framework_log.txt'];
// AW Next's own backups are not settings the emulator reads.
const SKIPPED_DIRS = new Set(['.aw-backups']);

function namesIn(dir) {
  try {
    return fs.readdirSync(dir).map((name) => name.toLowerCase());
  } catch {
    return [];
  }
}

function isDir(dir) {
  try {
    return fs.statSync(dir).isDirectory();
  } catch {
    return false;
  }
}

function isReframeworkDir(dir) {
  const names = namesIn(dir);
  return names.includes('dinput8.dll') && REFRAMEWORK_MARKERS.some((marker) => names.includes(marker));
}

function sameContent(a, b) {
  try {
    const left = fs.statSync(a);
    const right = fs.statSync(b);
    return left.isFile() && right.isFile() && left.size === right.size && fs.readFileSync(a).equals(fs.readFileSync(b));
  } catch {
    return false;
  }
}

// The files the emulator reads (achievements.json, steam_appid.txt, configs.*.ini, ...) missing or
// different in the copy. Images are copied too, but a missing icon never stops an unlock.
function staleFiles(source, target) {
  let entries = [];
  try {
    entries = fs.readdirSync(source, { withFileTypes: true });
  } catch {
    return [];
  }
  return entries.filter((entry) => entry.isFile() && !sameContent(path.join(source, entry.name), path.join(target, entry.name))).map((entry) => entry.name);
}

/*
  null when REFramework does not sit beside this steam_settings. Otherwise the copy's state:
  'current', 'missing', 'stale' (with the files that differ), or 'no-storage' when REFramework has
  not created _storage_ yet (first launch, or a game it does not redirect).
*/
function inspect(steamSettings) {
  if (!steamSettings || !isDir(steamSettings)) return null;
  const exeDir = path.dirname(steamSettings);
  if (!isReframeworkDir(exeDir)) return null;
  const storageDir = path.join(exeDir, STORAGE_DIR);
  const target = path.join(storageDir, path.basename(steamSettings));
  const base = { settingsDir: steamSettings, storageDir, target, stale: [] };
  if (!isDir(storageDir)) return { ...base, state: 'no-storage' };
  if (!isDir(target)) return { ...base, state: 'missing' };
  const stale = staleFiles(steamSettings, target);
  return { ...base, state: stale.length > 0 ? 'stale' : 'current', stale };
}

// The repair journal's roots: the copy walked whole, and _storage_ only when the repair creates it
// (REFramework's own folder holds the game's dlls, which must not be copied into the journal).
function journalRoots(found) {
  if (!found) return [];
  return [{ path: found.target, deep: true }, ...(found.state === 'no-storage' ? [{ path: found.storageDir, deep: false }] : [])];
}

function copyTree(source, target, copied) {
  fs.mkdirSync(target, { recursive: true });
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    const from = path.join(source, entry.name);
    const to = path.join(target, entry.name);
    if (entry.isDirectory()) {
      if (!SKIPPED_DIRS.has(entry.name.toLowerCase())) copyTree(from, to, copied);
      continue;
    }
    if (!entry.isFile() || sameContent(from, to)) continue;
    // Through a temporary file: a read-only copy left by an earlier run is replaced all the same.
    const temporary = `${to}.aw-copy-${process.pid}`;
    fs.copyFileSync(from, temporary);
    replaceFileSync(temporary, to);
    copied.push(to);
  }
}

// Copies the game's steam_settings into REFramework's _storage_, creating it when needed.
function copySettings({ steamSettings } = {}) {
  const found = inspect(steamSettings);
  if (!found) throw new Error(`copySettings: no steam_settings beside REFramework in ${steamSettings}`);
  const copied = [];
  copyTree(found.settingsDir, found.target, copied);
  return { target: found.target, copied };
}

module.exports = { STORAGE_DIR, isReframeworkDir, inspect, journalRoots, copySettings };
