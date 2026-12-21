'use strict';

/*
  Synthetic Switch emulator folders and TrophyNX lists, written the way the emulators and TrophyNX
  write them: Ryujinx's save index (imkvdb.arc, as Ludonimbus documents it from a real Ryujinx), the
  yuzu family's save paths (Eden's savedata_factory.cpp), Eden's playtime.bin records, and a list
  in the shape of TrophyNX's Hollow Knight list. Every file is made up; no real save is used.
*/

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const HOLLOW = '0100633007D48000';
const ODYSSEY = '0100000000010000';
const USER = '00000000000000010000000000000000';

function write(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
  return file;
}

// The 0x40-byte save attribute: program id, user id halves, then the save kind at 0x20.
function saveKey(titleId, { kind = 1, user = [1n, 0n], staticId = 0n } = {}) {
  const key = Buffer.alloc(0x40);
  key.writeBigUInt64LE(BigInt(`0x${titleId}`), 0);
  key.writeBigUInt64LE(user[0], 8);
  key.writeBigUInt64LE(user[1], 0x10);
  key.writeBigUInt64LE(staticId, 0x18);
  key[0x20] = kind;
  return key;
}

/**
 * imkvdb.arc bytes for entries { titleId, saveId (number), kind, user, staticId, space }.
 * A system save has a static id and no title.
 */
function imkvdb(entries) {
  const head = Buffer.alloc(12);
  head.write('IMKV', 0, 'latin1');
  head.writeUInt32LE(entries.length, 8);
  const parts = [head];
  for (const entry of entries) {
    const tag = Buffer.alloc(12);
    tag.write('IMEN', 0, 'latin1');
    tag.writeUInt32LE(0x40, 4);
    tag.writeUInt32LE(0x40, 8);
    const value = Buffer.alloc(0x40);
    value.writeBigUInt64LE(BigInt(entry.saveId), 0);
    value[0x18] = entry.space === undefined ? 1 : entry.space;
    parts.push(tag, saveKey(entry.titleId || '0000000000000000', entry), value);
  }
  return Buffer.concat(parts);
}

const ryujinxSaveDir = (root, saveId) => path.join(root, 'bis', 'user', 'save', BigInt(saveId).toString(16).padStart(16, '0'), '0');

// A Ryujinx data folder holding the given saves, each with its index entry and ExtraData0.
function ryujinx(root, entries, { index = true } = {}) {
  if (index) write(path.join(root, 'bis', 'system', 'save', '8000000000000000', '0', 'imkvdb.arc'), imkvdb(entries));
  for (const entry of entries.filter((e) => e.titleId)) {
    const dir = ryujinxSaveDir(root, entry.saveId);
    fs.mkdirSync(dir, { recursive: true });
    write(path.join(path.dirname(dir), 'ExtraData0'), Buffer.concat([saveKey(entry.titleId, entry), Buffer.alloc(0x40)]));
  }
  fs.mkdirSync(path.join(root, 'bis', 'user', 'save'), { recursive: true });
  return root;
}

// A Hollow Knight-style save (JSON, as the Switch version writes user1.dat).
const hollowSave = (playerData) => JSON.stringify({ playerData });

// A list shaped like TrophyNX's: save rules on a JSON tree, play time, and a launch rule.
function hollowList(overrides = {}) {
  return {
    title_id: HOLLOW,
    name: 'Hollow Knight',
    reader: 'json',
    save_files: ['user1.dat', 'user2.dat', 'user3.dat', 'user4.dat'],
    achievements: [
      { id: 'charm_first', name: 'Lucky Trinket', desc: 'Obtain your first charm', points: 5, rule: { type: 'flag', path: 'playerData/hasCharm', target: 1 } },
      { id: 'charm_20', name: 'Charm Hoarder', desc: 'Own 20 charms', points: 10, rule: { type: 'flag', path: 'playerData/charmsOwned', target: 20 } },
      { id: 'boss_false_knight', name: 'Armour Without a Knight', points: 30, rule: { type: 'flag', path: 'playerData/falseKnightDefeated', target: 1 } },
      { id: 'grubs_10', name: 'Grub Friend', points: 10, rule: { type: 'count', paths: ['playerData/grub1', 'playerData/grub2', 'playerData/grub3'], target: 3 } },
      { id: 't_hours_1', name: 'Wanderer', points: 10, rule: { type: 'playtime_hours', target: 1 } },
      { id: 't_launch', name: 'Regular', points: 10, rule: { type: 'launches', target: 5 } },
    ],
    ...overrides,
  };
}

// Ryujinx's games/<titleid>/gui/metadata.json: last_played_utc at each start and stop, timespan_played at each stop.
function ryujinxMetadata(root, titleId, { lastPlayed, seconds = 0, title = 'Game' }) {
  const hours = String(Math.floor(seconds / 3600)).padStart(2, '0');
  const minutes = String(Math.floor((seconds % 3600) / 60)).padStart(2, '0');
  const rest = String(seconds % 60).padStart(2, '0');
  const body = { title, favorite: false, timespan_played: `${hours}:${minutes}:${rest}`, last_played_utc: new Date(lastPlayed).toISOString() };
  return write(path.join(root, 'games', titleId.toLowerCase(), 'gui', 'metadata.json'), JSON.stringify(body, null, 2));
}

// Eden's play_time/playtime.bin: 16-byte records of program id and seconds, written at `at` (ms).
function edenPlaytime(userDir, seconds, at) {
  const entries = Object.entries(seconds);
  const buf = Buffer.alloc(16 * entries.length);
  entries.forEach(([titleId, value], i) => {
    buf.writeBigUInt64LE(BigInt(`0x${titleId}`), i * 16);
    buf.writeBigUInt64LE(BigInt(value), i * 16 + 8);
  });
  const file = write(path.join(userDir, 'play_time', 'playtime.bin'), buf);
  if (at) fs.utimesSync(file, at / 1000, at / 1000);
  return file;
}

// lists.json and lists_bundle.json for these lists, as the builds branch publishes them.
function publish(defs, { rev = 1797793725, meta = {} } = {}) {
  const files = {};
  const index = {};
  for (const def of defs) {
    const name = `${def.title_id}.json`;
    files[name] = JSON.stringify(def, null, 1);
    index[name] = { sha256: crypto.createHash('sha256').update(files[name]).digest('hex'), min_app: '', ...meta[name] };
  }
  return { index: { rev, commit: 'cbba6a6', files: index }, bundle: { rev, files } };
}

// A fetch that serves those two files and counts what it was asked.
function fakeFetch(published, asked = []) {
  return async (url) => {
    asked.push(url);
    const body = url.endsWith('lists.json') ? published.index : url.endsWith('lists_bundle.json') ? published.bundle : null;
    if (!body) return { ok: false, status: 404, text: async () => '' };
    return { ok: true, status: 200, text: async () => JSON.stringify(body) };
  };
}

module.exports = { HOLLOW, ODYSSEY, USER, write, saveKey, imkvdb, ryujinx, ryujinxSaveDir, ryujinxMetadata, edenPlaytime, hollowSave, hollowList, publish, fakeFetch };
