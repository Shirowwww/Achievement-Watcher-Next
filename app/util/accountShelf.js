'use strict';

/*
  A store's imported games belong to one account. Signing in to another one sets the first one's
  games aside under .accounts/<account>, where nothing lists them, and brings them back with it.
  The Watchdog loads this too, so it requires nothing of the app's.
*/

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { writeFileAtomicSync, readJsonStoreSync, renameRetry } = require('./replaceFile.js');

const SHELF_DIR = '.accounts';
const OWNER_FILE = 'account-owner.json';

const keyOf = (accountId) => crypto.createHash('sha256').update(String(accountId).toLowerCase()).digest('hex').slice(0, 16);
const ownerFile = (root) => path.join(root, OWNER_FILE);
const ownerOf = (root) => String((readJsonStoreSync(ownerFile(root)) || {}).account || '');

function foldersOf(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isDirectory() && entry.name !== SHELF_DIR).map((entry) => entry.name);
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
}

// Moves each game (its folder, or one file of it). One already at the other place is replaced when
// `replace` says so, else it keeps its place there.
function moveGames(from, to, { file, belongs = () => true, replace = false }) {
  let moved = 0;
  for (const name of foldersOf(from)) {
    const source = path.join(from, name, file);
    const target = path.join(to, name, file);
    const taken = fs.existsSync(target);
    if (!fs.existsSync(source) || (taken && !replace) || !belongs(name)) continue;
    fs.mkdirSync(path.dirname(target), { recursive: true });
    if (taken) fs.rmSync(target, { recursive: true, force: true });
    renameRetry(source, target);
    moved += 1;
  }
  return moved;
}

/**
 * Makes `accountId` the account whose games `root` lists. Data nobody signed yet is taken as its own.
 * @param {string} root the store's cache, one folder per game
 * @param {string} accountId
 * @param {{ file?: string, belongs?: (name: string) => boolean }} [options] `file`: the one file of
 *   a game's folder that comes from the account, else the whole folder; `belongs`: false for a game
 *   that came another way and stays
 * @returns {number} how many games were moved, either way
 */
function useAccount(root, accountId, { file = '', belongs } = {}) {
  const id = String(accountId || '').trim();
  if (!root || !id) return 0;
  const key = keyOf(id);
  const owner = ownerOf(root);
  const shelf = (account) => path.join(root, SHELF_DIR, account);
  let moved = 0;
  // Out first, then the new name, then back in: cut anywhere, the next call picks up where it stopped.
  // What leaves is the newer copy of a game the shelf still holds.
  if (owner && owner !== key) moved += moveGames(root, shelf(owner), { file, belongs, replace: true });
  if (owner !== key) writeFileAtomicSync(ownerFile(root), JSON.stringify({ account: key }));
  return moved + moveGames(shelf(key), root, { file });
}

// Names the account that unsigned games belong to, before it is signed out or replaced.
function claimLibrary(root, accountId) {
  const id = String(accountId || '').trim();
  if (!root || !id || !fs.existsSync(root) || ownerOf(root)) return;
  writeFileAtomicSync(ownerFile(root), JSON.stringify({ account: keyOf(id) }));
}

// Whether what was asked for this account may still be written: another one may have signed in since.
function holdsAccount(root, accountId) {
  const owner = ownerOf(root);
  return !owner || owner === keyOf(accountId);
}

module.exports = { useAccount, claimLibrary, holdsAccount };
