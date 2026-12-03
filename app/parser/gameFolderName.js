'use strict';

/*
  The title an install folder is listed under when nothing better names it (issue #252): a store
  package's own display name, the folder above a generic one ("Content", "Win64"), and a scene
  release name without its dots and group tag. Also tells AW's own install folder from a game.
*/

const fs = require('fs');
const path = require('path');
const saveRoots = require('./saveRoots.js');
const { knownUserDataDir } = require('../util/userDataPath.js');

const GENERIC_FOLDER = /^(?:content|binaries|bin|bin32|bin64|win64|win32|x64|x86|game|data|app|application|release|shipping|retail|files|windowsnoeditor|win_x64)$/i;
const MAX_CLIMB = 3;
const MIN_TITLE_LENGTH = 3;
// Groups and repackers that sign a folder name. Only names on this list are cut: "Space-Marine" or
// "Half-Life" must survive, so no generic "-Word" rule.
const RELEASE_TAG = /[-_.\s]+(?:InsaneRamZes|DRM[-_.]?FREE|GoldBerg|CODEX|SKIDROW|PLAZA|RAZOR1911|FLT|TENOKE|DARKSiDERS|CPY|HOODLUM|EMPRESS|TiNYiSO|SiMPLEX|FitGirl|DODI|ElAmigos|xatab|Repack)$/i;
// Tags that are also words of real titles ("SiN Reloaded", "Gears of War: Reloaded", "Rune"): cut only
// when glued on the scene way, "Game-RELOADED", never after a space.
const WORD_TAG = /(?<=\S)[-_.](?:RUNE|RELOADED|PROPHET|GOG|DOGE)$/i;
const VERSION_TAG = /[-_.\s]+v\d+(?:[._]\d+)*[a-z]?$/i;
const MS_RESOURCE = /^ms-resource:/i;

function attr(xml, pattern) {
  const value = (pattern.exec(xml) || [])[1];
  return value && !MS_RESOURCE.test(value.trim()) ? value.trim() : '';
}

// Display name a Microsoft Store / Xbox PC package declares for itself, '' when it has none.
function readStoreDisplayName(dir) {
  const read = (file) => {
    try {
      return fs.readFileSync(path.join(dir, file), 'utf8');
    } catch {
      return '';
    }
  };
  return (
    attr(read('MicrosoftGame.config'), /\bDefaultDisplayName\s*=\s*"([^"]+)"/i) ||
    attr(read('appxmanifest.xml'), /<DisplayName>([^<]+)<\/DisplayName>/i) ||
    attr(read('AppxManifest.xml'), /<DisplayName>([^<]+)<\/DisplayName>/i)
  );
}

function cleanReleaseName(name) {
  const original = String(name || '').trim();
  let value = original;
  for (let i = 0; i < 3; i++) {
    const next = value.replace(VERSION_TAG, '').replace(RELEASE_TAG, '').replace(WORD_TAG, '');
    if (next === value) break;
    value = next;
  }
  // Dots are separators only in a dotted release name; "S.T.A.L.K.E.R" keeps its own, a version
  // ("0.26.1") its own, and so does a hidden folder (".cargo").
  const parts = value.split(/(?<!\d)\.|\.(?!\d)/);
  const singles = parts.filter((p) => /^[A-Za-z]$/.test(p)).length;
  if (!/\s/.test(value) && !value.startsWith('.') && parts.length > 1 && singles < (parts.length > 2 ? 2 : 1)) value = parts.join(' ');
  value = value.replace(/\s+/g, ' ').trim();
  return value.length >= MIN_TITLE_LENGTH ? value : original;
}

function folderDisplayName(dir) {
  let current = path.resolve(String(dir || ''));
  const store = readStoreDisplayName(current);
  if (store) return store;
  for (let i = 0; i < MAX_CLIMB && GENERIC_FOLDER.test(path.basename(current)); i++) {
    const parent = path.dirname(current);
    if (!parent || parent === current || saveRoots.isLibraryLikeFolderName(path.basename(parent))) break;
    current = parent;
  }
  return cleanReleaseName(path.basename(current));
}

// AW's own install folder, found from where it runs, and its data folder when that sits beside it.
function ownInstallDirs({ execPath = process.execPath, moduleDir = __dirname, userData = knownUserDataDir() || '' } = {}) {
  const dirs = [];
  // Only a folder that holds AW's own files: a portable copy dropped straight into a games folder must
  // not hide every game beside it.
  const execDir = execPath && !/^node(?:\.exe)?$/i.test(path.basename(execPath)) ? path.dirname(execPath) : '';
  if (execDir && fs.existsSync(path.join(execDir, 'resources', 'app.asar'))) dirs.push(execDir);
  const packaged = /^(.*?)[\\/]resources[\\/]app(?:\.asar)?(?:\.unpacked)?(?:[\\/]|$)/i.exec(moduleDir);
  if (packaged) dirs.push(packaged[1]);
  if (userData) dirs.push(userData);
  return dirs;
}

function isOwnInstall(dir, dirs = ownInstallDirs()) {
  if (!dir) return false;
  const key = (p) => (process.platform === 'win32' ? path.resolve(p).toLowerCase() : path.resolve(p));
  const target = key(dir);
  return dirs.some((own) => {
    const root = key(own);
    return target === root || target.startsWith(root + path.sep);
  });
}

module.exports = { cleanReleaseName, folderDisplayName, readStoreDisplayName, ownInstallDirs, isOwnInstall };
