'use strict';

const { test, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-wd-trophy-picture-'));
process.env.AW_USER_DATA = temp;
after(() => fs.rmSync(temp, { recursive: true, force: true }));

const { sharedAppModulePath } = require('../util/sharedAppModule.js');
require(sharedAppModulePath('util/userDataPath.js')).resetCache();
require('../util/userData.js').resetCache();
const trophyPicture = require('../util/trophyPicture.js');

const links = path.join(temp, 'steam_cache', 'psn', 'links');
fs.mkdirSync(links, { recursive: true });
fs.writeFileSync(
  path.join(links, '1817070.json'),
  JSON.stringify({
    listId: 'NPWR20813_00',
    trophies: { CUT: { type: 'B', icon: 'https://img.example/a/cut.PNG' }, TILE: { type: 'B', icon: 'https://img.example/a/tile.PNG' }, OLD: { type: 'B' } },
  })
);

// A 4x4 RGBA picture of one alpha value: 0 stands for a cut-out, 255 for a tile.
function picture(alpha) {
  const chunk = (type, body) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(body.length);
    return Buffer.concat([length, Buffer.from(type, 'latin1'), body, Buffer.alloc(4)]);
  };
  const header = Buffer.from([0, 0, 0, 4, 0, 0, 0, 4, 8, 6, 0, 0, 0]);
  const row = Buffer.from([0, ...Array(4).fill([9, 9, 9, alpha]).flat()]);
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([signature, chunk('IHDR', header), chunk('IDAT', zlib.deflateSync(Buffer.concat([row, row, row, row]))), chunk('IEND', Buffer.alloc(0))]);
}

let calls;
const network = async (url) => {
  calls.push(url);
  return new Response(picture(url.endsWith('cut.PNG') ? 0 : 255));
};
const unlock = (name, more = {}) => ({ appid: '1817070', achievementName: name, icon: 'https://steam/icon.jpg', ...more });

async function iconAfter(message, fetchImpl = network) {
  await trophyPicture.applyTrophyPicture(message, fetchImpl);
  return message.icon;
}

beforeEach(() => {
  calls = [];
  trophyPicture.setEnabled(true);
});

test('an unlock takes its cut-out trophy picture, downloaded once', async () => {
  const icon = await iconAfter(unlock('CUT'));
  assert.equal(path.basename(icon), 'psn-cut.PNG');
  assert.ok(fs.existsSync(icon));
  assert.equal(await iconAfter(unlock('CUT')), icon);
  assert.equal(calls.length, 1);
});

test('the usual icon stays for a square picture, an unlinked achievement and a network failure', async () => {
  assert.equal(await iconAfter(unlock('TILE')), 'https://steam/icon.jpg');
  assert.equal(await iconAfter(unlock('OLD')), 'https://steam/icon.jpg');
  assert.equal(await iconAfter(unlock('CUT', { appid: '42' })), 'https://steam/icon.jpg');
  fs.rmSync(path.join(temp, 'steam_cache', 'icon'), { recursive: true, force: true });
  const offline = async () => {
    throw new Error('offline');
  };
  assert.equal(await iconAfter(unlock('CUT'), offline), 'https://steam/icon.jpg');
});

test('nothing changes with the setting off, nor on a progress popup', async () => {
  assert.equal(await iconAfter(unlock('CUT', { progress: { current: 1, max: 3 } })), 'https://steam/icon.jpg');
  trophyPicture.setEnabled(false);
  assert.equal(await iconAfter(unlock('CUT')), 'https://steam/icon.jpg');
  assert.equal(calls.length, 0);
});
