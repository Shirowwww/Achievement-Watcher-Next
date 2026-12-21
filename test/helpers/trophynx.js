'use strict';

/*
  Synthetic TrophyNX data folders, written the way TrophyNX 0.40 writes them on the SD card
  (source/achievements.cpp, source/overlay_data.cpp, source/popup_cache.cpp): a flat unlock store
  per user, the overlay list per game, and pictures as "TNXI" + stamp + width + height + RGBA rows.
*/

const fs = require('node:fs');
const path = require('node:path');

const USER = '0123456789abcdef00112233445566aa';

function write(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
  return file;
}

// The unlock store as saveStore() prints it: keys in order, one per line, unix seconds.
function storeText(entries) {
  const keys = Object.keys(entries).sort();
  return `{\n${keys.map((key, i) => `  "${key}": ${entries[key]}${i < keys.length - 1 ? ',' : ''}`).join('\n')}\n}\n`;
}

function writeStore(dataDir, entries, user = USER) {
  return write(path.join(dataDir, 'unlocks', `${user}.json`), storeText(entries));
}

// overlay/<TITLEID>.json as snapshotJson() writes it (unformatted, one trailing newline).
function writeSnapshot(dataDir, titleId, name, achievements) {
  const body = {
    title_id: titleId,
    name,
    achievements: achievements.map((a) => ({ points: 10, tier: 'bronze', target: 1, ...a, desc: a.desc || '' })),
  };
  return write(path.join(dataDir, 'overlay', `${titleId}.json`), `${JSON.stringify(body)}\n`);
}

function rgbaPicture(width, height, rgb = [200, 30, 40]) {
  const head = Buffer.alloc(16);
  head.write('TNXI', 0, 'latin1');
  head.writeUInt32LE(0x1234, 4);
  head.writeUInt32LE(width, 8);
  head.writeUInt32LE(height, 12);
  const body = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) body.set([...rgb, 255], i * 4);
  return Buffer.concat([head, body]);
}

const writeIcon = (dataDir, titleId, picture = rgbaPicture(3, 2)) => write(path.join(dataDir, 'cache', 'icons', `${titleId}.rgba`), picture);

module.exports = { USER, write, storeText, writeStore, writeSnapshot, rgbaPicture, writeIcon };
